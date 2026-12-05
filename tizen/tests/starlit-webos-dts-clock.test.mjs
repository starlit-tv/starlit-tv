import test from "node:test";
import assert from "node:assert/strict";
import clock from "../services/webos/compat/audioTranscodeClock.cjs";
import { adaptWebOsAudioClock } from "../scripts/webosAudioClockCompatibility.mjs";

const unit = first => ({first, last: first + 32, input: [Buffer.alloc(1)],
  sourceSamples: 1536, slots: [{pts: first, end: first + 32, sampleCount: 1536}]});
const state = () => ({dtsAnchor: null, dtsSamples: 0, clockCorrections: 0, cancelled: false, error: null});
const fix = (s, units, i) => clock.reconcileDtsClock(s, i, units[i], async j => units[j]);

test("sample clock corrects modest first-unit outliers and later timestamp jitter", async () => {
  const s = state(), units = [unit(1042), unit(1032), unit(1064), unit(1138)];
  for (let i=0; i<units.length; i++) await fix(s, units, i);
  assert.deepEqual(units.map(u => u.first), [1000, 1032, 1064, 1096]);
  assert.equal(s.clockCorrections, 2);
  assert.equal(s.dtsSamples, 6144);
});

test("isolated large outlier needs subsequent evidence", async () => {
  const s = state(), units = [unit(1000), unit(1300), unit(1064), unit(1096)];
  for (let i=0; i<units.length; i++) await fix(s, units, i);
  assert.equal(units[1].first, 1032);
  assert.equal(units[1].slots[0].end, 1064);
});

test("a sustained gap, including immediately after a new generation, still fails", async () => {
  const s = state(), units = [unit(1000), unit(1400), unit(1432), unit(1464)];
  await fix(s, units, 0);
  await assert.rejects(fix(s, units, 1), /audio-discontinuity/);
});

test("cancellation and invalid sample counts fail closed", async () => {
  const s = state(), u = unit(1000);
  s.cancelled = true;
  await assert.rejects(clock.reconcileDtsClock(s, 0, u, async () => null), /cancelled/);
  const bad = unit(1000); bad.sourceSamples = 0;
  await assert.rejects(fix(state(), [bad], 0), /audio-sample-count/);
  assert.throws(() => adaptWebOsAudioClock("unreviewed", "audioTranscode.js"), /Unreviewed/);
});
