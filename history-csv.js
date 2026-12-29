(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HistoryCsv = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // En rad per genomfört set. Kolumnnamnen är engelska och enheterna ligger i namnen
  // så att filen går att tolka utan separat dokumentation.
  var COLUMNS = [
    'session_id',
    'date',
    'time',
    'weekday',
    'session_duration_min',
    'routine_name',
    'exercise_order_in_session',
    'exercise_name',
    'exercise_name_english',
    'muscle_group',
    'exercise_type',
    'is_bodyweight_exercise',
    'planned_goal_sets_x_reps_or_seconds',
    'planned_rest_between_sets_s',
    'added_for_this_session_only',
    'set_number',
    'weight_kg',
    'reps',
    'duration_s',
    'volume_kg',
    'session_total_sets',
    'session_total_volume_kg'
  ];

  var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  function escapeCell(value) {
    if (value === null || value === undefined) return '';
    var text = String(value);
    return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  function num(value) {
    return typeof value === 'number' && Number.isFinite(value) ? String(Math.round(value * 100) / 100) : '';
  }

  function bool(value) {
    return value === true ? 'true' : (value === false ? 'false' : '');
  }

  function weekdayOf(timestamp) {
    var d = new Date(timestamp);
    return Number.isFinite(d.getTime()) ? WEEKDAYS[d.getDay()] : '';
  }

  /**
   * options.parseWeight(raw) / options.parseReps(raw): returnerar tal eller NaN.
   * options.resolveMeta(exerciseItem): returnerar { english, muscleGroup, timed, bodyweight, goal, restSeconds, sessionOnly }.
   */
  function buildHistoryCsv(history, options) {
    var opts = options || {};
    var parseWeight = opts.parseWeight || function (v) { return parseFloat(String(v).replace(',', '.')); };
    var parseReps = opts.parseReps || function (v) { return parseInt(String(v), 10); };
    var resolveMeta = opts.resolveMeta || function () { return {}; };

    var entries = (Array.isArray(history) ? history : []).filter(function (e) {
      return e && Array.isArray(e.exercises);
    }).slice().sort(function (a, b) { return (a.timestamp || 0) - (b.timestamp || 0); });

    var lines = [COLUMNS.join(',')];

    entries.forEach(function (entry) {
      var durationMin = Number.isFinite(Number(entry.durationSec)) && Number(entry.durationSec) > 0
        ? Math.round(Number(entry.durationSec) / 6) / 10
        : null;
      entry.exercises.forEach(function (exItem, exIndex) {
        var meta = resolveMeta(exItem) || {};
        var timed = exItem.timed === true || meta.timed === true;
        (Array.isArray(exItem.sets) ? exItem.sets : []).forEach(function (set, setIndex) {
          var w = parseWeight(set && set.weight);
          var r = parseReps(set && set.reps);
          var weight = Number.isNaN(w) ? null : w;
          var amount = Number.isNaN(r) ? null : r;
          var volume = !timed && weight !== null && amount !== null && weight > 0 ? weight * amount : null;
          lines.push([
            entry.id,
            entry.dateStr,
            entry.timeStr,
            weekdayOf(entry.timestamp),
            durationMin === null ? '' : String(durationMin),
            entry.routineName || '',
            exIndex + 1,
            exItem.name,
            meta.english || '',
            exItem.focus || meta.muscleGroup || '',
            timed ? 'timed_seconds' : 'repetitions',
            bool(meta.bodyweight === true),
            exItem.goal || meta.goal || '',
            num(exItem.restSeconds !== undefined ? Number(exItem.restSeconds) : meta.restSeconds),
            bool(exItem.sessionOnly === true || meta.sessionOnly === true),
            setIndex + 1,
            num(weight),
            timed ? '' : num(amount),
            timed ? num(amount) : '',
            num(volume),
            Number.isFinite(Number(entry.totalSets)) ? entry.totalSets : '',
            num(Number(entry.totalVolumeKg))
          ].map(escapeCell).join(','));
        });
      });
    });

    // BOM gör att Excel öppnar åäö rätt; radbrytning enligt RFC 4180
    return '\ufeff' + lines.join('\r\n') + '\r\n';
  }

  return { COLUMNS: COLUMNS, buildHistoryCsv: buildHistoryCsv, escapeCell: escapeCell };
});
