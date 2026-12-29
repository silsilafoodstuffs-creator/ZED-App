import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Download, FileBarChart, Printer, RefreshCw, Scale } from "lucide-react";
import { supabase } from "./supabase";

type ReportKind = "trial_balance" | "general_ledger" | "journal" | "income_statement" | "balance_sheet" | "party_statement" | "cashbox_statement";
type Header = { id: string; entry_number: number; entry_number_display: string | null; entry_date: string; description: string; source_type: string; source_id: string | null; branch_id: string | null };
type JournalLine = { id: string; entry_id: string; account_id: string; description: string | null; debit: number | string; credit: number | string; party_id: string | null; branch_id: string | null };
type Account = { id: string; account_code: string; account_name: string; account_type: string; normal_balance: string; is_postable: boolean; is_active: boolean };
type Branch = { id: string; branch_code: string; branch_name: string };
type Party = { id: string; party_code: string; party_name: string; party_kind: string };
type Cashbox = { id: string; cashbox_code: string; cashbox_name: string; account_id: string; branch_id: string | null; is_bank_account: boolean };
type DetailLine = JournalLine & { date: string; entryNumber: string; entryDescription: string; accountCode: string; accountName: string; accountType: string; partyName: string; effectiveBranchId: string | null };
type ReportRow = { key: string; date?: string; entry?: string; description?: string; accountCode?: string; accountName: string; accountType?: string; partyName?: string; debit?: number; credit?: number; openingDebit?: number; openingCredit?: number; periodDebit?: number; periodCredit?: number; closingDebit?: number; closingCredit?: number; balance?: number; amount?: number };
type Props = { report?: ReportKind };
const money = (value: number) => new Intl.NumberFormat("ar-EG", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);
const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-"); };
const yearStart = () => today().slice(0, 4) + "-01-01";
const reportLabels: Record<ReportKind, string> = {
  trial_balance: "ميزان المراجعة", general_ledger: "الأستاذ العام", journal: "دفتر اليومية",
  income_statement: "قائمة الدخل", balance_sheet: "المركز المالي",
  party_statement: "كشف حساب طرف", cashbox_statement: "كشف حساب خزينة أو بنك"
};

