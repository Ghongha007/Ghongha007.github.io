(function () {
  const root = document.documentElement;
  const themeToggle = document.getElementById("theme-toggle");
  const unlockForm = document.getElementById("unlock-form");
  const passInput = document.getElementById("passcode");
  const letterSlots = document.querySelectorAll(".letter-slot");
  const casePanel = document.getElementById("case-files");
  const lockStatus = document.getElementById("lock-status");
  const monitorFrame = document.querySelector(".terminal-monitor .monitor-frame");
  const yearSpan = document.getElementById("year");

  // Initialise year in footer
  if (yearSpan) {
    yearSpan.textContent = String(new Date().getFullYear());
  }

  // Theme -----------------------------------------------------------------
  const storedTheme = localStorage.getItem("dipti-theme");
  if (storedTheme === "light" || storedTheme === "dark") {
    root.setAttribute("data-theme", storedTheme);
  }

  if (themeToggle) {
    themeToggle.addEventListener("click", function () {
      const current = root.getAttribute("data-theme") || "dark";
      const next = current === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      localStorage.setItem("dipti-theme", next);
    });
  }

  // Sherlock lock ---------------------------------------------------------
  if (!unlockForm || !passInput || !casePanel || !lockStatus || !monitorFrame) {
    return;
  }

  function updateLetterSlots(value) {
    const upper = value.toUpperCase().slice(0, 4);
    letterSlots.forEach(function (slot, index) {
      slot.textContent = upper[index] || "_";
    });
  }

  passInput.addEventListener("input", function (event) {
    updateLetterSlots(event.target.value || "");
  });

  unlockForm.addEventListener("submit", function (event) {
    event.preventDefault();
    const value = (passInput.value || "").trim().toUpperCase();

    if (value === "SHER") {
      casePanel.classList.remove("is-locked");
      casePanel.classList.add("is-unlocked");
      lockStatus.textContent = "Terminal status: UNLOCKED";
      monitorFrame.classList.add("monitor-frame--unlocked");
      passInput.disabled = true;
      const button = unlockForm.querySelector("button[type='submit']");
      if (button) {
        button.disabled = true;
        button.textContent = "Unlocked";
      }

      // Smooth scroll to case panel
      casePanel.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      lockStatus.textContent = "Access denied. Try again.";
      monitorFrame.classList.remove("monitor-frame--unlocked");
      monitorFrame.classList.remove("monitor-frame--error");

      // Trigger CSS shake animation
      void monitorFrame.offsetWidth; // force reflow
      monitorFrame.classList.add("monitor-frame--error");
    }
  });
})();

