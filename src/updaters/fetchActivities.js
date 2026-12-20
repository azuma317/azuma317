import { Toolkit } from "actions-toolkit";
import { activity } from "../config.js";

export async function fetchActivities(username) {
  let content;
  if (!username) throw new Error("You must provide a Github username!");
  const capitalize = (str) => str.slice(0, 1).toUpperCase() + str.slice(1);
  const toUrlFormat = (item, branch, repoPublic) => {
    if (typeof item === "object") {
      const isIssue = Object.hasOwnProperty.call(item.payload, "issue");
      const target = isIssue ? item.payload.issue : item.payload.pull_request;
      const number = target.number ?? item.payload.number;
      // The events API no longer includes titles in some payloads: skip the tooltip when there is none.
      const tooltip = target.title ? ` '${target.title.replace(/'/g, "\\'")}'` : "";
      if (!repoPublic) return `\`#${number}\``;
      return `[\`#${number}\`](https://github.com/${item.repo.name}/${isIssue ? "issues" : "pull"}/${number}${tooltip})`;
    }
    return `[${branch ? `\`${branch}\`` : item}](https://github.com/${item}${branch ? `/tree/${branch}` : ""})`;
  };
  const actionIcon = (name, alt) => `<a href="https://github.com/${username}" title="${alt}"><img alt="${alt}" src="https://github.com/${username}/${username}/raw/main/src/images/icons/${name}.png" align="top" height="18"></a>`;
  const serializers = {
    CommitCommentEvent: (item) => {
      const hash = item.payload.comment.commit_id.slice(0, 7);
      return `${actionIcon("comment", "🗣")} Commented on ${item.public ? `[\`${hash}\`](${item.payload.comment.html_url})` : `\`${hash}\``} in ${toUrlFormat(item.repo.name, null, item.public)}`;
    },
    CreateEvent: (item) => {
      if (item.payload.ref_type === "repository") return `${actionIcon("create-repo", "➕")} Created repository ${toUrlFormat(item.repo.name, null, item.public)}`;
      if (item.payload.ref_type === "branch") return `${actionIcon("create-branch", "📂")} Created branch ${toUrlFormat(item.repo.name, item.payload.ref, item.public)} in ${toUrlFormat(item.repo.name, null, item.public)}`;
    },
    DeleteEvent: (item) => {
      return `${actionIcon("delete", "❌")} Deleted \`${item.payload.ref.slice(0, 30)}${item.payload.ref.length >= 30 ? "..." : ""}\` from ${toUrlFormat(item.repo.name, null, item.public)}`;
    },
    ForkEvent: (item) => {
      return `${actionIcon("fork", "🍴")} Forked ${toUrlFormat(item.repo.name, null, item.public)} to ${toUrlFormat(item.payload.forkee.full_name, null, item.payload.forkee.public)}`;
    },
    IssueCommentEvent: (item) => {
      return `${actionIcon("comment", "🗣")} Commented on ${toUrlFormat(item, null, item.public)} in ${toUrlFormat(item.repo.name, null, item.public)}`;
    },
    IssuesEvent: (item) => {
      return `${actionIcon("issue", "❗️")} ${capitalize(item.payload.action)} issue ${toUrlFormat(item, null, item.public)} in ${toUrlFormat(item.repo.name, null, item.public)}`;
    },
    PullRequestEvent: (item) => {
      const emoji = item.payload.action === "opened" ? actionIcon("pr-open", "✅") : actionIcon("pr-close", "❌");
      // Newer payloads report a merge as action "merged" without pull_request.merged.
      const merged = item.payload.action === "merged" || item.payload.pull_request.merged;
      const line = merged ? `${actionIcon("merge", "🎉")} Merged` : `${emoji} ${capitalize(item.payload.action)}`;
      return `${line} PR ${toUrlFormat(item, null, item.public)} in ${toUrlFormat(item.repo.name, null, item.public)}`;
    },
    PullRequestReviewEvent: (item) => {
      return `${actionIcon("review", "🔍")} Reviewed ${toUrlFormat(item, null, item.public)} in ${toUrlFormat(item.repo.name, null, item.public)}`;
    },
    PushEvent: (item) => {
      if (item.repo.name.split("/")[1] == username) return;
      return `${actionIcon("commit", "📝")} Made \`${item.payload.size}\` commit${item.payload.size === 1 ? "" : "s"} in ${toUrlFormat(item.repo.name, null, item.public)}`;
    },
    ReleaseEvent: (item) => {
      return `${actionIcon("release", "🏷")} Released ${item.public ? `[\`${item.payload.release.tag_name}\`](${item.payload.release.html_url})` : `\`${item.payload.release.tag_name}\``} in ${toUrlFormat(item.repo.name, null, item.public)}`;
    },
    WatchEvent: (item) => {
      return `${actionIcon("star", "⭐")} Starred repository ${toUrlFormat(item.repo.name, null, item.public)}`;
    },
  };

  const timestamper = (item) => `\`[${item.created_at.split("T")[0].split("-").slice(1, 3).join("/")} ${item.created_at.split("T")[1].split(":").slice(0, 2).join(":")}]\``;
  await Toolkit.run(async (tools) => {
    console.info(`::debug:: [Activity] Getting activity for ${username}`);
    let eventArrs = [];
    for (let i = 0; i < 3; i++) {
      eventArrs[i] = await tools.github.activity.listEventsForAuthenticatedUser({
        username: username,
        perPage: 100,
        page: i + 1,
      });
    }

    console.info(`::debug:: [Activity] Activity for ${username}, ${eventArrs.reduce((a, c) => a + c.data.length, 0)} events found.`);
    const last = (array) => array[array.length - 1];
    let arr = [];
    for (const events of eventArrs) {
      for (const data of events.data) {
        if (arr.length && data.type === "PushEvent" && last(arr).type === "PushEvent" && data.repo.name === last(arr).repo.name) {
          arr[arr.length - 1].payload.size += data.payload.size;
        } else {
          arr.push(data);
        }
      }
    }
    content = arr
      .filter((event) => {
        return Object.prototype.hasOwnProperty.call(serializers, event.type);
      })
      .map((item) => {
        if (!item.public) return null; // Hide private events
        return `${timestamper(item)} ${serializers[item.type](item)}`;
      })
      .filter((item) => (item ? !item.match(/^`\[\d{1,2}\/\d{1,2} \d{1,2}:\d{2}]` undefined$/) : false))
      .slice(0, activity.maxLines || 15);
    // Recent activity may all be in private repositories: keep the current README section instead of failing the run.
    if (!content.length) console.warn("::warning:: [Activity] No public events found, keeping the current activity section.");
    // if (content.length < 5) throw new Error("Found less than 5 activities!");
  });
  return content;
}
