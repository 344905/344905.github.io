const test = require('node:test');
const assert = require('node:assert/strict');
const HistoryCsv = require('../history-csv.js');

const history = [
  {
    id: 'w_2', timestamp: Date.UTC(2026, 0, 8, 10), dateStr: '2026-01-08', timeStr: '18:30',
    durationSec: 3600, totalSets: 1, totalVolumeKg: 0, routineName: 'Axel, "Drag"',
    exercises: [{ id: 'sled', name: 'Släde', timed: true, sets: [{ weight: '50', reps: '60' }] }]
  },
  {
    id: 'w_1', timestamp: Date.UTC(2026, 0, 1, 10), dateStr: '2026-01-01', timeStr: '18:00',
    durationSec: 0, totalSets: 2, totalVolumeKg: 170,
    exercises: [{ id: 'bp', name: 'Bänkpress', sets: [{ weight: '80,5', reps: '8' }, { weight: '', reps: '10' }] }]
  }
];

test('one row per set, oldest session first, with a header', () => {
  const csv = HistoryCsv.buildHistoryCsv(history, {
    parseWeight: (v) => parseFloat(String(v).replace(',', '.')),
    resolveMeta: (ex) => (ex.id === 'bp' ? { english: 'Barbell Bench Press', muscleGroup: 'Bröst' } : {})
  });
  const lines = csv.replace(/^\ufeff/, '').trim().split('\r\n');
  assert.equal(lines.length, 4);
  assert.equal(lines[0].split(',').length, HistoryCsv.COLUMNS.length);
  assert.ok(lines[1].includes('w_1') && lines[1].includes('Barbell Bench Press') && lines[1].includes('80.5'));
  assert.ok(lines[1].includes(',644'));
  assert.ok(lines[2].includes('w_1'));
});

test('timed sets use duration_s, no volume, and cells are quoted', () => {
  const csv = HistoryCsv.buildHistoryCsv(history, {});
  const sled = csv.split('\r\n').find((l) => l.includes('Släde'));
  assert.ok(sled.includes('timed_seconds'));
  assert.ok(sled.includes('"Axel, ""Drag"""'));
  assert.ok(sled.endsWith(',1,50,,60,,1,0'));
});

test('empty history yields only the header', () => {
  const csv = HistoryCsv.buildHistoryCsv([], {});
  assert.equal(csv.replace(/^\ufeff/, '').trim(), HistoryCsv.COLUMNS.join(','));
});

test('text cells starting with formula characters are neutralised, numbers are not', () => {
  const csv = HistoryCsv.buildHistoryCsv([{
    id: 'w_3', timestamp: Date.UTC(2026, 0, 2, 10), dateStr: '2026-01-02', timeStr: '10:00',
    routineName: '=HYPERLINK("x")', totalSets: 1, totalVolumeKg: 10,
    exercises: [{ id: 'a', name: '+cmd', sets: [{ weight: '10', reps: '1' }] }]
  }]);
  assert.ok(csv.includes('"\'=HYPERLINK(""x"")"'));
  assert.ok(csv.includes(",'+cmd,"));
});

test('semicolon delimiter with decimal comma for Swedish Excel', () => {
  const csv = HistoryCsv.buildHistoryCsv(history, {
    delimiter: ';', decimalComma: true,
    parseWeight: (v) => parseFloat(String(v).replace(',', '.'))
  });
  const lines = csv.replace(/^\ufeff/, '').trim().split('\r\n');
  assert.equal(lines[0].split(';').length, HistoryCsv.COLUMNS.length);
  assert.ok(lines[1].includes(';80,5;'));
  assert.ok(lines[1].includes(';644;'));
});
