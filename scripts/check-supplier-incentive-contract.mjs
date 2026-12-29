import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const guard = read("../supabase/migrations/20261228052332_supplier_incentive_withholding_account_guard.sql");
const certificate = read("../supabase/migrations/20261228052209_supplier_incentive_withholding_certificate_receivable.sql");
const idempotency = read("../supabase/migrations/20261228140836_supplier_incentive_cash_settlement_idempotency_guard.sql");
const dedicatedRpc = read("../supabase/migrations/20261228141125_supplier_incentive_dedicated_withholding_rpc.sql");
const posting = read("../supabase/migrations/20261229023000_supplier_incentive_revalidate_11502_on_post.sql");
const ui = read("../src/SupplierIncentivesWorkspace.tsx");
const e2e = read("../tests/supplier-incentives-workspace.spec.ts");
const postingAcceptance = read("../tests/sql/supplier-incentive-cash-posting-acceptance.sql");

const checks = [
  ["tax receivable account is fixed to 11502 and its exact identity", /account_code\s*=\s*'11502'/.test(guard) && guard.includes("ضرائب خصم وتحصيل مستقطعة لحساب الشركة")],
  ["tax receivable account must be under group 115", /parent\.account_code\s*=\s*'115'/.test(guard)],
  ["tax account must be active, postable, debit asset", /a\.account_type\s*=\s*'asset'/.test(guard) && /a\.normal_balance\s*=\s*'debit'/.test(guard) && /a\.is_active/.test(guard) && /a\.is_postable/.test(guard)],
  ["posting trigger revalidates exact 11502 code and parent group 115", posting.includes("account_code='11502'") && posting.includes("parent.account_code='115'")],
  ["withholding certificate fields are constrained by withholding amount", certificate.includes("erp_supplier_incentive_cash_settlements_withholding_certificate_ck") && certificate.includes("withholding_certificate_number") && certificate.includes("withholding_certificate_date")],
  ["dedicated withholding RPC is uniquely named and has no defaulted parameters", /CREATE OR REPLACE FUNCTION public\.erp_supplier_incentive_create_cash_settlement_with_withholding\(/i.test(dedicatedRpc) && !/p_(?:accrual_id|cashbox_id|amount|movement_date|idempotency_key|description|withholding_amount|withholding_certificate_number|withholding_certificate_date|withholding_account_id)[^,\n]*DEFAULT/i.test(dedicatedRpc)],
  ["anonymous execution is revoked and authenticated execution is explicit", /REVOKE ALL ON FUNCTION public\.erp_supplier_incentive_create_cash_settlement_with_withholding[\s\S]*FROM public,anon/i.test(dedicatedRpc) && /GRANT EXECUTE ON FUNCTION public\.erp_supplier_incentive_create_cash_settlement_with_withholding[\s\S]*TO authenticated/i.test(dedicatedRpc)],
  ["idempotency retry verifies the original payload before returning its voucher", idempotency.includes("Resolve an existing key before checking") && idempotency.includes("v_existing_settlement.withholding_certificate_number is distinct from") && idempotency.includes("v_existing_voucher.voucher_type is distinct from 'receipt'")],
  ["posted cash settlement validates supplier, receipt, amount, certificate and posts tax journal", posting.includes("new.voucher_type<>'receipt'") && posting.includes("new.amount<>v_request.amount") && posting.includes("supplier_incentive_wht") && posting.includes("erp_post_journal_entry")],
  ["cash receipt allocates the cash plus withholding amount only after voucher posting", /v_request\.amount\+v_request\.withholding_amount/.test(posting) && /new\.status is distinct from 'posted'/.test(posting)],
  ["browser uses SHA-256 and company/user-scoped session storage for retries", ui.includes("crypto.subtle.digest(\"SHA-256\"") && ui.includes("sessionStorage") && ui.includes("\${companyId}:\${userId}")],
  ["browser only offers the dedicated 11502 debit asset account", /accounts\.filter\(ac=>ac\.account_code==="11502"&&ac\.account_type==="asset"&&ac\.normal_balance==="debit"\)/.test(ui)],
  ["browser E2E verifies the retry survives a full page reload", /await page\.reload\(\);[\s\S]*expect\(cashCalls\[1\]\.p_idempotency_key\)\.toBe\(cashCalls\[0\]\.p_idempotency_key\)/.test(e2e)],
  ["isolated cash-posting SQL test covers actual withholding journal and allocation flow", postingAcceptance.includes("erp_supplier_incentive_apply_posted_cash_settlement") && postingAcceptance.includes("supplier_incentive_wht") && postingAcceptance.includes("v_request.amount+v_request.withholding_amount") && postingAcceptance.includes("PASS: net cash receipt 90")],
  ["isolated cash-posting SQL test covers no-premature-allocation, idempotency and supplier mismatch", postingAcceptance.includes("no allocation or tax journal before posting") && postingAcceptance.includes("repeated posted update is idempotent") && postingAcceptance.includes("supplier mismatch rejected without allocation")],
  ["isolated cash-posting SQL test rejects account identity changes after settlement creation", postingAcceptance.includes("Changing the tax account identity after saving the settlement") && postingAcceptance.includes("changed tax account identity rejected at posting")]
];

let failed = 0;
for (const [name, passed] of checks) {
  if (!passed) { console.error("FAIL:", name); failed++; }
  else console.log("PASS:", name);
}
if (failed) process.exit(1);
console.log("Supplier incentive static contract checks passed:", checks.length);