import { test } from 'node:test';
import { deepEqual, equal, match, doesNotMatch } from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const sharedBuild = read('composeApp/build.gradle.kts');

test('standalone Compose root retains the original resource namespace and resource sync', () => {
    match(read('settings.gradle.kts'), /^rootProject\.name = "StarlitAndroidTV"$/m);
    match(sharedBuild, /^\s*packageOfResClass = "nuvio\.composeapp\.generated\.resources"$/m);
    match(sharedBuild, /from\(layout\.projectDirectory\.dir\("src\/commonMain\/composeResources"\)\)/);
    match(sharedBuild, /from\(rootProject\.layout\.projectDirectory\.file\("docs\/RELEASE-NOTES\.md"\)\)/);
    match(sharedBuild, /directoryProvider = bundleReleaseNotes\.map/);
});

test('only the two Media3 modules provided by original patched AARs are excluded', () => {
    const excluded = [...sharedBuild.matchAll(/exclude\(group = "androidx\.media3", module = "([^"]+)"\)/g)]
        .map(match => match[1]).sort();
    deepEqual(excluded, ['media3-exoplayer', 'media3-ui']);
    match(sharedBuild, /implementation\(fileTree\(mapOf\("dir" to "libs", "include" to listOf\("lib-\*\.aar"\)\)\)\)/);
    match(sharedBuild, /implementation\(files\("libs\/quickjs-kt-android-1\.0\.5-nuvio\.aar"\)\)/);
    for (const component of ['exoplayer.hls', 'exoplayer.dash', 'exoplayer.smoothstreaming',
        'exoplayer.rtsp', 'datasource', 'datasource.okhttp', 'decoder', 'session', 'common',
        'container', 'extractor']) {
        equal(sharedBuild.includes(`implementation(libs.androidx.media3.${component})`), true, component);
    }
});

test('all seven inherited AARs retain their original upstream hashes', () => {
    const expected = JSON.parse(read('UPSTREAM.json')).inherited_android_aar_sha256;
    const libs = new URL('../composeApp/libs/', import.meta.url);
    const names = readdirSync(libs).filter(name => name.endsWith('.aar')).sort();
    equal(names.length, 7);
    deepEqual(names, Object.keys(expected).sort());
    for (const name of names) {
        const digest = createHash('sha256').update(readFileSync(new URL(name, libs))).digest('hex');
        equal(digest, expected[name], name);
    }
});

test('Android TV uses the locally installed JDK rather than downloading a toolchain', () => {
    doesNotMatch(read('settings.gradle.kts'), /id\("org\.gradle\.toolchains\.foojay-resolver-convention"\)/);
    match(read('gradle.properties'), /^org\.gradle\.java\.installations\.auto-download=false$/m);
    match(read('gradle.properties'), /^android\.builder\.sdkDownload=false$/m);
    match(read('scripts/require-sdk.sh'), /javac -version/);
});
