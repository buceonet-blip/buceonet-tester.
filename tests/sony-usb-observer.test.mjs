"use strict";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const context = { Uint8Array, DataView, Math, Object, Number, TypeError, Error };
vm.createContext(context);
vm.runInContext(fs.readFileSync(new URL("../sony-calibration-analysis.js", import.meta.url), "utf8"), context);
vm.runInContext(fs.readFileSync(new URL("../sony-usb-observer.js", import.meta.url), "utf8"), context);
const { attach } = context.BuceonetSonyUsbObserver;

function fakeDevice() {
  const listeners = new Map();
  return {
    opened: true,
    addEventListener(name, fn) { listeners.set(name, fn); },
    removeEventListener(name, fn) { if (listeners.get(name) === fn) listeners.delete(name); },
    emit(event) { listeners.get("inputreport")?.(event); },
    listeners
  };
}

test("observa reportes válidos sin enviar comandos al dispositivo", () => {
  const device = fakeDevice();
  const seen = [];
  const observer = attach(device, sample => seen.push(sample));
  device.emit({
    device, reportId: 0x01,
    data: new DataView(Uint8Array.from([128,127,128,127]).buffer)
  });
  assert.equal(observer.count, 1);
  assert.equal(seen.length, 1);
  assert.equal(device.listeners.size, 1);
  observer.stop();
  assert.equal(device.listeners.size, 0);
});

test("ignora otros reportes y eventos de otro dispositivo", () => {
  const device = fakeDevice();
  const other = fakeDevice();
  const seen = [];
  const observer = attach(device, sample => seen.push(sample));
  device.emit({device, reportId:0x02,data:new DataView(new ArrayBuffer(8))});
  device.emit({device:other,reportId:0x01,data:new DataView(new ArrayBuffer(8))});
  assert.equal(observer.count, 0);
  assert.equal(seen.length, 0);
  observer.stop();
});

test("rechaza iniciar observación si el mando no está abierto", () => {
  const device = fakeDevice();
  device.opened = false;
  assert.throws(() => attach(device, () => {}), /conectado y abierto/);
});

test("detener dos veces es seguro y no vuelve a entregar muestras", () => {
  const device = fakeDevice();
  let count = 0;
  const observer = attach(device, () => count++);
  observer.stop();
  observer.stop();
  device.emit({device,reportId:0x01,data:new DataView(new ArrayBuffer(4))});
  assert.equal(count, 0);
  assert.equal(observer.count, 0);
});
