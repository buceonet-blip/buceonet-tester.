"use strict";

import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createRangeAnalyzer, parseInputReport } = require("../sony-range-analysis.js");

function sampleAt(angle, leftRadius = 0.92, rightRadius = 0.9) {
  return {
    lx: leftRadius * Math.cos(angle),
    ly: leftRadius * Math.sin(angle),
    rx: rightRadius * Math.cos(angle),
    ry: rightRadius * Math.sin(angle)
  };
}

function feedTurns(analyzer, start, end, stepDegrees = 3) {
  const step = Math.PI * stepDegrees / 180;
  const direction = end >= start ? 1 : -1;
  for (let angle = start; direction > 0 ? angle <= end : angle >= end; angle += direction * step) {
    analyzer.push(sampleAt(angle));
  }
}

test("solo acepta reportes de entrada 0x01 con cuatro ejes", () => {
  const bytes = Uint8Array.of(127, 128, 127, 128, 0, 0);
  assert.ok(parseInputReport(0x01, bytes));
  assert.equal(parseInputReport(0x02, bytes), null);
  assert.equal(parseInputReport(0x01, Uint8Array.of(1, 2, 3)), null);
});

test("normaliza los extremos de los ejes a aproximadamente -1 y +1", () => {
  const parsed = parseInputReport(0x01, Uint8Array.of(0, 255, 0, 255));
  assert.equal(parsed.lx, -1);
  assert.equal(parsed.ly, 1);
  assert.equal(parsed.rx, -1);
  assert.equal(parsed.ry, 1);
});

test("rechaza muestras incompletas o con valores no numéricos", () => {
  const analyzer = createRangeAnalyzer();
  assert.equal(analyzer.push(null), false);
  assert.equal(analyzer.push({ lx: 0, ly: 0, rx: 0, ry: NaN }), false);
  assert.equal(analyzer.snapshot().sampleCount, 0);
});

test("un stick quieto no obtiene cobertura ni recorrido", () => {
  const analyzer = createRangeAnalyzer();
  for (let i = 0; i < 100; i++) analyzer.push({ lx: 0, ly: 0, rx: 0, ry: 0 });
  const result = analyzer.snapshot();
  assert.equal(result.left.coveragePercent, 0);
  assert.equal(result.right.coveragePercent, 0);
  assert.equal(result.left.turns, 0);
  assert.equal(result.complete, false);
});

test("recorrer solo cuatro puntos cardinales no cuenta como borde completo", () => {
  const analyzer = createRangeAnalyzer();
  for (const angle of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2, 2 * Math.PI]) {
    analyzer.push(sampleAt(angle));
  }
  const result = analyzer.snapshot();
  assert.ok(result.left.coveragePercent < 90);
  assert.equal(result.complete, false);
});

test("un recorrido en un solo sentido no satisface la inversión requerida", () => {
  const analyzer = createRangeAnalyzer();
  feedTurns(analyzer, 0, Math.PI * 2 * 2.5);
  const result = analyzer.snapshot();
  assert.ok(result.left.turns >= 2);
  assert.equal(result.left.reversed, false);
  assert.equal(result.complete, false);
});

test("dos sentidos y recorrido completo registran ambos sticks", () => {
  const analyzer = createRangeAnalyzer();
  feedTurns(analyzer, 0, Math.PI * 2 * 2.5);
  feedTurns(analyzer, Math.PI * 2 * 2.5, 0);
  const result = analyzer.snapshot();
  assert.equal(result.sampleCount > 200, true);
  assert.ok(result.left.coveragePercent >= 90, JSON.stringify(result.left));
  assert.ok(result.right.coveragePercent >= 90, JSON.stringify(result.right));
  assert.ok(result.left.turns >= 2);
  assert.ok(result.right.turns >= 2);
  assert.ok(result.left.reverseTurns >= 0.5);
  assert.ok(result.right.reverseTurns >= 0.5);
  assert.equal(result.left.reversed, true);
  assert.equal(result.right.reversed, true);
  assert.equal(result.complete, true);
});

