'use strict';

(function (root, factory) {
  const helpers = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = helpers;
  } else {
    root.SessionPlan = helpers;
  }
})(typeof globalThis === 'object' ? globalThis : this, function () {
  const MAX_EXTRA_EXERCISES = 50;
  const MAX_REST_SECONDS = 3600;

  function isPlainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function sanitizeExtraExercise(item) {
    if (!isPlainObject(item) || typeof item.id !== 'string' || item.id === '') return null;
    const rest = Number(item.restSeconds);
    const sets = Number(item.defaultSets);
    return Object.assign({}, item, {
      id: item.id.slice(0, 120),
      name: String(item.name || '').slice(0, 80) || 'Övning',
      focus: String(item.focus || '').slice(0, 80),
      goal: String(item.goal || ''),
      tips: String(item.tips || ''),
      badgeStyle: typeof item.badgeStyle === 'string' ? item.badgeStyle : 'badge-amber',
      defaultSets: Number.isInteger(sets) && sets >= 1 && sets <= 12 ? sets : 3,
      defaultReps: String(item.defaultReps === undefined ? '10' : item.defaultReps),
      restSeconds: Number.isFinite(rest) && rest >= 0 && rest <= MAX_REST_SECONDS ? rest : 75,
      optional: false,
      timed: item.timed === true,
      priority: item.priority === true
    });
  }

  // Passspecifika ändringar (vila, ordning, extra övningar) som aldrig skrivs till upplägget.
  function normalizeSession(raw, fallbackActive) {
    const source = isPlainObject(raw) ? raw : {};
    const active = typeof source.active === 'boolean' ? source.active : fallbackActive === true;
    if (!active) {
      return { active: false, restOverrides: {}, order: null, extraExercises: [] };
    }
    const restOverrides = {};
    if (isPlainObject(source.restOverrides)) {
      Object.keys(source.restOverrides).forEach(function (id) {
        const seconds = Number(source.restOverrides[id]);
        if (Number.isFinite(seconds) && seconds >= 0 && seconds <= MAX_REST_SECONDS) restOverrides[id] = seconds;
      });
    }
    const seen = {};
    const extraExercises = (Array.isArray(source.extraExercises) ? source.extraExercises : [])
      .slice(0, MAX_EXTRA_EXERCISES)
      .map(sanitizeExtraExercise)
      .filter(function (item) {
        if (!item || seen[item.id]) return false;
        seen[item.id] = true;
        return true;
      });
    const order = Array.isArray(source.order)
      ? source.order.filter(function (id, index, all) { return typeof id === 'string' && all.indexOf(id) === index; })
      : null;
    return { active: true, restOverrides: restOverrides, order: order, extraExercises: extraExercises };
  }

  function buildSessionList(baseExercises, session) {
    const base = Array.isArray(baseExercises) ? baseExercises : [];
    if (!session || session.active !== true) return base;
    const known = {};
    base.forEach(function (ex) { known[ex.id] = true; });
    const all = base.concat((session.extraExercises || []).filter(function (ex) { return !known[ex.id]; }));
    const byId = {};
    all.forEach(function (ex) { byId[ex.id] = ex; });
    const orderedIds = [];
    (session.order || []).forEach(function (id) {
      if (byId[id] && orderedIds.indexOf(id) === -1) orderedIds.push(id);
    });
    all.forEach(function (ex) {
      if (orderedIds.indexOf(ex.id) === -1) orderedIds.push(ex.id);
    });
    const overrides = session.restOverrides || {};
    return orderedIds.map(function (id, index) {
      const clone = Object.assign({}, byId[id]);
      if (Object.prototype.hasOwnProperty.call(overrides, id)) clone.restSeconds = overrides[id];
      clone.order = index + 1;
      return clone;
    });
  }

  // Flyttar en övning ett steg bland sina grannar i samma grupp (ordinarie/valfria). Returnerar ny full ordning eller null.
  function moveInGroup(allIds, groupIds, id, direction) {
    const position = groupIds.indexOf(id);
    const neighbor = groupIds[position + direction];
    if (position < 0 || !neighbor) return null;
    const next = allIds.slice();
    const from = next.indexOf(id);
    const to = next.indexOf(neighbor);
    if (from < 0 || to < 0) return null;
    next.splice(from, 1);
    next.splice(to, 0, id);
    return next;
  }

  function clampRest(currentSeconds, delta) {
    const current = Number(currentSeconds);
    if (!Number.isFinite(current) || !Number.isInteger(delta)) return null;
    return Math.max(0, Math.min(MAX_REST_SECONDS, current + delta));
  }

  return {
    MAX_EXTRA_EXERCISES: MAX_EXTRA_EXERCISES,
    normalizeSession: normalizeSession,
    buildSessionList: buildSessionList,
    moveInGroup: moveInGroup,
    clampRest: clampRest
  };
});
