(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BackupReminder = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DAY_MS = 24 * 60 * 60 * 1000;

  // Påminn när det finns pass som inte ingår i senaste JSON-backup och backupen är gammal (eller saknas).
  function evaluate(history, lastBackupAt, now, thresholdDays) {
    var list = Array.isArray(history) ? history : [];
    var threshold = (thresholdDays || 14) * DAY_MS;
    var last = Number(lastBackupAt);
    var hasBackup = Number.isFinite(last) && last > 0;
    var unsaved = list.filter(function (entry) {
      var ts = Number(entry && entry.timestamp);
      return !hasBackup || (Number.isFinite(ts) && ts > last);
    }).length;
    var age = hasBackup ? now - last : null;
    var show = unsaved > 0 && (!hasBackup || age >= threshold);
    return {
      show: show,
      unsavedSessions: unsaved,
      hasBackup: hasBackup,
      daysSince: hasBackup ? Math.floor(age / DAY_MS) : null
    };
  }

  function message(result) {
    if (!result.show) return '';
    var sessions = result.unsavedSessions === 1 ? '1 pass' : result.unsavedSessions + ' pass';
    if (!result.hasBackup) {
      return 'Du har ingen säkerhetskopia än. All historik ligger bara i den här webbläsaren – exportera en backup så du inte tappar den.';
    }
    return 'Senaste backup är ' + result.daysSince + ' dagar gammal och ' + sessions + ' saknas i den. Exportera en ny backup.';
  }

  return { evaluate: evaluate, message: message, DAY_MS: DAY_MS };
});
