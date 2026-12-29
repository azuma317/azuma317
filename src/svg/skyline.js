// Night skyline for the last 7 days of contributions: one building per day.
// Height and lit windows follow the day's count, stars follow the streak, and
// the moon crosses the sky while cycling its phases once every 60 seconds.
// Everything random is seeded, so the SVG only changes when the data does.

const W = 720;
const H = 220;
const HORIZON = 172;
const NIGHT = "#0f1b2d";
const GROUND = "#0a1320";
const TEXT = "#e6edf3";
const SUB = "#9fb3c8";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
// Every building has the same width, so only its height and its lit windows tell how busy the day was.
const WIDTH = 56;
// Roof shape per weekday (Sun..Sat).
const ROOFS = ["flat", "flat", "step", "tank", "antenna", "step", "flat"];
// A day up to this many times the usual level still raises the scale. Beyond that the scale stops growing,
// so one extreme day does not flatten every other building.
const SPIKE_LIMIT = 4;

// With reduced motion the moon rests as a full moon high in the sky, between two buildings.
// Its unanimated pose would be a new moon hidden behind the horizon.
const STYLE = `
text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif}
.tw{animation:tw 2.4s ease-in-out infinite}
.beacon{animation:tw 1.2s ease-in-out infinite}
.moon-x,.moon-y,.moon-term,.moon-right,.moon-left,.moon-glow{animation-duration:60s;animation-iteration-count:infinite}
.moon-x{animation-name:moon-x;animation-timing-function:linear}
.moon-y{animation-name:moon-y}
.moon-term{transform-box:fill-box;transform-origin:center;animation-name:moon-term-w,moon-term-c}
.moon-right{animation-name:moon-right;animation-timing-function:step-end}
.moon-left{animation-name:moon-left;animation-timing-function:step-end}
.moon-glow{animation-name:moon-glow;animation-timing-function:linear}
@keyframes tw{50%{opacity:.35}}
@keyframes moon-x{from{transform:translateX(0)}to{transform:translateX(620px)}}
@keyframes moon-y{0%{transform:translateY(0);animation-timing-function:cubic-bezier(.39,.575,.565,1)}50%{transform:translateY(-102px);animation-timing-function:cubic-bezier(.47,0,.745,.715)}100%{transform:translateY(0)}}
@keyframes moon-term-w{0%{transform:scaleX(1);animation-timing-function:cubic-bezier(.47,0,.745,.715)}25%{transform:scaleX(0);animation-timing-function:cubic-bezier(.39,.575,.565,1)}50%{transform:scaleX(1);animation-timing-function:cubic-bezier(.47,0,.745,.715)}75%{transform:scaleX(0);animation-timing-function:cubic-bezier(.39,.575,.565,1)}100%{transform:scaleX(1)}}
@keyframes moon-term-c{0%{fill:#1b2b44;animation-timing-function:step-end}25%{fill:#f4e7b0;animation-timing-function:step-end}75%{fill:#1b2b44;animation-timing-function:step-end}100%{fill:#1b2b44}}
@keyframes moon-right{0%{opacity:1}50%{opacity:0}100%{opacity:0}}
@keyframes moon-left{0%{opacity:0}50%{opacity:1}100%{opacity:1}}
@keyframes moon-glow{0%,100%{opacity:.04}50%{opacity:.13}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.moon-x{transform:translateX(265px)}.moon-y{transform:translateY(-102px)}.moon-term{fill:#f4e7b0}.moon-glow{opacity:.13}}
`.trim();

const rnd = (i, j) => {
  const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const n = (v) => Number(v.toFixed(2));
const xOf = (i) => 90 + i * 90;
const weekdayOf = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
const contributions = (count) => `${count} contribution${count === 1 ? "" : "s"}`;

function tag(name, attrs, body) {
  const a = Object.entries(attrs)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => ` ${k}="${typeof v === "number" ? n(v) : v}"`)
    .join("");
  return body === undefined ? `<${name}${a}/>` : `<${name}${a}>${body}</${name}>`;
}
const text = (x, y, str, fill, anchor, size, weight) => tag("text", { x, y, fill, "text-anchor": anchor, "font-size": size, "font-weight": weight }, str);

