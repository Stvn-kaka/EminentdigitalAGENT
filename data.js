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

  var DEMO = !EDA_CONFIG.SUPABASE_URL || /[?&]demo=1/.test(location.search);
  var KEY = 'eda.demo.v2', SKEY = DEMO ? 'eda.settings.v2' : 'eda.settings.live', UKEY = 'eda.session.v2';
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
    targetCpl: DEMO ? 5 : 1500,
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

  /* ============ live mode: Supabase ============ */
  function makeLive() {
    var sb = null, me = null, rt = null, rtTimer = null, loadedOnce = false;
    var AGENT_ORDER = ['ads', 'leads', 'inbox', 'content', 'social', 'reports', 'email', 'followup', 'research', 'billing'];
    var blank = function () { return { v: 2, agents: [], tasks: [], approvals: [], campaigns: [], daily: [], leads: [], connectors: [], team: [], activity: [], questions: [] }; };
    function fill(target, src) { Object.keys(src).forEach(function (k) { target[k] = src[k]; }); return target; }
    state = blank();

    function client() {
      if (!sb) {
        if (!window.supabase) throw new Error('Could not load the sign-in service. Check your connection and refresh.');
        sb = window.supabase.createClient(EDA_CONFIG.SUPABASE_URL, EDA_CONFIG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
      }
      return sb;
    }
    function agoText(t) {
      if (!t) return '';
      var m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000));
      if (m < 1) return 'Just now'; if (m < 60) return m + ' min ago';
      var h = Math.round(m / 60); if (h < 24) return h + (h === 1 ? ' hour ago' : ' hours ago');
      var d = Math.round(h / 24); return d + (d === 1 ? ' day ago' : ' days ago');
    }
    var num = function (v) { return Number(v) || 0; };
    var find = function (list, id) { return list.filter(function (x) { return String(x.id) === String(id); })[0]; };
    function friendly(err) {
      var m = (err && err.message) || 'Something went wrong.';
      if (err && (err.code === '42501' || /row-level security|permission/i.test(m))) return 'Your role is not allowed to do that.';
      if (/Failed to fetch|NetworkError|network/i.test(m)) return 'No connection. Your change was not saved.';
      return m;
    }
    function fail(err) { if (LIVE.onError) LIVE.onError(friendly(err)); return refresh(); }

    /* row mappers: database columns to the shapes the screens use */
    function mTask(r) { return { id: r.id, agent: r.agent_id, title: r.title, status: r.status, progress: r.progress, day: r.day, time: r.time, priority: r.priority, connector: r.connector_id, log: r.log || [], error: r.error || undefined, note: r.note || '' }; }
    function mApproval(r) { return { id: r.id, status: r.status, kind: r.kind, agent: r.agent_id, title: r.title, created: r.created_at, risk: r.risk, ref: r.ref || null, taskId: r.task_id, text: r.body || '', decided: r.decided_at, by: r.decided_by_name }; }
    function mAgent(r) { return { id: r.id, name: r.name, role: r.role, status: r.status, health: r.health, last: r.last_run ? Math.max(0, Math.round((Date.now() - new Date(r.last_run).getTime()) / 60000)) : null }; }
    function mConn(r) { return { id: r.id, name: r.name, category: r.category, status: r.status, auth: r.auth, keyLabel: r.key_label, desc: r.description, powers: r.powers, last: r.status === 'error' ? (r.error || 'Needs attention') : agoText(r.last_checked), error: r.error }; }
    function mLead(r) { return { id: r.id, name: r.name, source: r.source, stage: r.stage, note: r.note, campaign: r.campaign || '', created: r.created_at }; }
    function mCampaign(r) { return { id: r.id, name: r.name, status: r.status, spend: num(r.spend), leads: r.leads, won: r.won, revenue: num(r.revenue), clicks: 0, scaled: r.scaled }; }

    function mQuestion(r) { return { wantDeck: !!r.want_deck, id: r.id, user: r.user_name || '', userId: r.user_id, text: r.question, status: r.status, answer: r.answer || '', created: r.created_at, answered: r.answered_at }; }

    function readLocal() { try { return JSON.parse(localStorage.getItem(SKEY) || '{}'); } catch (e) { return {}; } }

    async function loadMe(user) {
      var p = await client().from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (p.error || !p.data) throw new Error('Your account is not set up yet. Ask an admin.');
      if (p.data.role === 'pending') throw new Error('Your account is waiting for approval. Ask your admin to give you access, then sign in again.');
      me = { id: p.data.id, name: p.data.name || user.email, email: p.data.email, role: p.data.role, status: p.data.status };
      client().from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', me.id).then(function () {}, function () {});
      subscribe();
      return me;
    }

    function subscribe() {
      if (rt) return;
      try {
        rt = client().channel('eda-live').on('postgres_changes', { event: '*', schema: 'public' }, function () {
          clearTimeout(rtTimer); rtTimer = setTimeout(refresh, 500);
        }).subscribe();
      } catch (e) { rt = null; }
    }
    async function refresh() { if (!me) return; await LIVE.load(); if (LIVE.onChange) LIVE.onChange(); }
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
    setInterval(function () { if (!document.hidden) refresh(); }, 60000);

    async function run(q) {
      var r = await q;
      if (r.error) { await fail(r.error); throw r.error; }
      return r;
    }
    async function upd(table, id, patch) {
      var r = await client().from(table).update(patch).eq('id', id).select('id');
      if (r.error) { await fail(r.error); return false; }
      if (!r.data || !r.data.length) { await fail({ code: '42501' }); return false; }
      return true;
    }
    function pick(patch, map) {
      var out = {};
      Object.keys(patch).forEach(function (k) { if (map[k] !== undefined) { if (map[k]) out[map[k]] = patch[k]; } else out[k] = patch[k]; });
      return out;
    }

    var LIVE = {
      demo: false, onChange: null, onError: null, lastError: null,

      getSettings: function () {
        var s = readLocal(), out = Object.assign({}, DEFAULT_SETTINGS, s);
        out.ask = Object.assign({}, DEFAULT_SETTINGS.ask, s.ask || {});
        out.notify = Object.assign({}, DEFAULT_SETTINGS.notify, s.notify || {});
        return out;
      },
      saveSettings: function (s) {
        try { localStorage.setItem(SKEY, JSON.stringify(s)); } catch (e) { /* ignore */ }
        if (me && (me.role === 'admin' || me.role === 'dev')) {
          client().from('settings').update({ brand: s.brand, accent: s.accent, currency: s.currency, target_cpl: s.targetCpl, ask: s.ask, notify: s.notify, updated_at: new Date().toISOString() }).eq('id', 1).then(function () {}, function () {});
        }
      },

      signIn: async function (email, password) {
        var r = await client().auth.signInWithPassword({ email: String(email).trim(), password: password });
        if (r.error) throw new Error(/invalid/i.test(r.error.message) ? 'Email or password is incorrect.' : friendly(r.error));
        try { return await loadMe(r.data.user); } catch (e) { await client().auth.signOut(); me = null; throw e; }
      },
      session: async function () {
        try {
          var r = await client().auth.getSession();
          if (!r.data || !r.data.session) return null;
          return await loadMe(r.data.session.user);
        } catch (e) { return null; }
      },
      /* ---- push alerts for this device ---- */
      pushKey: async function () {
        var r = await fetch(EDA_CONFIG.SUPABASE_URL + '/functions/v1/notify', { headers: { apikey: EDA_CONFIG.SUPABASE_ANON_KEY } });
        if (!r.ok) throw new Error('Alerts are not set up on the server yet.');
        return (await r.json()).publicKey;
      },
      pushSave: async function (sub) {
        var j = sub.toJSON ? sub.toJSON() : sub;
        var r = await client().from('push_subscriptions').upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: 'endpoint' });
        if (r.error) throw new Error('Could not save alerts for this device. ' + friendly(r.error));
      },
      pushRemove: async function (endpoint) { await client().from('push_subscriptions').delete().eq('endpoint', endpoint); },
      signOut: async function () {
        me = null; loadedOnce = false;
        try { if (rt) { client().removeChannel(rt); } } catch (e) { /* ignore */ }
        rt = null; fill(state, blank());
        try { await client().auth.signOut(); } catch (e) { /* ignore */ }
      },

      load: async function () {
        if (!me) { fill(state, blank()); return state; }
        var c = client(), since = new Date(); since.setDate(since.getDate() - 13);
        try {
          var q = await Promise.all([
            c.from('agents').select('*'),
            c.from('tasks').select('*').order('created_at', { ascending: false }).limit(200),
            c.from('approvals').select('*').order('created_at', { ascending: false }).limit(100),
            c.from('campaigns').select('*').order('name'),
            c.from('daily_stats').select('*').gte('day', iso(since)).order('day'),
            c.from('leads').select('*').order('created_at', { ascending: false }).limit(300),
            c.from('connectors').select('*'),
            c.from('profiles').select('*').order('created_at'),
            c.from('activity').select('*').order('created_at', { ascending: false }).limit(120),
            c.from('settings').select('*').eq('id', 1).maybeSingle(),
            c.from('questions').select('*').order('created_at', { ascending: false }).limit(60)
          ]);
          var bad = q.slice(0, 10).map(function (r) { return r.error; }).filter(Boolean)[0];
          if (bad) throw bad;
          var rows = function (i) { return q[i].data || []; };
          fill(state, {
            v: 2,
            agents: rows(0).map(mAgent).sort(function (a, b) { return AGENT_ORDER.indexOf(a.id) - AGENT_ORDER.indexOf(b.id); }),
            tasks: rows(1).map(mTask),
            approvals: rows(2).map(mApproval),
            campaigns: rows(3).map(mCampaign),
            daily: rows(4).map(function (r) { return { date: r.day, spend: num(r.spend), revenue: num(r.revenue), leads: r.leads, won: r.won }; }),
            leads: rows(5).map(mLead),
            connectors: rows(6).map(mConn),
            team: rows(7).map(function (r) { return { id: r.id, name: r.name || r.email, email: r.email, role: r.role, status: r.status, last: r.last_seen }; }),
            activity: rows(8).map(function (r) { return { id: r.id, t: r.created_at, who: r.who, text: r.text, type: r.type }; }),
            questions: rows(10).map(mQuestion),
            researchReady: !q[10].error
          });
          var s = q[9].data;
          if (s) {
            var loc = readLocal(), m = { brand: s.brand, accent: s.accent, currency: s.currency, ask: s.ask, notify: s.notify };
            if (Number(s.target_cpl) !== 5) m.targetCpl = Number(s.target_cpl);   // 5 is the untouched database default
            try { localStorage.setItem(SKEY, JSON.stringify(Object.assign(loc, m))); } catch (e) { /* ignore */ }
          }
          loadedOnce = true; LIVE.lastError = null;
        } catch (e) { LIVE.lastError = friendly(e); }
        return state;
      },
      reset: function () { return Promise.resolve(state); },
      flush: function () {},

      /* ---- tasks ---- */
      updateTask: async function (id, patch) {
        var t = find(state.tasks, id); if (t) Object.assign(t, patch);
        await upd('tasks', id, Object.assign(pick(patch, { agent: 'agent_id', connector: 'connector_id' }), { updated_at: new Date().toISOString() }));
        return t;
      },
      logTask: async function (id, line) {
        var t = find(state.tasks, id), d = new Date();
        if (t) { t.log.push(pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' ' + line); await upd('tasks', id, { log: t.log }); }
        return t;
      },
      addTask: async function (t) {
        var d = new Date(), row = Object.assign({ status: 'queued', progress: 0, day: 'today', time: pad(d.getHours()) + ':' + pad(d.getMinutes()), priority: 'normal', connector: null, log: [] }, t);
        var r = await run(client().from('tasks').insert({ agent_id: row.agent, title: row.title, status: row.status, progress: row.progress, day: row.day, time: row.time, priority: row.priority, connector_id: row.connector, log: row.log, note: row.note || null }).select().single());
        var task = mTask(r.data); state.tasks.unshift(task); return task;
      },

      /* ---- approvals ---- */
      addApproval: async function (a) {
        var r = await run(client().from('approvals').insert({ kind: a.kind, agent_id: a.agent, title: a.title, risk: a.risk || 'low', body: a.text || '', ref: a.ref || null, task_id: a.taskId || null }).select().single());
        var ap = mApproval(r.data); state.approvals.unshift(ap); return ap;
      },
      decideApproval: async function (id, status, text, by) {
        var a = find(state.approvals, id);
        if (a) { a.status = status; a.decided = new Date().toISOString(); a.by = by; if (text != null) a.text = text; }
        await upd('approvals', id, { status: status, body: text != null ? text : (a && a.text) || '', decided_by: me.id, decided_by_name: by, decided_at: new Date().toISOString() });
        return a;
      },

      /* ---- campaigns, agents, connectors, leads, team ---- */
      updateCampaign: async function (id, patch) { var c = find(state.campaigns, id); if (c) Object.assign(c, patch); await upd('campaigns', id, pick(patch, { clicks: null })); return c; },
      updateAgent: async function (id, patch) { var a = find(state.agents, id); if (a) Object.assign(a, patch); await upd('agents', id, pick(patch, { last: null })); return a; },
      setConnector: async function (id, patch) {
        var c = find(state.connectors, id); if (c) Object.assign(c, patch);
        var row = { status: patch.status, error: patch.error || null, last_checked: patch.status === 'connected' ? new Date().toISOString() : null };
        if (patch.status === 'connected' && c) c.last = 'Just now';
        await upd('connectors', id, row); return c;
      },
      addLead: async function (l) {
        var r = await run(client().from('leads').insert({ name: l.name, source: l.source || 'Website', note: l.note || '', campaign: l.campaign || null, stage: l.stage || 'new' }).select().single());
        var lead = mLead(r.data); state.leads.unshift(lead); return lead;
      },
      updateLead: async function (id, patch) { var l = find(state.leads, id); if (l) Object.assign(l, patch); await upd('leads', id, { stage: patch.stage }); return l; },
      inviteMember: function () {
        return Promise.reject(new Error('Add them in Supabase: Authentication, Users, Add user. They show up here as Waiting for approval, then you choose their role.'));
      },
      setRole: async function (id, role) { var u = find(state.team, id); if (u) u.role = role; await upd('profiles', id, { role: role }); return u; },
      /* ---- research questions (answered by the engine) ---- */
      askQuestion: async function (text, wantDeck) {
        var row = { question: text, user_name: me.name }; if (wantDeck) row.want_deck = true;
        var r = await client().from('questions').insert(row).select().single();
        if (r.error) throw new Error(friendly(r.error));
        var q = mQuestion(r.data); state.questions.unshift(q); return q;
      },
      retryQuestion: async function (id) {
        var r = await client().from('questions').update({ status: 'pending' }).eq('id', id).select('id');
        if (r.error || !r.data || !r.data.length) throw new Error(r.error ? friendly(r.error) : 'You can only retry your own questions.');
        var q = find(state.questions, id); if (q) q.status = 'pending'; return q;
      },
      deleteQuestion: async function (id) {
        var r = await client().from('questions').delete().eq('id', id).select('id');
        if (r.error) throw new Error(friendly(r.error));
        state.questions = state.questions.filter(function (x) { return String(x.id) !== String(id); }); return true;
      },
      addActivity: async function (who, text, type) {
        state.activity.unshift({ id: 'tmp' + Date.now(), t: new Date().toISOString(), who: who, text: text, type: type || 'task' });
        if (state.activity.length > 120) state.activity.length = 120;
        try { await client().from('activity').insert({ who: who, text: text, type: type || 'task' }); } catch (e) { /* activity is best effort */ }
      }
    };
    return LIVE;
  }

  var DEMO_DB = {
    demo: true,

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
      if (!state.questions) state.questions = [];
      alignDates(state);
      persist();
      return Promise.resolve(state);
    },
    reset: function () { state = alignDates(seed()); persist(); return Promise.resolve(state); },

    /* ---------- write: tasks ---------- */
    updateTask: function (id, patch) {
      var t = state.tasks.filter(function (x) { return String(x.id) === String(id); })[0];
      if (t) Object.assign(t, patch);
      persist(); return Promise.resolve(t);
    },
    logTask: function (id, line) {
      var t = state.tasks.filter(function (x) { return String(x.id) === String(id); })[0];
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
      var a = state.approvals.filter(function (x) { return String(x.id) === String(id); })[0];
      if (a) { a.status = status; a.decided = new Date().toISOString(); a.by = by; if (text != null) a.text = text; }
      persist(); return Promise.resolve(a);
    },

    /* ---------- write: campaigns, agents, connectors, leads, team ---------- */
    updateCampaign: function (id, patch) {
      var c = state.campaigns.filter(function (x) { return String(x.id) === String(id); })[0];
      if (c) Object.assign(c, patch);
      persist(); return Promise.resolve(c);
    },
    updateAgent: function (id, patch) {
      var a = state.agents.filter(function (x) { return String(x.id) === String(id); })[0];
      if (a) Object.assign(a, patch);
      persist(); return Promise.resolve(a);
    },
    setConnector: function (id, patch) {
      var c = state.connectors.filter(function (x) { return String(x.id) === String(id); })[0];
      if (c) Object.assign(c, patch);
      persist(); return Promise.resolve(c);
    },
    addLead: function (l) {
      var lead = Object.assign({ id: nid('l'), stage: 'new', created: new Date().toISOString(), campaign: '' }, l);
      state.leads.unshift(lead); persist(); return Promise.resolve(lead);
    },
    updateLead: function (id, patch) {
      var l = state.leads.filter(function (x) { return String(x.id) === String(id); })[0];
      if (l) Object.assign(l, patch);
      persist(); return Promise.resolve(l);
    },
    onChange: null,
    onError: null,
    askQuestion: function (text, wantDeck) {
      var q = { id: nid('q'), user: 'You', userId: null, text: text, status: 'researching', answer: '', created: new Date().toISOString(), answered: null };
      state.questions.unshift(q); persist();
      setTimeout(function () {
        q.status = 'done'; q.answered = new Date().toISOString();
        var sample = { answer: 'This is a sample answer. In your live workspace your agent searches the web for each question, reads the pages it finds and writes the answer here with links to its sources.', confidence: 'medium', sources: [{ title: 'Example source', url: 'https://example.com' }], caveats: 'Demo mode: nothing was searched and these figures are made up.' };
        if (wantDeck) {
          sample.charts = [{ type: 'bar', title: 'Sample: cost per lead by channel', unit: '$', labels: ['Facebook', 'Instagram', 'Google', 'WhatsApp'], values: [4.2, 5.1, 7.8, 3.4], note: 'Sample numbers for the demo.' }, { type: 'line', title: 'Sample: leads per week', unit: '', labels: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'], values: [18, 22, 21, 30, 34, 41] }];
          sample.slides = [{ title: 'The short answer', bullets: ['Sample point one, written in plain words', 'Sample point two with a number to remember', 'Sample point three: what to do next'] }, { title: 'Where the money goes', bullets: ['WhatsApp is cheapest per lead', 'Google costs the most'], chart: 0 }, { title: 'Is it growing?', bullets: ['Leads have more than doubled in six weeks'], chart: 1 }];
        }
        q.answer = JSON.stringify(sample);
        persist(); if (DEMO_DB.onChange) DEMO_DB.onChange();
      }, 2500);
      return Promise.resolve(q);
    },
    retryQuestion: function (id) { var q = state.questions.filter(function (x) { return String(x.id) === String(id); })[0]; if (q) q.status = 'researching'; persist(); return Promise.resolve(q); },
    deleteQuestion: function (id) { state.questions = state.questions.filter(function (x) { return String(x.id) !== String(id); }); persist(); return Promise.resolve(true); },
    inviteMember: function (m) {
      var u = Object.assign({ id: nid('u'), status: 'Invited', last: null }, m);
      state.team.push(u); persist(); return Promise.resolve(u);
    },
    setRole: function (id, role) {
      var u = state.team.filter(function (x) { return String(x.id) === String(id); })[0];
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

  window.DB = DEMO ? DEMO_DB : makeLive();
})();
