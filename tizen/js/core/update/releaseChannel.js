// The distribution owner is fixed even when the source is built from a fork.
export const TV_RELEASE_REPO = "starlit-tv/starlit-tv";
export const TV_RELEASES_URL = "https://api.github.com/repos/" + TV_RELEASE_REPO + "/releases?per_page=50";
export const TV_RELEASE_URL_PREFIX = "https://github.com/" + TV_RELEASE_REPO + "/releases/tag/";

export function isOfficialTvReleaseUrl(url) {
  return /^https:\/\/github\.com\/starlit-tv\/starlit-tv\/releases\/tag\/(?:tv-preview-)?v\d+\.\d+\.\d+$/.test(url || "");
}
