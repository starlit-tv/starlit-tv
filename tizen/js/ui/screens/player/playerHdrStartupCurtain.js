import { playerControlsBrightness, isHdrMediaInfo } from "../../../core/player/hdrSubtitleStyle.js";
import { readPlaybackMediaInfo } from "./playerPlaybackBadges.js";

const CURTAIN_LIMIT_MS = 1200;
const HDR_CAPABLE = /h26[5]|h\.265|hev[1c]|hvc1|dvh[1e]|dva[1v]|av01|av1|vp09|vp9/i;
const curtains = new WeakMap();

export function shouldCoverHdrStartup(info, style) {
  if (playerControlsBrightness(style, true) >= 1) return false;
  if (Array.isArray(info?.hdr) && !info.hdr.length) return false;
  const codec = String(info?.videoCodec || "");
  return isHdrMediaInfo(info) || !codec || HDR_CAPABLE.test(codec);
}

export function clearHdrStartupCurtain(screen) {
  const current = curtains.get(screen);
  if (!current) return;
  curtains.delete(screen);
  clearTimeout(current.timer);
  current.root.classList.remove("player-hdr-transition-blackout");
}

export function coverHdrStartup(screen, controller) {
  const root = screen.uiRefs?.root;
  if (!root || screen.hasPresentedPlaybackFrame || !screen.loadingVisible ||
      !controller.isUsingAvPlay?.() || !controller.avplayReady || controller.avplaySeekInFlight) return false;
  const current = curtains.get(screen);
  if (current?.token === controller.playRequestToken && current.root === root) return true;
  clearHdrStartupCurtain(screen);
  let info;
  try { info = readPlaybackMediaInfo(controller); } catch (_) { info = {}; }
  if (!shouldCoverHdrStartup(info, screen.subtitleStyleSettings || {})) return false;
  root.classList.add("player-hdr-transition-blackout");
  const operation = { root, token: controller.playRequestToken, timer: null };
  curtains.set(screen, operation);
  operation.timer = setTimeout(() => {
    if (curtains.get(screen) === operation) clearHdrStartupCurtain(screen);
  }, CURTAIN_LIMIT_MS);
  return true;
}

export function refreshHdrStartupCurtain(screen, controller) {
  const current = curtains.get(screen);
  if (current && (screen.hasPresentedPlaybackFrame || !screen.loadingVisible ||
      screen.uiRefs?.root !== current.root || controller.playRequestToken !== current.token ||
      !controller.isUsingAvPlay?.())) clearHdrStartupCurtain(screen);
}
