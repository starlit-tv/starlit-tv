import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const path = fileURLToPath(new URL('../version.properties', import.meta.url));

export function verifyVersion(text, tag = undefined, previousPreviewTags = []) {
    const properties = new Map();
    for (const raw of text.trim().split(/\r?\n/)) {
        const [key, value, ...extras] = raw.split('=');
        if (!key || !value || extras.length || properties.has(key)) {
            throw new Error('Invalid or duplicate version property.');
        }
        properties.set(key, value);
    }
    const version = properties.get('VERSION_NAME');
    const code = properties.get('VERSION_CODE');
    const match = /^(0|[1-9]\d*)\.(0|[1-9]\d?)\.(0|[1-9]\d?)$/.exec(version ?? '');
    if (properties.size !== 2 || !match || !/^[1-9]\d*$/.test(code ?? '')) {
        throw new Error('Expected canonical Android TV SemVer and numeric version code.');
    }
    const [, major, minor, patch] = match.map(Number);
    const expectedCode = major * 10000 + minor * 100 + patch;
    if (!Number.isSafeInteger(expectedCode) || expectedCode > 2100000000 ||
        Number(code) !== expectedCode || expectedCode <= 13400) {
        throw new Error('Android TV code must match SemVer and exceed the legacy code 13400.');
    }
    const expectedTag = `android-tv-v${version}`;
    if (tag !== undefined && tag !== expectedTag) {
        throw new Error('Android TV source tag does not match version.properties.');
    }
    for (const previous of previousPreviewTags) {
        const parts = /^android-tv-preview-v(0|[1-9]\d*)\.(0|[1-9]\d?)\.(0|[1-9]\d?)$/.exec(previous);
        if (!parts) throw new Error('Unrecognized Android TV preview tag.');
        const [, previousMajor, previousMinor, previousPatch] = parts.map(Number);
        const previousCode = previousMajor * 10000 + previousMinor * 100 + previousPatch;
        if (!Number.isSafeInteger(previousCode) || Number(code) <= previousCode) {
            throw new Error('Android TV code must increase beyond all prior preview tags.');
        }
    }
    return { version, code: Number(code), sourceTag: expectedTag, previewTag: `android-tv-preview-v${version}` };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    const tag = process.argv[2];
    const previous = tag ? execFileSync('git', ['tag', '--list', 'android-tv-preview-v*'], {
        encoding: 'utf8'
    }).trim().split(/\r?\n/).filter(Boolean) : [];
    const result = verifyVersion(readFileSync(path, 'utf8'), tag, previous);
    for (const [key, value] of Object.entries(result)) console.log(`${key}=${value}`);
}
