import assert from "node:assert/strict";
import { test } from "node:test";
import {
  audioSkipZone, clearLocalAudioSkipCache, localAudioSkipReferences, makeAudioSkipReference,
  matchAudioSkipReference, rememberAudioSkipReference, spectralEnvelope
} from "../js/core/player/localAudioSkipFingerprint.js";
import { canCapturePlaybackAudio, openPlaybackAudioTap, PlaybackAudioWindow } from "../js/core/player/localAudioCapture.js";
import { localAudioSkipCandidates, refreshLocalAudioSkip, stopLocalAudioSkip } from "../js/ui/screens/player/playerLocalAudioSkip.js";
import { selectPlaybackSkipIntervals } from "../js/core/player/playbackSkipCandidates.js";
import { shouldShowNextEpisodeCard } from "../js/ui/screens/player/playerNextEpisodeRules.js";

const duration = 1200;
const binding = { series: "fixture:1", episode: 1, track: "original", duration };
const chapter = { provider: "chapters", type: "intro", startTime: 10, endTime: 100 };
const frame = (second, variant = 0) => {
  const spectrum = new Uint8Array(1024);
  // Distinct synthetic musical motifs over time, including different harmonics.
  const note = 6 + ((second * 17 + second * second * 3 + variant * 11) % 70);
  spectrum[note] = 220;
  spectrum[note * 2] = 170;
  spectrum[note * 3] = 120;
  return spectralEnvelope(spectrum, 48000);
};
const history = (start, count, variant = 0, shift = 0) => new Map(
  Array.from({ length: count }, (_, index) => [start + index + shift, frame(start + index, variant)])
);

test("live repeated audio identifies a shifted opening but only offers a conservative manual target", () => {
  const reference = makeAudioSkipReference(history(12, 16), binding, chapter, "intro");
  assert(reference);
  const secondReference = makeAudioSkipReference(history(12, 16, 0, 5), { ...binding, episode: 2 },
    { ...chapter, startTime: 15, endTime: 105 }, "intro");
  assert(secondReference);
  const thirdEpisode = { ...binding, episode: 3 };
  const references = [reference, secondReference];
  const result = matchAudioSkipReference(history(12, 12, 0, 23), 46, thirdEpisode, "intro", references);
  assert.deepEqual(result, { provider: "local-audio", type: "intro", manualOnly: true, startTime: 33, endTime: 115 });
  assert.equal(matchAudioSkipReference(history(12, 12, 0, 23), 46, thirdEpisode, "intro", [reference]), null);
  assert.equal(matchAudioSkipReference(history(12, 12, 0, 23), 46, thirdEpisode, "intro", [reference, reference]), null);
  assert.equal(matchAudioSkipReference(history(12, 12, 1, 23), 46, thirdEpisode, "intro", references), null);
  assert.equal(matchAudioSkipReference(history(12, 12, 0, 23), 46, binding, "intro", references), null);
  assert.equal(matchAudioSkipReference(history(12, 12, 0, 23), 46, { ...thirdEpisode, track: "dub" }, "intro", references), null);
  assert.equal(matchAudioSkipReference(history(12, 12, 0, 23), 46, { ...thirdEpisode, series: "different" }, "intro", references), null);
});

test("silence, static patterns, interrupted capture and conflicting end predictions are rejected", () => {
  assert.equal(spectralEnvelope(new Uint8Array(1024), 48000), null);
  const constant = new Map(Array.from({ length: 16 }, (_, index) => [12 + index, frame(12)]));
  assert.equal(makeAudioSkipReference(constant, binding, chapter, "intro"), null);
  const missing = history(12, 16);
  missing.delete(19);
  assert.equal(makeAudioSkipReference(missing, binding, chapter, "intro"), null);
  const reference = makeAudioSkipReference(history(12, 16), binding, chapter, "intro");
  assert.equal(matchAudioSkipReference(history(12, 12, 0, 23), 46, { ...binding, episode: 3 }, "intro",
    [reference, { ...reference, episode: 2, end: 125 }]), null);
  const repetitive = Array.from({ length: 16 }, (_, index) => frame(12 + index % 4));
  assert.equal(matchAudioSkipReference(new Map(repetitive.slice(0, 12).map((value, i) => [35 + i, value])),
    46, { ...binding, episode: 3 }, "intro", [{ ...reference, frames: repetitive },
      { ...reference, episode: 2, frames: repetitive }]), null);
  assert.equal(audioSkipZone(500, duration), null);
  assert.equal(audioSkipZone(1180, duration), "outro");
});

