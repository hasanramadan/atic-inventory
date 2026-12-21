/* ATIC assistant: a free guided chat on every page. Menus and typed questions are answered here, in the browser,
   from the website's own numbers (forecast, plan, Line Planner, lab). Nothing is sent to a paid service. */
if (!window.ATIC_ENGINE_EXTRAS && !document.querySelector('script[src*="engine-inputs"]')) { var _ei = document.createElement('script'); _ei.src = 'js/engine-inputs.js?v=1'; document.head.appendChild(_ei); }
(function () {
  var A = window.ATIC; if (!A) return;
  var H = [], busy = false, ctxCache = null, ctxAt = 0, DATA = null;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function n(x) { if (x == null || isNaN(x)) return '–'; var a = Math.abs(x), dp = a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 3; return Number(x).toLocaleString('en-US', { maximumFractionDigits: dp }); }
  function iso(d) { return new Date(d).toISOString().slice(0, 10); }
  function loadScript(src) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }

  /* ---------- the numbers sent with each question ---------- */
  async function context() {
    if (ctxCache && Date.now() - ctxAt < 60000) return ctxCache;
    if (!window.ATICEngine) await loadScript('js/materials-engine.js');
    var E = window.ATICEngine, today = iso(Date.now()), fc, docs, acts = [];
    var r0 = await Promise.all([A.docs.loadAll(), A.planner.list('actuals').catch(function () { return []; }), A.planner.list('plans').catch(function () { return []; })]);
    docs = r0[0].data; acts = r0[1].map(function (x) { return x.data; }).filter(Boolean); var plans = r0[2].map(function (x) { return x.data; }).filter(Boolean);
    if (typeof window.run === 'function' && window.run.cache) fc = window.run(); /* on Raw Materials: exactly what the page shows */
    else {
      var days = {}, secs = {};
      acts.forEach(function (a) { if (!a.date || !a.sec) return; var sc = a.sec === 'S1' ? 'SEC-1' : 'SEC-2'; (secs[a.date] = secs[a.date] || {})[sc] = 1; ((a.runs && a.runs.length) ? a.runs : [{ product: a.product, batches: a.batches }]).forEach(function (q) { var b = Number(q.batches) || 0; if (b > 0 && q.product) { var k = q.product + '|' + sc; (days[a.date] = days[a.date] || {})[k] = (days[a.date][k] || 0) + b; } }); });
      var ex = window.ATIC_ENGINE_EXTRAS ? ATIC_ENGINE_EXTRAS(docs, days, secs, today) : { actualDays: days, actualSections: secs }; /* the same run-out dates as Raw materials (12 Dec 2026) */
      fc = E.forecast(docs.baseline, { materials: docs.materials, recipes: docs.recipes, stock: docs.stock, plan: docs.plan, orders: (docs.orders && docs.orders.items) || [], settings: docs.settings, actualDays: ex.actualDays, actualSections: ex.actualSections, dailyAdj: ex.dailyAdj, recentPace: ex.recentPace, useFactor: ex.useFactor }, today);
    }
    var m = fc.model, L = [];
    L.push('Today: ' + today + ' · lot ' + (A.lot ? A.lot(today) : ''));
    L.push('\nMATERIALS (unit · counted (date) · est. now · use per working day · runs out without deliveries / with deliveries · order by · status · open deliveries):');
    fc.results.filter(function (r) { return r.active || r.stockNow; }).forEach(function (r) {
      var cum = 0, act = null; (r.daily || []).forEach(function (x) { if (x.date < today) return; cum += Number(x.received) || 0; if (act === null && r.weekly > 0 && x.closing - cum <= 0) act = x.date; });
      var y = r.stockNow; (r.daily || []).forEach(function (x) { if (x.date < today && r.weeks && x.date >= r.weeks[0].start) y = x.closing; });
      var mat = m.materials.filter(function (q) { return q.id === r.id; })[0] || {};
      if (r.replacedBy) { L.push('- ' + r.name + ': FINISHED and NOT USED any more: ' + (r.replacedByName || 'another material') + ' is used instead (nothing to order).'); return; }
      L.push('- ' + r.name + ' [' + r.unit + (mat.recipeFactor > 1 ? ', 1 ' + r.unit + ' = ' + mat.recipeFactor + ' ' + mat.recipeUnit : '') + '] counted ' + n(r.stockCounted) + ' ' + UW(r.unit) + ' (' + (m.stock[r.id] || {}).asOf + ') · now ≈ ' + n(y) + ' ' + UW(r.unit) + ' · ' + n(r.perDay > 0 ? r.perDay : ((r.daily || []).filter(function (x) { return x.date >= today && x.use > 0; }).slice(0, 10).reduce(function (t, x, i, A2) { return t + x.use / A2.length; }, 0))) + ' ' + UW(r.unit) + '/day · runs out ' + (act || 'not in 26 wk') + ' / ' + (r.runOut || 'not in 26 wk') + ' · order by ' + (!r.orderBy ? '–' : r.orderBy < today ? 'LATE (should have been ordered by ' + r.orderBy + '), order now' : r.orderBy) + ' · ' + r.status +
        (r.openOrders && r.openOrders.length ? ' · coming: ' + r.openOrders.map(function (o) { return '+' + n(o.qty) + ' on ' + o.eta; }).join(', ') : ''));
    });
    var pl = docs.plan || {};
    if (pl.runs && pl.runs.length) {
      L.push('\nFACTORY PLAN ' + (pl.from || '') + ' → ' + (pl.to || '') + ' (product size · dates · line · batches/day or cartons):');
      pl.runs.forEach(function (r) { L.push('- ' + r.product + ' ' + (r.size || '') + ' · ' + r.from + ' → ' + r.to + ' · ' + (r.lines === 'both' ? 'both lines' : r.lines === 'SEC-1' ? 'Line 1' : 'Line 2') + ' · ' + (r.batches > 0 ? r.batches + ' bt/day' : 'estimate') + (r.cartons ? ' · ' + r.cartons + ' ctn' : '') + (r.dayCartons ? ' · ctn per day ' + JSON.stringify(r.dayCartons) : '')); });
      if (pl.lineDays) { var dk = Object.keys(pl.lineDays).sort().filter(function (d) { return d >= today; }).slice(0, 21); L.push('Batches per day (next 3 weeks): ' + dk.map(function (d) { return d.slice(5) + ' ' + ['SEC-1', 'SEC-2'].map(function (s) { return ((pl.lineDays[d] || {})[s] || []).map(function (x) { return (s === 'SEC-1' ? 'L1 ' : 'L2 ') + x.product + ' ' + (x.size || '') + '×' + x.batches; }).join('+'); }).filter(Boolean).join(', '); }).join(' | ')); }
    } else L.push('\nFACTORY PLAN: none saved.');
    L.push('\nRECIPES per batch (material: Section 1 / Section 2, in the material\'s unit; a FINISHED material above is replaced by its substitute):');
    Object.keys(m.recipes || {}).forEach(function (p) { var r = m.recipes[p] || {}, ks = {}; ['SEC-1', 'SEC-2'].forEach(function (s) { Object.keys(r[s] || {}).forEach(function (k) { if (Number(r[s][k]) > 0) ks[k] = 1; }); }); var t = Object.keys(ks).map(function (k) { var mm = m.materials.filter(function (q) { return q.id === k; })[0]; return (mm ? mm.name : k) + ' ' + n((r['SEC-1'] || {})[k]) + '/' + n((r['SEC-2'] || {})[k]); }); if (t.length) L.push('- ' + p + ': ' + t.join(', ')); });
    var recent = acts.filter(function (a) { return a.date && a.date >= iso(Date.now() - 21 * 864e5); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    if (recent.length) { L.push('\nLINE PLANNER ACTUALS (last 3 weeks: date · line · runs product size batches boxes):'); recent.forEach(function (a) { L.push('- ' + a.date + ' ' + a.sec + ': ' + ((a.runs && a.runs.length) ? a.runs : [a]).map(function (q) { return q.product + ' ' + (q.size || '') + ' ×' + (q.batches == null ? '?' : q.batches) + (q.boxes ? ' (' + q.boxes + ' boxes)' : ''); }).join(' + ') + (a.lot ? ' · lot ' + a.lot : '')); }); }
    var ord = ((docs.orders && docs.orders.items) || []).filter(function (o) { return o.status === 'open' || o.status === 'partial'; });
    if (ord.length) { L.push('\nOPEN PURCHASE ORDERS:'); ord.forEach(function (o) { L.push('- ' + o.material + ' ' + n(o.qty) + ' ' + (o.unit || '') + ' due ' + o.eta + ' · ' + (o.ref || '') + ((o.receipts || []).length ? ' · received ' + n(o.receipts.reduce(function (s, x) { return s + (+x.qty || 0); }, 0)) : '')); }); }
    ctxCache = L.join('\n'); ctxAt = Date.now(); DATA = { fc: fc, docs: docs, acts: acts, plans: plans, today: today }; return ctxCache;
  }

  /* ---------- the free assistant: answers from the website's own numbers, no outside service ---------- */
  var PNAME = { GM: 'Grenadine Molasses', LS: 'Lemon Substitute', WV: 'White Vinegar', RW: 'Rose Water', BW: 'Blossom Water' };
  var ALIAS = { irani: ['irani', 'iran', 'ايراني'], uae: ['uae', 'emirati', 'اماراتي', 'إماراتي'], iraqi: ['iraqi', 'iraq', 'عراقي'], citric: ['citric', 'ستريك', 'سيتريك', 'حامض الليمون'], sugar: ['sugar', 'سكر'], salt: ['salt', 'ملح'],
    pomegranate: ['pomegranate', 'رمان'], caramel: ['caramel', 'كراميل'], orange: ['orange', 'blossom flav', 'زهر'], rose: ['rose flav', 'rose aroma', 'rose', 'ورد'], lemonoil: ['lemon oil', 'lemon flav', 'lemon essential', 'زيت الليمون'], turbid: ['turbid', 'cloud'],
    acetic: ['acetic', 'glacial', 'خل ثلجي', 'اسيتيك'], sorbate: ['sorbate', 'potassium', 'سوربات'], 'inv-color': ['color', 'colour', 'لون'] };
  function nice(d) { return d ? new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '–'; }
  function addD(d, k) { var t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); }
  function findMats(q) { var out = []; DATA.fc.results.forEach(function (r) { var al = (ALIAS[r.id] || []).concat([r.name.toLowerCase()]); if (al.some(function (a) { return q.indexOf(a) >= 0; })) out.push(r); }); return out; }
  function nowOf(r) { var y = r.stockNow; (r.daily || []).forEach(function (x) { if (x.date < DATA.today && r.weeks && x.date >= r.weeks[0].start) y = x.closing; }); return y; }
  function runOuts(r) { var cum = 0, act = null; (r.daily || []).forEach(function (x) { if (x.date < DATA.today) return; cum += Number(x.received) || 0; if (act === null && r.weekly > 0 && x.closing - cum <= 0) act = x.date; }); return { act: act, exp: r.runOut }; }
  function dayOf(q) {
    var t = DATA.today, w = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    if (/tomorrow|بكرا|بكرة|غدا|غداً/.test(q)) return addD(t, 1);
    if (/yesterday|امس|أمس/.test(q)) { var yd = addD(t, -1); return new Date(yd + 'T00:00:00Z').getUTCDay() === 5 ? addD(yd, -1) : yd; }
    var m = q.match(/(\d{1,2})\s*[\/.-]\s*(\d{1,2})/); if (m) return t.slice(0, 4) + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    var m2 = q.match(/(\d{1,2})\s*(nov|dec|jan|feb|mar|apr|may|jun|jul|aug|sep|oct)/); if (m2) { var mo = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m2[2]) + 1; return t.slice(0, 4) + '-' + ('0' + mo).slice(-2) + '-' + ('0' + m2[1]).slice(-2); }
    for (var i = 0; i < 7; i++) if (q.indexOf(w[i]) >= 0) { var d = t; for (var k = 0; k < 7; k++) { if (new Date(d + 'T00:00:00Z').getUTCDay() === i && (k > 0 || q.indexOf('today') >= 0)) return d; d = addD(d, 1); } }
    return t;
  }
  function lineOf(q) { return /line\s*1|section\s*1|sec\s*1|s1\b|خط\s*1|الخط الاول|قسم\s*1/.test(q) ? 'SEC-1' : /line\s*2|section\s*2|sec\s*2|s2\b|خط\s*2|الخط الثاني|قسم\s*2/.test(q) ? 'SEC-2' : null; }
  function planDay(d) { var pl = DATA.docs.plan || {}, ld = (pl.lineDays || {})[d] || {}; return ld; }
  function localAnswer(q0) {
    if (!DATA) return null;
    var q = q0.toLowerCase(), fc = DATA.fc, m = fc.model, mats = findMats(q), ar = /[؀-ۿ]/.test(q0), out = [];
    var has = function (re) { return re.test(q); };
    if (has(/\blot\b|لوت|رقم التشغيل/)) { var d0 = dayOf(q); return 'Lot for ' + nice(d0) + ': ' + (A.lot ? A.lot(d0) : '–'); }
    if (has(/produc|made|carton|ctn|boxes|box\b|stop|stoppage|downtime|filled|yesterday.*(line|section)|what happened|انتجنا|أنتجنا|كراتين|كرتون|توقف|توقفات|عملنا/) && !has(/plan|will|next|tomorrow|going to|خطة|بكرا|غدا|رح ن/)) {
      var week = has(/week|اسبوع|أسبوع/), L3 = lineOf(q), byDay = {};
      DATA.acts.forEach(function (a) { if (a && a.date) (byDay[a.date] = byDay[a.date] || []).push(a); });
      var dates = Object.keys(byDay).sort(), dd;
      if (week) { var ws = has(/last week|الاسبوع الماضي|الأسبوع الماضي/) ? addD(DATA.today, -7 - new Date(DATA.today + 'T00:00:00Z').getUTCDay()) : addD(DATA.today, -new Date(DATA.today + 'T00:00:00Z').getUTCDay()); var we = addD(ws, 6), tot = {}, nd = 0, st = 0;
        dates.filter(function (d) { return d >= ws && d <= we; }).forEach(function (d) { nd++; byDay[d].forEach(function (a) { if (L3 && (a.sec === 'S1' ? 'SEC-1' : 'SEC-2') !== L3) return; st += Number(a.stopMin) || 0; ((a.runs && a.runs.length) ? a.runs : [a]).forEach(function (r) { var k = r.product + ' ' + (r.size || ''); tot[k] = tot[k] || { b: 0, c: 0 }; tot[k].b += Number(r.batches) || 0; tot[k].c += Number(r.boxes) || 0; }); }); });
        if (!nd) return 'No actuals saved in the Line Planner for the week of ' + nice(ws) + '.';
        return 'Produced ' + nice(ws) + ' – ' + nice(we) + ' (' + nd + ' day' + (nd === 1 ? '' : 's') + ' entered' + (L3 ? ', ' + (L3 === 'SEC-1' ? 'Line 1' : 'Line 2') : '') + '):\n' + Object.keys(tot).map(function (k) { return '• ' + k + ': ' + n(tot[k].c) + ' cartons · ' + n(tot[k].b) + ' batches'; }).join('\n') + '\n• Stops: ' + n(st) + ' min in total';
      }
      if (has(/yesterday|امس|أمس|today|اليوم|\d{1,2}\s*[\/.-]\s*\d{1,2}|\d{1,2}\s*(nov|dec|jan|feb|mar|apr|may|jun|jul|aug|sep|oct)|sun|mon|tue|wed|thu|sat/)) dd = dayOf(q);
      else dd = dates.filter(function (d) { return d <= DATA.today; }).pop();
      var list = (byDay[dd] || []).filter(function (a) { return !L3 || (a.sec === 'S1' ? 'SEC-1' : 'SEC-2') === L3; }).sort(function (a, b) { return a.sec < b.sec ? -1 : 1; });
      if (!list.length) return 'No actual saved in the Line Planner for ' + nice(dd) + (L3 ? ' on ' + (L3 === 'SEC-1' ? 'Line 1' : 'Line 2') : '') + '. ' + (dates.length ? 'Last day entered: ' + nice(dates[dates.length - 1]) + '.' : '');
      var res = ['Produced on ' + nice(dd) + (list[0].lot ? ' · lot ' + list[0].lot : '') + ':'];
      list.forEach(function (a) {
        var pl = (DATA.plans || []).filter(function (x) { return x.date === dd && x.sec === a.sec; })[0], po = pl && pl.out;
        var runs = (a.runs && a.runs.length) ? a.runs : [a], c = a.changeover || {};
        res.push('\n' + (a.sec === 'S1' ? 'LINE 1' : 'LINE 2'));
        runs.forEach(function (r) { res.push('• ' + r.product + ' ' + (r.size || '') + ': ' + n(r.boxes) + ' cartons · ' + n(r.batches) + ' batches' + (r.opening != null || r.closing != null ? ' · tank ' + n(r.opening) + ' → ' + n(r.closing) + ' bt' : '') + (r.prepOnly ? ' (prepared only)' : '')); });
        if (runs.length > 1) res.push('• Total: ' + n(a.boxes) + ' cartons');
        if (po) res.push('• Forecast was ≈ ' + n(Math.round(po.boxesP50)) + ' cartons (range ' + n(Math.round(po.boxesP10)) + '–' + n(Math.round(po.boxesP90)) + ') → ' + (a.boxes >= po.boxesP50 ? '+' : '') + n(Math.round(a.boxes - po.boxesP50)) + ' vs forecast');
        res.push('• Time: worked ' + n(a.workMin) + ' min · filling ' + n(a.fillMin) + ' min · stops ' + n(a.stopMin) + ' min' + (a.workMin ? ' (' + Math.round(a.stopMin / a.workMin * 1000) / 10 + '%)' : '') + (po ? ' (forecast ' + n(Math.round(po.stopMin)) + ' min)' : ''));
        var parts = [a.startMin ? 'start-up ' + a.startMin + ' min' : '', a.cleanRoutineMin ? 'cleaning ' + a.cleanRoutineMin + ' min' : '', a.cleanDeepMin ? 'CIP ' + a.cleanDeepMin + ' min' : '', c.done || c.min ? 'changeover ' + (c.type || '') + ' ' + (c.min || 0) + ' min' : 'no changeover', a.prepMin ? 'batch prep ' + a.prepMin + ' min' : ''].filter(Boolean);
        res.push('• ' + parts.join(' · ') + (a.lastBox ? ' · last carton ' + a.lastBox : ''));
        if (a.reasons) res.push('• Stop reasons: ' + a.reasons);
        if (a.notes) res.push('• Notes: ' + a.notes);
      });
      return res.join('\n');
    }
    if (has(/recipe|وصفة|وصفه/)) {
      var ps = Object.keys(PNAME).filter(function (p) { return q.indexOf(p.toLowerCase()) >= 0 || q.indexOf(PNAME[p].toLowerCase()) >= 0 || (p === 'GM' && /grenadine|دبس/.test(q)) || (p === 'LS' && /lemon sub|بديل الليمون/.test(q)); });
      (ps.length ? ps : ['GM', 'LS']).forEach(function (p) { var r = m.recipes[p] || {}; var ks = {}; ['SEC-1', 'SEC-2'].forEach(function (s) { Object.keys(r[s] || {}).forEach(function (k) { if (r[s][k] > 0) ks[k] = 1; }); });
        out.push(PNAME[p] + ' (per batch, Section 1 / Section 2):\n' + Object.keys(ks).map(function (k) { var x = m.materials.filter(function (y) { return y.id === k; })[0] || { name: k, unit: '', recipeFactor: 1, recipeUnit: '' }; var f = x.recipeFactor || 1; return '• ' + x.name + ': ' + n(((r['SEC-1'] || {})[k] || 0) * f) + ' / ' + n(((r['SEC-2'] || {})[k] || 0) * f) + ' ' + (x.recipeUnit || x.unit); }).join('\n')); });
      return out.join('\n\n');
    }
    if (has(/prepare|preparation|raw material.*(for|on)|materials? (for|on)|نحضر|تحضير|مواد.*(بكرا|غدا|اليوم)/) && !mats.length) {
      var d1 = dayOf(q), ld = planDay(d1), L = lineOf(q), need = {}, runs = [];
      ['SEC-1', 'SEC-2'].filter(function (s) { return !L || s === L; }).forEach(function (s) { (ld[s] || []).forEach(function (x) { runs.push((s === 'SEC-1' ? 'Line 1: ' : 'Line 2: ') + x.product + ' ' + (x.size || '') + ' × ' + x.batches); var vn = x.recipe, vr = vn && m.variants && m.variants[x.product] && m.variants[x.product][vn], r = (vr ? vr[s] : (m.recipes[x.product] || {})[s]) || {}; Object.keys(r).forEach(function (k) { need[k] = (need[k] || 0) + (Number(r[k]) || 0) * x.batches; }); }); });
      if (!runs.length) return 'Nothing in the factory plan for ' + nice(d1) + (L ? ' on ' + (L === 'SEC-1' ? 'Line 1' : 'Line 2') : '') + '. Use the Preparation page to enter products and batches.';
      return 'Raw materials for ' + nice(d1) + ' (from the factory plan):\n' + runs.join('\n') + '\n\n' + Object.keys(need).filter(function (k) { return need[k] > 0; }).map(function (k) { var x = m.materials.filter(function (y) { return y.id === k; })[0] || { name: k, unit: '' }; var f = x.recipeFactor || 1; return '• ' + x.name + ': ' + n(need[k] * f) + ' ' + (x.recipeUnit || x.unit) + (f !== 1 ? ' (' + n(need[k]) + ' ' + x.unit + ')' : ''); }).join('\n') + '\n\nThe Preparation page shows it per section with bags + kg.';
    }
    if (has(/plan|produc|line\s*[12]|running|run on|what.*(make|made)|خطة|ننتج|انتاج|إنتاج|خط/) && !mats.length) {
      var L2 = lineOf(q), d2 = dayOf(q), week = /week|اسبوع|أسبوع/.test(q), days = [];
      for (var i = 0; i < (week ? 7 : 1); i++) days.push(addD(week && !/next/.test(q) ? d2 : (week ? addD(d2, 7 - new Date(d2 + 'T00:00:00Z').getUTCDay()) : d2), i));
      days.forEach(function (d) { var ld = planDay(d); var t = ['SEC-1', 'SEC-2'].filter(function (s) { return !L2 || s === L2; }).map(function (s) { return (s === 'SEC-1' ? 'L1 ' : 'L2 ') + ((ld[s] || []).map(function (x) { return x.product + ' ' + (x.size || '') + ' ×' + x.batches; }).join(' → ') || '—'); }).join(' · '); out.push(nice(d) + (new Date(d + 'T00:00:00Z').getUTCDay() === 5 ? ' (Friday off)' : '') + ': ' + t); });
      return 'Factory plan:\n' + out.join('\n');
    }
    if (has(/deliver|arriv|coming|incoming|order(ed|s)? (on|coming)|شحن|وصول|واصل|طلبية/) && !has(/should|need to|what to order|نطلب/)) {
      var oo = []; fc.results.forEach(function (r) { if (mats.length && mats.indexOf(r) < 0) return; (r.openOrders || []).forEach(function (o) { if (o.eta >= DATA.today) oo.push(r.name + ': +' + n(o.qty) + ' ' + r.unit + ' on ' + nice(o.eta)); }); });
      return oo.length ? 'Deliveries still to come:\n' + oo.join('\n') : 'No open deliveries' + (mats.length ? ' for ' + mats.map(function (r) { return r.name; }).join(', ') : '') + '.';
    }
    if (has(/what.*order|should.*order|need to order|order now|buy|نطلب|اطلب|نشتري/) && !mats.length) {
      var lst = fc.results.filter(function (r) { return r.status === 'order' || r.status === 'soon'; }).sort(function (a, b) { return (a.orderBy || '9') < (b.orderBy || '9') ? -1 : 1; });
      return lst.length ? 'To order:\n' + lst.map(function (r) { var ro = runOuts(r); return '• ' + r.name + ' — ' + (r.status === 'order' ? 'order NOW' : 'order by ' + nice(r.orderBy)) + ' · runs out ' + nice(ro.act) + (ro.exp && ro.exp !== ro.act ? ' (' + nice(ro.exp) + ' if deliveries arrive)' : '') + (r.suggestedQty ? ' · suggested ≈ ' + n(r.suggestedQty) + ' ' + r.unit : ''); }).join('\n') : 'Nothing needs ordering right now.';
    }
    if (mats.length) {
      mats.forEach(function (r) {
        var ro = runOuts(r), x = m.materials.filter(function (y) { return y.id === r.id; })[0] || {}, k = x.recipeFactor > 1 ? x.recipeFactor : null, lines = [];
        lines.push(r.name + ' (' + r.unit + (k ? ', 1 ' + r.unit + ' = ' + k + ' ' + x.recipeUnit : '') + ')');
        lines.push('• Now ≈ ' + n(nowOf(r)) + ' ' + r.unit + (k ? ' = ' + n(nowOf(r) * k) + ' ' + x.recipeUnit : '') + ' (counted ' + n(r.stockCounted) + ' on ' + nice((m.stock[r.id] || {}).asOf) + ')');
        lines.push('• Normal use ≈ ' + n(r.perDay) + ' ' + r.unit + ' per working day (' + n(r.weekly) + ' a week, average of recent production)');
        lines.push('• Runs out ' + (ro.act ? nice(ro.act) : 'not in 26 weeks') + (ro.exp && ro.exp !== ro.act ? ' (' + nice(ro.exp) + ' if the deliveries arrive)' : ''));
        (r.openOrders || []).filter(function (o) { return o.eta >= DATA.today; }).forEach(function (o) { lines.push('• Delivery: +' + n(o.qty) + ' ' + r.unit + ' on ' + nice(o.eta)); });
        lines.push('• ' + (r.status === 'order' ? 'Order NOW' : r.orderBy ? 'Order by ' + nice(r.orderBy) : 'No order needed') + ' · lead time ' + (x.leadMinDays || '–') + ' days' + (x.orderVia ? ' · ordered through ' + x.orderVia : ''));
        out.push(lines.join('\n'));
      });
      return out.join('\n\n');
    }
    return null;
  }

  /* ---------- extra answers: production analysis ---------- */
  function wd(d) { return new Date(d + 'T00:00:00Z').getUTCDay(); }
  function secName(s) { return s === 'S1' || s === 'SEC-1' ? 'Line 1' : 'Line 2'; }
  function todayForecast(day) {
    var d = day || DATA.today, ps = (DATA.plans || []).filter(function (x) { return x.date === d; }).sort(function (a, b) { return a.sec < b.sec ? -1 : 1; });
    if (!ps.length) return 'No forecast saved in the Line Planner for ' + nice(d) + ' yet. Open the Line Planner and press "Save forecast" for each section.';
    var out = ['Forecast for ' + nice(d) + ':'];
    ps.forEach(function (p) { var o = p.out || {}, ins = (p.inputs && p.inputs.runs) || [];
      out.push('\n' + secName(p.sec).toUpperCase());
      ins.forEach(function (r) { out.push('• ' + r.product + ' ' + (r.size || '') + ': ' + n(r.batches || 0) + ' batches prepared + ' + n(r.openingResolved != null ? r.openingResolved : r.opening) + ' in the tank'); });
      out.push('• Expected ≈ ' + n(o.boxesP50) + ' cartons (range ' + n(o.boxesP10) + '–' + n(o.boxesP90) + ')');
      out.push('• Filling ' + n(o.fillMin) + ' min · stops ' + n(o.stopMin) + ' min · last carton ' + (o.finish || '–') + ' · left in tank ' + n(o.closingBatches) + ' batches');
    });
    var acts = DATA.acts.filter(function (a) { return a.date === d; }); if (acts.length) out.push('\nActual so far: ' + acts.map(function (a) { return secName(a.sec) + ' ' + n(a.boxes) + ' cartons'; }).join(' · '));
    return out.join('\n');
  }
  function stopReasons(days) {
    var from = addD(DATA.today, -days), agg = {}, tot = 0, nd = 0;
    DATA.acts.filter(function (a) { return a.date >= from && a.date <= DATA.today && a.reasons; }).forEach(function (a) { nd++;
      String(a.reasons).split(/;\s*/).forEach(function (part) { var m = part.match(/^\s*(.+?)\s+(\d+)\s*min/i); if (!m) return; var k = m[1].trim().replace(/^[a-z]/, function (c) { return c.toUpperCase(); }); if (/arrangement|start-?up|cleaning|cip/i.test(k)) k = /clean|cip/i.test(k) ? 'Cleaning / CIP' : 'Start-up & arrangement'; agg[k] = agg[k] || { min: 0, n: 0 }; agg[k].min += +m[2]; agg[k].n++; tot += +m[2]; }); });
    var ks = Object.keys(agg).sort(function (a, b) { return agg[b].min - agg[a].min; }).slice(0, 10);
    if (!ks.length) return 'No stop reasons written in the actuals of the last ' + days + ' days.';
    return 'Top stop reasons, last ' + days + ' days (' + nd + ' line-days, ' + n(tot) + ' min in total):\n' + ks.map(function (k, i) { return (i + 1) + '. ' + k + ': ' + n(agg[k].min) + ' min (' + agg[k].n + '×, ' + Math.round(agg[k].min / tot * 100) + '%)'; }).join('\n') + '\n\nPlanned stops (start-up, cleaning, CIP) are grouped; the rest are machine stops worth fixing first.';
  }
  function accuracy(days) {
    var from = addD(DATA.today, -days), rows = [];
    DATA.acts.filter(function (a) { return a.date >= from && a.date < DATA.today && a.boxes > 0; }).forEach(function (a) { var p = (DATA.plans || []).filter(function (x) { return x.date === a.date && x.sec === a.sec; })[0]; if (p && p.out && p.out.boxesP50) rows.push({ d: a.date, s: a.sec, act: a.boxes, fc: p.out.boxesP50, lo: p.out.boxesP10, hi: p.out.boxesP90 }); });
    if (!rows.length) return 'No days in the last ' + days + ' days have both a saved forecast and an actual.';
    var err = rows.reduce(function (s, r) { return s + Math.abs(r.act - r.fc) / r.act; }, 0) / rows.length, inR = rows.filter(function (r) { return r.act >= r.lo && r.act <= r.hi; }).length;
    rows.sort(function (a, b) { return a.d < b.d ? 1 : -1; });
    return 'Forecast vs actual, last ' + days + ' days (' + rows.length + ' line-days):\n• Average miss: ' + Math.round(err * 100) + '% (' + Math.round((1 - err) * 100) + '% accurate)\n• Inside the forecast range: ' + inR + ' of ' + rows.length + '\n\n' + rows.slice(0, 8).map(function (r) { return nice(r.d) + ' ' + secName(r.s) + ': ' + n(r.act) + ' vs ' + n(Math.round(r.fc)) + ' (' + (r.act >= r.fc ? '+' : '') + Math.round((r.act - r.fc) / r.fc * 100) + '%)'; }).join('\n');
  }
  function monthSummary() {
    var m0 = DATA.today.slice(0, 7) + '-01', tot = {}, nd = {}, st = 0, wk = 0, best = null;
    DATA.acts.filter(function (a) { return a.date >= m0 && a.date <= DATA.today; }).forEach(function (a) { nd[a.date] = 1; st += +a.stopMin || 0; wk += +a.workMin || 0; ((a.runs && a.runs.length) ? a.runs : [a]).forEach(function (r) { if (r.prepOnly) return; var k = r.product + ' ' + (r.size || ''); tot[k] = tot[k] || { c: 0, b: 0 }; tot[k].c += +r.boxes || 0; tot[k].b += +r.batches || 0; }); if (!best || a.boxes > best.boxes) best = a; });
    var ks = Object.keys(tot); if (!ks.length) return 'No actuals entered this month yet.';
    var all = ks.reduce(function (s, k) { return s + tot[k].c; }, 0);
    return 'This month so far (' + Object.keys(nd).length + ' working days):\n' + ks.sort(function (a, b) { return tot[b].c - tot[a].c; }).map(function (k) { return '• ' + k + ': ' + n(tot[k].c) + ' cartons'; }).join('\n') + '\n• Total: ' + n(all) + ' cartons\n• Stops: ' + n(st) + ' min (' + (wk ? Math.round(st / wk * 100) : 0) + '% of working time)' + (best ? '\n• Best line-day: ' + nice(best.date) + ' ' + secName(best.sec) + ', ' + n(best.boxes) + ' cartons' : '');
  }
  function runOutList() {
    var rs = DATA.fc.results.filter(function (r) { return r.active; }).map(function (r) { return { r: r, ro: runOuts(r) }; }).sort(function (a, b) { return (a.ro.act || '9') < (b.ro.act || '9') ? -1 : 1; });
    var SUBN = { irani: 'UAE dates', citric: 'Citric acid monohydrate' };
    return 'Run-out dates (soonest first):\n' + rs.map(function (x) { if (SUBN[x.r.id] && nowOf(x.r) <= 0.5) return '⚪ ' + x.r.name + ': finished, ' + SUBN[x.r.id] + ' used instead'; var st = x.r.status === 'order' ? '🔴' : x.r.status === 'soon' ? '🟠' : '🟢'; return st + ' ' + x.r.name + ': ' + (x.ro.act ? nice(x.ro.act) : 'not in 26 weeks') + (x.ro.exp && x.ro.exp !== x.ro.act ? ' (' + nice(x.ro.exp) + ' with deliveries)' : ''); }).join('\n') + '\n\n🔴 order now · 🟠 order soon · 🟢 fine';
  }

  /* ---------- lab (doctor and admins only) ---------- */
  var LAB = null;
  function labAllowed() { var p = A.profile || {}, ar = p.areas || []; return !!(p.is_owner || p.role === 'admin' || (ar.indexOf('lab') >= 0 && ar.indexOf('production') >= 0)); }
  async function labLoad() {
    if (LAB && Date.now() - LAB.at < 60000) return LAB;
    var r = await Promise.all([A.planner.list('lab_sessions'), A.planner.list('lab_samples'), A.sb.from('planner_docs').select('data').eq('coll', 'lab_config').eq('id', 'main').single(), A.planner.list('lab_people').catch(function () { return []; }), A.planner.list('lab_daybatch').catch(function () { return []; })]);
    var cfg = (r[2].data && r[2].data.data) || { products: [] }, people = {}; r[3].forEach(function (x) { people[x.id] = (x.data && x.data.name) || x.id; });
    var ses = r[0].map(function (x) { var d = x.data || {}; d.id = x.id; return d; }), sam = r[1].map(function (x) { var d = x.data || {}; d.id = x.id; return d; });
    var db = {}; r[4].forEach(function (x) { db[x.id] = (x.data && x.data.items) || {}; });
    LAB = { at: Date.now(), cfg: cfg, ses: ses, sam: sam, people: people, db: db, prod: {} }; (cfg.products || []).forEach(function (p) { LAB.prod[p.id] = p; });
    return LAB;
  }
  function fx(src, sc) { /* small safe formula reader: + - * / ^ ( ) and names */
    var t = String(src || '').match(/\d+\.?\d*|[A-Za-z_]\w*|[-+*/^()]/g) || [], p = 0;
    function e() { var a = tm(); while (t[p] === '+' || t[p] === '-') { var o = t[p++], b = tm(); a = o === '+' ? a + b : a - b; } return a; }
    function tm() { var a = pw(); while (t[p] === '*' || t[p] === '/') { var o = t[p++], b = pw(); a = o === '*' ? a * b : a / b; } return a; }
    function pw() { var a = un(); if (t[p] === '^') { p++; return Math.pow(a, pw()); } return a; }
    function un() { if (t[p] === '-') { p++; return -un(); } return pr(); }
    function pr() { var k = t[p++]; if (k === '(') { var v = e(); p++; return v; } if (/^\d/.test(k)) return parseFloat(k); var v2 = sc[k]; if (v2 == null || v2 === '' || isNaN(v2)) throw 0; return Number(v2); }
    try { var v = e(); return isFinite(v) ? v : null; } catch (x) { return null; }
  }
  function sampleOuts(test, res) {
    if (!res) return null;
    if (test.kind === 'org' || !test.outputs) return res.value != null ? [{ label: test.name, v: res.value, txt: true, bad: /not|reject|fail/i.test(res.value) }] : null;
    var sc = {}; (test.consts || []).forEach(function (c) { sc[c.key] = res.k && res.k[c.key] != null ? res.k[c.key] : c.value; }); Object.keys(res.in || {}).forEach(function (k) { sc[k] = res.in[k]; });
    var out = []; test.outputs.forEach(function (o) { if (o.grp && test.pick && res.pick && o.grp !== res.pick) return; var v = fx(o.formula, sc); sc[o.key] = v; if (v == null) return; var mn = o.min === '' || o.min == null ? null : +o.min, mx = o.max === '' || o.max == null ? null : +o.max; out.push({ label: o.label, unit: o.unit || '', v: v, dp: o.dp == null ? 2 : o.dp, bad: (mn != null && v < mn) || (mx != null && v > mx), lim: (mn != null ? '≥' + mn : '') + (mx != null ? ' ≤' + mx : '') }); });
    return out.length ? out : null;
  }
  function fmtV(o) { return o.txt ? o.v : Number(o.v).toLocaleString('en-US', { maximumFractionDigits: o.dp }) + (o.unit ? ' ' + o.unit : ''); }
  function labToday(day) {
    var d = day || DATA.today, ss = LAB.ses.filter(function (s) { return s.date === d; }), sent = LAB.db[d] || {};
    var out = ['Lab on ' + nice(d) + ':'];
    if (Object.keys(sent).length) out.push('Batches sent to the lab: ' + Object.keys(sent).map(function (k) { var a = k.split('|'); return a[0] + ' ' + (a[1] === 'SEC-1' ? 'L1' : 'L2') + ' ×' + sent[k]; }).join(', '));
    if (!ss.length) { out.push('No lab sessions opened yet.'); return out.join('\n'); }
    ss.forEach(function (s) { var p = LAB.prod[s.productId] || { name: s.productId, tests: [] }, sm = LAB.sam.filter(function (x) { return x.sessionId === s.id; }), done = sm.filter(function (x) { return x.testedAt; }).length, bad = 0;
      sm.forEach(function (x) { (p.tests || []).forEach(function (t) { (sampleOuts(t, (x.results || {})[t.id]) || []).forEach(function (o) { if (o.bad) bad++; }); }); });
      out.push('• ' + p.name + ' · ' + (s.section === 'Lab' ? 'lab' : secName(s.section)) + ': ' + (s.batches || 0) + ' batches · ' + sm.length + ' samples · ' + done + ' tested' + (bad ? ' · ⚠ ' + bad + ' result(s) out of limits' : '') + (s.validated ? ' · ✔ validated' : ' · not validated yet')); });
    return out.join('\n');
  }
  function labProduct(pid) {
    var p = LAB.prod[pid]; if (!p) return 'Unknown product.';
    var ss = LAB.ses.filter(function (s) { return s.productId === pid; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 6);
    if (!ss.length) return 'No lab records for ' + p.name + ' yet.';
    var out = [p.name + ': last ' + ss.length + ' sessions'];
    ss.forEach(function (s) {
      var sm = LAB.sam.filter(function (x) { return x.sessionId === s.id; }), rng = {}, bad = 0, miss = 0;
      sm.forEach(function (x) { (p.tests || []).forEach(function (t) { var o = sampleOuts(t, (x.results || {})[t.id]); if (!o) { if (t.kind !== 'micro' && !t.optional && !x.pairOf) miss++; return; } o.forEach(function (q) { if (q.bad) bad++; if (q.txt) { (rng[q.label] = rng[q.label] || { txt: {} }).txt[q.v] = 1; return; } var r = rng[q.label] = rng[q.label] || { lo: q.v, hi: q.v, unit: q.unit, dp: q.dp }; r.lo = Math.min(r.lo, q.v); r.hi = Math.max(r.hi, q.v); }); }); });
      out.push('\n' + nice(s.date) + ' · ' + (s.section === 'Lab' ? 'lab' : secName(s.section)) + (s.lot ? ' · lot ' + s.lot : '') + ' · ' + sm.length + '/' + (s.batches || 0) + ' samples' + (s.validated ? ' · ✔' : ' · not validated'));
      Object.keys(rng).forEach(function (k) { var r = rng[k]; out.push('  ' + k + ': ' + (r.txt ? Object.keys(r.txt).join(', ') : (r.lo === r.hi ? fmtV({ v: r.lo, unit: r.unit, dp: r.dp }) : fmtV({ v: r.lo, unit: '', dp: r.dp }) + '–' + fmtV({ v: r.hi, unit: r.unit, dp: r.dp })))); });
      if (bad) out.push('  ⚠ ' + bad + ' result(s) out of limits'); if (miss) out.push('  ⏳ ' + miss + ' result(s) still missing');
    });
    return out.join('\n');
  }
  function labOut(days) {
    var from = addD(DATA.today, -days), rows = [];
    LAB.sam.filter(function (x) { return (x.date || '') >= from; }).forEach(function (x) { var p = LAB.prod[x.productId]; if (!p) return; (p.tests || []).forEach(function (t) { (sampleOuts(t, (x.results || {})[t.id]) || []).forEach(function (o) { if (o.bad) rows.push(nice(x.date) + ' · ' + p.name + ' ' + (x.code || '') + ' · ' + o.label + ' ' + fmtV(o) + (o.lim ? ' (limit ' + o.lim.trim() + ')' : '')); }); }); });
    return rows.length ? 'Results out of limits, last ' + days + ' days (' + rows.length + '):\n' + rows.join('\n') : 'No results out of limits in the last ' + days + ' days. ✔';
  }
  function labGaps() {
    var out = [], from = addD(DATA.today, -14);
    LAB.ses.filter(function (s) { return s.date >= from; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }).forEach(function (s) {
      var p = LAB.prod[s.productId]; if (!p) return; var sm = LAB.sam.filter(function (x) { return x.sessionId === s.id; }), gaps = [];
      if ((s.batches || 0) > sm.length && s.section !== 'Lab') gaps.push((s.batches - sm.length) + ' sample(s) not taken');
      var missT = {}; sm.forEach(function (x) { (p.tests || []).forEach(function (t) { if (t.optional || x.pairOf) return; var r = (x.results || {})[t.id], has = r && (r.value != null || (r.in && Object.keys(r.in).some(function (k) { return r.in[k] !== '' && r.in[k] != null; }))); if (has) return; if (t.kind === 'micro') { if (addD(s.date, t.incubDays || 0) >= DATA.today) return; missT[t.name + ' (overdue)'] = (missT[t.name + ' (overdue)'] || 0) + 1; } else missT[t.name] = (missT[t.name] || 0) + 1; }); });
      Object.keys(missT).forEach(function (k) { gaps.push(k + ' ×' + missT[k]); });
      if (!s.validated && s.date < DATA.today) gaps.push('not validated');
      if (gaps.length) out.push('• ' + nice(s.date) + ' ' + p.name + ' ' + (s.section === 'Lab' ? '(lab)' : secName(s.section)) + ': ' + gaps.join(', '));
    });
    Object.keys(LAB.db).filter(function (d) { return d >= from && d < DATA.today; }).forEach(function (d) { Object.keys(LAB.db[d]).forEach(function (k) { var a = k.split('|'); if (!LAB.ses.some(function (s) { return s.date === d && s.productId === a[0] && s.section === a[1]; })) out.push('• ' + nice(d) + ' ' + ((LAB.prod[a[0]] || {}).name || a[0]) + ' ' + secName(a[1]) + ': ' + LAB.db[d][k] + ' batches sent, no session opened'); }); });
    var last = function (pid) { var s = LAB.ses.filter(function (x) { return x.productId === pid; }).map(function (x) { return x.date; }).sort().pop(); return s ? nice(s) : 'never'; };
    out.push('\nLast checks: water ' + last('WTR') + ' · hand swab ' + last('HSW') + ' · surface swab ' + last('SSW'));
    return out.length > 1 ? 'Lab gaps, last 14 days:\n' + out.join('\n') : 'No gaps in the last 14 days. ✔' + out.join('');
  }
  function labWho(days) {
    var from = addD(DATA.today, -days), c = {};
    LAB.sam.filter(function (x) { return (x.date || '') >= from && x.testedBy; }).forEach(function (x) { var k = LAB.people[x.testedBy] || x.testedBy; c[k] = (c[k] || 0) + 1; });
    var ks = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; });
    return ks.length ? 'Samples tested, last ' + days + ' days:\n' + ks.map(function (k) { return '• ' + k + ': ' + c[k]; }).join('\n') : 'No samples tested in the last ' + days + ' days.';
  }
  /* ---------- research ---------- */
  async function research() {
    var ps = (await A.planner.list('res_projects').catch(function () { return []; })).map(function (x) { return x.data; }).filter(Boolean);
    if (!ps.length) return 'No research projects yet. Open Research → + New project.';
    var L = { idea: 'Idea', planned: 'Planned', running: 'Running', review: 'In review', done: 'Done', stopped: 'Stopped' };
    return 'Research projects:\n' + ps.sort(function (a, b) { return (b.updatedAt || '') < (a.updatedAt || '') ? -1 : 1; }).slice(0, 10).map(function (p) { return '• ' + p.code + ' ' + p.title + ' — ' + (L[p.status] || p.status) + ' · ' + (p.owner || '') + (p.due ? ' · due ' + nice(p.due) + (p.due < DATA.today && ['done', 'stopped'].indexOf(p.status) < 0 ? ' ⚠ overdue' : '') : ''); }).join('\n');
  }

  /* ---------- the guided menu (free: everything is worked out here, nothing is sent outside) ---------- */
  var onLab = /lab/.test(location.pathname);
  function plug() { return window.ATIC_ASK || null; }
  function menu() {
    var lab = labAllowed(), o = [];
    if (plug()) return plug().menu().concat([['❓ What can I ask?', 'help']]);
    if (onLab) return [['Today in the lab', 'l:today'], ['Yesterday in the lab', 'l:yday'], ['Records for a product…', 'lprod'], ['Gaps and missing results', 'l:gaps'], ['Out of limits (14 days)', 'l:out'], ['Who tested what (7 days)', 'l:who'], ['❓ What can I ask?', 'help']];
    o.push(['🏭 Production', 'prod'], ['📦 Raw materials', 'mat'], ['🗓 Factory plan', 'plan']);
    if (!onLab && lab) o.push(['🧪 Lab', 'lab']);
    o.push(['🔬 Research', 'res'], ['❓ What can I ask?', 'help']);
    return o;
  }
  var HOME = ['🏠 Menu', 'menu'];
  var NODES = {
    menu: function () { return { t: 'What do you want to know?', o: menu() }; },
    help: function () { if (plug()) return { t: plug().help, o: menu() }; if (onLab) return { t: 'Here in the lab you can ask, for example:\n• Lab today / yesterday\n• LS results (or GM, BW, RW, water…)\n• Lab gaps / missing results\n• Out of limits\n• Who tested what\n\nI work it out from the lab records, for free.', o: menu() }; return { t: 'Tap a topic, or type a question like:\n• What did we produce yesterday?\n• Line 2 yesterday stoppages\n• When does salt run out?\n• What should I order?\n• Deliveries coming\n• Raw materials for tomorrow\n• Plan next week\n• GM recipe\n• Lot for tomorrow' + (labAllowed() ? '\n• Lab LS results\n• Lab gaps\n• Out of limits' : '') + '\n\nEverything is worked out from the website\'s own numbers, for free.', o: menu() }; },
    prod: function () { return { t: 'Production: what do you want to see?', o: [['Yesterday, both lines', 'q:what did we produce yesterday'], ['Today\'s forecast', 'f:today'], ['This week', 'q:cartons this week'], ['Last week', 'q:produced last week'], ['This month', 'f:month'], ['Top stop reasons (30 days)', 'f:stops'], ['Forecast accuracy', 'f:acc'], ['Pick a day…', 'pday'], HOME] }; },
    pday: function () { var o = []; for (var i = 1; o.length < 6 && i < 14; i++) { var d = addD(DATA.today, -i); if (wd(d) !== 5) o.push([nice(d), 'q:produced on ' + d.slice(8) + '/' + d.slice(5, 7)]); } o.push(HOME); return { t: 'Which day?', o: o }; },
    mat: function () { return { t: 'Raw materials: what do you want to see?', o: [['What to order now', 'q:what should i order'], ['Run-out dates', 'f:runout'], ['Deliveries coming', 'q:deliveries coming'], ['One material…', 'mlist'], ['Raw materials for today', 'q:raw materials for today'], ['Raw materials for tomorrow', 'q:raw materials for tomorrow'], ['Recipes…', 'rlist'], HOME] }; },
    mlist: function () { return { t: 'Which material?', o: DATA.fc.results.filter(function (r) { return r.active; }).map(function (r) { return [r.name, 'm:' + r.id]; }).concat([HOME]) }; },
    rlist: function () { return { t: 'Which product?', o: Object.keys(PNAME).map(function (p) { return [PNAME[p], 'q:' + p.toLowerCase() + ' recipe']; }).concat([HOME]) }; },
    plan: function () { return { t: 'Factory plan: which period?', o: [['Today', 'q:plan today'], ['Tomorrow', 'q:plan tomorrow'], ['This week', 'q:plan this week'], ['Next week', 'q:plan next week'], ['Line 1 next week', 'q:line 1 plan next week'], ['Line 2 next week', 'q:line 2 plan next week'], ['Lot number for today', 'q:lot today'], HOME] }; },
    lab: function () { return labAllowed() ? { t: 'Lab: what do you want to see?', o: [['Today in the lab', 'l:today'], ['Yesterday in the lab', 'l:yday'], ['Records for a product…', 'lprod'], ['Gaps and missing results', 'l:gaps'], ['Out of limits (14 days)', 'l:out'], ['Who tested what (7 days)', 'l:who'], HOME] } : { t: 'The lab topics are for the doctor and the admins.', o: menu() }; },
    lprod: function () { return { t: 'Which product?', o: (LAB.cfg.products || []).map(function (p) { return [p.name, 'lp:' + p.id]; }).concat([HOME]) }; },
    res: function () { return { t: 'Research', o: [['Projects and status', 'r:list'], HOME] }; }
  };
  function follow(act) {
    if (/^q:.*(produc|cartons|stop)/.test(act) || /^f:(today|month|stops|acc)/.test(act)) return [['Stop reasons', 'f:stops'], ['Forecast accuracy', 'f:acc'], ['This month', 'f:month'], ['🏭 Production', 'prod'], HOME];
    if (/^(m:|q:what should|q:deliver|f:runout)/.test(act)) return [['What to order now', 'q:what should i order'], ['Run-out dates', 'f:runout'], ['One material…', 'mlist'], HOME];
    if (/^q:.*(plan|lot)/.test(act)) return [['Raw materials for tomorrow', 'q:raw materials for tomorrow'], ['🗓 Factory plan', 'plan'], HOME];
    if (/^q:.*(raw materials|recipe)/.test(act)) return [['📦 Raw materials', 'mat'], HOME];
    if (/^(l:|lp:)/.test(act)) return [['Gaps', 'l:gaps'], ['Out of limits', 'l:out'], ['Another product…', 'lprod'], ['🧪 Lab', 'lab'], HOME];
    return [HOME];
  }
  /* ---------- rich answers: cards, tables and coloured chips instead of long text ---------- */
  var PCOL = { GM: '#b42318', LS: '#c99a06', BW: '#e07b39', RW: '#d6578a', WV: '#6b7a73', FC: '#7c5cd6' };
  function chip(p, size, b, extra) { var c = PCOL[p] || '#5c6e66'; return '<span class="rc-chip" style="--c:' + c + '"><b>' + esc(p) + '</b>' + (size ? ' ' + esc(String(size).replace('ml', ' ml')) : '') + (b != null ? '<i>' + (b === 0 ? 'from tank' : '×' + n(b)) + '</i>' : '') + (extra ? '<i>' + esc(extra) + '</i>' : '') + '</span>'; }
  function head(t, sub) { return '<div class="rc-h"><span>' + t + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; }
  function stat(label, val, cls) { return '<div class="rc-st' + (cls ? ' ' + cls : '') + '"><span>' + label + '</span><b>' + val + '</b></div>'; }
  function badge(t, cls) { return '<span class="rc-b ' + (cls || '') + '">' + t + '</span>'; }
  function more(label, inner) { return inner ? '<details class="rc-more"><summary>' + label + '</summary>' + inner + '</details>' : ''; }
  function dayLbl(d) { var t = new Date(d + 'T12:00:00Z'); return '<b>' + t.toLocaleDateString('en-GB', { weekday: 'short' }) + '</b> ' + t.getUTCDate() + ' ' + t.toLocaleDateString('en-GB', { month: 'short' }); }
  function pctBadge(a, f) { if (!f) return ''; var p = Math.round((a - f) / f * 100); return badge((p >= 0 ? '+' : '') + p + '% vs forecast', Math.abs(p) <= 10 ? 'ok' : p > 0 ? 'ok' : 'bad'); }
  /* plan */
  function planDays(q) { var d2 = dayOf(q), week = /week|اسبوع|أسبوع/.test(q), days = []; var start = week ? (/next/.test(q) ? addD(d2, 7 - wd(d2)) : d2) : d2; for (var i = 0; i < (week ? 7 : 1); i++) days.push(addD(start, i)); return days; }
  function planHTML(q) {
    var days = planDays(q), L = lineOf(q), secs = L ? [L] : ['SEC-1', 'SEC-2'];
    var h = head('🗓 Factory plan', days.length > 1 ? nice(days[0]) + ' – ' + nice(days[days.length - 1]) : nice(days[0])) + '<table class="rc-t"><thead><tr><th>Day</th>' + secs.map(function (s) { return '<th>' + secName(s) + '</th>'; }).join('') + '</tr></thead><tbody>';
    days.forEach(function (d) {
      var ld = planDay(d), cls = d === DATA.today ? ' class="today"' : '';
      if (wd(d) === 5) { h += '<tr class="off"><td>' + dayLbl(d) + '</td><td colspan="' + secs.length + '">Day off</td></tr>'; return; }
      h += '<tr' + cls + '><td>' + dayLbl(d) + '</td>' + secs.map(function (s) { var it = ld[s] || []; return '<td>' + (it.length ? it.map(function (x) { return chip(x.product, x.size, x.batches); }).join('') : '<span class="rc-mut">—</span>') + '</td>'; }).join('') + '</tr>';
    });
    return h + '</tbody></table><div class="rc-note">×N = batches to prepare that day · "from tank" = filled from batches already prepared</div>';
  }
  /* production of a day */
  function prodDayHTML(q) {
    var L3 = lineOf(q), dates = DATA.acts.map(function (a) { return a.date; }).filter(Boolean).sort(), dd;
    if (/yesterday|امس|أمس|today|اليوم|\d{1,2}\s*[\/.-]\s*\d{1,2}|\d{1,2}\s*(nov|dec|jan|feb|mar|apr|may|jun|jul|aug|sep|oct)|sun|mon|tue|wed|thu|sat/.test(q)) dd = dayOf(q); else dd = dates.filter(function (d) { return d <= DATA.today; }).pop();
    var list = DATA.acts.filter(function (a) { return a.date === dd && (!L3 || (a.sec === 'S1' ? 'SEC-1' : 'SEC-2') === L3); }).sort(function (a, b) { return a.sec < b.sec ? -1 : 1; });
    if (!list.length) return head('🏭 Production · ' + nice(dd)) + '<div class="rc-empty">Nothing entered in the Line Planner for this day' + (L3 ? ' on ' + secName(L3) : '') + '.' + (dates.length ? ' Last day entered: <b>' + nice(dates[dates.length - 1]) + '</b>.' : '') + '</div>';
    var tot = list.reduce(function (s, a) { return s + (+a.boxes || 0); }, 0);
    var h = head('🏭 Production · ' + nice(dd), (list[0].lot ? 'Lot ' + list[0].lot + ' · ' : '') + n(tot) + ' cartons in total');
    list.forEach(function (a) {
      var pl = (DATA.plans || []).filter(function (x) { return x.date === dd && x.sec === a.sec; })[0], po = pl && pl.out, runs = (a.runs && a.runs.length) ? a.runs : [a];
      h += '<div class="rc-card"><div class="rc-ch">' + secName(a.sec) + '<span>' + runs.map(function (r) { return chip(r.product, r.size, null, r.prepOnly ? 'prep only' : null); }).join('') + '</span></div>';
      h += '<div class="rc-big">' + n(a.boxes) + '<small> cartons</small></div>' + (po ? pctBadge(a.boxes, po.boxesP50) : '');
      h += '<div class="rc-sts">' + stat('Filling', n(a.fillMin) + ' min') + stat('Stops', n(a.stopMin) + ' min' + (a.workMin ? ' · ' + Math.round(a.stopMin / a.workMin * 100) + '%' : ''), a.workMin && a.stopMin / a.workMin > 0.2 ? 'bad' : '') + stat('Last carton', a.lastBox || '–') + '</div>';
      var rr = runs.map(function (r) { return '<li>' + chip(r.product, r.size) + ' ' + (r.prepOnly ? n(r.batches) + ' batches prepared, not filled' : n(r.boxes) + ' cartons · ' + n(r.batches) + ' batches prepared' + (r.opening != null ? ' · tank ' + n(r.opening) + ' → ' + n(r.closing) : '')) + '</li>'; }).join('');
      var rs = a.reasons ? String(a.reasons).split(/;\s*/).filter(Boolean).map(function (x) { return '<li>' + esc(x.replace(/\.$/, '')) + '</li>'; }).join('') : '';
      h += more('Runs, stops and notes', '<ul class="rc-ul">' + rr + '</ul>' + (rs ? '<div class="rc-sub">Stop reasons</div><ul class="rc-ul">' + rs + '</ul>' : '') + (a.notes ? '<div class="rc-sub">Notes</div><p class="rc-p">' + esc(a.notes) + '</p>' : '')) + '</div>';
    });
    return h;
  }
  function prodWeekHTML(q) {
    var ws = /last week|الاسبوع الماضي|الأسبوع الماضي/.test(q) ? addD(DATA.today, -7 - wd(DATA.today)) : addD(DATA.today, -wd(DATA.today)), we = addD(ws, 6), L3 = lineOf(q), tot = {}, nd = {}, st = 0, wk = 0;
    DATA.acts.filter(function (a) { return a.date >= ws && a.date <= we && (!L3 || (a.sec === 'S1' ? 'SEC-1' : 'SEC-2') === L3); }).forEach(function (a) { nd[a.date] = 1; st += +a.stopMin || 0; wk += +a.workMin || 0; ((a.runs && a.runs.length) ? a.runs : [a]).forEach(function (r) { if (r.prepOnly) return; var k = r.product + '|' + (r.size || ''); tot[k] = tot[k] || { c: 0, b: 0 }; tot[k].c += +r.boxes || 0; tot[k].b += +r.batches || 0; }); });
    var ks = Object.keys(tot).sort(function (a, b) { return tot[b].c - tot[a].c; });
    if (!ks.length) return head('🏭 Week of ' + nice(ws)) + '<div class="rc-empty">No actuals entered for this week yet.</div>';
    var all = ks.reduce(function (s, k) { return s + tot[k].c; }, 0);
    return head('🏭 Week of ' + nice(ws), Object.keys(nd).length + ' working days entered' + (L3 ? ' · ' + secName(L3) : '')) + '<div class="rc-big">' + n(all) + '<small> cartons</small></div><table class="rc-t"><thead><tr><th>Product</th><th class="r">Cartons</th><th class="r">Batches</th></tr></thead><tbody>' + ks.map(function (k) { var a = k.split('|'); return '<tr><td>' + chip(a[0], a[1]) + '</td><td class="r">' + n(tot[k].c) + '</td><td class="r">' + n(tot[k].b) + '</td></tr>'; }).join('') + '</tbody></table><div class="rc-sts">' + stat('Stops', n(st) + ' min', wk && st / wk > 0.2 ? 'bad' : '') + stat('Of working time', wk ? Math.round(st / wk * 100) + '%' : '–') + '</div>';
  }
  function monthHTML() { var q = 'month'; void q; var m0 = DATA.today.slice(0, 7) + '-01', tot = {}, nd = {}, st = 0, wk = 0, best = null;
    DATA.acts.filter(function (a) { return a.date >= m0 && a.date <= DATA.today; }).forEach(function (a) { nd[a.date] = 1; st += +a.stopMin || 0; wk += +a.workMin || 0; ((a.runs && a.runs.length) ? a.runs : [a]).forEach(function (r) { if (r.prepOnly) return; var k = r.product + '|' + (r.size || ''); tot[k] = tot[k] || { c: 0, b: 0 }; tot[k].c += +r.boxes || 0; tot[k].b += +r.batches || 0; }); if (!best || a.boxes > best.boxes) best = a; });
    var ks = Object.keys(tot).sort(function (a, b) { return tot[b].c - tot[a].c; }); if (!ks.length) return head('🏭 This month') + '<div class="rc-empty">No actuals entered this month yet.</div>';
    var all = ks.reduce(function (s, k) { return s + tot[k].c; }, 0), mx = tot[ks[0]].c;
    return head('🏭 This month so far', Object.keys(nd).length + ' working days') + '<div class="rc-big">' + n(all) + '<small> cartons</small></div>' + ks.map(function (k) { var a = k.split('|'); return '<div class="rc-bar"><span>' + chip(a[0], a[1]) + '</span><i style="width:' + Math.max(4, tot[k].c / mx * 100) + '%;background:' + (PCOL[a[0]] || '#5c6e66') + '"></i><b>' + n(tot[k].c) + '</b></div>'; }).join('') + '<div class="rc-sts">' + stat('Stops', Math.round(wk ? st / wk * 100 : 0) + '% of time', wk && st / wk > 0.2 ? 'bad' : '') + (best ? stat('Best day', nice(best.date) + ' ' + secName(best.sec) + ' · ' + n(best.boxes)) : '') + '</div>';
  }
  function forecastHTML(day) {
    var d = day || DATA.today, ps = (DATA.plans || []).filter(function (x) { return x.date === d; }).sort(function (a, b) { return a.sec < b.sec ? -1 : 1; });
    if (!ps.length) return head('🔮 Forecast · ' + nice(d)) + '<div class="rc-empty">No forecast saved for this day yet. Open the Line Planner and press <b>Save forecast</b>.</div>';
    var h = head('🔮 Forecast · ' + nice(d));
    ps.forEach(function (p) { var o = p.out || {}, ins = (p.inputs && p.inputs.runs) || [], act = DATA.acts.filter(function (a) { return a.date === d && a.sec === p.sec; })[0];
      h += '<div class="rc-card"><div class="rc-ch">' + secName(p.sec) + '<span>' + ins.map(function (r) { return chip(r.product, r.size); }).join('') + '</span></div><div class="rc-big">≈ ' + n(o.boxesP50) + '<small> cartons</small></div><div class="rc-note">likely between ' + n(o.boxesP10) + ' and ' + n(o.boxesP90) + '</div>' +
        '<div class="rc-sts">' + stat('Tank + new', ins.map(function (r) { return n(r.openingResolved != null ? r.openingResolved : r.opening) + ' + ' + n(r.batches || 0); }).join(', ')) + stat('Last carton', o.finish || '–') + stat('Left in tank', n(o.closingBatches) + ' bt') + '</div>' + (act ? '<div class="rc-note">Actual: <b>' + n(act.boxes) + '</b> cartons</div>' : '') + '</div>'; });
    return h;
  }
  /* materials */
  function stCls(r) { return r.status === 'order' ? 'bad' : r.status === 'soon' ? 'warn' : 'ok'; }
  function matHTML(r) {
    var ro = runOuts(r), x = DATA.fc.model.materials.filter(function (y) { return y.id === r.id; })[0] || {}, k = x.recipeFactor > 1 ? x.recipeFactor : null, now = nowOf(r);
    var SUBN = { irani: 'UAE dates', citric: 'Citric acid monohydrate' }, done = SUBN[r.id] && now <= 0.5;
    var dl = (r.openOrders || []).filter(function (o) { return o.eta >= DATA.today; });
    return '<div class="rc-card"><div class="rc-ch">📦 ' + esc(r.name) + '<span class="rc-mut">' + esc(r.unit) + (k ? ' · 1 = ' + k + ' ' + esc(x.recipeUnit) : '') + '</span></div>' +
      (done ? '<div class="rc-big">0<small> ' + esc(r.unit) + '</small></div>' + badge('Finished · ' + SUBN[r.id] + ' used instead', 'warn') :
      '<div class="rc-big">' + n(now) + '<small> ' + esc(r.unit) + ' now</small></div>' + badge(r.status === 'order' ? 'Order now' : r.orderBy ? 'Order by ' + nice(r.orderBy) : 'Enough stock', stCls(r)) +
      '<div class="rc-sts">' + stat('Runs out', ro.act ? nice(ro.act) : '26 wk +', stCls(r)) + stat('Use / working day', n(r.perDay)) + stat('Lead time', (x.leadMinDays || '–') + ' days') + '</div>') +
      (dl.length ? '<div class="rc-sub">Deliveries coming</div><ul class="rc-ul">' + dl.map(function (o) { return '<li><b>' + nice(o.eta) + '</b> · +' + n(o.qty) + ' ' + esc(r.unit) + '</li>'; }).join('') + '</ul>' : '') +
      '<div class="rc-note">Counted ' + n(r.stockCounted) + ' on ' + nice((DATA.fc.model.stock[r.id] || {}).asOf) + (ro.exp && ro.exp !== ro.act ? ' · runs out ' + nice(ro.exp) + ' if deliveries arrive' : '') + (x.orderVia ? ' · ordered via ' + esc(x.orderVia) : '') + '</div></div>';
  }
  function rowList(title, sub, rows) { return head(title, sub) + '<div class="rc-list">' + rows.join('') + '</div>'; }
  function orderHTML() {
    var lst = DATA.fc.results.filter(function (r) { return r.status === 'order' || r.status === 'soon'; }).sort(function (a, b) { return (a.orderBy || '0') < (b.orderBy || '0') ? -1 : 1; });
    var SUBN = { irani: 1, citric: 1 }; lst = lst.filter(function (r) { return !(SUBN[r.id] && nowOf(r) <= 0.5); });
    if (!lst.length) return head('🛒 What to order') + '<div class="rc-empty">Nothing needs ordering right now. ✔</div>';
    return rowList('🛒 What to order', lst.length + ' materials', lst.map(function (r) { var ro = runOuts(r); return '<div class="rc-row"><i class="dot ' + stCls(r) + '"></i><div><b>' + esc(r.name) + '</b><small>runs out ' + (ro.act ? nice(ro.act) : '–') + (r.suggestedQty ? ' · order ≈ ' + n(r.suggestedQty) + ' ' + esc(r.unit) : '') + '</small></div>' + badge(r.status === 'order' ? 'Now' : 'By ' + nice(r.orderBy), stCls(r)) + '</div>'; }));
  }
  function runoutHTML() {
    var SUBN = { irani: 'UAE dates', citric: 'monohydrate' };
    var rs = DATA.fc.results.filter(function (r) { return r.active; }).map(function (r) { return { r: r, ro: runOuts(r) }; }).sort(function (a, b) { return (a.ro.act || '9') < (b.ro.act || '9') ? -1 : 1; });
    return rowList('⏳ Run-out dates', 'soonest first', rs.map(function (x) { var done = SUBN[x.r.id] && nowOf(x.r) <= 0.5; return '<div class="rc-row"><i class="dot ' + (done ? 'idle' : stCls(x.r)) + '"></i><div><b>' + esc(x.r.name) + '</b>' + (done ? '<small>finished · ' + SUBN[x.r.id] + ' used instead</small>' : x.ro.exp && x.ro.exp !== x.ro.act ? '<small>' + nice(x.ro.exp) + ' if deliveries arrive</small>' : '') + '</div>' + (done ? badge('Finished', 'idle') : badge(x.ro.act ? nice(x.ro.act) : '26 wk +', stCls(x.r))) + '</div>'; })) + '<div class="rc-note"><i class="dot bad"></i> order now <i class="dot warn"></i> order soon <i class="dot ok"></i> fine</div>';
  }
  function delivHTML(mats) {
    var oo = []; DATA.fc.results.forEach(function (r) { if (mats && mats.length && mats.indexOf(r) < 0) return; (r.openOrders || []).forEach(function (o) { if (o.eta >= DATA.today) oo.push({ r: r, o: o }); }); });
    oo.sort(function (a, b) { return a.o.eta < b.o.eta ? -1 : 1; });
    if (!oo.length) return head('🚚 Deliveries coming') + '<div class="rc-empty">No open deliveries with a date.</div>';
    return rowList('🚚 Deliveries coming', oo.length + ' expected', oo.map(function (x) { return '<div class="rc-row"><i class="dot ok"></i><div><b>' + esc(x.r.name) + '</b><small>+' + n(x.o.qty) + ' ' + esc(x.r.unit) + '</small></div>' + badge(nice(x.o.eta), '') + '</div>'; }));
  }
  function rawDayHTML(q) {
    var d1 = dayOf(q), ld = planDay(d1), L = lineOf(q), need = {}, runs = [], m = DATA.fc.model;
    ['SEC-1', 'SEC-2'].filter(function (s) { return !L || s === L; }).forEach(function (s) { (ld[s] || []).forEach(function (x) { runs.push([s, x]); var vn = x.recipe || (((m.plan && m.plan.recipeOf && m.plan.recipeOf[d1]) || {})[x.product + '|' + s]) || ((m.recDefault || {})[x.product]), vr = vn && m.variants && m.variants[x.product] && m.variants[x.product][vn], r = (vr ? vr[s] : (m.recipes[x.product] || {})[s]) || {}; Object.keys(r).forEach(function (k) { need[k] = (need[k] || 0) + (Number(r[k]) || 0) * x.batches; }); }); });
    if (!runs.length) return head('🧺 Raw materials · ' + nice(d1)) + '<div class="rc-empty">Nothing in the factory plan for this day.</div>';
    var ks = Object.keys(need).filter(function (k) { return need[k] > 0; });
    return head('🧺 Raw materials · ' + nice(d1), 'from the factory plan') + '<div class="rc-chips">' + runs.map(function (x) { return '<span class="rc-mut">' + (x[0] === 'SEC-1' ? 'L1' : 'L2') + '</span>' + chip(x[1].product, x[1].size, x[1].batches); }).join(' ') + '</div><table class="rc-t"><thead><tr><th>Material</th><th class="r">Amount</th></tr></thead><tbody>' + ks.map(function (k) { var x = m.materials.filter(function (y) { return y.id === k; })[0] || { name: k, unit: '' }, f = x.recipeFactor || 1; return '<tr><td>' + esc(x.name) + '</td><td class="r"><b>' + n(need[k] * f) + '</b> ' + esc(x.recipeUnit || x.unit) + (f !== 1 ? '<br><small class="rc-mut">' + n(need[k]) + ' ' + esc(x.unit) + '</small>' : '') + '</td></tr>'; }).join('') + '</tbody></table>';
  }
  function recipeHTML(q) {
    var m = DATA.fc.model, ps = Object.keys(PNAME).filter(function (p) { return q.indexOf(p.toLowerCase()) >= 0 || q.indexOf(PNAME[p].toLowerCase()) >= 0 || (p === 'GM' && /grenadine|دبس/.test(q)) || (p === 'LS' && /lemon/.test(q)) || (p === 'BW' && /blossom/.test(q)) || (p === 'RW' && /rose/.test(q)) || (p === 'WV' && /vinegar/.test(q)); });
    return (ps.length ? ps : ['GM']).map(function (p) { var r = m.recipes[p] || {}, ks = {}; ['SEC-1', 'SEC-2'].forEach(function (s) { Object.keys(r[s] || {}).forEach(function (k) { if (r[s][k] > 0) ks[k] = 1; }); });
      return head('📋 ' + chip(p) + ' ' + esc(PNAME[p]) + ' recipe', 'per batch') + '<table class="rc-t"><thead><tr><th>Material</th><th class="r">Line 1</th><th class="r">Line 2</th></tr></thead><tbody>' + Object.keys(ks).map(function (k) { var x = m.materials.filter(function (y) { return y.id === k; })[0] || { name: k, unit: '', recipeFactor: 1 }, f = x.recipeFactor || 1, u = esc(x.recipeUnit || x.unit); return '<tr><td>' + esc(x.name) + '</td><td class="r">' + n(((r['SEC-1'] || {})[k] || 0) * f) + ' ' + u + '</td><td class="r">' + n(((r['SEC-2'] || {})[k] || 0) * f) + ' ' + u + '</td></tr>'; }).join('') + '</tbody></table>'; }).join('');
  }
  function stopsHTML(days) {
    var from = addD(DATA.today, -days), agg = {}, tot = 0;
    DATA.acts.filter(function (a) { return a.date >= from && a.reasons; }).forEach(function (a) { String(a.reasons).split(/;\s*/).forEach(function (part) { var m = part.match(/^\s*(.+?)\s+(\d+)\s*min/i); if (!m) return; var k = m[1].trim(); k = k.charAt(0).toUpperCase() + k.slice(1); var planned = /arrangement|start-?up|cleaning|cip|changeover/i.test(k); if (planned) k = /clean|cip/i.test(k) ? 'Cleaning / CIP' : /changeover/i.test(k) ? 'Changeover' : 'Start-up & arrangement'; agg[k] = agg[k] || { min: 0, n: 0, pl: planned }; agg[k].min += +m[2]; agg[k].n++; tot += +m[2]; }); });
    var mach = Object.keys(agg).filter(function (k) { return !agg[k].pl; }).sort(function (a, b) { return agg[b].min - agg[a].min; }).slice(0, 8), pl = Object.keys(agg).filter(function (k) { return agg[k].pl; });
    if (!mach.length && !pl.length) return head('⛔ Stop reasons') + '<div class="rc-empty">No stop reasons written in the last ' + days + ' days.</div>';
    var mx = mach.length ? agg[mach[0]].min : 1, mt = mach.reduce(function (s, k) { return s + agg[k].min; }, 0);
    return head('⛔ Machine stops to fix first', 'last ' + days + ' days') + mach.map(function (k) { return '<div class="rc-bar"><span>' + esc(k) + '</span><i style="width:' + Math.max(4, agg[k].min / mx * 100) + '%"></i><b>' + n(agg[k].min) + ' min</b></div>'; }).join('') +
      '<div class="rc-sts">' + stat('Machine stops', n(mt) + ' min', 'bad') + pl.map(function (k) { return stat(k, n(agg[k].min) + ' min'); }).join('') + '</div>';
  }
  function accHTML(days) {
    var from = addD(DATA.today, -days), rows = [];
    DATA.acts.filter(function (a) { return a.date >= from && a.date < DATA.today && a.boxes > 0; }).forEach(function (a) { var p = (DATA.plans || []).filter(function (x) { return x.date === a.date && x.sec === a.sec; })[0]; if (p && p.out && p.out.boxesP50) rows.push({ d: a.date, s: a.sec, act: a.boxes, fc: p.out.boxesP50, lo: p.out.boxesP10, hi: p.out.boxesP90 }); });
    if (!rows.length) return head('🎯 Forecast accuracy') + '<div class="rc-empty">No days with both a saved forecast and an actual yet.</div>';
    var err = rows.reduce(function (s, r) { return s + Math.abs(r.act - r.fc) / r.act; }, 0) / rows.length, inR = rows.filter(function (r) { return r.act >= r.lo && r.act <= r.hi; }).length;
    rows.sort(function (a, b) { return a.d < b.d ? 1 : -1; });
    return head('🎯 Forecast accuracy', 'last ' + days + ' days · ' + rows.length + ' line-days') + '<div class="rc-big">' + Math.round((1 - err) * 100) + '%<small> accurate</small></div><div class="rc-note">' + inR + ' of ' + rows.length + ' days landed inside the forecast range</div>' +
      more('Day by day', '<table class="rc-t"><thead><tr><th>Day</th><th class="r">Actual</th><th class="r">Forecast</th><th class="r">Diff</th></tr></thead><tbody>' + rows.slice(0, 12).map(function (r) { var p = Math.round((r.act - r.fc) / r.fc * 100); return '<tr><td>' + nice(r.d) + ' · ' + (r.s === 'S1' ? 'L1' : 'L2') + '</td><td class="r">' + n(r.act) + '</td><td class="r">' + n(Math.round(r.fc)) + '</td><td class="r ' + (Math.abs(p) > 15 ? 'neg' : 'pos') + '">' + (p >= 0 ? '+' : '') + p + '%</td></tr>'; }).join('') + '</tbody></table>');
  }
  /* lab */
  function labTodayHTML(day) {
    var d = day || DATA.today, ss = LAB.ses.filter(function (s) { return s.date === d; }), sent = LAB.db[d] || {};
    var h = head('🧪 Lab · ' + nice(d)) + (Object.keys(sent).length ? '<div class="rc-chips"><span class="rc-mut">Batches sent:</span> ' + Object.keys(sent).map(function (k) { var a = k.split('|'); return chip(a[0], a[1] === 'SEC-1' ? 'L1' : a[1] === 'SEC-2' ? 'L2' : '', sent[k]); }).join(' ') + '</div>' : '');
    if (!ss.length) return h + '<div class="rc-empty">No lab sessions opened yet.</div>';
    return h + '<table class="rc-t"><thead><tr><th>Product</th><th class="r">Samples</th><th class="r">Tested</th><th>Status</th></tr></thead><tbody>' + ss.map(function (s) { var p = LAB.prod[s.productId] || { name: s.productId, tests: [] }, sm = LAB.sam.filter(function (x) { return x.sessionId === s.id; }), done = sm.filter(function (x) { return x.testedAt; }).length, bad = 0; sm.forEach(function (x) { (p.tests || []).forEach(function (t) { (sampleOuts(t, (x.results || {})[t.id]) || []).forEach(function (o) { if (o.bad) bad++; }); }); });
      return '<tr><td>' + chip(s.productId, s.section === 'SEC-1' ? 'L1' : s.section === 'SEC-2' ? 'L2' : 'lab') + '</td><td class="r">' + sm.length + '/' + (s.batches || 0) + '</td><td class="r">' + done + '</td><td>' + (bad ? badge('⚠ ' + bad + ' out', 'bad') : '') + badge(s.validated ? '✔ validated' : 'open', s.validated ? 'ok' : 'warn') + '</td></tr>'; }).join('') + '</tbody></table>';
  }
  function labProdHTML(pid) {
    var p = LAB.prod[pid]; if (!p) return '<div class="rc-empty">Unknown product.</div>';
    var ss = LAB.ses.filter(function (s) { return s.productId === pid && LAB.sam.some(function (x) { return x.sessionId === s.id; }); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 5);
    if (!ss.length) return head('🧪 ' + esc(p.name)) + '<div class="rc-empty">No lab records yet.</div>';
    var labels = [], data = ss.map(function (s) { var rng = {}, bad = 0, miss = 0; LAB.sam.filter(function (x) { return x.sessionId === s.id; }).forEach(function (x) { (p.tests || []).forEach(function (t) { var o = sampleOuts(t, (x.results || {})[t.id]); if (!o) { if (t.kind !== 'micro' && !t.optional && !x.pairOf) miss++; return; } o.forEach(function (q) { if (q.bad) bad++; if (labels.indexOf(q.label) < 0) labels.push(q.label); if (q.txt) { (rng[q.label] = rng[q.label] || { txt: {} }).txt[q.v] = 1; return; } var r = rng[q.label] = rng[q.label] || { lo: q.v, hi: q.v, dp: q.dp, bad: false }; r.lo = Math.min(r.lo, q.v); r.hi = Math.max(r.hi, q.v); if (q.bad) r.bad = true; }); }); }); return { s: s, rng: rng, bad: bad, miss: miss }; });
    labels = labels.filter(function (l) { return !/^Acidity (mono|anh)/i.test(l) || !labels.some(function (x) { return /^Corrected/.test(x); }); }).slice(0, 6);
    var f = function (r) { if (!r) return '<span class="rc-mut">–</span>'; if (r.txt) return Object.keys(r.txt).map(function (t) { return /accept/i.test(t) ? '✔' : esc(t); }).join(' '); var o = function (v) { return Number(v).toLocaleString('en-US', { maximumFractionDigits: r.dp }); }; return '<span' + (r.bad ? ' class="neg"' : '') + '>' + (r.lo === r.hi ? o(r.lo) : o(r.lo) + '–' + o(r.hi)) + '</span>'; };
    return head('🧪 ' + esc(p.name), 'last ' + ss.length + ' sessions · ranges across the batches') + '<div class="rc-scroll"><table class="rc-t"><thead><tr><th>Day</th>' + labels.map(function (l) { return '<th class="r">' + esc(l.replace('Corrected ', 'Corr. ').replace('Taste, smell, appearance', 'Sensory')) + '</th>'; }).join('') + '<th></th></tr></thead><tbody>' + data.map(function (x) { return '<tr><td>' + nice(x.s.date) + '<br><small class="rc-mut">' + (x.s.section === 'SEC-1' ? 'L1' : x.s.section === 'SEC-2' ? 'L2' : 'lab') + '</small></td>' + labels.map(function (l) { return '<td class="r">' + f(x.rng[l]) + '</td>'; }).join('') + '<td>' + (x.bad ? badge('⚠', 'bad') : '') + (x.miss ? badge('⏳ ' + x.miss, 'warn') : '') + (x.s.validated ? badge('✔', 'ok') : '') + '</td></tr>'; }).join('') + '</tbody></table></div><div class="rc-note">✔ validated · ⏳ results missing · ⚠ out of limits (shown in red)</div>';
  }
  function labGapsHTML() {
    var txt = labGaps(), lines = txt.split('\n').filter(function (l) { return /^•/.test(l); }), last = (txt.match(/Last checks: (.*)/) || [])[1];
    var h = head('🔎 Lab gaps', 'last 14 days');
    if (!lines.length) h += '<div class="rc-empty">No gaps. ✔</div>';
    else h += '<div class="rc-list">' + lines.map(function (l) { var m = l.replace(/^•\s*/, '').match(/^(\d+ \w+) (.+?): (.*)$/) || [0, '', l, '']; return '<div class="rc-row top"><i class="dot warn"></i><div><b>' + esc(m[1]) + ' · ' + esc(m[2]) + '</b><small>' + m[3].split(/, /).map(function (x) { return '<span class="rc-tag">' + esc(x) + '</span>'; }).join(' ') + '</small></div></div>'; }).join('') + '</div>';
    return h + (last ? '<div class="rc-note">Last checks · ' + esc(last) + '</div>' : '');
  }
  function labOutHTML(days) {
    var from = addD(DATA.today, -days), rows = [];
    LAB.sam.filter(function (x) { return (x.date || '') >= from; }).forEach(function (x) { var p = LAB.prod[x.productId]; if (!p) return; (p.tests || []).forEach(function (t) { (sampleOuts(t, (x.results || {})[t.id]) || []).forEach(function (o) { if (o.bad) rows.push({ d: x.date, p: x.productId, c: x.code, o: o }); }); }); });
    if (!rows.length) return head('⚠ Out of limits', 'last ' + days + ' days') + '<div class="rc-empty">Nothing out of limits. ✔</div>';
    return head('⚠ Out of limits', rows.length + ' results · last ' + days + ' days') + '<table class="rc-t"><thead><tr><th>Day</th><th>Sample</th><th>Result</th><th class="r">Value</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr><td>' + nice(r.d) + '</td><td>' + chip(r.p) + ' ' + esc(r.c || '') + '</td><td>' + esc(r.o.label) + '</td><td class="r neg">' + esc(fmtV(r.o)) + '<br><small class="rc-mut">limit ' + esc(r.o.lim.trim()) + '</small></td></tr>'; }).join('') + '</tbody></table>';
  }
  function labWhoHTML(days) { var t = labWho(days), rows = t.split('\n').filter(function (l) { return /^•/.test(l); }); if (!rows.length) return head('👩‍🔬 Who tested') + '<div class="rc-empty">' + esc(t) + '</div>'; var c = rows.map(function (l) { var m = l.match(/^• (.+): (\d+)$/); return [m[1], +m[2]]; }), mx = c[0][1]; return head('👩‍🔬 Samples tested', 'last ' + days + ' days') + c.map(function (x) { return '<div class="rc-bar"><span>' + esc(x[0]) + '</span><i style="width:' + Math.max(4, x[1] / mx * 100) + '%"></i><b>' + x[1] + '</b></div>'; }).join(''); }
  /* lab: one exact record (by date, line, lot, batch or sample code) */
  function labPid(q) { return (LAB.cfg.products || []).filter(function (p) { return new RegExp('(^|[^a-z])' + p.id.toLowerCase() + '(\\d|[^a-z]|$)').test(q) || q.indexOf(p.name.toLowerCase()) >= 0 || (p.id === 'GM' && /grenadine|دبس|رمان/.test(q)) || (p.id === 'LS' && /lemon|ليمون/.test(q)) || (p.id === 'BW' && /blossom|زهر/.test(q)) || (p.id === 'RW' && /rose|ورد/.test(q)) || (p.id === 'WV' && /vinegar|خل/.test(q)) || (p.id === 'WTR' && /\bwater\b|مياه|مي\b/.test(q) && !/rose|blossom/.test(q)) || (p.id === 'HSW' && /hand swab/.test(q)) || (p.id === 'SSW' && /surface swab/.test(q)); })[0] || null; }
  function labFind(q) {
    var f = { pid: null, date: null, sec: lineOf(q), batch: null, code: null }, p = labPid(q); if (p) f.pid = p.id;
    var lot = q.match(/\b(2\d)(\d{3})\b/); if (lot) { var t = new Date(Date.UTC(2000 + +lot[1], 0, 1)); t.setUTCDate(+lot[2]); f.date = t.toISOString().slice(0, 10); }
    if (/yesterday|امس|أمس|today|اليوم|\d{1,2}\s*[\/.-]\s*\d{1,2}|\d{1,2}\s*(nov|dec|jan|feb|mar|apr|may|jun|jul|aug|sep|oct)|\b(sun|mon|tue|wed|thu|sat)/.test(q)) f.date = dayOf(q);
    var b = q.match(/batch(?:es)?\s*(?:no\.?|number|#)?\s*(\d+)/) || q.match(/\b(?:ls|gm|bw|rw|wv)\s?(\d{1,2})\b(?!\s*[\/.-]\s*\d)/); if (b) f.batch = b[1];
    return f;
  }
  function sessLabel(s) { return nice(s.date) + ' · ' + (s.section === 'SEC-1' ? 'Line 1' : s.section === 'SEC-2' ? 'Line 2' : 'Lab'); }
  function labSessions(f) { return LAB.ses.filter(function (s) { return (!f.pid || s.productId === f.pid) && (!f.date || s.date === f.date) && (!f.sec || s.section === f.sec); }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : a.section < b.section ? -1 : 1; }); }
  function sampleVal(p, x) { var o = {}; (p.tests || []).forEach(function (t) { (sampleOuts(t, (x.results || {})[t.id]) || []).forEach(function (q) { o[q.label] = q; }); }); return o; }
  function labSessionHTML(id, batch) {
    var s = LAB.ses.filter(function (x) { return x.id === id; })[0]; if (!s) return '<div class="rc-empty">Record not found.</div>';
    var p = LAB.prod[s.productId] || { name: s.productId, tests: [] }, sm = LAB.sam.filter(function (x) { return x.sessionId === s.id; }).sort(function (a, b) { return (a.n || 0) - (b.n || 0); });
    if (batch) { var one = sm.filter(function (x) { return String(x.batch) === String(batch) || String(x.n) === String(batch) || (x.code || '').toLowerCase() === (s.productId + batch).toLowerCase() || (x.code || '').indexOf(batch + '') >= 0 && /\+/.test(x.code || ''); }); if (one.length) return sampleCardHTML(p, s, one[0]); }
    var labels = []; sm.forEach(function (x) { Object.keys(sampleVal(p, x)).forEach(function (l) { if (labels.indexOf(l) < 0) labels.push(l); }); });
    labels = labels.filter(function (l) { return !/^Acidity (mono|anh)/i.test(l) || !labels.some(function (x) { return /^Corrected/.test(x); }); });
    var h = head('🧪 ' + chip(s.productId) + ' ' + esc(p.name), sessLabel(s) + (s.lot ? ' · lot ' + esc(s.lot) : '') + (s.prod ? ' · P ' + nice(s.prod) : '') + (s.exp ? ' · E ' + nice(s.exp) : ''));
    h += '<div class="rc-chips">' + badge(sm.length + ' of ' + (s.batches || 0) + ' samples', sm.length >= (s.batches || 0) ? 'ok' : 'warn') + badge(s.validated ? '✔ Validated' + (s.validated.by && LAB.people[s.validated.by] ? ' by ' + esc(LAB.people[s.validated.by]) : '') : 'Not validated', s.validated ? 'ok' : 'warn') + '</div>';
    if (!sm.length) return h + '<div class="rc-empty">No samples in this record.</div>';
    h += '<div class="rc-scroll"><table class="rc-t"><thead><tr><th>Sample</th>' + labels.map(function (l) { return '<th class="r">' + esc(l.replace('Corrected ', 'Corr. ').replace('Taste, smell, appearance', 'Sensory')) + '</th>'; }).join('') + '</tr></thead><tbody>' + sm.map(function (x) { var v = sampleVal(p, x); return '<tr><td><b>' + esc(x.code || ('#' + x.n)) + '</b>' + (x.pairOf ? '<br><small class="rc-mut">micro pair</small>' : '') + '</td>' + labels.map(function (l) { var o = v[l]; return '<td class="r' + (o && o.bad ? ' neg' : '') + '">' + (o ? (o.txt ? (/accept/i.test(o.v) ? '✔' : esc(o.v)) : esc(Number(o.v).toLocaleString('en-US', { maximumFractionDigits: o.dp }))) : '<span class="rc-mut">–</span>') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
    var lim = []; (p.tests || []).forEach(function (t) { (t.outputs || []).forEach(function (o) { if ((o.min !== '' && o.min != null) || (o.max !== '' && o.max != null)) lim.push(esc(o.label) + ' ' + (o.min !== '' && o.min != null ? '≥' + o.min : '') + (o.max !== '' && o.max != null ? ' ≤' + o.max : '') + (o.unit ? ' ' + esc(o.unit) : '')); }); });
    var notes = []; sm.forEach(function (x) { (x.notes || []).forEach(function (nn) { notes.push('<li><b>' + esc(x.code || '') + ':</b> ' + esc(nn.text) + '</li>'); }); });
    return h + (lim.length ? '<div class="rc-note">Limits: ' + lim.join(' · ') + '</div>' : '') + more('Notes (' + notes.length + ')', notes.length ? '<ul class="rc-ul">' + notes.join('') + '</ul>' : '');
  }
  function sampleCardHTML(p, s, x) {
    var h = head('🧪 ' + chip(s.productId) + ' Sample ' + esc(x.code || x.n), sessLabel(s) + (s.lot ? ' · lot ' + esc(s.lot) : ''));
    h += '<table class="rc-t"><tbody>' + (p.tests || []).map(function (t) { var o = sampleOuts(t, (x.results || {})[t.id]); var r = (x.results || {})[t.id]; return '<tr><td>' + esc(t.name) + '</td><td class="r">' + (o ? o.map(function (q) { return '<span' + (q.bad ? ' class="neg"' : '') + '>' + esc(q.txt ? q.v : Number(q.v).toLocaleString('en-US', { maximumFractionDigits: q.dp }) + (q.unit ? ' ' + q.unit : '')) + '</span>' + (o.length > 1 ? ' <small class="rc-mut">' + esc(q.label) + '</small>' : ''); }).join('<br>') : '<span class="rc-mut">' + (x.pairOf && t.id !== 't01' ? 'on the paired sample' : t.kind === 'micro' && addD(s.date, t.incubDays || 0) >= DATA.today ? 'incubating' : 'not entered') + '</span>') + (r && r.by && LAB.people[r.by] ? '<br><small class="rc-mut">by ' + esc(LAB.people[r.by]) + '</small>' : '') + '</td></tr>'; }).join('') + '</tbody></table>';
    return h + '<div class="rc-note">' + (x.takenBy ? 'Taken by ' + esc(LAB.people[x.takenBy] || '') + ' · ' : '') + (x.testedBy ? 'tested by ' + esc(LAB.people[x.testedBy] || '') : 'not marked as tested') + '</div>' + ((x.notes || []).length ? more('Notes', '<ul class="rc-ul">' + x.notes.map(function (nn) { return '<li>' + esc(nn.text) + '</li>'; }).join('') + '</ul>') : '');
  }
  function labRecord(q) {
    var f = labFind(q), ss = labSessions(f);
    if (!ss.length) { var near = labSessions({ pid: f.pid, date: null, sec: f.sec }).slice(0, 6); return { h: head('🧪 No record found') + '<div class="rc-empty">No lab record ' + (f.pid ? 'for ' + esc((LAB.prod[f.pid] || {}).name || f.pid) + ' ' : '') + (f.date ? 'on ' + nice(f.date) : '') + (f.sec ? ' ' + secName(f.sec) : '') + '.' + (near.length ? ' Recent ones:' : '') + '</div>', o: near.map(function (s) { return [s.productId + ' · ' + sessLabel(s), 'ls:' + s.id]; }).concat([['🧪 Lab', 'lab'], HOME]) }; }
    if (ss.length === 1 || (f.batch && f.pid)) return { h: labSessionHTML(ss[0].id, f.batch), o: sessOpts(ss[0]) };
    if (!f.pid && f.date) return { h: labTodayHTML(f.date), o: ss.map(function (s) { return [s.productId + ' · ' + (s.section === 'SEC-1' ? 'L1' : s.section === 'SEC-2' ? 'L2' : 'lab'), 'ls:' + s.id]; }).concat([HOME]) };
    return { h: f.date ? ss.map(function (s) { return labSessionHTML(s.id); }).join('') : labProdHTML(f.pid), o: ss.slice(0, 6).map(function (s) { return [sessLabel(s), 'ls:' + s.id]; }).concat([HOME]) };
  }
  function sessOpts(s) { var sm = LAB.sam.filter(function (x) { return x.sessionId === s.id && !x.pairOf; }).sort(function (a, b) { return (a.n || 0) - (b.n || 0); }); var o = sm.slice(0, 8).map(function (x) { return ['Sample ' + (x.code || x.n), 'lsm:' + x.id]; }); var other = labSessions({ pid: s.productId }).filter(function (x) { return x.id !== s.id; }).slice(0, 3).map(function (x) { return [sessLabel(x), 'ls:' + x.id]; }); return o.concat(other, [['🧪 Lab', 'lab'], HOME]); }
  /* route a typed or tapped question to a rich card (or null) */
  function rich(q0) {
    var q = q0.toLowerCase(), mats = findMats(q), has = function (re) { return re.test(q); };
    if (has(/\blot\b|لوت/)) return null;
    if (has(/produc|made|carton|ctn|boxes|box\b|stop|stoppage|downtime|filled|what happened|انتجنا|أنتجنا|كراتين|كرتون|توقف|عملنا/) && !has(/plan|will|next|tomorrow|going to|خطة|بكرا|غدا/)) return has(/week|اسبوع|أسبوع/) ? prodWeekHTML(q) : prodDayHTML(q);
    if (has(/recipe|وصفة|وصفه/)) return recipeHTML(q);
    if (has(/prepare|preparation|raw material.*(for|on|today|tomorrow)|materials? (for|on)|نحضر|تحضير/) && !mats.length) return rawDayHTML(q);
    if (has(/plan|line\s*[12]|running|run on|what.*(make|made)|خطة|ننتج|خط/) && !mats.length) return planHTML(q);
    if (has(/deliver|arriv|coming|incoming|شحن|وصول|طلبية/) && !has(/should|need to|what to order|نطلب/)) return delivHTML(mats);
    if (has(/what.*order|should.*order|need to order|order now|buy|نطلب|اطلب/) && !mats.length) return orderHTML();
    if (mats.length) return mats.map(matHTML).join('');
    return null;
  }
  async function run(act) {
    if (plug() && act.indexOf('x:') === 0) { var pr = await plug().run(act.slice(2)); return { t: pr.t || '', h: pr.h, o: (pr.o || []).concat([HOME]) }; }
    if (plug() && (act === 'menu' || act === 'help')) return NODES[act]();
    await context();
    if (onLab && !/^(l:|lp:|ls:|lsm:|lab$|lprod$|menu$|help$)/.test(act)) return { t: 'Here in the lab I can help with lab records. Production and stock are on the production pages.', o: menu() };
    if (NODES[act]) { if (/^(lab|lprod)$/.test(act) && labAllowed()) await labLoad(); return NODES[act](); }
    var k = act.slice(0, act.indexOf(':')), v = act.slice(act.indexOf(':') + 1), t = null, h = null;
    if (k === 'q') { h = rich(v); if (!h) t = localAnswer(v); }
    else if (k === 'm') { var r = DATA.fc.results.filter(function (x) { return x.id === v; })[0]; h = r ? matHTML(r) : null; }
    else if (k === 'f') h = v === 'today' ? forecastHTML() : v === 'month' ? monthHTML() : v === 'stops' ? stopsHTML(30) : v === 'acc' ? accHTML(21) : runoutHTML();
    else if (k === 'ls' || k === 'lsm') { if (!labAllowed()) return NODES.lab(); await labLoad(); if (k === 'ls') { var ss0 = LAB.ses.filter(function (x) { return x.id === v; })[0]; return { h: labSessionHTML(v), o: ss0 ? sessOpts(ss0) : [HOME] }; } var x0 = LAB.sam.filter(function (x) { return x.id === v; })[0], s0 = x0 && LAB.ses.filter(function (x) { return x.id === x0.sessionId; })[0]; return { h: x0 && s0 ? sampleCardHTML(LAB.prod[s0.productId] || { tests: [] }, s0, x0) : 'Not found', o: s0 ? sessOpts(s0) : [HOME] }; }
    else if (k === 'lp') { if (!labAllowed()) return NODES.lab(); await labLoad(); return { h: labProdHTML(v), o: labSessions({ pid: v }).slice(0, 6).map(function (s) { return [sessLabel(s), 'ls:' + s.id]; }).concat([['Another product…', 'lprod'], HOME]) }; }
    else if (k === 'l' || k === 'lp') { if (!labAllowed()) return NODES.lab(); await labLoad(); h = k === 'lp' ? labProdHTML(v) : v === 'today' ? labTodayHTML() : v === 'yday' ? labTodayHTML(prevWork(DATA.today)) : v === 'gaps' ? labGapsHTML() : v === 'out' ? labOutHTML(14) : labWhoHTML(7); }
    else if (k === 'r') t = await research();
    return { t: t || (h ? '' : 'Nothing to show for that yet.'), h: h, o: follow(act) };
  }
  function prevWork(d) { var x = addD(d, -1); if (wd(x) === 5) x = addD(x, -1); return x; }
  /* ---------- conversation: small talk, typos, follow-ups ---------- */
  var MEM = { last: null };
  var VOCAB = ['produce', 'produced', 'production', 'yesterday', 'tomorrow', 'today', 'order', 'deliveries', 'delivery', 'coming', 'sugar', 'salt', 'citric', 'iraqi', 'irani', 'caramel', 'pomegranate', 'sorbate', 'acetic', 'turbid', 'recipe', 'plan', 'lab', 'stoppage', 'stoppages', 'cartons', 'materials', 'material', 'section', 'line', 'week', 'month', 'forecast', 'results', 'missing', 'grenadine', 'lemon', 'blossom', 'vinegar', 'water', 'research', 'stock', 'runs', 'when', 'what', 'should', 'prepare', 'raw', 'accuracy', 'reasons'];
  function lev(a, b) { var m = a.length, n2 = b.length, d = []; for (var i = 0; i <= m; i++) { d[i] = [i]; } for (var j = 1; j <= n2; j++) d[0][j] = j; for (i = 1; i <= m; i++) for (j = 1; j <= n2; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n2]; }
  function fixTypos(q) { return q.replace(/[a-z]{4,}/g, function (w) { if (VOCAB.indexOf(w) >= 0) return w; var best = null, bd = 9; VOCAB.forEach(function (v) { if (Math.abs(v.length - w.length) > 2) return; var dd = lev(w, v); if (dd < bd) { bd = dd; best = v; } }); return best && bd <= (w.length >= 7 ? 2 : 1) ? best : w; }); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function first() { return (((A.profile || {}).full_name || '').split(' ')[0]) || ''; }
  function smalltalk(q, ar) {
    var nm = first(), h = new Date().getHours(), tod = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    if (/^(hi|hello|hey|hii+|yo|salam|salaam|good (morning|afternoon|evening)|morning)\b|^(مرحبا|السلام|هلا|اهلا|أهلا|صباح|مساء)/.test(q)) return { t: ar ? 'أهلا ' + nm + '! 👋 كيف فيني ساعدك اليوم؟' : pick([tod + ', ' + nm + '! 👋 What do you want to know today?', 'Hello ' + nm + '! 😊 What can I check for you?', 'Hi ' + nm + '! Ready when you are. Pick a topic or just ask.']), o: menu() };
    if (/how are you|how r u|how's it going|كيفك|كيف حالك|شو الاخبار/.test(q)) return { t: ar ? 'تمام الحمدلله! وانت؟ شو بدك تعرف اليوم؟' : pick(['All good, thanks for asking! 😊 How about you? What shall we look at?', 'Doing great, the numbers are fresh. What do you need?']), o: menu() };
    if (/^(thanks|thank you|thx|ty|great|perfect|nice|good job|bravo|awesome|cool|ok(ay)?|شكرا|يسلمو|تسلم|ممتاز)\b/.test(q)) return { t: ar ? 'العفو! 🙏 بدك شي تاني؟' : pick(['You\'re welcome! 🙌 Anything else?', 'Anytime! Want to check something else?', 'Glad it helps. What next?']), o: [HOME] };
    if (/who are you|what are you|your name|شو اسمك|مين انت/.test(q)) return { t: 'I\'m Ask ATIC, the website\'s own assistant. I read the same numbers as the pages (' + (onLab ? 'the lab records' : 'stock, forecast, factory plan, Line Planner, recipes' + (labAllowed() ? ', the lab' : '')) + ') and answer instantly, for free, without sending anything outside.', o: menu() };
    if (/what can you do|help|what can i ask|options|ساعدني|شو بتعرف/.test(q)) return NODES.help();
    if (/^(bye|goodbye|see you|later|باي|مع السلامة)/.test(q)) return { t: pick(['Bye ' + nm + '! 👋', 'See you, ' + nm + '!', 'Take care! I\'m here whenever you need me.']), o: null };
    return null;
  }
  function followUp(q) {
    if (!MEM.last || q.split(/\s+/).length > 6 || !/^(and|what about|how about|same for|also|و|وال|طيب)/.test(q) && !/^(line|section|tomorrow|yesterday|today|next week|this week)\b/.test(q)) return null;
    var last = MEM.last, rest = q.replace(/^(and|what about|how about|same for|also|طيب|و)\s*/, '');
    if (DATA && findMats(rest).length && /run|stock|order|use|now|have|deliver|much/.test(last)) return rest + ' stock';
    var out = last;
    var ln = rest.match(/(line|section|sec)\s*[12]/); if (ln) out = out.replace(/(line|section|sec)\s*[12]/g, '').trim() + ' ' + ln[0];
    var dy = rest.match(/today|tomorrow|yesterday|next week|this week|last week|\d{1,2}\s*[\/.-]\s*\d{1,2}/); if (dy) out = out.replace(/today|tomorrow|yesterday|next week|this week|last week|\d{1,2}\s*[\/.-]\s*\d{1,2}/g, '').trim() + ' ' + dy[0];
    if (LAB && /lab|results/.test(last)) { var pp = (LAB.cfg.products || []).filter(function (p) { return rest.indexOf(p.id.toLowerCase()) >= 0 || rest.indexOf(p.name.toLowerCase().split(' ')[0]) >= 0; })[0]; if (pp) out = 'lab ' + pp.id.toLowerCase() + ' results'; }
    return out !== last || ln || dy ? out : null;
  }
  async function typed(q0) {
    if (plug()) { var st0 = q0.toLowerCase().trim().split(/\s+/).length <= 5 ? smalltalk(q0.toLowerCase().trim().replace(/[?!.،]+$/, ''), /[؀-ۿ]/.test(q0)) : null; if (st0) return st0; var pa = await plug().ask(q0); if (pa) return { t: pa.t || '', h: pa.h, o: (pa.o || []).concat([HOME]) }; return { t: 'I didn\'t catch that. Tap one of these, or ask like the examples in "What can I ask?":', o: menu() }; }
    await context();
    var raw = q0.toLowerCase().trim().replace(/[?!.،]+$/, ''), ar = /[؀-ۿ]/.test(q0);
    var greet = /^(hi|hello|hey|salam|good (morning|afternoon|evening)|مرحبا|هلا|اهلا)[\s,!]+/;
    if (raw.split(/\s+/).length > 3 && greet.test(raw)) raw = raw.replace(greet, '').replace(/^(claude|atic|ask atic)[\s,]*/, '');
    var st = raw.split(/\s+/).length <= 5 ? smalltalk(raw, ar) : null; if (st) return st;
    var q = fixTypos(raw), fu = followUp(q); if (fu) q = fu;
    if (q !== raw) q0 = q;
    MEM.last = q;
    if (onLab) { if (!labAllowed()) return { t: 'Not available here.', o: null }; if (!/\blab\b|مختبر/.test(q)) q = 'lab ' + q; }
    if (/\blab\b|مختبر|sample|عينة|results?\b|out of (spec|limit)|validat|\b(ls|gm|bw|rw|wv)\d{1,2}\b/.test(q)) {
      if (!labAllowed()) return { t: 'The lab topics are for the doctor and the admins.', o: menu() };
      await labLoad();
      var pid = labPid(q), lf = labFind(q);
      if (/gap|missing|pending|overdue|ناقص/.test(q)) return run('l:gaps');
      if (/out of|limit|spec|fail|bad/.test(q)) return run('l:out');
      if (/who|tested by/.test(q)) return run('l:who');
      if (lf.date || lf.batch || /\b2\d{4}\b/.test(q)) return labRecord(q);
      if (pid) return run('lp:' + pid.id);
      if (/yesterday|امس/.test(q)) return run('l:yday');
      if (/today|now|اليوم/.test(q) || q === 'lab') return run('l:today');
      return { t: onLab ? 'I didn\'t catch that. Here is what I can show you in the lab:' : 'Here is what I can show you about the lab:', o: NODES.lab().o };
    }
    if (/research|trial|experiment|بحث/.test(q)) return run('r:list');
    if (/forecast/.test(q) && /today|اليوم/.test(q)) return run('f:today');
    if (/stop reason|top stop|why.*stop|most stop/.test(q)) return run('f:stops');
    if (/accura|how good|forecast vs/.test(q)) return run('f:acc');
    if (/month|شهر/.test(q) && /produc|carton|كرتون/.test(q)) return run('f:month');
    if (/run.?out|ينفذ|يخلص/.test(q) && !findMats(q).length) return run('f:runout');
    var rh = rich(q0); if (rh) return { h: rh, o: follow('q:' + q) };
    var a = localAnswer(q0);
    if (a) return { t: a, o: follow('q:' + q) };
    /* not matched: never a dead end, show the closest topics */
    var guess = /produc|carton|line|stop|كرتون|انتاج/.test(q) ? 'prod' : /order|stock|material|مواد|طلب/.test(q) ? 'mat' : /plan|خطة/.test(q) ? 'plan' : 'menu';
    var nd = NODES[guess]();
    return { t: 'I don\'t have an exact answer for that, but here is what I can show you. Tap one:', o: nd.o };
  }

  /* ---------- the chat window ---------- */
  var css = '.asst-btn{position:fixed;left:18px;bottom:18px;z-index:60;border:0;border-radius:999px;padding:12px 18px;font:600 15px var(--f-body);color:#fff;background:linear-gradient(135deg,#18374B,#2B79A8);box-shadow:0 10px 24px rgba(20,38,58,.3);display:inline-flex;align-items:center;gap:8px;text-decoration:none;letter-spacing:.08em;cursor:pointer}' +
    '.asst{position:fixed;left:18px;bottom:76px;z-index:61;width:min(480px,calc(100vw - 36px));height:min(640px,calc(100vh - 110px));background:var(--surface);color:var(--ink);border:1px solid var(--line);border-radius:18px;box-shadow:0 24px 60px rgba(0,0,0,.25);display:flex;flex-direction:column;overflow:hidden}' +
    '.asst header{padding:12px 14px;background:linear-gradient(135deg,#18374B,#2a7a5b);color:#fff;display:flex;justify-content:space-between;align-items:center}.asst header b{font:600 15px var(--f-display)}.asst header button{background:none;border:0;color:#fff;font-size:20px;cursor:pointer;margin-left:6px}' +
    '.asst .log{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}.asst .log>*{flex:none}.asst.big{width:min(820px,calc(100vw - 36px));height:calc(100vh - 100px)}.asst .m{max-width:90%;padding:9px 12px;border-radius:14px;font-size:14px;line-height:1.45;white-space:pre-wrap}.asst .u{align-self:flex-end;background:var(--brand);color:var(--brand-ink)}.asst .a{align-self:flex-start;background:var(--surface-2)}.asst .e{align-self:flex-start;background:var(--red-soft);color:var(--red)}' +
    '.asst .opts{display:flex;flex-wrap:wrap;gap:6px;align-self:flex-start;max-width:96%}.asst .opts button{border:1px solid var(--line);background:var(--surface);border-radius:999px;padding:6px 11px;font-size:13px;cursor:pointer;color:var(--ink)}.asst .opts button:hover{border-color:var(--brand);color:var(--brand)}.asst .opts.old button{opacity:.55}' +
    '.asst form{display:flex;gap:8px;padding:10px;border-top:1px solid var(--line)}.asst input{flex:1;padding:10px 12px;border:1px solid var(--line);border-radius:12px;background:var(--bg);color:var(--ink);font:15px var(--f-body)}.asst form button{border:0;border-radius:12px;padding:0 16px;background:var(--brand);color:var(--brand-ink);font-weight:600;cursor:pointer}' +
    '.asst .m.rc{max-width:100%;width:100%;white-space:normal;font-size:14.5px;background:var(--surface);border:1px solid var(--line);padding:10px 12px}' +
    '.rc-h{font:600 15px var(--f-display);margin-bottom:6px;display:flex;flex-direction:column}.rc-h small{font:400 12px var(--f-body);color:var(--muted);margin-top:1px}' +
    '.rc-chip{display:inline-flex;align-items:center;gap:4px;border-radius:8px;padding:2px 7px;margin:2px 3px 2px 0;font-size:12.5px;background:color-mix(in srgb,var(--c) 12%,transparent);color:var(--c);border:1px solid color-mix(in srgb,var(--c) 30%,transparent);white-space:nowrap}.rc-chip i{font-style:normal;font-weight:600;color:var(--ink);opacity:.85}' +
    '.rc-t{width:100%;border-collapse:collapse;font-size:13px;margin:4px 0}.rc-t th{font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);text-align:left;padding:4px 6px;border-bottom:1px solid var(--line)}.rc-t td{padding:6px;border-bottom:1px solid var(--line);vertical-align:top}.rc-t tr:last-child td{border-bottom:0}.rc-t .r{text-align:right;white-space:nowrap}.rc-t tr.today td{background:var(--gold-soft)}.rc-t tr.off td{color:var(--muted);background:var(--surface-2);font-size:12px}' +
    '.rc-card{border:1px solid var(--line);border-radius:12px;padding:10px;margin:8px 0;background:var(--bg)}.rc-ch{display:flex;justify-content:space-between;align-items:center;gap:6px;font-weight:600;font-size:13.5px;flex-wrap:wrap}' +
    '.rc-big{font:600 26px var(--f-display);margin:4px 0 2px;line-height:1.1}.rc-big small{font:500 13px var(--f-body);color:var(--muted)}' +
    '.rc-sts{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:6px;margin-top:8px}.rc-st{background:var(--surface-2);border-radius:9px;padding:6px 8px}.rc-st span{display:block;font-size:11px;color:var(--muted)}.rc-st b{font-size:13.5px}.rc-st.bad b{color:var(--red)}.rc-st.warn b{color:var(--amber)}.rc-st.ok b{color:var(--green)}' +
    '.rc-b{display:inline-block;font-size:11.5px;font-weight:600;border-radius:999px;padding:2px 9px;margin:2px 4px 2px 0;background:var(--surface-2);color:var(--ink)}.rc-b.ok{background:var(--green-soft);color:var(--green)}.rc-b.bad{background:var(--red-soft);color:var(--red)}.rc-b.warn{background:var(--amber-soft);color:var(--amber)}.rc-b.idle{background:var(--idle-soft);color:var(--idle)}' +
    '.rc-list{display:flex;flex-direction:column}.rc-row{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--line)}.rc-row:last-child{border-bottom:0}.rc-row.top{align-items:flex-start}.rc-row>div{flex:1;min-width:0}.rc-row b{font-size:13.5px}.rc-row small{display:block;color:var(--muted);font-size:12px}' +
    '.dot{display:inline-block;width:9px;height:9px;border-radius:50%;flex:none;margin-right:3px}.dot.bad{background:var(--red)}.dot.warn{background:var(--amber)}.dot.ok{background:var(--green)}.dot.idle{background:var(--idle)}' +
    '.rc-bar{display:grid;grid-template-columns:minmax(90px,40%) 1fr auto;gap:8px;align-items:center;font-size:12.5px;margin:5px 0}.rc-bar i{height:9px;border-radius:5px;background:var(--brand);display:block}.rc-bar b{font-size:12.5px;white-space:nowrap}' +
    '.rc-note{font-size:11.5px;color:var(--muted);margin-top:6px}.rc-mut{color:var(--muted);font-size:12px}.rc-empty{color:var(--muted);font-size:13.5px;padding:6px 0}.rc-chips{margin:4px 0 6px}.rc-sub{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);margin:8px 0 2px}' +
    '.rc-more{margin-top:8px;font-size:13px}.rc-more summary{cursor:pointer;color:var(--brand);font-weight:600;font-size:12.5px}.rc-ul{margin:4px 0;padding-left:18px}.rc-ul li{margin:2px 0}.rc-p{margin:4px 0;font-size:12.5px;line-height:1.45}.rc-tag{display:inline-block;background:var(--amber-soft);color:var(--amber);border-radius:6px;padding:0 6px;margin:2px 2px 0 0;font-size:11.5px}' +
    '.rc-t td .rc-chip{display:flex;width:max-content;margin:2px 0}.rc-t td{min-width:0}.asst .m.rc{overflow:visible}.rc-t{table-layout:auto}' +
    '.rc .neg{color:var(--red);font-weight:600}.rc .pos{color:var(--green)}.rc-scroll{overflow-x:auto}' +
    '.asst-call{left:152px;text-decoration:none;background:linear-gradient(135deg,#06222a,#0b6b74)}@media print{.asst,.asst-btn{display:none!important}}';
  var LOG = [];
  /* the hologram page (brain.html) uses this answer engine until the real brain is connected (12 Dec 2026) */
  window.ATIC_ASK_TYPED = typed;
  window.ATIC_ASK_CONTEXT = context; /* the whole-system summary her brain reads */
  /* ---------- her tools (12 Dec 2026): the AI assistant asks for exactly the data she needs, with full history ---------- */
  var TOOL_DEFS = [
    ['get_full_report', 'FULL REPORT of one day or one lot (factory only, no sales): production per section with P/E groups, batches (opening, prepared, closing, used), raw materials used in kg, packaging used, stoppages, trucks loaded or planned, receipts, lab results, and for a lot the warehouse stock and destinations. Use it whenever the person asks for a full report / everything about a day or a lot.', { date: 'YYYY-MM-DD (optional: for a day report)', lot: 'optional: lot number, e.g. 26346, 26350-A or 26350-Q (for a lot report)' }],
    ['get_packaging', 'Packaging materials (bottles, caps, labels, cartons, shrink, sleeves...): stock now in pieces, use per production day, days left, lead time, what is on order, and the status: ORDER NOW / ORDER SOON / ON ORDER / OK. Use for packaging shortage, what to order, \"are we short on packaging\".', { name: 'optional: one item or group, e.g. labels, caps, GM 750' }],
    ['get_day', 'Everything about ONE day in one call: what was produced (actuals), the plan, trucks loaded or planned that day, lab tests and receipts. Use for \"today\", \"yesterday\", \"what happened on 10 Dec\".', { date: 'YYYY-MM-DD' }],
    ['get_history', 'Her long memory: the WHOLE history of the factory since the first record, month by month: production (days, cartons and batches per product), loadings (cartons per destination), lab (sessions, samples, out-of-limit results per product) and receipts. Use it for trends, totals, comparisons between months, records, "ever", "since", "last year".', {}],
    ['get_overview', 'Raw materials now (stock, use per day, run-out dates, what to order), the factory plan, recipes, Line Planner actuals of the last 3 weeks and open purchase orders. Start here for general questions.', {}],
    ['get_production', 'What was really produced (Line Planner actuals) between two dates: per day and line: product, size, cartons, batches, filling and stop minutes, lot, notes.', { from: 'YYYY-MM-DD (optional: leave out for the whole history)', to: 'YYYY-MM-DD (optional: leave out for up to today)' }],
    ['get_factory_plan', 'The factory plan per day and line (product, size, batches) between two dates, and the Line Planner forecasts saved for those days.', { from: 'YYYY-MM-DD (optional: leave out for the whole history)', to: 'YYYY-MM-DD (optional: leave out for up to today)' }],
    ['suggest_plan', 'Builds the most efficient factory plan for products the user wants to make (e.g. "I have blossom 750 and 300, rose and GM: best plan?"). Uses the real speed of each product on each line (cartons a day from the Line Planner), puts each product on the line where it is fastest, balances the two lines so they finish together, orders runs (same product sizes together, lighter before darker), and says why. Give each product with its size and, if known, cartons.', { items: 'list like "BW 750ml 3000; BW 300ml 2000; RW 750ml; GM 750ml 6000" (codes GM, RW, BW, LS, WV, FC; cartons optional)', start: 'YYYY-MM-DD (optional: first day, default tomorrow)' }],
    ['review_plan', 'Checks the saved factory plan and recommends improvements: which product should start first on each line and why, products on their slower line, a line with two products while the other is empty, the order on changeover days, and empty days.', {}],
    ['get_finished_goods', 'Finished goods in the warehouse now, by product, size and lot, with production and expiry dates and destinations (DN).', {}],
    ['get_loadings', 'Loadings / trucks / containers (delivery notes, DN): date, destination, status (loaded or planned), cartons, pallets and items, between two dates.', { from: 'YYYY-MM-DD (optional: leave out for the whole history)', to: 'YYYY-MM-DD (optional: leave out for up to today)' }],
    ['get_lab', 'Lab quality-control results between two dates: sessions and samples with every test result and whether it is out of limits. Optional product (e.g. GM, LS, water) to filter.', { from: 'YYYY-MM-DD (optional: leave out for the whole history)', to: 'YYYY-MM-DD (optional: leave out for up to today)', product: 'optional text' }],
    ['get_lab_specs', 'Lab specifications: every product the lab tests, its tests and the limits (min / max) of each result. Use for "what is the limit of pH for GM", "which tests do we do on water".', { product: 'optional product name or id' }],
    ['get_lab_stock', 'Lab stock (apparatus, reagents and media, equipment): quantity, place, expiry date, and which items are EXPIRED, expiring within 90 days, finished, or hazardous.', { filter: 'optional: expired, soon, out, hazard, or a name to search' }],
    ['get_receipts', 'Materials received (raw materials and packaging) between two dates, and purchase orders.', { from: 'YYYY-MM-DD (optional: leave out for the whole history)', to: 'YYYY-MM-DD (optional: leave out for up to today)' }],
    ['get_material', 'One raw material in detail: stock, counts, daily use and closing stock day by day, deliveries, run-out date.', { name: 'material name, e.g. sugar' }],
    ['get_trucks_to_send', 'TRUCKS STILL TO SEND for sales: how many trucks are still pending / to send / to load for the sales orders NOT INVOICED yet, in total and per client, with what goes on each truck. Use this for every question about trucks pending, trucks to send, trucks remaining for sales or for a client. (get_loadings is only for trucks already planned in Finished goods with a DN, or loaded.)', { client: 'client name (optional)', question: 'the user question (optional)' }],
    ['get_pending_orders', 'Pending sales orders: confirmed orders (SO numbers) with cartons NOT INVOICED yet, from the Pending orders report: client, order date, each product with cartons ordered, invoiced and still to invoice, and the value still to invoice. Only for people allowed to see sales.', { client: 'optional client name', question: 'the person\'s question' }],
    ['get_sales', 'Sales (invoices and sales support = credit notes, before VAT, by invoice date): totals, totals by client, and every document. Filter by client and type. Only for people allowed to see sales.', { client: 'optional: client name, e.g. Abudawood, Lebanese Fruits, Gulf Technical, Kuwait Proteins', type: 'optional: invoices, sales_support or all', from: 'YYYY-MM-DD (optional: leave out for the whole history)', to: 'YYYY-MM-DD (optional: leave out for up to today)' }]
  ].map(function (t) { var props = {}, req = []; Object.keys(t[2]).forEach(function (k) { props[k] = { type: 'string', description: t[2][k] }; if (!/optional/.test(t[2][k])) req.push(k); }); return { type: 'function', function: { name: t[0], description: t[1], parameters: { type: 'object', properties: props, required: req } } }; });
  function inR(d, a) { d = String(d || '').slice(0, 10); return (!a.from || d >= a.from) && (!a.to || d <= a.to); }
  function cut(s, n) { s = String(s); return s.length > n ? s.slice(0, n) + '\n…(cut: ask for a shorter period)' : s; }
  async function docsAll() { return (await A.docs.loadAll()).data; }
  function UW(u) { return /^kg$/i.test(u) ? 'kg' : (u || 'unit') + 's (NOT kg)'; }
  function matNow(r, today, U) {
    var D = r.daily || [], y = D.filter(function (x) { return x.date < today; }).slice(-1)[0], t = D.filter(function (x) { return x.date === today; })[0];
    var nxt = D.filter(function (x) { return x.date >= today && x.use > 0; }).slice(0, 10), avg = nxt.length ? nxt.reduce(function (a, x) { return a + x.use; }, 0) / nxt.length : 0, per = r.perDay > 0 ? r.perDay : avg;
    var start = y ? y.closing : r.stockNow;
    return 'stock NOW (start of today, after all use up to yesterday) ≈ ' + Math.round(start) + ' ' + U + (t ? ' · expected at the END of today ≈ ' + Math.round(t.closing) + ' ' + U + ' (today uses ≈ ' + n(t.use) + ')' : '') + ' · uses about ' + n(per) + ' ' + U + ' per working day';
  }
  var TOOLS = {
    get_full_report: async function (a) {
      var d = await docsAll(), out = [], lot = String(a.lot || '').trim(), date = a.date || '';
      var act = (await A.planner.list('actuals')).map(function (x) { var o = x.data || {}; o.id = x.id; return o; });
      var rows = act.filter(function (o) { return lot ? String(o.lot || '').indexOf(lot) === 0 : String(o.date || o.id).slice(0, 10) === date; }).sort(function (x, y) { return x.id < y.id ? -1 : 1; });
      if (!rows.length && !date) return 'No production found for lot ' + lot + '.';
      var dates = {}; rows.forEach(function (o) { dates[String(o.date || o.id).slice(0, 10)] = 1; }); if (date) dates[date] = 1; var D = Object.keys(dates).sort();
      out.push('FULL REPORT · ' + (lot ? 'LOT ' + lot : 'DAY ' + date) + (lot ? ' · produced on ' + D.join(', ') : ''));
      /* recipes: the one in use for each product, per section */
      var R = d.recipes || {}, base = (d.baseline || {}).materials || [], KG = { iraqi: 25, uae: 25, irani: 25, sugar: 50, citric: 25, citricmono: 25, turbid: 10 };
      var mname = function (k) { var m = base.filter(function (b) { return b.id === k; })[0]; return k === 'citricmono' ? 'Citric acid monohydrate' : k === 'inv-color' ? 'Colour' : m ? m.name : k; };
      var munit = function (k) { var m = base.filter(function (b) { return b.id === k; })[0]; return k === 'citricmono' ? 'bag' : m ? (m.recipeUnit || m.unit) : 'kg'; };
      var recipeOf = function (prod, sec) { var iu = (R.inUse || {})[prod], v = iu && ((R.variants || {})[prod] || {})[iu.recipe]; var x = (v && v[sec]) || ((R.recipes || {})[prod] || {})[sec] || {}; return x; };
      var rawTot = {}, pkTot = {}, P = null;
      try { if (!window.ATICPackaging || !window.ATICPackaging.forecastData) await loadScript('js/packaging.js?v=br3'); P = await window.ATICPackaging.forecastData(A.sb); } catch (e) {}
      out.push('\n== PRODUCTION ==');
      rows.forEach(function (o) {
        var sec = o.sec || String(o.id).slice(11), S = sec === 'S2' ? 'SEC-2' : 'SEC-1';
        out.push(String(o.date || o.id).slice(0, 10) + ' · Section ' + sec.replace('S', '') + ' · lot ' + (o.lot || '') + ' · work ' + (o.workMin || '') + ' min · filling ' + (o.fillMin || '') + ' min · operational stop ' + (o.opMin == null ? '' : o.opMin) + ' · technical ' + (o.techMin == null ? '' : o.techMin) + (o.lastBox ? ' · last box ' + o.lastBox : '') + (o.speed && o.speed.ctnPerHour ? ' · ' + o.speed.ctnPerHour + ' ctn/h' : ''));
        (o.runs && o.runs.length ? o.runs : [o]).forEach(function (q) {
          /* 15 Dec 2026: a blank closing is "not known", not 0 */ var noClose = q.opening != null && q.closing == null; var used = noClose ? null : (q.opening != null || q.closing != null) ? (Number(q.opening) || 0) + (Number(q.batches) || 0) - (Number(q.closing) || 0) : Number(q.batches) || 0; if (used != null) used = Math.round(used * 100) / 100;
          out.push('  RUN ' + q.product + ' ' + (q.size || '') + (q.prepOnly ? ' (prepared only)' : '') + ' · ' + (q.boxes || 0) + ' ctn · BATCHES opening ' + (q.opening == null ? '–' : q.opening) + ', prepared ' + (q.batches == null ? '–' : q.batches) + ', closing ' + (q.closing == null ? '–' : q.closing) + (used == null ? ', USED not known (closing missing)' + (q.batches && q.boxes ? ' · about ' + Math.round(q.boxes / q.batches) + ' ctn per prepared batch' : '') : ', USED ' + used + (used && q.boxes ? ' · ' + Math.round(q.boxes / used * 100) / 100 + ' ctn/batch' : '')));
          (q.pe || []).forEach(function (g) { out.push('    P ' + g.p + ' / E ' + g.e + ' = ' + g.ctn + ' ctn'); });
          /* raw materials used = batches used × recipe of that section */
          /* 16 Dec 2026: raw materials follow the batches MADE (prepared), as in Odoo */ var rc = recipeOf(q.product, S); Object.keys(rc).forEach(function (k) { var v = Number(rc[k]) || 0; if (!v || typeof rc[k] !== 'number') return; rawTot[k] = (rawTot[k] || 0) + v * (Number(q.batches) || 0); });
          /* packaging used = cartons × per-carton recipe */
          if (P && q.boxes > 0) { var key = Object.keys(P.recipes || {}).filter(function (k) { return k.indexOf(q.product + '|' + q.size + '|') === 0; }).sort(function (a2, b2) { return (b2.indexOf('Yamama') >= 0) - (a2.indexOf('Yamama') >= 0); })[0]; var pr = key ? P.recipes[key] : null; if (pr) Object.keys(pr).forEach(function (k) { pkTot[k] = (pkTot[k] || 0) + pr[k] * q.boxes; }); }
        });
        if (o.reasons) out.push('  STOPPAGES: ' + String(o.reasons).slice(0, 900));
        if (o.notes) out.push('  NOTES: ' + String(o.notes).slice(0, 700));
      });
      if (!rows.length) out.push('No production saved in the Line Planner for this day.');
      out.push('\n== RAW MATERIALS USED (batches made × recipe) · LEFT NOW ==');
      if (rawTot.citric) { rawTot.citricmono = (rawTot.citricmono || 0) + rawTot.citric * ((munit('citric') === 'kg') ? 1 / 25 : 1); delete rawTot.citric; } /* citric is always monohydrate (CTA002) */
      try { await context(); } catch (e) {}
      var FR = (DATA && DATA.fc && DATA.fc.results) || [], tdy = (DATA && DATA.today) || '';
      Object.keys(rawTot).forEach(function (k) { var v = rawTot[k], u = munit(k), kg = KG[k] ? v * KG[k] : (u === 'kg' ? v : null);
        var r = FR.filter(function (x) { return x.id === k; })[0], left = '';
        if (r) { var Dd = r.daily || [], y = Dd.filter(function (x) { return x.date < tdy; }).slice(-1)[0], ru = /^kg$/i.test(r.unit) ? 'kg' : r.unit + 's'; left = ' · left now ≈ ' + Math.round(y ? y.closing : r.stockNow).toLocaleString('en-US') + ' ' + ru; }
        out.push(mname(k) + ': ' + Math.round(v * 100) / 100 + ' ' + u + (kg != null && u !== 'kg' ? ' = ' + Math.round(kg).toLocaleString('en-US') + ' kg' : '') + left); });
      if (!Object.keys(rawTot).length) out.push('none');
      out.push('\n== PACKAGING USED (cartons × packaging recipe) ==');
      var pname = function (k) { var it = P && (P.items || []).filter(function (x) { return x.id === k; })[0]; return it ? it.name : k; };
      Object.keys(pkTot).forEach(function (k) { out.push(pname(k) + ': ' + Math.round(pkTot[k]).toLocaleString('en-US') + ' pcs'); });
      if (!Object.keys(pkTot).length) out.push('none or no packaging recipe');
      /* trucks */
      try { if (!window.ATICFinished) await loadScript('js/finished.js?v=ag6'); var fs = await window.ATICFinished.summary(A);
        out.push('\n== TRUCKS / LOADINGS ==');
        var ld = (fs ? fs.loads : []).filter(function (x) { return lot ? String(x.items || '').indexOf('lot ' + lot) >= 0 : (x.date === date || x.planned === date); });
        out.push(ld.map(function (x) { return 'DN ' + x.dn + ' · ' + x.dest + ' · ' + (x.status === 'loaded' ? 'LOADED ' + (x.loadedOn || x.date) : 'PLANNED ' + (x.planned || '')) + ' · ' + x.cartons + ' ctn' + (lot ? ' · ' + String(x.items).split('; ').filter(function (i) { return i.indexOf('lot ' + lot) >= 0; }).join('; ') : ' · ' + x.items); }).join('\n') || 'none');
        if (lot) { out.push('\n== WAREHOUSE NOW (this lot) =='); out.push((fs ? fs.stock : []).filter(function (x) { return String(x.lot).indexOf(lot) === 0; }).map(function (x) { return x.item + ' lot ' + x.lot + ' · P ' + x.prod + ' / E ' + x.exp + ' · ' + x.cartons + ' ctn left' + (x.destinations ? ' · destinations: ' + x.destinations : ' · no destination'); }).join('\n') || 'nothing left in the warehouse'); }
      } catch (e) { out.push('trucks: could not read'); }
      /* receipts and lab on the day(s) */
      var rr = []; for (var i = 0; i < D.length; i++) { try { rr.push(await TOOLS.get_receipts({ from: D[i], to: D[i] })); } catch (e) {} }
      out.push('\n== RECEIPTS ==\n' + (rr.join('\n') || 'none'));
      var lb = []; for (var j = 0; j < D.length; j++) { try { lb.push(await TOOLS.get_lab({ from: D[j], to: D[j] })); } catch (e) {} }
      var labTxt = lb.join('\n'); if (lot) { var only = labTxt.split('\n').filter(function (l2) { return l2.indexOf(lot) >= 0; }); if (only.length) labTxt = only.join('\n') + '\n(lab lines that name this lot)'; }
      out.push('\n== LAB ==\n' + (labTxt.slice(0, 2500) || 'none'));
      return cut(out.join('\n'), 9000);
    },
    get_packaging: async function (a) {
      if (!window.ATICPackaging || !window.ATICPackaging.forecastData) await loadScript('js/packaging.js?v=br1');
      var D = await window.ATICPackaging.forecastData(A.sb); if (!D) return 'Packaging is not set up.';
      var ST = { red: 'ORDER NOW', chase: 'ON ORDER but too late: ask for delivery', amber: 'ORDER SOON', chaseS: 'ON ORDER', ok: 'OK', idle: 'not used lately', notnow: 'not running now', nocount: 'not counted' }, rank = { red: 0, chase: 1, amber: 2, chaseS: 3, ok: 4, notnow: 5, idle: 6, nocount: 7 };
      var q = String(a.name || '').toLowerCase(), rows = D.rows.filter(function (x) { return !q || (x.i.name + ' ' + x.i.group + ' ' + x.i.id).toLowerCase().indexOf(q) >= 0; }).sort(function (x, y) { return (rank[x.st] - rank[y.st]) || ((x.left == null ? 1e9 : x.left) - (y.left == null ? 1e9 : y.left)); });
      var short = rows.filter(function (x) { return rank[x.st] <= 3; });
      var line = function (x) { return x.i.group + ' · ' + x.i.name + ' · ' + ST[x.st] + ' · now ' + (x.now == null ? '?' : Math.round(x.now)) + ' pcs' + (x.perDay > 0 ? ' · uses ' + Math.round(x.perDay) + '/day · ' + Math.round(x.left) + ' production days left' : '') + (x.lead != null ? ' · lead ' + x.lead + ' days' : '') + (x.onOrder ? ' · on order ' + Math.round(x.onOrder) : '') + (x.enough ? ' · enough for ' + Math.round(x.enough.ctn) + ' ctn of ' + x.enough.of : ''); };
      return cut('Packaging (count ' + ((D.count || {}).date || '?') + ' + receipts − used). SHORT / to order: ' + short.length + ' items.\n' + (short.length ? short.map(line).join('\n') : 'Nothing short.') + '\n\nAll other items:\n' + rows.filter(function (x) { return rank[x.st] > 3; }).map(line).join('\n') + (D.orders.length ? '\n\nExpected deliveries: ' + D.orders.map(function (o) { return o.item + ' ' + o.left + (o.due ? ' on ' + o.due : ''); }).join(', ') : ''), 9000);
    },
    get_day: async function (a) {
      var d = a.date || new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10), r = { from: d, to: d }, out = ['DAY ' + d];
      var parts = [['PRODUCED (actuals)', 'get_production'], ['PLAN', 'get_factory_plan'], ['TRUCKS / LOADINGS', 'get_loadings'], ['LAB', 'get_lab'], ['RECEIPTS', 'get_receipts']];
      for (var i = 0; i < parts.length; i++) { var t = ''; try { t = await TOOLS[parts[i][1]](r); } catch (e) { t = 'could not read'; } if (parts[i][1] === 'get_loadings') t = String(t).split('\n').filter(function (l) { return l.indexOf(d) === 0 || /no loadings/i.test(l); }).join('\n') || 'No truck loaded or planned on ' + d + '.'; out.push('== ' + parts[i][0] + ' ==\n' + String(t).slice(0, parts[i][1] === 'get_production' ? 3500 : 900)); }
      return out.join('\n');
    },
    get_history: async function () {
      var M = {}, first = {}, mk = function (d) { return String(d || '').slice(0, 7); }, g = function (m) { return M[m] || (M[m] = { pd: {}, days: 0, ctn: {}, bt: {}, load: {}, lab: {}, labS: 0, labBad: 0, rec: 0 }); }, fst = function (k, d) { if (d && (!first[k] || d < first[k])) first[k] = d; };
      var act = (await A.planner.list('actuals').catch(function () { return []; })).map(function (x) { var o = x.data || {}; o.id = x.id; return o; });
      act.forEach(function (o) { var d = String(o.date || o.id).slice(0, 10), m = g(mk(d)); fst('production', d); if (!m.pd[d]) { m.pd[d] = 1; m.days++; } (o.runs && o.runs.length ? o.runs : [o]).forEach(function (q) { var k = (q.product || '?') + ' ' + (q.size || ''); m.ctn[k] = (m.ctn[k] || 0) + (Number(q.boxes) || 0); m.bt[k] = (m.bt[k] || 0) + (Number(q.batches) || 0); }); });
      try { if (!window.ATICFinished) await loadScript('js/finished.js?v=ag6'); var fs = await window.ATICFinished.summary(A); (fs ? fs.loads : []).forEach(function (x) { if (!x.date || x.status !== 'loaded') return; fst('loadings', x.date); var m = g(mk(x.date)); m.load[x.dest || '?'] = (m.load[x.dest || '?'] || 0) + (Number(x.cartons) || 0); }); } catch (e) {}
      try { var L = await labLoad(); L.ses.forEach(function (se) { if (!se.date) return; fst('lab', se.date); var m = g(mk(se.date)), p = L.prod[se.productId] || { name: se.productId, tests: [] }, sm = L.sam.filter(function (x) { return x.sessionId === se.id; }); m.lab[p.name] = (m.lab[p.name] || 0) + 1; m.labS += sm.length; sm.forEach(function (x) { (p.tests || []).forEach(function (t) { (sampleOuts(t, (x.results || {})[t.id]) || []).forEach(function (o) { if (o.bad) m.labBad++; }); }); }); }); } catch (e) {}
      try { var d = await docsAll(); ((d.packaging || {}).receipts || []).concat(((d.inventory || {}).moves || []).filter(function (x) { return x.kind === 'receipt'; })).forEach(function (r) { var dt = String(r.date || r.at || '').slice(0, 10); if (!dt) return; fst('receipts', dt); g(mk(dt)).rec++; }); } catch (e) {}
      var top = function (o, n) { return Object.keys(o).filter(function (k) { return o[k]; }).sort(function (a, b) { return o[b] - o[a]; }).slice(0, n || 9).map(function (k) { return k.trim() + ' ' + Math.round(o[k]); }).join(', '); };
      var out = ['History starts: ' + Object.keys(first).map(function (k) { return k + ' ' + first[k]; }).join(' · ')];
      Object.keys(M).sort().forEach(function (m) { var x = M[m], t = 0; Object.keys(x.ctn).forEach(function (k) { t += x.ctn[k]; }); out.push(m + ': production ' + x.days + ' days, ' + Math.round(t) + ' ctn [' + top(x.ctn) + '] batches [' + top(x.bt) + '] · loaded [' + (top(x.load) || 'none') + '] · lab ' + Object.keys(x.lab).reduce(function (a, k) { return a + x.lab[k]; }, 0) + ' sessions, ' + x.labS + ' samples, ' + x.labBad + ' out of limit [' + top(x.lab) + '] · receipts ' + x.rec); });
      window.ATIC_HISTORY_FIRST = first;
      return cut(out.join('\n'), 9000);
    },
    get_overview: async function () { return await context(); },
    get_production: async function (a) {
      var r = (await A.planner.list('actuals')).map(function (x) { var o = x.data || {}; o.id = x.id; return o; }).filter(function (o) { return inR(o.date || o.id, a); }).sort(function (x, y) { return x.id < y.id ? -1 : 1; });
      if (!r.length) return 'No Line Planner actuals between ' + a.from + ' and ' + a.to + '.';
      /* 20 Dec 2026: day totals worked out here (the answer added the stoppages up wrongly) */
      var DT = {}; r.forEach(function (o) { var d = o.date || o.id.slice(0, 10); DT[d] = DT[d] || { c: 0, op: 0, te: 0, f: 0 }; DT[d].c += Number(o.boxes) || 0; DT[d].op += Number(o.opMin) || 0; DT[d].te += Number(o.techMin) || 0; DT[d].f += Number(o.fillMin) || 0; });
      var dtxt = 'DAY TOTALS (exact, copy them): ' + Object.keys(DT).sort().map(function (d) { var t = DT[d]; return d + ' ' + t.c.toLocaleString('en-US') + ' ctn, filling ' + t.f + ' min, stoppage ' + (t.op + t.te) + ' min (operational ' + t.op + ', technical ' + t.te + ')'; }).join(' | ') + (Object.keys(DT).length > 1 ? (function () { var A2 = { c: 0, f: 0, op: 0, te: 0 }; Object.keys(DT).forEach(function (d) { A2.c += DT[d].c; A2.f += DT[d].f; A2.op += DT[d].op; A2.te += DT[d].te; }); return ' | ALL DAYS ' + A2.c.toLocaleString('en-US') + ' ctn, filling ' + A2.f.toLocaleString('en-US') + ' min, stoppage ' + (A2.op + A2.te).toLocaleString('en-US') + ' min (operational ' + A2.op + ', technical ' + A2.te + ')'; })() : '') + '\n';
      var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], num = function (v) { return v == null || v === '' ? null : Number(v); };
      var rows = []; r.forEach(function (o) { var d = o.date || o.id.slice(0, 10); (o.runs && o.runs.length ? o.runs : [o]).forEach(function (q) { if (q.prepOnly) return; var op = num(q.opening), cl = num(q.closing), b = num(q.batches), used = op != null && cl != null && b != null ? Math.round((op + b - cl) * 100) / 100 : '';
        var stop = (Number(o.opMin) || 0) + (Number(o.techMin) || 0), name = (q.product || '') + ' ' + (q.size || ''), lots = q.pe && q.pe.length > 1 && q.pe.some(function (g) { return g.lot; }) ? q.pe.map(function (g) { return [g.lot || o.lot, g.ctn]; }) : [[o.lot, q.boxes || o.boxes]];
        lots.forEach(function (l, i) { rows.push('| ' + WD[new Date(d + 'T12:00:00Z').getUTCDay()] + ' ' + d + ' | ' + (o.sec || '') + ' | ' + name + ' | ' + l[0] + ' | ' + Number(l[1] || 0).toLocaleString('en-US') + ' | ' + (i ? '″' : used) + ' | ' + (i ? '″ (same run)' : (used ? Math.round((Number(q.boxes || o.boxes) || 0) / used * 10) / 10 + (lots.length > 1 ? ' (all lots of the run)' : '') : '')) + ' | ' + (i ? '″' : (o.fillMin || '')) + ' | ' + (i ? '″' : stop + ' (op ' + (o.opMin || 0) + ', tech ' + (o.techMin || 0) + ')') + ' |'); }); }); });
      var table = 'READY TABLE (copy it as it is for a production answer; one row per lot):\n| Day | Section | Product | Lot | Cartons | Batches used | Cartons per batch | Filling min | Stoppage min |\n|---|---|---|---|---|---|---|---|---|\n' + rows.join('\n') + '\n';
      var reas = r.filter(function (o) { return o.reasons; }).map(function (o) { return (o.date || o.id.slice(0, 10)) + ' ' + (o.sec || '') + ': ' + o.reasons; });
      dtxt = dtxt + table + (reas.length ? 'STOPPAGE REASONS (for any stoppage question list every reason with its minutes, exactly as written here; they ARE recorded):\n' + reas.join('\n') + '\n' : '');
      return dtxt + cut(r.map(function (o) { return (o.date || o.id.slice(0, 10)) + ' ' + (o.sec || '') + ' lot ' + (o.lot || '') + ': ' + (o.runs && o.runs.length ? o.runs : [o]).map(function (q) { var dmy = function (d) { var p = String(d || '').split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : (d || '?'); };
        return (q.product || '') + ' ' + (q.size || '') + (q.prepOnly ? ' prepared only' : ' ' + (q.boxes || 0) + ' ctn') + ' · batches prepared ' + (q.batches == null ? '' : q.batches) + ' (opening ' + (q.opening == null ? '' : q.opening) + ', closing ' + (q.closing == null ? '' : q.closing) + ')' + (q.fillMin ? ' · filling ' + q.fillMin + ' min' : '') +
          (q.pe && q.pe.length ? ' · P/E GROUPS (' + q.pe.length + ') — a group with its own LOT is a separate lot, name each lot with its cartons: ' + q.pe.map(function (g) { return (g.lot ? 'LOT ' + g.lot + ' ' : '') + 'P ' + dmy(g.p) + ' / E ' + dmy(g.e) + ' = ' + g.ctn + ' ctn'; }).join('; ') : ''); }).join(' + ') + ' · work ' + (o.workMin || '') + ' min · filling ' + (o.fillMin || '') + ' min · operational stop ' + (o.opMin == null ? '' : o.opMin) + ' min · technical ' + (o.techMin == null ? '' : o.techMin) + ' min' + (o.lastBox ? ' · last box ' + o.lastBox : '') + (o.speed && o.speed.ctnPerHour ? ' · ' + o.speed.ctnPerHour + ' ctn/h' : '') + (o.notes ? ' · notes: ' + String(o.notes).slice(0, a.from === a.to ? 1500 : 400) : '') + (o.reasons && a.from === a.to ? ' · stoppages: ' + String(o.reasons).slice(0, 1200) : ''); }).join('\n'), 9000);
    },
    get_factory_plan: async function (a) {
      var d = await docsAll(), pl = d.plan || {}, out = [];
      Object.keys(pl.lineDays || {}).sort().filter(function (k) { return inR(k, a); }).forEach(function (k) { var ld = pl.lineDays[k]; out.push(k + ': ' + ['SEC-1', 'SEC-2'].map(function (s) { return (s === 'SEC-1' ? 'Line 1 ' : 'Line 2 ') + ((ld[s] || []).map(function (x) { return x.product + ' ' + (x.size || '') + ' ' + x.batches + ' bt'; }).join(' + ') || '–'); }).join(' | ')); });
      var fc = (await A.planner.list('plans').catch(function () { return []; })).map(function (x) { return x.data; }).filter(function (p) { return p && inR(p.date, a); });
      fc.forEach(function (p) { out.push('Line Planner forecast ' + p.date + ' ' + p.sec + ': ' + ((p.out && p.out.runs) || []).map(function (r) { return r.product + ' ' + r.size + ' about ' + r.boxesP50 + ' ctn (' + r.boxesP10 + '–' + r.boxesP90 + '), finish ' + r.end; }).join(' + ')); });
      return out.length ? cut(out.join('\n'), 8000) : 'No plan saved for those dates (plan covers ' + (pl.from || '?') + ' to ' + (pl.to || '?') + ').';
    },
    suggest_plan: async function (a) {
      var act = (await A.planner.list('actuals')).map(function (x) { return x.data || {}; }), NM = { GM: 'Grenadine Molasses', RW: 'Rose Water', BW: 'Blossom Water', LS: 'Lemon Substitute', WV: 'White Vinegar', FC: 'Fruit Cordial' }, LIGHT = { WV: 1, RW: 2, BW: 3, LS: 4, FC: 5, GM: 6 };
      var rate = function (p, z, sec) { var v = []; act.forEach(function (o) { if (!o || o.sec !== sec || o.partial || o.excludeFromLearning) return; var rs = (o.runs && o.runs.length) ? o.runs : [o]; if (rs.length !== 1) return; var r = rs[0]; if (r.product === p && String(r.size || '').toLowerCase() === z.toLowerCase() && +r.boxes > 0) v.push({ c: +r.boxes, d: o.date }); });
        v.sort(function (x, y) { return x.d < y.d ? -1 : 1; }); v = v.slice(-15); return v.length ? Math.round(v.reduce(function (t, x) { return t + x.c; }, 0) / v.length) : null; };
      var items = String(a.items || '').split(/[;\n,]+/).map(function (t) { var m = t.trim().match(/^([A-Za-z]{2})\s*([\d.]+\s*(?:ml|l|kg|g))?\s*(\d[\d,]*)?/i); if (!m) return null; var p = m[1].toUpperCase(), z = (m[2] || '').replace(/\s/g, '').replace(/^1l$/i, '1L').replace(/L$/, 'L'); return NM[p] ? { p: p, z: z || (p === 'LS' || p === 'WV' ? '1L' : '750ml'), c: m[3] ? +m[3].replace(/,/g, '') : null } : null; }).filter(Boolean);
      if (!items.length) return 'Give the products like: BW 750ml 3000; BW 300ml 2000; RW 750ml; GM 750ml 6000';
      var rateAny = function (z, sec) { var v = []; act.forEach(function (o) { if (!o || o.sec !== sec || o.partial || o.excludeFromLearning) return; var rs = (o.runs && o.runs.length) ? o.runs : [o]; if (rs.length !== 1) return; var r = rs[0]; if (String(r.size || '').toLowerCase() === z.toLowerCase() && +r.boxes > 0) v.push(+r.boxes); }); v = v.slice(-15); return v.length ? Math.round(v.reduce(function (t, x) { return t + x; }, 0) / v.length) : null; };
      var est = [];
      var assumed = false; items.forEach(function (it) { it.r1 = rate(it.p, it.z, 'S1'); it.r2 = rate(it.p, it.z, 'S2');
        if (!it.r1 && !it.r2) { it.r1 = rateAny(it.z, 'S1'); it.r2 = rateAny(it.z, 'S2'); if (it.r1 || it.r2) est.push(it.p + ' ' + it.z + ' never ran: speed taken from other ' + it.z + ' products (L1 ' + (it.r1 || '–') + ', L2 ' + (it.r2 || '–') + ')'); } if (!it.c) { it.c = /300/.test(it.z) ? 1729 : /1L/i.test(it.z) ? 2016 : 1540; assumed = true; } });
      var n = items.length, best = null;
      for (var m = 0; m < (1 << n); m++) { var t = [0, 0], ok = true; for (var i = 0; i < n; i++) { var L = (m >> i) & 1, r = L ? items[i].r2 : items[i].r1; if (!r) { ok = false; break; } t[L] += items[i].c / r; }
        if (!ok) continue; var span = Math.max(t[0], t[1]), sum = t[0] + t[1]; if (!best || span < best.span - 0.01 || (Math.abs(span - best.span) < 0.01 && sum < best.sum)) best = { m: m, span: span, sum: sum, t: t }; }
      if (!best) return 'Not enough Line Planner days to know the speed of: ' + items.filter(function (x) { return !x.r1 && !x.r2; }).map(function (x) { return x.p + ' ' + x.z; }).join(', ') + '. Speeds known: ' + items.map(function (x) { return x.p + ' ' + x.z + ' L1 ' + (x.r1 || '–') + ', L2 ' + (x.r2 || '–'); }).join(' · ');
      var start = a.start || addD(DATA && DATA.today ? DATA.today : new Date().toISOString().slice(0, 10), 1), out = ['SUGGESTED PLAN (speeds = average cartons a day of the last full single-product days in the Line Planner; Friday off)' + (assumed ? '. Products without cartons were taken as one truck each (22 pallets 750 ml = 1,540; 24 pallets 300 ml = 1,729; 1 L = 2,016).' : '')];
      [0, 1].forEach(function (L) {
        var mine = items.filter(function (x, i) { return ((best.m >> i) & 1) === L; }).sort(function (x, y) { return (LIGHT[x.p] || 5) - (LIGHT[y.p] || 5) || (x.p < y.p ? -1 : x.p > y.p ? 1 : 0); });
        out.push('\nLINE ' + (L + 1) + ' · about ' + (Math.round(best.t[L] * 10) / 10) + ' working days');
        var d = start, left = 0;
        mine.forEach(function (x, k) { var r = L ? x.r2 : x.r1, o = L ? x.r1 : x.r2, days = x.c / r;
          while (new Date(d + 'T00:00:00Z').getUTCDay() === 5) d = addD(d, 1);
          var why = o ? (r >= o ? 'faster on this line (' + r + ' a day vs ' + o + ' on Line ' + (L ? 1 : 2) + ')' : 'slower here (' + r + ' vs ' + o + ') but this keeps both lines busy and finishing together') : 'only this line has run it (' + r + ' a day)';
          var ord = k === 0 ? 'starts first' + (mine.length > 1 ? (mine[1].p === x.p ? ' (same product next: only a size change)' : ' (lighter product first: the big clean comes once, at the end)') : '') : (mine[k - 1].p === x.p ? 'right after ' + x.p + ' ' + mine[k - 1].z + ': only a size change' : 'after the lighter product');
          var from = d; var rem = days; while (rem > 1) { d = addD(d, 1); if (new Date(d + 'T00:00:00Z').getUTCDay() === 5) continue; rem -= 1; }
          out.push((k + 1) + '. ' + NM[x.p] + ' ' + x.z + ' · ' + x.c.toLocaleString('en-US') + ' ctn · ≈ ' + (Math.round(days * 10) / 10) + ' days at ' + r + ' ctn/day · ' + from + ' to ' + d + ' · ' + why + ' · ' + ord + '.');
          if (rem < 0.95) { /* the next run starts the same day */ } else d = addD(d, 1); });
      });
      var oneLine = items.reduce(function (t, x) { var r = Math.max(x.r1 || 0, x.r2 || 0); return t + x.c / (r || 1); }, 0);
      if (est.length) out.push('\nESTIMATED SPEEDS: ' + est.join('; ') + '.');
      out.push('\nBOTH LINES FINISH in about ' + (Math.round(best.span * 10) / 10) + ' working days (one line alone would need about ' + (Math.round(oneLine * 10) / 10) + '). Changeovers kept to the minimum: each product runs in one block.');
      return out.join('\n');
    },
    review_plan: async function () {
      var d = await docsAll(), pl = d.plan || {}, LD = pl.lineDays || {}, act = (await A.planner.list('actuals')).map(function (x) { return x.data || {}; }), LIGHT = { WV: 1, RW: 2, BW: 3, LS: 4, FC: 5, GM: 6 };
      var today = (DATA && DATA.today) || new Date().toISOString().slice(0, 10), out = [], days = Object.keys(LD).sort().filter(function (k) { return k >= today; });
      if (!days.length) return 'No factory plan from today. The saved plan covers ' + (pl.from || '?') + ' to ' + (pl.to || '?') + '.';
      var rate = function (p, z, sec) { var v = []; act.forEach(function (o) { if (!o || o.sec !== sec || o.partial || o.excludeFromLearning) return; var rs = (o.runs && o.runs.length) ? o.runs : [o]; if (rs.length !== 1) return; var r = rs[0]; if (r.product === p && String(r.size || '') === z && +r.boxes > 0) v.push(+r.boxes); }); v = v.slice(-15); return v.length ? Math.round(v.reduce(function (t, x) { return t + x; }, 0) / v.length) : null; };
      var first = days[0]; out.push('PLAN from ' + first + ' to ' + days[days.length - 1] + '. START FIRST on ' + first + ':');
      ['SEC-1', 'SEC-2'].forEach(function (s, i) { var e = (LD[first] || {})[s] || [], sec = i ? 'S2' : 'S1', oth = i ? 'S1' : 'S2'; if (!e.length) { out.push('Line ' + (i + 1) + ': nothing planned.'); return; }
        var f = e.slice().sort(function (x, y) { return (LIGHT[x.product] || 5) - (LIGHT[y.product] || 5); })[0], a1 = rate(f.product, f.size, sec), o1 = rate(f.product, f.size, oth);
        out.push('Line ' + (i + 1) + ': ' + f.product + ' ' + f.size + (e.length > 1 ? ' then ' + e.filter(function (x) { return x !== f; }).map(function (x) { return x.product + ' ' + x.size; }).join(', ') : '') + ' · ' + (a1 ? a1 + ' ctn/day here' : 'not run here before') + (o1 ? ', ' + o1 + ' on Line ' + (i ? 1 : 2) : ', never run on Line ' + (i ? 1 : 2)) + '.'); });
      out.push('\nCHECKS:'); var n0 = out.length, seen = {};
      days.slice(0, 14).forEach(function (k) { var l1 = (LD[k] || {})['SEC-1'] || [], l2 = (LD[k] || {})['SEC-2'] || [];
        [[l1, l2, 1], [l2, l1, 2]].forEach(function (q) { if (q[0].length > 1 && !q[1].length) out.push(k + ': Line ' + q[2] + ' has ' + q[0].length + ' products while Line ' + (q[2] === 1 ? 2 : 1) + ' is empty: move one product to the empty line.');
          q[0].forEach(function (x) { var key = x.product + x.size + q[2]; if (seen[key]) return; seen[key] = 1; var a1 = rate(x.product, x.size, q[2] === 1 ? 'S1' : 'S2'), o1 = rate(x.product, x.size, q[2] === 1 ? 'S2' : 'S1'); if (a1 && o1 && o1 > a1 * 1.05) out.push(x.product + ' ' + x.size + ' is on Line ' + q[2] + ' (' + a1 + ' a day) but Line ' + (q[2] === 1 ? 2 : 1) + ' makes ' + o1 + ' a day: move it if that line is free.'); });
          if (q[0].length > 1) { var s2 = q[0].slice().sort(function (x, y) { return (LIGHT[x.product] || 5) - (LIGHT[y.product] || 5); }); if (s2[0] !== q[0][0]) out.push(k + ' Line ' + q[2] + ': start with ' + s2[0].product + ' ' + s2[0].size + ' (lighter first, one big clean at the end).'); } }); });
      if (out.length === n0) out.push('No problems: each product is on its faster line or the only line that runs it, no line carries two products while the other is empty.');
      return out.join('\n');
    },
    get_finished_goods: async function () {
      if (!window.ATICFinished) await loadScript('js/finished.js?v=ag6');
      var s = await window.ATICFinished.summary(A); if (!s) return 'Finished goods are not set up.';
      var t = 0; s.stock.forEach(function (x) { t += x.cartons; });
      return cut('Warehouse now (count ' + s.countDate + ' + production after it − loaded): ' + t + ' cartons\n' + s.stock.map(function (x) { return x.item + ' · lot ' + x.lot + ' · ' + x.cartons + ' ctn · P ' + x.prod + ' E ' + x.exp + (x.destinations ? ' · for: ' + x.destinations : ' · free'); }).join('\n'), 9000);
    },
    get_loadings: async function (a) {
      if (!window.ATICFinished) await loadScript('js/finished.js?v=ag6');
      var s = await window.ATICFinished.summary(A); if (!s) return 'No loadings data.';
      /* 20 Dec 2026: a loaded truck counts on the day it was LOADED */
      var L = s.loads.filter(function (x) { if (x.status !== 'loaded') return true; /* 21 Dec 2026: open trucks are open now, whatever date they were planned for */ var d = x.loadedOn || x.date; return d ? inR(d, a) : false; });
      /* 15 Dec 2026: open (planned) trucks first with their count, then loaded trucks newest first */
      var P = L.filter(function (x) { return x.status !== 'loaded'; }), D = L.filter(function (x) { return x.status === 'loaded'; }).sort(function (x, y) { return (y.loadedOn || y.date || '') < (x.loadedOn || x.date || '') ? -1 : 1; }); L = P.concat(D);
      /* 20 Dec 2026: totals worked out here, so the answer never adds them up itself (it got the destinations and the total wrong) */
      var tot = { n: 0, c: 0, p: 0 }, byD = {}, byDay = {};
      D.forEach(function (x) { var c = Number(x.cartons) || 0, k = String(x.dest || '–').trim().toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); }).replace(/^(Ksa|Uae)$/, function (m) { return m.toUpperCase(); }), d = x.loadedOn || x.date || '–'; tot.n++; tot.c += c; tot.p += Number(x.pallets) || 0; byD[k] = byD[k] || { n: 0, c: 0, dn: [] }; byD[k].n++; byD[k].c += c; byD[k].dn.push(x.dn); byDay[d] = byDay[d] || { n: 0, c: 0 }; byDay[d].n++; byDay[d].c += c; });
      var fmt = function (v) { return Math.round(v).toLocaleString('en-US'); };
      var totals = !D.length ? 'NO TRUCK WAS LOADED in this period (0 loaded). Planned trucks below are NOT loaded: never call them loaded.\n' : 'TOTALS OF LOADED TRUCKS (exact, already added up: copy these numbers, never add them yourself): ' + tot.n + ' trucks, ' + fmt(tot.c) + ' cartons (samples included), ' + tot.p + ' pallets.\nBY DESTINATION: ' + Object.keys(byD).sort().map(function (k) { return k + ' ' + byD[k].n + ' truck' + (byD[k].n > 1 ? 's' : '') + ' ' + fmt(byD[k].c) + ' ctn (DN ' + byD[k].dn.join(', ') + ')'; }).join(' | ') + '\nBY LOADING DAY (weekday given, days not listed had no loading): ' + Object.keys(byDay).sort().map(function (k) { return (k.length === 10 ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(k + 'T12:00:00Z').getUTCDay()] + ' ' : '') + k + ' ' + byDay[k].n + ' truck' + (byDay[k].n > 1 ? 's' : '') + ' ' + fmt(byDay[k].c) + ' ctn'; }).join(' | ') + '\n';
      var head = totals + 'OPEN TRUCKS being filled (planned, not loaded yet): ' + P.length + (P.length ? ' = DN ' + P.map(function (x) { return x.dn + ' ' + x.dest; }).join(', ') : '') + '\nLOADED trucks in this period: ' + D.length + '\n';
      return L.length ? head + cut(L.map(function (x) { return (x.date || 'no date') + ' · DN ' + (x.dn || '–') + ' · ' + x.dest + ' · ' + (x.status === 'loaded' ? 'LOADED on ' + (x.loadedOn || x.date) + (x.planned && x.planned !== x.loadedOn ? ' (was planned for ' + x.planned + ')' : '') : 'PLANNED, not loaded yet' + (x.planned ? ', loading date ' + x.planned : '')) + ' · ' + x.cartons + ' ctn' + (x.pallets ? ' · ' + x.pallets + ' pallets' : '') + (x.by ? ' · truck made by ' + x.by : '') + (x.loadedBy ? ' · marked loaded by ' + x.loadedBy : '') + ' · ' + x.items; }).join('\n'), 9000) : 'No loadings between those dates.';
    },
    get_lab: async function (a) {
      var L = await labLoad(), q = String(a.product || '').toLowerCase(), out = [], bad = [], pend = [], st = {}, nS = 0, nT = 0;
      var S = L.ses.filter(function (s) { if (!inR(s.date, a)) return false; var p = L.prod[s.productId] || {}; return !q || String(p.name || s.productId).toLowerCase().indexOf(q) >= 0 || String(s.productId).toLowerCase() === q; }).sort(function (x, y) { return x.date < y.date ? -1 : 1; });
      S.forEach(function (s) {
        var p = L.prod[s.productId] || { name: s.productId, tests: [] }, sm = L.sam.filter(function (x) { return x.sessionId === s.id; });
        out.push(s.date + ' · ' + p.name + (s.section ? ' · ' + s.section : '') + (s.lot ? ' · lot ' + s.lot : '') + ' · ' + sm.length + ' samples' + (s.status ? ' · ' + s.status : ''));
        sm.forEach(function (x) {
          nS++; var r = [], any = false;
          (p.tests || []).forEach(function (t) { (sampleOuts(t, (x.results || {})[t.id]) || []).forEach(function (o) {
            any = true; nT++; r.push(o.label + ' ' + fmtV(o) + (o.lim ? ' [limit ' + o.lim.trim() + ']' : '') + (o.bad ? ' OUT OF LIMIT' : ''));
            if (o.bad) bad.push(s.date + ' · ' + p.name + (s.lot ? ' lot ' + s.lot : '') + ' · ' + (x.code || x.id) + ' · ' + o.label + ' ' + fmtV(o) + (o.lim ? ' (limit ' + o.lim.trim() + ')' : ''));
            if (!o.txt) { var k = p.name + ' · ' + o.label + (o.unit ? ' (' + o.unit + ')' : ''), z = st[k] = st[k] || { n: 0, sum: 0, mn: Infinity, mx: -Infinity, bad: 0, lim: o.lim }; z.n++; z.sum += Number(o.v); z.mn = Math.min(z.mn, o.v); z.mx = Math.max(z.mx, o.v); if (o.bad) z.bad++; }
          }); });
          if (!any) pend.push(s.date + ' · ' + p.name + ' · ' + (x.code || x.id));
          out.push('   ' + (x.code || x.id) + (x.testedBy ? ' (' + (L.people[x.testedBy] || x.testedBy) + ')' : '') + ': ' + (r.join(', ') || 'no results yet'));
        });
      });
      if (!S.length) return 'No lab sessions between those dates' + (q ? ' for ' + a.product : '') + '.';
      var head = 'LAB SUMMARY ' + (a.from || 'start') + ' to ' + (a.to || 'today') + (q ? ' · ' + a.product : '') + ': ' + S.length + ' sessions, ' + nS + ' samples, ' + nT + ' results, ' + bad.length + ' OUT OF LIMIT, ' + pend.length + ' samples with no results yet.\n' +
        (bad.length ? 'OUT OF LIMIT:\n' + bad.join('\n') + '\n' : 'Everything tested was within limits.\n') +
        (pend.length ? 'WAITING FOR RESULTS:\n' + pend.slice(0, 30).join('\n') + '\n' : '') +
        'AVERAGES (n · min · average · max · out of limit):\n' + Object.keys(st).sort().map(function (k) { var z = st[k]; return k + ': ' + z.n + ' · ' + +z.mn.toFixed(3) + ' · ' + +(z.sum / z.n).toFixed(3) + ' · ' + +z.mx.toFixed(3) + (z.lim ? ' · limit ' + z.lim.trim() : '') + (z.bad ? ' · ' + z.bad + ' out' : ''); }).join('\n') + '\nDETAIL:\n';
      return cut(head + out.join('\n'), 9000);
    },
    get_lab_specs: async function (a) {
      var L = await labLoad(), q = String(a.product || '').toLowerCase(), out = [];
      (L.cfg.products || []).filter(function (p) { return !q || String(p.name).toLowerCase().indexOf(q) >= 0 || String(p.id).toLowerCase() === q; }).forEach(function (p) {
        out.push(p.name + (p.id ? ' [' + p.id + ']' : '') + ':');
        (p.tests || []).forEach(function (t) {
          if (t.kind === 'org' || !t.outputs) { out.push('   ' + t.name + ': checked by eye / smell / taste (pass or not)'); return; }
          t.outputs.forEach(function (o) { var mn = o.min === '' || o.min == null ? null : o.min, mx = o.max === '' || o.max == null ? null : o.max; out.push('   ' + t.name + ' → ' + o.label + (o.unit ? ' (' + o.unit + ')' : '') + ': ' + (mn != null && mx != null ? mn + ' to ' + mx : mn != null ? 'at least ' + mn : mx != null ? 'at most ' + mx : 'no limit set') + (o.formula && /[a-z]/i.test(o.formula) && o.formula.length > 2 ? ' · formula ' + o.formula : '')); });
        });
      });
      return out.length ? cut(out.join('\n'), 9000) : 'No lab product called ' + a.product + '. Products: ' + (L.cfg.products || []).map(function (p) { return p.name; }).join(', ');
    },
    get_lab_stock: async function (a) {
      var r = await A.planner.list('labinv_items'), today = new Date().toISOString().slice(0, 10), f = String(a.filter || '').toLowerCase(), out = [], c = { exp: 0, soon: 0, out: 0, hz: 0 };
      var CATN = { app: 'apparatus', reag: 'reagent / media', equip: 'equipment' };
      r.map(function (x) { return x.data; }).filter(function (it) { return it && !it.deleted; }).sort(function (x, y) { return String(x.name).localeCompare(y.name); }).forEach(function (it) {
        var d = it.expiry ? Math.round((new Date(it.expiry) - new Date(today)) / 864e5) : null, fl = [];
        if (d != null && d < 0) { fl.push('EXPIRED ' + it.expiry); c.exp++; } else if (d != null && d <= 90) { fl.push('expires in ' + d + ' days'); c.soon++; }
        if (it.qty === 0 || (it.qty == null && !it.remaining) || it.remaining === 0 || it.remaining === '0') { fl.push('FINISHED'); c.out++; }
        if (it.hazard && String(it.hazard).trim()) { fl.push('hazard: ' + it.hazard); c.hz++; }
        var line = it.name + ' · ' + (CATN[it.cat] || it.cat || '') + ' · ' + (it.qty == null ? '' : it.qty + ' ' + (it.unit || '')) + (it.remaining ? ' (' + it.remaining + ' left)' : '') + ([it.inUse, it.inStore, it.place].filter(Boolean).length ? ' · at ' + [it.inUse, it.inStore, it.place].filter(Boolean).join(', ') : '') + (it.expiry && !/EXPIRED|expires/.test(fl.join()) ? ' · expiry ' + it.expiry : '') + (fl.length ? ' · ' + fl.join(' · ') : '');
        if (!f || (f === 'expired' && /EXPIRED/.test(line)) || (f === 'soon' && /expires in/.test(line)) || (f === 'out' && /FINISHED/.test(line)) || (f === 'hazard' && /hazard:/.test(line)) || (!/^(expired|soon|out|hazard)$/.test(f) && line.toLowerCase().indexOf(f) >= 0)) out.push(line);
      });
      return cut('LAB STOCK: ' + r.length + ' items · ' + c.exp + ' expired · ' + c.soon + ' expire within 90 days · ' + c.out + ' finished · ' + c.hz + ' hazardous.\n' + (out.join('\n') || 'Nothing matches ' + a.filter + '.'), 9000);
    },
    get_receipts: async function (a) {
      var d = await docsAll(), out = [];
      ((d.packaging || {}).receipts || []).filter(function (r) { return inR(r.date || r.at, a); }).forEach(function (r) { out.push((r.date || String(r.at).slice(0, 10)) + ' · packaging · ' + r.item + ' · ' + r.qty + (r.ref ? ' · ' + r.ref : '') + (r.by ? ' · by ' + r.by : '')); });
      ((d.inventory || {}).moves || []).filter(function (m) { return m.kind === 'receipt' && inR(m.date || m.at, a); }).forEach(function (m) { out.push((m.date || String(m.at).slice(0, 10)) + ' · raw material · ' + m.id + ' · ' + m.qty + (m.ref ? ' · ' + m.ref : '') + (m.by ? ' · by ' + m.by : '')); });
      ((d.orders || {}).items || []).forEach(function (o) { (o.receipts || []).filter(function (x) { return inR(x.date || x.at, a); }).forEach(function (x) { out.push((x.date || String(x.at).slice(0, 10)) + ' · order ' + (o.ref || '') + ' · ' + o.material + ' · received ' + x.qty); }); });
      out.sort();
      return out.length ? cut(out.join('\n'), 9000) : 'No receipts between those dates.';
    },
    get_material: async function (a) {
      await context(); var q = String(a.name || '').toLowerCase(), r = (DATA.fc.results || []).filter(function (x) { return String(x.name).toLowerCase().indexOf(q) >= 0 || String(x.id).toLowerCase() === q; })[0];
      if (!r) return 'No material called "' + a.name + '". Materials: ' + DATA.fc.results.map(function (x) { return x.name; }).join(', ');
      var today = DATA.today, rows = (r.daily || []).filter(function (x) { return x.date >= addD(today, -14) && x.date <= addD(today, 45); });
      /* 21 Dec 2026: the last receipts of this material (she said none was recorded) */
      var lastR = ''; try { var dd = await docsAll(), inv = dd.inventory || {}, im = {}; (inv.items || []).forEach(function (x) { im[x.id] = x; });
        var rc = (inv.moves || []).filter(function (m) { var it = im[m.id] || {}; return m.kind === 'receipt' && (it.mat === r.id || String(it.name || '').toLowerCase().indexOf(q) >= 0); }).sort(function (x, y) { return x.date < y.date ? 1 : -1; }).slice(0, 3);
        if (rc.length) lastR = 'LAST RECEIPTS (newest first): ' + rc.map(function (m) { var it = im[m.id] || {}; return m.date + ' +' + m.qty + ' ' + (it.unit || '').toLowerCase() + (m.ref ? ' (' + m.ref + ')' : '') + (m.by ? ' entered by ' + String(m.by).split(' ')[0] : ''); }).join(' | ') + '\n'; } catch (e) {}
      var U = /^kg$/i.test(r.unit) ? 'kg' : r.unit + 's'; return lastR + cut('UNIT: every number below is in ' + U.toUpperCase() + (U === 'kg' ? '' : ' (NOT kg; say ' + U + ')') + '. ' + r.name + ' · counted ' + r.stockCounted + ' ' + U + ' on the last physical count · ' + matNow(r, today, U) + ' · runs out ' + (r.runOut || 'not in 26 weeks') + (r.replacedBy ? ' · FINISHED, replaced by ' + r.replacedByName : '') + (r.openOrders && r.openOrders.length ? ' · coming: ' + r.openOrders.map(function (o) { return o.qty + ' on ' + o.eta; }).join(', ') : '') + '\nDay · use (' + U + ') · received (' + U + ') · closing stock (' + U + '):\n' + rows.map(function (x) { return x.date + ' · ' + n(x.use) + ' · ' + n(x.received) + ' · ' + n(x.closing); }).join('\n'), 7000);
    },
    get_trucks_to_send: async function (a) {
      var p = A.profile || {}; if (!(A.salesOK ? A.salesOK(p) : p.is_owner)) return 'Sales are private: only Mohamad (general manager), Bashar (financial manager) and Hasan (data analyst) can see sales.';
      var r = await A.sb.from('app_docs').select('data').eq('name', 'reports').single(), it = ((r.data && r.data.data && r.data.data.items) || []).filter(function (i) { return i.id === 'rpending'; })[0];
      if (!it) return 'No Pending orders report saved yet.'; var h = it.html, i0 = h.indexOf('const D='), D = JSON.parse(h.slice(i0 + 8, h.indexOf('\n', i0)).replace(/;\s*$/, ''));
      var FC = { 'Grenadine Molasses': 'GM', 'Lemon Substitute': 'LS', 'White Vinegar': 'WV', 'Orange Blossom Water': 'BW', 'Rose Water': 'RW', 'Cordial Syrup': 'FC' };
      var CPP = { LS1L: 84, WV1L: 84, BW300: 84, BW750: 70, GM300: 72, GM500: 70, GM750: 70, RW300: 84, RW750: 70, FC710: 70, GM710: 70, 'WV3.785L': 54 };
      var cpp = function (p) { var x = D.P[p] || []; return CPP[(FC[x[1]] || '') + String(x[2] || '').replace(/ml$/i, '')] || null; }, cap = function (p) { return /Lemon|Vinegar/.test((D.P[p] || [])[1]) ? 24 : 22; };
      var PN = function (p) { var x = D.P[p] || []; return (x[1] || '') + ' ' + (x[2] || ''); }, cl = String(a.client || '').toLowerCase();
      var qq = String(a.question || '').toLowerCase();
      /* 21 Dec 2026: client names said in Arabic */
      [[/عبد ?ال?داود|ابو ?داود|أبو ?داود/, 'abudawood'], [/كويت|بروتين/, 'kuwait'], [/لبنان|فواكه/, 'lebanese'], [/لايفكو|ليفكو|قطر/, 'lifco'], [/الخليج|خليج|جلف/, 'gulf']].forEach(function (m) { if (m[0].test(qq)) qq += ' ' + m[1]; });
      if (!cl && qq) (D.CL || []).forEach(function (c) { var w = String(c[0]).toLowerCase().split(/[^a-z0-9]+/).filter(function (x) { return x.length > 3 && ['company', 'trading', 'group', 'technical', 'general', 'food', 'style'].indexOf(x) < 0; }); if (w.some(function (x) { return qq.indexOf(x) >= 0; })) cl = cl ? cl + '|' + String(c[0]).toLowerCase() : String(c[0]).toLowerCase(); });
      var by = {}, unk = 0;
      (D.ORD || []).forEach(function (o) {
        var cn = ((D.CL || [])[o.c] || [''])[0]; if (cl && !cl.split('|').some(function (c) { return cn.toLowerCase().indexOf(c) >= 0; })) return;
        var m = {}; (o.L || []).forEach(function (l) { var left = (+l[1] || 0) - (+l[2] || 0); if (left <= 0.5) return; if (!cpp(l[0])) { unk += left; return; } m[l[0]] = (m[l[0]] || 0) + left; });
        if (!Object.keys(m).length) return; var T = [], rest = {};
        Object.keys(m).forEach(function (k) { var p = +k, cp = cpp(p), cc = cap(p), pal = m[k] / cp, full = Math.floor(pal / cc + 1e-9); for (var i = 0; i < full; i++) T.push({ so: o.n, it: [[p, cc * cp]] }); pal -= full * cc; if (pal > 0.05) (rest[cc] = rest[cc] || []).push([p, pal]); });
        Object.keys(rest).forEach(function (cc) { cc = +cc; var cur = null; rest[cc].forEach(function (x) { var rr = x[1]; while (rr > 0.05) { if (!cur || cur.used >= cc - 0.05) { cur = { so: o.n, it: [], used: 0 }; T.push(cur); } var put = Math.min(rr, cc - cur.used); cur.it.push([x[0], Math.round(put * cpp(x[0]))]); cur.used += put; rr -= put; } }); });
        var g = by[cn] = by[cn] || { T: [], ctn: 0 }; g.T = g.T.concat(T); g.ctn += Object.keys(m).reduce(function (t, k) { return t + m[k]; }, 0);
      });
      var L = Object.keys(by).sort(function (x, y) { return by[y].T.length - by[x].T.length || by[y].ctn - by[x].ctn; }), N = L.reduce(function (t, k) { return t + by[k].T.length; }, 0), C = L.reduce(function (t, k) { return t + by[k].ctn; }, 0);
      var out = ['TRUCKS STILL TO SEND for sales orders not invoiced yet (Pending orders report' + (it.at ? ', updated ' + String(it.at).slice(0, 16).replace('T', ' ') : '') + '). Estimate: a full truck is 24 pallets for lemon and vinegar, 22 for the others; each SO fills its own trucks.',
        'TOTAL: ' + N + ' trucks · ' + Math.round(C).toLocaleString('en-US') + ' cartons not invoiced' + (cl ? ' (client: ' + cl.split('|').join(', ') + ')' : '') + '.', '', 'PER CLIENT:'];
      L.forEach(function (k) { out.push('- ' + k + ': ' + by[k].T.length + ' truck' + (by[k].T.length === 1 ? '' : 's') + ' · ' + Math.round(by[k].ctn).toLocaleString('en-US') + ' ctn'); });
      /* 21 Dec 2026: per sales order and per product, already added up (the answer said every truck was one SO and made up an "other products" line) */
      if (cl || L.length <= 3) L.forEach(function (k) { var so = {}, pr = {}; by[k].T.forEach(function (t) { var c = t.it.reduce(function (s2, x) { return s2 + x[1]; }, 0); so[t.so] = so[t.so] || { n: 0, c: 0 }; so[t.so].n++; so[t.so].c += c; t.it.forEach(function (x) { var nm = PN(x[0]); pr[nm] = (pr[nm] || 0) + x[1]; }); });
        out.push('', k + ' PER SALES ORDER (SO, not DN; exact, copy it): ' + Object.keys(so).map(function (q) { return q + ' ' + so[q].n + ' truck' + (so[q].n === 1 ? '' : 's') + ' ' + so[q].c.toLocaleString('en-US') + ' ctn'; }).join(' | '));
        out.push(k + ' PER PRODUCT (exact, copy it): ' + Object.keys(pr).sort(function (x, y) { return pr[y] - pr[x]; }).map(function (q) { return q + ' ' + pr[q].toLocaleString('en-US') + ' ctn'; }).join(' | ')); });
      out.push('', 'For one client answer: the total, then the PER SALES ORDER table and the PER PRODUCT table as given. Do not list every truck unless asked.');
      if (cl || L.length <= 3) L.forEach(function (k) { out.push('', k + ' trucks:'); by[k].T.forEach(function (t, i) { out.push('  ' + (i + 1) + '. ' + t.so + ': ' + t.it.map(function (x) { return PN(x[0]) + ' ' + x[1] + ' ctn'; }).join(' + ')); }); });
      if (unk) out.push('', 'Not counted in trucks (no pallet size known): ' + Math.round(unk) + ' ctn.');
      out.push('', 'Answer with the TOTAL first, then a table per client (client, trucks, cartons). These are trucks still to send for sales, NOT the trucks open in Finished goods.');
      return out.join('\n');
    },
    get_pending_orders: async function (a) {
      var p = A.profile || {}; if (!(A.salesOK ? A.salesOK(p) : p.is_owner)) return 'Sales are private: only Mohamad (general manager), Bashar (financial manager) and Hasan (data analyst) can see sales.';
      var r = await A.sb.from('app_docs').select('data').eq('name', 'reports').single(), it = ((r.data && r.data.data && r.data.data.items) || []).filter(function (i) { return i.id === 'rpending'; })[0];
      if (!it) return 'No Pending orders report saved yet.'; var h = it.html, i0 = h.indexOf('const D='), D = JSON.parse(h.slice(i0 + 8, h.indexOf('\n', i0)).replace(/;\s*$/, ''));
      var low = function (x) { return String(x || '').toLowerCase(); }, cl = low(a.client), q = low(a.question);
      var CLN = function (o) { return ((D.CL || [])[o.c] || [''])[0]; }, PN = function (i) { var x = (D.P || [])[i] || []; return (x[1] || '') + ' ' + (x[2] || '') + (x[0] && x[0] !== 'Yamama' ? ' (' + x[0] + ')' : ''); };
      if (!cl && q) (D.CL || []).forEach(function (c) { var w = low(c[0]).split(/[^a-z0-9]+/).filter(function (x) { return x.length > 3 && ['company', 'trading', 'group', 'llc', 'technical', 'general', 'food'].indexOf(x) < 0; }); if (w.some(function (x) { return q.indexOf(x) >= 0; })) cl = cl ? cl + '|' + low(c[0]) : low(c[0]); });
      var so = (q.match(/\bs0*(\d{2,5})\b/i) || [])[1];
      var rows = (D.ORD || []).filter(function (o) { return (!cl || cl.split('|').some(function (c) { return low(CLN(o)).indexOf(c) >= 0; })) && (!so || +o.n.replace(/\D/g, '') === +so); });
      var tq = 0, tl = 0, tv = 0, byC = {}, out = [];
      rows.forEach(function (o) {
        var q0 = 0, d0 = 0, v = 0; (o.L || []).forEach(function (l) { q0 += l[1]; d0 += l[2]; if (l[1] > 0) v += l[6] * Math.max(0, l[1] - l[2]) / l[1]; });
        var vo = o.cu === 1 ? v / 2.6 : v, left = q0 - d0; tq += q0; tl += left; tv += vo; var c = CLN(o); byC[c] = byC[c] || [0, 0, 0]; byC[c][0]++; byC[c][1] += left; byC[c][2] += vo;
        out.push(o.n + ' · ' + o.d + ' · ' + c + (o.ref ? ' · ref ' + o.ref : '') + ' · ' + (d0 > 0.5 ? 'partly invoiced' : 'not invoiced yet') + ' · ordered ' + Math.round(q0) + ' ctn, invoiced ' + Math.round(d0) + ', NOT INVOICED YET ' + Math.round(left) + ' ctn, value not invoiced ' + (o.cu === 1 ? Math.round(v).toLocaleString('en-US') + ' USD (≈ ' + Math.round(vo).toLocaleString('en-US') + ' OMR at 2.6)' : Math.round(v).toLocaleString('en-US') + ' OMR') + ' excl. VAT');
        (o.L || []).forEach(function (l) { if (l[1] - l[2] > 0.5) out.push('   ' + PN(l[0]) + ': ordered ' + Math.round(l[1]) + ', invoiced ' + Math.round(l[2]) + ', not invoiced ' + Math.round(l[1] - l[2]) + ' ctn'); });
      });
      if (!rows.length) return 'No pending orders' + (cl ? ' for ' + a.client : '') + ' in the report of ' + it.date + '.';
      return cut('PENDING ORDERS, NOT INVOICED (report of ' + it.date + ', from Odoo): ' + rows.length + ' SOs · ' + Math.round(tq) + ' ctn ordered · ' + Math.round(tl) + ' ctn NOT INVOICED YET · about ' + Math.round(tv).toLocaleString('en-US') + ' OMR not invoiced yet (excl. VAT; USD orders counted at 2.6).\nBY CLIENT (SOs · cartons left · value left in OMR):\n' + Object.keys(byC).sort(function (x, y) { return byC[y][1] - byC[x][1]; }).map(function (c) { return c + ': ' + byC[c][0] + ' · ' + Math.round(byC[c][1]) + ' ctn · ' + Math.round(byC[c][2]).toLocaleString('en-US'); }).join('\n') + '\nEVERY ORDER:\n' + out.join('\n'), 9000);
    },
    get_sales: async function (a) {
      var p = A.profile || {}; if (!(A.salesOK ? A.salesOK(p) : p.is_owner)) return 'Sales are private: only Mohamad (general manager), Bashar (financial manager) and Hasan (data analyst) can see sales.';
      var r = await A.sb.from('app_docs').select('data').eq('name', 'reports').single(), it = ((r.data && r.data.data && r.data.data.items) || []).filter(function (i) { return i.id === 'rsales'; })[0];
      if (!it) return 'No sales report saved.'; var h = it.html, i0 = h.indexOf('const D='), D = JSON.parse(h.slice(i0 + 8, h.indexOf('\n', i0)).replace(/;\s*$/, ''));
      var CLN = function (d) { return ((D.CL || [])[d.c] || [''])[0]; }, low = function (x) { return String(x || '').toLowerCase(); };
      /* client: given, or found in the question (e.g. "Abudawood"); type: invoices, sales support (credit notes) or all */
      var cl = low(a.client), q = low(a.question);
      /* 17 Dec 2026: the period comes from the question when no dates were passed ("this month", "last month", "today", "November", "2025"...) */
      if (!a.from && !a.to && q) { var T0 = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10), Y = +T0.slice(0, 4), M = +T0.slice(5, 7), pad = function (n) { return (n < 10 ? '0' : '') + n; }, eom = function (y, m) { return y + '-' + pad(m) + '-' + pad(new Date(Date.UTC(y, m, 0)).getUTCDate()); };
        var MN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], mi = -1; MN.forEach(function (x, i) { if (new RegExp('\\b' + x).test(q)) mi = i; });
        var yq = (q.match(/\b(20\d\d)\b/) || [])[1];
        if (/this month|الشهر هذا|هالشهر|month to date|mtd/.test(q)) { a.from = Y + '-' + pad(M) + '-01'; a.to = T0; }
        else if (/last month|previous month|الشهر الماضي/.test(q)) { var lm = M === 1 ? 12 : M - 1, ly = M === 1 ? Y - 1 : Y; a.from = ly + '-' + pad(lm) + '-01'; a.to = eom(ly, lm); }
        else if (/yesterday|امبارح|أمس/.test(q)) { a.from = a.to = addD(T0, -1); }
        else if (/today|اليوم/.test(q)) { a.from = a.to = T0; }
        else if (/this week|هالأسبوع/.test(q)) { var wd = new Date(T0 + 'T00:00:00Z').getUTCDay(); a.from = addD(T0, -((wd + 1) % 7)); a.to = T0; }
        else if (/last week|الأسبوع الماضي/.test(q)) { var wd2 = new Date(T0 + 'T00:00:00Z').getUTCDay(), st = addD(T0, -((wd2 + 1) % 7)); a.from = addD(st, -7); a.to = addD(st, -1); }
        else if (mi >= 0) { var yy = yq ? +yq : (mi + 1 > M ? Y - 1 : Y); a.from = yy + '-' + pad(mi + 1) + '-01'; a.to = eom(yy, mi + 1); }
        else if (/this year|هالسنة|السنة هذه|ytd/.test(q)) { a.from = Y + '-01-01'; a.to = T0; }
        else if (/last year|السنة الماضية/.test(q)) { a.from = (Y - 1) + '-01-01'; a.to = (Y - 1) + '-12-31'; }
        else if (yq) { a.from = yq + '-01-01'; a.to = yq + '-12-31'; } }
      if (!cl && q) { var names = {}; (D.CL || []).forEach(function (c) { names[c[0]] = 1; }); Object.keys(names).forEach(function (nm) { var w = low(nm).split(/[^a-z0-9]+/).filter(function (x) { return x.length > 3 && ['company', 'trading', 'group', 'llc', 'technical', 'general'].indexOf(x) < 0; }); if (w.some(function (x) { return q.indexOf(x) >= 0; })) cl = cl ? cl + '|' + low(nm) : low(nm); }); }
      var ty = a.type || (/sales support|credit|refund|return|rinv|مرتجع|دعم/.test(q) ? 'sales_support' : /invoice|فاتور/.test(q) && !/support/.test(q) ? 'invoices' : 'all');
      var rows = (D.INV || []).filter(function (d) { return inR(d.d, a) && (!cl || cl.split('|').some(function (c) { return low(CLN(d)).indexOf(c) >= 0 || c.indexOf(low(CLN(d))) >= 0; })) && (ty === 'all' || (ty === 'sales_support' ? d.rf : !d.rf)); });
      var tot = 0, ctn = 0, inv = 0, ss = 0, nInv = 0, nSs = 0, byC = {};
      var lines = rows.map(function (d) { var net = d.u / (d.cu === 1 ? 2.6 : 1), c = (d.L || []).reduce(function (t, l) { return t + (l[1] || 0); }, 0); tot += net; ctn += c; if (d.rf) { ss += net; nSs++; } else { inv += net; nInv++; } var k = CLN(d), o = byC[k] = byC[k] || { inv: 0, ss: 0, n: 0, s: 0 }; if (d.rf) { o.ss += net; o.s++; } else { o.inv += net; o.n++; } return d.d + ' · ' + d.n + ' · ' + CLN(d) + ' · ' + Math.round(net).toLocaleString('en-US') + ' OMR' + (d.rf ? ' · SALES SUPPORT (credit note)' : ' · invoice') + (c ? ' · ' + Math.round(c) + ' ctn' : ''); });
      if (!rows.length) return 'No ' + (ty === 'sales_support' ? 'sales support (credit notes)' : ty === 'invoices' ? 'invoices' : 'documents') + (cl ? ' for ' + cl : '') + ' between those dates.';
      var head = 'Sales report updated ' + (D.asOf || '') + '. Filter: ' + (cl ? 'client ' + cl : 'all clients') + ', ' + (ty === 'sales_support' ? 'sales support (credit notes) only' : ty === 'invoices' ? 'invoices only' : 'invoices + sales support') + ', ' + (a.from || 'start') + ' to ' + (a.to || 'today') + '.\nTOTALS: ' + nInv + ' invoices = ' + Math.round(inv).toLocaleString('en-US') + ' OMR; ' + nSs + ' sales support (credit notes) = ' + Math.round(ss).toLocaleString('en-US') + ' OMR; net ' + Math.round(tot).toLocaleString('en-US') + ' OMR; ' + Math.round(ctn).toLocaleString('en-US') + ' cartons.\nBY CLIENT: ' + Object.keys(byC).map(function (k) { var o = byC[k]; return k + ': ' + o.n + ' invoices ' + Math.round(o.inv).toLocaleString('en-US') + ' OMR, ' + o.s + ' sales support ' + Math.round(o.ss).toLocaleString('en-US') + ' OMR'; }).join('; ') + '\nALL ' + rows.length + ' DOCUMENTS (newest first):\n';
      return cut(head + lines.join('\n'), 9000);
    }
  };
  /* her versions: every big change gets a number (shown on her pages) */
  window.ATIC_AI = { version: '4.1', date: '2026-12-15', changelog: [
    ['4.1', '2026-12-15', 'Pending orders: she reads the new Pending orders report (SO numbers, cartons still to deliver, by client). Sales users only.'],
    ['4.0', '2026-12-14', 'Fuller answers: complete tables (up to 40 rows), totals and comparisons instead of one line; she reads any raw material you name ("how many Iraqi"), packaging items by name, "food report" = full report; more data read before answering; asks the cloud brain for longer, more careful answers.'],
    ['3.9', '2026-12-14', 'Fewer mistakes: a 3-week calendar with day names ("last Thursday" is now the right date), Oman time for today, wrong years fixed before reading data, strict truth rules (no invented limits or targets), and lab inventory questions go to the lab stock.'],
    ['3.8', '2026-12-13', 'Smarter in the lab: a lab summary first (out-of-limit samples with their limits, samples waiting for results, min / average / max per test), lab limits and specifications, and lab stock (expired, expiring, finished, hazardous). The Lab account can use all three.'],
    ['3.7', '2026-12-13', 'Full report of a day or a lot: production, batches, raw materials and packaging used, stoppages, trucks, receipts, lab, warehouse. Full sales report for the 3 sales users. Lighter questions (fewer rate limits).'],
    ['3.6', '2026-12-13', 'Read, receive, confirm: prepares packaging and raw-material receipts, destinations for finished-goods lots, trucks loaded; every change waits for Confirm. Sales filter by client and type.'],
    ['3.5', '2026-12-13', 'Knows who is who (general manager, financial manager, factory manager, industrial engineer, data analyst). Sales only for Mohamad, Bashar and Hasan. The Lab account asks only about the lab.'],
    ['3.4', '2026-12-13', 'Says hello back. Interactive answers: number cards, charts, sortable tables. Actions: she prepares a packaging receipt and you press Confirm. Remove questions on her brain page.'],
    ['3.3', '2026-12-12', 'ATIC open to everyone. Her brain page only for Hasan, Mohamad, Dr. Hiyam and Yasser. Arabic listening on calls.'],
    ['3.2', '2026-12-12', 'Smarter: knows packaging stock and shortages, one-day view (today / yesterday), a router that picks the right data for each question (trucks, packaging, lab, plan...).'],
    ['3.1', '2026-12-12', 'Jarvis look inside the website, long memory of the whole history (month by month), versions.'],
    ['3.0', '2026-12-12', 'Tools: she reads any data herself (production, plan, finished goods, loadings, lab, receipts, materials, sales). Tables, links, follow-ups, learning (👍 👎 Teach her), voice only on calls, ATIC Brain page.'],
    ['2.0', '2026-12-12', 'Cloud brain on Groq (GPT-OSS 120B and others), Arabic and English, hologram.'],
    ['1.0', '2026-12-11', 'First version: website answer engine (Ask ATIC) and an AI inside the browser.']
  ] };
  /* the AI sometimes writes a wrong year (2022, 2024): the data starts in 2026, so a date before 2026 gets this year */
  function fixDates(a) {
    var yr = new Date(Date.now() + 4 * 3600e3).getUTCFullYear();
    ['from', 'to', 'date'].forEach(function (k) { var v = a[k]; if (typeof v !== 'string') return; var m = v.match(/^(\d{4})-(\d\d)-(\d\d)/); if (!m) { if (/^\s*$/.test(v)) delete a[k]; return; } if (+m[1] < 2026 || +m[1] > yr + 1) a[k] = yr + '-' + m[2] + '-' + m[3]; });
    if (a.from && a.to && a.from > a.to) { var t = a.from; a.from = a.to; a.to = t; }
    return a;
  }
  window.ATIC_TOOLS = { defs: TOOL_DEFS, run: async function (name, args) { var f = TOOLS[name]; if (!f) return 'Unknown tool ' + name; args = fixDates(args || {}); try { return await f(args); } catch (e) { return 'Could not read it: ' + (e.message || e); } } };
  function mount() {
    if (window.ATIC_NO_ASK_BTN) { if (!document.getElementById('asstCss')) { var s0 = document.createElement('style'); s0.id = 'asstCss'; s0.textContent = css; document.head.appendChild(s0); } return; }
    if (document.querySelector('.asst-btn')) return;
    /* 12 Dec 2026: the old "Ask ATIC" chat button is hidden. Only her button stays, for the people allowed to talk to her. */
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    if (window.ATIC && ATIC.brainOK && ATIC.brainOK(A.profile)) { var cb = document.createElement('a'); cb.className = 'asst-btn'; cb.href = 'brain.html'; cb.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/></svg>ATIC'; cb.title = 'ATIC, the factory AI'; document.body.appendChild(cb); }
    return;
    var b = document.createElement('button');
    var w = null;
    b.onclick = function () {
      if (w) { w.remove(); w = null; return; }
      w = document.createElement('div'); w.className = 'asst'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-label', 'Ask ATIC');
      w.innerHTML = '<header><b>✦ Ask ATIC</b><span><button type="button" data-big title="Bigger / smaller" aria-label="Bigger window">⤢</button><button type="button" data-h title="Menu" aria-label="Menu">⌂</button><button type="button" data-x aria-label="Close">×</button></span></header><div class="log" id="asLog"></div><form><input id="asIn" placeholder="Type a question or tap a button…" autocomplete="off"><button>Send</button></form>';
      document.body.appendChild(w);
      var log = w.querySelector('#asLog');
      function draw() { log.innerHTML = LOG.map(function (m, i) { return m.o ? '<div class="opts' + (i < LOG.length - 1 ? ' old' : '') + '">' + m.o.map(function (o) { return '<button type="button" data-act="' + esc(o[1]) + '">' + esc(o[0]) + '</button>'; }).join('') + '</div>' : (m.h ? '<div class="m a rc">' + m.h + '</div>' : '<div class="m ' + m.c + '">' + esc(m.t) + '</div>'); }).join(''); log.scrollTop = 1e9; log.querySelectorAll('[data-act]').forEach(function (x) { x.onclick = function () { go(x.textContent, function () { return run(x.dataset.act); }); }; }); }
      async function go(label, fn) {
        if (busy) return; busy = true; LOG.push({ c: 'u', t: label }, { c: 'a', t: '…' }); draw();
        try { var r = await fn(); LOG.pop(); LOG.push({ c: 'a', t: r.t, h: r.h }); if (r.o && r.o.length) LOG.push({ o: r.o }); }
        catch (e) { LOG.pop(); LOG.push({ c: 'e', t: 'Something went wrong: ' + (e.message || e) }, { o: [HOME] }); }
        busy = false; draw();
      }
      if (!LOG.length) { var first = (((A.profile || {}).full_name || '').split(' ')[0]) || ''; LOG.push({ c: 'a', t: 'Hi ' + first + '! 👋 What do you want to know today?' }, { o: menu() }); }
      draw();
      w.querySelector('[data-x]').onclick = function () { w.remove(); w = null; };
      try { if (localStorage.getItem('asstBig') === '1') w.classList.add('big'); } catch (e) {}
      w.querySelector('[data-big]').onclick = function () { w.classList.toggle('big'); try { localStorage.setItem('asstBig', w.classList.contains('big') ? '1' : '0'); } catch (e) {} };
      w.querySelector('[data-h]').onclick = function () { go('🏠 Menu', function () { return run('menu'); }); };
      var f = w.querySelector('form'), inp = w.querySelector('#asIn'); inp.focus();
      f.onsubmit = function (e) { e.preventDefault(); var q = inp.value.trim(); if (q) { inp.value = ''; go(q, function () { return typed(q); }); } };
    };
  }
  (function wait() { if (A.profile) mount(); else setTimeout(wait, 400); })();
})();
