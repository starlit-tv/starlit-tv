import { createHash } from "node:crypto";

const PINNED_BLOBS = {
  "audioTranscode.js": "5a47534d58893007e0c3092657778960fea00e72",
  "audioTranscodeMatroska.js": "b5a9189acf9ca26fdabffb976e5551d845365cd2"
};

function replaceOnce(source, before, after) {
  if (source.split(before).length !== 2) throw Error("Unexpected pinned webOS DTS clock source");
  return source.replace(before, after);
}

function adaptMatroska(source) {
  let out = replaceOnce(source, "  let first = null,", "  let sourceSamples = 0;\n  let first = null,");
  out = replaceOnce(out,
    "        duration = p.frames.reduce((n, f) => n + samples(f) / 48, 0);",
    "        sampleCount = p.frames.reduce((n, f) => n + samples(f), 0),\n        duration = sampleCount / 48;\n      sourceSamples += sampleCount;");
  out = replaceOnce(out, "        previousSlot.end = pts + duration;",
    "        previousSlot.end = pts + duration;\n        previousSlot.sampleCount += sampleCount;");
  out = replaceOnce(out, "previousSlot = { e, clock, pts, end: pts + duration, cluster: c.start };",
    "previousSlot = { e, clock, pts, end: pts + duration, cluster: c.start, sampleCount };");
  return replaceOnce(out, "return { start, b, slots, input, inputPts, first, last, trackNumber: track, format };",
    "return { start, b, slots, input, inputPts, first, last, sourceSamples, trackNumber: track, format };");
}

function adaptTranscode(source) {
  let out = replaceOnce(source, 'createUnits = require("./audioTranscodeUnits").createUnits;',
    'createUnits = require("./audioTranscodeUnits").createUnits,\n  reconcileDtsClock = require("./audioTranscodeClock").reconcileDtsClock;');
  out = replaceOnce(out, "    expectedPts: null,",
    "    expectedPts: null,\n    dtsAnchor: null,\n    dtsSamples: 0,\n    clockCorrections: 0,");
  // Preserve the pinned 8-second conversion lead and 24 MiB buffer budget.
  // Allow the encoder to request extra input only while output is demanded.
  out = replaceOnce(out, "if (s.nextInput > s.index + 2) {",
    "if (s.nextInput > s.index + 2 && !(s.wanted > s.frames.length)) {");
  out = replaceOnce(out,
    "    const ctx = await context(s, s.nextInput++);\n    if (!ctx) return Buffer.alloc(0);\n    if (s.expectedPts !== null && Math.abs(ctx.first - s.expectedPts) > 25)\n      throw Error(\"audio-discontinuity\");",
    "    const inputIndex = s.nextInput++;\n    const ctx = await context(s, inputIndex);\n    if (s.cancelled) throw Error(\"cancelled\");\n    if (!ctx) return Buffer.alloc(0);\n    if (source.format === \"dts\") {\n      await reconcileDtsClock(s, inputIndex, ctx, (i) => context(s, i));\n      wake();\n    } else if (s.expectedPts !== null && Math.abs(ctx.first - s.expectedPts) > 25)\n      throw Error(\"audio-discontinuity\");");
  return replaceOnce(out, "    if (s.error) throw Error(s.error);\n    if (s.anchor !== null) {",
    "    if (s.error) throw Error(s.error);\n    if (source.format === \"dts\" && !ctx.clockReady) {\n      await wait();\n      continue;\n    }\n    if (s.anchor !== null) {");
}

export function adaptWebOsAudioClock(source, filename) {
  const normalized = source.replace(/\r\n/g, "\n");
  const content = Buffer.from(normalized, "utf8");
  const blob = createHash("sha1").update("blob " + content.length + "\0").update(content).digest("hex");
  if (blob !== PINNED_BLOBS[filename]) throw Error("Unreviewed webOS audio service source: " + filename);
  return filename === "audioTranscode.js" ? adaptTranscode(normalized) : adaptMatroska(normalized);
}
