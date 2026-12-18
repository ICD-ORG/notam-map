// בדיקת הבנייה של members-k38p/data/airspace.json: scripts/build-airspace.py (מערך נתוני המחקר scripts/airspace-source/israel-airspace.json ← הקובץ שהדף קורא)
// ו-scripts/airspace-source/extract-aip.py (טקסט ה-AIP ← מערך נתוני המחקר). הקובץ שבמאגר חייב להיות בדיוק מה שהבנייה מפיקה — כך אי אפשר לערוך אותו ביד
// בלי שהבדיקה תיכשל, וכך מי שמרענן את הנתונים (כל מחזור AIRAC) מקבל קובץ שאפשר לשחזר.
// בלי רשת, בלי שעון, ב-python3 בלבד (ספרייה סטנדרטית). אם python3 אינו מותקן — הבדיקות מדולגות עם הודעה ברורה (ב-CI הוא מותקן תמיד).
// הרצה: node --test tests/requests/airspace-build.test.mjs
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const BUILD = path.join(ROOT, "scripts", "build-airspace.py");
const EXTRACT = path.join(ROOT, "scripts", "airspace-source", "extract-aip.py");
const DATASET = path.join(ROOT, "scripts", "airspace-source", "israel-airspace.json");
const COMMITTED = path.join(ROOT, "members-k38p", "data", "airspace.json");
const A = require(path.join(ROOT, "members-k38p", "requests", "js", "airspace.js"));

// python3 (ואם אין — python שהוא גרסה 3). ללא תוצאה: מדלגים.
function findPython() {
  for (const exe of ["python3", "python"]) {
    try { execFileSync(exe, ["-c", "import sys; sys.exit(0 if sys.version_info[0] == 3 else 1)"], { stdio: "ignore" }); return exe; } catch (e) { /* הבא */ }
  }
  return null;
}
const PY = findPython();
const SKIP = PY ? false : "python3 אינו מותקן בסביבה זו — בדיקת הבנייה של airspace.json מדולגת (ב-CI python3 מותקן ובדיקה זו חובה)";
if (!PY) console.log("# " + SKIP);

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "airspace-build-"));
after(() => { try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* ניקוי בלבד */ } });
let seq = 0;
const tmp = name => path.join(TMP, String(++seq) + "-" + name);
const lf = buf => Buffer.from(String(buf.toString("latin1")).replace(/\r\n/g, "\n"), "latin1");   // checkout עם CRLF (autocrlf) אינו הבדל אמיתי

// הרצת סקריפט; מחזיר {status, stdout, stderr} ולא זורק על יציאה שאינה 0
function run(script, args, o) {
  try {
    const stdout = execFileSync(PY, ["-I", script, ...args], { cwd: (o && o.cwd) || ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60000 });
    return { status: 0, stdout, stderr: "" };
  } catch (e) { return { status: typeof e.status === "number" ? e.status : -1, stdout: String(e.stdout || ""), stderr: String(e.stderr || "") }; }
}
const build = (out, extra, o) => run(BUILD, ["--out", out, ...(extra || [])], o);
const writeDataset = (mutate, name) => { const d = JSON.parse(fs.readFileSync(DATASET, "utf8")); mutate(d); const p = tmp(name || "dataset.json"); fs.writeFileSync(p, JSON.stringify(d), "utf8"); return p; };

test("בנייה: הקובץ שבמאגר זהה בייט-בבייט למה ש-build-airspace.py מפיק ממערך נתוני המחקר", { skip: SKIP }, () => {
  const out = tmp("airspace.json"), r = build(out);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^build-airspace: wrote /, "הודעת סיום");
  assert.ok(lf(fs.readFileSync(out)).equals(lf(fs.readFileSync(COMMITTED))), "members-k38p/data/airspace.json שונה מהפלט של הסקריפט — מריצים python3 -I scripts/build-airspace.py ושומרים את התוצאה (לא עורכים את הקובץ ביד)");
});

