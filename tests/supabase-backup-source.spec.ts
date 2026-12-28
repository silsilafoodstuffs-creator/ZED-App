import { expect, test } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseSource } from "../src/backup/supabaseSource";

test("Silsila ad inventory is read through the company-scoped RPC", async () => {
  let called = "";
  let args: Record<string, unknown> = {};
  const client = {
    rpc: async (name: string, values: Record<string, unknown>) => {
      called = name;
      args = values;
      return {
        data: [
          { name: "app-id/banner_ad/banner.png", mime_type: "image/png", size: 1234 },
          { name: "app-id/popup_ad/popup.webp", mime_type: "image/webp", size: 2345 }
        ],
        error: null
      };
    },
    storage: {
      from: () => ({
        list: async () => { throw new Error("Storage list must not be used for company ads"); }
      })
    }
  } as unknown as SupabaseClient;

  const result = await supabaseSource(client).list(
    "silsila-public-ads",
    "company-id"
  );

  expect(called).toBe("erp_list_company_silsila_ad_files");
  expect(args).toEqual({ p_company_id: "company-id" });
  expect(result).toEqual({
    entries: [
      { name: "app-id/banner_ad/banner.png", folder: false, type: "image/png" },
      { name: "app-id/popup_ad/popup.webp", folder: false, type: "image/webp" }
    ]
  });
});

test("Silsila ad inventory permission errors are preserved for partial-backup reporting", async () => {
  const client = {
    rpc: async () => ({ data: null, error: { message: "not authorized" } }),
    storage: { from: () => ({ list: async () => ({ data: [], error: null }) }) }
  } as unknown as SupabaseClient;

  const result = await supabaseSource(client).list("silsila-public-ads", "company-id");
  expect(result).toEqual({ entries: [], error: "not authorized" });
});
