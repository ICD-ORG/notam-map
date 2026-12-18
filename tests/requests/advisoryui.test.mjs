/* חיווט ההודעות והתזכורות לידיעת המבקש ב-ui.js (features.advisories; הלוגיקה והנוסח ב-js/advisory.js) — בלי דפדפן ובלי jsdom (אין כאלה בפרויקט):
   (1) מבנה המקור: איפה מחושבות ההודעות, מה עובר ל-O.docxModel, שהרשומה ב-Drive אינה משתנה, מה מתאפס, ושאף שער / הצהרה אינם נוגעים בהן;
   (2) הבלוק שבין ״// BEGIN advisories״ ל-״// END advisories״ ב-ui.js מורץ כמו שהוא (new Function) מול DOM מדומה קטן, מול המודולים האמיתיים (ReqAdvisory, ReqCore, ReqOut, ReqBackup) —
       סימון תיבה, דגל כבוי, מודול חסר, חישוב שנכשל, אין הודעות, מזהה זר, בריחה, שימור מיקוד, טעינת airspace.json סלחנית;
   (3) מה שלא ניתן לבדוק כאן (שער, אישור סקירה, הורדה והגיבוי בפועל בדפדפן) נבדק ב-e2e.mjs.
   הרצה: node --test tests/requests/advisoryui.test.mjs */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { forceFlagsOn } from "../helpers/config.mjs";   // דגלי features דלוקים בעותק הבדיקה (בלי תלות בערכים שנשלחו; ראו helpers/config.mjs)

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", ".."), REQ = "members-k38p/requests/";
const rd = p => fs.readFileSync(path.join(ROOT, p), "utf8");
const J = p => JSON.parse(rd(p));
const ui = rd(REQ + "js/ui.js"), html = rd(REQ + "index.html"), yml = rd(".github/workflows/tests.yml");
const C = require(path.join(ROOT, REQ, "js/core.js")), O = require(path.join(ROOT, REQ, "js/output.js")), A = require(path.join(ROOT, REQ, "js/advisory.js")), B = require(path.join(ROOT, REQ, "js/backup.js"));
const cfg = forceFlagsOn(J(REQ + "config.json")), exp = J(REQ + "selftest/expected.json"), zones = J("members-k38p/data/zones.json"); zones.rules09 = J("members-k38p/data/pmt-b09-rules.json");
const inpa = J("members-k38p/data/inpa-zones.json"), agri = J("members-k38p/data/agri-airstrips.json"), snap = J(REQ + "selftest/notam-data.snap.json"), airData = J("members-k38p/data/airspace.json");
const fixture = n => { const o = {}; for (const k of ["near", "far", "ext", "reverse"]) { const p = `${REQ}selftest/${n}/${k}.json`; if (fs.existsSync(path.join(ROOT, p))) o[k] = J(p); } return o; };
const now = new Date(exp.now);
const base = Object.assign({}, exp.input, { purpose: cfg.purposes[0], aircraft: [cfg.aircraft[0]], vlos: true, siteName: "בדיקה", requesterName: "בודק", requesterPhone: "050-0000000", requesterOrg: "חברת בדיקה" });
const SENTENCE = A.TEXT.sentence;

/* ---------- עזרי מבנה ---------- */
const fnSrc = (name, src = ui) => { const i = src.indexOf("function " + name + "("); assert.ok(i >= 0, name); const m = /\n  \}\n/.exec(src.slice(i)); return src.slice(i, i + m.index + 4); };   // גוף פונקציה ברמת ה-IIFE (נסגרת ב-"  }" בשורה משלה)
const lineOf = (re, src = ui) => { const m = re.exec(src); assert.ok(m, String(re)); return m[0]; };
const BEGIN = "  // BEGIN advisories\n", END = "  // END advisories\n";
const noComments = src => src.replace(/\/\/[^\n]*/g, "").replace(/\/\*[^]*?\*\//g, "");   // מחרוזות הבלוק אינן מכילות // — בטוח
const block = (() => { const i = ui.indexOf(BEGIN), j = ui.indexOf(END); assert.ok(i > 0 && j > i, "סימוני BEGIN / END של הבלוק"); return ui.slice(i + BEGIN.length, j); })();

/* =============== (1) מבנה המקור =============== */
test("index.html: #advBox מוסתר כברירת מחדל, בתוך #reviewBox ומיד לפני #declBox (מחוץ לו); #declBox נשאר עם שלוש פסקאות; סדר הסקריפטים וגרסת ui.js", () => {
  assert.equal((html.match(/id="advBox"/g) || []).length, 1);
  assert.match(html, /<div id="advBox" hidden><\/div>\s*<div class="decl" id="declBox"/, "מיד לפני #declBox");
  const rb = html.indexOf('id="reviewBox"'), ab = html.indexOf('id="advBox"'), db = html.indexOf('id="declBox"'), ac = html.indexOf('id="actions"');
  assert.ok(rb > 0 && rb < ab && ab < db && db < ac, "reviewBox < advBox < declBox < actions");
  const decl = /<div class="decl" id="declBox"[^]*?<\/label>\s*<\/div>/.exec(html)[0];
  assert.equal((decl.match(/<p\b/g) || []).length, 3, "#declBox: בדיוק שלוש פסקאות (ההצהרה); משפט האחריות להודעות יושב ב-#advBox, לא בה");
  assert.ok(!decl.includes("advBox") && !decl.includes("adv-"), "אין בהצהרה דבר מההודעות");
  const order = ["js/backup.js?v=", "js/airspace.js?v=", "js/advisory.js?v=", "js/docx.js?v=", "js/ui.js?v="].map(s => html.indexOf('<script src="' + s));   // מספרי הגרסה אינם מקובעים כאן (wiring.test.mjs: ?v=N מספרי ועולה מול הבסיס)
  assert.ok(order.every(i => i > 0) && order.every((x, i, a) => !i || a[i - 1] < x), "backup, airspace, advisory לפני docx ו-ui (בסדר הזה)");
  assert.ok(html.indexOf("js/airspace.js") < html.indexOf("js/advisory.js"), "airspace.js לפני advisory.js");
});

test("tests.yml: advisoryui.test.mjs ברשימת בדיקות Node הנסגרת; config.json: features.advisories פעיל", () => {
  assert.ok(/node --test [^\n]*tests\/requests\/advisoryui\.test\.mjs/.test(yml), "ברשימת node --test");
  assert.equal(cfg.features.advisories, true);
});

test("ui.js: הבלוק עצמאי — אינו נוגע בשער, בהצהרה, בסטטוסים או בנתונים הסטטיים; כל כשל נבלע; לא ב-setStatus", () => {
  for (const bad of ["S.ready", "S.reviewAt", "reviewOk", "setStatus", "DECLARATION", "declarationRecord", "refreshGate", "S.statuses", "S.stale", "S.sent", "S.driveTry", "sendToNotam", "saveToDrive", "persistToDrive", "backupGate"])
    assert.ok(!noComments(block).includes(bad), "הבלוק לא מזכיר " + bad);
  // רק ה-API המותר של ReqAdvisory
  for (const m of [...block.matchAll(/\bA\.([A-Za-z]+)/g)].map(x => x[1])) assert.ok(["compute", "enabled", "carryAck", "pruneAck", "html", "summary", "signature", "CSS", "TEXT"].includes(m), "A." + m);
  // כל נקודת כניסה עטופה ב-try (או חסרת סיכון): advOn, advLoadData, advCompute, advStyle, advRender, advOpts, advTok, onAdvChange
  for (const f of ["advOn", "advLoadData", "advCompute", "advStyle", "advRender", "advOpts", "advTok", "onAdvChange"]) {
    const m = new RegExp("(?:function " + f + "\\(|const " + f + " = )[^]*?(?=\\n  (?:function|const|let|\\/\\/ END)|$)").exec(block);
    assert.ok(m && /\btry\b/.test(m[0]) && /\bcatch\b/.test(m[0]), f + " עטוף ב-try/catch");
  }
  assert.ok(!/airspace/.test(fnSrc("loadData")), "data/airspace.json אינו חלק מ-loadData (שם כשל חוסם מוכנות דרך setStatus)");
  assert.ok(!/setStatus\([^)]*airspace/.test(ui), "אין סטטוס לטעינת airspace");
});

test("ui.js: ניתוח — ההודעות מחושבות אחרי כל ניתוח מוצלח (run: אחרי S.res = res, עם soraUpdate מיד אחריו; reanalyze; עריכה רכה); אישורים עוברים רק לאותה בקשה", () => {
  const run = fnSrc("run");
  assert.ok(/S\.res = res; S\.scanKey = scanKeyOf\(inp0\);\n\s*soraUpdate\(\);/.test(run), "soraUpdate() מיד אחרי S.res = res");
  assert.ok(/soraUpdate\(\);[^\n]*\n\s*advCompute\(advPrev\.key !== "" && advPrev\.key === ridKeyOf\(res\.inp\), advPrev\);/.test(run), "advCompute: keep רק כשמפתח הבקשה זהה");
  assert.ok(/const advPrev = \{ adv: S\.adv, ack: S\.advAck, key: S\.advKey \};[^\n]*\n\s*S\.res = null;[^\n]*clearOutcome\(\); advClear\(\);/.test(run), "advPrev נלכד לפני איפוס S.res; advClear בתחילת הרצה");
  assert.ok(/if \(advOn\(\) && !S\.data\.airspace\) await Promise\.race\(\[advLoadData\(\), wait\(ADV_WAIT_MS\)\]\);/.test(run), "המתנה חסומה בזמן ל-airspace.json");
  assert.ok(run.indexOf("await Promise.race([advLoadData()") < run.indexOf("const inp = Object.assign(readInputs()"), "ההמתנה לפני קריאת הקלט לניתוח (שדות הסריקה לא משתנים)");
  assert.ok(run.indexOf("advCompute(") > run.indexOf("S.res = res;") && run.indexOf("advCompute(") < run.indexOf("await buildMapImage(steps, st)"), "ההודעות לפני בניית הדוח");
  const rea = fnSrc("reanalyze");
  assert.ok(/S\.res = C\.analyze\(inp, data, S\.cfg, new Date\(\)\);\n\s*soraUpdate\(\); advCompute\(true\);/.test(rea), "reanalyze: soraUpdate + advCompute(true)");
  const soft = fnSrc("onSoftInputChange");
  assert.ok(/SOFT_KEYS\.forEach\(k => \{ S\.res\.inp\[k\] = i\[k\]; \}\);\n\s*S\.rev\+\+;[^\n]*\n\s*advCompute\(true\);/.test(soft), "עריכה רכה: S.rev++ מיד אחרי השינוי במקום, ואז חישוב מחדש");
  // זו הנקודה היחידה ששולחת ערך לתוך S.res.inp אחרי הרצה
  const writes = ui.split("\n").filter(l => /\bS\.res\.inp(\.[A-Za-z]+|\[[^\]]+\])\s*=[^=]/.test(l) || /\bres\.inp(\.[A-Za-z]+|\[[^\]]+\])\s*=[^=]/.test(l));
  assert.equal(writes.length, 2, "אינן יותר משתי כתיבות לתוך inp: שם האתר שלפני ההשמה (res.inp.siteName) והלולאה של SOFT_KEYS — " + JSON.stringify(writes.map(l => l.trim().slice(0, 90))));
  assert.ok(writes.some(l => /res\.inp\.siteName = res\.siteSuggestion/.test(l)) && writes.some(l => /S\.res\.inp\[k\] = i\[k\]/.test(l)));
  assert.ok(/function renderAll\(\)[^\n]*advRender\(\); soraUpdate\(\); \}/.test(ui), "renderAll מרנדר את הפאנל");
});

