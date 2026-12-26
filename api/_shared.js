// Logique commune serveur — TikTok Kit 2027 (webhooks + checkout).
// Clés secrètes uniquement côté serveur (variables d'environnement Vercel).
const crypto = require('crypto');

// Valeurs publiques du projet, les mêmes que dans js/config.js. Seule la clé de service est secrète.
const PUBLIC_URL = 'https://vuxmprozgnochxxrymrt.supabase.co';
const PUBLIC_KEY = 'sb_publishable_55j8tnE6qZTPnDdl5y1XpQ_gTekdSTC';

// L'adresse est toujours celle du projet utilisé par le site : l'intégration Supabase de Vercel
// remplit SUPABASE_URL avec le projet qu'elle relie, qui peut être un autre.
// SUPABASE_SECRET_KEY, posée par l'intégration, passe avant SUPABASE_SERVICE_ROLE_KEY.
function supabaseCfg() {
  return {
    url: (process.env.TKK_SUPABASE_URL || PUBLIC_URL).replace(/\/$/, ''),
    serviceKey: (process.env.TKK_SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
    anonKey: process.env.TKK_SUPABASE_ANON_KEY || PUBLIC_KEY
  };
}

async function serviceFetch(path, method, body, prefer) {
  const { url, serviceKey } = supabaseCfg();
  if (!url || !serviceKey) return null;
  const headers = { 'apikey': serviceKey, 'Authorization': 'Bearer ' + serviceKey, 'Content-Type': 'application/json' };
  if (prefer) headers['Prefer'] = prefer;
  const r = await fetch(url + '/rest/v1/' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  try { return { ok: r.ok, status: r.status, body: text ? JSON.parse(text) : null }; }
  catch { return { ok: r.ok, status: r.status, body: text }; }
}

async function verifyUser(req) {
  const { url, anonKey, serviceKey } = supabaseCfg();
  const auth = String(req.headers['authorization'] || '');
  if (!url || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7);
  const r = await fetch(url + '/auth/v1/user', {
    headers: { 'apikey': anonKey || serviceKey, 'Authorization': 'Bearer ' + token }
  });
  if (!r.ok) return null;
  const user = await r.json().catch(() => null);
  return user && user.id ? user : null;
}

function timingSafeEq(a, b) {
  try { return crypto.timingSafeEqual(Buffer.from(String(a)), Buffer.from(String(b))); }
  catch { return false; }
}

// Clés GeniusPay : les deux noms de variables utilisés dans la documentation du projet sont acceptés.
function geniuspayCfg() {
  const publicKey = (process.env.GENIUSPAY_API_KEY || process.env.GENIUSPAY_PUBLIC_KEY || '').trim();
  const secretKey = (process.env.GENIUSPAY_API_SECRET || process.env.GENIUSPAY_SECRET_KEY || '').trim();
  return { base: 'https://geniuspay.ci/api/v1/merchant', publicKey, secretKey, live: publicKey.startsWith('pk_live_') };
}

// Signature : HMAC-SHA256(horodatage + "." + corps brut, secret), tolérance 5 minutes.
// Sans secret, sans signature ou sans horodatage, la requête est refusée.
function verifySignature(req, rawBody, secret) {
  if (!secret) return false;
  const sig = String(req.headers['x-webhook-signature'] || '').replace(/^sha256=/, '');
  const ts = String(req.headers['x-webhook-timestamp'] || '');
  if (!sig || !/^\d+$/.test(ts)) return false;
  const sec = Number(ts) > 1e12 ? Number(ts) / 1000 : Number(ts);
  if (Math.abs(Date.now() / 1000 - sec) > 300) return false;
  return timingSafeEq(crypto.createHmac('sha256', secret).update(ts + '.' + rawBody).digest('hex'), sig);
}

// Corps brut lu avant tout accès à req.body : le re-sérialiser changerait les octets signés.
async function readRawBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(typeof c === 'string' ? Buffer.from(c) : c);
  return Buffer.concat(chunks).toString('utf8');
}

// L'événement décide ; le statut de la transaction ne sert que si l'événement est absent.
function outcomeOf(event, status) {
  const e = String(event || '').toLowerCase(), st = String(status || '').toLowerCase();
  if (e) {
    if (e === 'payment.success' || e === 'payment.completed') return 'payé';
    if (/^payment\.(failed|cancelled|canceled|expired)$/.test(e)) return 'échoué';
    return null;
  }
  if (['completed', 'success', 'paid'].includes(st)) return 'payé';
  if (['failed', 'cancelled', 'canceled', 'expired'].includes(st)) return 'échoué';
  return null;
}

async function handleWebhook(req, res, rail, secretEnv) {
  const secret = (process.env[secretEnv] || '').trim();
  const { url, serviceKey } = supabaseCfg();
  if (req.method === 'GET') {
    // Contrôle réel : la clé doit ouvrir la base utilisée par le site, pas un autre projet Supabase.
    const sameProject = url === PUBLIC_URL;
    let access = false;
    if (sameProject && serviceKey) {
      try { const t = await serviceFetch('tkk2027_payments?select=id&limit=1', 'GET'); access = !!(t && t.ok); } catch (e) { access = false; }
    }
    return res.status(200).json({
      ok: !!secret && access, rail,
      supabase_configured: !!(url && serviceKey),
      supabase_same_project: sameProject,
      supabase_access: access,
      integration_same_project: !!process.env.SUPABASE_URL && process.env.SUPABASE_URL.replace(/\/$/, '') === PUBLIC_URL,
      signature_configured: !!secret
    });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'méthode non autorisée' });
  if (!secret) {
    console.error('Webhook ' + rail + ' refusé : ' + secretEnv + ' manquant');
    return res.status(503).json({ ok: false, error: 'webhook non configuré' });
  }
  const raw = await readRawBody(req);
  if (!verifySignature(req, raw, secret)) return res.status(401).json({ ok: false, error: 'signature invalide' });
  let body;
  try { body = JSON.parse(raw); } catch { return res.status(400).json({ ok: false, error: 'JSON invalide' }); }
  const tx = (body && body.data) || {};
  const meta = tx.metadata || {};
  const reference = String(meta.order_id || meta.reference || '');
  const outcome = outcomeOf(body && body.event, tx.status);
  // Le compte marchand peut servir à d'autres sites : seules nos commandes sont traitées.
  if (!outcome || !/^TKK-2027-[A-Z]+-[0-9A-F]+$/.test(reference)) return res.status(200).json({ ok: true, ignored: true });
  if (!url || !serviceKey) return res.status(500).json({ ok: false, error: 'Supabase non configuré côté serveur' });

  const byRef = 'tkk2027_orders?reference=eq.' + encodeURIComponent(reference);
  const found = await serviceFetch(byRef, 'GET');
  // Erreur 500 : le prestataire peut renvoyer la notification plus tard.
  if (!found || !found.ok || !Array.isArray(found.body)) return res.status(500).json({ ok: false, error: 'lecture impossible' });
  const order = found.body[0];
  const amount = Number(tx.amount);
  const flag = (why) => {
    console.error('Paiement non conforme', rail, reference, why);
    return res.status(200).json({ ok: true, flagged: why });
  };
  if (!order) return flag('commande introuvable');
  if (order.rail !== rail) return flag('prestataire différent');
  if (outcome === 'payé') {
    if (!(amount >= order.amount_xof)) return flag('montant insuffisant');
    if (String(tx.currency || 'XOF').toUpperCase() !== 'XOF') return flag('devise différente');
    if (rail === 'geniuspay' && geniuspayCfg().live && body.environment === 'sandbox') return flag('paiement de test');
  }

  // Seule une commande non payée change d'état : un envoi en double, ou un échec reçu
  // après coup, ne peut pas ramener en arrière un dossier déjà en cours.
  const from = outcome === 'payé' ? ['en_attente', 'échoué', 'abandonné'] : ['en_attente'];
  const now = new Date().toISOString();
  const providerId = tx.reference || tx.id || null;
  const patch = { status: outcome, raw_webhook: body, updated_at: now };
  if (outcome === 'payé') patch.paid_at = now;
  if (providerId) patch.payment_id = String(providerId);
  const updated = await serviceFetch(byRef + '&status=in.(' + from.map(encodeURIComponent).join(',') + ')', 'PATCH', patch, 'return=representation');
  if (!updated || !updated.ok) return res.status(500).json({ ok: false, error: 'enregistrement impossible' });
  const changed = Array.isArray(updated.body) && updated.body.length > 0;
  if (changed) {
    const log = await serviceFetch('tkk2027_payments', 'POST', {
      order_reference: reference, rail, provider_payment_id: providerId ? String(providerId) : null,
      status: outcome, amount_xof: Number.isFinite(amount) ? Math.round(amount) : null, raw_webhook: body
    }, 'return=minimal');
    if (!log || !log.ok) console.error('Journal de paiement non écrit', reference);
    // Chargé ici : _emails.js utilise aussi ce fichier. Un e-mail en échec ne change rien au paiement.
    if (outcome === 'payé') {
      const { TEMPLATES, sendOnce } = require('./_emails');
      await sendOnce('paiement_recu', reference, order.email, TEMPLATES.paiement_recu(order));
    }
  }
  return res.status(200).json({ ok: true, updated: changed });
}

module.exports = { handleWebhook, supabaseCfg, geniuspayCfg, serviceFetch, verifyUser };
