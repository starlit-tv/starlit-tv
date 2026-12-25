import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => (storage.has(String(key)) ? storage.get(String(key)) : null),
  setItem: (key, value) => storage.set(String(key), String(value)),
  removeItem: (key) => storage.delete(String(key)),
  key: (index) => [...storage.keys()][index] ?? null,
  get length() {
    return storage.size;
  }
};
globalThis.HTMLElement = class HTMLElement {};
globalThis.HTMLImageElement = class HTMLImageElement {};
globalThis.document = {
  documentElement: {
    dir: "ltr",
    lang: "en",
    dataset: {},
    style: { setProperty() {} },
    classList: { add() {}, remove() {}, contains: () => false, toggle: () => false }
  },
  body: {
    classList: { add() {}, remove() {}, contains: () => false, toggle: () => false }
  },
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
  removeEventListener() {}
};
globalThis.window = {
  addEventListener() {},
  removeEventListener() {},
  navigator: { language: "en-US", languages: ["en-US"] }
};
globalThis.webOS = {
  service: {
    request() {
      return { cancel() {} };
    }
  }
};
globalThis.webOSSystem = { deviceInfo: "webOS 22" };

const { Platform } = await import("../js/platform/index.js");
const { TizenCapabilities } = await import("../js/platform/tizen/tizenCapabilities.js");
const { DirectDebridResolver } = await import("../js/core/debrid/directDebridResolver.js");
const { WebOsEngineFsResolver } = await import("../js/core/p2p/webosEngineFsResolver.js");
const { TizenStreamingServerResolver } = await import("../js/core/p2p/tizenStreamingServerResolver.js");
const { TorrentSettingsStore } = await import("../js/data/local/torrentSettingsStore.js");
const { DebridSettingsStore } = await import("../js/data/local/debridSettingsStore.js");
const { Router } = await import("../js/ui/navigation/routerState.js");
const { flattenStreams } = await import("../js/ui/screens/stream/streamScreenHelpers-02-flatten-streams.js");
const { createStreamScreenMethods10 } = await import("../js/ui/screens/stream/streamScreenMethods-10-play-stream.js");
const { createStreamScreenMethods11 } = await import("../js/ui/screens/stream/streamScreenMethods-11-cleanup.js");
const { directPlaybackUrl } = await import("../js/ui/screens/player/playerScreenHelpers-10-format-subtitle-track-display.js");
const { flattenStreamGroups } = await import("../js/ui/screens/player/playerScreenHelpers-11-flatten-stream-groups.js");
const { createPlayerScreenMethods35 } = await import("../js/ui/screens/player/playerScreenMethods-35-play-stream-candidate.js");

const infoHashStream = {
  id: "torrent-hash-1",
  name: "AddonA 1080p",
  title: "Example Series S01E01 1080p",
  infoHash: "1c0787265557649b8c160f3f1eb53be322139b0e",
  fileIdx: 0,
  sources: ["tracker:udp://tracker.example:1337/announce"],
  addonName: "AddonA",
  url: null
};
const magnetStream = {
  id: "torrent-magnet-1",
  title: "AddonB magnet",
  url: "magnet:?xt=urn:btih:2c0787265557649b8c160f3f1eb53be322139b0e",
  addonName: "AddonB"
};
const torrentSchemeStream = {
  id: "torrent-scheme-1",
  title: "AddonC torrent scheme",
  url: "torrent:3c0787265557649b8c160f3f1eb53be322139b0e",
  addonName: "AddonC"
};

function resetWebOsState() {
  storage.clear();
  Platform.current = { name: "webos" };
  TorrentSettingsStore.setP2pEnabled(false);
  DebridSettingsStore.set({ enabled: false });
}

