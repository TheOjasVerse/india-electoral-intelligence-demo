/* India Electoral Intelligence — Google Analytics 4.
   Set GA_MEASUREMENT_ID after creating the GA4 web data stream.
   Only anonymous product-usage events are sent. Never send names, EPIC
   numbers, addresses or any individual voter information. */
(function () {
  "use strict";

  var GA_MEASUREMENT_ID = ""; /* Demo build: analytics disabled so demo visits do not mix into the live dashboard. */
  window.ieiTrack = function () { /* Replaced below when GA4 is configured. */ };

  if (!/^G-[A-Z0-9]+$/.test(GA_MEASUREMENT_ID)) return;

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;

  var script = document.createElement("script");
  script.async = true;
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(GA_MEASUREMENT_ID);
  document.head.appendChild(script);

  gtag("js", new Date());
  gtag("config", GA_MEASUREMENT_ID, {
    anonymize_ip: true,
    send_page_view: true
  });

  function clean(value) {
    if (typeof value === "number" || typeof value === "boolean") return value;
    return String(value == null ? "" : value).slice(0, 100);
  }

  window.ieiTrack = function (eventName, params) {
    var safe = {};
    params = params || {};
    Object.keys(params).forEach(function (key) { safe[key] = clean(params[key]); });
    safe.app_surface = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone
      ? "pwa"
      : "browser";
    gtag("event", eventName, safe);
  };
}());
