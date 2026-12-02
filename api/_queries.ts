// Written by `reylo generate typescript` from sql/*.sql: edit the queries and run it again, never this file.
import * as reylo from "reylo";
import type { Query } from "reylo";

/**
 * Puts repos in the index the field's suggestions search, or updates their star counts.
 *
 * ```sql
 * insert into repo_index (name, full_name, stars)
 * select distinct on (lower(f)) lower(f), f, s
 * from unnest(:full_names::text[], :stars::int4[]) as r(f, s)
 * on conflict (name) do update set full_name = excluded.full_name, stars = excluded.stars, updated_at = now()
 * ```
 */
export const indexRepos = reylo.definePostgresQuery({
  sql: "-- Puts repos in the index the field's suggestions search, or updates their star counts.\ninsert into repo_index (name, full_name, stars)\nselect distinct on (lower(f)) lower(f), f, s\nfrom unnest(:full_names::text[], :stars::int4[]) as r(f, s)\non conflict (name) do update set full_name = excluded.full_name, stars = excluded.stars, updated_at = now()\n",
  params: ["full_names","stars"],
  cardinality: "none",
  text: "-- Puts repos in the index the field's suggestions search, or updates their star counts.\ninsert into repo_index (name, full_name, stars)\nselect distinct on (lower(f)) lower(f), f, s\nfrom unnest($1::text[], $2::int4[]) as r(f, s)\non conflict (name) do update set full_name = excluded.full_name, stars = excluded.stars, updated_at = now()",
  order: ["full_names","stars"],
  marks: [[194,196],[206,208]],
  inputs: {"full_names":{"type":{"kind":"array","element":{"type":{"kind":"text","code_points":[[1,1114111]],"label":"text"},"nullable":true},"label":"_text"},"nullable":false},"stars":{"type":{"kind":"array","element":{"type":{"kind":"integer","bits":32,"label":"int4"},"nullable":true},"label":"_int4"},"nullable":false}},
  columns: [],
  source: "api/sql/index_repos.sql",
  sqlcommenter: true,
  jsonSchema: {"input":{"$schema":"https://json-schema.org/draft/2020-12/schema","description":"Puts repos in the index the field's suggestions search, or updates their star counts.","type":"object","properties":{"full_names":{"type":"array","items":{"type":"string"}},"stars":{"type":"array","items":{"type":"integer","format":"int32"}}},"required":["full_names","stars"],"additionalProperties":false},"output":{"$schema":"https://json-schema.org/draft/2020-12/schema","description":"Puts repos in the index the field's suggestions search, or updates their star counts.","type":"null"}},
}) as Query<{ full_names: string[]; stars: number[] }, never, "none", "postgres", import("reylo").QueryError<"postgres">> & {
  readonly source: string;
  readonly "~standard": { readonly query: { readonly columns: readonly [] } };
};
export declare namespace indexRepos {
  type Params = { full_names: string[]; stars: number[] };
  type Row = never;
  type QueryError = import("reylo").QueryError<"postgres">;
}

/**
 * A repo's stored history, as /api/repo serves it, by the lowercased name it was asked for.
 *
 * ```sql
 * select
 *   full_name,
 *   description,
 *   stars,
 *   avatar_url,
 *   html_url,
 *   created_at,
 *   first_day - date '1970-01-01' as start,
 *   daily,
 *   (extract(epoch from fetched_at) * 1000)::float8 as fetched_at
 * from star_history
 * where name = :name
 * ```
 */
