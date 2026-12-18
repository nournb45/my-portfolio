"use strict";

/* Grad-CAM before/after: drag (touch or mouse), hover with a mouse, or use the
   arrow keys on the hidden range input. Left of the handle shows the heatmap. */
(function () {
  const stage = document.querySelector(".gc-stage");
  if (!stage) return;
  const range = stage.querySelector(".gc-range");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  let dragging = false;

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
    dragging = true;
    if (e.pointerType !== "touch") stage.setPointerCapture(e.pointerId);
    setPos(fromEvent(e));
  });
  stage.addEventListener("pointermove", function (e) {
    if (dragging || (e.pointerType === "mouse" && finePointer)) setPos(fromEvent(e));
  });
  ["pointerup", "pointercancel"].forEach(function (type) {
    stage.addEventListener(type, function () { dragging = false; });
  });
  range.addEventListener("input", function () { setPos(parseFloat(range.value)); });
  stage.addEventListener("click", function () { range.focus({ preventScroll: true }); });

  setPos(50);
})();
