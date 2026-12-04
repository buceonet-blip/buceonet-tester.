"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { createStickHealthAnalyzer } = require("../sony-stick-health.js");

function sample(lx = 0, ly = 0, rx = 0, ry = 0) { return { lx, ly, rx, ry }; }
function pushMany(analyzer, method, count, value) {
  for (let i = 0; i < count; i++) assert.equal(analyzer[method](value), true);
}

test("no declara estado final con muestras insuficientes", () => {
  const a = createStickHealthAnalyzer({ center: { minSamples: 10 }, range: { minSamples: 10 } });
  pushMany(a, "pushCenter", 9, sample());
  pushMany(a, "pushRange", 9, sample());
  const r = a.snapshot();
  assert.equal(r.left.status, "insufficient");
  assert.equal(r.right.status, "insufficient");
  assert.equal(r.complete, false);
});

test("centro desplazado tiene prioridad sobre recorrido incompleto", () => {
  const a = createStickHealthAnalyzer({ center: { minSamples: 20 }, range: { minSamples: 20 } });
  pushMany(a, "pushCenter", 30, sample(0.2, 0, 0, 0));
  pushMany(a, "pushRange", 30, sample());
  const r = a.snapshot();
  assert.equal(r.left.status, "displaced");
  assert.equal(r.right.status, "range_incomplete");
  assert.equal(r.complete, false);
});

test("ruido excesivo se informa por stick aunque el otro esté centrado", () => {
  const a = createStickHealthAnalyzer({ center: { minSamples: 20 }, range: { minSamples: 20 } });
  for (let i = 0; i < 40; i++) {
    const x = i % 2 ? 0.15 : -0.15;
    assert.equal(a.pushCenter(sample(x, 0, 0, 0)), true);
    assert.equal(a.pushRange(sample()), true);
  }
  const r = a.snapshot();
  assert.equal(r.left.status, "noisy");
  assert.equal(r.right.status, "range_incomplete");
});

test("evalúa por separado las muestras de centro y las de recorrido", () => {
  const a = createStickHealthAnalyzer({ center: { minSamples: 20 }, range: { minSamples: 20 } });
  pushMany(a, "pushCenter", 30, sample());
  pushMany(a, "pushRange", 30, sample(0.2, 0, 0, 0));
  const r = a.snapshot();
  assert.equal(r.left.center.status, "centered");
  assert.equal(r.right.center.status, "centered");
  assert.equal(r.left.status, "range_incomplete");
  assert.equal(r.complete, false);
});

test("no declara listo un recorrido circular si el centro no se capturó aparte", () => {
  const a = createStickHealthAnalyzer({ center: { minSamples: 20 }, range: { minSamples: 120 } });
  for (let i = 0; i < 600; i++) {
    const angle = i < 450 ? i * Math.PI / 75 : 6 * Math.PI - (i - 450) * Math.PI / 75;
    const x = Math.cos(angle) * 0.9, y = Math.sin(angle) * 0.9;
    a.pushRange(sample(x, y, x, y));
  }
  assert.equal(a.snapshot().left.status, "insufficient");
});

test("rechaza una muestra inválida sin incrementar contadores", () => {
  const a = createStickHealthAnalyzer({ center: { minSamples: 2 }, range: { minSamples: 2 } });
  assert.equal(a.pushCenter(sample(2, 0, 0, 0)), false);
  assert.equal(a.pushRange(sample(0, 0, 0, -2)), false);
  assert.equal(a.snapshot().centerSampleCount, 0);
  assert.equal(a.snapshot().rangeSampleCount, 0);
});

test("reset limpia ambas fases de medición", () => {
  const a = createStickHealthAnalyzer({ center: { minSamples: 2 }, range: { minSamples: 2 } });
  pushMany(a, "pushCenter", 3, sample());
  pushMany(a, "pushRange", 3, sample());
  a.reset();
  const r = a.snapshot();
  assert.equal(r.centerSampleCount, 0);
  assert.equal(r.rangeSampleCount, 0);
  assert.equal(r.left.status, "insufficient");
  assert.equal(r.right.status, "insufficient");
});

test("solo marca listo cuando el centro estable y el recorrido completo se midieron por separado", () => {
  const a = createStickHealthAnalyzer({ center: { minSamples: 120 }, range: { minSamples: 120 } });
  pushMany(a, "pushCenter", 150, sample(0.005, -0.005, -0.005, 0.005));
  for (let i = 0; i < 600; i++) {
    const angle = i < 450 ? i * Math.PI / 75 : 6 * Math.PI - (i - 450) * Math.PI / 75;
    const x = Math.cos(angle) * 0.9, y = Math.sin(angle) * 0.9;
    assert.equal(a.pushRange(sample(x, y, x, y)), true);
  }
  const r = a.snapshot();
  assert.equal(r.left.status, "ready");
  assert.equal(r.right.status, "ready");
  assert.equal(r.complete, true);
});