export const readRepo = reylo.definePostgresQuery({
  sql: "-- A repo's stored history, as /api/repo serves it, by the lowercased name it was asked for.\nselect\n  full_name,\n  description,\n  stars,\n  avatar_url,\n  html_url,\n  created_at,\n  first_day - date '1970-01-01' as start,\n  daily,\n  (extract(epoch from fetched_at) * 1000)::float8 as fetched_at\nfrom star_history\nwhere name = :name\n",
  params: ["name"],
  cardinality: "maybeOne",
  readOnly: true,
  text: "-- A repo's stored history, as /api/repo serves it, by the lowercased name it was asked for.\nselect\n  full_name,\n  description,\n  stars,\n  avatar_url,\n  html_url,\n  created_at,\n  first_day - date '1970-01-01' as start,\n  daily,\n  (extract(epoch from fetched_at) * 1000)::float8 as fetched_at\nfrom star_history\nwhere name = $1",
  order: ["name"],
  marks: [[323,325]],
  inputs: {"name":{"type":{"kind":"text","code_points":[[1,1114111]],"label":"text"},"nullable":false}},
  columns: [["full_name","text"],["description","text"],["stars","int"],["avatar_url","text"],["html_url","text"],["created_at","timestamptz"],["start","int"],["daily","int[]"],["fetched_at","float"]],
  row: (v) => ({ "full_name": v[0], "description": v[1], "stars": v[2], "avatar_url": v[3], "html_url": v[4], "created_at": v[5], "start": v[6], "daily": v[7], "fetched_at": v[8] }),
  source: "api/sql/read_repo.sql",
  sqlcommenter: true,
  jsonSchema: {"input":{"$schema":"https://json-schema.org/draft/2020-12/schema","description":"A repo's stored history, as /api/repo serves it, by the lowercased name it was asked for.","type":"object","properties":{"name":{"type":"string"}},"required":["name"],"additionalProperties":false},"output":{"$schema":"https://json-schema.org/draft/2020-12/schema","description":"A repo's stored history, as /api/repo serves it, by the lowercased name it was asked for.","anyOf":[{"type":"object","properties":{"full_name":{"type":"string"},"description":{"type":["string","null"]},"stars":{"type":"integer","format":"int32"},"avatar_url":{"type":"string"},"html_url":{"type":"string"},"created_at":{"anyOf":[{"type":"string","format":"date-time"},{"enum":["infinity","-infinity"]}]},"start":{"type":"integer","format":"int32"},"daily":{"type":"array","items":{"type":"integer","format":"int32"}},"fetched_at":{"type":"number","format":"double"}},"required":["full_name","description","stars","avatar_url","html_url","created_at","start","daily","fetched_at"]},{"type":"null"}]}},
}) as Query<{ name: string }, { full_name: string; description: string | null; stars: number; avatar_url: string; html_url: string; created_at: string; start: number; daily: number[]; fetched_at: number }, "maybeOne", "postgres", import("reylo").PostgresQueryError<{}>> & {
  readonly source: string;
  readonly "~standard": { readonly query: { readonly columns: readonly [{ readonly name: "full_name"; decode(value: string): string }, { readonly name: "description"; decode(value: string): string }, { readonly name: "stars"; decode(value: string): number }, { readonly name: "avatar_url"; decode(value: string): string }, { readonly name: "html_url"; decode(value: string): string }, { readonly name: "created_at"; decode(value: string): string }, { readonly name: "start"; decode(value: string): number }, { readonly name: "daily"; decode(value: string): number[] }, { readonly name: "fetched_at"; decode(value: string): number }] } };
};
export declare namespace readRepo {
  type Params = { name: string };
  type Row = { full_name: string; description: string | null; stars: number; avatar_url: string; html_url: string; created_at: string; start: number; daily: number[]; fetched_at: number };
  type QueryError = import("reylo").PostgresQueryError<{}>;
}

/**
 * Repos whose owner/name contains :text (lowercased, with \, % and _ escaped), most stars first, with
 * those whose owner or name starts with it ahead of the rest.
 *
 * ```sql
 * with input as (select :text::text as text)
 * select full_name, stars
 * from repo_index, input
 * where name like '%' || input.text || '%'
 * order by (name like input.text || '%' or split_part(name, '/', 2) like input.text || '%') desc, stars desc, name
 * limit :limit::int4
 * ```
 */
