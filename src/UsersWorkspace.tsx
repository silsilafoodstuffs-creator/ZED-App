import { useEffect, useMemo, useRef, useState } from "react";
import ExcelJS from "exceljs";
import { Users, UserRoundCog, Tags, ShieldCheck, KeyRound, Search, Download, RefreshCw, LockKeyhole, Database, Pencil, Power, Plus, Save, X, UserRound, Building2, ClipboardCheck, Check, Ban, GitBranch } from "lucide-react";
import { supabase } from "./supabase";
import "./UsersWorkspace.css";
import EditDrawer from "./EditDrawer";

type UserRow = {
  id: string; auth_user_id: string | null; user_code: string; name_ar: string; name_en?: string; username_short?: string | null; login_username?: string | null; is_active: boolean;
  user_type_id: string | null; classification_id: string | null; primary_activity_code: string | null;
  employee_id: string | null; parent_user_id?: string | null; allowed_activity_codes?: string[]; cashbox_id?: string | null; has_sub_warehouse?: boolean; image_data?: string | null;
};
type TypeRow = { id: string; type_code: number; type_code_display: string; name_ar: string; description: string; image_data?: string | null; is_active: boolean; show_at_login?: boolean };
type ClassRow = { id: string; classification_code_display: string; name_ar: string; name_en?: string | null; user_type_id: string; is_active: boolean; show_in_app?: boolean };
type TemplateRow = { id: string; template_code_display: string; name_ar: string; image_data?: string | null; is_active: boolean };
type MasterEditor = { kind: "types" | "classes" | "templates"; row: TypeRow | ClassRow | TemplateRow; name: string; nameEn: string; description: string; originalName: string; originalNameEn: string; originalDescription: string };
type Member = { user_id: string; member_role: string; is_active: boolean };
type Profile = { user_id: string; display_name: string; job_title: string | null; branch_id: string | null; permission_template_id: string | null };
type Employee = { id: string; employee_code: string; full_name: string; branch_id: string | null; job_title: string | null; department_name: string | null; administration_id: string | null; department_id: string | null; job_id: string | null; is_active: boolean };
type Branch = { id: string; branch_code: string; branch_name: string; is_active: boolean };
type Cashbox = { id: string; cashbox_code: string; cashbox_name: string; branch_id: string | null; is_active: boolean };
type OrgUnit = { id: string; name_ar: string };
type ActivityOption = { code: string; name: string; is_active?: boolean; show_in_app?: boolean };
type AccessItem = { id: string; label: string; subtitle?: string; branch_id?: string; warehouse_id?: string; is_default?: boolean };
type Rule = { id: string; template_id: string; menu_name: string; submenu_name: string; page_name: string; can_access: boolean; can_add: boolean; can_save: boolean; can_edit: boolean; can_delete: boolean; can_refresh: boolean; can_preview: boolean; can_print: boolean; can_import_excel: boolean; can_export_excel: boolean; can_print_pdf: boolean; show_in_quick_tasks: boolean };
type Matrix = Omit<Rule, "template_id"> & { user_id: string };
type PermissionField = "can_access" | "can_add" | "can_save" | "can_edit" | "can_delete" | "can_refresh" | "can_preview" | "can_print" | "can_import_excel" | "can_export_excel" | "can_print_pdf" | "show_in_quick_tasks";
type RegistrationRequest = { id: string; auth_user_id: string; request_kind: "new_activity" | "join_activity"; request_name: string; requester_email: string; requester_phone: string; requested_activity_code: string | null; requested_activity_name: string | null; requested_user_type_name: string; owner_user_id: string | null; status: "pending_owner" | "pending_admin" | "approved" | "rejected"; created_at: string; owner_approved_at: string | null; admin_approved_at: string | null };
type Tab = "types" | "users" | "classes" | "templates" | "permissions" | "registration" | "hierarchy";
type UserForm = { user_code: string; name_ar: string; login_email: string; name_en: string; username_short: string; user_type_id: string; classification_id: string; employee_id: string; cashbox_id: string; has_sub_warehouse: boolean; image_data: string; permission_template_id: string; member_role: string; member_active: boolean; is_active: boolean };

const tabs: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: "types", label: "أنواع المستخدمين", icon: UserRoundCog },
  { id: "users", label: "المستخدمين", icon: Users },
  { id: "hierarchy", label: "التسلسل والأنشطة", icon: GitBranch },
  { id: "classes", label: "تصنيفات المستخدمين", icon: Tags },
  { id: "templates", label: "قوالب صلاحيات المستخدمين", icon: ShieldCheck },
  { id: "permissions", label: "صلاحيات المستخدمين", icon: KeyRound },
  { id: "registration", label: "طلبات التسجيل", icon: ClipboardCheck }
];
const roleNames: Record<string, string> = { owner: "مالك المنشأة", admin: "مدير النظام", accountant: "محاسب", manager: "مدير", operator: "مشغّل", viewer: "مشاهدة فقط" };
const permissionLabels: [PermissionField, string][] = [
  ["can_access", "دخول"], ["can_add", "إضافة"], ["can_save", "حفظ"], ["can_edit", "تعديل"], ["can_delete", "حذف"],
  ["can_refresh", "تحديث"], ["can_preview", "معاينة"], ["can_print", "طباعة"], ["can_import_excel", "استيراد Excel"],
  ["can_export_excel", "تصدير Excel"], ["can_print_pdf", "PDF"], ["show_in_quick_tasks", "مهام سريعة"]
];
const emptyForm: UserForm = { user_code: "", name_ar: "", login_email: "", name_en: "", username_short: "", user_type_id: "", classification_id: "", employee_id: "", cashbox_id: "", has_sub_warehouse: false, image_data: "", permission_template_id: "", member_role: "viewer", member_active: true, is_active: true };