function stars(streak) {
  const out = [];
  const count = Math.min(streak * 2, 40);
  for (let s = 0; s < count; s++) {
    const twinkle = s % 3 === 0;
    out.push(
      tag("circle", {
        cx: 20 + rnd(s, 1) * 680,
        cy: 44 + rnd(s, 2) * 62,
        r: 0.8 + rnd(s, 3) * 0.9,
        fill: "#dbe7f5",
        opacity: 0.5 + rnd(s, 4) * 0.5,
        class: twinkle ? "tw" : undefined,
        style: twinkle ? `animation-delay:-${n(rnd(s, 5) * 2.4)}s` : undefined,
      }),
    );
  }
  return out.join("");
}

// Drawn at the left horizon; CSS moves it along the arc and runs the phases.
function moon() {
  const cx = 50;
  const cy = 160;
  const r = 13;
  const dark = "#1b2b44";
  const lit = "#f4e7b0";
  const inner = [
    tag("circle", { cx, cy, r: r + 9, fill: lit, opacity: 0.04, class: "moon-glow" }),
    tag("circle", { cx, cy, r, fill: dark }),
    tag("path", { d: `M${cx} ${cy - r} A${r} ${r} 0 0 1 ${cx} ${cy + r} Z`, fill: lit, class: "moon-right" }),
    tag("path", { d: `M${cx} ${cy - r} A${r} ${r} 0 0 0 ${cx} ${cy + r} Z`, fill: lit, opacity: 0, class: "moon-left" }),
    tag("ellipse", { cx, cy, rx: r, ry: r, fill: dark, class: "moon-term" }),
  ].join("");
  return tag("g", { class: "moon-x" }, tag("g", { class: "moon-y" }, inner));
}

function backdrop() {
  const out = [];
  let x = 0;
  for (let k = 0; x < W; k++) {
    const w = 26 + rnd(k, 61) * 34;
    const h = 18 + rnd(k, 62) * 46;
    out.push(tag("rect", { x, y: HORIZON - h, width: w, height: h, fill: "#14243b" }));
    x += w + rnd(k, 63) * 8;
  }
  out.push(tag("rect", { x: 0, y: HORIZON, width: W, height: 36, fill: GROUND }));
  out.push(tag("path", { d: `M0 208 H${W} Q${W} ${H} ${W - 12} ${H} H12 Q0 ${H} 0 208 Z`, fill: GROUND }));
  return out.join("");
}

function building(day, i, ratio, isToday) {
  const x = xOf(i);
  if (day.count === 0) {
    // Empty lot with a streetlamp.
    return [
      tag("line", { x1: x, y1: HORIZON, x2: x, y2: 148, stroke: "#3a516f", "stroke-width": 2 }),
      tag("circle", { cx: x, cy: 146, r: 10, fill: "#f7c948", opacity: 0.14 }),
      tag("circle", { cx: x, cy: 146, r: 3, fill: "#f7c948" }),
    ].join("");
  }
  const w = WIDTH;
  const roof = ROOFS[weekdayOf(day.date)];
  const bx = x - w / 2;
  const bh = 16 + ratio * 100;
  const top = HORIZON - bh;
  const out = [];
  if (bh > 40) {
    if (roof === "step") out.push(tag("rect", { x: bx + 10, y: top - 8, width: w - 20, height: 8, fill: "#1f3350" }));
    if (roof === "tank") {
      out.push(tag("rect", { x: bx + w - 22, y: top - 10, width: 14, height: 8, fill: "#2b4468" }));
      out.push(tag("rect", { x: bx + w - 20, y: top - 2, width: 2, height: 2, fill: "#2b4468" }));
      out.push(tag("rect", { x: bx + w - 12, y: top - 2, width: 2, height: 2, fill: "#2b4468" }));
    }
    if (roof === "antenna") out.push(tag("line", { x1: bx + 12, y1: top, x2: bx + 12, y2: top - 14, stroke: "#2b4468", "stroke-width": 1.5 }));
  }
  out.push(tag("rect", { x: bx, y: top, width: w, height: bh, fill: "#1f3350", stroke: isToday ? "#7ee0c2" : undefined, "stroke-width": isToday ? 1.5 : undefined }));
  const cols = Math.floor((w - 6) / 16);
  const margin = (w - (cols * 10 + (cols - 1) * 6)) / 2;
  const rows = Math.floor((bh - 10) / 14);
  // The share of lit windows is the ratio, so a busier day never has fewer of them. The seeded order only picks which ones.
  const windows = rows * cols;
  const seed = (k) => rnd(i * 7 + Math.floor(k / cols), (k % cols) + 11);
  const litWindows = new Set(
    Array.from({ length: windows }, (_, k) => k)
      .sort((a, b) => seed(a) - seed(b))
      .slice(0, Math.max(1, Math.round(ratio * windows))),
  );
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const lit = litWindows.has(row * cols + col);
      const twinkle = lit && rnd(i * 13 + row, col + 29) < 0.3;
      out.push(
        tag("rect", {
          x: bx + margin + col * 16,
          y: top + 8 + row * 14,
          width: 10,
          height: 8,
          fill: lit ? "#f7c948" : "#2b4468",
          class: twinkle ? "tw" : undefined,
          style: twinkle ? `animation-delay:-${n(rnd(i + row, col + 41) * 2.4)}s` : undefined,
        }),
      );
    }
  }
  if (isToday) {
    out.push(tag("line", { x1: x, y1: top, x2: x, y2: top - 14, stroke: "#7ee0c2", "stroke-width": 1.5 }));
    out.push(tag("circle", { cx: x, cy: top - 16, r: 3, fill: "#ff6b6b", class: "beacon" }));
  }
  return out.join("");
}

