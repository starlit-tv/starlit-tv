// Date-only releases are calendar dates, not UTC instants. Timed releases
// carry an explicit offset and are grouped on the viewer's local calendar.
export function dayKey(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dateFromDay(day) {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date, 12);
}

export function parseCalendarRelease(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2}))?$/.exec(String(value || "").trim());
  if (!match) return null;
  const year = Number(match[1]);
  const day = match[0].slice(0, 10);
  if (year < 1900 || dayKey(dateFromDay(day)) !== day) return null;
  if (!match[4]) return { day, time: null };
  if (Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6] || 0) > 59) return null;
  const time = Date.parse(match[0]);
  return Number.isFinite(time) ? { day: dayKey(new Date(time)), time } : null;
}

export function shiftMonth(month, delta) {
  const date = dateFromDay(`${month}-01`);
  date.setMonth(date.getMonth() + delta);
  return dayKey(date).slice(0, 7);
}

// Monday-first rows with empty cells outside the displayed month.
export function monthDays(month) {
  const first = dateFromDay(`${month}-01`);
  const offset = (first.getDay() + 6) % 7;
  const days = new Array(offset).fill(null);
  const date = new Date(first.getTime());
  while (date.getMonth() === first.getMonth()) {
    days.push(dayKey(date));
    date.setDate(date.getDate() + 1);
  }
  while (days.length % 7) days.push(null);
  return days;
}

export function formatCalendarDate(day, locale, options) {
  try {
    return dateFromDay(day).toLocaleDateString(locale, options);
  } catch (_) {
    return dateFromDay(day).toLocaleDateString(undefined, options);
  }
}
