// Checkout TikTok Kit 2027 — paiement via API GeniusPay / SasPay (aucun lien statique).
// POST : crée la commande (prix fixés côté serveur) puis initie le paiement chez le rail choisi.
// GET ?reference=... : revérifie le statut auprès du rail (retour de paiement / bouton "J'ai payé").
const crypto = require('crypto');
const { supabaseCfg, serviceFetch, verifyUser } = require('./_shared');

const PRICES = { essentiel: 25000, lancement: 49000, accompagnement: 99000, beta: 34300 };
const LABELS = {
  essentiel: 'Pack Essentiel — création de compte',
  lancement: 'Pack Lancement — création + accompagnement niche',
  accompagnement: 'Pack Accompagnement complet',
  beta: 'Pack Lancement — offre bêta BETA30'
};

function makeRef(pack) {
  const rnd = crypto.randomBytes(4).toString('hex').toUpperCase();
  return 'TKK-2027-' + pack.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) + '-' + rnd;
}
function originOf(req) {
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return proto + '://' + (req.headers['x-forwarded-host'] || req.headers['host'] || '');
}
async function fetchJson(url, options) {
  const r = await fetch(url, options);
  const text = await r.text();
  try { return { ok: r.ok, status: r.status, body: text ? JSON.parse(text) : null }; }
  catch { return { ok: r.ok, status: r.status, body: text }; }
}
async function getOrderByReference(reference) {
  const res = await serviceFetch('tkk2027_orders?reference=eq.' + encodeURIComponent(reference), 'GET');
  if (!res || !res.ok || !Array.isArray(res.body) || !res.body.length) return null;
  return res.body[0];
}
async function markPaid(order, providerStatus, raw) {
  await serviceFetch('tkk2027_orders?reference=eq.' + encodeURIComponent(order.reference), 'PATCH', {
    status: 'payé', paid_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    raw_webhook: raw || { verify: providerStatus }
  }, 'return=minimal');
  await serviceFetch('tkk2027_payments', 'POST', {
    order_reference: order.reference, rail: order.rail,
    provider_payment_id: order.payment_id, status: 'payé',
    amount_xof: order.amount_xof, raw_webhook: raw || { verify: providerStatus }
  }, 'return=minimal');
}

async function handleGet(req, res) {
  const user = await verifyUser(req);
  if (!user) return res.status(401).json({ ok: false, error: 'connexion requise' });
  const url = new URL(req.url, 'http://localhost');
  const reference = url.searchParams.get('reference');
  if (!reference) return res.status(400).json({ ok: false, error: 'reference manquante' });
  let order = await getOrderByReference(reference);
  if (!order) return res.status(404).json({ ok: false, error: 'commande introuvable' });
  if (order.user_id !== user.id) {
    const prof = await serviceFetch('profiles?id=eq.' + encodeURIComponent(user.id), 'GET');
    const isAdmin = prof && prof.ok && Array.isArray(prof.body) && prof.body[0] && prof.body[0].is_admin;
    if (!isAdmin) return res.status(403).json({ ok: false, error: 'accès refusé' });
  }
  if (order.status === 'en_attente' || order.status === 'échoué') {
    try {
      if (order.rail === 'geniuspay' && process.env.GENIUSPAY_API_KEY && process.env.GENIUSPAY_API_SECRET) {
        const lookup = order.payment_id || order.reference;
        const v = await fetchJson('https://pay.genius.ci/api/v1/merchant/payments/' + encodeURIComponent(lookup), {
          headers: { 'X-API-Key': process.env.GENIUSPAY_API_KEY, 'X-API-Secret': process.env.GENIUSPAY_API_SECRET }
        });
        const st = String((((v.body || {}).data || {}).status) || ((v.body || {}).status) || '').toLowerCase();
        if (/complet|success|paid|payé/.test(st)) {
          await markPaid(order, st, v.body);
          order = await getOrderByReference(reference);
        }
      } else if (order.rail === 'saspay' && (process.env.SASPAY_SECRET_KEY || process.env.SASPAY_API_KEY) && order.payment_id) {
        const key = process.env.SASPAY_SECRET_KEY || process.env.SASPAY_API_KEY;
        const v = await fetchJson('https://api.saspay.me/api/v1/payments/' + encodeURIComponent(order.payment_id) + '/verify/', {
          headers: { 'Authorization': 'Bearer ' + key }
        });
        const st = String((((v.body || {}).data || {}).status) || ((v.body || {}).status) || '').toUpperCase();
        if (st === 'SUCCESS') {
          await markPaid(order, st, v.body);
          order = await getOrderByReference(reference);
        }
      }
    } catch (e) { /* la re-vérification est un filet : le webhook reste la source principale */ }
  }
  return res.status(200).json({ ok: true, order });
}

