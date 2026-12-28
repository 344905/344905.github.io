'use strict';

(function (root, factory) {
  const storageHelpers = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = storageHelpers;
  } else {
    root.createStorageWriteQueue = storageHelpers.createStorageWriteQueue;
    root.persistStorageMigration = storageHelpers.persistStorageMigration;
  }
})(typeof globalThis === 'object' ? globalThis : this, function () {
  function createStorageWriteQueue(writeBatch, onFailure) {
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
  }

  async function persistStorageMigration(writes, database, cache, fallbackStorage, writeBatch) {
    if (database) {
      await writeBatch(database, writes);
      writes.forEach(function (value, key) { cache.set(key, value); });
      return;
    }

    const previous = new Map();
    writes.forEach(function (value, key) {
      previous.set(key, cache.has(key) ? cache.get(key) : fallbackStorage.getItem(key));
    });
    const writtenKeys = [];
    try {
      writes.forEach(function (value, key) {
        writtenKeys.push(key);
        fallbackStorage.setItem(key, value);
      });
    } catch (error) {
      let rollbackFailed = false;
      writtenKeys.reverse().forEach(function (key) {
        try {
          const value = previous.get(key);
          if (value === null) fallbackStorage.removeItem(key);
          else fallbackStorage.setItem(key, value);
        } catch (rollbackError) {
          rollbackFailed = true;
          console.error('Kunde inte återställa lagringen efter misslyckad Pass B-migrering.', rollbackError);
        }
      });
      if (rollbackFailed) {
        throw new Error('Pass B-migreringen misslyckades och lagringen kunde inte återställas.', { cause: error });
      }
      throw error;
    }
    writes.forEach(function (value, key) { cache.set(key, value); });
  }

  return {
    createStorageWriteQueue: createStorageWriteQueue,
    persistStorageMigration: persistStorageMigration
  };
});