test("ui.js: מה שעובר ל-O.docxModel ולרשומה — modelOpts מוסיף advOpts; כל קריאת docxModel מקבלת modelOpts + reportData; inputsForRecord אינו נוגע ברשומה (שדות שלב א׳ והסדר נשארים)", () => {
  assert.ok(/return Object\.assign\(mo, partiesOpts\(\), advOpts\(\)\);/.test(fnSrc("modelOpts")), "modelOpts");
  const calls = [...ui.matchAll(/O\.docxModel\(([^\n]*)/g)].map(m => m[1]);
  assert.equal(calls.length, 2, "שתי קריאות: renderReport ו-docxBytes");
  for (const c of calls) assert.ok(/reportData\(\)|\bdata\b/.test(c) && /modelOpts\(/.test(c), "docxModel(res, data, cfg, modelOpts(...)): " + c.slice(0, 80));
  assert.ok(/const data = reportData\(\), mdl = O\.docxModel\(res, data, cfg, modelOpts\(\{\}\)\)/.test(fnSrc("renderReport")), "המסך: אותו data כמו ב-Word");
  assert.ok(/O\.docxModel\(S\.res, reportData\(\), S\.cfg, modelOpts\(images\)\)/.test(fnSrc("docxBytes")), "Word");
  const ifr = fnSrc("inputsForRecord");
  assert.ok(!/advis|\badv[A-Z]/i.test(ifr), "רשומת נתוני הבקשה (Drive) אינה כוללת הודעות: e2e מצמיד את שדות שלב א׳ (ו-parties / snapshot בלבד), והאישורים מתועדים בדף הבדיקות שב-Word");
  assert.ok(/const pr = partiesRecord\(\); if \(pr\) rec\.parties = pr;/.test(ifr) && ifr.indexOf("rec.parties") < ifr.indexOf("return myreqSnapRecord(rec)"), "הרשומה כמו קודם");
  // אסימון הגיבוי כולל את ההודעות והאישורים; S.rev ו-bkCtx כמו קודם
  const tok = lineOf(/const bkToken = [^\n]*/);
  assert.ok(/S\.rev, S\.buildSeq/.test(tok) && /advTok\(\)\]\.join\("\."\)/.test(tok), "bkToken");
  assert.ok(/rev: S\.rev, res: S\.res, token: bkToken\(\)/.test(fnSrc("bkCtx")));
});

test("ui.js: איפוס וחיבורים — resetPage ו-myreqLoadBase מנקים; מאזין change אחד על #advBox; טעינת airspace ברקע בלי המתנה; השער אינו מזכיר את ההודעות", () => {
  const rp = fnSrc("resetPage");
  assert.ok(/step\(advReset\);/.test(rp) && /"limits", "advBox", "manualList"/.test(rp), "resetPage: advReset ורשימת הצמתים");
  const ml = fnSrc("myreqLoadBase");
  assert.ok(/"limits", "advBox", "mailInfo"/.test(ml) && /\n    advReset\(\);/.test(ml), "myreqLoadBase");
  assert.ok(/\$\("advBox"\); if \(ab\) ab\.addEventListener\("change", onAdvChange\);/.test(fnSrc("init")), "מאזין delegated יחיד");
  // advPlace() חייב להיות הוראה שמורצת: ההשוואה על המקור בלי הערות (״// advPlace();״ או ״/* advPlace(); */״ לא נספרים — מוטציה שמעירה את הקריאה שרדה פעם את הבדיקה הזו) והשורה היא הוראה עצמאית בגוף init (לא בתוך תנאי / try)
  const ini = noComments(fnSrc("init")), at = x => { const k = ini.indexOf(x); assert.ok(k >= 0, x + " ב-init (בלי הערות)"); return k; };
  assert.ok(/\n    advPlace\(\);[ \t]*\n/.test(ini), "advPlace(); — הוראה עצמאית בגוף init");
  assert.equal(ini.split(/\badvPlace\(/).length - 1, 1, "קריאה אחת בלבד ל-advPlace ב-init");
  assert.ok(at("U.mount(S.cfg)") < at("advPlace();") && at("PUI()") < at("advPlace();") && at("advPlace();") < at("const U = SUI()"), "advPlace אחרי החיבור של עורך הגורמים (partiesui מוסיף את שלו לפני #declBox) — #advBox נשאר צמוד להצהרה");
  assert.ok(!/advPlace/.test(noComments(ui).replace(noComments(fnSrc("init")), "").replace(/function advPlace\([^\n]*\n/, "")), "advPlace אינו נקרא מחוץ ל-init (ההגדרה בלבד)");
  assert.equal((ui.match(/onAdvChange/g) || []).length, 2, "הגדרה + רישום");
  const ls = fnSrc("loadStatic");
  assert.ok(/\n    try \{ advLoadData\(\); \} catch/.test(ls) && !/await advLoadData/.test(ui) && /Promise\.race\(\[advLoadData\(\)/.test(ui), "ברקע: בלי await ב-loadStatic; ב-run בלבד race עם תקרה");
  for (const gate of ["refreshGate", "gate", "applyJobs", "warnings", "reviewText", "onReviewChange", "saveToDrive", "persistToDrive", "sendToNotamOpen", "sendToNotam"]) {
    const body = new RegExp("function " + gate + "\\(").test(ui) ? fnSrc(gate) : "";
    assert.ok(!/S\.adv|advOpts|advOn|advCompute|advRender|advTok/.test(noComments(body)), gate + " אינו תלוי בהודעות");
  }
  assert.ok(!/(?:DECLARATION|declarationRecord)[^\n]*\badv/i.test(ui), "ההצהרה לא קשורה להודעות");
  // סימון תיבה: אותו דפוס של incChecks (clearOutcome + רינדור + שמירה אוטומטית) ובלי נגיעה באישור הסקירה
  const oc = fnSrc("onAdvChange");
  assert.ok(/clearOutcome\(\);[^\n]*\n\s*advRender\(true\); renderReport\(\); soraRefresh\(\); scheduleAutoSave\(\);/.test(oc), "onAdvChange: clearOutcome → רינדור → דוח → שמירה אוטומטית");
  assert.ok(!/reviewAt|reviewOk|S\.ready|statuses/.test(oc), "onAdvChange אינו נוגע באישור הסקירה או במוכנות");
});

test("ui.js: ״ההורדה לא התחילה?״ (#dlRetry) נמחק בתחילת כל ניסיון הורדה — כל כפתור הפקה, ZIP, הדפסה, נוהל הסיכונים — וגם בהתנתקות", () => {
  for (const [fn, guard] of [["download", /if \(!authed\(\) \|\| !S\.res\) return false;\n\s*bkOfferClear\(\);/], ["downloadDocx", /if \(!authed\(\) \|\| !S\.res\) return;\n\s*bkOfferClear\(\);/], ["downloadKml", /if \(!authed\(\) \|\| !S\.res\) return;\n\s*bkOfferClear\(\);/],
    ["downloadImg", /if \(!authed\(\) \|\| !S\.res\) return;\n\s*bkOfferClear\(\);/], ["printReport", /if \(!authed\(\) \|\| !S\.res\) return;\n\s*bkOfferClear\(\);/], ["downloadZip", /S\.zipping\) return;\n\s*bkOfferClear\(\);/], ["soraBackup", /\{\n\s*bkOfferClear\(\);/]]) {
    const body = fnSrc(fn);
    assert.ok(guard.test(body), fn + ": bkOfferClear בתחילת הניסיון");
    assert.ok(body.indexOf("bkOfferClear()") < Math.max(body.indexOf("await "), body.indexOf("backupGate")) || !/await |backupGate/.test(body), fn + ": לפני כל המתנה / גיבוי");
  }
  assert.ok(/function bkReset\(\) \{[^\n]*bkOfferClear\(\);/.test(ui) && /step\(bkReset\);/.test(fnSrc("resetPage")), "התנתקות: bkReset מנקה");
  assert.ok(/bkOfferClear\(\);[^\n]*\n\s*if \(S\.onStale\)/.test(fnSrc("clearOutcome")), "clearOutcome מנקה");
  // כפתורי ההפקה מחוברים לפונקציות שנבדקו
  for (const w of ['$("btnPrint").onclick = printReport', '$("btnKml").onclick = downloadKml', '$("btnDocx").onclick = downloadDocx', '$("btnZip").onclick = downloadZip', "$(m.btn).onclick = () => downloadImg(m)"]) assert.ok(ui.includes(w), w);
  assert.ok(/download,[^\n]*backup: soraBackup/.test(ui), "נוהל הסיכונים: download ו-backup");
});

/* =============== (2) הבלוק מורץ: DOM מדומה + המודולים האמיתיים =============== */
const SYM = ["S", "$", "esc", "wait", "ridKeyOf", "clearOutcome", "renderReport", "scheduleAutoSave", "soraRefresh", "window", "document", "fetch", "setTimeout", "clearTimeout", "Date"];
// השעון של הבלוק (Date.now() => nowMs של ReqAdvisory.compute, ובדיקת התיישנות של airspace.json — מעל 120 ימים) מוצמד לתאריך השליפה של הקובץ שבמאגר + 3 ימים: הבדיקה לא תלויה בשעון המכונה ולא נשברת כשהקובץ מזדקן
// (בדיקות ההתיישנות עצמן נמצאות ב-advisory.test.mjs ומקבלות nowMs מפורש)
const PIN_MS = Date.parse(airData.fetched + "T12:00:00Z") + 3 * 86400000, PIN_DATE = { now: () => PIN_MS };
const factory = new Function(...SYM, block + "\nreturn { advOn, advLoadData, advCompute, advRender, advOpts, advTok, advReset, advClear, advPlace, onAdvChange };");
const ridKeyOf = i0 => i0.area ? JSON.stringify([i0.lat, i0.lon, i0.dateFrom, i0.dateTo, i0.area.pts]) : JSON.stringify([i0.lat, i0.lon, i0.dateFrom, i0.dateTo]);

// צומת #advBox מדומה: innerHTML מפוענח ל-input[data-adv] ו-details; מיקוד דרך document.activeElement
function fakeDom() {
  const doc = { activeElement: null, head: { kids: [], appendChild(e) { this.kids.push(e); } }, getElementById(id) { return id === "advStyle" ? this.head.kids.find(k => k.id === "advStyle") || null : null; }, createElement() { return { id: "", textContent: "" }; } };
  const box = {
    _html: "", hidden: false, _k: undefined, inputs: [], det: [], sets: 0,
    get innerHTML() { return this._html; },
    set innerHTML(v) {
      this._html = v; this.sets++;
      this.inputs = [...v.matchAll(/<input[^>]*data-adv="([^"]*)"[^>]*>/g)].map(m => ({ id: m[1], checked: /\schecked(?:\s|>|=|\/)/.test(m[0]), focus() { doc.activeElement = this; }, getAttribute: n => (n === "data-adv" ? m[1] : null) }));
      this.det = [...v.matchAll(/<details/g)].map(() => ({ open: false }));
    },
    contains(x) { return this.inputs.includes(x); },
    querySelectorAll(sel) { return sel === "details" ? this.det : []; },
    querySelector(sel) { const m = /data-adv="([^"]*)"/.exec(sel); return m ? this.inputs.find(i => i.id === m[1]) || null : null; }
  };
  return { doc, box };
}

function mkEnv(o) {
  o = o || {};
  const { doc, box } = fakeDom();
  const config = o.cfg || cfg;
  const data = o.data || Object.assign({ zones, inpa, agri, notams: snap.notams, notamFetchedIso: snap.fetched_iso }, fixture("yarkon"));
  const inp = Object.assign({}, base, o.inp || { lat: 32.18, lon: 34.833, radius: 200, heightM: 120, vlos: false });
  const res = o.noRes ? null : C.analyze(inp, data, config, now);
  const rev0 = new Date(2026, 0, 1);
  const S = { cfg: config, data: { zones }, res, adv: [], advAck: {}, advKey: "", rev: 0, ready: true, reviewAt: rev0, resetting: false, running: false };
  if (o.airspace) S.data.airspace = airData;
  const log = { clear: 0, report: 0, auto: 0, sora: 0 };
  const timers = [];
  const win = { ReqAdvisory: "A" in o ? o.A : A };
  const fetchCalls = [];
  const env = {
    S, doc, box, log, rev0, data, res, fetchCalls, timers, win,
    set cfg(v) { S.cfg = v; }
  };
  const api = factory(S, id => (id === "advBox" ? (o.noBox ? null : box) : id === "declBox" ? (o.decl || null) : null), C.esc, ms => new Promise(r => setTimeout(r, ms)), ridKeyOf,
    () => { S.rev++; log.clear++; }, () => { log.report++; }, () => { log.auto++; }, () => { log.sora++; }, win, doc,
    (url, opts) => { fetchCalls.push({ url, opts }); return o.fetch ? o.fetch(url, opts) : Promise.resolve({ ok: true, json: async () => airData }); },
    (fn, ms) => { const t = { fn, ms }; timers.push(t); return t; }, t => { if (t) t.cleared = true; }, PIN_DATE);
  Object.assign(env, api);
  return env;
}
const ackable = env => env.S.adv.filter(x => !x.pageOnly);
const target = (env, id, checked) => ({ target: { getAttribute: n => (n === "data-adv" ? id : null), checked } });
const modelOf = (env, extra) => O.docxModel(env.S.res, env.data, env.S.cfg, Object.assign({ now, includeChecks: true, adv: true, review: "אושר" }, env.advOpts(), extra || {}));
const chkText = m => m.checks.map(r => r.join(" | ")).join("\n");

test("חישוב והצגה: אחרי ניתוח — פאנל עם input[data-adv] לכל הודעה הניתנת לאישור, משפט האחריות מתחתיו (מחוץ ל-#declBox), CSS מוזרק פעם אחת עם התאמה לעיצוב הכהה", () => {
  const e = mkEnv({ airspace: true });
  e.advCompute(false); e.advRender();
  assert.ok(e.S.adv.length >= 3, "הודעות אמיתיות: " + e.S.adv.map(x => x.id));
  assert.equal(e.box.hidden, false);
  const ids = e.box.inputs.map(i => i.id); assert.deepEqual(ids, ackable(e).map(x => x.id), "תיבה לכל הודעה הניתנת לאישור (בלי air-note)"); assert.ok(ids.length >= 2);
  assert.ok(e.box.innerHTML.includes('class="adv-panel"') && !/ checked/.test(e.box.innerHTML), "אין סימון מראש");
  assert.ok(e.box.innerHTML.includes('<p class="adv-resp" id="advResp">' + C.esc(SENTENCE) + "</p>"), "משפט האחריות כל עוד יש הודעה שלא סומנה");
  assert.ok(e.box.innerHTML.indexOf("adv-panel") < e.box.innerHTML.indexOf("advResp"), "המשפט אחרי הפאנל");
  const st = e.doc.head.kids.filter(k => k.id === "advStyle"); assert.equal(st.length, 1, "סגנון פעם אחת");
  assert.ok(st[0].textContent.startsWith(A.CSS) && /#advBox \.adv-panel\{background:var\(--panel-2\);color:var\(--ink\)/.test(st[0].textContent) && /\.adv-ck input\{width:22px;height:22px/.test(st[0].textContent), "התאמה לעיצוב הכהה (--panel-2/--ink) ויעד מגע");
  for (let i = 0; i < 3; i++) e.advRender(true);
  assert.equal(e.doc.head.kids.filter(k => k.id === "advStyle").length, 1, "גם אחרי רינדורים נוספים");
  assert.equal(e.S.advKey, ridKeyOf(e.S.res.inp));
});

test("סימון תיבה: S.rev מתקדם פעם אחת, clearOutcome + רינדור הדוח + שמירה אוטומטית; S.ready ו-S.reviewAt לא משתנים; הפאנל מציג את הסימון; ביטול סימון מחזיר", () => {
  const e = mkEnv({ airspace: true }); e.advCompute(false); e.advRender();
  const id = ackable(e)[0].id, ready = e.S.ready, at = e.S.reviewAt, rev = e.S.rev;
  e.onAdvChange(target(e, id, true));
  assert.deepEqual(e.S.advAck, { [id]: true });
  assert.equal(e.S.rev, rev + 1); assert.equal(e.log.clear, 1); assert.equal(e.log.report, 1); assert.equal(e.log.auto, 1); assert.equal(e.log.sora, 1, "כרטיס נוהל הסיכונים מתרענן (האישור שלו מושווה ל-H.rev)");
  assert.equal(e.S.ready, ready); assert.equal(e.S.reviewAt, at, "אישור הסקירה אינו נוגע");
  assert.ok(new RegExp('data-adv="' + id + '" checked').test(e.box.innerHTML), "הפאנל מציג את הסימון");
  assert.ok(e.box.innerHTML.includes("advResp"), "עדיין יש הודעות לא מסומנות — המשפט נשאר");
  e.onAdvChange(target(e, id, false));
  assert.deepEqual(e.S.advAck, {}); assert.equal(e.S.rev, rev + 2); assert.ok(!/ checked/.test(e.box.innerHTML));
  // סימון הכול: משפט האחריות נעלם (summary().text ריק), ושום דבר מהשער
  for (const x of ackable(e)) e.onAdvChange(target(e, x.id, true));
  assert.equal(Object.keys(e.S.advAck).length, ackable(e).length); assert.ok(!e.box.innerHTML.includes("advResp"), "הכול סומן — אין משפט אחריות"); assert.ok(e.box.innerHTML.includes("adv-panel"), "הפאנל נשאר גלוי");
  assert.equal(e.S.ready, ready); assert.equal(e.S.reviewAt, at);
});

test("סימון תיבה משנה את הדוח (מסך = Word): שורת ההודעה עוברת מ״לא אושר על ידי המבקש — באחריותו המלאה״ ל״סומן אישור״; בלי הודעות / דגל כבוי המודל זהה לזה שבלי התוספת", () => {
  const e = mkEnv({ airspace: true }); e.advCompute(false);
  const id = ackable(e)[0].id, before = modelOf(e), t0 = chkText(before);
  assert.ok(t0.includes(A.TEXT.unacked), "בלי סימון: הכול ״לא אושר...״");
  const n0 = (t0.match(new RegExp(A.TEXT.unacked, "g")) || []).length;
  e.onAdvChange(target(e, id, true));
  const after = modelOf(e), t1 = chkText(after);
  assert.notEqual(JSON.stringify(before.checks), JSON.stringify(after.checks), "דף הבדיקות השתנה");
  assert.ok(t1.includes(A.TEXT.acked), "״סומן אישור״ בשורה"); assert.equal((t1.match(new RegExp(A.TEXT.unacked, "g")) || []).length, n0 - 1, "אחת פחות ״לא אושר״");
  // המודל נבנה מאותו data (rules09 לעמוד הבדיקות) כמו במסך — אותו אובייקט משני הצדדים
  assert.ok(e.advOpts().advisories === e.S.adv && e.advOpts().advisoryAck === e.S.advAck);
  // טפסי 17 השורות והמייל אינם נוגעים
  assert.deepEqual(JSON.stringify(after.rows), JSON.stringify(before.rows), "17 השורות זהות");
  assert.ok(!JSON.stringify(after.rows).includes(A.TEXT.unacked) && !JSON.stringify(O.mail(e.S.res, e.S.cfg)).includes(A.TEXT.unacked), "לא בשורות הטופס ולא במייל");
  // אין הודעות / דגל כבוי / מודול חסר: אין מפתחות והמודל שווה למודל בלי אפשרויות
  const plain = O.docxModel(e.S.res, e.data, e.S.cfg, { now, includeChecks: true, adv: true, review: "אושר" });
  for (const mk2 of [() => mkEnv({ airspace: true, cfg: Object.assign({}, cfg, { features: Object.assign({}, cfg.features, { advisories: false }) }) }), () => mkEnv({ airspace: true, A: undefined }), () => mkEnv({ airspace: true, A: { enabled: () => true, compute: () => [] } })]) {
    const x = mk2(); x.advCompute(false); assert.deepEqual(x.advOpts(), {}); assert.equal(JSON.stringify(O.docxModel(x.S.res, x.data, x.S.cfg, Object.assign({ now, includeChecks: true, adv: true, review: "אושר" }, x.advOpts()))), JSON.stringify(plain));
  }
});

test("גיבוי ושמירה אוטומטית: אחרי סימון — אסימון הגרסה (bkToken) שונה ולכן Word חדש מועלה לגיבוי; השמירה האוטומטית רואה גרסה חדשה לשמירה; בלי סימון — כפילות נחסמת", async () => {
  const e = mkEnv({ airspace: true }); e.advCompute(false); e.advRender();
  // bkToken ו-autoDue כפי שהם ב-ui.js (שורות מקור, מורצות עם S מדומה)
  const tokSrc = lineOf(/const bkToken = [^\n]*/).replace(/^const bkToken = /, "").replace(/;$/, "");
  const bkToken = new Function("S", "$", "isAdv", "advTok", "return (" + tokSrc + ");")(e.S, id => (id === "incChecks" ? { checked: true } : null), () => true, e.advTok);
  const autoDue = new Function("S", "autoDelay", "window", "return " + lineOf(/function autoDue\(rev\) \{[^\n]*\}/).replace(/^function autoDue/, "function"))(e.S, () => 1500, { ReqAuth: { loggedIn: () => true } });
  const calls = []; const bk = B.create({ call: async (a, p) => { calls.push(p); return { ok: true, status: "created", name: p.name, folder: "f" }; }, ensureRid: () => "0123456789abcdef01234567", who: "x", day: "2026-12-17" });
  const word = n => ({ name: "בקשה.docx", mime: "application/x-docx", b64: Buffer.from("word-" + n).toString("base64") });
  const t1 = bkToken();
  assert.equal((await bk.backupFiles([word(1)], t1, { bound: true })).uploaded, 1);
  assert.equal((await bk.backupFiles([word(2)], bkToken(), { bound: true })).uploaded, 0, "אותה גרסה — אותו Word לא מועלה שוב (Word אינו דטרמיניסטי)");
  const id = ackable(e)[0].id; e.S.driveTry = e.S.rev;   // הגרסה הנוכחית כבר נשמרה / נוסתה
  assert.equal(autoDue(e.S.rev), false, "אין גרסה חדשה לשמירה");
  e.onAdvChange(target(e, id, true));
  const t2 = bkToken(); assert.notEqual(t2, t1);
  assert.equal((await bk.backupFiles([word(3)], t2, { bound: true })).uploaded, 1, "Word חדש מועלה לגיבוי");
  assert.equal(autoDue(e.S.rev), true, "השמירה האוטומטית מזהה עריכה (S.driveTry !== S.rev)");
  assert.equal(calls.length, 2); assert.ok(!e.S.saved);
  // גם נתיב ששכח clearOutcome: האסימון קשור לתוכן ההודעות והאישורים
  const rev = e.S.rev, tA = bkToken(); e.S.advAck = {}; const tB = bkToken(); assert.equal(e.S.rev, rev); assert.notEqual(tA, tB, "אסימון קשור לאישורים גם בלי S.rev");
  const e2 = mkEnv({ airspace: true, cfg: Object.assign({}, cfg, { features: Object.assign({}, cfg.features, { advisories: false }) }) }); e2.advCompute(false); assert.equal(e2.advTok(), "");
});

test("אין שדה advisories ברשומת Drive: לא נכתב ולא נקרא, בשום קובץ (הרשומה זהה לזו שלפני התוספת)", () => {
  for (const f of ["js/ui.js", "js/myreq.js", "js/recheck.js", "js/recheckui.js", "js/partiesui.js"]) assert.ok(!/\b(?:rec|record|saved|snap)\w*\.advisories\b|advRecord/.test(noComments(rd(REQ + f))), f + ": אין קריאה / כתיבה של rec.advisories");
  assert.ok(!/advRecord/.test(block), "אין advRecord בבלוק");
});

test("דגל כבוי / מודול חסר / חישוב שנכשל / אין הודעות: אין פאנל, אין משפט, אין אפשרויות למודל; שום חריגה", () => {
  const off = Object.assign({}, cfg, { features: Object.assign({}, cfg.features, { advisories: false }) });
  const hostile = [
    ["דגל כבוי", { cfg: off }], ["מודול חסר", { A: undefined }], ["compute זורק", { A: Object.assign({}, A, { compute() { throw new Error("boom"); } }) }],
    ["compute מחזיר זבל", { A: Object.assign({}, A, { compute: () => "x" }) }], ["compute מחזיר רשימה ריקה", { A: Object.assign({}, A, { compute: () => [] }) }],
    ["html זורק", { A: Object.assign({}, A, { html() { throw new Error("boom"); } }) }], ["summary זורק", { A: Object.assign({}, A, { summary() { throw new Error("boom"); } }) }],
    ["enabled זורק", { A: Object.assign({}, A, { enabled() { throw new Error("boom"); } }) }], ["carryAck זורק", { A: Object.assign({}, A, { carryAck() { throw new Error("boom"); } }), carry: true }],
    ["html מחזיר ריק", { A: Object.assign({}, A, { html: () => "" }) }], ["#advBox חסר", { noBox: true }]
  ];
  for (const [name, o] of hostile) {
    const e = mkEnv(Object.assign({ airspace: true }, o));
    assert.doesNotThrow(() => { e.advCompute(!!o.carry); e.advRender(); e.advRender(true); e.onAdvChange(target(e, "air-controlled", true)); e.advTok(); e.advOpts(); }, name);
    if (!o.noBox) { assert.equal(e.box.hidden, true, name + ": מוסתר"); assert.equal(e.box.innerHTML, "", name + ": ריק"); }
    const panelOnly = name === "html זורק" || name === "summary זורק" || name === "html מחזיר ריק" || name === "#advBox חסר";   // רק הפאנל נכשל: ההודעות עצמן (S.adv) נשארות ונכנסות לדוח; כל האחרים — אין הודעות בכלל
    if (panelOnly) assert.ok(e.advOpts().advisories === e.S.adv && e.S.adv.length > 0, name + ": הדוח אינו תלוי בפאנל");
    else { assert.deepEqual(e.advOpts(), {}, name); assert.equal(e.advTok(), "", name); }
    assert.equal(e.doc.head.kids.length, 0, name + ": בלי הזרקת סגנון כשאין פאנל");
    if (!panelOnly && name !== "carryAck זורק") assert.deepEqual(e.S.adv, [], name);
    if (!panelOnly) { assert.equal(e.log.clear, 0, name + ": אין clearOutcome בלי הודעות"); assert.equal(e.S.rev, 0); }
    assert.equal(e.S.ready, true); assert.equal(e.S.reviewAt, e.rev0);
  }
  // הפאנל שהיה מוצג נעלם כשהדגל נכבה / אין ניתוח / איפוס
  const e = mkEnv({ airspace: true }); e.advCompute(false); e.advRender(); assert.equal(e.box.hidden, false);
  e.S.cfg = off; e.advRender(); assert.equal(e.box.hidden, true); assert.equal(e.box.innerHTML, "");
  e.S.cfg = cfg; e.advRender(); assert.equal(e.box.hidden, false);
  e.S.resetting = true; e.advRender(); assert.equal(e.box.hidden, true); e.S.resetting = false;
  e.advReset(); assert.deepEqual([e.S.adv, e.S.advAck, e.S.advKey, e.box.hidden, e.box.innerHTML], [[], {}, "", true, ""]);
  const e3 = mkEnv({ airspace: true }); e3.advCompute(false); e3.advRender(); e3.S.res = null; e3.advRender(); assert.equal(e3.box.hidden, true, "בלי ניתוח — אין פאנל");
  // מוצג רק הודעת מקור (pageOnly): אין פאנל ואין משפט אחריות
  const e4 = mkEnv({ airspace: true, A: Object.assign({}, A, { compute: () => A.compute(e4res(), airData, cfg, {}).filter(x => x.pageOnly) }) }); const e4res = () => e4.S.res;
  e4.advCompute(false); assert.ok(e4.S.adv.length >= 1 && e4.S.adv.every(x => x.pageOnly)); e4.advRender(); assert.equal(e4.box.hidden, true); assert.ok(!e4.box.innerHTML.includes("advResp"));
});

test("אישורים: carryAck — נשמר רק להודעה שנוסחה לא השתנה (עריכה רכה של קשר עין), ורק כש-keep; אחרת מתחילים נקי; ack לא ידוע נגזם", () => {
  const e = mkEnv({ airspace: true, inp: { lat: 32.18, lon: 34.833, radius: 200, heightM: 120, vlos: false } }); e.advCompute(false);
  const all = ackable(e).map(x => x.id); assert.ok(all.length >= 3);
  for (const id of all) e.onAdvChange(target(e, id, true));
  assert.equal(Object.keys(e.S.advAck).length, all.length);
  const rev = e.S.rev; e.advCompute(true);   // אותו ניתוח: הכול נשמר
  assert.equal(Object.keys(e.S.advAck).length, all.length); assert.equal(e.S.rev, rev, "חישוב מחדש אינו מקדם גרסה (הקורא אחראי)");
  const before = new Map(e.S.adv.map(x => [x.id, x.text])); e.S.res.inp.vlos = true; e.advCompute(true);   // כמו עריכה רכה: קשר עין
  const kept = Object.keys(e.S.advAck), changed = e.S.adv.filter(x => !x.pageOnly && before.get(x.id) !== x.text).map(x => x.id), vanished = all.filter(id => !e.S.adv.some(x => x.id === id));
  assert.ok(changed.length + vanished.length >= 1, "ההודעות הושפעו מהשינוי");
  for (const id of changed.concat(vanished)) assert.ok(!kept.includes(id), id + ": אישור לא נשמר להודעה ששונתה / נעלמה");
  for (const id of all.filter(i => !changed.includes(i) && !vanished.includes(i))) assert.ok(kept.includes(id), id + ": אישור נשמר להודעה שלא השתנתה");
  assert.ok(kept.every(id => e.S.adv.some(x => x.id === id)), "אין אישור להודעה שאינה ברשימה");
  const keepAck = { ...e.S.advAck }; e.advCompute(false); assert.deepEqual(e.S.advAck, {}, "keep=false: בקשה אחרת — בלי אישורים");
  assert.ok(Object.keys(keepAck).length >= 1);
  // prev מפורש (כמו advPrev ב-run): אישורים של בקשה קודמת עוברים רק עם keep
  const e2 = mkEnv({ airspace: true }); e2.advCompute(false);
  const prev = { adv: e2.S.adv, ack: { [ackable(e2)[0].id]: true, evil: true } };
  e2.advCompute(true, prev); assert.deepEqual(Object.keys(e2.S.advAck), [ackable(e2)[0].id]); e2.advCompute(false, prev); assert.deepEqual(e2.S.advAck, {});
  for (const bad of [null, { adv: "x", ack: 5 }, { adv: [null, 3], ack: [] }]) assert.doesNotThrow(() => e2.advCompute(true, bad));
});

test("בריחה: משפט האחריות (גם מ-config) עובר esc; הפאנל נבנה מ-A.html עם esc של הדף", () => {
  const evil = '<img src=x onerror=alert(1)>"\'&amp;<script>alert(2)</script>';
  const c2 = Object.assign({}, cfg, { advisories: { sentence: evil } });
  const e = mkEnv({ airspace: true, cfg: c2 }); e.advCompute(false); e.advRender();
  assert.ok(e.box.innerHTML.includes('id="advResp">' + C.esc(evil) + "</p>"), "המשפט מוצג בהחלפת תווים");
  assert.ok(!e.box.innerHTML.includes("<script") && !e.box.innerHTML.includes("<img src=x"), "אין תגית גולמית");
  // esc של הדף מועבר ל-A.html (לא ברירת המחדל): מודול מדומה מקבל את הפונקציה
  let got = null; const e2 = mkEnv({ airspace: true, A: Object.assign({}, A, { html(l, a, esc) { got = esc; return A.html(l, a, esc); } }) }); e2.advCompute(false); e2.advRender();
  assert.equal(got, C.esc);
});

test("מזהים זרים ותנאי סף: __proto__ / מזהה שאינו ברשימה / ציטוט בתכונה / בלי מזהה / בלי ניתוח / באמצע הרצה / באיפוס — ללא שינוי: בלי S.rev, בלי clearOutcome, בלי זיהום אב-טיפוס; התיבה חוזרת למצב האמיתי", () => {
  const e = mkEnv({ airspace: true }); e.advCompute(false); e.advRender();
  const ids = ackable(e).map(x => x.id), sets = e.box.sets;
  for (const bad of ["__proto__", "constructor", "ghost-id", 'a"b', "a b", "x".repeat(41), "", "air-note"]) {
    e.onAdvChange(target(e, bad, true));
    assert.deepEqual(e.S.advAck, {}, JSON.stringify(bad)); assert.equal(e.S.rev, 0, JSON.stringify(bad)); assert.equal(e.log.clear, 0);
  }
  assert.equal({}.polluted, undefined); assert.equal(Object.getPrototypeOf(e.S.advAck), Object.prototype); assert.ok(!Object.prototype.hasOwnProperty.call(e.S.advAck, "__proto__"));
  for (const ev of [null, undefined, {}, { target: null }, { target: {} }, { target: { getAttribute: () => null } }]) assert.doesNotThrow(() => e.onAdvChange(ev));
  assert.equal(e.S.rev, 0);
  assert.ok(e.box.sets > sets, "מזהה שאינו ברשימה: רינדור מחדש כופה את המצב האמיתי (תיבה שסומנה בדפדפן חוזרת)");
  for (const patch of [{ res: null }, { resetting: true }, { running: true }]) {
    const x = mkEnv({ airspace: true }); x.advCompute(false); x.advRender(); const id = ackable(x)[0].id; Object.assign(x.S, patch);
    x.onAdvChange(target(x, id, true)); assert.deepEqual(x.S.advAck, {}, JSON.stringify(Object.keys(patch))); assert.equal(x.S.rev, 0); assert.equal(x.log.auto, 0);
  }
  assert.ok(ids.length > 0);
});

test("שימור מצב ברינדור: המיקוד נשאר על התיבה שסומנה (הצומת החדש), וציטוט שנפתח (details) לא נסגר; בלי שינוי בפלט — אין החלפת DOM", () => {
  const e = mkEnv({ airspace: true }); e.advCompute(false); e.advRender();
  assert.ok(e.box.det.length >= 1, "יש ציטוטים");
  const id = ackable(e)[0].id, el = e.box.querySelector('input[data-adv="' + id + '"]'); el.focus(); e.box.det[0].open = true;
  const old = e.box.inputs; e.onAdvChange(target(e, id, true));
  assert.notEqual(e.box.inputs, old); assert.equal(e.doc.activeElement, e.box.querySelector('input[data-adv="' + id + '"]'), "מיקוד על הצומת החדש"); assert.equal(e.box.det[0].open, true, "הציטוט נשאר פתוח");
  const sets = e.box.sets; e.advRender(); e.advRender(); assert.equal(e.box.sets, sets, "אותו פלט — לא מחליפים DOM (לא מאבדים מיקוד בכל רינדור של הדף)");
  e.advRender(true); assert.equal(e.box.sets, sets + 1, "force מחליף");
  // מיקוד על צומת מחוץ לפאנל — לא נגרר פנימה
  const out = { getAttribute: () => null, focus() { e.doc.activeElement = this; } }; out.focus(); e.onAdvChange(target(e, id, false)); assert.equal(e.doc.activeElement, out);
});

test("טעינת data/airspace.json: סלחנית — כשל / סטטוס שגוי / JSON שבור / מבנה לא צפוי ← null בלי חריגה, לא נוגעת בסטטוסים; הצלחה נשמרת; קריאה אחת בכל רגע; דגל כבוי ← אין קריאה", async () => {
  const run = async (fetchImpl, o) => { const e = mkEnv(Object.assign({ fetch: fetchImpl }, o || {})); const v = await e.advLoadData(); return { e, v }; };
  let r = await run(() => Promise.resolve({ ok: true, json: async () => airData }));
  assert.equal(r.v, airData); assert.equal(r.e.S.data.airspace, airData); assert.equal(r.e.fetchCalls.length, 1);
  assert.ok(/^\.\.\/data\/airspace\.json\?adv=\d{12,}$/.test(r.e.fetchCalls[0].url) && !/[?&]_=/.test(r.e.fetchCalls[0].url) && r.e.fetchCalls[0].opts.cache === "no-store" && r.e.fetchCalls[0].opts.signal, "כתובת טרייה בחתימת ?adv= (לא ?_= של נוהל הסיכונים), no-store, עם signal");
  assert.equal(r.e.timers.length, 1); assert.equal(r.e.timers[0].ms, 12000); assert.equal(r.e.timers[0].cleared, true, "פסק הזמן מבוטל בסיום");
  for (const [name, f] of [["500", () => Promise.resolve({ ok: false, status: 500, json: async () => ({}) })], ["דחייה", () => Promise.reject(new Error("net"))], ["זריקה סינכרונית", () => { throw new Error("sync"); }], ["JSON שבור", () => Promise.resolve({ ok: true, json: async () => { throw new SyntaxError("Unexpected token <"); } })],
    ["מערך", () => Promise.resolve({ ok: true, json: async () => [] })], ["null", () => Promise.resolve({ ok: true, json: async () => null })], ["מחרוזת", () => Promise.resolve({ ok: true, json: async () => "x" })]]) {
    r = await run(f); assert.equal(r.v, null, name); assert.equal(r.e.S.data.airspace, null, name); assert.equal(r.e.S.res !== null, true);
    r.e.advCompute(false); assert.ok(r.e.S.adv.length >= 1, name + ": הרצה ללא airspace מפיקה הודעת ״לא בוצעה״ ולא נעצרת"); assert.ok(r.e.S.adv.some(x => x.id === "air-note" || x.kind === "airspace"), name);
  }
  // פסק זמן: fetch שנתקע — הטיימר מבטל (abort) ← null
  { const e = mkEnv({ fetch: (u, o) => new Promise((res, rej) => o.signal.addEventListener("abort", () => rej(new Error("aborted")))) }); const p = e.advLoadData(); e.timers[0].fn(); assert.equal(await p, null); assert.equal(e.S.data.airspace, null); }
  // קריאה אחת בכל רגע; אחרי הצלחה — אין קריאה נוספת; אחרי כשל — ניסיון חוזר בקריאה הבאה
  { let n = 0, release; const gate = new Promise(r2 => { release = r2; });
    const e = mkEnv({ fetch: async () => { n++; await gate; return { ok: true, json: async () => airData }; } });
    const p1 = e.advLoadData(), p2 = e.advLoadData(); release(); assert.equal(await p1, airData); assert.equal(await p2, airData); assert.equal(n, 1, "קריאה אחת למקבילות");
    await e.advLoadData(); assert.equal(n, 1, "אחרי הצלחה אין קריאה נוספת"); }
  { let n = 0; const e = mkEnv({ fetch: () => (++n === 1 ? Promise.reject(new Error("net")) : Promise.resolve({ ok: true, json: async () => airData })) }); assert.equal(await e.advLoadData(), null); assert.equal(await e.advLoadData(), airData); assert.equal(n, 2, "ניסיון חוזר אחרי כשל"); }
  // דגל כבוי / מודול חסר: אין קריאת רשת בכלל
  for (const o of [{ cfg: Object.assign({}, cfg, { features: { advisories: false } }) }, { A: undefined }]) { const x = await run(() => { throw new Error("must not fetch"); }, o); assert.equal(x.v, null); assert.equal(x.e.fetchCalls.length, 0); }
});

test("ה-API של הבלוק: advClear / advReset / advOn — מצב ברירת מחדל נקי; advOn לפי הדגל והמודול", () => {
  const e = mkEnv({ airspace: true }); assert.equal(e.advOn(), true);
  assert.equal(mkEnv({ A: undefined }).advOn(), false); assert.equal(mkEnv({ A: {} }).advOn(), false);
  assert.equal(mkEnv({ cfg: Object.assign({}, cfg, { features: { advisories: false } }) }).advOn(), false);
  assert.equal(mkEnv({ cfg: Object.assign({}, cfg, { features: {} }) }).advOn(), true, "מפתח חסר = פעיל");
  e.advCompute(false); e.advRender(); assert.equal(e.box.hidden, false);
  e.advClear(); assert.deepEqual([e.S.adv, e.S.advAck, e.S.advKey, e.box.hidden], [[], {}, "", true]);
});

test("advPlace: #advBox מוזז להיות מיד לפני #declBox גם כשעורך אחר נכנס ביניהם; אידמפוטנטי; אין חריגה כשחסר צומת", () => {
  const order = [];   // רשימת אחים מדומה בתוך הורה אחד
  const parent = { insertBefore(n, ref) { const k = order.indexOf(n); if (k >= 0) order.splice(k, 1); order.splice(order.indexOf(ref), 0, n); } };
  const mkNode = name => ({ name, get parentNode() { return parent; }, get nextElementSibling() { return order[order.indexOf(this) + 1] || null; } });
  const [adv, parties, decl, actions] = ["adv", "parties", "decl", "actions"].map(mkNode);
  order.push(adv, parties, decl, actions);   // partiesui: insertBefore(declBox) — אחרי advBox שב-index.html
  const placeWith = (a, d) => new Function(...SYM, block + "\nreturn advPlace;")({}, id => (id === "advBox" ? a : id === "declBox" ? d : null), C.esc, u => u, () => {}, ridKeyOf, () => {}, () => {}, () => {}, () => {}, {}, {}, () => {}, setTimeout, clearTimeout);
  const names = () => order.map(n => n.name);
  placeWith(adv, decl)(); assert.deepEqual(names(), ["parties", "adv", "decl", "actions"], "מיד לפני ההצהרה");
  placeWith(adv, decl)(); assert.deepEqual(names(), ["parties", "adv", "decl", "actions"], "אידמפוטנטי");
  for (const [a, d] of [[null, decl], [adv, null], [null, null], [adv, { parentNode: null }]]) assert.doesNotThrow(() => placeWith(a, d)());
});

test("חוזה מול ReqAdvisory: compute מקבל את הניתוח, airspace.json (או null), ההגדרות ו-{rules09, nowMs}; כשל חישוב מאפס; carryAck מקבל את הרשימה הקודמת; pruneAck מנקה", () => {
  const seen = [];
  const stub = (over) => Object.assign({}, A, { compute: (...a) => { seen.push(a); return A.compute(...a); } }, over || {});
  const e = mkEnv({ airspace: true, A: stub() }); e.advCompute(false);
  const [res, air, c, opts] = seen[0];
  assert.equal(res, e.S.res); assert.equal(air, airData); assert.equal(c, e.S.cfg);
  assert.equal(opts.rules09, zones.rules09.rules, "rules09 (הציטוטים בדף הבדיקות) עובר"); assert.equal(opts.nowMs, PIN_MS, "nowMs = שעון הבלוק (בדיקת התיישנות); בבדיקה מוצמד");
  const noAir = mkEnv({ A: stub() }); seen.length = 0; noAir.advCompute(false); assert.equal(seen[0][1], null, "בלי airspace.json — null");
  const noZones = mkEnv({ airspace: true, A: stub() }); delete noZones.S.data.zones; seen.length = 0; noZones.advCompute(false); assert.equal(seen[0][3].rules09, undefined);
  // כשל חישוב אחרי הצלחה: המצב מתאפס (לא נשארות הודעות / אישורים של הניתוח הקודם)
  const f = mkEnv({ airspace: true }); f.advCompute(false); f.onAdvChange(target(f, ackable(f)[0].id, true)); assert.ok(f.S.adv.length && f.S.advKey);
  f.win.ReqAdvisory = Object.assign({}, A, { compute() { throw new Error("boom"); } }); f.advCompute(true);
  assert.deepEqual([f.S.adv, f.S.advAck, f.S.advKey], [[], {}, ""]);
  // carryAck: הרשימה הקודמת והחדשה והאישורים הקודמים; ואישור שחזר מהמודול עבור מזהה זר נגזם
  const calls = []; const g = mkEnv({ airspace: true, A: Object.assign({}, A, { carryAck(p, n, a) { calls.push([p, n, a]); return Object.assign({}, a, { ghost: true }); } }) });
  g.advCompute(false); const first = g.S.adv; g.S.advAck = { [ackable(g)[0].id]: true }; g.advCompute(true);
  assert.equal(calls.length, 1); assert.equal(calls[0][0], first); assert.equal(calls[0][1], g.S.adv); assert.deepEqual(calls[0][2], { [ackable(g)[0].id]: true });
  assert.deepEqual(Object.keys(g.S.advAck), [ackable(g)[0].id], "ghost נגזם (pruneAck)");
});

test("הדגל מתהפך אחרי החישוב (הגדרות נטענו מחדש / הדגל כבה): אין הודעות לדוח, לרשומה ולאסימון; הפאנל נעלם; תיבה שסומנה לא משנה גרסה", () => {
  const off = Object.assign({}, cfg, { features: Object.assign({}, cfg.features, { advisories: false }) });
  const e = mkEnv({ airspace: true }); e.advCompute(false); e.advRender();
  assert.ok(e.S.adv.length > 0 && e.advOpts().advisories && e.advTok());
  e.S.cfg = off;
  assert.deepEqual(e.advOpts(), {}); assert.equal(e.advTok(), "");
  const rev = e.S.rev; e.onAdvChange(target(e, ackable(e)[0].id, true)); assert.equal(e.S.rev, rev); assert.equal(e.log.clear, 0); assert.deepEqual(e.S.advAck, {});
  e.advRender(); assert.equal(e.box.hidden, true);
});

test("הפאנל מוסתר כשאין הודעות גם אם המודול מחזיר HTML לרשימה ריקה; ואירוע על מזהה זר מרנדר מחדש בכוח (תיבה שסומנה בדפדפן חוזרת לאמת) — בלי שינוי גרסה", () => {
  const junk = mkEnv({ airspace: true, A: Object.assign({}, A, { compute: () => [], html: () => '<section class="adv-panel">junk</section>', summary: () => ({ text: "x" }) }) });
  junk.advCompute(false); junk.advRender(); assert.equal(junk.box.hidden, true); assert.equal(junk.box.innerHTML, "");
  const e = mkEnv({ airspace: true }); e.advCompute(false); e.advRender(); const sets = e.box.sets;
  e.onAdvChange(target(e, "ghost-id", true)); assert.equal(e.box.sets, sets + 1, "רינדור בכוח"); assert.equal(e.S.rev, 0);
  // מודול שזורק בעדכון האישורים (pruneAck): לא זורק לדף, לא מקדם גרסה, והפאנל מצויר מחדש
  const t = mkEnv({ airspace: true }); t.advCompute(false); t.advRender(); const s2 = t.box.sets;
  t.win.ReqAdvisory = Object.assign({}, A, { pruneAck() { throw new Error("boom"); } });
  assert.doesNotThrow(() => t.onAdvChange(target(t, ackable(t)[0].id, true))); assert.equal(t.S.rev, 0); assert.equal(t.log.clear, 0); assert.ok(t.box.sets >= s2);
});

test("שכבות הגנה בהודעת התיבה: גם כשהמודול לא מנקה אישורים (pruneAck זהות) — מזהה שאינו ברשימה או שאינו תקין לא נכנס ולא מקדם גרסה", () => {
  const item = id => ({ id, kind: "height", level: "info", title: "t", text: "t", basis: [] });
  const leaky = Object.assign({}, A, { compute: () => [item("ok-1"), item('bad"id'), item("__proto__")], pruneAck: (l, a) => a, carryAck: (p, n, a) => a, html: () => "<section>x</section>", summary: () => ({ text: "" }) });
  const e = mkEnv({ airspace: true, A: leaky }); e.advCompute(false); e.advRender();
  for (const bad of ["ghost", 'bad"id', "__proto__"]) { e.onAdvChange(target(e, bad, true)); assert.deepEqual(Object.keys(e.S.advAck), [], bad); assert.equal(e.S.rev, 0, bad); assert.equal(e.log.clear, 0, bad); }
  assert.equal({}.polluted, undefined); assert.equal(Object.getPrototypeOf(e.S.advAck), Object.prototype);
  e.onAdvChange(target(e, "ok-1", true)); assert.deepEqual(Object.keys(e.S.advAck), ["ok-1"]); assert.equal(e.S.rev, 1);
});

/* =============== סיבוב F1: נגישות תיבות הסימון (שם ייחודי לכל תיבה) ויעד מגע של ״מקורות״ =============== */
test("נגישות: כל תיבת סימון בפאנל האמיתי (הבלוק מורץ) מקושרת ב-aria-labelledby לתווית הגלויה ולכותרת ההודעה שלה — שם ייחודי לכל תיבה; מזהים ייחודיים גם אחרי סימון ורינדורים חוזרים", () => {
  const e = mkEnv({ airspace: true, inp: { lat: 32.099128, lon: 34.816617, radius: 200, heightM: 130, vlos: true } });
  e.advCompute(false); e.advRender();
  const items = ackable(e), names = h => { const out = []; for (const m of h.matchAll(/<input type="checkbox" aria-labelledby="([^"]*)" data-adv="([^"]*)"/g)) out.push({ id: m[2], tokens: m[1].split(" ") }); return out; };
  const textOf = (h, id) => { const m = new RegExp('id="' + id + '">([^<]*)<').exec(h); return m ? m[1] : null; };
  assert.ok(items.length >= 5, "דוגמת ירקון בגובה 130: " + items.map(x => x.id));
  const check = () => {
    const h = e.box.innerHTML, bx = names(h), ids = [...h.matchAll(/ id="([^"]*)"/g)].map(m => m[1]);
    assert.deepEqual(bx.map(b => b.id), ackable(e).map(x => x.id), "תיבה לכל הודעה");
    assert.equal(new Set(ids.filter(i => i !== "advResp")).size, ids.filter(i => i !== "advResp").length, "אין id כפול בפאנל");
    const nm = bx.map((b, i) => { assert.equal(b.tokens.length, 2); assert.ok(b.tokens.every(t => /^[A-Za-z0-9_-]+$/.test(t) && ids.filter(x => x === t).length === 1), b.tokens.join(" ")); return textOf(h, b.tokens[0]) + " " + textOf(h, b.tokens[1]); });
    nm.forEach((n, i) => assert.equal(n, A.TEXT.checkbox + " " + C.esc(ackable(e)[i].title), "השם הנגיש = התווית הגלויה + כותרת ההודעה"));
    assert.equal(new Set(nm).size, nm.length, "שמות נגישים ייחודיים: " + nm.join(" | "));
    return ids;
  };
  const ids0 = check();
  const id = items[1].id; e.onAdvChange(target(e, id, true));
  assert.deepEqual(check(), ids0, "סימון: אותם מזהים (המיקוד וקישורי aria יציבים)");
  for (let i = 0; i < 3; i++) e.advRender(true);
  assert.deepEqual(check(), ids0, "רינדור חוזר מחליף את התוכן — לא מצטבר");
  assert.equal(e.box.sets >= 2 && (e.box.innerHTML.match(/<input type="checkbox"/g) || []).length, items.length, "בלי כפל תיבות אחרי רינדורים");
});
test("יעד מגע: ״מקורות״ (summary) — לפחות 40px תמיד ו-44px כשהמצביע גס (pointer:coarse), בלי 36px; ה-@media בתוך אותו סגנון שמוזרק פעם אחת", () => {
  const e = mkEnv({ airspace: true }); e.advCompute(false); e.advRender();
  const css = e.doc.head.kids.find(k => k.id === "advStyle").textContent;
  assert.ok(!css.includes("min-height:36px"), "בלי 36px");
  const base = /#advBox \.adv-src>summary\{min-height:(\d+)px;([^}]*)\}/.exec(css), coarse = /@media \(pointer:coarse\)\{#advBox \.adv-src>summary\{min-height:(\d+)px;([^}]*)\}\}/.exec(css);
  assert.ok(base && +base[1] >= 40 && /box-sizing:border-box/.test(base[2]), "בסיס: " + (base && base[0]));
  assert.ok(coarse && +coarse[1] >= 44 && +coarse[1] >= +base[1], "מצביע גס: " + (coarse && coarse[0]));
  assert.ok(css.indexOf(base[0]) < css.indexOf(coarse[0]), "ה-@media אחרי הכלל הבסיסי (אותה ספציפיות — האחרון קובע)");
  assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length, "סוגריים מאוזנים");
  assert.ok(/#advBox \.adv-ck\{min-height:44px/.test(css), "שורת התיבה נשארת 44px");
});

test("פריסה: ״פירוט״ סגור ותיבת הסימון באותה שורה (בלי ~35px ריקים בין שתי שורות של 44px); פירוט פתוח — שורה מלאה והתיבה מתחתיו; יעדי המגע נשארים", () => {
  const e = mkEnv({ airspace: true }); e.advCompute(false); e.advRender();
  const css = e.doc.head.kids.find(k => k.id === "advStyle").textContent;
  assert.ok(/#advBox \.adv-item\{display:flex;flex-wrap:wrap;/.test(css), "הפריט הוא flex עם שבירה (נשבר לשורה נפרדת כשאין מקום)");
  assert.ok(/#advBox \.adv-item>\*\{flex:0 0 100%;min-width:0\}/.test(css), "כל ילד — שורה מלאה כברירת מחדל (כותרת, טקסט)");
  assert.ok(/#advBox \.adv-item>details\.adv-src:not\(\[open\]\)\{flex:0 0 auto\}/.test(css), "״פירוט״ סגור — רוחב התוכן בלבד");
  assert.ok(/#advBox \.adv-item>details\.adv-src:not\(\[open\]\)~\.adv-ck\{[^}]*margin:0;margin-inline-start:auto\}/.test(css), "התיבה אחרי ״פירוט״ סגור: אותה שורה, בלי מרווח עליון, צמודה לקצה");
  assert.ok(css.indexOf("#advBox .adv-item>*{") < css.indexOf("#advBox .adv-item>details.adv-src:not([open]){"), "הכלל הספציפי אחרי הכללי");
  assert.ok(/#advBox \.adv-ck\{min-height:44px/.test(css) && /#advBox \.adv-src>summary\{min-height:40px/.test(css), "יעדי המגע לא הוקטנו");
  assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length, "סוגריים מאוזנים");
  const h = e.box.innerHTML, i = h.indexOf("</details>"); assert.ok(i > 0 && h.slice(i + 10, i + 10 + 40).startsWith('<label class="adv-ck">'), "במבנה: התיבה מיד אחרי ה-details (אחיו עוקב — הכלל ~ תופס)");
});
/* =============== P2: שורת ההקדמה למשפט האחריות; סדר הפריטים בפאנל החי; אישור בלחיצה =============== */
test("#advResp: שורת הקדמה קצרה (בלי id) מיד לפני המשפט; המשפט עצמו (#advResp) כלשונו, בלי אלמנטים נוספים בתוכו; אין שורה כשהכול סומן / אין הודעות", () => {
  const e = mkEnv({ airspace: true }); e.advCompute(false); e.advRender();
  const h = e.box.innerHTML, lead = '<p class="adv-resp-lead">' + C.esc(A.TEXT.respLead) + "</p>";
  assert.equal(A.TEXT.respLead, "אם לא תסמנו, ייכתב בבקשה:"); assert.ok(h.includes(lead + '<p class="adv-resp" id="advResp">' + C.esc(SENTENCE) + "</p>"), "שורת ההקדמה צמודה לפני המשפט");
  assert.equal(h.split("adv-resp-lead").length - 1, 1); assert.ok(h.endsWith("</p>") && h.indexOf("adv-panel") < h.indexOf("adv-resp-lead"));
  assert.ok(!/<p class="adv-resp-lead" id=/.test(h), "בלי id — לא מוסיף מזהה לפאנל (id כפול / בדיקות מזהים)");
  // הכול סומן: אין משפט ואין הקדמה
  for (const x of ackable(e)) e.onAdvChange(target(e, x.id, true)); assert.ok(!e.box.innerHTML.includes("advResp") && !e.box.innerHTML.includes("adv-resp-lead"), "הכול סומן — אין הקדמה");
  e.onAdvChange(target(e, ackable(e)[0].id, false)); assert.ok(e.box.innerHTML.includes("adv-resp-lead") && e.box.innerHTML.includes("advResp"), "סימון שבוטל — חוזרים הקדמה ומשפט");
  // מודול בלי TEXT.respLead (גרסה ישנה): הקבוע שבדף
  const old = mkEnv({ airspace: true, A: Object.assign({}, A, { TEXT: Object.assign({}, A.TEXT, { respLead: undefined }) }) }); old.advCompute(false); old.advRender();
  assert.ok(old.box.innerHTML.includes('<p class="adv-resp-lead">אם לא תסמנו, ייכתב בבקשה:</p>'), "ברירת מחדל");
  // משפט עוין מההגדרות: כטקסט בלבד, וההקדמה אינה מושפעת
  const evil = '<img src=x onerror=alert(1)>"&'; const ev = mkEnv({ airspace: true, cfg: Object.assign({}, cfg, { advisories: Object.assign({}, cfg.advisories || {}, { sentence: evil }) }) }); ev.advCompute(false); ev.advRender();
  assert.ok(ev.box.innerHTML.includes('id="advResp">' + C.esc(evil) + "</p>") && !ev.box.innerHTML.includes("<img"));
  const st = e.doc.head.kids.find(k => k.id === "advStyle").textContent; assert.ok(/#advBox \.adv-resp-lead\{[^}]*font-weight:600/.test(st) && /#advBox \.adv-resp\{margin:4px 0 0/.test(st), "עיצוב ההקדמה והמשפט");
});
test("הפאנל החי: בכל הודעה — כותרת, נוסח קצר, פירוט ואז תיבה; ״פירוט״ נשמר פתוח בין רינדורים; הנוסח המלא נמצא ב-details וב-Word / בדף הבדיקות כלשונו", () => {
  const e = mkEnv({ airspace: true }); e.advCompute(false); e.advRender();
  const lis = e.box.innerHTML.split("<li ").slice(1).map(x => "<li " + x.split("</li>")[0]);
  assert.equal(lis.length, ackable(e).length);
  lis.forEach((li, i) => { const x = ackable(e)[i]; assert.ok(li.indexOf("adv-title") < li.indexOf("adv-text") && li.indexOf("adv-text") < li.indexOf('<label class="adv-ck">'), x.id); if (x.short !== x.text) assert.ok(li.indexOf("<details") > li.indexOf("adv-text") && li.indexOf("<details") < li.indexOf('<label class="adv-ck">'), x.id); });
  // פירוט פתוח נשמר בין רינדורים (המצב לפי אינדקס)
  e.box.det.forEach((d, i) => { d.open = i === 0; }); e.advRender(true); assert.equal(e.box.det[0].open, true); assert.ok(e.box.det.slice(1).every(d => !d.open));
  // Word / דף הבדיקות: הנוסח המלא, לא הקצר
  const m = modelOf(e), unesc = t => t.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&amp;/g, "&"), cells = unesc(chkText(m)); for (const x of ackable(e).filter(x => x.short !== x.text)) assert.ok(cells.includes(x.text.slice(0, 50)), x.id + ": מלא בדף הבדיקות");
  assert.ok(!cells.includes("את השאר בדקו בעצמכם") || ackable(e).every(x => x.id !== "vlos-exempt"));
  assert.ok(!cells.includes("סומן אישור"), "הנוסח הישן הוסר");
  const ck = ackable(e)[0].id; e.onAdvChange(target(e, ck, true)); assert.ok(unesc(chkText(modelOf(e))).includes("המבקש סימן: ראיתי / קיבלתי אישור"), "הסימון נרשם בנוסח החדש");
});
