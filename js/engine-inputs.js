/* The forecast extras every page must give the raw-materials engine, so all pages show the SAME run-out dates
   as Raw materials (12 Dec 2026): Daily consumption corrections, the batches-per-day pace (Line Planner actuals
   or "Set by me") and the use learned from the counts (shared by the Raw materials page in app_docs 'matshared'). */
(function () {
  function addDays(d, n) { var x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  window.ATIC_ENGINE_EXTRAS = function (docs, lpDays, lpSecs, today) {
    docs = docs || {}; var dcd = (docs.daily && docs.daily.days) || {}, days = Object.assign({}, lpDays || {}), secs = Object.assign({}, lpSecs || {}), adj = {};
    Object.keys(dcd).forEach(function (d) { var o = dcd[d]; if (o.batches) { days[d] = o.batches; secs[d] = Object.assign({}, secs[d] || {}); Object.keys(o.batches).forEach(function (k) { secs[d][k.split('|')[1]] = 1; }); } if (o.adj && Object.keys(o.adj).length) adj[d] = o.adj; });
    var all = Object.keys(days).concat(Object.keys(secs)).sort(), wk = {}, sat = {}, nW = 0, nS = 0, list = [];
    for (var d = all[0] || today; d < today; d = addDays(d, 1)) { var w = new Date(d + 'T00:00:00Z').getUTCDay(); if (w === 5 || !(secs[d] || days[d])) continue; var t = w === 6 ? sat : wk; if (w === 6) nS++; else nW++; list.push(d); Object.keys(days[d] || {}).forEach(function (k) { t[k] = (t[k] || 0) + (Number(days[d][k]) || 0); }); }
    var pd = {}, ps = {}; Object.keys(wk).forEach(function (k) { pd[k] = wk[k] / Math.max(1, nW); }); Object.keys(sat).forEach(function (k) { ps[k] = sat[k] / Math.max(1, nS); });
    var rp = { days: nW + nS, weekdays: nW, satDays: nS, perDay: pd, sat: ps, from: list[0] || null, to: list[list.length - 1] || null }, st = docs.settings || {};
    if (st.pace === 'manual' && st.manualPace) { var rnd = function (o) { var r = {}; Object.keys(o || {}).forEach(function (k) { var v = Math.round(o[k]); if (v > 0) r[k] = v; }); return r; }; rp = { days: 99, weekdays: 5, satDays: 1, perDay: rnd(st.manualPace.perDay), sat: rnd(st.manualPace.sat), manual: true, from: null, to: null }; }
    var uf = st.learnUse !== false && docs.matshared && docs.matshared.useFactor ? docs.matshared.useFactor : undefined;
    return { actualDays: days, actualSections: secs, dailyAdj: adj, recentPace: rp, useFactor: uf, dcd: dcd };
  };
})();
