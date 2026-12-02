-- Puts repos in the index the field's suggestions search, or updates their star counts.
insert into repo_index (name, full_name, stars)
select distinct on (lower(f)) lower(f), f, s
from unnest(:full_names::text[], :stars::int4[]) as r(f, s)
on conflict (name) do update set full_name = excluded.full_name, stars = excluded.stars, updated_at = now()
