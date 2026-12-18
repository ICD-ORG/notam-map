// בדיקת חיווט הדף (בלי דפדפן, בלי רשת, מהירה ודטרמיניסטית): index.html כולל את כל הסקריפטים בסדר הנכון, כל קובץ שהשתנה קיבל מספר גרסה (?v=N) חדש,
// דגלי config.json פעילים, וקובצי הנתונים שהקוד מושך קיימים ותקינים. אלה כשלים שבדיקות היחידה לא רואות (הקובץ קיים אך הדף לא טוען אותו / טוען עותק ישן מהמטמון).
// בנוסף: שער "סקריפט ישן" (inline בסוף index.html, ראו סעיף 6) — קיים, מתאים לסימונים ש-ui.js / recheckui.js מגדירים בשורה הראשונה, ופועל נכון (מורץ ב-vm מול DOM מדומה).
// הרצה: node --test tests/requests/wiring.test.mjs
// משתני סביבה:
//   WIRING_TEST_ROOT=<עותק של הריפו>  — לבדיקת מוטציות בלבד.
//   WIRING_TEST_BASE=<מצביע git>      — הבסיס להשוואת מספרי ?v= (ברירת מחדל: HEAD; ב-CI: origin/main, ראו tests.yml). עם HEAD אחרי commit או ב-checkout רדוד העותק זהה לבסיס, ולכן הבדיקות ריקות (הדפסה
//     ״קבצים ששונו מול HEAD: אין״) ואינן תופסות סקריפט ששונה בלי העלאת ?v=. בבקשת מיזוג יש להצביע על הענף שאליו ממזגים (git fetch origin main --depth=1; WIRING_TEST_BASE=origin/main).
//     מצביע שאינו קיים בעותק (או בלי git) — בדיקות הגרסה מדולגות בהודעה ברורה שמציינת אותו; הן אינן נכשלות.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { FEATURE_FLAGS, forceFlagsOn } from "../helpers/config.mjs";
import { ariaCheckboxNames, ariaKey } from "../helpers/aria.mjs";

const require = createRequire(import.meta.url);
const ROOT = process.env.WIRING_TEST_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "members-k38p/requests";          // תיקיית האפליקציה ביחס לשורש הריפו (כנתיב git)
const REQ = path.join(ROOT, APP), DATA = path.join(ROOT, "members-k38p", "data");
const readReq = p => fs.readFileSync(path.join(REQ, p), "utf8");
const HTML = readReq("index.html");

/* ================= ניתוח <script src> ================= */
function scriptsOf(html) {
  const out = [], re = /<script\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const src = m[1] !== undefined ? m[1] : m[2], q = src.indexOf("?"), p = q < 0 ? src : src.slice(0, q), query = q < 0 ? "" : src.slice(q + 1);
    const v = /(?:^|&)v=([^&]*)/.exec(query);
    out.push({ src, path: p, query, v: v ? v[1] : null, ext: /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(p), at: m.index });
  }
  return out;
}
const ALL = scriptsOf(HTML), LOCAL = ALL.filter(s => !s.ext);
const idx = name => LOCAL.findIndex(s => s.path === "js/" + name + ".js");
const pos = name => { const i = idx(name); assert.ok(i >= 0, "index.html אינו טוען את js/" + name + ".js"); return i; };

