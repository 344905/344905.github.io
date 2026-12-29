'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const BackupReminder = require('../backup-reminder.js');

const DAY = BackupReminder.DAY_MS;
const NOW = 100 * DAY;

test('no reminder without history', () => {
  assert.equal(BackupReminder.evaluate([], null, NOW).show, false);
});

test('reminds when history exists but no backup was ever made', () => {
  const r = BackupReminder.evaluate([{ timestamp: NOW - DAY }], null, NOW);
  assert.equal(r.show, true);
  assert.equal(r.hasBackup, false);
  assert.match(BackupReminder.message(r), /ingen säkerhetskopia/);
});

test('stays quiet while the backup is recent', () => {
  const r = BackupReminder.evaluate([{ timestamp: NOW - DAY }], NOW - 3 * DAY, NOW);
  assert.equal(r.show, false);
});

test('reminds when the backup is old and newer sessions exist', () => {
  const r = BackupReminder.evaluate([{ timestamp: NOW - 2 * DAY }, { timestamp: NOW - 30 * DAY }], NOW - 20 * DAY, NOW);
  assert.equal(r.show, true);
  assert.equal(r.unsavedSessions, 1);
  assert.equal(r.daysSince, 20);
});

test('stays quiet when the old backup already contains every session', () => {
  const r = BackupReminder.evaluate([{ timestamp: NOW - 40 * DAY }], NOW - 20 * DAY, NOW);
  assert.equal(r.show, false);
});
