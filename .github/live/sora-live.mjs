// בדיקה חיה (ידנית): כל הצינור של כרטיס נוהל הסיכונים מול שרתי Overpass אמיתיים — שלוש שאילתות הסריקה (sora.buildScanQueries) דרך ReqCore.overpass,
// parseScan, בדיקת המרחב האווירי על הנתונים השמורים, autoDetect ו-defaultSel. נועדה לתפוס מה שהבדיקות עם Overpass מדומה אינן יכולות לתפוס
// (למשל שאילתה שהשרת דוחה ב-HTTP 400). הרצה: node .github/live/sora-live.mjs (מהשורש של המאגר). יוצאת ב-1 אם הסריקה או החישוב אינם שלמים.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const S = require("../../members-k38p/requests/js/sora.js"), C = require("../../members-k38p/requests/js/core.js"), A = require("../../members-k38p/requests/js/airspace.js");
const cfg = JSON.parse(fs.readFileSync("members-k38p/requests/config.json", "utf8")), airData = JSON.parse(fs.readFileSync("members-k38p/data/airspace.json", "utf8"));
const UA = "notam-map-live-check/1.0";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const withUA = (u, init) => fetch(u, Object.assign({}, init, { headers: Object.assign({}, init && init.headers, { "User-Agent": UA }) }));
const lines = [], out = s => { lines.push(s); console.log(s); };
const AREAS = [
  ["תל אביב, מעגל 500 מ'", { inp: { lat: 32.0853, lon: 34.7818, radius: 500, heightM: 80 }, R: 500, airfields: [] }],
  ["נתיב בשרון, 3 נקודות, חצי רוחב 300 מ'", (() => { const pts = [[32.2, 34.88], [32.22, 34.9], [32.24, 34.9]]; return { inp: { area: { kind: "route", pts, halfWidth: 300 }, heightM: 60 }, R: 300, area: { kind: "route", pts, halfWidth: 300 }, airfields: [] }; })()]
];
let bad = 0;
for (const [name, res] of AREAS) {
  const t0 = Date.now(), q = S.buildScanQueries(res, cfg), js = {}, errs = {};
  await Promise.all(["buildings", "places", "venues"].map((n, i) => (async () => {
    await sleep(i * 1000);
    try { js[n] = await C.overpass(q[n], { fetch: withUA, maxAgeH: cfg.thresholds.osm_max_age_h, log: s => out("   [" + n + "] " + s) }); } catch (e) { errs[n] = String(e && e.message || e).slice(0, 300); }
  })()));
  const scan = S.parseScan(js, cfg);
  const rt = res.area && res.area.kind === "route" ? res.area : null;
  const airIn = { area: rt ? { kind: "route", pts: rt.pts, halfWidth: res.R } : { kind: "circle", lat: res.inp.lat, lon: res.inp.lon, R: res.R }, heightM: res.inp.heightM, airfields: res.airfields };
  let air = null; try { air = A.check(airIn, airData, { nowMs: Date.now(), airfieldScanM: cfg.thresholds.airfield_scan_m }); } catch (e) { out("   בדיקת מרחב אווירי זרקה: " + e); }
  const auto = S.autoDetect(res, scan, cfg, air);
  let sel = null; try { sel = S.defaultSel(res, auto, cfg); } catch (e) { out("   defaultSel זרק: " + e); }
  const ok = scan.complete === true && auto && auto.complete === true && !!sel;
  if (!ok) bad++;
  out((ok ? "PASS " : "FAIL ") + name + " — " + (Date.now() - t0) + "ms; שגיאות שליפה=" + JSON.stringify(errs) + "; סריקה: complete=" + scan.complete + " מבנים=" + (scan.buildings && scan.buildings.count) + " ישובים=" + scan.places.length + " מקומות התקהלות=" + scan.venues.length + (scan.problems.length ? " בעיות=" + JSON.stringify(scan.problems) : "") + "; חישוב: complete=" + (auto && auto.complete) + (auto && auto.problems && auto.problems.length ? " בעיות=" + JSON.stringify(auto.problems) : "") + (auto && auto.density ? " צפיפות=" + JSON.stringify({ row: auto.density.row, perKm2: auto.density.perKm2 }) : ""));
  await sleep(3000);
}
const esc = x => x.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A"), summary = lines.join("\n");
for (let i = 0, k = 1; i < summary.length; i += 3000, k++) console.log("::notice title=sora-live " + k + "::" + esc(summary.slice(i, i + 3000)));
if (bad) { console.log("::error::" + bad + " אזורים נכשלו"); process.exit(1); }
