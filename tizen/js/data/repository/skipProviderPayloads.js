import { segmentCategory } from "../../core/player/skipIntervalRules.js";

function positiveDuration(value) {
  const duration = Number(value);
  return Number.isFinite(duration) && duration > 0 ? duration : null;
}

function interval(startTime, endTime, type, provider, episodeLength = null) {
  if (type === "post-credits" && Number.isFinite(startTime) && startTime >= 0 && !Number.isFinite(endTime)) {
    // A scene start is useful for safety even when its end is unknown.
    // Only the active file may resolve this non-skippable boundary.
    return { startTime, endTime: null, type, provider, openEnded: true,
      ...(episodeLength ? { episodeLength } : {}) };
  }
  if (!type || !Number.isFinite(startTime) || !Number.isFinite(endTime) ||
      startTime < 0 || endTime <= startTime) return null;
  return { startTime, endTime, type, provider, ...(episodeLength ? { episodeLength } : {}) };
}

export function mapIntroDbSegmentsToSkipIntervals(data = {}, { isMovie = false } = {}) {
  return [
    ["intro", data?.intro], ["recap", data?.recap],
    [isMovie ? "movie-credits" : "outro", data?.outro],
    ["post-credits", data?.post_credits]
  ].map(([type, segment]) => {
    const start = Number(segment?.start_sec ?? NaN);
    const end = Number(segment?.end_sec ?? NaN);
    return interval(Number.isFinite(start) ? start : Number(segment?.start_ms ?? NaN) / 1000,
      Number.isFinite(end) ? end : Number(segment?.end_ms ?? NaN) / 1000, type, "introdb");
  }).filter(Boolean);
}

export function mapTheIntroDbPayload(payload, isMovie) {
  return [
    ["intro", payload?.intro], ["recap", payload?.recap],
    [isMovie ? "movie-credits" : "outro", payload?.credits],
    ["post-credits", payload?.post_credits]
  ].flatMap(([type, segments]) => (Array.isArray(segments) ? segments : []).map((segment) => {
    const mayStartAtZero = type === "intro" || type === "recap";
    const start = Number(segment?.start_ms ?? (mayStartAtZero ? 0 : NaN)) / 1000;
    const end = Number(segment?.end_ms ?? NaN) / 1000;
    return interval(start, end, type, "theintrodb");
  })).filter(Boolean);
}

export function mapAniSkipPayload(payload = {}) {
  if (!payload?.found || !Array.isArray(payload.results)) return [];
  return payload.results.map((result) => {
    const type = String(result?.skipType || "").trim();
    return segmentCategory(type) ? interval(Number(result?.interval?.startTime ?? NaN),
      Number(result?.interval?.endTime ?? NaN), type, "aniskip", positiveDuration(result?.episodeLength)) : null;
  }).filter(Boolean);
}

function animeSkipType(name) {
  switch (String(name || "").trim().toLowerCase()) {
    case "intro":
    case "new intro": return "op";
    case "credits":
    case "new credits": return "ed";
    case "mixed intro": return "mixed-op";
    case "mixed credits": return "mixed-ed";
    case "recap": return "recap";
    case "post credits":
    case "post-credits":
    case "after credits": return "post-credits";
    default: return null;
  }
}

/** A trailing timestamp is a start, not evidence that everything after it is skippable. */
export function animeSkipTimestampsToIntervals(timestamps = [], baseDuration = null) {
  const sorted = (Array.isArray(timestamps) ? timestamps : [])
    .map((timestamp) => ({ at: Number(timestamp?.at ?? NaN), name: timestamp?.type?.name }))
    .filter((timestamp) => Number.isFinite(timestamp.at) && timestamp.at >= 0)
    .sort((left, right) => left.at - right.at);
  return sorted.map((timestamp, index) => {
    const end = sorted[index + 1]?.at;
    const type = animeSkipType(timestamp.name);
    const duration = positiveDuration(baseDuration);
    return interval(timestamp.at, end, type, "animeskip", duration);
  }).filter(Boolean);
}

/** Keep all viable community editions until the active playback duration is known. */
export function animeSkipEpisodeCandidates(episodes = []) {
  return (Array.isArray(episodes) ? episodes : []).map((episode) =>
    animeSkipTimestampsToIntervals(episode?.timestamps, episode?.baseDuration))
    .filter((intervals) => intervals.length)
    .sort((left, right) => {
      const coverage = (items) => new Set(items.map((item) => segmentCategory(item.type))).size;
      return coverage(right) - coverage(left) || right.length - left.length;
    }).flat();
}

export function matchAnimeSkipEpisodes(episodes, episode, season = null) {
  const matching = (Array.isArray(episodes) ? episodes : [])
    .filter((entry) => Number(entry?.number) === Number(episode));
  if (season != null) {
    return matching.filter((entry) => entry?.season != null && Number(entry.season) === Number(season));
  }
  // With an anime-local number, an ambiguous show-level season cannot be guessed.
  const seasons = new Set(matching.map((entry) => entry?.season == null ? "" : String(entry.season)));
  return seasons.size <= 1 ? matching : [];
}
