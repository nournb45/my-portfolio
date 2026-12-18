/* ============================================================
   "Try the model": runs results/mobilenet_v2.onnx in the browser.
   Nothing heavy loads until the visitor opens the demo:
   - onnxruntime-web (WebAssembly build, ~3 MB compressed) from jsDelivr
   - models/mobilenet_v2.onnx (8.9 MB) from this site
   Preprocessing matches src/data.py tfms(train=False):
   grayscale -> 3 channels, 224x224, ImageNet mean/std.
   The sample PNGs are already 224x224 test-split images.
   ============================================================ */
"use strict";

(function () {
  const toggle = document.getElementById("demo-toggle");
  const panel = document.getElementById("demo-panel");
  if (!toggle || !panel) return;

  const ORT_VERSION = "1.31.1";
  const ORT_BASE = "https://cdn.jsdelivr.net/npm/onnxruntime-web@" + ORT_VERSION + "/dist/";
  const MODEL_URL = "models/mobilenet_v2.onnx";
  const CLASSES = ["crazing", "inclusion", "patches", "pitted surface", "rolled-in scale", "scratches"];
  const MEAN = [0.485, 0.456, 0.406];
  const STD = [0.229, 0.224, 0.225];
  const SIZE = 224;

  const statusEl = document.getElementById("demo-status");
  const resultEl = document.getElementById("demo-result");
  const predEl = document.getElementById("demo-pred");
  const confEl = document.getElementById("demo-conf");
  const barsEl = document.getElementById("demo-bars");
  const metaEl = document.getElementById("demo-meta");
  const samples = Array.from(panel.querySelectorAll(".demo-sample"));

  let sessionPromise = null;
  let warmedUp = false;
  let busy = false;

  function setStatus(text, isError) {
    statusEl.textContent = text;
    statusEl.classList.toggle("is-error", !!isError);
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.crossOrigin = "anonymous";
      s.onload = resolve;
      s.onerror = function () { reject(new Error("Could not load " + src)); };
      document.head.appendChild(s);
    });
  }

  function getSession() {
    if (sessionPromise) return sessionPromise;
    sessionPromise = (async function () {
      if (!window.ort) await loadScript(ORT_BASE + "ort.wasm.min.js");
      const ort = window.ort;
      ort.env.wasm.wasmPaths = ORT_BASE;
      ort.env.wasm.numThreads = 1;   // GitHub Pages is not cross-origin isolated, so no threads
      return ort.InferenceSession.create(MODEL_URL, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
    })();
    sessionPromise.catch(function () { sessionPromise = null; });   // allow a retry
    return sessionPromise;
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      const img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error("Could not load " + src)); };
      img.src = src;
    });
  }

  function toTensor(img) {
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, SIZE, SIZE);
    const px = ctx.getImageData(0, 0, SIZE, SIZE).data;
    const n = SIZE * SIZE;
    const data = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
      const gray = (r * 299 + g * 587 + b * 114) / 1000 / 255;   // PIL "L" conversion
      data[i] = (gray - MEAN[0]) / STD[0];
      data[n + i] = (gray - MEAN[1]) / STD[1];
      data[2 * n + i] = (gray - MEAN[2]) / STD[2];
    }
    return new window.ort.Tensor("float32", data, [1, 3, SIZE, SIZE]);
  }

  function softmax(logits) {
    const max = Math.max.apply(null, logits);
    const exps = logits.map(function (v) { return Math.exp(v - max); });
    const sum = exps.reduce(function (a, b) { return a + b; }, 0);
    return exps.map(function (v) { return v / sum; });
  }

  function render(probs, trueLabel, ms) {
    const top = probs.indexOf(Math.max.apply(null, probs));
    predEl.textContent = CLASSES[top];
    confEl.textContent = (probs[top] * 100).toFixed(1) + "% confidence";

    barsEl.replaceChildren();
    probs
      .map(function (p, i) { return { p: p, i: i }; })
      .sort(function (a, b) { return b.p - a.p; })
      .forEach(function (o) {
        const li = document.createElement("li");
        if (o.i === top) li.className = "is-top";
        const name = document.createElement("span");
        name.textContent = CLASSES[o.i];
        const bar = document.createElement("span");
        bar.className = "bar";
        bar.setAttribute("aria-hidden", "true");
        const fill = document.createElement("span");
        fill.style.width = Math.max(0.5, o.p * 100).toFixed(1) + "%";
        bar.appendChild(fill);
        const pct = document.createElement("span");
        pct.className = "pct";
        pct.textContent = (o.p * 100).toFixed(1) + "%";
        li.append(name, bar, pct);
        barsEl.appendChild(li);
      });

    const correct = CLASSES[top] === trueLabel;
    metaEl.textContent =
      "True label: " + trueLabel + (correct ? " (correct)" : " (incorrect)") +
      " · Inference: " + ms.toFixed(1) + " ms in your browser (WebAssembly, 1 thread). " +
      "The 3.6 ms figure was measured with native ONNX Runtime on a laptop CPU.";
    resultEl.hidden = false;
    setStatus("Predicted " + CLASSES[top] + " with " + (probs[top] * 100).toFixed(1) + "% confidence in " + ms.toFixed(1) + " ms.");
  }

  async function run(button) {
    if (busy) return;
    busy = true;
    samples.forEach(function (b) {
      b.setAttribute("aria-pressed", String(b === button));
      b.disabled = true;
    });
    try {
      if (!sessionPromise || !warmedUp) setStatus("Loading the model and runtime (about 12 MB, first time only)…");
      const session = await getSession();
      const img = await loadImage(button.getAttribute("data-src"));
      const input = toTensor(img);
      const feeds = {};
      feeds[session.inputNames[0]] = input;

      if (!warmedUp) {                 // first run compiles kernels: don't count it
        setStatus("Warming up the model…");
        await session.run(feeds);
        warmedUp = true;
      }
      setStatus("Running…");
      const t0 = performance.now();
      const out = await session.run(feeds);
      const ms = performance.now() - t0;
      const logits = Array.from(out[session.outputNames[0]].data);
      render(softmax(logits), button.getAttribute("data-true"), ms);
    } catch (err) {
      console.error("Demo failed:", err);
      setStatus("We couldn’t run the model in this browser. The code is on GitHub if you’d like to try it locally.", true);
    } finally {
      samples.forEach(function (b) { b.disabled = false; });
      busy = false;
    }
  }

  toggle.addEventListener("click", function () {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    panel.hidden = !open;
    toggle.textContent = open ? "Hide the demo" : "Try the model in your browser";
    if (open) getSession().catch(function () {});   // start downloading while the visitor picks an image
  });

  samples.forEach(function (b) {
    b.addEventListener("click", function () { run(b); });
  });
})();
