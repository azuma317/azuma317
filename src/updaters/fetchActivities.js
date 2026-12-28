const API_VERSION = "2022-11-28";
const PER_PAGE = 100;
// The events timeline holds at most 300 events.
const MAX_PAGES = 3;
const TIMEOUT_MS = 30_000;

// Reads the public events of a user, newest first. The token is optional and only raises the rate limit:
// the /public endpoint never returns private events, whoever the token belongs to.
export async function fetchEvents(username, { token = process.env.GITHUB_TOKEN, fetch = globalThis.fetch } = {}) {
  if (!username) throw new Error("You must provide a GitHub username!");
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "profile-readme-updater",
    "X-GitHub-Api-Version": API_VERSION,
    ...(token && { Authorization: `Bearer ${token}` }),
  };

  const events = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const url = `https://api.github.com/users/${encodeURIComponent(username)}/events/public?per_page=${PER_PAGE}&page=${page}`;
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) {
      const remaining = res.headers.get("x-ratelimit-remaining") ?? "unknown";
      throw new Error(`Failed to fetch events: HTTP ${res.status} (page ${page}, rate limit remaining: ${remaining})`);
    }
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error(`Failed to fetch events: expected an array on page ${page}.`);
    events.push(...data);
    if (data.length < PER_PAGE) break;
  }
  return events;
}

const capitalize = (str) => str.slice(0, 1).toUpperCase() + str.slice(1);
const truncate = (str, max) => (str.length > max ? `${str.slice(0, max)}...` : str);

