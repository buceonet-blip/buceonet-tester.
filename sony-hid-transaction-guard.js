(function (root) {
  "use strict";

  // Coordinador genérico de transacciones HID. No conoce dispositivos,
  // no solicita permisos y no envía reportes por sí mismo.
  function createTransactionGuard(options) {
    const defaultTimeoutMs = options && Number.isFinite(options.timeoutMs)
      ? Math.max(1, options.timeoutMs)
      : 1500;
    let tail = Promise.resolve();
    let pending = 0;
    let uncertain = false;
    let reason = "";

    function execute(send, receive, validate, timeoutMs) {
      if (typeof send !== "function" || typeof receive !== "function" ||
          typeof validate !== "function") {
        return Promise.reject(new TypeError("La transacción requiere enviar, recibir y validar."));
      }
      const limit = Number.isFinite(timeoutMs) ? Math.max(1, timeoutMs) : defaultTimeoutMs;
      pending += 1;

      const task = tail.then(async () => {
        if (uncertain) {
          throw new Error("Sesión HID bloqueada: reiniciá físicamente el mando antes de continuar.");
        }

        let sendAttempted = false;
        try {
          // Desde este punto el comando podría llegar al mando incluso si
          // la promesa de envío falla: cualquier error bloquea la sesión.
          sendAttempted = true;
          await send();

          let timer;
          const timeout = new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error("Tiempo de espera agotado esperando la respuesta HID.")), limit);
          });
          let response;
          try {
            response = await Promise.race([Promise.resolve().then(receive), timeout]);
          } finally {
            clearTimeout(timer);
          }

          if (validate(response) !== true) {
            throw new Error("La respuesta HID no coincide con la operación solicitada.");
          }
          return response;
        } catch (error) {
          if (sendAttempted) {
            uncertain = true;
            reason = error && error.message ? error.message : "Fallo durante la transacción HID.";
          }
          throw error;
        }
      });

      tail = task.catch(() => {});
      return task.finally(() => { pending -= 1; });
    }

    function recoverAfterPhysicalRestart() {
      if (pending !== 0) {
        throw new Error("No se puede recuperar mientras haya transacciones pendientes.");
      }
      if (!uncertain) return false;
      uncertain = false;
      reason = "";
      return true;
    }

    function snapshot() {
      return Object.freeze({ uncertain, reason, pending });
    }

    return Object.freeze({ execute, recoverAfterPhysicalRestart, snapshot });
  }

  const api = Object.freeze({ createTransactionGuard });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.BuceonetSonyHidGuard = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
