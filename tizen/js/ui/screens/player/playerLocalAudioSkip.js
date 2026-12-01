import { canCapturePlaybackAudio, openPlaybackAudioTap, PlaybackAudioWindow } from "../../../core/player/localAudioCapture.js";
import {
  audioSkipZone, clearLocalAudioSkipCache, localAudioSkipReferences, makeAudioSkipReference,
  matchAudioSkipReference, registerLocalAudioSkipStop, rememberAudioSkipReference, unregisterLocalAudioSkipStop
} from "../../../core/player/localAudioSkipFingerprint.js";
import { segmentCategory } from "../../../core/player/skipIntervalRules.js";

function privatePlayback(screen) {
  return Boolean(screen.params?.privatePlayback || screen.params?.incognito || screen.params?.isPrivatePlayback);
}

function selectedTrack(controller, screen) {
  const video = controller.video;
  const tracks = video.audioTracks;
  const selected = tracks ? Array.from(tracks).filter((track) => track.enabled) : [];
  if (selected.length > 1 || (tracks?.length > 1 && selected.length !== 1)) return null;
  const adaptive = controller.playbackEngine === "hls.js" ? controller.getSelectedHlsAudioTrackIndex?.()
    : controller.playbackEngine === "dash.js" ? controller.getSelectedDashAudioTrackIndex?.() : -1;
  return {
    group: JSON.stringify([controller.playbackEngine, adaptive ?? -1, screen.selectedAudioTrackIndex ?? -1,
      screen.selectedEmbeddedAudioTrackIndex ?? -1, selected[0]?.language || ""]),
    instance: selected[0] || null
  };
}

function playbackBinding(screen, controller, isSeriesItemType) {
  if (!screen.playerRouteActive || !screen.hasPresentedPlaybackFrame || !screen.startupTrackPreferenceReady ||
      privatePlayback(screen) || screen.isLivePlayback?.() ||
      screen.startupAudioGateActive || screen.pendingWebOsAudioSelection ||
      !canCapturePlaybackAudio(controller)) return null;
  const identity = screen.buildPlaybackIdentityContext();
  // Refuse conflicting route metadata; provider lookup may resolve a canonical
  // episode ID differently, but a local reference must never cross episodes.
  const canonical = /^(tt\d+):(\d+):(\d+)$/i.exec(String(screen.params?.videoId || ""));
  if (canonical && (canonical[1].toLowerCase() !== identity.imdbId ||
      Number(canonical[2]) !== identity.season || Number(canonical[3]) !== identity.episode)) return null;
  const seriesId = identity.imdbId ? "imdb:" + identity.imdbId
    : identity.tmdbId ? "tmdb:" + identity.tmdbId : identity.traktId ? "trakt:" + identity.traktId : null;
  const duration = Number(screen.getPlaybackDurationSeconds());
  const track = selectedTrack(controller, screen);
  if (!isSeriesItemType(identity.itemType) || !seriesId || !Number.isInteger(identity.season) || identity.season < 1 ||
      !Number.isInteger(identity.episode) || identity.episode < 1 || !track ||
      !Number.isFinite(duration) || !controller.video.currentSrc) return null;
  return {
    series: seriesId + ":" + identity.season, episode: identity.episode, track: track.group, trackInstance: track.instance, duration,
    mount: screen.playerMountToken, play: controller.playRequestToken, video: controller.video,
    // Kept only in this active playback binding, never in the reference cache.
    source: controller.video.currentSrc
  };
}

function sameBinding(left, right) {
  return left && right && left.mount === right.mount && left.play === right.play && left.video === right.video &&
    left.source === right.source && left.series === right.series && left.episode === right.episode &&
    left.track === right.track && left.trackInstance === right.trackInstance && Math.abs(left.duration - right.duration) < 1;
}

function canObserve(screen, video) {
  return !screen.paused && !screen.seekLoading && !screen.bufferingActive && !video.paused &&
    !video.seeking && !video.ended && video.readyState >= 2 && Math.abs(video.playbackRate - 1) < 0.01;
}

