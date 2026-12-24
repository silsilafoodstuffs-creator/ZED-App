import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const app = readFileSync(resolve("src/App.tsx"), "utf8");
const navStart = app.indexOf("const nav = [");
const navEnd = app.indexOf("const money", navStart);

if (navStart < 0 || navEnd <= navStart) {
  throw new Error("Unable to locate the authoritative navigation catalog in src/App.tsx.");
}

const menuSource = app.slice(navStart, navEnd);
const labels = [...menuSource.matchAll(/\{name:"([^"]+)"/g)].map((match) => match[1]);
const counts = new Map();
for (const label of labels) counts.set(label, (counts.get(label) || 0) + 1);
const duplicates = [...counts.entries()]
  .filter(([, count]) => count > 1)
  .map(([name, count]) => ({ name, count }))
  .sort((a, b) => a.name.localeCompare(b.name, "ar"));

const approvedAliases = [
  "أذون التجهيز",
  "أذون التسليم",
  "تصنيفات العملاء",
  "الموردون",
  "أهداف العملاء"
].sort((a, b) => a.localeCompare(b, "ar"));
const actualDuplicates = duplicates.map((item) => item.name);
const unexpectedDuplicates = actualDuplicates.filter((name) => !approvedAliases.includes(name));

const result = {
  menuAppearances: labels.length,
  uniqueLabels: counts.size,
  duplicateLabels: duplicates.length,
  duplicateOccurrences: labels.length - counts.size,
  approvedCrossModuleAliases: approvedAliases,
  unexpectedDuplicates,
  duplicates,
  targetScreens: 179,
  uniqueLabelGapToTarget: Math.max(0, 179 - counts.size),
  note: "Navigation inventory only; it does not prove functional completion."
};

console.log(JSON.stringify(result, null, 2));

if (
  labels.length !== 184 ||
  counts.size !== 179 ||
  duplicates.length !== 5 ||
  unexpectedDuplicates.length !== 0 ||
  JSON.stringify(actualDuplicates) !== JSON.stringify(approvedAliases)
) {
  console.error("Screen inventory changed. Reconcile duplicate aliases and the official 179-screen reference before changing the baseline.");
  process.exit(1);
}
