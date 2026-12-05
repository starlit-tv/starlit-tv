# Starlit TV for Samsung Tizen

Independent TV client in this repository's `tizen/` subtree. Adapted from [NuvioTVSmart](https://github.com/NuvioMedia/NuvioTVSmart) at the exact revision in [UPSTREAM.json](UPSTREAM.json), under GPLv3. Copyright and license notices remain intact. Starlit is independent; upstream does not endorse this adaptation.

**NOT FULLY DEVICE-VERIFIED.** A Samsung Tizen 5.0 TV has passed development
signature acceptance, installation, launch and basic guest/settings navigation.
Playback, account sync, sustained local streaming, standby recovery, signed
update preservation and other Tizen generations are not yet verified.
Stable release promotion stays blocked until the exact WGT passes
[the physical-device acceptance protocol](docs/DEVICE-ACCEPTANCE.md).

Build with Node 24:

```sh
cd tizen
npm ci --ignore-scripts
npm ci --ignore-scripts --prefix engine-runtime
npm run lint
npm test
npm run package:tizen
npm run verify:package
npm run test:browser
```

The unsigned `artifacts/Starlit-Tizen-<version>.wgt` includes the local streaming Web Service and optional PluginService. Required service/runtime checks fail packaging if anything is absent. ZIP timestamps/order are fixed; a second build must match `SHA256SUMS-Tizen`. Account discovery uses Starlit's public HTTPS discovery endpoint; no upstream identity service or credentials are included. A custom HTTPS account server remains available from the account screen.

The TV interface includes Home, Search, Library, title/episode details, source selection, profile switching, collections, Settings and AVPlay controls. Its styling layer (`css/starlit-ui.css`) only animates transform and opacity: 2022+ sets get the full motion, older sets a shorter opacity-first variant, and Settings → Display & scaling → Lighter animations turns motion off. `node scripts/tv-design-capture.mjs --all` screenshots every screen and Settings section; `--perf` reports the main-thread cost of held-key navigation on a 6× throttled CPU, for comparing two builds on one machine. Catalog and stream providers come only from manifests the user adds. Sources retain quality/size/provider/seed metadata supplied by add-ons. No offline queue or durable media library is implemented; local torrent pieces use bounded memory and are released after playback ends.

Tizen 4 is direct-only. Tizen 5/5.5 local streaming requires a successful packaged service, trusted MessagePort and HTTP Range probe. Tizen 6+ plugin execution also requires its runtime capability probes. Version numbers are eligibility gates, not proof a particular firmware works. Protected stream and codec/audio/subtitle compatibility must be tested on the target TV.

Account linking uses short-lived, one-use device authorization. Only the human approval code goes in the QR URL. Sessions refresh through Starlit Auth; sign-out attempts device revocation and clears local account data. Per-profile library, add-ons, settings, collections, progress and watched history use the existing scoped RPC contracts. TV preferences have a separate `tv` settings blob. The app's sandboxed credential storage is private to the distinct package ID; it is not claimed to be hardware-encrypted.

MyAnimeList: connect on Starlit desktop, then explicitly select **Sync connection to linked TVs** in desktop Tracking settings. This shares OAuth credentials through the private provider-credential contract (the account server administrator is trusted). In TV Settings → Integrations → MyAnimeList, load the linked account. The TV can manage statuses and update watched episodes only for explicit `mal:` IDs after the watched threshold. Clearing the TV session keeps the desktop connection. Refresh tokens are reconciled through account sync; concurrent external token revocation requires reconnecting.

See [Apps2Samsung installation](docs/INSTALL.md), [port ownership](docs/PORT-MAP.md), [license notices](docs/NOTICES.md), and [device acceptance](docs/DEVICE-ACCEPTANCE.md). Android and desktop download functionality is unchanged.

For opening, recap and credits detection, see [Skip markers on TV](docs/SKIP-MARKERS.md) for source priority, runtime validation, retry behavior and post-credit protection.

**Episode calendar:** open Library and select Episode calendar. Month view shows
the number of dated episodes each day; Agenda lists the selected month's releases.
Choose an episode to open its series details and season. The calendar follows up
to 150 series in the active profile, prioritizing activity in the last 90 days
and saved titles. It skips paused/dropped Simkl series, read-only MDBList entries,
movies and private media-server IDs. Dates come from compatible, enabled metadata
add-ons; missing and invalid dates are never inferred. Date-only values keep
their stated day, while timestamp values use the TV's local timezone. Metadata
requests use at most three concurrent lookups and two compatible sources per
title. The memory-only cache is cleared on profile/account changes; no new
backend, schedule sync or notifications are required. If a profile explicitly
declares a child restriction, the calendar stays unavailable until a shared
age-rating policy can safely filter schedules. The behavior draws on
[NuvioMobile's episode calendar](https://github.com/NuvioMedia/NuvioMobile/pull/2889).

The app checks the standalone TV repository for matching release assets on startup (developer previews only in preview builds) and offers
a scannable update link. Store-distributed releases opt into Samsung's
scheduled auto-updates; developer-sideloaded WGTs use Apps2Samsung/TV-Store
or the optional checksum-verifying PC updater described in
[installation and updates](docs/INSTALL.md). A sideloaded app cannot
silently self-install without the Tizen platform privilege.

## LG webOS developer build

Starlit also targets LG webOS 5+ with an isolated `app.starlit.webos` IPK. See the [LG build and installation guide](docs/WEBOS.md) and [Starlit TV Installer](../tv-installer/README.md). The webOS package remains **NOT DEVICE-VERIFIED** and will not be published as a stable release without physical-TV acceptance.
