// Logique commune serveur — TikTok Kit 2027 (webhooks + checkout).
// Clés secrètes uniquement côté serveur (variables d'environnement Vercel).
const crypto = require('crypto');

function supabaseCfg() {
  return {
    url: (process.env.SUPABASE_URL || '').replace(/\/$/, ''),
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '',
    anonKey: process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || ''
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

// Signature GeniusPay/SasPay : HMAC-SHA256(timestamp + "." + corps_brut, secret), tolérance 5 min.
// Repli accepté sur HMAC du corps seul (anciens envois / sandbox).
function verifySignature(req, rawBody, secret) {
  if (!secret) return true;
  const sig = req.headers['x-webhook-signature'] || req.headers['x-signature']
    || req.headers['x-geniuspay-signature'] || req.headers['saspay-signature'] || '';
  if (!sig) return false;
  const tsHeader = String(req.headers['x-webhook-timestamp'] || '');
  if (tsHeader) {
    const tsNum = Number(tsHeader);
    if (!Number.isNaN(tsNum)) {
      const tsSec = tsNum > 1e12 ? Math.floor(tsNum / 1000) : tsNum;
      if (Math.abs(Math.floor(Date.now() / 1000) - tsSec) > 300) return false;
    }
  }
  const expectedList = [];
  if (tsHeader) expectedList.push(crypto.createHmac('sha256', secret).update(tsHeader + '.' + rawBody).digest('hex'));
  expectedList.push(crypto.createHmac('sha256', secret).update(rawBody).digest('hex'));
  return expectedList.some(expected => timingSafeEq(expected, sig));
}

function pick(obj, keys) {
  for (const k of keys) { if (obj && obj[k] !== undefined && obj[k] !== '') return obj[k]; }
  return null;
}

function extract(body) {
  const b = (body && body.data) ? body.data : body || {};
  const meta = b.metadata || body.metadata || {};
  const reference = pick(meta, ['order_id', 'reference', 'ref'])
    || pick(b, ['reference', 'ref', 'order_reference', 'transaction_reference'])
    || pick(body, ['reference', 'ref', 'order_reference']);
  const providerId = pick(b, ['transaction_id', 'payment_id', 'id', 'provider_payment_id', 'reference'])
    || pick(body, ['transaction_id', 'payment_id', 'id']);
  const statusRaw = String(
    pick(b, ['status', 'event', 'state', 'payment_status', 'type'])
    || pick(body, ['status', 'event', 'state', 'type']) || ''
  ).toLowerCase();
  const amount = pick(b, ['amount', 'amount_xof', 'total', 'requested_amount']) || pick(body, ['amount', 'amount_xof']);
  let status = 'en_attente';
  if (/pay|success|complete|valid|confirm/.test(statusRaw)) status = 'payé';
  else if (/fail|error|reject|cancel|expire/.test(statusRaw)) status = 'échoué';
  return { reference: reference ? String(reference) : null, providerId: providerId ? String(providerId) : null, status, amount: amount ? Number(amount) : null };
}

async function readRawBody(req) {
  if (typeof req.body === 'string') return req.body;
  if (req.body && typeof req.body === 'object') return JSON.stringify(req.body);
  return await new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => { data += chunk; });
    req.on('end', () => resolve(data));
    req.on('error', () => resolve(data));
  });
}

async function handleWebhook(req, res, rail, secretEnv) {
  const { url, serviceKey } = supabaseCfg();
  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true, rail, health: 'webhook prêt',
      supabase_configured: !!(url && serviceKey),
      signature_configured: !!process.env[secretEnv]
    });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'méthode non autorisée' });
  const raw = await readRawBody(req);
  if (!verifySignature(req, raw, process.env[secretEnv])) {
    return res.status(401).json({ ok: false, error: 'signature invalide' });
  }
  let body = req.body;
  if (typeof body === 'string' || !body) { try { body = JSON.parse(raw || '{}'); } catch { body = {}; } }
  const ev = extract(body || {});
  if (!url || !serviceKey) return res.status(500).json({ ok: false, error: 'Supabase non configuré côté serveur' });
  if (ev.reference || ev.providerId) {
    const patch = { status: ev.status, raw_webhook: body, updated_at: new Date().toISOString() };
    if (ev.status === 'payé') patch.paid_at = new Date().toISOString();
    if (ev.providerId) patch.payment_id = ev.providerId;
    const filter = ev.reference
      ? 'reference=eq.' + encodeURIComponent(ev.reference)
      : 'payment_id=eq.' + encodeURIComponent(ev.providerId);
    await serviceFetch('tkk2027_orders?' + filter, 'PATCH', patch, 'return=minimal');
  }
  await serviceFetch('tkk2027_payments', 'POST', {
    order_reference: ev.reference, rail, provider_payment_id: ev.providerId,
    status: ev.status, amount_xof: ev.amount, raw_webhook: body
  }, 'return=minimal');
  return res.status(200).json({ ok: true, rail, parsed: ev });
}

module.exports = { handleWebhook, supabaseCfg, serviceFetch, verifyUser };
