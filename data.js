/* Eminent Digital Agent: data layer
 *
 * This is the ONLY file that talks to storage. Every function is async on purpose,
 * so when we connect Supabase (Step 3) we replace the bodies here and nothing else
 * in the app has to change.
 *
 * Demo mode (no SUPABASE_URL): data lives in this browser's localStorage.
 */
(function () {
  'use strict';

  window.EDA_CONFIG = Object.assign(
    { SUPABASE_URL: '', SUPABASE_ANON_KEY: '', MAKE_WEBHOOK_URL: '' },
    window.EDA_CONFIG || {}
  );

  var DEMO = !EDA_CONFIG.SUPABASE_URL;
  var KEY = 'eda.demo.v2', SKEY = 'eda.settings.v2', UKEY = 'eda.session.v2';
  var state = null, saveTimer = null;

  var pad = function (n) { return String(n).padStart(2, '0'); };
  var iso = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  var minsAgo = function (m) { return new Date(Date.now() - m * 60000).toISOString(); };
  var delay = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  var DEFAULT_SETTINGS = {
    brand: 'Eminent Digital Agent',
    name: 'there',
    accent: '#0E7C4A',
    theme: 'system',
    density: 'comfortable',
    currency: '₦',
    targetCpl: 5,
    ask: { ads: true, posts: true, replies: true },
    notify: { push: true, whatsapp: true, email: false }
  };

  function seed() {
    var spend = [60, 58, 62, 64, 66, 63, 60, 68, 70, 72, 74, 76, 70, 68];
    var leads = [10, 11, 9, 12, 13, 12, 10, 13, 15, 16, 17, 16, 15, 15];
    var won = [1, 2, 1, 2, 3, 2, 1, 2, 3, 3, 3, 2, 2, 2];
    var daily = spend.map(function (s, i) {
      return { date: '', spend: s, leads: leads[i], won: won[i], revenue: won[i] * 180 };
    });

    return {
      v: 2,
      nextId: 100,
      agents: [
        { id: 'ads', name: 'Ads Agent', role: 'Watches Meta campaigns and flags waste', status: 'active', health: 96, last: 4 },
        { id: 'leads', name: 'Lead Agent', role: 'Collects new leads and alerts your team', status: 'active', health: 100, last: 2 },
        { id: 'inbox', name: 'Inbox Agent', role: 'Drafts WhatsApp replies through Respond.io', status: 'active', health: 94, last: 6 },
        { id: 'content', name: 'Content Agent', role: 'Writes captions and post ideas', status: 'active', health: 98, last: 38 },
        { id: 'social', name: 'Social Agent', role: 'Schedules posts on Facebook, X and TikTok', status: 'paused', health: 72, last: 190 },
        { id: 'reports', name: 'Reports Agent', role: 'Sends daily and weekly summaries', status: 'active', health: 100, last: 55 },
        { id: 'email', name: 'Email Agent', role: 'Drafts replies in Gmail', status: 'error', health: 40, last: 95 },
        { id: 'followup', name: 'Follow-up Agent', role: 'Nudges leads that went quiet', status: 'active', health: 90, last: 12 },
        { id: 'research', name: 'Research Agent', role: 'Reviews competitors and market trends', status: 'idle', health: 100, last: 1400 },
        { id: 'billing', name: 'Billing Agent', role: 'Sends invoices and payment reminders', status: 'idle', health: 100, last: 2900 }
      ],
      tasks: [
        { id: 1, agent: 'ads', title: 'Pull yesterday’s Meta stats', status: 'done', progress: 100, day: 'today', time: '08:00', priority: 'normal', connector: 'meta', log: ['08:00 Connected to Meta Ads', '08:01 Pulled stats for 5 campaigns', '08:01 Saved to the numbers table'] },
        { id: 2, agent: 'ads', title: 'Score campaigns against your target cost per lead', status: 'running', progress: 68, day: 'today', time: '08:05', priority: 'normal', connector: 'meta', log: ['08:05 Started scoring', '08:06 3 campaigns inside target', '08:06 2 campaigns above target'] },
        { id: 3, agent: 'ads', title: 'Pause Website retargeting', status: 'paused', progress: 20, day: 'today', time: '08:10', priority: 'high', connector: 'meta', log: ['08:10 Suggested by the Ads Agent', '08:10 Waiting for approval'], note: 'Waiting for your approval' },
        { id: 4, agent: 'inbox', title: 'Draft replies for 3 WhatsApp messages', status: 'running', progress: 45, day: 'today', time: '08:20', priority: 'normal', connector: 'respond', log: ['08:20 3 new messages found', '08:21 Drafting reply 1 of 3'] },
        { id: 5, agent: 'leads', title: 'Sync new leads to the sheet', status: 'done', progress: 100, day: 'today', time: '07:45', priority: 'normal', connector: 'sheets', log: ['07:45 6 new leads found', '07:46 Rows added to Google Sheets'] },
        { id: 6, agent: 'email', title: 'Draft reply to a price enquiry', status: 'failed', progress: 35, day: 'today', time: '07:50', priority: 'high', connector: 'gmail', error: 'Gmail authorisation expired (401). Reconnect Gmail to continue.', log: ['07:50 Opened the enquiry from Sarah O.', '07:51 Error 401: Gmail authorisation expired'] },
        { id: 7, agent: 'email', title: 'Send follow-up emails to 4 leads', status: 'failed', progress: 10, day: 'today', time: '09:00', priority: 'normal', connector: 'gmail', error: 'Gmail authorisation expired (401). Reconnect Gmail to continue.', log: ['09:00 Prepared 4 emails', '09:00 Error 401: Gmail authorisation expired'] },
        { id: 8, agent: 'content', title: 'Write 3 captions for the weekend promo', status: 'queued', progress: 0, day: 'today', time: '11:00', priority: 'normal', connector: null, log: [] },
        { id: 9, agent: 'followup', title: 'Nudge 4 leads with no reply in 24 hours', status: 'running', progress: 30, day: 'today', time: '09:30', priority: 'normal', connector: 'respond', log: ['09:30 Found 4 quiet leads', '09:31 Writing nudge messages'] },
        { id: 10, agent: 'reports', title: 'Send the daily report', status: 'done', progress: 100, day: 'today', time: '08:15', priority: 'normal', connector: null, log: ['08:15 Built report', '08:15 Emailed to the team'] },
        { id: 11, agent: 'reports', title: 'Build the end-of-day summary', status: 'queued', progress: 0, day: 'today', time: '17:00', priority: 'normal', connector: null, log: [] },
        { id: 12, agent: 'social', title: 'Schedule the Friday post on Facebook', status: 'queued', progress: 0, day: 'friday', time: '09:00', priority: 'normal', connector: 'facebook', log: [] },
        { id: 13, agent: 'social', title: 'Schedule the TikTok video', status: 'paused', progress: 0, day: 'friday', time: '12:00', priority: 'normal', connector: 'tiktok', note: 'Needs TikTok connected', log: ['Waiting for the TikTok connector'] },
        { id: 14, agent: 'research', title: 'Review competitor ads in Abuja', status: 'queued', progress: 0, day: 'tomorrow', time: '10:00', priority: 'normal', connector: null, log: [] }
      ],
      approvals: [
        { id: 'a1', status: 'pending', kind: 'Ad change', agent: 'ads', title: 'Pause Website retargeting', created: minsAgo(14), risk: 'medium', ref: { type: 'campaign', id: 'c2', action: 'pause' }, taskId: 3, text: '' },
        { id: 'a2', status: 'pending', kind: 'WhatsApp reply', agent: 'inbox', title: 'Reply to Sarah O.', created: minsAgo(22), risk: 'low', text: 'Hi Sarah, thanks for reaching out. Our standard package starts at ₦150,000 and includes setup and one week of support. Would a short call tomorrow work for you?' },
        { id: 'a3', status: 'pending', kind: 'WhatsApp reply', agent: 'inbox', title: 'Reply to David M.', created: minsAgo(35), risk: 'low', text: 'Hi David, yes, we can deliver within Abuja in 2 days. I can send a quote today if you share the quantity you need.' },
        { id: 'a4', status: 'pending', kind: 'Social post', agent: 'content', title: 'Facebook post for Friday', created: minsAgo(61), risk: 'low', text: 'New week, new results. Here is how local businesses are saving hours every week with simple automation. Message us to see how it could work for you.' }
      ],
      campaigns: [
        { id: 'c1', name: 'Weekend promo', status: 'active', spend: 168, leads: 52, clicks: 1240, won: 9, revenue: 1620 },
        { id: 'c2', name: 'Website retargeting', status: 'active', spend: 54, leads: 0, clicks: 98, won: 0, revenue: 0 },
        { id: 'c3', name: 'Abuja awareness', status: 'active', spend: 90, leads: 11, clicks: 640, won: 1, revenue: 180 },
        { id: 'c4', name: 'WhatsApp chats', status: 'active', spend: 120, leads: 38, clicks: 910, won: 7, revenue: 1260 },
        { id: 'c5', name: 'Holiday carousel', status: 'active', spend: 66, leads: 6, clicks: 300, won: 0, revenue: 0 }
      ],
      daily: daily,
      leads: [
        { id: 'l1', name: 'Sarah O.', source: 'WhatsApp', stage: 'new', note: 'Asked about pricing', campaign: 'WhatsApp chats', created: minsAgo(3) },
        { id: 'l2', name: 'David M.', source: 'Meta form', stage: 'contacted', note: 'Wants a quote for delivery', campaign: 'Weekend promo', created: minsAgo(70) },
        { id: 'l3', name: 'Amaka E.', source: 'Meta form', stage: 'qualified', note: 'Ready to book a call', campaign: 'Weekend promo', created: minsAgo(190) },
        { id: 'l4', name: 'Bola T.', source: 'WhatsApp', stage: 'new', note: 'Asked about opening hours', campaign: 'WhatsApp chats', created: minsAgo(240) },
        { id: 'l5', name: 'Emeka N.', source: 'Website', stage: 'won', note: 'Paid the deposit', campaign: 'Abuja awareness', created: minsAgo(1500) },
        { id: 'l6', name: 'Halima S.', source: 'Meta form', stage: 'contacted', note: 'Comparing two packages', campaign: 'Weekend promo', created: minsAgo(1600) },
        { id: 'l7', name: 'Kunle R.', source: 'Meta form', stage: 'lost', note: 'Went with a cheaper option', campaign: 'Holiday carousel', created: minsAgo(2900) }
      ],
      connectors: [
        { id: 'meta', name: 'Meta Ads', category: 'Advertising', status: 'connected', auth: 'oauth', desc: 'Reads ad stats, lead forms and campaign settings.', powers: 'Ads Agent, Lead Agent', last: '2 minutes ago' },
        { id: 'respond', name: 'Respond.io', category: 'Messaging', status: 'connected', auth: 'apikey', keyLabel: 'Respond.io API token', desc: 'Your WhatsApp inbox. Reads messages and sends approved replies.', powers: 'Inbox Agent, Follow-up Agent', last: '1 minute ago' },
        { id: 'facebook', name: 'Facebook Pages', category: 'Social', status: 'connected', auth: 'oauth', desc: 'Schedules and publishes posts on your Page.', powers: 'Social Agent', last: '18 minutes ago' },
        { id: 'sheets', name: 'Google Sheets', category: 'Data', status: 'connected', auth: 'oauth', desc: 'Stores leads and daily numbers in a sheet your team can open.', powers: 'Lead Agent, Reports Agent', last: '6 minutes ago' },
        { id: 'gmail', name: 'Gmail', category: 'Email', status: 'error', auth: 'oauth', desc: 'Drafts and sends emails from your inbox.', powers: 'Email Agent', last: 'Authorisation expired', error: 'Authorisation expired' },
        { id: 'make', name: 'Make', category: 'Engine', status: 'connected', auth: 'apikey', keyLabel: 'Make webhook URL', desc: 'The engine that runs your workflows in the background.', powers: 'All agents', last: 'Running' },
        { id: 'supabase', name: 'Supabase', category: 'Data', status: 'connected', auth: 'apikey', keyLabel: 'Project URL', desc: 'Your database and team sign-in.', powers: 'The whole app', last: 'Running' },
        { id: 'canva', name: 'Canva', category: 'Design', status: 'available', auth: 'oauth', desc: 'Creates designs from your brand templates.', powers: 'Content Agent' },
        { id: 'tiktok', name: 'TikTok', category: 'Social', status: 'available', auth: 'oauth', desc: 'Schedules videos on your TikTok account.', powers: 'Social Agent' },
        { id: 'x', name: 'X', category: 'Social', status: 'available', auth: 'oauth', desc: 'Schedules posts on your X account.', powers: 'Social Agent' }
      ],
      team: [
        { id: 'u1', name: 'Ngozi B.', email: 'admin@eminent.demo', role: 'admin', status: 'Active', last: minsAgo(4) },
        { id: 'u2', name: 'Steven K.', email: 'dev@eminent.demo', role: 'dev', status: 'Active', last: minsAgo(12) },
        { id: 'u3', name: 'Ifeanyi D.', email: 'dev2@eminent.demo', role: 'dev', status: 'Active', last: minsAgo(300) },
        { id: 'u4', name: 'Chioma E.', email: 'staff@eminent.demo', role: 'staff', status: 'Active', last: minsAgo(45) }
      ],
      activity: [
        { id: 'x1', t: minsAgo(3), who: 'Lead Agent', text: 'New lead from WhatsApp: Sarah O.', type: 'lead' },
        { id: 'x2', t: minsAgo(14), who: 'Ads Agent', text: 'Proposed pausing Website retargeting', type: 'approval' },
        { id: 'x3', t: minsAgo(22), who: 'Inbox Agent', text: 'Drafted a reply to Sarah O.', type: 'task' },
        { id: 'x4', t: minsAgo(95), who: 'Email Agent', text: 'Stopped: Gmail authorisation expired', type: 'error' },
        { id: 'x5', t: minsAgo(120), who: 'Reports Agent', text: 'Sent the daily report', type: 'task' },
        { id: 'x6', t: minsAgo(300), who: 'Steven K.', text: 'Connected Respond.io', type: 'connector' },
        { id: 'x7', t: minsAgo(1500), who: 'Ngozi B.', text: 'Approved a WhatsApp reply to Emeka N.', type: 'approval' }
      ]
    };
  }

  function alignDates(s) {
    var today = new Date();
    s.daily.forEach(function (d, i) {
      var dt = new Date(today); dt.setDate(today.getDate() - (s.daily.length - 1 - i)); d.date = iso(dt);
    });
    return s;
  }

  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full or blocked */ }
    }, 150);
  }

  function nid(prefix) { state.nextId += 1; return (prefix || '') + state.nextId; }

  var DB = {
    demo: DEMO,

    /* ---------- settings (per device for now; per workspace in Step 3) ---------- */
    getSettings: function () {
      var s = {};
      try { s = JSON.parse(localStorage.getItem(SKEY) || '{}'); } catch (e) { s = {}; }
      var out = Object.assign({}, DEFAULT_SETTINGS, s);
      out.ask = Object.assign({}, DEFAULT_SETTINGS.ask, s.ask || {});
      out.notify = Object.assign({}, DEFAULT_SETTINGS.notify, s.notify || {});
      return out;
    },
    saveSettings: function (s) { try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch (e) { /* ignore */ } },

    /* ---------- auth ---------- */
    signIn: function (email, password) {
      return delay(350).then(function () {
        return DB.load().then(function (S) {
          var m = S.team.filter(function (u) { return u.email.toLowerCase() === String(email).trim().toLowerCase(); })[0];
          if (!m || password !== 'demo1234') throw new Error('Email or password is incorrect.');
          try { localStorage.setItem(UKEY, m.id); } catch (e) { /* ignore */ }
          return m;
        });
      });
    },
    session: function () {
      return DB.load().then(function (S) {
        var id = null;
        try { id = localStorage.getItem(UKEY); } catch (e) { id = null; }
        return S.team.filter(function (u) { return u.id === id; })[0] || null;
      });
    },
    signOut: function () { try { localStorage.removeItem(UKEY); } catch (e) { /* ignore */ } return Promise.resolve(); },

    /* ---------- read ---------- */
    load: function () {
      if (state) return Promise.resolve(state);
      var raw = null;
      try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
      try { state = raw ? JSON.parse(raw) : null; } catch (e) { state = null; }
      if (!state || state.v !== 2) { state = seed(); }
      alignDates(state);
      persist();
      return Promise.resolve(state);
    },
    reset: function () { state = alignDates(seed()); persist(); return Promise.resolve(state); },

    /* ---------- write: tasks ---------- */
    updateTask: function (id, patch) {
      var t = state.tasks.filter(function (x) { return x.id === id; })[0];
      if (t) Object.assign(t, patch);
      persist(); return Promise.resolve(t);
    },
    logTask: function (id, line) {
      var t = state.tasks.filter(function (x) { return x.id === id; })[0];
      if (t) { var d = new Date(); t.log.push(pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' ' + line); }
      persist(); return Promise.resolve(t);
    },
    addTask: function (t) {
      var d = new Date();
      var task = Object.assign({ id: state.nextId + 1, status: 'queued', progress: 0, day: 'today', time: pad(d.getHours()) + ':' + pad(d.getMinutes()), priority: 'normal', connector: null, log: [] }, t);
      state.nextId += 1; task.id = state.nextId;
      state.tasks.unshift(task); persist(); return Promise.resolve(task);
    },

    /* ---------- write: approvals ---------- */
    addApproval: function (a) {
      var ap = Object.assign({ id: nid('a'), status: 'pending', created: new Date().toISOString(), risk: 'low', text: '' }, a);
      state.approvals.unshift(ap); persist(); return Promise.resolve(ap);
    },
    decideApproval: function (id, status, text, by) {
      var a = state.approvals.filter(function (x) { return x.id === id; })[0];
      if (a) { a.status = status; a.decided = new Date().toISOString(); a.by = by; if (text != null) a.text = text; }
      persist(); return Promise.resolve(a);
    },

    /* ---------- write: campaigns, agents, connectors, leads, team ---------- */
    updateCampaign: function (id, patch) {
      var c = state.campaigns.filter(function (x) { return x.id === id; })[0];
      if (c) Object.assign(c, patch);
      persist(); return Promise.resolve(c);
    },
    updateAgent: function (id, patch) {
      var a = state.agents.filter(function (x) { return x.id === id; })[0];
      if (a) Object.assign(a, patch);
      persist(); return Promise.resolve(a);
    },
    setConnector: function (id, patch) {
      var c = state.connectors.filter(function (x) { return x.id === id; })[0];
      if (c) Object.assign(c, patch);
      persist(); return Promise.resolve(c);
    },
    addLead: function (l) {
      var lead = Object.assign({ id: nid('l'), stage: 'new', created: new Date().toISOString(), campaign: '' }, l);
      state.leads.unshift(lead); persist(); return Promise.resolve(lead);
    },
    updateLead: function (id, patch) {
      var l = state.leads.filter(function (x) { return x.id === id; })[0];
      if (l) Object.assign(l, patch);
      persist(); return Promise.resolve(l);
    },
    inviteMember: function (m) {
      var u = Object.assign({ id: nid('u'), status: 'Invited', last: null }, m);
      state.team.push(u); persist(); return Promise.resolve(u);
    },
    setRole: function (id, role) {
      var u = state.team.filter(function (x) { return x.id === id; })[0];
      if (u) u.role = role;
      persist(); return Promise.resolve(u);
    },
    addActivity: function (who, text, type) {
      state.activity.unshift({ id: nid('x'), t: new Date().toISOString(), who: who, text: text, type: type || 'task' });
      if (state.activity.length > 120) state.activity.length = 120;
      persist(); return Promise.resolve();
    },
    flush: function () { clearTimeout(saveTimer); try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ } }
  };

  window.DB = DB;
})();
