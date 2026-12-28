// Reads the public contribution calendar. No token is needed, and the counts
// include private contributions when the profile is set to show them.
export async function fetchContributions(username) {
  if (!username) throw new Error("You must provide a GitHub username!");
  const res = await fetch(`https://github.com/users/${username}/contributions`, {
    headers: { "X-Requested-With": "XMLHttpRequest" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Failed to fetch contributions: HTTP ${res.status}`);
  const html = await res.text();

  // Each day cell has a tooltip such as "46 contributions on December 6th." keyed by the cell id.
  const counts = new Map();
  for (const m of html.matchAll(/<tool-tip[^>]*\sfor="([^"]+)"[^>]*>([^<]*)</g)) {
    const n = m[2].trim().match(/^(No|[\d,]+) contributions?\b/);
    if (n) counts.set(m[1], n[1] === "No" ? 0 : Number(n[1].replace(/,/g, "")));
  }
  if (!counts.size) throw new Error("Contribution counts not found; the calendar markup may have changed.");

  const days = [];
  for (const m of html.matchAll(/<td[^>]*\sdata-date="[^"]+"[^>]*>/g)) {
    const attr = (name) => m[0].match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
    const count = counts.get(attr("id"));
    if (count === undefined) continue;
    days.push({ date: attr("data-date"), count });
  }
  days.sort((a, b) => a.date.localeCompare(b.date));
  if (days.length < 7) throw new Error(`Expected at least 7 days of contributions, got ${days.length}.`);
  return days;
}
