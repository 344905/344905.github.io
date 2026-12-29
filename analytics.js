(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Analytics = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DAY_MS = 86400000;
  var WEEK_MS = 7 * DAY_MS;

  function parseDay(dateStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
    if (!m) return null;
    var ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isFinite(ms) ? ms : null;
  }

  function formatDay(ms) {
    return new Date(ms).toISOString().slice(0, 10);
  }

  // Måndag (UTC-midnatt) för veckan som dagen ligger i
  function weekStartMs(dayMs) {
    var dow = (new Date(dayMs).getUTCDay() + 6) % 7;
    return dayMs - dow * DAY_MS;
  }

  function defaultParseWeight(v) { return parseFloat(String(v === undefined || v === null ? '' : v).replace(',', '.')); }
  function defaultParseReps(v) { return parseInt(String(v === undefined || v === null ? '' : v), 10); }

  // Plattar ut historiken till en lista pass med giltiga set, äldst först.
  function normalize(history, options) {
    var opts = options || {};
    var parseWeight = opts.parseWeight || defaultParseWeight;
    var parseReps = opts.parseReps || defaultParseReps;
    var resolveMeta = opts.resolveMeta || function () { return {}; };

    return (Array.isArray(history) ? history : []).map(function (entry) {
      if (!entry || !Array.isArray(entry.exercises)) return null;
      var dayMs = parseDay(entry.dateStr);
      if (dayMs === null) return null;
      var exercises = entry.exercises.map(function (ex) {
        if (!ex) return null;
        var meta = resolveMeta(ex) || {};
        var timed = ex.timed === true || meta.timed === true;
        var sets = (Array.isArray(ex.sets) ? ex.sets : []).map(function (s) {
          var w = parseWeight(s && s.weight);
          var r = parseReps(s && s.reps);
          if (Number.isNaN(r) || r <= 0) return null;
          return { weight: Number.isNaN(w) || w < 0 ? 0 : w, amount: r };
        }).filter(Boolean);
        if (sets.length === 0) return null;
        return {
          key: String(ex.id || ex.name || ''),
          name: String(ex.name || 'Övning'),
          timed: timed,
          group: String(ex.focus || meta.muscleGroup || 'Okänd'),
          sets: sets
        };
      }).filter(Boolean);
      return {
        id: String(entry.id || ''),
        dayMs: dayMs,
        timestamp: Number(entry.timestamp) || dayMs,
        durationSec: Number(entry.durationSec) > 0 ? Number(entry.durationSec) : 0,
        exercises: exercises
      };
    }).filter(Boolean).sort(function (a, b) { return a.timestamp - b.timestamp; });
  }

  // Epley; endast för set med vikt och högst 30 reps
  function estimateOneRepMax(weight, reps) {
    if (!(weight > 0) || !(reps > 0)) return 0;
    if (reps === 1) return weight;
    return weight * (1 + reps / 30);
  }

  function round1(value) { return Math.round(value * 10) / 10; }

  function listExercises(sessions) {
    var map = {};
    sessions.forEach(function (s) {
      s.exercises.forEach(function (ex) {
        var item = map[ex.key] || (map[ex.key] = { key: ex.key, name: ex.name, timed: ex.timed, sessions: 0 });
        item.name = ex.name;
        item.sessions += 1;
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return b.sessions - a.sessions || a.name.localeCompare(b.name, 'sv'); });
  }

  function exerciseSeries(sessions, key) {
    var points = [];
    sessions.forEach(function (s) {
      s.exercises.forEach(function (ex) {
        if (ex.key !== key) return;
        var topWeight = 0;
        var bestOneRm = 0;
        var volume = 0;
        var maxAmount = 0;
        ex.sets.forEach(function (set) {
          if (set.weight > topWeight) topWeight = set.weight;
          maxAmount = Math.max(maxAmount, set.amount);
          if (!ex.timed) {
            bestOneRm = Math.max(bestOneRm, estimateOneRepMax(set.weight, set.amount));
            volume += set.weight * set.amount;
          }
        });
        points.push({
          date: formatDay(s.dayMs),
          timed: ex.timed,
          topWeight: round1(topWeight),
          oneRm: round1(bestOneRm),
          volume: Math.round(volume),
          maxSeconds: ex.timed ? maxAmount : 0,
          sets: ex.sets.length
        });
      });
    });
    return points;
  }

  function streaks(weekSet, currentWeekMs) {
    var weeks = Object.keys(weekSet).map(Number).sort(function (a, b) { return a - b; });
    var longest = 0;
    var run = 0;
    var prev = null;
    weeks.forEach(function (w) {
      run = prev !== null && w - prev === WEEK_MS ? run + 1 : 1;
      longest = Math.max(longest, run);
      prev = w;
    });
    // Pågående vecka utan pass bryter inte streaken förrän veckan är slut
    var cursor = weekSet[currentWeekMs] ? currentWeekMs : currentWeekMs - WEEK_MS;
    var current = 0;
    while (weekSet[cursor]) {
      current += 1;
      cursor -= WEEK_MS;
    }
    return { current: current, longest: longest };
  }

  function personalRecords(sessions, fromMs) {
    var best = {};
    var records = [];
    sessions.forEach(function (s) {
      s.exercises.forEach(function (ex) {
        ex.sets.forEach(function (set) {
          var value = ex.timed ? set.amount : set.weight;
          if (!(value > 0)) return;
          var prev = best[ex.key];
          if (prev === undefined || value > prev) {
            best[ex.key] = value;
            if (s.dayMs >= fromMs && prev !== undefined) {
              var existing = records.filter(function (r) { return r.key === ex.key; })[0];
              var record = {
                key: ex.key, name: ex.name, timed: ex.timed, value: value,
                previous: prev, date: formatDay(s.dayMs),
                reps: ex.timed ? null : set.amount
              };
              if (existing) records[records.indexOf(existing)] = record;
              else records.push(record);
            }
          }
        });
      });
    });
    return records.sort(function (a, b) { return a.date < b.date ? 1 : (a.date > b.date ? -1 : 0); });
  }

  /**
   * options.today: 'YYYY-MM-DD'; options.weeks: antal veckor bakåt (inkl. innevarande) eller null för allt.
   */
  function summarize(history, options) {
    var opts = options || {};
    var all = normalize(history, opts);
    var todayMs = parseDay(opts.today) !== null ? parseDay(opts.today) : weekStartMs(Date.now());
    var currentWeekMs = weekStartMs(todayMs);
    var weeksBack = Number(opts.weeks) > 0 ? Number(opts.weeks) : null;
    var firstWeekMs = weeksBack ? currentWeekMs - (weeksBack - 1) * WEEK_MS
      : (all.length ? weekStartMs(all[0].dayMs) : currentWeekMs);
    var sessions = all.filter(function (s) { return s.dayMs >= firstWeekMs && s.dayMs < currentWeekMs + WEEK_MS; });

    var weekList = [];
    for (var w = firstWeekMs; w <= currentWeekMs; w += WEEK_MS) {
      weekList.push({ weekStart: formatDay(w), ms: w, sessions: 0, sets: 0, volume: 0 });
    }
    var weekIndex = {};
    weekList.forEach(function (item, i) { weekIndex[item.ms] = i; });

    var groupSets = {};
    var groupTotals = {};
    var weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
    var heatmap = {};
    var durations = [];
    var totalSets = 0;
    var totalVolume = 0;

    sessions.forEach(function (s) {
      var wi = weekIndex[weekStartMs(s.dayMs)];
      var weekItem = weekList[wi];
      weekItem.sessions += 1;
      weekdayCounts[(new Date(s.dayMs).getUTCDay() + 6) % 7] += 1;
      var day = formatDay(s.dayMs);
      heatmap[day] = (heatmap[day] || 0) + 1;
      if (s.durationSec > 0) durations.push({ date: day, minutes: round1(s.durationSec / 60) });
      s.exercises.forEach(function (ex) {
        ex.sets.forEach(function (set) {
          totalSets += 1;
          weekItem.sets += 1;
          if (!ex.timed) {
            var v = set.weight * set.amount;
            weekItem.volume += v;
            totalVolume += v;
          }
          var series = groupSets[ex.group] || (groupSets[ex.group] = weekList.map(function () { return 0; }));
          series[wi] += 1;
          groupTotals[ex.group] = (groupTotals[ex.group] || 0) + 1;
        });
      });
    });

    var weekSet = {};
    all.forEach(function (s) { weekSet[weekStartMs(s.dayMs)] = true; });

    var avgDuration = durations.length
      ? round1(durations.reduce(function (sum, d) { return sum + d.minutes; }, 0) / durations.length)
      : 0;

    return {
      weeks: weekList.map(function (item) {
        return { weekStart: item.weekStart, sessions: item.sessions, sets: item.sets, volume: Math.round(item.volume) };
      }),
      totals: { sessions: sessions.length, sets: totalSets, volume: Math.round(totalVolume) },
      streak: streaks(weekSet, currentWeekMs),
      records: personalRecords(all, firstWeekMs),
      weekdayCounts: weekdayCounts,
      heatmap: heatmap,
      durations: durations,
      avgDurationMin: avgDuration,
      muscleGroups: Object.keys(groupSets)
        .sort(function (a, b) { return groupTotals[b] - groupTotals[a]; })
        .map(function (name) { return { name: name, total: groupTotals[name], perWeek: groupSets[name] }; }),
      exercises: listExercises(all),
      sessionsAll: all
    };
  }

  return {
    normalize: normalize,
    summarize: summarize,
    exerciseSeries: exerciseSeries,
    estimateOneRepMax: estimateOneRepMax,
    weekStartMs: weekStartMs,
    parseDay: parseDay,
    formatDay: formatDay
  };
});
