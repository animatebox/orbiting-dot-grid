/**
 * AnimateBox.dev — Orbiting Dot Grid (HTML/JS)
 * https://animatebox.dev
 *
 * Canvas 2D grid of dots. Near the pointer they brighten, scale, and
 * revolve on small per-dot orbits with a lagged influence center.
 * Zero dependencies.
 *
 * © AnimateBox.dev — free / licensed use per product terms.
 */

const DEFAULTS = {
  /** Dot fill color (hex or rgb) */
  dotColor: "#ffffff",
  /** Base diameter in CSS px */
  dotSize: 2,
  /** Grid spacing in CSS px */
  dotSpacing: 12,
  /** Orbit angular speed multiplier */
  orbitSpeed: 1.5,
  /** Radius of pointer influence in CSS px */
  impactRadius: 180,
  /** Peak scale multiplier inside the influence */
  scaleOnHover: 1.8,
  /** Enable per-dot revolve motion */
  enableRevolve: true,
  /** Alpha when a dot is outside the hover influence */
  restAlpha: 0.1,
  /**
   * How quickly the influence center catches the pointer
   * (higher = snappier). Frame-rate independent.
   */
  followSpeed: 4.5,
  /** Host background (solid) */
  background: "#0b0b0c",
};

function clamp01(n) {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

function smoothstep(t) {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function parseRgb(color) {
  const n = String(color || "#ffffff").trim();
  if (n.startsWith("rgb")) {
    const parts = n.match(/[\d.]+/g) || [];
    return {
      r: Number(parts[0]) || 0,
      g: Number(parts[1]) || 0,
      b: Number(parts[2]) || 0,
    };
  }
  let hex = n.replace("#", "");
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  const i = Number.parseInt(hex.slice(0, 6), 16);
  if (Number.isNaN(i)) return { r: 255, g: 255, b: 255 };
  return { r: (i >> 16) & 255, g: (i >> 8) & 255, b: i & 255 };
}

/**
 * @param {HTMLElement | string} target Host element or selector
 * @param {Partial<typeof DEFAULTS>} options
 * @returns {{
 *   destroy: () => void;
 *   setOptions: (next: object) => void;
 *   setPointer: (x: number, y: number, hovering?: boolean) => void;
 * }}
 */
function createOrbitingDotGrid(target, options = {}) {
  const root =
    typeof target === "string" ? document.querySelector(target) : target;
  if (!root) throw new Error("createOrbitingDotGrid: root element not found");

  const opts = { ...DEFAULTS, ...options };
  const state = { ...opts };

  root.classList.add("ab-orbiting-dot-grid");
  root.dataset.animatebox = "orbiting-dot-grid";
  root.dataset.abBrand = "AnimateBox.dev";
  root.setAttribute("aria-hidden", "true");
  root.style.setProperty("--ab-odg-bg", state.background);

  const canvas = document.createElement("canvas");
  canvas.className = "ab-orbiting-dot-grid__canvas";
  root.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    throw new Error("createOrbitingDotGrid: 2D context unavailable");
  }

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let cssW = 0;
  let cssH = 0;
  let dots = [];
  let spacing = state.dotSpacing;
  const pointer = { x: -9999, y: -9999 };
  const follow = { x: -9999, y: -9999 };
  let followReady = false;
  let hovering = false;
  let leaveAt = 0;
  let lastT = 0;
  let orbitT = 0;
  let raf = 0;
  let destroyed = false;
  let reduced = Boolean(
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
  );

  function rebuild() {
    spacing = state.dotSpacing;
    dots = [];
    const cols = Math.ceil(cssW / spacing) + 2;
    const rows = Math.ceil(cssH / spacing) + 2;
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        dots.push({
          bx: x * spacing,
          by: y * spacing,
          inclination: Math.random() * Math.PI,
          ascension: Math.random() * Math.PI * 2,
          phase: Math.random() * Math.PI * 2,
          speedMult: 0.7 + Math.random() * 0.6,
        });
      }
    }
  }

  function resize() {
    const rect = root.getBoundingClientRect();
    cssW = Math.max(1, rect.width);
    cssH = Math.max(1, rect.height);
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rebuild();
    if (reduced) paintStatic();
  }

  function paintStatic() {
    const rgb = parseRgb(state.dotColor);
    ctx.clearRect(0, 0, cssW, cssH);
    for (const dot of dots) {
      ctx.beginPath();
      ctx.arc(dot.bx, dot.by, state.dotSize / 2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${state.restAlpha})`;
      ctx.fill();
    }
  }

  function localPoint(clientX, clientY) {
    const rect = root.getBoundingClientRect();
    pointer.x = clientX - rect.left;
    pointer.y = clientY - rect.top;
  }

  function ensureFollow() {
    if (!followReady) {
      follow.x = pointer.x;
      follow.y = pointer.y;
      followReady = true;
    }
  }

  function onMove(e) {
    localPoint(e.clientX, e.clientY);
    ensureFollow();
  }

  function onEnter(e) {
    localPoint(e.clientX, e.clientY);
    ensureFollow();
    hovering = true;
  }

  function onLeave() {
    hovering = false;
    leaveAt = performance.now();
  }

  /**
   * Imperative pointer for demos / record harness (CSS px relative to root).
   * @param {number} x
   * @param {number} y
   * @param {boolean} [isHovering=true]
   */
  function setPointer(x, y, isHovering = true) {
    pointer.x = x;
    pointer.y = y;
    ensureFollow();
    hovering = Boolean(isHovering);
    if (!hovering) leaveAt = performance.now();
  }

  function frame(now) {
    if (destroyed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - (lastT || now)) / 1000, 0.05);
    lastT = now;

    if (spacing !== state.dotSpacing) rebuild();
    orbitT += state.orbitSpeed * dt;

    if (followReady) {
      const speed = Math.max(0.01, state.followSpeed);
      const k = 1 - Math.exp(-speed * dt);
      follow.x += (pointer.x - follow.x) * k;
      follow.y += (pointer.y - follow.y) * k;
    }

    ctx.clearRect(0, 0, cssW, cssH);
    const rgb = parseRgb(state.dotColor);
    const px = follow.x;
    const py = follow.y;
    const sinceLeave = hovering ? 0 : Math.max(0, now - leaveAt) / 1000;
    const hoverStrength = hovering
      ? 1
      : smoothstep(Math.max(0, 1 - sinceLeave * 1.5));

    const enableRevolve = state.enableRevolve && !reduced;

    for (const dot of dots) {
      const dx = dot.bx - px;
      const dy = dot.by - py;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const inImpact = dist < state.impactRadius && dist > 0;

      let x = dot.bx;
      let y = dot.by;
      let scale = 1;
      let alpha = state.restAlpha;

      if (inImpact) {
        const t = dist / state.impactRadius;
        const influence = smoothstep(1 - t) * hoverStrength;
        const rest = state.restAlpha;

        if (enableRevolve) {
          const radius = (1 - t) * state.dotSpacing * 0.7 * influence;
          const ang = orbitT * dot.speedMult + dot.phase;
          const ca = Math.cos(dot.ascension);
          const sa = Math.sin(dot.ascension);
          const ci = Math.cos(dot.inclination);
          const si = Math.sin(dot.inclination);
          const cAng = Math.cos(ang);
          const sAngCi = Math.sin(ang) * ci;
          const sAngSi = Math.sin(ang) * si;
          const ox = (cAng * ca - sAngCi * sa) * radius;
          const oy = (cAng * sa + sAngCi * ca) * radius;
          x = dot.bx + ox;
          y = dot.by + oy;
          const depth = 0.75 + 0.25 * ((sAngSi + 1) * 0.5);
          scale = (1 + (state.scaleOnHover - 1) * influence) * depth;
          alpha = (rest + (1 - rest) * influence) * depth;
        } else {
          scale = 1 + (state.scaleOnHover - 1) * influence;
          alpha = rest + (1 - rest) * influence;
        }
      }

      const r = (state.dotSize / 2) * scale;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha})`;
      ctx.fill();
    }
  }

  function startLoop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    lastT = 0;
    if (reduced) {
      paintStatic();
      return;
    }
    raf = requestAnimationFrame(frame);
  }

  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(root);

  root.addEventListener("mousemove", onMove);
  root.addEventListener("mouseenter", onEnter);
  root.addEventListener("mouseleave", onLeave);

  startLoop();

  return {
    setOptions(next = {}) {
      if (destroyed) return;
      Object.assign(state, next);
      if (typeof next.background === "string") {
        root.style.setProperty("--ab-odg-bg", state.background);
      }
      if (typeof next.dotSpacing === "number" && next.dotSpacing !== spacing) {
        rebuild();
      }
      if (typeof next.enableRevolve === "boolean" && reduced) {
        /* reduced-motion always paints static */
      }
      if (reduced) paintStatic();
    },
    setPointer,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      root.removeEventListener("mousemove", onMove);
      root.removeEventListener("mouseenter", onEnter);
      root.removeEventListener("mouseleave", onLeave);
      canvas.remove();
      root.classList.remove("ab-orbiting-dot-grid");
      delete root.dataset.animatebox;
      delete root.dataset.abBrand;
      root.removeAttribute("aria-hidden");
      root.style.removeProperty("--ab-odg-bg");
    },
  };
}

/* Classic script — works under file:// (ES modules do not). */
globalThis.createOrbitingDotGrid = createOrbitingDotGrid;
globalThis.orbitingDotGridDefaults = DEFAULTS;
