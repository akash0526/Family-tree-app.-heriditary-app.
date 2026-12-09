-- ============================================================
--  Vansh — Family Tree schema for Supabase
--  Run this in Supabase Dashboard → SQL Editor → New query.
-- ============================================================

create table if not exists public.people (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  gender      text not null default 'unknown'
              check (gender in ('male', 'female', 'other', 'unknown')),
  birth_date  date,
  death_date  date,
  bio         text,
  photo_url   text,
  -- social profiles (handles or full URLs; the app normalises them)
  facebook    text,
  instagram   text,
  twitter     text,
  linkedin    text,
  youtube     text,
  tiktok      text,
  website     text,
  created_at  timestamptz not null default now()
);

create table if not exists public.relationships (
  id          uuid primary key default gen_random_uuid(),
  type        text not null check (type in ('parent', 'spouse')),
  -- type = 'parent' : person_a = parent,  person_b = child
  -- type = 'spouse' : person_a + person_b = the couple
  person_a    uuid not null references public.people (id) on delete cascade,
  person_b    uuid not null references public.people (id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (type, person_a, person_b)
);

create index if not exists relationships_person_b_idx
  on public.relationships (person_b);

-- ------------------------------------------------------------
-- Row Level Security
-- The app uses the public anon key with no auth, so we allow
-- full access to anon.  IMPORTANT: this is fine for a private
-- hobby app, but anyone with your anon key can read/write.
-- If you later add Supabase Auth, tighten these policies to
-- `to authenticated` or to a per-user "family" table.
-- ------------------------------------------------------------
alter table public.people enable row level security;
alter table public.relationships enable row level security;

drop policy if exists "anon full access people" on public.people;
create policy "anon full access people"
  on public.people
  for all
  to anon
  using (true)
  with check (true);

drop policy if exists "anon full access relationships" on public.relationships;
create policy "anon full access relationships"
  on public.relationships
  for all
  to anon
  using (true)
  with check (true);
