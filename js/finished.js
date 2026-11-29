/* ATIC finished goods & destinations (29 Nov 2026, under testing).
   Stock = the finished-goods count (26 Nov) + every run packed after it (Line actuals, with its lot) − what was loaded.
   A line with a destination is promised to an order; without one it is free.
   Loads = one truck / container for one destination: lots are put in it until it is full (cartons per pallet × pallets per load).
   Saved in app_docs "finished": { asOf, source, lines, assign, loads }. */
(function () {
  var A, F, ACT = [], CAP = {}, S = { tab: 'warehouse', open: null, editLoad: null, act: 0, pos: null };
  var NAMES = { GM: 'Grenadine Molasses', BW: 'Orange Blossom Water', RW: 'Rose Water', LS: 'Lemon Substitute', WV: 'White Vinegar', FC: 'Fruit Cordial' };
  var TODAY = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }
  function n(v) { return v == null || isNaN(v) ? '–' : Math.round(v).toLocaleString('en-US'); }
  function nice(d) { if (!d) return ''; var p = d.split('-'); return +p[2] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+p[1] - 1] + (p[0] !== TODAY.slice(0, 4) ? ' ' + p[0] : ''); }
  function addYears(d, y) { var t = new Date(d + 'T00:00:00Z'); t.setUTCFullYear(t.getUTCFullYear() + y); t.setUTCDate(t.getUTCDate() - 1); return t.toISOString().slice(0, 10); }
  function who() { return (A.profile && (A.profile.full_name || A.profile.username)) || ''; }
  function itemKey(l) { return l.product + '|' + l.size + (l.brand && l.brand !== 'Yamama' ? '|' + l.brand : ''); }
  function itemName(k) { var p = k.split('|'); return (p[2] ? p[2] + ' ' : '') + (NAMES[p[0]] || p[0]) + ' ' + p[1]; }
  function cap(k) { var p = k.split('|'), c = CAP[p[0] + p[1].replace(/ml$/i, '')] || {}; return { cpp: c.cpp || null, ppt: c.ppt || null, ctn: c.cpp && c.ppt ? c.cpp * c.ppt : null }; }

  /* all lines: the count + runs packed after it */
  function lines() {
    var out = (F.lines || []).map(function (l) { return Object.assign({}, l); });
    ACT.filter(function (a) { return a.date > F.asOf; }).forEach(function (a) {
      (a.runs || []).filter(function (r) { return r.boxes > 0 && !r.prepOnly; }).forEach(function (r) {
        out.push({ id: 'p' + a.id + '|' + r.product + '|' + r.size, name: (NAMES[r.product] || r.product), product: r.product, brand: 'Yamama', size: r.size, section: a.sec, qty: r.boxes, prod: a.date, exp: addYears(a.date, 2), lot: a.lot || '', dest: '', dn: '', loadDate: null, remark: '', src: 'line' });
      });
    });
    out.forEach(function (l) { var o = (F.assign || {})[l.id]; if (o) Object.keys(o).forEach(function (k) { l[k] = o[k]; }); });
    /* what loads take from each line */
    var took = {}, plan = {};
    (F.loads || []).forEach(function (ld) { (ld.picks || []).forEach(function (p) { var t = ld.status === 'loaded' ? took : plan; t[p.line] = (t[p.line] || 0) + p.qty; }); });
    out.forEach(function (l) { l.loaded = took[l.id] || 0; l.planned = plan[l.id] || 0; l.left = l.qty - l.loaded; });
    return out;
  }

  function vStock() {
    var L = lines().filter(function (l) { return l.left > 0; }), groups = {};
    L.forEach(function (l) { (groups[itemKey(l)] = groups[itemKey(l)] || []).push(l); });
    var keys = Object.keys(groups).sort(), tot = 0, res = 0;
    L.forEach(function (l) { tot += l.left; if (l.dest) res += l.left; });
    var h = '<div class="kpis" style="margin-bottom:14px"><div class="kpi"><span class="l">In the warehouse</span><span class="v">' + n(tot) + '</span><span class="small muted">cartons</span></div><div class="kpi"><span class="l">With a destination</span><span class="v">' + n(res) + '</span><span class="small muted">promised to an order</span></div><div class="kpi ok"><span class="l">Free</span><span class="v">' + n(tot - res) + '</span><span class="small muted">no destination yet</span></div><div class="kpi"><span class="l">Count</span><span class="v">' + nice(F.asOf) + '</span><span class="small muted">+ production after it</span></div></div>';
    h += '<div class="tablewrap" style="margin-bottom:14px"><table class="rec"><thead><tr><th>Product</th><th class="n">Cartons</th><th class="n">With destination</th><th class="n">Free</th><th class="n">Pallets</th><th class="n">Full loads</th></tr></thead><tbody>' + keys.map(function (k) {
      var g = groups[k], t = 0, r = 0; g.forEach(function (l) { t += l.left; if (l.dest) r += l.left; }); var c = cap(k);
      return '<tr><td><b>' + esc(itemName(k)) + '</b></td><td class="n"><b>' + n(t) + '</b></td><td class="n">' + (r ? n(r) : '') + '</td><td class="n">' + n(t - r) + '</td><td class="n">' + (c.cpp ? (t / c.cpp).toFixed(1) : '') + '</td><td class="n">' + (c.ctn ? (t / c.ctn).toFixed(2) : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
    keys.forEach(function (k) {
      h += '<h3 style="font-size:15px;margin:16px 0 6px">' + esc(itemName(k)) + '</h3><div class="tablewrap"><table class="rec"><thead><tr><th>Lot</th><th>Produced</th><th>Expiry</th><th>Section</th><th class="n">Cartons</th><th>Destination</th><th>DN</th><th>Loading date</th><th>Note</th><th></th></tr></thead><tbody>';
      groups[k].sort(function (a, b) { return (a.prod || '') < (b.prod || '') ? -1 : 1; }).forEach(function (l) {
        var ed = S.open === l.id && A.canWrite;
        if (ed) {
          h += '<tr style="background:var(--surface-2)"><td><b>' + esc(l.lot) + '</b></td><td>' + nice(l.prod) + '</td><td>' + nice(l.exp) + '</td><td>' + esc(l.section) + '</td><td class="n">' + n(l.left) + '</td><td><input id="eDest" value="' + esc(l.dest) + '" placeholder="e.g. KSA" style="width:110px;padding:4px"></td><td><input id="eDn" value="' + esc(l.dn) + '" style="width:70px;padding:4px"></td><td><input id="eDate" type="date" value="' + (l.loadDate || '') + '" style="padding:3px"></td><td><input id="eRem" value="' + esc(l.remark) + '" style="width:160px;padding:4px"></td><td style="white-space:nowrap"><button class="btn primary" id="eSave" data-id="' + esc(l.id) + '" style="padding:3px 10px">Save</button> <button class="btn ghost" id="eX" style="padding:3px 8px">✕</button></td></tr>';
        } else {
          h += '<tr><td><b>' + esc(l.lot) + '</b>' + (l.src === 'line' ? ' <span class="chip info" style="padding:0 6px">new</span>' : '') + '</td><td>' + nice(l.prod) + '</td><td>' + nice(l.exp) + '</td><td>' + esc(l.section) + '</td><td class="n"><b>' + n(l.left) + '</b>' + (l.planned ? '<div class="small muted">' + n(l.planned) + ' in a planned load</div>' : '') + '</td><td>' + (l.dest ? '<span class="chip soon">' + esc(l.dest) + '</span>' : '<span class="chip ok">Free</span>') + '</td><td>' + esc(l.dn) + '</td><td>' + nice(l.loadDate) + '</td><td class="small">' + esc(l.remark) + '</td><td>' + (A.canWrite ? '<button class="btn ghost" data-open="' + esc(l.id) + '" style="padding:2px 8px" title="Set the destination">✎</button>' : '') + '</td></tr>';
        }
      });
      h += '</tbody></table></div>';
    });
    if (!keys.length) h += '<p class="muted">Nothing in the warehouse.</p>';
    return h;
  }

  function loadView(ld, L) {
    var c = ld.capacity || null, inL = (ld.picks || []).reduce(function (t, p) { return t + p.qty; }, 0), pct = c ? Math.min(100, inL / c * 100) : 0, cc = cap(ld.item), ed = S.editLoad === ld.id && A.canWrite && ld.status !== 'loaded';
    var h = '<div class="panel" style="margin-bottom:10px;padding:14px 16px"><div class="row" style="justify-content:space-between"><div><b>' + esc(ld.dest || 'No destination') + '</b> · ' + esc(itemName(ld.item)) + (ld.dn ? ' · DN ' + esc(ld.dn) : '') + (ld.date ? ' · loading ' + nice(ld.date) : '') + '</div><div class="row" style="gap:6px">' + (ld.status === 'loaded' ? '<span class="chip ok">Loaded ' + nice(ld.loadedOn) + '</span>' : '<span class="chip soon">Planned</span>') +
      (A.canWrite && ld.status !== 'loaded' ? (ed ? '<button class="btn" data-ldone="' + ld.id + '" style="padding:3px 10px">Done</button>' : '<button class="btn" data-ledit="' + ld.id + '" style="padding:3px 10px">Add / change lots</button>') + '<button class="btn primary" data-lload="' + ld.id + '" style="padding:3px 10px">Mark loaded</button><button class="btn ghost" data-ldel="' + ld.id + '" style="padding:3px 8px" title="Delete">✕</button>' : '') + '</div></div>';
    h += container3d(ld);
    h += '<div style="margin:10px 0 4px;height:14px;border-radius:7px;background:var(--surface-2);overflow:hidden"><div style="height:100%;width:' + pct + '%;background:' + (c && inL >= c ? 'var(--green)' : 'var(--gold)') + '"></div></div><div class="small">' + n(inL) + (c ? ' of ' + n(c) + ' cartons' + (cc.cpp ? ' (' + (inL / cc.cpp).toFixed(1) + ' of ' + cc.ppt + ' pallets)' : '') + ' · ' + (inL >= c ? '<b style="color:var(--green)">Full</b>' : '<b>' + n(c - inL) + ' cartons to fill</b>') : ' cartons') + '</div>';
    h += '<div class="small" style="margin-top:6px">' + ((ld.picks || []).length ? ld.picks.map(function (p, i) { var l = L.filter(function (x) { return x.id === p.line; })[0]; return 'Lot <b>' + esc(l ? l.lot : '?') + '</b>: ' + n(p.qty) + (ed ? ' <button class="btn ghost" data-pdel="' + ld.id + '|' + i + '" style="padding:0 6px">✕</button>' : ''); }).join(' · ') : '<span class="muted">No lots yet.</span>') + '</div>';
    if (ed) {
      var av = L.filter(function (l) { return itemKey(l) === ld.item && l.left - l.planned > 0; });
      h += '<div class="row" style="gap:6px;margin-top:10px"><select id="pLine" style="padding:5px">' + av.map(function (l) { return '<option value="' + esc(l.id) + '">Lot ' + esc(l.lot) + ' · ' + n(l.left - l.planned) + ' cartons free' + (l.dest ? ' · ' + esc(l.dest) : '') + '</option>'; }).join('') + '</select><input id="pQty" type="number" min="1" placeholder="cartons" style="width:100px;padding:5px"><button class="btn" id="pAdd" data-ld="' + ld.id + '" style="padding:4px 10px">Put in this load</button><button class="btn ghost" id="pFill" data-ld="' + ld.id + '" style="padding:4px 10px" title="Oldest lots first until the load is full">Fill up (oldest first)</button></div>';
    }
    return h + '</div>';
  }
  function vLoads() {
    var L = lines(), keys = {}; L.forEach(function (l) { keys[itemKey(l)] = 1; });
    var h = '<p class="hint" style="margin:0 0 10px">One load = one truck or container for one destination. Put lots in it until it is full (cartons per pallet × pallets per load, from the Supply Planner). When it leaves, press <b>Mark loaded</b>: its cartons leave the stock.</p>';
    if (A.canWrite) h += '<details class="panel" style="margin-bottom:12px;padding:12px 16px"' + (S.newOpen ? ' open' : '') + ' id="newBox"><summary style="cursor:pointer;font-weight:700">＋ New load</summary><div class="row" style="gap:8px;align-items:flex-end;margin-top:10px">' +
      '<label class="small">Product<br><select id="nItem" style="padding:6px">' + Object.keys(keys).sort().map(function (k) { return '<option value="' + k + '">' + esc(itemName(k)) + '</option>'; }).join('') + '</select></label>' +
      '<label class="small">Destination<br><input id="nDest" placeholder="KSA, Kuwait…" style="width:130px;padding:6px"></label><label class="small">DN<br><input id="nDn" style="width:80px;padding:6px"></label>' +
      '<label class="small">Loading date<br><input id="nDate" type="date" style="padding:5px"></label><label class="small">Cartons in a full load<br><input id="nCap" type="number" min="1" placeholder="auto" style="width:110px;padding:6px"></label><button class="btn primary" id="nSave">Create</button></div><p class="small muted" style="margin:6px 0 0">Leave "cartons in a full load" empty to use the pallets setting (for example GM 750 ml: 70 per pallet × 22 pallets = 1,540).</p></details>';
    var ls = (F.loads || []).slice().sort(function (a, b) { return (a.status === 'loaded') - (b.status === 'loaded') || ((a.date || '9') < (b.date || '9') ? -1 : 1); });
    h += ls.length ? ls.map(function (ld) { return loadView(ld, L); }).join('') : '<p class="muted">No loads yet.</p>';
    return h;
  }


  /* ---------- 3D warehouse ---------- */
  var COL = { GM: '#9b2335', BW: '#e8955b', RW: '#d9708f', WV: '#6fa8d6', FC: '#7b4fa0', LS: '#c7b52f' };
  function shade(hex, f) { var c = parseInt(hex.slice(1), 16), r = c >> 16, g = c >> 8 & 255, b = c & 255; var m = function (v) { return Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)))); }; return 'rgb(' + m(r) + ',' + m(g) + ',' + m(b) + ')'; }
  function box(x, y, z, w, d, h, col, attrs, extra) {
    /* a solid box on the floor plane: x,y on the floor, z up */
    return '<div class="b3" ' + (attrs || '') + ' style="transform:translate3d(' + x + 'px,' + y + 'px,' + z + 'px);width:' + w + 'px;height:' + d + 'px">' +
      '<i class="t" style="width:' + w + 'px;height:' + d + 'px;transform:translateZ(' + h + 'px);background:' + shade(col, .18) + '">' + (extra || '') + '</i>' +
      '<i class="f" style="width:' + w + 'px;height:' + h + 'px;transform:translateY(' + d + 'px) rotateX(-90deg);background:' + col + '"></i>' +
      '<i class="s" style="width:' + d + 'px;height:' + h + 'px;transform:translateX(' + w + 'px) rotateZ(90deg) rotateX(-90deg);background:' + shade(col, -.28) + '"></i></div>';
  }
  function pallets(group) {
    /* one pallet per "cartons per pallet", oldest lot first; a part pallet is lower */
    var out = [];
    group.slice().sort(function (a, b) { return (a.prod || '') < (b.prod || '') ? -1 : 1; }).forEach(function (l) {
      var cpp = cap(itemKey(l)).cpp || 70, left = l.left;
      while (left > 0) { var q = Math.min(cpp, left); out.push({ l: l, q: q, f: q / cpp }); left -= q; }
    });
    return out;
  }
  /* ---------- 3D showroom: one pedestal per product, the real bottle in front of its carton tower ---------- */
  var IMG = { 'GM|750ml': 'gren750', 'GM|300ml': 'gren300', 'BW|750ml': 'blossom750', 'BW|300ml': 'blossom300', 'RW|750ml': 'rose750', 'RW|300ml': 'rose300', 'LS|1L': 'lemon1l', 'WV|1L': 'vinegar1l', 'WV|3.785L': 'vinegar1l', 'GM|500ml': 'gren750' };
  var ORDER = ['GM', 'BW', 'RW', 'LS', 'WV', 'FC'];
  function cube(w, h, d, col, cls) {
    var face = 'background:repeating-linear-gradient(0deg,rgba(0,0,0,.18) 0 1px,transparent 1px 16px),repeating-linear-gradient(90deg,rgba(0,0,0,.12) 0 1px,transparent 1px 24px),' + col + ';';
    return '<div class="cb ' + (cls || '') + '" style="width:' + w + 'px;height:' + h + 'px">' +
      '<i style="' + face + 'transform:translateZ(' + d / 2 + 'px)"></i>' +
      '<i style="' + face + 'transform:rotateY(180deg) translateZ(' + d / 2 + 'px)"></i>' +
      '<i style="' + face + 'width:' + d + 'px;left:' + (w - d) / 2 + 'px;transform:rotateY(90deg) translateZ(' + w / 2 + 'px);filter:brightness(.72)"></i>' +
      '<i style="' + face + 'width:' + d + 'px;left:' + (w - d) / 2 + 'px;transform:rotateY(-90deg) translateZ(' + w / 2 + 'px);filter:brightness(.72)"></i>' +
      '<i style="' + face + 'height:' + d + 'px;top:' + (h - d) / 2 + 'px;transform:rotateX(90deg) translateZ(' + h / 2 + 'px);filter:brightness(1.25)"></i></div>';
  }
  function showData() {
    var L = lines().filter(function (l) { return l.left > 0; }), g = {};
    L.forEach(function (l) { var k = itemKey(l); (g[k] = g[k] || { k: k, lots: [], t: 0, r: 0 }); g[k].lots.push(l); g[k].t += l.left; if (l.dest) g[k].r += l.left; });
    return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { var pa = a.k.split('|'), pb = b.k.split('|'); return (!!pa[2] - !!pb[2]) || (ORDER.indexOf(pa[0]) - ORDER.indexOf(pb[0])) || (b.t - a.t); });
  }
  function vWarehouse() {
    var D = showData(), max = Math.max.apply(null, D.map(function (x) { return x.t; }).concat([1])), tot = 0, res = 0;
    D.forEach(function (x) { tot += x.t; res += x.r; });
    S.act = Math.max(0, Math.min(D.length - 1, S.act || 0));
    var items = D.map(function (x, i) {
      var p = x.k.split('|'), col = COL[p[0]] || '#888', im = IMG[p[0] + '|' + p[1]], H = Math.max(14, Math.round(250 * x.t / max)), hr = Math.round(H * x.r / x.t), c = cap(x.k);
      var bh = /300/.test(p[1]) ? 190 : /3\.785/.test(p[1]) ? 250 : 236;
      var tower = '<div class="tw">' + (hr ? cube(96, hr, 96, 'linear-gradient(180deg,rgba(212,160,23,.95),rgba(170,120,10,.95))', 'res') : '') + (H - hr > 0 ? '<div style="position:absolute;bottom:' + hr + 'px;transform-style:preserve-3d">' + cube(96, H - hr, 96, 'linear-gradient(180deg,' + shade(col, .15) + ',' + shade(col, -.25) + ')', 'free') + '</div>' : '') + '</div>';
      var fl = p[2] ? ';filter:saturate(.6) brightness(.85)' : '';
      var bottle = im ? '<img class="bt" src="img/products/' + im + '.webp" alt="" draggable="false" style="height:' + bh + 'px' + fl + '"><img class="rf" src="img/products/' + im + '.webp" alt="" draggable="false" style="height:' + bh + 'px' + fl + '">' : '<div class="bt gl" style="height:200px;background:linear-gradient(180deg,' + shade(col, .3) + ',' + shade(col, -.3) + ')"></div>';
      return '<div class="it" data-i="' + i + '">' + tower + bottle + '<div class="pl"><div class="pn">' + esc(itemName(x.k)) + '</div><div class="pc">' + n(x.t) + ' <span>cartons</span></div><div class="pp">' + (c.cpp ? (x.t / c.cpp).toFixed(1) + ' pallets · ' : '') + (x.r ? '<b>' + n(x.r) + '</b> promised' : 'all free') + '</div></div></div>';
    }).join('');
    var h = '<div class="show" id="show" tabindex="0" aria-label="Finished goods showroom. Use the arrow keys to turn."><div class="spot"></div><div class="dust"></div>' +
      '<div class="shead"><div><span class="k">In the warehouse</span><b>' + n(tot) + '</b><span class="u">cartons</span></div><div><span class="k">Promised</span><b class="g">' + n(res) + '</b></div><div><span class="k">Free</span><b>' + n(tot - res) + '</b></div><div class="as">Count ' + nice(F.asOf) + ' + production after it</div></div>' +
      '<div class="ring" id="ring">' + items + '</div><button class="nv l" data-nv="-1" aria-label="Previous">‹</button><button class="nv r" data-nv="1" aria-label="Next">›</button>' +
      '<div class="leg"><span><i class="lg"></i>Gold = has a destination</span><span><i class="lf"></i>Colour = free</span><span>Drag, scroll or use ← → to turn</span></div></div><div id="showDet"></div>';
    S._D = D;
    return h;
  }
  function showDetail() {
    var D = S._D || [], x = D[S.act], el = $('#showDet'); if (!el || !x) return;
    var c = cap(x.k), lots = x.lots.slice().sort(function (a, b) { return (a.prod || '') < (b.prod || '') ? -1 : 1; });
    el.innerHTML = '<div class="sdet"><div class="sdh"><div><div class="small muted" style="letter-spacing:.08em;text-transform:uppercase">Now showing</div><h2>' + esc(itemName(x.k)) + '</h2></div><div class="row" style="gap:22px"><div><span class="small muted">Cartons</span><b>' + n(x.t) + '</b></div><div><span class="small muted">Promised</span><b style="color:var(--gold)">' + n(x.r) + '</b></div><div><span class="small muted">Free</span><b>' + n(x.t - x.r) + '</b></div>' + (c.ctn ? '<div><span class="small muted">Full loads</span><b>' + (x.t / c.ctn).toFixed(2) + '</b></div>' : '') + '</div></div>' +
      '<div class="lots">' + lots.map(function (l) { return '<div class="lot' + (l.dest ? ' rs' : '') + '"><div class="ln">Lot ' + esc(l.lot || '–') + '</div><div class="lq">' + n(l.left) + '<span> ctn</span></div><div class="lm">' + (l.prod ? 'Made ' + nice(l.prod) : '') + (l.exp ? ' · exp ' + nice(l.exp) : '') + '</div><div class="ld">' + (l.dest ? '→ ' + esc(l.dest) + (l.dn ? ' · DN ' + esc(l.dn) : '') + (l.loadDate ? ' · ' + nice(l.loadDate) : '') : 'Free') + '</div>' + (l.remark ? '<div class="lr">' + esc(l.remark) + '</div>' : '') + '</div>'; }).join('') + '</div></div>';
  }
  function showLayout() {
    var ring = $('#ring'); if (!ring) return; var its = $$('.it', ring), N = its.length, pos = S.pos;
    its.forEach(function (el, i) {
      var d = i - pos, a = d * 0.62, x = Math.sin(a) * 540, z = (Math.cos(a) - 1) * 460, vis = Math.abs(d) < 3.6;
      el.style.transform = 'translate3d(' + x + 'px,0,' + z + 'px) rotateY(' + (-a * 34) + 'deg)';
      el.style.opacity = vis ? Math.max(0, 1 - Math.abs(d) * .22) : 0; el.style.zIndex = 100 - Math.round(Math.abs(d) * 10); el.style.pointerEvents = vis ? '' : 'none';
      el.classList.toggle('on', Math.round(pos) === i);
    });
  }
  function bindShow() {
    var sh = $('#show'); if (!sh) return; var N = (S._D || []).length;
    if (S.pos == null) S.pos = S.act;
    var target = S.act, raf = null;
    function go(t) { target = Math.max(0, Math.min(N - 1, t)); if (!raf) raf = requestAnimationFrame(step); }
    function step() { S.pos += (target - S.pos) * 0.14; if (Math.abs(target - S.pos) < 0.002) S.pos = target; showLayout(); var a = Math.round(S.pos); if (a !== S.act) { S.act = a; showDetail(); } raf = S.pos !== target ? requestAnimationFrame(step) : null; }
    showLayout(); showDetail();
    var drag = null;
    sh.onpointerdown = function (e) { if (e.target.closest('.nv')) return; drag = { x: e.clientX, p: S.pos, moved: false }; sh.setPointerCapture(e.pointerId); };
    sh.onpointermove = function (e) { if (!drag) return; var dx = e.clientX - drag.x; if (Math.abs(dx) > 4) drag.moved = true; S.pos = Math.max(-.4, Math.min(N - .6, drag.p - dx / 260)); target = S.pos; showLayout(); };
    sh.onpointerup = function (e) { if (!drag) return; var mv = drag.moved; drag = null; if (!mv) { var it = document.elementsFromPoint(e.clientX, e.clientY).map(function (x) { return x.closest && x.closest('.it'); }).filter(Boolean)[0]; if (it) { go(+it.dataset.i); return; } } go(Math.round(S.pos)); };
    sh.onwheel = function (e) { e.preventDefault(); go(Math.round(target) + (e.deltaY + e.deltaX > 0 ? 1 : -1)); };
    sh.onkeydown = function (e) { if (e.key === 'ArrowRight') go(Math.round(target) + 1); if (e.key === 'ArrowLeft') go(Math.round(target) - 1); };
    $$('[data-nv]').forEach(function (b) { b.onclick = function () { go(Math.round(target) + +b.dataset.nv); }; });
  }
  function container3d(ld) {
    var c = ld.capacity || 0, inL = (ld.picks || []).reduce(function (t, p) { return t + p.qty; }, 0), f = c ? Math.min(1, inL / c) : 0, col = COL[ld.item.split('|')[0]] || '#888';
    var W = 260, Dp = 70, Hh = 70;
    return '<div class="ct3"><div class="ct3cam"><div class="ct3w">' + box(0, 0, 0, W, Dp, Hh, '#c9ced6', 'style="opacity:.25"') + box(2, 2, 0, Math.max(2, (W - 4) * f), Dp - 4, Hh - 4, col) + '</div></div><div class="ct3n"><b>' + Math.round(f * 100) + '%</b> full</div></div>';
  }

  var TABS = [['warehouse', 'Showroom'], ['stock', 'Lots'], ['loads', 'Loads & containers']];
  function render() {
    var m = $('#main');
    var h = '<div style="margin-bottom:14px"><h1 style="font-size:26px;margin:0">Finished goods & destinations <span class="chip soon" style="vertical-align:middle;font-size:12px">Under testing</span></h1><p class="muted" style="margin:4px 0 0">What we have in the warehouse: the ' + nice(F.asOf) + ' count, plus every run packed after it (with its lot), minus what was loaded.</p></div>';
    h += '<div class="row" style="gap:6px;margin-bottom:14px">' + TABS.map(function (t) { return '<a class="btn' + (S.tab === t[0] ? ' primary' : '') + '" href="#' + t[0] + '" style="text-decoration:none">' + t[1] + '</a>'; }).join('') + '</div>';
    h += S.tab === 'loads' ? vLoads() : S.tab === 'stock' ? vStock() : vWarehouse();
    m.innerHTML = h; bind();
  }
  function bind() {
    bindShow();
    $$('[data-open]').forEach(function (b) { b.onclick = function () { S.open = b.dataset.open; render(); }; });
    if ($('#eX')) $('#eX').onclick = function () { S.open = null; render(); };
    if ($('#eSave')) $('#eSave').onclick = function () { var id = this.dataset.id; F.assign = F.assign || {}; F.assign[id] = Object.assign(F.assign[id] || {}, { dest: $('#eDest').value.trim(), dn: $('#eDn').value.trim(), loadDate: $('#eDate').value || null, remark: $('#eRem').value.trim(), by: who() }); S.open = null; save(); };
    if ($('#newBox')) $('#newBox').ontoggle = function () { S.newOpen = this.open; };
    if ($('#nSave')) $('#nSave').onclick = function () { var k = $('#nItem').value, c = Number($('#nCap').value) || cap(k).ctn || null; var ld = { id: 'L' + Date.now().toString(36), item: k, dest: $('#nDest').value.trim(), dn: $('#nDn').value.trim(), date: $('#nDate').value || null, capacity: c, picks: [], status: 'planned', by: who(), at: new Date().toISOString() }; F.loads = (F.loads || []).concat([ld]); S.editLoad = ld.id; S.newOpen = false; save(); };
    $$('[data-ledit]').forEach(function (b) { b.onclick = function () { S.editLoad = b.dataset.ledit; render(); }; });
    $$('[data-ldone]').forEach(function (b) { b.onclick = function () { S.editLoad = null; render(); }; });
    function ldOf(id) { return (F.loads || []).filter(function (x) { return x.id === id; })[0]; }
    if ($('#pAdd')) $('#pAdd').onclick = function () { var ld = ldOf(this.dataset.ld), id = $('#pLine').value, q = Number($('#pQty').value), l = lines().filter(function (x) { return x.id === id; })[0]; if (!l) return; var free = l.left - l.planned; if (!(q > 0)) q = Math.min(free, ld.capacity ? Math.max(0, ld.capacity - ld.picks.reduce(function (t, p) { return t + p.qty; }, 0)) : free); if (q > free) { A.toast('Only ' + n(free) + ' cartons free in that lot'); return; } if (!(q > 0)) return; ld.picks.push({ line: id, qty: q }); save(); };
    if ($('#pFill')) $('#pFill').onclick = function () { var ld = ldOf(this.dataset.ld), have = ld.picks.reduce(function (t, p) { return t + p.qty; }, 0), need = (ld.capacity || 0) - have; if (!(need > 0)) { A.toast(ld.capacity ? 'Already full' : 'Set the cartons in a full load first'); return; } lines().filter(function (l) { return itemKey(l) === ld.item && l.left - l.planned > 0 && (!l.dest || !ld.dest || l.dest.toLowerCase() === ld.dest.toLowerCase()); }).sort(function (a, b) { return (a.prod || '') < (b.prod || '') ? -1 : 1; }).forEach(function (l) { if (need <= 0) return; var q = Math.min(need, l.left - l.planned); ld.picks.push({ line: l.id, qty: q }); need -= q; }); save(); };
    $$('[data-pdel]').forEach(function (b) { b.onclick = function () { var p = b.dataset.pdel.split('|'), ld = ldOf(p[0]); ld.picks.splice(+p[1], 1); save(); }; });
    $$('[data-lload]').forEach(function (b) { b.onclick = function () { var ld = ldOf(b.dataset.lload); if (!ld.picks.length) { A.toast('Put lots in the load first'); return; } var d = prompt('Loaded on which day? (YYYY-MM-DD)', TODAY); if (!d) return; ld.status = 'loaded'; ld.loadedOn = d; ld.loadedBy = who(); S.editLoad = null; save(); }; });
    $$('[data-ldel]').forEach(function (b) { b.onclick = function () { if (!confirm('Delete this load? The lots stay in the stock.')) return; F.loads = F.loads.filter(function (x) { return x.id !== b.dataset.ldel; }); save(); }; });
  }
  async function save() { try { await A.docs.save('finished', F); A.toast('Saved'); } catch (e) { A.toast('Could not save: ' + (e.message || e)); } render(); }
  async function load() {
    var d = await A.sb.from('app_docs').select('name,data').in('name', ['finished', 'supply']);
    (d.data || []).forEach(function (x) { if (x.name === 'finished') F = x.data; if (x.name === 'supply') CAP = (x.data && x.data.items) || {}; });
    var a = await A.sb.from('planner_docs').select('id,data').eq('coll', 'actuals');
    ACT = (a.data || []).map(function (x) { var o = x.data || {}; o.id = x.id; o.date = o.date || x.id.slice(0, 10); o.sec = o.sec || x.id.slice(11); if (!o.runs) o.runs = [{ product: o.product, size: o.size, boxes: o.boxes }]; return o; });
  }
  window.ATICFinished = {
    start: async function () {
      A = await ATIC.boot({ page: 'finished', area: 'finished', subs: [] }); if (!A) return;
      await load();
      if (!F) { $('#main').innerHTML = '<div class="panel"><h2>Not set up yet</h2></div>'; return; }
      var h0 = location.hash.slice(1); if (TABS.some(function (t) { return t[0] === h0; })) S.tab = h0;
      window.addEventListener('hashchange', function () { var h = location.hash.slice(1); if (TABS.some(function (t) { return t[0] === h; })) { S.tab = h; render(); } });
      render();
      A.sb.channel('fin-' + Math.random().toString(36).slice(2)).on('postgres_changes', { event: '*', schema: 'public', table: 'app_docs', filter: 'name=eq.finished' }, async function () { await load(); render(); }).subscribe();
    }
  };
})();
