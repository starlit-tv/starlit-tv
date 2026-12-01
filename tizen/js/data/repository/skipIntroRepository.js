import { TmdbService } from "../../core/tmdb/tmdbService.js";
import { TMDB_API_KEY } from "../../config.js";
import { AnimeSkipSettingsStore } from "../local/animeSkipSettingsStore.js";
import { animeIdResolver } from "./animeIdResolver.js";
import { createSkipLookupCache, SkipLookupError, withSkipLookupDeadline } from "./skipLookupRequest.js";
import { fetchTitleIntervals, fetchAniSkipIntervals, fetchAnimeSkipIntervals, clearSkipProviderCaches } from "./skipProviders.js";

export { mapIntroDbSegmentsToSkipIntervals, mapAniSkipPayload, animeSkipTimestampsToIntervals } from "./skipProviderPayloads.js";

const cache = createSkipLookupCache();

function normalizeImdbId(value) {
  const id = String(value || "").trim().split(":")[0];
  return /^tt\d+$/i.test(id) ? id.toLowerCase() : "";
}

function normalizeTmdbId(value) {
  const parts = String(value || "").trim().split(":");
  if (parts.length === 1) return /^\d+$/.test(parts[0]) ? parts[0] : "";
  if (!["tmdb", "movie", "series", "tv"].includes(parts[0].toLowerCase())) return "";
  return parts.slice(1).find((part) => /^\d+$/.test(part)) || "";
}

