import type { SupabaseClient } from "@supabase/supabase-js";
import { BUCKETS, type Backup } from "./engine";

export type RestoreResult = { applied: boolean; inserted: Record<string, number>; existing: number; skipped_tables: string[] };

/** Server function: insert-only, one transaction. apply=false is a rolled-back dry run. */
export async function restoreData(client: SupabaseClient, backup: Backup, companyId: string, apply: boolean): Promise<RestoreResult> {
  const { data, error } = await client.rpc("erp_restore_company_backup", { p_company: companyId, p_tables: backup.tables, p_apply: apply });
  if (error) throw new Error("فشلت الاستعادة ولم يتغير أي سجل: " + error.message);
  return data as RestoreResult;
}

/** Files are not part of the database transaction: existing files are never overwritten and failures are listed. */
export async function restoreFiles(client: SupabaseClient, backup: Backup, companyId: string) {
  const result = { uploaded: 0, existing: 0, failed: [] as string[] };
  for (const f of backup.files) {
    if (!BUCKETS.includes(f.bucket) || !f.path.startsWith(companyId + "/") || f.path.includes("..")) { result.failed.push(f.path + ": مسار غير مسموح"); continue; }
    const bytes = Uint8Array.from(atob(f.base64), c => c.charCodeAt(0));
    const type = f.type !== "application/octet-stream" ? f.type : /\.png$/i.test(f.path) ? "image/png" : /\.jpe?g$/i.test(f.path) ? "image/jpeg" : /\.webp$/i.test(f.path) ? "image/webp" : f.type;
    const { error } = await client.storage.from(f.bucket).upload(f.path, new Blob([bytes], { type }), { upsert: false, contentType: type });
    if (!error) result.uploaded++;
    else if (/exists|duplicate/i.test(error.message)) result.existing++;
    else result.failed.push(`${f.bucket}/${f.path}: ${error.message}`);
  }
  return result;
}
