"use strict";

/* ============================================================
   Theme toggle (dark by default, choice saved in localStorage)
   ============================================================ */
(function setupTheme() {
  const root = document.documentElement;
  const button = document.querySelector(".theme-toggle");
  const metaTheme = document.querySelector('meta[name="theme-color"]');

  function apply(theme) {
    root.setAttribute("data-theme", theme);
    const next = theme === "dark" ? "light" : "dark";
    button.setAttribute("aria-label", "Switch to " + next + " mode");
    if (metaTheme) metaTheme.setAttribute("content", theme === "dark" ? "#0b0f14" : "#f7f9fb");
  }

  apply(root.getAttribute("data-theme") === "light" ? "light" : "dark");

  button.addEventListener("click", function () {
    const theme = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    apply(theme);
    try { localStorage.setItem("theme", theme); } catch (e) { /* ignore */ }
  });
})();

/* ============================================================
   Mobile navigation
   ============================================================ */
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
})();

/* ============================================================
   Project images: show a neat placeholder if a file is missing
   ============================================================ */
document.querySelectorAll(".project-media img").forEach(function (img) {
  function markMissing() { img.classList.add("is-missing"); }
  if (img.complete && img.naturalWidth === 0) markMissing();
  img.addEventListener("error", markMissing);
});

document.getElementById("year").textContent = String(new Date().getFullYear());

/* ============================================================
   Recommendations (Supabase)
   ============================================================ */
(function setupRecommendations() {
  const TABLE = "recommendations";
  const RATE_LIMIT_KEY = "rec_last_submit";
  const RATE_LIMIT_MS = 60 * 60 * 1000; // one submission per browser per hour
  const MSG_MIN = 20;
  const MSG_MAX = 600;

  const statusEl = document.getElementById("rec-status");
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

  /* ---- Supabase client ---- */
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

  /* ---- Helpers ---- */
  function setFeedback(text, type) {
    feedbackEl.textContent = text;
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
    return d.toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" });
  }

  function getLastSubmit() {
    try {
      return Number(localStorage.getItem(RATE_LIMIT_KEY)) || 0;
    } catch (e) {
      return 0;
    }
  }

  function setLastSubmit() {
    try { localStorage.setItem(RATE_LIMIT_KEY, String(Date.now())); } catch (e) { /* ignore */ }
  }

  /* ---- Rendering (textContent only: never innerHTML with user data) ---- */
  function renderCard(rec) {
    const figure = document.createElement("figure");
    figure.className = "rec-card";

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
    if (!client) {
      statusEl.textContent = configured
        ? "Recommendations could not be loaded right now. Please try again later."
        : "Recommendations are not connected yet.";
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

      if (!data || data.length === 0) {
        statusEl.textContent = "Be the first to leave a recommendation.";
        return;
      }

      const fragment = document.createDocumentFragment();
      data.forEach(function (rec) { fragment.appendChild(renderCard(rec)); });
      listEl.appendChild(fragment);
      statusEl.textContent = "";
    } catch (err) {
      console.error("Failed to load recommendations:", err);
      statusEl.textContent = "Recommendations could not be loaded right now. Please try again later.";
    }
  }

  /* ---- Form ---- */
  function updateCount() {
    const len = messageEl.value.trim().length;
    countEl.textContent = len + " / " + MSG_MAX + " characters (minimum " + MSG_MIN + ")";
  }
  messageEl.addEventListener("input", updateCount);
  updateCount();

  [nameEl, linkedinEl, messageEl].forEach(function (el) {
    el.addEventListener("input", function () { el.removeAttribute("aria-invalid"); });
  });

  function validate(values) {
    const errors = [];
    [nameEl, linkedinEl, messageEl].forEach(function (el) { el.removeAttribute("aria-invalid"); });

    if (values.name.length < 2) {
      errors.push({ el: nameEl, msg: "Please enter your name." });
    } else if (values.name.length > 80) {
      errors.push({ el: nameEl, msg: "Your name must be 80 characters or fewer." });
    }
    if (values.role.length > 100) {
      errors.push({ el: roleEl, msg: "Role must be 100 characters or fewer." });
    }
    if (values.linkedin_url && (!isLinkedInUrl(values.linkedin_url) || values.linkedin_url.length > 200)) {
      errors.push({ el: linkedinEl, msg: "LinkedIn URL must start with https://www.linkedin.com/ (or leave it empty)." });
    }
    if (values.message.length < MSG_MIN || values.message.length > MSG_MAX) {
      errors.push({ el: messageEl, msg: "Your message must be between " + MSG_MIN + " and " + MSG_MAX + " characters." });
    }

    errors.forEach(function (e) { e.el.setAttribute("aria-invalid", "true"); });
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

    // Honeypot: real people never see this field. Pretend it worked.
    if (honeypotEl.value) {
      form.reset();
      updateCount();
      setFeedback("Thank you! Your recommendation will appear once approved.", "success");
      return;
    }

    const errors = validate(values);
    if (errors.length) {
      setFeedback(errors[0].msg, "error");
      errors[0].el.focus();
      return;
    }

    const elapsed = Date.now() - getLastSubmit();
    if (elapsed < RATE_LIMIT_MS) {
      const minutes = Math.ceil((RATE_LIMIT_MS - elapsed) / 60000);
      setFeedback("You've already sent a recommendation recently. Please try again in about " + minutes + " minute" + (minutes === 1 ? "" : "s") + ".", "error");
      return;
    }

    if (!client) {
      setFeedback("Sorry, recommendations are not available right now. Please reach out on LinkedIn instead.", "error");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Sending…";

    try {
      // No .select() after insert: visitors are not allowed to read unapproved rows.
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
      setFeedback("Thank you! Your recommendation will appear once approved.", "success");
    } catch (err) {
      console.error("Failed to send recommendation:", err);
      setFeedback("Sorry, something went wrong and your recommendation was not sent. Please check your connection and try again.", "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = submitLabel;
    }
  });

  loadRecommendations();
})();
