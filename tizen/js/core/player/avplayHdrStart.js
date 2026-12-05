// Keep AVPlay start ordered after the UI has painted its HDR transition curtain.
const PAINT_WAIT_MS = 64;
const pending = new WeakMap();

export function cancelAvPlayHdrStart(controller) {
  const operation = pending.get(controller);
  if (!operation) return;
  pending.delete(controller);
  clearTimeout(operation.timer);
}

export function deferAvPlayHdrStart(controller, avplay, syncTracks) {
  const existing = pending.get(controller);
  if (existing && existing.token === controller.playRequestToken && existing.avplay === avplay) {
    existing.syncTracks ||= syncTracks;
    return true;
  }
  cancelAvPlayHdrStart(controller);
  const detail = { deferForPaint: false };
  controller.emitVideoEvent("avplaybeforeplay", detail);
  if (!detail.deferForPaint) return false;
  const operation = { token: controller.playRequestToken, avplay, syncTracks, timer: null };
  pending.set(controller, operation);
  operation.timer = setTimeout(() => {
    if (pending.get(controller) !== operation) return;
    pending.delete(controller);
    if (controller.playRequestToken !== operation.token ||
        controller.getAvPlay() !== avplay || !controller.isUsingAvPlay() ||
        controller.startupAudioGateActive || controller.isPlaying) return;
    controller.startPreparedAvPlayPlayback({
      syncTracks: operation.syncTracks,
      afterHdrPaint: true
    });
  }, PAINT_WAIT_MS);
  return true;
}
