(function (root) {
  "use strict";

  const STATES = Object.freeze({
    DISCONNECTED: "disconnected",
    CONNECTED: "connected",
    CENTER_STARTING: "centerStarting",
    CENTER_SAMPLING: "centerSampling",
    CENTER_REVIEW: "centerReview",
    RANGE_STARTING: "rangeStarting",
    RANGE_SAMPLING: "rangeSampling",
    RANGE_REVIEW: "rangeReview",
    READY_TO_SAVE: "readyToSave",
    SAVING: "saving",
    SAVED: "saved",
    SESSION_UNCERTAIN: "sessionUncertain",
    ERROR: "error"
  });

  const EVENTS = Object.freeze({
    CONNECT: "CONNECT",
    DISCONNECT: "DISCONNECT",
    DEVICE_LOST: "DEVICE_LOST",
    DEVICE_RESTARTED: "DEVICE_RESTARTED",
    START_CENTER: "START_CENTER",
    CENTER_STARTED: "CENTER_STARTED",
    CENTER_SAMPLE: "CENTER_SAMPLE",
    CENTER_COMPLETE: "CENTER_COMPLETE",
    ACCEPT_CENTER: "ACCEPT_CENTER",
    START_RANGE: "START_RANGE",
    RANGE_STARTED: "RANGE_STARTED",
    RANGE_SAMPLE: "RANGE_SAMPLE",
    RANGE_COMPLETE: "RANGE_COMPLETE",
    ACCEPT_RANGE: "ACCEPT_RANGE",
    START_SAVE: "START_SAVE",
    SAVE_CONFIRMED: "SAVE_CONFIRMED",
    FAIL_BEFORE_SEND: "FAIL_BEFORE_SEND",
    FAIL_AFTER_SEND: "FAIL_AFTER_SEND",
    TIMEOUT: "TIMEOUT",
    DISCARD_CHANGES: "DISCARD_CHANGES"
  });

  const SAFE_IDLE = new Set([STATES.CONNECTED, STATES.READY_TO_SAVE, STATES.SAVED]);
  const ACTIVE = new Set([
    STATES.CENTER_STARTING, STATES.CENTER_SAMPLING,
    STATES.RANGE_STARTING, STATES.RANGE_SAMPLING,
    STATES.SAVING
  ]);

  function transition(current, event) {
    if (!Object.values(STATES).includes(current)) {
      throw new TypeError("Estado de calibración desconocido: " + current);
    }

    if (current === STATES.DISCONNECTED && event === EVENTS.CONNECT) return STATES.CONNECTED;
    if (current === STATES.CONNECTED && event === EVENTS.DISCONNECT) return STATES.DISCONNECTED;
    if (current === STATES.SAVED && event === EVENTS.DISCONNECT) return STATES.DISCONNECTED;
    if (current === STATES.READY_TO_SAVE && event === EVENTS.DISCONNECT) return STATES.DISCONNECTED;
    // En revisión el mando ya confirmó el fin de la sesión; desconectar no
    // equivale a interrumpir una transacción HID activa.
    if ((current === STATES.CENTER_REVIEW || current === STATES.RANGE_REVIEW) &&
        event === EVENTS.DISCONNECT) return STATES.DISCONNECTED;
    if (current === STATES.READY_TO_SAVE && event === EVENTS.DISCARD_CHANGES) return STATES.CONNECTED;
    if (current === STATES.SAVED && event === EVENTS.START_CENTER) return STATES.CENTER_STARTING;
    if (current === STATES.SAVED && event === EVENTS.START_RANGE) return STATES.RANGE_STARTING;

    if ((current === STATES.CONNECTED || current === STATES.READY_TO_SAVE) &&
        event === EVENTS.START_CENTER) return STATES.CENTER_STARTING;
    if ((current === STATES.CONNECTED || current === STATES.READY_TO_SAVE) &&
        event === EVENTS.START_RANGE) return STATES.RANGE_STARTING;

    if (current === STATES.CENTER_STARTING && event === EVENTS.CENTER_STARTED) return STATES.CENTER_SAMPLING;
    if (current === STATES.CENTER_SAMPLING && event === EVENTS.CENTER_SAMPLE) return STATES.CENTER_SAMPLING;
    if (current === STATES.CENTER_SAMPLING && event === EVENTS.CENTER_COMPLETE) return STATES.CENTER_REVIEW;
    if (current === STATES.CENTER_REVIEW && event === EVENTS.ACCEPT_CENTER) return STATES.READY_TO_SAVE;

    if (current === STATES.RANGE_STARTING && event === EVENTS.RANGE_STARTED) return STATES.RANGE_SAMPLING;
    if (current === STATES.RANGE_SAMPLING && event === EVENTS.RANGE_SAMPLE) return STATES.RANGE_SAMPLING;
    if (current === STATES.RANGE_SAMPLING && event === EVENTS.RANGE_COMPLETE) return STATES.RANGE_REVIEW;
    if (current === STATES.RANGE_REVIEW && event === EVENTS.ACCEPT_RANGE) return STATES.READY_TO_SAVE;

    if (current === STATES.READY_TO_SAVE && event === EVENTS.START_SAVE) return STATES.SAVING;
    if (current === STATES.SAVING && event === EVENTS.SAVE_CONFIRMED) return STATES.SAVED;

    // Si un comando pudo llegar al mando, la sesión queda bloqueada.
    // Nunca se intenta cerrar automáticamente una sesión parcial.
    if (ACTIVE.has(current) &&
        [EVENTS.DISCONNECT, EVENTS.DEVICE_LOST, EVENTS.FAIL_AFTER_SEND, EVENTS.TIMEOUT].includes(event)) {
      return STATES.SESSION_UNCERTAIN;
    }
    if (current === STATES.CENTER_STARTING && event === EVENTS.FAIL_BEFORE_SEND) return STATES.CONNECTED;
    if (current === STATES.RANGE_STARTING && event === EVENTS.FAIL_BEFORE_SEND) return STATES.CONNECTED;
    if (current === STATES.SAVING && event === EVENTS.FAIL_BEFORE_SEND) return STATES.READY_TO_SAVE;

    // Un reinicio físico del mando permite salir del bloqueo, pero no reanuda
    // ni confirma la calibración interrumpida: obliga a reconectar desde cero.
    if (current === STATES.SESSION_UNCERTAIN && event === EVENTS.DEVICE_RESTARTED) {
      return STATES.DISCONNECTED;
    }

    if (current === STATES.ERROR && event === EVENTS.DEVICE_RESTARTED) return STATES.DISCONNECTED;

    throw new Error("Transición no permitida: " + current + " + " + event);
  }

  function canSendHidCommand(current) {
    // El motor de estados no habilita comandos físicos. El protocolo continúa
    // bloqueado hasta validación técnica y pruebas con hardware controlado.
    return false;
  }

  const api = Object.freeze({ STATES, EVENTS, transition, canSendHidCommand });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.BuceonetCalibrationState = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
