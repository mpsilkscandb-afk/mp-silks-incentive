(function () {
'use strict';
var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var app = $('#app'), dlg = $('#dlg'), B = null, me = null, page = '', month = '', D = null, dirty = false, seq = 0;
var CHECKS = [['Product handling', 'Shown on a clean surface. No dragging, dropping or rough handling.'], ['Refolding and replacement', 'Refolded on proper creases and put back after each customer.'],
  ['Section arrangement', 'Arranged by category, colour, size and price.'], ['Cleanliness and display', 'Racks, counters, floor and mannequins are clean and tidy.'], ['Stock care and reporting', 'Price tags intact. Damaged or missing items reported the same day.']];
var PAGES = [['report', 'Incentive report', ['Admin', 'HR']], ['staff', 'Employee master', ['Admin', 'HR']], ['handling', 'Handling points', ['Admin', 'Manager']], ['attendance', 'Attendance', ['Admin', 'HR']], ['quanto', 'Quanto data', ['Admin', 'HR']],
  ['targets', 'Sales targets', ['Admin']], ['settings', 'Settings', ['Admin']]];

function h(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function n(v) { var x = parseFloat(String(v).replace(/,/g, '')); return isFinite(x) ? x : 0; }
function has(v) { return v !== '' && v !== null && v !== undefined; }
function inr(v) { return '₹' + Math.round(n(v)).toLocaleString('en-IN'); }
function q(v) { return n(v).toLocaleString('en-IN', { maximumFractionDigits: 2 }); }
function mName(m) { return new Date(m + '-01T00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); }
function dmy(d) { return d ? d.slice(0, 10).split('-').reverse().join('-') : ''; }
function thisMonth() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2); }
function opts(list, cur, first) { return (first !== undefined ? '<option value="">' + h(first) + '</option>' : '') + list.map(function (o) { var v = Array.isArray(o) ? o[0] : o, t = Array.isArray(o) ? o[1] : o; return '<option value="' + h(v) + '"' + (v === cur ? ' selected' : '') + '>' + h(t) + '</option>'; }).join(''); }
function toast(t, bad) { var e = $('#toast'); e.textContent = t; e.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toast.t); toast.t = setTimeout(function () { e.className = ''; }, bad ? 7000 : 3200); }
var store = { get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) {} } };
var token = store.get('mpi_t');

function api(action, data) {
  var body = Object.assign({ action: action, token: token }, data);
  return fetch(window.API_URL, { method: 'POST', body: JSON.stringify(body) }).then(function (r) { return r.json(); }, function () { throw new Error('Could not reach the Google Sheet. Check the internet and try again.'); })
    .then(function (r) {
      if (r.ok) return r.data;
      if (r.login) { token = null; store.set('mpi_t', null); dirty = false; if (dlg.open) dlg.close(); login(r.error); }
      throw new Error(r.error);
    });
}
function busy(btn, p) { // disables a button while saving and reports problems
  var t = btn && btn.textContent; if (btn) { btn.disabled = true; btn.textContent = 'Please wait…'; }
  return p.catch(function (e) { var x = dlg.open && $('.err', dlg); if (x) x.textContent = e.message; else toast(e.message, true); throw e; }).finally(function () { if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = t; } });
}
function quiet() {}
function dialog(html) { dlg.innerHTML = '<div class="dl">' + html + '</div>'; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
function ask(title, text, yes, fn, extra) {
  dialog('<h2>' + h(title) + '</h2><p>' + h(text) + '</p>' + (extra || '') + '<p class="err"></p><div class="end"><button class="btn" data-a="close">Cancel</button><button class="btn pri" id="yes">' + h(yes) + '</button></div>');
  $('#yes').onclick = function () { fn(this); };
}

/* ---------- login and frame ---------- */
function login(msg) {
  app.innerHTML = '<div class="login"><form><img src="img/mp-silks.png" alt="MP Silks"><div><h1>Sales incentive</h1><p class="mut">Main shop and MPS</p></div>' +
    '<label class="f">User name<input name="u" autocomplete="username" autocapitalize="none" required></label><label class="f">PIN<input name="p" type="password" inputmode="numeric" autocomplete="current-password" required></label>' +
    '<p class="err">' + h(window.API_URL ? msg || '' : 'The Google Sheet address is not set yet. Paste it in config.js.') + '</p><button class="btn pri">Log in</button></form></div>';
  $('form').onsubmit = function (e) {
    e.preventDefault(); var f = this, b = $('button', f); $('.err').textContent = '';
    b.disabled = true; b.textContent = 'Logging in…';
    api('login', { user: f.u.value, pin: f.p.value }).then(function (r) { token = r.token; store.set('mpi_t', token); return start(); })
      .catch(function (x) { var e2 = $('.err'); if (e2) e2.textContent = x.message; b.disabled = false; b.textContent = 'Log in'; });
  };
}
function start() {
  return api('boot').then(function (b) {
    B = b; me = b.me; month = store.get('mpi_m') || thisMonth();
    var mine = PAGES.filter(function (p) { return p[2].indexOf(me.Role) >= 0; });
    app.innerHTML = '<header class="top"><div class="bar"><img src="img/mp-silks.png" alt="MP Silks"><span class="sp"></span><span class="mut who">' + h(me.Name) + '</span><button class="btn sm" data-a="logout">Log out</button><img class="cb" src="img/cb.png" alt="Consulting &amp; Beyond"></div><nav aria-label="Pages">' +
      mine.map(function (p) { return '<button data-page="' + p[0] + '">' + p[1] + '</button>'; }).join('') + '</nav></header><main></main>';
    go(mine[0][0]);
  });
}
function go(p) {
  page = p; dirty = false; var id = ++seq;
  $$('nav button').forEach(function (b) { b.dataset.page === p ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  $('main').innerHTML = '<div class="busy">Loading…</div>';
  Promise.resolve().then(function () { return V[p].load ? V[p].load() : null; }).then(function (d) { if (id !== seq) return; D = d; V[p].draw(); window.scrollTo(0, 0); })
    .catch(function (e) { if (id === seq && $('main')) $('main').innerHTML = '<div class="note">' + h(e.message) + ' <button class="link" data-page="' + p + '">Try again</button></div>'; });
}
function leave(fn) { if (!dirty) return fn(); ask('Leave without saving?', 'You have changes on this page that are not saved.', 'Leave without saving', function () { dirty = false; dlg.close(); fn(); }); }
function head(title, sub, acts, noMonth) {
  return '<div class="head"><div><h1>' + h(title) + '</h1>' + (sub ? '<p class="mut">' + sub + '</p>' : '') + '</div><div class="acts">' + (noMonth ? '' : '<input type="month" class="month" aria-label="Month" value="' + month + '" min="2026-01">') + (acts || '') + '</div></div>';
}
function lockNote(s) { return s === 'Final' ? '<div class="note">' + h(mName(month)) + ' is final, so nothing here can be changed. An admin can reopen it from the Incentive report.</div>' : ''; }
function sectionNames(all) { return B.sections.filter(function (s) { return all || s.StoreWide !== 'Yes'; }).map(function (s) { return s.Section; }); }
function lib() { // the Excel library loads only when it is needed
  if (window.XLSX) return Promise.resolve();
  return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'lib/xlsx.full.min.js'; s.onload = ok; s.onerror = function () { no(new Error('The Excel part could not load. Refresh the page and try again.')); }; document.head.appendChild(s); });
}
function saveBook(rows, sheet, file, widths) { var ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = widths.map(function (w) { return { wch: w }; }); var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, sheet); XLSX.writeFile(wb, file); }

var V = {};

