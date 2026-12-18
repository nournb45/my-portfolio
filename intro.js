"use strict";

/* The About opening, played once on load (under 1.8 s):
   rule draws, portrait unmasks, then the text rises line by line and the
   margin note comes in last. Lines are measured after the web fonts load,
   wrapped in spans for the animation, then the original text is put back
   so it reflows normally afterwards. With reduced motion none of this runs. */
(function () {
  const root = document.documentElement;
  const about = document.getElementById("about");
  if (!about || !root.classList.contains("motion")) return;

  const FIRST_LINE_MS = 250;    // after the rule has started drawing
  const STEP_MS = 70;           // stagger between lines
  const LAST_LINE_MS = 950;     // cap so the whole sequence stays under 1.8 s
  const DONE_MS = 1800;

  const textEls = Array.from(about.querySelectorAll("[data-lines]"));
  const actions = about.querySelector(".about-actions");

  // Wrap every word in a span, group the words by their top edge, and
  // rebuild the element as one block span per visual line.
  function splitLines(el) {
    const original = Array.from(el.childNodes);
    const words = [];
    el.replaceChildren();
    original.forEach(function (node) {
      if (node.nodeType !== Node.TEXT_NODE) {
        el.appendChild(node);
        words.push(node);
        return;
      }
      node.textContent.split(/(\s+)/).forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          el.appendChild(document.createTextNode(part));
        } else {
          const w = document.createElement("span");
          w.textContent = part;
          el.appendChild(w);
          words.push(w);
        }
      });
    });

    const lineOf = new Map();
    let count = 0;
    let lastTop = null;
    words.forEach(function (w) {
      const top = w.getBoundingClientRect().top;
      if (lastTop === null || Math.abs(top - lastTop) > 3) { count += 1; lastTop = top; }
      lineOf.set(w, count - 1);
    });

    const lines = [];
    for (let i = 0; i < count; i++) {
      const span = document.createElement("span");
      span.className = "line";
      lines.push(span);
    }
    let current = 0;
    Array.from(el.childNodes).forEach(function (node) {
      if (lineOf.has(node)) current = lineOf.get(node);
      lines[current].appendChild(node);
    });
    el.replaceChildren.apply(el, lines);
    return { el: el, original: original, lines: lines };
  }

  function play() {
    const split = textEls.map(splitLines);
    const all = split.reduce(function (acc, s) { return acc.concat(s.lines); }, []);
    const step = all.length > 1 ? Math.min(STEP_MS, (LAST_LINE_MS - FIRST_LINE_MS) / (all.length - 1)) : 0;
    all.forEach(function (line, i) {
      line.style.setProperty("--d", Math.round(FIRST_LINE_MS + i * step) + "ms");
    });
    if (actions) actions.style.setProperty("--d", Math.round(FIRST_LINE_MS + all.length * step) + "ms");

    about.classList.add("intro-run");

    setTimeout(function () {
      split.forEach(function (s) { s.el.replaceChildren.apply(s.el, s.original); });
      about.classList.remove("intro-run");
      about.classList.add("intro-done");
    }, DONE_MS);
  }

  // Line breaks depend on the web fonts, so wait for the ones used here (but not for long)
  const fontsReady = document.fonts && document.fonts.load
    ? Promise.all(["400 1em Newsreader", "italic 400 1em Newsreader", "400 1em Inter", "400 1em 'IBM Plex Mono'"]
        .map(function (f) { return document.fonts.load(f); }))
    : Promise.resolve();
  Promise.race([fontsReady, new Promise(function (r) { setTimeout(r, 1200); })]).catch(function () {}).then(function () {
    requestAnimationFrame(play);
  });

  /* Desktop only: the portrait drifts a little slower than the text (max 20px) */
  const portrait = about.querySelector(".portrait");
  const wide = window.matchMedia("(min-width: 961px)");
  let ticking = false;
  function updateParallax() {
    ticking = false;
    portrait.style.translate = wide.matches ? "0 " + Math.min(20, window.scrollY * 0.06).toFixed(1) + "px" : "";
  }
  window.addEventListener("scroll", function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(updateParallax);
  }, { passive: true });
  wide.addEventListener("change", updateParallax);
})();
