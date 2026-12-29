(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DataRepo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SCHEMA_VERSION = 2;

  // Records get sync metadata once; updatedAt is only filled in when missing.
  function stampMissing(list, now) {
    if (!Array.isArray(list)) return list;
    list.forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      if (typeof item.updatedAt !== 'number') {
        item.updatedAt = typeof item.timestamp === 'number' ? item.timestamp : now;
      }
    });
    return list;
  }

  function newId(prefix, random, now) {
    var rnd = typeof random === 'function' ? random : Math.random;
    var t = typeof now === 'number' ? now : Date.now();
    return prefix + '-' + t.toString(36) + '-' + Math.floor(rnd() * 0x7fffffff).toString(36);
  }

  // Storage-agnostic collection repository. Today backed by appStorage
  // (IndexedDB/localStorage); a later HTTP/sync implementation can expose the same shape.
  function createCollectionRepo(storage, key, options) {
    var opts = options || {};
    var sanitize = opts.sanitize || function (v) { return Array.isArray(v) ? v : null; };
    var fallback = opts.fallback || function () { return []; };
    var clock = opts.now || Date.now;
    return {
      key: key,
      load: function () {
        try {
          var raw = storage.getItem(key);
          if (!raw) return fallback();
          var parsed = sanitize(JSON.parse(raw));
          return parsed || fallback();
        } catch (e) {
          return fallback();
        }
      },
      save: function (list) {
        storage.setItem(key, JSON.stringify(opts.stamp === false ? list : stampMissing(list, clock())));
      }
    };
  }

  return {
    SCHEMA_VERSION: SCHEMA_VERSION,
    stampMissing: stampMissing,
    newId: newId,
    createCollectionRepo: createCollectionRepo
  };
});