// A code span needs a fence longer than any run of backticks inside it (git allows backticks in ref names).
function code(str) {
  const longest = Math.max(0, ...(str.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return longest ? `${fence} ${str} ${fence}` : `${fence}${str}${fence}`;
}

// Titles are free text written by anyone. Entities keep quotes from closing the link title
// and "<!--" from forging a section marker, and still render as the original characters.
const escapeTitle = (str) =>
  str
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[&<>"\\`]/g, (c) => `&#${c.charCodeAt(0)};`);

const encodeRef = (ref) => encodeURIComponent(ref).replaceAll("%2F", "/").replaceAll("(", "%28").replaceAll(")", "%29");

const repoLink = (name) => `[${name}](https://github.com/${name})`;
const refLink = (repo, ref) => `[${code(ref)}](https://github.com/${repo}/tree/${encodeRef(ref)})`;

function numberLink(repo, kind, target) {
  // The events API no longer includes titles in some payloads: skip the tooltip when there is none.
  const tooltip = target.title ? ` "${escapeTitle(target.title)}"` : "";
  return `[\`#${target.number}\`](https://github.com/${repo}/${kind}/${target.number}${tooltip})`;
}

const icon = (username, name, alt) =>
  `<a href="https://github.com/${username}" title="${alt}"><img alt="${alt}" src="https://github.com/${username}/${username}/raw/main/src/images/icons/${name}.png" align="top" height="18"></a>`;

// Other actions, such as "labeled" or "assigned", are left out.
const PR_ACTIONS = {
  opened: ["pr-open", "✅"],
  reopened: ["pr-open", "✅"],
  closed: ["pr-close", "❌"],
  merged: ["merge", "🎉"],
};
const ISSUE_ACTIONS = ["opened", "closed", "reopened"];

// Each serializer returns [icon name, icon alt, text], or undefined to leave the event out.
const serializers = {
  CommitCommentEvent: ({ payload, repo }) => {
    return ["comment", "🗣", `Commented on [\`${payload.comment.commit_id.slice(0, 7)}\`](${payload.comment.html_url}) in ${repoLink(repo.name)}`];
  },
  CreateEvent: ({ payload, repo }) => {
    if (payload.ref_type === "repository") return ["create-repo", "➕", `Created repository ${repoLink(repo.name)}`];
    if (payload.ref_type === "branch") return ["create-branch", "📂", `Created branch ${refLink(repo.name, payload.ref)} in ${repoLink(repo.name)}`];
  },
  DeleteEvent: ({ payload, repo }) => {
    return ["delete", "❌", `Deleted ${code(truncate(payload.ref, 30))} from ${repoLink(repo.name)}`];
  },
  ForkEvent: ({ payload, repo }) => {
    if (payload.forkee.private) return;
    return ["fork", "🍴", `Forked ${repoLink(repo.name)} to ${repoLink(payload.forkee.full_name)}`];
  },
  IssueCommentEvent: ({ payload, repo }) => {
    return ["comment", "🗣", `Commented on ${numberLink(repo.name, "issues", payload.issue)} in ${repoLink(repo.name)}`];
  },
  IssuesEvent: ({ payload, repo }) => {
    if (!ISSUE_ACTIONS.includes(payload.action)) return;
    return ["issue", "❗️", `${capitalize(payload.action)} issue ${numberLink(repo.name, "issues", payload.issue)} in ${repoLink(repo.name)}`];
  },
  PullRequestEvent: ({ payload, repo }) => {
    // Older payloads report a merge as "closed" with pull_request.merged, newer ones as "merged".
    const action = payload.action === "closed" && payload.pull_request.merged ? "merged" : payload.action;
    if (!Object.hasOwn(PR_ACTIONS, action)) return;
    return [...PR_ACTIONS[action], `${capitalize(action)} PR ${numberLink(repo.name, "pull", payload.pull_request)} in ${repoLink(repo.name)}`];
  },
  PullRequestReviewEvent: ({ payload, repo }) => {
    if (payload.action !== "created") return;
    return ["review", "🔍", `Reviewed ${numberLink(repo.name, "pull", payload.pull_request)} in ${repoLink(repo.name)}`];
  },
  // The events API stopped sending commit counts in October 2025, so only the branch is shown.
  PushEvent: ({ payload, repo }) => {
    return ["commit", "📝", `Pushed to ${refLink(repo.name, payload.ref.replace(/^refs\/heads\//, ""))} in ${repoLink(repo.name)}`];
  },
  ReleaseEvent: ({ payload, repo }) => {
    return ["release", "🏷", `Released [${code(payload.release.tag_name)}](${payload.release.html_url}) in ${repoLink(repo.name)}`];
  },
  WatchEvent: ({ repo }) => ["star", "⭐", `Starred repository ${repoLink(repo.name)}`],
};

const isSamePush = (a, b) => a?.type === "PushEvent" && b.type === "PushEvent" && a.repo.name === b.repo.name && a.payload.ref === b.payload.ref;

// "2026-12-20T01:58:00Z" -> "[12/20 01:58]" (UTC)
const timestamp = (createdAt) => `\`[${createdAt.slice(5, 7)}/${createdAt.slice(8, 10)} ${createdAt.slice(11, 16)}]\``;

export function renderActivities(events, { username, maxLines }) {
  const ownRepo = `${username}/${username}`;
  const lines = [];
  let previous;
  for (const event of events) {
    if (lines.length >= maxLines) break;
    // Never publish private events, even if the API returns them. This check must stay first.
    if (event.public !== true) continue;
    if (!Object.hasOwn(serializers, event.type)) continue;

    try {
      // Pushes to the profile repository are mostly this script's own commits.
      if (event.type === "PushEvent" && event.repo.name === ownRepo) continue;
      if (isSamePush(previous, event)) continue;
      const entry = serializers[event.type](event);
      if (!entry) continue;
      const [name, alt, text] = entry;
      lines.push(`${timestamp(event.created_at)} ${icon(username, name, alt)} ${text}`);
      previous = event;
    } catch (error) {
      // One payload the script does not understand must not hide the rest of the activity.
      console.warn(`::warning::[Activity] Skipped ${event.type} ${event.id}: ${error.message}`);
    }
  }
  return lines;
}
