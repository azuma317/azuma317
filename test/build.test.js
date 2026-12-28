// Runs the real entry point in a temporary directory with a stubbed network.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { activity, skyline } from "../src/config.js";

const entry = fileURLToPath(new URL("../src/index.js", import.meta.url));
const README = `head\n${activity.open}\nold\n${activity.close}\ntail\n`;
const star = { id: "1", type: "WatchEvent", public: true, created_at: "2026-12-20T01:58:59Z", repo: { name: "owner/repo" }, payload: {} };

function build(t, { readme = README, events = [star], status = 200 } = {}) {
  const cwd = mkdtempSync(join(tmpdir(), "activity-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, "profile"));
  writeFileSync(join(cwd, "README.md"), readme);
  writeFileSync(join(cwd, skyline.path), "old skyline");
  // The contribution calendar always fails here, so the skyline must stay as it was.
  const stub = `globalThis.fetch = async (url) => String(url).startsWith("https://api.github.com/")
    ? new Response(${JSON.stringify(JSON.stringify(events))}, { status: ${status} })
    : new Response("", { status: 503 });`;
  const result = spawnSync(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(stub)}`, entry], { cwd, encoding: "utf8" });
  return { ...result, readme: readFileSync(join(cwd, "README.md"), "utf8"), skyline: readFileSync(join(cwd, skyline.path), "utf8") };
}

test("updates the section and survives a skyline fetch failure with a warning", (t) => {
  const result = build(t);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.readme, /^head\n<!--START_SECTION:activity-->\n`\[12\/20 01:58\]`.*owner\/repo\)\n<!--END_SECTION:activity-->\ntail\n$/);
  assert.equal(result.skyline, "old skyline");
  assert.match(result.stderr, /::warning::\[Skyline\] Not updated: .*503/);
});

test("fails without touching the README when the API returns an error", (t) => {
  const result = build(t, { status: 500 });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /HTTP 500/);
  assert.equal(result.readme, README);
});

test("fails without touching the README when a marker is missing", (t) => {
  const readme = README.replace(activity.close, "");
  const result = build(t, { readme });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Marker not found/);
  assert.equal(result.readme, readme);
});

test("keeps the current section when there are only private events", (t) => {
  const result = build(t, { events: [{ ...star, public: false }] });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.readme, README);
  assert.match(result.stderr, /No public events to show/);
});
