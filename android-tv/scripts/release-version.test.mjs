import { test } from 'node:test';
import { deepEqual, throws } from 'node:assert/strict';
import { verifyVersion } from './release-version.mjs';

const version = (name, code) => `VERSION_NAME=${name}\nVERSION_CODE=${code}\n`;

test('independent source and preview tags preserve monotonic Android version', () => {
    deepEqual(verifyVersion(version('1.34.1', 13401), 'android-tv-v1.34.1'), {
        version: '1.34.1', code: 13401, sourceTag: 'android-tv-v1.34.1',
        previewTag: 'android-tv-preview-v1.34.1'
    });
});

test('rejects original and older Android codes', () => {
    for (const [name, code] of [['1.34.0',13400], ['1.33.99',13399], ['1.34.1',13400]]) {
        throws(() => verifyVersion(version(name, code)));
    }
});

test('rejects inconsistent or noncanonical versions and overflow', () => {
    for (const [name, code] of [['1.034.1',13401], ['1.34.100',13500],
        ['1.34.1-rc.1',13401], ['1.34.1','013401'], ['999999.0.0',9999990000]]) {
        throws(() => verifyVersion(version(name, code)));
    }
});

test('never accepts Samsung/LG or preview tags as native source tags', () => {
    for (const tag of ['v1.34.1','tv-preview-v1.34.1','android-tv-preview-v1.34.1','android-tv-v1.34.2']) {
        throws(() => verifyVersion(version('1.34.1',13401), tag));
    }
});

test('rejects duplicate or additional version properties', () => {
    throws(() => verifyVersion(version('1.34.1',13401) + 'VERSION_CODE=13401\n'));
    throws(() => verifyVersion(version('1.34.1',13401) + 'EXTRA=1\n'));
});

test('rejects reusing a preview version or downgrading an existing TV release', () => {
    for (const previous of ['android-tv-preview-v1.34.1', 'android-tv-preview-v1.35.0',
        'android-tv-preview-vinvalid']) {
        throws(() => verifyVersion(version('1.34.1',13401), 'android-tv-v1.34.1', [previous]));
    }
    deepEqual(verifyVersion(version('1.34.2',13402), 'android-tv-v1.34.2',
        ['android-tv-preview-v1.34.1']).code, 13402);
});
