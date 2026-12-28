(function () {
'use strict';
var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var app = $('#app'), dlg = $('#dlg'), B = null, me = null, page = '', month = '', D = null, dirty = false, seq = 0;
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
var STORE_LABEL = { 'Main shop': 'MP (Main shop)', 'MPS': 'MPS', 'Both': 'Both' };
function inStore(s, store) { return !store || !s.Stores || s.Stores === 'Both' || s.Stores === store; }
function sectionNames(all, store) { return B.sections.filter(function (s) { return (all || s.StoreWide !== 'Yes') && inStore(s, store); }).map(function (s) { return s.Section; }); }
function lib() { // the Excel library loads only when it is needed
  if (window.XLSX) return Promise.resolve();
  return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'lib/xlsx.full.min.js'; s.onload = ok; s.onerror = function () { no(new Error('The Excel part could not load. Refresh the page and try again.')); }; document.head.appendChild(s); });
}
function saveBook(rows, sheet, file, widths) { var ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = widths.map(function (w) { return { wch: w }; }); var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, sheet); XLSX.writeFile(wb, file); }

var V = {};

/* ---------- report ---------- */
var F = { store: '', sec: '', who: 'yes', kind: '', text: '' };
function parts(t) { return String(t || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean); }
function kindOf(r) { return r.boss ? 'boss' : r.status === 'Seasonal' ? 'season' : 'sales'; }
function pts(r) { return r.pts.map(function (v, i) { return '<td class="num">' + (r.max && !r.max[i] ? '<span class="mut">–</span>' : q(v) + (r.max ? '<span class="small mut"> /' + q(r.max[i]) + '</span>' : '')) + '</td>'; }).join('') + '<td class="num"><b>' + q(r.total) + '</b></td>'; }
V.report = {
  load: function () { return api('report', { month: month }); },
  draw: function () {
    this.ch = {};
    var el = D.rows.filter(function (r) { return r.eligible; }), wait = el.filter(function (r) { return r.pending.length; }), pay = el.reduce(function (a, r) { return a + r.payable; }, 0), cap = el.reduce(function (a, r) { return a + r.amount; }, 0), avg = el.length ? el.reduce(function (a, r) { return a + r.total; }, 0) / el.length : 0, fin = D.status === 'Final';
    var left = function (t) { return el.filter(function (r) { return r.pending.some(function (p) { return t.indexOf(p) >= 0; }); }).length; };
    var steps = [['Sales targets', ['Sales target'], 'targets'], ['Quanto sales', ['Quanto sales'], 'quanto'], ['Handling points', ['Handling points'], 'handling'], ['Attendance', ['Attendance', 'Part-month working days'], 'attendance'], ['Employee master', ['Section not set', 'Quanto salesman code', 'Individual target', 'Incentive amount'], 'staff']];
    if (!fin && left(['Part-month amount'])) steps.push(['Part-month amounts', ['Part-month amount'], 'report']);
    $('main').innerHTML = head('Incentive report', fin ? 'Final. Approved by ' + h(D.by) + ' on ' + h(dmy(D.at)) : 'Not final yet', (fin ? '' : '<button class="btn pri float" data-a="partSave" id="partBtn" hidden>Save part-month amounts</button>') + '<button class="btn" data-a="xl">Excel</button><button class="btn" data-a="print">Print or PDF</button>' +
      (me.Role === 'Admin' ? (fin ? '<button class="btn" data-a="reopen">Reopen month</button>' : '<button class="btn pri" data-a="final">Make final</button>') : '')) +
      '<div class="card"><div class="sum"><div><span class="mut">To pay' + (wait.length && !fin ? ' so far' : '') + '</span><b>' + inr(pay) + '</b></div><div><span class="mut">Employees</span><b>' + el.length + '</b></div><div><span class="mut">Average points</span><b>' + q(Math.round(avg * 10) / 10) + '</b></div><div><span class="mut">Total incentive amount</span><b>' + inr(cap) + '</b></div><div><span class="mut">Details missing</span><b>' + wait.length + '</b></div></div>' +
      (fin ? '' : '<div class="steps">' + steps.map(function (s) { var k = left(s[1]), can = PAGES.some(function (p) { return p[0] === s[2] && p[2].indexOf(me.Role) >= 0; }); return '<button class="tag ' + (k ? 'wait' : 'ok') + '" ' + (can ? 'data-page="' + s[2] + '"' : 'disabled') + '>' + s[0] + ': ' + (k ? 'missing for ' + k : 'done') + '</button>'; }).join('') + '</div>') + '</div>' +
      (D.checks.length ? '<div class="note"><b>Please check</b><ul>' + D.checks.map(function (c) { return '<li>' + h(c) + '</li>'; }).join('') + '</ul></div>' : '') +
      '<div class="filters"><select data-f="store" aria-label="Store">' + opts(B.stores, F.store, 'Both stores') + '</select><select data-f="sec" aria-label="Section">' + opts(sectionNames(), F.sec, 'All sections') + '</select><select data-f="kind" aria-label="Group">' + opts([['sales', 'Sales staff'], ['season', 'Seasonal staff'], ['boss', 'Managers and incharges']], F.kind, 'All groups') + '</select><select data-f="who" aria-label="Eligibility">' + opts([['yes', 'Eligible'], ['wait', 'Eligible, details missing'], ['no', 'Not eligible'], ['all', 'Everyone']], F.who) + '</select><input type="search" data-f="text" placeholder="Search name" aria-label="Search name" value="' + h(F.text) + '"></div><div id="list"></div><div class="print"></div>';
    this.list();
  },
  rows: function () { var t = F.text.toLowerCase(); return D.rows.filter(function (r) { return (!F.store || r.store === F.store) && (!F.sec || parts(r.section).indexOf(F.sec) >= 0) && (!F.kind || (kindOf(r) === F.kind && r.role !== 'Non sales')) && (F.who === 'all' || (F.who === 'yes' && r.eligible) || (F.who === 'no' && !r.eligible) || (F.who === 'wait' && r.eligible && r.pending.length)) && r.name.toLowerCase().indexOf(t) >= 0; }).sort(function (a, b) { return b.eligible - a.eligible || a.store.localeCompare(b.store) || a.section.localeCompare(b.section) || a.name.localeCompare(b.name); }); },
  list: function () {
    var R = this.rows();
    $('#list').innerHTML = !R.length ? '<div class="card empty">Nobody matches this filter.</div>' : '<div class="tw"><table class="stick"><thead><tr><th>Name</th><th>Section</th><th class="num">Sales</th><th class="num">Old stock</th><th class="num">Handling</th><th class="num">Attendance</th><th class="num">Points out of 100</th><th>Part month</th><th class="num">Incentive amount</th><th class="num">To pay</th><th>Status</th></tr></thead><tbody>' +
      R.map(function (r) {
        return '<tr class="go" data-row="' + r.id + '"><td><button class="link">' + h(r.name) + '</button><div class="small mut">' + h(r.store + (r.boss ? ', ' + r.role.toLowerCase() : r.status === 'Seasonal' ? ', seasonal' : '')) + '</div></td><td>' + h(r.section || '–') + '</td>' + (r.eligible ? pts(r) + V.report.money(r) : '<td colspan="8"></td>') +
          '<td>' + (!r.eligible ? '<span class="tag">' + h(r.reason) + '</span>' : r.pending.length ? '<span class="tag wait" title="' + h(r.pending.join(', ')) + '">Missing ' + r.pending.length + '</span>' : '<span class="tag ok">Complete</span>') + '</td></tr>';
      }).join('') + '<tr class="tot"><td colspan="8">Total, ' + R.length + ' employees</td><td class="num">' + inr(R.reduce(function (a, r) { return a + r.amount; }, 0)) + '</td><td class="num">' + inr(R.reduce(function (a, r) { return a + r.payable; }, 0)) + '</td><td></td></tr></tbody></table></div>';
  },
  now: function (r) { return this.ch[r.id] || { part: !!r.part, amount: r.part && !r.noAmount ? r.amount : '' }; },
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
      (use(0) ? hd(0) + '<p>' + (d.mode === 'Individual' ? 'Own sales ' : 'Section sales ') + inr(d.sale) + ' against a target of ' + inr(d.target) + ' = ' + q(d.ach) + '%.' + (r.boss ? '' : d.mode === 'Individual' ? ' Section target ' + inr(d.section) + ', shared by ' + d.heads + ' sales staff.' : ' Everyone in the section gets the same points.' + (d.own ? ' Individual target ' + inr(d.own) + '.' : '')) + '</p>' + (d.secs ? '<table><thead><tr><th>Section</th><th class="num">Target</th><th class="num">Sales</th><th class="num">Achieved</th></tr></thead><tbody>' + d.secs.map(function (x) { return '<tr><td>' + h(x.name) + '</td><td class="num">' + (x.target ? inr(x.target) : 'Not set') + '</td><td class="num">' + inr(x.sale) + '</td><td class="num">' + (x.target ? q(x.ach) + '%' : '–') + '</td></tr>'; }).join('') + '</tbody></table>' : '') : '') +
      (use(1) ? hd(1) + (d.old && d.old.pc !== undefined ? '<p>' + q(Math.round(d.old.old)) + ' old pieces out of ' + q(Math.round(d.old.sold)) + ' sold = ' + q(d.old.share) + '%. This earns ' + q(d.old.pc) + '% of the old stock points.</p>' : '<p>Saved by an older version of the tool.</p>') : '') +
      (use(2) ? hd(2) + (!d.hand ? '<p>Saved by an older version of the tool.</p>' : r.boss ? '<p>' + (d.hand.given ? 'Average of ' + d.hand.given + ' staff = ' + q(d.hand.avg) + ' out of 10.' : 'No points given yet.') + '</p>' : d.hand.weeks.length ? '<table><thead><tr><th>Week</th><th class="num">Points</th><th>Reason</th></tr></thead><tbody>' + d.hand.weeks.map(function (w) { return '<tr><td>Week ' + w.week + '</td><td class="num">' + w.total + ' / 10</td><td class="small">' + h(w.reason) + '</td></tr>'; }).join('') + '<tr class="tot"><td>Average</td><td class="num">' + q(d.hand.avg) + ' / 10</td><td></td></tr></tbody></table>' : '<p>No points given yet.</p>') : '') +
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
var HF = { store: '', sec: '' };
V.handling = {
  load: function () { return api('handlingGet', { month: month }); },
  weeks: function () { return weekDates(5)[0] > weekDates(5)[1] ? [1, 2, 3, 4] : [1, 2, 3, 4, 5]; },
  draw: function () {
    this.ch = {}; var W = this.weeks(); if (!week) week = month === thisMonth() ? Math.min(5, Math.ceil(new Date().getDate() / 7)) : 1; if (week > W.length) week = W.length;
    var stores = B.stores.filter(function (s) { return D.staff.some(function (x) { return x.store === s; }); });
    if (HF.store && stores.indexOf(HF.store) < 0) HF.store = ''; if (HF.sec && !D.staff.some(function (x) { return parts(x.section).indexOf(HF.sec) >= 0 && (!HF.store || x.store === HF.store); })) HF.sec = '';
    var secs = []; D.staff.forEach(function (x) { if (!HF.store || x.store === HF.store) parts(x.section).forEach(function (y) { if (secs.indexOf(y) < 0) secs.push(y); }); });
    $('main').innerHTML = head('Handling points', 'Give points to each person, once a week. The month score is the average of all the weeks.', D.status === 'Final' ? '' : '<button class="btn pri" data-a="hdSave" id="hdBtn">Save week ' + week + '</button>') + lockNote(D.status) +
      '<div class="weeks">' + W.map(function (w) { var d = weekDates(w), k = D.rows.filter(function (r) { return n(r.Week) === w; }).length; return '<button class="btn" data-week="' + w + '" aria-pressed="' + (w === week) + '">Week ' + w + '<small>' + d[0] + (d[1] > d[0] ? ' to ' + d[1] : '') + ', ' + k + ' of ' + D.staff.length + ' given</small></button>'; }).join('') + '</div>' +
      '<div class="filters">' + (stores.length > 1 ? '<select data-hf="store" aria-label="Store">' + opts(stores, HF.store, 'Both stores') + '</select>' : '') + '<select data-hf="sec" aria-label="Section">' + opts(secs.sort(), HF.sec, 'All sections') + '</select></div>' +
      '<div class="note info"><b>2</b> = always done, <b>1</b> = small lapses, <b>0</b> = repeated lapses.' + (B.needReason ? ' Below 10, write the reason.' : '') + ' What to check is explained in <button class="link" data-a="hdHelp">the five checks</button>.</div><div id="list"></div>';
    this.list(); var on = $('.weeks [aria-pressed=true]'), bar = $('.weeks'); if (on) bar.scrollLeft = on.offsetLeft - bar.offsetLeft - 60;
  },
  saved: function (id) { var r = D.rows.filter(function (x) { return x.StaffId === id && n(x.Week) === week; })[0]; return r ? { c: [1, 2, 3, 4, 5].map(function (i) { return n(r['C' + i]); }), reason: r.Reason } : { c: ['', '', '', '', ''], reason: '' }; },
  now: function (id) { return this.ch[id] || this.saved(id); },
  total: function (id) { var c = this.now(id).c; return c.every(has) ? c.reduce(function (a, b) { return a + b; }, 0) : ''; },
  list: function () {
    var self = this, lock = D.status === 'Final', G = {}, W = this.weeks();
    D.staff.filter(function (x) { return (!HF.store || x.store === HF.store) && (!HF.sec || parts(x.section).indexOf(HF.sec) >= 0); }).sort(function (a, b) { return a.store.localeCompare(b.store) || a.section.localeCompare(b.section) || a.name.localeCompare(b.name); }).forEach(function (x) { var k = x.store + '|' + x.section; (G[k] = G[k] || []).push(x); });
    $('#list').innerHTML = !D.staff.length ? '<div class="card empty">No sales staff is assigned to you for this month.</div>' : Object.keys(G).map(function (k) {
      var p = k.split('|');
      return '<div class="row" style="margin:18px 0 8px"><h2>' + h(p[1]) + ' <span class="small mut">' + h(p[0]) + ', ' + G[k].length + ' staff</span></h2>' + (lock ? '' : '<button class="btn sm" data-full="' + h(k) + '">Give 2 where empty</button>') + '</div><div class="tw"><table class="hand"><thead><tr><th>Name</th>' + B.checks.map(function (c) { return '<th title="' + h(c[1]) + '">' + h(c[0]) + '</th>'; }).join('') + '<th class="num">Week ' + week + '</th><th>Reason</th><th class="num">Month average</th></tr></thead><tbody>' + G[k].map(function (x) {
        var v = self.now(x.id), all = D.rows.filter(function (r) { return r.StaffId === x.id; }), avg = all.length ? all.reduce(function (a, r) { return a + n(r.Total); }, 0) / all.length : '';
        return '<tr data-hr="' + x.id + '"><td><b>' + h(x.name) + '</b>' + (x.seasonal ? '<div class="small mut">Seasonal</div>' : '') + '</td>' + B.checks.map(function (c, i) { return '<td data-l="' + h(c[0]) + '"><div class="tri" role="radiogroup" aria-label="' + h(c[0] + ', ' + x.name) + '">' + [2, 1, 0].map(function (o) { return '<label><input type="radio" name="h' + x.id + '_' + i + '" data-hc="' + x.id + '" data-i="' + i + '" value="' + o + '"' + (v.c[i] === o ? ' checked' : '') + (lock ? ' disabled' : '') + '>' + o + '</label>'; }).join('') + '</div></td>'; }).join('') +
          '<td class="num" data-l="Week ' + week + '"><b data-ht="' + x.id + '"></b></td><td data-l="Reason"><input class="why" data-hw="' + x.id + '" aria-label="Reason, ' + h(x.name) + '" value="' + h(v.reason) + '"' + (lock ? ' disabled' : '') + '></td><td class="num" data-l="Month average"><b>' + (avg === '' ? '–' : q(Math.round(avg * 100) / 100)) + '</b><div class="small mut nowrap">' + W.map(function (w) { var r = all.filter(function (y) { return n(y.Week) === w; })[0]; return r ? r.Total : '–'; }).join(' · ') + '</div></td></tr>';
      }).join('') + '</tbody></table></div>';
    }).join('');
    D.staff.forEach(function (x) { self.line(x.id); });
  },
  line: function (id) { var e = $('[data-ht="' + id + '"]'); if (!e) return; var t = this.total(id), w = $('[data-hw="' + id + '"]'); e.textContent = t === '' ? '–' : t + ' /10'; w.placeholder = B.needReason && t !== '' && t < 10 ? 'Reason needed' : ''; w.classList.toggle('need', !!(w.placeholder && !w.value.trim())); },
  edit: function (id, f) { var v = this.now(id); v = { c: v.c.slice(), reason: v.reason }; f(v); this.ch[id] = v; dirty = true; $('#hdBtn').classList.add('float'); this.line(id); },
  full: function (k) { var self = this, p = k.split('|'); D.staff.forEach(function (x) { if (x.store === p[0] && x.section === p[1] && self.now(x.id).c.some(function (c) { return !has(c); })) self.edit(x.id, function (v) { v.c = v.c.map(function (c) { return has(c) ? c : 2; }); }); }); this.list(); },
  save: function (btn) {
    var c = this.ch, ids = Object.keys(c), name = function (id) { return D.staff.filter(function (x) { return x.id === id; })[0].name; }; if (!ids.length) return toast('Nothing has changed.');
    for (var i = 0; i < ids.length; i++) {
      var v = c[ids[i]], t = this.total(ids[i]), e = $('[data-hr="' + ids[i] + '"]'), bad = t === '' ? 'Give all five checks for ' + name(ids[i]) + '.' : B.needReason && t < 10 && !v.reason.trim() ? 'Write the reason for ' + name(ids[i]) + '.' : '';
      if (bad) { toast(bad, true); if (e) { e.scrollIntoView({ block: 'center' }); (t === '' ? $('input', e) : $('.why', e)).focus({ preventScroll: true }); } return; }
    }
    busy(btn, api('handlingSave', { month: month, week: week, rows: ids.map(function (id) { return { id: id, points: c[id].c, reason: c[id].reason }; }) })).then(function (d) { var y = window.scrollY; D = d; dirty = false; V.handling.draw(); window.scrollTo(0, y); toast('Week ' + week + ' saved for ' + ids.length + ' staff'); }).catch(quiet);
  },
  help: function () { dialog('<h2>The five checks</h2><p class="mut">Each check gives 0, 1 or 2 points, so a week is out of 10.</p>' + B.checks.map(function (c) { return '<div class="check"><b>' + h(c[0]) + '</b><p class="small mut">' + h(c[1]) + '</p></div>'; }).join('') + '<div class="end"><button class="btn" data-a="close">Close</button></div>'); }
};

/* ---------- attendance ---------- */
V.attendance = {
  load: function () { return api('attendanceGet', { month: month }); },
  draw: function () {
    var lock = D.status === 'Final', dis = lock ? ' disabled' : '';
    D.rows.sort(function (a, b) { return a.store.localeCompare(b.store) || a.name.localeCompare(b.name); });
    $('main').innerHTML = head('Attendance', 'Employees whose attendance counts for points this month.', '<button class="btn" data-a="attX">Download Excel format</button>' + (lock ? '' : '<label class="btn">Upload filled Excel<input type="file" id="attF" accept=".xlsx,.xls" hidden></label><button class="btn pri" data-a="attSave" id="attBtn">Save</button>')) + lockNote(D.status) +
      '<div class="card mdays"><label class="f" for="allW">Working days in ' + h(mName(month)) + '</label><input type="number" id="allW" inputmode="decimal" min="1" max="31" step="0.5" value="' + h(D.monthDays) + '"' + dis + '><p class="small mut">This applies to everyone. Only for staff switched to <b>Part month</b>, enter their own total working days beside the name.</p></div>' +
      '<div class="note info"><b>Reminder:</b> paid leaves are taken out by the tool, using the number allowed for each person in the Employee master. Enter the real days present.</div>' +
      '<div class="tw"><table class="stick"><thead><tr><th>Name</th><th>Part month</th><th class="num">Working days</th><th class="num">Days present</th><th class="num">Paid leaves allowed</th><th class="num">Leaves taken</th><th>Result</th></tr></thead><tbody>' + D.rows.map(function (r, i) {
        var inp = function (k, l) { return '<input class="n" type="number" inputmode="decimal" min="0" max="31" step="0.5" data-i="' + i + '" data-k="' + k + '" aria-label="' + h(l + ', ' + r.name) + '" value="' + h(r[k]) + '"' + dis + '>'; };
        return '<tr><td><b>' + h(r.name) + '</b><div class="small mut">' + h(r.store + (r.section ? ', ' + r.section : '')) + '</div></td><td><input type="checkbox" class="sw" data-ap="' + i + '"' + (r.part ? ' checked' : '') + dis + ' aria-label="' + h(r.name) + ' worked part of the month"></td><td class="num">' + (r.part ? inp('working', 'Total working days') : '<span data-w></span>') + '</td><td class="num">' + inp('present', 'Days present') + '</td><td class="num">' + q(r.leaves) + '</td><td class="num" data-l="' + i + '"></td><td data-s="' + i + '"></td></tr>';
      }).join('') + '</tbody></table></div>';
    this.lines(); if (dirty && !lock) $('#attBtn').classList.add('float');
  },
  lines: function () { $$('[data-w]').forEach(function (e) { e.textContent = has(D.monthDays) ? q(D.monthDays) : '–'; }); D.rows.forEach(function (r, i) { V.attendance.line(i); }); },
  touch: function () { dirty = true; $('#attBtn').classList.add('float'); },
  line: function (i) {
    var r = D.rows[i], l = $('[data-l="' + i + '"]'), s = $('[data-s="' + i + '"]'), w = r.part ? r.working : D.monthDays;
    if (!has(w) || !has(r.present)) { l.textContent = ''; s.innerHTML = '<span class="tag wait">' + (!has(w) ? (r.part ? 'Enter their working days' : 'Working days missing') : 'Days present missing') + '</span>'; return; }
    var lv = n(w) - n(r.present); l.textContent = lv < 0 ? '' : q(lv);
    s.innerHTML = lv < 0 ? '<span class="tag bad">Present is more than working days</span>' : r.part && has(D.monthDays) && n(w) > n(D.monthDays) ? '<span class="tag bad">More than the month</span>' : lv <= r.leaves ? '<span class="tag ok">Within paid leaves</span>' : '<span class="tag bad">' + q(lv - r.leaves) + ' extra leave</span>';
  },
  part: function (i, on) { var r = D.rows[i]; r.part = on; r.working = ''; dirty = true; this.draw(); var e = $('[data-i="' + i + '"][data-k="' + (on ? 'working' : 'present') + '"]'); if (e) e.focus({ preventScroll: true }); },
  save: function (btn) {
    if (!has(D.monthDays) && D.rows.some(function (r) { return !r.part && has(r.present); })) { toast('Enter the working days of the month at the top.', true); $('#allW').focus(); return; }
    for (var i = 0; i < D.rows.length; i++) { var r = D.rows[i]; if (r.part && has(r.present) !== has(r.working)) { toast((has(r.working) ? 'Enter the days present for ' : 'Enter the total working days for ') + r.name + '.', true); $('[data-i="' + i + '"][data-k="' + (has(r.working) ? 'present' : 'working') + '"]').focus(); return; } }
    busy(btn, api('attendanceSave', { month: month, monthDays: D.monthDays, rows: D.rows.map(function (r) { return { id: r.id, part: r.part, working: r.working, present: r.present }; }) })).then(function (d) { var y = window.scrollY; D = d; dirty = false; V.attendance.draw(); window.scrollTo(0, y); toast('Attendance saved'); }).catch(quiet);
  },
  X: function () {
    return lib().then(function () {
      saveBook([['MP Silks attendance, ' + mName(month)], ['Fill the working days of the month in B5, then the days present. Do not change the Staff ID.'], ['Only for staff who worked part of the month: write Yes in "Part month" and their own total working days.'], ['Month', month], ['Working days in the month', has(D.monthDays) ? n(D.monthDays) : ''], ['Staff ID', 'Name', 'Store', 'Section', 'Paid leaves allowed', 'Part month (Yes)', 'Working days (part month only)', 'Days present', 'Leaves taken (automatic)']]
        .concat(D.rows.map(function (r, i) { var k = 7 + i, w = r.part ? r.working : D.monthDays, full = has(w) && has(r.present); return [r.id, r.name, r.store, r.section, r.leaves, r.part ? 'Yes' : '', r.part && has(r.working) ? n(r.working) : '', has(r.present) ? n(r.present) : '', { t: full ? 'n' : 's', f: 'IF(OR(H' + k + '="",IF(F' + k + '="Yes",G' + k + ',$B$5)=""),"",IF(F' + k + '="Yes",G' + k + ',$B$5)-H' + k + ')', v: full ? n(w) - n(r.present) : '' }]; })), 'Attendance', 'MP Silks Attendance ' + month + '.xlsx', [26, 28, 12, 30, 19, 16, 28, 14, 24]);
    });
  },
  upload: function (file) {
    return lib().then(function () { return file.arrayBuffer(); }).then(function (b) {
      var wb = XLSX.read(b, { type: 'array' }), a = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }), hi = a.findIndex(function (r) { return String(r[0]).trim() === 'Staff ID'; });
      if (hi < 0) throw new Error('This is not the attendance format. Use "Download Excel format" and fill that file.');
      var top = function (t) { return a.slice(0, hi).filter(function (r) { return String(r[0]).trim() === t; })[0]; }, m = top('Month'), wd = top('Working days in the month');
      if (m && String(m[1]) !== month) throw new Error('This file is for ' + m[1] + ', but ' + mName(month) + ' is selected.');
      var H = a[hi].map(function (x) { return String(x).trim(); }), at = { part: H.indexOf('Part month (Yes)'), working: H.indexOf('Working days (part month only)'), present: H.indexOf('Days present') }, by = {}, done = 0, no = [];
      if (!wd || at.part < 0 || at.working < 0 || at.present < 0) throw new Error('This is the old format. Download the Excel format again and fill that one.');
      var num = function (v) { return has(v) && isFinite(v) ? Number(v) : ''; };
      if (has(wd[1])) D.monthDays = num(wd[1]);
      D.rows.forEach(function (r) { by[r.id] = r; });
      a.slice(hi + 1).forEach(function (x) { var id = String(x[0]).trim(); if (!id) return; var r = by[id]; if (!r) { no.push(x[1] || id); return; }
        r.part = /^y/i.test(String(x[at.part]).trim()); r.working = r.part ? num(x[at.working]) : ''; if (has(x[at.present])) r.present = num(x[at.present]); if (has(r.present)) done++; });
      dirty = true; V.attendance.draw(); toast(done + ' employees filled from the file. Check, then press Save.' + (no.length ? ' Not in this month\'s list: ' + no.join(', ') : ''));
    });
  }
};

