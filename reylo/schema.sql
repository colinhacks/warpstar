create extension if not exists pg_trgm with schema public;

-- Each repo's daily star history and the details shown beside it, as GitHub last reported them, under
-- the lowercased name it was asked for and its canonical one, which differ for a renamed repo.
create table star_history (
  name text not null,
  full_name text not null,
  description text,
  stars integer not null,
  avatar_url text not null,
  html_url text not null,
  created_at timestamp with time zone not null,
  -- The day of daily[1]: the day of the first star that still exists.
  first_day date not null,
  -- Stars gained on each day from first_day through the day the history was fetched.
  daily integer[] not null check (array_position(daily, null) is null),
  fetched_at timestamp with time zone not null,
  probe_note text,
  constraint star_history_pkey primary key (name)
);

-- What the repo field's suggestions search: repos seeded from GitHub search, and every repo charted.
create table repo_index (
  name text not null,
  full_name text not null,
  stars integer not null,
  updated_at timestamp with time zone default now() not null,
  constraint repo_index_pkey primary key (name)
);

create index repo_index_name_trgm on repo_index using gin (name gin_trgm_ops);
