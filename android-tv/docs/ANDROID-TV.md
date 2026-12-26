# Android TV / Google TV

The dedicated Android TV application is now maintained in this directory. The source is
imported from the GPL-3.0 Starlit v1.34.0 release, including the shared Compose UI,
full Android streaming runtime, and original Android test sources. It is not the phone APK.

`com.starlit.tv` is the production package; `com.starlit.tv.debug` is debug only.
Build with a locally installed JDK 21, API 37.0 and Android build tools 36.0.0.
The standalone build does not download Java toolchains:

```sh
./gradlew :tvApp:assembleDebug :composeApp:testAndroidHostTest --no-configuration-cache
./gradlew :tvApp:assembleRelease --no-configuration-cache
```

The latter output is unsigned. Only the original controlled signing key may sign upgrades.
The previous signed APK has version code 13400. Independent Android TV releases use
`version.properties` (SemVer and monotonic version code), beginning with 1.34.1 (13401).
Existing TV installations can update in-place only if the certificate is unchanged.

This is an Android TV developer preview. Actual television playback, account sync and remote
navigation require hardware acceptance. Host tests drive the profile picker, tabs, details and
sources by remote and check that the focused control is outlined; the shared player flow retains
its previous limitations, and Fire OS is unverified.
Android TV APKs cannot be installed on Samsung Tizen or LG webOS, whose existing
builds/releases are independent.

## Torrents before playback

When torrent playback is enabled and no debrid service is configured, resting on a torrent source for
about a second joins that torrent and fetches the start and the end of its file, usually around 4 MB.
Choosing the source continues from there. Only one torrent is kept ready; moving to another source
leaves it, and leaving the page does so after ten seconds. Nothing is fetched ahead while a stream plays.

## Automatic updates

The TV app updates itself from this repository's releases. When it starts, and every six hours
while it stays open, it reads the release list and takes the highest version that is published
under an `android-tv-preview-vX.Y.Z` (or `android-tv-vX.Y.Z`) tag and has a file named
`Starlit-TV-X.Y.Z.apk`. Samsung and LG releases never match. A newer version is downloaded in the
background, checked against the SHA-256 digest GitHub reports for the file, and offered on screen
once it is complete. Android itself refuses an APK signed with another certificate.

- The viewer has to allow Starlit to install apps once; the app opens that settings page.
- On Android 12 and newer, a downloaded update then installs by itself 15 seconds after the viewer
  has left the app, unless playback or a download is still running. Android may still ask for the
  first update, because it installs without a question only what the app itself installed before.
- Older versions ask before every installation.
- Settings has a "Check for updates" tile and a switch for automatic updates.

Installations from before this feature have to be updated by hand once. Phone releases and their
update channels are not used on television. Debug builds do not check by themselves.

For the original released implementation, see the
[legacy Android TV guide](https://github.com/Beelzebub2/starlit/blob/aaee93c7cb3e2d8a55efef421c09d3825ef243f4/docs/ANDROID-TV.md).

## Release gates

Run the Android TV workflow against a reviewed commit. It compiles debug and
minified release APKs, runs the shared Android host tests and validates Leanback
identity, version and supported ABIs. The release APK must also launch and survive
D-pad/Back navigation on an anonymous Android TV emulator using a disposable
test-only certificate. These gates do not establish hardware playback acceptance.

The debug gate verifies and caches the four pinned Robolectric 4.16 instrumented
runtime JARs (API 24, 26, 34 and 36), then runs the full host-test suite using
Robolectric's offline local SDK resolver. Missing or corrupt runtimes fail the
preparation step; a Maven transport failure cannot silently skip a test. To use
the same verified SDKs locally, run `bash scripts/prepare-robolectric-sdk.sh <directory>`
and set `STARLIT_ROBOLECTRIC_SDK_DIR` to that absolute directory before Gradle.

Create the independent source tag `android-tv-v1.34.1` from the exact reviewed
Dev commit. The workflow rejects nonmatching version tags, signs in an isolated
job, compares the signing certificate with the original v1.34.0 certificate,
and publishes only the matching `android-tv-preview-v1.34.1` prerelease with
checksums. Never re-sign the legacy APK, change the production package ID, or
release a preview built with the emulator key.

The release build needs the same existing public account-service client settings
as the original Starlit release; the signer needs the original Android signing
configuration. Availability must be verified by the authorized release maintainer.

Retain the original registered public tracking client IDs (Trakt, Simkl, MDBList);
see [tracking provider configuration](TRACKING-PROVIDERS.md). No client secrets belong in the app.

The imported native AARs are unchanged binaries from the original public GPL-3.0
source release; their Git IDs and SHA-256 values are recorded in [UPSTREAM.json](../UPSTREAM.json).
This source import does not claim to rebuild those prebuilt libraries from source.
Retain the original upstream licensing and provenance when updating them.
The build keeps the inherited `nuvio.composeapp.generated.resources` namespace
for Compose resource compatibility, including translated strings. The patched
ExoPlayer and UI AARs replace exactly the equivalent Maven Media3 modules;
other Media3 dependencies remain enabled.

The CI jobs require the standard Ubuntu 24.04 runner's preinstalled API 37.0
revision 2 and build tools 36.0.0. SDK license acceptance is not automated.
The emulator job may install only the official emulator and API 36 Android TV
x86_64 image through the provider's existing SDK license coverage. If an SDK
component or existing license is unavailable, the workflow stops; no new
agreement is accepted and no preview is signed.