test("torrent streams stay listed in stream and player pickers while P2P and Debrid are off", () => {
  resetWebOsState();
  assert.equal(TorrentSettingsStore.get().p2pEnabled, false);
  assert.equal(DirectDebridResolver.isTorrentStream(infoHashStream), true);
  assert.equal(DirectDebridResolver.isTorrentStream(magnetStream), true);
  assert.equal(DirectDebridResolver.isTorrentStream(torrentSchemeStream), true);
  assert.equal(DirectDebridResolver.shouldListStream(infoHashStream), true);
  assert.equal(DirectDebridResolver.shouldListStream(magnetStream), true);
  assert.equal(DirectDebridResolver.shouldListStream(torrentSchemeStream), true);
  assert.equal(
    DirectDebridResolver.isTorrentStream({ url: "https://cdn.example.test/video.mkv" }),
    false
  );
  assert.equal(
    DirectDebridResolver.isTorrentStream({
      clientResolve: { type: "debrid", service: "torbox", isCached: true }
    }),
    false
  );

  const groups = [
    { addonName: "AddonA", streams: [infoHashStream] },
    { addonName: "AddonB", streams: [magnetStream] },
    { addonName: "AddonC", streams: [torrentSchemeStream] }
  ];
  assert.deepEqual(
    flattenStreams({ status: "success", data: groups }).map((stream) => stream.addonName),
    ["AddonA", "AddonB", "AddonC"]
  );
  assert.deepEqual(
    flattenStreamGroups({ status: "success", data: groups }).map((stream) => stream.addonName),
    ["AddonA", "AddonB", "AddonC"]
  );
});

test("directPlaybackUrl excludes magnet and torrent scheme URLs", () => {
  resetWebOsState();
  assert.equal(directPlaybackUrl("magnet:?xt=urn:btih:2c0787265557649b8c160f3f1eb53be322139b0e"), "");
  assert.equal(directPlaybackUrl("torrent:3c0787265557649b8c160f3f1eb53be322139b0e"), "");
  assert.equal(directPlaybackUrl("  TORRENT:3c0787265557649b8c160f3f1eb53be322139b0e  "), "");
  assert.equal(directPlaybackUrl("https://cdn.example.test/video.mkv"), "https://cdn.example.test/video.mkv");
});

test("P2P resolver capability checks stay separate from enabled state", () => {
  resetWebOsState();
  assert.equal(WebOsEngineFsResolver.supportsP2p(), true);
  assert.equal(WebOsEngineFsResolver.canResolveStream(infoHashStream), false);
  assert.equal(WebOsEngineFsResolver.isTorrentStream(infoHashStream), true);
  assert.equal(WebOsEngineFsResolver.isTorrentStream(magnetStream), true);
  assert.equal(WebOsEngineFsResolver.isTorrentStream({ url: "https://cdn.example.test/video.mkv" }), false);

  TorrentSettingsStore.setP2pEnabled(true);
  assert.equal(WebOsEngineFsResolver.canResolveStream(infoHashStream), true);

  Platform.current = { name: "tizen" };
  assert.equal(WebOsEngineFsResolver.supportsP2p(), false);
  assert.equal(TizenStreamingServerResolver.supportsP2p(), TizenCapabilities.canUseP2p());
});

test("playStream asks for P2P consent before navigating when P2P is off and Debrid cannot resolve", async () => {
  resetWebOsState();
  const methods = createStreamScreenMethods10();
  const consentCalls = [];
  const navCalls = [];
  const previousNavigate = Router.navigate;
  Router.navigate = (...args) => navCalls.push(args);
  try {
    const ctx = {
      ...methods,
      loadToken: 1,
      params: { itemId: "tt0000001", itemType: "series", videoId: "tt0000001:1:1" },
      cancelAutoPlayCountdown() {},
      cancelAutoPlaySelectionWait() {},
      getFilteredStreams: () => [infoHashStream]
    };
    assert.equal(ctx.shouldAskP2pConsent(infoHashStream), true);
    ctx.openP2pConsentDialog = (streamId, options) => {
      consentCalls.push({ streamId, options });
    };

    await ctx.playStream(infoHashStream.id, { cachedLink: { id: "cached-1" } });

    assert.equal(consentCalls.length, 1);
    assert.equal(consentCalls[0].streamId, infoHashStream.id);
    assert.deepEqual(consentCalls[0].options, { cachedLink: { id: "cached-1" } });
    assert.equal(navCalls.length, 0);

    const prevCanResolve = DirectDebridResolver.canResolveStream;
    DirectDebridResolver.canResolveStream = () => true;
    try {
      assert.equal(ctx.shouldAskP2pConsent(infoHashStream), false);
    } finally {
      DirectDebridResolver.canResolveStream = prevCanResolve;
    }

    TorrentSettingsStore.setP2pEnabled(true);
    assert.equal(ctx.shouldAskP2pConsent(infoHashStream), false);
  } finally {
    Router.navigate = previousNavigate;
  }
});

