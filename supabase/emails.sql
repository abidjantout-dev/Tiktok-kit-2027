-- Journal des e-mails envoyés aux clients : évite les doublons. À exécuter une fois dans Tiktokkit2027.
-- Aucune adresse n'y est écrite. Seul le serveur y accède (RLS active, aucune politique).
create table if not exists public.tkk2027_emails (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  dedupe_key text not null,
  status text not null default 'en_cours' check (status in ('en_cours','envoyé','échec')),
  created_at timestamptz not null default now(),
  unique (kind, dedupe_key)
);
alter table public.tkk2027_emails enable row level security;
revoke all on public.tkk2027_emails from anon, authenticated;
