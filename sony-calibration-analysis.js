(function (root) {
  "use strict";

  // Análisis local de señales USB Sony. Este módulo es de solo lectura:
  // no contiene sendFeatureReport, receiveFeatureReport ni comandos NVS.
  const AXES = ["lx", "ly", "rx", "ry"];

  function byteAt(data, index) {
    if (data && typeof data.getUint8 === "function") return data.getUint8(index);
    if (data && typeof data[index] === "number") return data[index];
    throw new TypeError("Datos HID inválidos");
  }

  function parseInputReport(reportId, data) {
    if (reportId !== 0x01 || !data || data.byteLength < 4) return null;
    const n = value => (value - 127.5) / 127.5;
    const sample = {
      lx: n(byteAt(data, 0)),
      ly: n(byteAt(data, 1)),
      rx: n(byteAt(data, 2)),
      ry: n(byteAt(data, 3))
    };
    return AXES.every(key => Number.isFinite(sample[key])) ? sample : null;
  }

  function median(values) {
    if (!values.length) return null;
    const sorted = values.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  function percentile95(values) {
    if (!values.length) return null;
    const sorted = values.slice().sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)];
  }

  function summarizeRest(samples) {
    if (!Array.isArray(samples) || samples.length < 20) {
      return { valid: false, reason: "Se necesitan al menos 20 muestras USB." };
    }
    const center = {};
    for (const axis of AXES) center[axis] = median(samples.map(s => s[axis]));
    const leftNoise = [];
    const rightNoise = [];
    for (const s of samples) {
      leftNoise.push(Math.hypot(s.lx - center.lx, s.ly - center.ly) * 100);
      rightNoise.push(Math.hypot(s.rx - center.rx, s.ry - center.ry) * 100);
    }
    const leftOffset = Math.hypot(center.lx, center.ly) * 100;
    const rightOffset = Math.hypot(center.rx, center.ry) * 100;
    return {
      valid: true,
      sampleCount: samples.length,
      left: { x: center.lx, y: center.ly, offsetPercent: leftOffset, noise95Percent: percentile95(leftNoise) },
      right: { x: center.rx, y: center.ry, offsetPercent: rightOffset, noise95Percent: percentile95(rightNoise) }
    };
  }

  function makeStickTracker(binCount) {
    return {
      bins: new Array(binCount).fill(0),
      minX: 0, maxX: 0, minY: 0, maxY: 0,
      previousAngle: null, previousRadius: 0,
      direction: 0, unwrapped: 0, extreme: 0,
      positiveTravel: 0, negativeTravel: 0, reversals: 0,
      maxRadius: 0
    };
  }

  function wrapAngle(angle) {
    let delta = (angle + Math.PI) % (2 * Math.PI);
    if (delta < 0) delta += 2 * Math.PI;
    return delta - Math.PI;
  }

  function pushStick(t, x, y) {
    t.minX = Math.min(t.minX, x);
    t.maxX = Math.max(t.maxX, x);
    t.minY = Math.min(t.minY, y);
    t.maxY = Math.max(t.maxY, y);

    const radius = Math.hypot(x, y);
    const angle = Math.atan2(y, x);
    t.maxRadius = Math.max(t.maxRadius, radius);
    const bin = Math.floor(((angle + Math.PI) / (2 * Math.PI)) * t.bins.length) % t.bins.length;
    t.bins[bin] = Math.max(t.bins[bin], radius);

    if (radius < 0.5) {
      t.previousAngle = null;
      t.previousRadius = radius;
      return;
    }
    if (t.previousAngle === null) {
      t.previousAngle = angle;
      t.unwrapped = angle;
      t.extreme = angle;
      return;
    }

    const delta = wrapAngle(angle - t.previousAngle);
    t.previousAngle = angle;
    if (Math.abs(delta) > (3 * Math.PI / 4)) {
      t.unwrapped = angle;
      t.extreme = angle;
      return;
    }

    t.unwrapped += delta;
    if (t.direction === 0) {
      if (Math.abs(t.unwrapped - t.extreme) >= Math.PI / 6) {
        t.direction = t.unwrapped > t.extreme ? 1 : -1;
        const distance = Math.abs(t.unwrapped - t.extreme);
        if (t.direction > 0) t.positiveTravel += distance;
        else t.negativeTravel += distance;
        t.extreme = t.unwrapped;
      }
      return;
    }

    const advance = (t.unwrapped - t.extreme) * t.direction;
    if (advance > 0) {
      if (t.direction > 0) t.positiveTravel += advance;
      else t.negativeTravel += advance;
      t.extreme = t.unwrapped;
    } else if (-advance >= Math.PI / 6) {
      t.direction *= -1;
      t.reversals += 1;
      if (t.direction > 0) t.positiveTravel += -advance;
      else t.negativeTravel += -advance;
      t.extreme = t.unwrapped;
    }
  }

  function stickResult(t) {
    const peak = Math.min(1, Math.max(...t.bins));
    const threshold = Math.max(0.6, peak * 0.88);
    const coverage = t.bins.filter(r => r >= threshold).length / t.bins.length;
    const totalTurns = (t.positiveTravel + t.negativeTravel) / (2 * Math.PI);
    const reverseTurns = Math.min(t.positiveTravel, t.negativeTravel) / (2 * Math.PI);
    return {
      coveragePercent: coverage * 100,
      maxRadius: t.maxRadius,
      extents: {
        left: -t.minX, right: t.maxX, up: -t.minY, down: t.maxY
      },
      turns: totalTurns,
      reverseTurns,
      directionReversals: t.reversals,
      sectorsReached: t.bins.filter(r => r >= threshold).length,
      sectorsTotal: t.bins.length
    };
  }

  function createRangeAnalyzer(options) {
    const bins = options && Number.isInteger(options.bins) ? Math.max(12, Math.min(72, options.bins)) : 36;
    const left = makeStickTracker(bins);
    const right = makeStickTracker(bins);
    let sampleCount = 0;
    return Object.freeze({
      push(sample) {
        if (!sample || !AXES.every(k => Number.isFinite(sample[k]))) return false;
        pushStick(left, sample.lx, sample.ly);
        pushStick(right, sample.rx, sample.ry);
        sampleCount += 1;
        return true;
      },
      snapshot() {
        return {
          sampleCount,
          left: stickResult(left),
          right: stickResult(right)
        };
      }
    });
  }

  const api = Object.freeze({ parseInputReport, summarizeRest, createRangeAnalyzer });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.BuceonetSonyAnalysis = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
