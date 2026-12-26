#!/usr/bin/env bash
# Run only on an ephemeral GitHub-hosted CI machine; never accept SDK licenses.
set -euo pipefail
sdk=${ANDROID_HOME:?Expected the preinstalled Android SDK}
manager="$sdk/cmdline-tools/latest/bin"
image='system-images;android-36;android-tv;x86_64'
image_dir="$sdk/system-images/android-36/android-tv/x86_64"
export ANDROID_AVD_HOME="${RUNNER_TEMP:?}/starlit-tv-avd"
export ANDROID_SERIAL=emulator-5554
mkdir -p "$ANDROID_AVD_HOME"

# A provider-prelicensed package can install without prompts. If a new license
# is required, EOF refuses it and the subsequent package checks fail closed.
"$manager/sdkmanager" --sdk_root="$sdk" --install emulator "$image" </dev/null
test -x "$sdk/emulator/emulator"
test -s "$image_dir/package.xml"
test -s "$image_dir/system.img"
test -s "$sdk/licenses/android-sdk-license"

# Answer only the avdmanager custom-hardware-profile question, not SDK terms.
printf 'no\n' | "$manager/avdmanager" create avd --name starlit-ci-tv \
    --package "$image" --device tv_1080p --tag android-tv --abi x86_64
"$sdk/emulator/emulator" -avd starlit-ci-tv -port 5554 -accel on -memory 2048 \
    -no-window -no-snapshot -gpu swiftshader_indirect -noaudio -no-boot-anim \
    > "$RUNNER_TEMP/starlit-tv-emulator.log" 2>&1 &
emulator_pid=$!
cleanup() {
    status=$?
    if [[ "$status" != 0 ]]; then
        # Without this, an emulator that never comes up leaves no trace of why.
        kill -0 "$emulator_pid" 2>/dev/null && echo 'The emulator is still running.' || echo 'The emulator has exited.'
        "$sdk/platform-tools/adb" devices || true
        echo '::group::Emulator log'
        tail -n 200 "$RUNNER_TEMP/starlit-tv-emulator.log" || true
        echo '::endgroup::'
    fi
    "$sdk/platform-tools/adb" -s "$ANDROID_SERIAL" emu kill >/dev/null 2>&1 || true
    kill "$emulator_pid" 2>/dev/null || true
    wait "$emulator_pid" 2>/dev/null || true
}
trap cleanup EXIT
export PATH="$sdk/platform-tools:$sdk/emulator:$PATH"
timeout 240 adb wait-for-device
for attempt in $(seq 1 90); do
    if [[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == 1 ]]; then
        bash android-tv/scripts/tv-emulator-smoke.sh
        exit
    fi
    kill -0 "$emulator_pid"
    sleep 2
done
echo '::error::Android TV emulator did not boot in the bounded interval.'
exit 1
