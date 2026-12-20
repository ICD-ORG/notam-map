/* שמות קבצים ותיקיות של בקשה: "<שם המבקש> - <מקום> - <תאריך הבקשה dd.mm.yy>" (O.fileBase). בדיקות מבנה על ui.js / recheckui.js (כל מקום שבונה או צורך שם) + התנהגות טהורה של O.baseParts / O.fileBase:
   אידמפוטנטיות (היום קבוע לכל מזהה בקשה), יום הבקשה ולא יום הפעילות, שם חשבון כגיבוי, ושמירה על מפתח הכפילות (twinKey = מקום + תאריכי הפעילות). ההתנהגות בדפדפן נבדקת ב-e2e.mjs. */
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const REQ = "members-k38p/requests/", rd = f => fs.readFileSync(path.join(ROOT, REQ, f), "utf8");
const C = require(path.join(ROOT, REQ, "js/core.js")), O = require(path.join(ROOT, REQ, "js/output.js"));
const ui = rd("js/ui.js"), rui = rd("js/recheckui.js"), bkjs = rd("js/backup.js"), soraui = rd("js/soraui.js");
const fnSrc = (name, src = ui) => { const i = src.indexOf("function " + name + "("); assert.ok(i >= 0, name); const m = /\n  \}\n/.exec(src.slice(i)); return src.slice(i, i + m.index + 4); };
const res = (over = {}) => ({ inp: Object.assign({ siteName: "חיפה", requesterName: "איציק בן שבת", dateFrom: "2026-12-30", dateTo: "2026-12-30" }, over) });

test("שם הבסיס: <שם המבקש> - <מקום> - <תאריך הבקשה>, התאריך הוא יום הבקשה (day) ולא יום הפעילות, ואותו מזהה בקשה נשאר באותו שם גם כשהשעון מתקדם (אידמפוטנטיות)", () => {
  const base = O.fileBase(res(), { day: "2026-12-25" });
  assert.equal(base, "איציק בן שבת - חיפה - 25.12.26", "הדוגמה של הבעלים");
  // אותו day = אותו שם בכל שעה וביום אחר (S.bk.day קבוע לכל מזהה)
  for (const now of ["2026-12-25T00:00:01Z", "2026-12-26T21:30:00Z", "2027-02-01T09:00:00Z"]) assert.equal(O.fileBase(res(), { day: "2026-12-25", now: new Date(now) }), base);
  // בלי day (בקשה חדשה): היום בשעון ישראל — חצות בישראל כבר מחר
  assert.equal(O.fileBase(res(), { now: new Date("2026-12-25T22:30:00Z") }), "איציק בן שבת - חיפה - 26.12.26");
  assert.equal(O.fileBase(res(), { now: new Date("2026-12-25T10:00:00Z") }), "איציק בן שבת - חיפה - 25.12.26");
  // תאריך הפעילות (dateFrom / dateTo) לא משפיע על השם
  for (const [f, t] of [["2026-12-30", "2026-12-30"], ["2027-03-01", "2027-03-05"]]) assert.equal(O.fileBase(res({ dateFrom: f, dateTo: t }), { day: "2026-12-25" }), base);
  // שני ימי בקשה שונים — שני שמות שונים (בקשה חדשה למחרת = תיקייה חדשה)
  assert.notEqual(O.fileBase(res(), { day: "2026-12-26" }), base);
});

test("מפתח הכפילות (twinKey) נשאר מקום + תאריכי הפעילות — לא נושא את שם המבקש ולא את יום הבקשה; ואינו משתנה כשהשם משתנה", () => {
  const t1 = O.twinKey(res()), t2 = O.twinKey(res({ requesterName: "מישהו אחר" }));
  assert.equal(t1, "חיפה — 30.12.2026"); assert.equal(t1, t2);
  assert.equal(O.twinKey(res({ dateFrom: "2026-12-30", dateTo: "2027-01-02" })), "חיפה — 30.12.2026 עד 02.01.2027");
  assert.ok(!/איציק|\d\d\.\d\d\.26/.test(t1));
});

test("ui.js: baseName — שם בסיס אחד לכל קובץ: O.fileBase עם שם הטופס (#reqName), שם החשבון כגיבוי והיום הקבוע של המזהה (S.bk.day); אין מקום אחר שבונה שם קובץ מהאתר ומהתאריכים", () => {
  const b = fnSrc("baseName");
  assert.ok(/O\.fileBase\(S\.res, \{ who: formName\(\), login: [^}]*day: [^}]*\}\)/.test(b), b); assert.ok(/S\.bk\.rid === S\.rid/.test(b) && /b\.day/.test(b) && /C\.ilToday\(new Date\(\)\)/.test(b), "היום קבוע לפי המזהה, ובלעדיו היום");
  assert.ok(/const formName = \(\) => \(\$\("reqName"\) \? \$\("reqName"\)\.value : ""\);/.test(ui), "שם המבקש — שדה הטופס");
  assert.ok(/ReqAuth\.user_\(\)/.test(ui.slice(ui.indexOf("const bkLogin"), ui.indexOf("const bkLogin") + 200)), "גיבוי: שם החשבון המחובר");
  // כל שם קובץ בקוד נבנה מ-baseName() (ולא מ-siteName / תאריכי הפעילות)
  const noC = ui.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  for (const frag of ['baseName() + " — בקשה לסגירה אווירית.docx"', 'baseName() + ".kml"', 'baseName() + " — נתוני הבקשה.json"', 'baseName() + " — בקשה לסגירה אווירית.zip"', 'baseName() + " — " + label + ".png"', 'baseName() + " — " + label + ".jpg"', 'baseName() + " — טיוטת מייל.eml"'])
    assert.ok(noC.includes(frag), "שם עם baseName(): " + frag);
  assert.ok(!/(siteName|siteSuggestion)[^\n]{0,60}\.(docx|kml|png|json|zip|eml)"/.test(noC), "אף שם קובץ אינו נבנה מהאתר ישירות");
  assert.ok(/baseName\(\) \+ COORD_NAME/.test(ui), "טופס תיאומים"); assert.ok(/base: baseName[,\s]/.test(ui), "נוהל סיכונים SORA מקבל את אותו שם בסיס"); assert.ok(/H\.base\(\)/.test(soraui) && /base \+ " — נוהל סיכונים SORA 2\.5\.docx"/.test(soraui));
  assert.ok(/mo\.base = baseName\(\);/.test(fnSrc("modelOpts")), "כותרת ה-Word נושאת את אותו שם");
});

