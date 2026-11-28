# Starlit TV developer preview

This independent release contains Samsung Tizen WGT and LG webOS IPK packages, plus
the TV installer for Windows, Linux and macOS. CI verifies package contents,
identity and SHA-256 checksums. Physical-TV acceptance is still required for a
stable release. Samsung WGTs require per-TV signing; LG requires Developer Mode
and authenticated pairing. macOS installer previews are unsigned and not notarized.

The first standalone version is 2.0.0. Existing 1.x installations can update in
place using the matching certificate and application ID. Select the new official
release in the TV installer; do not uninstall the existing app. Old clients
continue checking their original repository until migrated.

Developer installations do not receive Store-managed automatic updates. Preview
builds check the standalone repository for matching developer previews. Stable
builds never accept developer previews. Use the installer and device guides for
the actual installation.
