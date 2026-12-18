"use strict";

/* Grad-CAM before/after: drag (touch or mouse), hover with a mouse, or use the
   arrow keys on the hidden range input. Left of the handle shows the heatmap.
   It swipes once by itself the first time it comes into view. */
(function () {
  const stage = document.querySelector(".gc-stage");
  if (!stage) return;
  const range = stage.querySelector(".gc-range");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  let dragging = false;
  let touched = false;   // once the visitor moves the slider, the sweep stops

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

  stage.addEventListener("pointerdown", function (e) {
    touched = true;
    dragging = true;
    if (e.pointerType !== "touch") stage.setPointerCapture(e.pointerId);
    setPos(fromEvent(e));
  });
  stage.addEventListener("pointermove", function (e) {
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

  // One gentle swipe the first time it scrolls into view (not with reduced motion)
  if (!document.documentElement.classList.contains("motion") || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver(function (entries) {
    if (!entries[0].isIntersecting) return;
    io.disconnect();
    const keys = [[0, 50], [700, 88], [1500, 12], [2200, 50]];   // [ms, position %]
    let start = 0;
    function frame(now) {
      if (touched) return;
      if (!start) start = now;
      const t = now - start;
      let k = 1;
      while (k < keys.length - 1 && t > keys[k][0]) k++;
      const t1 = keys[k - 1][0], v1 = keys[k - 1][1], t2 = keys[k][0], v2 = keys[k][1];
      const p = Math.min(1, Math.max(0, (t - t1) / (t2 - t1)));
      const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      setPos(v1 + (v2 - v1) * eased);
      if (t < keys[keys.length - 1][0]) requestAnimationFrame(frame);
    }
    setTimeout(function () { requestAnimationFrame(frame); }, 300);
  }, { threshold: 0.55 });
  io.observe(stage);
})();
