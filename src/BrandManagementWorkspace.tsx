import { useState } from "react";
import { Award, Layers3 } from "lucide-react";
import BrandGroupsWorkspace from "./BrandGroupsWorkspace";
import FoundationWorkspace from "./FoundationWorkspace";

type BrandTab = "groups" | "brands";

export default function BrandManagementWorkspace() {
  const [activeTab, setActiveTab] = useState<BrandTab>("groups");

  return (
    <section className="brand-management-workspace" dir="rtl">
      <style>{`
        .brand-management-workspace{display:grid;gap:12px;min-width:0}
        .brand-management-tabs{display:flex;align-items:center;gap:6px;flex-wrap:wrap;border-bottom:1px solid var(--border,#e7dfed);padding:0 2px 9px}
        .brand-management-tabs button{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:38px;padding:8px 16px;border:1px solid var(--border,#e4dbea);border-radius:8px;background:var(--surface,#fff);color:var(--text-primary,#38244c);font:inherit;font-size:13px;cursor:pointer}
        .brand-management-tabs button[aria-selected="true"]{background:#3e007d;border-color:#3e007d;color:#fff;font-weight:700}
        .brand-management-tabs button:focus-visible{outline:2px solid #ffa015;outline-offset:2px}
      `}</style>
      <nav className="brand-management-tabs" role="tablist" aria-label="إدارة البراندات">
        <button type="button" role="tab" aria-selected={activeTab === "groups"} onClick={() => setActiveTab("groups")}>
          <Layers3 size={16} /> مجموعات البراندات
        </button>
        <button type="button" role="tab" aria-selected={activeTab === "brands"} onClick={() => setActiveTab("brands")}>
          <Award size={16} /> بيانات البراندات
        </button>
      </nav>
      {activeTab === "groups" ? <BrandGroupsWorkspace /> : <FoundationWorkspace kind="brands" />}
    </section>
  );
}
