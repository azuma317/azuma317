import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchEvents, renderActivities } from "../src/updaters/fetchActivities.js";

const options = { username: "me", maxLines: 10 };
const event = (type, payload = {}, rest = {}) => ({
  id: "1",
  type,
  public: true,
  created_at: "2026-12-20T01:58:59Z",
  repo: { name: "owner/repo" },
  payload,
  ...rest,
});
const push = (ref, rest) => event("PushEvent", { ref: `refs/heads/${ref}`, head: "b", before: "a", push_id: 1, repository_id: 1 }, rest);
const render = (...events) => renderActivities(events, options);
// Drops the timestamp and the icon.
const texts = (...events) => render(...events).map((line) => line.replace(/^.*?<\/a> /, ""));

const REPO = "[owner/repo](https://github.com/owner/repo)";
const pr = { id: 1, number: 7, url: "u", head: {}, base: {} };
const cases = [
  ["commit comment", event("CommitCommentEvent", { comment: { commit_id: "0123456789", html_url: "https://github.com/c" } }), `Commented on [\`0123456\`](https://github.com/c) in ${REPO}`],
  ["repository creation", event("CreateEvent", { ref: null, ref_type: "repository" }), `Created repository ${REPO}`],
  ["branch creation", event("CreateEvent", { ref: "feat/a", ref_type: "branch" }), `Created branch [\`feat/a\`](https://github.com/owner/repo/tree/feat/a) in ${REPO}`],
  ["branch deletion", event("DeleteEvent", { ref: "a".repeat(31), ref_type: "branch" }), `Deleted \`${"a".repeat(30)}...\` from ${REPO}`],
  ["fork", event("ForkEvent", { forkee: { full_name: "me/repo", private: false } }), `Forked ${REPO} to [me/repo](https://github.com/me/repo)`],
  ["issue comment", event("IssueCommentEvent", { action: "created", issue: { number: 3, title: "T" } }), `Commented on [\`#3\`](https://github.com/owner/repo/issues/3 "T") in ${REPO}`],
  ["issue", event("IssuesEvent", { action: "opened", issue: { number: 3, title: "T" } }), `Opened issue [\`#3\`](https://github.com/owner/repo/issues/3 "T") in ${REPO}`],
  ["pull request without a title", event("PullRequestEvent", { action: "opened", number: 7, pull_request: pr }), `Opened PR [\`#7\`](https://github.com/owner/repo/pull/7) in ${REPO}`],
  ["merge, current payload", event("PullRequestEvent", { action: "merged", number: 7, pull_request: pr }), `Merged PR [\`#7\`](https://github.com/owner/repo/pull/7) in ${REPO}`],
  ["merge, older payload", event("PullRequestEvent", { action: "closed", number: 7, pull_request: { ...pr, merged: true } }), `Merged PR [\`#7\`](https://github.com/owner/repo/pull/7) in ${REPO}`],
  ["review", event("PullRequestReviewEvent", { action: "created", pull_request: pr }), `Reviewed [\`#7\`](https://github.com/owner/repo/pull/7) in ${REPO}`],
  ["push without a commit count", push("main"), `Pushed to [\`main\`](https://github.com/owner/repo/tree/main) in ${REPO}`],
  ["release", event("ReleaseEvent", { release: { tag_name: "v1", html_url: "https://github.com/r" } }), `Released [\`v1\`](https://github.com/r) in ${REPO}`],
  ["star", event("WatchEvent", { action: "started" }), `Starred repository ${REPO}`],
];
for (const [name, input, expected] of cases) {
  test(`renders: ${name}`, () => assert.deepEqual(texts(input), [expected]));
}

test("starts each line with the UTC time and the icon", () => {
  assert.ok(render(event("WatchEvent"))[0].startsWith('`[12/20 01:58]` <a href="https://github.com/me" title="⭐"><img '));
});

test("never renders an event that is not explicitly public", (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  for (const [name, input] of cases) {
    for (const value of [false, undefined, null, "true"]) {
      assert.deepEqual(render({ ...input, public: value }), [], `${name}, public: ${value}`);
    }
  }
  // A private event must not reach the log either, even when its payload is broken.
  render({ ...event("PushEvent", null), public: false });
  assert.equal(warn.mock.callCount(), 0);
});

