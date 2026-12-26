// Une fois par jour (vercel.json, « crons ») : un seul rappel pour une commande restée sans paiement.
// Vercel joint « Authorization: Bearer CRON_SECRET » ; sans ce secret, la route est fermée.
const crypto = require('crypto');
const { serviceFetch } = require('./_shared');
const { TEMPLATES, sendOnce, emailCfg } = require('./_emails');

const HOUR = 3600e3;
module.exports = async (req, res) => {
  const secret = (process.env.CRON_SECRET || '').trim();
  const hash = (v) => crypto.createHash('sha256').update(v).digest();
  if (!secret || !crypto.timingSafeEqual(hash(String(req.headers['authorization'] || '')), hash('Bearer ' + secret))) return res.status(401).json({ ok: false });
  if (!emailCfg().ready) return res.status(200).json({ ok: true, sent: 0, configured: false });
  const since = new Date(Date.now() - 50 * HOUR).toISOString();
  const recent = await serviceFetch('tkk2027_orders?created_at=gte.' + encodeURIComponent(since) + '&order=created_at.desc&limit=200', 'GET');
  if (!recent || !recent.ok || !Array.isArray(recent.body)) return res.status(500).json({ ok: false, error: 'lecture impossible' });
  // Seule la dernière commande de chaque client compte : s'il a payé depuis, ou s'il a recommencé
  // il y a moins de deux heures, il ne reçoit rien.
  const seen = new Set();
  let sent = 0;
  for (const o of recent.body) {
    const who = String(o.email || '').toLowerCase();
    if (!who || seen.has(who)) continue;
    seen.add(who);
    if (!['en_attente', 'échoué'].includes(o.status) || o.pack === 'beta' || Date.now() - Date.parse(o.created_at) < 2 * HOUR) continue;
    const paid = await serviceFetch('tkk2027_orders?select=id&email=eq.' + encodeURIComponent(o.email) + '&status=in.(' + ['payé', 'intake_reçu', 'en_cours', 'livré'].map(encodeURIComponent).join(',') + ')&limit=1', 'GET');
    if (!paid || !paid.ok || paid.body.length) continue;
    if (await sendOnce('commande_en_attente', o.reference, o.email, TEMPLATES.commande_en_attente(o))) sent++;
  }
  return res.status(200).json({ ok: true, sent });
};