function currentStreak(days) {
  let i = days.length - 1;
  if (days[i].count === 0) i--; // today may simply not have started yet
  let streak = 0;
  for (; i >= 0 && days[i].count > 0; i--) streak++;
  return streak;
}

// The counts that set the heights. `usual` is the 90th percentile of the days with contributions in the reference period.
// `full`, the count drawn at full height, is the busiest day of the week, so a busier day always gets a taller building.
// It is never below the usual level, so a quiet week stays low, and never above SPIKE_LIMIT times that level.
export function scaleOf(days, { referenceDays = 90 } = {}) {
  const active = days.slice(-referenceDays).map((d) => d.count).filter((count) => count > 0).sort((a, b) => a - b);
  const usual = active.length ? active[Math.floor((active.length - 1) * 0.9)] : 1;
  const busiest = Math.max(...days.slice(-7).map((d) => d.count));
  return { usual, full: Math.min(Math.max(usual, busiest), usual * SPIKE_LIMIT) };
}

// `days` is the full calendar, oldest first: [{ date: "YYYY-MM-DD", count }].
export function renderSkyline(days, { referenceDays = 90 } = {}) {
  const week = days.slice(-7);
  const { full } = scaleOf(days, { referenceDays });
  const ratio = (count) => (count > 0 ? Math.min(1, Math.sqrt(count / full)) : 0);
  const total = week.reduce((sum, d) => sum + d.count, 0);
  const streak = currentStreak(days);
  const heading = `${contributions(total)} in the last 7 days`;
  const streakText = streak > 0 ? `${streak}-day streak` : "No streak yet";
  const names = week.map((d, i) => (i === 6 ? "Today" : WEEKDAYS[weekdayOf(d.date)]));
  // Text alternative: everything the image shows as text.
  const summary = `${heading}: ${week.map((d, i) => `${names[i]} ${d.count}`).join(", ")}. ${streakText}.`;

  const body = [
    tag("title", {}, "Weekly contributions skyline"),
    tag("desc", {}, summary),
    tag("style", {}, STYLE),
    tag("rect", { x: 0, y: 0, width: W, height: H, rx: 12, fill: NIGHT }),
    stars(streak),
    moon(),
    backdrop(),
    week.map((d, i) => building(d, i, ratio(d.count), i === 6)).join(""),
    text(24, 30, heading, TEXT, "start", 15, 700),
    text(696, 30, streakText, SUB, "end", 13),
    week
      .map((d, i) => {
        const isToday = i === 6;
        return text(xOf(i), 192, names[i], isToday ? TEXT : SUB, "middle", 12, isToday ? 700 : undefined) + text(xOf(i), 208, String(d.count), SUB, "middle", 12);
      })
      .join(""),
  ].join("");

  return `${tag("svg", { xmlns: "http://www.w3.org/2000/svg", width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": summary }, body)}\n`;
}
