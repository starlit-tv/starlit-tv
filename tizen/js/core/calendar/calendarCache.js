import { mapWithConcurrency } from "../network/mapWithConcurrency.js";

const SUCCESS_TTL_MS = 6 * 60 * 60 * 1000;
const FAILURE_TTL_MS = 30 * 60 * 1000;
const MAX_ENTRIES = 150;
let currentScope = "";
const cache = new Map();

export function clearCalendarCache() {
  currentScope = "";
  cache.clear();
}

export function calendarCacheFor(scope) {
  if (scope !== currentScope) {
    clearCalendarCache();
    currentScope = scope;
  }
  return cache;
}

export async function loadCalendarSchedules(targets, entries, {
  fetchSchedule,
  isCurrent,
  onUpdate = () => {},
  now = () => Date.now()
}) {
  const results = new Map();
  let failures = 0;
  let completed = 0;
  const due = [];
  for (const target of targets) {
    const key = JSON.stringify([target.type, target.id, target.addonBaseUrl]);
    const cached = entries.get(key);
    if (cached && cached.expiresAt > now()) {
      results.set(key, cached.episodes);
      if (cached.failed) failures += 1;
      completed += 1;
    } else {
      due.push({ key, target, cached });
    }
  }
  const report = () => {
    if (isCurrent()) onUpdate({
      episodes: Array.from(results.values()).reduce((all, episodes) => all.concat(episodes), []),
      completed,
      total: targets.length,
      failures
    });
  };
  report();
  await mapWithConcurrency(due, 3, async ({ key, target, cached }) => {
    if (!isCurrent()) return;
    let episodes = null;
    try {
      episodes = await fetchSchedule(target);
    } catch (_) {
      // A failed refresh never invents a date or overwrites a useful snapshot.
    }
    if (!isCurrent()) return;
    const failed = !Array.isArray(episodes);
    if (failed) {
      failures += 1;
      episodes = cached?.episodes || [];
    }
    entries.delete(key);
    entries.set(key, { episodes, failed, expiresAt: now() + (failed ? FAILURE_TTL_MS : SUCCESS_TTL_MS) });
    while (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value);
    results.set(key, episodes);
    completed += 1;
    if (completed === 3 || completed % 12 === 0 || completed === targets.length) report();
  });
}
