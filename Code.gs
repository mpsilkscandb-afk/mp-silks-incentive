/**
 * MP Silks - Sales Incentive Tool (backend)
 * Lives inside the Google Sheet: Extensions > Apps Script. Paste, save, reload the sheet,
 * then use the menu  Incentive Tool > 1. Set up.
 * All salary data stays in this Google Sheet. The website holds no data of its own.
 */

var STORES = ['Main shop', 'MPS'];
var BUCKETS = ['0-60', '61-90', '91-120', '121-180', '181+'];
var ROLES = ['Admin', 'HR', 'Manager'];
var STATUSES = ['Regular', 'Seasonal', 'Left'];
var GROUPS = ['Sales staff', 'Seasonal staff', 'Section incharge', 'Store manager']; // each has its own split of the 100 points
var PARTS = ['Sales target', 'Old stock', 'Handling', 'Attendance'];
var WORK = ['Sales', 'Section incharge', 'Store manager', 'Non sales'];
var LINK = 'Target '; // tabs "Target Main shop" and "Target MPS" hold the IMPORTRANGE formula
var PAYTYPES = ['Monthly', 'Daily', 'Hourly'];
var SESSION_SECONDS = 21600; // 6 hours

var TABS = {
  Settings: ['Key', 'Value', 'Note'],
  Users: ['User', 'Name', 'Role', 'Store', 'Sections', 'PinHash', 'Salt', 'Active'],
  Staff: ['StaffId', 'Name', 'AttendoCode', 'QuantoCode', 'Note'],
  StaffTerms: ['StaffId', 'Name', 'FromMonth', 'Store', 'Section', 'Role', 'Status', 'On', 'Incentive', 'PayType', 'Pay', 'SeasonPay', 'By', 'At'],
  Sections: ['Section', 'QuantoSections', 'StoreWide'],
  Targets: ['Month', 'Store', 'Section', 'Target', 'By', 'At'],
  SalesData: ['Month', 'Store', 'Salesman', 'QuantoSection', 'Bucket', 'Qty', 'Value', 'Taxable'],
  Uploads: ['Month', 'Store', 'Kind', 'File', 'FirstDate', 'LastDate', 'Lines', 'By', 'At'],
  OpeningStock: ['Month', 'Store', 'Section', 'Bucket', 'Qty'],
  Handling: ['Month', 'Store', 'Section', 'Week', 'C1', 'C2', 'C3', 'C4', 'C5', 'Total', 'Reason', 'By', 'At'],
  Attendance: ['Month', 'StaffId', 'WorkingDays', 'Present', 'By', 'At'],
  PartMonth: ['Month', 'StaffId', 'Name', 'Amount', 'By', 'At'],
  Months: ['Month', 'Status', 'By', 'At'],
  Results: ['Month', 'StaffId', 'Name', 'Store', 'Section', 'Eligible', 'Reason', 'SalesPts', 'OldPts', 'HandlingPts',
    'AttendancePts', 'Total', 'Incentive', 'Payable', 'Detail'],
  Log: ['At', 'User', 'Action', 'Detail']
};
var NUMERIC = { Target: 1, Qty: 1, Value_: 1, Taxable: 1, Lines: 1, Pay: 1, SeasonPay: 1, Week: 1, C1: 1, C2: 1, C3: 1, C4: 1, C5: 1, Total: 1,
  WorkingDays: 1, Present: 1, SalesPts: 1, OldPts: 1, HandlingPts: 1, AttendancePts: 1, Incentive: 1, Payable: 1, Amount: 1 };

var DEFAULTS = {
  'Sales measure': ['Value', 'Value = bill value including GST. Taxable = without GST.'],
  'Sales mode Main shop': ['Section', 'Section = everyone in a section shares the section result. Individual = by Quanto salesman.'],
  'Sales mode MPS': ['Individual', 'Section or Individual'],
  'Split Sales staff': ['50, 30, 10, 10', 'Points for sales target, old stock, handling, attendance. Must add up to 100.'],
  'Split Seasonal staff': ['50, 30, 10, 10', 'Same order'],
  'Split Section incharge': ['100, 0, 0, 0', 'Same order. Based on all their sections.'],
  'Split Store manager': ['100, 0, 0, 0', 'Same order. Based on the whole store.'],
  'Free leaves': ['2', 'Leaves per month that do not reduce attendance points'],
  'Minimum sales percent': ['0', 'Below this % of target, sales points are 0. 0 = no minimum (as in the PDF).'],
  'Attendance slabs': ['90:5, 95:7, 98:9, 99.5:10', 'from % : points out of 10'],
  'Old stock slabs': ['5, 10, 15, 20', 'Movement % at which each level starts'],
  'Old stock points 0-60': ['2, 3, 4, 5', 'Points at each level'],
  'Old stock points 61-90': ['2, 3, 4, 5', ''], 'Old stock points 91-120': ['2, 3, 4, 5', ''],
  'Old stock points 121-180': ['2, 3, 4, 5', ''], 'Old stock points 181+': ['2, 3, 4, 10', ''],
  'Share points of empty ages': ['Yes', 'Yes = if a section has no stock in an age group, its points move to the other age groups.']
};

/* ---------------- menu and set-up ---------------- */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Incentive Tool')
    .addItem('1. Set up (first time or after an update)', 'setup')
    .addItem('Reset the admin PIN', 'resetAdminPin').addToUi();
}

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABS).forEach(function (n) {
    var sh = ss.getSheetByName(n) || ss.insertSheet(n), head = TABS[n], moved = null;
    if (sh.getLastRow() > 0) { // an older version of the tab: keep a copy, then move the data to the new columns by name
      var v0 = sh.getDataRange().getValues()[0].map(String).filter(String);
      if (v0.join('|') !== head.join('|') && sh.getLastRow() > 1) {
        moved = read_(n);
        var b = 'Backup ' + n, k = 2; while (ss.getSheetByName(b)) b = 'Backup ' + n + ' ' + k++;
        sh.copyTo(ss).setName(b);
      }
      if (v0.join('|') !== head.join('|')) sh.getDataRange().clearContent();
    }
    sh.getRange(1, 1, 1, head.length).setValues([head]);
    head.forEach(function (h, i) { if (!isNum_(n, h)) sh.getRange(1, i + 1, sh.getMaxRows(), 1).setNumberFormat('@'); });
    sh.setFrozenRows(1);
    if (moved) write_(n, moved);
  });
  var names = {}; read_('Staff').forEach(function (x) { names[x.StaffId] = x.Name; });
  write_('StaffTerms', read_('StaffTerms').map(function (t) {
    if (/season/.test(t.Status)) t.Status = 'Seasonal';
    if (!t.On) t.On = 'Yes';
    t.Name = names[t.StaffId] || ''; return t;
  }));
  STORES.forEach(function (n) { if (!ss.getSheetByName(LINK + n)) ss.insertSheet(LINK + n); });
  var have = {}; read_('Settings').forEach(function (r) { have[r.Key] = r.Value || 'x'; });
  if (have['Max sales'] && !have['Split Sales staff']) // points set in the first version
    DEFAULTS['Split Sales staff'][0] = DEFAULTS['Split Seasonal staff'][0] = ['Max sales', 'Max old stock', 'Max handling', 'Max attendance'].map(function (k) { return have[k]; }).join(', ');
  Object.keys(DEFAULTS).forEach(function (k) { if (!have[k]) append_('Settings', [{ Key: k, Value: DEFAULTS[k][0], Note: DEFAULTS[k][1] }]); });
  if (!read_('Users').some(function (u) { return u.Role === 'Admin' && u.Active !== 'No'; })) resetAdminPin();
  else say_('Set-up is complete. The admin login already exists.');
}

