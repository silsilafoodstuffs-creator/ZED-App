type DocumentShortcutActions = {
  kind: "sale" | "purchase";
  documentId: string;
  focusSearch: () => void;
  cycleUnit: () => void;
  preview: () => void;
  post: () => void;
  addLine: () => void;
  openMultiPicker: () => void;
  openPriceHistory: (kind: "sale" | "purchase") => void;
  removeCurrentLine: () => void;
  openShortages: () => void;
};

export function bindDocumentKeyboardShortcuts(actions: DocumentShortcutActions) {
  const dispatch = (command: string) => window.dispatchEvent(new CustomEvent("zed:document-command", {
    detail: { command, kind: actions.kind, documentId: actions.documentId || null },
  }));

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.metaKey) return;
    const target = event.target as HTMLElement | null;
    const typing = Boolean(target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)));
    if (event.ctrlKey && event.key === "Delete") {
      event.preventDefault();
      actions.removeCurrentLine();
      return;
    }
    const workspace = target?.closest(".operation-workspace");
    const row = target?.closest("tr");
    const controlsIn = (scope: Element | null) => Array.from(scope?.querySelectorAll<HTMLElement>('input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),[tabindex]:not([tabindex="-1"])') || []).filter(el => el.offsetParent !== null);
    if (!event.ctrlKey && !event.altKey && !event.metaKey && row && ["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End","Enter"].includes(event.key)) {
      const rowControls = controlsIn(row);
      const current = rowControls.indexOf(target as HTMLElement);
      if (event.key === "Home" || event.key === "End") {
        if (rowControls.length) { event.preventDefault(); rowControls[event.key === "Home" ? 0 : rowControls.length - 1].focus(); }
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        if (rowControls.length && current >= 0) {
          event.preventDefault();
          const step = event.key === "ArrowRight" ? -1 : 1;
          rowControls[Math.max(0, Math.min(rowControls.length - 1, current + step))]?.focus();
        }
        return;
      }
      if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        const body = row.parentElement;
        const rows = body ? Array.from(body.querySelectorAll("tr")) : [];
        const column = Math.max(0, current);
        const nextRow = rows[rows.indexOf(row) + (event.key === "ArrowDown" ? 1 : -1)];
        const nextControl = controlsIn(nextRow || null)[column];
        if (nextControl) { event.preventDefault(); nextControl.focus(); }
        return;
      }
      if (event.key === "Enter" && typing) {
        if (current >= 0 && current < rowControls.length - 1) {
          event.preventDefault(); rowControls[current + 1].focus();
        } else if (row === row.parentElement?.querySelector("tr:last-child")) {
          event.preventDefault(); actions.addLine();
          window.setTimeout(() => {
            const rows = workspace?.querySelectorAll(".sales-invoice-lines tbody tr");
            const last = rows?.[rows.length - 1];
            controlsIn(last || null)[0]?.focus();
          }, 0);
        }
        return;
      }
    }
    if (event.key === "Escape") {
      const close = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"] button[aria-label*="إغلاق"],[role="dialog"] button[title*="إغلاق"],.invoice-picker-backdrop button[aria-label*="إغلاق"]')).filter(el => el.offsetParent !== null);
      if (close.length) { event.preventDefault(); close[close.length - 1].click(); }
      return;
    }
    if (typing && !event.key.startsWith("F")) return;

    switch (event.key) {
      case "F1": event.preventDefault(); actions.focusSearch(); break;
      case "F2": event.preventDefault(); actions.openPriceHistory("sale"); break;
      case "F3": event.preventDefault(); actions.cycleUnit(); break;
      case "F4": event.preventDefault(); actions.openPriceHistory("purchase"); break;
      case "F5": event.preventDefault(); actions.preview(); break;
      case "F6": event.preventDefault(); dispatch("supplier-benefits"); break;
      case "F7": event.preventDefault(); dispatch("stock-balances"); break;
      case "F8": event.preventDefault(); actions.post(); break;
      case "F9": event.preventDefault(); actions.openShortages(); break;
      case "F10": event.preventDefault(); window.print(); break;
      case "F11": event.preventDefault(); actions.openMultiPicker(); break;
      case "F12": event.preventDefault(); actions.addLine(); break;
      default: break;
    }
  };

  document.addEventListener("keydown", onKeyDown);
  return () => document.removeEventListener("keydown", onKeyDown);
}
