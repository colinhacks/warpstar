-- Stores a repo's history under the name it was asked for and its canonical one, which differ for a
-- renamed repo.
with input as (select :full_name::text as full_name)
insert into star_history (name, full_name, description, stars, avatar_url, html_url, created_at, first_day, daily, fetched_at)
select distinct
  n,
  input.full_name,
  :description::nullable(text),
  :stars::int4,
  :avatar_url::text,
  :html_url::text,
  :created_at::timestamptz,
  date '1970-01-01' + :start::int4,
  :daily::int4[],
  to_timestamp(:fetched_at::float8 / 1000)
from input, unnest(array[lower(:name::text), lower(input.full_name)]) as n
on conflict (name) do update set
  full_name = excluded.full_name,
  description = excluded.description,
  stars = excluded.stars,
  avatar_url = excluded.avatar_url,
  html_url = excluded.html_url,
  created_at = excluded.created_at,
  first_day = excluded.first_day,
  daily = excluded.daily,
  fetched_at = excluded.fetched_at
