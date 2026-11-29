/* ATIC packaging materials (29 Nov 2026).
   Stock = last inventory count (converted to pieces) + receipts − used.
   Used = cartons packed in the Line actuals × the per-carton recipe (from the Odoo BoMs) + samples + breakage.
   Saved in app_docs "packaging": { items, recipes, counts, receipts, orders, lead, damage, brand }. */
(function () {
  var A, P, ACT = [], S = { tab: 'stock', grp: 'used' }, TODAY = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
  var BRANDS = ['Yamama', 'Haley', 'Al Mouneh', 'Momento', 'Layla Khanum', 'AQT'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function n(v, d) { if (v == null || isNaN(v)) return '–'; var x = Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * Math.pow(10, d == null ? 1 : d)) / Math.pow(10, d == null ? 1 : d); return x.toLocaleString('en-US'); }
  function nice(d) { if (!d) return ''; var p = d.split('-'); return +p[2] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+p[1] - 1]; }
  function addDays(d, k) { var t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); }
  function item(id) { return P.items.filter(function (i) { return i.id === id; })[0] || { id: id, name: id, group: '?' }; }
  function lastCount() { return (P.counts || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).pop(); }
  function bottleOf(rec) { return Object.keys(rec || {}).filter(function (k) { return /^btl|^gal|^humCup/.test(k); })[0]; }
  function capOf(rec) { return Object.keys(rec || {}).filter(function (k) { return /^cap|^humLid/.test(k); })[0]; }
  function labelOf(rec) { return Object.keys(rec || {}).filter(function (k) { return /^lbl(?!Neck)|^humSleeve/.test(k); })[0]; }

  /* samples and breakage written in the daily report (until they are typed on the Breakage tab) */
  function fromNotes(a) {
    var t = a.notes || '', o = { bottle: null, sample: null, src: 'report' }, m;
    if ((m = t.match(/[Dd]amage (\d+) bottles?/)) || (m = t.match(/[Dd]amage (\d+)\b/)) || (m = t.match(/[Bb]reakage (\d+)/))) o.bottle = +m[1];
    if ((m = t.match(/[Bb]ottle samples? (\d+)( per size)?/)) || (m = t.match(/\b[Ss]amples? (\d+)\b/))) o.sample = +m[1] * (m[2] ? (a.runs || []).filter(function (r) { return r.boxes > 0; }).length : 1);
    if (/[Dd]amage[^.]*not supplied/.test(t) && o.bottle == null) o.bottleMissing = true;
    return o;
  }
  function dmg(a) { var d = (P.damage || {})[a.id]; if (d) return Object.assign({ src: 'typed' }, d); return fromNotes(a); }

  /* everything packed from the count onward */
  function compute() {
    var c = lastCount(), from = c ? c.date : '9999', used = {}, rec = {}, days = {}, rows = [], miss = {}, iDays = {}, mainOf = {};
    ACT.filter(function (a) { return a.date >= from; }).forEach(function (a) {
      var runs = (a.runs || []).filter(function (r) { return r.boxes > 0 && !r.prepOnly; }), d = dmg(a), first = true;
      runs.forEach(function (r) {
        var br = (P.brand || {})[a.id + '|' + r.product + '|' + r.size] || 'Yamama', key = r.product + '|' + r.size + '|' + br, R = P.recipes[key], u = {};
        if (!R) { miss[key] = (miss[key] || 0) + r.boxes; rows.push({ a: a, r: r, brand: br, key: key, u: null }); return; }
        Object.keys(R).forEach(function (k) { u[k] = (u[k] || 0) + R[k] * r.boxes; });
        if (first) { /* samples: a filled, capped, labelled bottle; breakage: an empty bottle lost */
          var b = bottleOf(R), cp = capOf(R), lb = labelOf(R), s = d.sample || 0, br2 = d.bottle || 0;
          if (b) u[b] = (u[b] || 0) + s + br2; if (cp) u[cp] = (u[cp] || 0) + s; if (lb) u[lb] = (u[lb] || 0) + s; first = false;
        }
        Object.keys(u).forEach(function (k) { used[k] = (used[k] || 0) + u[k]; (iDays[k] = iDays[k] || {})[a.date] = 1; var mo = mainOf[k] = mainOf[k] || {}; mo[key] = (mo[key] || 0) + r.boxes; });
        days[a.date] = 1; rows.push({ a: a, r: r, brand: br, key: key, u: u });
      });
    });
    (P.receipts || []).filter(function (x) { return x.date >= from; }).forEach(function (x) { rec[x.item] = (rec[x.item] || 0) + x.qty; });
    var adj = {}; (P.adjust || []).filter(function (x) { return x.date >= from; }).forEach(function (x) { adj[x.item] = (adj[x.item] || 0) + x.qty; });
    var nd = Object.keys(days).length, last = Object.keys(days).sort().pop();
    return { count: c, from: from, used: used, rec: rec, nDays: nd, last: last, rows: rows, miss: miss, iDays: iDays, mainOf: mainOf, adj: adj };
  }
  function stockRows(C) {
    var oo = {}; (P.orders || []).forEach(function (o) { oo[o.item] = (oo[o.item] || 0) + (o.left || 0); });
    return P.items.map(function (i) {
      var cnt = C.count && C.count.qty[i.id], got = C.rec[i.id] || 0, use = C.used[i.id] || 0, ad = C.adj[i.id] || 0, base = cnt == null ? (ad || got ? 0 : null) : cnt, now = base == null ? null : base + got + ad - use;
      var dU = Object.keys(C.iDays[i.id] || {}).length, perDay = dU ? use / dU : 0, left = perDay > 0 && now != null ? now / perDay : null, lead = (P.lead || {})[i.id];
      var leadP = lead != null ? lead * 6 / 7 : null; /* production days in the lead time (Friday off) */
      var st = base == null ? 'nocount' : !(perDay > 0) ? 'idle' : left < (leadP || 0) ? 'red' : left < (leadP || 0) + 12 ? 'amber' : 'ok';
      var mk = Object.keys(C.mainOf[i.id] || {}).sort(function (a, b) { return C.mainOf[i.id][b] - C.mainOf[i.id][a]; })[0], per1 = mk ? P.recipes[mk][i.id] : null;
      var enough = per1 && now != null ? { ctn: now / per1, of: mk.split('|').slice(0, 2).join(' ') } : null;
      if (perDay > 0 && !(C.iDays[i.id] || {})[C.last]) st = 'notnow';
      if ((st === 'red' || st === 'amber') && (oo[i.id] || 0) > 0) st = st === 'red' ? 'chase' : 'chaseS';
      return { i: i, cnt: cnt, got: got, ad: ad, use: use, now: now, perDay: perDay, dU: dU, left: left, lead: lead, onOrder: oo[i.id] || 0, st: st, enough: enough };
    });
  }
  var STC = { chase: '<span class="chip order">On order, chase it</span>', chaseS: '<span class="chip soon">On order, check date</span>', red: '<span class="chip order">Order now</span>', amber: '<span class="chip soon">Order soon</span>', ok: '<span class="chip ok">OK</span>', idle: '<span class="chip idle">Not used lately</span>', notnow: '<span class="chip idle">Not running now</span>', nocount: '<span class="chip idle">Not counted</span>' };

  function vStock(C) {
    var R = stockRows(C), red = R.filter(function (x) { return x.st === 'red' || x.st === 'chase'; }), amb = R.filter(function (x) { return x.st === 'amber' || x.st === 'chaseS'; });
    var h = '<div class="kpis" style="margin-bottom:14px"><div class="kpi"><span class="l">Last count</span><span class="v">' + (C.count ? nice(C.count.date) : '–') + '</span><span class="small muted">converted to pieces</span></div>' +
      '<div class="kpi"><span class="l">Taken off up to</span><span class="v">' + (C.last ? nice(C.last) : '–') + '</span><span class="small muted">' + C.nDays + ' production day' + (C.nDays === 1 ? '' : 's') + ' from the Line actuals</span></div>' +
      '<div class="kpi order"><span class="l">Order now</span><span class="v">' + red.length + '</span><span class="small muted">runs out before a new order can arrive</span></div>' +
      '<div class="kpi soon"><span class="l">Order soon</span><span class="v">' + amb.length + '</span><span class="small muted">within about 2 weeks of that</span></div></div>';
    if (Object.keys(C.miss).length) h += '<div class="banner note" style="margin-bottom:12px">No packaging recipe yet for: ' + Object.keys(C.miss).map(function (k) { return '<b>' + esc(k.replace(/\|/g, ' ')) + '</b> (' + n(C.miss[k]) + ' cartons)'; }).join(', ') + '. Those cartons are not taken off.</div>';
    if (A.canWrite) h += recvPanel(R) + adjPanel(R);
    var groups = ['Bottles', 'Caps', 'Labels', 'Cartons', 'Partitions', 'Wrapping'];
    h += '<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px">' + ['all', 'used'].concat(groups).map(function (g) { return '<button class="btn' + (S.grp === g ? ' primary' : '') + '" data-grp="' + g + '" style="padding:5px 12px">' + (g === 'all' ? 'All' : g === 'used' ? 'In use now' : g) + '</button>'; }).join('') + '</div>';
    h += '<div class="tablewrap"><table class="rec"><thead><tr><th>Item</th><th class="n">Counted ' + (C.count ? nice(C.count.date) : '') + '</th><th class="n">Received</th><th class="n">Changed by hand</th><th class="n">Used</th><th class="n">Now (pieces)</th><th class="n">Enough for</th><th class="n">Use per day</th><th class="n">Days left</th><th class="n">Lead time</th><th class="n">On order</th><th>Status</th></tr></thead><tbody>';
    groups.forEach(function (g) {
      var rs = R.filter(function (x) { return x.i.group === g && (S.grp === 'all' || S.grp === g || (S.grp === 'used' && x.perDay > 0)); });
      rs.sort(function (a, b) { var o = { red: 0, chase: 0, amber: 1, chaseS: 1, ok: 2, notnow: 3, idle: 4, nocount: 5 }; return (o[a.st] - o[b.st]) || ((a.left == null ? 1e9 : a.left) - (b.left == null ? 1e9 : b.left)); });
      if (!rs.length) return;
      h += '<tr><td colspan="12" style="background:var(--surface-2);font-weight:700;font-size:12px;letter-spacing:.06em;text-transform:uppercase">' + g + '</td></tr>';
      rs.forEach(function (x) {
        h += '<tr><td><b>' + esc(x.i.name) + '</b>' + (x.i.note ? '<div class="small muted">' + esc(x.i.note) + '</div>' : '') + '</td><td class="n">' + n(x.cnt) + '</td><td class="n">' + (x.got ? '+' + n(x.got) : '') + '</td><td class="n">' + (x.ad ? (x.ad > 0 ? '+' : '−') + n(Math.abs(x.ad)) : '') + '</td><td class="n">' + (x.use ? '−' + n(x.use) : '') + '</td><td class="n"><b>' + n(x.now) + '</b></td><td class="n">' + (x.enough ? n(x.enough.ctn) + ' <span class="small muted">ctn ' + esc(x.enough.of) + '</span>' : '') + '</td><td class="n">' + (x.perDay ? n(x.perDay) : '') + '</td><td class="n">' + (x.left != null ? '<b>' + n(x.left, 0) + '</b>' : '') + '</td><td class="n">' + (x.lead != null ? x.lead + ' d' : '<span class="muted">?</span>') + '</td><td class="n">' + (x.onOrder ? n(x.onOrder) : '') + '</td><td>' + STC[x.st] + '</td></tr>';
      });
    });
    h += '</tbody></table></div><p class="hint" style="margin-top:10px">Now = counted + received − used. Used = cartons packed (Line actuals) × the per-carton recipe + bottle samples + breakage. Enough for = how many cartons of the product that uses it most. Use per day = average on the days it was used; days left = production days at that pace. Lead time = how long this supplier usually takes in Odoo. "Order now" = runs out before a new order would arrive. "Not running now" = its product was not packed on the last production day, so days left are not judged; look at "Enough for".</p>';
    return h;
  }

  function unitsOf(i) { var o = [['1', 'pieces']]; (i.count || []).forEach(function (c) { if (c.per > 1 && !o.some(function (x) { return x[0] === String(c.per); })) o.push([String(c.per), c.unit + 's (' + n(c.per) + ' each)']); }); return o; }
  function recvPanel(R) {
    var opts = R.slice().sort(function (a, b) { return a.i.group === b.i.group ? (a.i.name < b.i.name ? -1 : 1) : (a.i.group < b.i.group ? -1 : 1); }).map(function (x) { return '<option value="' + x.i.id + '"' + (S.rItem === x.i.id ? ' selected' : '') + '>' + esc(x.i.group + ' · ' + x.i.name) + '</option>'; }).join('');
    var it = item(S.rItem || (R[0] && R[0].i.id));
    var h = '<details class="panel" style="margin-bottom:8px;padding:12px 16px"' + (S.recvOpen ? ' open' : '') + ' id="recvBox"><summary style="cursor:pointer;font-weight:700">＋ Add a delivery (something we received)</summary>' +
      '<div class="row" style="gap:8px;align-items:flex-end;margin-top:10px"><label class="small">Item<br><select id="rItem" style="padding:7px;max-width:340px">' + opts + '</select></label>' +
      '<label class="small">How many<br><input id="rQty" type="number" min="0" style="width:120px;padding:7px"></label>' +
      '<label class="small">In<br><select id="rUnit" style="padding:7px">' + unitsOf(it).map(function (u) { return '<option value="' + u[0] + '">' + esc(u[1]) + '</option>'; }).join('') + '</select></label>' +
      '<label class="small">Date received<br><input id="rDate" type="date" value="' + TODAY + '" style="padding:6px"></label>' +
      '<label class="small">From / note<br><input id="rNote" placeholder="supplier, PO…" style="width:200px;padding:7px"></label><button class="btn primary" id="rSave">Add</button></div>';
    var L = (P.receipts || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    if (L.length) h += '<div class="tablewrap" style="margin-top:12px"><table class="rec"><thead><tr><th>Date</th><th>Item</th><th class="n">Pieces</th><th>From / note</th><th>By</th><th></th></tr></thead><tbody>' + L.map(function (r) { var k = (P.receipts || []).indexOf(r); return '<tr><td>' + nice(r.date) + '</td><td>' + esc(item(r.item).name) + '</td><td class="n">' + n(r.qty) + '</td><td class="small">' + esc(r.ref || '') + '</td><td class="small muted">' + esc(r.by || '') + '</td><td><button class="btn ghost" data-rdel="' + k + '" style="padding:2px 8px" title="Delete this delivery">✕</button></td></tr>'; }).join('') + '</tbody></table></div>';
    else h += '<p class="small muted" style="margin:10px 0 0">No deliveries added since the count yet.</p>';
    return h + '</details>';
  }
  function adjPanel(R) {
    var opts = R.slice().sort(function (a, b) { return a.i.group === b.i.group ? (a.i.name < b.i.name ? -1 : 1) : (a.i.group < b.i.group ? -1 : 1); }).map(function (x) { return '<option value="' + x.i.id + '">' + esc(x.i.group + ' · ' + x.i.name) + ' (now ' + n(x.now) + ')</option>'; }).join('');
    var h = '<details class="panel" style="margin-bottom:12px;padding:12px 16px"' + (S.adjOpen ? ' open' : '') + ' id="adjBox"><summary style="cursor:pointer;font-weight:700">Change the stock by hand</summary><p class="hint" style="margin:8px 0">Found more or less than the page says, or something arrived that is not in Odoo (stretch film, pallets…)? Change it here. It is kept with your name and the reason.</p>' +
      '<div class="row" style="gap:8px;align-items:flex-end"><label class="small">Item<br><select id="adjItem" style="padding:7px;max-width:340px">' + opts + '</select></label>' +
      '<label class="small">What<br><select id="adjMode" style="padding:7px"><option value="set">It is now (counted)</option><option value="add">Add</option><option value="sub">Remove</option></select></label>' +
      '<label class="small">Pieces<br><input id="adjQty" type="number" min="0" style="width:120px;padding:7px"></label>' +
      '<label class="small">Reason<br><input id="adjNote" placeholder="e.g. delivery, recount, damaged" style="width:220px;padding:7px"></label>' +
      '<label class="small">Date<br><input id="adjDate" type="date" value="' + TODAY + '" style="padding:6px"></label><button class="btn primary" id="adjSave">Save</button></div>';
    var L = (P.adjust || []).slice(-8).reverse();
    if (L.length) h += '<div class="small muted" style="margin-top:10px">Last changes: ' + L.map(function (x) { return nice(x.date) + ' ' + esc(item(x.item).name) + ' ' + (x.qty > 0 ? '+' : '−') + n(Math.abs(x.qty)) + (x.note ? ' (' + esc(x.note) + ')' : '') + (x.by ? ' · ' + esc(x.by) : ''); }).join(' · ') + '</div>';
    return h + '</details>';
  }

  /* ---------- Daily use + traceability (lot) ---------- */
  var RAWM = null; /* raw materials model, built from the same Line actuals */
  function rawFor(a) {
    try {
      if (!RAWM || !window.ATICEngine || !ATICEngine.recipeUseSec) return null;
      var x = ATICEngine.recipeUseSec(RAWM.model, a.date); if (!x) return null;
      return x[a.sec === 'S1' ? 'SEC-1' : 'SEC-2'] || null;
    } catch (e) { return null; }
  }
  function rawName(id) { var m = RAWM && RAWM.model.materials.filter(function (x) { return x.id === id; })[0]; return m ? m.name + ' (' + m.unit + ')' : id; }
  function runsIn(C) {
    var q = (S.lot || '').trim().toLowerCase();
    return C.rows.filter(function (x) {
      if (q) return String(x.a.lot || '').toLowerCase().indexOf(q) >= 0 || (x.a.id || '').indexOf(q) >= 0;
      return x.a.date >= S.from && x.a.date <= S.to;
    });
  }
  function vUsage(C) {
    var days = Object.keys(ACT.reduce(function (o, a) { if (a.date >= C.from) o[a.date] = 1; return o; }, {})).sort();
    if (!S.from) { S.from = S.to = days[days.length - 1] || TODAY; }
    var yest = addDays(TODAY, -1);
    var h = '<p class="hint" style="margin:0 0 10px">What the line used, for one day or from a day until today. Each line run carries its <b>lot</b>: search a lot to see every packaging item and raw material that went into it.</p>';
    h += '<div class="row" style="gap:6px;margin-bottom:12px;align-items:flex-end">' +
      [['Today', TODAY, TODAY], ['Yesterday', yest, yest], ['Last production day', days[days.length - 1], days[days.length - 1]], ['Last 7 days', addDays(TODAY, -6), TODAY], ['Since the count', C.from, TODAY]].map(function (b) { var on = !S.lot && S.from === b[1] && S.to === b[2]; return '<button class="btn' + (on ? ' primary' : '') + '" data-rng="' + b[1] + '|' + b[2] + '" style="padding:5px 12px">' + b[0] + '</button>'; }).join('') +
      '<label class="small" style="margin-left:8px">From<br><input type="date" id="uFrom" value="' + (S.from || '') + '" style="padding:5px"></label><label class="small">To<br><input type="date" id="uTo" value="' + (S.to || '') + '" style="padding:5px"></label>' +
      '<label class="small" style="margin-left:8px">Search a lot<br><input id="uLot" placeholder="e.g. 26330-1" value="' + esc(S.lot || '') + '" style="padding:6px;width:150px"></label>' + (S.lot ? '<button class="btn" id="uLotX" style="padding:5px 10px">Clear</button>' : '') + '</div>';
    var rs = runsIn(C);
    if (!rs.length) return h + '<div class="panel"><p class="muted" style="margin:0">' + (S.lot ? 'No lot matches "' + esc(S.lot) + '".' : 'Nothing packed ' + (S.from === S.to ? 'on ' + nice(S.from) : 'from ' + nice(S.from) + ' to ' + nice(S.to)) + ' in the Line actuals yet.') + '</p></div>';
    /* totals for the period */
    var tot = {}, ctn = 0; rs.forEach(function (x) { ctn += x.r.boxes; Object.keys(x.u || {}).forEach(function (k) { tot[k] = (tot[k] || 0) + x.u[k]; }); });
    h += '<div class="panel" style="margin-bottom:12px"><div style="font-weight:700;margin-bottom:8px">' + (S.lot ? 'Lot ' + esc(S.lot) : S.from === S.to ? nice(S.from) : nice(S.from) + ' → ' + nice(S.to)) + ' · ' + n(ctn) + ' cartons · ' + rs.length + ' run' + (rs.length === 1 ? '' : 's') + '</div><div class="row" style="gap:6px 22px">' +
      Object.keys(tot).sort(function (a, b) { return item(a).group < item(b).group ? -1 : item(a).group > item(b).group ? 1 : tot[b] - tot[a]; }).map(function (k) { return '<span><b>' + n(tot[k]) + '</b> <span class="small">' + esc(item(k).name) + '</span></span>'; }).join('') + '</div></div>';
    /* one card per run = one lot */
    rs.forEach(function (x) {
      var u = x.u || {}, raw = rawFor(x.a), sel = A.canWrite ? '<select data-brand="' + esc(x.a.id + '|' + x.r.product + '|' + x.r.size) + '" style="padding:3px 6px">' + BRANDS.map(function (bn) { return '<option' + (bn === x.brand ? ' selected' : '') + '>' + bn + '</option>'; }).join('') + '</select>' : esc(x.brand);
      h += '<div class="panel" style="margin-bottom:8px;padding:12px 16px"><div class="row" style="justify-content:space-between;gap:8px"><div><b>' + nice(x.a.date) + ' · ' + esc(x.a.sec === 'S1' ? 'Section 1' : 'Section 2') + ' · ' + esc(x.r.product + ' ' + x.r.size) + '</b> · ' + n(x.r.boxes) + ' cartons</div><div class="row" style="gap:8px"><span class="chip info">Lot ' + esc(x.a.lot || '–') + '</span><span class="small">Brand ' + sel + '</span></div></div>';
      h += '<div class="small" style="margin-top:8px"><b>Packaging:</b> ' + (x.u ? Object.keys(u).map(function (k) { return n(u[k]) + ' ' + esc(item(k).name); }).join(' · ') : '<span style="color:var(--amber)">no recipe for ' + esc(x.key.replace(/\|/g, ' ')) + '</span>') + '</div>';
      if (raw && Object.keys(raw.use).length) h += '<div class="small" style="margin-top:6px"><b>Raw materials</b> (batches prepared in this section that day: ' + Object.keys(raw.batches).map(function (p) { return esc(p) + ' ' + n(raw.batches[p]); }).join(', ') + '): ' + Object.keys(raw.use).map(function (m) { return n(raw.use[m], 2) + ' ' + esc(rawName(m)); }).join(' · ') + '</div>';
      h += '</div>';
    });
    return h;
  }

  function vBreak(C) {
    var seen = {}, list = C.rows.filter(function (x) { if (seen[x.a.id]) return false; seen[x.a.id] = 1; return true; }).reverse();
    var tb = 0, ts = 0;
    var h = '<p class="hint" style="margin:0 0 10px">Broken bottles and samples per day. They are read from the daily report; type or fix a number when it is missing.</p><div class="tablewrap" style="max-width:720px"><table class="rec"><thead><tr><th>Day</th><th>Section</th><th>Product</th><th class="n">Broken bottles</th><th class="n">Samples</th></tr></thead><tbody>';
    list.forEach(function (x) {
      var d = dmg(x.a), runs = (x.a.runs || []).filter(function (r) { return r.boxes > 0; });
      tb += d.bottle || 0; ts += d.sample || 0;
      var inp = function (f, v) { return A.canWrite ? '<input type="number" min="0" data-dmg="' + esc(x.a.id) + '" data-f="' + f + '" value="' + (v == null ? '' : v) + '" placeholder="' + (f === 'bottle' && d.bottleMissing ? 'missing' : '') + '" style="width:90px;text-align:right">' : n(v); };
      h += '<tr><td>' + nice(x.a.date) + '</td><td>' + (x.a.sec === 'S1' ? '1' : '2') + '</td><td>' + runs.map(function (r) { return esc(r.product + ' ' + r.size); }).join(' + ') + '</td><td class="n">' + inp('bottle', d.bottle) + '</td><td class="n">' + inp('sample', d.sample) + '</td></tr>';
    });
    return h + '<tr><td colspan="3"><b>Total</b></td><td class="n"><b>' + n(tb) + '</b></td><td class="n"><b>' + n(ts) + '</b></td></tr></tbody></table></div>';
  }

  function vRec() {
    var keys = Object.keys(P.recipes).sort(), cols = {};
    keys.forEach(function (k) { Object.keys(P.recipes[k]).forEach(function (i) { cols[i] = 1; }); });
    var h = '<p class="hint" style="margin:0 0 10px">For each product: what goes into <b>one carton</b> (bottles, caps, labels, the carton, the partition inside, and a share of the pallet and film). Cartons packed × these numbers = what is taken off the stock. From the Odoo bills of materials (per batch ÷ cartons per batch). Labels include Odoo\'s waste allowance (13 labels for 12 bottles). The counts will show if that is right.</p>';
    keys.forEach(function (k) {
      var R = P.recipes[k], p = k.split('|');
      h += '<div class="panel" style="padding:12px 14px;margin-bottom:8px"><div style="font-weight:700;margin-bottom:6px">' + esc(p[0] + ' ' + p[1]) + ' <span class="chip info" style="margin-left:6px">' + esc(p[2]) + '</span></div><div class="row" style="gap:6px 18px;flex-wrap:wrap">' +
        Object.keys(R).map(function (i) { var v = R[i]; return '<span class="small"><b>' + (v >= 1 ? n(v, 2) : '1 per ' + n(1 / v, 0) + ' cartons') + '</b> ' + esc(item(i).name) + '</span>'; }).join('') + '</div></div>';
    });
    return h;
  }

  function vCount(C) {
    var c = C.count; if (!c) return '<p class="muted">No count yet.</p>';
    var cs = (P.counts || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var h = '<p class="hint" style="margin:0 0 10px">All the packaging counts from the inventory Excel files, in pieces. The page starts from the last one (' + nice(c.date) + '). Click an item to see how its sheet line was turned into pieces.</p><div class="tablewrap"><table class="rec"><thead><tr><th>Item</th>' + cs.map(function (x) { return '<th class="n">' + nice(x.date) + '</th>'; }).join('') + '<th>How it is counted</th></tr></thead><tbody>';
    ['Bottles', 'Caps', 'Labels', 'Cartons', 'Partitions', 'Wrapping'].forEach(function (g) {
      h += '<tr><td colspan="' + (cs.length + 2) + '" style="background:var(--surface-2);font-weight:700;font-size:12px;letter-spacing:.06em;text-transform:uppercase">' + g + '</td></tr>';
      P.items.filter(function (i) { return i.group === g; }).forEach(function (i) {
        var how = (i.count || []).map(function (l) { return n(l.qty, 3) + (l.plus ? ' + ' + n(l.plus) : '') + ' ' + l.unit + (l.per > 1 ? ' × ' + n(l.per) : ''); }).join(' + ');
        h += '<tr><td><b>' + esc(i.name) + '</b></td>' + cs.map(function (x) { var v = x.qty[i.id]; return '<td class="n">' + (v == null ? '<span class="muted">–</span>' : n(v)) + '</td>'; }).join('') + '<td class="small muted">' + (how ? esc(how) : esc(i.note || 'not in the sheet')) + '</td></tr>';
      });
    });
    h += '</tbody></table></div>';
    if ((P.odooReceipts || []).length) h += '<h3 style="font-size:15px;margin:18px 0 8px">Deliveries Odoo shows after the count (not added, for checking only)</h3><div class="tablewrap"><table class="rec"><thead><tr><th>Date</th><th>Item</th><th class="n">Pieces</th><th>Order</th></tr></thead><tbody>' + P.odooReceipts.map(function (r) { return '<tr><td>' + nice(r.date) + '</td><td>' + esc(item(r.item).name) + '</td><td class="n">' + n(r.qty) + '</td><td class="small">' + esc(r.ref) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    h += '<h3 style="font-size:15px;margin:18px 0 8px">Open orders (Odoo, ' + nice(P.odooAt) + ')</h3><div class="tablewrap"><table class="rec"><thead><tr><th>Order</th><th>Supplier</th><th>Item</th><th class="n">Still to come</th><th>Ordered</th><th>Due</th><th>Note</th></tr></thead><tbody>' + (P.orders || []).map(function (o) { return '<tr><td>' + esc(o.ref) + '</td><td>' + esc(o.supplier) + '</td><td>' + esc(item(o.item).name) + '</td><td class="n">' + n(o.left) + '</td><td>' + nice(o.ordered) + '</td><td>' + (o.due ? nice(o.due) : '<span class="muted">–</span>') + '</td><td class="small">' + esc(o.note) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    return h;
  }

  var TABS = [['stock', 'Stock'], ['usage', 'Daily use & lots'], ['breakage', 'Breakage'], ['recipes', 'What one carton takes'], ['count', 'All counts & orders']];
  function render() {
    var C = compute(), m = $('#main');
    var h = '<div class="row" style="justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:10px;margin-bottom:14px"><div><h1 style="font-size:26px;margin:0">Packaging materials</h1><p class="muted" style="margin:4px 0 0">From the ' + (C.count ? nice(C.count.date) : '–') + ' count, minus what the line packed' + (C.last ? ' up to ' + nice(C.last) : '') + '. Raw materials are not touched.</p></div></div>';
    h += '<div class="row" style="gap:6px;margin-bottom:14px;flex-wrap:wrap">' + TABS.map(function (t) { return '<a class="btn' + (S.tab === t[0] ? ' primary' : '') + '" href="#' + t[0] + '" style="text-decoration:none">' + t[1] + '</a>'; }).join('') + '</div>';
    h += S.tab === 'usage' ? vUsage(C) : S.tab === 'breakage' ? vBreak(C) : S.tab === 'recipes' ? vRec() : S.tab === 'count' ? vCount(C) : vStock(C);
    m.innerHTML = h;
    $$('[data-grp]').forEach(function (b) { b.onclick = function () { S.grp = b.dataset.grp; render(); }; });
    $$('[data-rng]').forEach(function (b) { b.onclick = function () { var p = b.dataset.rng.split('|'); S.from = p[0]; S.to = p[1]; S.lot = ''; render(); }; });
    if ($('#uFrom')) { $('#uFrom').onchange = function () { S.from = this.value; if (S.to < S.from) S.to = S.from; S.lot = ''; render(); }; $('#uTo').onchange = function () { S.to = this.value; S.lot = ''; render(); }; $('#uLot').onkeydown = function (e) { if (e.key === 'Enter') { S.lot = this.value; render(); } }; $('#uLot').onchange = function () { S.lot = this.value; render(); }; }
    if ($('#uLotX')) $('#uLotX').onclick = function () { S.lot = ''; render(); };
    if ($('#recvBox')) $('#recvBox').ontoggle = function () { S.recvOpen = this.open; };
    if ($('#rItem')) $('#rItem').onchange = function () { S.rItem = this.value; S.recvOpen = true; render(); };
    if ($('#rSave')) $('#rSave').onclick = function () {
      var id = $('#rItem').value, v = Number($('#rQty').value), per = Number($('#rUnit').value) || 1;
      if (!(v > 0)) { A.toast('Type how many were received'); return; }
      P.receipts = (P.receipts || []).concat([{ date: $('#rDate').value || TODAY, item: id, qty: Math.round(v * per * 1000) / 1000, ref: $('#rNote').value.trim() + (per > 1 ? (($('#rNote').value.trim() ? ' · ' : '') + v + ' × ' + per) : ''), by: (A.profile && (A.profile.full_name || A.profile.username)) || '', at: new Date().toISOString() }]);
      S.recvOpen = true; S.rItem = id; save();
    };
    $$('[data-rdel]').forEach(function (b) { b.onclick = function () { var k = +b.dataset.rdel, r = P.receipts[k]; if (!r || !confirm('Delete the delivery of ' + n(r.qty) + ' ' + item(r.item).name + ' on ' + nice(r.date) + '?')) return; P.receipts.splice(k, 1); S.recvOpen = true; save(); }; });
    if ($('#adjBox')) $('#adjBox').ontoggle = function () { S.adjOpen = this.open; };
    if ($('#adjSave')) $('#adjSave').onclick = function () {
      var id = $('#adjItem').value, mode = $('#adjMode').value, v = Number($('#adjQty').value), note = $('#adjNote').value.trim(), date = $('#adjDate').value || TODAY;
      if (!(v >= 0) || $('#adjQty').value === '') { A.toast('Type the number of pieces'); return; }
      var row = stockRows(compute()).filter(function (x) { return x.i.id === id; })[0], q = mode === 'set' ? v - (row.now || 0) : mode === 'add' ? v : -v;
      if (!q) { A.toast('No change'); return; }
      P.adjust = (P.adjust || []).concat([{ date: date, item: id, qty: Math.round(q * 1000) / 1000, note: (mode === 'set' ? 'set to ' + v + (note ? ', ' : '') : '') + note, by: (A.profile && (A.profile.full_name || A.profile.username)) || '', at: new Date().toISOString() }]);
      S.adjOpen = true; save();
    };
    $$('[data-brand]').forEach(function (s) { s.onchange = function () { P.brand = P.brand || {}; if (s.value === 'Yamama') delete P.brand[s.dataset.brand]; else P.brand[s.dataset.brand] = s.value; save(); }; });
    $$('[data-dmg]').forEach(function (inp) { inp.onchange = function () { var id = inp.dataset.dmg, a = ACT.filter(function (x) { return x.id === id; })[0], cur = (P.damage || {})[id] || (function () { var f = fromNotes(a); return { bottle: f.bottle, sample: f.sample }; })(); cur[inp.dataset.f] = inp.value === '' ? null : +inp.value; P.damage = P.damage || {}; P.damage[id] = cur; save(); }; });
  }
  function buildRaw() {
    if (!RAWM || !RAWM.D || !RAWM.D.baseline || !window.ATICEngine) { RAWM = null; return; }
    var days = {}, secs = {};
    ACT.forEach(function (a) { var sec = a.sec === 'S1' ? 'SEC-1' : 'SEC-2'; (secs[a.date] = secs[a.date] || {})[sec] = 1; (a.runs || []).forEach(function (r) { var b = Number(r.batches) || 0; if (b > 0 && r.product) { var k = r.product + '|' + sec; days[a.date] = days[a.date] || {}; days[a.date][k] = (days[a.date][k] || 0) + b; } }); });
    try { RAWM.model = ATICEngine.buildModel(RAWM.D.baseline, { materials: RAWM.D.materials, recipes: RAWM.D.recipes, plan: RAWM.D.plan, actualDays: days, actualSections: secs }); } catch (e) { RAWM = null; }
  }
  async function save() { try { await A.docs.save('packaging', P); A.toast('Saved'); } catch (e) { A.toast('Could not save: ' + (e.message || e)); } render(); }

  async function load() {
    var d = await A.sb.from('app_docs').select('data').eq('name', 'packaging').maybeSingle();
    P = (d.data && d.data.data) || null;
    var a = await A.sb.from('planner_docs').select('id,data').eq('coll', 'actuals');
    try {
      var docs = (await A.sb.from('app_docs').select('name,data').in('name', ['baseline', 'materials', 'recipes', 'plan'])).data || [], D = {}; docs.forEach(function (x) { D[x.name] = x.data; });
      RAWM = { D: D };
    } catch (e) { RAWM = null; }
    ACT = (a.data || []).map(function (x) { var o = x.data || {}; o.id = x.id; o.date = o.date || x.id.slice(0, 10); o.sec = o.sec || x.id.slice(11); if (!o.runs) o.runs = [{ product: o.product, size: o.size, boxes: o.boxes }]; return o; }).sort(function (x, y) { return x.id < y.id ? -1 : 1; });
  }
  window.ATICPackaging = {
    start: async function () {
      A = await ATIC.boot({ page: 'packaging', area: 'packaging', subs: [] }); if (!A) return;
      await load();
      if (!P) { $('#main').innerHTML = '<div class="panel"><h2>Packaging is not set up yet</h2><p class="muted">The packaging data has not been loaded.</p></div>'; return; }
      var h0 = location.hash.slice(1); if (TABS.some(function (t) { return t[0] === h0; })) S.tab = h0;
      window.addEventListener('hashchange', function () { var h = location.hash.slice(1); if (TABS.some(function (t) { return t[0] === h; })) { S.tab = h; render(); } });
      buildRaw(); render();
      A.sb.channel('pkg-' + Math.random().toString(36).slice(2)).on('postgres_changes', { event: '*', schema: 'public', table: 'app_docs', filter: 'name=eq.packaging' }, async function () { await load(); buildRaw(); render(); }).subscribe();
    },
    _compute: function () { return compute(); }, _rows: function () { return stockRows(compute()); }
  };
})();
