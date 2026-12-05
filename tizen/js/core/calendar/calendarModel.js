import { dayKey, parseCalendarRelease } from "./calendarDates.js";

export const MAX_CALENDAR_TARGETS = 150;
export const MAX_CALENDAR_EPISODES = 60;
const DAY_MS = 86400000;
const RECENT_MS = 90 * DAY_MS;

function seriesType(type) {
  const value = String(type || "").toLowerCase();
  if (value === "tv") return "series";
  return value === "series" || value === "anime" ? value : "";
}

function targetFrom(item) {
  const id = String(item.contentId || item.id || "").trim();
  const type = seriesType(item.contentType || item.type);
  if (!id || !type || /^server:/i.test(id)) return null;
  return {
    id,
    type,
    name: String(item.title || item.name || id),
    addonBaseUrl: String(item.addonBaseUrl || "")
  };
}

function targetKey(target) {
  return `${target.type}:${target.id}`;
}

function isPaused(item) {
  return (item.listKeys || []).some((key) => /^simkl:status:(hold|dropped)$/.test(key));
}

function isFollowed(item) {
  const keys = item.listKeys || [];
  return !keys.length || keys.some((key) => !/^mdblist:(dynamic|external|liked):/.test(key));
}

export function selectCalendarTargets({ library = [], progress = [], watched = [], now = Date.now() }) {
  const excluded = new Set(library.filter(isPaused).map(targetFrom).filter(Boolean).map(targetKey));
  const saved = library.filter((item) => isFollowed(item) && !isPaused(item)).slice().sort(
    (a, b) => Number(b.listedAt || b.updatedAt || 0) - Number(a.listedAt || a.updatedAt || 0)
  );
  const history = progress.concat(watched).slice().sort(
    (a, b) => Number(b.watchedAt || b.updatedAt || 0) - Number(a.watchedAt || a.updatedAt || 0)
  );
  const savedTargets = new Map(saved.map(targetFrom).filter(Boolean).map((target) => [targetKey(target), target]));
  const targets = new Map();
  const follow = (item) => {
    const target = targetFrom(item);
    if (!target) return;
    const key = targetKey(target);
    if (targets.size >= MAX_CALENDAR_TARGETS || excluded.has(key) || targets.has(key)) return;
    // Keep the installed source identity from the library when history is sparse.
    targets.set(key, savedTargets.get(key) || target);
  };
  history.filter((item) => Number(item.watchedAt || item.updatedAt || 0) >= now - RECENT_MS).forEach(follow);
  saved.forEach(follow);
  history.forEach(follow);
  return Array.from(targets.values());
}

export function calendarEpisodes(target, meta, addonBaseUrl, now = Date.now()) {
  const oldest = dayKey(new Date(now - 62 * DAY_MS));
  const today = dayKey(new Date(now));
  const newest = dayKey(new Date(now + 366 * DAY_MS));
  const byEpisode = new Map();
  for (const video of Array.isArray(meta?.videos) ? meta.videos : []) {
    const id = String(video.id || "").trim();
    const season = Number(video.season);
    const episode = Number(video.episode);
    const release = parseCalendarRelease(video.released);
    if (!id || !Number.isInteger(season) || season < 1 || !Number.isInteger(episode) || episode < 1 ||
        !release || release.day < oldest || release.day > newest) continue;
    const key = `${season}:${episode}`;
    if (byEpisode.has(key)) continue;
    byEpisode.set(key, {
      ...target,
      name: String(meta.name || target.name),
      addonBaseUrl,
      videoId: id,
      season,
      episode,
      title: String(video.title || video.name || ""),
      ...release
    });
  }
  const dated = sortCalendarEpisodes(Array.from(byEpisode.values()));
  const upcoming = dated.filter((entry) => entry.day >= today);
  const past = dated.filter((entry) => entry.day < today);
  const upcomingLimit = Math.min(upcoming.length, Math.max(MAX_CALENDAR_EPISODES / 2, MAX_CALENDAR_EPISODES - past.length));
  return past.slice(Math.max(0, past.length - (MAX_CALENDAR_EPISODES - upcomingLimit)))
    .concat(upcoming.slice(0, upcomingLimit));
}

export function sortCalendarEpisodes(entries) {
  return entries.slice().sort((a, b) =>
    a.day.localeCompare(b.day) || (a.time ?? -1) - (b.time ?? -1) ||
    a.name.localeCompare(b.name) || a.season - b.season || a.episode - b.episode ||
    a.id.localeCompare(b.id)
  );
}

// The current TV profile model has no age-rating policy. If a synced profile
// explicitly declares a restriction, do not broaden its view through addons.
export function isCalendarProfileRestricted(profile = {}) {
  const enabled = (value) => value === true || value === 1 || /^(1|true)$/i.test(String(value || ""));
  return ["isKids", "isKidsProfile", "is_kids", "is_kids_profile", "kidsMode", "kids_mode",
    "isChild", "is_child", "isRestricted", "is_restricted"].some((key) => enabled(profile[key]));
}
