(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const allowed = {
    0x05c4: "DualShock 4 V1",
    0x09cc: "DualShock 4 V2",
    0x0ce6: "DualSense PS5"
  };
  let device = null;
  let observer = null;
  let restActive = false;
  let restSamples = [];
  let rangeAnalyzer = null;
  let rangeActive = false;
  let disconnectHandler = null;

  function setStatus(message, kind) {
    const el = $("sonyReadStatus");
    if (!el) return;
    el.textContent = message;
    el.className = "sony-status" + (kind ? " " + kind : "");
  }
  function setConnectedUI(connected) {
    $("sonyReadConnect").disabled = connected;
    $("sonyReadDisconnect").disabled = !connected;
    $("sonyReadLive").hidden = !connected;
    $("sonyRestStart").disabled = !connected || restActive;
    $("sonyRangeReadStart").disabled = !connected || rangeActive;
    $("sonyRangeReadFinish").disabled = !connected || !rangeActive;
  }
  function fmt(value) { return (value >= 0 ? "+" : "") + value.toFixed(3); }

  function renderSample(sample, meta) {
    $("sonyLX").textContent = fmt(sample.lx);
    $("sonyLY").textContent = fmt(sample.ly);
    $("sonyRX").textContent = fmt(sample.rx);
    $("sonyRY").textContent = fmt(sample.ry);
    $("sonyReportCount").textContent = String(meta.count);
    if (restActive) restSamples.push(sample);
    if (rangeActive && rangeAnalyzer) rangeAnalyzer.push(sample);
  }

  function finishRest() {
    restActive = false;
    $("sonyRestStart").disabled = !device;
    const result = window.BuceonetSonyAnalysis.summarizeRest(restSamples);
    if (!result.valid) {
      $("sonyRestResult").textContent = result.reason;
      return;
    }
    $("sonyRestResult").textContent =
      "Izquierdo: desvío " + result.left.offsetPercent.toFixed(2) +
      "% · ruido " + result.left.noise95Percent.toFixed(2) +
      "%. Derecho: desvío " + result.right.offsetPercent.toFixed(2) +
      "% · ruido " + result.right.noise95Percent.toFixed(2) +
      "%. Muestras: " + result.sampleCount + ".";
  }

  async function connect() {
    if (!navigator.hid) {
      setStatus("WebHID no está disponible. Abrí esta página en Chrome o Edge desde una computadora.", "error");
      return;
    }
    try {
      const devices = await navigator.hid.requestDevice({
        filters: [
          {vendorId:0x054c, productId:0x05c4},
          {vendorId:0x054c, productId:0x09cc},
          {vendorId:0x054c, productId:0x0ce6}
        ]
      });
      if (!devices.length) return;
      const selected = devices[0];
      if (!allowed[selected.productId]) throw new Error("Modelo no habilitado para esta lectura.");
      if (!selected.opened) await selected.open();
      device = selected;
      observer = window.BuceonetSonyUsbObserver.attach(device, renderSample, error => {
        setStatus("Error al leer un reporte USB: " + error.message, "error");
      });
      $("sonyReadDevice").hidden = false;
      $("sonyReadDevice").textContent = "Conectado: " + allowed[device.productId] +
        " · USB Sony 054C:" + device.productId.toString(16).padStart(4,"0").toUpperCase() +
        ". Lectura solamente.";
      $("sonyRestResult").textContent = "Todavía no hay medición.";
      $("sonyRangeResult").textContent = "Recorrido pendiente.";
      setConnectedUI(true);
      setStatus("Mando conectado. Mové los sticks para comprobar que llegan datos USB.", "good");
      disconnectHandler = event => {
        if (event.device !== device) return;
        stopReading("El mando se desconectó. La lectura se detuvo; no se modificó su calibración.", "error");
      };
      navigator.hid.addEventListener("disconnect", disconnectHandler);
    } catch (error) {
      if (error.name === "NotFoundError") return;
      setStatus("No se pudo iniciar la lectura: " + error.message, "error");
    }
  }

  function stopReading(message, kind) {
    if (observer) observer.stop();
    observer = null;
    if (navigator.hid && disconnectHandler) navigator.hid.removeEventListener("disconnect", disconnectHandler);
    disconnectHandler = null;
    restActive = false;
    restSamples = [];
    rangeActive = false;
    rangeAnalyzer = null;
    if (device && device.opened) device.close().catch(() => {});
    device = null;
    $("sonyReadDevice").hidden = true;
    setConnectedUI(false);
    setStatus(message || "Lectura detenida.", kind || "");
  }

  $("sonyReadConnect").addEventListener("click", connect);
  $("sonyReadDisconnect").addEventListener("click", () => {
    if (rangeActive) {
      setStatus("Finalizá primero la lectura del recorrido.", "error");
      return;
    }
    stopReading("Mando desconectado. No se envió ninguna orden de calibración.");
  });
  $("sonyRestStart").addEventListener("click", () => {
    if (!device || restActive) return;
    restSamples = [];
    restActive = true;
    $("sonyRestStart").disabled = true;
    $("sonyRestResult").textContent = "Midiendo cinco segundos: no toques los sticks…";
    window.setTimeout(() => {
      if (restActive) finishRest();
    }, 5000);
  });
  $("sonyRangeReadStart").addEventListener("click", () => {
    if (!device || rangeActive) return;
    rangeAnalyzer = window.BuceonetSonyAnalysis.createRangeAnalyzer({bins:36});
    rangeActive = true;
    $("sonyRangeReadStart").disabled = true;
    $("sonyRangeReadFinish").disabled = false;
    $("sonyRangeResult").textContent = "Leyendo el recorrido. Girá ambos sticks por todo el borde.";
  });
  $("sonyRangeReadFinish").addEventListener("click", () => {
    if (!rangeActive || !rangeAnalyzer) return;
    const result = rangeAnalyzer.snapshot();
    rangeActive = false;
    rangeAnalyzer = null;
    $("sonyRangeReadStart").disabled = !device;
    $("sonyRangeReadFinish").disabled = true;
    const describe = (name, stick) => name + ": cobertura " +
      stick.coveragePercent.toFixed(0) + "% · recorrido " +
      stick.turns.toFixed(1) + " vueltas · sectores " +
      stick.sectorsReached + "/" + stick.sectorsTotal;
    $("sonyRangeResult").textContent = "Muestras: " + result.sampleCount +
      ". " + describe("Izquierdo", result.left) + ". " +
      describe("Derecho", result.right) + ". Resultado orientativo de lectura, no calibración.";
  });
})();
