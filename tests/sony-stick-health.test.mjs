"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { createStickHealthAnalyzer } = require("../sony-stick-health.js");

function sample(lx = 0, ly = 0, rx = 0, ry = 0) { return { lx, ly, rx, ry }; }
function pushMany(analyzer, count, value) {
  for (let i = 0; i < count; i++) assert.equal(analyzer.push(value), true);
}

test("no declara estado final con muestras insuficientes", () => {
  const a = createStickHealthAnalyzer({ center: { minSamples: 10 }, range: { minSamples: 10 } });
  pushMany(a, 9, sample());
  const r = a.snapshot();
  assert.equal(r.left.status, "insufficient");
  assert.equal(r.right.status, "insufficient");
  assert.equal(r.complete, false);
});

test("centro desplazado tiene prioridad sobre recorrido incompleto", () => {
  const a = createStickHealthAnalyzer({ center: { minSamples: 20 }, range: { minSamples: 20 } });
  pushMany(a, 30, sample(0.2, 0, 0, 0));
  const r = a.snapshot();
  assert.equal(r.left.status, "displaced");
  assert.equal(r.right.status, "range_incomplete");
  assert.equal(r.complete, false);
});

test("ruido excesivo se informa por stick aunque el otro esté centrado", () => {
  const a = createStickHealthAnalyzer({ center: { minSamples: 20 }, range: { minSamples: 20 } });
  for (let i = 0; i < 40; i++) {
    const x = i % 2 ? 0.15 : -0.15;
    assert.equal(a.push(sample(x, 0, 0, 0)), true);
  }
  const r = a.snapshot();
  assert.equal(r.left.status, "noisy");
  assert.equal(r.right.status, "range_incomplete");
});

test("no confunde sticks independientes ni declara calibración realizada", () => {
  const a = createStickHealthAnalyzer({ center: { minSamples: 20 }, range: { minSamples: 20 } });
  pushMany(a, 30, sample(0, 0, 0.2, 0));
  const r = a.snapshot();
  assert.equal(r.left.center.status, "centered");
  assert.equal(r.right.center.status, "displaced");
  assert.match(r.note, /no calibra/);
  assert.equal(r.complete, false);
});

test("rechaza una muestra inválida sin incrementar el contador", () => {
  const a = createStickHealthAnalyzer({ center: { minSamples: 2 }, range: { minSamples: 2 } });
  assert.equal(a.push(sample(2, 0, 0, 0)), false);
  assert.equal(a.snapshot().sampleCount, 0);
});

test("reset limpia simultáneamente las dos evaluaciones", () => {
  const a = createStickHealthAnalyzer({ center: { minSamples: 2 }, range: { minSamples: 2 } });
  pushMany(a, 3, sample());
  assert.equal(a.snapshot().sampleCount, 3);
  a.reset();
  assert.equal(a.snapshot().sampleCount, 0);
  assert.equal(a.snapshot().left.status, "insufficient");
  assert.equal(a.snapshot().right.status, "insufficient");
});