/* ---------- Quanto ---------- */
V.quanto = {
  load: function () { return api('dataGet', { month: month }); },
  draw: function () {
    var lock = D.status === 'Final', mk = B.settings['Old stock product mark'];
    var COL = [['BILL DATE', 'Picks the bills of the month'], ['SALE LOCATION', 'Main shop or MPS'], ['SALES MAN', 'Individual sales'], ['SECTION', 'Section sales'], ['PRODUCT', 'Finds old stock: names starting with "' + mk + '"'], ['STOCK AGE RANGE', 'Finds old stock by age'], ['Qty', 'Pieces sold'], ['Value', 'Sales with GST'], ['Taxable', 'Sales without GST']];
    var last = new Date(+month.slice(0, 4), +month.slice(5), 0).getDate(), mm = month.slice(5) + '-' + month.slice(0, 4);
    $('main').innerHTML = head('Quanto data', 'Only the sales report is needed. One file can hold both stores.') + lockNote(D.status) + '<div class="two"><div class="card"><h2>Sales file</h2><p class="small mut">Upload on the calculation day, for the full month. Uploading again replaces the old figures.</p>' +
      B.stores.map(function (s) { var x = D.uploads.filter(function (y) { return y.Store === s && y.Kind === 'Sales'; })[0], t = D.sales[s]; return '<p style="margin-top:10px"><b>' + h(s) + '</b> ' + (x ? '<span class="tag ok">Saved</span><br><span class="small mut">' + (t ? inr(t.value) + ' with GST, ' + inr(t.taxable) + ' without. ' : '') + dmy(x.FirstDate) + ' to ' + dmy(x.LastDate) + '. By ' + h(x.By) + ', ' + h(dmy(x.At)) + '</span>' : '<span class="tag wait">Not saved</span>') + '</p>'; }).join('') +
      (lock ? '' : '<p style="margin-top:16px"><label class="btn pri">Choose sales file<input type="file" id="fs" accept=".xls,.xlsx,.html" hidden></label></p>') + '</div>' +
      '<div class="card"><h2>How to take the report in Quanto</h2><ol class="how"><li>Log in to Quanto and open <b>360° Sales Analyzer</b> in the reports.</li><li>Set the dates: from <b>01-' + mm + '</b> to <b>' + last + '-' + mm + '</b>.</li><li>Keep both locations, <b>Main shop</b> and <b>MPS</b>.</li><li>Tick the columns listed below. Extra columns do no harm.</li><li>Run the report and download it to <b>Excel</b>.</li><li>Do not open, edit or save the file again. Upload it here as it is.</li></ol></div></div>' +
      '<h2 style="margin-bottom:8px">Columns needed in the report</h2><div class="tw"><table><thead><tr><th>Column heading in Quanto</th><th>Used for</th></tr></thead><tbody>' + COL.map(function (c) { return '<tr><td><b>' + c[0] + '</b></td><td>' + h(c[1]) + '</td></tr>'; }).join('') + '</tbody></table></div><p class="small mut">The headings must have these names. If one is missing, the tool tells you which.</p>';
  },
  read: function (file) {
    return file.slice(0, 200).text().then(function (t) { return /^\s*</.test(t) ? file.text().then(function (s) { return Quanto.parseHtml(s); }) : lib().then(function () { return file.arrayBuffer(); }).then(function (b) { return Quanto.parseBook(b, XLSX); }); })
      .then(function (t) { if (!t || !t.rows.length) throw new Error('This does not look like a Quanto report. Upload the file exactly as Quanto downloads it.'); return t; });
  },
  maps: function () { var m = {}, w = {}; B.sections.forEach(function (s) { s.QuantoSections.split(',').forEach(function (x) { x = x.trim().toUpperCase(); if (x) { m[x] = s.Section; if (s.StoreWide === 'Yes') w[x] = 1; } }); }); return [m, w]; },
  sales: function (file) {
    dialog('<h2>Reading the file…</h2><p class="mut">A large file takes a few seconds.</p>');
    return new Promise(function (r) { setTimeout(r, 60); }).then(function () { return V.quanto.read(file); }).then(function (t) {
      var s = Quanto.sales(t, month, V.quanto.maps()[1], B.settings['Old stock product mark']), S = Object.keys(s.stores); if (!S.length) throw new Error('This file has no bills for ' + mName(month) + '. Check the month at the top.');
      dialog('<h2>Save these sales?</h2><p class="mut">' + h(file.name) + ', ' + dmy(s.first) + ' to ' + dmy(s.last) + '</p><table><thead><tr><th>Store</th><th class="num">Bill lines</th><th class="num">Sales with GST</th><th class="num">Old stock lines</th><th class="num">No salesman</th></tr></thead><tbody>' + S.map(function (k) { var x = s.stores[k]; return '<tr><td>' + k + '</td><td class="num">' + q(x.lines) + '</td><td class="num">' + inr(x.value) + '</td><td class="num">' + Math.round((x.old || 0) / x.lines * 100) + '%</td><td class="num">' + Math.round(x.noMan / x.lines * 100) + '%</td></tr>'; }).join('') + '</tbody></table>' +
        (s.other ? '<p class="small" style="margin-top:8px">' + q(s.other) + ' lines from other months are left out.</p>' : '') + (s.bad + s.unknown ? '<p class="small" style="margin-top:8px">' + q(s.bad + s.unknown) + ' lines could not be read or have another location. They are left out.</p>' : '') + '<p class="small mut" style="margin-top:8px">Match the totals with Quanto before saving. Returns and exchanges are already deducted.</p><p class="err"></p><div class="end"><button class="btn" data-a="close">Cancel</button><button class="btn pri" id="yes">Save sales</button></div>');
      $('#yes').onclick = function () { busy(this, api('salesSave', { month: month, stores: S, rows: s.rows, file: file.name, first: s.first, last: s.last, lines: s.lines })).then(function (d) { D = d; dlg.close(); V.quanto.draw(); toast('Sales saved'); }).catch(quiet); };
    });
  }
};

