/* Reads Quanto exports in the browser, so the 30-40 MB file never has to be uploaded. Only totals are sent to the sheet. */
(function (root) {
  var ENT = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'", apos: "'" };
  function text(s) { return s.indexOf('&') < 0 ? s.trim() : s.replace(/&(#?\w+);/g, function (m, e) { return e in ENT ? ENT[e] : m; }).trim(); }
  function parseHtml(s) {
    var b = s.search(/<tbody/i); if (b < 0) return null;
    var heads = s.slice(0, b).split(/<tr[^>]*>/i).pop(), head = [], m, re = /<th[^>]*>([\s\S]*?)<\/th>/gi;
    while ((m = re.exec(heads))) head.push(text(m[1].replace(/<[^>]+>/g, '')));
    var end = s.toLowerCase().indexOf('</tbody>', b); if (end < 0) end = s.length;
    var rows = [], cur = [], bad = 0; re = /<td[^>]*>([\s\S]*?)<\/td>|<\/tr>/gi; re.lastIndex = b;
    while ((m = re.exec(s)) && m.index < end) {
      if (m[1] !== undefined) cur.push(text(m[1])); else { if (cur.length === head.length) rows.push(cur); else if (cur.length) bad++; cur = []; }
    }
    return { head: head, rows: rows, bad: bad };
  }
  function parseBook(buf, XLSX) {
    var wb = XLSX.read(buf, { type: 'array' }), a = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
    var i = a.findIndex(function (r) { var u = r.map(function (c) { return String(c).trim().toUpperCase(); }); return u.indexOf('QTY') >= 0 && u.indexOf('SECTION') >= 0; });
    if (i < 0) return null;
    return { head: a[i].map(function (c) { return String(c).trim(); }), rows: a.slice(i + 1).map(function (r) { return r.map(function (c) { return typeof c === 'number' ? c : String(c).trim(); }); }), bad: 0 };
  }
  function cols(head, need) {
    var u = head.map(function (h) { return h.replace(/\s+/g, ' ').toUpperCase(); }), o = {}, miss = [];
    Object.keys(need).forEach(function (k) { o[k] = u.indexOf(need[k].replace(/^\?/, '')); if (o[k] < 0 && need[k][0] !== '?') miss.push(need[k]); });
    if (miss.length) throw new Error('This file does not have these columns: ' + miss.join(', ') + '. In Quanto, add them to the report and download it again.');
    return o;
  }
  function store(s) { s = String(s).toUpperCase(); return /MAIN/.test(s) ? 'Main shop' : /^\s*MPS\s*$/.test(s) ? 'MPS' : ''; }
  function iso(v) {
    if (typeof v === 'number' && v > 20000) { var d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10); }
    var m = String(v).match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/); if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
    m = String(v).match(/^\d{4}-\d\d-\d\d/); return m ? m[0] : '';
  }
  function byDays(n) { return n <= 60 ? '0-60' : n <= 90 ? '61-90' : n <= 120 ? '91-120' : n <= 180 ? '121-180' : '181+'; }
  // Quanto writes "60" for up to 60 days and "60 - 90" for a range.
  function bucket(age, section, wide) {
    var n = (String(age).match(/\d+/g) || []).map(Number);
    if (!n.length) return wide[section] ? '181+' : '';
    if (n.length === 1 && /[+>]|above|more|over/i.test(age)) return byDays(n[0] + 1);
    return byDays(n[n.length - 1]);
  }
  function num(v) { var x = typeof v === 'number' ? v : parseFloat(String(v).replace(/,/g, '')); return isFinite(x) ? x : 0; }
  // Old stock = a product that starts with the mark ("N -"), or a whole-store section such as OLD.
  function sales(t, month, wide, mark) {
    var flat = function (v) { return String(v).toUpperCase().replace(/\s+/g, ''); }; mark = flat(mark || '');
    var c = cols(t.head, { prod: 'PRODUCT', date: 'BILL DATE', loc: 'SALE LOCATION', man: 'SALES MAN', sec: 'SECTION', age: 'STOCK AGE RANGE', qty: 'QTY', val: 'VALUE', tax: 'TAXABLE' });
    var g = {}, stores = {}, other = 0, unknown = 0, first = '', last = '', lines = 0;
    t.rows.forEach(function (r) {
      var d = iso(r[c.date]); if (!d) return;
      if (d.slice(0, 7) !== month) { other++; return; }
      var s = store(r[c.loc]); if (!s) { unknown++; return; }
      var sec = String(r[c.sec]).toUpperCase(), isOld = wide[sec] || (mark && flat(r[c.prod]).indexOf(mark) === 0), k = [s, r[c.man], sec, isOld ? 'Old' : bucket(r[c.age], sec, wide)], j = k.join('|'), x = g[j] = g[j] || k.concat([0, 0, 0]);
      x[4] += num(r[c.qty]); x[5] += num(r[c.val]); x[6] += num(r[c.tax]);
      var z = stores[s] = stores[s] || { lines: 0, value: 0, noMan: 0 }; z.lines++; if (isOld) z.old = (z.old || 0) + 1; z.value += num(r[c.val]); if (!r[c.man]) z.noMan++;
      lines++; if (!first || d < first) first = d; if (d > last) last = d;
    });
    return { rows: Object.keys(g).map(function (k) { return g[k].map(function (v, i) { return i > 3 ? Math.round(v * 100) / 100 : v; }); }), stores: stores, other: other, unknown: unknown, bad: t.bad, first: first, last: last, lines: lines };
  }
  root.Quanto = { parseHtml: parseHtml, parseBook: parseBook, sales: sales, bucket: bucket };
  if (typeof module !== 'undefined') module.exports = root.Quanto;
})(typeof window !== 'undefined' ? window : {});
