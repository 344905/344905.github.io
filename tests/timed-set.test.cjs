const test = require('node:test');
const assert = require('node:assert/strict');
const TimedSet = require('../timed-set.js');

test('sanitizeSeconds clamps and falls back', () => {
  assert.equal(TimedSet.sanitizeSeconds('45'), 45);
  assert.equal(TimedSet.sanitizeSeconds('abc'), 60);
  assert.equal(TimedSet.sanitizeSeconds(0, 30), 30);
  assert.equal(TimedSet.sanitizeSeconds(99999), 3600);
});

test('remainingSeconds counts down by wall clock and stops at 0', () => {
  assert.equal(TimedSet.remainingSeconds(1000, 60, 1000), 60);
  assert.equal(TimedSet.remainingSeconds(1000, 60, 21500), 40);
  assert.equal(TimedSet.remainingSeconds(1000, 60, 999999), 0);
  assert.equal(TimedSet.remainingSeconds(null, 60, 5), null);
});

test('formatSetTime and normalizeTimerStartedAt', () => {
  assert.equal(TimedSet.formatSetTime(65), '01:05');
  assert.equal(TimedSet.formatSetTime(-3), '00:00');
  assert.equal(TimedSet.normalizeTimerStartedAt('x'), null);
  assert.equal(TimedSet.normalizeTimerStartedAt(1700000000000), 1700000000000);
});
