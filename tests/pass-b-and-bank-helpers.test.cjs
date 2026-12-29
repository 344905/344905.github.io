'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const { createBackupImportPlan } = require('../backup-import-plan.js');

const root = require('node:path').join(__dirname, '..');
const html = ['index.html', 'styles.css', 'app.js']
  .map((name) => fs.readFileSync(require('node:path').join(root, name), 'utf8'))
  .join('\n');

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

test('routine menu copy explains the copy action and uses mobile-friendly labels', function () {
  assert.match(html, /Skapa nytt pass/);
  assert.match(html, /Byt namn/);
  assert.match(html, /Kopiera<\/button>/);
  assert.match(html, /Originalet lämnas kvar/);
  assert.match(html, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
});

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

test('replace and merge preserve checked sets when remapping an imported Pass B', function () {
  const context = loadPassBRemap();
  const legacyIds = [
    'custom_passb_latsdrag',
    'custom_passb_rodd_hantlar',
    'custom_passb_kelso_hantlar',
    'custom_passb_raka_latsdrag'
  ];
  const incomingRoutine = {
    id: 'routine_pass_b_kabel',
    name: 'Pass B: bänk, hantlar, kabel',
    exerciseIds: legacyIds.slice(),
    overrides: {},
    draft: {
      exercises: Object.fromEntries(legacyIds.map(function (id) {
        return [id, { included: true, sets: [{ weight: '20', reps: '8', done: true }] }];
      }))
    }
  };
  const incoming = {
    history: [],
    customExercises: legacyIds.map(function (id) {
      return { id: id, name: id, focus: 'Rygg', defaultSets: 3, defaultReps: 8, restSeconds: 75 };
    }),
    routines: [incomingRoutine],
    activeRoutineId: 'routine_pass_b_kabel',
    draft: incomingRoutine.draft
  };

  ['replace', 'merge'].forEach(function (mode) {
    const plan = createBackupImportPlan({
      history: [],
      customExercises: [],
      routines: [],
      activeRoutineId: null,
      draft: null,
      unknownFields: { top: {}, data: {} }
    }, incoming, mode);
    const remapped = vm.runInContext(
      'remapPassBIds(state)',
      Object.assign(context, {
        state: {
          history: plan.history,
          customExercises: plan.customExercises,
          routines: plan.routines,
          activeRoutineId: plan.activeRoutineId,
          draft: plan.draft
        }
      })
    );
    const routine = remapped.routines.find(function (item) { return item.id === 'routine_pass_b_kabel'; });
    const draftToNormalize = remapped.draft || routine.draft;
    const availableIds = new Set([
      'passb-latsdrag',
      'passb-rodd-hantlar',
      'passb-kelso-hantlar',
      'passb-raka-latsdrag'
    ]);
    const normalizedExercises = {};
    routine.exerciseIds.forEach(function (id) {
      if (availableIds.has(id)) normalizedExercises[id] = draftToNormalize.exercises[id];
    });

    assert.equal(Object.keys(normalizedExercises).length, 4, mode + ' must expose all remapped built-in exercises before draft normalization');
    assert.ok(Object.values(normalizedExercises).every(function (exercise) {
      return exercise.sets[0].done === true;
    }), mode + ' must preserve checked sets');
  });
});

test('rest completion late threshold is strictly greater than five seconds', function () {
  const start = html.indexOf('function getRestLateSeconds(');
  const end = html.indexOf('function clearRestBackgroundTimeout', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const context = { formatElapsedMMSS: function (seconds) { return String(seconds) + ' sekunder'; } };
  vm.createContext(context);
  vm.runInContext(html.slice(start, end), context);
  assert.equal(vm.runInContext('getRestLateSeconds(10000, 15000)', context), 0);
  assert.equal(vm.runInContext('getRestLateSeconds(10000, 15001)', context), 5);
  assert.equal(vm.runInContext('getRestLateMessage(10000, 15000)', context), '');
  assert.equal(vm.runInContext('getRestLateMessage(10000, 15001)', context), 'Vilan tog slut för 5 sekunder sedan');
});

test('invalidating a rest timer cancels its pending notification generation', function () {
  const start = html.indexOf('function invalidateRestTimerCallbacks(');
  const end = html.indexOf('function startRestTimerTicks', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const context = {
    restTimer: { generation: 3, backgroundCompletedAt: 1234, backgroundReturnNotified: false, signaled: true },
    restBackgroundTimeoutId: 7,
    window: { clearTimeout: function (id) { context.clearedTimeout = id; } },
    clearRestBackgroundTimeout: function () {
      if (context.restBackgroundTimeoutId !== null) context.window.clearTimeout(context.restBackgroundTimeoutId);
      context.restBackgroundTimeoutId = null;
    }
  };
  vm.createContext(context);
  vm.runInContext(html.slice(start, end), context);
  vm.runInContext('invalidateRestTimerCallbacks()', context);
  assert.equal(context.restTimer.generation, 4);
  assert.equal(context.restTimer.backgroundCompletedAt, null);
  assert.equal(context.restTimer.signaled, false);
  assert.equal(context.clearedTimeout, 7);
});

test('a delayed service-worker readiness cannot notify for an invalidated rest', async function () {
  const start = html.indexOf('function showRestNotification(');
  const end = html.indexOf('function startRestBackgroundTimeout', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const context = {
    restTimer: { generation: 3, backgroundCompletedAt: 1234 },
    restNotificationEnabled: true,
    window: { Notification: true },
    Notification: { permission: 'granted' },
    console: console
  };
  let resolveReady;
  let notificationCount = 0;
  context.navigator = {
    serviceWorker: {
      ready: new Promise(function (resolve) { resolveReady = resolve; })
    }
  };
  vm.createContext(context);
  vm.runInContext(html.slice(start, end), context);

  vm.runInContext('showRestNotification(3, 1234)', context);
  context.restTimer.generation = 4;
  context.restTimer.backgroundCompletedAt = null;
  resolveReady({ showNotification: function () { notificationCount += 1; } });
  await new Promise(setImmediate);
  assert.equal(notificationCount, 0);
});
