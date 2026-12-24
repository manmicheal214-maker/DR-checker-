(function () {
  const STORAGE_KEY = "checkdr-analytics-consent";
  const GTM_ID = "GTM-PP972P5P";
  const AHREFS_KEY = "JYJKjwBzSK4mcCZ4VELUEA";
  let keydownHandler = null;
  let previousBodyOverflow = "";
  let inertSiblings = [];

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.gtag("consent", "default", {
    ad_storage: "denied", analytics_storage: "denied",
    ad_user_data: "denied", ad_personalization: "denied", wait_for_update: 500
  });

  function hasValidGtmId() {
    return /^GTM-[A-Z0-9]+$/.test(GTM_ID) && GTM_ID !== "GTM-XXXXXXX";
  }
  function updateConsent(analyticsGranted) {
    window.gtag("consent", "update", {
      ad_storage: "denied",
      analytics_storage: analyticsGranted ? "granted" : "denied",
      ad_user_data: "denied", ad_personalization: "denied"
    });
  }
  function clearAnalyticsCookies() {
    document.cookie.split(";").forEach(function (item) {
      const name = item.trim().split("=")[0];
      if (name && /^(?:_ga(?:_.+)?|_gid|_gat(?:_.+)?|_gcl_.+|IDE)$/i.test(name)) {
        document.cookie = name + "=; Max-Age=0; path=/; SameSite=Lax";
        document.cookie = name + "=; Max-Age=0; path=/; domain=" + location.hostname + "; SameSite=Lax";
      }
    });
  }
  function loadGoogleTagManager() {
    if (!hasValidGtmId() || window.__checkdrGtmLoaded) return;
    window.__checkdrGtmLoaded = true;
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(GTM_ID);
    document.head.appendChild(script);
  }
  function loadAhrefsAnalytics() {
    if (window.__checkdrAhrefsLoaded) return;
    window.__checkdrAhrefsLoaded = true;
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://analytics.ahrefs.com/analytics.js";
    script.dataset.key = AHREFS_KEY;
    document.head.appendChild(script);
  }
  function enableAnalytics() {
    if (!hasValidGtmId()) { updateConsent(false); return; }
    updateConsent(true);
    loadGoogleTagManager();
    loadAhrefsAnalytics();
  }
  function revokeConsent() {
    updateConsent(false);
    clearAnalyticsCookies();
  }
  function lockPage(overlay) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    inertSiblings = Array.from(document.body.children).filter(function (child) {
      return child !== overlay;
    }).map(function (child) {
      const wasInert = child.inert;
      child.inert = true;
      return { element: child, wasInert: wasInert };
    });
  }
  function unlockPage() {
    document.body.style.overflow = previousBodyOverflow;
    inertSiblings.forEach(function (item) { item.element.inert = item.wasInert; });
    inertSiblings = [];
  }

  function showConsent(options) {
    options = options || {};
    const choice = options.choice || "";
    const fromSettings = options.fromSettings === true;
    const returnFocus = options.returnFocus || null;
    const oldOverlay = document.getElementById("cookieConsentOverlay");
    if (oldOverlay) { oldOverlay.remove(); unlockPage(); }

    const overlay = document.createElement("div");
    overlay.id = "cookieConsentOverlay";
    overlay.className = "cookie-consent-overlay";
    const box = document.createElement("section");
    box.id = "cookieConsentBanner";
    box.className = "cookie-consent";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-labelledby", "cookieConsentHeading");
    box.setAttribute("aria-describedby", "cookieConsentDescription");
    box.innerHTML =
      '<h2 id="cookieConsentHeading">Your privacy matters</h2>' +
      '<p id="cookieConsentChoice" class="cookie-consent-choice" aria-live="polite"></p>' +
      '<p id="cookieConsentDescription">CheckDR uses essential storage to make the website and its security features work. With your permission, Google Analytics and Ahrefs Web Analytics help us understand site usage. Choose whether to allow optional analytics. Read our <a href="/privacy.html">Privacy Policy</a> for details.</p>' +
      '<div class="cookie-consent-actions">' +
      '<button type="button" id="cookieAcceptAll" class="btn btn-primary">Accept All Cookies</button>' +
      '<button type="button" id="cookieEssential" class="btn btn-secondary">Accept Essential Cookies</button>' +
      (fromSettings ? '<button type="button" id="cookieClose" class="btn btn-secondary">Close</button>' : '') +
      '</div>';
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    lockPage(overlay);

    box.querySelector("#cookieConsentChoice").textContent =
      choice === "accepted" ? "Your current choice: all cookies, including optional analytics." :
      choice === "essential" ? "Your current choice: essential cookies only." :
      "Please choose an option to continue.";

    function close(restoreFocus) {
      if (keydownHandler) {
        document.removeEventListener("keydown", keydownHandler);
        keydownHandler = null;
      }
      overlay.remove();
      unlockPage();
      if (restoreFocus && returnFocus && returnFocus.isConnected) returnFocus.focus();
    }
    function saveChoice(value) {
      try { localStorage.setItem(STORAGE_KEY, value); } catch (_) {}
      if (value === "accepted") enableAnalytics();
      else revokeConsent();
      close(true);
    }

    box.querySelector("#cookieAcceptAll").onclick = function () { saveChoice("accepted"); };
    box.querySelector("#cookieEssential").onclick = function () { saveChoice("essential"); };
    const closeButton = box.querySelector("#cookieClose");
    if (closeButton) closeButton.onclick = function () { close(true); };

    if (keydownHandler) document.removeEventListener("keydown", keydownHandler);
    keydownHandler = function (event) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (fromSettings) close(true);
      }
      if (event.key === "Tab") {
        const controls = Array.from(box.querySelectorAll("button, a[href]")).filter(function (el) {
          return !el.disabled && el.offsetParent !== null;
        });
        if (!controls.length) return;
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first.focus();
        }
      }
    };
    document.addEventListener("keydown", keydownHandler);
    box.querySelector("#cookieAcceptAll").focus();
  }

  function init() {
    let choice = "";
    try { choice = localStorage.getItem(STORAGE_KEY) || ""; } catch (_) {}
    if (choice === "accepted") enableAnalytics();
    else {
      updateConsent(false);
      if (choice !== "essential") showConsent({ choice: choice });
    }
    document.querySelectorAll("#cookieSettingsLink").forEach(function (link) {
      link.addEventListener("click", function (event) {
        event.preventDefault();
        let currentChoice = "";
        try { currentChoice = localStorage.getItem(STORAGE_KEY) || ""; } catch (_) {}
        showConsent({ choice: currentChoice, fromSettings: true, returnFocus: link });
      });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