function trustedReference(marker, binding, zone) {
  const category = zone === "intro" ? "opening" : "ending";
  return !marker.manualOnly && segmentCategory(marker.type) === category &&
    (marker.provider === "chapters" || Math.abs(Number(marker.episodeLength) - binding.duration) <= 3);
}

class LocalAudioSkipSession {
  constructor(binding) {
    this.binding = binding;
    this.zone = null;
    this.window = null;
    this.blocked = new Set();
    this.attempts = new Map();
    this.candidate = null;
    this.learned = new Set();
    this.disposed = false;
    this.stop = () => this.dispose();
    registerLocalAudioSkipStop(this.stop);
  }
  resetWindow() {
    this.window?.close();
    this.window = null;
    this.candidate = null;
  }
  dispose() {
    this.disposed = true;
    this.resetWindow();
    this.binding = null;
    unregisterLocalAudioSkipStop(this.stop);
  }
  update(screen, position) {
    const zone = audioSkipZone(position, this.binding.duration);
    if (zone !== this.zone || !canObserve(screen, this.binding.video)) this.resetWindow();
    this.zone = zone;
    if (!zone || this.blocked.has(zone) || !canObserve(screen, this.binding.video)) return;
    if (!this.window) {
      const attempts = this.attempts.get(zone) || 0;
      if (attempts >= 3) return;
      this.attempts.set(zone, attempts + 1);
      const tap = openPlaybackAudioTap(this.binding.video);
      if (!tap) {
        this.blocked.add(zone);
        return;
      }
      this.window = new PlaybackAudioWindow(tap, position);
    }
    const { invalid, completed } = this.window.observe(position);
    if (invalid) {
      // Unsupported capture is probed once per window. A source/track change
      // creates a new binding. No repeated decoding or network requests.
      this.blocked.add(zone);
      this.resetWindow();
      return;
    }
    if (completed == null || !screen.skipLookupReady || !screen.chapterSkipIntervalsLoaded) return;
    const marker = screen.skipIntervals.find((item) => trustedReference(item, this.binding, zone));
    if (marker && !this.learned.has(zone)) {
      const reference = makeAudioSkipReference(this.window.history, this.binding, marker, zone);
      if (reference) {
        rememberAudioSkipReference(reference);
        this.learned.add(zone);
      }
    }
    const category = zone === "intro" ? "opening" : "ending";
    if (!this.candidate && !screen.skipIntervals.some((item) => !item.manualOnly && segmentCategory(item.type) === category)) {
      this.candidate = matchAudioSkipReference(this.window.history, completed, this.binding, zone, localAudioSkipReferences());
    }
  }
}

export function stopLocalAudioSkip(screen) {
  screen.localAudioSkipSession?.dispose();
  screen.localAudioSkipSession = null;
}

export function localAudioSkipCandidates(screen, controller, isSeriesItemType) {
  const session = screen.localAudioSkipSession;
  if (!screen.skipLookupReady || !screen.chapterSkipIntervalsLoaded ||
      !session?.candidate || session.disposed || !session.window?.tap.current() || !session.window.tap.audible() ||
      !canObserve(screen, session.binding.video) ||
      !sameBinding(session.binding, playbackBinding(screen, controller, isSeriesItemType))) return [];
  return [session.candidate];
}

export function refreshLocalAudioSkip(screen, controller, enabled, isSeriesItemType) {
  if (!enabled || privatePlayback(screen)) {
    clearLocalAudioSkipCache();
    stopLocalAudioSkip(screen);
    return;
  }
  if (!canCapturePlaybackAudio(controller) ||
      !audioSkipZone(Number(screen.getPlaybackCurrentSeconds()), Number(screen.getPlaybackDurationSeconds()))) {
    stopLocalAudioSkip(screen);
    return;
  }
  const binding = playbackBinding(screen, controller, isSeriesItemType);
  if (!binding) {
    stopLocalAudioSkip(screen);
    return;
  }
  let session = screen.localAudioSkipSession;
  if (!session || session.disposed || !sameBinding(session.binding, binding)) {
    stopLocalAudioSkip(screen);
    session = screen.localAudioSkipSession = new LocalAudioSkipSession(binding);
  }
  session.update(screen, Number(screen.getPlaybackCurrentSeconds()));
}