function resetAdminPin() {
  var pin = newPin_(), users = read_('Users'), a = users.filter(function (u) { return u.User === 'admin'; })[0];
  if (!a) { a = { User: 'admin', Name: 'Admin', Role: 'Admin', Store: '', Sections: '' }; users.push(a); }
  a.Role = 'Admin'; a.Active = 'Yes'; setPin_(a, pin);
  write_('Users', users);
  CacheService.getScriptCache().remove('fail_admin');
  say_('Admin login\n\nUser: admin\nPIN: ' + pin + '\n\nNote it down now. It is not shown again.');
}

function say_(t) { try { SpreadsheetApp.getUi().alert(t); } catch (e) { Logger.log(t); } }
function newPin_() {
  var hex = sha_(Utilities.getUuid() + Utilities.getUuid()).slice(0, 12);
  return String(100000 + parseInt(hex, 16) % 900000);
}
function sha_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}
function setPin_(u, pin) { u.Salt = Utilities.getUuid(); u.PinHash = sha_(u.Salt + '|' + pin); }

/* ---------------- sheet helpers ---------------- */

function isNum_(tab, h) { return !!NUMERIC[h] || (h === 'Value' && tab === 'SalesData'); }
function sheet_(n) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(n);
  if (!sh) fail_('The tab "' + n + '" is missing. In the Google Sheet use Incentive Tool > 1. Set up.');
  return sh;
}
function cell_(v, h) {
  if (Object.prototype.toString.call(v) === '[object Date]')
    return Utilities.formatDate(v, Session.getScriptTimeZone(), /Month$/.test(h) ? 'yyyy-MM' : (h === 'At' ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd'));
  return typeof v === 'string' ? v.trim() : v;
}
function read_(n) {
  var v = sheet_(n).getDataRange().getValues(), head = v[0], out = [];
  for (var i = 1; i < v.length; i++) {
    var o = {}, any = false;
    for (var j = 0; j < head.length; j++) { if (!head[j]) continue; var c = cell_(v[i][j], head[j]); if (c !== '') any = true; o[head[j]] = isNum_(n, head[j]) ? c : String(c); }
    if (any) out.push(o);
  }
  return out;
}
function safe_(v) { if (v === undefined || v === null) return ''; return typeof v === 'string' && /^[=+@\-]/.test(v) ? "'" + v : v; }
function grid_(n, rows) { return rows.map(function (o) { return TABS[n].map(function (h) { return safe_(o[h]); }); }); }
function fmt_(n, sh, r0, count) {
  TABS[n].forEach(function (h, i) { if (!isNum_(n, h)) sh.getRange(r0, i + 1, count, 1).setNumberFormat('@'); });
}
function room_(sh, last) { var m = sh.getMaxRows(); if (last > m) sh.insertRowsAfter(m, last - m + 50); }
function write_(n, rows) {
  var sh = sheet_(n), w = TABS[n].length, old = sh.getLastRow() - 1;
  if (rows.length) { room_(sh, rows.length + 1); fmt_(n, sh, 2, rows.length); sh.getRange(2, 1, rows.length, w).setValues(grid_(n, rows)); }
  if (old > rows.length) sh.getRange(rows.length + 2, 1, old - rows.length, w).clearContent();
}
function append_(n, rows) {
  if (!rows.length) return;
  var sh = sheet_(n), r0 = sh.getLastRow() + 1; room_(sh, r0 + rows.length);
  fmt_(n, sh, r0, rows.length); sh.getRange(r0, 1, rows.length, TABS[n].length).setValues(grid_(n, rows));
}
function replace_(n, drop, rows) { write_(n, read_(n).filter(function (r) { return !drop(r); }).concat(rows)); }

function fail_(m) { var e = new Error(m); e.friendly = true; throw e; }
function num_(v) { var x = typeof v === 'number' ? v : parseFloat(String(v === undefined || v === null ? '' : v).replace(/,/g, '')); return isFinite(x) ? x : 0; }
function r2_(x) { return Math.round((x + 1e-9) * 100) / 100; }
function has_(v) { return v !== '' && v !== undefined && v !== null; }
function now_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm'); }
function log_(me, a, d) { append_('Log', [{ At: now_(), User: me.User, Action: a, Detail: String(d || '').slice(0, 500) }]); }
function list_(s) { return String(s || '').split(',').map(function (x) { return x.trim(); }).filter(String); }
function settings_() { var o = {}; Object.keys(DEFAULTS).forEach(function (k) { o[k] = DEFAULTS[k][0]; }); read_('Settings').forEach(function (r) { if (r.Key in o) o[r.Key] = r.Value; }); return o; }
function month_(m) { if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(m || '')) fail_('Choose a month.'); return m; }
function status_(m) { var r = read_('Months').filter(function (x) { return x.Month === m; })[0]; return r ? r.Status : 'Open'; }
function open_(m) { month_(m); if (status_(m) === 'Final') fail_('This month is final. An admin must reopen it before anything can be changed.'); }

/* ---------------- web entry ---------------- */

function doGet() { return out_({ ok: true, app: 'MP Silks incentive tool' }); }
function doPost(e) {
  try {
    var q = JSON.parse(e.postData.contents);
    if (q.action === 'login') return out_({ ok: true, data: login_(q) });
    var me = who_(q.token), a = API[q.action];
    if (!a) fail_('Unknown request.');
    if (a.roles.indexOf(me.Role) < 0) fail_('Your login does not have access to this.');
    if (!a.write) return out_({ ok: true, data: a.run(q, me) });
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(25000)) fail_('Someone else is saving. Please try again in a moment.');
    try { var d = a.run(q, me); SpreadsheetApp.flush(); return out_({ ok: true, data: d }); } finally { lock.releaseLock(); }
  } catch (err) {
    if (!err.friendly) Logger.log(err.stack || err);
    return out_({ ok: false, error: err.friendly ? err.message : 'Something went wrong: ' + err.message, login: !!err.login });
  }
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function login_(q) {
  var name = String(q.user || '').trim().toLowerCase(), c = CacheService.getScriptCache(), k = 'fail_' + name;
  if (!name) fail_('Enter your user name.');
  if (num_(c.get(k)) >= 5) fail_('Too many wrong tries. Please wait 15 minutes.');
  var u = read_('Users').filter(function (x) { return x.User.toLowerCase() === name && x.Active !== 'No'; })[0];
  if (!u || !u.PinHash || sha_(u.Salt + '|' + String(q.pin || '')) !== u.PinHash) {
    c.put(k, String(num_(c.get(k)) + 1), 900); fail_('The user name or PIN is not correct.');
  }
  c.remove(k);
  var t = sha_(Utilities.getUuid() + Utilities.getUuid());
  c.put('t_' + t, u.User, SESSION_SECONDS);
  return { token: t, me: pub_(u) };
}
function who_(t) {
  var c = CacheService.getScriptCache(), n = t && c.get('t_' + t), u = n && read_('Users').filter(function (x) { return x.User === n && x.Active !== 'No'; })[0];
  if (!u) { var e = new Error('Please log in again.'); e.friendly = true; e.login = true; throw e; }
  c.put('t_' + t, n, SESSION_SECONDS);
  return u;
}
function pub_(u) { return { User: u.User, Name: u.Name, Role: u.Role, Store: u.Store, Sections: list_(u.Sections), Active: u.Active }; }
function mayScore_(me, store, section) {
  return me.Role === 'Admin' || (me.Store === store && (!list_(me.Sections).length || list_(me.Sections).indexOf(section) >= 0));
}

/* ---------------- actions ---------------- */

var ALL = ['Admin', 'HR', 'Manager'], OFFICE = ['Admin', 'HR'], ADMIN = ['Admin'];
var API = {
  boot: { roles: ALL, run: function (q, me) {
    return { me: pub_(me), stores: STORES, work: WORK, buckets: BUCKETS, statuses: STATUSES, groups: GROUPS, parts: PARTS, payTypes: PAYTYPES, sections: read_('Sections'),
      settings: me.Role === 'Manager' ? {} : settings_(), months: read_('Months') };
  } },
  logout: { roles: ALL, run: function (q) { CacheService.getScriptCache().remove('t_' + q.token); return true; } },

  report: { roles: OFFICE, run: function (q) { return report_(month_(q.month)); } },
  // Part-month work: the amount HR enters is used for this month only, instead of the one in the employee master.
  partSave: { roles: OFFICE, write: true, run: function (q, me) {
    open_(q.month);
    var at = {}, ids = {}, note = []; people_(q.month).forEach(function (s) { at[s.StaffId] = s; });
    var rows = (q.rows || []).map(function (r) {
      var s = at[r.id]; if (!s) fail_('Staff ' + r.id + ' has no record in this month.');
      ids[r.id] = 1; if (!r.part) { note.push(s.Name + ' full month'); return null; }
      if (!has_(r.amount) || !(Number(r.amount) >= 0)) fail_(s.Name + ': enter the amount for the part month.');
      if (has_(s.Incentive) && Number(r.amount) > num_(s.Incentive)) fail_(s.Name + ': the part-month amount cannot be more than the full amount of ' + num_(s.Incentive) + '.');
      note.push(s.Name + ' ' + Number(r.amount));
      return { Month: q.month, StaffId: r.id, Name: s.Name, Amount: Number(r.amount), By: me.Name, At: now_() };
    }).filter(Boolean);
    replace_('PartMonth', function (x) { return x.Month === q.month && ids[x.StaffId]; }, rows);
    log_(me, 'Part month saved', q.month + ': ' + note.join(', '));
    return report_(q.month);
  } },
  finalise: { roles: ADMIN, write: true, run: function (q, me) {
    open_(q.month);
    var r = report_(q.month), wait = r.rows.filter(function (x) { return x.eligible && x.pending.length; });
    if (wait.length && !q.force) fail_(wait.length + ' eligible staff still have missing details.');
    replace_('Results', function (x) { return x.Month === q.month; }, r.rows.map(function (x) {
      return { Month: q.month, StaffId: x.id, Name: x.name, Store: x.store, Section: x.section, Eligible: x.eligible ? 'Yes' : 'No', Reason: x.reason,
        SalesPts: x.pts[0], OldPts: x.pts[1], HandlingPts: x.pts[2], AttendancePts: x.pts[3], Total: x.total,
        Incentive: x.amount, Payable: x.payable, Detail: JSON.stringify(x) };
    }));
    replace_('Months', function (x) { return x.Month === q.month; }, [{ Month: q.month, Status: 'Final', By: me.Name, At: now_() }]);
    log_(me, 'Month made final', q.month + (wait.length ? ' with ' + wait.length + ' staff incomplete' : ''));
    return report_(q.month);
  } },
  reopen: { roles: ADMIN, write: true, run: function (q, me) {
    month_(q.month);
    replace_('Months', function (x) { return x.Month === q.month; }, [{ Month: q.month, Status: 'Open', By: me.Name, At: now_() }]);
    log_(me, 'Month reopened', q.month + ': ' + (q.reason || ''));
    return report_(q.month);
  } },

  handlingGet: { roles: ['Admin', 'Manager'], run: function (q, me) {
    month_(q.month);
    var pairs = {};
    people_(q.month).forEach(function (s) {
      if (counts_(s) && mayScore_(me, s.Store, s.Section)) {
        var k = s.Store + '|' + s.Section; (pairs[k] = pairs[k] || { store: s.Store, section: s.Section, staff: [] }).staff.push(s.Name);
      }
    });
    return { status: status_(q.month), groups: Object.keys(pairs).map(function (k) { return pairs[k]; }),
      rows: read_('Handling').filter(function (r) { return r.Month === q.month && mayScore_(me, r.Store, r.Section); }) };
  } },
  handlingSave: { roles: ['Admin', 'Manager'], write: true, run: function (q, me) {
    open_(q.month);
    if (STORES.indexOf(q.store) < 0 || !read_('Sections').some(function (s) { return s.Section === q.section; })) fail_('Choose a store and section.');
    if (!mayScore_(me, q.store, q.section)) fail_('This section is not assigned to you.');
    var w = num_(q.week), c = (q.points || []).map(Number);
    if ([1, 2, 3, 4, 5].indexOf(w) < 0) fail_('Choose a week.');
    if (c.length !== 5 || c.some(function (x) { return [0, 1, 2].indexOf(x) < 0; })) fail_('Give 0, 1 or 2 points for all five checks.');
    var t = c.reduce(function (a, b) { return a + b; }, 0), why = String(q.reason || '').trim();
    if (t < 10 && !why) fail_('Write the reason for the points deducted.');
    var same = function (r) { return r.Month === q.month && r.Store === q.store && r.Section === q.section && num_(r.Week) === w; };
    var old = read_('Handling').filter(same)[0];
    var row = { Month: q.month, Store: q.store, Section: q.section, Week: w, C1: c[0], C2: c[1], C3: c[2], C4: c[3], C5: c[4], Total: t, Reason: why, By: me.Name, At: now_() };
    replace_('Handling', same, [row]);
    log_(me, old ? 'Handling points changed' : 'Handling points given', [q.month, q.store, q.section, 'week ' + w, (old ? old.Total + ' to ' : '') + t].join(', '));
    return row;
  } },

  attendanceGet: { roles: OFFICE, run: function (q) {
    month_(q.month);
    var split = splits_(settings_()), a = {}; read_('Attendance').forEach(function (r) { if (r.Month === q.month) a[r.StaffId] = r; });
    return { status: status_(q.month), rows: people_(q.month).filter(function (s) { return !why_(s) && split[group_(s)][3] > 0; }).map(function (s) {
      var x = a[s.StaffId] || {};
      return { id: s.StaffId, name: s.Name, code: s.AttendoCode, store: s.Store, section: s.Section,
        working: has_(x.WorkingDays) ? x.WorkingDays : '', present: has_(x.Present) ? x.Present : '' };
    }) };
  } },
  attendanceSave: { roles: OFFICE, write: true, run: function (q, me) {
    open_(q.month);
    var p = q.month.split('-'), days = new Date(+p[0], +p[1], 0).getDate(), known = {}, at = now_();
    read_('Staff').forEach(function (s) { known[s.StaffId] = s.Name; });
    var rows = (q.rows || []).map(function (r) {
      var n = known[r.id]; if (!n) fail_('Staff ' + r.id + ' was not found.');
      if (!has_(r.working) && !has_(r.present)) return { StaffId: r.id, blank: true };
      if (!has_(r.working) || !has_(r.present)) fail_(n + ': enter both working days and days present.');
      var w = Number(r.working), d = Number(r.present);
      if (!(w > 0 && w <= days)) fail_(n + ': working days must be between 1 and ' + days + '.');
      if (!(d >= 0 && d <= w)) fail_(n + ': days present cannot be more than working days.');
      if ((d * 2) % 1 || (w * 2) % 1) fail_(n + ': use full or half days only.');
      return { Month: q.month, StaffId: r.id, WorkingDays: w, Present: d, By: me.Name, At: at };
    });
    var ids = {}; rows.forEach(function (r) { ids[r.StaffId] = 1; });
    replace_('Attendance', function (r) { return r.Month === q.month && ids[r.StaffId]; }, rows.filter(function (r) { return !r.blank; }));
    log_(me, 'Attendance saved', q.month + ', ' + rows.length + ' staff');
    return true;
  } },

  dataGet: { roles: OFFICE, run: function (q) {
    month_(q.month);
    var m = function (r) { return r.Month === q.month; };
    return { status: status_(q.month), uploads: read_('Uploads').filter(m), stock: read_('OpeningStock').filter(m), sales: totals_(read_('SalesData').filter(m)) };
  } },
  salesSave: { roles: OFFICE, write: true, run: function (q, me) {
    open_(q.month);
    var st = (q.stores || []).filter(function (s) { return STORES.indexOf(s) >= 0; });
    if (!st.length || !(q.rows || []).length) fail_('No sales were found in the file.');
    var rows = q.rows.map(function (r) {
      if (st.indexOf(r[0]) < 0 || BUCKETS.concat(['']).indexOf(r[3]) < 0) fail_('The file could not be read correctly.');
      return { Month: q.month, Store: r[0], Salesman: String(r[1]), QuantoSection: String(r[2]), Bucket: r[3], Qty: num_(r[4]), Value: num_(r[5]), Taxable: num_(r[6]) };
    });
    replace_('SalesData', function (r) { return r.Month === q.month && st.indexOf(r.Store) >= 0; }, rows);
    upload_(q, me, st, 'Sales');
    return API.dataGet.run(q);
  } },
  stockSave: { roles: OFFICE, write: true, run: function (q, me) {
    open_(q.month);
    var st = (q.stores || []).filter(function (s) { return STORES.indexOf(s) >= 0; }), secs = read_('Sections').map(function (s) { return s.Section; });
    if (!st.length) fail_('No store was found in the file.');
    var rows = (q.rows || []).map(function (r) {
      if (st.indexOf(r[0]) < 0 || secs.indexOf(r[1]) < 0 || BUCKETS.indexOf(r[2]) < 0 || num_(r[3]) < 0) fail_('Check the opening stock figures.');
      return { Month: q.month, Store: r[0], Section: r[1], Bucket: r[2], Qty: r2_(num_(r[3])) };
    }).filter(function (r) { return r.Qty > 0; });
    replace_('OpeningStock', function (r) { return r.Month === q.month && st.indexOf(r.Store) >= 0; }, rows);
    upload_(q, me, st, 'Opening stock');
    return API.dataGet.run(q);
  } },

  targetsGet: { roles: ADMIN, run: function (q) {
    month_(q.month);
    var p = q.month.split('-'), prev = +p[1] === 1 ? (p[0] - 1) + '-12' : p[0] + '-' + ('0' + (p[1] - 1)).slice(-2), all = read_('Targets');
    var pick = function (m) { return all.filter(function (r) { return r.Month === m; }); };
    return { status: status_(q.month), now: pick(q.month), prevMonth: prev, prev: pick(prev), link: link_(q.month), sales: sectionSales_(q.month), heads: heads_(q.month) };
  } },
  targetsSave: { roles: ADMIN, write: true, run: function (q, me) {
    open_(q.month);
    var rows = (q.rows || []).filter(function (r) { return num_(r.target) > 0; }).map(function (r) {
      if (STORES.indexOf(r.store) < 0) fail_('Unknown store.');
      return { Month: q.month, Store: r.store, Section: r.section, Target: num_(r.target), By: me.Name, At: now_() };
    });
    replace_('Targets', function (r) { return r.Month === q.month; }, rows);
    log_(me, 'Targets typed in the tool', q.month + ', ' + (rows.map(function (r) { return r.Store + ' ' + r.Section + ' ' + r.Target; }).join('; ') || 'none'));
    return true;
  } },

  staffGet: { roles: OFFICE, run: function () { return { staff: read_('Staff'), terms: read_('StaffTerms') }; } },
  staffSave: { roles: OFFICE, write: true, run: function (q, me) {
    var s = q.staff || {}, t = q.terms || {}, all = read_('Staff');
    if (!String(s.Name || '').trim()) fail_('Enter the name.');
    month_(t.FromMonth);
    if (STORES.indexOf(t.Store) < 0) fail_('Choose the store.');
    var secs = read_('Sections').map(function (x) { return x.Section; }), mine = t.Role === 'Store manager' ? [] : list_(t.Section);
    if (mine.some(function (x) { return secs.indexOf(x) < 0; }) || (t.Role !== 'Section incharge' && mine.length > 1)) fail_('Check the section.');
    t.Section = mine.join(', ');
    if (WORK.concat(['']).indexOf(t.Role) < 0 || STATUSES.indexOf(t.Status) < 0 || PAYTYPES.indexOf(t.PayType) < 0) fail_('Check the role, status and pay type.');
    if (num_(t.Pay) < 0 || num_(t.SeasonPay) < 0 || num_(t.Incentive) < 0) fail_('Amounts cannot be negative.');
    t.On = t.On === 'No' ? 'No' : 'Yes'; t.Name = String(s.Name).trim();
    if (s.QuantoCode) all.forEach(function (x) { if (x.StaffId !== s.StaffId && x.QuantoCode && x.QuantoCode.toUpperCase() === String(s.QuantoCode).trim().toUpperCase()) fail_('Quanto code ' + s.QuantoCode + ' is already used for ' + x.Name + '.'); });
    var row = s.StaffId && all.filter(function (x) { return x.StaffId === s.StaffId; })[0], isNew = !row;
    if (isNew) {
      var top = all.reduce(function (m, x) { return Math.max(m, num_(x.StaffId.replace(/\D/g, ''))); }, 0);
      row = { StaffId: 'S' + ('00' + (top + 1)).slice(-3) }; all.push(row);
    }
    row.Name = String(s.Name).trim(); row.AttendoCode = String(s.AttendoCode || '').trim(); row.QuantoCode = String(s.QuantoCode || '').trim().toUpperCase(); row.Note = String(s.Note || '').trim();
    write_('Staff', all);
    addTerms_(me, [{ id: row.StaffId, t: t }]);
    log_(me, isNew ? 'Staff added' : 'Staff changed', [row.Name, 'from ' + t.FromMonth, t.Store, t.Section, t.Role, t.Status, t.On === 'No' ? 'off' : 'on', 'incentive ' + (t.Incentive || 'not set')].join(', '));
    return API.staffGet.run();
  } },
  // incentive amounts and on/off typed straight into the list
  masterSave: { roles: OFFICE, write: true, run: function (q, me) {
    month_(q.month);
    var at = {}, chg = []; staffAt_(q.month, read_('Staff'), read_('StaffTerms')).forEach(function (s) { at[s.StaffId] = s; });
    var ch = (q.rows || []).map(function (r) {
      var s = at[r.id]; if (!s) fail_('Staff ' + r.id + ' has no record in this month.');
      if (has_(r.incentive) && !(Number(r.incentive) >= 0)) fail_(s.Name + ': check the incentive amount.');
      var t = {}; TABS.StaffTerms.forEach(function (h) { t[h] = s[h]; });
      t.FromMonth = q.month; t.Incentive = has_(r.incentive) ? Number(r.incentive) : ''; t.On = r.on ? 'Yes' : 'No';
      chg.push(s.Name + ' ' + (t.Incentive === '' ? 'no amount' : t.Incentive) + (r.on ? '' : ' off')); return { id: r.id, t: t };
    });
    if (ch.length) { addTerms_(me, ch); log_(me, 'Employee master changed', 'from ' + q.month + ': ' + chg.join(', ')); }
    return API.staffGet.run();
  } },

  settingsSave: { roles: ADMIN, write: true, run: function (q, me) {
    var cur = settings_(), v = q.values || {}, next = {}, chg = [];
    Object.keys(DEFAULTS).forEach(function (k) { next[k] = k in v ? String(v[k]).trim() : cur[k]; if (next[k] !== cur[k]) chg.push(k + ': ' + cur[k] + ' to ' + next[k]); });
    checkSettings_(next);
    write_('Settings', Object.keys(DEFAULTS).map(function (k) { return { Key: k, Value: next[k], Note: DEFAULTS[k][1] }; }));
    if (chg.length) log_(me, 'Rules changed', chg.join('; '));
    return next;
  } },
  sectionsSave: { roles: ADMIN, write: true, run: function (q, me) {
    var seen = {}, used = {};
    var rows = (q.rows || []).filter(function (r) { return String(r.Section || '').trim(); }).map(function (r) {
      var n = String(r.Section).trim(); if (n.indexOf(',') >= 0) fail_('Do not use a comma in a section name.'); if (seen[n]) fail_('Section "' + n + '" is there twice.'); seen[n] = 1;
      var qs = list_(r.QuantoSections).map(function (x) { return x.toUpperCase(); });
      qs.forEach(function (x) { if (used[x]) fail_('Quanto section ' + x + ' is in both ' + used[x] + ' and ' + n + '.'); used[x] = n; });
      return { Section: n, QuantoSections: qs.join(', '), StoreWide: r.StoreWide === 'Yes' ? 'Yes' : 'No' };
    });
    read_('Sections').forEach(function (s) {
      if (!seen[s.Section] && read_('StaffTerms').some(function (t) { return list_(t.Section).indexOf(s.Section) >= 0; })) fail_('"' + s.Section + '" still has staff. Move them before removing it.');
    });
    write_('Sections', rows); log_(me, 'Sections changed', rows.length + ' sections');
    return read_('Sections');
  } },
  usersGet: { roles: ADMIN, run: function () { return read_('Users').map(pub_); } },
  userSave: { roles: ADMIN, write: true, run: function (q, me) {
    var x = q.user || {}, n = String(x.User || '').trim().toLowerCase(), users = read_('Users'), u = users.filter(function (r) { return r.User === n; })[0], pin = '';
    if (!/^[a-z0-9._]{3,20}$/.test(n)) fail_('User name: 3 to 20 small letters or numbers, no spaces.');
    if (ROLES.indexOf(x.Role) < 0) fail_('Choose what this person can do.');
    if (x.Role === 'Manager' && STORES.indexOf(x.Store) < 0) fail_('Choose the store for this manager.');
    if (u && u.User === me.User && (x.Role !== 'Admin' || x.Active === 'No')) fail_('You cannot remove your own admin access.');
    if (!u) { u = { User: n }; users.push(u); }
    if (!u.PinHash || q.newPin) { pin = newPin_(); setPin_(u, pin); }
    u.Name = String(x.Name || n).trim(); u.Role = x.Role; u.Store = x.Role === 'Manager' ? x.Store : ''; u.Sections = x.Role === 'Manager' ? (x.Sections || []).join(', ') : ''; u.Active = x.Active === 'No' ? 'No' : 'Yes';
    write_('Users', users); log_(me, 'Login saved', n + ', ' + x.Role + (pin ? ', new PIN' : ''));
    return { users: read_('Users').map(pub_), pin: pin, user: n };
  } },
  logGet: { roles: ADMIN, run: function () { return read_('Log').slice(-150).reverse(); } }
};

function upload_(q, me, stores, kind) {
  replace_('Uploads', function (r) { return r.Month === q.month && r.Kind === kind && stores.indexOf(r.Store) >= 0; }, stores.map(function (s) {
    return { Month: q.month, Store: s, Kind: kind, File: String(q.file || 'Typed in').slice(0, 120), FirstDate: q.first || '', LastDate: q.last || '', Lines: num_(q.lines), By: me.Name, At: now_() };
  }));
  log_(me, kind + ' saved', q.month + ', ' + stores.join(' and ') + ', ' + (q.file || 'typed in'));
}
function addTerms_(me, list) {
  var key = {}; list.forEach(function (c) { key[c.id + '|' + c.t.FromMonth] = 1; });
  replace_('StaffTerms', function (r) { return key[r.StaffId + '|' + r.FromMonth]; }, list.map(function (c) {
    var t = c.t;
    return { StaffId: c.id, Name: t.Name || '', FromMonth: t.FromMonth, Store: t.Store, Section: t.Section || '', Role: t.Role || '', Status: t.Status, On: t.On, Incentive: has_(t.Incentive) ? num_(t.Incentive) : '', PayType: t.PayType,
      Pay: has_(t.Pay) ? num_(t.Pay) : '', SeasonPay: has_(t.SeasonPay) ? num_(t.SeasonPay) : '', By: me.Name, At: now_() };
  }));
}
function nums_(s, n, what) {
  var a = String(s).split(',').map(Number);
  if (a.length !== n || a.some(function (x, i) { return !isFinite(x) || x < 0 || (i && x < a[i - 1]); })) fail_(what + ': enter ' + n + ' numbers going up, separated by commas.');
  return a;
}
function slabs_(s) {
  return String(s).split(',').map(function (p) { var a = p.split(':').map(Number); if (a.length !== 2 || !isFinite(a[0]) || !isFinite(a[1])) fail_('Attendance slabs: write them like 90:5, 95:7'); return a; })
    .sort(function (a, b) { return a[0] - b[0]; });
}
function splits_(s) {
  var o = {}; GROUPS.forEach(function (g) {
    var a = String(s['Split ' + g]).split(',').map(function (x) { return x.trim() === '' ? NaN : Number(x); });
    if (a.length !== 4 || a.some(function (x) { return !isFinite(x) || x < 0; })) fail_(g + ': enter four numbers, 0 or more.');
    var t = a.reduce(function (m, x) { return m + x; }, 0); if (Math.abs(t - 100) > 0.001) fail_(g + ': the points must add up to 100. Now they add up to ' + r2_(t) + '.');
    o[g] = a;
  }); return o;
}
function checkSettings_(s) {
  splits_(s);
  nums_(s['Old stock slabs'], 4, 'Old stock slabs');
  BUCKETS.forEach(function (b) { nums_(s['Old stock points ' + b], 4, 'Old stock points ' + b); });
  if (slabs_(s['Attendance slabs']).some(function (a) { return a[1] < 0 || a[1] > 10; })) fail_('Attendance points must be between 0 and 10.');
  STORES.forEach(function (x) { if (['Section', 'Individual'].indexOf(s['Sales mode ' + x]) < 0) fail_('Choose how ' + x + ' sales are counted.'); });
  if (['Value', 'Taxable'].indexOf(s['Sales measure']) < 0) fail_('Choose the sales figure to use.');
}
function totals_(rows) {
  var o = {}; rows.forEach(function (r) { var x = o[r.Store] = o[r.Store] || { value: 0, taxable: 0, qty: 0 }; x.value += num_(r.Value); x.taxable += num_(r.Taxable); x.qty += num_(r.Qty); }); return o;
}
function secMap_(sections) { var m = {}; sections.forEach(function (s) { list_(s.QuantoSections).forEach(function (q) { m[q.toUpperCase()] = s.Section; }); }); return m; }
function sectionSales_(month) {
  var map = secMap_(read_('Sections')), f = settings_()['Sales measure'], o = {};
  read_('SalesData').forEach(function (r) { if (r.Month === month) { var k = r.Store + '|' + (map[r.QuantoSection.toUpperCase()] || ''); o[k] = (o[k] || 0) + num_(r[f]); } });
  return o;
}
function heads_(month) {
  var o = {}; people_(month).forEach(function (s) { if (counts_(s)) { var k = s.Store + '|' + s.Section; o[k] = (o[k] || 0) + 1; } }); return o;
}

/* ---------------- monthly targets from the DER Target Sheet (IMPORTRANGE) ---------------- */

var MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
function headMonth_(v) { // "JAN 2027", "Jan-27", "2027-01" or a date
  if (Object.prototype.toString.call(v) === '[object Date]') return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM');
  var t = String(v).trim().toUpperCase(), m = t.match(/^(20\d\d)-(\d\d)$/); if (m) return m[0];
  m = t.match(/^([A-Z]{3})[A-Z]*[\s\-\/.,']*(\d{4}|\d{2})$/); if (!m || MON.indexOf(m[1]) < 0) return '';
  return (m[2].length === 2 ? '20' + m[2] : m[2]) + '-' + ('0' + (MON.indexOf(m[1]) + 1)).slice(-2);
}
function link_(month) {
  var secs = read_('Sections'), map = secMap_(secs), out = {}, ss = SpreadsheetApp.getActiveSpreadsheet();
  var own = {}; secs.forEach(function (s) { if (!map[s.Section.toUpperCase()]) own[s.Section.toUpperCase()] = s.Section; });
  STORES.forEach(function (st) {
    var o = out[st] = { on: false, error: '', values: {}, other: [] }, sh = ss.getSheetByName(LINK + st); if (!sh) return;
    var v = sh.getDataRange().getValues(), any = v.some(function (r) { return r.some(function (c) { return c !== ''; }); }); if (!any) return;
    o.on = true;
    if (/^#/.test(String(v[0][0])) || /^Loading/i.test(String(v[0][0]))) { o.error = 'The link is not working. Open the tab "' + LINK + st + '" in the Google Sheet and click Allow access.'; return; }
    var hr = -1, hc = -1, seen = false;
    for (var i = 0; i < v.length && hc < 0; i++) for (var j = 0; j < v[i].length; j++) { var hm = headMonth_(v[i][j]); if (hm) seen = true; if (hm === month) { hr = i; hc = j; break; } }
    if (hc < 0) { o.error = seen ? 'This month is not in the target sheet yet.' : 'No month headings such as JAN 2027 were found in the target sheet.'; return; }
    var whole = {};
    for (i = hr + 1; i < v.length; i++) {
      var t = num_(v[i][hc]), name = '';
      if (!(t > 0)) continue;
      for (j = 0; j < hc; j++) if (typeof v[i][j] === 'string' && map[v[i][j].trim().toUpperCase()]) name = v[i][j].trim().toUpperCase();
      if (name) { o.values[map[name]] = (o.values[map[name]] || 0) + t; continue; }
      for (j = 0; j < hc; j++) if (typeof v[i][j] === 'string' && own[v[i][j].trim().toUpperCase()]) name = own[v[i][j].trim().toUpperCase()];
      if (name) whole[name] = t; // a row for the full section; used only when its Quanto sections are not listed
      else for (j = 0; j < hc; j++) if (typeof v[i][j] === 'string' && v[i][j].trim() && !/total/i.test(v[i][j])) { o.other.push(v[i][j].trim()); break; }
    }
    Object.keys(whole).forEach(function (n) { if (!o.values[n]) o.values[n] = whole[n]; });
  });
  return out;
}
// A target typed in the tool wins over the linked one.
function targets_(month, typed) {
  var o = {}, l = link_(month);
  STORES.forEach(function (st) { Object.keys(l[st].values).forEach(function (x) { o[st + '|' + x] = { Store: st, Section: x, Target: l[st].values[x] }; }); });
  typed.forEach(function (t) { if (num_(t.Target) > 0) o[t.Store + '|' + t.Section] = t; });
  return Object.keys(o).map(function (k) { return o[k]; });
}

/* ---------------- the calculation ---------------- */

// Each person's store, section, role, status and pay as they stand in the given month.
function staffAt_(month, staff, terms) {
  var best = {};
  terms.forEach(function (t) { if (t.FromMonth <= month && (!best[t.StaffId] || best[t.StaffId].FromMonth < t.FromMonth)) best[t.StaffId] = t; });
  return staff.filter(function (s) { return best[s.StaffId]; }).map(function (s) {
    var o = {}, t = best[s.StaffId]; Object.keys(t).forEach(function (k) { o[k] = t[k]; }); Object.keys(s).forEach(function (k) { o[k] = s[k]; }); return o;
  });
}
function people_(month) { return staffAt_(month, read_('Staff'), read_('StaffTerms')); }
function boss_(s) { return s.Role === 'Section incharge' || s.Role === 'Store manager'; }
function group_(s) { return boss_(s) ? s.Role : s.Status === 'Seasonal' ? 'Seasonal staff' : 'Sales staff'; }
function counts_(s) { return s.Role === 'Sales' && !!s.Section && !why_(s); } // shares the section's target and stock
function why_(s) { // empty = eligible
  if (s.Status === 'Left') return 'Left';
  if (s.On === 'No') return 'Switched off';
  if (boss_(s)) return '';
  if (s.Role === 'Non sales') return 'Not a sales person';
  if (s.Role !== 'Sales') return 'Sales or non sales is not set';
  return '';
}

function report_(month) {
  var st = status_(month);
  if (st === 'Final') {
    var mrow = read_('Months').filter(function (r) { return r.Month === month; })[0];
    return { month: month, status: 'Final', by: mrow.By, at: mrow.At, checks: [], uploads: read_('Uploads').filter(function (r) { return r.Month === month; }),
      rows: read_('Results').filter(function (r) { return r.Month === month; }).map(function (r) {
        var x = JSON.parse(r.Detail); if (x.pts) return x;
        x.pts = [x.sales, x.old, x.handling, x.attendance]; x.max = null; x.amount = 0; x.d = {}; return x; // saved by an older version
      }) };
  }
  var pick = function (n) { return read_(n).filter(function (r) { return r.Month === month; }); };
  var res = compute_(month, { settings: settings_(), staff: read_('Staff'), terms: read_('StaffTerms'), sections: read_('Sections'), targets: targets_(month, pick('Targets')),
    sales: pick('SalesData'), uploads: pick('Uploads'), stock: pick('OpeningStock'), handling: pick('Handling'), attendance: pick('Attendance'), part: pick('PartMonth') });
  res.month = month; res.status = 'Open'; res.uploads = pick('Uploads');
  return res;
}

function compute_(month, D) {
  var S = D.settings, map = secMap_(D.sections), F = S['Sales measure'];
  var wide = {}; D.sections.forEach(function (s) { if (s.StoreWide === 'Yes') wide[s.Section] = 1; });
  var people = staffAt_(month, D.staff, D.terms), split = splits_(S), slab = nums_(S['Old stock slabs'], 4, 'Old stock slabs'), att = slabs_(S['Attendance slabs']);
  var pts = {}; BUCKETS.forEach(function (b) { pts[b] = nums_(S['Old stock points ' + b], 4, b); });
  var add = function (o, k, v) { o[k] = (o[k] || 0) + v; };
  var heads = {}, headStore = {}, byCode = {}, up = {};
  people.forEach(function (p) {
    if (counts_(p)) { add(heads, p.Store + '|' + p.Section, 1); add(headStore, p.Store, 1); }
    if (p.QuantoCode) byCode[p.QuantoCode.toUpperCase()] = p;
  });
  D.uploads.forEach(function (u) { up[u.Store + '|' + u.Kind] = u; });

  // sales and pieces sold, by section and by salesman
  var secSale = {}, secQty = {}, manSale = {}, manQty = {}, loose = {}, noMan = {}, unmapped = {}, noAge = {};
  D.sales.forEach(function (r) {
    var v = num_(r[F]), q = num_(r.Qty), sec = map[r.QuantoSection.toUpperCase()], code = r.Salesman.split(' - ')[0].trim().toUpperCase();
    if (!sec) add(unmapped, r.QuantoSection || '(blank)', v);
    else { add(secSale, r.Store + '|' + sec, v); if (r.Bucket) add(secQty, r.Store + '|' + sec + '|' + r.Bucket, q); else add(noAge, sec, q); }
    if (!code) add(noMan, r.Store, v);
    else { add(manSale, code, v); if (r.Bucket) add(manQty, code + '|' + r.Bucket, q); if (!byCode[code]) add(loose, r.Store + ': ' + r.Salesman, v); }
  });
  var target = {}, stock = {}, hand = {}, attend = {};
  D.targets.forEach(function (t) { target[t.Store + '|' + t.Section] = num_(t.Target); });
  D.stock.forEach(function (s) { add(stock, s.Store + '|' + s.Section + '|' + s.Bucket, num_(s.Qty)); });
  D.handling.forEach(function (h) { var k = h.Store + '|' + h.Section; (hand[k] = hand[k] || []).push({ week: num_(h.Week), total: num_(h.Total), reason: h.Reason }); });
  D.attendance.forEach(function (a) { attend[a.StaffId] = a; });
  var part = {}; D.part.forEach(function (r) { part[r.StaffId] = r; });

  var rows = people.map(function (p) {
    var reason = why_(p), boss = boss_(p), whole = p.Role === 'Store manager', g = group_(p), max = split[g];
    var x = { id: p.StaffId, name: p.Name, store: p.Store, section: whole ? 'Whole store' : p.Section, role: p.Role, status: p.Status, group: g, boss: boss, eligible: !reason, reason: reason,
      pending: [], pts: [0, 0, 0, 0], max: max, total: 0, amount: num_(p.Incentive), payable: 0, d: {} };
    if (reason) return x;
    var wait = function (part, t) { if ((part < 0 || max[part] > 0) && x.pending.indexOf(t) < 0) x.pending.push(t); };
    var k = p.Store + '|' + p.Section, n = heads[k] || 1, person = !boss && S['Sales mode ' + p.Store] === 'Individual', code = (p.QuantoCode || '').toUpperCase();
    // sections this person answers for: own section, an incharge's sections, or the whole store
    var secs = whole ? D.sections.map(function (s) { return s.Section; }).filter(function (s) { return !wide[s] && (target[p.Store + '|' + s] || heads[p.Store + '|' + s]); }) : list_(p.Section);
    if (!secs.length) wait(-1, whole ? 'Sales target' : 'Section not set');
    var sum = function (o, end) { return secs.reduce(function (a, s) { return a + (o[p.Store + '|' + s + (end || '')] || 0); }, 0); };

    // 1. sales against target
    if (!up[p.Store + '|Sales']) { wait(0, 'Quanto sales'); wait(1, 'Quanto sales'); }
    if (secs.some(function (s) { return !target[p.Store + '|' + s]; })) wait(0, 'Sales target');
    var withT = secs.filter(function (s) { return target[p.Store + '|' + s]; }), T = sum(target) / (person ? n : 1), sale;
    if (person) { sale = code ? manSale[code] || 0 : 0; if (!code) { wait(0, 'Quanto salesman code'); wait(1, 'Quanto salesman code'); } }
    else sale = withT.reduce(function (a, s) { return a + (secSale[p.Store + '|' + s] || 0); }, 0);
    var ach = T > 0 ? sale / T * 100 : 0;
    if (ach > 0 && ach >= num_(S['Minimum sales percent'])) x.pts[0] = r2_(Math.min(ach, 100) / 100 * max[0]);
    x.d = { mode: person ? 'Individual' : 'Section', sale: r2_(sale), target: r2_(T), ach: r2_(ach), heads: n };
    if (boss) x.d.secs = secs.map(function (s) { var t = target[p.Store + '|' + s] || 0, v = secSale[p.Store + '|' + s] || 0; return { name: s, sale: r2_(v), target: t, ach: t ? r2_(v / t * 100) : 0 }; });

    // 2. old stock, age by age. Store-wide sections (such as OLD) are shared by the whole store.
    if (!up[p.Store + '|Opening stock']) wait(1, 'Opening stock');
    var got = 0, can = 0, all = 0;
    x.d.old = BUCKETS.map(function (b) {
      var open = sum(stock, '|' + b), sold, w = 0, ws = 0;
      Object.keys(wide).forEach(function (s) { w += stock[p.Store + '|' + s + '|' + b] || 0; ws += secQty[p.Store + '|' + s + '|' + b] || 0; });
      if (person) { open = open / n + w / (headStore[p.Store] || 1); sold = code ? manQty[code + '|' + b] || 0 : 0; }
      else { open += w; sold = sum(secQty, '|' + b) + ws; }
      var mv = open > 0 ? Math.max(0, sold) / open * 100 : 0, best = pts[b][3], g = 0;
      slab.forEach(function (lim, i) { if (open > 0 && mv + 1e-9 >= lim) g = pts[b][i]; });
      all += best; if (open > 0) { can += best; got += g; }
      return { age: b, open: r2_(open), sold: r2_(sold), move: r2_(mv), points: g, max: best };
    });
    var outOf = S['Share points of empty ages'] === 'No' ? all : can;
    x.d.oldGot = got; x.d.oldOutOf = outOf;
    if (outOf > 0) x.pts[1] = r2_(got / outOf * max[1]);

    // 3. handling: average of the weekly checks, then of the sections
    var av = []; x.d.weeks = [];
    secs.forEach(function (s) {
      var h = (hand[p.Store + '|' + s] || []).slice().sort(function (a, b) { return a.week - b.week; });
      if (h.length) { var m = h.reduce(function (a, b) { return a + b.total; }, 0) / h.length; av.push(m); x.d.weeks.push({ section: s, weeks: h, avg: r2_(m) }); }
      else if (heads[p.Store + '|' + s]) wait(2, 'Handling points');
    });
    if (av.length) x.pts[2] = r2_(av.reduce(function (a, b) { return a + b; }, 0) / av.length / 10 * max[2]); else wait(2, 'Handling points');

    // 4. attendance: the free leaves are taken out of the working days
    var a = attend[p.StaffId];
    if (a && has_(a.WorkingDays)) {
      var W = num_(a.WorkingDays), P = num_(a.Present), leave = Math.max(0, W - P), free = Math.min(leave, num_(S['Free leaves'])), due = W - free, pc = due > 0 && P > 0 ? P / due * 100 : 0, ap = 0;
      if (P > 0) att.forEach(function (z) { if (pc + 1e-9 >= z[0]) ap = z[1]; });
      x.pts[3] = r2_(ap / 10 * max[3]);
      x.d.att = { working: W, present: P, leave: leave, free: free, pc: r2_(pc) };
    } else wait(3, 'Attendance');

    // points earned out of 100 = % of the incentive amount in the employee master
    x.total = r2_(x.pts[0] + x.pts[1] + x.pts[2] + x.pts[3]);
    x.full = has_(p.Incentive) ? num_(p.Incentive) : ''; x.part = !!part[p.StaffId];
    if (x.part) x.amount = num_(part[p.StaffId].Amount);
    else if (!has_(p.Incentive)) wait(-1, 'Incentive amount');
    x.payable = Math.round(x.total / 100 * x.amount + 1e-9);
    return x;
  });

  // things worth looking at before the month is made final
  var checks = [], inr = function (v) { return '\u20B9' + Math.round(v).toString().replace(/\B(?=(\d\d)+(\d)(?!\d))/g, ','); };
  STORES.forEach(function (s) {
    if (noMan[s] && S['Sales mode ' + s] === 'Individual') checks.push(s + ': ' + inr(noMan[s]) + ' of sales has no salesman in Quanto, so nobody gets credit for it.');
    var u = up[s + '|Sales']; if (u && u.LastDate) {
      var p = month.split('-'), end = month + '-' + ('0' + new Date(+p[0], +p[1], 0).getDate()).slice(-2);
      if (u.LastDate < end) checks.push(s + ': the sales file ends on ' + u.LastDate.split('-').reverse().join('-') + '. Upload again after the month closes.');
    }
  });
  Object.keys(loose).forEach(function (l) { checks.push(l + ' has ' + inr(loose[l]) + ' of sales but is not linked to anyone in the staff list.'); });
  Object.keys(unmapped).forEach(function (q) { checks.push('Quanto section ' + q + ' (' + inr(unmapped[q]) + ') is not linked to any section.'); });
  Object.keys(noAge).forEach(function (s) { if (Math.abs(noAge[s]) > 5) checks.push(s + ': Quanto shows no stock age for ' + Math.round(noAge[s]).toLocaleString() + ' units sold, so they are not in the old stock points.'); });
  return { rows: rows, checks: checks };
}

if (typeof module !== 'undefined') module.exports = { compute_: compute_, staffAt_: staffAt_, DEFAULTS: DEFAULTS, TABS: TABS, BUCKETS: BUCKETS };
