const test = require('node:test');
const assert = require('node:assert/strict');
const Analytics = require('../analytics.js');

function entry(id, dateStr, exercises, durationSec) {
  return { id, timestamp: Date.parse(dateStr + 'T10:00:00Z'), dateStr, timeStr: '10:00', durationSec: durationSec || 0, exercises };
}
const bench = (sets) => ({ id: 'bp', name: 'Bänkpress', focus: 'Bröst', sets });
const sled = (sets) => ({ id: 'sled', name: 'Släde', timed: true, sets });

// 2026-12-29 är en tisdag; veckorna börjar 12-14, 12-21, 12-28
const history = [
  entry('w1', '2026-12-15', [bench([{ weight: '60', reps: '10' }])], 3000),
  entry('w2', '2026-12-22', [bench([{ weight: '65', reps: '8' }, { weight: '70', reps: '5' }]), sled([{ weight: '50', reps: '60' }])], 3600),
  entry('w3', '2026-12-29', [bench([{ weight: '72,5', reps: '5' }])], 2400)
];

test('weeks, totals and weekday counts fill empty weeks and ignore timed volume', () => {
  const s = Analytics.summarize(history, { today: '2026-12-29', weeks: 4 });
  assert.equal(s.weeks.length, 4);
  assert.deepEqual(s.weeks.map((w) => w.sessions), [0, 1, 1, 1]);
  assert.equal(s.weeks[0].weekStart, '2026-12-07');
  assert.equal(s.totals.sessions, 3);
  assert.equal(s.totals.sets, 5);
  assert.equal(s.totals.volume, 1833);
  assert.equal(s.weekdayCounts[1], 3); // tisdagar
  assert.equal(s.avgDurationMin, 50);
});

test('streak counts consecutive weeks and survives an empty current week', () => {
  const s = Analytics.summarize(history, { today: '2026-12-29' });
  assert.deepEqual(s.streak, { current: 3, longest: 3 });
  const later = Analytics.summarize(history, { today: '2027-01-05' });
  assert.equal(later.streak.current, 3); // ny vecka utan pass bryter inte än
  const gap = Analytics.summarize(history, { today: '2027-01-12' });
  assert.equal(gap.streak.current, 0);
  assert.equal(gap.streak.longest, 3);
});

test('personal records only list lifts that beat earlier history inside the period', () => {
  const s = Analytics.summarize(history, { today: '2026-12-29', weeks: 2 });
  const bp = s.records.find((r) => r.key === 'bp');
  assert.equal(bp.value, 72.5);
  assert.equal(bp.previous, 70);
  assert.equal(bp.date, '2026-12-29');
  assert.equal(bp.reps, 5);
});

test('muscle groups sum sets per week and unknown groups are kept', () => {
  const s = Analytics.summarize(history, { today: '2026-12-29', weeks: 3 });
  const chest = s.muscleGroups.find((g) => g.name === 'Bröst');
  assert.deepEqual(chest.perWeek, [1, 2, 1]);
  assert.ok(s.muscleGroups.some((g) => g.name === 'Okänd'));
});

test('exercise series gives top weight, estimated 1RM and seconds for timed sets', () => {
  const sessions = Analytics.normalize(history);
  const bp = Analytics.exerciseSeries(sessions, 'bp');
  assert.equal(bp.length, 3);
  assert.equal(bp[1].topWeight, 70);
  assert.equal(bp[1].volume, 65 * 8 + 70 * 5);
  assert.equal(bp[0].oneRm, 80);
  const sl = Analytics.exerciseSeries(sessions, 'sled');
  assert.equal(sl[0].maxSeconds, 60);
  assert.equal(sl[0].oneRm, 0);
});

test('malformed entries and sets are skipped', () => {
  const s = Analytics.summarize([null, { exercises: 'x' }, entry('x', 'bad', []),
    entry('ok', '2026-12-29', [bench([{ weight: 'abc', reps: '' }, { weight: '', reps: '12' }])])], { today: '2026-12-29' });
  assert.equal(s.totals.sessions, 1);
  assert.equal(s.totals.sets, 1);
});
