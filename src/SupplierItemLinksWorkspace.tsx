import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, RefreshCw, Link2, Package, Building2, Save, Unlink, CheckCircle2 } from "lucide-react";
import { supabase } from "./supabase";

type Supplier = { id: string; party_code: string; party_name: string; is_active: boolean };
type Item = { id: string; item_code: string; item_name: string; barcode: string | null; brand_name: string | null; base_unit: string; is_active: boolean };
type LinkRow = { id: string; supplier_id: string; item_id: string; supplier_item_code: string | null; offer_price: number | null; min_quantity: number; max_quantity: number | null; is_active: boolean };
type Draft = { supplier_item_code: string; offer_price: string; min_quantity: string; max_quantity: string };

const emptyDraft = (): Draft => ({ supplier_item_code: "", offer_price: "", min_quantity: "1", max_quantity: "" });
const money = (value: number | null | undefined) => value == null ? "—" : new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 2 }).format(value);

export default function SupplierItemLinksWorkspace() {
  const companyId = sessionStorage.getItem("zed-company-id") || "";
  const role = (sessionStorage.getItem("zed-member-role") || "viewer").toLowerCase();
  const canWrite = ["owner", "admin", "manager", "operator", "accountant"].includes(role);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!supabase || !companyId) { setError("سجّل الدخول إلى المنشأة لعرض ربط الأصناف بالموردين."); setLoading(false); return; }
    setLoading(true); setError("");
    const client = supabase;
    if (!client) { setLoading(false); setError("اتصال قاعدة البيانات غير متاح."); return; }
    const fetchAll = async (table: string, columns: string, order: string, filters: (q: any) => any = (q) => q) => {
      const rows: any[] = []; let offset = 0; const size = 500;
      while (true) {
        const { data, error } = await filters(client.from(table).select(columns).eq("company_id", companyId)).order(order, { ascending: true }).order("id", { ascending: true }).range(offset, offset + size - 1);
        if (error) return { data: null, error };
        const page = data || []; rows.push(...page); if (page.length < size) break; offset += size;
      }
      return { data: rows, error: null };
    };
    const [sr, ir, lr] = await Promise.all([
      fetchAll("erp_parties", "id,party_code,party_name,is_active", "party_name", (q) => q.eq("can_be_supplier", true)),
      fetchAll("erp_items", "id,item_code,item_name,barcode,brand_name,base_unit,is_active", "item_name"),
      fetchAll("erp_supplier_item_links", "id,supplier_id,item_id,supplier_item_code,offer_price,min_quantity,max_quantity,is_active", "created_at")
    ]);
    const firstError = sr.error || ir.error || lr.error;
    if (firstError) { setError("تعذر تحميل بيانات الربط: " + firstError.message); setLoading(false); return; }
    setSuppliers((sr.data || []) as Supplier[]); setItems((ir.data || []) as Item[]); setLinks((lr.data || []) as LinkRow[]);
    setSupplierId(current => current && (sr.data || []).some((x: any) => x.id === current) ? current : ((sr.data || [])[0]?.id || ""));
    setLoading(false);
  }, [companyId]);

  useEffect(() => { void load(); }, [load]);

  const supplierLinks = useMemo(() => links.filter(link => link.supplier_id === supplierId && link.is_active), [links, supplierId]);
  useEffect(() => {
    setSelected(new Set(supplierLinks.map(link => link.item_id)));
    setDrafts(Object.fromEntries(supplierLinks.map(link => [link.item_id, {
      supplier_item_code: link.supplier_item_code || "",
      offer_price: link.offer_price == null ? "" : String(link.offer_price),
      min_quantity: String(link.min_quantity ?? 1),
      max_quantity: link.max_quantity == null ? "" : String(link.max_quantity)
    }])));
  }, [supplierId, supplierLinks]);

  const filtered = useMemo(() => items.filter(item =>
    (status === "all" || (status === "active" ? item.is_active : !item.is_active)) &&
    [item.item_code, item.item_name, item.barcode || "", item.brand_name || ""].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  ), [items, status, query]);

  const setDraft = (itemId: string, key: keyof Draft, value: string) =>
    setDrafts(current => ({ ...current, [itemId]: { ...(current[itemId] || emptyDraft()), [key]: value } }));

  const save = async () => {
    if (!supabase || !companyId || !supplierId || !canWrite) return;
    setSaving(true); setError(""); setNotice("");
    const rows = [...selected].map(itemId => {
      const draft = drafts[itemId] || emptyDraft();
      return {
        company_id: companyId, supplier_id: supplierId, item_id: itemId,
        supplier_item_code: draft.supplier_item_code.trim() || null,
        offer_price: draft.offer_price.trim() === "" ? null : Number(draft.offer_price),
        min_quantity: Number(draft.min_quantity || 1),
        max_quantity: draft.max_quantity.trim() === "" ? null : Number(draft.max_quantity),
        source: "manual", is_active: true, updated_at: new Date().toISOString()
      };
    });
    const invalid = rows.find(row => (row.offer_price !== null && (!Number.isFinite(row.offer_price) || row.offer_price < 0)) || !Number.isFinite(row.min_quantity) || row.min_quantity <= 0 || (row.max_quantity !== null && (!Number.isFinite(row.max_quantity) || row.max_quantity < row.min_quantity)));
    if (invalid) { setError("الحد الأدنى يجب أن يكون أكبر من صفر، والأقصى أكبر من أو يساوي الأدنى، والسعر لا يكون سالبًا."); setSaving(false); return; }
    if (rows.length) {
      const { error } = await supabase.from("erp_supplier_item_links").upsert(rows, { onConflict: "company_id,supplier_id,item_id" });
      if (error) { setError("تعذر حفظ الربط: " + error.message); setSaving(false); return; }
    }
    setNotice("تم حفظ " + rows.length + " ربطًا للمورد دون المساس بالربوط الأخرى.");
    setSaving(false); await load();
  };

  const deactivate = async (itemId: string) => {
    if (!supabase || !canWrite || !supplierId) return;
    const { error } = await supabase.from("erp_supplier_item_links").update({ is_active: false, updated_at: new Date().toISOString() }).eq("company_id", companyId).eq("supplier_id", supplierId).eq("item_id", itemId);
    if (error) { setError("تعذر إلغاء الربط: " + error.message); return; }
    setNotice("تم إلغاء ربط الصنف بهذا المورد فقط، مع الاحتفاظ بالسجل.");
    await load();
  };

  const activeLinksCount = links.filter(link => link.is_active).length;
  return <section className="supplier-item-links" dir="rtl">
    <style>{`
      .supplier-item-links{display:grid;gap:12px;color:var(--text-primary,#241735);min-width:0}
      .sil-head{display:flex;align-items:center;gap:12px;padding:17px;border-radius:14px;background:linear-gradient(120deg,#3e007d,#5a1598);color:#fff}
      .sil-head h2{margin:0 0 4px;font-size:21px}.sil-head p{margin:0;color:#eee0ff;font-size:12px}
      .sil-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
      .sil-kpi,.sil-panel{background:var(--surface,#fff);border:1px solid var(--border,#e9e2f0);border-radius:12px;padding:12px;min-width:0}
      .sil-kpi span{display:block;color:var(--text-muted,#746b7d);font-size:12px}.sil-kpi b{display:block;font-size:20px;margin-top:3px}
      .sil-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.sil-tools input,.sil-tools select,.sil-grid input,.sil-supplier{font:inherit;border:1px solid var(--border,#ddd);border-radius:8px;padding:8px;background:var(--surface,#fff);color:inherit}
      .sil-search{display:flex;align-items:center;gap:8px;flex:1;min-width:220px}.sil-search input{width:100%}
      .sil-primary{display:inline-flex;align-items:center;gap:7px;border:0;border-radius:8px;background:#3e007d;color:white;padding:9px 14px;font:inherit;cursor:pointer}.sil-primary:disabled{opacity:.55;cursor:not-allowed}
      .sil-table-wrap{overflow:auto;max-height:65vh;border:1px solid var(--border,#e9e2f0);border-radius:10px}
      .sil-grid{width:100%;border-collapse:collapse;min-width:930px;font-size:13px}.sil-grid th,.sil-grid td{padding:8px 9px;border-bottom:1px solid var(--border,#eee);text-align:right;white-space:nowrap}
      .sil-grid th{position:sticky;top:0;background:#f5f0fa;color:#3e007d;z-index:1}.sil-grid input{width:110px;min-height:34px}
      .sil-grid input[type=checkbox]{width:18px;min-height:18px;accent-color:#3e007d}
      .sil-muted{color:var(--text-muted,#746b7d);font-size:12px}.sil-message{padding:10px 12px;border-radius:9px;background:#f2ecfa;color:#3e007d}.sil-error{background:#fff0f0;color:#9d2525}
      .sil-icon-btn{border:1px solid #eadfee;background:white;color:#9a2635;border-radius:7px;padding:6px;cursor:pointer}
      @media(max-width:720px){.sil-kpis{grid-template-columns:1fr}.sil-head{align-items:flex-start}}
    `}</style>
    <header className="sil-head"><div style={{width:44,height:44,borderRadius:12,background:"#ffffff22",display:"grid",placeItems:"center"}}><Link2 size={23}/></div><div><h2>ربط الأصناف بالموردين</h2><p>إدارة الموردين الذين يوفرون كل صنف وأكوادهم وأسعارهم وحدود التوريد.</p></div></header>
    <div className="sil-kpis">
      <div className="sil-kpi"><span>الموردون المسجلون</span><b>{suppliers.length}</b></div>
      <div className="sil-kpi"><span>الأصناف في البرنامج</span><b>{items.length}</b></div>
      <div className="sil-kpi"><span>الروابط النشطة</span><b>{activeLinksCount}</b></div>
    </div>
    {error && <div className="sil-message sil-error" role="alert">{error}</div>}
    {notice && <div className="sil-message" role="status">{notice}</div>}
    <div className="sil-panel">
      <div className="sil-tools">
        <label style={{fontWeight:700}}>المورد</label>
        <select className="sil-supplier" value={supplierId} onChange={e => setSupplierId(e.target.value)} disabled={loading}>
          {suppliers.map(supplier => <option key={supplier.id} value={supplier.id}>{supplier.party_code} — {supplier.party_name}</option>)}
        </select>
        <div className="sil-search"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="ابحث باسم الصنف أو الكود أو الباركود أو البراند"/></div>
        <select value={status} onChange={e => setStatus(e.target.value)}><option value="all">كل الأصناف</option><option value="active">النشطة</option><option value="inactive">الموقوفة</option></select>
        <button type="button" onClick={() => void load()} className="sil-primary" style={{background:"#6b587a"}}><RefreshCw size={16}/> تحديث</button>
      </div>
      <p className="sil-muted">حدد الأصناف التي يوفرها المورد، ثم أدخل كود الصنف لدى المورد وسعر العرض وحدود الكمية. يمكن ربط الصنف بأكثر من مورد.</p>
      <div className="sil-table-wrap">
        <table className="sil-grid"><thead><tr><th>م</th><th>ربط</th><th>كود الصنف</th><th>اسم الصنف</th><th>البراند</th><th>الوحدة</th><th>باركود</th><th>كود المورد</th><th>سعر العرض</th><th>أقل كمية</th><th>أقصى كمية</th><th>الإجراء</th></tr></thead>
          <tbody>{loading ? <tr><td colSpan={12}>جارٍ تحميل البيانات...</td></tr> : filtered.map((item,index) => {
            const linked = supplierLinks.find(link => link.item_id === item.id);
            const checked = selected.has(item.id);
            const draft = drafts[item.id] || emptyDraft();
            return <tr key={item.id}>
              <td>{index+1}</td>
              <td><input aria-label={"ربط "+item.item_name} type="checkbox" checked={checked} disabled={!canWrite} onChange={e => setSelected(current => { const next = new Set(current); e.target.checked ? next.add(item.id) : next.delete(item.id); return next; })}/></td>
              <td>{item.item_code}</td><td>{item.item_name}</td><td>{item.brand_name || "—"}</td><td>{item.base_unit}</td><td>{item.barcode || "—"}</td>
              <td><input aria-label={"كود المورد "+item.item_name} value={draft.supplier_item_code} disabled={!canWrite || !checked} onChange={e => setDraft(item.id,"supplier_item_code",e.target.value)}/></td>
              <td><input aria-label={"سعر المورد "+item.item_name} type="number" min="0" step="0.01" value={draft.offer_price} disabled={!canWrite || !checked} onChange={e => setDraft(item.id,"offer_price",e.target.value)} placeholder="اختياري"/></td>
              <td><input aria-label={"أقل كمية "+item.item_name} type="number" min="0.001" step="0.001" value={draft.min_quantity} disabled={!canWrite || !checked} onChange={e => setDraft(item.id,"min_quantity",e.target.value)}/></td>
              <td><input aria-label={"أقصى كمية "+item.item_name} type="number" min="0" step="0.001" value={draft.max_quantity} disabled={!canWrite || !checked} onChange={e => setDraft(item.id,"max_quantity",e.target.value)} placeholder="بلا حد"/></td>
              <td>{linked ? <button type="button" className="sil-icon-btn" title="إلغاء الربط" aria-label={"إلغاء ربط "+item.item_name} disabled={!canWrite} onClick={() => void deactivate(item.id)}><Unlink size={15}/></button> : checked ? <CheckCircle2 size={17} color="#23834c"/> : "—"}</td>
            </tr>;
          })}{!loading && filtered.length===0 && <tr><td colSpan={12}>لا توجد أصناف مطابقة للبحث.</td></tr>}</tbody>
        </table>
      </div>
      <div className="sil-tools" style={{justifyContent:"space-between",marginTop:12}}>
        <span className="sil-muted">المحدد: {selected.size} صنف · المرتبط بهذا المورد: {supplierLinks.length} صنف</span>
        <button type="button" className="sil-primary" disabled={!canWrite || saving || loading || !supplierId} onClick={() => void save()}><Save size={16}/>{saving ? "جارٍ الحفظ..." : "حفظ الربط المحدد"}</button>
      </div>
    </div>
  </section>;
}
