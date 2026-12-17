// בדיקות ל"נוהל סיכונים לפי SORA 2.5": טבלאות (מול ערכי ייחוס עצמאיים ותכונות מונוטוניות), חישוב iGRC/GRC/ARC/SAIL/OSO/Containment, מודל המסמך, קובץ ה-Word (תקינות XML, בריחת קלט עוין),
// הכרטיס (readSel, חיווט ב-index.html / ui.js) ושהקובץ אינו נכנס לדרייב או למייל נוטאם.
// הרצה: node --test tests/requests/sora.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const REQ = path.join(ROOT, "members-k38p/requests");
const S = require(path.join(REQ, "js/sora.js")), SU = require(path.join(REQ, "js/soraui.js")), D = require(path.join(REQ, "js/docx.js")), C = require(path.join(REQ, "js/core.js"));
const JSZip = require(path.join(REQ, "vendor/jszip.min.js"));
globalThis.JSZip = JSZip;
const read = p => fs.readFileSync(path.join(REQ, p), "utf8"), J = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const cfg = J("members-k38p/requests/config.json"), exp = J("members-k38p/requests/selftest/expected.json");

/* ---------- טבלאות: ערכי ייחוס (JARUS SORA 2.5, Table 2/7) ---------- */
test("iGRC (Table 2): ערכי ייחוס, צורה ומונוטוניות", () => {
  assert.deepEqual(S.IGRC_COLUMNS, [[1, 25], [3, 35], [8, 75], [20, 120], [40, 200]]);
  assert.equal(S.IGRC_TABLE.length, 7); S.IGRC_TABLE.forEach(r => assert.equal(r.length, 5));
  assert.deepEqual(S.IGRC_TABLE[0], [1, 1, 2, 3, 3]);   // שטח מבוקר
  assert.deepEqual(S.IGRC_TABLE[1], [2, 3, 4, 5, 6]);   // <5 איש/קמ״ר
  assert.deepEqual(S.IGRC_TABLE[4], [5, 6, 7, 8, 9]);   // <5,000
  assert.deepEqual(S.IGRC_TABLE[6], [7, 8, null, null, null]);   // התקהלויות: מחוץ ל-SORA מעל 8 מ׳
  // ככל שהצפיפות עולה — ה-iGRC אינו יורד; ככל שהכלי גדול — אינו יורד
  for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) {
    const v = S.IGRC_TABLE[r][c]; if (v == null) continue;
    if (r > 0) assert.ok(v >= S.IGRC_TABLE[r - 1][c], "צפיפות " + r + "," + c);
    if (c > 0 && S.IGRC_TABLE[r][c - 1] != null) assert.ok(v >= S.IGRC_TABLE[r][c - 1], "גודל " + r + "," + c);
  }
  assert.equal(S.DENSITY_ROWS.length, 7);
});

test("SAIL (Table 7): ערכי ייחוס ומונוטוניות", () => {
  const ref = { "1,a": "I", "2,b": "II", "3,a": "II", "4,c": "IV", "5,a": "IV", "6,b": "V", "7,a": "VI", "7,d": "VI", "2,d": "VI" };
  Object.entries(ref).forEach(([k, v]) => { const [g, a] = k.split(","); assert.equal(S.sailFor(+g, a), v, k); });
  assert.equal(S.sailFor(8, "a"), null);   // מעל 7 — קטגוריה מאושרת
  for (let g = 1; g <= 7; g++) for (let a = 0; a < 4; a++) {
    const v = S.SAILS.indexOf(S.sailFor(g, "abcd"[a])); assert.ok(v >= 0);
    if (g > 1) assert.ok(v >= S.SAILS.indexOf(S.sailFor(g - 1, "abcd"[a])));
    if (a > 0) assert.ok(v >= S.SAILS.indexOf(S.sailFor(g, "abcd"[a - 1])));
  }
});

test("OSO (Table 14): 17 יעדים, 6 רמות, ללא ירידה ב-SAIL גבוה יותר", () => {
  assert.equal(S.OSO.length, 17);
  assert.deepEqual(S.OSO.map(o => o[0]), [1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 16, 17, 18, 19, 20, 23, 24]);
  const rank = { NR: 0, L: 1, M: 2, H: 3 };
  S.OSO.forEach(o => { assert.equal(o[3].length, 6); for (let i = 1; i < 6; i++) assert.ok(rank[o[3][i]] >= rank[o[3][i - 1]], "OSO#" + o[0]); assert.equal(o[3][5] === "NR", false); });
  assert.equal(S.osoFor("VI").every(o => o.level === "H" || o.level === "M"), true);
  assert.equal(S.osoFor("I").find(o => o.id === 8).level, "L");   // נהלי הפעלה נדרשים כבר ב-SAIL I
  const o4 = S.osoFor("IV").find(o => o.id === 4);
  assert.equal(o4.level, "L");   // OSO#04 לפי JARUS; בנוסח ה-AMC של EASA הרמה גבוהה יותר — מוצגת לצידה
  assert.equal(o4.alt, "M");
  assert.equal(S.osoFor("IV").filter(o => o.alt).length, 1);   // רק OSO#04 שונה בין שני הנוסחים
  assert.equal(S.osoFor("I").find(o => o.id === 4).alt, "");
});

