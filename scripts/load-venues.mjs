#!/usr/bin/env node
// Loads a venues JSON (the treg/Google Maps export, kept OUT of the repo) into
// public.venues of a Supabase project through the Management API.
//
//   SUPABASE_ACCESS_TOKEN=... node scripts/load-venues.mjs <venues.json> <project-ref> [--dry-run]
//
// Upserts on (source, source_ref) = ("google", place_id). Photos are stored as
// hotlink URLs only; Barrio never downloads, proxies or caches the bytes.
// Places not OPERATIONAL, or in a category Barrio doesn't use, are skipped;
// rows from an earlier load that are no longer in the file get retired_at.
import { readFileSync } from "node:fs";

const CATEGORY_MAP = {
  restaurant: ["restaurante"],
  parrilla: ["restaurante"],
  cafe: ["cafe"],
  bar: ["bar"],
  brewery: ["bar"],
  winery: ["bodega"],
  plaza: ["plaza", "parque"],
  park: ["parque"],
  bookstore: ["libreria"],
  coworking: ["cowork"],
};
const COLORS = {
  restaurante: "#5a3424",
  cafe: "#4a3a2a",
  bar: "#3a2438",
  bodega: "#5b1f2b",
  plaza: "#36503a",
  parque: "#2f4a33",
  libreria: "#3a3550",
  cowork: "#2e3c4f",
};
const SOURCE = "google";
const CITY = "Mendoza";

const [file, ref, ...flags] = process.argv.slice(2);
if (!file || !ref) {
  console.error("usage: node scripts/load-venues.mjs <venues.json> <project-ref> [--dry-run]");
  process.exit(2);
}
const dryRun = flags.includes("--dry-run");
const raw = JSON.parse(readFileSync(file, "utf8"));
const list = Array.isArray(raw) ? raw : Array.isArray(raw.venues) ? raw.venues : Object.values(raw);

const lit = (v) => (v === null || v === undefined ? "null" : "'" + String(v).replaceAll("'", "''") + "'");
const arr = (xs) => "array[" + xs.map(lit).join(", ") + "]::text[]";
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? String(v) : "null");

const rows = [];
const skipped = {};
for (const v of list) {
  const categories = CATEGORY_MAP[v.category];
  const why = !v.place_id ? "no place_id" : !categories ? "category " + v.category : v.business_status && v.business_status !== "OPERATIONAL" ? v.business_status : null;
  if (why) {
    skipped[why] = (skipped[why] ?? 0) + 1;
    continue;
  }
  const photos = (v.photos ?? []).map((p) => p.url).filter((u) => typeof u === "string" && u.startsWith("https://")).slice(0, 5);
  const hood = v.neighborhood && v.neighborhood !== CITY ? v.neighborhood : v.department ?? null;
  const rating = typeof v.rating === "number" ? Math.round(v.rating * 10) / 10 : null;
  rows.push(
    "(" +
      [
        lit(SOURCE), lit(v.place_id), lit(String(v.name).slice(0, 200)), lit(hood), lit(CITY), lit(v.address ?? null),
        num(v.lat), num(v.lng), arr(categories), arr(photos), lit(photos.length ? "Google Maps" : null),
        lit(COLORS[categories[0]] ?? null), num(rating), num(v.rating_count),
        lit(JSON.stringify({ provider: "google-maps via treg", hotlink_only: true, store_bytes: false, maps_url: v.maps_url ?? null })) + "::jsonb",
      ].join(", ") +
      ")",
  );
}

const sql = `
with incoming (source, source_ref, name, neighborhood, city, address, lat, lng, categories, photo_urls, photo_credit, photo_color, rating, rating_count, licence) as (
  values ${rows.join(",\n  ")}
), upserted as (
  insert into public.venues (source, source_ref, name, neighborhood, city, address, lat, lng, categories, photo_urls, photo_credit, photo_color, rating, rating_count, licence, fetched_at, retired_at)
  select source, source_ref, name, neighborhood, city, address, lat, lng, categories, photo_urls, photo_credit, photo_color, rating, rating_count, licence, now(), null from incoming
  on conflict (source, source_ref) do update set
    name = excluded.name, neighborhood = excluded.neighborhood, city = excluded.city, address = excluded.address,
    lat = excluded.lat, lng = excluded.lng, categories = excluded.categories, photo_urls = excluded.photo_urls,
    photo_credit = excluded.photo_credit, photo_color = excluded.photo_color, rating = excluded.rating,
    rating_count = excluded.rating_count, licence = excluded.licence, fetched_at = now(), retired_at = null
  returning 1
), retired as (
  update public.venues set retired_at = now()
  where source = '${SOURCE}' and retired_at is null and source_ref not in (select source_ref from incoming)
  returning 1
)
select (select count(*) from upserted) as upserted, (select count(*) from retired) as retired;
`;

console.log(JSON.stringify({ file: file.split("/").pop(), venues: list.length, loading: rows.length, skipped }));
if (dryRun || rows.length === 0) process.exit(0);

const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) {
  console.error("SUPABASE_ACCESS_TOKEN is not set");
  process.exit(2);
}
const res = await fetch(`https://api.supabase.com/v1/projects/${encodeURIComponent(ref)}/database/query`, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify({ query: sql }),
});
const body = await res.text();
if (!res.ok) {
  console.error("load failed: HTTP " + res.status + " " + body.slice(0, 500));
  process.exit(1);
}
console.log(body);
