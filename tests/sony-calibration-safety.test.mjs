"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync(
  new URL("../sony-calibration.js", import.meta.url),
  "utf8"
);

async function runBlockedStart(productId) {
  const elements = new Map();
  const getElement = id => {
    if (!elements.has(id)) {
      elements.set(id, {
        id, dataset: {}, className: "", textContent: "", hidden: false,
        disabled: false, title: "", listeners: {},
        addEventListener(type, callback) { this.listeners[type] = callback; }
      });
    }
    return elements.get(id);
  };

  let sendCount = 0;
  let connectedDevice;
  const device = {
    productId,
    opened: true,
    collections: [],
    async sendFeatureReport() { sendCount++; },
    async receiveFeatureReport() { throw new Error("No se esperaba lectura HID"); },
    async close() { this.opened = false; }
  };
  connectedDevice = device;

  const navigator = {
    hid: {
      async requestDevice() { return [connectedDevice]; },
      addEventListener() {}
    }
  };
  const context = {
    document: { getElementById: getElement },
    navigator,
    window: { confirm: () => true },
    Uint8Array,
    Promise,
    Date,
    setTimeout,
    console
  };

  vm.runInNewContext(source, context, { timeout: 1000 });

  await getElement("sonyConnect").listeners.click();
  assert.equal(getElement("sonyDeviceInfo").hidden, false, "el dispositivo de prueba debe conectarse");

  await getElement("sonyCenterStart").listeners.click();

  assert.equal(sendCount, 0, "el bloqueo debe impedir cualquier Feature Report");
  assert.match(
    getElement("sonyStatus").textContent,
    /No se enviaron comandos al mando/,
    "la interfaz debe explicar que la operación está bloqueada"
  );
}

test("DualShock 4 V1: no transmite comandos mientras el protocolo no esté validado", async () => {
  await runBlockedStart(0x05c4);
});

test("DualShock 4 V2: no transmite comandos mientras el protocolo no esté validado", async () => {
  await runBlockedStart(0x09cc);
});

test("DualSense: no transmite comandos mientras el protocolo no esté validado", async () => {
  await runBlockedStart(0x0ce6);
});
