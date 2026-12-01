import assert from "node:assert/strict";
import { test } from "node:test";
import { selectPlaybackSkipIntervals } from "../js/core/player/playbackSkipCandidates.js";
import { getSkipIntervalTargetSeconds } from "../js/core/player/skipIntervalRules.js";
import { shouldShowNextEpisodeCard } from "../js/ui/screens/player/playerNextEpisodeRules.js";
import { createPlayerSkipLookupMethods, resetPlayerSkipLookup } from "../js/ui/screens/player/playerSkipLookup.js";
import { fetchMatroskaChapters } from "../js/data/repository/matroskaChapters.js";
import { fetchMp4Chapters } from "../js/data/repository/mp4Chapters.js";
import {
  animeSkipTimestampsToIntervals, mapAniSkipPayload, matchAnimeSkipEpisodes
} from "../js/data/repository/skipProviderPayloads.js";

globalThis.localStorage ??= { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const { skipIntroRepository, resolveSkipEpisodeIdentity } = await import("../js/data/repository/skipIntroRepository.js");
const { animeIdResolver, parsePublicAnimeSeasonIds } = await import("../js/data/repository/animeIdResolver.js");

const marker = (provider, type, startTime, endTime, episodeLength) => ({
  provider, type, startTime, endTime, ...(episodeLength ? { episodeLength } : {})
});
const intro = marker("introdb", "intro", 10, 90);
const ending = marker("introdb", "outro", 1000, 1200);
const stamp = (at, name) => ({ at, type: { name } });

test("selects compatible providers after duration is known and follows anime/chapter priority", () => {
  const candidates = [
    marker("animeskip", "op", 10, 100, 1400),
    marker("aniskip", "op", 12, 95, 1200),
    intro,
    marker("introdb", "outro", 1100, 1500),
    marker("theintrodb", "outro", 1110, 1200.4)
  ];
  assert.deepEqual(selectPlaybackSkipIntervals(candidates, [], 0), []);
  const selected = selectPlaybackSkipIntervals(candidates, [], 1200);
  assert.deepEqual(selected.map(({ provider, endTime }) => [provider, endTime]), [
    ["aniskip", 95], ["theintrodb", 1200]
  ]);
  const chapter = marker("chapters", "intro", 20, 80);
  assert.equal(selectPlaybackSkipIntervals(candidates, [chapter], 1200)[0].provider, "chapters");
  assert.equal(candidates[4].endTime, 1200.4);
});

test("all scene boundaries constrain credits and a later scene never extends a seek", () => {
  const scenes = [
    marker("theintrodb", "post-credits", 1060, 1090),
    marker("chapters", "post-credits", 1150, 1200)
  ];
  const selected = selectPlaybackSkipIntervals([ending, scenes[0]], [scenes[1]], 1200);
  const credits = selected.find((entry) => entry.type === "outro");
  assert.equal(credits.endTime, 1060);
  assert.equal(selected.filter((entry) => entry.type === "post-credits").length, 2);
  assert.equal(getSkipIntervalTargetSeconds(ending, scenes, 1200), 1060);
  assert.equal(getSkipIntervalTargetSeconds(marker("introdb", "outro", 1000, 1020), scenes, 1200), 1020);
});

test("community timestamps require explicit ends, including final credits", () => {
  const timestamps = [stamp(0, "Intro"), stamp(90, "Episode"), stamp(1100, "Credits")];
  assert.deepEqual(animeSkipTimestampsToIntervals(timestamps, 1200), [
    marker("animeskip", "op", 0, 90, 1200)
  ]);
  assert.deepEqual(animeSkipTimestampsToIntervals([...timestamps, stamp(1150, "Episode")], 1200).at(-1),
    marker("animeskip", "ed", 1100, 1150, 1200));
  const openScene = animeSkipTimestampsToIntervals([stamp(1080, "Post credits")]);
  const safe = selectPlaybackSkipIntervals([ending, ...openScene], [], 1200);
  assert.equal(safe.find(({ type }) => type === "outro").endTime, 1080);
  assert.equal(safe.find(({ type }) => type === "post-credits").endTime, 1200);
  assert.deepEqual(mapAniSkipPayload({ found: true, results: [{
    skipType: "op", interval: { startTime: 0, endTime: 90 }, episodeLength: 1200
  }] }), [marker("aniskip", "op", 0, 90, 1200)]);
});

test("canonical episode identity and ambiguous anime season mapping", () => {
  const canonical = resolveSkipEpisodeIdentity("tt123", 1, 2, { videoId: "tt456:3:7", contentId: "mal:51" });
  assert.deepEqual([canonical.imdbId, canonical.season, canonical.episode, canonical.direct], ["tt456", 3, 7, null]);
  const direct = resolveSkipEpisodeIdentity("tt123", 2, 12, { videoId: "mal:51:4" });
  assert.deepEqual([direct.direct, direct.episode], [{ service: "mal", id: "51" }, 4]);
  const episodes = [{ season: 1, number: 7 }, { season: 2, number: 7 }];
  assert.deepEqual(matchAnimeSkipEpisodes(episodes, 7), []);
  assert.deepEqual(matchAnimeSkipEpisodes(episodes, 7, 2), [episodes[1]]);
  assert.deepEqual(matchAnimeSkipEpisodes(episodes, 7, 3), []);
  const mappings = [{ imdb: "tt123", "thetvdb-season": 2, media: "TV", myanimelist: 99 }];
  assert.equal(parsePublicAnimeSeasonIds(mappings, "tt123", 2).mal, "99");
  assert.equal(parsePublicAnimeSeasonIds([...mappings, { ...mappings[0], myanimelist: 100 }], "tt123", 2), null);
});

test("AniSkip queries the actual runtime and caches distinct editions independently", async (t) => {
  skipIntroRepository.clearCache();
  t.mock.method(animeIdResolver, "resolveAnimeIds", async () => null);
  const durations = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    const parsed = new URL(url);
    if (!parsed.pathname.includes("skip-times")) return new Response(null, { status: 404 });
    const duration = Number(parsed.searchParams.get("episodeLength"));
    durations.push(duration);
    if (duration === 1200) return Response.json({ found: false });
    return Response.json({ found: true, results: [{
      skipType: "op", interval: { startTime: 0, endTime: 90 }, episodeLength: duration || 1201
    }] });
  });
  const lookup = (durationSeconds) => skipIntroRepository.getSkipIntervals("", 1, 1, {
    contentId: "mal:51", durationSeconds
  });
  assert.equal((await lookup(1200))[0].episodeLength, 1201);
  assert.equal((await lookup(1300))[0].episodeLength, 1300);
  await lookup(1200);
  assert.deepEqual(durations, [1200, 0, 1300]);
});

