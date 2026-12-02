(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const supported = {
    0x05c4: { model: "DualShock 4 V1", kind: "ds4" },
    0x09cc: { model: "DualShock 4 V2", kind: "ds4" },
    0x0ce6: { model: "DualSense PS5", kind: "ds5" }
  };
  const state = {
    device: null, kind: null, model: null,
    centerActive: false, centerStep: 0,
    rangeActive: false, rangeStartedAt: 0,
    changesPending: false, busy: false
  };
  const corners = [
    "ESQUINA SUPERIOR IZQUIERDA",
    "ESQUINA SUPERIOR DERECHA",
    "ESQUINA INFERIOR IZQUIERDA",
    "ESQUINA INFERIOR DERECHA"
  ];
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

  function status(message, type = "") {
    const el = $("sonyStatus");
    el.textContent = message;
    el.className = "sony-status" + (type ? " " + type : "");
  }
  function setBusy(value) {
    state.busy = value;
    [
      "sonyConnect","sonyDisconnect","sonyCenterStart","sonyCenterSample",
      "sonyCenterFinish","sonyRangeStart","sonyRangeFinish","sonySave"
    ].forEach(id => { if ($(id)) $(id).disabled = value || $(id).dataset.locked === "true"; });
    refreshButtons();
  }
  function refreshButtons() {
    if (!state.device) {
      $("sonyDisconnect").disabled = true;
      $("sonyCenterStart").disabled = true;
      $("sonyRangeStart").disabled = true;
      $("sonySave").disabled = true;
      return;
    }
    $("sonyDisconnect").disabled = state.busy;
    $("sonyCenterStart").disabled = state.busy || state.centerActive || state.rangeActive;
    $("sonyCenterSample").disabled = state.busy || !state.centerActive;
    $("sonyCenterFinish").disabled = state.busy || !state.centerActive || state.centerStep !== 4;
    $("sonyRangeStart").disabled = state.busy || state.centerActive || state.rangeActive;
    $("sonyRangeFinish").disabled = state.busy || !state.rangeActive;
    $("sonySave").disabled = state.busy || !state.changesPending || state.centerActive || state.rangeActive;
  }
  function reportSize(device, reportId, fallback) {
    for (const collection of device.collections || []) {
      const report = (collection.featureReports || []).find(item => item.reportId === reportId);
      if (report && report.items && report.items.length) return report.items[0].reportCount || fallback;
    }
    return fallback;
  }
  // BLOQUEO DE SEGURIDAD: el protocolo aún no fue validado físicamente en mandos reales.
  // No enviar Feature Reports hasta completar auditoría y pruebas controladas.
  const CALIBRATION_PROTOCOL_VERIFIED = false;

  async function send(id, values) {
    if (!CALIBRATION_PROTOCOL_VERIFIED) {
      throw new Error("La calibración USB está en revisión técnica. No se enviaron comandos al mando.");
    }
    const length = reportSize(state.device, id, values.length);
    const data = new Uint8Array(length);
    data.set(values.slice(0, length));
    await state.device.sendFeatureReport(id, data);
  }
  async function receive(id) {
    return await state.device.receiveFeatureReport(id);
  }
  async function expectReport(id, expected) {
    const view = await receive(id);
    if (view.byteLength < 4 || view.getUint32(0, false) !== expected) {
      const actual = view.byteLength >= 4 ? "0x" + view.getUint32(0, false).toString(16) : "respuesta incompleta";
      throw new Error("El mando no confirmó la operación (" + actual + ").");
    }
    return view;
  }
  async function ds4BeginCenter() {
    await send(0x90, [1,1,1]); await wait(200);
    await expectReport(0x91, 0x91010101);
    await expectReport(0x92, 0x920101ff);
  }
  async function ds4SampleCenter() {
    await send(0x90, [3,1,1]); await wait(200);
    await expectReport(0x91, 0x91010101);
    await expectReport(0x92, 0x920101ff);
  }
  async function ds4EndCenter() {
    await send(0x90, [2,1,1]); await wait(200);
    await expectReport(0x91, 0x91010102);
    await expectReport(0x92, 0x92010101);
  }
  async function ds5BeginCenter() {
    await send(0x82, [1,1,1]); await expectReport(0x83, 0x83010101);
  }
  async function ds5SampleCenter() {
    await send(0x82, [3,1,1]); await expectReport(0x83, 0x83010101);
  }
  async function ds5EndCenter() {
    await send(0x82, [2,1,1]); await expectReport(0x83, 0x83010102);
  }
  async function beginRange() {
    if (state.kind === "ds4") {
      await send(0x90, [1,1,2]); await wait(200);
      await expectReport(0x91, 0x91010201);
      await expectReport(0x92, 0x920102ff);
    } else {
      await send(0x82, [1,1,2]); await expectReport(0x83, 0x83010201);
    }
  }
  async function endRange() {
    if (state.kind === "ds4") {
      await send(0x90, [2,1,2]); await wait(200);
      await expectReport(0x91, 0x91010202);
      await expectReport(0x92, 0x92010201);
    } else {
      await send(0x82, [2,1,2]); await expectReport(0x83, 0x83010202);
    }
  }
  async function queryNvStatus() {
    if (state.kind === "ds4") {
      await send(0x08, [0xff,0,12]);
      const data = await receive(0x11);
      const code = data.getUint8(1);
      return code === 1 ? "bloqueada" : code === 0 ? "desbloqueada" : "desconocida";
    }
    await send(0x80, [3,3]);
    const data = await receive(0x81);
    const code = data.getUint32(1, false);
    if (code === 0x03030201) return "bloqueada";
    if (code === 0x03030200) return "desbloqueada";
    if (code === 0x15010100) return "pendiente de reinicio";
    return "desconocida";
  }
  async function savePermanent() {
    let unlockAttempted = false;
    try {
      unlockAttempted = true;
      if (state.kind === "ds4") {
        await send(0xa0, [10,2,0x3e,0x71,0x7f,0x89]);
      } else {
        await send(0x80, [3,2,101,50,64,12]);
        await receive(0x81);
      }
    } finally {
      if (unlockAttempted) {
        if (state.kind === "ds4") {
          await send(0xa0, [10,1,0]);
        } else {
          await send(0x80, [3,1]);
          await receive(0x81);
        }
      }
    }
  }
  function showConnected(device) {
    const info = supported[device.productId];
    state.device = device;
    state.kind = info.kind;
    state.model = info.model;
    $("sonyCalibrationControls").hidden = false;
    $("sonyDeviceInfo").hidden = false;
    $("sonyDeviceInfo").textContent =
      "Mando reconocido: " + info.model + " · USB Sony (054C:" +
      device.productId.toString(16).padStart(4, "0").toUpperCase() + ").";
    $("sonyConnect").disabled = true;
    status("Mando Sony conectado. Podés elegir el procedimiento de calibración.", "good");
    refreshButtons();
  }
  async function connect() {
    if (!("hid" in navigator)) {
      status("Este navegador no admite WebHID. Abrí Buceonet Tester en Chrome o Edge desde una computadora.", "error");
      return;
    }
    try {
      const devices = await navigator.hid.requestDevice({
        filters: [
          { vendorId: 0x054c, productId: 0x05c4 },
          { vendorId: 0x054c, productId: 0x09cc },
          { vendorId: 0x054c, productId: 0x0ce6 }
        ]
      });
      if (!devices.length) return;
      const device = devices[0];
      if (!supported[device.productId]) throw new Error("Este modelo no está habilitado para calibración.");
      if (!device.opened) await device.open();
      showConnected(device);
    } catch (error) {
      if (error.name === "NotFoundError") return;
      status("No se pudo conectar: " + error.message, "error");
    }
  }
  async function disconnect() {
    if (state.centerActive || state.rangeActive) {
      status("Terminá el procedimiento activo antes de desconectar el mando.", "error");
      return;
    }
    try { if (state.device && state.device.opened) await state.device.close(); } catch (_) {}
    state.device = null; state.kind = null; state.model = null; state.changesPending = false;
    state.centerActive = false; state.rangeActive = false;
    $("sonyCalibrationControls").hidden = true;
    $("sonyDeviceInfo").hidden = true;
    $("sonyConnect").disabled = false;
    status("Mando desconectado.");
    refreshButtons();
  }
  async function startCenter() {
    if (!state.device || state.busy || state.centerActive || state.rangeActive) return;
    const accepted = window.confirm(
      "ATENCIÓN: la calibración modifica datos internos de los analógicos. " +
      "Es tu responsabilidad. Conectá el mando por USB, no lo desconectes y seguí los cuatro pasos. ¿Aceptás comenzar?"
    );
    if (!accepted) return;
    setBusy(true);
    try {
      await (state.kind === "ds4" ? ds4BeginCenter() : ds5BeginCenter());
      state.centerActive = true; state.centerStep = 0;
      $("sonyCenterProgress").textContent = "Preparado. " + corners[0] + ": mové ambos sticks hasta esa esquina, soltálos y tomá la muestra.";
      status("Centrado iniciado. No desconectes el mando ni cierres la página.", "good");
    } catch (error) {
      state.centerActive = false;
      status("No se pudo iniciar el centrado: " + error.message, "error");
    } finally { setBusy(false); }
  }
  async function takeCenterSample() {
    if (!state.centerActive || state.busy || state.centerStep >= 4) return;
    setBusy(true);
    try {
      await (state.kind === "ds4" ? ds4SampleCenter() : ds5SampleCenter());
      state.centerStep++;
      if (state.centerStep < 4) {
        $("sonyCenterProgress").textContent = "Muestra " + state.centerStep + "/4 completada. Ahora: " + corners[state.centerStep] + ". Mové ambos sticks, soltálos y tomá la siguiente muestra.";
      } else {
        $("sonyCenterProgress").textContent = "Las cuatro posiciones fueron muestreadas. Presioná Finalizar centrado.";
      }
    } catch (error) {
      status("Falló la muestra: " + error.message + " No desconectes el mando.", "error");
    } finally { setBusy(false); }
  }
  async function finishCenter() {
    if (!state.centerActive || state.centerStep !== 4 || state.busy) return;
    setBusy(true);
    try {
      await (state.kind === "ds4" ? ds4EndCenter() : ds5EndCenter());
      state.centerActive = false; state.changesPending = true;
      $("sonyCenterProgress").textContent = "Centrado finalizado. Los cambios todavía no se guardaron permanentemente.";
      status("Centrado completado. Probá los analógicos antes de decidir si guardás.", "good");
    } catch (error) {
      status("No se pudo finalizar el centrado: " + error.message, "error");
    } finally { setBusy(false); }
  }
  async function startRange() {
    if (!state.device || state.busy || state.centerActive || state.rangeActive) return;
    const accepted = window.confirm(
      "La calibración de recorrido registra los extremos físicos de ambos sticks. " +
      "Gir á lentamente al menos dos vueltas en cada sentido. ¿Aceptás comenzar?"
    );
    if (!accepted) return;
    setBusy(true);
    try {
      await beginRange();
      state.rangeActive = true; state.rangeStartedAt = Date.now();
      $("sonyRangeProgress").textContent = "En curso. Girá ambos sticks lentamente por todo el borde, en ambos sentidos.";
      status("Recorrido en curso. No desconectes el mando.", "good");
    } catch (error) {
      state.rangeActive = false;
      status("No se pudo iniciar el recorrido: " + error.message, "error");
    } finally { setBusy(false); }
  }
  async function finishRange() {
    if (!state.rangeActive || state.busy) return;
    const elapsed = Date.now() - state.rangeStartedAt;
    if (elapsed < 15000) {
      status("Dejá que el mando registre al menos 15 segundos de recorrido antes de finalizar.", "error");
      return;
    }
    if (!window.confirm("¿Terminaste de recorrer todo el borde de ambos sticks, en los dos sentidos?")) return;
    setBusy(true);
    try {
      await endRange();
      state.rangeActive = false; state.changesPending = true;
      $("sonyRangeProgress").textContent = "Recorrido finalizado. Los cambios todavía no se guardaron permanentemente.";
      status("Recorrido completado. Probá los analógicos antes de decidir si guardás.", "good");
    } catch (error) {
      status("No se pudo finalizar el recorrido: " + error.message, "error");
    } finally { setBusy(false); }
  }
  async function save() {
    if (!state.device || !state.changesPending || state.busy) return;
    const accepted = window.confirm(
      "Vas a guardar permanentemente la calibración en la memoria del mando. " +
      "No existe una restauración automática de los valores anteriores desde Buceonet Tester. " +
      "Hacelo solo si ya comprobaste que el resultado es correcto. ¿Querés continuar?"
    );
    if (!accepted) return;
    setBusy(true);
    try {
      const before = await queryNvStatus();
      if (before !== "bloqueada") {
        throw new Error("El estado de protección de memoria no es seguro (" + before + "). No se guardó nada.");
      }
      await savePermanent();
      const after = await queryNvStatus();
      if (after !== "bloqueada") throw new Error("No se pudo confirmar el bloqueo posterior. Estado: " + after + ".");
      state.changesPending = false;
      status("Guardado completado y memoria nuevamente bloqueada.", "good");
    } catch (error) {
      status("No se confirmó el guardado: " + error.message, "error");
    } finally { setBusy(false); }
  }


  if ("hid" in navigator) {
    navigator.hid.addEventListener("disconnect", event => {
      if (event.device === state.device) {
        state.device = null;
        state.kind = null;
        state.model = null;
        state.centerActive = false;
        state.rangeActive = false;
        state.changesPending = false;
        $("sonyCalibrationControls").hidden = true;
        $("sonyDeviceInfo").hidden = true;
        $("sonyConnect").disabled = false;
        status("El mando se desconectó del USB. No se pudo completar el procedimiento interrumpido.", "error");
        refreshButtons();
      }
    });
  }

  $("sonyConnect").addEventListener("click", connect);
  $("sonyDisconnect").addEventListener("click", disconnect);
  $("sonyCenterStart").addEventListener("click", startCenter);
  $("sonyCenterSample").addEventListener("click", takeCenterSample);
  $("sonyCenterFinish").addEventListener("click", finishCenter);
  $("sonyRangeStart").addEventListener("click", startRange);
  $("sonyRangeFinish").addEventListener("click", finishRange);
  $("sonySave").addEventListener("click", save);
  if (!("hid" in navigator)) {
    $("sonyConnect").title = "Requiere Chrome o Edge en computadora";
  }
  refreshButtons();
})();