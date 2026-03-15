import { DAYS } from "../constants";

/** Returns today as YYYY-MM-DD. */
export const todayStr = () => new Date().toISOString().slice(0, 10);

/** Parses a YYYY-MM-DD string into a Date object. */
export const parseDate = (str) => {
  const [yyyy, mm, dd] = str.split("-").map(Number);
  return new Date(yyyy, mm - 1, dd);
};

/** "2026-03-14" → "Friday, March 14" */
export const formatDisplayDate = (dateStr) =>
  parseDate(dateStr).toLocaleDateString("en-US", {
    weekday: "long",
    month:   "long",
    day:     "numeric",
  });

/** "2026-03-14" → "Friday" */
export const getDayName = (dateStr) => DAYS[parseDate(dateStr).getDay()];

/** Seconds → "MM:SS" */
export const fmtTime = (secs) => {
  const m = Math.floor(secs / 60).toString().padStart(2, "0");
  const s = (secs % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
};