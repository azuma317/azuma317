// Sample calendars, one per situation the skyline has to handle.
// The preview page draws them all, and the tests reuse them.

// 90 consecutive days ending on `end`, oldest first, as `renderSkyline` takes them: [{ date: "YYYY-MM-DD", count }].
// `week` holds the last 7 counts; `history(weekday, i)` gives the count of each of the 83 days before them.
function calendar(end, week, history) {
  return Array.from({ length: 90 }, (_, i) => {
    const date = new Date(Date.parse(end) - (89 - i) * 864e5);
    return { date: date.toISOString().slice(0, 10), count: i < 83 ? history(date.getUTCDay(), i) : week[i - 83] };
  });
}

// Busy weekdays and quiet weekends (Sun..Sat): the usual level is 60.
const ordinary = (weekday) => [8, 34, 52, 41, 60, 48, 12][weekday];
// The history behind the week of 2026-12-28, rebuilt from the image that was live that day:
// a usual level of 289, and one day off 36 days before the end, which makes a 36-day streak.
const busy = (_, i) => ({ 5: 301, 19: 289, 26: 334, 40: 356, 53: 0, 61: 412, 75: 520 })[i] ?? 60 + ((i * 37) % 200);

export const scenarios = [
  {
    name: "busy-week",
    note: "Four days above the usual level. This is the week of 2026-12-28, when Wednesday (307) was drawn bigger than Thursday (420).",
    days: calendar("2026-12-28", [273, 307, 420, 776, 295, 101, 185], busy),
  },
  {
    name: "ordinary-week",
    note: "Every day below the usual level: heights are measured against that level, not against the busiest day of the week.",
    days: calendar("2026-11-13", [10, 6, 38, 55, 27, 49, 44], ordinary),
  },
  {
    name: "spike",
    note: "One day far beyond the limit: the scale stops growing, so the other days stay readable.",
    days: calendar("2026-12-23", [44, 38, 9, 6, 51, 2400, 30], ordinary),
  },
  {
    name: "days-off",
    note: "Days without contributions become empty lots, and today has not started yet.",
    days: calendar("2026-12-24", [12, 0, 0, 31, 0, 18, 0], ordinary),
  },
  {
    name: "empty-week",
    note: "Nothing in the last 7 days: no building, no streak and no star.",
    days: calendar("2026-12-27", [0, 0, 0, 0, 0, 0, 0], ordinary),
  },
  {
    name: "after-a-break",
    note: "The first contributions after three months off: the usual level comes from this week alone.",
    days: calendar("2026-12-26", [0, 0, 3, 12, 0, 40, 6], () => 0),
  },
  {
    name: "large-numbers",
    note: "Six-digit counts on every day: the labels must still fit.",
    days: calendar("2026-12-25", Array(7).fill(123456), () => 123456),
  },
];
