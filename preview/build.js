// Writes a page that shows the skyline of every sample calendar, at the widths a profile README is read at.
// Usage: node preview/build.js [output directory]
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { skyline } from "../src/config.js";
import { renderSkyline, scaleOf } from "../src/svg/skyline.js";
import { scenarios } from "./scenarios.js";

const out = resolve(process.argv[2] ?? join(import.meta.dirname, "dist"));
// A desktop profile shows the image at its own width; a phone shrinks it to the README column, about this wide.
const PHONE = 343;

// The page takes its colors from GitHub's light and dark themes, to judge the image against both.
const STYLE = `
:root{color-scheme:light;--bg:#fff;--fg:#1f2328;--muted:#59636e;--border:#d1d9e0}
:root:has(#dark:checked){color-scheme:dark;--bg:#0d1117;--fg:#f0f6fc;--muted:#9198a1;--border:#3d444d}
body{margin:0;padding:24px;background:var(--bg);color:var(--fg);font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif}
header{display:flex;flex-wrap:wrap;gap:8px 24px;align-items:baseline}
h1{margin:0;font-size:20px}
h2{margin:0 0 4px;font-size:16px}
nav{display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:8px}
a{color:inherit}
section{margin-top:24px;padding-top:24px;border-top:1px solid var(--border)}
p{margin:0;max-width:720px}
.data{color:var(--muted)}
.frames{display:flex;flex-wrap:wrap;gap:24px;align-items:flex-start;margin-top:16px}
figure{margin:0;max-width:100%}
img{display:block;max-width:100%;height:auto}
figcaption{margin-top:4px;color:var(--muted);font-size:12px}
`.trim();

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function section({ name, note, days }, svg) {
  const { usual, full } = scaleOf(days, { referenceDays: skyline.referenceDays });
  // The text alternative lists everything the image shows, so it doubles as the data behind the scenario.
  // It comes out of an attribute, so it is already escaped.
  const summary = svg.match(/aria-label="([^"]*)"/)[1];
  const frame = (caption, width) => `<figure><img src="${name}.svg"${width ? ` width="${width}"` : ""} alt="${summary}"><figcaption>${caption}</figcaption></figure>`;
  return [
    `<section id="${name}">`,
    `<h2>${name}</h2>`,
    `<p>${escape(note)}</p>`,
    `<p class="data">${summary}</p>`,
    `<p class="data">Full height at ${full}, usual level ${usual}.</p>`,
    `<div class="frames">${frame("Desktop: natural width")}${frame(`Phone: ${PHONE}px wide`, PHONE)}</div>`,
    `</section>`,
  ].join("\n");
}

mkdirSync(out, { recursive: true });
const sections = scenarios.map((scenario) => {
  const svg = renderSkyline(scenario.days, { referenceDays: skyline.referenceDays });
  writeFileSync(join(out, `${scenario.name}.svg`), svg);
  return section(scenario, svg);
});
const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Skyline preview</title>
<style>${STYLE}</style>
</head>
<body>
<header>
<h1>Skyline preview</h1>
<label><input type="checkbox" id="dark"> Dark page</label>
</header>
<nav>${scenarios.map(({ name }) => `<a href="#${name}">${name}</a>`).join("")}</nav>
${sections.join("\n")}
</body>
</html>
`;
writeFileSync(join(out, "index.html"), page);
console.log(`[Preview] ${scenarios.length} scenarios written to ${join(out, "index.html")}`);
