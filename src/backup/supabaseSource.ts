import type { SupabaseClient } from "@supabase/supabase-js";
import type { BackupSource } from "./engine";

/** Read-only adapter: select, list and download only. */
export const supabaseSource = (client: SupabaseClient): BackupSource => ({
  async page(table, filter, order, from, to) {
    let query = client.from(table).select("*", { count: "exact" }).in(filter.column, filter.values);
    for (const column of order) query = query.order(column);
    const { data, count, error } = await query.range(from, to);
    return { rows: data || [], total: count, error: error?.message };
  },
  async list(bucket, prefix) {
    if (bucket === "silsila-public-ads") {
      const { data, error } = await client.rpc("erp_list_company_silsila_ad_files", { p_company_id: prefix });
      if (error) return { entries: [], error: error.message };
      return {
        entries: (data || []).map((file: { name: string; mime_type?: string | null }) => ({
          name: file.name,
          folder: false,
          type: file.mime_type || "application/octet-stream"
        }))
      };
    }
    const entries: { name: string; folder: boolean; type?: string }[] = [];
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await client.storage.from(bucket).list(prefix, { limit: 100, offset });
      if (error) return { entries, error: error.message };
      entries.push(...(data || []).map(e => ({ name: e.name, folder: !e.id, type: e.metadata?.mimetype as string | undefined })));
      if (!data || data.length < 100) return { entries };
    }
  },
  async download(bucket, path) {
    if (bucket === "silsila-public-ads") {
      const response = await fetch(client.storage.from(bucket).getPublicUrl(path).data.publicUrl);
      return response.ok ? { bytes: new Uint8Array(await response.arrayBuffer()) } : { error: "HTTP " + response.status };
    }
    const { data, error } = await client.storage.from(bucket).download(path);
    return data ? { bytes: new Uint8Array(await data.arrayBuffer()) } : { error: error?.message };
  }
});
