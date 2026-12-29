// Runs the real preview entry point in a temporary directory.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { scenarios } from "../preview/scenarios.js";
import { skyline } from "../src/config.js";
import { renderSkyline } from "../src/svg/skyline.js";

const entry = fileURLToPath(new URL("../preview/build.js", import.meta.url));

test("scenario names are unique and safe as file names and anchors", () => {
  const names = scenarios.map((s) => s.name);
  assert.equal(new Set(names).size, names.length);
  for (const name of names) assert.match(name, /^[a-z0-9-]+$/);
});

test("writes the skyline of every scenario and a page that shows each one at both widths", (t) => {
  const out = mkdtempSync(join(tmpdir(), "preview-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const result = spawnSync(process.execPath, [entry, out], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);

  const page = readFileSync(join(out, "index.html"), "utf8");
  for (const { name, days } of scenarios) {
    assert.equal(readFileSync(join(out, `${name}.svg`), "utf8"), renderSkyline(days, { referenceDays: skyline.referenceDays }));
    assert.equal(page.split(`<img src="${name}.svg"`).length - 1, 2, name);
  }
  // The page is opened straight from the file system: nothing may come from the network or need a script.
  assert.doesNotMatch(page, /https?:|<script/);
});