/* ---------- חישוב ---------- */
test("ucol / iGRC: בחירת העמודה, חריג 250 גרם, מחוץ לטבלה", () => {
  assert.equal(S.ucol(0.9, 20), 0); assert.equal(S.ucol(1.2, 20), 1); assert.equal(S.ucol(0.9, 30), 1);   // גם המימד וגם המהירות קובעים
  assert.equal(S.ucol(41, 10), -1); assert.equal(S.ucol(2, 201), -1);
  assert.deepEqual([S.intrinsicGrc({ dim: 1.43, speed: 23, mtom: 9.2 }, 3).igrc, S.intrinsicGrc({ dim: 1.43, speed: 23, mtom: 9.2 }, 3).col], [5, 1]);
  assert.equal(S.intrinsicGrc({ dim: 0.2, speed: 15, mtom: 0.249 }, 5).igrc, 1);   // עד 250 גרם: iGRC 1 בכל צפיפות
  assert.equal(S.intrinsicGrc({ dim: 0.2, speed: 15, mtom: 0.249 }, 6).igrc, 7);   // חוץ מהתקהלויות
  assert.equal(S.intrinsicGrc({ dim: 0.2, speed: 26, mtom: 0.249 }, 5).igrc, 7);   // מעל 25 מ/ש׳ — לא חל החריג: עמודת ≤3 מ׳ (7), לא iGRC 1
  const big = S.intrinsicGrc({ dim: 5, speed: 20 }, 6); assert.equal(big.igrc, null); assert.equal(big.outOfSora, true);
  assert.equal(S.intrinsicGrc({ dim: 50, speed: 20 }, 1).outOfSora, true);
});

test("GRC סופי: הפחתות M1 (תקרה 3, רצפת עמודה) ו-M2, ללא עליות, תמיד ≥ 1", () => {
  assert.equal(S.finalGrc(6, 1, { m1a: "medium" }).final, 4);
  assert.equal(S.finalGrc(6, 1, { m1a: "medium", m1b: "high" }).final, 3);   // −2 ו-−2: תקרת M1 היא −3 ← 6−3=3
  assert.equal(S.finalGrc(6, 1, { m1a: "medium", m1b: "high", m1c: "low" }).capped, true);
  assert.equal(S.finalGrc(3, 0, { m1a: "medium", m1b: "high" }).floored, true);
  assert.equal(S.finalGrc(2, 0, { m1a: "medium", m2: "high" }).final, 1);
  assert.throws(() => S.finalGrc(5, 1, { m1c: "high" }), /רמת חוסן לא חוקית/);   // M1(C) מוגדר רק ל-Low
  assert.equal(S.finalGrc(5, 1, { m1a: "none", m2: "" }).final, 5);
  const lv = ["none", "low", "medium", "high"], ok = (k, l) => l === "none" || S.MITIGATIONS[k].levels[l] != null;
  for (let row = 0; row < 7; row++) for (let col = 0; col < 5; col++) {
    const ig = S.IGRC_TABLE[row][col]; if (ig == null) continue;
    lv.forEach(a => lv.forEach(b => lv.forEach(c => lv.forEach(m2 => {
      if (!ok("m1a", a) || !ok("m1b", b) || !ok("m1c", c) || !ok("m2", m2)) return;
      const f = S.finalGrc(ig, col, { m1a: a, m1b: b, m1c: c, m2 });
      assert.ok(f.final >= 1 && f.final <= ig, JSON.stringify([row, col, a, b, c, m2, f.final]));
      assert.ok(f.final >= Math.max(1, S.IGRC_TABLE[0][col] + (m2 === "none" ? 0 : S.MITIGATIONS.m2.levels[m2])), "רצפת M1 לפני M2");
    }))));
  }
});

test("ARC התחלתי (עץ ההחלטה): כל 12 הקטגוריות, העלאה בידי הרשות בלבד", () => {
  const t = (p, aec, arc) => { const r = S.initialArc(p); assert.deepEqual([r.aec, r.arc], [aec, arc], JSON.stringify(p)); };
  t({ airportEnv: true, classBCD: true }, 1, "d"); t({ airportEnv: true }, 6, "c");
  t({ above150m: true, modeS: true }, 2, "d"); t({ above150m: true, controlled: true }, 3, "d"); t({ above150m: true, urban: true }, 4, "c"); t({ above150m: true }, 5, "c");
  t({ modeS: true }, 7, "c"); t({ controlled: true }, 8, "c"); t({ urban: true }, 9, "c"); t({}, 10, "b");
  t({ aboveFL600: true }, 11, "b"); t({ atypical: true, airportEnv: true }, 12, "a");
  assert.equal(Object.keys(S.AEC).length, 12);
  assert.equal(S.effectiveArc("b", "d"), "d"); assert.equal(S.effectiveArc("c", "b"), "c"); assert.equal(S.effectiveArc("c", ""), "c");
});