/* ---------- report ---------- */
var F = { store: '', who: 'yes', kind: '', text: '' };
function kindOf(r) { return r.boss ? 'boss' : r.status === 'Seasonal' ? 'season' : 'sales'; }
function pts(r) { return r.pts.map(function (v, i) { return '<td class="num">' + (r.max && !r.max[i] ? '<span class="mut">–</span>' : q(v) + (r.max ? '<span class="small mut"> /' + q(r.max[i]) + '</span>' : '')) + '</td>'; }).join('') + '<td class="num"><b>' + q(r.total) + '</b></td>'; }
V.report = {
  load: function () { return api('report', { month: month }); },
  draw: function () {
    this.ch = {};
    var el = D.rows.filter(function (r) { return r.eligible; }), wait = el.filter(function (r) { return r.pending.length; }), pay = el.reduce(function (a, r) { return a + r.payable; }, 0), cap = el.reduce(function (a, r) { return a + r.amount; }, 0), avg = el.length ? el.reduce(function (a, r) { return a + r.total; }, 0) / el.length : 0, fin = D.status === 'Final';
    var left = function (t) { return el.filter(function (r) { return r.pending.some(function (p) { return t.indexOf(p) >= 0; }); }).length; };
    var steps = [['Sales targets', ['Sales target'], 'targets'], ['Quanto sales', ['Quanto sales'], 'quanto'], ['Opening stock', ['Opening stock'], 'quanto'], ['Handling points', ['Handling points'], 'handling'], ['Attendance', ['Attendance'], 'attendance'], ['Employee master', ['Section not set', 'Quanto salesman code', 'Incentive amount'], 'staff']];
    $('main').innerHTML = head('Incentive report', fin ? 'Final. Approved by ' + h(D.by) + ' on ' + h(dmy(D.at)) : 'Not final yet', (fin ? '' : '<button class="btn pri float" data-a="partSave" id="partBtn" hidden>Save part-month amounts</button>') + '<button class="btn" data-a="xl">Excel</button><button class="btn" data-a="print">Print or PDF</button>' +
      (me.Role === 'Admin' ? (fin ? '<button class="btn" data-a="reopen">Reopen month</button>' : '<button class="btn pri" data-a="final">Make final</button>') : '')) +
      '<div class="card"><div class="sum"><div><span class="mut">To pay' + (wait.length && !fin ? ' so far' : '') + '</span><b>' + inr(pay) + '</b></div><div><span class="mut">Employees</span><b>' + el.length + '</b></div><div><span class="mut">Average points</span><b>' + q(Math.round(avg * 10) / 10) + '</b></div><div><span class="mut">Total incentive amount</span><b>' + inr(cap) + '</b></div><div><span class="mut">Details missing</span><b>' + wait.length + '</b></div></div>' +
      (fin ? '' : '<div class="steps">' + steps.map(function (s) { var k = left(s[1]), can = PAGES.some(function (p) { return p[0] === s[2] && p[2].indexOf(me.Role) >= 0; }); return '<button class="tag ' + (k ? 'wait' : 'ok') + '" ' + (can ? 'data-page="' + s[2] + '"' : 'disabled') + '>' + s[0] + ': ' + (k ? 'missing for ' + k : 'done') + '</button>'; }).join('') + '</div>') + '</div>' +
      (D.checks.length ? '<div class="note"><b>Please check</b><ul>' + D.checks.map(function (c) { return '<li>' + h(c) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<div class="filters"><select data-f="store" aria-label="Store">' + opts(B.stores, F.store, 'Both stores') + '</select><select data-f="kind" aria-label="Group">' + opts([['sales', 'Sales staff'], ['season', 'Seasonal staff'], ['boss', 'Managers and incharges']], F.kind, 'All groups') + '</select><select data-f="who" aria-label="Eligibility">' + opts([['yes', 'Eligible'], ['wait', 'Eligible, details missing'], ['no', 'Not eligible'], ['all', 'Everyone']], F.who) + '</select><input type="search" data-f="text" placeholder="Search name" aria-label="Search name" value="' + h(F.text) + '"></div><div id="list"></div><div class="print"></div>';
    this.list();
  },
  rows: function () { var t = F.text.toLowerCase(); return D.rows.filter(function (r) { return (!F.store || r.store === F.store) && (!F.kind || (kindOf(r) === F.kind && r.role !== 'Non sales')) && (F.who === 'all' || (F.who === 'yes' && r.eligible) || (F.who === 'no' && !r.eligible) || (F.who === 'wait' && r.eligible && r.pending.length)) && r.name.toLowerCase().indexOf(t) >= 0; }).sort(function (a, b) { return b.eligible - a.eligible || a.store.localeCompare(b.store) || a.section.localeCompare(b.section) || a.name.localeCompare(b.name); }); },
  list: function () {
    var R = this.rows();
    $('#list').innerHTML = !R.length ? '<div class="card empty">Nobody matches this filter.</div>' : '<div class="tw"><table class="stick"><thead><tr><th>Name</th><th>Section</th><th class="num">Sales</th><th class="num">Old stock</th><th class="num">Handling</th><th class="num">Attendance</th><th class="num">Points out of 100</th><th>Part month</th><th class="num">Incentive amount</th><th class="num">To pay</th><th>Status</th></tr></thead><tbody>' +
      R.map(function (r) {
        return '<tr class="go" data-row="' + r.id + '"><td><button class="link">' + h(r.name) + '</button><div class="small mut">' + h(r.store + (r.boss ? ', ' + r.role.toLowerCase() : r.status === 'Seasonal' ? ', seasonal' : '')) + '</div></td><td>' + h(r.section || '–') + '</td>' + (r.eligible ? pts(r) + V.report.money(r) : '<td colspan="8"></td>') +
          '<td>' + (!r.eligible ? '<span class="tag">' + h(r.reason) + '</span>' : r.pending.length ? '<span class="tag wait" title="' + h(r.pending.join(', ')) + '">Missing ' + r.pending.length + '</span>' : '<span class="tag ok">Complete</span>') + '</td></tr>';
      }).join('') + '<tr class="tot"><td colspan="8">Total, ' + R.length + ' employees</td><td class="num">' + inr(R.reduce(function (a, r) { return a + r.amount; }, 0)) + '</td><td class="num">' + inr(R.reduce(function (a, r) { return a + r.payable; }, 0)) + '</td><td></td></tr></tbody></table></div>';
  },
  now: function (r) { return this.ch[r.id] || { part: !!r.part, amount: r.part ? r.amount : '' }; },
  money: function (r) { // part-month switch, amount and pay
    var c = this.now(r), fin = D.status === 'Final', a = r.d.att, amt = c.part ? c.amount : r.part ? r.full : r.amount;
    return '<td>' + (fin ? (c.part ? 'Yes' : '–') : '<input type="checkbox" class="sw" data-part="' + r.id + '"' + (c.part ? ' checked' : '') + ' aria-label="' + h(r.name) + ' worked part of the month">') + '</td><td class="num">' +
      (c.part && !fin ? '<input class="n" type="number" min="0" step="any" placeholder="Enter ₹" data-pamt="' + r.id + '" aria-label="Part-month amount for ' + h(r.name) + '" value="' + h(c.amount) + '">' : n(amt) ? inr(amt) : '–') +
      (c.part ? '<div class="small mut">' + (has(r.full) ? 'Full ' + inr(r.full) : '') + (a ? (has(r.full) ? ', ' : '') + 'present ' + q(a.present) + ' of ' + q(a.working) : '') + '</div>' : '') + '</td><td class="num"><b data-pay="' + r.id + '">' + this.pay(r, amt) + '</b></td>';
  },
  pay: function (r, amt) { return !has(amt) || (!n(amt) && !r.part) ? '–' : inr(Math.round(r.total / 100 * n(amt) + 1e-9)); },
  edit: function (id, part, amount) {
    var r = D.rows.filter(function (x) { return x.id === id; })[0], wasPart = !!r.part;
    if (!part && !wasPart) delete this.ch[id]; else if (part && wasPart && n(amount) === r.amount && has(amount)) delete this.ch[id]; else this.ch[id] = { part: part, amount: amount };
    dirty = Object.keys(this.ch).length > 0; $('#partBtn').hidden = !dirty; return r;
  },
  savePart: function (btn) {
    var c = this.ch, ids = Object.keys(c), empty = ids.filter(function (id) { return c[id].part && !has(c[id].amount); });
    if (empty.length) { var e = $('[data-pamt="' + empty[0] + '"]'); toast('Enter the part-month amount for ' + D.rows.filter(function (r) { return r.id === empty[0]; })[0].name + '.', true); if (e) e.focus(); return; }
    busy(btn, api('partSave', { month: month, rows: ids.map(function (id) { return { id: id, part: c[id].part, amount: c[id].amount }; }) })).then(function (d) { var y = window.scrollY; D = d; dirty = false; V.report.draw(); window.scrollTo(0, y); toast('Part-month amounts saved'); }).catch(quiet);
  },
  unsaved: function () { if (dirty) toast('Save the part-month amounts first.', true); return dirty; },
  open: function (id) {
    var r = D.rows.filter(function (x) { return x.id === id; })[0], d = r.d;
    if (!r.eligible) return dialog('<h2>' + h(r.name) + '</h2><p class="mut">' + h(r.store) + '</p><p style="margin-top:12px">Not eligible this month: ' + h(r.reason.charAt(0).toLowerCase() + r.reason.slice(1)) + '.</p><div class="end"><button class="btn" data-a="close">Close</button></div>');
    var close = '<div class="end"><button class="btn" data-a="close">Close</button></div>', use = function (i) { return r.max && r.max[i] > 0; }, hd = function (i) { return '<h3><span>' + ['Sales target', 'Old stock', 'Handling', 'Attendance'][i] + '</span><span>' + q(r.pts[i]) + ' / ' + q(r.max[i]) + '</span></h3>'; }, a = d.att;
    var pay = '<p style="font-size:17px;margin-top:12px"><b>' + q(r.total) + ' points out of 100</b> = ' + q(r.total) + '% of ' + (r.amount || r.part ? inr(r.amount) + (r.part ? ' (part month' + (has(r.full) ? ', full amount ' + inr(r.full) : '') + ')' : '') + ' = <b>' + inr(r.payable) + '</b>' : 'the incentive amount, which is not entered yet') + '</p>';
    if (!r.max) return dialog('<h2>' + h(r.name) + '</h2>' + pay + '<p class="mut">The details were saved by an older version of the tool.</p>' + close);
    dialog('<h2>' + h(r.name) + '</h2><p class="mut">' + h(r.group + ', ' + r.store + (r.section ? ', ' + r.section : '')) + ', ' + h(mName(month)) + '</p>' + pay + (r.pending.length ? '<div class="note" style="margin:12px 0 0">Missing: ' + h(r.pending.join(', ')) + '. These count as 0 for now.</div>' : '') +
      (use(0) ? hd(0) + '<p>' + (d.mode === 'Individual' ? 'Own sales ' : 'Section sales ') + inr(d.sale) + ' against a target of ' + inr(d.target) + ' = ' + q(d.ach) + '%.' + (r.boss ? '' : d.mode === 'Individual' ? ' The section target is shared by ' + d.heads + ' sales staff.' : ' Everyone in the section gets the same points.') + '</p>' + (d.secs ? '<table><thead><tr><th>Section</th><th class="num">Target</th><th class="num">Sales</th><th class="num">Achieved</th></tr></thead><tbody>' + d.secs.map(function (x) { return '<tr><td>' + h(x.name) + '</td><td class="num">' + (x.target ? inr(x.target) : 'Not set') + '</td><td class="num">' + inr(x.sale) + '</td><td class="num">' + (x.target ? q(x.ach) + '%' : '–') + '</td></tr>'; }).join('') + '</tbody></table>' : '') : '') +
      (use(1) ? hd(1) + '<table><thead><tr><th>Stock age</th><th class="num">Opening</th><th class="num">Sold</th><th class="num">Moved</th><th class="num">Points</th></tr></thead><tbody>' + d.old.map(function (o) { return '<tr><td>' + o.age + ' days</td><td class="num">' + q(o.open) + '</td><td class="num">' + q(o.sold) + '</td><td class="num">' + (o.open ? q(o.move) + '%' : 'No stock') + '</td><td class="num">' + (o.open ? o.points + ' / ' + o.max : '–') + '</td></tr>'; }).join('') + '</tbody></table><p class="small mut" style="margin-top:6px">' + d.oldGot + ' of ' + d.oldOutOf + ' points, converted to ' + q(r.max[1]) + '.</p>' : '') +
      (use(2) ? hd(2) + (d.weeks.length ? d.weeks.map(function (s) { return '<p>' + (d.weeks.length > 1 ? h(s.section) + ': ' : '') + s.weeks.map(function (w) { return 'week ' + w.week + ' = ' + w.total; }).join(', ') + '. Average ' + q(s.avg) + ' out of 10.</p>'; }).join('') : '<p>No points given yet.</p>') : '') +
      (use(3) ? hd(3) + '<p>' + (a ? 'Present ' + a.present + ' of ' + a.working + ' days. ' + a.leave + ' leave, ' + a.free + ' of it free = ' + q(a.pc) + '%.' : 'Not entered yet.') + '</p>' : '') + close);
  },
  xl: function () {
    var R = this.rows();
    return lib().then(function () {
      saveBook([['MP Silks sales incentive', '', mName(month), D.status === 'Final' ? 'Final' : 'Not final'], [], ['Staff ID', 'Name', 'Store', 'Section', 'Group', 'Counted', 'Reason / missing', 'Sales points', 'Old stock points', 'Handling points', 'Attendance points', 'Points out of 100', 'Incentive amount', 'To pay', 'Part month']]
        .concat(R.map(function (r, i) { var k = i + 4; return [r.id, r.name, r.store, r.section, r.group || '', r.eligible ? 'Yes' : 'No', r.eligible ? r.pending.join(', ') : r.reason].concat(r.eligible ? r.pts.concat([{ t: 'n', f: 'SUM(H' + k + ':K' + k + ')', v: r.total }, r.amount, { t: 'n', f: 'ROUND(L' + k + '/100*M' + k + ',0)', v: r.payable }, r.part ? 'Yes' : '']) : []); }))
        .concat([['', 'Total', '', '', '', '', '', '', '', '', '', '', { t: 'n', f: 'SUM(M4:M' + (R.length + 3) + ')', v: R.reduce(function (a, r) { return a + r.amount; }, 0) }, { t: 'n', f: 'SUM(N4:N' + (R.length + 3) + ')', v: R.reduce(function (a, r) { return a + r.payable; }, 0) }]]), 'Incentive', 'MP Silks Incentive ' + month + '.xlsx', [9, 26, 11, 20, 16, 9, 34, 12, 15, 15, 17, 16, 17, 11, 11]);
    });
  },
  print: function () {
    var R = this.rows().filter(function (r) { return r.eligible; }), out = D.rows.filter(function (r) { return !r.eligible && r.role !== 'Non sales' && (!F.store || r.store === F.store); });
    $('.print').innerHTML = '<div class="ph"><img src="img/mp-silks.png" alt=""><div style="text-align:center"><h1>Sales incentive, ' + h(mName(month)) + '</h1><div>' + h(F.store || 'Main shop and MPS') + (D.status === 'Final' ? '' : ' (not final)') + '</div></div><img class="cb" src="img/cb.png" alt=""></div><table><thead><tr><th>No</th><th>Name</th><th>Store</th><th>Section</th><th class="num">Sales</th><th class="num">Old stock</th><th class="num">Handling</th><th class="num">Attendance</th><th class="num">Points out of 100</th><th class="num">Incentive amount</th><th class="num">To pay</th><th>Remark</th></tr></thead><tbody>' +
      R.map(function (r, i) { return '<tr><td>' + (i + 1) + '</td><td>' + h(r.name) + '</td><td class="nowrap">' + h(r.store) + '</td><td>' + h(r.section) + '</td>' + pts(r) + '<td class="num">' + (r.amount ? inr(r.amount) : '–') + '</td><td class="num"><b>' + (r.amount ? inr(r.payable) : '–') + '</b></td><td>' + [r.part ? 'Part month' : '', r.pending.length ? 'Missing: ' + h(r.pending.join(', ')) : ''].filter(Boolean).join('. ') + '</td></tr>'; }).join('') +
      '<tr><td colspan="9"><b>Total</b></td><td class="num"><b>' + inr(R.reduce(function (a, r) { return a + r.amount; }, 0)) + '</b></td><td class="num"><b>' + inr(R.reduce(function (a, r) { return a + r.payable; }, 0)) + '</b></td><td></td></tr></tbody></table>' +
      (out.length ? '<p style="margin-top:8px"><b>Not counted this month:</b> ' + out.map(function (r) { return h(r.name) + ' (' + h(r.reason.toLowerCase()) + ')'; }).join(', ') + '</p>' : '') + '<div class="sign"><span>HR</span><span>Store manager</span><span>Management</span></div>';
    setTimeout(function () { window.print(); }, 150);
  }
};

/* ---------- handling ---------- */
var week = 0;
function weekDates(w) { var last = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate(); return [(w - 1) * 7 + 1, w === 5 ? last : w * 7]; }
V.handling = {
  load: function () { return api('handlingGet', { month: month }); },
  draw: function () {
    if (!week) week = month === thisMonth() ? Math.min(5, Math.ceil(new Date().getDate() / 7)) : 1;
    var lock = D.status === 'Final', W = weekDates(5)[0] > weekDates(5)[1] ? [1, 2, 3, 4] : [1, 2, 3, 4, 5]; if (week > W.length) week = W.length;
    var G = D.groups.slice().sort(function (a, b) { return a.store.localeCompare(b.store) || a.section.localeCompare(b.section); });
    $('main').innerHTML = head('Handling points', 'Check each section once a week. Do not tell the time in advance.') + lockNote(D.status) + '<div class="weeks">' + W.map(function (w) { var d = weekDates(w); return '<button class="btn" data-week="' + w + '" aria-pressed="' + (w === week) + '">Week ' + w + '<small>' + d[0] + (d[1] > d[0] ? ' to ' + d[1] : '') + (w === 5 ? ', optional' : '') + '</small></button>'; }).join('') + '</div>' +
      (G.length ? '<div class="secs">' + G.map(function (g, i) {
        var all = D.rows.filter(function (r) { return r.Store === g.store && r.Section === g.section; }), r = all.filter(function (x) { return n(x.Week) === week; })[0], avg = all.length ? all.reduce(function (a, x) { return a + n(x.Total); }, 0) / all.length : 0;
        return '<div class="card"><div class="row"><div><h2>' + h(g.section) + '</h2><p class="small mut">' + h(g.store) + ', ' + g.staff.length + ' staff</p></div><span class="score">' + (r ? r.Total + '<span class="small mut"> /10</span>' : '<span class="tag wait">Not given</span>') + '</span></div><p class="small mut">' + (r && r.Reason ? h(r.Reason) : h(g.staff.join(', '))) + '</p><div class="row" style="margin-top:auto"><span class="small mut">' + (all.length ? 'Month average ' + q(avg) : 'No weeks given yet') + '</span>' + (lock ? '' : '<button class="btn sm' + (r ? '' : ' pri') + '" data-score="' + i + '">' + (r ? 'Edit' : 'Give points') + '</button>') + '</div></div>';
      }).join('') + '</div>' : '<div class="card empty">No section with sales staff is assigned to you for this month.</div>');
    this.G = G; var on = $('.weeks [aria-pressed=true]'), bar = $('.weeks'); if (on) bar.scrollLeft = on.offsetLeft - bar.offsetLeft - 60;
  },
  form: function (i) {
    var g = this.G[i], r = D.rows.filter(function (x) { return x.Store === g.store && x.Section === g.section && n(x.Week) === week; })[0];
    dialog('<form><h2>' + h(g.section) + ', week ' + week + '</h2><p class="mut">' + h(g.store) + '. The points go to all ' + g.staff.length + ' sales staff in this section.</p>' + CHECKS.map(function (c, k) {
      return '<div class="check" role="radiogroup" aria-label="' + h(c[0]) + '"><b>' + h(c[0]) + '</b><p class="small mut">' + h(c[1]) + '</p><div class="seg">' + [[2, 'Always done'], [1, 'Small lapses'], [0, 'Repeated lapses']].map(function (o) { return '<label><input type="radio" required name="c' + k + '" value="' + o[0] + '"' + (r && n(r['C' + (k + 1)]) === o[0] ? ' checked' : '') + '>' + o[0] + '<br><span class="small">' + o[1] + '</span></label>'; }).join('') + '</div></div>';
    }).join('') + '<label class="f" style="margin-top:14px">Reason for any points deducted<textarea name="reason" rows="2">' + h(r ? r.Reason : '') + '</textarea></label><p class="err"></p><div class="end"><button type="button" class="btn" data-a="close">Cancel</button><button class="btn pri">Save points</button></div></form>');
    $('form', dlg).onsubmit = function (e) {
      e.preventDefault(); var f = this;
      busy($('.pri', f), api('handlingSave', { month: month, store: g.store, section: g.section, week: week, points: CHECKS.map(function (c, k) { return n(f['c' + k].value); }), reason: f.reason.value })).then(function (row) {
        D.rows = D.rows.filter(function (x) { return !(x.Store === g.store && x.Section === g.section && n(x.Week) === week); }).concat([row]); dlg.close(); V.handling.draw(); toast('Points saved: ' + row.Total + ' out of 10');
      }).catch(quiet);
    };
  }
};

/* ---------- attendance ---------- */
V.attendance = {
  load: function () { return api('attendanceGet', { month: month }); },
  draw: function () {
    var lock = D.status === 'Final', dis = lock ? ' disabled' : '', free = B.settings['Free leaves'];
    D.rows.sort(function (a, b) { return a.store.localeCompare(b.store) || a.name.localeCompare(b.name); });
    $('main').innerHTML = head('Attendance', 'Employees whose attendance counts for points this month.', '<button class="btn" data-a="attX">Download Excel format</button>' + (lock ? '' : '<label class="btn">Upload filled Excel<input type="file" id="attF" accept=".xlsx,.xls" hidden></label><button class="btn pri" data-a="attSave">Save</button>')) + lockNote(D.status) +
      '<div class="note info"><b>Reminder: each person can take ' + h(free) + ' leaves a month without losing points.</b> Enter the real days present. The tool leaves out the first ' + h(free) + ' leaves by itself.</div>' +
      (lock ? '' : '<div class="filters"><input type="number" id="allW" min="1" max="31" step="0.5" placeholder="Working days" aria-label="Working days for everyone" style="width:140px!important"><button class="btn" data-a="attAll">Set for everyone</button></div>') +
      '<div class="tw"><table><thead><tr><th>Name</th><th>Section</th><th class="num">Working days</th><th class="num">Days present</th><th class="num">Leaves</th><th>Result</th></tr></thead><tbody>' + D.rows.map(function (r, i) {
        var inp = function (k, l) { return '<input class="n" type="number" inputmode="decimal" min="0" max="31" step="0.5" data-i="' + i + '" data-k="' + k + '" aria-label="' + h(l + ', ' + r.name) + '" value="' + h(r[k]) + '"' + dis + '>'; };
        return '<tr><td><b>' + h(r.name) + '</b><div class="small mut">' + h(r.store) + '</div></td><td>' + h(r.section || '–') + '</td><td class="num">' + inp('working', 'Working days') + '</td><td class="num">' + inp('present', 'Days present') + '</td><td class="num" data-l="' + i + '"></td><td data-s="' + i + '"></td></tr>';
      }).join('') + '</tbody></table></div>';
    D.rows.forEach(function (r, i) { V.attendance.line(i); });
  },
  line: function (i) {
    var r = D.rows[i], l = $('[data-l="' + i + '"]'), s = $('[data-s="' + i + '"]'), free = n(B.settings['Free leaves']);
    if (!has(r.working) || !has(r.present)) { l.textContent = ''; s.innerHTML = '<span class="tag wait">To fill</span>'; return; }
    var lv = n(r.working) - n(r.present); l.textContent = lv < 0 ? '' : q(lv);
    s.innerHTML = lv < 0 ? '<span class="tag bad">Present is more than working days</span>' : lv <= free ? '<span class="tag ok">Within ' + free + ' leaves</span>' : '<span class="tag bad">' + q(lv - free) + ' extra leave</span>';
  },
  X: function () {
    return lib().then(function () {
      saveBook([['MP Silks attendance, ' + mName(month)], ['Fill the working days and days present. Do not change the Staff ID.'], ['Each person can take ' + B.settings['Free leaves'] + ' leaves a month without losing points. Enter the real days present.'], ['Month', month], ['Staff ID', 'Name', 'Store', 'Section', 'Working days', 'Days present', 'Leaves (automatic)']]
        .concat(D.rows.map(function (r, i) { var k = 6 + i, full = has(r.working) && has(r.present); return [r.id, r.name, r.store, r.section, r.working, r.present, { t: full ? 'n' : 's', f: 'IF(OR(E' + k + '="",F' + k + '=""),"",E' + k + '-F' + k + ')', v: full ? r.working - r.present : '' }]; })), 'Attendance', 'MP Silks Attendance ' + month + '.xlsx', [10, 28, 12, 20, 14, 14, 18]);
    });
  },
  upload: function (file) {
    return lib().then(function () { return file.arrayBuffer(); }).then(function (b) {
      var wb = XLSX.read(b, { type: 'array' }), a = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }), hi = a.findIndex(function (r) { return String(r[0]).trim() === 'Staff ID'; });
      if (hi < 0) throw new Error('This is not the attendance format. Use "Download Excel format" and fill that file.');
      var m = a.slice(0, hi).filter(function (r) { return r[0] === 'Month'; })[0]; if (m && String(m[1]) !== month) throw new Error('This file is for ' + m[1] + ', but ' + mName(month) + ' is selected.');
      var H = a[hi].map(function (x) { return String(x).trim(); }), at = { working: H.indexOf('Working days'), present: H.indexOf('Days present') }, by = {}, done = 0, no = [];
      if (at.working < 0 || at.present < 0) throw new Error('The columns "Working days" and "Days present" are missing.');
      D.rows.forEach(function (r) { by[r.id] = r; });
      a.slice(hi + 1).forEach(function (x) { var id = String(x[0]).trim(); if (!id) return; var r = by[id]; if (!r) { no.push(x[1] || id); return; }
        ['working', 'present'].forEach(function (k) { if (has(x[at[k]])) r[k] = isFinite(x[at[k]]) ? Number(x[at[k]]) : ''; }); if (has(r.working) && has(r.present)) done++; });
      V.attendance.draw(); dirty = true; toast(done + ' employees filled from the file. Check, then press Save.' + (no.length ? ' Not in this month\'s list: ' + no.join(', ') : ''));
    });
  }
};

/* ---------- Quanto ---------- */
var found = null;
V.quanto = {
  load: function () { found = null; return api('dataGet', { month: month }); },
  draw: function () {
    var lock = D.status === 'Final', up = function (k) { return D.uploads.filter(function (u) { return u.Kind === k; }); };
    var line = function (k) { var u = up(k); return B.stores.map(function (s) { var x = u.filter(function (y) { return y.Store === s; })[0], t = D.sales[s]; return '<p style="margin-top:8px"><b>' + h(s) + '</b> ' + (x ? '<span class="tag ok">Saved</span><br><span class="small mut">' + (k === 'Sales' && t ? inr(t.value) + ' with GST, ' + inr(t.taxable) + ' without. ' + dmy(x.FirstDate) + ' to ' + dmy(x.LastDate) + '. ' : '') + 'By ' + h(x.By) + ', ' + h(dmy(x.At)) + '</span>' : '<span class="tag wait">Not saved</span>') + '</p>'; }).join(''); };
    var st = {}; D.stock.forEach(function (r) { st[r.Store + '|' + r.Section + '|' + r.Bucket] = r.Qty; });
    var used = {}; D.stock.forEach(function (r) { used[r.Store + '|' + r.Section] = 1; });
    $('main').innerHTML = head('Quanto data', 'Upload the files exactly as Quanto downloads them. One file can hold both stores.') + lockNote(D.status) + '<div class="two"><div class="card"><h2>1. Sales</h2><p class="small mut">Download on the calculation day, for the full month. Uploading again replaces the old figures.</p>' + line('Sales') + (lock ? '' : '<p style="margin-top:14px"><label class="btn pri">Choose sales file<input type="file" id="fs" accept=".xls,.xlsx,.html" hidden></label></p>') + '</div>' +
      '<div class="card"><h2>2. Opening stock</h2><p class="small mut">Download on the last night of the previous month, after closing. It shows how much old stock each section started with.</p>' + line('Opening stock') + (lock ? '' : '<p style="margin-top:14px"><label class="btn pri">Choose stock file<input type="file" id="fo" accept=".xls,.xlsx,.html" hidden></label></p>') + '</div></div>' +
      '<div class="card"><div class="row"><div><h2>Opening stock by age</h2><p class="small mut">Filled from the stock file. You can also type it. Shirting and suiting are in metres.</p></div>' + (lock ? '' : '<button class="btn pri" data-a="stSave">Save stock</button>') + '</div></div><div class="tw"><table><thead><tr><th>Section</th>' + B.buckets.map(function (b) { return '<th class="num">' + b + ' days</th>'; }).join('') + '</tr></thead><tbody>' +
      B.stores.map(function (s) { return '<tr class="tot"><td colspan="6">' + h(s) + '</td></tr>' + sectionNames(true).map(function (x) { return '<tr><td>' + h(x) + '</td>' + B.buckets.map(function (b) { var k = s + '|' + x + '|' + b; return '<td class="num"><input class="n" type="number" min="0" step="any" data-st="' + h(k) + '" aria-label="' + h(s + ', ' + x + ', ' + b + ' days') + '" value="' + h(has(st[k]) ? st[k] : '') + '"' + (lock ? ' disabled' : '') + '></td>'; }).join('') + '</tr>'; }).join(''); }).join('') + '</tbody></table></div>';
  },
  read: function (file) {
    return file.slice(0, 200).text().then(function (t) { return /^\s*</.test(t) ? file.text().then(function (s) { return Quanto.parseHtml(s); }) : lib().then(function () { return file.arrayBuffer(); }).then(function (b) { return Quanto.parseBook(b, XLSX); }); })
      .then(function (t) { if (!t || !t.rows.length) throw new Error('This does not look like a Quanto report. Upload the file exactly as Quanto downloads it.'); return t; });
  },
  maps: function () { var m = {}, w = {}; B.sections.forEach(function (s) { s.QuantoSections.split(',').forEach(function (x) { x = x.trim().toUpperCase(); if (x) { m[x] = s.Section; if (s.StoreWide === 'Yes') w[x] = 1; } }); }); return [m, w]; },
  sales: function (file) {
    dialog('<h2>Reading the file…</h2><p class="mut">A large file takes a few seconds.</p>');
    return new Promise(function (r) { setTimeout(r, 60); }).then(function () { return V.quanto.read(file); }).then(function (t) {
      var s = Quanto.sales(t, month, V.quanto.maps()[1]), S = Object.keys(s.stores); if (!S.length) throw new Error('This file has no bills for ' + mName(month) + '. Check the month at the top.');
      dialog('<h2>Save these sales?</h2><p class="mut">' + h(file.name) + ', ' + dmy(s.first) + ' to ' + dmy(s.last) + '</p><table><thead><tr><th>Store</th><th class="num">Bill lines</th><th class="num">Sales with GST</th><th class="num">No salesman</th></tr></thead><tbody>' + S.map(function (k) { var x = s.stores[k]; return '<tr><td>' + k + '</td><td class="num">' + q(x.lines) + '</td><td class="num">' + inr(x.value) + '</td><td class="num">' + Math.round(x.noMan / x.lines * 100) + '%</td></tr>'; }).join('') + '</tbody></table>' +
        (s.other ? '<p class="small" style="margin-top:8px">' + q(s.other) + ' lines from other months are left out.</p>' : '') + (s.bad + s.unknown ? '<p class="small" style="margin-top:8px">' + q(s.bad + s.unknown) + ' lines could not be read or have another location. They are left out.</p>' : '') + '<p class="small mut" style="margin-top:8px">Match the totals with Quanto before saving. Returns and exchanges are already deducted.</p><p class="err"></p><div class="end"><button class="btn" data-a="close">Cancel</button><button class="btn pri" id="yes">Save sales</button></div>');
      $('#yes').onclick = function () { busy(this, api('salesSave', { month: month, stores: S, rows: s.rows, file: file.name, first: s.first, last: s.last, lines: s.lines })).then(function (d) { D = d; dlg.close(); V.quanto.draw(); toast('Sales saved'); }).catch(quiet); };
    });
  },
  stock: function (file) {
    dialog('<h2>Reading the file…</h2>');
    return new Promise(function (r) { setTimeout(r, 60); }).then(function () { return V.quanto.read(file); }).then(function (t) {
      var m = V.quanto.maps(), s = Quanto.stock(t, month, m[0], m[1]), S = Object.keys(s.stores); if (!S.length) throw new Error('No Main shop or MPS stock was found in this file.');
      var tot = {}; s.rows.forEach(function (r) { tot[r[0]] = tot[r[0]] || {}; tot[r[0]][r[2]] = (tot[r[0]][r[2]] || 0) + r[3]; });
      dialog('<h2>Save this opening stock?</h2><p class="mut">' + h(file.name) + '. Age is counted on 1 ' + h(mName(month)) + '.</p><table><thead><tr><th>Store</th>' + B.buckets.map(function (b) { return '<th class="num">' + b + '</th>'; }).join('') + '</tr></thead><tbody>' + S.map(function (k) { return '<tr><td>' + k + '</td>' + B.buckets.map(function (b) { return '<td class="num">' + q(tot[k] && tot[k][b] || 0) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>' +
        (s.late > 0 ? '<div class="note" style="margin:12px 0 0">' + q(s.late) + ' units came in after the month started, so this file was downloaded late. Those are left out, but stock already sold this month is missing. The opening figures will be a little low.</div>' : '') + (s.noAge ? '<p class="small" style="margin-top:8px">' + q(s.noAge) + ' units have no purchase date and are left out.</p>' : '') + (s.unmapped.length ? '<p class="small" style="margin-top:8px">Not linked to a section: ' + h(s.unmapped.join(', ')) + '</p>' : '') +
        '<p class="err"></p><div class="end"><button class="btn" data-a="close">Cancel</button><button class="btn pri" id="yes">Save stock</button></div>');
      $('#yes').onclick = function () { busy(this, api('stockSave', { month: month, stores: S, rows: s.rows, file: file.name, lines: s.lines })).then(function (d) { D = d; dirty = false; dlg.close(); V.quanto.draw(); toast('Opening stock saved'); }).catch(quiet); };
    });
  },
  save: function (btn) {
    var rows = [], S = {}; $$('[data-st]').forEach(function (i) { if (n(i.value) > 0) { var k = i.dataset.st.split('|'); rows.push(k.concat([n(i.value)])); S[k[0]] = 1; } });
    D.stock.forEach(function (r) { S[r.Store] = 1; }); if (!Object.keys(S).length) return toast('Enter at least one quantity.', true);
    busy(btn, api('stockSave', { month: month, stores: Object.keys(S), rows: rows })).then(function (d) { D = d; dirty = false; V.quanto.draw(); toast('Opening stock saved'); }).catch(quiet);
  }
};

/* ---------- targets ---------- */
V.targets = {
  load: function () { return api('targetsGet', { month: month }); },
  draw: function (copy) {
    var lock = D.status === 'Final', get = function (L, s, x) { var r = L.filter(function (t) { return t.Store === s && t.Section === x; })[0]; return r ? r.Target : ''; };
    var on = B.stores.some(function (s) { return D.link[s].on; });
    $('main').innerHTML = head('Sales targets', 'One target per section, for the whole month.', lock ? '' : (D.prev.length && !on ? '<button class="btn" data-a="tgCopy">Copy from ' + h(mName(D.prevMonth)) + '</button>' : '') + '<button class="btn pri" data-a="tgSave">Save changes</button>') + lockNote(D.status) +
      B.stores.map(function (s) {
        var ind = B.settings['Sales mode ' + s] === 'Individual', L = D.link[s], got = Object.keys(L.values).length;
        return '<h2 style="margin:18px 0 2px">' + h(s) + ' ' + (L.on ? (L.error ? '<span class="tag bad">Link problem</span>' : got ? '<span class="tag ok">Linked to the target sheet</span>' : '<span class="tag wait">Linked, no targets for this month</span>') : '<span class="tag">Not linked</span>') + '</h2><p class="small mut" style="margin-bottom:8px">' + (ind ? 'Each person\'s target = section target ÷ sales staff in the section.' : 'Everyone in a section shares the section result.') + '</p>' +
          (L.error ? '<div class="note">' + h(L.error) + '</div>' : '') + (L.other.length ? '<div class="note">These target sheet names are not linked to any section, so they are left out: ' + h(L.other.join(', ')) + '. Add them in Settings, Sections.</div>' : '') +
          '<div class="tw"><table><thead><tr><th>Section</th><th class="num">Sales staff</th>' + (L.on ? '<th class="num">From target sheet</th>' : '') + '<th class="num">' + (L.on ? 'Change here (optional)' : 'Target (₹)') + '</th>' + (ind ? '<th class="num">Per person</th>' : '') + '<th class="num">Sales so far</th><th class="num">Achieved</th></tr></thead><tbody>' +
          sectionNames().filter(function (x) { return D.heads[s + '|' + x] || D.sales[s + '|' + x] || L.values[x] || has(get(D.now, s, x)); }).map(function (x) { var k = s + '|' + x, t = get(copy ? D.prev : D.now, s, x), sl = D.sales[k]; return '<tr><td>' + h(x) + '</td><td class="num">' + (D.heads[k] || 0) + '</td>' + (L.on ? '<td class="num">' + (L.values[x] ? inr(L.values[x]) : '–') + '</td>' : '') + '<td class="num"><input class="n" style="width:140px!important" type="number" min="0" step="1" data-tg="' + h(k) + '" data-link="' + (L.values[x] || 0) + '" aria-label="' + h(s + ', ' + x + ' target') + '" value="' + h(t) + '"' + (lock ? ' disabled' : '') + '></td>' + (ind ? '<td class="num" data-pp></td>' : '') + '<td class="num">' + (sl === undefined ? '–' : inr(sl)) + '</td><td class="num" data-ach></td></tr>'; }).join('') + '</tbody></table></div>';
      }).join('') + (on ? '<p class="small mut">Leave "Change here" empty to use the target sheet. A figure typed here is used instead.</p>' : '');
    $$('[data-tg]').forEach(V.targets.line); if (copy) dirty = true;
  },
  line: function (i) { var tr = i.closest('tr'), k = i.dataset.tg, t = n(i.value) || n(i.dataset.link), p = $('[data-pp]', tr); if (p) p.textContent = t && D.heads[k] ? inr(t / D.heads[k]) : '–'; $('[data-ach]', tr).textContent = t && D.sales[k] !== undefined ? q(Math.round(D.sales[k] / t * 1000) / 10) + '%' : '–'; },
  save: function (btn) { busy(btn, api('targetsSave', { month: month, rows: $$('[data-tg]').map(function (i) { var k = i.dataset.tg.split('|'); return { store: k[0], section: k[1], target: i.value }; }) })).then(function () { dirty = false; toast('Targets saved'); go('targets'); }).catch(quiet); }
};

/* ---------- employee master ---------- */
var SF = { store: '', kind: 'pay', text: '' };
V.staff = {
  load: function () { return api('staffGet'); },
  at: function (id) { var b = null; D.terms.forEach(function (t) { if (t.StaffId === id && t.FromMonth <= month && (!b || b.FromMonth < t.FromMonth)) b = t; }); return b || D.terms.filter(function (t) { return t.StaffId === id; })[0] || {}; },
  draw: function () {
    this.ch = {};
    $('main').innerHTML = head('Employee master', 'Type the monthly incentive amount. Changes apply from ' + h(mName(month)) + '.', '<button class="btn" data-a="stfNew">Add employee</button><button class="btn pri" data-a="mstSave" id="mstBtn">Save changes</button>') +
      '<div class="filters"><select data-sf="store" aria-label="Store">' + opts(B.stores, SF.store, 'Both stores') + '</select><select data-sf="kind" aria-label="Group">' + opts([['pay', 'All with incentive'], ['sales', 'Sales staff'], ['season', 'Seasonal staff'], ['boss', 'Managers and incharges'], ['check', 'Needs checking'], ['non', 'Non sales'], ['all', 'Everyone']], SF.kind) + '</select><input type="search" data-sf="text" placeholder="Search name" aria-label="Search name" value="' + h(SF.text) + '"></div><div id="list"></div>';
    this.list();
  },
  now: function (x) { return this.ch[x.s.StaffId] || { on: x.t.On !== 'No', incentive: has(x.t.Incentive) ? x.t.Incentive : '' }; },
  rows: function () {
    var t = SF.text.toLowerCase(), self = this;
    return D.staff.map(function (s) { return { s: s, t: self.at(s.StaffId) }; }).filter(function (x) {
      var boss = x.t.Role === 'Section incharge' || x.t.Role === 'Store manager', sales = x.t.Role === 'Sales', left = x.t.Status === 'Left', season = x.t.Status === 'Seasonal';
      var bad = /check|not found/i.test(x.s.Note) || ((sales || x.t.Role === 'Section incharge') && !x.t.Section) || !x.t.Role;
      return (!SF.store || x.t.Store === SF.store) && x.s.Name.toLowerCase().indexOf(t) >= 0 && (SF.kind === 'all' || (!left && ((SF.kind === 'pay' && (sales || boss)) || (SF.kind === 'sales' && sales && !season) || (SF.kind === 'season' && season) || (SF.kind === 'boss' && boss) || (SF.kind === 'check' && bad) || (SF.kind === 'non' && x.t.Role === 'Non sales'))));
    });
  },
  list: function () {
    var self = this, R = this.rows();
    $('#list').innerHTML = !R.length ? '<div class="card empty">Nobody matches this filter.</div>' : '<div class="acts" style="margin-bottom:10px"><button class="btn sm" data-bulk="1">Switch all on</button><button class="btn sm" data-bulk="">Switch all off</button><span class="small mut">For the names shown below</span></div><div class="tw"><table><thead><tr><th>On</th><th>Name</th><th class="num">Incentive a month (₹)</th><th>Section</th><th>Work</th><th>Type</th><th>Quanto code</th><th>Note</th></tr></thead><tbody>' + R.map(function (x) {
      var id = x.s.StaffId, c = self.now(x), can = x.t.Role !== 'Non sales';
      return '<tr class="go" data-staff="' + id + '"><td>' + (can ? '<input type="checkbox" class="sw" data-mon="' + id + '"' + (c.on ? ' checked' : '') + ' aria-label="' + h(x.s.Name) + ' gets incentive">' : '–') + '</td><td><button class="link">' + h(x.s.Name) + '</button><div class="small mut">' + h(x.t.Store) + '</div></td><td class="num">' + (can ? '<input class="n" type="number" min="0" step="any" data-minc="' + id + '" aria-label="Incentive for ' + h(x.s.Name) + '" value="' + h(c.incentive) + '">' : '–') + '</td><td>' + (x.t.Section ? h(x.t.Section) : x.t.Role === 'Store manager' ? 'Whole store' : x.t.Role === 'Sales' || x.t.Role === 'Section incharge' ? '<span class="tag wait">Not set</span>' : '–') + '</td><td>' + (x.t.Role ? h(x.t.Role) : '<span class="tag wait">Not set</span>') + '</td><td>' + h(x.t.Status) + '</td><td>' + h(x.s.QuantoCode || '–') + '</td><td class="small mut">' + h(x.s.Note) + '</td></tr>';
    }).join('') + '</tbody></table></div><p class="small mut">' + R.length + ' employees. Click a name to change the section, work or other details.</p>';
  },
  touch: function (id) { this.ch[id] = { on: $('[data-mon="' + id + '"]').checked, incentive: $('[data-minc="' + id + '"]').value }; dirty = true; $('#mstBtn').classList.add('float'); },
  save: function (btn) {
    var c = this.ch, ids = Object.keys(c); if (!ids.length) return toast('Nothing has changed.');
    busy(btn, api('masterSave', { month: month, rows: ids.map(function (id) { return { id: id, on: c[id].on, incentive: c[id].incentive }; }) })).then(function (d) { D = d; V.staff.ch = {}; dirty = false; $('#mstBtn').classList.remove('float'); V.staff.list(); toast('Saved for ' + ids.length + ' employees'); }).catch(quiet);
  },
  form: function (id) {
    if (Object.keys(this.ch).length) return toast('Save the changes in the list first.', true);
    var s = id ? D.staff.filter(function (x) { return x.StaffId === id; })[0] : {}, t = id ? this.at(id) : { Store: B.stores[0], Role: 'Sales', Status: 'Regular', PayType: 'Monthly' }, hist = D.terms.filter(function (x) { return x.StaffId === id; }).sort(function (a, b) { return a.FromMonth < b.FromMonth ? 1 : -1; });
    dialog('<form><h2>' + h(id ? s.Name : 'Add employee') + '</h2><p class="mut">Older months keep the old details.</p><div class="grid" style="margin-top:14px"><label class="f">Name<input name="Name" required value="' + h(s.Name) + '"></label><label class="f">Change applies from<input type="month" name="FromMonth" required value="' + month + '"></label><label class="f">Incentive a month (₹)<input name="Incentive" type="number" min="0" step="any" value="' + h(t.Incentive) + '"></label><label class="f">Gets incentive<select name="On">' + opts([['Yes', 'On'], ['No', 'Off']], t.On || 'Yes') + '</select></label><label class="f">Store<select name="Store">' + opts(B.stores, t.Store) + '</select></label><label class="f">Work<select name="Role">' + opts([['Sales', 'Sales staff'], 'Section incharge', 'Store manager', 'Non sales'], t.Role, 'Not set') + '</select></label><label class="f" id="oneSec">Section<select name="Section">' + opts(sectionNames(), t.Section, 'Not set') + '</select></label><label class="f">Type<select name="Status">' + opts(B.statuses, t.Status) + '</select></label><label class="f">Quanto salesman code<input name="QuantoCode" value="' + h(s.QuantoCode) + '" placeholder="EMP004"></label><label class="f">Attendo code<input name="AttendoCode" value="' + h(s.AttendoCode) + '"></label></div>' +
      '<div id="manySec" style="margin-top:14px"><p style="font-weight:600;font-size:13px">Sections under this incharge</p><div class="grid" style="gap:4px 14px">' + sectionNames().map(function (x) { return '<label><input type="checkbox" name="many" value="' + h(x) + '"' + ((t.Section || '').split(', ').indexOf(x) >= 0 ? ' checked' : '') + '> ' + h(x) + '</label>'; }).join('') + '</div></div>' +
      '<h3>Salary (for your record, not used in the points)</h3><div class="grid"><label class="f">Paid<select name="PayType">' + opts([['Monthly', 'Per month'], ['Daily', 'Per day'], ['Hourly', 'Per hour']], t.PayType) + '</select></label><label class="f">Normal pay (₹)<input name="Pay" type="number" min="0" step="any" value="' + h(t.Pay) + '"></label><label class="f">Season pay (₹)<input name="SeasonPay" type="number" min="0" step="any" value="' + h(t.SeasonPay) + '"></label></div><label class="f" style="margin-top:14px">Note<input name="Note" value="' + h(s.Note) + '"></label>' +
      (hist.length ? '<h3>History</h3><table><tbody>' + hist.map(function (x) { return '<tr><td>From ' + h(mName(x.FromMonth)) + '</td><td>' + h([x.Store, x.Section, x.Role, x.Status, x.On === 'No' ? 'Off' : ''].filter(Boolean).join(', ')) + '</td><td class="num">' + (has(x.Incentive) ? inr(x.Incentive) : '–') + '</td></tr>'; }).join('') + '</tbody></table>' : '') + '<p class="err"></p><div class="end"><button type="button" class="btn" data-a="close">Cancel</button><button class="btn pri">Save</button></div></form>');
    var sf = $('form', dlg), show = function () { $('#manySec').hidden = sf.Role.value !== 'Section incharge'; $('#oneSec').hidden = sf.Role.value !== 'Sales'; }; show(); sf.Role.onchange = show;
    sf.onsubmit = function (e) {
      e.preventDefault(); var f = this, o = {}; new FormData(f).forEach(function (v, k) { o[k] = v; });
      if (o.Role === 'Section incharge') o.Section = $$('[name=many]:checked', f).map(function (x) { return x.value; }).join(', '); else if (o.Role !== 'Sales') o.Section = '';
      busy($('.pri', f), api('staffSave', { staff: { StaffId: id, Name: o.Name, QuantoCode: o.QuantoCode, AttendoCode: o.AttendoCode, Note: o.Note }, terms: o })).then(function (d) { D = d; dlg.close(); V.staff.list(); toast('Saved'); }).catch(quiet);
    };
  }
};

/* ---------- settings ---------- */
var tab = 'criteria';
var LABEL = { 'Sales measure': 'Sales figure', 'Sales mode Main shop': 'Main shop sales points', 'Sales mode MPS': 'MPS sales points', 'Free leaves': 'Free leaves a month', 'Minimum sales percent': 'Minimum % of target for sales points', 'Share points of empty ages': 'Move points when an age group has no stock' };
var PICK = { 'Sales measure': [['Value', 'With GST'], ['Taxable', 'Without GST']], 'Sales mode Main shop': [['Section', 'By section'], ['Individual', 'By salesman']], 'Sales mode MPS': [['Section', 'By section'], ['Individual', 'By salesman']], 'Share points of empty ages': ['Yes', 'No'] };
var GROUPS = [['Sales', ['Sales mode Main shop', 'Sales mode MPS', 'Sales measure', 'Minimum sales percent']], ['Old stock', ['Old stock slabs', 'Old stock points 0-60', 'Old stock points 61-90', 'Old stock points 91-120', 'Old stock points 121-180', 'Old stock points 181+', 'Share points of empty ages']], ['Attendance', ['Free leaves', 'Attendance slabs']]];
var HINT = { 'Old stock slabs': 'Movement % where each level starts', 'Old stock points 0-60': 'Points at each of the 4 levels', 'Attendance slabs': 'Attendance % : points out of 10', 'Minimum sales percent': '0 = no minimum, as in the PDF' };
function sumRow(tr) { var t = Math.round($$('input', tr).reduce(function (a, i) { return a + n(i.value); }, 0) * 100) / 100; $('[data-sum]', tr).innerHTML = '<span class="tag ' + (t === 100 ? 'ok' : 'bad') + '">' + q(t) + '</span>'; }
V.settings = {
  load: function () { return Promise.all([api('usersGet'), api('logGet')]).then(function (r) { return { users: r[0], log: r[1] }; }); },
  draw: function () {
    var b = '';
    if (tab === 'criteria') b = '<div class="note info">Split the 100 points for each group. Each row must add up to 100. Enter 0 for anything that should not count.</div><form id="split"><div class="tw"><table><thead><tr><th>Group</th>' + B.parts.map(function (p) { return '<th class="num">' + h(p) + '</th>'; }).join('') + '<th class="num">Total</th></tr></thead><tbody>' + B.groups.map(function (g) { var v = B.settings['Split ' + g].split(','); return '<tr data-g="' + h(g) + '"><td><b>' + h(g) + '</b><div class="small mut">' + ({ 'Section incharge': 'Result of all their sections', 'Store manager': 'Result of the whole store' }[g] || 'Own or section result') + '</div></td>' + B.parts.map(function (p, i) { return '<td class="num"><input class="n" type="number" min="0" max="100" step="any" required aria-label="' + h(g + ', ' + p) + '" value="' + h(v[i].trim()) + '"></td>'; }).join('') + '<td class="num" data-sum></td></tr>'; }).join('') + '</tbody></table></div><button class="btn pri">Save criteria</button><p class="small mut" style="margin-top:8px">New criteria apply to every month that is not final.</p></form>';
    if (tab === 'rules') b = '<form id="rules">' + GROUPS.map(function (g) { return '<div class="card"><h2>' + g[0] + '</h2><div class="grid" style="margin-top:10px">' + g[1].map(function (k) { return '<label class="f">' + h(LABEL[k] || k) + (PICK[k] ? '<select name="' + h(k) + '">' + opts(PICK[k], B.settings[k]) + '</select>' : '<input name="' + h(k) + '" value="' + h(B.settings[k]) + '" required>') + (HINT[k] ? '<small>' + h(HINT[k]) + '</small>' : '') + '</label>'; }).join('') + '</div></div>'; }).join('') + '<button class="btn pri">Save rules</button><p class="small mut" style="margin-top:8px">New rules apply to every month that is not final.</p></form>';
    if (tab === 'sections') b = '<div class="note info">Link each section to the names Quanto uses, separated by commas. "Whole store" means every sales person in the store shares it, as for the OLD section.</div><div class="tw"><table><thead><tr><th style="min-width:180px">Section</th><th style="min-width:320px">Quanto sections</th><th>Shared by</th></tr></thead><tbody id="secs">' + B.sections.concat([{ Section: '', QuantoSections: '', StoreWide: 'No' }]).map(function (s) { return '<tr><td><input data-c="Section" aria-label="Section" placeholder="New section" value="' + h(s.Section) + '"' + (s.Section ? ' readonly' : '') + '></td><td><input data-c="QuantoSections" aria-label="Quanto sections" value="' + h(s.QuantoSections) + '"></td><td><select data-c="StoreWide" aria-label="Shared by">' + opts([['No', 'Section staff'], ['Yes', 'Whole store']], s.StoreWide) + '</select></td></tr>'; }).join('') + '</tbody></table></div><button class="btn pri" data-a="secSave">Save sections</button>';
    if (tab === 'users') b = '<div class="tw"><table><thead><tr><th>User name</th><th>Name</th><th>Can do</th><th>Sections</th><th></th></tr></thead><tbody>' + D.users.map(function (u, i) { return '<tr class="go" data-user="' + i + '"><td><button class="link">' + h(u.User) + '</button></td><td>' + h(u.Name) + '</td><td>' + h(u.Role) + '</td><td>' + (u.Role === 'Manager' ? h(u.Store + ': ' + (u.Sections.join(', ') || 'all sections')) : 'Both stores') + '</td><td>' + (u.Active === 'No' ? '<span class="tag bad">Stopped</span>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div><button class="btn pri" data-a="userNew">Add login</button><p class="small mut" style="margin-top:8px">Managers see only the handling points of their own sections. They never see incentive amounts.</p>';
    if (tab === 'log') b = '<div class="tw"><table><thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead><tbody>' + D.log.map(function (l) { return '<tr><td class="nowrap">' + h(l.At) + '</td><td>' + h(l.User) + '</td><td>' + h(l.Action) + '</td><td class="small">' + h(l.Detail) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    $('main').innerHTML = head('Settings', '', '', true) + '<div class="weeks">' + [['criteria', 'Criteria'], ['rules', 'Slabs and rules'], ['sections', 'Sections'], ['users', 'Logins'], ['log', 'Change history']].map(function (t) { return '<button class="btn" data-tab="' + t[0] + '" aria-pressed="' + (tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>' + b;
    if (tab === 'criteria') { $$('#split tr[data-g]').forEach(sumRow); $('#split').onsubmit = function (e) { e.preventDefault(); var o = {}; $$('tr[data-g]', this).forEach(function (tr) { o['Split ' + tr.dataset.g] = $$('input', tr).map(function (i) { return n(i.value); }).join(', '); }); busy($('.pri', this), api('settingsSave', { values: o })).then(function (s) { B.settings = s; dirty = false; toast('Criteria saved'); }).catch(quiet); }; }
    if (tab === 'rules') $('#rules').onsubmit = function (e) { e.preventDefault(); var o = {}; new FormData(this).forEach(function (v, k) { o[k] = v; }); busy($('.pri', this), api('settingsSave', { values: o })).then(function (s) { B.settings = s; dirty = false; toast('Rules saved'); }).catch(quiet); };
  },
  user: function (i) {
    var u = i === undefined ? { Role: 'Manager', Store: B.stores[0], Sections: [] } : D.users[i], isNew = i === undefined;
    dialog('<form><h2>' + (isNew ? 'Add login' : h(u.User)) + '</h2><div class="grid" style="margin-top:12px"><label class="f">User name<input name="User" required value="' + h(u.User) + '"' + (isNew ? '' : ' readonly') + ' autocapitalize="none"></label><label class="f">Name<input name="Name" required value="' + h(u.Name) + '"></label><label class="f">Can do<select name="Role">' + opts([['Manager', 'Manager: handling points'], ['HR', 'HR: attendance, staff, uploads'], ['Admin', 'Admin: everything']], u.Role) + '</select></label><label class="f">Login<select name="Active">' + opts([['Yes', 'Working'], ['No', 'Stopped']], u.Active || 'Yes') + '</select></label></div><div id="mgr" style="margin-top:14px"><label class="f">Store<select name="Store">' + opts(B.stores, u.Store) + '</select></label><p class="f" style="font-weight:600;font-size:13px;margin-top:12px">Sections <span class="mut">(none ticked = all)</span></p><div class="grid" style="gap:4px 14px">' + sectionNames().map(function (s) { return '<label><input type="checkbox" name="sec" value="' + h(s) + '"' + (u.Sections.indexOf(s) >= 0 ? ' checked' : '') + '> ' + h(s) + '</label>'; }).join('') + '</div></div>' + (isNew ? '' : '<p style="margin-top:14px"><label><input type="checkbox" name="pin"> Give a new PIN</label></p>') + '<p class="err"></p><div class="end"><button type="button" class="btn" data-a="close">Cancel</button><button class="btn pri">Save</button></div></form>');
    var f = $('form', dlg), show = function () { $('#mgr').hidden = f.Role.value !== 'Manager'; }; show(); f.Role.onchange = show;
    f.onsubmit = function (e) { e.preventDefault(); busy($('.pri', f), api('userSave', { newPin: f.pin && f.pin.checked, user: { User: f.User.value, Name: f.Name.value, Role: f.Role.value, Store: f.Store.value, Active: f.Active.value, Sections: $$('[name=sec]:checked', f).map(function (x) { return x.value; }) } })).then(function (r) { D.users = r.users; V.settings.draw(); if (r.pin) dialog('<h2>Login ready</h2><p>User name: <b>' + h(r.user) + '</b></p><p>PIN: <b style="font-size:22px">' + h(r.pin) + '</b></p><p class="mut" style="margin-top:8px">Note the PIN now. It is not shown again.</p><div class="end"><button class="btn pri" data-a="close">Done</button></div>'); else { dlg.close(); toast('Saved'); } }).catch(quiet); };
  }
};

/* ---------- clicks and typing ---------- */
var A = {
  close: function () { dlg.close(); },
  logout: function () { leave(function () { api('logout').catch(quiet); token = null; store.set('mpi_t', null); login(); }); },
  xl: function (b) { if (!V.report.unsaved()) busy(b, V.report.xl()).catch(quiet); }, print: function () { if (!V.report.unsaved()) V.report.print(); }, partSave: function (b) { V.report.savePart(b); },
  final: function () {
    if (V.report.unsaved()) return;
    var w = D.rows.filter(function (r) { return r.eligible && r.pending.length; }).length, pay = D.rows.reduce(function (a, r) { return a + r.payable; }, 0);
    ask('Make ' + mName(month) + ' final?', 'Total to pay is ' + inr(pay) + '. After this, nobody can change the month unless an admin reopens it.' + (w ? ' ' + w + ' employees still have missing details. Those parts will count as 0.' : ''), w ? 'Make final anyway' : 'Make final', function (b) { busy(b, api('finalise', { month: month, force: !!w })).then(function (d) { D = d; dlg.close(); V.report.draw(); toast(mName(month) + ' is final'); }).catch(quiet); });
  },
  reopen: function () { ask('Reopen ' + mName(month) + '?', 'The incentive will be calculated again with today\'s rules and data.', 'Reopen', function (b) { busy(b, api('reopen', { month: month, reason: $('#why').value })).then(function (d) { D = d; dlg.close(); V.report.draw(); }).catch(quiet); }, '<label class="f" style="margin-top:12px">Reason<input id="why"></label>'); },
  attX: function (b) { busy(b, V.attendance.X()).catch(quiet); },
  attAll: function () { var v = $('#allW').value; if (!v) return toast('Type the working days first.', true); D.rows.forEach(function (r) { r.working = n(v); }); V.attendance.draw(); dirty = true; },
  attSave: function (b) { busy(b, api('attendanceSave', { month: month, rows: D.rows.map(function (r) { return { id: r.id, working: r.working, present: r.present }; }) })).then(function () { dirty = false; toast('Attendance saved'); }).catch(quiet); },
  stSave: function (b) { V.quanto.save(b); }, tgCopy: function () { V.targets.draw(true); toast('Copied. Change what is needed, then save.'); }, tgSave: function (b) { V.targets.save(b); },
  stfNew: function () { V.staff.form(); }, mstSave: function (b) { V.staff.save(b); }, userNew: function () { V.settings.user(); },
  secSave: function (b) { busy(b, api('sectionsSave', { rows: $$('#secs tr').map(function (tr) { var o = {}; $$('[data-c]', tr).forEach(function (i) { o[i.dataset.c] = i.value; }); return o; }) })).then(function (s) { B.sections = s; dirty = false; V.settings.draw(); toast('Sections saved'); }).catch(quiet); }
};
document.addEventListener('click', function (e) {
  var t = e.target, b;
  if ((b = t.closest('[data-a]'))) return A[b.dataset.a](b);
  if ((b = t.closest('[data-page]'))) return leave(function () { go(b.dataset.page); });
  if ((b = t.closest('[data-week]'))) { week = n(b.dataset.week); return V.handling.draw(); }
  if ((b = t.closest('[data-score]'))) return V.handling.form(n(b.dataset.score));
  if ((b = t.closest('[data-tab]'))) return leave(function () { tab = b.dataset.tab; tab === 'log' || tab === 'users' ? go('settings') : V.settings.draw(); });
  if ((b = t.closest('[data-bulk]'))) return $$('[data-mon]').forEach(function (x) { if (x.checked !== !!b.dataset.bulk) { x.checked = !!b.dataset.bulk; V.staff.touch(x.dataset.mon); } });
  if (t.closest('[data-mon],[data-minc],[data-part],[data-pamt]')) return;
  if ((b = t.closest('[data-row]'))) return V.report.open(b.dataset.row);
  if ((b = t.closest('[data-staff]'))) return V.staff.form(b.dataset.staff);
  if ((b = t.closest('[data-user]'))) return V.settings.user(n(b.dataset.user));
});
document.addEventListener('input', function (e) {
  var t = e.target, d = t.dataset;
  if (d.f) { F[d.f] = t.value; return V.report.list(); }
  if (d.sf) { SF[d.sf] = t.value; return V.staff.list(); }
  if (d.k) { D.rows[d.i][d.k] = t.value; dirty = true; return V.attendance.line(d.i); }
  if (d.part) { V.report.edit(d.part, t.checked, ''); V.report.list(); var pi = $('[data-pamt="' + d.part + '"]') || $('[data-part="' + d.part + '"]'); if (pi) pi.focus(); return; }
  if (d.pamt) { var pr = V.report.edit(d.pamt, true, t.value); $('[data-pay="' + d.pamt + '"]').textContent = has(t.value) ? V.report.pay(Object.assign({}, pr, { part: true }), t.value) : '–'; return; }
  if (d.mon || d.minc) return V.staff.touch(d.mon || d.minc);
  if (t.closest('#split')) { dirty = true; return sumRow(t.closest('tr')); }
  if (d.tg) { dirty = true; return V.targets.line(t); }
  if (d.st || (d.c && page === 'settings') || t.closest('#rules')) dirty = true;
});
document.addEventListener('change', function (e) {
  var t = e.target, f = t.files && t.files[0];
  if (t.classList.contains('month')) { var v = t.value; if (!/^20\d\d-\d\d$/.test(v)) { t.value = month; return; } var old = month; if (dirty) t.value = old; return leave(function () { month = v; week = 0; store.set('mpi_m', month); go(page); }); }
  if (!f) return;
  var bad = function (x) { if (dlg.open) dlg.close(); toast(x.message, true); };
  if (t.id === 'attF') V.attendance.upload(f).catch(bad); if (t.id === 'fs') V.quanto.sales(f).catch(bad); if (t.id === 'fo') V.quanto.stock(f).catch(bad);
  t.value = '';
});
window.addEventListener('beforeunload', function (e) { if (dirty) e.preventDefault(); });

if (token && window.API_URL) { app.innerHTML = '<div class="busy">Loading…</div>'; start().catch(function (e) { if (!$('.login')) login(e.message); }); } else login();
})();
