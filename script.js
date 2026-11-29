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
// Redraws portrait.jpg as gold dots on a canvas. The grey wall is removed by filling in
// from the photo's edges; the dots fly into place, then breathe gently and move away from the pointer.
// The plain photo stays underneath as a fallback.
(function () {
  const box = document.getElementById("dot-portrait");
  if (!box) return;
  const canvas = box.querySelector("canvas"), img = box.querySelector("img");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const CROP = { x: 0, y: 70, s: 1080 };       // whole head and shoulders, centred, in the 1080 x 1440 photo
  const N = 104;                               // dots across
  let dots = [], size = 0, dpr = 1, t0 = 0, running = false, visible = true, raf = 0;
  const ptr = { x: -1e4, y: -1e4 };
  const cl = (v) => Math.min(1, Math.max(0, v));

  function sample() {
    const off = document.createElement("canvas"); off.width = off.height = N;
    const o = off.getContext("2d", { willReadFrequently: true });
    o.drawImage(img, CROP.x, CROP.y, CROP.s, CROP.s, 0, 0, N, N);
    const d = o.getImageData(0, 0, N, N).data;
    // wall-like: fairly light and almost colourless (skin is warm, hair is dark)
    const wallLike = new Uint8Array(N * N), wall = new Uint8Array(N * N), q = [];
    for (let k = 0; k < N * N; k++) {
      const r = d[k * 4], g = d[k * 4 + 1], b = d[k * 4 + 2], L = 0.3 * r + 0.55 * g + 0.15 * b;
      wallLike[k] = L > 62 && r - b < 46 ? 1 : 0;
    }
    // flood in from the top and sides only, so light patches inside the figure (stripes, highlights) stay
    const seed = (x, y) => { const k = y * N + x; if (wallLike[k] && !wall[k]) { wall[k] = 1; q.push(k); } };
    for (let i = 0; i < N; i++) { seed(i, 0); seed(0, i); seed(N - 1, i); }
    while (q.length) { const k = q.pop(), x = k % N, y = (k / N) | 0;
      if (x > 0) seed(x - 1, y); if (x < N - 1) seed(x + 1, y); if (y > 0) seed(x, y - 1); if (y < N - 1) seed(x, y + 1); }
    const out = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = y * N + x;
      if (wall[k]) continue;
      let m = 1;                                                  // soften the outline: half-size dots next to the wall
      if ((x > 0 && wall[k - 1]) || (x < N - 1 && wall[k + 1]) || (y > 0 && wall[k - N]) || (y < N - 1 && wall[k + N])) m = 0.6;
      const cx = x / (N - 1) - 0.5, cy = y / (N - 1) - 0.5, edge = Math.hypot(cx, cy);
      if (edge > 0.49) continue;                                  // inside the round frame
      m *= Math.min(1, (0.49 - edge) * 16);
      m *= cl((0.97 - y / (N - 1)) / 0.2);                        // fade out toward the bottom, like a bust
      if (m < 0.06) continue;
      const r = d[k * 4], g = d[k * 4 + 1], b = d[k * 4 + 2];
      out.push({ u: (x + 0.5) / N, v: (y + 0.5) / N, r, g, b, L: (0.3 * r + 0.55 * g + 0.15 * b) / 255, m,
        ph: Math.random() * 6.28, dl: Math.random() });
    }
    return out;
  }

  const isLight = () => document.documentElement.getAttribute("data-theme") === "light";
  let light = isLight();

  function layout() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return false;
    dpr = Math.min(2, window.devicePixelRatio || 1); size = rect.width;
    canvas.width = canvas.height = Math.round(size * dpr);
    const cell = size / N;
    dots.forEach((p) => {
      p.hx = p.u * size; p.hy = p.v * size;
      // stretch the photo's light range (hair ~0.14, lit skin ~0.65) so dark areas become dim gold, not holes
      const l0 = cl((p.L - 0.1) / 0.55), Ln = l0 * l0 * (3 - 2 * l0);   // smoothstep: a little more mid-tone contrast
      const tone = light ? 1 - Ln : Ln;
      p.rad = cell * 0.5 * p.m * (0.42 + 0.58 * Math.pow(tone, 0.8));
      // gold, from deep bronze in the shadows to pale gold in the light (ink browns on the light theme)
      const lo = light ? [58, 48, 40] : [112, 82, 32], hi = light ? [138, 90, 28] : [250, 226, 168];
      const k = light ? tone : 0.12 + 0.88 * tone;
      const c = lo.map((v, j) => Math.round(v + (hi[j] - v) * k));
      p.col = `rgb(${c[0]},${c[1]},${c[2]})`;
      if (p.x === undefined) { const a = Math.random() * 6.28, rr = size * (0.25 + Math.random() * 0.45); p.x = size / 2 + Math.cos(a) * rr; p.y = size / 2 + Math.sin(a) * rr; p.vx = p.vy = 0; }
    });
    return true;
  }

  function frame(now) {
    if (!t0) t0 = now;
    const t = (now - t0) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    for (const p of dots) {
      if (still) { p.x = p.hx; p.y = p.hy; }
      else if (t > p.dl * 0.9) {                                   // staggered arrival
        let ax = (p.hx - p.x) * 0.06, ay = (p.hy - p.y) * 0.06;     // spring home
        const dx = p.x - ptr.x, dy = p.y - ptr.y, d2 = dx * dx + dy * dy, R = size * 0.14;
        if (d2 < R * R) { const d = Math.sqrt(d2) || 1, f = (1 - d / R) * 2.2; ax += (dx / d) * f; ay += (dy / d) * f; }
        p.vx = (p.vx + ax) * 0.82; p.vy = (p.vy + ay) * 0.82;
        p.x += p.vx; p.y += p.vy;
      }
      const br = still ? 1 : 1 + 0.08 * Math.sin(t * 1.3 + p.ph);  // slow, small breathing
      ctx.fillStyle = p.col;
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.4, p.rad * br), 0, 6.283); ctx.fill();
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
  new MutationObserver(() => { light = isLight(); if (dots.length) { layout(); if (still) start(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  if (img.complete && img.naturalWidth) init(); else img.addEventListener("load", init, { once: true });
})();
