import test from "node:test";
import assert from "node:assert/strict";
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { deferAvPlayHdrStart, cancelAvPlayHdrStart } = await import("../js/core/player/avplayHdrStart.js");
const { shouldCoverHdrStartup, coverHdrStartup, clearHdrStartupCurtain, refreshHdrStartupCurtain } = await import("../js/ui/screens/player/playerHdrStartupCurtain.js");
const { createWebOsExactSeekMethods } = await import("../js/platform/webos/webosExactSeek.js");
const style = { hdrStyleEnabled: true, hdrDimPlayerControls: true, hdrBrightness: 40 };

test("cover only potential native HDR when dimming is enabled", () => {
  assert.equal(shouldCoverHdrStartup({videoCodec: "HEVC", hdr: []}, style), false);
  assert.equal(shouldCoverHdrStartup({videoCodec: "AVC"}, style), false);
  assert.equal(shouldCoverHdrStartup({videoCodec: "HEVC"}, style), true);
  assert.equal(shouldCoverHdrStartup({hdr: ["HDR10"]}, style), true);
  assert.equal(shouldCoverHdrStartup({}, style), true);
  assert.equal(shouldCoverHdrStartup({}, {}), false);
});

test("curtain is removed on first frame, source switch, and bounded timeout", (t) => {
  t.mock.timers.enable({apis: ["setTimeout"]});
  const classes = new Set();
  const screen = { uiRefs: { root: { classList: {
    add: value => classes.add(value), remove: value => classes.delete(value)
  }}}, loadingVisible: true, subtitleStyleSettings: style };
  const controller = {avplayReady: true, playRequestToken: 1, isUsingAvPlay: () => true,
    getAvPlay: () => ({ getCurrentStreamInfo: () => [] }), pickAvPlayExtraValue: () => ""};
  assert.equal(coverHdrStartup(screen, controller), true);
  assert.equal(classes.size, 1);
  screen.hasPresentedPlaybackFrame = true;
  refreshHdrStartupCurtain(screen, controller);
  assert.equal(classes.size, 0);
  screen.hasPresentedPlaybackFrame = false;
  assert.equal(coverHdrStartup(screen, controller), true);
  controller.playRequestToken++;
  refreshHdrStartupCurtain(screen, controller);
  assert.equal(classes.size, 0);
  coverHdrStartup(screen, controller);
  t.mock.timers.tick(1300);
  assert.equal(classes.size, 0);
  clearHdrStartupCurtain(screen);
});

test("HDR start waits once, merges track refresh intent, cancels and ignores old tokens", (t) => {
  t.mock.timers.enable({apis: ["setTimeout"]});
  const avplay = {}, calls = [];
  const c = {playRequestToken: 1, getAvPlay: () => avplay, isUsingAvPlay: () => true,
    emitVideoEvent: (_, detail) => {detail.deferForPaint = true;},
    startPreparedAvPlayPlayback: options => calls.push(options)};
  assert.equal(deferAvPlayHdrStart(c, avplay, false), true);
  assert.equal(deferAvPlayHdrStart(c, avplay, true), true);
  assert.equal(calls.length, 0);
  t.mock.timers.tick(65);
  assert.deepEqual(calls, [{syncTracks: true, afterHdrPaint: true}]);
  deferAvPlayHdrStart(c, avplay, true);
  c.playRequestToken++;
  t.mock.timers.tick(65);
  assert.equal(calls.length, 1);
  deferAvPlayHdrStart(c, avplay, true);
  cancelAvPlayHdrStart(c);
  t.mock.timers.tick(65);
  assert.equal(calls.length, 1);
  c.emitVideoEvent = () => {};
  assert.equal(deferAvPlayHdrStart(c, avplay, true), false);
});

test("exact seek remains silent while startup mute changes and restores the new intent", () => {
  let poll;
  const video = Object.assign(new EventTarget(), {
    muted: true, paused: false, readyState: 4, currentTime: 0, duration: 100,
    pause() { this.paused = true; }, play() { this.paused = false; return Promise.resolve(); }
  });
  const c = {...createWebOsExactSeekMethods({
    every: callback => {poll = callback; return 1;}, stopEvery() {}, later: () => 2, stopLater() {}
  }), video, playRequestToken: 1, emitVideoEvent() {}};
  assert.equal(c.seekWebOsExactly(60, {paused: true}), true);
  assert.equal(c.setWebOsExactSeekMuted(false), true);
  assert.equal(video.muted, true);
  video.currentTime = 60.1;
  poll();
  assert.equal(c.isWebOsExactSeekInFlight(), false);
  assert.equal(video.muted, false);
  assert.equal(video.paused, true);
});
