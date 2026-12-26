// Auth Supabase (REST GoTrue, sans SDK) — session conservée en localStorage.
(function () {
  var cfg = window.TKK2027_CONFIG || {};
  var KEY = 'tkk2027_session';
  function base() { return (cfg.supabaseUrl || '').replace(/\/$/, ''); }
  function anonH() { return { 'apikey': cfg.supabaseAnonKey, 'Content-Type': 'application/json' }; }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function save(s) { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); }
  function sessionFrom(data) {
    if (!data || !data.access_token) return null;
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token || '',
      expires_at: data.expires_in ? Date.now() + data.expires_in * 1000 : 0,
      user: data.user || null
    };
  }
  async function raw(path, method, body, token) {
    var h = anonH(); if (token) h.Authorization = 'Bearer ' + token;
    var r = await fetch(base() + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined });
    var txt = await r.text(); var data = {};
    try { data = txt ? JSON.parse(txt) : {}; } catch (e) { data = { message: txt }; }
    if (!r.ok) {
      var err = new Error(data.msg || data.message || data.error_description || data.error || ('HTTP ' + r.status));
      err.status = r.status; err.data = data; throw err;
    }
    return data;
  }
  async function refresh(s) {
    var data = await raw('/auth/v1/token?grant_type=refresh_token', 'POST', { refresh_token: s.refresh_token }, cfg.supabaseAnonKey);
    var ns = sessionFrom(data);
    if (ns) { ns.user = ns.user || s.user; save(ns); return ns; }
    return s;
  }
  async function getSession() {
    var s = load(); if (!s) return null;
    if (s.expires_at && Date.now() > s.expires_at - 60000 && s.refresh_token) {
      try { s = await refresh(s); } catch (e) { save(null); return null; }
    }
    return s;
  }
  window.TKKAuth = {
    configured: function () { return !!(cfg.supabaseUrl && cfg.supabaseAnonKey); },
    getSession: getSession,
    async signup(email, password, meta) {
      var data = await raw('/auth/v1/signup', 'POST', { email: email, password: password, data: meta || {} }, cfg.supabaseAnonKey);
      var s = sessionFrom(data);
      if (s) { save(s); return { session: s, user: s.user, needsConfirmation: false }; }
      return { session: null, user: data.user || null, needsConfirmation: true };
    },
    async login(email, password) {
      var data = await raw('/auth/v1/token?grant_type=password', 'POST', { email: email, password: password }, cfg.supabaseAnonKey);
      var s = sessionFrom(data); if (s) save(s); return s;
    },
    async logout() {
      var s = load(); save(null);
      if (s && s.access_token) { try { await raw('/auth/v1/logout', 'POST', null, s.access_token); } catch (e) {} }
    },
    async fetch(path, method, body, prefer) {
      var s = await getSession(); if (!s) throw new Error('non connecté');
      var h = { 'apikey': cfg.supabaseAnonKey, 'Authorization': 'Bearer ' + s.access_token, 'Content-Type': 'application/json' };
      if (prefer) h.Prefer = prefer;
      var r = await fetch(base() + path, { method: method, headers: h, body: body ? JSON.stringify(body) : undefined });
      var txt = await r.text(); var data = null;
      try { data = txt ? JSON.parse(txt) : null; } catch (e) { data = txt; }
      if (!r.ok) {
        var err = new Error((data && (data.message || data.msg || data.code)) || ('HTTP ' + r.status));
        err.status = r.status; err.data = data; throw err;
      }
      return data;
    }
  };
})();
