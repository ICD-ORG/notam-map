// בדיקות לחלק הטהור של "נוהל סיכונים לפי SORA 2.5" (sora.js + בניית ה-Word ב-docx.js): טבלאות (צילום ייחוס עצמאי), חישוב iGRC/GRC/ARC/SAIL/OSO/Containment וגבולותיו,
// שאילתות וניתוח סריקת OpenStreetMap, זיהוי אוטומטי (צפיפות, אזור סמוך, התקהלויות, מרחב אווירי), בחירות ושינויי מטיס (diffSel), המודל, מסמך Word (שני הסעיפים, ההצהרה, ניסוחי "לא לטעון יותר מדי"),
// ניקוי קלט עוין וקובץ ה-docx. בדיקות הממשק (soraui.js, index.html, ui.js) אינן כאן — הן של בעל הממשק.
// הרצה: node --test tests/requests/sora.test.mjs     (SORA_NO_PDF=1 מדלג על בדיקת ההמרה ל-PDF האיטית; משמש בבדיקת מוטציות)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { forceFlagsOn } from "../helpers/config.mjs";   // דגלי features דלוקים בעותק הבדיקה (בלי תלות בערכים שנשלחו; ראו helpers/config.mjs)

const require = createRequire(import.meta.url);
const ROOT = process.env.SORA_TEST_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");   // SORA_TEST_ROOT: עותק לבדיקת מוטציות
const REQ = path.join(ROOT, "members-k38p/requests");
const S = require(path.join(REQ, "js/sora.js")), D = require(path.join(REQ, "js/docx.js")), C = require(path.join(REQ, "js/core.js"));
const JSZip = require(path.join(REQ, "vendor/jszip.min.js"));
globalThis.JSZip = JSZip;
const read = p => fs.readFileSync(path.join(REQ, p), "utf8"), J = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const cfg = forceFlagsOn(J("members-k38p/requests/config.json")), exp = J("members-k38p/requests/selftest/expected.json");
const clone = x => JSON.parse(JSON.stringify(x));
const cfgWith = f => { const c = clone(cfg); f(c); return c; };
const strings = o => { const out = []; (function w(x) { if (typeof x === "string") out.push(x); else if (Array.isArray(x)) x.forEach(w); else if (x && typeof x === "object") Object.values(x).forEach(w); })(o); return out; };
const perm = a => (a.length <= 1 ? [a] : a.flatMap((x, i) => perm(a.slice(0, i).concat(a.slice(i + 1))).map(p => [x].concat(p))));
const BAD_TEXT = /\bundefined\b|\bNaN\b|\[object|\bnull\b|Infinity/;

/* ---------- ערכי ייחוס עצמאיים (צילום של הטבלאות כפי שנבדקו מול התמלולים הציבוריים; שינוי בטבלה ב-sora.js חייב להיות מכוון ולעדכן גם כאן) ---------- */
const REF = {
  IGRC_COLUMNS: [[1,25],[3,35],[8,75],[20,120],[40,200]],
  IGRC_TABLE: [[1,1,2,3,3],[2,3,4,5,6],[3,4,5,6,7],[4,5,6,7,8],[5,6,7,8,9],[6,7,8,9,10],[7,8,null,null,null]],   // שורות: צפיפות 0..6; עמודות: גודל 0..4
  SAIL_TABLE: [["I","II","IV","VI"],["II","II","IV","VI"],["III","III","IV","VI"],["IV","IV","IV","VI"],["V","V","V","VI"],["VI","VI","VI","VI"]],   // שורות: GRC ≤2,3,4,5,6,7; עמודות: ARC a..d
  TMPR: {"a":["אין דרישה","אין דרישה"],"b":["Low","Low"],"c":["Medium","Medium"],"d":["High","High"]},
  M1_CAP: 3,
  MITIGATIONS: {"m1a":{"low":-1,"medium":-2},"m1b":{"medium":-1,"high":-2},"m1c":{"low":-1},"m2":{"medium":-1,"high":-2}},
  AEC_ARC: {"1":"d","2":"d","3":"d","4":"c","5":"c","6":"c","7":"c","8":"c","9":"c","10":"b","11":"b","12":"a"},
  POP_LIMITS: [50,500,5000,50000,Infinity],
  OSO: [   // [מספר, 6 רמות (SAIL I..VI) לפי JARUS, רמות לפי EASA אם שונות]
    [1, ["NR","L","M","H","H","H"], null],
    [2, ["NR","NR","L","M","H","H"], null],
    [3, ["L","L","M","M","H","H"], null],
    [4, ["NR","NR","NR","L","M","H"], ["NR","NR","NR","M","H","H"]],
    [5, ["NR","NR","L","M","H","H"], null],
    [6, ["NR","L","L","M","H","H"], null],
    [7, ["L","L","M","M","H","H"], null],
    [8, ["L","M","H","H","H","H"], null],
    [9, ["L","L","M","M","H","H"], null],
    [13, ["L","L","M","H","H","H"], null],
    [16, ["L","L","M","M","H","H"], null],
    [17, ["L","L","M","M","H","H"], null],
    [18, ["NR","NR","L","M","H","H"], null],
    [19, ["NR","NR","L","M","M","H"], null],
    [20, ["NR","L","L","M","M","H"], null],
    [23, ["L","L","M","M","H","H"], null],
    [24, ["NR","NR","M","H","H","H"], null],
  ],
  CONTAIN: {   // cols: [תקרת צפיפות, דרגת התקהלות]; rows: SAIL I..VI, אות לכל עמודה
    t8: { cols: [[Infinity,2],[Infinity,1],[50000,0]], rows: ["HML","HML","MLL","LLL","LLL","LLL"] },
    t9: { cols: [[Infinity,2],[Infinity,1],[50000,0],[5000,0]], rows: ["XHML","XHML","XMLL","MLLL","LLLL","LLLL"] },
    t10: { cols: [[Infinity,2],[50000,1],[5000,0],[500,0]], rows: ["XHML","XHML","XMLL","MLLL","LLLL","LLLL"] },
    t11: { cols: [[Infinity,2],[50000,1],[5000,0],[500,0],[50,0]], rows: ["XXHML","XXHML","XXMLL","XMLLL","MLLLL","LLLLL"] },
    t12: { cols: [[Infinity,2],[50000,1],[5000,0],[500,0],[50,0]], rows: ["XXXHM","XXXHM","XXXML","XXMLL","XMLLL","MLLLL"] },
    t13: { cols: [[Infinity,2],[50000,1],[5000,0],[500,0],[50,0]], rows: ["XXXXH","XXXXH","XXXXM","XXXML","XXMLL","XMLLL"] },
  }
};

/* ---------- טבלאות: צילומי ייחוס (לא השוואה של הקובץ לעצמו) ---------- */
test("iGRC (Table 2): הטבלה כולה מול צילום הייחוס, צורה ומונוטוניות", () => {
  assert.deepEqual(S.IGRC_COLUMNS, REF.IGRC_COLUMNS);
  assert.deepEqual(S.IGRC_TABLE, REF.IGRC_TABLE);
  assert.equal(S.DENSITY_ROWS.length, 7);
  S.DENSITY_ROWS.forEach(r => { assert.equal(typeof r.he, "string"); assert.equal(typeof r.en, "string"); assert.ok(r.he.length > 5 && r.en.length > 5); });
  for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) {
    const v = S.IGRC_TABLE[r][c]; if (v == null) continue;
    if (r > 0) assert.ok(v >= S.IGRC_TABLE[r - 1][c], "צפיפות " + r + "," + c);
    if (c > 0 && S.IGRC_TABLE[r][c - 1] != null) assert.ok(v >= S.IGRC_TABLE[r][c - 1], "גודל " + r + "," + c);
  }
});

test("SAIL (Table 7), TMPR, ARC: הטבלאות כולן מול צילום הייחוס", () => {
  assert.deepEqual(S.SAILS, ["I", "II", "III", "IV", "V", "VI"]);
  assert.deepEqual(S.ARC_ORDER, ["a", "b", "c", "d"]);
  assert.deepEqual(S.SAIL_TABLE, REF.SAIL_TABLE);
  assert.deepEqual(S.TMPR, REF.TMPR);
  REF.SAIL_TABLE.forEach((row, ri) => row.forEach((v, ai) => {
    const g = ri === 0 ? 1 : ri + 2; assert.equal(S.sailFor(g, "abcd"[ai]), v, "GRC " + g + " ARC " + "abcd"[ai]);
    if (ri === 0) assert.equal(S.sailFor(2, "abcd"[ai]), v, "GRC 2 כמו GRC 1");
    if (ri > 0) assert.ok(S.SAILS.indexOf(v) >= S.SAILS.indexOf(REF.SAIL_TABLE[ri - 1][ai]), "מונוטוניות לפי GRC");
    if (ai > 0) assert.ok(S.SAILS.indexOf(v) >= S.SAILS.indexOf(row[ai - 1]), "מונוטוניות לפי ARC");
  }));
  assert.equal(S.sailFor(8, "a"), null); assert.equal(S.sailFor(8, "d"), null); assert.equal(S.sailFor(100, "b"), null);   // מעל 7: קטגוריה מאושרת
  assert.equal(S.sailFor(7, "a"), "VI");
});

test("הפחתות M1/M2, תקרה, ו-AEC → ARC: מול צילום הייחוס", () => {
  assert.equal(S.M1_CAP, REF.M1_CAP);
  Object.keys(REF.MITIGATIONS).forEach(k => assert.deepEqual(S.MITIGATIONS[k].levels, REF.MITIGATIONS[k], k));
  assert.deepEqual(Object.keys(S.MITIGATIONS).sort(), Object.keys(REF.MITIGATIONS).sort());
  assert.deepEqual(Object.fromEntries(Object.entries(S.AEC).map(([k, v]) => [k, v.arc])), REF.AEC_ARC);
  assert.deepEqual(S.POP_LIMITS, REF.POP_LIMITS);
  assert.deepEqual(S.ASSEMBLY, { under40k: 0, "40k_400k": 1, over400k: 2 });
  // התוויות של ה-AEC: גבול הגובה הוא 500 רגל (לא 150 מ׳) — מעל לעיל, ועד כולל
  [2, 3, 4, 5].forEach(n => assert.ok(S.AEC[n].he.includes("מעל 500 רגל AGL"), "AEC " + n));
  [7, 8, 9, 10].forEach(n => assert.ok(S.AEC[n].he.includes("עד 500 רגל AGL"), "AEC " + n));
  Object.values(S.AEC).forEach(a => assert.ok(!/150/.test(a.he), a.he));
  assert.equal(S.FT500_M, 152.4);
});

test("OSO (Table 14): 17 היעדים כולם מול צילום הייחוס, כולל נוסח EASA ל-OSO#04", () => {
  assert.equal(S.OSO.length, 17);
  assert.deepEqual(S.OSO.map(o => o[0]), REF.OSO.map(r => r[0]));
  REF.OSO.forEach(([id, jarus, easa]) => {
    const o = S.OSO.find(x => x[0] === id); assert.deepEqual(o[3], jarus, "OSO#" + id + " JARUS");
    S.SAILS.forEach((sail, i) => {
      const r = S.osoFor(sail).find(x => x.id === id);
      assert.equal(r.level, jarus[i], "OSO#" + id + " SAIL " + sail); assert.equal(r.code, "OSO#" + String(id).padStart(2, "0"));
      assert.equal(r.alt, easa && easa[i] !== jarus[i] ? easa[i] : "", "OSO#" + id + " EASA SAIL " + sail);
    });
  });
  const rank = { NR: 0, L: 1, M: 2, H: 3 };
  S.OSO.forEach(o => { assert.equal(o[3].length, 6); for (let i = 1; i < 6; i++) assert.ok(rank[o[3][i]] >= rank[o[3][i - 1]], "OSO#" + o[0] + " מונוטוני"); });
  // OSO#04: רק הוא שונה בין JARUS ל-EASA; ב-SAIL IV: L מול M, ב-V: M מול H, ב-VI זהה
  assert.deepEqual(["I", "II", "III", "IV", "V", "VI"].map(s => S.osoFor(s).find(o => o.id === 4).alt), ["", "", "", "M", "H", ""]);
  assert.equal(S.osoFor("IV").filter(o => o.alt).length, 1); assert.equal(S.osoFor("II").filter(o => o.alt).length, 0);
  assert.equal(S.osoFor("II").find(o => o.id === 5).note.includes("Table 14"), true);   // הערת OSO#05 רק ב-SAIL II
  assert.equal(S.osoFor("III").find(o => o.id === 5).note, "");
  assert.equal(S.osoFor("I").find(o => o.id === 8).level, "L");
});

test("Containment (Tables 8–13): כל הטבלאות מול צילום הייחוס, שמות לפי הכרעת הגבולות (≤)", () => {
  assert.deepEqual(Object.keys(S.CONTAIN), Object.keys(REF.CONTAIN));
  Object.entries(REF.CONTAIN).forEach(([k, r]) => { assert.deepEqual(S.CONTAIN[k].cols, r.cols, k + " cols"); assert.deepEqual(S.CONTAIN[k].rows.map(x => x.join("")), r.rows, k + " rows"); });
  // הכרעה מתועדת: בחירת העמודה כוללת (≤), ולכן שמות הטבלאות "עד X מ׳ ועד Y מ/ש׳" ולא "<Y"; הערכים תואמים לעמודות iGRC
  const dims = { t8: [1, 25], t9: [3, 35], t10: [3, 35], t11: [8, 75], t12: [20, 120], t13: [40, 200] };
  Object.entries(dims).forEach(([k, [d, v]]) => {
    const n = S.CONTAIN[k].name; assert.ok(!/[<>]/.test(n), n); assert.ok(n.includes("עד " + d + " מ׳") && n.includes("ועד " + v + " מ/ש׳"), n);
    assert.ok(S.IGRC_COLUMNS.some(c => c[0] === d && c[1] === v), k + " תואם עמודת iGRC");
  });
  assert.ok(S.CONTAIN.t9.name.includes("מיגון חל") && S.CONTAIN.t10.name.includes("מיגון אינו חל"));
  // מונוטוניות: SAIL גבוה ← רמה לא גבוהה יותר; יותר אנשים/התקהלות ← רמה לא נמוכה יותר
  const rk = { L: 0, M: 1, H: 2, X: 3 };
  Object.entries(S.CONTAIN).forEach(([k, t]) => { assert.equal(t.rows.length, 6); t.rows.forEach(r => assert.equal(r.length, t.cols.length)); t.rows.forEach((r, i) => { if (i) r.forEach((v, c) => assert.ok(rk[v] <= rk[t.rows[i - 1][c]], k + " SAIL " + i)); r.forEach((v, c) => { if (c) assert.ok(rk[v] <= rk[r[c - 1]], k + " עמודה " + c); }); }); });
});

/* ---------- חישוב: גבולות ---------- */
test("ucol / iGRC: בחירת העמודה והגבולות (≤ כולל), מחוץ לטבלה", () => {
  [[0.9, 20, 0], [1, 25, 0], [1.0001, 25, 1], [1, 25.0001, 1], [3, 35, 1], [3.01, 35, 2], [3, 35.01, 2], [8, 75, 2], [8.01, 10, 3], [20, 120, 3], [20.1, 5, 4], [40, 200, 4], [40.01, 5, -1], [5, 200.01, -1], [41, 10, -1], [2, 201, -1]].forEach(([d, v, c]) => assert.equal(S.ucol(d, v), c, d + "/" + v));
  assert.deepEqual([S.intrinsicGrc({ dim: 1.43, speed: 23, mtom: 9.2 }, 3).igrc, S.intrinsicGrc({ dim: 1.43, speed: 23, mtom: 9.2 }, 3).col], [5, 1]);
  REF.IGRC_TABLE.forEach((row, r) => row.forEach((v, c) => {
    const ua = { dim: REF.IGRC_COLUMNS[c][0], speed: REF.IGRC_COLUMNS[c][1], mtom: 5 }, g = S.intrinsicGrc(ua, r);
    assert.equal(g.igrc, v, "שורה " + r + " עמודה " + c); assert.equal(g.col, c); assert.equal(g.outOfSora, v == null);
  }));
  const big = S.intrinsicGrc({ dim: 5, speed: 20 }, 6); assert.equal(big.igrc, null); assert.equal(big.outOfSora, true);   // מעל 3 מ׳ בהתקהלויות
  assert.equal(S.intrinsicGrc({ dim: 50, speed: 20 }, 1).outOfSora, true); assert.equal(S.intrinsicGrc({ dim: 50, speed: 20 }, 1).igrc, null);
  assert.equal(S.colLabel(-1), "מחוץ לטבלה"); assert.equal(S.colLabel(1), "עד 3 מ׳ / 35 מ/ש׳");
});

test("חריג UA עד 250 גרם ועד 25 מ/ש׳: גבולות כוללים, מסה ריקה/לא תקינה אינה קלה", () => {
  const g = (mtom, speed, dim = 0.2, row = 5) => S.intrinsicGrc({ dim, speed, mtom }, row).igrc;
  assert.equal(g(0.25, 25), 1);   // בדיוק 250 גרם ו-25 מ/ש׳: כלול
  assert.equal(g(0.2501, 25), 6);   // מעל 250 גרם: עמודה 0 בצפיפות 5 = 6
  assert.equal(g(0.25, 25.01), 7);   // מעל 25 מ/ש׳: עמודה 1 בצפיפות 5 = 7
  assert.equal(g(0.249, 15), 1); assert.equal(g(0.249, 15, 0.2, 6), 7);   // בהתקהלויות החריג אינו חל (עמודה 0 בשורה 6 = 7)
  [null, undefined, "", 0, -1, NaN, Infinity, "0.2", "abc", [], {}].forEach(v => assert.equal(g(v, 15), 6, "מסה " + JSON.stringify(v) + " אינה קלה"));
  [null, undefined, 0, -3, NaN, "20"].forEach(v => assert.notEqual(S.containment(0, "I", Infinity, "over400k", false, { mtom: 0.2, speed: v }).level, "L", "מהירות " + v + " אינה קלה"));
  assert.equal(S.containment(0, "I", Infinity, "over400k", false, { mtom: 0.25, speed: 25 }).level, "L");
  assert.equal(S.containment(0, "I", Infinity, "over400k", false, { mtom: 0.2501, speed: 25 }).level, "H");   // t8 SAIL I עמודה 0
  assert.equal(S.containment(0, "I", Infinity, "over400k", false, { mtom: 0.25, speed: 25.01 }).level, "H");
});

test("GRC סופי: תקרת M1 (בדיוק −3 מול −4), רצפת עמודה לפני M2, M2 מתחת לרצפה, תמיד ≥ 1", () => {
  const f = (igrc, col, mit) => S.finalGrc(igrc, col, mit);
  assert.equal(f(6, 1, { m1a: "medium" }).final, 4);
  assert.deepEqual([f(8, 2, { m1a: "medium", m1b: "medium" }).final, f(8, 2, { m1a: "medium", m1b: "medium" }).capped], [5, false]);   // בדיוק −3: לא מוגבל
  assert.deepEqual([f(8, 2, { m1a: "low", m1b: "high" }).final, f(8, 2, { m1a: "low", m1b: "high" }).capped], [5, false]);   // −1 ו-−2 = −3
  assert.deepEqual([f(8, 2, { m1a: "medium", m1b: "high" }).final, f(8, 2, { m1a: "medium", m1b: "high" }).capped], [5, true]);   // −4: מוגבל ל-−3 (לא 4)
  assert.deepEqual([f(8, 2, { m1a: "medium", m1b: "medium", m1c: "low" }).final, f(8, 2, { m1a: "medium", m1b: "medium", m1c: "low" }).capped], [5, true]);
  // רצפת העמודה (שטח מבוקר) חלה לפני M2: iGRC 5 בעמודה 3 (רצפה 3), M1 −3 ← 2 → עולה לרצפה 3 → M2 (−1) ← 2
  const fl = f(5, 3, { m1a: "medium", m1b: "medium", m2: "medium" }); assert.deepEqual([fl.final, fl.floored, fl.floor, fl.m1Applied], [2, true, 3, -2]);
  assert.equal(f(5, 3, { m1a: "medium", m1b: "medium" }).final, 3);
  assert.equal(f(3, 0, { m1a: "medium", m1b: "high" }).floored, true);
  assert.equal(f(2, 0, { m1a: "medium", m2: "high" }).final, 1);   // לא מתחת ל-1
  assert.equal(f(1, 3, { m1a: "medium" }).final, 1); assert.equal(f(1, 3, {}).floored, false);   // הרצפה לא עולה על ה-iGRC (UA קל)
  assert.throws(() => f(5, 1, { m1c: "high" }), /רמת חוסן לא חוקית/);   // M1(C) מוגדר רק ל-Low
  assert.throws(() => f(5, 1, { m2: "low" }), /רמת חוסן לא חוקית/);
  assert.equal(f(5, 1, { m1a: "none", m2: "" }).final, 5); assert.equal(f(5, 1, undefined).final, 5);
  const lv = ["none", "low", "medium", "high"], ok = (k, l) => l === "none" || S.MITIGATIONS[k].levels[l] != null;
  for (let row = 0; row < 7; row++) for (let col = 0; col < 5; col++) {
    const ig = S.IGRC_TABLE[row][col]; if (ig == null) continue;
    lv.forEach(a => lv.forEach(b => lv.forEach(c => lv.forEach(m2 => {
      if (!ok("m1a", a) || !ok("m1b", b) || !ok("m1c", c) || !ok("m2", m2)) return;
      const r = f(ig, col, { m1a: a, m1b: b, m1c: c, m2 });
      assert.ok(r.final >= 1 && r.final <= ig, JSON.stringify([row, col, a, b, c, m2, r.final]));
      const cr = (k, l) => (l === "none" ? 0 : S.MITIGATIONS[k].levels[l]), m1 = Math.max(cr("m1a", a) + cr("m1b", b) + cr("m1c", c), -3), floor = Math.min(S.IGRC_TABLE[0][col], ig);
      const want = Math.max(Math.max(ig + m1, floor) + cr("m2", m2), 1);
      assert.equal(r.final, want, JSON.stringify([row, col, a, b, c, m2]));
    }))));
  }
});

test("ARC התחלתי (עץ ההחלטה): כל 12 הקטגוריות, קדימויות, מפתח above500ft (לא above150m), העלאה בידי הרשות בלבד", () => {
  const t = (p, aec, arc) => { const r = S.initialArc(p); assert.deepEqual([r.aec, r.arc], [aec, arc], JSON.stringify(p)); };
  t({ airportEnv: true, classBCD: true }, 1, "d"); t({ airportEnv: true }, 6, "c");
  t({ above500ft: true, modeS: true }, 2, "d"); t({ above500ft: true, controlled: true }, 3, "d"); t({ above500ft: true, urban: true }, 4, "c"); t({ above500ft: true }, 5, "c");
  t({ modeS: true }, 7, "c"); t({ controlled: true }, 8, "c"); t({ urban: true }, 9, "c"); t({}, 10, "b"); t(undefined, 10, "b");
  t({ aboveFL600: true }, 11, "b"); t({ atypical: true, airportEnv: true }, 12, "a");
  // קדימויות: אטיפי > FL600 > סביבת שדה > גובה
  t({ atypical: true, aboveFL600: true, airportEnv: true, classBCD: true }, 12, "a"); t({ aboveFL600: true, airportEnv: true, classBCD: true }, 11, "b");
  t({ airportEnv: true, classBCD: true, above500ft: true, modeS: true }, 1, "d"); t({ airportEnv: true, above500ft: true, modeS: true }, 6, "c");
  t({ above500ft: true, modeS: true, controlled: true, urban: true }, 2, "d"); t({ above500ft: true, controlled: true, urban: true }, 3, "d"); t({ modeS: true, controlled: true, urban: true }, 7, "c");
  t({ above150m: true, modeS: true }, 7, "c");   // המפתח הישן אינו מוכר עוד (הגובה נגזר מ-above500ft)
  t({ classBCD: true }, 10, "b");   // classBCD בלי סביבת שדה — אינו משפיע
  assert.equal(Object.keys(S.AEC).length, 12);
  assert.equal(S.effectiveArc("b", "d"), "d"); assert.equal(S.effectiveArc("c", "b"), "c"); assert.equal(S.effectiveArc("c", ""), "c"); assert.equal(S.effectiveArc("c", "c"), "c"); assert.equal(S.effectiveArc("a", undefined), "a");
});

test("נפח תפעולי: רכיבים מעוגלים לפני הסכום, שיטות סיום (בליסטי / מצנח / גלישה), אזור סמוך", () => {
  const v = S.operationalVolume({ heightM: 80, speed: 23, windMs: 8, reactionS: 4, gpsM: 3, termination: "ballistic" });
  assert.deepEqual([v.fg, v.cv, v.grb, v.total], [3, 124, 93, 220]);   // GRB = max(80, 23·√(160/9.81)=92.9)
  assert.equal(S.operationalVolume({ heightM: 100, speed: 10, windMs: 0, reactionS: 1, gpsM: 1, termination: "glide" }).grb, 300);
  assert.equal(S.operationalVolume({ heightM: 80, speed: 10, windMs: 8, reactionS: 1, gpsM: 1, termination: "parachute" }).grb, 160);   // רוח × גובה / 4
  assert.equal(S.operationalVolume({ heightM: 80, speed: 10, windMs: 0, reactionS: 1, gpsM: 1, termination: "parachute" }).grb, 0);
  assert.equal(S.operationalVolume({ heightM: 100, speed: 5, windMs: 0, reactionS: 1, gpsM: 1, termination: "ballistic" }).grb, 100);   // כלל 1:1 גדול מ-V·√(2H/g)
  const r1 = S.operationalVolume({ heightM: 0.6, speed: 0.6, windMs: 0, reactionS: 1, gpsM: 0.6, termination: "ballistic" });
  assert.deepEqual([r1.fg, r1.cv, r1.grb, r1.total], [1, 1, 1, 3]);   // 0.6+0.6+0.6=1.8 ← סכום מעוגלים 3 (ולא 2)
  const r2 = S.operationalVolume({ heightM: 0.4, speed: 0.4, windMs: 0, reactionS: 1, gpsM: 0.4, termination: "ballistic" });
  assert.deepEqual([r2.fg, r2.cv, r2.grb, r2.total], [0, 0, 0, 0]);   // 0.4·3=1.2 ← סכום מעוגלים 0 (ולא 1)
  for (const H of [3.4, 17.5, 80, 119.6, 152.4]) for (const sp of [0.5, 9.9, 23, 70.5]) for (const w of [0, 3.3, 8]) for (const t of ["ballistic", "parachute", "glide"]) {
    const o = S.operationalVolume({ heightM: H, speed: sp, windMs: w, reactionS: 2.5, gpsM: 1.5, termination: t }); assert.equal(o.total, o.fg + o.cv + o.grb, JSON.stringify([H, sp, w, t])); assert.ok(Number.isInteger(o.total));
  }
  const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, x + " ≠ " + y);
  near(S.adjacentKm(10), 5); near(S.adjacentKm(23), 5); near(S.adjacentKm(27.78), 5.0004); near(S.adjacentKm(50), 9); near(S.adjacentKm(194), 34.92); near(S.adjacentKm(194.5), 35); near(S.adjacentKm(300), 35); near(S.adjacentKm(0), 5);
});

test("containment(): מקרים מחושבים ביד מהטבלאות, חריג UA קל, ומונוטוניות מלאה", () => {
  const rtk = { mtom: 9.2, speed: 23 }, hand = [   // [col, SAIL, adjPop, assembly, shelter, ua, level, key]
    [1, "IV", 500, "under40k", false, rtk, "L", "t10"],   // t10 שורת IV [M,L,L,L], עמודה אחרונה (≤500, התקהלות ≤0)
    [1, "IV", 500, "over400k", false, rtk, "M", "t10"],   // התקהלות גדולה ← העמודה הראשונה
    [1, "IV", Infinity, "under40k", false, rtk, "M", "t10"],
    [1, "IV", 500, "under40k", true, rtk, "L", "t9"],
    [1, "I", Infinity, "over400k", false, rtk, "X", "t10"],   // מחוץ לתחום
    [1, "I", 50000, "40k_400k", false, rtk, "H", "t10"],   // t10 שורת I [X,H,M,L], עמודה 1 (≤50,000 והתקהלות ≤1)
    [0, "II", 50000, "under40k", false, { mtom: 1.06, speed: 25 }, "L", "t8"],   // t8 שורת II [H,M,L]
    [0, "II", 50000, "40k_400k", false, { mtom: 1.06, speed: 25 }, "M", "t8"],
    [2, "III", 50000, "under40k", false, { mtom: 149.9, speed: 13.8 }, "X", "t11"],   // t11 שורת III [X,X,M,L,L], עמודה 1 → X
    [2, "V", Infinity, "under40k", false, { mtom: 149.9, speed: 13.8 }, "M", "t11"],
    [3, "VI", 50, "under40k", false, { mtom: 50, speed: 100 }, "L", "t12"],
    [4, "VI", 50, "under40k", false, { mtom: 500, speed: 150 }, "L", "t13"],
    [4, "II", 500, "under40k", false, { mtom: 500, speed: 150 }, "X", "t13"]
  ];
  hand.forEach(([col, sail, pop, asm, sh, ua, lvl, key]) => { const c = S.containment(col, sail, pop, asm, sh, ua); assert.deepEqual([c.level, c.key], [lvl, key], JSON.stringify([col, sail, pop, asm, sh])); assert.equal(c.table, S.CONTAIN[key].name); });
  const light = S.containment(1, "I", Infinity, "over400k", false, { mtom: 0.2, speed: 15 }); assert.deepEqual([light.level, light.key, light.col], ["L", "u250", -1]); assert.ok(light.table.includes("250"));
  assert.equal(S.containment(-1, "I", 50, "under40k", false, rtk).level, "X");   // מחוץ לטבלאות
  assert.equal(S.containment(1, "IV", 123, "under40k", false, rtk).level, "M");   // צפיפות שאינה מערך מוכר ← הקפדנית (ללא הגבלה)
  assert.equal(S.containment(1, "IV", 500, "constructor", false, rtk).level, "M");   // התקהלות לא מוכרת ← הקפדנית (מעל 400,000)
  assert.equal(S.containment(1, "IV", 500, "__proto__", false, rtk).level, "M");
  const rk = { L: 0, M: 1, H: 2, X: 3 }, lvl = (col, sail, pop, asm, sh) => rk[S.containment(col, sail, pop, asm, sh, { mtom: 9, speed: 30 }).level];
  for (let col = 0; col < 5; col++) for (const sh of [false, true]) for (let si = 0; si < 6; si++) for (let pi = 0; pi < 5; pi++) for (const asm of Object.keys(S.ASSEMBLY)) {
    const sail = S.SAILS[si], pop = S.POP_LIMITS[pi], l = lvl(col, sail, pop, asm, sh);
    if (si < 5) assert.ok(lvl(col, S.SAILS[si + 1], pop, asm, sh) <= l, "SAIL גבוה לא מעלה: " + [col, sail, pop, asm]);
    if (pi < 4) assert.ok(lvl(col, sail, S.POP_LIMITS[pi + 1], asm, sh) >= l, "יותר אנשים לא מוריד: " + [col, sail, pop, asm]);
    if (asm !== "over400k") assert.ok(lvl(col, sail, pop, asm === "under40k" ? "40k_400k" : "over400k", sh) >= l, "התקהלות גדולה לא מורידה: " + [col, sail, pop, asm]);
  }
});

test("בחירת שם וסיווג: rowToPop, popHe, fmtVal, fmtAt (שעון ישראל)", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(S.rowToPop), [50, 50, 50, 500, 5000, 50000, Infinity]);
  assert.equal(S.popHe(Infinity), "ללא הגבלה"); assert.equal(S.popHe(50000), "פחות מ-50,000 איש/קמ״ר");
  assert.equal(S.fmtAt("2027-01-05T08:30:00.000Z"), "05.01.2027 10:30"); assert.equal(S.fmtAt("2027-07-05T08:30:00.000Z"), "05.07.2027 11:30");   // חורף UTC+2 / קיץ UTC+3
  assert.equal(S.fmtAt("garbage"), "garbage");
  assert.equal(S.fmtVal("density", 3), S.DENSITY_ROWS[3].he); assert.equal(S.fmtVal("density", 9), "—"); assert.equal(S.fmtVal("air.modeS", true), "כן"); assert.equal(S.fmtVal("air.modeS", false), "לא"); assert.equal(S.fmtVal("air.modeS", undefined), "—");
  assert.equal(S.fmtVal("m1a", "none"), "לא נטענה הפחתה"); assert.equal(S.fmtVal("m1a", "medium"), "Medium"); assert.equal(S.fmtVal("m1a", "constructor"), "—"); assert.equal(S.fmtVal("constructor", 5), "5");
  assert.equal(S.fmtVal("authorityArc", ""), "אין"); assert.equal(S.fmtVal("authorityArc", "c"), "ARC-C"); assert.equal(S.fmtVal("termination", "parachute"), "מצנח"); assert.equal(S.fmtVal("termination", "__proto__"), "—");
  assert.equal(S.fmtVal("adjPop", Infinity), "ללא הגבלה"); assert.equal(S.fmtVal("adjPop", 123), "—"); assert.equal(S.fmtVal("assembly", "40k_400k"), "40,000 עד 400,000 איש"); assert.equal(S.fmtVal("assembly", "toString"), "—");
  assert.equal(S.fmtVal("gpsM", 3), "3 מ׳"); assert.equal(S.fmtVal("reactionS", 4.5), "4.5 שנ׳"); assert.equal(S.fmtVal("windMs", NaN), "—");
  assert.equal(S.fmtVal("aircraft:x:dim", 1.43), "1.43 מ׳"); assert.equal(S.fmtVal("aircraft:x:speed", 23), "23 מ/ש׳"); assert.equal(S.fmtVal("aircraft:x:mtom", 9.2), "9.2 ק״ג"); assert.equal(S.fmtVal("aircraft:x:mtom", null), "—");
  assert.equal(S.TEXT.noChanges, "כל הערכים שבסעיף 2 הם הערכים שבהם נעשה החישוב"); assert.equal(S.TEXT.systemSection, "ערכי ההערכה והבסיס שלהם"); assert.equal(S.TEXT.changesSection, "ערכים שנקבעו על ידי המפעיל");
  assert.equal(S.TEXT.airAssumption, "גבולות CTR/TMA ו-Mode-S/TMZ לא נבדקו — הוחלה הנחה שמרנית"); assert.equal(S.TEXT.verify, S.VERIFY);
});

/* ---------- נתוני בדיקה משותפים ---------- */
const RTK = { name: "DJI Matrice 350 RTK", dim: 1.43, speed: 23, mtom: 9.2, listed: true }, PRO = { name: "DJI Mavic 4 Pro", dim: 0.46, speed: 25, mtom: 1.06, listed: true }, T100 = { name: "DJI Agras T100", dim: 3.1, speed: 13.8, mtom: 149.9, listed: true };
const FLEET = [RTK, PRO, T100];
const mkRes = (o, inp) => Object.assign({ inp: Object.assign({ lat: 32.1, lon: 34.8, radius: 200, heightM: 80, vlos: true, siteName: "בדיקה", aircraft: [RTK.name] }, inp || {}), R: 200, airfields: [{ name: "הרצליה", type: "aerodrome", d: 2500, icao: "LLHZ" }] }, o || {});
const NO_AIRPORT = { airfields: [] };
const DLAT = 1 / 110900;   // מעלה אחת ≈ 110.9 ק״מ — קירוב עצמאי (שגיאה < 1 מ׳ בטווח הבדיקות)
let idc = 0;
const bCount = n => ({ elements: [{ type: "count", id: 0, tags: { nodes: "0", ways: String(n), relations: "0", total: String(n) } }], osm3s: { timestamp_osm_base: "2027-01-01T10:00:00Z" } });
const pnode = (place, name, northM, tags) => ({ type: "node", id: ++idc, lat: 32.1 + northM * DLAT, lon: 34.8, tags: Object.assign({ place, name }, tags || {}) });
const venue = (kind, name) => { const t = kind === "stadium" || kind === "racetrack" ? { leisure: kind } : kind === "theme_park" ? { tourism: "theme_park" } : { amenity: "events_venue" }; return { type: "way", id: ++idc, center: { lat: 32.1005, lon: 34.8 }, tags: Object.assign({ name }, t) }; };
const scanJs = (count, places, venues) => ({ buildings: bCount(count), places: { elements: places || [] }, venues: { elements: venues || [] } });
const scanOf = (count, places, venues, c) => { const s = S.parseScan(scanJs(count, places, venues), c || cfg); assert.equal(s.complete, true, JSON.stringify(s.problems)); return s; };
const detect = (res, scan, c, ac) => S.autoDetect(res, scan, c || cfg, ac);
const OKS = () => scanOf(340);

test("הגדרות: ערכי ברירת המחדל של כלי הטיס, פסי הצפיפות, הסריקה וההצהרה", () => {
  [RTK, PRO, T100].forEach(a => assert.deepEqual(cfg.sora.aircraft[a.name], { dim: a.dim, speed: a.speed, mtom: a.mtom }, a.name));
  assert.deepEqual(cfg.sora.density_bands_per_km2, [12, 120, 1000]); assert.equal(cfg.sora.assume_controlled, true); assert.equal(cfg.features.sora, true);
  assert.deepEqual(cfg.sora.defaults, { gpsM: 3, reactionS: 4, windMs: 8, termination: "ballistic" });
  const od = cfg.sora.override_declaration; assert.equal(od.v, 1); assert.ok(typeof od.text === "string" && od.text.length > 20 && od.text.length < 400 && /תקנות הטיס/.test(od.text));
  assert.ok(cfg.sora.scan.timeout_s >= 5 && cfg.sora.scan.assembly_m === 1000); assert.equal(cfg.sora.airport_env_m, 5000);
  Object.keys(cfg.sora.aircraft).forEach(n => { const a = cfg.sora.aircraft[n]; assert.ok(a.dim > 0 && a.speed > 0 && a.mtom > 0, n); });
  cfg.aircraft.forEach(n => assert.ok(cfg.sora.aircraft[n], "כלי טיס מרשימת הבקשה ללא מפרט SORA: " + n));
});

/* ---------- שאילתות הסריקה ---------- */
// מבנה Overpass QL (נתפס רק מול שרת אמיתי: שרתי Overpass דוחים ב-HTTP 400 איחוד שבו המשפט האחרון אינו מסתיים ב-";"): כל סוגר סוגר של איחוד חייב לבוא מיד אחרי ";", כל סוגר פותח של איחוד — בתחילת משפט, וכל משפט מסתיים ב-";"
function qlProblems(q) {
  const t = q.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\(around:[^)]*\)/g, "");   // בלי מחרוזות ובלי מסנני around — נשארים רק סוגריים של איחוד
  const P = [];
  if (!/^(\[[a-z:0-9]+\])+;/.test(t)) P.push("הגדרות פתיחה (out:json / timeout) חסרות או לא מסתיימות ב-;");
  let depth = 0;
  for (let i = 0; i < t.length; i++) {
    const c = t[i], prev = t.slice(0, i).replace(/\s+$/, "").slice(-1);
    if (c === "(") { if (!(prev === ";" || prev === "]" ) ) P.push("סוגר פותח לא בתחילת משפט במקום " + i); depth++; }
    else if (c === ")") { if (prev !== ";") P.push("סוגר סוגר של איחוד לא אחרי ';' במקום " + i); depth--; if (depth < 0) P.push("סוגר סוגר עודף"); }
  }
  if (depth !== 0) P.push("סוגריים לא מאוזנים");
  if (!t.replace(/\s+$/, "").endsWith(";")) P.push("השאילתה אינה מסתיימת ב-;");
  return P;
}
test("buildScanQueries: מבנה Overpass QL תקין לכל שלוש השאילתות (איחוד שבו כל משפט מסתיים ב-;) — מעגל ונתיב", () => {
  const route = mkRes({ R: 50, area: { kind: "route", pts: [[32, 34], [32.01, 34.01], [32.02, 34.01]], halfWidth: 50, lengthM: 2500 } });
  for (const res of [mkRes(), route]) {
    const q = S.buildScanQueries(res, cfg);
    for (const k of ["buildings", "places", "venues"]) assert.deepEqual(qlProblems(q[k]), [], k + ": " + q[k]);
  }
  // הבודק עצמו תופס את הכשל האמיתי (איחוד בלי ";" לפני הסוגר הסוגר)
  assert.notDeepEqual(qlProblems('[out:json][timeout:60];(node["a"](around:5,1,2);node["b"](around:5,1,2));out body;'), [], "בודק המבנה חייב לתפוס איחוד בלי ; אחרון");
  assert.deepEqual(qlProblems('[out:json][timeout:60];(node["a"](around:5,1,2);node["b"](around:5,1,2););out body;'), []);
});

test("buildScanQueries: מעגל ונתיב, סימון around כמו ב-core.buildQueries, מגבלות מההגדרות", () => {
  const q = S.buildScanQueries(mkRes(), cfg);
  assert.deepEqual(Object.keys(q), ["buildings", "places", "venues"]);
  assert.equal(q.buildings, '[out:json][timeout:60];way["building"](around:200,32.100000,34.800000);out count;');
  assert.ok(q.places.startsWith("[out:json][timeout:60];(node[") && q.places.endsWith(");out body;") && q.places.includes("(around:35200,32.100000,34.800000)"));
  assert.ok(/node\["place"~"\^\(city\|town\|suburb\|neighbourhood\|quarter\|village\)\$"\]/.test(q.places));
  assert.ok(/\["place"~"\^\(hamlet\|isolated_dwelling\|farm\|locality\)\$"\]\["population"\]/.test(q.places), "ישובים קטנים רק עם population");
  assert.equal((q.places.match(/around:35200,/g) || []).length, 2);
  assert.ok(q.venues.endsWith(");out center tags;")); assert.equal((q.venues.match(/around:1200,32\.100000,34\.800000/g) || []).length, 3);
  ["leisure\"~\"^(stadium|racetrack)$", "tourism\"=\"theme_park", "amenity\"=\"events_venue"].forEach(x => assert.ok(q.venues.includes(x), x));
  // נתיב: רשימת נקודות (קו שבור), רדיוס = חצי הרוחב
  const rt = mkRes({ R: 50, area: { kind: "route", pts: [[32, 34], [32.01, 34.01], [32.02, 34.01]], halfWidth: 50, lengthM: 2500 } });
  const qr = S.buildScanQueries(rt, cfg); assert.equal(qr.buildings, '[out:json][timeout:60];way["building"](around:50,32.000000,34.000000,32.010000,34.010000,32.020000,34.010000);out count;');
  assert.ok(qr.places.includes("(around:35050,32.000000,34.000000,32.010000,34.010000,32.020000,34.010000)")); assert.ok(qr.venues.includes("(around:1050,32.000000,34.000000"));
  // הגדרות
  const c2 = cfgWith(c => { c.sora.scan.assembly_m = 500; c.sora.scan.timeout_s = 90; });
  const q2 = S.buildScanQueries(mkRes(), c2); assert.ok(q2.venues.includes("around:700,") && q2.buildings.startsWith("[out:json][timeout:90];"));
  const c3 = cfgWith(c => { c.sora.scan.assembly_m = 1e9; c.sora.scan.timeout_s = "x"; }); const q3 = S.buildScanQueries(mkRes(), c3); assert.ok(q3.venues.includes("around:1200,") && q3.buildings.startsWith("[out:json][timeout:60];"), "ערך לא תקין ← ברירת מחדל");
  assert.ok(S.buildScanQueries(mkRes({ R: 321.2, inp: mkRes().inp }), cfg).buildings.includes("around:322,"), "רדיוס מעוגל כלפי מעלה");
  Object.values(q).concat(Object.values(qr)).forEach(x => { assert.ok(!BAD_TEXT.test(x), x); assert.equal((x.match(/\(/g) || []).length, (x.match(/\)/g) || []).length); assert.equal((x.match(/"/g) || []).length % 2, 0); });
  assert.doesNotThrow(() => S.buildScanQueries(mkRes(), undefined));
});

test("buildScanQueries: נכשל סגור כשנתוני האזור חסרים או לא תקינים", () => {
  const bad = [null, undefined, {}, { inp: null }, mkRes({}, { lat: undefined }), mkRes({}, { lat: NaN }), mkRes({}, { lon: 181 }), mkRes({}, { lat: 91 }), mkRes({}, { lat: "32.1" }), mkRes({ R: 0 }, { radius: 0 }), mkRes({ R: -5 }, { radius: -5 }), mkRes({ R: NaN }, { radius: NaN }), mkRes({ R: 50001 }, { radius: 50001 }), mkRes({ R: Infinity }, { radius: Infinity }),
    mkRes({ R: 50, area: { kind: "route", pts: [[32, 34]], halfWidth: 50 } }), mkRes({ R: 50, area: { kind: "route", pts: [[32, 34], [32, "x"]], halfWidth: 50 } }), mkRes({ R: 50, area: { kind: "route", pts: [[32, 34], [100, 34]], halfWidth: 50 } }), mkRes({ R: 50, area: { kind: "route", pts: "nope", halfWidth: 50 } }), mkRes({ R: 50, area: { kind: "route", pts: Array.from({ length: 101 }, (_, i) => [32 + i * 1e-4, 34]), halfWidth: 50 } })];
  bad.forEach((r, i) => assert.throws(() => S.buildScanQueries(r, cfg), /נתוני אזור הפעילות/, "מקרה " + i));
  bad.forEach((r, i) => { const a = detect(r, OKS()); assert.equal(a.complete, false, "מקרה " + i); assert.ok(a.problems.length > 0); assert.equal(a.density.row, null); });
});

/* ---------- parseScan ---------- */
test("parseScan: תשובה תקינה (גם בעטיפת {data, mirror}), מיון יציב, חותמת הזמן הישנה ביותר", () => {
  const places = [pnode("village", "ב", 100), pnode("city", "א", 5000), pnode("hamlet", "ג", 300, { population: "1,200" }), pnode("town", "ד", 700, { "name:he": "דוגמה", name: "Example", population: " 5000 " })];
  const venues = [venue("stadium", "אצטדיון"), venue("theme_park", "פארק")];
  const raw = scanJs(340, places, venues); raw.places.osm3s = { timestamp_osm_base: "2026-12-31T09:00:00Z" };
  const s = S.parseScan(raw, cfg);
  assert.equal(s.complete, true); assert.deepEqual(s.problems, []); assert.deepEqual(s.buildings, { count: 340 }); assert.deepEqual(s.ignored, { places: 0, venues: 0 });
  assert.equal(s.osmBase, "2026-12-31T09:00:00Z");
  assert.deepEqual(s.places.map(p => [p.place, p.name, p.pop]), [["city", "א", null], ["hamlet", "ג", 1200], ["town", "דוגמה", 5000], ["village", "ב", null]]);   // name:he קודם; מיון לפי סוג ושם
  assert.deepEqual(s.venues.map(v => [v.kind, v.name]), [["stadium", "אצטדיון"], ["theme_park", "פארק"]]);
  assert.ok(s.venues.every(v => v.lat === 32.1005 && v.lon === 34.8));
  const wrapped = S.parseScan({ buildings: { data: raw.buildings, mirror: "m" }, places: { data: raw.places, mirror: "m" }, venues: { data: raw.venues, mirror: "m" } }, cfg); assert.deepEqual(wrapped, s);
  // סדר האיברים אינו משפיע
  const ref = S.parseScan(scanJs(340, places, venues), cfg);
  perm([0, 1, 2, 3]).forEach(o => assert.deepEqual(S.parseScan(scanJs(340, o.map(i => places[i]), venues.slice().reverse()), cfg), ref));
});

test("parseScan: תשובה חסרה / פגומה / חלקית ← complete:false עם סיבה (בלי ברירת מחדל שקטה)", () => {
  const ok = () => scanJs(340, [pnode("city", "א", 100)], [venue("stadium", "א")]);
  const inc = (mut, re, label) => { const j = ok(); mut(j); const s = S.parseScan(j, cfg); assert.equal(s.complete, false, label); assert.ok(s.problems.length >= 1 && (!re || s.problems.some(p => re.test(p))), label + " " + JSON.stringify(s.problems)); return s; };
  assert.equal(S.parseScan(undefined, cfg).complete, false); assert.equal(S.parseScan(null, cfg).complete, false); assert.equal(S.parseScan("x", cfg).complete, false); assert.equal(S.parseScan([], cfg).complete, false); assert.equal(S.parseScan({}, cfg).complete, false);
  assert.equal(S.parseScan(ok(), cfg).complete, true);
  inc(j => { delete j.buildings; }, /ספירת המבנים/, "buildings חסר"); inc(j => { delete j.places; }, /הישובים/, "places חסר"); inc(j => { delete j.venues; }, /ההתקהלות/, "venues חסר");
  inc(j => { j.buildings = null; }, null, "null"); inc(j => { j.buildings = "<html>Too many requests</html>"; }, null, "טקסט"); inc(j => { j.places = { elements: "x" }; }, null, "elements לא מערך"); inc(j => { j.venues = [1, 2]; }, null, "מערך במקום אובייקט");
  inc(j => { j.buildings = { elements: [] }; }, /במבנה הצפוי/, "אין איבר count");
  inc(j => { j.buildings.elements.push({ type: "count", id: 1, tags: { ways: "5" } }); }, /במבנה הצפוי/, "שני איברי count");
  ["abc", "-5", "1e3", "340.5", "", " 5", "0x10", "٣٤٠", null, undefined, {}, [], true, -1, 3.5, NaN, Infinity].forEach(w => inc(j => { j.buildings.elements[0].tags.ways = w; }, /במבנה הצפוי/, "ways=" + String(w)));
  inc(j => { j.buildings.elements[0] = { type: "way", id: 3 }; }, /במבנה הצפוי/, "לא count"); inc(j => { j.buildings.elements[0].tags = null; }, /במבנה הצפוי/, "tags null"); inc(j => { j.buildings.elements[0].tags = []; }, /במבנה הצפוי/, "tags מערך");
  inc(j => { j.buildings.elements[0].tags.ways = "5000001"; }, /חריגה/, "מעל המגבלה"); assert.equal(S.parseScan(Object.assign(ok(), { buildings: bCount(5000000) }), cfg).complete, true);
  inc(j => { j.buildings.remark = "runtime error: Query timed out in \"query\" at line 3"; }, /שגיאת שרת/, "remark"); inc(j => { j.places.remark = "Query ran out of memory"; }, /שגיאת שרת/, "remark זיכרון"); inc(j => { j.venues.remark = "Error: x"; }, /שגיאת שרת/, "remark error");
  // ישוב/מקום פגום ← תשובה חלקית ← לא שלם
  inc(j => { j.places.elements.push({ type: "node", id: 9, lat: 32.1, tags: { place: "city" } }); }, /פגומים/, "בלי lon"); inc(j => { j.places.elements.push({ type: "node", id: 9, lat: "32", lon: 34, tags: { place: "city" } }); }, /פגומים/, "lat מחרוזת");
  inc(j => { j.places.elements.push({ type: "node", id: 9, lat: 91, lon: 34, tags: { place: "city" } }); }, /פגומים/, "lat מחוץ לטווח"); inc(j => { j.places.elements.push(null); }, /פגומים/, "null באיברים"); inc(j => { j.places.elements.push({ type: "node", id: 9, lat: 32, lon: 34, tags: { place: ["city"] } }); }, /פגומים/, "place מערך");
  inc(j => { j.places.elements.push({ type: "node", id: 9, lat: 32, lon: 34, tags: [] }); }, /פגומים/, "tags מערך"); inc(j => { j.places.elements.push({ type: "way", id: 9, lat: 32, lon: 34, tags: { place: "city" } }); }, /פגומים/, "לא node");
  inc(j => { j.venues.elements.push({ type: "way", id: 9 }); }, /פגומים/, "מקום בלי tags"); inc(j => { j.venues.elements.push("x"); }, /פגומים/, "מחרוזת");
  inc(j => { j.places.elements = Array.from({ length: 5001 }, (_, i) => pnode("hamlet", "x" + i, 10, { population: "5" })); }, /יותר מדי/, "הרבה ישובים"); inc(j => { j.venues.elements = Array.from({ length: 501 }, () => venue("stadium", "x")); }, /יותר מדי/, "הרבה מקומות");
  assert.equal(S.parseScan(Object.assign(ok(), { places: { elements: Array.from({ length: 5000 }, (_, i) => pnode("hamlet", "x" + i, 10, { population: "5" })) } }), cfg).complete, true);
  const c2 = cfgWith(c => { c.sora.scan.max_places = 10; c.sora.scan.max_venues = 1; });
  assert.equal(S.parseScan(scanJs(5, Array.from({ length: 11 }, (_, i) => pnode("city", "x" + i, 10)), []), c2).complete, false); assert.equal(S.parseScan(scanJs(5, Array.from({ length: 10 }, (_, i) => pnode("city", "x" + i, 10)), []), c2).complete, true); assert.equal(S.parseScan(scanJs(5, [], [venue("stadium", "a"), venue("racetrack", "b")]), c2).complete, false);
  // כמה בעיות יחד נאספות
  const j = ok(); delete j.buildings; delete j.venues; const s = S.parseScan(j, cfg); assert.equal(s.problems.length, 2); assert.equal(s.buildings, null);
});

test("parseScan: הגדרות scan מחוץ לטווח התקף ← ברירת המחדל (לא הערך החריג); בתוך הטווח (כולל הקצוות) ← הערך מההגדרות", () => {
  const places = n => Array.from({ length: n }, (_, i) => pnode("hamlet", "x" + i, 10)), venues = n => Array.from({ length: n }, (_, i) => venue("stadium", "v" + i));
  const run = (key, val, js) => S.parseScan(js, cfgWith(c => { c.sora.scan[key] = val; })).complete;
  // places: טווח 10..50000, ברירת מחדל 5000
  assert.equal(run("max_places", 9, scanJs(5, places(11), [])), true, "9 אינו תקף ← 5000");
  assert.equal(run("max_places", 10, scanJs(5, places(11), [])), false, "10 תקף");
  assert.equal(run("max_places", 50001, scanJs(5, places(5001), [])), false, "50001 אינו תקף ← 5000");
  assert.equal(run("max_places", 50000, scanJs(5, places(5001), [])), true, "50000 תקף");
  assert.equal(run("max_places", "20", scanJs(5, places(5001), [])), false, "מחרוזת ← ברירת מחדל");
  // venues: 1..10000, ברירת מחדל 500
  assert.equal(run("max_venues", 0, scanJs(5, [], venues(2))), true, "0 אינו תקף ← 500");
  assert.equal(run("max_venues", 1, scanJs(5, [], venues(2))), false, "1 תקף");
  assert.equal(run("max_venues", 10001, scanJs(5, [], venues(501))), false, "10001 אינו תקף ← 500");
  assert.equal(run("max_venues", 10000, scanJs(5, [], venues(501))), true, "10000 תקף");
  // buildings: 1000..1e8, ברירת מחדל 5e6
  assert.equal(run("max_buildings", 999, scanJs(5000, [], [])), true, "999 אינו תקף ← 5,000,000");
  assert.equal(run("max_buildings", 1000, scanJs(1001, [], [])), false, "1000 תקף");
  assert.equal(run("max_buildings", 1e8 + 1, scanJs(6e6, [], [])), false, "1e8+1 אינו תקף ← 5,000,000");
  assert.equal(run("max_buildings", 1e8, scanJs(6e6, [], [])), true, "1e8 תקף");
  // תשובה גולמית עם מפתח data זר (שאינו {elements}) אינה נפתחת; {data:{elements}} כפי ש-ReqCore.overpass מחזיר — כן
  const raw = scanJs(5, [pnode("city", "ת", 10)], []); raw.places.data = { junk: 1 }; const rs = S.parseScan(raw, cfg); assert.deepEqual([rs.complete, rs.places.length], [true, 1]);
  const wrapped = S.parseScan({ buildings: { data: bCount(5), mirror: "m" }, places: { data: { elements: [pnode("city", "ת", 10)] }, mirror: "m" }, venues: { data: { elements: [] }, mirror: "m" } }, cfg); assert.deepEqual([wrapped.complete, wrapped.places.length], [true, 1]);
  assert.equal(S.parseScan(scanJs(5e6, [], []), cfg).complete, true); assert.equal(S.parseScan(scanJs(5e6 + 1, [], []), cfg).complete, false);
});

test("parseScan: סוגי ישוב עוינים (constructor, __proto__, toString, hasOwnProperty) נדחים בשקט, שמות ואוכלוסייה מנוקים", () => {
  const evil = ["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf", "isPrototypeOf", "prototype", "CITY", " city", "city ", "metropolis", "", "Town"];
  const s = S.parseScan(scanJs(340, evil.map((p, i) => pnode(p, "x" + i, 100)).concat([pnode("city", "אמיתי", 100)]), []), cfg);
  assert.equal(s.complete, true); assert.deepEqual(s.places.map(p => p.place), ["city"]); assert.equal(s.ignored.places, evil.length);
  const d = detect(mkRes(), s); assert.equal(d.complete, true); assert.equal(d.density.settlementRow, 5);   // רק ה-city האמיתי נספר
  // JSON עם __proto__ כמפתח בעצמו (JSON.parse יוצר מאפיין עצמי) לא מזהם ולא מתנהג כאב-טיפוס
  const raw = JSON.parse('{"buildings":{"elements":[{"type":"count","tags":{"ways":"7","__proto__":{"ways":"99999"}}}]},"places":{"elements":[{"type":"node","id":1,"lat":32.1,"lon":34.8,"tags":{"place":"city","__proto__":{"place":"x"},"name":"ע"}}]},"venues":{"elements":[]}}');
  const p = S.parseScan(raw, cfg); assert.equal(p.complete, true); assert.equal(p.buildings.count, 7); assert.equal(p.places.length, 1); assert.equal({}.ways, undefined); assert.equal({}.place, undefined);
  // שמות: תווי שליטה ובידי״ת מוסרים, אורך מוגבל
  const nm = "א\u202Eב\u2067ג\u2069\u0000ד\n\tה" + "x".repeat(300), q = S.parseScan(scanJs(1, [pnode("city", nm, 100)], [venue("stadium", nm)]), cfg);
  assert.ok(q.places[0].name.length <= 60 && q.venues[0].name.length <= 60); assert.ok(!/[\u202A-\u202E\u2066-\u2069\u0000-\u001F]/.test(q.places[0].name + q.venues[0].name)); assert.ok(q.places[0].name.startsWith("אבג ד ה"), q.places[0].name);
  // שם שאינו מחרוזת (אובייקט / מספר / מערך) אינו נכנס; name:he ריק ← name
  const nn = S.parseScan(scanJs(1, [pnode("city", { a: 1 }, 1), pnode("city", 5, 2), pnode("town", ["x"], 3), pnode("village", "ב", 4, { "name:he": "  " }), pnode("hamlet", "ג", 5, { "name:he": { x: 1 } })], []), cfg);
  assert.deepEqual(nn.places.map(p => [p.place, p.name]).sort(), [["city", ""], ["city", ""], ["hamlet", "ג"], ["town", ""], ["village", "ב"]]);
  // אוכלוסייה: מספר שלם בלבד
  const pops = { "1,200": 1200, " 5000 ": 5000, "5000+": null, "1e3": null, "-5": null, "12.5": null, "٣٤": null, "": null, "9999999999": null, "123456789": 123456789 };
  Object.entries(pops).forEach(([v, want]) => assert.equal(S.parseScan(scanJs(1, [pnode("city", "x", 1, { population: v })], []), cfg).places[0].pop, want, JSON.stringify(v)));
  assert.equal(S.parseScan(scanJs(1, [pnode("city", "x", 1, { population: 4200 })], []), cfg).places[0].pop, 4200);
  // סוגי מקומות התקהלות
  const vs = S.parseScan(scanJs(1, [], [venue("stadium", "a"), venue("racetrack", "b"), venue("theme_park", "c"), venue("events_venue", "d"), { type: "node", id: 77, lat: 32.1, lon: 34.8, tags: { leisure: "park", name: "גן" } }, { type: "way", id: 78, tags: { leisure: "stadium", name: "בלי מרכז" } }]), cfg);
  assert.equal(vs.complete, true); assert.deepEqual(vs.venues.map(v => v.kind).sort(), ["events_venue", "racetrack", "stadium", "stadium", "theme_park"]); assert.equal(vs.ignored.venues, 1);
  assert.equal(vs.venues.find(v => v.name === "בלי מרכז").lat, null);
});

/* ---------- זיהוי אוטומטי ---------- */
const K200 = (Math.PI * 200 * 200) / 1e6;   // שטח עיגול ברדיוס 200 מ׳ בקמ״ר (אותה נוסחה כמו בקוד — לבדיקת גבול מדויק)
const pnodeAt = (place, name, lat, lon, tags) => ({ type: "node", id: ++idc, lat, lon, tags: Object.assign({ place, name }, tags || {}) });

test("autoDetect: בסיס — צפיפות, אזור סמוך, התקהלות ומרחב אווירי, כולל נימוקים ובסיס", () => {
  const res = mkRes(), d = detect(res, OKS());
  assert.equal(d.complete, true); assert.deepEqual(d.problems, []);
  assert.equal(d.density.row, 5); assert.equal(d.density.bandRow, 5); assert.equal(d.density.settlementRow, 0); assert.equal(d.density.buildings, 340);
  assert.ok(Math.abs(d.density.areaKm2 - K200) < 1e-12 && Math.abs(d.density.perKm2 - 340 / K200) < 1e-9);
  assert.ok(d.density.reasons[0].includes("נספרו 340 מבנים ב-OpenStreetMap") && d.density.reasons[0].includes("0.13 קמ״ר") && d.density.reasons[0].includes("2,706 מבנים לקמ״ר"), d.density.reasons[0]);
  assert.ok(d.density.reasons.some(r => r.includes("12 / 120 / 1,000")), "פסי הצפיפות מוצגים");
  assert.deepEqual([d.adjacent.row, d.adjacent.adjPop, d.adjacent.adjKm], [5, 50000, 5]); assert.equal(d.assembly.key, "under40k");
  const a = d.air; assert.deepEqual([a.airportEnv, a.classBCD, a.controlled, a.modeS, a.urban, a.above500ft, a.atypical], [true, true, true, true, true, false, false]);
  assert.deepEqual(a.checked.slice().sort(), ["above500ft", "airportEnv", "urban"]); assert.deepEqual(a.assumed.slice().sort(), ["atypical", "classBCD", "controlled", "modeS"]);
  assert.equal(a.source, null); assert.equal(a.airCheckUsed, false);
  assert.ok(a.reasons.some(r => r.includes(S.TEXT.airAssumption)) && a.reasons.some(r => r.includes("הרצליה") && r.includes("2.3 ק״מ מקצה האזור")), a.reasons.join("|"));
  assert.deepEqual(d.facts, { areaKm2: d.density.areaKm2, buildings: 340, perKm2: d.density.perKm2, adjKm: 5, placesInArea: 0, placesInRange: 0, venues: 0, osmBase: "2027-01-01T10:00:00Z" });
  assert.deepEqual(d.basis.map(b => b.key), ["density", "adjPop", "assembly", "air.airportEnv", "air.classBCD", "air.controlled", "air.modeS", "air.urban", "above500ft", "air.atypical"]);
  d.basis.forEach(b => { assert.ok(b.label.length > 3 && b.reasons.length >= 1, b.key); b.reasons.forEach(r => { assert.equal(typeof r, "string"); assert.ok(!BAD_TEXT.test(r), r); }); });
  assert.ok(!BAD_TEXT.test(strings(d).join("\n")));
});

test("autoDetect: פסי צפיפות המבנים (12 / 120 / 1000 לקמ״ר), מינימום דרגה 2, וגבול מדויק (< ולא ≤)", () => {
  const rural = mkRes(NO_AIRPORT);
  [[0, 2], [1, 2], [2, 3], [15, 3], [16, 4], [125, 4], [126, 5], [4999999, 5]].forEach(([n, row]) => assert.equal(detect(rural, scanOf(n)).density.row, row, n + " מבנים"));
  // גבול מדויק: הפסים נגזרים מאותה חלוקה, כך שכמות המבנים שווה בדיוק לגבול
  const c = cfgWith(x => { x.sora.density_bands_per_km2 = [2 / K200, 4 / K200, 8 / K200]; });
  [[1, 2], [2, 3], [3, 3], [4, 4], [7, 4], [8, 5]].forEach(([n, row]) => assert.equal(detect(rural, scanOf(n, [], [], c), c).density.row, row, "גבול מדויק " + n));
  // פסים מותאמים אישית מהגדרות
  const c2 = cfgWith(x => { x.sora.density_bands_per_km2 = [1000, 2000, 3000]; }); assert.equal(detect(rural, scanOf(340, [], [], c2), c2).density.row, 4, "340 מבנים ב-0.126 קמ״ר ≈ 2,706 לקמ״ר: בין 2000 ל-3000");
});

test("autoDetect: סוג ישוב ואוכלוסייה בתוך האזור מעלים את הדרגה (max), אך אינם מורידים אותה", () => {
  const rural = mkRes(NO_AIRPORT), row = (pl, n = 0) => detect(rural, scanOf(n, [pl])).density.row;
  [["city", 5], ["town", 4], ["suburb", 4], ["neighbourhood", 4], ["quarter", 4], ["village", 3], ["hamlet", 2], ["isolated_dwelling", 2], ["farm", 2], ["locality", 2]].forEach(([t, r]) => assert.equal(row(pnode(t, "מ", 100)), r, t));
  assert.equal(row(pnode("city", "מ", 100), 340), 5); assert.equal(row(pnode("village", "מ", 100), 340), 5, "המבנים קובעים כשהם גבוהים יותר"); assert.equal(row(pnode("village", "מ", 100), 16), 4);
  // אוכלוסייה: גבולות [1000, 10000, 100000] ← דרגות 3 / 4 / 5 (ומתחת ל-1000: 2)
  [[999, 3], [1000, 3], [9999, 3], [10000, 4], [99999, 4], [100000, 5]].forEach(([p, r]) => assert.equal(row(pnode("village", "מ", 100, { population: String(p) })), r, "village pop " + p));
  [[999, 2], [1000, 3], [10000, 4], [100000, 5]].forEach(([p, r]) => assert.equal(row(pnode("hamlet", "מ", 100, { population: String(p) })), r, "hamlet pop " + p));
  assert.equal(row(pnode("village", "מ", 100, { population: "5000+" })), 3, "אוכלוסייה לא תקינה ← לפי הסוג");
  const d = detect(rural, scanOf(0, [pnode("town", "עיירה", 100, { population: "20000" })])); assert.ok(d.density.reasons.some(r => r.includes("״עיירה״") && r.includes("אוכלוסייה 20,000")), d.density.reasons.join("|"));
  assert.ok(detect(rural, scanOf(0)).density.reasons.some(r => r.includes("לא נמצא ישוב")));
});

test("autoDetect: מרחק מקצה האזור (לא מהמרכז): ישוב בתוך האזור לעומת ישוב קרוב מחוצה לו", () => {
  const r500 = mkRes(NO_AIRPORT, { radius: 500 }); r500.R = 500;
  const inside = detect(r500, scanOf(0, [pnode("city", "פנים", 400)])), outside = detect(r500, scanOf(0, [pnode("city", "חוץ", 600)]));
  assert.equal(inside.density.row, 5); assert.equal(inside.facts.placesInArea, 1);
  assert.equal(outside.density.row, 2, "ישוב ב-600 מ׳ מהמרכז (100 מ׳ מהקצה) אינו בתוך האזור"); assert.equal(outside.facts.placesInArea, 0); assert.equal(outside.adjacent.row, 5, "אך הוא באזור הסמוך");
  const near = (c, tag) => detect(mkRes(NO_AIRPORT), scanOf(0, [pnode("town", "ע", c)]), cfg).adjacent;
  assert.equal(near(5190).row, 4, "קצה ב-4,990 מ׳ — בטווח 5 ק״מ"); assert.equal(near(5190).adjPop, 5000);
  assert.equal(near(5230).row, 2, "קצה ב-5,030 מ׳ — מחוץ לטווח"); assert.equal(near(5230).adjPop, 50);
  assert.equal(near(150).row, 4, "בתוך האזור — גם באזור הסמוך");
});

test("autoDetect: אזור סמוך — הישוב הצפוף ביותר ברדיוס, רדיוס לפי מהירות הצי (5–35 ק״מ), כלי לא מוכר ← 35", () => {
  const rural = mkRes(NO_AIRPORT);
  let d = detect(rural, scanOf(0, [pnode("town", "עיירה", 4000), pnode("city", "גדולה", 4500), pnode("village", "כפר", 1000)]));
  assert.deepEqual([d.adjacent.row, d.adjacent.adjPop, d.facts.placesInRange], [5, 50000, 3]); assert.equal(d.density.row, 2, "הישובים מחוץ לאזור — הצפיפות באזור עצמו נמוכה"); assert.ok(d.adjacent.reasons.some(r => r.includes("״גדולה״") && r.includes("עיר")), d.adjacent.reasons.join("|"));
  d = detect(rural, scanOf(0, [pnode("village", "כפר", 3000, { population: "50000" })])); assert.deepEqual([d.adjacent.row, d.adjacent.adjPop], [4, 5000]);
  assert.deepEqual([2, 3, 4, 5].map(r => detect(rural, scanOf(r === 2 ? 0 : r === 3 ? 5 : r === 4 ? 50 : 500)).adjacent.adjPop), [50, 500, 5000, 50000]);   // 5/50/500 מבנים ב-0.126 קמ״ר
  // רדיוס לפי מהירות: 5 ק״מ לכלים איטיים, 18 ק״מ ל-100 מ/ש׳
  const fast = cfgWith(c => { c.sora.aircraft["DJI Fast"] = { dim: 2, speed: 100, mtom: 20 }; });
  const fr = mkRes(NO_AIRPORT, { aircraft: ["DJI Fast"] });
  assert.equal(detect(fr, scanOf(0, [pnode("town", "ע", 17000)], [], fast), fast).adjacent.row, 4); assert.equal(detect(fr, scanOf(0, [pnode("town", "ע", 17000)], [], fast), fast).adjacent.adjKm, 18);
  assert.equal(detect(fr, scanOf(0, [pnode("town", "ע", 19000)], [], fast), fast).adjacent.row, 2);
  const slow = mkRes(NO_AIRPORT, { aircraft: [RTK.name, PRO.name] }); d = detect(slow, scanOf(0)); assert.equal(d.adjacent.adjKm, 5); assert.equal(detect(slow, scanOf(0, [pnode("town", "ע", 6000)])).adjacent.row, 2);
  // כלי טיס שאינו ברשימה / אין כלי טיס / שם עוין ← הרדיוס המרבי 35 ק״מ
  ["כלי לא מוכר", "constructor", "__proto__", "toString"].forEach(n => {
    const ur = mkRes(NO_AIRPORT, { aircraft: [RTK.name, n] }), x = detect(ur, scanOf(0, [pnode("town", "ע", 34000)]));
    assert.deepEqual([x.adjacent.adjKm, x.adjacent.row], [35, 4], n); assert.equal(detect(ur, scanOf(0, [pnode("town", "ע", 36000)])).adjacent.row, 2, n); assert.ok(x.adjacent.reasons[0].includes("ללא מפרט מוגדר"));
  });
  assert.equal(detect(mkRes(NO_AIRPORT, { aircraft: [] }), scanOf(0)).adjacent.adjKm, 35);
  assert.equal(detect(mkRes(NO_AIRPORT, { aircraft: [" " + RTK.name + " ", RTK.name] }), scanOf(0)).adjacent.adjKm, 5, "רווחים וכפילות");
});

test("autoDetect: התקהלויות — כל מקום התקהלות ← 40k_400k (הנחה שמרנית), אף פעם לא over400k אוטומטית", () => {
  const rural = mkRes(NO_AIRPORT);
  assert.equal(detect(rural, scanOf(0)).assembly.key, "under40k"); assert.ok(detect(rural, scanOf(0)).assembly.reasons[0].includes("אינם נבדקים"), "מצהיר מה לא נבדק");
  ["stadium", "racetrack", "theme_park", "events_venue"].forEach(k => { const d = detect(rural, scanOf(0, [], [venue(k, "מקום")])); assert.equal(d.assembly.key, "40k_400k", k); assert.ok(d.assembly.reasons.some(r => r.includes(S.VENUE_HE[k]) && r.includes("״מקום״")), d.assembly.reasons.join("|")); assert.ok(d.assembly.reasons.some(r => r.includes("הקיבולת אינה ידועה"))); assert.equal(d.facts.venues, 1); });
  assert.equal(detect(rural, scanOf(0, [], Array.from({ length: 80 }, (_, i) => venue("stadium", "אצטדיון " + i)))).assembly.key, "40k_400k");
  assert.equal(detect(rural, scanOf(0, [], [{ type: "node", id: 5, lat: 32.1, lon: 34.8, tags: { leisure: "pitch" } }])).assembly.key, "under40k", "סוג שאינו מקום התקהלות מתעלמים");
});

test("autoDetect: נתיב — מרחק מהקו השבור כולו (גם מקטע שני), ושטח הנתיב", () => {
  const pts = [[32.1, 34.8], [32.1, 34.85], [32.15, 34.85]], rt = mkRes({ R: 100, area: { kind: "route", pts, halfWidth: 100, lengthM: 10255 }, airfields: [] });
  const base = detect(rt, scanOf(0)); assert.ok(base.facts.areaKm2 > 2.05 && base.facts.areaKm2 < 2.12, "שטח הנתיב ≈ 2.08 קמ״ר: " + base.facts.areaKm2);
  assert.equal(base.density.row, 2);
  const endCity = detect(rt, scanOf(0, [pnodeAt("city", "בסוף", 32.15, 34.85)])); assert.equal(endCity.density.row, 5, "ישוב בקצה הנתיב — רחוק מנקודת ההתחלה — בתוך האזור"); assert.equal(endCity.facts.placesInArea, 1);
  const midLat = 32.125, kx = 94200;   // ≈ 111320·cos(32.1°)
  assert.equal(detect(rt, scanOf(0, [pnodeAt("city", "ליד המקטע", midLat, 34.85 + 30 / kx)])).density.row, 5, "30 מ׳ מהציר ברוחב 100");
  const out = detect(rt, scanOf(0, [pnodeAt("city", "ליד המקטע", midLat, 34.85 + 160 / kx)]));
  assert.equal(out.density.row, 2, "160 מ׳ מהציר ברוחב 100 — מחוץ"); assert.equal(out.adjacent.row, 5);
  assert.equal(detect(rt, scanOf(0, [pnodeAt("city", "מאחור", 32.1, 34.8 - 250 / kx)])).density.row, 2, "250 מ׳ לפני ההתחלה (קצה 150)");
  assert.equal(detect(rt, scanOf(0, [pnodeAt("city", "מאחור", 32.1, 34.8 - 60 / kx)])).density.row, 5, "60 מ׳ לפני ההתחלה — בתוך הקצה העגול (רדיוס 100)");
  // צפיפות: ספירה ÷ שטח הנתיב (≈ 2.08 קמ״ר)
  [[20, 2], [100, 3], [1000, 4], [5000, 5]].forEach(([n, r]) => assert.equal(detect(rt, scanOf(n)).density.row, r, n + " מבנים בנתיב"));
});

test("autoDetect: סריקה חסרה / חלקית / פגומה ← complete:false, דרגות null, המרחב האווירי עדיין נקבע שמרנית", () => {
  const res = mkRes();
  const checkInc = (scan, label) => { const d = detect(res, scan); assert.equal(d.complete, false, label); assert.ok(d.problems.length >= 1, label); assert.deepEqual([d.density.row, d.adjacent.row, d.adjacent.adjPop, d.adjacent.adjKm, d.assembly.key], [null, null, null, null, null], label); assert.equal(d.facts.buildings, null); assert.equal(d.air.urban, true, label + ": אזור עירוני כשהצפיפות לא ידועה"); assert.ok(d.air.assumed.includes("urban") && !d.air.checked.includes("urban"), label); assert.equal(d.air.airportEnv, true); assert.throws(() => S.defaultSel(res, d, cfg), /לא הושלם/, label); return d; };
  checkInc(undefined, "undefined"); checkInc(null, "null"); checkInc("scan", "מחרוזת"); checkInc([], "מערך"); checkInc({}, "אובייקט ריק");
  const partial = S.parseScan({ buildings: bCount(5), places: { elements: [{ type: "node" }] }, venues: { elements: [] } }, cfg); assert.equal(partial.complete, false); checkInc(partial, "חלקי");
  const good = scanOf(5);
  [{ complete: "true" }, { complete: 1 }, { buildings: null }, { buildings: { count: -1 } }, { buildings: { count: 1.5 } }, { buildings: { count: "5" } }, { buildings: { count: NaN } }, { buildings: {} }, { places: null }, { places: [{ place: "constructor", lat: 32, lon: 34 }] }, { places: [{ place: "city", lat: NaN, lon: 34 }] }, { places: [null] }, { venues: [{ kind: "constructor" }] }, { venues: "x" }, { venues: [null] }]
    .forEach((over, i) => checkInc(Object.assign(clone(good), over), "מפוברק " + i + " " + JSON.stringify(over)));
  const d = checkInc(S.parseScan({ buildings: bCount(5) }, cfg), "בלי places/venues"); assert.ok(d.density.reasons[0].includes("צפיפות האזור לא נקבעה") && d.problems.some(p => /הישובים/.test(p)));
  // תשובה שלמה אבל נתוני הבקשה חסרים
  [{ airfields: undefined }, { airfields: "x" }, { airfields: [{ d: "5" }] }, { airfields: [null] }, { airfields: [{ name: "x", type: "aerodrome", d: NaN }] }].forEach((over, i) => { const x = detect(mkRes(over), OKS()); assert.equal(x.complete, false, "airfields " + i); assert.ok(x.problems.some(p => /שדות התעופה/.test(p))); assert.equal(x.air.airportEnv, true, "נתוני שדות חסרים ← סביבת שדה (שמרני)"); });
  [0, -5, NaN, Infinity, "80", null, undefined].forEach(h => { const x = detect(mkRes({}, { heightM: h }), OKS()); assert.equal(x.complete, false, "גובה " + h); assert.ok(x.problems.some(p => /גובה/.test(p))); assert.equal(x.air.above500ft, true, "גובה לא ידוע ← מעל 500 רגל (שמרני)"); });
  // הגדרות פסים לא תקינות ← נכשל סגור
  [[120, 12, 1000], [12, 120], [12, 120, 1000, 5000], ["12", 120, 1000], [0, 1, 2], [-1, 5, 9], [12, 12, 1000], "x", {}, [12, NaN, 1000]].forEach((b, i) => { const c = cfgWith(x => { x.sora.density_bands_per_km2 = b; }); const x = detect(res, OKS(), c); assert.equal(x.complete, false, "פסים " + i); assert.ok(x.problems.some(p => /density_bands_per_km2/.test(p))); });
  [[10000, 1000, 100000], [1, 2], "x"].forEach((b, i) => { const c = cfgWith(x => { x.sora.place_population_bands = b; }); const x = detect(res, OKS(), c); assert.equal(x.complete, false, "פסי אוכלוסין " + i); assert.ok(x.problems.some(p => /place_population_bands/.test(p))); });
  const nb = cfgWith(x => { delete x.sora.density_bands_per_km2; delete x.sora.place_population_bands; delete x.sora.scan; delete x.sora.assume_controlled; delete x.sora.airport_env_m; }); const dd = detect(res, OKS(), nb); assert.equal(dd.complete, true, "חסר ← ברירות המחדל"); assert.equal(dd.density.row, 5);
});

test("autoDetect: סביבת שדה תעופה — מרחק מקצה האזור (≤ 5 ק״מ), שדה לא פעיל / helipad / סוג לא מוכר מתעלמים", () => {
  const air = (afs, c) => detect(mkRes({ airfields: afs }), OKS(), c).air;
  const af = (d, o) => Object.assign({ name: "שדה", type: "aerodrome", d, icao: "LLXX" }, o || {});
  assert.equal(air([af(5200)]).airportEnv, true, "קצה ב-5,000 בדיוק: כלול"); assert.equal(air([af(5200.5)]).airportEnv, false); assert.equal(air([af(5199)]).airportEnv, true);
  assert.equal(air([af(10)]).airportEnv, true, "השדה בתוך האזור"); assert.equal(air([af(150)]).airportEnv, true); assert.equal(air([]).airportEnv, false); assert.equal(air([af(2500, { type: "heliport" })]).airportEnv, true);
  assert.equal(air([af(2500, { inactive: true })]).airportEnv, false, "שדה לא פעיל"); assert.equal(air([af(2500, { type: "helipad" })]).airportEnv, false, "helipad אינו שדה/מנחת"); assert.equal(air([af(2500, { type: "constructor" })]).airportEnv, false); assert.equal(air([af(2500, { type: undefined })]).airportEnv, false);
  const c2 = cfgWith(c => { c.sora.airport_env_m = 1000; }); assert.equal(air([af(1200)], c2).airportEnv, true); assert.equal(air([af(1201)], c2).airportEnv, false);
  // הנימוק מציין את השדה הקרוב ביותר (מקצה האזור) ואת "אין"
  assert.ok(air([af(9000, { name: "רחוק" }), af(3200, { name: "קרוב" }), af(4000, { name: "בינוני" })]).reasons.some(r => r.includes("קרוב") && r.includes("3.0 ק״מ")), "3200−200=3000 מ׳");
  assert.ok(air([]).reasons.some(r => r.includes("לא נמצא שדה תעופה או מנחת פעיל ברדיוס 5 ק״מ")));
  // classBCD: סביבת שדה ∧ מרחב מבוקר
  assert.equal(air([af(2500)]).classBCD, true); assert.equal(air([]).classBCD, false);
  assert.equal(air([af(2500)], cfgWith(c => { c.sora.assume_controlled = false; })).classBCD, false);
});

test("autoDetect: מרחב אווירי — הנחה שמרנית (assume_controlled), airCheck תקף / סותר / לא תקין, 500 רגל, אזור עירוני", () => {
  const res = mkRes(NO_AIRPORT), a = (ac, c, r) => detect(r || res, scanOf(5), c, ac).air;
  let x = a(undefined);
  assert.deepEqual([x.controlled, x.modeS, x.classBCD, x.airportEnv, x.urban, x.above500ft, x.atypical], [true, true, false, false, false, false, false]); assert.ok(x.assumed.includes("controlled") && x.assumed.includes("modeS") && x.checked.includes("classBCD"));
  const off = cfgWith(c => { c.sora.assume_controlled = false; }); x = a(undefined, off); assert.deepEqual([x.controlled, x.modeS], [false, false]); assert.ok(x.assumed.includes("controlled") && x.assumed.includes("modeS"), "לא נבדק — גם כשההנחה כבויה"); assert.ok(x.byKey["air.controlled"][0].includes("המרחב לא נבדק"));
  // airCheck תקף: נבדק מול מקור, לא הנחה
  const ac = { controlled: false, modeS: false, ctr: [], tma: [], tmz: [], lowerFtAgl: null, source: "AIP ישראל, AIRAC 2/26" };
  x = a(ac); assert.deepEqual([x.controlled, x.modeS, x.airCheckUsed, x.source], [false, false, true, "AIP ישראל, AIRAC 2/26"]); assert.ok(x.checked.includes("controlled") && x.checked.includes("modeS") && !x.assumed.includes("controlled") && !x.assumed.includes("modeS"));
  assert.equal(x.byKey["air.controlled"][0], "לפי AIP ישראל, AIRAC 2/26 ובדיקת קרבה לשדות תעופה לפי OpenStreetMap: לא נמצאה חפיפה עם מרחב מבוקר שגבולותיו זמינים בפורמט דיגיטלי.", "לא מבוקר — הניסוח העובדתי");
  assert.ok(!x.byKey["air.controlled"][0].includes("האזור אינו במרחב מבוקר.") && !x.reasons.some(r => r.includes(S.TEXT.airAssumption)), "אין הנחה כשיש בדיקה ואין ניסוח מוחלט");
  x = a({ controlled: true, modeS: false, ctr: ["Ben-Gurion CTR"], atz: [], tma: [{ name: "TMA דרום" }], lowerFtAgl: 1500, source: "AIP" }); assert.equal(x.controlled, true); assert.ok(x.byKey["air.controlled"].join("\n").includes("CTR: Ben-Gurion CTR") && x.byKey["air.controlled"].join("\n").includes("TMA: TMA דרום") && x.byKey["air.controlled"][0].includes("1,500 רגל AGL") && !x.byKey["air.controlled"][0].includes("CTR:"), "שורת הכותרת קצרה; שמות הממצאים בשורות נפרדות: " + x.byKey["air.controlled"].join("|"));
  // סתירה ← הסיווג המחמיר: לא מבוקר אבל נמצאו CTR / ATZ / TMA / מרווח בטיחות / חלופת קרבה
  ["ctr", "atz", "tma", "nearMargin", "proxy"].forEach(k => { x = a(Object.assign({ controlled: false, modeS: false, source: "AIP" }, { [k]: ["X"] })); assert.equal(x.controlled, true, k); assert.ok(x.byKey["air.controlled"][0].includes("סותרים"), k); });
  x = a({ controlled: false, modeS: false, tmz: ["TMZ-1"], source: "AIP" }); assert.equal(x.modeS, true, "tmz שאינו ריק סותר modeS=false ← המחמיר"); assert.equal(x.controlled, false); assert.ok(x.byKey["air.modeS"][0].includes("סותרים"));
  x = a({ controlled: null, modeS: null, source: "AIP" }); assert.deepEqual([x.controlled, x.modeS, x.airCheckUsed], [true, true, false]); assert.ok(x.assumed.includes("controlled") && x.assumed.includes("modeS"), "null = לא נבדק ← הנחה");
  x = a({ controlled: false, modeS: null, source: "AIP" }); assert.deepEqual([x.controlled, x.modeS, x.airCheckUsed], [false, true, true]);
  // airCheck שאינו תקין מתעלמים ממנו כולו (הנחה שמרנית) ומציינים זאת — לא זורק
  ["x", 5, true, [], [{ controlled: false }], { controlled: "no" }, { controlled: false, modeS: 0 }, { controlled: false, ctr: "CTR" }, { controlled: false, ctr: [5] }, { controlled: false, ctr: [null] }, { controlled: false, tma: {} }, { controlled: false, proxy: [[]] }, { controlled: false, lowerFtAgl: -1 }, { controlled: false, lowerFtAgl: "5" }, { controlled: false, source: 5 }].forEach((bad, i) => {
    x = a(bad); assert.deepEqual([x.controlled, x.modeS, x.airCheckUsed, x.source], [true, true, false, null], "לא תקין " + i); assert.ok(x.byKey["air.controlled"].some(r => r.includes("אינם תקינים")), "לא תקין " + i);
  });
  // lowerFtAgl = 0 תקף (רצפת מרחב בגובה הקרקע); רשימה של 200 שמות תקפה, של 201 — לא
  x = a({ controlled: true, modeS: false, lowerFtAgl: 0, source: "AIP" }); assert.deepEqual([x.airCheckUsed, x.controlled], [true, true]); assert.ok(x.byKey["air.controlled"][0].includes("הרצפה: 0 רגל AGL"), x.byKey["air.controlled"][0]);
  const many = n => Array.from({ length: n }, (_, i) => "T" + i);
  x = a({ controlled: true, modeS: false, tma: many(200), source: "AIP" }); assert.equal(x.airCheckUsed, true); x = a({ controlled: true, modeS: false, tma: many(201), source: "AIP" }); assert.equal(x.airCheckUsed, false);
  x = a({ controlled: false, modeS: false, complete: false, gaps: ["גבולות צבאיים אינם זמינים בפורמט דיגיטלי"], reasons: ["נימוק ממודול המרחב"], source: "AIP" });
  assert.equal(x.airCheckComplete, false); assert.deepEqual(x.gaps, ["גבולות צבאיים אינם זמינים בפורמט דיגיטלי"]); assert.ok(x.byKey["air.controlled"].some(r => r.includes("אינה שלמה") && r.includes("גבולות צבאיים")), x.byKey["air.controlled"].join("|"));
  assert.ok(a({ controlled: false, modeS: false, reasons: ["נימוק ממודול המרחב"], source: "AIP" }).byKey["air.controlled"].includes("נימוק ממודול המרחב"));
  // גובה: 500 רגל = 152.4 מ׳ — עד וכולל לא מעל
  [[152.4, false], [152.41, true], [100, false], [152.39, false], [500, true], [0.5, false]].forEach(([h, v]) => assert.equal(a(undefined, undefined, mkRes(NO_AIRPORT, { heightM: h })).above500ft, v, "גובה " + h));
  assert.ok(a(undefined, undefined, mkRes(NO_AIRPORT, { heightM: 152.4 })).byKey.above500ft[0].includes("עד 500 רגל")); assert.ok(a(undefined, undefined, mkRes(NO_AIRPORT, { heightM: 152.41 })).byKey.above500ft[0].includes("מעל 500 רגל"));
  // אזור עירוני: דרגת צפיפות ≥ 4; classBCD רק בסביבת שדה; מרחב אטיפי — לא נבדק (false)
  [[0, false], [5, false], [16, true], [126, true]].forEach(([n, u]) => assert.equal(detect(res, scanOf(n)).air.urban, u, n + " מבנים"));
  assert.equal(detect(res, scanOf(2)).air.urban, false); assert.ok(detect(res, scanOf(2)).air.checked.includes("urban"));
  x = a(undefined); assert.equal(x.atypical, false); assert.ok(x.assumed.includes("atypical") && x.byKey["air.atypical"][0].includes("לא נבדק"));
  assert.equal(a({ controlled: true, modeS: true, source: "AIP" }).classBCD, false, "מרחב מבוקר בלי סביבת שדה — לא B/C/D");
  assert.equal(a({ controlled: true, modeS: false, source: "AIP" }, undefined, mkRes()).classBCD, true); assert.equal(a({ controlled: false, modeS: false, source: "AIP" }, undefined, mkRes()).classBCD, false);
  assert.ok(a({ controlled: true, modeS: false, source: "AIP" }, undefined, mkRes()).byKey["air.classBCD"][0].includes("לפי AIP"));
});

/* ---------- בחירות: ברירות מחדל, אימות, הפרש ---------- */
const SYS0 = () => ({ aircraft: [clone(RTK)], density: 3, bvlos: false, m1a: "none", m1b: "none", m1c: "none", m2: "none", air: { airportEnv: false, classBCD: false, controlled: false, modeS: false, urban: false, atypical: false }, authorityArc: "", termination: "ballistic", reactionS: 4, windMs: 8, gpsM: 3, adjPop: 500, assembly: "under40k", shelterAdj: false });
const DECL = () => ({ v: cfg.sora.override_declaration.v, at: "2027-01-05T08:30:00.000Z", text: cfg.sora.override_declaration.text });
// airCheck תקף "לא מבוקר" — כך ערכי המערכת הם בדיוק SYS0 (controlled/modeS false); מצב (state) מלא נגזר תמיד מאותו res: system = defaultSel(res, auto, cfg) — buildModel דורש התאמה מדויקת
const AIRFREE = { controlled: false, modeS: false, complete: true, source: "AIP בדיקה" }, AIRCTRL = { controlled: true, modeS: false, complete: true, source: "AIP בדיקה" };
const stateFor = (res, over, extra, c, ac) => { const c0 = c || cfg, auto = S.autoDetect(res, scanOf(5, [], [], c0), c0, ac === undefined ? AIRFREE : ac), system = S.defaultSel(res, auto, c0); return Object.assign({ system, pilot: Object.assign(clone(system), over || {}), auto }, extra || {}); };
const withSel = (over, res, extra, c) => { const r = res || mkRes(NO_AIRPORT); return S.buildModel(r, stateFor(r, over, extra, c), c || cfg, {}); };
const base = () => withSel({});
const ALT = { density: 4, "air.airportEnv": true, "air.classBCD": true, "air.controlled": true, "air.modeS": true, "air.urban": true, "air.atypical": true, adjPop: 5000, assembly: "40k_400k", shelterAdj: true, m1a: "low", m1b: "medium", m1c: "low", m2: "medium", authorityArc: "c", termination: "parachute", reactionS: 6, windMs: 10, gpsM: 5 };
const setKey = (sel, key, v) => { const s = clone(sel); if (key.startsWith("air.")) s.air[key.slice(4)] = v; else s[key] = v; return s; };

test("defaultSel: ערכי המערכת מהזיהוי האוטומטי ומההגדרות; כלי מהרשימה ← מפרט, כלי אחר ← ריק", () => {
  const res = mkRes(NO_AIRPORT, { aircraft: [PRO.name, RTK.name, "כלי חדש", RTK.name, "  ", 7, null], vlos: false });
  const auto = detect(res, scanOf(5, [], [venue("stadium", "א")]));
  const sel = S.defaultSel(res, auto, cfg);
  assert.deepEqual(sel.aircraft, [{ name: RTK.name, dim: 1.43, speed: 23, mtom: 9.2, listed: true }, { name: PRO.name, dim: 0.46, speed: 25, mtom: 1.06, listed: true }, { name: "כלי חדש", dim: null, speed: null, mtom: null, listed: false }]);
  assert.deepEqual([sel.density, sel.adjPop, sel.assembly, sel.bvlos, sel.shelterAdj, sel.authorityArc], [auto.density.row, auto.adjacent.adjPop, "40k_400k", true, false, ""]);
  assert.deepEqual(sel.air, { airportEnv: false, classBCD: false, controlled: true, modeS: true, urban: false, atypical: false });
  assert.deepEqual([sel.m1a, sel.m1b, sel.m1c, sel.m2, sel.termination, sel.reactionS, sel.windMs, sel.gpsM], ["none", "none", "none", "none", "ballistic", 4, 8, 3]);
  assert.equal(S.defaultSel(mkRes(NO_AIRPORT, { vlos: true }), auto, cfg).bvlos, false); assert.equal(S.defaultSel(mkRes(NO_AIRPORT, { vlos: undefined }), auto, cfg).bvlos, true, "VLOS לא ידוע ← BVLOS (שמרני)"); assert.equal(S.defaultSel(mkRes(NO_AIRPORT, { vlos: "yes" }), auto, cfg).bvlos, true);
  // הגדרות מותאמות; ערך לא תקין ← ברירת מחדל מובנית
  const c = cfgWith(x => { x.sora.defaults = { gpsM: 5, reactionS: 6, windMs: 10, termination: "parachute" }; });
  const s2 = S.defaultSel(res, auto, c); assert.deepEqual([s2.gpsM, s2.reactionS, s2.windMs, s2.termination], [5, 6, 10, "parachute"]);
  const s3 = S.defaultSel(res, auto, cfgWith(x => { x.sora.defaults = { gpsM: "x", reactionS: null, windMs: NaN, termination: "constructor" }; })); assert.deepEqual([s3.gpsM, s3.reactionS, s3.windMs, s3.termination], [3, 4, 8, "ballistic"]);
  assert.equal(S.defaultSel(res, auto, cfgWith(x => { delete x.sora.defaults; })).windMs, 8);
  // ללא הכרעה: אין אליאסינג, הסדר אינו משפיע, ואימות
  const copy = S.defaultSel(res, auto, cfg); copy.air.controlled = false; copy.aircraft[0].dim = 99; assert.equal(auto.air.controlled, true); assert.equal(cfg.sora.aircraft[RTK.name].dim, 1.43);
  assert.deepEqual(S.defaultSel(mkRes(NO_AIRPORT, { aircraft: [RTK.name, PRO.name] }), auto, cfg), S.defaultSel(mkRes(NO_AIRPORT, { aircraft: [PRO.name, RTK.name] }), auto, cfg));
  assert.deepEqual(S.validateSel(S.defaultSel(mkRes(NO_AIRPORT, { aircraft: [RTK.name, PRO.name, T100.name] }), auto, cfg)), []);
  const un = S.validateSel(sel); assert.ok(un.length === 1 && un[0].includes("כלי חדש"), un.join("|"));
  [null, undefined, {}, { complete: false }, { complete: "true" }, detect(res, null)].forEach(a => assert.throws(() => S.defaultSel(res, a, cfg), /לא הושלם/));
  // שמות עוינים: __proto__/constructor אינם "ברשימה"; אורך מוגבל
  const hs = S.defaultSel(mkRes(NO_AIRPORT, { aircraft: ["__proto__", "constructor", "toString", "x".repeat(300)] }), auto, cfg);
  assert.ok(hs.aircraft.every(a => !a.listed && a.dim === null) && hs.aircraft.length === 4 && hs.aircraft.every(a => a.name.length <= 120)); assert.equal({}.dim, undefined);
});

test("חיפוש במאפיינים עצמיים בלבד: מאפיין שהוזרק ל-Object.prototype אינו נחשב רמת חוסן, כלי טיס מהרשימה או סוג ישוב", () => {
  const def = (k, v) => Object.defineProperty(Object.prototype, k, { value: v, configurable: true, enumerable: false, writable: true });
  def("__sora_lv", -1); def("__sora_ac", { dim: 1, speed: 20, mtom: 1 }); def("__sora_asm", 0); def("__sora_place", 5);
  try {
    const res = mkRes(NO_AIRPORT, { aircraft: ["__sora_ac"] }), sel = S.defaultSel(res, detect(res, OKS()), cfg);
    assert.deepEqual([sel.aircraft[0].listed, sel.aircraft[0].dim], [false, null], "כלי טיס שאינו בהגדרות אינו נקרא מהאב-טיפוס");
    assert.ok(S.validateSel(Object.assign(SYS0(), { m1a: "__sora_lv" })).some(e => /M1A/.test(e)), "רמת חוסן מהאב-טיפוס נדחית");
    assert.ok(S.validateSel(Object.assign(SYS0(), { assembly: "__sora_asm" })).length >= 1, "דרגת התקהלות מהאב-טיפוס נדחית");
    assert.equal(S.containment(2, "III", 5000, "__sora_asm", false, { mtom: 5, speed: 20 }).level, S.containment(2, "III", 5000, "over400k", false, { mtom: 5, speed: 20 }).level, "התקהלות לא מוכרת ← החמורה ביותר");
    assert.equal(S.parseScan(scanJs(5, [pnode("__sora_place", "x", 10)], []), cfg).places.length, 0, "סוג ישוב מהאב-טיפוס מתעלמים");
  } finally { ["__sora_lv", "__sora_ac", "__sora_asm", "__sora_place"].forEach(k => delete Object.prototype[k]); }
});

test("validateSel: כל שדה לא תקין ← שגיאה בעברית; ברירת מחדל תקינה; ערכים עוינים", () => {
  const ok = () => { const s = SYS0(); s.aircraft = [clone(RTK), clone(PRO)]; return s; };
  assert.deepEqual(S.validateSel(ok()), []);
  const bad = (label, mut, re) => { const s = ok(); mut(s); const e = S.validateSel(s); assert.ok(e.length >= 1, label + ": לא זוהה"); e.forEach(x => assert.ok(/[א-ת]/.test(x), "הודעה בעברית: " + x)); if (re) assert.ok(e.some(x => re.test(x)), label + " " + e.join("|")); };
  assert.ok(S.validateSel(null).length && S.validateSel(undefined).length && S.validateSel("x").length && S.validateSel(5).length);
  [-1, 7, 2.5, "3", NaN, null, undefined, Infinity].forEach(v => bad("density " + v, s => { s.density = v; }, /צפיפות/));
  bad("aircraft לא מערך", s => { s.aircraft = "x"; }, /כלי הטיס/); bad("aircraft חסר", s => { delete s.aircraft; }, /כלי הטיס/); bad("ללא שם", s => { s.aircraft[0].name = " "; }, /ללא שם/); bad("שם לא מחרוזת", s => { s.aircraft[0].name = 5; }, /ללא שם/); bad("כפילות", s => { s.aircraft[1].name = s.aircraft[0].name; }, /יותר מפעם אחת/);
  [0, -1, NaN, Infinity, "1.4", null, undefined, 100.01].forEach(v => bad("dim " + v, s => { s.aircraft[0].dim = v; }, /מימד|טווח/));
  [0, -1, NaN, Infinity, "23", null, undefined, 500.01].forEach(v => bad("speed " + v, s => { s.aircraft[0].speed = v; }, /מהירות|טווח/));
  [0, -1, NaN, Infinity, "9", 100000.5].forEach(v => bad("mtom " + v, s => { s.aircraft[0].mtom = v; }, /מסת/)); ["dim", "speed"].forEach(k => assert.deepEqual(S.validateSel(Object.assign(ok(), { aircraft: [Object.assign(clone(RTK), { [k]: k === "dim" ? 100 : 500 })] })), [], k + " בגבול"));
  const s0 = ok(); s0.aircraft[0].mtom = null; assert.deepEqual(S.validateSel(s0), [], "מסה ריקה תקינה (אינה מקלה)"); delete s0.aircraft[0].mtom; assert.deepEqual(S.validateSel(s0), []); s0.aircraft[0].mtom = 100000; assert.deepEqual(S.validateSel(s0), [], "מסה בגבול העליון תקינה");
  [["m1a", "high"], ["m1b", "low"], ["m1c", "medium"], ["m1c", "high"], ["m2", "low"], ["m1a", "constructor"], ["m1a", "__proto__"], ["m2", "toString"], ["m1b", 5], ["m2", {}]].forEach(([k, v]) => bad(k + "=" + String(v), s => { s[k] = v; }, /חוסן/));
  ["", null, undefined, "none"].forEach(v => assert.deepEqual(S.validateSel(Object.assign(ok(), { m1a: v })), [], "m1a " + v));
  ["airportEnv", "classBCD", "controlled", "modeS", "urban", "atypical"].forEach(k => ["yes", 1, 0, "true", {}, []].forEach(v => bad("air." + k + "=" + JSON.stringify(v), s => { s.air[k] = v; }, /מרחב האווירי/)));
  bad("air חסר", s => { delete s.air; }, /מרחב האווירי/); bad("air מחרוזת", s => { s.air = "x"; }, /מרחב האווירי/);
  ["e", "A", "dd", 1, true, "__proto__"].forEach(v => bad("authorityArc " + v, s => { s.authorityArc = v; }, /ARC/)); ["", "a", "b", "c", "d", null, undefined].forEach(v => assert.deepEqual(S.validateSel(Object.assign(ok(), { authorityArc: v })), [], "authorityArc " + v));
  ["", "x", "constructor", "__proto__", null, undefined, "Ballistic"].forEach(v => bad("termination " + v, s => { s.termination = v; }, /שיטת סיום/));
  [["gpsM", -1], ["gpsM", 1000.1], ["gpsM", NaN], ["gpsM", "3"], ["gpsM", null], ["reactionS", -0.1], ["reactionS", 601], ["reactionS", Infinity], ["windMs", 100.5], ["windMs", undefined], ["windMs", "8"]].forEach(([k, v]) => bad(k + "=" + v, s => { s[k] = v; }));
  [["gpsM", 0], ["gpsM", 1000], ["reactionS", 600], ["windMs", 100], ["windMs", 0]].forEach(([k, v]) => assert.deepEqual(S.validateSel(Object.assign(ok(), { [k]: v })), [], k + "=" + v));
  [123, 0, "500", NaN, undefined, -Infinity, "Unlimited", "infinity", true].forEach(v => bad("adjPop " + v, s => { s.adjPop = v; }, /צפיפות הממוצעת/));
  [50, 500, 5000, 50000, Infinity, null, "unlimited"].forEach(v => assert.deepEqual(S.validateSel(Object.assign(ok(), { adjPop: v })), [], "adjPop " + v + " תקין (null / \"unlimited\" = ללא הגבלה, קידוד JSON)")); const noAdj = ok(); delete noAdj.adjPop; assert.ok(S.validateSel(noAdj).some(e => /צפיפות הממוצעת/.test(e)), "מפתח adjPop שחסר לגמרי אינו null");
  ["constructor", "__proto__", "toString", "under40k ", "", null, undefined, 1, "over400K"].forEach(v => bad("assembly " + v, s => { s.assembly = v; }, /התקהלות/));
  ["yes", 1, "false"].forEach(v => bad("shelterAdj " + v, s => { s.shelterAdj = v; }, /מיגון/)); assert.deepEqual(S.validateSel(Object.assign(ok(), { shelterAdj: true })), []);
});

test("canonSel: צורה קנונית סלחנית — ממוינת, בלי זריקות, ערכים לא סופיים ← null", () => {
  assert.doesNotThrow(() => { [undefined, null, 5, "x", [], {}, { air: 5, aircraft: 5 }].forEach(v => S.canonSel(v)); });
  const c = S.canonSel({ aircraft: [{ name: " ב ", dim: NaN, speed: "5", mtom: Infinity, listed: 1 }, { name: "א", dim: 1, speed: 2, mtom: 3 }, null, { name: "" }, { name: 5 }], density: 3, m1a: "", m2: undefined, air: { controlled: 1, modeS: "" }, windMs: NaN });
  assert.deepEqual(c.aircraft, [{ name: "א", dim: 1, speed: 2, mtom: 3, listed: false }, { name: "ב", dim: null, speed: null, mtom: null, listed: true }]);
  assert.deepEqual([c.m1a, c.m2, c.m1b, c.air.controlled, c.air.modeS, c.windMs, c.authorityArc, c.shelterAdj], ["none", "none", "none", true, false, null, "", false]);
  assert.equal(S.canonSel({ aircraft: [{ name: "x".repeat(300), dim: 1, speed: 1 }] }).aircraft[0].name.length, 120);
  const a = [{ name: "ב", dim: 1, speed: 1 }, { name: "א", dim: 2, speed: 2 }, { name: "א", dim: 1, speed: 2 }];
  assert.deepEqual(S.canonSel({ aircraft: a }), S.canonSel({ aircraft: a.slice().reverse() }));
  const input = { aircraft: a, air: { urban: true } }, before = JSON.stringify(input); S.canonSel(input); assert.equal(JSON.stringify(input), before, "אינו משנה את הקלט");
});

test("diffSel: כל שדה נבדק, תוויות ותצוגה בעברית, סדר יציב, בלי שינוי כוזב", () => {
  assert.deepEqual(Object.keys(ALT).sort(), S.SEL_FIELDS.map(f => f[0]).sort(), "כל שדה הניתן לשינוי מכוסה בבדיקות");
  const sys = SYS0(); assert.deepEqual(S.diffSel(sys, clone(sys)), []);
  S.SEL_FIELDS.forEach(([key, label]) => {
    const sysK = key === "air.classBCD" ? setKey(sys, "air.controlled", true) : sys;   // classBCD חל רק במרחב מבוקר (canonSel): בלי controlled אין מה לשנות
    const d = S.diffSel(sysK, setKey(sysK, key, ALT[key])); assert.equal(d.length, 1, key); assert.equal(d[0].key, key); assert.equal(d[0].label, label);
    assert.ok(d[0].he.startsWith(label + ": ") && d[0].he.includes(" ← ") && d[0].he === label + ": " + d[0].systemHe + " ← " + d[0].pilotHe, d[0].he); assert.notEqual(d[0].systemHe, d[0].pilotHe, key);
    assert.deepEqual([d[0].system, d[0].pilot], [key.startsWith("air.") ? sysK.air[key.slice(4)] : sysK[key], ALT[key]], key);
    assert.ok(!BAD_TEXT.test(d[0].he), d[0].he);
  });
  // תצוגה: דוגמאות מילוליות
  const one = (key, v) => S.diffSel(sys, setKey(sys, key, v))[0];
  assert.equal(one("density", 5).he, "צפיפות אוכלוסין באזור הפעילות: " + S.DENSITY_ROWS[3].he + " ← " + S.DENSITY_ROWS[5].he);
  assert.deepEqual([one("air.controlled", true).systemHe, one("air.controlled", true).pilotHe], ["לא", "כן"]); assert.deepEqual([one("m1a", "medium").systemHe, one("m1a", "medium").pilotHe], ["לא נטענה הפחתה", "Medium"]);
  assert.deepEqual([one("adjPop", Infinity).systemHe, one("adjPop", Infinity).pilotHe], ["פחות מ-500 איש/קמ״ר", "ללא הגבלה"]); assert.equal(one("termination", "glide").pilotHe, "גלישה"); assert.equal(one("authorityArc", "d").pilotHe, "ARC-D");
  assert.equal(one("windMs", 8.5).he, "רוח מרבית: 8 מ/ש׳ ← 8.5 מ/ש׳"); assert.equal(one("assembly", "over400k").pilotHe, "מעל 400,000 איש");
  // כמה שינויים — בסדר SEL_FIELDS, ללא תלות בסדר כלי הטיס
  const pilot = clone(sys); pilot.windMs = 10; pilot.density = 4; pilot.m2 = "high"; pilot.air.urban = true;
  assert.deepEqual(S.diffSel(sys, pilot).map(x => x.key), ["density", "air.urban", "m2", "windMs"]);
  // כלי טיס: רשימה, מפרט של כלי מהרשימה (נחשב שינוי), כלי אחר (אין ערך מערכת — אין שינוי), סדר
  const two = SYS0(); two.aircraft = [clone(PRO), clone(RTK)]; const p2 = clone(two);
  assert.deepEqual(S.diffSel(two, Object.assign(clone(two), { aircraft: two.aircraft.slice().reverse() })), [], "סדר כלי הטיס אינו שינוי");
  p2.aircraft.find(a => a.name === RTK.name).dim = 2.1; p2.aircraft.find(a => a.name === RTK.name).speed = 30; p2.aircraft.find(a => a.name === PRO.name).mtom = 0.249;
  const dd = S.diffSel(two, p2);
  assert.deepEqual(dd.map(x => x.key), ["aircraft:DJI Matrice 350 RTK:dim", "aircraft:DJI Matrice 350 RTK:speed", "aircraft:DJI Mavic 4 Pro:mtom"]);
  assert.equal(dd.find(x => x.key.endsWith(":dim")).he, "מימד אופייני — DJI Matrice 350 RTK: 1.43 מ׳ ← 2.1 מ׳"); assert.equal(dd.find(x => x.key.endsWith(":mtom")).pilotHe, "0.25 ק״ג");
  const un = SYS0(); un.aircraft = [{ name: "כלי חדש", dim: null, speed: null, mtom: null, listed: false }]; const un2 = clone(un); Object.assign(un2.aircraft[0], { dim: 2, speed: 20, mtom: 5 }); assert.deepEqual(S.diffSel(un, un2), [], "הזנת מפרט לכלי שאינו ברשימה אינה שינוי");
  const lst = S.diffSel(two, Object.assign(clone(two), { aircraft: [clone(RTK)] })); assert.deepEqual(lst.map(x => x.key), ["aircraft.list"]); assert.ok(lst[0].he.startsWith("רשימת כלי הטיס: ") && lst[0].he.includes(" ← ") && lst[0].pilotHe === RTK.name);
  const added = S.diffSel(two, Object.assign(clone(two), { aircraft: two.aircraft.concat([{ name: "תוספת", dim: 1, speed: 1, mtom: null, listed: false }]) })); assert.deepEqual(added.map(x => x.key), ["aircraft.list"]);
  // VLOS/BVLOS אינו בחירה של המטיס; מספרים לא סופיים ← null משני הצדדים; קלט לא נפגע
  assert.deepEqual(S.diffSel(sys, Object.assign(clone(sys), { bvlos: true })), []); assert.deepEqual(S.diffSel(Object.assign(clone(sys), { windMs: NaN }), Object.assign(clone(sys), { windMs: Infinity })), []);
  const before = JSON.stringify([sys, pilot]); S.diffSel(sys, pilot); assert.equal(JSON.stringify([sys, pilot]), before);
  assert.deepEqual(S.diffSel(undefined, undefined), []); assert.doesNotThrow(() => S.diffSel(null, 5));
});

/* ---------- buildModel ---------- */
test("buildModel: מודל בסיס (ערכים מחושבים ביד) ומבנה", () => {
  const m = base(), u = m.uas[0];
  assert.deepEqual([u.name, u.col, u.igrc, u.final, u.sail, u.status, u.sailHe], [RTK.name, 1, 5, 5, "IV", "ok", "IV"]);   // צפיפות 3, עמודה 1 ← iGRC 5; ARC b ← SAIL IV
  assert.deepEqual([m.air.aec, m.air.initial, m.air.effective, m.air.override, m.air.tmpr, m.air.tmprVlos], [10, "b", "b", false, null, true]);
  assert.deepEqual([m.sail, m.governing, m.finalMax, m.blocked, m.feasible, m.bvlos, m.adjKm], ["IV", RTK.name, 5, false, true, false, 5]);
  assert.deepEqual(m.vol, { fg: 3, cv: 124, grb: 93, total: 220, basis: m.vol.basis }); assert.ok(m.vol.basis.includes("בליסטית"));
  assert.deepEqual([m.cont.level, m.cont.table, m.cont.col, m.cont.aircraft], ["L", S.CONTAIN.t10.name, 3, RTK.name]);
  assert.equal(m.oso.length, 17); assert.deepEqual(m.oso.map(o => o.level), REF.OSO.map(r => r[1][3]));
  assert.deepEqual([m.changes, m.declaration, m.declarationProblem, m.needsDeclaration, m.warnings], [[], null, "", false, []]);
  assert.deepEqual([m.density.row, m.density.system, m.density.changed, m.density.he], [3, 3, false, S.DENSITY_ROWS[3].he]);
  assert.equal(m.version, S.VERSION); assert.equal(m.verify, S.VERIFY); assert.deepEqual(m.area, { kind: "circle", text: "עיגול ברדיוס 200 מ׳ סביב נקודת מרכז" });
  assert.deepEqual([m.auto.known, m.auto.complete, m.auto.osmBase, m.auto.basis.map(b => b.key)], [true, true, "2027-01-01T10:00:00Z", ["density", "adjPop", "assembly", "air.airportEnv", "air.classBCD", "air.controlled", "air.modeS", "air.urban", "above500ft", "air.atypical"]]);
  assert.deepEqual([m.air.provenance.known, m.air.provenance.source, m.air.provenance.complete, m.air.provenance.gaps, m.adjCoverage], [true, "AIP בדיקה", true, [], null]);
  assert.equal(base().heightM, 80); assert.ok(!BAD_TEXT.test(strings(m).join("\n")), "בלי undefined/NaN בטקסטים");
});

test("buildModel: כל שדה בחירה מחווט למודל (ערכים שאינם ברירת מחדל)", () => {
  const out = {   // מה שהשדה אמור לשנות במודל
    density: m => m.density.row, "air.airportEnv": m => m.air.inputs.airportEnv, "air.classBCD": m => m.air.inputs.classBCD, "air.controlled": m => m.air.inputs.controlled, "air.modeS": m => m.air.inputs.modeS, "air.urban": m => m.air.inputs.urban, "air.atypical": m => m.air.inputs.atypical,
    adjPop: m => m.adjPop, assembly: m => m.assembly, shelterAdj: m => m.shelterAdj, m1a: m => m.mitigations.m1a, m1b: m => m.mitigations.m1b, m1c: m => m.mitigations.m1c, m2: m => m.mitigations.m2, authorityArc: m => m.air.effective,
    termination: m => m.params.termination, reactionS: m => m.params.reactionS, windMs: m => m.params.windMs, gpsM: m => m.params.gpsM
  };
  assert.deepEqual(Object.keys(out).sort(), Object.keys(ALT).sort());
  Object.keys(ALT).forEach(key => {
    const res = mkRes(NO_AIRPORT), f = stateFor(res, {}, {}, cfg, key === "air.classBCD" ? AIRCTRL : undefined), m = S.buildModel(res, Object.assign(f, { pilot: setKey(f.system, key, ALT[key]) }), cfg, {});   // classBCD דורש מרחב מבוקר: במצב המערכת controlled=true
    assert.equal(out[key](m), key === "authorityArc" ? "c" : ALT[key], key); assert.deepEqual(m.changes.map(c => c.key), [key], key); assert.equal(m.needsDeclaration, true, key);
    assert.equal(out[key](base()) !== out[key](m), true, key + " שונה מברירת המחדל"); assert.equal(m.pilotSel[key.startsWith("air.") ? "air" : key] !== undefined, true);
  });
  // מפרט כלי הטיס
  const res0 = mkRes(NO_AIRPORT), f0 = stateFor(res0), p = clone(f0.system); p.aircraft[0] = { name: RTK.name, dim: 2.5, speed: 40, mtom: 20, listed: true };
  const m = S.buildModel(res0, Object.assign(f0, { pilot: p }), cfg, {}); assert.deepEqual([m.uas[0].col, m.uas[0].dim, m.uas[0].speed, m.uas[0].mtom], [2, 2.5, 40, 20]); assert.equal(m.adjKm, 7.2); assert.deepEqual(m.changes.map(c => c.key), ["aircraft:" + RTK.name + ":dim", "aircraft:" + RTK.name + ":speed", "aircraft:" + RTK.name + ":mtom"]);
});

test("buildModel: השפעת כל בחירה על החישוב (ערכים מחושבים ביד)", () => {
  const g = o => withSel(o), sail = o => g(o).sail, final = o => g(o).uas[0].final;
  // צפיפות: שורה 5 ← iGRC 7 ← SAIL VI; שורה 1 ← iGRC 3 ← SAIL II
  assert.deepEqual([g({ density: 5 }).uas[0].igrc, sail({ density: 5 }), g({ density: 1 }).uas[0].igrc, sail({ density: 1 }), final({ density: 0 }), sail({ density: 0 })], [7, "VI", 3, "II", 1, "II"]);
  // הפחתות: M1(A) בינוני −2; M1(B) גבוה −2; בינוני −1; M1(C) נמוך −1; M2 גבוה −2
  assert.deepEqual([final({ m1a: "medium" }), final({ m1b: "high" }), final({ m1b: "medium" }), final({ m1c: "low" }), final({ m2: "high" }), final({ m2: "medium" }), final({ m1a: "low", m1b: "medium", m1c: "low" })], [3, 3, 4, 4, 3, 4, 2]);
  assert.deepEqual([sail({ m1a: "medium" }), sail({ m1b: "medium" }), sail({ m1a: "medium", m1b: "high", m1c: "low" })], ["II", "III", "II"]);   // GRC 3 → II; 4 → III; −4 מוגבל ל-−3 ← 2 → II
  assert.equal(g({ m1a: "medium", m1b: "high", m1c: "low" }).uas[0].fin.capped, true);
  // ARC: מרחב, גובה, הגדלה בידי הרשות
  const aec = o => g({ air: Object.assign(SYS0().air, o) }).air.aec;
  assert.deepEqual([aec({}), aec({ airportEnv: true }), aec({ airportEnv: true, classBCD: true, controlled: true }), aec({ controlled: true }), aec({ modeS: true }), aec({ urban: true }), aec({ atypical: true })], [10, 6, 1, 8, 7, 9, 12]);
  assert.deepEqual([g({ air: Object.assign(SYS0().air, { airportEnv: true, classBCD: true, controlled: true }) }).sail, g({ air: Object.assign(SYS0().air, { atypical: true }) }).air.effective], ["VI", "a"]);
  const ov = g({ authorityArc: "d" }); assert.deepEqual([ov.air.override, ov.air.effective, ov.air.initial, ov.sail], [true, "d", "b", "VI"]); assert.deepEqual([g({ authorityArc: "a" }).air.override, g({ authorityArc: "b" }).air.override], [false, false]);
  const h = hh => { const r = mkRes(NO_AIRPORT, { heightM: hh }); return S.buildModel(r, stateFor(r), cfg, {}); };
  assert.deepEqual([h(152.4).air.aec, h(152.41).air.aec, h(200).air.aec, h(80).air.aec, h(152.4).air.inputs.above500ft, h(152.41).air.inputs.above500ft], [10, 5, 5, 10, false, true]);
  const r200 = mkRes(NO_AIRPORT, { heightM: 200 }); assert.equal(S.buildModel(r200, stateFor(r200, { air: Object.assign(SYS0().air, { above500ft: false }) }), cfg, {}).air.aec, 5, "הגובה נגזר מהבקשה, לא מהבחירה");
  // VLOS/BVLOS נקבע בבקשה בלבד; TMPR לפי ARC שיורי
  const rv = o => mkRes(NO_AIRPORT, o), bmv = (r, over) => S.buildModel(r, stateFor(r, over), cfg, {});
  const bv = bmv(rv({ vlos: false })); assert.deepEqual([bv.bvlos, bv.air.tmpr, bv.air.tmprVlos], [true, ["Low", "Low"], false]);
  assert.deepEqual([bmv(rv({ vlos: undefined })).bvlos, bmv(rv(), { bvlos: true }).bvlos], [true, false], "הבחירה אינה משנה VLOS");
  assert.deepEqual(bmv(rv({ vlos: false }), { authorityArc: "d" }).air.tmpr, ["High", "High"]);
  // נפח תפעולי: שיטת סיום, רוח, זמן תגובה, שגיאת מיקום
  assert.deepEqual([g({ termination: "parachute" }).vol.grb, g({ termination: "glide" }).vol.grb, g({ windMs: 10 }).vol.cv, g({ reactionS: 5 }).vol.cv, g({ gpsM: 7 }).vol.fg, g({ windMs: 10 }).vol.total], [160, 240, 132, 155, 7, 228]);
  // Containment: אסיפה, צפיפות באזור הסמוך, מיגון (ARC b, SAIL IV, כלי RTK = t10 / t9)
  assert.deepEqual([g({ assembly: "over400k" }).cont.level, g({ adjPop: Infinity }).cont.level, g({ adjPop: 50 }).cont.level, g({ shelterAdj: true }).cont.table, g({}).cont.table], ["M", "M", "L", S.CONTAIN.t9.name, S.CONTAIN.t10.name]);
  assert.equal(g({ assembly: "over400k" }).cont.col, 0);
  // כלי טיס: מסה/מהירות מזיזים עמודה; adjKm לפי מהירות
  const fast = withSel({ aircraft: [{ name: "מהיר", dim: 2, speed: 100, mtom: 20, listed: false }] }); assert.deepEqual([fast.uas[0].col, fast.adjKm], [3, 18]);   // 100 מ/ש׳ > 75 ← עמודה 3 (≤20 מ׳, ≤120 מ/ש׳); 3 דקות ← 18 ק״מ
});

test("buildModel: חריג UA קל (≤250 גרם ו-≤25 מ/ש׳) במודל, ומסה ריקה אינה קלה", () => {
  const one = (ua, o) => withSel(Object.assign({ aircraft: [Object.assign({ name: "קל", dim: 0.2, speed: 15, mtom: 0.2, listed: false }, ua)], density: 4 }, o)), u = m => m.uas[0];
  assert.deepEqual([u(one({})).igrc, u(one({})).final, one({}).cont.level, one({}).cont.key, one({}).sail], [1, 1, "L", "u250", "II"]);
  assert.equal(u(one({ mtom: 0.25, speed: 25 })).igrc, 1);
  [{ mtom: 0.2501 }, { speed: 25.01 }, { mtom: null }].forEach(ua => assert.ok(u(one(ua)).igrc > 1, JSON.stringify(ua)));
  assert.ok(u(one({}, { density: 6 })).igrc > 1, "התקהלויות");
  assert.equal(u(one({ dim: 5 }, { m1a: "medium" })).final, 1, "רצפת העמודה לא עולה על iGRC 1");
});

test("buildModel: כלי טיס רבים — SAIL מכריע הגבוה, Containment המחמיר (רמות שונות), כלי מכריע ללא תלות בסדר", () => {
  const pro = { name: "a-קטן", dim: 0.46, speed: 25, mtom: 1.06, listed: false }, rtk = { name: "c-בינוני", dim: 1.43, speed: 23, mtom: 9.2, listed: false }, t100 = { name: "b-גדול", dim: 3.1, speed: 13.8, mtom: 149.9, listed: false };
  // צפיפות 1, אזור סמוך <50,000, ללא התקהלות: Pro SAIL II ← L, RTK SAIL II ← H, T100 SAIL III ← X (מחושב ביד מהטבלאות)
  perm([pro, rtk, t100]).forEach(order => {
    const m = withSel({ aircraft: order, density: 1, adjPop: 50000 });
    assert.deepEqual(m.uas.map(u => [u.name, u.sail, u.cont.level]), [["a-קטן", "II", "L"], ["b-גדול", "III", "X"], ["c-בינוני", "II", "H"]], "uas ממוינים לפי שם: " + order.map(a => a.name));
    assert.deepEqual([m.sail, m.governing, m.cont.level, m.cont.aircraft, m.feasible, m.blocked], ["III", "b-גדול", "X", "b-גדול", false, false]);
    assert.ok(m.warnings.some(w => w.includes("Containment") && w.includes("(X)")), m.warnings.join("|"));
  });
  // רמה שווה (M): ההכרעה לפי SAIL גבוה יותר (T100: V מול RTK: IV), ו-Pro נמוך יותר (L)
  perm([pro, rtk, t100]).forEach(order => {
    const m = withSel({ aircraft: order, density: 3, adjPop: Infinity });
    assert.deepEqual(m.uas.map(u => [u.name, u.sail, u.cont.level]), [["a-קטן", "III", "L"], ["b-גדול", "V", "M"], ["c-בינוני", "IV", "M"]]);
    assert.deepEqual([m.sail, m.governing, m.cont.level, m.cont.aircraft, m.feasible], ["V", "b-גדול", "M", "b-גדול", true]);
    assert.equal(m.finalMax, 6); assert.deepEqual(m.oso.map(o => o.level), REF.OSO.map(r => r[1][4]), "ה-OSO לפי SAIL V");
  });
  // כלי טיס זהים בשמות שונים: שם קטן יותר מכריע, בשני הסדרים
  const x1 = Object.assign(clone(rtk), { name: "x1" }), x2 = Object.assign(clone(rtk), { name: "x2" });
  [[x1, x2], [x2, x1]].forEach(o => { const m = withSel({ aircraft: o }); assert.deepEqual([m.governing, m.cont.aircraft], ["x1", "x1"]); });
  // שוויון מלא ב-SAIL וב-GRC (שני כלי UA קלים, iGRC 1 בכל עמודה): עמודת גודל גדולה יותר מכריעה — גם כשהשם שלה גדול יותר; אותו כלל ל-Containment המחמיר (שניהם L)
  const la = { name: "א-קל", dim: 0.8, speed: 20, mtom: 0.2, listed: false }, lz = { name: "ת-קל", dim: 2.5, speed: 20, mtom: 0.2, listed: false };
  [[la, lz], [lz, la]].forEach(o => {
    const m = withSel({ aircraft: o.map(clone), density: 3 });
    assert.deepEqual(m.uas.map(u => [u.name, u.col, u.final, u.cont.level]), [["א-קל", 0, 1, "L"], ["ת-קל", 1, 1, "L"]]); assert.equal(m.uas[0].sail, m.uas[1].sail);
    assert.deepEqual([m.governing, m.cont.aircraft], ["ת-קל", "ת-קל"], "עמודה גדולה יותר מכריעה לפני השם");
  });
  // שוויון SAIL: GRC גבוה יותר, ואז עמודה גדולה יותר
  const small = { name: "קטן", dim: 0.8, speed: 20, mtom: 2, listed: false }, big = { name: "גדול", dim: 2.5, speed: 20, mtom: 20, listed: false };
  [[small, big], [big, small]].forEach(o => { const m = withSel({ aircraft: o, density: 1 }); assert.equal(m.governing, "גדול"); assert.equal(m.finalMax, Math.max(...m.uas.map(u => u.final))); });
  // כל הסדרים ← אותו מודל ואותו מסמך בדיוק (כולל שינויי מטיס והצהרה)
  const docs = perm([clone(RTK), clone(PRO), clone(T100)]).map(o => { const r = mkRes(NO_AIRPORT, { aircraft: o.map(a => a.name) }), f = stateFor(r, { m1a: "medium", windMs: 10 }, { declaration: DECL() }); f.pilot.aircraft = o.map(clone); f.system.aircraft = o.slice().reverse().map(clone); const m = S.buildModel(r, f, cfg, { site: "אתר" }); return [JSON.stringify(m), JSON.stringify(S.docModel(m))]; });
  docs.forEach(d => { assert.equal(d[0], docs[0][0]); assert.equal(d[1], docs[0][1]); });
});

test("buildModel: כלי טיס מחוץ ל-SORA או GRC סופי מעל 7 — חוסם את כל ההערכה: אין SAIL לאף כלי טיס, אין OSO ואין Containment", () => {
  const out = { name: "ענק", dim: 60, speed: 20, mtom: 900, listed: false }, hi = { name: "בינוני", dim: 7, speed: 70, mtom: 50, listed: false };
  [[RTK, out], [out, RTK]].forEach(order => {
    const m = withSel({ aircraft: order.map(clone) });
    assert.deepEqual([m.blocked, m.sail, m.oso, m.cont, m.governing, m.finalMax, m.feasible], [true, null, [], null, "", null, false]);
    assert.deepEqual(m.uas.map(u => [u.name, u.sail, u.status, u.sailHe, u.cont]), [[RTK.name, null, "blocked", "לא נקבע", null], ["ענק", null, "out", "מחוץ ל-SORA", null]].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
    assert.ok(m.warnings.length === 1 && m.warnings[0].includes("ענק") && !m.warnings[0].includes("Matrice")); assert.ok(!/יש להסיר|בכרטיס|לחץ/.test(m.warnings.join()), "בלי הוראות ממשק");
    assert.equal(m.uas.find(u => u.name === "ענק").igrc, null); assert.equal(m.uas.find(u => u.name === "ענק").outOfSora, true);
  });
  // iGRC 8 (צפיפות 5, עמודה 2) — GRC סופי מעל 7: אין SAIL, אך הכלי "בתוך הטבלה" (outOfSora=false)
  const h = withSel({ aircraft: [clone(hi)], density: 5 }), u = h.uas[0];
  assert.deepEqual([u.igrc, u.final, u.sail, u.outOfSora, u.status, u.sailHe, h.blocked, h.sail, h.feasible], [8, 8, null, false, "out", "מחוץ ל-SORA", true, null, false]);
  assert.ok(h.warnings[0].includes("בינוני") && h.warnings[0].includes("GRC מעל 7"));
  assert.deepEqual(S.finalGrc(8, 2, {}).final, 8); assert.equal(S.sailFor(8, "b"), null);
  // הפחתה מורידה מתחת ל-8 ← ההערכה נפתחת (GRC 6 ← SAIL V ב-ARC b)
  const m1 = withSel({ aircraft: [clone(hi)], density: 5, m1a: "medium" }); assert.deepEqual([m1.uas[0].final, m1.blocked, m1.sail], [6, false, "V"]);
  // ובצירוף כלי תקין: אין SAIL גם לו
  const mix = withSel({ aircraft: [clone(RTK), clone(hi)], density: 5 }); assert.deepEqual([mix.blocked, mix.uas.map(x => x.sail), mix.uas.map(x => x.status)], [true, [null, null], ["blocked", "out"]]);
  assert.deepEqual(withSel({ aircraft: [] }).warnings, ["לא נבחר כלי טיס — אי אפשר לחשב iGRC."]); assert.equal(withSel({ aircraft: [] }).blocked, true);
});

test("buildModel: Containment X ← feasible:false בלי חסימה; אזהרה ללא הוראות ממשק", () => {
  const m = withSel({ density: 1, adjPop: Infinity, assembly: "over400k" }); assert.deepEqual([m.blocked, m.cont.level, m.feasible, m.sail], [false, "X", false, "II"]);
  assert.ok(m.warnings.length === 1 && m.warnings[0].includes("(X)") && !/יש להסיר|בכרטיס|לחץ|בחר/.test(m.warnings[0]), m.warnings[0]);
  assert.equal(withSel({ density: 1, adjPop: 50, assembly: "under40k" }).feasible, true);
});

test("buildModel: נכשל סגור — בחירות לא תקינות, גובה/state חסרים; changes מזויף מתעלמים ממנו", () => {
  const res = mkRes(NO_AIRPORT), f = stateFor(res), sys = f.system, bm = (pilot, extra, r) => S.buildModel(r || res, Object.assign({}, f, { pilot }, extra || {}), cfg, {});
  assert.throws(() => bm(Object.assign(clone(sys), { density: 9 })), /צפיפות/);
  assert.throws(() => bm(Object.assign(clone(sys), { m1c: "high" })), /חוסן/);
  assert.throws(() => bm(Object.assign(clone(sys), { aircraft: [{ name: "x", dim: NaN, speed: 5 }] })), /מימד/);
  assert.throws(() => bm(Object.assign(clone(sys), { assembly: "constructor" })), /התקהלות/);
  [undefined, null, {}, { system: sys }, { pilot: sys }, "x"].forEach(s => assert.throws(() => S.buildModel(res, s, cfg, {}), /state/));
  [null, undefined, {}, { inp: null }].forEach(r => assert.throws(() => S.buildModel(r, f, cfg, {}), /res\.inp/));
  [0, -1, NaN, "80", null, undefined].forEach(hh => assert.throws(() => S.buildModel(mkRes(NO_AIRPORT, { heightM: hh }), f, cfg, {}), /גובה/));
  // changes שהועבר מבחוץ אינו נחשב: אי אפשר להסתיר שינוי ואי אפשר להמציא אחד
  const forged = bm(Object.assign(clone(sys), { m1a: "medium" }), { changes: [] }); assert.deepEqual(forged.changes.map(c => c.key), ["m1a"]); assert.equal(forged.needsDeclaration, true);
  const fake = bm(clone(sys), { changes: [{ key: "density", label: "x", system: 1, pilot: 2 }] }); assert.deepEqual(fake.changes, []); assert.equal(fake.needsDeclaration, false);
  // קלט לא נפגע
  const r2 = mkRes(NO_AIRPORT), s2 = stateFor(r2, { windMs: 12 }, { declaration: DECL() }), before = JSON.stringify([r2, s2]); S.buildModel(r2, s2, cfg, { site: "x" }); assert.equal(JSON.stringify([r2, s2]), before);
});

test("buildModel: הצהרת האחריות — חייבת להתאים בדיוק להגדרות; docModel זורק בלעדיה כשיש שינויים", () => {
  const res = mkRes(NO_AIRPORT), f = stateFor(res, { windMs: 12 }), mk = d => S.buildModel(res, Object.assign({}, f, { declaration: d }), cfg, {});
  let m = mk(DECL()); assert.deepEqual([m.needsDeclaration, m.declarationProblem, m.declaration], [false, "", DECL()]); assert.doesNotThrow(() => S.docModel(m));
  [undefined, null].forEach(d => { m = mk(d); assert.equal(m.needsDeclaration, true); assert.equal(m.declaration, null); assert.equal(m.declarationProblem, ""); assert.throws(() => S.docModel(m), /אין הצהרת אחריות תקפה/); });
  const bad = { "נוסח שונה": Object.assign(DECL(), { text: DECL().text + " " }), "נוסח ריק": Object.assign(DECL(), { text: "" }), "גרסה אחרת": Object.assign(DECL(), { v: 2 }), "גרסה לא שלמה": Object.assign(DECL(), { v: 1.5 }), "גרסה 0": Object.assign(DECL(), { v: 0 }), "מועד לא תקין": Object.assign(DECL(), { at: "אתמול" }), "בלי מועד": { v: 1, text: DECL().text }, "מועד לא מחרוזת": Object.assign(DECL(), { at: 1735689600000 }), "מחרוזת": "אני מאשר", "מערך": [DECL()], "ארוך": Object.assign(DECL(), { text: "x".repeat(2001) }) };
  Object.entries(bad).forEach(([k, d]) => { m = mk(d); assert.equal(m.needsDeclaration, true, k); assert.equal(m.declaration, null, k); assert.ok(m.declarationProblem.length > 5, k); assert.throws(() => S.docModel(m), /הצהרת אחריות/, k); });
  const noText = cfgWith(c => { delete c.sora.override_declaration; }); assert.equal(S.buildModel(res, Object.assign({}, f, { declaration: DECL() }), noText, {}).needsDeclaration, true, "אין נוסח מוגדר ← לא תקף");
  // ללא שינויים: ההצהרה אינה נדרשת, אך אם נשלחה ותקפה — נשמרת במודל
  const f0 = stateFor(res); m = S.buildModel(res, Object.assign({}, f0, { declaration: DECL() }), cfg, {}); assert.deepEqual([m.needsDeclaration, m.declaration], [false, DECL()]);
  m = S.buildModel(res, Object.assign({}, f0, { declaration: { v: 9, at: "x", text: "" } }), cfg, {}); assert.equal(m.needsDeclaration, false); assert.equal(m.declaration, null); assert.ok(m.declarationProblem);
});

/* ---------- מסמך (docModel) ---------- */
const INFO = { site: "אתר בדיקה", when: "05.01.2027 09:00–11:00", purpose: "צילום אווירי", requester: "בודק בדיקה", contacts: "א׳ 050-0000001" };
const fullState = changed => {
  const res = mkRes(undefined, { aircraft: [RTK.name] }), auto = detect(res, scanOf(340, [pnode("town", "עיירה", 4000)], [venue("stadium", "אצטדיון")])), sys = S.defaultSel(res, auto, cfg);
  const pilot = changed ? Object.assign(clone(sys), { m1a: "medium", windMs: 10, density: 4 }) : clone(sys);
  return { res, auto, sys, pilot, state: { system: sys, pilot, auto, declaration: changed ? DECL() : null } };
};
const docOf = changed => { const f = fullState(changed), m = S.buildModel(f.res, f.state, cfg, INFO); return { f, m, d: S.docModel(m) }; };
const heads = d => d.blocks.filter(b => b.t === "h").map(b => b.text);
// הקובץ הוא גרסה אחת נקייה, זהה בכל מקום (הורדה, תיקיית הבקשה, המייל למשרד, ה-ZIP והגיבוי): אין בו קטע "הערות המערכת", תזכורת "למחיקה לפני השליחה" או בלוקים צבעוניים.
// מה שהמבקש צריך לבדוק (TEXT.pilotNotes) מוצג בכרטיס שעל המסך בלבד. תוכן של הערכת הסיכונים עצמה (הנחות, מגבלות השיטה, מה נבדק) נשאר בגוף הסעיף שלו
const NOTE_WORDS = /למחיקה|תזכורת למבקש|הערות המערכת|לפני השליחה|לבדיקה ולמחיקה/;
const sec = (d, n) => { const i = d.blocks.findIndex(b => b.t === "h" && b.text.startsWith(n + ". ")); assert.ok(i >= 0, "אין סעיף " + n); let j = i + 1; while (j < d.blocks.length && d.blocks[j].t !== "h") j++; return d.blocks.slice(i + 1, j); };
const allText = o => strings(o).join("\n");
// מודל מסמך עם בחירות מטיס שרירותיות (לבדיקת תצוגה): המערכת מהזיהוי האוטומטי, המטיס = המערכת + over, והצהרה תקפה (שינויים מותרים)
const same = (over, res) => { const r = res || mkRes(NO_AIRPORT); return S.buildModel(r, stateFor(r, over, { declaration: DECL() }), cfg, INFO); };

test("docModel: 11 סעיפים ממוספרים, כותרות מדויקות, מבנה בלוקים תקין, בלי undefined/NaN/null", () => {
  [true, false].forEach(changed => {
    const { d } = docOf(changed), h = heads(d);
    assert.deepEqual(h, ["1. תיאור הפעילות (ConOps) — Step #1", "2. ערכי ההערכה והבסיס שלהם", "3. ערכים שנקבעו על ידי המפעיל", "4. נפח תפעולי — Flight Geography, Contingency Volume, Ground Risk Buffer", "5. סיכון קרקע (Ground Risk) — Step #2 ו-Step #3", "6. סיכון אווירי (Air Risk) — Steps #4 עד #6", "7. רמת האבטחה והשלמות (SAIL) — Step #7", "8. אזור סמוך ו-Containment — Step #8", "9. יעדי בטיחות תפעוליים (OSO) — Step #9", "10. נהלי חירום", "11. סיכום והצהרה"]);
    assert.equal(d.title, "נוהל סיכונים — הערכת סיכונים לפי SORA 2.5"); assert.ok(d.subtitle.includes("אתר בדיקה") && d.subtitle.includes("05.01.2027"));
    // המסמך נקי לבקרת הטיס: אין תזכורת בראש, אין קטע "הערות המערכת" בסוף ואין אף בלוק note; משפט הבסיס מופיע פעם אחת
    assert.equal(d.blocks.filter(b => b.note).length, 0, "אין אף בלוק note"); assert.equal(d.design, 2, "עיצוב שני"); assert.equal(d.blocks[0].t, "summary", "תיבת סיכום בראש המסמך"); assert.ok(d.blocks[1].t === "p" && d.blocks[1].text.startsWith("מסמך זה נערך בנוסף לבקשה"), d.blocks[1].text);
    assert.equal(d.blocks[d.blocks.length - 1].t, "kv", "המסמך מסתיים בטבלת החתימה, בלי קטע נוסף אחריה"); assert.equal(d.blocks.filter(b => b.pageBreak).length, 0, "אין כותרת בעמוד חדש");
    const all = allText(d); assert.ok(!NOTE_WORDS.test(all), (all.match(/.{20}(למחיקה|תזכורת למבקש|הערות המערכת|לפני השליחה).{20}/s) || [""])[0]); assert.equal(all.split(S.TEXT.docBasis).length - 1, 1, "משפט הבסיס פעם אחת"); assert.ok(!BAD_TEXT.test(all), (all.match(/.{25}(undefined|NaN|\[object|null|Infinity).{25}/s) || [""])[0]);
    d.blocks.forEach(b => {
      assert.ok(["h", "p", "kv", "table", "list", "sub", "summary"].includes(b.t), b.t);
      if (b.t === "h") { assert.ok(b.title && typeof b.title === "string", "לכל כותרת שם"); assert.equal(b.text, (b.num ? b.num + ". " : "") + b.text.replace(/^\d+\.\s+/, "")); assert.ok(!/[.]/.test(b.num || ""), "המספר בלי נקודה"); }
      if (b.t === "summary") { assert.equal(b.items.length, 5); b.items.forEach(r => { assert.equal(r.length, 2); assert.equal(typeof r[0], "string"); assert.equal(typeof r[1], "string"); }); }
      if (b.t === "sub") assert.equal(typeof b.text, "string");
      if (b.t === "table") { assert.ok(b.head.length >= 2 && b.rows.length >= 1); b.rows.forEach(r => { assert.equal(r.length, b.head.length); r.forEach(c => assert.equal(typeof c, "string")); }); if (b.w) assert.equal(b.w.length, b.head.length); b.head.forEach(c => assert.equal(typeof c, "string")); }
      if (b.t === "kv") { assert.ok(b.rows.length >= 1); b.rows.forEach(r => { assert.equal(r.length, 2); assert.equal(typeof r[0], "string"); assert.equal(typeof r[1], "string"); }); }
      if (b.t === "p") assert.equal(typeof b.text, "string"); if (b.t === "list") b.items.forEach(x => assert.equal(typeof x, "string"));
    });
  });
});

test("docModel: סעיף 2 — ערכי המערכת עם הבסיס; סעיף 3 — שינויי המטיס (מערכת ← מטיס) וההצהרה המאושרת", () => {
  const { f, m, d } = docOf(true);
  const t2 = sec(d, 2).find(b => b.t === "table"); assert.deepEqual(t2.head, ["נושא", "ערך", "בסיס"]);
  const row = name => t2.rows.find(r => r[0] === name); const dens = row("צפיפות אוכלוסין באזור הפעילות");
  assert.equal(dens[1], S.DENSITY_ROWS[4].he, "בסעיף 2 הערך הסופי (ערך המפעיל)"); assert.equal(dens[2], "נקבע על ידי המפעיל (סעיף 3).");
  assert.equal(row("שיטת סיום טיסה")[1], "נפילה בליסטית (ללא מצנח)"); assert.equal(row("רוח מרבית")[1], "10 מ/ש׳", "ערך המפעיל"); assert.equal(row("רוח מרבית")[2], "נקבע על ידי המפעיל (סעיף 3)."); assert.equal(row("הפחתות סיכון קרקע (M1/M2)")[1], S.MITIGATIONS.m1a.he + ": Medium");
  assert.equal(row("התקהלות חיצונית במרחק עד 1 ק״מ")[1], "40,000 עד 400,000 איש"); assert.ok(row("התקהלות חיצונית במרחק עד 1 ק״מ")[2].includes("הקיבולת אינה ידועה"));
  assert.ok(row("סביבת שדה תעופה / מנחת")[2].includes("הרצליה")); assert.ok(row("מרחב אווירי מבוקר (CTR/TMA)")[2].includes(S.TEXT.airAssumption)); assert.equal(row("מרחב אטיפי או מופרד")[1], "לא");
  assert.equal(row("גובה מעל 500 רגל AGL (נגזר מהבקשה)")[1], "לא"); assert.ok(row("כלי טיס — " + RTK.name + " (מימד / מהירות / מסה)")[1].includes("1.43 מ׳ / 23 מ/ש׳ / 9.2 ק״ג"));
  assert.equal(t2.rows.length, 17 + 1);
  assert.ok(sec(d, 2)[0].text.includes("נתוני OpenStreetMap נכון ל-01.01.2027 12:00"), sec(d, 2)[0].text);   // 10:00Z = 12:00 שעון ישראל
  // סעיף 3: טבלת שינויים + הצהרה
  const s3 = sec(d, 3), t3 = s3.find(b => b.t === "table"); assert.deepEqual(t3.head, ["נושא", "הערך שנקבע"]);
  assert.deepEqual(t3.rows, m.changes.map(c => [c.label, c.pilotHe])); assert.deepEqual(m.changes.map(c => c.key), ["density", "m1a", "windMs"]);
  assert.deepEqual(t3.rows[0], ["צפיפות אוכלוסין באזור הפעילות", S.DENSITY_ROWS[4].he]); assert.deepEqual(t3.rows[1], [S.MITIGATIONS.m1a.he, "Medium"]); assert.deepEqual(t3.rows[2], ["רוח מרבית", "10 מ/ש׳"]);
  assert.ok(s3[0].text.includes("המפעיל קבע 3 ערכים בהערכה") && s3[0].text.includes("החלטה שלו בלבד"));
  const kv = s3.find(b => b.t === "kv"); assert.deepEqual(kv.rows, [["גרסת ההצהרה", "1"], ["מועד האישור (שעון ישראל)", "05.01.2027 10:30"], ["נוסח ההצהרה", cfg.sora.override_declaration.text]]);
  assert.ok(s3.some(b => b.t === "p" && b.text === "הצהרת אחריות שאושרה על ידי המפעיל")); assert.ok(!s3.some(b => b.text === S.TEXT.noChanges));
  // החישוב לפי ערכי המטיס; הסעיפים לפי הסדר
  assert.equal(m.density.row, 4); assert.ok(allText(sec(d, 5)).includes("הצפיפות נקבעה על ידי המפעיל (סעיף 3)."));
  const pos = n => d.blocks.findIndex(b => b.t === "h" && b.text.startsWith(n + ". ")); assert.ok(pos(2) < pos(3) && pos(3) < pos(5));
  assert.ok(allText(sec(d, 11)).includes("ערכים שנקבעו על ידי המפעיל: 3 (סעיף 3), בהצהרת אחריות מאושרת"));
});

test("docModel: ללא שינויים — שורה אחת \"לא בוצעו שינויים בנתוני המערכת\", בלי טבלת שינויים ובלי הצהרה", () => {
  const { m, d } = docOf(false), s3 = sec(d, 3);
  assert.equal(m.changes.length, 0); assert.deepEqual(s3.map(b => [b.t, b.text]), [["p", "כל הערכים שבסעיף 2 הם הערכים שבהם נעשה החישוב."]]);
  const all = allText(d); assert.ok(!all.includes(cfg.sora.override_declaration.text) && !all.includes("הצהרת אחריות שאושרה") && !all.includes("גרסת ההצהרה"));
  assert.ok(!/ערכים שנקבעו על ידי המפעיל: /.test(allText(sec(d, 11)))); assert.ok(allText(sec(d, 5)).includes("הצפיפות נקבעה לפי נתוני OpenStreetMap"));
  // הצהרה תקפה שנשלחה בלי שינויים — אינה מודפסת
  const f = fullState(false), m2 = S.buildModel(f.res, Object.assign({}, f.state, { declaration: DECL() }), cfg, INFO); assert.ok(!allText(S.docModel(m2)).includes(cfg.sora.override_declaration.text));
  // נוסח הצהרה בהגדרות מותאמות מופיע כמו שהוא (לא נוסח מקודד)
  const c2 = cfgWith(c => { c.sora.override_declaration = { v: 2, text: "נוסח בדיקה שונה לגמרי." }; }), f2 = fullState(true), m3 = S.buildModel(f2.res, { system: f2.sys, pilot: f2.pilot, auto: f2.auto, declaration: { v: 2, at: "2027-07-05T08:30:00.000Z", text: "נוסח בדיקה שונה לגמרי." } }, c2, INFO);
  const kv = sec(S.docModel(m3), 3).find(b => b.t === "kv"); assert.deepEqual(kv.rows, [["גרסת ההצהרה", "2"], ["מועד האישור (שעון ישראל)", "05.07.2027 11:30"], ["נוסח ההצהרה", "נוסח בדיקה שונה לגמרי."]]);
});

test("docModel: ניסוחי אי-הטענה-יתר — נוסח האימות בראש ובסוף, בלי טענות אימות, בלי הוראות ממשק, בלי ניסוחים ישנים", () => {
  const { d } = docOf(true), all = allText(d), ps = d.blocks.filter(b => b.t === "p");
  // בקובץ משפט בסיס ניטרלי אחד; נוסח האימות המלא (VERIFY, הוראות בדיקה למבקש) אינו בקובץ אלא בכרטיס שעל המסך
  assert.ok(all.includes(S.TEXT.docBasis) && S.TEXT.docBasis.includes("SORA 2.5 (JARUS JAR-doc-25)"), "משפט הבסיס בקובץ");
  assert.ok(!all.includes(S.VERIFY) && !all.includes("לא מול המסמך הרשמי") && !all.includes("יש לאמת אותם מול המסמך הרשמי"), "נוסח האימות (הוראות למבקש) אינו בקובץ");
  assert.ok(!/יש לאמת|יש לבדוק|כדאי לבדוק|כדאי לוודא|יש להסיר/.test(all), "אין בקובץ הוראות בדיקה למבקש");
  assert.ok(S.VERIFY.includes("ולא יושמה הפחתת ARC (בגין VLOS)") && S.VERIFY.includes("תקרת ההפחתה המצטברת של M1 (3−) היא כלל ממקור משני") && S.VERIFY.includes("ביעד OSO#04 יש הבדל בין JARUS ל-EASA"));
  const claims = allText(d.blocks.filter(b => b.t !== "table" || b.head[0] !== "יעד"));   // תיאורי ה-OSO ("נהלים מוגדרים, מאומתים ומיושמים") הם תרגום של הטבלה הרשמית ולא טענה של המערכת
  assert.ok(!/אומת|אומתו|מאומת|אושר על ידי הרשות|הרשות אישרה|מאושר על ידי הרשות/.test(claims), "אין טענות אימות/אישור: " + (claims.match(/.{20}(אומת|אומתו|מאומת).{20}/s) || [""])[0]);
  assert.ok(!/המפעיל ענה|הוזן ואושר|בחר צפיפות שונה|הצעת המערכת/.test(all), "ניסוחים ישנים"); assert.ok(!/בכרטיס|לחץ|לחצו|הסר את|יש להסיר|בטופס הבקשה/.test(all), "אין הוראות ממשק במסמך");
  assert.ok(!/(?<!\p{L})(אומת|אומתה)(?!\p{L})/u.test(allText(sec(d, 6))));
  // נפח תפעולי: הגדרה מתוקנת (OV = FG + CV; GRB נפרד, על הקרקע) והצהרה שהערכה פשוטה
  const s4 = allText(sec(d, 4)); assert.ok(s4.includes("הנפח התפעולי (Operational Volume) הוא ה-Flight Geography בתוספת Contingency Volume; סביבו, על הקרקע, נמצא אזור חיץ קרקעי (Ground Risk Buffer)"), s4);
  assert.ok(!s4.includes("בתוספת Contingency Volume ו-Ground Risk Buffer"), s4);
  assert.ok(s4.includes("המרווחים בטבלה מחושבים בנוסחאות מפושטות") && s4.includes("לשטח המבוקש בלבד"), "מגבלת השיטה היא חלק מתוכן סעיף 4 בקובץ");
  assert.ok(allText(sec(d, 7)).includes("SAIL")); assert.ok(!allText(sec(d, 5)).includes("מקור משני") && !all.includes("כלל ממקור משני"), "הערת המקור המשני (M1) אינה בקובץ — היא בכרטיס");
  const s10 = sec(d, 10); assert.ok(s10[0].text.includes("Comprehensive Safety Portfolio (Step #10)") && !s10[0].text.includes("נוסח בסיס")); assert.ok(!allText(s10).includes("OSO#08"), "הערת OSO#08 לבדיקת המבקש אינה בקובץ"); assert.equal(s10[1].t, "table"); assert.equal(s10[1].rows.length, 6);
  const s9 = sec(d, 9); assert.ok(s9[s9.length - 1].text.includes("17 יעדים") && s9[s9.length - 1].text.includes("OSO#23 ו-OSO#24"));
  assert.ok(ps.every(p => p.text.length < 3000));
});

test("docModel: OSO (17 שורות, רוחבי עמודות), OSO#04 \"לפי EASA:\" רק ב-SAIL IV–V, הערת OSO#05 ב-SAIL II, וכל יעד קיים", () => {
  const ioso = (sel) => { const m = same(sel), d = S.docModel(m), t = sec(d, 9).find(b => b.t === "table"); return { m, d, t }; };
  const iv = ioso({}); assert.equal(iv.m.sail, "IV"); assert.deepEqual(iv.t.head, ["יעד", "תיאור", "חוסן נדרש"]); assert.deepEqual(iv.t.w, [1200, 6000, 2100]); assert.equal(iv.t.rows.length, 17);
  assert.deepEqual(iv.t.rows.map(r => r[0]), REF.OSO.map(r => "OSO#" + String(r[0]).padStart(2, "0")));
  const r4 = iv.t.rows.find(r => r[0] === "OSO#04"); assert.equal(r4[2], "נמוך (Low)\nלפי EASA:\nבינוני (Medium)"); assert.equal(iv.t.rows.filter(r => r[2].includes("לפי EASA")).length, 1); assert.ok(allText(iv.d).includes("לפי EASA"));
  assert.ok(iv.t.rows.every(r => r.length === 3), "אין עמודת אסמכתא ריקה"); assert.ok(!allText(iv.d).includes("____") && !allText(iv.d).includes("אסמכתא של המפעיל"), "אין קו ריק לכתיבה");
  assert.ok(allText(iv.d).includes("האסמכתאות ליעדי הבטיחות מוחזקות אצל המפעיל ויוצגו לפי דרישת הרשות."), "משפט אחד מתחת לטבלה");
  const lv = (t, id) => t.rows.find(r => r[0] === "OSO#" + String(id).padStart(2, "0"))[2], RH = { NR: "לא נדרש", L: "נמוך (Low)", M: "בינוני (Medium)", H: "גבוה (High)" };
  assert.deepEqual(RH, S.ROBUST_HE); REF.OSO.forEach(([id, jarus, easa]) => assert.equal(lv(iv.t, id), RH[jarus[3]] + (easa && easa[3] !== jarus[3] ? "\nלפי EASA:\n" + RH[easa[3]] : ""), "OSO#" + id + " ב-SAIL IV"));
  const ii = ioso({ density: 1 }); assert.equal(ii.m.sail, "II"); assert.ok(!allText(ii.d).includes("לפי EASA")); assert.ok(ii.t.rows.find(r => r[0] === "OSO#05")[1].includes("הערה c"), "הערת OSO#05 ב-SAIL II"); assert.equal(lv(ii.t, 4), "לא נדרש");
  assert.ok(!iv.t.rows.find(r => r[0] === "OSO#05")[1].includes("הערה c"));
  const v = ioso({ density: 3, adjPop: Infinity, aircraft: [clone(T100)] }); assert.equal(v.m.sail, "V"); assert.equal(lv(v.t, 4).split("\n").length, 3); assert.ok(lv(v.t, 4).startsWith("בינוני (Medium)\nלפי EASA:\nגבוה (High)"));
  const vi = ioso({ density: 5 }); assert.equal(vi.m.sail, "VI"); assert.ok(!lv(vi.t, 4).includes("EASA"));
});

test("docModel: סעיף המרחב האווירי — מה נבדק ומה הונח (בלי הנחות שקטות), מקור הנתונים וחוסר שלמות", () => {
  const f = fullState(false), air = (ac, over) => { const a = S.autoDetect(f.res, scanOf(340), cfg, ac), sys = S.defaultSel(f.res, a, cfg); const dd = S.docModel(S.buildModel(f.res, { system: sys, pilot: sys, auto: a }, cfg, INFO)); const t6 = allText(sec(dd, 6)); assert.equal(t6.split("ממצאי בדיקת המרחב האווירי").length - 1, 1, "ממצאי הבדיקה — תוכן הערכת הסיכונים — בגוף סעיף 6, פעם אחת"); return t6; };
  const s0 = air(undefined); assert.ok(s0.includes("נבדקו") && s0.includes("• סביבת שדה תעופה (OpenStreetMap)") && s0.includes("• אזור עירוני (נגזר מהצפיפות)") && s0.includes("• גובה מעל 500 רגל AGL (מהבקשה)") && /לא נבדקו והונחו\n• מרחב מבוקר \(CTR\/TMA\)\n• Mode-S Veil\/TMZ\n• מרחב B\/C\/D בסביבת השדה\n• מרחב אטיפי או מופרד/.test(s0), s0);
  assert.ok(s0.includes(S.TEXT.airAssumption) && !s0.includes("מקור נתוני המרחב האווירי"));
  const s1 = air({ controlled: true, modeS: false, ctr: ["Herzliya CTR"], source: "AIP ישראל, AIRAC 2/26" }); assert.ok(/מקור נתוני המרחב האווירי\nAIP ישראל, AIRAC 2\/26/.test(s1) && /נבדקו\n[\s\S]*• מרחב מבוקר \(CTR\/TMA\)[\s\S]*• Mode-S Veil\/TMZ/.test(s1) && /לא נבדקו והונחו\n• מרחב אטיפי או מופרד(\n|$)/.test(s1) && !s1.includes(S.TEXT.airAssumption), s1);
  const s2 = air({ controlled: false, modeS: false, complete: false, gaps: ["גבולות צבאיים אינם זמינים"], source: "AIP" }); assert.ok(s2.includes("הנחות והגבלות בנתוני המרחב האווירי") && s2.includes("גבולות צבאיים אינם זמינים."), s2);
    const k = sec(S.docModel(same({})), 6).find(b => b.t === "kv"); assert.equal(k.rows[0][0], "Airspace Encounter Category (AEC)"); assert.equal(k.rows[0][1], "AEC 10 — פעילות עד 500 רגל AGL, מרחב לא מבוקר, מעל אזור כפרי (סביבת ייחוס)");
  assert.ok(k.rows.find(r => r[0] === "TMPR (Step #6)")[1].includes("הפעלה ב-VLOS") && k.rows.find(r => r[0] === "הפחתות אסטרטגיות (Step #5)")[1].includes("גם לא הפחתה בגין VLOS"));
  const rvb = mkRes(NO_AIRPORT, { vlos: false }), kb = sec(S.docModel(S.buildModel(rvb, stateFor(rvb), cfg, INFO)), 6).find(b => b.t === "kv"); assert.equal(kb.rows.find(r => r[0] === "TMPR (Step #6)")[1], "BVLOS: TMPR Low, חוסן Low");
});

test("docModel: הערכה חסומה — אזהרה בראש, \"לא נקבע\" בכל מקום, בלי SAIL/OSO/Containment, בלי הוראות ממשק", () => {
  const out = { name: "ענק", dim: 60, speed: 20, mtom: 900, listed: false };
  [[RTK, out], [out, RTK]].forEach(o => {
    const m = same({ aircraft: o.map(clone) }), d = S.docModel(m), all = allText(d);
    assert.ok(m.warnings.some(x => /ענק/.test(x)), "האזהרה קיימת במודל (ומוצגת בכרטיס שעל המסך)"); assert.ok(m.warnings.every(x => !all.includes(x)), "אין אזהרה בקובץ"); assert.ok(!d.blocks.some(b => /^אזהרה/.test(b.text || "")), "אין אזהרה בגוף המסמך"); assert.ok(all.includes("לא נקבע SAIL")); assert.ok(!/SAIL (I|II|III|IV|V|VI)(?![A-Za-z])/.test(all), "אין SAIL בנוהל חסום");
    assert.ok(!sec(d, 9).some(b => b.t === "table"), "אין טבלת OSO"); assert.ok(sec(d, 8).find(b => b.t === "kv").rows[2][1] === "לא נקבע"); assert.ok(!/יש להסיר|בכרטיס/.test(all));
    const t7 = sec(d, 7).find(b => b.t === "table"); assert.deepEqual(t7.rows.map(r => [r[0], r[3]]), [[RTK.name, "לא נקבע"], ["ענק", "מחוץ ל-SORA"]]);
    assert.ok(!NOTE_WORDS.test(all) && !all.includes("אזהרה — "), "בלי קטע הערות");
  });
  const nf = S.docModel(same({ density: 1, adjPop: Infinity, assembly: "over400k" })); assert.ok(allText(sec(nf, 8)).includes("מחוץ לטבלה (X)")); const mnf = same({ density: 1, adjPop: Infinity, assembly: "over400k" }); assert.ok(mnf.warnings.some(x => x.includes("(X)")), "אזהרת X במודל (מוצגת בכרטיס)");
  assert.ok(!nf.blocks.some(b => /^אזהרה/.test(b.text || "")) && mnf.warnings.every(x => !allText(nf).includes(x)), "אין אזהרה בגוף המסמך");
});

test("docModel: כלי טיס שאינו ברשימה, כמה כלי טיס, ערכי הפחתות וקטגוריות — שורות מדויקות", () => {
  const f = fullState(false), res = mkRes(undefined, { aircraft: [RTK.name, "כלי חדש"] }), auto = detect(res, scanOf(340)), sys = S.defaultSel(res, auto, cfg), pilot = clone(sys); Object.assign(pilot.aircraft.find(a => a.name === "כלי חדש"), { dim: 1.2, speed: 20, mtom: 5 });
  assert.deepEqual(S.diffSel(sys, pilot), []); const m = S.buildModel(res, { system: sys, pilot, auto }, cfg, INFO), d = S.docModel(m);
  const row = sec(d, 2).find(b => b.t === "table").rows.find(r => r[0].startsWith("כלי טיס — כלי חדש")); assert.ok(row[1].startsWith("1.2 מ׳ / 20 מ/ש׳ / 5 ק״ג") && row[2].includes("כפי שנמסר על ידי המפעיל"), row.join("|"));
  assert.equal(sec(d, 3)[0].text, S.TEXT.noChanges + ".");
  const t7 = sec(d, 7).find(b => b.t === "table"); assert.equal(t7.rows.length, 2); assert.ok(allText(sec(d, 8)).includes("כלי הטיס שקבע: "), "כמה כלי טיס ← טבלת Containment לפי כלי"); assert.equal(sec(d, 8).filter(b => b.t === "table").length, 1);
  const t5 = sec(d, 5).find(b => b.t === "table"); assert.equal(t5.rows.length, 2); assert.deepEqual(t5.rows[0].slice(0, 3), [RTK.name, "1.43 מ׳ / 23 מ/ש׳ / 9.2 ק״ג", "עד 3 מ׳ / 35 מ/ש׳"]);
  // הפחתות: טבלת אסמכתאות; תקרה; רצפה
  const mm = S.docModel(same({ m1a: "medium", m1b: "high", m1c: "low", m2: "medium" })), t = allText(sec(mm, 5));
  assert.ok(t.includes("(סך M1 הוגבל ל-3−)") && t.includes("M1(A) -2") && t.includes("M1(B) -2") && t.includes("M1(C) -1") && t.includes("M2 -1"), t); assert.ok(t.includes("נדרשת אסמכתא לכל אחת (Annex B)"));
  assert.ok(sec(mm, 5).filter(b => b.t === "table").some(b => b.head[0] === "הפחתה" && b.rows.length === 4));
  assert.ok(allText(sec(S.docModel(same({})), 5)).includes("המפעיל לא טוען להפחתות סיכון קרקע (M1/M2)")); assert.ok(!allText(sec(S.docModel(same({ m1a: "low" })), 5)).includes("הוגבל ל-3−"));
  const fl = allText(sec(S.docModel(same({ aircraft: [{ name: "גדול", dim: 15, speed: 100, mtom: 100, listed: false }], density: 1, m1a: "medium", m1b: "medium" })), 5)); assert.ok(fl.includes("(רצפת עמודה)"), fl);
  assert.ok(allText(sec(d, 5)).includes("(2) הפחתות M1 מצטברות עד 3−") && allText(sec(d, 5)).includes("(1) iGRC לפי Table 2") && allText(sec(d, 5)).includes("השוואה כוללת"));
});

test("docModel: דטרמיניסטי, אינו משנה את המודל, ומחרוזות עוינות במודל נשארות מחרוזות", () => {
  const { m } = docOf(true), before = JSON.stringify(m), a = JSON.stringify(S.docModel(m)), b = JSON.stringify(S.docModel(m)); assert.equal(a, b); assert.equal(JSON.stringify(m), before);
  const evil = "<script>alert(1)</script>\u202E\u2067 & \"x\" ]]>", f = fullState(true), m2 = S.buildModel(f.res, f.state, cfg, { site: evil, when: evil, purpose: evil, requester: evil, contacts: evil }); const d = S.docModel(m2);
  assert.ok(d.blocks.every(x => ["h", "p", "kv", "table", "list", "sub", "summary"].includes(x.t))); assert.ok(d.subtitle.includes("<script>"), "הסינון מתבצע ב-docx.js (sClean + escape), לא כאן");
  const d3 = S.docModel(S.buildModel(f.res, f.state, cfg, undefined)); assert.ok(d3.blocks.length > 20); assert.ok(!BAD_TEXT.test(allText(d3)));
});

/* ---------- Word ---------- */
const xmllint = x => { const f = path.join(fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), "sora-")), "d.xml"); fs.writeFileSync(f, x); const r = spawnSync("xmllint", ["--noout", f], { encoding: "utf8" }); fs.rmSync(path.dirname(f), { recursive: true, force: true }); return r.error ? null : r; };
const docxParts = async bytes => { const z = await JSZip.loadAsync(bytes), o = {}; for (const f of Object.keys(z.files).filter(n => !n.endsWith("/"))) o[f] = await z.file(f).async("string"); return o; };
const paras = xml => [...xml.matchAll(/<w:p>[\s\S]*?<\/w:p>/g)].map(m => [...m[0].matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>/g)].map(x => x[1]).join(""));
const unx = t => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const FORBIDDEN_BIDI = /[\u202B\u202D\u202E\u2066\u2067\u2068\u2069]/;   // LRE/PDF (202A/202C) מוסיף docx.js עצמו בזוגות מאוזנים; השאר אסורים
const balanced = t => { let dd = 0; for (const ch of t) { if (ch === "\u202A") dd++; else if (ch === "\u202C") { dd--; if (dd < 0) return false; } } return dd === 0; };

test("buildSora: קובץ docx תקין (כל החלקים), קלט עוין מוצפן, ללא תגיות גולמיות, הסעיפים והטבלאות במסמך", async () => {
  const evil = "<script>alert(1)</script> & \"x\" 'y' ]]>", f = fullState(true), m = S.buildModel(f.res, f.state, cfg, { site: evil, when: evil, purpose: evil, requester: evil, contacts: evil });
  const bytes = await D.buildSora(S.docModel(m), { creator: evil }), parts = await docxParts(bytes);
  assert.deepEqual(Object.keys(parts).sort(), ["[Content_Types].xml", "_rels/.rels", "docProps/core.xml", "word/_rels/document.xml.rels", "word/document.xml", "word/footer1.xml", "word/styles.xml"].sort(), "עיצוב שני: כולל תחתית עם מספור עמודים");
  const xml = parts["word/document.xml"]; assert.ok(!xml.includes("<script") && xml.includes("&lt;") && xml.includes("alert(1)") && xml.includes("&amp;"), "קלט עוין מוצפן (התווים < > & מוצפנים, אין תגית גולמית)"); assert.ok(!parts["docProps/core.xml"].includes("<script"));
  for (const [n, t] of Object.entries(parts)) { const r = xmllint(t); if (r) assert.equal(r.status, 0, n + "\n" + r.stderr); }
  assert.ok(xml.includes("<w:tbl>") && xml.includes("<w:bidiVisual/>")); assert.ok((xml.match(/<w:tbl>/g) || []).length >= 9, "טבלאות: סעיפים 2, 3, 4, 5, 7, 8, 9, 10 ועוד");
  const text = paras(xml).map(unx).join("\n").replace(/[\u200F\u202A\u202C]/g, "");
  ["נוהל סיכונים", "תיאור הפעילות (ConOps)", "שלב 1", "ערכי ההערכה והבסיס שלהם", "ערכים שנקבעו על ידי המפעיל", "OSO#01", "OSO#24", "Flight Geography", "הצהרת אחריות שאושרה על ידי המפעיל", cfg.sora.override_declaration.text, "05.01.2027 10:30", S.TEXT.docBasis].forEach(t => assert.ok(text.includes(t), t));
  assert.ok(!/undefined|NaN|\[object/.test(text)); assert.ok(!NOTE_WORDS.test(text) && !text.includes(S.VERIFY), "בקובץ ה-Word אין הערות למבקש או תזכורת למחיקה");
  assert.ok(/<w:keepNext\/>/.test(xml), "כותרות וכיתובי טבלה צמודים לתוכן");
  await assert.rejects(() => D.buildSora(null), /חסר מודל/); await assert.rejects(() => D.buildSora({ title: "x" }), /חסר מודל/); await assert.rejects(() => D.buildSora({ blocks: "x" }), /חסר מודל/);
});

test("buildSora: תווי כיווניות (U+202A–U+202E, U+2066–U+2069) מהקלט מוסרים; זוגות LRE/PDF שנוספים ע״י docx.js מאוזנים", async () => {
  const all = ["\u202A", "\u202B", "\u202C", "\u202D", "\u202E", "\u2066", "\u2067", "\u2068", "\u2069"], evil = "א" + all.map((c, i) => "B" + i + c).join("") + "ב";
  const d = { title: evil, subtitle: evil, blocks: [{ t: "h", text: evil }, { t: "p", text: evil }, { t: "list", items: [evil] }, { t: "kv", rows: [[evil, evil]] }, { t: "table", head: [evil, "y"], rows: [[evil, "x"]] }] };
  const parts = await docxParts(await D.buildSora(d, { creator: evil })); let n = 0;
  for (const [name, t] of Object.entries(parts)) { assert.ok(!FORBIDDEN_BIDI.test(t), name + ": תו כיווניות אסור"); }
  for (const p of paras(parts["word/document.xml"])) { assert.ok(balanced(p), "LRE/PDF לא מאוזנים: " + JSON.stringify(p)); n++; }
  assert.ok(n > 8); const text = paras(parts["word/document.xml"]).join("\n").replace(/[\u200F\u202A\u202C]/g, ""); [0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(i => assert.ok(text.includes("B" + i), "הטקסט הגלוי נשמר: B" + i));
  const core = parts["docProps/core.xml"]; assert.ok(!/[\u202A-\u202E\u2066-\u2069]/.test(core), "גם המטא-דאטה נקי");
  // תווי שליטה
  const ctl = await docxParts(await D.buildSora({ title: "a\u0000b\u0001c\u000Bd\u000Ce\u001Ff\u007Fg", blocks: [{ t: "p", text: "x\u0000y\u000Bz\tw" }] })); assert.ok(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(ctl["word/document.xml"]) && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(ctl["docProps/core.xml"]));
  assert.ok(paras(ctl["word/document.xml"]).join("").includes("abcdefg"));
});

test("buildSora: ריצות כיווניות — כל גוש לטיני עטוף LRE…PDF+RLM, סוגר פותח עובר לגוש שסוגר אותו, סוגר שנסגר בעברית נשאר, ללא ריצות ריקות", async () => {
  const show = t => t.replace(/\u202A/g, "<LRE>").replace(/\u202C/g, "<PDF>").replace(/\u200F/g, "<RLM>");
  const d = { title: "t", blocks: [
    { t: "p", text: "תיאור הפעילות (ConOps) — Step #1" },
    { t: "p", text: "(ConOps) — Step #1" },
    { t: "p", text: "נבדק מול OpenStreetMap (שדות תעופה) ו-(LLU) וכן 7(1)." },
    { t: "p", text: "ושדה (1) נוסף" },
    { t: "p", text: "OSO#04 — ניסוח" },
    { t: "p", text: "פריט (1) 2) הלאה" }] };
  const xml = (await docxParts(await D.buildSora(d)))["word/document.xml"];
  const runs = p => [...p.matchAll(/<w:t(?: [^>]*)?>([\s\S]*?)<\/w:t>/g)].map(x => show(unx(x[1])));
  const ps = [...xml.matchAll(/<w:p>[\s\S]*?<\/w:p>/g)].map(m => runs(m[0])).filter(r => r.length);
  const body = ps.slice(1);   // הפסקה הראשונה היא הכותרת הראשית "t"
  assert.deepEqual(body[0], ["תיאור הפעילות ", "<LRE>(ConOps) — Step #1<PDF><RLM>"], "סוגר פותח עובר אל הגוש הלטיני שסוגר אותו");
  assert.deepEqual(body[1], ["<LRE>(ConOps) — Step #1<PDF><RLM>"], "פסקה שמתחילה ב-( : בלי ריצה ריקה");
  assert.deepEqual(body[2], ["נבדק מול ", "<LRE>OpenStreetMap<PDF><RLM>", " (שדות תעופה) ו-(", "<LRE>LLU<PDF><RLM>", ") וכן ", "7(1)."], "סוגר שנסגר בעברית נשאר בעברית; סוגר שנפתח בעברית ונסגר אחרי גוש לטיני שלא פתח אותו נשאר בעברית");
  assert.deepEqual(body[3], ["ושדה (", "1) ", "נוסף"], "ריצת ספרות בלבד אינה עטופה ואינה מושכת סוגר");
  assert.deepEqual(body[4], ["<LRE>OSO#04<PDF><RLM>", " — ניסוח"]);
  assert.deepEqual(body[5], ["פריט (", "1) 2) ", "הלאה"], "ריצת ספרות בלבד אינה מושכת סוגר גם כשיש בה סוגר סוגר");
  for (const r of ps) for (const t of r) assert.ok(t !== "", "אין ריצה ריקה");
});

test("buildSora: תאים עם \\n / \\r\\n / \\r ו-U+2028 — שורות נפרדות, בלי \\r גולמי; מחרוזות ארוכות נחתכות; שורות ריקות ותאים ריקים", async () => {
  const d = { title: "כותרת", subtitle: "", blocks: [{ t: "kv", rows: [["a\r\nb", "x\r\ny\rz\u2028w\u0085v"]] }, { t: "table", head: ["h1\r\nh2", "k"], rows: [["1\r\n2", "3\n\n4"]] }, { t: "p", text: "p1\r\np2" }, { t: "table", head: ["x", "y"], rows: [["", ""], ["1\n2", "3"]] }, { t: "table", head: ["x"], rows: [] }, { t: "h", text: "" }, { t: "list", items: [] }, { t: "kv", rows: [] }] };
  const parts = await docxParts(await D.buildSora(d)), xml = parts["word/document.xml"]; assert.ok(!/[\r\u2028\u0085]/.test(xml), "אין CR / LS / NEL גולמיים");
  const r = xmllint(xml); if (r) assert.equal(r.status, 0, r.stderr);
  const ps = paras(xml).map(t => t.replace(/[\u200F\u202A\u202C]/g, ""));
  ["a", "b", "x", "y", "z", "w", "v", "h1 h2", "1", "2", "p1 p2"].forEach(t => assert.ok(ps.includes(t), "פסקה נפרדת: " + t));
  assert.equal(ps.filter(t => t === "").length >= 1, true, "שורה ריקה (\\n\\n) ← פסקה ריקה");
  const widths = [...xml.matchAll(/<w:tblW w:w="(\d+)"/g)].map(x => +x[1]); assert.ok(widths.length >= 4); widths.forEach(w => assert.equal(w, 11906 - 2000));
  for (const t of xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) || []) assert.ok(/<w:tr[ >]/.test(t), "טבלה ריקה");
  const long = await docxParts(await D.buildSora({ title: "t", blocks: [{ t: "p", text: "x".repeat(5000) }, { t: "table", head: ["h"], rows: [["y".repeat(5000)]] }] })), lt = paras(long["word/document.xml"]).join("\n");
  assert.equal((lt.match(/x/g) || []).length, 3000); assert.equal((lt.match(/y/g) || []).length, 3000);
});

test("buildSora: מסמך חסום / ללא שינויים / עם שינויים — כולם XML תקין עם רוחבי עמודות שמסתכמים לרוחב הדף", async () => {
  const out = { name: "ענק", dim: 60, speed: 20, mtom: 900, listed: false }, f = fullState(false);
  const models = [docOf(true).d, docOf(false).d, S.docModel(same({ aircraft: [clone(RTK), out] })), S.docModel(same({ density: 1, adjPop: Infinity, assembly: "over400k" }))];
  for (const d of models) { const xml = (await docxParts(await D.buildSora(d)))["word/document.xml"], r = xmllint(xml); if (r) assert.equal(r.status, 0, r.stderr); [...xml.matchAll(/<w:tblGrid>([\s\S]*?)<\/w:tblGrid>/g)].forEach(g => assert.equal([...g[1].matchAll(/w:w="(\d+)"/g)].reduce((s, x) => s + +x[1], 0), 11906 - 2000, "סכום עמודות הרשת")); }
});

test("Word מומר בהצלחה ל-PDF (LibreOffice), אם זמין (SORA_NO_PDF=1 מדלג)", async () => {
  if (process.env.SORA_NO_PDF) return;
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), "sora-pdf-"));
  try {
    fs.writeFileSync(path.join(dir, "s.docx"), await D.buildSora(docOf(true).d));
    const r = spawnSync("soffice", ["-env:UserInstallation=file://" + path.join(dir, "profile"), "--headless", "--convert-to", "pdf", "--outdir", dir, path.join(dir, "s.docx")], { encoding: "utf8", timeout: 170000 });
    if (r.error || !fs.existsSync(path.join(dir, "s.pdf"))) return;   // סביבה בלי LibreOffice
    assert.ok(fs.statSync(path.join(dir, "s.pdf")).size > 5000);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/* ---------- ניתוח אמיתי, ניתוק מהרשת, חוסן ---------- */
test("חיבור לניתוח אמיתי (C.analyze): סריקה מפוברקת ← autoDetect ← defaultSel ← מודל ← Word, מעגל ונתיב", async () => {
  const zones = J("members-k38p/data/zones.json"); zones.rules09 = J("members-k38p/data/pmt-b09-rules.json");
  const snap = J("members-k38p/requests/selftest/notam-data.snap.json"), fx = n => J("members-k38p/requests/selftest/yarkon/" + n + ".json");
  const data = { zones, inpa: J("members-k38p/data/inpa-zones.json"), agri: J("members-k38p/data/agri-airstrips.json"), notams: snap.notams, notamFetchedIso: snap.fetched_iso, near: fx("near"), far: fx("far"), ext: fx("ext") };
  const meta = J("members-k38p/requests/selftest/yarkon/meta.json"), now = new Date(exp.now);
  const inp = Object.assign({}, exp.input, { lat: meta.lat, lon: meta.lon, radius: 200, purpose: cfg.purposes[0], aircraft: [cfg.aircraft[0]], vlos: true, siteName: "בדיקה", requesterName: "בודק", requesterPhone: "050-0000000", requesterOrg: "חברה", contacts: [{ name: "א", phone: "050-0000001" }] });
  const res = C.analyze(inp, data, cfg, now);
  const q = S.buildScanQueries(res, cfg); assert.ok(q.buildings.includes("around:200," + meta.lat.toFixed(6) + "," + meta.lon.toFixed(6)));
  const scan = S.parseScan(scanJs(120, [pnodeAt("village", "כפר", meta.lat + 0.02, meta.lon)], []), cfg), auto = S.autoDetect(res, scan, cfg, null);
  assert.equal(auto.complete, true, JSON.stringify(auto.problems)); assert.ok(auto.density.row >= 2 && auto.density.row <= 5); assert.ok(Array.isArray(res.airfields));
  const sys = S.defaultSel(res, auto, cfg); assert.deepEqual(S.validateSel(sys), []); assert.equal(sys.aircraft[0].name, cfg.aircraft[0]);
  const m = S.buildModel(res, { system: sys, pilot: sys, auto }, cfg, { site: "בדיקה" }); assert.ok(m.area.text.includes("עיגול") && m.area.text.includes("200")); assert.equal(m.blocked, false);
  assert.ok(!BAD_TEXT.test(allText(S.docModel(m)))); await D.buildSora(S.docModel(m));
  const rres = Object.assign({}, res, { R: 50, area: { kind: "route", pts: [[32, 34], [32.01, 34.01]], halfWidth: 50, lengthM: 1500 } });
  const rauto = S.autoDetect(rres, S.parseScan(scanJs(40, [], []), cfg), cfg, null); assert.equal(rauto.complete, true, JSON.stringify(rauto.problems)); const rsys = S.defaultSel(rres, rauto, cfg);
  assert.ok(S.buildModel(rres, { system: rsys, pilot: rsys, auto: rauto }, cfg, {}).area.text.includes("נתיב באורך 1.50"));
  assert.ok(S.buildScanQueries(rres, cfg).buildings.includes("around:50,32.000000,34.000000,32.010000,34.010000"));
});

test("חוסן: זיהוי אוטומטי וניתוח סריקה על קלט אקראי/פגום — בלי זריקות, בלי NaN, ודטרמיניסטי; הקלט אינו משתנה", () => {
  let seed = 12345; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const junk = [null, undefined, "x", "", 0, -1, 1e308, NaN, Infinity, [], {}, [1, 2], { a: 1 }, true, "constructor", "__proto__", { type: "node" }, { elements: null }, { elements: [{}] }, "\u202E"];
  let K = 1; const mutate = x => { if (Array.isArray(x)) { x.forEach((v, i) => { if (rnd() < 0.15 * K) x[i] = junk[Math.floor(rnd() * junk.length)]; else mutate(v); }); } else if (x && typeof x === "object") { Object.keys(x).forEach(k => { const r = rnd(); if (r < 0.12 * K) x[k] = junk[Math.floor(rnd() * junk.length)]; else if (r < 0.16 * K) delete x[k]; else mutate(x[k]); }); } return x; };
  const good = () => scanJs(340, [pnode("city", "א", 100), pnode("village", "ב", 3000, { population: "900" })], [venue("stadium", "ג")]);
  let complete = 0, incomplete = 0;
  for (let i = 0; i < 400; i++) {
    K = i % 3 === 0 ? 1 : i % 3 === 1 ? 0.15 : 0.04; const raw = mutate(good()), before = JSON.stringify(raw); let s;
    assert.doesNotThrow(() => { s = S.parseScan(raw, cfg); }, "parseScan " + i); assert.equal(JSON.stringify(raw), before, "parseScan אינו משנה קלט");
    assert.equal(typeof s.complete, "boolean"); assert.ok(Array.isArray(s.problems)); assert.equal(s.complete, s.problems.length === 0);
    let a; assert.doesNotThrow(() => { a = S.autoDetect(mkRes(), s, cfg, mutate({ controlled: false, modeS: false, ctr: [], source: "AIP" })); }, "autoDetect " + i);
    assert.equal(typeof a.complete, "boolean"); assert.ok(!BAD_TEXT.test(strings(a).join("\n")), strings(a).join("\n").slice(0, 300));
    if (s.complete) { complete++; assert.equal(a.complete, true); assert.ok([2, 3, 4, 5].includes(a.density.row) && [2, 3, 4, 5].includes(a.adjacent.row) && a.adjacent.row >= a.density.row); assert.ok(["under40k", "40k_400k"].includes(a.assembly.key)); assert.deepEqual(S.validateSel(S.defaultSel(mkRes(), a, cfg)), []); } else { incomplete++; assert.equal(a.complete, false); assert.equal(a.density.row, null); }
  }
  assert.ok(complete > 20 && incomplete > 20, "הפיזור כולל תשובות תקינות ופגומות: " + complete + "/" + incomplete);
  [null, undefined, 5, "x", [], {}, { inp: {} }, { inp: { lat: 1e9, lon: 0, radius: 1e12, heightM: 1e12 } }, { inp: { lat: 32, lon: 34, radius: 1e-9, heightM: 1e-9 }, R: 1e-9, airfields: [] }, { inp: { lat: 32, lon: 34, radius: 200, heightM: 80 }, R: 200, airfields: [{ d: 1e308, type: "aerodrome" }] }].forEach((r, i) => {
    assert.doesNotThrow(() => S.autoDetect(r, scanOf(5), cfg, undefined), "res " + i); assert.doesNotThrow(() => S.autoDetect(r, null, undefined, 5), "res " + i); assert.doesNotThrow(() => { try { S.buildScanQueries(r, cfg); } catch (e) { assert.ok(/נתוני אזור הפעילות/.test(e.message)); } }, "queries " + i);
  });
  const big = S.autoDetect(mkRes(NO_AIRPORT, { heightM: 1e12 }), scanOf(4999999), cfg); assert.equal(big.complete, true); assert.equal(big.density.row, 5); assert.equal(big.air.above500ft, true);
  assert.ok(!BAD_TEXT.test(strings(big).join("\n")));
  // קבועים/הקפאה: הפעלה על קלט קפוא עמוק אינה זורקת ואינה משנה
  const deep = o => { Object.freeze(o); Object.values(o).forEach(v => { if (v && typeof v === "object" && !Object.isFrozen(v)) deep(v); }); return o; };
  const fr = deep(fullState(true)), cf = deep(clone(cfg)); assert.doesNotThrow(() => S.docModel(S.buildModel(fr.res, fr.state, cf, deep(clone(INFO)))));
  assert.doesNotThrow(() => S.autoDetect(fr.res, deep(scanOf(340)), cf, deep({ controlled: true, modeS: false, ctr: ["x"], source: "AIP" })));
});

/* ======================================================================================================================================================
   סבב תיקונים אחרי אימות: כל בדיקה כאן נכשלת על מוטנט מסוים (מצוין בכותרת / בהערה "מוטנט:"). הבדיקות ניזונות מ-stateFor — מצב תקין שבו system = defaultSel(res, auto, cfg)
   ====================================================================================================================================================== */
const UA = (name, dim, speed, mtom) => ({ name, dim, speed, mtom, listed: false });
const secText = (d, n) => allText(sec(d, n));
const planFixture = (res, over, o) => { o = o || {}; const f = stateFor(res, over, { declaration: DECL() }, o.cfg, o.ac); const m = S.buildModel(res, f, o.cfg || cfg, o.info || INFO); return { f, m, d: S.docModel(m) }; };

test("buildModel: Containment נלקח מכלי הטיס המחמיר ולא מהמכריע — צי a (0.5 מ׳, 1 ק״ג) + f (5 מ׳, 0.2 ק״ג, UA קל), בכל סדר (מוטנט: worst = gov)", () => {
  const a = UA("a", 0.5, 20, 1), f = UA("f", 5, 20, 0.2);
  perm([a, f]).forEach(fleet => {
    const res = mkRes(NO_AIRPORT, { aircraft: fleet.map(x => x.name) }), { m, d } = planFixture(res, { aircraft: fleet, density: 0, adjPop: 50, assembly: "40k_400k" });
    assert.equal(m.air.effective, "b", "ARC b"); assert.equal(m.blocked, false);
    const ua = n => m.uas.find(u => u.name === n);
    assert.deepEqual([ua("a").col, ua("a").final, ua("a").sail, ua("a").cont.key, ua("a").cont.level], [0, 1, "II", "t8", "M"], "a: טבלה 8, SAIL II, אסיפה 40k–400k ← M");
    assert.deepEqual([ua("f").col, ua("f").final, ua("f").sail, ua("f").cont.key, ua("f").cont.level], [2, 1, "II", "u250", "L"], "f: UA קל ← L");
    assert.equal(m.governing, "f", "המכריע: GRC זהה, עמודה גדולה יותר ← f"); assert.equal(m.sail, "II");
    assert.deepEqual([m.cont.level, m.cont.aircraft, m.cont.key], ["M", "a", "t8"], "ה-Containment הנדרש הוא של a (המחמיר), לא של המכריע f");
    assert.ok(m.cont.table.includes("Table 8"));
    const t8 = secText(d, 8), t11 = secText(d, 11);
    assert.ok(t8.includes("כלי הטיס שקבע: a"), "סעיף 8 מציין שהמחמיר הוא a"); assert.ok(t8.includes("חוסן " + S.ROBUST_HE.M));
    assert.ok(t11.includes("Containment נדרש (המחמיר): " + S.ROBUST_HE.M), "סעיף 11 — M");
    const tb = sec(d, 8).find(b => b.t === "table"); assert.deepEqual(tb.rows, [["a", "II", S.ROBUST_HE.M], ["f", "II", S.ROBUST_HE.L]]);
  });
});

test("buildModel: מהירות מרבית של צי מעורב (המהיר אינו אחרון לפי שם) — רדיוס אזור סמוך, נפח תפעולי ובסיס ה-CV במסמך (מוטנט: מהירות הכלי האחרון, ב-buildModel ובנפרד ב-docModel)", () => {
  const fast = UA("a-fast", 2, 60, 20), slow = UA("z-slow", 2, 10, 20);
  perm([fast, slow]).forEach(fleet => {
    const res = mkRes(NO_AIRPORT, { aircraft: fleet.map(x => x.name) }), { m, d } = planFixture(res, { aircraft: fleet });
    assert.equal(m.adjKm, 10.8, "60 מ/ש׳ × 180 ש׳ = 10.8 ק״מ"); assert.deepEqual([m.vol.fg, m.vol.cv, m.vol.grb, m.vol.total], [3, 272, 242, 517], "CV = (60 + 8) × 4 = 272");
    assert.ok(secText(d, 8).includes("10.8 ק״מ מהנפח התפעולי"), "סעיף 8"); assert.ok(secText(d, 11).includes("אזור סמוך: 10.8 ק״מ"), "סעיף 11");
    const cvRow = sec(d, 4).find(b => b.t === "table").rows[1]; assert.deepEqual(cvRow, ["Contingency Volume (CV)", "272", "(מהירות מרבית + רוח) × זמן תגובה: (60 + 8) × 4 שנ׳"]);
  });
  // כלי הטיס המהיר ראשון בשם ואחרון בשם — אותה תוצאה (המיון לפי שם אינו משנה את המקסימום)
  const res2 = mkRes(NO_AIRPORT, { aircraft: ["m1", "m2", "m3"] }), mm = planFixture(res2, { aircraft: [UA("m1", 2, 30, 20), UA("m2", 2, 55, 20), UA("m3", 2, 12, 20)] }).m;
  assert.equal(mm.adjKm, 9.9, "55 × 0.18 = 9.9"); assert.equal(mm.vol.cv, (55 + 8) * 4);
});

test("autoDetect: רדיוס האזור הסמוך נקבע לפי המהירות המרבית של הצי (לא המזערית) — שני כלי טיס מהרשימה, 60 ו-10 מ/ש׳ (מוטנט: Math.min ב-fleetSpeed)", () => {
  const c = cfgWith(x => { x.sora.aircraft["A-fast"] = { dim: 2, speed: 60, mtom: 20 }; x.sora.aircraft["Z-slow"] = { dim: 2, speed: 10, mtom: 20 }; });
  perm(["A-fast", "Z-slow"]).forEach(names => {
    const res = mkRes(NO_AIRPORT, { aircraft: names }), d = detect(res, scanOf(0, [pnode("town", "ע", 9000)], [], c), c, AIRFREE);
    assert.equal(d.adjacent.adjKm, 10.8); assert.equal(d.adjacent.row, 4, "עיירה במרחק 9 ק״מ (בתוך 10.8)"); assert.equal(d.facts.adjKm, 10.8);
    const m = S.buildModel(res, stateFor(res, {}, null, c), c, {}); assert.equal(m.adjKm, 10.8); assert.equal(m.adjCoverage, null, "הסריקה כיסתה בדיוק את הרדיוס הנדרש");
  });
});

const NOTE5 = "הסבר: (1) iGRC לפי Table 2 — העמודה היא הראשונה משמאל שמתאימה גם למימד וגם למהירות (ערכי העמודה הם מרביים, והשוואה כוללת). (2) הפחתות M1 מצטברות עד 3− ואינן מורידות את ה-GRC מתחת לערך ״שטח מבוקר״ בעמודה; M2 חלה אחריהן. (3) מסה עד 250 גרם ועד 25 מ/ש׳ — iGRC 1 (פרט להתקהלויות).";
const kvOf = (d, n) => { const b = sec(d, n).find(x => x.t === "kv"); assert.ok(b, "אין kv בסעיף " + n); return b.rows; };
const tablesOk = d => d.blocks.filter(b => b.t === "table").forEach(b => { assert.equal(b.w.length, b.head.length, "w ו-head באותו אורך: " + b.head.join("|")); b.w.forEach(w => assert.ok(Number.isInteger(w) && w > 0)); b.rows.forEach(r => assert.equal(r.length, b.head.length)); });

test("docModel סעיף 1: טבלת ה-kv כולה מול מילולי — VLOS (מעגל) ו-BVLOS (נתיב), כולל גובה ברגל, אזור, מבקש, מהות, כלי טיס; מידע חסר ← ריק (מוטנטים: doc-vlos-label, doc-site, doc-requester, doc-purpose, doc-height-ft)", () => {
  const v = docOf(false).d;
  assert.deepEqual(kvOf(v, 1), [["אתר / אזור", "אתר בדיקה"], ["אזור הפעילות (Flight Geography)", "עיגול ברדיוס 200 מ׳ סביב נקודת מרכז"], ["גובה טיסה מרבי (AGL)", "80 מ׳ (262.5 רגל)"], ["מועד הפעילות", "05.01.2027 09:00–11:00"], ["סוג הפעלה", "VLOS — בטווח ראייה של הטייס"], ["מהות הפעילות", "צילום אווירי"], ["כלי טיס", "DJI Matrice 350 RTK"], ["מבקש / מפעיל", "בודק בדיקה"], ["אנשי קשר בשטח", "א׳ 050-0000001"]]);
  // BVLOS + נתיב + שני כלי טיס + בדיוק 500 רגל (152.4 מ׳ אינו "מעל 500 רגל")
  const pts = [[32.1, 34.8], [32.1, 34.85], [32.15, 34.85]], rt = mkRes({ R: 100, area: { kind: "route", pts, halfWidth: 100, lengthM: 10255 }, airfields: [] }, { heightM: 152.4, vlos: false, aircraft: [RTK.name, PRO.name] });
  const b = planFixture(rt, {}).d;
  assert.deepEqual(kvOf(b, 1), [["אתר / אזור", "אתר בדיקה"], ["אזור הפעילות (Flight Geography)", "נתיב באורך 10.26 ק״מ, 3 נקודות, רוחב 100 מ׳ מכל צד של הציר"], ["גובה טיסה מרבי (AGL)", "152 מ׳ (500 רגל)"], ["מועד הפעילות", "05.01.2027 09:00–11:00"], ["סוג הפעלה", "BVLOS — מעבר לטווח ראייה"], ["מהות הפעילות", "צילום אווירי"], ["כלי טיס", "DJI Matrice 350 RTK; DJI Mavic 4 Pro"], ["מבקש / מפעיל", "בודק בדיקה"], ["אנשי קשר בשטח", "א׳ 050-0000001"]]);
  // גובה ברגל: 100 מ׳ = 328.1, 30.48 מ׳ = 100 רגל, 10.4 מ׳ ← עיגול מטרים 10, רגל 34.1
  [[100, "100 מ׳ (328.1 רגל)"], [30.48, "30 מ׳ (100 רגל)"], [10.4, "10 מ׳ (34.1 רגל)"], [152.5, "153 מ׳ (500.3 רגל)"]].forEach(([h, want]) => assert.equal(kvOf(planFixture(mkRes(NO_AIRPORT, { heightM: h }), {}).d, 1)[2][1], want, "גובה " + h));
  // בלי info: שורות ריקות (לא undefined)
  const e = planFixture(mkRes(NO_AIRPORT), {}, { info: {} }).d, er = kvOf(e, 1);
  assert.deepEqual([er[0][1], er[3][1], er[5][1], er[7][1], er[8][1]], ["", "", "", "", ""]);
  assert.equal(e.subtitle, "");
  [v, b, e].forEach(tablesOk);
});

test("docModel: סעיפים 4–8 ו-11 מול מילולי — בסיס CV, הערת UA קל, הכלי המכריע, GRC סופי בסיכום, שדות תעופה (עד 5, מרחק מקצה האזור), רוחבי עמודות (מוטנטים: doc-governing, doc-vol-basis-cv, doc-sec11-final, afl-dist, afl-limit, doc-light-note, w-sail-del)", () => {
  const pts = [[32.1, 34.8], [32.1, 34.85], [32.15, 34.85]], afs = [{ name: "שדה א", type: "aerodrome", d: 6000 }, { name: "", icao: "LLBG", type: "aerodrome", d: 5000 }, { type: "heliport", d: 1500 }, { name: "קרוב מהקצה", type: "aerodrome", d: 60 }, { name: "חמישי", type: "heliport", d: 9000.6 }, { name: "שישי", type: "aerodrome", d: 7000 }, { name: "שביעי", type: "aerodrome", d: 8000 }];
  const rt = mkRes({ R: 100, area: { kind: "route", pts, halfWidth: 100, lengthM: 10255 }, airfields: afs }, { heightM: 152.4, vlos: false, aircraft: [RTK.name, PRO.name] });
  const { m, d } = planFixture(rt, {});
  assert.deepEqual(m.airfields.map(a => [a.name, a.d]), [["שדה א", 5900], ["LLBG", 4900], ["", 1400], ["קרוב מהקצה", 0], ["חמישי", 8901]], "5 הראשונים, מרחק מקצה האזור (d − R), לא שלילי; שם ← icao");
  const s6 = sec(d, 6), afRow = s6.filter(b => b.t === "kv").reduce((a, b) => a.concat(b.rows), []).find(r => r[0].startsWith("שדות ומנחתים בקרבת האזור"));
  assert.equal(afRow[0], "שדות ומנחתים בקרבת האזור (OpenStreetMap; מרחק מקצה האזור)"); assert.equal(afRow[1], "• שדה א — 5.9 ק״מ\n• LLBG — 4.9 ק״מ\n• ללא שם — 1.4 ק״מ\n• קרוב מהקצה — 0.0 ק״מ\n• חמישי — 8.9 ק״מ", "שורה לכל שדה, מרחק בק״מ מקצה האזור");
  assert.ok(!allText(d).includes("שישי") && !allText(d).includes("שביעי"), "רק 5 שדות מודפסים");
  // סעיף 7: טבלת SAIL ורוחבי עמודות; הכלי המכריע
  const s7 = sec(d, 7), t7 = s7.find(b => b.t === "table");
  assert.deepEqual(t7.head, ["כלי טיס", "GRC סופי", "ARC שיורי", "SAIL"]); assert.deepEqual(t7.w, [4300, 1500, 1700, 1800]);
  assert.deepEqual(t7.rows, [["DJI Matrice 350 RTK", "4", "C", "IV"], ["DJI Mavic 4 Pro", "3", "C", "IV"]], "SAIL זהה (IV) — GRC סופי שונה לכל כלי");
  assert.equal(s7[s7.length - 1].text, "ה-SAIL המכריע (הגבוה מבין כלי הטיס): SAIL IV — כלי הטיס: DJI Matrice 350 RTK. יעדי הבטיחות (OSO) וה-Containment נקבעים לפיו.");
  assert.equal(m.governing, "DJI Matrice 350 RTK", "SAIL שווה ← GRC סופי גבוה יותר (4 מול 3)"); assert.equal(m.finalMax, 4);
  // סעיף 4: בסיס ה-CV (המהירות המרבית 25 מ/ש׳ של PRO — לא של הכלי המכריע) ורוחבי עמודות
  const t4 = sec(d, 4).find(b => b.t === "table"); assert.deepEqual(t4.w, [4200, 1800, 3300]);
  assert.deepEqual(t4.rows[1], ["Contingency Volume (CV)", String(m.vol.cv), "(מהירות מרבית + רוח) × זמן תגובה: (25 + 8) × 4 שנ׳"]); assert.equal(m.vol.cv, 132); assert.equal(m.adjKm, 5, "25 מ/ש׳ × 0.18 = 4.5 ← מינימום 5");
  assert.deepEqual(t4.rows.map(r => r[1]), ["3", "132", "152", "287"], "FG + CV + GRB = סה״כ"); assert.equal(3 + 132 + 152, 287);
  // סעיף 5: הערת UA קל; סעיף 11 — GRC סופי = המרבי (4), לא של הכלי האחרון (3)
  const n5 = sec(d, 5).filter(b => b.t === "p").map(b => b.text); assert.ok(n5.includes(NOTE5), "הערות סעיף 5 מילולית");
  assert.equal(sec(d, 11).find(b => b.t === "list").items[2], "GRC סופי (הגבוה מבין כלי הטיס): 4; ARC שיורי: C; SAIL IV.");
  assert.deepEqual(sec(d, 11).find(b => b.t === "list").items, ["אזור הפעילות: נתיב באורך 10.26 ק״מ, 3 נקודות, רוחב 100 מ׳ מכל צד של הציר; גובה מרבי 152 מ׳ AGL; BVLOS.", "צפיפות אוכלוסין: " + m.density.he + ".", "GRC סופי (הגבוה מבין כלי הטיס): 4; ARC שיורי: C; SAIL IV.", "Containment נדרש (המחמיר): נמוך (Low); אזור סמוך: 5 ק״מ."]);
  tablesOk(d);
  // VLOS עם כלי יחיד: אותה בדיקה על המקרה הפשוט (GRC סופי 7 — של הכלי היחיד)
  const v = docOf(false); assert.equal(sec(v.d, 11).find(b => b.t === "list").items[2], "GRC סופי (הגבוה מבין כלי הטיס): 7; ARC שיורי: D; SAIL VI."); assert.equal(sec(v.d, 7).slice(-1)[0].text, "ה-SAIL המכריע (הגבוה מבין כלי הטיס): SAIL VI — כלי הטיס: DJI Matrice 350 RTK. יעדי הבטיחות (OSO) וה-Containment נקבעים לפיו.");
  assert.equal(sec(v.d, 6).filter(b => b.t === "kv").reduce((a, b) => a.concat(b.rows), []).find(r => r[0].startsWith("שדות ומנחתים"))[1], "• הרצליה — 2.3 ק״מ");
});

test("autoDetect: מפתח assume_controlled חסר / לא-בוליאני + airCheck חסר או בצורה לא תקינה ← מרחב מבוקר ו-Mode-S מונחים (שמרני) עם הערה; רק false מפורש מכבה את ההנחה (מוטנט: assume = cfg.assume_controlled === true)", () => {
  const res = mkRes(NO_AIRPORT), noKey = cfgWith(c => { delete c.sora.assume_controlled; });
  const bad = ["x", 5, true, [], [{ controlled: false }], { controlled: "no" }, { controlled: false, modeS: 0 }, { controlled: false, ctr: "CTR" }, { controlled: false, modeSRef: 5 }, { controlled: false, modeSRef: {} }, { controlled: false, lowerFtAgl: -1 }];
  [undefined, null].concat(bad).forEach((ac, i) => {
    const d = detect(res, scanOf(5), noKey, ac), x = d.air, lab = "airCheck " + i + ": " + JSON.stringify(ac);
    assert.deepEqual([x.controlled, x.modeS, x.airCheckUsed, x.source], [true, true, false, null], lab); assert.ok(x.assumed.includes("controlled") && x.assumed.includes("modeS") && !x.checked.includes("controlled"), lab);
    assert.ok(x.byKey["air.controlled"][0].includes(S.TEXT.airAssumption) && x.byKey["air.modeS"][0].includes(S.TEXT.airAssumption), lab + " — הערת ההנחה");
    assert.equal(x.byKey["air.controlled"].some(r => r.includes("אינם תקינים")), i >= 2, lab + " — הערת airCheck לא תקין רק כשנמסר מבנה לא תקין");
    assert.equal(S.defaultSel(mkRes(NO_AIRPORT), d, noKey).air.controlled, true, "ברירת המחדל של המערכת — מבוקר");
  });
  // ערכי assume_controlled: רק === false מכבה; כל השאר (חסר / true / 0 / null / "false" / "") ← הנחה
  [[undefined, true], [true, true], [0, true], [null, true], ["false", true], ["", true], [1, true], [false, false]].forEach(([v, want]) => {
    const c = cfgWith(x => { if (v === undefined) delete x.sora.assume_controlled; else x.sora.assume_controlled = v; }), x = detect(res, scanOf(5), c, undefined).air;
    assert.deepEqual([x.controlled, x.modeS], [want, want], "assume_controlled = " + JSON.stringify(v)); assert.ok(x.assumed.includes("controlled"), "גם כשכבוי — מסומן כלא נבדק");
  });
  // מקטע sora חסר לגמרי / cfg לא תקין ← אותה הנחה שמרנית (autoDetect אינו זורק)
  [{}, { sora: null }, { sora: [] }, null, undefined, 5].forEach((c, i) => { const x = S.autoDetect(res, scanOf(5), c, undefined).air; assert.deepEqual([x.controlled, x.modeS], [true, true], "cfg " + i); });
  // הכבוי הפוך: המשתמש כיבה במפורש ו-airCheck לא תקין ← לא מבוקר, והסיבה נאמרת בגלוי (לא הנחה שקטה)
  const off = cfgWith(c => { c.sora.assume_controlled = false; }), x = detect(res, scanOf(5), off, "x").air;
  assert.deepEqual([x.controlled, x.modeS], [false, false]); assert.ok(x.byKey["air.controlled"][0].includes("המרחב לא נבדק") && x.byKey["air.controlled"].some(r => r.includes("אינם תקינים")));
});

test("airCheck: חוזה ה-reasons עם modeSRef — שורת Mode-S/TMZ ראשונה ← נושא Mode-S, השאר (עד 3) ← נושא המרחב המבוקר; בלי modeSRef — כל השורות (עד 4) למרחב המבוקר (מוטנט: modeFirst תמיד / אף פעם)", () => {
  const res = mkRes(NO_AIRPORT), a = ac => detect(res, scanOf(5), cfg, ac).air, REF = "AIP ישראל ENR 2.2 — NIL", MODE = "אין TMZ, RMZ או Mode-S Veil בישראל (" + REF + ").";
  const base = { controlled: false, modeS: false, source: "AIP בדיקה", reasons: [MODE, "נימוק א", "נימוק ב", "נימוק ג", "נימוק ד"] };
  let x = a(Object.assign({ modeSRef: REF }, base));
  assert.deepEqual(x.byKey["air.modeS"], ["נבדק מול AIP בדיקה: האזור אינו ב-Mode-S Veil או TMZ.", MODE], "שורת ה-Mode-S ראשונה ← בנושא Mode-S");
  assert.equal(x.byKey["air.controlled"].length, 1 + 3, "משפט הבדיקה + 3 נימוקים (הרביעי נחתך)"); assert.deepEqual(x.byKey["air.controlled"].slice(1), ["נימוק א", "נימוק ב", "נימוק ג"]); assert.ok(!x.byKey["air.controlled"].includes(MODE), "שורת ה-Mode-S אינה בנושא המרחב המבוקר");
  assert.ok(x.reasons.includes(MODE) && x.reasons.indexOf("נימוק ג") < x.reasons.indexOf(MODE), "הסדר הכולל: מבוקר לפני Mode-S");
  // בלי modeSRef (מודול ישן / שדה חסר / null / ""): אין הנחה על מיקום השורה — כל ארבע השורות למרחב המבוקר, אין שורה בנושא Mode-S
  [{}, { modeSRef: null }, { modeSRef: "" }].forEach((o, i) => {
    x = a(Object.assign({}, base, o)); assert.deepEqual(x.byKey["air.controlled"].slice(1), [MODE, "נימוק א", "נימוק ב", "נימוק ג"], "ללא modeSRef " + i); assert.deepEqual(x.byKey["air.modeS"], ["נבדק מול AIP בדיקה: האזור אינו ב-Mode-S Veil או TMZ."], "ללא modeSRef " + i);
  });
  // modeSRef ללא שורה (reasons ריק / אינו מחרוזת בראש): מקור הנתון נאמר — "מקור: <ref>."
  [[], undefined, [5, "נימוק א"]].forEach((rs, i) => { x = a({ controlled: false, modeS: false, source: "AIP בדיקה", modeSRef: REF, reasons: rs }); assert.deepEqual(x.byKey["air.modeS"], ["נבדק מול AIP בדיקה: האזור אינו ב-Mode-S Veil או TMZ.", "מקור: " + REF + "."], "ריק " + i); });
  // modeSRef שאינו מחרוזת ← airCheck לא תקין כולו (הנחה שמרנית + הערה); ארוך נחתך ל-120
  [5, {}, [], true].forEach(v => { x = a(Object.assign({}, base, { modeSRef: v })); assert.deepEqual([x.controlled, x.modeS, x.airCheckUsed], [true, true, false], JSON.stringify(v)); assert.ok(x.byKey["air.controlled"].some(r => r.includes("אינם תקינים"))); });
  x = a({ controlled: false, modeS: false, source: "AIP", modeSRef: "ר".repeat(300), reasons: [] }); assert.ok(x.byKey["air.modeS"][1].length === 6 + 120 + 1 && x.byKey["air.modeS"][1].startsWith("מקור: ר"), String(x.byKey["air.modeS"][1].length));
  // modeS true (נמצא Veil/TMZ) — המשפט הקובע הוא של הבדיקה עצמה; שורת ה-NIL אינה מצורפת, ואינה נשפכת לנושא המרחב המבוקר
  x = a({ controlled: false, modeS: true, tmz: ["TMZ-1"], source: "AIP", modeSRef: REF, reasons: [MODE, "נימוק א"] }); assert.deepEqual(x.byKey["air.modeS"], ["נבדק מול AIP: האזור נמצא ב-Mode-S Veil או TMZ — TMZ: TMZ-1."]); assert.deepEqual(x.byKey["air.controlled"].slice(1), ["נימוק א"]);
  // modeS לא נבדק (null) אך modeSRef + reasons: השורה הראשונה מצורפת להנחה (המשתמש רואה מה נאמר) ולא למרחב המבוקר
  x = a({ controlled: false, modeS: null, source: "AIP", modeSRef: REF, reasons: [MODE, "נימוק א"] }); assert.deepEqual([x.modeS, x.byKey["air.modeS"].length, x.byKey["air.modeS"][1]], [true, 2, MODE]); assert.deepEqual(x.byKey["air.controlled"].slice(1), ["נימוק א"]);
});

test("airCheck.controlled === null (מחוץ לכיסוי / נתונים חסרים / ok:false): הנחה שמרנית (מבוקר) + הערה מפורשת + נימוקי המודול, בלי לטעון בדיקה; המשפט 'לא מבוקר' הוא אינדיקציה בלבד (מוטנט: null נחשב לא מבוקר)", () => {
  const res = mkRes(), r0 = mkRes(NO_AIRPORT), NOTE = "בדיקת המרחב האווירי שהתקבלה לא הכריעה אם האזור במרחב מבוקר (מחוץ לכיסוי הנתונים, או שנתוני המרחב או רשימת שדות התעופה אינם שמישים) — הוחלה הנחה שמרנית: מרחב מבוקר.";
  [{ controlled: null, modeS: false, complete: false, gaps: ["הנתונים אינם שלמים"], reasons: ["אין נתונים"], source: "AIP ישראל" }, { ok: false, controlled: null, modeS: null, complete: false, gaps: ["כשל בטעינה"], reasons: ["אין נתונים"], source: "AIP ישראל" }].forEach((ac, i) => {
    const x = detect(res, scanOf(5), cfg, ac).air;
    assert.equal(x.controlled, true, "מקרה " + i); assert.equal(x.byKey["air.controlled"][0], NOTE); assert.ok(x.byKey["air.controlled"].includes("אין נתונים") && x.byKey["air.controlled"].some(r => r.includes("אינה שלמה") && r.includes(ac.gaps[0])));
    assert.ok(x.assumed.includes("controlled") && !x.checked.includes("controlled")); assert.ok(x.assumed.includes("classBCD") && x.classBCD === true, "סביבת שדה + מרחב מונח מבוקר ← B/C/D מונח");
    assert.equal(x.airCheckUsed, i === 0 ? true : false, "המקור נטען רק אם משהו נבדק (modeS=false כן נבדק)"); assert.equal(x.airCheckComplete, false);
  });
  // הכבוי: assume_controlled=false עם controlled=null ← לא מבוקר, ובגלוי "המרחב לא נבדק"
  const off = cfgWith(c => { c.sora.assume_controlled = false; }), x = detect(r0, scanOf(5), off, { controlled: null, modeS: null, source: "AIP" }).air;
  assert.equal(x.controlled, false); assert.ok(x.byKey["air.controlled"][0].includes("המרחב לא נבדק") && x.byKey["air.controlled"][0].includes("לא הכריעה"), x.byKey["air.controlled"][0]);
  // הבדיקה "לא מבוקר": אינדיקציה — המשפט המלא ושדה source; classBCD בסביבת שדה ללא מרחב מבוקר ← "אינדיקציה בלבד, לא אישור"
  const y = detect(res, scanOf(5), cfg, { controlled: false, modeS: false, source: "AIP בדיקה" }).air;
  assert.equal(y.byKey["air.controlled"][0], "לפי AIP בדיקה ובדיקת קרבה לשדות תעופה לפי OpenStreetMap: לא נמצאה חפיפה עם מרחב מבוקר שגבולותיו זמינים בפורמט דיגיטלי.");
  assert.equal(y.byKey["air.classBCD"][0], "סביבת שדה תעופה במרחב שלא זוהה כמבוקר (E/F/G).");
  // במסמך: ההסתייגות "אינדיקציה, לא אישור" מופיעה בסעיף 6 כשהמרחב נבדק (ולא כשהוא הונח)
  const dchk = planFixture(r0, {}, { ac: { controlled: false, modeS: false, source: "AIP בדיקה" } }).d, dass = planFixture(r0, {}, { ac: null }).d;
  assert.ok(allText(sec(dchk, 6)).includes("מרחב מבוקר (CTR/TMA) (לפי נתוני AIP הדיגיטליים וקרבת שדות תעופה ב-OpenStreetMap)"), "מקור הבדיקה בנבדק (בגוף סעיף 6)");
  assert.ok(!allText(sec(dass, 6)).includes("לפי נתוני AIP הדיגיטליים") && /לא נבדקו והונחו\n• מרחב מבוקר \(CTR\/TMA\)/.test(allText(sec(dass, 6))), "בהנחה — אין ניסוח של בדיקה");
});

/* ---------- docx.js: מצב גלובלי, עיצוב, אימות ותווים (סבב התיקונים) ---------- */
const pxml = (xml, startsWith) => (xml.match(/<w:p>[\s\S]*?<\/w:p>/g) || []).filter(p => unx(paras(p)[0] || "").replace(/[\u200F\u202A\u202C]/g, "").startsWith(startsWith));
const SORA_MIN = { title: "t", blocks: [{ t: "p", text: "x" }] }, REG_MODEL = { title: "כותרת", subtitle: "תת", rows: [{ n: 1, label: "שם (Name)", html: "ערך (ConOps) <b>x</b> — Step #1" }], images: {} };
const regDoc = async () => (await docxParts(await D.build(REG_MODEL)))["word/document.xml"];

test("docx.js: pullOpen הוא פרמטר ולא מצב גלובלי — מופעל רק לפי האפשרות, ובנייה אחרת (גם אחרי buildSora שנכשל) אינה מושפעת (מוטנט: דגל ברמת המודול ללא איפוס ב-finally)", async () => {
  const H = D.helpers, T = "מבוא (ConOps) — Step #1", strip = s => s.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/g, "");
  const plain = H.textParaS(T), pulled = H.textParaS(T, { pullOpen: true }), noPull = H.textParaS(T, { pullOpen: false });
  assert.ok(strip(plain).includes("מבוא (</w:t>") && strip(plain).includes("ConOps) — Step #1"), "בלי pullOpen: הסוגר נשאר בריצה העברית"); assert.equal(noPull, plain, "pullOpen:false כמו חסר");
  assert.ok(strip(pulled).includes("מבוא </w:t>") && /\u202A\(ConOps\) — Step #1\u202C/.test(pulled), "עם pullOpen: הסוגר הפותח עובר אל הריצה הלטינית שסוגרת אותו"); assert.notEqual(pulled, plain);
  assert.equal(H.textParaS(T), plain, "אחרי קריאה עם pullOpen — קריאה בלעדיו חוזרת לפלט המקורי (אין מצב שנשאר)");
  const runs = o => D.runsOf(T, Object.assign({ strictBidi: true }, o)), r0 = runs(), r1 = runs({ pullOpen: true }); assert.notEqual(r0, r1); assert.equal(runs(), r0);
  // בנייה רגילה לפני / אחרי buildSora תקין ותקין שנכשל (צבע לא תקין) — זהה בייט-בבייט (document.xml)
  const before = await regDoc(), helperBefore = H.textParaS(T), runsBefore = r0;
  await D.buildSora({ title: T, blocks: [{ t: "p", text: T }] }); assert.equal(await regDoc(), before, "אחרי buildSora תקין");
  for (const badModel of [{ title: "t", blocks: [{ t: "p", text: "x", color: "zz" }] }, { title: "t", blocks: [{ t: "nope" }] }, { title: "t", blocks: [{ t: "table", head: ["a"], rows: [["1", "2"]] }] }, { title: "t", blocks: [null] }])
    await assert.rejects(() => D.buildSora(badModel), /buildSora/);
  assert.equal(await regDoc(), before, "אחרי buildSora שנכשל"); assert.equal(H.textParaS(T), helperBefore); assert.equal(runs(), runsBefore);
  assert.equal(strip(await regDoc()).includes("מבוא </w:t>"), false);
  // buildSora עצמו משתמש ב-pullOpen בכל קטעי הטקסט: כותרת, פסקה, רשימה, כותרת טבלה, תא ו-kv
  const x = (await docxParts(await D.buildSora({ title: T, blocks: [{ t: "h", text: T }, { t: "p", text: T }, { t: "list", items: [T] }, { t: "table", head: [T], rows: [[T]] }, { t: "kv", rows: [[T, T]] }] })))["word/document.xml"];
  assert.equal((x.match(/\u202A\(ConOps\) — Step #1\u202C/g) || []).length, 8, "8 מופעים: כותרת המסמך, כותרת סעיף, פסקה, פריט, כותרת עמודה, תא, שני תאי kv"); assert.ok(!/מבוא \(<\/w:t>/.test(x.replace(/<w:rPr>[\s\S]*?<\/w:rPr>/g, "")), "אף מקום לא מותיר את הסוגר בריצה העברית");
});

test("buildSora: עיצוב — אין קטע צבעוני ואין תזכורת (הקובץ נשלח למשרד), keepNext רק לכותרות ולפסקאות keep, ברירת מחדל 20 (מוטנטים: d-p-size, d-p-bold, d-p-color, d-keepnext)", async () => {
  const out = { name: "ענק", dim: 60, speed: 20, mtom: 900, listed: false }, blocked = S.docModel(same({ aircraft: [clone(RTK), clone(out)] })), nf = S.docModel(same({ density: 1, adjPop: Infinity, assembly: "over400k" }));
  const bx = (await docxParts(await D.buildSora(blocked)))["word/document.xml"], nx = (await docxParts(await D.buildSora(nf)))["word/document.xml"];
  // גרסה אחת נקייה: בלי רקע צהוב, מסגרת כתומה, כותרת אדומה בעמוד חדש, שורת תזכורת או אזהרות מערכת — גם במסמך חסום וגם כשה-Containment מחוץ לטבלה
  for (const [n, x] of [["חסום", bx], ["X", nx]]) {
    assert.ok(!/w:fill="FFF2CC"|<w:color w:val="(B00020|7C2D12)"\/>|<w:pageBreakBefore\/>|<w:pBdr><w:top/.test(x), n + ": אין עיצוב של הערות מערכת (בלי מסגרת סביב פסקה; קו תחתון לכותרת המסמך מותר)");
    const t = paras(x).map(unx).join("\n"); assert.ok(!NOTE_WORDS.test(t) && !/• אזהרה — /.test(t), n + ": אין תזכורת, קטע הערות או אזהרות");
  }
  assert.ok(pxml(bx, "תיאור הפעילות")[0] && !/B00020|FFF2CC/.test(pxml(bx, "תיאור הפעילות")[0]), "גוף המסמך לא צבוע");
  assert.ok(bx.indexOf("סיכום והצהרה") >= 0 && bx.lastIndexOf("חתימה") > bx.indexOf("סיכום והצהרה"), "המסמך מסתיים בסעיף 11 והחתימה, בלי קטע נוסף");
  // פסקה רגילה: בלי bold ובלי color; גודל 20 כברירת מחדל; keepNext רק כש-keep
  const d = { title: "כותרת", blocks: [{ t: "p", text: "רגיל", size: 19, keep: true }, { t: "p", text: "ללא" }, { t: "p", text: "צבעוני", color: "ff0000", bold: true }, { t: "h", text: "סעיף" }, { t: "p", text: "אחרון", keep: false }] };
  const x = (await docxParts(await D.buildSora(d)))["word/document.xml"], P = t => pxml(x, t)[0], R = p => /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(p)[0];
  assert.ok(P("רגיל").includes("<w:keepNext/>") && /<w:sz w:val="19"\/>/.test(R(P("רגיל"))) && !/<w:b\/>|<w:color/.test(R(P("רגיל"))));
  assert.ok(!P("ללא").includes("<w:keepNext/>") && /<w:sz w:val="20"\/>/.test(R(P("ללא"))) && !/<w:b\/>|<w:color/.test(R(P("ללא"))), "ברירת מחדל: 20, ללא bold/צבע/keepNext");
  assert.ok(/<w:color w:val="FF0000"\/>/.test(R(P("צבעוני"))) && /<w:b\/>/.test(R(P("צבעוני"))), "צבע באותיות קטנות מנורמל לגדולות"); assert.ok(P("סעיף").includes("<w:keepNext/>"), "כותרת"); assert.ok(!P("אחרון").includes("<w:keepNext/>"));
  assert.equal((x.match(/<w:keepNext\/>/g) || []).length, 2, "keepNext בדיוק לפסקת keep ולכותרת");
  // בכל מסמך SORA: keepNext מופיע בכל כותרת סעיף וכל כותרות המסמך — ורק שם (לא בתאי טבלה)
  // עיצוב שני: כותרת סעיף = פס בן 2–3 תאים (מספר / שם / שלב), בכל תא פסקה עם keepNext; כותרת משנה — keepNext; פסקת keep — keepNext
  const dd2 = S.docModel(docOf(false).m), sx = (await docxParts(await D.buildSora(dd2)))["word/document.xml"], knP = (sx.match(/<w:p><w:pPr><w:keepNext\/>/g) || []).length;
  const want = dd2.blocks.reduce((n, b) => n + (b.t === "h" ? 1 + (b.num ? 1 : 0) + (b.tag ? 1 : 0) + (b.sub ? 1 : 0) : b.t === "sub" || (b.t === "p" && b.keep) ? 1 : 0), 0);
  assert.equal(knP, want, "keepNext = תאי כותרת הסעיף + כותרות משנה + פסקאות keep"); assert.equal((sx.match(/<w:keepNext\/>/g) || []).length, want);
});

test("buildSora: אימות עיצוב — צבע /^[0-9A-Fa-f]{6}$/ וגודל שלם 8–96 ; הזרקת XML נדחית ולא נכתבת; גבולות תקפים (מוטנט: בלי אימות)", async () => {
  const mk = (extra) => ({ title: "t", blocks: [Object.assign({ t: "p", text: "x" }, extra)] }), build = e => D.buildSora(mk(e));
  const inj = 'FF0000"/><w:evil/><w:x w:val="';
  await assert.rejects(() => build({ color: inj }), /צבע/); await assert.rejects(() => build({ size: inj }), /גודל/);
  for (const c of ["FF000", "FF00000", "GG0000", "#FF0000", " FF0000", "FF0000 ", "ff00zz", 5, true, {}, [], "FF\n000"]) await assert.rejects(() => build({ color: c }), /צבע/, JSON.stringify(c));
  for (const s of [7, 97, 20.5, "20", NaN, Infinity, -1, 0, true, {}, [], 1e9]) await assert.rejects(() => build({ size: s }), /גודל/, JSON.stringify(s));
  for (const [c, want] of [["ff00aA", "FF00AA"], ["0A0b0C", "0A0B0C"], ["000000", "000000"], [undefined, null], [null, null], ["", null]]) {
    const x = (await docxParts(await build({ color: c })))["word/document.xml"], r = /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(pxml(x, "x")[0])[0]; assert.equal(want ? r.includes('<w:color w:val="' + want + '"/>') : !r.includes("<w:color"), true, String(c));
  }
  for (const s of [8, 96, 20, 19, 50]) { const x = (await docxParts(await build({ size: s })))["word/document.xml"]; assert.ok(new RegExp('<w:sz w:val="' + s + '"/>').test(pxml(x, "x")[0]), "גודל " + s); }
  const ok = await docxParts(await build({ color: "00ff00", size: 8 })); assert.ok(!/<w:evil|w:x /.test(ok["word/document.xml"]));
  // מבנה: סוג בלוק לא מוכר / שורת טבלה באורך שגוי / head ריק / items חסר / rows חסר ← נדחים (נכשל סגור) ולא מושמטים בשקט
  const badBlocks = [{ t: "nope" }, { t: "table", head: ["a", "b"], rows: [["1"]] }, { t: "table", head: [], rows: [] }, { t: "table", head: ["a"] }, { t: "table", rows: [] }, { t: "list" }, { t: "kv" }, { t: "kv", rows: ["x"] }, { t: "table", head: "ab", rows: [] }, "x", 5];
  for (const b of badBlocks) await assert.rejects(() => D.buildSora({ title: "t", blocks: [b] }), /buildSora/, JSON.stringify(b));
});

test("buildSora: רוחבי עמודות — w תקף מותאם יחסית לרוחב הדף; אורך שונה / ערכים לא תקינים ← רוחב שווה (מוטנט: בלי בדיקת אורך w)", async () => {
  const grid = async w => { const x = (await docxParts(await D.buildSora({ title: "t", blocks: [{ t: "table", head: ["a", "b", "c"], rows: [["1", "2", "3"]], w }] })))["word/document.xml"]; const g = [...x.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map(m => +m[1]); assert.equal(g.reduce((a, b) => a + b, 0), 9906, "הסכום = רוחב התוכן"); assert.equal(g.length, 3); return g; };
  assert.deepEqual(await grid([1000, 2000, 7000]), [990, 1981, 6935], "יחסי 1:2:7 (עיגול כלפי מטה), השארית בעמודה האחרונה"); assert.deepEqual(await grid([4300, 1500, 1700]), [5679, 1981, 2246]);
  const eq = [3302, 3302, 3302];   // 9906 / 3
  for (const w of [undefined, null, [1000, 2000], [1, 2, 3, 4], "abc", [1, 2, "3"], [1, 0, 3], [1, -2, 3], [1, NaN, 3], [1, Infinity, 3], [1, null, 3], {}, 5]) assert.deepEqual(await grid(w), eq, "w לא תקין: " + JSON.stringify(w));
  // kv: שני עמודות 3000:6300, טבלת kv ריקה אינה נכתבת (טבלה בלי שורות פסולה ב-Word)
  const x = (await docxParts(await D.buildSora({ title: "t", blocks: [{ t: "kv", rows: [["a", "b"]] }, { t: "kv", rows: [] }, { t: "table", head: ["h"], rows: [] }] })))["word/document.xml"];
  assert.deepEqual([...x.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map(m => +m[1]), [3195, 6711, 9906]); assert.equal((x.match(/<w:tbl>/g) || []).length, 2, "kv ריק לא נכתב; טבלה עם כותרת בלי שורות נכתבת (שורת כותרת)");
  for (const t of x.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g)) assert.ok(/<w:tr>/.test(t));
});

test("buildSora: תאים null/undefined ← ריקים (לא ״null״/״undefined״), 0 מודפס; kv/טבלה במבנה מחמיר (bidiVisual לפני tblW); U+FFFE/FFFF וחצאי סרוגייט מוסרים (מוטנטים: d-sclean-null, d-table-strict, d-xmlclean)", async () => {
  const d = { title: "t\uFFFEx", blocks: [{ t: "p", text: "a\uFFFEb\uFFFFc\uD800d\uDC00e" }, { t: "kv", rows: [[null, undefined], [0, "z"], ["k\uFFFF", "v\uFFFE"]] }, { t: "table", head: ["h\uFFFF", "g"], rows: [[null, undefined], [undefined, 0], ["\uFFFE", "q"]] }, { t: "list", items: [null, undefined, 0] }, { t: "h", text: null }] };
  const bytes = await D.buildSora(d), parts = await docxParts(bytes), xml = parts["word/document.xml"], r = xmllint(xml); if (r) assert.equal(r.status, 0, r.stderr);
  assert.ok(!/[\uFFFE\uFFFF]/.test(xml) && !/[\uD800-\uDFFF]/.test(xml.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, "")), "אין U+FFFE/FFFF ולא חצאי סרוגייט"); assert.ok(!/undefined|null|NaN/.test(xml), "אין undefined/null בתאים");
  const ps = paras(xml).map(t => t.replace(/[\u200F\u202A\u202C]/g, "")); assert.ok(ps.includes("abcde") && ps.includes("tx"), "הטקסט ללא תווי XML לא חוקיים"); assert.ok(ps.includes("0") && ps.includes("z") && ps.includes("k") && ps.includes("v") && ps.includes("q") && ps.includes("h"), ps.join("|"));
  assert.ok(ps.filter(t => t === "• ").length >= 2, "פריטי רשימה null/undefined ← ״• ״ בלבד"); assert.ok(ps.includes("• 0"));
  assert.equal(D.sClean(null), ""); assert.equal(D.sClean(undefined), ""); assert.equal(D.sClean(0), "0"); assert.equal(D.sClean(false), "false");
  // סכמה: כל טבלה במסמך SORA — bidiVisual לפני tblW (strict); בלי strict הסדר הפוך
  const tbls = xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g); assert.ok(tbls.length === 2); tbls.forEach(t => assert.ok(t.startsWith("<w:tbl><w:tblPr><w:bidiVisual/><w:tblW "), t.slice(0, 80)));
  const std = D.helpers.tableXml([100], [{ cells: [D.helpers.cell("<w:p/>", 100)] }]); assert.ok(std.startsWith('<w:tbl><w:tblPr><w:tblW w:w="100" w:type="dxa"/><w:bidiVisual/>'), "בלי strict: הסדר של שלב א׳ (פלט הבקשות)");
});

test("docx.js sClean: תווי עיצוב בלתי נראים מוסרים (U+200B, 200E/200F, 061C, 2060–2064, FEFF, FFF9–FFFB, תגיות E0000–E007F) כל אחד בנפרד; ZWJ/ZWNJ נשמרים כי הם חלק מכתיבה תקינה; בקרה ובידי״ת מוסרים", async () => {
  const strip = ["\u200B", "\u200E", "\u200F", "\u061C", "\u2060", "\u2061", "\u2062", "\u2063", "\u2064", "\uFEFF", "\uFFF9", "\uFFFA", "\uFFFB", "\u{E0001}", "\u{E0041}", "\u{E007F}", "\u202A", "\u202B", "\u202C", "\u202D", "\u202E", "\u2066", "\u2067", "\u2068", "\u2069", "\u0000", "\u0008", "\u000B", "\u000C", "\u000E", "\u001F", "\u007F"];
  strip.forEach(ch => assert.equal(D.sClean("א" + ch + "ב"), "אב", "U+" + ch.codePointAt(0).toString(16).toUpperCase()));
  const keep = ["\u200C", "\u200D", "\t", "\n", " ", "\u00A0", "\u0301", "\u05B0", "\u{1F468}"];   // ZWNJ, ZWJ (פרסית/ערבית/אמוג׳י), טאב, שורה, ניקוד
  keep.forEach(ch => assert.equal(D.sClean("א" + ch + "ב"), "א" + ch + "ב", "נשמר U+" + ch.codePointAt(0).toString(16).toUpperCase()));
  assert.equal(D.sClean("ab\r\ncd\ref\u2028gh\u2029ij\u0085kl"), "ab\ncd\nef\ngh\nij\nkl"); assert.equal(D.sClean("x".repeat(4000)).length, 3000); assert.equal(D.sClean("\u{E0041}".repeat(5) + "ok"), "ok");
  // דרך המסמך: שם עוין עם סימני כיווניות לא נשאר במסמך (חוץ מסימני ה-LRE/PDF/RLM שמוסיף docx.js עצמו)
  const x = (await docxParts(await D.buildSora({ title: "a\u200Fb\u200Ec\uFFF9d\u2060e\uFEFFf\u061Cg", blocks: [{ t: "p", text: "ש\u200Fל\u200Eו\uFFF9ם\u2060!" }] })))["word/document.xml"];
  assert.ok(!/[\u200B\u200E\u061C\u2060-\u2064\uFEFF\uFFF9-\uFFFB]/.test(x) && (x.match(/\u200F/g) || []).length === (x.match(/\u202C/g) || []).length, "סימני RLM רק צמודים ל-PDF שמוסיף docx.js"); assert.ok(paras(x).map(t => t.replace(/[\u200F\u202A\u202C]/g, "")).includes("שלום!"));
});

/* ---------- זיהוי אוטומטי: אינו זורק לעולם; בדיקות טיפוס של הסריקה (checkScan) ---------- */
const throwing = () => new Proxy({}, { get() { throw new Error("hostile get"); }, has() { throw new Error("hostile has"); }, ownKeys() { throw new Error("hostile keys"); }, getOwnPropertyDescriptor() { throw new Error("hostile gopd"); } });
const CONSERVATIVE_AIR = { airportEnv: true, classBCD: true, controlled: true, modeS: true, urban: true, above500ft: true, atypical: false };

test("autoDetect לא זורק לעולם: קלט עוין (Proxy / getter שזורק / toString שזורק) ← complete:false וערכי אוויר שמרניים, בלי NaN; airCheck עוין ← נזנח בהערה (מוטנט: הסרת ה-try/catch)", () => {
  const evilStr = { toString() { throw new Error("x"); }, valueOf() { throw new Error("y"); } }, getterRes = mkRes(); Object.defineProperty(getterRes, "inp", { get() { throw new Error("hostile inp"); } });
  const getterScan = scanOf(5); Object.defineProperty(getterScan, "buildings", { get() { throw new Error("hostile buildings"); } });
  const cases = [["res Proxy", throwing(), OKS(), cfg, undefined], ["res getter", getterRes, OKS(), cfg, undefined], ["scan Proxy", mkRes(), throwing(), cfg, undefined], ["scan getter", mkRes(), getterScan, cfg, undefined], ["cfg Proxy", mkRes(), OKS(), throwing(), undefined],
    ["airfields getter", Object.defineProperty(mkRes(), "airfields", { get() { throw new Error("hostile af"); } }), OKS(), cfg, undefined]];
  cases.forEach(([lab, r, s, c, ac]) => {
    let d; assert.doesNotThrow(() => { d = S.autoDetect(r, s, c, ac); }, lab);
    assert.equal(d.complete, false, lab); assert.ok(d.problems.length >= 1, lab); assert.deepEqual([d.density.row, d.adjacent.row, d.adjacent.adjPop, d.assembly.key], [null, null, null, null], lab);
    const a = d.air; assert.deepEqual({ airportEnv: a.airportEnv, classBCD: a.classBCD, controlled: a.controlled, modeS: a.modeS, urban: a.urban, above500ft: a.above500ft, atypical: a.atypical }, CONSERVATIVE_AIR, lab + " — ערכי אוויר שמרניים");
    assert.ok(!BAD_TEXT.test(strings(d).join("\n")), lab); assert.throws(() => S.defaultSel(mkRes(), d, cfg), /לא הושלם/, lab + " — אין ברירות מחדל מזיהוי שנכשל");
    assert.ok(Object.prototype.hasOwnProperty.call(d.adjacent, "nearest") && d.adjacent.nearest === null && d.adjacent.scanMax === null, lab + " — nearest ו-scanMax הם null (לא חסרים): המפתח קיים, כפי שמתועד");   // מוטנט failed-nearest
    assert.deepEqual(Object.keys(d.adjacent).sort(), Object.keys(S.autoDetect(mkRes(), OKS(), cfg, AIRFREE).adjacent).sort(), lab + " — אותם מפתחות כמו בזיהוי תקין");
  });
  // שם ישוב שה-toString שלו זורק (סריקה שאינה מ-parseScan): נדחית בבדיקת הטיפוסים — complete:false, המרחב המבוקר עדיין שמרני
  const en = S.autoDetect(mkRes(), Object.assign(scanOf(5), { places: [{ place: "city", name: evilStr, lat: 32.1, lon: 34.8, pop: null }] }), cfg, undefined); assert.equal(en.complete, false); assert.deepEqual([en.air.controlled, en.air.modeS, en.air.classBCD], [true, true, true]); assert.ok(!BAD_TEXT.test(strings(en).join("\n")));
  // airCheck עוין: הזיהוי עצמו תקין (complete) והמרחב האווירי נזנח בהערה גלויה
  [throwing(), { get controlled() { throw new Error("x"); }, modeS: false }, { controlled: false, get ctr() { throw new Error("x"); } }, new Proxy([], { get() { throw new Error("x"); } })].forEach((ac, i) => {
    let d; assert.doesNotThrow(() => { d = S.autoDetect(mkRes(), OKS(), cfg, ac); }, "airCheck " + i);
    assert.equal(d.complete, true, "airCheck " + i); assert.deepEqual([d.air.controlled, d.air.modeS, d.air.airCheckUsed], [true, true, false]); assert.ok(d.air.byKey["air.controlled"].some(r => r.includes("אינם תקינים")), "airCheck " + i);
  });
  // קלט שלא נפגע: autoDetect אינו משנה את הארגומנטים
  const r = mkRes(), s = OKS(), before = JSON.stringify([r, s, cfg]); S.autoDetect(r, s, cfg, { controlled: true, modeS: false, ctr: ["x"], reasons: ["a"], source: "AIP" }); assert.equal(JSON.stringify([r, s, cfg]), before);
});

test("checkScan דרך autoDetect: טיפוסי הסריקה נבדקים (שם ישוב / אוכלוסייה / שם מקום התקהלות) וגודל הרשימות מול scan.max_* — כל חריגה ← complete:false וההסבר בעברית, בלי זריקה (מוטנט: בלי בדיקת טיפוס)", () => {
  const good = () => clone(scanOf(5, [pnode("city", "עיר", 100, { population: "5000" })], [venue("stadium", "אצטדיון")])), PLB = "רשימת הישובים אינה תקינה", VNB = "רשימת מקומות ההתקהלות אינה תקינה";
  assert.equal(detect(mkRes(), good()).complete, true);
  const place = over => { const s = good(); Object.assign(s.places[0], over); return s; }, ven = over => { const s = good(); Object.assign(s.venues[0], over); return s; };
  [["name אובייקט", place({ name: { x: 1 } })], ["name מספר", place({ name: 5 })], ["name null", place({ name: null })], ["name חסר", place({ name: undefined })], ["name מערך", place({ name: ["x"] })], ["pop NaN", place({ pop: NaN })], ["pop Infinity", place({ pop: Infinity })], ["pop מחרוזת", place({ pop: "5" })], ["pop שלילי", place({ pop: -1 })], ["pop אובייקט", place({ pop: { valueOf: () => 5 } })], ["pop פונקציה", place({ pop: () => 5 })], ["pop toLocaleString", place({ pop: { toLocaleString: 5 } })]]
    .forEach(([lab, s]) => { let d; assert.doesNotThrow(() => { d = detect(mkRes(), s); }, lab); assert.equal(d.complete, false, lab); assert.ok(d.problems.some(p => p.includes(PLB)), lab + ": " + d.problems.join("|")); assert.equal(d.density.row, null, lab); });
  [["name אובייקט", ven({ name: { x: 1 } })], ["name מספר", ven({ name: 5 })], ["name null", ven({ name: null })], ["name חסר", ven({ name: undefined })]].forEach(([lab, s]) => { let d; assert.doesNotThrow(() => { d = detect(mkRes(), s); }, "venue " + lab); assert.equal(d.complete, false, "venue " + lab); assert.ok(d.problems.some(p => p.includes(VNB)), "venue " + lab); });
  // תקין: pop null / 0 / שם ריק (parseScan מפיק כאלה)
  [place({ pop: null }), place({ pop: 0 }), place({ name: "" }), ven({ name: "" })].forEach((s, i) => assert.equal(detect(mkRes(), s).complete, true, "תקין " + i));
  // מגבלות אורך: scan.max_places / max_venues מההגדרות (ברירת מחדל 5000 / 500)
  const many = (n, mk) => Array.from({ length: n }, (_, i) => mk(i)), pl = n => many(n, i => ({ place: "hamlet", name: "ח" + i, lat: 32.1, lon: 34.8, pop: null })), vn = n => many(n, i => ({ kind: "stadium", name: "א" + i, lat: 32.1, lon: 34.8 }));
  const c = cfgWith(x => { x.sora.scan.max_places = 10; x.sora.scan.max_venues = 3; });
  assert.equal(detect(mkRes(), Object.assign(good(), { places: pl(10) }), c).complete, true, "10 = המגבלה"); let d = detect(mkRes(), Object.assign(good(), { places: pl(11) }), c); assert.equal(d.complete, false); assert.ok(d.problems.some(p => p.includes("רשימת הישובים ארוכה מהמותר (11)")), d.problems.join("|"));
  assert.equal(detect(mkRes(), Object.assign(good(), { venues: vn(3) }), c).complete, true); d = detect(mkRes(), Object.assign(good(), { venues: vn(4) }), c); assert.equal(d.complete, false); assert.ok(d.problems.some(p => p.includes("רשימת מקומות ההתקהלות ארוכה מהמותר (4)")), d.problems.join("|"));
  assert.equal(detect(mkRes(), Object.assign(good(), { places: pl(5000) })).complete, true, "ברירת מחדל 5000"); assert.equal(detect(mkRes(), Object.assign(good(), { places: pl(5001) })).complete, false);
});

/* ---------- validateSel / buildModel: סתירות פנימיות ונתונים ישנים ---------- */
test("classBCD נגזר מ-controlled: מטיס שמבטל רק controlled אינו נתקל בשגיאה, canonSel שולל את classBCD, diffSel מציג שינוי אחד, והמסמך מסביר; validateSel אינו כולל כלל classBCD (מוטנטים: vsel-rule-restored, vsel-classBCD-false-rule, canon-classBCD-underived, canon-classBCD-needs-airportEnv, diff-classBCD-implied, doc-classBCD-note)", () => {
  const sel = air => Object.assign(SYS0(), { air: Object.assign(SYS0().air, air) });
  // validateSel: אין כלל על צירוף classBCD/controlled — כל הצירופים של true / false / null / חסר תקינים (גם {controlled:false} בלי מפתח classBCD, וגם classBCD:true בלי controlled)
  const V = [true, false, null, "absent"]; let n = 0;
  V.forEach(cb => V.forEach(ct => [false, true].forEach(ae => { const a = { airportEnv: ae }; if (cb !== "absent") a.classBCD = cb; if (ct !== "absent") a.controlled = ct; const s = sel(a); if (cb === "absent") delete s.air.classBCD; if (ct === "absent") delete s.air.controlled; assert.deepEqual(S.validateSel(s), [], JSON.stringify(a) + " " + cb + "/" + ct); n++; })));
  assert.equal(n, 32); assert.deepEqual(S.validateSel(sel({ controlled: false })), [], "מפתח classBCD חסר + controlled:false"); const noB = sel({ controlled: false }); delete noB.air.classBCD; assert.deepEqual(S.validateSel(noB), []);
  assert.ok(S.validateSel(sel({ classBCD: "yes" })).length >= 1, "ערך שאינו בוליאני עדיין נדחה");
  // canonSel: classBCD חל רק כשהמרחב מבוקר
  const cb = a => S.canonSel(sel(a)).air.classBCD;
  assert.deepEqual([cb({ classBCD: true, controlled: true }), cb({ classBCD: true, controlled: false }), cb({ classBCD: true }), cb({ classBCD: false, controlled: true }), cb({ classBCD: true, controlled: null }), cb({ classBCD: true, controlled: true, airportEnv: false })], [true, false, false, false, false, true], "classBCD && controlled (בלי תלות ב-airportEnv)");
  // זרימה אמיתית: סביבת שדה (הרצליה ב-2.5 ק״מ) + מרחב מבוקר מונח ← המערכת קובעת airportEnv, classBCD ו-controlled; המטיס מבטל רק controlled (classBCD נשאר מסומן בממשק)
  const res = mkRes(), f = stateFor(res, {}, { declaration: DECL() }, cfg, null);   // airCheck חסר ← הנחה שמרנית: מרחב מבוקר
  assert.deepEqual([f.system.air.airportEnv, f.system.air.classBCD, f.system.air.controlled], [true, true, true], "ערכי המערכת"); const p = clone(f.system); p.air.controlled = false;
  assert.deepEqual(S.validateSel(p), [], "ביטול controlled בלבד אינו שגיאה"); assert.equal(p.air.classBCD, true, "הבחירה הגולמית נשארת (classBCD לא נוקה בידי הממשק)");
  const d = S.diffSel(f.system, p); assert.deepEqual(d.map(x => x.key), ["air.controlled"], "שינוי אחד בלבד"); assert.deepEqual([d[0].systemHe, d[0].pilotHe], ["כן", "לא"]);
  const m0 = S.buildModel(res, f, cfg, INFO), m = S.buildModel(res, Object.assign({}, f, { pilot: p }), cfg, INFO);
  assert.deepEqual(m.changes.map(c => c.key), ["air.controlled"]); assert.deepEqual([m.air.inputs.airportEnv, m.air.inputs.classBCD, m.air.inputs.controlled, m.pilotSel.air.classBCD, m.systemSel.air.classBCD], [true, false, false, false, true]);
  assert.deepEqual([m0.air.aec, m0.air.initial, m.air.aec, m.air.initial], [1, "d", 6, "c"], "AEC 1 ← AEC 6 (סביבת שדה במרחב E/F/G)");
  const dm = S.docModel(m), t3 = secText(dm, 3), t6 = secText(dm, 6); assert.equal(sec(dm, 3).find(b => b.t === "table").rows.length, 1, "שורה אחת בטבלת השינויים");
  const NOTE_BCD = "בעקבות הערך שנקבע ל״מרחב אווירי מבוקר״ גם ״מרחב מבוקר B/C/D בסביבת השדה״ אינו חל (מרחב B/C/D הוא מרחב מבוקר מעצם הגדרתו).";   // כל המשפט: ההערה נאמרת במסמך משפטי (מוטנטים doc-note-text: "אינו נספר" ← "נספר")
  assert.ok(t3.includes(NOTE_BCD), t3); assert.equal(sec(dm, 3).filter(b => b.t === "p" && b.text === NOTE_BCD).length, 1, "ההערה מופיעה פעם אחת, כפסקה נפרדת"); assert.ok(t6.includes("(מרחב מבוקר B/C/D: לא)"), t6);
  assert.ok(!secText(S.docModel(m0), 3).includes("בעקבות הערך שנקבע"), "אין הערה כשאין שינוי"); assert.equal(S.buildModel(res, Object.assign({}, f, { pilot: p, declaration: null }), cfg, INFO).needsDeclaration, true);
  // גם כשהממשק כן ניקה את classBCD: אותו שינוי אחד ואותו מודל
  const p2 = clone(p); p2.air.classBCD = false; assert.deepEqual(S.diffSel(f.system, p2).map(x => x.key), ["air.controlled"]); assert.deepEqual(S.buildModel(res, Object.assign({}, f, { pilot: p2 }), cfg, INFO).air, m.air);
  // ביטול controlled ואז החזרתו: אין שינוי; ביטול classBCD בלבד (controlled נשאר): שינוי אחד על classBCD; ביטול airportEnv בלבד: שינוי אחד (classBCD אינו נגזר מ-airportEnv)
  assert.deepEqual(S.diffSel(f.system, Object.assign(clone(p), { air: Object.assign(clone(p.air), { controlled: true }) })), []);
  const p3 = clone(f.system); p3.air.classBCD = false; assert.deepEqual(S.diffSel(f.system, p3).map(x => x.key), ["air.classBCD"]); assert.deepEqual([S.buildModel(res, Object.assign({}, f, { pilot: p3 }), cfg, INFO).air.aec], [6]);
  // ההערה ב-docModel רק כשהמטיס ביטל את controlled: ביטול classBCD בלבד (controlled נשאר) הוא שינוי נפרד ומוצהר — הערה שאומרת "אינו נספר כשינוי נפרד" היא שקר במסמך המשפטי (מוטנט doc-note-noctrl); ביטול שניהם: ההערה כן (p2 לעיל)
  const m3 = S.buildModel(res, Object.assign({}, f, { pilot: p3 }), cfg, INFO), dm3 = S.docModel(m3), m2 = S.buildModel(res, Object.assign({}, f, { pilot: p2 }), cfg, INFO);
  assert.deepEqual([m3.pilotSel.air.controlled, m3.pilotSel.air.classBCD, m3.systemSel.air.classBCD, m3.changes.map(c => c.key)], [true, false, true, ["air.classBCD"]]);
  assert.ok(!allText(dm3).includes("בעקבות השינוי") && !allText(dm3).includes("אינו נספר כשינוי נפרד"), "אין הערת B/C/D כשהמטיס לא ביטל את controlled"); assert.equal(sec(dm3, 3).find(b => b.t === "table").rows.length, 1, "שורת שינוי אחת: classBCD");
  assert.ok(allText(S.docModel(m2)).includes(NOTE_BCD), "ביטול שני השדות: ההערה מופיעה"); assert.equal(allText(S.docModel(m2)).split(NOTE_BCD).length - 1, 1);
  const p4 = clone(f.system); p4.air.airportEnv = false; assert.deepEqual(S.diffSel(f.system, p4).map(x => x.key), ["air.airportEnv"], "ביטול סביבת שדה בלבד = שינוי אחד"); assert.equal(S.canonSel(p4).air.classBCD, true);
  // סימון classBCD בלי מרחב מבוקר במערכת (בנוי ידנית): אין שגיאה, אין שינוי, והערך האפקטיבי false
  const sys0 = SYS0(), p5 = clone(sys0); p5.air.classBCD = true; assert.deepEqual([S.validateSel(p5), S.diffSel(sys0, p5)], [[], []]);
  // ובמודל: ביטול ה-controlled בלי סביבת שדה (אין B/C/D במערכת): שינוי אחד, ללא הערת B/C/D
  const rn = mkRes(NO_AIRPORT), fn = stateFor(rn, {}, { declaration: DECL() }, cfg, null), pn = clone(fn.system); pn.air.controlled = false; const mn = S.buildModel(rn, Object.assign({}, fn, { pilot: pn }), cfg, INFO);
  assert.deepEqual(mn.changes.map(c => c.key), ["air.controlled"]); assert.ok(!secText(S.docModel(mn), 3).includes("בעקבות השינוי"));
});

test("buildModel: נתונים ישנים — ערכי המערכת חייבים להתאים ל-defaultSel(res, auto, cfg) הנוכחי, והזיהוי חייב להתאים לבקשה (שטח, כלי טיס/רדיוס, שדה תעופה, גובה, סוג הפעלה); הכול נכשל סגור (מוטנטים: stale-system, stale-area, stale-adjKm, stale-airport, stale-height, stale-vlos)", () => {
  const res = mkRes(NO_AIRPORT), f = stateFor(res), STALE = /נתונים ישנים/;
  assert.doesNotThrow(() => S.buildModel(res, f, cfg, {}), "בסיס תקין");
  const sub = (st, system) => Object.assign({}, st, { system });   // הבחירות של המטיס נשארות תקינות; רק ערכי המערכת "ישנים"
  // כל שדה בערכי המערכת: שינוי בשדה אחד (כאילו המערכת חושבה לבקשה אחרת) ← נדחה, ובהודעה מופיעה תווית השדה
  Object.entries(ALT).forEach(([k, v]) => { const sys = setKey(f.system, k, v); if (JSON.stringify(S.canonSel(sys)) === JSON.stringify(S.canonSel(f.system))) return; /* classBCD בלי מרחב מבוקר נגזר ל-false: אין שינוי קנוני */ assert.throws(() => S.buildModel(res, sub(f, sys), cfg, {}), STALE, k); });
  assert.equal(Object.keys(ALT).filter(k => JSON.stringify(S.canonSel(setKey(f.system, k, ALT[k]))) !== JSON.stringify(S.canonSel(f.system))).length >= 18, true, "רוב השדות נבדקו (ללא כפילות עם ערך המערכת)");
  { const rc = mkRes(NO_AIRPORT), fc = stateFor(rc, {}, {}, cfg, AIRCTRL); assert.throws(() => S.buildModel(rc, Object.assign({}, fc, { system: setKey(fc.system, "air.classBCD", true) }), cfg, {}), STALE, "classBCD (במרחב מבוקר) שונה בערכי המערכת"); }
  assert.throws(() => S.buildModel(res, sub(f, setKey(f.system, "density", 4)), cfg, {}), /צפיפות/);
  const sa = clone(f.system); sa.aircraft[0].speed = 24; assert.throws(() => S.buildModel(res, sub(f, sa), cfg, {}), STALE, "מפרט כלי טיס אחר"); const sb = clone(f.system); sb.aircraft = []; assert.throws(() => S.buildModel(res, sub(f, sb), cfg, {}), STALE, "בלי כלי טיס");
  const sc = clone(f.system); sc.aircraft.push({ name: "נוסף", dim: 1, speed: 10, mtom: 1, listed: false }); assert.throws(() => S.buildModel(res, sub(f, sc), cfg, {}), STALE, "כלי טיס נוסף שאינו בבקשה");
  // צי אחר בבקשה (המצב חושב לפני שהמטיס הוסיף כלי) ← נדחה
  assert.throws(() => S.buildModel(mkRes(NO_AIRPORT, { aircraft: [RTK.name, PRO.name] }), f, cfg, {}), STALE, "צי אחר");
  // סוג הפעלה אחר: המצב חושב ל-VLOS והבקשה BVLOS
  assert.throws(() => S.buildModel(mkRes(NO_AIRPORT, { vlos: false }), f, cfg, {}), /VLOS\/BVLOS/, "VLOS ← BVLOS");
  // הגדרות אחרות (ערך ברירת מחדל שונה) ← נדחה
  assert.throws(() => S.buildModel(res, f, cfgWith(c => { c.sora.defaults.windMs = 9; }), {}), STALE, "הגדרות שונות"); assert.throws(() => S.buildModel(res, f, cfgWith(c => { c.sora.aircraft[RTK.name].speed = 22; }), {}), STALE);
  // אזור אחר: אותו auto אך שטח שונה (רדיוס 500)
  const r500 = mkRes(NO_AIRPORT, { radius: 500 }); r500.R = 500; assert.throws(() => S.buildModel(r500, f, cfg, {}), /שטח האזור שבזיהוי האוטומטי אינו תואם/, "אזור אחר");
  // שדות הזיהוי עצמו: נחתכים בנפרד מערכי המערכת (המערכת נשארת תואמת ל-auto המשובש כדי לבודד את הבדיקה)
  const tamper = (mut, lab, msg) => { const a = clone(f.auto); mut(a); let sys; try { sys = S.defaultSel(res, a, cfg); } catch (e) { sys = f.system; } assert.throws(() => S.buildModel(res, Object.assign({}, f, { auto: a, system: sys, pilot: clone(sys) }), cfg, {}), msg, lab); };
  tamper(a => { a.adjacent.adjKm = 7; }, "adjKm", /רדיוס האזור הסמוך שבזיהוי האוטומטי אינו תואם/); tamper(a => { a.facts.areaKm2 = a.facts.areaKm2 + 0.01; }, "areaKm2", /שטח האזור/); tamper(a => { delete a.facts; }, "facts חסר", /שטח האזור/);
  tamper(a => { a.air.airportEnv = true; }, "airportEnv", /סביבת שדה התעופה שבזיהוי האוטומטי אינה תואמת/); tamper(a => { a.air.above500ft = true; }, "above500ft", /הגובה ביחס ל-500 רגל שבזיהוי האוטומטי אינו תואם/);
  tamper(a => { delete a.air; }, "air חסר", /נתונים ישנים|תוצאת הזיהוי/); tamper(a => { delete a.adjacent; }, "adjacent חסר", /נתונים ישנים|תוצאת הזיהוי/);
  // גובה: המצב חושב ל-80 מ׳ (מתחת ל-500 רגל), הבקשה כעת 200 מ׳
  assert.throws(() => S.buildModel(mkRes(NO_AIRPORT, { heightM: 200 }), f, cfg, {}), /500 רגל/, "גובה אחר");
  // סביבת שדה: המצב חושב בלי שדות, הבקשה כעת עם שדה קרוב
  assert.throws(() => S.buildModel(mkRes({ airfields: [{ name: "קרוב", type: "aerodrome", d: 1000 }] }), f, cfg, {}), STALE, "שדה חדש");
  // auto חסר / ריק / לא שלם / לא אובייקט
  assert.throws(() => S.buildModel(res, Object.assign({}, f, { auto: undefined }), cfg, {}), /חסר state\.auto/); assert.throws(() => S.buildModel(res, Object.assign({}, f, { auto: null }), cfg, {}), /חסר state\.auto/); assert.throws(() => S.buildModel(res, Object.assign({}, f, { auto: "x" }), cfg, {}), /חסר state\.auto/);
  // הודעה מדויקת: זיהוי שלא הושלם נדחה בבדיקת השלמות עצמה (מוטנט stale-complete: בלי הבדיקה, הכשל היה מגיע רק מ-defaultSel עם הודעה אחרת); זיהוי "שלם" אך חסר ← "אינו תקין"
  [{}, { complete: false }, { complete: "true" }, Object.assign(clone(f.auto), { complete: false })].forEach((a, i) => assert.throws(() => S.buildModel(res, Object.assign({}, f, { auto: a }), cfg, {}), /נתונים ישנים — תוצאת הזיהוי האוטומטי חסרה או לא הושלמה/, "auto לא שלם " + i));
  assert.throws(() => S.buildModel(res, Object.assign({}, f, { auto: { complete: true } }), cfg, {}), /נתונים ישנים — תוצאת הזיהוי האוטומטי אינה תקינה/, "auto שלם אך חסר");
  // שינויי מטיס אינם "נתונים ישנים": ה-pilot חופשי, רק ה-system נבדק
  assert.doesNotThrow(() => S.buildModel(res, stateFor(res, { density: 4, windMs: 10 }, { declaration: DECL() }), cfg, {}));
});

const near6 = (x, v) => Math.abs(x - v) < 6;   // pnode משתמש ב-DLAT מקורב (שגיאה עד ~0.01%): מרחבי הבדיקה בטווח של מטרים
test("autoDetect: adjacent.nearest — לכל דרגה 3/4/5 המרחק מקצה האזור לישוב הקרוב ביותר שדרגתו לפחות כזו (עד 35 ק״מ; null = אין), ודרגת האזור הסמוך נגזרת ממנו (מוטנטים: nearest-no-row-ge, nearest-35km, adjrow-lt, adjrow-null-falsy)", () => {
  const res = mkRes(NO_AIRPORT), nr = (places, c) => detect(res, scanOf(0, places), c || cfg, AIRFREE).adjacent.nearest;
  assert.deepEqual(nr([]), [{ row: 3, dEdgeM: null }, { row: 4, dEdgeM: null }, { row: 5, dEdgeM: null }]);
  let n = nr([pnode("village", "כפר", 3000)]); assert.deepEqual(n.map(x => x.row), [3, 4, 5]); assert.ok(near6(n[0].dEdgeM, 2800), String(n[0].dEdgeM)); assert.deepEqual([n[1].dEdgeM, n[2].dEdgeM], [null, null], "כפר = דרגה 3 בלבד");
  n = nr([pnode("village", "כפר", 3000), pnode("town", "עיירה", 9000), pnode("city", "עיר", 20000)]); assert.ok(near6(n[0].dEdgeM, 2800) && near6(n[1].dEdgeM, 8800) && near6(n[2].dEdgeM, 19800), JSON.stringify(n));
  n = nr([pnode("city", "עיר רחוקה", 36200), pnode("city", "עיר קרובה יותר", 34500)]); assert.ok(near6(n[2].dEdgeM, 34300), "מעבר ל-35 ק״מ מקצה האזור אינו נספר: " + JSON.stringify(n)); assert.deepEqual([n[0].dEdgeM === n[2].dEdgeM, n[1].dEdgeM === n[2].dEdgeM], [true, true], "עיר מקיימת את כל הדרגות");
  assert.deepEqual(nr([pnode("city", "עיר רחוקה", 36200)]).map(x => x.dEdgeM), [null, null, null]);
  n = nr([pnode("hamlet", "כפר קטן", 500), pnode("hamlet", "כפר קטן עם אוכלוסייה", 4000, { population: "50000" }), pnode("hamlet", "כפר קטן גדול", 12000, { population: "150000" })]); assert.ok(near6(n[0].dEdgeM, 3800) && near6(n[1].dEdgeM, 3800) && near6(n[2].dEdgeM, 11800), "אוכלוסייה בתג מעלה את דרגת הישוב (50,000 ← דרגה 4; 150,000 ← דרגה 5): " + JSON.stringify(n));
  assert.deepEqual(nr([pnode("hamlet", "כפר קטן", 500)]).map(x => x.dEdgeM), [null, null, null], "דרגה 2 אינה בטבלה (אינה עולה על דרגת האזור המינימלית)");
  n = nr([pnode("city", "בתוך", 100)]); assert.deepEqual(n.map(x => x.dEdgeM), [0, 0, 0], "ישוב בתוך האזור: מרחב 0 (לא null)");
  // דרגת האזור הסמוך נגזרת מאותה טבלה: ישוב ברדיוס (≤ adjKm) מעלה, ישוב מעבר לרדיוס — לא; ו-scanMax = אותה פונקציה ברדיוס 35 ק״מ
  const d = places => detect(res, scanOf(0, places), cfg, AIRFREE).adjacent; assert.deepEqual([d([pnode("city", "ע", 4900)]).row, d([pnode("city", "ע", 5300)]).row, d([pnode("city", "ע", 5300)]).scanMax.row], [5, 2, 5], "עיר ב-4.7 ק״מ מקצה האזור ← 5; ב-5.1 ← 2 (ו-5 ב-scanMax)");
  assert.deepEqual(d([pnode("town", "ע", 4900), pnode("city", "ע2", 20000)]).row, 4); const dd = d([]); assert.deepEqual([dd.nearest.length, dd.row], [3, 2]);
  assert.equal(detect(res, null, cfg, AIRFREE).adjacent.nearest, null, "סריקה חסרה: אין nearest");
});

test("buildModel: כיסוי האזור הסמוך — צי המטיס דורש רדיוס גדול מהרדיוס שהוערך ← הצפיפות מחושבת במדויק לרדיוס הנדרש מרשימת הישובים שנסרקו (לא הישוב הצפוף ביותר ב-35 ק״מ); חסם שמרני רק כשהחישוב אינו אפשרי; ערך מטיס השווה לערך המערכת אינו שינוי ולכן מועלה; הניסוח מבחין בין הרדיוס שנסרק לרדיוס שהוערך (מוטנטים: coverage-gt, cov-exact-scanmax, cov-always-raise, cov-pilot-eq, cov-no-warn-gate, cov-scanmax-missing)", () => {
  const res = mkRes(NO_AIRPORT), CITY = [pnode("city", "רחוקה", 9000)];
  const mk = (places, over, o) => { o = o || {}; const a = S.autoDetect(res, scanOf(5, places), cfg, AIRFREE), sys = S.defaultSel(res, a, cfg); if (o.mutAuto) o.mutAuto(a); const pil = clone(sys); pil.aircraft[0].speed = o.speed == null ? 23 : o.speed; Object.assign(pil, over || {}); return { sys, a, m: S.buildModel(res, { system: sys, pilot: pil, auto: a, declaration: DECL() }, cfg, {}) }; };
  const HEAD = (req, ev, sc) => "כלי הטיס שנבחרו מחייבים רדיוס אזור סמוך של " + req + " ק״מ, אך הצפיפות באזור הסמוך הוערכה לרדיוס של " + ev + " ק״מ בלבד (סריקת הישובים כיסתה " + sc + " ק״מ).";
  const a0 = S.autoDetect(res, scanOf(5, CITY), cfg, AIRFREE); assert.deepEqual([a0.adjacent.adjKm, a0.adjacent.adjPop, a0.adjacent.scanMax], [5, 500, { row: 5, adjPop: 50000, km: 35 }], "המערכת העריכה 5 ק״מ; עיר ב-8.8 ק״מ מקצה האזור נספרת רק בגבול 35");
  const rowOf = m => { const kv = sec(S.docModel(m), 8).find(b => b.t === "kv"); return kv.rows.find(r => r[0] === "כיסוי הסריקה של האזור הסמוך"); };
  // אין פער: בלי adjCoverage ובלי אזהרה, גם כשהרדיוס הנדרש שווה בדיוק (5 = 5) ובטווח המהירויות עד 27.7 מ/ש׳ (4.99 ק״מ ← 5)
  [23, 27, 27.7].forEach(sp => { const { m } = mk(CITY, {}, { speed: sp }); assert.equal(m.adjCoverage, null, "מהירות " + sp); assert.deepEqual([m.adjKm, m.adjPop, m.warnings.length], [5, 500, 0]); assert.equal(rowOf(m), undefined, "אין שורת כיסוי במסמך"); });
  // פער קטן (27.78 ← 5.0004 ק״מ; 28 ← 5.04): העיר ב-8.8 ק״מ מחוץ לרדיוס הנדרש ← החישוב המדויק משאיר 500: אין העלאה, אין אזהרה, והשורה במסמך מציינת זאת
  [[27.78, "5", 5.0004], [28, "5.04", 5.04]].forEach(([sp, reqTxt, req]) => { const { m } = mk(CITY, {}, { speed: sp });
    assert.deepEqual(m.adjCoverage, { requiredKm: m.adjKm, evaluatedKm: 5, scannedKm: 35, basis: "exact", systemPop: 500, requiredPop: 500, pilotPop: 500, usedPop: 500, raised: false, pilotSet: false, pilotBelow: false }, "מהירות " + sp); assert.ok(Math.abs(m.adjKm - req) < 1e-9);
    assert.deepEqual([m.adjPop, m.warnings.length], [500, 0], "אין אזהרה כשאין מה לסמן"); assert.deepEqual(rowOf(m), ["כיסוי הסריקה של האזור הסמוך", HEAD(reqTxt, "5", "35") + " לפי הישובים שנסרקו, ברדיוס הנדרש: הצפיפות באזור הסמוך נשארת ״פחות מ-500 איש/קמ״ר״."]); });
  // מהירות 60 (10.8 ק״מ), העיר ב-8.8 ק״מ בתוך הרדיוס הנדרש ← הועלתה ל-50000; Containment לפי הצפיפות האפקטיבית; אזהרה ושורה במסמך
  const { m } = mk(CITY, { density: 0 }, { speed: 60 });
  assert.deepEqual(m.adjCoverage, { requiredKm: 10.8, evaluatedKm: 5, scannedKm: 35, basis: "exact", systemPop: 500, requiredPop: 50000, pilotPop: 500, usedPop: 50000, raised: true, pilotSet: false, pilotBelow: false }); assert.equal(m.adjPop, 50000, "m.adjPop אפקטיבי"); assert.equal(m.adjKm, 10.8);
  assert.deepEqual([m.sail, m.cont.level, m.cont.key, m.feasible], ["II", "X", "t11", false], "עם 500: M; עם 50000: X"); assert.equal(S.containment(m.uas[0].col, "II", 500, "under40k", false, m.uas[0]).level, "M");
  const RAISED = HEAD("10.8", "5", "35") + " לפי הישובים שנסרקו, ברדיוס הנדרש: הצפיפות באזור הסמוך הועלתה מ״פחות מ-500 איש/קמ״ר״ ל״פחות מ-50,000 איש/קמ״ר״ (הישוב הצפוף ביותר ברדיוס 10.8 ק״מ).";
  assert.equal(m.warnings.length, 2); assert.equal(m.warnings[0], RAISED); assert.ok(!m.warnings[0].includes("הסריקה האוטומטית כיסתה"), "הניסוח הישן (רדיוס שנסרק = רדיוס שהוערך) הוסר");
  const dm = S.docModel(m), kv = sec(dm, 8).find(b => b.t === "kv"); assert.deepEqual(kv.rows[2], ["כיסוי הסריקה של האזור הסמוך", RAISED]);
  assert.ok(kv.rows[1][1].includes("פחות מ-50,000 איש/קמ״ר"), "ערכי האזור הסמוך במסמך הם האפקטיביים"); assert.ok(sec(dm, 8).some(b => b.t === "p" && b.text.includes(S.TEXT.adjLimit)), "הגבלת נקודת המרכז — מגבלת השיטה של הערכת האזור הסמוך — בגוף סעיף 8 בקובץ");
  // דיוק מול הישוב הצפוף ביותר ב-35 ק״מ: עיירה (דרגה 4) ברדיוס ועיר (דרגה 5) רחוקה ← 5,000 ולא 50,000; עיר מחוץ לרדיוס אינה מעלה כלל (גם ב-12 ק״מ וגם ב-29.8 ק״מ)
  const g = mk([pnode("town", "עיירה", 7000), pnode("city", "עיר", 20000)], { density: 0 }, { speed: 60 }); assert.deepEqual([g.a.adjacent.scanMax.adjPop, g.m.adjCoverage.requiredPop, g.m.adjPop, g.m.cont.level], [50000, 5000, 5000, "H"], "הצפיפות המדויקת לרדיוס 10.8 ק״מ: 5,000 (scanMax = 50,000 אינו בשימוש)");
  [12000, 30000].forEach(north => { const r = mk([pnode("city", "רחוקה", north)], { density: 0 }, { speed: 60 }); assert.deepEqual([r.m.adjPop, r.m.adjCoverage.raised, r.m.adjCoverage.basis, r.m.cont.level, r.m.warnings.length], [500, false, "exact", "M", 0], "עיר ב-" + north + " מ׳ מחוץ ל-10.8 ק״מ"); });
  // גבול הרדיוס הנדרש (10.8 ק״מ): ישוב ב-10.7 ק״מ מקצה האזור ← מעלה; ב-10.9 ק״מ ← לא
  assert.equal(mk([pnode("city", "פנים", 10901)], {}, { speed: 60 }).m.adjPop, 50000, "10.7 ק״מ"); assert.equal(mk([pnode("city", "חוץ", 11101)], {}, { speed: 60 }).m.adjPop, 500, "10.9 ק״מ");
  // כלל המטיס (ההעלאה חלה על הערך הנגזר מהמערכת בלבד): ערך השווה לערך המערכת (500) אינו שינוי ← מועלה; ערך אחר (גבוה או נמוך) הוא שינוי מוצהר ← נשאר
  assert.equal(mk(CITY, { density: 0, adjPop: 500 }, { speed: 60 }).m.adjPop, 50000, "אישור ערך המערכת = לא נגע");
  [[5000, "H", true], [50, "L", true]].forEach(([pop, lvl]) => { const r = mk(CITY, { density: 0, adjPop: pop }, { speed: 60 }).m;
    assert.deepEqual(r.adjCoverage, { requiredKm: 10.8, evaluatedKm: 5, scannedKm: 35, basis: "exact", systemPop: 500, requiredPop: 50000, pilotPop: pop, usedPop: pop, raised: false, pilotSet: true, pilotBelow: true }, "adjPop " + pop); assert.equal(r.adjPop, pop); assert.equal(r.cont.level, lvl);
    assert.equal(r.warnings[0], HEAD("10.8", "5", "35") + " הצפיפות באזור הסמוך נשארה כפי שנקבעה על ידי המפעיל (״" + S.popHe(pop) + "״). לפי הישובים שנסרקו, ברדיוס הנדרש הערך הנגזר מנתוני הסריקה הוא ״פחות מ-50,000 איש/קמ״ר״."); assert.deepEqual(rowOf(r), ["כיסוי הסריקה של האזור הסמוך", r.warnings[0]]); });
  // ערך מטיס גבוה מהנדרש (ללא הגבלה, גם בקידוד JSON null / "unlimited"): נשאר; אין אזהרת כיסוי (ערך המטיס אינו נמוך מהנגזר), אך השורה במסמך קיימת
  [Infinity, null, "unlimited"].forEach(v => { const r = mk(CITY, { density: 0, adjPop: v }, { speed: 60 }).m; assert.deepEqual([r.adjPop, r.adjCoverage.pilotSet, r.adjCoverage.pilotBelow, r.adjCoverage.raised], [Infinity, true, false, false], String(v)); assert.ok(r.warnings.every(w => !w.includes("כלי הטיס שנבחרו מחייבים")), "אין אזהרת כיסוי: " + String(v));
    assert.equal(rowOf(r)[1], HEAD("10.8", "5", "35") + " הצפיפות באזור הסמוך נשארה כפי שנקבעה על ידי המפעיל (״ללא הגבלה״).", String(v)); });
  // אין ישוב ברדיוס הנדרש ואישור ערך המערכת: נשאר 500 (המטיס אינו "תקוע" בערך מועלה)
  assert.deepEqual([mk([pnode("city", "רחוקה", 30000)], { density: 0, adjPop: 500 }, { speed: 60 }).m.adjPop, mk([], { density: 0 }, { speed: 60 }).m.adjCoverage.requiredPop], [500, 500]);
  // חסם שמרני — רק כשהחישוב המדויק אינו אפשרי: scanMax חסר / לא תקין / אינו מכסה את הרדיוס ← ללא הגבלה; nearest חסר או פגום (scanMax תקין) ← הישוב הצפוף ביותר ב-35 ק״מ
  [a => { delete a.adjacent.scanMax; }, a => { a.adjacent.scanMax = null; }, a => { a.adjacent.scanMax = { adjPop: 123 }; }, a => { a.adjacent.scanMax = "x"; }, a => { a.adjacent.scanMax.km = 10; }, a => { a.adjacent.scanMax.km = "35"; }].forEach((mutAuto, i) => { const r = mk(CITY, {}, { speed: 60, mutAuto }).m; assert.equal(r.adjPop, Infinity, "scanMax " + i); assert.deepEqual([r.adjCoverage.basis, r.adjCoverage.requiredPop, r.adjCoverage.usedPop, r.adjCoverage.raised], ["conservative", Infinity, Infinity, true]); assert.ok(r.adjCoverage.scannedKm === 5 || r.adjCoverage.scannedKm === 10, "scanned " + r.adjCoverage.scannedKm);
    assert.ok(r.warnings[0].includes("לא ניתן היה לחשב את הצפיפות ברדיוס הנדרש מנתוני הסריקה") && r.warnings[0].includes("אין נתוני סריקה לרדיוס הנדרש"), r.warnings[0]); assert.ok(!BAD_TEXT.test(r.warnings.join("\n") + allText(S.docModel(r))), "אין Infinity בטקסט: scanMax " + i); });
  const bad = [a => { delete a.adjacent.nearest; }, a => { a.adjacent.nearest = null; }, a => { a.adjacent.nearest = []; }, a => { a.adjacent.nearest = "x"; }, a => { a.adjacent.nearest[1].row = 5; }, a => { a.adjacent.nearest.reverse(); }, a => { a.adjacent.nearest[0].dEdgeM = -1; }, a => { a.adjacent.nearest[2].dEdgeM = NaN; }, a => { a.adjacent.nearest[2].dEdgeM = "100"; }, a => { a.adjacent.nearest[0] = null; }, a => { a.adjacent.nearest.pop(); }, a => { delete a.adjacent.nearest[2].dEdgeM; }];
  bad.forEach((mutAuto, i) => { const r = mk(CITY, {}, { speed: 60, mutAuto }).m; assert.deepEqual([r.adjCoverage.basis, r.adjCoverage.requiredPop, r.adjPop, r.adjCoverage.raised], ["conservative", 50000, 50000, true], "nearest " + i);
    assert.equal(r.warnings[0], HEAD("10.8", "5", "35") + " לא ניתן היה לחשב את הצפיפות ברדיוס הנדרש מנתוני הסריקה, ולכן הצפיפות באזור הסמוך הועלתה מ״פחות מ-500 איש/קמ״ר״ ל״פחות מ-50,000 איש/קמ״ר״ (הנחה שמרנית: הישוב הצפוף ביותר ברדיוס 35 ק״מ).", "nearest " + i); });
  // חסם שמרני + ערך מטיס: נשאר; נמוך מהחסם ← אזהרה; שווה/גבוה ממנו ← בלי אזהרה
  let r = mk(CITY, { adjPop: 5000 }, { speed: 60, mutAuto: a => { delete a.adjacent.scanMax; } }).m; assert.deepEqual([r.adjPop, r.adjCoverage.pilotBelow, r.adjCoverage.raised], [5000, true, false]); assert.ok(r.warnings[0].includes("אינה נשענת על סריקה של הרדיוס הנדרש"), r.warnings[0]);
  r = mk(CITY, { adjPop: Infinity }, { speed: 60, mutAuto: a => { delete a.adjacent.scanMax; } }).m; assert.deepEqual([r.adjPop, r.adjCoverage.pilotBelow], [Infinity, false]); assert.ok(r.warnings.every(w => !w.includes("כלי הטיס שנבחרו מחייבים")));
  r = mk(CITY, { adjPop: 50000 }, { speed: 60, mutAuto: a => { delete a.adjacent.nearest; } }).m; assert.deepEqual([r.adjCoverage.basis, r.adjCoverage.pilotBelow, r.adjCoverage.pilotSet], ["conservative", false, true]);
  // מערך nearest תקין בלי ישוב ברדיוס ← אין העלאה גם כש-scanMax גבוה (nearest הוא המקור, scanMax רק חסם)
  assert.equal(mk(CITY, {}, { speed: 60, mutAuto: a => { a.adjacent.nearest.forEach(x => { x.dEdgeM = null; }); } }).m.adjPop, 500, "nearest תקין עדיף על scanMax");
  // צי לא מוכר: המערכת העריכה 35 ק״מ ← אין פער בשום מהירות
  const ur = mkRes(NO_AIRPORT, { aircraft: ["כלי לא מוכר"] }), ua = S.autoDetect(ur, scanOf(5, CITY), cfg, AIRFREE), us = S.defaultSel(ur, ua, cfg), up = clone(us); up.aircraft[0] = UA("כלי לא מוכר", 2, 100, 20);
  const um = S.buildModel(ur, { system: us, pilot: up, auto: ua, declaration: DECL() }, cfg, {}); assert.equal(ua.adjacent.adjKm, 35); assert.deepEqual([um.adjCoverage, um.adjKm], [null, 18]);
});

test("buildModel: הצפיפות המדויקת לרדיוס הנדרש שווה לסיווג autoDetect של מערכת שהצי שלה היה מחייב אותו רדיוס — הצלבה על סריקות אקראיות ומהירויות שונות (מוטנט: cov-exact-scanmax / adjRowAt עם <)", () => {
  let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, pick = a => a[Math.floor(rnd() * a.length)];
  const res = mkRes(NO_AIRPORT), types = ["city", "town", "suburb", "village", "hamlet", "neighbourhood"], pops = [undefined, "300", "5000", "60000", "900000"]; let checked = 0, raisedN = 0;
  for (let t = 0; t < 60; t++) {
    const places = Array.from({ length: Math.floor(rnd() * 6) }, () => { const tags = pick(pops) ? { population: pick(pops) } : {}; return pnode(pick(types), "ישוב" + t, 200 + Math.floor(rnd() * 44000), tags); });
    const scan = scanOf(pick([0, 5, 50, 340]), places), a = S.autoDetect(res, scan, cfg, AIRFREE), sys = S.defaultSel(res, a, cfg);
    [28, 40, 60, 100, 150, 195, 250].forEach(sp => {
      const cs = cfgWith(c => { c.sora.aircraft[RTK.name].speed = sp; }), as = S.autoDetect(res, scan, cs, AIRFREE), p = clone(sys); p.aircraft[0].speed = sp;
      const m = S.buildModel(res, { system: sys, pilot: p, auto: a, declaration: DECL() }, cfg, {}); assert.equal(as.adjacent.adjKm, m.adjKm, "אותו רדיוס נדרש");
      assert.equal(m.adjCoverage.requiredPop, as.adjacent.adjPop, "t" + t + " sp" + sp + ": הצפיפות לרדיוס " + m.adjKm + " ק״מ"); assert.equal(m.adjPop, as.adjacent.adjPop); assert.equal(m.adjCoverage.basis, "exact"); checked++; if (m.adjCoverage.raised) raisedN++;
    });
  }
  assert.equal(checked, 420); assert.ok(raisedN > 40 && raisedN < checked, "הפיזור כולל מקרי העלאה ומקרי אי-העלאה: " + raisedN);
});

test("מצב המטיס שורד JSON: adjPop = Infinity (ללא הגבלה) נשמר כ-null ומתקבל כ-Infinity — validateSel / canonSel / buildModel / diffSel; ערך חסר לגמרי נדחה (מוטנטים: popin-null, popin-unlimited, canon-no-popin, fmt-no-popin)", () => {
  assert.equal(JSON.stringify({ x: Infinity }), '{"x":null}', "הנחת היסוד: JSON הופך Infinity ל-null");
  const res = mkRes(NO_AIRPORT), f = stateFor(res, { adjPop: Infinity }, { declaration: DECL() }), rt = JSON.parse(JSON.stringify(f)); assert.equal(rt.pilot.adjPop, null, "אחרי הסבב: null");
  assert.deepEqual(S.validateSel(rt.pilot), []); assert.equal(S.canonSel(rt.pilot).adjPop, Infinity); assert.equal(S.canonSel(Object.assign({}, rt.pilot, { adjPop: "unlimited" })).adjPop, Infinity); assert.equal(S.canonSel(Object.assign({}, rt.pilot, { adjPop: 5000 })).adjPop, 5000);
  const m1 = S.buildModel(res, f, cfg, INFO), m2 = S.buildModel(res, rt, cfg, INFO); assert.deepEqual(m2, m1, "אותו מודל לפני ואחרי הסבב"); assert.equal(m2.adjPop, Infinity); assert.deepEqual(m2.changes.map(c => c.key), ["adjPop"]); assert.deepEqual([m2.changes[0].systemHe, m2.changes[0].pilotHe], ["פחות מ-500 איש/קמ״ר", "ללא הגבלה"]);
  assert.deepEqual(S.diffSel(rt.system, rt.pilot).map(c => c.key), ["adjPop"]); assert.equal(S.diffSel(f.pilot, rt.pilot).length, 0, "Infinity ו-null שווים"); assert.equal(S.fmtVal("adjPop", null), "ללא הגבלה"); assert.equal(S.fmtVal("adjPop", "unlimited"), "ללא הגבלה"); assert.equal(S.fmtVal("adjPop", undefined), "—");
  // המודל והמסמך מהמצב ששוחזר: זהים, ובלי null/Infinity בטקסט
  assert.deepEqual(S.docModel(m2), S.docModel(m1)); assert.ok(!BAD_TEXT.test(allText(S.docModel(m2)).replace(/ללא הגבלה/g, "")), "אין Infinity/null בטקסט");
  // כל המצב (system, pilot, auto, declaration) שורד JSON, וגם החתימה (אינה תלויה בבחירות)
  const rt2 = JSON.parse(JSON.stringify(rt)); assert.deepEqual(rt2, rt, "סבב שני יציב"); assert.deepEqual(S.buildModel(res, rt2, cfg, INFO), m1);
  // system בקידוד JSON (ערך המערכת ללא הגבלה, בנוי ידנית): אותה השוואת עדכניות — בלי "נתונים ישנים" כוזב
  const a = clone(f.auto); a.adjacent.adjPop = Infinity; const sysI = S.defaultSel(res, a, cfg), pI = clone(sysI), stI = { system: sysI, pilot: pI, auto: a }, rtI = JSON.parse(JSON.stringify(stI)); assert.equal(rtI.system.adjPop, null);
  assert.deepEqual(S.buildModel(res, rtI, cfg, INFO).changes, [], "system ו-pilot ב-null: בלי שינוי"); assert.equal(S.buildModel(res, rtI, cfg, INFO).adjPop, Infinity);
  // ערך חסר (undefined) / לא תקין נדחים; ושאר הערכים התקפים אינם משתנים
  [undefined, NaN, "0", 0, 123, -1, "inf", "UNLIMITED", [], {}].forEach(v => assert.ok(S.validateSel(Object.assign(SYS0(), { adjPop: v })).some(e => /צפיפות הממוצעת/.test(e)), "נדחה: " + String(v)));
  assert.throws(() => S.buildModel(res, Object.assign({}, rt, { pilot: Object.assign({}, rt.pilot, { adjPop: "x" }) }), cfg, INFO), /צפיפות הממוצעת/);
  const miss = clone(rt.pilot); delete miss.adjPop; assert.throws(() => S.buildModel(res, Object.assign({}, rt, { pilot: miss }), cfg, INFO), /צפיפות הממוצעת/, "מפתח adjPop שנעלם ≠ null");
});

/* ---------- signature: מזהה יציב של כל מה שערכי המערכת תלויים בו (לביטול מצב בממשק) ---------- */
test("signature: פורמט, דטרמיניזם, יציבות מול סדר/מפתחות/שדות לא רלוונטיים, ושינוי בכל קלט שערכי המערכת תלויים בו (מוטנטים: חלק חסר בחתימה — שדות תעופה / סריקה / airCheck / הגדרות / אזור / גובה)", () => {
  const pts = [[32.1, 34.8], [32.1, 34.85], [32.15, 34.85]];
  const res0 = () => mkRes({ airfields: [{ name: "הרצליה", type: "aerodrome", d: 2500, icao: "LLHZ" }, { name: "פעיל", type: "heliport", d: 4000 }] }, { aircraft: [PRO.name, RTK.name] }), scan0 = () => scanOf(340, [pnode("village", "כפר", 3000), pnode("town", "עיירה", 100)], [venue("stadium", "אצטדיון")]);
  const AC = () => ({ controlled: false, modeS: false, ctr: [], source: "AIP בדיקה", modeSRef: "ENR 2.2", reasons: ["Mode-S", "א", "ב"], gaps: ["פער"], complete: true, lowerFtAgl: null });
  const sig = (r, s, c, a) => S.signature(r === undefined ? res0() : r, s === undefined ? scan0() : s, c === undefined ? cfg : c, a === undefined ? AC() : a), B = sig();
  assert.match(B, /^sora1-[0-9a-z]+-[0-9a-f]{32}$/); assert.equal(sig(), B, "דטרמיניסטי"); assert.equal(typeof B, "string");
  // יציב: סדר כלי הטיס / רווחים וכפילות בשם; סדר מפתחות באובייקטים; שדות לא רלוונטיים בבקשה ובהגדרות; מפתחות לא מוכרים ב-airCheck
  const same = (lab, x) => assert.equal(x, B, lab);
  same("סדר צי", sig(mkRes({ airfields: res0().airfields }, { aircraft: [RTK.name, PRO.name] }))); same("רווחים וכפילות", sig(mkRes({ airfields: res0().airfields }, { aircraft: [" " + RTK.name, PRO.name + " ", RTK.name] })));
  same("שם אתר / מבקש / מטרה", sig(mkRes({ airfields: res0().airfields }, { aircraft: [PRO.name, RTK.name], siteName: "אחר", requesterName: "מישהו", purpose: "אחרת" })));
  const rev = o => Array.isArray(o) ? o.map(rev) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).reverse().map(([k, v]) => [k, rev(v)])) : o;
  same("סדר מפתחות בסריקה", sig(undefined, rev(scan0()))); same("סדר מפתחות ב-airCheck", sig(undefined, undefined, undefined, rev(AC()))); same("מפתחות לא מוכרים ב-airCheck", sig(undefined, undefined, undefined, Object.assign(AC(), { extra: { x: 1 }, ok: true, hint: "h" })));
  same("הגדרות לא רלוונטיות", sig(undefined, undefined, cfgWith(c => { c.purposes = ["x"]; c.sora.aircraft["DJI Mini 3"] = { dim: 0.3, speed: 16, mtom: 0.249 }; c.sora.override_declaration.text = "נוסח אחר"; })));
  same("כלי טיס ברשימה שאינו בבקשה", sig(undefined, undefined, cfgWith(c => { c.sora.aircraft["Other"] = { dim: 2, speed: 30, mtom: 5 }; })));
  assert.equal(S.signature(res0(), scan0(), cfg, undefined), S.signature(res0(), scan0(), cfg, null), "undefined ≡ null"); assert.notEqual(S.signature(res0(), scan0(), cfg, undefined), B, "airCheck נוכח ≠ חסר");
  ["x", 5, true, [], [1]].forEach(bad => assert.equal(sig(undefined, undefined, undefined, bad), S.signature(res0(), scan0(), cfg, "x"), "כל airCheck לא תקין שקול (כולם נזנחים באותו אופן)")); assert.notEqual(sig(undefined, undefined, undefined, "x"), S.signature(res0(), scan0(), cfg, null), "לא תקין ≠ חסר (ההערה בנימוקים שונה)");
  // משתנה: כל קלט שערכי המערכת תלויים בו
  const R = f => { const r = res0(); f(r); return r; }, C = f => cfgWith(f), A = f => { const a = AC(); f(a); return a; }, SC = f => { const s = scan0(); f(s); return s; };
  assert.equal(sig(R(r => { r.inp.vlos = "true"; })), sig(R(r => { r.inp.vlos = false; })), "vlos שאינו true בדיוק ≡ BVLOS (כמו ב-buildModel)");
  const diffs = {
    "מרכז lat": sig(R(r => { r.inp.lat += 0.001; })), "מרכז lon": sig(R(r => { r.inp.lon += 0.001; })), "רדיוס": sig(R(r => { r.inp.radius = 300; r.R = 300; })), "R בלבד": sig(R(r => { r.R = 201; })),
    "גובה": sig(R(r => { r.inp.heightM = 81; })), "גובה חוצה 500 רגל": sig(R(r => { r.inp.heightM = 160; })), "VLOS": sig(R(r => { r.inp.vlos = false; })),
    "כלי נוסף": sig(R(r => { r.inp.aircraft.push(T100.name); })), "כלי הוסר": sig(R(r => { r.inp.aircraft = [RTK.name]; })), "כלי אחר": sig(R(r => { r.inp.aircraft = [PRO.name, "אחר"]; })), "בלי כלי": sig(R(r => { r.inp.aircraft = []; })),
    "מפרט כלי בהגדרות": sig(undefined, undefined, C(c => { c.sora.aircraft[RTK.name].speed = 24; })), "מפרט dim": sig(undefined, undefined, C(c => { c.sora.aircraft[PRO.name].dim = 0.5; })), "מפרט mtom": sig(undefined, undefined, C(c => { c.sora.aircraft[PRO.name].mtom = 1.2; })),
    "שדה נוסף": sig(R(r => { r.airfields.push({ name: "חדש", type: "aerodrome", d: 9000 }); })), "מרחק שדה": sig(R(r => { r.airfields[0].d = 2501; })), "שם שדה": sig(R(r => { r.airfields[0].name = "אחר"; })), "סוג שדה": sig(R(r => { r.airfields[0].type = "helipad"; })), "שדה לא פעיל": sig(R(r => { r.airfields[0].inactive = true; })), "icao": sig(R(r => { r.airfields[0].icao = "LLXX"; })), "בלי שדות": sig(R(r => { r.airfields = []; })), "שדות חסרים": sig(R(r => { delete r.airfields; })),
    "מבנים": sig(undefined, SC(s => { s.buildings.count = 341; })), "ישוב נוסף": sig(undefined, SC(s => { s.places.push({ place: "city", name: "ג", lat: 32.2, lon: 34.8, pop: null }); })), "סוג ישוב": sig(undefined, SC(s => { s.places[0].place = "city"; })), "אוכלוסיית ישוב": sig(undefined, SC(s => { s.places[0].pop = 1000; })), "מקום התקהלות": sig(undefined, SC(s => { s.venues = []; })), "שם מקום": sig(undefined, SC(s => { s.venues[0].name = "אחר"; })), "osmBase": sig(undefined, SC(s => { s.osmBase = "2028-01-01T00:00:00Z"; })), "סריקה לא שלמה": sig(undefined, SC(s => { s.complete = false; s.problems = ["x"]; })), "בלי סריקה": sig(undefined, null),
    "controlled": sig(undefined, undefined, undefined, A(a => { a.controlled = true; })), "modeS": sig(undefined, undefined, undefined, A(a => { a.modeS = true; })), "source": sig(undefined, undefined, undefined, A(a => { a.source = "AIP אחר"; })), "modeSRef": sig(undefined, undefined, undefined, A(a => { a.modeSRef = "אחר"; })), "reasons": sig(undefined, undefined, undefined, A(a => { a.reasons[1] = "אחר"; })), "gaps": sig(undefined, undefined, undefined, A(a => { a.gaps = []; })), "complete": sig(undefined, undefined, undefined, A(a => { a.complete = false; })), "ctr": sig(undefined, undefined, undefined, A(a => { a.ctr = ["CTR"]; })), "lowerFtAgl": sig(undefined, undefined, undefined, A(a => { a.lowerFtAgl = 1500; })), "controlled null": sig(undefined, undefined, undefined, A(a => { a.controlled = null; })), "airCheck חסר": sig(undefined, undefined, undefined, null),
    "פסי צפיפות": sig(undefined, undefined, C(c => { c.sora.density_bands_per_km2 = [13, 120, 1000]; })), "פסי אוכלוסין": sig(undefined, undefined, C(c => { c.sora.place_population_bands = [1000, 10000, 100001]; })), "assume_controlled": sig(undefined, undefined, C(c => { c.sora.assume_controlled = false; })), "airport_env_m": sig(undefined, undefined, C(c => { c.sora.airport_env_m = 4000; })),
    "scan.assembly_m": sig(undefined, undefined, C(c => { c.sora.scan.assembly_m = 2000; })), "scan.max_places": sig(undefined, undefined, C(c => { c.sora.scan.max_places = 100; })), "scan.max_venues": sig(undefined, undefined, C(c => { c.sora.scan.max_venues = 5; })), "defaults.windMs": sig(undefined, undefined, C(c => { c.sora.defaults.windMs = 9; })), "defaults.reactionS": sig(undefined, undefined, C(c => { c.sora.defaults.reactionS = 5; })), "defaults.gpsM": sig(undefined, undefined, C(c => { c.sora.defaults.gpsM = 4; })), "defaults.termination": sig(undefined, undefined, C(c => { c.sora.defaults.termination = "parachute"; })),
    "נתיב": S.signature(mkRes({ R: 100, area: { kind: "route", pts, halfWidth: 100, lengthM: 10255 }, airfields: res0().airfields }, { aircraft: [PRO.name, RTK.name] }), scan0(), cfg, AC())
  };
  const route = diffs["נתיב"], rv = (f) => S.signature(mkRes({ R: 100, area: f({ kind: "route", pts: clone(pts), halfWidth: 100, lengthM: 10255 }), airfields: res0().airfields }, { aircraft: [PRO.name, RTK.name] }), scan0(), cfg, AC());
  diffs["נתיב: נקודה אחרת"] = rv(a => { a.pts[1][1] = 34.86; return a; }); diffs["נתיב: רוחב"] = rv(a => { a.halfWidth = 120; return a; }); diffs["נתיב: אורך"] = rv(a => { a.lengthM = 10300; return a; }); diffs["נתיב: נקודה נוספת"] = rv(a => { a.pts.push([32.2, 34.9]); return a; });
  Object.entries(diffs).forEach(([k, v]) => { assert.match(v, /^sora1-[0-9a-z]+-[0-9a-f]{32}$/, k); assert.notEqual(v, B, "חתימה חייבת להשתנות: " + k); });
  const vals = Object.values(diffs); assert.equal(new Set(vals).size, vals.length, "כל שינוי נותן חתימה שונה (אין התנגשויות בקבוצה)"); assert.equal(Object.keys(diffs).length >= 55, true); assert.notEqual(route, B);
});

test("signature: אינה זורקת ואינה משנה קלט — Proxy / getter שזורק / מבנים מעגליים / ערכים לא סופיים ← מחרוזת תקינה, והחלק העוין פוגע רק בעצמו (מוטנט: ללא try/catch)", () => {
  const res = mkRes(), scan = scanOf(5), FMT = /^sora1-[0-9a-z]+-[0-9a-f]{32}$/, B = S.signature(res, scan, cfg, AIRFREE);
  const circ = {}; circ.self = circ; const getterRes = Object.defineProperty(mkRes(), "airfields", { get() { throw new Error("x"); } });
  [[throwing(), scan, cfg, AIRFREE], [res, throwing(), cfg, AIRFREE], [res, scan, throwing(), AIRFREE], [res, scan, cfg, throwing()], [getterRes, scan, cfg, AIRFREE], [res, Object.assign(clone(scan), { places: circ }), cfg, AIRFREE], [res, scan, cfg, { controlled: circ }],
    [null, null, null, null], [undefined, undefined, undefined, undefined], [5, "x", [], 7], [{ inp: { heightM: NaN, lat: Infinity } }, { buildings: { count: -Infinity } }, { sora: { scan: { assembly_m: NaN } } }, { controlled: NaN }]].forEach((a, i) => {
    let v; assert.doesNotThrow(() => { v = S.signature.apply(null, a); }, "קלט " + i); assert.match(v, FMT, "קלט " + i);
  });
  assert.equal(S.signature(), S.signature(undefined, undefined, undefined, undefined)); assert.notEqual(S.signature(throwing(), scan, cfg, AIRFREE), B); assert.notEqual(S.signature(res, throwing(), cfg, AIRFREE), B);
  // חלק עוין אחד אינו מבלבל את האחרים: שינוי בגובה עדיין מורגש גם כשה-airCheck עוין
  const h2 = mkRes({}, { heightM: 81 }); assert.notEqual(S.signature(res, scan, cfg, throwing()), S.signature(h2, scan, cfg, throwing()), "הגובה עדיין נספר");
  assert.notEqual(S.signature(res, scan, cfg, throwing()), S.signature(h2, scan, cfg, AIRFREE));
  // NaN ≠ Infinity ≠ -Infinity ≠ null בחתימה (ערכים לא סופיים מסומנים, לא נבלעים)
  const hs = [NaN, Infinity, -Infinity, null, undefined, 0].map(h => S.signature(mkRes({}, { heightM: h }), scan, cfg, AIRFREE)); assert.equal(new Set(hs.slice(0, 4)).size, 4, "NaN / Infinity / -Infinity / null נבדלים זה מזה"); assert.equal(hs[3], hs[4], "null ≡ undefined"); assert.equal(hs[3], hs[4]);
  const before = JSON.stringify([res, scan, cfg]); S.signature(res, scan, cfg, { controlled: false, ctr: ["a"], reasons: ["x"] }); assert.equal(JSON.stringify([res, scan, cfg]), before, "אינה משנה קלט");
  // על קלט קפוא עמוק
  const deep = o => { Object.freeze(o); Object.values(o).forEach(v => { if (v && typeof v === "object" && !Object.isFrozen(v)) deep(v); }); return o; };
  assert.equal(S.signature(deep(clone(res)), deep(clone(scan)), deep(clone(cfg)), deep(clone(AIRFREE))), B, "קפוא ← אותה חתימה");
});

test("signature ← ביטול מצב: כל שינוי בקלט ששינה את ערכי המערכת (defaultSel) משנה גם את החתימה; ההפך אינו נדרש (חתימה שונה בלי שינוי בערכים — מותר, זהירות)", () => {
  const cases = [mkRes(), mkRes({}, { heightM: 160 }), mkRes({}, { vlos: false }), mkRes({}, { aircraft: [PRO.name] }), mkRes(NO_AIRPORT), mkRes({ airfields: [{ name: "x", type: "aerodrome", d: 900 }] }), mkRes({}, { radius: 500 })];
  const cs = [[scanOf(5), cfg], [scanOf(340), cfg], [scanOf(5, [pnode("city", "ע", 100)]), cfg], [scanOf(5, [], [venue("stadium", "א")]), cfg], [scanOf(5), cfgWith(c => { c.sora.defaults.windMs = 12; })], [scanOf(5), cfgWith(c => { c.sora.defaults.termination = "glide"; })]];
  cases[6].R = 500;
  // כל זוג קלטים שנותן ערכי מערכת שונים — חתימות שונות
  const rows = []; cases.forEach(r => cs.forEach(([s, c]) => { const a = S.autoDetect(r, s, c, AIRFREE); rows.push([JSON.stringify(S.canonSel(S.defaultSel(r, a, c))), S.signature(r, s, c, AIRFREE)]); }));
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) if (rows[i][0] !== rows[j][0]) assert.notEqual(rows[i][1], rows[j][1], "ערכי מערכת שונים ← חתימה שונה (" + i + "," + j + ")");
  assert.ok(new Set(rows.map(r => r[0])).size >= 8, "הפיזור כולל ערכי מערכת שונים רבים");
});

test("signature: הפרדת מחרוזות חד-משמעית — [\"a,b\"] שונה מ-[\"a\",\"b\"], מחרוזת שונה ממספר/בוליאני שנראים זהים, מפתחות עם מפריד (מוטנט sig-canon-str: מחרוזות ללא מירכאות)", () => {
  const res = mkRes(NO_AIRPORT), ac = () => ({ controlled: false, modeS: false, reasons: ["x"], complete: true, source: "מקור" });
  const sg = scan => S.signature(res, scan, cfg, ac());
  const P = x => Object.assign(scanOf(5), { problems: x });
  assert.notEqual(sg(P(["a,b"])), sg(P(["a", "b"])), "פסיק בתוך מחרוזת ≠ שני איברים"); assert.notEqual(sg(P(["a\",\"b"])), sg(P(["a", "b"])), "מירכאות ופסיק בתוך מחרוזת");
  assert.notEqual(sg(P(["[a]"])), sg(P([["a"]])), "מחרוזת שנראית כמערך ≠ מערך"); assert.notEqual(sg(P(["{}"])), sg(P([{}])), "מחרוזת שנראית כאובייקט ≠ אובייקט");
  const B = x => Object.assign(scanOf(5), { buildings: x });
  assert.notEqual(sg(B("5")), sg(B(5)), "מחרוזת \"5\" ≠ מספר 5"); assert.notEqual(sg(B("T")), sg(B(true)), "מחרוזת \"T\" ≠ true"); assert.notEqual(sg(B("n")), sg(B(null)), "מחרוזת \"n\" ≠ null"); assert.notEqual(sg(B("!")), sg(B(Symbol("s"))), "מחרוזת \"!\" ≠ ערך לא קריא");
  assert.notEqual(sg(P(["a|b"])), sg(Object.assign(scanOf(5), { problems: ["a"], buildings: "b" })), "מפריד חלקים בתוך מחרוזת");
  // מפתחות אובייקט: מפתח עם נקודתיים/פסיק אינו מתמזג עם מפתח+ערך סמוכים
  const K = x => Object.assign(scanOf(5), { ignored: x });
  assert.notEqual(sg(K({ "a:1,b": 2 })), sg(K({ a: 1, b: 2 })), "מפתח עם מפריד ≠ שני מפתחות");
  // יציבות: אותו תוכן ← אותה חתימה
  assert.equal(sg(P(["a,b"])), sg(P(["a,b"])));
});

/* ---------- ניצולים (survivors) מסבב המוטציות של המאמת: בדיקה ממוקדת לכל אחד ---------- */
test("diffSel: כל שינוי מספרי מזוהה — גם זעיר (0.01) וגם מהירות כלי טיס ביחידה אחת; אין סבילות (מוטנט: sameVal עם סבילות 0.05)", () => {
  const base = SYS0(), one = (mut, key) => { const p = clone(base); mut(p); const d = S.diffSel(base, p); assert.equal(d.length, 1, key + ": " + JSON.stringify(d.map(x => x.key))); assert.equal(d[0].key, key); return d[0]; };
  [["reactionS", 4.01], ["reactionS", 3.99], ["gpsM", 3.01], ["gpsM", 2.99], ["windMs", 8.01], ["windMs", 7.999], ["reactionS", 5], ["windMs", 9]].forEach(([k, v]) => { const c = one(p => { p[k] = v; }, k); assert.equal(c.system, base[k]); assert.equal(c.pilot, v); });
  [["dim", 1.44], ["dim", 1.429], ["speed", 24], ["speed", 23.01], ["mtom", 9.21], ["mtom", 9.1]].forEach(([f, v]) => { const c = one(p => { p.aircraft[0][f] = v; }, "aircraft:" + RTK.name + ":" + f); assert.equal(c.pilot, v); assert.equal(c.system, base.aircraft[0][f]); });
  assert.equal(S.diffSel(base, clone(base)).length, 0, "זהה ← אין שינוי");
  // כמו ב-buildModel: מהירות +1 דורשת הצהרה ונרשמת בשינויים; בלי הצהרה — needsDeclaration
  const res = mkRes(NO_AIRPORT), f = stateFor(res), st = x => Object.assign({}, f, { pilot: Object.assign(clone(f.system), x) }), p2 = clone(f.system); p2.aircraft[0].speed = 24;
  const m = S.buildModel(res, Object.assign({}, f, { pilot: p2 }), cfg, {}); assert.equal(m.needsDeclaration, true); assert.deepEqual(m.changes.map(c => c.key), ["aircraft:" + RTK.name + ":speed"]); assert.equal(m.changes[0].pilotHe, "24 מ/ש׳");
  const m2 = S.buildModel(res, st({ reactionS: 4.01 }), cfg, {}); assert.equal(m2.needsDeclaration, true); assert.deepEqual(m2.changes.map(c => c.key), ["reactionS"]);
});

test("autoDetect: הצפיפות באזור הסמוך אינה נמוכה מצפיפות האזור התפעולי — אזור צפוף (דרגה 5) וכפר (3) ברדיוס ← 5 (מוטנט: aRow = top ? top.row : row)", () => {
  const res = mkRes(NO_AIRPORT), d = detect(res, scanOf(340, [pnode("village", "כפר", 3000)]), cfg, AIRFREE);
  assert.deepEqual([d.density.row, d.adjacent.row, d.adjacent.adjPop, d.facts.placesInRange], [5, 5, 50000, 1]); assert.deepEqual(d.adjacent.scanMax, { row: 5, adjPop: 50000, km: 35 });
  assert.equal(detect(res, scanOf(340), cfg, AIRFREE).adjacent.row, 5, "בלי ישוב ברדיוס — לפי האזור");
  // הכיוון ההפוך: ישוב צפוף ברדיוס מעלה את האזור הסמוך מעל האזור התפעולי
  const lo = detect(res, scanOf(0, [pnode("city", "עיר", 3000)]), cfg, AIRFREE); assert.deepEqual([lo.density.row, lo.adjacent.row], [2, 5]);
  // scanMax מתייחס לרדיוס 35 ק״מ גם כשהרדיוס הנסרק קטן: עיר ב-20 ק״מ ← רק ב-scanMax
  const far = detect(res, scanOf(0, [pnode("city", "עיר", 20000)]), cfg, AIRFREE); assert.deepEqual([far.adjacent.row, far.adjacent.scanMax.row, far.adjacent.scanMax.adjPop], [2, 5, 50000]);
  const vfar = detect(res, scanOf(0, [pnode("city", "עיר", 36000)]), cfg, AIRFREE); assert.equal(vfar.adjacent.scanMax.row, 2, "מעבר ל-35 ק״מ — לא נספר");
  assert.equal(detect(res, scanOf(340, [pnode("city", "עיר", 20000)]), cfg, AIRFREE).adjacent.scanMax.row, 5);
});

test("buildModel: כלי מכריע בשוויון SAIL — GRC סופי גבוה קודם לעמודת גודל (UA קל: עמודה 2 / GRC 1 מול עמודה 0 / GRC 3), בשני הסדרים ובשמות הפוכים (מוטנט: הסרת שלב ה-GRC הסופי)", () => {
  const X = UA("a", 5, 20, 0.2), Y = UA("z", 0.5, 20, 1);
  perm([X, Y]).forEach(fleet => {
    const res = mkRes(NO_AIRPORT, { aircraft: fleet.map(x => x.name) }), { m, d } = planFixture(res, { aircraft: fleet, density: 2 }), u = n => m.uas.find(x => x.name === n);
    assert.deepEqual([u("a").col, u("a").igrc, u("a").final, u("a").sail], [2, 1, 1, "II"], "a: UA קל — iGRC 1"); assert.deepEqual([u("z").col, u("z").igrc, u("z").final, u("z").sail], [0, 3, 3, "II"]);
    assert.equal(m.governing, "z", "SAIL זהה ← GRC סופי 3 > 1 (גם שהעמודה של a גדולה יותר ושמו קודם)"); assert.equal(m.finalMax, 3);
    assert.ok(secText(d, 7).includes("כלי הטיס: z"));
  });
  // שוויון SAIL וגם GRC סופי (שני UA קלים, iGRC 1): עמודת הגודל הגדולה יותר מכריעה — לא השם (בשם הקטן יותר ל-a)
  const L0 = UA("a", 0.5, 20, 0.2), L2 = UA("z", 5, 20, 0.2);
  perm([L0, L2]).forEach(fleet => {
    const res = mkRes(NO_AIRPORT, { aircraft: fleet.map(x => x.name) }), m = planFixture(res, { aircraft: fleet }).m, u = n => m.uas.find(x => x.name === n);
    assert.deepEqual([u("a").col, u("a").final, u("a").sail, u("z").col, u("z").final, u("z").sail], [0, 1, "II", 2, 1, "II"]); assert.equal(m.governing, "z", "עמודה 2 > עמודה 0");
  });
  // שוויון מלא (אותה עמודה, אותו GRC, אותו SAIL): השם הקטן יותר, בכל סדר
  const M1 = UA("m1", 0.5, 20, 0.2), M2 = UA("m2", 0.4, 20, 0.2);
  perm([M1, M2]).forEach(fleet => { const res = mkRes(NO_AIRPORT, { aircraft: fleet.map(x => x.name) }); assert.equal(planFixture(res, { aircraft: fleet }).m.governing, "m1"); });
});

test("autoDetect: ישוב שמחוץ לאזור במרחק 1–50 מ׳ אינו נספר כ״בתוך האזור״ — הדרגה נשארת לפי המבנים, והוא נספר באזור הסמוך (מוטנט: dEdge <= 50)", () => {
  const res = mkRes(NO_AIRPORT);
  [[150, 5, 1], [190, 5, 1], [199, 5, 1], [201, 2, 0], [220, 2, 0], [245, 2, 0], [249, 2, 0], [251, 2, 0], [260, 2, 0]].forEach(([north, row, inside]) => {
    const d = detect(res, scanOf(0, [pnode("city", "ע", north)]), cfg, AIRFREE); assert.deepEqual([d.density.row, d.facts.placesInArea], [row, inside], "ישוב ב-" + north + " מ׳ מהמרכז (רדיוס 200)"); assert.equal(d.adjacent.row, 5, "באזור הסמוך תמיד"); assert.equal(d.facts.placesInRange, 1);
  });
  const near = detect(res, scanOf(0, [pnode("city", "קרוב", 220)]), cfg, AIRFREE); assert.ok(near.density.reasons.some(r => r.includes("לא נמצא ישוב")), near.density.reasons.join("|")); assert.ok(near.adjacent.reasons.some(r => r.includes("״קרוב״") && r.includes("0.0 ק״מ") || r.includes("״קרוב״")), near.adjacent.reasons.join("|"));
});

test("autoDetect: airCheck עם gaps לא ריקים והשדה complete:true — מוצג כלא שלם עם הפער; complete:false בלי gaps — הניסוח בלי רשימה; complete:true בלי gaps — אין (מוטנטים: airchk-gaps)", () => {
  const res = mkRes(NO_AIRPORT), a = ac => detect(res, scanOf(5), cfg, Object.assign({ controlled: false, modeS: false, source: "AIP בדיקה" }, ac)).air;
  let x = a({ complete: true, gaps: ["גבולות צבאיים אינם זמינים"] }); assert.equal(x.airCheckComplete, true); assert.deepEqual(x.gaps, ["גבולות צבאיים אינם זמינים"]);
  assert.ok(x.byKey["air.controlled"].includes("בדיקת המרחב האווירי שהתקבלה אינה שלמה: גבולות צבאיים אינם זמינים."), x.byKey["air.controlled"].join("|"));
  x = a({ complete: true, gaps: ["פער א", "פער ב"] }); assert.ok(x.byKey["air.controlled"].some(r => r.includes("אינה שלמה: פער א; פער ב")));
  x = a({ complete: false }); assert.ok(x.byKey["air.controlled"].includes("בדיקת המרחב האווירי שהתקבלה אינה שלמה.")); assert.deepEqual(x.gaps, []);
  [{ complete: true }, { complete: true, gaps: [] }, { complete: null }, {}].forEach((o, i) => assert.ok(!a(o).byKey["air.controlled"].some(r => r.includes("אינה שלמה")), "שלם " + i));
  // במסמך: הפער ברשימת "הנחות והגבלות בנתוני המרחב האווירי" בסעיף 6, גם כש-complete:true
  const dm = planFixture(res, {}, { ac: { controlled: false, modeS: false, source: "AIP בדיקה", complete: true, gaps: ["גבולות צבאיים אינם זמינים"] } }), t6 = allText(sec(dm.d, 6)); assert.ok(t6.includes("הנחות והגבלות בנתוני המרחב האווירי") && t6.includes("גבולות צבאיים אינם זמינים."), t6);
  assert.ok(!allText(sec(planFixture(res, {}, { ac: { controlled: false, modeS: false, source: "AIP בדיקה", complete: true } }).d, 6)).includes("אינה שלמה"));
});

test("הגדרות הסריקה: scan.assembly_m מחוץ ל-[100, 5000] ← ברירת המחדל 1000; בקצוות ← כפי שהוגדר — בשאילתת המקומות ובזיהוי ההתקהלות (מוטנט: גבולות pick)", () => {
  const venueAt = (north, name) => ({ type: "node", id: ++idc, lat: 32.1 + north * DLAT, lon: 34.8, tags: { leisure: "stadium", name } });
  const res = mkRes(NO_AIRPORT), q = c => S.buildScanQueries(res, c).venues, km = c => (q(c).match(/around:(\d+),/) || [])[1];
  const set = v => cfgWith(c => { c.sora.scan.assembly_m = v; });
  [[99, 1200], [100, 300], [101, 301], [1000, 1200], [4999, 5199], [5000, 5200], [5001, 1200], [0, 1200], [-5, 1200], [NaN, 1200], ["2000", 1200], [null, 1200], [undefined, 1200]].forEach(([v, want]) => assert.equal(+km(set(v)), want, "assembly_m=" + v + " ← around " + want));
  assert.equal((q(set(100)).match(/around:300,/g) || []).length, 3, "שלוש תתי-שאילתות");
  // זיהוי: scan.assembly_m קובע את הטווח המוצהר בנימוק (המקומות עצמם נשלפים לפי רדיוס השאילתה לעיל; autoDetect אינו מסנן שוב — שמרני)
  const reason = v => detect(res, scanOf(0, [], [venueAt(300, "אצטדיון")], set(v)), set(v), AIRFREE).assembly.reasons[0];
  [[99, "בטווח 1 ק״מ"], [100, "בטווח 0.1 ק״מ"], [2000, "בטווח 2 ק״מ"], [5000, "בטווח 5 ק״מ"], [5001, "בטווח 1 ק״מ"], [undefined, "בטווח 1 ק״מ"]].forEach(([v, want]) => assert.ok(reason(v).includes(want + " מקצה האזור"), "assembly_m=" + v + ": " + reason(v)));
  // שאר ערכי הסריקה: timeout / max_* — אותה פונקציית pick: בטווח ← כפי שהוגדר, מחוץ לטווח ← ברירת מחדל
  const to = v => (S.buildScanQueries(res, cfgWith(c => { c.sora.scan.timeout_s = v; })).buildings.match(/timeout:(\d+)/) || [])[1];
  [[4, 60], [5, 5], [180, 180], [181, 60], ["x", 60]].forEach(([v, want]) => assert.equal(+to(v), want, "timeout_s=" + v));
});

test("שטח הנתיב: (2·R·L + π·R²) ÷ 10⁶ מדויק, עם L לפי 0.01° רוחב ב-32.1° (≈ 1,108.9 מ׳) — טווח צר (מוטנט: ערבוב נוסחת השטח)", () => {
  const rt = mkRes({ R: 100, area: { kind: "route", pts: [[32.1, 34.8], [32.11, 34.8]], halfWidth: 100, lengthM: 1109 }, airfields: [] }), d = detect(rt, scanOf(0), cfg, AIRFREE);
  const p = (32.1 * Math.PI) / 180, ky = 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p) - 0.0023 * Math.cos(6 * p), L = 0.01 * ky, want = (2 * 100 * L + Math.PI * 100 * 100) / 1e6;
  assert.ok(Math.abs(L - 1108.885) < 0.01, "אורך 0.01° קו רוחב ≈ 1,108.9 מ׳: " + L); assert.ok(Math.abs(d.facts.areaKm2 - want) < 1e-9, d.facts.areaKm2 + " ≠ " + want); assert.ok(Math.abs(d.facts.areaKm2 - 0.253193) < 1e-6);
  assert.equal(d.density.areaKm2, d.facts.areaKm2); assert.ok(d.density.reasons[0].includes("0.25 קמ״ר"), d.density.reasons[0]);
  // נתיב שני מקטעים באותו כיוון ← אותו שטח כמו קו ישר ארוך (L מצטבר) ; רוחב אחר ← שטח אחר
  const rt2 = mkRes({ R: 100, area: { kind: "route", pts: [[32.1, 34.8], [32.105, 34.8], [32.11, 34.8]], halfWidth: 100, lengthM: 1109 }, airfields: [] }); assert.ok(Math.abs(detect(rt2, scanOf(0), cfg, AIRFREE).facts.areaKm2 - want) < 1e-9);
  const rt3 = mkRes({ R: 200, area: { kind: "route", pts: [[32.1, 34.8], [32.11, 34.8]], halfWidth: 200, lengthM: 1109 }, airfields: [] }); assert.ok(Math.abs(detect(rt3, scanOf(0), cfg, AIRFREE).facts.areaKm2 - (2 * 200 * L + Math.PI * 200 * 200) / 1e6) < 1e-9);
  // רדיוס מעגל: גבול מדויק R=200 ← K200 (כבר נבדק); R שאינו חיובי / גדול מ-50 ק״מ ← האזור אינו תקין
  [0, -1, 50001, NaN, "200", null].forEach(R => assert.equal(detect(mkRes({ airfields: [], R }, { radius: R }), scanOf(0), cfg, AIRFREE).complete, false, "R=" + R)); assert.equal(detect(mkRes({ airfields: [], R: 50000 }, { radius: 50000 }), scanOf(0), cfg, AIRFREE).complete, true, "R=50,000 — הגבול העליון תקף");
});

test("שמות מ-OSM: תווי עיצוב בלתי נראים (U+200B/E/F, 061C, 2060–2064, FEFF, FFF9–FFFB, תגיות) מוסרים כבר ב-parseScan וב-airCheck, ZWJ/ZWNJ נשמרים; אינם מגיעים לנימוקים (מוטנט: INVISIBLE ריק)", () => {
  const nm = "א\u200Fב\u200Bג\uFEFFד\uFFF9ה\u2060ו\u061Cז\u200Eח\u{E0041}ט", clean = "אבגדהוזחט";
  const s = S.parseScan(scanJs(5, [pnode("city", nm, 100)], [venue("stadium", nm)]), cfg); assert.equal(s.places[0].name, clean); assert.equal(s.venues[0].name, clean);
  const keepZ = S.parseScan(scanJs(5, [pnode("city", "می\u200Cخواهم", 100), pnode("town", "a\u200Db", 200)], []), cfg); assert.deepEqual(keepZ.places.map(p => p.name).sort(), ["a\u200Db", "می\u200Cخواهم"].sort(), "ZWNJ/ZWJ נשמרים (פרסית/ערבית/אמוג׳י)");
  const d = detect(mkRes(NO_AIRPORT), s, cfg, { controlled: true, modeS: false, ctr: [nm], tma: [{ name: nm }], reasons: [nm, nm], gaps: [nm], source: nm, modeSRef: nm });
  const all = strings(d).join("\n"); assert.ok(!/[\u200B\u200E\u200F\u061C\u2060-\u2064\uFEFF\uFFF9-\uFFFB]|[\u{E0000}-\u{E007F}]/u.test(all), "אין תווים בלתי נראים בנימוקים"); assert.ok(all.includes(clean));
  // חצי-רוחב: אורך שם מוגבל ל-60 אחרי הניקוי (לא לפניו)
  const long = "\u200F".repeat(100) + "ש".repeat(80); assert.equal(S.parseScan(scanJs(5, [pnode("city", long, 100)], []), cfg).places[0].name, "ש".repeat(60));
});

test("הגבלת נקודת המרכז (place node): נאמרת בנימוקי האזור הסמוך (autoDetect), בסעיף 2 (בסיס הצפיפות באזור הסמוך) ובסעיף 8 במסמך — ישוב גדול שמרכזו מחוץ לרדיוס אינו נספר, וזה לא מוסתר (מוטנט: הסרת המשפט)", () => {
  const LIM = S.TEXT.adjLimit; assert.ok(LIM.includes("place node") && LIM.includes("נקודת המרכז") && LIM.includes("שטחו הבנוי"), LIM);
  const d = detect(mkRes(NO_AIRPORT), scanOf(5), cfg, AIRFREE); assert.equal(d.adjacent.reasons[d.adjacent.reasons.length - 1], LIM); assert.ok(d.basis.find(b => b.key === "adjPop").reasons.includes(LIM));
  const { d: doc } = docOf(false), t2 = allText(sec(doc, 2)), t8 = allText(sec(doc, 8)); assert.ok(t2.includes(LIM), "סעיף 2"); assert.ok(t8.includes(LIM), "סעיף 8 — בגוף המסמך");
  assert.ok(planFixture(mkRes(NO_AIRPORT), {}).d.blocks.length > 10 && allText(sec(planFixture(mkRes(NO_AIRPORT), {}).d, 8)).includes("מרחב אווירי באזור הסמוך לא נבדק"));
  // ישוב גדול שמרכזו ב-36 ק״מ אינו נספר (כנאמר), ושמרכזו ב-34 ק״מ נספר
  assert.equal(detect(mkRes(NO_AIRPORT, { aircraft: ["כלי לא מוכר"] }), scanOf(0, [pnode("city", "גדולה", 36000)]), cfg, AIRFREE).adjacent.row, 2); assert.equal(detect(mkRes(NO_AIRPORT, { aircraft: ["כלי לא מוכר"] }), scanOf(0, [pnode("city", "גדולה", 34000)]), cfg, AIRFREE).adjacent.row, 5);
});

test("טהור: sora.js ללא רשת / זמן / אקראי / DOM, והטקסטים בו ללא הוראות ממשק; הקובץ אינו משמש דרייב או מייל", () => {
  const src = read("js/sora.js"), code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  assert.ok(!/fetch\(|XMLHttpRequest|ReqAuth|saveFile|sendMail|require\(|document\.|window\.|localStorage|Math\.random|Date\.now|new Date\(\)|setTimeout|process\./.test(code), "sora.js טהור");
  assert.ok(!/בכרטיס|לחץ|לחצו|ללחוץ|הסר את|יש להסיר|בחר צפיפות/.test(code), "אין הוראות ממשק במחרוזות (הערות קוד מוחרגות: הן מסבירות איפה מוצג מה)");
  assert.ok(!/בכרטיס|לחץ|לחצו|ללחוץ|הסר את|יש להסיר|בחר צפיפות/.test([S.TEXT.docBasis, S.VERIFY].join("\n")), "גם הנוסחים שבכרטיס — בלי הוראות ממשק");
  // ui.js (אם מוכר): requestFiles — הקבצים המשותפים של הבקשה — אינו נוגע בנוהל הסיכונים; נוהל הסיכונים נוסף בנפרד (persistToDrive / sendToNotam) לפי אסימון החבילה, כדי שלא יישאר בו קובץ ישן
  const ui = read("js/ui.js"), mm = /async function requestFiles\(withData\) \{[\s\S]*?\n  \}/.exec(ui); if (mm) assert.ok(!/sora/i.test(mm[0]), "requestFiles אינו כולל SORA");
});

/* ---------- סבב 2: בדיקה ממוקדת לכל אחד מהניצולים של המאמת (כל אחת נכשלת על המוטנט המצוין) ---------- */
test("buildModel: Containment המחמיר בשוויון רמה — SAIL גבוה קודם לעמודת גודל גדולה: צי z (0.5 מ׳, 1 ק״ג, SAIL III, טבלה 8 ← L) + a (UA קל, SAIL II, u250 ← L), בכל סדר (מוטנט w2-worst-no-sail: בלי השוואת SAIL)", () => {
  const z = UA("z", 0.5, 20, 1), a = UA("a", 5, 20, 0.2);
  perm([z, a]).forEach(fleet => {
    const res = mkRes(NO_AIRPORT, { aircraft: fleet.map(x => x.name) }), { m } = planFixture(res, { aircraft: fleet, density: 3, adjPop: 500, assembly: "under40k" });
    const ua = n => m.uas.find(u => u.name === n);
    assert.deepEqual([ua("z").col, ua("z").final, ua("z").sail, ua("z").cont.key, ua("z").cont.level], [0, 4, "III", "t8", "L"], "z"); assert.deepEqual([ua("a").col, ua("a").final, ua("a").sail, ua("a").cont.key, ua("a").cont.level], [2, 1, "II", "u250", "L"], "a");
    assert.equal(m.blocked, false); assert.equal(m.governing, "z", "המכריע: SAIL III"); assert.equal(m.sail, "III");
    assert.deepEqual([m.cont.level, m.cont.aircraft, m.cont.key], ["L", "z", "t8"], "שוויון ברמת Containment ← SAIL גבוה (z) קודם לעמודת גודל גבוהה (a, עמודה 2): " + fleet.map(x => x.name));
  });
});

test("docModel סעיף 11: \"GRC סופי\" הוא המרבי בצי (finalMax) ולא של כלי הטיס הראשון; \"ARC שיורי\" הוא האפקטיבי (אחרי שינוי ARC של הרשות) ולא ההתחלתי (מוטנטים w2-doc-sec11-final, w2-doc-sec11-arc)", () => {
  const z = UA("z", 0.5, 20, 1), a = UA("a", 5, 20, 0.2);   // GRC סופי: z = 4 (טבלה 8), a = 1 (UA קל)
  perm([a, z]).forEach(fleet => {
    const res = mkRes(NO_AIRPORT, { aircraft: fleet.map(x => x.name) }), { m, d } = planFixture(res, { aircraft: fleet });
    assert.deepEqual(m.uas.map(u => [u.name, u.final]).sort(), [["a", 1], ["z", 4]]); assert.equal(m.finalMax, 4);
    const items = sec(d, 11).find(b => b.t === "list").items;
    assert.equal(items[2], "GRC סופי (הגבוה מבין כלי הטיס): 4; ARC שיורי: B; SAIL III.", "סדר הצי: " + fleet.map(x => x.name));
    assert.equal(items.length, 4, "סעיף 11 — 4 פריטים (ללא שורת שינויים כשאין ערכים שנקבעו על ידי המפעיל)");
  });
  // ARC שיורי = האפקטיבי: הרשות הגדילה ARC מ-b ל-c (שינוי מוצהר) ← "C", ו-SAIL IV (GRC 4 + ARC c)
  const res = mkRes(NO_AIRPORT, { aircraft: ["z", "a"] }), { m, d, f } = planFixture(res, { aircraft: [z, a], authorityArc: "c" });
  assert.deepEqual([m.air.initial, m.air.effective, m.sail], ["b", "c", "IV"], "ARC התחלתי b, אפקטיבי c"); assert.deepEqual(m.changes.map(c => c.key), ["authorityArc"]);
  assert.equal(sec(d, 11).find(b => b.t === "list").items[2], "GRC סופי (הגבוה מבין כלי הטיס): 4; ARC שיורי: C; SAIL IV.", "ARC אפקטיבי (C) ולא ההתחלתי (B)");
  assert.ok(f.declaration && m.needsDeclaration === false);
  // ללא שינוי: ARC שיורי = ההתחלתי
  assert.equal(sec(planFixture(res, { aircraft: [z, a] }).d, 11).find(b => b.t === "list").items[2], "GRC סופי (הגבוה מבין כלי הטיס): 4; ARC שיורי: B; SAIL III.");
});

test("docx.js xmlClean (נתיב הבנייה הרגיל — esc ללא sClean): כל תווי הבקרה U+0001–U+001F פרט לטאב/LF/CR מוסרים כל אחד בנפרד, U+FFFE/FFFF וחצאי סרוגייט מוסרים, U+FFFD/E000/אסטרליים נשמרים; document.xml ו-core.xml תקינים (מוטנט w2-dx-xmlclean-ctrl: הסף 0x20 → 0x10)", async () => {
  const bad = []; for (let c = 1; c < 0x20; c++) if (c !== 9 && c !== 10 && c !== 13) bad.push(String.fromCharCode(c));
  assert.equal(bad.length, 28); assert.ok(bad.includes("\u0010") && bad.includes("\u001F") && bad.includes("\u000B") && bad.includes("\u0008"));
  const raw = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/, lone = "\uD800", keep = ["\uFFFD", "\uE000", "\u{1F468}", "\t", "\n"];
  // runsOf (esc על w:t) — כל תו בנפרד
  bad.concat(["\u0000", "\uFFFE", "\uFFFF", lone]).forEach(ch => { const x = D.runsOf("א" + ch + "ב"); assert.ok(!raw.test(x) && !x.includes(lone), "runsOf U+" + ch.charCodeAt(0).toString(16)); assert.ok(paras("<w:p>" + x + "</w:p>")[0].replace(/[\u200F\u202A\u202C]/g, "") === "אב", "הטקסט סביב התו נשמר"); });
  keep.forEach(ch => assert.ok(D.runsOf("א" + ch + "ב").includes(ch), "נשמר U+" + ch.codePointAt(0).toString(16)));
  // build רגיל: כותרת, תווית, html, יוצר ← document.xml ו-core.xml בלי תווי בקרה, ותקינים כ-XML
  const all = bad.join("") + "\uFFFE\uFFFF" + lone, T = s => "א" + all + s + all + "ב";
  const bytes = await D.build({ title: T("כ"), subtitle: T("ת"), rows: [{ n: 1, label: T("ל"), sub: T("ס"), html: "<b>" + T("ח") + "</b> " + T("ט") }], images: {}, items: [{ n: 1, title: T("i"), dist: T("d"), where: T("w") }], footer: T("f"), formFooter: T("g"), creator: T("c"), includeChecks: true, checkPoint: T("p"), checks: [[T("1"), T("2"), T("3")]] });
  const parts = await docxParts(bytes);
  for (const [n, t] of Object.entries(parts)) { assert.ok(!raw.test(t) && !t.includes(lone), n + " ללא תווי בקרה"); const r = xmllint(t); if (r) assert.equal(r.status, 0, n + "\n" + r.stderr); }
  const text = paras(parts["word/document.xml"]).map(unx).join("\n").replace(/[\u200F\u202A\u202C]/g, ""); ["אכב", "אתב", "אלב", "אסב", "אחב", "אטב", "אiב", "אdב", "אwב", "אfב", "אgב", "אpב", "א1ב", "א2ב", "א3ב"].forEach(t => assert.ok(text.includes(t), "נשמר הטקסט המנוקה " + t));
});

test("אין תווי עיצוב בלתי נראים בשמות מ-OSM: כל אחד מהתווים U+200B, 200E/F, 061C, 2060, 2061, 2062, 2063, 2064, FEFF, FFF9–FFFB, תגיות E0000/E0001/E0041/E007F מוסר בנפרד בשם ישוב, שם מקום התקהלות ובטקסטי airCheck (מוטנט inv-no-2060range: הטווח U+2060–U+2063 במקום –2064)", () => {
  const inv = ["\u200B", "\u200E", "\u200F", "\u061C", "\u2060", "\u2061", "\u2062", "\u2063", "\u2064", "\uFEFF", "\uFFF9", "\uFFFA", "\uFFFB", "\u{E0000}", "\u{E0001}", "\u{E0041}", "\u{E007F}"];
  const ANY = /[\u200B\u200E\u200F\u061C\u2060-\u2064\uFEFF\uFFF9-\uFFFB]|[\u{E0000}-\u{E007F}]/u;
  assert.equal(inv.length, 17);
  inv.forEach(ch => {
    const hex = "U+" + ch.codePointAt(0).toString(16).toUpperCase(), nm = "א" + ch + "ב";
    const s = S.parseScan(scanJs(5, [pnode("city", nm, 100)], [venue("stadium", nm)]), cfg); assert.equal(s.complete, true, hex);
    assert.equal(s.places[0].name, "אב", "שם ישוב " + hex); assert.equal(s.venues[0].name, "אב", "שם מקום " + hex);
    const d = detect(mkRes(NO_AIRPORT), s, cfg, { controlled: true, modeS: false, ctr: [nm], tma: [{ name: nm }], reasons: [nm], gaps: [nm], source: nm, modeSRef: nm });
    const all = strings(d).join("\n"); assert.ok(!ANY.test(all), "נימוקים " + hex); assert.ok(all.includes("אב"), "השם המנוקה מופיע " + hex);
  });
  // ZWJ/ZWNJ אינם ברשימה: נשמרים
  assert.equal(S.parseScan(scanJs(5, [pnode("city", "א\u200Cב\u200Dג", 100)], []), cfg).places[0].name, "א\u200Cב\u200Dג");
});

test("signature: בוליאני ≠ מספר שנראה זהה בייצוג הקנוני — true ≠ 1, false ≠ 0, true ≠ false, [true] ≠ [1] (מוטנט canon-bool-same: \"T\"/\"F\" ← \"1\"/\"0\")", () => {
  const res = mkRes(NO_AIRPORT), ac = () => ({ controlled: false, modeS: false, reasons: ["x"], complete: true, source: "מקור" });
  const sg = scan => S.signature(res, scan, cfg, ac()), B = x => Object.assign(scanOf(5), { buildings: x }), P = x => Object.assign(scanOf(5), { problems: x });
  assert.notEqual(sg(B(true)), sg(B(1)), "true ≠ 1"); assert.notEqual(sg(B(false)), sg(B(0)), "false ≠ 0"); assert.notEqual(sg(B(true)), sg(B(false))); assert.notEqual(sg(B(1)), sg(B(0)));
  assert.notEqual(sg(P([true])), sg(P([1])), "[true] ≠ [1]"); assert.notEqual(sg(P([false])), sg(P([0])), "[false] ≠ [0]");
  assert.equal(sg(B(true)), sg(B(true))); assert.equal(sg(B(false)), sg(B(false)));
  // גם בבוליאנים של airCheck: controlled true ≠ 1 (נשמרת רק הצורה הבוליאנית — לא מחליפה את החתימה אם הערך מספרי)
  const a = x => S.signature(res, scanOf(5), cfg, Object.assign(ac(), { modeS: x })); assert.notEqual(a(true), a(1)); assert.notEqual(a(false), a(0));
});

/* ---------- יציבות בייטים של ה-docx הרגיל (ללא SORA): טביעת אצבע מקובעת ---------- */
// "ה-docx הרגיל לא השתנה" — ReqDocx.build / buildRecheck של מודל קבוע מפיקים document.xml (וכל חלק סטטי אחר) זהה בייט-בבייט לגרסת git HEAD של docx.js מלפני עבודת SORA (הטביעות חושבו עם ה-docx.js מ-HEAD
// ואומתו כזהות גם לקובץ הנוכחי). core.xml מוחרג — יש בו חותמת זמן. שינוי מכוון בפלט הרגיל מחייב עדכון מכוון של הטביעות כאן.
const STAB_BYTES = n => Uint8Array.from({ length: 24 }, (_, i) => (i * 7 + n) & 255);
const STAB_BUILD = () => ({
  title: "בקשה לפעילות כטב״ם — נספח ג׳", subtitle: "תאריך 05.01.2027", draftText: "טיוטה — לא הוגש",
  rows: [{ n: 1, label: "שם הגורם (Name)", html: "ערך א (ConOps) <b>מודגש</b> — Step #1<br><small>הערה קטנה</small>" }, { n: 2, label: "תיאור", sub: "תת-תווית (sub)", html: "שורה א<br>שורה ב &amp; <i>נטוי</i> &lt;x&gt;" }, { n: 8, label: "פריטים", split: true, html: "<span class=\"fs\">פריט 1</span>\t120 מ׳<br>פריט 2 (OBS) 45 מ׳" }],
  attachLine: "<b>חובה לצרף מפה</b>", mailLine: "mail@example.org & more", formFooter: "תחתית טופס — v1", aerialTitle: "תצ״א", streetTitle: "מפת רחובות", overviewTitle: "מבט כללי", regionTitle: "מפת אזור", mapNote: "מקרא: אדום = סגירה",
  images: { aerial: { bytes: STAB_BYTES(1), w: 800, h: 600 }, street: { bytes: STAB_BYTES(2), w: 800, h: 800 }, overview: { bytes: STAB_BYTES(3), w: 1000, h: 500 }, region: { bytes: STAB_BYTES(4), w: 640, h: 480 } },
  items: [{ n: 1, title: "מגדל (Tower)", dist: "120 מ׳", where: "צפון" }, { n: 2, title: "קו חשמל", dist: "300 מ׳", where: "מזרח" }], itemsDistHead: "מרחק מהציר",
  includeChecks: true, checksTitle: "דף בדיקות — לא חלק מהטופס הרשמי", pointHeading: "הנתיב", checkPoint: "סיכום: 3 נקודות\nהתחלה: 32.1, 34.8\nסוף: 32.2, 34.9", visitNote: "<b>ביקור</b> בשטח: לא בוצע",
  checks: [["ספרייה (lib)", "OSM", "<b>נמצא</b> 3 &amp; עוד"], ["חשמל", "מקור (src)", "לא נמצא<br>—"]],
  coverage: { groups: [{ group: "מבנים", found: 5, inside: 1, ring: 2, near: 3 }, { group: "תשתיות", found: 0, inside: 0, ring: 0, near: 0 }], censusOnly: [{ title: "בית ספר", dist: "900 מ׳" }], censusMore: 4 },
  dayNightHead: ["תאריך", "זריחה", "שקיעה", "בחלון", "הערה"], dayNight: [["05.01", "06:30", "16:50", "יום", "—"], ["06.01", "06:31", "16:51", "יום ולילה", "x"]],
  summary: ["נקודה ראשונה (a)", "נקודה <b>שנייה</b>"], submissionHead: "סיכום והגשה", review: "נבדק על ידי אדם", footer: "תחתית — ReqDocx", creator: "Tester",
  parties: { head: "דיווח לגורמים נוספים", sub: "תת כותרת", summary: "סיכום: 2 גורמים", rows: [
    { n: 1, party: [{ t: "רשות א", b: true }, { t: "מחלקה (Dept)", s: true }], type: "רשות", contact: [{ t: "03-0000000" }, { t: "a@b.c", m: true }], status: "נשלח", note: "הערה 1" },
    { n: 2, party: [{ t: "גורם ב", c: "B00020" }], type: "אחר", contact: [], status: "טרם", note: "" }], empty: "אין", note: "הערת עמוד", footer: "תחתית גורמים" },
});
const STAB_SUB = () => { const m = STAB_BUILD(); delete m.summary; m.submission = "הנוסח <b>המלא</b> של ההגשה"; m.submissionHead = "הגשה"; delete m.parties; delete m.images.region; return m; };
const STAB_RECHECK = () => ({
  includeChecks: true, checksTitle: "דף בדיקות", pointHeading: "הנקודה", checkPoint: "נקודה 32.1, 34.8", checks: [["בדיקה (x)", "מקור", "תוצאה <b>א</b>"]], footer: "תחתית", creator: "Tester", docTitle: "בדיקה חוזרת",
  coverage: { groups: [{ group: "מבנים", found: 2, inside: 0, ring: 1, near: 1 }] }, summary: ["סיכום א"], review: "נבדק",
  recheck: { banner: [{ t: "שים לב (banner)", b: true, size: 24 }, { t: "שורה שנייה" }], title: "דוח בדיקה חוזרת", identity: [["מזהה", "REQ-1"], ["תאריך", "05.01.2027"]], heading: "תוצאות", summary: "נמצאו 2 שינויים", checkedLine: "נבדק ב-05.01.2027", notes: ["הערה 1", "הערה 2"],
    sourcesTitle: "מקורות", sourcesHead: ["מקור", "בהגשה", "כעת", "שונה"], sources: [["OSM", "5", "6", true], ["NOTAM", "1", "1", false]],
    sections: [{ title: "שינויים", head: ["סטטוס", "פריט", "פרטים", "מרחק"], rows: [{ status: "חדש", sev: "גבוהה", high: true, id: "A1", title: "מגדל", lines: ["שורה 1", "שורה 2"], dist: "100 מ׳" }, { status: "הוסר", id: "", title: "עמוד", lines: [], dist: "" }], more: "ועוד 3" }], limitation: "מגבלה (limit)" },
});
const STAB_COMMON = { "[Content_Types].xml": "821324f3d4fa41854dbb3b5299284669dd7f37947a9e0f7e8a544c30f6874b52", "_rels/.rels": "b7ae6e1849778a0fa08ce4ad648050804c83b7a055e97ad92c7c234156896480", "word/styles.xml": "af724ef618faf368c7edcb318b378795cbd2c2b1f3144ef2517bbb66125255b5" };
const STAB_MEDIA = { "word/media/aerial.jpeg": "993ea42e5263f19fd69652835ae9ef949e9cca5289ec29dcd7d3aa2763afc78e", "word/media/overview.jpeg": "73281455a5e6186744d4ddbb1d5a10958c9d8e34f150c9f8912eaa4b8f3996ad", "word/media/street.jpeg": "1b19454a0c08acec12ecc9660d401862580f3f14a5f81fec8cb40751261e721c" };
// עדכון מכוון (סידור שדה 8 וערכי הטופס ל-Word): רק document.xml של build ושל buildSub (המודלים שכוללים את טופס הבקשה — תאי הערך בפסקה לכל שורה ואסימונים עם כיוון מפורש) השתנה; recheck, ה-rels, ה-styles והמדיה נשארו זהים בייט-בבייט
const STAB_PINS = {
  build: Object.assign({}, STAB_COMMON, STAB_MEDIA, { "word/media/region.jpeg": "3d85c860e1ff3d996a675417db2d108d9ed95a12b83f87e51991cd4774c9549d", "word/_rels/document.xml.rels": "94b283f459fe918d9a7f6dc978d305f2a4565278e4190edfcaa3bf75a58f8d73", "word/document.xml": "bfe873f96b82e1bb9fa22f66ef48a6b5463a646c46634055d8d47ad69e4e5dfe" }),
  buildSub: Object.assign({}, STAB_COMMON, STAB_MEDIA, { "word/_rels/document.xml.rels": "9a41c717be6b3e521cde0afa9f1899a67619a283d7201aa177ce481328556cc7", "word/document.xml": "e0fe31f6d05757644cf8885af39b078b55983076fb8ca9f96fb30054ca97ba5b" }),
  recheck: Object.assign({}, STAB_COMMON, { "word/_rels/document.xml.rels": "f9e1fe9d72180955ca75771db8ee686bdf5062d2fb542fa4aa712f133bd63737", "word/document.xml": "3ae97062c92cc419c0b6ffadc2eb5c85f2e196be702edfbf2cd63fce8d884f6e" }),
};
test("docx.js: ה-docx הרגיל זהה בייט-בבייט — build / buildRecheck של מודל קבוע מול טביעת SHA-256 מקובעת של כל חלק (document.xml, rels, styles, מדיה; core.xml מוחרג — חותמת זמן)", async () => {
  const sha = b => createHash("sha256").update(b).digest("hex"), got = {};
  for (const [k, run] of [["build", () => D.build(STAB_BUILD())], ["buildSub", () => D.build(STAB_SUB())], ["recheck", () => D.buildRecheck(STAB_RECHECK())]]) {
    const z = await JSZip.loadAsync(await run()), names = Object.keys(z.files).filter(n => !n.endsWith("/")).sort(), o = {};
    assert.ok(names.includes("docProps/core.xml"), k + ": core.xml קיים (ומוחרג מהטביעה)"); assert.ok(/<dcterms:created[^>]*>\d{4}-\d\d-\d\dT/.test(await z.file("docProps/core.xml").async("string")), "core.xml כולל חותמת זמן");
    for (const n of names) if (n !== "docProps/core.xml") o[n] = sha(await z.file(n).async("nodebuffer")); got[k] = o;
    assert.deepEqual(Object.keys(o).sort(), Object.keys(STAB_PINS[k]).sort(), k + ": רשימת החלקים"); assert.deepEqual(o, STAB_PINS[k], k + ": טביעת האצבע של כל חלק");
  }
  // המודלים אכן מפעילים את כל המסלולים שהטביעה אמורה לכסות (אחרת הטביעה לא מוכיחה דבר)
  const x = (await docxParts(await D.build(STAB_BUILD())))["word/document.xml"], r = (await docxParts(await D.buildRecheck(STAB_RECHECK())))["word/document.xml"];
  [["<w:cantSplit/>", "שורת טבלה רגילה"], ["<w:tblHeader/>", "כותרת טבלה"], ["<w:pageBreakBefore/>", "מעבר עמוד"], ["<wp:inline", "תמונה"], ["w:fill=\"EEEEEE\"", "כותרת עמודה"], ["<w:b/>", "מודגש"], ["<w:i/>", "נטוי"], ["דיווח לגורמים נוספים", "עמוד גורמים"], ["מצאי לפי קבוצות", "כיסוי"], ["יום ולילה בחלון הפעילות", "יום/לילה"], ["סיכום והגשה", "סיכום"], ["אישור סקירה אנושית", "סקירה"]].forEach(([t, w]) => assert.ok(x.includes(t), "build מכסה: " + w));
  assert.ok(/<w:bidiVisual\/><w:tblW/.test(x) && /<w:tblW[^>]*\/><w:bidiVisual\/>/.test(x), "שני סדרי bidiVisual: strict (גורמים) ושלב א׳"); assert.ok(r.includes("E0A800") && r.includes("FFF3CD") && r.includes("דוח בדיקה חוזרת") && /<w:bidiVisual\/><w:tblW/.test(r), "buildRecheck: באנר, טבלאות strict");
  assert.equal(new Set([got.build["word/document.xml"], got.buildSub["word/document.xml"], got.recheck["word/document.xml"]]).size, 3);
});

test("buildModel: כיסוי האזור הסמוך — ישוב בדיוק ברדיוס הנדרש נספר (≤), ערך מערכת גבוה מהנדרש אינו מורד לעולם, וצפיפות מערכת לא תקינה ← חסם שמרני (מוטנטים adjrow-lt, cov-raise-ge, cov-no-drow)", () => {
  const res = mkRes(NO_AIRPORT), CITY = [pnode("city", "רחוקה", 9000)], NN = () => [{ row: 3, dEdgeM: null }, { row: 4, dEdgeM: null }, { row: 5, dEdgeM: null }];
  const mk = (places, speed, mut, pilotOver) => { const a = S.autoDetect(res, scanOf(5, places), cfg, AIRFREE); if (mut) mut(a); const sys = S.defaultSel(res, a, cfg), pil = clone(sys); pil.aircraft[0].speed = speed; Object.assign(pil, pilotOver || {}); return { a, sys, m: S.buildModel(res, { system: sys, pilot: pil, auto: a, declaration: DECL() }, cfg, {}) }; };
  // גבול כולל: מהירות 60 ← 10.8 ק״מ (10,800 מ׳). ישוב מדרגה 5 במרחק בדיוק 10,800 מ׳ נספר; במרחק 10,800.001 — לא
  const reqM = S.adjacentKm(60) * 1000; assert.equal(reqM, 10800);
  const edge = mk([], 60, a => { a.adjacent.nearest = [NN()[0], NN()[1], { row: 5, dEdgeM: reqM }]; }), beyond = mk([], 60, a => { a.adjacent.nearest = [NN()[0], NN()[1], { row: 5, dEdgeM: reqM + 0.001 }]; });
  assert.deepEqual([edge.sys.adjPop, edge.m.adjPop, edge.m.adjCoverage.basis, edge.m.adjCoverage.raised, edge.m.adjCoverage.requiredPop, edge.m.warnings.length], [500, 50000, "exact", true, 50000, 1], "ישוב בדיוק ברדיוס הנדרש (≤ כולל)");
  assert.deepEqual([beyond.m.adjPop, beyond.m.adjCoverage.raised, beyond.m.adjCoverage.requiredPop, beyond.m.warnings.length], [500, false, 500, 0], "ישוב במרחק 0.001 מ׳ מעבר לרדיוס אינו נספר");
  // אינו מוריד לעולם: ערך המערכת (5,000) גבוה מהצפיפות המדויקת/השמרנית הנדרשת (500 / 50) — נשאר 5,000, בלי "העלאה" כלפי מטה ובלי אזהרה
  const high = a => { a.adjacent.adjPop = 5000; a.adjacent.row = 4; };
  const exactLow = mk(CITY, 60, a => { high(a); a.adjacent.nearest = NN(); }), consLow = mk(CITY, 60, a => { high(a); a.adjacent.nearest = null; a.adjacent.scanMax = { row: 2, adjPop: 50, km: 35 }; });
  assert.deepEqual([exactLow.sys.adjPop, exactLow.m.adjPop, exactLow.m.adjCoverage.basis, exactLow.m.adjCoverage.requiredPop, exactLow.m.adjCoverage.raised, exactLow.m.warnings.length], [5000, 5000, "exact", 500, false, 0], "מדויק");
  assert.deepEqual([consLow.m.adjPop, consLow.m.adjCoverage.basis, consLow.m.adjCoverage.requiredPop, consLow.m.adjCoverage.usedPop, consLow.m.adjCoverage.raised, consLow.m.warnings.length], [5000, "conservative", 50, 5000, false, 0], "שמרני");
  // צפיפות המערכת אינה שלמה 0..6 (מצב בנוי ידנית: auto.density.row = 3.5; המטיס בחר צפיפות תקינה): אין חישוב מדויק ← חסם שמרני מ-scanMax (לא Infinity ולא חישוב על ערך לא תקין)
  const odd = mk(CITY, 60, a => { a.density.row = 3.5; a.adjacent.nearest = NN(); }, { density: 3 });   // אין הבדל בין nearest ריק ל"לא תקין": ללא dRow תקין אין חישוב מדויק
  assert.deepEqual([odd.sys.density, odd.m.adjCoverage.basis, odd.m.adjCoverage.requiredPop, odd.m.adjPop, odd.m.adjCoverage.raised], [3.5, "conservative", 50000, 50000, true], "scanMax של העיר (דרגה 5)");
  assert.ok(odd.m.warnings[0].includes("לא ניתן היה לחשב את הצפיפות ברדיוס הנדרש מנתוני הסריקה"));
});

test("buildModel: כיסוי האזור הסמוך — מקרי גבול של החישוב המדויק: ישוב בתוך האזור (dEdgeM = 0) אינו מפיל לחסם השמרני; צפיפות מערכת 0 ו-6 תקינות; scanMax עם adjPop לא חוקי ← ללא הגבלה; הסבילות לרעש נקודה צפה ברדיוס (מוטנטים nok-gt0, bm-drow-0, bm-drow-6, bm-smok-pop, bm-start-eps)", () => {
  const res = mkRes(NO_AIRPORT), FAR = pnode("city", "רחוקה", 20000);   // עיר ב-19.8 ק״מ מקצה האזור: בתוך 35 ק״מ, מחוץ ל-10.8
  const mk = (places, speed, mut, pilotOver) => { const a = S.autoDetect(res, scanOf(5, places), cfg, AIRFREE); if (mut) mut(a); const sys = S.defaultSel(res, a, cfg), pil = clone(sys); pil.aircraft[0].speed = speed; Object.assign(pil, pilotOver || {}); return { a, sys, m: S.buildModel(res, { system: sys, pilot: pil, auto: a, declaration: DECL() }, cfg, {}) }; };
  const NN = () => [{ row: 3, dEdgeM: null }, { row: 4, dEdgeM: null }, { row: 5, dEdgeM: null }];
  // ישוב בתוך האזור (כפר, דרגה 3, בנקודת המרכז ← מרחק מהקצה 0 מ׳) + עיר רחוקה: מהירות 60 (10.8 ק״מ) ← חישוב מדויק (500; העיר ב-19.8 ק״מ אינה נספרת), לא החסם השמרני של 35 ק״מ (50,000)
  const inArea = mk([pnode("village", "במרכז", 0), FAR], 60);
  const nr = inArea.a.adjacent.nearest; assert.deepEqual(nr.map(x => x.row), [3, 4, 5]); assert.equal(nr[0].dEdgeM, 0, "הישוב בתוך האזור: dEdgeM = 0 בדיוק");
  assert.ok(nr[1].dEdgeM === nr[2].dEdgeM && Math.abs(nr[1].dEdgeM - 19800) < 10, "העיר הרחוקה (דרגות 4 ו-5): 20,000 מ׳ פחות רדיוס האזור (200): " + nr[1].dEdgeM);
  assert.deepEqual([inArea.a.adjacent.scanMax.adjPop, inArea.m.adjCoverage.basis, inArea.m.adjCoverage.requiredPop, inArea.m.adjPop, inArea.m.adjCoverage.raised, inArea.m.warnings.length], [50000, "exact", 500, 500, false, 0], "dEdgeM = 0 תקין ← מדויק");
  // ישוב בתוך האזור מדרגה 5 ב-dEdgeM = 0: גם ב-3/4/5 כולן 0 ← עדיין מדויק; ועם מערך nearest בנוי ידנית עם אפסים בכל השורות
  const city0 = mk([pnode("city", "במרכז", 0)], 60); assert.deepEqual(city0.a.adjacent.nearest.map(x => x.dEdgeM), [0, 0, 0]); assert.deepEqual([city0.m.adjCoverage.basis, city0.m.adjPop], ["exact", 50000], "עיר בתוך האזור: צפיפות 50,000 לכל רדיוס");
  const hand = mk([FAR], 60, a => { a.adjacent.nearest = [{ row: 3, dEdgeM: 0 }, { row: 4, dEdgeM: 0 }, { row: 5, dEdgeM: null }]; }); assert.deepEqual([hand.m.adjCoverage.basis, hand.m.adjCoverage.requiredPop, hand.m.adjPop], ["exact", 5000, 5000], "אפסים בנויים ידנית: דרגה 4 ב-0 מ׳");
  // צפיפות מערכת 0 ו-6 (מצב בנוי ידנית; הטווח התקף 0..6 כולל הקצוות): חישוב מדויק, לא חסם שמרני
  [[0, 50], [6, Infinity]].forEach(([row, pop]) => {
    const r = mk([FAR], 60, a => { a.density.row = row; a.adjacent.nearest = NN(); a.adjacent.row = row; });
    assert.equal(r.sys.density, row); assert.deepEqual([r.m.adjCoverage.basis, r.m.adjCoverage.requiredPop], ["exact", pop], "צפיפות מערכת " + row);
  });
  // scanMax עם adjPop שאינו אחד מ-POP_LIMITS (גם כש-km תקין = 35): אין לסמוך עליו — לא חסם שמרני ולא "מדויק" ← ללא הגבלה; זה נכון גם עם nearest תקין וגם עם nearest לא תקין (אחרת החסם היה 123 < 500, כלומר בלי העלאה בכלל)
  [123, "500", NaN, null, 0, -50, undefined].forEach(bad => [["nearest תקין", null], ["nearest חסר", a => { delete a.adjacent.nearest; }], ["nearest לא תקין", a => { a.adjacent.nearest[0].dEdgeM = -1; }]].forEach(([lab, mutNearest]) => {
    const r = mk([FAR], 60, a => { a.adjacent.scanMax = { row: 4, adjPop: bad, km: 35 }; if (mutNearest) mutNearest(a); }).m;
    assert.deepEqual([r.adjPop, r.adjCoverage.basis, r.adjCoverage.requiredPop, r.adjCoverage.usedPop, r.adjCoverage.raised], [Infinity, "conservative", Infinity, Infinity, true], "scanMax.adjPop=" + String(bad) + " " + lab);
  }));
  // scanMax תקין (adjPop מ-POP_LIMITS, km = 35) עם nearest לא תקין ← החסם השמרני עצמו (123 אינו ערך חוקי, 5000 כן)
  const cons = mk([FAR], 60, a => { a.adjacent.scanMax = { row: 4, adjPop: 5000, km: 35 }; delete a.adjacent.nearest; }).m; assert.deepEqual([cons.adjCoverage.basis, cons.adjCoverage.requiredPop, cons.adjPop], ["conservative", 5000, 5000]);
  // סבילות רדיוס (רעש נקודה צפה): רדיוס שנדרש גדול מהרדיוס שהוערך (5 ק״מ) בפחות מ-1e-9 ק״מ אינו פער ← adjCoverage null וללא אזהרה; פער של 4e-9 ק״מ ומעלה ← מופיע. (adjKm של הזיהוי חייב להיות בדיוק רדיוס המערכת, ולכן המהירות של המטיס היא הנעה)
  const SP_TOL = 27.777777783333335; assert.equal(S.adjacentKm(SP_TOL), 5 + 1e-9, "מהירות שנותנת בדיוק את הסבילות (5 + 1e-9 ק״מ)"); const rt = mk([FAR], SP_TOL).m; assert.deepEqual([rt.adjCoverage, rt.warnings.length], [null, 0], "הפרש השווה בדיוק לסבילות אינו פער (> ולא ≥; מוטנט bm-start-ge)");
  [[27.777777778, 4e-11], [27.77777778, 4e-10]].forEach(([sp, d]) => { const r = mk([FAR], sp).m; assert.ok(r.adjKm > 5 && r.adjKm - 5 < 1e-9 && Math.abs(r.adjKm - 5 - d) < 1e-12, "הפרש " + (r.adjKm - 5)); assert.equal(r.adjCoverage, null, "מהירות " + sp); assert.equal(r.warnings.length, 0); });
  [[27.7777778, 4e-9], [27.777778, 4e-8]].forEach(([sp]) => { const r = mk([FAR], sp).m; assert.ok(r.adjKm - 5 > 3e-9, "הפרש " + (r.adjKm - 5)); assert.notEqual(r.adjCoverage, null, "מהירות " + sp); assert.deepEqual([r.adjCoverage.basis, r.adjCoverage.raised, r.adjCoverage.requiredPop], ["exact", false, 500]); });
});

/* ================= סבב P1: נימוקים ארוכים לא נקטעים באמצע מילה, פיסוק, ספירה ביחיד ================= */
// שלוש "פערים קבועים" כמו ב-data/airspace.json (standing_gaps): כל פער הוא משפט שלם שמסתיים בנקודה
const GAPS3 = [
  "גבולות מרחבים צבאיים, אזורי הגבלה ואזורי סכנה אינם זמינים בפורמט דיגיטלי ולכן לא נבדקו מול האזור המבוקש; יש לבדוק אותם מול מקורות הרשות לפני כל פעילות בפועל באזור זה או בסמוך לו.",
  "מרחבים זמניים (NOTAM) משתנים בזמן אמת ואינם חלק מנתוני המערכת; ההגבלות התקפות בפועל ביום הטיסה עשויות להיות שונות מהמצב בעת הבדיקה ולכן יש לאמת אותן ביום הטיסה עצמו מול גורמים מוסמכים.",
  "גבולות שדות תעופה ללא מרחב מבוקר נבדקו לפי קרבה בלבד ולא לפי גבולות רשמיים (ללא גבולות)."
];
const longAirCheck = { controlled: false, modeS: false, complete: false, gaps: GAPS3, source: "AIP בדיקה", reasons: ["לפי AIP ישראל: לא נמצאה חפיפה עם מרחב מבוקר שגבולותיו זמינים בפורמט דיגיטלי."] };
const airReason = (m, k) => m.auto.basis.find(b => b.key === k).reasons;
const docRow = (d, startsWith) => { const t = d.blocks.find(b => b.t === "table" && b.head[0] === "נושא" && b.head[1] === "ערך"); assert.ok(t, "אין טבלת הבסיס"); const r = t.rows.find(x => x[0].startsWith(startsWith)); assert.ok(r, "אין שורה " + startsWith); return r; };
const noBadPunct = (t, name) => { assert.ok(!/\.;|;\s*;|\.\.(?!\.)|,\./.test(t), name + ": פיסוק כפול: " + (t.match(/.{20}(\.;|;\s*;|\.\.|,\.).{20}/) || [""])[0]); };
const longModel = () => { const r = mkRes(NO_AIRPORT); return { r, m: S.buildModel(r, stateFor(r, {}, { declaration: DECL() }, cfg, longAirCheck), cfg, INFO) }; };

test("נימוק מרחב אווירי ארוך (שלושה פערים קבועים): אינו נקטע באמצע מילה, בלי '.;' ובלי '..'; המסך והמסמך זהים", () => {
  const { m } = longModel(); const rs = airReason(m, "air.controlled"); const joined = rs.join("\n"); assert.ok(joined.length > 600, "אורך אמיתי: " + joined.length);
  const gapRsn = rs.find(r => r.includes("אינה שלמה")); assert.ok(gapRsn, rs.join("|")); for (const g of GAPS3) assert.ok(gapRsn.includes(g.replace(/[.;,:\s]+$/, "")), "הפער במלואו: " + g.slice(0, 30));
  assert.ok(/אינה שלמה: .*\.$/.test(gapRsn), "הנימוק מסתיים במשפט שלם: " + gapRsn.slice(-60)); noBadPunct(gapRsn, "מסך");
  const d = S.docModel(m); const cell = docRow(d, "מרחב אווירי מבוקר")[2]; assert.equal(cell, "• " + rs[0] + "\n• הפירוט — בסעיף 6 (ממצאי בדיקת המרחב האווירי).", "בסעיף 2 שורת הכותרת והפניה; הפירוט בסעיף 6"); noBadPunct(cell, "Word");
  const items = sec(d, 6).find(b => b.t === "list").items; noBadPunct(items.join("\n"), "Word"); for (const g of GAPS3) assert.ok(items.some(x => x.includes(g.replace(/[.;,:\s]+$/, ""))), "Word: הפער במלואו"); assert.ok(items.every(x => !x.endsWith("…") && /[^.]\.$/.test(x)), "כל פער במשפט אחד שלם");
  const kvRow = sec(d, 6).filter(b => b.t === "kv").reduce((a, b) => a.concat(b.rows), []).find(r => r[0] === "מרחב מבוקר (CTR/TMA)"); assert.equal(kvRow[1], rs.filter(x => !/אינה שלמה/.test(x)).map(x => "• " + x).join("\n"), "ממצאי הבדיקה בסעיף 6 זהים למסך (בלי שורת הפערים — היא ברשימה נפרדת)");
});
test("נימוק מרחב אווירי: בלי כפילות '.;' גם כשפער מסתיים בנקודה / נקודה-פסיק / נקודתיים; ובסעיף 6 הפסקה מסתיימת בנקודה אחת", () => {
  const ac = Object.assign(clone(longAirCheck), { gaps: ["פער א.", "פער ב;", "פער ג:", "פער ד", "פער ה. ", "פער ו ,"] }); const r = mkRes(NO_AIRPORT), m = S.buildModel(r, stateFor(r, {}, { declaration: DECL() }, cfg, ac), cfg, INFO);
  const g = airReason(m, "air.controlled").find(x => x.includes("אינה שלמה")); assert.ok(g.includes("פער א; פער ב; פער ג; פער ד; פער ה; פער ו"), g); noBadPunct(g, "פערים");
  const d = S.docModel(m); const items = sec(d, 6).find(b => b.t === "list").items; assert.deepEqual(items, ["פער א.", "פער ב.", "פער ג.", "פער ד.", "פער ה.", "פער ו."], "כל פער בשורה משלו ובנקודה אחת"); noBadPunct(items.join("\n"), "סעיף 6");
});
test("נימוק ארוך באמת (עשרה פערים של 300 תווים — מעל התקרה): נחתך בגבול פער / מילה עם '…', לא באמצע מילה; מסך ו-Word זהים; מתחת ל-3000 של docx", () => {
  const gaps = Array.from({ length: 10 }, (_, i) => ("פער מספר " + i + " בבדיקת המרחב האווירי: " + "מגבלה שלא נבדקה ויש לאמת אותה מול הרשות ").repeat(6).slice(0, 290).trim() + "."); assert.ok(gaps.every(g => g.length > 250 && g.length <= 300 && g.endsWith(".")));
  const ac = Object.assign(clone(longAirCheck), { gaps }); const r = mkRes(NO_AIRPORT), m = S.buildModel(r, stateFor(r, {}, { declaration: DECL() }, cfg, ac), cfg, INFO);
  const full = gaps.map(g => g.replace(/[.;,:\s]+$/, "")).join("; "); assert.ok(full.length > 2900, "הנימוק המלא ארוך מהתקרה: " + full.length);
  const scr = airReason(m, "air.controlled").find(x => x.includes("אינה שלמה")); assert.ok(scr.length <= 2900 && scr.endsWith("…"), "מסך: " + scr.length + " | " + scr.slice(-40));
  const body = scr.slice(0, -1), pre = "בדיקת המרחב האווירי שהתקבלה אינה שלמה: ", rest = body.slice(pre.length); assert.ok(body.startsWith(pre) && full.startsWith(rest), "תחילית אמיתית של הנימוק (בלי שיבוש פנימי)");
  assert.equal(full.charAt(rest.length), ";", "החיתוך בגבול פער שלם (סוף משפט עדיף על סוף מילה): …" + rest.slice(-15) + "|" + full.slice(rest.length, rest.length + 10)); assert.ok(gaps.map(g => g.replace(/[.;,:\s]+$/, "")).some(g => rest.endsWith(g)), "הנימוק מסתיים בפער שלם"); assert.ok(!/[;,:\s]…$/.test(scr), "בלי פיסוק לפני ה-'…'");
  const dm8 = S.docModel(m), cell = docRow(dm8, "מרחב אווירי מבוקר")[2]; assert.ok(cell.length < 400, "בסעיף 2 רק שורת הכותרת והפניה: " + cell.length); assert.ok(cell.startsWith("• " + airReason(m, "air.controlled")[0].slice(0, 30)));
  const items8 = sec(dm8, 6).find(b => b.t === "list").items; assert.equal(items8.length, 10, "עשרת הפערים ברשימה, כל אחד בשורה משלו"); assert.ok(items8.every(x => x.length <= 301 && x.endsWith(".") && !x.endsWith("…")), "אף פער לא נקטע באמצע");
  const d = S.docModel(m); const bytes = D.buildSora(d); assert.ok(bytes, "ה-Word נבנה"); assert.ok(strings(d).every(x => x.length <= 3000), "אף מחרוזת לא מגיעה לתקרת docx (3000)");
});
test("נימוק מרחב אווירי אמיתי (data/airspace.json + airspace.js): הנימוק לא נקטע באמצע מילה, בלי '.;' / '..', מסך = Word", () => {
  const A = require(path.join(REQ, "js/airspace.js")), data = J("members-k38p/data/airspace.json"); const r = mkRes({ airfields: [{ name: "הרצליה", type: "aerodrome", d: 2500, icao: "LLHZ" }] });
  const ac = A.check({ area: { kind: "circle", lat: 32.1, lon: 34.8, R: 200 }, heightM: 80, airfields: r.airfields }, data, { nowMs: Date.now() }); assert.ok(ac && Array.isArray(ac.gaps) && ac.gaps.length >= 3, "הפערים הקבועים מגיעים מהנתונים");
  const m = S.buildModel(r, stateFor(r, {}, { declaration: DECL() }, cfg, ac), cfg, INFO), rs = airReason(m, "air.controlled"), joined = rs.join("\n"); const gapRsn = rs.find(x => x.includes("אינה שלמה")); assert.ok(gapRsn && gapRsn.length > 500, "הנימוק האמיתי ארוך מ-500 (נחתך בעבר): " + (gapRsn || "").length);
  for (const g of ac.gaps) assert.ok(gapRsn.includes(g.replace(/[.;,:\s]+$/, "")), "הפער במלואו"); noBadPunct(joined, "מסך");
  const d9 = S.docModel(m), cell = docRow(d9, "מרחב אווירי מבוקר")[2]; assert.equal(cell, "• " + rs[0] + "\n• הפירוט — בסעיף 6 (ממצאי בדיקת המרחב האווירי).");
  const items9 = sec(d9, 6).find(b => b.t === "list").items; for (const g of ac.gaps) assert.ok(items9.some(x => x.includes(g.replace(/[.;,:\s]+$/, ""))), "הפער במלואו בסעיף 6"); noBadPunct(items9.join("\n"), "Word"); assert.ok(items9.every(x => /[^.]\.$/.test(x) && !x.endsWith("…")), "הנימוק האמיתי לא נקטע");
});
test("ספירה ביחיד / ברבים: מבנה אחד / ישוב אחד / מקום התקהלות אחד / ערך אחד ששונה (מסך ו-Word)", () => {
  const r = mkRes(NO_AIRPORT), d1 = detect(r, scanOf(1), cfg, AIRFREE), dn = detect(r, scanOf(340), cfg, AIRFREE);
  const dens = a => a.basis.find(b => b.key === "density").reasons.join(" | "); assert.ok(dens(d1).includes("נספר מבנה אחד ב-OpenStreetMap") && !/נספרו 1 |(^|\s)1 מבנים/.test(dens(d1)), dens(d1)); assert.ok(/נספרו 340 מבנים/.test(dens(dn)), dens(dn));
  const one = detect(mkRes(NO_AIRPORT), scanOf(5, [pnode("village", "כפר", 1000)]), cfg, AIRFREE); const pop = (a, k) => a.basis.find(b => b.key === k).reasons.join(" | "); assert.ok(!/(^|\s)1 ישובים|ב-1 ישוב/.test(pop(one, "adjPop")), pop(one, "adjPop")); assert.ok(/ישוב אחד ברדיוס/.test(pop(one, "adjPop")), pop(one, "adjPop"));
  const v1 = detect(mkRes(NO_AIRPORT), scanOf(5, [], [venue("stadium", "אצטדיון")]), cfg, AIRFREE); const ass = v1.basis.find(b => b.key === "assembly").reasons.join(" | "); assert.ok(!/(^|\s)1 מקומות/.test(ass), ass); assert.ok(/מקום התקהלות אפשרי אחד/.test(ass), ass);
  const f = fullState(false), pil = clone(f.sys); pil.density = f.sys.density === 4 ? 3 : 4; const s1 = S.buildModel(f.res, { system: f.sys, pilot: pil, auto: f.auto, declaration: DECL() }, cfg, INFO), t1 = allText(sec(S.docModel(s1), 3)); assert.ok(/המפעיל קבע ערך אחד בהערכה/.test(t1) && !/קבע 1 ערכים/.test(t1), t1.slice(0, 200));
  const s3 = docOf(true); assert.ok(allText(sec(s3.d, 3)).includes("המפעיל קבע 3 ערכים בהערכה"), "ריבוי נשאר");
});
test("נימוק ארוך בלי שום סימן פיסוק (בנוי ידנית ב-auto.basis): נחתך בסוף מילה עם '…' — לא באמצע מילה; נימוק קצר לא נוגע", () => {
  const res = mkRes(NO_AIRPORT), auto = detect(res, scanOf(340), cfg, AIRFREE), sys = S.defaultSel(res, auto, cfg);
  const word = "מילהארוכהמאוד", head = "משפט ראשון קצר. ", huge = head + (word + " ").repeat(400).trim(); assert.ok(huge.length > 5000 && !/[.;!?\n]/.test(huge.slice(head.length)));   // משפט קצר בתחילה בלבד: סוף המשפט רחוק מחצי התקרה ולכן לא נבחר
  const a2 = clone(auto); a2.basis.find(b => b.key === "density").reasons = [huge, "נימוק קצר."]; a2.basis.find(b => b.key === "assembly").reasons = ["קצר ושלם"];
  const m = S.buildModel(res, { system: sys, pilot: clone(sys), auto: a2 }, cfg, INFO), r = m.auto.basis.find(b => b.key === "density").reasons;
  assert.ok(r[0].length <= 2900 && r[0].endsWith("…"), "אורך " + r[0].length); const body = r[0].slice(0, -1); assert.ok(body.endsWith(word) && !/\s$/.test(body), "מסתיים במילה שלמה: " + body.slice(-20)); assert.ok(body.startsWith(head) && body.slice(head.length).split(" ").every(w => w === word), "אין מילה שבורה");
  assert.ok(body.length > 1450, "נחתך קרוב לתקרה ולא מוקדם: " + body.length); assert.equal(r[1], "נימוק קצר."); assert.deepEqual(m.auto.basis.find(b => b.key === "assembly").reasons, ["קצר ושלם"], "נימוק שלם לא משתנה");
  const cell = docRow(S.docModel(m), "צפיפות")[2]; assert.ok(cell.length <= 2900, "Word: " + cell.length);
});
test("צפיפות: 'כ-N מבנים לקמ״ר' — יחיד רק כש-N = 1 (שטח גדול ומבנה אחד)", () => {
  const big = mkRes(Object.assign({ R: 600 }, NO_AIRPORT), { radius: 600 }); const d = n => detect(big, scanOf(n), cfg, AIRFREE).basis.find(b => b.key === "density").reasons.join(" | ");
  const one = d(1), few = d(2); assert.ok(/כ-1 מבנה לקמ״ר/.test(one) && !/כ-1 מבנים/.test(one), one); assert.ok(/כ-2 מבנים לקמ״ר/.test(few) && !/כ-2 מבנה /.test(few), few);
});
test("תקרת הנימוק: בדיוק 2,900 תווים לא נחתך; 2,901 נחתך עם '…' (גבול התקרה)", () => {
  const res = mkRes(NO_AIRPORT), auto = detect(res, scanOf(340), cfg, AIRFREE), sys = S.defaultSel(res, auto, cfg), mk = len => { const a2 = clone(auto); a2.basis.find(b => b.key === "density").reasons = [("א ").repeat(len).slice(0, len).replace(/ $/, "ב")]; return S.buildModel(res, { system: sys, pilot: clone(sys), auto: a2 }, cfg, INFO).auto.basis.find(b => b.key === "density").reasons[0]; };
  const at = mk(2900), over = mk(2901); assert.equal(at.length, 2900); assert.ok(!at.endsWith("…"), "בדיוק התקרה — שלם"); assert.ok(over.endsWith("…") && over.length < 2900, "מעל התקרה — נחתך: " + over.length);
  const near = mk(2899); assert.equal(near.length, 2899); assert.ok(!near.endsWith("…"));
});

test("ניסוח נקי לרשות: אין הערות מערכת / הערות למבקש, והקובץ אינו מזכיר שהמסמך נעשה אוטומטית או שאינו מאושר", () => {
  assert.equal(S.TEXT.pilotNotes, undefined, "ההערות למבקש הוסרו");
  const BAD = /נקבע(?:ה|ו)? אוטומטית|הצפיפות האוטומטית|הזיהוי האוטומטי|אוטומטית על ידי|על ידי המערכת|המערכת קבעה|מהגדרות המערכת|ערך המערכת|ערכי המערכת|ברירת מחדל|ברירת המחדל|אינדיקציה|אינו מובטח|אינם מובטחים|אין לראות|אינו תחליף|אינם תחליף|כדאי|הערה:|נוסח בסיס|לא אושר|טרם אושר|הוזן על ידכם|לא נבדק על ידי|\(אם יש\)|אם היו/;
  [true, false].forEach(changed => {
    const { d } = docOf(changed), txt = allText(d).split(cfg.sora.override_declaration.text).join("");   // נוסח ההצהרה המאושר אינו נבחן כאן — הוא נשאר כמות שהוא
    const hit = txt.match(new RegExp(".{0,30}(" + BAD.source + ").{0,30}"));
    assert.ok(!hit, "ניסוח אסור בקובץ (changed=" + changed + "): " + (hit && hit[0]));
  });
  const { d } = docOf(true), all = allText(d); assert.ok(S.TEXT.docBasis.length < 200 && all.split(S.TEXT.docBasis).length - 1 === 1, "משפט בסיס אחד, קצר, בקובץ");
});
test("הקובץ זהה בכל מקום: docModel + buildSora דטרמיניסטיים (אותם נתונים ← אותם בלוקים ואותו document.xml), בלי תלות בהערות המערכת", async () => {
  const a = docOf(true), b = docOf(true); assert.deepEqual(a.d, b.d, "אותו מודל");
  const x1 = (await docxParts(await D.buildSora(a.d)))["word/document.xml"], x2 = (await docxParts(await D.buildSora(b.d)))["word/document.xml"]; assert.equal(x1, x2, "אותו document.xml");
  assert.ok(!a.d.blocks.some(blk => blk.note), "אין note");
});

/* ---------- עיצוב שני של נוהל הסיכונים (design: 2): כותרות בפס, נקודות, תחתית, כיווניות ---------- */
const D2 = (blocks, extra) => Object.assign({ design: 2, title: "כותרת", blocks }, extra || {});
const build2 = async d => { const parts = await docxParts(await D.buildSora(d)); return { parts, xml: parts["word/document.xml"] }; };
const plain = t => unx(t).replace(/[\u200F\u202A\u202C]/g, "");

test("design 2: כותרת סעיף היא פס בן שלושה תאים — מספר, שם, שלב — והמספר לא נדבק לטקסט (בלי \"7.\" בפסקה אחת עם העברית)", async () => {
  const { xml } = await build2(D2([{ t: "h", text: "7. רמת האבטחה והשלמות (SAIL) — Step #7", num: "7", title: "רמת האבטחה והשלמות (SAIL)", tag: "שלב 7" }]));
  const ps = paras(xml).map(plain).filter(Boolean); assert.deepEqual(ps, ["כותרת", "7", "רמת האבטחה והשלמות (SAIL)", "שלב 7"], "מספר / שם / שלב — כל אחד בפסקה משלו");
  assert.ok(!ps.some(x => /^7\.\s/.test(x)), "אין \"7. \" בראש פסקה"); assert.equal((xml.match(/<w:tbl>/g) || []).length, 1, "הפס הוא טבלה אחת"); assert.equal((xml.match(/<w:tc>/g) || []).length, 3, "שלושה תאים");
  assert.ok(/w:fill="1F3864"/.test(xml) && /w:fill="E8EEF7"/.test(xml), "תא המספר כחול כהה ושאר הפס בהיר");
  const two = (await build2(D2([{ t: "h", text: "תיאור" }]))).xml; assert.equal((two.match(/<w:tc>/g) || []).length, 1, "בלי מספר ובלי שלב — תא אחד");
  const sub = (await build2(D2([{ t: "h", text: "4. נפח", num: "4", title: "נפח תפעולי", sub: "Flight Geography · Contingency Volume" }]))).xml; assert.ok(paras(sub).map(plain).includes("Flight Geography · Contingency Volume"), "שורת משנה בתוך תא השם");
});

test("design 2: שורה שנפתחת ב'• ' היא נקודה עם כניסה תלויה (w:left + w:hanging) ובלי '• ' כפול; שאר השורות פסקאות רגילות", async () => {
  const { xml } = await build2(D2([{ t: "kv", rows: [["תווית", "שורה רגילה\n• נקודה א\n• נקודה ב"]] }, { t: "list", items: ["פריט"] }]));
  const ps = paras(xml).map(plain); assert.ok(ps.includes("•  נקודה א") && ps.includes("•  נקודה ב") && ps.includes("•  פריט") && ps.includes("שורה רגילה"), ps.join("|"));
  assert.equal((xml.match(/<w:ind w:left="\d+" w:hanging="\d+"\/>/g) || []).length, 3, "כניסה תלויה לכל נקודה (ולא לשורה הרגילה)");
  assert.ok(!ps.some(x => /•\s+•/.test(x)), "בלי נקודה כפולה");
});

test("design 2: תחתית עם 'עמוד X מתוך Y' (שדות PAGE ו-NUMPAGES) — חלק, קשר וסוג תוכן; footerReference ראשון ב-sectPr; XML תקין. בלי design 2 — אין תחתית", async () => {
  const { parts, xml } = await build2(D2([{ t: "p", text: "x" }]));
  const ft = parts["word/footer1.xml"]; assert.ok(ft && ft.includes('w:instr="PAGE"') && ft.includes('w:instr="NUMPAGES"') && plain(paras(ft)[0]).startsWith("עמוד "), ft);
  assert.ok(parts["word/_rels/document.xml.rels"].includes('Id="rIdFtr"') && parts["word/_rels/document.xml.rels"].includes("relationships/footer"));
  assert.ok(parts["[Content_Types].xml"].includes('PartName="/word/footer1.xml"'));
  assert.ok(/<w:sectPr><w:footerReference w:type="default" r:id="rIdFtr"\/><w:pgSz/.test(xml), "footerReference ראשון ב-sectPr");
  for (const [n, t] of Object.entries(parts)) { const r = xmllint(t); if (r) assert.equal(r.status, 0, n + "\n" + r.stderr); }
  const old = await docxParts(await D.buildSora({ title: "t", blocks: [{ t: "p", text: "x" }] })); assert.ok(!old["word/footer1.xml"] && !old["word/_rels/document.xml.rels"].includes("rIdFtr") && !old["word/document.xml"].includes("footerReference"), "המסמך הישן (טופס התיאום) ללא תחתית — בייט-בבייט כמקודם");
});

test("design 2: כיווניות — כל אסימון לטיני/מספרי ריצה אחת: LRE/PDF מאוזנים, RLM אחרי כל אסימון, מספר נקי ללא סימוני כיוון, יחידות ('1,000 מ׳') נשארות צמודות למספר", async () => {
  const { xml } = await build2(D2([{ t: "p", text: "במרווח הבטיחות (1,000 מ׳) מקצה האזור: Ben-Gurion TMA - Northern Beach Sector — 236 מ׳; גובה 2,500 רגל AMSL; AIRAC 2/26 (26.11.2026)." }, { t: "h", text: "7. SAIL", num: "7", title: "רמת האבטחה והשלמות (SAIL)", tag: "שלב 7" }]));
  const runs = [...xml.matchAll(/<w:r><w:rPr>([\s\S]*?)<\/w:rPr><w:t xml:space="preserve">([\s\S]*?)<\/w:t><\/w:r>/g)].map(m => ({ rtl: m[1].includes("<w:rtl/>"), t: m[2] }));
  assert.equal(runs.join("").split("\u202A").length, runs.join("").split("\u202C").length, "LRE ו-PDF מאוזנים");
  const num = runs.find(r => r.t === "1,000"); assert.ok(num && !num.rtl, "מספר נקי: ריצה נפרדת בלי w:rtl ובלי סימוני כיוון");
  const latin = runs.find(r => r.t.includes("Ben-Gurion TMA - Northern Beach Sector")); assert.ok(latin && !latin.rtl && latin.t.endsWith("\u200F"), "מונח באנגלית: ריצה אחת, בלי w:rtl, ו-RLM אחריה");
  const rtlText = runs.filter(r => r.rtl).map(r => r.t).join(""); assert.ok(rtlText.includes(" מ׳)") || rtlText.includes("מ׳"), "היחידה בעברית (ריצת RTL)");
  assert.ok(runs.every(r => !r.rtl || !/[A-Za-z]/.test(r.t.replace(/[\u200F\u202A\u202C]/g, ""))), "בריצת RTL אין אותיות לטיניות");
});

test("design 2: אימות מחמיר — summary / סוג בלוק / שורת טבלה פגומים נדחים; צבע וגודל נבדקים כמו קודם; קלט עוין לא נכתב כ-XML גולמי", async () => {
  for (const b of [{ t: "summary", items: "x" }, { t: "summary", items: [["a"]] }, { t: "nope" }, { t: "table", head: [], rows: [] }, { t: "table", head: ["a", "b"], rows: [["1"]] }, { t: "p", text: "x", color: "red\"/><w:evil" }, { t: "p", text: "x", size: 2 }, null])
    await assert.rejects(() => D.buildSora(D2([b])), /buildSora/, JSON.stringify(b));
  const evil = "<w:evil/>&\"'\u202E\u0000", { xml } = await build2(D2([{ t: "h", text: evil, title: evil, num: evil, tag: evil, sub: evil }, { t: "summary", items: [[evil, evil]] }, { t: "sub", text: evil }, { t: "kv", rows: [[evil, "• " + evil]] }]));
  assert.ok(!xml.includes("<w:evil") && !/[\u202E\u0000]/.test(xml), "בלי תג גולמי ובלי תווי כיוון/שליטה");
  const e = await build2(D2([{ t: "summary", items: [] }, { t: "kv", rows: [] }])); assert.ok(!e.xml.includes("<w:tbl>"), "טבלה בלי פריטים אינה נכתבת");
});

test("design 2: טבלה — כותרת כחולה חוזרת (tblHeader), עמודת תוויות מוצללת (lead), mute — שורות מתחת לראשונה קטנות ואפורות; שורה ארוכה מאוד רשאית להישבר", async () => {
  const long = "א".repeat(800), { xml } = await build2(D2([{ t: "table", head: ["נושא", "ערך"], rows: [["שורה", "קצר\nSecond line"], ["ארוכה", long]], w: [1, 2], lead: true, mute: [1] }]));
  assert.ok(xml.includes("<w:tblHeader/>") && /w:fill="2F5597"/.test(xml) && /w:fill="F3F6FA"/.test(xml), "כותרת כחולה ותוויות מוצללות");
  assert.ok(/<w:color w:val="595959"\/><w:sz w:val="16"\/>/.test(xml), "שורה שנייה בעמודת mute: קטנה (8pt) ואפורה");
  const trs = xml.match(/<w:tr>[\s\S]*?<\/w:tr>/g); assert.ok(trs[1].includes("<w:cantSplit/>") && !trs[2].includes("<w:cantSplit/>"), "שורה קצרה לא נשברת בין עמודים; שורה של מעל 700 תווים כן");
  const widths = [...xml.matchAll(/<w:gridCol w:w="(\d+)"\/>/g)].map(m => +m[1]); assert.equal(widths.reduce((a, c) => a + c, 0), 9906, "רוחבי העמודות מסתכמים לרוחב הדף");
});

test("מסמך נוהל הסיכונים האמיתי (docModel) בעיצוב שני: אין \"N. \" בראש פסקה, כל 11 הסעיפים כפסים, תיבת סיכום בראש, אין קו ריק לכתיבה, ו-XML תקין", async () => {
  const { xml, parts } = await build2(S.docModel(docOf(true).m)), ps = paras(xml).map(plain);
  assert.ok(!ps.some(x => /^\d{1,2}\.\s/.test(x)), "אין פסקה שנפתחת במספר סעיף עם נקודה: " + ps.filter(x => /^\d{1,2}\.\s/.test(x)).join("|"));
  for (let n = 1; n <= 11; n++) assert.ok(ps.includes(String(n)), "פס לסעיף " + n);
  assert.ok(ps.includes("רמת אבטחה (SAIL)") && ps.includes("Containment נדרש") && ps.includes("סוג הפעלה"), "תיבת הסיכום");
  assert.ok(!xml.includes("____") && !ps.includes("אסמכתא של המפעיל"), "אין עמודת אסמכתא ריקה"); assert.ok(ps.includes("האסמכתאות ליעדי הבטיחות מוחזקות אצל המפעיל ויוצגו לפי דרישת הרשות."));
  for (const [n, t] of Object.entries(parts)) { const r = xmllint(t); if (r) assert.equal(r.status, 0, n + "\n" + r.stderr); }
});