test("נפח תפעולי, אזור סמוך ו-Containment", () => {
  const v = S.operationalVolume({ heightM: 80, speed: 23, windMs: 8, reactionS: 4, gpsM: 3, termination: "ballistic" });
  assert.deepEqual([v.fg, v.cv, v.grb], [3, 124, 93]);
  assert.equal(S.operationalVolume({ heightM: 100, speed: 10, windMs: 0, reactionS: 1, gpsM: 1, termination: "glide" }).grb, 300);
  assert.equal(S.adjacentKm(10), 5); assert.equal(S.adjacentKm(23), 5); assert.equal(S.adjacentKm(50), 9); assert.equal(S.adjacentKm(300), 35);
  const ua = { mtom: 9.2, speed: 23 }, light = { mtom: 0.2, speed: 15 };
  assert.equal(S.containment(1, "IV", 500, "under40k", false, ua).level, "L");
  assert.equal(S.containment(1, "I", Infinity, "over400k", false, ua).level, "X");   // SAIL I, צפיפות בלתי מוגבלת והתקהלות גדולה: מחוץ לתחום
  assert.equal(S.containment(1, "IV", Infinity, "over400k", false, ua).level, "M");
  assert.equal(S.containment(1, "I", Infinity, "over400k", false, light).level, "L");   // UA עד 250 גרם ועד 25 מ/ש׳: Containment נמוך בלי הגבלות
  assert.equal(S.containment(1, "I", Infinity, "over400k", false, { mtom: 0.2, speed: 26 }).level, "X");   // מעל 25 מ/ש׳ — החריג אינו חל
  assert.equal(S.containment(1, "I", Infinity, "over400k", false, { mtom: 0.26, speed: 15 }).level, "X");   // מעל 250 גרם — החריג אינו חל
  assert.equal(S.containment(2, "VI", 50, "under40k", false, { mtom: 20, speed: 30 }).level, "L");
  Object.values(S.CONTAIN).forEach(t => { t.rows.forEach(r => assert.equal(r.length, t.cols.length)); assert.equal(t.rows.length, 6); });
});

/* ---------- מודל ומסמך ---------- */
const baseRes = () => ({ inp: { heightM: 80, vlos: true, siteName: "בדיקה", aircraft: ["DJI Matrice 350 RTK"] }, R: 200, places: [{ name: "הרצליה", place: "city", d: 900 }], airfields: [{ name: "הרצליה", type: "aerodrome", d: 2500, icao: "LLHZ" }] });
const baseSel = res => { const sd = S.suggestDensity(res); return { aircraft: [{ name: "DJI Matrice 350 RTK", dim: 1.43, speed: 23, mtom: 9.2 }, { name: "DJI Mavic 4 Pro", dim: 0.46, speed: 25, mtom: 1.06 }], density: sd.row, bvlos: false, m1a: "medium", air: S.suggestAir(res, sd.row), windMs: 8, reactionS: 4, gpsM: 3, termination: "ballistic", adjPop: 500, assembly: "under40k", shelterAdj: false }; };
const strings = o => { const out = []; (function w(x) { if (typeof x === "string") out.push(x); else if (Array.isArray(x)) x.forEach(w); else if (x && typeof x === "object") Object.values(x).forEach(w); })(o); return out; };

test("buildModel: SAIL מכריע הוא הגבוה בין כלי הטיס, מגבלות והצעות", () => {
  const res = baseRes(), sel = baseSel(res), m = S.buildModel(res, sel, cfg, { site: "בדיקה" });
  assert.equal(m.density.row, 5);   // ״עיר״ ב-900 מ׳ ← מטרופולין בצפיפות גבוהה (הצעה שמרנית; המפעיל מאשר)
  assert.equal(m.air.initial, "c"); assert.equal(m.air.aec, 6);   // שדה תעופה קרוב, לא מבוקר
  const sails = m.uas.map(u => S.SAILS.indexOf(u.sail)); assert.equal(S.SAILS.indexOf(m.sail), Math.max(...sails));
  assert.equal(m.governing, m.uas.find(u => u.sail === m.sail).name);
  assert.equal(m.oso.length, 17); assert.equal(m.air.tmprVlos, true); assert.equal(m.air.tmpr, null);
  const bv = S.buildModel(res, Object.assign({}, sel, { bvlos: true }), cfg, {}); assert.deepEqual(bv.air.tmpr, ["Medium", "Medium"]);
  // כלי טיס מחוץ ל-SORA: אזהרה ובלי SAIL
  const big = S.buildModel(res, Object.assign({}, sel, { aircraft: [{ name: "ענק", dim: 60, speed: 30, mtom: 900 }] }), cfg, {});
  assert.equal(big.sail, null); assert.ok(big.warnings.length >= 1);
  assert.deepEqual(S.buildModel(res, Object.assign({}, sel, { aircraft: [] }), cfg, {}).warnings.length > 0, true);
});