export const searchRepos = reylo.definePostgresQuery({
  sql: "-- Repos whose owner/name contains :text (lowercased, with \\, % and _ escaped), most stars first, with\n-- those whose owner or name starts with it ahead of the rest.\nwith input as (select :text::text as text)\nselect full_name, stars\nfrom repo_index, input\nwhere name like '%' || input.text || '%'\norder by (name like input.text || '%' or split_part(name, '/', 2) like input.text || '%') desc, stars desc, name\nlimit :limit::int4\n",
  params: ["text","limit"],
  cardinality: "many",
  readOnly: true,
  text: "-- Repos whose owner/name contains :text (lowercased, with \\, % and _ escaped), most stars first, with\n-- those whose owner or name starts with it ahead of the rest.\nwith input as (select $1::text as text)\nselect full_name, stars\nfrom repo_index, input\nwhere name like '%' || input.text || '%'\norder by (name like input.text || '%' or split_part(name, '/', 2) like input.text || '%') desc, stars desc, name\nlimit $2::int4",
  order: ["text","limit"],
  marks: [[188,190],[413,415]],
  inputs: {"text":{"type":{"kind":"text","code_points":[[1,1114111]],"label":"text"},"nullable":false},"limit":{"type":{"kind":"integer","bits":32,"label":"int4"},"nullable":false}},
  columns: [["full_name","text"],["stars","int"]],
  row: (v) => ({ "full_name": v[0], "stars": v[1] }),
  ordered: true,
  source: "api/sql/search_repos.sql",
  sqlcommenter: true,
  jsonSchema: {"input":{"$schema":"https://json-schema.org/draft/2020-12/schema","description":"Repos whose owner/name contains :text (lowercased, with \\, % and _ escaped), most stars first, with\nthose whose owner or name starts with it ahead of the rest.","type":"object","properties":{"text":{"type":"string"},"limit":{"type":"integer","format":"int32"}},"required":["text","limit"],"additionalProperties":false},"output":{"$schema":"https://json-schema.org/draft/2020-12/schema","description":"Repos whose owner/name contains :text (lowercased, with \\, % and _ escaped), most stars first, with\nthose whose owner or name starts with it ahead of the rest.","type":"array","items":{"type":"object","properties":{"full_name":{"type":"string"},"stars":{"type":"integer","format":"int32"}},"required":["full_name","stars"]}}},
}) as Query<{ text: string; limit: number }, { full_name: string; stars: number }, "many", "postgres", import("reylo").QueryError<"postgres">> & {
  readonly source: string;
  readonly "~standard": { readonly query: { readonly columns: readonly [{ readonly name: "full_name"; decode(value: string): string }, { readonly name: "stars"; decode(value: string): number }]; readonly ordered: true } };
};
export declare namespace searchRepos {
  type Params = { text: string; limit: number };
  type Row = { full_name: string; stars: number };
  type QueryError = import("reylo").QueryError<"postgres">;
}

/**
 * Stores a repo's history under the name it was asked for and its canonical one, which differ for a
 * renamed repo.
 *
 * ```sql
 * with input as (select :full_name::text as full_name)
 * insert into star_history (name, full_name, description, stars, avatar_url, html_url, created_at, first_day, daily, fetched_at)
 * select distinct
 *   n,
 *   input.full_name,
 *   :description::nullable(text),
 *   :stars::int4,
 *   :avatar_url::text,
 *   :html_url::text,
 *   :created_at::timestamptz,
 *   date '1970-01-01' + :start::int4,
 *   :daily::int4[],
 *   to_timestamp(:fetched_at::float8 / 1000)
 * from input, unnest(array[lower(:name::text), lower(input.full_name)]) as n
 * on conflict (name) do update set
 *   full_name = excluded.full_name,
 *   description = excluded.description,
 *   stars = excluded.stars,
 *   avatar_url = excluded.avatar_url,
 *   html_url = excluded.html_url,
 *   created_at = excluded.created_at,
 *   first_day = excluded.first_day,
 *   daily = excluded.daily,
 *   fetched_at = excluded.fetched_at
 * ```
 */
