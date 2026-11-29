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
// portrait.jpg redrawn as gold dots in two shallow 3D layers (figure in front of the wall). The whole circle is filled: the wall becomes small dim dots that
// blend into the figure (no cut-out edge), and the figure floats a little in front of it. On load the dots gather from a
// slowly turning sphere into the portrait, centre first. Afterwards the relief tilts toward the pointer like a
// hologram, sways when idle, and a soft light passes over it now and then. Timing is by the clock, not by frames.
// The plain photo stays underneath as a fallback; with reduced motion the finished portrait is drawn once.
(function () {
  const box = document.getElementById("dot-portrait");
  if (!box) return;
  const canvas = box.querySelector("canvas"), img = box.querySelector("img");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const CROP = { x: 0, y: 40, s: 1080 };        // head and shoulders with room around them, in the 1080 x 1440 photo
  let N = 100;                                   // dots across (fewer on small screens, set in init)
  const LEVELS = 40;                             // colour steps (dots are drawn in one batch per step)
  const cl = (v) => Math.min(1, Math.max(0, v));
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);   // ease-in-out cubic
  let dots = [], size = 0, dpr = 1, raf = 0, running = false, visible = true, t0 = 0, last = 0;
  let pal = [], light = false;
  const rot = { x: 0, y: 0 }, aim = { x: 0, y: 0, at: -1e9 };

  function sample() {
    const off = document.createElement("canvas"); off.width = off.height = N;
    const o = off.getContext("2d", { willReadFrequently: true });
    o.drawImage(img, CROP.x, CROP.y, CROP.s, CROP.s, 0, 0, N, N);
    const d = o.getImageData(0, 0, N, N).data;
    // wall: light and nearly colourless, reached from the top and sides (so light patches on the figure stay)
    const like = new Uint8Array(N * N), wall = new Float32Array(N * N), q = [];
    for (let k = 0; k < N * N; k++) { const r = d[k * 4], g = d[k * 4 + 1], b = d[k * 4 + 2]; like[k] = 0.3 * r + 0.55 * g + 0.15 * b > 62 && r - b < 46 ? 1 : 0; }
    const seed = (x, y) => { const k = y * N + x; if (like[k] && !wall[k]) { wall[k] = 1; q.push(k); } };
    for (let i = 0; i < N; i++) { seed(i, 0); seed(0, i); seed(N - 1, i); }
    while (q.length) { const k = q.pop(), x = k % N, y = (k / N) | 0;
      if (x > 0) seed(x - 1, y); if (x < N - 1) seed(x + 1, y); if (y > 0) seed(x, y - 1); if (y < N - 1) seed(x, y + 1); }
    // soften the mask with a few box blurs, so the figure melts into the wall instead of being cut out
    let fig = Float32Array.from(wall, (w) => 1 - w);
    for (let pass = 0; pass < 3; pass++) {
      const nx = new Float32Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let s = 0, c = 0;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < N && yy < N) { s += fig[yy * N + xx]; c++; } }
        nx[y * N + x] = s / c;
      }
      fig = nx;
    }
    const out = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N - 0.5, v = (y + 0.5) / N - 0.5, rr = Math.hypot(u, v);
      if (rr > 0.53) continue;                                       // a little past the frame, so tilting never shows a gap
      const k = y * N + x, r = d[k * 4], g = d[k * 4 + 1], b = d[k * 4 + 2];
      const L = (0.3 * r + 0.55 * g + 0.15 * b) / 255, l0 = cl((L - 0.1) / 0.55);
      const f = fig[k];
      // depth (fraction of the frame): the figure floats as a shallow layer in front of the wall, no bulge,
      // so turning it gives parallax without making the face look inflated
      const z = f * (0.035 + 0.015 * l0) - 0.015;
      out.push({ u, v, z, f, l0, rr, ph: Math.random() * 6.283,
        // start: a point on a sphere
        sa: Math.random() * 6.283, sb: Math.acos(2 * Math.random() - 1),
        dl: 0.1 + rr * 1.1 + Math.random() * 0.25 });
    }
    return out;
  }

  function palette() {
    light = document.documentElement.getAttribute("data-theme") === "light";
    const lo = light ? [70, 56, 44] : [92, 68, 28], hi = light ? [138, 90, 28] : [255, 232, 176];
    pal = [];
    for (let i = 0; i < LEVELS; i++) { const k = i / (LEVELS - 1); pal.push(`rgb(${lo.map((v, j) => Math.round(v + (hi[j] - v) * k)).join(",")})`); }
    dots.forEach((p) => {
      const sm = p.l0 * p.l0 * (3 - 2 * p.l0);
      // tone of the figure; the wall is kept quiet so the face leads
      const tone = light ? 1 - sm : sm;
      p.tone = p.f * tone + (1 - p.f) * (light ? 0.22 : 0.18 + 0.12 * p.l0);
      p.base = (0.38 + 0.62 * Math.pow(p.tone, 0.8)) * (0.55 + 0.45 * p.f);   // dot radius, in cells
    });
  }

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return false;
    dpr = Math.min(2, window.devicePixelRatio || 1); size = r.width;
    canvas.width = canvas.height = Math.round(size * dpr);
    return true;
  }

  function draw(t, dt) {
    const S = size, cell = S / N, D = S * 5;
    // where the relief is turned: toward the pointer while it moves, a slow sway when idle
    const idle = cl((t - aim.at - 2.5) / 2);
    const tx = (1 - idle) * aim.x + idle * 0.04 * Math.sin(t * 0.33);
    const ty = (1 - idle) * aim.y + idle * 0.12 * Math.sin(t * 0.21);
    const kk = 1 - Math.exp(-dt * 3.2);            // smooth follow, independent of frame rate
    rot.x += (tx - rot.x) * kk; rot.y += (ty - rot.y) * kk;
    const cx = Math.cos(rot.x), sx = Math.sin(rot.x), cy = Math.cos(rot.y), sy = Math.sin(rot.y);
    const spin = t * 0.5, sweep = ((t * 0.09) % 1.7) - 0.35;   // light passes every ~19 s
    const paths = Array.from({ length: LEVELS }, () => new Path2D());
    for (const p of dots) {
      const k = still ? 1 : ease(cl((t - p.dl) / 1.5));
      // home position in the relief
      let x = p.u * S, y = p.v * S, z = p.z * S;
      if (k < 1) {                                   // gather from a turning sphere
        const R = S * 0.36, a = p.sa + spin;
        const qx = R * Math.sin(p.sb) * Math.cos(a), qy = R * Math.cos(p.sb), qz = R * Math.sin(p.sb) * Math.sin(a);
        x = qx + (x - qx) * k; y = qy + (y - qy) * k; z = qz + (z - qz) * k;
      }
      // turn: around Y, then X
      const x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
      const y1 = y * cx - z1 * sx, z2 = y * sx + z1 * cx;
      const f = D / (D - z2);
      const X = S / 2 + x1 * f, Y = S / 2 + y1 * f;
      // brighter when nearer, plus the passing light; a faint shimmer
      const band = Math.exp(-Math.pow((p.u + p.v * 0.6) * 0.8 - sweep, 2) / 0.006);
      let tone = p.tone + (z2 / S) * 0.6 + band * 0.22 * k + (still ? 0 : 0.03 * Math.sin(t * 1.1 + p.ph));
      if (k < 1) tone = tone * k + (0.55 + 0.45 * Math.sin(p.ph)) * (1 - k);
      const rad = Math.max(0.35, cell * 0.5 * (p.base * k + 0.5 * (1 - k)) * f);
      const path = paths[Math.round(cl(tone) * (LEVELS - 1))];
      path.moveTo(X + rad, Y); path.arc(X, Y, rad, 0, 6.2832);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, S, S);
    for (let i = 0; i < LEVELS; i++) { ctx.fillStyle = pal[i]; ctx.fill(paths[i]); }
  }

  let skip = false;
  function frame(now) {
    if (!running) return;
    if (!t0) t0 = now;
    const t = (now - t0) / 1000;
    // once gathered and idle, the sway is slow enough to draw every other frame (kinder to phones)
    skip = !skip && t > 4 && t - aim.at > 4;
    if (!skip) { const dt = last ? Math.min(0.1, (now - last) / 1000) : 0.016; last = now; draw(t, dt); }
    raf = requestAnimationFrame(frame);
  }
  let pausedAt = 0;
  function start() {
    if (still) { draw(99, 1); return; }
    if (running || !visible || document.hidden) return;
    if (t0 && pausedAt) t0 += performance.now() - pausedAt;   // carry on where it stopped, without a jump
    running = true; last = 0; raf = requestAnimationFrame(frame);
  }
  function stop() { if (running) pausedAt = performance.now(); running = false; cancelAnimationFrame(raf); }

  function init() {
    if (!resize()) return;
    N = size < 340 ? 84 : 100;
    try { dots = sample(); } catch (e) { return; }   // e.g. opened from file://, where the image can't be read
    if (!dots.length) return;
    palette();
    box.classList.add("is-dots");
    start();
  }

  // the pointer anywhere near the portrait tilts it (up to about 20 degrees)
  window.addEventListener("pointermove", (e) => {
    if (!size) return;
    const r = canvas.getBoundingClientRect();
    const nx = (e.clientX - (r.left + r.width / 2)) / (r.width * 1.1), ny = (e.clientY - (r.top + r.height / 2)) / (r.height * 1.1);
    if (Math.abs(nx) > 2 || Math.abs(ny) > 2) return;
    aim.y = Math.max(-1, Math.min(1, nx)) * 0.24; aim.x = -Math.max(-1, Math.min(1, ny)) * 0.16;
    aim.at = t0 ? (performance.now() - t0) / 1000 : 0;
  }, { passive: true });
  window.addEventListener("resize", () => { if (dots.length && resize() && still) draw(99, 1); });
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { visible = es[0].isIntersecting; visible ? start() : stop(); }).observe(canvas);
  new MutationObserver(() => { if (dots.length) { palette(); if (still) draw(99, 1); } }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  if (img.complete && img.naturalWidth) init(); else img.addEventListener("load", init, { once: true });
})();