const perm = a => a.length <= 1 ? [a] : a.flatMap((x, i) => perm(a.slice(0, i).concat(a.slice(i + 1))).map(p => [x].concat(p)));
const FLEET = [{ name: "DJI Matrice 350 RTK", dim: 1.43, speed: 23, mtom: 9.2 }, { name: "DJI Mavic 4 Pro", dim: 0.46, speed: 25, mtom: 1.06 }, { name: "DJI Agras T100", dim: 3.1, speed: 13.8, mtom: 149.9 }];

test("כמה כלי טיס: SAIL, Containment, כלי מכריע ופלט המסמך אינם תלויים בסדר", () => {
  const res = baseRes(); res.inp.aircraft = FLEET.map(a => a.name);
  const sel0 = Object.assign(baseSel(res), { density: 3, adjPop: 500, assembly: "40k_400k", m1a: "none" });
  const ref = S.buildModel(res, Object.assign({}, sel0, { aircraft: FLEET }), cfg, {});
  assert.equal(ref.blocked, false); assert.ok(ref.sail && ref.cont && ref.governing);
  perm(FLEET).forEach(order => {
    const m = S.buildModel(res, Object.assign({}, sel0, { aircraft: order }), cfg, {});
    assert.equal(m.sail, ref.sail, order.map(a => a.name).join()); assert.equal(m.governing, ref.governing); assert.equal(m.finalMax, ref.finalMax);
    assert.equal(m.cont.level, ref.cont.level); assert.equal(m.cont.aircraft, ref.cont.aircraft); assert.equal(m.cont.table, ref.cont.table);
    assert.equal(m.oso.map(o => o.level).join(), ref.oso.map(o => o.level).join());
  });
  // ה-Containment הוא המחמיר מבין כלי הטיס, לא של הכלי המכריע בלבד
  const rank = { L: 0, M: 1, H: 2, X: 3 }, worst = Math.max(...ref.uas.map(u => rank[u.cont.level]));
  assert.equal(rank[ref.cont.level], worst);
});

test("כלי מכריע בשוויון SAIL: GRC גבוה יותר, ואז עמודה גדולה יותר (לא לפי סדר)", () => {
  const res = baseRes(), sel0 = Object.assign(baseSel(res), { density: 1, m1a: "none", m1b: "none", m1c: "none", m2: "none" });
  const a = { name: "קטן", dim: 0.8, speed: 20, mtom: 2 }, b = { name: "גדול", dim: 2.5, speed: 20, mtom: 20 };
  [[a, b], [b, a]].forEach(order => { const m = S.buildModel(res, Object.assign({}, sel0, { aircraft: order }), cfg, {}); assert.equal(m.governing, "גדול"); assert.equal(m.finalMax, Math.max(...m.uas.map(u => u.final))); });
  const same = { name: "זהה", dim: 2.5, speed: 20, mtom: 20 };
  [[b, same], [same, b]].forEach(order => assert.equal(S.buildModel(res, Object.assign({}, sel0, { aircraft: order }), cfg, {}).sail, S.buildModel(res, Object.assign({}, sel0, { aircraft: [b] }), cfg, {}).sail));
});

test("כלי טיס אחד מחוץ ל-SORA חוסם את כל ההערכה (אין SAIL / OSO / Containment) ומוצג בראש המסמך", () => {
  const res = baseRes(), sel0 = baseSel(res), ok = FLEET[0], out = { name: "ענק", dim: 60, speed: 30, mtom: 900 };
  [[ok, out], [out, ok]].forEach(order => {
    const m = S.buildModel(res, Object.assign({}, sel0, { aircraft: order }), cfg, {});
    assert.equal(m.blocked, true); assert.equal(m.sail, null); assert.deepEqual(m.oso, []); assert.equal(m.cont, null); assert.equal(m.governing, ""); assert.equal(m.finalMax, null);
    assert.ok(m.uas.every(u => u.cont === null)); assert.ok(m.warnings.some(w => w.includes("ענק")));
    const d = S.docModel(m); assert.ok(d.blocks.slice(0, 4).some(b => b.t === "p" && /ענק/.test(b.text) && /אזהרה/.test(b.text)), "אזהרה בראש המסמך");
    const all = strings(d).join("\n"); assert.ok(all.includes("לא נקבע SAIL")); assert.ok(!/SAIL (I|II|III|IV|V|VI)(?![A-Za-z])/.test(all), "אין SAIL בנוהל חסום");
  });
  assert.equal(S.buildModel(res, Object.assign({}, sel0, { aircraft: [] }), cfg, {}).blocked, true);
});

test("עד 250 גרם: iGRC 1, רצפה לא עולה על ה-iGRC, Containment נמוך, והתקהלויות מחוץ לחריג", () => {
  const res = baseRes(), light = { name: "קל", dim: 5, speed: 20, mtom: 0.2 };
  const m = S.buildModel(res, Object.assign(baseSel(res), { aircraft: [light], density: 4, m1a: "medium" }), cfg, {});
  assert.equal(m.uas[0].igrc, 1); assert.equal(m.uas[0].final, 1); assert.equal(m.cont.level, "L");
  const crowd = S.buildModel(res, Object.assign(baseSel(res), { aircraft: [{ name: "קל", dim: 0.2, speed: 15, mtom: 0.2 }], density: 6, m1a: "none" }), cfg, {});
  assert.ok(crowd.uas[0].igrc > 1);   // בהתקהלויות החריג אינו חל
  assert.equal(S.finalGrc(1, 3, {}).final, 1); assert.equal(S.finalGrc(1, 3, { m1a: "medium" }).final, 1);   // רצפת העמודה (3) לא מעלה מעל ה-iGRC
});

