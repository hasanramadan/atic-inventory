/* Stock visuals shared by Inventory → Raw materials and Inventory → Packaging.
   Each item is drawn as its own shape (bottle, cap, label roll, carton, sack, drum, crate) filled to how long the stock lasts.
   SV.st keeps the page's choice: kind (category), status, view (shelf | list). Pages set SV.rerender. */
(function () {
  var SV = window.SV = { st: { cat: '', status: '', view: 'shelf' }, rerender: null };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /* outlines in a 60 × 84 box */
  var SH = {
    bottle: 'M25 3h10v9c0 5 11 9 11 20v44a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5V32c0-11 11-15 11-20z',
    cap: 'M9 34c0-6 9-9 21-9s21 3 21 9v26c0 6-9 9-21 9S9 66 9 60z',
    label: 'M30 15a27 27 0 1 1 0 54a27 27 0 1 1 0-54z',
    carton: 'M6 28l24-13 24 13v38L30 79 6 66z',
    partition: 'M7 16h46v58H7z',
    wrap: 'M10 18c0-4 9-6 20-6s20 2 20 6v52c0 4-9 6-20 6s-20-2-20-6z',
    sack: 'M17 9c8-4 18-4 26 0l-4 8c8 8 11 18 11 31v21a7 7 0 0 1-7 7H17a7 7 0 0 1-7-7V48c0-13 3-23 11-31z',
    drum: 'M11 10c0-3 8-5 19-5s19 2 19 5v64c0 3-8 5-19 5s-19-2-19-5z',
    crate: 'M5 30h50v44H5z'
  };
  var DECO = {
    bottle: '<path d="M24 3h12" stroke-width="3"/>',
    cap: '<path d="M14 40v20M20 42v22M26 43v23M34 43v23M40 42v22M46 40v20" opacity=".35"/>',
    label: '<circle cx="30" cy="42" r="8" fill="#fff"/><circle cx="30" cy="42" r="8"/>',
    carton: '<path d="M6 28l24 13 24-13M30 41v38" opacity=".5"/>',
    partition: '<path d="M22 16v58M38 16v58M7 35h46M7 54h46" opacity=".45"/>',
    wrap: '<path d="M10 18c0 4 9 6 20 6s20-2 20-6" opacity=".5"/>',
    sack: '<path d="M21 17h18" opacity=".6"/>',
    drum: '<path d="M11 10c0 3 8 5 19 5s19-2 19-5M11 32c0 3 8 5 19 5s19-2 19-5M11 54c0 3 8 5 19 5s19-2 19-5" opacity=".45"/>',
    crate: '<path d="M5 44h50M5 59h50M20 30v44M40 30v44" opacity=".4"/><path d="M14 30c2-8 6-12 10-12M30 30c1-9 5-13 9-13M44 30c1-6 3-9 6-10" opacity=".55"/>'
  };
  var COL = { order: '#d64545', soon: '#e0a21a', ok: '#2f9e6c', idle: '#b8c2bd', done: '#b8c2bd' };
  var uid = 0;
  SV.shape = function (kind, pct, st) {
    var p = SH[kind] ? kind : 'drum', id = 'svc' + (++uid), lv = Math.max(0, Math.min(100, pct || 0)), top = 84 - 84 * lv / 100, col = COL[st] || COL.ok;
    return '<svg class="svs" viewBox="0 0 60 84" aria-hidden="true"><defs><clipPath id="' + id + '"><path d="' + SH[p] + '"/></clipPath></defs>' +
      '<path d="' + SH[p] + '" fill="#f3f5f4"/>' +
      '<g clip-path="url(#' + id + ')"><g class="svlvl" style="--top:' + top.toFixed(1) + 'px"><rect x="0" y="' + top.toFixed(1) + '" width="60" height="' + (84 - top + 1).toFixed(1) + '" fill="' + col + '" opacity=".88"/>' +
      (lv > 2 && lv < 99 ? '<path class="svwave" d="M-60 ' + top.toFixed(1) + 'q7.5 -3 15 0t15 0t15 0t15 0t15 0t15 0t15 0t15 0v6h-120z" fill="' + col + '" opacity=".88"/>' : '') + '</g></g>' +
      '<g fill="none" stroke="#33413a" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><path d="' + SH[p] + '"/>' + (DECO[p] || '') + '</g></svg>';
  };

  /* raw materials have no category field: read it from the name */
  SV.rawCats = [['dates', 'Dates', 'crate'], ['fruit', 'Fruit & concentrates', 'drum'], ['sweet', 'Sugar & salt', 'sack'], ['acid', 'Acids & preservatives', 'sack'], ['flavour', 'Flavours & colours', 'drum'], ['other', 'Other', 'drum']];
  SV.rawCat = function (name) {
    var s = String(name || '').toLowerCase();
    if (/date/.test(s)) return 'dates';
    if (/pomegr|juice|concentr|lemon juice|fruit|pulp/.test(s)) return 'fruit';
    if (/sugar|salt|glucose|syrup|sweet/.test(s)) return 'sweet';
    if (/acid|sorbate|benzoate|preserv|vinegar/.test(s)) return 'acid';
    if (/flavo|essence|caramel|colou?r|rose|blossom|aroma/.test(s)) return 'flavour';
    return 'other';
  };
  SV.rawKind = function (cat) { var c = SV.rawCats.filter(function (x) { return x[0] === cat; })[0]; return c ? c[2] : 'drum'; };
  SV.pkgCats = [['Bottles', 'Bottles', 'bottle'], ['Caps', 'Caps', 'cap'], ['Labels', 'Labels', 'label'], ['Cartons', 'Cartons', 'carton'], ['Partitions', 'Partitions', 'partition'], ['Wrapping', 'Wrapping', 'wrap'], ['Other', 'Other', 'carton']];
  SV.pkgKind = function (g) { var c = SV.pkgCats.filter(function (x) { return x[0] === g; })[0]; return c ? c[2] : 'carton'; };

  /* the kind chips: a little shape and a count for each */
  SV.chips = function (cats, count, tone) {
    var all = cats.reduce(function (t, c) { return t + (count[c[0]] || 0); }, 0), cur = SV.st.cat;
    return '<div class="svchips' + (tone ? ' ' + tone : '') + '" role="tablist" aria-label="Kind">' +
      '<button type="button" class="svchip' + (!cur ? ' on' : '') + '" data-sv="cat:" role="tab" aria-selected="' + !cur + '"><span>All</span><em>' + all + '</em></button>' +
      cats.filter(function (c) { return count[c[0]]; }).map(function (c) {
        var on = cur === c[0];
        return '<button type="button" class="svchip' + (on ? ' on' : '') + '" data-sv="cat:' + c[0] + '" role="tab" aria-selected="' + on + '"><i>' + SV.shape(c[2], 70, 'ok') + '</i><span>' + esc(c[1]) + '</span><em>' + count[c[0]] + '</em></button>';
      }).join('') + '</div>';
  };
  SV.viewToggle = function () {
    var v = SV.st.view;
    return '<div class="svview" role="tablist" aria-label="View"><button type="button" data-sv="view:shelf" class="' + (v === 'shelf' ? 'on' : '') + '">◧ Shelf</button><button type="button" data-sv="view:list" class="' + (v === 'list' ? 'on' : '') + '">☰ List</button></div>';
  };
  /* one tile: the shape, the name, one big number, one line, the status */
  SV.tile = function (o) {
    return '<div class="svtile t-' + o.st + '" title="' + esc(o.tip || '') + '"><div class="svfig">' + SV.shape(o.kind, o.pct, o.st) + '</div><div class="svtxt"><b class="svname">' + esc(o.name) + '</b>' +
      '<div class="svbig">' + o.big + '<small>' + esc(o.unit || '') + '</small></div><div class="svline">' + (o.line || '') + '</div><span class="svst"><i></i>' + esc(o.stLabel) + '</span></div></div>';
  };

  var css = '<style id="svcss">' +
    '.svchips{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 4px}.svchip{display:inline-flex;align-items:center;gap:7px;padding:6px 12px 6px 8px;border-radius:999px;border:1px solid #dfe6e2;background:#fff;font:600 13px 'Noto Sans',system-ui,sans-serif;color:#2b3a33;cursor:pointer;transition:all .18s}' +
    '.svchip:hover{border-color:#9fb8ab;transform:translateY(-1px)}.svchip i{width:16px;height:22px;display:inline-block}.svchip i svg{width:16px;height:22px}.svchip em{font-style:normal;font-size:11.5px;background:#eef2f0;border-radius:999px;padding:1px 7px;color:#56665d}' +
    '.svchip.on{background:#1b2a22;border-color:#1b2a22;color:#fff}.svchip.on em{background:rgba(255,255,255,.18);color:#fff}.svchips.pk .svchip.on{background:#5a2d12;border-color:#5a2d12}' +
    '.svview{display:inline-flex;border:1px solid #dfe6e2;border-radius:10px;overflow:hidden;background:#fff}.svview button{border:0;background:none;padding:7px 14px;font:600 13px 'Noto Sans',system-ui,sans-serif;color:#56665d;cursor:pointer}.svview button.on{background:#eef4f0;color:#13201a}' +
    '.svgrp{margin:22px 2px 10px;display:flex;align-items:baseline;gap:8px;font:600 15px Montserrat,sans-serif;color:#1b2a22}.svgrp small{font:400 12.5px 'Noto Sans',system-ui,sans-serif;color:#7a877f}' +
    '.svshelf{display:grid;grid-template-columns:repeat(auto-fill,minmax(205px,1fr));gap:14px;position:relative}' +
    '.svtile{display:flex;gap:14px;align-items:center;background:#fff;border:1px solid #e6ece8;border-radius:18px;padding:14px 16px 14px 12px;transition:transform .2s,box-shadow .2s;animation:svin .45s ease both}' +
    '.svtile:hover{transform:translateY(-3px);box-shadow:0 14px 30px -20px rgba(20,40,30,.45)}.svfig svg{width:58px;height:82px;display:block}' +
    '.svtxt{min-width:0;flex:1}.svname{display:block;font-size:13.5px;line-height:1.25;color:#1d2a23;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}' +
    '.svbig{font:700 24px Montserrat,sans-serif;color:#13201a;margin:4px 0 1px;letter-spacing:-.01em}.svbig small{font:500 11.5px 'Noto Sans',system-ui,sans-serif;color:#7a877f;margin-left:4px}.svline{font-size:12px;color:#55645b}' +
    '.svst{display:inline-flex;align-items:center;gap:5px;margin-top:6px;font-size:11.5px;font-weight:700;color:#1f7a4d}.svst i{width:7px;height:7px;border-radius:50%;background:currentColor}' +
    '.t-order .svst{color:#b42318}.t-order{border-color:#f3cccc;background:linear-gradient(180deg,#fff,#fff8f8)}.t-soon .svst{color:#8a5a00}.t-soon{border-color:#f1e0b5}.t-idle .svst,.t-done .svst{color:#7a877f}.t-idle,.t-done{opacity:.72}' +
    '.t-order .svfig{animation:svpulse 2.4s ease-in-out infinite}' +
    '.svlvl{animation:svrise 1.1s cubic-bezier(.2,.8,.2,1) both}.svwave{animation:svwave 3.2s linear infinite}' +
    '@keyframes svrise{from{transform:translateY(84px)}to{transform:translateY(0)}}@keyframes svwave{from{transform:translateX(0)}to{transform:translateX(30px)}}@keyframes svin{from{opacity:0;transform:translateY(6px)}}@keyframes svpulse{0%,100%{filter:none}50%{filter:drop-shadow(0 0 6px rgba(214,69,69,.45))}}' +
    '.skpi [data-sv]{cursor:pointer;transition:background .2s}.skpi [data-sv]:hover{background:rgba(255,255,255,.22)}.skpi .on{background:rgba(255,255,255,.3)!important;border-color:#fff!important}' +
    '.svbar{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-top:6px}' +
    '@media (prefers-reduced-motion:reduce){.svlvl,.svwave,.svtile,.t-order .svfig{animation:none}}@media print{.svchips,.svview{display:none}.svtile{break-inside:avoid;animation:none}.svlvl,.svwave{animation:none}}' +
    '</style>';
  SV.css = function () { if (!document.getElementById('svcss')) document.head.insertAdjacentHTML('beforeend', css); return ''; };

  /* every [data-sv="key:value"] click sets that choice and redraws the page */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-sv]'); if (!b) return;
    var p = b.getAttribute('data-sv').split(':'), k = p[0], v = p.slice(1).join(':');
    if (k === 'status' && SV.st.status === v) v = '';
    SV.st[k] = v; if (SV.rerender) { var y = window.scrollY; SV.rerender(); window.scrollTo(0, y); }
  });
})();