test("transient failure retains a successful fallback, then retries just the failed provider", async (t) => {
  skipIntroRepository.clearCache();
  t.mock.method(animeIdResolver, "resolveAnimeIds", async () => null);
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  let primary = 0;
  let fallback = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (new URL(url).hostname === "api.theintrodb.org") {
      fallback++;
      return Response.json({ intro: [{ start_ms: 1000, end_ms: 90000 }] });
    }
    return ++primary === 1 ? new Response(null, { status: 503 }) :
      Response.json({ intro: { start_sec: 2, end_sec: 85 } });
  });
  const states = [];
  const lookup = () => skipIntroRepository.getSkipIntervals("tt987", 1, 1, {
    onUpdate: (markers, status) => states.push({ markers, ...status })
  });
  assert.equal((await lookup())[0].provider, "theintrodb");
  assert.equal(states.at(-1).retryable, true);
  assert.equal(states.at(-1).complete, true);
  now += 4000;
  assert.equal((await lookup()).length, 2);
  assert.equal(states.at(-1).retryable, false);
  assert.deepEqual([primary, fallback], [2, 1]);
});

test("provider results arrive before a slow anime ID mapping finishes", async (t) => {
  skipIntroRepository.clearCache();
  let resolveMapping;
  t.mock.method(animeIdResolver, "resolveAnimeIds", () => new Promise((resolve) => { resolveMapping = resolve; }));
  t.mock.method(globalThis, "fetch", async (url) => new URL(url).hostname === "api.theintrodb.org"
    ? new Response(null, { status: 404 }) : Response.json({ intro: { start_sec: 2, end_sec: 85 } }));
  let publishPartial;
  const partial = new Promise((resolve) => { publishPartial = resolve; });
  const lookup = skipIntroRepository.getSkipIntervals("tt654", 1, 1, {
    onUpdate: (markers, status) => {
      if (markers.length && !status.complete) publishPartial(markers);
    }
  });
  assert.equal((await partial)[0].provider, "introdb");
  resolveMapping(null);
  assert.equal((await lookup).length, 1);
});

