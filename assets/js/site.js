/* ToolDeck shared site script: navigation state, footer year, AdSense slots. */
(function () {
  "use strict";

  /* Footer year */
  var yearEls = document.querySelectorAll("[data-year]");
  for (var i = 0; i < yearEls.length; i++) {
    yearEls[i].textContent = String(new Date().getFullYear());
  }

  /* Highlight the current section in the header nav */
  var here = window.location.pathname.replace(/index\.html$/, "");
  var navLinks = document.querySelectorAll(".nav a");
  for (var j = 0; j < navLinks.length; j++) {
    var link = navLinks[j];
    var href = link.getAttribute("href");
    if (!href || href.charAt(0) === "#" || href.indexOf("#") !== -1) continue;
    var target = new URL(href, window.location.href).pathname.replace(/index\.html$/, "");
    if (target === here && target !== "/") {
      link.setAttribute("aria-current", "page");
    }
  }

  /* AdSense: only load when a publisher ID is configured */
  var cfg = window.ADSENSE || {};
  var boxes = document.querySelectorAll(".ad-slot__box");
  var preview = /(^|[?&])ads=preview(&|$)/.test(window.location.search);

  if (preview) {
    document.body.classList.add("ads-preview");
  }

  if (!cfg.client) {
    if (!preview) {
      var slots = document.querySelectorAll(".ad-slot");
      for (var s = 0; s < slots.length; s++) slots[s].style.display = "none";
    }
    return;
  }

  var script = document.createElement("script");
  script.async = true;
  script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" +
    encodeURIComponent(cfg.client);
  script.crossOrigin = "anonymous";
  /* Pages already carry the AdSense script tag in <head>; do not load it twice. */
  var existing = document.querySelector('script[src*="adsbygoogle.js"]');
  if (!existing) document.head.appendChild(script);

  for (var k = 0; k < boxes.length; k++) {
    (function (box) {
      var placement = box.getAttribute("data-placement") || "inline";
      var slot = (cfg.slots && cfg.slots[placement]) || "";
      if (!slot) return;
      var ins = document.createElement("ins");
      ins.className = "adsbygoogle";
      ins.style.display = "block";
      ins.setAttribute("data-ad-client", cfg.client);
      ins.setAttribute("data-ad-slot", slot);
      ins.setAttribute("data-ad-format", "auto");
      ins.setAttribute("data-full-width-responsive", "true");
      box.appendChild(ins);
      box.classList.add("has-ad");
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch (err) {
        /* AdSense blocked (ad blocker, offline): keep the page working. */
      }
    })(boxes[k]);
  }

  /* Until ad-unit slot IDs are configured no ad renders, so hide the empty labelled slots. */
  if (!preview) {
    var wraps = document.querySelectorAll(".ad-slot");
    for (var w = 0; w < wraps.length; w++) {
      if (!wraps[w].querySelector(".has-ad")) wraps[w].style.display = "none";
    }
  }
})();
