"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync(
  new URL("../sony-calibration-state.js", import.meta.url),
  "utf8"
);
const context = { module: { exports: {} } };
vm.runInNewContext(source, context, { timeout: 1000 });
const { STATES: S, EVENTS: E, transition, canSendHidCommand } = context.module.exports;

test("conecta y permite iniciar una calibración desde cero", () => {
  assert.equal(transition(S.DISCONNECTED, E.CONNECT), S.CONNECTED);
  assert.equal(transition(S.CONNECTED, E.START_CENTER), S.CENTER_STARTING);
});

test("el centrado requiere inicio, muestreo, revisión y aceptación", () => {
  let state = S.CONNECTED;
  state = transition(state, E.START_CENTER);
  state = transition(state, E.CENTER_STARTED);
  state = transition(state, E.CENTER_SAMPLE);
  state = transition(state, E.CENTER_SAMPLE);
  state = transition(state, E.CENTER_COMPLETE);
  assert.equal(state, S.CENTER_REVIEW);
  state = transition(state, E.ACCEPT_CENTER);
  assert.equal(state, S.READY_TO_SAVE);
});

test("el recorrido requiere revisión antes de quedar listo para guardar", () => {
  let state = S.CONNECTED;
  state = transition(state, E.START_RANGE);
  state = transition(state, E.RANGE_STARTED);
  state = transition(state, E.RANGE_SAMPLE);
  state = transition(state, E.RANGE_COMPLETE);
  assert.equal(state, S.RANGE_REVIEW);
  assert.equal(transition(state, E.ACCEPT_RANGE), S.READY_TO_SAVE);
});

test("no permite guardar antes de aceptar resultados", () => {
  assert.throws(() => transition(S.CONNECTED, E.START_SAVE), /Transición no permitida/);
  assert.equal(transition(S.READY_TO_SAVE, E.START_SAVE), S.SAVING);
  assert.equal(transition(S.SAVING, E.SAVE_CONFIRMED), S.SAVED);
});

test("desconexión o pérdida durante una sesión activa bloquea la sesión", () => {
  const active = transition(
    transition(S.CONNECTED, E.START_CENTER),
    E.CENTER_STARTED
  );
  assert.equal(transition(active, E.DEVICE_LOST), S.SESSION_UNCERTAIN);
  assert.equal(transition(active, E.DISCONNECT), S.SESSION_UNCERTAIN);
});

test("timeout y fallo después del envío bloquean cualquier continuación", () => {
  const active = transition(S.CONNECTED, E.START_RANGE);
  assert.equal(transition(active, E.TIMEOUT), S.SESSION_UNCERTAIN);
  assert.equal(transition(active, E.FAIL_AFTER_SEND), S.SESSION_UNCERTAIN);
  assert.throws(() => transition(S.SESSION_UNCERTAIN, E.START_CENTER), /Transición no permitida/);
  assert.throws(() => transition(S.SESSION_UNCERTAIN, E.START_SAVE), /Transición no permitida/);
});

test("solo un fallo demostrado antes de enviar permite volver a estado seguro", () => {
  assert.equal(
    transition(transition(S.CONNECTED, E.START_CENTER), E.FAIL_BEFORE_SEND),
    S.CONNECTED
  );
  assert.equal(
    transition(transition(S.READY_TO_SAVE, E.START_SAVE), E.FAIL_BEFORE_SEND),
    S.READY_TO_SAVE
  );
});

test("reiniciar el mando descarta la sesión incierta y obliga a reconectar", () => {
  assert.equal(transition(S.SESSION_UNCERTAIN, E.DEVICE_RESTARTED), S.DISCONNECTED);
  assert.equal(transition(S.DISCONNECTED, E.CONNECT), S.CONNECTED);
});

test("el motor de estados nunca habilita órdenes HID", () => {
  for (const state of Object.values(S)) {
    assert.equal(canSendHidCommand(state), false);
  }
});

test("rechaza transiciones que podrían confirmar o cerrar una sesión incompleta", () => {
  assert.throws(() => transition(S.CENTER_SAMPLING, E.ACCEPT_CENTER), /Transición no permitida/);
  assert.throws(() => transition(S.SESSION_UNCERTAIN, E.SAVE_CONFIRMED), /Transición no permitida/);
  assert.throws(() => transition(S.CENTER_REVIEW, E.DISCONNECT), /Transición no permitida/);
});