function positiveInteger(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function seasonInteger(value) {
  const number = Number(value);
  return value != null && value !== "" && Number.isInteger(number) && number >= 0 ? number : null;
}

/** Canonical episode IDs take precedence over ambiguous add-on metadata. */
export function resolveSkipEpisodeIdentity(imdbId, season, episode, options = {}) {
  const videoId = String(options.videoId || "").trim();
  const contentId = String(options.contentId || "").trim();
  const parts = videoId.split(":");
  const explicitImdb = normalizeImdbId(videoId);
  const titleId = explicitImdb || normalizeImdbId(imdbId) || normalizeImdbId(contentId);
  const titleSeason = (explicitImdb ? seasonInteger(parts[1]) : null) ?? seasonInteger(season);
  const titleEpisode = (explicitImdb ? positiveInteger(parts[2]) : null) ?? positiveInteger(episode);
  const direct = (explicitImdb ? "" : videoId).match(/^(mal|anilist|kitsu):([1-9]\d*)(?::.*)?$/i) ||
    (!explicitImdb && contentId.match(/^(mal|anilist|kitsu):([1-9]\d*)$/i));
  const localEpisode = direct && /^(mal|anilist|kitsu):\d+:/i.test(videoId)
    ? positiveInteger(parts[parts.length - 1]) : null;
  return {
    imdbId: titleId,
    tmdbId: normalizeTmdbId(options.tmdbId) || normalizeTmdbId(contentId) || normalizeTmdbId(videoId),
    season: titleSeason,
    episode: localEpisode ?? titleEpisode,
    direct: direct ? { service: direct[1].toLowerCase(), id: direct[2] } : null,
    contentId, videoId
  };
}

function titleTasks(getIdentity) {
  return ["introdb", "theintrodb"].map((provider) => ({
    provider,
    load: async () => {
      const { imdbId, season, episode } = await getIdentity() || {};
      if (!imdbId) return [];
      return cache.get(JSON.stringify([provider, imdbId, season, episode]),
        () => fetchTitleIntervals(provider, imdbId, season, episode));
    }
  }));
}

function once(load) {
  let promise;
  return () => promise || (promise = Promise.resolve().then(load));
}

async function resolveTitleImdb(identity, type) {
  if (identity.imdbId) return identity.imdbId;
  if (!identity.tmdbId || !TMDB_API_KEY) return "";
  return cache.get(JSON.stringify(["tmdb", type, identity.tmdbId]),
    async () => {
      // TMDB's shared resolver returns null for both missing IDs and failed
      // requests. Do not retain that ambiguous outcome as successful metadata.
      const id = normalizeImdbId(await withSkipLookupDeadline(() => TmdbService.tmdbToImdb(identity.tmdbId, type)));
      if (!id) throw new SkipLookupError();
      return id;
    });
}

async function animeLookup(identity, getTitleImdb) {
  if (!identity.direct && (identity.season == null || identity.season === 0)) return null;
  const imdbId = identity.direct ? identity.imdbId : await getTitleImdb();
  const ids = await animeIdResolver.resolveAnimeIds({
    imdbId, contentId: identity.contentId, videoId: identity.videoId, season: identity.direct ? null : identity.season
  });
  if (!ids) return null;
  if (identity.direct) {
    return { ...ids, [identity.direct.service]: identity.direct.id, episode: identity.episode };
  }
  const episode = ids.simklId != null
    ? await animeIdResolver.resolveAnimeEpisode({
        simklId: ids.simklId, season: identity.season, episode: identity.episode, seasonVerified: ids.seasonVerified
      })
    : ids.seasonVerified || identity.season === 1 ? identity.episode : null;
  return episode ? { ...ids, episode } : null;
}

async function titleLookupForSeries(identity, getTitleImdb, getMappedAnime) {
  if (!identity.direct) {
    return { imdbId: await getTitleImdb(), season: identity.season, episode: identity.episode };
  }
  // An anime-local episode number is not necessarily the title's TVDB number.
  const mapped = await getMappedAnime();
  const imdbId = normalizeImdbId(mapped?.imdb);
  if (!imdbId || (identity.imdbId && identity.imdbId !== imdbId) || !mapped?.simklId) return null;
  const title = await animeIdResolver.resolveTitleEpisode(mapped.simklId, identity.episode);
  return title ? { imdbId, ...title } : null;
}

function animeTasks(identity, getMappedAnime, options) {
  const settings = AnimeSkipSettingsStore.get();
  const duration = Number(options.durationSeconds);
  const durationKey = Number.isFinite(duration) && duration > 0 ? Math.round(duration * 1000) / 1000 : 0;
  const direct = identity.direct;
  // A direct MAL ID can be used without waiting for a supplementary mapping.
  const tasks = [];
  if (!options.deferAniSkip) tasks.push({
    provider: "aniskip",
    load: async () => {
      const match = direct?.service === "mal"
        ? { mal: direct.id, episode: identity.episode } : await getMappedAnime();
      return match?.mal ? cache.get(JSON.stringify(["aniskip", match.mal, match.episode, durationKey]),
        () => fetchAniSkipIntervals(match.mal, match.episode, durationKey)) : [];
    }
  });
  if (settings?.enabled && settings.clientId) tasks.push({
    provider: "animeskip",
    load: async () => {
      const match = direct?.service === "anilist"
        ? { anilist: direct.id, episode: identity.episode } : await getMappedAnime();
      return match?.anilist ? fetchAnimeSkipIntervals(match.anilist, match.episode, settings) : [];
    }
  });
  return tasks;
}

/** Publish independently settled results; failed providers do not erase successful ones. */
async function collectCandidates(tasks, onUpdate) {
  const results = new Map();
  let retryable = false;
  let remaining = tasks.length;
  const candidates = () => tasks.flatMap(({ provider }) => results.get(provider) || []);
  const publish = () => onUpdate?.(candidates(), { complete: remaining === 0, retryable });
  if (!tasks.length) publish();
  await Promise.all(tasks.map(async ({ provider, load }) => {
    try {
      results.set(provider, await load());
    } catch (error) {
      if (error?.intervals?.length) results.set(provider, error.intervals);
      if (error?.retryable !== false) retryable = true;
    } finally {
      remaining -= 1;
      publish();
    }
  }));
  return candidates();
}

export const skipIntroRepository = {
  async getSkipIntervals(imdbId, season, episode, options = {}) {
    const identity = resolveSkipEpisodeIdentity(imdbId, season, episode, options);
    if (!identity.episode || (!identity.direct && identity.season == null)) {
      options.onUpdate?.([], { complete: true, retryable: false });
      return [];
    }
    const getTitleImdb = once(() => resolveTitleImdb(identity, "series"));
    const getMappedAnime = once(() => cache.get(JSON.stringify(["anime-lookup", identity]),
      () => animeLookup(identity, getTitleImdb)));
    const getTitle = once(() => titleLookupForSeries(identity, getTitleImdb, getMappedAnime));
    const tasks = [...titleTasks(getTitle), ...animeTasks(identity, getMappedAnime, options)];
    return collectCandidates(tasks, options.onUpdate);
  },

  async getMovieSkipIntervals(options = {}) {
    const identity = resolveSkipEpisodeIdentity(options.imdbId, null, null, options);
    const getTitle = once(async () => ({ imdbId: await resolveTitleImdb(identity, "movie"), season: null, episode: null }));
    const tasks = titleTasks(getTitle);
    return collectCandidates(tasks, options.onUpdate);
  },

  clearCache() {
    cache.clear();
    clearSkipProviderCaches();
    animeIdResolver.clearCache();
  }
};
