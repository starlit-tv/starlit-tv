// Native position and subtitle updates remain at the existing fast cadence.
// Metadata/IPC work can wait for the heartbeat unless player state changes.
export const PLAYER_METADATA_TICK_MS = 1000;
const states = new WeakMap();

function snapshot(screen, controller) {
  return [
    screen.uiRefs, screen.params?.videoId, screen.currentStreamIndex,
    screen.selectedAudioTrackIndex, screen.selectedSubtitleTrackIndex,
    screen.controlsVisible, screen.loadingVisible, screen.bufferingActive,
    screen.paused, screen.hasPresentedPlaybackFrame, screen.currentEngineFsStream,
    screen.audioDialogVisible, screen.subtitleDialogVisible, screen.episodePanelVisible,
    controller.playRequestToken, controller.playbackEngine, controller.video,
    controller.selectedAvPlayAudioTrackIndex, controller.hlsInstance,
    controller.hlsInstance?.audioTrack, controller.hlsInstance?.currentLevel,
    controller.dashInstance
  ];
}

export function takePlayerMetadataTick(screen, controller, now, force = false) {
  const values = snapshot(screen, controller);
  const previous = states.get(screen);
  if (!force && previous && Number.isFinite(now) &&
      now >= previous.at && now - previous.at < PLAYER_METADATA_TICK_MS &&
      values.every((value, index) => value === previous.values[index])) {
    return false;
  }
  states.set(screen, { at: now, values });
  return true;
}
