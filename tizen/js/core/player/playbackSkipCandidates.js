import { segmentCategory, END_OF_VIDEO_EPSILON_SECONDS } from "./skipIntervalRules.js";
import { mergeSkipIntervals } from "./chapterSkipIntervals.js";

const TITLE_PRIORITY = ["introdb", "animeskip", "aniskip", "theintrodb"];
const OPENING_PRIORITY = ["animeskip", "aniskip", "introdb", "theintrodb"];
const DURATION_TOLERANCE_SECONDS = 3;

function validateCandidate(interval, duration) {
  const start = Number(interval?.startTime ?? NaN);
  const end = interval?.type === "post-credits" && interval.openEnded === true
    ? duration : Number(interval?.endTime ?? NaN);
  const referenceLength = Number(interval?.episodeLength);
  if (!segmentCategory(interval?.type) || !Number.isFinite(start) || !Number.isFinite(end) ||
      start < 0 || start >= duration || end <= start || end > duration + END_OF_VIDEO_EPSILON_SECONDS) return null;
  if (Number.isFinite(referenceLength) && referenceLength > 0 &&
      Math.abs(duration - referenceLength) > DURATION_TOLERANCE_SECONDS) return null;
  return { ...interval, startTime: start, endTime: Math.min(end, duration) };
}

function candidatePriority(interval) {
  const priority = segmentCategory(interval.type) === "opening" ? OPENING_PRIORITY : TITLE_PRIORITY;
  const rank = priority.indexOf(interval.provider);
  return rank < 0 ? priority.length : rank;
}

function durationDistance(interval, duration) {
  const length = Number(interval.episodeLength);
  return Number.isFinite(length) && length > 0 ? Math.abs(length - duration) : Infinity;
}

function pickProviderCandidates(intervals, duration) {
  const candidates = intervals.map((interval) => validateCandidate(interval, duration)).filter(Boolean);
  const selected = new Map();
  candidates.sort((left, right) => candidatePriority(left) - candidatePriority(right) ||
    durationDistance(left, duration) - durationDistance(right, duration));
  for (const interval of candidates) {
    const category = segmentCategory(interval.type);
    if (!selected.has(category)) selected.set(category, interval);
  }
  // Keep all confirmed scene boundaries for conservative credit protection.
  const scenes = candidates.filter((interval) => segmentCategory(interval.type) === "post-credits");
  selected.delete("post-credits");
  return [...selected.values(), ...scenes];
}

/** Select only after the actual source is loaded. A valid fallback survives an invalid primary. */
export function selectPlaybackSkipIntervals(apiCandidates = [], chapterCandidates = [], durationSeconds = 0, localCandidates = []) {
  const duration = Number(durationSeconds);
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const chapters = chapterCandidates.map((interval) => validateCandidate(interval, duration)).filter(Boolean);
  const providers = pickProviderCandidates(apiCandidates, duration);
  const selected = mergeSkipIntervals(providers, chapters);
  const occupied = new Set([...providers, ...chapters].map((interval) => segmentCategory(interval.type)));
  const local = localCandidates.map((interval) => validateCandidate(interval, duration)).filter((interval) =>
    interval?.provider === "local-audio" && interval.manualOnly === true &&
    ["opening", "ending"].includes(segmentCategory(interval.type)) &&
    !occupied.has(segmentCategory(interval.type)) &&
    !selected.some((other) => interval.startTime < other.endTime && interval.endTime > other.startTime));
  return [...selected, ...local];
}
