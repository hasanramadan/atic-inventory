/* ATIC packaging materials (29 Nov 2026).
   Stock = last inventory count (converted to pieces) + receipts − used.
   Used = cartons packed in the Line actuals × the per-carton recipe (from the Odoo BoMs) + samples + breakage.
   Saved in app_docs "packaging": { items, recipes, counts, receipts, orders, lead, damage, brand }. */
(function () {
  var A, P, ACT = [], LD = {}, S = { tab: 'overview', grp: 'all', ovAll: true }, TODAY = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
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
    var c = lastCount(), from = c ? (c.after ? addDays(c.date, 1) : c.date) : '9999', used = {}, rec = {}, days = {}, rows = [], miss = {}, iDays = {}, mainOf = {}, usedBy = {};
    /* 16 Dec 2026: opening stock of today = everything packed up to yesterday */
    ACT.forEach(function (a) { var inStock = a.date >= from && a.date < TODAY;
      var runs = (a.runs || []).filter(function (r) { return r.boxes > 0 && !r.prepOnly; }), d = dmg(a), first = true;
      runs.forEach(function (r) {
        var br = (P.brand || {})[a.id + '|' + r.product + '|' + r.size] || 'Yamama', key = r.product + '|' + r.size + '|' + br, R = P.recipes[key], u = {};
        if (!R) { if (inStock) miss[key] = (miss[key] || 0) + r.boxes; rows.push({ a: a, r: r, brand: br, key: key, u: null }); return; }
        Object.keys(R).forEach(function (k) { u[k] = (u[k] || 0) + R[k] * r.boxes; });
        if (first) { /* samples: a filled, capped, labelled bottle; breakage: an empty bottle lost */
          var b = bottleOf(R), cp = capOf(R), lb = labelOf(R), s = d.sample || 0, br2 = d.bottle || 0;
          if (b) u[b] = (u[b] || 0) + s + br2; if (cp) u[cp] = (u[cp] || 0) + s; if (lb) u[lb] = (u[lb] || 0) + s; first = false;
        }
        if (inStock) Object.keys(u).forEach(function (k) { used[k] = (used[k] || 0) + u[k]; (iDays[k] = iDays[k] || {})[a.date] = 1; var mo = mainOf[k] = mainOf[k] || {}; mo[key] = (mo[key] || 0) + r.boxes; var ub = usedBy[k] = usedBy[k] || {}; ub[key] = (ub[key] || 0) + u[k]; });
        if (inStock) days[a.date] = 1; rows.push({ a: a, r: r, brand: br, key: key, u: u, inStock: inStock });
      });
    });
    (P.receipts || []).filter(function (x) { return x.date >= from && x.date < TODAY; }).forEach(function (x) { rec[x.item] = (rec[x.item] || 0) + x.qty; });
    var adj = {}; (P.adjust || []).filter(function (x) { return x.date >= from; }).forEach(function (x) { adj[x.item] = (adj[x.item] || 0) + x.qty; });
    var nd = Object.keys(days).length, last = Object.keys(days).sort().pop();
    var pd = Object.keys(rows.reduce(function (o, x) { if (x.u) o[x.a.date] = 1; return o; }, {})).sort(), recentDays = pd.slice(-10), lastProd = pd[pd.length - 1] || null, rUse = {}, rDays = {}, rMain = {};
    rows.forEach(function (x) { if (!x.u || recentDays.indexOf(x.a.date) < 0) return; Object.keys(x.u).forEach(function (k) { rUse[k] = (rUse[k] || 0) + x.u[k]; (rDays[k] = rDays[k] || {})[x.a.date] = 1; var m = rMain[k] = rMain[k] || {}; m[x.key] = (m[x.key] || 0) + x.r.boxes; }); });
    return { count: c, from: from, used: used, rec: rec, nDays: nd, last: last, rows: rows, miss: miss, iDays: iDays, mainOf: mainOf, adj: adj, usedBy: usedBy, rUse: rUse, rDays: rDays, rMain: rMain, lastProd: lastProd, recentFrom: recentDays[0] || null };
  }
  function stockRows(C) {
    var oo = {}; (P.orders || []).forEach(function (o) { oo[o.item] = (oo[o.item] || 0) + (o.left || 0); });
    return P.items.map(function (i) {
      var cnt = C.count && C.count.qty[i.id], got = C.rec[i.id] || 0, use = C.used[i.id] || 0, ad = C.adj[i.id] || 0, base = cnt == null ? (ad || got ? 0 : null) : cnt, now = base == null ? null : base + got + ad - use;
      var dU = Object.keys(C.rDays[i.id] || {}).length, perDay = dU ? (C.rUse[i.id] || 0) / dU : 0, left = perDay > 0 && now != null ? now / perDay : null, lead = (P.lead || {})[i.id];
      var leadP = lead != null ? lead * 6 / 7 : null; /* production days in the lead time (Friday off) */
      var st = base == null ? 'nocount' : !(perDay > 0) ? 'idle' : left < (leadP || 0) ? 'red' : left < (leadP || 0) + 12 ? 'amber' : 'ok';
      var MO = C.rMain[i.id] || C.mainOf[i.id] || {}, mk = Object.keys(MO).sort(function (a, b) { return MO[b] - MO[a]; })[0], per1 = mk ? P.recipes[mk][i.id] : null;
      var enough = per1 && now != null ? { ctn: now / per1, of: mk.split('|').slice(0, 2).join(' ') } : null;
      if (perDay > 0 && !(C.rDays[i.id] || {})[C.lastProd]) st = 'notnow';
      if ((st === 'red' || st === 'amber') && (oo[i.id] || 0) > 0) st = st === 'red' ? 'chase' : 'chaseS';
      return { i: i, cnt: cnt, got: got, ad: ad, use: use, now: now, perDay: perDay, dU: dU, left: left, lead: lead, onOrder: oo[i.id] || 0, st: st, enough: enough };
    });
  }
  var STC = { chase: '<span class="chip order">On order, ask for delivery</span>', chaseS: '<span class="chip soon">On order</span>', red: '<span class="chip order">Order now</span>', amber: '<span class="chip soon">Order soon</span>', ok: '<span class="chip ok">OK</span>', idle: '<span class="chip idle">Not used lately</span>', notnow: '<span class="chip idle">Not running now</span>', nocount: '<span class="chip idle">Not counted</span>' };

  function vStock(C) {
    var R = stockRows(C), red = R.filter(function (x) { return x.st === 'red' || x.st === 'chase'; }), amb = R.filter(function (x) { return x.st === 'amber' || x.st === 'chaseS'; });
    var h = '<div class="kpis" style="margin-bottom:14px"><div class="kpi"><span class="l">Last count</span><span class="v">' + (C.count ? nice(C.count.date) : '–') + '</span><span class="small muted">converted to pieces</span></div>' +
      '<div class="kpi"><span class="l">Taken off up to</span><span class="v">' + (C.last ? nice(C.last) : '–') + '</span><span class="small muted">' + C.nDays + ' production day' + (C.nDays === 1 ? '' : 's') + ' from the Line actuals</span></div>' +
      '<div class="kpi order"><span class="l">Order now</span><span class="v">' + red.length + '</span><span class="small muted">runs out before a new order can arrive</span></div>' +
      '<div class="kpi soon"><span class="l">Order soon</span><span class="v">' + amb.length + '</span><span class="small muted">within about 2 weeks of that</span></div></div>';
    if (Object.keys(C.miss).length) h += '<div class="banner note" style="margin-bottom:12px">No packaging recipe yet for: ' + Object.keys(C.miss).map(function (k) { return '<b>' + esc(k.replace(/\|/g, ' ')) + '</b> (' + n(C.miss[k]) + ' cartons)'; }).join(', ') + '. Those cartons are not taken off.</div>';
    h += '<p class="hint" style="margin:0 0 10px">The same numbers as the Overview, as one table you can sort through or export: one row per item. Use it to correct a number by hand (below) or to send the stock to someone.</p>';
    if (A.canWrite) h += adjPanel(R);
    var groups = ['Bottles', 'Caps', 'Labels', 'Cartons', 'Partitions', 'Wrapping'];
    h += '<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px">' + ['all'].concat(groups).map(function (g) { return '<button class="btn' + (S.grp === g ? ' primary' : '') + '" data-grp="' + g + '" style="padding:5px 12px">' + (g === 'all' ? 'All' : g) + '</button>'; }).join('') + '</div>';
    h += '<div class="tablewrap"><table class="rec"><thead><tr><th>Item</th><th class="n">Counted ' + (C.count ? nice(C.count.date) : '') + '</th><th class="n">Received</th><th class="n">Changed by hand</th><th class="n">Used</th><th class="n">Now (pieces)</th><th class="n">Enough for</th><th class="n">Use per day</th><th class="n">Days left</th><th class="n">Lead time</th><th class="n">Expected</th><th>Status</th></tr></thead><tbody>';
    groups.forEach(function (g) {
      var rs = R.filter(function (x) { return x.i.group === g && (S.grp === 'all' || S.grp === g || (S.grp === 'used' && x.perDay > 0)); });
      rs.sort(function (a, b) { var o = { red: 0, chase: 0, amber: 1, chaseS: 1, ok: 2, notnow: 3, idle: 4, nocount: 5 }; return (o[a.st] - o[b.st]) || ((a.left == null ? 1e9 : a.left) - (b.left == null ? 1e9 : b.left)); });
      if (!rs.length) return;
      h += '<tr><td colspan="12" style="background:var(--surface-2);font-weight:700;font-size:12px;letter-spacing:.06em;text-transform:uppercase">' + g + '</td></tr>';
      rs.forEach(function (x) {
        h += '<tr><td><b>' + esc(x.i.name) + '</b>' + (x.i.note ? '<div class="small muted">' + esc(x.i.note) + '</div>' : '') + '</td><td class="n">' + n(x.cnt) + '</td><td class="n">' + (x.got ? '+' + n(x.got) : '') + '</td><td class="n">' + (x.ad ? (x.ad > 0 ? '+' : '−') + n(Math.abs(x.ad)) : '') + '</td><td class="n">' + (x.use ? '−' + n(x.use) : '') + '</td><td class="n"><b>' + n(x.now) + '</b></td><td class="n">' + (x.enough ? n(x.enough.ctn) + ' <span class="small muted">ctn ' + esc(x.enough.of) + '</span>' : '') + '</td><td class="n">' + (x.perDay ? n(x.perDay) : '') + '</td><td class="n">' + (x.left != null ? '<b>' + n(x.left, 0) + '</b>' : '') + '</td><td class="n">' + (x.lead != null ? x.lead + ' d' : '<span class="muted">?</span>') + (A.canWrite ? ' <button class="btn ghost" data-lead="' + x.i.id + '" title="Change the lead time" style="padding:0 5px;font-size:12px">✎</button>' : '') + '</td><td class="n">' + (x.onOrder ? n(x.onOrder) : '') + '</td><td>' + STC[x.st] + '</td></tr>';
      });
    });
    h += '</tbody></table></div><p class="hint" style="margin-top:10px">Now = counted + received − used. Used = cartons packed (Line actuals) × the per-carton recipe + bottle samples + breakage. Enough for = how many cartons of the product that uses it most. Use per day = average on the days it was used; days left = production days at that pace. Lead time = how long this supplier usually takes in Odoo. "Order now" = runs out before a new order would arrive. "Not running now" = its product was not packed on the last production day, so days left are not judged; look at "Enough for".</p>';
    return h;
  }

  function unitsOf(i) { var o = [['1', 'pieces']]; (i.count || []).forEach(function (c) { if (c.per > 1 && !o.some(function (x) { return x[0] === String(c.per); })) o.push([String(c.per), c.unit + 's (' + n(c.per) + ' each)']); }); return o; }
  function itemOpts(sel) { return P.items.slice().sort(function (a, b) { return a.group === b.group ? (a.name < b.name ? -1 : 1) : (a.group < b.group ? -1 : 1); }).map(function (i) { return '<option value="' + i.id + '"' + (sel === i.id ? ' selected' : '') + '>' + esc(i.group + ' · ' + i.name) + '</option>'; }).join(''); }
  function formRow(pfx, it, dateLbl, extra) {
    return '<div class="row" style="gap:8px;align-items:flex-end;margin-top:10px"><label class="small">Item<br><select id="' + pfx + 'Item" style="padding:7px;max-width:340px">' + itemOpts(it.id) + '</select></label>' +
      '<label class="small">How many<br><input id="' + pfx + 'Qty" type="number" min="0" style="width:120px;padding:7px"></label>' +
      '<label class="small">In<br><select id="' + pfx + 'Unit" style="padding:7px">' + unitsOf(it).map(function (u) { return '<option value="' + u[0] + '">' + esc(u[1]) + '</option>'; }).join('') + '</select></label>' +
      '<label class="small">' + dateLbl + '<br><input id="' + pfx + 'Date" type="date" value="' + (pfx === 'r' ? TODAY : '') + '" style="padding:6px"></label>' +
      '<label class="small">Supplier / PO / note<br><input id="' + pfx + 'Note" style="width:200px;padding:7px"></label>' + (extra || '') + '<button class="btn primary" id="' + pfx + 'Save">Add</button></div>';
  }
  function vRecv() {
    var it = item(S.rItem || P.items[0].id), it2 = item(S.eItem || P.items[0].id), h = '';
    h += '<div class="row" style="gap:8px;margin-bottom:10px"><button class="btn primary" id="slipBtn">Import a delivery slip (PDF)</button><input type="file" id="slipFile" accept=".pdf" hidden><span class="small muted">The Odoo slip (WH/IN/…) is read, you check it, and it is added below. What is still to come on that order goes to Expected.</span></div>';
    h += '<div class="panel" style="margin-bottom:14px"><h3 style="font-size:16px;margin:0">Received</h3><p class="hint" style="margin:4px 0 0">What arrived since the last count. It is added to the stock.</p>' + (A.canWrite ? formRow('r', it, 'Date received') : '');
    var L = (P.receipts || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    h += L.length ? '<div class="tablewrap" style="margin-top:12px"><table class="rec"><thead><tr><th>Date</th><th>Item</th><th class="n">Pieces</th><th>Supplier / note</th><th>By</th><th></th></tr></thead><tbody>' + L.map(function (r) { var k = P.receipts.indexOf(r); return '<tr><td>' + nice(r.date) + '</td><td>' + esc(item(r.item).name) + '</td><td class="n">' + n(r.qty) + '</td><td class="small">' + esc(r.ref || '') + '</td><td class="small muted">' + esc(r.by || '') + '</td><td>' + (A.canWrite ? '<button class="btn ghost" data-rdel="' + k + '" style="padding:2px 8px" title="Delete">✕</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="small muted" style="margin:12px 0 0">Nothing added since the count yet.</p>';
    h += '</div>';
    h += '<div class="panel"><h3 style="font-size:16px;margin:0">Expected (what we might receive)</h3><p class="hint" style="margin:4px 0 0">Orders on the way. They are not in the stock until they arrive: press <b>Arrived</b> and they move to Received.</p>' + (A.canWrite ? formRow('e', it2, 'Expected date') : '');
    var E = (P.orders || []).slice().sort(function (a, b) { return (a.due || '9') < (b.due || '9') ? -1 : 1; });
    h += E.length ? '<div class="tablewrap" style="margin-top:12px"><table class="rec"><thead><tr><th>Expected</th><th>Item</th><th class="n">Pieces</th><th>Supplier / note</th><th></th></tr></thead><tbody>' + E.map(function (o) { var k = P.orders.indexOf(o), late = o.due && o.due < TODAY; return '<tr><td>' + (o.due ? nice(o.due) + (late ? ' <span class="chip order" style="padding:0 6px">late</span>' : '') : '<span class="muted">no date</span>') + '</td><td>' + esc(item(o.item).name) + '</td><td class="n">' + n(o.left) + '</td><td class="small">' + esc([o.supplier, o.ref, o.note].filter(Boolean).join(' · ')) + '</td><td style="white-space:nowrap">' + (A.canWrite ? '<button class="btn" data-earr="' + k + '" style="padding:2px 10px">Arrived</button> <button class="btn ghost" data-edel="' + k + '" style="padding:2px 8px" title="Delete">✕</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="small muted" style="margin:12px 0 0">Nothing expected yet.</p>';
    return h + '</div>';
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
  function peTxt(a, r) {
    if (r && r.pe && r.pe.length) return ' · <span class="pe">' + r.pe.map(function (q) { return 'P ' + (q.p ? nice(q.p) : '?') + ' · E ' + (q.e ? nice(q.e) : '?') + (r.pe.length > 1 && q.ctn ? ' (' + n(q.ctn) + ' ctn)' : ''); }).join(' + ') + '</span>';
    var t = a.notes || '', re = /P\s*(\d{1,2})\/(\d{1,2})\/(\d{4})[,;]?\s*E\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/g, m, out = [];
    while ((m = re.exec(t))) out.push('P ' + m[1] + '/' + m[2] + '/' + m[3] + ' · E ' + m[4] + '/' + m[5] + '/' + m[6]);
    if (!out.length) { var ld = ((LD.byActual || {})[a.id] || []).filter(function (x) { return x.product === r.product && x.size === r.size; })[0]; if (ld) ld.pe.forEach(function (q) { out.push('P ' + (q.p ? nice(q.p) : '?') + ' · E ' + (q.e ? nice(q.e) : '?')); }); }
    return out.length ? ' · <span class="pe">' + out.join(' + ') + '</span>' : '';
  }
  function vUsage(C) {
    var days = Object.keys(ACT.reduce(function (o, a) { o[a.date] = 1; return o; }, {})).sort();
    if (!S.from) { S.from = S.to = days[days.length - 1] || TODAY; }
    var yest = addDays(TODAY, -1);
    var h = '<p class="hint" style="margin:0 0 10px">What the line used, for any day or period since the Line Planner started (' + nice(days[0] || TODAY) + '). Each line run carries its <b>lot</b>: search a lot to see every packaging item and raw material that went into it.</p>';
    h += '<div class="row" style="gap:6px;margin-bottom:12px;align-items:flex-end">' +
      [['Today', TODAY, TODAY], ['Yesterday', yest, yest], ['Last production day', days[days.length - 1], days[days.length - 1]], ['Last 7 days', addDays(TODAY, -6), TODAY], ['This month', TODAY.slice(0, 8) + '01', TODAY], ['Last month', (function () { var d = new Date(TODAY + 'T00:00:00Z'); d.setUTCDate(0); return d.toISOString().slice(0, 8) + '01'; })(), (function () { var d = new Date(TODAY + 'T00:00:00Z'); d.setUTCDate(0); return d.toISOString().slice(0, 10); })()], ['Since the count', C.from, TODAY], ['Everything', days[0] || TODAY, TODAY]].map(function (b) { var on = !S.lot && S.from === b[1] && S.to === b[2]; return '<button class="btn' + (on ? ' primary' : '') + '" data-rng="' + b[1] + '|' + b[2] + '" style="padding:5px 12px">' + b[0] + '</button>'; }).join('') +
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
      h += '<div class="panel" style="margin-bottom:8px;padding:12px 16px"><div class="row" style="justify-content:space-between;gap:8px"><div><b>' + nice(x.a.date) + ' · ' + esc(x.a.sec === 'S1' ? 'Section 1' : 'Section 2') + ' · ' + esc(x.r.product + ' ' + x.r.size) + '</b> · ' + n(x.r.boxes) + ' cartons' + peTxt(x.a, x.r) + '</div><div class="row" style="gap:8px"><span class="chip info">Lot ' + esc(x.a.lot || '–') + '</span><span class="small">Brand ' + sel + '</span></div></div>';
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
    var bo = function (k) { var b = k.split('|')[2]; return b === 'Yamama' ? '0' : '1' + b; }, keys = Object.keys(P.recipes).sort(function (a, b) { var x = bo(a) + a, y = bo(b) + b; return x < y ? -1 : 1; }), W = A.canWrite;
    var h = '<p class="hint" style="margin:0 0 10px">For each product: what goes into <b>one carton</b> (bottles, caps, labels, the carton, the partition inside, and a share of the pallet and film). Cartons packed × these numbers = what is taken off the stock. Started from the Odoo bills of materials.' + (W ? ' Press <b>Edit</b> on a product to change it.' : '') + '</p>';
    keys.forEach(function (k) {
      var R = P.recipes[k], p = k.split('|'), ed = W && S.editRec === k;
      h += '<div class="panel" style="padding:12px 14px;margin-bottom:8px' + (ed ? ';border-color:var(--brand)' : '') + '"><div class="row" style="justify-content:space-between;margin-bottom:6px"><div style="font-weight:700">' + esc(p[0] + ' ' + p[1]) + ' <span class="chip info" style="margin-left:6px">' + esc(p[2]) + '</span></div>' + (W ? (ed ? '<button class="btn primary" id="rDone" style="padding:3px 12px">Done</button>' : '<button class="btn" data-redit="' + esc(k) + '" style="padding:3px 12px">Edit</button>') : '') + '</div>';
      if (!ed) {
        h += '<div class="row" style="gap:6px 18px;flex-wrap:wrap">' + Object.keys(R).map(function (i) { var v = R[i]; return '<span class="small"><b>' + (v >= 1 ? n(v, 2) : '1 per ' + n(1 / v, 0) + ' cartons') + '</b> ' + esc(item(i).name) + '</span>'; }).join('') + (Object.keys(R).length ? '' : '<span class="small muted">Nothing yet</span>') + '</div>';
      } else {
        h += '<table class="rec" style="max-width:640px"><tbody>' + Object.keys(R).map(function (i) {
          var v = R[i], small = v < 1;
          return '<tr><td>' + esc(item(i).name) + '</td><td class="n" style="white-space:nowrap">' + (small ? '1 per <input type="number" min="0" step="any" data-rk="' + esc(k) + '" data-rv="' + i + '" data-per="1" value="' + Math.round(1 / v) + '" style="width:80px;padding:4px;text-align:right"> cartons' : '<input type="number" min="0" step="any" data-rk="' + esc(k) + '" data-rv="' + i + '" value="' + (Math.round(v * 1000) / 1000) + '" style="width:80px;padding:4px;text-align:right"> per carton') + '</td><td><button class="btn ghost" data-rk="' + esc(k) + '" data-rx="' + i + '" style="padding:2px 8px" title="Remove">✕</button></td></tr>';
        }).join('') + '</tbody></table>' +
          '<div class="row" style="gap:6px;margin-top:10px"><select data-raddi="' + esc(k) + '" style="padding:5px;max-width:300px">' + itemOpts('') + '</select><input type="number" min="0" step="any" data-raddq="' + esc(k) + '" placeholder="per carton" style="width:100px;padding:5px"><button class="btn" data-radd="' + esc(k) + '" style="padding:4px 10px">Add item</button></div>';
      }
      h += '</div>';
    });
    if (W) h += '<details class="panel" style="padding:12px 14px"><summary style="cursor:pointer;font-weight:700">＋ New product</summary><div class="row" style="gap:6px;margin-top:8px"><input id="rcP" placeholder="Product (GM, BW…)" style="width:140px;padding:5px"><input id="rcS" placeholder="Size (750ml, 300ml, 1L…)" style="width:170px;padding:5px"><select id="rcB" style="padding:5px">' + BRANDS.map(function (b) { return '<option>' + b + '</option>'; }).join('') + '</select><button class="btn" id="rcNew">Add product</button></div><p class="small muted" style="margin:6px 0 0">Use the same product code and size as the Line actuals (for example GM and 750ml).</p></details>';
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
    if ((P.odooOrders || []).length) h += '<h3 style="font-size:15px;margin:18px 0 8px">Open orders in Odoo on ' + nice(P.odooAt) + ' (for checking only)</h3><div class="tablewrap"><table class="rec"><thead><tr><th>Order</th><th>Supplier</th><th>Item</th><th class="n">Still to come</th><th>Ordered</th><th>Due</th><th>Note</th></tr></thead><tbody>' + (P.odooOrders || []).map(function (o) { return '<tr><td>' + esc(o.ref) + '</td><td>' + esc(o.supplier) + '</td><td>' + esc(item(o.item).name) + '</td><td class="n">' + n(o.left) + '</td><td>' + nice(o.ordered) + '</td><td>' + (o.due ? nice(o.due) : '<span class="muted">–</span>') + '</td><td class="small">' + esc(o.note) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    return h;
  }

  /* ---------- Overview: one clear card per item, like the raw materials ---------- */
  function usedFor(id) { var ks = Object.keys(P.recipes).filter(function (k) { return P.recipes[k][id]; }), y = ks.filter(function (k) { return /\|Yamama$/.test(k); }).map(function (k) { var p = k.split('|'); return p[0] + ' ' + p[1]; }).sort(), o = {}; ks.forEach(function (k) { var b = k.split('|')[2]; if (b !== 'Yamama') o[b] = 1; }); var ob = Object.keys(o); return y.length || ob.length ? [y.join(', ') + (ob.length ? (y.length ? ' (also ' : '(') + ob.join(', ') + ')' : '')] : []; }
  /* Stock report: one clean page to read the packaging stock (for management) */
  var PGROUPS = ['Bottles', 'Caps', 'Labels', 'Cartons', 'Partitions', 'Wrapping'];
  function gOf(i) { var g = String(i.group || ''); return PGROUPS.filter(function (x) { return g.toLowerCase().indexOf(x.toLowerCase().replace(/s$/, '')) >= 0; })[0] || g || 'Other'; }
  function vReport(C) {
    var R = stockRows(C).filter(function (x) { return x.now != null; }), last = C.lastProd;
    var LBL = { red: 'Order now', chase: 'On order · chase', amber: 'Order soon', chaseS: 'On order · check date', ok: 'Enough', notnow: 'Not used now', idle: 'Not in use', nocount: 'Not counted' };
    var cls = function (st) { return st === 'red' || st === 'chase' ? 'order' : st === 'amber' || st === 'chaseS' ? 'soon' : st === 'ok' ? 'ok' : 'idle'; };
    var groups = PGROUPS;
    SV.css(); SV.rerender = render;
    var ALL = R; R = ALL.filter(function (x) { return (!SV.st.cat || gOf(x.i) === SV.st.cat) && (!SV.st.status || cls(x.st) === SV.st.status); });
    var cnt = function (c) { return ALL.filter(function (x) { return cls(x.st) === c; }).length; };
    var row = function (x) { var c = cls(x.st), days = x.perDay > 0 ? x.now / x.perDay : null, pct = days == null ? 0 : Math.min(100, days / 60 * 100), lead = x.lead != null ? x.lead * 6 / 7 : null;
      return '<div class="srow s-' + c + '"><div class="sname"><b>' + esc(x.i.name) + '</b><span>pieces' + (x.got ? ' · received +' + n(x.got) : '') + (x.onOrder ? ' · on order ' + n(x.onOrder) : '') + '</span></div>' +
        '<div class="snum"><b>' + n(x.now) + '</b><span>now</span></div>' +
        '<div class="sflow"><span>Counted ' + nice(C.count.date) + ' <b>' + n(x.cnt != null ? x.cnt : 0) + '</b></span><span>Used since <b>' + n(x.use) + '</b></span></div>' +
        '<div class="scover"><div class="sbar"><i style="width:' + pct + '%"></i>' + (lead ? '<em style="left:' + Math.min(100, lead / 60 * 100) + '%" title="Lead time ' + x.lead + ' days"></em>' : '') + '</div><span>' + (days != null ? 'About <b>' + Math.round(days) + '</b> production days' : 'Not used at the moment') + (x.lead != null ? ' · order takes ' + x.lead + ' d' : '') + '</span></div>' +
        '<div class="sst"><span class="spill">' + (LBL[x.st] || x.st) + '</span></div></div>'; };
    var css = '<style>.srep .shead{display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:12px;padding:22px 24px;border-radius:18px;background:linear-gradient(135deg,#5a2d12,#b9682f 60%,#e8955b);color:#fff;box-shadow:0 18px 40px -24px rgba(90,45,18,.7)}.srep .shead h1{margin:0;font:700 28px Montserrat,sans-serif;color:#fff}.srep .shead p{margin:4px 0 0;opacity:.9}' +
      '.srep .skpi{display:flex;gap:10px;flex-wrap:wrap}.srep .skpi div{background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.25);border-radius:12px;padding:8px 14px;min-width:92px}.srep .skpi b{display:block;font:700 22px Montserrat,sans-serif}.srep .skpi span{font-size:12px;opacity:.9}' +
      '.srep h3{font:600 15px Montserrat,sans-serif;margin:22px 4px 8px;color:#2a1b12}.srep .slist{background:#fff;border:1px solid #eee3da;border-radius:16px;overflow:hidden}' +
      '.srow{display:grid;grid-template-columns:minmax(170px,1.4fr) 110px minmax(150px,1fr) minmax(170px,1.2fr) 140px;gap:14px;align-items:center;padding:14px 18px;border-top:1px solid #f3ece6;border-left:4px solid #cfe3d8}.srow:first-child{border-top:0}.srow:hover{background:#fcf8f5}' +
      '.srow .sname b{display:block;font-size:15px}.srow .sname span,.srow .snum span,.srow .sflow{font-size:12px;color:#7b6f66}.srow .snum b{display:block;font:700 22px Montserrat,sans-serif;color:#1d140e}.srow .sflow{display:flex;flex-direction:column;gap:2px}.srow .sflow b{color:#1d140e}' +
      '.sbar{position:relative;height:8px;border-radius:6px;background:#f1ece8;margin-bottom:5px}.sbar i{position:absolute;left:0;top:0;bottom:0;border-radius:6px;background:#2f9e6c}.sbar em{position:absolute;top:-3px;width:2px;height:14px;background:#8a7d74}.scover span{font-size:12.5px;color:#4a3d35}' +
      '.spill{display:inline-block;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;background:#e6f4ec;color:#1f7a4d}.s-order{border-left-color:#d64545}.s-order .spill{background:#fde8e8;color:#b42318}.s-order .sbar i{background:#d64545}.s-soon{border-left-color:#e0a21a}.s-soon .spill{background:#fff3d6;color:#8a5a00}.s-soon .sbar i{background:#e0a21a}.s-idle{border-left-color:#e2dcd7;opacity:.8}.s-idle .spill{background:#f1eeeb;color:#6b5f57}' +
      '@media (max-width:900px){.srow{grid-template-columns:1fr 1fr}.srow .sname{grid-column:1/-1}}@media print{.subbar,.rail,#ioFab,.askfab{display:none!important}.srow{break-inside:avoid}}</style>';
    var h = css + '<div class="srep"><div class="shead"><div><h1>Packaging · stock report</h1><p>Counted ' + (C.count ? nice(C.count.date) + ' ' + C.count.date.slice(0, 4) : '') + ', plus deliveries, minus what the line packed' + (last ? ' up to ' + nice(last) : '') + '</p></div>' +
      '<div class="skpi">' + [['order', 'Order now'], ['soon', 'Order soon'], ['ok', 'Enough']].map(function (k) { return '<div data-sv="status:' + k[0] + '" class="' + (SV.st.status === k[0] ? 'on' : '') + '" title="Show only these"><b>' + cnt(k[0]) + '</b><span>' + k[1] + '</span></div>'; }).join('') + '<div data-sv="status:" class="' + (!SV.st.status ? 'on' : '') + '"><b>' + ALL.length + '</b><span>Items</span></div></div></div>';
    var cc = {}; ALL.forEach(function (x) { if (!SV.st.status || cls(x.st) === SV.st.status) { var g = gOf(x.i); cc[g] = (cc[g] || 0) + 1; } });
    h += '<div class="svbar">' + SV.chips(SV.pkgCats, cc, 'pk') + '<div class="row" style="gap:8px">' + SV.viewToggle() + '<button class="btn" onclick="window.print()">🖨 Print / PDF</button></div></div>';
    if (!R.length) return h + '<div class="panel" style="margin-top:14px"><p class="muted" style="margin:0">Nothing matches. <a href="#report" data-sv="cat:">Show all</a></p></div></div>';
    if (SV.st.view !== 'list') {
      var tile = function (x) { var c = cls(x.st), days = x.perDay > 0 ? x.now / x.perDay : null, used = x.perDay > 0 && x.st !== 'notnow';
        return SV.tile({ name: x.i.name, kind: SV.pkgKind(gOf(x.i)), pct: days == null ? (x.now > 0 ? 55 : 0) : Math.min(100, days / 60 * 100), st: used ? c : 'idle', stLabel: LBL[x.st] || x.st, big: n(x.now), unit: 'pcs',
          line: days != null ? 'About <b>' + Math.round(days) + '</b> production days' : 'Not used at the moment',
          tip: 'Counted ' + nice(C.count.date) + ': ' + n(x.cnt != null ? x.cnt : 0) + ' · used since: ' + n(x.use) + (x.got ? ' · received: ' + n(x.got) : '') + (x.lead != null ? ' · a new order takes ' + x.lead + ' days' : '') }); };
      var byD = function (a, b) { var ua = a.perDay > 0 && a.st !== 'notnow', ub = b.perDay > 0 && b.st !== 'notnow'; if (ua !== ub) return ub - ua; var da = a.perDay > 0 ? a.now / a.perDay : 1e9, db = b.perDay > 0 ? b.now / b.perDay : 1e9; return da - db || a.i.name.localeCompare(b.i.name); };
      groups.concat(['Other']).forEach(function (g) { var L = R.filter(function (x) { return gOf(x.i) === g; }).sort(byD); if (!L.length) return;
        h += '<div class="svgrp">' + g + '<small>' + L.length + ' · ' + L.filter(function (x) { return x.perDay > 0 && x.st !== 'notnow'; }).length + ' in use now</small></div><div class="svshelf">' + L.map(tile).join('') + '</div>'; });
      return h + '<p class="small muted" style="margin:16px 4px">Each shape is filled to how long the stock lasts at the recent pace: full = 60 production days or more. Red needs ordering now, yellow soon. Hover a tile for the count and what was used since.</p></div>';
    }
    var inUse = R.filter(function (x) { return x.perDay > 0 && x.st !== 'notnow'; }), other = R.filter(function (x) { return !(x.perDay > 0 && x.st !== 'notnow'); });
    var byDays = function (a, b) { var da = a.perDay > 0 ? a.now / a.perDay : 1e9, db = b.perDay > 0 ? b.now / b.perDay : 1e9; return da - db; };
    groups.concat(['Other']).forEach(function (g) { var L = inUse.filter(function (x) { return gOf(x.i) === g; }).sort(byDays); if (L.length) h += '<h3>' + g + '</h3><div class="slist">' + L.map(row).join('') + '</div>'; });
    if (other.length) h += '<h3>Not used at the moment</h3><div class="slist">' + other.sort(function (a, b) { return a.i.name.localeCompare(b.i.name); }).map(row).join('') + '</div>';
    return h + '<p class="small muted" style="margin:12px 4px">The bar shows production days of stock at the recent pace (full bar = 60 days); the grey mark is the time a new order takes.</p></div>';
  }
  function vOver(C) {
    SV.css(); SV.rerender = render;
    var R0 = stockRows(C).filter(function (x) { return S.ovAll ? x.cnt != null || x.got || x.ad : x.perDay > 0; });
    var cc = {}; R0.forEach(function (x) { var g = gOf(x.i); cc[g] = (cc[g] || 0) + 1; });
    var R = R0.filter(function (x) { return !SV.st.cat || gOf(x.i) === SV.st.cat; });
    var o = { red: 0, chase: 0, amber: 1, chaseS: 1, ok: 2, notnow: 3, idle: 4, nocount: 5 }, gi = function (x) { var k = PGROUPS.indexOf(gOf(x.i)); return k < 0 ? 99 : k; };
    R.sort(function (a, b) { return (gi(a) - gi(b)) || ((b.perDay > 0) - (a.perDay > 0)) || (o[a.st] - o[b.st]) || a.i.name.localeCompare(b.i.name); });
    var h = '<div class="row" style="justify-content:space-between;margin-bottom:12px"><p class="hint" style="margin:0">Everything counted, the items the Line is using first (pace from the last 10 production days, ' + (C.recentFrom ? nice(C.recentFrom) + ' to ' + nice(C.lastProd) : '–') + '). Each card: what was <b>counted</b>, what came in, what the line <b>used</b> since then (cartons packed × what one carton takes), and what we <b>should have now</b>.</p></div>';
    h += SV.chips(SV.pkgCats, cc, 'pk');
    var lastG = null;
    h += '<div class="pgrid">' + R.map(function (x) {
      var g = gOf(x.i), hd = ''; if (g !== lastG) { lastG = g; var k = R.filter(function (y) { return gOf(y.i) === g; }).length; hd = '<div class="svgrp" style="grid-column:1/-1;margin:' + (h.length && x !== R[0] ? '14px' : '4px') + ' 2px 0">' + esc(g) + '<small>' + k + ' item' + (k === 1 ? '' : 's') + '</small></div>'; }
      return hd + (function () {
      var ub = C.usedBy[x.i.id] || {}, by = Object.keys(ub).sort(function (a, b) { return ub[b] - ub[a]; }), uf = usedFor(x.i.id);
      return '<div class="pcard st-' + x.st + '"><div class="row" style="justify-content:space-between;gap:6px"><div><div class="small muted" style="letter-spacing:.06em;text-transform:uppercase">' + esc(x.i.group) + '</div><h3>' + esc(x.i.name) + '</h3></div>' + STC[x.st] + '</div>' +
        '<div class="pbig"><span class="small muted">Opening ' + nice(TODAY) + '</span><b>' + n(x.now) + '</b><span class="small muted">pieces</span></div>' +
        '<div class="pflow"><div><span>Counted ' + (C.count ? nice(C.count.date) : '') + '</span><b>' + n(x.cnt) + '</b></div><div class="op">+</div><div><span>Received</span><b>' + n(x.got) + '</b></div>' + (x.ad ? '<div class="op">±</div><div><span>Changed by hand</span><b>' + (x.ad > 0 ? '+' : '−') + n(Math.abs(x.ad)) + '</b></div>' : '') + '<div class="op">−</div><div><span>Used</span><b>' + n(x.use) + '</b></div><div class="op">=</div><div><span>Opening ' + nice(TODAY) + '</span><b>' + n(x.now) + '</b></div></div>' +
        (by.length ? '<div class="small" style="margin-top:8px"><b>Used by</b> <span class="muted">since ' + nice(C.from) + '</span>: ' + by.map(function (k) { var p = k.split('|'); return esc(p[0] + ' ' + p[1]) + ' ' + n(ub[k]); }).join(' · ') + '</div>' : '') +
        (function () { var lr = C.rows.filter(function (q) { return q.u && q.u[x.i.id] > 0; }), ld = lr.map(function (q) { return q.a.date; }).sort().pop(); if (!ld) return ''; var on = {}, tot = 0; lr.filter(function (q) { return q.a.date === ld; }).forEach(function (q) { var k = q.r.product + ' ' + q.r.size; on[k] = (on[k] || 0) + q.u[x.i.id]; tot += q.u[x.i.id]; });
          return '<div class="small" style="margin-top:4px"><b>Last used</b> ' + nice(ld) + (ld === addDays(TODAY, -1) ? ' (yesterday)' : ld === TODAY ? ' (today)' : '') + ': <b>' + n(tot) + '</b>' + (Object.keys(on).length > 1 || true ? ' · ' + Object.keys(on).map(function (k) { return esc(k) + ' ' + n(on[k]); }).join(' · ') : '') + '</div>'; })() +
        '<div class="small" style="margin-top:8px">' + (x.enough ? 'Enough for about <b>' + n(x.enough.ctn) + '</b> cartons of ' + esc(x.enough.of) : '') + (x.left != null ? ' · about <b>' + n(x.left, 0) + '</b> production days' : '') + (x.lead != null ? ' · a new order takes about <b>' + x.lead + '</b> days' : '') + (x.onOrder ? ' · <b>' + n(x.onOrder) + '</b> expected' : '') + '</div></div>';
      })();
    }).join('') + '</div>';
    return h;
  }


  /* ---------- Count check: one count against the next, like the raw materials ---------- */
  function winOf(c, next) { return { from: c.after ? addDays(c.date, 1) : c.date, to: next.after ? next.date : addDays(next.date, -1) }; }
  function checkPeriod(a, b) {
    var w = winOf(a, b), used = {}, ctn = 0, days = {};
    ACT.forEach(function (x) {
      if (x.date < w.from || x.date > w.to) return; var d = dmg(x), first = true;
      (x.runs || []).filter(function (r) { return r.boxes > 0 && !r.prepOnly; }).forEach(function (r) {
        var br = (P.brand || {})[x.id + '|' + r.product + '|' + r.size] || 'Yamama', R = P.recipes[r.product + '|' + r.size + '|' + br]; if (!R) return;
        Object.keys(R).forEach(function (k) { used[k] = (used[k] || 0) + R[k] * r.boxes; });
        if (first) { var bt = bottleOf(R), cp = capOf(R), lb = labelOf(R); if (bt) used[bt] = (used[bt] || 0) + (d.sample || 0) + (d.bottle || 0); if (cp) used[cp] = (used[cp] || 0) + (d.sample || 0); if (lb) used[lb] = (used[lb] || 0) + (d.sample || 0); first = false; }
        ctn += r.boxes; days[x.date] = 1;
      });
    });
    var rec = {}; (P.receipts || []).forEach(function (r) { if (r.date >= w.from && r.date <= (b.after ? b.date : addDays(b.date, -1))) rec[r.item] = (rec[r.item] || 0) + r.qty; });
    var rows = P.items.map(function (i) {
      var bf = a.qty[i.id], af = b.qty[i.id]; if (bf == null || af == null) return null;
      var u = used[i.id] || 0, g = rec[i.id] || 0, est = bf + g - u, gap = af - est, rel = u > 0 ? gap / u : null;
      var res = Math.abs(gap) <= Math.max(1, u * 0.03) ? 'ok' : u === 0 && gap < 0 ? 'out' : gap > 0 && (u === 0 || gap > u * 0.5) ? 'in' : Math.abs(rel == null ? 1 : rel) <= 0.10 ? 'near' : 'off';
      return { i: i, bf: bf, g: g, u: u, est: est, af: af, gap: gap, rel: rel, res: res };
    }).filter(Boolean);
    return { a: a, b: b, w: w, rows: rows, ctn: ctn, days: Object.keys(days).length };
  }
  var RES = { ok: '<span class="chip ok">Matches</span>', near: '<span class="chip soon">Close (within 10%)</span>', off: '<span class="chip order">Check</span>', 'in': '<span class="chip info">More than expected: delivery not recorded?</span>', out: '<span class="chip idle">Used, not by the Line (hummus, tape…)</span>' };
  function vCheck() {
    var cs = (P.counts || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }); if (cs.length < 2) return '<p class="muted">Needs two counts.</p>';
    var pairs = []; for (var i = 1; i < cs.length; i++) pairs.push([cs[i - 1], cs[i]]);
    var pi = S.ccPair == null ? pairs.length - 1 : Math.min(S.ccPair, pairs.length - 1), K = checkPeriod(pairs[pi][0], pairs[pi][1]);
    var R = K.rows.filter(function (r) { return S.ccAll || r.u > 0 || Math.abs(r.gap) > 0; });
    var cnt = { ok: 0, near: 0, off: 0, 'in': 0 }; K.rows.filter(function (r) { return r.u > 0; }).forEach(function (r) { cnt[r.res]++; });
    var h = '<div class="row" style="justify-content:space-between;gap:10px;margin-bottom:10px;flex-wrap:wrap"><p class="hint" style="margin:0">Last count against the next one, the same way as the raw materials: what <b>should be there</b> (counted before + received − cartons packed × what one carton takes − breakage) next to what was <b>counted</b>.</p>' +
      '<div class="row" style="gap:6px"><select id="ccPair" style="padding:7px;border-radius:9px;border:1px solid var(--line)">' + pairs.map(function (p, j) { return '<option value="' + j + '"' + (j === pi ? ' selected' : '') + '>' + nice(p[0].date) + ' → ' + nice(p[1].date) + '</option>'; }).join('') + '</select><button class="btn' + (S.ccAll ? '' : ' primary') + '" data-ccall="0">Used in this period</button><button class="btn' + (S.ccAll ? ' primary' : '') + '" data-ccall="1">Everything</button></div></div>';
    h += '<div class="small" style="margin-bottom:10px">' + nice(K.a.date) + (K.a.after ? ' (after production)' : '') + ' → ' + nice(K.b.date) + (K.b.after ? ' (after production)' : '') + ' · production days counted: <b>' + K.days + '</b> (' + nice(K.w.from) + ' to ' + nice(K.w.to) + ') · <b>' + n(K.ctn) + '</b> cartons packed · <b style="color:var(--green)">' + cnt.ok + '</b> match · <b style="color:var(--amber)">' + cnt.near + '</b> close · <b style="color:var(--red)">' + cnt.off + '</b> to check' + (cnt['in'] ? ' · <b>' + cnt['in'] + '</b> look like deliveries not recorded' : '') + '</div>';
    h += '<div class="tablewrap"><table class="rec"><thead><tr><th>Item</th><th class="n">Counted ' + nice(K.a.date) + '</th><th class="n">Received</th><th class="n">Used (cartons × per carton)</th><th class="n">Should be</th><th class="n">Counted ' + nice(K.b.date) + '</th><th class="n">Difference</th><th>Result</th></tr></thead><tbody>';
    ['Bottles', 'Caps', 'Labels', 'Cartons', 'Partitions', 'Wrapping'].forEach(function (g) {
      var rs = R.filter(function (r) { return r.i.group === g; }); if (!rs.length) return;
      h += '<tr><td colspan="8" style="background:var(--surface-2);font-weight:700;font-size:12px;letter-spacing:.06em;text-transform:uppercase">' + g + '</td></tr>';
      rs.forEach(function (r) { h += '<tr><td><b>' + esc(r.i.name) + '</b></td><td class="n">' + n(r.bf) + '</td><td class="n">' + (r.g ? '+' + n(r.g) : '') + '</td><td class="n">' + (r.u ? '−' + n(r.u) : '') + '</td><td class="n">' + n(r.est) + '</td><td class="n"><b>' + n(r.af) + '</b></td><td class="n">' + (r.gap > 0 ? '+' : r.gap < 0 ? '−' : '') + n(Math.abs(r.gap)) + (r.rel != null && Math.abs(r.gap) >= 1 ? ' <span class="small muted">(' + (r.rel > 0 ? '+' : '') + Math.round(r.rel * 100) + '%)</span>' : '') + '</td><td>' + (r.u > 0 || r.gap ? RES[r.res] : '') + '</td></tr>'; });
    });
    return h + '</tbody></table></div><p class="hint" style="margin-top:10px">A minus difference = more was used than the cartons explain (waste, breakage, losses). A big plus = something arrived that is not in Received yet. Matches = within 3% of what was used.</p>';
  }

  /* ---------- Ask ATIC on this page: answers from the packaging numbers, in the browser ---------- */
  function rcRow(dot, title, sub, badge, bcls) { return '<div class="rc-row"><i class="dot ' + dot + '"></i><div><b>' + esc(title) + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>' + (badge ? '<span class="rc-b ' + (bcls || '') + '">' + badge + '</span>' : '') + '</div>'; }
  function rcHead(t, sub) { return '<div class="rc-h"><span>' + t + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; }
  var DOT = { red: 'bad', chase: 'bad', amber: 'warn', chaseS: 'warn', ok: 'ok', notnow: 'idle', idle: 'idle', nocount: 'idle' };
  function findItems(q) {
    var t = q.toLowerCase().replace(/[^a-z0-9.؀-ۿ ]/g, ' '), toks = t.split(/\s+/).filter(Boolean);
    var syn = { cap: 'caps', caps: 'caps', label: 'label', labels: 'label', sticker: 'sticker', neck: 'neck', bottle: 'bottle', bottles: 'bottle', carton: 'carton', cartons: 'carton', box: 'carton', partition: 'partition', partitions: 'partition', film: 'film', stretch: 'stretch', pallet: 'pallet', pallets: 'pallet', tape: 'tape', grenadine: 'gm', rose: 'rw', blossom: 'bw', lemon: 'lemon', vinegar: 'vinegar', green: 'green', gold: 'gold', 'غطا': 'caps', 'اغطية': 'caps', 'لصاقات': 'label', 'كرتون': 'carton', 'قناني': 'bottle' };
    toks = toks.map(function (x) { return syn[x] || x.replace(/ml$/, ''); });
    var kinds = ['caps', 'label', 'sticker', 'neck', 'bottle', 'carton', 'partition', 'film', 'stretch', 'pallet', 'tape'], want = toks.filter(function (x) { return kinds.indexOf(x) >= 0; });
    var sc = P.items.map(function (i) { var nm = (i.name + ' ' + i.group + ' ' + i.id).toLowerCase().replace(/ml/g, ''), s = 0; toks.forEach(function (x) { if (x.length > 1 && nm.indexOf(x) >= 0) s += kinds.indexOf(x) >= 0 ? 3 : 2; }); if (want.length && !want.some(function (w) { return nm.indexOf(w) >= 0; })) s = 0; return { i: i, s: s }; }).filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; });
    return sc.length ? sc.filter(function (x) { return x.s === sc[0].s; }).map(function (x) { return x.i; }) : [];
  }
  function itemCard(x) {
    return rcHead('📦 ' + esc(x.i.name), esc(x.i.group)) + '<div class="rc-list">' + rcRow(DOT[x.st] || 'idle', 'Opening ' + nice(TODAY) + ': ' + n(x.now) + ' pieces', 'counted ' + n(x.cnt) + (x.got ? ' + received ' + n(x.got) : '') + (x.ad ? ' ± ' + n(x.ad) + ' by hand' : '') + (x.use ? ' − used ' + n(x.use) : ''), String(STC[x.st] || '').replace(/<[^>]+>/g, ''), DOT[x.st]) +
      (x.enough ? rcRow('ok', 'Enough for about ' + n(x.enough.ctn) + ' cartons of ' + x.enough.of, x.left != null ? 'about ' + n(x.left, 0) + ' production days at the last 10 days\' pace (' + n(x.perDay) + '/day)' : '') : '') +
      rcRow('idle', 'A new order takes ' + (x.lead != null ? x.lead + ' days' : 'an unknown time'), x.onOrder ? n(x.onOrder) + ' expected' : 'nothing expected yet') + '</div>' + (usedFor(x.i.id).length ? '<div class="rc-note">Goes into: ' + esc(usedFor(x.i.id)[0]) + '</div>' : '');
  }
  function orderList() { var R = stockRows(compute()).filter(function (x) { return /red|chase|amber|chaseS/.test(x.st); }); return R.length ? rcHead('🛒 Packaging to order', R.length + ' items') + '<div class="rc-list">' + R.map(function (x) { return rcRow(DOT[x.st], x.i.name, 'about ' + n(x.left, 0) + ' production days left · order takes ' + (x.lead != null ? x.lead + ' days' : '?') + (x.onOrder ? ' · ' + n(x.onOrder) + ' expected' : ''), String(STC[x.st] || '').replace(/<[^>]+>/g, ''), DOT[x.st]); }).join('') + '</div>' : rcHead('🛒 Packaging to order', '') + '<div class="rc-note">Nothing needs ordering right now.</div>'; }
  function daysList() { var R = stockRows(compute()).filter(function (x) { return x.perDay > 0; }).sort(function (a, b) { return (a.left || 1e9) - (b.left || 1e9); }); return rcHead('⏳ Production days left', 'pace of the last 10 production days') + '<div class="rc-list">' + R.map(function (x) { return rcRow(DOT[x.st], x.i.name, n(x.now) + ' left · ' + n(x.perDay) + ' a day', n(x.left, 0) + ' days', DOT[x.st]); }).join('') + '</div>'; }
  function lotCard(q) {
    var C = compute(), m = q.match(/\b(26\d{3}(?:-\d)?)\b/), rs = C.rows.filter(function (x) { return m && String(x.a.lot || '').indexOf(m[1]) === 0; });
    if (!rs.length) return null; var tot = {}; rs.forEach(function (x) { Object.keys(x.u || {}).forEach(function (k) { tot[k] = (tot[k] || 0) + x.u[k]; }); });
    return rcHead('Lot ' + esc(m[1]), rs.map(function (x) { return nice(x.a.date) + ' · ' + x.r.product + ' ' + x.r.size + ' · ' + n(x.r.boxes) + ' ctn' + peTxt(x.a, x.r).replace(/<[^>]+>/g, ''); }).join(' / ')) + '<table class="rc-t"><thead><tr><th>Packaging used</th><th class="r">Pieces</th></tr></thead><tbody>' + Object.keys(tot).map(function (k) { return '<tr><td>' + esc(item(k).name) + '</td><td class="r"><b>' + n(tot[k]) + '</b></td></tr>'; }).join('') + '</tbody></table>';
  }
  function checkCard() { var cs = (P.counts || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }); if (cs.length < 2) return 'Needs two counts.'; var K = checkPeriod(cs[cs.length - 2], cs[cs.length - 1]), R = K.rows.filter(function (r) { return r.u > 0 || Math.abs(r.gap) > 0; }); return rcHead('📊 Count check ' + nice(K.a.date) + ' → ' + nice(K.b.date), K.days + ' production days · ' + n(K.ctn) + ' cartons') + '<div class="rc-list">' + R.map(function (r) { var c = r.res === 'ok' ? 'ok' : r.res === 'near' ? 'warn' : r.res === 'in' || r.res === 'out' ? 'idle' : 'bad'; return rcRow(c, r.i.name, 'should be ' + n(r.est) + ' · counted ' + n(r.af), (r.gap > 0 ? '+' : '') + n(r.gap), c); }).join('') + '</div>'; }
  function recvCard() { var L = (P.receipts || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 8), E = P.orders || []; return rcHead('🚚 Deliveries', '') + '<div class="rc-list">' + (E.length ? E.map(function (o) { return rcRow('warn', item(o.item).name, n(o.left) + ' expected' + (o.supplier ? ' · ' + esc(o.supplier) : ''), o.due ? nice(o.due) : 'no date', o.due && o.due < TODAY ? 'bad' : ''); }).join('') : '<div class="rc-note">Nothing expected is entered yet.</div>') + L.map(function (r) { return rcRow('ok', item(r.item).name, '+' + n(r.qty) + ' · ' + esc(r.ref || ''), nice(r.date), 'ok'); }).join('') + '</div>'; }
  function dayUse(d1, d2, label) { var C = compute(), rs = C.rows.filter(function (x) { return x.a.date >= d1 && x.a.date <= d2 && x.u; }); if (!rs.length) return rcHead('📅 ' + label, '') + '<div class="rc-note">Nothing packed in the Line actuals for that day yet.</div>'; var tot = {}, ctn = 0; rs.forEach(function (x) { ctn += x.r.boxes; Object.keys(x.u).forEach(function (k) { tot[k] = (tot[k] || 0) + x.u[k]; }); }); return rcHead('📅 Packaging used · ' + label, n(ctn) + ' cartons · ' + rs.map(function (x) { return x.r.product + ' ' + x.r.size + ' (lot ' + (x.a.lot || '–') + ')'; }).join(', ')) + '<table class="rc-t"><tbody>' + Object.keys(tot).sort(function (a, b) { return tot[b] - tot[a]; }).map(function (k) { return '<tr><td>' + esc(item(k).name) + '</td><td class="r"><b>' + n(tot[k]) + '</b></td></tr>'; }).join('') + '</tbody></table>'; }
  var PKG_ASK = {
    help: 'Ask me about packaging, for example:\n• What should I order?\n• How many green caps do we have?\n• GM 750 labels\n• Days left\n• What did lot 26330-1 use?\n• Packaging used yesterday\n• Count check\n• Deliveries expected',
    menu: function () { return [['🛒 What to order', 'x:order'], ['⏳ Days left', 'x:days'], ['📦 One item…', 'x:items'], ['📅 Used on the last production day', 'x:lastday'], ['📊 Last count check', 'x:check'], ['🚚 Deliveries', 'x:recv']]; },
    run: function (v) {
      if (v === 'order') return { h: orderList() }; if (v === 'days') return { h: daysList() }; if (v === 'check') return { h: checkCard() }; if (v === 'recv') return { h: recvCard() };
      if (v === 'lastday') { var C = compute(); return { h: dayUse(C.lastProd, C.lastProd, nice(C.lastProd)) }; }
      if (v === 'items') return { t: 'Which item?', o: stockRows(compute()).filter(function (x) { return x.perDay > 0; }).map(function (x) { return [x.i.name, 'x:i:' + x.i.id]; }) };
      if (v.indexOf('i:') === 0) { var x = stockRows(compute()).filter(function (r) { return r.i.id === v.slice(2); })[0]; return { h: x ? itemCard(x) : 'Not found' }; }
      return { t: 'Nothing for that.' };
    },
    ask: function (q0) {
      var q = q0.toLowerCase();
      var lc = lotCard(q); if (lc) return { h: lc };
      if (/order|buy|run.?out|finish|نطلب|ينفذ|يخلص/.test(q) && !findItems(q).length) return { h: orderList() };
      if (/days? left|how long|last|كم يوم/.test(q) && !findItems(q).length) return { h: daysList() };
      if (/check|match|waste|lost|differ|count/.test(q) && !findItems(q).length) return { h: checkCard() };
      if (/deliver|receiv|expect|coming|arriv|وصل|شحنة/.test(q)) return { h: recvCard() };
      if (/yesterday|today|used on|امس|اليوم/.test(q) && !findItems(q).length) { var C = compute(), d = /yesterday|امس/.test(q) ? addDays(TODAY, -1) : TODAY; if (/last production/.test(q)) d = C.lastProd; return { h: dayUse(d, d, nice(d)) }; }
      var its = findItems(q); if (its.length) { var R = stockRows(compute()); return { h: its.slice(0, 3).map(function (i) { return itemCard(R.filter(function (x) { return x.i.id === i.id; })[0]); }).join('') }; }
      return null;
    }
  };
  var TABS = [['overview', 'Overview'], ['report', 'Stock report'], ['usage', 'Daily use & lots'], ['receiving', 'Received & expected'], ['breakage', 'Breakage'], ['recipes', 'What one carton takes'], ['stock', 'Stock table'], ['check', 'Count check'], ['count', 'All counts']];
  function render() {
    var C = compute(), m = $('#main');
    var h = '<div class="row" style="justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:10px;margin-bottom:14px"><div><h1 style="font-size:26px;margin:0">Packaging materials</h1><p class="muted" style="margin:4px 0 0">From the ' + (C.count ? nice(C.count.date) + (C.count.after ? ' (after production)' : '') : '–') + ' count, minus what the line packed up to ' + nice(addDays(TODAY, -1)) + ' = opening stock of ' + nice(TODAY) + '. Raw materials are not touched.</p></div></div>';
    h += '<div class="row" style="gap:6px;margin-bottom:14px;flex-wrap:wrap">' + TABS.map(function (t) { return '<a class="btn' + (S.tab === t[0] ? ' primary' : '') + '" href="#' + t[0] + '" style="text-decoration:none">' + t[1] + '</a>'; }).join('') + '</div>';
    h += S.tab === 'check' ? vCheck() : S.tab === 'overview' ? vOver(C) : S.tab === 'report' ? vReport(C) : S.tab === 'usage' ? vUsage(C) : S.tab === 'receiving' ? vRecv() : S.tab === 'breakage' ? vBreak(C) : S.tab === 'recipes' ? vRec() : S.tab === 'count' ? vCount(C) : vStock(C);
    m.innerHTML = h;
    if ($('#ccPair')) $('#ccPair').onchange = function () { S.ccPair = +this.value; render(); };
    $$('[data-ccall]').forEach(function (b) { b.onclick = function () { S.ccAll = b.dataset.ccall === '1'; render(); }; });
    $$('[data-ov]').forEach(function (b) { b.onclick = function () { S.ovAll = b.dataset.ov === '1'; render(); }; });
    $$('[data-grp]').forEach(function (b) { b.onclick = function () { S.grp = b.dataset.grp; render(); }; });
    $$('[data-rng]').forEach(function (b) { b.onclick = function () { var p = b.dataset.rng.split('|'); S.from = p[0]; S.to = p[1]; S.lot = ''; render(); }; });
    if ($('#uFrom')) { $('#uFrom').onchange = function () { S.from = this.value; if (S.to < S.from) S.to = S.from; S.lot = ''; render(); }; $('#uTo').onchange = function () { S.to = this.value; S.lot = ''; render(); }; $('#uLot').onkeydown = function (e) { if (e.key === 'Enter') { S.lot = this.value; render(); } }; $('#uLot').onchange = function () { S.lot = this.value; render(); }; }
    if ($('#uLotX')) $('#uLotX').onclick = function () { S.lot = ''; render(); };
    if ($('#slipBtn')) { $('#slipBtn').onclick = function () { $('#slipFile').click(); }; $('#slipFile').onchange = function () { var f = this.files[0]; this.value = ''; if (!f) return; ATICExcel.readFile(f).then(function (b) { var sl = parseSlip(b); if (!sl.lines.length) { A.toast('No delivered lines found in this PDF'); return; } slipDialog(sl, f.name); }).catch(function (e) { A.toast(e.message || String(e)); }); }; }
    var who = (A.profile && (A.profile.full_name || A.profile.username)) || '';
    function readForm(pfx) { var v = Number($('#' + pfx + 'Qty').value), per = Number($('#' + pfx + 'Unit').value) || 1, note = $('#' + pfx + 'Note').value.trim(); if (!(v > 0)) { A.toast('Type how many'); return null; } return { item: $('#' + pfx + 'Item').value, qty: Math.round(v * per * 1000) / 1000, date: $('#' + pfx + 'Date').value, note: note + (per > 1 ? (note ? ' · ' : '') + v + ' × ' + per : '') }; }
    if ($('#rItem')) $('#rItem').onchange = function () { S.rItem = this.value; render(); };
    if ($('#eItem')) $('#eItem').onchange = function () { S.eItem = this.value; render(); };
    if ($('#rSave')) $('#rSave').onclick = function () { var f = readForm('r'); if (!f) return; P.receipts = (P.receipts || []).concat([{ date: f.date || TODAY, item: f.item, qty: f.qty, ref: f.note, by: who, at: new Date().toISOString() }]); S.rItem = f.item; save(); };
    if ($('#eSave')) $('#eSave').onclick = function () { var f = readForm('e'); if (!f) return; P.orders = (P.orders || []).concat([{ item: f.item, qty: f.qty, left: f.qty, due: f.date || '', supplier: '', ref: '', note: f.note, by: who, added: TODAY }]); S.eItem = f.item; save(); };
    $$('[data-rdel]').forEach(function (b) { b.onclick = function () { var k = +b.dataset.rdel, r = P.receipts[k]; if (!r || !confirm('Delete ' + n(r.qty) + ' ' + item(r.item).name + ' received on ' + nice(r.date) + '?')) return; P.receipts.splice(k, 1); save(); }; });
    $$('[data-edel]').forEach(function (b) { b.onclick = function () { var k = +b.dataset.edel, o = P.orders[k]; if (!o || !confirm('Delete the expected ' + n(o.left) + ' ' + item(o.item).name + '?')) return; P.orders.splice(k, 1); save(); }; });
    $$('[data-earr]').forEach(function (b) { b.onclick = function () { var k = +b.dataset.earr, o = P.orders[k]; if (!o) return; var q = prompt('How many pieces of ' + item(o.item).name + ' arrived?', o.left); if (q == null) return; q = Number(q); if (!(q > 0)) return; P.receipts = (P.receipts || []).concat([{ date: TODAY, item: o.item, qty: q, ref: [o.supplier, o.ref, o.note].filter(Boolean).join(' · '), by: who, at: new Date().toISOString() }]); o.left = Math.max(0, (o.left || 0) - q); if (!o.left) P.orders.splice(k, 1); save(); }; });
    $$('[data-lead]').forEach(function (b) { b.onclick = function () { var id = b.dataset.lead, cur = (P.lead || {})[id], v = prompt('Lead time for ' + item(id).name + ': how many days from ordering until it arrives?', cur == null ? '' : cur); if (v == null) return; P.lead = P.lead || {}; if (v.trim() === '') delete P.lead[id]; else if (Number(v) >= 0) P.lead[id] = Number(v); else return; save(); }; });
    $$('[data-redit]').forEach(function (b) { b.onclick = function () { S.editRec = b.dataset.redit; render(); }; });
    if ($('#rDone')) $('#rDone').onclick = function () { S.editRec = null; render(); };
    $$('[data-rv]').forEach(function (inp) { inp.onchange = function () { var k = inp.dataset.rk, i = inp.dataset.rv, v = Number(inp.value); if (!(v > 0)) { A.toast('Type a number above 0, or press ✕ to remove'); return; } P.recipes[k][i] = inp.dataset.per ? Math.round(1 / v * 1e6) / 1e6 : v; save(); }; });
    $$('[data-rx]').forEach(function (b) { b.onclick = function () { var k = b.dataset.rk, i = b.dataset.rx; if (!confirm('Remove ' + item(i).name + ' from ' + k.replace(/\|/g, ' ') + '?')) return; delete P.recipes[k][i]; save(); }; });
    $$('[data-radd]').forEach(function (b) { b.onclick = function () { var k = b.dataset.radd, sel = $('[data-raddi="' + k + '"]'), q = $('[data-raddq="' + k + '"]'), v = Number(q.value); if (!(v > 0)) { A.toast('Type how many per carton'); return; } P.recipes[k][sel.value] = v; save(); }; });
    if ($('#rcNew')) $('#rcNew').onclick = function () { var pr = $('#rcP').value.trim().toUpperCase(), sz = $('#rcS').value.trim(), br = $('#rcB').value; if (!pr || !sz) { A.toast('Type the product and size'); return; } var k = pr + '|' + sz + '|' + br; if (P.recipes[k]) { A.toast('Already there'); return; } P.recipes[k] = {}; S.editRec = k; save(); };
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

  /* ---------- Import / Export ---------- */
  function txtOf(book) { var out = []; book.sheets.forEach(function (sh) { sh.rows.forEach(function (r) { out.push(r.map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean).join('  ')); }); }); return out; }
  /* an Odoo delivery slip (WH/IN/…): which order, when, and what was delivered */
  function parseSlip(book) {
    var L = txtOf(book), all = L.join('\n'), o = { ref: (all.match(/WH\/IN\/\d+/) || [''])[0], po: (all.match(/\bP\d{4,6}\b/) || [''])[0], vendor: '', date: '', lines: [], remaining: [] };
    var dm = all.match(/P\d{4,6}\s+(\d{2})\/(\d{2})\/(\d{4})/) || all.match(/Shipping Date[\s\S]{0,80}?(\d{2})\/(\d{2})\/(\d{4})/); if (dm) o.date = dm[3] + '-' + dm[2] + '-' + dm[1];
    var vi = L.findIndex(function (l) { return /Vendor Address/i.test(l); }); if (vi >= 0) o.vendor = (L[vi + 1] || '').split(/\s{2,}/)[0];
    var rem = L.findIndex(function (l) { return /Remaining quantities/i.test(l); });
    L.forEach(function (l, i) {
      var m = l.match(/\[([A-Z0-9-]+)\]\s*(.*)/); if (!m) return;
      var nums = (l + ' ' + (L[i + 1] || '')).match(/\d{1,3}(?:,\d{3})*\.\d{2}/g) || [], q = nums.length ? +nums[nums.length - 1].replace(/,/g, '') : null;
      var name = m[2].replace(/\s{2,}.*$/, '').trim(), unit = ((L[i + 1] || '').match(/\b(Unit|Units|kg|KG|Rolls?|Box)\b/) || [, 'Unit'])[1];
      (rem >= 0 && i > rem ? o.remaining : o.lines).push({ code: m[1], name: name, qty: q, unit: unit });
    });
    return o;
  }
  function slipDialog(sl, fname) {
    var back = document.createElement('div'); back.className = 'xd-back'; back.style.cssText = 'position:fixed;inset:0;background:rgba(10,20,30,.45);display:grid;place-items:center;z-index:9999';
    var rows = sl.lines.map(function (l, i) { var it = P.items.filter(function (x) { return x.odoo && x.odoo === l.code; }); return { l: l, i: i, item: it[0] ? it[0].id : '' }; });
    function draw() {
      back.innerHTML = '<div class="panel" style="width:min(760px,94vw);max-height:88vh;overflow:auto"><div class="row" style="justify-content:space-between"><h2 style="margin:0;font-size:20px">Delivery slip ' + esc(sl.ref) + '</h2><button class="btn ghost" data-x="c">✕</button></div>' +
        '<p class="muted" style="margin:6px 0 12px">' + esc(fname) + ' · ' + esc(sl.vendor) + (sl.po ? ' · order <b>' + esc(sl.po) + '</b>' : '') + '</p><div class="row" style="gap:8px;margin-bottom:10px"><label class="small">Date received<br><input type="date" id="sdDate" value="' + (sl.date || TODAY) + '" style="padding:6px"></label></div>' +
        '<div class="tablewrap"><table class="rec"><thead><tr><th>On the slip</th><th class="n">Delivered</th><th>Goes to (packaging item)</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr><td><b>[' + esc(r.l.code) + ']</b> ' + esc(r.l.name) + '</td><td class="n">' + n(r.l.qty) + ' ' + esc(r.l.unit) + '</td><td><select data-sm="' + r.i + '" style="padding:5px;max-width:300px"><option value="">— not packaging (skip) —</option>' + itemOpts(r.item) + '</select></td></tr>'; }).join('') + '</tbody></table></div>' +
        (sl.remaining.length ? '<p class="small muted" style="margin-top:8px">Still to come on this order: ' + sl.remaining.map(function (r) { return esc(r.name) + ' ' + n(r.qty); }).join(', ') + '</p>' : '') +
        '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:14px"><button class="btn" data-x="c">Cancel</button><button class="btn primary" data-x="ok"' + (A.canWrite ? '' : ' disabled') + '>Add to Received</button></div></div>';
      $$('[data-x="c"]', back).forEach(function (b) { b.onclick = function () { back.remove(); }; });
      $$('[data-sm]', back).forEach(function (sel) { sel.onchange = function () { rows[+sel.dataset.sm].item = sel.value; }; });
      $('[data-x="ok"]', back).onclick = function () {
        var d = $('#sdDate', back).value || TODAY, add = rows.filter(function (r) { return r.item && r.l.qty > 0; });
        if (!add.length) { A.toast('Nothing to add: choose the packaging item for at least one line'); return; }
        var dup = (P.receipts || []).some(function (x) { return sl.ref && (x.ref || '').indexOf(sl.ref) >= 0; });
        if (dup && !confirm(sl.ref + ' was already added. Add it again?')) return;
        P.receipts = (P.receipts || []).concat(add.map(function (r) { return { date: d, item: r.item, qty: r.l.qty, ref: [sl.ref, sl.po, sl.vendor].filter(Boolean).join(' · '), by: (A.profile && (A.profile.full_name || A.profile.username)) || '', at: new Date().toISOString() }; }));
        /* what is still to come on that order goes to Expected */
        sl.remaining.forEach(function (rm) { var r = rows.filter(function (x) { return x.l.code === rm.code && x.item; })[0]; if (!r || !(rm.qty > 0)) return; var ex = (P.orders || []).filter(function (o) { return o.item === r.item && o.ref === sl.po; })[0]; if (ex) ex.left = rm.qty; else P.orders = (P.orders || []).concat([{ item: r.item, qty: rm.qty, left: rm.qty, due: '', supplier: sl.vendor, ref: sl.po, note: 'from slip ' + sl.ref, added: TODAY }]); });
        back.remove(); S.tab = 'receiving'; location.hash = 'receiving'; save();
      };
    }
    document.body.appendChild(back); draw();
  }
  /* a new packaging count from the weekly inventory Excel (the "Packaging Material" sheet) */
  function countFromBook(book) {
    var sh = book.sheets.filter(function (x) { return /pack/i.test(x.name); })[0]; if (!sh) throw new Error('No "Packaging Material" sheet in this file.');
    var num = function (v) { if (typeof v === 'number') return v; var m = String(v == null ? '' : v).trim().match(/^\d[\d,]*(\.\d+)?$/); return m ? +m[0].replace(/,/g, '') : null; };
    var norm = function (t) { return String(t == null ? '' : t).toLowerCase().replace(/\s+/g, ' ').trim(); };
    var byLabel = {}; sh.rows.forEach(function (r) { var i = r.findIndex(function (c) { return String(c == null ? '' : c).trim() !== ''; }); if (i < 0) return; (byLabel[norm(r[i])] = byLabel[norm(r[i])] || []).push({ r: r, i: i }); });
    var qty = {}, miss = [];
    P.items.forEach(function (it) {
      if (!(it.count || []).length) return; var tot = 0, ok = true, used = {};
      it.count.forEach(function (c) {
        if (!ok) return; var k = norm(c.line), j = used[k] || 0; used[k] = j + 1; var hit = (byLabel[k] || [])[j]; if (!hit) { ok = false; return; }
        var after = hit.r.slice(hit.i + 1), v = num(after[1]); if (v == null) v = after.map(num).filter(function (x) { return x != null; })[0];
        var mm = String(after[1] || '').match(/(\d+)\s*ROLLS?\s*\+\s*(\d+)/i); if (mm) { tot += +mm[1] * c.per + +mm[2]; return; }
        if (v == null) { ok = false; return; } tot += v * c.per;
      });
      if (ok) qty[it.id] = Math.round(tot); else miss.push(it.name);
    });
    var dt = '', h = sh.rows[0] || []; h.forEach(function (c) { var m = String(c || '').match(/(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})/); if (m && !dt) dt = m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); if (c instanceof Date && !dt) dt = c.toISOString().slice(0, 10); });
    return { qty: qty, miss: miss, date: dt };
  }
  function countDialog(book) {
    var r; try { r = countFromBook(book); } catch (e) { A.toast(e.message); return; }
    var d = prompt('Packaging count from ' + book.name + '\n' + Object.keys(r.qty).length + ' items read' + (r.miss.length ? ', not found: ' + r.miss.join(', ') : '') + '.\n\nCount date (YYYY-MM-DD):', r.date || TODAY); if (!d) return;
    var after = confirm('Was this count taken AFTER that day\'s production?\nOK = after production (that day\'s production is already in the count)\nCancel = before production');
    P.counts = (P.counts || []).filter(function (c) { return c.date !== d; }).concat([{ date: d, after: after, source: book.name + ' · Packaging Material' + (after ? ' (after production)' : ''), qty: r.qty, at: new Date().toISOString() }]);
    S.tab = 'count'; location.hash = 'count'; save();
  }
  function rep(title, columns, rows) { return { title: title, subtitle: 'Exported ' + new Date().toLocaleString('en-GB'), sections: [{ title: title, columns: columns, rows: rows }] }; }
  function registerIO() {
    if (!ATIC.io || registerIO.done) return; registerIO.done = true;
    ATIC.io.register({
      view: function () {
        var C = compute(), t = S.tab, R = stockRows(C).filter(function (x) { return x.cnt != null || x.got || x.use || x.ad; });
        if (t === 'overview' || t === 'stock') { var rp = { title: 'Packaging materials · stock', subtitle: 'From the ' + (C.count ? C.count.date + (C.count.after ? ' count (after production)' : ' count') : '') + ' · exported ' + new Date().toLocaleString('en-GB'), sections: [] };
          ['Bottles', 'Caps', 'Labels', 'Cartons', 'Partitions', 'Wrapping'].forEach(function (g) { var rs = R.filter(function (x) { return x.i.group === g; }); if (!rs.length) return; rp.sections.push({ title: g, columns: ['Item', 'Counted', 'Received', 'Changed by hand', 'Used', 'Should have now', 'Enough for (cartons)', 'Use per day', 'Production days left', 'Lead time (days)', 'Expected', 'Status'], rows: rs.map(function (x) { return [x.i.name, x.cnt, x.got || '', x.ad || '', Math.round(x.use) || '', x.now == null ? '' : Math.round(x.now), x.enough ? Math.round(x.enough.ctn) + ' ' + x.enough.of : '', Math.round(x.perDay) || '', x.left == null ? '' : Math.round(x.left), x.lead == null ? '' : x.lead, x.onOrder || '', String(STC[x.st] || '').replace(/<[^>]+>/g, '')]; }) }); });
          return rp; }
        if (t === 'check') { var cs = (P.counts || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }), pi = S.ccPair == null ? cs.length - 2 : S.ccPair, K = checkPeriod(cs[pi], cs[pi + 1]); return { title: 'Packaging count check ' + K.a.date + ' → ' + K.b.date, subtitle: K.days + ' production days · ' + K.ctn + ' cartons packed · exported ' + new Date().toLocaleString('en-GB'), sections: [{ title: 'Count check', columns: ['Group', 'Item', 'Counted ' + K.a.date, 'Received', 'Used', 'Should be', 'Counted ' + K.b.date, 'Difference', 'Result'], rows: K.rows.filter(function (r) { return r.u || r.gap; }).map(function (r) { return [r.i.group, r.i.name, r.bf, r.g || '', Math.round(r.u) || '', Math.round(r.est), r.af, Math.round(r.gap), String(RES[r.res] || '').replace(/<[^>]+>/g, '')]; }) }] }; }
        if (t === 'usage') { var rs2 = runsIn(C); return { title: 'Packaging used · ' + (S.lot ? 'lot ' + S.lot : S.from + ' to ' + S.to), subtitle: 'exported ' + new Date().toLocaleString('en-GB'), sections: [{ title: 'Used per lot', columns: ['Date', 'Section', 'Lot', 'Product', 'Cartons', 'Item', 'Pieces'], rows: [].concat.apply([], rs2.map(function (x) { return Object.keys(x.u || {}).map(function (k) { return [x.a.date, x.a.sec === 'S1' ? '/1' : '/2', x.a.lot || '', x.r.product + ' ' + x.r.size, x.r.boxes, item(k).name, Math.round(x.u[k])]; }); })) }] }; }
        return ATIC.io.pageReport();
      },
      exports: [
        { label: 'Packaging stock', hint: 'Counted, received, used, should have now, days left', build: function () { var C = compute(); return rep('Packaging stock', ['Group', 'Item', 'Counted ' + (C.count ? C.count.date : ''), 'Received', 'Changed by hand', 'Used', 'Now (pieces)', 'Use per day', 'Days left', 'Lead time (days)', 'Expected'], stockRows(C).filter(function (x) { return x.cnt != null || x.got || x.use; }).map(function (x) { return [x.i.group, x.i.name, x.cnt, x.got, x.ad, Math.round(x.use), x.now == null ? '' : Math.round(x.now), Math.round(x.perDay), x.left == null ? '' : Math.round(x.left), x.lead == null ? '' : x.lead, x.onOrder]; })); } },
        { label: 'Received & expected', hint: 'Every delivery and what is still to come', build: function () { var a = rep('Received', ['Date', 'Item', 'Pieces', 'Supplier / slip', 'By'], (P.receipts || []).map(function (r) { return [r.date, item(r.item).name, r.qty, r.ref || '', r.by || '']; })); a.sections.push({ title: 'Expected', columns: ['Expected date', 'Item', 'Pieces', 'Supplier / note'], rows: (P.orders || []).map(function (o) { return [o.due || '', item(o.item).name, o.left, [o.supplier, o.ref, o.note].filter(Boolean).join(' · ')]; }) }); return a; } },
        { label: 'Daily use by lot', hint: 'Every run since the count with its lot and what it took', build: function () { var C = compute(); return rep('Packaging used per lot', ['Date', 'Section', 'Lot', 'Product', 'Brand', 'Cartons', 'Item', 'Pieces'], [].concat.apply([], C.rows.map(function (x) { return Object.keys(x.u || {}).map(function (k) { return [x.a.date, x.a.sec, x.a.lot || '', x.r.product + ' ' + x.r.size, x.brand, x.r.boxes, item(k).name, Math.round(x.u[k])]; }); }))); } },
        { label: 'All counts', hint: 'Every packaging count side by side', build: function () { var cs = (P.counts || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }); return rep('Packaging counts', ['Group', 'Item'].concat(cs.map(function (c) { return c.date; })), P.items.map(function (i) { return [i.group, i.name].concat(cs.map(function (c) { return c.qty[i.id] == null ? '' : c.qty[i.id]; })); })); } }
      ],
      imports: [
        { label: 'Delivery slip (PDF from Odoo)', hint: 'WH/IN/… slip: it is read and added to Received after you check it', accept: '.pdf', run: function (f) { ATICExcel.readFile(f).then(function (b) { var sl = parseSlip(b); if (!sl.lines.length) { A.toast('No delivered lines found in this PDF'); return; } slipDialog(sl, f.name); }).catch(function (e) { A.toast(e.message || String(e)); }); } },
        { label: 'Packaging count (inventory Excel)', hint: 'The weekly inventory file: its Packaging Material sheet becomes a new count', accept: '.xlsx,.xls', run: function (f) { ATICExcel.readFile(f).then(countDialog).catch(function (e) { A.toast(e.message || String(e)); }); } }
      ]
    });
  }
  async function save() { try { await A.docs.save('packaging', P); A.toast('Saved'); } catch (e) { A.toast('Could not save: ' + (e.message || e)); } render(); }

  async function load() {
    var d = await A.sb.from('app_docs').select('data').eq('name', 'packaging').maybeSingle();
    P = (d.data && d.data.data) || null;
    try { var ldd = await A.sb.from('app_docs').select('data').eq('name', 'lotdates').maybeSingle(); LD = (ldd.data && ldd.data.data) || {}; } catch (e) { LD = {}; }
    var a = await A.sb.from('planner_docs').select('id,data').eq('coll', 'actuals');
    try {
      var docs = (await A.sb.from('app_docs').select('name,data').in('name', ['baseline', 'materials', 'recipes', 'plan'])).data || [], D = {}; docs.forEach(function (x) { D[x.name] = x.data; });
      RAWM = { D: D };
    } catch (e) { RAWM = null; }
    ACT = (a.data || []).map(function (x) { var o = x.data || {}; o.id = x.id; o.date = o.date || x.id.slice(0, 10); o.sec = o.sec || x.id.slice(11); if (!o.runs) o.runs = [{ product: o.product, size: o.size, boxes: o.boxes }]; return o; }).sort(function (x, y) { return x.id < y.id ? -1 : 1; });
  }
  window.ATICPackaging = {
    start: async function () {
      window.ATIC_ASK = PKG_ASK;
      A = await ATIC.boot({ page: 'packaging', area: 'inventory', subs: TABS.map(function (t) { return { id: t[0], label: t[1] }; }) }); if (!A) return;
      await load();
      if (!P) { $('#main').innerHTML = '<div class="panel"><h2>Packaging is not set up yet</h2><p class="muted">The packaging data has not been loaded.</p></div>'; return; }
      var h0 = location.hash.slice(1); if (TABS.some(function (t) { return t[0] === h0; })) S.tab = h0;
      window.addEventListener('hashchange', function () { var h = location.hash.slice(1); if (TABS.some(function (t) { return t[0] === h; })) { S.tab = h; render(); } });
      buildRaw(); render(); registerIO();
      A.sb.channel('pkg-' + Math.random().toString(36).slice(2)).on('postgres_changes', { event: '*', schema: 'public', table: 'app_docs', filter: 'name=eq.packaging' }, async function () { await load(); buildRaw(); render(); }).subscribe();
    },
    _compute: function () { return compute(); }, _rows: function () { return stockRows(compute()); },
    /* for the Factory plan: stock now, per-carton recipes and expected deliveries, without opening this page */
    forecastData: async function (sb) { if (!A) A = { sb: sb, canWrite: false }; await load(); if (!P) return null; var C = compute(); return { items: P.items, recipes: P.recipes, orders: (P.orders || []).filter(function (o) { return (o.left || 0) > 0; }), lead: P.lead || {}, rows: stockRows(C), count: C.count }; }
  };
})();