test("finishP2pConsent(true) enables P2P, destroys dialog, and resumes playStream", () => {
  resetWebOsState();
  const methods = createStreamScreenMethods10();
  const plays = [];
  let destroyed = 0;
  const ctx = {
    ...methods,
    pendingP2pPlay: { streamId: "torrent-hash-1", options: { cachedLink: { id: "c1" } } },
    p2pConsentDialog: {
      destroy() {
        destroyed += 1;
      }
    },
    playStream(streamId, options) {
      plays.push({ streamId, options });
      return Promise.resolve();
    }
  };

  ctx.finishP2pConsent(true);

  assert.equal(TorrentSettingsStore.get().p2pEnabled, true);
  assert.equal(destroyed, 1);
  assert.equal(ctx.p2pConsentDialog, null);
  assert.equal(ctx.pendingP2pPlay, null);
  assert.deepEqual(plays, [{ streamId: "torrent-hash-1", options: { cachedLink: { id: "c1" } } }]);
});

test("finishP2pConsent(false) keeps P2P off, clears auto-resume UI, and re-renders", () => {
  resetWebOsState();
  const methods = createStreamScreenMethods10();
  const renders = [];
  let destroyed = 0;
  const ctx = {
    ...methods,
    autoResumeUiActive: true,
    pendingP2pPlay: { streamId: "torrent-hash-1", options: { cachedLink: null } },
    p2pConsentDialog: {
      destroy() {
        destroyed += 1;
      }
    },
    requestRender(opts) {
      renders.push(opts);
    },
    playStream() {
      throw new Error("must not start playback when declined");
    }
  };

  ctx.finishP2pConsent(false);

  assert.equal(TorrentSettingsStore.get().p2pEnabled, false);
  assert.equal(destroyed, 1);
  assert.equal(ctx.p2pConsentDialog, null);
  assert.equal(ctx.pendingP2pPlay, null);
  assert.equal(ctx.autoResumeUiActive, false);
  assert.deepEqual(renders, [{ delayMs: 0 }]);
});

test("stream cleanup destroys an active P2P consent dialog and clears pending play", () => {
  resetWebOsState();
  const methods = createStreamScreenMethods11();
  let destroyed = 0;
  const ctx = {
    ...methods,
    unbindStreamParty() {},
    cancelAutoPlayCountdown() {},
    cancelAutoPlaySelectionWait() {},
    cancelScheduledRender() {},
    stopStreamVirtualization() {},
    container: { style: {}, classList: { add() {}, remove() {}, contains: () => false } },
    p2pConsentDialog: {
      destroy() {
        destroyed += 1;
      }
    },
    pendingP2pPlay: { streamId: "torrent-hash-1", options: {} }
  };

  ctx.cleanup();

  assert.equal(destroyed, 1);
  assert.equal(ctx.p2pConsentDialog, null);
  assert.equal(ctx.pendingP2pPlay, null);
});

test("playerScreen reports p2p-disabled when a torrent candidate starts with P2P off", async () => {
  resetWebOsState();
  const methods = createPlayerScreenMethods35();
  const startupErrors = [];
  const ctx = {
    ...methods,
    params: { itemId: "tt0000001", season: 1, episode: 1 },
    hasPresentedPlaybackFrame: false,
    isActiveMountToken: () => true,
    showStartupError(message, meta) {
      startupErrors.push({ message, meta });
    }
  };

  await ctx.playStreamCandidate({ ...infoHashStream });

  assert.equal(startupErrors.length, 1);
  assert.equal(startupErrors[0].meta.reason, "p2p-disabled");
  assert.match(startupErrors[0].message, /P2P streaming is disabled/i);
});

test("components.css imports components-65.css with P2P consent dialog styles", async () => {
  const manifest = await readFile(new URL("../css/components.css", import.meta.url), "utf8");
  const styles = await readFile(new URL("../css/components-65.css", import.meta.url), "utf8");
  assert.match(manifest, /@import\s+url\("\.\/components-65\.css"\);/);
  assert.match(styles, /\.stream-p2p-consent-panel\b/);
  assert.match(styles, /\.stream-p2p-consent-actions\b/);
  assert.match(styles, /\.stream-p2p-consent-body\b/);
});
