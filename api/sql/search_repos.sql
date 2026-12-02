-- Repos whose owner/name contains :text (lowercased, with \, % and _ escaped), most stars first, with
-- those whose owner or name starts with it ahead of the rest.
with input as (select :text::text as text)
select full_name, stars
from repo_index, input
where name like '%' || input.text || '%'
order by (name like input.text || '%' or split_part(name, '/', 2) like input.text || '%') desc, stars desc, name
limit :limit::int4
