import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createAvPlayPreparation,
  AVPLAY_PREPARE_POLL_MS,
  AVPLAY_PREPARE_POLL_LIMIT
} from "../js/core/player/avplayPreparation.js";
import { hlsLoadPolicy } from "../js/core/player/hlsLoadPolicy.js";

function fixture(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const calls = [];
  let active = true;
  let state = "IDLE";
  let reads = 0;
  let throwNext = false;
  const gate = createAvPlayPreparation({
    isActive: () => active,
    getState() {
      reads += 1;
      if (throwNext) {
        throwNext = false;
        throw new Error("temporarily unavailable");
      }
      return state;
    },
    onPrepared: () => calls.push("prepared"),
    onError: (error) => calls.push(error)
  });
  return {
    gate, calls,
    setState(value) { state = value; },
    invalidate() { active = false; },
    failNextRead() { throwNext = true; },
    reads: () => reads,
    tick: () => t.mock.timers.tick(AVPLAY_PREPARE_POLL_MS)
  };
}

test("READY polling recovers a missing native callback exactly once", (t) => {
  const f = fixture(t);
  f.gate.startPolling();
  f.tick();
  assert.deepEqual(f.calls, []);
  f.setState("READY");
  f.tick();
  f.gate.prepared();
  f.gate.failed("late error");
  f.tick();
  assert.deepEqual(f.calls, ["prepared"]);
  assert.equal(f.reads(), 2);
});

test("normal callback cancels polling before the first native state read", (t) => {
  const f = fixture(t);
  f.gate.startPolling();
  f.gate.prepared();
  f.tick();
  assert.equal(f.reads(), 0);
  assert.deepEqual(f.calls, ["prepared"]);
});

test("cancellation, stale requests and native errors never start playback", (t) => {
  const f = fixture(t);
  f.gate.startPolling();
  f.setState("READY");
  f.invalidate();
  f.tick();
  f.gate.prepared();
  assert.deepEqual(f.calls, []);
  assert.equal(f.reads(), 0);
});

test("teardown cancels an active preparation", (t) => {
  const f = fixture(t);
  f.gate.startPolling();
  f.gate.cancel();
  f.setState("READY");
  f.tick();
  f.gate.prepared();
  assert.deepEqual(f.calls, []);
  assert.equal(f.reads(), 0);
});

test("error callback is emitted once and cancels polling", (t) => {
  const f = fixture(t);
  f.gate.startPolling();
  f.gate.failed("native error");
  f.setState("READY");
  f.tick();
  f.gate.prepared();
  assert.deepEqual(f.calls, ["native error"]);
  assert.equal(f.reads(), 0);
});

test("polling is bounded and a slow native callback still works", (t) => {
  const f = fixture(t);
  f.gate.startPolling();
  f.failNextRead();
  for (let i = 0; i < AVPLAY_PREPARE_POLL_LIMIT + 2; i++) f.tick();
  assert.equal(f.reads(), AVPLAY_PREPARE_POLL_LIMIT);
  assert.deepEqual(f.calls, []);
  f.gate.prepared();
  assert.deepEqual(f.calls, ["prepared"]);
});

test("HLS allows a slow first byte without unbounded retry or shared mutable config", () => {
  const first = hlsLoadPolicy();
  assert.equal(first.fragLoadPolicy.default.maxTimeToFirstByteMs, 15_000);
  assert.equal(first.keyLoadPolicy.default.maxTimeToFirstByteMs, 15_000);
  for (const { default: policy } of Object.values(first)) {
    assert.ok(policy.maxLoadTimeMs >= policy.maxTimeToFirstByteMs);
    assert.ok(policy.maxLoadTimeMs <= 120_000);
    assert.ok(policy.timeoutRetry.maxNumRetry <= 4);
    assert.ok(policy.errorRetry.maxNumRetry <= 6);
  }
  first.fragLoadPolicy.default.maxTimeToFirstByteMs = 0;
  assert.equal(hlsLoadPolicy().fragLoadPolicy.default.maxTimeToFirstByteMs, 15_000);
});
