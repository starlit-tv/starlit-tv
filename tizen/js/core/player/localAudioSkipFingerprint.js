// Compact spectral envelopes from the existing decoded audio. No PCM, URLs or
// media data are retained. The envelopes are deliberately not Chromaprint IDs.
const BAND_COUNT = 16;
const MATCH_SECONDS = 12;
const REFERENCE_SECONDS = 16;
const MAX_REFERENCES = 12;
const MAX_SEGMENT_SECONDS = 180;
const MIN_SEGMENT_SECONDS = 25;
const TAIL_MARGIN_SECONDS = 8;
const WINDOW_SECONDS = 240;
const MAX_DURATION_DISAGREEMENT_SECONDS = 3;

export function audioSkipZone(position, duration) {
  if (!Number.isFinite(position) || !Number.isFinite(duration) || duration < 120 ||
      position < 0 || position >= duration) return null;
  const window = Math.min(WINDOW_SECONDS, duration / 3);
  if (position < window) return "intro";
  if (position >= duration - window) return "outro";
  return null;
}

function normalize(values) {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const centered = values.map((value) => value - mean);
  const norm = Math.sqrt(centered.reduce((sum, value) => sum + value * value, 0));
  return norm > 12 ? centered.map((value) => value / norm) : null;
}

export function spectralEnvelope(bytes, sampleRate) {
  if (!bytes?.length || !Number.isFinite(sampleRate) || sampleRate < 8000) return null;
  const hzPerBin = sampleRate / (bytes.length * 2);
  const bands = [];
  let peak = 0;
  // Logarithmic band boundaries; peak pooling avoids small FFT-bin shifts.
  for (let band = 0; band < BAND_COUNT; band++) {
    const startHz = 80 * Math.pow(64, band / BAND_COUNT);
    const endHz = 80 * Math.pow(64, (band + 1) / BAND_COUNT);
    const start = Math.max(1, Math.floor(startHz / hzPerBin));
    const end = Math.min(bytes.length, Math.max(start + 1, Math.ceil(endHz / hzPerBin)));
    let value = 0;
    for (let index = start; index < end; index++) value = Math.max(value, bytes[index]);
    peak = Math.max(peak, value);
    bands.push(value);
  }
  // Restricted cross-origin media and silence commonly produce zero data.
  return peak >= 40 ? normalize(bands) : null;
}

export function combineAudioEnvelopes(frames) {
  if (frames.length < 2) return null;
  const average = Array(BAND_COUNT).fill(0);
  for (const frame of frames) {
    for (let index = 0; index < BAND_COUNT; index++) average[index] += frame[index];
  }
  const norm = Math.sqrt(average.reduce((sum, value) => sum + value * value, 0));
  return norm >= frames.length * 0.6 ? average.map((value) => value / norm) : null;
}

function similarity(left, right) {
  return left.reduce((sum, value, index) => sum + value * right[index], 0);
}

function hasVariation(frames) {
  let changes = 0;
  for (let i = 1; i < frames.length; i++) {
    if (similarity(frames[i - 1], frames[i]) < 0.88) changes++;
  }
  return changes >= 4;
}

export function contiguousEnvelopes(history, first, count) {
  const frames = [];
  for (let second = first; second < first + count; second++) {
    const frame = history.get(second);
    if (!frame) return null;
    frames.push(frame);
  }
  return hasVariation(frames) ? frames : null;
}

export function makeAudioSkipReference(history, binding, marker, zone) {
  const start = Number(marker.startTime);
  const end = Number(marker.endTime);
  const first = Math.ceil(start) + 2;
  if (marker.manualOnly || !Number.isFinite(start) || !Number.isFinite(end) ||
      end - start < MIN_SEGMENT_SECONDS || end - start > MAX_SEGMENT_SECONDS ||
      audioSkipZone(start, binding.duration) !== zone ||
      audioSkipZone(end - 1, binding.duration) !== zone) return null;
  const frames = contiguousEnvelopes(history, first, REFERENCE_SECONDS);
  return frames ? { series: binding.series, track: binding.track, episode: binding.episode,
    zone, start, end, first, frames } : null;
}

function matchingOffset(current, reference) {
  const scores = current.map((frame, index) => similarity(frame, reference[index]));
  return scores.filter((score) => score >= 0.85).length >= MATCH_SECONDS - 1 &&
    scores.reduce((sum, score) => sum + score, 0) / MATCH_SECONDS >= 0.93;
}

export function matchAudioSkipReference(history, latest, binding, zone, references) {
  const first = latest - MATCH_SECONDS + 1;
  const current = contiguousEnvelopes(history, first, MATCH_SECONDS);
  if (!current) return null;
  const matches = [];
  for (const ref of references) {
    if (ref.series !== binding.series || ref.track !== binding.track || ref.zone !== zone ||
        ref.episode === binding.episode || Math.abs(ref.episode - binding.episode) > 2) continue;
    const offsets = [];
    for (let offset = 0; offset <= REFERENCE_SECONDS - MATCH_SECONDS; offset++) {
      if (!matchingOffset(current, ref.frames.slice(offset, offset + MATCH_SECONDS))) continue;
      offsets.push(offset);
    }
    // Repeated motifs with ambiguous alignment cannot locate a boundary.
    if (offsets.length > 1) return null;
    for (const offset of offsets) {
      const shift = first - ref.first - offset;
      const start = Math.max(0, ref.start + shift);
      // The reference proves a repeated prefix, not this edition's exact end.
      const end = Math.min(binding.duration - TAIL_MARGIN_SECONDS, ref.end + shift - TAIL_MARGIN_SECONDS);
      if (end < latest + 5 || audioSkipZone(start, binding.duration) !== zone ||
          audioSkipZone(end, binding.duration) !== zone) continue;
      matches.push({ startTime: start, endTime: end, episode: ref.episode, duration: ref.end - ref.start });
    }
  }
  // Two independently marked neighboring episodes must agree. A prefix does
  // not establish the length of an edited theme in the current episode.
  if (new Set(matches.map((match) => match.episode)).size < 2) return null;
  const start = Math.max(...matches.map((match) => match.startTime));
  const end = Math.min(...matches.map((match) => match.endTime));
  const lengths = matches.map((match) => match.duration);
  if (start - Math.min(...matches.map((match) => match.startTime)) > 2 ||
      Math.max(...matches.map((match) => match.endTime)) - end > MAX_DURATION_DISAGREEMENT_SECONDS ||
      Math.max(...lengths) - Math.min(...lengths) > MAX_DURATION_DISAGREEMENT_SECONDS || end <= latest + 4) return null;
  return { startTime: start, endTime: end, type: zone, provider: "local-audio", manualOnly: true };
}

// Volatile, strictly bounded cache. Account/profile changes erase all entries
// and synchronously dispose the active tap.
let references = [];
let activeStop = null;
export function clearLocalAudioSkipCache() {
  references = [];
  if (activeStop) activeStop();
  activeStop = null;
}
export function registerLocalAudioSkipStop(stop) {
  if (activeStop && activeStop !== stop) activeStop();
  activeStop = stop;
}
export function unregisterLocalAudioSkipStop(stop) {
  if (activeStop === stop) activeStop = null;
}
export function rememberAudioSkipReference(reference) {
  if (!reference) return;
  references = references.filter((old) => old.series !== reference.series ||
    old.track !== reference.track || old.episode !== reference.episode || old.zone !== reference.zone);
  references.push(reference);
  if (references.length > MAX_REFERENCES) references.shift();
}
export function localAudioSkipReferences() {
  return references;
}
