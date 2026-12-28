import { readFileSync, writeFileSync } from "node:fs";
import { activity, skyline } from "./config.js";
import { renderSkyline } from "./svg/skyline.js";
import { fetchEvents, renderActivities } from "./updaters/fetchActivities.js";
import { fetchContributions } from "./updaters/fetchContributions.js";
import { replaceSection } from "./updaters/replaceSection.js";

const README = "./README.md";

// An error here ends the process with a non-zero code before anything is written.
const events = await fetchEvents(activity.gitUsername);
const lines = renderActivities(events, { username: activity.gitUsername, maxLines: activity.maxLines });
console.log(`[Activity] ${events.length} events found, ${lines.length} lines rendered.`);

if (lines.length) {
  const readme = readFileSync(README, "utf8");
  const updated = replaceSection(readme, activity, lines.join("<br>"));
  if (updated !== readme) writeFileSync(README, updated);
} else {
  // Recent activity may all be in private repositories: keep the current section instead of failing the run.
  console.warn("::warning::[Activity] No public events to show, keeping the current activity section.");
}

// The skyline is decorative: if the calendar cannot be read, keep the previous image instead of failing the run.
// Only the fetch is covered, so a bug in the renderer still fails the run.
let days;
try {
  days = await fetchContributions(activity.gitUsername);
} catch (error) {
  console.warn(`::warning::[Skyline] Not updated: ${error.message}`);
}
if (days) writeFileSync(skyline.path, renderSkyline(days, { referenceDays: skyline.referenceDays }));
