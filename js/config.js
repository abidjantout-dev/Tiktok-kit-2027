// Configuration publique du site TikTok Kit 2027 (modifiable sans rebuild).
// À renseigner : clé Supabase publishable (publique, protégée par RLS), Pixel, WhatsApp.
// Paiement : AUCUN lien statique — API GeniusPay/SasPay côté serveur (/api/checkout),
// clés secrètes uniquement dans les variables d'environnement Vercel.
window.TKK2027_CONFIG = {
  supabaseUrl: "https://vuxmprozgnochxxrymrt.supabase.co",
  supabaseAnonKey: "sb_publishable_55j8tnE6qZTPnDdl5y1XpQ_gTekdSTC",
  whatsappNumber: "2250170670704",
  metaPixelId: "1714497583731955",
  // Logos des moyens de paiement (page « Choisis ta formule »).
  // Pour mettre les vrais logos : déposer les images dans img/paiement/ avec ces noms,
  // ou changer « src » ici. Sans image, le nom s'affiche à la place.
  paymentLogos: {
    mobile_money: [
      { name: "Wave", src: "/img/paiement/wave.png" },
      { name: "Orange Money", src: "/img/paiement/orange-money.png" },
      { name: "MTN", src: "/img/paiement/mtn.png" },
      { name: "Moov", src: "/img/paiement/moov.png" }
    ],
    card: [
      { name: "Visa", src: "/img/paiement/visa.png" },
      { name: "Mastercard", src: "/img/paiement/mastercard.png" }
    ]
  }
};
