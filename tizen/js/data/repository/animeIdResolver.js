import { SIMKL_API_URL, SIMKL_APP_NAME, SIMKL_CLIENT_ID } from "../../config.js";
import { fetchSkipJson, createSkipLookupCache, SkipLookupError } from "./skipLookupRequest.js";
// Resolves the anime-specific IDs (MAL / AniList / Kitsu) and the anime episode number for a
// show, using the same Simkl lookup Android's SimklIdResolver performs. Everything is best-effort
// and cached per show; a missing client id or a non-anime title simply returns null.
const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_LIMIT = 200;
const APP_VERSION = "1.0.0";
const idsCache = new Map();
const detailsCache = new Map();
const seasonsCache = new Map();
const episodesCache = new Map();
const publicCache = createSkipLookupCache();
function cacheSet(cache, key, value) {
  if (cache.size >= CACHE_LIMIT) {
    cache.delete(cache.keys().next().value);
  }
  const ttl = value == null || value.length === 0 ? 2 * 60 * 1000 : CACHE_TTL_MS;
  cache.set(key, { value, expiresAt: Date.now() + ttl });
}
function cacheGet(cache, key) {
  const entry = cache.get(key);
  if (!entry) {
    return undefined;
  }
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return entry.value;
}
function simklParams() {
  return `client_id=${encodeURIComponent(SIMKL_CLIENT_ID)}&app-name=${encodeURIComponent(SIMKL_APP_NAME)}&app-version=${encodeURIComponent(APP_VERSION)}`;
}
function normalizeAnimeId(value) {
  const match = String(value || "")
    .trim()
    .match(/^(mal|anilist|kitsu):([1-9]\d*)(?::.*)?$/i);
  return match ? { service: match[1].toLowerCase(), id: match[2] } : null;
}
async function simklDetails(simklId, type = "anime") {
  const id = Number(simklId);
  if (!Number.isFinite(id) || id <= 0) {
    return null;
  }
  const cached = cacheGet(detailsCache, id);
  if (cached !== undefined) {
    return cached;
  }
  const payload = await fetchSkipJson(
    `${SIMKL_API_URL}/${encodeURIComponent(type)}/${id}?extended=full&${simklParams()}`
  );
  if (payload != null && (typeof payload !== "object" || Array.isArray(payload))) throw new SkipLookupError();
  const value = payload;
  cacheSet(detailsCache, id, value);
  return value;
}
async function simklSearch(lookup) {
  if (!SIMKL_CLIENT_ID || !lookup?.service || !lookup?.id) {
    return null;
  }
  const key = `${lookup.service}:${lookup.id}`;
  const cached = cacheGet(idsCache, key);
  if (cached !== undefined) {
    return cached;
  }
  const payload = await fetchSkipJson(
    `${SIMKL_API_URL}/search/id?${lookup.service}=${encodeURIComponent(lookup.id)}&${simklParams()}`
  );
  if (payload != null && !Array.isArray(payload)) throw new SkipLookupError();
  const results = payload || [];
  const animeEntries = results.filter((item) => item?.type === "anime" && Number(item?.ids?.simkl) > 0);
  const ids = [...new Set(animeEntries.map((item) => Number(item.ids.simkl)))];
  const entry = ids.length === 1 ? animeEntries[0] : null;
  const value = entry
    ? {
        simklId: Number(entry.ids?.simkl) || null,
        type: String(entry.type || "").toLowerCase()
      }
    : null;
  cacheSet(idsCache, key, value);
  return value;
}
async function simklSeasonSibling(simklId, season) {
  const id = Number(simklId);
  const seasonNumber = Number(season);
  if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(seasonNumber) || seasonNumber <= 1) {
    return null;
  }
  const key = `${id}:${seasonNumber}`;
  const cached = cacheGet(seasonsCache, key);
  if (cached !== undefined) {
    return cached;
  }
  const payload = await fetchSkipJson(
    `${SIMKL_API_URL}/anime/${id}?extended=full_anime_seasons&${simklParams()}`
  );
  const seasons = Array.isArray(payload?.mapped_tvdb_seasons) ? payload.mapped_tvdb_seasons : [];
  const matches = [...new Set(seasons.filter((entry) => Number(entry?.tvdb_season) === seasonNumber)
    .map((entry) => Number(entry?.simkl_id)).filter((id) => Number.isInteger(id) && id > 0))];
  const siblingId = matches.length === 1 ? matches[0] : null;
  cacheSet(seasonsCache, key, siblingId);
  return siblingId;
}
function idsFromDetails(details) {
  const ids = details?.ids || {};
  const pick = (key) => {
    const value = String(ids[key] ?? "").trim();
    return value || null;
  };
  return {
    mal: pick("mal"),
    anilist: pick("anilist"),
    kitsu: pick("kitsu"),
    imdb: pick("imdb")
  };
}
function positiveId(value) {
  const id = String(value ?? "").trim();
  return /^[1-9]\d*$/.test(id) ? id : null;
}

