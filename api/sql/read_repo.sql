-- A repo's stored history, as /api/repo serves it, by the lowercased name it was asked for.
select
  full_name,
  description,
  stars,
  avatar_url,
  html_url,
  created_at,
  first_day - date '1970-01-01' as start,
  daily,
  (extract(epoch from fetched_at) * 1000)::float8 as fetched_at
from star_history
where name = :name