/* ---------- targets ---------- */
V.targets = {
  load: function () { return api('targetsGet', { month: month }); },
  draw: function (copy) {
    var lock = D.status === 'Final', get = function (L, s, x) { var r = L.filter(function (t) { return t.Store === s && t.Section === x; })[0]; return r ? r.Target : ''; };
    var on = B.stores.some(function (s) { return D.link[s].on; });
    $('main').innerHTML = head('Sales targets', 'Every section is listed, with or without staff. One target per section, for the whole month.', lock ? '' : (D.prev.length && !on ? '<button class="btn" data-a="tgCopy">Copy from ' + h(mName(D.prevMonth)) + '</button>' : '') + '<button class="btn pri" data-a="tgSave">Save changes</button>') + lockNote(D.status) +
      B.stores.map(function (s) {
        var ind = B.settings['Sales mode ' + s] === 'Individual', L = D.link[s], got = Object.keys(L.values).length;
        return '<h2 style="margin:18px 0 2px">' + h(s) + ' ' + (L.on ? (L.error ? '<span class="tag bad">Link problem</span>' : got ? '<span class="tag ok">Linked to the target sheet</span>' : '<span class="tag wait">Linked, no targets for this month</span>') : '<span class="tag">Not linked</span>') + '</h2><p class="small mut" style="margin-bottom:8px">' + (ind ? 'Each section target is shared equally by its sales staff. Change one person\'s target in the Employee master.' : 'Everyone in a section shares the section result.') + '</p>' +
          (L.error ? '<div class="note">' + h(L.error) + '</div>' : '') + (L.other.length ? '<div class="note">These target sheet names are not linked to any section, so they are left out: ' + h(L.other.join(', ')) + '. Add them in Settings, Sections.</div>' : '') +
          '<div class="tw"><table><thead><tr><th>Section</th><th class="num">Sales staff</th>' + (L.on ? '<th class="num">From target sheet</th>' : '') + '<th class="num">' + (L.on ? 'Change here (optional)' : 'Target (₹)') + '</th>' + (ind ? '<th class="num">Equal share</th>' : '') + '<th class="num">Sales so far</th><th class="num">Achieved</th></tr></thead><tbody>' +
          B.sections.filter(function (z) { return inStore(z, s) || L.values[z.Section] || has(get(D.now, s, z.Section)); }).map(function (z) { return z.Section; }).map(function (x) { var k = s + '|' + x, t = get(copy ? D.prev : D.now, s, x), sl = D.sales[k]; var z = B.sections.filter(function (y) { return y.Section === x; })[0]; return '<tr><td><b>' + h(x) + '</b>' + (z.QuantoSections.toUpperCase() === x.toUpperCase() ? '' : '<div class="small mut">' + h(z.QuantoSections) + '</div>') + '</td><td class="num">' + (z.StoreWide === 'Yes' ? 'Whole store' : D.heads[k] || 0) + '</td>' + (L.on ? '<td class="num">' + (L.values[x] ? inr(L.values[x]) : '–') + '</td>' : '') + '<td class="num"><input class="n" style="width:140px!important" type="number" min="0" step="1" data-tg="' + h(k) + '" data-link="' + (L.values[x] || 0) + '" aria-label="' + h(s + ', ' + x + ' target') + '" value="' + h(t) + '"' + (lock ? ' disabled' : '') + '></td>' + (ind ? '<td class="num" data-pp></td>' : '') + '<td class="num">' + (sl === undefined ? '–' : inr(sl)) + '</td><td class="num" data-ach></td></tr>'; }).join('') + '<tr class="tot"><td>Total</td><td></td>' + (L.on ? '<td class="num">' + inr(Object.keys(L.values).reduce(function (a, x) { return a + L.values[x]; }, 0)) + '</td>' : '') + '<td colspan="' + (ind ? 4 : 3) + '"></td></tr></tbody></table></div>';
      }).join('') + (on ? '<p class="small mut">Leave "Change here" empty to use the target sheet. A figure typed here is used instead.</p>' : '');
    $$('[data-tg]').forEach(V.targets.line); if (copy) dirty = true;
  },
  line: function (i) { var tr = i.closest('tr'), k = i.dataset.tg, t = n(i.value) || n(i.dataset.link), p = $('[data-pp]', tr); if (p) p.textContent = t && D.heads[k] ? inr(t / D.heads[k]) : '–'; $('[data-ach]', tr).textContent = t && D.sales[k] !== undefined ? q(Math.round(D.sales[k] / t * 1000) / 10) + '%' : '–'; },
  save: function (btn) { busy(btn, api('targetsSave', { month: month, rows: $$('[data-tg]').map(function (i) { var k = i.dataset.tg.split('|'); return { store: k[0], section: k[1], target: i.value }; }) })).then(function () { dirty = false; toast('Targets saved'); go('targets'); }).catch(quiet); }
};

