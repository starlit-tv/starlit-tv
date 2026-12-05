// Keep the initial home request budget unchanged. Older seeds are resolved
// after paint, with bounded batches and a short-lived, profile-scoped cache.
const MAX_SEEDS = 2000;
const BATCH_SIZE = 16;
const MAX_PER_PASS = 64;
const RECHECK_MS = 15 * 60 * 1000;
const UPCOMING_MS = 7 * 24 * 60 * 60 * 1000;
const states = new WeakMap();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const contentId = (item) => String(item?.contentId || "").trim();

function seedKey(seed) {
  return JSON.stringify([contentId(seed), seed.contentType, seed.season, seed.episode, seed.updatedAt]);
}

export function selectOlderSeeds(all = [], recent = [], isAllowed = () => true) {
  const seen = new Set(recent.map(contentId));
  return all.filter((seed) => {
    const id = contentId(seed);
    if (!id || seen.has(id) || !isAllowed(seed)) return false;
    seen.add(id);
    return true;
  }).slice(0, MAX_SEEDS);
}

export function keepsOlderNextUpItem(item, seed, cutoffMs, now) {
  if (!item?.isNextUp || contentId(item) !== contentId(seed)) return false;
  if (!cutoffMs || Number(seed.updatedAt || 0) >= cutoffMs) return true;
  const released = Number(item.releaseTimestamp);
  // A new release may reappear outside the recent-watch window, but not an
  // old backlog or an undated episode.
  return item.isReleaseAlert === true ||
    (item.hasAired === false && Number.isFinite(released) &&
      released > now && released <= now + UPCOMING_MS);
}

export function mergeOlderNextUpItems(primary = [], older = [], olderIds = new Set()) {
  const merged = primary.filter((item) => !item?.isNextUp || !olderIds.has(contentId(item)));
  const seen = new Set(merged.map(contentId));
  for (const item of older) {
    const id = contentId(item);
    if (id && !seen.has(id)) {
      seen.add(id);
      merged.push(item);
    }
  }
  return merged;
}

function stateFor(screen, scopeKey, seeds) {
  let state = states.get(screen);
  if (!state || state.scopeKey !== scopeKey) {
    state = { scopeKey, records: new Map() };
    states.set(screen, state);
  }
  const keys = new Set(seeds.map(seedKey));
  for (const key of state.records.keys()) {
    if (!keys.has(key)) state.records.delete(key);
  }
  return state;
}

export function prepareOlderNextUpPass(screen, {
  scopeKey, seeds, cutoffMs = 0, isCurrent, resolveBatch, onUpdate,
  refreshItem = (item) => item, filterItems = (items) => items,
  now = Date.now, wait = sleep
}) {
  const state = stateFor(screen, scopeKey, seeds);
  const olderIds = new Set(seeds.map(contentId));
  const active = () => isCurrent() && states.get(screen) === state;
  function cachedItems() {
    if (!active()) return [];
    return filterItems(seeds.flatMap((seed) => {
      const item = state.records.get(seedKey(seed))?.item;
      if (!item) return [];
      const refreshed = refreshItem(item);
      return keepsOlderNextUpItem(refreshed, seed, cutoffMs, now()) ? [refreshed] : [];
    }));
  }
  function pendingSeeds() {
    const time = now();
    return seeds.filter((seed) => {
      const checkedAt = state.records.get(seedKey(seed))?.checkedAt;
      return checkedAt == null || time < checkedAt || time - checkedAt >= RECHECK_MS;
    }).sort((a, b) =>
      (state.records.get(seedKey(a))?.checkedAt ?? -1) -
      (state.records.get(seedKey(b))?.checkedAt ?? -1)
    ).slice(0, MAX_PER_PASS);
  }
  async function run() {
    if (!seeds.length || !active()) return;
    await wait(2000);
    if (!active()) return;
    const pending = pendingSeeds();
    for (let offset = 0; offset < pending.length; offset += BATCH_SIZE) {
      if (!active()) return;
      const batch = pending.slice(offset, offset + BATCH_SIZE);
      // A rejected request is not a successful check. Leave it eligible for
      // the next home visit, rather than caching an empty result.
      const items = await resolveBatch(batch);
      if (!active()) return;
      const byId = new Map((items || []).map((item) => [contentId(item), item]));
      const checkedAt = now();
      for (const seed of batch) {
        const item = byId.get(contentId(seed));
        state.records.set(seedKey(seed), { checkedAt, item: item || null });
      }
      onUpdate(cachedItems(), olderIds);
      if (offset + BATCH_SIZE < pending.length) await wait(250);
    }
  }
  return { cachedItems, olderIds, run };
}
