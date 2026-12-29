'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createBackupImportPlan } = require('../backup-import-plan.js');

test('merge keeps existing conflicts and current workout state while adding new records', function () {
  const current = {
    history: [{ id: 'history-1', note: 'local' }],
    customExercises: [{ id: 'custom-1', name: 'Local press' }],
    routines: [{ id: 'routine-1', name: 'Local routine' }],
    activeRoutineId: 'routine-1',
    draft: { exercises: { local: { sets: [] } } },
    unknownFields: { top: { source: 'local' }, data: { custom: 'local' } }
  };
  const original = JSON.parse(JSON.stringify(current));

  const plan = createBackupImportPlan(current, {
    history: [{ id: 'history-1', note: 'imported conflict' }, { id: 'history-2' }],
    customExercises: [{ id: 'custom-1', name: 'Imported conflict' }, { id: 'custom-2' }],
    routines: [{ id: 'routine-1', name: 'Imported conflict' }, { id: 'routine-2' }],
    activeRoutineId: 'routine-2',
    draft: { exercises: { imported: { sets: [] } } },
    unknownFields: { top: { source: 'imported', other: 'kept' }, data: { custom: 'imported', extra: 'kept' } }
  }, 'merge');

  assert.deepEqual(plan.history.map(item => item.id), ['history-1', 'history-2']);
  assert.equal(plan.history[0].note, 'local');
  assert.deepEqual(plan.customExercises.map(item => item.id), ['custom-1', 'custom-2']);
  assert.equal(plan.customExercises[0].name, 'Local press');
  assert.deepEqual(plan.routines.map(item => item.id), ['routine-1', 'routine-2']);
  assert.equal(plan.routines[0].name, 'Local routine');
  assert.equal(plan.activeRoutineId, 'routine-1');
  assert.deepEqual(plan.draft, current.draft);
  assert.deepEqual(plan.unknownFields, {
    top: { source: 'local', other: 'kept' },
    data: { custom: 'local', extra: 'kept' }
  });
  assert.deepEqual(current, original, 'planning the import must not mutate current app data');
});

test('replace swaps only categories present in the selected backup', function () {
  const plan = createBackupImportPlan({
    history: [{ id: 'local-history' }],
    customExercises: [{ id: 'local-custom' }],
    routines: [{ id: 'local-routine' }],
    activeRoutineId: 'local-routine',
    draft: { local: true },
    unknownFields: { top: { local: true }, data: {} }
  }, {
    history: [],
    routines: [{ id: 'import-routine' }],
    activeRoutineId: 'import-routine'
  }, 'replace');

  assert.deepEqual(plan.history, []);
  assert.deepEqual(plan.routines, [{ id: 'import-routine' }]);
  assert.equal(plan.activeRoutineId, 'import-routine');
  assert.deepEqual(plan.customExercises, [{ id: 'local-custom' }]);
  assert.deepEqual(plan.draft, { local: true });
  assert.deepEqual(plan.unknownFields, { top: { local: true }, data: {} });
});

test('merge keeps history newest first by timestamp', function () {
  const plan = createBackupImportPlan(
    { history: [{ id: 'a', timestamp: 200 }, { id: 'b', timestamp: 100 }], customExercises: [], routines: [] },
    { history: [{ id: 'c', timestamp: 300 }, { id: 'd', timestamp: 150 }] },
    'merge'
  );
  assert.deepEqual(plan.history.map(item => item.id), ['c', 'a', 'd', 'b']);
});
