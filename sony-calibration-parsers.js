"use strict";

// Analizadores puros de respuestas Sony. No acceden a WebHID ni envían comandos.
(function (root) {
  const DS4_EXPECTED = Object.freeze({
    centerBegin: Object.freeze({ r91: 0x91010101, r92: 0x920101ff }),
    centerSample: Object.freeze({ r91: 0x91010101, r92: 0x920101ff }),
    centerEnd: Object.freeze({ r91: 0x91010102, r92: 0x92010101 }),
    rangeBegin: Object.freeze({ r91: 0x91010201, r92: 0x920102ff }),
    rangeEnd: Object.freeze({ r91: 0x91010202, r92: 0x92010201 })
  });

  const DS5_EXPECTED = Object.freeze({
    centerBegin: 0x83010101,
    centerSample: 0x83010101,
    centerEnd: 0x83010102,
    rangeBegin: 0x83010201,
    rangeEnd: 0x83010202
  });

  function viewOf(data) {
    if (data instanceof DataView) return data;
    if (data instanceof ArrayBuffer) return new DataView(data);
    if (ArrayBuffer.isView(data)) {
      return new DataView(data.buffer, data.byteOffset, data.byteLength);
    }
    throw new TypeError("La respuesta debe ser un DataView o un buffer binario.");
  }

  function word32(data) {
    const view = viewOf(data);
    if (view.byteLength !== 4) {
      throw new RangeError("La respuesta DS4 debe contener exactamente cuatro bytes.");
    }
    return view.getUint32(0, false);
  }

  function parseDs4CalibrationReply(reportId, data, operation) {
    const expected = DS4_EXPECTED[operation];
    if (!expected) throw new RangeError("Operación DS4 desconocida.");
    if (reportId !== 0x91 && reportId !== 0x92) {
      throw new RangeError("Report ID DS4 inesperado.");
    }
    const actual = word32(data);
    const key = reportId === 0x91 ? "r91" : "r92";
    const matches = actual === expected[key];
    return Object.freeze({
      family: "DS4",
      operation,
      reportId,
      actual,
      expected: expected[key],
      ok: matches,
      reason: matches ? null : "unexpected-value"
    });
  }

  function parseDs4CalibrationPair(reply91, reply92, operation) {
    const first = parseDs4CalibrationReply(0x91, reply91, operation);
    const second = parseDs4CalibrationReply(0x92, reply92, operation);
    return Object.freeze({
      family: "DS4",
      operation,
      ok: first.ok && second.ok,
      replies: Object.freeze([first, second]),
      reason: first.ok && second.ok ? null : "unexpected-value"
    });
  }

  function parseDs5CalibrationReply(reportId, data, operation) {
    const expected = DS5_EXPECTED[operation];
    if (expected === undefined) throw new RangeError("Operación DualSense desconocida.");
    if (reportId !== 0x83) throw new RangeError("Report ID DualSense inesperado.");
    const view = viewOf(data);
    if (view.byteLength < 4) {
      throw new RangeError("La respuesta DualSense debe contener al menos cuatro bytes.");
    }
    const actual = view.getUint32(0, false);
    const code = view.getUint8(3);
    const matches = actual === expected;
    const rejectedBegin = operation === "centerBegin" && actual === 0x83000000;
    return Object.freeze({
      family: "DualSense",
      operation,
      reportId,
      actual,
      expected,
      code,
      ok: matches,
      rejected: rejectedBegin,
      reason: matches ? null : (rejectedBegin ? "session-already-open" : "unexpected-value")
    });
  }

  const api = Object.freeze({
    parseDs4CalibrationReply,
    parseDs4CalibrationPair,
    parseDs5CalibrationReply
  });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.BuceonetSonyCalibrationParsers = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