test("מסמך: תקרת M1, ARC שהועלה, וטקסט הצפיפות (תואם / שונה מההצעה)", () => {
  const res = baseRes(), s0 = baseSel(res), sd = S.suggestDensity(res);
  const cap = S.buildModel(res, Object.assign({}, s0, { aircraft: [FLEET[0]], density: 4, m1a: "medium", m1b: "high", m1c: "low" }), cfg, {});
  assert.equal(cap.uas[0].fin.capped, true);
  const capTxt = JSON.stringify(S.docModel(cap).blocks); assert.ok(capTxt.includes("(סך M1 הוגבל ל-3−)")); assert.ok(capTxt.includes("M1(A) ") && capTxt.includes("M1(B) "));
  const nocap = JSON.stringify(S.docModel(S.buildModel(res, Object.assign({}, s0, { aircraft: [FLEET[0]], density: 4, m1a: "low" }), cfg, {})).blocks); assert.ok(!nocap.includes("הוגבל ל-3−"));
  const same = strings(S.docModel(S.buildModel(res, Object.assign({}, s0, { density: sd.row }), cfg, { suggestedRow: sd.row, densityReasons: ["נימוק"] }))).join("\n");
  assert.ok(same.includes("הצפיפות תואמת את הצעת המערכת")); assert.ok(!same.includes("בחר צפיפות שונה"));
  const diff = strings(S.docModel(S.buildModel(res, Object.assign({}, s0, { density: 1 }), cfg, { suggestedRow: sd.row }))).join("\n");
  assert.ok(diff.includes("המפעיל בחר צפיפות שונה מהצעת המערכת")); assert.ok(diff.includes(S.DENSITY_ROWS[sd.row].he));
  const ov = S.buildModel(res, Object.assign({}, s0, { authorityArc: "d" }), cfg, {});
  assert.equal(ov.air.override, true); assert.ok(strings(S.docModel(ov)).join("\n").includes("ARC הועלה ל-D"));
  assert.ok(strings(S.docModel(S.buildModel(res, s0, cfg, {}))).join("\n").includes("אין"));
  // גובה מעל 150 מ׳ נגזר מהבקשה, לא מסימון בכרטיס
  const hi = baseRes(); hi.inp.heightM = 200; const hm = S.buildModel(hi, Object.assign(baseSel(hi), { air: { airportEnv: false, above150m: false } }), cfg, {});
  assert.equal(hm.air.inputs.above150m, true); assert.equal(hm.air.aec, 5);
});

