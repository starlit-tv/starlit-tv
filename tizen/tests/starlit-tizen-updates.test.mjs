import { TV_RELEASES_URL } from "../js/core/update/releaseChannel.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  getLatestAppUpdate,
  getLatestAppUpdateWithRetry,
  parseLatestRelease,
  selectLatestTizenRelease
} from "../js/core/update/appUpdateService.js";

function release(version, {
  hasPackage = true,
  hasChecksum = true,
  draft = false,
  prerelease = false,
  packageVersion = version
} = {}) {
  const assets = [
    ...(hasPackage ? [{ name: `Starlit-Tizen-${packageVersion}.wgt` }] : []),
    ...(hasChecksum ? [{ name: "SHA256SUMS-Tizen" }] : [])
  ];
  return {
    tag_name: `v${version}`,
    name: `Starlit ${version}`,
    body: "Stable release",
    draft,
    prerelease,
    assets,
    html_url: "https://untrusted.invalid/redirect"
  };
}

test("Tizen update discovery ignores the latest native-only release", async () => {
  const releases = [
    release("1.24.2", { hasPackage: false }),
    release("1.24.1", { hasPackage: false }),
    release("1.24.0"),
    release("1.23.9")
  ];
  const seen = [];
  const result = await getLatestAppUpdate({
    currentVersion: "1.23.0",
    fetchImpl: async (url, options) => {
      seen.push([url, options?.method]);
      return { ok: true, status: 200, json: async () => releases };
    }
  });
  assert.deepEqual(seen, [[TV_RELEASES_URL, "GET"]]);
  assert.equal(result.tag, "v1.24.0");
  assert.equal(result.assetName, "Starlit-Tizen-1.24.0.wgt");
  assert.equal(result.releaseUrl,
    "https://github.com/starlit-tv/starlit-tv/releases/tag/v1.24.0");
});

test("GitHub redirects and missing repository fail closed", async () => {
  for (const status of [301, 404, 0]) {
    const seen = [];
    await assert.rejects(getLatestAppUpdate({
      currentVersion: "1.34.0",
      fetchImpl: async (url, options) => {
        seen.push([url, options.redirect]);
        return { ok: false, status };
      }
    }), /HTTP/);
    assert.deepEqual(seen, [[TV_RELEASES_URL, "manual"]]);
  }
});

test("developer previews are opt-in and must match the installed platform", () => {
  const preview = {...release("2.0.0", {prerelease:true}), tag_name:"tv-preview-v2.0.0"};
  assert.equal(parseLatestRelease(preview), null);
  const options = {allowDeveloperPreviews:true};
  assert.equal(parseLatestRelease(preview, options).releaseUrl,
    "https://github.com/starlit-tv/starlit-tv/releases/tag/tv-preview-v2.0.0");
  assert.equal(parseLatestRelease(preview, {...options, platform:"webos"}), null);
  const lg = {...preview, assets:[{name:"Starlit-WebOS-2.0.0.ipk"}, {name:"SHA256SUMS-WebOS"}]};
  assert.equal(parseLatestRelease(lg, {...options, platform:"webos"}).assetName,
    "Starlit-WebOS-2.0.0.ipk");
  assert.equal(parseLatestRelease(lg, options), null);
  assert.equal(selectLatestTizenRelease([preview], "2.0.0", options), null);
  assert.equal(selectLatestTizenRelease([preview], "1.34.0", options).preview, true);
});

test("permission and rate-limit failures never fall back to another release source", async () => {
  for (const status of [401, 403, 429, 500]) {
    let calls = 0;
    await assert.rejects(getLatestAppUpdate({
      currentVersion: "1.23.0",
      fetchImpl: async () => {
        calls++;
        return { ok: false, status };
      }
    }), new RegExp(`HTTP ${status}`));
    assert.equal(calls, 1);
  }
});

test("Tizen updates cannot be announced for mismatched, draft, prerelease or incomplete assets", () => {
  assert.equal(parseLatestRelease(release("1.25.0", { hasChecksum: false })), null);
  assert.equal(parseLatestRelease(release("1.25.0", { packageVersion: "1.24.0" })), null);
  assert.equal(parseLatestRelease(release("1.25.0", { draft: true })), null);
  assert.equal(parseLatestRelease(release("1.25.0", { prerelease: true })), null);
  assert.equal(parseLatestRelease({ ...release("1.25.0"), tag_name: "v1.25.0-rc1" }), null);
  assert.equal(parseLatestRelease({ ...release("1.25.0"), tag_name: "v1.25.0/evil" }), null);
  assert.equal(selectLatestTizenRelease([release("1.25.0")], "1.25.0"), null);
  assert.equal(selectLatestTizenRelease([release("1.25.0")], "1.26.0"), null);
  assert.equal(selectLatestTizenRelease({ latest: release("1.25.0") }, "1.0.0"), null);
});

test("newest eligible version wins even when GitHub returns an older republished tag first", () => {
  const latest = selectLatestTizenRelease([
    release("1.25.0"), release("1.27.0"), release("1.26.0")
  ], "1.24.0");
  assert.equal(latest.tag, "v1.27.0");
});

test("a non-Tizen GitHub release is not mistaken for an update", async () => {
  assert.equal(await getLatestAppUpdate({
    currentVersion: "0.1.0",
    fetchImpl: async () => ({
      ok: true,
      json: async () => [release("1.30.0", { hasPackage: false })]
    })
  }), null);
});

test("404 and malformed responses do not trigger an update notification", async () => {
  await assert.rejects(
    getLatestAppUpdate({
      currentVersion: "1.0.0",
      fetchImpl: async () => ({ ok: false, status: 404 })
    }),
    /HTTP 404/
  );
  assert.equal(await getLatestAppUpdate({
    currentVersion: "1.0.0",
    fetchImpl: async () => ({ ok: true, json: async () => ({ tag_name: "v1.30.0" }) })
  }), null);
});

test("release checks retry a transient HTTP 503 without using an unverified package", async () => {
  let attempts = 0;
  const found = await getLatestAppUpdateWithRetry({
    currentVersion: "1.21.0",
    retryDelayMs: 0,
    maxAttempts: 2,
    fetchImpl: async () => {
      attempts += 1;
      if (attempts === 1) return { ok: false, status: 503 };
      return { ok: true, status: 200, json: async () => [release("1.22.0")] };
    }
  });
  assert.equal(attempts, 2);
  assert.equal(found.tag, "v1.22.0");
});
