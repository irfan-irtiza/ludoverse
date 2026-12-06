/* Universal Crash Guard & Email Incident Reporter — Ludoverse */
(function () {
  if (typeof window === 'undefined') return;
  if (window.__APP_CRASH_GUARD__ && window.__APP_CRASH_GUARD__.installed) return;

  var CONFIG = {
    appName: "Ludoverse",
    appCode: "LDO",
    supportEmail: (function () {
      if (window.__SUPPORT_EMAIL__) return String(window.__SUPPORT_EMAIL__);
      try {
        var m = document.querySelector('meta[name="support-email"]');
        var c = m && m.getAttribute('content');
        if (c && c.indexOf('%VITE_') === -1 && c.indexOf('@') !== -1) return c.trim();
      } catch (e) {}
      return 'support@example.com';
    })(),
    accent: "#F59E0B",
    theme: "dark",
    homeUrl: '/'
  };

  var HOST_ID = '__app_crash_guard_host__';
  var activeReport = null;

  function randomHex(len) {
    var out = '';
    try {
      var arr = new Uint8Array(Math.ceil(len / 2));
      window.crypto.getRandomValues(arr);
      for (var i = 0; i < arr.length; i++) out += arr[i].toString(16).padStart(2, '0');
      return out.slice(0, len).toUpperCase();
    } catch (e) {
      while (out.length < len) out += Math.floor(Math.random() * 16).toString(16);
      return out.slice(0, len).toUpperCase();
    }
  }

  function scrubUrl() {
    try {
      return window.location.origin + window.location.pathname;
    } catch (e) {
      return 'unknown-url';
    }
  }

  function isBenignNoise(msg, filename, reason) {
    var text = String(msg || '');
    if (reason && reason.name === 'AbortError') return true;
    if (!text && !filename) return true;
    if (/^Script error\.?$/i.test(text) && !filename) return true;
    if (/ResizeObserver loop/i.test(text)) return true;
    if (/aborted a request|the user aborted a request|AbortError/i.test(text)) return true;
    if (/token-service-api|client is offline|reading 'includes'/i.test(text)) return true;
    if (/Non-Error promise rejection captured with value: undefined/i.test(text)) return true;
    return false;
  }

  function formatReportText(rep, userNotes, compact) {
    var lines = [
      'App: ' + CONFIG.appName,
      'Incident ID: ' + rep.incidentId + (rep.isPreview ? ' (PREVIEW)' : ''),
      'Source: ' + rep.source,
      'Error: ' + rep.name + ': ' + rep.message,
      'Page: ' + rep.url,
      'Time: ' + rep.timestamp,
      'Platform: ' + rep.platform + ' | Viewport: ' + rep.viewport + ' | Online: ' + rep.online,
    ];
    if (userNotes && userNotes.trim()) {
      lines.push('');
      lines.push('User Notes: ' + userNotes.trim());
    }
    if (rep.componentStack) {
      lines.push('');
      lines.push('Component Stack:');
      lines.push(compact ? rep.componentStack.slice(0, 350) : rep.componentStack);
    }
    if (rep.stack) {
      lines.push('');
      lines.push('Stack Trace:');
      lines.push(compact ? rep.stack.slice(0, 650) : rep.stack);
    }
    return lines.join('\n');
  }

  function buildMailtoUrl(rep, userNotes) {
    var subject = '[Crash Report] ' + CONFIG.appName + ' (' + rep.incidentId + ')';
    var body = formatReportText(rep, userNotes, true).slice(0, 1750);
    return (
      'mailto:' +
      CONFIG.supportEmail +
      '?subject=' +
      encodeURIComponent(subject) +
      '&body=' +
      encodeURIComponent(body)
    );
  }

  function buildGmailUrl(rep, userNotes) {
    var subject = '[Crash Report] ' + CONFIG.appName + ' (' + rep.incidentId + ')';
    var body = formatReportText(rep, userNotes, true).slice(0, 1750);
    return (
      'https://mail.google.com/mail/?view=cm&fs=1&to=' +
      encodeURIComponent(CONFIG.supportEmail) +
      '&su=' +
      encodeURIComponent(subject) +
      '&body=' +
      encodeURIComponent(body)
    );
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function removeTestQueryParam() {
    try {
      var u = new URL(window.location.href);
      if (u.searchParams.has('test-error')) {
        u.searchParams.delete('test-error');
        var next = u.pathname + (u.search ? u.search : '') + (u.hash || '');
        window.history.replaceState({}, '', next);
      }
    } catch (e) {}
  }

  function clearCacheAndRecover() {
    try {
      window.sessionStorage.clear();
    } catch (e) {}
    if (typeof window.caches !== 'undefined' && window.caches.keys) {
      window.caches
        .keys()
        .then(function (keys) {
          return Promise.all(
            keys.map(function (k) {
              return window.caches.delete(k);
            })
          );
        })
        .catch(function () {})
        .finally(function () {
          removeTestQueryParam();
          window.location.assign(CONFIG.homeUrl);
        });
      return;
    }
    removeTestQueryParam();
    window.location.assign(CONFIG.homeUrl);
  }

  function dismissOverlay() {
    removeTestQueryParam();
    activeReport = null;
    var existing = document.getElementById(HOST_ID);
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  }

  function renderOverlay(rep) {
    activeReport = rep;
    var host = document.getElementById(HOST_ID);
    if (!host) {
      host = document.createElement('div');
      host.id = HOST_ID;
      host.style.cssText =
        'position:fixed;inset:0;z-index:2147483647;display:block;pointer-events:auto;';
      document.documentElement.appendChild(host);
    }

    var shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });

    var palette = {
        backdrop: 'radial-gradient(ellipse 80% 50% at 50% 0%, rgba(255,255,255,0.04), transparent), rgba(5, 7, 11, 0.94)',
        cardBg: 'linear-gradient(180deg, #101520 0%, #0A0E16 100%)',
        cardBorder: 'rgba(255, 255, 255, 0.11)',
        headerBg: 'rgba(255, 255, 255, 0.03)',
        headerText: '#F8FAFC',
        text: '#F1F5F9',
        muted: '#94A3B8',
        wellBg: '#06080D',
        wellBorder: 'rgba(255, 255, 255, 0.08)',
        btnSecBg: 'rgba(255, 255, 255, 0.05)',
        btnSecText: '#E2E8F0',
        btnSecBorder: 'rgba(255, 255, 255, 0.12)'
      };

    shadow.innerHTML =
      '<style>' +
      '*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif;}' +
      '.wrap{position:fixed;inset:0;background:' + palette.backdrop + ';backdrop-filter:blur(14px);display:flex;align-items:center;justify-content:center;padding:20px;overflow-y:auto;}' +
      '.card{width:100%;max-width:640px;background:' + palette.cardBg + ';border:1px solid ' + palette.cardBorder + ';border-radius:22px;overflow:hidden;box-shadow:0 32px 90px -20px rgba(0,0,0,0.75);color:' + palette.text + ';animation:cgIn .24s cubic-bezier(.22,1,.36,1);}' +
      '@keyframes cgIn{from{opacity:0;transform:translateY(12px) scale(.985)}to{opacity:1;transform:none}}' +
      '.top-bar{padding:20px 24px;background:' + palette.headerBg + ';border-bottom:1px solid ' + palette.wellBorder + ';display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;}' +
      '.brand-row{display:flex;align-items:center;gap:12px;}' +
      '.badge-icon{width:40px;height:40px;border-radius:12px;display:flex;align-items:center;justify-content:center;background:' + CONFIG.accent + '22;border:1px solid ' + CONFIG.accent + '55;color:' + CONFIG.accent + ';font-size:18px;font-weight:700;flex-shrink:0;}' +
      '.kicker{font-size:10px;text-transform:uppercase;letter-spacing:.16em;font-weight:700;color:' + CONFIG.accent + ';}' +
      '.title{font-size:19px;font-weight:700;color:' + palette.headerText + ';margin:2px 0 0;}' +
      '.ref-pill{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;padding:5px 10px;border-radius:999px;background:rgba(128,128,128,0.12);border:1px solid ' + palette.wellBorder + ';color:' + palette.headerText + ';}' +
      '.body{padding:24px;display:flex;flex-direction:column;gap:16px;}' +
      '.desc{margin:0;font-size:13px;line-height:1.55;color:' + palette.muted + ';}' +
      '.err-box{padding:12px 14px;border-radius:12px;background:' + palette.wellBg + ';border:1px solid ' + palette.wellBorder + ';font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:#F87171;word-break:break-word;}' +
      'label{display:block;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.1em;color:' + palette.muted + ';margin-bottom:6px;}' +
      'textarea{width:100%;min-height:68px;resize:vertical;border-radius:12px;background:' + palette.wellBg + ';border:1px solid ' + palette.wellBorder + ';color:' + palette.text + ';padding:10px 12px;font-size:12.5px;outline:none;}' +
      'textarea:focus{border-color:' + CONFIG.accent + ';}' +
      '.actions{display:flex;flex-wrap:wrap;gap:8px;}' +
      'button,a.btn{appearance:none;border-radius:11px;padding:9px 14px;font-size:12.5px;font-weight:600;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:7px;transition:transform .12s ease,filter .12s ease;border:1px solid transparent;}' +
      'button:active,a.btn:active{transform:translateY(1px);}' +
      '.btn-primary{background:' + CONFIG.accent + ';color:#06080D;border-color:' + CONFIG.accent + ';}' +
      '.btn-primary:hover{filter:brightness(1.08);}' +
      '.btn-sec{background:' + palette.btnSecBg + ';color:' + palette.btnSecText + ';border-color:' + palette.btnSecBorder + ';}' +
      '.btn-sec:hover{filter:brightness(1.08);}' +
      'details{border-radius:12px;background:' + palette.wellBg + ';border:1px solid ' + palette.wellBorder + ';padding:10px 14px;}' +
      'summary{cursor:pointer;font-size:12px;font-weight:600;color:' + palette.muted + ';}' +
      'pre{margin:10px 0 0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:1.5;color:' + palette.muted + ';white-space:pre-wrap;word-break:break-word;max-height:180px;overflow:auto;}' +
      '.divider{height:1px;background:' + palette.wellBorder + ';}' +
      '.offline-tag{display:inline-block;padding:3px 9px;border-radius:999px;background:#F59E0B22;color:#F59E0B;font-size:11px;font-weight:600;margin-left:6px;}' +
      '</style>' +
      '<div class="wrap" role="alertdialog" aria-modal="true" aria-label="Application Error Recovery">' +
        '<div class="card">' +
          '<div class="top-bar">' +
            '<div class="brand-row">' +
              '<div class="badge-icon">!</div>' +
              '<div>' +
                '<div class="kicker">' + escapeHtml(CONFIG.appName) + (rep.isPreview ? ' • Preview Mode' : ' • Recovery Mode') + '</div>' +
                '<div class="title">Something interrupted this page</div>' +
              '</div>' +
            '</div>' +
            '<div class="ref-pill">' + escapeHtml(rep.incidentId) + (!navigator.onLine ? '<span class="offline-tag">Offline</span>' : '') + '</div>' +
          '</div>' +
          '<div class="body">' +
            '<p class="desc">An unexpected runtime error occurred. Your session data has been preserved where possible. Send the pre-filled report directly to <strong>' + escapeHtml(CONFIG.supportEmail) + '</strong> or recover the app below.</p>' +
            '<div class="err-box">' + escapeHtml(rep.name + ': ' + rep.message) + '</div>' +
            '<div>' +
              '<label for="cg-notes">What happened before this crash? (Optional)</label>' +
              '<textarea id="cg-notes" placeholder="e.g., Clicked Export CSV or opened settings after login..."></textarea>' +
            '</div>' +
            '<div class="actions">' +
              '<a id="cg-mailto" class="btn btn-primary" href="' + escapeHtml(buildMailtoUrl(rep, '')) + '">✉ Report via Email</a>' +
              '<a id="cg-gmail" class="btn btn-sec" target="_blank" rel="noopener noreferrer" href="' + escapeHtml(buildGmailUrl(rep, '')) + '">Open in Gmail</a>' +
              '<button id="cg-copy" type="button" class="btn btn-sec">Copy Full Report</button>' +
            '</div>' +
            '<div class="divider"></div>' +
            '<div class="actions">' +
              '<button id="cg-reload" type="button" class="btn btn-sec">↻ Reload App</button>' +
              '<button id="cg-reset" type="button" class="btn btn-sec">Clear Cache &amp; Recover</button>' +
              '<button id="cg-home" type="button" class="btn btn-sec">Go Home</button>' +
              (rep.isPreview ? '<button id="cg-dismiss" type="button" class="btn btn-sec">Close Preview</button>' : '') +
            '</div>' +
            '<details>' +
              '<summary>Technical Diagnostics (' + escapeHtml(rep.source) + ')</summary>' +
              '<pre id="cg-diag">' + escapeHtml(formatReportText(rep, '', false)) + '</pre>' +
            '</details>' +
          '</div>' +
        '</div>' +
      '</div>';

    var notesEl = shadow.getElementById('cg-notes');
    var mailtoEl = shadow.getElementById('cg-mailto');
    var gmailEl = shadow.getElementById('cg-gmail');
    var copyEl = shadow.getElementById('cg-copy');
    var diagEl = shadow.getElementById('cg-diag');

    function syncLinks() {
      var notes = notesEl ? notesEl.value : '';
      if (mailtoEl) mailtoEl.setAttribute('href', buildMailtoUrl(rep, notes));
      if (gmailEl) gmailEl.setAttribute('href', buildGmailUrl(rep, notes));
      if (diagEl) diagEl.textContent = formatReportText(rep, notes, false);
    }

    if (notesEl) notesEl.addEventListener('input', syncLinks);
    if (copyEl) {
      copyEl.addEventListener('click', function () {
        var full = formatReportText(rep, notesEl ? notesEl.value : '', false);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(full).then(function () {
            copyEl.textContent = 'Copied ✓';
            setTimeout(function () { copyEl.textContent = 'Copy Full Report'; }, 1800);
          }).catch(function () {});
        }
      });
    }

    var reloadEl = shadow.getElementById('cg-reload');
    if (reloadEl) {
      reloadEl.addEventListener('click', function () {
        removeTestQueryParam();
        window.location.reload();
      });
    }

    var resetEl = shadow.getElementById('cg-reset');
    if (resetEl) resetEl.addEventListener('click', clearCacheAndRecover);

    var homeEl = shadow.getElementById('cg-home');
    if (homeEl) {
      homeEl.addEventListener('click', function () {
        removeTestQueryParam();
        window.location.assign(CONFIG.homeUrl);
      });
    }

    var dismissEl = shadow.getElementById('cg-dismiss');
    if (dismissEl) dismissEl.addEventListener('click', dismissOverlay);
  }

  function reportCrash(err, extra) {
    extra = extra || {};
    if (activeReport && !extra.force) return activeReport;
    var name = (err && err.name) || 'RuntimeError';
    var message =
      (err && err.message) ||
      (typeof err === 'string' ? err : 'An unexpected application error occurred.');
    var stack = (err && err.stack) || extra.stack || '';

    var rep = {
      incidentId: 'ERR-' + CONFIG.appCode + '-' + randomHex(6),
      source: extra.source || 'Window Runtime',
      name: String(name),
      message: String(message),
      stack: String(stack || ''),
      componentStack: String(extra.componentStack || ''),
      url: scrubUrl(),
      timestamp: new Date().toISOString(),
      platform: (navigator && navigator.platform) || 'Web',
      viewport: window.innerWidth + 'x' + window.innerHeight,
      online: typeof navigator !== 'undefined' ? String(navigator.onLine) : 'unknown',
      isPreview: Boolean(extra.isPreview),
    };

    try {
      renderOverlay(rep);
    } catch (e) {}
    return rep;
  }

  window.addEventListener('error', function (event) {
    if (!event) return;
    var msg = event.message || (event.error && event.error.message) || '';
    if (isBenignNoise(msg, event.filename, event.error)) return;
    if (/dynamically imported module|importing a module script failed/i.test(msg)) return;
    reportCrash(event.error || new Error(msg), { source: 'window.error' });
  });

  window.addEventListener('unhandledrejection', function (event) {
    if (!event) return;
    var reason = event.reason;
    var msg = typeof reason === 'string' ? reason : (reason && reason.message) || '';
    if (isBenignNoise(msg, 'promise', reason)) return;
    if (/dynamically imported module|importing a module script failed/i.test(msg)) return;
    var errObj =
      reason instanceof Error ? reason : new Error(msg || 'Unhandled Promise Rejection');
    reportCrash(errObj, { source: 'unhandledrejection' });
  });

  window.__APP_CRASH_GUARD__ = {
    installed: true,
    supportEmail: CONFIG.supportEmail,
    report: reportCrash,
    dismiss: dismissOverlay,
    test: function () {
      return reportCrash(
        new Error('Simulated crash preview for ' + CONFIG.appName + ' (no real failure occurred).'),
        { source: 'Preview Trigger (?test-error=1)', isPreview: true, force: true }
      );
    },
  };

  try {
    var params = new URLSearchParams(window.location.search);
    if (params.get('test-error') === '1') {
      var triggerPreview = function () {
        window.__APP_CRASH_GUARD__.test();
      };
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', triggerPreview, { once: true });
      } else {
        setTimeout(triggerPreview, 50);
      }
    }
  } catch (e) {}
})();
