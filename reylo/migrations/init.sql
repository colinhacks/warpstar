create extension if not exists pg_trgm with schema public;

create table repo_history (
  name text not null,
  data jsonb not null,
  fetched_at timestamp with time zone not null,
  constraint repo_history_pkey primary key (name)
);

create table repo_index (
  name text not null,
  full_name text not null,
  stars integer not null,
  updated_at timestamp with time zone default now() not null,
  constraint repo_index_pkey primary key (name)
);

create index repo_index_name_trgm on repo_index using gin (name gin_trgm_ops);
