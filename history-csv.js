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

  function escapeCell(value, delimiter) {
    if (value === null || value === undefined) return '';
    var text = String(value);
    var pattern = delimiter === ';' ? /[";\r\n]/ : /[",\r\n]/;
    return pattern.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  // Fritext som börjar med =, +, -, @, tab eller CR tolkas som formel i Excel/Sheets
  function txt(value) {
    if (value === null || value === undefined) return '';
    var text = String(value);
    return /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
  }

  function num(value, decimalComma) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return '';
    var text = String(Math.round(value * 100) / 100);
    return decimalComma ? text.replace('.', ',') : text;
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
    var delimiter = opts.delimiter === ';' ? ';' : ',';
    var dc = opts.decimalComma === true;
    var n = function (value) { return num(value, dc); };

    var entries = (Array.isArray(history) ? history : []).filter(function (e) {
      return e && Array.isArray(e.exercises);
    }).slice().sort(function (a, b) { return (a.timestamp || 0) - (b.timestamp || 0); });

    var lines = [COLUMNS.join(delimiter)];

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
            txt(entry.id),
            entry.dateStr,
            entry.timeStr,
            weekdayOf(entry.timestamp),
            durationMin === null ? '' : n(durationMin),
            txt(entry.routineName),
            exIndex + 1,
            txt(exItem.name),
            txt(meta.english),
            txt(exItem.focus || meta.muscleGroup),
            timed ? 'timed_seconds' : 'repetitions',
            bool(meta.bodyweight === true),
            txt(exItem.goal || meta.goal),
            n(exItem.restSeconds !== undefined ? Number(exItem.restSeconds) : meta.restSeconds),
            bool(exItem.sessionOnly === true || meta.sessionOnly === true),
            setIndex + 1,
            n(weight),
            timed ? '' : n(amount),
            timed ? n(amount) : '',
            n(volume),
            Number.isFinite(Number(entry.totalSets)) ? entry.totalSets : '',
            n(Number(entry.totalVolumeKg))
          ].map(function (cell) { return escapeCell(cell, delimiter); }).join(delimiter));
        });
      });
    });

    // BOM gör att Excel öppnar åäö rätt; radbrytning enligt RFC 4180
    return '\ufeff' + lines.join('\r\n') + '\r\n';
  }

  return { COLUMNS: COLUMNS, buildHistoryCsv: buildHistoryCsv, escapeCell: escapeCell };
});