export default function FinancialReportsWorkspace({ report: initialReport = "trial_balance" }: Props) {
  const companyId = sessionStorage.getItem("zed-company-id") || "";
  const [report, setReport] = useState<ReportKind>(initialReport);
  const [fromDate, setFromDate] = useState(yearStart());
  const [toDate, setToDate] = useState(today());
  const [branchId, setBranchId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [partyId, setPartyId] = useState("");
  const [cashboxId, setCashboxId] = useState("");
  const [headers, setHeaders] = useState<Header[]>([]);
  const [lines, setLines] = useState<JournalLine[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [parties, setParties] = useState<Party[]>([]);
  const [cashboxes, setCashboxes] = useState<Cashbox[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [loadedAt, setLoadedAt] = useState("");

  useEffect(() => { setReport(initialReport); setAccountId(""); setPartyId(""); setCashboxId(""); }, [initialReport]);

  const load = async () => {
    if (!supabase || !companyId) {
      setHeaders([]); setLines([]); setAccounts([]); setBranches([]); setParties([]); setCashboxes([]);
      setError("سجّل الدخول إلى منشأة نشطة لعرض التقارير المالية الفعلية. لا توجد بيانات معاينة بديلة.");
      setLoading(false);
      return;
    }
    if (!fromDate || !toDate || fromDate > toDate) { setError("راجع نطاق التاريخ؛ تاريخ البداية يجب ألا يتجاوز تاريخ النهاية."); return; }
    setLoading(true); setError(""); setWarning("");
    try {
      const [accountResult, branchResult, partyResult, cashboxResult] = await Promise.all([
        supabase.from("erp_accounts").select("id,account_code,account_name,account_type,normal_balance,is_postable,is_active").eq("company_id", companyId).order("account_code"),
        supabase.from("erp_branches").select("id,branch_code,branch_name").eq("company_id", companyId).order("branch_code"),
        supabase.from("erp_parties").select("id,party_code,party_name,party_kind").eq("company_id", companyId).eq("is_active", true).order("party_name"),
        supabase.from("erp_cashboxes").select("id,cashbox_code,cashbox_name,account_id,branch_id,is_bank_account").eq("company_id", companyId).order("cashbox_code")
      ]);
      const lookupError = accountResult.error || branchResult.error || partyResult.error || cashboxResult.error;
      if (lookupError) throw new Error(lookupError.message);

      const allHeaders: Header[] = [];
      let truncated = false;
      for (let offset = 0; ; offset += 1000) {
        const result = await supabase.from("erp_journal_entries")
          .select("id,entry_number,entry_number_display,entry_date,description,source_type,source_id,branch_id")
          .eq("company_id", companyId).eq("status", "posted").lte("entry_date", toDate)
          .order("entry_date", { ascending: true }).order("entry_number", { ascending: true })
          .range(offset, offset + 999);
        if (result.error) throw new Error(result.error.message);
        const page = (result.data || []) as Header[];
        allHeaders.push(...page);
        if (page.length < 1000) break;
        if (allHeaders.length >= 50000) { truncated = true; break; }
      }

      const allLines: JournalLine[] = [];
      const entryIds = allHeaders.map(entry => entry.id);
      for (let offset = 0; offset < entryIds.length; offset += 2500) {
        const idBatch = entryIds.slice(offset, offset + 2500);
        const requests = [];
        for (let start = 0; start < idBatch.length; start += 250) {
          requests.push(supabase.from("erp_journal_lines").select("id,entry_id,account_id,description,debit,credit,party_id,branch_id").in("entry_id", idBatch.slice(start, start + 250)));
        }
        const results = await Promise.all(requests);
        for (const result of results) {
          if (result.error) throw new Error(result.error.message);
          allLines.push(...((result.data || []) as JournalLine[]));
        }
      }

      setAccounts((accountResult.data || []) as Account[]);
      setBranches((branchResult.data || []) as Branch[]);
      setParties((partyResult.data || []) as Party[]);
      setCashboxes((cashboxResult.data || []) as Cashbox[]);
      setHeaders(allHeaders); setLines(allLines);
      if (truncated) setWarning("تم بلوغ حد القراءة الآمن البالغ 50,000 قيد؛ النتائج قد لا تشمل القيود الأقدم. قسّم الفترة أو اطلب تقريرًا مجمعًا خادميًا.");
      setLoadedAt(new Date().toLocaleString("ar-EG"));
    } catch (caught) {
      setHeaders([]); setLines([]);
      setError("تعذر تحميل التقرير من دفتر الأستاذ الفعلي: " + (caught instanceof Error ? caught.message : String(caught)));
    } finally { setLoading(false); }
  };

  useEffect(() => { void load(); }, [companyId]);

  const detailLines = useMemo<DetailLine[]>(() => {
    const headerMap = new Map(headers.map(entry => [entry.id, entry]));
    const accountMap = new Map(accounts.map(account => [account.id, account]));
    const partyMap = new Map(parties.map(party => [party.id, party.party_name]));
    return lines.flatMap(line => {
      const header = headerMap.get(line.entry_id), account = accountMap.get(line.account_id);
      if (!header || !account) return [];
      return [{
        ...line, date: header.entry_date,
        entryNumber: header.entry_number_display || String(header.entry_number),
        entryDescription: header.description, accountCode: account.account_code,
        accountName: account.account_name, accountType: account.account_type,
        partyName: line.party_id ? partyMap.get(line.party_id) || "طرف غير متاح" : "—",
        effectiveBranchId: line.branch_id || header.branch_id
      }];
    }).sort((a, b) => a.date.localeCompare(b.date) || a.entryNumber.localeCompare(b.entryNumber) || a.id.localeCompare(b.id));
  }, [headers, lines, accounts, parties]);

  const filteredLines = useMemo(() => detailLines.filter(line =>
    (!branchId || line.effectiveBranchId === branchId) &&
    (!accountId || line.account_id === accountId) &&
    (!partyId || line.party_id === partyId) &&
    (!cashboxId || line.account_id === cashboxes.find(box => box.id === cashboxId)?.account_id)
  ), [detailLines, branchId, accountId, partyId, cashboxId, cashboxes]);
  const periodLines = useMemo(() => filteredLines.filter(line => line.date >= fromDate && line.date <= toDate), [filteredLines, fromDate, toDate]);
  const openingLines = useMemo(() => filteredLines.filter(line => line.date < fromDate), [filteredLines, fromDate]);
  const accountTotals = useMemo(() => {
    const result = new Map<string, { openingDebit: number; openingCredit: number; periodDebit: number; periodCredit: number }>();
    for (const line of filteredLines) {
      const current = result.get(line.account_id) || { openingDebit: 0, openingCredit: 0, periodDebit: 0, periodCredit: 0 };
      if (line.date < fromDate) { current.openingDebit += Number(line.debit); current.openingCredit += Number(line.credit); }
      else if (line.date <= toDate) { current.periodDebit += Number(line.debit); current.periodCredit += Number(line.credit); }
      result.set(line.account_id, current);
    }
    return result;
  }, [filteredLines, fromDate, toDate]);

  const trialRows = useMemo<ReportRow[]>(() => accounts.filter(account => account.is_postable && (!accountId || account.id === accountId)).map(account => {
    const total = accountTotals.get(account.id) || { openingDebit: 0, openingCredit: 0, periodDebit: 0, periodCredit: 0 };
    const closingNet = total.openingDebit - total.openingCredit + total.periodDebit - total.periodCredit;
    return { key: account.id, accountCode: account.account_code, accountName: account.account_name, accountType: account.account_type,
      openingDebit: total.openingDebit, openingCredit: total.openingCredit, periodDebit: total.periodDebit, periodCredit: total.periodCredit,
      closingDebit: Math.max(0, closingNet), closingCredit: Math.max(0, -closingNet) };
  }), [accounts, accountTotals, accountId]);

  const periodNetProfit = detailLines.filter(line => (!branchId || line.effectiveBranchId === branchId) && line.date >= fromDate && line.date <= toDate).reduce((sum, line) => {
    if (line.accountType === "revenue") return sum + Number(line.credit) - Number(line.debit);
    if (line.accountType === "expense") return sum - (Number(line.debit) - Number(line.credit));
    return sum;
  }, 0);

  const detailRows = useMemo<ReportRow[]>(() => {
    if (report === "general_ledger" && !accountId) return [];
    if (report === "party_statement" && !partyId) return [];
    if (report === "cashbox_statement" && !cashboxId) return [];
    const source = report === "balance_sheet" ? filteredLines : periodLines;
    if (report === "trial_balance") return trialRows;
    if (report === "income_statement") {
      const totals = new Map<string, number>();
      for (const line of source) {
        if (line.accountType !== "revenue" && line.accountType !== "expense") continue;
        const amount = line.accountType === "revenue" ? Number(line.credit) - Number(line.debit) : Number(line.debit) - Number(line.credit);
        totals.set(line.account_id, (totals.get(line.account_id) || 0) + amount);
      }
      return accounts.filter(account => (account.account_type === "revenue" || account.account_type === "expense") && (!accountId || account.id === accountId))
        .map(account => ({ key: account.id, accountCode: account.account_code, accountName: account.account_name, accountType: account.account_type, amount: totals.get(account.id) || 0 }))
        .filter(row => row.amount !== 0);
    }
    if (report === "balance_sheet") {
      const totals = new Map<string, number>();
      for (const line of source) {
        if (!["asset", "liability", "equity"].includes(line.accountType)) continue;
        const signed = line.accountType === "asset" ? Number(line.debit) - Number(line.credit) : Number(line.credit) - Number(line.debit);
        totals.set(line.account_id, (totals.get(line.account_id) || 0) + signed);
      }
      const rows = accounts.filter(account => ["asset", "liability", "equity"].includes(account.account_type) && (!accountId || account.id === accountId))
        .map(account => ({ key: account.id, accountCode: account.account_code, accountName: account.account_name, accountType: account.account_type, amount: totals.get(account.id) || 0 }))
        .filter(row => row.amount !== 0);
      if (!accountId) rows.push({ key: "period-result", accountCode: "", accountName: "نتيجة الفترة المحددة", accountType: "equity", amount: periodNetProfit });
      return rows;
    }
    const openingNet = source === periodLines ? openingLines.reduce((sum, line) => sum + Number(line.debit) - Number(line.credit), 0) : 0;
    let running = openingNet;
    return source.map(line => {
      running += Number(line.debit) - Number(line.credit);
      return { key: line.id, date: line.date, entry: line.entryNumber, description: line.description || line.entryDescription,
        accountCode: line.accountCode, accountName: line.accountName, accountType: line.accountType, partyName: line.partyName,
        debit: Number(line.debit), credit: Number(line.credit), balance: running };
    });
  }, [report, accountId, partyId, cashboxId, filteredLines, periodLines, openingLines, trialRows, accounts, periodNetProfit]);

  const periodDebit = periodLines.reduce((sum, line) => sum + Number(line.debit), 0);
  const periodCredit = periodLines.reduce((sum, line) => sum + Number(line.credit), 0);
  const revenueTotal = detailRows.filter(row => row.accountType === "revenue").reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const expenseTotal = detailRows.filter(row => row.accountType === "expense").reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const netProfit = report === "balance_sheet" ? periodNetProfit : revenueTotal - expenseTotal;
  const assetTotal = detailRows.filter(row => row.accountType === "asset").reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const liabilityTotal = detailRows.filter(row => row.accountType === "liability").reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const equityTotal = detailRows.filter(row => row.accountType === "equity").reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const balanceDifference = assetTotal - liabilityTotal - equityTotal;
  const needsSelection = (report === "general_ledger" && !accountId) || (report === "party_statement" && !partyId) || (report === "cashbox_statement" && !cashboxId);

  const columns = report === "trial_balance"
    ? ["الكود", "الحساب", "النوع", "افتتاحي مدين", "افتتاحي دائن", "حركة مدينة", "حركة دائنة", "ختامي مدين", "ختامي دائن"]
    : report === "income_statement" || report === "balance_sheet" ? ["الكود", "الحساب", "التصنيف", "القيمة"]
    : report === "journal" ? ["التاريخ", "رقم القيد", "البيان", "الحساب", "الطرف", "مدين", "دائن"] : ["التاريخ", "رقم القيد", "البيان", "الحساب", "الطرف", "مدين", "دائن", "الرصيد الجاري"];

  const exportCsv = () => {
    const data: (string | number)[][] = [columns];
    for (const row of detailRows) {
      if (report === "trial_balance") data.push([row.accountCode || "", row.accountName, row.accountType || "", row.openingDebit || 0, row.openingCredit || 0, row.periodDebit || 0, row.periodCredit || 0, row.closingDebit || 0, row.closingCredit || 0]);
      else if (report === "income_statement" || report === "balance_sheet") data.push([row.accountCode || "", row.accountName, row.accountType || "", row.amount || 0]);
      else if (report === "journal") data.push([row.date || "", row.entry || "", row.description || "", (row.accountCode || "") + " " + row.accountName, row.partyName || "", row.debit || 0, row.credit || 0]);
      else data.push([row.date || "", row.entry || "", row.description || "", (row.accountCode || "") + " " + row.accountName, row.partyName || "", row.debit || 0, row.credit || 0, row.balance || 0]);
    }
    const csv = data.map(row => row.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "zed-financial-report-" + report + ".csv"; anchor.click(); URL.revokeObjectURL(url);
  };

  const card: CSSProperties = { background: "#fff", border: "1px solid #e9e3f1", borderRadius: 12, padding: 14, minWidth: 0 };
  const th: CSSProperties = { textAlign: "right", padding: "9px 8px", background: "#f7f3fb", color: "#4b2872", whiteSpace: "nowrap", borderBottom: "1px solid #e9e3f1" };
  const td: CSSProperties = { padding: "9px 8px", borderBottom: "1px solid #eee8f4", color: "#30263a", whiteSpace: "nowrap" };

  return <section dir="rtl" style={{ display: "grid", gap: 14, minWidth: 0 }}>
    <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
      <div><div style={{ color: "#8057a4", fontSize: 12, fontWeight: 700 }}>الإدارة المالية · تقارير فعلية من دفتر الأستاذ</div><h2 style={{ margin: "5px 0", color: "#32134f", fontSize: 22 }}>{reportLabels[report]}</h2><p style={{ margin: 0, color: "#756b7d", fontSize: 13 }}>كل القيم من القيود المرحلة فقط، مع احتساب الرصيد الافتتاحي وحركة الفترة والرصيد الختامي حيث ينطبق.</p></div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" onClick={() => void load()} disabled={loading} style={{ display: "inline-flex", alignItems: "center", gap: 7, border: "1px solid #d9cce8", background: "#fff", color: "#54277b", borderRadius: 9, padding: "8px 11px" }}><RefreshCw size={15}/> تحديث</button>
        <button type="button" onClick={exportCsv} disabled={loading || !detailRows.length} style={{ display: "inline-flex", alignItems: "center", gap: 7, border: "1px solid #d9cce8", background: "#fff", color: "#54277b", borderRadius: 9, padding: "8px 11px" }}><Download size={15}/> تصدير CSV</button>
        <button type="button" onClick={() => window.print()} style={{ display: "inline-flex", alignItems: "center", gap: 7, border: "1px solid #d9cce8", background: "#fff", color: "#54277b", borderRadius: 9, padding: "8px 11px" }}><Printer size={15}/> طباعة</button>
      </div>
    </header>

    <div style={{ ...card, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 10 }}>
      <label style={{ display: "grid", gap: 5, fontSize: 12 }}>نوع التقرير<select value={report} onChange={event => { setReport(event.target.value as ReportKind); setAccountId(""); setPartyId(""); setCashboxId(""); }} style={{ padding: 9, border: "1px solid #d9cce8", borderRadius: 8, background: "#fff" }}>{Object.entries(reportLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label style={{ display: "grid", gap: 5, fontSize: 12 }}>من تاريخ<input type="date" value={fromDate} onChange={event => setFromDate(event.target.value)} style={{ padding: 8, border: "1px solid #d9cce8", borderRadius: 8 }}/></label>
      <label style={{ display: "grid", gap: 5, fontSize: 12 }}>إلى تاريخ<input type="date" value={toDate} onChange={event => setToDate(event.target.value)} style={{ padding: 8, border: "1px solid #d9cce8", borderRadius: 8 }}/></label>
      <label style={{ display: "grid", gap: 5, fontSize: 12 }}>الفرع<select value={branchId} onChange={event => setBranchId(event.target.value)} style={{ padding: 9, border: "1px solid #d9cce8", borderRadius: 8, background: "#fff" }}><option value="">كل الفروع</option>{branches.map(branch => <option key={branch.id} value={branch.id}>{branch.branch_code} — {branch.branch_name}</option>)}</select></label>
      {(report === "trial_balance" || report === "general_ledger" || report === "income_statement" || report === "balance_sheet") && <label style={{ display: "grid", gap: 5, fontSize: 12 }}>الحساب<select value={accountId} onChange={event => setAccountId(event.target.value)} style={{ padding: 9, border: "1px solid #d9cce8", borderRadius: 8, background: "#fff" }}><option value="">كل الحسابات</option>{accounts.map(account => <option key={account.id} value={account.id}>{account.account_code} — {account.account_name}</option>)}</select></label>}
      {report === "party_statement" && <label style={{ display: "grid", gap: 5, fontSize: 12 }}>العميل أو المورد<select value={partyId} onChange={event => setPartyId(event.target.value)} style={{ padding: 9, border: "1px solid #d9cce8", borderRadius: 8, background: "#fff" }}><option value="">اختر الطرف</option>{parties.map(party => <option key={party.id} value={party.id}>{party.party_code} — {party.party_name}</option>)}</select></label>}
      {report === "cashbox_statement" && <label style={{ display: "grid", gap: 5, fontSize: 12 }}>الخزينة أو البنك<select value={cashboxId} onChange={event => setCashboxId(event.target.value)} style={{ padding: 9, border: "1px solid #d9cce8", borderRadius: 8, background: "#fff" }}><option value="">اختر خزينة أو بنك</option>{cashboxes.map(box => <option key={box.id} value={box.id}>{box.cashbox_code} — {box.cashbox_name}</option>)}</select></label>}
      <div style={{ display: "flex", alignItems: "end" }}><button type="button" onClick={() => void load()} disabled={loading} style={{ width: "100%", padding: 9, border: 0, borderRadius: 8, background: "#3E007D", color: "#fff", fontWeight: 700 }}>{loading ? "جارٍ التحميل..." : "عرض التقرير"}</button></div>
    </div>

    {error && <div role="alert" style={{ ...card, borderColor: "#e8b5b5", color: "#8c2d2d" }}>{error}</div>}
    {warning && <div role="status" style={{ ...card, borderColor: "#e7d4a6", color: "#76551c" }}>{warning}</div>}
    {needsSelection && <div role="status" style={{ ...card, color: "#76551c" }}>اختر {report === "general_ledger" ? "حسابًا" : report === "party_statement" ? "عميلًا أو موردًا" : "خزينة أو بنك"} ثم اعرض التقرير.</div>}

    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 10 }}>
      <article style={card}><small style={{ color: "#786d80" }}>مدين حركة الفترة</small><strong style={{ display: "block", color: "#32134f", fontSize: 20, marginTop: 7 }}>{money(periodDebit)} ج.م</strong></article>
      <article style={card}><small style={{ color: "#786d80" }}>دائن حركة الفترة</small><strong style={{ display: "block", color: "#32134f", fontSize: 20, marginTop: 7 }}>{money(periodCredit)} ج.م</strong></article>
      <article style={card}><small style={{ color: "#786d80" }}>فرق حركة الفترة</small><strong style={{ display: "block", color: "#32134f", fontSize: 20, marginTop: 7 }}>{money(periodDebit - periodCredit)} ج.م</strong></article>
      <article style={card}><small style={{ color: "#786d80" }}>القيود / السطور المحملة</small><strong style={{ display: "block", color: "#32134f", fontSize: 20, marginTop: 7 }}>{headers.length.toLocaleString("ar-EG")} / {lines.length.toLocaleString("ar-EG")}</strong></article>
    </div>

    {report === "income_statement" && <div style={{ ...card, display: "flex", gap: 22, flexWrap: "wrap" }}><span>صافي الإيرادات: <b>{money(revenueTotal)} ج.م</b></span><span>المصروفات: <b>{money(expenseTotal)} ج.م</b></span><span>صافي نتيجة الفترة: <b>{money(netProfit)} ج.م</b></span></div>}
    {report === "balance_sheet" && <div style={{ ...card, display: "flex", gap: 22, flexWrap: "wrap" }}><span>الأصول: <b>{money(assetTotal)} ج.م</b></span><span>الالتزامات: <b>{money(liabilityTotal)} ج.م</b></span><span>حقوق الملكية ونتيجة الفترة: <b>{money(equityTotal)} ج.م</b></span><span>فرق المعادلة: <b>{money(balanceDifference)} ج.م</b></span></div>}

    <div style={{ ...card, overflowX: "auto" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10, flexWrap: "wrap" }}><h3 style={{ margin: 0, color: "#32134f", display: "flex", alignItems: "center", gap: 8, fontSize: 16 }}><FileBarChart size={17}/> {reportLabels[report]}</h3><small style={{ color: "#786d80" }}>{loadedAt ? "آخر تحديث: " + loadedAt : "لم يتم تحميل البيانات بعد"}</small></div>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
        <thead><tr>{columns.map(column => <th key={column} style={th}>{column}</th>)}</tr></thead>
        <tbody>
          {loading && <tr><td colSpan={columns.length} style={td}>جارٍ تحميل البيانات من دفتر الأستاذ...</td></tr>}
          {!loading && report === "trial_balance" && detailRows.map(row => <tr key={row.key}><td style={td}>{row.accountCode}</td><td style={td}>{row.accountName}</td><td style={td}>{row.accountType}</td><td style={td}>{money(row.openingDebit || 0)}</td><td style={td}>{money(row.openingCredit || 0)}</td><td style={td}>{money(row.periodDebit || 0)}</td><td style={td}>{money(row.periodCredit || 0)}</td><td style={td}>{money(row.closingDebit || 0)}</td><td style={td}>{money(row.closingCredit || 0)}</td></tr>)}
          {!loading && (report === "income_statement" || report === "balance_sheet") && detailRows.map(row => <tr key={row.key}><td style={td}>{row.accountCode || "—"}</td><td style={td}>{row.accountName}</td><td style={td}>{row.accountType === "asset" ? "أصول" : row.accountType === "liability" ? "التزامات" : row.accountType === "equity" ? "حقوق ملكية" : row.accountType === "revenue" ? "إيرادات" : "مصروفات"}</td><td style={td}>{money(row.amount || 0)}</td></tr>)}
          {!loading && !["trial_balance", "income_statement", "balance_sheet"].includes(report) && detailRows.map(row => <tr key={row.key}><td style={td}>{row.date}</td><td style={td}>{row.entry}</td><td style={td}>{row.description}</td><td style={td}>{row.accountCode} — {row.accountName}</td><td style={td}>{row.partyName}</td><td style={td}>{money(row.debit || 0)}</td><td style={td}>{money(row.credit || 0)}</td>{report !== "journal" && <td style={td}>{money(row.balance || 0)}</td>}</tr>)}
          {!loading && !needsSelection && detailRows.length === 0 && <tr><td colSpan={columns.length} style={td}>لا توجد قيود مرحلة تطابق نطاق التقرير المحدد.</td></tr>}
          {!loading && report === "trial_balance" && detailRows.length > 0 && <tr><th style={th} colSpan={3}>الإجمالي</th><th style={th}>{money(detailRows.reduce((sum, row) => sum + Number(row.openingDebit || 0), 0))}</th><th style={th}>{money(detailRows.reduce((sum, row) => sum + Number(row.openingCredit || 0), 0))}</th><th style={th}>{money(detailRows.reduce((sum, row) => sum + Number(row.periodDebit || 0), 0))}</th><th style={th}>{money(detailRows.reduce((sum, row) => sum + Number(row.periodCredit || 0), 0))}</th><th style={th}>{money(detailRows.reduce((sum, row) => sum + Number(row.closingDebit || 0), 0))}</th><th style={th}>{money(detailRows.reduce((sum, row) => sum + Number(row.closingCredit || 0), 0))}</th></tr>}
        </tbody>
      </table>
    </div>
    <p style={{ margin: 0, color: "#786d80", fontSize: 11, lineHeight: 1.8 }}><Scale size={13} style={{ verticalAlign: "middle" }}/> التقارير مبنية على القيود المرحلة فقط، وتستبعد المسودات. الأرصدة الافتتاحية لا تُنشأ تلقائيًا؛ أي رصيد غير ممثل بقيد مرحّل لن يظهر. ميزان المراجعة يعرض أرصدة افتتاحية وحركة الفترة وختامها. المركز المالي يجمع القيود المسجلة حتى تاريخ النهاية ويضيف نتيجة الفترة المحددة؛ لا يعتمد للإقفال أو اعتماد القوائم قبل استكمال ومراجعة الأرصدة الافتتاحية والسياسات المحاسبية. لا يتوفر بعد بُعد مركز التكلفة في سطور القيود الحالية.</p>
  </section>;
}
