import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const app = readFileSync(resolve("src/App.tsx"), "utf8");
const navStart = app.indexOf("const nav = [");
const navEnd = app.indexOf("const money");
const routeStart = app.indexOf('{active==="عن البرنامج"');
const pendingFallback = app.lastIndexOf('<PendingWorkspace name={active}/>');

if (navStart < 0 || navEnd <= navStart || routeStart < 0 || pendingFallback <= routeStart) {
  throw new Error("Unable to locate the navigation catalog or workspace routing expression.");
}

const menuSource = app.slice(navStart, navEnd);
const routeSource = app.slice(routeStart, pendingFallback);
const labels = [...new Set([...menuSource.matchAll(/\{name:"([^"]+)"/g)].map((match) => match[1]))];
const missing = labels.filter((label) => !routeSource.includes(JSON.stringify(label)));

console.log(JSON.stringify({
  menuScreens: labels.length,
  screensReferencedByRouting: labels.length - missing.length,
  screensWithoutExplicitRoutingReference: missing,
  routeCoveragePercent: Number(((labels.length - missing.length) / Math.max(labels.length, 1) * 100).toFixed(2))
}, null, 2));

if (missing.length) {
  console.error("Screen routing coverage failed. Add explicit routing before the PendingWorkspace fallback.");
  process.exit(1);
}
