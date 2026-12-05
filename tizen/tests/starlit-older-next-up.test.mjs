import assert from "node:assert/strict";
import { test } from "node:test";
import {
  selectOlderSeeds, keepsOlderNextUpItem, mergeOlderNextUpItems, prepareOlderNextUpPass
} from "../js/ui/screens/home/homeOlderNextUpPass.js";

const DAY = 86400000;
const NOW = 200 * DAY;
const seed = (index, age = 1) => ({
  contentId: "series:" + index, contentType: "series", season: 1, episode: 4, updatedAt: NOW - age * DAY
});
const card = (entry, extra = {}) => ({ ...entry, episode: 5, isNextUp: true, ...extra });

test("older pass excludes recent, duplicate, hidden and empty seeds without expanding the main pass", () => {
  const list = [seed(1), seed(2), seed(3), seed(3), { contentId: "" }, seed(4)];
  assert.deepEqual(selectOlderSeeds(list, [seed(1)], (entry) => entry.contentId !== "series:2"), [seed(3), seed(4)]);
});

test("old seeds only return a new release alert or a dated imminent episode", () => {
  const old = seed(1, 100);
  const cutoff = NOW - 60 * DAY;
  assert.equal(keepsOlderNextUpItem(card(old), old, cutoff, NOW), false);
  assert.equal(keepsOlderNextUpItem(card(old, { isReleaseAlert: true }), old, cutoff, NOW), true);
  assert.equal(keepsOlderNextUpItem(card(old, { hasAired: false, releaseTimestamp: NOW + DAY }), old, cutoff, NOW), true);
  assert.equal(keepsOlderNextUpItem(card(old, { hasAired: false, releaseTimestamp: NOW + 8 * DAY }), old, cutoff, NOW), false);
  assert.equal(keepsOlderNextUpItem(card(old, { hasAired: false }), old, cutoff, NOW), false);
  const recent = seed(2);
  assert.equal(keepsOlderNextUpItem(card(recent), recent, cutoff, NOW), true);
  assert.equal(keepsOlderNextUpItem(card(recent), old, 0, NOW), false);
});

test("merge replaces stale older cards without replacing a real in-progress episode", () => {
  const a = seed(1), b = seed(2), c = seed(3);
  assert.deepEqual(mergeOlderNextUpItems([a, card(b), card(c)], [card(a), card(b, { episode: 6 })],
    new Set([a.contentId, b.contentId, c.contentId])), [a, card(b, { episode: 6 })]);
});

function fixture(seeds, scopeKey = "profile:1", screen = {}, overrides = {}) {
  const calls = [], updates = [], delays = [];
  let active = true;
  const pass = prepareOlderNextUpPass(screen, {
    scopeKey, seeds,
    isCurrent: () => active,
    resolveBatch: async (batch) => {
      calls.push(batch.map((entry) => entry.contentId));
      return batch.map((entry) => card(entry));
    },
    onUpdate: (items) => updates.push(items),
    now: () => NOW,
    wait: async (ms) => { delays.push(ms); },
    ...overrides
  });
  return { pass, calls, updates, delays, screen, invalidate() { active = false; } };
}

test("first pass defers until paint, bounds requests, and later passes cover unvisited seeds", async () => {
  const seeds = Array.from({ length: 85 }, (_, i) => seed(i));
  const first = fixture(seeds);
  assert.deepEqual(first.pass.cachedItems(), []);
  await first.pass.run();
  assert.equal(first.delays[0], 2000);
  assert.equal(first.calls.length, 4);
  assert.ok(first.calls.every((batch) => batch.length === 16));
  assert.equal(first.pass.cachedItems().length, 64);
  const second = fixture(seeds, "profile:1", first.screen);
  await second.pass.run();
  assert.equal(second.calls.flat().length, 21);
  assert.ok(second.calls.flat().every((id) => !first.calls.flat().includes(id)));
  assert.equal(second.pass.cachedItems().length, 85);
});

test("changed progress invalidates its cached card and new profiles cannot see old cards", async () => {
  const first = fixture([seed(1)]);
  await first.pass.run();
  assert.equal(first.pass.cachedItems().length, 1);
  const updated = fixture([{ ...seed(1), episode: 5 }], "profile:1", first.screen);
  assert.deepEqual(updated.pass.cachedItems(), []);
  await updated.pass.run();
  assert.equal(updated.pass.cachedItems()[0].episode, 5);
  const other = fixture([seed(1)], "profile:2", first.screen);
  assert.deepEqual(other.pass.cachedItems(), []);
  assert.deepEqual(updated.pass.cachedItems(), []);
});

test("in-flight batch cannot publish after route or profile changes", async () => {
  let complete;
  let entered;
  const began = new Promise((resolve) => { entered = resolve; });
  const first = fixture([seed(1)], "profile:1", {}, {
    resolveBatch: () => new Promise((resolve) => { complete = resolve; entered(); })
  });
  const running = first.pass.run();
  await began;
  first.invalidate();
  const other = fixture([seed(2)], "profile:2", first.screen);
  complete([card(seed(1))]);
  await running;
  assert.deepEqual(first.updates, []);
  assert.deepEqual(other.pass.cachedItems(), []);
});

test("rejected requests do not create negative cache entries; hidden cards are filtered on read", async () => {
  const first = fixture([seed(1)], "profile:1", {}, {
    resolveBatch: async () => { throw Error("offline"); }
  });
  await assert.rejects(first.pass.run(), /offline/);
  const second = fixture([seed(1)], "profile:1", first.screen, { filterItems: () => [] });
  await second.pass.run();
  assert.equal(second.calls.length, 1);
  assert.deepEqual(second.pass.cachedItems(), []);
});
