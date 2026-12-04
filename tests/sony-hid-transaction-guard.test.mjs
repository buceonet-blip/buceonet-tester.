"use strict";

import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createTransactionGuard } = require("../sony-hid-transaction-guard.js");

test("serializa operaciones para que nunca haya dos transacciones simultáneas", async () => {
  const guard = createTransactionGuard({ timeoutMs: 100 });
  const order = [];
  let releaseFirst;
  const first = guard.execute(
    async () => { order.push("send-1"); },
    async () => new Promise(resolve => { releaseFirst = () => resolve("ok-1"); }),
    value => value === "ok-1"
  );
  const second = guard.execute(
    async () => { order.push("send-2"); },
    async () => { order.push("receive-2"); return "ok-2"; },
    value => value === "ok-2"
  );
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(order, ["send-1"]);
  releaseFirst();
  await Promise.all([first, second]);
  assert.deepEqual(order, ["send-1", "send-2", "receive-2"]);
  assert.equal(guard.snapshot().uncertain, false);
});

test("una respuesta incorrecta bloquea la sesión y evita enviar el siguiente comando", async () => {
  const guard = createTransactionGuard();
  let sends = 0;
  await assert.rejects(
    guard.execute(async () => { sends++; }, async () => "respuesta-mala", value => value === "correcta"),
    /no coincide/
  );
  await assert.rejects(
    guard.execute(async () => { sends++; }, async () => "correcta", value => value === "correcta"),
    /Sesión HID bloqueada/
  );
  assert.equal(sends, 1);
  assert.equal(guard.snapshot().uncertain, true);
});

test("un timeout bloquea la sesión incluso si llega una respuesta tardía", async () => {
  const guard = createTransactionGuard({ timeoutMs: 10 });
  let sends = 0;
  await assert.rejects(
    guard.execute(async () => { sends++; }, () => new Promise(resolve => setTimeout(() => resolve("tarde"), 30)), value => value === "tarde"),
    /agotado/
  );
  await assert.rejects(
    guard.execute(async () => { sends++; }, async () => "ok", value => value === "ok"),
    /Sesión HID bloqueada/
  );
  assert.equal(sends, 1);
  assert.equal(guard.snapshot().uncertain, true);
});

test("un error de envío también se considera incierto por precaución", async () => {
  const guard = createTransactionGuard();
  await assert.rejects(
    guard.execute(async () => { throw new Error("falló envío"); }, async () => "ok", value => value === "ok"),
    /falló envío/
  );
  assert.equal(guard.snapshot().uncertain, true);
});

test("solo permite liberar el bloqueo después de recuperación física explícita", async () => {
  const guard = createTransactionGuard();
  await assert.rejects(
    guard.execute(async () => {}, async () => "no", value => value === "yes"),
    /no coincide/
  );
  assert.equal(guard.recoverAfterPhysicalRestart(), true);
  assert.equal(guard.snapshot().uncertain, false);
  const result = await guard.execute(async () => {}, async () => "yes", value => value === "yes");
  assert.equal(result, "yes");
});

test("no permite declarar recuperación mientras haya una transacción pendiente", async () => {
  const guard = createTransactionGuard({ timeoutMs: 100 });
  let release;
  const pending = guard.execute(
    async () => {},
    () => new Promise(resolve => { release = resolve; }),
    value => value === "ok"
  );
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.throws(() => guard.recoverAfterPhysicalRestart(), /transacciones pendientes/);
  release("ok");
  await pending;
  assert.equal(guard.snapshot().pending, 0);
});

test("un envío que nunca termina también agota el tiempo y bloquea la sesión", async () => {
  const guard = createTransactionGuard({ timeoutMs: 10 });
  let receives = 0;
  await assert.rejects(
    guard.execute(() => new Promise(() => {}), async () => { receives++; return "ok"; }, value => value === "ok"),
    /agotado durante el envío/
  );
  assert.equal(receives, 0);
  assert.equal(guard.snapshot().uncertain, true);
});

test("el tiempo total incluye envío y recepción, no reinicia el reloj en cada etapa", async () => {
  const guard = createTransactionGuard({ timeoutMs: 25 });
  await assert.rejects(
    guard.execute(
      () => new Promise(resolve => setTimeout(resolve, 15)),
      () => new Promise(resolve => setTimeout(() => resolve("ok"), 20)),
      value => value === "ok"
    ),
    /agotado/
  );
  assert.equal(guard.snapshot().uncertain, true);
});

test("una excepción del validador bloquea la sesión", async () => {
  const guard = createTransactionGuard();
  await assert.rejects(
    guard.execute(async () => {}, async () => "dato", () => { throw new Error("validador falló"); }),
    /validador falló/
  );
  assert.equal(guard.snapshot().uncertain, true);
});
