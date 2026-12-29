import assert from "node:assert/strict";
import { test } from "node:test";
import { scenarios } from "../preview/scenarios.js";
import { renderSkyline, scaleOf } from "../src/svg/skyline.js";

// Consecutive days ending on `end`, oldest first.
const calendar = (counts, end = "2026-06-17") =>
  counts.map((count, i) => ({ date: new Date(Date.parse(end) - (counts.length - 1 - i) * 864e5).toISOString().slice(0, 10), count }));
const texts = (svg) => [...svg.matchAll(/<text ([^>]*)>([^<]*)<\/text>/g)].map(([, attrs, body]) => ({ ...attributes(attrs), body }));
const attributes = (s) => Object.fromEntries([...s.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
const elements = (svg, name) => [...svg.matchAll(new RegExp(`<${name} ([^>]*?)/?>`, "g"))].map((m) => attributes(m[1]));
const label = (svg) => svg.match(/aria-label="([^"]*)"/)[1];
// Buildings are the only rects with this fill that reach down to the horizon (y = 172). Both numbers are rounded to 2 decimals.
const buildings = (svg) => elements(svg, "rect").filter((r) => r.fill === "#1f3350" && Math.abs(Number(r.y) + Number(r.height) - 172) < 0.02);
// What is drawn for each of the last 7 days, oldest first: the height of its building, its windows and how many of them are lit.
function drawn(days) {
  const svg = renderSkyline(days);
  const windows = elements(svg, "rect").filter((r) => r.width === "10" && r.height === "8");
  return days.slice(-7).map(({ count }, i) => {
    const b = buildings(svg).find((r) => Math.round((Number(r.x) + Number(r.width) / 2 - 90) / 90) === i);
    const own = b ? windows.filter((r) => Number(r.x) > Number(b.x) && Number(r.x) < Number(b.x) + Number(b.width)) : [];
    return { count, height: b ? Number(b.height) : 0, windows: own.length, lit: own.filter((r) => r.fill === "#f7c948").length };
  });
}
const scenario = (name) => scenarios.find((s) => s.name === name).days;

// Deterministic pseudo-random calendars mixing empty days, normal days and spikes.
function randomCalendars(runs) {
  let seed = 1;
  const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  return Array.from({ length: runs }, () => {
    const length = 7 + Math.floor(next() * 370);
    const counts = Array.from({ length }, () => {
      const r = next();
      return r < 0.3 ? 0 : r < 0.95 ? Math.floor(next() * 40) : Math.floor(next() * 100000);
    });
    return calendar(counts);
  });
}

const edgeCases = {
  "all zero": calendar(Array(90).fill(0)),
  "one huge day": calendar([...Array(89).fill(1), 99999]),
  "huge every day": calendar(Array(400).fill(12345)),
  "exactly 7 days": calendar([1, 2, 3, 4, 5, 6, 7]),
  "shorter than referenceDays": calendar([0, 3, 0, 9, 0, 0, 1, 2, 4, 0]),
  "across new year": calendar([1, 2, 3, 4, 5, 6, 7], "2027-01-03"),
};
const allCases = [...Object.values(edgeCases), ...scenarios.map((s) => s.days), ...randomCalendars(200)];

test("never emits NaN, Infinity or undefined, and never a negative size", () => {
  for (const days of allCases) {
    const svg = renderSkyline(days);
    assert.doesNotMatch(svg, /NaN|Infinity|undefined|null/);
    assert.doesNotMatch(svg, /(width|height|r|rx|ry)="-/);
  }
});

test("buildings stay between the heading and the horizon", () => {
  for (const days of allCases) {
    for (const b of buildings(renderSkyline(days))) {
      // The beacon on today's roof needs 19px above the building and must clear the heading (baseline 30).
      assert.ok(Number(b.y) - 19 > 33, `building top ${b.y}`);
      assert.ok(Number(b.x) >= 0 && Number(b.x) + Number(b.width) <= 720);
    }
  }
});

test("full height is the busiest day of the week, between the usual level and four times that level", () => {
  assert.deepEqual(scaleOf(scenario("busy-week")), { usual: 289, full: 776 });
  assert.deepEqual(scaleOf(scenario("ordinary-week")), { usual: 60, full: 60 });
  assert.deepEqual(scaleOf(scenario("spike")), { usual: 60, full: 240 });
  // Days without contributions say nothing about the usual level.
  assert.deepEqual(scaleOf(scenario("after-a-break")), { usual: 12, full: 40 });
  assert.deepEqual(scaleOf(edgeCases["all zero"]), { usual: 1, full: 1 });
  assert.deepEqual(scaleOf(calendar([5, 5, 5, 5, 5, 5, 5, 5, 5, 40]), { referenceDays: 3 }), { usual: 5, full: 20 });
});

test("a busier day never gets a shorter building or fewer lit windows", () => {
  for (const days of allCases) {
    const week = drawn(days).sort((a, b) => a.count - b.count);
    week.slice(1).forEach((day, i) => {
      assert.ok(day.height >= week[i].height, `${day.count} is shorter than ${week[i].count}`);
      assert.ok(day.lit >= week[i].lit, `${day.count} has fewer lit windows than ${week[i].count}`);
    });
  }
});

test("a busier day gets a taller building in every sample week", () => {
  for (const { name, days } of scenarios) {
    const week = drawn(days).sort((a, b) => a.count - b.count);
    week.slice(1).forEach((day, i) => {
      if (day.count > week[i].count) assert.ok(day.height > week[i].height, `${name}: ${day.count} is not taller than ${week[i].count}`);
    });
  }
});

test("in the week of 2026-12-28, Thursday (420) is taller than Wednesday (307) and only Friday is at full height", () => {
  const week = drawn(scenario("busy-week"));
  assert.deepEqual(week.map((d) => d.count), [273, 307, 420, 776, 295, 101, 185]);
  assert.ok(week[2].height > week[1].height + 10);
  assert.ok(week[2].lit > week[1].lit);
  assert.deepEqual(week.filter((d) => d.height === 116).map((d) => d.count), [776]);
});

test("days beyond the limit share the full height, and the other days keep a readable size", () => {
  const week = drawn(calendar([...Array(83).fill(10), 10, 10, 10, 10, 10, 50, 5000]));
  assert.deepEqual(week.map((d) => d.height), [66, 66, 66, 66, 66, 116, 116]);
});

test("every building has the same width, whatever the weekday", () => {
  const widths = allCases.flatMap((days) => buildings(renderSkyline(days)).map((b) => b.width));
  assert.ok(widths.length > 7);
  assert.equal(new Set(widths).size, 1);
});

test("a day with contributions always has a building, and a lit window as soon as it has windows", () => {
  for (const days of allCases) {
    for (const day of drawn(days)) {
      assert.equal(day.height > 0, day.count > 0);
      if (day.windows) assert.ok(day.lit >= 1, `${day.count} has no lit window`);
    }
  }
});

test("same input gives the same SVG and the input is not modified", () => {
  for (const days of allCases.slice(0, 20)) {
    const copy = structuredClone(days);
    assert.equal(renderSkyline(days), renderSkyline(structuredClone(days)));
    assert.deepEqual(days, copy);
  }
});

test("uses the singular for exactly one contribution", () => {
  const svg = renderSkyline(calendar([0, 0, 0, 0, 0, 0, 1]));
  assert.match(svg, />1 contribution in the last 7 days</);
  assert.ok(label(svg).startsWith("1 contribution in the last 7 days:"));
  assert.match(renderSkyline(calendar(Array(7).fill(0))), />0 contributions in the last 7 days</);
});

test("the heading names the rolling 7-day window and counts only that window", () => {
  const svg = renderSkyline(calendar([500, 1, 1, 1, 1, 1, 1, 1]));
  assert.match(svg, />7 contributions in the last 7 days</);
  assert.doesNotMatch(svg, /this week/);
});

test("the text alternative carries the days, counts and streak that are drawn", () => {
  const svg = renderSkyline(calendar([3, 8, 0, 5, 12, 2, 6], "2027-01-03"));
  const summary = "36 contributions in the last 7 days: Mon 3, Tue 8, Wed 0, Thu 5, Fri 12, Sat 2, Today 6. 4-day streak.";
  assert.equal(label(svg), summary);
  assert.ok(svg.includes(`<desc>${summary}</desc>`));
  assert.match(svg, /role="img"/);
  assert.match(svg, /<title>[^<]+<\/title>/);
});

test("streak counts back from today, tolerating a today that is still empty", () => {
  const streakOf = (counts) => texts(renderSkyline(calendar(counts))).find((t) => t["text-anchor"] === "end").body;
  assert.equal(streakOf([0, 0, 0, 0, 1, 1, 1]), "3-day streak");
  assert.equal(streakOf([0, 0, 0, 0, 1, 1, 0]), "2-day streak");
  assert.equal(streakOf([1, 1, 1, 1, 1, 0, 0]), "No streak yet");
  assert.equal(streakOf(Array(400).fill(1)), "400-day streak");
});

test("labels do not overlap, even with very large numbers", () => {
  // Generous estimate: no glyph used here is wider than 0.62em on average.
  const span = (t) => {
    const width = t.body.length * Number(t["font-size"]) * 0.62;
    const left = Number(t.x) - { start: 0, middle: width / 2, end: width }[t["text-anchor"]];
    return [left, left + width];
  };
  const all = texts(renderSkyline(calendar(Array(1000).fill(999999))));
  for (const y of new Set(all.map((t) => t.y))) {
    const spans = all.filter((t) => t.y === y).map(span).sort((a, b) => a[0] - b[0]);
    spans.forEach(([left, right], i) => {
      assert.ok(left >= 0 && right <= 720, `row ${y} leaves the image`);
      if (i) assert.ok(left > spans[i - 1][1], `row ${y} overlaps`);
    });
  }
});

test("text has at least 4.5:1 contrast against the sky and the ground", () => {
  const luminance = (hex) =>
    [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  for (const { fill, y } of texts(renderSkyline(edgeCases["exactly 7 days"]))) {
    const background = Number(y) > 172 ? "#0a1320" : "#0f1b2d";
    assert.ok((luminance(fill) + 0.05) / (luminance(background) + 0.05) >= 4.5, `${fill} on ${background}`);
  }
});

test("reduced motion stops animations and keeps a visible moon in the sky", () => {
  const svg = renderSkyline(edgeCases["all zero"]);
  const reduced = svg.match(/@media \(prefers-reduced-motion:reduce\)\{(.*)\}\s*<\/style>/)[1];
  assert.match(reduced, /\*\{animation:none!important\}/);
  assert.match(reduced, /\.moon-y\{transform:translateY\(-102px\)\}/);
  assert.match(reduced, /\.moon-term\{fill:#f4e7b0\}/);
});

test("works inside an <img>: no script, event handler or external resource, and stays small", () => {
  const svg = renderSkyline(edgeCases["huge every day"]);
  assert.doesNotMatch(svg, /<script|<foreignObject|<image|<a\s|\son\w+=|href=|url\(|@import/);
  assert.ok(Buffer.byteLength(svg) < 32 * 1024);
});