/* ---------- employee master ---------- */
var SF = { store: '', kind: 'pay', text: '' };
V.staff = {
  load: function () { return api('staffGet', { month: month }); },
  at: function (id) { var b = null; D.terms.forEach(function (t) { if (t.StaffId === id && t.FromMonth <= month && (!b || b.FromMonth < t.FromMonth)) b = t; }); return b || D.terms.filter(function (t) { return t.StaffId === id; })[0] || {}; },
  draw: function () {
    this.ch = {};
    $('main').innerHTML = head('Employee master', 'Changes apply from ' + h(mName(month)) + '. Individual targets are for this month only.', '<button class="btn" data-a="stfNew">Add employee</button><button class="btn pri" data-a="mstSave" id="mstBtn">Save changes</button>') +
      '<div class="filters"><select data-sf="store" aria-label="Store">' + opts(B.stores, SF.store, 'Both stores') + '</select><select data-sf="kind" aria-label="Group">' + opts([['pay', 'All with incentive'], ['sales', 'Sales staff'], ['season', 'Seasonal staff'], ['boss', 'Managers and incharges'], ['check', 'Needs checking'], ['non', 'Non sales'], ['all', 'Everyone']], SF.kind) + '</select><input type="search" data-sf="text" placeholder="Search name" aria-label="Search name" value="' + h(SF.text) + '"></div><div id="list"></div>';
    this.list();
  },
  now: function (x) { return this.ch[x.s.StaffId] || { on: x.t.On !== 'No', incentive: has(x.t.Incentive) ? x.t.Incentive : '', leaves: has(x.t.Leaves) ? x.t.Leaves : n(B.settings['Free leaves']), target: (D.targets[x.s.StaffId] || {}).typed || '' }; },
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
    var info = B.stores.filter(function (s) { return B.settings['Sales mode ' + s] === 'Section' && (!SF.store || SF.store === s); });
    $('#list').innerHTML = !R.length ? '<div class="card empty">Nobody matches this filter.</div>' : (info.length ? '<div class="note info">' + h(info.join(' and ')) + ': sales points use the section result, because Quanto has no salesman on those bills. The individual target is shown for guidance.</div>' : '') + '<div class="acts" style="margin-bottom:10px"><button class="btn sm" data-bulk="1">Switch all on</button><button class="btn sm" data-bulk="">Switch all off</button><span class="small mut">For the names shown below</span></div><div class="tw"><table class="stick"><thead><tr><th>Name</th><th>On</th><th>Section</th><th class="num">Section target</th><th class="num">Individual target (₹)</th><th class="num">Incentive a month (₹)</th><th class="num">Paid leaves a month</th><th>Quanto code</th><th>Note</th><th></th></tr></thead><tbody>' + R.map(function (x) {
      var id = x.s.StaffId, c = self.now(x), can = x.t.Role !== 'Non sales', g = D.targets[id] || {}, one = x.t.Role === 'Sales';
      return '<tr class="go" data-staff="' + id + '"><td><button class="link">' + h(x.s.Name) + '</button><div class="small mut">' + h([x.t.Store, x.t.Role === 'Sales' ? '' : (x.t.Role || 'work not set').toLowerCase(), x.t.Status === 'Regular' ? '' : x.t.Status.toLowerCase()].filter(Boolean).join(', ')) + '</div></td><td>' + (can ? '<input type="checkbox" class="sw" data-mon="' + id + '"' + (c.on ? ' checked' : '') + ' aria-label="' + h(x.s.Name) + ' gets incentive">' : '–') + '</td><td>' + (x.t.Section ? h(x.t.Section) : x.t.Role === 'Store manager' ? 'Whole store' : one || x.t.Role === 'Section incharge' ? '<span class="tag wait">Not set</span>' : '–') + '</td><td class="num">' + (g.section ? inr(g.section) : '–') + '</td><td class="num">' +
        (one && x.t.Section ? '<input class="n" style="width:112px!important" type="number" min="0" step="any" data-mtg="' + id + '" placeholder="' + (g.own ? Math.round(g.own) : '') + '" aria-label="Individual target for ' + h(x.s.Name) + '" value="' + h(c.target) + '"' + (D.status === 'Final' ? ' disabled' : '') + '><div class="small mut">' + (g.typed ? 'Set by you' : g.own ? 'Equal share' : '') + '</div>' : '–') + '</td><td class="num">' + (can ? '<input class="n" type="number" min="0" step="any" data-minc="' + id + '" aria-label="Incentive for ' + h(x.s.Name) + '" value="' + h(c.incentive) + '">' : '–') + '</td><td class="num">' + (can ? '<input class="n" style="width:70px!important" type="number" min="0" max="31" step="0.5" data-mlv="' + id + '" aria-label="Paid leaves for ' + h(x.s.Name) + '" value="' + h(c.leaves) + '">' : '–') + '</td><td>' + h(x.s.QuantoCode || '–') + '</td><td class="small mut">' + h(x.s.Note) + '</td><td><button class="btn sm del" data-del="' + id + '" aria-label="Delete ' + h(x.s.Name) + '">Delete</button></td></tr>';
    }).join('') + '</tbody></table></div><p class="small mut">' + R.length + ' employees. Click a name to change the section, work or other details. An empty individual target means an equal share of what is left of the section target.</p>';
  },
  touch: function (id) { var tg = $('[data-mtg="' + id + '"]'); this.ch[id] = { on: $('[data-mon="' + id + '"]').checked, incentive: $('[data-minc="' + id + '"]').value, leaves: $('[data-mlv="' + id + '"]').value, target: tg ? tg.value : '' }; dirty = true; $('#mstBtn').classList.add('float'); },
  save: function (btn) {
    var c = this.ch, ids = Object.keys(c); if (!ids.length) return toast('Nothing has changed.');
    var blank = ids.filter(function (id) { return !has(c[id].leaves); })[0]; if (blank) { toast('Enter the paid leaves for ' + D.staff.filter(function (x) { return x.StaffId === blank; })[0].Name + '. Use 0 for none.', true); var be = $('[data-mlv="' + blank + '"]'); if (be) be.focus(); return; }
    var was = function (id) { return V.staff.now.call({ ch: {} }, { s: { StaffId: id }, t: V.staff.at(id) }); };
    var rows = ids.filter(function (id) { var o = was(id); return o.on !== c[id].on || String(o.incentive) !== String(c[id].incentive) || String(o.leaves) !== String(c[id].leaves); }), tg = ids.filter(function (id) { return String(was(id).target) !== String(c[id].target); });
    busy(btn, api('masterSave', { month: month, rows: rows.map(function (id) { return { id: id, on: c[id].on, incentive: c[id].incentive, leaves: c[id].leaves }; }), targets: tg.map(function (id) { return { id: id, target: c[id].target }; }) })).then(function (d) { D = d; V.staff.ch = {}; dirty = false; $('#mstBtn').classList.remove('float'); V.staff.list(); toast('Saved for ' + ids.length + ' employees'); }).catch(quiet);
  },
  del: function (id) {
    if (Object.keys(this.ch).length) return toast('Save the changes in the list first.', true);
    var s = D.staff.filter(function (x) { return x.StaffId === id; })[0];
    ask('Delete ' + s.Name + '?', 'This removes the employee, with their attendance, handling points and targets, from every month that is not final. It cannot be undone. If the person is only away or has left, switch them off instead.', 'Delete employee', function (b) { busy(b, api('staffDelete', { id: id, month: month })).then(function (d) { D = d; dlg.close(); V.staff.list(); toast(s.Name + ' deleted'); }).catch(quiet); });
  },
  form: function (id) {
    if (Object.keys(this.ch).length) return toast('Save the changes in the list first.', true);
    var s = id ? D.staff.filter(function (x) { return x.StaffId === id; })[0] : {}, t = id ? this.at(id) : { Leaves: B.settings['Free leaves'] }, hist = D.terms.filter(function (x) { return x.StaffId === id; }).sort(function (a, b) { return a.FromMonth < b.FromMonth ? 1 : -1; });
    dialog('<form><h2>' + h(id ? s.Name : 'Add employee') + '</h2><p class="mut">' + (id ? 'Older months keep the old details.' : 'Fill every field. Only the note can be left empty.') + '</p><div class="grid" style="margin-top:14px"><label class="f">Name<input name="Name" required value="' + h(s.Name) + '"></label><label class="f">Change applies from<input type="month" name="FromMonth" required value="' + month + '"></label><label class="f">Store<select name="Store" required>' + opts(B.stores, t.Store, 'Choose') + '</select></label><label class="f">Work<select name="Role">' + opts([['Sales', 'Sales staff'], 'Section incharge', 'Store manager', 'Non sales'], t.Role, id ? 'Not set' : 'Choose') + '</select></label><label class="f">Type<select name="Status" required>' + opts(B.statuses, t.Status, 'Choose') + '</select></label><label class="f">Gets incentive<select name="On" required>' + opts([['Yes', 'On'], ['No', 'Off']], id ? t.On || 'Yes' : '', 'Choose') + '</select></label><label class="f">Incentive a month (₹)<input name="Incentive" type="number" min="0" step="any" value="' + h(t.Incentive) + '"></label><label class="f">Paid leaves a month<input name="Leaves" type="number" min="0" max="31" step="0.5" value="' + h(has(t.Leaves) ? t.Leaves : B.settings['Free leaves']) + '"></label><label class="f">Quanto salesman code<input name="QuantoCode" value="' + h(s.QuantoCode) + '" placeholder="EMP004"><small id="qHint"></small></label><label class="f">Attendo code<input name="AttendoCode" value="' + h(s.AttendoCode) + '"></label></div>' +
      '<div id="manySec" style="margin-top:14px"><p style="font-weight:600;font-size:13px">Sections <span class="mut">(tick one or more)</span></p><div class="grid" style="gap:4px 14px" id="manyList"></div></div>' +
      '<h3>Salary (for your record, not used in the points)</h3><div class="grid"><label class="f">Paid<select name="PayType" required>' + opts([['Monthly', 'Per month'], ['Daily', 'Per day'], ['Hourly', 'Per hour']], t.PayType, 'Choose') + '</select></label><label class="f">Normal pay (₹)<input name="Pay" type="number" min="0" step="any" value="' + h(t.Pay) + '"></label><label class="f">Season pay (₹)<input name="SeasonPay" type="number" min="0" step="any" value="' + h(t.SeasonPay) + '"><small>Only for seasonal staff</small></label></div><label class="f" style="margin-top:14px">Note <span class="mut">(can be left empty)</span><input name="Note" value="' + h(s.Note) + '"></label>' +
      (hist.length ? '<h3>History</h3><table><tbody>' + hist.map(function (x) { return '<tr><td>From ' + h(mName(x.FromMonth)) + '</td><td>' + h([x.Store, x.Section, x.Role, x.Status, x.On === 'No' ? 'Off' : ''].filter(Boolean).join(', ')) + '</td><td class="num">' + (has(x.Incentive) ? inr(x.Incentive) : '–') + '</td></tr>'; }).join('') + '</tbody></table>' : '') + '<p class="err"></p><div class="end">' + (id ? '<button type="button" class="btn del" data-del="' + id + '" style="margin-right:auto">Delete employee</button>' : '') + '<button type="button" class="btn" data-a="close">Cancel</button><button class="btn pri">Save</button></div></form>');
    var sf = $('form', dlg), fill = function () { var L = sf.Store.value ? sectionNames(false, sf.Store.value) : []; $('#manyList').innerHTML = !L.length ? '<span class="mut">Choose the store first.</span>' : L.map(function (x) { return '<label><input type="checkbox" name="many" value="' + h(x) + '"' + (parts(t.Section).indexOf(x) >= 0 ? ' checked' : '') + '> ' + h(x) + '</label>'; }).join(''); }; fill();
    var show = function () {
      var ro = sf.Role.value, pays = ro !== 'Non sales', code = ro === 'Sales' && B.settings['Sales mode ' + sf.Store.value] === 'Individual'; $('#manySec').hidden = ro !== 'Section incharge' && ro !== 'Sales';
      sf.Leaves.required = pays; $('#qHint').textContent = !sf.Store.value || !ro ? '' : code ? '' : 'Not needed here';
      if (!id) { sf.Role.required = sf.Pay.required = sf.AttendoCode.required = true; sf.Incentive.required = pays; sf.QuantoCode.required = code; sf.SeasonPay.required = sf.Status.value === 'Seasonal'; }
    }; show(); sf.Role.onchange = sf.Status.onchange = show; sf.Store.onchange = function () { fill(); show(); };
    sf.onsubmit = function (e) {
      e.preventDefault(); var f = this, o = {}; new FormData(f).forEach(function (v, k) { o[k] = v; });
      o.Section = o.Role === 'Section incharge' || o.Role === 'Sales' ? $$('[name=many]:checked', f).map(function (x) { return x.value; }).join(', ') : '';
      if (!id && !o.Section && (o.Role === 'Section incharge' || o.Role === 'Sales')) { $('.err', f).textContent = 'Tick at least one section.'; $('#manySec').scrollIntoView({ block: 'center' }); return; }
      busy($('.pri', f), api('staffSave', { staff: { StaffId: id, Name: o.Name, QuantoCode: o.QuantoCode, AttendoCode: o.AttendoCode, Note: o.Note }, terms: o, month: month })).then(function (d) { D = d; dlg.close(); V.staff.list(); toast('Saved'); }).catch(quiet);
    };
  }
};

