// Lớp gọi dữ liệu: Supabase (chạy thật) hoặc localStorage (chế độ demo).
(function () {
  var C = window.GALA_CONFIG || {};
  var live = !!(C.SUPABASE_URL && C.SUPABASE_ANON_KEY && window.supabase && window.supabase.createClient);
  var API = { live: live };

  if (live) {
    var sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
    var rpc = async function (fn, args) {
      var res = await sb.rpc(fn, args || {});
      if (res.error) throw new Error(res.error.message || 'network');
      return res.data;
    };
    API.getState = function () { return rpc('get_state'); };
    API.checkVoted = function (device) { return rpc('check_voted', { p_device: device }); };
    API.submitVote = function (device, team, code, fp, ua) {
      return rpc('submit_vote', { p_device: device, p_team: team, p_code: code, p_fp: fp, p_ua: ua });
    };
    API.adminState = function (pin) { return rpc('admin_state', { p_pin: pin }); };
    API.adminOpen = function (pin, minutes) { return rpc('admin_open', { p_pin: pin, p_minutes: minutes }); };
    API.adminClose = function (pin) { return rpc('admin_close', { p_pin: pin }); };
    API.adminSetReveal = function (pin, n) { return rpc('admin_set_reveal', { p_pin: pin, p_n: n }); };
    API.adminReset = function (pin) { return rpc('admin_reset', { p_pin: pin }); };
    API.adminSetTeams = function (pin, names) { return rpc('admin_set_teams', { p_pin: pin, p_names: names }); };
    API.adminResults = function (pin) { return rpc('admin_results', { p_pin: pin }); };
    API.adminVotes = function (pin) { return rpc('admin_votes', { p_pin: pin }); };
  } else {
    // ---------- CHẾ ĐỘ DEMO: mô phỏng đúng các hàm của schema.sql ----------
    var KEY = 'gala_demo_v1', DEMO_PIN = 'demo';
    var rnd = function () { return Math.random().toString(16).slice(2, 10); };
    var fresh = function () {
      return { teams: [1, 2, 3].map(function (i) { return { id: i, name: 'Đội ' + i }; }),
               status: 'idle', code: rnd(), closes_at: null, revealed: 0, votes: [] };
    };
    var load = function () {
      try { var d = JSON.parse(localStorage.getItem(KEY)); if (d && d.teams) return d; } catch (e) {}
      var f = fresh();
      try { localStorage.setItem(KEY, JSON.stringify(f)); } catch (e) {}  // lưu ngay để mã QR không đổi giữa các lần đọc
      return f;
    };
    var save = function (d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} };
    var eff = function (d) {
      return d.status === 'open' && d.closes_at && d.closes_at <= Date.now() ? 'closed' : d.status;
    };
    var pub = function (d) {
      return { status: eff(d), closes_at: d.closes_at ? new Date(d.closes_at).toISOString() : null,
               server_now: new Date().toISOString(), total: d.votes.length,
               teams: d.teams.map(function (t) { return { id: t.id, name: t.name }; }) };
    };
    var chk = function (pin) { if (pin !== DEMO_PIN) throw new Error('bad_pin'); };
    var adm = function (d) { var s = pub(d); s.code = d.code; s.revealed = d.revealed; return s; };

    API.getState = async function () { return pub(load()); };
    API.checkVoted = async function (device) { return load().votes.some(function (v) { return v.device === device; }); };
    API.submitVote = async function (device, team, code, fp, ua) {
      var d = load();
      if (!device || device.length < 16 || device.length > 64) return { ok: false, error: 'bad_device' };
      var st = eff(d);
      if (st === 'idle') return { ok: false, error: 'not_open' };
      if (st === 'closed') return { ok: false, error: 'closed' };
      if (code !== d.code) return { ok: false, error: 'bad_code' };
      if (!d.teams.some(function (t) { return t.id === team; })) return { ok: false, error: 'bad_team' };
      if (d.votes.some(function (v) { return v.device === device; })) return { ok: false, error: 'already_voted' };
      d.votes.push({ device: device, team: team, fp: (fp || '').slice(0, 64), ua: (ua || '').slice(0, 200), t: Date.now() });
      save(d);
      return { ok: true };
    };
    API.adminState = async function (pin) { chk(pin); return adm(load()); };
    API.adminOpen = async function (pin, minutes) {
      chk(pin); var d = load();
      d.status = 'open'; d.closes_at = Date.now() + Math.max(1, Math.min(minutes || 3, 60)) * 60000; d.revealed = 0;
      save(d); return adm(d);
    };
    API.adminClose = async function (pin) {
      chk(pin); var d = load(); d.status = 'closed'; d.closes_at = Date.now(); save(d); return adm(d);
    };
    API.adminSetReveal = async function (pin, n) {
      chk(pin); var d = load();
      if (eff(d) !== 'closed') throw new Error('not_closed');
      d.revealed = Math.max(0, Math.min(n || 0, 3)); save(d); return adm(d);
    };
    API.adminReset = async function (pin) {
      chk(pin); var d = load();
      d.votes = []; d.status = 'idle'; d.closes_at = null; d.revealed = 0; d.code = rnd();
      save(d); return adm(d);
    };
    API.adminSetTeams = async function (pin, names) {
      chk(pin); var d = load();
      if (!Array.isArray(names) || names.length < 2 || names.length > 20) throw new Error('bad_input');
      var clean = names.map(function (n) { return String(n).trim(); });
      if (clean.some(function (n) { return !n || n.length > 40; })) throw new Error('bad_input');
      if (d.votes.length) throw new Error('has_votes');
      d.teams = clean.map(function (n, i) { return { id: i + 1, name: n }; });
      save(d); return adm(d);
    };
    API.adminResults = async function (pin) {
      chk(pin); var d = load();
      var teams = d.teams.map(function (t, i) {
        return { id: t.id, name: t.name, sort: i + 1, votes: d.votes.filter(function (v) { return v.team === t.id; }).length };
      }).sort(function (a, b) { return b.votes - a.votes || a.sort - b.sort; });
      var by = {};
      d.votes.forEach(function (v) { if (v.fp) by[v.fp] = (by[v.fp] || 0) + 1; });
      var dups = Object.keys(by).filter(function (k) { return by[k] > 1; })
        .map(function (k) { return { fp: k.slice(0, 8), n: by[k] }; })
        .sort(function (a, b) { return b.n - a.n; }).slice(0, 20);
      return { total: d.votes.length, teams: teams, dups: dups };
    };
    API.adminVotes = async function (pin) {
      chk(pin); var d = load();
      return d.votes.map(function (v) {
        var t = d.teams.filter(function (x) { return x.id === v.team; })[0];
        return { time: new Date(v.t).toISOString(), team: t ? t.name : v.team,
                 device: v.device.slice(0, 8), fp: (v.fp || '').slice(0, 8), ua: v.ua };
      });
    };
  }
  window.API = API;
})();