// Fireflies ----------------------------------------------------------------
// Glowing gold motes in the hero: a few drift around the portrait all the time, and moving the pointer (or a finger)
// over the hero leaves a short trail of them that rise, flicker and fade. Drawn on a canvas that ignores clicks.
(function () {
  const hero = document.querySelector(".hero"), canvas = document.getElementById("fireflies");
  if (!hero || !canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  let W = 0, H = 0, dpr = 1, raf = 0, running = false, visible = true, last = 0, light = false;
  const flies = [], MAX = 140;
  let sprite;
  function makeSprite() {                       // one soft glow, reused for every firefly
    light = document.documentElement.getAttribute("data-theme") === "light";
    sprite = document.createElement("canvas"); sprite.width = sprite.height = 64;
    const g = sprite.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    if (light) { gr.addColorStop(0, "rgba(160,96,20,0.95)"); gr.addColorStop(0.25, "rgba(184,120,30,0.45)"); gr.addColorStop(1, "rgba(184,120,30,0)"); }
    else { gr.addColorStop(0, "rgba(255,246,210,1)"); gr.addColorStop(0.18, "rgba(255,214,120,0.85)"); gr.addColorStop(0.45, "rgba(227,180,90,0.25)"); gr.addColorStop(1, "rgba(227,180,90,0)"); }
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  }
  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  function portraitCentre() {
    const p = document.getElementById("dot-portrait"), c = canvas.getBoundingClientRect();
    if (!p) return [W * 0.75, H * 0.45, 200];
    const r = p.getBoundingClientRect();
    return [r.left - c.left + r.width / 2, r.top - c.top + r.height / 2, r.width / 2];
  }
  // wanderers: orbit loosely around the portrait
  const wanderers = Array.from({ length: 16 }, () => ({ a: Math.random() * 6.283, sp: (0.05 + Math.random() * 0.08) * (Math.random() < 0.5 ? -1 : 1),
    rr: 1.05 + Math.random() * 0.45, wob: Math.random() * 6.283, size: 5 + Math.random() * 6, ph: Math.random() * 6.283 }));
  function spawn(x, y, n) {
    for (let i = 0; i < n && flies.length < MAX; i++) {
      const a = Math.random() * 6.283, v = 8 + Math.random() * 22;
      flies.push({ x: x + (Math.random() - 0.5) * 10, y: y + (Math.random() - 0.5) * 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 14,
        life: 0, max: 1.1 + Math.random() * 1.3, size: 6 + Math.random() * 9, ph: Math.random() * 6.283 });
    }
  }
  let px = null, py = null;
  hero.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (px === null || Math.hypot(x - px, y - py) > 9) { spawn(x, y, 2); px = x; py = y; }
    start();
  }, { passive: true });
  hero.addEventListener("pointerleave", () => { px = py = null; });

  function frame(now) {
    if (!running) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now;
    const t = now / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = light ? "source-over" : "lighter";
    const [cx, cy, R] = portraitCentre();
    for (const w of wanderers) {
      w.a += w.sp * dt; w.wob += dt * 0.7;
      const rad = R * (w.rr + 0.08 * Math.sin(w.wob * 1.3));
      const x = cx + Math.cos(w.a) * rad + 10 * Math.sin(w.wob), y = cy + Math.sin(w.a) * rad * 0.92 + 8 * Math.cos(w.wob * 0.8);
      const fl = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.7 + w.ph), 3);   // slow firefly pulse
      ctx.globalAlpha = fl * (light ? 0.6 : 0.9);
      const s = w.size * (0.8 + 0.4 * fl);
      ctx.drawImage(sprite, x - s, y - s, s * 2, s * 2);
    }
    for (let i = flies.length - 1; i >= 0; i--) {
      const f = flies[i];
      f.life += dt;
      if (f.life > f.max) { flies.splice(i, 1); continue; }
      f.vx *= 1 - 1.6 * dt; f.vy = f.vy * (1 - 1.6 * dt) - 10 * dt;                 // slow down, drift upward
      f.x += (f.vx + 6 * Math.sin(t * 3 + f.ph)) * dt; f.y += f.vy * dt;
      const k = f.life / f.max, fade = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
      ctx.globalAlpha = fade * (0.55 + 0.45 * Math.sin(t * 9 + f.ph) ** 2) * (light ? 0.7 : 1);
      const s = f.size * (0.6 + 0.4 * fade);
      ctx.drawImage(sprite, f.x - s, f.y - s, s * 2, s * 2);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    raf = requestAnimationFrame(frame);
  }
  function start() { if (running || !visible || document.hidden) return; running = true; last = 0; raf = requestAnimationFrame(frame); }
  function stop() { running = false; cancelAnimationFrame(raf); }
  makeSprite(); resize();
  window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  if ("IntersectionObserver" in window) new IntersectionObserver((es) => { visible = es[0].isIntersecting; visible ? start() : stop(); }).observe(hero);
  new MutationObserver(makeSprite).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  start();
})();