test("בנייה: זהה גם סמנטית (השוואה עמוקה של ה-JSON) וקובץ הנתונים עובר את validateData של המודול", { skip: SKIP }, () => {
  const out = tmp("airspace.json"); assert.equal(build(out).status, 0);
  const a = JSON.parse(fs.readFileSync(out, "utf8")), b = JSON.parse(fs.readFileSync(COMMITTED, "utf8"));
  assert.deepEqual(a, b);
  assert.deepEqual(Object.keys(a), ["schema", "edition", "edition_detail", "fetched", "sources", "notes", "standing_gaps", "tmz", "items"]);
  assert.deepEqual(A.validateData(a), [], "נתונים תקינים לפי המודול (תחום, סגירה, חיתוך עצמי, מזהים)");
  assert.equal(a.items.length, 39); assert.ok(a.items.every(i => ["CTR", "TMA", "ATZ", "CTA"].includes(i.type)), "רק סוגים שהדף מכיר");
  assert.ok(!a.items.some(i => /FIR|ACC/.test(i.id)), "FIR / ACC אינם בפריטים");
});

test("בנייה: דטרמיניסטית — שתי הרצות ושינוי תיקיית העבודה נותנים אותם בייטים (בלי שעון, בלי סדר אקראי)", { skip: SKIP }, () => {
  const o1 = tmp("a.json"), o2 = tmp("b.json"), o3 = tmp("c.json");
  assert.equal(build(o1).status, 0); assert.equal(build(o2).status, 0); assert.equal(build(o3, [], { cwd: os.tmpdir() }).status, 0);
  const x = fs.readFileSync(o1); assert.ok(x.equals(fs.readFileSync(o2)) && x.equals(fs.readFileSync(o3)));
});

test("בנייה: --check עובר על הקובץ שבמאגר, ונכשל (יציאה 1, בלי לכתוב) על קובץ ששונה", { skip: SKIP }, () => {
  const ok = run(BUILD, ["--check"]); assert.equal(ok.status, 0, ok.stderr); assert.match(ok.stdout, /identical to the build/);
  const bad = tmp("edited.json"); fs.writeFileSync(bad, fs.readFileSync(COMMITTED, "utf8").replace('"fetched":"2026-12-17"', '"fetched":"2026-12-18"'), "utf8");
  const before = fs.readFileSync(bad);
  const r = run(BUILD, ["--check", "--out", bad]); assert.equal(r.status, 1); assert.match(r.stderr, /DIFFERS/); assert.ok(fs.readFileSync(bad).equals(before), "--check אינו כותב");
  const gone = run(BUILD, ["--check", "--out", tmp("missing.json")]); assert.equal(gone.status, 2); assert.match(gone.stderr, /cannot read/);
});

test("חילוץ: extract-aip.py משחזר את מערך נתוני המחקר בייט-בבייט מהטקסט שהועתק מה-AIP (הקואורדינטות נגזרות בקוד, לא נכתבות ביד)", { skip: SKIP }, () => {
  const out = tmp("israel-airspace.json"), r = run(EXTRACT, [out]);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(lf(fs.readFileSync(out)).equals(lf(fs.readFileSync(DATASET))), "scripts/airspace-source/israel-airspace.json אינו הפלט של extract-aip.py — לא עורכים אותו ביד");
  const d = JSON.parse(fs.readFileSync(DATASET, "utf8"));
  assert.equal(d.items.length, 42); assert.deepEqual(Object.keys(d).sort(), ["edition", "fetched", "items", "source"]);
  assert.ok(d.items.every(i => i.src && i.src.url && i.src.page && i.src.page_date), "לכל פריט מקור: כתובת, עמוד ותאריך עמוד");
});

