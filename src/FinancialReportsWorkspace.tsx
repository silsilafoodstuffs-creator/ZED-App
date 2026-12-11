import { useEffect, useState, type CSSProperties } from "react";
import { Activity, BookOpen, RefreshCw, ShoppingCart, ShoppingBag, Boxes } from "lucide-react";
import { supabase } from "./supabase";

type DocumentRow = { id: string; document_number: string; document_date: string; grand_total: number | null };
type AccountRow = { account_id: string; account_code: string; account_name: string; account_type: string; own_debit_total: number; own_credit_total: number; own_net_balance: number };
type Snapshot = { sales: DocumentRow[]; purchases: DocumentRow[]; accounts: AccountRow[]; salesCount: number; purchasesCount: number; movementCount: number; debit: number; credit: number };
const empty: Snapshot = { sales: [], purchases: [], accounts: [], salesCount: 0, purchasesCount: 0, movementCount: 0, debit: 0, credit: 0 };
const money = (value: number) => new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 }).format(value) + " ج.م";
const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); };
const monthStart = () => today().slice(0, 8) + "01";

export default function FinancialReportsWorkspace() {
  const companyId = sessionStorage.getItem("zed-company-id") || "";
  const [data, setData] = useState<Snapshot>(empty);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = async () => {
    if (!supabase || !companyId) { setData(empty); setError("سجّل الدخول إلى منشأة نشطة لعرض التقارير الفعلية. وضع المعاينة لا يعرض بيانات مالية."); setLoading(false); return; }
    setLoading(true); setError("");
    const from = monthStart(), to = today();
    const [sales, purchases, accounts, movements] = await Promise.all([
      supabase.from("erp_sales_documents").select("id,document_number,document_date,grand_total", { count: "exact" }).eq("company_id", companyId).eq("document_type", "invoice").eq("status", "posted").eq("is_demo_data", false).gte("document_date", from).lte("document_date", to).order("document_date", { ascending: false }).limit(10),
      supabase.from("erp_purchase_documents").select("id,document_number,document_date,grand_total", { count: "exact" }).eq("company_id", companyId).eq("document_type", "invoice").eq("status", "posted").eq("is_demo_data", false).gte("document_date", from).lte("document_date", to).order("document_date", { ascending: false }).limit(10),
      supabase.from("erp_account_tree_metrics").select("account_id,account_code,account_name,account_type,own_debit_total,own_credit_total,own_net_balance").eq("company_id", companyId).eq("is_postable", true).order("account_code").limit(1000),
      supabase.from("erp_inventory_movements").select("id", { count: "exact", head: true }).eq("company_id", companyId).gte("movement_date", from + "T00:00:00").lte("movement_date", to + "T23:59:59")
    ]);
    const failure = sales.error || purchases.error || accounts.error || movements.error;
    if (failure) { setData(empty); setError("تعذر تحميل التقارير من مصادرها الفعلية: " + failure.message); }
    else {
      const accountRows = (accounts.data || []) as AccountRow[];
      setData({ sales: (sales.data || []) as DocumentRow[], purchases: (purchases.data || []) as DocumentRow[], accounts: accountRows, salesCount: sales.count || 0, purchasesCount: purchases.count || 0, movementCount: movements.count || 0, debit: accountRows.reduce((sum, row) => sum + Number(row.own_debit_total || 0), 0), credit: accountRows.reduce((sum, row) => sum + Number(row.own_credit_total || 0), 0) });
    }
    setLoading(false);
  };
  useEffect(() => { void load(); }, [companyId]);
  const total = (rows: DocumentRow[]) => rows.reduce((sum, row) => sum + Number(row.grand_total || 0), 0);
  const card: CSSProperties = { background: "#fff", border: "1px solid #e9e3f1", borderRadius: 14, padding: 16, minWidth: 0 };
  const table: CSSProperties = { width: "100%", borderCollapse: "collapse", fontSize: 13 };
  const th: CSSProperties = { textAlign: "right", padding: "10px 9px", background: "#f7f3fb", color: "#4b2872", whiteSpace: "nowrap" };
  const td: CSSProperties = { padding: "10px 9px", borderTop: "1px solid #eee8f4", color: "#30263a" };
  return <section dir="rtl" style={{ display: "grid", gap: 18 }}>
    <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
      <div><div style={{ color: "#8057a4", fontSize: 12, fontWeight: 700 }}>الإدارة المالية · تقارير</div><h2 style={{ margin: "5px 0", color: "#32134f", fontSize: 22 }}>التقارير والتحليلات</h2><p style={{ margin: 0, color: "#756b7d", fontSize: 13 }}>ملخص فعلي للمستندات المرحلة وحركات المخزون خلال الشهر الحالي، مع أرصدة الحسابات التراكمية.</p></div>
      <button type="button" onClick={() => void load()} disabled={loading} style={{ display: "inline-flex", alignItems: "center", gap: 8, border: "1px solid #d9cce8", background: "#fff", color: "#54277b", borderRadius: 10, padding: "9px 13px", cursor: loading ? "wait" : "pointer" }}><RefreshCw size={16}/> تحديث البيانات</button>
    </header>
    {error && <div role="status" style={{ background: "#fff8e9", border: "1px solid #f0d9a6", color: "#76551c", borderRadius: 12, padding: 13, fontSize: 13 }}>{error}</div>}
    {loading && <div role="status" style={{ color: "#6d5b7c", padding: 12 }}>جارٍ تحميل المؤشرات من قاعدة البيانات...</div>}
    <div style={{ color: "#756b7d", fontSize: 12 }}>الفترة: من {monthStart()} إلى {today()} · جميع القيم بالجنيه المصري.</div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 12 }}>
      <article style={card}><div style={{ display: "flex", justifyContent: "space-between", color: "#72518e" }}><span>قيمة أحدث 10 فواتير بيع</span><ShoppingCart size={19}/></div><strong style={{ display: "block", fontSize: 23, marginTop: 10, color: "#32134f" }}>{money(total(data.sales))}</strong><small style={{ color: "#786d80" }}>{data.salesCount} مستند</small></article>
      <article style={card}><div style={{ display: "flex", justifyContent: "space-between", color: "#72518e" }}><span>قيمة أحدث 10 فواتير شراء</span><ShoppingBag size={19}/></div><strong style={{ display: "block", fontSize: 23, marginTop: 10, color: "#32134f" }}>{money(total(data.purchases))}</strong><small style={{ color: "#786d80" }}>{data.purchasesCount} مستند</small></article>
      <article style={card}><div style={{ display: "flex", justifyContent: "space-between", color: "#72518e" }}><span>حركات المخزون</span><Boxes size={19}/></div><strong style={{ display: "block", fontSize: 23, marginTop: 10, color: "#32134f" }}>{data.movementCount.toLocaleString("ar-EG")}</strong><small style={{ color: "#786d80" }}>حركة خلال الفترة</small></article>
      <article style={card}><div style={{ display: "flex", justifyContent: "space-between", color: "#72518e" }}><span>إجمالي المدين / الدائن التراكمي</span><Activity size={19}/></div><strong style={{ display: "block", fontSize: 18, marginTop: 10, color: "#32134f" }}>{money(data.debit)} / {money(data.credit)}</strong><small style={{ color: "#786d80" }}>من أرصدة الحسابات القابلة للترحيل</small></article>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(320px,1fr))", gap: 14 }}>
      <article style={{ ...card, overflowX: "auto" }}><h3 style={{ margin: "0 0 10px", color: "#32134f", display: "flex", alignItems: "center", gap: 8, fontSize: 16 }}><ShoppingCart size={17}/> أحدث فواتير البيع المرحلة</h3><table style={table}><thead><tr><th style={th}>رقم المستند</th><th style={th}>التاريخ</th><th style={th}>الإجمالي</th></tr></thead><tbody>{data.sales.map(row => <tr key={row.id}><td style={td}>{row.document_number}</td><td style={td}>{row.document_date}</td><td style={td}>{money(Number(row.grand_total || 0))}</td></tr>)}{!data.sales.length && <tr><td style={td} colSpan={3}>لا توجد فواتير مرحلة خلال الفترة.</td></tr>}</tbody></table></article>
      <article style={{ ...card, overflowX: "auto" }}><h3 style={{ margin: "0 0 10px", color: "#32134f", display: "flex", alignItems: "center", gap: 8, fontSize: 16 }}><ShoppingBag size={17}/> أحدث فواتير الشراء المرحلة</h3><table style={table}><thead><tr><th style={th}>رقم المستند</th><th style={th}>التاريخ</th><th style={th}>الإجمالي</th></tr></thead><tbody>{data.purchases.map(row => <tr key={row.id}><td style={td}>{row.document_number}</td><td style={td}>{row.document_date}</td><td style={td}>{money(Number(row.grand_total || 0))}</td></tr>)}{!data.purchases.length && <tr><td style={td} colSpan={3}>لا توجد فواتير مرحلة خلال الفترة.</td></tr>}</tbody></table></article>
    </div>
    <article style={{ ...card, overflowX: "auto" }}><h3 style={{ margin: "0 0 10px", color: "#32134f", display: "flex", alignItems: "center", gap: 8, fontSize: 16 }}><BookOpen size={17}/> أرصدة الحسابات القابلة للترحيل</h3><table style={table}><thead><tr><th style={th}>الكود</th><th style={th}>الحساب</th><th style={th}>النوع</th><th style={th}>مدين</th><th style={th}>دائن</th><th style={th}>صافي الرصيد</th></tr></thead><tbody>{data.accounts.slice(0, 20).map(row => <tr key={row.account_id}><td style={td}>{row.account_code}</td><td style={td}>{row.account_name}</td><td style={td}>{row.account_type}</td><td style={td}>{money(Number(row.own_debit_total || 0))}</td><td style={td}>{money(Number(row.own_credit_total || 0))}</td><td style={td}>{money(Number(row.own_net_balance || 0))}</td></tr>)}{!data.accounts.length && <tr><td style={td} colSpan={6}>لا توجد حسابات قابلة للترحيل أو لا توجد أرصدة مسجلة.</td></tr>}</tbody></table><p style={{ color: "#786d80", fontSize: 11, margin: "10px 0 0" }}>القيم في بطاقتي المبيعات والمشتريات تخص أحدث 10 مستندات فقط، بينما عدد المستندات يشمل الفترة كاملة. أرصدة الحسابات تراكمية وليست مقيدة بالفترة، وهذا الملخص لا يحل محل القوائم المالية المعتمدة أو الإقفال المحاسبي.</p></article>
  </section>;
}