async function handlePost(req, res) {
  const user = await verifyUser(req);
  if (!user) return res.status(401).json({ ok: false, error: 'connexion requise' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  body = body || {};
  const pack = String(body.pack || '');
  const rail = String(body.rail || 'geniuspay');
  if (!PRICES[pack]) return res.status(400).json({ ok: false, error: 'pack inconnu' });
  if (!['geniuspay', 'saspay'].includes(rail)) return res.status(400).json({ ok: false, error: 'rail inconnu' });
  const amount = PRICES[pack];
  const { serviceKey } = supabaseCfg();
  const reference = makeRef(pack);
  const profileRes = serviceKey
    ? await serviceFetch('profiles?id=eq.' + encodeURIComponent(user.id), 'GET') : null;
  const profile = profileRes && profileRes.ok && Array.isArray(profileRes.body) ? profileRes.body[0] : null;
  const utm = body.utm || {};
  const orderRow = {
    reference, pack, amount_xof: amount, rail, status: 'en_attente',
    user_id: user.id,
    customer_name: (profile && profile.full_name) || body.customer_name || '',
    whatsapp: (profile && profile.whatsapp) || body.whatsapp || '',
    email: user.email,
    utm_source: utm.source || utm.utm_source || null,
    utm_medium: utm.medium || utm.utm_medium || null,
    utm_campaign: utm.campaign || utm.utm_campaign || null,
    utm_content: utm.content || utm.utm_content || null
  };
  const inserted = serviceKey
    ? await serviceFetch('tkk2027_orders', 'POST', orderRow, 'return=representation') : null;
  if (!serviceKey || !inserted || !inserted.ok) {
    return res.status(503).json({
      ok: false, fallback: 'whatsapp', reference,
      error: 'Commande créée côté client mais base serveur non configurée : finalise sur WhatsApp avec ta référence.'
    });
  }
  const successUrl = originOf(req) + '/compte.html?paiement=retour&ref=' + encodeURIComponent(reference);
  const description = 'TikTok Kit 2027 — ' + (LABELS[pack] || pack);
  try {
    if (rail === 'geniuspay') {
      const pk = process.env.GENIUSPAY_API_KEY, sk = process.env.GENIUSPAY_API_SECRET;
      if (!pk || !sk) {
        return res.status(409).json({
          ok: false, fallback: 'whatsapp', reference,
          error: 'Paiement GeniusPay pas encore branché côté serveur (clés API manquantes dans Vercel). Finalise sur WhatsApp avec ta référence, ou ajoute GENIUSPAY_API_KEY / GENIUSPAY_API_SECRET.'
        });
      }
      const created = await fetchJson('https://pay.genius.ci/api/v1/merchant/payments', {
        method: 'POST',
        headers: { 'X-API-Key': pk, 'X-API-Secret': sk, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount, currency: 'XOF', description,
          customer: { name: orderRow.customer_name || undefined, email: user.email, phone: orderRow.whatsapp || undefined },
          success_url: successUrl,
          metadata: { order_id: reference, reference, pack, user_id: user.id }
        })
      });
      const data = (created.body && created.body.data) || {};
      const checkoutUrl = data.checkout_url || data.payment_url || (created.body && created.body.checkout_url);
      const providerRef = data.reference || data.id || null;
      if (!checkoutUrl) throw new Error('GeniusPay n\'a pas renvoyé d\'URL de paiement');
      if (providerRef) {
        await serviceFetch('tkk2027_orders?reference=eq.' + encodeURIComponent(reference), 'PATCH',
          { payment_id: String(providerRef) }, 'return=minimal');
      }
      await serviceFetch('tkk2027_payments', 'POST', {
        order_reference: reference, rail, provider_payment_id: providerRef ? String(providerRef) : null,
        status: 'en_attente', amount_xof: amount, raw_webhook: created.body
      }, 'return=minimal');
      return res.status(200).json({ ok: true, reference, checkout_url: checkoutUrl, rail });
    }
    // SasPay — checkout hébergé
    const skey = process.env.SASPAY_SECRET_KEY || process.env.SASPAY_API_KEY;
    if (!skey) {
      return res.status(409).json({
        ok: false, fallback: 'whatsapp', reference,
        error: 'Paiement SasPay pas encore branché côté serveur (clé API manquante dans Vercel). Finalise sur WhatsApp avec ta référence, ou ajoute SASPAY_SECRET_KEY.'
      });
    }
    const created = await fetchJson('https://api.saspay.me/api/v1/checkout-sessions/', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + skey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: amount.toFixed(2), currency: 'XOF', description,
        customer_email: user.email,
        customer_name: orderRow.customer_name || undefined,
        return_url: successUrl,
        metadata: { order_id: reference, reference, pack, user_id: user.id }
      })
    });
    const data = (created.body && created.body.data) || {};
    if (!data.checkout_url) throw new Error('SasPay n\'a pas renvoyé d\'URL de checkout');
    if (data.id) {
      await serviceFetch('tkk2027_orders?reference=eq.' + encodeURIComponent(reference), 'PATCH',
        { payment_id: String(data.id) }, 'return=minimal');
    }
    await serviceFetch('tkk2027_payments', 'POST', {
      order_reference: reference, rail, provider_payment_id: data.id ? String(data.id) : null,
      status: 'en_attente', amount_xof: amount, raw_webhook: created.body
    }, 'return=minimal');
    return res.status(200).json({ ok: true, reference, checkout_url: data.checkout_url, rail });
  } catch (e) {
    return res.status(502).json({
      ok: false, fallback: 'whatsapp', reference,
      error: 'Le paiement n\'a pas pu être initié chez ' + rail + ' : ' + (e.message || e) + ' — finalise sur WhatsApp avec ta référence.'
    });
  }
}

module.exports = async (req, res) => {
  if (req.method === 'GET') return handleGet(req, res);
  if (req.method === 'POST') return handlePost(req, res);
  return res.status(405).json({ ok: false, error: 'méthode non autorisée' });
};
