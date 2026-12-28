'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');

function loadPassBRemap() {
  const start = html.indexOf('const PASS_B_ID_MAP');
  const end = html.indexOf('const KEY_DRAFT', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const context = {};
  vm.createContext(context);
  vm.runInContext(html.slice(start, end), context);
  return context;
}

function loadBankHelpers() {
  const start = html.indexOf('const GENERIC_CUSTOM_TIP');
  const end = html.indexOf('let customExercises', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const context = {};
  vm.createContext(context);
  vm.runInContext(html.slice(start, end), context);
  return context;
}

test('remapPassBIds maps imported IDs and is idempotent', function () {
  const context = loadPassBRemap();
  const state = {
    customExercises: [
      { id: 'custom_passb_latsdrag' },
      { id: 'exercise_keep' }
    ],
    routines: [{
      id: 'routine_pass_b_kabel',
      exerciseIds: ['custom_passb_latsdrag', 'custom_passb_rodd_hantlar'],
      overrides: { custom_passb_latsdrag: { optional: false } },
      draft: { exercises: { custom_passb_latsdrag: { weight: '20' } } }
    }],
    activeRoutineId: 'routine_pass_b_kabel',
    history: [{
      exercises: [{ id: 'custom_passb_kelso_hantlar', sets: [] }]
    }],
    draft: { exercises: { custom_passb_latsdrag: { done: true } } }
  };
  const once = vm.runInContext('remapPassBIds(state)', Object.assign(context, { state }));
  const twice = vm.runInContext('remapPassBIds(state)', Object.assign(context, { state: once }));

  assert.deepEqual(Array.from(once.routines[0].exerciseIds), ['passb-latsdrag', 'passb-rodd-hantlar']);
  assert.equal(once.history[0].exercises[0].id, 'passb-kelso-hantlar');
  assert.equal(once.customExercises.some(function (item) { return item.id === 'custom_passb_latsdrag'; }), false);
  assert.deepEqual(Array.from(twice.routines[0].exerciseIds), ['passb-latsdrag', 'passb-rodd-hantlar']);
});

test('bank set and goal helpers preserve intervals and calculate defaults', function () {
  const context = loadBankHelpers();
  assert.equal(vm.runInContext("goalFromSetsReps('3–4 set × 6–10 reps')", context), '3–4 × 6–10');
  assert.deepEqual(
    JSON.parse(JSON.stringify(vm.runInContext("defaultsFromSetsReps('3–4 set × 6–10 reps')", context))),
    { sets: 3, reps: 8 }
  );
  assert.equal(
    vm.runInContext("resolveCustomGoal({ goal: '3–4 × 6–10' }, null, 3, 8)", context),
    '3–4 × 6–10'
  );
});
