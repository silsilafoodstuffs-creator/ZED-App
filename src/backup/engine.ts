import { TABLES, type TableSpec } from "./manifest";

export type Row = Record<string, unknown>;
export type Filter = { column: string; values: string[] };
export interface BackupSource {
  page(table: string, filter: Filter, order: string[], from: number, to: number): Promise<{ rows: Row[]; total: number | null; error?: string }>;
  list(bucket: string, prefix: string): Promise<{ entries: { name: string; folder: boolean; type?: string }[]; error?: string }>;
  download(bucket: string, path: string): Promise<{ bytes?: Uint8Array; error?: string }>;
}
export type FileEntry = { bucket: string; path: string; type: string; size: number; sha256: string; base64: string };
export type Failure = { target: string; reason: string };
export type Backup = {
  format: "zed-company-backup"; version: 2; company_id: string; created_at: string;
  tables: Record<string, Row[]>; files: FileEntry[]; failures: Failure[]; excluded: string[]; checksum: string;
};

export const BUCKETS = ["erp-company-assets", "silsila-public-ads"];
export const EXCLUDED = [
  "مفاتيح API وسجل استهلاكها (أسرار لا تُنسخ)",
  "سجل النسخ السابقة erp_data_backups (مستثنى لمنع تضمين نسخ متداخلة وتضخم الحجم)",
  "جداول تطبيق سلسلة غير المرتبطة بمعرف الشركة (الطلبات والمنتجات والمحافظ والقصص وغيرها)",
  "ملفات الوسائط المرفوعة بمجلدات المستخدمين (stories / products / offers / profiles / supplier-offers)",
  "حسابات الدخول وكلمات المرور (Supabase Auth)",
  "هيكل قاعدة البيانات والدوال وسياسات الصلاحيات (تحتاج نسخة بنية تحتية من Supabase)",
  "الصفوف التي تحجبها صلاحيات حسابك (RLS) ولا يمكن للتطبيق اكتشافها"
];

const PAGE = 1000, CHUNK = 100;
const UNLISTABLE = "silsila-public-ads";

function referencedPaths(tables: Record<string, Row[]>, bucket: string, companyId: string): { path: string; type: string }[] {
  const paths = new Map<string, string>();
  const marker = `/object/public/${bucket}/`;
  const add = (candidate: unknown, mime?: unknown, allowRelative = false) => {
    if (typeof candidate !== "string") return;
    let path = candidate.trim();
    const at = path.indexOf(marker);
    if (at >= 0) path = path.slice(at + marker.length).split("?")[0];
    else if (!allowRelative) return;
    try { path = decodeURIComponent(path); } catch { /* keep stored path */ }
    if (path.startsWith(companyId + "/") && !path.includes(".."))
      paths.set(path, typeof mime === "string" && mime ? mime : (paths.get(path) || "application/octet-stream"));
  };
  // Only erp_app_assets.storage_path is known to be a relative path in this bucket.
  if (bucket === UNLISTABLE) for (const asset of tables.erp_app_assets || []) add(asset.storage_path, asset.mime_type, true);
  const walk = (v: unknown) => {
    if (typeof v === "string") add(v);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(tables);
  return [...paths].map(([path, type]) => ({ path, type }));
}

/** Stable serialisation so that the checksum survives download and re-reading. */
export const stable = (v: unknown): string =>
  Array.isArray(v) ? "[" + v.map(stable).join(",") + "]"
  : v && typeof v === "object" ? "{" + Object.keys(v as Row).sort().map(k => JSON.stringify(k) + ":" + stable((v as Row)[k])).join(",") + "}"
  : JSON.stringify(v ?? null);

export async function sha256(data: Uint8Array | string): Promise<string> {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
  const hash = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, "0")).join("");
}
const toBase64 = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const fromBase64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const checksumOf = (b: Omit<Backup, "checksum">) => { const { checksum: _ignored, ...rest } = b as Backup; return sha256(stable(rest)); };