/* ---------- settings ---------- */
var tab = 'criteria';
var LABEL = { 'Sales measure': 'Sales figure', 'Sales mode Main shop': 'Main shop sales points', 'Sales mode MPS': 'MPS sales points', 'Free leaves': 'Paid leaves for a new employee', 'Minimum sales percent': 'Minimum % of target for sales points', 'Old stock from days': 'Stock counts as old after', 'Old stock product mark': 'Old stock product names start with', 'Old stock scale': 'Old stock slabs', 'Handling reason needed': 'Reason needed when below 10' };
var PICK = { 'Sales measure': [['Value', 'With GST'], ['Taxable', 'Without GST']], 'Sales mode Main shop': [['Section', 'By section'], ['Individual', 'By salesman']], 'Sales mode MPS': [['Section', 'By section'], ['Individual', 'By salesman']], 'Old stock from days': [['61', '60 days'], ['91', '90 days'], ['121', '120 days'], ['181', '180 days']], 'Handling reason needed': ['Yes', 'No'] };
var GROUPS = [['Sales', ['Sales mode Main shop', 'Sales mode MPS', 'Sales measure', 'Minimum sales percent']], ['Old stock', ['Old stock scale', 'Old stock product mark', 'Old stock from days']], ['Handling points', ['Handling check 1', 'Handling check 2', 'Handling check 3', 'Handling check 4', 'Handling check 5', 'Handling reason needed']], ['Attendance', ['Free leaves', 'Attendance slabs']]];
var ABOUT = { 'Old stock': 'Taken from the sales file. Old pieces sold ÷ all pieces sold = old stock %. The slabs turn that % into points.', 'Handling points': 'Managers give points to each person once a week. Each of the 5 checks gives 2 (always done), 1 (small lapses) or 0 (repeated lapses), so a week is out of 10. The month score is the average of all the weeks given. How much it is worth out of 100 is set in Criteria.' };
var HINT = { 'Free leaves': 'Filled in when you add an employee. Change each person in the Employee master', 'Old stock scale': 'Old stock % : % of the points. 20:50 means 20% old stock earns half the points', 'Old stock product mark': 'Upload the sales file again after changing this', 'Handling check 1': 'Name: what to look for', 'Attendance slabs': 'Attendance % : points out of 10', 'Minimum sales percent': '0 = no minimum, as in the PDF' };
function sumRow(tr) { var t = Math.round($$('input', tr).reduce(function (a, i) { return a + n(i.value); }, 0) * 100) / 100; $('[data-sum]', tr).innerHTML = '<span class="tag ' + (t === 100 ? 'ok' : 'bad') + '">' + q(t) + '</span>'; }
V.settings = {
  load: function () { return Promise.all([api('usersGet'), api('logGet')]).then(function (r) { return { users: r[0], log: r[1] }; }); },
  draw: function () {
    var b = '';
    if (tab === 'criteria') b = '<div class="note info">Split the 100 points for each group. Each row must add up to 100. Enter 0 for anything that should not count.</div><form id="split"><div class="tw"><table><thead><tr><th>Group</th>' + B.parts.map(function (p) { return '<th class="num">' + h(p) + '</th>'; }).join('') + '<th class="num">Total</th></tr></thead><tbody>' + B.groups.map(function (g) { var v = B.settings['Split ' + g].split(','); return '<tr data-g="' + h(g) + '"><td><b>' + h(g) + '</b><div class="small mut">' + ({ 'Section incharge': 'Result of all their sections', 'Store manager': 'Result of the whole store' }[g] || 'Own or section result') + '</div></td>' + B.parts.map(function (p, i) { return '<td class="num"><input class="n" type="number" min="0" max="100" step="any" required aria-label="' + h(g + ', ' + p) + '" value="' + h(v[i].trim()) + '"></td>'; }).join('') + '<td class="num" data-sum></td></tr>'; }).join('') + '</tbody></table></div><button class="btn pri">Save criteria</button><p class="small mut" style="margin-top:8px">New criteria apply to every month that is not final.</p></form>';
    if (tab === 'rules') b = '<form id="rules">' + GROUPS.map(function (g) { return '<div class="card"><h2>' + g[0] + '</h2>' + (ABOUT[g[0]] ? '<p class="small mut">' + h(ABOUT[g[0]]) + '</p>' : '') + '<div class="grid" style="margin-top:10px">' + g[1].map(function (k) { return '<label class="f' + (/check/.test(k) ? ' full' : '') + '">' + h(LABEL[k] || k) + (PICK[k] ? '<select name="' + h(k) + '">' + opts(PICK[k], B.settings[k]) + '</select>' : '<input name="' + h(k) + '" value="' + h(B.settings[k]) + '" required>') + (HINT[k] ? '<small>' + h(HINT[k]) + '</small>' : '') + '</label>'; }).join('') + '</div></div>'; }).join('') + '<button class="btn pri">Save rules</button><p class="small mut" style="margin-top:8px">New rules apply to every month that is not final.</p></form>';
    if (tab === 'sections') b = '<div class="note info">"Belongs to" decides where a section shows: in the targets, the employee form and the logins of that store. Link each section to the names Quanto uses, separated by commas. "Whole store" means every sales person in the store shares it, as for the OLD section.</div><div class="tw"><table><thead><tr><th style="min-width:180px">Section</th><th style="min-width:160px">Belongs to</th><th style="min-width:320px">Quanto sections</th><th>Shared by</th></tr></thead><tbody id="secs">' + B.sections.concat([{ Section: '', Stores: 'Both', QuantoSections: '', StoreWide: 'No' }]).map(function (s) { return '<tr><td><input data-c="Section" aria-label="Section" placeholder="New section" value="' + h(s.Section) + '"' + (s.Section ? ' readonly' : '') + '></td><td><select data-c="Stores" aria-label="Belongs to">' + opts([['Main shop', 'MP (Main shop)'], ['MPS', 'MPS'], ['Both', 'Both stores']], s.Stores || 'Both') + '</select></td><td><input data-c="QuantoSections" aria-label="Quanto sections" value="' + h(s.QuantoSections) + '"></td><td><select data-c="StoreWide" aria-label="Shared by">' + opts([['No', 'Section staff'], ['Yes', 'Whole store']], s.StoreWide) + '</select></td></tr>'; }).join('') + '</tbody></table></div><button class="btn pri" data-a="secSave">Save sections</button>';
    if (tab === 'users') b = '<div class="tw"><table><thead><tr><th>User name</th><th>Name</th><th>Can do</th><th>Sections</th><th></th><th></th></tr></thead><tbody>' + D.users.map(function (u, i) { return '<tr class="go" data-user="' + i + '"><td><button class="link">' + h(u.User) + '</button></td><td>' + h(u.Name) + '</td><td>' + h(u.Role) + '</td><td>' + (u.Role === 'Manager' ? h(u.Store + ': ' + (u.Sections.join(', ') || 'all sections')) : 'Both stores') + '</td><td>' + (u.Active === 'No' ? '<span class="tag bad">Stopped</span>' : '') + '</td><td>' + (u.User === me.User ? '<span class="small mut">You</span>' : '<button class="btn sm del" data-udel="' + i + '" aria-label="Delete login ' + h(u.User) + '">Delete</button>') + '</td></tr>'; }).join('') + '</tbody></table></div><button class="btn pri" data-a="userNew">Add login</button><p class="small mut" style="margin-top:8px">Managers see only the handling points of their own sections. They never see incentive amounts.</p>';
    if (tab === 'log') b = '<div class="tw"><table><thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead><tbody>' + D.log.map(function (l) { return '<tr><td class="nowrap">' + h(l.At) + '</td><td>' + h(l.User) + '</td><td>' + h(l.Action) + '</td><td class="small">' + h(l.Detail) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    $('main').innerHTML = head('Settings', '', '', true) + '<div class="weeks">' + [['criteria', 'Criteria'], ['rules', 'Slabs and rules'], ['sections', 'Sections'], ['users', 'Logins'], ['log', 'Change history']].map(function (t) { return '<button class="btn" data-tab="' + t[0] + '" aria-pressed="' + (tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>' + b;
    if (tab === 'criteria') { $$('#split tr[data-g]').forEach(sumRow); $('#split').onsubmit = function (e) { e.preventDefault(); var o = {}; $$('tr[data-g]', this).forEach(function (tr) { o['Split ' + tr.dataset.g] = $$('input', tr).map(function (i) { return n(i.value); }).join(', '); }); busy($('.pri', this), api('settingsSave', { values: o })).then(function (s) { B.settings = s; dirty = false; toast('Criteria saved'); }).catch(quiet); }; }
    if (tab === 'rules') $('#rules').onsubmit = function (e) { e.preventDefault(); var o = {}; new FormData(this).forEach(function (v, k) { o[k] = v; }); busy($('.pri', this), api('settingsSave', { values: o })).then(function (s) { B.settings = s; return api('boot'); }).then(function (b) { B.checks = b.checks; B.needReason = b.needReason; dirty = false; toast('Rules saved'); }).catch(quiet); };
  },
  userDel: function (i) {
    var u = D.users[i];
    ask('Delete the login ' + u.User + '?', u.Name + ' will not be able to log in any more, starting now. The points and attendance they entered stay. To stop someone only for a while, open the login and choose Stopped.', 'Delete login', function (b) { busy(b, api('userDelete', { user: u.User })).then(function (d) { D.users = d; dlg.close(); V.settings.draw(); toast('Login ' + u.User + ' deleted'); }).catch(quiet); });
  },
  user: function (i) {
    var u = i === undefined ? { Role: 'Manager', Store: B.stores[0], Sections: [] } : D.users[i], isNew = i === undefined;
    dialog('<form><h2>' + (isNew ? 'Add login' : h(u.User)) + '</h2><div class="grid" style="margin-top:12px"><label class="f">User name<input name="User" required value="' + h(u.User) + '"' + (isNew ? '' : ' readonly') + ' autocapitalize="none"></label><label class="f">Name<input name="Name" required value="' + h(u.Name) + '"></label><label class="f">Can do<select name="Role">' + opts([['Manager', 'Manager: handling points'], ['HR', 'HR: attendance, staff, uploads'], ['Admin', 'Admin: everything']], u.Role) + '</select></label><label class="f">Login<select name="Active">' + opts([['Yes', 'Working'], ['No', 'Stopped']], u.Active || 'Yes') + '</select></label></div><div id="mgr" style="margin-top:14px"><label class="f">Store<select name="Store">' + opts(B.stores.map(function (x) { return [x, STORE_LABEL[x]]; }), u.Store) + '</select></label><p class="f" style="font-weight:600;font-size:13px;margin-top:12px">Sections <span class="mut">(none ticked = all)</span></p><div class="grid" style="gap:4px 14px" id="secList"></div></div>' + (isNew ? '' : '<p style="margin-top:14px"><label><input type="checkbox" name="pin"> Give a new PIN</label></p>') + '<p class="err"></p><div class="end"><button type="button" class="btn" data-a="close">Cancel</button><button class="btn pri">Save</button></div></form>');
    var f = $('form', dlg), show = function () { $('#mgr').hidden = f.Role.value !== 'Manager'; }, fill = function () { $('#secList').innerHTML = sectionNames(false, f.Store.value).map(function (s) { return '<label><input type="checkbox" name="sec" value="' + h(s) + '"' + (u.Sections.indexOf(s) >= 0 ? ' checked' : '') + '> ' + h(s) + '</label>'; }).join(''); }; fill(); f.Store.onchange = fill; show(); f.Role.onchange = show;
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
  attSave: function (b) { V.attendance.save(b); },
  hdSave: function (b) { V.handling.save(b); }, hdHelp: function () { V.handling.help(); }, tgCopy: function () { V.targets.draw(true); toast('Copied. Change what is needed, then save.'); }, tgSave: function (b) { V.targets.save(b); },
  stfNew: function () { V.staff.form(); }, mstSave: function (b) { V.staff.save(b); }, userNew: function () { V.settings.user(); },
  secSave: function (b) { busy(b, api('sectionsSave', { rows: $$('#secs tr').map(function (tr) { var o = {}; $$('[data-c]', tr).forEach(function (i) { o[i.dataset.c] = i.value; }); return o; }) })).then(function (s) { B.sections = s; dirty = false; V.settings.draw(); toast('Sections saved'); }).catch(quiet); }
};
document.addEventListener('click', function (e) {
  var t = e.target, b;
  if ((b = t.closest('[data-a]'))) return A[b.dataset.a](b);
  if ((b = t.closest('[data-page]'))) return leave(function () { go(b.dataset.page); });
  if ((b = t.closest('[data-week]'))) return leave(function () { week = n(b.dataset.week); V.handling.draw(); });
  if ((b = t.closest('[data-full]'))) return V.handling.full(b.dataset.full);
  if ((b = t.closest('[data-del]'))) return V.staff.del(b.dataset.del);
  if ((b = t.closest('[data-tab]'))) return leave(function () { tab = b.dataset.tab; tab === 'log' || tab === 'users' ? go('settings') : V.settings.draw(); });
  if ((b = t.closest('[data-bulk]'))) return $$('[data-mon]').forEach(function (x) { if (x.checked !== !!b.dataset.bulk) { x.checked = !!b.dataset.bulk; V.staff.touch(x.dataset.mon); } });
  if (t.closest('[data-mon],[data-minc],[data-mtg],[data-mlv],[data-part],[data-pamt]')) return;
  if ((b = t.closest('[data-row]'))) return V.report.open(b.dataset.row);
  if ((b = t.closest('[data-staff]'))) return V.staff.form(b.dataset.staff);
  if ((b = t.closest('[data-udel]'))) return V.settings.userDel(n(b.dataset.udel));
  if ((b = t.closest('[data-user]'))) return V.settings.user(n(b.dataset.user));
});
document.addEventListener('input', function (e) {
  var t = e.target, d = t.dataset;
  if (d.f) { F[d.f] = t.value; return V.report.list(); }
  if (d.sf) { SF[d.sf] = t.value; return V.staff.list(); }
  if (t.id === 'allW') { D.monthDays = t.value; V.attendance.touch(); return V.attendance.lines(); }
  if (d.ap) return V.attendance.part(n(d.ap), t.checked);
  if (d.k) { D.rows[d.i][d.k] = t.value; V.attendance.touch(); return V.attendance.line(d.i); }
  if (d.part) { V.report.edit(d.part, t.checked, ''); V.report.list(); var pi = $('[data-pamt="' + d.part + '"]') || $('[data-part="' + d.part + '"]'); if (pi) pi.focus(); return; }
  if (d.pamt) { var pr = V.report.edit(d.pamt, true, t.value); $('[data-pay="' + d.pamt + '"]').textContent = has(t.value) ? V.report.pay(Object.assign({}, pr, { part: true }), t.value) : '–'; return; }
  if (d.mon || d.minc || d.mtg || d.mlv) return V.staff.touch(d.mon || d.minc || d.mtg || d.mlv);
  if (d.hc) return V.handling.edit(d.hc, function (v) { v.c[d.i] = n(t.value); });
  if (d.hw) return V.handling.edit(d.hw, function (v) { v.reason = t.value; });
  if (d.hf) { var hv = t.value; if (dirty) t.value = HF[d.hf]; return leave(function () { HF[d.hf] = hv; if (d.hf === 'store') HF.sec = ''; V.handling.draw(); }); }
  if (t.closest('#split')) { dirty = true; return sumRow(t.closest('tr')); }
  if (d.tg) { dirty = true; return V.targets.line(t); }
  if ((d.c && page === 'settings') || t.closest('#rules')) dirty = true;
});
document.addEventListener('change', function (e) {
  var t = e.target, f = t.files && t.files[0];
  if (t.classList.contains('month')) { var v = t.value; if (!/^20\d\d-\d\d$/.test(v)) { t.value = month; return; } var old = month; if (dirty) t.value = old; return leave(function () { month = v; week = 0; store.set('mpi_m', month); go(page); }); }
  if (!f) return;
  var bad = function (x) { if (dlg.open) dlg.close(); toast(x.message, true); };
  if (t.id === 'attF') V.attendance.upload(f).catch(bad); if (t.id === 'fs') V.quanto.sales(f).catch(bad);
  t.value = '';
});
window.addEventListener('beforeunload', function (e) { if (dirty) e.preventDefault(); });

if (token && window.API_URL) { app.innerHTML = '<div class="busy">Loading…</div>'; start().catch(function (e) { if (!$('.login')) login(e.message); }); } else login();
})();
