/* ATIC packaging materials (29 Nov 2026).
   Stock = last inventory count (converted to pieces) + receipts − used.
   Used = cartons packed in the Line actuals × the per-carton recipe (from the Odoo BoMs) + samples + breakage.
   Saved in app_docs "packaging": { items, recipes, counts, receipts, orders, lead, damage, brand }. */
(function () {
  var A, P, ACT = [], S = { tab: 'stock', grp: 'used' };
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
    var nd = Object.keys(days).length, last = Object.keys(days).sort().pop();
    return { count: c, from: from, used: used, rec: rec, nDays: nd, last: last, rows: rows, miss: miss, iDays: iDays, mainOf: mainOf };
  }
  function stockRows(C) {
    var oo = {}; (P.orders || []).forEach(function (o) { oo[o.item] = (oo[o.item] || 0) + (o.left || 0); });
    return P.items.map(function (i) {
      var cnt = C.count && C.count.qty[i.id], got = C.rec[i.id] || 0, use = C.used[i.id] || 0, now = cnt == null ? null : cnt + got - use;
      var dU = Object.keys(C.iDays[i.id] || {}).length, perDay = dU ? use / dU : 0, left = perDay > 0 && now != null ? now / perDay : null, lead = (P.lead || {})[i.id];
      var leadP = lead != null ? lead * 6 / 7 : null; /* production days in the lead time (Friday off) */
      var st = cnt == null ? 'nocount' : !(perDay > 0) ? 'idle' : left < (leadP || 0) ? 'red' : left < (leadP || 0) + 12 ? 'amber' : 'ok';
      var mk = Object.keys(C.mainOf[i.id] || {}).sort(function (a, b) { return C.mainOf[i.id][b] - C.mainOf[i.id][a]; })[0], per1 = mk ? P.recipes[mk][i.id] : null;
      var enough = per1 && now != null ? { ctn: now / per1, of: mk.split('|').slice(0, 2).join(' ') } : null;
      if (perDay > 0 && !(C.iDays[i.id] || {})[C.last]) st = 'notnow';
      if ((st === 'red' || st === 'amber') && (oo[i.id] || 0) > 0) st = st === 'red' ? 'chase' : 'chaseS';
      return { i: i, cnt: cnt, got: got, use: use, now: now, perDay: perDay, dU: dU, left: left, lead: lead, onOrder: oo[i.id] || 0, st: st, enough: enough };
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
    var groups = ['Bottles', 'Caps', 'Labels', 'Cartons', 'Partitions', 'Wrapping'];
    h += '<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px">' + ['all', 'used'].concat(groups).map(function (g) { return '<button class="btn' + (S.grp === g ? ' primary' : '') + '" data-grp="' + g + '" style="padding:5px 12px">' + (g === 'all' ? 'All' : g === 'used' ? 'In use now' : g) + '</button>'; }).join('') + '</div>';
    h += '<div class="tablewrap"><table class="rec"><thead><tr><th>Item</th><th class="n">Counted ' + (C.count ? nice(C.count.date) : '') + '</th><th class="n">Received</th><th class="n">Used</th><th class="n">Now (pieces)</th><th class="n">Enough for</th><th class="n">Use per day</th><th class="n">Days left</th><th class="n">Lead time</th><th class="n">On order</th><th>Status</th></tr></thead><tbody>';
    groups.forEach(function (g) {
      var rs = R.filter(function (x) { return x.i.group === g && (S.grp === 'all' || S.grp === g || (S.grp === 'used' && x.perDay > 0)); });
      rs.sort(function (a, b) { var o = { red: 0, chase: 0, amber: 1, chaseS: 1, ok: 2, notnow: 3, idle: 4, nocount: 5 }; return (o[a.st] - o[b.st]) || ((a.left == null ? 1e9 : a.left) - (b.left == null ? 1e9 : b.left)); });
      if (!rs.length) return;
      h += '<tr><td colspan="11" style="background:var(--surface-2);font-weight:700;font-size:12px;letter-spacing:.06em;text-transform:uppercase">' + g + '</td></tr>';
      rs.forEach(function (x) {
        h += '<tr><td><b>' + esc(x.i.name) + '</b>' + (x.i.note ? '<div class="small muted">' + esc(x.i.note) + '</div>' : '') + '</td><td class="n">' + n(x.cnt) + '</td><td class="n">' + (x.got ? '+' + n(x.got) : '') + '</td><td class="n">' + (x.use ? '−' + n(x.use) : '') + '</td><td class="n"><b>' + n(x.now) + '</b></td><td class="n">' + (x.enough ? n(x.enough.ctn) + ' <span class="small muted">ctn ' + esc(x.enough.of) + '</span>' : '') + '</td><td class="n">' + (x.perDay ? n(x.perDay) : '') + '</td><td class="n">' + (x.left != null ? '<b>' + n(x.left, 0) + '</b>' : '') + '</td><td class="n">' + (x.lead != null ? x.lead + ' d' : '<span class="muted">?</span>') + '</td><td class="n">' + (x.onOrder ? n(x.onOrder) : '') + '</td><td>' + STC[x.st] + '</td></tr>';
      });
    });
    h += '</tbody></table></div><p class="hint" style="margin-top:10px">Now = counted + received − used. Used = cartons packed (Line actuals) × the per-carton recipe + bottle samples + breakage. Enough for = how many cartons of the product that uses it most. Use per day = average on the days it was used; days left = production days at that pace. Lead time = how long this supplier usually takes in Odoo. "Order now" = runs out before a new order would arrive. "Not running now" = its product was not packed on the last production day, so days left are not judged; look at "Enough for".</p>';
    return h;
  }

  function vUsage(C) {
    var h = '<p class="hint" style="margin:0 0 10px">Every run since the count, with what it took. The brand is Yamama unless you change it here (it changes which labels and cartons are taken off).</p><div class="tablewrap"><table class="rec"><thead><tr><th>Day</th><th>Line</th><th>Product</th><th>Brand</th><th class="n">Cartons</th><th class="n">Bottles</th><th class="n">Caps</th><th class="n">Labels</th><th class="n">Neck</th><th class="n">Cartons used</th><th class="n">Pallets</th></tr></thead><tbody>';
    C.rows.forEach(function (x) {
      var u = x.u || {}, R = P.recipes[x.key] || {}, b = bottleOf(R), cp = capOf(R), lb = labelOf(R), nk = Object.keys(R).filter(function (k) { return /Neck/.test(k); })[0], ct = Object.keys(R).filter(function (k) { return /^ctn/.test(k); })[0];
      var sel = A.canWrite ? '<select data-brand="' + esc(x.a.id + '|' + x.r.product + '|' + x.r.size) + '" style="padding:3px 6px">' + BRANDS.map(function (bn) { return '<option' + (bn === x.brand ? ' selected' : '') + '>' + bn + '</option>'; }).join('') + '</select>' : esc(x.brand);
      h += '<tr><td>' + nice(x.a.date) + '</td><td>' + esc(x.a.sec) + '</td><td><b>' + esc(x.r.product) + ' ' + esc(x.r.size) + '</b></td><td>' + sel + '</td><td class="n"><b>' + n(x.r.boxes) + '</b></td>' +
        (x.u ? [b, cp, lb, nk, ct, 'pallet'].map(function (k) { return '<td class="n">' + (k && u[k] ? n(u[k]) : '') + '</td>'; }).join('') : '<td colspan="6" class="small" style="color:var(--amber)">No recipe for ' + esc(x.key.replace(/\|/g, ' ')) + '</td>') + '</tr>';
    });
    return h + '</tbody></table></div>';
  }

  function vBreak(C) {
    var seen = {}, list = C.rows.filter(function (x) { if (seen[x.a.id]) return false; seen[x.a.id] = 1; return true; });
    var tb = 0, ts = 0, tc = 0;
    var h = '<p class="hint" style="margin:0 0 10px">Bottles broken or taken as samples, per day and section. They come from the daily report; when the report says "not supplied", type the number here. Broken bottles are taken off the bottle stock; samples also take a cap and a label.</p><div class="tablewrap"><table class="rec"><thead><tr><th>Day</th><th>Line</th><th>Product</th><th class="n">Cartons</th><th class="n">Bottles packed</th><th class="n">Broken</th><th class="n">Samples</th><th class="n">Breakage %</th><th>Where it broke (report)</th><th>From</th></tr></thead><tbody>';
    list.forEach(function (x) {
      var d = dmg(x.a), runs = (x.a.runs || []).filter(function (r) { return r.boxes > 0; }), ctn = runs.reduce(function (t, r) { return t + r.boxes; }, 0);
      var bp = runs.reduce(function (t, r) { var R = P.recipes[r.product + '|' + r.size + '|Yamama'] || {}, b = bottleOf(R); return t + (b ? R[b] * r.boxes : 0); }, 0);
      var why = ((x.a.notes || '').match(/[Dd]amage \d+ bottles?: ([^.]*)/) || [])[1] || '';
      if (d.bottle != null) { tb += d.bottle; tc += bp; } ts += d.sample || 0;
      var inp = function (f, v) { return A.canWrite ? '<input type="number" min="0" data-dmg="' + esc(x.a.id) + '" data-f="' + f + '" value="' + (v == null ? '' : v) + '" placeholder="' + (f === 'bottle' && d.bottleMissing ? 'not given' : '') + '" style="width:80px;text-align:right">' : n(v); };
      h += '<tr><td>' + nice(x.a.date) + '</td><td>' + esc(x.a.sec) + '</td><td>' + runs.map(function (r) { return esc(r.product + ' ' + r.size); }).join(' + ') + '</td><td class="n">' + n(ctn) + '</td><td class="n">' + n(bp) + '</td><td class="n">' + inp('bottle', d.bottle) + '</td><td class="n">' + inp('sample', d.sample) + '</td><td class="n">' + (d.bottle != null && bp ? n(d.bottle / bp * 100, 2) + '%' : '') + '</td><td class="small">' + esc(why) + '</td><td class="small muted">' + (d.src === 'typed' ? 'typed here' : 'daily report') + '</td></tr>';
    });
    h += '</tbody></table></div><p class="small" style="margin-top:10px">Days with a number: <b>' + n(tb) + '</b> broken out of <b>' + n(tc) + '</b> bottles = <b>' + (tc ? n(tb / tc * 100, 2) : '–') + '%</b> · samples <b>' + n(ts) + '</b>.</p>';
    return h;
  }

  function vRec() {
    var keys = Object.keys(P.recipes).sort(), cols = {};
    keys.forEach(function (k) { Object.keys(P.recipes[k]).forEach(function (i) { cols[i] = 1; }); });
    var h = '<p class="hint" style="margin:0 0 10px">What one carton takes, from the Odoo bills of materials (per batch ÷ cartons per batch). Labels include Odoo\'s waste allowance (13 labels for 12 bottles). The counts will show if that is right.</p>';
    keys.forEach(function (k) {
      var R = P.recipes[k], p = k.split('|');
      h += '<div class="panel" style="padding:12px 14px;margin-bottom:8px"><div style="font-weight:700;margin-bottom:6px">' + esc(p[0] + ' ' + p[1]) + ' <span class="chip info" style="margin-left:6px">' + esc(p[2]) + '</span></div><div class="row" style="gap:6px 18px;flex-wrap:wrap">' +
        Object.keys(R).map(function (i) { var v = R[i]; return '<span class="small"><b>' + (v >= 1 ? n(v, 2) : '1 per ' + n(1 / v, 0) + ' cartons') + '</b> ' + esc(item(i).name) + '</span>'; }).join('') + '</div></div>';
    });
    return h;
  }

  function vCount(C) {
    var c = C.count; if (!c) return '<p class="muted">No count yet.</p>';
    var h = '<p class="hint" style="margin:0 0 10px">How each line of the inventory sheet (' + esc(c.source || '') + ') was turned into pieces. Please check the "per" column: it comes from the "Packing" column of the sheet.</p><div class="tablewrap"><table class="rec"><thead><tr><th>Item</th><th>Line in the sheet</th><th class="n">Counted</th><th>Unit</th><th class="n">Per unit</th><th class="n">Pieces</th></tr></thead><tbody>';
    P.items.forEach(function (i) {
      var cl = i.count || []; if (!cl.length) { h += '<tr><td><b>' + esc(i.name) + '</b></td><td colspan="5" class="small muted">' + esc(i.note || 'not in the sheet') + '</td></tr>'; return; }
      cl.forEach(function (l, j) { h += '<tr><td>' + (j ? '' : '<b>' + esc(i.name) + '</b>') + '</td><td class="small">' + esc(l.line) + '</td><td class="n">' + n(l.qty, 3) + (l.plus ? ' + ' + n(l.plus) : '') + '</td><td>' + esc(l.unit) + '</td><td class="n">' + n(l.per) + '</td><td class="n">' + (j === cl.length - 1 ? '<b>' + n(c.qty[i.id]) + '</b>' : '') + '</td></tr>'; });
    });
    h += '</tbody></table></div>';
    h += '<h3 style="font-size:15px;margin:18px 0 8px">Received after the count (Odoo)</h3><div class="tablewrap"><table class="rec"><thead><tr><th>Date</th><th>Item</th><th class="n">Pieces</th><th>Order</th></tr></thead><tbody>' + (P.receipts || []).map(function (r) { return '<tr><td>' + nice(r.date) + '</td><td>' + esc(item(r.item).name) + '</td><td class="n">' + n(r.qty) + '</td><td class="small">' + esc(r.ref) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    h += '<h3 style="font-size:15px;margin:18px 0 8px">Open orders (Odoo, ' + nice(P.odooAt) + ')</h3><div class="tablewrap"><table class="rec"><thead><tr><th>Order</th><th>Supplier</th><th>Item</th><th class="n">Still to come</th><th>Ordered</th><th>Due</th><th>Note</th></tr></thead><tbody>' + (P.orders || []).map(function (o) { return '<tr><td>' + esc(o.ref) + '</td><td>' + esc(o.supplier) + '</td><td>' + esc(item(o.item).name) + '</td><td class="n">' + n(o.left) + '</td><td>' + nice(o.ordered) + '</td><td>' + (o.due ? nice(o.due) : '<span class="muted">–</span>') + '</td><td class="small">' + esc(o.note) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    return h;
  }

  var TABS = [['stock', 'Stock'], ['usage', 'Used per day'], ['breakage', 'Breakage & samples'], ['recipes', 'Per carton'], ['count', 'Count & orders']];
  function render() {
    var C = compute(), m = $('#main');
    var h = '<div class="row" style="justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:10px;margin-bottom:14px"><div><h1 style="font-size:26px;margin:0">Packaging materials</h1><p class="muted" style="margin:4px 0 0">From the ' + (C.count ? nice(C.count.date) : '–') + ' count, minus what the line packed' + (C.last ? ' up to ' + nice(C.last) : '') + '. Raw materials are not touched.</p></div></div>';
    h += '<div class="row" style="gap:6px;margin-bottom:14px;flex-wrap:wrap">' + TABS.map(function (t) { return '<a class="btn' + (S.tab === t[0] ? ' primary' : '') + '" href="#' + t[0] + '" style="text-decoration:none">' + t[1] + '</a>'; }).join('') + '</div>';
    h += S.tab === 'usage' ? vUsage(C) : S.tab === 'breakage' ? vBreak(C) : S.tab === 'recipes' ? vRec() : S.tab === 'count' ? vCount(C) : vStock(C);
    m.innerHTML = h;
    $$('[data-grp]').forEach(function (b) { b.onclick = function () { S.grp = b.dataset.grp; render(); }; });
    $$('[data-brand]').forEach(function (s) { s.onchange = function () { P.brand = P.brand || {}; if (s.value === 'Yamama') delete P.brand[s.dataset.brand]; else P.brand[s.dataset.brand] = s.value; save(); }; });
    $$('[data-dmg]').forEach(function (inp) { inp.onchange = function () { var id = inp.dataset.dmg, a = ACT.filter(function (x) { return x.id === id; })[0], cur = (P.damage || {})[id] || (function () { var f = fromNotes(a); return { bottle: f.bottle, sample: f.sample }; })(); cur[inp.dataset.f] = inp.value === '' ? null : +inp.value; P.damage = P.damage || {}; P.damage[id] = cur; save(); }; });
  }
  async function save() { try { await A.docs.save('packaging', P); A.toast('Saved'); } catch (e) { A.toast('Could not save: ' + (e.message || e)); } render(); }

  async function load() {
    var d = await A.sb.from('app_docs').select('data').eq('name', 'packaging').maybeSingle();
    P = (d.data && d.data.data) || null;
    var a = await A.sb.from('planner_docs').select('id,data').eq('coll', 'actuals');
    ACT = (a.data || []).map(function (x) { var o = x.data || {}; o.id = x.id; o.date = o.date || x.id.slice(0, 10); o.sec = o.sec || x.id.slice(11); if (!o.runs) o.runs = [{ product: o.product, size: o.size, boxes: o.boxes }]; return o; }).sort(function (x, y) { return x.id < y.id ? -1 : 1; });
  }
  window.ATICPackaging = {
    start: async function () {
      A = await ATIC.boot({ page: 'packaging', area: 'packaging', subs: [] }); if (!A) return;
      await load();
      if (!P) { $('#main').innerHTML = '<div class="panel"><h2>Packaging is not set up yet</h2><p class="muted">The packaging data has not been loaded.</p></div>'; return; }
      var h0 = location.hash.slice(1); if (TABS.some(function (t) { return t[0] === h0; })) S.tab = h0;
      window.addEventListener('hashchange', function () { var h = location.hash.slice(1); if (TABS.some(function (t) { return t[0] === h; })) { S.tab = h; render(); } });
      render();
      A.sb.channel('pkg-' + Math.random().toString(36).slice(2)).on('postgres_changes', { event: '*', schema: 'public', table: 'app_docs', filter: 'name=eq.packaging' }, async function () { await load(); render(); }).subscribe();
    },
    _compute: function () { return compute(); }, _rows: function () { return stockRows(compute()); }
  };
})();
