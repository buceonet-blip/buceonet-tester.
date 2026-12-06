
(() => {
  "use strict";
  // La interfaz DualShock-Tools se carga de forma diferida al acercarse a su sección.

  const $ = id => document.getElementById(id);

  const status = $("connectionStatus");
  const statusPill = document.querySelector(".status-pill");
  const driftButton = $("driftButton");
  const reportButton = $("reportButton");

  const testedButtons = new Set();
  const buttonMaxValues = {};

  let activeIndex = null;
  let animationId = null;
  let lastSnapshot = null;
  let driftTimer = false;
  let driftSamples = [];
  let currentProfile = "generic";
  let expectedButtons = 0;

  const circularity = {
    left: { active: false, points: [], result: null },
    right: { active: false, points: [], result: null }
  };

  const stickConfig = {
    left: {
      xAxis: 0, yAxis: 1,
      canvas: "leftCanvas",
      button: "leftCircularityButton",
      result: "leftCircularityResult"
    },
    right: {
      xAxis: 2, yAxis: 3,
      canvas: "rightCanvas",
      button: "rightCircularityButton",
      result: "rightCircularityResult"
    }
  };

  const profileLabels = {
    playstation: {
      name: "PlayStation",
      description: "Control PlayStation detectado",
      buttons: {
        0: "×", 1: "○", 2: "□", 3: "△",
        4: "L1", 5: "R1", 6: "L2", 7: "R2",
        8: "SHARE / CREATE", 9: "OPTIONS",
        10: "L3", 11: "R3",
        12: "↑", 13: "↓", 14: "←", 15: "→",
        16: "PS", 17: "TOUCHPAD"
      },
      names: {
        0: "Cruz", 1: "Círculo", 2: "Cuadrado", 3: "Triángulo",
        4: "L1", 5: "R1", 6: "L2", 7: "R2",
        8: "Share / Create", 9: "Options",
        10: "L3", 11: "R3",
        12: "Cruceta arriba", 13: "Cruceta abajo",
        14: "Cruceta izquierda", 15: "Cruceta derecha",
        16: "Botón PS / Home", 17: "Click del touchpad"
      }
    },

    xbox: {
      name: "Xbox",
      description: "Control Xbox detectado",
      buttons: {
        0: "A", 1: "B", 2: "X", 3: "Y",
        4: "LB", 5: "RB", 6: "LT", 7: "RT",
        8: "VIEW", 9: "MENU",
        10: "L3", 11: "R3",
        12: "↑", 13: "↓", 14: "←", 15: "→",
        16: "XBOX"
      },
      names: {
        0: "A", 1: "B", 2: "X", 3: "Y",
        4: "LB", 5: "RB", 6: "LT", 7: "RT",
        8: "View", 9: "Menu",
        10: "Stick izquierdo L3", 11: "Stick derecho R3",
        12: "Cruceta arriba", 13: "Cruceta abajo",
        14: "Cruceta izquierda", 15: "Cruceta derecha",
        16: "Botón Xbox / Home"
      }
    },

    nintendo: {
      name: "Nintendo",
      description: "Control Nintendo detectado",
      buttons: {
        0: "B", 1: "A", 2: "Y", 3: "X",
        4: "L", 5: "R", 6: "ZL", 7: "ZR",
        8: "-", 9: "+",
        10: "L3", 11: "R3",
        12: "↑", 13: "↓", 14: "←", 15: "→",
        16: "HOME"
      },
      names: {
        0: "B", 1: "A", 2: "Y", 3: "X",
        4: "L", 5: "R", 6: "ZL", 7: "ZR",
        8: "Botón menos", 9: "Botón más",
        10: "Stick izquierdo", 11: "Stick derecho",
        12: "Cruceta arriba", 13: "Cruceta abajo",
        14: "Cruceta izquierda", 15: "Cruceta derecha",
        16: "Home"
      }
    },

    generic: {
      name: "Genérico",
      description: "Control detectado: identificación genérica",
      buttons: {
        0: "BOTÓN 1", 1: "BOTÓN 2", 2: "BOTÓN 3", 3: "BOTÓN 4",
        4: "L1", 5: "R1", 6: "L2", 7: "R2",
        8: "SHARE", 9: "OPTIONS",
        10: "L3", 11: "R3",
        12: "↑", 13: "↓", 14: "←", 15: "→",
        16: "HOME"
      },
      names: {}
    }
  };

  function getProfile(id) {
    const value = String(id || "").toLowerCase();

    if (
      value.includes("dualsense") ||
      value.includes("dualshock") ||
      value.includes("playstation") ||
      value.includes("054c") ||
      value.includes("sony")
    ) return "playstation";

    if (
      value.includes("xbox") ||
      value.includes("xinput") ||
      value.includes("045e") ||
      value.includes("microsoft")
    ) return "xbox";

    if (
      value.includes("nintendo") ||
      value.includes("057e") ||
      value.includes("joy-con") ||
      value.includes("joycon") ||
      value.includes("pro controller")
    ) return "nintendo";

    return "generic";
  }

  function shorten(value) {
    value = String(value || "Gamepad");
    return value.length > 38 ? value.slice(0, 35) + "…" : value;
  }

  function getAvailablePad() {
    if (!navigator.getGamepads) return null;

    const pads = navigator.getGamepads();

    if (activeIndex !== null && pads[activeIndex]) {
      return pads[activeIndex];
    }

    for (const pad of pads) {
      if (pad) return pad;
    }

    return null;
  }

  function updateButtonLayout(pad) {
    const profile = profileLabels[currentProfile];

    document.querySelectorAll(".test-button[data-button]").forEach(el => {
      const index = Number(el.dataset.button);

      if (index === 17) {
        const showTouchpad =
          currentProfile === "playstation" &&
          pad.buttons.length > 17;

        $("touchpadRow").hidden = !showTouchpad;
        el.hidden = !showTouchpad;
      }

      if (profile.buttons[index] !== undefined) {
        el.textContent = profile.buttons[index];
      }
    });

    const visibleButtons = [...document.querySelectorAll(".test-button[data-button]")]
      .filter(el => !el.hidden && !el.closest("[hidden]"));

    expectedButtons = visibleButtons.length;

    $("buttonCount").textContent =
      `${testedButtons.size} / ${expectedButtons}`;

    updateCounter();
  }

  function updateCounter() {
    $("buttonCount").textContent =
      `${testedButtons.size} / ${expectedButtons}`;

    $("summaryButtons").textContent = String(testedButtons.size);
  }

  function resetTestedButtons() {
    testedButtons.clear();

    Object.keys(buttonMaxValues).forEach(key => {
      delete buttonMaxValues[key];
    });

    document.querySelectorAll(".test-button").forEach(el => {
      el.classList.remove("active", "tested");
    });

    updateCounter();
  }

  function notifyCalibrationFrame(connected, gamepad) {
    const frame = $("calibrationFrame");
    if (!frame || !frame.contentWindow) return;

    // La GUI de calibración solo admite mandos Sony compatibles.
    // El Tester general sigue aceptando Xbox y Nintendo normalmente.
    const id = connected && gamepad ? String(gamepad.id || "") : "";
    const sonyController = /sony|dualshock|dualsense|054c/i.test(id);

    frame.contentWindow.postMessage({
      source: "buceonet-tester",
      type: "gamepad-status",
      connected: Boolean(connected && sonyController),
      id: connected && sonyController ? id : ""
    }, location.origin);
  }

  // Sincroniza también si el mando ya estaba conectado antes de cargar la GUI.
  function syncCalibrationFrame() {
    const pad = getAvailablePad();
    notifyCalibrationFrame(Boolean(pad), pad);
  }

  const calibrationFrame = $("calibrationFrame");
  if (calibrationFrame) {
    calibrationFrame.addEventListener("load", () => {
      const loadingNote = $("calibrationLoading");
      if (loadingNote) loadingNote.hidden = true;
      syncCalibrationFrame();
    });

    // El atributo loading="lazy" del iframe controla la carga sin observadores adicionales.
  }

  function setConnected(gamepad) {
    if (!gamepad) return;

    activeIndex = gamepad.index;
    notifyCalibrationFrame(true, gamepad);
    currentProfile = getProfile(gamepad.id);

    status.textContent = "Control conectado";
    statusPill.classList.add("connected");

    const profile = profileLabels[currentProfile];

    $("connectHelp").textContent = gamepad.id || "Control detectado";
    $("controllerProfile").textContent = profile.description;

    $("summaryController").textContent =
      shorten(gamepad.id || profile.name);

    $("summaryAxes").textContent = String(gamepad.axes.length);
    $("testState").textContent = "CONECTADO";

    updateButtonLayout(gamepad);

    driftButton.disabled = false;
    reportButton.disabled = false;

    $("leftCircularityButton").disabled = false;
    $("rightCircularityButton").disabled = false;

    if (animationId === null) {
      animationId = requestAnimationFrame(loop);
    }
  }

  function disconnect() {
    const hadController = activeIndex !== null;
    if (hadController) notifyCalibrationFrame(false, null);
    activeIndex = null;

    if (animationId !== null) {
      cancelAnimationFrame(animationId);
    }

    animationId = null;

    status.textContent = "Sin control conectado";
    statusPill.classList.remove("connected");

    $("summaryController").textContent = "No detectado";
    $("summaryAxes").textContent = "—";
    $("controllerProfile").textContent = "Esperando identificación del control…";
    $("testState").textContent = "PENDIENTE";

    driftButton.disabled = true;
    reportButton.disabled = true;

    $("leftCircularityButton").disabled = true;
    $("rightCircularityButton").disabled = true;

    $("touchpadRow").hidden = true;

    resetTestedButtons();

    updateStick("leftDot", 0, 0);
    updateStick("rightDot", 0, 0);

    $("leftCoords").textContent = "X 0.00 · Y 0.00";
    $("rightCoords").textContent = "X 0.00 · Y 0.00";

    $("l2Meter").style.width = "0%";
    $("r2Meter").style.width = "0%";
    $("l2Value").textContent = "0%";
    $("r2Value").textContent = "0%";

    $("driftResult").textContent = "Esperando medición.";

    lastSnapshot = null;
    driftTimer = false;
    driftSamples = [];
    expectedButtons = 0;

    resetCircularity("left");
    resetCircularity("right");
  }

  function currentPad() {
    return getAvailablePad();
  }

  function loop() {
    const pad = currentPad();

    if (!pad) {
      disconnect();
      return;
    }

    if (pad.index !== activeIndex) {
      setConnected(pad);
    }

    const profileChanged = getProfile(pad.id) !== currentProfile;

    if (profileChanged) {
      currentProfile = getProfile(pad.id);
      updateButtonLayout(pad);
    }

    pad.buttons.forEach((button, index) => {
      const el = document.querySelector(`[data-button="${index}"]`);
      const rawValue = Number(button.value) || 0;
      const pressed = button.pressed || rawValue > 0.5;

      const currentValue = button.pressed
        ? Math.max(rawValue, 1)
        : rawValue;

      buttonMaxValues[index] = Math.max(
        buttonMaxValues[index] || 0,
        currentValue
      );

      if (el && !el.hidden) {
        if (rawValue > 0.1 || pressed) {
          testedButtons.add(index);
          el.classList.add("tested");
        }

        el.classList.toggle("active", pressed);
      }

      if (index === 6 || index === 7) {
        const pct = Math.round(rawValue * 100);
        const side = index === 6 ? "l2" : "r2";

        $(side + "Meter").style.width = pct + "%";
        $(side + "Value").textContent = pct + "%";
      }
    });

    updateCounter();

    const x0 = pad.axes[0] ?? 0;
    const y0 = pad.axes[1] ?? 0;
    const x1 = pad.axes[2] ?? 0;
    const y1 = pad.axes[3] ?? 0;

    $("leftCoords").textContent =
      `X ${x0.toFixed(2)} · Y ${y0.toFixed(2)}`;

    $("rightCoords").textContent =
      `X ${x1.toFixed(2)} · Y ${y1.toFixed(2)}`;

    updateStick("leftDot", x0, y0);
    updateStick("rightDot", x1, y1);

    if (circularity.left.active) {
      circularity.left.points.push({ x: x0, y: y0 });
      drawCircularity("left");
    }

    if (circularity.right.active) {
      circularity.right.points.push({ x: x1, y: y1 });
      drawCircularity("right");
    }

    const names = profileLabels[currentProfile].names;

    lastSnapshot = {
      id: pad.id,
      profile: profileLabels[currentProfile].name,
      buttons: pad.buttons.map((b, i) => {
        const value = Number((Number(b.value) || 0).toFixed(3));
        const maxValue = Number(
          (buttonMaxValues[i] || 0).toFixed(3)
        );

        return {
          index: i,
          name: names[i] || `Botón ${i}`,
          value,
          maxValue,
          percent: Math.round(maxValue * 100),
          pressed: Boolean(b.pressed || value > 0.5),
          tested: testedButtons.has(i)
        };
      }),
      testedCount: testedButtons.size,
      expectedButtons,
      axes: Array.from(pad.axes).map(v => Number(v.toFixed(3))),
      circularity: {
        left: circularity.left.result,
        right: circularity.right.result
      }
    };

    if (driftTimer) {
      driftSamples.push({ x0, y0, x1, y1 });
    }

    animationId = requestAnimationFrame(loop);
  }

  function updateStick(id, x, y) {
    const px = 50 + Math.max(-1, Math.min(1, x)) * 43;
    const py = 50 + Math.max(-1, Math.min(1, y)) * 43;

    $(id).style.left = px + "%";
    $(id).style.top = py + "%";
  }

  // CIRCULARIDAD

  function startCircularity(side) {
    const test = circularity[side];
    const pad = getAvailablePad();

    if (!pad) {
      $(stickConfig[side].result).textContent =
        "No se detecta el control. Presioná un botón y volvé a intentar.";
      return;
    }

    if (animationId === null) {
      setConnected(pad);
    }

    test.active = true;
    test.points = [];
    test.result = null;

    $(stickConfig[side].button).textContent = "Finalizar test";

    $(stickConfig[side].result).textContent =
      "Prueba en curso. Girá el stick por todo el borde.";

    drawCircularity(side);
  }

  function finishCircularity(side) {
    const test = circularity[side];

    if (!test.active) return;

    test.active = false;
    test.result = calculateCircularity(test.points);

    $(stickConfig[side].button).textContent = "Repetir test";

    if (!test.result.valid) {
      $(stickConfig[side].result).textContent = test.result.message;
    } else {
      $(stickConfig[side].result).textContent =
        `Circularidad: ${test.result.score}% · Cobertura: ${test.result.coverage}%`;
    }

    drawCircularity(side);
  }

  function resetCircularity(side) {
    const test = circularity[side];

    test.active = false;
    test.points = [];
    test.result = null;

    $(stickConfig[side].button).textContent = "Iniciar test";
    $(stickConfig[side].result).textContent = "Circularidad pendiente.";

    drawCircularity(side);
  }

  function calculateCircularity(points) {
    const sectors = new Array(72).fill(null);
    let validPoints = 0;

    points.forEach(point => {
      const radius = Math.sqrt(point.x * point.x + point.y * point.y);

      if (radius < 0.50) return;

      validPoints++;

      let degrees = Math.atan2(-point.y, point.x) * 180 / Math.PI;

      if (degrees < 0) degrees += 360;

      const sector = Math.floor(degrees / 5);

      if (sectors[sector] === null || radius > sectors[sector]) {
        sectors[sector] = radius;
      }
    });

    const covered = sectors.filter(value => value !== null);
    const coverage = Math.round(covered.length / 72 * 100);

    if (validPoints < 100 || coverage < 70) {
      return {
        valid: false,
        coverage,
        samples: validPoints,
        message: `Cobertura insuficiente (${coverage}%). Girá el stick más ampliamente por todo el borde.`
      };
    }

    const minRadius = Math.min(...covered);
    const maxRadius = Math.max(...covered);

    if (maxRadius <= 0) {
      return {
        valid: false,
        coverage,
        message: "No se pudo calcular la circularidad."
      };
    }

    return {
      valid: true,
      score: Math.round(minRadius / maxRadius * 100),
      coverage,
      samples: validPoints
    };
  }

  function drawCircularity(side) {
    const canvas = $(stickConfig[side].canvas);

    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();

    if (!rect.width || !rect.height) return;

    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(rect.width * dpr);
    const height = Math.round(rect.height * dpr);

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const ctx = canvas.getContext("2d");

    ctx.clearRect(0, 0, width, height);

    const test = circularity[side];

    if (test.points.length < 2) return;

    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.min(width, height) * 0.43;

    const sectors = new Array(72).fill(null);

    test.points.forEach(point => {
      const distance = Math.sqrt(point.x * point.x + point.y * point.y);

      if (distance < 0.08) return;

      let degrees = Math.atan2(-point.y, point.x) * 180 / Math.PI;

      if (degrees < 0) degrees += 360;

      const sector = Math.floor(degrees / 5);
      const value = Math.min(1, distance);

      if (sectors[sector] === null || value > sectors[sector]) {
        sectors[sector] = value;
      }
    });

    const valid = sectors
      .map((value, index) => ({ value, index }))
      .filter(item => item.value !== null);

    if (valid.length < 2) return;

    // Interpola únicamente para dibujar los sectores sin muestras.
    // La medición de circularidad sigue usando exclusivamente puntos reales.
    const filled = sectors.map((value, index) => {
      if (value !== null) return value;

      let previous = null;
      let next = null;
      let previousSteps = 0;
      let nextSteps = 0;

      for (let step = 1; step < 72; step++) {
        const candidate = (index - step + 72) % 72;
        if (sectors[candidate] !== null) {
          previous = sectors[candidate];
          previousSteps = step;
          break;
        }
      }

      for (let step = 1; step < 72; step++) {
        const candidate = (index + step) % 72;
        if (sectors[candidate] !== null) {
          next = sectors[candidate];
          nextSteps = step;
          break;
        }
      }

      if (previous === null) return next ?? 0;
      if (next === null) return previous;

      const span = previousSteps + nextSteps;
      const progress = span ? previousSteps / span : 0;
      return previous + (next - previous) * progress;
    });

    // Construye un único contorno cerrado, empezando en el sector 0
    // (lado derecho) y recorriendo los 360 grados sin dejar una costura.
    ctx.beginPath();

    for (let i = 0; i < 72; i++) {
      const angle = (i * 5) * Math.PI / 180;
      const distance = filled[i] * radius;
      const px = centerX + Math.cos(angle) * distance;
      const py = centerY - Math.sin(angle) * distance;

      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }

    ctx.closePath();

    const color = test.active ? "#18d7e8" : "#64f59a";

    ctx.fillStyle = test.active
      ? "rgba(24, 215, 232, 0.38)"
      : "rgba(100, 245, 154, 0.38)";

    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, dpr * 2);
    ctx.shadowColor = color;
    ctx.shadowBlur = 8 * dpr;

    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
  }

  $("leftCircularityButton").addEventListener("click", () => {
    if (circularity.left.active) finishCircularity("left");
    else startCircularity("left");
  });

  $("rightCircularityButton").addEventListener("click", () => {
    if (circularity.right.active) finishCircularity("right");
    else startCircularity("right");
  });

  // CONEXIÓN

  window.addEventListener("gamepadconnected", event => {
    setConnected(event.gamepad);
  });

  window.addEventListener("gamepaddisconnected", event => {
    if (event.gamepad.index === activeIndex) {
      disconnect();
    }
  });

  // DRIFT

  driftButton.addEventListener("click", () => {
    if (driftTimer) return;

    driftSamples = [];
    driftButton.disabled = true;

    $("driftResult").textContent =
      "Midiendo durante 5 segundos… No toques los sticks.";

    const started = performance.now();

    driftTimer = true;

    const finish = () => {
      driftTimer = false;
      driftButton.disabled = false;

      if (!driftSamples.length) {
        $("driftResult").textContent =
          "No se recibieron datos suficientes.";
        return;
      }

      const max = key =>
        Math.max(...driftSamples.map(s => Math.abs(s[key])));

      const values = {
        x0: max("x0"),
        y0: max("y0"),
        x1: max("x1"),
        y1: max("y1")
      };

      const peak = Math.max(...Object.values(values));

      const label = peak < 0.08
        ? "Centrado estable en esta medición"
        : peak < 0.18
          ? "Movimiento leve detectado: conviene repetir"
          : "Desviación importante detectada: requiere revisión";

      $("driftResult").textContent =
        `${label}. Desviación máxima: ${peak.toFixed(3)}.`;

      $("testState").textContent =
        peak < 0.08 ? "CENTRADO ESTABLE" : "REVISAR STICKS";

      if (lastSnapshot) {
        lastSnapshot.drift = {
          peak: Number(peak.toFixed(3)),
          axes: values,
          result: label
        };
      }
    };

    const check = () => {
      if (!driftTimer) return;

      if (performance.now() - started >= 5000) {
        finish();
      } else {
        setTimeout(check, 100);
      }
    };

    setTimeout(check, 100);
  });

  // INFORME TXT

  reportButton.addEventListener("click", () => {
    if (!lastSnapshot) return;

    const lines = [
      "BUCEONET VIDEOJUEGOS - INFORME DE TESTER",
      `Fecha: ${new Date().toLocaleString("es-UY")}`,
      `Control: ${lastSnapshot.id}`,
      `Tipo detectado: ${lastSnapshot.profile}`,
      `Botones probados: ${testedButtons.size} / ${expectedButtons}`,
      "",
      "BOTONES:"
    ];

    lastSnapshot.buttons.forEach(button => {
      const visible = document.querySelector(
        `[data-button="${button.index}"]`
      );

      if (!visible || visible.hidden || visible.closest("[hidden]")) {
        return;
      }

      const state = button.pressed
        ? `PULSADO (${button.percent}%)`
        : `SIN PULSAR (${button.percent}%)`;

      lines.push(
        `${button.name}: ${button.tested ? "PROBADO" : "NO PROBADO"} | ${state}`
      );
    });

    lines.push(
      "",
      "EJES:",
      ...lastSnapshot.axes.map((value, index) => `Eje ${index}: ${value}`)
    );

    lines.push("", "TEST DE CIRCULARIDAD:");

    ["left", "right"].forEach(side => {
      const result = circularity[side].result;
      const name = side === "left"
        ? "Stick izquierdo"
        : "Stick derecho";

      if (!result) {
        lines.push(`${name}: NO REALIZADO`);
      } else if (!result.valid) {
        lines.push(`${name}: ${result.message}`);
      } else {
        lines.push(
          `${name}: ${result.score}% de circularidad`,
          `Cobertura: ${result.coverage}%`,
          `Muestras: ${result.samples}`
        );
      }
    });

    if (lastSnapshot.drift) {
      lines.push(
        "",
        "PRUEBA DE CENTRADO:",
        lastSnapshot.drift.result,
        `Desviación máxima: ${lastSnapshot.drift.peak}`
      );
    }

    lines.push(
      "",
      "Nota: resultado orientativo basado en señales recibidas por el navegador. No reemplaza una revisión técnica."
    );

    const blob = new Blob(
      [lines.join("\n")],
      { type: "text/plain;charset=utf-8" }
    );

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = url;
    a.download = "informe-buceonet-tester.txt";
    a.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  // WHATSAPP DEL TESTER
  // Abre WhatsApp Web directamente en una pestaña nueva y conserva el Tester.

  $("whatsappButton").addEventListener("click", () => {
    const message = encodeURIComponent(
      "Hola Buceonet, probé mi control con el Tester y quisiera consultar por una revisión."
    );

    const whatsappUrl =
      `https://web.whatsapp.com/send?phone=59899525777&text=${message}`;

    window.open(whatsappUrl, "_blank", "noopener,noreferrer");
  });

  // SEGURIDAD HTTPS

  if (!window.isSecureContext && location.hostname !== "localhost") {
    $("connectHelp").textContent =
      "Para detectar controles, publicá esta página en HTTPS y usá un navegador compatible.";
  }


  // La GUI original se carga directamente en el iframe local.


  // Las cuatro categorías permanecen visibles; solo cambia la galería seleccionada.
  const workCategoryButtons = document.querySelectorAll(".work-category-button[data-work-category]");
  const workCategoryPanels = document.querySelectorAll(".work-category-panel[data-work-panel]");
  workCategoryButtons.forEach(button => {
    button.addEventListener("click", () => {
      const selected = button.dataset.workCategory;
      workCategoryPanels.forEach(panel => { panel.hidden = panel.dataset.workPanel !== selected; });
      workCategoryButtons.forEach(item => item.classList.toggle("active", item === button));
    });
  });

  // Navegación entre las pantallas de la nueva web Buceonet.
  const pageNavButtons = document.querySelectorAll(".nav-item[data-view]");
  const pageViews = document.querySelectorAll(".page-view");
  pageNavButtons.forEach(button => {
    button.addEventListener("click", () => {
      const target = button.dataset.view;
      pageViews.forEach(view => { view.hidden = view.id !== `view-${target}`; });
      pageNavButtons.forEach(item => {
        const selected = item === button;
        item.classList.toggle("active", selected);
        item.setAttribute("aria-current", selected ? "page" : "false");
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  // BUCEONET FAMILIA: presentación automática de las 13 capturas.
  let familiaLightboxTimer = null;
  let familiaLightbox = null;

  function closeFamiliaLightbox() {
    if (familiaLightboxTimer !== null) {
      clearTimeout(familiaLightboxTimer);
      familiaLightboxTimer = null;
    }
    if (!familiaLightbox) return;
    familiaLightbox.classList.remove("is-visible");
    const oldLightbox = familiaLightbox;
    familiaLightbox = null;
    setTimeout(() => oldLightbox.remove(), 220);
    document.body.classList.remove("familia-lightbox-open");
  }

  function openFamiliaLightbox(startIndex = 0) {
    closeFamiliaLightbox();

    const captures = Array.from(
      document.querySelectorAll(".familia-shot img")
    );
    if (!captures.length) return;

    const overlay = document.createElement("div");
    overlay.className = "familia-lightbox";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Presentación de capturas de Buceonet Familia");

    const enlarged = document.createElement("img");
    enlarged.alt = "Captura de Buceonet Familia";

    const hint = document.createElement("span");
    hint.className = "familia-lightbox-hint";

    overlay.append(enlarged, hint);
    document.body.appendChild(overlay);
    familiaLightbox = overlay;
    document.body.classList.add("familia-lightbox-open");

    let currentIndex = Math.max(0, Math.min(startIndex, captures.length - 1));

    function showCapture(index) {
      if (!familiaLightbox || familiaLightbox !== overlay) return;

      const capture = captures[index];
      enlarged.src = capture.currentSrc || capture.src;
      enlarged.alt = capture.alt || `Captura ${index + 1} de Buceonet Familia`;
      hint.textContent = `Captura ${index + 1} de ${captures.length} · cambia cada 5 segundos`;

      if (index === captures.length - 1) {
        familiaLightboxTimer = setTimeout(closeFamiliaLightbox, 5000);
        return;
      }

      familiaLightboxTimer = setTimeout(() => {
        currentIndex += 1;
        showCapture(currentIndex);
      }, 5000);
    }

    requestAnimationFrame(() => overlay.classList.add("is-visible"));
    overlay.addEventListener("click", closeFamiliaLightbox);

    // La secuencia comienza en la captura seleccionada y avanza hasta la última.
    showCapture(currentIndex);
  }

  document.addEventListener("click", event => {
    const image = event.target.closest(".familia-shot img");
    if (image) {
      event.preventDefault();
      const captures = Array.from(document.querySelectorAll(".familia-shot img"));
      const selectedIndex = captures.indexOf(image);
      openFamiliaLightbox(selectedIndex >= 0 ? selectedIndex : 0);
    }
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && familiaLightbox) {
      closeFamiliaLightbox();
    }
  });

})();