test("un recorrido que no alcanza un extremo cardinal no se declara completo", () => {
  const analyzer = createRangeAnalyzer();
  for (let i = 0; i <= 720; i++) {
    const angle = i * Math.PI * 2 / 180;
    const radius = Math.sin(angle) < -0.2 ? 0.35 : 0.92;
    analyzer.push(sampleAt(angle, radius, radius));
  }
  const result = analyzer.snapshot();
  assert.ok(result.left.missingDirections.length > 0);
  assert.equal(result.complete, false);
});

test("la cobertura se rellena entre muestras cercanas sin depender de 36 muestras exactas", () => {
  const analyzer = createRangeAnalyzer();
  for (let i = 0; i <= 180; i++) {
    const angle = i * Math.PI * 2 / 180;
    analyzer.push(sampleAt(angle));
  }
  const result = analyzer.snapshot();
  assert.ok(result.left.coveragePercent >= 90, JSON.stringify(result.left));
  assert.ok(result.right.coveragePercent >= 90, JSON.stringify(result.right));
});

test("la cobertura limita el umbral al rango normalizado y no se infla por diagonales", () => {
  const analyzer = createRangeAnalyzer();
  for (let i = 0; i <= 360; i++) {
    const angle = i * Math.PI * 2 / 360;
    analyzer.push(sampleAt(angle, 1.35, 1.35));
  }
  const result = analyzer.snapshot();
  assert.ok(result.left.coveragePercent >= 90, JSON.stringify(result.left));
  assert.ok(result.right.coveragePercent >= 90, JSON.stringify(result.right));
});

test("dos vueltas en cada sentido con menos de 120 muestras no se declaran completas", () => {
  const analyzer = createRangeAnalyzer();
  feedTurns(analyzer, 0, Math.PI * 2 * 2.25, 15);
  feedTurns(analyzer, Math.PI * 2 * 2.25, 0, 15);
  const result = analyzer.snapshot();
  assert.ok(result.left.coveragePercent >= 90, JSON.stringify(result.left));
  assert.ok(result.left.turns >= 2);
  assert.ok(result.sampleCount < 120);
  assert.equal(result.left.enoughSamples, false);
  assert.equal(result.left.complete, false);
  assert.equal(result.complete, false);
});

test("evalúa cada stick por separado y exige que ambos terminen", () => {
  const analyzer = createRangeAnalyzer();
  const pushLeft = angle => analyzer.push({
    lx: 0.92 * Math.cos(angle),
    ly: 0.92 * Math.sin(angle),
    rx: 0,
    ry: 0
  });
  for (let angle = 0; angle <= Math.PI * 2 * 2.5; angle += Math.PI / 60) pushLeft(angle);
  for (let angle = Math.PI * 2 * 2.5; angle >= 0; angle -= Math.PI / 60) pushLeft(angle);
  const result = analyzer.snapshot();
  assert.equal(result.left.complete, true, JSON.stringify(result.left));
  assert.equal(result.right.complete, false);
  assert.equal(result.complete, false);
});

test("rechaza umbrales de recorrido inválidos en lugar de producir métricas engañosas", () => {
  assert.throws(() => createRangeAnalyzer({ bins: 0 }), /bins/);
  assert.throws(() => createRangeAnalyzer({ minCoverage: 1.5 }), /minCoverage/);
  assert.throws(() => createRangeAnalyzer({ okRadius: -0.1 }), /okRadius/);
  assert.throws(() => createRangeAnalyzer({ minSamples: 0 }), /minSamples/);
  assert.throws(() => createRangeAnalyzer({ hysteresis: Math.PI }), /hysteresis/);
  assert.throws(() => createRangeAnalyzer({ fillMaxStep: 0 }), /fillMaxStep/);
});

test("acepta límites válidos y conserva el análisis del recorrido", () => {
  const analyzer = createRangeAnalyzer({
    bins: 72, minCoverage: 1, minExtent: 0, okRadius: 0,
    relativeThreshold: 1, directionFraction: 1, trackRadius: 0,
    minTurns: 0, minReverseTurns: 0, minSamples: 1,
    hysteresis: 0.01, maxStep: Math.PI, fillMaxStep: Math.PI
  });
  assert.equal(analyzer.snapshot().sampleCount, 0);
});
