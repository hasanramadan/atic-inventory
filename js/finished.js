/* ATIC finished goods & destinations (29 Nov 2026, under testing).
   Stock = the finished-goods count (26 Nov) + every run packed after it (Line actuals, with its lot) − what was loaded.
   Each lot can have a destination (country / customer, with its flag) or be free.
   A load = one truck or container: cartons are taken from one or more lots, of one or more products, until its pallets are full.
   Saved in app_docs "finished": { asOf, source, lines, assign, loads }. */
(function () {
  var A, F, ACT = [], CAP = {}, LD = {}, S = { tab: 'stock', edit: null, load: null };
  var NAMES = { GM: 'Grenadine Molasses', BW: 'Orange Blossom Water', RW: 'Rose Water', LS: 'Lemon Substitute', WV: 'White Vinegar', FC: 'Fruit Cordial' };
  var COL = { GM: '#9b2335', BW: '#e8955b', RW: '#d9708f', WV: '#6fa8d6', FC: '#7b4fa0', LS: '#c7b52f' };
  var IMG = { 'GM|750ml': 'gren750', 'GM|300ml': 'gren300', 'BW|750ml': 'blossom750', 'BW|300ml': 'blossom300', 'RW|750ml': 'rose750', 'RW|300ml': 'rose300', 'LS|1L': 'lemon1l', 'WV|1L': 'vinegar1l', 'WV|3.785L': 'vinegar1l', 'GM|500ml': 'gren750' };
  var ORDER = ['GM', 'BW', 'RW', 'LS', 'WV', 'FC'];
  var FLAGS = [[/ksa|saudi|riyadh|jeddah|dammam/i, 'sa', 'Saudi Arabia'], [/kuwait/i, 'kw', 'Kuwait'], [/uae|emirates|dubai|abu dhabi|sharjah/i, 'ae', 'UAE'], [/qatar|doha/i, 'qa', 'Qatar'], [/oman|muscat|sohar|salalah/i, 'om', 'Oman'], [/gulf/i, 'om', 'Oman · Gulf Technical'], /* GULF, READY GULF, GULF (Not Ready) = Gulf Technical in Oman */ [/bahrain/i, 'bh', 'Bahrain'], [/iraq/i, 'iq', 'Iraq'], [/leban/i, 'lb', 'Lebanon'], [/jordan/i, 'jo', 'Jordan'], [/pakistan/i, 'pk', 'Pakistan'], [/yemen/i, 'ye', 'Yemen'], [/egypt/i, 'eg', 'Egypt'], [/syria/i, 'sy', 'Syria'], [/india/i, 'in', 'India'], [/\buk\b|united kingdom|london/i, 'gb', 'UK'], [/usa|united states/i, 'us', 'USA']];
  var TODAY = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function n(v) { return v == null || isNaN(v) ? '–' : Math.round(v).toLocaleString('en-US'); }
  function n1(v) { return v == null || isNaN(v) ? '–' : (Math.round(v * 10) / 10).toLocaleString('en-US'); }
  function nice(d) { if (!d) return ''; var p = d.split('-'); return +p[2] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+p[1] - 1] + (p[0] !== TODAY.slice(0, 4) ? ' ' + p[0] : ''); }
  function addYears(d, y) { var t = new Date(d + 'T00:00:00Z'); t.setUTCFullYear(t.getUTCFullYear() + y); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); }
  function addDaysF(d, k) { var t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); }
  function who() { return (A.profile && (A.profile.full_name || A.profile.username)) || ''; }
  function itemKey(l) { return l.product + '|' + l.size + (l.brand && l.brand !== 'Yamama' && l.brand !== 'Haley' ? '|' + l.brand : ''); }
  function itemName(k) { var p = k.split('|'); return (p[2] ? p[2] + ' ' : '') + (NAMES[p[0]] || p[0]) + ' ' + p[1]; }
  function shortName(k) { var p = k.split('|'); return (p[2] ? p[2] + ' ' : '') + p[0] + ' ' + p[1]; }
  function cpp(k) { var p = k.split('|'), c = CAP[p[0] + p[1].replace(/ml$/i, '')] || {}; return c.cpp || ({ '300ml': 84, '750ml': 70, '1L': 84, '3.785L': 54, '710ml': 70, '500ml': 70 })[p[1]] || 70; }
  function shade(hex, f) { var c = parseInt(hex.slice(1), 16), r = c >> 16, g = c >> 8 & 255, b = c & 255; var m = function (v) { return Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)))); }; return 'rgb(' + m(r) + ',' + m(g) + ',' + m(b) + ')'; }
  function flag(dest) { var f = FLAGS.filter(function (x) { return x[0].test(dest || ''); })[0]; return f ? '<img class="flg" src="https://flagcdn.com/24x18/' + f[1] + '.png" alt="" title="' + f[2] + '" width="20" height="15">' : '<span class="flg nf">◆</span>'; }
  function destTag(l) { return l.dest ? '<span class="dtag">' + flag(l.dest) + '<b>' + esc(l.dest) + '</b>' + (l.dn ? '<span>DN ' + esc(l.dn) + '</span>' : '') + (l.loadDate ? '<span>' + nice(l.loadDate) + '</span>' : '') + '</span>' : '<span class="dtag free">Free · no destination</span>'; }

  /* 17 Dec 2026: lots ALWAYS from old to new: lot number (YYDDD = made that day), then suffix, then production date */
  function lotKey(l) { var lot = String(l.lot || ''), m = /^(\d{5})(.*)$/.exec(lot), d = /^p(\d{4}-\d\d-\d\d)/.exec(l.id || ''); return (m ? m[1] : '99999') + '|' + (d ? d[1] : (l.prod || '9999')) + '|' + (m ? m[2] : lot) + '|' + (l.id || ''); }
  function byAge(a, b) { var x = lotKey(a), y = lotKey(b); return x < y ? -1 : x > y ? 1 : 0; }
  /* all lots: the count + runs packed after it */
  function lines() {
    var out = (F.lines || []).map(function (l) { return Object.assign({}, l); });
    /* a run already in the stock file (same lot, product and size) is never added again, whatever the file's date */
    var inFile = {}; (F.lines || []).forEach(function (l) { if (l.lot) inFile[String(l.lot) + '|' + l.product + '|' + l.size] = 1; });
    ACT.filter(function (a) { return a.date > F.asOf; }).forEach(function (a) {
      (a.runs || []).filter(function (r) { return r.boxes > 0 && !r.prepOnly && !(a.lot && inFile[String(a.lot) + '|' + r.product + '|' + r.size]); }).forEach(function (r) {
        var pe = peOf(a, r), base = 'p' + a.id + '|' + r.product + '|' + r.size, split = pe.length > 1 && pe.every(function (q) { return q.ctn > 0; }) && pe.reduce(function (t, q) { return t + q.ctn; }, 0) === r.boxes;
        (split ? pe : [pe[0] || {}]).forEach(function (q, j) {
          out.push({ id: base + (split && j ? '#' + j : ''), name: NAMES[r.product] || r.product, product: r.product, brand: 'Yamama', size: r.size, section: a.sec, qty: split ? q.ctn : r.boxes, prod: q.p || null, exp: q.e || null, lot: (split && q.lot) || a.lot || '', dest: '', dn: '', loadDate: null, remark: !split && pe.length > 1 ? 'Two P/E in this run: ' + pe.map(function (x) { return 'P ' + nice(x.p) + ' E ' + nice(x.e) + (x.ctn ? ' (' + n(x.ctn) + ')' : ''); }).join(' + ') : '', src: 'line' });
        });
      });
    });
    out.forEach(function (l) { var c = (F.corr || {})[l.id]; if (c) { l.qty = Math.max(0, l.qty + c); l.corrected = c; } });
    out.forEach(function (l) { var o = (F.assign || {})[l.id]; if (o) ['dest', 'dn', 'loadDate', 'remark'].forEach(function (k) { if (o[k] !== undefined) l[k] = o[k]; }); });
    var loadedT = {}; (F.loads || []).forEach(function (ld) { if (ld.status === 'loaded' && ld.dn) loadedT[tkey(ld.dest, ld.dn)] = 1; });
    out.forEach(function (l) {
      var al = (F.alloc || {})[l.id];
      if (!al) al = l.dest ? [{ dest: l.dest, qty: l.qty, dn: l.dn, loadDate: l.loadDate }] : [];
      /* a destination whose truck (same DN) is already loaded has left the warehouse: it is not shown on the lot any more */
      al = al.filter(function (x) { return !(x.dn && loadedT[tkey(x.dest, x.dn)]); });
      l.alloc = al; l.share = (F.share || {})[l.id] || null;
    });
    var took = {}, plan = {};
    (F.loads || []).forEach(function (ld) { (ld.picks || []).forEach(function (p) { var t = ld.status === 'loaded' ? took : plan; t[p.line] = (t[p.line] || 0) + p.qty; }); });
    out.forEach(function (l) { l.loaded = took[l.id] || 0; l.planned = plan[l.id] || 0; l.left = l.qty - l.loaded; l.k = itemKey(l); var a = 0; l.alloc.forEach(function (x) { a += x.qty || 0; }); l.dq = Math.min(l.left, a); l.dest = l.alloc.length ? l.alloc.map(function (x) { return x.dest; }).join(', ') : ''; });
    return out.sort(byAge);
  }
  /* P and E of a run: the Line report first (it can have two P/E with cartons), then the saved lot dates */
  function peOf(a, r) {
    if (r && r.pe && r.pe.length) return r.pe.map(function (q) { return { p: q.p, e: q.e, lot: q.lot || null, ctn: r.pe.length > 1 ? q.ctn : (q.ctn || r.boxes) }; });
    var t = a.notes || '', re = /P\s*(\d{1,2})\/(\d{1,2})\/(\d{4})[,;]?\s*E\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/g, m, out = [];
    var iso = function (d, mo, y) { return y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d).slice(-2); };
    while ((m = re.exec(t))) { var af = t.slice(m.index + m[0].length, m.index + m[0].length + 40), bf = t.slice(Math.max(0, m.index - 40), m.index), c = (af.match(/^\)?:?\s*([\d,]+)\s*cartons/) || bf.match(/([\d,]+)\s*cartons\s*\(?$/) || [])[1]; out.push({ p: iso(m[1], m[2], m[3]), e: iso(m[4], m[5], m[6]), ctn: c ? +c.replace(/,/g, '') : null }); }
    if (out.length) return out;
    var ld = ((LD.byActual || {})[a.id] || []).filter(function (x) { return x.product === r.product && x.size === r.size; })[0];
    return ld ? ld.pe : [];
  }
  function groupsOf(L) {
    var g = {}; L.forEach(function (l) { (g[l.k] = g[l.k] || { k: l.k, lots: [], t: 0, d: 0 }); g[l.k].lots.push(l); g[l.k].t += l.left; g[l.k].d += l.dq; });
    return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { var pa = a.k.split('|'), pb = b.k.split('|'); return (!!pa[2] - !!pb[2]) || (ORDER.indexOf(pa[0]) - ORDER.indexOf(pb[0])) || (b.t - a.t); });
  }
  function knownDests() { var o = {}; lines().forEach(function (l) { if (l.dest) o[l.dest] = 1; }); (F.loads || []).forEach(function (x) { if (x.dest) o[x.dest] = 1; }); ['KSA', 'Kuwait', 'UAE', 'Qatar', 'Oman', 'Bahrain'].forEach(function (d) { o[d] = 1; }); return Object.keys(o).sort(); }

  /* ---------- 3D pieces ---------- */
  function cube(w, h, d, col) {
    var face = 'background:repeating-linear-gradient(0deg,rgba(0,0,0,.13) 0 1px,transparent 1px 14px),repeating-linear-gradient(90deg,rgba(0,0,0,.09) 0 1px,transparent 1px 22px),' + col + ';';
    return '<div class="cb" style="width:' + w + 'px;height:' + h + 'px">' +
      '<i style="' + face + 'transform:translateZ(' + d / 2 + 'px)"></i>' +
      '<i style="' + face + 'width:' + d + 'px;left:' + (w - d) / 2 + 'px;transform:rotateY(90deg) translateZ(' + w / 2 + 'px);filter:brightness(.8)"></i>' +
      '<i style="' + face + 'width:' + d + 'px;left:' + (w - d) / 2 + 'px;transform:rotateY(-90deg) translateZ(' + w / 2 + 'px);filter:brightness(.8)"></i>' +
      '<i style="' + face + 'height:' + d + 'px;top:' + (h - d) / 2 + 'px;transform:rotateX(90deg) translateZ(' + h / 2 + 'px);filter:brightness(1.18)"></i></div>';
  }
  function tower(g, max) {
    var col = COL[g.k.split('|')[0]] || '#888', H = Math.max(10, Math.round(150 * g.t / max)), hd = Math.round(H * g.d / Math.max(1, g.t));
    return '<div class="tw">' + (hd ? cube(66, hd, 66, 'linear-gradient(180deg,#f0c75a,#c9971c)') : '') + (H - hd > 0 ? '<div class="tw2" style="bottom:' + hd + 'px">' + cube(66, H - hd, 66, 'linear-gradient(180deg,' + shade(col, .22) + ',' + shade(col, -.12) + ')') + '</div>' : '') + '</div>';
  }

  /* ---------- Stock: every product at once ---------- */
  var _otm = null; function openTrucksMemo() { if (!_otm) { _otm = allLoads(lines()); setTimeout(function () { _otm = null; }, 0); } return _otm; }
  function lotRow(l) {
    /* sample cartons set on an open truck from this lot (not loaded yet) */
    var sres = []; Object.keys(F.tsamples || {}).forEach(function (key) { var q = Number((F.tsamples[key] || {})[l.id]) || 0; if (!(q > 0)) return; var t = openTrucksMemo().filter(function (z) { return z.status !== 'loaded' && tkey(z.dest, z.dn) === key; })[0]; if (t) sres.push({ key: key, dest: t.dest, dn: t.dn, q: q, onLot: l.alloc.some(function (x) { return x.dn && tkey(x.dest, x.dn) === key; }) }); });
    var sq0 = sres.reduce(function (t, x) { return t + x.q; }, 0);
    var W = A.canWrite, free = Math.max(0, l.left - l.dq - sq0), h = '<div class="lot1' + (l.dq ? ' has' : '') + '"><div class="lh"><div><b>Lot ' + esc(l.lot || '–') + '</b><div class="lm">' + (l.prod || l.exp ? '<b class="pe">P ' + (l.prod ? nice(l.prod) : '?') + '</b> <b class="pe">E ' + (l.exp ? nice(l.exp) : '?') + '</b>' : 'P / E not labelled') + (l.section ? ' · section ' + esc(String(l.section).replace(/^S/, '/')) : '') + (l.corrected ? ' · <span class="small" style="color:#8a5a00">corrected ' + (l.corrected > 0 ? '+' : '') + n(l.corrected) + ' from a file</span>' : '') + (l.src === 'manual' ? ' · <span class="small" style="color:#8a5a00">added by hand</span>' + (W ? ' <button class="mini" data-gdel="' + esc(l.id) + '" style="color:#b42318">Remove</button>' : '') : '') + '</div></div><div class="lq">' + n(l.left) + '<span>cartons · ' + n1(l.left / cpp(l.k)) + ' pallets</span></div></div>';
    h += '<div class="allocs">' + l.alloc.map(function (x, i) {
      if (S.edit === l.id + '#' + i && W) return allocForm(l, x, i);
      return '<div class="al"><span class="dtag">' + flag(x.dest) + '<b>' + esc(x.dest) + '</b>' + (x.dn ? '<span>DN ' + esc(x.dn) + '</span>' : '') + (x.loadDate ? '<span>' + nice(x.loadDate) + '</span>' : '') + (x.by ? '<span>by ' + esc(String(x.by).split(' ')[0]) + '</span>' : '') + '</span><b class="aq">' + n(Math.min(x.qty, l.left)) + ' ctn' + (function () { var sp = x.dn ? (F.tsamples || {})[tkey(x.dest, x.dn)] : null; return sp && sp[l.id] ? ' <span class="small" style="color:#8a5a00;font-weight:600">+ ' + n1(sp[l.id]) + ' sample</span>' : ''; })() + '</b>' + (W ? '<button class="mini" data-aed="' + esc(l.id) + '#' + i + '">Edit</button>' : '') + (x.note ? '<div class="lnote">' + esc(x.note) + '</div>' : '') + '</div>';
    }).join('') + sres.filter(function (x) { return !x.onLot; }).map(function (x) { return '<div class="al"><span class="dtag">' + flag(x.dest) + '<b>' + esc(x.dest) + '</b><span>DN ' + esc(x.dn) + '</span><span>sample</span></span><b class="aq">' + n1(x.q) + ' ctn <span class="small" style="color:#8a5a00;font-weight:600">sample</span></b></div>'; }).join('') + (free > 0 ? '<div class="al fr"><span class="dtag free">Free · no destination</span><b class="aq">' + n(free) + ' ctn</b></div>' : '') +
      (S.edit === l.id + '#new' && W ? allocForm(l, { dest: '', qty: free, dn: '', loadDate: '' }, 'new') : (W && free > 0 ? '<button class="mini add" data-aed="' + esc(l.id) + '#new">＋ Give a destination</button>' : '')) + '</div>';
    if (l.remark) h += '<div class="lnote">' + esc(l.remark) + '</div>';
    return h + '</div>';
  }
  function allocForm(l, x, i) {
    var T = openTrucks(lines());
    var pick = T.length ? '<select id="aTruck" style="grid-column:1/-1;padding:7px;border:1px solid #cfd8e3;border-radius:8px"><option value="">Put it on a truck already being filled… (optional)</option>' + T.map(function (t) { var I = loadInfo(t, lines()); return '<option value="' + esc(tkey(t.dest, t.dn)) + '"' + (x.dn && tkey(x.dest, x.dn) === tkey(t.dest, t.dn) ? ' selected' : '') + '>' + esc(t.dest) + ' · DN ' + esc(t.dn) + ' · ' + n1(I.pal) + ' / ' + I.cap + ' pallets</option>'; }).join('') + '</select>' : '';
    return '<div class="aform">' + pick + '<input id="aDest" list="destList" value="' + esc(x.dest) + '" placeholder="Destination (KSA, Kuwait…)"><input id="aQty" type="number" min="1" value="' + (x.qty || '') + '" placeholder="Cartons"><input id="aDn" value="' + esc(x.dn || '') + '" placeholder="DN"><input id="aDate" type="date" value="' + (x.loadDate || '') + '" title="Loading date"><input id="aNote" value="' + esc(x.note || '') + '" placeholder="Note"><label class="small" style="display:flex;align-items:center;gap:6px" title="Sample cartons taken from this lot for this truck (0.5, 1, 1.5…). Leave empty for none.">Samples from this lot <input id="aSmp" type="number" min="0" step="0.5" style="width:80px" value="' + (function () { var sp = x.dn ? (F.tsamples || {})[tkey(x.dest, x.dn)] : null; return sp && sp[l.id] != null ? sp[l.id] : ''; })() + '" placeholder="0"></label><div class="row" style="gap:6px;margin-top:6px"><button class="btn primary" id="aSave" data-id="' + esc(l.id) + '" data-i="' + i + '">Save</button>' + (i !== 'new' ? '<button class="btn" id="aDel" data-id="' + esc(l.id) + '" data-i="' + i + '">Remove destination</button>' : '') + '<button class="btn ghost" data-cancel="1">Cancel</button></div></div>';
  }
  function filterBar(all) {
    var prods = {}, dests = {}; all.forEach(function (l) { prods[l.product] = 1; l.alloc.forEach(function (x) { dests[x.dest] = 1; }); });
    var ps = ORDER.filter(function (p) { return prods[p]; }).concat(Object.keys(prods).filter(function (p) { return ORDER.indexOf(p) < 0; }));
    return '<div class="fbar"><span class="small muted">Show</span>' + ['all'].concat(ps).map(function (p) { return '<button class="chipb' + ((S.fp || 'all') === p ? ' on' : '') + '" data-fp="' + p + '">' + (p === 'all' ? 'All products' : esc(p) + ' <span>' + esc(NAMES[p] || '') + '</span>') + '</button>'; }).join('') +
      '<select id="fd" class="fsel"><option value="">Any destination</option><option value="__free"' + (S.fd === '__free' ? ' selected' : '') + '>Free only (no destination)</option><option value="__any"' + (S.fd === '__any' ? ' selected' : '') + '>With a destination</option>' + Object.keys(dests).sort().map(function (d) { return '<option' + (S.fd === d ? ' selected' : '') + '>' + esc(d) + '</option>'; }).join('') + '</select></div>';
  }
  function keepLot(l) {
    if (S.fp && S.fp !== 'all' && l.product !== S.fp) return false;
    if (S.fd === '__free') return l.left - l.dq > 0;
    if (S.fd === '__any') return l.dq > 0;
    if (S.fd) return l.alloc.some(function (x) { return x.dest === S.fd; });
    return true;
  }
  function vStock() {
    var ALL = lines().filter(function (l) { return l.left > 0; });
    var G = groupsOf(ALL.filter(keepLot)), max = Math.max.apply(null, G.map(function (g) { return g.t; }).concat([1])), tot = 0, dd = 0, byDest = {};
    G.forEach(function (g) { tot += g.t; dd += g.d; g.lots.forEach(function (l) { l.alloc.forEach(function (x) { byDest[x.dest] = (byDest[x.dest] || 0) + Math.min(x.qty, l.left); }); }); });
    var h = '<datalist id="destList">' + knownDests().map(function (d) { return '<option value="' + esc(d) + '">'; }).join('') + '</datalist>';
    h += truckStrip(lines());
    if (A.canWrite) h += S.addG ? addForm() : '<div class="row" style="gap:8px;margin-bottom:12px"><button class="btn" id="gOpen">＋ Add goods by hand</button><label class="btn" for="fChk" style="display:inline-flex">⇪ Check a finished goods file</label><input type="file" id="fChk" accept=".xlsx,.xls,.csv" hidden><span class="small muted">Excel or CSV, the daily finished material file</span></div>';
    h += filterBar(ALL);
    h += '<div class="sumrow"><div class="sm"><span>In the warehouse</span><b>' + n(tot) + '</b><i>cartons</i></div><div class="sm"><span>With a destination</span><b>' + n(dd) + '</b><i>' + Object.keys(byDest).map(function (d) { return flag(d) + ' ' + esc(d) + ' ' + n(byDest[d]); }).join(' · ') + '</i></div><div class="sm"><span>Free (no destination)</span><b>' + n(tot - dd) + '</b><i>cartons</i></div><div class="sm"><span>Count</span><b>' + nice(F.asOf) + '</b><i>+ every run packed after it</i></div></div>';
    h += '<div class="pgrid">' + G.map(function (g) {
      var p = g.k.split('|'), im = IMG[p[0] + '|' + p[1]], col = COL[p[0]] || '#888', bh = /300/.test(p[1]) ? 150 : 178;
      var bottle = im ? '<img class="bt" src="img/products/' + im + '.webp" alt="" draggable="false" style="height:' + bh + 'px' + (p[2] ? ';filter:saturate(.55) brightness(.9)' : '') + '">' : '<div class="bt gl" style="height:150px;background:linear-gradient(180deg,' + shade(col, .35) + ',' + shade(col, -.2) + ')"></div>';
      return '<div class="fgc" style="--c:' + col + '"><div class="stagew"><div class="stage"><div class="plinth"></div>' + tower(g, max) + bottle + '</div></div><div class="pinfo"><h3>' + esc(itemName(g.k)) + '</h3><div class="nums"><div><b>' + n(g.t) + '</b><span>cartons</span></div><div><b>' + n1(g.t / cpp(g.k)) + '</b><span>pallets</span></div><div><b class="gd">' + n(g.d) + '</b><span>with destination</span></div><div><b>' + n(g.t - g.d) + '</b><span>free</span></div></div>' +
        '<div class="lots">' + g.lots.sort(byAge).map(lotRow).join('') + '</div></div></div>';
    }).join('') + '</div>' + (G.length ? '' : '<p class="muted">Nothing matches this filter.</p>');
    return h;
  }

  /* ---------- Loads: what goes in, for whom, from which lots ---------- */
  function loadInfo(ld, L) {
    var rows = (ld.picks || []).map(function (p, i) { var l = L.filter(function (x) { return x.id === p.line; })[0] || (p.lot ? { id: p.line, lot: p.lot, k: p.k || '?|?', prod: p.prod || null, exp: p.exp || null, left: 0 } : { lot: '?', k: '?|?' }); return { i: i, p: p, l: l, pal: p.qty / cpp(l.k) }; });
    /* 16 Dec 2026: lots always from old to new (production date, then lot number); samples last */
    var age = function (r) { return lotKey(Object.assign({}, r.l, { id: r.l.id || r.p.line })); };
    rows.sort(function (a, b) { return (!!a.p.sample - !!b.p.sample) || (age(a) < age(b) ? -1 : age(a) > age(b) ? 1 : a.i - b.i); });
    var pal = rows.reduce(function (t, r) { return t + r.pal; }, 0), ctn = rows.reduce(function (t, r) { return t + r.p.qty; }, 0);
    var prods = {}; rows.forEach(function (r) { if (!r.p.sample) prods[r.l.k] = 1; });
    var hasS = rows.some(function (r) { return r.p.sample; });
    return { rows: rows, pal: pal, ctn: ctn, cap: ld.pallets || 22, samples: hasS ? 0 : Object.keys(prods).length };
  }
  function truck3d(I) {
    /* the container from the side: the cartons fill the pallets in loading order, so a full truck shows every slot full and a part pallet shows its real height */
    var segs = I.rows.map(function (r) { return { col: COL[r.l.k.split('|')[0]] || '#888', lot: r.l.lot, pal: r.p.sample ? 0 : r.pal }; }).filter(function (x) { return x.pal > 1e-6; });
    var cap = I.pal > I.cap + .05 ? Math.ceil(I.pal - .05) : I.cap, si = 0, slots = '', full = I.pal >= I.cap - .05;
    for (var k = 0; k < cap; k++) {
      var room = 1, parts = [];
      while (room > 1e-6 && si < segs.length) { var t = Math.min(room, segs[si].pal); parts.push({ col: segs[si].col, lot: segs[si].lot, h: t }); segs[si].pal -= t; room -= t; if (segs[si].pal <= 1e-6) si++; }
      var fill = 1 - room; if (fill > .97) fill = 1;
      if (fill <= .02) { slots += '<i class="sl em"></i>'; continue; }
      var at = 0, stops = parts.map(function (p) { var a = at / fill * 100, b = (at + p.h) / fill * 100; at += p.h; return p.col + ' ' + a.toFixed(1) + '% ' + b.toFixed(1) + '%'; }).join(',');
      slots += '<i class="sl" title="' + esc(parts.map(function (p) { return 'Lot ' + p.lot + ': ' + Math.round(p.h * 100) + '% of a pallet'; }).join(' + ')) + '"><b style="height:' + Math.round(fill * 100) + '%;background:linear-gradient(0deg,' + stops + ');animation-delay:' + (k * 45) + 'ms"></b></i>';
    }
    return '<div class="truck"><div class="cont' + (full ? ' full' : '') + '"><div class="slots" style="grid-template-columns:repeat(' + Math.ceil(cap / 2) + ',1fr)">' + slots + '</div></div><div class="cab"><span></span></div><div class="wh w1"></div><div class="wh w2"></div><div class="wh w3"></div></div>';
  }
  /* a destination with a DN on a lot becomes a load by itself: one per DN (and loading day) */
  /* trucks: every DN is one truck. Lots given a destination with that DN fill it, together with the lots chosen on a load with the same DN. */
  function tkey(dest, dn) { return String(dn || '').trim() + '|' + String(dest || '').trim().toLowerCase(); }
  function allLoads(L) {
    var out = [], byKey = {};
    (F.loads || []).forEach(function (ld) { var o = Object.assign({}, ld, { picks: (ld.picks || []).map(function (p) { return Object.assign({}, p); }) }); out.push(o); if (ld.dn && ld.status !== 'loaded') byKey[tkey(ld.dest, ld.dn)] = o; });
    var done = {}; (F.loads || []).forEach(function (ld) { if (ld.dn && ld.status === 'loaded') done[tkey(ld.dest, ld.dn)] = 1; });
    L.forEach(function (l) { l.alloc.forEach(function (x) {
      var q = Math.min(x.qty || 0, l.left); if (!x.dn || q <= 0) return; var k = tkey(x.dest, x.dn); if (done[k]) return;
      var o = byKey[k]; if (!o) { o = byKey[k] = { id: 'auto:' + k, auto: true, dest: x.dest, dn: x.dn, date: x.loadDate || null, pallets: ((F.trucks || {})[k] || {}).pallets || 22, picks: [], status: 'planned' }; out.push(o); }
      if (x.loadDate && (!o.date || x.loadDate < o.date)) o.date = x.loadDate;
      if (!o.picks.some(function (p) { return p.line === l.id; })) o.picks.push({ line: l.id, qty: q, fromLot: true });
    }); });
    /* 15 Dec 2026: a full truck of lemon (LS) or white vinegar (WV) is 24 pallets; others stay 22 unless set on the truck */
    out.forEach(function (o) { if (!o.auto || ((F.trucks || {})[tkey(o.dest, o.dn)] || {}).pallets) return;
      if (o.picks.length && o.picks.every(function (p) { return /\|(LS|WV)\|/.test(p.line); })) o.pallets = 24; });
    return out;
  }
  /* 21 Dec 2026: every truck says who made it (first name) */
  function byOf(t) { var b = t.by; if (!b && t.dn) Object.keys(F.alloc || {}).some(function (lid) { return (F.alloc[lid] || []).some(function (x) { if (x.dn && tkey(x.dest, x.dn) === tkey(t.dest, t.dn) && x.by) { b = x.by; return true; } }); }); return b ? String(b).split(' ')[0] : ''; }
  function autoLoads(L) { return allLoads(L).filter(function (x) { return x.auto; }); }
  function openTrucks(L) { return allLoads(L).filter(function (x) { return x.status !== 'loaded' && x.dn; }); }
  function truckStrip(L) {
    var T = openTrucks(L); if (!T.length) return '';
    return '<div class="tstrip"><div class="small muted" style="letter-spacing:.08em;text-transform:uppercase;font-weight:600;margin-bottom:6px">Trucks being filled</div><div class="trow">' + T.map(function (t) {
      var I = loadInfo(t, L), full = I.pal >= I.cap - .05, pct = Math.min(100, I.pal / I.cap * 100);
      return '<a class="tcard' + (full ? ' full' : '') + '" href="#loads"><div class="row" style="gap:8px">' + flag(t.dest) + '<b>' + esc(t.dest) + '</b><span class="small muted">DN ' + esc(t.dn) + (t.date ? ' · ' + nice(t.date) : '') + (byOf(t) ? ' · by ' + esc(byOf(t)) : '') + '</span></div><div class="tbar"><i style="width:' + pct + '%"></i></div><div class="small"><b>' + n1(I.pal) + ' / ' + I.cap + ' pallets</b> · ' + n(I.ctn) + ' ctn · ' + (full ? '<b style="color:var(--green)">Full, ready for loading</b>' : n1(I.cap - I.pal) + ' pallets of space') + '</div></a>';
    }).join('') + '</div></div>';
  }
  function vLoads(part) {
    var L = lines(), ls = allLoads(L).slice().sort(function (a, b) { return (a.status === 'loaded') - (b.status === 'loaded') || ((a.date || '9') < (b.date || '9') ? -1 : 1); });
    var h = '<datalist id="destList">' + knownDests().map(function (d) { return '<option value="' + esc(d) + '">'; }).join('') + '</datalist>';
    h += '<p class="hint" style="margin:0 0 12px">A load is one truck or container going to one destination. Take cartons from any lots, even of different products, until its pallets are full. Each load shows exactly what goes in and from which lot. When it leaves, press <b>Mark loaded</b> and those cartons leave the stock.</p>';
    if (A.canWrite) h += '<div class="newload"><b>New load</b><input id="nDest" list="destList" placeholder="Destination (KSA, Kuwait…)"><input id="nDn" placeholder="DN" style="width:90px"><input id="nDate" type="date" title="Loading date"><label class="small">Pallets in a full load <input id="nPal" type="number" min="1" value="22" style="width:64px"></label><button class="btn primary" id="nSave">Create</button></div>';
    if (!ls.length) return part === 'loaded' ? '<p class="muted">No truck has been loaded yet. When you press Mark loaded, the truck is kept here with its lots.</p>' : h + '<p class="muted">No loads yet.</p>';
    var drawCard = function (ld) {
      var I = loadInfo(ld, L), open = S.load === ld.id && A.canWrite && ld.status !== 'loaded', pct = Math.min(100, I.pal / I.cap * 100);
      h += '<div class="ldc' + (ld.status === 'loaded' ? ' done' : '') + '"><div class="ldh"><div class="row" style="gap:10px">' + (ld.dest ? flag(ld.dest) : '') + '<div><h3>' + esc(ld.dest || 'No destination') + (ld.auto ? ' <span class="chip info" style="font-size:11px;vertical-align:middle">from the lots with DN ' + esc(ld.dn) + '</span>' : '') + '</h3><div class="small muted">' + (ld.dn ? 'DN ' + esc(ld.dn) + ' · ' : '') + (ld.date ? 'Loading ' + nice(ld.date) : 'No loading date') + (byOf(ld) ? ' · made by ' + esc(byOf(ld)) : '') + (ld.status === 'loaded' ? ' · <b style="color:var(--green)">Loaded ' + nice(ld.loadedOn) + '</b>' + (ld.loadedBy ? ' by ' + esc(String(ld.loadedBy).split(' ')[0]) : '') : '') + '</div></div></div>' +
        '<div class="row" style="gap:6px">' + (I.rows.length ? '<button class="btn" data-dnote="' + esc(ld.id) + '" title="Printable delivery note for this truck">🖨 Delivery note</button>' : '') + (!A.canWrite ? '' : ld.status === 'loaded' ? '<button class="btn" data-unload="' + esc(ld.id) + '" title="Put these cartons back in the stock">Undo loading</button>' : ('<button class="btn" data-tedit="' + esc(ld.id) + '">Edit truck</button>' + (ld.auto ? '' : (open ? '<button class="btn" data-lclose="1">Done</button>' : '<button class="btn" data-lopen="' + ld.id + '">Add lots</button>')) + '<button class="btn primary" data-' + (ld.auto ? 'aload' : 'lload') + '="' + esc(ld.id) + '">Mark loaded</button><button class="btn ghost" data-tdel="' + esc(ld.id) + '" title="Delete this truck">Delete</button>')) + '</div></div>';
      if (S.tedit === ld.id && A.canWrite) h += '<div class="aform" style="margin-top:10px"><input id="tDest" list="destList" value="' + esc(ld.dest || '') + '" placeholder="Destination"><input id="tDn" value="' + esc(ld.dn || '') + '" placeholder="DN"><input id="tDate" type="date" value="' + (ld.date || '') + '" title="Loading date"><input id="tPal" type="number" min="1" value="' + (ld.pallets || 22) + '" title="Pallets in a full truck"><div class="row" style="gap:6px"><button class="btn primary" id="tSave" data-id="' + esc(ld.id) + '">Save</button><button class="btn ghost" id="tX">Cancel</button><span class="small muted">Changing the DN or destination moves every lot on this truck with it.</span></div></div>';
      h += '<div class="ldbody">' + truck3d(I) + '<div class="fill"><div class="fb"><i style="width:' + pct + '%"></i></div><div><b>' + n1(I.pal) + ' of ' + I.cap + ' pallets</b> · ' + n(I.ctn) + ' cartons' + (ld.status !== 'loaded' && sampleTotal(sampleSpec(ld, ld.picks)) > 0 ? ' <span class="small muted">+ ' + n1(sampleTotal(sampleSpec(ld, ld.picks))) + ' sample carton' + (sampleTotal(sampleSpec(ld, ld.picks)) === 1 ? '' : 's') + ' when loaded</span>' : '') + ' · ' + (I.pal >= I.cap - .01 ? '<b style="color:var(--green)">Full</b>' : n1(I.cap - I.pal) + ' pallets of space left') + '</div></div></div>';
      if (I.rows.length && ld.dn) h += samplesBox(ld);
      var canEd = A.canWrite && ld.status !== 'loaded';
      h += '<div class="tablewrap" style="margin-top:10px"><table class="rec"><thead><tr><th>Product</th><th>Lot</th><th>P (production)</th><th>E (expiry)</th><th class="n">Cartons</th><th class="n">Pallets</th><th></th></tr></thead><tbody>' + (I.rows.length ? I.rows.map(function (r) {
        var key = ld.id + '|' + r.i, ed = S.pedit === key && canEd;
        return '<tr' + (ed ? ' style="background:#f7f9fc"' : '') + '><td><span class="dot" style="background:' + (COL[r.l.k.split('|')[0]] || '#888') + '"></span>' + esc(shortName(r.l.k)) + '</td><td><b>' + esc(r.l.lot) + '</b></td><td>' + nice(r.l.prod) + '</td><td>' + nice(r.l.exp) + '</td>' +
          (ed ? '<td class="n" colspan="2"><input id="pQ" type="number" min="1" value="' + r.p.qty + '" style="width:100px;padding:6px;border:1px solid #cfd8e3;border-radius:8px;text-align:right"> <span class="small muted">of ' + n(r.l.left - (r.p.fromLot ? 0 : r.l.planned - r.p.qty)) + '</span></td><td style="white-space:nowrap"><button class="mini" id="pSave" data-k="' + esc(key) + '">Save</button> <button class="mini ghosty" style="margin:0" id="pX">Cancel</button></td>'
            : '<td class="n"><b>' + n(r.p.qty) + '</b>' + (r.p.sample ? ' <span class="small muted">sample</span>' : '') + '</td><td class="n">' + n1(r.pal) + '</td><td style="white-space:nowrap">' + (canEd ? '<button class="mini" data-ped="' + esc(key) + '">Change</button> <button class="mini" data-prm="' + esc(key) + '" style="color:#b42318;border-color:#f0c9c4">Remove</button>' : '') + (r.p.fromLot ? ' <span class="small muted">set on the lot</span>' : '') + '</td>') + '</tr>';
      }).join('') + (function () {
        /* sample cartons: on a loaded truck they are already in the list; on an open truck they are shown as they will leave */
        var real = I.rows.filter(function (r) { return !r.p.sample; }).reduce(function (t, r) { return t + r.p.qty; }, 0);
        var sm = ld.status === 'loaded' ? [] : withSamples((ld.picks || []).filter(function (p) { return !p.sample; }), ld).filter(function (p) { return p.sample; });
        var sRows = sm.map(function (p) { var l = L.filter(function (x) { return x.id === p.line; })[0] || { lot: '?', k: '?|?' }; return '<tr class="smprow"><td><span class="dot" style="background:' + (COL[l.k.split('|')[0]] || '#888') + '"></span>' + esc(shortName(l.k)) + ' <span class="chip warn" style="font-size:11px">sample</span></td><td><b>' + esc(l.lot) + '</b></td><td>' + nice(l.prod) + '</td><td>' + nice(l.exp) + '</td><td class="n"><b>' + n1(p.qty) + '</b></td><td class="n">–</td><td class="small muted">leaves with the truck</td></tr>'; }).join('');
        var sTot = I.rows.filter(function (r) { return r.p.sample; }).reduce(function (t, r) { return t + r.p.qty; }, 0) + sm.reduce(function (t, p) { return t + p.qty; }, 0);
        return sRows + '<tr><td colspan="4"><b>Total</b>' + (sTot ? ' <span class="small muted">' + n(real) + ' cartons + ' + n1(sTot) + ' sample' + (sTot === 1 ? '' : 's') + '</span>' : '') + '</td><td class="n"><b>' + n1(real + sTot) + '</b></td><td class="n"><b>' + n1(I.pal) + '</b></td><td></td></tr>';
      })() : '<tr><td colspan="7" class="muted">Nothing on this truck yet.</td></tr>') + '</tbody></table></div>';
      if (open) {
        var G = groupsOf(L.filter(function (l) { return l.left - l.planned > 0; }));
        h += '<div class="pick"><div class="row" style="justify-content:space-between"><b>Take cartons from these lots</b><span class="small muted">Type the cartons next to each lot (or press All), then press Add to the load. Lots already meant for ' + esc(ld.dest || 'this destination') + ' are highlighted.</span></div>' + G.map(function (g) {
          return '<div class="pg"><div class="pgh"><span class="dot" style="background:' + (COL[g.k.split('|')[0]] || '#888') + '"></span><b>' + esc(itemName(g.k)) + '</b><span class="small muted">' + cpp(g.k) + ' cartons per pallet</span><button class="btn ghost" data-fill="' + esc(g.k) + '" style="padding:2px 10px;margin-left:auto">Fill the space with this (oldest lots first)</button></div>' +
            g.lots.filter(function (l) { return l.left - l.planned > 0; }).map(function (l) { var mine = ld.dest && l.alloc.some(function (x) { return x.dest.toLowerCase() === ld.dest.toLowerCase(); }); return '<div class="pl2' + (mine ? ' mine' : '') + '"><span>Lot <b>' + esc(l.lot) + '</b></span><span class="small">' + ('P ' + (l.prod ? nice(l.prod) : '?') + ' · E ' + (l.exp ? nice(l.exp) : '?')) + '</span><span class="small">' + n(l.left - l.planned) + ' free to load</span><span class="small">' + (l.dest ? flag(l.dest) + ' ' + esc(l.dest) : '<span class="muted">no destination</span>') + '</span><input type="number" min="0" max="' + (l.left - l.planned) + '" data-q="' + esc(l.id) + '" placeholder="cartons"><button class="btn ghost" data-all="' + esc(l.id) + '" style="padding:2px 8px" title="All of this lot">All</button></div>'; }).join('') + '</div>';
        }).join('') + '<div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn primary" id="pAdd" data-ld="' + ld.id + '">Add to the load</button></div></div>';
      }
      h += '</div>';
    };
    var openL = ls.filter(function (x) { return x.status !== 'loaded'; }), done = ls.filter(function (x) { return x.status === 'loaded'; });
    if (part !== 'loaded') { if (!openL.length) h += '<p class="muted">No truck is being filled. Give lots a destination with a DN, or create a new load above.</p>'; openL.forEach(drawCard); if (done.length) h += '<p class="small muted" style="margin-top:14px">' + done.length + ' loaded truck' + (done.length > 1 ? 's are' : ' is') + ' in <a href="#loaded">Loaded trucks</a>.</p>';
      if ((F.trash || []).length && A.canWrite) h += '<div class="panel" style="margin-top:14px;padding:12px 14px"><b>Deleted trucks</b> <span class="small muted">Bring one back with its lots, DN, date and samples.</span>' + F.trash.map(function (T, k) { return '<div class="row" style="gap:10px;margin-top:8px">' + flag(T.dest || '') + '<span><b>' + esc(T.dest || '') + '</b>' + (T.dn ? ' DN ' + esc(T.dn) : '') + ' · ' + (T.allocs || []).length + ' lot' + ((T.allocs || []).length === 1 ? '' : 's') + ' · deleted ' + nice(T.at.slice(0, 10)) + (T.by ? ' by ' + esc(T.by) : '') + '</span><button class="mini" data-restore="' + k + '">Restore</button></div>'; }).reverse().join('') + '</div>';
      return h; }
    h = '';
    /* every loaded truck is kept: filter by loading day, destination, product, lot or DN */
    var F2 = S.lf = S.lf || {}, prods = {}, dests = {};
    done.forEach(function (ld) { if (ld.dest) dests[ld.dest] = 1; loadInfo(ld, L).rows.forEach(function (r) { prods[r.l.k] = 1; }); });
    var keep = done.filter(function (ld) { var I = loadInfo(ld, L), d = ld.loadedOn || ld.date || '';
      if (F2.from && d < F2.from) return false; if (F2.to && d > F2.to) return false; if (F2.dest && ld.dest !== F2.dest) return false;
      if (F2.prod && !I.rows.some(function (r) { return r.l.k === F2.prod; })) return false;
      if (F2.q) { var q = F2.q.toLowerCase(); if (!(String(ld.dn || '').toLowerCase().indexOf(q) >= 0 || I.rows.some(function (r) { return String(r.l.lot || '').toLowerCase().indexOf(q) >= 0; }))) return false; }
      return true; }).sort(function (a, b) { return (a.loadedOn || '') < (b.loadedOn || '') ? 1 : -1; });
    var tc = 0, tp = 0; keep.forEach(function (ld) { var I = loadInfo(ld, L); tc += I.ctn; tp += I.pal; });
    h += '<p class="hint" style="margin:0 0 10px">Every truck marked loaded, with its lots, P and E, cartons and pallets. ' + done.length + ' in total.</p>';
    h += '<div class="lfbar" style="display:flex;flex-wrap:wrap;gap:8px;align-items:end;background:#f7f9fc;border:1px solid #dfe6ee;border-radius:12px;padding:10px 12px;margin-bottom:10px">' +
      [['all', 'All'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['month', 'This month']].map(function (b) { return '<button class="btn' + ((F2.quick || 'all') === b[0] ? ' primary' : '') + '" data-lq="' + b[0] + '" style="padding:5px 10px">' + b[1] + '</button>'; }).join('') +
      '<label class="small">From<br><input type="date" id="lfFrom" value="' + (F2.from || '') + '" style="padding:5px"></label><label class="small">To<br><input type="date" id="lfTo" value="' + (F2.to || '') + '" style="padding:5px"></label>' +
      '<label class="small">Destination<br><select id="lfDest" style="padding:5px"><option value="">All</option>' + Object.keys(dests).sort().map(function (d) { return '<option' + (F2.dest === d ? ' selected' : '') + '>' + esc(d) + '</option>'; }).join('') + '</select></label>' +
      '<label class="small">Product<br><select id="lfProd" style="padding:5px"><option value="">All</option>' + Object.keys(prods).sort().map(function (k) { return '<option value="' + esc(k) + '"' + (F2.prod === k ? ' selected' : '') + '>' + esc(shortName(k)) + '</option>'; }).join('') + '</select></label>' +
      '<label class="small">Lot or DN<br><input id="lfQ" value="' + esc(F2.q || '') + '" placeholder="e.g. 26333 or 759" style="padding:5px;width:140px"></label>' +
      '<span class="small" style="margin-left:auto"><b>' + keep.length + '</b> truck' + (keep.length === 1 ? '' : 's') + ' · <b>' + n(tc) + '</b> ctn · <b>' + n1(tp) + '</b> pallets</span></div>';
    if (!done.length) h += '<p class="muted">No truck has been loaded yet. When you press Mark loaded, the truck is kept here with its lots.</p>';
    else if (!keep.length) h += '<p class="muted">No loaded truck matches this filter.</p>';
    keep.forEach(drawCard);
    return h;
  }


  /* ---------- Ask ATIC on this page ---------- */
  function rcRow(dot, title, sub, badge, bcls) { return '<div class="rc-row"><i class="dot ' + dot + '"></i><div><b>' + title + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>' + (badge ? '<span class="rc-b ' + (bcls || '') + '">' + badge + '</span>' : '') + '</div>'; }
  function rcHead(t, sub) { return '<div class="rc-h"><span>' + t + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; }
  function peS(l) { return 'P ' + (l.prod ? nice(l.prod) : '?') + ' · E ' + (l.exp ? nice(l.exp) : '?'); }
  function prodCard(g) { return rcHead('📦 ' + esc(itemName(g.k)), n(g.t) + ' cartons · ' + n1(g.t / cpp(g.k)) + ' pallets · ' + n(g.d) + ' with a destination') + '<div class="rc-list">' + g.lots.map(function (l) { var free = Math.max(0, l.left - l.dq); return rcRow(l.dq ? 'warn' : 'ok', 'Lot ' + esc(l.lot) + ' · ' + n(l.left) + ' ctn', peS(l) + (l.alloc.length ? ' · ' + l.alloc.map(function (x) { return esc(x.dest) + ' ' + n(Math.min(x.qty, l.left)) + (x.dn ? ' (DN ' + esc(x.dn) + ')' : ''); }).join(', ') : '') + (free && l.dq ? ' · free ' + n(free) : ''), l.dq ? (free ? 'part promised' : esc(l.alloc[0].dest)) : 'free', l.dq ? 'warn' : 'ok'); }).join('') + '</div>'; }
  function whichProducts(q) {
    var P0 = [[/grenadine|\bgm\b|دبس/, 'GM'], [/blossom|\bbw\b|زهر/, 'BW'], [/rose|\brw\b|ورد/, 'RW'], [/lemon|\bls\b|ليمون/, 'LS'], [/vinegar|\bwv\b|خل/, 'WV'], [/cordial|\bfc\b/, 'FC']], ps = P0.filter(function (x) { return x[0].test(q); }).map(function (x) { return x[1]; }), sz = (q.match(/\b(300|750|500|710|1\s?l|3\.785)\b/) || [])[1];
    if (!ps.length && !sz) return null;
    return groupsOf(lines().filter(function (l) { return l.left > 0; })).filter(function (g) { var p = g.k.split('|'); return (!ps.length || ps.indexOf(p[0]) >= 0) && (!sz || p[1].replace(/\s/g, '').toLowerCase().indexOf(sz.replace(/\s/g, '').toLowerCase()) === 0); });
  }
  function stockCard() { var G = groupsOf(lines().filter(function (l) { return l.left > 0; })), t = 0, d = 0; G.forEach(function (g) { t += g.t; d += g.d; }); return rcHead('🏬 In the warehouse', n(t) + ' cartons · ' + n(d) + ' with a destination · ' + n(t - d) + ' free') + '<div class="rc-list">' + G.map(function (g) { return rcRow('ok', esc(itemName(g.k)), n(g.t) + ' cartons · ' + n1(g.t / cpp(g.k)) + ' pallets · ' + g.lots.length + ' lot' + (g.lots.length > 1 ? 's' : ''), g.d ? n(g.d) + ' promised' : 'all free', g.d ? 'warn' : 'ok'); }).join('') + '</div>'; }
  function trucksCard() { var L = lines(), T = openTrucks(L); if (!T.length) return rcHead('🚚 Trucks', '') + '<div class="rc-note">No truck is being filled. Give lots a destination with a DN to start one.</div>'; return rcHead('🚚 Trucks being filled', T.length + '') + '<div class="rc-list">' + T.map(function (t) { var I = loadInfo(t, L), full = I.pal >= I.cap - .05; return rcRow(full ? 'ok' : 'warn', esc(t.dest) + ' · DN ' + esc(t.dn), n1(I.pal) + ' of ' + I.cap + ' pallets · ' + n(I.ctn) + ' cartons · lots ' + I.rows.map(function (r) { return esc(r.l.lot); }).join(', '), full ? 'Ready' : n1(I.cap - I.pal) + ' pal space', full ? 'ok' : 'warn'); }).join('') + '</div>'; }
  function destCard(dq) { var L = lines().filter(function (l) { return l.left > 0; }), rows = []; L.forEach(function (l) { l.alloc.forEach(function (x) { if (!dq || x.dest.toLowerCase().indexOf(dq) >= 0) { var q = Math.min(x.qty, l.left); if (q > 0) rows.push({ l: l, x: x, q: q }); } }); }); if (!rows.length) return null; var by = {}; rows.forEach(function (r) { (by[r.x.dest] = by[r.x.dest] || []).push(r); }); return Object.keys(by).map(function (d) { var tt = by[d].reduce(function (s, r) { return s + r.q; }, 0); return rcHead(flag(d) + ' ' + esc(d), n(tt) + ' cartons') + '<div class="rc-list">' + by[d].map(function (r) { return rcRow('warn', esc(shortName(r.l.k)) + ' · lot ' + esc(r.l.lot), n(r.q) + ' ctn · ' + peS(r.l) + (r.x.dn ? ' · DN ' + esc(r.x.dn) : '') + (r.x.loadDate ? ' · loading ' + nice(r.x.loadDate) : ''), '', ''); }).join('') + '</div>'; }).join(''); }
  function expiryCard() { var L = lines().filter(function (l) { return l.left > 0 && l.exp; }).sort(function (a, b) { return a.exp < b.exp ? -1 : 1; }).slice(0, 10); return rcHead('⌛ Expires first', 'oldest stock to send first') + '<div class="rc-list">' + L.map(function (l) { return rcRow(l.exp < addYears(TODAY, 1) ? 'bad' : 'ok', esc(shortName(l.k)) + ' · lot ' + esc(l.lot), n(l.left) + ' ctn · ' + peS(l), 'E ' + nice(l.exp), ''); }).join('') + '</div>'; }
  function lotFind(q) { var m = q.match(/\b(26\d{3}(?:-\d)?)\b/); if (!m) return null; var sec = (q.match(/\b(?:sec(?:tion)?|line|s)\s*-?\s*([12])\b/i) || [])[1]; var key = m[1].indexOf('-') < 0 && sec ? m[1] + '-' + sec : m[1]; var L = lines().filter(function (l) { return String(l.lot).indexOf(key) === 0; }); if (!L.length) return rcHead('Lot ' + m[1], '') + '<div class="rc-note">Not in the warehouse (loaded, or not in the count).</div>'; return L.map(function (l) { return rcHead('Lot ' + esc(l.lot) + ' · ' + esc(itemName(l.k)), peS(l) + ' · Section ' + String(l.section || '').replace(/^S/, '')) + '<div class="rc-list">' + rcRow('ok', n(l.left) + ' cartons · ' + n1(l.left / cpp(l.k)) + ' pallets', l.loaded ? n(l.loaded) + ' already loaded' : '') + l.alloc.map(function (x) { return rcRow('warn', esc(x.dest) + ' ' + n(Math.min(x.qty, l.left)), (x.dn ? 'DN ' + esc(x.dn) : 'no DN yet') + (x.loadDate ? ' · loading ' + nice(x.loadDate) : '')); }).join('') + '</div>'; }).join(''); }
  window.ATIC_ASK = {
    help: 'Ask me about the finished goods, for example:\n• What do we have?\n• How much GM 750?\n• Rose water 300 lots\n• What goes to KSA?\n• Trucks / DN 759\n• Lot 26330-1\n• What expires first?\n• Free stock',
    menu: function () { return [['🏬 What we have', 'x:stock'], ['📦 One product…', 'x:prods'], ['🚚 Trucks being filled', 'x:trucks'], ['🏳 By destination', 'x:dests'], ['⌛ Expires first', 'x:exp'], ['🟢 Free stock', 'x:free']]; },
    run: function (v) {
      if (v === 'stock') return { h: stockCard() }; if (v === 'trucks') return { h: trucksCard() }; if (v === 'exp') return { h: expiryCard() }; if (v === 'dests') return { h: destCard('') || 'No lot has a destination.' };
      if (v === 'free') { var G = groupsOf(lines().filter(function (l) { return l.left - l.dq > 0; })); return { h: rcHead('🟢 Free stock', 'no destination yet') + '<div class="rc-list">' + G.map(function (g) { var f = g.lots.reduce(function (t, l) { return t + Math.max(0, l.left - l.dq); }, 0); return rcRow('ok', esc(itemName(g.k)), n1(f / cpp(g.k)) + ' pallets', n(f) + ' ctn', 'ok'); }).join('') + '</div>' }; }
      if (v === 'prods') return { t: 'Which product?', o: groupsOf(lines().filter(function (l) { return l.left > 0; })).map(function (g) { return [itemName(g.k), 'x:p:' + g.k]; }) };
      if (v.indexOf('p:') === 0) { var g = groupsOf(lines().filter(function (l) { return l.left > 0; })).filter(function (x) { return x.k === v.slice(2); })[0]; return { h: g ? prodCard(g) : 'Not found' }; }
      return { t: 'Nothing for that.' };
    },
    ask: function (q0) {
      var q = q0.toLowerCase();
      var lf = lotFind(q); if (lf) return { h: lf };
      if (/truck|load|dn\b|container|شاحنة|تحميل/.test(q)) return { h: trucksCard() };
      if (/expir|oldest|first out|fifo|انتهاء/.test(q)) return { h: expiryCard() };
      var ds = knownDests().filter(function (d) { return q.indexOf(d.toLowerCase()) >= 0; }); if (/saudi|السعودية/.test(q)) ds.push('KSA'); if (ds.length) { var dc = destCard(ds[0].toLowerCase()); return { h: dc || rcHead(esc(ds[0]), '') + '<div class="rc-note">Nothing is set for ' + esc(ds[0]) + ' yet.</div>' }; }
      if (/free|no destination|available|متاح/.test(q)) return ATIC_ASK.run('free');
      var G = whichProducts(q); if (G && G.length) return { h: G.map(prodCard).join('') };
      if (/have|stock|warehouse|total|عندنا|مخزن/.test(q)) return { h: stockCard() };
      if (/destination|where/.test(q)) return { h: destCard('') || 'No lot has a destination yet.' };
      return null;
    }
  };
  var TABS = [['stock', 'Stock by product'], ['loads', 'Loads & containers'], ['loaded', 'Loaded trucks']];
  function render() {
    var m = $('#main'), y = window.scrollY;
    var h = '<div style="margin-bottom:14px"><h1 style="font-size:26px;margin:0">Finished goods & destinations</h1><p class="muted" style="margin:4px 0 0">What we have in the warehouse: the ' + nice(F.asOf) + ' count, plus every run packed after it (with its lot), minus what was loaded.</p></div>';
    h += '<div class="row" style="gap:6px;margin-bottom:14px">' + TABS.map(function (t) { return '<a class="btn' + (S.tab === t[0] ? ' primary' : '') + '" href="#' + t[0] + '" style="text-decoration:none">' + t[1] + '</a>'; }).join('') + '</div>';
    h += S.tab === 'loads' ? vLoads('open') : S.tab === 'loaded' ? vLoads('loaded') : vStock();
    m.innerHTML = h; bind(); window.scrollTo(0, y);
  }
  /* Samples per truck: F.tsamples[dn|dest] = { <lot line id>: cartons }. Nothing is added by itself: you choose the lot and how many (by 0.5).
     On a loaded truck the samples are the sample lines of the truck itself. They leave the stock with the truck. */
  function pickK(p, L) { var l = L.filter(function (x) { return x.id === p.line; })[0]; return l ? l.k : p.k || null; }
  function sampleSpec(ld, picks) {
    if (ld && ld.status === 'loaded') { var o = {}; (picks || ld.picks || []).forEach(function (p) { if (p.sample) o[p.line] = (o[p.line] || 0) + p.qty; }); return o; }
    var own = (F.tsamples || {})[tkey(ld && ld.dest, ld && ld.dn)] || {}, out = {};
    /* 16 Dec 2026: production lot ids contain "|" (p2026-12-13_S2|GM|750ml); only old item keys like "GM|750ml" are skipped */
    Object.keys(own).forEach(function (id) { if (!isOldKey(id) && id.indexOf('__') !== 0 && Number(own[id]) > 0) out[id] = Number(own[id]); });
    /* every truck takes 1 sample carton from its newest lot, on top of its cartons, unless samples were set or cleared by hand */
    /* 22 Dec 2026: trucks inside Oman (Gulf Technical and other local clients) never take a sample */
    if (isOman(ld && ld.dest)) return out;
    if (!Object.keys(out).length && !own.__none) { var last = newestLine(picks || (ld && ld.picks) || []); if (last) out[last] = 1; }
    return out;
  }
  function isOman(d) { return /^(gulf|oman|muscat|local)/i.test(String(d || '').trim()) || /gulf tech/i.test(String(d || '')); }
  function isOldKey(id) { return id.indexOf('|') >= 0 && !/^p\d{4}-\d\d-\d\d_/.test(id); }
  function newestLine(picks) {
    var best = null, bd = '';
    (picks || []).forEach(function (p) { if (p.sample || !(p.qty > 0)) return; var m = /^p(\d{4}-\d\d-\d\d)/.exec(p.line), d = m ? m[1] : '';
      if (!d) { var l = (linesMemoF() || []).filter(function (x) { return x.id === p.line; })[0]; d = (l && (l.prod || '')) || ''; }
      if (!best || d >= bd) { best = p.line; bd = d; } });
    return best;
  }
  function linesMemoF() { return (F && F.lines) || []; } /* raw lines only: calling lines() here could loop through the trucks */
  function sampleTotal(spec) { return Object.keys(spec || {}).reduce(function (t, k) { return t + (Number(spec[k]) || 0); }, 0); }
  function withSamples(picks, ld) {
    var out = picks.filter(function (p) { return !p.sample; }).map(function (p) { return Object.assign({}, p); }), spec = sampleSpec(Object.assign({}, ld, { status: 'planned' }), picks);
    Object.keys(spec).forEach(function (id) { out.push({ line: id, qty: spec[id], sample: true }); });
    return out;
  }
  function lotLabel(l) { return shortName(l.k) + ' · lot ' + (l.lot || '?') + (l.prod ? ' · P ' + nice(l.prod) : ''); }
  function samplesBox(ld) {
    var L = lines(), spec = sampleSpec(ld, ld.picks), ed = A.canWrite && ld.dn, key = esc(tkey(ld.dest, ld.dn)), ids = Object.keys(spec);
    var lab = function (id) { var l = L.filter(function (x) { return x.id === id; })[0]; if (l) return lotLabel(l); var p = (ld.picks || []).filter(function (q) { return q.line === id; })[0] || {}; return (p.k ? shortName(p.k) : '?') + ' · lot ' + (p.lot || '?'); };
    var col = function (id) { var l = L.filter(function (x) { return x.id === id; })[0], p = (ld.picks || []).filter(function (q) { return q.line === id; })[0] || {}, k = (l && l.k) || p.k || '?'; return COL[k.split('|')[0]] || '#888'; };
    return '<div class="smpbox"><span class="smpt">Samples</span>' + (ids.length ? '' : '<span class="small muted">none</span>') +
      ids.map(function (id) { return '<span class="smp"><span class="dot" style="background:' + col(id) + '"></span>' + esc(lab(id)) + (ed ? ' <button class="mini" data-smp="' + key + '" data-k="' + esc(id) + '" data-d="-0.5">−</button>' : '') + ' <b>' + n1(spec[id]) + '</b>' + (ed ? ' <button class="mini" data-smp="' + key + '" data-k="' + esc(id) + '" data-d="0.5">+</button>' : '') + '</span>'; }).join('') +
      (ed ? '<select class="smpadd" data-smpadd="' + key + '"><option value="">+ Add a sample from a lot…</option>' + L.filter(function (l) { return l.left >= 0.5 && ids.indexOf(l.id) < 0; }).sort(function (a, b) { return a.k < b.k ? -1 : a.k > b.k ? 1 : byAge(a, b); }).map(function (l) { return '<option value="' + esc(l.id) + '">' + esc(lotLabel(l)) + ' (' + n(l.left) + ' ctn)</option>'; }).join('') + '</select>' : '') +
      (ids.length ? '<span class="small muted">Total ' + n1(sampleTotal(spec)) + ' carton' + (sampleTotal(spec) === 1 ? '' : 's') + '</span>' : '') + '</div>';
  }
  function setSample(key, id, q) {
    q = Math.max(0, Math.round(q * 2) / 2);
    var done = false;
    (F.loads || []).forEach(function (x) { if (x.status !== 'loaded' || tkey(x.dest, x.dn) !== key) return; done = true;
      var sp = x.picks.filter(function (p) { return p.sample && p.line === id; });
      if (sp.length) { sp[0].qty = q; sp.slice(1).forEach(function (p) { p.qty = 0; }); } else if (q > 0) x.picks.push({ line: id, qty: q, sample: true });
      x.picks = x.picks.filter(function (p) { return !(p.sample && !(p.qty > 0)); }); });
    if (!done) { F.tsamples = F.tsamples || {}; var cur = F.tsamples[key] || {}; Object.keys(cur).forEach(function (k) { if (isOldKey(k)) delete cur[k]; });
      /* a sample from a lot already on this truck is one of the truck's own cartons: that lot's cartons on the truck go down by the same amount (1,540 + 1 sample = 1,541) */
      var old = Number(cur[id]) || 0, delta = q - old;
      if (delta) { (F.alloc = F.alloc || {}); var al = F.alloc[id] || (function () { var l = lines().filter(function (x) { return x.id === id; })[0]; return l && l.alloc.length ? (F.alloc[id] = l.alloc.map(function (x) { return Object.assign({}, x); })) : null; })();
        var a = al && al.filter(function (x) { return x.dn && tkey(x.dest, x.dn) === key; })[0]; if (a) a.qty = Math.max(0, Math.round((a.qty - delta) * 2) / 2); }
      if (q > 0) { cur[id] = q; delete cur.__none; } else { delete cur[id]; if (!Object.keys(cur).some(function (k) { return k.indexOf('__') !== 0; })) cur.__none = 1; } F.tsamples[key] = cur; }
    save();
  }
  /* ---------- Delivery note: one printable page per truck ---------- */
  function fullD(d) { if (!d) return ''; var p = d.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function deliveryNote(id) {
    var L = lines(), ld = allLoads(L).filter(function (x) { return x.id === id; })[0]; if (!ld) return;
    var loaded = ld.status === 'loaded', picks = loaded ? ld.picks : withSamples((ld.picks || []).filter(function (p) { return !p.sample; }), ld);
    var I = loadInfo(Object.assign({}, ld, { picks: picks }), L), base = location.href.replace(/[^\/]*$/, '');
    var byP = {}; I.rows.forEach(function (r) { var k = r.l.k; (byP[k] = byP[k] || { c: 0, s: 0, p: 0 }); if (r.p.sample) byP[k].s += r.p.qty; else { byP[k].c += r.p.qty; byP[k].p += r.pal; } });
    var real = I.rows.filter(function (r) { return !r.p.sample; }), smp = I.rows.filter(function (r) { return r.p.sample; });
    var ctn = real.reduce(function (t, r) { return t + r.p.qty; }, 0), sc = smp.reduce(function (t, r) { return t + r.p.qty; }, 0);
    var row = function (r, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc(itemName(r.l.k)) + '</td><td><b>' + esc(r.l.lot) + '</b></td><td>' + fullD(r.l.prod) + '</td><td>' + fullD(r.l.exp) + '</td><td class="n">' + (r.p.sample ? n1(r.p.qty) : n(r.p.qty)) + '</td><td class="n">' + (r.p.sample ? '–' : n1(r.pal)) + '</td><td>' + (r.p.sample ? 'Sample' : '') + '</td></tr>'; };
    var html = '<!doctype html><html><head><meta charset="utf-8"><title>Delivery note ' + esc(ld.dn || '') + ' ' + esc(ld.dest || '') + '</title><style>' +
      '@page{size:A4;margin:14mm}body{font:12px/1.45 Arial,Helvetica,sans-serif;color:#111;margin:0}h1{font-size:22px;margin:0;letter-spacing:.04em}.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #1f3a5f;padding-bottom:10px;margin-bottom:12px}.top img{height:58px}.co{text-align:right;font-size:11px;color:#444}' +
      '.meta{display:grid;grid-template-columns:repeat(4,1fr);gap:0;border:1px solid #999;margin-bottom:12px}.meta div{padding:6px 8px;border-right:1px solid #ccc}.meta div:last-child{border-right:0}.meta small{display:block;color:#555;font-size:10px;text-transform:uppercase;letter-spacing:.05em}.meta b{font-size:14px}' +
      'table{width:100%;border-collapse:collapse;margin-bottom:12px}th,td{border:1px solid #999;padding:5px 6px;text-align:left}th{background:#eef2f7;font-size:11px}td.n,th.n{text-align:right}tr.tot td{font-weight:bold;background:#f6f6f6}h2{font-size:13px;margin:14px 0 6px;color:#1f3a5f}' +
      '.blank{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:10px 0}.blank div{border-bottom:1px solid #333;padding-top:18px;font-size:10px;color:#555}.sig{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:26px}.sig div{border-top:1px solid #333;padding-top:4px;font-size:11px;text-align:center}.st{display:inline-block;padding:2px 8px;border-radius:10px;font-size:11px;font-weight:bold;background:' + (loaded ? '#dcfce7;color:#166534' : '#fef3c7;color:#92400e') + '}@media print{.noprint{display:none}}' +
      '</style></head><body><div class="noprint" style="padding:8px;background:#eef2f7;margin-bottom:10px;font:13px Arial">Use <b>Print → Save as PDF</b> to keep it. <button onclick="print()">Print</button></div>' +
      '<div class="top"><div><img src="' + base + 'img/atic-logo.jpg" alt="ATIC"></div><div class="co"><h1>DELIVERY NOTE</h1>Ataya Trading &amp; Industrial Co. (ATIC), Oman<br><span class="st">' + (loaded ? 'Loaded ' + fullD(ld.loadedOn) : 'Planned, not loaded yet') + '</span></div></div>' +
      '<div class="meta"><div><small>DN number</small><b>' + esc(ld.dn || '—') + '</b></div><div><small>Destination</small><b>' + esc(ld.dest || '—') + '</b></div><div><small>Loading date</small><b>' + fullD(loaded ? ld.loadedOn : ld.date) + '</b></div><div><small>Pallets</small><b>' + n1(I.pal) + ' / ' + I.cap + '</b></div></div>' +
      '<h2>Lots on this truck</h2><table><thead><tr><th>#</th><th>Product</th><th>Lot</th><th>P (production)</th><th>E (expiry)</th><th class="n">Cartons</th><th class="n">Pallets</th><th>Note</th></tr></thead><tbody>' + real.map(row).join('') + smp.map(function (r, i) { return row(r, real.length + i); }).join('') +
      '<tr class="tot"><td colspan="5">Total</td><td class="n">' + n1(ctn + sc) + (sc ? '<br><span style="font-weight:normal;font-size:10px">' + n(ctn) + ' + ' + n1(sc) + ' sample</span>' : '') + '</td><td class="n">' + n1(I.pal) + '</td><td></td></tr></tbody></table>' +
      '<h2>Summary by product</h2><table><thead><tr><th>Product</th><th class="n">Cartons per pallet</th><th class="n">Cartons</th><th class="n">Sample cartons</th><th class="n">Pallets</th></tr></thead><tbody>' + Object.keys(byP).map(function (k) { var b = byP[k]; return '<tr><td>' + esc(itemName(k)) + '</td><td class="n">' + cpp(k) + '</td><td class="n">' + n(b.c) + '</td><td class="n">' + (b.s || '–') + '</td><td class="n">' + n1(b.p) + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<div class="blank"><div>Truck / container number</div><div>Seal number</div><div>Driver name &amp; phone</div></div>' +
      '<div class="sig"><div>Prepared by (warehouse)</div><div>Driver signature</div><div>Received by</div></div>' +
      '<p style="font-size:10px;color:#666;margin-top:18px">Printed ' + fullD(TODAY) + ' from the ATIC site. ' + (loaded ? '' : 'Sample cartons shown are the ones that will be added when the truck is marked loaded.') + '</p>' +
      '<script>window.onload=function(){setTimeout(function(){print()},400)}<\/script></body></html>';
    var w = window.open('', '_blank'); if (!w) { A.toast('Allow pop-ups to open the delivery note'); return; }
    w.document.open(); w.document.write(html); w.document.close();
  }
  function ldOf(id) { return (F.loads || []).filter(function (x) { return x.id === id; })[0]; }
  function bind() {
    $$('[data-lq]').forEach(function (b) { b.onclick = function () { var F2 = S.lf = S.lf || {}, q = b.dataset.lq; F2.quick = q; F2.to = q === 'all' ? '' : TODAY; F2.from = q === 'all' ? '' : q === 'month' ? TODAY.slice(0, 8) + '01' : addDaysF(TODAY, -(+q - 1)); render(); }; });
    var lfs = function () { var F2 = S.lf = S.lf || {}; F2.quick = 'custom'; F2.from = $('#lfFrom').value; F2.to = $('#lfTo').value; F2.dest = $('#lfDest').value; F2.prod = $('#lfProd').value; render(); };
    ['#lfFrom', '#lfTo', '#lfDest', '#lfProd'].forEach(function (id) { var e = $(id); if (e) e.onchange = lfs; });
    var lq = $('#lfQ'); if (lq) lq.onchange = function () { (S.lf = S.lf || {}).q = lq.value.trim(); render(); };
    var go1 = $('#gOpen'); if (go1) go1.onclick = function () { S.addG = true; render(); };
    var gx = $('#gX'); if (gx) gx.onclick = function () { S.addG = false; render(); };
    var fc = $('#fChk'); if (fc) fc.onchange = function () { var f = this.files[0]; this.value = ''; if (f) ATICExcel.readFile(f).then(importStock).catch(function (e) { A.toast(e.message || String(e)); }); };
    var gs = $('#gSave'); if (gs) gs.onclick = function () {
      var v = function (id) { return ($(id).value || '').trim(); }, q = Math.round(Number(v('#gQ'))); if (!(q > 0) || !v('#gL')) { A.toast('Type the lot and the cartons'); return; }
      var id = 'm' + Date.now().toString(36), pr = v('#gP');
      F.lines = (F.lines || []).concat([{ id: id, name: NAMES[pr] || pr, product: pr, brand: v('#gB'), size: v('#gZ'), section: v('#gS'), qty: q, prod: v('#gPd') || null, exp: v('#gEd') || null, lot: v('#gL'), dest: '', dn: '', loadDate: null, remark: 'Added by hand', src: 'manual', addedBy: who(), at: new Date().toISOString() }]);
      if (v('#gD')) (F.alloc = F.alloc || {})[id] = [{ dest: v('#gD'), qty: q, dn: v('#gN'), loadDate: null, by: who() }];
      S.addG = false; save();
    };
    $$('[data-gdel]').forEach(function (b) { b.onclick = function () { var id = b.dataset.gdel, l = (F.lines || []).filter(function (x) { return x.id === id; })[0]; if (!l || !confirm('Remove lot ' + l.lot + ' (' + l.qty + ' cartons, added by hand)?')) return; F.lines = F.lines.filter(function (x) { return x.id !== id; }); if (F.alloc) delete F.alloc[id]; save(); }; });
    /* gentle 3D tilt of each product stage under the mouse */
    $$('.fgc').forEach(function (c) { var st = $('.stage', c); c.onmousemove = function (e) { var r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; st.style.transform = 'rotateX(' + (10 - y * 10) + 'deg) rotateY(' + (-18 + x * 30) + 'deg)'; }; c.onmouseleave = function () { st.style.transform = ''; }; });
    function lineOf(id) { return lines().filter(function (x) { return x.id === id; })[0]; }
    function allocOf(id) { F.alloc = F.alloc || {}; if (!F.alloc[id]) F.alloc[id] = lineOf(id).alloc.map(function (x) { return Object.assign({}, x); }); return F.alloc[id]; }
    $$('[data-aed]').forEach(function (b) { b.onclick = function () { S.edit = b.dataset.aed; render(); var i = $('#aDest'); if (i) i.focus(); }; });
    $$('[data-shr]').forEach(function (b) { b.onclick = function () { S.edit = b.dataset.shr + '#share'; render(); }; });
    $$('[data-cancel]').forEach(function (b) { b.onclick = function () { S.edit = null; render(); }; });
    if ($('#aSave')) $('#aSave').onclick = function () {
      var id = this.dataset.id, i = this.dataset.i, l = lineOf(id), al = allocOf(id), q = Number($('#aQty').value), dest = $('#aDest').value.trim();
      if (!dest) { A.toast('Type the destination'); return; }
      var cur = i != null && i !== '' ? al[+i] : null, others = l.alloc.reduce(function (t, x) { return t + (x.qty || 0); }, 0) - (cur ? cur.qty || 0 : 0);
      if (!(q > 0) || q > l.left - others) { A.toast('Cartons must be between 1 and ' + n(l.left - others)); return; }
      var x = { dest: dest, qty: q, dn: $('#aDn').value.trim(), loadDate: $('#aDate').value || null, note: $('#aNote').value.trim(), by: who(), at: new Date().toISOString() };
      if (i === 'new') al.push(x); else al[+i] = x;
      var sv = $('#aSmp') ? $('#aSmp').value.trim() : '';
      if (x.dn && sv !== '') { var tk = tkey(x.dest, x.dn), cur = (F.tsamples = F.tsamples || {})[tk] || {}, sq = Math.round(Number(sv) * 2) / 2; if (sq > 0) cur[l.id] = sq; else delete cur[l.id]; F.tsamples[tk] = cur; }
      if (F.assign && F.assign[id]) F.assign[id].dest = ''; S.edit = null;
      save().then(function () { if (!x.dn) return; var t = openTrucks(lines()).filter(function (z) { return tkey(z.dest, z.dn) === tkey(x.dest, x.dn); })[0]; if (t) { var I = loadInfo(t, lines()); A.toast('Truck ' + t.dest + ' DN ' + t.dn + ': ' + n1(I.pal) + ' of ' + I.cap + ' pallets' + (I.pal >= I.cap - .05 ? ' · full, ready for loading' : '')); } });
    };
    if ($('#aDel')) $('#aDel').onclick = function () { var id = this.dataset.id, al = allocOf(id); al.splice(+this.dataset.i, 1); if (F.assign && F.assign[id]) F.assign[id].dest = ''; F.lines.forEach(function (x) { if (x.id === id) x.dest = ''; }); S.edit = null; save(); };
    if ($('#sSave')) $('#sSave').onclick = function () { var id = this.dataset.id; F.share = F.share || {}; var lot = $('#sLot').value.trim(); if (!lot) { A.toast('Type the other lot'); return; } F.share[id] = { lot: lot, mine: Number($('#sMine').value) || 0, other: Number($('#sOther').value) || 0, note: $('#sNote').value.trim(), by: who() }; S.edit = null; save(); };
    if ($('#sDel')) $('#sDel').onclick = function () { delete F.share[this.dataset.id]; S.edit = null; save(); };
    if ($('#nSave')) $('#nSave').onclick = function () { var ld = { id: 'L' + Date.now().toString(36), dest: $('#nDest').value.trim(), dn: $('#nDn').value.trim(), date: $('#nDate').value || null, pallets: Number($('#nPal').value) || 22, picks: [], status: 'planned', by: who(), at: new Date().toISOString() }; F.loads = (F.loads || []).concat([ld]); S.load = ld.id; save(); };
    $$('[data-lopen]').forEach(function (b) { b.onclick = function () { S.load = b.dataset.lopen; render(); }; });
    $$('[data-lclose]').forEach(function (b) { b.onclick = function () { S.load = null; render(); }; });
    $$('[data-all]').forEach(function (b) { b.onclick = function () { var i = $('[data-q="' + b.dataset.all + '"]'); i.value = i.max; }; });
    /* 21 Dec 2026: lots put on a truck from "Loads & containers" also get the truck as their destination (DN 792 showed full while its lots looked free) */
    function syncAlloc(ld) { if (!ld || !ld.dn || !ld.dest || ld.status === 'loaded') return; F.alloc = F.alloc || {}; var want = {};
      (ld.picks || []).forEach(function (p) { if (!p.sample && p.qty > 0) want[p.line] = (want[p.line] || 0) + Number(p.qty); });
      Object.keys(F.alloc).forEach(function (lid) { F.alloc[lid] = (F.alloc[lid] || []).filter(function (x) { return !(x.dn && tkey(x.dest, x.dn) === tkey(ld.dest, ld.dn) && !want[lid]); }); if (!F.alloc[lid].length) delete F.alloc[lid]; });
      Object.keys(want).forEach(function (lid) { var a = (F.alloc[lid] = F.alloc[lid] || []), mine = a.filter(function (x) { return x.dn && tkey(x.dest, x.dn) === tkey(ld.dest, ld.dn); });
        if (mine.length) { mine[0].qty = want[lid]; mine.slice(1).forEach(function (x) { a.splice(a.indexOf(x), 1); }); } else a.push({ at: new Date().toISOString(), by: who(), dn: ld.dn, qty: want[lid], dest: ld.dest, note: 'truck DN ' + ld.dn, loadDate: null }); }); }
    if ($('#pAdd')) $('#pAdd').onclick = function () {
      var ld = ldOf(this.dataset.ld), L = lines(), add = [], bad = '';
      $$('[data-q]').forEach(function (i) { var q = Number(i.value); if (!(q > 0)) return; var l = L.filter(function (x) { return x.id === i.dataset.q; })[0]; if (!l) return; if (q > l.left - l.planned) { bad = 'Lot ' + l.lot + ' has only ' + n(l.left - l.planned) + ' cartons free'; return; } add.push({ line: l.id, qty: q }); });
      if (bad) { A.toast(bad); return; } if (!add.length) { A.toast('Type the cartons next to a lot'); return; } ld.picks = ld.picks.concat(add); syncAlloc(ld); save();
    };
    $$('[data-fill]').forEach(function (b) { b.onclick = function () {
      var ld = ldOf(S.load), L = lines(), k = b.dataset.fill, I = loadInfo(ld, L), need = Math.floor((I.cap - I.pal) * cpp(k) + 1e-6);
      if (need <= 0) { A.toast('The load is already full'); return; }
      L.filter(function (l) { return l.k === k && l.left - l.planned > 0 && (!l.alloc.length || !ld.dest || l.alloc.some(function (x) { return x.dest.toLowerCase() === ld.dest.toLowerCase(); })); }).sort(byAge).forEach(function (l) { if (need <= 0) return; var q = Math.min(need, l.left - l.planned); ld.picks.push({ line: l.id, qty: q }); need -= q; });
      syncAlloc(ld); save();
    }; });
    $$('[data-pdel]').forEach(function (b) { b.onclick = function () { var p = b.dataset.pdel.split('|'), ld = ldOf(p[0]); ld.picks.splice(+p[1], 1); syncAlloc(ld); save(); }; });
    $$('[data-aload]').forEach(function (b) { b.onclick = function () { var al = allLoads(lines()).filter(function (x) { return x.id === b.dataset.aload; })[0]; if (!al) return; var d = prompt('Loaded on which day? (YYYY-MM-DD)\nThe samples you set on the truck leave the stock with it.', al.date || TODAY); if (!d) return; F.loads = (F.loads || []).concat([{ id: 'L' + Date.now().toString(36), dest: al.dest, dn: al.dn, date: al.date, pallets: al.pallets, picks: withSamples(al.picks, al), status: 'loaded', loadedOn: d, loadedBy: who(), at: new Date().toISOString(), fromDn: true }]); save(); }; });
    function truckOf(id) { return allLoads(lines()).filter(function (x) { return x.id === id; })[0]; }
    function allocsOn(t) { var out = []; Object.keys(F.alloc || {}).forEach(function (lid) { (F.alloc[lid] || []).forEach(function (x, i) { if (x.dn && tkey(x.dest, x.dn) === tkey(t.dest, t.dn)) out.push({ lid: lid, i: i, x: x }); }); }); return out; }
    function ensureAlloc() { lines().forEach(function (l) { if (l.alloc.length && !(F.alloc || {})[l.id]) { F.alloc = F.alloc || {}; F.alloc[l.id] = l.alloc.map(function (x) { return Object.assign({}, x); }); } }); }
    $$('[data-dnote]').forEach(function (b) { b.onclick = function () { deliveryNote(b.dataset.dnote); }; });
    $$('[data-restore]').forEach(function (b) { b.onclick = function () { var k = +b.dataset.restore, T = (F.trash || [])[k]; if (!T) return; ensureAlloc();
      (T.allocs || []).forEach(function (w) { var al = (F.alloc || {})[w.lid] || []; var x = al[w.i] && al[w.i].dest === w.dest && !al[w.i].dn ? al[w.i] : al.filter(function (y) { return y.dest === w.dest && !y.dn; })[0]; if (x) { x.dn = w.dn; x.loadDate = w.loadDate; } });
      if (T.truck) F.loads = (F.loads || []).concat([T.truck]); if (T.samples) { F.tsamples = F.tsamples || {}; F.tsamples[tkey(T.dest, T.dn)] = T.samples; }
      F.trash.splice(k, 1); save(); A.toast('Truck ' + (T.dest || '') + (T.dn ? ' DN ' + T.dn : '') + ' restored'); }; });
    $$('[data-smp]').forEach(function (b) { b.onclick = function () { var key = b.dataset.smp, k = b.dataset.k, ld = allLoads(lines()).filter(function (x) { return tkey(x.dest, x.dn) === key; })[0], cur = sampleSpec(ld, ld && ld.picks); setSample(key, k, (Number(cur[k]) || 0) + Number(b.dataset.d)); }; });
    $$('[data-smpadd]').forEach(function (el) { el.onchange = function () { if (el.value) setSample(el.dataset.smpadd, el.value, 1); }; });
    $$('[data-tedit]').forEach(function (b) { b.onclick = function () { S.tedit = b.dataset.tedit; render(); }; });
    if ($('#tX')) $('#tX').onclick = function () { S.tedit = null; render(); };
    if ($('#tSave')) $('#tSave').onclick = function () {
      ensureAlloc(); var t = truckOf(this.dataset.id), nd = $('#tDest').value.trim(), ndn = $('#tDn').value.trim(), dt = $('#tDate').value || null, pal = Number($('#tPal').value) || 22;
      allocsOn(t).forEach(function (a) { a.x.dest = nd || a.x.dest; a.x.dn = ndn; a.x.loadDate = dt; });
      var ld = ldOf(t.id); if (ld) { ld.dest = nd; ld.dn = ndn; ld.date = dt; ld.pallets = pal; }
      F.trucks = F.trucks || {}; F.trucks[tkey(nd || t.dest, ndn)] = { pallets: pal }; S.tedit = null; save();
    };
    $$('[data-tdel]').forEach(function (b) { b.onclick = function () {
      var t = truckOf(b.dataset.tdel); if (!t) return;
      if (!confirm('Delete the truck ' + (t.dest || '') + (t.dn ? ' DN ' + t.dn : '') + '?\nIts cartons stay in the stock' + (t.auto || t.dn ? ' and the lots keep their destination without this DN.' : '.'))) return;
      ensureAlloc(); var was = allocsOn(t).map(function (a) { return { lid: a.lid, i: a.i, dn: a.x.dn, loadDate: a.x.loadDate || null, dest: a.x.dest }; });
      F.trash = (F.trash || []).concat([{ at: new Date().toISOString(), by: who(), truck: (F.loads || []).filter(function (x) { return x.id === t.id; })[0] || null, dest: t.dest, dn: t.dn, date: t.date, allocs: was, samples: (F.tsamples || {})[tkey(t.dest, t.dn)] || null }]).slice(-15);
      allocsOn(t).forEach(function (a) { a.x.dn = ''; a.x.loadDate = null; });
      F.loads = (F.loads || []).filter(function (x) { return x.id !== t.id; }); save(); A.toast('Truck deleted. You can restore it under "Deleted trucks".');
    }; });
    $$('[data-unload]').forEach(function (b) { b.onclick = function () { var ld = ldOf(b.dataset.unload); if (!ld || !confirm('Undo the loading of ' + (ld.dest || '') + (ld.dn ? ' DN ' + ld.dn : '') + '? Its cartons go back into the stock.')) return; ld.status = 'planned'; delete ld.loadedOn; if (ld.fromDn) { F.loads = F.loads.filter(function (x) { return x !== ld; }); } save(); }; });
    $$('[data-ped]').forEach(function (b) { b.onclick = function () { S.pedit = b.dataset.ped; render(); var i = $('#pQ'); if (i) i.select(); }; });
    if ($('#pX')) $('#pX').onclick = function () { S.pedit = null; render(); };
    function pickAt(k) { var p = k.split('|'), id = p.slice(0, -1).join('|'), i = +p[p.length - 1], t = truckOf(id); return { t: t, r: t && t.picks[i] }; }
    function setPick(k, q) {
      var o = pickAt(k); if (!o.r) return;
      if (o.r.fromLot) { ensureAlloc(); var al = (F.alloc[o.r.line] || []).filter(function (x) { return x.dn && tkey(x.dest, x.dn) === tkey(o.t.dest, o.t.dn); })[0]; if (al) { if (q > 0) al.qty = q; else F.alloc[o.r.line] = F.alloc[o.r.line].filter(function (x) { return x !== al; }); } }
      else { var ld = ldOf(o.t.id), j = ld ? ld.picks.findIndex(function (p) { return p.line === o.r.line && p.qty === o.r.qty; }) : -1; if (j >= 0) { if (q > 0) ld.picks[j].qty = q; else ld.picks.splice(j, 1); } }
      S.pedit = null; save();
    }
    if ($('#pSave')) $('#pSave').onclick = function () { var q = Number($('#pQ').value); if (!(q > 0)) { A.toast('Type the cartons'); return; } setPick(this.dataset.k, q); };
    if ($('#pQ')) $('#pQ').onkeydown = function (e) { if (e.key === 'Enter') $('#pSave').click(); if (e.key === 'Escape') $('#pX').click(); };
    $$('[data-prm]').forEach(function (b) { b.onclick = function () { var o = pickAt(b.dataset.prm); if (!o.r || !confirm('Take lot ' + (lines().filter(function (l) { return l.id === o.r.line; })[0] || {}).lot + ' (' + n(o.r.qty) + ' cartons) off this truck? The cartons stay in the stock.')) return; setPick(b.dataset.prm, 0); }; });
    $$('[data-tcap]').forEach(function (b) { b.onclick = function () { var v = prompt('How many pallets fill this truck / container?', b.textContent.replace(/\D+/g, '')); if (!(Number(v) > 0)) return; F.trucks = F.trucks || {}; F.trucks[b.dataset.tcap] = { pallets: Number(v) }; save(); }; });
    if ($('#aTruck')) $('#aTruck').onchange = function () { var t = openTrucks(lines()).filter(function (x) { return tkey(x.dest, x.dn) === this.value; }, this)[0]; if (!t) return; $('#aDest').value = t.dest; $('#aDn').value = t.dn; if (t.date) $('#aDate').value = t.date; var I = loadInfo(t, lines()), l = lineOf(($('#aSave') || {}).dataset.id), sp = Math.floor((I.cap - I.pal) * cpp(l.k)); var q = $('#aQty'); if (sp > 0 && (!q.value || +q.value > sp)) q.value = Math.min(sp, Math.max(0, l.left - l.dq)); };
    $$('[data-fp]').forEach(function (b) { b.onclick = function () { S.fp = b.dataset.fp; render(); }; });
    if ($('#fd')) $('#fd').onchange = function () { S.fd = this.value; render(); };
    $$('[data-lload]').forEach(function (b) { b.onclick = function () { var ld = ldOf(b.dataset.lload), mg = allLoads(lines()).filter(function (x) { return x.id === ld.id; })[0], pk = (mg || ld).picks.filter(function (p) { return !p.sample; }); if (!pk.length) { A.toast('Add lots first'); return; } var d = prompt('Loaded on which day? (YYYY-MM-DD)\nThe samples you set on the truck leave the stock with it.', TODAY); if (!d) return; ld.picks = withSamples(pk, ld); ld.status = 'loaded'; ld.loadedOn = d; ld.loadedBy = who(); S.load = null; save(); }; });
    $$('[data-ldel]').forEach(function (b) { b.onclick = function () { if (!confirm('Delete this load? The lots stay in the stock.')) return; F.loads = F.loads.filter(function (x) { return x.id !== b.dataset.ldel; }); save(); }; });
  }

  function rep(title, columns, rows) { return { title: title, subtitle: 'Exported ' + new Date().toLocaleString('en-GB'), sections: [{ title: title, columns: columns, rows: rows }] }; }
  /* ---------- the finished material file (Excel or CSV): read, compare with what the site has, take destinations and loadings ---------- */
  var PMAP = [[/pakistan/i, 'GM', 'Pakistan'], [/grenadine/i, 'GM', 'Yamama'], [/orange blossom|blossom/i, 'BW', 'Yamama'], [/rose/i, 'RW', 'Yamama'], [/vinegar/i, 'WV', 'Yamama'], [/fruit cordial|cordial/i, 'FC', 'Haley'], [/lemon/i, 'LS', 'Yamama']];
  /* a date cell is read on the local calendar (not UTC, which moved 12 Jan to 11 Jan) */
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  /* a loading date typed as 1/12 on a computer that reads month first comes in as 12 Jan: when the date is far from the file's date
     and the day and month swapped land close to it, the swapped one is meant */
  function fixLd(iso, ref) {
    if (!iso || !ref) return iso; var far = Math.abs(new Date(iso) - new Date(ref)) / 864e5 > 45; if (!far) return iso;
    var y = iso.slice(0, 4), mo = +iso.slice(5, 7), da = +iso.slice(8, 10); if (da > 12) return iso;
    var sw = y + '-' + ('0' + da).slice(-2) + '-' + ('0' + mo).slice(-2), ry = ref.slice(0, 4);
    [sw, ry + sw.slice(4)].some(function (c) { if (Math.abs(new Date(c) - new Date(ref)) / 864e5 <= 45) { iso = c; return true; } return false; });
    return iso;
  }
  function fdt(v) { if (v instanceof Date) return ymd(v); if (typeof v === 'number' && v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10); var m = String(v || '').match(/(\d{1,2})[.\/\-](\d{1,2})[.\/\-](\d{4})/); return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : null; }
  function fsz(v) { var t = String(v || '').toLowerCase().replace(/\s/g, ''); return { '750ml': '750ml', '300ml': '300ml', '1l': '1L', '3.785l': '3.785L', '710ml': '710ml', '500ml': '500ml', '1000ml': '1L' }[t] || t; }
  function secOf(v) { var m = String(v || '').match(/(\d)/); return m ? m[1] : ''; }
  function lotKey(l) { var parts = String(l.lot || '').trim().split('-'); return itemKey(l) + '#' + parts[0] + '#' + (parts[1] || secOf(l.section)); }
  function parseFinished(book) {
    var hdr = function (r) { var t = r.map(function (c) { return String(c || '').trim().toLowerCase(); }); return t.indexOf('item') >= 0 && t.some(function (c) { return /^qty/.test(c); }) && t.some(function (c) { return /^lot/.test(c); }) ? t : null; };
    var sh = null, hi = -1, H = null;
    book.sheets.slice().sort(function (a, b) { return (/finished/i.test(b.name) ? 1 : 0) - (/finished/i.test(a.name) ? 1 : 0); }).some(function (x) { for (var i = 0; i < Math.min(x.rows.length, 15); i++) { var t = hdr(x.rows[i]); if (t) { sh = x; hi = i; H = t; return true; } } return false; });
    if (!sh) return null;
    var col = function (re) { for (var k = 0; k < H.length; k++) if (re.test(H[k])) return k; return -1; };
    var C = { item: col(/^item/), sec: col(/^sec/), size: col(/^size/), qty: col(/^qty/), p: col(/^prod/), e: col(/^exp/), lot: col(/^lot/), dest: col(/^destin/), dn: col(/^dn$/), ld: col(/^loading date/), ls: col(/^loading status/), rem: col(/^remark/) };
    var out = [];
    sh.rows.slice(hi + 1).forEach(function (r, i) {
      var nm = String(r[C.item] || '').trim(), q = Number(r[C.qty]); if (!nm || /^(sum|item|total)$/i.test(nm) || !(q > 0)) return;
      var pr = PMAP.filter(function (x) { return x[0].test(nm); })[0] || [null, '?', '']; var dest = C.dest >= 0 ? String(r[C.dest] || '').trim() : '';
      if (/not label/i.test(dest)) dest = '';
      out.push({ row: hi + 2 + i, name: nm, product: pr[1], brand: pr[2], size: fsz(r[C.size]), section: String(C.sec >= 0 ? r[C.sec] || '' : '').replace(/\s|…/g, '').replace(/SEC-?/i, 'S'), qty: Math.round(q), prod: fdt(r[C.p]), exp: fdt(r[C.e]), lot: String(r[C.lot] || '').trim(), dest: dest, dn: C.dn >= 0 ? String(r[C.dn] || '').trim() : '', loadDate: C.ld >= 0 ? fdt(r[C.ld]) : null, lstatus: C.ls >= 0 ? String(r[C.ls] || '').trim() : '', remark: C.rem >= 0 ? [r[C.rem], r[C.rem + 1]].filter(Boolean).join(' · ') : '' });
    });
    /* the "LOADING ITEMS" block of the daily sheet: what was loaded that day */
    var loads = [];
    book.sheets.forEach(function (x) { var at = -1; x.rows.forEach(function (r, i) { if (/loading items/i.test(String(r[0] || ''))) at = i; }); if (at < 0) return; var h2 = (x.rows[at + 1] || []).map(function (c) { return String(c || '').trim().toLowerCase(); }), c2 = function (re) { for (var k = 0; k < h2.length; k++) if (re.test(h2[k])) return k; return -1; };
      for (var i = at + 2; i < x.rows.length; i++) { var r = x.rows[i], first = String(r[0] || '').trim(); if (!first || /^(received|recieved)/i.test(first)) break; if (/no loading/i.test(first)) continue; var q = Number(r[c2(/^qty/)]); if (!(q > 0)) continue; loads.push({ item: first, size: fsz(r[c2(/^size/)]), qty: q, lot: String(r[c2(/^lot/)] || '').trim(), dest: String(r[c2(/^destin/)] || '').trim(), dn: String(r[c2(/^dn$/)] || '').trim(), date: fdt(r[c2(/^loading date/)]) }); } });
    var dm = (book.name + ' ' + book.sheets.map(function (x) { return x.name; }).join(' ')).match(/(\d{1,2})[._.](\d{1,2})[._.](\d{4})/);
    var fdate = dm ? dm[3] + '-' + ('0' + dm[2]).slice(-2) + '-' + ('0' + dm[1]).slice(-2) : TODAY;
    out.forEach(function (x) { if (x.loadDate) x.loadDate = fixLd(x.loadDate, fdate); });
    (loads || []).forEach(function (x) { ['date', 'loadDate'].forEach(function (k) { if (x[k]) x[k] = fixLd(x[k], fdate); }); });
    return { name: book.name, sheet: sh.name, rows: out, loads: loads, date: fdate };
  }
  function compareFile(R) {
    var L = lines().filter(function (l) { return l.left > 0; }), site = {}, file = {};
    L.forEach(function (l) { var k = lotKey(l), g = site[k] = site[k] || { k: k, item: l.k, lot: l.lot, prod: l.prod, exp: l.exp, qty: 0, lines: [], alloc: [] }; g.qty += l.left; g.lines.push(l); l.alloc.forEach(function (x) { g.alloc.push(x); }); });
    R.rows.forEach(function (r) { var k = lotKey(r), g = file[k] = file[k] || { k: k, item: itemKey(r), lot: r.lot, prod: r.prod, exp: r.exp, qty: 0, rows: [], dests: [] }; g.qty += r.qty; g.rows.push(r); if (r.dest) g.dests.push({ dest: r.dest, qty: r.qty, dn: r.dn, loadDate: r.loadDate }); });
    var keys = Object.keys(site).concat(Object.keys(file)).filter(function (k, i, a) { return a.indexOf(k) === i; });
    var sig = function (a) { return a.map(function (x) { return (x.dest || '').toLowerCase() + ':' + (x.dn || '') + ':' + (x.qty || 0); }).sort().join('|'); };
    return keys.map(function (k) { var s = site[k], f = file[k]; return { k: k, s: s, f: f, item: (s || f).item, lot: (s || f).lot, prod: (f || s).prod, exp: (f || s).exp, sq: s ? s.qty : 0, fq: f ? f.qty : 0, destDiff: !!(s && f && sig(s.alloc) !== sig(f.dests)) }; })
      .sort(function (a, b) { return a.item < b.item ? -1 : a.item > b.item ? 1 : byAge(a, b); });
  }
  function checkDialog(R) {
    if (!R || !R.rows.length) { A.toast('No finished goods lines found. The file needs a header row with Item, Qty and lot.'); return; }
    if (window.ATICExcel && ATICExcel.ensureCss) ATICExcel.ensureCss();
    var C = compareFile(R), Lall = lines(), open = allLoads(Lall).filter(function (t) { return t.status !== 'loaded' && t.dn; });
    var fileDns = {}; R.rows.forEach(function (r) { if (r.dn) fileDns[r.dn] = 1; }); R.loads.forEach(function (x) { if (x.dn) fileDns['L' + x.dn] = 1; });
    var gone = open.filter(function (t) { return R.loads.some(function (x) { return x.dn && String(x.dn) === String(t.dn); }) || (!fileDns[t.dn] && loadInfo(t, Lall).ctn > 0); });
    var same = C.filter(function (x) { return x.sq === x.fq && !x.destDiff; }).length, diff = C.filter(function (x) { return x.sq !== x.fq; }), dd = C.filter(function (x) { return x.sq === x.fq && x.destDiff; });
    var row = function (x) { var d = x.fq - x.sq, cls = x.sq === x.fq ? (x.destDiff ? 'soon' : 'ok') : 'order'; return '<tr><td>' + esc(shortName(x.item)) + '</td><td><b>' + esc(x.lot) + '</b></td><td class="small">P ' + (x.prod ? nice(x.prod) : '?') + ' · E ' + (x.exp ? nice(x.exp) : '?') + '</td><td class="n">' + (x.sq ? n(x.sq) : '–') + '</td><td class="n">' + (x.fq ? n(x.fq) : '–') + '</td><td><span class="chip ' + cls + '">' + (x.sq === x.fq ? (x.destDiff ? 'Same cartons, other destination' : 'Same') : !x.sq ? 'Only in the file' : !x.fq ? 'Not in the file' : (d > 0 ? '+' : '') + n(d) + ' in the file') + '</span></td><td class="small">' + (x.s ? x.s.alloc.map(function (a) { return esc(a.dest) + ' ' + n(a.qty); }).join('<br>') : '') + '</td><td class="small">' + (x.f ? x.f.dests.map(function (a) { return flag(a.dest) + ' ' + esc(a.dest) + ' ' + n(a.qty) + (a.loadDate ? ' · ' + nice(a.loadDate) : ''); }).join('<br>') : '') + '</td><td class="small">' + dnCell(x) + '</td><td>' + choice(x) + '</td></tr>'; };
    /* what to do with a lot whose cartons differ: keep the site, take the file's number, add the file's cartons on top, or (not in the file) set it to 0 */
    var dnCell = function (x) { var u = function (a) { return a.filter(function (v, i) { return a.indexOf(v) === i; }); }, fd = u(x.f ? x.f.dests.filter(function (a) { return a.dn; }).map(function (a) { return String(a.dn); }) : []), sd = u(x.s ? x.s.alloc.filter(function (a) { return a.dn; }).map(function (a) { return String(a.dn); }) : []);
      if (!fd.length && !sd.length) return '<span class="muted">–</span>';
      return fd.map(function (d) { return '<b style="background:#eef4ff;border:1px solid #c9d8f2;border-radius:6px;padding:1px 6px;white-space:nowrap">DN ' + esc(d) + '</b>'; }).join(' ') + (sd.length && fd.join(',') !== sd.join(',') ? '<div class="muted">' + (fd.length ? 'site: ' : 'site only: ') + sd.map(function (d) { return 'DN ' + esc(d); }).join(', ') + '</div>' : ''); };
    var choice = function (x) { if (!A.canWrite || x.sq === x.fq) return ''; var k = esc(x.k);
      if (x.sq && x.fq) return '<select class="cCh" data-k="' + k + '" style="font-size:12px;padding:3px"><option value="keep">Keep the site (' + n(x.sq) + ')</option><option value="file">Use the file (' + n(x.fq) + ')</option><option value="plus">Add the file\'s ' + n(x.fq) + ' on top (= ' + n(x.sq + x.fq) + ')</option></select>';
      if (x.fq) return '<select class="cCh" data-k="' + k + '" style="font-size:12px;padding:3px"><option value="skip">Do not add</option><option value="add">Add this lot (' + n(x.fq) + ')</option></select>';
      return '<select class="cCh" data-k="' + k + '" style="font-size:12px;padding:3px"><option value="keep">Keep it (' + n(x.sq) + ')</option><option value="zero">Not in the warehouse: set to 0</option></select>'; };
    var back = document.createElement('div'); back.className = 'xd-back'; document.body.appendChild(back);
    var h = '<div class="xd" role="dialog" aria-modal="true" style="max-width:1100px;width:96vw"><header><div><h2>Check the finished goods file</h2><p class="small muted" style="margin:4px 0 0">' + esc(R.name) + ' · sheet "' + esc(R.sheet) + '" · ' + R.rows.length + ' lines, ' + n(R.rows.reduce(function (t, r) { return t + r.qty; }, 0)) + ' cartons · dated ' + nice(R.date) + '</p></div><button class="btn ghost" data-x="close">✕</button></header><div class="body">';
    h += '<div class="row" style="gap:10px;flex-wrap:wrap"><span class="chip ok">' + same + ' lots the same</span><span class="chip order">' + diff.length + ' with other cartons</span><span class="chip soon">' + dd.length + ' with other destinations</span></div>';
    h += '<div class="tablewrap" style="max-height:46vh"><table class="rec"><thead><tr><th>Product</th><th>Lot</th><th>P / E</th><th class="n">On the site</th><th class="n">In the file</th><th>Result</th><th>Destination on the site</th><th>Destination in the file</th><th>DN (delivery note)</th><th>' + (A.canWrite ? 'What to do' : '') + '</th></tr></thead><tbody>' + diff.concat(dd).concat(C.filter(function (x) { return x.sq === x.fq && !x.destDiff; })).map(row).join('') + '</tbody></table></div>';
    if (R.loads.length) h += '<p class="small"><b>Loading items in the file:</b> ' + R.loads.map(function (x) { return esc(x.item + ' ' + x.size) + ' ' + n(x.qty) + ' · lot ' + esc(x.lot) + ' · ' + esc(x.dest) + (x.dn ? ' DN ' + esc(x.dn) : ''); }).join('; ') + '</p>'; else h += '<p class="small muted" style="margin:0">The file says no loading.</p>';
    if (A.canWrite) {
      h += '<div style="border-top:1px solid var(--line);padding-top:12px;display:flex;flex-direction:column;gap:8px"><b>What to take from the file</b>';
      h += '<label><input type="checkbox" id="cDest" checked> Destinations, DN and loading dates from the file (' + C.filter(function (x) { return x.s && x.f && x.destDiff; }).length + ' lots change). Lots with a DN fill that truck.</label>';
      var nch = C.filter(function (x) { return x.sq !== x.fq; }).length; if (nch) h += '<span class="small">' + nch + ' lot' + (nch > 1 ? 's have' : ' has') + ' other cartons: choose for each one in the <b>What to do</b> column above (keep, use the file, add on top, add the new lot, or set to 0).</span>';
      gone.forEach(function (t) { var I = loadInfo(t, Lall), fromFile = R.loads.some(function (x) { return String(x.dn) === String(t.dn); }); h += '<label><input type="checkbox" class="cLd" value="' + esc(t.id) + '"' + (fromFile ? ' checked' : '') + '> Mark truck <b>' + esc(t.dest) + ' DN ' + esc(t.dn) + '</b> (' + n(I.ctn) + ' ctn) as loaded on <input type="date" class="cLdD" data-id="' + esc(t.id) + '" value="' + (t.date || R.date) + '" style="padding:2px"> <span class="small muted">' + (fromFile ? 'it is in the file\'s loading items' : 'its DN is not in the file any more') + '</span></label>'; });
      h += '<label class="small muted"><input type="checkbox" id="cRep"> Instead: make this file the new starting count (replaces the stock; packing after ' + nice(R.date) + ' is added from the Line actuals)</label></div>';
    }
    h += '</div><footer><button class="btn" data-x="close">Close</button>' + (A.canWrite ? '<button class="btn primary" data-x="apply">Apply</button>' : '') + '</footer></div>';
    back.innerHTML = h;
    back.querySelectorAll('[data-x="close"]').forEach(function (b) { b.onclick = function () { back.remove(); }; });
    var ap = back.querySelector('[data-x="apply"]'); if (!ap) return;
    ap.onclick = function () {
      var q = function (id) { var e = back.querySelector(id); return e && e.checked; };
      if (q('#cRep')) { back.remove(); replaceStock(R); return; }
      var done = [];
      if (q('#cDest')) { var nD = 0; C.forEach(function (x) { if (!x.s || !x.f || !x.destDiff) return; var rest = x.f.dests.map(function (d) { return Object.assign({}, d, { by: who(), from: R.name }); }); x.s.lines.forEach(function (l, j) { var cap = l.left, mine = []; rest.forEach(function (d) { if (cap <= 0 || d.qty <= 0) return; var take = Math.min(cap, d.qty); mine.push(Object.assign({}, d, { qty: take })); d.qty -= take; cap -= take; }); F.alloc = F.alloc || {}; F.alloc[l.id] = mine; if (F.assign && F.assign[l.id]) delete F.assign[l.id].dest; }); nD++; }); done.push(nD + ' lots got the file\'s destinations'); }
      var ch = {}; back.querySelectorAll('.cCh').forEach(function (e) { ch[e.dataset.k] = e.value; });
      var nC = 0; C.forEach(function (x) { var v = ch[x.k]; if (!x.s || !(v === 'file' || v === 'plus' || v === 'zero')) return; var target = v === 'file' ? x.fq : v === 'plus' ? x.sq + x.fq : 0, delta = target - x.sq; F.corr = F.corr || {};
        if (delta > 0) { var l0 = x.s.lines[0]; F.corr[l0.id] = (F.corr[l0.id] || 0) + delta; }
        else x.s.lines.slice().reverse().forEach(function (l) { if (delta >= 0) return; var take = Math.max(delta, -l.left); F.corr[l.id] = (F.corr[l.id] || 0) + take; delta -= take; });
        nC++; }); if (nC) done.push(nC + ' lots corrected');
      if (Object.keys(ch).some(function (k) { return ch[k] === 'add'; })) { var nA = 0; C.forEach(function (x) { if (x.sq || !x.fq || ch[x.k] !== 'add') return; x.f.rows.forEach(function (r, j) { var id = 'm' + Date.now().toString(36) + nA + j; F.lines = (F.lines || []).concat([{ id: id, name: r.name, product: r.product, brand: r.brand, size: r.size, section: r.section, qty: r.qty, prod: r.prod, exp: r.exp, lot: r.lot, dest: '', dn: '', loadDate: null, remark: 'From ' + R.name, src: 'manual', addedBy: who(), at: new Date().toISOString() }]); if (r.dest) (F.alloc = F.alloc || {})[id] = [{ dest: r.dest, qty: r.qty, dn: r.dn, loadDate: r.loadDate }]; }); nA++; }); done.push(nA + ' lots added'); }
      back.querySelectorAll('.cLd:checked').forEach(function (c) { var t = allLoads(lines()).filter(function (x) { return x.id === c.value; })[0]; if (!t) return; var d = (back.querySelector('.cLdD[data-id="' + c.value + '"]') || {}).value || R.date, pk = t.picks.filter(function (p) { return !p.sample; });
        if (t.auto) F.loads = (F.loads || []).concat([{ id: 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), dest: t.dest, dn: t.dn, date: t.date, pallets: t.pallets, picks: withSamples(pk, t), status: 'loaded', loadedOn: d, loadedBy: who(), at: new Date().toISOString(), fromDn: true }]);
        else { var ld = ldOf(t.id); if (ld) { ld.picks = withSamples(pk, ld); ld.status = 'loaded'; ld.loadedOn = d; ld.loadedBy = who(); } }
        done.push('DN ' + t.dn + ' loaded'); });
      back.remove(); if (!done.length) return; F.checks = (F.checks || []).concat([{ file: R.name, date: R.date, at: new Date().toISOString(), by: who(), result: done.join(', ') }]).slice(-20); save(); A.toast(done.join(' · '));
    };
  }
  function replaceStock(R) {
    var out = [], alloc = {};
    R.rows.forEach(function (r, i) { var id = 'c' + R.name.replace(/\W/g, '').slice(-14) + r.row; out.push({ id: id, name: r.name, product: r.product, brand: r.brand, size: r.size, section: r.section, qty: r.qty, prod: r.prod, exp: r.exp, lot: r.lot, dest: '', dn: '', loadDate: null, remark: r.remark, src: 'count' }); if (r.dest) alloc[id] = [{ dest: r.dest, qty: r.qty, dn: r.dn, loadDate: r.loadDate }]; });
    var d = prompt('New starting count from ' + R.name + ': ' + out.length + ' lots. Count date (YYYY-MM-DD):', R.date); if (!d) return;
    if (!confirm('Replace the stock with this count of ' + d + '? Lots packed after that day are added from the Line actuals. Loads marked loaded before it stay in the history.')) return;
    F.history = (F.history || []).concat([{ asOf: F.asOf, lines: F.lines, alloc: F.alloc, savedAt: new Date().toISOString() }]).slice(-6);
    /* loaded trucks are history: they stay, with each lot's details frozen on the truck, so a new count never removes them (2 Dec 2026) */
    var L0 = lines(); (F.loads || []).forEach(function (x) { if (x.status !== 'loaded') return; (x.picks || []).forEach(function (p) { if (p.lot) return; var l = L0.filter(function (y) { return y.id === p.line; })[0]; if (l) { p.lot = l.lot; p.k = l.k; p.prod = l.prod || null; p.exp = l.exp || null; } }); });
    F.asOf = d; F.source = R.name; F.lines = out; F.alloc = alloc; F.assign = {};
    /* rows the file marks LOADED have left the factory: they become a loaded truck (per destination + DN), so they leave the stock
       and stay in Loaded trucks, instead of showing as stock again (2 Dec 2026, DN 769) */
    var gone = {};
    R.rows.forEach(function (r, i) { if (!/^loaded/i.test(r.lstatus || '')) return; var id = out[i].id, k = (r.dest || '') + '|' + (r.dn || ''); (gone[k] = gone[k] || { dest: r.dest || '', dn: r.dn || '', date: r.loadDate || d, picks: [] }).picks.push({ line: id, qty: r.qty }); });
    Object.keys(gone).forEach(function (k) { var g = gone[k];
      F.loads = F.loads.filter(function (x) { return !(x.status === 'loaded' && String(x.dn || '') === String(g.dn) && g.dn && tkey(x.dest, x.dn) === tkey(g.dest, g.dn)); });
      F.loads.push({ id: 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), dest: g.dest, dn: g.dn, date: g.date, pallets: ((F.trucks || {})[tkey(g.dest, g.dn)] || {}).pallets || 22, picks: (F.tsamples || {})[tkey(g.dest, g.dn)] ? withSamples(g.picks, g) : g.picks, status: 'loaded', loadedOn: g.date, loadedBy: who(), at: new Date().toISOString(), fromFile: R.name }); });
    save();
  }
  function importStock(book) { checkDialog(parseFinished(book)); }
  /* goods added by hand (when there is no file) */
  function addForm() {
    var prods = [['GM', 'Grenadine Molasses'], ['RW', 'Rose Water'], ['BW', 'Orange Blossom Water'], ['LS', 'Lemon Substitute'], ['WV', 'White Vinegar'], ['FC', 'Fruit Cordial']];
    return '<div class="panel" style="padding:14px 16px;margin-bottom:14px;border:1px solid #cfe0d8"><b>Add goods by hand</b><div class="aform" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));margin-top:8px">' +
      '<select id="gP">' + prods.map(function (p) { return '<option value="' + p[0] + '">' + p[1] + '</option>'; }).join('') + '</select>' +
      '<select id="gB"><option>Yamama</option><option>Pakistan</option><option>Haley</option></select>' +
      '<select id="gZ">' + ['750ml', '300ml', '500ml', '1L', '3.785L', '710ml'].map(function (z) { return '<option>' + z + '</option>'; }).join('') + '</select>' +
      '<select id="gS"><option value="S1">Section /1</option><option value="S2">Section /2</option></select>' +
      '<input id="gL" placeholder="Lot, e.g. 26333-1"><label class="small">P (production)<input id="gPd" type="date"></label><label class="small">E (expiry)<input id="gEd" type="date"></label>' +
      '<input id="gQ" type="number" min="1" placeholder="Cartons"><input id="gD" list="destList" placeholder="Destination (optional)"><input id="gN" placeholder="DN (optional)">' +
      '<div class="row" style="gap:6px"><button class="btn primary" id="gSave">Add</button><button class="btn ghost" id="gX">Cancel</button></div></div></div>';
  }
  function registerIO() {
    if (!ATIC.io || registerIO.done) return; registerIO.done = true;
    ATIC.io.register({
      view: function () {
        var L = lines();
        if (S.tab === 'loads') { var rp = { title: 'Finished goods · loading lists', subtitle: 'exported ' + new Date().toLocaleString('en-GB'), sections: [] }; allLoads(L).forEach(function (ld) { var I = loadInfo(ld, L); rp.sections.push({ title: (ld.dest || 'No destination') + (ld.dn ? ' DN ' + ld.dn : '') + (ld.date ? ' ' + ld.date : ''), note: (ld.status === 'loaded' ? 'Loaded ' + (ld.loadedOn || '') : 'Planned') + ' · ' + (Math.round(I.pal * 10) / 10) + ' of ' + I.cap + ' pallets · ' + I.ctn + ' cartons', columns: ['Product', 'Lot', 'P (production)', 'E (expiry)', 'Cartons', 'Pallets'], rows: I.rows.map(function (r) { return [shortName(r.l.k), r.l.lot, r.l.prod || '', r.l.exp || '', r.p.qty, Math.round(r.pal * 10) / 10]; }) }); }); return rp; }
        var G = groupsOf(L.filter(function (l) { return l.left > 0; }).filter(keepLot)), rp2 = { title: 'Finished goods · stock by product' + (S.fp && S.fp !== 'all' ? ' · ' + (NAMES[S.fp] || S.fp) : '') + (S.fd ? ' · ' + (S.fd === '__free' ? 'free only' : S.fd === '__any' ? 'with a destination' : S.fd) : ''), subtitle: 'Count ' + F.asOf + ' + production after it · exported ' + new Date().toLocaleString('en-GB'), sections: [] };
        G.forEach(function (g) { var rows = []; g.lots.forEach(function (l) { var free = Math.max(0, l.left - l.dq); l.alloc.forEach(function (x) { var q = Math.min(x.qty, l.left); if (q > 0) rows.push([l.lot, l.prod || '', l.exp || '', String(l.section || '').replace(/^S/, '/'), q, Math.round(q / cpp(l.k) * 10) / 10, x.dest, x.dn || '', x.loadDate || '']); }); if (free > 0) rows.push([l.lot, l.prod || '', l.exp || '', String(l.section || '').replace(/^S/, '/'), free, Math.round(free / cpp(l.k) * 10) / 10, 'Free', '', '']); }); rp2.sections.push({ title: itemName(g.k), note: g.t + ' cartons · ' + (Math.round(g.t / cpp(g.k) * 10) / 10) + ' pallets · ' + g.d + ' with a destination', columns: ['Lot', 'P (production)', 'E (expiry)', 'Section', 'Cartons', 'Pallets', 'Destination', 'DN', 'Loading date'], rows: rows }); });
        return rp2;
      },
      exports: [
        { label: 'Finished goods by lot', hint: 'Every lot, cartons, destination, DN, loading date', build: function () { var rows = []; groupsOf(lines().filter(function (l) { return l.left > 0; })).forEach(function (g) { g.lots.forEach(function (l) { var free = l.left - l.dq; l.alloc.forEach(function (x) { rows.push([itemName(g.k), l.lot, l.prod || '', l.exp || '', l.section || '', Math.min(x.qty, l.left), x.dest, x.dn || '', x.loadDate || '', x.note || l.remark || '']); }); if (free > 0) rows.push([itemName(g.k), l.lot, l.prod || '', l.exp || '', l.section || '', free, 'Free', '', '', l.remark || '']); }); }); return rep('Finished goods', ['Product', 'Lot', 'P (production)', 'E (expiry)', 'Section', 'Cartons', 'Destination', 'DN', 'Loading date', 'Note'], rows); } },
        { label: 'Loading lists', hint: 'Every load: what goes in, from which lot', build: function () { var L = lines(), rows = []; allLoads(L).forEach(function (ld) { loadInfo(ld, L).rows.forEach(function (r) { rows.push([ld.dest || '', ld.dn || '', ld.date || '', ld.status === 'loaded' ? 'Loaded ' + (ld.loadedOn || '') : 'Planned', shortName(r.l.k), r.l.lot, r.l.prod || '', r.l.exp || '', r.p.qty, Math.round(r.pal * 10) / 10]); }); }); return rep('Loading lists', ['Destination', 'DN', 'Loading date', 'Status', 'Product', 'Lot', 'P (production)', 'E (expiry)', 'Cartons', 'Pallets'], rows); } }
      ],
      imports: [{ label: 'Finished goods file (Excel or CSV)', hint: 'The finished material file: checked against the site, then take destinations, loadings or make it the new count', accept: '.xlsx,.xls,.csv', run: function (f) { ATICExcel.readFile(f).then(importStock).catch(function (e) { A.toast(e.message || String(e)); }); } }]
    });
  }
  async function save() { try { await A.docs.save('finished', F); A.toast('Saved'); } catch (e) { A.toast('Could not save: ' + (e.message || e)); } render(); }
  async function load() {
    var d = await A.sb.from('app_docs').select('name,data').in('name', ['finished', 'supply', 'lotdates']);
    (d.data || []).forEach(function (x) { if (x.name === 'finished') F = x.data; if (x.name === 'supply') CAP = (x.data && x.data.items) || {}; if (x.name === 'lotdates') LD = x.data || {}; });
    var a = await A.sb.from('planner_docs').select('id,data').eq('coll', 'actuals');
    ACT = (a.data || []).map(function (x) { var o = x.data || {}; o.id = x.id; o.date = o.date || x.id.slice(0, 10); o.sec = o.sec || x.id.slice(11); if (!o.runs) o.runs = [{ product: o.product, size: o.size, boxes: o.boxes }]; return o; });
  }
  window.ATICFinished = {
    /* for the AI assistant: the warehouse by lot and every load (DN), without drawing the page (12 Dec 2026) */
    summary: async function (A0) {
      if (A0) A = A0; await load(); if (!F) return null; var L = lines();
      var name = function (id) { var l = L.filter(function (x) { return x.id === id; })[0]; return l ? shortName(l.k) + (l.lot ? ' lot ' + l.lot : '') : id; };
      return {
        countDate: F.asOf,
        stock: L.filter(function (l) { return l.left > 0; }).map(function (l) { return { item: shortName(l.k), lot: l.lot || '', cartons: Math.round(l.left), prod: l.prod || '', exp: l.exp || '', destinations: l.alloc.map(function (x) { return (x.dest || '') + (x.dn ? ' DN ' + x.dn : '') + ' ' + (x.qty || 0) + ' ctn'; }).join('; ') }; }),
        loads: allLoads(L).map(function (x) { var t = 0; (x.picks || []).forEach(function (q) { t += q.qty || 0; }); return { dn: x.dn || '', dest: x.dest || '', date: (x.status === 'loaded' ? (x.loadedOn || x.date) : x.date) || '', planned: x.date || '', loadedOn: x.loadedOn || '', status: x.status || '', by: byOf(x), loadedBy: x.loadedBy ? String(x.loadedBy).split(' ')[0] : '', cartons: t, pallets: x.pallets || '', items: (x.picks || []).map(function (q) { return name(q.line) + ' ' + q.qty; }).join('; ') }; })
      };
    },
    /* for ATIC actions (13 Dec 2026): find lots, and give cartons of one lot a destination (called only after a person presses Confirm) */
    findLines: async function (A0, q) {
      if (A0) A = A0; await load(); if (!F) return [];
      var lot = String(q.lot || '').trim(), it = String(q.item || '').toLowerCase().replace(/\s+/g, '');
      return lines().filter(function (l) { return l.left > 0 && (!lot || String(l.lot).indexOf(lot) === 0) && (!q.prod || l.prod === q.prod) && (!it || shortName(l.k).toLowerCase().replace(/\s+/g, '').indexOf(it) >= 0); })
        .map(function (l) { return { id: l.id, lot: l.lot || '', item: shortName(l.k), prod: l.prod || '', exp: l.exp || '', left: Math.round(l.left), free: Math.max(0, Math.round(l.left - l.dq)), dests: l.alloc.map(function (x) { return (x.dest || '') + (x.dn ? ' DN ' + x.dn : '') + ' ' + (x.qty || 0); }).join('; ') }; });
    },
    addDestination: async function (A0, id, x) {
      if (A0) A = A0; await load(); if (!F) throw new Error('Finished goods not loaded');
      var l = lines().filter(function (z) { return z.id === id; })[0]; if (!l) throw new Error('Lot line not found');
      F.alloc = F.alloc || {}; if (!F.alloc[id]) F.alloc[id] = l.alloc.map(function (y) { return Object.assign({}, y); });
      /* only lines still waiting count: a line whose truck is already loaded has left "left" too (fix 15 Dec 2026) */
      var al = F.alloc[id], others = l.alloc.reduce(function (t, y) { return t + (y.qty || 0); }, 0), q = Math.round(Number(x.qty));
      if (!(q > 0) || q > l.left - others) throw new Error('Cartons must be between 1 and ' + Math.round(l.left - others));
      al.push({ dest: String(x.dest || '').trim(), qty: q, dn: String(x.dn || '').trim(), loadDate: x.loadDate || null, note: x.note || 'added through ATIC', by: who(), at: new Date().toISOString() });
      if (F.assign && F.assign[id]) F.assign[id].dest = '';
      await A.docs.save('finished', F); return { lot: l.lot, item: shortName(l.k), qty: q };
    },
    openTrucksList: async function (A0) { if (A0) A = A0; await load(); if (!F) return []; var L = lines(); return openTrucks(L).map(function (t) { var I = loadInfo(t, L); return { id: t.id, dn: t.dn, dest: t.dest, date: t.date || '', cartons: Math.round(I.ctn), pallets: Math.round(I.pal * 10) / 10, cap: I.cap }; }); },
    markLoaded: async function (A0, id, d) {
      if (A0) A = A0; await load(); var L = lines(), t = allLoads(L).filter(function (x) { return x.id === id; })[0]; if (!t || t.status === 'loaded') throw new Error('Truck not found or already loaded');
      if (t.auto) F.loads = (F.loads || []).concat([{ id: 'L' + Date.now().toString(36), dest: t.dest, dn: t.dn, date: t.date, pallets: t.pallets, picks: withSamples(t.picks, t), status: 'loaded', loadedOn: d, loadedBy: who(), at: new Date().toISOString(), fromDn: true, via: 'ATIC' }]);
      else { var ld = (F.loads || []).filter(function (x) { return x.id === id; })[0], pk = t.picks.filter(function (p) { return !p.sample; }); if (!pk.length) throw new Error('This truck has no lots yet'); ld.picks = withSamples(pk, ld); ld.status = 'loaded'; ld.loadedOn = d; ld.loadedBy = who(); ld.via = 'ATIC'; }
      await A.docs.save('finished', F); return { dn: t.dn, dest: t.dest };
    },
    start: async function () {
      A = await ATIC.boot({ page: 'finished', area: 'finished', subs: [] }); if (!A) return;
      await load();
      if (!F) { $('#main').innerHTML = '<div class="panel"><h2>Not set up yet</h2></div>'; return; }
      var h0 = location.hash.slice(1); if (TABS.some(function (t) { return t[0] === h0; })) S.tab = h0;
      window.addEventListener('hashchange', function () { var h = location.hash.slice(1); if (TABS.some(function (t) { return t[0] === h; })) { S.tab = h; render(); } });
      render(); registerIO();
      A.sb.channel('fin-' + Math.random().toString(36).slice(2)).on('postgres_changes', { event: '*', schema: 'public', table: 'app_docs', filter: 'name=eq.finished' }, async function () { if (S.edit || S.load) return; await load(); render(); }).subscribe();
    }
  };
})();
