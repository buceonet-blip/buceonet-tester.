(function (root) {
  "use strict";

  function attach(device, onSample, onError) {
    if (!device || device.opened !== true) throw new Error("El mando debe estar conectado y abierto.");
    if (typeof device.addEventListener !== "function" ||
        typeof device.removeEventListener !== "function") {
      throw new TypeError("El dispositivo no admite eventos HID.");
    }
    const analysis = root.BuceonetSonyAnalysis;
    if (!analysis || typeof analysis.parseInputReport !== "function") {
      throw new Error("No está disponible el analizador USB de solo lectura.");
    }

    let active = true;
    let accepted = 0;
    const listener = event => {
      if (!active || event.device !== device) return;
      try {
        const sample = analysis.parseInputReport(event.reportId, event.data);
        if (!sample) return;
        accepted += 1;
        if (typeof onSample === "function") onSample(sample, {
          count: accepted,
          reportId: event.reportId
        });
      } catch (error) {
        if (typeof onError === "function") onError(error);
      }
    };

    device.addEventListener("inputreport", listener);
    return Object.freeze({
      get count() { return accepted; },
      stop() {
        if (!active) return;
        active = false;
        device.removeEventListener("inputreport", listener);
      }
    });
  }

  root.BuceonetSonyUsbObserver = Object.freeze({ attach });
})(typeof globalThis !== "undefined" ? globalThis : this);
