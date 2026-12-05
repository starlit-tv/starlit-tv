import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dayKey, monthDays, parseCalendarRelease, shiftMonth } from "../js/core/calendar/calendarDates.js";
import { calendarEpisodes, isCalendarProfileRestricted, selectCalendarTargets } from "../js/core/calendar/calendarModel.js";
import { calendarCacheFor, clearCalendarCache, loadCalendarSchedules } from "../js/core/calendar/calendarCache.js";

const NOW = new Date(2026, 11, 5, 12).getTime();
const target = (id, rest = {}) => ({ id, type: "series", name: id, addonBaseUrl: "", ...rest });

test("date-only values stay on their original date, timestamps use local dates", () => {
  assert.deepEqual(parseCalendarRelease("2024-02-29"), { day: "2024-02-29", time: null });
  const timestamp = "2026-12-05T00:15:00+02:00";
  const expected = new Date(timestamp);
  assert.deepEqual(parseCalendarRelease(timestamp), { day: dayKey(expected), time: expected.getTime() });
  for (const invalid of ["2026-02-29", "2026-04-31", "2026-00-05", "2026-12", "2026-12-05T24:00:00Z",
    "2026-12-05T12:00", "TBA", "", null]) {
    assert.equal(parseCalendarRelease(invalid), null, String(invalid));
  }
});

test("calendar month rows align leap days and year boundaries", () => {
  const leap = monthDays("2024-02");
  assert.equal(leap.length, 35);
  assert.equal(leap[3], "2024-02-01");
  assert.equal(leap[31], "2024-02-29");
  assert.equal(monthDays("2026-12").filter(Boolean).length, 31);
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2027-01", -1), "2026-12");
});

test("recent progress precedes followed library series, retaining the exact source identity", () => {
  const library = [
    target("kitsu:42", { type: "anime", addonBaseUrl: "https://metadata.invalid/addon" }),
    target("saved", { listedAt: NOW }),
    target("paused", { listKeys: ["simkl:status:hold"] }),
    target("dropped", { listKeys: ["simkl:status:dropped"] }),
    target("dynamic", { listKeys: ["mdblist:dynamic:7"] }),
    target("movie", { type: "movie" }),
    target("server:1:2")
  ];
  const progress = [
    { contentId: "kitsu:42", contentType: "anime", updatedAt: NOW },
    { contentId: "recent", contentType: "tv", updatedAt: NOW - 1 },
    { contentId: "paused", contentType: "series", updatedAt: NOW },
    { contentId: "old", contentType: "series", updatedAt: NOW - 91 * 86400000 }
  ];
  const selected = selectCalendarTargets({ library, progress, now: NOW });
  assert.deepEqual(selected.map((item) => item.id), ["kitsu:42", "recent", "saved", "old"]);
  assert.equal(selected[0].addonBaseUrl, "https://metadata.invalid/addon");
  assert.equal(selected[1].type, "series");
  assert.equal(selectCalendarTargets({ library: Array.from({ length: 200 }, (_, index) => target(String(index))) }).length, 150);
});

test("episode schedules require genuine dates and preserve provider video IDs", () => {
  const series = target("custom:series");
  const metadata = { name: "Synthetic title", videos: [
    { id: "custom:episode:01", season: 1, episode: 1, released: "2026-12-05", title: "First" },
    { id: "duplicate", season: 1, episode: 1, released: "2026-12-05" },
    { id: "no-date", season: 1, episode: 2 },
    { id: "special", season: 0, episode: 1, released: "2026-12-05" },
    { id: "too-old", season: 1, episode: 3, released: "2025-12-05" },
    { id: "invalid", season: 1, episode: 4, released: "2026-11-31" },
    { id: "no-number", released: "2026-12-05" },
    { id: "custom:episode:05", season: 1, episode: 5, released: "2026-12-06T15:00:00Z" }
  ] };
  const entries = calendarEpisodes(series, metadata, "https://metadata.invalid/addon", NOW);
  assert.deepEqual(entries.map((entry) => entry.videoId), ["custom:episode:01", "custom:episode:05"]);
  assert.equal(entries[0].id, "custom:series");
  assert.equal(entries[0].addonBaseUrl, "https://metadata.invalid/addon");
  assert.equal(entries[0].title, "First");
  const many = Array.from({ length: 120 }, (_, index) => ({
    id: String(index), season: 1, episode: index + 1,
    released: index < 60 ? "2026-12-04" : "2026-12-06"
  }));
  const limited = calendarEpisodes(series, { videos: many }, "", NOW);
  assert.equal(limited.length, 60);
  assert.equal(limited.filter((entry) => entry.day === "2026-12-06").length, 30);
});

