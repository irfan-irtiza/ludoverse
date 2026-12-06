(function () {
  if (typeof window === 'undefined') return;
  var RTDB_URL = 'https://ludo-game-50561-default-rtdb.firebaseio.com';
  var NODE_PATH = 'app_sessions';
  var APP_VERSION = 'classic12';
  var STORAGE_KEY = 'lv_session_id_v1';
  var THROTTLE_MS = 5 * 60 * 1000;
  var lastSentAt = 0;

  function getSessionId() {
    try {
      var existing = window.localStorage.getItem(STORAGE_KEY);
      if (existing && /^[0-9a-f]{32}$/.test(existing)) return existing;
    } catch (e) {}

    var generated = '';
    try {
      var bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      for (var i = 0; i < bytes.length; i++) {
        generated += bytes[i].toString(16).padStart(2, '0');
      }
    } catch (e) {
      while (generated.length < 32) {
        generated += Math.floor(Math.random() * 16).toString(16);
      }
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, generated);
    } catch (e) {}
    return generated;
  }

  function getCoarsePlatform() {
    var uaData = navigator.userAgentData && navigator.userAgentData.platform;
    var raw = String(uaData || navigator.userAgent || '').toLowerCase();
    var os = 'Web';
    if (/iphone|ipad|ipod|ios/.test(raw)) os = 'iOS';
    else if (/android/.test(raw)) os = 'Android';
    else if (/win/.test(raw)) os = 'Windows';
    else if (/mac/.test(raw)) os = 'macOS';
    else if (/cros/.test(raw)) os = 'ChromeOS';
    else if (/linux/.test(raw)) os = 'Linux';

    var isPwa =
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(display-mode: standalone)').matches) ||
      Boolean(navigator.standalone);
    return isPwa ? os + ' (PWA)' : os;
  }

  function sendPing() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    var now = Date.now();
    if (now - lastSentAt < THROTTLE_MS) return;
    lastSentAt = now;

    var sessionId = getSessionId();
    var payload = {
      platform: getCoarsePlatform().slice(0, 64),
      appVersion: APP_VERSION.slice(0, 32),
      lastSeenAt: { '.sv': 'timestamp' },
    };

    try {
      fetch(RTDB_URL + '/' + NODE_PATH + '/' + sessionId + '.json', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(function () {});
    } catch (e) {}
  }

  sendPing();
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') sendPing();
  });
})();
