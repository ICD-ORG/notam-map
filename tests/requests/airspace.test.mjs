// בדיקות ל-ReqAirspace (js/airspace.js) ולקובץ הנתונים data/airspace.json: תקינות הנתונים (תחום, סגירה, חיתוך עצמי, ספירות, מקור),
// נגזרות ידניות מטקסט ה-AIP (מניעת טעויות המרת DMS), גיאומטריה מול אורקל עצמאי (Vincenty), מקומות אמיתיים, גבולות מרווח, כלל הקרבה, רצפות GND/AMSL, קלט עוין.
// כולל: כיסוי (מעטפת ישראל + ים), סדר הנימוקים ו-modeSRef, מחרוזות מנוטרלות מ-HTML, פערים (סדר וחיתוך ל-10), ופערי בדיקה שנמצאו בבדיקת מוטציות (סבב 3).
// הרצה: node --test tests/requests/airspace.test.mjs
// AIRSPACE_JS=<נתיב> מחליף את המודול הנבדק (בדיקות מוטציה על עותק).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { forceFlagsOn } from "../helpers/config.mjs";   // דגלי features דלוקים בעותק הבדיקה (בלי תלות בערכים שנשלחו; ראו helpers/config.mjs)

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const REQ = path.join(ROOT, "members-k38p/requests");
const MOD = process.env.AIRSPACE_JS || path.join(REQ, "js/airspace.js");
const A = require(MOD);
const D = JSON.parse(fs.readFileSync(path.join(ROOT, "members-k38p/data/airspace.json"), "utf8"));
const CFG = forceFlagsOn(JSON.parse(fs.readFileSync(path.join(REQ, "config.json"), "utf8")));
const clone = x => JSON.parse(JSON.stringify(x));
const byId = id => D.items.find(i => i.id === id);
const deepFreeze = o => { if (o && typeof o === "object" && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze); } return o; };

/* ================= אורקל גיאודטי עצמאי (Vincenty, WGS84) ================= */
const WA = 6378137, WF = 1 / 298.257223563, WB = WA * (1 - WF), RAD = Math.PI / 180;
function vinv(lat1, lon1, lat2, lon2) {
  const L = (lon2 - lon1) * RAD, U1 = Math.atan((1 - WF) * Math.tan(lat1 * RAD)), U2 = Math.atan((1 - WF) * Math.tan(lat2 * RAD));
  const sU1 = Math.sin(U1), cU1 = Math.cos(U1), sU2 = Math.sin(U2), cU2 = Math.cos(U2);
  let lam = L, lamP, it = 0, sSig, cSig, sig, sAlpha, c2a, c2sm, C;
  do {
    const sl = Math.sin(lam), cl = Math.cos(lam);
    sSig = Math.hypot(cU2 * sl, cU1 * sU2 - sU1 * cU2 * cl);
    if (sSig === 0) return { s: 0, a1: 0 };
    cSig = sU1 * sU2 + cU1 * cU2 * cl; sig = Math.atan2(sSig, cSig);
    sAlpha = cU1 * cU2 * sl / sSig; c2a = 1 - sAlpha * sAlpha;
    c2sm = c2a !== 0 ? cSig - 2 * sU1 * sU2 / c2a : 0;
    C = WF / 16 * c2a * (4 + WF * (4 - 3 * c2a));
    lamP = lam; lam = L + (1 - C) * WF * sAlpha * (sig + C * sSig * (c2sm + C * cSig * (-1 + 2 * c2sm * c2sm)));
  } while (Math.abs(lam - lamP) > 1e-12 && ++it < 200);
  const u2 = c2a * (WA * WA - WB * WB) / (WB * WB), A_ = 1 + u2 / 16384 * (4096 + u2 * (-768 + u2 * (320 - 175 * u2))), B_ = u2 / 1024 * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
  const dSig = B_ * sSig * (c2sm + B_ / 4 * (cSig * (-1 + 2 * c2sm * c2sm) - B_ / 6 * c2sm * (-3 + 4 * sSig * sSig) * (-3 + 4 * c2sm * c2sm)));
  const s = WB * A_ * (sig - dSig), a1 = Math.atan2(cU2 * Math.sin(lam), cU1 * sU2 - sU1 * cU2 * Math.cos(lam));
  return { s, a1: ((a1 / RAD) + 360) % 360 };
}
function vdir(lat1, lon1, a1deg, s) {
  const a1 = a1deg * RAD, sA1 = Math.sin(a1), cA1 = Math.cos(a1), tU1 = (1 - WF) * Math.tan(lat1 * RAD), cU1 = 1 / Math.sqrt(1 + tU1 * tU1), sU1 = tU1 * cU1;
  const sig1 = Math.atan2(tU1, cA1), sAlpha = cU1 * sA1, c2a = 1 - sAlpha * sAlpha, u2 = c2a * (WA * WA - WB * WB) / (WB * WB);
  const A_ = 1 + u2 / 16384 * (4096 + u2 * (-768 + u2 * (320 - 175 * u2))), B_ = u2 / 1024 * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
  let sig = s / (WB * A_), sigP, it = 0, c2sm, sSig, cSig;
  do {
    c2sm = Math.cos(2 * sig1 + sig); sSig = Math.sin(sig); cSig = Math.cos(sig);
    const dSig = B_ * sSig * (c2sm + B_ / 4 * (cSig * (-1 + 2 * c2sm * c2sm) - B_ / 6 * c2sm * (-3 + 4 * sSig * sSig) * (-3 + 4 * c2sm * c2sm)));
    sigP = sig; sig = s / (WB * A_) + dSig;
  } while (Math.abs(sig - sigP) > 1e-12 && ++it < 200);
  const tmp = sU1 * sSig - cU1 * cSig * cA1, lat2 = Math.atan2(sU1 * cSig + cU1 * sSig * cA1, (1 - WF) * Math.hypot(sAlpha, tmp));
  const lam = Math.atan2(sSig * sA1, cU1 * cSig - sU1 * sSig * cA1), C = WF / 16 * c2a * (4 + WF * (4 - 3 * c2a));
  const L = lam - (1 - C) * WF * sAlpha * (sig + C * sSig * (c2sm + C * cSig * (-1 + 2 * c2sm * c2sm)));
  return [lat2 / RAD, lon1 + L / RAD];
}
// even-odd בקואורדינטות lat/lon (תקף לצורות קטנות; משמש לנקודות שאינן קרובות לקצה)
function pipLL(lat, lon, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i], [yj, xj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
// מרחק גיאודטי מנקודה לשפת פוליגון בדגימה צפופה (כל ~15 מ׳) — אורקל עצמאי למודול (שם: היטל מישורי)
function distBoundary(lat, lon, ring) {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], g = vinv(a[0], a[1], b[0], b[1]), n = Math.max(2, Math.ceil(g.s / 15));
    for (let k = 0; k <= n; k++) { const q = k === 0 ? a : vdir(a[0], a[1], g.a1, g.s * k / n); best = Math.min(best, vinv(lat, lon, q[0], q[1]).s); }   // קצה = קו גאודזי (כך מפורסם ב-AIP)
  }
  return best;
}
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
// הערך החתום של שטח פוליגון בקמ״ר (קירוב שטוח עצמאי, בקו הרוחב הממוצע)
function areaKm2(ring) {
  const la0 = ring.reduce((s, p) => s + p[0], 0) / ring.length, k = Math.cos(la0 * RAD) * 111.32, ky = 110.95;
  let a = 0;
  for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; a += (p[1] * k) * (q[0] * ky) - (q[1] * k) * (p[0] * ky); }
  return Math.abs(a) / 2;
}
// חיתוך קטעים (אורקל עצמאי ל-self-intersection בנתונים): חיתוך אמיתי או נגיעה/חפיפה קולינארית
function segsMeet(p1, p2, p3, p4) {
  const o = (a, b, c) => { const v = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]); return Math.abs(v) < 1e-13 ? 0 : v > 0 ? 1 : -1; };
  const on = (a, b, c) => Math.min(a[0], b[0]) <= c[0] && c[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= c[1] && c[1] <= Math.max(a[1], b[1]);
  const o1 = o(p1, p2, p3), o2 = o(p1, p2, p4), o3 = o(p3, p4, p1), o4 = o(p3, p4, p2);
  if (o1 !== o2 && o3 !== o4) return true;
  return (o1 === 0 && on(p1, p2, p3)) || (o2 === 0 && on(p1, p2, p4)) || (o3 === 0 && on(p3, p4, p1)) || (o4 === 0 && on(p3, p4, p2));
}
function selfIntersects(ring) {
  const n = ring.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i + 1 || (i === 0 && j === n - 1)) continue;
    if (segsMeet(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n])) return true;
  }
  return false;
}