export function parsePublicAnimeSeasonIds(entries, imdbId, season) {
  const matches = (Array.isArray(entries) ? entries : []).filter((entry) =>
    entry?.imdb === imdbId && Number(entry?.["thetvdb-season"]) === Number(season) && entry?.media === "TV");
  if (matches.length !== 1) return null;
  const mal = positiveId(matches[0].myanimelist);
  const anilist = positiveId(matches[0].anilist);
  return mal || anilist ? { mal, anilist, imdb: imdbId, simklId: null, seasonVerified: true } : null;
}

async function publicAnimeSeason(imdbId, season) {
  if (!imdbId || !Number.isInteger(Number(season)) || Number(season) <= 0) return null;
  const entries = await publicCache.get(`imdb:${imdbId}`, async () => {
    const payload = await fetchSkipJson(`https://arm.haglund.dev/api/v2/imdb?id=${encodeURIComponent(imdbId)}`);
    if (payload != null && !Array.isArray(payload)) throw new SkipLookupError();
    return payload;
  });
  return parsePublicAnimeSeasonIds(entries, imdbId, season);
}

async function publicKitsuMal(id) {
  const mappings = await publicCache.get(`kitsu:${id}`, async () => {
    const payload = await fetchSkipJson(`https://kitsu.app/api/edge/anime/${encodeURIComponent(id)}/mappings?page%5Blimit%5D=20`);
    if (payload != null && !Array.isArray(payload.data)) throw new SkipLookupError();
    return payload?.data || [];
  });
  const values = [...new Set(mappings.filter((entry) =>
    entry?.attributes?.externalSite === "myanimelist/anime")
    .map((entry) => positiveId(entry.attributes.externalId)).filter(Boolean))];
  return values.length === 1 ? values[0] : null;
}

async function simklEpisodes(id) {
  const cached = cacheGet(episodesCache, id);
  if (cached !== undefined) return cached;
  const payload = await fetchSkipJson(`${SIMKL_API_URL}/anime/episodes/${id}?${simklParams()}`);
  if (payload != null && !Array.isArray(payload)) throw new SkipLookupError();
  const episodes = payload || [];
  cacheSet(episodesCache, id, episodes);
  return episodes;
}

