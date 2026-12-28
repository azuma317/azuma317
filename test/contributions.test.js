import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchContributions } from "../src/updaters/fetchContributions.js";

const cell = (day, label) =>
  `<td data-date="2026-12-0${day}" id="day-${day}" class="ContributionCalendar-day"></td><tool-tip id="t${day}" for="day-${day}" class="sr-only">${label} on December ${day}.</tool-tip>`;
const stub = (t, html, init) => t.mock.method(globalThis, "fetch", async () => new Response(html, init));

test("reads the counts in date order", async (t) => {
  const labels = ["No contributions", "1 contribution", "1,234 contributions", "3 contributions", "4 contributions", "5 contributions", "6 contributions"];
  stub(t, labels.map((label, i) => cell(i + 1, label)).reverse().join("\n"));
  const days = await fetchContributions("me");
  assert.deepEqual(days.map((d) => d.count), [0, 1, 1234, 3, 4, 5, 6]);
  assert.equal(days[0].date, "2026-12-01");
});

test("rejects on an HTTP error, changed markup and too few days", async (t) => {
  stub(t, "", { status: 429 });
  await assert.rejects(fetchContributions("me"), /HTTP 429/);
  stub(t, "<html></html>");
  await assert.rejects(fetchContributions("me"), /markup may have changed/);
  stub(t, cell(1, "2 contributions"));
  await assert.rejects(fetchContributions("me"), /at least 7 days/);
});
