(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Charts = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Enkla SVG-diagram som strängar. Färger styrs av CSS-klasser (ch-s0…ch-s7, ch-axis, ch-grid, ch-label)
  // så att temabyte inte kräver omritning.
  var W = 320;
  var PAD = { top: 10, right: 8, bottom: 22, left: 34 };

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function r1(n) { return Math.round(n * 10) / 10; }

  function niceMax(value) {
    if (!(value > 0)) return 1;
    var exp = Math.pow(10, Math.floor(Math.log10(value)));
    var f = value / exp;
    var nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
    return nice * exp;
  }

  // Antal (set, pass) ska ha heltalsaxel
  function intMax(value) {
    var m = Math.max(Math.ceil(value), 1);
    return m <= 5 ? m : niceMax(m);
  }

  function axisMax(value, integer) {
    return integer ? intMax(value) : niceMax(value);
  }

  function stepsFor(max) {
    if (max <= 5 && Number.isInteger(max)) return max;
    return max % 4 === 0 ? 4 : (max % 5 === 0 ? 5 : 4);
  }

  function formatTick(n) {
    return n >= 1000 ? (r1(n / 1000) + 'k').replace('.', ',') : String(r1(n)).replace('.', ',');
  }

  function frame(height, max, ariaLabel, body, xLabelsSvg) {
    var plotH = height - PAD.top - PAD.bottom;
    var grid = '';
    var steps = stepsFor(max);
    for (var i = 0; i <= steps; i++) {
      var v = (max / steps) * i;
      var y = PAD.top + plotH - (plotH * i) / steps;
      grid += '<line class="ch-grid" x1="' + PAD.left + '" x2="' + (W - PAD.right) + '" y1="' + r1(y) + '" y2="' + r1(y) + '"/>' +
        '<text class="ch-label" x="' + (PAD.left - 4) + '" y="' + r1(y + 3) + '" text-anchor="end">' + formatTick(v) + '</text>';
    }
    return '<svg class="chart-svg" viewBox="0 0 ' + W + ' ' + height + '" role="img" aria-label="' + esc(ariaLabel) + '" preserveAspectRatio="xMidYMid meet">' +
      grid + body + xLabelsSvg + '</svg>';
  }

  // Visar högst ~6 etiketter så att de inte går in i varandra
  function xLabels(labels, xAt, height) {
    var step = labels.length <= 8 ? 1 : Math.ceil(labels.length / 6);
    var out = '';
    labels.forEach(function (label, i) {
      if (i % step !== 0) return;
      out += '<text class="ch-label" x="' + r1(xAt(i)) + '" y="' + (height - 6) + '" text-anchor="middle">' + esc(label) + '</text>';
    });
    return out;
  }

  /**
   * items: [{label, value}] -> stapeldiagram i en serie.
   */
  function barChart(items, opts) {
    var o = opts || {};
    var height = o.height || 160;
    var plotW = W - PAD.left - PAD.right;
    var plotH = height - PAD.top - PAD.bottom;
    var max = axisMax(Math.max.apply(null, items.map(function (i) { return i.value; }).concat([0])), o.integer);
    var slot = plotW / Math.max(items.length, 1);
    var barW = Math.min(28, slot * 0.7);
    var body = items.map(function (item, i) {
      var h = (item.value / max) * plotH;
      var x = PAD.left + slot * i + (slot - barW) / 2;
      return '<rect class="ch-s' + (o.seriesClass || 0) + '" x="' + r1(x) + '" y="' + r1(PAD.top + plotH - h) + '" width="' + r1(barW) + '" height="' + r1(h) + '" rx="2"><title>' +
        esc(item.label + ': ' + item.value + (o.unit ? ' ' + o.unit : '')) + '</title></rect>';
    }).join('');
    var labels = xLabels(items.map(function (i) { return i.label; }), function (i) { return PAD.left + slot * i + slot / 2; }, height);
    return frame(height, max, o.ariaLabel || 'Stapeldiagram', body, labels);
  }

  /**
   * labels: x-etiketter; series: [{name, values:[...]}] staplade ovanpå varandra.
   */
  function stackedBarChart(labels, series, opts) {
    var o = opts || {};
    var height = o.height || 180;
    var plotW = W - PAD.left - PAD.right;
    var plotH = height - PAD.top - PAD.bottom;
    var totals = labels.map(function (_, i) {
      return series.reduce(function (sum, s) { return sum + (s.values[i] || 0); }, 0);
    });
    var max = axisMax(Math.max.apply(null, totals.concat([0])), o.integer);
    var slot = plotW / Math.max(labels.length, 1);
    var barW = Math.min(28, slot * 0.7);
    var body = '';
    labels.forEach(function (label, i) {
      var y = PAD.top + plotH;
      series.forEach(function (s, si) {
        var v = s.values[i] || 0;
        if (v <= 0) return;
        var h = (v / max) * plotH;
        y -= h;
        body += '<rect class="ch-s' + (si % 8) + '" x="' + r1(PAD.left + slot * i + (slot - barW) / 2) + '" y="' + r1(y) + '" width="' + r1(barW) + '" height="' + r1(h) + '"><title>' +
          esc(label + ' · ' + s.name + ': ' + v + (o.unit ? ' ' + o.unit : '')) + '</title></rect>';
      });
    });
    return frame(height, max, o.ariaLabel || 'Staplat stapeldiagram', body,
      xLabels(labels, function (i) { return PAD.left + slot * i + slot / 2; }, height));
  }

  /**
   * labels: x-etiketter; series: [{name, values:[tal|null]}]. Delar y-axel.
   */
  function lineChart(labels, series, opts) {
    var o = opts || {};
    var height = o.height || 170;
    var plotW = W - PAD.left - PAD.right;
    var plotH = height - PAD.top - PAD.bottom;
    var all = [];
    series.forEach(function (s) { s.values.forEach(function (v) { if (typeof v === 'number') all.push(v); }); });
    var max = niceMax(Math.max.apply(null, all.concat([0])));
    var xAt = function (i) {
      return labels.length <= 1 ? PAD.left + plotW / 2 : PAD.left + (plotW * i) / (labels.length - 1);
    };
    var yAt = function (v) { return PAD.top + plotH - (v / max) * plotH; };
    var body = '';
    series.forEach(function (s, si) {
      var cls = 'ch-s' + (si % 8);
      var path = '';
      var pen = false;
      var dots = '';
      s.values.forEach(function (v, i) {
        if (typeof v !== 'number') { pen = false; return; }
        path += (pen ? 'L' : 'M') + r1(xAt(i)) + ' ' + r1(yAt(v)) + ' ';
        pen = true;
        dots += '<circle class="' + cls + ' ch-dot" cx="' + r1(xAt(i)) + '" cy="' + r1(yAt(v)) + '" r="3"><title>' +
          esc(labels[i] + ' · ' + s.name + ': ' + String(v).replace('.', ',') + (o.unit ? ' ' + o.unit : '')) + '</title></circle>';
      });
      body += '<path class="' + cls + ' ch-line" d="' + path.trim() + '" fill="none"/>' + dots;
    });
    return frame(height, max, o.ariaLabel || 'Linjediagram', body, xLabels(labels, xAt, height));
  }

  /**
   * days: { 'YYYY-MM-DD': antal }; endDay/startDay som UTC-ms för måndag-vecka-grid.
   * Returnerar SVG med en kolumn per vecka (mån–sön uppifrån och ned).
   */
  function heatmap(days, startMs, weeks, todayMs) {
    var cell = 16;
    var gap = 3;
    var left = 0;
    var width = left + weeks * (cell + gap);
    var height = 7 * (cell + gap);
    var out = '';
    for (var w = 0; w < weeks; w++) {
      for (var d = 0; d < 7; d++) {
        var ms = startMs + (w * 7 + d) * 86400000;
        if (ms > todayMs) continue;
        var key = new Date(ms).toISOString().slice(0, 10);
        var n = days[key] || 0;
        var level = n === 0 ? 0 : n === 1 ? 2 : 3;
        out += '<rect class="ch-h' + level + '" x="' + (left + w * (cell + gap)) + '" y="' + (d * (cell + gap)) + '" width="' + cell + '" height="' + cell + '" rx="3"><title>' +
          esc(key + (n ? ': ' + n + ' pass' : ': vilodag')) + '</title></rect>';
      }
    }
    return '<svg class="chart-svg heatmap-svg" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Kalender över tränade dagar" preserveAspectRatio="xMinYMin meet">' + out + '</svg>';
  }

  return { barChart: barChart, stackedBarChart: stackedBarChart, lineChart: lineChart, heatmap: heatmap, niceMax: niceMax, esc: esc };
});
