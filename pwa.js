/* PWA registration, update checks and install help. */
(function () {
  "use strict";

  var installButton = document.getElementById("installApp");
  var deferredPrompt = null;
  var isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
  var isIos = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
  var track = function (eventName, params) {
    if (typeof window.ieiTrack === "function") window.ieiTrack(eventName, params || {});
  };
  var tr = function (key) {
    return typeof window.ieiT === "function" ? window.ieiT(key) : key;
  };

  if (installButton && !isStandalone) {
    if (isIos) {
      installButton.hidden = false;
      installButton.textContent = tr("installApp");
      installButton.addEventListener("click", function () {
        track("pwa_install_clicked", { platform: "ios" });
        window.alert(tr("iosAlert"));
      });
    } else {
      window.addEventListener("beforeinstallprompt", function (event) {
        event.preventDefault();
        deferredPrompt = event;
        installButton.hidden = false;
        track("pwa_install_prompt_available", { platform: "chromium" });
      });
      installButton.addEventListener("click", function () {
        track("pwa_install_clicked", { platform: "chromium" });
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        deferredPrompt.userChoice.finally(function () {
          deferredPrompt = null;
          installButton.hidden = true;
        });
      });
      window.addEventListener("appinstalled", function () {
        deferredPrompt = null;
        installButton.hidden = true;
        track("pwa_installed", { platform: "chromium" });
      });
    }
  }

  window.addEventListener("iei:langchange", function () {
    if (installButton && !installButton.hidden) installButton.textContent = tr("installApp");
  });

  if (!("serviceWorker" in navigator)) return;

  var refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", function () {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  window.addEventListener("load", function () {
    navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" })
      .then(function (registration) {
        function checkForUpdate() {
          if (navigator.onLine) registration.update();
        }
        checkForUpdate();
        window.setInterval(checkForUpdate, 60 * 60 * 1000);
        document.addEventListener("visibilitychange", function () {
          if (document.visibilityState === "visible") checkForUpdate();
        });
      })
      .catch(function () {
        /* The website still works normally if service workers are unavailable. */
      });
  });
}());
