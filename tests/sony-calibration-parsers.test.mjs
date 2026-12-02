"use strict";

import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  parseDs4CalibrationReply,
  parseDs4CalibrationPair,
  parseDs5CalibrationReply
} = require("../sony-calibration-parsers.js");

function bytes(word) {
  return Uint8Array.from([
    (word >>> 24) & 0xff,
    (word >>> 16) & 0xff,
    (word >>> 8) & 0xff,
    word & 0xff
  ]);
}

test("DS4 valida las dos respuestas del inicio de centrado", () => {
  const result = parseDs4CalibrationPair(bytes(0x91010101), bytes(0x920101ff), "centerBegin");
  assert.equal(result.ok, true);
  assert.equal(result.replies.length, 2);
});

test("DS4 valida las respuestas de muestreo y finalización del centro", () => {
  assert.equal(parseDs4CalibrationPair(bytes(0x91010101), bytes(0x920101ff), "centerSample").ok, true);
  assert.equal(parseDs4CalibrationPair(bytes(0x91010102), bytes(0x92010101), "centerEnd").ok, true);
});

test("DS4 valida las dos respuestas de inicio y fin de recorrido", () => {
  assert.equal(parseDs4CalibrationPair(bytes(0x91010201), bytes(0x920102ff), "rangeBegin").ok, true);
  assert.equal(parseDs4CalibrationPair(bytes(0x91010202), bytes(0x92010201), "rangeEnd").ok, true);
});

test("DS4 no acepta una palabra incorrecta aunque el tamaño sea correcto", () => {
  const result = parseDs4CalibrationReply(0x91, bytes(0x91010102), "centerBegin");
  assert.equal(result.ok, false);
  assert.equal(result.reason, "unexpected-value");
});

test("DS4 rechaza IDs y tamaños de respuesta incorrectos", () => {
  assert.throws(() => parseDs4CalibrationReply(0x90, bytes(0x91010101), "centerBegin"), /Report ID/);
  assert.throws(() => parseDs4CalibrationReply(0x91, Uint8Array.of(0x91, 1, 1), "centerBegin"), /exactamente cuatro/);
  assert.throws(() => parseDs4CalibrationReply(0x91, Uint8Array.of(0x91, 1, 1, 1, 0), "centerBegin"), /exactamente cuatro/);
});

test("DS4 respeta byteOffset al leer una vista dentro de un buffer mayor", () => {
  const wrapped = Uint8Array.of(0xaa, 0x91, 0x01, 0x01, 0x01, 0xbb);
  const slice = wrapped.subarray(1, 5);
  assert.equal(parseDs4CalibrationReply(0x91, slice, "centerBegin").ok, true);
});

test("DualSense valida las respuestas de centrado y recorrido", () => {
  assert.equal(parseDs5CalibrationReply(0x83, bytes(0x83010101), "centerBegin").ok, true);
  assert.equal(parseDs5CalibrationReply(0x83, bytes(0x83010101), "centerSample").ok, true);
  assert.equal(parseDs5CalibrationReply(0x83, bytes(0x83010102), "centerEnd").ok, true);
  assert.equal(parseDs5CalibrationReply(0x83, bytes(0x83010201), "rangeBegin").ok, true);
  assert.equal(parseDs5CalibrationReply(0x83, bytes(0x83010202), "rangeEnd").ok, true);
});

test("DualSense identifica el rechazo por sesión de centrado ya abierta", () => {
  const result = parseDs5CalibrationReply(0x83, bytes(0x83000000), "centerBegin");
  assert.equal(result.ok, false);
  assert.equal(result.rejected, true);
  assert.equal(result.reason, "session-already-open");
});

test("DualSense rechaza report ID y respuestas truncadas", () => {
  assert.throws(() => parseDs5CalibrationReply(0x82, bytes(0x83010101), "centerBegin"), /Report ID/);
  assert.throws(() => parseDs5CalibrationReply(0x83, Uint8Array.of(0x83, 1, 1), "centerBegin"), /al menos cuatro/);
});

test("DualSense no confunde bytes sobrantes con parte de la palabra de estado", () => {
  const result = parseDs5CalibrationReply(0x83, Uint8Array.of(0x83, 1, 1, 1, 0xee, 0xff), "centerBegin");
  assert.equal(result.ok, true);
  assert.equal(result.actual, 0x83010101);
});

test("ambos parsers rechazan operaciones desconocidas", () => {
  assert.throws(() => parseDs4CalibrationReply(0x91, bytes(0), "saveNvs"), /Operación DS4/);
  assert.throws(() => parseDs5CalibrationReply(0x83, bytes(0), "saveNvs"), /Operación DualSense/);
});

// Suite de pruebas aisladas: no requiere hardware ni conexión WebHID.
