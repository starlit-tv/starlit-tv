// Some Samsung firmware reaches READY without invoking prepareAsync's callback.
// Poll only during preparation; the normal callback remains valid afterward.
export const AVPLAY_PREPARE_POLL_MS = 250;
export const AVPLAY_PREPARE_POLL_LIMIT = 80;

export function createAvPlayPreparation({ isActive, getState, onPrepared, onError }) {
  let settled = false;
  let timer = null;
  let attempts = 0;

  function cancel() {
    settled = true;
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  function settle(callback, value) {
    if (settled) return;
    if (!isActive()) {
      cancel();
      return;
    }
    cancel();
    callback(value);
  }

  const prepared = () => settle(onPrepared);
  const failed = (error) => settle(onError, error);

  function poll() {
    timer = null;
    if (settled || !isActive()) {
      cancel();
      return;
    }
    attempts += 1;
    let state;
    try {
      state = String(getState() || "").toUpperCase();
    } catch (_) {
      // The native bridge may transiently reject a state read while preparing.
    }
    if (state === "READY") {
      prepared();
    } else {
      startPolling();
    }
  }

  function startPolling() {
    if (!settled && timer === null && attempts < AVPLAY_PREPARE_POLL_LIMIT) {
      timer = setTimeout(poll, AVPLAY_PREPARE_POLL_MS);
    }
  }

  return { prepared, failed, startPolling, cancel };
}
