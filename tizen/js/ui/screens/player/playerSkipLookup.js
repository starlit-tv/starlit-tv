import { fetchMatroskaChapters, isMatroskaSource } from "../../../data/repository/matroskaChapters.js";
import { fetchMp4Chapters, isMp4Source } from "../../../data/repository/mp4Chapters.js";
import { chapterSkipIntervals } from "../../../core/player/chapterSkipIntervals.js";
import { selectPlaybackSkipIntervals } from "../../../core/player/playbackSkipCandidates.js";
import { segmentCategory } from "../../../core/player/skipIntervalRules.js";
import { localAudioSkipCandidates, refreshLocalAudioSkip, stopLocalAudioSkip } from "./playerLocalAudioSkip.js";

const MAX_LOOKUP_ATTEMPTS = 3;
const PROVIDER_RETRY_MS = 10000;
const CHAPTER_RETRY_MS = 5000;

function playbackDuration(player) {
  const duration = Number(player.getPlaybackDurationSeconds?.());
  return player.hasPresentedPlaybackFrame && Number.isFinite(duration) && duration > 0 ? duration : 0;
}

export function resetPlayerSkipLookup(player) {
  stopLocalAudioSkip(player);
  player.lastLocalAudioSkipCandidate = null;
  player.skipIntervalsRequestToken = Number(player.skipIntervalsRequestToken || 0) + 1;
  player.skipLookupDuration = null;
  player.skipSelectionDuration = 0;
  player.skipLookupReady = false;
  player.skipLookupInFlight = false;
  player.skipLookupRetryable = false;
  player.skipLookupAttempts = 0;
  player.skipLookupRetryAt = 0;
  player.chapterSkipIntervalsLoaded = false;
  player.chapterSkipIntervalsRetryAt = 0;
  player.chapterSkipLookupAttempts = 0;
  player.chaptersRequestToken = Number(player.chaptersRequestToken || 0) + 1;
  player.chaptersFetchInFlight = false;
  player.skipIntroApiIntervals = [];
  player.skipIntroChapterIntervals = [];
  player.skipAutoAttemptKey = "";
}