test("ui.js: מזהה הבקשה קובע את השם, המקום והיום לתיקיית הגיבוי פעם אחת (S.bk); ההקשר של כל פעולה נושא place; חידוש מזהה (כבר נשלחה / bad_day) מעתיק גם את place", () => {
  const e = fnSrc("ensureRid"); assert.ok(/S\.bk = Object\.assign\(\{ rid: S\.rid \}, bkFresh\(\)\)/.test(e), "S.bk נקבע לכל מזהה");
  assert.ok(/function bkFresh\(\) \{[^\n]*O\.baseParts\(S\.res, \{ who: formName\(\), login: bkLogin\(\), day \}\); return \{ who: p\.who, place: p\.place, day \};/.test(ui), "bkFresh: שם, מקום, יום");
  assert.ok(/return \{ rid, who: f\.who, place: f\.place, day: f\.day, rev: S\.rev, res: S\.res, token: bkToken\(\) \};/.test(fnSrc("bkCtx")), "bkCtx נושא place");
  assert.ok(/place: \(\) => S\.bk && S\.bk\.rid === S\.rid \? S\.bk\.place : ""/.test(ui), "bkGet: place לפי המזהה");
  assert.ok(/who: c\.who, place: c\.place, day: c\.day/.test(ui), "backupGate: ctx נושא place"); assert.equal((ui.match(/c\.place = (b|nb)\.place/g) || []).length, 2, "שני אתרי renewRid מעתיקים place");
  assert.ok(/const renewRid = \(\) => \{ S\.rid = newRid\(\); S\.ridKey = ""; return ensureRid\(\); \};/.test(ui), "מזהה חדש = היום של היום");
});

test("ui.js: שמירה בדרייב — folderName הוא שם הבסיס, twin הוא מפתח הכפילות (מקום + תאריכי פעילות) בשתי הקריאות; קובץ נתוני הבקשה נושא רק את המקום (בלי שם מבקש)", () => {
  const p = fnSrc("persistToDrive"); assert.ok(/const twin = O\.twinKey\(S\.res\);/.test(p)); assert.equal((p.match(/A\.call\("saveBegin", \{ folderName: baseName\(\), rid: c\.rid, twin \}\)/g) || []).length, 2, "שתי קריאות saveBegin");
  const r = fnSrc("inputsForRecord"); assert.ok(/site: O\.baseParts\(S\.res\)\.place,/.test(r) && !/requesterName|fileBase/.test(r.replace(/\/\/[^\n]*/g, "")), "הרשומה: site = מקום בלבד");
});

test("backup.js ו-recheckui.js: place נשלח לשרת; דוח בדיקה חוזרת בשם <שם הבקשה השמורה> — בדיקה חוזרת.docx, ומגובה בתיקייה עם מקום", () => {
  assert.ok(/if \(place\) payload\.place = place;/.test(bkjs) && /PLACE_MAX = 60/.test(bkjs));
  assert.ok(/const fileName = v => \{[^\n]*base \+ " — בדיקה חוזרת"/.test(rui), "recheckui: שם הקובץ"); assert.ok(/O\.baseParts\(v\.res, \{ login: A\.user_\(\) \}\)/.test(rui) && /place: pt \? pt\.place : ""/.test(rui) && /who: v\.bk\.who, place: v\.bk\.place, day: v\.bk\.day/.test(rui), "recheckui: ctx של הגיבוי נושא place");
  assert.ok(/name: view\.row && typeof view\.row\.name === "string" \? view\.row\.name : ""/.test(rui), "הדוח נושא את שם הבקשה השמורה (view.row.name)");
});

test("גרסאות הסקריפטים ב-index.html הוזזו לכל סקריפט ששונה (מטמון)", () => {
  const html = rd("index.html"), v = n => Number((new RegExp("js/" + n.replace(".", "\\.") + "\\?v=(\\d+)").exec(html) || [])[1]);
  assert.ok(v("output.js") >= 15 && v("backup.js") >= 4 && v("recheckui.js") >= 6 && v("ui.js") >= 26, "output/backup/recheckui/ui");
});
