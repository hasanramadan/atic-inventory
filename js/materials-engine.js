/* ATIC Oman raw material forecast engine. Shared by the web app and the weekly email job. */
(function (root) {
  var DAY = 86400000;
  function iso(d) { return new Date(d).toISOString().slice(0, 10); }
  function parse(s) { return new Date(s + 'T00:00:00Z').getTime(); }
  function addDays(s, n) { return iso(parse(s) + n * DAY); }
  function dow(s) { return new Date(parse(s)).getUTCDay(); } // 0 = Sunday
  function weekStart(s) { return addDays(s, -dow(s)); }
  function diffDays(a, b) { return Math.round((parse(b) - parse(a)) / DAY); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function round(x, n) { var p = Math.pow(10, n || 0); return Math.round(x * p) / p; }

  /* Purchase orders → stock events in the app's units. Each receipt adds what really arrived on the day it arrived;
     what is still to come of an open (or partly received) order arrives on its expected date.
     toApp converts the order's own unit into the app unit (orders typed on the Inventory items, e.g. bags → kg).
     Old orders marked "received" before receipts were recorded have no date and stay out, as before. */
  function orderEvents(list) {
    var out = [];
    (list || []).forEach(function (o) {
      if (!o || !o.material || o.status === 'cancelled') return;
      var f = Number(o.toApp) > 0 ? Number(o.toApp) : 1, got = 0;
      (o.receipts || []).forEach(function (r) { var q = Number(r.qty) || 0; got += q; if (q && r.date && !r.inCount) out.push({ material: o.material, eta: r.date, qty: q * f, received: true, ref: o.ref }); });
      if (o.status === 'received' || o.status === 'closed') return;
      var rest = (Number(o.qty) || 0) - got;
      if (rest > 0 && o.eta) out.push({ material: o.material, eta: o.eta, qty: rest * f, received: false, ref: o.ref });
    });
    return out;
  }

  /* A recipe belongs to the PRODUCT: whatever section the batch is made on, it uses the same materials.
     A material missing (or 0) on one section is taken from the other section, so e.g. GM on Section 1 uses the
     same salt as GM on Section 2. Two different, non-zero amounts stay as set (a deliberate section recipe). */
  function productRecipes(m) {
    Object.keys(m.recipes || {}).forEach(function (p) {
      var r = m.recipes[p] || {}, secs = ['SEC-1', 'SEC-2'], mats = {};
      Object.keys(r).forEach(function (s) { if (secs.indexOf(s) < 0) secs.push(s); Object.keys(r[s] || {}).forEach(function (k) { if (Number(r[s][k]) > 0) mats[k] = 1; }); });
      secs.forEach(function (s) {
        r[s] = Object.assign({}, r[s] || {});
        Object.keys(mats).forEach(function (k) {
          if (Number(r[s][k]) > 0) return;
          var v = 0; secs.forEach(function (o) { if (o !== s && r[o] && Number(r[o][k]) > v) v = Number(r[o][k]); });
          if (v > 0) r[s][k] = v;
        });
      });
      m.recipes[p] = r;
    });
  }
  /* Merge saved edits (db) over the baseline built from the Jan–Sep sheets. */
  function buildModel(base, saved) {
    saved = saved || {};
    var m = clone(base);
    var mat = (saved.materials && saved.materials.items) || {};
    /* raw materials added from the Inventory (not in the Jan–Sep baseline): same defaults as the others */
    ((saved.materials && saved.materials.extra) || []).forEach(function (x) {
      if (!x || !x.id || m.materials.some(function (y) { return y.id === x.id; })) return;
      m.materials.push(Object.assign({ unit: 'kg', recipeUnit: x.unit || 'kg', recipeFactor: 1, leadMinDays: 60, leadMaxDays: 90, safetyWeeks: 2, orderCoverWeeks: 8, note: 'Added from the inventory' }, x));
    });
    m.materials.forEach(function (x) { if (mat[x.id]) Object.assign(x, mat[x.id]); });
    if (saved.recipes && saved.recipes.recipes) {
      var r = saved.recipes.recipes;
      Object.keys(r).forEach(function (p) {
        m.recipes[p] = m.recipes[p] || {};
        Object.keys(r[p]).forEach(function (s) { m.recipes[p][s] = r[p][s]; });
      });
    }
    productRecipes(m);
    /* extra recipes per product (e.g. a second GM recipe): { GM: { v1: { name, 'SEC-1': {...}, 'SEC-2': {...} } } }.
       A section left empty uses the other section's amounts, like the main recipe. */
    m.variants = clone((saved.recipes && saved.recipes.variants) || {});
    /* the recipe used when nothing else says so (GM: No Irani, UAE instead), and the recipes really used on past days, kept apart from the factory plan so a new plan never changes the past */
    m.recDefault = clone((saved.recipes && saved.recipes.defaults) || {}); m.recInUse = clone((saved.recipes && saved.recipes.inUse) || {}); m.recHist = clone((saved.recipes && saved.recipes.history) || {});
    Object.keys(m.variants).forEach(function (p) { Object.keys(m.variants[p] || {}).forEach(function (v) {
      var r = m.variants[p][v]; ['SEC-1', 'SEC-2'].forEach(function (s) { var o = s === 'SEC-1' ? 'SEC-2' : 'SEC-1'; r[s] = Object.assign({}, r[s] || {}); Object.keys(r[o] || {}).forEach(function (k) { if (!(Number(r[s][k]) > 0) && Number(r[o][k]) > 0) r[s][k] = Number(r[o][k]); }); });
    }); });
    /* 19 Dec 2026: citric acid is ALWAYS monohydrate (the factory has no anhydrous; Odoo CTA002). Any recipe still written
       with anhydrous takes monohydrate instead: WV the same amount (5 kg a batch, as in Odoo), others +9.4% by weight. */
    if (m.materials.some(function (x) { return x.id === 'citricmono'; })) {
      var toMono = function (prod, r) { if (!r || !(Number(r.citric) > 0)) return; var f = prod === 'WV' ? 1 : 210.14 / 192.12; r.citricmono = (Number(r.citricmono) || 0) + Number(r.citric) * f; r.citric = 0; };
      Object.keys(m.recipes || {}).forEach(function (p) { ['SEC-1', 'SEC-2'].forEach(function (s) { toMono(p, (m.recipes[p] || {})[s]); }); });
      Object.keys(m.variants || {}).forEach(function (p) { Object.keys(m.variants[p] || {}).forEach(function (v) { ['SEC-1', 'SEC-2'].forEach(function (s) { toMono(p, (m.variants[p][v] || {})[s]); }); }); });
      Object.keys(m.recHist || {}).forEach(function (d) { var h = m.recHist[d]; if (h && typeof h === 'object') Object.keys(h).forEach(function (k) { var x = h[k]; if (x && typeof x === 'object' && !Array.isArray(x)) toMono(String(k).split('|')[0], x); }); });
    }
    var st = (saved.stock && saved.stock.items) || {};
    Object.keys(st).forEach(function (k) { m.stock[k] = st[k]; });
    m.plan = (saved.plan && saved.plan.days) ? saved.plan : { days: {}, weeks: [] };
    m.orders = orderEvents(saved.orders || []);
    m.settings = Object.assign({ basisWeeks: 8 }, saved.settings || {});
    m.actualDays = saved.actualDays || {};
    m.dailyAdj = saved.dailyAdj || {};
    m.useFactor = saved.useFactor || {}; /* learned from the inventory counts: real use ÷ what the recipes say, per material */
    m.recentPace = saved.recentPace || null; /* hand corrections from Daily consumption: { date: { materialId: extra (+/-) } } */
    m.actualSections = saved.actualSections || {}; /* sections with an actual entered that day (even 0 batches) */ /* batches really prepared, from the Line Planner actuals: { date: { 'GM|SEC-2': 13 } } */
    return m;
  }

  /* Average batches per week for each product and section, from full weeks of history. */
  function avgWeekly(m) {
    var weeks = m.weeks, n = weeks.length;
    var full = [];
    for (var i = 0; i < n; i++) {
      var ws = weeks[i], we = addDays(ws, 6);
      if (ws >= m.history.from && we <= m.history.to) full.push(i);
    }
    var basis = m.settings.basisWeeks === 'all' ? full : full.slice(-Number(m.settings.basisWeeks || 8));
    var out = {};
    m.products.forEach(function (p) {
      var arr = m.weeklyBatches[p.id] || [], use = basis;
      var sum = 0; use.forEach(function (i) { sum += arr[i] || 0; });
      // a product not made in the last weeks is still a product: fall back to its Jan–Sep average instead of "no use"
      if (!sum && use !== full) { use = full; sum = 0; use.forEach(function (i) { sum += arr[i] || 0; }); }
      var avg = use.length ? sum / use.length : 0;
      var vals = use.map(function (i) { return arr[i] || 0; });
      out[p.id] = { total: avg, weeks: use.length, values: vals, sections: {}, fallback: use !== basis };
      if (p.id === 'GM') {
        out[p.id].sections['SEC-1'] = avg * m.gmSectionShare['SEC-1'];
        out[p.id].sections['SEC-2'] = avg * m.gmSectionShare['SEC-2'];
      } else out[p.id].sections[p.sections[0]] = avg;
    });
    return out;
  }

  /* Batches expected on one day: the factory plan when that week is planned, otherwise the average pace. */
  /* Days with no factory plan and no actual: the RECENT pace from the Line Planner actuals (batches per working day,
     per product and section, Saturdays apart) when there are at least 3 recent days; otherwise the Jan–Sep history average. */
  function useRecent(m) { return m.recentPace && m.recentPace.days >= 3 && m.settings.pace !== 'history'; }
  function paceItems(m, d, avg, sc) {
    var res = [];
    if (d === 5) return res;
    if (useRecent(m)) {
      var rp = m.recentPace, src = d === 6 ? (rp.satDays ? rp.sat : null) : rp.perDay;
      Object.keys(src || rp.perDay).forEach(function (k) {
        var b = (src ? src[k] : rp.perDay[k] * 0.5) * (sc.demandPct / 100), q = k.split('|');
        if (q[0] === 'GM' && sc.extraGM) b += sc.extraGM / 5.5 * (m.gmSectionShare[q[1]] || 0.5);
        if (b > 0) res.push({ product: q[0], section: q[1], batches: b, source: 'recent' });
      });
      return res;
    }
    var share = m.weekdayShare[d] || 0;
    Object.keys(avg).forEach(function (p) {
      Object.keys(avg[p].sections).forEach(function (s) {
        var b = avg[p].sections[s] * share * (sc.demandPct / 100);
        if (p === 'GM' && sc.extraGM) b += sc.extraGM * share * m.gmSectionShare[s];
        if (b > 0) res.push({ product: p, section: s, batches: b, source: 'average' });
      });
    });
    return res;
  }
  // recipe mix for a day: the plan's line list can hold several runs of one product with different recipes (e.g. 5 batches no caramel, then 4 standard)
  /* the recipe in use (Recipes in use, one place for the whole site): from its start date on, every batch of the product uses it */
  function inUseOf(m, day, product) { var u = m.recInUse && m.recInUse[product]; return u && u.recipe != null && (!u.from || day >= u.from) ? u : null; }
  function mixOf(m, day, product, section) {
    var u = inUseOf(m, day, product), uMix = u ? [{ variant: u.recipe && u.recipe !== 'std' ? u.recipe : null, batches: 1e9 }] : null;
    var today = m.today || (function () { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); })();
    if (u && day >= today) return uMix; /* today and the future: the recipe in use, whatever the plan says */
    var has = function (A) { return A && A.some(function (x) { return x.product === product && Number(x.batches) > 0 && x.recipe; }); };
    var H = m.recHist && m.recHist.mix && m.recHist.mix[day] && m.recHist.mix[day][section], L = null;
    if (has(H)) L = H; /* past days: what was really used */
    else if (u) return uMix;
    else { L = m.plan && m.plan.lineDays && m.plan.lineDays[day] && m.plan.lineDays[day][section]; }
    if (!L) return null;
    var xs = L.filter(function (x) { return x.product === product && Number(x.batches) > 0; });
    if (!xs.length || !xs.some(function (x) { return x.recipe; })) return null;
    return xs.map(function (x) { return { variant: x.recipe || null, batches: Number(x.batches) }; });
  }
  function splitMix(m, day, product, section, b, source) {
    var mix = mixOf(m, day, product, section);
    if (!mix) return [{ product: product, section: section, batches: b, source: source, variant: (m.plan && m.plan.recipeOf && m.plan.recipeOf[day] && m.plan.recipeOf[day][product + '|' + section]) || (m.recHist && m.recHist.recipeOf && m.recHist.recipeOf[day] && m.recHist.recipeOf[day][product + '|' + section]) || (m.recDefault && m.recDefault[product]) || null }];
    var out = [], left = b;
    mix.forEach(function (x, i) { var n = i === mix.length - 1 ? left : Math.min(left, x.batches); if (n > 0) out.push({ product: product, section: section, batches: n, source: source, variant: x.variant }); left -= n; });
    return out;
  }
  function batchesOn(m, day, avg, sc) {
    var wk = weekStart(day);
    if (dow(day) === 5 && !(m.actualDays && m.actualDays[day])) return []; // Friday is always a day off at ATIC
    if (m.lastActual && day < m.lastActual && !(m.actualDays && m.actualDays[day])) return [];
    if (m.actualDays && m.actualDays[day]) {
      var ad = m.actualDays[day], out = [];
      Object.keys(ad).forEach(function (k) { var b = Number(ad[k]) || 0; if (b > 0) { var q = k.split('|'); out = out.concat(splitMix(m, day, q[0], q[1], b, 'actual')); } });
      // a section with no actual that day keeps the plan / average for that section
      var have = {}; out.forEach(function (x) { have[x.section] = 1; });
      var rest = batchesOn(Object.assign({}, m, { actualDays: null }), day, avg, sc).filter(function (x) { return !have[x.section] && !(m.actualSections && m.actualSections[day] && m.actualSections[day][x.section]); });
      return out.concat(rest);
    }
    var planned = (m.plan.from && day >= m.plan.from && day <= m.plan.to) || (m.plan.weeks || []).indexOf(wk) >= 0;
    var res = [];
    if (planned) {
      var d = m.plan.days[day] || {};
      Object.keys(d).forEach(function (k) {
        var b = Number(d[k]) || 0; if (!b) return;
        var parts = k.split('|'); res = res.concat(splitMix(m, day, parts[0], parts[1], b, 'plan'));
      });
    } else res = paceItems(m, dow(day), avg, sc);
    return res;
  }

  function adjOn(m, matId, day) { var a = m.dailyAdj && m.dailyAdj[day]; return a ? (Number(a[matId]) || 0) : 0; }
  function useOn(m, matId, items) {
    var total = 0, by = {};
    items.forEach(function (it) {
      var vr = it.variant && m.variants && m.variants[it.product] && m.variants[it.product][it.variant];
      var r = (vr ? vr[it.section] : (m.recipes[it.product] || {})[it.section]) || {};
      var q = Number(r[matId]) || 0;
      if (!q) return;
      var u = q * it.batches * ((m.useFactor && m.useFactor[matId]) || 1);
      total += u; by[it.product] = (by[it.product] || 0) + u;
    });
    return { total: total, by: by };
  }

  function forecast(base, saved, today, scenario) {
    var sc = Object.assign({ demandPct: 100, leadDays: null, extraGM: 0 }, scenario || {});
    var m = buildModel(base, saved);
    today = today || iso(Date.now());
    /* Only what has really arrived counts. An order whose expected date has passed without a receipt is NOT added
       to stock (no guessing that it came); it is kept aside as late and counts again only once it is received
       or given a new expected date. Orders still due in the future count from their date in the forecast. */
    m.lateOrders = m.orders.filter(function (o) { return !o.received && o.eta < today; });
    m.orders = m.orders.filter(function (o) { return o.received || o.eta >= today; });
    var avg = avgWeekly(m);
    var HORIZON = 26 * 7;
    var start = weekStart(today);
    /* a past day with no actual, before the last day that has one, is a day the line did not run (e.g. 28 Nov): it uses nothing */
    m.today = today; m.lastActual = Object.keys(m.actualDays || {}).filter(function (x) { return x <= today; }).sort().pop() || null;
    var dayCache = {};
    function items(day) { return dayCache[day] || (dayCache[day] = batchesOn(m, day, avg, sc)); }
    function runAll() { return m.materials.map(function (mat) {
      var st = m.stock[mat.id] || { qty: 0, asOf: today, source: 'none' };
      var lead = { min: sc.leadDays || mat.leadMinDays, max: sc.leadDays || mat.leadMaxDays };
      // roll stock forward from count date to the start of this week
      var qty = Number(st.qty) || 0, gap = 0;
      var d = addDays(st.asOf, 1);
      var rollFrom = d;
      var actualSince = 0, rollDays = [];
      while (d < start) {
        if (m.actualDays[d]) actualSince++;
        var u0 = useOn(m, mat.id, items(d)).total + adjOn(m, mat.id, d), r0 = 0; qty -= u0; gap += u0;
        m.orders.forEach(function (o) { if (o.material === mat.id && o.eta === d) { qty += Number(o.qty) || 0; r0 += Number(o.qty) || 0; } });
        rollDays.push({ date: d, use: u0, received: r0 });
        d = addDays(d, 1);
      }
      var opening = qty;
      // weekly average use for this material at normal pace
      var weekly = 0, byProd = {};
      for (var k = 0; k < 7; k++) {
        var dd = addDays(addDays(start, 7 * 6), k); // a week outside any plan, for the normal pace
        var avgItems = paceItems(m, k, avg, sc);
        var uu = useOn(m, mat.id, avgItems); weekly += uu.total;
        Object.keys(uu.by).forEach(function (p) { byProd[p] = (byProd[p] || 0) + uu.by[p]; });
      }
      if (!(weekly > 0) && SUBW[mat.id]) weekly = SUBW[mat.id]; /* a substitute takes over the normal pace of what it replaces */
      var pd = useOn(m, mat.id, paceItems(m, 1, avg, sc)), ps = useOn(m, mat.id, paceItems(m, 6, avg, sc));
      var safety = weekly * mat.safetyWeeks;
      var daily = [], weeks = [], cur = opening, runOut = null, belowSafety = null, firstWeekPlan = null;
      for (var w = 0; w < HORIZON / 7; w++) {
        var ws = addDays(start, w * 7), open = cur, use = 0, rec = 0, wby = {}, fromPlan = (m.plan.weeks || []).indexOf(ws) >= 0, planUse = 0;
        for (var j = 0; j < 7; j++) {
          var day = addDays(ws, j);
          if (day <= st.asOf) { daily.push({ date: day, use: 0, received: 0, closing: cur, planned: false, beforeCount: true }); continue; } // already inside the count
          var r = useOn(m, mat.id, items(day)); r = { total: r.total + adjOn(m, mat.id, day), by: r.by };
          m.orders.forEach(function (o) { if (o.material === mat.id && o.eta === day) { cur += Number(o.qty) || 0; rec += Number(o.qty) || 0; } });
          cur -= r.total; use += r.total; Object.keys(r.by || {}).forEach(function (p) { wby[p] = (wby[p] || 0) + r.by[p]; });
          var recD = 0; m.orders.forEach(function (o) { if (o.material === mat.id && o.eta === day) recD += Number(o.qty) || 0; });
          daily.push({ date: day, use: r.total, by: r.by, received: recD, closing: cur, planned: (m.plan.from && day >= m.plan.from && day <= m.plan.to) || fromPlan });
          if (fromPlan) planUse += r.total;
          if (day >= today && runOut === null && cur <= 0 && weekly > 0) runOut = day;
          if (day >= today && belowSafety === null && cur < safety && weekly > 0) belowSafety = day;
        }
        if (fromPlan && firstWeekPlan === null) firstWeekPlan = { week: ws, use: planUse };
        weeks.push({ start: ws, opening: open, use: use, by: wby, received: rec, closing: cur, fromPlan: fromPlan });
      }
      var active = weekly > 0 || weeks.some(function (x) { return x.use > 0; });
      var orderBy = belowSafety ? addDays(belowSafety, -lead.max) : null;
      if (orderBy && orderBy < today) orderBy = orderBy; // keep overdue date for "days late"
      var daysToOrder = orderBy ? diffDays(today, orderBy) : null;
      var status = !active ? 'idle' : (daysToOrder === null ? 'ok' : daysToOrder <= 0 ? 'order' : daysToOrder <= 21 ? 'soon' : 'ok');
      /* stock now = the count rolled to today: what was used and received since the start of this week counts too */
      var stockNow = opening; daily.forEach(function (x) { if (x.date < today && !x.beforeCount) stockNow = x.closing; });
      var weeksCover = runOut ? Math.max(0, diffDays(today, runOut)) / 7 : weekly > 0 ? Math.max(0, stockNow) / weekly : null; /* cover follows the plan when it says when the stock runs out */
      var arrival = addDays(today, lead.max);
      var projAtArrival = (function () {
        var wi = Math.floor(diffDays(start, arrival) / 7); var x = weeks[Math.min(wi, weeks.length - 1)]; return x ? x.closing : 0;
      })();
      var suggested = weekly > 0 ? Math.max(0, safety + weekly * mat.orderCoverWeeks - Math.max(0, projAtArrival)) : 0;
      suggested = Math.ceil(suggested / 10) * 10;
      var openOrders = m.orders.filter(function (o) { return o.material === mat.id && !o.received; });
      var lateOrders = m.lateOrders.filter(function (o) { return o.material === mat.id; });
      var top = Object.keys(byProd).sort(function (a, b) { return byProd[b] - byProd[a]; });
      var res = {
        id: mat.id, name: mat.name, unit: mat.unit, note: mat.note, active: active, status: status,
        stockCounted: Number(st.qty) || 0, countedOn: st.asOf, actualSince: actualSince, countSource: st.source, usedSinceCount: gap, rollFrom: rollFrom,
        stockNow: stockNow, weekly: weekly, byProduct: byProd, perDay: pd.total, perDayBy: pd.by, perSat: ps.total, safety: safety, weeksCover: weeksCover,
        runOut: runOut, belowSafety: belowSafety, orderBy: orderBy, daysToOrder: daysToOrder,
        lead: lead, arrivalIfOrderedToday: { earliest: addDays(today, lead.min), latest: arrival },
        suggestedQty: suggested, openOrders: openOrders, lateOrders: lateOrders, weeks: weeks, daily: daily, rollDays: rollDays, firstWeekPlan: firstWeekPlan, topProducts: top
      };
      res.why = explain(res, m, today);
      return res;
    }); }
    /* Substitutes: when a material has run out, the line makes the batch with its substitute instead
       (Irani molasses out → UAE molasses, bucket for bucket). So stock never goes below 0: the part a recipe
       still asks for after the material is gone is taken from the substitute on the same day. */
    /* Citric acid anhydrous out → citric acid monohydrate, about 9.4% more by weight (molar masses 210.14 / 192.12),
       so 1 bag of anhydrous in a recipe becomes 1.094 bags of monohydrate. */
    var SUBS = Object.assign({ irani: { to: 'uae', f: 1 }, citric: { to: 'citricmono', f: 210.14 / 192.12 } }, m.substitutes || {});
    m.dailyAdj = clone(m.dailyAdj || {});
    var SUBW = {};
    var results = runAll(), moved = false;
    Object.keys(SUBS).forEach(function (a) {
      var sb = typeof SUBS[a] === 'string' ? { to: SUBS[a], f: 1 } : SUBS[a], b = sb.to, f = Number(sb.f) || 1;
      var ra = results.filter(function (x) { return x.id === a; })[0];
      if (!ra || !results.some(function (x) { return x.id === b; })) return;
      var s = Number(ra.stockCounted) || 0, total = 0;
      ra.rollDays.concat(ra.daily.filter(function (x) { return !x.beforeCount; })).forEach(function (x) {
        s += Number(x.received) || 0;
        var use = Number(x.use) || 0, take = Math.min(use, Math.max(s, 0)), short = use - take; s -= take;
        if (short > 1e-9) {
          var adj = m.dailyAdj[x.date] = Object.assign({}, m.dailyAdj[x.date] || {});
          adj[a] = (Number(adj[a]) || 0) - short; adj[b] = (Number(adj[b]) || 0) + short * f; total += short; moved = true;
        }
      });
      if (total) { (m.substituted = m.substituted || {})[a] = { to: b, qty: total, asQty: total * f, factor: f }; SUBW[b] = (SUBW[b] || 0) + (Number(ra.weekly) || 0) * f; }
    });
    if (moved) results = runAll();
    /* a material that is finished and fully replaced by its substitute is not "order now": show it as replaced */
    Object.keys(SUBS).forEach(function (a) {
      var sb = typeof SUBS[a] === 'string' ? { to: SUBS[a], f: 1 } : SUBS[a], ra = results.filter(function (x) { return x.id === a; })[0], rb = results.filter(function (x) { return x.id === sb.to; })[0];
      if (!ra || !rb || (Number(ra.stockNow) || 0) > 0.5) return;
      var coming = (m.orders || []).some(function (o) { return o.material === a && o.status !== 'closed' && o.status !== 'received'; });
      if (coming) return;
      ra.replacedBy = sb.to; ra.replacedByName = rb.name; ra.status = 'idle'; ra.runOut = null; ra.daysToOrder = null; ra.orderBy = null; ra.suggestedQty = 0;
      ra.why = ['Finished: ' + rb.name + ' is used instead in the recipes (' + fmt(sb.f || 1) + ' for each 1), so nothing needs ordering for ' + ra.name + '.'];
    });
    /* "no order, note only" (set per material in materials.items: noOrder + noOrderNote): keep the run-out date, never flag an order */
    (m.materials || []).forEach(function (mt) {
      if (!mt || !mt.noOrder) return;
      var ra = results.filter(function (x) { return x.id === mt.id; })[0]; if (!ra || ra.replacedBy) return;
      var sb = SUBS[mt.id], to = sb ? (typeof sb === 'string' ? sb : sb.to) : null, rb = to ? results.filter(function (x) { return x.id === to; })[0] : null;
      ra.noOrder = true; ra.noOrderNote = mt.noOrderNote || ''; ra.noOrderTo = rb ? rb.name : '';
      ra.status = 'idle'; ra.daysToOrder = null; ra.orderBy = null; ra.suggestedQty = 0;
      ra.why = [(mt.noOrderNote || 'No order needed (set by you).') + (ra.runOut ? ' Runs out about ' + ra.runOut + '.' : '')];
    });
    var dayBatches = {};
    for (var q = 0; q < HORIZON; q++) { var dq = addDays(start, q), bt = {}; items(dq).forEach(function (it) { bt[it.product] = (bt[it.product] || 0) + it.batches; }); dayBatches[dq] = bt; }
    var paceBt = function (d) { var o = {}; paceItems(m, d, avg, sc).forEach(function (it) { o[it.product] = (o[it.product] || 0) + it.batches; }); return o; };
    var rank = { order: 0, soon: 1, ok: 2, idle: 3 };
    results.sort(function (a, b) { return (rank[a.status] - rank[b.status]) || ((a.daysToOrder == null ? 1e9 : a.daysToOrder) - (b.daysToOrder == null ? 1e9 : b.daysToOrder)); });
    return { today: today, weekStart: start, avg: avg, model: m, scenario: sc, results: results, pace: useRecent(m) ? 'recent' : 'history', recentPace: m.recentPace, dayBatches: dayBatches, paceBatchesDay: paceBt(1), paceBatchesSat: paceBt(6) };
  }

  var PNAME = { GM: 'Grenadine Molasses', BW: 'Blossom Water', RW: 'Rose Water', LS: 'Lemon Substitute', WV: 'White Vinegar' };
  function fmt(x, unit) {
    var n = (Math.round(x * 1000) / 1000).toLocaleString('en-US', { maximumFractionDigits: 3 }); /* no rounding */
    return unit ? n + ' ' + unit + (Math.abs(x) === 1 || /kg|gal/.test(unit) ? '' : 's') : n;
  }
  function nice(s) { var d = new Date(parse(s)); return d.getUTCDate() + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getUTCMonth()]; }

  function explain(r, m, today) {
    if (!r.active) return ['None of the current recipes use this material, so nothing is being consumed.'];
    var out = [];
    var counted = r.countedOn === today ? 'today' : 'on ' + nice(r.countedOn);
    if (r.usedSinceCount > 0.5) out.push('Counted ' + fmt(r.stockCounted, r.unit) + ' ' + counted + '. About ' + fmt(r.usedSinceCount, r.unit) + ' has been used since' + (r.actualSince ? ' (' + r.actualSince + ' day' + (r.actualSince === 1 ? '' : 's') + ' from the batches really prepared in the Line Planner)' : '') + ', so today it is roughly ' + fmt(Math.max(0, r.stockNow), r.unit) + '.');
    else out.push('Stock is ' + fmt(r.stockCounted, r.unit) + ', counted ' + counted + '.');
    var age = diffDays(r.countedOn, today);
    if (age > 14) out.push('This count is ' + age + ' days old. Update it on the Stock page for a sharper forecast.');
    if (r.stockNow < 0) out.push('The estimate is below zero, which usually means stock arrived that is not recorded yet, or the material is no longer used. Please recount.');
    var parts = r.topProducts.slice(0, 2).map(function (p) { return PNAME[p] + ' ' + Math.round(100 * r.byProduct[p] / r.weekly) + '%'; });
    out.push('Normal use is about ' + fmt(r.perDay || 0, r.unit) + ' a working day, ' + fmt(r.weekly, r.unit) + ' a week (' + parts.join(', ') + '), based on the last ' + (m.settings.basisWeeks === 'all' ? 'Jan–Sep' : m.settings.basisWeeks + ' full weeks') + ' of production.');
    if (r.firstWeekPlan) out.push('The factory plan for the week of ' + nice(r.firstWeekPlan.week) + ' needs ' + fmt(r.firstWeekPlan.use, r.unit) + '.');
    if (r.runOut) out.push('At this pace it runs out around ' + nice(r.runOut) + (r.weeksCover != null ? ' (about ' + round(r.weeksCover, 1) + ' weeks of cover).' : '.'));
    else out.push('Stock lasts beyond the 26-week horizon.');
    out.push('Lead time is ' + Math.round(r.lead.min / 30 * 10) / 10 + '–' + Math.round(r.lead.max / 30 * 10) / 10 + ' months: an order placed today arrives between ' + nice(r.arrivalIfOrderedToday.earliest) + ' and ' + nice(r.arrivalIfOrderedToday.latest) + '.');
    if (r.openOrders.length) out.push('Open orders counted: ' + r.openOrders.map(function (o) { return fmt(o.qty, r.unit) + ' due ' + nice(o.eta); }).join(', ') + '.');
    if (r.status === 'order') {
      if (r.runOut && r.runOut < r.arrivalIfOrderedToday.earliest) out.push('Even if ordered today, the earliest delivery (' + nice(r.arrivalIfOrderedToday.earliest) + ') comes ' + diffDays(r.runOut, r.arrivalIfOrderedToday.earliest) + ' days after stock runs out. Order about ' + fmt(r.suggestedQty, r.unit) + ' now and arrange an urgent or local supply to cover the gap.');
      else out.push('Order about ' + fmt(r.suggestedQty, r.unit) + ' now. Waiting longer means the delivery lands after stock drops below the ' + m.materials.filter(function (x) { return x.id === r.id; })[0].safetyWeeks + '-week safety level.');
    }
    else if (r.status === 'soon') out.push('Place the order by ' + nice(r.orderBy) + ' (in ' + r.daysToOrder + ' days). Suggested quantity about ' + fmt(r.suggestedQty, r.unit) + '.');
    else if (r.orderBy) out.push('No action yet. Next order due by ' + nice(r.orderBy) + '.');
    return out;
  }

  function emailHTML(fc, appUrl) {
    var rows = fc.results.filter(function (r) { return r.active; });
    var col = { order: '#B42318', soon: '#B54708', ok: '#067647' };
    var lab = { order: 'Order now', soon: 'Order soon', ok: 'OK' };
    var red = rows.filter(function (r) { return r.status === 'order'; }).length, amb = rows.filter(function (r) { return r.status === 'soon'; }).length;
    var h = '<div style="font-family:Segoe UI,Arial,sans-serif;max-width:680px;color:#1d2a26">';
    h += '<h2 style="margin:0 0 4px;color:#18374B">ATIC Oman · Raw material outlook</h2>';
    h += '<p style="margin:0 0 16px;color:#5b6b66">Week starting ' + nice(fc.weekStart) + ' · ' + red + ' to order now · ' + amb + ' to order soon</p>';
    h += '<table style="border-collapse:collapse;width:100%;font-size:14px"><tr style="text-align:left;color:#5b6b66"><th style="padding:6px">Material</th><th>Status</th><th>Stock</th><th>Weeks cover</th><th>Order by</th></tr>';
    rows.forEach(function (r) {
      h += '<tr style="border-top:1px solid #e3e8e6"><td style="padding:6px">' + r.name + '</td><td style="color:' + col[r.status] + ';font-weight:600">' + lab[r.status] + '</td><td>' + fmt(Math.max(0, r.stockNow), r.unit) + '</td><td>' + (r.weeksCover == null ? '–' : round(r.weeksCover, 1)) + '</td><td>' + (r.orderBy ? nice(r.orderBy) : '–') + '</td></tr>';
    });
    h += '</table>';
    rows.filter(function (r) { return r.status !== 'ok'; }).forEach(function (r) {
      h += '<h3 style="margin:20px 0 6px;color:' + col[r.status] + '">' + r.name + '</h3><ul style="margin:0;padding-left:18px">' + r.why.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>';
    });
    if (appUrl) h += '<p style="margin-top:20px"><a href="' + appUrl + '">Open the forecast app</a></p>';
    h += '<p style="color:#8a9893;font-size:12px">History used: Jan–Sep 2026. Stock counts and recipes as saved in the app.</p></div>';
    return h;
  }

  /* What the recipes say was used on a day with Line Planner actuals: batches really prepared × the recipe each
     run used (variants included), with no learned factor. Used to learn real use ÷ recipe from the counts. */
  function recipeUse(m, day) {
    var out = {}, mm = Object.assign({}, m, { useFactor: {} });
    if (!(m.actualDays && m.actualDays[day])) return null;
    var its = batchesOn(mm, day, null, { demandPct: 100, extraGM: 0 }).filter(function (x) { return x.source === 'actual'; });
    m.materials.forEach(function (mat) { var u = useOn(mm, mat.id, its).total; if (u) out[mat.id] = u; });
    return out;
  }
  /* the same as recipeUse, split by product: { batches: {product: n}, use: {product: {material: qty}} } */
  function recipeUseBy(m, day) {
    var mm = Object.assign({}, m, { useFactor: {} });
    if (!(m.actualDays && m.actualDays[day])) return null;
    var its = batchesOn(mm, day, null, { demandPct: 100, extraGM: 0 }).filter(function (x) { return x.source === 'actual'; });
    var b = {}, use = {};
    its.forEach(function (it) { b[it.product] = (b[it.product] || 0) + it.batches; });
    m.materials.forEach(function (mat) { var by = useOn(mm, mat.id, its).by; Object.keys(by).forEach(function (p) { if (!by[p]) return; (use[p] = use[p] || {})[mat.id] = by[p]; }); });
    return { batches: b, use: use };
  }
  /* raw materials per section that day: { 'SEC-1': { batches: {product: n}, use: {material: qty} } } */
  function recipeUseSec(m, day) {
    var mm = Object.assign({}, m, { useFactor: {} }), out = {};
    if (!(m.actualDays && m.actualDays[day])) return null;
    var its = batchesOn(mm, day, null, { demandPct: 100, extraGM: 0 }).filter(function (x) { return x.source === 'actual'; });
    its.forEach(function (it) { var o = out[it.section] = out[it.section] || { batches: {}, use: {} }; o.batches[it.product] = (o.batches[it.product] || 0) + it.batches; });
    Object.keys(out).forEach(function (sec) { var sub = its.filter(function (x) { return x.section === sec; }); m.materials.forEach(function (mat) { var u = useOn(mm, mat.id, sub).total; if (u) out[sec].use[mat.id] = u; }); });
    return out;
  }
  /* the recipe of one product on one section for a variant (null = the main recipe) */
  function recipeFor(m, product, section, variant) { var vr = variant && m.variants && m.variants[product] && m.variants[product][variant]; return (vr ? vr[section] : (m.recipes[product] || {})[section]) || {}; }
  /* batches of a product on a day and section, split by the recipe really used (plan mix, then past-days record, then the product's usual recipe) */
  function batchesByRecipe(m, day, product, section, b) { return splitMix(m, day, product, section, b, 'actual').map(function (x) { return { variant: x.variant, batches: x.batches, recipe: recipeFor(m, product, section, x.variant) }; }); }
  var api = { batchesByRecipe: batchesByRecipe, recipeFor: recipeFor, forecast: forecast, recipeUse: recipeUse, recipeUseBy: recipeUseBy, recipeUseSec: recipeUseSec, buildModel: buildModel, productRecipes: productRecipes, avgWeekly: avgWeekly, orderEvents: orderEvents, emailHTML: emailHTML, util: { iso: iso, addDays: addDays, weekStart: weekStart, nice: nice, fmt: fmt, diffDays: diffDays } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ATICEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
