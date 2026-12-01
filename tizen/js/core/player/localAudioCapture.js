import { combineAudioEnvelopes, spectralEnvelope } from "./localAudioSkipFingerprint.js";

const HTML_ENGINES = new Set(["native-file", "native-hls", "native-dash", "hls.js", "dash.js"]);
const MAX_PROBE_SECONDS = 5;

export function canCapturePlaybackAudio(controller) {
  const video = controller?.video;
  return Boolean(video && HTML_ENGINES.has(controller.playbackEngine) &&
    !controller.isUsingAvPlay?.() && !video.mediaKeys &&
    typeof (video.captureStream || video.mozCaptureStream) === "function");
}

function ignoreFailure(action) {
  try {
    const result = action();
    result?.catch?.(() => {});
  } catch (_) {
    // Audio observation is optional; the playback graph is never modified.
  }
}

export function openPlaybackAudioTap(video, AudioContextCtor = globalThis.AudioContext || globalThis.webkitAudioContext) {
  if (typeof AudioContextCtor !== "function") return null;
  let stream, context, source, analyser;
  const close = () => {
    ignoreFailure(() => source?.disconnect());
    ignoreFailure(() => analyser?.disconnect());
    ignoreFailure(() => stream?.getTracks().forEach((track) => track.stop()));
    ignoreFailure(() => context?.close());
  };
  try {
    const capture = video.captureStream || video.mozCaptureStream;
    stream = capture.call(video);
    const tracks = stream.getAudioTracks();
    if (tracks.length !== 1 || tracks[0].readyState !== "live") {
      close();
      return null;
    }
    // Capture tracks are independent of the media element. Discard captured
    // video immediately, and never connect captured audio to an output.
    stream.getVideoTracks().forEach((track) => track.stop());
    const track = tracks[0];
    context = new AudioContextCtor();
    source = context.createMediaStreamSource(stream);
    analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.7;
    source.connect(analyser);
    if (context.state === "suspended") ignoreFailure(() => context.resume());
    const bytes = new Uint8Array(analyser.frequencyBinCount);
    let closed = false;
    return {
      current() {
        return !closed && track.readyState === "live" &&
          stream.getAudioTracks().length === 1 && stream.getAudioTracks()[0] === track;
      },
      audible() {
        return !closed && !track.muted && context.state === "running";
      },
      read() {
        if (closed || track.muted || context.state !== "running") return null;
        try {
          analyser.getByteFrequencyData(bytes);
          return spectralEnvelope(bytes, context.sampleRate);
        } catch (_) {
          return null;
        }
      },
      close() {
        if (closed) return;
        closed = true;
        close();
      }
    };
  } catch (_) {
    close();
    return null;
  }
}

// One averaged envelope per media second. Discontinuous, sparse or muted
// samples cannot form a match. Only a fixed-size early/late window is kept.
export class PlaybackAudioWindow {
  constructor(tap, position) {
    this.tap = tap;
    this.started = position;
    this.lastPosition = position;
    this.second = Math.floor(position);
    this.frames = [];
    this.history = new Map();
    this.lastAudioPosition = position;
    this.lastProgressAt = Date.now();
  }
  observe(position) {
    if (!this.tap.current() || Date.now() - this.lastProgressAt > MAX_PROBE_SECONDS * 1000 || position < this.lastPosition ||
        position - this.lastPosition > 1.5 || position - this.started > 240) return { invalid: true };
    const second = Math.floor(position);
    let completed = null;
    if (second !== this.second) {
      const envelope = combineAudioEnvelopes(this.frames);
      if (envelope && second === this.second + 1) {
        this.history.set(this.second, envelope);
        completed = this.second;
      }
      this.frames = [];
      this.second = second;
    }
    if (position > this.lastPosition) {
      this.lastProgressAt = Date.now();
      const frame = this.tap.read();
      if (frame) {
        this.lastAudioPosition = position;
        if (this.frames.length < 8) this.frames.push(frame);
      }
    }
    this.lastPosition = position;
    if (position - this.lastAudioPosition > MAX_PROBE_SECONDS) return { invalid: true };
    return { completed };
  }
  close() {
    this.tap.close();
    this.history.clear();
    this.frames = [];
  }
}
