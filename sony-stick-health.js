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

  function validSample(sample) {
    return !!sample && ["lx", "ly", "rx", "ry"].every(key =>
      Number.isFinite(sample[key]) && sample[key] >= -1 && sample[key] <= 1);
  }

  function createStickHealthAnalyzer(options) {
    const settings = options || {};
    const { center, range } = dependencies();
    let centerAnalyzer;
    let rangeAnalyzer;
    let centerSampleCount = 0;
    let rangeSampleCount = 0;

    function createPair() {
      centerAnalyzer = center.createCenterAnalyzer(settings.center);
      rangeAnalyzer = range.createRangeAnalyzer(settings.range);
      centerSampleCount = 0;
      rangeSampleCount = 0;
    }
    createPair();

    return Object.freeze({
      pushCenter(sample) {
        if (!validSample(sample) || !centerAnalyzer.push(sample)) return false;
        centerSampleCount += 1;
        return true;
      },
      pushRange(sample) {
        if (!validSample(sample) || !rangeAnalyzer.push(sample)) return false;
        rangeSampleCount += 1;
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
          centerSampleCount,
          rangeSampleCount,
          left, right,
          complete: left.complete && right.complete,
          note: "Evaluación orientativa: el centro y el recorrido se capturan en fases separadas. No calibra ni certifica especificaciones oficiales de Sony."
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
