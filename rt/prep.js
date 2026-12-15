/* Builds the compact data for the Sales (invoiced) and Orders reports from raw Odoo records.
   X = {SO, SOL, INV, IL, PK, SM, PR} as read from Odoo (sale.order, sale.order.line, account.move,
   account.move.line, stock.picking, stock.move, product.product). No data lives in this file. */
function buildReportData(X) {
  var CODE = { 'YHT': ['Yamama', 'Hummus', '250g'], 'YL1': ['Yamama', 'Lemon Substitute', '1L'], 'YRW300': ['Yamama', 'Rose Water', '300ml'], 'YRW750': ['Yamama', 'Rose Water', '750ml'], 'YOB300': ['Yamama', 'Orange Blossom Water', '300ml'], 'YOB750': ['Yamama', 'Orange Blossom Water', '750ml'], 'YGM750': ['Yamama', 'Grenadine Molasses', '750ml'], 'YGM500ML': ['Yamama', 'Grenadine Molasses', '500ml'], 'YGM500': ['Yamama', 'Grenadine Molasses', '500ml'], 'YGM300': ['Yamama', 'Grenadine Molasses', '300ml'], 'YWV001': ['Yamama', 'White Vinegar', '1L'], 'YWV002': ['Yamama', 'White Vinegar', '3.785L'], 'HGM300': ['Haley', 'Grenadine Molasses', '300ml'], 'AQGM2.85': ['Awal Qutoof', 'Grenadine Molasses', '2.85kg'], 'AQGM710': ['Awal Qutoof', 'Grenadine Molasses', '710ml'], 'MGM750': ['Momento', 'Grenadine Molasses', '750ml'], 'MOUBW750': ['Al Mouneh', 'Orange Blossom Water', '750ml'], 'MOUBW300': ['Al Mouneh', 'Orange Blossom Water', '300ml'], 'MOURW750': ['Al Mouneh', 'Rose Water', '750ml'], 'MOURW300': ['Al Mouneh', 'Rose Water', '300ml'], 'MOUGM750': ['Al Mouneh', 'Grenadine Molasses', '750ml'], 'MOUGM300': ['Al Mouneh', 'Grenadine Molasses', '300ml'], 'LKHPM750': ['Layla Khanum', 'Pomegranate Molasses', '750ml'], 'HCS': ['Haley', 'Cordial Syrup', '710ml'], 'GM-G': ['Yamama', 'Grenadine Molasses', '2.85kg'] };
  var PK = {}, PL = [], PI = {}, COSTS = {};
  X.PR.forEach(function (p) {
    var key = null;
    if (p.default_code && CODE[p.default_code]) key = CODE[p.default_code];
    else if (p.display_name === 'Yamama GM 750') key = ['Yamama', 'Grenadine Molasses', '750ml'];
    else if (p.display_name === 'SPECIAL DISCOUNT' || p.display_name === 'DISC') { PK[p.id] = ['disc']; return; }
    else { PK[p.id] = ['chg', String(p.display_name).trim()]; return; }
    var k = key.join('|'); if (!(k in PI)) { PI[k] = PL.length; PL.push(key); }
    PK[p.id] = ['p', PI[k]];
    if (p.standard_price) (COSTS[PI[k]] = COSTS[PI[k]] || []).push(p.standard_price);
  });
  var ord = PL.map(function (_, i) { return i; }).sort(function (a, b) { var A = PL[a], B = PL[b]; return A[1].localeCompare(B[1]) || ((A[0] !== 'Yamama') - (B[0] !== 'Yamama')) || A[0].localeCompare(B[0]) || A[2].localeCompare(B[2]); });
  var rm = {}; ord.forEach(function (o, n) { rm[o] = n; });
  var COST = ord.map(function (o) { var c = COSTS[o]; return c ? Math.max.apply(null, c) : 0; });
  PL = ord.map(function (o) { return PL[o]; });
  Object.keys(PK).forEach(function (k) { if (PK[k][0] === 'p') PK[k] = ['p', rm[PK[k][1]]]; });
  var SH = { 'Gulf Techinical & Trading CO .LLC': 'Gulf Technical', 'ABDULLAH ALOTHAIM MARKETS CO.': 'Al Othaim Markets', 'Ismail Ali Abudawood Trading Company': 'Abudawood', 'HAAMEEM FOOD SOLUTIONS': 'HAAMEEM Food', 'Food Network For General Trading And Contracting Co.': 'Food Network', '4 Style View General Trading Llc': '4 Style View', 'Lebanese Fruits Company LLC': 'Lebanese Fruits', 'Kuwait Proteins Company': 'Kuwait Proteins', 'Lifco International Trading': 'Lifco', 'Masoud Mini Mart W.LL': 'Masoud Mini Mart', 'Awal Alqoutof Trading CO': 'Awal Alqoutof', 'Professional Brands LLC': 'Professional Brands', 'شركة تاوة التجارية': 'Tawa Trading' };
  var CL = [], CI = {};
  function cl(p) { var n = p[1]; if (!(n in CI)) { CI[n] = CL.length; CL.push([SH[n] || n, n]); } return CI[n]; }
  var CUR = { OMR: 0, USD: 1 };
  function r3(x) { return Math.round((x || 0) * 1000) / 1000; }
  function loc(ts) { if (!ts) return null; var d = new Date(ts.replace(' ', 'T') + 'Z'); d.setUTCHours(d.getUTCHours() + 4); return d.toISOString().slice(0, 10); }
  function kind(pid, name) { return PK[pid] || ['chg', name]; }
  function grp(a, f) { var o = {}; a.forEach(function (x) { var k = f(x); (o[k] = o[k] || []).push(x); }); return o; }
  var SLI = {}; (X.IL || []).forEach(function (il) { var nm = String(il.move_id && il.move_id[1] || '').split(' ')[0]; (il.sale_line_ids || []).forEach(function (sid) { var a = SLI[sid] = SLI[sid] || []; if (nm && a.indexOf(nm) < 0) a.push(nm); }); });
  var SOLB = grp(X.SOL.filter(function (l) { return !l.display_type; }), function (l) { return l.order_id[0]; });
  var MV = grp(X.SM, function (m) { return m.picking_id[0]; });
  var PKB = grp(X.PK.filter(function (p) { return p.sale_id && p.state === 'done'; }), function (p) { return p.sale_id[0]; });
  var good = function (i) { return i.move_type === 'out_invoice' && i.payment_state !== 'reversed'; };
  var IBO = {};
  X.INV.filter(good).forEach(function (i) { (i.invoice_origin || '').split(/[,\s]+/).forEach(function (o) { if (o) (IBO[o] = IBO[o] || []).push(i.name); }); });
  var ORD = X.SO.map(function (s) {
    var L = [], de = 0, ch = [];
    (SOLB[s.id] || []).forEach(function (l) {
      var k = kind(l.product_id && l.product_id[0], l.name);
      if (k[0] === 'disc') { de += -(l.price_subtotal || 0); return; }
      if (k[0] === 'chg') { ch.push([k[1], r3(l.price_subtotal)]); return; }
      L.push([k[1], l.product_uom_qty, l.qty_delivered, l.qty_invoiced, r3(l.price_unit), l.discount || 0, r3(l.price_subtotal), null, SLI[l.id] || []]);
    });
    var dl = (PKB[s.id] || []).sort(function (a, b) { return (a.date_done || '').localeCompare(b.date_done || ''); }).map(function (p) {
      var q = {}; (MV[p.id] || []).forEach(function (m) { var k = PK[m.product_id[0]]; if (k && k[0] === 'p') q[k[1]] = (q[k[1]] || 0) + m.quantity; });
      return [p.name, loc(p.date_done), Object.keys(q).map(function (a) { return [+a, q[a]]; })];
    });
    return { n: s.name, d: loc(s.date_order), c: cl(s.partner_id), cu: CUR[s.currency_id[1]] || 0, u: r3(s.amount_untaxed), t: r3(s.amount_tax), T: r3(s.amount_total), is_: s.invoice_status, ds: s.delivery_status || '', ref: s.client_order_ref || '', L: L, de: r3(de), ch: ch, dl: dl, inv: IBO[s.name] || [] };
  });
  var ILB = grp(X.IL, function (l) { return l.move_id[0]; });
  var SOI = {}; ORD.forEach(function (o) { SOI[o.n] = o; });
  // Like Odoo Invoice Analysis: every posted customer invoice (also ones later cancelled) and every posted credit note, credit notes negative
  var INV = X.INV.filter(function (i) { return i.move_type === 'out_invoice' || i.move_type === 'out_refund'; }).map(function (i) {
    var L = [], de = 0, ch = [], sg = i.move_type === 'out_refund' ? -1 : 1;
    var qx = i.payment_state === 'reversed' ? 0 : 1; // cancelled by a credit note: money stays like Odoo, cartons not counted (they were invoiced again or not sold)
    (ILB[i.id] || []).forEach(function (l) {
      var k = kind(l.product_id && l.product_id[0], String(l.name || '').split('\n')[0]);
      if (k[0] === 'disc') { de += -sg * (l.price_subtotal || 0); return; }
      if (k[0] === 'chg' && sg > 0 && (l.price_subtotal || 0) < 0) { de += -(l.price_subtotal || 0); return; } // a minus line inside an invoice ("Discount on Sales", "Discount 5%") is a discount, not a charge
      if (k[0] === 'chg') { ch.push([k[1], r3(sg * l.price_subtotal)]); return; }
      L.push([k[1], qx * sg * l.quantity, r3(l.price_unit), l.discount || 0, r3(sg * l.price_subtotal)]);
    });
    var os = (i.invoice_origin || '').split(/[,\s]+/).filter(Boolean), dl = [];
    os.forEach(function (o) { if (SOI[o]) SOI[o].dl.forEach(function (d) { dl.push(d[0] + ' · ' + (d[1] || '')); }); });
    return { n: i.name, d: i.invoice_date, due: i.invoice_date_due, c: cl(i.partner_id), cu: CUR[i.currency_id[1]] || 0, u: r3(sg * i.amount_untaxed), t: r3(sg * i.amount_tax), T: r3(sg * i.amount_total), res: r3(sg * i.amount_residual), rf: sg < 0 ? 1 : 0, cx: qx ? 0 : 1, ps: i.payment_state, o: os.join(', '), ref: i.ref || '', term: (i.invoice_payment_term_id || [0, ''])[1], L: L, de: r3(de), ch: ch, dl: dl };
  });
  return { asOf: new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dubai' }), P: PL, COST: COST, CL: CL, ORD: ORD, INV: INV };
}
if (typeof module !== 'undefined') module.exports = buildReportData;