test("two agreeing ending references leave a conservative tail for post-credit scenes", () => {
  const ending = { ...chapter, type: "outro", startTime: 1080, endTime: 1195 };
  const first = makeAudioSkipReference(history(1082, 16), binding, ending, "outro");
  const second = makeAudioSkipReference(history(1082, 16), { ...binding, episode: 2 }, ending, "outro");
  assert(first && second);
  const result = matchAudioSkipReference(history(1082, 12, 0, 5), 1098, { ...binding, episode: 3 },
    "outro", [first, second]);
  assert.deepEqual(result, { provider: "local-audio", type: "outro", manualOnly: true, startTime: 1085, endTime: 1192 });
});

test("trusted sources and scene markers prevail, and local credits never advance automatically", () => {
  const local = { provider: "local-audio", manualOnly: true, type: "outro", startTime: 1070, endTime: 1170 };
  assert.deepEqual(selectPlaybackSkipIntervals([], [], duration, [local]), [local]);
  const scene = { provider: "chapters", type: "post-credits", startTime: 1130, endTime: 1200 };
  assert.deepEqual(selectPlaybackSkipIntervals([], [scene], duration, [local]), [scene]);
  const verified = { provider: "chapters", type: "outro", startTime: 1080, endTime: 1150 };
  assert.deepEqual(selectPlaybackSkipIntervals([], [verified], duration, [local]), [verified]);
  assert.deepEqual(selectPlaybackSkipIntervals([], [], duration, [{ ...local, manualOnly: false }]), []);
  assert.equal(shouldShowNextEpisodeCard({ positionSeconds: 1189, durationSeconds: duration,
    skipIntervals: [local], thresholdMode: "MINUTES_BEFORE_END", thresholdMinutesBeforeEnd: 2, forAutoplay: true }), false);
  assert.equal(shouldShowNextEpisodeCard({ positionSeconds: 1200, durationSeconds: duration,
    skipIntervals: [local], forAutoplay: true }), true);
});

function fakeMedia() {
  const audio = { readyState: "live", muted: false, stop() { this.readyState = "ended"; } };
  const capturedVideo = { stopped: false, stop() { this.stopped = true; } };
  const stream = {
    getAudioTracks: () => [audio], getVideoTracks: () => [capturedVideo], getTracks: () => [audio, capturedVideo]
  };
  const observations = { closed: 0, connected: 0, capture: 0, second: 12 };
  class Context {
    state = "running";
    sampleRate = 48000;
    createMediaStreamSource(value) {
      assert.equal(value, stream);
      return { connect(node) { assert.equal(node.frequencyBinCount, 1024); observations.connected++; }, disconnect() {} };
    }
    createAnalyser() {
      return {
        frequencyBinCount: 1024,
        getByteFrequencyData(bytes) {
          bytes.fill(0);
          const note = 6 + ((observations.second * 17 + observations.second * observations.second * 3) % 70);
          bytes[note] = 220; bytes[note * 2] = 170; bytes[note * 3] = 120;
        },
        disconnect() {}
      };
    }
    close() { observations.closed++; }
  }
  const video = { captureStream() { observations.capture++; return stream; },
    currentSrc: "blob:synthetic", readyState: 4, paused: false, seeking: false, ended: false, playbackRate: 1 };
  return { audio, capturedVideo, observations, Context, video };
}

test("capture observes independent audio without connecting an output; muted and native playback fail closed", () => {
  const fixture = fakeMedia();
  assert.equal(canCapturePlaybackAudio({ video: fixture.video, playbackEngine: "tizen-avplay" }), false);
  assert.equal(canCapturePlaybackAudio({ video: fixture.video, playbackEngine: "native-file", isUsingAvPlay: () => true }), false);
  assert.equal(canCapturePlaybackAudio({ video: { ...fixture.video, mediaKeys: {} }, playbackEngine: "native-file" }), false);
  const tap = openPlaybackAudioTap(fixture.video, fixture.Context);
  assert(tap?.current() && tap.audible() && tap.read());
  assert.equal(fixture.capturedVideo.stopped, true);
  fixture.audio.muted = true;
  assert.equal(tap.read(), null);
  assert.equal(tap.audible(), false);
  tap.close();
  tap.close();
  assert.equal(fixture.observations.closed, 1);
  assert.equal(fixture.audio.readyState, "ended");
});

