// בדיקת אבחון זמנית (לא חלק מהאתר): מריצה את שלוש שאילתות הסריקה של נוהל הסיכונים מול שרתי Overpass אמיתיים, מהרצת GitHub Actions,
// ומדווחת לכל שרת: סטטוס, זמן, גודל, הערת שרת, וכן מה parseScan (הקוד האמיתי של האתר) עושה עם התשובות.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const S = require("../../members-k38p/requests/js/sora.js");
const C = require("../../members-k38p/requests/js/core.js");
const cfg = JSON.parse(fs.readFileSync("members-k38p/requests/config.json", "utf8"));
const UA = "notam-map-ci-probe/1.0";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const lines = [];
const out = s => { lines.push(s); console.log(s); };
const withUA = (u, init) => fetch(u, Object.assign({}, init, { headers: Object.assign({}, init && init.headers, { "User-Agent": UA }) }));
const circle = (lat, lon, R) => ({ inp: { lat, lon, radius: R }, R });
const route = (pts, R) => ({ inp: { area: { kind: "route", pts, halfWidth: R } }, R, area: { kind: "route", pts, halfWidth: R } });

out("== חלק א: בריאות שרתים (תל אביב, רדיוס 1000 מ') — שאילתה אחר שאילתה ==");
const q0 = S.buildScanQueries(circle(32.0853, 34.7818, 1000), cfg);
q0.placesOLD = q0.places.replace(";);out body;", ");out body;");   // הגרסה השבורה הקודמת (ללא ; אחרון באיחוד) — להשוואה מול שרת אמיתי
for (const m of C.MIRRORS || ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.openstreetmap.fr/api/interpreter", "https://lz4.overpass-api.de/api/interpreter", "https://z.overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"]) {
  for (const n of ["buildings", "places", "venues", "placesOLD"]) {
    const t0 = Date.now(); let rec = new URL(m).hostname + " " + n + ": ";
    try {
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 95000);
      const r = await withUA(m, { method: "POST", body: "data=" + encodeURIComponent(q0[n]), headers: { "Content-Type": "application/x-www-form-urlencoded" }, signal: ctl.signal });
      const txt = await r.text(); clearTimeout(tm);
      let j = null; try { j = JSON.parse(txt); } catch (e) { /* לא JSON */ }
      rec += "HTTP " + r.status + " " + (Date.now() - t0) + "ms " + txt.length + "B" + (j ? " elements=" + (j.elements || []).length + " ts=" + (j.osm3s && j.osm3s.timestamp_osm_base) + (j.remark ? " remark=" + String(j.remark).slice(0, 120) : "") + (n === "buildings" && j.elements && j.elements[0] ? " ways=" + (j.elements[0].tags || {}).ways : "") : " NOT-JSON: " + txt.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 220));
    } catch (e) { rec += "ERR " + (Date.now() - t0) + "ms " + (e && e.cause && e.cause.code || e.message); }
    out(rec); await sleep(2500);
  }
}

out("== חלק ב: הזרימה האמיתית של האתר (ReqCore.overpass + parseScan), כמה אזורים ==");
const AREAS = [
  ["תל אביב R1000", circle(32.0853, 34.7818, 1000)], ["ירושלים R1000", circle(31.7683, 35.2137, 1000)], ["חיפה R1000", circle(32.794, 34.9896, 1000)],
  ["באר שבע R1000", circle(31.253, 34.7915, 1000)], ["אילת R1000", circle(29.5577, 34.9519, 1000)], ["גוש דן R3000", circle(32.06, 34.82, 3000)],
  ["נתיב בשרון 3 נק' R300", route([[32.2, 34.88], [32.22, 34.9], [32.24, 34.9]], 300)]
];
for (const [name, res] of AREAS) {
  const t0 = Date.now(), q = S.buildScanQueries(res, cfg), js = {}, errs = {}, won = {};
  await Promise.all(["buildings", "places", "venues"].map((n, i) => (async () => {
    await sleep(i * 1000);
    try { const r = await C.overpass(q[n], { fetch: withUA, maxAgeH: cfg.thresholds.osm_max_age_h, log: s => out("   [" + name + "/" + n + "] " + s) }); js[n] = r; won[n] = new URL(r.mirror).hostname; }
    catch (e) { errs[n] = String(e && e.message || e).slice(0, 200); }
  })()));
  let sc = null, perr = ""; try { sc = S.parseScan(js, cfg); } catch (e) { perr = String(e); }
  out(name + ": " + (Date.now() - t0) + "ms winners=" + JSON.stringify(won) + " errs=" + JSON.stringify(errs) + " parse=" + (sc ? "complete=" + sc.complete + " problems=" + JSON.stringify(sc.problems) + " buildings=" + (sc.buildings && sc.buildings.count) + " places=" + sc.places.length + " venues=" + sc.venues.length : "THREW " + perr));
  await sleep(3000);
}
const summary = lines.join("\n");
fs.writeFileSync("probe-result.txt", summary);
const esc = x => x.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
for (let i = 0, k = 1; i < summary.length; i += 3000, k++) console.log("::notice title=sora-probe " + k + "::" + esc(summary.slice(i, i + 3000)));
