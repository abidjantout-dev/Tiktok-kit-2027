// Petit client Supabase sans dépendance (REST PostgREST).
// Côté navigateur : clé publishable + jeton utilisateur si connecté (RLS actif).
(function () {
  var cfg = window.TKK2027_CONFIG || {};
  function configured() { return !!(cfg.supabaseUrl && cfg.supabaseAnonKey); }
  async function headers(extra) {
    var token = cfg.supabaseAnonKey;
    if (window.TKKAuth) {
      try { var s = await window.TKKAuth.getSession(); if (s && s.access_token) token = s.access_token; } catch (e) {}
    }
    var h = { 'apikey': cfg.supabaseAnonKey, 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' };
    if (extra) for (var k in extra) h[k] = extra[k];
    return h;
  }
  window.TKK = window.TKK || {};
  window.TKK.supabaseConfigured = configured;
  window.TKK.insert = async function (table, row) {
    if (!configured()) return null;
    try {
      var r = await fetch(cfg.supabaseUrl + '/rest/v1/' + table, {
        method: 'POST', headers: await headers({ 'Prefer': 'return=representation' }), body: JSON.stringify(row)
      });
      return r.ok ? r.json() : null;
    } catch (e) { return null; }
  };
  window.TKK.utm = function () {
    try { return JSON.parse(sessionStorage.getItem('utm') || '{}'); } catch (e) { return {}; }
  };
  window.TKK.makeRef = function (pack) {
    var rnd = Math.random().toString(36).slice(2, 8).toUpperCase();
    return 'TKK-2027-' + pack.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) + '-' + rnd;
  };
})();
