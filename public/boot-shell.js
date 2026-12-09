/* Early boot helpers — external so production CSP can drop script unsafe-inline. */
(function () {
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.__bushido_deferred_prompt = e;
  });

  setTimeout(function () {
    var el = document.getElementById('bushido-slow-loader');
    if (el) el.style.display = 'flex';
  }, 5000);

  function hardReset() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then(function (regs) {
        regs.forEach(function (r) {
          r.unregister();
        });
      });
    }
    if ('caches' in window) {
      caches.keys().then(function (keys) {
        keys.forEach(function (k) {
          caches.delete(k);
        });
      });
    }
    setTimeout(function () {
      window.location.reload();
    }, 200);
  }

  document.addEventListener('click', function (e) {
    if (e.target && e.target.id === 'bushido-force-reload') {
      hardReset();
    }
  });

  window.addEventListener('error', function (e) {
    var msg = e && e.message ? e.message.toLowerCase() : '';
    var isChunkOrSyntax =
      msg.indexOf('dynamically imported module') !== -1 ||
      msg.indexOf('unexpected token') !== -1 ||
      msg.indexOf('loading chunk') !== -1;
    if (isChunkOrSyntax && !sessionStorage.getItem('bushido_auto_recovered')) {
      sessionStorage.setItem('bushido_auto_recovered', 'true');
      hardReset();
    }
  });
})();
