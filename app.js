/* Eminent Digital Agent: the app
 * Views, roles, charts, connectors, command box.
 * All storage goes through DB (data.js). All judgement goes through Engine (engine.js).
 */
(function () {
  'use strict';

  var E = window.Engine;
  var S, cfg, user;
  var route = { view: 'overview', q: {} };
  var range = 7;
  var ui = { perfTable: false };
  var charts = {};
  var ovl = null, lastFocus = null, tickTimer = null, lastW = 0, pal = null;

  /* ============ helpers ============ */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function byId(list, id) { return list.filter(function (x) { return String(x.id) === String(id); })[0]; }
  var CURR = [['₦', 'Naira', 1500], ['$', 'US dollar', 1], ['£', 'Pound', 0.79], ['€', 'Euro', 0.92], ['KSh', 'Kenyan shilling', 129], ['GH₵', 'Ghana cedi', 15], ['R', 'Rand', 18]];
  /* Demo figures are stored in dollars and shown in the chosen currency. Live data is already in the client's own currency. */
  function rateOf() { var c = CURR.filter(function (x) { return x[0] === cfg.currency; })[0]; return DB.demo && c ? c[2] : 1; }
  function money(n, d) { var r = rateOf(); d = r >= 100 ? 0 : (d || 0); return cfg.currency + Number((n || 0) * r).toLocaleString('en', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function moneyShort(n) { var v = (n || 0) * rateOf(), s = cfg.currency; if (v >= 1e6) return s + (v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M'; if (v >= 1e3) return s + Math.round(v / 1e3) + 'k'; return s + Math.round(v); }
  function pct(n) { return Math.round((n || 0) * 100) + '%'; }
  function pad(n) { return String(n).padStart(2, '0'); }
  function nowHHMM() { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function ago(iso) {
    if (!iso) return 'Never';
    var m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (m < 1) return 'Just now';
    if (m < 60) return m + ' min ago';
    var h = Math.round(m / 60); if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
    var d = Math.round(h / 24); return d + (d === 1 ? ' day ago' : ' days ago');
  }
  function minsText(m) { return ago(new Date(Date.now() - m * 60000).toISOString()); }
  function greet() { var h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
  function initials(n) { return String(n).split(' ').map(function (p) { return p[0]; }).join('').slice(0, 2).toUpperCase(); }
  function agentName(id) { var a = byId(S.agents, id); return a ? a.name : id; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function dayLabel(t) { return cap(t.day); }
  function pendingApprovals() { return S.approvals.filter(function (a) { return a.status === 'pending'; }); }

  /* ============ icons ============ */
  var IC = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
    tasks: '<path d="M9 6h12M9 12h12M9 18h12"/><path d="M3 6l1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    checkc: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14.3c2.2.6 3.5 2.6 3.5 5.7"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 15l4-5 3 3 5-7"/>',
    bot: '<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 7V4M9 12h.01M15 12h.01M9 16h6"/>',
    plug: '<path d="M9 3v5M15 3v5M6 8h12v4a6 6 0 01-12 0V8zM12 18v3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    shield: '<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6l8-3z"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    bell: '<path d="M6 16V11a6 6 0 1112 0v5l2 2H4l2-2z"/><path d="M10 21h4"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
    moon: '<path d="M20 14A8 8 0 0110 4a8 8 0 1010 10z"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"/><path d="M19 17v4M17 19h4"/>',
    play: '<path d="M7 4l13 8-13 8V4z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    retry: '<path d="M21 12a9 9 0 11-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    alert: '<path d="M12 4l9 16H3L12 4z"/><path d="M12 10v4M12 17h.01"/>',
    logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1-1.5 2M12 17h.01"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>'
  };
  function icon(n, s) {
    s = s || 18;
    return '<svg class="ic" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[n] || '') + '</svg>';
  }

  /* ============ roles ============ */
  var PERMS = {
    admin: { approve: 1, control: 1, connect: 1, team: 1, settings: 1, money: 1, logs: 1 },
    dev: { control: 1, connect: 1, settings: 1, money: 1, logs: 1 },
    staff: { approve: 1 }
  };
  var ROLE_LABEL = { admin: 'Admin', dev: 'Developer', staff: 'Staff', pending: 'Waiting for approval' };
  function can(p) { return !!(user && PERMS[user.role] && PERMS[user.role][p]); }
  function canApprove(a) { return a.kind === 'Ad change' ? (can('approve') && can('money')) : can('approve'); }

  var ALL = ['admin', 'dev', 'staff'];
  var NAV = [
    { id: 'overview', label: 'Overview', icon: 'home', roles: ALL },
    { id: 'tasks', label: 'Tasks', icon: 'tasks', roles: ALL },
    { id: 'approvals', label: 'Approvals', icon: 'checkc', roles: ALL, badge: true },
    { id: 'leads', label: 'Leads', icon: 'users', roles: ALL },
    { id: 'research', label: 'Ask AI', icon: 'search', roles: ALL },
    { id: 'performance', label: 'Performance', icon: 'chart', roles: ['admin', 'dev'] },
    { id: 'agents', label: 'Agents', icon: 'bot', roles: ALL },
    { id: 'connectors', label: 'Connectors', icon: 'plug', roles: ['admin', 'dev'] },
    { id: 'activity', label: 'Activity', icon: 'clock', roles: ['admin', 'dev'] },
    { id: 'team', label: 'Team', icon: 'shield', roles: ['admin'] },
    { id: 'settings', label: 'Settings', icon: 'sliders', roles: ['admin', 'dev'] }
  ];
  function navItems() { return NAV.filter(function (n) { return n.roles.indexOf(user.role) >= 0; }); }
  function navLabel(id) { var n = NAV.filter(function (x) { return x.id === id; })[0]; return n ? n.label : ''; }

  /* ============ settings ============ */
  function lum(hex) {
    var h = hex.replace('#', ''); if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    var r = parseInt(h.substr(0, 2), 16) / 255, g = parseInt(h.substr(2, 2), 16) / 255, b = parseInt(h.substr(4, 2), 16) / 255;
    var f = function (c) { return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function applySettings() {
    var root = document.documentElement;
    if (cfg.theme === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', cfg.theme);
    root.style.setProperty('--accent', cfg.accent);
    root.style.setProperty('--accent-ink', lum(cfg.accent) > 0.42 ? '#10201A' : '#FFFFFF');
    document.body.dataset.density = cfg.density;
    document.title = cfg.brand;
    var dark = isDark();
    var m = $('meta[name="theme-color"]'); if (m) m.setAttribute('content', dark ? '#0C120F' : '#F3F5F1');
  }
  function isDark() { return cfg.theme === 'dark' || (cfg.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches); }
  function setSetting(path, val) {
    if (path === 'notify.push' && !DB.demo) return pushToggle(val);
    var parts = path.split('.'), o = cfg;
    while (parts.length > 1) o = o[parts.shift()];
    o[parts[0]] = val;
    DB.saveSettings(cfg); applySettings(); render();
  }

  /* ============ toast and overlay ============ */
  function toast(msg, tone) {
    var el = document.createElement('div'); el.className = 'toast' + (tone === 'bad' ? ' bad' : '');
    el.innerHTML = (tone === 'bad' ? icon('alert', 18) : icon('check', 18)) + '<span>' + esc(msg) + '</span>';
    $('#toasts').appendChild(el);
    setTimeout(function () { el.remove(); }, 3800);
  }
  function openOverlay(kind, html, opts) {
    opts = opts || {};
    lastFocus = document.activeElement;
    var o = $('#overlay');
    o.innerHTML = '<div class="scrim" data-act="close"></div><div class="panel panel-' + kind + '" role="dialog" aria-modal="true" aria-label="' + esc(opts.label || '') + '">' + html + '</div>';
    o.classList.add('on'); ovl = { kind: kind, id: opts.id, back: opts.back };
    var f = $(opts.focus || 'input, select, textarea, button:not([data-act="close"])', o.querySelector('.panel')) || o.querySelector('.panel');
    if (f && f.focus) setTimeout(function () { f.focus(); }, 30);
  }
  function closeOverlay() {
    var o = $('#overlay'); o.classList.remove('on'); o.innerHTML = ''; ovl = null; pal = null;
    if (lastFocus && lastFocus.focus && document.contains(lastFocus)) { try { lastFocus.focus(); } catch (e) { /* ignore */ } }
  }
  function head(title, sub) { return '<header><div><h2>' + esc(title) + '</h2>' + (sub ? '<p class="muted small">' + sub + '</p>' : '') + '</div><button class="iconbtn" data-act="close" aria-label="Close">' + icon('x', 18) + '</button></header>'; }

  /* ============ small components ============ */
  var ST = { running: ['Running', 'retry'], paused: ['Paused', 'pause'], queued: ['Queued', 'clock'], failed: ['Failed', 'alert'], done: ['Done', 'check'], cancelled: ['Cancelled', 'x'] };
  function chip(st) { var m = ST[st] || [st, 'clock']; return '<span class="chip t-' + st + '">' + icon(m[1], 13) + m[0] + '</span>'; }
  var TAGS = { win: ['t-win', 'check'], ok: ['t-warn', 'alert'], loss: ['t-loss', 'down'], paused: ['t-paused', 'pause'] };
  function tagChip(r) { var t = TAGS[r.tag]; return '<span class="chip ' + t[0] + '">' + icon(t[1], 13) + r.label + '</span>'; }
  var AGENT_ST = { active: 'Active', paused: 'Paused', error: 'Needs attention', idle: 'Idle' };
  function emptyBox(title, text) { return '<div class="empty"><b>' + esc(title) + '</b>' + esc(text) + '</div>'; }
  function spark(vals) {
    var max = Math.max.apply(null, vals), min = Math.min.apply(null, vals), n = vals.length;
    var pts = vals.map(function (v, i) { return (n > 1 ? i / (n - 1) * 100 : 0).toFixed(1) + ',' + (26 - (max === min ? 0.5 : (v - min) / (max - min)) * 24).toFixed(1); }).join(' ');
    return '<svg class="spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + pts + '" fill="none" stroke="var(--accent-text)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>';
  }
  function kpi(label, value, cur, prev, o) {
    o = o || {};
    var d = prev == null ? null : E.change(cur, prev), line = '';
    if (d != null) {
      var good = o.lower ? d < 0 : d > 0, flat = Math.abs(d) < 0.02;
      line = '<div class="d ' + (flat ? '' : good ? 'up' : 'down') + '">' + (flat ? '' : icon(d > 0 ? 'up' : 'down', 13)) + (flat ? 'Level with last week' : (d > 0 ? 'Up ' : 'Down ') + Math.round(Math.abs(d) * 100) + '% on last week') + '</div>';
    } else if (o.note) { line = '<div class="d">' + o.note + '</div>'; }
    return '<div class="card kpi"><div class="l">' + label + '</div><div class="v num">' + value + '</div>' + line + (o.series ? spark(o.series) : '') + '</div>';
  }

  /* ============ shell ============ */
  function renderApp() {
    var items = navItems(), pend = pendingApprovals().length;
    var link = function (n) {
      return '<button class="nav" data-act="go" data-to="' + n.id + '"' + (route.view === n.id ? ' aria-current="page"' : '') + '>' + icon(n.icon, 19) + '<span>' + n.label + '</span>' + (n.badge && pend ? '<span class="pill">' + pend + '</span>' : '') + '</button>';
    };
    var group = function (title, ids) {
      var list = items.filter(function (n) { return ids.indexOf(n.id) >= 0; });
      return list.length ? '<div class="nav-group"><span>' + title + '</span>' + list.map(link).join('') + '</div>' : '';
    };
    var bottomIds = ['overview', 'tasks', 'approvals', 'research'];
    var bottom = items.filter(function (n) { return bottomIds.indexOf(n.id) >= 0; }).map(function (n) {
      return '<button data-act="go" data-to="' + n.id + '"' + (route.view === n.id ? ' aria-current="page"' : '') + '>' + icon(n.icon, 22) + '<span>' + n.label + '</span>' + (n.badge && pend ? '<span class="badge">' + pend + '</span>' : '') + '</button>';
    }).join('');
    var inMore = bottomIds.indexOf(route.view) < 0;
    var title = navLabel(route.view);
    $('#app').innerHTML =
      '<aside class="side" aria-label="Main">' +
        '<div class="brand"><span class="mark">' + esc(cfg.brand.charAt(0)) + '</span><b>' + esc(cfg.brand) + '</b></div>' +
        group('Work', ['overview', 'tasks', 'approvals', 'leads', 'research', 'performance']) +
        group('System', ['agents', 'connectors', 'activity']) +
        group('Admin', ['team', 'settings']) +
        '<div class="foot">' +
          (DB.demo ? '<span class="chip t-warn" style="justify-self:start">Demo data</span>' : '') +
          '<div class="me"><span class="av">' + esc(initials(user.name)) + '</span><div style="min-width:0"><b>' + esc(user.name) + '</b><span>' + ROLE_LABEL[user.role] + '</span></div></div>' +
          (isStandalone() ? '' : '<button class="btn sm" data-act="install">' + icon('download', 16) + 'Install app</button>') +
          '<button class="btn sm" data-act="tour">' + icon('help', 16) + 'Take the tour</button>' +
          '<button class="btn sm" data-act="signout">' + icon('logout', 16) + 'Sign out</button>' +
          '<div class="by">Powered by <a href="https://devlaunchdigital.vercel.app" target="_blank" rel="noopener">DevLaunch Digital</a></div>' +
        '</div>' +
      '</aside>' +
      '<div class="main">' +
        '<header class="topbar">' +
          '<div class="brand-s"><span class="mark">' + esc(cfg.brand.charAt(0)) + '</span><span>' + title + '</span></div>' +
          '<h1>' + title + '</h1><span class="sp"></span>' +
          '<button class="cmdbtn" data-act="palette">' + icon('search', 17) + '<span>Tell your agent what to do</span><kbd>Ctrl K</kbd></button>' +
          '<button class="iconbtn" data-act="go" data-to="approvals" aria-label="Approvals, ' + pend + ' waiting">' + icon('bell', 19) + (pend ? '<span class="badge">' + pend + '</span>' : '') + '</button>' +
          '<button class="iconbtn" data-act="theme" aria-label="Switch between light and dark">' + icon(isDark() ? 'sun' : 'moon', 19) + '</button>' +
        '</header>' +
        '<main class="content" id="main"></main>' +
      '</div>' +
      '<nav class="bottom" aria-label="Main">' + bottom +
        '<button data-act="more"' + (inMore ? ' aria-current="page"' : '') + '>' + icon('more', 22) + '<span>More</span></button></nav>' +
      '<button class="fab" data-act="palette" aria-label="Ask an agent or search">' + icon('sparkle', 22) + '</button>';
  }

  /* ============ views ============ */
  function vOverview() {
    var m = E.metrics(S, 7), h = E.health(S, cfg), ins = E.insights(S, cfg, money);
    var pend = pendingApprovals().length;
    var cnt = function (k) { return S.tasks.filter(function (t) { return t.status === k; }).length; };
    var rates = S.campaigns.map(function (c) { return { c: c, r: E.rate(c, cfg.targetCpl) }; });
    var best = rates.filter(function (o) { return o.r.tag === 'win'; }).sort(function (a, b) { return a.r.cpl - b.r.cpl; })[0];
    var worst = rates.filter(function (o) { return o.r.tag === 'loss'; }).sort(function (a, b) { return b.c.spend - a.c.spend; })[0];
    var intro = false; try { intro = !sessionStorage.getItem('eda.intro'); sessionStorage.setItem('eda.intro', '1'); } catch (e) { intro = false; }
    var first = esc(user.name.split(' ')[0]);

    var p1 = greet() + ', ' + first + '. Your agent is <span class="hl ' + h.band.k + '">' + h.band.phrase + '</span> today.';
    var leadsLine = m.cur.leads + ' leads came in this week and ' + m.cur.won + ' became customers, a conversion rate of ' + pct(m.cur.conv) + '.';
    var noData = !m.cur.spend && !m.cur.leads && !m.cur.revenue;
    var p2 = noData ? 'No numbers yet. Once your engine starts reporting, spend, leads and revenue show up here.' : can('money')
      ? 'You spent ' + money(m.cur.spend) + ' and brought in ' + money(m.cur.revenue) + ', about ' + m.cur.roas.toFixed(1) + ' times what you spent. ' + leadsLine
      : leadsLine;
    var p3 = '';
    if (can('money') && (best || worst)) {
      p3 = (best ? '<a href="#/performance">' + esc(best.c.name) + '</a> is your strongest campaign at ' + money(best.r.cpl, 2) + ' per lead. ' : '') +
           (worst ? '<a href="#/performance">' + esc(worst.c.name) + '</a> spent ' + money(worst.c.spend) + (worst.c.leads ? ' for ' + worst.c.leads + ' leads.' : ' and got no leads.') : '');
    }
    var p4 = (pend ? '<a href="#/approvals">' + pend + (pend === 1 ? ' approval is' : ' approvals are') + ' waiting for you</a>' : 'Nothing is waiting for your approval') +
             (h.failed ? ', and <a href="#/tasks?status=failed">' + h.failed + (h.failed === 1 ? ' task has' : ' tasks have') + ' failed</a>' : '') + '.';

    var C = 2 * Math.PI * 54, col = h.band.k === 'good' ? 'var(--win)' : h.band.k === 'warn' ? 'var(--warn)' : 'var(--loss)';
    var ring = '<div class="ring"><svg viewBox="0 0 132 132" width="132" height="132" role="img" aria-label="Health score ' + h.score + ' out of 100"><circle cx="66" cy="66" r="54" fill="none" stroke="var(--line-2)" stroke-width="10"/><circle cx="66" cy="66" r="54" fill="none" stroke="' + col + '" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + (h.score / 100 * C).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 66 66)"/></svg><b class="num">' + h.score + '</b></div>';
    var COL = { running: 'var(--info)', paused: 'var(--warn)', queued: 'var(--ink-3)', failed: 'var(--loss)' };
    var counts = ['running', 'paused', 'queued', 'failed'].map(function (k) {
      return '<button class="count" data-act="go" data-to="tasks?status=' + k + '" style="--c:' + COL[k] + '"><b class="num">' + cnt(k) + '</b><span><i></i>' + ST[k][0] + '</span></button>';
    }).join('');

    var d = S.daily, last7 = d.slice(-7), kpis;
    if (can('money')) {
      kpis = kpi('Spend', money(m.cur.spend), m.cur.spend, m.prev && m.prev.spend, { lower: true, series: last7.map(function (x) { return x.spend; }) }) +
        kpi('Revenue', money(m.cur.revenue), m.cur.revenue, m.prev && m.prev.revenue, { series: last7.map(function (x) { return x.revenue; }) }) +
        kpi('Cost per lead', money(m.cur.cpl, 2), m.cur.cpl, m.prev && m.prev.cpl, { lower: true, series: last7.map(function (x) { return x.leads ? x.spend / x.leads : 0; }) }) +
        kpi('Conversion', pct(m.cur.conv), m.cur.conv, m.prev && m.prev.conv, { series: last7.map(function (x) { return x.leads ? x.won / x.leads : 0; }) });
    } else {
      var fresh = S.leads.filter(function (l) { return l.stage === 'new'; }).length;
      kpis = kpi('Leads this week', m.cur.leads, m.cur.leads, m.prev && m.prev.leads, { series: last7.map(function (x) { return x.leads; }) }) +
        kpi('Customers won', m.cur.won, m.cur.won, m.prev && m.prev.won, { series: last7.map(function (x) { return x.won; }) }) +
        kpi('Conversion', pct(m.cur.conv), m.cur.conv, m.prev && m.prev.conv, { series: last7.map(function (x) { return x.leads ? x.won / x.leads : 0; }) }) +
        kpi('Waiting for a first reply', fresh, 0, null, { note: fresh ? 'Open Leads to follow up' : 'All leads contacted' });
    }

    var TONE = { win: ['var(--win)', 'check'], loss: ['var(--loss)', 'down'], risk: ['var(--warn)', 'alert'], todo: ['var(--ink-3)', 'clock'] };
    var attention = ins.length ? ins.slice(0, 5).map(function (i) {
      var t = TONE[i.tone];
      return '<div class="item" style="--c:' + t[0] + '"><span class="ti">' + icon(t[1], 16) + '</span><div class="tx"><b>' + esc(i.title) + '</b><span>' + esc(i.detail) + '</span></div>' +
        (i.action ? '<button class="btn sm go" data-act="insight" data-type="' + i.action.type + '" data-id="' + esc(i.action.id) + '">' + esc(i.action.label) + '</button>' : '') + '</div>';
    }).join('') : emptyBox('All clear', 'Nothing needs you right now.');

    var today = S.tasks.filter(function (t) { return t.day === 'today'; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; });
    var SC = { running: 'var(--info)', paused: 'var(--warn)', queued: 'var(--ink-3)', failed: 'var(--loss)', done: 'var(--win)', cancelled: 'var(--ink-3)' };
    var todayHtml = today.length ? '<div class="today">' + today.map(function (t) {
      return '<button class="row" data-act="open-task" data-id="' + t.id + '" style="--c:' + SC[t.status] + '"><time class="num">' + t.time + '</time><span class="dot"></span><span><b>' + esc(t.title) + '</b><small>' + esc(agentName(t.agent)) + ', ' + ST[t.status][0].toLowerCase() + '</small></span></button>';
    }).join('') + '</div>' : emptyBox('Nothing scheduled', 'Tasks planned for today appear here.');

    var askBar = '<button class="askbar" data-act="go" data-to="research" style="grid-column:1/-1">' + icon('search', 19) + '<span>Ask your agent to research anything, with charts and slides if you want them</span><span class="askgo">Ask AI</span></button>';
    return '<div class="grid">' + askBar +
      '<section class="card brief-card c-8"><div class="brief' + (intro ? ' intro' : '') + '"><p>' + p1 + '</p><p>' + p2 + '</p>' + (p3 ? '<p>' + p3 + '</p>' : '') + '<p>' + p4 + '</p></div></section>' +
      '<section class="card c-4"><div class="health"><h2 class="ch" style="margin:0">Is it working?</h2>' + ring + '<span class="chip t-' + h.band.k + '">' + h.band.label + '</span></div><div class="counts">' + counts + '</div></section>' +
      '<div class="kpis c-12">' + kpis + '</div>' +
      '<section class="card c-7"><div class="chead"><h2>Needs your attention</h2></div>' + attention + '</section>' +
      '<section class="card c-5"><div class="chead"><h2>Today</h2><button class="btn sm" data-act="go" data-to="tasks">All tasks</button></div>' + todayHtml + '</section>' +
    '</div>';
  }

  /* ---- tasks ---- */
  var ORDER = { failed: 0, running: 1, paused: 2, queued: 3, done: 4, cancelled: 5 };
  function taskActs(t) {
    if (!can('control')) return '';
    var b = E.blockedBy(t, S), id = ' data-id="' + t.id + '"';
    if (b && t.status !== 'done' && t.status !== 'cancelled') return '<div class="acts"><button class="btn sm primary" data-act="connect" data-id="' + b.id + '">' + (b.status === 'error' ? 'Reconnect ' : 'Connect ') + esc(b.name) + '</button></div>';
    if (t.status === 'running') return '<div class="acts"><button class="btn sm" data-act="task-pause"' + id + '>' + icon('pause', 15) + 'Pause</button></div>';
    if (t.status === 'paused' && t.note !== 'Waiting for your approval') return '<div class="acts"><button class="btn sm" data-act="task-resume"' + id + '>' + icon('play', 15) + 'Resume</button></div>';
    if (t.status === 'queued') return '<div class="acts"><button class="btn sm" data-act="task-run"' + id + '>' + icon('play', 15) + 'Run now</button></div>';
    if (t.status === 'failed') return '<div class="acts"><button class="btn sm" data-act="task-retry"' + id + '>' + icon('retry', 15) + 'Retry</button></div>';
    return '';
  }
  function taskCard(t) {
    var b = E.blockedBy(t, S);
    var barCol = t.status === 'failed' ? 'var(--loss)' : t.status === 'paused' ? 'var(--warn)' : t.status === 'done' ? 'var(--win)' : 'var(--accent)';
    var showBar = t.status !== 'done' && t.status !== 'queued' && t.status !== 'cancelled';
    return '<div class="task" role="button" tabindex="0" data-act="open-task" data-id="' + t.id + '">' +
      '<div class="top"><span class="nm">' + esc(agentName(t.agent)) + '</span>' + chip(t.status) + '</div>' +
      '<b>' + esc(t.title) + '</b>' +
      '<div class="meta"><span>' + dayLabel(t) + ' at ' + esc(t.time) + '</span>' + (t.priority === 'high' ? '<span>High priority</span>' : '') + (t.note ? '<span>' + esc(t.note) + '</span>' : '') + '</div>' +
      (showBar ? '<div class="bar" style="--c:' + barCol + '"><i data-prog="' + t.id + '" style="width:' + t.progress + '%"></i></div>' : '') +
      (t.status === 'failed' && t.error ? '<div class="err">' + icon('alert', 16) + '<span>' + esc(t.error) + '</span></div>' : '') +
      (b && t.status !== 'failed' && t.status !== 'done' ? '<div class="err warn">' + icon('plug', 16) + '<span>Needs ' + esc(b.name) + ' connected before it can run.</span></div>' : '') +
      taskActs(t) + '</div>';
  }
  function vTasks() {
    var f = route.q.status || 'all', ag = route.q.agent || 'all';
    var base = S.tasks.filter(function (t) { return ag === 'all' || t.agent === ag; });
    var list = base.filter(function (t) { return f === 'all' || t.status === f; }).sort(function (a, b) { return (ORDER[a.status] - ORDER[b.status]) || (a.time < b.time ? -1 : 1); });
    var q = function (k) { return 'tasks?status=' + k + (ag !== 'all' ? '&agent=' + ag : ''); };
    var chips = ['all', 'running', 'paused', 'queued', 'failed', 'done'].map(function (k) {
      var n = k === 'all' ? base.length : base.filter(function (t) { return t.status === k; }).length;
      return '<button class="fl" data-act="go" data-to="' + q(k) + '" aria-pressed="' + (f === k) + '">' + (k === 'all' ? 'All' : ST[k][0]) + '<span>' + n + '</span></button>';
    }).join('');
    var failed = S.tasks.filter(function (t) { return t.status === 'failed'; }).length;
    return '<div class="page-head"><div><p>What your agents are running, waiting on, and have finished.</p></div><div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<select class="in" style="width:auto;min-height:38px;padding:7px 10px" data-act="task-agent" aria-label="Filter by agent"><option value="all">All agents</option>' + S.agents.map(function (a) { return '<option value="' + a.id + '"' + (ag === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join('') + '</select>' +
      (can('control') && failed ? '<button class="btn" data-act="retry-failed">' + icon('retry', 16) + 'Retry ' + failed + ' failed</button>' : '') +
      (can('control') ? '<button class="btn primary" data-act="new-task">' + icon('plus', 16) + 'New task</button>' : '') + '</div></div>' +
      '<div class="filters" role="group" aria-label="Filter by status">' + chips + '</div>' +
      '<div class="tasks">' + (list.length ? list.map(taskCard).join('') : '<div class="card">' + emptyBox('Nothing here', 'No tasks match this filter.') + '</div>') + '</div>';
  }

  /* ---- approvals ---- */
  function approvalCard(a) {
    var c = a.ref && a.ref.type === 'campaign' ? byId(S.campaigns, a.ref.id) : null, body = '';
    if (c) {
      var r = E.rate(c, cfg.targetCpl);
      var act = a.ref.action === 'pause' ? 'Pause this campaign' : 'Increase the daily budget by 20%';
      var why = a.ref.action === 'pause'
        ? (c.leads ? money(c.spend) + ' spent in 7 days for ' + c.leads + ' leads at ' + money(r.cpl, 2) + ' each, above your target of ' + money(cfg.targetCpl, 2) + '.' : money(c.spend) + ' spent in 7 days and no leads.')
        : (money(r.cpl, 2) + ' per lead and ' + money(c.revenue) + ' back on ' + money(c.spend) + '.');
      body = '<dl class="kv"><dt>Campaign</dt><dd>' + esc(c.name) + '</dd><dt>Change</dt><dd>' + act + '</dd><dt>Why</dt><dd>' + why + '</dd><dt>Nothing changes until</dt><dd>you approve</dd></dl>';
    } else {
      body = '<textarea id="ta-' + a.id + '" aria-label="Edit before approving" ' + (canApprove(a) ? '' : 'readonly') + '>' + esc(a.text) + '</textarea>' + (canApprove(a) ? '<p class="muted small">Edit the text if you want. Your version is what gets sent.</p>' : '');
    }
    var why2 = '';
    if (!canApprove(a)) why2 = '<p class="muted small">' + icon('lock', 13) + ' ' + (a.kind === 'Ad change' ? 'Only admins can approve ad changes.' : 'Only admins and staff can approve.') + '</p>';
    return '<article class="card ap"><div class="head"><span class="chip t-info">' + esc(a.kind) + '</span><span class="muted small">' + esc(agentName(a.agent)) + ', ' + ago(a.created) + '</span><span class="chip t-' + (a.risk === 'low' ? 'good' : a.risk === 'medium' ? 'warn' : 'bad') + '" style="margin-left:auto">' + cap(a.risk) + ' risk</span></div>' +
      '<h3>' + esc(a.title) + '</h3>' + body + why2 +
      '<div class="btns"><button class="btn danger" data-act="reject" data-id="' + a.id + '"' + (canApprove(a) ? '' : ' disabled') + '>Reject</button><button class="btn primary" data-act="approve" data-id="' + a.id + '"' + (canApprove(a) ? '' : ' disabled') + '>' + icon('check', 16) + 'Approve</button></div></article>';
  }
  function vApprovals() {
    var pend = pendingApprovals();
    var done = S.approvals.filter(function (a) { return a.status !== 'pending'; }).sort(function (a, b) { return (b.decided || '') > (a.decided || '') ? 1 : -1; }).slice(0, 6);
    return '<div class="page-head"><div><p>Nothing is sent or changed until you decide.</p></div></div>' +
      '<div class="stack">' + (pend.length ? pend.map(approvalCard).join('') : '<div class="card">' + emptyBox('All clear', 'No approvals are waiting. New ones appear here as your agents draft them.') + '</div>') + '</div>' +
      (done.length ? '<div class="card" style="margin-top:var(--gap)"><div class="chead"><h2>Recently decided</h2></div>' + done.map(function (a) {
        return '<div class="item"><span class="ti" style="--c:' + (a.status === 'approved' ? 'var(--win)' : 'var(--loss)') + '">' + icon(a.status === 'approved' ? 'check' : 'x', 16) + '</span><div class="tx"><b>' + esc(a.title) + '</b><span>' + cap(a.status) + (a.by ? ' by ' + esc(a.by) : '') + ', ' + ago(a.decided) + '</span></div></div>';
      }).join('') + '</div>' : '');
  }

  /* ---- leads ---- */
  var STAGES = [['new', 'New'], ['contacted', 'Contacted'], ['qualified', 'Qualified'], ['won', 'Won'], ['lost', 'Lost']];
  function vLeads() {
    var cnt = function (k) { return S.leads.filter(function (l) { return l.stage === k; }).length; };
    var summary = STAGES.map(function (s) { return '<span class="chip t-neutral">' + s[1] + ' ' + cnt(s[0]) + '</span>'; }).join(' ');
    var rows = S.leads.length ? S.leads.map(function (l) {
      return '<div class="lead"><span class="av">' + esc(initials(l.name)) + '</span><div class="info"><b>' + esc(l.name) + '</b><span>' + esc(l.note) + '</span></div>' +
        '<div class="side-r"><span class="muted small">' + esc(l.source) + (l.campaign ? ' from ' + esc(l.campaign) : '') + ', ' + ago(l.created) + '</span>' +
        '<select class="in" data-act="lead-stage" data-id="' + l.id + '" aria-label="Stage for ' + esc(l.name) + '">' + STAGES.map(function (s) { return '<option value="' + s[0] + '"' + (l.stage === s[0] ? ' selected' : '') + '>' + s[1] + '</option>'; }).join('') + '</select></div></div>';
    }).join('') : emptyBox('No leads yet', 'New leads from Meta forms and WhatsApp appear here.');
    return '<div class="page-head"><div><p>Update the stage as you talk to people. Conversion rates are worked out from these.</p></div><button class="btn primary" data-act="add-lead">' + icon('plus', 16) + 'Add lead</button></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:var(--gap)">' + summary + '</div><div class="card">' + rows + '</div>';
  }

  /* ---- charts ---- */
  function chartW() { return window.innerWidth < 700 ? Math.max(260, window.innerWidth - 76) : 620; }
  function niceMax(v) {
    var raw = Math.max(v, 1) / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10], s = 10 * p;
    for (var i = 0; i < steps.length; i++) { if (steps[i] * p >= raw) { s = steps[i] * p; break; } }
    return s * 4;
  }
  function fmtDate(d) { return new Date(d + 'T00:00').toLocaleDateString('en', { day: 'numeric', month: 'short' }); }
  function fmtDay(d) { return new Date(d + 'T00:00').toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' }); }
  function gridAndLabels(W, H, L, R, T, B, max, fmt, days) {
    var g = '', n = days.length, i;
    for (i = 0; i <= 4; i++) { var yy = T + (H - T - B) * i / 4; g += '<line class="grid-l" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '"/><text x="' + (L - 6) + '" y="' + (yy + 4) + '" text-anchor="end">' + fmt(max * (1 - i / 4)) + '</text>'; }
    return g;
  }
  function xLabels(W, L, R, H, days, bars) {
    var n = days.length, step = Math.ceil(n / (W < 400 ? 4 : 7)), out = '', gw = (W - L - R) / n;
    days.forEach(function (d, i) {
      if (i % step !== 0 && i !== n - 1) return;
      if (i === n - 1 && (n - 1) % step !== 0 && (n - 1) - Math.floor((n - 1) / step) * step < step / 2) return;
      var x = bars ? L + gw * (i + 0.5) : L + (W - L - R) * (n > 1 ? i / (n - 1) : 0);
      out += '<text x="' + x + '" y="' + (H - 6) + '" text-anchor="middle">' + fmtDate(d.date) + '</text>';
    });
    return out;
  }
  function lineChart(id, days, key, fmt, name, lab) {
    var W = chartW(), H = 200, L = 36, R = 10, T = 10, B = 24, n = days.length;
    var vals = days.map(function (d) { return d[key]; });
    var max = niceMax(Math.max.apply(null, vals) * 1.05);
    var X = function (i) { return L + (W - L - R) * (n > 1 ? i / (n - 1) : 0); }, Y = function (v) { return T + (H - T - B) * (1 - v / max); };
    var pts = vals.map(function (v, i) { return X(i).toFixed(1) + ',' + Y(v).toFixed(1); });
    var area = 'M' + X(0).toFixed(1) + ',' + Y(0) + ' L' + pts.join(' L') + ' L' + X(n - 1).toFixed(1) + ',' + Y(0) + ' Z';
    charts[id] = {
      W: W, n: n, idx: function (px) { return Math.max(0, Math.min(n - 1, Math.round((px - L) / ((W - L - R) / (n - 1))))); },
      cx: X, ty: function (i) { return Y(vals[i]); },
      rows: days.map(function (d, i) { return { label: fmtDay(d.date), vals: [{ name: name, text: fmt(vals[i]), c: 'var(--accent-text)' }] }; })
    };
    return '<div class="chart" data-chart="' + id + '"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(lab) + '">' +
      gridAndLabels(W, H, L, R, T, B, max, fmt, days) + xLabels(W, L, R, H, days, false) +
      '<path d="' + area + '" fill="var(--accent)" opacity=".12"/><polyline points="' + pts.join(' ') + '" fill="none" stroke="var(--accent-text)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>' +
      '<line class="xh" y1="' + T + '" y2="' + (H - B) + '" x1="0" x2="0" hidden/><circle class="hd" r="4.5" fill="var(--accent-text)" stroke="var(--surface)" stroke-width="2" hidden/></svg><div class="tip" hidden></div></div>';
  }
  function topRound(x, y, w, h, r) {
    x = +x; y = +y; w = +w; h = +h;
    if (!(h > 0)) return '';
    r = Math.min(r, w / 2, h);
    return 'M' + x + ',' + (y + h) + ' V' + (y + r) + ' Q' + x + ',' + y + ' ' + (x + r) + ',' + y + ' H' + (x + w - r) + ' Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + ' V' + (y + h) + ' Z';
  }
  function barChart(id, days, lab) {
    var W = chartW(), H = 210, L = 54, R = 8, T = 10, B = 24, n = days.length, gw = (W - L - R) / n;
    var mx = Math.max.apply(null, days.map(function (d) { return Math.max(d.spend, d.revenue); }));
    var max = niceMax(mx * 1.05), Y = function (v) { return T + (H - T - B) * (1 - v / max); };
    var bw = Math.max(3, Math.min(14, (gw - 6) / 2 - 1)), bars = '';
    days.forEach(function (d, i) {
      var cx = L + gw * (i + 0.5), x1 = cx - bw - 1, x2 = cx + 1, base = T + (H - T - B);
      bars += '<path d="' + topRound(x1.toFixed(1), Y(d.revenue).toFixed(1), bw, (base - Y(d.revenue)).toFixed(1), 3) + '" fill="var(--s-rev)"/>';
      bars += '<path d="' + topRound(x2.toFixed(1), Y(d.spend).toFixed(1), bw, (base - Y(d.spend)).toFixed(1), 3) + '" fill="var(--s-spend)"/>';
    });
    charts[id] = {
      W: W, n: n, idx: function (px) { return Math.max(0, Math.min(n - 1, Math.floor((px - L) / gw))); },
      cx: function (i) { return L + gw * (i + 0.5); }, ty: function (i) { return Y(Math.max(days[i].spend, days[i].revenue)); },
      rows: days.map(function (d) { return { label: fmtDay(d.date), vals: [{ name: 'Revenue', text: money(d.revenue), c: 'var(--s-rev)' }, { name: 'Spend', text: money(d.spend), c: 'var(--s-spend)' }] }; })
    };
    return '<div class="chart" data-chart="' + id + '"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(lab) + '">' +
      gridAndLabels(W, H, L, R, T, B, max, moneyShort, days) + xLabels(W, L, R, H, days, true) + bars +
      '<line class="xh" y1="' + T + '" y2="' + (H - B) + '" x1="0" x2="0" hidden/></svg><div class="tip" hidden></div></div>';
  }
  function attachCharts() {
    $$('.chart[data-chart]').forEach(function (el) {
      var c = charts[el.dataset.chart]; if (!c) return;
      var svg = el.querySelector('svg'), xh = el.querySelector('.xh'), dot = el.querySelector('.hd'), tip = el.querySelector('.tip');
      function show(e) {
        var r = svg.getBoundingClientRect(), k = r.width / c.W, i = c.idx((e.clientX - r.left) / k), row = c.rows[i], x = c.cx(i);
        xh.setAttribute('x1', x); xh.setAttribute('x2', x); xh.removeAttribute('hidden');
        if (dot) { dot.setAttribute('cx', x); dot.setAttribute('cy', c.ty(i)); dot.removeAttribute('hidden'); }
        tip.innerHTML = '<b>' + row.label + '</b>' + row.vals.map(function (v) { return '<div><i style="background:' + v.c + '"></i>' + v.name + ' <b style="display:inline">' + v.text + '</b></div>'; }).join('');
        tip.removeAttribute('hidden');
        var left = Math.max(70, Math.min(r.width - 70, x * k));
        tip.style.left = left + 'px'; tip.style.top = (c.ty(i) * k - 6) + 'px';
      }
      function hide() { xh.setAttribute('hidden', ''); if (dot) dot.setAttribute('hidden', ''); tip.setAttribute('hidden', ''); }
      el.addEventListener('pointermove', show); el.addEventListener('pointerdown', show); el.addEventListener('pointerleave', hide);
    });
  }

  /* ---- performance ---- */
  function vPerformance() {
    charts = {};
    var m = E.metrics(S, range), cur = m.cur, p = m.prev, days = m.days;
    var within = cur.cpl <= cfg.targetCpl;
    var k1 = kpi('Spend', money(cur.spend), cur.spend, p && p.spend, { lower: true }) + kpi('Revenue', money(cur.revenue), cur.revenue, p && p.revenue) +
      kpi('Return on spend', cur.roas.toFixed(1) + 'x', cur.roas, p && p.roas, { note: 'Revenue for every 1 spent' }) + kpi('Cost per lead', money(cur.cpl, 2), cur.cpl, p && p.cpl, { lower: true });
    var k2 = kpi('Leads', cur.leads, cur.leads, p && p.leads) + kpi('Customers won', cur.won, cur.won, p && p.won) +
      kpi('Conversion', pct(cur.conv), cur.conv, p && p.conv) + kpi('Target cost per lead', money(cfg.targetCpl, 2), 0, null, { note: within ? 'You are inside target' : 'You are above target' });

    var funnelRows = [['Leads', cur.leads], ['Contacted', Math.round(cur.leads * 0.79)], ['Qualified', Math.round(cur.leads * 0.39)], ['Customers', cur.won]];
    var funnel = '<div class="funnel">' + funnelRows.map(function (r) {
      return '<div class="fr"><div class="lab"><b style="font-weight:500">' + r[0] + '</b><span class="num">' + r[1] + ' (' + pct(cur.leads ? r[1] / cur.leads : 0) + ')</span></div><div class="tr"><i style="width:' + Math.max(2, (cur.leads ? r[1] / cur.leads : 0) * 100) + '%"></i></div></div>';
    }).join('') + '</div>';

    var rows = S.campaigns.map(function (c) {
      var r = E.rate(c, cfg.targetCpl), act = '';
      if (can('control')) {
        if (r.tag === 'loss') act = '<button class="btn sm" data-act="insight" data-type="pauseCampaign" data-id="' + c.id + '">Propose a pause</button>';
        else if (r.tag === 'win') act = '<button class="btn sm" data-act="insight" data-type="scaleCampaign" data-id="' + c.id + '">Raise budget 20%</button>';
        else if (r.tag === 'paused') act = '<button class="btn sm" data-act="insight" data-type="resumeCampaign" data-id="' + c.id + '">Resume</button>';
      }
      return '<tr><td><b style="font-weight:600">' + esc(c.name) + '</b></td><td class="r">' + money(c.spend) + '</td><td class="r">' + c.leads + '</td><td class="r">' + (r.cpl == null ? 'None' : money(r.cpl, 2)) + '</td><td class="r">' + money(c.revenue) + '</td><td>' + tagChip(r) + '</td><td>' + act + '</td></tr>';
    }).join('');

    var visual;
    if (!days.length) {
      visual = '<section class="card c-12">' + emptyBox('No numbers yet', 'Daily spend, leads and revenue appear here once your engine starts sending them.') + '</section>';
    } else if (ui.perfTable) {
      visual = '<section class="card c-12"><div class="chead"><h2>Daily numbers</h2></div><div class="tscroll"><table class="tbl"><thead><tr><th>Date</th><th class="r">Spend</th><th class="r">Revenue</th><th class="r">Leads</th><th class="r">Customers</th></tr></thead><tbody>' +
        days.slice().reverse().map(function (d) { return '<tr><td>' + fmtDay(d.date) + '</td><td class="r">' + money(d.spend) + '</td><td class="r">' + money(d.revenue) + '</td><td class="r">' + d.leads + '</td><td class="r">' + d.won + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
    } else {
      visual = '<section class="card c-6"><div class="chead"><h2>Leads per day</h2></div>' + lineChart('leads', days, 'leads', function (v) { return String(Math.round(v)); }, 'Leads', 'Leads per day over the last ' + range + ' days') + '</section>' +
        '<section class="card c-6"><div class="chead"><h2>Revenue and spend per day</h2><div class="legend"><span><i style="background:var(--s-rev)"></i>Revenue</span><span><i style="background:var(--s-spend)"></i>Spend</span></div></div>' + barChart('money', days, 'Revenue and spend per day over the last ' + range + ' days') + '</section>';
    }

    return '<div class="page-head"><div><p>Where money goes, what comes back, and which campaigns to change.</p></div><div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<div class="seg" role="group" aria-label="Time range"><button data-act="range" data-v="7" aria-pressed="' + (range === 7) + '">7 days</button><button data-act="range" data-v="14" aria-pressed="' + (range === 14) + '">14 days</button></div>' +
      '<button class="btn" data-act="perf-table">' + icon('table', 16) + (ui.perfTable ? 'Show charts' : 'View as table') + '</button></div></div>' +
      '<div class="grid"><div class="kpis c-12">' + k1 + '</div><div class="kpis c-12">' + k2 + '</div>' + visual +
      '<section class="card c-5"><div class="chead"><h2>From lead to customer</h2></div>' + funnel + '</section>' +
      '<section class="card c-7"><div class="chead"><h2>Campaigns, last 7 days</h2></div><div class="tscroll"><table class="tbl"><thead><tr><th>Campaign</th><th class="r">Spend</th><th class="r">Leads</th><th class="r">Per lead</th><th class="r">Revenue</th><th>Verdict</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></section></div>';
  }

  /* ---- agents ---- */
  var AGENT_CONN = { meta: ['ads', 'leads'], respond: ['inbox', 'followup'], facebook: ['social'], sheets: ['leads', 'reports'], gmail: ['email'], canva: ['content'], tiktok: ['social'], x: ['social'] };
  function vAgents() {
    var cards = S.agents.map(function (a) {
      var tasks = S.tasks.filter(function (t) { return t.agent === a.id && t.day === 'today'; }).length;
      var bar = a.health >= 85 ? 'var(--win)' : a.health >= 60 ? 'var(--warn)' : 'var(--loss)';
      var blocked = S.tasks.filter(function (t) { return t.agent === a.id && E.blockedBy(t, S); })[0];
      var bc = blocked ? E.blockedBy(blocked, S) : null;
      var btn = '';
      if (can('control')) {
        if (bc) btn = '<button class="btn sm primary" data-act="connect" data-id="' + bc.id + '">' + (bc.status === 'error' ? 'Reconnect ' : 'Connect ') + esc(bc.name) + '</button>';
        else if (a.status === 'active') btn = '<button class="btn sm" data-act="agent-pause" data-id="' + a.id + '">' + icon('pause', 15) + 'Pause</button>';
        else if (a.status === 'paused' || a.status === 'idle') btn = '<button class="btn sm" data-act="agent-resume" data-id="' + a.id + '">' + icon('play', 15) + (a.status === 'idle' ? 'Start' : 'Resume') + '</button>';
      }
      return '<article class="card mini"><div class="nm"><h3>' + esc(a.name) + '</h3><span class="chip t-' + a.status + '">' + AGENT_ST[a.status] + '</span></div><p>' + esc(a.role) + '</p>' +
        '<div><div class="muted small" style="display:flex;justify-content:space-between"><span>Health</span><span class="num">' + a.health + '%</span></div><div class="bar" style="--c:' + bar + ';margin-top:6px"><i style="width:' + a.health + '%"></i></div></div>' +
        '<div class="foot"><span>' + tasks + (tasks === 1 ? ' task today' : ' tasks today') + ', ' + (a.last == null ? 'not run yet' : 'last run ' + minsText(a.last)) + '</span></div>' +
        '<div class="foot"><button class="btn sm" data-act="go" data-to="tasks?agent=' + a.id + '">See tasks</button>' + btn + '</div></article>';
    }).join('');
    return '<div class="page-head"><div><p>' + cfg.brand + ' works as ' + S.agents.length + ' specialists. Each one has a job, a health score and a task list.</p></div></div><div class="cards">' + cards + '</div>';
  }

  /* ---- connectors ---- */
  function connCard(c) {
    var chipT = c.status === 'connected' ? '<span class="chip t-win">' + icon('check', 13) + 'Connected</span>' : c.status === 'error' ? '<span class="chip t-loss">' + icon('alert', 13) + 'Needs attention</span>' : '<span class="chip t-neutral">Not connected</span>';
    var btn = c.status === 'connected' ? '<button class="btn sm" data-act="connect" data-id="' + c.id + '">Manage</button>' : '<button class="btn sm primary" data-act="connect" data-id="' + c.id + '">' + (c.status === 'error' ? 'Reconnect' : 'Connect') + '</button>';
    return '<article class="card mini"><div class="nm"><h3>' + esc(c.name) + '</h3>' + chipT + '</div><p>' + esc(c.desc) + '</p>' +
      '<div class="foot"><span>' + esc(c.category) + ', powers ' + esc(c.powers) + '</span></div><div class="foot"><span>' + (c.status === 'available' ? 'Not set up yet' : c.status === 'error' ? esc(c.last) : (c.last ? 'Last checked ' + esc(c.last) : 'Connected')) + '</span>' + (can('connect') ? btn : '') + '</div></article>';
  }
  function vConnectors() {
    var g = function (st) { return S.connectors.filter(function (c) { return c.status === st; }); };
    var sec = function (t, list) { return list.length ? '<h2 class="group-h">' + t + '</h2><div class="cards">' + list.map(connCard).join('') + '</div>' : ''; };
    return '<div class="page-head"><div><p>Tasks tell you which connector they need before they run. Connect a tool once and every agent can use it.</p></div></div>' +
      sec('Needs attention', g('error')) + sec('Connected', g('connected')) + sec('Available to connect', g('available'));
  }

  /* ---- activity, team, settings ---- */
  var ACT_ICON = { lead: 'users', approval: 'checkc', task: 'tasks', error: 'alert', connector: 'plug', team: 'shield', settings: 'sliders' };
  var ACT_COL = { error: 'var(--loss)', lead: 'var(--win)', approval: 'var(--info)', connector: 'var(--info)' };
  function vActivity() {
    var rows = S.activity.length ? S.activity.map(function (a) {
      return '<div class="item" style="--c:' + (ACT_COL[a.type] || 'var(--ink-3)') + '"><span class="ti">' + icon(ACT_ICON[a.type] || 'clock', 16) + '</span><div class="tx"><b>' + esc(a.text) + '</b><span>' + esc(a.who) + ', ' + ago(a.t) + '</span></div></div>';
    }).join('') : emptyBox('No activity yet', 'Everything your agents and team do is recorded here.');
    return '<div class="page-head"><div><p>A record of what your agents and team did, newest first.</p></div></div><div class="card">' + rows + '</div>';
  }
  function vTeam() {
    var rows = S.team.map(function (u) {
      var me = u.id === user.id;
      return '<tr><td><div style="display:flex;align-items:center;gap:10px"><span class="av">' + esc(initials(u.name)) + '</span><div><b style="font-weight:600">' + esc(u.name) + (me ? ' (you)' : '') + '</b><div class="muted small">' + esc(u.email) + '</div></div></div></td>' +
        '<td><select class="in" style="width:auto;min-height:36px;padding:5px 10px" data-act="role" data-id="' + u.id + '" aria-label="Role for ' + esc(u.name) + '"' + (me ? ' disabled' : '') + '>' + (u.role === 'pending' ? ['pending', 'staff', 'dev', 'admin'] : ['admin', 'dev', 'staff']).map(function (r) { return '<option value="' + r + '"' + (u.role === r ? ' selected' : '') + '>' + (r === 'pending' ? 'Waiting: choose a role' : ROLE_LABEL[r]) + '</option>'; }).join('') + '</select></td>' +
        '<td><span class="chip t-' + (u.status === 'Active' ? 'win' : 'neutral') + '">' + u.status + '</span></td><td class="muted small">' + (u.last ? ago(u.last) : 'Not yet') + '</td></tr>';
    }).join('');
    var yes = function (v) { return v ? 'Yes' : 'No'; }, row = function (l, a, d, s) { return '<tr><td>' + l + '</td><td>' + yes(a) + '</td><td>' + yes(d) + '</td><td>' + yes(s) + '</td></tr>'; };
    return '<div class="page-head"><div><p>Who can sign in and what they can do.</p></div><button class="btn primary" data-act="invite">' + icon('plus', 16) + 'Invite someone</button></div>' +
      '<div class="stack"><section class="card"><div class="tscroll"><table class="tbl"><thead><tr><th>Member</th><th>Role</th><th>Status</th><th>Last active</th></tr></thead><tbody>' + rows + '</tbody></table></div></section>' +
      '<section class="card"><div class="chead"><h2>What each role can do</h2></div><div class="tscroll"><table class="tbl"><thead><tr><th></th><th>Admin</th><th>Developer</th><th>Staff</th></tr></thead><tbody>' +
      row('See numbers and money', 1, 1, 0) + row('Approve replies and posts', 1, 0, 1) + row('Approve ad changes', 1, 0, 0) + row('Pause, resume and retry tasks', 1, 1, 0) + row('Connect tools', 1, 1, 0) + row('See technical logs', 1, 1, 0) + row('Change settings', 1, 1, 0) + row('Manage the team', 1, 0, 0) +
      '</tbody></table></div></section></div>';
  }
  var ACCENTS = [['Emerald', '#0E7C4A'], ['Ink blue', '#2B5FAE'], ['Plum', '#7A3E9D'], ['Teal', '#0F766E'], ['Slate', '#33414D'], ['Gold', '#9A6B00']];
  function vSettings() {
    var sw = function (path, on) { return '<label class="switch"><input type="checkbox" data-set="' + path + '"' + (on ? ' checked' : '') + '><span></span></label>'; };
    var row = function (t, d, ctl) { return '<div class="set-row"><div class="tx"><b>' + t + '</b><span>' + d + '</span></div><div class="ctl">' + ctl + '</div></div>'; };
    var seg = function (k, opts) { return '<div class="seg" role="group">' + opts.map(function (o) { return '<button data-act="set" data-k="' + k + '" data-v="' + o[0] + '" aria-pressed="' + (cfg[k] === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>'; };
    var sw2 = ACCENTS.map(function (a) { return '<button class="sw" style="--c:' + a[1] + '" data-act="accent" data-c="' + a[1] + '" aria-label="' + a[0] + '" aria-pressed="' + (cfg.accent.toLowerCase() === a[1].toLowerCase()) + '"></button>'; }).join('') + '<input class="sw-custom" type="color" data-set="accent" value="' + cfg.accent + '" aria-label="Pick your own colour">';
    return '<div class="stack" style="max-width:760px">' +
      '<section class="card"><div class="chead"><h2>Brand and look</h2></div>' +
        row('Product name', 'Shown in the sidebar and sign-in screen. Rename it for each client.', '<input class="in" data-set="brand" value="' + esc(cfg.brand) + '" maxlength="40">') +
        row('Accent colour', 'Used for buttons and highlights. Green and red keep their meaning.', '<div class="swatches">' + sw2 + '</div>') +
        row('Theme', 'Follow the phone, or choose.', seg('theme', [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']])) +
        row('Density', 'Compact fits more on screen.', seg('density', [['comfortable', 'Comfortable'], ['compact', 'Compact']])) +
        row('Currency', 'Shown on every amount. Demo figures convert at a fixed rate; live figures come in your own currency.', '<select class="in" data-set="currency">' + CURR.map(function (c) { return '<option value="' + c[0] + '"' + (cfg.currency === c[0] ? ' selected' : '') + '>' + c[0] + ' ' + c[1] + '</option>'; }).join('') + '</select>') +
      '</section>' +
      '<section class="card"><div class="chead"><h2>Targets</h2></div>' + row('Target cost per lead', 'Campaigns above this are flagged. Far above it, they are marked as losing money.', '<input class="in" type="number" min="0" step="' + (rateOf() >= 100 ? 100 : 0.5) + '" data-set="targetCpl" value="' + (Math.round(cfg.targetCpl * rateOf() * 100) / 100) + '">') + '</section>' +
      '<section class="card"><div class="chead"><h2>Ask me before</h2></div>' +
        row('Changing ads', 'Pausing or scaling a campaign always waits for an approval.', sw('ask.ads', cfg.ask.ads)) +
        row('Publishing posts', 'Applies to the Content and Social agents once the engine is connected.', sw('ask.posts', cfg.ask.posts)) +
        row('Replying to customers', 'Applies to the Inbox agent once the engine is connected.', sw('ask.replies', cfg.ask.replies)) +
      '</section>' +
      '<section class="card"><div class="chead"><h2>Notifications</h2></div>' +
        row('Alerts on this device', 'Approvals, failed tasks and new leads, even when the app is closed.', sw('notify.push', DB.demo ? cfg.notify.push : devPushOn())) +
        row('Alerts on WhatsApp', 'Sent through the engine when it is connected.', sw('notify.whatsapp', cfg.notify.whatsapp)) +
        row('Daily email digest', 'A short summary each morning.', sw('notify.email', cfg.notify.email)) +
        row('Try it on this device', 'On iPhone, add the app to your Home Screen first.', '<button class="btn" data-act="test-notify">' + icon('bell', 16) + 'Send a test</button>') +
      '</section>' +
      '<section class="card"><div class="chead"><h2>Account</h2></div>' +
        (isStandalone() ? '' : row('Install the app', 'Put it on your home screen or desktop so it opens like any other app.', '<button class="btn" data-act="install">' + icon('download', 16) + 'Install</button>')) +
        row('App tour', 'A quick walk through every screen.', '<button class="btn" data-act="tour">' + icon('help', 16) + 'Take the tour</button>') +
        (DB.demo ? row('Reset demo data', 'Puts every task, lead and approval back to the starting demo.', '<button class="btn" data-act="reset-demo">Reset</button>') : '') +
        row('Signed in as', esc(user.name) + ', ' + ROLE_LABEL[user.role], '<button class="btn" data-act="signout">' + icon('logout', 16) + 'Sign out</button>') +
      '</section></div>';
  }

  /* ============ charts, slides and presentations ============ */
  function cleanCharts(arr) {
    return (Array.isArray(arr) ? arr : []).map(function (c) {
      if (!c || (c.type !== 'bar' && c.type !== 'line') || !Array.isArray(c.labels) || !Array.isArray(c.values)) return null;
      var n = Math.min(c.labels.length, c.values.length, 12), labels = [], values = [];
      for (var i = 0; i < n; i++) { var v = Number(c.values[i]); if (isFinite(v) && c.values[i] !== null && c.values[i] !== '') { labels.push(String(c.labels[i]).slice(0, 40)); values.push(v); } }
      if (values.length < 2) return null;
      return { type: c.type, title: String(c.title || '').slice(0, 120), unit: String(c.unit || '').slice(0, 12), labels: labels, values: values, note: String(c.note || '').slice(0, 200) };
    }).filter(Boolean).slice(0, 4);
  }
  function cleanSlides(arr, nCharts) {
    return (Array.isArray(arr) ? arr : []).map(function (x) {
      if (!x || typeof x.title !== 'string') return null;
      var ci = Number.isInteger(x.chart) && x.chart >= 0 && x.chart < nCharts ? x.chart : null;
      return { title: x.title.slice(0, 120), bullets: (Array.isArray(x.bullets) ? x.bullets : []).map(function (b) { return String(b).slice(0, 220); }).filter(Boolean).slice(0, 6), chart: ci };
    }).filter(Boolean).slice(0, 10);
  }
  function fmtVal(v, u) {
    var t = Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : String(Math.round(v * 100) / 100);
    if (u === '%') return t + '%';
    return u ? u + (u.length > 1 ? ' ' : '') + t : t;
  }
  function trunc(t, n) { t = String(t); return t.length > n ? t.slice(0, n - 1) + '…' : t; }
  function barSvg(c) {
    var n = c.values.length, rowH = 34, W = 560, lab = 170, pad = 70, H = n * rowH + 6, max = Math.max.apply(null, c.values.map(Math.abs)) || 1, o = '';
    c.labels.forEach(function (l, i) {
      var y = i * rowH + 3, w = Math.max(3, (W - lab - pad) * Math.abs(c.values[i]) / max);
      o += '<text x="0" y="' + (y + rowH / 2 + 4) + '" class="cl">' + esc(trunc(l, 25)) + '</text><rect x="' + lab + '" y="' + (y + 5) + '" width="' + w.toFixed(1) + '" height="' + (rowH - 12) + '" rx="5" class="cb"/><text x="' + (lab + w + 7).toFixed(1) + '" y="' + (y + rowH / 2 + 4) + '" class="cv">' + esc(fmtVal(c.values[i], c.unit)) + '</text>';
    });
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(c.title) + '">' + o + '</svg>';
  }
  function lineSvg(c) {
    var W = 560, H = 230, L = 46, R = 22, T = 16, B = 36, n = c.values.length;
    var lo = Math.min.apply(null, c.values), hi = Math.max.apply(null, c.values), span = (hi - lo) || Math.abs(hi) || 1; lo -= span * 0.08; hi += span * 0.08;
    var X = function (i) { return L + (W - L - R) * i / (n - 1); }, Y = function (v) { return T + (H - T - B) * (1 - (v - lo) / (hi - lo)); }, o = '';
    for (var g = 0; g < 4; g++) { var gv = lo + (hi - lo) * g / 3, gy = Y(gv).toFixed(1); o += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + gy + '" y2="' + gy + '" class="cg"/><text x="' + (L - 6) + '" y="' + (+gy + 4) + '" text-anchor="end" class="cl sm">' + esc(fmtVal(gv, c.unit)) + '</text>'; }
    o += '<polyline class="cp" fill="none" points="' + c.values.map(function (v, i) { return X(i).toFixed(1) + ',' + Y(v).toFixed(1); }).join(' ') + '"/>';
    var step = Math.ceil(n / 6);
    c.values.forEach(function (v, i) {
      o += '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="4" class="cd"/>';
      if (n <= 8 || i === n - 1) o += '<text x="' + X(i).toFixed(1) + '" y="' + (Y(v) - 9).toFixed(1) + '" text-anchor="middle" class="cv sm">' + esc(fmtVal(v, c.unit)) + '</text>';
      if (i % step === 0 || i === n - 1) o += '<text x="' + X(i).toFixed(1) + '" y="' + (H - 12) + '" text-anchor="middle" class="cl sm">' + esc(trunc(c.labels[i], 10)) + '</text>';
    });
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(c.title) + '">' + o + '</svg>';
  }
  function chartHtml(c) { return '<figure class="fig"><figcaption>' + esc(c.title) + '</figcaption>' + (c.type === 'line' ? lineSvg(c) : barSvg(c)) + (c.note ? '<p class="muted small">' + esc(c.note) + '</p>' : '') + '</figure>'; }

  var deck = null;
  function deckModel(q) {
    var r = parseAnswer(q.answer), out = [{ kind: 'title', title: q.text, sub: cfg.brand + ', ' + new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) }], used = {};
    r.slides.forEach(function (x) { if (x.chart != null) used[x.chart] = 1; out.push({ kind: 'content', title: x.title, bullets: x.bullets, chart: x.chart != null ? r.charts[x.chart] : null }); });
    r.charts.forEach(function (c, i) { if (!used[i]) out.push({ kind: 'content', title: c.title, bullets: [], chart: c }); });
    if (r.sources.length || r.caveats) out.push({ kind: 'sources', title: 'Sources and things to check', bullets: r.caveats ? [r.caveats] : [], sources: r.sources });
    return out;
  }
  function slideHtml(sl, i) {
    var inner;
    if (sl.kind === 'title') inner = '<h1>' + esc(sl.title) + '</h1><p class="sub">' + esc(sl.sub) + '</p>';
    else if (sl.kind === 'sources') inner = '<h2>' + esc(sl.title) + '</h2>' + (sl.bullets.length ? '<ul>' + sl.bullets.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') + '</ul>' : '') + '<ol class="srcl">' + sl.sources.map(function (x) { return '<li>' + esc(x.title || host(x.url)) + ' <span>' + esc(x.url) + '</span></li>'; }).join('') + '</ol>';
    else inner = '<h2>' + esc(sl.title) + '</h2><div class="sbody' + (sl.chart ? ' two' : '') + '">' + (sl.bullets.length ? '<ul>' + sl.bullets.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') + '</ul>' : '') + (sl.chart ? chartHtml(sl.chart) : '') + '</div>';
    return '<section class="slide k-' + sl.kind + (i === deck.i ? ' on' : '') + '" aria-label="Slide ' + (i + 1) + '">' + inner + '</section>';
  }
  function openDeck(id) {
    var q = byId(S.questions, id); if (!q) return;
    deck = { q: q, slides: deckModel(q), i: 0 };
    var el = document.createElement('div'); el.id = 'deck'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Presentation');
    el.innerHTML = '<div class="deck-ui"><button class="btn sm" data-act="deck-close">' + icon('x', 15) + 'Close</button><span class="deck-count" aria-live="polite"></span><span class="deck-ex"><button class="btn sm" data-act="deck-pdf">PDF</button><button class="btn sm" data-act="deck-pptx">PowerPoint</button></span></div>' +
      '<div class="deck-stage">' + deck.slides.map(slideHtml).join('') + '</div>' +
      '<div class="deck-nav"><button class="btn" data-act="deck-prev" aria-label="Previous slide">' + icon('chevron', 18).replace('<svg', '<svg style="transform:rotate(180deg)"') + '</button><button class="btn primary" data-act="deck-next" aria-label="Next slide">' + icon('chevron', 18) + '</button></div>';
    document.body.appendChild(el); document.body.classList.add('deck-open');
    var x0 = null;
    el.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    el.addEventListener('touchend', function (e) { if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) deckStep(dx < 0 ? 1 : -1); }, { passive: true });
    deckStep(0); var cb = el.querySelector('[data-act="deck-close"]'); if (cb) cb.focus();
  }
  function deckStep(d) {
    if (!deck) return;
    deck.i = Math.max(0, Math.min(deck.slides.length - 1, deck.i + d));
    $$('#deck .slide').forEach(function (n, i) { n.classList.toggle('on', i === deck.i); });
    var c = $('#deck .deck-count'); if (c) c.textContent = (deck.i + 1) + ' of ' + deck.slides.length;
    var p = $('#deck [data-act="deck-prev"]'), nx = $('#deck [data-act="deck-next"]'); if (p) p.disabled = deck.i === 0; if (nx) nx.disabled = deck.i === deck.slides.length - 1;
  }
  function closeDeck() { var el = $('#deck'); if (el) el.remove(); document.body.classList.remove('deck-open'); deck = null; }
  function fileBase() { return (deck ? deck.q.text : 'research').replace(/[^A-Za-z0-9 ]+/g, '').trim().slice(0, 50).replace(/\s+/g, '-') || 'research'; }
  function loadScript(src) {
    return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { no(new Error('Could not load the PowerPoint maker. Check your connection.')); }; document.head.appendChild(s); });
  }
  async function exportPptx() {
    if (!deck) return;
    toast('Building your PowerPoint…');
    try {
      if (!window.PptxGenJS) await loadScript('pptxgen.bundle.js');
      var P = new window.PptxGenJS(), acc = String(cfg.accent || '#0E7A53').replace('#', ''); P.layout = 'LAYOUT_WIDE'; P.title = deck.q.text;
      deck.slides.forEach(function (sl) {
        var s = P.addSlide(); s.background = { color: 'FFFFFF' };
        if (sl.kind === 'title') {
          s.background = { color: acc };
          s.addText(sl.title, { x: 0.7, y: 2.0, w: 11.9, h: 2.2, fontSize: 38, bold: true, color: 'FFFFFF', valign: 'middle' });
          s.addText(sl.sub, { x: 0.7, y: 4.4, w: 11.9, h: 0.6, fontSize: 18, color: 'FFFFFF' });
          return;
        }
        s.addText(sl.title, { x: 0.6, y: 0.35, w: 12.1, h: 0.95, fontSize: 28, bold: true, color: '14201A', valign: 'middle' });
        if (sl.kind === 'sources') {
          var lines = sl.bullets.map(function (b) { return { text: b, options: { bullet: true, breakLine: true } }; }).concat(sl.sources.map(function (x) { return { text: (x.title || host(x.url)) + '  ' + x.url, options: { bullet: true, breakLine: true } }; }));
          if (lines.length) s.addText(lines, { x: 0.6, y: 1.5, w: 12.1, h: 5.2, fontSize: 14, color: '3B4A42', valign: 'top' });
          return;
        }
        var hasC = !!sl.chart, bw = hasC ? 5.6 : 12.1;
        if (sl.bullets.length) s.addText(sl.bullets.map(function (b) { return { text: b, options: { bullet: true, breakLine: true } }; }), { x: 0.6, y: 1.5, w: bw, h: 5.2, fontSize: 20, color: '2A3A32', valign: 'top', paraSpaceAfter: 8 });
        if (hasC) {
          var c = sl.chart, data = [{ name: c.title || 'Data', labels: c.labels, values: c.values }];
          s.addChart(c.type === 'line' ? P.charts.LINE : P.charts.BAR, data, { x: sl.bullets.length ? 6.5 : 1.5, y: 1.5, w: sl.bullets.length ? 6.3 : 10.3, h: 5.1, barDir: 'bar', chartColors: [acc], showValue: true, valAxisLabelFontSize: 11, catAxisLabelFontSize: 12, dataLabelFontSize: 11, showLegend: false, showTitle: !!c.title, title: c.title, titleFontSize: 14 });
        }
      });
      await P.writeFile({ fileName: fileBase() + '.pptx' });
    } catch (e) { toast(e.message || 'Could not make the PowerPoint.', 'bad'); }
  }

  /* ============ research ============ */
  function parseAnswer(raw) {
    var out = { answer: '', confidence: '', sources: [], caveats: '', charts: [], slides: [] };
    if (!raw) return out;
    var t = String(raw).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    var a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) {
      try {
        var j = JSON.parse(t.slice(a, b + 1));
        if (j && typeof j.answer === 'string') {
          out.answer = j.answer; out.confidence = String(j.confidence || '').toLowerCase();
          out.caveats = typeof j.caveats === 'string' ? j.caveats : '';
          out.sources = (Array.isArray(j.sources) ? j.sources : []).filter(function (x) { return x && typeof x.url === 'string' && /^https?:\/\//i.test(x.url); }).slice(0, 8);
          out.charts = cleanCharts(j.charts);
          out.slides = cleanSlides(j.slides, out.charts.length);
          return out;
        }
      } catch (e) { /* fall through to plain text */ }
    }
    out.answer = String(raw); return out;
  }
  function proseHtml(txt) {
    return String(txt || '').split(/\n{2,}/).map(function (blk) {
      var lines = blk.split('\n').filter(function (l) { return l.trim(); });
      if (!lines.length) return '';
      if (lines.every(function (l) { return /^\s*[-*]\s+/.test(l); })) return '<ul>' + lines.map(function (l) { return '<li>' + esc(l.replace(/^\s*[-*]\s+/, '')) + '</li>'; }).join('') + '</ul>';
      return '<p>' + lines.map(esc).join('<br>') + '</p>';
    }).join('');
  }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } }
  function qCard(q) {
    var mine = !q.userId || (user && q.userId === user.id);
    var who = (!mine && q.user ? esc(q.user) + ', ' : '') + ago(q.created);
    var stale = (q.status === 'researching' || q.status === 'pending') && (Date.now() - new Date(q.created).getTime() > 300000);
    var body = '', st;
    if (q.status === 'done') {
      var r = parseAnswer(q.answer);
      var conf = r.confidence === 'high' ? '<span class="chip t-win">' + icon('check', 13) + 'High confidence</span>' : r.confidence === 'medium' ? '<span class="chip t-warn">Medium confidence</span>' : r.confidence === 'low' ? '<span class="chip t-loss">' + icon('alert', 13) + 'Low confidence, double check</span>' : '';
      st = conf;
      var deckBtns = (r.slides.length || r.charts.length) ? '<div class="acts"><button class="btn sm primary" data-act="deck-open" data-id="' + q.id + '">' + icon('play', 15) + 'Present</button></div>' : '';
      body = '<div class="ans">' + proseHtml(r.answer) + '</div>' + r.charts.map(chartHtml).join('') + deckBtns +
        (r.caveats ? '<div class="callout">' + icon('alert', 16) + '<div>' + esc(r.caveats) + '</div></div>' : '') +
        (r.sources.length ? '<div class="srcs"><b>Sources</b>' + r.sources.map(function (x) { return '<a href="' + esc(x.url) + '" target="_blank" rel="noopener noreferrer">' + esc(x.title || host(x.url)) + '<span>' + esc(host(x.url)) + '</span></a>'; }).join('') + '</div>' : '<p class="muted small">No sources were returned for this answer. Treat it with care.</p>');
    } else if (q.status === 'failed' || stale) {
      st = '<span class="chip t-loss">' + icon('alert', 13) + (stale ? 'Taking too long' : 'Could not answer') + '</span>';
      body = '<p class="muted">' + (stale ? 'This is taking longer than it should.' : 'The search did not finish.') + ' Try it again, or rephrase the question.</p><div class="acts"><button class="btn sm" data-act="ask-retry" data-id="' + q.id + '">' + icon('retry', 15) + 'Try again</button></div>';
    } else {
      st = '<span class="chip t-running">' + icon('clock', 13) + 'Researching</span>';
      body = '<p class="muted working">Searching the web and reading sources. This usually takes under a minute.</p>';
    }
    return '<article class="card qa"><div class="qa-top"><div><b class="qq">' + esc(q.text) + '</b><span class="muted small">' + who + '</span></div><div class="qa-r">' + st + '<button class="iconbtn" data-act="ask-delete" data-id="' + q.id + '" aria-label="Delete this question">' + icon('x', 16) + '</button></div></div>' + body + '</article>';
  }
  function vResearch() {
    var list = S.questions || [];
    var head = '<div class="page-head"><div><p>Ask your agent to look something up. It searches the web, reads what it finds and answers with the sources, so you can check it yourself.</p></div></div>';
    if (!DB.demo && S.researchReady === false) return head + '<div class="card"><div class="empty"><b>Research is not switched on yet</b>Your admin needs to finish one setup step. After that you can ask questions here.</div></div>';
    var form = '<div class="card ask-box"><label class="f" for="askIn" style="margin-top:0">Your question</label><textarea class="in" id="askIn" rows="3" maxlength="2000" placeholder="For example: what do real estate companies in Nigeria usually pay per lead on Facebook ads?"></textarea>' +
      '<label class="chk"><input type="checkbox" id="askDeck" checked> <span>Also make charts and slides I can present or download</span></label>' +
      '<div class="ask-foot"><span class="muted small">Answers come from the web and can be wrong. Check the sources before you act on anything important.</span><button class="btn primary" data-act="ask-send">' + icon('sparkle', 16) + 'Ask</button></div></div>';
    var rows = list.length ? list.map(qCard).join('') : '<div class="card"><div class="empty"><b>No questions yet</b>Ask something above. Your questions and answers are kept here.</div></div>';
    return head + form + '<div class="qa-list">' + rows + '</div>';
  }
  async function sendQuestion() {
    var ta = $('#askIn'); if (!ta) return;
    var text = ta.value.trim();
    if (text.length < 3) return toast('Type your question first.', 'bad');
    var btn = $('[data-act="ask-send"]'); if (btn) btn.disabled = true;
    var dk = $('#askDeck'); try { await DB.askQuestion(text, !!(dk && dk.checked)); } catch (e) { if (btn) btn.disabled = false; return toast(e.message || 'Could not send your question.', 'bad'); }
    toast('On it. Research usually takes under a minute.');
    render();
  }

  var VIEWS = { overview: vOverview, tasks: vTasks, approvals: vApprovals, leads: vLeads, research: vResearch, performance: vPerformance, agents: vAgents, connectors: vConnectors, activity: vActivity, team: vTeam, settings: vSettings };

  /* ============ render ============ */
  function parseHash() {
    var h = location.hash.replace(/^#\/?/, ''), parts = h.split('?'), q = {};
    (parts[1] || '').split('&').forEach(function (kv) { if (kv) { var p = kv.split('='); q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); } });
    return { view: parts[0] || 'overview', q: q };
  }
  function guard() {
    var ok = navItems().map(function (n) { return n.id; });
    if (ok.indexOf(route.view) < 0) route = { view: 'overview', q: {} };
  }
  function render() {
    if (!user) return;
    guard();
    var y = window.scrollY;
    renderApp();
    var main = $('#main');
    main.innerHTML = VIEWS[route.view]();
    attachCharts();
    window.scrollTo(0, y);
    if (ovl && ovl.kind === 'drawer' && ovl.id != null) refreshTask();
    tourDraw();
  }
  function go(to) {
    var target = '#/' + to;
    if (location.hash === target) { route = parseHash(); render(); } else { location.hash = target; }
  }
  window.addEventListener('hashchange', function () { if (!user) return; route = parseHash(); render(); window.scrollTo(0, 0); });

  /* ============ task drawer ============ */
  function taskDrawerHtml(t) {
    var b = E.blockedBy(t, S), acts = '';
    if (can('control') && t.status !== 'done' && t.status !== 'cancelled') {
      if (b) acts = '<button class="btn primary" data-act="connect" data-id="' + b.id + '">' + (b.status === 'error' ? 'Reconnect ' : 'Connect ') + esc(b.name) + '</button>';
      else if (t.status === 'running') acts = '<button class="btn" data-act="task-pause" data-id="' + t.id + '">' + icon('pause', 16) + 'Pause</button>';
      else if (t.status === 'paused' && t.note !== 'Waiting for your approval') acts = '<button class="btn primary" data-act="task-resume" data-id="' + t.id + '">' + icon('play', 16) + 'Resume</button>';
      else if (t.status === 'queued') acts = '<button class="btn primary" data-act="task-run" data-id="' + t.id + '">' + icon('play', 16) + 'Run now</button>';
      else if (t.status === 'failed') acts = '<button class="btn primary" data-act="task-retry" data-id="' + t.id + '">' + icon('retry', 16) + 'Retry</button>';
    }
    if (t.note === 'Waiting for your approval') acts = '<button class="btn primary" data-act="go" data-to="approvals">Open approvals</button>';
    var callout = '';
    if (t.status === 'failed' && t.error) callout = '<div class="callout bad">' + icon('alert', 18) + '<div><b>What went wrong</b>' + esc(t.error) + '</div></div>';
    else if (b) callout = '<div class="callout">' + icon('plug', 18) + '<div><b>Needs ' + esc(b.name) + '</b>Connect it and this task can run.</div></div>';
    var logHtml = can('logs') ? '<div class="group-h">Log</div>' + (t.log.length ? '<div class="logbox">' + t.log.map(esc).join('<br>') + '</div>' : '<p class="muted small">Nothing logged yet.</p>') : '<p class="muted small" style="margin-top:14px">Technical logs are hidden for your role.</p>';
    return head(t.title, esc(agentName(t.agent))) +
      '<div class="body"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' + chip(t.status) + (t.priority === 'high' ? '<span class="chip t-warn">High priority</span>' : '') + '</div>' + callout +
      (t.status !== 'queued' && t.status !== 'cancelled' ? '<div class="bar" style="--c:' + (t.status === 'failed' ? 'var(--loss)' : t.status === 'done' ? 'var(--win)' : 'var(--accent)') + ';margin:14px 0 4px"><i data-prog="' + t.id + '" style="width:' + t.progress + '%"></i></div><div class="muted small">' + t.progress + '% complete</div>' : '') +
      '<dl class="kv" style="margin-top:14px"><dt>Scheduled</dt><dd>' + dayLabel(t) + ' at ' + esc(t.time) + '</dd><dt>Agent</dt><dd>' + esc(agentName(t.agent)) + '</dd><dt>Uses</dt><dd>' + (t.connector ? esc((byId(S.connectors, t.connector) || {}).name || t.connector) : 'Nothing external') + '</dd></dl>' + logHtml + '</div>' +
      '<footer>' + acts + '<button class="btn" data-act="close">Close</button></footer>';
  }
  function openTask(id) { var t = byId(S.tasks, id); if (!t) return; openOverlay('drawer', taskDrawerHtml(t), { id: id, label: t.title, focus: '[data-act="close"]' }); }
  function refreshTask() {
    var t = byId(S.tasks, ovl.id), p = $('#overlay .panel'); if (!t || !p) return;
    p.innerHTML = taskDrawerHtml(t);
  }

  /* ============ actions ============ */
  var CONN_FOR = { 'WhatsApp reply': 'respond', 'Social post': 'facebook', 'Email reply': 'gmail' };

  async function taskAction(act, id) {
    var t = byId(S.tasks, id); if (!t) return;
    if (!can('control')) return toast('Your role can’t change tasks.', 'bad');
    var b = E.blockedBy(t, S);
    if (act !== 'pause' && b) return openConnect(b.id);
    if (act === 'pause') {
      await DB.updateTask(id, { status: 'paused', note: 'Paused by ' + user.name });
      await DB.logTask(id, 'Paused by ' + user.name); await DB.addActivity(user.name, 'Paused: ' + t.title, 'task'); toast('Paused: ' + t.title);
    } else {
      await DB.updateTask(id, { status: 'running', progress: Math.max(t.progress, act === 'retry' ? 10 : 5), error: null, note: '' });
      await DB.logTask(id, (act === 'retry' ? 'Retried by ' : act === 'run' ? 'Started by ' : 'Resumed by ') + user.name);
      await DB.addActivity(user.name, (act === 'retry' ? 'Retried: ' : act === 'run' ? 'Started: ' : 'Resumed: ') + t.title, 'task');
      toast((act === 'retry' ? 'Retrying: ' : act === 'run' ? 'Running: ' : 'Resumed: ') + t.title);
    }
    render();
  }
  async function retryFailed() {
    if (!can('control')) return toast('Your role can’t change tasks.', 'bad');
    var list = S.tasks.filter(function (t) { return t.status === 'failed' && !E.blockedBy(t, S); });
    if (!list.length) return toast('Those tasks need a connector first. Reconnect it, then retry.', 'bad');
    for (var i = 0; i < list.length; i++) { await DB.updateTask(list[i].id, { status: 'running', progress: 10, error: null }); await DB.logTask(list[i].id, 'Retried by ' + user.name); }
    await DB.addActivity(user.name, 'Retried ' + list.length + ' failed tasks', 'task'); toast('Retrying ' + list.length + (list.length === 1 ? ' task' : ' tasks')); render();
  }
  async function decide(id, status) {
    var a = byId(S.approvals, id); if (!a || a.status !== 'pending') return;
    if (!canApprove(a)) return toast(a.kind === 'Ad change' ? 'Only admins can approve ad changes.' : 'Only admins and staff can approve.', 'bad');
    var ta = $('#ta-' + id), text = ta ? ta.value : a.text;
    await DB.decideApproval(id, status, text, user.name);
    if (status === 'approved') {
      if (a.ref && a.ref.type === 'campaign') {
        if (a.ref.action === 'pause') await DB.updateCampaign(a.ref.id, { status: 'paused' }); else await DB.updateCampaign(a.ref.id, { scaled: true });
      }
      if (a.taskId) { await DB.updateTask(a.taskId, { status: 'running', progress: 70, note: 'Approved by ' + user.name }); await DB.logTask(a.taskId, 'Approved by ' + user.name); }
      else {
        var conn = CONN_FOR[a.kind] || null, c = conn ? byId(S.connectors, conn) : null, blocked = c && c.status !== 'connected';
        await DB.addTask({ agent: a.agent, title: 'Send: ' + a.title, status: blocked ? 'queued' : 'running', progress: blocked ? 0 : 60, connector: conn, time: nowHHMM(), log: ['Approved by ' + user.name] });
      }
      toast('Approved. Your agent is on it.');
    } else {
      if (a.taskId) await DB.updateTask(a.taskId, { status: 'cancelled', note: 'Rejected by ' + user.name });
      toast('Rejected. Nothing was sent or changed.');
    }
    await DB.addActivity(user.name, (status === 'approved' ? 'Approved: ' : 'Rejected: ') + a.title, 'approval');
    render();
  }
  async function proposeCampaign(id, action) {
    var c = byId(S.campaigns, id); if (!c) return;
    if (!can('control') && !can('approve')) return toast('Your role can’t change campaigns.', 'bad');
    if (action === 'resume') { await DB.updateCampaign(id, { status: 'active' }); await DB.addActivity(user.name, 'Resumed campaign: ' + c.name, 'task'); toast('Resumed ' + c.name); return render(); }
    if (S.approvals.some(function (a) { return a.status === 'pending' && a.ref && a.ref.id === id; })) return toast('There is already an approval waiting for ' + c.name + '.');
    var title = action === 'pause' ? 'Pause ' + c.name : 'Raise ' + c.name + ' budget by 20%';
    if (cfg.ask.ads) {
      var t = await DB.addTask({ agent: 'ads', title: title, status: 'paused', progress: 20, priority: 'high', connector: 'meta', time: nowHHMM(), note: 'Waiting for your approval', log: ['Proposed by ' + user.name, 'Waiting for approval'] });
      await DB.addApproval({ kind: 'Ad change', agent: 'ads', title: title, risk: action === 'pause' ? 'medium' : 'high', ref: { type: 'campaign', id: id, action: action }, taskId: t.id });
      await DB.addActivity(user.name, 'Proposed: ' + title, 'approval'); toast('Sent to Approvals.');
    } else {
      await DB.updateCampaign(id, action === 'pause' ? { status: 'paused' } : { scaled: true });
      await DB.addActivity(user.name, title, 'task'); toast(title + ' done.');
    }
    render();
  }
  async function agentToggle(id, to) {
    if (!can('control')) return toast('Your role can’t change agents.', 'bad');
    var a = byId(S.agents, id); await DB.updateAgent(id, { status: to });
    await DB.addActivity(user.name, (to === 'paused' ? 'Paused ' : 'Started ') + a.name, 'task'); toast((to === 'paused' ? 'Paused ' : 'Started ') + a.name); render();
  }
  async function newTaskFrom(agent, title, runNow) {
    if (!can('control')) return toast('Your role can’t create tasks.', 'bad');
    var c = null; var t = await DB.addTask({ agent: agent, title: title, status: runNow ? 'running' : 'queued', progress: runNow ? 5 : 0, time: nowHHMM(), log: ['Created by ' + user.name] });
    await DB.addActivity(user.name, 'Created a task for the ' + agentName(agent) + ': ' + title, 'task');
    toast('Queued for the ' + agentName(agent) + '.'); go('tasks'); return t || c;
  }

  /* ---- connectors ---- */
  function openConnect(id) {
    var c = byId(S.connectors, id); if (!c) return;
    if (!can('connect')) return toast('Only admins and developers can connect tools.', 'bad');
    var connected = c.status === 'connected';
    var field = c.auth === 'apikey' && DB.demo
      ? '<label class="f" for="ck">' + esc(c.keyLabel || 'API key') + '</label><input class="in" id="ck" type="password" autocomplete="off" placeholder="Paste it here"><p class="muted small" style="margin-top:6px">Stored on the server, never on this device.</p>'
      : !DB.demo ? '<div class="callout" style="--c:var(--info)">' + icon('plug', 18) + '<div><b>Setup happens in your engine</b>Once the Make scenario for ' + esc(c.name) + ' is running, it reports its status here by itself. While you are testing, you can mark it connected by hand.</div></div>'
      : '<div class="callout" style="--c:var(--info)">' + icon('plug', 18) + '<div><b>You will approve access on ' + esc(c.name) + '</b>You choose what the agents can see. You can disconnect any time.</div></div>';
    var html = head((connected ? 'Manage ' : c.status === 'error' ? 'Reconnect ' : 'Connect ') + c.name, esc(c.desc)) +
      '<form id="connForm" data-id="' + c.id + '"><div class="body">' +
      (connected ? '<dl class="kv"><dt>Status</dt><dd>Connected</dd><dt>Last checked</dt><dd>' + esc(c.last) + '</dd><dt>Powers</dt><dd>' + esc(c.powers) + '</dd></dl>' : '<p>Agents that use it: <b>' + esc(c.powers) + '</b>.</p>' + field + (DB.demo ? '<p class="muted small" style="margin-top:10px">Demo mode: this simulates the connection.</p>' : '')) +
      '</div><footer>' + (connected ? '<button type="button" class="btn danger" data-act="disconnect" data-id="' + c.id + '">Disconnect</button><button type="button" class="btn" data-act="close">Close</button>' : '<button type="button" class="btn" data-act="close">Cancel</button><button type="submit" class="btn primary" id="connGo">' + (!DB.demo ? 'Mark as connected' : c.status === 'error' ? 'Reconnect' : 'Connect') + '</button>') + '</footer></form>';
    openOverlay('modal', html, { label: 'Connect ' + c.name });
  }
  async function doConnect(id) {
    var c = byId(S.connectors, id), btn = $('#connGo'), key = $('#ck');
    if (key && !key.value.trim()) { key.focus(); return toast('Paste the ' + (c.keyLabel || 'key').toLowerCase() + ' to continue.', 'bad'); }
    if (btn) { btn.disabled = true; btn.textContent = 'Connecting…'; }
    await new Promise(function (r) { setTimeout(r, 900); });
    await DB.setConnector(id, { status: 'connected', last: 'Just now', error: null });
    (AGENT_CONN[id] || []).forEach(function (aid) { var a = byId(S.agents, aid); if (a && a.status === 'error') DB.updateAgent(aid, { status: 'active', health: 90 }); });
    var freed = 0;
    for (var i = 0; i < S.tasks.length; i++) {
      var t = S.tasks[i];
      if (t.connector === id && (t.status === 'failed' || (t.status === 'paused' && /connect/i.test(t.note || '')))) { await DB.updateTask(t.id, { status: 'queued', error: null, note: '' }); await DB.logTask(t.id, id + ' reconnected, ready to run'); freed++; }
    }
    await DB.addActivity(user.name, 'Connected ' + c.name, 'connector');
    closeOverlay(); toast(c.name + ' connected.' + (freed ? ' ' + freed + (freed === 1 ? ' task is' : ' tasks are') + ' ready to run.' : '')); render();
  }
  async function doDisconnect(id) {
    var c = byId(S.connectors, id); await DB.setConnector(id, { status: 'available', last: '' });
    await DB.addActivity(user.name, 'Disconnected ' + c.name, 'connector'); closeOverlay(); toast('Disconnected ' + c.name + '. Tasks that need it will wait.'); render();
  }

  /* ---- modals ---- */
  function openNewTask() {
    var html = head('New task', 'Give an agent a job.') + '<form id="taskForm"><div class="body"><label class="f" for="nt-t">What should it do?</label><input class="in" id="nt-t" placeholder="Write 3 captions for the weekend promo" required>' +
      '<label class="f" for="nt-a">Which agent?</label><select class="in" id="nt-a">' + S.agents.map(function (a) { return '<option value="' + a.id + '">' + esc(a.name) + '</option>'; }).join('') + '</select>' +
      '<label class="f" for="nt-r">When?</label><select class="in" id="nt-r"><option value="queue">Add to the queue</option><option value="now">Start now</option></select></div><footer><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Create task</button></footer></form>';
    openOverlay('modal', html, { label: 'New task' });
  }
  function openAddLead() {
    var html = head('Add a lead', 'For walk-ins, calls and anyone who did not come through an ad.') + '<form id="leadForm"><div class="body"><label class="f" for="nl-n">Name</label><input class="in" id="nl-n" required>' +
      '<label class="f" for="nl-s">Where from?</label><select class="in" id="nl-s">' + ['Walk-in', 'Phone call', 'WhatsApp', 'Referral', 'Website'].map(function (s) { return '<option>' + s + '</option>'; }).join('') + '</select>' +
      '<label class="f" for="nl-o">What do they want?</label><input class="in" id="nl-o" placeholder="Asked about pricing"></div><footer><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Add lead</button></footer></form>';
    openOverlay('modal', html, { label: 'Add lead' });
  }
  function openInvite() {
    var html = head('Invite someone', 'They get access based on the role you choose.') + '<form id="inviteForm"><div class="body"><label class="f" for="iv-n">Name</label><input class="in" id="iv-n" required>' +
      '<label class="f" for="iv-e">Email</label><input class="in" id="iv-e" type="email" required><label class="f" for="iv-r">Role</label><select class="in" id="iv-r"><option value="staff">Staff</option><option value="dev">Developer</option><option value="admin">Admin</option></select></div>' +
      '<footer><button type="button" class="btn" data-act="close">Cancel</button><button class="btn primary" type="submit">Save invite</button></footer></form>';
    openOverlay('modal', html, { label: 'Invite someone' });
  }
  function openMore() {
    var items = navItems().filter(function (n) { return ['overview', 'tasks', 'approvals', 'leads'].indexOf(n.id) < 0; });
    var html = head(cfg.brand, esc(user.name) + ', ' + ROLE_LABEL[user.role]) + '<div class="body"><div class="sheet-nav">' +
      items.map(function (n) { return '<button class="nav" data-act="go-close" data-to="' + n.id + '">' + icon(n.icon, 20) + '<span>' + n.label + '</span></button>'; }).join('') +
      '<button class="nav" data-act="theme-close">' + icon(isDark() ? 'sun' : 'moon', 20) + '<span>' + (isDark() ? 'Switch to light' : 'Switch to dark') + '</span></button>' +
      (isStandalone() ? '' : '<button class="nav" data-act="install">' + icon('download', 20) + '<span>Install app</span></button>') +
      '<button class="nav" data-act="tour">' + icon('help', 20) + '<span>Take the tour</span></button>' +
      '<button class="nav" data-act="signout">' + icon('logout', 20) + '<span>Sign out</span></button></div><p class="muted small" style="margin-top:14px">Powered by <a href="https://devlaunchdigital.vercel.app" target="_blank" rel="noopener">DevLaunch Digital</a></p></div>';
    openOverlay('sheet', html, { label: 'More', focus: '.nav' });
  }

  /* ---- command palette ---- */
  function openPalette() {
    var html = '<div class="pal-in">' + icon('sparkle', 20) + '<input id="palIn" placeholder="Tell your agent what to do: pause weekend promo" autocomplete="off" aria-label="Command"></div><div class="pal-list" id="palList" role="listbox"></div><div class="pal-foot">Type a command, or pick a suggestion. Changes to ads always ask for approval first.</div>';
    openOverlay('palette', html, { label: 'Ask an agent or search', focus: '#palIn' });
    pal = { items: [], sel: 0 }; palRender('');
  }
  function palRender(q) {
    pal.items = E.parse(q, S, navItems().map(function (n) { return n.id; })); pal.sel = 0;
    $('#palList').innerHTML = pal.items.map(function (it, i) { return '<button class="pal-i" role="option" aria-selected="' + (i === 0) + '" data-act="pal-run" data-i="' + i + '">' + icon(it.icon || 'chevron', 18) + '<span>' + esc(it.label) + '</span><span class="hint">' + esc(it.hint || '') + '</span></button>'; }).join('');
  }
  function palMove(d) {
    var els = $$('#palList .pal-i'); if (!els.length) return;
    pal.sel = (pal.sel + d + els.length) % els.length;
    els.forEach(function (e, i) { e.setAttribute('aria-selected', i === pal.sel); }); els[pal.sel].scrollIntoView({ block: 'nearest' });
  }
  async function runIntent(it) {
    if (!it) return;
    if (it.type === 'hint') { var i = $('#palIn'); i.value = it.fill; i.focus(); palRender(it.fill); return; }
    closeOverlay();
    switch (it.type) {
      case 'nav': return go(it.id);
      case 'openTask': return openTask(it.id);
      case 'pauseCampaign': return proposeCampaign(it.id, 'pause');
      case 'pauseTask': return taskAction('pause', it.id);
      case 'resumeTask': return taskAction(byId(S.tasks, it.id).status === 'queued' ? 'run' : 'resume', it.id);
      case 'retryTask': return taskAction('retry', it.id);
      case 'retryFailed': return retryFailed();
      case 'pauseAgent': return agentToggle(it.id, 'paused');
      case 'resumeAgent': return agentToggle(it.id, 'active');
      case 'connect': return openConnect(it.id);
      case 'newTask': return newTaskFrom(it.agent, it.title, false);
    }
  }

  /* ---- push alerts on this device (live mode) ---- */
  var PUSHFLAG = 'eda.push.on';
  function devPushOn() { try { return localStorage.getItem(PUSHFLAG) === '1' && 'Notification' in window && Notification.permission === 'granted'; } catch (e) { return false; } }
  function b64uToBytes(b) { var p = '='.repeat((4 - b.length % 4) % 4), r = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')), o = new Uint8Array(r.length); for (var i = 0; i < r.length; i++) o[i] = r.charCodeAt(i); return o; }
  async function pushToggle(on) {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) throw new Error('Alerts are not available in this browser. On iPhone, add the app to your Home Screen and open it from there.');
      var reg = await navigator.serviceWorker.ready;
      if (on) {
        var perm = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
        if (perm !== 'granted') throw new Error('Notifications are blocked. Allow them in your browser or phone settings, then try again.');
        var key = await DB.pushKey();
        var sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) });
        await DB.pushSave(sub);
        localStorage.setItem(PUSHFLAG, '1'); toast('Alerts are on for this device.');
      } else {
        var s0 = await reg.pushManager.getSubscription();
        if (s0) { await DB.pushRemove(s0.endpoint); await s0.unsubscribe(); }
        localStorage.removeItem(PUSHFLAG); toast('Alerts are off for this device.');
      }
    } catch (e) { toast(e.message || 'Could not change alerts.', 'bad'); }
    render();
  }
  async function pushDropQuiet() {
    try { if (DB.demo || !devPushOn()) return; var reg = await navigator.serviceWorker.ready, s0 = await reg.pushManager.getSubscription(); if (s0) { await DB.pushRemove(s0.endpoint); await s0.unsubscribe(); } localStorage.removeItem(PUSHFLAG); } catch (e) { /* best effort */ }
  }

  /* ---- notifications on this device ---- */
  async function testNotify() {
    if (!('Notification' in window)) return toast('This browser does not support notifications.', 'bad');
    var p = Notification.permission;
    if (p === 'default') p = await Notification.requestPermission();
    if (p !== 'granted') return toast('Notifications are blocked. Allow them in your browser or phone settings.', 'bad');
    notifyDevice(cfg.brand, 'This is how alerts will look on this device.', 'eda-test'); toast('Test sent.');
  }
  async function notifyDevice(title, body, tag) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    var opts = { body: body, icon: 'icon-192.png', badge: 'icon-192.png', tag: tag || 'eda' };
    try { var reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) return reg.showNotification(title, opts); new Notification(title, opts); } catch (e) { /* ignore */ }
  }

  /* ---- live demo engine ---- */
  function startTick() {
    stopTick(); if (!DB.demo) return;
    tickTimer = setInterval(async function () {
      var done = 0;
      S.tasks.forEach(function (t) {
        if (t.status !== 'running' || E.blockedBy(t, S)) return;
        t.progress = Math.min(100, t.progress + 2 + Math.floor(Math.random() * 5));
        if (t.progress >= 100) { t.status = 'done'; t.log.push(nowHHMM() + ' Completed'); done++; toast('Done: ' + t.title); DB.addActivity(agentName(t.agent), 'Finished: ' + t.title, 'task'); }
      });
      $$('[data-prog]').forEach(function (el) { var t = byId(S.tasks, el.dataset.prog); if (t) el.style.width = t.progress + '%'; });
      DB.flush();
      if (done) { var ae = document.activeElement; if (!(ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName))) render(); }
    }, 3500);
    var shown = false; try { shown = !!sessionStorage.getItem('eda.lead'); } catch (e) { shown = true; }
    if (!shown) setTimeout(async function () {
      if (!user) return; try { sessionStorage.setItem('eda.lead', '1'); } catch (e) { /* ignore */ }
      await DB.addLead({ name: 'Zainab Y.', source: 'WhatsApp', note: 'Asked about delivery times', campaign: 'WhatsApp chats' });
      await DB.addActivity('Lead Agent', 'New lead from WhatsApp: Zainab Y.', 'lead');
      toast('New lead: Zainab Y.'); if (cfg.notify.push) notifyDevice(cfg.brand, 'New lead: Zainab Y. asked about delivery times.', 'lead'); render();
    }, 40000);
  }
  function stopTick() { if (tickTimer) clearInterval(tickTimer); tickTimer = null; }


  /* ============ guided tour ============ */
  var tour = null;
  function tourSteps() {
    var has = function (id) { return navItems().some(function (n) { return n.id === id; }); };
    var S2 = [
      { v: 'overview', t: 'Welcome to ' + cfg.brand, x: 'This is where you watch your agent work. It shows what is running, what it is earning and what needs you. This tour takes about a minute.' },
      { v: 'overview', sel: '.brief-card', t: 'Your daily briefing', x: 'Written in plain words. It sums up the week, names your best and weakest campaign, and says what is waiting for you.' },
      { v: 'overview', sel: '.health', t: 'Is it working?', x: 'One score out of 100. It drops when tasks fail, a tool disconnects, a campaign loses money or approvals pile up. Tap a count to see those tasks.' },
      { v: 'tasks', nav: 'tasks', t: 'Tasks', x: 'Everything your agent is running, paused, queued or finished. Pause, resume or retry any task. If a tool is missing, the task tells you which one to connect.' },
      { v: 'approvals', nav: 'approvals', t: 'Approvals', x: 'Your agent drafts, you decide. Replies, posts and ad changes wait here. Edit a draft before approving if you like. Nothing goes out until you approve.' },
      { v: 'leads', nav: 'leads', t: 'Leads', x: 'Every enquiry in one list. Change a lead’s stage as you talk to them and your conversion rate updates on its own.' }
    ];
    S2.splice(6, 0, { v: 'research', nav: 'research', t: 'Ask AI', x: 'Ask a question and your agent searches the web, reads the sources and answers with links so you can check it. Good for competitors, prices and market questions.' });
    if (has('performance')) S2.push({ v: 'performance', nav: 'performance', t: 'Performance', x: 'Where money goes and what comes back. Charts show leads and revenue per day, and each campaign gets a verdict: earning or losing money.' });
    S2.push({ v: 'agents', nav: 'agents', t: 'Agents', x: 'Your agent works as a team of specialists. Each has a job and a health score. Pause or start any of them.' });
    if (has('connectors')) S2.push({ v: 'connectors', nav: 'connectors', t: 'Connectors', x: 'The tools your agent uses, like Meta Ads, WhatsApp and Canva. See what is connected, what needs attention, and connect more.' });
    if (has('activity')) S2.push({ v: 'activity', nav: 'activity', t: 'Activity', x: 'A record of everything your agent and your team did, newest first.' });
    if (has('team')) S2.push({ v: 'team', nav: 'team', t: 'Team', x: 'Invite people and choose what each can do. Admins see everything. Staff can approve replies but not see money.' });
    S2.push({ v: 'overview', sels: ['.cmdbtn', '.fab'], t: 'Tell your agent what to do', x: 'Press Ctrl+K on desktop, or tap the green button on your phone. Try “pause weekend promo” or “retry failed”. Ad changes always ask for approval first.' });
    if (has('settings')) S2.push({ v: 'settings', nav: 'settings', t: 'Settings', x: 'Rename the app, pick your colour and currency, set your target cost per lead, and choose what your agent must ask before doing. You can also install the app here.' });
    return S2;
  }
  function visible(el) { return el && el.getClientRects().length > 0; }
  function tourTarget(st) {
    var sels = st.nav ? ['.side [data-to="' + st.nav + '"]', '.bottom [data-to="' + st.nav + '"]', '.bottom [data-act="more"]'] : (st.sels || (st.sel ? [st.sel] : []));
    for (var i = 0; i < sels.length; i++) { var el = $(sels[i]); if (visible(el)) return el; }
    return null;
  }
  function tourStart() {
    closeOverlay(); tour = { i: 0, steps: tourSteps() };
    if (route.view !== tour.steps[0].v) location.hash = '#/' + tour.steps[0].v; else tourDraw(true);
  }
  function tourNext(d) {
    if (!tour) return;
    var n = tour.i + d;
    if (n >= tour.steps.length) return tourEnd(false);
    if (n < 0) return;
    tour.i = n; tour.focus = true;
    var v = tour.steps[n].v;
    if (route.view !== v) location.hash = '#/' + v; else tourDraw(true);
  }
  function tourEnd(skipped) {
    try { localStorage.setItem('eda.tour.' + user.id, '1'); } catch (e) { /* ignore */ }
    tour = null; tourDraw();
    toast(skipped ? 'Tour closed. You can replay it from Settings or More.' : 'That is the tour. Replay it any time from Settings or More.');
  }
  function tourDraw(focus) {
    var old = $('#tour'); if (old) old.remove();
    $$('.tour-hl').forEach(function (e) { e.classList.remove('tour-hl'); });
    if (!tour || !user) return;
    var st = tour.steps[tour.i], el = tourTarget(st), n = tour.steps.length, last = tour.i === n - 1;
    if (el) { el.classList.add('tour-hl'); try { el.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ } }
    var dots = ''; for (var i = 0; i < n; i++) dots += '<i' + (i === tour.i ? ' class="on"' : '') + '></i>';
    var d = document.createElement('div'); d.id = 'tour'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'App tour');
    d.innerHTML = '<div class="tour-top"><span class="tour-dots" aria-label="Step ' + (tour.i + 1) + ' of ' + n + '">' + dots + '</span>' + (last ? '' : '<button class="tour-skip" data-act="tour-end">Skip tour</button>') + '</div>' +
      '<h3>' + esc(st.t) + '</h3><p>' + esc(st.x) + '</p>' +
      '<div class="tour-btns"><button class="btn" data-act="tour-back"' + (tour.i ? '' : ' disabled') + '>Back</button><button class="btn primary" data-act="tour-next">' + (last ? 'Done' : 'Next') + '</button></div>';
    document.body.appendChild(d);
    if (focus || tour.focus) { var b = d.querySelector('[data-act="tour-next"]'); if (b) b.focus({ preventScroll: true }); tour.focus = false; }
  }

  /* ============ install the app ============ */
  var deferredInstall = null;
  function isStandalone() { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredInstall = e; });
  window.addEventListener('appinstalled', function () { deferredInstall = null; toast('Installed. Open it from your home screen.'); if (user) render(); });
  async function installApp() {
    if (deferredInstall) { var p = deferredInstall; deferredInstall = null; p.prompt(); try { await p.userChoice; } catch (e) { /* ignore */ } return; }
    var ua = navigator.userAgent, ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), android = /Android/.test(ua), steps;
    if (ios) steps = ['Open this page in Safari. Other apps’ built-in browsers can’t install it.', 'Tap the Share button, the square with an arrow, at the bottom of the screen.', 'Scroll down and tap Add to Home Screen.', 'Tap Add. The app now opens full screen from your home screen.'];
    else if (android) steps = ['Open this page in Chrome.', 'Tap the three dots at the top right.', 'Tap Install app, or Add to Home screen.', 'Confirm. The app now opens full screen from your home screen.'];
    else steps = ['Look for the install icon at the right end of the address bar and click it.', 'If you do not see it, open the browser menu and choose Install ' + cfg.brand + '.', 'Confirm. It opens in its own window, like any other app.'];
    var html = head('Install ' + cfg.brand, 'It opens like a normal app and works from your home screen.') + '<div class="body"><ol class="howto">' + steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' + (ios ? '<p class="muted small" style="margin-top:12px">On iPhone, installing is also what lets alerts reach you.</p>' : '') + '</div><footer><button class="btn primary" data-act="close">Got it</button></footer>';
    openOverlay('modal', html, { label: 'Install the app', focus: '.btn.primary' });
  }

  /* ============ events ============ */
  document.addEventListener('click', async function (e) {
    var el = e.target.closest('[data-act]'); if (!el) return;
    var act = el.dataset.act, id = el.dataset.id;
    if (el.tagName === 'SELECT') return;
    switch (act) {
      case 'go': if (ovl) closeOverlay(); return go(el.dataset.to);
      case 'go-close': closeOverlay(); return go(el.dataset.to);
      case 'close': return closeOverlay();
      case 'more': return openMore();
      case 'palette': return openPalette();
      case 'pal-run': return runIntent(pal && pal.items[+el.dataset.i]);
      case 'signout': return signOut();
      case 'theme': case 'theme-close': if (act === 'theme-close') closeOverlay(); cfg.theme = isDark() ? 'light' : 'dark'; DB.saveSettings(cfg); applySettings(); return render();
      case 'open-task': return openTask(id);
      case 'task-pause': return taskAction('pause', id);
      case 'task-resume': return taskAction('resume', id);
      case 'task-run': return taskAction('run', id);
      case 'task-retry': return taskAction('retry', id);
      case 'retry-failed': return retryFailed();
      case 'new-task': return openNewTask();
      case 'approve': return decide(id, 'approved');
      case 'reject': return decide(id, 'rejected');
      case 'ask-send': return sendQuestion();
      case 'deck-open': return openDeck(id);
      case 'deck-close': return closeDeck();
      case 'deck-prev': return deckStep(-1);
      case 'deck-next': return deckStep(1);
      case 'deck-pdf': return window.print();
      case 'deck-pptx': return exportPptx();
      case 'ask-retry': try { await DB.retryQuestion(id); toast('Trying again.'); } catch (ex) { toast(ex.message, 'bad'); } return render();
      case 'ask-delete': try { await DB.deleteQuestion(id); } catch (ex) { toast(ex.message, 'bad'); } return render();
      case 'add-lead': return openAddLead();
      case 'invite': return openInvite();
      case 'agent-pause': return agentToggle(id, 'paused');
      case 'agent-resume': return agentToggle(id, 'active');
      case 'connect': return openConnect(id);
      case 'disconnect': return doDisconnect(id);
      case 'range': range = +el.dataset.v; return render();
      case 'perf-table': ui.perfTable = !ui.perfTable; return render();
      case 'set': return setSetting(el.dataset.k, el.dataset.v);
      case 'accent': return setSetting('accent', el.dataset.c);
      case 'test-notify': return testNotify();
      case 'install': return installApp();
      case 'tour': closeOverlay(); return tourStart();
      case 'tour-next': return tourNext(1);
      case 'tour-back': return tourNext(-1);
      case 'tour-end': return tourEnd(true);
      case 'reset-demo': S = await DB.reset(); toast('Demo data reset.'); return render();
      case 'insight':
        if (el.dataset.type === 'nav') return go(id);
        if (el.dataset.type === 'connect') return openConnect(id);
        if (el.dataset.type === 'pauseCampaign') return proposeCampaign(id, 'pause');
        if (el.dataset.type === 'scaleCampaign') return proposeCampaign(id, 'scale');
        if (el.dataset.type === 'resumeCampaign') return proposeCampaign(id, 'resume');
    }
  });
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && user) { e.preventDefault(); return ovl ? closeOverlay() : openPalette(); }
    if (e.key === '/' && user && !ovl && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) { e.preventDefault(); return openPalette(); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target && e.target.id === 'askIn') { e.preventDefault(); return sendQuestion(); }
    if (deck) { if (e.key === 'Escape') return closeDeck(); if (e.key === 'ArrowRight' || e.key === 'PageDown') return deckStep(1); if (e.key === 'ArrowLeft' || e.key === 'PageUp') return deckStep(-1); }
    if (e.key === 'Escape' && ovl) return closeOverlay();
    if (e.key === 'Escape' && tour) return tourEnd(true);
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.task[role="button"]')) { e.preventDefault(); return openTask(e.target.dataset.id); }
    if (ovl && ovl.kind === 'palette') {
      if (e.key === 'ArrowDown') { e.preventDefault(); palMove(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); palMove(-1); } else if (e.key === 'Enter') { e.preventDefault(); runIntent(pal.items[pal.sel]); }
    }
    if (e.key === 'Tab' && ovl) {
      var f = $$('#overlay button:not([disabled]), #overlay input, #overlay select, #overlay textarea, #overlay a[href]').filter(function (x) { return x.offsetParent !== null; });
      if (!f.length) return; var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  document.addEventListener('input', function (e) { if (e.target.id === 'palIn') palRender(e.target.value); });
  document.addEventListener('change', async function (e) {
    var el = e.target;
    if (el.dataset.set) { var v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value; if (el.dataset.set === 'targetCpl') v = v / rateOf(); if (el.dataset.set === 'brand' && !String(v).trim()) v = 'Eminent Digital Agent'; return setSetting(el.dataset.set, v); }
    if (el.dataset.act === 'task-agent') return go('tasks?' + (route.q.status ? 'status=' + route.q.status + '&' : '') + (el.value !== 'all' ? 'agent=' + el.value : ''));
    if (el.dataset.act === 'lead-stage') { var l = byId(S.leads, el.dataset.id), label = STAGES.filter(function (s) { return s[0] === el.value; })[0][1]; await DB.updateLead(l.id, { stage: el.value }); await DB.addActivity(user.name, l.name + ' marked ' + label.toLowerCase(), 'lead'); toast(l.name + ': ' + label); return render(); }
    if (el.dataset.act === 'role') { var u = byId(S.team, el.dataset.id); await DB.setRole(u.id, el.value); await DB.addActivity(user.name, 'Changed ' + u.name + ' to ' + ROLE_LABEL[el.value], 'team'); toast(u.name + ' is now ' + ROLE_LABEL[el.value] + '.'); return render(); }
  });
  document.addEventListener('submit', async function (e) {
    var f = e.target; if (f.id === 'loginForm') return;
    e.preventDefault();
    if (f.id === 'connForm') return doConnect(f.dataset.id);
    if (f.id === 'taskForm') { var title = $('#nt-t').value.trim(); if (!title) return; var ag = $('#nt-a').value, now = $('#nt-r').value === 'now'; closeOverlay(); return newTaskFrom(ag, title, now); }
    if (f.id === 'leadForm') { var n = $('#nl-n').value.trim(); if (!n) return; await DB.addLead({ name: n, source: $('#nl-s').value, note: $('#nl-o').value.trim() || 'No note yet' }); await DB.addActivity(user.name, 'Added lead: ' + n, 'lead'); closeOverlay(); toast('Added ' + n + '.'); return render(); }
    if (f.id === 'inviteForm') { var nm = $('#iv-n').value.trim(), em = $('#iv-e').value.trim(); if (!nm || !em) return; try { await DB.inviteMember({ name: nm, email: em, role: $('#iv-r').value }); } catch (ex) { return toast(ex.message, 'bad'); } await DB.addActivity(user.name, 'Invited ' + nm, 'team'); closeOverlay(); toast('Invite saved for ' + nm + '.'); return render(); }
  });


  /* ---- live data hooks ---- */
  setInterval(function () {
    if (!user || DB.demo || document.hidden || route.view !== 'research') return;
    if (!(S.questions || []).some(function (q) { return q.status === 'pending' || q.status === 'researching'; })) return;
    DB.load().then(function () {
      var ae = document.activeElement;
      if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
      render();
    });
  }, 6000);

  function wireLive() {
    var prev = null;
    DB.onError = function (m) { toast(m, 'bad'); };
    DB.onChange = function () {
      if (!user) return;
      var n = pendingApprovals().length;
      if (prev != null && n > prev) { toast('New approval waiting.'); if (DB.demo && cfg.notify.push) notifyDevice(cfg.brand, 'An approval is waiting for you.', 'approval'); }
      prev = n;
      var ae = document.activeElement;
      if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return;
      render();
    };
  }

  /* ============ login and boot ============ */
  function showLogin() {
    stopTick(); user = null;
    $('#app').hidden = true; $('#login').hidden = false;
    $('#loginBrand').textContent = cfg.brand; $('#loginMark').textContent = cfg.brand.charAt(0);
    $('#demoBox').hidden = !DB.demo; $('#loginError').textContent = '';
    document.title = cfg.brand;
  }
  function enter() {
    $('#login').hidden = true; $('#app').hidden = false;
    route = parseHash(); render(); startTick();
    var seen = false; try { seen = !!localStorage.getItem('eda.tour.' + user.id); } catch (e) { seen = true; }
    if (!seen) setTimeout(function () { if (user && !tour && !ovl && route.view === 'overview') tourStart(); }, 900);
  }
  async function signOut() { closeOverlay(); await pushDropQuiet(); await DB.signOut(); user = null; location.hash = ''; showLogin(); }
  async function submitLogin(email, pw) {
    var btn = $('#loginBtn'), err = $('#loginError'); err.textContent = ''; btn.disabled = true; btn.textContent = 'Signing in…';
    try { user = await DB.signIn(email, pw); S = await DB.load(); cfg = DB.getSettings(); applySettings(); enter(); }
    catch (ex) { err.textContent = ex.message || 'Could not sign in.'; $('#password').focus(); }
    btn.disabled = false; btn.textContent = 'Sign in';
  }
  $('#loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var em = $('#email').value.trim(), pw = $('#password').value;
    if (!em) { $('#loginError').textContent = 'Enter your email.'; return $('#email').focus(); }
    if (!pw) { $('#loginError').textContent = 'Enter your password.'; return $('#password').focus(); }
    submitLogin(em, pw);
  });
  $$('[data-demo]').forEach(function (b) { b.addEventListener('click', function () { $('#email').value = b.dataset.demo; $('#password').value = 'demo1234'; submitLogin(b.dataset.demo, 'demo1234'); }); });

  (function () { var b = $('#installLogin'); if (!b) return; b.hidden = isStandalone(); b.addEventListener('click', installApp); window.addEventListener('beforeinstallprompt', function () { b.hidden = isStandalone(); }); })();

  window.addEventListener('resize', function () {
    if (!user) return; clearTimeout(resize.t);
    resize.t = setTimeout(function () { if (chartW() !== lastW && !ovl) { lastW = chartW(); if (route.view === 'performance') render(); } }, 250);
  });
  function resize() { /* holder for the debounce timer */ }
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { if (cfg && cfg.theme === 'system') { applySettings(); if (user) render(); } });

  (async function boot() {
    cfg = DB.getSettings(); applySettings(); lastW = chartW();
    user = await DB.session(); S = await DB.load(); cfg = DB.getSettings(); applySettings();
    wireLive();
    if (user) { enter(); if (DB.lastError) toast('Showing saved data. ' + DB.lastError, 'bad'); } else showLogin();
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) navigator.serviceWorker.register('sw.js').then(function (reg) {
      document.addEventListener('visibilitychange', function () { if (!document.hidden) reg.update().catch(function () {}); });
    }).catch(function () { /* offline support is optional */ });
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      var reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () { if (reloaded) return; reloaded = true; location.reload(); });
    }
  })();
})();