/* ================= נגזרות ידניות מטקסט ה-AIP (כפי שמודפס; ללא תלות בקובץ הנתונים) ================= */
const dmsC = (s, h) => { const L = s.length - 4, v = +s.slice(0, L) + +s.slice(L, L + 2) / 60 + +s.slice(L + 2, L + 4) / 3600; return h === "S" || h === "W" ? -v : v; };
const parseCompact = txt => [...txt.matchAll(/(\d{6})([NS])\s+(\d{6,7})([EW])/g)].map(m => [dmsC(m[1], m[2]), dmsC(m[3], m[4])]);
const parseQuote = txt => [...txt.matchAll(/(\d+)°(\d+)'(\d+)"([NS])\s+(\d+)°(\d+)'(\d+)"([EW])/g)].map(m => [+m[1] + +m[2] / 60 + +m[3] / 3600, +m[5] + +m[6] / 60 + +m[7] / 3600]);
const AIP = {
  bgCtr: "320622N 344626E – 320600N 345051E – 320618N 345332E – 320453N 350008E – 315510N 345912E – 314953N 350147E – 315459N 345257E – 315601N 344201E",
  haifaCtr: "324511N 350418E - 325025N 350740E - 325039N 350602E - 325515N 350550E - 325525N 350455E - 325640N 350454E - 325644N 350421E - 324933N 345631E - 324740N 345631E - 324459N 350151E",
  tmaWestern: `32°19'17"N 34°37'14"E - 32°19'21"N 34°45'32"E - 31°56'07"N 34°36'02"E - 31°56'04"N 34°28'58"E`,
  tmaNorthernCentral: `32°15'53"N 34°55'39"E - 32°13'50"N 35°00'15"E - 32°04'58"N 35°00'09"E - 32°06'18"N 34°53'32"E - 32°09'05"N 34°53'44"E`,
  tmaEastern: `32°09'28"N 35°10'03"E - 32°00'04"N 35°31'59"E - 31°42'04"N 35°30'59"E - 31°45'44"N 35°10'00"E`,
  tmaCentral: `32°13'50"N 35°00'15"E - 32°09'28"N 35°10'03"E - 31°45'44"N 35°10'00"E - 31°46'04"N 35°07'59"E - 31°49'58"N 35°01'48"E - 31°55'15"N 34°59'13"E - 32°04'58"N 35°00'09"E`,
  eilatN: "295855N 0350540E 295335N 0350503E 295335N 0345819E 295835N 0345921E 295835N 0350221E 300032N 0350247E",
  eilatS: "295335N 0350503E 293233N 0345841E 293109N 0345759E 292800N 0345601E 292800N 0345400E 292931N 0345415E 294212N 0345114E 294335N 0345445E 294559N 0345606E 295002N 0345736E 295334N 0345819E"
};
// ARP כפי שמופיע בפמ״ת (WGS-84) ורדיוס ה-ATZ/CTR
const ARPS = [
  ["LL-ATZ-LLBO", `32°39'15"N 034°56'02"E`, 3000], ["LL-ATZ-LLMZ", `31°19'45"N 035°23'18"E`, 3000], ["LL-ATZ-LLEY", `30°37'18"N 035°12'11"E`, 3000],
  ["LL-ATZ-LLFK", `32°47'07"N 035°43'02"E`, 3000], ["LL-ATZ-LLKS", `33°12'51"N 035°35'39"E`, 3000], ["LL-ATZ-LLKZ", `30°51'33"N 034°26'36"E`, 3704],
  ["LL-CTR-LLIB", `32°58'51"N 035°34'19"E`, 9260], ["LL-CTR-LLHZ", `32°10'46"N 034°50'04"E`, 3000]
];

/* ================= עזרים לבדיקות ================= */
const circle = (lat, lon, R, o) => Object.assign({ area: { kind: "circle", lat, lon, R }, heightM: 120, airfields: [] }, o);
const route = (pts, hw, o) => Object.assign({ area: { kind: "route", pts, halfWidth: hw }, heightM: 120, airfields: [] }, o);
const ids = list => list.map(x => x.id);
const synth = (items, extra) => Object.assign({ edition: "בדיקה", fetched: "2026-12-17", sources: [], notes: [], tmz: { status: "none", ref: "REF-NIL", text: "" }, items }, extra);
const sq = (lat, lon, h) => [[lat - h, lon - h], [lat - h, lon + h], [lat + h, lon + h], [lat + h, lon - h]];
const sitem = (id, type, geo, o) => Object.assign({ id, type, name: id, class: "D", floor: { ft: 0, datum: "GND", text: "SFC" }, ceiling: { ft: 2000, datum: "AMSL", text: "2000" }, polygon: geo.polygon || null, circle: geo.circle || null, partial: false, geometry_status: "x", src: { url: "u", page: 1, page_date: "d" } }, o || {});
const ERRORS = ["bad_input", "out_of_coverage", "bad_data", "internal"];
const assertFailShape = (r, code) => {
  assert.equal(r.ok, false); assert.equal(r.error, code); assert.equal(r.controlled, null); assert.equal(r.modeS, null); assert.equal(r.complete, false);
  assert.equal(r.modeSRef, ""); assert.equal(r.terrainMaxFt, null); assert.equal(r.covered, code === "out_of_coverage" ? false : null);
  assert.ok(r.reasons.length >= 1 && /[\u0590-\u05ff]/.test(r.reasons[0]), "הנימוק בעברית");
  ["tmz", "ctr", "atz", "tma", "nearMargin", "proxy", "excluded", "gaps"].forEach(k => assert.ok(Array.isArray(r[k]), k));
};

/* ================================================================ */
/*                           אורקל                                  */
/* ================================================================ */
test("אורקל Vincenty: הדוגמה הקלאסית (Flinders Peak → Buninyong) וסגירת ישיר/הפוך", () => {
  const r = vinv(-37.95103341666, 144.42486788888, -37.65282113888, 143.92649552777);
  assert.ok(Math.abs(r.s - 54972.271) < 0.01, String(r.s));
  assert.ok(Math.abs(r.a1 - (306 + 52 / 60 + 5.37 / 3600)) < 1e-4);
  const p = vdir(32.0, 34.9, 123.4, 12345.6), back = vinv(32.0, 34.9, p[0], p[1]);
  assert.ok(Math.abs(back.s - 12345.6) < 1e-4 && Math.abs(back.a1 - 123.4) < 1e-6);
});

/* ================================================================ */
/*                      תקינות קובץ הנתונים                         */
/* ================================================================ */
test("נתונים: שדות עליונים, מקורות, TMZ=none", () => {
  assert.equal(D.edition, "AIP ישראל, AIRAC 2/26 (26.11.2026)");
  assert.match(D.fetched, /^2026-12-17$/);
  assert.ok(Array.isArray(D.sources) && D.sources.length >= 4 && D.sources.every(u => /^https:\/\/www\.gov\.il\/BlobFolder\//.test(u)), "כל המקורות מ-gov.il");
  assert.ok(Array.isArray(D.notes) && D.notes.length >= 6 && D.notes.every(n => typeof n === "string" && n.length > 20));
  assert.deepEqual(Object.keys(D.tmz).sort(), ["ref", "status", "text"]);
  assert.equal(D.tmz.status, "none");
  assert.equal(D.tmz.ref, "AIP ישראל ENR 2.2 — NIL");
  assert.match(D.tmz.text, /TMZ/);
  assert.ok(D.notes.some(n => /FIR/.test(n) && /ACC/.test(n)), "הערה על FIR/ACC שלא נכללו");
  assert.ok(D.notes.some(n => /ENR 2\.2/.test(n) && /NIL/.test(n)));
  assert.ok(Array.isArray(D.standing_gaps) && D.standing_gaps.some(g => /FIR/.test(g) && /C/.test(g)) && D.standing_gaps.every(g => g.length <= 300), "פער עומד: סיווג FIR");
  assert.ok(!D.items.some(i => /FIR|ACC/.test(i.type) || /FIR|ACC/.test(i.id)), "FIR/ACC לא בפריטים");
});

test("נתונים: ספירות לפי סוג וגיאומטריה — הפערים מפורשים וניתנים לספירה", () => {
  const cnt = f => D.items.filter(f).length;
  assert.equal(D.items.length, 39);
  assert.deepEqual(["CTR", "ATZ", "TMA", "CTA"].map(t => cnt(i => i.type === t)), [18, 9, 9, 3]);
  assert.equal(cnt(i => i.polygon), 11, "פוליגונים מלאים: 2 CTR + 9 TMA");
  assert.equal(cnt(i => i.circle), 8, "עיגולים: 6 ATZ + CTR ראש פינה + CTR הרצליה");
  assert.equal(cnt(i => !i.polygon && !i.circle && i.partial_points), 3, "פוליגון חלקי בלבד: אילת-רמון צפון/דרום + CTA ראש פינה");
  assert.equal(cnt(i => !i.polygon && !i.circle && !i.partial_points), 17, "בלי גיאומטריה: 14 תרשים צבאי + CTA אילת + מגידו + ראשון לציון");
  assert.equal(cnt(i => i.partial), 6, "חלקיים: אילת N/S, ראש פינה CTR+CTA, הרצליה, הבונים");
  assert.deepEqual(D.items.filter(i => i.partial).map(i => i.id).sort(), ["LL-ATZ-LLBO", "LL-CTA-LLIB", "LL-CTR-LLER-N", "LL-CTR-LLER-S", "LL-CTR-LLHZ", "LL-CTR-LLIB"]);
  const chart = D.items.filter(i => i.id.startsWith("CHART-"));
  assert.equal(chart.length, 14);
  chart.forEach(i => { assert.equal(i.polygon, null); assert.equal(i.circle, null); assert.match(i.geometry_status, /^chart_only/); assert.equal(i.floor.datum, "GND"); });
  assert.equal(cnt(i => i.polygon && i.circle), 0, "אף פריט אינו גם פוליגון וגם עיגול");
});

test("נתונים: שדות חובה, ייחודיות, מקור (provenance) ו-floor/ceiling", () => {
  const seen = new Set();
  D.items.forEach(i => {
    assert.ok(!seen.has(i.id), "מזהה כפול " + i.id); seen.add(i.id);
    assert.ok(["CTR", "ATZ", "TMA", "CTA"].includes(i.type), i.id);
    assert.ok(typeof i.name === "string" && i.name.length > 3, i.id);
    assert.ok(i.he === undefined || (typeof i.he === "string" && /[\u0590-\u05ff]/.test(i.he)), "he בעברית: " + i.id);
    assert.ok(i.class === null || typeof i.class === "string", i.id);
    assert.ok(typeof i.partial === "boolean" && typeof i.geometry_status === "string" && i.geometry_status.length > 5, i.id);
    assert.ok(i.src && D.sources.includes(i.src.url), "src.url ברשימת המקורות: " + i.id);
    assert.ok(Number.isInteger(i.src.page) && i.src.page > 0 && typeof i.src.page_date === "string" && /\d{4}|\d{2}/.test(i.src.page_date), "עמוד/תאריך: " + i.id);
    assert.ok(i.floor && ["GND", "AMSL"].includes(i.floor.datum) && typeof i.floor.text === "string", i.id);
    if (i.floor.datum === "AMSL") assert.ok(Number.isFinite(i.floor.ft) && i.floor.ft > 0, "רצפת AMSL מספרית: " + i.id);
    else assert.ok(i.floor.ft === 0 || i.floor.ft === null, "רצפת GND: " + i.id);
    assert.ok(i.ceiling && i.ceiling.datum === "AMSL" && (i.ceiling.ft === null || (Number.isFinite(i.ceiling.ft) && i.ceiling.ft >= 300)), "תקרה: " + i.id);
    if (i.circle) assert.deepEqual(Object.keys(i.circle).sort(), ["lat", "lon", "r_m"]);
  });
  // רצפות ותקרות כפי שפורסמו (ENR 2.1 / AD 2.17 / פמ״ת)
  const fl = { "LL-TMA-LLBG-western": 3000, "LL-TMA-LLBG-northern-sea-route": 2500, "LL-TMA-LLBG-southern-sea-route": 1200, "LL-TMA-LLBG-northern-beach": 2500, "LL-TMA-LLBG-southern-beach": 2000, "LL-TMA-LLBG-southern-central": 2000, "LL-TMA-LLBG-central": 6000, "LL-TMA-LLBG-eastern": 6000, "LL-CTA-LLIB": 2500 };
  Object.entries(fl).forEach(([id, ft]) => { assert.equal(byId(id).floor.datum, "AMSL", id); assert.equal(byId(id).floor.ft, ft, id); });
  assert.equal(byId("LL-TMA-LLBG-northern-central").floor.datum, "GND", "הגזרה היחידה שמגיעה לקרקע");
  assert.equal(D.items.filter(i => i.type === "TMA" && i.floor.datum === "GND").length, 1);
  const ce = { "LL-CTR-LLBG": 2000, "LL-CTR-LLHA": 3500, "LL-CTR-LLER-N": 4000, "LL-CTR-LLER-S": 6000, "LL-CTR-LLIB": 6000, "LL-CTR-LLHZ": 2000, "LL-ATZ-LLBO": 11000, "LL-ATZ-LLMZ": 300, "LL-ATZ-LLEY": 1000, "LL-ATZ-LLFK": 3000, "LL-ATZ-LLKS": 1200, "LL-ATZ-LLKZ": 2000 };
  Object.entries(ce).forEach(([id, ft]) => assert.equal(byId(id).ceiling.ft, ft, id));
  ["LL-CTR-LLBG", "LL-CTR-LLHA", "LL-CTR-LLER-N", "LL-CTR-LLER-S", "LL-CTR-LLIB", "LL-CTR-LLHZ"].forEach(id => assert.equal(byId(id).floor.datum, "GND", id));
  assert.equal(byId("LL-CTA-LLER").floor.ft, null, "רצפה לא ידועה נשמרת כ-null (ומטופלת כקרקע)");
});

test("נתונים: כל קודקוד ומרכז עיגול בתחום ישראל (29–34 צ׳, 34–36 מז׳) — בלי החלפת lat/lon", () => {
  let n = 0;
  const chk = (la, lo, w) => { n++; assert.ok(la >= 29 && la <= 34 && lo >= 34 && lo <= 36, w + ": " + la + "," + lo); };
  D.items.forEach(i => {
    (i.polygon || []).forEach(p => chk(p[0], p[1], i.id));
    (i.partial_points || []).forEach(p => chk(p[0], p[1], i.id));
    if (i.circle) { chk(i.circle.lat, i.circle.lon, i.id); assert.ok(i.circle.r_m >= 1800 && i.circle.r_m <= 9500, i.id + " רדיוס"); }
  });
  assert.ok(n >= 90, "נבדקו " + n + " נקודות");
});

test("נתונים: סגירה, בלי קודקודים כפולים, בלי חיתוך עצמי (בדיקה עצמאית + המודול), שטחים סבירים", () => {
  const rings = D.items.filter(i => i.polygon || (!i.circle && i.partial_points)).map(i => ({ id: i.id, raw: i.polygon || i.partial_points }));
  assert.equal(rings.length, 14);
  rings.forEach(({ id, raw }) => {
    const closed = raw[0][0] === raw[raw.length - 1][0] && raw[0][1] === raw[raw.length - 1][1];
    const ring = closed ? raw.slice(0, -1) : raw;   // סגור או ניתן לסגירה אוטומטית (הצלע הסוגרת אינה אפס)
    assert.ok(ring.length >= 3, id);
    for (let k = 0; k < ring.length; k++) { const a = ring[k], b = ring[(k + 1) % ring.length]; assert.ok(a[0] !== b[0] || a[1] !== b[1], id + " קודקודים עוקבים זהים"); }
    assert.equal(selfIntersects(ring), false, id + " חיתוך עצמי");
    const km2 = areaKm2(ring);
    assert.ok(km2 > 5 && km2 < 1500, id + " שטח " + km2);
    const nr = A.normRing(raw);
    assert.ok(nr && nr.length === ring.length, id);
    assert.deepEqual(A.ringProblems(nr), [], id);
    assert.ok(Math.abs(A.ringAreaKm2(nr) - km2) / km2 < 0.01, id + " שטח המודול מול עצמאי");
  });
  // שטחים ידועים (CTR נתב״ג ≈ 530 קמ״ר לפי המחקר; CTR חיפה ≈ 213)
  assert.ok(Math.abs(areaKm2(byId("LL-CTR-LLBG").polygon) - 531.7) < 3);
  assert.ok(Math.abs(areaKm2(byId("LL-CTR-LLHA").polygon) - 212.9) < 3);
  assert.deepEqual(A.validateData(D), [], "validateData על קובץ הייצור ריק");
});

test("נתונים: נגזרה ידנית מטקסט ה-AIP — 2 CTR, 5 גזרות TMA, פוליגוני אילת, 8 ARP (מניעת שגיאות DMS)", () => {
  const near = (a, b, w) => { assert.equal(a.length, b.length, w + " מספר קודקודים"); a.forEach((p, i) => { assert.ok(Math.abs(p[0] - b[i][0]) < 6e-7 && Math.abs(p[1] - b[i][1]) < 6e-7, w + " קודקוד " + i + ": " + p + " מול " + b[i]); }); };
  near(byId("LL-CTR-LLBG").polygon, parseCompact(AIP.bgCtr), "CTR נתב״ג");
  near(byId("LL-CTR-LLHA").polygon, parseCompact(AIP.haifaCtr), "CTR חיפה");
  near(byId("LL-TMA-LLBG-western").polygon, parseQuote(AIP.tmaWestern), "TMA מערבית");
  near(byId("LL-TMA-LLBG-northern-central").polygon, parseQuote(AIP.tmaNorthernCentral), "TMA צפונית-מרכזית");
  near(byId("LL-TMA-LLBG-eastern").polygon, parseQuote(AIP.tmaEastern), "TMA מזרחית");
  near(byId("LL-TMA-LLBG-central").polygon, parseQuote(AIP.tmaCentral), "TMA מרכזית");
  near(byId("LL-CTR-LLER-N").partial_points, parseCompact(AIP.eilatN), "אילת צפון");
  near(byId("LL-CTR-LLER-S").partial_points, parseCompact(AIP.eilatS), "אילת דרום");
  ARPS.forEach(([id, txt, r]) => {
    const [p] = parseQuote(txt); const c = byId(id).circle;
    assert.ok(Math.abs(c.lat - p[0]) < 6e-7 && Math.abs(c.lon - p[1]) < 6e-7, id + " ARP");
    assert.equal(c.r_m, r, id + " רדיוס");
  });
  // 5 NM = 9,260 מ׳, 2 NM = 3,704 מ׳
  assert.equal(9260, 5 * 1852); assert.equal(3704, 2 * 1852);
  // המרת DMS: ערך ידוע ביד (32°06'22" = 32.106111…)
  assert.ok(Math.abs(dmsC("320622", "N") - (32 + 6 / 60 + 22 / 3600)) < 1e-12 && Math.abs(dmsC("0350540", "E") - (35 + 5 / 60 + 40 / 3600)) < 1e-12);
});

test("נתונים: שוני מפורסם — קודקודים משותפים של CTR נתב״ג וגזרות ה-TMA קרובים (עד 250 מ׳), ואינם זהים בכולם", () => {
  const ctr = byId("LL-CTR-LLBG").polygon, tv = D.items.filter(i => i.type === "TMA").flatMap(i => i.polygon);
  const dists = ctr.map(c => Math.min(...tv.map(t => vinv(c[0], c[1], t[0], t[1]).s)));
  assert.ok(Math.max(...dists) < 250 && Math.max(...dists) > 100, "מקסימום " + Math.max(...dists));
  assert.equal(dists.filter(d => d < 1).length, 3, "3 קודקודים זהים בדיוק");
  assert.ok(D.notes.some(n => /נתב״ג/.test(n) && /שניות קשת/.test(n)), "נרשם בהערות");
});

test("נתונים: גזרות ה-TMA אינן חופפות זו לזו (פירוק לריצוף) וכל גזרה צמודה לשכנה", () => {
  const S = D.items.filter(i => i.type === "TMA"), N = 360;
  const bb = [31.6, 32.4, 34.4, 35.6], inS = S.map(() => 0), pair = {};
  for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
    const la = bb[0] + (bb[1] - bb[0]) * (a + .5) / N, lo = bb[2] + (bb[3] - bb[2]) * (b + .5) / N, hit = [];
    S.forEach((s, k) => { if (pipLL(la, lo, s.polygon)) { inS[k]++; hit.push(k); } });
    for (let x = 0; x < hit.length; x++) for (let y = x + 1; y < hit.length; y++) { const key = hit[x] + "," + hit[y]; pair[key] = (pair[key] || 0) + 1; }
  }
  Object.entries(pair).forEach(([key, c]) => { const [x, y] = key.split(",").map(Number); assert.ok(c <= 0.01 * Math.min(inS[x], inS[y]), S[x].id + " חופפת " + S[y].id + ": " + c); });
  S.forEach(s => assert.ok(inS[S.indexOf(s)] > 200, s.id + " נדגמה"));
  const verts = D.items.filter(i => i.type === "TMA" || i.id === "LL-CTR-LLBG");
  S.forEach(s => {
    const shared = s.polygon.filter(p => verts.some(o => o !== s && o.polygon.some(q => Math.abs(p[0] - q[0]) < 1e-6 && Math.abs(p[1] - q[1]) < 1e-6))).length;
    assert.ok(shared >= 2, s.id + " קודקודים משותפים: " + shared);
  });
});

test("נתונים: בדיקות שפיות מול שדות תעופה אמיתיים (קואורדינטות ידועות בנפרד מה-AIP)", () => {
  const inside = (id, lat, lon) => assert.ok(pipLL(lat, lon, byId(id).polygon), id + " מכיל " + lat + "," + lon);
  inside("LL-CTR-LLBG", 32.0114, 34.8867);   // נתב״ג LLBG
  inside("LL-CTR-LLHA", 32.8094, 35.0431);   // חיפה LLHA
  assert.ok(!pipLL(32.0114, 34.8867, byId("LL-CTR-LLHA").polygon) && !pipLL(32.8094, 35.0431, byId("LL-CTR-LLBG").polygon));
  const within = (id, lat, lon, m) => { const c = byId(id).circle; assert.ok(vinv(c.lat, c.lon, lat, lon).s < m, id + " ARP קרוב לשדה: " + vinv(c.lat, c.lon, lat, lon).s); };
  within("LL-CTR-LLIB", 32.9809, 35.5719, 600);   // ראש פינה LLIB
  within("LL-CTR-LLHZ", 32.1800, 34.8333, 600);   // הרצליה LLHZ
  // ARP הרצליה מתחת לגזרת TMA "צפונית-חוף" (רצפה 2,500) ומחוץ ל-CTR נתב״ג
  assert.ok(pipLL(32.179444, 34.834444, byId("LL-TMA-LLBG-northern-beach").polygon));
  assert.ok(!pipLL(32.179444, 34.834444, byId("LL-CTR-LLBG").polygon));
  // שדה התעופה אילת-רמון (LLER) בתוך הפוליגון המקורב של CTR דרום
  assert.ok(pipLL(29.7237, 35.0114, byId("LL-CTR-LLER-S").partial_points));
});

/* ================================================================ */
/*                       גיאומטריה בסיסית                           */
/* ================================================================ */
test("גיאומטריה: segSegDist — חיתוך, נגיעה, קולינארי, מקביל, קצה", () => {
  const f = A.segSegDist;
  assert.equal(f(0, 0, 10, 10, 0, 10, 10, 0), 0, "חיתוך X");
  assert.equal(f(0, 0, 10, 0, 10, 0, 10, 5), 0, "נגיעה בקצה");
  assert.equal(f(0, 0, 10, 0, 5, 0, 15, 0), 0, "חפיפה קולינארית");
  assert.equal(f(0, 0, 10, 0, 0, 3, 10, 3), 3, "מקבילים");
  assert.equal(f(0, 0, 10, 0, 13, 4, 20, 4), 5, "קצה לקצה (3,4,5)");
  assert.equal(f(0, 0, 0, 0, 3, 4, 3, 4), 5, "שתי נקודות");
  assert.equal(f(0, 0, 10, 0, 5, 7, 5, 2), 2, "קטע מעל הקטע (T)");
  assert.equal(A.ptSegDist(5, 5, 0, 0, 10, 0), 5);
  assert.equal(A.ptSegDist(-3, 4, 0, 0, 10, 0), 5, "מעבר לקצה");
});

test("גיאומטריה: נקודה בפוליגון / מרחק לפוליגון / קו שבור מול פוליגון", () => {
  const sqr = [[0, 0], [10, 0], [10, 10], [0, 10]], L = [[0, 0], [4, 0], [4, 4], [0, 4], [0, 8], [8, 8], [8, 2], [10, 2], [10, 10], [-2, 10]];   // C-צורה מקוקעת (קעורה)
  assert.equal(A.pointInRing(5, 5, sqr), true); assert.equal(A.pointInRing(11, 5, sqr), false); assert.equal(A.pointInRing(-0.1, 5, sqr), false);
  assert.equal(A.distPointRing(5, 5, sqr), 0); assert.equal(A.distPointRing(10, 5, sqr), 0, "על הקצה"); assert.equal(A.distPointRing(13, 14, sqr), 5, "ממול הפינה (3,4)");
  assert.equal(A.distPointRing(20, 5, sqr), 10);
  const conc = [[0, 0], [10, 0], [10, 10], [6, 10], [6, 4], [4, 4], [4, 10], [0, 10]];   // U הפוכה: הנקודה בתוך החריץ מחוץ לצורה
  assert.equal(A.distPointRing(5, 8, conc), 1, "בתוך החריץ — מרחק לקיר (1)");
  assert.equal(A.distPointRing(5, 2, conc), 0, "בגוף הצורה");
  // קו שבור: חוצה בלי קודקוד בפנים → 0; כולו בפנים → 0; מחוץ → מרחק; פוליגון כולו בתוך הקו (קודקוד קרוב) → מרחק צלעות
  assert.equal(A.distLineRing([[-5, 5], [15, 5]], sqr), 0);
  assert.equal(A.distLineRing([[2, 2], [8, 8]], sqr), 0);
  assert.equal(A.distLineRing([[-5, 14], [15, 14]], sqr), 4);
  assert.equal(A.distLineRing([[13, -5], [13, 15]], sqr), 3);
  assert.equal(A.distLineRing([[12, 12], [12, 12]], sqr), Math.hypot(2, 2), "קו מנוון = נקודה");
  assert.equal(A.distLinePoint([[0, 0], [10, 0], [10, 10]], 5, 3), 3);
  assert.equal(A.distLinePoint([[0, 0], [10, 0], [10, 10]], 14, 4), 4);
});

test("גיאומטריה: ringProblems — בעיות צורה מזוהות ופוליגונים תקינים עוברים", () => {
  const ok = [[31, 34.5], [31, 34.6], [31.1, 34.6], [31.1, 34.5]];
  assert.deepEqual(A.ringProblems(ok), []);
  assert.deepEqual(A.ringProblems(A.normRing(ok.concat([ok[0]]))), [], "סגור במפורש");
  assert.ok(A.ringProblems([[31, 34.5], [31.1, 34.6], [31.1, 34.5], [31, 34.6]]).includes("self_intersect"), "עניבה");
  assert.ok(A.ringProblems([[31, 34.5], [31, 34.5], [31.1, 34.6], [31.1, 34.5]]).includes("dup"), "כפילות");
  assert.ok(A.ringProblems([[31, 34.5], [31.1, 34.5], [31.05, 34.5], [31.05, 34.6]]).includes("spike"), "קיפול 180°");
  assert.ok(A.ringProblems([[31, 34.5], [31.0001, 34.5001], [31, 34.5002]]).includes("area"), "שטח זעיר");
  assert.ok(A.ringProblems([[29.1, 34.1], [29.1, 35.9], [33.9, 35.9], [33.9, 34.1]]).includes("area"), "שטח עצום");
  assert.ok(A.ringProblems([[31, 34.5], [31.1, 34.6], [31.1, 34.5], [31, 34.6]]).length >= 1);
  assert.equal(A.normRing([[31, 34.5], [31, 34.6], [91, 34.6]]), null, "קודקוד מחוץ לתחום");
  assert.equal(A.normRing([[31, 34.5], [31, 34.6]]), null, "פחות משלושה");
  assert.equal(A.normRing([[31, 34.5], [31, NaN], [31.1, 34.6]]), null);
  assert.equal(A.normRing([[34.77, 32.1], [34.8, 32.2], [34.7, 32.3]]), null, "lat/lon הפוכים");
});

test("גיאומטריה: ההיטל מול Vincenty — שגיאה רדיאלית < 0.005%, בין נקודות < 0.01% (עד ~70 ק״מ מהמרכז)", () => {
  let seed = 12345;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let worstR = 0, worstP = 0, worstAbs = 0;
  [[32.0, 34.9], [29.6, 34.95], [33.1, 35.5], [31.0, 34.7]].forEach(([la0, lo0]) => {
    const P = A.makeProj(la0, lo0);
    for (let i = 0; i < 500; i++) {
      const a = [la0 + (rnd() - .5) * 0.9, lo0 + (rnd() - .5) * 1.0], b = [a[0] + (rnd() - .5) * 0.5, a[1] + (rnd() - .5) * 0.6], pa = P(a[0], a[1]), pb = P(b[0], b[1]);
      const sO = vinv(la0, lo0, a[0], a[1]).s, sP = vinv(a[0], a[1], b[0], b[1]).s;
      if (sO > 100) worstR = Math.max(worstR, Math.abs(Math.hypot(pa[0], pa[1]) - sO) / sO);
      if (sP > 100) { const e = Math.abs(Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) - sP); worstP = Math.max(worstP, e / sP); worstAbs = Math.max(worstAbs, e); }
    }
  });
  assert.ok(worstR < 5e-5, "רדיאלי " + worstR); assert.ok(worstP < 1e-4, "בין נקודות " + worstP); assert.ok(worstAbs < 5, "מוחלט " + worstAbs + " מ׳");
  const P = A.makeProj(32, 34.9); assert.deepEqual(P(32, 34.9), [0, 0]);
  const e = P(32, 34.91); assert.ok(Math.abs(e[0] - vinv(32, 34.9, 32, 34.91).s) < 0.01 && Math.abs(e[1]) < 0.1, "מזרח (הגאודזיה מתעקלת מעט צפונה): " + e);
  const n = P(32.01, 34.9); assert.ok(Math.abs(n[1] - vinv(32, 34.9, 32.01, 34.9).s) < 0.01 && Math.abs(n[0]) < 1e-6, "צפון ישר");
});

/* ================================================================ */
/*                    מקומות אמיתיים (נתוני ייצור)                   */
/* ================================================================ */
test("מקום: נתב״ג — בתוך CTR (קרקע), TMA ברצפה AMSL, controlled, lowerFtAgl=0", () => {
  const r = A.check(circle(32.0114, 34.8867, 300), D);
  assert.equal(r.ok, true); assert.equal(r.controlled, true); assert.equal(r.groundLevel, true); assert.equal(r.lowerFtAgl, 0);
  assert.deepEqual(ids(r.ctr), ["LL-CTR-LLBG"]); assert.equal(r.ctr[0].edgeM, 0); assert.equal(r.ctr[0].ground, true); assert.equal(r.ctr[0].floorFt, 0); assert.equal(r.ctr[0].ceilFt, 2000); assert.equal(r.ctr[0].cls, "D");
  assert.deepEqual(r.atz, []);
  assert.deepEqual(ids(r.tma).sort(), ["LL-TMA-LLBG-southern-beach", "LL-TMA-LLBG-southern-central"], "TMA מעל ה-CTR (רצפה AMSL) נספרות כחפיפה");
  assert.ok(r.tma.every(t => t.ground === false && t.floorFt === 2000));
  assert.equal(r.modeS, false); assert.deepEqual(r.tmz, []);
  assert.match(r.reasons[1], /^האזור נמצא בתוך: CTR נתב״ג \(קרקע–2,000 רגל\)/);
  assert.match(r.reasons[0], /אין מרחב TMZ, RMZ או Mode-S Veil בישראל \(AIP ישראל ENR 2\.2 — NIL\)/, "שורת ההפניה (ENR 2.2 NIL) ראשונה");
  assert.equal(r.source, "AIP ישראל, AIRAC 2/26 (26.11.2026)");
  assert.equal(r.complete, false, "הבדיקה אינה שלמה: מרחבים צבאיים בתרשים בלבד");
  assert.ok(r.gaps.some(g => /17 מרחבים/.test(g)) && r.gaps.some(g => /6 מרחבים בגבולות חלקיים/.test(g)) && r.gaps.some(g => /FIR/.test(g)));
});

test("מקום: שדה התעופה חיפה ← CTR חיפה בלבד; נתב״ג אינו מופיע", () => {
  const r = A.check(circle(32.8094, 35.0431, 500), D);
  assert.deepEqual(ids(r.ctr), ["LL-CTR-LLHA"]); assert.deepEqual(ids(r.tma), []); assert.deepEqual(ids(r.nearMargin), []);
  assert.equal(r.controlled, true); assert.equal(r.ctr[0].ceilFt, 3500); assert.match(r.reasons[1], /CTR חיפה \(קרקע–3,500 רגל\)/);
});

test("מקום: תל אביב — כיכר רבין בתוך CTR נתב״ג; חוף תל אביב במרווח הבטיחות של ה-CTR (אורקל Vincenty)", () => {
  const rabin = A.check(circle(32.0809, 34.7806, 100), D);
  assert.deepEqual(ids(rabin.ctr), ["LL-CTR-LLBG"]); assert.equal(rabin.controlled, true);
  const beach = A.check(circle(32.08, 34.76, 50), D);
  assert.deepEqual(ids(beach.ctr), [], "החוף מחוץ ל-CTR");
  const n = beach.nearMargin.find(x => x.id === "LL-CTR-LLBG");
  assert.ok(n, "ה-CTR במרווח הבטיחות"); assert.ok(n.edgeM > 0);
  const truth = distBoundary(32.08, 34.76, byId("LL-CTR-LLBG").polygon) - 50;
  assert.ok(Math.abs(n.edgeM - truth) <= 4, "מרחק " + n.edgeM + " מול אורקל " + truth);
  assert.ok(beach.reasons.some(x => /^במרווח הבטיחות \(1,000 מ׳\) מקצה האזור: .*CTR נתב״ג — \d+ מ׳/.test(x)), beach.reasons.join(" | "));
});

test("מקום: ירושלים — רק TMA מזרחית עם רצפה 6,000 רגל AMSL: controlled (אין נתוני גובה קרקע) אך לא groundLevel; הסף הגלובלי אינו מוכיח הפרדה", () => {
  const r = A.check(circle(31.7683, 35.2137, 200), D);
  assert.deepEqual(ids(r.ctr), []); assert.deepEqual(ids(r.atz), []); assert.deepEqual(ids(r.tma), ["LL-TMA-LLBG-eastern"]);
  assert.equal(r.controlled, true); assert.equal(r.groundLevel, false); assert.equal(r.lowerFtAgl, null);
  assert.equal(r.tma[0].ground, false); assert.equal(r.tma[0].floorFt, 6000);
  assert.ok(r.gaps.some(g => /^רצפת .*Eastern Sector.* מעל פני הים — אין נתוני גובה קרקע/.test(g)), r.gaps.join(" | "));
  assert.deepEqual(r.excluded, []);
  // ברירת המחדל לא הוכיחה הפרדה: 394 + 9,500 < ... לא — 9,894 > 6,000 ← נשארת; עם סף מקומי נמוך הרצפה מוכחת גבוהה
  const hi = A.check(circle(31.7683, 35.2137, 200), D, { terrainMaxFt: 3500 });
  assert.deepEqual(ids(hi.tma), []); assert.deepEqual(ids(hi.excluded), ["LL-TMA-LLBG-eastern"]); assert.equal(hi.excluded[0].reason, "floor_above_terrain");
  assert.equal(hi.controlled, false, "אחרי הפרדה מוכחת ואין עוד ממצא");
});

test("מקום: כפר סבא/הוד השרון — TMA צפונית-מרכזית (רצפה GND) → groundLevel גם בלי CTR", () => {
  const r = A.check(circle(32.15, 34.9667, 200), D);
  assert.deepEqual(ids(r.ctr), []); assert.deepEqual(ids(r.tma), ["LL-TMA-LLBG-northern-central"]);
  assert.equal(r.tma[0].ground, true); assert.equal(r.groundLevel, true); assert.equal(r.lowerFtAgl, 0); assert.equal(r.controlled, true);
  assert.ok(!r.gaps.some(g => /^רצפת/.test(g)), "אין הערת AMSL כשהרצפה על הקרקע");
});

test("מקום: מישור הנגב הרחוק (שדה בוקר) — לא מבוקר, modeS=false, אך complete=false והפערים מוצגים", () => {
  const r = A.check(circle(30.87, 34.78, 500), D);
  assert.equal(r.controlled, false); assert.equal(r.groundLevel, false); assert.equal(r.lowerFtAgl, null); assert.equal(r.modeS, false);
  ["ctr", "atz", "tma", "nearMargin", "proxy", "excluded"].forEach(k => assert.deepEqual(r[k], [], k));
  assert.equal(r.complete, false);
  assert.match(r.reasons[1], /^לא נמצאה חפיפה עם מרחב מבוקר שגבולותיו זמינים בפורמט דיגיטלי, ולא שדה תעופה בטווח 9\.3 ק״מ מקצה האזור\.$/);
  assert.ok(r.gaps.length >= 3 && r.gaps.length <= 10);
});

test("מקום: אילת — בתוך CTR דרום (פוליגון מקורב: approx=true) והערת קירוב", () => {
  const r = A.check(circle(29.5577, 34.9519, 200), D);
  assert.deepEqual(ids(r.ctr), ["LL-CTR-LLER-S"]); assert.equal(r.ctr[0].approx, true); assert.equal(r.ctr[0].partial, true); assert.equal(r.controlled, true);
  assert.ok(r.gaps.some(g => /^גבול CTR אילת-רמון מקורב/.test(g)), r.gaps.join(" | "));
  // יטבתה (צפון) — בתוך CTR דרום ולא בצפון (הגבול ב-29°53'35" ≈ 29.8931)
  const n = A.check(circle(29.95, 35.0, 200), D); assert.deepEqual(ids(n.ctr), ["LL-CTR-LLER-N"]);
});

test("מקום: ראש פינה — בתוך עיגול 5 NM (partial); נקודה 240 מ׳ מחוץ לעיגול במרווח הבטיחות", () => {
  const arp = byId("LL-CTR-LLIB").circle, inside = A.check(circle(32.9694, 35.5469, 300), D);
  assert.deepEqual(ids(inside.ctr), ["LL-CTR-LLIB"]); assert.equal(inside.ctr[0].partial, true); assert.equal(inside.ctr[0].approx, false);
  const p = vdir(arp.lat, arp.lon, 200, 9260 + 100 + 240), out = A.check(circle(p[0], p[1], 100), D);
  assert.deepEqual(ids(out.ctr), []); assert.deepEqual(ids(out.nearMargin), ["LL-CTR-LLIB"]);
  assert.ok(Math.abs(out.nearMargin[0].edgeM - 240) <= 3, String(out.nearMargin[0].edgeM));
});

test("מקום: ATZ — קציעות (2 NM), קרית שמונה, הבונים, מצדה, עין יהב, פיק: ARP בתוך; 100 מ׳ מעבר לרדיוס+מרווח — בחוץ", () => {
  ARPS.filter(a => a[0].startsWith("LL-ATZ")).forEach(([id, txt, r]) => {
    const c = byId(id).circle, res = A.check(circle(c.lat, c.lon, 100), D);
    assert.deepEqual(ids(res.atz), [id], id); assert.equal(res.atz[0].partial, id === "LL-ATZ-LLBO");
    const far = vdir(c.lat, c.lon, 77, r + 100 + 1000 + 100), fr = A.check(circle(far[0], far[1], 100), D);
    assert.ok(!ids(fr.atz).includes(id) && !ids(fr.nearMargin).includes(id), id + " רחוק");
  });
  assert.equal(byId("LL-ATZ-LLKZ").circle.r_m, 3704);
});

test("מקום: הרצליה — CTR (עיגול 3 ק״מ, partial) + TMA צפונית-חוף (AMSL)", () => {
  const r = A.check(circle(32.179444, 34.834444, 100), D);
  assert.deepEqual(ids(r.ctr), ["LL-CTR-LLHZ"]); assert.deepEqual(ids(r.tma), ["LL-TMA-LLBG-northern-beach"]); assert.equal(r.ctr[0].ceilFt, 2000);
});

test("מקום: מבט כללי — רק פריטים עם גבול דיגיטלי ממצאים; פריטי תרשים בלבד אינם יכולים להופיע ברשימות", () => {
  const all = [[32.0114, 34.8867], [32.8094, 35.0431], [31.7683, 35.2137], [29.5577, 34.9519], [30.859167, 34.443333], [32.98, 35.57], [31.329, 35.388], [32.17, 34.83]];
  all.forEach(([la, lo]) => {
    const r = A.check(circle(la, lo, 5000), D);
    [].concat(r.ctr, r.atz, r.tma, r.nearMargin).forEach(x => assert.ok(!x.id.startsWith("CHART-") && x.id !== "LL-ATZ-LLMG" && x.id !== "LL-ATZ-LLRZ" && x.id !== "LL-CTA-LLER", x.id));
  });
});

/* ================================================================ */
/*                      גבולות מרווח (אורקל)                         */
/* ================================================================ */
// מרכז נקודה במרחק dist מאמצע צלע edge של פוליגון, בכיוון החוצה (הצד שמחוץ לפוליגון)
function outsideCenter(ring, edge, dist) {
  const a = ring[edge], b = ring[(edge + 1) % ring.length], m = mid(a, b), brg = vinv(a[0], a[1], b[0], b[1]).a1;
  for (const turn of [90, -90]) { const q = vdir(m[0], m[1], (brg + turn + 360) % 360, 60); if (!pipLL(q[0], q[1], ring)) return { c: vdir(m[0], m[1], (brg + turn + 360) % 360, dist), brg: (brg + turn + 360) % 360, m, edgeBrg: brg }; }
  throw new Error("אין צד חיצוני");
}
const HAIFA = byId("LL-CTR-LLHA").polygon;   // צלע 6 (32.9456,35.0725)→(32.8258,34.9419): ארוכה (~17 ק״מ), פונה אל המפרץ — אין שם פריטים אחרים

test("מרווח: עיגול מול צלע CTR חיפה — 20 מ׳ בתוך המרווח ← nearMargin, 20 מ׳ מחוץ ← אין; edgeM מול אורקל ±4 מ׳", () => {
  const R = 300, ok = outsideCenter(HAIFA, 6, R + 1000 - 20), no = outsideCenter(HAIFA, 6, R + 1000 + 20);
  const truthOk = distBoundary(ok.c[0], ok.c[1], HAIFA) - R;
  assert.ok(Math.abs(truthOk - 980) < 10, "הבנייה (נורמל מנקודת אמצע) קרובה ל-980 מ׳ (" + truthOk.toFixed(1) + ")");
  const a = A.check(circle(ok.c[0], ok.c[1], R), D), b = A.check(circle(no.c[0], no.c[1], R), D);
  assert.deepEqual(ids(a.ctr), []); assert.deepEqual(ids(a.nearMargin), ["LL-CTR-LLHA"]);
  assert.ok(Math.abs(a.nearMargin[0].edgeM - truthOk) <= 1.5, "edgeM " + a.nearMargin[0].edgeM + " מול אורקל גאודזי " + truthOk.toFixed(2)); assert.equal(a.controlled, true);
  assert.deepEqual(ids(b.nearMargin), []); assert.deepEqual(ids(b.ctr), []); assert.equal(b.controlled, false);
  // מרחק 20 מ׳ מחוץ למרווח אך בתוך מרווח מוגדל; ומרווח מוקטן
  assert.deepEqual(ids(A.check(circle(no.c[0], no.c[1], R), D, { marginM: 1100 }).nearMargin), ["LL-CTR-LLHA"]);
  assert.deepEqual(ids(A.check(circle(ok.c[0], ok.c[1], R), D, { marginM: 900 }).nearMargin), []);
  assert.deepEqual(ids(A.check(circle(ok.c[0], ok.c[1], R), D, { marginM: 0 }).nearMargin), [], "מרווח 0: רק חפיפה");
  // גבול המרווח בדיוק: מוצאים (באורקל) את המרחק שבו הקצה במרחק 1,000 מ׳ בדיוק, ובודקים ±2 מ׳ ומרווח מותאם
  let dd = R + 1000; for (let k = 0; k < 4; k++) { const o = outsideCenter(HAIFA, 6, dd); dd += 1000 - (distBoundary(o.c[0], o.c[1], HAIFA) - R); }
  const at = x => { const o = outsideCenter(HAIFA, 6, dd + x); return circle(o.c[0], o.c[1], R); };
  assert.ok(Math.abs(distBoundary(...[outsideCenter(HAIFA, 6, dd).c].flat(), HAIFA) - R - 1000) < 0.3, "הנקודה על גבול המרווח לפי האורקל");
  assert.deepEqual(ids(A.check(at(-2), D).nearMargin), ["LL-CTR-LLHA"], "2 מ׳ בפנים"); assert.deepEqual(ids(A.check(at(+2), D).nearMargin), [], "2 מ׳ בחוץ");
  assert.deepEqual(ids(A.check(at(-2), D, { marginM: 1000 }).nearMargin), ["LL-CTR-LLHA"]); assert.deepEqual(ids(A.check(at(+2), D, { marginM: 1003 }).nearMargin), ["LL-CTR-LLHA"], "מרווח מותאם 1,003 מ׳");
  assert.deepEqual(ids(A.check(at(-2), D, { marginM: 997 }).nearMargin), [], "מרווח מותאם 997 מ׳ — 2 מ׳ בפנים לפי 1,000 אך מחוץ ל-997");
});

test("מרווח: חפיפה אמיתית — עיגול שקצהו חודר 20 מ׳ ל-CTR ← ctr; משיק מבחוץ 20 מ׳ ← nearMargin עם edgeM≈20", () => {
  const R = 400, inn = outsideCenter(HAIFA, 6, R - 20), out = outsideCenter(HAIFA, 6, R + 20);
  const a = A.check(circle(inn.c[0], inn.c[1], R), D), b = A.check(circle(out.c[0], out.c[1], R), D);
  assert.deepEqual(ids(a.ctr), ["LL-CTR-LLHA"]); assert.equal(a.ctr[0].edgeM, 0); assert.deepEqual(ids(a.nearMargin), []);
  assert.deepEqual(ids(b.ctr), []); assert.deepEqual(ids(b.nearMargin), ["LL-CTR-LLHA"]); assert.ok(Math.abs(b.nearMargin[0].edgeM - 20) <= 4, String(b.nearMargin[0].edgeM));
  assert.match(b.reasons[1], /^במרווח הבטיחות \(1,000 מ׳\) מקצה האזור: CTR חיפה — \d+ מ׳\./);
});

test("מרווח: עיגול מול עיגול ATZ מצדה — ±20 מ׳ סביב רדיוס+R+מרווח (מרחק גיאודטי מדויק)", () => {
  const c = byId("LL-ATZ-LLMZ").circle, R = 250;
  [[-20, true], [+20, false]].forEach(([delta, expectNear]) => {
    const p = vdir(c.lat, c.lon, 135, 3000 + R + 1000 + delta), r = A.check(circle(p[0], p[1], R), D);
    assert.equal(ids(r.nearMargin).includes("LL-ATZ-LLMZ"), expectNear, "דלתא " + delta);
    if (expectNear) assert.ok(Math.abs(r.nearMargin[0].edgeM - (1000 + delta)) <= 3, String(r.nearMargin[0].edgeM));
  });
  const p = vdir(c.lat, c.lon, 135, 3000 + R - 20), r = A.check(circle(p[0], p[1], R), D);
  assert.deepEqual(ids(r.atz), ["LL-ATZ-LLMZ"]);
});

test("מרווח: נתיב — צלע מקבילה, רוחב 150: ±20 מ׳ סביב halfWidth+מרווח; חפיפת נתיב חוצה צלע", () => {
  const hw = 150, along = vinv(HAIFA[6][0], HAIFA[6][1], HAIFA[7][0], HAIFA[7][1]);
  const mk = d => { const o = outsideCenter(HAIFA, 6, d), p1 = vdir(o.c[0], o.c[1], o.edgeBrg, 3000), p2 = vdir(o.c[0], o.c[1], (o.edgeBrg + 180) % 360, 3000); return route([p1, p2], hw); };
  const near = A.check(mk(hw + 1000 - 20), D), far = A.check(mk(hw + 1000 + 20), D);
  assert.deepEqual(ids(near.nearMargin), ["LL-CTR-LLHA"]);
  // אורקל: דגימת ציר הנתיב לאורך הגאודזיה והמרחק המינימלי לגבול הגאודזי פחות חצי הרוחב (הבנייה מקבילה רק בקירוב של כמה מטרים)
  const o0 = outsideCenter(HAIFA, 6, hw + 1000 - 20), q1 = vdir(o0.c[0], o0.c[1], o0.edgeBrg, 3000), q2 = vdir(o0.c[0], o0.c[1], (o0.edgeBrg + 180) % 360, 3000), qg = vinv(q1[0], q1[1], q2[0], q2[1]);
  let truthN = Infinity; for (let k = 0; k <= 30; k++) { const q = k === 0 ? q1 : vdir(q1[0], q1[1], qg.a1, qg.s * k / 30); truthN = Math.min(truthN, distBoundary(q[0], q[1], HAIFA) - hw); }
  assert.ok(Math.abs(truthN - 980) <= 10, "הבנייה מקבילה בקירוב (" + truthN + ")");
  assert.ok(Math.abs(near.nearMargin[0].edgeM - truthN) <= 4, near.nearMargin[0].edgeM + " מול אורקל " + truthN);
  assert.deepEqual(ids(far.nearMargin), []); assert.equal(far.controlled, false);
  assert.ok(along.s > 15000, "הצלע ארוכה מספיק (" + Math.round(along.s) + " מ׳)");
  const cross = A.check(mk(-1500), D);   // הקו נמצא 1.5 ק״מ בתוך ה-CTR (כל הנתיב בפנים — אין חיתוך צלע)
  assert.deepEqual(ids(cross.ctr), ["LL-CTR-LLHA"]);
});

test("מרווח: נתיב שחוצה את צלע ה-CTR (ללא קודקוד בתוך הפוליגון) ← ctr; נתיב שנשאר כולו בחוץ במרחק > מרווח ← אין", () => {
  const o = outsideCenter(HAIFA, 6, 3000), inside = vdir(o.m[0], o.m[1], (o.brg + 180) % 360, 3000);   // 3 ק״מ מחוץ ו-3 ק״מ בתוך, על הנורמל
  const cross = A.check(route([o.c, inside], 100), D);
  assert.deepEqual(ids(cross.ctr), ["LL-CTR-LLHA"]); assert.equal(cross.ctr[0].edgeM, 0); assert.ok(pipLL(inside[0], inside[1], HAIFA) && !pipLL(o.c[0], o.c[1], HAIFA));
  const through = A.check(route([vdir(o.m[0], o.m[1], o.brg, 3000), vdir(o.m[0], o.m[1], (o.brg + 180) % 360, 60000 > 9000 ? 9000 : 9000)], 50), D);   // 9 ק״מ פנימה — עדיין חותך
  assert.ok(ids(through.ctr).includes("LL-CTR-LLHA"));
  const out = A.check(route([vdir(o.m[0], o.m[1], o.brg, 3000), vdir(o.m[0], o.m[1], o.brg, 6000)], 100), D);
  assert.deepEqual(ids(out.ctr).concat(ids(out.nearMargin)), []);
  // פוליגון שלם בתוך חוצץ הנתיב: חצי-רוחב 30 ק״מ סביב קו שעובר במרכז CTR חיפה
  const big = A.check(route([[32.8, 35.0], [32.85, 35.05]], 30000), D);
  assert.ok(ids(big.ctr).includes("LL-CTR-LLHA"));
});

test("מרווח: קצה נתיב עגול (קפסולה) ולא מרובע — מרחק לעיגול ATZ ליד קצה הנתיב", () => {
  const c = byId("LL-ATZ-LLKZ").circle, r = 3704, hw = 300, a = 4000, b = 2661;
  // E: a מטר מערבית ל-C ו-b מטר דרומית לה (קירוב מישורי; הנתיב נמשך מערבה מ-E)
  const east = vdir(c.lat, c.lon, 270, a), E = vdir(east[0], east[1], 180, b), W = vdir(E[0], E[1], 270, 6000);
  const res = A.check(route([W, E], hw), D), expected = Math.hypot(a, b) - r - hw;   // כ-800 מ׳ (מרובע היה ≈ 941)
  assert.deepEqual(ids(res.nearMargin), ["LL-ATZ-LLKZ"]);
  const truth = vinv(E[0], E[1], c.lat, c.lon).s - r - hw;
  assert.ok(Math.abs(res.nearMargin[0].edgeM - truth) <= 3, res.nearMargin[0].edgeM + " מול " + truth);
  assert.ok(Math.abs(truth - expected) < 10 && truth > 700 && truth < 900, String(truth));
});

test("מרווח: נתיב מול עיגול — העיגול כולו בתוך חוצץ הנתיב וקו הנתיב מחוץ לעיגול", () => {
  const c = byId("LL-ATZ-LLKS").circle, p1 = vdir(c.lat, c.lon, 0, 3500), p2 = vdir(p1[0], p1[1], 90, 8000), r = A.check(route([p1, p2], 4000), D);
  assert.deepEqual(ids(r.atz), ["LL-ATZ-LLKS"], "מרחק קו→מרכז 3.5 ק״מ ≤ 4 ק״מ+3 ק״מ");
});

/* ================================================================ */
/*                        רצפות GND / AMSL                           */
/* ================================================================ */
test("רצפות: GND נספרת בכל גובה; AMSL נספרת כחפיפה בלי הוכחת הפרדה; סף גלובלי מוכיח הפרדה רק ל-AMSL", () => {
  const data = synth([
    sitem("G", "CTR", { polygon: sq(31.0, 34.6, 0.05) }),
    sitem("A", "TMA", { polygon: sq(31.0, 34.8, 0.05) }, { floor: { ft: 12000, datum: "AMSL", text: "12000" }, ceiling: { ft: 20000, datum: "AMSL", text: "x" } }),
    sitem("B", "TMA", { polygon: sq(31.0, 35.0, 0.05) }, { floor: { ft: 2500, datum: "AMSL", text: "2500" } })
  ]);
  const at = (lon, h, o) => A.check(circle(31.0, lon, 100, { heightM: h }), data, o);
  [0, 1, 120, 5000, 100000].forEach(h => { const r = at(34.6, h); assert.deepEqual(ids(r.ctr), ["G"], "גובה " + h); assert.equal(r.groundLevel, true); });
  const hi = at(34.8, 120);   // רצפה 12,000 ≥ 394 + 9,500 ← הוכחת הפרדה
  assert.deepEqual(ids(hi.tma), []); assert.deepEqual(ids(hi.excluded), ["A"]); assert.equal(hi.controlled, false);
  assert.equal(hi.excluded[0].floorFt, 12000);
  const hh = at(34.8, 5000);   // 16,404 ft גובה — הרצפה אינה גבוהה מהסף ← נספרת
  assert.deepEqual(ids(hh.tma), ["A"]); assert.equal(hh.controlled, true); assert.equal(hh.groundLevel, false); assert.equal(hh.lowerFtAgl, null);
  const edge1 = at(34.8, (12000 - 9500) / 3.28084 + 1), edge2 = at(34.8, (12000 - 9500) / 3.28084 - 1);   // סביב הסף
  assert.deepEqual(ids(edge1.tma), ["A"], "טיפה מעל הסף ← נספרת"); assert.deepEqual(ids(edge2.excluded), ["A"], "טיפה מתחת לסף ← מוכחת הפרדה");
  const low = at(35.0, 120); assert.deepEqual(ids(low.tma), ["B"]); assert.equal(low.controlled, true);
  assert.ok(low.gaps.some(g => /^רצפת B מעל פני הים/.test(g)));
  assert.deepEqual(ids(at(35.0, 120, { terrainMaxFt: 1500 }).excluded), ["B"], "סף מקומי 1,500 ← 394+1,500 < 2,500");
  assert.deepEqual(ids(at(35.0, 120, { terrainMaxFt: 2200 }).tma), ["B"], "394+2,200 > 2,500 ← נספרת");
  // גובה חסר/לא תקין ← אין הוכחה בכלל (נספרת), והפער מדווח
  [undefined, null, NaN, -1, "120", Infinity, 1e9].forEach(h => { const r = A.check(circle(31.0, 34.8, 100, { heightM: h }), data); assert.deepEqual(ids(r.tma), ["A"], String(h)); assert.ok(r.gaps.some(g => /גובה הפעילות חסר או לא תקין/.test(g))); });
});

test("רצפות: רצפה חסרה / לא ידועה / פגומה ← קרקע (שמרני); תקרה לעולם לא מוציאה פריט", () => {
  const mk = (id, floor, ceiling, lon) => sitem(id, "CTR", { polygon: sq(31.0, lon, 0.05) }, { floor, ceiling });
  const data = synth([
    mk("n1", { ft: null, datum: "GND", text: "?" }, { ft: 100, datum: "AMSL", text: "x" }, 34.5), mk("n2", null, null, 34.7), mk("n3", { ft: "x", datum: "AMSL" }, { ft: -5 }, 34.9),
    mk("n4", { ft: 3000, datum: "GND" }, { ft: 50, datum: "AMSL", text: "x" }, 35.1), mk("n5", { ft: -10, datum: "AMSL" }, {}, 35.3)
  ]);
  [34.5, 34.7, 34.9, 35.1, 35.3].forEach(lon => { const r = A.check(circle(31.0, lon, 50, { heightM: 5000 }), data); assert.equal(r.ctr.length, 1, "lon " + lon); assert.equal(r.ctr[0].ground, true); assert.equal(r.groundLevel, true); assert.equal(r.lowerFtAgl, 0); });
  assert.equal(A.check(circle(31.0, 34.5, 50, { heightM: 5000 }), data).ctr[0].ceilFt, 100, "תקרה 100 רגל ועדיין נספר גם בגובה 5,000 מ׳");
});

/* ================================================================ */
/*                          כלל הקרבה (proxy)                        */
/* ================================================================ */
const af = (d, o) => Object.assign({ d, type: "aerodrome", name: "Nevatim", icao: "LLNV", inactive: false, id: "way/1" }, o || {});
const NEG = [30.87, 34.78];   // אזור ללא פריטים (נגב) — כל הממצא בבדיקות הבאות הוא ה-proxy בלבד

test("proxy: שדה צבאי במרחק 9.2 ק״מ מקצה האזור ← controlled; 9.4 ק״מ ← לא (גבול 9.3 ק״מ = 5 NM)", () => {
  const R = 500, near = A.check(circle(NEG[0], NEG[1], R, { airfields: [af(R + 9200)] }), D), far = A.check(circle(NEG[0], NEG[1], R, { airfields: [af(R + 9400)] }), D);
  assert.equal(near.controlled, true); assert.equal(near.proxy.length, 1); assert.equal(near.proxy[0].name, "Nevatim"); assert.equal(near.proxy[0].edgeM, 9200); assert.equal(near.proxy[0].icao, "LLNV");
  assert.equal(near.groundLevel, true); assert.equal(near.lowerFtAgl, 0);
  assert.match(near.reasons[1], /^גבולות המרחב אינם זמינים בפורמט דיגיטלי — הוחל קרבה לשדה תעופה כחלופה שמרנית: Nevatim — 9\.2 ק״מ מקצה האזור\.$/);
  assert.equal(far.controlled, false); assert.equal(far.proxy.length, 0);
  // בדיוק על הגבול (כולל) ועל ידו
  assert.equal(A.check(circle(NEG[0], NEG[1], R, { airfields: [af(R + 9300)] }), D).proxy.length, 1, "9,300 בדיוק ← כולל");
  assert.equal(A.check(circle(NEG[0], NEG[1], R, { airfields: [af(R + 9301)] }), D).proxy.length, 0, "9,301 ← לא");
  // המרחק הוא מקצה האזור: d קטן מ-R ← edge 0
  assert.equal(A.check(circle(NEG[0], NEG[1], R, { airfields: [af(10)] }), D).proxy[0].edgeM, 0);
  // אופציה proxyM
  assert.equal(A.check(circle(NEG[0], NEG[1], R, { airfields: [af(R + 9400)] }), D, { proxyM: 10000 }).proxy.length, 1);
  assert.equal(A.check(circle(NEG[0], NEG[1], R, { airfields: [af(R + 9200)] }), D, { proxyM: 9000 }).proxy.length, 0);
  assert.equal(A.check(circle(NEG[0], NEG[1], R, { airfields: [af(R + 9200)] }), D, { proxyM: 9000 }).controlled, false);
});

test("proxy: סוגים (aerodrome, heliport כן; helipad לא), לא פעיל נספר כברירת מחדל, מיון וקיצור", () => {
  const R = 100, run = (list, o) => A.check(circle(NEG[0], NEG[1], R, { airfields: list }), D, o);
  assert.equal(run([af(R + 1000, { type: "heliport", name: "H" })]).proxy.length, 1);
  assert.equal(run([af(R + 1000, { type: "helipad", name: "pad" })]).proxy.length, 0);
  assert.equal(run([af(R + 1000, { type: "helipad" })]).controlled, false);
  assert.equal(run([af(R + 1000, { type: "weird" }), af(R + 1000, { type: 5 }), af(R + 1000, { type: undefined })]).proxy.length, 0);
  assert.equal(run([af(R + 1000, { inactive: true })]).proxy.length, 1, "לא פעיל — שמרני");
  assert.equal(run([af(R + 1000, { inactive: true })], { proxyIgnoreInactive: true }).proxy.length, 0);
  assert.equal(run([af(R + 1000, { type: "helipad" })], { proxyTypes: ["helipad"] }).proxy.length, 1);
  const many = Array.from({ length: 30 }, (_, i) => af(R + 500 + i * 10, { name: "A" + i }));
  const r = run(many);
  assert.equal(r.proxy.length, 20); assert.deepEqual(r.proxy.map(p => p.name).slice(0, 3), ["A0", "A1", "A2"], "ממוין לפי מרחק"); assert.match(r.reasons[1], /ועוד/);
  assert.equal(run([af(R + 7000, { name: "Far" }), af(R + 2000, { name: "Near" })]).proxy[0].name, "Near");
  assert.equal(run([af(R + 2000, { name: "", icao: "LLXX" })]).proxy[0].name, "LLXX");
  assert.equal(run([af(R + 2000, { name: "", icao: "" })]).proxy[0].name, "ללא שם");
});

test("proxy: רשימת שדות חסרה/פגומה ← controlled אינו false (null) והפער מדווח; ממצא קיים נשמר true", () => {
  [undefined, null, "x", {}, 5].forEach(a => { const r = A.check({ area: { kind: "circle", lat: NEG[0], lon: NEG[1], R: 100 }, heightM: 120, airfields: a }, D); assert.equal(r.controlled, null, String(a)); assert.ok(r.gaps.some(g => /נתוני שדות התעופה חסרים/.test(g))); assert.equal(r.complete, false); assert.equal(r.groundLevel, null); });
  const bad = A.check(circle(NEG[0], NEG[1], 100, { airfields: [af(500), null, { d: NaN }, { d: -1 }, "x", { type: "aerodrome" }] }), D);
  assert.equal(bad.controlled, true, "הרשומה התקינה נמצאה"); assert.ok(bad.gaps.some(g => /^5 רשומות שדה תעופה פגומות/.test(g)));
  const bad2 = A.check(circle(NEG[0], NEG[1], 100, { airfields: [null] }), D); assert.equal(bad2.controlled, null);
  const inCtr = A.check({ area: { kind: "circle", lat: 32.0114, lon: 34.8867, R: 100 }, heightM: 120 }, D); assert.equal(inCtr.controlled, true, "ממצא גיאומטרי גובר על חוסר ברשימה");
  const huge = A.check(circle(NEG[0], NEG[1], 100, { airfields: new Array(20001).fill(af(500)) }), D); assert.equal(huge.controlled, null);
  assert.equal(A.check(circle(NEG[0], NEG[1], 100, { airfields: new Array(20000).fill(af(500)) }), D).proxy.length, 20);
});

test("proxy: כיסוי הסריקה — R+9.3 ק״מ מעבר ל-airfield_scan_m (15 ק״מ) ← controlled=null והפער מדווח", () => {
  const small = A.check(circle(NEG[0], NEG[1], 5700), D); assert.equal(small.controlled, false, "5.7+9.3=15.0 ≤ 15");
  const big = A.check(circle(NEG[0], NEG[1], 5701), D); assert.equal(big.controlled, null); assert.ok(big.gaps.some(g => /^רשימת השדות מכסה 15\.0 ק״מ מציר האזור/.test(g)), big.gaps.join("|")); assert.equal(big.complete, false);
  assert.equal(A.check(circle(NEG[0], NEG[1], 5701), D, { airfieldScanM: 30000 }).controlled, false);
  const hit = A.check(circle(NEG[0], NEG[1], 8000, { airfields: [af(8000 + 100)] }), D); assert.equal(hit.controlled, true);
  const rt = A.check(route([[30.8, 34.7], [30.9, 34.8]], 6000), D); assert.equal(rt.controlled, null, "נתיב: halfWidth 6 ק״מ");
});

test("proxy: שדה בתוך עיגול ה-CTR הידוע לא מוסיף רעש כשהשדות ריקים; וגם נספר כשהם ניתנים", () => {
  const r = A.check(circle(32.0114, 34.8867, 300, { airfields: [af(0, { name: "Ben Gurion", icao: "LLBG" })] }), D);
  assert.equal(r.proxy.length, 1); assert.deepEqual(ids(r.ctr), ["LL-CTR-LLBG"]); assert.ok(r.reasons.length >= 3 && r.reasons.length <= 4);
});

/* ================================================================ */
/*                        קלט עוין וקצה                              */
/* ================================================================ */
test("עוין: קלט לא תקין ← שגיאה מבוקרת (לא זורק), מבנה airCheck שמרני עם null", () => {
  const circ = { kind: "circle", lat: 32, lon: 34.8, R: 100 };
  const cases = [
    [undefined, "bad_input"], [null, "bad_input"], [0, "bad_input"], [1, "bad_input"], ["x", "bad_input"], [[], "bad_input"], [true, "bad_input"], [() => 1, "bad_input"], [{}, "bad_input"],
    [{ area: null }, "bad_input"], [{ area: {} }, "bad_input"], [{ area: { kind: "circle" } }, "bad_input"], [{ area: { kind: "poly" } }, "bad_input"], [{ area: "circle" }, "bad_input"],
    [{ area: { ...circ, lat: NaN } }, "bad_input"], [{ area: { ...circ, lon: Infinity } }, "bad_input"], [{ area: { ...circ, R: NaN } }, "bad_input"], [{ area: { ...circ, R: Infinity } }, "bad_input"],
    [{ area: { ...circ, R: 0 } }, "bad_input"], [{ area: { ...circ, R: -5 } }, "bad_input"], [{ area: { ...circ, R: 100001 } }, "bad_input"], [{ area: { ...circ, R: 1e12 } }, "bad_input"], [{ area: { ...circ, R: "100" } }, "bad_input"],
    [{ area: { ...circ, lat: "32" } }, "bad_input"], [{ area: { ...circ, lat: null } }, "bad_input"], [{ area: { ...circ, R: undefined } }, "bad_input"], [{ area: { ...circ, R: [100] } }, "bad_input"],
    [{ area: { ...circ, lat: 51.5, lon: -0.1 } }, "out_of_coverage"], [{ area: { ...circ, lat: 34.8, lon: 32 } }, "out_of_coverage"], [{ area: { ...circ, lat: 28.9 } }, "out_of_coverage"], [{ area: { ...circ, lon: 36.3 } }, "out_of_coverage"], [{ area: { ...circ, lat: 91 } }, "out_of_coverage"], [{ area: { ...circ, lat: 33.7 } }, "out_of_coverage"],
    [{ area: { kind: "route" } }, "bad_input"], [{ area: { kind: "route", pts: [[32, 34.8]], halfWidth: 100 } }, "bad_input"], [{ area: { kind: "route", pts: [], halfWidth: 100 } }, "bad_input"], [{ area: { kind: "route", pts: "ab", halfWidth: 100 } }, "bad_input"],
    [{ area: { kind: "route", pts: [[32, 34.8], [32.1, 34.9]], halfWidth: 0 } }, "bad_input"], [{ area: { kind: "route", pts: [[32, 34.8], [32.1, 34.9]], halfWidth: NaN } }, "bad_input"], [{ area: { kind: "route", pts: [[32, 34.8], [32.1, 34.9]], halfWidth: -1 } }, "bad_input"], [{ area: { kind: "route", pts: [[32, 34.8], [32.1, 34.9]], halfWidth: 1e9 } }, "bad_input"],
    [{ area: { kind: "route", pts: [[32, 34.8], [32.1, NaN]], halfWidth: 100 } }, "bad_input"], [{ area: { kind: "route", pts: [[32, 34.8], null], halfWidth: 100 } }, "bad_input"], [{ area: { kind: "route", pts: [[32, 34.8], [32.1]], halfWidth: 100 } }, "bad_input"], [{ area: { kind: "route", pts: [[32, 34.8], ["32.1", 34.9]], halfWidth: 100 } }, "bad_input"],
    [{ area: { kind: "route", pts: [[32, 34.8], [40, 34.9]], halfWidth: 100 } }, "out_of_coverage"], [{ area: { kind: "route", pts: new Array(1000000).fill([32, 34.8]), halfWidth: 100 } }, "bad_input"], [{ area: { kind: "route", pts: new Array(5001).fill([32, 34.8]), halfWidth: 100 } }, "bad_input"]
  ];
  cases.forEach(([inp, code], i) => assertFailShape(A.check(inp, D), code), "מקרה");
  cases.forEach(([inp, code], i) => { const r = A.check(inp, D); assert.equal(r.error, code, "מקרה " + i + ": " + JSON.stringify(inp === undefined ? "undef" : String(inp).slice(0, 40))); });
  assert.equal(A.check(circle(32, 34.8, 100000), D).ok, true, "R=100,000 עדיין תקין");
  assert.equal(A.check(circle(29.0, 34.0, 100), D).ok, true, "פינת תחום הכיסוי");
  assert.equal(A.check(circle(33.6, 36.2, 100), D).ok, true);
});

test("עוין: נתיב ארוך (5,000 נקודות) עובד מהר; getters שזורקים / prototype / אובייקטים מוזרים ← בלי חריגה", () => {
  const pts = Array.from({ length: 5000 }, (_, i) => [31.0 + i * 1e-5, 34.7 + (i % 2) * 1e-4]);
  const t0 = Date.now(), r = A.check(route(pts, 50), D); assert.equal(r.ok, true); assert.ok(Date.now() - t0 < 4000, "זמן " + (Date.now() - t0));
  const g = circle(32, 34.8, 100); Object.defineProperty(g.area, "R", { get() { throw new Error("boom"); } }); assertFailShape(A.check(g, D), "internal");
  const g2 = circle(32, 34.8, 100, { airfields: [{ get d() { throw new Error("boom"); }, type: "aerodrome" }] }); assertFailShape(A.check(g2, D), "internal");
  const g3 = circle(32, 34.8, 100, { airfields: [{ d: 100, type: "aerodrome", name: { toString() { throw new Error("x"); } } }] }); const r3 = A.check(g3, D); assert.equal(r3.ok, true); assert.equal(r3.proxy[0].name, "ללא שם");
  const p = JSON.parse('{"area":{"kind":"circle","lat":30.87,"lon":34.78,"R":100,"__proto__":{"R":1,"kind":"route"}},"heightM":120,"airfields":[],"constructor":{"x":1}}'); const rp = A.check(p, D); assert.equal(rp.ok, true); assert.equal(rp.controlled, false);
  const arr = [1, 2, 3]; arr.area = { kind: "circle", lat: 30.87, lon: 34.78, R: 100 }; assert.equal(A.check(arr, D).ok, true, "מערך עם שדות — גישה תקינה, בלי קריסה");
  assert.equal(Object.prototype.polluted, undefined);
});

test("עוין: opts לא תקין ← ברירות מחדל זהות לתוצאה בלי opts", () => {
  const base = JSON.stringify(A.check(circle(32.08, 34.76, 50), D));
  [undefined, null, 5, "x", [], { marginM: NaN }, { marginM: -5 }, { marginM: Infinity }, { marginM: "1000" }, { marginM: 1e12 }, { proxyM: -1 }, { proxyM: NaN }, { terrainMaxFt: -1 }, { terrainMaxFt: NaN }, { airfieldScanM: 0 }, { staleDays: NaN }, { nowMs: "x" }, { proxyTypes: "x" }].forEach(o => assert.equal(JSON.stringify(A.check(circle(32.08, 34.76, 50), D, o)), base, JSON.stringify(o)));
});

test("עוין: נתונים לא תקינים ← bad_data; פריט פגום מוחמר ל-controlled=null (לא false) ומדווח", () => {
  const huge = { items: new Array(501).fill(0).map((_, i) => sitem("i" + i, "CTR", { polygon: sq(31, 34.5, 0.05) })) };
  [undefined, null, 0, "x", [], {}, { items: {} }, { items: [] }, { items: [null, 5, "x"] }, { items: [{ id: "a", type: "NOPE" }] }, huge].forEach((d, i) => assertFailShape(A.check(circle(32, 34.8, 100), d), "bad_data"));
  // פריט אחד תקין ואחרים פגומים: הפגומים מדווחים; בלי ממצא ← null
  const mixed = synth([sitem("ok", "CTR", { polygon: sq(31, 34.5, 0.05) }), sitem("bad1", "CTR", { polygon: [[31, 34.5], [31, NaN], [31.1, 34.6]] }), sitem("bad2", "ATZ", { circle: { lat: 31, lon: 34.9, r_m: -5 } }), { id: "bad3", type: "CTR" }, null, sitem("bad4", "XYZ", { polygon: sq(31, 35, 0.05) })]);
  const quiet = A.check(circle(31.0, 35.4, 100), mixed);
  assert.equal(quiet.controlled, null); assert.ok(quiet.gaps.some(g => /^4 פריטים בקובץ נתוני המרחב האווירי פגומים/.test(g)), quiet.gaps.join("|")); assert.equal(quiet.complete, false);
  const hit = A.check(circle(31.0, 34.5, 100), mixed); assert.equal(hit.controlled, true); assert.deepEqual(ids(hit.ctr), ["ok"]);
  assert.deepEqual(A.validateData(mixed).map(p => p.code).sort(), ["circle", "item", "polygon", "type"].sort());
  // חיתוך עצמי / כפילות / שטח / מחוץ לתחום ← הפריט פגום; עיגול נפילה (circle תקין כשהפוליגון פגום)
  const bow = [[31, 34.5], [31.1, 34.6], [31.1, 34.5], [31, 34.6]];
  assert.deepEqual(A.validateData(synth([sitem("a", "CTR", { polygon: bow }), sitem("b", "CTR", { polygon: sq(31, 34.5, 0.05) })])).map(p => p.id), ["a"]);
  assert.deepEqual(A.validateData(synth([sitem("a", "CTR", { polygon: [[40, 34.5], [31, 34.6], [31.1, 34.5]] }), sitem("b", "CTR", { polygon: sq(31, 34.5, 0.05) })])).map(p => p.id), ["a"]);
  const fb = synth([sitem("fb", "ATZ", { polygon: bow, circle: { lat: 31, lon: 34.9, r_m: 3000 } })]);
  assert.equal(A.check(circle(31, 34.9, 100), fb).atz.length, 1, "עיגול תקין משמש כשהפוליגון פגום"); assert.equal(A.validateData(fb).length, 1);
  assert.deepEqual(A.validateData(synth([sitem("c", "ATZ", { circle: { lat: 31, lon: 34.9, r_m: 50001 } }), sitem("d", "ATZ", { circle: { lat: 41, lon: 34.9, r_m: 3000 } })])).map(p => p.id), ["c", "d"]);
});

test("עוין: מחרוזות — שמות שדה עוינים מנוקים (בקרה/כיוון/אורך), אין HTML נשמר כפקודה (רק טקסט)", () => {
  const nm = "<script>alert(1)</script>\u202E\u0000evil\n" + "x".repeat(500), r = A.check(circle(30.87, 34.78, 100, { airfields: [af(500, { name: nm, icao: "\u202Ebad" })], hint: "\u202E<b>" + "h".repeat(500) }), D);
  assert.ok(r.proxy[0].name.length <= 60 && !/[\u0000-\u001f\u202a-\u202e]/.test(r.proxy[0].name), r.proxy[0].name);
  assert.ok(r.hint.length <= 80 && !/[\u0000-\u001f\u202a-\u202e]/.test(r.hint));
  assert.ok(r.reasons.every(x => x.length <= 240 && !/[\u0000-\u001f\u202a-\u202e]/.test(x)));
  assert.equal(A.check(circle(30.87, 34.78, 100, { hint: { toString() { return "x"; } } }), D).hint, "", "hint שאינו מחרוזת מתעלמים");
});

/* ================================================================ */
/*                       חוזה הפלט והתאמה לצרכן                      */
/* ================================================================ */
test("חוזה: צורת התוצאה, סדר דטרמיניסטי, אי-שינוי של הקלט והנתונים, אין מצב משותף בין קריאות", () => {
  const inp = deepFreeze(circle(32.0114, 34.8867, 3000, { airfields: [af(2000, { name: "Ben Gurion" })] })), data = deepFreeze(clone(D));
  const a = A.check(inp, data), b = A.check(inp, data);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.deepEqual(Object.keys(a).sort(), ["atz", "complete", "controlled", "covered", "ctr", "excluded", "gaps", "groundLevel", "hint", "lowerFtAgl", "marginM", "modeS", "modeSRef", "nearMargin", "ok", "proxy", "proxyM", "reasons", "source", "stats", "terrainMaxFt", "tma", "tmz"]);
  assert.equal(typeof a.controlled, "boolean"); assert.equal(a.modeS, false); assert.equal(a.marginM, 1000); assert.equal(a.proxyM, 9300);
  [a.ctr, a.atz, a.tma, a.nearMargin].forEach(list => list.forEach(x => { assert.equal(typeof x.name, "string"); assert.ok(Number.isInteger(x.edgeM) && x.edgeM >= 0); assert.deepEqual(Object.keys(x).sort(), ["approx", "cls", "ceilFt", "edgeM", "floorFt", "ground", "he", "id", "name", "nameEn", "page", "pageDate", "partial", "type"].sort()); }));
  [a.ctr, a.atz, a.tma, a.nearMargin].forEach(list => assert.deepEqual(list.map(x => x.edgeM), list.map(x => x.edgeM).slice().sort((p, q) => p - q), "ממוין"));
  assert.ok(a.reasons.length >= 2 && a.reasons.length <= 4 && a.reasons.every(s => s.length <= 240 && /[\u0590-\u05ff]/.test(s)));
  assert.ok(a.gaps.length <= 10 && a.gaps.every(s => s.length <= 300 && /[\u0590-\u05ff]/.test(s)));
  assert.ok(typeof A.VERSION === "string" && A.DEFAULTS.marginM === 1000 && A.DEFAULTS.proxyM === 9300 && Object.isFrozen(A.DEFAULTS));
  // נימוקים: עובדות בלבד, בלי הוראות למטיס
  const text = a.reasons.concat(a.gaps).join(" ");
  assert.ok(!/(יש ל|עליך|אסור|חובה ל|נא |בבקשה|אנא|מומלץ|כדאי)/.test(text), "אין ניסוח הוראות: " + text);
  const f = A.check(circle(0, 0, 1), D); assert.equal(f.ok, false); assert.ok(f.reasons.every(s => !/(יש ל|עליך|אסור)/.test(s)));
});

test("חוזה: מרווח ברירת מחדל 1,000 מ׳, סדר ממצאים, מקרה ללא ממצא, מחרוזות מספרים, קרבה+חפיפה יחד", () => {
  const r = A.check(circle(32.08, 34.76, 50, { airfields: [af(5000)] }), D);
  assert.deepEqual(ids(r.tma), ["LL-TMA-LLBG-southern-sea-route"]); assert.ok(r.nearMargin.length >= 1);
  const all = r.ctr.concat(r.atz, r.tma, r.nearMargin); assert.ok(all.every(x => x.edgeM <= 1000));
  assert.equal(r.reasons.length, 4, "חפיפה + מרווח + proxy + TMZ");
  assert.match(r.reasons[0], /^אין מרחב TMZ/); assert.match(r.reasons[1], /^האזור נמצא בתוך: /); assert.match(r.reasons[2], /^במרווח הבטיחות/); assert.match(r.reasons[3], /^גבולות המרחב אינם זמינים בפורמט דיגיטלי/);
  assert.equal(A.check(circle(32.08, 34.76, 50), D, { marginM: 0 }).nearMargin.length, 0);
  const wide = A.check(circle(30.87, 34.78, 50), D, { marginM: 100000 }); assert.ok(wide.nearMargin.length > 3, "מרווח עצום מוסיף פריטים קרובים");
});

test("חוזה: נתונים ללא tmz=none ← modeS=null (לא false) ופער; tmz.ref ב-reason; edition כמקור; פער ישנות כשמועבר nowMs", () => {
  const d = synth([sitem("ok", "CTR", { polygon: sq(31, 34.5, 0.05) })]);
  const r = A.check(circle(31, 35.4, 100), d); assert.equal(r.modeS, false); assert.match(r.reasons[0], /\(REF-NIL\)/); assert.equal(r.source, "בדיקה");
  [undefined, null, { status: "present" }, { status: "NONE" }, 5, "none"].forEach(t => { const x = clone(d); x.tmz = t; const rr = A.check(circle(31, 35.4, 100), x); assert.equal(rr.modeS, null, JSON.stringify(t)); assert.ok(rr.gaps.some(g => /TMZ \/ Mode-S Veil חסרים/.test(g))); assert.match(rr.reasons[0], /לא נקבע/); });
  const x = clone(d); delete x.edition; assert.equal(A.check(circle(31, 35.4, 100), x).source, "AIP ישראל");
  const fresh = A.check(circle(31, 35.4, 100), d, { nowMs: Date.parse("2026-12-18") }), stale = A.check(circle(31, 35.4, 100), d, { nowMs: Date.parse("2027-06-01") });
  assert.ok(!fresh.gaps.some(g => /נשלפו לפני/.test(g))); assert.ok(stale.gaps.some(g => /^נתוני המרחב האווירי נשלפו לפני 166 ימים \(בדיקה\)/.test(g)), stale.gaps.join("|"));
  assert.ok(!A.check(circle(31, 35.4, 100), d, { nowMs: Date.parse("2027-06-01"), staleDays: 200 }).gaps.some(g => /נשלפו לפני/.test(g)));
  assert.ok(!A.check(circle(31, 35.4, 100), d).gaps.some(g => /נשלפו לפני/.test(g)), "בלי nowMs — אין בדיקת ישנות (טהור)");
  assert.equal(A.check(circle(31, 35.4, 100), d).complete, true, "נתונים סינתטיים מלאים ← complete");
  const partialData = clone(d); partialData.items.push(sitem("p", "ATZ", { circle: { lat: 31.5, lon: 35.3, r_m: 3000 } }, { partial: true }));
  assert.equal(A.check(circle(31, 35.4, 100), partialData).complete, false);
  const nogeo = clone(d); nogeo.items.push(sitem("n", "CTR", {})); assert.equal(A.check(circle(31, 35.4, 100), nogeo).complete, false);
  assert.ok(A.check(circle(31, 35.4, 100), nogeo).gaps.some(g => /^1 מרחבים ב-AIP/.test(g)));
});

test("חוזה: פריט חלקי עם נקודות מפורשות (approx) מצהיר approx=true; פריט בלי גיאומטריה לא מופיע; CTA ברשימת tma", () => {
  const d = synth([
    sitem("ap", "CTR", {}, { partial: true, partial_points: sq(31, 34.5, 0.05) }), sitem("cta", "CTA", { polygon: sq(31, 34.9, 0.05) }, { floor: { ft: 2500, datum: "AMSL", text: "x" } }),
    sitem("none", "CTR", {}), sitem("circ", "ATZ", { circle: { lat: 31, lon: 35.3, r_m: 2000 } }, { partial: true })
  ]);
  const r1 = A.check(circle(31, 34.5, 100), d); assert.deepEqual(ids(r1.ctr), ["ap"]); assert.equal(r1.ctr[0].approx, true);
  const r2 = A.check(circle(31, 34.9, 100), d); assert.deepEqual(ids(r2.tma), ["cta"]); assert.equal(r2.tma[0].type, "CTA"); assert.equal(r2.tma[0].approx, false);
  const r3 = A.check(circle(31, 35.3, 100), d); assert.deepEqual(ids(r3.atz), ["circ"]); assert.equal(r3.atz[0].partial, true);
  assert.deepEqual(A.prepareData(d).stats, { items: 4, polygon: 1, circle: 1, approx: 1, none: 1, partial: 2 });
  // פוליגון רגיל גובר על partial_points; closing vertex מפורש מתקבל
  const e = synth([sitem("closed", "CTR", { polygon: sq(31, 34.5, 0.05).concat([sq(31, 34.5, 0.05)[0]]) })]); assert.equal(A.check(circle(31, 34.5, 100), e).ctr.length, 1);
});

test("חוזה: תואם את הצרכן ReqSora.autoDetect (airCheck תקף: airCheckUsed, controlled, modeS=false)", t => {
  const S = require(path.join(REQ, "js/sora.js"));
  if (typeof S.autoDetect !== "function") return t.skip("autoDetect לא קיים");
  const scan = { complete: true, buildings: { count: 0 }, places: [], venues: [], problems: [], osmBase: "" };
  const mk = (lat, lon, ac) => S.autoDetect({ inp: { lat, lon, radius: 300, heightM: 120 }, R: 300, airfields: [] }, scan, CFG, ac);
  const ok = mk(32.0114, 34.8867, A.check(circle(32.0114, 34.8867, 300), D));
  assert.equal(ok.air.airCheckUsed, true, "airCheck התקבל: " + JSON.stringify(ok.air.reasons).slice(0, 300));
  assert.equal(ok.air.controlled, true); assert.equal(ok.air.modeS, false); assert.equal(ok.air.source, D.edition); assert.equal(ok.air.airCheckComplete, false);
  assert.ok(ok.air.reasons.some(x => /CTR נתב״ג/.test(x)), "שם ה-CTR מופיע בנימוקים");
  const quiet = mk(30.87, 34.78, A.check(circle(30.87, 34.78, 300), D));
  assert.equal(quiet.air.controlled, false); assert.equal(quiet.air.modeS, false); assert.equal(quiet.air.airCheckUsed, true);
  const failed = mk(30.87, 34.78, A.check(null, D)), assumed = CFG.sora.assume_controlled !== false;
  assert.equal(failed.air.controlled, assumed, "כשל בדיקה ← הנחה שמרנית"); assert.ok(failed.air.assumed.includes("controlled"));
  const dataErr = mk(30.87, 34.78, A.check(circle(30.87, 34.78, 300), null)); assert.equal(dataErr.air.controlled, assumed);
});

test("חוזה: המודול אינו משתמש ברשת/גלובלים — מקור הקוד נקי", () => {
  const src = fs.readFileSync(MOD, "utf8");
  assert.ok(!/\b(fetch\s*\(|XMLHttpRequest|require\s*\(|import\s*\(|localStorage|sessionStorage|document\.|window\.|eval\s*\(|new Function|setTimeout|setInterval|Date\.now|process\.|console\.)/.test(src), "אין רשת/DOM/זמן/eval במודול");
  assert.equal((src.match(/^  (var|let)\s/gm) || []).length, 0, "אין מצב משתנה ברמת המודול (הכול const)"); assert.equal((src.match(/\bvar\s/g) || []).length, 0, "אין var");
  const g = Object.keys(globalThis).filter(k => /airspace/i.test(k)); assert.deepEqual(g, [], "לא נוצר גלובל");
  assert.equal(typeof module, "undefined", "המודול הנוכחי (ESM) אינו מכיל module — ה-UMD נטען רק דרך require");
});

/* ================================================================ */
/*   בדיקות גבול שנוספו בעקבות בדיקת מוטציות (ראו API-airspace.md)   */
/* ================================================================ */
const ring500 = n => { const out = []; for (let k = 0; k < n; k++) { const t = 2 * Math.PI * k / n; out.push([31 + 0.03 * Math.sin(t), 34.8 + 0.035 * Math.cos(t)]); } return out; };

test("מרווח: ההשוואה כוללת — marginM שווה בדיוק למרחק ← נכלל; מעט פחות ← לא", () => {
  const poly = sq(31, 34.5, 0.025), W = 500, lat0 = 30.975 - 1300 / 110860, lon0 = 34.5;
  const data = synth([sitem("sq", "CTR", { polygon: poly })]);
  const P = A.makeProj(lat0, lon0), d = A.distPointRing(0, 0, poly.map(q => P(q[0], q[1]))) - W;   // אותה חישוב בדיוק כמו במודול
  assert.ok(d > 700 && d < 900, "d≈800: " + d);
  const inc = A.check(circle(lat0, lon0, W), data, { marginM: d }), exc = A.check(circle(lat0, lon0, W), data, { marginM: d * (1 - 1e-9) }), inc2 = A.check(circle(lat0, lon0, W), data, { marginM: d * (1 + 1e-9) });
  assert.deepEqual(ids(inc.nearMargin), ["sq"], "שוויון ← בפנים"); assert.deepEqual(ids(exc.nearMargin), [], "מעט פחות ← בחוץ"); assert.deepEqual(ids(inc2.nearMargin), ["sq"]);
  assert.equal(exc.controlled, false); assert.equal(inc.controlled, true);
});

test("מרווח: חפיפה/קרבה בסדר גודל של פחות ממטר — 0.3 מ׳ בחוץ ← קרבה (edgeM=1, לא 0 ולא חפיפה); 0.3 מ׳ בפנים ← חפיפה", () => {
  const poly = sq(31, 34.5, 0.025), data = synth([sitem("sq", "CTR", { polygon: poly })]), a = poly[0], b = poly[1], g = vinv(a[0], a[1], b[0], b[1]), m = vdir(a[0], a[1], g.a1, g.s / 2);
  const out = A.check(circle(...vdir(m[0], m[1], 180, 100.3), 100), data), inn = A.check(circle(...vdir(m[0], m[1], 180, 99.7), 100), data);
  assert.deepEqual(ids(out.ctr), [], "0.3 מ׳ מחוץ — אינו חפיפה"); assert.deepEqual(ids(out.nearMargin), ["sq"]); assert.equal(out.nearMargin[0].edgeM, 1, "מרחק > 0 לא מוצג כ-0");
  assert.deepEqual(ids(inn.ctr), ["sq"]); assert.equal(inn.ctr[0].edgeM, 0);
  const none = A.check(circle(...vdir(m[0], m[1], 180, 100.3), 100), data, { marginM: 0 });
  assert.deepEqual(ids(none.ctr).concat(ids(none.nearMargin)), []); assert.equal(none.controlled, false);
});

test("רצפות: הסף הגלובלי כולל — רצפה שווה בדיוק ל-גובה+terrainMaxFt מוצאת (heightM=0 תקף); מעט פחות ← נשארת", () => {
  const data = synth([sitem("e", "TMA", { polygon: sq(31.5, 35, 0.05) }, { floor: { ft: 6000, datum: "AMSL", text: "6000" } })]), c = circle(31.5, 35, 200, { heightM: 0 });
  const ex = A.check(c, data, { terrainMaxFt: 6000 });
  assert.deepEqual(ids(ex.excluded), ["e"]); assert.deepEqual(ids(ex.tma), []); assert.equal(ex.controlled, false); assert.ok(!ex.gaps.some(g => /גובה הפעילות/.test(g)), "heightM=0 תקף: אין פער גובה");
  assert.deepEqual(ids(A.check(c, data, { terrainMaxFt: 6000.5 }).tma), ["e"]); assert.deepEqual(ids(A.check(c, data, { terrainMaxFt: 5999.5 }).excluded), ["e"]);
});

test("קלט: גבולות heightM / halfWidth / R — הערכים הקיצוניים תקפים, מעבר להם ← פער / bad_input", () => {
  const gapH = h => A.check(circle(32, 34.8, 100, { heightM: h }), D).gaps.some(g => /גובה הפעילות/.test(g));
  assert.equal(gapH(0), false); assert.equal(gapH(100000), false); assert.equal(gapH(100001), true); assert.equal(gapH(-1), true); assert.equal(gapH(NaN), true);
  const pts = [[31, 34.5], [31.1, 34.6]];
  assert.equal(A.check(route(pts, 100000), D).ok, true); assert.equal(A.check(route(pts, 100001), D).error, "bad_input");
  assert.equal(A.check(circle(32, 34.8, 100000), D).ok, true); assert.equal(A.check(circle(32, 34.8, 100001), D).error, "bad_input");
  assert.equal(A.check(route(pts, 0.5), D).ok, true); assert.equal(A.check(route(pts, 0), D).error, "bad_input");
  assert.equal(A.check(route([[31, 34.5]], 100), D).error, "bad_input", "נקודה אחת אינה נתיב"); assert.equal(A.check(route([[31, 34.5], [31, 34.5]], 100), D).ok, true, "שתי נקודות זהות ← עיגול");
});

test("נתונים: גבולות תקינות פוליגון — משולש (3 קודקודים) תקף, 500 קודקודים תקף, 501 לא; שטח 0.04 קמ״ר פגום, 0.4 קמ״ר תקף", () => {
  const ok = poly => A.validateData(synth([sitem("p", "CTR", { polygon: poly })])).map(p => p.code);
  assert.deepEqual(ok([[31, 34.5], [31.1, 34.5], [31.05, 34.6]]), [], "משולש פתוח");
  assert.deepEqual(ok([[31, 34.5], [31.1, 34.5], [31.05, 34.6], [31, 34.5]]), [], "משולש סגור");
  assert.deepEqual(ok([[31, 34.5], [31.1, 34.5]]), ["polygon"]); assert.deepEqual(ok([[31, 34.5], [31.1, 34.5], [31, 34.5]]), ["polygon"], "שני קודקודים אחרי סגירה");
  assert.deepEqual(ok(ring500(500)), [], "500 קודקודים"); assert.deepEqual(ok(ring500(501)), ["polygon"], "501 קודקודים");
  assert.deepEqual(ok(sq(31, 34.5, 0.001)), ["polygon"], "≈0.04 קמ״ר"); assert.deepEqual(ok(sq(31, 34.5, 0.003)), [], "≈0.4 קמ״ר");
  assert.ok(A.ringAreaKm2(sq(31, 34.5, 0.001)) < 0.05 && A.ringAreaKm2(sq(31, 34.5, 0.003)) > 0.05);
  assert.deepEqual(ok(sq(31, 34.5, 0.3)), [], "≈3,700 קמ״ר"); assert.deepEqual(ok(sq(31.5, 34.5, 0.4)), ["polygon"], "≈6,700 קמ״ר");
});

test("נתונים: AMSL 0 רגל הוא AMSL (לא קרקע); תקרה 0 נשמרת; תקרה שלילית ← null; עיגול r_m=0 פגום; פוליגון קודם לעיגול", () => {
  const tri = sq(31, 34.5, 0.02);
  const r = A.check(circle(31, 34.5, 100), synth([sitem("a0", "TMA", { polygon: tri }, { floor: { ft: 0, datum: "AMSL", text: "0" }, ceiling: { ft: 0, datum: "AMSL", text: "0" } })]));
  assert.equal(r.tma[0].ground, false); assert.equal(r.tma[0].floorFt, 0); assert.equal(r.tma[0].ceilFt, 0); assert.equal(r.groundLevel, false);
  assert.equal(A.check(circle(31, 34.5, 100), synth([sitem("n", "TMA", { polygon: tri }, { ceiling: { ft: -1, datum: "AMSL" } })])).tma[0].ceilFt, null);
  assert.deepEqual(A.validateData(synth([sitem("z", "ATZ", { circle: { lat: 31, lon: 34.9, r_m: 0 } })])).map(p => p.code), ["circle"]);
  const both = synth([sitem("both", "ATZ", { polygon: sq(31, 34.5, 0.01), circle: { lat: 31.2, lon: 34.5, r_m: 3000 } })]);
  assert.deepEqual(ids(A.check(circle(31, 34.5, 100), both).atz), ["both"]); assert.deepEqual(ids(A.check(circle(31.2, 34.5, 100), both).atz), [], "מרכז העיגול: הפוליגון קובע, לא העיגול");
});

test("חוזה: פער ישנות — בדיוק staleDays ימים (120 כברירת מחדל) אינו ישן; יום אחד יותר ← פער", () => {
  const t0 = Date.parse(D.fetched), day = 86400000, stale = (days, o) => A.check(circle(32, 34.8, 100), D, Object.assign({ nowMs: t0 + days * day }, o || {})).gaps.filter(g => /נשלפו לפני/.test(g));
  assert.equal(stale(100).length, 0); assert.equal(stale(120).length, 0, "120 ימים בדיוק"); assert.equal(stale(121).length, 1); assert.match(stale(121)[0], /לפני 121 ימים/);
  assert.equal(stale(30, { staleDays: 30 }).length, 0); assert.equal(stale(31, { staleDays: 30 }).length, 1); assert.equal(stale(0).length, 0);
  assert.equal(A.check(circle(32, 34.8, 100), D, { nowMs: t0 + 121 * day, staleDays: 200 }).gaps.filter(g => /נשלפו/.test(g)).length, 0);
});

test("חוזה: קיצור רשימות בנימוק (שני שמות ואז 'ועוד N'), ומיון קרבה / נשללים לפי מרחק ואז מזהה", () => {
  const poly = sq(31, 34.5, 0.02), three = synth(["c", "a", "b"].map(i => sitem(i, "CTR", { polygon: poly })));
  const r = A.check(circle(31, 34.5, 100), three);
  assert.deepEqual(ids(r.ctr), ["a", "b", "c"]); assert.match(r.reasons[1], /^האזור נמצא בתוך: a \(קרקע–2,000 רגל\); b \(קרקע–2,000 רגל\) ועוד 1\.$/);
  // שני פריטים במרחק 400 / 800 מ׳ מהקצה, הרחוק ראשון בקובץ ← הקרוב ראשון בתוצאה (גם ברשימת הנשללים)
  const mk = (id, dist, extra) => sitem(id, "CTR", { polygon: sq(30.9 + (100 + dist) / 110860 + 0.01, 34.5, 0.01) }, extra);
  const nearTwo = synth([mk("far", 800), mk("near", 400)]), q = circle(30.9, 34.5, 100);
  const nr = A.check(q, nearTwo); assert.deepEqual(ids(nr.nearMargin), ["near", "far"]); assert.ok(nr.nearMargin[0].edgeM < nr.nearMargin[1].edgeM);
  const amsl = { floor: { ft: 6000, datum: "AMSL", text: "6000" } }, exTwo = synth([mk("far", 800, amsl), mk("near", 400, amsl)]);
  const er = A.check(q, exTwo, { terrainMaxFt: 3500 }); assert.deepEqual(ids(er.excluded), ["near", "far"]); assert.deepEqual(er.nearMargin, []);
});

/* ---- סבב מוטציות שני: עיצוב טקסט, קיצוץ, עיגול, אפשרויות, גבולות נתונים ---- */
test("טקסט: מרחק ב-מ׳ מתחת לק״מ ובק״מ מעליו; AMSL בנימוק; מרווח/קרבה מוחזרים כפי שהופעלו", () => {
  const mk = (id, dist) => sitem(id, "CTR", { polygon: sq(30.9 + (100 + dist) / 110860 + 0.01, 34.5, 0.01) });
  const r = A.check(circle(30.9, 34.5, 100), synth([mk("km", 1500), mk("meters", 600)]), { marginM: 5000 });
  assert.deepEqual(ids(r.nearMargin), ["meters", "km"]); assert.ok(Math.abs(r.nearMargin[0].edgeM - 600) < 15 && Math.abs(r.nearMargin[1].edgeM - 1500) < 15, JSON.stringify(r.nearMargin.map(x => x.edgeM)));
  assert.match(r.reasons[1], /^במרווח הבטיחות \(5,000 מ׳\) מקצה האזור: meters — \d{3} מ׳; km — 1\.5 ק״מ\.$/);
  const j = A.check(circle(31.7683, 35.2137, 200), D);
  assert.match(j.reasons[1], /^האזור נמצא בתוך: Ben-Gurion TMA - Eastern Sector \(מ-6,000 רגל AMSL\)\.$/, j.reasons[1]);
  assert.equal(j.marginM, 1000); assert.equal(j.proxyM, 9300);
  const o = A.check(circle(31.7683, 35.2137, 200), D, { marginM: 500, proxyM: 4000 }); assert.equal(o.marginM, 500); assert.equal(o.proxyM, 4000);
});

test("proxy: עיגול d/edgeM, דגל inactive, קיצוץ icao ושם בדיוק בגבול, מיון משני לפי שם, תווי בקרה", () => {
  const send = list => A.check(circle(30.87, 34.78, 100, { airfields: list }), D).proxy;
  const r = send([af(5000.6, { name: "Zed", icao: "LLZZZZZZZZZZZZZZZZZZ", inactive: true, id: "way/9" }), af(5000.6, { name: "Alpha", id: "way/8" })]);
  assert.deepEqual(r.map(x => x.name), ["Alpha", "Zed"], "אותו מרחק ← לפי שם");
  assert.deepEqual([r[0].d, r[0].edgeM, r[0].inactive], [5001, 4901, false]); assert.deepEqual([r[1].inactive, r[1].icao.length, r[1].icao.endsWith("…")], [true, 8, true]); assert.equal(r[0].icao, "LLNV");
  assert.equal(send([af(5000, { name: "n".repeat(60) })])[0].name, "n".repeat(60), "60 תווים בדיוק — לא נחתך");
  const cut = send([af(5000, { name: "n".repeat(61) })])[0].name; assert.equal(cut.length, 60); assert.ok(cut.endsWith("…"));
  assert.equal(send([af(5000, { name: "a\u0007b\u001bc\u007fd\u0085e\u009ff" })])[0].name, "a b c d e f", "תווי בקרה (כולל C1) מוחלפים ברווח");
  assert.equal(send([af(5000, { name: "", icao: "LLHB" })])[0].name, "LLHB"); assert.equal(send([af(5000, { name: "", icao: "" })])[0].name, "ללא שם");
  const h = n => A.check(circle(30.87, 34.78, 100, { hint: "h".repeat(n) }), D).hint;
  assert.equal(h(30), "h".repeat(30)); assert.equal(h(80), "h".repeat(80), "80 בדיוק — לא נחתך"); assert.equal(h(81).length, 80); assert.ok(h(81).endsWith("…"));
  const pt = ts => A.check(circle(30.87, 34.78, 100, { airfields: [af(5000)] }), D, { proxyTypes: ts }).proxy.length;
  assert.equal(pt(["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "t9", "aerodrome"]), 1, "מקום 10 נספר"); assert.equal(pt(["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8", "t9", "t10", "aerodrome"]), 0, "מקום 11 נחתך");
});

test("נתונים: שם חסר ← מזהה; standing_gaps נחתכות ל-3 ול-300 תווים; פריטים חלקיים — עד 6 שמות ו'ועוד'", () => {
  const poly = sq(31, 34.5, 0.02);
  assert.equal(A.check(circle(31, 34.5, 100), synth([sitem("x1", "CTR", { polygon: poly }, { name: undefined }), sitem("x2", "CTR", { polygon: poly }, { name: "" })])).ctr[0].name, "x1");
  const sg = A.check(circle(31, 34.5, 100), synth([sitem("a", "CTR", { polygon: poly })], { standing_gaps: ["x".repeat(500), "g2", "g3", "g4"] }));
  assert.equal(sg.gaps.length, 3); assert.equal(sg.gaps[0].length, 300); assert.deepEqual(sg.gaps.slice(1), ["g2", "g3"]);
  const seven = synth([1, 2, 3, 4, 5, 6, 7].map(i => sitem("p" + i, "CTR", { circle: { lat: 31 + 0.1 * i, lon: 34.9, r_m: 3000 } }, { partial: true, he: "א" + i })));
  const r = A.check(circle(30.5, 34.5, 100), seven), g = r.gaps.find(x => /חלקיים או מקורבים/.test(x));
  assert.match(g, /^7 מרחבים בגבולות חלקיים או מקורבים \(א1, א2, א3, א4, א5, א6 ועוד 1\) — /); assert.ok(!/א7/.test(g));
  assert.equal(r.stats.partial, 7); assert.equal(r.complete, false);
});

test("חוזה: nowMs שאינו מספר (מחרוזת) מתעלמים ממנו; opts עם מחרוזות לא משנה", () => {
  const t0 = Date.parse(D.fetched), base = JSON.stringify(A.check(circle(32, 34.8, 100), D));
  assert.equal(JSON.stringify(A.check(circle(32, 34.8, 100), D, { nowMs: String(t0 + 500 * 86400000) })), base);
  assert.ok(A.check(circle(32, 34.8, 100), D, { nowMs: t0 + 500 * 86400000 }).gaps.some(g => /נשלפו לפני 500 ימים/.test(g)));
});

test("נתונים: גבולות תחום הקודקודים (29–34 / 34–36) כוללים; מעבר להם פגום; משולש צר (קודקוד חד) תקף, קיפול של 180° — spike", () => {
  const bad = poly => A.validateData(synth([sitem("p", "CTR", { polygon: poly })])).map(p => p.code);
  assert.deepEqual(bad([[33.9, 35], [34.0, 35.05], [33.9, 35.1]]), []); assert.deepEqual(bad([[33.9, 35], [34.0001, 35.05], [33.9, 35.1]]), ["polygon"]);
  assert.deepEqual(bad([[29.0, 35], [29.1, 35.05], [29.0, 35.1]]), []); assert.deepEqual(bad([[28.9999, 35], [29.1, 35.05], [29.0, 35.1]]), ["polygon"]);
  assert.deepEqual(bad([[31, 34.0], [31.1, 34.05], [31, 34.1]]), []); assert.deepEqual(bad([[31, 33.9999], [31.1, 34.05], [31, 34.1]]), ["polygon"]);
  assert.deepEqual(bad([[31, 35.9], [31.1, 36.0], [31, 35.95]]), []); assert.deepEqual(bad([[31, 35.9], [31.1, 36.0001], [31, 35.95]]), ["polygon"]);
  assert.deepEqual(bad([[31, 34.5], [31.1, 34.518], [31.1, 34.482]]), [], "קודקוד חד (≈18°) אינו קיפול");
  assert.ok(A.ringProblems([[31, 34.5], [31.1, 34.5], [31.05, 34.5], [31.05, 34.6]]).includes("spike"));
});

test("גיאומטריה: שגיאת ההיטל גדלה לינארית עם המרחק מהמרכז — מתחת ל-1.7e-4·(r/100 ק״מ) בין נקודות קרובות", () => {
  let seed = 4242; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const la0 = 31.4, lo0 = 35.0, P = A.makeProj(la0, lo0);
  [50000, 100000, 200000].forEach(r => {
    let worst = 0, n = 0;
    for (let i = 0; i < 400; i++) {
      const brg = rnd() * 2 * Math.PI, a = [la0 + r * Math.cos(brg) / 111000, lo0 + r * Math.sin(brg) / (111000 * Math.cos(la0 * Math.PI / 180))], b = [a[0] + (rnd() - .5) * 0.04, a[1] + (rnd() - .5) * 0.04];
      const s = vinv(a[0], a[1], b[0], b[1]).s; if (s < 100) continue; n++;
      const pa = P(a[0], a[1]), pb = P(b[0], b[1]); worst = Math.max(worst, Math.abs(Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) - s) / s);
    }
    assert.ok(n > 300 && worst < 1.7e-4 * r / 100000, "r=" + r + " worst=" + worst);
  });
});

/* ================================================================ */
/*     סבב 3: כיסוי, סדר נימוקים, ניטרול HTML, פערים, פערי מוטציה    */
/* ================================================================ */
const DATA_DIR = path.join(ROOT, "members-k38p/data");
const readData = f => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), "utf8"));
const walkStrings = (o, fn, p) => { p = p || "$"; if (typeof o === "string") fn(o, p); else if (Array.isArray(o)) o.forEach((x, i) => walkStrings(x, fn, p + "[" + i + "]")); else if (o && typeof o === "object") Object.keys(o).forEach(k => walkStrings(o[k], fn, p + "." + k)); };
const COVER_PHRASE = "מחוץ לכיסוי ה-AIP של ישראל";
// קואורדינטות ציבוריות מקורבות (±1 ק״מ) של ערים מחוץ לישראל — כל אחת רחוקה ≥ 2.1 ק״מ מקצה מעטפת הכיסוי (נבדק בטבלת המרחקים שלמטה)
const FOREIGN = {
  "עמאן": [31.9539, 35.9106], "זרקא": [32.0728, 36.088], "אירביד": [32.5556, 35.85], "א-סלט": [32.0392, 35.7272], "מאדבא": [31.7167, 35.7933], "ג׳רש": [32.2808, 35.8997], "כרך": [31.1853, 35.7048], "טפילה": [30.8375, 35.6044], "מעאן": [30.1962, 35.734],
  "ואדי רם": [29.5724, 35.4195], "א-צאפי (ירדן)": [31.0275, 35.4617], "אום קייס": [32.6544, 35.6819], "עקבה": [29.5267, 35.0078], "דיר עלא": [32.2631, 35.6203], "מפרק": [32.34, 36.0],
  "נואיבה": [29.0333, 34.6667], "סיני (29.2,34.5)": [29.2, 34.5], "קונטילה": [29.9836, 34.6942], "קסימה": [30.6567, 34.3578], "שייח׳ זוויד": [31.2145, 34.1082], "סיני (30.0,34.4)": [30.0, 34.4], "סיני (30.6,34.1)": [30.6, 34.1],
  "ים מול עזה (31.5,34.0)": [31.5, 34.0], "ים (32.0,34.2)": [32.0, 34.2], "ים (32.5,34.3)": [32.5, 34.3], "ים (33.0,34.5)": [33.0, 34.5], "מפרץ אילת דרום (29.2,34.8)": [29.2, 34.8],
  "צור": [33.2704, 35.2038], "צידון": [33.563, 35.3689], "נבטיה": [33.3772, 35.4836], "מרג׳עיון": [33.3606, 35.5922], "ח׳יאם": [33.3253, 35.6125],
  "דרעא": [32.6189, 36.1021], "נוא": [32.8872, 36.0467], "ג׳אסם": [32.99, 36.05], "חורן (33.3,36.05)": [33.3, 36.05], "בית ג׳ן": [33.3142, 35.9028]
};
const ISRAELI = {
  "תל אביב": [32.0853, 34.7818], "ירושלים": [31.7683, 35.2137], "חיפה": [32.794, 34.9896], "אילת": [29.5577, 34.9519], "באר שבע": [31.253, 34.7915], "שדה בוקר": [30.8708, 34.7819], "מצפה רמון": [30.61, 34.801],
  "מטולה": [33.2767, 35.5736], "קרית שמונה": [33.2078, 35.5694], "ראש הנקרה": [33.0903, 35.1066], "שלומי": [33.0764, 35.1469], "נהריה": [33.0089, 35.0981], "צפת": [32.9646, 35.496], "טבריה": [32.7922, 35.5312], "חמת גדר": [32.6836, 35.6561],
  "קצרין": [32.9929, 35.6925], "מג׳דל שמס": [33.2693, 35.7685], "הר החרמון (ישראלי)": [33.3, 35.78], "אשקלון": [31.6688, 34.5743], "שדרות": [31.5258, 34.5964], "עזה": [31.5017, 34.4668], "ח׳אן יונס": [31.3462, 34.3063],
  "ניצנה": [30.8765, 34.4316], "קציעות": [30.859167, 34.443333], "יטבתה": [29.8883, 35.0678], "עין גדי": [31.4617, 35.3861], "מצדה": [31.3156, 35.3536], "יריחו": [31.8667, 35.4444], "בית שאן": [32.4974, 35.4966], "חברון": [31.5326, 35.0998],
  "ג׳נין": [32.4607, 35.3], "דימונה": [31.07, 35.03], "ערד": [31.26, 35.21], "עין יהב": [30.6217, 35.2031], "ראש פינה": [32.9808, 35.5719], "הבונים": [32.6542, 34.9339], "רמאללה": [31.9038, 35.2034], "שכם": [32.2211, 35.2544],
  "ים מול תל אביב (32.1,34.6)": [32.1, 34.6], "ים מול חיפה (32.9,34.8)": [32.9, 34.8], "ים מול אשדוד (31.8,34.5)": [31.8, 34.5],
  "ים ~20 ק״מ מול עזה (31.5,34.2)": [31.5, 34.2], "ים מול רפיח (31.35,34.1)": [31.35, 34.1], "פסגת החרמון (33.41,35.835) — קצה קו המתאר של Natural Earth": [33.41, 35.835]
};

test("כיסוי: מעטפת COVER — פשוטה, קפואה, בתחום, שטח סביר, בתוך תחום הקלט", () => {
  const ring = A.COVER.map(q => [q[0], q[1]]);
  assert.ok(Object.isFrozen(A.COVER) && A.COVER.every(q => Object.isFrozen(q) && q.length === 2));
  assert.ok(ring.length >= 30 && ring.length <= 200, "קודקודים: " + ring.length);
  assert.equal(selfIntersects(ring), false, "אין חיתוך עצמי");
  assert.ok(ring.every(([la, lo]) => la >= 29.0 && la <= 33.6 && lo >= 34.0 && lo <= 36.2), "כל קודקוד בתוך תחום הקלט (lat 29–33.6, lon 34–36.2)");
  const km2 = areaKm2(ring); assert.ok(km2 > 30000 && km2 < 40000, "שטח " + km2);
  assert.ok(ring.every((q, i) => i === 0 || q[0] !== ring[i - 1][0] || q[1] !== ring[i - 1][1]), "בלי קודקודים כפולים עוקבים");
});

// מרחק חתום (ק״מ) מנקודה לקצה COVER במסגרת היטל אחת סביב מרכז הארץ: חיובי = בפנים. שגיאת המסגרת < 1 מ׳ בטווח הזה (ראו בדיקת Vincenty)
const COVER_P = A.makeProj(31.5, 35.0), COVER_XY = A.COVER.map(q => COVER_P(q[0], q[1]));
const coverClr = (la, lo) => { const [x, y] = COVER_P(la, lo); let m = Infinity; for (let i = 0, j = COVER_XY.length - 1; i < COVER_XY.length; j = i++) m = Math.min(m, A.ptSegDist(x, y, COVER_XY[j][0], COVER_XY[j][1], COVER_XY[i][0], COVER_XY[i][1])); return (A.pointInRing(x, y, COVER_XY) ? 1 : -1) * m / 1000; };

test("כיסוי: כל נתוני ישראל שבמאגר בפנים ובמרווח — היוצא מן הכלל היחיד: אזור הים LLP25 (בלי סובלנות של אחוזים)", () => {
  // מרווח התכנון: 0.5 ק״מ (נמדד ≥ 0.50; הסף 0.45 מכסה עיגול קודקודים ל-3 ספרות), חיץ INPA 0.3, LLD42 1.0
  const MIN = 0.45, MIN_BUF = 0.3, MIN_LLD42 = 1.0;
  const bad = [];
  const chk = (la, lo, need, what) => { const c = coverClr(la, lo); if (c < need) bad.push(what + " " + la + "," + lo + " מרווח " + c.toFixed(2)); };
  D.items.forEach(it => {
    [it.polygon, it.partial_points].forEach(r => r && r.forEach(q => chk(q[0], q[1], MIN, it.id)));
    if (it.circle) for (let b = 0; b < 360; b += 15) { const q = vdir(it.circle.lat, it.circle.lon, b, it.circle.r_m); chk(q[0], q[1], MIN, it.id + " עיגול " + b); }
  });
  const agri = readData("agri-airstrips.json").airstrips; assert.ok(agri.length >= 10);
  agri.forEach(a => chk(a.lat, a.lon, MIN, "agri " + a.name));
  const inpa = readData("inpa-zones.json").sites; let nIn = 0, nBuf = 0;
  inpa.forEach(z => { (z.rings || []).forEach(r => r.forEach(q => { nIn++; chk(q[0], q[1], MIN, "INPA " + z.id); })); (z.buf || []).forEach(r => r.forEach(q => { nBuf++; chk(q[0], q[1], MIN_BUF, "INPA-buf " + z.id); })); });
  assert.ok(nIn > 20000 && nBuf > 5000, "INPA: " + nIn + " / " + nBuf);
  const zones = readData("zones.json").zones; let nZ = 0; const outside = {};
  zones.forEach(z => (z.rings || []).forEach(r => r.forEach(q => {
    nZ++; const c = coverClr(q[0], q[1]);
    if (z.id === "LLD42") { if (c < MIN_LLD42) bad.push("LLD42 " + q + " מרווח " + c.toFixed(2)); }
    else if (c < 0) (outside[z.id] = outside[z.id] || []).push(q);
    else if (c < MIN && z.id !== "LLP25") bad.push(z.id + " " + q + " מרווח " + c.toFixed(2));   // LLP25 חוצה את שולי הים: אין לו דרישת מרווח
  })));
  assert.ok(nZ > 5000, "אזורי פמ״ת: " + nZ);
  assert.deepEqual(bad, [], "נתוני ישראל בלי מרווח");
  // היחיד שמותר מחוץ: LLP25 (תמר / ים טטיס) — אזור ים 16–23 ק״מ מול החוף; 36 מתוך 73 קודקודיו מחוץ לשולי הים (עד 6.3 ק״מ), כולם בים מערבית לקו אורך 34.34
  assert.deepEqual(Object.keys(outside), ["LLP25"], "אזורי פמ״ת שיש להם קודקוד מחוץ למעטפת");
  const lp25 = zones.find(z => z.id === "LLP25"); assert.equal(lp25.rings.reduce((n, r) => n + r.length, 0), 73);
  assert.equal(outside.LLP25.length, 36, "נקודות LLP25 מחוץ למעטפת");
  assert.ok(outside.LLP25.every(q => q[1] < 34.34 && q[0] > 31.6 && q[0] < 31.85 && coverClr(q[0], q[1]) > -6.5), "LLP25 מחוץ: רק בים, עד 6.3 ק״מ");
  // שם היוצא מן הכלל מוצמד בתיעוד (הערת הכיסוי ב-airspace.json והערת COVER) — לא רק הנתונים עצמם; הקודקודים והמרחק המרבי שבהערה נמדדים (מוטנט: LLP25 ← LLP26 בהערה)
  const note = D.notes.find(n => /^כיסוי:/.test(n)), src = fs.readFileSync(MOD, "utf8"), id = Object.keys(outside)[0];
  assert.equal(id, "LLP25"); assert.ok(note.includes("מלבד אזור הים " + id), "airspace.json: היוצא מן הכלל " + id); assert.deepEqual(note.match(/LLP\d+/g), [id], "בהערה שם אחד בלבד של אזור פמ״ת");
  assert.ok(src.includes("אזור הים " + id + " (תמר / ים טטיס") && src.includes("36 מתוך 73 קודקודיו מחוץ למעטפת (עד 6.3 ק״מ)"), "airspace.js: היוצא מן הכלל ומספריו");
  const far = Math.max(...outside[id].map(q => -coverClr(q[0], q[1]))); assert.ok(Math.abs(far - 6.3) <= 0.05, "המרחק המרבי של LLP25 מחוץ לקצה: " + far.toFixed(2));
});

test("כיסוי: LLD42 (אזור הרחפנים הרשמי של ים המלח) מכוסה כולו — כל נקודה ברשת (כולל עיגול 1,000 מ׳); זה היה הפער שנמצא בסבב 2", () => {
  const ring = readData("zones.json").zones.find(z => z.id === "LLD42").rings[0];
  const P = A.makeProj(31.0, 35.4), rxy = ring.map(p => P(p[0], p[1]));
  const la = ring.map(p => p[0]), lo = ring.map(p => p[1]); let n = 0;
  const one = { items: [{ id: "x", type: "CTR", circle: { lat: 31, lon: 35, r_m: 100 } }], tmz: { status: "none" } };   // נתונים רחוקים: רק בדיקת הכיסוי
  for (let a = Math.min(...la); a <= Math.max(...la); a += 0.004) for (let o = Math.min(...lo); o <= Math.max(...lo); o += 0.004) {
    const [x, y] = P(a, o); if (!A.pointInRing(x, y, rxy)) continue; n++;
    [1, 300, 1000].forEach(R => assert.equal(A.check(circle(a, o, R), one).covered, true, "LLD42 " + a.toFixed(3) + "," + o.toFixed(3) + " R=" + R));
  }
  assert.ok(n > 500, "נקודות ברשת: " + n);
  ring.forEach(q => assert.ok(A.coversPoint(q[0], q[1]), "קודקוד LLD42 " + q));
  // ומנגד: הצד הירדני של ים המלח (א-צאפי) נשאר בחוץ
  assert.ok(coverClr(31.0275, 35.4617) < -2, "א-צאפי בחוץ ב-≥ 2 ק״מ");
});

test("כיסוי: ערי ישראל בפנים; ערים/ים זרים (ירדן, סיני, לבנון, סוריה, ים מול עזה) בחוץ", () => {
  Object.entries(ISRAELI).forEach(([k, [la, lo]]) => assert.equal(A.coversPoint(la, lo), true, "ישראל: " + k));
  Object.entries(FOREIGN).forEach(([k, [la, lo]]) => assert.equal(A.coversPoint(la, lo), false, "חוץ: " + k));
  [[NaN, 34], [32, Infinity], ["32", 34], [null, null], [undefined, 35]].forEach(([la, lo]) => assert.equal(A.coversPoint(la, lo), false));
});

test("כיסוי: טבלת המרחקים — כל נקודה זרה ≥ 2.1 ק״מ מחוץ לקצה, כל נקודה ישראלית ≥ 0.9 ק״מ בפנים (לא רק \"בפנים/בחוץ\")", () => {
  const f = Object.entries(FOREIGN).map(([k, [la, lo]]) => [k, coverClr(la, lo)]), i = Object.entries(ISRAELI).map(([k, [la, lo]]) => [k, coverClr(la, lo)]);
  assert.deepEqual(f.filter(([, c]) => c > -2.1).map(([k, c]) => k + " " + c.toFixed(2)), [], "זרות קרובות מדי לקצה");
  assert.deepEqual(i.filter(([, c]) => c < 0.9).map(([k, c]) => k + " " + c.toFixed(2)), [], "ישראליות קרובות מדי לקצה");
  assert.ok(f.length >= 35 && i.length >= 40);
});

/* ---- רצועת הגבול: המספרים שבתיעוד (הערת COVER ב-airspace.js + הערת הכיסוי ב-airspace.json) נמדדים כאן מול קו המתאר המלא של ישראל ∪ פלסטין ב-Natural Earth 1:50m (נחלת הכלל; 153 קודקודים, 3 טבעות סגורות). הקודקודים מוטמעים בדיוק המלא של קובץ NE (6 ספרות אחרי הנקודה): עיגול ל-3 ספרות (~55 מ׳) היה מזיז את מרווח מצרים ב-25 מ׳ (1.109 במקום 1.084 ק״מ) ומשאיר את הרצפה המתועדת בלי הוכחה ---- */
const NE_RINGS = [
  [[33.415674,35.840723],[33.361879,35.816125],[33.334107,35.792531],[33.291089,35.785024],[33.256121,35.800038],[33.208577,35.808618],[33.195117,35.826849],[33.163702,35.833283],[33.133173,35.817197],[33.108024,35.824704],[33.084665,35.84508],[32.989367,35.859022],[32.944379,35.887977],[32.875954,35.841863],[32.820094,35.833283],[32.734912,35.787305],[32.728906,35.734473],[32.68208,35.61123],[32.668018,35.594531],[32.640869,35.572852],[32.619873,35.569043],[32.395508,35.551465],[32.40166,35.484375],[32.450635,35.402637],[32.493018,35.386719],[32.507471,35.362109],[32.512939,35.303809],[32.534424,35.193262],[32.460449,35.065039],[32.338184,35.010547],[32.281055,34.999512],[32.160937,34.955957],[32.087109,34.971387],[31.991602,34.978809],[31.913281,34.989746],[31.866406,34.97832],[31.84126,34.953809],[31.82334,34.961133],[31.816797,34.983008],[31.837939,35.053223],[31.816748,35.127148],[31.776318,35.198047],[31.75,35.203711],[31.734473,35.153418],[31.673242,35.034668],[31.602295,34.950977],[31.536572,34.929199],[31.396875,34.872754],[31.368164,34.880469],[31.351318,34.907813],[31.366211,35.101172],[31.422803,35.27666],[31.48291,35.408691],[31.479297,35.450586],[31.325391,35.422852],[31.324854,35.423535],[31.230518,35.400684],[31.214453,35.409668],[31.132422,35.439258],[30.982275,35.383008],[30.860205,35.320117],[30.802246,35.297852],[30.673486,35.236621],[30.523926,35.174023],[30.420898,35.140625],[30.384326,35.148145],[30.195312,35.132617],[30.141699,35.141602],[29.977881,35.068164],[29.896924,35.053418],[29.787061,35.023926],[29.555029,34.973438],[29.477344,34.904297],[29.563916,34.869824],[29.812109,34.791113],[29.982031,34.735059],[30.191455,34.658594],[30.446045,34.529688],[30.507373,34.517773],[30.596289,34.489941],[30.827832,34.400977],[30.99502,34.328516],[31.208301,34.245313],[31.29292,34.34834],[31.362744,34.350195],[31.525635,34.525586],[31.54165,34.524121],[31.584863,34.477344],[31.592285,34.483984],[31.895703,34.678418],[32.196338,34.803809],[32.614062,34.921875],[32.826611,35.005859],[32.967187,35.077051],[33.083691,35.108594],[33.091992,35.22334],[33.079541,35.308887],[33.075684,35.41123],[33.119482,35.493164],[33.250488,35.53252],[33.271484,35.579297],[33.240625,35.60293],[33.275049,35.627246],[33.332617,35.734473],[33.369775,35.7875]],
  [[31.584863,34.477344],[31.54165,34.524121],[31.525635,34.525586],[31.362744,34.350195],[31.29292,34.34834],[31.208301,34.245313],[31.292285,34.2125],[31.322607,34.198145],[31.483789,34.387305]],
  [[32.395508,35.551465],[32.237891,35.57207],[32.103027,35.534766],[31.984912,35.531445],[31.765527,35.558984],[31.672363,35.499414],[31.562354,35.46543],[31.479297,35.450586],[31.48291,35.408691],[31.422803,35.27666],[31.366211,35.101172],[31.351318,34.907813],[31.368164,34.880469],[31.396875,34.872754],[31.536572,34.929199],[31.602295,34.950977],[31.673242,35.034668],[31.734473,35.153418],[31.75,35.203711],[31.776318,35.198047],[31.816748,35.127148],[31.837939,35.053223],[31.816797,34.983008],[31.82334,34.961133],[31.84126,34.953809],[31.866406,34.97832],[31.913281,34.989746],[31.991602,34.978809],[32.087109,34.971387],[32.160937,34.955957],[32.281055,34.999512],[32.338184,35.010547],[32.460449,35.065039],[32.534424,35.193262],[32.512939,35.303809],[32.507471,35.362109],[32.493018,35.386719],[32.450635,35.402637],[32.40166,35.484375]]
];
// חלוקה ממצה של שפת המעטפת לחלונות (תיבות lat/lon). בכל חלון: הרצועה = המרחק המרבי משפת COVER (דגימה כל ~0.25 ק״מ) אל קו NE, והמרווח = המרחק המזערי.
const BAND_WIN = {
  lebanon: [33.0, 33.45, 35.10, 35.75], golan: [32.65, 33.45, 35.75, 35.95], jordan_valley: [31.25, 32.80, 35.40, 35.90], deadsea: [30.84, 31.25, 35.30, 35.50],
  arava: [29.55, 30.84, 34.95, 35.35], egypt_land: [29.55, 31.20, 34.10, 34.90],
  gulf: [29.40, 29.55, 34.80, 35.00], rafah: [31.20, 31.34, 34.0, 34.40], north_edge: [33.0, 33.2, 34.95, 35.10], sea: [31.34, 33.2, 34.0, 34.95]   // מים: לא נכללים במספרי היבשה, אך נספרים כדי שאף קטע בשפה לא יישאר בלי חלון
};
// מספרי התיעוד (ק״מ): רצועה מרבית; מרווח מזערי מקו NE (רצפה, נמדד 0.004–0.11 מעליה; מצרים 0.004); ים: טווח המרחק לחוף
const BAND_DOC = { arava: 3.7, jordan_valley: 3.0, lebanon: 3.0, golan: 2.4, egypt_land: 1.6, deadsea: 5.3 };
const MARGIN_DOC = { arava: 2.0, jordan_valley: 1.7, lebanon: 1.4, golan: 1.0, egypt_land: 1.08 };   // רצפות: מספר שאינו עולה על המדידה בדיוק המלא של NE; מצרים 1.084 (לא 1.1) — בקודקוד COVER 30.431,34.525
const SEA_DOC = [14.1, 25.2];
const nearNE = P => { let best = [Infinity]; NE_RINGS.forEach(r => { const xy = r.map(q => P(q[0], q[1])); for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) { const dx = xy[i][0] - xy[j][0], dy = xy[i][1] - xy[j][1], L = dx * dx + dy * dy, t = L > 0 ? Math.max(0, Math.min(1, -(xy[j][0] * dx + xy[j][1] * dy) / L)) : 0, d = Math.hypot(xy[j][0] + t * dx, xy[j][1] + t * dy); if (d < best[0]) best = [d, r[j][0] + t * (r[i][0] - r[j][0]), r[j][1] + t * (r[i][1] - r[j][1])]; } }); return best; };
let _sweep = null;
function sweep() {   // { חלון: { n, max, maxAt, min, minAt, ne } } + רשימת דגימות בלי חלון
  if (_sweep) return _sweep;
  const res = {}, none = [];
  A.COVER.forEach((a, i) => {
    const b = A.COVER[(i + 1) % A.COVER.length], n = Math.max(1, Math.ceil(Math.hypot((b[0] - a[0]) * 111, (b[1] - a[1]) * 95) / 0.25));
    for (let k = 0; k <= n; k++) {
      const t = k / n, la = a[0] + (b[0] - a[0]) * t, lo = a[1] + (b[1] - a[1]) * t;
      const w = Object.keys(BAND_WIN).find(x => { const bx = BAND_WIN[x]; return la >= bx[0] && la <= bx[1] && lo >= bx[2] && lo <= bx[3]; });
      if (!w) { none.push([la, lo]); continue; }
      const r = nearNE(A.makeProj(la, lo)), d = r[0] / 1000, e = res[w] = res[w] || { n: 0, max: 0, min: Infinity };
      e.n++; if (d > e.max) { e.max = d; e.maxAt = [la, lo]; e.ne = [r[1], r[2]]; } if (d < e.min) { e.min = d; e.minAt = [la, lo]; }
    }
  });
  return (_sweep = { res, none });
}
test("כיסוי: רוחב רצועת הגבול שבתיעוד נמדד — כל מספר בהערת COVER ובהערת airspace.json שווה למדידה (±0.06 ק״מ); כל שפת המעטפת מוקצית לחלון; מרווח מזערי מקו NE", () => {
  const { res, none } = sweep(), src = fs.readFileSync(MOD, "utf8"), note = D.notes.find(n => /^כיסוי:/.test(n));
  assert.deepEqual(none.slice(0, 5), [], "דגימות בשפה בלי חלון: " + none.length);
  assert.ok(Object.keys(BAND_WIN).every(w => res[w] && res[w].n > 20), "לכל חלון דגימות");
  const srcLabel = { arava: "ערבה / ירדן ≤ ", jordan_valley: "עמק הירדן והירמוך ≤ ", lebanon: "לבנון ≤ ", golan: "גולן וחרמון ≤ ", egypt_land: "מצרים (נגב/סיני) ≤ ", deadsea: "ים המלח ≤ " };
  const noteLabel = { arava: "ערבה/ירדן עד ", jordan_valley: "עמק הירדן ", lebanon: "לבנון ", golan: "גולן וחרמון ", egypt_land: "מצרים ", deadsea: "ים המלח " };
  Object.keys(BAND_DOC).forEach(w => {
    assert.ok(Math.abs(res[w].max - BAND_DOC[w]) <= 0.06, w + ": נמדד " + res[w].max.toFixed(2) + " ק״מ ב-" + res[w].maxAt + ", מתועד " + BAND_DOC[w]);
    assert.ok(src.includes(srcLabel[w] + BAND_DOC[w].toFixed(1)), "airspace.js: חסר '" + srcLabel[w] + BAND_DOC[w].toFixed(1) + "'");
    assert.ok(note.includes(noteLabel[w] + BAND_DOC[w].toFixed(1)), "airspace.json: חסר '" + noteLabel[w] + BAND_DOC[w].toFixed(1) + "'");
  });
  assert.ok(src.includes("29.896,35.092") && Math.abs(res.arava.maxAt[0] - 29.896) < 0.01 && Math.abs(res.arava.maxAt[1] - 35.092) < 0.01, "המקסימום בערבה מעוגן בקודקוד CTR אילת: " + res.arava.maxAt);
  // המרווח המזערי מקו NE (ביטחון שלא נחתך שטח ישראלי לפי NE): ירדן ≥ 1.7 (ערבה ≥ 2.0), לבנון ≥ 1.4, גולן וחרמון ≥ 1.0, מצרים ≥ 1.08 — נמדד בכל שפת היבשה, לא רק בקודקודים
  Object.entries(MARGIN_DOC).forEach(([w, floor]) => assert.ok(res[w].min >= floor && res[w].min - floor < 0.12, w + ": מרווח מזערי " + res[w].min.toFixed(2) + " ב-" + res[w].minAt + ", רצפה מתועדת " + floor));
  assert.ok(src.includes("ירדן ≥ 1.7 (ערבה ≥ 2.0), לבנון ≥ 1.4, גולן וחרמון ≥ 1.0, מצרים ≥ 1.08 (1.084 בקודקוד 30.431,34.525)"), "המרווחים בהערת COVER");
  // מצרים: הרצפה המתועדת היא המדידה עצמה (לא עיגול כלפי מעלה): 1.084 ק״מ בקודקוד COVER 30.431,34.525 — מעל 1.08 ולא מעל 1.1 (מוטנט: 1.1 בתיעוד / עיגול NE ל-3 ספרות)
  assert.ok(res.egypt_land.min >= 1.08 && res.egypt_land.min < 1.1 && Math.abs(res.egypt_land.min - 1.084) < 0.002, "מרווח מצרים " + res.egypt_land.min.toFixed(4));
  assert.ok(Math.abs(res.egypt_land.minAt[0] - 30.431) < 0.001 && Math.abs(res.egypt_land.minAt[1] - 34.525) < 0.001, "המינימום במצרים בקודקוד 30.431,34.525: " + res.egypt_land.minAt);
  assert.ok(res.deadsea.min > 1.5, "ים המלח: מרווח מחוף NE " + res.deadsea.min.toFixed(2));
  // שולי הים: הטווח המדוד מחוף NE (בתיעוד: 14.1–25.2)
  assert.ok(Math.abs(res.sea.min - SEA_DOC[0]) <= 0.06 && Math.abs(res.sea.max - SEA_DOC[1]) <= 0.06, "שולי ים " + res.sea.min.toFixed(2) + "–" + res.sea.max.toFixed(2));
  assert.ok(src.includes("14.1–25.2 ק״מ") && note.includes("14–25 ק״מ"), "שולי הים בתיעוד");
  assert.ok(src.includes(A.COVER.length + " קודקודים") && note.includes(A.COVER.length + " קודקודים"), "מספר הקודקודים בתיעוד");
  const km2 = areaKm2(A.COVER.map(q => [q[0], q[1]])); assert.ok(Math.abs(km2 - 34900) < 150 && src.includes("34,900"), "שטח " + km2);
});

// טביעת צורה (גלאי שינוי, לא טענה תיעודית): בכל קו רוחב וקו אורך (כל 0.05°) חיתוכי השפה — כמות זהה וכל קו אורך בתוך 0.012° (~1.1 ק״מ) מהטבלה; וקצוות המעטפת (S/N/W/E). תופס הזזת קודקוד בקטעים שהרצועה/המרווח שלהם אינם מוצמדים (מפרץ אילת, פינת רפיח, שפת הים הצפונית, החלקה לאורך הגבול). שינוי מכוון של COVER ← ליצור את הטבלה מחדש.
const PROFILE = [
  [29.4],[29.45,34.88,34.947],[29.5,34.883,34.974],[29.55,34.862,34.996],[29.6,34.843,35.006],[29.65,34.827,35.025],
  [29.7,34.811,35.031],[29.75,34.795,35.042],[29.8,34.779,35.054],[29.85,34.763,35.072],[29.9,34.747,35.084],[29.95,34.731,35.086],
  [30,34.713,35.107],[30.05,34.694,35.129],[30.1,34.676,35.15],[30.15,34.657,35.163],[30.2,34.639,35.16],[30.25,34.616,35.163],
  [30.3,34.59,35.165],[30.35,34.566,35.177],[30.4,34.541,35.169],[30.45,34.515,35.175],[30.5,34.502,35.189],[30.55,34.49,35.215],
  [30.6,34.474,35.236],[30.65,34.456,35.253],[30.7,34.437,35.276],[30.75,34.418,35.301],[30.8,34.399,35.32],[30.85,34.378,35.351],
  [30.9,34.356,35.377],[30.95,34.335,35.416],[31,34.313,35.436],[31.05,34.292,35.446],[31.1,34.273,35.456],[31.15,34.254,35.452],
  [31.2,34.235,35.434],[31.25,34.216,35.431],[31.3,34.157,34.163,34.192,35.438],[31.35,34.05,35.448],[31.4,34.075,35.458],[31.45,34.1,35.468],
  [31.5,34.128,35.477],[31.55,34.169,35.49],[31.6,34.21,35.503],[31.65,34.243,35.516],[31.7,34.277,35.546],[31.75,34.31,35.578],
  [31.8,34.343,35.579],[31.85,34.377,35.572],[31.9,34.41,35.565],[31.95,34.43,35.562],[32,34.45,35.559],[32.05,34.47,35.556],
  [32.1,34.49,35.559],[32.15,34.51,35.572],[32.2,34.53,35.587],[32.25,34.544,35.596],[32.3,34.559,35.588],[32.35,34.573,35.582],
  [32.4,34.587,35.58],[32.45,34.601,35.579],[32.5,34.616,35.583],[32.55,34.63,35.587],[32.6,34.644,35.592],[32.65,34.663,35.613],
  [32.7,34.684,35.718],[32.75,34.706,35.813],[32.8,34.727,35.837],[32.85,34.75,35.852],[32.9,34.775,35.874],[32.95,34.8,35.901],
  [33,34.819,35.875],[33.05,34.834,35.865],[33.1,34.849,35.317,35.423,35.851],[33.15,35.484,35.843],[33.2,35.499,35.84],[33.25,35.513,35.815],
  [33.3,35.642,35.804],[33.35,35.727,35.822],[33.4,35.797,35.853],[33.45]
];   // [קו רוחב, ...קווי אורך של חיתוכי השפה עם הקו, ממוינים]
const PROFILE_FINE = [[29.46,34.882,34.952],[29.47,34.888,34.958],[29.48,34.89,34.964],[29.49,34.886,34.969],[29.525,34.872,34.98],[31.31,34.118,35.44],[31.32,34.079,35.442],[31.33,34.04,35.444]];   // שורות נוספות סביב טאבה (29.46–29.49) ופינת רפיח (31.31–31.33), שם הקודקודים צפופים
const PROFILE_COL = [
  [34.05,31.327,31.35],[34.1,31.315,31.45],[34.15,31.302,31.527],[34.2,31.286,31.588],[34.25,31.16,31.66],[34.3,31.031,31.735],
  [34.35,30.915,31.81],[34.4,30.797,31.885],[34.45,30.665,32],[34.5,30.51,32.125],[34.55,30.381,32.27],[34.6,30.281,32.445],
  [34.65,30.169,32.62],[34.7,30.035,32.737],[34.75,29.891,32.85],[34.8,29.735,32.95],[34.85,29.579,33.105],[34.9,29.449,33.105],
  [34.95,29.456,33.105],[35,29.571,33.105],[35.05,29.782,33.105],[35.1,29.981,33.105],[35.15,30.101,33.105],[35.2,30.524,33.105],
  [35.25,30.643,33.105],[35.3,30.746,33.108],[35.35,30.848,33.094],[35.4,30.944,33.094],[35.45,31.056,31.156,31.362,33.116],[35.5,31.588,33.205],
  [35.55,31.706,33.276],[35.6,32.634,33.282],[35.65,32.67,33.305],[35.7,32.692,33.334],[35.75,32.709,33.365],[35.8,32.718,33.402],
  [35.85,32.841,33.101,33.395,33.429],[35.9,32.943,32.952]
];   // [קו אורך, ...קווי רוחב של חיתוכי השפה עם הקו, ממוינים]
test("כיסוי: טביעת צורה — חיתוכי שפת המעטפת בכל 0.05° רוחב וכל 0.05° אורך תואמים לטבלאות (±0.012°), וקצוות המעטפת במקומם", () => {
  const bad = [];
  PROFILE.concat(PROFILE_FINE).forEach(([L, ...want]) => {
    const got = [];
    A.COVER.forEach((a, i) => { const b = A.COVER[(i + 1) % A.COVER.length]; if ((a[0] <= L) !== (b[0] <= L)) got.push(a[1] + (L - a[0]) / (b[0] - a[0]) * (b[1] - a[1])); });
    got.sort((x, y) => x - y);
    if (got.length !== want.length || got.some((g, k) => Math.abs(g - want[k]) > 0.012)) bad.push(L + ": " + got.map(g => g.toFixed(3)) + " מול " + want);
  });
  PROFILE_COL.forEach(([L, ...want]) => {
    const got = [];
    A.COVER.forEach((a, i) => { const b = A.COVER[(i + 1) % A.COVER.length]; if ((a[1] <= L) !== (b[1] <= L)) got.push(a[0] + (L - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); });
    got.sort((x, y) => x - y);
    if (got.length !== want.length || got.some((g, k) => Math.abs(g - want[k]) > 0.012)) bad.push("אורך " + L + ": " + got.map(g => g.toFixed(3)) + " מול " + want);
  });
  assert.deepEqual(bad, []);
  // חלונות שאין להם מספר בתיעוד: [מרחק מזערי, מרחק מרבי] מקו NE (ק״מ, ±0.06) — מפרץ אילת (טאבה), פינת רפיח, שפת הים הצפונית ומרווח ים המלח
  const { res } = sweep();
  Object.entries({ gulf: [1.11, 5.12], rafah: [1.13, 15.06], north_edge: [2.48, 14.75], deadsea: [1.74, 5.27] }).forEach(([w, [mn, mx]]) =>
    assert.ok(Math.abs(res[w].min - mn) <= 0.06 && Math.abs(res[w].max - mx) <= 0.06, w + ": " + res[w].min.toFixed(2) + "–" + res[w].max.toFixed(2) + " מול " + mn + "–" + mx));
  const las = A.COVER.map(q => q[0]), los = A.COVER.map(q => q[1]);
  [[Math.min(...las), 29.449], [Math.max(...las), 33.431], [Math.min(...los), 34.04], [Math.max(...los), 35.902]].forEach(([g, w], k) => assert.ok(Math.abs(g - w) <= 0.012, "קצה " + "SNWE"[k] + ": " + g + " מול " + w));
});

test("כיסוי: התוצאה בתוך הרצועה כמתועד — נקודה מחוץ לקו NE: covered=true, modeS=false, controlled=false רק בלי פגיעה/שדה; עם שדה בקרבה true; בלי רשימת שדות null", () => {
  const { res } = sweep();
  ["lebanon", "jordan_valley", "egypt_land", "golan"].forEach(w => {
    const m = res[w], la = m.maxAt[0] + 0.5 * (m.ne[0] - m.maxAt[0]), lo = m.maxAt[1] + 0.5 * (m.ne[1] - m.maxAt[1]);   // באמצע הרצועה: חצי הדרך משפת המעטפת אל קו ה-NE (במצרים הרצועה המרבית 1.60, ולכן האמצע ≈ 0.80 — הסף 0.75 נותן מרווח לשגיאת עיגול)
    const dNE = nearNE(A.makeProj(la, lo))[0] / 1000;
    assert.ok(dNE > 0.75 && coverClr(la, lo) > 0.75, w + ": נקודת בדיקה " + [la, lo] + " ברצועה (" + dNE.toFixed(2) + " ק״מ מקו NE, " + coverClr(la, lo).toFixed(2) + " ק״מ בתוך הקצה)");
    const r = A.check(circle(la, lo, 100), D);
    assert.equal(r.covered, true, w); assert.equal(r.modeS, false, w); assert.equal(r.controlled, false, w + ": 'לא מבוקר' בנקודה שמחוץ לקו NE — זו הרצועה המתועדת");
    ["ctr", "atz", "tma", "nearMargin", "proxy"].forEach(f => assert.deepEqual(r[f], [], w + " " + f));
    assert.equal(r.complete, false, w);
    assert.equal(A.check(circle(la, lo, 100, { airfields: null }), D).controlled, null, w + ": בלי רשימת שדות — null");
    const px = A.check(circle(la, lo, 100, { airfields: [af(2000)] }), D); assert.equal(px.controlled, true, w); assert.equal(px.proxy.length, 1, w);
  });
});

test("כיסוי: טאבה (מצרים) ו-29.89,35.11 — מה שהתיעוד אומר עליהן; טאבה controlled=true רק בגלל CTR אילת", () => {
  const taba = [29.4917, 34.8947];
  const clr = coverClr(taba[0], taba[1]); assert.ok(clr > 0.7 && clr < 1.0, "טאבה בפנים ב-" + clr.toFixed(2) + " ק״מ (מתועד: 0.8)");
  const r = A.check(circle(taba[0], taba[1], 300), D);
  assert.equal(r.covered, true); assert.equal(r.modeS, false); assert.equal(r.controlled, true);
  assert.deepEqual(ids(r.nearMargin), ["LL-CTR-LLER-S"], "הפגיעה היחידה: CTR אילת דרום (במרווח)");
  const noEilat = { ...D, items: D.items.filter(it => !/^LL-CTR-LLER/.test(it.id)) };
  const q = A.check(circle(taba[0], taba[1], 300), noEilat);
  assert.equal(q.covered, true); assert.equal(q.controlled, false, "בלי CTR אילת טאבה הייתה מקבלת 'לא מבוקר' — זו הרצועה");
  assert.ok(A.check(circle(taba[0], taba[1], 900), D).covered === false, "R גדול מהמרווח (0.8 ק״מ) ← לא מכוסה");
  // 29.89,35.11 (בסבב 2: covered:true / controlled:false, 5.5 ק״מ ממקום קו NE) — אחרי התיקון מחוץ למעטפת: לא נקבע, ובכל מקרה לא false
  const j = A.check(circle(29.89, 35.11, 300), D);
  assert.equal(j.covered, false); assert.notEqual(j.controlled, false); assert.equal(j.modeS, null);
  assert.ok(coverClr(29.89, 35.11) < -1.5, "בחוץ ב-" + coverClr(29.89, 35.11).toFixed(2));
  // קודקוד הגבול הרשמי של CTR אילת ב-AIP (29.8931,35.0842) בפנים ב-≥ 0.5 ק״מ — העוגן של הרצועה בערבה
  assert.ok(coverClr(29.8931, 35.0842) >= 0.5);
});

test("כיסוי: אזור מחוץ ל-ישראל ← controlled=null + פער עברי + modeS=null + covered=false (בלי ממצאים); אותו אזור בישראל — לא", () => {
  Object.entries(FOREIGN).forEach(([k, [la, lo]]) => {
    const r = A.check(circle(la, lo, 500), D);
    if (lo < 34.0) { assertFailShape(r, "out_of_coverage"); assert.ok(r.gaps[0].includes(COVER_PHRASE) && r.reasons[0].includes(COVER_PHRASE), k); return; }
    assert.equal(r.ok, true, k); assert.equal(r.controlled, null, k); assert.equal(r.covered, false, k); assert.equal(r.groundLevel, null, k); assert.equal(r.lowerFtAgl, null, k);
    assert.equal(r.modeS, null, k); assert.equal(r.modeSRef, "", k); assert.equal(r.complete, false, k);
    ["ctr", "atz", "tma", "nearMargin", "proxy", "excluded"].forEach(f => assert.deepEqual(r[f], [], k + " " + f));
    assert.ok(r.gaps[0].includes(COVER_PHRASE), "הפער הראשון: " + r.gaps[0]); assert.ok(r.gaps.length >= 2 && r.gaps.length <= 10);
    assert.deepEqual(r.reasons, ["האזור מחוץ לכיסוי ה-AIP של ישראל — קיום TMZ / Mode-S Veil והסיווג של המרחב האווירי שלו לא נקבעו."], k + ": נימוק יחיד, בלי הצהרת 'לא נמצאה חפיפה'");
  });
  [[33.89, 35.5], [31.0, 33.0], [35.0, 35.0]].forEach(([la, lo]) => { const r = A.check(circle(la, lo, 500), D); assertFailShape(r, "out_of_coverage"); assert.ok(r.gaps[0].includes(COVER_PHRASE) && r.message.includes(COVER_PHRASE)); });
  Object.entries(ISRAELI).forEach(([k, [la, lo]]) => { const r = A.check(circle(la, lo, 300), D); assert.equal(r.covered, true, k); assert.equal(r.modeS, false, k); assert.ok(!r.gaps.some(g => g.includes(COVER_PHRASE)), k); });
  const sb = A.check(circle(30.87, 34.78, 500), D); assert.equal(sb.controlled, false); assert.equal(sb.covered, true); assert.equal(sb.complete, false, "complete נשאר false בגלל 17 מרחבים בלי גבול");
});

test("כיסוי: ממצא חיובי מחוץ לכיסוי נשמר true (שמרני), אך modeS=null ו-covered=false; נקרבה (proxy) גם כן", () => {
  const r = A.check(circle(29.5267, 35.0078, 4000, { airfields: [] }), D);   // מרכז בעקבה; הרדיוס מגיע ל-CTR אילת
  assert.equal(r.covered, false); assert.equal(r.controlled, true); assert.ok(r.ctr.length + r.nearMargin.length >= 1, JSON.stringify(ids(r.ctr)));
  assert.equal(r.modeS, null); assert.equal(r.modeSRef, ""); assert.match(r.reasons[0], new RegExp(COVER_PHRASE)); assert.ok(r.gaps[0].includes(COVER_PHRASE)); assert.equal(r.complete, false);
  assert.ok(r.reasons.length >= 2 && r.reasons.length <= 4);
  const px = A.check(circle(31.95, 35.93, 100, { airfields: [af(500)] }), D);   // עמאן + "שדה" בקרבה
  assert.equal(px.controlled, true); assert.equal(px.proxy.length, 1); assert.equal(px.covered, false); assert.equal(px.groundLevel, true);
});

test("כיסוי: האזור כולו — מעגל שחוצה את הגבול ← מחוץ; נתיב שקודקוד שלו בחוץ ← מחוץ; מרחק הניקיון מדויק (±300 מ׳ מול Vincenty)", () => {
  const c = [30.87, 34.78], d = distBoundary(c[0], c[1], A.COVER.map(q => [q[0], q[1]]));
  assert.ok(d > 30000 && d < 50000, "מרחק לגבול " + d);
  const o = { airfieldScanM: 1e6 };
  const inn = A.check(circle(c[0], c[1], d - 300), D, o), out = A.check(circle(c[0], c[1], d + 300), D, o);
  assert.equal(inn.covered, true); assert.equal(inn.modeS, false); assert.equal(out.covered, false); assert.equal(out.modeS, null); assert.ok(out.gaps[0].includes(COVER_PHRASE));
  assert.equal(A.check(route([[30.87, 34.78], [30.87, 34.9]], 500), D, o).covered, true);
  assert.equal(A.check(route([[30.87, 34.78], [30.87, 34.2]], 500), D, o).covered, false, "קודקוד אחרון בסיני");
  assert.equal(A.check(route([[30.87, 34.2], [30.87, 34.78]], 500), D, o).covered, false, "קודקוד ראשון בסיני");
  assert.equal(A.check(route([[30.87, 34.78], [30.87, 34.9], [30.4, 34.9]], 500), D, o).covered, true);
  const gz = A.check(route([[31.3, 34.5], [31.5, 34.0]], 500), D, o); assert.equal(gz.covered, false, "נתיב לים רחוק");
});

test("כיסוי: insideWithClearance — חיתוך צלע ללא קודקוד בחוץ (מעטפת קעורה בצורת U), מרחק ≥ W כולל, נקודה בודדת", () => {
  const U = [[0, 0], [100, 0], [100, 100], [70, 100], [70, 30], [30, 30], [30, 100], [0, 100]];
  assert.equal(A.insideWithClearance([[10, 90], [90, 90]], U, 1), false, "שני הקצוות בפנים אך הקטע חוצה את החריץ");
  assert.equal(A.insideWithClearance([[10, 10], [90, 10]], U, 5), true);
  assert.equal(A.insideWithClearance([[10, 10], [90, 10]], U, 10), true, "מרחק 10 = W ← כולל");
  assert.equal(A.insideWithClearance([[10, 10], [90, 10]], U, 10.01), false);
  assert.equal(A.insideWithClearance([[50, 15]], U, 15), true); assert.equal(A.insideWithClearance([[50, 15]], U, 15.01), false);
  assert.equal(A.insideWithClearance([[50, 60]], U, 0), false, "נקודה בתוך החריץ (בחוץ)"); assert.equal(A.insideWithClearance([[10, 90]], U, 0), true);
  assert.equal(A.insideWithClearance([[10, 90], [10, 20]], U, 9.99), true); assert.equal(A.insideWithClearance([[10, 90], [10, 20]], U, 10.01), false, "קצה מקביל לצלע");
  assert.equal(A.insideWithClearance([[150, 50]], U, 0), false);
  // נתיב של 3 נקודות: רק הקטע השני חוצה את החריץ (שלושת הקודקודים בפנים; הקטע הראשון בזרוע השמאלית)
  assert.equal(A.insideWithClearance([[10, 10], [10, 90], [90, 90]], U, 1), false, "רק הקטע האחרון חוצה");
  assert.equal(A.insideWithClearance([[10, 10], [10, 90], [10, 50]], U, 1), true, "אותו נתיב בלי חצייה");
  // W=0: אין הסתמכות על חיתוך צלעות — קודקוד שאינו הראשון בחוץ ← false
  assert.equal(A.insideWithClearance([[10, 90], [150, 50]], U, 0), false, "קודקוד שני בחוץ");
  assert.equal(A.insideWithClearance([[10, 10], [10, 90], [150, 50]], U, 0), false, "קודקוד שלישי בחוץ");
});

/* ---- סדר הנימוקים: שורת ה-TMZ/Mode-S (ENR 2.2 NIL) ראשונה, ונחשפת גם ב-modeSRef ---- */
test("נימוקים: שורת ה-TMZ/Mode-S ראשונה ← צרכן ששומר 3 שורות שומר את ההפניה; modeSRef זהה לשורה; ריק כש-modeS אינו false", () => {
  const r = A.check(circle(32.08, 34.76, 50, { airfields: [af(5000)] }), D);
  assert.equal(r.reasons.length, 4); assert.equal(r.modeS, false);
  assert.match(r.reasons[0], /^אין מרחב TMZ, RMZ או Mode-S Veil בישראל \(AIP ישראל ENR 2\.2 — NIL\)\.$/);
  assert.equal(r.modeSRef, r.reasons[0]); assert.ok(r.modeSRef.length > 20);
  assert.ok(r.reasons.slice(0, 3).some(x => /ENR 2\.2 — NIL/.test(x)), "אחרי חיתוך ל-3 שורות ההפניה נשארת");
  assert.ok(!r.reasons.slice(1).some(x => /TMZ/.test(x)), "שורת ה-TMZ רק פעם אחת");
  const nm = clone(D); delete nm.tmz; const n = A.check(circle(32.08, 34.76, 50), nm);
  assert.equal(n.modeS, null); assert.equal(n.modeSRef, ""); assert.match(n.reasons[0], /לא נקבע/);
  const ref = clone(D); ref.tmz.ref = "REF<&>"; const q = A.check(circle(30.87, 34.78, 100), ref); assert.equal(q.modeSRef, "אין מרחב TMZ, RMZ או Mode-S Veil בישראל (REF‹＆›).");
  assert.equal(A.check(null, D).modeSRef, ""); assert.equal(A.check(circle(32, 34.8, 100), null).modeSRef, "");
  const none = A.check(circle(30.87, 34.78, 100), D); assert.equal(none.reasons.length, 2); assert.equal(none.reasons[0], none.modeSRef); assert.match(none.reasons[1], /^לא נמצאה חפיפה/);
  assert.ok(A.check(circle(32.0114, 34.8867, 300), D).reasons.every((x, i, a) => i === 0 || !/TMZ/.test(x)));
});

/* ---- "ועוד N" אחד ---- */
test("נימוקים: ברשימת ה-proxy יש 'ועוד N' אחד בלבד — N הוא המספר הכולל פחות השניים המוצגים (גם מעל תקרת 20)", () => {
  const R = 100, run = n => A.check(circle(NEG[0], NEG[1], R, { airfields: Array.from({ length: n }, (_, i) => af(R + 500 + i * 10, { name: "N" + i, id: "way/" + i })) }), D);
  const more = n => { const line = run(n).reasons[3 - 2]; return [(line.match(/ועוד/g) || []).length, (/ועוד (\d+)/.exec(line) || [])[1]]; };
  assert.deepEqual(more(25), [1, "23"]); assert.deepEqual(more(21), [1, "19"]); assert.deepEqual(more(20), [1, "18"]); assert.deepEqual(more(3), [1, "1"]); assert.deepEqual(more(2), [0, undefined]); assert.deepEqual(more(1), [0, undefined]);
  assert.equal(run(25).proxy.length, 20);
  assert.match(run(25).reasons[1], /^גבולות המרחב אינם זמינים בפורמט דיגיטלי — הוחל קרבה לשדה תעופה כחלופה שמרנית: N0 — 500 מ׳ מקצה האזור; N1 — 510 מ׳ מקצה האזור ועוד 23\.$/);
  // רשומות עם אותו טקסט (שם+מרחק) מקובצות לשורה אחת, אך נספרות בסכום
  const dup = A.check(circle(NEG[0], NEG[1], R, { airfields: [af(R + 500, { name: "Dup", id: "a" }), af(R + 500, { name: "Dup", id: "b" }), af(R + 500, { name: "Dup", id: "c" }), af(R + 600, { name: "Other" }), af(R + 700, { name: "Third" }), af(R + 800, { name: "Fourth" })] }), D);
  assert.match(dup.reasons[1], /: Dup — 500 מ׳ מקצה האזור; Other — 600 מ׳ מקצה האזור ועוד 2\.$/);
  const dup2 = A.check(circle(NEG[0], NEG[1], R, { airfields: [af(R + 500, { name: "Dup" }), af(R + 500, { name: "Dup" }), af(R + 600, { name: "Other" })] }), D);
  assert.match(dup2.reasons[1], /: Dup — 500 מ׳ מקצה האזור; Other — 600 מ׳ מקצה האזור\.$/);
  // גם שאר הרשימות (חפיפה/מרווח/פערים): "ועוד" אחד
  const poly = sq(31, 34.5, 0.02), many = synth(["a", "b", "c", "d", "e"].map(i => sitem(i, "CTR", { polygon: poly })));
  assert.match(A.check(circle(31, 34.5, 100), many).reasons[1], /^האזור נמצא בתוך: a \(קרקע–2,000 רגל\); b \(קרקע–2,000 רגל\) ועוד 3\.$/);
});

/* ---- ניטרול HTML ---- */
test("HTML: clip מחליף < > & \" ' בתווים דומים בכל מחרוזת שיכולה להגיע מרשימת השדות / ה-hint / הנתונים; עברית וגרשיים עבריים נשמרים", () => {
  const hostile = { type: "aerodrome", name: "<img src=x onerror=alert(1)>", icao: "\"><script>", d: 1000, id: "x&y'z" };
  const r = A.check(circle(30.87, 34.78, 100, { airfields: [hostile], hint: "<b>\"hi\"&'x'</b>" }), D);
  assert.equal(r.proxy.length, 1); const pr = r.proxy[0];
  assert.equal(pr.name, "\u2039img src=x onerror=alert(1)\u203a"); assert.equal(pr.icao, "\u201d\u203a\u2039scri\u2026"); assert.equal(pr.id, "x\uff06y\u2019z");
  assert.equal(r.hint, "\u2039b\u203a\u201dhi\u201d\uff06\u2019x\u2019\u2039/b\u203a");
  assert.ok(r.reasons.some(x => x.includes("\u2039img src=x onerror=alert(1)\u203a")), "השם המנוטרל מופיע בנימוק");
  let n = 0; walkStrings(r, (s, p) => { n++; assert.ok(!/[<>&"']/.test(s), p + ": " + s); }); assert.ok(n >= 10, "מחרוזות שנבדקו: " + n);
  // נתונים: כל שדה מחרוזת שהמודול מוציא (he, name, class, page_date, edition, tmz.ref, standing_gaps)
  const it = sitem("h1", "CTR", { polygon: sq(31, 34.5, 0.02) }, { he: "א<b>&\"ב'", name: "N<1>&\"'", class: "D<&>\"'", src: { url: "u", page: 1, page_date: "<d>&\"'" } });
  const data = synth([it], { edition: "E<&>\"'", standing_gaps: ["g<>&\"'", "g2"] }); data.tmz.ref = "R<>&\"'";
  const dr = A.check(circle(31, 34.5, 100), data); assert.equal(dr.ctr.length, 1);
  walkStrings(dr, (s, p) => assert.ok(!/[<>&"']/.test(s), p + ": " + s));
  assert.equal(dr.ctr[0].he, "א\u2039b\u203a\uff06\u201dב\u2019"); assert.equal(dr.ctr[0].cls, "D\u2039\uff06\u203a\u201d\u2019"); assert.equal(dr.ctr[0].pageDate, "\u2039d\u203a\uff06\u201d\u2019"); assert.equal(dr.source, "E\u2039\uff06\u203a\u201d\u2019");
  assert.equal(dr.gaps.find(g => g.startsWith("g")), "g\u2039\u203a\uff06\u201d\u2019"); assert.equal(dr.modeSRef, "אין מרחב TMZ, RMZ או Mode-S Veil בישראל (R\u2039\u203a\uff06\u201d\u2019).");
  const nm2 = A.check(circle(31, 34.5, 100), synth([sitem("h2", "CTR", { polygon: sq(31, 34.5, 0.02) }, { name: "N<1>&\"'" })])); assert.equal(nm2.ctr[0].name, "N\u20391\u203a\uff06\u201d\u2019");
  // עברית וגרשיים עבריים (״ ׳) ו-מקף אינם משתנים
  assert.equal(A.check(circle(30.87, 34.78, 100, { airfields: [af(1000, { name: "נתב״ג — מנחת א׳" })] }), D).proxy[0].name, "נתב״ג — מנחת א׳");
  // כל פריטי הנתונים האמיתיים: אין תווי HTML בפלט
  D.items.forEach(x => { const c = x.circle || (x.polygon || x.partial_points) && { lat: (x.polygon || x.partial_points)[0][0], lon: (x.polygon || x.partial_points)[0][1] }; if (!c) return; walkStrings(A.check(circle(c.lat, c.lon, 100), D, { marginM: 5000 }), (s, p) => assert.ok(!/[<>&"']/.test(s), x.id + p + ": " + s)); });
});

/* ---- נתונים: פערים קבועים ---- */
test("נתונים: standing_gaps — 3 משפטים (FIR/ACC, רשימת ATZ של מנחתים חלקית, מחלקה/AMSL של TMA) ומופיעים בכל תוצאה", () => {
  assert.equal(D.standing_gaps.length, 3); assert.ok(D.standing_gaps.every(g => typeof g === "string" && g.length > 40 && g.length <= 300));
  assert.match(D.standing_gaps[0], /FIR/); const atz = D.standing_gaps.find(g => /ATZ/.test(g)), cls = D.standing_gaps.find(g => /TMA/.test(g));
  assert.ok(atz && /מנחת/.test(atz) && /באר שבע/.test(atz) && /מגידו/.test(atz) && /ראשון לציון/.test(atz) && /ייתכן/.test(atz), atz);
  assert.ok(cls && /ENR 1\.4/.test(cls) && /AMSL/.test(cls) && /C\/D/.test(cls), cls);
  assert.ok(D.notes.some(n => /ATZ של מנחתים/.test(n) && /D\/E\/F/.test(n)) && D.notes.some(n => /ENR 1\.4/.test(n) && /AMSL/.test(n)) && D.notes.some(n => /airspace\.js/.test(n)));
  const same = x => assert.deepEqual(D.standing_gaps.filter(g => !x.gaps.includes(g)), []);
  same(A.check(circle(32.0114, 34.8867, 300), D)); same(A.check(circle(30.87, 34.78, 500), D)); same(A.check(circle(31.95, 35.93, 500), D));
  const worst = A.check({ area: { kind: "circle", lat: 31.95, lon: 35.93, R: 9000 } }, D, { nowMs: Date.parse("2028-01-01") });   // כיסוי חסר + גובה חסר + רשימת שדות חסרה + נתונים ישנים
  assert.ok(worst.gaps.length >= 8 && worst.gaps.length <= 10, String(worst.gaps.length)); same(worst); assert.ok(worst.gaps[0].includes(COVER_PHRASE));
  assert.ok(D.standing_gaps.every(g => !/[<>&"']/.test(g)), "הפערים הקבועים נקיים מתווי HTML כבר במקור");
  assert.ok(A.check(circle(32.0114, 34.8867, 300), D).gaps.every(g => g.length <= 300));
});

/* ---- פערים: סדר חשיבות וחיתוך ל-10 ---- */
const manyGapsData = k => {
  const d = synth([
    sitem("ap", "CTR", {}, { partial: true, partial_points: sq(31.0, 34.5, 0.05), floor: { ft: 1000, datum: "AMSL", text: "x" } }),   // חפיפה: רצפת AMSL + גבול מקורב
    sitem("none", "CTR", {}), sitem("part", "ATZ", { circle: { lat: 31.5, lon: 34.9, r_m: 2000 } }, { partial: true }), sitem("bad", "XYZ", { polygon: sq(31, 34.9, 0.05) })
  ], { fetched: "2026-01-01" });
  d.standing_gaps = ["ש1", "ש2", "ש3"].slice(0, k); delete d.tmz; return d;
};
test("פערים: חיתוך ל-10 — עשרה בדיוק נשמרים, 11/12 נחתכים מהסוף (פערי TMZ ואז תיאור), הפערים הקבועים והכיסוי נשמרים תמיד", () => {
  const inp = { area: { kind: "circle", lat: 31.0, lon: 34.5, R: 100 }, airfields: null }, now = { nowMs: Date.parse("2027-01-01") };   // בלי heightM וגם רשימת שדות חסרה
  const g1 = A.check(inp, manyGapsData(1), now).gaps, g2 = A.check(inp, manyGapsData(2), now).gaps, g3 = A.check(inp, manyGapsData(3), now).gaps;
  const names = ["גובה", "שדות התעופה", "פגומים", "נשלפו", "ש1", "רצפת", "מקורב: קטעי גבול", "1 מרחבים ב-AIP", "מרחבים בגבולות חלקיים", "TMZ / Mode-S Veil חסרים"];
  const idx = (g, re) => g.findIndex(x => x.includes(re));
  assert.equal(g1.length, 10, "9 פערים + 1 קבוע = 10 בדיוק"); names.forEach(n => assert.ok(idx(g1, n) >= 0, "חסר: " + n + "\n" + g1.join("\n")));
  assert.deepEqual(names.map(n => idx(g1, n)), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "סדר: קלט, נתונים, קבועים, תיאור, TMZ");
  assert.equal(g2.length, 10, "11 גולמיים ← 10"); assert.ok(idx(g2, "ש1") >= 0 && idx(g2, "ש2") >= 0); assert.equal(idx(g2, "TMZ / Mode-S Veil חסרים"), -1, "הזנב (TMZ) נחתך"); assert.ok(idx(g2, "מרחבים בגבולות חלקיים") >= 0);
  assert.equal(g3.length, 10, "12 גולמיים ← 10"); assert.ok(["ש1", "ש2", "ש3"].every(s => idx(g3, s) >= 0)); assert.equal(idx(g3, "TMZ / Mode-S Veil חסרים"), -1); assert.equal(idx(g3, "מרחבים בגבולות חלקיים"), -1, "גם פער 'חלקיים' נחתך");
  assert.ok(idx(g3, "1 מרחבים ב-AIP") >= 0, "המשפט לפני האחרון נשמר");
  // כיסוי חסר (מחוץ לישראל) — הפער הראשון תמיד
  const out = A.check({ area: { kind: "circle", lat: 31.95, lon: 35.93, R: 100 }, airfields: null }, manyGapsData(3), now);
  assert.equal(out.gaps.length, 10); assert.ok(out.gaps[0].includes(COVER_PHRASE)); assert.ok(["ש1", "ש2", "ש3"].every(s => out.gaps.includes(s)));
  assert.equal(new Set(out.gaps).size, out.gaps.length, "בלי כפילויות");
});

test("פערים: רשימת המרחבים החלקיים — מעל 6 שמות ← ״ועוד N״ אחד (לא ״ועוד״ חשוף)", () => {
  const mk = n => synth(Array.from({ length: n }, (_, i) => sitem("p" + i, "ATZ", { circle: { lat: 31.5 + i * 0.001, lon: 34.9, r_m: 100 } }, { partial: true })), { fetched: "2026-01-01" });
  const part = r => r.gaps.find(g => g.includes("מרחבים בגבולות חלקיים"));
  const six = part(A.check({ area: { kind: "circle", lat: 31.0, lon: 34.5, R: 100 }, heightM: 50, airfields: [] }, mk(6)));
  assert.ok(six && !six.includes("ועוד"), six);
  const nine = part(A.check({ area: { kind: "circle", lat: 31.0, lon: 34.5, R: 100 }, heightM: 50, airfields: [] }, mk(9)));
  assert.ok(nine && nine.includes("(p0, p1, p2, p3, p4, p5 ועוד 3)") && nine.startsWith("9 מרחבים"), nine);
  assert.equal((nine.match(/ועוד/g) || []).length, 1);
});

/* ---- שדות תעופה: רשימה לא שמישה לעולם אינה מובילה ל-false ---- */
test("שדות תעופה: null/חסר/לא-מערך/דליל/פגום ← controlled=null; [] תקין ← false; המטפל חייב להעביר null (לא []) כשהשאילתה הרחוקה נכשלה", () => {
  const run = airfields => A.check({ area: { kind: "circle", lat: 30.87, lon: 34.78, R: 100 }, heightM: 50, airfields }, D);
  assert.equal(run([]).controlled, false, "[] = אין שדות — תקין");
  [null, undefined, {}, "x", 5, new Array(3), [af(500), , af(600)], [undefined], [af(500), null], [af(500), { d: "5" }], [af(500), { type: "aerodrome" }]].forEach((a, i) => { const r = run(a); assert.equal(r.controlled === false, false, "מקרה " + i + ": " + String(a)); if (!(Array.isArray(a) && a.some(x => x && x.d === 500) && r.controlled === true)) assert.equal(r.controlled, null, "מקרה " + i); assert.equal(r.complete, false); assert.ok(r.gaps.some(g => /שדות התעופה חסרים|רשומות שדה תעופה פגומות/.test(g)), "מקרה " + i); });
  const hole = run(new Array(3)); assert.equal(hole.controlled, null); assert.ok(hole.gaps.some(g => /^3 רשומות שדה תעופה פגומות/.test(g)), hole.gaps.join("|"));
  assert.equal(run([af(500)]).controlled, true, "ממצא חיובי גובר על רשומות פגומות"); assert.equal(run([af(500), null]).controlled, true);
  assert.equal(run(Array.from({ length: 20001 }, () => af(500))).controlled, null);
  assert.equal(A.check({ area: { kind: "circle", lat: 30.87, lon: 34.78, R: 100 }, heightM: 50 }, D).controlled, null, "בלי שדה airfields בכלל");
});

/* ---- פערי בדיקה שנמצאו בבדיקת מוטציות (אימות מקורי) ---- */
const gmk = (id, dist, extra) => sitem(id, "CTR", { polygon: sq(30.9 + (100 + dist) / 110860 + 0.01, 34.5, 0.01) }, extra);
test("מוטציות (א): פגיעה קרובה בלבד (nearMargin) בפריט קרקע ← groundLevel=true ו-lowerFtAgl=0; בפריט AMSL ← false/null", () => {
  const g = A.check(circle(30.9, 34.5, 100, { heightM: 50 }), synth([gmk("g", 400)]));
  assert.deepEqual(ids(g.ctr), []); assert.deepEqual(ids(g.nearMargin), ["g"]); assert.equal(g.controlled, true); assert.equal(g.groundLevel, true); assert.equal(g.lowerFtAgl, 0);
  const am = A.check(circle(30.9, 34.5, 100, { heightM: 50 }), synth([gmk("a", 400, { floor: { ft: 6000, datum: "AMSL", text: "x" } })]));
  assert.deepEqual(ids(am.nearMargin), ["a"]); assert.equal(am.controlled, true); assert.equal(am.groundLevel, false); assert.equal(am.lowerFtAgl, null);
  // קרקע בקרבה + AMSL בחפיפה ← קרקע מנצחת; AMSL בחפיפה + קרקע רחוקה (מחוץ למרווח) ← false
  const mix = A.check(circle(30.9, 34.5, 100, { heightM: 50 }), synth([gmk("g", 400), sitem("ov", "TMA", { polygon: sq(30.9, 34.5, 0.01) }, { floor: { ft: 6000, datum: "AMSL", text: "x" } })]));
  assert.deepEqual(ids(mix.tma), ["ov"]); assert.deepEqual(ids(mix.nearMargin), ["g"]); assert.equal(mix.groundLevel, true); assert.equal(mix.lowerFtAgl, 0);
  const far = A.check(circle(30.9, 34.5, 100, { heightM: 50 }), synth([gmk("g", 1500), sitem("ov", "TMA", { polygon: sq(30.9, 34.5, 0.01) }, { floor: { ft: 6000, datum: "AMSL", text: "x" } })]));
  assert.deepEqual(ids(far.nearMargin), []); assert.equal(far.groundLevel, false); assert.equal(far.lowerFtAgl, null);
  // חיפה (נתונים אמיתיים): חוף חיפה 100 מ׳ במרווח ← קרקע
  const hf = A.check(circle(32.9535, 35.0817, 100, { heightM: 50 }), D); assert.equal(hf.controlled, true); assert.ok(hf.nearMargin.concat(hf.ctr).some(x => x.id === "LL-CTR-LLHA"));
});

test("מוטציות (ב): פריט קרקע נשמר גם כש-terrainMaxFt=0 ו-heightM=0 (הסף לא חל על קרקע); רצפת AMSL 0 מוכחת נפרדת", () => {
  const data = synth([sitem("gnd", "CTR", { polygon: sq(31, 34.5, 0.02) }, { floor: { ft: 0, datum: "GND", text: "SFC" } }), sitem("amsl0", "TMA", { polygon: sq(31, 34.5, 0.02) }, { floor: { ft: 0, datum: "AMSL", text: "0" } })]);
  const r = A.check(circle(31, 34.5, 100, { heightM: 0 }), data, { terrainMaxFt: 0 });
  assert.deepEqual(ids(r.ctr), ["gnd"], "פריט קרקע נשאר"); assert.deepEqual(ids(r.excluded), ["amsl0"], "AMSL 0 ≥ 0+0 ← מוכח נפרד"); assert.equal(r.terrainMaxFt, 0); assert.equal(r.controlled, true); assert.equal(r.groundLevel, true);
  const r2 = A.check(circle(31, 34.5, 100, { heightM: 0 }), data, { terrainMaxFt: 1 }); assert.deepEqual(ids(r2.tma), ["amsl0"], "0 < 0+1 ← נספר"); assert.deepEqual(r2.excluded, []);
  const r3 = A.check(circle(31, 34.5, 100, { heightM: 0 }), synth([sitem("g1", "CTR", { polygon: sq(31, 34.5, 0.02) }, { floor: { ft: 5, datum: "GND", text: "x" } })]), { terrainMaxFt: 0 }); assert.deepEqual(ids(r3.ctr), ["g1"], "GND גם עם ft>0");
});

test("מוטציות (ג): מזהה פריט ריק '' נדחה (id) ולא נכנס לתוצאה; מזהה באורך 80 תקף ו-81 נדחה", () => {
  const ok = sitem("ok", "CTR", { polygon: sq(31, 34.5, 0.02) });
  assert.deepEqual(A.validateData(synth([sitem("", "CTR", { polygon: sq(31, 34.5, 0.02) }), ok])), [{ id: null, code: "id" }]);
  const r = A.check(circle(31, 34.5, 100), synth([sitem("", "CTR", { polygon: sq(31, 34.5, 0.02) }), ok])); assert.deepEqual(ids(r.ctr), ["ok"]); assert.equal(r.stats.items, 1); assert.equal(r.complete, false);
  assertFailShape(A.check(circle(31, 34.5, 100), synth([sitem("", "CTR", { polygon: sq(31, 34.5, 0.02) })])), "bad_data");
  assert.deepEqual(A.validateData(synth([sitem("x".repeat(80), "CTR", { polygon: sq(31, 34.5, 0.02) })])), []); assert.deepEqual(A.validateData(synth([sitem("x".repeat(81), "CTR", { polygon: sq(31, 34.5, 0.02) }), ok])).map(p => p.code), ["id"]);
  [5, null, undefined, {}, ["a"]].forEach(i => assert.deepEqual(A.validateData(synth([sitem(i, "CTR", { polygon: sq(31, 34.5, 0.02) }), ok])).map(p => p.code), ["id"], String(i)));
});

test("מוטציות (ד): קודקוד null/לא-מערך בתוך פוליגון בנתונים ← בעיית פוליגון של הפריט בלבד (לא 'internal'); שאר הפריטים נבדקים", () => {
  const ok = sitem("ok", "CTR", { polygon: sq(31, 34.5, 0.05) });
  [[[31, 34.5], null, [31.1, 34.6], [31, 34.7]], [[31, 34.5], 5, [31.1, 34.6], [31, 34.7]], [[31, 34.5], "ab", [31.1, 34.6], [31, 34.7]], [[31, 34.5], undefined, [31.1, 34.6], [31, 34.7]], [[31, 34.5], [31.1], [31.1, 34.6], [31, 34.7]], [[31, 34.5], [31.1, 34.6, 7], [31.1, 34.7], [31, 34.7]]].forEach((poly, i) => {
    const d = synth([ok, sitem("nv", "CTR", { polygon: poly }), sitem("np", "ATZ", {}, { partial: true, partial_points: poly })]);
    const r = A.check(circle(31, 34.5, 100), d); assert.equal(r.ok, true, "מקרה " + i + ": " + r.error); assert.deepEqual(ids(r.ctr), ["ok"]); assert.equal(r.controlled, true);
    assert.deepEqual(A.validateData(d).map(p => p.id + ":" + p.code), ["nv:polygon", "np:partial_points"], "מקרה " + i); assert.ok(r.gaps.some(g => /^2 פריטים בקובץ/.test(g)));
    assert.equal(A.normRing(poly), null);
  });
  const quiet = A.check(circle(31, 35.4, 100), synth([ok, sitem("nv", "CTR", { polygon: [[31, 34.5], null, [31.1, 34.6], [31, 34.7]] })])); assert.equal(quiet.controlled, null);
  assert.equal(A.normRing(null), null); assert.equal(A.normRing([[31, 34.5], [31.1, 34.5], [31, 34.6], null]), null);
});

test("מוטציות (ה): 11+ פערים ← 10 בדיוק (ראו גם 'פערים: חיתוך ל-10'); שורות 10 מדויקות נשמרות", () => {
  const inp = { area: { kind: "circle", lat: 31.0, lon: 34.5, R: 100 }, airfields: null }, now = { nowMs: Date.parse("2027-01-01") };
  assert.equal(A.check(inp, manyGapsData(1), now).gaps.length, 10); assert.equal(A.check(inp, manyGapsData(2), now).gaps.length, 10); assert.equal(A.check(inp, manyGapsData(3), now).gaps.length, 10);
  const nine = A.check(inp, manyGapsData(0), now).gaps; assert.equal(nine.length, 9);
});

test("מוטציות (ו): DEFAULTS.terrainMaxFt = 9500 = TERRAIN_MAX_FT של core.js; opts.terrainMaxFt גובר ומדווח בתוצאה; ערך לא תקין ← ברירת מחדל", () => {
  assert.equal(A.DEFAULTS.terrainMaxFt, 9500);
  const coreSrc = fs.readFileSync(path.join(REQ, "js/core.js"), "utf8"), m = /const TERRAIN_MAX_FT = (\d+);/.exec(coreSrc);
  assert.ok(m, "TERRAIN_MAX_FT לא נמצא ב-core.js"); assert.equal(A.DEFAULTS.terrainMaxFt, Number(m[1]), "אותו סף כמו ב-core.js");
  const r = A.check(circle(31.7683, 35.2137, 200), D); assert.equal(r.terrainMaxFt, 9500);
  assert.equal(A.check(circle(31.7683, 35.2137, 200), D, { terrainMaxFt: 3500 }).terrainMaxFt, 3500); assert.equal(A.check(circle(31.7683, 35.2137, 200), D, { terrainMaxFt: 0 }).terrainMaxFt, 0);
  [-1, NaN, Infinity, "3500", null, 1e6 + 1].forEach(v => assert.equal(A.check(circle(31.7683, 35.2137, 200), D, { terrainMaxFt: v }).terrainMaxFt, 9500, String(v)));
  assert.equal(A.check(circle(31.7683, 35.2137, 200), D, { terrainMaxFt: 1e6 }).terrainMaxFt, 1e6);
  // ירושלים: מבוקר בעיצוב (TMA מזרחית, רצפה 6,000 AMSL, אין מודל גובה קרקע) — ובפער מצוין הסף שהופעל
  const j = A.check(circle(31.7683, 35.2137, 200), D); assert.equal(j.controlled, true); assert.ok(j.gaps.some(g => /^רצפת .*Eastern Sector.* — אין נתוני גובה קרקע \(סף גובה קרקע מרבי 9,500 רגל\)/.test(g)), j.gaps.join("|"));
  const j2 = A.check(circle(31.7683, 35.2137, 200), D, { terrainMaxFt: 3500 }); assert.equal(j2.controlled, false); assert.deepEqual(ids(j2.excluded), ["LL-TMA-LLBG-eastern"]);
  assert.ok(!j2.gaps.some(g => /^רצפת/.test(g)));
});

test("מוטציות (ז): partial נגזר מגיאומטריה מקורבת — partial_points בלי partial:true ← partial=true ב-Hit, ב-stats וב-gaps", () => {
  const d = synth([sitem("ap", "CTR", {}, { partial_points: sq(31, 34.5, 0.05) }), sitem("ap2", "CTR", {}, { partial: false, partial_points: sq(31, 34.7, 0.05) })]);
  const r = A.check(circle(31, 34.5, 100), d); assert.equal(r.ctr[0].approx, true); assert.equal(r.ctr[0].partial, true, "approx ← partial");
  assert.equal(A.check(circle(31, 34.7, 100), d).ctr[0].partial, true); assert.deepEqual(A.prepareData(d).stats, { items: 2, polygon: 0, circle: 0, approx: 2, none: 0, partial: 2 });
  assert.equal(r.complete, false); assert.ok(r.gaps.some(g => /^2 מרחבים בגבולות חלקיים או מקורבים/.test(g)));
  const full = A.check(circle(31, 34.5, 100), synth([sitem("p", "CTR", { polygon: sq(31, 34.5, 0.05) })])); assert.equal(full.ctr[0].partial, false); assert.equal(full.complete, true);
  const flagged = A.check(circle(31, 34.5, 100), synth([sitem("p", "CTR", { polygon: sq(31, 34.5, 0.05) }, { partial: true })])); assert.equal(flagged.ctr[0].partial, true, "partial:true מפורש ללא approx");
  const str = A.check(circle(31, 34.5, 100), synth([sitem("p", "CTR", { polygon: sq(31, 34.5, 0.05) }, { partial: "true" })])); assert.equal(str.ctr[0].partial, false, "רק true בוליאני");
});

test("מוטציות (ח): מעבר ק״מ — 999 מ׳ ← '999 מ׳', 1,000 מ׳ ← '1.0 ק״מ'; עיגול עשירית ק״מ (1,049 ← 1.0; 1,050 ← 1.1)", () => {
  const R = 100, line = d => A.check(circle(NEG[0], NEG[1], R, { airfields: [af(R + d)] }), D).reasons[1];
  assert.match(line(999), /: Nevatim — 999 מ׳ מקצה האזור\.$/); assert.match(line(1000), /: Nevatim — 1\.0 ק״מ מקצה האזור\.$/); assert.match(line(1001), /: Nevatim — 1\.0 ק״מ מקצה האזור\.$/);
  assert.match(line(1049), /1\.0 ק״מ/); assert.match(line(1050), /1\.1 ק״מ/); assert.match(line(9250), /9\.3 ק״מ/); assert.match(line(1), /: Nevatim — 1 מ׳ מקצה האזור\.$/); assert.match(line(0), /: Nevatim — 0 מ׳ מקצה האזור\.$/);
  const k = A.check(circle(30.9, 34.5, 100), synth([gmk("km", 1000)]), { marginM: 5000 }); assert.equal(k.nearMargin[0].edgeM, 1000); assert.match(k.reasons[1], /: km — 1\.0 ק״מ\.$/);
  const m = A.check(circle(30.9, 34.5, 100), synth([gmk("m", 999)]), { marginM: 5000 }); assert.equal(m.nearMargin[0].edgeM, 999); assert.match(m.reasons[1], /: m — 999 מ׳\.$/);
  assert.match(A.check(circle(30.9, 34.5, 100), synth([gmk("big", 1234)]), { marginM: 5000 }).reasons[1], /: big — 1\.2 ק״מ\.$/);
});

/* ---- השלמות אחרי סבב מוטנטים (סבב 3ב) ---- */
test("גרסה: VERSION הוא ReqAirspace 2", () => { assert.equal(A.VERSION, "ReqAirspace 2"); });

test("כיסוי: coversPoint דורש מספרים אמיתיים (מחרוזת מספרית / null / NaN ← false)", () => {
  assert.equal(A.coversPoint(32.0853, 34.7818), true);
  assert.equal(A.coversPoint("32.0853", "34.7818"), false); assert.equal(A.coversPoint("32.0853", 34.7818), false); assert.equal(A.coversPoint(32.0853, "34.7818"), false);
  assert.equal(A.coversPoint(null, null), false); assert.equal(A.coversPoint(undefined, 34.78), false); assert.equal(A.coversPoint(NaN, 34.78), false); assert.equal(A.coversPoint(32, Infinity), false);
});

test("כיסוי: complete=true רק בתוך הכיסוי (נתונים ממוצים לגמרי: מצב מלא בתוך ישראל, לא מלא מחוץ לה)", () => {
  const full = synth([sitem("a", "CTR", { polygon: sq(31, 34.5, 0.02) })]);
  const inside = A.check(circle(31.5, 34.9, 100), full);
  assert.equal(inside.covered, true); assert.equal(inside.complete, true); assert.equal(inside.controlled, false);
  const outside = A.check(circle(31.9539, 35.9106, 100), full);   // עמאן
  assert.equal(outside.covered, false); assert.equal(outside.complete, false); assert.equal(outside.controlled, null); assert.equal(outside.modeS, null);
});

test("פערים: אין כפילויות (standing_gaps זהים ← פער אחד)", () => {
  const d = synth([sitem("a", "CTR", { polygon: sq(31, 34.5, 0.02) })], { standing_gaps: ["זהה", "זהה", "אחר"] });
  const g = A.check(circle(31.5, 34.9, 100), d).gaps;
  assert.equal(g.filter(x => x === "זהה").length, 1); assert.equal(g.filter(x => x === "אחר").length, 1); assert.equal(new Set(g).size, g.length);
});

test("פערים: שמות המרחבים החלקיים ייחודיים (שני פריטים עם אותו שם ← שם אחד, הספירה מלאה)", () => {
  const mk = (id, he) => sitem(id, "ATZ", { circle: { lat: 31.5, lon: 34.9, r_m: 100 } }, { partial: true, he });
  const d = synth([mk("p1", "שם"), mk("p2", "שם"), mk("p3", "אחר")], { fetched: "2026-01-01" });
  const g = A.check(circle(31.0, 34.5, 100), d).gaps.find(x => x.includes("מרחבים בגבולות חלקיים"));
  assert.match(g, /^3 מרחבים בגבולות חלקיים או מקורבים \(שם, אחר\) — /);
});

test("רשימות: 'ועוד N' סופר גם קבוצה כפולה שאינה מוצגת (A, B ואז שלושה זהים ← ועוד 3)", () => {
  const R = 100, one = (d, name, id) => af(d, { name, id });
  const r = A.check(circle(NEG[0], NEG[1], R, { airfields: [one(R + 500, "A", "1"), one(R + 600, "B", "2"), one(R + 700, "Z", "3"), one(R + 700, "Z", "4"), one(R + 700, "Z", "5")] }), D);
  assert.match(r.reasons[1], /: A — 500 מ׳ מקצה האזור; B — 600 מ׳ מקצה האזור ועוד 3\.$/);
});

test("רשימות: במרווח הבטיחות מוצגים שניים ואז 'ועוד N'; בפער AMSL — שניים ואז 'ועוד N' וערך סף הקרקע בפועל", () => {
  // ארבעה פריטים בתוך המרווח (אינם חופפים): מרחק ~907-940 מ׳
  const near = synth(["a", "b", "c", "d"].map((id, i) => sitem(id, "CTR", { circle: { lat: 31 + 0.01 + i * 0.0001, lon: 34.5, r_m: 100 } })));
  const rn = A.check(circle(31, 34.5, 100), near);
  assert.equal(rn.nearMargin.length, 4); assert.equal(rn.ctr.length, 0);
  assert.match(rn.reasons[1], /^במרווח הבטיחות \(1,000 מ׳\) מקצה האזור: a — \d+ מ׳; b — \d+ מ׳ ועוד 2\.$/);
  // שלוש רצפות AMSL חופפות
  const amslData = synth(["a", "b", "c"].map(id => sitem(id, "TMA", { polygon: sq(31, 34.5, 0.02) }, { floor: { ft: 1000, datum: "AMSL", text: "1000" } })));
  const ra = A.check(circle(31, 34.5, 100), amslData), g = ra.gaps.find(x => x.startsWith("רצפת "));
  assert.ok(g && g.startsWith("רצפת a; b ועוד 1 מעל פני הים"), g); assert.ok(g.includes("סף גובה קרקע מרבי 9,500 רגל"), g); assert.equal(ra.terrainMaxFt, 9500);
  const rb = A.check(circle(31, 34.5, 100), amslData, { terrainMaxFt: 3500 }), gb = rb.gaps.find(x => x.startsWith("רצפת "));
  assert.ok(gb.includes("סף גובה קרקע מרבי 3,500 רגל") && !gb.includes("9,500"), gb); assert.equal(rb.terrainMaxFt, 3500);
  assert.equal(A.check(circle(31, 34.5, 100), amslData, { terrainMaxFt: "x" }).terrainMaxFt, 9500, "ערך לא חוקי ← ברירת מחדל");
});

test("פערים: כל פער נחתך ל-300 תווים (שמות ארוכים ברשימת AMSL ובמרחבים החלקיים)", () => {
  const nm = c => c.repeat(100);
  const amslData = synth(["A", "B", "C"].map(c => sitem(c, "TMA", { polygon: sq(31, 34.5, 0.02) }, { name: nm(c), floor: { ft: 1000, datum: "AMSL", text: "1000" } })));
  const ra = A.check(circle(31, 34.5, 100), amslData), g = ra.gaps.find(x => x.startsWith("רצפת "));
  assert.equal(g.length, 300); assert.ok(g.endsWith("…"), g); assert.ok(ra.gaps.every(x => x.length <= 300));
  const parts = synth(["A", "B", "C", "D", "E", "F", "G"].map(c => sitem(c, "ATZ", { circle: { lat: 31.5, lon: 34.9, r_m: 100 } }, { partial: true, he: c.repeat(60) })), { fetched: "2026-01-01" });
  const rp = A.check(circle(31, 34.5, 100), parts), gp = rp.gaps.find(x => x.includes("מרחבים בגבולות חלקיים"));
  assert.equal(gp.length, 300); assert.ok(gp.endsWith("…"), gp); assert.ok(rp.gaps.every(x => x.length <= 300));
});

test("רשימת שדות חסרה: אין פער 'רשימת השדות מכסה' נוסף (הוא רלוונטי רק כשהרשימה תקינה)", () => {
  const o = { airfieldScanM: 1000 };
  const bad = A.check(circle(NEG[0], NEG[1], 100, { airfields: null }), D, o);
  assert.ok(bad.gaps.some(g => g.includes("נתוני שדות התעופה חסרים")), "פער הרשימה קיים"); assert.ok(!bad.gaps.some(g => g.includes("רשימת השדות מכסה")), bad.gaps.join("\n"));
  const ok = A.check(circle(NEG[0], NEG[1], 100, { airfields: [] }), D, o);
  assert.ok(ok.gaps.some(g => g.includes("רשימת השדות מכסה")) && ok.controlled === null);
});

test("גיאומטריה: חפיפה = מרחק < 1e-6 מ׳ (EPS); רק מ-1e-6 ומעלה זו קרבה (edgeM 1)", () => {
  const P = A.makeProj(31.0, 34.5), c = P(31.0, 34.52), h = Math.hypot(c[0], c[1]), r = 500;
  const data = synth([sitem("e", "CTR", { circle: { lat: 31.0, lon: 34.52, r_m: r } })]);
  const at = gap => A.check(circle(31.0, 34.5, h - r - gap), data);
  const tiny = at(5e-7); assert.equal(tiny.ctr.length, 1, "5e-7 מ׳ ← חפיפה"); assert.equal(tiny.nearMargin.length, 0); assert.equal(tiny.ctr[0].edgeM, 0);
  const big = at(2e-6); assert.equal(big.ctr.length, 0, "2e-6 מ׳ ← קרבה"); assert.equal(big.nearMargin.length, 1); assert.equal(big.nearMargin[0].edgeM, 1);
  const zero = at(0); assert.equal(zero.ctr.length, 1);
});

test("נתונים: מזהה פריט מנוטרל מ-HTML; ריק / רווחים בלבד / ארוך מ-80 ← פריט פגום (קוד id)", () => {
  const poly = sq(31, 34.5, 0.02);
  const r = A.check(circle(31, 34.5, 100), synth([sitem("<b>x</b>&\"'", "CTR", { polygon: poly })]));
  assert.equal(r.ctr[0].id, "\u2039b\u203ax\u2039/b\u203a\uff06\u201d\u2019"); walkStrings(r, (str, p) => assert.ok(!/[<>&"']/.test(str), p + ": " + str));
  const bad = id => A.validateData(synth([sitem("ok", "CTR", { polygon: poly }), sitem(id, "CTR", { polygon: poly })]));
  assert.deepEqual(bad("   "), [{ id: null, code: "id" }]); assert.deepEqual(bad(""), [{ id: null, code: "id" }]); assert.deepEqual(bad("x".repeat(81)), [{ id: null, code: "id" }]); assert.deepEqual(bad("x".repeat(80)), []);
});