test("מקור יחיד: כל מה שבקובץ הנתונים בא ממערך המחקר — התאריך, המקורות, המהדורה והפריטים (בלי FIR / ACC), ותאריך השליפה נגזר לתוך ההערה הראשונה", { skip: SKIP }, () => {
  const R = JSON.parse(fs.readFileSync(DATASET, "utf8")), D = JSON.parse(fs.readFileSync(COMMITTED, "utf8"));
  assert.equal(D.fetched, R.fetched); assert.deepEqual(D.sources, R.source); assert.equal(D.edition_detail, R.edition);
  assert.deepEqual(D.items.map(i => i.id).sort(), R.items.filter(i => !["FIR", "ACC_SECTOR"].includes(i.type)).map(i => i.id).sort());
  const [y, m, d] = R.fetched.split("-"); assert.ok(D.notes[0].includes("נשלף ב-" + d + "." + m + "." + y), "ההערה הראשונה נושאת את תאריך השליפה");
  for (const it of D.items) { const s = R.items.find(x => x.id === it.id); assert.deepEqual(it.polygon, s.polygon || null, it.id + " polygon"); assert.deepEqual(it.partial_points, s.polygon ? undefined : s.partial_points, it.id + " partial_points"); }
});

test("רענון: שינוי תאריך השליפה במערך הנתונים משתקף בקובץ (fetched + ההערה הראשונה) וקובץ הנתונים נשאר תקין — כך נראה רענון AIRAC", { skip: SKIP }, () => {
  const src = writeDataset(d => { d.fetched = "2027-01-20"; }), out = tmp("refreshed.json");
  const r = build(out, ["--src", src]); assert.equal(r.status, 0, r.stderr);
  const D = JSON.parse(fs.readFileSync(out, "utf8")); assert.equal(D.fetched, "2027-01-20"); assert.ok(D.notes[0].includes("נשלף ב-20.01.2027"));
  assert.deepEqual(A.validateData(D), []);
  const cur = JSON.parse(fs.readFileSync(COMMITTED, "utf8")); assert.deepEqual(D.items, cur.items, "הפריטים לא השתנו"); assert.notDeepEqual(D.notes, cur.notes);
});

test("קלט פגום נכשל חזק (יציאה 2, הודעה ברורה, ושום קובץ לא נכתב): קואורדינטה מחוץ לישראל, מזהה כפול, סוג לא מוכר, מקור חסר, תאריך שגוי, קובץ חסר או שאינו JSON", { skip: SKIP }, () => {
  const idx = d => d.items.findIndex(i => i.id === "LL-CTR-LLBG");
  const cases = [
    ["קואורדינטה מחוץ לתחום (lat/lon הוחלפו)", d => { const p = d.items[idx(d)].polygon[0]; d.items[idx(d)].polygon[0] = [p[1], p[0]]; }, /outside Israel/],
    ["מזהה כפול", d => { d.items.push(JSON.parse(JSON.stringify(d.items[idx(d)]))); }, /duplicate item id/],
    ["סוג לא מוכר", d => { d.items[idx(d)].type = "TMZ"; }, /type 'TMZ' is not one of/],
    ["פריט בלי עמוד מקור", d => { delete d.items[idx(d)].src.page; }, /src.*needs url, page and page_date/],
    ["תאריך שליפה שגוי", d => { d.fetched = "2026-13-45"; }, /YYYY-MM-DD/],
    ["מקור שאינו gov.il", d => { d.source = ["http://example.com/x.pdf"]; }, /gov\.il/],
    ["שם עברי לפריט שאינו קיים", d => { d.items = d.items.filter(i => i.id !== "LL-ATZ-LLBO"); }, /LL-ATZ-LLBO/],
    ["פוליגון עם פחות מ-3 נקודות", d => { d.items[idx(d)].polygon = d.items[idx(d)].polygon.slice(0, 2); }, /at least 3 points/],
    ["רדיוס מעגל שאינו חיובי", d => { d.items.find(i => i.circle).circle.radius_m = 0; }, /positive radius_m/]
  ];
  for (const [label, mutate, re] of cases) {
    const src = writeDataset(mutate), out = tmp("never.json"), r = build(out, ["--src", src]);
    assert.equal(r.status, 2, label + ": " + r.stdout + r.stderr); assert.match(r.stderr, /^build-airspace: ERROR: /, label); assert.match(r.stderr, re, label); assert.ok(!fs.existsSync(out), label + ": לא נכתב קובץ");
  }
  const notJson = tmp("bad.json"); fs.writeFileSync(notJson, "{ not json", "utf8");
  const a = build(tmp("never2.json"), ["--src", notJson]); assert.equal(a.status, 2); assert.match(a.stderr, /ERROR/);
  const b = build(tmp("never3.json"), ["--src", tmp("does-not-exist.json")]); assert.equal(b.status, 2); assert.match(b.stderr, /ERROR/);
});