export default function UsersWorkspace({ initialTab = "users", managementMode = false }: { initialTab?: Tab; managementMode?: boolean }) {
  const companyId = sessionStorage.getItem("zed-company-id") || "";
  const [tab, setTab] = useState<Tab>(initialTab);
  const [classTypeFilter, setClassTypeFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [partial, setPartial] = useState("");
  const [message, setMessage] = useState("");
  const [updated, setUpdated] = useState("");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [types, setTypes] = useState<TypeRow[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [matrix, setMatrix] = useState<Matrix[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [cashboxes, setCashboxes] = useState<Cashbox[]>([]);
  const [departments, setDepartments] = useState<OrgUnit[]>([]);
  const [jobs, setJobs] = useState<OrgUnit[]>([]);
  const [activityOptions, setActivityOptions] = useState<ActivityOption[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [masterBusy, setMasterBusy] = useState(false);
  const [masterEditor, setMasterEditor] = useState<MasterEditor | null>(null);
  const [bulkTemplateId, setBulkTemplateId] = useState("");
  const [bulkTargetIds, setBulkTargetIds] = useState<string[]>([]);
  const [bulkApplying, setBulkApplying] = useState(false);
  const [hierarchyDrafts, setHierarchyDrafts] = useState<Record<string, { parent_user_id: string; primary_activity_code: string; allowed_activity_codes: string[] }>>({});
  const [hierarchyViewMode, setHierarchyViewMode] = useState<"tree" | "table">("tree");
  const [expandedHierarchyNodes, setExpandedHierarchyNodes] = useState<Record<string, boolean>>({});
  const [accessEditor, setAccessEditor] = useState<{ userId: string; userName: string; kind: "branch" | "project"; items: AccessItem[]; selected: string[]; defaultKey: string; initialSelected: string[]; initialDefaultKey: string } | null>(null);
  const [accessUnsavedConfirmOpen,setAccessUnsavedConfirmOpen]=useState(false);
  const [selected, setSelected] = useState<UserRow | null>(null);
  const [form, setForm] = useState<UserForm>(emptyForm);
  const [editorOpen, setEditorOpen] = useState(false);
  const [formSnapshot,setFormSnapshot]=useState("");
  const [unsavedConfirmOpen,setUnsavedConfirmOpen]=useState(false);
  const [editingEnabled, setEditingEnabled] = useState(false);
  const [isNew, setIsNew] = useState(false);
  const [permissionColumnFilters, setPermissionColumnFilters] = useState<Record<string, string>>({});
  const [savingPermissionId, setSavingPermissionId] = useState("");
  const [discountUserId,setDiscountUserId]=useState("");
  const [discountItem,setDiscountItem]=useState("0");
  const [discountInvoice,setDiscountInvoice]=useState("0");
  const [discountMonthly,setDiscountMonthly]=useState("0");
  const [savingDiscount,setSavingDiscount]=useState(false);
  const [loginDomain,setLoginDomain]=useState("Silsila.com");
  const [childNameAr,setChildNameAr]=useState("");
  const [childLoginAlias,setChildNameEn]=useState("");
  const [childPassword,setChildPassword]=useState("");
  const [childPasswordConfirm,setChildPasswordConfirm]=useState("");
  const [childPermissionKeys,setChildPermissionKeys]=useState<string[]>([]);
  const [childPermissionOpen,setChildPermissionOpen]=useState(false);
  const [creatingChild,setCreatingChild]=useState(false);
  const [registrationRequests,setRegistrationRequests]=useState<RegistrationRequest[]>([]);
  const [requestBusyId,setRequestBusyId]=useState("");
  const currentUserId=sessionStorage.getItem("zed-user-id")||"";
  const isPlatformAdmin=sessionStorage.getItem("zed-is-platform-admin")==="true";

  const load = async () => {
    if (!supabase || !companyId) {
      setError("سجّل الدخول إلى المنشأة لعرض وإدارة سجلات المستخدمين الفعلية.");
      return;
    }
    setLoading(true);
    setError("");
    setPartial("");
    try {
      const { data: usernamePolicy } = await supabase.from("erp_program_policies").select("policy_value").eq("company_id", companyId).eq("policy_key", "code_policy.primary_username").maybeSingle();
      try { const cfg = JSON.parse(String(usernamePolicy?.policy_value || "{}")); if (typeof cfg.domain === "string" && /^[A-Za-z0-9.-]+$/.test(cfg.domain)) setLoginDomain(cfg.domain); } catch { /* retain safe default */ }
      const requests = await Promise.all([
        supabase.from("erp_users").select("id,auth_user_id,user_code,name_ar,name_en,username_short,login_username,is_active,user_type_id,classification_id,primary_activity_code,employee_id,parent_user_id,allowed_activity_codes,cashbox_id,has_sub_warehouse,image_data").eq("company_id", companyId).order("user_code"),
        supabase.from("erp_user_types").select("id,type_code,type_code_display,name_ar,description,image_data,is_active,show_at_login").eq("company_id", companyId).order("type_code"),
        supabase.from("erp_user_classifications").select("id,classification_code_display,name_ar,name_en,user_type_id,is_active,show_in_app").eq("company_id", companyId).order("classification_code"),
        supabase.from("erp_permission_templates").select("id,template_code_display,name_ar,image_data,is_active").eq("company_id", companyId).order("template_code"),
        supabase.from("erp_company_members").select("user_id,member_role,is_active").eq("company_id", companyId),
        supabase.from("erp_company_member_profiles").select("user_id,display_name,job_title,branch_id,permission_template_id").eq("company_id", companyId),
        supabase.from("erp_permission_template_rules").select("id,template_id,menu_name,submenu_name,page_name,can_access,can_add,can_save,can_edit,can_delete,can_refresh,can_preview,can_print,can_import_excel,can_export_excel,can_print_pdf,show_in_quick_tasks").eq("company_id", companyId).order("menu_name"),
        supabase.from("erp_user_permission_matrix").select("id,user_id,menu_name,submenu_name,page_name,can_access,can_add,can_save,can_edit,can_delete,can_refresh,can_preview,can_print,can_import_excel,can_export_excel,can_print_pdf,show_in_quick_tasks").eq("company_id", companyId).order("menu_name"),
        supabase.from("erp_employees").select("id,employee_code,full_name,branch_id,job_title,department_name,administration_id,department_id,job_id,is_active").eq("company_id", companyId).eq("is_active", true).order("employee_code"),
        supabase.from("erp_branches").select("id,branch_code,branch_name,is_active").eq("company_id", companyId).eq("is_active", true).order("branch_code"),
        supabase.from("erp_cashboxes").select("id,cashbox_code,cashbox_name,branch_id,is_active").eq("company_id", companyId).eq("is_active", true).order("cashbox_code"),
        supabase.from("erp_hr_departments").select("id,name_ar,parent_id").eq("company_id", companyId).eq("is_active", true).order("department_code"),
        supabase.from("erp_hr_jobs").select("id,name_ar").eq("company_id", companyId).eq("is_active", true).order("job_code"),
        supabase.from("erp_registration_requests").select("id,auth_user_id,request_kind,request_name,requester_email,requester_phone,requested_activity_code,requested_activity_name,requested_user_type_name,owner_user_id,status,created_at,owner_approved_at,admin_approved_at").order("created_at", { ascending: false }),
        supabase.from("activity_types").select("code,name,is_active,show_in_app").eq("is_active", true).eq("show_in_app", true).order("code")
      ] as const);
      const labels = ["المستخدمون", "أنواع المستخدمين", "التصنيفات", "قوالب الصلاحيات", "العضويات", "ملفات الأعضاء", "قواعد القوالب", "مصفوفة الصلاحيات", "الموظفون", "الفروع", "الخزن", "الإدارات والأقسام", "الوظائف", "طلبات التسجيل", "الأنشطة"];
      const failures = requests.map((r, i) => r.error ? labels[i] + ": " + r.error.message : "").filter(Boolean);
      setUsers((requests[0].data || []) as UserRow[]);
      const discountMembers=(requests[0].data||[] as any[]).filter((u:any)=>u.auth_user_id);if(!discountUserId&&discountMembers.length)setDiscountUserId(discountMembers[0].auth_user_id);
      setTypes((requests[1].data || []) as TypeRow[]);
      setClasses((requests[2].data || []) as ClassRow[]);
      setTemplates((requests[3].data || []) as TemplateRow[]);
      setMembers((requests[4].data || []) as Member[]);
      setProfiles((requests[5].data || []) as Profile[]);
      setRules((requests[6].data || []) as Rule[]);
      setMatrix((requests[7].data || []) as Matrix[]);
      setEmployees((requests[8].data || []) as Employee[]);
      setBranches((requests[9].data || []) as Branch[]);
      setCashboxes((requests[10].data || []) as Cashbox[]);
      setDepartments((requests[11].data || []) as OrgUnit[]);
      setJobs((requests[12].data || []) as OrgUnit[]);
      setRegistrationRequests((requests[13].data || []) as RegistrationRequest[]);
      setActivityOptions((requests[14].data || []) as ActivityOption[]);
      if (failures.length === labels.length) setError("تعذر قراءة سجلات المستخدمين. تحقق من عضوية المنشأة وسياسات الوصول.");
      else if (failures.length) setPartial("تعذر تحميل بعض البيانات المرتبطة: " + failures.join(" · "));
      setUpdated(new Date().toLocaleString("ar-EG"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر تحميل بيانات المستخدمين.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [companyId]);

  const typeMap = useMemo(() => new Map(types.map(x => [x.id, x.name_ar])), [types]);
  const classMap = useMemo(() => new Map(classes.map(x => [x.id, x.name_ar])), [classes]);
  const memberMap = useMemo(() => new Map(members.map(x => [x.user_id, x])), [members]);
  const profileMap = useMemo(() => new Map(profiles.map(x => [x.user_id, x])), [profiles]);
  const employeeMap = useMemo(() => new Map(employees.map(x => [x.id, x])), [employees]);
  const branchMap = useMemo(() => new Map(branches.map(x => [x.id, x.branch_name])), [branches]);
  const cashboxMap = useMemo(() => new Map(cashboxes.map(x => [x.id, x.cashbox_name])), [cashboxes]);
  const departmentMap = useMemo(() => new Map(departments.map(x => [x.id, x.name_ar])), [departments]);
  const jobMap = useMemo(() => new Map(jobs.map(x => [x.id, x.name_ar])), [jobs]);

  const filteredUsers = users.filter(x => [x.user_code, x.name_ar, typeMap.get(x.user_type_id || "") || "", classMap.get(x.classification_id || "") || "", x.primary_activity_code || "", employeeMap.get(x.employee_id || "")?.full_name || ""].join(" ").toLowerCase().includes(query.toLowerCase()));
  const filteredTypes = types.filter(x => (x.type_code_display + " " + x.name_ar + " " + x.description).toLowerCase().includes(query.toLowerCase()));
  const filteredClasses = classes.filter(x => (classTypeFilter === "all" || x.user_type_id === classTypeFilter) && (x.classification_code_display + " " + x.name_ar + " " + (x.name_en || "") + " " + (typeMap.get(x.user_type_id) || "")).toLowerCase().includes(query.toLowerCase()));
  const filteredTemplates = templates.filter(x => (x.template_code_display + " " + x.name_ar).toLowerCase().includes(query.toLowerCase()));
  const filteredMatrix = matrix.filter(x => (x.menu_name + " " + x.submenu_name + " " + x.page_name + " " + (users.find(u => u.id === x.user_id || u.auth_user_id === x.user_id)?.name_ar || "")).toLowerCase().includes(query.toLowerCase()));
  const hierarchyTreeRows: Array<{ row: UserRow; depth: number; hasChildren: boolean }> = [];
  const hierarchyVisibleIds = new Set(filteredUsers.map(row => row.id));
  const hierarchyVisited = new Set<string>();
  const visitHierarchyNode = (row: UserRow, depth: number) => {
    if (hierarchyVisited.has(row.id)) return;
    hierarchyVisited.add(row.id);
    const children = filteredUsers.filter(child => child.parent_user_id === row.id);
    hierarchyTreeRows.push({ row, depth, hasChildren: children.length > 0 });
    if (expandedHierarchyNodes[row.id] !== false) children.forEach(child => visitHierarchyNode(child, depth + 1));
  };
  filteredUsers.filter(row => !row.parent_user_id || !hierarchyVisibleIds.has(row.parent_user_id)).forEach(row => visitHierarchyNode(row, 0));
  filteredUsers.forEach(row => { if (!hierarchyVisited.has(row.id)) visitHierarchyNode(row, 0); });
  const hierarchyDisplayRows = hierarchyViewMode === "tree"
    ? hierarchyTreeRows
    : filteredUsers.map(row => ({ row, depth: 0, hasChildren: filteredUsers.some(child => child.parent_user_id === row.id) }));

  const selectedUserPermissionRows = selected ? matrix.filter(row => row.user_id === selected.id || row.user_id === selected.auth_user_id) : [];
  const filteredSelectedPermissionRows = selectedUserPermissionRows.filter(row => {
    const textMatches = [
      ["menu_name", row.menu_name], ["submenu_name", row.submenu_name], ["page_name", row.page_name]
    ].every(([key, value]) => !permissionColumnFilters[key as string] || String(value || "").toLowerCase().includes(permissionColumnFilters[key as string].toLowerCase()));
    const permissionMatches = permissionLabels.every(([key]) => {
      const filter = permissionColumnFilters[String(key)];
      return !filter || (filter === "enabled" ? Boolean(row[key]) : !Boolean(row[key]));
    });
    return textMatches && permissionMatches;
  });
  const saveMatrixPermission = async (row: Matrix, key: PermissionField, value: boolean) => {
    if (!supabase || !companyId || !row.id) return;
    setSavingPermissionId(row.id + ":" + String(key));
    setMessage("");
    try {
      const patch: Record<string, boolean | string> = { [key]: value, updated_at: new Date().toISOString() };
      if (key === "can_access" && !value) {
        for (const [field] of permissionLabels) if (field !== "can_access") patch[field] = false;
      } else if (key !== "can_access" && value) {
        patch.can_access = true;
      }
      const { data, error } = await supabase.from("erp_user_permission_matrix")
        .update(patch)
        .eq("id", row.id).eq("company_id", companyId)
        .select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("لم يتم حفظ الصلاحية؛ تحقق من صلاحيات الوصول.");
      setMatrix(current => current.map(item => item.id === row.id ? { ...item, ...patch } : item));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "تعذر حفظ الصلاحية.");
    } finally {
      setSavingPermissionId("");
    }
  };

  const addUserPermissionScreens = async (addAll = false) => {
    if (!supabase || !companyId || !selected) return;
    const existingKeys = new Set(matrix.filter(row => row.user_id === selected.id).map(row => [row.menu_name, row.submenu_name || "", row.page_name].join("|")));
    const uniqueRules = new Map<string, Rule>();
    for (const rule of rules) {
      const key = [rule.menu_name, rule.submenu_name || "", rule.page_name].join("|");
      if (!existingKeys.has(key) && !uniqueRules.has(key)) uniqueRules.set(key, rule);
    }
    const candidates = [...uniqueRules.values()];
    if (!candidates.length) { setMessage("لا توجد شاشات ناقصة في القوالب المحفوظة لإضافتها لهذا المستخدم."); return; }
    let chosen = candidates;
    if (!addAll) {
      const answer = window.prompt("اختر رقم الشاشة المطلوب إضافتها إلى المستخدم «" + selected.name_ar + "»:\n" + candidates.map((rule,index)=>(index+1)+". "+[rule.menu_name,rule.submenu_name,rule.page_name].filter(Boolean).join(" › ")).join("\n"));
      if (answer === null) return;
      const index = Number(answer) - 1;
      if (!Number.isInteger(index) || !candidates[index]) { setError("رقم الشاشة غير صحيح."); return; }
      chosen = [candidates[index]];
    } else if (!window.confirm("سيتم إضافة " + candidates.length + " شاشة بصلاحيات معطلة افتراضيًا. هل تريد المتابعة؟")) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const payload = chosen.map(rule => ({
        company_id: companyId, user_id: selected.id, menu_name: rule.menu_name,
        submenu_name: rule.submenu_name || "", page_name: rule.page_name,
        can_access: false, can_add: false, can_save: false, can_edit: false, can_delete: false,
        can_refresh: false, can_preview: false, can_print: false, can_import_excel: false,
        can_export_excel: false, can_print_pdf: false, show_in_quick_tasks: false
      }));
      const { data, error } = await supabase.from("erp_user_permission_matrix").insert(payload).select("*");
      if (error) throw error;
      setMatrix(current => [...current, ...((data || []) as Matrix[])]);
      setMessage("تمت إضافة " + (data || []).length + " شاشة إلى مصفوفة المستخدم بصلاحيات معطلة.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذرت إضافة الشاشات إلى المستخدم."); }
    finally { setSaving(false); }
  };

  const nextUserCode = (typeId: string) => {
    const selectedType = types.find(x => x.id === typeId);
    if (!selectedType) return "";
    const prefix = "Usr" + String(selectedType.type_code).padStart(2, "0");
    const max = users.reduce((value, row) => {
      if (!row.user_code.startsWith(prefix)) return value;
      const suffix = Number(row.user_code.slice(prefix.length));
      return Number.isFinite(suffix) ? Math.max(value, suffix) : value;
    }, 0);
    return prefix + String(max + 1).padStart(5, "0");
  };

  const openNew = () => {
    setSelected(null);
    setForm({ ...emptyForm });
    setFormSnapshot(JSON.stringify({ ...emptyForm }));
    setUnsavedConfirmOpen(false);
    setIsNew(true);
    setEditingEnabled(true);
    setEditorOpen(true);
    setMessage("");
  };
  const openEdit = (row: UserRow) => {
    setSelected(row);
    setChildNameAr(""); setChildNameEn(""); setChildPassword(""); setChildPasswordConfirm(""); setChildPermissionOpen(false);
    setChildPermissionKeys(matrix.filter(rule=>(rule.user_id===row.id||rule.user_id===row.auth_user_id)&&rule.can_access).map(rule=>[rule.menu_name,rule.submenu_name||"",rule.page_name].join("|")));
    const nextForm:UserForm={
      user_code: row.user_code,
      name_ar: row.name_ar,
      login_email: "",
      name_en: row.name_en || "",
      username_short: row.username_short || "",
      user_type_id: row.user_type_id || "",
      classification_id: row.classification_id || "",
      employee_id: row.employee_id || "",
      cashbox_id: row.cashbox_id || "",
      has_sub_warehouse: row.has_sub_warehouse === true,
      image_data: row.image_data || "",
      permission_template_id: profileMap.get(row.auth_user_id || "")?.permission_template_id || "",
      member_role: memberMap.get(row.auth_user_id || "")?.member_role || "viewer",
      member_active: memberMap.get(row.auth_user_id || "")?.is_active !== false,
      is_active: row.is_active
    };setForm(nextForm);setFormSnapshot(JSON.stringify(nextForm));setUnsavedConfirmOpen(false);
    setIsNew(false);
    setEditingEnabled(false);
    setEditorOpen(true);
    setPermissionColumnFilters({});
    setPermissionColumnFilters({});
    setMessage("");
  };
  const closeEditorNow = () => { setUnsavedConfirmOpen(false); setEditorOpen(false); setSelected(null); setEditingEnabled(false); setIsNew(false); };
  const closeEditor = () => {
    if (editingEnabled && JSON.stringify(form)!==formSnapshot) { setUnsavedConfirmOpen(true); return; }
    closeEditorNow();
  };
  const closeAccessEditorNow=()=>{setAccessUnsavedConfirmOpen(false);setAccessEditor(null);};
  const requestCloseAccessEditor=()=>{if(saving)return;if(accessEditor&&(JSON.stringify(accessEditor.selected)!==JSON.stringify(accessEditor.initialSelected)||accessEditor.defaultKey!==accessEditor.initialDefaultKey)){setAccessUnsavedConfirmOpen(true);return;}closeAccessEditorNow();};
  useEffect(()=>{if(!editorOpen&&!accessEditor)return;const onKeyDown=(event:KeyboardEvent)=>{if(event.key!=="Escape")return;event.preventDefault();if(accessEditor){if(accessUnsavedConfirmOpen)setAccessUnsavedConfirmOpen(false);else requestCloseAccessEditor();return;}if(unsavedConfirmOpen)setUnsavedConfirmOpen(false);else closeEditor();};window.addEventListener("keydown",onKeyDown);return()=>window.removeEventListener("keydown",onKeyDown);},[editorOpen,unsavedConfirmOpen,editingEnabled,form,formSnapshot,accessEditor,accessUnsavedConfirmOpen,saving]);
  const updateForm = (key: keyof UserForm, value: string | boolean) => {
    setForm(current => {
      const next = { ...current, [key]: value };
      if (key === "user_type_id" && next.classification_id && !classes.some(c => c.id === next.classification_id && c.user_type_id === value)) next.classification_id = "";
      if (key === "user_type_id" && isNew) next.user_code = nextUserCode(String(value));
      return next;
    });
  };

  const deactivateUser = async (row: UserRow) => {
    if (!supabase || !companyId) { setMessage("يلزم تسجيل الدخول إلى المنشأة."); return; }
    if (!window.confirm("سيتم إيقاف المستخدم وإخفاؤه من الاستخدام دون حذف سجل الحركات أو فك ارتباطات المصادقة. هل تريد المتابعة؟")) return;
    setSaving(true);
    setMessage("");
    try {
      const { data, error } = await supabase.from("erp_users")
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq("id", row.id).eq("company_id", companyId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("لم يتم إيقاف المستخدم؛ تحقق من صلاحيات الإدارة.");
      setUsers(current => current.map(item => item.id === row.id ? { ...item, is_active: false } : item));
      setMessage("تم إيقاف المستخدم مع الاحتفاظ بسجله وارتباطاته.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "تعذر إيقاف المستخدم.");
    } finally { setSaving(false); }
  };

  // Apply a newly selected permission template to the ERP user matrix.
  // Keep the user's existing custom matrix untouched when the assigned template did not change.
  const applyPermissionTemplateToUser = async (userId: string, templateId: string) => {
    if (!supabase || !companyId) throw new Error("يلزم الاتصال بقاعدة البيانات.");
    const { data: source, error: sourceError } = await supabase
      .from("erp_permission_template_rules")
      .select("menu_name,submenu_name,page_name,can_access,can_add,can_save,can_edit,can_delete,can_refresh,can_preview,can_print,can_import_excel,can_export_excel,can_print_pdf,show_in_quick_tasks")
      .eq("company_id", companyId)
      .eq("template_id", templateId);
    if (sourceError) throw sourceError;
    const templateRules = (source || []) as Array<Record<string, any>>;
    if (!templateRules.length) throw new Error("القالب المحدد لا يحتوي على قواعد محفوظة؛ لم يتم استبدال صلاحيات المستخدم الحالية.");

    const payload = templateRules.map(rule => ({
      company_id: companyId,
      user_id: userId,
      menu_name: rule.menu_name,
      submenu_name: rule.submenu_name || "",
      page_name: rule.page_name,
      can_access: rule.can_access === true || ["can_add","can_save","can_edit","can_delete","can_refresh","can_preview","can_print","can_import_excel","can_export_excel","can_print_pdf","show_in_quick_tasks"].some(field => rule[field] === true),
      can_add: rule.can_add === true,
      can_save: rule.can_save === true,
      can_edit: rule.can_edit === true,
      can_delete: rule.can_delete === true,
      can_refresh: rule.can_refresh === true,
      can_preview: rule.can_preview === true,
      can_print: rule.can_print === true,
      can_import_excel: rule.can_import_excel === true,
      can_export_excel: rule.can_export_excel === true,
      can_print_pdf: rule.can_print_pdf === true,
      show_in_quick_tasks: rule.show_in_quick_tasks === true,
      updated_at: new Date().toISOString()
    }));
    const { error: upsertError } = await supabase
      .from("erp_user_permission_matrix")
      .upsert(payload, { onConflict: "user_id,menu_name,submenu_name,page_name" });
    if (upsertError) throw upsertError;

    const sourceKeys = new Set(templateRules.map(rule =>
      [rule.menu_name, rule.submenu_name || "", rule.page_name].join("|")
    ));
    const { data: existing, error: existingError } = await supabase
      .from("erp_user_permission_matrix")
      .select("id,menu_name,submenu_name,page_name")
      .eq("company_id", companyId)
      .eq("user_id", userId);
    if (existingError) throw existingError;
    for (const row of existing || []) {
      const key = [row.menu_name, row.submenu_name || "", row.page_name].join("|");
      if (!sourceKeys.has(key)) {
        const { error: deleteError } = await supabase
          .from("erp_user_permission_matrix")
          .delete()
          .eq("company_id", companyId)
          .eq("user_id", userId)
          .eq("id", row.id);
        if (deleteError) throw deleteError;
      }
    }
  };

  const userTypeRequiresEmployee = (typeId: string) => {
    const type = types.find(item => item.id === typeId);
    const label = (type?.name_ar || "").toLowerCase().replace(/\s+/g, "");
    const externalTypes = ["مورد", "عميل", "شركة شحن", "supplier", "customer", "shippingcompany"];
    return !externalTypes.some(name => label.includes(name));
  };

  const applyTemplateToSelectedUsers = async () => {
    if (!supabase || !companyId || !bulkTemplateId || !bulkTargetIds.length) {
      setError("اختر قالب صلاحيات ومستخدمًا واحدًا على الأقل.");
      return;
    }
    const template = templates.find(item => item.id === bulkTemplateId);
    if (!template) { setError("قالب الصلاحيات المحدد غير موجود."); return; }
    if (!window.confirm("سيتم استبدال مصفوفة الصلاحيات الحالية للمستخدمين المحددين بقواعد قالب «" + template.name_ar + "». هل تريد المتابعة؟")) return;
    setBulkApplying(true); setError(""); setMessage("");
    let applied = 0;
    try {
      for (const userId of bulkTargetIds) {
        await applyPermissionTemplateToUser(userId, bulkTemplateId);
        applied++;
      }
      await load();
      setMessage("تم تطبيق قالب «" + template.name_ar + "» على " + applied + " مستخدم بنجاح.");
    } catch (e) {
      await load();
      setError("تم تطبيق القالب على " + applied + " مستخدم قبل توقف العملية: " + (e instanceof Error ? e.message : "تعذر تطبيق القالب."));
    } finally { setBulkApplying(false); }
  };

  const saveUser = async () => {
    if (!supabase || !companyId) { setMessage("يلزم تسجيل الدخول إلى المنشأة للحفظ."); return; }
    if (!form.name_ar.trim() || !form.user_type_id) { setMessage("أدخل اسم المستخدم واختر نوع المستخدم."); return; }
    if (form.classification_id && !classes.some(c => c.id === form.classification_id && c.user_type_id === form.user_type_id)) { setMessage("التصنيف المختار لا يتبع نوع المستخدم المحدد."); return; }
    if (userTypeRequiresEmployee(form.user_type_id) && !form.employee_id) { setMessage("هذا النوع من المستخدمين يجب ربطه بملف موظف نشط قبل الحفظ."); return; }
    if (form.name_en.trim() && !/^[A-Za-z][A-Za-z0-9._ -]*$/.test(form.name_en.trim())) { setMessage("المسمى الإنجليزي يجب أن يبدأ بحرف إنجليزي ويحتوي على حروف أو أرقام أو نقطة أو شرطة فقط."); return; }
    if (!selected?.parent_user_id && (!form.name_en.trim() || !form.username_short.trim())) { setMessage("أدخل المسمى الإنجليزي والمختصر الإنجليزي للمستخدم الرئيسي."); return; }
    if (!selected?.parent_user_id && !/^[A-Za-z][A-Za-z0-9]*$/.test(form.username_short.trim())) { setMessage("المختصر الإنجليزي يجب أن يبدأ بحرف إنجليزي ويحتوي على حروف وأرقام فقط."); return; }
    if (!form.user_code || (isNew && users.some(u => u.user_code === form.user_code))) { setMessage("تعذر توليد كود مستخدم فريد. حدّث البيانات وحاول مرة أخرى."); return; }
    if (!window.confirm("تحذير قبل الحفظ: سيتم اعتماد التعديلات على سجل المستخدم في قاعدة بيانات المنشأة المشتركة بين سلسلة وزد. هل تريد الاستمرار؟")) return;
    setSaving(true);
    setMessage("");
    try {
      const payload = {
        user_code: form.user_code,
        name_ar: form.name_ar.trim(),
        name_en: form.name_en.trim(),
        username_short: form.username_short.trim(),
        login_username: selected?.parent_user_id ? `${form.name_en.trim().replace(/\s+/g,"")}.${users.find(u=>u.id===selected.parent_user_id)?.login_username||""}` : `${form.name_en.trim().replace(/\s+/g,"")}@${loginDomain}`,
        user_type_id: form.user_type_id,
        classification_id: form.classification_id || null,
        employee_id: form.employee_id || null,
        cashbox_id: form.cashbox_id || null,
        has_sub_warehouse: form.has_sub_warehouse,
        image_data: form.image_data || null,
        is_active: form.is_active,
        updated_at: new Date().toISOString()
      };
      if (isNew) {
        const { data, error: insertError } = await supabase.from("erp_users").insert({ ...payload, company_id: companyId }).select("id,auth_user_id,user_code,name_ar,name_en,username_short,login_username,is_active,user_type_id,classification_id,primary_activity_code,employee_id,parent_user_id,allowed_activity_codes,cashbox_id,has_sub_warehouse,image_data").single();
        if (insertError) throw insertError;
        if (!data) throw new Error("لم يتم إرجاع سجل المستخدم بعد الإضافة.");
        setUsers(current => [...current, data as UserRow].sort((a, b) => a.user_code.localeCompare(b.user_code)));
        if (form.login_email.trim()) {
          const { data: inviteResult, error: inviteError } = await supabase.functions.invoke("erp-user-invite", {
            body: { company_id: companyId, erp_user_id: data.id, email: form.login_email.trim(), display_name: form.name_ar.trim(), member_role: form.member_role }
          });
          if (inviteError) throw new Error("تم إنشاء سجل المستخدم، لكن تعذر إرسال/ربط حساب الدخول: " + inviteError.message);
          if (!inviteResult?.success) throw new Error(inviteResult?.message || "تم إنشاء السجل لكن تعذر ربط حساب الدخول.");
          const { error: invitedMembershipError } = await supabase.from("erp_company_members").upsert({
            company_id: companyId, user_id: inviteResult.auth_user_id, member_role: form.member_role, is_active: form.member_active
          }, { onConflict: "company_id,user_id" });
          if (invitedMembershipError) throw invitedMembershipError;
          if (form.permission_template_id) {
            const { error: profileError } = await supabase.from("erp_company_member_profiles").upsert({
              company_id: companyId, user_id: inviteResult.auth_user_id, display_name: form.name_ar.trim(),
              permission_template_id: form.permission_template_id, updated_at: new Date().toISOString()
            }, { onConflict: "company_id,user_id" });
            if (profileError) throw profileError;
            await applyPermissionTemplateToUser(data.id, form.permission_template_id);
          }
          setMessage(inviteResult.invited ? "تم إنشاء المستخدم وإرسال دعوة الدخول وتطبيق إعداداته." : "تم ربط المستخدم بحساب موجود وتطبيق إعداداته.");
        } else {
          if (form.permission_template_id) {
            await applyPermissionTemplateToUser(data.id, form.permission_template_id);
            setMessage("تم إنشاء سجل المستخدم وتطبيق قالب الصلاحيات على مصفوفته. يمكنك ربط حساب الدخول لاحقًا.");
          } else {
            setMessage("تم إنشاء سجل المستخدم. يمكنك ربط حساب الدخول لاحقًا بإدخال البريد الإلكتروني.");
          }
        }
      } else if (selected) {
        const { data, error: updateError } = await supabase.from("erp_users").update(payload).eq("id", selected.id).eq("company_id", companyId).select("id,auth_user_id,user_code,name_ar,name_en,username_short,login_username,is_active,user_type_id,classification_id,primary_activity_code,employee_id,parent_user_id,allowed_activity_codes,cashbox_id,has_sub_warehouse,image_data").maybeSingle();
        if (updateError) throw updateError;
        if (!data) throw new Error("لم يتم تحديث السجل. قد لا تسمح صلاحيات الوصول بالتعديل على هذا المستخدم.");
        setUsers(current => current.map(row => row.id === selected.id ? data as UserRow : row));
        if (!selected.auth_user_id && form.login_email.trim()) {
          const { data: inviteResult, error: inviteError } = await supabase.functions.invoke("erp-user-invite", {
            body: { company_id: companyId, erp_user_id: data.id, email: form.login_email.trim(), display_name: form.name_ar.trim(), member_role: form.member_role }
          });
          if (inviteError) throw new Error("تم حفظ سجل المستخدم، لكن تعذر إرسال/ربط حساب الدخول: " + inviteError.message);
          if (!inviteResult?.success) throw new Error(inviteResult?.message || "تم حفظ السجل لكن تعذر ربط حساب الدخول.");
          const { error: invitedMembershipError } = await supabase.from("erp_company_members").upsert({
            company_id: companyId, user_id: inviteResult.auth_user_id, member_role: form.member_role, is_active: form.member_active
          }, { onConflict: "company_id,user_id" });
          if (invitedMembershipError) throw invitedMembershipError;
          if (form.permission_template_id) {
            const { error: profileError } = await supabase.from("erp_company_member_profiles").upsert({
              company_id: companyId, user_id: inviteResult.auth_user_id, display_name: form.name_ar.trim(),
              permission_template_id: form.permission_template_id, updated_at: new Date().toISOString()
            }, { onConflict: "company_id,user_id" });
            if (profileError) throw profileError;
            await applyPermissionTemplateToUser(data.id, form.permission_template_id);
          }
          setMessage(inviteResult.invited ? "تم حفظ المستخدم وإرسال دعوة الدخول وتطبيق إعداداته." : "تم ربط المستخدم بحساب موجود وتطبيق إعداداته.");
        } else {
          setMessage("تم حفظ التعديلات بنجاح.");
        }
      }
      if (selected && !selected.auth_user_id && !form.login_email.trim() && form.permission_template_id) {
        await applyPermissionTemplateToUser(selected.id, form.permission_template_id);
        setMessage("تم حفظ بيانات المستخدم وتطبيق قالب الصلاحيات على مصفوفتِه الفعلية.");
      }
      if (selected?.auth_user_id) {
        const { error: membershipError } = await supabase.from("erp_company_members").upsert({ company_id: companyId, user_id: selected.auth_user_id, member_role: form.member_role, is_active: form.member_active }, { onConflict: "company_id,user_id" });
        if (membershipError) throw membershipError;
        const previousTemplateId = profileMap.get(selected.auth_user_id)?.permission_template_id || "";
        const { error: profileError } = await supabase.from("erp_company_member_profiles").upsert({ company_id: companyId, user_id: selected.auth_user_id, display_name: form.name_ar.trim(), permission_template_id: form.permission_template_id || null, updated_at: new Date().toISOString() }, { onConflict: "company_id,user_id" });
        if (profileError) throw profileError;
        if (form.permission_template_id && form.permission_template_id !== previousTemplateId) {
          await applyPermissionTemplateToUser(selected.id, form.permission_template_id);
          setMessage("تم حفظ بيانات المستخدم وتطبيق قالب الصلاحيات على مصفوفته الفعلية.");
        }
      }
      await load();
      setUnsavedConfirmOpen(false);
      setEditorOpen(false);
      setSelected(null);
      setEditingEnabled(false);
      setIsNew(false);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "تعذر حفظ بيانات المستخدم.");
    } finally {
      setSaving(false);
    }
  };

  const createSubUser = async () => {
    if(!supabase||!companyId||!selected)return;
    if(!selected.auth_user_id){setMessage("يجب ربط المستخدم الرئيسي بحساب دخول أولًا.");return;}
    if(!selected.login_username){setMessage("احفظ اسم الدخول الداخلي للمستخدم الرئيسي أولًا، ثم أنشئ المستخدم الفرعي.");return;}
    if(!childNameAr.trim()||!childLoginAlias.trim()||!(/^[A-Za-z][A-Za-z0-9._-]*$/.test(childLoginAlias.trim()))){setMessage("أدخل الاسم العربي ومعرّف الدخول الفرعي بالحروف والأرقام الإنجليزية.");return;}
    if(childPassword.length<8||childPassword!==childPasswordConfirm){setMessage("كلمة المرور يجب ألا تقل عن 8 أحرف ويجب أن تتطابق مع التأكيد.");return;}
    const parentRows=selectedUserPermissionRows.filter(r=>r.can_access);
    const allowedKeys=new Set(parentRows.map(r=>[r.menu_name,r.submenu_name||"",r.page_name].join("|")));
    if(childPermissionKeys.some(k=>!allowedKeys.has(k))){setMessage("توجد صلاحية مختارة غير مسموح بها للمستخدم الرئيسي.");return;}
    const loginUsername=childLoginAlias.trim()+"."+selected.login_username;
    if(users.some(u=>u.login_username?.toLowerCase()===loginUsername.toLowerCase())){setMessage("اسم الدخول مستخدم بالفعل داخل المنشأة.");return;}
    setCreatingChild(true);setMessage("");
    try{
      const {data:sessionData}=await supabase.auth.getSession();
      const accessToken=sessionData.session?.access_token;
      if(!accessToken)throw new Error("انتهت جلسة الدخول؛ سجّل الدخول مجددًا.");
      const response=await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/erp-user-subaccount-v2`,{
        method:"POST",
        headers:{"Content-Type":"application/json","Authorization":`Bearer ${accessToken}`,"apikey":import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY},
        body:JSON.stringify({company_id:companyId,parent_user_id:selected.id,child_name_ar:childNameAr.trim(),child_login_alias:childLoginAlias.trim(),user_code:nextUserCode(selected.user_type_id||""),login_username:loginUsername,password:childPassword,permission_keys:childPermissionKeys})
      });
      const result=await response.json();
      if(!response.ok)throw new Error(result.message||"تعذر إنشاء المستخدم الفرعي.");
      setChildNameAr("");setChildNameEn("");setChildPassword("");setChildPasswordConfirm("");setChildPermissionKeys([]);setChildPermissionOpen(false);
      setMessage("تم إنشاء المستخدم الفرعي وحساب الدخول وتطبيق الصلاحيات المسموح بها.");
      await load();
    }catch(e){
      setMessage(e instanceof Error?e.message:"تعذر إنشاء المستخدم الفرعي.");
    }finally{setCreatingChild(false);}
  };

    const addMasterRecord = async () => {
    if (!supabase || !companyId || masterBusy) return;
    setMasterBusy(true); setMessage(""); setError("");
    try {
      if (tab === "types") {
        const name = window.prompt("اسم نوع المستخدم بالعربية");
        if (!name?.trim()) return;
        const { error } = await supabase.from("erp_user_types").insert({ company_id: companyId, name_ar: name.trim(), description: "", is_active: true, show_at_login: false });
        if (error) throw error;
      } else if (tab === "classes") {
        const activeTypes = types.filter(x => x.is_active);
        if (!activeTypes.length) throw new Error("أنشئ نوع مستخدم نشطًا أولًا.");
        const filteredType = classTypeFilter === "all" ? null : activeTypes.find(x => x.id === classTypeFilter) || null;
        let type = filteredType;
        if (!type) {
          const typeChoice = window.prompt("اكتب رقم نوع المستخدم:\n" + activeTypes.map((x,i) => (i+1)+". "+x.name_ar).join("\n"));
          if (!typeChoice) return;
          type = activeTypes[Number(typeChoice)-1];
        }
        if (!type) throw new Error("اختيار نوع المستخدم غير صحيح أو النوع المحدد غير نشط.");
        const name = window.prompt("اسم التصنيف بالعربية");
        if (!name?.trim()) return;
        const nameEn = window.prompt("اسم التصنيف بالإنجليزية (اختياري)") || "";
        const { error } = await supabase.from("erp_user_classifications").insert({ company_id: companyId, user_type_id: type.id, name_ar: name.trim(), name_en: nameEn.trim() || null, is_active: true, show_in_app: true });
        if (error) throw error;
      } else if (tab === "templates") {
        const name = window.prompt("اسم قالب الصلاحيات بالعربية");
        if (!name?.trim()) return;
        const { error } = await supabase.from("erp_permission_templates").insert({ company_id: companyId, name_ar: name.trim(), is_active: true });
        if (error) throw error;
      }
      await load(); setMessage("تمت إضافة السجل وتحديث البيانات.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذرت إضافة السجل."); }
    finally { setMasterBusy(false); }
  };
  const renameMasterRecord = (kind: "types" | "classes" | "templates", row: TypeRow | ClassRow | TemplateRow) => {
    if (masterBusy) return;
    const description = kind === "types" ? (row as TypeRow).description || "" : "";
    setError(""); setMessage("");
    setMasterEditor({kind,row,name:row.name_ar,nameEn:kind==="classes"?(row as ClassRow).name_en||"": "",description,originalName:row.name_ar,originalNameEn:kind==="classes"?(row as ClassRow).name_en||"": "",originalDescription:description});
  };
  const saveMasterEditor = async (): Promise<boolean> => {
    if (!supabase || !companyId || !masterEditor || masterBusy) return false;
    const name = masterEditor.name.trim();
    if (!name) { setError("الاسم العربي مطلوب."); return false; }
    const table = masterEditor.kind === "types" ? "erp_user_types" : masterEditor.kind === "classes" ? "erp_user_classifications" : "erp_permission_templates";
    const payload: Record<string, any> = {name_ar:name,updated_at:new Date().toISOString()};
    if (masterEditor.kind === "classes") payload.name_en = masterEditor.nameEn.trim() || null;
    if (masterEditor.kind === "types") payload.description = masterEditor.description.trim().split(/\\s+/).filter(Boolean).slice(0,10).join(" ");
    setMasterBusy(true); setError(""); setMessage("");
    try {
      const {data,error} = await supabase.from(table).update(payload).eq("id",masterEditor.row.id).eq("company_id",companyId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("لم يتم تعديل السجل؛ راجع صلاحيات الوصول.");
      await load(); setMessage("تم حفظ التعديلات.");
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تعديل السجل."); return false; }
    finally { setMasterBusy(false); }
  };
  const toggleMasterActive = async (kind: "types" | "classes" | "templates", row: TypeRow | ClassRow | TemplateRow) => {
    if (!supabase || !companyId || masterBusy) return;
    const action = row.is_active ? "إيقاف" : "تفعيل";
    if (!window.confirm(`هل تريد ${action} «${row.name_ar}»؟ سيظل السجل محفوظًا دون حذف.`)) return;
    const table = kind === "types" ? "erp_user_types" : kind === "classes" ? "erp_user_classifications" : "erp_permission_templates";
    setMasterBusy(true); setError(""); setMessage("");
    try {
      const { data, error } = await supabase.from(table).update({ is_active: !row.is_active, updated_at: new Date().toISOString() }).eq("id", row.id).eq("company_id", companyId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("لم يتم تغيير الحالة؛ راجع صلاحيات الوصول.");
      await load(); setMessage(`تم ${action} السجل دون حذفه.`);
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تغيير الحالة."); }
    finally { setMasterBusy(false); }
  };
  const openUserAccessEditor = async (row: UserRow, kind: "branch" | "project") => {
    if (!supabase || !companyId || !row.id) {
      setError("تعذر تحديد سجل المستخدم لتخصيص نطاق الفروع أو المشروعات.");
      return;
    }
    setError(""); setMessage("");
    try {
      if (kind === "branch") {
        const [branchResult, warehouseResult, currentResult] = await Promise.all([
          supabase.from("erp_branches").select("id,branch_name,is_active").eq("company_id",companyId).eq("is_active",true).order("branch_code"),
          supabase.from("erp_warehouses").select("id,branch_id,warehouse_name,parent_warehouse_id,is_active").eq("company_id",companyId).eq("is_active",true).order("warehouse_name"),
          supabase.from("erp_user_branch_warehouse_access").select("branch_id,warehouse_id,is_allowed,is_default").eq("company_id",companyId).eq("user_id",row.id)
        ]);
        if (branchResult.error) throw branchResult.error;
        if (warehouseResult.error) throw warehouseResult.error;
        if (currentResult.error) throw currentResult.error;
        const branches = branchResult.data || [], warehouses = warehouseResult.data || [], current = currentResult.data || [];
        const items: AccessItem[] = [];
        for (const branch of branches) {
          for (const warehouse of warehouses.filter(w => w.branch_id === branch.id)) {
            items.push({ id: branch.id + "|" + warehouse.id, branch_id: branch.id, warehouse_id: warehouse.id, label: branch.branch_name + " / " + warehouse.warehouse_name, subtitle: warehouse.parent_warehouse_id ? "مخزن فرعي" : "مخزن رئيسي" });
          }
        }
        const selected = current.filter(x=>x.is_allowed).map(x=>x.branch_id+"|"+x.warehouse_id);
        const defaultRow = current.find(x=>x.is_default);
        const defaultKey=defaultRow ? defaultRow.branch_id+"|"+defaultRow.warehouse_id : "";setAccessEditor({ userId: row.id, userName: row.name_ar, kind, items, selected, defaultKey, initialSelected:[...selected], initialDefaultKey:defaultKey });setAccessUnsavedConfirmOpen(false);
      } else {
        const { data, error } = await supabase.rpc("erp_get_user_project_access", { p_company_id: companyId, p_user_id: row.id });
        if (error) throw error;
        const projects = (data || []) as Array<{project_id:string;project_code:string;project_name:string;project_status:string;is_allowed:boolean}>;
        const items: AccessItem[] = projects.map(p=>({id:p.project_id,label:p.project_code+" — "+p.project_name,subtitle:"الحالة: "+p.project_status}));
        const selected=projects.filter(p=>p.is_allowed).map(p=>p.project_id);setAccessEditor({ userId: row.id, userName: row.name_ar, kind, items, selected, defaultKey:"", initialSelected:[...selected], initialDefaultKey:"" });setAccessUnsavedConfirmOpen(false);
      }
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحميل نطاق المستخدم."); }
  };
  const saveUserAccessEditor = async () => {
    if (!supabase || !companyId || !accessEditor) return;
    if (accessEditor.kind === "branch" && !accessEditor.selected.length) {
      setError("اختر فرعًا ومخزنًا واحدًا على الأقل قبل الحفظ."); return;
    }
    if (accessEditor.kind === "branch" && accessEditor.defaultKey && !accessEditor.selected.includes(accessEditor.defaultKey)) {
      setError("المخزن الافتراضي يجب أن يكون ضمن المخازن المختارة."); return;
    }
    setSaving(true); setError(""); setMessage("");
    try {
      if (accessEditor.kind === "branch") {
        const assignments = accessEditor.selected.map(key => {
          const item = accessEditor.items.find(x=>x.id===key)!;
          return { branch_id: item.branch_id, warehouse_id: item.warehouse_id, is_default: key===accessEditor.defaultKey };
        });
        const { error } = await supabase.rpc("erp_replace_user_branch_warehouse_access", { p_company_id: companyId, p_user_id: accessEditor.userId, p_assignments: assignments });
        if (error) throw error;
      } else {
        const p_access = accessEditor.selected.map(id=>({project_id:id,is_allowed:true}));
        const { error } = await supabase.rpc("erp_replace_user_project_access", { p_company_id: companyId, p_user_id: accessEditor.userId, p_access });
        if (error) throw error;
      }
      setMessage(accessEditor.kind==="branch" ? "تم حفظ صلاحيات الفروع والمخازن والمخزن الافتراضي." : "تم حفظ نطاق المشروعات للمستخدم.");
      setAccessUnsavedConfirmOpen(false);setAccessEditor(null);
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حفظ نطاق المستخدم."); }
    finally { setSaving(false); }
  };
  const toggleMasterFlag = async (table: "erp_user_types" | "erp_user_classifications", row: TypeRow | ClassRow, field: "show_at_login" | "show_in_app") => {
    if (!supabase || !companyId || masterBusy) return;
    setMasterBusy(true); setError(""); setMessage("");
    try {
      const { data, error } = await supabase.from(table).update({ [field]: !Boolean((row as any)[field]), updated_at: new Date().toISOString() }).eq("id",row.id).eq("company_id",companyId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("لم يتم حفظ إعداد الظهور.");
      await load(); setMessage("تم تحديث إعداد الظهور.");
    } catch(e) { setError(e instanceof Error ? e.message : "تعذر تحديث إعداد الظهور."); }
    finally { setMasterBusy(false); }
  };
  const setUserPassword = async (row: UserRow) => {
    if (!supabase || !companyId) return;
    const password = window.prompt("أدخل كلمة المرور الجديدة (8 أحرف على الأقل). لا يتم عرض كلمة المرور الحالية.");
    if (password === null) return;
    if (password.length < 8) { setError("كلمة المرور يجب ألا تقل عن 8 أحرف."); return; }
    if (!window.confirm("سيتم تحديث كلمة مرور حساب الدخول الفعلية ومزامنة سجل ERP. هل تريد المتابعة؟")) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const { data, error } = await supabase.functions.invoke("erp-user-invite", {
        body: { action: "set_password", company_id: companyId, erp_user_id: row.id, password }
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.message || "تعذر تحديث كلمة مرور حساب الدخول.");
      setMessage("تم تحديث كلمة مرور حساب الدخول الفعلية ومزامنة سجل ERP.");
    } catch(e) { setError(e instanceof Error ? e.message : "تعذر تحديث كلمة المرور."); }
    finally { setSaving(false); }
  };
  const updateTypeImage = async (row: TypeRow, file?: File) => {
    if (!supabase || !companyId || !file) return;
    if (file.size > 2 * 1024 * 1024) { setError("حجم صورة نوع المستخدم يجب ألا يتجاوز 2 ميجابايت."); return; }
    setMasterBusy(true); setError(""); setMessage("");
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("تعذرت قراءة الصورة."));
        reader.readAsDataURL(file);
      });
      const imageData = dataUrl.split(",")[1] || "";
      if (!imageData) throw new Error("ملف الصورة غير صالح.");
      const { data, error } = await supabase.from("erp_user_types")
        .update({ image_data: imageData, updated_at: new Date().toISOString() })
        .eq("id", row.id).eq("company_id", companyId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("لم يتم حفظ صورة نوع المستخدم.");
      setTypes(current => current.map(item => item.id === row.id ? { ...item, image_data: imageData } : item));
      setMessage("تم تحديث صورة نوع المستخدم.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحديث صورة نوع المستخدم."); }
    finally { setMasterBusy(false); }
  };
  const clearTypeImage = async (row: TypeRow) => {
    if (!supabase || !companyId || masterBusy) return;
    setMasterBusy(true); setError(""); setMessage("");
    try {
      const { data, error } = await supabase.from("erp_user_types").update({ image_data: null, updated_at: new Date().toISOString() }).eq("id", row.id).eq("company_id", companyId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("لم يتم إزالة صورة نوع المستخدم.");
      setTypes(current => current.map(item => item.id === row.id ? { ...item, image_data: null } : item));
      setMessage("تمت إزالة صورة نوع المستخدم.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذرت إزالة الصورة."); }
    finally { setMasterBusy(false); }
  };
  const clearTemplateImage = async (row: TemplateRow) => {
    if (!supabase || !companyId || masterBusy) return;
    setMasterBusy(true); setError(""); setMessage("");
    try {
      const { data, error } = await supabase.from("erp_permission_templates").update({ image_data: null, updated_at: new Date().toISOString() }).eq("id", row.id).eq("company_id", companyId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("لم تتم إزالة صورة القالب.");
      setTemplates(current => current.map(item => item.id === row.id ? { ...item, image_data: null } : item));
      setMessage("تمت إزالة صورة قالب الصلاحيات.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذرت إزالة الصورة."); }
    finally { setMasterBusy(false); }
  };
  const updateTemplateImage = async (row: TemplateRow, file?: File) => {
    if (!supabase || !companyId || !file) return;
    if (file.size > 2 * 1024 * 1024) { setError("حجم صورة القالب يجب ألا يتجاوز 2 ميجابايت."); return; }
    setMasterBusy(true); setError(""); setMessage("");
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("تعذرت قراءة صورة القالب."));
        reader.readAsDataURL(file);
      });
      const imageData = dataUrl.split(",")[1] || "";
      if (!imageData) throw new Error("ملف الصورة غير صالح.");
      const { data, error } = await supabase.from("erp_permission_templates")
        .update({ image_data: imageData, updated_at: new Date().toISOString() })
        .eq("id", row.id).eq("company_id", companyId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("لم يتم حفظ صورة القالب.");
      setTemplates(current => current.map(item => item.id === row.id ? { ...item, image_data: imageData } : item));
      setMessage("تم تحديث صورة قالب الصلاحيات.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحديث صورة القالب."); }
    finally { setMasterBusy(false); }
  };
  const updateTemplateRule = async (row: Rule, key: PermissionField, value: boolean) => {
    if (!supabase || !companyId || !row.id) return;
    setSavingPermissionId(row.id + ":" + String(key));
    try {
      const patch: Record<string, boolean | string> = { [key]: value, updated_at: new Date().toISOString() };
      if (key === "can_access" && !value) {
        for (const [field] of permissionLabels) if (field !== "can_access") patch[field] = false;
      } else if (key !== "can_access" && value) {
        patch.can_access = true;
      }
      const { data, error } = await supabase.from("erp_permission_template_rules").update(patch).eq("id", row.id).eq("company_id", companyId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("لم يتم حفظ قاعدة القالب.");
      setRules(current => current.map(item => item.id === row.id ? { ...item, ...patch } : item));
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حفظ قاعدة القالب."); }
    finally { setSavingPermissionId(""); }
  };
  const addTemplateRule = async (addAll = false) => {
    if (!supabase || !companyId || !selectedTemplateId) { setError("اختر قالب صلاحيات أولًا."); return; }
    const activeKeys = new Set(rules.filter(rule => rule.template_id === selectedTemplateId).map(rule => [rule.menu_name, rule.submenu_name || "", rule.page_name].join("|")));
    const known = new Map<string, Rule>();
    for (const rule of rules) {
      const key = [rule.menu_name, rule.submenu_name || "", rule.page_name].join("|");
      if (!known.has(key)) known.set(key, rule);
    }
    const candidates = [...known.values()].filter(rule => !activeKeys.has([rule.menu_name, rule.submenu_name || "", rule.page_name].join("|")));
    if (!candidates.length) { setMessage("كل الشاشات المعروفة مضافة بالفعل إلى هذا القالب."); return; }
    let selectedRules = candidates;
    if (!addAll) {
      const choice = window.prompt("اكتب رقم الشاشة المطلوب إضافتها:\\n" + candidates.map((rule, index) => (index + 1) + ". " + [rule.menu_name, rule.submenu_name, rule.page_name].filter(Boolean).join(" › ")).join("\\n"));
      if (choice === null) return;
      const index = Number(choice) - 1;
      const source = candidates[index];
      if (!Number.isInteger(index) || !source) { setError("رقم الشاشة غير صحيح."); return; }
      selectedRules = [source];
    } else if (!window.confirm("سيتم إضافة " + candidates.length + " شاشة غير موجودة إلى القالب بصلاحيات معطلة افتراضيًا. هل تريد المتابعة؟")) {
      return;
    }
    setSaving(true); setError(""); setMessage("");
    try {
      const payload = selectedRules.map(source => ({
        company_id: companyId, template_id: selectedTemplateId,
        menu_name: source.menu_name, submenu_name: source.submenu_name || "", page_name: source.page_name,
        can_access: false, can_add: false, can_save: false, can_edit: false, can_delete: false,
        can_refresh: false, can_preview: false, can_print: false, can_import_excel: false,
        can_export_excel: false, can_print_pdf: false, show_in_quick_tasks: false
      }));
      const { data, error } = await supabase.from("erp_permission_template_rules").insert(payload).select("*");
      if (error) throw error;
      setRules(current => [...current, ...((data || []) as Rule[])]);
      setMessage("تمت إضافة " + (data || []).length + " شاشة إلى القالب بصلاحيات معطلة افتراضيًا.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذرت إضافة الشاشات إلى القالب."); }
    finally { setSaving(false); }
  };

  const isAdminUserType = (row: UserRow) => {
    const typeName = types.find(type => type.id === row.user_type_id)?.name_ar || "";
    return /admin|ادمن|أدمن|مدير\s*النظام|مسؤول\s*النظام/i.test(typeName);
  };
  const hierarchyDraft = (row: UserRow) => {
    const draft = hierarchyDrafts[row.id] || { parent_user_id: row.parent_user_id || "", primary_activity_code: row.primary_activity_code || "", allowed_activity_codes: row.allowed_activity_codes || [] };
    if (!isAdminUserType(row)) return draft;
    const allCodes = activityOptions.map(activity => activity.code);
    return { ...draft, allowed_activity_codes: allCodes, primary_activity_code: allCodes.includes(draft.primary_activity_code) ? draft.primary_activity_code : (allCodes[0] || "") };
  };
  const isHierarchyDescendant = (candidateId: string, userId: string): boolean => {
    const visited = new Set<string>();
    const visit = (currentId: string): boolean => {
      if (visited.has(currentId)) return false;
      visited.add(currentId);
      const children = users.filter(x => x.parent_user_id === currentId);
      return children.some(child => child.id === candidateId || visit(child.id));
    };
    return visit(userId);
  };
  const saveHierarchyRow = async (row: UserRow) => {
    if (!supabase || !companyId) return;
    const draft = hierarchyDraft(row);
    if (draft.parent_user_id === row.id || (draft.parent_user_id && isHierarchyDescendant(draft.parent_user_id, row.id))) {
      setError("لا يمكن ربط المستخدم بنفسه أو بأحد مستخدميه الفرعيين.");
      return;
    }
    setSaving(true); setError(""); setMessage("");
    try {
      const { data, error } = await supabase.from("erp_users").update({
        parent_user_id: draft.parent_user_id || null,
        primary_activity_code: draft.primary_activity_code || null,
        allowed_activity_codes: draft.allowed_activity_codes,
        updated_at: new Date().toISOString()
      }).eq("id", row.id).eq("company_id", companyId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("لم يتم حفظ التسلسل والأنشطة؛ تحقق من الصلاحيات.");
      setUsers(current => current.map(item => item.id === row.id ? { ...item, parent_user_id: draft.parent_user_id || null, primary_activity_code: draft.primary_activity_code || null, allowed_activity_codes: draft.allowed_activity_codes } : item));
      setHierarchyDrafts(current => { const next = { ...current }; delete next[row.id]; return next; });
      setMessage("تم حفظ المستخدم الرئيسي والأنشطة المسموح بها.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حفظ التسلسل والأنشطة."); }
    finally { setSaving(false); }
  };

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const exportExcel = async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "ZED ERP";
    workbook.created = new Date();
    const sheet = workbook.addWorksheet("بيانات المستخدمين", { views: [{ rightToLeft: true }] });
    let headers: string[] = [];
    let rows: Array<Array<string | number | boolean>> = [];
    if (tab === "users") {
      headers = ["الكود", "اسم المستخدم", "نوع المستخدم", "التصنيف", "الموظف", "الفرع", "الخزنة", "الوظيفة", "دور العضوية", "الحالة"];
      rows = filteredUsers.map(x => {
        const employee = employeeMap.get(x.employee_id || "");
        const profile = profileMap.get(x.auth_user_id || "");
        const member = memberMap.get(x.auth_user_id || "");
        return [x.user_code, x.name_ar, typeMap.get(x.user_type_id || "") || "", classMap.get(x.classification_id || "") || "", employee?.full_name || "", branchMap.get(profile?.branch_id || employee?.branch_id || "") || "", cashboxMap.get(x.cashbox_id || "") || "", employee?.job_title || profile?.job_title || "", member ? roleNames[member.member_role] || member.member_role : "", x.is_active && member?.is_active !== false ? "نشط" : "موقوف"];
      });
    } else if (tab === "types") {
      headers = ["الكود", "نوع المستخدم", "الوصف", "الحالة", "يظهر عند الدخول"];
      rows = filteredTypes.map(x => [x.type_code_display, x.name_ar, x.description || "", x.is_active ? "نشط" : "موقوف", x.show_at_login ? "نعم" : "لا"]);
    } else if (tab === "classes") {
      headers = ["الكود", "التصنيف", "الاسم الإنجليزي", "نوع المستخدم", "الحالة", "يظهر في التطبيق"];
      rows = filteredClasses.map(x => [x.classification_code_display, x.name_ar, x.name_en || "", typeMap.get(x.user_type_id) || "", x.is_active ? "نشط" : "موقوف", x.show_in_app ? "نعم" : "لا"]);
    } else if (tab === "templates") {
      headers = ["الكود", "القالب", "عدد القواعد", "الحالة"];
      rows = filteredTemplates.map(x => [x.template_code_display, x.name_ar, rules.filter(r => r.template_id === x.id).length, x.is_active ? "نشط" : "موقوف"]);
    } else if (tab === "hierarchy") {
      headers = ["كود المستخدم", "اسم المستخدم", "المستخدم الرئيسي", "النشاط الرئيسي", "الأنشطة المسموح بها"];
      rows = filteredUsers.map(x => [x.user_code, x.name_ar, users.find(parent => parent.id === x.parent_user_id)?.name_ar || "مستخدم رئيسي", x.primary_activity_code || "", (x.allowed_activity_codes || []).map(code => activityOptions.find(a => a.code === code)?.name || code).join("، ")]);
    } else if (tab === "registration") {
      headers = ["نوع الطلب", "اسم الطلب", "البريد", "الهاتف", "النشاط", "الحالة", "تاريخ الطلب"];
      rows = registrationRequests.map(x => [x.request_kind === "new_activity" ? "نشاط جديد" : "انضمام لنشاط", x.request_name, x.requester_email, x.requester_phone, x.requested_activity_name || x.requested_activity_code || "", registrationStatus(x.status), x.created_at]);
    } else {
      headers = ["المستخدم", "القائمة", "القائمة الفرعية", "الشاشة", "الصلاحيات"];
      rows = filteredMatrix.map(x => [users.find(u => u.id === x.user_id || u.auth_user_id === x.user_id)?.name_ar || x.user_id, x.menu_name, x.submenu_name, x.page_name, permissionLabels.filter(([k]) => Boolean(x[k as keyof Matrix])).map(([, v]) => v).join("، ")]);
    }
    sheet.addRow(headers);
    rows.forEach(row => sheet.addRow(row));
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF3E007D" } };
    sheet.views = [{ rightToLeft: true, state: "frozen", ySplit: 1 }];
    sheet.columns.forEach(column => { column.width = Math.min(36, Math.max(14, ...sheet.getColumn(column.number ?? 1).values.map(value => String(value ?? "").length + 2))); });
    const buffer = await workbook.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const link = document.createElement("a");
    link.href = url; link.download = "zed-users-" + tab + ".xlsx"; link.click();
    URL.revokeObjectURL(url);
    setMessage("تم تصدير ملف Excel.");
  };

  const importExcel = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !supabase || !companyId) return;
    if (!file.name.toLowerCase().endsWith(".xlsx")) { setError("صيغة الاستيراد المدعومة هي Excel الحديث .xlsx."); return; }
    if (!["types", "users", "classes", "templates"].includes(tab)) {
      setError("استيراد Excel متاح لأنواع المستخدمين والمستخدمين والتصنيفات والقوالب فقط.");
      return;
    }
    if (!window.confirm("سيتم استيراد سجلات جديدة إلى قاعدة بيانات المنشأة المشتركة. لن يتم إنشاء حسابات دخول أو تعديل سجلات موجودة. هل تريد المتابعة؟")) return;
    setSaving(true); setError(""); setMessage("");
    let imported = 0, skipped = 0;
    try {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      const sheet = workbook.worksheets.find(item => item.rowCount > 0);
      if (!sheet || sheet.rowCount < 2) throw new Error("الملف لا يحتوي على صفوف بيانات.");
      const headerRow = sheet.getRow(1);
      const headers = new Map<string, number>();
      headerRow.eachCell((cell, col) => headers.set(String(cell.text || "").trim(), col));
      const read = (row: ExcelJS.Row, ...names: string[]) => {
        for (const name of names) { const col = headers.get(name); if (col) return String(row.getCell(col).text || "").trim(); }
        return "";
      };
      const activeValue = (value: string) => !["لا", "غير نشط", "موقوف", "0", "false"].includes(value.trim().toLowerCase());
      const nextCodes = new Map<string, number>();
      for (let rowNo = 2; rowNo <= sheet.rowCount; rowNo++) {
        const row = sheet.getRow(rowNo);
        if (!row.hasValues) continue;
        const name = read(row, "اسم المستخدم", "نوع المستخدم", "التصنيف", "القالب", "الاسم العربي", "الاسم");
        if (!name) { skipped++; continue; }
        if (tab === "types") {
          const { error } = await supabase.from("erp_user_types").insert({ company_id: companyId, name_ar: name, description: read(row, "الوصف"), is_active: activeValue(read(row, "الحالة")), show_at_login: read(row, "يظهر عند الدخول") === "نعم" });
          if (error) throw error;
        } else if (tab === "classes") {
          const typeName = read(row, "نوع المستخدم");
          const type = types.find(item => item.name_ar === typeName);
          if (!type) { skipped++; continue; }
          const { error } = await supabase.from("erp_user_classifications").insert({ company_id: companyId, user_type_id: type.id, name_ar: name, name_en: read(row, "الاسم الإنجليزي", "الاسم بالإنجليزية") || null, is_active: activeValue(read(row, "الحالة")), show_in_app: activeValue(read(row, "يظهر في التطبيق")) });
          if (error) throw error;
        } else if (tab === "templates") {
          const { error } = await supabase.from("erp_permission_templates").insert({ company_id: companyId, name_ar: name, is_active: activeValue(read(row, "الحالة")) });
          if (error) throw error;
        } else {
          const typeName = read(row, "نوع المستخدم");
          const type = types.find(item => item.name_ar === typeName);
          if (!type) { skipped++; continue; }
          const className = read(row, "التصنيف");
          const classification = classes.find(item => item.user_type_id === type.id && item.name_ar === className);
          const prefix = "Usr" + String(type.type_code).padStart(2, "0");
          const currentMax = users.reduce((max, item) => {
            if (!item.user_code.startsWith(prefix)) return max;
            const n = Number(item.user_code.slice(prefix.length));
            return Number.isFinite(n) ? Math.max(max, n) : max;
          }, nextCodes.get(type.id) || 0);
          const suppliedCode = read(row, "الكود", "كود المستخدم");
          const code = suppliedCode || prefix + String(currentMax + 1).padStart(5, "0");
          nextCodes.set(type.id, Math.max(currentMax + 1, Number(code.slice(prefix.length)) || 0));
          const { error } = await supabase.from("erp_users").insert({ company_id: companyId, user_code: code, name_ar: name, user_type_id: type.id, classification_id: classification?.id || null, is_active: activeValue(read(row, "الحالة")) });
          if (error) throw error;
        }
        imported++;
      }
      await load();
      setMessage("اكتمل استيراد " + imported + " سجل. تم تخطي " + skipped + " صف لعدم اكتمال البيانات أو عدم تطابق نوع المستخدم.");
    } catch (e) {
      setError((e instanceof Error ? e.message : "تعذر استيراد الملف.") + " تم استيراد " + imported + " سجل قبل التوقف.");
      await load();
    } finally { setSaving(false); }
  };

  const printUsers = () => {
    setMessage("استخدم نافذة الطباعة لاختيار الطابعة أو الحفظ بصيغة PDF.");
    window.print();
  };

  const exportCsv = () => {
    let headers: string[] = [];
    let rows: string[][] = [];
    if (tab === "users") {
      headers = ["الكود", "اسم المستخدم", "نوع المستخدم", "التصنيف", "الموظف", "الفرع", "الخزنة", "الوظيفة", "دور العضوية", "الحالة"];
      rows = filteredUsers.map(x => {
        const employee = employeeMap.get(x.employee_id || "");
        const profile = profileMap.get(x.auth_user_id || "");
        const member = memberMap.get(x.auth_user_id || "");
        return [x.user_code, x.name_ar, typeMap.get(x.user_type_id || "") || "", classMap.get(x.classification_id || "") || "", employee?.full_name || "", branchMap.get(profile?.branch_id || employee?.branch_id || "") || "", cashboxMap.get(x.cashbox_id || "") || "", employee?.job_title || profile?.job_title || "", member ? roleNames[member.member_role] || member.member_role : "", x.is_active && member?.is_active !== false ? "نشط" : "موقوف"];
      });
    } else if (tab === "types") {
      headers = ["الكود", "نوع المستخدم", "الوصف", "الحالة"];
      rows = filteredTypes.map(x => [x.type_code_display, x.name_ar, x.description || "", x.is_active ? "نشط" : "موقوف"]);
    } else if (tab === "classes") {
      headers = ["الكود", "التصنيف", "الاسم الإنجليزي", "نوع المستخدم", "الحالة"];
      rows = filteredClasses.map(x => [x.classification_code_display, x.name_ar, x.name_en || "", typeMap.get(x.user_type_id) || "", x.is_active ? "نشط" : "موقوف"]);
    } else if (tab === "templates") {
      headers = ["الكود", "القالب", "عدد القواعد", "الحالة"];
      rows = filteredTemplates.map(x => [x.template_code_display, x.name_ar, String(rules.filter(r => r.template_id === x.id).length), x.is_active ? "نشط" : "موقوف"]);
    } else if (tab === "hierarchy") {
      headers = ["كود المستخدم", "اسم المستخدم", "المستخدم الرئيسي", "الأنشطة المسموح بها"];
      rows = filteredUsers.map(x => [x.user_code, x.name_ar, users.find(parent => parent.id === x.parent_user_id)?.name_ar || "مستخدم رئيسي", (x.allowed_activity_codes || []).map(code => activityOptions.find(a => a.code === code)?.name || code).join("، ")]);
    } else {
      headers = ["المستخدم", "القائمة", "القائمة الفرعية", "الشاشة", "الصلاحيات"];
      rows = filteredMatrix.map(x => [users.find(u => u.id === x.user_id || u.auth_user_id === x.user_id)?.name_ar || x.user_id, x.menu_name, x.submenu_name, x.page_name, permissionLabels.filter(([k]) => Boolean(x[k as keyof Matrix])).map(([, v]) => v).join("، ")]);
    }
    const csv = [headers, ...rows].map(row => row.map(v => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "zed-" + tab + ".csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };


  useEffect(()=>{const loadLimits=async()=>{if(!supabase||!companyId||!discountUserId)return;const {data}=await supabase.from("erp_sales_user_discount_limits").select("max_item_discount_percent,max_invoice_discount_percent,max_monthly_discount_percent").eq("company_id",companyId).eq("user_id",discountUserId).maybeSingle();setDiscountItem(String(data?.max_item_discount_percent??0));setDiscountInvoice(String(data?.max_invoice_discount_percent??0));setDiscountMonthly(String(data?.max_monthly_discount_percent??0));};void loadLimits();},[companyId,discountUserId]);
  const saveDiscountLimits=async()=>{
    if(!supabase||!companyId||!discountUserId)return;
    const item=Number(discountItem),invoice=Number(discountInvoice),monthly=Number(discountMonthly);
    if([item,invoice,monthly].some(v=>!Number.isFinite(v)||v<0||v>100)){setError("يجب أن تكون نسب الخصم بين 0 و100.");return;}
    setSavingDiscount(true);setError("");setMessage("");
    const {error}=await supabase.from("erp_sales_user_discount_limits").upsert({company_id:companyId,user_id:discountUserId,max_item_discount_percent:item,max_invoice_discount_percent:invoice,max_monthly_discount_percent:monthly,is_active:true},{onConflict:"company_id,user_id"});
    if(error)setError("تعذر حفظ حدود الخصم: "+error.message);else setMessage("تم حفظ حدود الخصم للمستخدم.");
    setSavingDiscount(false);
  };
  const decideRegistration = async (row: RegistrationRequest, decision: "approve" | "reject") => {
    if (!supabase) return;
    setRequestBusyId(row.id);
    setMessage("");
    try {
      const { data, error } = decision === "approve"
        ? await supabase.rpc("zed_approve_registration_request", { p_request_id: row.id })
        : await supabase.rpc("zed_reject_registration_request", { p_request_id: row.id, p_reason: "تم رفض الطلب من المسؤول المختص." });
      if (error) throw error;
      const status = (data as any)?.status;
      setMessage(decision === "reject" ? "تم رفض طلب التسجيل." : status === "pending_admin" ? "تمت موافقة صاحب النشاط، وأُحيل الطلب إلى الإدارة." : "تم اعتماد الطلب وإنشاء ارتباط المستخدم بالنشاط.");
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "تعذر تنفيذ قرار طلب التسجيل.");
    } finally {
      setRequestBusyId("");
    }
  };
  const activityName = (code: string | null) => code || "—";
  const registrationStatus = (status: RegistrationRequest["status"]) => ({
    pending_owner: "بانتظار صاحب النشاط",
    pending_admin: "بانتظار الإدارة",
    approved: "معتمد",
    rejected: "مرفوض"
  }[status]);
  const activeUsers = users.filter(x => x.is_active).length;
  const heading = tabs.find(x => x.id === tab)?.label || (tab === "hierarchy" ? "التسلسل والأنشطة" : "المستخدمين");
  const selectedEmployee = employees.find(x => x.id === form.employee_id);
  const activeTemplate = templates.find(x => x.id === selectedTemplateId) || templates[0] || null;
  const activeTemplateRules = activeTemplate ? rules.filter(rule => rule.template_id === activeTemplate.id) : [];
  const availableClasses = classes.filter(x => x.user_type_id === form.user_type_id);

  return <div className="users-center" dir="rtl">
    <section className="users-hero">
      <div className="users-hero-icon"><Users size={25} /></div>
      <div className="users-hero-copy"><small>{managementMode ? "مركز التحكم في تطبيق سلسلة · بيانات مشتركة" : "بيانات المستخدمين الموحدة · سلسلة وزد"}</small><h2>{managementMode ? "إدارة التطبيقات والصلاحيات" : "المستخدمين والصلاحيات"}</h2><p>{managementMode ? "إدارة أنواع المستخدمين وتصنيفاتهم وقوالبهم وصلاحيات كل مستخدم من مصدر بيانات واحد. تغييرات الصلاحيات تُحفظ في جداول الصلاحيات الحالية." : "الأسماء والسجلات تُقرأ من قاعدة بيانات سلسلة المشتركة، وتظهر في زد دون إنشاء نسخ منفصلة."}</p></div>
      <span className="users-hero-glow"><Database size={27} /></span>
    </section>
    <div className="users-summary">
      <div><span>إجمالي المستخدمين</span><b>{users.length}</b><small>السجلات المرتبطة بالمنشأة</small></div>
      <div><span>مستخدمون نشطون</span><b>{activeUsers}</b><small>حسابات مفعلة</small></div>
      <div><span>أنواع المستخدمين</span><b>{types.length}</b><small>أنواع معرفة في سلسلة</small></div>
      <div><span>قوالب الصلاحيات</span><b>{templates.length}</b><small>{rules.length} قاعدة صلاحية</small></div>
    </div>
    <nav className="users-tabs" aria-label="أقسام المستخدمين">
      {tabs.map(item => { const Icon = item.icon; return <button key={item.id} className={tab === item.id ? "active" : ""} onClick={() => { setTab(item.id); setQuery(""); setMessage(""); }}><Icon size={16} />{item.label}{item.id === "users" && <em>{users.length}</em>}{item.id === "registration" && <em>{registrationRequests.filter(r => r.status === "pending_owner" || r.status === "pending_admin").length}</em>}</button>; })}
    </nav>
    <section className="users-list-panel">
      <div className="users-list-head">
        <div><h3>{heading}</h3><span>{tab === "users" ? "انقر مرتين على أي صف لعرض بيانات المستخدم أو استخدم زر تعديل." : tab === "types" ? "أنواع الحسابات الفعلية المسجلة في قاعدة البيانات." : tab === "classes" ? "كل تصنيف مرتبط بنوع المستخدم الأصلي." : tab === "templates" ? "قوالب الصلاحيات وعدد قواعد كل قالب." : tab === "registration" ? "طلبات الانضمام إلى الأنشطة الجديدة والقائمة، واعتمادات صاحب النشاط والإدارة." : tab === "hierarchy" ? "إدارة المستخدم الرئيسي والمستخدمين الفرعيين والأنشطة المسموح بها لكل مستخدم." : "الصلاحيات المخزنة فعليًا لكل مستخدم وشاشة."}</span></div>
        <div className="users-actions">
          <button className="users-action secondary" onClick={() => void load()} disabled={loading}><RefreshCw size={14} /> تحديث</button>
          <button className="users-action secondary" onClick={() => void exportExcel()}><Download size={14} /> تصدير Excel</button><button className="users-action secondary" onClick={exportCsv}><Download size={14} /> CSV</button><button className="users-action secondary" onClick={printUsers}><Download size={14} /> طباعة / PDF</button><button className="users-action secondary" onClick={() => importInputRef.current?.click()} disabled={saving || loading}><Plus size={14} /> استيراد Excel</button><input ref={importInputRef} type="file" accept=".xlsx" onChange={event => void importExcel(event)} hidden />
          {tab === "users" && companyId && <button className="users-action primary" data-quick-action="add" onClick={openNew} disabled={!types.length}><Plus size={15} /> إضافة مستخدم</button>}{tab === "users" && <button className="users-action secondary" onClick={() => setTab("hierarchy")}><UserRound size={14}/> التسلسل والأنشطة</button>}{tab === "hierarchy" && <><button className="users-action secondary" onClick={() => setTab("users")}><Users size={14}/> العودة للمستخدمين</button><button className={hierarchyViewMode === "tree" ? "users-action primary" : "users-action secondary"} aria-pressed={hierarchyViewMode === "tree"} onClick={() => setHierarchyViewMode("tree")}>عرض شجري</button><button className={hierarchyViewMode === "table" ? "users-action primary" : "users-action secondary"} aria-pressed={hierarchyViewMode === "table"} onClick={() => setHierarchyViewMode("table")}>عرض جدولي</button><button className="users-action secondary" onClick={() => setExpandedHierarchyNodes(Object.fromEntries(filteredUsers.map(row => [row.id, true])))}>توسيع الكل</button><button className="users-action secondary" onClick={() => setExpandedHierarchyNodes(Object.fromEntries(filteredUsers.map(row => [row.id, false])))}>طي الكل</button></>}{["types","classes","templates"].includes(tab) && companyId && <button className="users-action primary" onClick={() => void addMasterRecord()} disabled={masterBusy}><Plus size={15} /> إضافة</button>}
        </div>
      </div>
      <div className="users-filters">
        <div className="users-search"><Search size={15} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="ابحث بالكود أو الاسم أو النوع أو الموظف..." /></div>
        <span>{updated ? "آخر تحديث: " + updated : "لم يتم التحميل بعد"}</span>
      </div>
      {error && <div className="users-feedback" role="alert">{error}</div>}
      {partial && <div className="users-hint">{partial}</div>}
      {message && !editorOpen && <div className="users-feedback" role="status">{message}</div>}
      {tab==="permissions"&&<section className="users-bulk-template" aria-label="تطبيق قالب الصلاحيات على عدة مستخدمين">
        <h3>تطبيق قالب صلاحيات على عدة مستخدمين</h3>
        <p>يستبدل صلاحيات الشاشات الحالية للمستخدمين المحددين بقواعد القالب المختار، مع الإبقاء على قواعد القالب كما هي.</p>
        <div className="users-bulk-template-fields">
          <label><span>المستخدمون النشطون</span><select multiple size={4} value={bulkTargetIds} disabled={bulkApplying} onChange={e=>setBulkTargetIds(Array.from(e.target.selectedOptions).map(option=>option.value))}>{users.filter(user=>user.is_active).map(user=><option key={user.id} value={user.id}>{user.user_code} — {user.name_ar}</option>)}</select></label>
          <label><span>قالب الصلاحيات</span><select value={bulkTemplateId} disabled={bulkApplying} onChange={e=>setBulkTemplateId(e.target.value)}><option value="">اختر قالب الصلاحيات</option>{templates.filter(template=>template.is_active).map(template=><option key={template.id} value={template.id}>{template.template_code_display} — {template.name_ar}</option>)}</select></label>
          <div className="users-bulk-template-actions"><button className="users-action secondary" disabled={bulkApplying||!users.some(user=>user.is_active)} onClick={()=>setBulkTargetIds(bulkTargetIds.length===users.filter(user=>user.is_active).length?[]:users.filter(user=>user.is_active).map(user=>user.id))}>{bulkTargetIds.length===users.filter(user=>user.is_active).length?"إلغاء تحديد الكل":"تحديد كل المستخدمين"}</button><button className="users-action primary" disabled={bulkApplying||!bulkTemplateId||!bulkTargetIds.length} onClick={()=>void applyTemplateToSelectedUsers()}><ShieldCheck size={14}/>{bulkApplying?"جارٍ تطبيق القالب...":"تطبيق القالب على المحددين"}</button></div>
        </div>
      </section>}
      {tab==="permissions"&&<section className="users-discount-limits" aria-label="حدود خصم المبيعات">
        <h3>حدود خصم المبيعات لكل مستخدم</h3>
        <p>تُطبق الحدود على مستوى الصنف والفاتورة والشهر في كل من سلسلة وزد.</p>
        <div className="users-editor-fields">
          <label><span>المستخدم</span><select value={discountUserId} onChange={e=>setDiscountUserId(e.target.value)}><option value="">اختر المستخدم</option>{users.filter(u=>u.auth_user_id).map(u=><option key={u.id} value={u.auth_user_id!}>{u.user_code} — {u.name_ar}</option>)}</select></label>
          <label><span>أقصى خصم للصنف %</span><input type="number" min="0" max="100" value={discountItem} onChange={e=>setDiscountItem(e.target.value)}/></label>
          <label><span>أقصى خصم للفاتورة %</span><input type="number" min="0" max="100" value={discountInvoice} onChange={e=>setDiscountInvoice(e.target.value)}/></label>
          <label><span>أقصى خصم للشهر %</span><input type="number" min="0" max="100" value={discountMonthly} onChange={e=>setDiscountMonthly(e.target.value)}/></label>
          <button className="users-action primary" disabled={savingDiscount||!discountUserId} onClick={()=>void saveDiscountLimits()}><Save size={14}/>{savingDiscount?"جارٍ الحفظ...":"حفظ الحدود"}</button>
        </div>
      </section>}
      <div className="users-table-scroll">
        {tab === "classes" && <div className="users-classification-type-tabs" role="group" aria-label="تصفية التصنيفات حسب نوع المستخدم"><button type="button" className={classTypeFilter === "all" ? "active" : ""} onClick={() => setClassTypeFilter("all")}>كل الأنواع <em>{classes.length}</em></button>{types.map(type => <button type="button" key={type.id} className={classTypeFilter === type.id ? "active" : ""} onClick={() => setClassTypeFilter(type.id)}>{type.name_ar}{!type.is_active ? " (موقوف)" : ""}<em>{classes.filter(row => row.user_type_id === type.id).length}</em></button>)}</div>}
        {tab === "registration" ? <table className="users-data-grid"><thead><tr><th>م</th><th>تاريخ الطلب</th><th>اسم مقدم الطلب</th><th>البريد الإلكتروني</th><th>الهاتف</th><th>نوع الطلب</th><th>النشاط</th><th>نوع المستخدم</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>
          {registrationRequests.filter(row => [row.request_name,row.requester_email,row.requester_phone,row.requested_user_type_name,row.requested_activity_name||"",row.requested_activity_code||""].join(" ").toLowerCase().includes(query.toLowerCase())).map((row, index) => {
            const ownerCanDecide = row.status === "pending_owner" && row.owner_user_id === currentUserId;
            const adminCanDecide = row.status === "pending_admin" && isPlatformAdmin;
            const adminCanReject = isPlatformAdmin && (row.status === "pending_owner" || row.status === "pending_admin");
            return <tr key={row.id}>
              <td>{index + 1}</td><td>{new Date(row.created_at).toLocaleDateString("ar-EG")}</td>
              <td><b>{row.request_name}</b></td><td>{row.requester_email}</td><td>{row.requester_phone}</td>
              <td>{row.request_kind === "new_activity" ? "تسجيل نشاط جديد" : "الانضمام إلى نشاط"}</td>
              <td>{row.requested_activity_name || activityName(row.requested_activity_code)}</td>
              <td>{row.requested_user_type_name}</td>
              <td><span className={"users-status " + (row.status === "approved" ? "on" : row.status === "rejected" ? "rejected" : "pending")}>{registrationStatus(row.status)}</span></td>
              <td><div className="users-row-actions">
                {(ownerCanDecide || adminCanDecide) && <button className="users-row-edit" disabled={requestBusyId === row.id} onClick={() => void decideRegistration(row,"approve")}><Check size={14}/><span>{requestBusyId === row.id ? "جارٍ..." : ownerCanDecide ? "موافقة صاحب النشاط" : "اعتماد الإدارة"}</span></button>}
                {(ownerCanDecide || adminCanReject) && <button className="users-row-edit" disabled={requestBusyId === row.id} onClick={() => void decideRegistration(row,"reject")}><Ban size={14}/><span>رفض</span></button>}
                {!ownerCanDecide && !adminCanDecide && !(isPlatformAdmin && adminCanReject) && <span>—</span>}
              </div></td>
            </tr>;
          })}
          {!loading && !registrationRequests.length && <tr><td colSpan={10} className="users-empty">لا توجد طلبات تسجيل حالية.</td></tr>}
        </tbody></table> : tab === "users" ? <table className="users-data-grid"><thead><tr><th>م</th><th>الكود</th><th>اسم المستخدم</th><th>اسم الدخول</th><th>المختصر الإنجليزي</th><th>نوع المستخدم</th><th>التصنيف</th><th>الموظف</th><th>الفرع</th><th>الخزنة</th><th>الإدارة</th><th>القسم</th><th>الوظيفة</th><th>دور العضوية</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>
          {filteredUsers.map((row, index) => {
            const employee = employeeMap.get(row.employee_id || "");
            const profile = profileMap.get(row.auth_user_id || "");
            const member = memberMap.get(row.auth_user_id || "");
            const branchId = profile?.branch_id || employee?.branch_id || "";
            return <tr key={row.id} onDoubleClick={() => openEdit(row)} onKeyDown={event => { if (event.key === "Enter") openEdit(row); }} tabIndex={0} title="دبل كليك لعرض وتعديل المستخدم">
              <td>{index + 1}</td><td className="users-code">{row.user_code}</td><td><b>{row.name_ar}</b></td><td className="users-code" dir="ltr">{row.login_username||"—"}</td><td className="users-code" dir="ltr">{row.username_short||"—"}</td><td>{typeMap.get(row.user_type_id || "") || "—"}</td><td>{classMap.get(row.classification_id || "") || "—"}</td>
              <td>{employee?.full_name || "—"}</td><td>{branchMap.get(branchId) || "—"}</td><td>{cashboxMap.get(row.cashbox_id || "") || "—"}</td><td>{departmentMap.get(employee?.administration_id || "") || "—"}</td><td>{departmentMap.get(employee?.department_id || "") || employee?.department_name || "—"}</td><td>{jobMap.get(employee?.job_id || "") || employee?.job_title || profile?.job_title || "—"}</td>
              <td>{member ? roleNames[member.member_role] || member.member_role : row.auth_user_id ? "حساب خارجي" : "غير مرتبط"}</td><td><span className={row.is_active && member?.is_active !== false ? "users-status on" : "users-status off"}>{!row.is_active ? "موقوف" : member ? (member.is_active ? "نشط" : "عضوية موقوفة") : row.auth_user_id ? "حساب خارجي" : "غير مرتبط"}</span></td>
              <td><div className="users-row-actions"><button className="users-row-edit users-grid-icon-edit" type="button" title="تعديل" aria-label={"تعديل " + row.name_ar} onClick={() => openEdit(row)}><Pencil size={15} /></button><button className="users-row-edit" title={row.auth_user_id ? "تحديث كلمة مرور حساب الدخول الفعلي" : "اربط حساب الدخول أولًا قبل تغيير كلمة المرور"} disabled={saving || !row.auth_user_id} onClick={() => void setUserPassword(row)}><KeyRound size={14}/><span>كلمة المرور</span></button><button className="users-row-edit" title="إيقاف المستخدم دون حذف ارتباطاته" aria-label={"إيقاف " + row.name_ar} disabled={!row.is_active || saving} onClick={() => void deactivateUser(row)}><Power size={14} /></button></div></td>
            </tr>;
          })}
          {!loading && !filteredUsers.length && <tr><td colSpan={16} className="users-empty">لا توجد سجلات مطابقة.</td></tr>}
        </tbody></table> :
        tab === "types" ? <table><thead><tr><th>م</th><th>الكود</th><th>نوع المستخدم</th><th>الصورة</th><th>الوصف</th><th>يظهر عند الدخول</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>{filteredTypes.map((x, index) => <tr key={x.id}><td>{index + 1}</td><td className="users-code">{x.type_code_display}</td><td><b>{x.name_ar}</b></td><td><div className="users-row-actions">{x.image_data && <img alt="" src={`data:${x.image_data.startsWith("iVBORw0KGgo") ? "image/png" : x.image_data.startsWith("/9j/") ? "image/jpeg" : "image/webp"};base64,${x.image_data}`} style={{width:28,height:28,objectFit:"cover",borderRadius:6}}/>}<label className="users-row-edit" style={{cursor:"pointer"}}>صورة<input type="file" accept="image/*" disabled={masterBusy} onChange={e=>{const file=e.target.files?.[0];if(file)void updateTypeImage(x,file);e.currentTarget.value="";}} style={{display:"none"}}/></label><label className="users-row-edit" style={{cursor:"pointer"}}>كاميرا<input type="file" accept="image/*" capture="environment" disabled={masterBusy} onChange={e=>{const file=e.target.files?.[0];if(file)void updateTypeImage(x,file);e.currentTarget.value="";}} style={{display:"none"}}/></label>{x.image_data && <button className="users-row-edit" disabled={masterBusy} onClick={()=>void clearTypeImage(x)}>إزالة</button>}</div></td><td>{x.description || "—"}</td><td><input type="checkbox" checked={Boolean(x.show_at_login)} disabled={masterBusy} onChange={() => void toggleMasterFlag("erp_user_types",x,"show_at_login")}/></td><td><span className={x.is_active ? "users-status on" : "users-status off"}>{x.is_active ? "نشط" : "موقوف"}</span></td><td><div className="users-row-actions"><button type="button" className="users-row-edit grid-icon-action" title="تعديل" aria-label={"تعديل "+x.name_ar} disabled={masterBusy} onClick={() => renameMasterRecord("types",x)}><Pencil size={14}/></button><button type="button" className="users-row-edit grid-icon-action" title={x.is_active?"إيقاف":"تفعيل"} aria-label={(x.is_active?"إيقاف ":"تفعيل ")+x.name_ar} disabled={masterBusy} onClick={() => void toggleMasterActive("types",x)}><Power size={14}/></button></div></td></tr>)}{!loading && !filteredTypes.length && <tr><td colSpan={8} className="users-empty">لا توجد سجلات مطابقة.</td></tr>}</tbody></table> :
        tab === "classes" ? <table><thead><tr><th>م</th><th>الكود</th><th>التصنيف</th><th>الاسم الإنجليزي</th><th>نوع المستخدم</th><th>يظهر في التطبيق</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>{filteredClasses.map((x, index) => <tr key={x.id}><td>{index + 1}</td><td className="users-code">{x.classification_code_display}</td><td><b>{x.name_ar}</b></td><td dir="ltr">{x.name_en || "—"}</td><td>{typeMap.get(x.user_type_id) || "—"}</td><td><input type="checkbox" checked={Boolean(x.show_in_app)} disabled={masterBusy} onChange={() => void toggleMasterFlag("erp_user_classifications",x,"show_in_app")}/></td><td><span className={x.is_active ? "users-status on" : "users-status off"}>{x.is_active ? "نشط" : "موقوف"}</span></td><td><div className="users-row-actions"><button type="button" className="users-row-edit grid-icon-action" title="تعديل" aria-label={"تعديل "+x.name_ar} disabled={masterBusy} onClick={() => void renameMasterRecord("classes",x)}><Pencil size={14}/></button><button type="button" className="users-row-edit grid-icon-action" title={x.is_active?"إيقاف":"تفعيل"} aria-label={(x.is_active?"إيقاف ":"تفعيل ")+x.name_ar} disabled={masterBusy} onClick={() => void toggleMasterActive("classes",x)}><Power size={14}/></button></div></td></tr>)}{!loading && !filteredClasses.length && <tr><td colSpan={8} className="users-empty">لا توجد سجلات مطابقة.</td></tr>}</tbody></table> :
        tab === "templates" ? <div className="users-master-detail"><table><thead><tr><th>م</th><th>الكود</th><th>قالب الصلاحيات</th><th>الصورة</th><th>عدد القواعد</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>{filteredTemplates.map((x, index) => <tr key={x.id} onClick={() => setSelectedTemplateId(x.id)} className={activeTemplate?.id === x.id ? "users-template-selected" : ""}><td>{index + 1}</td><td className="users-code">{x.template_code_display}</td><td><b>{x.name_ar}</b></td><td><div className="users-row-actions">{x.image_data && <img alt="" src={`data:${x.image_data.startsWith("iVBORw0KGgo") ? "image/png" : x.image_data.startsWith("/9j/") ? "image/jpeg" : x.image_data.startsWith("R0lGOD") ? "image/gif" : "image/webp"};base64,${x.image_data}`} style={{width:28,height:28,objectFit:"cover",borderRadius:6}}/>}<label className="users-row-edit" style={{cursor:"pointer"}}>صورة<input type="file" accept="image/*" disabled={masterBusy} onChange={e=>{const file=e.target.files?.[0];if(file)void updateTemplateImage(x,file);e.currentTarget.value="";}} style={{display:"none"}}/></label><label className="users-row-edit" style={{cursor:"pointer"}}>كاميرا<input type="file" accept="image/*" capture="environment" disabled={masterBusy} onChange={e=>{const file=e.target.files?.[0];if(file)void updateTemplateImage(x,file);e.currentTarget.value="";}} style={{display:"none"}}/></label>{x.image_data && <button className="users-row-edit" disabled={masterBusy} onClick={e=>{e.stopPropagation();void clearTemplateImage(x);}}>إزالة</button>}</div></td><td>{rules.filter(r => r.template_id === x.id).length}</td><td><span className={x.is_active ? "users-status on" : "users-status off"}>{x.is_active ? "نشط" : "موقوف"}</span></td><td><div className="users-row-actions"><button type="button" className="users-row-edit grid-icon-action" title="تعديل" aria-label={"تعديل "+x.name_ar} disabled={masterBusy} onClick={e => {e.stopPropagation();void renameMasterRecord("templates",x);}}><Pencil size={14}/></button><button type="button" className="users-row-edit grid-icon-action" title={x.is_active?"إيقاف":"تفعيل"} aria-label={(x.is_active?"إيقاف ":"تفعيل ")+x.name_ar} disabled={masterBusy} onClick={e => {e.stopPropagation();void toggleMasterActive("templates",x);}}><Power size={14}/></button></div></td></tr>)}{!loading && !filteredTemplates.length && <tr><td colSpan={7} className="users-empty">لا توجد سجلات مطابقة.</td></tr>}</tbody></table><div className="users-template-rules"><div className="users-row-actions"><h4>قواعد القالب: {activeTemplate?.name_ar || "اختر قالبًا"}</h4><button className="users-row-edit" disabled={!activeTemplate || saving} onClick={() => void addTemplateRule()}><Plus size={13}/> إضافة شاشة</button><button className="users-row-edit" disabled={!activeTemplate || saving} onClick={() => void addTemplateRule(true)}><Plus size={13}/> إضافة كل الشاشات الناقصة</button></div>{activeTemplateRules.length ? <div className="users-table-scroll"><table><thead><tr><th>م</th><th>القائمة</th><th>القائمة الفرعية</th><th>الشاشة</th>{permissionLabels.map(([key,label])=><th key={String(key)}>{label}</th>)}</tr></thead><tbody>{activeTemplateRules.map((rule,index)=><tr key={rule.id}><td>{index+1}</td><td>{rule.menu_name}</td><td>{rule.submenu_name || "—"}</td><td>{rule.page_name}</td>{permissionLabels.map(([key,label])=><td key={String(key)}><input type="checkbox" aria-label={label+" "+rule.page_name} checked={Boolean(rule[key])} disabled={savingPermissionId===rule.id+":"+String(key)} onChange={e=>void updateTemplateRule(rule,key,e.target.checked)}/></td>)}</tr>)}</tbody></table></div> : <div className="users-empty">لا توجد قواعد محفوظة لهذا القالب. لم يتم إنشاء قواعد افتراضية تلقائيًا.</div>}</div></div> :
        tab === "hierarchy" ? <table><thead><tr><th>م</th><th>كود المستخدم</th><th>اسم المستخدم</th><th>المستخدم الرئيسي</th><th>النشاط الرئيسي</th><th>الأنشطة المسموح بها</th><th>الإجراء</th></tr></thead><tbody>{hierarchyDisplayRows.map(({row,depth,hasChildren},index)=>{const draft=hierarchyDraft(row);const adminActivities=isAdminUserType(row);const changed=draft.parent_user_id!==(row.parent_user_id||"")||draft.primary_activity_code!==(row.primary_activity_code||"")||draft.allowed_activity_codes.join("|")!==(row.allowed_activity_codes||[]).join("|");return <tr key={row.id}><td>{index+1}</td><td className="users-code">{row.user_code}</td><td><div className="users-hierarchy-name" style={{ paddingInlineStart: hierarchyViewMode === "tree" ? depth * 18 : 0 }}>{hierarchyViewMode === "tree" && hasChildren ? <button type="button" className="users-tree-toggle" aria-label={(expandedHierarchyNodes[row.id] === false ? "توسيع " : "طي ") + row.name_ar} aria-expanded={expandedHierarchyNodes[row.id] !== false} onClick={() => setExpandedHierarchyNodes(current => ({ ...current, [row.id]: current[row.id] === false }))}>{expandedHierarchyNodes[row.id] === false ? "+" : "−"}</button> : hierarchyViewMode === "tree" ? <span className="users-tree-spacer" /> : null}<b>{row.name_ar}</b></div></td><td><select value={draft.parent_user_id} onChange={e=>setHierarchyDrafts(v=>({...v,[row.id]:{...draft,parent_user_id:e.target.value}}))}><option value="">مستخدم رئيسي</option>{users.filter(x=>x.id!==row.id&&!isHierarchyDescendant(x.id,row.id)).map(x=><option key={x.id} value={x.id}>{x.user_code} — {x.name_ar}</option>)}</select></td><td><select value={draft.primary_activity_code} onChange={e=>setHierarchyDrafts(v=>({...v,[row.id]:{...draft,primary_activity_code:e.target.value}}))} aria-label={"النشاط الرئيسي لـ"+row.name_ar}><option value="">بدون نشاط رئيسي</option>{activityOptions.filter(a=>draft.allowed_activity_codes.includes(a.code)).map(a=><option key={a.code} value={a.code}>{a.name}</option>)}</select></td><td><select multiple size={Math.min(4,Math.max(2,activityOptions.length))} value={draft.allowed_activity_codes} disabled={adminActivities} title={adminActivities ? "مستخدم مدير النظام يرث جميع الأنشطة النشطة الظاهرة في التطبيق" : undefined} onChange={e=>{const allowed=Array.from(e.target.selectedOptions).map(o=>o.value);setHierarchyDrafts(v=>({...v,[row.id]:{...draft,allowed_activity_codes:allowed,primary_activity_code:allowed.includes(draft.primary_activity_code)?draft.primary_activity_code:(allowed[0]||"")}}));}} aria-label={"الأنشطة المسموح بها لـ"+row.name_ar}>{activityOptions.map(a=><option key={a.code} value={a.code}>{a.name}</option>)}</select></td><td><div className="users-row-actions"><button className="users-row-edit" disabled={!changed||saving} onClick={()=>void saveHierarchyRow(row)}><Save size={13}/> حفظ</button><button className="users-row-edit" disabled={!row.id} onClick={()=>void openUserAccessEditor(row,"branch")}>الفروع والمخازن</button><button className="users-row-edit" disabled={!row.id} onClick={()=>void openUserAccessEditor(row,"project")}>المشروعات</button></div></td></tr>})}{!loading&&!filteredUsers.length&&<tr><td colSpan={7} className="users-empty">لا توجد سجلات مستخدمين.</td></tr>}</tbody></table> : <table><thead><tr><th>م</th><th>المستخدم</th><th>القائمة</th><th>القائمة الفرعية</th><th>الشاشة</th><th>الصلاحيات الممنوحة</th></tr></thead><tbody>{filteredMatrix.map((x, index) => <tr key={x.id}><td>{index + 1}</td><td>{users.find(u => u.id === x.user_id || u.auth_user_id === x.user_id)?.name_ar || "مستخدم"}</td><td>{x.menu_name}</td><td>{x.submenu_name || "—"}</td><td>{x.page_name}</td><td>{permissionLabels.filter(([k]) => Boolean(x[k as keyof Matrix])).map(([, v]) => v).join("، ") || "لا توجد صلاحيات مفعلة"}</td></tr>)}{!loading && !filteredMatrix.length && <tr><td colSpan={6} className="users-empty">لا توجد سجلات مطابقة.</td></tr>}</tbody></table>}
        {loading && <div className="users-empty">جارٍ تحميل بيانات المنشأة...</div>}
      </div>
    </section>
    <div className="users-footnote"><LockKeyhole size={16} /><span>سجلات المستخدمين في زد مرتبطة مباشرة بقاعدة سلسلة. حسابات العملاء والموردين الخارجية تظهر ضمن السجلات دون إنشاء عضوية داخلية تلقائيًا؛ أما صلاحيات دخول موظفي المنشأة فتُدار عبر العضوية وملف المستخدم وقالب الصلاحيات. لا يوجد حذف من هذه الشاشة لحماية الحسابات والحركات المرتبطة.</span></div>

    {masterEditor && <EditDrawer title={"تعديل "+(masterEditor.kind==="types"?"نوع المستخدم":masterEditor.kind==="classes"?"تصنيف المستخدم":"قالب الصلاحيات")} initialMode="edit" dirty={masterEditor.name!==masterEditor.originalName||masterEditor.nameEn!==masterEditor.originalNameEn||masterEditor.description!==masterEditor.originalDescription} saving={masterBusy} error={error} onSave={saveMasterEditor} onDiscard={()=>setMasterEditor(current=>current?{...current,name:current.originalName,nameEn:current.originalNameEn,description:current.originalDescription}:current)} onClose={()=>setMasterEditor(null)}><div className="users-editor-fields"><label><span>الاسم العربي</span><input value={masterEditor.name} onChange={e=>setMasterEditor(current=>current?{...current,name:e.target.value}:current)}/></label>{masterEditor.kind==="classes"&&<label><span>الاسم الإنجليزي (اختياري)</span><input dir="ltr" value={masterEditor.nameEn} onChange={e=>setMasterEditor(current=>current?{...current,nameEn:e.target.value}:current)}/></label>}{masterEditor.kind==="types"&&<label><span>الوصف (حتى 10 كلمات)</span><input value={masterEditor.description} onChange={e=>setMasterEditor(current=>current?{...current,description:e.target.value}:current)}/></label>}</div></EditDrawer>}
    {accessEditor && <div className="users-modal-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)requestCloseAccessEditor();}}>
      <section className="users-editor-modal" role="dialog" aria-modal="true" aria-labelledby="users-access-title" dir="rtl">
        <header className="users-editor-head"><div><small>تخصيص نطاق المستخدم</small><h3 id="users-access-title">{accessEditor.kind==="branch"?"الفروع والمخازن":"المشروعات"} — {accessEditor.userName}</h3></div><button className="users-modal-close" onClick={requestCloseAccessEditor} aria-label="إغلاق"><X size={18}/></button></header>
        <div className="users-modal-section"><p>{accessEditor.kind==="branch"?"حدد المخازن المسموح بها واختر مخزنًا افتراضيًا واحدًا.":"حدد المشروعات التي يسمح للمستخدم بالوصول إليها."}</p>
          <div className="users-access-list">{accessEditor.items.map(item=><div className="users-access-row" key={item.id}><label><input type="checkbox" checked={accessEditor.selected.includes(item.id)} onChange={e=>setAccessEditor(current=>current?{...current,selected:e.target.checked?[...current.selected,item.id]:current.selected.filter(x=>x!==item.id),defaultKey:!e.target.checked&&current.defaultKey===item.id?"":current.defaultKey}:current)}/><span><b>{item.label}</b>{item.subtitle&&<small>{item.subtitle}</small>}</span></label>{accessEditor.kind==="branch"&&<label className="users-default-access"><input type="radio" name="default-warehouse" checked={accessEditor.defaultKey===item.id} disabled={!accessEditor.selected.includes(item.id)} onChange={()=>setAccessEditor(current=>current?{...current,defaultKey:item.id}:current)}/>افتراضي</label>}</div>)}</div>
          {!accessEditor.items.length&&<div className="users-empty">لا توجد سجلات متاحة لهذا النطاق.</div>}
        </div>
        <footer className="users-editor-foot"><button className="users-action primary" disabled={saving||!accessEditor.items.length} onClick={()=>void saveUserAccessEditor()}><Save size={14}/>{saving?"جارٍ الحفظ...":"حفظ التخصيصات"}</button><button className="users-action secondary" onClick={requestCloseAccessEditor}>إلغاء</button></footer>
      </section>
    </div>}
    {accessUnsavedConfirmOpen&&<div className="users-modal-backdrop" role="presentation"><section className="users-editor-modal" role="alertdialog" aria-modal="true" aria-labelledby="users-access-unsaved-title" dir="rtl"><header className="users-editor-head"><h3 id="users-access-unsaved-title">هل ترغب في حفظ التعديلات؟</h3></header><p>تغيّرت صلاحيات النطاق ولم يتم حفظها بعد.</p><footer className="users-editor-foot"><button className="users-action primary" disabled={saving} onClick={()=>void saveUserAccessEditor()}>نعم، حفظ التعديلات</button><button className="users-action secondary" disabled={saving} onClick={closeAccessEditorNow}>لا، تجاهل التعديلات</button><button className="users-action secondary" disabled={saving} onClick={()=>setAccessUnsavedConfirmOpen(false)}>إلغاء الأمر</button></footer></section></div>}
    {editorOpen && <div className="users-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) closeEditor(); }}>
      <section className="users-editor-modal users-editor-drawer" role="dialog" aria-modal="true" aria-labelledby="users-editor-title" dir="rtl">
        <header className="users-editor-head"><div><small>بيانات المستخدم من قاعدة سلسلة المشتركة</small><h3 id="users-editor-title">{isNew ? "إضافة سجل مستخدم" : "بيانات المستخدم"}</h3></div><button className="users-modal-close" aria-label="إغلاق" onClick={closeEditor}><X size={18} /></button></header>
        <section className="users-modal-section users-user-data-section"><h4><span>١</span> بيانات المستخدم</h4>
        <div className="users-editor-fields">
          <label><span>كود المستخدم</span><input value={form.user_code} readOnly /></label>
          <label><span>اسم المستخدم *</span><input value={form.name_ar} disabled={!editingEnabled} onChange={e => updateForm("name_ar", e.target.value)} placeholder="اكتب الاسم بالعربية" /></label>
          <label><span>المسمى الإنجليزي *</span><input value={form.name_en} disabled={!editingEnabled} dir="ltr" onChange={e => updateForm("name_en", e.target.value.replace(/[^A-Za-z0-9._ -]/g,""))} placeholder="Silsila" /></label>
          <label><span>المختصر الإنجليزي للمستخدم الرئيسي</span><input value={form.username_short} disabled={!editingEnabled || Boolean(selected?.parent_user_id)} dir="ltr" onChange={e => updateForm("username_short", e.target.value.replace(/[^A-Za-z0-9]/g,"").toUpperCase())} placeholder="SIL" /></label>
          <label><span>اسم الدخول الداخلي</span><input value={selected?.login_username || (form.name_en ? `${form.name_en.replace(/\s+/g,"")}${selected?.parent_user_id ? "."+(users.find(u=>u.id===selected.parent_user_id)?.login_username||"") : "@"+loginDomain}` : "يُنشأ تلقائيًا")} readOnly dir="ltr" /></label>
          {(!selected?.auth_user_id) && <label><span>البريد الإلكتروني لحساب الدخول</span><input type="email" value={form.login_email} disabled={!editingEnabled} onChange={e => updateForm("login_email", e.target.value)} placeholder="name@example.com" autoComplete="email" /></label>}
          <div className="users-image-editor"><label><span>صورة المستخدم — استيراد من الجهاز</span><input type="file" accept="image/*" disabled={!editingEnabled} onChange={e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>2*1024*1024){setMessage("حجم الصورة يجب ألا يتجاوز 2 ميجابايت.");return;}const reader=new FileReader();reader.onload=()=>{const value=String(reader.result||"");updateForm("image_data",value.includes(",")?value.split(",")[1]:value);};reader.onerror=()=>setMessage("تعذر قراءة الصورة.");reader.readAsDataURL(file);e.currentTarget.value="";}} /></label><label><span>التقاط صورة بالكاميرا</span><input type="file" accept="image/*" capture="environment" disabled={!editingEnabled} onChange={e=>{const file=e.target.files?.[0];if(!file)return;if(file.size>2*1024*1024){setMessage("حجم الصورة يجب ألا يتجاوز 2 ميجابايت.");return;}const reader=new FileReader();reader.onload=()=>{const value=String(reader.result||"");updateForm("image_data",value.includes(",")?value.split(",")[1]:value);};reader.onerror=()=>setMessage("تعذر قراءة الصورة.");reader.readAsDataURL(file);e.currentTarget.value="";}} /></label>{form.image_data && <div className="users-image-preview"><img alt="صورة المستخدم" src={`data:image/jpeg;base64,${form.image_data}`}/><button type="button" className="users-row-edit" disabled={!editingEnabled} onClick={()=>updateForm("image_data","")}>إزالة الصورة</button></div>}</div>
          <label><span>نوع المستخدم *</span><select value={form.user_type_id} disabled={!editingEnabled} onChange={e => updateForm("user_type_id", e.target.value)}><option value="">اختر نوع المستخدم</option>{types.map(x => <option key={x.id} value={x.id}>{x.name_ar}</option>)}</select></label>
          <label><span>تصنيف المستخدم</span><select value={form.classification_id} disabled={!editingEnabled || !form.user_type_id} onChange={e => updateForm("classification_id", e.target.value)}><option value="">بدون تصنيف</option>{availableClasses.map(x => <option key={x.id} value={x.id}>{x.name_ar}</option>)}</select></label>
          <label><span>ربط بملف موظف</span><select value={form.employee_id} disabled={!editingEnabled} onChange={e => updateForm("employee_id", e.target.value)}><option value="">بدون ربط بموظف</option>{employees.map(x => <option key={x.id} value={x.id}>{x.employee_code} - {x.full_name}</option>)}</select></label>
          <label><span>الخزنة</span><select value={form.cashbox_id} disabled={!editingEnabled} onChange={e=>updateForm("cashbox_id",e.target.value)}><option value="">بدون خزنة</option>{cashboxes.map(x=><option key={x.id} value={x.id}>{x.cashbox_code} — {x.cashbox_name}</option>)}</select></label>
          <label><span>له مخزن فرعي</span><select value={form.has_sub_warehouse?"true":"false"} disabled={!editingEnabled} onChange={e=>updateForm("has_sub_warehouse",e.target.value==="true")}><option value="false">لا</option><option value="true">نعم</option></select></label>
          <label><span>دور العضوية</span><select value={form.member_role} disabled={!editingEnabled || (!selected?.auth_user_id && !isNew && !form.login_email.trim())} onChange={e => updateForm("member_role", e.target.value)}>{Object.entries(roleNames).filter(([value]) => Boolean(selected?.auth_user_id) || value !== "owner").map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
          <label><span>حالة العضوية</span><select value={form.member_active?"true":"false"} disabled={!editingEnabled || !selected?.auth_user_id} onChange={e=>updateForm("member_active",e.target.value==="true")}><option value="true">نشطة</option><option value="false">موقوفة</option></select></label>
          <label><span>قالب الصلاحيات</span><select value={form.permission_template_id} disabled={!editingEnabled || (!selected?.auth_user_id && !isNew && !form.login_email.trim())} onChange={e => updateForm("permission_template_id", e.target.value)}><option value="">بدون قالب</option>{templates.filter(x=>x.is_active).map(x=><option key={x.id} value={x.id}>{x.name_ar}</option>)}</select></label>
          <label><span>الحالة</span><select value={form.is_active ? "true" : "false"} disabled={!editingEnabled} onChange={e => updateForm("is_active", e.target.value === "true")}><option value="true">نشط</option><option value="false">موقوف</option></select></label>
        </div></section>
        {selectedEmployee && <div className="users-selected-employee"><UserRound size={16} /><span><b>{selectedEmployee.full_name}</b> · {selectedEmployee.job_title || "بدون وظيفة"} · {branchMap.get(selectedEmployee.branch_id || "") || "بدون فرع"}</span><Building2 size={15} /></div>}
        {!isNew && selected && <div className="users-modal-sections">
          <section className="users-modal-section"><h4><span>٢</span> صلاحيات متنوعة</h4>
            <div className="users-permission-summary">
              <div><small>إجمالي الشاشات</small><b>{selectedUserPermissionRows.length}</b></div>
              <div><small>شاشات مسموح بدخولها</small><b>{selectedUserPermissionRows.filter(row=>row.can_access).length}</b></div>
              <div><small>صلاحيات التعديل</small><b>{selectedUserPermissionRows.filter(row=>row.can_edit).length}</b></div>
              <div><small>صلاحيات الحذف</small><b>{selectedUserPermissionRows.filter(row=>row.can_delete).length}</b></div>
            </div>
            <div className="users-permission-groups">
              <span><b>العمليات الأساسية</b> دخول · إضافة · حفظ · تعديل · حذف</span>
              <span><b>عمليات العرض</b> تحديث · معاينة · مهام سريعة</span>
              <span><b>الطباعة والتبادل</b> طباعة · PDF · استيراد وتصدير Excel</span>
            </div>
          </section>
          <section className="users-modal-section users-permission-grid-section"><div className="users-row-actions users-permission-grid-heading"><h4><span>٣</span> تفاصيل صلاحيات المستخدم</h4><button type="button" className="users-row-edit" disabled={saving||!selected} onClick={()=>void addUserPermissionScreens()}>إضافة شاشة</button><button type="button" className="users-row-edit" disabled={saving||!selected} onClick={()=>void addUserPermissionScreens(true)}>إضافة كل الشاشات الناقصة</button></div>
            <p>غيّر كل صلاحية بشكل منفرد؛ يتم حفظ التغيير على سجل الصلاحية مباشرة.</p>
            <div className="users-permission-grid-scroll"><table className="users-permission-grid"><thead>
              <tr><th>م</th><th>القائمة</th><th>القائمة الفرعية</th><th>الشاشة</th>{permissionLabels.map(([key,label])=><th key={String(key)}>{label}</th>)}</tr>
              <tr className="users-permission-search-row"><th><input aria-label="بحث رقم" placeholder="بحث" disabled /></th>
                {["menu_name","submenu_name","page_name"].map(key=><th key={key}><input aria-label={"بحث "+key} placeholder="بحث..." value={permissionColumnFilters[key]||""} onChange={e=>setPermissionColumnFilters(v=>({...v,[key]:e.target.value}))}/></th>)}
                {permissionLabels.map(([key,label])=><th key={String(key)}><select aria-label={"تصفية "+label} value={permissionColumnFilters[String(key)]||""} onChange={e=>setPermissionColumnFilters(v=>({...v,[String(key)]:e.target.value}))}><option value="">الكل</option><option value="enabled">مفعلة</option><option value="disabled">معطلة</option></select></th>)}
              </tr>
            </thead><tbody>{filteredSelectedPermissionRows.map((row,index)=><tr key={row.id}><td>{index+1}</td><td>{row.menu_name}</td><td>{row.submenu_name||"—"}</td><td>{row.page_name}</td>
              {permissionLabels.map(([key,label])=><td key={String(key)}><label className="users-permission-check" title={label}><input type="checkbox" checked={Boolean(row[key])} disabled={savingPermissionId===row.id+":"+String(key)} onChange={e=>void saveMatrixPermission(row,key,e.target.checked)}/></label></td>)}
            </tr>)}{!filteredSelectedPermissionRows.length&&<tr><td colSpan={4+permissionLabels.length} className="users-empty">لا توجد صلاحيات مطابقة لهذا المستخدم.</td></tr>}</tbody></table></div>
            <small className="users-permission-grid-note">يتم عرض الصلاحيات الموجودة فعليًا للمستخدم فقط؛ لا تُنشأ سجلات صلاحيات أو تغييرات في قاعدة البيانات تلقائيًا.</small>
          </section>
        </div>}
{!isNew && selected && !selected.parent_user_id && <section className="users-modal-section users-subusers-section">
          <h4><span>٤</span> المستخدمون الفرعيون</h4>
          <p>كل مستخدم فرعي يرث صلاحيات المستخدم الرئيسي المختارة فقط، ولا يمكن منحه صلاحية غير متاحة للرئيسي.</p>
          <div className="users-subusers-grid-scroll"><table className="users-subusers-grid"><thead><tr><th>م</th><th>الاسم</th><th>اسم الدخول</th><th>النشاط</th><th>الحالة</th><th>الإجراء</th></tr></thead><tbody>
            {users.filter(x=>x.parent_user_id===selected.id).map((child,index)=><tr key={child.id}><td>{index+1}</td><td>{child.name_ar}</td><td dir="ltr">{child.login_username||"—"}</td><td>{child.primary_activity_code||"—"}</td><td>{child.is_active?"نشط":"موقوف"}</td><td><button type="button" className="users-action secondary" onClick={()=>openEdit(child)}>فتح</button></td></tr>)}
            {!users.some(x=>x.parent_user_id===selected.id)&&<tr><td colSpan={6} className="users-empty">لا يوجد مستخدمون فرعيون لهذا المستخدم.</td></tr>}
          </tbody></table></div>
          <div className="users-subuser-create">
            <label><span>اسم المستخدم الفرعي بالعربية</span><input value={childNameAr} onChange={e=>setChildNameAr(e.target.value)} placeholder="اسم المستخدم"/></label>
            <label><span>معرّف الدخول الفرعي</span><input list="zed-child-user-labels" dir="ltr" value={childLoginAlias} onChange={e=>setChildNameEn(e.target.value.replace(/[^A-Za-z0-9._-]/g,""))} placeholder="sales"/><datalist id="zed-child-user-labels"><option value="Sales"/><option value="Accountant"/><option value="Cashier"/><option value="Warehouse"/><option value="Purchasing"/><option value="Delivery"/><option value="Supervisor"/><option value="Viewer"/></datalist></label>
            <label><span>اسم الدخول الناتج</span><input readOnly dir="ltr" value={childLoginAlias.trim()?childLoginAlias.trim()+"."+(selected.login_username||selected.name_en+"@"+loginDomain):"يُنشأ تلقائيًا"}/></label>
            <label><span>كلمة المرور</span><input type="password" autoComplete="new-password" value={childPassword} onChange={e=>setChildPassword(e.target.value)} placeholder="8 أحرف على الأقل"/></label>
            <label><span>تأكيد كلمة المرور</span><input type="password" autoComplete="new-password" value={childPasswordConfirm} onChange={e=>setChildPasswordConfirm(e.target.value)} placeholder="أعد كتابة كلمة المرور"/></label>
            <div className="users-subuser-permission-actions"><button type="button" className="users-action secondary" onClick={()=>setChildPermissionOpen(true)}>الصلاحيات ({childPermissionKeys.length})</button><button type="button" className="users-action primary" disabled={creatingChild||saving} onClick={()=>void createSubUser()}>إنشاء المستخدم الفرعي</button></div>
          </div>
          {childPermissionOpen&&<div className="users-subuser-permissions"><div><b>صلاحيات المستخدم الفرعي</b><span><button type="button" onClick={()=>setChildPermissionKeys(selectedUserPermissionRows.filter(r=>r.can_access).map(r=>[r.menu_name,r.submenu_name||"",r.page_name].join("|")))}>تحديد الكل</button><button type="button" onClick={()=>setChildPermissionKeys([])}>مسح الاختيار</button><button type="button" onClick={()=>setChildPermissionOpen(false)}>إغلاق</button></span></div>
            {selectedUserPermissionRows.filter(r=>r.can_access).map(r=>{const key=[r.menu_name,r.submenu_name||"",r.page_name].join("|");return <label key={r.id}><input type="checkbox" checked={childPermissionKeys.includes(key)} onChange={e=>setChildPermissionKeys(old=>e.target.checked?[...old,key]:old.filter(x=>x!==key))}/><span>{r.menu_name} / {r.submenu_name||"—"} / {r.page_name}</span></label>;})}
          </div>}
        </section>}
                {message && <div className="users-editor-message" role="alert">{message}</div>}
        <footer className="users-editor-foot">
          {!isNew && <button className="users-action secondary" onClick={() => setEditingEnabled(true)} disabled={editingEnabled}><Pencil size={14} /> تعديل</button>}
          <button className="users-action primary" onClick={() => void saveUser()} disabled={!editingEnabled || saving}><Save size={14} />{saving ? "جارٍ الحفظ..." : "حفظ"}</button>
          {editingEnabled && !isNew && <button className="users-action secondary" onClick={() => { if (window.confirm("تحذير: سيتم التراجع عن التعديلات غير المحفوظة. هل تريد المتابعة؟")) openEdit(selected!); }}>إلغاء التعديل</button>}
          <button className="users-action secondary" onClick={closeEditor}><X size={14} /> إغلاق</button>
        </footer>
      </section>
    </div>}
    {unsavedConfirmOpen&&<div className="users-modal-backdrop" role="presentation"><section className="users-editor-modal" role="alertdialog" aria-modal="true" aria-labelledby="users-unsaved-title" dir="rtl"><header className="users-editor-head"><h3 id="users-unsaved-title">هل ترغب في حفظ التعديلات؟</h3></header><p>لديك تغييرات لم يتم حفظها بعد. اختر كيف تريد المتابعة.</p><footer className="users-editor-foot"><button className="users-action primary" disabled={saving} onClick={()=>void saveUser()}>نعم، حفظ التعديلات</button><button className="users-action secondary" disabled={saving} onClick={closeEditorNow}>لا، تجاهل التعديلات</button><button className="users-action secondary" disabled={saving} onClick={()=>setUnsavedConfirmOpen(false)}>إلغاء الأمر</button></footer></section></div>}
  </div>;
}
