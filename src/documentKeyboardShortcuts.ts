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

  window.addEventListener("keydown", onKeyDown);
  return () => window.removeEventListener("keydown", onKeyDown);
}
