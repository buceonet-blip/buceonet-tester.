"use strict";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const read = path => fs.readFileSync(new URL(path, root), "utf8");

function harness() {
  const ids = [
    "sonyReadConnect","sonyReadDisconnect","sonyReadLive","sonyReadStatus",
    "sonyReadDevice","sonyRestStart","sonyRestResult","sonyRangeReadStart",
    "sonyRangeReadFinish","sonyRangeResult","sonyLX","sonyLY","sonyRX","sonyRY",
    "sonyReportCount"
  ];
  const elements = Object.fromEntries(ids.map(id => [id, {
    id, hidden:false, disabled:false, textContent:"",
    handlers:{},
    addEventListener(type, fn) { this.handlers[type]=fn; }
  }]));
  const deviceListeners = {};
  const hidListeners = {};
  const device = {
    vendorId:0x054c, productId:0x0ce6, opened:false,
    collections:[],
    listeners:{},
    async open(){this.opened=true;},
    async close(){this.opened=false;},
    addEventListener(type, fn){this.listeners[type]=fn;},
    removeEventListener(type, fn){if(this.listeners[type]===fn) delete this.listeners[type];},
    emit(type,event){if(this.listeners[type]) this.listeners[type](event);}
  };
  let requested = 0;
  const hid = {
    async requestDevice(){requested++;return [device];},
    addEventListener(type,fn){hidListeners[type]=fn;},
    removeEventListener(type,fn){if(hidListeners[type]===fn) delete hidListeners[type];},
    emit(type,event){if(hidListeners[type]) hidListeners[type](event);}
  };
  const timers=[];
  const context = {
    document:{getElementById:id=>elements[id]},
    navigator:{hid},
    setTimeout(fn){timers.push(fn);return timers.length;},
    console,
    Uint8Array, DataView, ArrayBuffer, Math, Number, Object, String, Promise,
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(read("sony-calibration-analysis.js"),context);
  vm.runInContext(read("sony-usb-observer.js"),context);
  vm.runInContext(read("sony-readonly.js"),context);
  return {elements,device,hid,timers,context,get requested(){return requested;}};
}

test("conecta por WebHID y muestra ejes recibidos sin enviar comandos al mando", async () => {
  const h=harness();
  await h.elements.sonyReadConnect.handlers.click();
  assert.equal(h.requested,1);
  assert.equal(h.device.opened,true);
  assert.equal(h.elements.sonyReadLive.hidden,false);
  h.device.emit("inputreport",{
    device:h.device,reportId:0x01,
    data:new DataView(Uint8Array.from([255,0,128,127]).buffer)
  });
  assert.equal(h.elements.sonyReportCount.textContent,"1");
  assert.equal(h.elements.sonyLX.textContent,"+1.000");
  assert.equal(h.elements.sonyLY.textContent,"-1.000");
  assert.equal(h.elements.sonyRX.textContent,"+0.004");
  assert.equal(h.elements.sonyRY.textContent,"-0.004");
  assert.equal(typeof h.device.sendFeatureReport,"undefined");
  assert.equal(typeof h.device.receiveFeatureReport,"undefined");
});

test("desconectar detiene el observador y cierra el dispositivo USB", async () => {
  const h=harness();
  await h.elements.sonyReadConnect.handlers.click();
  assert.equal(typeof h.device.listeners.inputreport,"function");
  await h.elements.sonyReadDisconnect.handlers.click();
  assert.equal(h.device.opened,false);
  assert.equal(h.device.listeners.inputreport,undefined);
  assert.equal(h.elements.sonyReadLive.hidden,true);
  assert.equal(h.elements.sonyReadStatus.textContent,
    "Mando desconectado. No se envió ninguna orden de calibración.");
});

test("una desconexión física detiene la lectura y retira los listeners", async () => {
  const h=harness();
  await h.elements.sonyReadConnect.handlers.click();
  h.hid.emit("disconnect",{device:h.device});
  assert.equal(h.device.listeners.inputreport,undefined);
  assert.equal(h.elements.sonyReadLive.hidden,true);
  assert.match(h.elements.sonyReadStatus.textContent,/se desconectó/);
  assert.equal(typeof h.device.listeners.disconnect,"undefined");
});
