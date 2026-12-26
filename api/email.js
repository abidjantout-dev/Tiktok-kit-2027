// POST { type: 'compte_cree' } : le client qui vient de s'inscrire.
// POST { type: 'dossier_avance', order_id, changed: ['status','progress_stage'] } : admin seulement.
// Le destinataire et le contenu viennent toujours de la base, jamais du navigateur.
const { serviceFetch, verifyUser } = require('./_shared');
const { TEMPLATES, STEPS, sendOnce } = require('./_emails');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'méthode non autorisée' });
  const user = await verifyUser(req);
  if (!user) return res.status(401).json({ ok: false, error: 'connexion requise' });
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  body = body || {};
  const prof = await serviceFetch('profiles?select=full_name,is_admin&id=eq.' + encodeURIComponent(user.id), 'GET');
  const profile = (prof && prof.ok && Array.isArray(prof.body) && prof.body[0]) || {};

  if (body.type === 'compte_cree') {
    // Seulement juste après l'inscription : les anciens clients ne reçoivent pas de message de bienvenue.
    if (!(Date.now() - Date.parse(user.created_at) < 3600e3)) return res.status(200).json({ ok: true, sent: false });
    return res.status(200).json({ ok: true, sent: await sendOnce('compte_cree', user.id, user.email, TEMPLATES.compte_cree({ name: profile.full_name })) });
  }
  if (body.type === 'dossier_avance') {
    if (!profile.is_admin) return res.status(403).json({ ok: false, error: 'accès refusé' });
    if (!/^[0-9a-f-]{36}$/i.test(String(body.order_id || ''))) return res.status(400).json({ ok: false, error: 'commande manquante' });
    const found = await serviceFetch('tkk2027_orders?id=eq.' + body.order_id, 'GET');
    const order = found && found.ok && Array.isArray(found.body) && found.body[0];
    if (!order) return res.status(404).json({ ok: false, error: 'commande introuvable' });
    // Un seul e-mail par enregistrement : la livraison d'abord, puis l'étape, puis le statut.
    const changed = Array.isArray(body.changed) ? body.changed : [];
    const status = changed.includes('status') ? order.status : '', stage = changed.includes('progress_stage') ? order.progress_stage : '';
    const step = [status === 'livré' ? status : '', stage, status].find((s) => s && Object.hasOwn(STEPS, s));
    if (!step || !['payé', 'intake_reçu', 'en_cours', 'livré'].includes(order.status)) return res.status(200).json({ ok: true, sent: false });
    return res.status(200).json({ ok: true, sent: await sendOnce('dossier_avance', order.reference + ':' + step, order.email, TEMPLATES.dossier_avance(order, step)) });
  }
  return res.status(400).json({ ok: false, error: 'type inconnu' });
};