test("explicit restricted profile never widens the metadata surface", () => {
  assert.equal(isCalendarProfileRestricted({ isKids: true }), true);
  assert.equal(isCalendarProfileRestricted({ kids_mode: "TRUE" }), true);
  assert.equal(isCalendarProfileRestricted({ isKids: "false" }), false);
  assert.equal(isCalendarProfileRestricted({ id: "1" }), false);
});

test("schedule loader caps concurrent requests, reuses successes and backs off failures", async () => {
  const entries = new Map();
  const targets = Array.from({ length: 18 }, (_, index) => target(String(index)));
  let requests = 0;
  let active = 0;
  let peak = 0;
  let now = NOW;
  const reports = [];
  const load = () => loadCalendarSchedules(targets, entries, {
    fetchSchedule: async (item) => {
      requests++;
      active++;
      peak = Math.max(peak, active);
      await Promise.resolve();
      active--;
      return item.id === "0" ? null : [{ id: item.id }];
    },
    isCurrent: () => true,
    onUpdate: (report) => reports.push(report),
    now: () => now
  });
  await load();
  assert.equal(peak, 3);
  assert.equal(requests, 18);
  assert.equal(reports.at(-1).completed, 18);
  assert.equal(reports.at(-1).failures, 1);
  assert.equal(reports.at(-1).episodes.length, 17);
  await load();
  assert.equal(requests, 18);
  now += 31 * 60 * 1000;
  await load();
  assert.equal(requests, 19);
});

test("abandoned loads stop scheduling, reporting and caching after scope invalidation", async () => {
  const entries = new Map();
  const pending = [];
  const reports = [];
  let active = true;
  const loading = loadCalendarSchedules(Array.from({ length: 20 }, (_, index) => target(String(index))), entries, {
    fetchSchedule: () => new Promise((resolve) => pending.push(resolve)),
    isCurrent: () => active,
    onUpdate: (report) => reports.push(report)
  });
  assert.equal(pending.length, 3);
  active = false;
  pending.forEach((resolve) => resolve([{ id: "private" }]));
  await loading;
  assert.equal(pending.length, 3);
  assert.equal(entries.size, 0);
  assert.equal(reports.length, 1);
});

test("cache entries are isolated by profile and enabled source scope", () => {
  const a = calendarCacheFor("account-a/profile-1/source-a");
  a.set("private", { episodes: [] });
  assert.equal(calendarCacheFor("account-a/profile-1/source-a").size, 1);
  assert.equal(calendarCacheFor("account-a/profile-2/source-a").size, 0);
  assert.equal(calendarCacheFor("account-a/profile-1/source-a").size, 0);
  clearCalendarCache();
});

test("each supported locale contains every calendar message exactly once", () => {
  const root = fileURLToPath(new URL("../res/", import.meta.url));
  const keys = ["calendar_title", "calendar_back", "calendar_previous_month", "calendar_next_month",
    "calendar_today", "calendar_month", "calendar_agenda", "calendar_empty", "calendar_more",
    "calendar_unavailable", "calendar_partial"];
  for (const locale of readdirSync(root).filter((entry) => /^values(?:-|$)/.test(entry))) {
    const xml = readFileSync(root + locale + "/strings.xml", "utf8");
    for (const key of keys) {
      assert.equal((xml.match(new RegExp('<string name="' + key + '">[^<]+</string>', "g")) || []).length, 1, locale + "/" + key);
    }
  }
});
