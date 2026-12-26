-- TikTok Kit 2027 — schéma Supabase v4 (comptes + RLS) — projet partagé bkpzxexltcptppgolvgo
-- ⚠️ Projet PARTAGÉ avec l'ancien e-commerce : ne JAMAIS toucher/renommer ses tables
--    admin_users, expenses, orders (colonne ref), products. Tables TKK préfixées tkk2027_.
-- Ce fichier décrit l'état LIVE (migration v4 déjà exécutée le 22/12/2026).
-- Pour une installation neuve sur un projet vide, exécuter tout ce fichier.

create extension if not exists pgcrypto;

-- ---------- Profils (un par compte Auth) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  whatsapp text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_admin(uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = uid), false);
$$;

-- Profil auto-créé à chaque inscription
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, whatsapp)
  values (
    new.id, new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    coalesce(new.raw_user_meta_data->>'whatsapp', '')
  )
  on conflict (id) do nothing;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Un non-admin ne peut pas se passer is_admin lui-même
create or replace function public.guard_profile_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.is_admin is distinct from old.is_admin and not public.is_admin(auth.uid()) then
    raise exception 'Seul un administrateur peut modifier les droits admin';
  end if;
  return new;
end; $$;

drop trigger if exists guard_profile_admin_trg on public.profiles;
create trigger guard_profile_admin_trg
  before update on public.profiles
  for each row execute function public.guard_profile_admin();

-- ---------- Commandes ----------
create table if not exists public.tkk2027_orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  pack text not null check (pack in ('essentiel','lancement','accompagnement','beta')),
  amount_xof integer not null default 0 check (amount_xof >= 0),
  rail text check (rail in ('geniuspay','saspay')),
  status text not null default 'en_attente'
    check (status in ('en_attente','payé','échoué','abandonné','intake_reçu','en_cours','livré')),
  user_id uuid references auth.users(id) on delete set null,
  progress_stage text default '',
  admin_note text default '',
  customer_name text, whatsapp text, email text, payment_id text,
  utm_source text, utm_medium text, utm_campaign text, utm_content text,
  raw_webhook jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz
);

create table if not exists public.tkk2027_intake_submissions (
  id uuid primary key default gen_random_uuid(),
  order_reference text references public.tkk2027_orders(reference) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  pack text, dedicated_email text, channel_name text,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.tkk2027_leads (
  id uuid primary key default gen_random_uuid(),
  source text, pack_interest text, whatsapp_number text,
  utm_source text, utm_medium text, utm_campaign text, utm_content text,
  message_preview text,
  created_at timestamptz not null default now()
);

create table if not exists public.tkk2027_payments (
  id uuid primary key default gen_random_uuid(),
  order_reference text references public.tkk2027_orders(reference) on delete set null,
  rail text, provider_payment_id text, status text,
  amount_xof integer, raw_webhook jsonb,
  received_at timestamptz not null default now()
);

create index if not exists tkk2027_orders_status_created_idx on public.tkk2027_orders(status, created_at desc);
create index if not exists tkk2027_orders_reference_idx on public.tkk2027_orders(reference);
create index if not exists tkk2027_orders_user_idx on public.tkk2027_orders(user_id);
create index if not exists tkk2027_intake_order_ref_idx on public.tkk2027_intake_submissions(order_reference);
create index if not exists tkk2027_intake_user_idx on public.tkk2027_intake_submissions(user_id);
create index if not exists tkk2027_payments_order_ref_idx on public.tkk2027_payments(order_reference);

alter table public.profiles enable row level security;
alter table public.tkk2027_orders enable row level security;
alter table public.tkk2027_intake_submissions enable row level security;
alter table public.tkk2027_leads enable row level security;
alter table public.tkk2027_payments enable row level security;

-- profiles : lecture soi-même ou admin ; écriture soi-même (is_admin protégé par trigger)
drop policy if exists "profiles select own or admin" on public.profiles;
create policy "profiles select own or admin" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin(auth.uid()));
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles
  for insert to authenticated with check (id = auth.uid());

-- orders : INSERT authentifié uniquement pour soi ; SELECT soi ou admin ; UPDATE admin seulement
-- (les webhooks/checkout écrivent via la clé service_role, qui contourne la RLS)
drop policy if exists "anon insert orders" on public.tkk2027_orders;
drop policy if exists "orders insert own" on public.tkk2027_orders;
create policy "orders insert own" on public.tkk2027_orders
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "orders select own or admin" on public.tkk2027_orders;
create policy "orders select own or admin" on public.tkk2027_orders
  for select to authenticated using (user_id = auth.uid() or public.is_admin(auth.uid()));
drop policy if exists "orders update admin" on public.tkk2027_orders;
create policy "orders update admin" on public.tkk2027_orders
  for update to authenticated using (public.is_admin(auth.uid())) with check (public.is_admin(auth.uid()));

-- intake : INSERT anonyme (secours avant compte) ou connecté pour soi ; SELECT soi ou admin
drop policy if exists "anon insert intake" on public.tkk2027_intake_submissions;
drop policy if exists "intake insert anon or own" on public.tkk2027_intake_submissions;
create policy "intake insert anon or own" on public.tkk2027_intake_submissions
  for insert to anon, authenticated with check (user_id is null or user_id = auth.uid());
drop policy if exists "intake select own or admin" on public.tkk2027_intake_submissions;
create policy "intake select own or admin" on public.tkk2027_intake_submissions
  for select to authenticated using (user_id = auth.uid() or public.is_admin(auth.uid()));

-- leads : INSERT anonyme ; SELECT admin seulement
drop policy if exists "anon insert leads" on public.tkk2027_leads;
create policy "anon insert leads" on public.tkk2027_leads
  for insert to anon with check (true);
drop policy if exists "leads select admin" on public.tkk2027_leads;
create policy "leads select admin" on public.tkk2027_leads
  for select to authenticated using (public.is_admin(auth.uid()));

-- payments : SELECT admin seulement (écriture via service_role côté serveur)
drop policy if exists "payments select admin" on public.tkk2027_payments;
create policy "payments select admin" on public.tkk2027_payments
  for select to authenticated using (public.is_admin(auth.uid()));

-- ---------- Créer LE compte admin ----------
-- 1) Inscris-toi sur /compte.html avec l'email admin (confirmation auto activée).
-- 2) Puis exécute (remplace par ton email) :
-- update public.profiles set is_admin = true where email = 'ton@email-admin.com';
-- Le panneau Administration s'affiche alors dans /compte.html (et /admin redirige dessus).
