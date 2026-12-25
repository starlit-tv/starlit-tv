import { test } from 'node:test';
import { deepEqual, equal, match, notEqual, ok } from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./prepare-robolectric-sdk.sh', import.meta.url));
const source = readFileSync(script, 'utf8');
const fixtureBytes = 'synthetic Android framework fixture\n';
const digest = createHash('sha512').update(fixtureBytes).digest('hex');

function fixture(t) {
    const root = mkdtempSync(join(tmpdir(), 'tv-robolectric-policy-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const dir = join(root, 'sdk');
    const bin = join(root, 'bin');
    const log = join(root, 'curl.log');
    mkdirSync(dir);
    mkdirSync(bin);
    const fakeCurl = join(bin, 'curl');
    // Synthetic transport only. No actual network requests or runtime JARs.
    writeFileSync(fakeCurl, `#!/bin/sh
set -eu
while [ "$#" -gt 0 ]; do
  case "$1" in
    https://*) url="$1" ;;
    -o) shift; out="$1" ;;
  esac
  shift
done
printf '%s\\n' "$url" >> "$FAKE_CURL_LOG"
case "$FAKE_MODE" in
  all-fail) printf partial > "$out"; exit 22 ;;
  mirror) case "$url" in *repo.maven.apache.org*) printf partial > "$out"; exit 22 ;; esac ;;
  corrupt) printf invalid > "$out"; exit 0 ;;
esac
printf 'synthetic Android framework fixture\\n' > "$out"
`);
    chmodSync(fakeCurl, 0o700);
    writeFileSync(log, '');
    const target = join(dir, 'android-all-instrumented-fixture.jar');
    const run = mode => spawnSync('bash', ['-c', 'source "$1"; prepare_sdk "$2" fixture "$3"',
        'fixture', script, dir, digest], {
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FAKE_MODE: mode, FAKE_CURL_LOG: log },
        encoding: 'utf8'
    });
    const attempts = () => readFileSync(log, 'utf8').trim().split('\n').filter(Boolean);
    return { dir, target, run, attempts };
}

test('all Robolectric 4.16 host-test SDK declarations have exactly pinned i7 runtimes', () => {
    const pins = [...source.matchAll(/# API (\d+)\s+prepare_sdk "\$directory" ([\w.-]+)\s+\\\s+([a-f0-9]{128})/g)];
    deepEqual(pins.map(m => [Number(m[1]), m[2]]), [
        [24, '7.0.0_r1-robolectric-r1-i7'], [26, '8.0.0_r4-robolectric-r1-i7'],
        [34, '14-robolectric-10818077-i7'], [36, '16-robolectric-13921718-i7']
    ]);
    const src = fileURLToPath(new URL('../composeApp/src/', import.meta.url));
    const sdkLevels = new Set();
    const testDirs = readdirSync(src, { withFileTypes: true }).filter(x => x.isDirectory() && x.name.endsWith('Test'));
    let runners = 0;
    for (const dir of testDirs) {
        const root = join(src, dir.name);
        for (const relative of readdirSync(root, { recursive: true }).filter(p => p.endsWith('.kt'))) {
            const kotlin = readFileSync(join(root, relative), 'utf8');
            if (!kotlin.includes('RobolectricTestRunner::class')) continue;
            runners++;
            const configs = [...kotlin.matchAll(/\bsdk\s*=\s*\[([^\]]+)\]/g)];
            ok(configs.length, `Unpinned default SDK: ${relative}`);
            for (const [, levels] of configs) {
                for (const level of levels.split(',').map(s => s.trim()).filter(Boolean)) {
                    ok(/^\d+$/.test(level), `Unrecognized SDK declaration: ${relative}`);
                    sdkLevels.add(Number(level));
                }
            }
        }
    }
    ok(runners > 0);
    deepEqual([...sdkLevels].sort((a, b) => a - b), pins.map(m => Number(m[1])));
});

test('valid cached runtime is verified without transport', t => {
    const f = fixture(t);
    writeFileSync(f.target, fixtureBytes);
    const r = f.run('all-fail');
    equal(r.status, 0, r.stderr);
    deepEqual(f.attempts(), []);
    deepEqual(readdirSync(f.dir), ['android-all-instrumented-fixture.jar']);
});

test('corrupt cache is replaced only by verified bytes after transport failure', t => {
    const f = fixture(t);
    writeFileSync(f.target, 'corrupt cached file');
    const r = f.run('mirror');
    equal(r.status, 0, r.stderr);
    equal(readFileSync(f.target, 'utf8'), fixtureBytes);
    equal(f.attempts().length, 2);
    match(f.attempts()[0], /^https:\/\/repo.maven.apache.org\//);
    match(f.attempts()[1], /^https:\/\/repo1.maven.org\//);
    deepEqual(readdirSync(f.dir), ['android-all-instrumented-fixture.jar']);
});

test('incorrect downloaded hash fails closed immediately, without mirror fallback', t => {
    const f = fixture(t);
    const r = f.run('corrupt');
    notEqual(r.status, 0);
    match(r.stderr, /SHA-512 mismatch/);
    equal(f.attempts().length, 1);
    deepEqual(readdirSync(f.dir), []);
});

test('all transport failures leave no partial runtime or provisioning scratch', t => {
    const f = fixture(t);
    const r = f.run('all-fail');
    notEqual(r.status, 0);
    match(r.stderr, /Unable to fetch/);
    equal(f.attempts().length, 3);
    deepEqual(readdirSync(f.dir), []);
});

test('symlink in dependency cache is rejected without transport', t => {
    const f = fixture(t);
    const valid = join(f.dir, 'other-file');
    writeFileSync(valid, fixtureBytes);
    symlinkSync(valid, f.target);
    const r = f.run('corrupt');
    notEqual(r.status, 0);
    match(r.stderr, /Unexpected Robolectric cache entry/);
    deepEqual(f.attempts(), []);
    equal(readFileSync(valid, 'utf8'), fixtureBytes);
});

test('debug workflow provisions checked runtimes before running the full host suite offline', () => {
    const build = readFileSync(new URL('../composeApp/build.gradle.kts', import.meta.url), 'utf8');
    const workflow = readFileSync(new URL('../../.github/workflows/android-tv-release.yml', import.meta.url), 'utf8');
    match(build, /providers\.environmentVariable\("STARLIT_ROBOLECTRIC_SDK_DIR"\)\.orNull\?\.let/);
    match(build, /systemProperty\("robolectric\.dependency\.dir", it\)/);
    match(build, /systemProperty\("robolectric\.offline", "true"\)/);
    match(build, /systemProperty\("robolectric\.usePreinstrumentedJars", "true"\)/);
    const prep = workflow.indexOf('bash android-tv/scripts/prepare-robolectric-sdk.sh');
    const fullSuite = workflow.indexOf(':tvApp:assembleDebug :composeApp:testAndroidHostTest');
    ok(prep >= 0 && fullSuite > prep);
    match(workflow, /STARLIT_ROBOLECTRIC_SDK_DIR=%s/);
});
