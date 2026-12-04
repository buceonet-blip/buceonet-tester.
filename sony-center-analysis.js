(function (root) {
  "use strict";
  const DEFAULTS = Object.freeze({ minSamples: 120, maxSamples: 2000, centerTolerance: 0.08, maxAxisNoise: 0.035 });
  const AXES = ["lx", "ly", "rx", "ry"];
  function percentile(sorted, fraction) {
    if (!sorted.length) return null;
    const position = (sorted.length - 1) * fraction;
    const lower = Math.floor(position), upper = Math.ceil(position);
    if (lower === upper) return sorted[lower];
    const weight = position - lower;
    return sorted[lower] * (1 - weight) + sorted[upper] * weight;
  }
  function axisStats(values) {
    const sorted = values.slice().sort((a, b) => a - b);
    const p05 = percentile(sorted, 0.05), p95 = percentile(sorted, 0.95);
    return { median: percentile(sorted, 0.5), noise: p95 - p05 };
  }
  function evaluateStick(buffer, options) {
    const count = buffer.x.length;
    if (count < options.minSamples) return {
      status: "insufficient", sampleCount: count, enoughSamples: false,
      center: null, offset: null, axisNoise: null, maxAxisNoise: null
    };
    const x = axisStats(buffer.x), y = axisStats(buffer.y);
    const offset = Math.hypot(x.median, y.median);
    const maxAxisNoise = Math.max(x.noise, y.noise);
    const status = maxAxisNoise > options.maxAxisNoise ? "noisy"
      : offset > options.centerTolerance ? "displaced" : "centered";
    return {
      status, sampleCount: count, enoughSamples: true,
      center: { x: x.median, y: y.median }, offset,
      axisNoise: { x: x.noise, y: y.noise }, maxAxisNoise
    };
  }
  function createCenterAnalyzer(options) {
    const settings = Object.assign({}, DEFAULTS, options || {});
    if (!Number.isInteger(settings.minSamples) || settings.minSamples < 1)
      throw new RangeError("minSamples debe ser un entero positivo");
    if (!Number.isInteger(settings.maxSamples) || settings.maxSamples < settings.minSamples)
      throw new RangeError("maxSamples debe ser un entero mayor o igual a minSamples");
    if (!Number.isFinite(settings.centerTolerance) || settings.centerTolerance < 0 ||
        !Number.isFinite(settings.maxAxisNoise) || settings.maxAxisNoise < 0)
      throw new RangeError("Los umbrales deben ser números finitos no negativos");
    const left = { x: [], y: [] }, right = { x: [], y: [] };
    function append(buffer, x, y) {
      buffer.x.push(x); buffer.y.push(y);
      if (buffer.x.length > settings.maxSamples) { buffer.x.shift(); buffer.y.shift(); }
    }
    return Object.freeze({
      push(sample) {
        if (!sample || !AXES.every(key => Number.isFinite(sample[key]) && sample[key] >= -1 && sample[key] <= 1)) return false;
        append(left, sample.lx, sample.ly); append(right, sample.rx, sample.ry);
        return true;
      },
      snapshot() {
        const l = evaluateStick(left, settings), r = evaluateStick(right, settings);
        return { sampleCount: Math.min(left.x.length, right.x.length), left: l, right: r, complete: l.enoughSamples && r.enoughSamples };
      },
      reset() {
        left.x.length = 0; left.y.length = 0; right.x.length = 0; right.y.length = 0;
      }
    });
  }
  const api = Object.freeze({ createCenterAnalyzer });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.BuceonetSonyCenterAnalysis = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
