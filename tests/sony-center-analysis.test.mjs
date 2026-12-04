"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { createCenterAnalyzer } = require("../sony-center-analysis.js");
function pushMany(analyzer, count, sample) {
  for (let i = 0; i < count; i++) assert.equal(analyzer.push(sample), true);
}
function dualSample(lx = 0, ly = 0, rx = 0, ry = 0) { return { lx, ly, rx, ry }; }

test("dos sticks en reposo centrado se clasifican como centrados", () => {
  const a = createCenterAnalyzer();
  pushMany(a, 150, dualSample(0.01, -0.01, -0.02, 0.01));
  const r = a.snapshot();
  assert.equal(r.left.status, "centered"); assert.equal(r.right.status, "centered");
  assert.ok(r.left.offset < 0.08); assert.equal(r.complete, true);
});
test("detecta desplazamiento estable en X e Y sin confundirlo con ruido", () => {
  const a = createCenterAnalyzer();
  pushMany(a, 150, dualSample(0.18, 0.02, -0.02, -0.16));
  const r = a.snapshot();
  assert.equal(r.left.status, "displaced"); assert.equal(r.right.status, "displaced");
  assert.ok(r.left.axisNoise.x < 0.001); assert.ok(r.right.axisNoise.y < 0.001);
});
test("clasifica ruido alto aunque la mediana esté cerca del centro", () => {
  const a = createCenterAnalyzer({ minSamples: 20 });
  for (let i = 0; i < 100; i++) { const v = i % 2 ? 0.12 : -0.12; a.push(dualSample(v, 0, 0, 0)); }
  const r = a.snapshot();
  assert.equal(r.left.status, "noisy"); assert.equal(r.right.status, "centered");
});
test("no evalúa el centro antes de reunir el mínimo de muestras", () => {
  const a = createCenterAnalyzer({ minSamples: 30 });
  pushMany(a, 29, dualSample());
  const r = a.snapshot();
  assert.equal(r.left.status, "insufficient"); assert.equal(r.right.status, "insufficient");
  assert.equal(r.complete, false);
});
test("evalúa los dos sticks de forma independiente", () => {
  const a = createCenterAnalyzer({ minSamples: 20 });
  pushMany(a, 30, dualSample(0, 0, 0.2, 0));
  const r = a.snapshot();
  assert.equal(r.left.status, "centered"); assert.equal(r.right.status, "displaced");
});
test("un outlier aislado no desplaza la mediana ni dispara el ruido robusto", () => {
  const a = createCenterAnalyzer({ minSamples: 40 });
  pushMany(a, 49, dualSample(0.01, -0.01, 0, 0)); a.push(dualSample(1, 1, 0, 0));
  const r = a.snapshot();
  assert.equal(r.left.status, "centered"); assert.ok(r.left.offset < 0.08);
});
test("rechaza muestras fuera del rango normalizado y permite reiniciar la captura", () => {
  const a = createCenterAnalyzer({ minSamples: 5 });
  assert.equal(a.push(dualSample(1.1, 0, 0, 0)), false);
  pushMany(a, 5, dualSample()); assert.equal(a.snapshot().left.status, "centered");
  a.reset(); assert.equal(a.snapshot().left.status, "insufficient");
});
test("limita la ventana de muestras y valida opciones", () => {
  const a = createCenterAnalyzer({ minSamples: 3, maxSamples: 5 });
  pushMany(a, 8, dualSample(0.1, 0, 0, 0));
  assert.equal(a.snapshot().left.sampleCount, 5);
  assert.throws(() => createCenterAnalyzer({ minSamples: 10, maxSamples: 5 }), /maxSamples/);
});
