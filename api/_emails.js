// E-mails aux clients — TikTok Kit 2027 : modèles aux couleurs de la marque, et envoi.
// Envoi par Gmail : GMAIL_USER et GMAIL_APP_PASSWORD dans Vercel. Avec un domaine validé, plus tard :
// EMAIL_FROM et RESEND_API_KEY (ou BREVO_API_KEY). Sans ces variables, rien ne part.
const crypto = require('crypto');
const tls = require('tls');
const { serviceFetch } = require('./_shared');

const SITE = (process.env.SITE_URL || 'https://tiktokit2027.vercel.app').replace(/\/$/, '');
const WHATSAPP = '2250170670704';
const PACKS = { essentiel: 'Essentiel', lancement: 'Lancement', accompagnement: 'Accompagnement complet', beta: 'Lancement, offre bêta' };

const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+$)/g, '\u00a0') + '\u00a0FCFA';
// Le prénom vient d'un formulaire public : lettres seulement, pour qu'aucun lien ni message ne passe par là.
function firstName(full) {
  const word = String(full || '').trim().split(/\s+/)[0] || '';
  return /^[\p{L}\p{M}'’-]{2,20}$/u.test(word) ? word : '';
}
const hello = (full) => { const p = firstName(full); return p ? 'Bonjour ' + p + ',' : 'Bonjour,'; };
const wa = (text) => 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(text);

// m : { subject, preheader, title, hello, paragraphs[], rows[[libellé, valeur]], button{label,url}, after[], help }
function render(m) {
  const font = "font-family:Arial,Helvetica,sans-serif;";
  const p = (t) => `<p style="margin:0 0 16px;${font}font-size:16px;line-height:25px;color:#334155;">${esc(t)}</p>`;
  const rows = (m.rows || []).map(([k, v], i) => {
    const line = i ? 'border-top:1px solid #e2e8f0;' : '';
    return `<tr><td style="${line}padding:12px 16px;${font}font-size:14px;line-height:20px;color:#64748b;">${esc(k)}</td><td align="right" style="${line}padding:12px 16px;${font}font-size:14px;line-height:20px;font-weight:bold;color:#0f172a;">${esc(v)}</td></tr>`;
  }).join('');
  // L'adresse de Supabase ({{ .ConfirmationURL }}) doit rester telle quelle.
  const url = m.button && (m.button.url.startsWith('{{') ? m.button.url : esc(m.button.url));
  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(m.subject)}</title>
<style>@media (max-width:620px){.wrap{padding:0!important}.pad{padding:28px 20px!important}.btn a{display:block!important}.btn{width:100%!important}}</style>
</head>
<body style="margin:0;padding:0;background:#eef1f6;">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${esc(m.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef1f6;"><tr><td align="center" class="wrap" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;">
<tr><td class="pad" bgcolor="#0f172a" style="background:#0f172a;padding:28px 40px;"><a href="${esc(SITE)}" style="text-decoration:none;"><img src="${esc(SITE)}/img/email/logo.png" width="220" alt="TikTok Kit 2027" style="display:block;width:220px;max-width:100%;height:auto;border:0;${font}font-size:20px;font-weight:bold;color:#ffffff;"></a></td></tr>
<tr><td style="padding:0;font-size:0;line-height:0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="50%" height="4" bgcolor="#25f4ee" style="background:#25f4ee;height:4px;font-size:0;line-height:4px;">&nbsp;</td><td width="50%" height="4" bgcolor="#fe2c55" style="background:#fe2c55;height:4px;font-size:0;line-height:4px;">&nbsp;</td></tr></table></td></tr>
<tr><td class="pad" style="padding:40px;">
<h1 style="margin:0 0 20px;${font}font-size:26px;line-height:32px;font-weight:bold;color:#0f172a;">${esc(m.title)}</h1>
${p(m.hello || 'Bonjour,')}
${(m.paragraphs || []).map(p).join('\n')}
${rows ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;background:#f8fafc;border:1px solid #e2e8f0;">${rows}</table>` : ''}
${m.button ? `<table role="presentation" class="btn" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 28px;"><tr><td align="center" bgcolor="#df1842" style="background:#df1842;border-radius:8px;"><a href="${url}" style="display:inline-block;padding:15px 28px;${font}font-size:16px;line-height:20px;font-weight:bold;color:#ffffff;text-decoration:none;">${esc(m.button.label)}</a></td></tr></table>` : ''}
${(m.after || []).map(p).join('\n')}
<p style="margin:8px 0 0;padding-top:20px;border-top:1px solid #e2e8f0;${font}font-size:14px;line-height:22px;color:#64748b;">Une question ? <a href="${esc(wa(m.help || 'Bonjour, j\'ai une question sur TikTok Kit 2027.'))}" style="color:#df1842;font-weight:bold;">Écris-nous sur WhatsApp</a>.</p>
</td></tr>
<tr><td class="pad" bgcolor="#0f172a" style="background:#0f172a;padding:24px 40px;${font}font-size:12px;line-height:19px;color:#cbd5e1;">TikTok Kit 2027, service indépendant de création et d'accompagnement. Non affilié à TikTok.<br>${esc(m.why)}</td></tr>
</table>
</td></tr></table>
</body>
</html>
`;
  const text = [
    m.title, '', m.hello || 'Bonjour,', '',
    ...(m.paragraphs || []).flatMap((t) => [t, '']),
    ...(m.rows || []).map(([k, v]) => k + ' : ' + v), ...(m.rows ? [''] : []),
    ...(m.button ? [m.button.label + ' :', m.button.url, ''] : []),
    ...(m.after || []).flatMap((t) => [t, '']),
    'Une question ? WhatsApp : https://wa.me/' + WHATSAPP, '',
    '--', "TikTok Kit 2027, service indépendant de création et d'accompagnement. Non affilié à TikTok.", m.why, ''
  ].join('\n').replace(/\u00a0/g, ' ');
  return { subject: m.subject, html, text };
}

const orderRows = (o) => [['Formule', PACKS[o.pack] || o.pack], ['Montant', money(o.amount_xof)], ['Référence', o.reference]];
const SPACE = SITE + '/compte.html';

// Avancement du dossier : une entrée par statut ou étape que l'admin peut choisir.
const STEPS = {
  'intake_reçu': ['Tes informations sont bien arrivées', "Nous avons reçu les informations de ton nouveau compte. La création commence.", "Tu n'as rien à faire pour le moment."],
  en_cours: ['Ton compte est en cours de création', 'Nous travaillons sur ton nouveau compte TikTok.', "Tu n'as rien à faire pour le moment."],
  'compte_créé': ['Ton compte TikTok est créé', 'Ton nouveau compte est créé et configuré.', "Ouvre ton espace pour voir la suite. Nous ne t'envoyons jamais de mot de passe par e-mail."],
  'niche_validée': ['Ta niche est validée', 'Le thème de ton compte est choisi. Nous passons à ton plan de vidéos.', 'La suite apparaît dans ton espace.'],
  'plan_envoyé': ['Ton plan de vidéos est prêt', 'Ton plan sur 30 jours est terminé.', "Regarde les prochaines étapes dans ton espace, et écris-nous si tu ne l'as pas reçu."],
  suivi: ['Ton suivi commence', 'Nous faisons maintenant un point régulier avec toi sur tes statistiques.', 'Publie à ton rythme et garde le contact sur WhatsApp.'],
  'seuils_atteints': ["Tu as atteint les seuils demandés", 'Ton compte a atteint les seuils demandés pour déposer une candidature à Creator Rewards.', 'La décision finale appartient à TikTok.'],
  candidature: ['Ta candidature est déposée', 'Ton dossier Creator Rewards est transmis à TikTok.', "La réponse et le délai dépendent de TikTok. Nous te prévenons dès qu'il y a du nouveau."],
  'livré': ['Ta commande est livrée', 'Toutes les étapes prévues dans ta formule sont livrées.', 'Tes informations restent disponibles dans ton espace.'],
  'terminé': ['Ton dossier est terminé', 'Toutes les étapes de ton dossier sont validées.', 'Tes informations restent disponibles dans ton espace.']
};

const TEMPLATES = {
  compte_cree: (d) => render({
    subject: 'Ton espace TikTok Kit 2027 est ouvert',
    preheader: 'Choisis ta formule et suis ton dossier au même endroit.',
    title: 'Ton espace client est ouvert', hello: hello(d.name),
    paragraphs: ['Ton compte est actif. Tu peux te connecter dès maintenant avec ton e-mail et ton mot de passe.',
      'Dans ton espace, tu choisis ta formule, tu paies par Mobile Money ou carte bancaire, puis tu suis chaque étape de la création de ton compte TikTok.'],
    button: { label: 'Ouvrir mon espace', url: SPACE },
    why: "Tu reçois cet e-mail parce qu'un compte a été créé avec cette adresse. Si ce n'est pas toi, écris-nous sur WhatsApp."
  }),
  paiement_recu: (o) => render({
    subject: 'Paiement reçu, commande ' + o.reference,
    preheader: 'Il te reste une étape : nous donner les informations de ton nouveau compte.',
    title: 'Ton paiement est bien reçu', hello: hello(o.customer_name),
    paragraphs: ['Merci. Ta commande est confirmée.'], rows: orderRows(o),
    button: { label: 'Créer mon nouveau compte', url: SPACE + '#creation' },
    after: ['Prochaine étape : donne-nous le pays, la niche et le nom que tu veux pour ton nouveau compte. La création se fait sous 48 h après réception de ces informations.'],
    help: "Bonjour, j'ai une question sur ma commande " + o.reference + '.',
    why: 'Tu reçois cet e-mail parce que tu as payé une commande sur TikTok Kit 2027. Garde-le : il contient ta référence.'
  }),
  commande_en_attente: (o) => render({
    subject: "Ta commande n'est pas encore payée",
    preheader: 'Elle est enregistrée. Tu peux la payer depuis ton espace.',
    title: "Ta commande t'attend", hello: hello(o.customer_name),
    paragraphs: ["Ta commande est enregistrée, mais nous n'avons pas reçu de paiement."], rows: orderRows(o),
    button: { label: 'Payer ma commande', url: SPACE },
    after: ["Tu as déjà payé ? Ne paie pas une deuxième fois. Ouvre ton espace et touche « J'ai déjà payé », ou écris-nous avec ta référence.",
      'Tu as changé d\'avis ? Tu n\'as rien à faire. Nous ne t\'enverrons pas d\'autre rappel pour cette commande.'],
    help: "Bonjour, j'ai une question sur le paiement de ma commande " + o.reference + '.',
    why: 'Tu reçois cet e-mail parce que tu as commencé une commande sur TikTok Kit 2027.'
  }),
  dossier_avance: (o, step) => {
    const [title, first, then] = STEPS[step];
    return render({
      subject: title, preheader: first, title, hello: hello(o.customer_name),
      paragraphs: [first, then, ...(o.admin_note ? ["Ton accompagnateur t'a aussi laissé un message dans ton espace."] : [])],
      rows: [['Formule', PACKS[o.pack] || o.pack], ['Référence', o.reference]],
      button: { label: 'Voir mon dossier', url: SPACE + '#dossier' },
      help: "Bonjour, j'ai une question sur mon dossier " + o.reference + '.',
      why: 'Tu reçois cet e-mail parce que ton dossier TikTok Kit 2027 a avancé.'
    });
  },
  // Envoyé par Supabase, pas par le site : son HTML est à coller dans Authentication > Emails > Reset password.
  mot_de_passe_oublie: () => render({
    subject: 'Choisis un nouveau mot de passe',
    preheader: 'Le lien est valable une heure et ne sert qu\'une fois.',
    title: 'Choisis un nouveau mot de passe',
    paragraphs: ['Tu as demandé à changer le mot de passe de ton espace TikTok Kit 2027.'],
    button: { label: 'Choisir mon mot de passe', url: '{{ .ConfirmationURL }}' },
    after: ["Ce lien est valable une heure et ne sert qu'une fois.", "Tu n'as rien demandé ? Ignore cet e-mail : ton mot de passe actuel ne change pas."],
    help: "Bonjour, je n'arrive pas à changer mon mot de passe.",
    why: "Tu reçois cet e-mail parce qu'un nouveau mot de passe a été demandé pour cette adresse."
  })
};

function emailCfg() {
  const from = (process.env.EMAIL_FROM || '').trim();
  const resend = (process.env.RESEND_API_KEY || '').trim(), brevo = (process.env.BREVO_API_KEY || '').trim();
  // Google affiche le mot de passe d'application en quatre groupes : les espaces ne comptent pas.
  const gmail = { user: (process.env.GMAIL_USER || '').trim(), pass: (process.env.GMAIL_APP_PASSWORD || '').replace(/\s/g, '') };
  const useGmail = /^[^\s@<>]+@[^\s@<>]+$/.test(gmail.user) && !!gmail.pass;
  return { from, resend, brevo, gmail: useGmail ? gmail : null, replyTo: (process.env.EMAIL_REPLY_TO || '').trim(), ready: useGmail || !!(from && (resend || brevo)) };
}

// Message complet (texte et HTML). Tout est en base64 : aucun saut de ligne ne peut ajouter d'en-tête.
function mime(from, to, mail) {
  const b64 = (v) => Buffer.from(v, 'utf8').toString('base64');
  const words = (v) => (Array.from(v).join('').match(/.{1,15}/gsu) || []).map((w) => '=?UTF-8?B?' + b64(w) + '?=').join('\r\n ');
  const part = (type, v) => ['Content-Type: ' + type + '; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(v).replace(/.{76}(?=.)/g, '$&\r\n')];
  const cut = 'tkk-' + crypto.randomBytes(12).toString('hex');
  return ['From: ' + words('TikTok Kit 2027') + ' <' + from + '>', 'To: <' + to + '>', 'Subject: ' + words(mail.subject),
    'Date: ' + new Date().toUTCString().replace('GMT', '+0000'), 'Message-ID: <' + crypto.randomUUID() + '@' + from.split('@')[1] + '>',
    'MIME-Version: 1.0', 'Content-Type: multipart/alternative; boundary="' + cut + '"', '',
    '--' + cut, ...part('text/plain', mail.text), '--' + cut, ...part('text/html', mail.html), '--' + cut + '--', ''].join('\r\n');
}

// Échange SMTP avec Gmail, connexion chiffrée dès le départ (port 465). Aucune dépendance à installer.
function sendGmail({ user, pass }, to, mail) {
  return new Promise((resolve, reject) => {
    const steps = [[220, 'EHLO tiktokit2027.vercel.app'], [250, 'AUTH PLAIN ' + Buffer.from('\0' + user + '\0' + pass).toString('base64')],
      [235, 'MAIL FROM:<' + user + '>'], [250, 'RCPT TO:<' + to + '>'], [250, 'DATA'], [354, mime(user, to, mail) + '.'], [250, 'QUIT']];
    const socket = tls.connect({ host: 'smtp.gmail.com', port: 465, servername: 'smtp.gmail.com' });
    let buffer = '', i = 0;
    const end = (error) => { clearTimeout(timer); socket.destroy(); if (error) reject(error); else resolve(); };
    const timer = setTimeout(() => end(new Error('Gmail ne répond pas')), 8000);
    socket.setEncoding('utf8');
    socket.on('error', end);
    socket.on('close', () => end(new Error('connexion fermée par Gmail')));
    socket.on('data', (chunk) => {
      buffer += chunk;
      // Une réponse finit par une ligne « 250 texte » ; « 250-texte » annonce une suite.
      const done = /^(\d{3})(?: [^\r\n]*)?\r\n$/m.exec(buffer);
      if (!done) return;
      buffer = '';
      if (Number(done[1]) !== steps[i][0]) return end(new Error('envoi refusé par Gmail (' + done[1] + ', étape ' + (i + 1) + ')'));
      socket.write(steps[i][1] + '\r\n');
      if (++i === steps.length) end();
    });
  });
}

async function deliver(to, mail) {
  const c = emailCfg();
  if (c.gmail) return sendGmail(c.gmail, to, mail);
  const parts = /^(.*)<([^>]+)>$/.exec(c.from);
  const sender = parts ? { name: parts[1].trim(), email: parts[2].trim() } : { name: 'TikTok Kit 2027', email: c.from };
  const [url, headers, body] = c.resend
    ? ['https://api.resend.com/emails', { Authorization: 'Bearer ' + c.resend },
      { from: sender.name + ' <' + sender.email + '>', to: [to], subject: mail.subject, html: mail.html, text: mail.text, ...(c.replyTo ? { reply_to: c.replyTo } : {}) }]
    : ['https://api.brevo.com/v3/smtp/email', { 'api-key': c.brevo },
      { sender, to: [{ email: to }], subject: mail.subject, htmlContent: mail.html, textContent: mail.text, ...(c.replyTo ? { replyTo: { email: c.replyTo } } : {}) }];
  // Délai court : le webhook de paiement ne doit pas attendre un prestataire en panne.
  const r = await fetch(url, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error('envoi refusé (' + r.status + ')');
}

// key : ce qui rend l'e-mail unique. La ligne est réservée avant l'envoi, donc un webhook reçu
// deux fois n'écrit pas deux fois au client. Une erreur d'e-mail ne remonte jamais à l'appelant.
async function sendOnce(kind, key, to, mail) {
  try {
    if (!emailCfg().ready || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(String(to || ''))) return false;
    const row = 'tkk2027_emails?kind=eq.' + encodeURIComponent(kind) + '&dedupe_key=eq.' + encodeURIComponent(key);
    const claim = await serviceFetch('tkk2027_emails', 'POST', { kind, dedupe_key: key, status: 'en_cours' }, 'return=minimal');
    if (!claim || !claim.ok) {
      if (!claim || claim.status !== 409) console.error('E-mail non envoyé, journal indisponible', kind, claim && claim.status);
      return false;
    }
    let status = 'envoyé';
    try { await deliver(to, mail); } catch (e) { status = 'échec'; console.error('E-mail non envoyé', kind, key, e.message); }
    await serviceFetch(row, 'PATCH', { status }, 'return=minimal');
    return status === 'envoyé';
  } catch (e) { console.error('E-mail non envoyé', kind, e.message); return false; }
}

module.exports = { TEMPLATES, STEPS, render, sendOnce, emailCfg };
