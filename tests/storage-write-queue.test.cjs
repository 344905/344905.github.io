'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createStorageWriteQueue } = require('../storage-write-queue.js');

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
