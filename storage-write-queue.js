'use strict';

(function (root, factory) {
  const createStorageWriteQueue = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = { createStorageWriteQueue: createStorageWriteQueue };
  } else {
    root.createStorageWriteQueue = createStorageWriteQueue;
  }
})(typeof globalThis === 'object' ? globalThis : this, function () {
  return function createStorageWriteQueue(writeBatch, onFailure) {
    const pending = new Map();
    let writeChain = Promise.resolve();
    let flushScheduled = false;
    let flushGeneration = 0;

    function flush() {
      flushScheduled = false;
      flushGeneration += 1;
      if (pending.size > 0) {
        const batch = new Map(pending);
        pending.clear();
        writeChain = writeChain
          .then(function () { return writeBatch(batch); })
          .catch(function (error) { return onFailure(error, batch); });
      }
      return writeChain;
    }

    function scheduleFlush() {
      if (flushScheduled) return;
      flushScheduled = true;
      const generation = ++flushGeneration;
      Promise.resolve().then(function () {
        if (flushScheduled && generation === flushGeneration) flush();
      });
    }

    return {
      enqueue: function (key, value) {
        pending.set(key, value);
        scheduleFlush();
      },
      flush: flush
    };
  };
});
