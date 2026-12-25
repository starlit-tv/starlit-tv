#!/usr/bin/env bash
# The standard Ubuntu 24.04 runner image already includes these packages.
# Do not install SDK components or accept new license agreements in this gate.
set -euo pipefail

sdk=${ANDROID_HOME:?Expected the preinstalled Android SDK}
platform="$sdk/platforms/android-37.0"
tools="$sdk/build-tools/36.0.0"

test -s "$platform/package.xml"
test -s "$platform/android.jar"
grep -Fxq 'AndroidVersion.ApiLevel=37.0' "$platform/source.properties"
grep -Fxq 'Pkg.Revision=2' "$platform/source.properties"
test -s "$tools/package.xml"
for executable in aapt apksigner zipalign; do
    test -x "$tools/$executable"
done
test -x "$sdk/platform-tools/adb"
test -s "$sdk/licenses/android-sdk-license"
java -version
jdk="$(javac -version 2>&1)"
[[ "$jdk" == "javac 21."* || "$jdk" == "javac 21" ]]
printf '%s\n' "$jdk"
echo 'Preinstalled API 37.0 rev 2, build tools 36.0.0, and existing SDK license record verified.'
