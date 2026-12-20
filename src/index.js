import "dotenv/config";
import { activity, skyline } from "./config.js";
import { fetchActivities } from "./updaters/fetchActivities.js";
import { fetchContributions } from "./updaters/fetchContributions.js";
import { renderSkyline } from "./svg/skyline.js";
import { writeFileSync, readFileSync } from "fs";

const start = new Date().getTime();
const readme = readFileSync("./README.md", "utf8");

const [activityList] = await Promise.all([fetchActivities(activity.gitUsername)]);

if (activityList?.length) {
  const readmeActivity = `${readme.substring(0, readme.indexOf(activity.open) + activity.open.length)}\n${activityList.join("<br>")}\n${readme.substring(readme.indexOf(activity.close))}`;
  writeFileSync("./README.md", readmeActivity.trim());
}

// The skyline is decorative: if the calendar cannot be read, keep the previous image instead of failing the run.
try {
  const days = await fetchContributions(activity.gitUsername);
  writeFileSync(skyline.path, renderSkyline(days, { referenceDays: skyline.referenceDays }));
} catch (error) {
  console.warn(`::warning:: Skyline not updated: ${error.message}`);
}

console.log(`::debug:: README updated in ${((new Date().getTime() - start) / 1000).toFixed(2)}s`);