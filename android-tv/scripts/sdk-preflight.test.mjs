import { test } from 'node:test';
import { equal, notEqual, match, ok } from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const preflight = fileURLToPath(new URL('./require-sdk.sh', import.meta.url));
const emulator = fileURLToPath(new URL('./run-tv-emulator.sh', import.meta.url));

function fixture(t) {
    // Explicit, isolated data fixtures. Never point a Gradle build at these fake packages.
    const root = mkdtempSync(join(tmpdir(), 'tv-sdk-policy-fixture-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const put = (relative, text = 'fixture\n', executable = false) => {
        const path = join(root, relative);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text);
        if (executable) chmodSync(path, 0o700);
        return path;
    };
    put('platforms/android-37.0/package.xml');
    put('platforms/android-37.0/android.jar');
    put('platforms/android-37.0/source.properties', 'AndroidVersion.ApiLevel=37.0\nPkg.Revision=2\n');
    put('build-tools/36.0.0/package.xml');
    for (const executable of ['aapt', 'apksigner', 'zipalign']) {
        put('build-tools/36.0.0/' + executable, '#!/bin/sh\nexit 0\n', true);
    }
    put('platform-tools/adb', '#!/bin/sh\nexit 0\n', true);
    put('licenses/android-sdk-license');
    put('bin/java', '#!/bin/sh\nexit 0\n', true);
    put('bin/javac', '#!/bin/sh\necho javac 21.0.13\n', true);
    const env = { ...process.env, ANDROID_HOME: root, RUNNER_TEMP: root, PATH: join(root,'bin') + ':' + process.env.PATH };
    return { root, put, env, run: (script) => spawnSync('bash', [script], { env, encoding: 'utf8' }) };
}

test('preflight recognizes all required exact package and license records', (t) => {
    const f = fixture(t);
    const r = f.run(preflight);
    equal(r.status, 0, r.stderr);
    match(r.stdout, /Preinstalled API 37\.0 rev 2/);
});

test('preflight refuses missing license record without attempting acceptance', (t) => {
    const f = fixture(t);
    rmSync(join(f.root, 'licenses/android-sdk-license'));
    notEqual(f.run(preflight).status, 0);
});

test('preflight refuses an unpinned platform revision or compiler', (t) => {
    const f = fixture(t);
    f.put('platforms/android-37.0/source.properties', 'AndroidVersion.ApiLevel=37.0\nPkg.Revision=1\n');
    notEqual(f.run(preflight).status, 0);
    f.put('platforms/android-37.0/source.properties', 'AndroidVersion.ApiLevel=37.0\nPkg.Revision=2\n');
    f.put('bin/javac', '#!/bin/sh\necho javac 17.0.1\n', true);
    notEqual(f.run(preflight).status, 0);
});

test('missing emulator image fails even when SDK manager exits zero after EOF', (t) => {
    const f = fixture(t);
    f.put('cmdline-tools/latest/bin/sdkmanager',
        '#!/bin/sh\n[ -z "$(cat)" ] || exit 99\nprintf "SDK fixture: EOF\n"\n', true);
    f.put('emulator/emulator', '#!/bin/sh\necho UNEXPECTED_EMULATOR_START\nexit 99\n', true);
    const r = f.run(emulator);
    notEqual(r.status, 0);
    match(r.stdout, /SDK fixture: EOF/);
    ok(!r.stdout.includes('UNEXPECTED_EMULATOR_START'));
});