// Dot portrait -------------------------------------------------------------
// Redraws diptiya.jpg as dots on a canvas: the purple wall behind is dropped, the face and hair become gold dots
// that fly into place, then shimmer and move away from the pointer. The plain photo stays underneath as a fallback.
(function () {
  const box = document.getElementById("dot-portrait");
  if (!box) return;
  const canvas = box.querySelector("canvas"), img = box.querySelector("img");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const CROP = { x: 250, y: 150, s: 1400 };   // square around the face, in the 1600 x 1600 photo
  const N = 96;                                // dots across
  let dots = [], size = 0, dpr = 1, t0 = 0, running = false, visible = true, raf = 0;
  const ptr = { x: -1e4, y: -1e4 };

  function sample() {
    const off = document.createElement("canvas"); off.width = off.height = N;
    const o = off.getContext("2d", { willReadFrequently: true });
    o.drawImage(img, CROP.x, CROP.y, CROP.s, CROP.s, 0, 0, N, N);
    const d = o.getImageData(0, 0, N, N).data;
    // the purple wall is strongly blue (or pale lavender); skin and hair are not. R is the best light measure,
    // because the purple light lifts blue everywhere.
    const cl = (v) => Math.min(1, Math.max(0, v));
    const out = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
      const wall = Math.max(cl((b - 185) / 30) * cl((b - r - 30) / 40), cl((g - 108) / 12));
      let m = 1 - wall;                                           // 0 = wall, 1 = subject
      const L = cl(r / 170);
      const cx = x / (N - 1) - 0.5, cy = y / (N - 1) - 0.5;
      const edge = Math.hypot(cx, cy);                            // keep inside the round frame
      if (edge > 0.49) continue;
      m *= Math.min(1, (0.49 - edge) * 14);
      if (m < 0.08) continue;
      out.push({ u: (x + 0.5) / N, v: (y + 0.5) / N, L, m, ph: Math.random() * 6.28, dl: Math.random() });
    }
    return out;
  }

  function colours() {
    const light = document.documentElement.getAttribute("data-theme") === "light";
    return light ? { lo: [58, 48, 40], hi: [138, 90, 28], light } : { lo: [122, 90, 34], hi: [248, 222, 160], light };
  }
  let pal = colours();

  function layout() {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return false;
    dpr = Math.min(2, window.devicePixelRatio || 1); size = r.width;
    canvas.width = canvas.height = Math.round(size * dpr);
    const cell = size / N;
    dots.forEach((p) => {
      p.hx = p.u * size; p.hy = p.v * size;
      // dark theme: bright skin = big dots, hair = small dim dots; light theme: the reverse, as ink on paper
      const tone = pal.light ? 1 - p.L : p.L;
      p.r = cell * 0.5 * p.m * (0.16 + 0.84 * Math.pow(tone, pal.light ? 0.75 : 1.35));
      if (p.x === undefined) { const a = Math.random() * 6.28, rr = size * (0.25 + Math.random() * 0.45); p.x = size / 2 + Math.cos(a) * rr; p.y = size / 2 + Math.sin(a) * rr; p.vx = p.vy = 0; }
      const c = pal.lo.map((lo, j) => Math.round(lo + (pal.hi[j] - lo) * Math.min(1, tone * 1.15)));
      p.col = `rgb(${c[0]},${c[1]},${c[2]})`;
    });
    return true;
  }

  function frame(now) {
    if (!t0) t0 = now;
    const t = (now - t0) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    let moving = false;
    for (const p of dots) {
      const start = still ? -1 : p.dl * 0.9;                        // staggered arrival
      if (t > start) {
        let ax = (p.hx - p.x) * 0.06, ay = (p.hy - p.y) * 0.06;     // spring home
        const dx = p.x - ptr.x, dy = p.y - ptr.y, d2 = dx * dx + dy * dy, R = size * 0.16;
        if (d2 < R * R) { const d = Math.sqrt(d2) || 1, f = (1 - d / R) * 2.4; ax += (dx / d) * f; ay += (dy / d) * f; }
        p.vx = (p.vx + ax) * 0.82; p.vy = (p.vy + ay) * 0.82;
        p.x += p.vx; p.y += p.vy;
        if (still) { p.x = p.hx; p.y = p.hy; }
        if (Math.abs(p.vx) + Math.abs(p.vy) > 0.02) moving = true;
      } else moving = true;
      const tw = still ? 1 : 1 + 0.16 * Math.sin(t * 1.6 + p.ph + p.hx * 0.02);
      ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.35, p.r * tw), 0, 6.283); ctx.fill();
    }
    if (still) { running = false; return; }
    raf = requestAnimationFrame(frame);
  }

  function start() { if (running || !visible || document.hidden) return; running = true; raf = requestAnimationFrame(frame); }
  function stop() { running = false; cancelAnimationFrame(raf); }

  function init() {
    try { dots = sample(); } catch (e) { return; }   // e.g. opened from file://, where the image can't be read
    if (!dots.length || !layout()) return;
    box.classList.add("is-dots");
    start();
  }

  canvas.addEventListener("pointermove", (e) => { const r = canvas.getBoundingClientRect(); ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top; });
  canvas.addEventListener("pointerleave", () => { ptr.x = ptr.y = -1e4; });
  window.addEventListener("resize", () => { if (dots.length && layout() && still) start(); });
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { visible = es[0].isIntersecting; visible ? start() : stop(); }).observe(canvas);
  new MutationObserver(() => { pal = colours(); if (dots.length) { layout(); if (still) start(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  if (img.complete && img.naturalWidth) init(); else img.addEventListener("load", init, { once: true });
})();
