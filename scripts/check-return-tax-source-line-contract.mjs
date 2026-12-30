import fs from "node:fs";
import assert from "node:assert/strict";

const ui = fs.readFileSync("src/LiveDocumentsWorkspace.tsx", "utf8");
const migrations = fs.readdirSync("supabase/migrations")
  .filter((name) => name.includes("link_return_lines_to_source_tax_snapshots") || name.includes("enforce_return_source_line_integrity"))
  .map((name) => fs.readFileSync("supabase/migrations/" + name, "utf8"))
  .join("\n");

assert.match(ui, /sourceLineId\?:string/, "return editor must carry a source line id");
assert.match(ui, /erp_add_return_document_lines_v1/, "return editor must use the dedicated source-line RPC");
assert.match(ui, /sourceLines\.find\(source=>source\.id===l\.sourceLineId\)/, "return preview must read source-line snapshots");
assert.match(ui, /setLines\(\[blankLine\(\)\]\)/, "return editor must not prefill a full-quantity return");
assert.match(migrations, /add column if not exists source_line_id uuid/i, "both line tables need additive source-line links");
assert.match(migrations, /erp_add_return_document_lines_v1/i, "dedicated return RPC is required");
assert.match(migrations, /v_source\.vat_amount/i, "VAT must be copied from the source line snapshot");
assert.match(migrations, /v_source\.table_tax_amount/i, "schedule tax must be copied from the source line snapshot");
assert.match(migrations, /إجمالي المرتجعات يتجاوز/i, "server must block returns beyond source quantity");
assert.match(migrations, /deferrable initially deferred/i, "source-line integrity must be checked at transaction commit");

console.log("Return tax source-line contract checks passed.");
