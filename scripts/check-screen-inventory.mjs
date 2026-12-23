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

const result = {
  menuAppearances: labels.length,
  uniqueLabels: counts.size,
  duplicateLabels: duplicates.length,
  duplicateOccurrences: labels.length - counts.size,
  duplicates,
  targetScreens: 179,
  uniqueLabelGapToTarget: 179 - counts.size,
  note: "Navigation inventory only; it does not prove functional completion."
};

console.log(JSON.stringify(result, null, 2));

const expectedDuplicates = [
  "أذون التجهيز",
  "أذون التسليم",
  "تصنيفات العملاء",
  "تكاليف المشروعات",
  "الموردون",
  "أهداف العملاء"
].sort((a, b) => a.localeCompare(b, "ar"));
const actualDuplicates = duplicates.map((item) => item.name);

if (
  labels.length !== 185 ||
  counts.size !== 179 ||
  duplicates.length !== 6 ||
  JSON.stringify(actualDuplicates) !== JSON.stringify(expectedDuplicates)
) {
  console.error("Screen inventory changed. Reconcile the official 179-screen reference before changing the baseline.");
  process.exit(1);
}
