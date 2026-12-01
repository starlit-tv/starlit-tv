import { Platform } from "../../platform/index.js";

const SUCCESS_TTL = 30 * 60 * 1000;
const EMPTY_TTL = 2 * 60 * 1000;
const FAILURE_TTL = 3000;
const CACHE_LIMIT = 200;

export class SkipLookupError extends Error {
  constructor(retryable = true) {
    super("Skip metadata lookup failed");
    this.retryable = retryable;
  }
}

/** A timeout also bounds old TV runtimes without AbortController. */
export async function withSkipLookupDeadline(load, onTimeout = () => {}) {
  const timeoutMs = Platform.isTizen() || Platform.isWebOS() ? 8000 : 3500;
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      onTimeout();
      reject(new SkipLookupError());
    }, timeoutMs);
  });
  try {
    return await Promise.race([Promise.resolve().then(load), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSkipJson(url, options = {}) {
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  return withSkipLookupDeadline(async () => {
    const response = await fetch(url, {
      ...options,
      mode: "cors",
      cache: "no-store",
      signal: controller?.signal
    });
    if (response.status === 404 || response.status === 204) return null;
    if (!response.ok) {
      throw new SkipLookupError(response.status === 408 || response.status === 429 || response.status >= 500);
    }
    const data = await response.json();
    if (Array.isArray(data?.errors) && data.errors.length) throw new SkipLookupError();
    return data;
  }, () => controller?.abort());
}

/** Coalesce in-flight requests and never mistake a failed request for an empty success. */
export function createSkipLookupCache(limit = CACHE_LIMIT) {
  const entries = new Map();
  return {
    get(key, loader) {
      const current = entries.get(key);
      if (current && current.expiresAt > Date.now()) return current.promise;
      if (entries.size >= limit) entries.delete(entries.keys().next().value);
      const entry = { expiresAt: Infinity };
      entry.promise = Promise.resolve().then(loader).then((value) => {
        entry.expiresAt = Date.now() + (value == null || value.length === 0 ? EMPTY_TTL : SUCCESS_TTL);
        return value;
      }, (error) => {
        entry.expiresAt = Date.now() + FAILURE_TTL;
        throw error;
      });
      entries.set(key, entry);
      return entry.promise;
    },
    clear() {
      entries.clear();
    }
  };
}
