import { expect, test } from "@playwright/test";

test("document keyboard shortcuts dispatch every documented command", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const module = await import("/src/documentKeyboardShortcuts.ts");
    const calls: Record<string, number> = {};
    const hit = (name: string) => { calls[name] = (calls[name] || 0) + 1; };
    (window as any).__zedShortcutCalls = calls;
    window.print = () => hit("print");
    window.addEventListener("zed:document-command", (event) => {
      const command = (event as CustomEvent).detail.command;
      hit(command);
    });
    (window as any).__zedShortcutCleanup = module.bindDocumentKeyboardShortcuts({
      kind: "sale",
      documentId: "doc-test",
      focusSearch: () => hit("F1"),
      cycleUnit: () => hit("F3"),
      preview: () => hit("F5"),
      post: () => hit("F8"),
      addLine: () => hit("F12"),
      openMultiPicker: () => hit("F11"),
      openPriceHistory: (kind: string) => hit(kind === "sale" ? "F2" : "F4"),
      removeCurrentLine: () => hit("Ctrl+Delete"),
      openShortages: () => hit("F9")
    });
  });

  for (const key of ["F1","F2","F3","F4","F5","F6","F7","F8","F9","F10","F11","F12"]) {
    await page.evaluate((key) => window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })), key);
  }
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", ctrlKey: true, bubbles: true, cancelable: true })));

  const calls = await page.evaluate(() => (window as any).__zedShortcutCalls as Record<string, number>);
  for (const key of ["F1","F2","F3","F4","F5","supplier-benefits","stock-balances","F8","F9","print","F11","F12","Ctrl+Delete"]) {
    expect(calls[key], `expected shortcut ${key} to run`).toBe(1);
  }

  await page.evaluate(() => (window as any).__zedShortcutCleanup?.());
});
