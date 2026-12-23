import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const app = readFileSync(resolve("src/App.tsx"), "utf8");
const navStart = app.indexOf("const nav = [");
const navEnd = app.indexOf("const money", navStart);
const routeStart = app.indexOf('active==="عن البرنامج"');
const pendingRender = '<PendingWorkspace name={active}/>';
const lastPending = app.lastIndexOf(pendingRender);
const previousPending = app.lastIndexOf(pendingRender, lastPending - 1);
const pendingBranchEnd = app.lastIndexOf("].includes(active)?" + pendingRender, previousPending);
const pendingArrayStart = app.lastIndexOf('["', pendingBranchEnd);

if (navStart < 0 || navEnd <= navStart || routeStart < 0 || lastPending <= routeStart || previousPending < routeStart || pendingBranchEnd < routeStart || pendingArrayStart < routeStart) {
  throw new Error("Unable to locate the navigation catalog, explicit routes, or PendingWorkspace fallback.");
}

const menuSource = app.slice(navStart, navEnd);
const routeSource = app.slice(routeStart, pendingArrayStart) + app.slice(previousPending + pendingRender.length, lastPending);
const labels = [...new Set([...menuSource.matchAll(/\{name:"([^"]+)"/g)].map((match) => match[1]))];
const restaurantStart = menuSource.indexOf('{ title:"المطاعم"');
const restaurantEnd = menuSource.indexOf(' { title:', restaurantStart + 1);
const restaurantMenu = restaurantStart >= 0 ? menuSource.slice(restaurantStart, restaurantEnd > restaurantStart ? restaurantEnd : menuSource.length) : "";
const restaurantLabels = new Set([...restaurantMenu.matchAll(/\{name:"([^"]+)"/g)].map((match) => match[1]));
const hasRestaurantWorkspaceRoute = app.includes('nav.some(group=>group.title==="المطاعم"&&group.sections.some(section=>section.items.some(item=>item.name===active)))?<RestaurantWorkspace name={active}/>');
const missing = labels.filter((label) => !routeSource.includes(JSON.stringify(label)) && !(hasRestaurantWorkspaceRoute && restaurantLabels.has(label)));

console.log(JSON.stringify({
  menuScreens: labels.length,
  screensWithExplicitWorkspaceRouting: labels.length - missing.length,
  screensRelyingOnlyOnPendingWorkspace: missing,
  explicitRouteCoveragePercent: Number(((labels.length - missing.length) / Math.max(labels.length, 1) * 100).toFixed(2))
}, null, 2));

if (missing.length) {
  console.error("Screen routing coverage failed. Route every menu screen to an explicit workspace before the PendingWorkspace fallback.");
  process.exit(1);
}
