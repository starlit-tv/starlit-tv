import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { X509Certificate } from "node:crypto";
import { createSecureContext } from "node:tls";
import legacyTls from "../services/tizen/runtime/legacy-tls-options.cjs";

test("the pinned official bundle contains current public roots and loads as TLS trust", () => {
  const bundle = readFileSync(new URL("../services/tizen/runtime/legacy-public-ca.pem", import.meta.url));
  const roots = legacyTls.validateRootBundle(bundle);
  assert.equal(roots.length, 113);
  const fingerprints = roots.map((pem) => new X509Certificate(pem).fingerprint256);
  assert.ok(fingerprints.includes("96:BC:EC:06:26:49:76:F3:74:60:77:9A:CF:28:C5:A7:CF:E8:A3:C0:AA:E1:1A:8F:FC:EE:05:C0:BD:DF:08:C6"));
  assert.equal(new Set(fingerprints).size, roots.length);
  assert.doesNotThrow(() => createSecureContext({ ca: roots }));
  assert.throws(() => legacyTls.validateRootBundle(Buffer.concat([bundle, Buffer.from("modified")])), /integrity/);
});

test("only legacy Node gets the alternate trust bundle; verification and lookup stay intact", () => {
  const lookup = () => {};
  const legacy = legacyTls.verifiedHttpsOptions({ lookup, rejectUnauthorized: false }, "4.4.3");
  assert.equal(legacy.rejectUnauthorized, true);
  assert.equal(legacy.lookup, lookup);
  assert.equal(legacy.ca.length, 113);
  legacy.ca.length = 0;
  assert.equal(legacyTls.verifiedHttpsOptions({}, "5.12.0").ca.length, 113);
  for (const version of ["6.0.0", "24.15.0", "unknown"]) {
    assert.deepEqual(legacyTls.verifiedHttpsOptions({ lookup }, version), { lookup, rejectUnauthorized: true });
  }
});
