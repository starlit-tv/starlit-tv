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
The TV package intentionally disables the phone updater. Android TV APKs cannot be installed on
Samsung Tizen or LG webOS, whose existing builds/releases are independent.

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
