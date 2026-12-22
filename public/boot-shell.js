/*
 * Boot helpers for the splash (ADR-045). External and in <head> so the production CSP needs no
 * inline script and a file that fails to load is seen from the first byte.
 *
 * Slow is not broken: while files are still arriving the splash only says so. When a file is
 * really missing (a deploy raced this page) the page reloads itself once. Nothing here touches
 * localStorage or IndexedDB, where unsent writes live.
 */
(function () {
  var SLOW_AFTER_MS = 5000;
  var STUCK_AFTER_MS = 45000;
  var RELOADED_KEY = 'bushido_boot_reloaded';
  var TEXT = {
    slow: 'کمی بیشتر از همیشه طول کشیده؛ دارد باز می‌شود…',
    offline: 'اینترنت وصل نیست یا خیلی ضعیف است. وصل که شود، بوشیدو خودش باز می‌شود.',
    failed: 'بوشیدو باز نشد. نوشته‌هایت سر جایشان هستند؛ چند لحظهٔ دیگر دوباره امتحان کن.'
  };

  var failed = false;
  var probing = false;
  var probeTimer = null;
  var probeDelay = 4000;

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.__bushido_deferred_prompt = e;
  });

  /** The splash note exists only until React replaces the splash. */
  function note() {
    return document.getElementById('bushido-boot-note');
  }

  function show(kind, withButton) {
    var el = note();
    if (!el) return;
    document.getElementById('bushido-boot-text').textContent = TEXT[kind];
    document.getElementById('bushido-boot-retry').hidden = !withButton;
    el.hidden = false;
  }

  function alreadyReloaded() {
    try {
      return sessionStorage.getItem(RELOADED_KEY) === '1';
    } catch (e) {
      return true; // no memory of a reload means no automatic reload: never loop
    }
  }

  /** Is the server really answering? navigator.onLine alone cannot tell. */
  function reachable() {
    var timeout = new Promise(function (resolve) {
      setTimeout(function () { resolve(false); }, 6000);
    });
    var probe = fetch('/index.html', { cache: 'no-store' }).then(
      function (r) { return r.ok; },
      function () { return false; }
    );
    return Promise.race([probe, timeout]);
  }

  function recover() {
    if (probing) return;
    probing = true;
    clearTimeout(probeTimer);
    reachable().then(function (ok) {
      probing = false;
      if (!ok) {
        // Reloading now would swap the splash for the browser's own error page.
        show('offline', false);
        probeTimer = setTimeout(recover, probeDelay);
        probeDelay = Math.min(probeDelay * 1.5, 30000);
        return;
      }
      if (alreadyReloaded()) {
        show('failed', true);
        return;
      }
      try {
        sessionStorage.setItem(RELOADED_KEY, '1');
      } catch (e) {
        show('failed', true);
        return;
      }
      window.location.reload();
    });
  }

  function fail() {
    if (failed) return;
    failed = true;
    recover();
  }

  /** The user asked: also drop the saved app files (never user data), if the server answers. */
  function retry() {
    var button = document.getElementById('bushido-boot-retry');
    button.disabled = true;
    reachable().then(function (ok) {
      button.disabled = false;
      if (!ok) {
        failed = true;
        recover();
        return;
      }
      var jobs = [];
      if ('caches' in window) {
        jobs.push(caches.keys().then(function (keys) {
          return Promise.all(keys.filter(function (k) {
            return k.indexOf('bushido-') === 0;
          }).map(function (k) { return caches.delete(k); }));
        }));
      }
      if ('serviceWorker' in navigator) {
        jobs.push(navigator.serviceWorker.getRegistrations().then(function (regs) {
          return Promise.all(regs.map(function (r) { return r.unregister(); }));
        }));
      }
      var reload = function () { window.location.reload(); };
      Promise.race([
        Promise.all(jobs),
        new Promise(function (resolve) { setTimeout(resolve, 2000); })
      ]).then(reload, reload);
    });
  }

  // Capture phase: load errors of <script> and <link> do not bubble.
  window.addEventListener('error', function (e) {
    var el = e.target;
    if (el && el !== window) {
      var isApp =
        (el.tagName === 'SCRIPT' && el.type === 'module') ||
        (el.tagName === 'LINK' && el.rel === 'stylesheet' && el.href.indexOf('/assets/') !== -1);
      if (isApp && document.readyState !== 'complete') fail();
      return;
    }
    // The app's own code threw before it could draw anything.
    if (note() && String(e.filename || '').indexOf('/assets/') !== -1) {
      setTimeout(function () {
        if (note()) fail();
      }, 1500);
    }
  }, true);

  window.addEventListener('online', function () {
    if (failed && note()) recover();
  });

  window.addEventListener('load', function () {
    if (failed) return;
    try {
      sessionStorage.removeItem(RELOADED_KEY);
    } catch (e) {
      // storage is blocked; nothing was remembered either
    }
  });

  document.addEventListener('click', function (e) {
    if (e.target && e.target.id === 'bushido-boot-retry') retry();
  });

  setTimeout(function () {
    if (!failed) show('slow', false);
  }, SLOW_AFTER_MS);
  setTimeout(function () {
    if (!failed) show('slow', true);
  }, STUCK_AFTER_MS);
})();
