-- Kirby's database on its Kyberbase box. Safe to run again: psql "$DATABASE_URL" -f db/schema.sql

-- Each repo's star history as /api/repo serves it, under the name it was asked for and its canonical one.
create table if not exists repo_history (
  name text primary key,
  data jsonb not null,
  fetched_at timestamptz not null
);

-- What the repo field's autocomplete searches: repos seeded from GitHub search, and every repo charted.
create extension if not exists pg_trgm;

create table if not exists repo_index (
  name text primary key,
  full_name text not null,
  stars int4 not null,
  updated_at timestamptz not null default now()
);

create index if not exists repo_index_name_trgm on repo_index using gin (name gin_trgm_ops);