async function readTable(source: BackupSource, spec: TableSpec, filter: Filter): Promise<{ rows: Row[]; error?: string }> {
  const rows: Row[] = [];
  const order = spec.key ?? [spec.scope.column];
  for (let c = 0; c < filter.values.length; c += CHUNK) {
    const part = { column: filter.column, values: filter.values.slice(c, c + CHUNK) };
    let got = 0, total: number | null = null;
    for (;;) {
      const res = await source.page(spec.name, part, order, got, got + PAGE - 1);
      if (res.error) return { rows, error: res.error };
      total = res.total ?? total;
      if (!spec.key && (total ?? res.rows.length) > PAGE) return { rows, error: "أكثر من 1000 سجل بدون مفتاح ترتيب مضمون" };
      rows.push(...res.rows); got += res.rows.length;
      if (!res.rows.length || (total !== null ? got >= total : res.rows.length < PAGE)) break;
    }
    if (total !== null && got !== total) return { rows, error: `تغير عدد السجلات أثناء النسخ (${got} من ${total})` };
  }
  return { rows };
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      results[index] = await fn(items[index], index);
    }
  }));
  return results;
}

async function listAll(source: BackupSource, bucket: string, prefix: string, failures: Failure[]): Promise<{ path: string; type: string }[]> {
  const { entries, error } = await source.list(bucket, prefix);
  if (error) { failures.push({ target: `${bucket}/${prefix}`, reason: error }); return []; }
  const out: { path: string; type: string }[] = [];
  for (const e of entries) {
    const path = `${prefix}/${e.name}`;
    if (e.folder) out.push(...await listAll(source, bucket, path, failures));
    else out.push({ path, type: e.type || "application/octet-stream" });
  }
  return out;
}

export async function createBackup(source: BackupSource, companyId: string, progress: (text: string) => void = () => {}): Promise<Backup> {
  const tables: Record<string, Row[]> = {}, failures: Failure[] = [];
  const specs: TableSpec[] = [{ name: "erp_companies", key: ["id"], refs: [], scope: { column: "id" } }, ...TABLES];
  let completed = 0;
  const readSpec = async (spec: TableSpec): Promise<Row[] | null> => {
    let filter: Filter = { column: spec.scope.column, values: [companyId] };
    if (spec.scope.parent) {
      if (!tables[spec.scope.parent]) {
        failures.push({ target: spec.name, reason: `تعذر لأن الجدول الأب ${spec.scope.parent} لم يُنسخ` });
        return null;
      }
      filter = { column: spec.scope.column, values: tables[spec.scope.parent].map(r => String(r.id)) };
    }
    const res = await readTable(source, spec, filter);
    if (res.error) { failures.push({ target: spec.name, reason: res.error }); return null; }
    return res.rows;
  };
  const readGroup = async (group: TableSpec[]) => {
    const results = await mapLimit(group, 8, async spec => {
      const rows = await readSpec(spec);
      completed += 1;
      progress(`الجداول: ${completed}/${specs.length} — ${spec.name}`);
      return rows;
    });
    group.forEach((spec, index) => { if (results[index]) tables[spec.name] = results[index]!; });
  };
  // Read company-scoped parent tables first, then dependent detail tables.
  await readGroup(specs.filter(spec => !spec.scope.parent));
  await readGroup(specs.filter(spec => Boolean(spec.scope.parent)));
  const files: FileEntry[] = [];
  for (const bucket of BUCKETS) {
    const found = await listAll(source, bucket, companyId, failures);
    if (bucket === UNLISTABLE) {
      const known = new Set(found.map(f => f.path));
      for (const f of referencedPaths(tables, bucket, companyId)) if (!known.has(f.path)) found.push(f);
      // A successful company-scoped RPC listing is complete. If it fails, listAll already records
      // the permission error and these row references are retained as a best-effort fallback.
    }
    for (const f of found) {
      progress(`الملفات: ${files.length + 1}`);
      const { bytes, error } = await source.download(bucket, f.path);
      if (!bytes) { failures.push({ target: `${bucket}/${f.path}`, reason: error || "تعذر التنزيل" }); continue; }
      files.push({ bucket, path: f.path, type: f.type, size: bytes.length, sha256: await sha256(bytes), base64: toBase64(bytes) });
    }
  }
  const body = { format: "zed-company-backup" as const, version: 2 as const, company_id: companyId, created_at: new Date().toISOString(), tables, files, failures, excluded: EXCLUDED };
  return { ...body, checksum: await checksumOf(body) };
}

export type Report = { valid: boolean; complete: boolean; errors: string[]; warnings: string[]; records: number; files: number };