test("שני הסקריפטים: ספרייה סטנדרטית בלבד, בלי רשת, בלי שעון ובלי אקראיות (יובאים רק מודולים ברשימה סגורה)", () => {
  const ALLOWED = { "build-airspace.py": ["argparse", "json", "math", "os", "re", "sys"], "extract-aip.py": ["collections", "json", "math", "os", "re", "sys"] };
  for (const [file, p] of [["build-airspace.py", BUILD], ["extract-aip.py", EXTRACT]]) {
    const src = fs.readFileSync(p, "utf8"), mods = new Set();
    for (const m of src.matchAll(/^\s*import\s+([^\n#]+)/gm)) m[1].split(",").forEach(x => mods.add(x.trim().split(/\s+as\s+/)[0]));
    for (const m of src.matchAll(/^\s*from\s+([\w.]+)\s+import\b/gm)) mods.add(m[1]);
    assert.deepEqual([...mods].sort(), ALLOWED[file], file + ": יבוא מודולים");
    assert.ok(!/\b(urllib|socket|subprocess|datetime|random|secrets|uuid|time)\.|\bos\.(environ|getenv|system|popen)\b/.test(src), file + ": אין רשת / שעון / אקראיות / משתני סביבה / הרצת תהליכים");
    assert.deepEqual([...new Set((src.match(/https?:\/\/[^\s"'<>)]+/g) || []).map(u => new URL(u).host))].filter(h => h !== "www.gov.il"), [], file + ": כתובות רק של gov.il (כמחרוזות מקור, לא נמשכות)");
    assert.ok(src.startsWith("#!/usr/bin/env python3\n"), file + ": שורת shebang");
  }
  assert.ok(!fs.readdirSync(path.join(ROOT, "scripts")).some(f => f === "__pycache__") && !fs.readdirSync(path.join(ROOT, "scripts", "airspace-source")).some(f => f === "__pycache__"), "לא נשאר __pycache__ בתיקיית הסקריפטים");
});

test("תיעוד הרענון קיים ומתאים לקוד: README ו-SOURCES בתיקיית המקור, וההפניה מה-README הראשי", () => {
  const dir = path.join(ROOT, "scripts", "airspace-source");
  const readme = fs.readFileSync(path.join(dir, "README.md"), "utf8"), sources = fs.readFileSync(path.join(dir, "SOURCES.md"), "utf8"), root = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  for (const w of ["AIRAC", "python3 -I scripts/build-airspace.py", "node --test", "airspace.test.mjs", "advisory.test.mjs", "airspace-build.test.mjs", "fetched", "120"]) assert.ok(readme.includes(w), "README הרענון מזכיר: " + w);
  const R = JSON.parse(fs.readFileSync(DATASET, "utf8"));
  for (const u of R.source) assert.ok(sources.includes(u), "SOURCES.md מזכיר את המקור: " + u);
  for (const w of ["AMDT 002/2026", "26 Nov 2026", "2026-12-17"]) assert.ok(sources.includes(w), "SOURCES.md מזכיר: " + w);
  assert.ok(root.includes("scripts/airspace-source/README.md"), "ה-README הראשי מפנה לתיעוד הרענון");
});
