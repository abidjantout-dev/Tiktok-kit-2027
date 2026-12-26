// Paiement via API (aucun lien statique) : connexion requise, puis
// POST /api/checkout crée la commande et initie le paiement GeniusPay/SasPay côté serveur.
(function () {
  var cfg = window.TKK2027_CONFIG || {};
  var WA = cfg.whatsappNumber || '2250170670704';
  if (cfg.whatsappNumber && cfg.whatsappNumber !== '2250170670704') {
    document.querySelectorAll('a[href^="https://wa.me/2250170670704"]').forEach(function (a) {
      a.setAttribute('href', a.getAttribute('href').replace('wa.me/2250170670704', 'wa.me/' + cfg.whatsappNumber));
    });
  }
  document.querySelectorAll('a[href^="https://wa.me/"]').forEach(function (a) {
    a.addEventListener('click', function () {
      if (!window.TKK || !window.TKK.supabaseConfigured()) return;
      var u = window.TKK.utm();
      window.TKK.insert('tkk2027_leads', { source: 'landing_whatsapp', utm_source: u.source || null, utm_medium: u.medium || null, utm_campaign: u.campaign || null, utm_content: u.content || null, message_preview: (a.textContent || '').trim().slice(0, 120) });
    });
  });
  async function startCheckout(pack, rail) {
    var session = null;
    if (window.TKKAuth) { try { session = await window.TKKAuth.getSession(); } catch (e) {} }
    if (!session) {
      sessionStorage.setItem('tkk_pending_pack', pack);
      sessionStorage.setItem('tkk_pending_rail', rail);
      window.location.href = '/compte.html?next=checkout&pack=' + encodeURIComponent(pack) + '&rail=' + encodeURIComponent(rail);
      return;
    }
    var res = null;
    try {
      var r = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': cfg.supabaseAnonKey || '', 'Authorization': 'Bearer ' + session.access_token },
        body: JSON.stringify({ pack: pack, rail: rail, utm: window.TKK ? window.TKK.utm() : {} })
      });
      res = await r.json().catch(function () { return null; });
    } catch (e) { res = null; }
    if (res && res.checkout_url) { window.location.href = res.checkout_url; return; }
    var ref = (res && res.reference) || '';
    var msg = 'Salut ! Je veux payer le pack ' + pack + ' de TikTok Kit 2027' + (ref ? ' (référence ' + ref + ')' : '') + '. Envoie-moi le lien de paiement ' + rail + ' stp.';
    window.open('https://wa.me/' + WA + '?text=' + encodeURIComponent(msg), '_blank');
  }
  document.querySelectorAll('[data-geniuspay],[data-saspay]').forEach(function (btn) {
    btn.addEventListener('click', function (ev) {
      ev.preventDefault();
      var rail = btn.hasAttribute('data-geniuspay') ? 'geniuspay' : 'saspay';
      var pack = btn.getAttribute('data-' + rail);
      startCheckout(pack, rail);
    });
  });
})();
