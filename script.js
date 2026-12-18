"use strict";

/* ---------- Theme toggle (dark by default, choice saved in localStorage) ---------- */
(function setupTheme() {
  const root = document.documentElement;
  const button = document.querySelector(".theme-toggle");
  const metaTheme = document.querySelector('meta[name="theme-color"]');

  function apply(theme) {
    root.setAttribute("data-theme", theme);
    button.setAttribute("aria-label", "Switch to " + (theme === "dark" ? "light" : "dark") + " theme");
    // Match the browser bar to the page background
    if (metaTheme) metaTheme.setAttribute("content", getComputedStyle(root).getPropertyValue("--bg").trim());
  }

  apply(root.getAttribute("data-theme") === "light" ? "light" : "dark");

  button.addEventListener("click", function () {
    const theme = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    apply(theme);
    try { localStorage.setItem("theme", theme); } catch (e) { /* storage blocked */ }
  });
})();

/* ---------- Navigation: phone menu and the current section ---------- */
(function setupNav() {
  const toggle = document.querySelector(".nav-toggle");
  const links = document.getElementById("nav-links");

  function setOpen(open) {
    toggle.setAttribute("aria-expanded", String(open));
    links.classList.toggle("is-open", open);
  }

  toggle.addEventListener("click", function () {
    setOpen(toggle.getAttribute("aria-expanded") !== "true");
  });
  links.addEventListener("click", function (e) {
    if (e.target.closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && links.classList.contains("is-open")) {
      setOpen(false);
      toggle.focus();
    }
  });

  // Mark the link of the section being read
  if (!("IntersectionObserver" in window)) return;
  const anchors = Array.from(links.querySelectorAll('a[href^="#"]'));
  const sections = anchors.map(function (a) { return document.querySelector(a.getAttribute("href")); });
  const io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      anchors.forEach(function (a, i) {
        if (sections[i] === entry.target) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
      });
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  sections.forEach(function (s) { if (s) io.observe(s); });
  // The intro isn't in the menu: nothing is marked while it's on screen
  const intro = document.getElementById("about");
  if (intro) {
    new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) anchors.forEach(function (a) { a.removeAttribute("aria-current"); });
    }, { rootMargin: "-45% 0px -50% 0px" }).observe(intro);
  }
})();

/* ---------- Section headings and cards fade in once (skipped with reduced motion) ---------- */
(function setupReveal() {
  if (!document.documentElement.classList.contains("motion") || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      io.unobserve(entry.target);
      entry.target.classList.add("is-in");
    });
  }, { threshold: 0.12 });
  document.querySelectorAll(".section-head, .card, .skill-list, .learning, .contact").forEach(function (el) {
    // Anything already on screen stays visible, so nothing flashes on load
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    el.classList.add("reveal");
    io.observe(el);
  });
})();

