'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const SessionPlan = require('../session-plan.js');

const base = [
  { id: 'a', name: 'A', restSeconds: 60, order: 1 },
  { id: 'b', name: 'B', restSeconds: 90, order: 2 },
  { id: 'c', name: 'C', restSeconds: 120, order: 3, optional: true }
];

test('session list applies order, rest overrides and extras without touching the base routine', function () {
  const session = SessionPlan.normalizeSession({
    active: true,
    order: ['b', 'x', 'a'],
    restOverrides: { a: 45, b: 99999 },
    extraExercises: [{ id: 'x', name: 'Extra', restSeconds: 30 }]
  });
  const list = SessionPlan.buildSessionList(base, session);
  assert.deepEqual(list.map(function (ex) { return ex.id; }), ['b', 'x', 'a', 'c']);
  assert.deepEqual(list.map(function (ex) { return ex.order; }), [1, 2, 3, 4]);
  assert.equal(list.find(function (ex) { return ex.id === 'a'; }).restSeconds, 45);
  assert.equal(list.find(function (ex) { return ex.id === 'b'; }).restSeconds, 90);
  assert.equal(base[0].restSeconds, 60);
  assert.equal(base.length, 3);
});

test('inactive session returns the base routine and drops session-only data', function () {
  const session = SessionPlan.normalizeSession({ active: false, order: ['b'], extraExercises: [{ id: 'x' }] });
  assert.deepEqual(session, { active: false, restOverrides: {}, order: null, extraExercises: [] });
  assert.equal(SessionPlan.buildSessionList(base, session), base);
});

test('legacy drafts with a running timer are treated as active sessions', function () {
  assert.equal(SessionPlan.normalizeSession({}, true).active, true);
  assert.equal(SessionPlan.normalizeSession({}, false).active, false);
});

test('moveInGroup swaps within a group only and rejects edges', function () {
  const ids = ['a', 'c', 'b'];
  assert.deepEqual(SessionPlan.moveInGroup(ids, ['a', 'b'], 'b', -1), ['b', 'a', 'c']);
  assert.equal(SessionPlan.moveInGroup(ids, ['a', 'b'], 'a', -1), null);
  assert.equal(SessionPlan.moveInGroup(ids, ['a', 'b'], 'b', 1), null);
});

test('clampRest keeps rest within 0..3600 seconds', function () {
  assert.equal(SessionPlan.clampRest(10, -15), 0);
  assert.equal(SessionPlan.clampRest(3595, 15), 3600);
  assert.equal(SessionPlan.clampRest(60, 15), 75);
  assert.equal(SessionPlan.clampRest('x', 15), null);
});
