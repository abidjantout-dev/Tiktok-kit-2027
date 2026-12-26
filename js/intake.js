// Formulaire post-paiement : pré-remplit pack/référence depuis l'URL,
// enregistre la soumission dans Supabase (en plus du message WhatsApp existant).
(function () {
  var params = new URLSearchParams(location.search);
  var refInput = document.getElementById('ref');
  if (params.get('ref') && refInput && !refInput.value) refInput.value = params.get('ref');
  var form = document.getElementById('intake');
  if (!form) return;
  form.addEventListener('submit', async function () {
    if (!window.TKK || !window.TKK.supabaseConfigured()) return;
    var session = null;
    if (window.TKKAuth) { try { session = await window.TKKAuth.getSession(); } catch (e) {} }
    var packSel = document.getElementById('pack');
    var pack = packSel ? packSel.value : (params.get('pack') || '');
    var payload = {};
    form.querySelectorAll('input, select, textarea').forEach(function (el) {
      if (!el.id) return;
      payload[el.id] = (el.type === 'radio' || el.type === 'checkbox') ? (el.checked ? el.value : undefined) : el.value;
    });
    var emailEl = document.getElementById('email') || document.getElementById('emailNew');
    var userEl = document.getElementById('username1');
    window.TKK.insert('tkk2027_intake_submissions', {
      order_reference: refInput ? (refInput.value || null) : null,
      user_id: session && session.user ? session.user.id : null,
      pack: pack || null,
      dedicated_email: emailEl ? emailEl.value : null,
      channel_name: userEl ? userEl.value : null,
      payload: payload
    });
  });
})();
