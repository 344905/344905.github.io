'use strict';

(function (root, factory) {
  const createBackupImportPlan = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = { createBackupImportPlan: createBackupImportPlan };
  } else {
    root.createBackupImportPlan = createBackupImportPlan;
  }
})(typeof globalThis === 'object' ? globalThis : this, function () {
  function clone(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  }

  function cloneList(value) {
    return Array.isArray(value) ? value.map(clone) : [];
  }

  function hasOwn(value, key) {
    return Object.prototype.hasOwnProperty.call(value, key);
  }

  function mergeById(existing, incoming) {
    const result = cloneList(existing);
    const ids = new Set(result.filter(function (item) {
      return item && item.id !== undefined && item.id !== null && item.id !== '';
    }).map(function (item) {
      return String(item.id);
    }));

    incoming.forEach(function (item) {
      const id = item && item.id !== undefined && item.id !== null && item.id !== ''
        ? String(item.id)
        : null;
      if (id === null || !ids.has(id)) {
        result.push(clone(item));
        if (id !== null) ids.add(id);
      }
    });
    return result;
  }

  function mergeUnknownFields(existing, incoming) {
    const result = {};
    ['top', 'data'].forEach(function (key) {
      result[key] = Object.assign({}, clone(incoming && incoming[key]) || {}, clone(existing && existing[key]) || {});
    });
    return result;
  }

  return function createBackupImportPlan(current, incoming, mode) {
    if (mode !== 'replace' && mode !== 'merge') {
      throw new TypeError('Backup import mode must be replace or merge.');
    }

    const plan = {
      history: cloneList(current.history),
      customExercises: cloneList(current.customExercises),
      routines: cloneList(current.routines),
      activeRoutineId: current.activeRoutineId,
      draft: clone(current.draft),
      unknownFields: clone(current.unknownFields) || { top: {}, data: {} }
    };

    if (mode === 'replace') {
      ['history', 'customExercises', 'routines'].forEach(function (key) {
        if (hasOwn(incoming, key)) plan[key] = cloneList(incoming[key]);
      });
      if (hasOwn(incoming, 'activeRoutineId')) plan.activeRoutineId = incoming.activeRoutineId;
      else if (hasOwn(incoming, 'routines') && plan.routines.length > 0) {
        plan.activeRoutineId = plan.routines[0].id;
      }
      if (hasOwn(incoming, 'draft')) plan.draft = clone(incoming.draft);
      if (hasOwn(incoming, 'unknownFields')) plan.unknownFields = clone(incoming.unknownFields);
      return plan;
    }

    if (hasOwn(incoming, 'history')) {
      plan.history = mergeById(plan.history, incoming.history).sort(function (a, b) {
        return (Number(b && b.timestamp) || 0) - (Number(a && a.timestamp) || 0);
      });
    }
    if (hasOwn(incoming, 'customExercises')) {
      plan.customExercises = mergeById(plan.customExercises, incoming.customExercises);
    }
    if (hasOwn(incoming, 'routines')) plan.routines = mergeById(plan.routines, incoming.routines);
    if (hasOwn(incoming, 'unknownFields')) {
      plan.unknownFields = mergeUnknownFields(plan.unknownFields, incoming.unknownFields);
    }
    if (plan.routines.length > 0 && !plan.routines.some(function (routine) {
      return routine.id === plan.activeRoutineId;
    })) {
      plan.activeRoutineId = plan.routines[0].id;
    }
    return plan;
  };
});
