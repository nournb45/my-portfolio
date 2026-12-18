/* ============================================================
   Motion: five moments that tell the story, nothing else moves.
   1. Hero neural network   2. Name decode   3. Stats count-up
   4. Grad-CAM reveal        5. Card tilt + scroll reveal
   All of it respects prefers-reduced-motion (final state shown at once).
   ============================================================ */
"use strict";

(function () {
  const root = document.documentElement;
  const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = reduceQuery.matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const hasIO = "IntersectionObserver" in window;

  function cssVar(name) {
    return getComputedStyle(root).getPropertyValue(name).trim();
  }

  function hexToRgb(hex) {
    const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex);
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [45, 212, 191];
  }

  /* ----------------------------------------------------------
     1. Hero: node-and-edge network on a canvas
     ---------------------------------------------------------- */
  (function heroNetwork() {
    const canvas = document.querySelector(".hero-net");
    if (!canvas || !canvas.getContext) return;
    const hero = canvas.parentElement;
    const ctx = canvas.getContext("2d");

    const small = window.matchMedia("(max-width: 760px)").matches || !finePointer;
    const SPEED = small ? 0.35 : 1;           // drift speed multiplier
    const FRAME_MS = small ? 1000 / 30 : 0;   // cap mobile at ~30 fps

    let W = 0, H = 0, dpr = 1;
    let nodes = [], edges = [], pulses = [];
    let accent = [45, 212, 191], muted = [154, 167, 181], isLight = false;
    let mouse = { x: -9999, y: -9999, active: false };
    let running = false, visible = true, rafId = 0, lastFrame = 0, lastSpawn = 0;
    let t0 = performance.now();

    function readColors() {
      accent = hexToRgb(cssVar("--accent"));
      muted = hexToRgb(cssVar("--text-muted"));
      isLight = root.getAttribute("data-theme") === "light";
    }

    function build() {
      const rect = hero.getBoundingClientRect();
      W = Math.max(1, Math.round(rect.width));
      H = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Layers like a network: columns of nodes, denser on the right side
      const layers = small ? 5 : 7;
      const startX = W * (small ? 0.08 : 0.3);
      const span = W - startX - W * 0.04;
      nodes = [];
      for (let l = 0; l < layers; l++) {
        const count = small ? 4 + (l % 2) : 5 + ((l * 3) % 3);
        for (let i = 0; i < count; i++) {
          const ax = startX + (span * l) / (layers - 1) + (Math.random() - 0.5) * 30;
          const ay = H * 0.12 + ((H * 0.76) * (i + 0.5)) / count + (Math.random() - 0.5) * 24;
          nodes.push({
            layer: l, ax: ax, ay: ay, x: ax, y: ay,
            r: 1.6 + Math.random() * 1.6,
            phase: Math.random() * Math.PI * 2,
            amp: 6 + Math.random() * 10,
            energy: 0
          });
        }
      }
      // Connect each node to its 2 nearest nodes in the next layer
      edges = [];
      nodes.forEach(function (a, ia) {
        const next = nodes
          .map(function (b, ib) { return { b: b, ib: ib }; })
          .filter(function (o) { return o.b.layer === a.layer + 1; })
          .sort(function (p, q) { return Math.abs(p.b.ay - a.ay) - Math.abs(q.b.ay - a.ay); })
          .slice(0, 2);
        next.forEach(function (o) { edges.push({ a: ia, b: o.ib, glow: 0 }); });
      });
      pulses = [];
    }

    function spawnPulse(fromNode) {
      if (pulses.length > (small ? 4 : 14)) return;
      const outgoing = edges.filter(function (e) { return e.a === fromNode; });
      if (!outgoing.length) return;
      const e = outgoing[(Math.random() * outgoing.length) | 0];
      pulses.push({ edge: e, t: 0, speed: (0.008 + Math.random() * 0.006) * SPEED });
    }

    function nearestNode(x, y) {
      let best = -1, bd = Infinity;
      nodes.forEach(function (n, i) {
        const d = (n.x - x) * (n.x - x) + (n.y - y) * (n.y - y);
        if (d < bd) { bd = d; best = i; }
      });
      return { index: best, dist: Math.sqrt(bd) };
    }

    function draw(now) {
      const time = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);

      // Drift around anchors
      nodes.forEach(function (n) {
        n.x = n.ax + Math.cos(time * 0.25 * SPEED + n.phase) * n.amp;
        n.y = n.ay + Math.sin(time * 0.2 * SPEED + n.phase * 1.3) * n.amp;
        n.energy *= 0.94;
      });

      const baseAlpha = isLight ? 0.16 : 0.12;
      const R = 170; // cursor influence radius

      // Edges
      ctx.lineWidth = 1;
      edges.forEach(function (e) {
        const a = nodes[e.a], b = nodes[e.b];
        let near = 0;
        if (mouse.active) {
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          const d = Math.hypot(mx - mouse.x, my - mouse.y);
          near = Math.max(0, 1 - d / R);
        }
        e.glow = Math.max(e.glow * 0.93, near);
        const alpha = baseAlpha + e.glow * 0.5;
        const c = e.glow > 0.02 ? accent : muted;
        ctx.strokeStyle = "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + alpha.toFixed(3) + ")";
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      });

      // Pulses: signals passing from layer to layer
      for (let i = pulses.length - 1; i >= 0; i--) {
        const p = pulses[i];
        p.t += p.speed * (FRAME_MS ? 2 : 1);
        const a = nodes[p.edge.a], b = nodes[p.edge.b];
        if (p.t >= 1) {
          b.energy = 1;
          pulses.splice(i, 1);
          if (Math.random() < 0.75) spawnPulse(p.edge.b);   // keep travelling to the next layer
          continue;
        }
        const x = a.x + (b.x - a.x) * p.t, y = a.y + (b.y - a.y) * p.t;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 7);
        g.addColorStop(0, "rgba(" + accent.join(",") + ",0.9)");
        g.addColorStop(1, "rgba(" + accent.join(",") + ",0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
      }

      // Nodes
      nodes.forEach(function (n) {
        const e = n.energy;
        const c = e > 0.05 ? accent : muted;
        ctx.fillStyle = "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + (0.35 + e * 0.6).toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + e * 1.5, 0, Math.PI * 2);
        ctx.fill();
      });

      // Spawn new signals: from the cursor area when hovering, otherwise slowly from the input layer
      const interval = mouse.active ? 260 : small ? 2400 : 1400;
      if (now - lastSpawn > interval) {
        lastSpawn = now;
        if (mouse.active) {
          const nn = nearestNode(mouse.x, mouse.y);
          if (nn.index >= 0 && nn.dist < R) { nodes[nn.index].energy = 1; spawnPulse(nn.index); }
        } else {
          const inputs = nodes.map(function (n, i) { return n.layer === 0 ? i : -1; }).filter(function (i) { return i >= 0; });
          spawnPulse(inputs[(Math.random() * inputs.length) | 0]);
        }
      }
    }

    function loop(now) {
      rafId = 0;
      if (!running) return;
      if (!FRAME_MS || now - lastFrame >= FRAME_MS) {
        lastFrame = now;
        draw(now);
      }
      rafId = requestAnimationFrame(loop);
    }

    function update() {
      const shouldRun = !reduced && visible && !document.hidden;
      if (shouldRun && !running) {
        running = true;
        if (!rafId) rafId = requestAnimationFrame(loop);
      } else if (!shouldRun && running) {
        running = false;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    readColors();
    build();
    draw(performance.now());   // one static frame (also the reduced-motion state)

    if (reduced) return;

    if (hasIO) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        update();
      }).observe(hero);
    }
    document.addEventListener("visibilitychange", update);

    if ("ResizeObserver" in window) {
      let lastW = W;
      new ResizeObserver(function () {
        const w = Math.round(hero.getBoundingClientRect().width);
        if (w !== lastW) { lastW = w; build(); draw(performance.now()); }
        else {
          // height-only change (e.g. mobile URL bar): resize without re-randomising
          const h = Math.round(hero.getBoundingClientRect().height);
          if (h !== H) { build(); draw(performance.now()); }
        }
      }).observe(hero);
    }

    new MutationObserver(function () { readColors(); if (!running) draw(performance.now()); })
      .observe(root, { attributes: true, attributeFilter: ["data-theme"] });

    if (finePointer) {
      hero.addEventListener("pointermove", function (e) {
        const r = hero.getBoundingClientRect();
        mouse.x = e.clientX - r.left;
        mouse.y = e.clientY - r.top;
        mouse.active = true;
      });
      hero.addEventListener("pointerleave", function () { mouse.active = false; });
    }

    update();
  })();

  /* ----------------------------------------------------------
     2. Decode: scrambled characters resolve into the real text once
     ---------------------------------------------------------- */
  (function decode() {
    const els = document.querySelectorAll("[data-decode]");
    if (!els.length || reduced) return;
    const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789<>/{}[]#%&*+=";
    const DURATION = 850;

    els.forEach(function (el) {
      const text = el.textContent;
      const delay = parseInt(el.getAttribute("data-decode-delay") || "0", 10);

      // Real text stays in the DOM (for screen readers, copy/paste, SEO); the overlay is decorative
      el.textContent = "";
      const real = document.createElement("span");
      real.className = "decode-text";
      real.textContent = text;
      const overlay = document.createElement("span");
      overlay.className = "decode-overlay";
      overlay.setAttribute("aria-hidden", "true");
      el.appendChild(real);
      el.appendChild(overlay);
      el.classList.add("is-decoding");

      // Each character settles at its own time, roughly left to right
      const settle = Array.from(text).map(function (_, i) {
        return (i / text.length) * DURATION * 0.7 + Math.random() * DURATION * 0.3;
      });
      const spans = Array.from(text).map(function (ch) {
        const s = document.createElement("span");
        s.textContent = ch;
        overlay.appendChild(s);
        return s;
      });

      let start = 0, lastSwap = 0;
      function frame(now) {
        if (!start) start = now + delay;
        const t = now - start;
        const swap = now - lastSwap > 45;
        if (swap) lastSwap = now;
        let done = true;
        Array.from(text).forEach(function (ch, i) {
          if (ch === " ") return;
          if (t >= settle[i]) {
            if (spans[i].textContent !== ch) { spans[i].textContent = ch; spans[i].className = ""; }
          } else {
            done = false;
            if (swap && t > -delay) {
              spans[i].textContent = GLYPHS[(Math.random() * GLYPHS.length) | 0];
              spans[i].className = "is-scrambled";
            }
          }
        });
        if (done) {
          overlay.remove();
          el.classList.remove("is-decoding");
          return;
        }
        requestAnimationFrame(frame);
      }
      // Start scrambled immediately so the real text never flashes first
      spans.forEach(function (s, i) {
        if (text[i] !== " ") { s.textContent = GLYPHS[(Math.random() * GLYPHS.length) | 0]; s.className = "is-scrambled"; }
      });
      requestAnimationFrame(frame);
    });
  })();

  /* ----------------------------------------------------------
     3. Stats: count up once when scrolled into view
     ---------------------------------------------------------- */
  (function countUp() {
    const stats = document.querySelectorAll(".stat");
    if (!stats.length || reduced || !hasIO) return;
    const DURATION = 1100;
    const ease = function (t) { return 1 - Math.pow(1 - t, 3); };

    stats.forEach(function (stat) {
      const valueEl = stat.querySelector("[data-count]");
      if (!valueEl) return;
      const target = parseFloat(valueEl.getAttribute("data-count"));
      const decimals = (valueEl.getAttribute("data-count").split(".")[1] || "").length;
      const suffix = valueEl.getAttribute("data-suffix") || "";
      const finalText = valueEl.textContent;

      // Reserve the final width so nothing shifts while counting
      valueEl.style.minWidth = valueEl.getBoundingClientRect().width + "px";
      stat.classList.add("is-pending");
      valueEl.textContent = (0).toFixed(decimals) + suffix;

      const io = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) return;
        io.disconnect();
        stat.classList.remove("is-pending");
        stat.classList.add("is-counting");
        let start = 0;
        function frame(now) {
          if (!start) start = now;
          const p = Math.min(1, (now - start) / DURATION);
          valueEl.textContent = (target * ease(p)).toFixed(decimals) + suffix;
          if (p < 1) requestAnimationFrame(frame);
          else valueEl.textContent = finalText;
        }
        requestAnimationFrame(frame);
      }, { threshold: 0.6 });
      io.observe(stat);
    });
  })();

  /* ----------------------------------------------------------
     4. Grad-CAM before/after: drag, hover (mouse) or keyboard
     ---------------------------------------------------------- */
  (function gradcam() {
    const stage = document.querySelector(".gc-stage");
    if (!stage) return;
    const range = stage.querySelector(".gc-range");
    let touched = false;

    function setPos(pct) {
      pct = Math.max(0, Math.min(100, pct));
      stage.style.setProperty("--pos", pct + "%");
      range.value = String(Math.round(pct));
      range.setAttribute("aria-valuetext", Math.round(pct) + "% heatmap");
    }

    function fromEvent(e) {
      const r = stage.getBoundingClientRect();
      return ((e.clientX - r.left) / r.width) * 100;
    }

    let dragging = false;
    stage.addEventListener("pointerdown", function (e) {
      touched = true;
      dragging = true;
      if (e.pointerType !== "touch") stage.setPointerCapture(e.pointerId);
      setPos(fromEvent(e));
    });
    stage.addEventListener("pointermove", function (e) {
      // Mouse: follow the cursor on hover. Touch/pen: follow while dragging.
      if (dragging || (e.pointerType === "mouse" && finePointer)) {
        touched = true;
        setPos(fromEvent(e));
      }
    });
    ["pointerup", "pointercancel"].forEach(function (type) {
      stage.addEventListener(type, function () { dragging = false; });
    });
    range.addEventListener("input", function () { touched = true; setPos(parseFloat(range.value)); });
    stage.addEventListener("click", function () { range.focus({ preventScroll: true }); });

    setPos(50);

    // One gentle sweep the first time it scrolls into view: "see what the model sees"
    if (reduced || !hasIO) return;
    const io = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      const keys = [[0, 50], [700, 88], [1500, 12], [2200, 50]];
      let start = 0;
      function frame(now) {
        if (touched) return;
        if (!start) start = now;
        const t = now - start;
        let k = 1;
        while (k < keys.length - 1 && t > keys[k][0]) k++;
        const [t1, v1] = keys[k - 1], [t2, v2] = keys[k];
        const p = Math.min(1, Math.max(0, (t - t1) / (t2 - t1)));
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        setPos(v1 + (v2 - v1) * e);
        if (t < keys[keys.length - 1][0]) requestAnimationFrame(frame);
      }
      setTimeout(function () { requestAnimationFrame(frame); }, 300);
    }, { threshold: 0.55 });
    io.observe(stage);
  })();

  /* ----------------------------------------------------------
     5a. Cards: gentle 3D tilt + cursor spotlight (desktop only)
     ---------------------------------------------------------- */
  (function tilt() {
    if (reduced || !finePointer) return;
    document.querySelectorAll("[data-tilt]").forEach(function (card) {
      const max = parseFloat(card.getAttribute("data-tilt")) || 0;
      card.classList.add("tilt");
      let frame = 0;
      card.addEventListener("pointermove", function (e) {
        if (e.pointerType !== "mouse") return;
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        if (frame) return;
        frame = requestAnimationFrame(function () {
          frame = 0;
          card.classList.add("is-tilting");
          card.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
          card.style.setProperty("--my", (py * 100).toFixed(1) + "%");
          if (max > 0) {
            const rx = (0.5 - py) * max, ry = (px - 0.5) * max;
            card.style.transform = "perspective(900px) rotateX(" + rx.toFixed(2) + "deg) rotateY(" + ry.toFixed(2) + "deg) translateY(-3px)";
          }
        });
      });
      card.addEventListener("pointerleave", function () {
        if (frame) { cancelAnimationFrame(frame); frame = 0; }
        card.classList.remove("is-tilting");
        card.style.transform = "";
      });
    });
  })();

  /* ----------------------------------------------------------
     5b. Sections fade/slide in on scroll (once)
     ---------------------------------------------------------- */
  (function reveal() {
    if (reduced || !hasIO) return;
    const selector = [
      ".section > .eyebrow", ".section > h2", ".project-feature", ".project-placeholder",
      ".experience", ".card-grid > *", ".skill-group", ".learning-list > li",
      ".about", ".rec-form", ".contact-lead", ".contact-links"
    ].join(",");
    const targets = Array.from(document.querySelectorAll(selector));
    const viewH = window.innerHeight;

    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        io.unobserve(el);
        el.classList.add("is-in");
        // Hand the element back to normal styles once it has arrived (keeps tilt snappy)
        setTimeout(function () {
          el.classList.remove("reveal", "is-in");
          el.style.removeProperty("--reveal-delay");
        }, 1000);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });

    targets.forEach(function (el) {
      // Never hide what is already on screen at load: no flash, no layout shift
      if (el.getBoundingClientRect().top < viewH) return;
      const siblings = Array.from(el.parentElement.children).filter(function (c) { return c.matches(selector); });
      const index = Math.min(siblings.indexOf(el), 4);
      if (index > 0) el.style.setProperty("--reveal-delay", index * 90 + "ms");
      el.classList.add("reveal");
      io.observe(el);
    });
  })();
})();
