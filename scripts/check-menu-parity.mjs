import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const baselinePath = resolve("tests/fixtures/vercel-menu-baseline.json");
const appPath = resolve("src/App.tsx");
const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
const app = readFileSync(appPath, "utf8");
const current = new Set([...app.matchAll(/\\{name:"([^"]+)"/g)].map((match) => match[1]));
const aliases = baseline.renamedLabels ?? {};
const missing = baseline.labels.filter((label) => {
  const target = aliases[label] ?? label;
  return !current.has(target);
});
const matched = baseline.labels.length - missing.length;
const extras = [...current].filter((label) => !baseline.labels.includes(label) && !Object.values(aliases).includes(label)).sort((a,b)=>a.localeCompare(b,"ar"));

console.log(JSON.stringify({
  referenceCommit: baseline.referenceCommit,
  referenceMenuLabels: baseline.labels.length,
  matchedReferenceLabels: matched,
  missingReferenceLabels: missing,
  renamedLabels: aliases,
  additionalZedLabels: extras,
  menuParityPercent: Number((matched / baseline.labels.length * 100).toFixed(2))
}, null, 2));

if (missing.length > 0) {
  console.error("Menu parity check failed: reference menu entries are missing from ZED.");
  process.exit(1);
}