function playerFixture(overrides = {}) {
  const player = {
    hasPresentedPlaybackFrame: true, playerMountToken: 1, activePlaybackUrl: "https://example.test/episode.mkv",
    playerChapters: [], params: { itemId: "tt123", videoId: "tt123:1:1" },
    getPlaybackDurationSeconds: () => 1200, getPlaybackCurrentSeconds: () => 15,
    buildPlaybackIdentityContext: () => ({ itemType: "series", imdbId: "tt123", season: 1, episode: 1 }),
    getCurrentStreamCandidate: () => null, getCurrentStreamRequestHeaders: () => ({}),
    applyPlayerChapters(chapters) { this.playerChapters = chapters; },
    updateActiveSkipInterval() {},
    ...createPlayerSkipLookupMethods({
      PlayerSettingsStore: { get: () => ({ skipIntroEnabled: true }) },
      isSeriesItemType: (type) => type === "series",
      skipIntroRepository: { getSkipIntervals: async (_, __, ___, options) => options.onUpdate([intro, ending], {
        complete: true, retryable: false
      }) },
      ...overrides
    })
  };
  resetPlayerSkipLookup(player);
  return player;
}

test("a transient chapter probe does not hide openings or publish unsafe credits", async () => {
  let probes = 0;
  const player = playerFixture({
    readMatroska: async (_, __, status) => {
      status.retryable = ++probes === 1;
      return status.retryable ? [] : [{ startMs: 0, title: "Episode" }, { startMs: 1100000, title: "Post credits" }];
    }
  });
  await player.fetchSkipIntervals();
  await player.refreshChapterSkipIntervals();
  assert.equal(player.chapterSkipIntervalsLoaded, false);
  assert.deepEqual(player.skipIntervals.map(({ type }) => type), ["intro"]);
  await player.refreshChapterSkipIntervals();
  assert.equal(player.chapterSkipIntervalsLoaded, true);
  assert.equal(player.skipIntervals.find(({ type }) => type === "outro").endTime, 1100);
});

test("chapter retry exhaustion and stale source results are isolated", async () => {
  const player = playerFixture({ readMatroska: async (_, __, status) => { status.retryable = true; return []; } });
  for (let i = 0; i < 4; i++) await player.refreshChapterSkipIntervals();
  assert.equal(player.chapterSkipLookupAttempts, 3);
  assert.equal(player.chapterSkipIntervalsLoaded, true);
  let finish;
  const old = playerFixture({ readMatroska: () => new Promise((resolve) => { finish = resolve; }) });
  const pending = old.refreshChapterSkipIntervals();
  resetPlayerSkipLookup(old);
  old.activePlaybackUrl = "https://example.test/next.mkv";
  finish([{ startMs: 0, title: "Intro" }, { startMs: 90000, title: "Episode" }]);
  await pending;
  assert.equal(old.chapterSkipIntervalsLoaded, false);
  assert.deepEqual(old.playerChapters, []);
});

test("chapter probes distinguish temporary HTTP failure from unsupported media", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  for (const [read, extension] of [[fetchMatroskaChapters, "mkv"], [fetchMp4Chapters, "mp4"]]) {
    const status = {};
    assert.deepEqual(await read(`https://example.test/file.${extension}`, {}, status), []);
    assert.equal(status.retryable, true);
  }
});

test("automatic advance waits through explicit post-credit scenes and unclassified tails", () => {
  const options = { durationSeconds: 1200, thresholdMode: "MINUTES_BEFORE_END", thresholdMinutesBeforeEnd: 2, forAutoplay: true };
  const outro = marker("introdb", "outro", 1000, 1100);
  const scenes = [marker("chapters", "post-credits", 1100, 1130), marker("introdb", "post-credits", 1160, 1190)];
  assert.equal(shouldShowNextEpisodeCard({ ...options, positionSeconds: 1170, skipIntervals: [outro, ...scenes] }), false);
  assert.equal(shouldShowNextEpisodeCard({ ...options, positionSeconds: 1190, skipIntervals: [outro, ...scenes] }), true);
  assert.equal(shouldShowNextEpisodeCard({ ...options, positionSeconds: 1190, skipIntervals: [outro] }), false);
  assert.equal(shouldShowNextEpisodeCard({ ...options, positionSeconds: 1199, skipIntervals: [outro] }), true);
});
