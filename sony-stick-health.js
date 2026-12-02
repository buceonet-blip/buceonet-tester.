(function (root) {
  "use strict";

  function dependencies() {
    const center = typeof module !== "undefined" && module.exports
      ? require("./sony-center-analysis.js")
      : root.BuceonetSonyCenterAnalysis;
    const range = typeof module !== "undefined" && module.exports
      ? require("./sony-range-analysis.js")
      : root.BuceonetSonyRangeAnalysis;
    if (!center || !range) throw new Error("Faltan los analizadores Sony de centro o recorrido");
    return { center, range };
  }

  function createStickHealthAnalyzer(options) {
    const settings = options || {};
    const { center, range } = dependencies();
    let centerAnalyzer;
    let rangeAnalyzer;

    function createPair() {
      centerAnalyzer = center.createCenterAnalyzer(settings.center);
      rangeAnalyzer = range.createRangeAnalyzer(settings.range);
    }
    createPair();

    return Object.freeze({
      push(sample) {
        const accepted = centerAnalyzer.push(sample);
        if (!accepted) return false;
        const rangeAccepted = rangeAnalyzer.push(sample);
        if (!rangeAccepted) throw new Error("Los analizadores discrepan sobre la validez de la muestra");
        return true;
      },
      snapshot() {
        const centerResult = centerAnalyzer.snapshot();
        const rangeResult = rangeAnalyzer.snapshot();
        function combine(centerStick, rangeStick) {
          let status = "insufficient";
          if (centerStick.enoughSamples && rangeStick.enoughSamples) {
            if (centerStick.status === "noisy") status = "noisy";
            else if (centerStick.status === "displaced") status = "displaced";
            else if (!rangeStick.complete) status = "range_incomplete";
            else status = "ready";
          }
          return { status, center: centerStick, range: rangeStick,
            complete: status === "ready" };
        }
        const left = combine(centerResult.left, rangeResult.left);
        const right = combine(centerResult.right, rangeResult.right);
        return {
          sampleCount: Math.min(centerResult.sampleCount, rangeResult.sampleCount),
          left, right,
          complete: left.complete && right.complete,
          note: "Evaluación orientativa de señales; no calibra ni confirma especificaciones oficiales de Sony."
        };
      },
      reset() {
        createPair();
      }
    });
  }

  const api = Object.freeze({ createStickHealthAnalyzer });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.BuceonetSonyStickHealth = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
