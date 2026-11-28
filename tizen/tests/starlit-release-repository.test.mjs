import { test } from "node:test";
import assert from "node:assert/strict";
import { releaseRepoForBuild, TV_RELEASE_REPO } from "../scripts/release-repository.mjs";

test("release feed always identifies the canonical standalone repository", () => {
  assert.equal(TV_RELEASE_REPO, "starlit-tv/starlit-tv");
  for (const value of [undefined, "", "Beelzebub2/starlit", "attacker/fork", TV_RELEASE_REPO]) {
    assert.equal(releaseRepoForBuild(value), TV_RELEASE_REPO);
  }
});