function mappedEpisode(episodes, season, episode, seasonVerified) {
  const matches = [...new Set(episodes.filter((entry) =>
    entry?.tvdb?.season != null && Number(entry.tvdb.season) === season &&
    Number(entry.tvdb.episode) === episode).map((entry) => Number(entry.episode))
    .filter((number) => Number.isInteger(number) && number > 0))];
  if (matches.length === 1) return matches[0];
  if (matches.length || episodes.some((entry) => entry?.tvdb?.season != null)) return null;
  return seasonVerified && episodes.some((entry) => Number(entry.episode) === episode) ? episode : null;
}
export const animeIdResolver = {
  /**
   * Anime IDs for the show, with the Simkl entry matching the requested season when possible.
   * Returns null for non-anime titles or when nothing could be resolved.
   */
  async resolveAnimeIds({ imdbId = "", contentId = "", videoId = "", season = null } = {}) {
    const direct = normalizeAnimeId(videoId) || (!/^tt\d+(?::|$)/i.test(videoId) && normalizeAnimeId(contentId));
    const normalizedImdb = /^tt\d+$/i.test(String(imdbId || "").trim())
      ? String(imdbId).trim()
      : "";
    if (!direct && !normalizedImdb) return null;
    let lookupError = null;
    let resolved = null;
    try {
      const found = await simklSearch(direct || { service: "imdb", id: normalizedImdb });
      if (found?.simklId && found.type === "anime") {
        resolved = await this.resolveSimklEntry(found.simklId, direct ? null : season);
      }
    } catch (error) {
      lookupError = error;
    }
    if (direct) {
      const ids = { simklId: null, imdb: normalizedImdb, ...resolved, [direct.service]: direct.id };
      if (direct.service === "kitsu" && !ids.mal) ids.mal = await publicKitsuMal(direct.id);
      if (lookupError && (direct.service !== "kitsu" || !ids.mal)) throw lookupError;
      return ids;
    }
    if (resolved?.mal || resolved?.anilist) return resolved;
    const publicIds = await publicAnimeSeason(normalizedImdb, season);
    if (!publicIds && lookupError) throw lookupError;
    return publicIds;
  },
  async resolveSimklEntry(simklId, season = null) {
    let resolvedId = Number(simklId) || null;
    let details = await simklDetails(resolvedId, "anime");
    if (!details) {
      return null;
    }
    const detailsSeason = Number(details.season);
    const requestedSeason = Number(season);
    if (
      Number.isFinite(requestedSeason) &&
      requestedSeason > 1 &&
      (!Number.isFinite(detailsSeason) || detailsSeason !== requestedSeason)
    ) {
      const siblingId = await simklSeasonSibling(resolvedId, requestedSeason);
      if (siblingId && siblingId !== resolvedId) {
        const siblingDetails = await simklDetails(siblingId, "anime");
        if (siblingDetails) {
          details = siblingDetails;
          resolvedId = siblingId;
        }
      }
    }
    const ids = idsFromDetails(details);
    const seasonVerified = requestedSeason > 0 &&
      (Number(details.season) === requestedSeason || (resolvedId !== Number(simklId) && requestedSeason > 1));
    return { simklId: resolvedId, ...ids, seasonVerified };
  },
  /** Do not reuse the same episode number across unrelated seasons/cours. */
  async resolveAnimeEpisode({ simklId = null, season = null, episode = null, seasonVerified = false } = {}) {
    const requestedEpisode = Number(episode);
    const requestedSeason = Number(season);
    const id = Number(simklId);
    if (
      !Number.isFinite(id) ||
      id <= 0 ||
      !Number.isFinite(requestedEpisode) ||
      requestedEpisode <= 0 ||
      !Number.isFinite(requestedSeason) ||
      requestedSeason <= 0
    ) {
      return null;
    }
    return mappedEpisode(await simklEpisodes(id), requestedSeason, requestedEpisode, seasonVerified);
  },
  async resolveTitleEpisode(simklId, episode) {
    if (!positiveId(simklId)) return null;
    const matches = (await simklEpisodes(Number(simklId))).filter((entry) =>
      Number(entry?.episode) === Number(episode) && entry?.tvdb?.season != null &&
      Number.isInteger(Number(entry.tvdb.season)) && Number(entry.tvdb.season) >= 0 &&
      Number.isInteger(Number(entry.tvdb.episode)) && Number(entry.tvdb.episode) > 0);
    const identities = [...new Set(matches.map((entry) => `${entry.tvdb.season}:${entry.tvdb.episode}`))];
    if (identities.length !== 1) return null;
    const [season, number] = identities[0].split(":").map(Number);
    return { season, episode: number };
  },
  clearCache() {
    idsCache.clear();
    detailsCache.clear();
    seasonsCache.clear();
    episodesCache.clear();
    publicCache.clear();
  }
};
