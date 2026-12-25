#!/usr/bin/env bash
set -euo pipefail

# Robolectric resolves Android framework JARs outside the Gradle dependency cache.
# Fetch exactly the instrumented JARs and verify their pinned Maven Central bytes
# before tests. The local resolver uses flat artifact filenames, not Maven POMs.
verify_jar() {
    [[ -f "$2" && ! -L "$2" ]] && printf '%s  %s\n' "$1" "$2" | sha512sum --check --status
}

prepare_sdk() (
    local directory="$1" version="$2" checksum="$3"
    local name="android-all-instrumented-$version.jar"
    local module="org/robolectric/android-all-instrumented/$version"
    local destination="$directory/$name" scratch temporary host
    mkdir -p -- "$directory"
    [[ -d "$directory" && ! -L "$directory" ]]
    if verify_jar "$checksum" "$destination"; then
        echo "Verified cached Robolectric $name"
        return
    fi
    # An unexpected non-file or symlink is never used or overwritten.
    if [[ -L "$destination" || ( -e "$destination" && ! -f "$destination" ) ]]; then
        echo "Unexpected Robolectric cache entry: $name" >&2
        return 1
    fi
    scratch="$(mktemp -d "$directory/.provision.XXXXXXXX")"
    temporary="$scratch/sdk.jar"
    trap 'rm -f -- "$temporary"; rmdir -- "$scratch"' EXIT

    # Only the existing Maven Central endpoints used by Starlit's mobile CI.
    # Retry bounded transport errors; integrity errors must fail immediately.
    for host in repo.maven.apache.org repo1.maven.org maven-central.storage-download.googleapis.com; do
        rm -f -- "$temporary"
        if curl --proto '=https' --proto-redir '=https' --tlsv1.2 \
            --fail --location --silent --show-error \
            --retry 2 --retry-all-errors --retry-delay 4 --retry-max-time 60 \
            --connect-timeout 15 --max-time 120 \
            "https://$host/maven2/$module/$name" -o "$temporary" && [[ -s "$temporary" ]]; then
            if ! verify_jar "$checksum" "$temporary"; then
                echo "Robolectric $name SHA-512 mismatch." >&2
                return 1
            fi
            mv -f -- "$temporary" "$destination"
            echo "Verified Robolectric $name"
            return
        fi
    done
    echo "Unable to fetch Robolectric $name from Maven Central." >&2
    return 1
)

main() {
    local directory="${1:?Usage: prepare-robolectric-sdk.sh ABSOLUTE_SDK_DIR}"
    [[ "$directory" = /* ]] || { echo 'Expected an absolute SDK directory.' >&2; return 1; }
    # Robolectric 4.16's preinstrumented i7 jars. SDK levels match the imported
    # host-test @Config declarations; hashes also pin the existing mobile SDKs.
    # API 24
    prepare_sdk "$directory" 7.0.0_r1-robolectric-r1-i7 \
        0776aacfdcc10a0f11485b22016c04162697506b4c5b30678ca224cafc2550c1f4c0ab36a57f1ed899b1df02d5d8ee7d9130608dcf52173becd879a5689ad9a9
    # API 26
    prepare_sdk "$directory" 8.0.0_r4-robolectric-r1-i7 \
        c55e2053f3ae35d617ce02b0ecd311c1f72fcd671eaff873fb203e106b2dc444b870677b71be546a062045fc0a473926bb1668bd43f9051176826aab3f732aab
    # API 34
    prepare_sdk "$directory" 14-robolectric-10818077-i7 \
        7cdc0b1306e7865f1acd25a363073149654caee5b8e278c5ae37ff4724185724eff39f0b0111800b521e640bb28698d9d2e655134a801569a0f07470e7b5f455
    # API 36
    prepare_sdk "$directory" 16-robolectric-13921718-i7 \
        0576318b89abb0a1c9a760a61bb68ccd2d509b33164b8265d6b1fb587a4b7629e1e805b6c7f8fbefab94fc03c8db8100b1d4856a32728803c242d2677aa7ec76
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
    main "$@"
fi
