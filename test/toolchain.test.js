import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("package.json and .tool-versions agree on pnpm and Node", () => {
  const { packageManager, engines } = JSON.parse(read("package.json"));
  const tools = Object.fromEntries(read(".tool-versions").trim().split("\n").map((line) => line.split(/\s+/)));
  assert.equal(packageManager.split("+")[0], `pnpm@${tools.pnpm}`);
  assert.equal(engines.node, `>=${tools.nodejs.split(".")[0]}`);
});
