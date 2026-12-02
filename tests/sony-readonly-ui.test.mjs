"use strict";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), "utf8");
const page = read("index.html");
const app = read("sony-readonly.js");

test("la pantalla carga solo módulos de análisis y observación, no el calibrador antiguo", () => {
  assert.match(page, /sony-calibration-analysis\.js/);
  assert.match(page, /sony-usb-observer\.js/);
  assert.match(page, /sony-readonly\.js/);
  assert.doesNotMatch(page, /src="sony-calibration\.js"/);
});

test("la pantalla USB no contiene operaciones de escritura ni guardado", () => {
  assert.doesNotMatch(app, /sendFeatureReport|receiveFeatureReport|sendFeature|savePermanent|calibEnd|0xa0|0x80/);
  assert.match(app, /requestDevice/);
  assert.match(app, /BuceonetSonyUsbObserver\.attach/);
});

test("el código de la pantalla se puede interpretar como JavaScript", () => {
  assert.doesNotThrow(() => new vm.Script(app));
});

test("la interfaz identifica explícitamente que la función es solo lectura", () => {
  assert.match(page, /SOLO LECTURA/);
  assert.match(page, /no calibra, no guarda y no cambia ningún ajuste interno/);
  assert.match(page, /sonyReadConnect/);
  assert.match(page, /sonyRestStart/);
  assert.match(page, /sonyRangeReadFinish/);
});
