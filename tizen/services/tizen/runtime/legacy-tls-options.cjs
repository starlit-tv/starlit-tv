/* ES5 for Samsung's legacy Node Web Services. */
"use strict";

var fs = require("fs");
var path = require("path");
var crypto = require("crypto");
var bundleSha256 = "e356a5219f234da64b8589947e3a6f1ed9fc0906358c8d354d804bf3c0ff2f12";
var cachedRoots;

function validateRootBundle(bytes) {
  if (crypto.createHash("sha256").update(bytes).digest("hex") !== bundleSha256) {
    throw new Error("Legacy public TLS root bundle integrity check failed");
  }
  var roots = bytes.toString("utf8").match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g);
  if (!roots || roots.length !== 113) {
    throw new Error("Legacy public TLS root bundle is invalid");
  }
  return roots;
}

function legacyRoots() {
  if (!cachedRoots) {
    cachedRoots = validateRootBundle(fs.readFileSync(path.join(__dirname, "legacy-public-ca.pem")));
  }
  return cachedRoots;
}

function verifiedHttpsOptions(options, nodeVersion) {
  var result = Object.assign({}, options, { rejectUnauthorized: true });
  var major = Number(String(nodeVersion || process.versions.node).split(".")[0]);
  // Newer runtimes must keep their own maintained root store. Do not disable
  // certificate validation or use a permissive agent as a fallback.
  if (major > 0 && major < 6) result.ca = legacyRoots().slice();
  return result;
}

module.exports = { verifiedHttpsOptions: verifiedHttpsOptions, validateRootBundle: validateRootBundle };
