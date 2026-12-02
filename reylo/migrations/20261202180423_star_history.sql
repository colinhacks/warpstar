-- loses data: repo_history
drop table repo_history;
create table star_history (
  name text not null,
  full_name text not null,
  description text,
  stars integer not null,
  avatar_url text not null,
  html_url text not null,
  created_at timestamp with time zone not null,
  first_day date not null,
  daily integer[] not null,
  fetched_at timestamp with time zone not null,
  constraint star_history_daily_check check (array_position(daily, null) is null),
  constraint star_history_pkey primary key (name)
);
