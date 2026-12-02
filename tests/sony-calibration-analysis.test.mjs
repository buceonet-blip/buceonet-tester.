"use strict";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(
  new URL("../sony-calibration-analysis.js", import.meta.url),
  "utf8"
);
const context = { module: { exports: {} } };
vm.runInNewContext(source, context, { timeout: 1000 });
const { parseInputReport, summarizeRest, createRangeAnalyzer } = context.module.exports;

test("acepta solo reportes USB Sony con ID 0x01 y cuatro ejes", () => {
  const sample = parseInputReport(0x01, new DataView(Uint8Array.from([128,127,128,127]).buffer));
  assert.ok(sample);
  assert.equal(sample.lx, 0.5 / 127.5);
  assert.equal(parseInputReport(0x02, new DataView(new ArrayBuffer(8))), null);
  assert.equal(parseInputReport(0x01, new DataView(new ArrayBuffer(3))), null);
});

test("mide reposo con mediana y ruido sin alterar las muestras", () => {
  const samples = Array.from({length: 30}, () => ({lx:0,ly:0,rx:0,ry:0}));
  const result = summarizeRest(samples);
  assert.equal(result.valid, true);
  assert.equal(result.left.offsetPercent, 0);
  assert.equal(result.right.offsetPercent, 0);
  assert.equal(summarizeRest(samples.slice(0, 10)).valid, false);
});

test("rechaza datos inválidos para el analizador de recorrido", () => {
  const tracker = createRangeAnalyzer();
  assert.equal(tracker.push(null), false);
  assert.equal(tracker.push({lx:NaN,ly:0,rx:0,ry:0}), false);
  assert.equal(tracker.snapshot().sampleCount, 0);
});

test("registra movimiento de ambos sticks y reporta cobertura sin inventar finalización", () => {
  const tracker = createRangeAnalyzer({bins:36});
  for (let i=0;i<720;i++) {
    const angle = i * Math.PI * 2 / 180;
    const sample = {
      lx: 0.9*Math.cos(angle), ly: 0.9*Math.sin(angle),
      rx: 0.85*Math.cos(angle), ry: 0.85*Math.sin(angle)
    };
    tracker.push(sample);
  }
  const result = tracker.snapshot();
  assert.equal(result.sampleCount, 720);
  assert.ok(result.left.coveragePercent > 90);
  assert.ok(result.right.coveragePercent > 90);
  assert.ok(result.left.turns > 1);
  assert.ok(result.right.turns > 1);
});

test("un stick quieto no aparece como recorrido completo", () => {
  const tracker = createRangeAnalyzer();
  for(let i=0;i<100;i++) tracker.push({lx:0,ly:0,rx:0,ry:0});
  const result=tracker.snapshot();
  assert.equal(result.left.coveragePercent,0);
  assert.equal(result.right.coveragePercent,0);
  assert.equal(result.left.turns,0);
});