test("audio windows need continuous media time and bound silent probes", () => {
  const fixture = fakeMedia();
  const window = new PlaybackAudioWindow(openPlaybackAudioTap(fixture.video, fixture.Context), 12);
  for (let tick = 1; tick <= 8; tick++) window.observe(12 + tick * 0.25);
  assert(window.history.has(12));
  assert(window.history.has(13));
  assert.equal(window.observe(20).invalid, true);
  window.close();
  const silent = fakeMedia();
  silent.audio.muted = true;
  const probe = new PlaybackAudioWindow(openPlaybackAudioTap(silent.video, silent.Context), 0);
  let result;
  for (let tick = 1; tick <= 24; tick++) result = probe.observe(tick * 0.25);
  assert.equal(result.invalid, true);
  assert.equal(probe.history.size, 0);
  probe.close();
});

test("player learns from actual observed frames and invalidates on source, track, profile and private changes", (t) => {
  clearLocalAudioSkipCache();
  const isSeries = (type) => type === "series";
  const fixture = fakeMedia();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
  let contextCtor = fixture.Context;
  Object.defineProperty(globalThis, "AudioContext", { configurable: true, value: class {
    constructor() { return new contextCtor(); }
  } });
  t.after(() => previous ? Object.defineProperty(globalThis, "AudioContext", previous) : delete globalThis.AudioContext);
  let position = 10;
  const screen = {
    playerRouteActive: true, hasPresentedPlaybackFrame: true, startupTrackPreferenceReady: true,
    playerMountToken: 1, params: {}, selectedAudioTrackIndex: 0, skipLookupReady: true, chapterSkipIntervalsLoaded: true,
    skipIntervals: [chapter], buildPlaybackIdentityContext: () => ({ itemType: "series", imdbId: "tt123", season: 1, episode: 1 }),
    getPlaybackDurationSeconds: () => duration, getPlaybackCurrentSeconds: () => position
  };
  const controller = { video: fixture.video, playbackEngine: "native-file", playRequestToken: 1 };
  for (let i = 0; i <= 80; i++) {
    position = 10 + i * 0.25;
    fixture.observations.second = Math.floor(position);
    refreshLocalAudioSkip(screen, controller, true, isSeries);
  }
  assert.equal(localAudioSkipReferences().length, 1);
  stopLocalAudioSkip(screen);
  assert.equal(fixture.observations.closed, 1);
  const second = fakeMedia();
  contextCtor = second.Context;
  controller.video = second.video;
  controller.playRequestToken = 2;
  screen.playerMountToken = 2;
  screen.buildPlaybackIdentityContext = () => ({ itemType: "series", imdbId: "tt123", season: 1, episode: 2 });
  for (let i = 0; i <= 80; i++) {
    position = 10 + i * 0.25;
    second.observations.second = Math.floor(position);
    refreshLocalAudioSkip(screen, controller, true, isSeries);
  }
  assert.equal(localAudioSkipReferences().length, 2);
  stopLocalAudioSkip(screen);
  assert.equal(second.observations.closed, 1);
  const next = fakeMedia();
  contextCtor = next.Context;
  controller.video = next.video;
  controller.playRequestToken = 3;
  screen.playerMountToken = 3;
  screen.skipIntervals = [];
  screen.buildPlaybackIdentityContext = () => ({ itemType: "series", imdbId: "tt123", season: 1, episode: 3 });
  for (let i = 0; i <= 72; i++) {
    position = 33 + i * 0.25;
    next.observations.second = Math.floor(position - 23);
    refreshLocalAudioSkip(screen, controller, true, isSeries);
  }
  assert.equal(localAudioSkipCandidates(screen, controller, isSeries)[0]?.manualOnly, true);
  screen.selectedAudioTrackIndex = 1;
  assert.deepEqual(localAudioSkipCandidates(screen, controller, isSeries), []);
  screen.selectedAudioTrackIndex = 0;
  controller.playRequestToken = 4;
  assert.deepEqual(localAudioSkipCandidates(screen, controller, isSeries), []);
  clearLocalAudioSkipCache();
  assert.equal(next.observations.closed, 1);
  assert.equal(localAudioSkipReferences().length, 0);
  screen.params.privatePlayback = true;
  refreshLocalAudioSkip(screen, controller, true, isSeries);
  assert.equal(next.observations.capture, 1);
  stopLocalAudioSkip(screen);
});
