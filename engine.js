/* Eminent Digital Agent: the smart layer
 *
 * Pure functions. They read the data and work out what matters: health score,
 * campaign verdicts, what needs attention, and what a typed command means.
 * Later, the same functions can be backed by an AI model without touching the UI.
 */
(function () {
  'use strict';
  var E = {};

  /* ---------- numbers ---------- */
  function tot(d) {
    var s = function (k) { return d.reduce(function (a, x) { return a + (x[k] || 0); }, 0); };
    var spend = s('spend'), leads = s('leads'), won = s('won'), revenue = s('revenue');
    return { spend: spend, leads: leads, won: won, revenue: revenue, cpl: leads ? spend / leads : 0, conv: leads ? won / leads : 0, roas: spend ? revenue / spend : 0 };
  }
  E.metrics = function (S, range) {
    var days = S.daily.slice(-range);
    var prev = (range <= 7 && S.daily.length >= range * 2) ? tot(S.daily.slice(-range * 2, -range)) : null;
    return { cur: tot(days), prev: prev, days: days };
  };
  E.change = function (cur, prev) { return (prev == null || prev === 0) ? null : (cur - prev) / prev; };

  /* ---------- campaign verdicts ---------- */
  E.rate = function (c, target) {
    var cpl = c.leads ? c.spend / c.leads : null;
    if (c.status === 'paused') return { tag: 'paused', label: 'Paused', cpl: cpl };
    if (!c.leads) return c.spend >= 20 ? { tag: 'loss', label: 'Losing money', cpl: null } : { tag: 'ok', label: 'Too early to tell', cpl: null };
    if (cpl <= target) return { tag: 'win', label: 'Earning', cpl: cpl };
    if (cpl <= target * 1.6) return { tag: 'ok', label: 'Above target', cpl: cpl };
    return { tag: 'loss', label: 'Losing money', cpl: cpl };
  };

  /* ---------- connectors and blocked work ---------- */
  E.blockedBy = function (t, S) {
    if (!t.connector || t.status === 'done') return null;
    var c = S.connectors.filter(function (x) { return x.id === t.connector; })[0];
    return (c && c.status !== 'connected') ? c : null;
  };

  /* ---------- health ---------- */
  E.health = function (S, cfg) {
    var failed = S.tasks.filter(function (t) { return t.status === 'failed'; }).length;
    var connErr = S.connectors.filter(function (c) { return c.status === 'error'; }).length;
    var loss = S.campaigns.filter(function (c) { return E.rate(c, cfg.targetCpl).tag === 'loss'; }).length;
    var pend = S.approvals.filter(function (a) { return a.status === 'pending'; }).length;
    var score = Math.max(0, 100 - Math.min(failed, 4) * 6 - connErr * 8 - loss * 5 - Math.min(pend, 5) * 2);
    var band = score >= 85 ? { k: 'good', label: 'Working well', phrase: 'working well' }
      : score >= 60 ? { k: 'warn', label: 'Working, with problems', phrase: 'working, with a few problems' }
      : { k: 'bad', label: 'Needs attention', phrase: 'in need of attention' };
    return { score: score, band: band, failed: failed, connErr: connErr, loss: loss, pend: pend };
  };

  /* ---------- what needs attention ---------- */
  E.insights = function (S, cfg, money) {
    var out = [];
    var m = E.metrics(S, 7);

    S.connectors.filter(function (c) { return c.status === 'error'; }).forEach(function (c) {
      var n = S.tasks.filter(function (t) { return t.connector === c.id && t.status !== 'done'; }).length;
      out.push({ w: 90, tone: 'risk', title: c.name + ' needs to be reconnected', detail: n + (n === 1 ? ' task is' : ' tasks are') + ' stuck until you do.', action: { label: 'Reconnect', type: 'connect', id: c.id } });
    });

    S.campaigns.forEach(function (c) {
      var r = E.rate(c, cfg.targetCpl);
      var pending = S.approvals.some(function (a) { return a.status === 'pending' && a.ref && a.ref.id === c.id; });
      if (r.tag === 'loss') {
        out.push({ w: 85, tone: 'loss', title: c.name + ' is losing money', detail: money(c.spend) + ' spent in 7 days, ' + (c.leads ? c.leads + ' leads at ' + money(r.cpl, 2) + ' each.' : 'no leads.'), action: pending ? null : { label: 'Propose a pause', type: 'pauseCampaign', id: c.id } });
      }
    });

    var failedOther = S.tasks.filter(function (t) { return t.status === 'failed' && !E.blockedBy(t, S); });
    if (failedOther.length) out.push({ w: 70, tone: 'risk', title: failedOther.length + (failedOther.length === 1 ? ' task failed' : ' tasks failed'), detail: failedOther[0].title, action: { label: 'Review', type: 'nav', id: 'tasks?status=failed' } });

    var pend = S.approvals.filter(function (a) { return a.status === 'pending'; });
    if (pend.length) out.push({ w: 60, tone: 'todo', title: pend.length + (pend.length === 1 ? ' approval is waiting' : ' approvals are waiting'), detail: 'Nothing is sent or changed until you decide.', action: { label: 'Review', type: 'nav', id: 'approvals' } });

    var fresh = S.leads.filter(function (l) { return l.stage === 'new'; });
    if (fresh.length) out.push({ w: 50, tone: 'todo', title: fresh.length + (fresh.length === 1 ? ' new lead has' : ' new leads have') + ' not been contacted', detail: fresh.map(function (l) { return l.name; }).slice(0, 3).join(', '), action: { label: 'Open leads', type: 'nav', id: 'leads' } });

    var wins = S.campaigns.map(function (c) { return { c: c, r: E.rate(c, cfg.targetCpl) }; })
      .filter(function (o) { return o.r.tag === 'win'; })
      .sort(function (a, b) { return a.r.cpl - b.r.cpl; });
    if (wins.length) {
      var w = wins[0];
      out.push({ w: 40, tone: 'win', title: w.c.name + ' is your strongest campaign', detail: money(w.r.cpl, 2) + ' per lead and ' + money(w.c.revenue) + ' back on ' + money(w.c.spend) + '.', action: null });
    }

    var d = E.change(m.cur.conv, m.prev && m.prev.conv);
    if (d != null && Math.abs(d) >= 0.1) {
      out.push({ w: 30, tone: d > 0 ? 'win' : 'risk', title: 'Conversion is ' + (d > 0 ? 'up ' : 'down ') + Math.round(Math.abs(d) * 100) + '% on last week', detail: Math.round(m.cur.conv * 100) + '% of leads became customers.', action: null });
    }

    return out.sort(function (a, b) { return b.w - a.w; });
  };

  /* ---------- commands ---------- */
  var VIEWS = [['overview', 'Overview'], ['tasks', 'Tasks'], ['approvals', 'Approvals'], ['leads', 'Leads'], ['performance', 'Performance'], ['agents', 'Agents'], ['connectors', 'Connectors'], ['activity', 'Activity'], ['team', 'Team'], ['settings', 'Settings']];
  var STOP = ['campaign', 'campaigns', 'the', 'a', 'an', 'task', 'tasks', 'agent', 'my', 'all', 'to', 'for', 'on', 'please'];
  function toks(q) { return q.split(/\s+/).filter(function (t) { return t && STOP.indexOf(t) < 0; }); }
  function sc(name, tk) { name = name.toLowerCase(); if (!tk.length) return 0; var s = 0; tk.forEach(function (t) { if (name.indexOf(t) >= 0) s++; }); return s / tk.length; }
  function best(list, tk, key, min) { return list.map(function (x) { return { x: x, s: sc(key(x), tk) }; }).filter(function (o) { return o.s >= (min || 0.5); }).sort(function (a, b) { return b.s - a.s; }).map(function (o) { return o.x; }); }
  function agentFor(q) {
    var map = [['ad', 'ads'], ['campaign', 'ads'], ['lead', 'leads'], ['whatsapp', 'inbox'], ['reply', 'inbox'], ['message', 'inbox'], ['email', 'email'], ['mail', 'email'], ['post', 'content'], ['caption', 'content'], ['write', 'content'], ['schedule', 'social'], ['report', 'reports'], ['summary', 'reports'], ['research', 'research'], ['competitor', 'research'], ['invoice', 'billing']];
    for (var i = 0; i < map.length; i++) { if (q.indexOf(map[i][0]) >= 0) return map[i][1]; }
    return 'reports';
  }

  E.views = VIEWS;

  E.parse = function (raw, S, allowed) {
    var q = String(raw || '').trim().toLowerCase(), out = [], m;
    var viewOk = function (id) { return allowed.indexOf(id) >= 0; };

    if (!q) {
      VIEWS.filter(function (v) { return viewOk(v[0]); }).slice(0, 6).forEach(function (v) { out.push({ type: 'nav', id: v[0], label: 'Go to ' + v[1], hint: 'Open', icon: 'chevron' }); });
      out.push({ type: 'hint', label: 'Try: pause weekend promo', hint: 'Type a command', icon: 'sparkle', fill: 'pause ' });
      out.push({ type: 'hint', label: 'Try: write a post about our weekend promo', hint: 'Type a command', icon: 'sparkle', fill: 'write a post about ' });
      return out;
    }

    if ((m = q.match(/^(go to|open|show)\s+(.+)$/)) || VIEWS.some(function (v) { return v[0] === q; })) {
      var t = m ? m[2] : q;
      VIEWS.filter(function (v) { return v[1].toLowerCase().indexOf(t) === 0 || v[0].indexOf(t) === 0; }).forEach(function (v) {
        if (viewOk(v[0])) out.push({ type: 'nav', id: v[0], label: 'Go to ' + v[1], hint: 'Open', icon: 'chevron' });
      });
      if (out.length) return out;
    }

    if ((m = q.match(/^(pause|stop|hold)\b\s*(.*)$/))) {
      var tk = toks(m[2]);
      var camps = S.campaigns.filter(function (c) { return c.status === 'active'; });
      (tk.length ? best(camps, tk, function (c) { return c.name; }) : camps).slice(0, 3).forEach(function (c) { out.push({ type: 'pauseCampaign', id: c.id, label: 'Pause ' + c.name, hint: 'Ad campaign', icon: 'pause' }); });
      best(S.tasks.filter(function (t) { return t.status === 'running'; }), tk, function (t) { return t.title; }).slice(0, 2).forEach(function (t) { out.push({ type: 'pauseTask', id: t.id, label: 'Pause task: ' + t.title, hint: 'Task', icon: 'pause' }); });
      best(S.agents.filter(function (a) { return a.status === 'active'; }), tk, function (a) { return a.name; }).slice(0, 2).forEach(function (a) { out.push({ type: 'pauseAgent', id: a.id, label: 'Pause ' + a.name, hint: 'Agent', icon: 'pause' }); });
      if (out.length) return out;
    }

    if ((m = q.match(/^(resume|start|restart|run)\b\s*(.*)$/))) {
      var tk2 = toks(m[2]);
      best(S.tasks.filter(function (t) { return t.status === 'paused' || t.status === 'queued'; }), tk2, function (t) { return t.title; }).slice(0, 3).forEach(function (t) { out.push({ type: 'resumeTask', id: t.id, label: (t.status === 'queued' ? 'Run now: ' : 'Resume: ') + t.title, hint: 'Task', icon: 'play' }); });
      best(S.agents.filter(function (a) { return a.status === 'paused'; }), tk2, function (a) { return a.name; }).slice(0, 2).forEach(function (a) { out.push({ type: 'resumeAgent', id: a.id, label: 'Resume ' + a.name, hint: 'Agent', icon: 'play' }); });
      if (out.length) return out;
    }

    if ((m = q.match(/^retry\b\s*(.*)$/))) {
      var failed = S.tasks.filter(function (t) { return t.status === 'failed'; });
      if (failed.length) out.push({ type: 'retryFailed', label: 'Retry all ' + failed.length + ' failed tasks', hint: 'Tasks', icon: 'retry' });
      best(failed, toks(m[1]), function (t) { return t.title; }).slice(0, 3).forEach(function (t) { out.push({ type: 'retryTask', id: t.id, label: 'Retry: ' + t.title, hint: 'Task', icon: 'retry' }); });
      if (out.length) return out;
    }

    if ((m = q.match(/^(connect|reconnect|link)\b\s*(.*)$/))) {
      var cl = best(S.connectors, toks(m[2]), function (c) { return c.name; });
      (cl.length ? cl : S.connectors.filter(function (c) { return c.status !== 'connected'; })).slice(0, 4).forEach(function (c) { out.push({ type: 'connect', id: c.id, label: (c.status === 'error' ? 'Reconnect ' : 'Connect ') + c.name, hint: 'Connector', icon: 'plug' }); });
      if (out.length) return out;
    }

    if ((m = q.match(/^(write|draft|create|make)\s+(a\s+|an\s+|some\s+)?(post|caption|captions|tweet)s?\b\s*(about|on|for)?\s*(.*)$/))) {
      var topic = m[5] || 'this week’s offer';
      return [{ type: 'newTask', agent: 'content', title: 'Write a post about ' + topic, label: 'Ask the Content Agent to write a post about ' + topic, hint: 'New task', icon: 'sparkle' }];
    }

    // Fallback: find things by name, then offer to hand it to an agent.
    var tk3 = toks(q);
    best(S.campaigns, tk3, function (c) { return c.name; }).slice(0, 2).forEach(function (c) { out.push({ type: 'nav', id: 'performance', label: 'Open ' + c.name, hint: 'Campaign', icon: 'chart' }); });
    best(S.leads, tk3, function (l) { return l.name; }).slice(0, 2).forEach(function (l) { out.push({ type: 'nav', id: 'leads', label: 'Open lead: ' + l.name, hint: 'Lead', icon: 'users' }); });
    best(S.tasks, tk3, function (t) { return t.title; }, 0.6).slice(0, 3).forEach(function (t) { out.push({ type: 'openTask', id: t.id, label: t.title, hint: 'Task', icon: 'tasks' }); });
    best(S.connectors, tk3, function (c) { return c.name; }).slice(0, 2).forEach(function (c) { out.push({ type: 'nav', id: 'connectors', label: 'Open ' + c.name, hint: 'Connector', icon: 'plug' }); });
    out.push({ type: 'newTask', agent: agentFor(q), title: raw.trim().charAt(0).toUpperCase() + raw.trim().slice(1), label: 'Give this to an agent: “' + raw.trim() + '”', hint: 'New task', icon: 'sparkle' });
    return out;
  };

  window.Engine = E;
})();