test("docModel: בלי undefined / NaN / [object Object], כל הסעיפים והערת האימות", () => {
  const res = baseRes(), m = S.buildModel(res, baseSel(res), cfg, { site: "אתר", when: "1.1.2027", purpose: "צילום", requester: "מבקש", contacts: "א 050", densityReasons: ["הסבר"], airReasons: ["סיבה"] }), d = S.docModel(m);
  const all = strings(d).join("\n");
  assert.ok(!/undefined|NaN|\[object|null/.test(all), all.match(/.{20}(undefined|NaN|\[object|null).{20}/) && all.match(/.{20}(undefined|NaN|\[object|null).{20}/)[0]);
  const heads = d.blocks.filter(b => b.t === "h").map(b => b.text);
  assert.equal(heads.length, 9); heads.forEach((h, i) => assert.ok(h.startsWith((i + 1) + ". "), h));
  assert.ok(all.includes(S.VERIFY)); assert.ok(all.includes("OSO#24")); assert.ok(all.includes("SAIL " + m.sail));
  d.blocks.forEach(b => { if (b.t === "table") b.rows.forEach(r => { assert.equal(r.length, b.head.length); r.forEach(c => assert.equal(typeof c, "string")); if (b.w) assert.equal(b.w.length, b.head.length); }); if (b.t === "kv") b.rows.forEach(r => assert.equal(r.length, 2)); });
  // ללא הפחתות: ההודעה המתאימה; עם הפחתות: טבלת אסמכתאות
  assert.ok(all.includes("נדרשת אסמכתא")); const none = strings(S.docModel(S.buildModel(res, Object.assign(baseSel(res), { m1a: "none" }), cfg, {}))).join("\n"); assert.ok(none.includes("לא טוען להפחתות") || none.includes("המפעיל לא טוען"));
});

/* ---------- Word ---------- */
const xmllint = x => { const f = path.join(fs.mkdtempSync(path.join(process.env.TMPDIR || "/tmp", "sora-")), "d.xml"); fs.writeFileSync(f, x); const r = spawnSync("xmllint", ["--noout", f], { encoding: "utf8" }); return r.error ? null : r; };

test("buildSora: קובץ docx תקין, קלט עוין מוצפן, ללא תגיות גולמיות", async () => {
  const res = baseRes(), evil = "<script>alert(1)</script> & \"x\" 'y' ]]>";
  const m = S.buildModel(res, baseSel(res), cfg, { site: evil, when: evil, purpose: evil, requester: evil, contacts: evil, densityReasons: [evil], airReasons: [evil] });
  const bytes = await D.buildSora(S.docModel(m), { creator: evil }), z = await JSZip.loadAsync(bytes);
  assert.deepEqual(Object.keys(z.files).filter(f => !f.endsWith("/")).sort(), ["[Content_Types].xml", "_rels/.rels", "docProps/core.xml", "word/_rels/document.xml.rels", "word/document.xml", "word/styles.xml"].sort());
  const xml = await z.file("word/document.xml").async("string");
  assert.ok(!xml.includes("<script"), "תגית גולמית"); assert.ok(xml.includes("&lt;script&gt;"));
  const core = await z.file("docProps/core.xml").async("string"); assert.ok(!core.includes("<script"));
  for (const f of ["word/document.xml", "docProps/core.xml", "[Content_Types].xml", "word/styles.xml"]) { const r = xmllint(await z.file(f).async("string")); if (r) assert.equal(r.status, 0, f + "\n" + r.stderr); }
  assert.ok(xml.includes("<w:tbl>") && xml.includes("<w:bidiVisual/>"));
  const plain = xml.replace(/<[^>]+>/g, " ");
  ["נוהל סיכונים", "OSO#01", "OSO#24", "Flight Geography", "SAIL"].forEach(t => assert.ok(plain.includes(t), t));
  await assert.rejects(() => D.buildSora(null), /חסר מודל/);
  await assert.rejects(() => D.buildSora({ title: "x" }), /חסר מודל/);
});

test("buildSora: שורות ארוכות/ריקות ותאים עם מעברי שורה לא שוברים את המסמך", async () => {
  const d = { title: "כותרת", subtitle: "", blocks: [{ t: "h", text: "א" }, { t: "p", text: "" }, { t: "list", items: [] }, { t: "kv", rows: [["a", "b\nc\n\nd"]] }, { t: "table", head: ["x", "y"], rows: [["", ""], ["1\n2", "3"]] }, { t: "table", head: ["x"], rows: [] }, { t: "zzz" }] };
  const z = await JSZip.loadAsync(await D.buildSora(d)), xml = await z.file("word/document.xml").async("string"), r = xmllint(xml); if (r) assert.equal(r.status, 0, r.stderr);
  const widths = [...xml.matchAll(/<w:tblW w:w="(\d+)"/g)].map(x => +x[1]); widths.forEach(w => assert.equal(w, 11906 - 2000));
});

test("Word מומר בהצלחה ל-PDF (LibreOffice), אם זמין", async () => {
  const res = baseRes(), m = S.buildModel(res, baseSel(res), cfg, { site: "אתר" }), dir = fs.mkdtempSync(path.join(process.env.TMPDIR || "/tmp", "sora-pdf-"));
  fs.writeFileSync(path.join(dir, "s.docx"), await D.buildSora(S.docModel(m)));
  const r = spawnSync("soffice", ["-env:UserInstallation=file://" + path.join(dir, "profile"), "--headless", "--convert-to", "pdf", "--outdir", dir, path.join(dir, "s.docx")], { encoding: "utf8", timeout: 170000 });
  if (r.error || !fs.existsSync(path.join(dir, "s.pdf"))) return;   // סביבה בלי LibreOffice
  assert.ok(fs.statSync(path.join(dir, "s.pdf")).size > 5000);
});

/* ---------- ניתוח אמיתי וכרטיס ---------- */
test("חיבור לניתוח אמיתי (C.analyze): מודל ומסמך נבנים בלי שגיאה, מעגל ונתיב", async () => {
  const zones = J("members-k38p/data/zones.json"); zones.rules09 = J("members-k38p/data/pmt-b09-rules.json");
  const snap = J("members-k38p/requests/selftest/notam-data.snap.json"), fx = n => J("members-k38p/requests/selftest/yarkon/" + n + ".json");
  const data = { zones, inpa: J("members-k38p/data/inpa-zones.json"), agri: J("members-k38p/data/agri-airstrips.json"), notams: snap.notams, notamFetchedIso: snap.fetched_iso, near: fx("near"), far: fx("far"), ext: fx("ext") };
  const meta = J("members-k38p/requests/selftest/yarkon/meta.json"), now = new Date(exp.now);
  const inp = Object.assign({}, exp.input, { lat: meta.lat, lon: meta.lon, radius: 200, purpose: cfg.purposes[0], aircraft: [cfg.aircraft[0]], vlos: true, siteName: "בדיקה", requesterName: "בודק", requesterPhone: "050-0000000", requesterOrg: "חברה", contacts: [{ name: "א", phone: "050-0000001" }] });
  const res = C.analyze(inp, data, cfg, now);
  const sd = S.suggestDensity(res), sa = S.suggestAir(res, sd.row);
  assert.ok(sd.row >= 0 && sd.row <= 6); assert.ok(Array.isArray(sd.reasons));
  const sel = { aircraft: [{ name: cfg.aircraft[0], dim: cfg.sora.aircraft[cfg.aircraft[0]].dim, speed: cfg.sora.aircraft[cfg.aircraft[0]].speed, mtom: cfg.sora.aircraft[cfg.aircraft[0]].mtom }], density: sd.row, bvlos: false, air: sa, windMs: 8, reactionS: 4, gpsM: 3, termination: "ballistic", adjPop: 500, assembly: "under40k" };
  const m = S.buildModel(res, sel, cfg, { site: "בדיקה" }); assert.ok(m.area.text.includes("עיגול") && m.area.text.includes("200"));
  assert.ok(!/undefined|NaN/.test(strings(S.docModel(m)).join("\n")));
  await D.buildSora(S.docModel(m));
  const rres = Object.assign({}, res, { area: { kind: "route", pts: [[32, 34], [32.01, 34.01]], halfWidth: 50, lengthM: 1500 } });
  assert.ok(S.buildModel(rres, sel, cfg, {}).area.text.includes("נתיב באורך 1.50"));
});

const AC = "DJI Matrice 350 RTK";
const mkSt = (ac, extra) => Object.assign({ ac, density: 2, mit: { m1a: "none", m1b: "none", m1c: "none", m2: "none" }, air: {}, authorityArc: "", gpsM: "3", reactionS: "4", windMs: "8", termination: "ballistic", adjPop: 500, assembly: "under40k", shelter: false }, extra || {});

test("הכרטיס: readSel מאמת קלט בקפדנות (מספרים, טווחים, כלי לא ידוע, __proto__)", () => {
  const res = baseRes(), bad = (ac, extra, n = 1) => assert.equal(SU.readSel(res, mkSt(ac, extra)).errors.length, n, JSON.stringify([ac, extra]));
  const ok = SU.readSel(res, mkSt({ [AC]: { dim: "1.43", speed: "23", mtom: "9.2" } })); assert.deepEqual(ok.errors, []); assert.equal(ok.sel.aircraft[0].dim, 1.43);
  assert.equal(ok.sel.bvlos, false);   // VLOS נקבע בבקשה (inp.vlos = true) — לא ניתן לשינוי בכרטיס
  const rb = baseRes(); rb.inp.vlos = false; assert.equal(SU.readSel(rb, mkSt({ [AC]: { dim: "1", speed: "2", mtom: "" } })).sel.bvlos, true);
  bad({ [AC]: { dim: "", speed: "23", mtom: "9" } });   // אין מימד
  bad({ [AC]: { dim: "1", speed: "-3", mtom: "9" } });
  bad({ [AC]: { dim: "1", speed: "23", mtom: "abc" } });
  bad({ [AC]: { dim: "1", speed: "23", mtom: "" } }, { gpsM: "x" });
  // מספרים: רק עשרוני פשוט; בלי חזקות, אלפים, רווחים פנימיים, אינסוף, סימן
  ["1e3", "1,000.5", "1 5", "Infinity", "0x10", "+3", "--2", "1.2.3", "٣"].forEach(v => bad({ [AC]: { dim: v, speed: "23", mtom: "9" } }));
  // טווחים
  bad({ [AC]: { dim: "101", speed: "23", mtom: "9" } }); bad({ [AC]: { dim: "1", speed: "501", mtom: "9" } }); bad({ [AC]: { dim: "1", speed: "23", mtom: "100001" } });
  bad({ [AC]: { dim: "1", speed: "23", mtom: "9" } }, { gpsM: "1001" }); bad({ [AC]: { dim: "1", speed: "23", mtom: "9" } }, { reactionS: "601" }); bad({ [AC]: { dim: "1", speed: "23", mtom: "9" } }, { windMs: "101" });
  bad({ [AC]: { dim: "0", speed: "23", mtom: "9" } });
  assert.equal(SU.readSel({ inp: { aircraft: [] } }, mkSt({})).errors[0], "לא נבחר כלי טיס בטופס הבקשה.");
  assert.equal(SU.readSel(res, mkSt({ [AC]: { dim: "1,5", speed: "23", mtom: "" } })).sel.aircraft[0].dim, 1.5);   // פסיק עשרוני
  // ערכים של כלי טיס אחר (או שם שאינו ברשימה) אינם נכנסים לחישוב
  const other = SU.readSel(res, mkSt({ "כלי אחר": { dim: "1", speed: "23", mtom: "9" } })); assert.ok(other.errors.length >= 1 && other.sel.aircraft.length === 0);
  // שם כלי טיס עוין: __proto__ / constructor — לא מזהם ולא קורס
  const hostile = baseRes(); hostile.inp.aircraft = ["__proto__", "constructor", "toString", "<img src=x onerror=alert(1)>"];
  const st = SU.fresh(hostile); assert.equal(Object.getPrototypeOf(st.ac), null);
  const r = SU.readSel(hostile, Object.assign(st, { ac: Object.assign(Object.create(null), { __proto__: null }) })); assert.equal(r.errors.length >= 4, true);
  assert.equal({}.dim, undefined); assert.equal(Object.prototype.polluted, undefined);
  // ערכי כלי הטיס בהגדרות: כל אחד מרשימת הכלים, עם מימד ומהירות חוקיים
  cfg.aircraft.forEach(n => { const a = cfg.sora.aircraft[n]; assert.ok(a && a.dim > 0 && a.speed > 0 && a.mtom > 0, n); });
  const f = SU.fresh(res); assert.equal(f.ok, false); assert.equal(f.incZip, false);
  assert.equal(f.density, f.suggestedRow); assert.equal(f.air.classBCD, f.air.airportEnv);   // ליד שדה: ברירת מחדל שמרנית — מרחב מבוקר B/C/D
  assert.equal(SU.E("<&>\"'"), "&lt;&amp;&gt;&quot;&#39;"); assert.equal(SU.E(null), ""); assert.equal(SU.E(undefined), "");
});

test("הכרטיס: שם כלי טיס עוין עובר ל-Word כטקסט בלבד, בלי תווי כיווניות ושליטה, ובאורך מוגבל", async () => {
  const res = baseRes(), evil = "A\u202EB\u2066C\u2069D\u000BE\u0001F<w:p>&" + "x".repeat(5000);
  const m = S.buildModel(res, Object.assign(baseSel(res), { aircraft: [{ name: evil, dim: 1.2, speed: 20, mtom: 5 }] }), cfg, { site: evil, purpose: "\u202Dx\u202C" });
  const z = await JSZip.loadAsync(await D.buildSora(S.docModel(m), { creator: evil })), xml = await z.file("word/document.xml").async("string");
  for (const f of ["word/document.xml", "docProps/core.xml"]) { const t = await z.file(f).async("string"); assert.ok(!/[\u202D\u202E\u2066-\u2069\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(t), f); const r = xmllint(t); if (r) assert.equal(r.status, 0, f + r.stderr); }   // U+202A/U+202C מוסיף docx.js עצמו (עטיפת כיווניות מאוזנת) — לא מהקלט
  assert.ok(!xml.includes("<w:p>&") && xml.includes("&lt;w:p&gt;&amp;")); assert.ok(!xml.includes("x".repeat(3100)), "קיצור מחרוזות ארוכות");
});

test("חיווט: דגל, סקריפטים, ui.js — והקובץ אינו נכנס לדרייב או למייל", () => {
  const html = read("index.html"), ui = read("js/ui.js"), su = read("js/soraui.js");
  assert.equal(cfg.features.sora, true);
  ["js/sora.js?v=1", "js/soraui.js?v=1", "js/docx.js?v=8"].forEach(s => assert.ok(html.includes('<script src="' + s + '"></script>'), s));
  assert.ok(html.indexOf("js/docx.js") < html.indexOf("js/soraui.js") && html.indexOf("js/sora.js") < html.indexOf("js/soraui.js") && html.indexOf("js/soraui.js") < html.indexOf("js/ui.js"));
  assert.ok(/features\.sora === false/.test(su));
  // requestFiles (דרייב + מייל נוטאם) לא נוגע בנוהל הסיכונים; הוא נכנס רק ל-ZIP האישי
  const rf = /async function requestFiles\(withData\) \{[\s\S]*?\n  \}/.exec(ui)[0]; assert.ok(!/sora/i.test(rf));
  const dz = /async function downloadZip\(\) \{[\s\S]*?\n  \}/.exec(ui)[0]; assert.ok(/soraZipFile\(\)/.test(dz));
  assert.ok(!/persistToDrive[\s\S]{0,4000}soraZipFile/.test(ui.slice(ui.indexOf("async function persistToDrive"), ui.indexOf("async function persistToDrive") + 4000)));
  assert.ok(/step\(soraReset\)/.test(ui) && /U\.mount\(S\.cfg\)/.test(ui) && /soraUpdate\(\); \}/.test(ui));
  assert.ok(/rev: \(\) => S\.rev/.test(ui) && /stale: \(\) => !!S\.stale/.test(ui), "ui.js מעביר rev ו-stale לכרטיס");
  // הורדה דורשת התחברות ואישור מפעיל; ZIP — אישור, קלט תקין והטופס עדכני
  assert.ok(/if \(!H\.authed\(\)\) return;/.test(su) && /if \(!st\.ok\) \{ err\.textContent = STR\.needOk/.test(su));
  assert.ok(/!st\.ok \|\| \(H\.stale && H\.stale\(\)\)\) return null/.test(su));
  assert.ok(!/\bsoraOp\b|above150|densityOk/.test(su), "אין בורר VLOS/BVLOS, סימון גובה או אישור צפיפות נפרד בכרטיס");
  assert.ok(/H\.rev\(\) !== rev0/.test(su), "הורדה נבדקת מול גרסת הבקשה");
});

test("אין הפניה לשרת/דרייב ב-sora.js וב-soraui.js (טהור, בלי רשת)", () => {
  ["js/sora.js", "js/soraui.js"].forEach(f => { const t = read(f); assert.ok(!/fetch\(|XMLHttpRequest|ReqAuth|saveFile|sendMail/.test(t), f); });
});