/* ---------- Recommendations (Supabase) ---------- */
(function setupRecommendations() {
  const TABLE = "recommendations";
  const RATE_LIMIT_KEY = "rec_last_submit";
  const RATE_LIMIT_MS = 60 * 60 * 1000; // one submission per browser per hour
  const MSG_MIN = 20;
  const MSG_MAX = 600;

  const statusEl = document.getElementById("rec-status");
  const emptyEl = document.getElementById("rec-empty");
  const listEl = document.getElementById("rec-list");
  const form = document.getElementById("rec-form");
  const submitBtn = document.getElementById("rec-submit");
  const feedbackEl = document.getElementById("rec-feedback");
  const nameEl = document.getElementById("rec-name");
  const roleEl = document.getElementById("rec-role");
  const linkedinEl = document.getElementById("rec-linkedin");
  const messageEl = document.getElementById("rec-message");
  const countEl = document.getElementById("rec-count");
  const honeypotEl = document.getElementById("rec-website");
  const submitLabel = submitBtn.textContent;

  const SUCCESS_TEXT = "Thanks! Your recommendation will show up here once I’ve approved it.";

  let client = null;
  const configured =
    typeof SUPABASE_URL === "string" &&
    typeof SUPABASE_ANON_KEY === "string" &&
    SUPABASE_URL.indexOf("YOUR-PROJECT-ID") === -1 &&
    SUPABASE_ANON_KEY.indexOf("YOUR-ANON-KEY") === -1;

  try {
    if (configured && window.supabase && typeof window.supabase.createClient === "function") {
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false }
      });
    }
  } catch (e) {
    client = null;
  }

  function setFeedback(text, type) {
    feedbackEl.textContent = text;
    feedbackEl.hidden = !text;
    feedbackEl.classList.toggle("is-success", type === "success");
    feedbackEl.classList.toggle("is-error", type === "error");
  }

  function isLinkedInUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" &&
        (url.hostname === "linkedin.com" || url.hostname.endsWith(".linkedin.com"));
    } catch (e) {
      return false;
    }
  }

  function formatDate(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  }

  function getLastSubmit() {
    try { return Number(localStorage.getItem(RATE_LIMIT_KEY)) || 0; } catch (e) { return 0; }
  }

  function setLastSubmit() {
    try { localStorage.setItem(RATE_LIMIT_KEY, String(Date.now())); } catch (e) { /* storage blocked */ }
  }

  // Rendering uses textContent only: never innerHTML with visitor text
  function renderCard(rec) {
    const figure = document.createElement("figure");
    figure.className = "card rec-card";

    const quote = document.createElement("blockquote");
    quote.textContent = rec.message;

    const caption = document.createElement("figcaption");
    const name = document.createElement("span");
    name.className = "rec-name";
    if (rec.linkedin_url && isLinkedInUrl(rec.linkedin_url)) {
      const link = document.createElement("a");
      link.href = rec.linkedin_url;
      link.target = "_blank";
      link.rel = "noopener noreferrer nofollow";
      link.textContent = rec.name;
      name.appendChild(link);
    } else {
      name.textContent = rec.name;
    }
    caption.appendChild(name);

    if (rec.role) {
      const role = document.createElement("span");
      role.className = "rec-role";
      role.textContent = rec.role;
      caption.appendChild(role);
    }

    const dateText = formatDate(rec.created_at);
    if (dateText) {
      const date = document.createElement("time");
      date.className = "rec-date";
      date.dateTime = rec.created_at;
      date.textContent = dateText;
      caption.appendChild(date);
    }

    figure.appendChild(quote);
    figure.appendChild(caption);
    return figure;
  }

  async function loadRecommendations() {
    emptyEl.hidden = true;
    if (!client) {
      statusEl.textContent = configured
        ? "We couldn’t load recommendations. Try again later."
        : "Recommendations aren’t connected yet.";
      return;
    }

    statusEl.textContent = "Loading recommendations…";
    listEl.replaceChildren();

    try {
      const { data, error } = await client
        .from(TABLE)
        .select("id, name, role, linkedin_url, message, created_at")
        .eq("approved", true)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;

      statusEl.textContent = "";
      if (!data || data.length === 0) {
        emptyEl.hidden = false;
        return;
      }
      const fragment = document.createDocumentFragment();
      data.forEach(function (rec) { fragment.appendChild(renderCard(rec)); });
      listEl.appendChild(fragment);
    } catch (err) {
      console.error("Failed to load recommendations:", err);
      statusEl.textContent = "We couldn’t load recommendations. Try again later.";
    }
  }

  function updateCount() {
    const len = messageEl.value.trim().length;
    countEl.textContent = len + " / " + MSG_MAX + " characters (minimum " + MSG_MIN + ")";
  }
  messageEl.addEventListener("input", updateCount);
  updateCount();

  const fields = [nameEl, roleEl, linkedinEl, messageEl];

  function setFieldError(input, text) {
    const errorEl = document.getElementById(input.id + "-error");
    if (text) {
      input.setAttribute("aria-invalid", "true");
      errorEl.textContent = text;
      errorEl.hidden = false;
    } else {
      input.removeAttribute("aria-invalid");
      errorEl.textContent = "";
      errorEl.hidden = true;
    }
  }

  fields.forEach(function (el) {
    el.addEventListener("input", function () { setFieldError(el, ""); });
  });

  function validate(values) {
    const errors = [];
    if (values.name.length < 2 || values.name.length > 80) {
      errors.push([nameEl, "Enter your name (2 to 80 characters)."]);
    }
    if (values.role.length > 100) {
      errors.push([roleEl, "Keep the role under 100 characters."]);
    }
    if (values.linkedin_url && (!isLinkedInUrl(values.linkedin_url) || values.linkedin_url.length > 200)) {
      errors.push([linkedinEl, "Enter a link that starts with https://www.linkedin.com/, or leave it empty."]);
    }
    if (values.message.length < MSG_MIN || values.message.length > MSG_MAX) {
      errors.push([messageEl, "Write between " + MSG_MIN + " and " + MSG_MAX + " characters."]);
    }
    fields.forEach(function (el) { setFieldError(el, ""); });
    errors.forEach(function (e) { setFieldError(e[0], e[1]); });
    return errors;
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    setFeedback("", null);

    const values = {
      name: nameEl.value.trim(),
      role: roleEl.value.trim(),
      linkedin_url: linkedinEl.value.trim(),
      message: messageEl.value.trim()
    };

    // Honeypot: people never see this field, so pretend it worked
    if (honeypotEl.value) {
      form.reset();
      updateCount();
      setFeedback(SUCCESS_TEXT, "success");
      return;
    }

    const errors = validate(values);
    if (errors.length) {
      errors[0][0].focus();
      return;
    }

    const elapsed = Date.now() - getLastSubmit();
    if (elapsed < RATE_LIMIT_MS) {
      const minutes = Math.ceil((RATE_LIMIT_MS - elapsed) / 60000);
      setFeedback("You’ve already sent one in the last hour. Try again in about " + minutes + " minute" + (minutes === 1 ? "" : "s") + ".", "error");
      return;
    }

    if (!client) {
      setFeedback("We can’t take recommendations right now. Message me on LinkedIn instead.", "error");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Sending…";

    try {
      // No .select() after insert: visitors can't read unapproved rows
      const { error } = await client.from(TABLE).insert({
        name: values.name,
        role: values.role || null,
        linkedin_url: values.linkedin_url || null,
        message: values.message
      });
      if (error) throw error;

      setLastSubmit();
      form.reset();
      updateCount();
      setFeedback(SUCCESS_TEXT, "success");
    } catch (err) {
      console.error("Failed to send recommendation:", err);
      setFeedback("We couldn’t send your recommendation. Try again in a minute.", "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = submitLabel;
    }
  });

  loadRecommendations();
})();
