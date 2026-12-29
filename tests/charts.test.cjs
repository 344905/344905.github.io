const test = require('node:test');
const assert = require('node:assert/strict');
const Charts = require('../charts.js');

test('niceMax rounds up to a readable axis maximum', () => {
  assert.equal(Charts.niceMax(0), 1);
  assert.equal(Charts.niceMax(3), 5);
  assert.equal(Charts.niceMax(1832), 2000);
});

test('bar chart draws one rect per item and escapes labels', () => {
  const svg = Charts.barChart([{ label: '<b>', value: 2 }, { label: 'v2', value: 0 }]);
  assert.equal((svg.match(/<rect /g) || []).length, 2);
  assert.ok(!svg.includes('<b>'));
  assert.ok(svg.includes('&lt;b&gt;'));
});

test('stacked bars skip zero segments', () => {
  const svg = Charts.stackedBarChart(['a', 'b'], [{ name: 'Bröst', values: [2, 0] }, { name: 'Rygg', values: [1, 3] }]);
  assert.equal((svg.match(/<rect /g) || []).length, 3);
});

test('line chart breaks the line at null values and handles a single point', () => {
  const svg = Charts.lineChart(['a', 'b', 'c'], [{ name: 'x', values: [1, null, 3] }]);
  const d = /d="([^"]*)"/.exec(svg)[1];
  assert.equal((d.match(/M/g) || []).length, 2);
  const one = Charts.lineChart(['a'], [{ name: 'x', values: [5] }]);
  assert.ok(one.includes('<circle'));
  assert.ok(!/NaN/.test(one));
});

test('heatmap only draws days up to today', () => {
  const start = Date.UTC(2026, 11, 28);
  const svg = Charts.heatmap({ '2026-12-29': 2 }, start, 1, Date.UTC(2026, 11, 29));
  assert.equal((svg.match(/<rect /g) || []).length, 2);
  assert.ok(svg.includes('ch-h3'));
});

test('integer axes never show fractional ticks for small counts', () => {
  const svg = Charts.barChart([{ label: 'a', value: 1 }], { integer: true });
  assert.ok(!/>\d+,\d+</.test(svg));
});