export const writeRepo = reylo.definePostgresQuery({
  sql: "-- Stores a repo's history under the name it was asked for and its canonical one, which differ for a\n-- renamed repo.\nwith input as (select :full_name::text as full_name)\ninsert into star_history (name, full_name, description, stars, avatar_url, html_url, created_at, first_day, daily, fetched_at)\nselect distinct\n  n,\n  input.full_name,\n  :description::nullable(text),\n  :stars::int4,\n  :avatar_url::text,\n  :html_url::text,\n  :created_at::timestamptz,\n  date '1970-01-01' + :start::int4,\n  :daily::int4[],\n  to_timestamp(:fetched_at::float8 / 1000)\nfrom input, unnest(array[lower(:name::text), lower(input.full_name)]) as n\non conflict (name) do update set\n  full_name = excluded.full_name,\n  description = excluded.description,\n  stars = excluded.stars,\n  avatar_url = excluded.avatar_url,\n  html_url = excluded.html_url,\n  created_at = excluded.created_at,\n  first_day = excluded.first_day,\n  daily = excluded.daily,\n  fetched_at = excluded.fetched_at\n",
  params: ["full_name","description","stars","avatar_url","html_url","created_at","start","daily","fetched_at","name"],
  cardinality: "none",
  text: "-- Stores a repo's history under the name it was asked for and its canonical one, which differ for a\n-- renamed repo.\nwith input as (select $1::text as full_name)\ninsert into star_history (name, full_name, description, stars, avatar_url, html_url, created_at, first_day, daily, fetched_at)\nselect distinct\n  n,\n  input.full_name,\n  $2::text,\n  $3::int4,\n  $4::text,\n  $5::text,\n  $6::timestamptz,\n  date '1970-01-01' + $7::int4,\n  $8::int4[],\n  to_timestamp($9::float8 / 1000)\nfrom input, unnest(array[lower($10::text), lower(input.full_name)]) as n\non conflict (name) do update set\n  full_name = excluded.full_name,\n  description = excluded.description,\n  stars = excluded.stars,\n  avatar_url = excluded.avatar_url,\n  html_url = excluded.html_url,\n  created_at = excluded.created_at,\n  first_day = excluded.first_day,\n  daily = excluded.daily,\n  fetched_at = excluded.fetched_at",
  order: ["full_name","description","stars","avatar_url","html_url","created_at","start","daily","fetched_at","name"],
  marks: [[140,142],[332,334],[344,346],[356,358],[368,370],[380,382],[419,421],[431,433],[458,460],[508,511]],
  inputs: {"full_name":{"type":{"kind":"text","code_points":[[1,1114111]],"label":"text"},"nullable":false},"description":{"type":{"kind":"text","code_points":[[1,1114111]],"label":"text"},"nullable":true},"stars":{"type":{"kind":"integer","bits":32,"label":"int4"},"nullable":false},"avatar_url":{"type":{"kind":"text","code_points":[[1,1114111]],"label":"text"},"nullable":false},"html_url":{"type":{"kind":"text","code_points":[[1,1114111]],"label":"text"},"nullable":false},"created_at":{"type":{"kind":"instant","tick":"1/1000000","min":"-4713-11-24T00:00:00Z","max":"+294276-12-31T23:59:59.999999Z","infinity":true,"label":"timestamptz"},"nullable":false},"start":{"type":{"kind":"integer","bits":32,"label":"int4"},"nullable":false},"daily":{"type":{"kind":"array","element":{"type":{"kind":"integer","bits":32,"label":"int4"},"nullable":true},"label":"_int4"},"nullable":false},"fetched_at":{"type":{"kind":"float","exponent_bits":11,"mantissa_bits":52,"infinity":true,"nan":true,"label":"float8"},"nullable":false},"name":{"type":{"kind":"text","code_points":[[1,1114111]],"label":"text"},"nullable":false}},
  columns: [],
  source: "api/sql/write_repo.sql",
  sqlcommenter: true,
  jsonSchema: {"input":{"$schema":"https://json-schema.org/draft/2020-12/schema","description":"Stores a repo's history under the name it was asked for and its canonical one, which differ for a\nrenamed repo.","type":"object","properties":{"full_name":{"type":"string"},"description":{"type":["string","null"]},"stars":{"type":"integer","format":"int32"},"avatar_url":{"type":"string"},"html_url":{"type":"string"},"created_at":{"anyOf":[{"type":"string","format":"date-time"},{"enum":["infinity","-infinity"]}]},"start":{"type":"integer","format":"int32"},"daily":{"type":"array","items":{"type":"integer","format":"int32"}},"fetched_at":{"type":"number","format":"double"},"name":{"type":"string"}},"required":["full_name","stars","avatar_url","html_url","created_at","start","daily","fetched_at","name"],"additionalProperties":false},"output":{"$schema":"https://json-schema.org/draft/2020-12/schema","description":"Stores a repo's history under the name it was asked for and its canonical one, which differ for a\nrenamed repo.","type":"null"}},
}) as Query<{ full_name: string; description?: string | null; stars: number; avatar_url: string; html_url: string; created_at: string; start: number; daily: number[]; fetched_at: number; name: string }, never, "none", "postgres", import("reylo").PostgresQueryError<{
  "23502": { column: "avatar_url" | "created_at" | "daily" | "fetched_at" | "first_day" | "full_name" | "html_url" | "name" | "stars"; table: "star_history" };
  "23505": { constraint: "star_history_pkey"; table: "star_history" };
  "23514": { constraint: "star_history_daily_check"; table: "star_history" };
}>> & {
  readonly source: string;
  readonly "~standard": { readonly query: { readonly columns: readonly [] } };
};
export declare namespace writeRepo {
  type Params = { full_name: string; description?: string | null; stars: number; avatar_url: string; html_url: string; created_at: string; start: number; daily: number[]; fetched_at: number; name: string };
  type Row = never;
  type QueryError = import("reylo").PostgresQueryError<{
    "23502": { column: "avatar_url" | "created_at" | "daily" | "fetched_at" | "first_day" | "full_name" | "html_url" | "name" | "stars"; table: "star_history" };
    "23505": { constraint: "star_history_pkey"; table: "star_history" };
    "23514": { constraint: "star_history_daily_check"; table: "star_history" };
  }>;
}
