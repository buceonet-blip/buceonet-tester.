(function (root) {
  "use strict";

  const TAU = Math.PI * 2;
  const AXES = ["lx", "ly", "rx", "ry"];
  const DEFAULTS = Object.freeze({
    bins: 36,
    minExtent: 0.5,
    minCoverage: 0.9,
    okRadius: 0.6,
    relativeThreshold: 0.88,
    directionFraction: 0.9,
    trackRadius: 0.5,
    minTurns: 2,
    minReverseTurns: 0.5,
    minSamples: 120,
    hysteresis: Math.PI / 6,
    maxStep: 3 * Math.PI / 4,
    fillMaxStep: Math.PI / 6
  });

  function wrap(angle) {
    let value = (angle + Math.PI) % TAU;
    if (value < 0) value += TAU;
    return value - Math.PI;
  }

  function binOf(angle, count) {
    return Math.floor(((angle + Math.PI) / TAU) * count) % count;
  }

  function validateOptions(options) {
    const p = Object.assign({}, DEFAULTS, options || {});
    if (!Number.isInteger(p.bins) || p.bins < 12 || p.bins > 72)
      throw new RangeError("bins debe ser un entero entre 12 y 72");
    for (const key of ["minExtent", "okRadius", "trackRadius"]) {
      if (!Number.isFinite(p[key]) || p[key] < 0 || p[key] > 1)
        throw new RangeError(key + " debe estar entre 0 y 1");
    }
    for (const key of ["minCoverage", "relativeThreshold", "directionFraction"]) {
      if (!Number.isFinite(p[key]) || p[key] < 0 || p[key] > 1)
        throw new RangeError(key + " debe estar entre 0 y 1");
    }
    for (const key of ["minTurns", "minReverseTurns"]) {
      if (!Number.isFinite(p[key]) || p[key] < 0)
        throw new RangeError(key + " debe ser un número no negativo");
    }
    if (!Number.isInteger(p.minSamples) || p.minSamples < 1)
      throw new RangeError("minSamples debe ser un entero positivo");
    if (!Number.isFinite(p.hysteresis) || p.hysteresis <= 0 || p.hysteresis >= Math.PI)
      throw new RangeError("hysteresis debe estar entre 0 y pi");
    for (const key of ["maxStep", "fillMaxStep"]) {
      if (!Number.isFinite(p[key]) || p[key] <= 0 || p[key] > Math.PI)
        throw new RangeError(key + " debe estar entre 0 y pi");
    }
    return p;
  }

  function createStickRange(options) {
    const p = validateOptions(options);
    return {
      options: p,
      bins: new Array(p.bins).fill(0),
      minX: 0, maxX: 0, minY: 0, maxY: 0,
      last: null,
      theta: null,
      direction: 0,
      anchor: null,
      extreme: null,
      positiveTravel: 0,
      negativeTravel: 0,
      reversals: 0,
      sampleCount: 0
    };
  }

  function trackTurns(state, angle, radius) {
    const p = state.options;
    if (radius < p.trackRadius) {
      state.theta = null;
      return;
    }
    if (state.theta === null) {
      state.theta = angle;
      if (state.direction === 0) state.anchor = angle;
      else state.extreme = angle;
      return;
    }
    const delta = wrap(angle - state.theta);
    if (Math.abs(delta) > p.maxStep) {
      state.theta = angle;
      if (state.direction === 0) state.anchor = angle;
      else state.extreme = angle;
      return;
    }
    const theta = state.theta + delta;
    state.theta = theta;
    if (state.direction === 0) {
      const moved = theta - state.anchor;
      if (Math.abs(moved) >= p.hysteresis) {
        state.direction = moved > 0 ? 1 : -1;
        if (state.direction > 0) state.positiveTravel += Math.abs(moved);
        else state.negativeTravel += Math.abs(moved);
        state.extreme = theta;
      }
      return;
    }
    const ahead = (theta - state.extreme) * state.direction;
    if (ahead > 0) {
      if (state.direction > 0) state.positiveTravel += ahead;
      else state.negativeTravel += ahead;
      state.extreme = theta;
    } else if (-ahead >= p.hysteresis) {
      state.direction *= -1;
      state.reversals += 1;
      if (state.direction > 0) state.positiveTravel += -ahead;
      else state.negativeTravel += -ahead;
      state.extreme = theta;
    }
  }

  function pushStick(state, x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    const p = state.options;
    state.minX = Math.min(state.minX, x);
    state.maxX = Math.max(state.maxX, x);
    state.minY = Math.min(state.minY, y);
    state.maxY = Math.max(state.maxY, y);

    const radius = Math.hypot(x, y);
    const angle = Math.atan2(y, x);
    const currentBin = binOf(angle, p.bins);
    state.bins[currentBin] = Math.max(state.bins[currentBin], radius);

    if (state.last && state.last.radius > 0 && radius > 0) {
      const delta = wrap(angle - state.last.angle);
      if (Math.abs(delta) <= p.fillMaxStep) {
        const chordRadius = Math.min(radius, state.last.radius) * Math.cos(delta / 2);
        const from = binOf(state.last.angle, p.bins);
        const to = currentBin;
        const clockwise = (to - from + p.bins) % p.bins;
        const counter = (from - to + p.bins) % p.bins;
        const steps = Math.min(clockwise, counter);
        const sign = delta >= 0 ? 1 : -1;
        for (let i = 1; i < steps; i++) {
          const index = ((from + sign * i) % p.bins + p.bins) % p.bins;
          state.bins[index] = Math.max(state.bins[index], chordRadius);
        }
      }
    }
    state.last = { angle, radius };
    state.sampleCount += 1;
    trackTurns(state, angle, radius);
    return true;
  }

  function threshold(state) {
    const maximum = Math.min(1, Math.max.apply(null, state.bins));
    return Math.max(state.options.okRadius, maximum * state.options.relativeThreshold);
  }

  function coverage(state) {
    const maximum = Math.max.apply(null, state.bins);
    if (maximum < state.options.minExtent) return 0;
    const limit = threshold(state);
    return state.bins.filter(value => value >= limit).length / state.bins.length;
  }

  function stickStatus(state) {
    const p = state.options;
    const directions = {
      left: -state.minX,
      right: state.maxX,
      up: -state.minY,
      down: state.maxY
    };
    const maximum = Math.max.apply(null, Object.values(directions));
    const moved = maximum >= p.minExtent;
    const required = Math.max(p.minExtent, maximum * p.directionFraction);
    const missingDirections = Object.keys(directions).filter(key => !moved || directions[key] < required);
    const shortDirections = Object.keys(directions).filter(key => directions[key] < p.minExtent);
    const totalTurns = (state.positiveTravel + state.negativeTravel) / TAU;
    const reverseTurns = Math.min(state.positiveTravel, state.negativeTravel) / TAU;
    const reversed = state.reversals > 0 && reverseTurns >= p.minReverseTurns;
    const enoughTurns = totalTurns >= p.minTurns;
    const coveragePercent = coverage(state) * 100;
    return {
      coveragePercent,
      sectorsReached: state.bins.filter(value => value >= threshold(state)).length,
      sectorsTotal: state.bins.length,
      maxRadius: Math.max.apply(null, state.bins),
      extents: directions,
      missingDirections,
      shortDirections,
      turns: totalTurns,
      reverseTurns,
      directionReversals: state.reversals,
      reversed,
      enoughTurns,
      enoughSamples: state.sampleCount >= p.minSamples,
      complete: moved && missingDirections.length === 0 &&
        coveragePercent / 100 >= p.minCoverage && enoughTurns && reversed &&
        state.sampleCount >= p.minSamples
    };
  }

  function createRangeAnalyzer(options) {
    const left = createStickRange(options);
    const right = createStickRange(options);
    let sampleCount = 0;
    const minSamples = left.options.minSamples;
    return Object.freeze({
      push(sample) {
        if (!sample || !AXES.every(key => Number.isFinite(sample[key]))) return false;
        pushStick(left, sample.lx, sample.ly);
        pushStick(right, sample.rx, sample.ry);
        sampleCount += 1;
        return true;
      },
      snapshot() {
        return {
          sampleCount,
          left: stickStatus(left),
          right: stickStatus(right),
          complete: sampleCount >= minSamples && stickStatus(left).complete && stickStatus(right).complete
        };
      }
    });
  }

  function parseInputReport(reportId, data) {
    if (reportId !== 0x01 || !data || data.byteLength < 4) return null;
    const read = typeof data.getUint8 === "function"
      ? index => data.getUint8(index)
      : index => data[index];
    const normalize = value => (value - 127.5) / 127.5;
    const sample = {
      lx: normalize(read(0)),
      ly: normalize(read(1)),
      rx: normalize(read(2)),
      ry: normalize(read(3))
    };
    return AXES.every(key => Number.isFinite(sample[key])) ? sample : null;
  }

  const api = Object.freeze({ createRangeAnalyzer, parseInputReport });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.BuceonetSonyRangeAnalysis = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
