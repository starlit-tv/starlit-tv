import { ANIME_SKIP_API_URL, ANISKIP_API_URL, INTRODB_API_URL } from "../../config.js";
import { fetchSkipJson, createSkipLookupCache, SkipLookupError } from "./skipLookupRequest.js";
import {
  mapIntroDbSegmentsToSkipIntervals, mapTheIntroDbPayload, mapAniSkipPayload,
  animeSkipEpisodeCandidates, matchAnimeSkipEpisodes
} from "./skipProviderPayloads.js";

const THEINTRODB_MEDIA_URL = "https://api.theintrodb.org/v4/media";
const showCache = createSkipLookupCache();
const episodeCache = createSkipLookupCache(12);

function normalizeBaseUrl(value) {
  const url = String(value || "").trim();
  return url && (url.endsWith("/") ? url : `${url}/`);
}

export async function fetchTitleIntervals(provider, imdbId, season = null, episode = null) {
  const base = normalizeBaseUrl(INTRODB_API_URL);
  if (!imdbId || (provider === "introdb" && !base)) return [];
  const isMovie = season == null || episode == null;
  const url = provider === "introdb" ? new URL("segments", base) : new URL(THEINTRODB_MEDIA_URL);
  url.searchParams.set("imdb_id", imdbId);
  if (!isMovie) {
    url.searchParams.set("season", String(season));
    url.searchParams.set("episode", String(episode));
  } else if (provider === "introdb") {
    url.searchParams.set("is_movie", "true");
  }
  const payload = await fetchSkipJson(url.toString());
  if (payload != null && (typeof payload !== "object" || Array.isArray(payload))) throw new SkipLookupError();
  return provider === "introdb"
    ? mapIntroDbSegmentsToSkipIntervals(payload, { isMovie })
    : mapTheIntroDbPayload(payload, isMovie);
}

export async function fetchAniSkipIntervals(malId, episode, durationSeconds = 0) {
  const base = normalizeBaseUrl(ANISKIP_API_URL);
  if (!base || !malId || !Number.isInteger(episode) || episode <= 0) return [];
  const url = new URL(`skip-times/${encodeURIComponent(malId)}/${episode}`, base);
  ["op", "ed", "recap", "mixed-op", "mixed-ed"].forEach((type) => url.searchParams.append("types[]", type));
  const fetchForDuration = async (duration) => {
    url.searchParams.set("episodeLength", String(duration || 0));
    const payload = await fetchSkipJson(url.toString());
    if (payload != null && (typeof payload.found !== "boolean" ||
        (payload.found && !Array.isArray(payload.results)))) throw new SkipLookupError();
    return mapAniSkipPayload(payload);
  };
  const exact = await fetchForDuration(durationSeconds);
  if (exact.length || !durationSeconds) return exact;
  // An unfiltered response is useful only when the submitted file's runtime
  // is present. The playback validator rejects incompatible editions.
  return (await fetchForDuration(0)).filter((interval) => interval.episodeLength > 0);
}

async function animeSkipQuery(settings, query, field) {
  const base = normalizeBaseUrl(ANIME_SKIP_API_URL);
  const payload = await fetchSkipJson(new URL("graphql", base).toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Client-ID": settings.clientId },
    body: JSON.stringify({ query })
  });
  const result = payload?.data?.[field];
  if (!Array.isArray(result)) throw new SkipLookupError();
  return result;
}

export async function fetchAnimeSkipIntervals(anilistId, episode, settings) {
  if (!normalizeBaseUrl(ANIME_SKIP_API_URL) || !settings?.enabled || !settings?.clientId ||
      !anilistId || !Number.isInteger(episode) || episode <= 0) return [];
  const showKey = JSON.stringify([settings.clientId, anilistId]);
  const shows = await showCache.get(showKey, () => animeSkipQuery(settings,
    `{ findShowsByExternalId(service: ANILIST, serviceId: ${JSON.stringify(String(anilistId))}) { id } }`,
    "findShowsByExternalId"));
  const ids = [...new Set(shows.map((show) => String(show?.id || "").trim()).filter(Boolean))].slice(0, 5);
  const results = await Promise.allSettled(ids.map((id) => episodeCache.get(JSON.stringify([settings.clientId, id]),
    () => animeSkipQuery(settings,
      `{ findEpisodesByShowId(showId: ${JSON.stringify(id)}) { season number baseDuration timestamps { at type { name } } } }`,
      "findEpisodesByShowId"))));
  // An AniList entry uses anime-local numbering. Do not retry with a different season.
  const episodes = results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  const matching = matchAnimeSkipEpisodes(episodes, episode);
  const intervals = animeSkipEpisodeCandidates(matching);
  const failures = results.filter((result) => result.status === "rejected");
  if (failures.length) {
    const error = new SkipLookupError(failures.some((result) => result.reason?.retryable !== false));
    error.intervals = intervals;
    throw error;
  }
  return intervals;
}

export function clearSkipProviderCaches() {
  showCache.clear();
  episodeCache.clear();
}
