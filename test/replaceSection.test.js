import assert from "node:assert/strict";
import { test } from "node:test";
import { replaceSection } from "../src/updaters/replaceSection.js";

const markers = { open: "<!--A-->", close: "<!--B-->" };

test("replaces only the text between the markers", () => {
  assert.equal(replaceSection("\nhead <!--A-->old<!--B--> tail\n", markers, "new $& $1"), "\nhead <!--A-->\nnew $& $1\n<!--B--> tail\n");
});

test("gives the same result when applied twice", () => {
  const once = replaceSection("<!--A--><!--B-->", markers, "x");
  assert.equal(replaceSection(once, markers, "x"), once);
});

test("throws when a marker is missing or out of order", () => {
  for (const text of ["", "<!--A-->", "<!--B-->", "<!--B--><!--A-->"]) {
    assert.throws(() => replaceSection(text, markers, "x"), /Marker not found/);
  }
});
