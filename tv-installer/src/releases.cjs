"use strict";
const { createHash } = require("node:crypto");
const { inspectIpk, MAX_IPK } = require("./ipk.cjs");
const { inspectWgt, MAX_WGT } = require("./wgt.cjs");
const { platformInfo } = require("./platforms.cjs");
const settings = require("../installer.config.json");

const REPO = settings.githubRepo;
const MAX_CHECKSUMS = 16 * 1024;
const RELEASE_API = "https://api.github.com/repos/" + REPO + "/releases?per_page=20";

function selectLatestPreview(releases) {
  const candidates = (Array.isArray(releases) ? releases : []).filter(release =>
    release && !release.draft && release.prerelease === true &&
    /^tv-preview-v\d+\.\d+\.\d+$/.test(String(release.tag_name || ""))
  );
  candidates.sort((a, b) => {
    const left = a.tag_name.slice("tv-preview-v".length).split(".").map(Number);
    const right = b.tag_name.slice("tv-preview-v".length).split(".").map(Number);
    return right[0] - left[0] || right[1] - left[1] || right[2] - left[2];
  });
  if (!candidates.length) throw new Error("No standalone Starlit TV developer preview is published");
  return candidates[0];
}

function expectedReleaseAssets(release, platform = "webos", versionTag = null) {
  const spec = platformInfo(platform);
  const previewTag = String(release?.tag_name || "");
  if (!release || release.draft || release.prerelease !== true ||
      !/^tv-preview-v\d+\.\d+\.\d+$/.test(previewTag) ||
      (versionTag !== null && previewTag !== "tv-preview-" + versionTag)) {
    throw new Error("No matching Starlit TV developer preview is available");
  }
  const name = spec.filePrefix + "-" + previewTag.slice("tv-preview-v".length) + spec.extension;
  const assets = Array.isArray(release.assets) ? release.assets : [];
  const fileAsset = assets.find(x => x.name === name);
  const sums = assets.find(x => x.name === spec.checksumFile);
  if (!fileAsset || !sums) {
    throw new Error("No verified " + spec.label + " package in the matching TV developer preview. Select a local " + spec.extension + " instead.");
  }
  return { filename: name, packageUrl: approvedAssetUrl(fileAsset.browser_download_url, previewTag, name),
    checksumUrl: approvedAssetUrl(sums.browser_download_url, previewTag, spec.checksumFile) };
}
function approvedAssetUrl(raw, tag, filename) {
  const address = new URL(String(raw || ""));
  const permittedPath = "/" + REPO + "/releases/download/" + tag + "/" + filename;
  if (address.protocol !== "https:" || address.hostname !== "github.com" ||
      address.pathname !== permittedPath || address.username || address.password ||
      address.search || address.hash) {
    throw new Error("Untrusted Starlit release asset URL");
  }
  return address.toString();
}
function parseChecksum(text, filename) {
  const matches = String(text).split(/\r?\n/).map(line => /^([0-9a-fA-F]{64})  (.+)$/.exec(line.trim()))
    .filter(match => match && match[2] === filename);
  if (matches.length !== 1) throw new Error("No unambiguous SHA-256 value for the selected TV package");
  return matches[0][1].toLowerCase();
}
async function fetchBounded(fetchImpl, url, limit, timeoutMs = 30000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const result = await fetchImpl(url, {
      signal: controller.signal, redirect: "follow", cache: "no-store",
      headers: { "User-Agent": "Starlit-TV-Installer", Accept: "application/vnd.github+json" }
    });
    if (!result.ok) throw new Error("Starlit download failed (HTTP " + result.status + ")");
    const contentLength = Number(result.headers?.get("content-length") || 0);
    if (contentLength > limit) throw new Error("Response exceeds the safe size limit");
    const chunks = [];
    let size = 0;
    for await (const chunk of result.body) {
      size += chunk.length;
      if (size > limit) throw new Error("Response exceeds the safe size limit");
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks, size);
  } finally {
    clearTimeout(timeout);
  }
}
async function fetchVerifiedRelease({
  fetchImpl = globalThis.fetch, onStatus = () => {}, platform = "webos"
} = {}) {
  const spec = platformInfo(platform);
  const metadataBuffer = await fetchBounded(fetchImpl, RELEASE_API, 2 * 1024 * 1024, 10000);
  const preview = selectLatestPreview(JSON.parse(metadataBuffer.toString("utf8")));
  const versionTag = preview.tag_name.slice("tv-preview-".length);
  onStatus("Checking the " + versionTag + " TV developer preview");
  const assets = expectedReleaseAssets(preview, platform, versionTag);
  onStatus("Checking Starlit's published SHA-256 checksum");
  const sums = await fetchBounded(fetchImpl, assets.checksumUrl, MAX_CHECKSUMS, 15000);
  const expected = parseChecksum(sums.toString("utf8"), assets.filename);
  onStatus("Downloading verified Starlit " + spec.label + " developer-preview package");
  const bytes = await fetchBounded(fetchImpl, assets.packageUrl, platform === "webos" ? MAX_IPK : MAX_WGT, 60000);
  if (createHash("sha256").update(bytes).digest("hex") !== expected) {
    throw new Error("Package SHA-256 verification failed; nothing was installed");
  }
  const manifest = platform === "webos" ? inspectIpk(bytes) : await inspectWgt(bytes);
  if (manifest.version !== versionTag.slice(1)) {
    throw new Error("TV package version does not match its release tag");
  }
  return { bytes, filename: assets.filename, sha256: expected, manifest };
}
module.exports = { selectLatestPreview, expectedReleaseAssets, approvedAssetUrl, parseChecksum, fetchBounded, fetchVerifiedRelease };
