// Written by `reylo generate typescript` from api/sql/*.sql: edit the queries and run it again, never this file.
import * as reylo from "reylo/module";
import type { Query, QueryColumns } from "reylo";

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
  inputs: {"full_names":{"type":{"kind":"array","element":{"type":{"kind":"string","code_points":[[1,1114111]],"label":"text"},"nullable":true},"label":"_text"},"kind":"text[]","nullable":false},"stars":{"type":{"kind":"array","element":{"type":{"kind":"integer","bits":32,"label":"int4"},"nullable":true},"label":"_int4"},"kind":"int[]","nullable":false}},
  columns: [],
  source: "api/sql/index_repos.sql",
  sqlcommenter: true,
  drivers: [reylo.effectDriver, reylo.slonikDriver, reylo.drizzlePostgresDriver, reylo.knexDriver, reylo.pgPromiseDriver, reylo.pgliteDriver, reylo.pgDriver, reylo.neonDriver, reylo.postgresJsDriver, reylo.bunPostgresDriver],
}) as Query<{ full_names: string[]; stars: number[] }, never, "none", "postgres", import("reylo").QueryError<"postgres">> & QueryColumns<indexRepos.Row> & {
  readonly source: string;
  readonly "~standard": indexRepos.StandardQuery;
};
export declare namespace indexRepos {
  type Params = { full_names: string[]; stars: number[] };
  type Row = never;
  type QueryError = import("reylo").QueryError<"postgres">;
  interface StandardQuery { readonly query: { readonly columns: readonly [] } }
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
  inputs: {"name":{"type":{"kind":"string","code_points":[[1,1114111]],"label":"text"},"kind":"text","nullable":false}},
  columns: [["full_name","text"],["description","text"],["stars","int"],["avatar_url","text"],["html_url","text"],["created_at","timestamptz"],["start","int"],["daily","int[]"],["fetched_at","float"]],
  readers: { float: reylo.readNumber, int: reylo.readNumber, timestamptz: reylo.readTimestamptz },
  row: (v) => ({ "full_name": v[0], "description": v[1], "stars": v[2], "avatar_url": v[3], "html_url": v[4], "created_at": v[5], "start": v[6], "daily": v[7], "fetched_at": v[8] }),
  dimensions: reylo.arrayDimensions,
  outer: {},
  source: "api/sql/read_repo.sql",
  sqlcommenter: true,
  drivers: [reylo.effectDriver, reylo.slonikDriver, reylo.drizzlePostgresDriver, reylo.knexDriver, reylo.pgPromiseDriver, reylo.pgliteDriver, reylo.pgDriver, reylo.neonDriver, reylo.postgresJsDriver, reylo.bunPostgresDriver],
}) as Query<{ name: string }, { full_name: string; description: string | null; stars: number; avatar_url: string; html_url: string; created_at: string; start: number; daily: number[]; fetched_at: number }, "maybeOne", "postgres", import("reylo").PostgresQueryError<{}>> & QueryColumns<readRepo.Row> & {
  readonly source: string;
  readonly "~standard": readRepo.StandardQuery;
};
export declare namespace readRepo {
  type Params = { name: string };
  type Row = { full_name: string; description: string | null; stars: number; avatar_url: string; html_url: string; created_at: string; start: number; daily: number[]; fetched_at: number };
  type QueryError = import("reylo").PostgresQueryError<{}>;
  interface StandardQuery { readonly query: { readonly columns: readonly [{ readonly name: "full_name"; decode(value: string): string }, { readonly name: "description"; decode(value: string): string }, { readonly name: "stars"; decode(value: string): number }, { readonly name: "avatar_url"; decode(value: string): string }, { readonly name: "html_url"; decode(value: string): string }, { readonly name: "created_at"; decode(value: string): string }, { readonly name: "start"; decode(value: string): number }, { readonly name: "daily"; decode(value: string): number[] }, { readonly name: "fetched_at"; decode(value: string): number }] } }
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
  inputs: {"text":{"type":{"kind":"string","code_points":[[1,1114111]],"label":"text"},"kind":"text","nullable":false},"limit":{"type":{"kind":"integer","bits":32,"label":"int4"},"kind":"int","nullable":false}},
  columns: [["full_name","text"],["stars","int"]],
  readers: { int: reylo.readNumber },
  row: (v) => ({ "full_name": v[0], "stars": v[1] }),
  ordered: true,
  outer: {"order":true,"limit":true},
  source: "api/sql/search_repos.sql",
  sqlcommenter: true,
  drivers: [reylo.effectDriver, reylo.slonikDriver, reylo.drizzlePostgresDriver, reylo.knexDriver, reylo.pgPromiseDriver, reylo.pgliteDriver, reylo.pgDriver, reylo.neonDriver, reylo.postgresJsDriver, reylo.bunPostgresDriver],
}) as Query<{ text: string; limit: number }, { full_name: string; stars: number }, "many", "postgres", import("reylo").QueryError<"postgres">> & QueryColumns<searchRepos.Row> & {
  readonly source: string;
  readonly "~standard": searchRepos.StandardQuery;
};
export declare namespace searchRepos {
  type Params = { text: string; limit: number };
  type Row = { full_name: string; stars: number };
  type QueryError = import("reylo").QueryError<"postgres">;
  interface StandardQuery { readonly query: { readonly columns: readonly [{ readonly name: "full_name"; decode(value: string): string }, { readonly name: "stars"; decode(value: string): number }]; readonly ordered: true } }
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
  inputs: {"full_name":{"type":{"kind":"string","code_points":[[1,1114111]],"label":"text"},"kind":"text","nullable":false},"description":{"type":{"kind":"string","code_points":[[1,1114111]],"label":"text"},"kind":"text","nullable":true},"stars":{"type":{"kind":"integer","bits":32,"label":"int4"},"kind":"int","nullable":false},"avatar_url":{"type":{"kind":"string","code_points":[[1,1114111]],"label":"text"},"kind":"text","nullable":false},"html_url":{"type":{"kind":"string","code_points":[[1,1114111]],"label":"text"},"kind":"text","nullable":false},"created_at":{"type":{"kind":"instant","tick":"1/1000000","min":"-4713-11-24T00:00:00Z","max":"+294276-12-31T23:59:59.999999Z","infinity":true,"label":"timestamptz"},"kind":"timestamptz","nullable":false},"start":{"type":{"kind":"integer","bits":32,"label":"int4"},"kind":"int","nullable":false},"daily":{"type":{"kind":"array","element":{"type":{"kind":"integer","bits":32,"label":"int4"},"nullable":true},"label":"_int4"},"kind":"int[]","nullable":false},"fetched_at":{"type":{"kind":"float","exponent_bits":11,"mantissa_bits":52,"infinity":true,"nan":true,"label":"float8"},"kind":"float","nullable":false},"name":{"type":{"kind":"string","code_points":[[1,1114111]],"label":"text"},"kind":"text","nullable":false}},
  columns: [],
  valueChecks: { time: reylo.timeCheck, nonFinite: reylo.nonFiniteCheck },
  source: "api/sql/write_repo.sql",
  sqlcommenter: true,
  drivers: [reylo.effectDriver, reylo.slonikDriver, reylo.drizzlePostgresDriver, reylo.knexDriver, reylo.pgPromiseDriver, reylo.pgliteDriver, reylo.pgDriver, reylo.neonDriver, reylo.postgresJsDriver, reylo.bunPostgresDriver],
}) as Query<{ full_name: string; description?: string | null; stars: number; avatar_url: string; html_url: string; created_at: string; start: number; daily: number[]; fetched_at: number; name: string }, never, "none", "postgres", import("reylo").PostgresQueryError<{
  "23502": { column: "avatar_url" | "created_at" | "daily" | "fetched_at" | "first_day" | "full_name" | "html_url" | "name" | "stars"; table: "star_history" };
  "23505": { constraint: "star_history_pkey"; table: "star_history" };
  "23514": { constraint: "star_history_daily_check"; table: "star_history" };
}>> & QueryColumns<writeRepo.Row> & {
  readonly source: string;
  readonly "~standard": writeRepo.StandardQuery;
};
export declare namespace writeRepo {
  type Params = { full_name: string; description?: string | null; stars: number; avatar_url: string; html_url: string; created_at: string; start: number; daily: number[]; fetched_at: number; name: string };
  type Row = never;
  type QueryError = import("reylo").PostgresQueryError<{
    "23502": { column: "avatar_url" | "created_at" | "daily" | "fetched_at" | "first_day" | "full_name" | "html_url" | "name" | "stars"; table: "star_history" };
    "23505": { constraint: "star_history_pkey"; table: "star_history" };
    "23514": { constraint: "star_history_daily_check"; table: "star_history" };
  }>;
  interface StandardQuery { readonly query: { readonly columns: readonly [] } }
}
