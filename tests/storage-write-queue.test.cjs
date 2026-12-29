'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createStorageWriteQueue, persistStorageMigration } = require('../storage-write-queue.js');

test('flush waits for in-flight and queued writes before a reload reads storage', async function () {
  const durableStorage = new Map();
  let releaseFirstWrite;
  let writeCount = 0;
  const queue = createStorageWriteQueue(async function (batch) {
    writeCount += 1;
    if (writeCount === 1) {
      await new Promise(function (resolve) { releaseFirstWrite = resolve; });
    }
    batch.forEach(function (value, key) { durableStorage.set(key, value); });
  }, function (error) {
    throw error;
  });

  queue.enqueue('routine', '{"name":"Upper body"}');
  await new Promise(setImmediate);
  assert.equal(writeCount, 1, 'the first asynchronous write should be in flight');

  queue.enqueue('customExercises', '[{"name":"Bench press"}]');
  let reloadRead;
  const flush = queue.flush().then(function () {
    reloadRead = new Map(durableStorage);
  });
  await Promise.resolve();
  assert.equal(reloadRead, undefined, 'reload must not observe an uncommitted batch');

  releaseFirstWrite();
  await flush;

  assert.equal(reloadRead.get('routine'), '{"name":"Upper body"}');
  assert.equal(reloadRead.get('customExercises'), '[{"name":"Bench press"}]');
});

test('failed migration write restores fallback storage and leaves cache unchanged', async function () {
  const durableStorage = new Map([
    ['history', 'old history'],
    ['routines', 'old routines'],
    ['version', null]
  ]);
  const cache = new Map([
    ['history', 'old history'],
    ['routines', 'old routines']
  ]);
  let shouldFail = true;
  const fallbackStorage = {
    getItem: function (key) { return durableStorage.has(key) ? durableStorage.get(key) : null; },
    setItem: function (key, value) {
      durableStorage.set(key, value);
      if (key === 'routines' && shouldFail) {
        shouldFail = false;
        throw new Error('simulated storage quota failure');
      }
    },
    removeItem: function (key) { durableStorage.delete(key); }
  };
  const writes = new Map([
    ['history', 'new history'],
    ['routines', 'new routines'],
    ['version', '1']
  ]);

  await assert.rejects(
    persistStorageMigration(writes, null, cache, fallbackStorage, function () {}),
    /simulated storage quota failure/
  );
  assert.deepEqual(Object.fromEntries(durableStorage), {
    history: 'old history',
    routines: 'old routines',
    version: null
  });
  assert.deepEqual(Object.fromEntries(cache), {
    history: 'old history',
    routines: 'old routines'
  });
});

test('failed IndexedDB migration transaction does not update cache', async function () {
  const cache = new Map([['history', 'old history']]);
  await assert.rejects(
    persistStorageMigration(
      new Map([['history', 'new history']]),
      {},
      cache,
      null,
      async function () { throw new Error('simulated transaction abort'); }
    ),
    /simulated transaction abort/
  );
  assert.equal(cache.get('history'), 'old history');
});

test('flush rejects once when neither IndexedDB nor the fallback could save', async function () {
  let fail = true;
  const queue = createStorageWriteQueue(async function () {
    if (fail) throw new Error('disk full');
  }, function () { return false; });

  queue.enqueue('history', '[]');
  await assert.rejects(queue.flush(), /disk full/);

  fail = false;
  queue.enqueue('history', '[1]');
  await queue.flush();
});

test('flush resolves when the fallback recovered the write', async function () {
  const queue = createStorageWriteQueue(async function () {
    throw new Error('idb down');
  }, function () { return true; });
  queue.enqueue('history', '[]');
  await queue.flush();
});
