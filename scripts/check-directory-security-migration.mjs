import { readFileSync } from "node:fs";

const path = "supabase/migrations/20261224024941_directory_views_security_invoker.sql";
const sql = readFileSync(path, "utf8").toLowerCase();
const requiredViews = [
  "customer_directory",
  "supplier_app_customer_directory",
  "supplier_directory",
  "erp_supplier_public_directory",
];
const requiredRpcs = [
  "get_silsila_public_ads",
  "get_silsila_public_intro_ad",
  "get_silsila_public_ticker_ads",
  "get_silsila_public_ticker_enabled",
  "get_targeted_active_offers",
];
const failures = [];
for (const name of requiredViews) {
  if (!sql.includes(`create or replace view public.${name} with (security_invoker=true)`)) {
    failures.push(`Missing SECURITY INVOKER on view: ${name}`);
  }
}
for (const name of requiredRpcs) {
  const start = sql.indexOf(`create or replace function public.${name}`);
  const end = sql.indexOf("$f$;", start);
  if (start < 0 || end < 0 || !sql.slice(start, end).includes("security invoker")) {
    failures.push(`Public RPC is not an invoker wrapper: ${name}`);
  }
}
if (!sql.includes("set search_path=''")) failures.push("Private helpers must pin search_path");
if (!sql.includes("grant usage on schema private to anon,authenticated")) failures.push("Private helper schema grants are missing");
if (sql.includes("revoke all on all functions in schema private")) failures.push("Broad function revoke would break existing private RLS helpers");
for (const unsafe of ["delete from", "drop policy", "alter table auth.", "drop table"]) {
  if (sql.includes(unsafe)) failures.push(`Unexpected destructive/auth change: ${unsafe}`);
}
if (failures.length) {
  console.error(failures.join("\\n"));
  process.exit(1);
}
console.log("Directory security migration contract passed.");
