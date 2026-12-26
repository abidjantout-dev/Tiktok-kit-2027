// Espace client + admin TikTok Kit 2027 (Supabase Auth + PostgREST avec jeton utilisateur).
(function () {
  var cfg = window.TKK2027_CONFIG || {};
  var WA = cfg.whatsappNumber || '2250170670704';
  var PRICES = { essentiel: 25000, lancement: 49000, accompagnement: 99000, beta: 34300 };
  var PACKS = {
    essentiel: { label: 'Essentiel — 25 000 FCFA', desc: 'Création simple de ton compte TikTok éligible, en toute autonomie ensuite.',
      items: ['Compte créé sur ton email neuf (France, USA, Royaume-Uni ou Allemagne)', 'Profil optimisé + double authentification', 'Preuves de création + guide de démarrage PDF', 'Ensuite, tu gères tout seul'] },
    lancement: { label: 'Lancement — 49 000 FCFA ⭐', desc: 'La création plus l\'accompagnement pour décoller.',
      items: ['Tout le pack Essentiel', 'Atelier niche (30 min) : on choisit ta niche ensemble', 'Plan 30 jours : 15 à 20 vidéos de plus d\'1 minute', '3 scripts prêts à tourner', '30 jours de suivi WhatsApp — outils montrés sans secret'] },
    accompagnement: { label: 'Accompagnement complet — 99 000 FCFA', desc: 'On est avec toi jusqu\'à la candidature Creator Rewards.',
      items: ['Tout le pack Lancement', 'Suivi hebdomadaire jusqu\'aux seuils (10 000 abonnés / 100 000 vues)', 'Analyse de tes statistiques', 'Dépôt de ta candidature Creator Rewards', 'Module paiement complet : Payoneer (LIVE) + PayPal (vues)', 'Premières vidéos générées ensemble, ou formation aux outils IA'] },
    beta: { label: 'Lancement bêta BETA30 — 34 300 FCFA', desc: 'Le pack Lancement au tarif bêta, contre ton témoignage.',
      items: ['Tout le pack Lancement', 'Tarif bêta limité aux 10 premières places'] }
  };
  var STATUS = {
    en_attente: 'En attente de paiement', 'payé': 'Payé ✓', 'échoué': 'Paiement échoué',
    abandonné: 'Abandonné', intake_reçu: 'Formulaire reçu', en_cours: 'En cours de création', livré: 'Livré ✓'
  };
  var STAGES = ['', 'compte_créé', 'niche_validée', 'plan_envoyé', 'suivi', 'seuils_atteints', 'candidature', 'terminé'];
  var STAGE_LABELS = { '': '—', compte_créé: 'Compte créé', niche_validée: 'Niche validée', plan_envoyé: 'Plan envoyé', suivi: 'Suivi en cours', seuils_atteints: 'Seuils atteints', candidature: 'Candidature déposée', terminé: 'Terminé' };

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function fmt(n) { return Number(n || 0).toLocaleString('fr-FR') + ' FCFA'; }
  function msg(txt, type) {
    var el = $('globalMsg'); el.textContent = txt; el.className = 'msg ' + (type || 'info');
    el.style.display = 'block'; window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function hideMsg() { $('globalMsg').style.display = 'none'; }
  function badgeClass(st) {
    if (st === 'payé' || st === 'livré') return 'badge paye';
    if (st === 'échoué') return 'badge echec';
    if (st === 'en_attente') return 'badge attente';
    return 'badge';
  }
  function waLink(text) { return 'https://wa.me/' + WA + '?text=' + encodeURIComponent(text); }

  var profile = null, myOrders = [], myIntakes = [], isAdmin = false;

  async function fetchProfile(user) {
    var rows = await window.TKKAuth.fetch('/rest/v1/profiles?id=eq.' + encodeURIComponent(user.id));
    if (rows && rows.length) return rows[0];
    var created = await window.TKKAuth.fetch('/rest/v1/profiles', 'POST', {
      id: user.id, email: user.email,
      full_name: (user.user_metadata && user.user_metadata.full_name) || '',
      whatsapp: (user.user_metadata && user.user_metadata.whatsapp) || ''
    }, 'return=representation');
    return (created && created[0]) || { id: user.id, email: user.email, is_admin: false };
  }

  function roadmapSteps(order, hasIntake) {
    var st = order ? order.status : '';
    var idx = STAGES.indexOf(order ? (order.progress_stage || '') : '');
    var steps = [
      { label: 'Paiement confirmé', done: ['payé', 'intake_reçu', 'en_cours', 'livré'].indexOf(st) > -1 },
      { label: 'Formulaired envoyé (email neuf + nom de ta chaîne)', done: hasIntake || ['intake_reçu', 'en_cours', 'livré'].indexOf(st) > -1 },
      { label: 'Compte TikTok créé et sécurisé', done: idx >= 1 || st === 'livré' }
    ];
    if (order && order.pack !== 'essentiel') {
      steps.push({ label: 'Niche choisie ensemble', done: idx >= 2 });
      steps.push({ label: 'Plan de vidéos envoyé', done: idx >= 3 });
    }
    if (order && order.pack === 'accompagnement') {
      steps.push({ label: 'Suivi hebdomadaire & statistiques', done: idx >= 4 });
      steps.push({ label: 'Seuils atteints (10 000 abonnés / 100 000 vues)', done: idx >= 5 });
      steps.push({ label: 'Candidature Creator Rewards déposée', done: idx >= 6 });
    }
    return steps;
  }

  function renderClient(user) {
    $('welcomeName').textContent = 'Salut ' + ((profile && profile.full_name) || (user.email || '').split('@')[0]) + ' 👋';
    $('userEmail').textContent = user.email || '';
    $('adminBadge').classList.toggle('hidden', !isAdmin);
    $('btnSupport').href = waLink('Salut ! C\'est un client TikTok Kit 2027, j\'ai une question sur mon dossier.');
    var current = null;
    for (var i = 0; i < myOrders.length; i++) {
      if (myOrders[i].status !== 'échoué' && myOrders[i].status !== 'abandonné') { current = myOrders[i]; break; }
    }
    if (!current && myOrders.length) current = myOrders[0];
    var hasIntake = current ? myIntakes.some(function (x) { return x.order_reference === current.reference; }) : myIntakes.length > 0;

    if (current && PACKS[current.pack]) {
      $('packTitle').textContent = PACKS[current.pack].label;
      $('packDesc').textContent = PACKS[current.pack].desc;
      $('packList').innerHTML = PACKS[current.pack].items.map(function (it) { return '<li>' + esc(it) + '</li>'; }).join('');
      $('packStatus').innerHTML = '<span class="' + badgeClass(current.status) + '">' + esc(STATUS[current.status] || current.status) + '</span> <span class="badge">' + esc(current.reference) + '</span>';
      if (current.admin_note) { $('adminNoteBox').classList.remove('hidden'); $('adminNoteText').textContent = current.admin_note; }
      else $('adminNoteBox').classList.add('hidden');
      $('btnForm').href = '/formulaire.html?pack=' + encodeURIComponent(current.pack) + '&ref=' + encodeURIComponent(current.reference);
      $('btnForm').textContent = hasIntake ? 'Voir / renvoyer mon formulaire' : 'Compléter mon formulaire';
      $('formStatus').textContent = hasIntake
        ? '✅ Formulaire reçu ! Ton compte est en préparation selon l\'avancement ci-dessous.'
        : 'Après le paiement, envoie-moi l\'email neuf dédié à ton compte, ton mot de passe temporaire (ou créons le compte ensemble en direct) et le nom de ta chaîne.';
      $('btnVerify').classList.toggle('hidden', current.status !== 'en_attente');
      if (current.pack === 'essentiel' || current.pack === 'lancement' || current.pack === 'accompagnement' || current.pack === 'beta') {
        $('newPack').value = current.pack;
      }
    } else {
      $('packTitle').textContent = 'Aucune formule pour l\'instant';
      $('packDesc').textContent = 'Choisis ta formule ci-dessous, paie-la en toute sécurité, puis complète le formulaire : on s\'occupe du reste.';
      $('packList').innerHTML = '';
      $('packStatus').innerHTML = '';
      $('adminNoteBox').classList.add('hidden');
      $('btnVerify').classList.add('hidden');
    }
    $('roadmap').innerHTML = roadmapSteps(current, hasIntake).map(function (s) {
      return '<li class="' + (s.done ? 'done' : 'todo') + '">' + esc(s.label) + '</li>';
    }).join('');

    if (!myOrders.length) {
      $('myOrders').innerHTML = '<p class="sub">Aucune commande pour l\'instant.</p>';
    } else {
      var rows = myOrders.map(function (o) {
        return '<tr><td>' + esc(o.reference) + '</td><td>' + esc((PACKS[o.pack] || {}).label || o.pack) + '</td><td>' + fmt(o.amount_xof) + '</td><td>' + esc(o.rail || '—') + '</td><td><span class="' + badgeClass(o.status) + '">' + esc(STATUS[o.status] || o.status) + '</span></td><td>' + esc(new Date(o.created_at).toLocaleDateString('fr-FR')) + '</td></tr>';
      }).join('');
      $('myOrders').innerHTML = '<table><thead><tr><th>Référence</th><th>Formule</th><th>Montant</th><th>Rail</th><th>Statut</th><th>Date</th></tr></thead><tbody>' + rows + '</tbody></table>';
    }
    if (!myIntakes.length) {
      $('myIntakes').innerHTML = '<p class="sub">Aucun formulaire envoyé pour l\'instant.</p>';
    } else {
      $('myIntakes').innerHTML = myIntakes.map(function (x) {
        return '<p>✅ <strong>' + esc(x.channel_name || 'Formulaire') + '</strong> — ' + esc(x.pack || '') + ' · ' + esc(new Date(x.created_at).toLocaleDateString('fr-FR')) + (x.order_reference ? ' · Réf. ' + esc(x.order_reference) : '') + '</p>';
      }).join('');
    }
  }

  async function loadClient(user) {
    myOrders = await window.TKKAuth.fetch('/rest/v1/tkk2027_orders?user_id=eq.' + encodeURIComponent(user.id) + '&order=created_at.desc').catch(function () { return []; });
    myIntakes = await window.TKKAuth.fetch('/rest/v1/tkk2027_intake_submissions?user_id=eq.' + encodeURIComponent(user.id) + '&order=created_at.desc').catch(function () { return []; });
    renderClient(user);
  }

  async function startCheckout(pack, rail, btn) {
    var session = await window.TKKAuth.getSession();
    if (!session) { window.location.href = '/compte.html?next=checkout&pack=' + encodeURIComponent(pack) + '&rail=' + encodeURIComponent(rail); return; }
    if (btn) { btn.disabled = true; btn.textContent = 'Redirection vers le paiement sécurisé…'; }
    var res = null;
    try {
      var r = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': cfg.supabaseAnonKey || '', 'Authorization': 'Bearer ' + session.access_token },
        body: JSON.stringify({ pack: pack, rail: rail, utm: window.TKK ? window.TKK.utm() : {} })
      });
      res = await r.json().catch(function () { return null; });
    } catch (e) { res = null; }
    if (btn) { btn.disabled = false; btn.textContent = 'Payer en toute sécurité'; }
    if (res && res.checkout_url) { window.location.href = res.checkout_url; return; }
    var ref = (res && res.reference) || '';
    var m = 'Salut ! Je veux payer la formule ' + pack + ' de TikTok Kit 2027' + (ref ? ' (référence ' + ref + ')' : '') + '. Envoie-moi le lien de paiement ' + rail + ' stp.';
    msg(((res && res.error) || 'Le paiement en ligne n\'a pas pu être initié pour le moment.') + ' Je t\'ouvre WhatsApp pour finaliser avec ta référence.', 'err');
    window.open(waLink(m), '_blank');
  }

  async function verifyPayment(reference) {
    var session = await window.TKKAuth.getSession();
    if (!session || !reference) return null;
    try {
      var r = await fetch('/api/checkout?reference=' + encodeURIComponent(reference), {
        headers: { 'apikey': cfg.supabaseAnonKey || '', 'Authorization': 'Bearer ' + session.access_token }
      });
      var res = await r.json().catch(function () { return null; });
      return res && res.order ? res.order : null;
    } catch (e) { return null; }
  }

  function options(list, current) {
    return list.map(function (v) {
      return '<option value="' + esc(v) + '"' + (v === current ? ' selected' : '') + '>' + esc(STAGE_LABELS[v] || STATUS[v] || v) + '</option>';
    }).join('');
  }

  async function loadAdmin() {
    var orders = await window.TKKAuth.fetch('/rest/v1/tkk2027_orders?order=created_at.desc&limit=200').catch(function () { return []; });
    var intakes = await window.TKKAuth.fetch('/rest/v1/tkk2027_intake_submissions?order=created_at.desc&limit=200').catch(function () { return []; });
    var leads = await window.TKKAuth.fetch('/rest/v1/tkk2027_leads?order=created_at.desc&limit=200').catch(function () { return []; });
    var payments = await window.TKKAuth.fetch('/rest/v1/tkk2027_payments?order=received_at.desc&limit=200').catch(function () { return []; });
    var revenue = orders.filter(function (o) { return ['payé', 'intake_reçu', 'en_cours', 'livré'].indexOf(o.status) > -1; })
      .reduce(function (s, o) { return s + Number(o.amount_xof || 0); }, 0);
    $('statOrders').textContent = orders.length;
    $('statRevenue').textContent = revenue.toLocaleString('fr-FR');
    $('statIntakes').textContent = intakes.length;
    $('statLeads').textContent = leads.length;

    if (!orders.length) $('adminOrders').innerHTML = '<p class="sub">Aucune commande.</p>';
    else {
      var rows = orders.map(function (o) {
        return '<tr data-id="' + esc(o.id) + '">' +
          '<td><strong>' + esc(o.reference) + '</strong><br><span class="sub">' + esc(new Date(o.created_at).toLocaleDateString('fr-FR')) + '</span></td>' +
          '<td>' + esc(o.customer_name || '') + '<br>' + esc(o.email || '') + '<br>' + esc(o.whatsapp || '') + '</td>' +
          '<td>' + esc((PACKS[o.pack] || {}).label || o.pack) + '<br>' + fmt(o.amount_xof) + '<br><span class="sub">' + esc(o.rail || '') + '</span></td>' +
          '<td><select class="ad-status">' + options(Object.keys(STATUS), o.status) + '</select><br>' +
          '<select class="ad-progress">' + options(STAGES, o.progress_stage || '') + '</select></td>' +
          '<td><input class="ad-note" type="text" value="' + esc(o.admin_note || '') + '" placeholder="Message visible par le client"><br>' +
          '<button class="btn btn-small btn-save-order" type="button">Enregistrer</button></td></tr>';
      }).join('');
      $('adminOrders').innerHTML = '<table><thead><tr><th>Commande</th><th>Client</th><th>Formule</th><th>Statut / avancement</th><th>Note client</th></tr></thead><tbody>' + rows + '</tbody></table>';
    }
    $('adminIntakes').innerHTML = intakes.length ? intakes.map(function (x) {
      return '<details><summary>' + esc(x.channel_name || 'Formulaire') + ' — ' + esc(x.pack || '') + ' · ' + esc(x.dedicated_email || '') + ' · ' + esc(new Date(x.created_at).toLocaleDateString('fr-FR')) + (x.order_reference ? ' · Réf. ' + esc(x.order_reference) : '') + '</summary><pre>' + esc(JSON.stringify(x.payload || {}, null, 2)) + '</pre></details>';
    }).join('') : '<p class="sub">Aucun formulaire reçu.</p>';
    $('adminPayments').innerHTML = payments.length
      ? '<table><thead><tr><th>Référence</th><th>Rail</th><th>Statut</th><th>Montant</th><th>Date</th></tr></thead><tbody>' + payments.map(function (p) {
          return '<tr><td>' + esc(p.order_reference || '—') + '</td><td>' + esc(p.rail || '') + '</td><td>' + esc(p.status || '') + '</td><td>' + fmt(p.amount_xof) + '</td><td>' + esc(new Date(p.received_at).toLocaleDateString('fr-FR')) + '</td></tr>';
        }).join('') + '</tbody></table>'
      : '<p class="sub">Aucun paiement journalisé.</p>';
    $('adminLeads').innerHTML = leads.length
      ? '<table><thead><tr><th>Date</th><th>Source</th><th>Campagne</th><th>Aperçu</th></tr></thead><tbody>' + leads.map(function (l) {
          return '<tr><td>' + esc(new Date(l.created_at).toLocaleDateString('fr-FR')) + '</td><td>' + esc(l.source || '') + '</td><td>' + esc(l.utm_campaign || '') + '</td><td>' + esc(l.message_preview || '') + '</td></tr>';
        }).join('') + '</tbody></table>'
      : '<p class="sub">Aucun lead pour l\'instant.</p>';
  }

  async function afterAuth(session) {
    if (!session || !session.user) { showAuth(); return; }
    $('authView').classList.add('hidden');
    $('appView').classList.remove('hidden');
    $('btnLogout').classList.remove('hidden');
    profile = await fetchProfile(session.user).catch(function () { return { id: session.user.id, email: session.user.email, is_admin: false }; });
    isAdmin = !!(profile && profile.is_admin);
    await loadClient(session.user);
    if (isAdmin) { $('adminView').classList.remove('hidden'); await loadAdmin(); }
    else $('adminView').classList.add('hidden');

    var params = new URLSearchParams(location.search);
    if (params.get('paiement') === 'retour' && params.get('ref')) {
      msg('Paiement terminé — je vérifie avec ' + 'le rail le statut de ta commande…', 'info');
      var ord = await verifyPayment(params.get('ref'));
      await loadClient(session.user);
      if (ord && ord.status === 'payé') msg('✅ Paiement confirmé ! Ta commande ' + ord.reference + ' est active. Complète ton formulaire ci-dessous.', 'ok');
      else if (ord) msg('Ta commande ' + ord.reference + ' est en statut « ' + (STATUS[ord.status] || ord.status) + ' ». Si tu viens de payer, la confirmation peut prendre quelques instants — réessaie le bouton « J\'ai payé — vérifier ».', 'info');
      else msg('Je n\'ai pas encore la confirmation du rail. Si tu as payé, clique « J\'ai payé — vérifier » dans quelques instants.', 'info');
      history.replaceState({}, '', '/compte.html');
      return;
    }
    var pendingPack = params.get('pack') || sessionStorage.getItem('tkk_pending_pack');
    var pendingRail = params.get('rail') || sessionStorage.getItem('tkk_pending_rail');
    if ((params.get('next') === 'checkout' || pendingPack) && pendingPack && PRICES[pendingPack]) {
      sessionStorage.removeItem('tkk_pending_pack'); sessionStorage.removeItem('tkk_pending_rail');
      msg('Compte connecté ✅ Je lance le paiement de ta formule…', 'ok');
      startCheckout(pendingPack, pendingRail || 'geniuspay', null);
    }
  }

  function showAuth() {
    $('authView').classList.remove('hidden');
    $('appView').classList.add('hidden');
    $('adminView').classList.add('hidden');
    $('btnLogout').classList.add('hidden');
  }

  function bind() {
    var tabL = $('tabLogin'), tabS = $('tabSignup');
    function showLogin() { tabL.classList.add('on'); tabS.classList.remove('on'); $('formLogin').classList.remove('hidden'); $('formSignup').classList.add('hidden'); }
    function showSignup() { tabS.classList.add('on'); tabL.classList.remove('on'); $('formSignup').classList.remove('hidden'); $('formLogin').classList.add('hidden'); }
    tabL.addEventListener('click', showLogin);
    tabS.addEventListener('click', showSignup);

    $('formLogin').addEventListener('submit', async function (e) {
      e.preventDefault(); $('loginError').style.display = 'none';
      try {
        var s = await window.TKKAuth.login($('loginEmail').value.trim(), $('loginPassword').value);
        hideMsg(); await afterAuth(s);
      } catch (err) {
        var el = $('loginError');
        el.textContent = err.status === 400 ? 'Email ou mot de passe incorrect. Réessaie, ou crée un compte si tu n\'en as pas encore.' : ('Connexion impossible : ' + err.message);
        el.style.display = 'block';
      }
    });
    $('formSignup').addEventListener('submit', async function (e) {
      e.preventDefault(); $('suError').style.display = 'none'; $('suMsg').style.display = 'none';
      try {
        var res = await window.TKKAuth.signup($('suEmail').value.trim(), $('suPassword').value, {
          full_name: $('suName').value.trim(), whatsapp: $('suWhatsapp').value.trim()
        });
        if (res.needsConfirmation) {
          var m = $('suMsg'); m.textContent = 'Compte créé ! Confirme ton email dans ta boîte mail, puis connecte-toi.'; m.style.display = 'block'; showLogin(); return;
        }
        hideMsg(); await afterAuth(res.session);
      } catch (err) {
        var el = $('suError');
        el.textContent = /already|registered|exists/i.test(err.message) ? 'Un compte existe déjà avec cet email : connecte-toi.' : ('Inscription impossible : ' + err.message);
        el.style.display = 'block';
      }
    });
    $('btnLogout').addEventListener('click', async function () { await window.TKKAuth.logout(); showAuth(); });
    $('btnCheckout').addEventListener('click', function () { startCheckout($('newPack').value, $('newRail').value, $('btnCheckout')); });
    $('btnVerify').addEventListener('click', async function () {
      var current = myOrders[0];
      if (!current) return;
      msg('Vérification du paiement auprès du rail…', 'info');
      var ord = await verifyPayment(current.reference);
      await loadClient((await window.TKKAuth.getSession()).user);
      if (ord && ord.status === 'payé') msg('✅ Paiement confirmé ! Complète ton formulaire ci-dessous.', 'ok');
      else msg('Le paiement n\'apparaît pas encore confirmé. Si tu as bien payé, attends quelques instants puis réessaie — sinon écris-moi sur WhatsApp avec ta référence ' + current.reference + '.', 'info');
    });
    $('adminOrders').addEventListener('click', async function (e) {
      var btn = e.target.closest('.btn-save-order'); if (!btn) return;
      var tr = btn.closest('tr'); var id = tr.getAttribute('data-id');
      btn.disabled = true; btn.textContent = '…';
      try {
        await window.TKKAuth.fetch('/rest/v1/tkk2027_orders?id=eq.' + encodeURIComponent(id), 'PATCH', {
          status: tr.querySelector('.ad-status').value,
          progress_stage: tr.querySelector('.ad-progress').value,
          admin_note: tr.querySelector('.ad-note').value,
          updated_at: new Date().toISOString()
        }, 'return=minimal');
        msg('Commande mise à jour ✅ Le client voit le nouvel avancement dans son espace.', 'ok');
        var session = await window.TKKAuth.getSession();
        await loadClient(session.user); await loadAdmin();
      } catch (err) { msg('Mise à jour impossible : ' + err.message, 'err'); }
      btn.disabled = false; btn.textContent = 'Enregistrer';
    });
    $('btnSupport').href = waLink('Salut ! Je suis client TikTok Kit 2027 et j\'ai une question sur mon dossier.');
  }

  (async function init() {
    bind();
    if (!window.TKKAuth || !window.TKKAuth.configured()) {
      msg('La connexion des comptes n\'est pas encore configurée sur ce site (URL/clé Supabase manquantes dans js/config.js).', 'err');
      return;
    }
    var session = await window.TKKAuth.getSession();
    if (session) await afterAuth(session); else showAuth();
  })();
})();
