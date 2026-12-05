# License and provenance notices

The UI, navigation and TV integrations were adapted from the public
[NuvioTVSmart](https://github.com/NuvioMedia/NuvioTVSmart) project at the
revision pinned in [UPSTREAM.json](../UPSTREAM.json), under GPL-3.0-only.
The full [GPL-3.0 license](../LICENSE) is retained; the adaptation is not
endorsed by its upstream maintainers.

The new local EngineFS facade is under [MIT](../engine-runtime/LICENSE).
Bundled third-party license texts and exact dependency hashes are included
in `services/tizen/runtime/THIRD-PARTY-LICENSES.txt` and
`services/tizen/runtime/runtime-manifest.json`.
See [the dependency audit](../engine-runtime/AUDIT.md) for legacy advisory
risks and restrictions. Build-time checksum validation is not a guarantee
of vulnerability-free dependencies.

## Legacy Samsung HTTPS trust roots

The pinned public CA bundle is the Mozilla root certificate extraction dated
2026-12-03, published by curl at https://curl.se/ca/cacert-2026-12-03.pem.
The original header and certificate fingerprints are retained verbatim. Its
SHA-256 is e356a5219f234da64b8589947e3a6f1ed9fc0906358c8d354d804bf3c0ff2f12.
Only legacy Node versions below 6 use it for the Samsung media proxy and
TX3G HTTPS range reader; certificate and hostname verification remain enabled.
Modern runtimes continue using their built-in trust store. This snapshot
requires review and replacement as public trust roots change. The extraction
is licensed under MPL-2.0; the license is included beside the bundle as
legacy-public-ca-LICENSE.txt. See https://curl.se/docs/caextract.html for
provenance and the limitations of converting browser trust constraints to PEM.

## Bounded webOS DTS clock adaptation

The DTS sample-clock correction is adapted from GPL-3.0-only
[NuvioTVSmart PR #2033](https://github.com/NuvioMedia/NuvioTVSmart/pull/2033).
The packaging transform validates the Git blob identities of the two pinned
service files before applying the narrow compatibility change. The service
source pin, 8-second lead and 24 MiB buffer budget remain unchanged. The
first-unit correction is bounded to 100 ms; persistent larger discontinuities
remain errors. No runtime source downloads or new dependency are introduced.
