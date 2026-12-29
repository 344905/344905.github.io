const test = require('node:test');
const assert = require('node:assert');
const DataRepo = require('../data-repo.js');

function memStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) };
}

test('save stamps missing updatedAt and keeps existing', () => {
  const s = memStorage();
  const repo = DataRepo.createCollectionRepo(s, 'k', { now: () => 500 });
  repo.save([{ id: 'a', timestamp: 100 }, { id: 'b' }, { id: 'c', updatedAt: 7 }]);
  const out = repo.load();
  assert.deepStrictEqual(out.map((x) => x.updatedAt), [100, 500, 7]);
});

test('load falls back on missing or corrupt data', () => {
  const s = memStorage();
  const repo = DataRepo.createCollectionRepo(s, 'k', { fallback: () => ['x'] });
  assert.deepStrictEqual(repo.load(), ['x']);
  s.setItem('k', '{bad');
  assert.deepStrictEqual(repo.load(), ['x']);
});

test('sanitize result null uses fallback', () => {
  const s = memStorage();
  s.setItem('k', '[1]');
  const repo = DataRepo.createCollectionRepo(s, 'k', { sanitize: () => null, fallback: () => [] });
  assert.deepStrictEqual(repo.load(), []);
});