export function createPlayerSkipLookupMethods({ PlayerSettingsStore, skipIntroRepository, isSeriesItemType, PlayerController,
  readMatroska = fetchMatroskaChapters, readMp4 = fetchMp4Chapters }) {
  const enabled = () => PlayerSettingsStore.get().skipIntroEnabled;

  return {
    applyPlaybackSkipCandidates() {
      const duration = playbackDuration(this);
      this.skipSelectionDuration = duration;
      const isSeries = isSeriesItemType(this.buildPlaybackIdentityContext().itemType);
      this.skipIntroChapterIntervals = chapterSkipIntervals(this.playerChapters, duration * 1000, !isSeries);
      const local = this.skipLookupReady && this.chapterSkipIntervalsLoaded
        ? localAudioSkipCandidates(this, PlayerController, isSeriesItemType) : [];
      const selected = enabled() ? selectPlaybackSkipIntervals(
        this.skipIntroApiIntervals, this.skipIntroChapterIntervals, duration, local) : [];
      // Other pending sources may still identify a scene inside remote credits.
      this.skipIntervals = this.skipLookupReady && this.chapterSkipIntervalsLoaded ? selected :
        selected.filter((interval) => !["ending", "movie-credits"].includes(segmentCategory(interval.type)));
      this.updateActiveSkipInterval(this.getPlaybackCurrentSeconds());
    },

    async fetchPlayerChapters() {
      if (this.chapterSkipIntervalsLoaded) return { chapters: [], ready: true, stale: true };
      const url = String(this.activePlaybackUrl || "").trim();
      if (!url || !playbackDuration(this) || this.chaptersFetchInFlight) {
        return { chapters: [], ready: false, stale: true };
      }
      const stream = this.getCurrentStreamCandidate();
      const matroska = isMatroskaSource(url, stream);
      if (!matroska && !isMp4Source(url, stream)) return { chapters: [], ready: true };
      const token = Number(this.chaptersRequestToken || 0) + 1;
      const mount = this.playerMountToken;
      this.chaptersRequestToken = token;
      this.chaptersFetchInFlight = true;
      this.chapterSkipLookupAttempts += 1;
      this.chapterSkipIntervalsRetryAt = Date.now() + CHAPTER_RETRY_MS;
      const status = { retryable: false };
      let chapters = [];
      try {
        const headers = this.getCurrentStreamRequestHeaders(stream);
        chapters = await (matroska ? readMatroska : readMp4)(url, headers, status);
      } catch (_) {
        status.retryable = true;
      } finally {
        if (this.chaptersRequestToken === token) this.chaptersFetchInFlight = false;
      }
      if (this.chaptersRequestToken !== token || this.playerMountToken !== mount ||
          String(this.activePlaybackUrl || "").trim() !== url) {
        return { chapters: [], ready: false, stale: true };
      }
      const ready = !status.retryable || this.chapterSkipLookupAttempts >= MAX_LOOKUP_ATTEMPTS;
      return { chapters: status.retryable ? [] : chapters, ready };
    },

    async refreshChapterSkipIntervals() {
      if (!enabled() || this.chapterSkipIntervalsLoaded || this.chaptersFetchInFlight) return;
      const { chapters, ready, stale } = await this.fetchPlayerChapters();
      if (stale || !enabled()) return;
      this.chapterSkipIntervalsLoaded = ready;
      if (ready) this.applyPlayerChapters?.(chapters);
      this.applyPlaybackSkipCandidates();
    },

    async fetchSkipIntervals() {
      const token = Number(this.skipIntervalsRequestToken || 0) + 1;
      const mount = this.playerMountToken;
      this.skipIntervalsRequestToken = token;
      if (!enabled()) {
        resetPlayerSkipLookup(this);
        this.skipIntervals = [];
        this.activeSkipInterval = null;
        this.skipIntervalDismissed = false;
        this.skipIntroAutoHidden = false;
        this.skipIntroCountdownProgress = 0;
        this.skipIntroSuppressedKey = "";
        this.skipIntroSuppressedUntil = 0;
        this.stopSkipIntroCountdownAnimation();
        this.renderSkipIntroButton();
        return;
      }
      const duration = playbackDuration(this);
      if (this.skipLookupDuration == null || Math.abs(this.skipLookupDuration - duration) >= 1) {
        this.skipLookupAttempts = 0;
      }
      this.skipLookupDuration = duration;
      this.skipLookupAttempts += 1;
      this.skipLookupReady = false;
      this.skipLookupInFlight = true;
      this.skipLookupRetryable = false;
      const identity = this.buildPlaybackIdentityContext();
      const current = () => this.skipIntervalsRequestToken === token && this.playerMountToken === mount && enabled();
      const onUpdate = (candidates, { complete, retryable }) => {
        if (!current()) return;
        this.skipIntroApiIntervals = candidates;
        this.skipLookupRetryable = retryable;
        this.skipLookupReady = complete && duration > 0 &&
          (!retryable || this.skipLookupAttempts >= MAX_LOOKUP_ATTEMPTS);
        this.applyPlaybackSkipCandidates();
      };
      const options = {
        contentId: this.params?.itemId || this.params?.contentId || "",
        videoId: this.params?.videoId || "",
        tmdbId: identity.tmdbId,
        imdbId: identity.imdbId,
        durationSeconds: duration,
        deferAniSkip: duration <= 0,
        onUpdate
      };
      try {
        if (isSeriesItemType(identity.itemType)) {
          await skipIntroRepository.getSkipIntervals(identity.imdbId, identity.season, identity.episode, options);
        } else {
          await skipIntroRepository.getMovieSkipIntervals(options);
        }
      } catch (_) {
        if (current()) {
          this.skipLookupRetryable = true;
          this.skipLookupReady = duration > 0 && this.skipLookupAttempts >= MAX_LOOKUP_ATTEMPTS;
          this.applyPlaybackSkipCandidates();
        }
      } finally {
        if (current()) {
          this.skipLookupInFlight = false;
          this.skipLookupRetryAt = Date.now() + PROVIDER_RETRY_MS;
        }
      }
    },

    refreshSkipIntervalsForPlayback() {
      refreshLocalAudioSkip(this, PlayerController, enabled(), isSeriesItemType);
      const candidate = localAudioSkipCandidates(this, PlayerController, isSeriesItemType)[0];
      const selectedLocal = this.skipIntervals?.find((interval) => interval.manualOnly);
      if (candidate !== this.lastLocalAudioSkipCandidate ||
          (selectedLocal && !candidate)) {
        this.lastLocalAudioSkipCandidate = candidate;
        this.applyPlaybackSkipCandidates();
      }
      if (!enabled()) return;
      const duration = playbackDuration(this);
      const durationChanged = this.skipLookupDuration == null ||
        Math.abs(duration - this.skipLookupDuration) >= 1;
      if (durationChanged) this.skipLookupReady = false;
      if (Math.abs(duration - Number(this.skipSelectionDuration || 0)) >= 0.25) {
        this.applyPlaybackSkipCandidates();
      }
      if (!duration) return;
      const shouldRetry = !this.skipLookupInFlight && this.skipLookupRetryable &&
        this.skipLookupAttempts < MAX_LOOKUP_ATTEMPTS && Date.now() >= this.skipLookupRetryAt;
      if (durationChanged || shouldRetry) void this.fetchSkipIntervals();
      if (!this.chapterSkipIntervalsLoaded && !this.chaptersFetchInFlight &&
          Date.now() >= this.chapterSkipIntervalsRetryAt) void this.refreshChapterSkipIntervals();
    },

    isLocalAudioSkipCandidateCurrent(interval) {
      if (!interval?.manualOnly) return true;
      return enabled() && localAudioSkipCandidates(this, PlayerController, isSeriesItemType).some((candidate) =>
        interval.type === candidate.type && interval.startTime === candidate.startTime && interval.endTime === candidate.endTime);
    }
  };
}