test("does not render a private fork of a public repository", () => {
  assert.deepEqual(render(event("ForkEvent", { forkee: { full_name: "me/secret", private: true } })), []);
});

test("leaves out unknown events and noisy actions", () => {
  assert.deepEqual(
    render(
      event("SomethingNewEvent"),
      event("toString"),
      event("CreateEvent", { ref: "v1", ref_type: "tag" }),
      event("PullRequestEvent", { action: "labeled", number: 7, pull_request: pr }),
      event("IssuesEvent", { action: "assigned", issue: { number: 3 } }),
      event("PullRequestReviewEvent", { action: "updated", pull_request: pr }),
      push("main", { repo: { name: "me/me" } }),
    ),
    [],
  );
});

test("merges consecutive pushes to the same branch only", () => {
  assert.equal(render(push("main"), push("main"), push("main")).length, 1);
  assert.equal(render(push("main"), push("dev"), push("main")).length, 3);
  assert.equal(render(push("main"), push("main", { repo: { name: "owner/other" } })).length, 2);
});

test("limits the lines after filtering", () => {
  const events = [push("x", { public: false }), ...Array.from({ length: 20 }, () => event("WatchEvent"))];
  assert.equal(render(...events).length, 10);
});

test("escapes titles so they cannot leave the link title or forge a marker", () => {
  const title = 'a "b" \\ `c`\n<!--END_SECTION:activity--> & \'d\'';
  const [text] = texts(event("IssuesEvent", { action: "opened", issue: { number: 3, title } }));
  assert.equal(
    text,
    `Opened issue [\`#3\`](https://github.com/owner/repo/issues/3 "a &#34;b&#34; &#92; &#96;c&#96; &#60;!--END_SECTION:activity--&#62; &#38; 'd'") in ${REPO}`,
  );
});

test("escapes branch names in the code span and the URL", () => {
  const [text] = texts(event("CreateEvent", { ref: "a`b(c)#1", ref_type: "branch" }));
  assert.equal(text, `Created branch [\`\` a\`b(c)#1 \`\`](https://github.com/owner/repo/tree/a%60b%28c%29%231) in ${REPO}`);
});

test("skips a malformed event with a warning and keeps the others", (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  assert.equal(render(event("ReleaseEvent", {}), event("WatchEvent")).length, 1);
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /^::warning::.*ReleaseEvent 1/);
});

const json = (body, init) => new Response(JSON.stringify(body), init);

test("fetches up to three full pages from the public endpoint", async () => {
  const urls = [];
  const fetch = async (url) => {
    urls.push(new URL(url));
    return json(Array(100).fill({}));
  };
  assert.equal((await fetchEvents("me", { token: "", fetch })).length, 300);
  assert.deepEqual(urls.map((u) => u.pathname), Array(3).fill("/users/me/events/public"));
  assert.deepEqual(urls.map((u) => u.searchParams.get("page")), ["1", "2", "3"]);
});

test("stops at a page that is not full", async () => {
  let calls = 0;
  const fetch = async () => json(++calls === 1 ? Array(100).fill({}) : [{}]);
  assert.equal((await fetchEvents("me", { token: "", fetch })).length, 101);
  assert.equal(calls, 2);
});

test("sends the token only when there is one", async () => {
  const seen = [];
  const fetch = async (_url, { headers }) => {
    seen.push(headers.Authorization);
    return json([]);
  };
  await fetchEvents("me", { token: "dummy", fetch });
  await fetchEvents("me", { token: "", fetch });
  assert.deepEqual(seen, ["Bearer dummy", undefined]);
});

test("rejects on an HTTP error, an unexpected body and a network error", async () => {
  const fail = (fetch) => fetchEvents("me", { token: "", fetch });
  await assert.rejects(fail(async () => json({}, { status: 403, headers: { "x-ratelimit-remaining": "0" } })), /HTTP 403.*remaining: 0/);
  await assert.rejects(fail(async () => json({ message: "?" })), /expected an array/);
  await assert.rejects(fail(async () => { throw new TypeError("fetch failed"); }), /fetch failed/);
});