export async function verifyBackup(input: unknown, companyId: string): Promise<Report> {
  const b = input as Backup;
  const fail = (e: string): Report => ({ valid: false, complete: false, errors: [e], warnings: [], records: 0, files: 0 });
  if (!b || b.format !== "zed-company-backup" || b.version !== 2 || !b.tables || !Array.isArray(b.files) || !Array.isArray(b.failures)) return fail("الملف ليس نسخة زد كاملة (الإصدار 2).");
  if (b.company_id !== companyId) return fail("هذه النسخة تخص شركة أخرى ولا يمكن استخدامها مع الشركة الحالية.");
  const errors: string[] = [], warnings: string[] = [];
  if (b.checksum !== await checksumOf(b)) errors.push("بصمة النسخة غير مطابقة: الملف تغير أو تلف.");
  for (const f of b.files) {
    try {
      const bytes = fromBase64(f.base64);
      if (bytes.length !== f.size || await sha256(bytes) !== f.sha256) errors.push(`ملف تالف: ${f.bucket}/${f.path}`);
    } catch { errors.push(`ملف تالف: ${f.bucket}/${f.path}`); }
    if (!f.path.startsWith(companyId + "/") || f.path.includes("..")) errors.push(`مسار ملف خارج نطاق الشركة: ${f.path}`);
  }
  const ids = new Map(Object.entries(b.tables).map(([t, rows]) => [t, new Set(rows.map(r => String(r.id)))]));
  for (const spec of TABLES) {
    const rows = b.tables[spec.name];
    if (!rows) { warnings.push(`جدول غير موجود في النسخة: ${spec.name}`); continue; }
    if (spec.key && new Set(rows.map(r => stable(spec.key!.map(k => r[k])))).size !== rows.length) errors.push(`سجلات مكررة في ${spec.name}`);
    if (spec.scope.column === "company_id" && rows.some(r => r.company_id !== companyId)) errors.push(`سجلات لشركة أخرى في ${spec.name}`);
    if (spec.scope.column === "platform_company_id" && rows.some(r => r.platform_company_id !== companyId)) errors.push(`سجلات لشركة أخرى في ${spec.name}`);
    if (spec.scope.parent && rows.some(r => !ids.get(spec.scope.parent!)?.has(String(r[spec.scope.column])))) errors.push(`سجلات بلا أب في ${spec.name}`);
    for (const ref of spec.refs) {
      const parent = ids.get(ref.table);
      const orphans = parent ? rows.filter(r => r[ref.column] != null && !parent.has(String(r[ref.column]))).length : 0;
      if (orphans) warnings.push(`${spec.name}.${ref.column}: ${orphans} سجل يشير إلى سجل غير موجود في النسخة`);
    }
  }
  for (const f of b.failures) warnings.push(`تعذر نسخ ${f.target}: ${f.reason}`);
  return { valid: !errors.length, complete: !errors.length && !warnings.length, errors, warnings,
    records: Object.values(b.tables).reduce((n, r) => n + r.length, 0), files: b.files.length };
}

export type Plan = { table: string; inBackup: number; missing: number; identical: number; conflicts: number; onlyCurrent: number; error?: string };

/** Read-only dry run: compares the backup with current data. It never writes. */
export async function simulateRestore(source: BackupSource, b: Backup, companyId: string): Promise<Plan[]> {
  const report = await verifyBackup(b, companyId);
  if (!report.valid) throw new Error(report.errors[0]);
  const current = await createBackup({ ...source, list: async () => ({ entries: [] }) }, companyId);
  return TABLES.map(spec => {
    const saved = b.tables[spec.name], now = current.tables[spec.name];
    if (!saved) return { table: spec.name, inBackup: 0, missing: 0, identical: 0, conflicts: 0, onlyCurrent: now?.length ?? 0, error: "الجدول غير موجود في النسخة" };
    const base = { table: spec.name, inBackup: saved.length, missing: 0, identical: 0, conflicts: 0, onlyCurrent: 0 };
    if (!now) return { ...base, error: "تعذر قراءة البيانات الحالية" };
    const keyOf = (r: Row) => stable(spec.key ? spec.key.map(k => r[k]) : r);
    const index = new Map(now.map(r => [keyOf(r), stable(r)]));
    for (const row of saved) {
      const found = index.get(keyOf(row));
      if (found === undefined) base.missing++; else if (found === stable(row)) base.identical++; else base.conflicts++;
      index.delete(keyOf(row));
    }
    base.onlyCurrent = index.size;
    return base;
  });
}