/* ================= git: הבסיס להשוואת הגרסאות (WIRING_TEST_BASE, ברירת מחדל HEAD) ================= */
const BASE = (process.env.WIRING_TEST_BASE || "").trim() || "HEAD";
let GIT = null;   // null = זמין; מחרוזת = סיבת הדילוג
if (BASE.startsWith("-") || /[\s\u0000-\u001f]/.test(BASE)) GIT = "WIRING_TEST_BASE אינו שם מצביע תקין של git: " + JSON.stringify(BASE.slice(0, 40));
else {
  try { execFileSync("git", ["rev-parse", "--verify", "--quiet", BASE + "^{commit}"], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] }); }
  catch (e) { GIT = "הבסיס להשוואה (" + BASE + ") אינו זמין בעותק הזה — git אינו מותקן, אין מאגר, או שהמצביע אינו קיים (ב-CI: git fetch origin main --depth=1 ואז WIRING_TEST_BASE=origin/main)"; }
}
const gitShow = p => {   // תוכן הקובץ בבסיס כ-Buffer, או null אם הקובץ לא היה קיים שם
  try { return execFileSync("git", ["show", BASE + ":" + p], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { return null; }
};

/* ================= 1. כל סקריפט מקומי קיים ================= */
test("wiring: כל <script src> מקומי מצביע על קובץ קיים ולא ריק, בלי כפילויות", () => {
  assert.ok(LOCAL.length >= 20, "נמצאו רק " + LOCAL.length + " סקריפטים מקומיים — הניתוח של index.html שבור?");
  const seen = new Set();
  for (const s of LOCAL) {
    assert.ok(!path.isAbsolute(s.path) && !s.path.split("/").includes(".."), "נתיב סקריפט חשוד: " + s.src);
    const f = path.join(REQ, s.path);
    assert.ok(fs.existsSync(f) && fs.statSync(f).isFile(), "index.html מפנה לקובץ שאינו קיים: " + s.src);
    assert.ok(fs.statSync(f).size > 100, "הקובץ ריק או קטוע: " + s.src);
    assert.ok(!seen.has(s.path), "הסקריפט נטען פעמיים: " + s.src);
    seen.add(s.path);
  }
});

test("wiring: כל קובץ js/*.js בתיקייה נטען מהדף (אין קובץ יתום), וההפניות לספריות הצד-שלישי הן מקומיות", () => {
  const files = fs.readdirSync(path.join(REQ, "js")).filter(f => f.endsWith(".js")).map(f => "js/" + f);
  const loaded = new Set(LOCAL.map(s => s.path));
  for (const f of files) assert.ok(loaded.has(f), f + " קיים אך index.html אינו טוען אותו");
  for (const s of ALL.filter(x => x.ext)) assert.fail("סקריפט חיצוני בדף (נטען מרשת צד שלישי): " + s.src);
});

/* ================= 2. סדר הטעינה ================= */
test("wiring: backup.js / airspace.js / advisory.js נטענים לפני ui.js; recheckui.js אחרי backup.js; advisory אחרי airspace", () => {
  const ui = pos("ui");
  for (const n of ["backup", "airspace", "advisory"]) assert.ok(pos(n) < ui, n + ".js חייב להיטען לפני ui.js");
  assert.ok(pos("recheckui") > pos("backup"), "recheckui.js חייב להיטען אחרי backup.js");
  assert.ok(pos("advisory") > pos("airspace"), "advisory.js חייב להיטען אחרי airspace.js (הוא קורא ל-ReqAirspace)");
});

test("wiring: soraui.js אחרי sora.js ו-docx.js ולפני ui.js", () => {
  assert.ok(pos("soraui") > pos("sora"), "soraui.js מקבל את ReqSora בזמן הטעינה — חייב להיטען אחרי sora.js");
  assert.ok(pos("soraui") > pos("docx"), "soraui.js בונה את ה-Word דרך ReqDocx.buildSora — חייב להיטען אחרי docx.js");
  assert.ok(pos("soraui") < pos("ui"), "ui.js מחבר את ה-hook ל-ReqSoraUI — soraui.js חייב להיטען לפניו");
  assert.ok(pos("docx") < pos("ui") && pos("sora") < pos("ui"));
});

// סדר לפי תלויות הטעינה האמיתיות: בשורת ה-UMD של כל קובץ (else root.X = factory(root.A, root.B)) כל ארגומנט שהוא בדיוק root.Name נקרא בזמן הטעינה
test("wiring: כל תלות UMD של טעינה (factory(root.X, …)) נטענת לפני הקובץ שצורך אותה", () => {
  const EXTERNAL = { JSZip: "vendor/jszip.min.js", L: "vendor/leaflet/leaflet.js" };
  const provides = {};                    // שם גלובלי ← נתיב הקובץ שמגדיר אותו
  const umd = {};                         // נתיב ← רשימת גלובלים שנדרשים בזמן הטעינה
  const plain = [];
  for (const s of LOCAL.filter(x => x.path.startsWith("js/"))) {
    const src = readReq(s.path);
    const m = /else\s+root\.(\w+)\s*=\s*factory\(/.exec(src);
    if (!m) { plain.push(s.path); continue; }   // סקריפט רגיל (לא UMD): אין לו תלויות טעינה שאפשר לגזור מהקובץ
    provides[m[1]] = s.path;
    let i = m.index + m[0].length, depth = 1, cur = "", args = [];
    for (; i < src.length && depth > 0; i++) {
      const c = src[i];
      if (c === "(" || c === "[" || c === "{") depth++;
      else if (c === ")" || c === "]" || c === "}") { depth--; if (depth === 0) break; }
      if (c === "," && depth === 1) { args.push(cur.trim()); cur = ""; } else cur += c;
    }
    args.push(cur.trim());
    umd[s.path] = args.map(a => (/^root\.(\w+)$/.exec(a) || [])[1]).filter(Boolean);
  }
  let checked = 0;
  for (const [file, deps] of Object.entries(umd)) {
    for (const g of deps) {
      const provider = provides[g] || EXTERNAL[g];
      assert.ok(provider, file + " דורש את הגלובלי " + g + " אך אף קובץ בדף לא מגדיר אותו");
      const a = LOCAL.findIndex(s => s.path === provider), b = LOCAL.findIndex(s => s.path === file);
      assert.ok(a >= 0, provider + " (מספק את " + g + ") אינו נטען מהדף");
      assert.ok(a < b, file + " דורש את " + g + " בזמן הטעינה, אך " + provider + " נטען אחריו");
      checked++;
    }
  }
  assert.ok(checked >= 4, "נבדקו רק " + checked + " תלויות — הניתוח של שורות ה-UMD שבור?");
  for (const n of ["sora", "soraui", "docx", "output", "backup", "airspace", "advisory", "recheckui"]) assert.ok(umd["js/" + n + ".js"], "js/" + n + ".js אמור להיות מודול UMD (else root.X = factory(...)) — " + (plain.includes("js/" + n + ".js") ? "השורה לא נמצאה" : "לא נטען"));
  // soraui ← sora ו-docx ← JSZip הן התלויות שמוכרחות להיות מכוסות כאן
  assert.ok(umd["js/soraui.js"].includes("ReqSora"), "soraui.js אינו מקבל את ReqSora בשורת ה-UMD");
  assert.ok(umd["js/docx.js"].includes("JSZip"), "docx.js אינו מקבל את JSZip בשורת ה-UMD");
});

/* ================= 3. מספרי גרסה (?v=N) ================= */
test("wiring: sora.js / docx.js / output.js / soraui.js / backup.js / advisory.js (וגם ui.js) נושאים ?v=N מספרי", () => {
  for (const n of ["sora", "docx", "output", "soraui", "ui", "backup", "advisory"]) {
    const s = LOCAL[pos(n)];
    assert.match(s.v || "", /^[1-9]\d*$/, "js/" + n + ".js חייב לשאת ?v=N (מספר שלם חיובי); נמצא: " + s.src);
  }
});

test("wiring: כל קובץ JS שתוכנו השתנה מול הבסיס (WIRING_TEST_BASE, ברירת מחדל HEAD) קיבל מספר ?v= שונה מזה שב-index.html של הבסיס", t => {
  if (GIT) return t.skip("דילוג: " + GIT);
  const headHtml = gitShow(APP + "/index.html");
  assert.ok(headHtml, "git show " + BASE + ":" + APP + "/index.html נכשל");
  const head = scriptsOf(headHtml.toString("utf8")), headV = {};
  for (const s of head) if (!s.ext) headV[s.path] = s.v;
  const changed = [];
  for (const s of LOCAL) {
    const now = fs.readFileSync(path.join(REQ, s.path)), was = gitShow(APP + "/" + s.path);
    if (was && Buffer.compare(now, was) === 0) continue;       // תוכן זהה לבסיס — אין חובה לשנות גרסה
    changed.push(s.path);
    assert.ok(s.v, s.path + (was ? " השתנה מול " + BASE : " חדש מול " + BASE) + " אך index.html אינו נותן לו ?v=N — דפדפן עם עותק ישן במטמון ימשיך להריץ אותו");
    if (path.join(REQ, s.path).endsWith(".js") && s.path in headV && headV[s.path] !== null)
      assert.notEqual(s.v, headV[s.path], s.path + " השתנה מול " + BASE + " אך נשאר ?v=" + s.v + " (כמו בבסיס) — יש להעלות את המספר");
  }
  t.diagnostic("בסיס ההשוואה: " + BASE + " · קבצים ששונו מולו: " + (changed.join(", ") || "אין") + (changed.length === 0 && BASE === "HEAD" ? " — העותק זהה ל-HEAD, ולכן הבדיקה ריקה; ב-CI יש להגדיר WIRING_TEST_BASE=origin/main" : ""));
});

test("wiring: ה-?v= של קובץ ששונה אינו חוזר על ערך ישן אחר של אותו קובץ (גרסה רק עולה)", t => {
  if (GIT) return t.skip("דילוג: " + GIT);
  const headHtml = gitShow(APP + "/index.html");
  assert.ok(headHtml);
  const headV = {};
  for (const s of scriptsOf(headHtml.toString("utf8"))) if (!s.ext) headV[s.path] = s.v;
  for (const s of LOCAL) {
    if (headV[s.path] == null || s.v == null) continue;
    const was = gitShow(APP + "/" + s.path);
    if (was && Buffer.compare(fs.readFileSync(path.join(REQ, s.path)), was) === 0) continue;
    assert.ok(Number(s.v) > Number(headV[s.path]), s.path + ": ?v=" + s.v + " אינו גדול מ-?v=" + headV[s.path] + " שבבסיס (" + BASE + ")");
  }
});

/* ================= 4. config.json ================= */
// הערכים עצמם אינם נקבעים כאן: דגלי features הם מנופי החזרה של בעל האתר (false = ההתנהגות הישנה), ובדיקות היחידה והדפדפן רצות על עותק מקומי שבו הם דלוקים (helpers/config.mjs). זו הבדיקה היחידה שקוראת את הקובץ שנשלח — והיא דורשת רק שהמפתחות קיימים ובוליאניים
test("wiring: config.json — דגלי התכונות (backup, sora, advisories, myreq, parties, recheck) קיימים וכל ערכי features בוליאניים (לא בהכרח true)", () => {
  const cfg = JSON.parse(readReq("config.json"));
  assert.ok(cfg.features && typeof cfg.features === "object" && !Array.isArray(cfg.features), "אין features ב-config.json");
  for (const k of FEATURE_FLAGS) assert.strictEqual(typeof cfg.features[k], "boolean", "features." + k + " חסר או אינו בוליאני: " + JSON.stringify(cfg.features[k]));
  for (const [k, v] of Object.entries(cfg.features)) assert.strictEqual(typeof v, "boolean", "features." + k + " אינו בוליאני");
});

test("wiring: עותק הבדיקה (helpers/config.mjs) מדליק את כל הדגלים גם כשהקובץ שנשלח כבה אותם, ואינו משנה דבר אחר בהגדרות", () => {
  const real = JSON.parse(readReq("config.json")), off = JSON.parse(JSON.stringify(real));
  for (const k of FEATURE_FLAGS) off.features[k] = false;
  const forced = forceFlagsOn(off);
  for (const k of FEATURE_FLAGS) assert.strictEqual(forced.features[k], true, "features." + k + " לא הודלק");
  const strip = c => { const d = JSON.parse(JSON.stringify(c)); delete d.features; return d; };
  assert.deepStrictEqual(strip(forced), strip(real), "forceFlagsOn שינה מפתח שאינו features");
  assert.strictEqual(off.features.backup, false, "forceFlagsOn שינה את הקלט במקום להחזיר עותק");
});

/* ================= 5. קובצי נתונים ================= */
test("wiring: כל קובץ נתונים שהקוד מפנה אליו (../data/*.json) קיים ותקין כ-JSON", () => {
  const refs = new Map();
  for (const s of LOCAL.filter(x => x.path.startsWith("js/")))
    for (const m of readReq(s.path).matchAll(/\.\.\/data\/([A-Za-z0-9_.-]+\.json)/g)) refs.set(m[1], (refs.get(m[1]) || new Set()).add(s.path));
  assert.ok(refs.has("airspace.json"), "אף קובץ JS אינו מפנה ל-../data/airspace.json");
  assert.ok(refs.has("zones.json"), "אף קובץ JS אינו מפנה ל-../data/zones.json");
  assert.ok(refs.size >= 5, "נמצאו רק " + refs.size + " הפניות לקובצי נתונים — הניתוח שבור?");
  for (const [name, by] of refs) {
    const f = path.join(DATA, name);
    assert.ok(fs.existsSync(f), "הקוד (" + [...by].join(", ") + ") מפנה ל-data/" + name + " שאינו קיים");
    assert.doesNotThrow(() => JSON.parse(fs.readFileSync(f, "utf8")), "data/" + name + " אינו JSON תקין");
  }
  // soraui.js מושך את airspace.json רק אחרי הלחיצה, דרך ה-fetch שלו — ההפניה חייבת להיות שם
  assert.ok(refs.get("airspace.json").has("js/soraui.js"), "soraui.js אינו מפנה ל-data/airspace.json");
});

test("wiring: data/airspace.json — מבנה שאותו ReqAirspace מצפה לו (schema, items, tmz) והקוד מקבל אותו בלי בעיות נתונים", () => {
  const A = require(path.join(REQ, "js/airspace.js"));
  const d = JSON.parse(fs.readFileSync(path.join(DATA, "airspace.json"), "utf8"));
  assert.strictEqual(d.schema, 1);
  for (const k of ["edition", "fetched"]) assert.ok(typeof d[k] === "string" && d[k].length > 3, "חסר שדה מחרוזת: " + k);
  assert.ok(Number.isFinite(Date.parse(d.fetched)), "fetched אינו תאריך תקין: " + d.fetched);
  for (const k of ["sources", "notes", "standing_gaps"]) assert.ok(Array.isArray(d[k]) && d[k].length > 0 && d[k].every(x => typeof x === "string"), k + " חייב להיות מערך מחרוזות לא ריק");
  assert.ok(d.tmz && d.tmz.status === "none" && typeof d.tmz.ref === "string" && d.tmz.ref, "tmz.status חייב להיות none עם ref");
  assert.ok(Array.isArray(d.items) && d.items.length > 0 && d.items.length <= A.LIMITS.maxItems, "items חייב להיות מערך לא ריק (עד " + A.LIMITS.maxItems + ")");
  const ids = new Set();
  for (const it of d.items) {
    assert.ok(typeof it.id === "string" && it.id && !ids.has(it.id), "מזהה חסר או כפול: " + it.id); ids.add(it.id);
    assert.ok(A.TYPES.includes(it.type), it.id + ": סוג לא מוכר " + it.type);
    assert.ok(typeof it.name === "string" && it.name, it.id + ": שם חסר");
    for (const side of ["floor", "ceiling"]) {
      // ft = null מותר: הגובה לא מופיע ב-AIP (הקוד מתייחס לזה בשמרנות); כשהוא מספר — לא שלילי
      assert.ok(it[side] && (it[side].ft === null || (Number.isFinite(it[side].ft) && it[side].ft >= 0)) && ["GND", "AMSL"].includes(it[side].datum), it.id + ": " + side + " פגום " + JSON.stringify(it[side]));
    }
    assert.strictEqual(typeof it.partial, "boolean", it.id + ": partial אינו בוליאני");
    assert.ok(typeof it.geometry_status === "string" && it.geometry_status, it.id + ": geometry_status חסר");
    if (it.polygon != null) {
      assert.ok(Array.isArray(it.polygon) && it.polygon.length >= 3 && it.polygon.length <= A.LIMITS.maxPts, it.id + ": polygon פגום");
      for (const p of it.polygon) assert.ok(Array.isArray(p) && p.length === 2 && p[0] >= 29 && p[0] <= 34 && p[1] >= 34 && p[1] <= 36, it.id + ": קודקוד מחוץ לתחום " + JSON.stringify(p));
    }
    if (it.circle != null) assert.ok(Number.isFinite(it.circle.lat) && Number.isFinite(it.circle.lon) && it.circle.r_m > 0 && it.circle.r_m <= A.LIMITS.maxR, it.id + ": circle פגום");
  }
  assert.deepStrictEqual(A.validateData(d), [], "ReqAirspace.validateData מדווח על בעיות בנתונים: " + JSON.stringify(A.validateData(d)).slice(0, 300));
  // קלט קצה-לקצה: נקודה ליד נתב״ג — הנתונים נקראים והתוצאה תקפה וגם "מבוקר"
  const r = A.check({ area: { kind: "circle", lat: 32.0114, lon: 34.8867, R: 200 }, heightM: 50, airfields: [] }, d, { nowMs: Date.parse(d.fetched) });
  assert.strictEqual(r.ok, true, "ReqAirspace.check נכשל על הנתונים האמיתיים: " + JSON.stringify(r.error || r.reasons));
  assert.strictEqual(r.controlled, true, "נקודה בתוך CTR נתב״ג חייבת לצאת מבוקרת");
});

/* ================= 6. שער "סקריפט ישן" (inline בסוף index.html) =================
   הבעיה: ה-service worker (sw.js, נוצר מ-port.py ואין לערוך אותו כאן) מגיש קובץ מהמטמון לפי הנתיב בלבד (ignoreSearch) ברשת איטית / בשגיאת שרת — דף חדש יכול לרוץ עם ui.js / recheckui.js ישנים שאין להם שער גיבוי: הורדה בלי גיבוי ובלי שגיאה.
   הפתרון: סימון בשורה הראשונה של כל סקריפט כזה, וסקריפט inline ב-HTML (שאינו יכול להיות ישן ביחס לסימונים) שחוסם את הדף במסך מלא כשהסימון חסר. כאן: קיום, התאמה לסימונים שבקבצים, והתנהגות (ב-vm מול DOM מדומה). הדפדפן האמיתי: e2e.mjs, סעיף "שער סקריפט ישן". */
const INLINE = [...HTML.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m => !/\bsrc\s*=/i.test(m[1])).map(m => ({ attrs: m[1], src: m[2], at: m.index }));
const GUARD = INLINE.find(x => /\bid\s*=\s*["']staleGuardJs["']/.test(x.attrs));
const codeOf = src => src.replace(/\/\*[\s\S]*?\*\//g, "");   // בלי הערות בלוק (שורת ההערות עצמה מזכירה features וכו׳)
const firstLine = f => readReq(f).split("\n")[0];

test("wiring: שער סקריפט ישן — סקריפט inline אחד (id=staleGuardJs), אחרי כל הסקריפטים החיצוניים (אחרי ui.js), ובלי תלות בדגלים או בהגדרות", () => {
  assert.ok(GUARD, "אין סקריפט inline עם id=staleGuardJs ב-index.html — אין שער נגד סקריפט ישן");
  assert.strictEqual(INLINE.filter(x => /staleGuardJs/.test(x.attrs)).length, 1, "יותר מסקריפט שער אחד");
  assert.ok(GUARD.at > ALL[ALL.length - 1].at, "השער חייב לבוא אחרי כל תגי ה-script החיצוניים (אחרת הוא רץ לפני שהסימונים הוגדרו)");
  assert.strictEqual(LOCAL[LOCAL.length - 1].path, "js/ui.js", "ui.js אמור להיות הסקריפט החיצוני האחרון, והשער ממש אחריו");
  const code = codeOf(GUARD.src);
  assert.ok(!/\bfeatures\b|\bcfg\b|__REQ|localStorage|fetch\(|XMLHttpRequest/.test(code), "השער פועל תמיד: אינו קורא הגדרות, דגלים, אחסון או רשת");
  assert.ok(!/<\/?script/i.test(GUARD.src), "אין תג script בתוך השער (שובר את ניתוח הדף)");
});

test("wiring: כל סימון שהשער דורש מוגדר בשורה הראשונה של הקובץ שלו באותו ערך — ורק ui.js / recheckui.js משתמשים ב-ReqBackup", () => {
  assert.ok(GUARD, "אין שער");
  const need = [...codeOf(GUARD.src).matchAll(/\bw\.(Req\w+BackupGate)\s*===\s*(\d+)/g)].map(m => [m[1], Number(m[2])]);
  assert.deepStrictEqual(need.map(x => x[0]).sort(), ["ReqRecheckUIBackupGate", "ReqUIBackupGate"], "השער צריך לבדוק בדיוק את הסימונים של ui.js ו-recheckui.js");
  const owner = { ReqUIBackupGate: "js/ui.js", ReqRecheckUIBackupGate: "js/recheckui.js" };
  for (const [name, val] of need) {
    const line = firstLine(owner[name]);
    assert.ok(new RegExp("^(?:if \\(typeof window !== \"undefined\"\\) )?window\\." + name + " = " + val + ";").test(line), owner[name] + ": השורה הראשונה חייבת להגדיר window." + name + " = " + val + " (השער ב-index.html מצפה לכך). נמצא: " + line.slice(0, 80));
    assert.strictEqual((readReq(owner[name]).match(new RegExp("window\\." + name + "\\b", "g")) || []).length, 1, owner[name] + ": הסימון מוגדר בדיוק פעם אחת");
  }
  // כל סקריפט (פרט למודול עצמו) שקורא ל-ReqBackup / backupFiles חייב להיות מכוסה בסימון — אחרת גרסה ישנה שלו תעקוף את הגיבוי בשקט
  for (const s of LOCAL.filter(x => x.path !== "js/backup.js")) {
    const src = readReq(s.path);
    if (/\bReqBackup\b|\bbackupFiles\b|\bbackupFile\b/.test(codeOf(src).replace(/\/\/.*$/gm, ""))) assert.ok(Object.values(owner).includes(s.path), s.path + " משתמש בגיבוי אך אין לו סימון בשער הסקריפט הישן (index.html) — הוסיפו סימון בשורה הראשונה ובדיקה בשער");
  }
});

test("wiring: השער בודק את ReqBackup — כל הפונקציות שהוא דורש קיימות ב-backup.js, ואלה שהקוד קורא להן ברשימה", () => {
  const B = require(path.join(REQ, "js/backup.js"));
  const m = /var BK_FN = (\[[^\]]*\])/.exec(GUARD.src);
  assert.ok(m, "BK_FN חסר בשער");
  const fns = JSON.parse(m[1]);
  assert.strictEqual(typeof B.GENERIC, "string");
  for (const f of fns) assert.strictEqual(typeof B[f], "function", "השער דורש ReqBackup." + f + " אך backup.js אינו מייצא אותה");
  for (const f of ["create", "normalize", "message", "userMessage", "sha256B64", "b64Bytes", "newRid", "ilDay"]) assert.ok(fns.includes(f), "ReqBackup." + f + " נקראת מ-ui.js / recheckui.js וחייבת להיות בבדיקת השער");
  // כל ReqBackup.X / BKM().X שה-ui קורא לו (פונקציה) מכוסה
  for (const f of ["js/ui.js", "js/recheckui.js"]) for (const x of readReq(f).matchAll(/(?:BKM\(\)|window\.ReqBackup)\.(\w+)\(/g)) assert.ok(fns.includes(x[1]), f + " קורא ל-ReqBackup." + x[1] + "() והשער אינו מוודא שהיא קיימת");
});

/* --- DOM מדומה מינימלי: רק מה שהשער משתמש בו --- */
function fakeEnv({ marks = { ReqUIBackupGate: 1, ReqRecheckUIBackupGate: 1 }, backup = "real", readyState = "loading" } = {}) {
  const log = { reloads: 0, timers: [] }, listeners = {};
  const mk = tag => {
    const el = { tag, nodeType: 1, children: [], attrs: {}, style: {}, listeners: {}, parent: null, id: "", _text: "",
      setAttribute(k, v) { this.attrs[k] = String(v); if (k === "id") this.id = String(v); }, hasAttribute(k) { return k in this.attrs; },
      appendChild(c) { c.parent = this; this.children.push(c); return c; },
      addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
      contains(n) { for (let x = n; x; x = x.parent) if (x === this) return true; return false; },
      focus() { doc.activeElement = this; },
      set textContent(v) { this.children = []; this._text = String(v); }, get textContent() { return this._text + this.children.map(c => c.nodeType === 3 ? c.data : c.textContent).join(""); } };
    return el;
  };
  const doc = { documentElement: mk("html"), body: mk("body"), readyState, activeElement: null, createElement: mk, createTextNode: data => ({ nodeType: 3, data, parent: null }) };
  doc.documentElement.appendChild(doc.body);
  const win = { ...marks, addEventListener(t, f, o) { (listeners[t] = listeners[t] || []).push({ f, o }); } };
  if (backup === "real") win.ReqBackup = require(path.join(REQ, "js/backup.js")); else if (backup) win.ReqBackup = backup;
  const ctx = { window: win, document: doc, location: { reload() { log.reloads++; } }, setTimeout: (f, ms) => { log.timers.push({ f, ms }); return log.timers.length; } };
  win.window = win;
  vm.runInNewContext(GUARD.src, ctx, { filename: "index.html#staleGuardJs" });
  const overlay = () => doc.documentElement.children.find(c => c.id === "staleGuard") || null;
  const fire = t => (listeners[t] || []).forEach(l => l.f({ type: t }));
  const flushTimers = () => { const ts = log.timers.splice(0); ts.forEach(x => x.f()); return ts.map(x => x.ms); };
  return { win, doc, log, listeners, overlay, fire, flushTimers };
}
const MSG = "הדף לא התעדכן במלואו — רעננו את הדף (במחשב Ctrl+F5)";

test("שער סקריפט ישן — דף בריא (כל הסימונים נכונים): אין מסך חוסם, לא ב-load ולא אחרי ההשהיה, והדף אינו נעול", () => {
  const e = fakeEnv();
  assert.strictEqual(e.overlay(), null, "מסך חוסם בדף בריא (בדיקה מיידית)");
  e.fire("load"); assert.strictEqual(e.overlay(), null, "מסך חוסם בדף בריא (load)");
  const delays = e.flushTimers(); assert.deepStrictEqual(delays, [1500], "בדיקה חוזרת אחת, 1.5 שניות אחרי load");
  assert.strictEqual(e.overlay(), null, "מסך חוסם בדף בריא (אחרי ההשהיה)");
  assert.ok(!e.doc.body.hasAttribute("inert") && !e.doc.body.hasAttribute("aria-hidden"), "הדף בריא — אסור לנעול אותו");
  assert.deepStrictEqual(Object.keys(e.listeners).sort(), ["load"], "בדף בריא נרשם רק מאזין load (אין חסימת אירועים)");
});

test("שער סקריפט ישן — כל סימון חסר / שגוי / מודול גיבוי חסר או ישן חוסם מיד, עם ההודעה והכפתור, ונעילה של כל הדף", () => {
  const good = require(path.join(REQ, "js/backup.js"));
  const without = k => { const o = {}; for (const x of Object.keys(good)) if (x !== k) o[x] = good[x]; return o; };
  const cases = [
    ["ui.js ישן (אין סימון)", { marks: { ReqRecheckUIBackupGate: 1 } }],
    ["ui.js עם סימון בערך אחר", { marks: { ReqUIBackupGate: 2, ReqRecheckUIBackupGate: 1 } }],
    ["ui.js עם סימון true (לא בדיוק 1)", { marks: { ReqUIBackupGate: true, ReqRecheckUIBackupGate: 1 } }],
    ["recheckui.js ישן (אין סימון)", { marks: { ReqUIBackupGate: 1 } }],
    ["recheckui.js עם סימון בערך אחר", { marks: { ReqUIBackupGate: 1, ReqRecheckUIBackupGate: "1" } }],
    ["backup.js לא נטען", { backup: null }],
    ["backup.js: ReqBackup אינו אובייקט", { backup: "x" }],
    ["backup.js ישן: חסרה userMessage", { backup: without("userMessage") }],
    ["backup.js ישן: חסרה create", { backup: without("create") }],
    ["backup.js ישן: חסר GENERIC", { backup: without("GENERIC") }],
    ["הכול חסר", { marks: {}, backup: null }]
  ];
  for (const [label, opt] of cases) {
    const e = fakeEnv(opt), o = e.overlay();
    assert.ok(o, label + ": אין מסך חוסם");
    assert.strictEqual(e.doc.documentElement.children.filter(c => c.id === "staleGuard").length, 1, label + ": בדיוק מסך אחד");
    const btn = o.children[0].children.find(c => c.id === "staleGuardReload");
    assert.ok(btn && btn.textContent === "רענון" && btn.tag === "button", label + ": כפתור ״רענון״");
    assert.strictEqual(o.children[0].textContent.replace("רענון", ""), MSG, label + ": נוסח ההודעה");
    assert.strictEqual(o.attrs.role, "alertdialog"); assert.strictEqual(o.attrs["aria-modal"], "true"); assert.strictEqual(o.attrs.dir, "rtl");
    assert.ok(/position:fixed/.test(o.style.cssText) && /z-index:2147483647/.test(o.style.cssText), label + ": מסך מלא מעל הכול");
    assert.ok(e.doc.body.hasAttribute("inert") && e.doc.body.attrs["aria-hidden"] === "true", label + ": כל ה-body נעול (inert, שה-auth.js אינו משחרר — הוא נוגע רק ב-header ו-main)");
    assert.strictEqual(e.doc.activeElement, btn, label + ": המיקוד על כפתור הרענון");
    e.fire("load"); e.flushTimers(); assert.strictEqual(e.doc.documentElement.children.filter(c => c.id === "staleGuard").length, 1, label + ": בדיקות חוזרות אינן יוצרות מסך שני");
  }
});

test("שער סקריפט ישן — הלחצן ״רענון״ טוען את הדף מחדש; אירועים מחוץ למסך נבלעים בשלב ה-capture (לפני כל מאזין של האפליקציה), ומתוכו עוברים", () => {
  const e = fakeEnv({ marks: {} }), o = e.overlay(), btn = o.children[0].children.find(c => c.id === "staleGuardReload");
  btn.listeners.click[0](); assert.strictEqual(e.log.reloads, 1, "location.reload() לא נקרא");
  for (const t of ["click", "keydown", "submit", "input", "change", "pointerdown", "touchstart", "mousedown", "paste", "drop", "beforeinput", "focusin"]) assert.strictEqual((e.listeners[t] || []).length, 1, "חסר מאזין חוסם: " + t);
  for (const [t, ls] of Object.entries(e.listeners)) if (t !== "load") for (const l of ls) assert.ok(t === "focusin" ? (l.o === true || (l.o && l.o.capture === true)) : (l.o && l.o.capture === true && l.o.passive === false), t + ": המאזין חייב להיות ב-window, capture, ולא passive (אחרת preventDefault נבלע במגע)");
  const ev = (type, target, extra) => { const x = { type, target, stopped: false, prevented: false, stopImmediatePropagation() { x.stopped = true; }, preventDefault() { x.prevented = true; }, ...extra }; return x; };
  const fireTo = (t, x) => e.listeners[t].forEach(l => l.f(x));
  const appBtn = e.doc.body.appendChild({ nodeType: 1, children: [], parent: null, id: "runBtn" });
  let x = ev("click", appBtn); fireTo("click", x); assert.ok(x.stopped && x.prevented, "לחיצה על כפתור של האפליקציה חייבת להיבלע");
  x = ev("submit", appBtn); fireTo("submit", x); assert.ok(x.stopped && x.prevented, "submit נבלע");
  x = ev("keydown", appBtn, { key: "Enter" }); fireTo("keydown", x); assert.ok(x.stopped && x.prevented, "Enter על כפתור האפליקציה נבלע");
  x = ev("click", btn); fireTo("click", x); assert.ok(!x.stopped && !x.prevented, "לחיצה על כפתור הרענון חייבת לעבור");
  x = ev("keydown", btn, { key: "Enter" }); fireTo("keydown", x); assert.ok(!x.stopped && !x.prevented, "Enter על כפתור הרענון חייב לעבור (מפעיל אותו)");
  e.doc.activeElement = appBtn; x = ev("keydown", appBtn, { key: "Tab" }); fireTo("keydown", x); assert.ok(x.prevented && e.doc.activeElement === btn, "Tab: המיקוד חוזר לכפתור הרענון");
  x = ev("keydown", btn, { key: "Tab" }); fireTo("keydown", x); assert.ok(x.prevented && e.doc.activeElement === btn, "Tab מתוך הכפתור: נשאר עליו");
  e.doc.activeElement = appBtn; e.listeners.focusin[0].f({ type: "focusin", target: appBtn }); assert.strictEqual(e.doc.activeElement, btn, "מיקוד שהגיע לאפליקציה חוזר לכפתור הרענון");
});

test("שער סקריפט ישן — סימון שנעלם אחרי הבדיקה המיידית נתפס ב-load, וסימון שנעלם אחרי load נתפס בבדיקה החוזרת; חריגה בבדיקה = נחסם (נכשל סגור)", () => {
  let e = fakeEnv(); delete e.win.ReqUIBackupGate; assert.strictEqual(e.overlay(), null, "הבדיקה המיידית כבר עברה");
  e.fire("load"); assert.ok(e.overlay(), "ב-load הסימון חסר — חייב לחסום");
  e = fakeEnv(); e.fire("load"); assert.strictEqual(e.overlay(), null); delete e.win.ReqRecheckUIBackupGate;
  assert.strictEqual(e.overlay(), null, "עדיין לא נבדק"); e.flushTimers(); assert.ok(e.overlay(), "בבדיקה החוזרת הסימון חסר — חייב לחסום");
  const evil = fakeEnv({ marks: { ReqRecheckUIBackupGate: 1 } }); evil.overlay();   // sanity: מצב ישן
  const thrower = { create() {}, get GENERIC() { throw new Error("boom"); } };
  assert.ok(fakeEnv({ backup: thrower }).overlay(), "getter שזורק = נחסם");
});

test("שער סקריפט ישן — הסימונים האמיתיים של הקבצים מספיקים: השורה הראשונה של ui.js ושל recheckui.js + backup.js האמיתי = דף בריא; הסרת שורה (ui.js / recheckui.js ישנים) = נחסם", () => {
  const setup = drop => {
    const marks = {}, w = { ...marks }, run = (f, skip) => { if (skip) return; vm.runInNewContext(firstLine(f), { window: w }, { filename: f }); };
    run("js/ui.js", drop === "ui"); run("js/recheckui.js", drop === "recheck");
    return { ReqUIBackupGate: w.ReqUIBackupGate, ReqRecheckUIBackupGate: w.ReqRecheckUIBackupGate };
  };
  assert.deepStrictEqual(setup(null), { ReqUIBackupGate: 1, ReqRecheckUIBackupGate: 1 }, "השורות הראשונות אינן מגדירות את הסימונים שהשער מצפה להם");
  assert.strictEqual(fakeEnv({ marks: setup(null) }).overlay(), null, "הסימונים האמיתיים + backup.js האמיתי — השער חוסם דף בריא");
  assert.ok(fakeEnv({ marks: setup("ui") }).overlay(), "ui.js בלי השורה הראשונה — חייב להיחסם");
  assert.ok(fakeEnv({ marks: setup("recheck") }).overlay(), "recheckui.js בלי השורה הראשונה — חייב להיחסם");
  // recheckui.js נטען גם ב-Node (בדיקות): השורה הראשונה אינה זורקת בלי window
  assert.doesNotThrow(() => vm.runInNewContext(firstLine("js/recheckui.js"), {}), "recheckui.js: השורה הראשונה חייבת לעבוד גם בלי window");
});

/* ================= 7. עזרי בדיקות (e2e): ניתוח ariaSnapshot של שתי גרסאות Playwright =================
   ה-CI נעוץ על playwright@1.49.1 (סיומת ערך `: "on"` בשורת תיבת סימון), בעוד שמקומית רצה 1.63 (בלי הסיומת). הקלטים כאן הם פלט אמיתי של שתיהן (מ-Chrome 158) לאותו DOM, ולא דוגמאות מומצאות. */
const NAMES = ["ראיתי / קיבלתי אישור סעיף 7(ה): הפעלה בקשר עין עד 100 מ׳ — תנאי הסעיף", "ראיתי / קיבלתי אישור גובה מעל 50 מ׳", "a 'quoted' \"dq\" name"];
const SNAP_149 = `- 'checkbox "${NAMES[0]}"': "on"
- text: "${NAMES[0]}"
- checkbox "${NAMES[1]}": "on"
- text: ${NAMES[1]}
- checkbox "a 'quoted' \\"dq\\" name": "on"
- text: a 'quoted' "dq" name`;
const SNAP_163 = `- 'checkbox "${NAMES[0]}"'
- text: "${NAMES[0]}"
- checkbox "${NAMES[1]}"
- text: ${NAMES[1]}
- checkbox "a 'quoted' \\"dq\\" name"
- text: a 'quoted' "dq" name`;

test("e2e עזר: ariaCheckboxNames — פלט Playwright 1.49.1 (עם סיומת ערך) ו-1.63 (בלי) מניבים אותם שמות, כולל שם עם נקודתיים, גרשיים ומירכאות", () => {
  assert.deepStrictEqual(ariaCheckboxNames(SNAP_149), NAMES, "1.49.1");
  assert.deepStrictEqual(ariaCheckboxNames(SNAP_163), NAMES, "1.63");
});

test("e2e עזר: ariaCheckboxNames — מצב ([checked] / [disabled]), הכפלת גרש בשם מצוטט, בלי תיבות = מערך ריק, ושורות שאינן תיבות לא נספרות", () => {
  assert.deepStrictEqual(ariaCheckboxNames(`- checkbox "א" [checked]: "on"\n- 'checkbox "ב: it''s" [checked] [disabled]': "on"\n- checkbox "ג" [disabled]`), ["א", "ב: it's", "ג"]);
  assert.deepStrictEqual(ariaCheckboxNames(`- group "x":\n  - button "כפתור"\n  - text: checkbox "לא תיבה"\n  - 'link "a: b"': /url`), []);
  assert.deepStrictEqual(ariaCheckboxNames(""), []);
  assert.strictEqual(ariaKey("- 'unterminated"), null);
  assert.strictEqual(ariaKey("- group \"x\":"), 'group "x"');
});
