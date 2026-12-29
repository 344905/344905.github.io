(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TimedSet = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MIN_SECONDS = 1;
  var MAX_SECONDS = 3600;

  function sanitizeSeconds(value, fallback) {
    var n = Math.round(Number(value));
    if (!Number.isFinite(n) || n < MIN_SECONDS) return fallback === undefined ? 60 : fallback;
    return Math.min(MAX_SECONDS, n);
  }

  function remainingSeconds(startedAt, duration, now) {
    if (!Number.isFinite(startedAt) || !Number.isFinite(duration)) return null;
    var elapsed = Math.max(0, Math.floor((now - startedAt) / 1000));
    return Math.max(0, duration - elapsed);
  }

  function formatSetTime(seconds) {
    var s = Math.max(0, Math.floor(Number(seconds) || 0));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function normalizeTimerStartedAt(value) {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
  }

  return {
    MIN_SECONDS: MIN_SECONDS,
    MAX_SECONDS: MAX_SECONDS,
    sanitizeSeconds: sanitizeSeconds,
    remainingSeconds: remainingSeconds,
    formatSetTime: formatSetTime,
    normalizeTimerStartedAt: normalizeTimerStartedAt
  };
});
