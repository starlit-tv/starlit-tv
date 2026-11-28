/* global __STARLIT_TV_PREVIEW__ */
import { TV_RELEASES_URL, TV_RELEASE_URL_PREFIX } from "./releaseChannel.js";

const PREVIEW_BUILD = typeof __STARLIT_TV_PREVIEW__ !== "undefined" && __STARLIT_TV_PREVIEW__ === true;
const platformForBuild = () => globalThis.__NUVIO_PLATFORM__ === "webos" ? "webos" : "tizen";
const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_RETRY_DELAY_MS = 2000;
const DEFAULT_MAX_ATTEMPTS = 2;
export function normalizeAppVersion(raw) {
  return String(raw || "")
    .trim()
    .replace(/^[vV]/, "");
}
export function parseAppVersionParts(raw) {
  const normalized = normalizeAppVersion(raw);
  if (!normalized) {
    return null;
  }
  const parts = normalized
    .split(/[.\-_]/)
    .filter(Boolean)
    .map((token) => {
      const match = String(token).match(/^\d+/);
      return match ? Number.parseInt(match[0], 10) : null;
    })
    .filter((part) => Number.isFinite(part));
  return parts.length > 0 ? parts : null;
}
export function isRemoteAppVersionNewer(remote, local) {
  const remoteParts = parseAppVersionParts(remote);
  const localParts = parseAppVersionParts(local);
  if (!remoteParts || !localParts) {
    const normalizedRemote = normalizeAppVersion(remote);
    const normalizedLocal = normalizeAppVersion(local);
    return Boolean(normalizedRemote && normalizedLocal && normalizedRemote !== normalizedLocal);
  }
  const length = Math.max(remoteParts.length, localParts.length);
  for (let index = 0; index < length; index += 1) {
    const remotePart = remoteParts[index] || 0;
    const localPart = localParts[index] || 0;
    if (remotePart !== localPart) {
      return remotePart > localPart;
    }
  }
  return false;
}
export function parseLatestRelease(release, { allowDeveloperPreviews = false, platform = "tizen" } = {}) {
  if (!release || release.draft) return null;
  const releaseTag = String(release.tag_name || "");
  const isPreview = release.prerelease === true;
  const version = (isPreview && allowDeveloperPreviews
    ? /^tv-preview-v(\d+\.\d+\.\d+)$/.exec(releaseTag)
    : !isPreview && /^v(\d+\.\d+\.\d+)$/.exec(releaseTag))?.[1];
  if (!version || !Array.isArray(release.assets)) return null;
  const webos = platform === "webos";
  const assetName = "Starlit-" + (webos ? "WebOS-" : "Tizen-") + version + (webos ? ".ipk" : ".wgt");
  const checksum = webos ? "SHA256SUMS-WebOS" : "SHA256SUMS-Tizen";
  if (!release.assets.some(asset => asset.name === assetName) ||
      !release.assets.some(asset => asset.name === checksum)) return null;
  const tag = "v" + version;
  return {
    tag,
    title: String(release.name || releaseTag).trim() || releaseTag,
    notes: String(release.body || "").trim(),
    releaseUrl: TV_RELEASE_URL_PREFIX + encodeURIComponent(releaseTag),
    assetName,
    ...(isPreview ? { preview: true } : {})
  };
}

export function selectLatestTizenRelease(releases, currentVersion, options = {}) {
  if (!Array.isArray(releases)) return null;
  const candidates = releases
    .map(release => parseLatestRelease(release, options))
    .filter(release => release && isRemoteAppVersionNewer(release.tag, currentVersion));
  candidates.sort((a, b) => isRemoteAppVersionNewer(a.tag, b.tag) ? -1
    : isRemoteAppVersionNewer(b.tag, a.tag) ? 1 : Number(Boolean(a.preview)) - Number(Boolean(b.preview)));
  return candidates[0] || null;
}

export async function getLatestAppUpdate({
  currentVersion,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  allowDeveloperPreviews = PREVIEW_BUILD,
  platform = platformForBuild()
} = {}) {
  if (typeof fetchImpl !== "function") throw new Error("Fetch is unavailable");
  const controller = typeof globalThis.AbortController === "function" ? new AbortController() : null;
  let timeoutId;
  try {
    const request = fetchImpl(TV_RELEASES_URL, {
      method: "GET",
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
      redirect: "manual",
      signal: controller?.signal
    });
    const releases = await Promise.race([
      Promise.resolve(request).then(async response => {
        if (!response?.ok || response.type === "opaqueredirect") {
          const error = new Error("GitHub release check failed: HTTP " + Number(response?.status || 0));
          error.status = Number(response?.status || 0);
          throw error;
        }
        return response.json();
      }),
      new Promise((_, reject) => {
        timeoutId = setTimeout(() => {
          controller?.abort();
          reject(new Error("GitHub release check timed out"));
        }, Math.max(1, Number(timeoutMs) || DEFAULT_TIMEOUT_MS));
      })
    ]);
    return selectLatestTizenRelease(releases, currentVersion, { allowDeveloperPreviews, platform });
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
  }
}
function isRetryableUpdateCheckError(error) {
  const status = Number(error?.status || 0);
  return status === 0 || status === 408 || status === 429 || status >= 500;
}
export async function getLatestAppUpdateWithRetry({
  currentVersion,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  allowDeveloperPreviews = PREVIEW_BUILD,
  platform = platformForBuild(),
  retryDelayMs = DEFAULT_RETRY_DELAY_MS,
  maxAttempts = DEFAULT_MAX_ATTEMPTS
} = {}) {
  const attempts = Math.max(1, Number(maxAttempts) || DEFAULT_MAX_ATTEMPTS);
  let lastError = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await getLatestAppUpdate({ currentVersion, fetchImpl, timeoutMs, allowDeveloperPreviews, platform });
    } catch (error) {
      lastError = error;
      if (attempt >= attempts || !isRetryableUpdateCheckError(error)) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(retryDelayMs) || 0)));
    }
  }
  throw lastError || new Error("App update check failed");
}
