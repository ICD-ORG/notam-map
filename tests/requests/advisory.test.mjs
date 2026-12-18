/* ReqAdvisory — הודעות ותזכורות לידיעת המבקש בבדיקה הרגילה: כללי הגובה והקשר עין (גבולות מדויקים), ציטוטים מילוליים, מרחב אווירי (פגיעה / קרבה / שדה קרוב / רצפה AMSL / הבדיקה לא בוצעה),
   אישורים, בריחה (esc) של כל מחרוזת דינמית, מודל Word ודף הבדיקות (מסך = Word), דגל כבוי / מודול חסר => הפלט זהה לפני ההוספה, וההצהרה (DECLARATION) לא השתנתה.
   ADVISORY_RULES_JSON=<נתיב ל-rules.json של המחקר> מוסיף השוואת הציטוטים למקור (מדלג כשחסר).
   גרסה 2 (תיקוני הביקורת): ה״סיבה״ למרחב אווירי נגזרת משדות מובנים ולא מ-reasons[0]; days-note הוסר (הערת 5 מול 7 ימי עבודה פעם אחת בדף, ב-submissionHtml); air-note חדש; ציטוט שכבר בדף מוצג כהפניה לשורה.
   סיבוב 3 (בסוף הקובץ): air-near לא סותר את ההודעות האחיות (נקודות אמיתיות + רשת על airspace.json), תיאור 7(ג)–(ד) מדויק מול הנוסח המאומת, air-near מחוץ לקשר עין, בלי ״..״ (מילולי + פזז), התאמת מספר ב-0 / 1 / 2 / 3 / 11. */
import test from "node:test"; import assert from "node:assert/strict"; import { fileURLToPath } from "node:url";
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import { createRequire } from "node:module";
import { forceFlagsOn } from "../helpers/config.mjs";   // דגלי features דלוקים בעותק הבדיקה (בלי תלות בערכים שנשלחו; ראו helpers/config.mjs)
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", ".."), REQ = "members-k38p/requests/";
const C = require(path.join(ROOT, REQ, "js/core.js")), O = require(path.join(ROOT, REQ, "js/output.js")), D = require(path.join(ROOT, REQ, "js/docx.js")), A = require(path.join(ROOT, REQ, "js/advisory.js")), AS = require(path.join(ROOT, REQ, "js/airspace.js"));
const JSZip = require(path.join(ROOT, REQ, "vendor/jszip.min.js"));
const J = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const cfg = forceFlagsOn(J(REQ + "config.json")), exp = J(REQ + "selftest/expected.json"), zones = J("members-k38p/data/zones.json"); zones.rules09 = J("members-k38p/data/pmt-b09-rules.json");
const inpa = J("members-k38p/data/inpa-zones.json"), agri = J("members-k38p/data/agri-airstrips.json"), snap = J(REQ + "selftest/notam-data.snap.json"), airData = J("members-k38p/data/airspace.json");
const fixture = n => { const o = {}; for (const k of ["near", "far", "ext", "reverse"]) { const p = `${REQ}selftest/${n}/${k}.json`; if (fs.existsSync(path.join(ROOT, p))) o[k] = J(p); } return o; };
const mkData = fx => Object.assign({ zones, inpa, agri, notams: snap.notams, notamFetchedIso: snap.fetched_iso }, fixture(fx));
const now = new Date(exp.now), sha = s => crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);
const base = Object.assign({}, exp.input, { purpose: cfg.purposes[0], aircraft: [cfg.aircraft[0]], vlos: true, siteName: "בדיקה", requesterName: "בודק", requesterPhone: "050-0000000", requesterOrg: "חברת הבדיקה בע״מ", contacts: [{ name: "א", phone: "050-0000001" }, { name: "ב", phone: "050-0000002" }] });
const plain = h => String(h).replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const plainXml = xml => xml.replace(/<[^>]+>/g, "").replace(new RegExp("[" + String.fromCharCode(0x202a, 0x202c, 0x200f, 0x200e) + "]", "g"), "").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&apos;/g, "'");
const ids = l => l.map(x => x.id);

/* ---------- הציטוטים כלשונם (rules.json של המחקר; מועתקים כאן ללא שינוי — שינוי בנוסח במודול שובר את הבדיקה) ---------- */
const EXPECT = {
  R01: "גובה הטיסה של הכטב\"ם הקטן אינו עולה על 100 מטרים מעל פני השטח, אלא אם כן נקבע בפמ\"ת כי גובה הטיסה המרבי לגבי המקום שבו מתקיימת הטיסה הוא 60 מטרים, שאז לא יטיס אדם כטב\"ם קטן בגובה מעל פני השטח העולה על 60 מטרים; קביעה כאמור בפמ\"ת ושינויה טעונים את הסכמת מי שמפקד חיל האוויר הסמיכו לכך;",
  R06_2: "(2) גובה הטיסה של הטיסן לא עולה על 50 מטרים מעל פני השטח, אלא אם כן נקבע אחרת בפמ\"ת לגבי המרחב האווירי שבו הוא מבקש להפעיל את הטיסן כאמור;",
  R04: "לא יטיס אדם כטב\"ם קטן אלא אם כן, במשך כל הטיסה, המטיס-המפקד והמטיס, או, כאשר מערכת הכטב\"ם הקטן מופעלת בסיוע תצפיתן - התצפיתן, מקיימים קשר עין ישיר עם הכטב\"ם הקטן.",
  R12_a1: "לא יטיס אדם כטב\"ם קטן באחד מאלה: (1) באזור פיקוח, באזור פיקוח שדה או באזור שדה;",
  R12_b1: "(1) הטסת הכטב\"ם הקטן אושרה מראש בידי יחידת הנת\"א המתאימה או בידי מי שנקבע לכך בפמ\"ת",
  R14: "הפעלת כטב\"ם או טיסן בקשר עין אפשרית גם ללא סגירה אווירית והגשת תוכנית טיסה, ובלבד שהפעלת הכטב\"ם או טיסן מתבצעת: (1) בגובה שאינו עולה על 100 מטר מעל פני הקרקע; (2) באזורים שאינם אזורים אסורים/מוגבלים/מסוכנים אלא אם קיבל אישור מאחראי האזור האמור, כפי שנקבעו בפמ\"ת או בספר עזר מבצעי של מחזיק הרישיון; (3) במרחק הגדול מ-500 רגל מבסיס ענן; (4) בתנאי הראות אופקית העולים על שלושה קילומטרים; (5) מחוץ לתשתית תעופתית (נתיבים).",
  R15: "הטסת כטב\"ם מחוץ לקשר עין שלא באזורי כטב\"ם המוגדרים בפמ\"ת, וכן באזורים שמחוץ ל ATZ/CTR ובהטסת כטב\"ם בקשר עין כאשר ההטסה מעל גובה 330 רגל 100/מטר מעפ\"ש - מחייבת הגשת בקשה לסגירה אווירית למשרד נוטאם, 5 ימי עבודה מראש, כמוגדר בפרק א-11.",
  R19_trig: "פעילות כטב\"מ ומיני כטב\"מ מחוץ לאזורי טיסה מוגדרים"
};
const SENTENCE = "אני מאשר/ת את התקנון ואת ביצוע הטיסה באחריותי המלאה. כל המידע בהתאם לתקנות הטיס; בכל טעות — תקנות הטיס גוברות על כל החלטה של המערכת.";
const HOSTILE = "<img src=x onerror=alert(1)>\"'&amp;<script>alert(2)</script>";

/* ---------- מקורות נתונים לבדיקה ---------- */
const fakeRes = (h, vlos, extra) => Object.assign({ inp: { heightM: h, vlos, aircraft: [], lat: 32.1, lon: 34.8, radius: 200 }, R: 200, zones: { inside: [], near: [] }, airfields: [], workingDays: 3 }, extra || {});
const CLEAR = { ok: true, controlled: false, groundLevel: null, ctr: [], atz: [], tma: [], nearMargin: [], proxy: [], excluded: [], reasons: [], gaps: [], complete: true, source: "AIP בדיקה, AIRAC 0/00", marginM: 1000, proxyM: 9300 };
const hit = o => Object.assign({ id: "LL-CTR-TEST", type: "CTR", name: "CTR בדיקה", nameEn: "TEST CTR", floorFt: 0, ceilFt: 2500, ground: true, edgeM: 0 }, o);
const airCk = o => Object.assign({}, CLEAR, { controlled: true }, o);
const heightOnly = (h, vlos, c, extra) => A.compute(fakeRes(h, vlos, extra), null, c || cfg, { airCheck: CLEAR }).filter(x => x.kind === "height");   // בלי air-note (pageOnly) שנוסף לכל תוצאת מרחב אווירי תקינה
const airOnly = l => l.filter(x => x.kind === "airspace");
const airIds = l => ids(l).filter(i => i.startsWith("air-") && i !== "air-note");   // הודעות המרחב האווירי בלי שורת המקור (air-note)
const TMZ_LINE = "קו ה-Mode-S / TMZ: מרחב TMZ חל על מכ״מ משני — אינו מרחב מבוקר";   // reasons[0] של ReqAirspace (תמיד שורת ה-TMZ); אסור שתופיע כ״סיבה״
const norm = s => String(s).replace(/\s+/g, " ").trim();
const R09 = zones.rules09.rules, R09T = id => norm(R09.find(r => r.id === id).text);
const RJ = (() => { const p = process.env.ADVISORY_RULES_JSON; try { return p && fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")).rules : null; } catch (e) { return null; } })();   // rules.json של המחקר (אם הוגדר)
// כל ציטוט בפלט הוא מילולי: אחד מ-EXPECT, או נוסח כלל ב-09 מהקובץ שבדף (ואז b.rule מציין איזה), ואם יש rules.json — גם תת-מחרוזת שלו
const ALLOWED_Q = new Set(Object.values(EXPECT).map(norm).concat(R09.map(r => norm(r.text))));
const checkQuotes = (list, label) => { for (const x of list) for (const b of x.basis) if (b.quote) {
  assert.ok(ALLOWED_Q.has(norm(b.quote)), (label || "") + x.id + ": ציטוט שאינו מילולי: " + b.quote.slice(0, 60));
  if (b.rule) assert.equal(norm(b.quote), R09T(b.rule), x.id + ": rule=" + b.rule);
  else if (RJ) assert.ok(RJ.some(r => norm(r.quote_he || "").includes(norm(b.quote))), x.id + ": הציטוט אינו ב-rules.json: " + b.quote.slice(0, 60)); } };
const withAir = (ar, res, opts) => A.compute(res || fakeRes(80, true), null, cfg, Object.assign({ airCheck: ar }, opts || {}));
const byId = (l, id) => l.find(x => x.id === id);
const realRes = (fx, over) => { const data = mkData(fx); return { data, res: C.analyze(Object.assign({}, base, over || {}), data, cfg, now) }; };

/* =============== כללי גובה וקשר עין: גבולות מדויקים =============== */
const expectHeight = (h, vlos) => { const e = []; if (!vlos || h > 100) e.push("notam-req"); if (vlos && !(h > 100)) e.push("vlos-exempt"); if (h > 100) e.push("h-100"); if (h > 50) e.push("h-50"); return e; };
test("גובה / קשר עין: הרכב ההודעות בכל גבול — 50 / 50.01, 100 / 100.01, קשר עין מול מחוץ לקשר עין", () => {
  const heights = [1, 20, 49.99, 50, 50.01, 60, 99.99, 100, 100.0001, 100.004, 100.01, 101, 150, 400, 5000];
  for (const vlos of [true, false]) for (const h of heights) assert.deepEqual(ids(heightOnly(h, vlos)), expectHeight(h, vlos), `h=${h} vlos=${vlos}`);
  // הערכים המפורשים (לא רק הנוסחה): 100 מ׳ בדיוק בקשר עין = פטור 7(ה) ואין תקרה; 100.01 = בקשה לסגירה + תקרה
  assert.deepEqual(ids(heightOnly(100, true)), ["vlos-exempt", "h-50"]); assert.deepEqual(ids(heightOnly(100.01, true)), ["notam-req", "h-100", "h-50"]);
  assert.deepEqual(ids(heightOnly(50, true)), ["vlos-exempt"]); assert.deepEqual(ids(heightOnly(50.01, true)), ["vlos-exempt", "h-50"]);
  assert.deepEqual(ids(heightOnly(40, false)), ["notam-req"]); assert.deepEqual(ids(heightOnly(100, false)), ["notam-req", "h-50"]);
  for (const vlos of [true, false]) for (const h of [1, 60, 120]) assert.ok(!ids(A.compute(fakeRes(h, vlos), null, cfg, { airCheck: CLEAR })).includes("days-note"), "days-note הוסר: הערת 5 מול 7 ימי עבודה מופיעה פעם אחת בדף (submissionHtml)");
});
test("גובה: 100.004 מוצג כ-100.004 (לא ״100״ שמעל התקרה) וה-vlos שלא הוגדר נחשב מחוץ לקשר עין (שמרני)", () => {
  assert.ok(byId(heightOnly(100.004, true), "h-100").text.includes("100.004 מ׳")); assert.ok(byId(heightOnly(100.004, true), "notam-req").text.includes("100.004 מ׳ עולה על 100 מ׳"));
  assert.ok(byId(heightOnly(120, true), "notam-req").text.includes("120 מ׳"));
  for (const v of [undefined, null, 0, false, ""]) assert.deepEqual(ids(heightOnly(60, v)), ["notam-req", "h-50"], "vlos=" + String(v));
  assert.ok(byId(heightOnly(60, false), "notam-req").text.includes("ללא קשר עין")); assert.ok(!byId(heightOnly(120, true), "notam-req").text.includes("ללא קשר עין"));
});
test("גובה לא תקין: אין הודעות גובה ואין חריגה (NaN, שלילי, אפס, מחרוזת, Infinity, חסר)", () => {
  for (const h of [NaN, -5, 0, "abc", Infinity, -Infinity, undefined, null, {}, []]) { let l; assert.doesNotThrow(() => { l = heightOnly(h, true); }); assert.deepEqual(l, [], "h=" + String(h)); }
  assert.deepEqual(ids(heightOnly("75", true)), ["vlos-exempt", "h-50"], "מחרוזת מספרית מומרת");
});
test("רמות ומבנה: notam-req / h-100 = notice; vlos-exempt / h-50 / h-mass = info; אין days-note; air-note = info ו-pageOnly בנתונים טריים; ack = undefined; כל המזהים חוקיים", () => {
  const l = heightOnly(120, false); const lv = Object.fromEntries(l.map(x => [x.id, x.level]));
  assert.deepEqual(lv, { "notam-req": "notice", "h-100": "notice", "h-50": "info" });
  assert.ok(l.every(x => !("pageOnly" in x)), "הודעות הגובה ניתנות לאישור (אין pageOnly)");
  const all = A.compute(fakeRes(120, false), null, cfg, { airCheck: CLEAR }), note = byId(all, "air-note"); assert.ok(note && note.level === "info" && note.pageOnly === true && note.kind === "airspace");
  for (const x of all) { assert.ok(x.kind === "height" || x.id === "air-note"); assert.ok("ack" in x && x.ack === undefined); assert.match(x.id, /^[A-Za-z0-9_.:-]{1,40}$/); assert.ok(x.title && x.text && Array.isArray(x.basis) && x.basis.length); assert.deepEqual(Object.keys(x).sort(), ["ack", "basis", "id", "kind", "level", "pageOnly", "short", "text", "title"].filter(k => k !== "pageOnly" || x.pageOnly)); }
  assert.equal(byId(heightOnly(60, true), "vlos-exempt").level, "info");
});
test("ציטוטים מילוליים: כל הודעת גובה נושאת את הציטוט המדויק מהמקור, בסעיף הנכון — ובלי ציטוט שהוסק (תקנות 37–43, 36(ב), 7 ימי עבודה)", () => {
  const l = heightOnly(120, false), q = (id, sec) => { const b = byId(l, id).basis.find(x => x.section === sec); assert.ok(b, id + " / " + sec); return b.quote; };
  assert.equal(q("notam-req", "סעיף 7(ח)"), EXPECT.R15); assert.equal(q("notam-req", "תקנה 27"), EXPECT.R04); assert.equal(q("h-100", "תקנה 35(א)(2)"), EXPECT.R01); assert.equal(q("h-50", "תקנה 35(2)"), EXPECT.R06_2);
  assert.deepEqual(byId(l, "notam-req").basis.map(b => b.section), ["סעיף 7(ח)", "תקנה 27"]); assert.deepEqual(byId(l, "h-100").basis.map(b => b.section), ["תקנה 35(א)(2)"], "h-100: התקרה בלבד");
  assert.deepEqual(byId(l, "h-50").basis.map(b => b.section), ["תקנה 35(2)"], "h-50: בלי תקנה 36(ב)"); assert.deepEqual(byId(heightOnly(120, true), "notam-req").basis.map(b => b.section), ["סעיף 7(ח)"], "בקשר עין אין תקנה 27");
  const vx = byId(heightOnly(80, true), "vlos-exempt"); assert.equal(vx.basis[0].quote, EXPECT.R14); assert.equal(vx.basis[0].section, "סעיף 7(ה)"); assert.deepEqual(vx.basis.map(b => b.section), ["סעיף 7(ה)", "סעיף 3.ד.4"]);
  assert.equal(vx.basis[1].quote, undefined, "א-11 3.ד.4: הפניה; קטע הטריגר מצוטט בגוף הטקסט"); assert.ok(vx.text.includes("״" + EXPECT.R19_trig + "״"));
  // מסמך ומהדורה מזוהים (לא ״מקור״ סתמי)
  assert.match(byId(l, "notam-req").basis[0].doc, /ב-09/); assert.match(byId(l, "notam-req").basis[0].edition, /1\/26/); assert.match(byId(l, "notam-req").basis[1].doc, /11408/); assert.match(vx.basis[1].doc, /א-11/); assert.match(byId(l, "h-100").basis[0].doc, /11408/); assert.match(byId(l, "h-50").basis[0].doc, /11409/);
  const dump = JSON.stringify(A.compute(fakeRes(120, false), null, cfg, { airCheck: CLEAR })); assert.ok(!dump.includes("7 ימי עבודה") && !dump.includes("36(ב)") && !/37[–-]43/.test(dump), "אין ציטוט 36(ב) / 7 ימי עבודה / תקנות 37–43 בהודעות");
  // כל ציטוט בפלט הוא אחד המאומתים (אין נוסח משפטי שהומצא), עם ובלי rules09
  const rich = [heightOnly(120, false), heightOnly(80, true), withAir(airCk({ ctr: [hit()], proxy: [{ name: "x", icao: "LLXX", edgeM: 100 }], tma: [hit({ id: "T", type: "TMA", ground: true })], nearMargin: [hit({ id: "N", edgeM: 200 })] }), fakeRes(80, true)), withAir(airCk({ ctr: [hit()] }), fakeRes(120, false), { rules09: R09 }), withAir(airCk({ tma: [hit({ id: "T", type: "TMA", ground: true })] }), fakeRes(120, true), { rules09: R09 })];
  for (const x of rich) checkQuotes(x);
});
test("ציטוטים מול rules.json של המחקר (מדלג כשחסר ADVISORY_RULES_JSON)", t => {
  const p = process.env.ADVISORY_RULES_JSON; if (!p || !fs.existsSync(p)) return t.skip("ADVISORY_RULES_JSON לא הוגדר");
  const R = Object.fromEntries(JSON.parse(fs.readFileSync(p, "utf8")).rules.map(x => [x.id, x.quote_he])), map = { R01: "R01", R04: "R04", R06_2: "R06", R12_a1: "R12", R12_b1: "R12", R14: "R14", R15: "R15", R19_trig: "R19" };
  for (const [k, rid] of Object.entries(map)) assert.ok(R[rid] && R[rid].includes(EXPECT[k]), k);
  for (const k of ["R01", "R04", "R14", "R15"]) assert.equal(R[map[k]], EXPECT[k], k + " הציטוט המלא");
  // ומה ש-compute מוציא בפועל (בלי rules09 — כל הציטוטים מ-rules.json; עם rules09 — ה-b.rule מהקובץ שבדף)
  for (const l of [heightOnly(120, false), heightOnly(80, true), withAir(airCk({ ctr: [hit()], nearMargin: [hit({ id: "N", edgeM: 200 })], proxy: [{ name: "x", icao: "LLXX", edgeM: 100 }] }))]) for (const x of l) for (const b of x.basis) if (b.quote) assert.ok(Object.values(R).some(r => norm(r).includes(norm(b.quote))), x.id + " / " + b.section);
  assert.ok(R.R12.includes("(1) באזור פיקוח") && !/\b37\b/.test(EXPECT.R01 + EXPECT.R04), "R12 תומך ב-34(א)(1)");
});
test("ציטוט 7(ה) תואם בתוכן לקובץ הפמ״ת שבמאגר (תמלול שונה בסימני פיסוק בלבד): אותם חמישה תנאים", () => {
  const r = zones.rules09.rules.find(x => x.id === "7ה").text, k = ["100 מטר מעל פני הקרקע", "אזורים אסורים/מוגבלים/מסוכנים", "500 רגל מבסיס ענן", "שלושה קילומטרים", "תשתית תעופתית"];
  for (const s of k) { assert.ok(r.includes(s), "repo: " + s); assert.ok(EXPECT.R14.includes(s), "quote: " + s); }
  const r8 = zones.rules09.rules.find(x => x.id === "7ח").text; for (const s of ["5 ימי עבודה מראש", "בקשה לסגירה אווירית למשרד נוטאם", "330 רגל", "פרק א-11"]) { assert.ok(r8.includes(s), "repo 7ח: " + s); assert.ok(EXPECT.R15.includes(s), "quote 7ח: " + s); }
});
test("תוכן ההודעות: 7(ה) — כותרת ניטרלית, התנאים פעם אחת (בציטוט), משפט אחד על א-11 ומשפט על 50 מול 100; 7(ח) + תקנה 27; h-100 תקרה בלבד; קשר אחד בין תקרה ל-7(ח); בלי שאלות למטיס", () => {
  const l = heightOnly(120, false), vx = byId(heightOnly(80, true), "vlos-exempt"), v = vx.text;
  // 7(ה): כותרת ניטרלית (בלי קביעה שאין צורך בסגירה); התנאים מופיעים רק בציטוט (פעם אחת), לא מועתקים לטקסט
  assert.ok(vx.title.includes("7(ה)") && !/ללא סגירה|פטור|אין צורך|אפשרי/.test(vx.title), vx.title);
  for (const x of ["500 רגל", "שלושה קילומטרים", "תשתית תעופתית", "אזורים אסורים/מוגבלים/מסוכנים"]) { assert.ok(!v.includes(x), "התנאי לא בטקסט: " + x); assert.ok(vx.basis[0].quote.includes(x), "התנאי בציטוט: " + x); }
  assert.ok(v.includes("רק אם כל התנאים שבנוסח מתקיימים") && v.includes("שאר התנאים שבנוסח אינם נבדקים") && v.includes("ההחלטה היא של המבקש"));
  assert.equal((v.match(/3\.ד\.4/g) || []).length, 1, "משפט אחד על א-11"); assert.ok(v.includes("מונה בין הפעילויות הדורשות בקשה למשרד נוטאם ״" + EXPECT.R19_trig + "״") && v.includes("המערכת אינה מכריעה"));
  // 50 מול 100 — משפט אחד, רק מעל 50 מ׳
  assert.ok(v.includes("תקנה 35(2) לתקנות הטיסן קובעת 50 מ׳") && v.includes("100 מ׳")); for (const h of [20, 50]) assert.ok(!byId(heightOnly(h, true), "vlos-exempt").text.includes("35(2)"), "h=" + h);
  assert.ok(byId(heightOnly(50.01, true), "vlos-exempt").text.includes("35(2)"));
  // 7(ח) (מחוץ לקשר עין / מעל 100): הניסוח ״מצב שאליו מתייחס״ — לא קביעה שהסעיף חל; 5 ימי עבודה רק בציטוט; תקנה 27 רק מחוץ לקשר עין
  const n = byId(l, "notam-req"); for (const x of ["זהו מצב שאליו מתייחס פמ״ת ב-09 סעיף 7(ח)", "נוטאם", "אינה מכריעה אם הוא חל", "תקנה 27", "קשר עין ישיר"]) assert.ok(n.text.includes(x), "7(ח): " + x);
  assert.ok(!/נדרשת|נדרש |חייב|חובה|אסור/.test(n.text), "ניסוח לא חזק מהמקור: " + n.text);
  assert.ok(!n.text.includes("5 ימי עבודה") && n.basis[0].quote.includes("5 ימי עבודה מראש") && n.basis[0].quote.includes("330 רגל"), "5 ימי עבודה: בציטוט בלבד");
  assert.ok(!byId(heightOnly(120, true), "notam-req").text.includes("תקנה 27") && !byId(heightOnly(120, true), "notam-req").text.includes("ללא קשר עין"));
  // h-100: התקרה בלבד, בלי תקנות 37–43 ובלי ״הטסה אינה נעשית״; קשר אחד תקרה ↔ 7(ח) (לא כפול ב-notam-req)
  const h1 = byId(l, "h-100"); assert.ok(h1.text.includes("תזכורת בלבד") && h1.text.includes("60 מ׳") && h1.text.includes("תקנה 35(א)(2)") && h1.text.includes("סעיף 7(ח)"));
  assert.ok(!/37|43|הרשאה להפעלה מיוחדת|אינה נעשית/.test(h1.text), h1.text);
  for (const vlos of [true, false]) assert.equal(heightOnly(120, vlos).map(x => x.text).join(" ").split("מקורות נפרדים").length - 1, 1, "משפט הקשר בין התקרה ל-7(ח) פעם אחת, vlos=" + vlos);
  assert.ok(byId(l, "h-50").text.includes("תזכורת בלבד") && byId(l, "h-50").text.includes("פנאי") && !byId(l, "h-50").text.includes("36"));
  // בלי שאלות למטיס
  for (const x of l.concat(heightOnly(80, true))) assert.ok(!/\?|האם |נא לציין|בחר/.test(x.text), "אין שאלה: " + x.id);
});
test("תקרה ו-7(ח) מעל 100 מ׳ בקשר עין ומחוץ לקשר עין: שתי ההודעות עקביות; ב-b09 הסגירה חופפת מופיע משפט האזור רק מחוץ לקשר עין (אין ״ללא קשר עין״ כשיש קשר עין)", () => {
  const z = (src, label) => ({ src, label, kind: "x" }), zones2 = { zones: { inside: [z("b09", "אזור כטב״ם א")], near: [] } };
  const vl = heightOnly(130, true, null, zones2), nv = heightOnly(130, false, null, zones2);
  assert.deepEqual(ids(vl), ["notam-req", "h-100", "h-50"]); assert.deepEqual(ids(nv), ["notam-req", "h-100", "h-50"]);
  assert.ok(!byId(vl, "notam-req").text.includes("אזור כטב״ם א"), "בקשר עין: משפט אזור ב-09 לא מופיע (ההגנה !vlos)"); assert.ok(byId(nv, "notam-req").text.includes("אזור כטב״ם א") && byId(nv, "notam-req").text.includes("אינה מכריעה אם הוא חל"));
  assert.ok(!byId(vl, "notam-req").text.includes("הבקשה מציינת: ללא קשר עין")); assert.ok(byId(vl, "notam-req").text.includes("130 מ׳ עולה על 100 מ׳") && byId(nv, "notam-req").text.includes("130 מ׳ עולה על 100 מ׳") && byId(nv, "notam-req").text.includes("ללא קשר עין"));
  assert.equal(byId(vl, "h-100").text, byId(nv, "h-100").text, "h-100 זהה: התקרה אינה תלויה בקשר עין");
});
/* ===== 7(ה) × מרחב אווירי (סיבוב 2): משפט המרחב בהודעת vlos-exempt לעולם לא חזק מההודעה האחות ולא סותר אותה ===== */
const V_DEF = "חלים בנפרד סעיפים 7(ג)–(ד)", V_HEDGE = "לא נקבע שהאזור בתחום CTR / ATZ. ", V_HEDGE_END = ". המערכת אינה מכריעה אם הם חלים על בקשה זו.", V_UNK = "לא ידוע אם האזור בתחום CTR / ATZ. ", V_UNK_END = ". לא ידוע אם הם חלים על בקשה זו.";
// מה ש-7(ג) ו-7(ד) אומרים (סיבוב 3): 7(ג) אינו מתייחס רק ל-CTR / ATZ — גם לתחום אווירי של אזור מסוכן, אסור או מוגבל; 7(ד) — הטסה בקשר עין ב-CTR / ATZ
const D73 = "סעיף 7(ג) קובע בין השאר כי CTR, ATZ ותחום אווירי של אזור מסוכן, אסור, או מוגבל יחשבו כסגירה אווירית, וסעיף 7(ד) עוסק בהטסה בקשר עין בתחום CTR / ATZ";
const tmaHit = o => hit(Object.assign({ id: "T", type: "TMA", name: "TMA בדיקה" }, o));
const SIB_HEDGE = { "air-near": "אין בכך קביעה שנדרש אישור", "air-proxy": "לא גבול רשמי ולא קביעה שהאזור במרחב מבוקר", "air-controlled": "המערכת אינה מכריעה איזה סעיף חל על מרחב מסוג זה" };   // הסייג שבהודעה האחות (air-near: רק כשאין חפיפה עם מרחב מבוקר — ראו NEAR_NEUTRAL)
const NEAR_NEUTRAL = "גם בסמוך לאזור, במרווח הבטיחות (1.0 ק״מ), ";   // air-near כשיש חפיפה עם מרחב מבוקר (פגיעה / AMSL אופקי): רשימה ניטרלית — בלי ״אינו חופף״ ובלי ״אין בכך קביעה״
const px1 = { name: "שדה", icao: "LLXX", edgeM: 100 };
// [שם, בדיקת המרחב, הצפוי בהודעת 7(ה): def = ״חלים״ + בסיס 7(ג); hedge = ״אינה מכריעה״; none = אין משפט; unk = ״לא בוצעה / לא הכריעה״, מזהי הודעות המרחב]
const AIR_MATRIX = [
  ["CTR", airCk({ ctr: [hit()] }), "def", ["air-controlled"]], ["ATZ", airCk({ atz: [hit({ type: "ATZ", id: "A" })] }), "def", ["air-controlled"]],
  ["CTR + TMA", airCk({ ctr: [hit()], tma: [tmaHit()] }), "def", ["air-controlled"]], ["CTR + קרבה + שדה", airCk({ ctr: [hit()], nearMargin: [hit({ id: "N", name: "CTR סמוך", edgeM: 300 })], proxy: [px1] }), "def", ["air-controlled", "air-near", "air-proxy"]],
  ["TMA בלבד", airCk({ tma: [tmaHit()] }), "hedge", ["air-controlled"]], ["CTA בלבד", airCk({ tma: [tmaHit({ type: "CTA", name: "CTA בדיקה" })] }), "hedge", ["air-controlled"]],
  ["TMA ללא ground (= קרקע)", airCk({ tma: [(() => { const u = tmaHit(); delete u.ground; return u; })()] }), "hedge", ["air-controlled"]],
  ["קרבה לגבול (air-near)", airCk({ nearMargin: [hit({ edgeM: 300 })] }), "hedge", ["air-near"]], ["שדה קרוב (air-proxy)", airCk({ proxy: [px1] }), "hedge", ["air-proxy"]],
  ["TMA + קרבה + שדה", airCk({ tma: [tmaHit()], nearMargin: [hit({ id: "N", name: "CTR סמוך", edgeM: 300 })], proxy: [px1] }), "hedge", ["air-controlled", "air-near", "air-proxy"]],
  ["קרבה + שדה", airCk({ nearMargin: [hit({ edgeM: 300 })], proxy: [px1] }), "hedge", ["air-near", "air-proxy"]],
  ["TMA על הקרקע + AMSL", airCk({ tma: [tmaHit(), tmaHit({ id: "T2", ground: false, floorFt: 2000 })] }), "hedge", ["air-controlled", "air-amsl"]],
  ["AMSL בלבד (חפיפה)", airCk({ tma: [tmaHit({ ground: false, floorFt: 2000 })] }), "none", ["air-amsl"]], ["AMSL בלבד (קרבה)", airCk({ nearMargin: [tmaHit({ ground: false, edgeM: 300 })] }), "none", ["air-amsl"]],
  ["נקי", CLEAR, "none", []],
  ["לא הכריע (controlled null)", airCk({ controlled: null, covered: true, gaps: ["רשימת השדות מכסה 3.0 ק״מ מציר האזור"] }), "undecided", ["air-unavailable"]],
  ["סומן מרחב אך אין פריט", airCk({}), "undecided", ["air-unavailable"]],
  ["הבדיקה לא בוצעה (ok:false)", { ok: false, message: "הנתונים חסרים" }, "notDone", ["air-unavailable"]]
];
test("7(ה) × כל סוג הודעת מרחב אווירי: ״חלים״ רק בפגיעה ב-CTR / ATZ על הקרקע; TMA/CTA / קרבה / שדה קרוב — ״לא נקבע … אינה מכריעה״ + תיאור שלם של 7(ג) ו-7(ד) (כולל אזור מסוכן, אסור או מוגבל) ובסיס 7(ג)+7(ד); לא בוצעה / לא הכריעה — אותו ניסוח כמו כותרת air-unavailable + אותו תיאור; AMSL / נקי — אין משפט; אין סתירה להודעה האחות", () => {
  const strip = v => v.replace(/אזור אסור\/מוגבל\/מסוכן/g, "").replace(/אזור מסוכן, אסור, או מוגבל/g, "");   // שמות הסוגים (לא קביעה) — לפני חיפוש ניסוח של חובה
  for (const o of [{}, { rules09: R09 }]) for (const [name, ar, exp, airExpect] of AIR_MATRIX) {
    const l = withAir(ar, fakeRes(80, true), o), vx = byId(l, "vlos-exempt"), v = vx.text, lbl = name + (o.rules09 ? " (rules09)" : ""), secs = vx.basis.map(b => b.section), b3 = vx.basis.find(b => b.section === "סעיף 7(ג)"), b4 = vx.basis.find(b => b.section === "סעיף 7(ד)");
    assert.deepEqual(airIds(l), airExpect, lbl); checkQuotes(l, lbl + ": "); assert.ok(v.length <= 1400 && !v.endsWith("…"), lbl + ": הטקסט לא נחתך (" + v.length + ")");
    if (exp === "def") {
      assert.ok(v.includes("האזור בתחום CTR / ATZ (ראו ההודעה למעלה): " + V_DEF + "; בנוסח 7(ד) הדרישה לאישור אינה מותנית בגובה הטיסה.") && !v.includes(V_HEDGE) && !v.includes(V_UNK) && !v.includes(D73), lbl); assert.deepEqual(secs, ["סעיף 7(ה)", "סעיף 7(ג)", "סעיף 3.ד.4"], lbl + ": בסיס 7(ג) (7(ד) מצוטט בהודעה האחות)");
      const sib = byId(l, "air-controlled").text; assert.ok(/^האזור בתחום (CTR|ATZ)/.test(sib) && sib.includes("7(ד) נדרש אישור"), lbl + ": ההודעה האחות קובעת פגיעה ב-CTR / ATZ: " + sib);
    } else if (exp === "none") {
      assert.ok(!v.includes("7(ג)") && !v.includes(V_HEDGE) && !v.includes(V_UNK) && !v.includes(D73) && !v.includes("חלים בנפרד"), lbl + ": אין משפט מרחב: " + v); assert.deepEqual(secs, ["סעיף 7(ה)", "סעיף 3.ד.4"], lbl + ": אין בסיס 7(ג) / 7(ד)");
    } else {
      // לא נקבע / לא ידוע: אין ״חלים״ ואין קביעת חובה; אבל כן תיאור מלא של 7(ג) (כולל אזור מסוכן, אסור או מוגבל — לא רק CTR / ATZ) ושל 7(ד), ובבסיס שני הסעיפים כנוסחם
      assert.ok(!v.includes(V_DEF) && !v.includes("חלים בנפרד") && !/נדרש אישור|טעונה אישור|חלים בנפרד|אסור/.test(strip(v)), lbl + ": בלי קביעה: " + v);
      assert.ok(v.includes(D73) && !v.includes("מתייחסים לתחום CTR / ATZ") && !v.includes("(CTR / ATZ)."), lbl + ": 7(ג)–(ד) לא מתוארים כעוסקים רק ב-CTR / ATZ: " + v);
      assert.deepEqual(secs, ["סעיף 7(ה)", "סעיף 7(ג)", "סעיף 7(ד)", "סעיף 3.ד.4"], lbl);
      for (const [b, id] of [[b3, "7ג"], [b4, "7ד"]]) { if (o.rules09) { assert.equal(b.quote, R09T(id), lbl + " " + id); assert.equal(b.rule, id); } else { assert.equal(b.quote, undefined, lbl + ": בלי rules09 — הפניה בלבד"); assert.ok(!("rule" in b)); } }
      if (exp === "hedge") {
        assert.ok(v.includes(V_HEDGE + D73 + V_HEDGE_END) && !v.includes(V_UNK), lbl + ": " + v);
        for (const id of airExpect) if (SIB_HEDGE[id] && !(id === "air-controlled" && ar.ctr.length) && !(id === "air-near" && (ar.tma.length || ar.ctr.length))) assert.ok(byId(l, id).text.includes(SIB_HEDGE[id]), lbl + ": סייג בהודעה האחות " + id);   // ההודעה האחות מסויגת באותה מידה
        if (airExpect.includes("air-near") && (ar.tma.length || ar.ctr.length)) { const nt = byId(l, "air-near").text; assert.ok(nt.startsWith(NEAR_NEUTRAL) && !/אינו חופף|אין בכך קביעה|נדרש אישור|טעונה אישור/.test(nt), lbl + ": air-near ניטרלי כשיש פגיעה: " + nt); }
      } else {
        const sib = byId(l, "air-unavailable"), verb = exp === "undecided" ? "לא הכריעה" : "לא בוצעה", other = exp === "undecided" ? "לא בוצעה" : "לא הכריעה";
        assert.ok(sib.title.endsWith(verb), lbl + ": " + sib.title); assert.ok(v.includes(sib.title + " (ראו ההודעה למעלה): " + V_UNK + D73 + V_UNK_END), lbl + ": ניסוח מיושר לכותרת האחות: " + v); assert.ok(!v.includes(other) && !v.includes(V_HEDGE), lbl);
      }
    }
  }
  // 7(ג) בבסיס עם rules09: הנוסח המאומת (לא רק הפניה); בפגיעה ב-CTR / ATZ — 7(ג) בלבד
  const l7 = withAir(airCk({ ctr: [hit()] }), null, { rules09: R09 }), b3 = byId(l7, "vlos-exempt").basis.find(b => b.section === "סעיף 7(ג)"); assert.equal(b3.quote, R09T("7ג")); assert.equal(b3.rule, "7ג");
  assert.equal(byId(withAir(airCk({ ctr: [hit()] })), "vlos-exempt").basis.find(b => b.section === "סעיף 7(ג)").quote, undefined, "בלי rules09: הפניה בלבד");
  // מחוץ לקשר עין / מעל 100 מ׳: אין הודעת 7(ה) כלל ולכן אין משפט 7(ג)–(ד)
  for (const [, ar] of AIR_MATRIX) for (const [h, vl] of [[80, false], [120, true]]) assert.equal(byId(withAir(ar, fakeRes(h, vl)), "vlos-exempt"), undefined);
});
test("7(ה) × מרחב אווירי — נקודות אמיתיות (ReqAirspace + data/airspace.json): פגיעה ב-CTR = ״חלים״; TMA / קרבה / שדה קרוב (מטולה, אילת, ירקון–TMA) = ״אינה מכריעה״; AMSL / נקי = אין; מחוץ לכיסוי = ״לא בוצעה״; רשימת שדות חסרה = ״לא הכריעה״", () => {
  const scen = [["metula", 33.279, 35.578, 100, "hedge", "air-proxy"], ["yarkon", 29.460, 34.895, 200, "hedge", "air-near"], ["yarkon", 32.085, 34.990, 100, "hedge", "air-controlled"], ["yarkon", 32.0991, 34.8166, 200, "def", "air-controlled"],
    ["yarkon", 31.3158, 35.3926, 200, "def", "air-controlled"], ["yarkon", 31.700, 35.460, 200, "none", "air-amsl"], ["yarkon", 32.85, 35.45, 200, "none", null], ["yarkon", 10, 10, 200, "notDone", "air-unavailable"]];
  for (const [fx, lat, lon, R, exp, id] of scen) {
    const { res } = realRes(fx, { lat, lon, radius: R, heightM: 60, vlos: true }), l = A.compute(res, airData, cfg, { rules09: R09, nowMs: now.getTime() }), vx = byId(l, "vlos-exempt"), v = vx.text, lbl = fx + " " + lat + "," + lon;
    if (id) assert.ok(byId(l, id), lbl + ": " + ids(l).join()); else assert.deepEqual(airIds(l), [], lbl);
    if (exp === "def") assert.ok(v.includes(V_DEF) && vx.basis.some(b => b.section === "סעיף 7(ג)") && /^האזור בתחום (CTR|ATZ)/.test(byId(l, "air-controlled").text), lbl);
    else if (exp === "hedge") assert.ok(v.includes(V_HEDGE + D73 + V_HEDGE_END) && !v.includes(V_DEF) && vx.basis.some(b => b.section === "סעיף 7(ג)" && b.quote === R09T("7ג")) && vx.basis.some(b => b.section === "סעיף 7(ד)" && b.quote === R09T("7ד")), lbl + ": " + v);
    else if (exp === "none") assert.ok(!v.includes("7(ג)") && !v.includes(V_HEDGE) && !v.includes(V_UNK) && !vx.basis.some(b => /7\(ג\)|7\(ד\)/.test(b.section)), lbl);
    else assert.ok(v.includes("בדיקת מרחב אווירי מבוקר לא בוצעה (ראו ההודעה למעלה): " + V_UNK + D73 + V_UNK_END) && !v.includes(V_DEF), lbl);
  }
  const { res } = realRes("yarkon", { lat: 32.85, lon: 35.45, radius: 200, heightM: 60, vlos: true }), r1 = JSON.parse(JSON.stringify(res)); r1.airfields = null;
  const u = A.compute(r1, airData, cfg, { rules09: R09, nowMs: now.getTime() }); assert.equal(byId(u, "air-unavailable").title, "בדיקת מרחב אווירי מבוקר לא הכריעה"); assert.ok(byId(u, "vlos-exempt").text.includes("בדיקת מרחב אווירי מבוקר לא הכריעה (ראו ההודעה למעלה): " + V_UNK + D73 + V_UNK_END));
});
test("כשל באמצע בדיקת המרחב (אחרי שנוצרה הודעת מרחב): רק ״לא בוצעה״, בלי הודעות חלקיות; משפט 7(ה) מיושר ל״לא בוצעה״ (אין ״חלים״ מול ״לא בוצעה״)", () => {
  const ar = airCk({ ctr: [hit()] }); Object.defineProperty(ar, "stats", { enumerable: true, get() { throw new Error("boom"); } });
  const l = withAir(ar), u = byId(l, "air-unavailable"), vx = byId(l, "vlos-exempt");
  assert.deepEqual(airOnly(l).map(x => x.id), ["air-unavailable"]); assert.equal(u.title, "בדיקת מרחב אווירי מבוקר לא בוצעה"); assert.ok(u.text.includes("הבדיקה נכשלה") && u.text.includes("אין בכך אישור שהאזור מחוץ למרחב מבוקר"));
  assert.ok(vx.text.includes(u.title + " (ראו ההודעה למעלה): " + V_UNK + D73 + V_UNK_END) && !vx.text.includes(V_DEF) && !vx.text.includes("חלים בנפרד"));
});
test("אורך: מקרה טיפוסי (נקי, קשר עין, 60 מ׳) ≈ עד חצי עמוד — כותרות וטקסטים עד 1,100 תווים; גם המקרה הכבד (ירקון) עד 2,000; כל הודעה עד 700 תווים", () => {
  const sum = l => l.reduce((a, x) => a + x.title.length + x.text.length, 0), clean = withAir(CLEAR, fakeRes(60, true)); assert.deepEqual(ids(clean), ["air-note", "vlos-exempt", "h-50"]); assert.ok(sum(clean) <= 1100, "typical " + sum(clean));
  const { res } = realRes("yarkon"), heavy = A.compute(res, airData, cfg, { rules09: R09, nowMs: now.getTime() }); assert.ok(sum(heavy) <= 2000, "heavy " + sum(heavy)); for (const x of heavy.concat(heightOnly(120, false))) assert.ok(x.text.length <= 700, x.id + " " + x.text.length);
});

test("הסגירה חופפת לאזור לפי ב-09 / אזור אסור: 7(ח) ו-7(ה) מציינים זאת (שמות האזורים מתוך res.zones.inside)", () => {
  const z = (src, label) => ({ src, label, kind: "x" });
  const t1 = byId(heightOnly(80, false, null, { zones: { inside: [z("b09", "אזור כטב״ם א"), z("a17", "אזור אחר")], near: [] } }), "notam-req").text; assert.ok(t1.includes("אזור כטב״ם א") && !t1.includes("אזור אחר"));
  const t2 = byId(heightOnly(80, true, null, { zones: { inside: [z("a17", "אזור אסור א"), z("b09", "אזור כטב״ם ב")], near: [] } }), "vlos-exempt").text; assert.ok(t2.includes("אזור אסור א") && !t2.includes("אזור כטב״ם ב") && t2.includes("אינו מתקיים בלי אישור אחראי האזור"));
  for (const bad of [undefined, null, {}, { inside: "x" }, { inside: [null, 5, "s"] }]) assert.doesNotThrow(() => heightOnly(80, true, null, { zones: bad }));
});
test("כלי טיס מעל 25 ק״ג: גבול 25 / 24.99, שמות עוינים ומפתחות פרוטוטייפ לא נשלפים, עד שני שמות", () => {
  const c2 = { sora: { aircraft: { "כבד": { mtom: 25 }, "קל": { mtom: 24.99 }, "<b>כבד2</b>": { mtom: 149.9 }, "ענק": { mtom: 300 } } } };
  const run = ac => A.compute(fakeRes(60, true, { inp: { heightM: 60, vlos: true, aircraft: ac } }), null, c2, { airCheck: CLEAR });
  const inh = { sora: { aircraft: Object.create({ "ירושה": { mtom: 80 } }) } }; assert.equal(byId(A.compute(fakeRes(60, true, { inp: { heightM: 60, vlos: true, aircraft: ["ירושה"] } }), null, inh, { airCheck: CLEAR }), "h-mass"), undefined, "מאפיין שעבר בירושה אינו כלי טיס מוגדר");
  assert.ok(byId(run(["כבד"]), "h-mass").text.includes("כבד — 25 ק״ג")); assert.equal(byId(run(["קל"]), "h-mass"), undefined);
  for (const bad of [["constructor"], ["__proto__"], ["toString"], ["hasOwnProperty"], [null], [5], "x", undefined]) assert.equal(byId(run(bad), "h-mass"), undefined, JSON.stringify(bad));
  const t = byId(run(["<b>כבד2</b>", "כבד", "ענק"]), "h-mass").text; assert.ok(t.includes("<b>כבד2</b> — 149.9 ק״ג") && t.includes("ועוד 1"));
  assert.equal(byId(run(["כבד"]), "h-mass").level, "info"); assert.equal(byId(run(["כבד"]), "h-mass").basis[0].quote, undefined);
  // במערכת האמיתית: DJI Agras T100 (מעל 25 ק״ג) מקבל את ההודעה, מל״ט קל לא
  const heavy = Object.keys(cfg.sora.aircraft).find(n => cfg.sora.aircraft[n].mtom >= 25), light = Object.keys(cfg.sora.aircraft).find(n => cfg.sora.aircraft[n].mtom < 25);
  if (heavy) assert.ok(byId(A.compute(fakeRes(60, true, { inp: { heightM: 60, vlos: true, aircraft: [heavy] } }), null, cfg, { airCheck: CLEAR }), "h-mass"));
  if (light) assert.equal(byId(A.compute(fakeRes(60, true, { inp: { heightM: 60, vlos: true, aircraft: [light] } }), null, cfg, { airCheck: CLEAR }), "h-mass"), undefined);
});

/* =============== מרחב אווירי =============== */
test("מרחב אווירי: CTR / ATZ על הקרקע => air-controlled (notice) עם סעיף 7(ד) ותקנה 34; הציטוט של 7(ד) רק כשהועבר rules09", () => {
  const ar = airCk({ ctr: [hit({ name: "CTR נתב״ג", id: "LL-CTR-LLBG" })], atz: [hit({ id: "LL-ATZ-LLHZ", type: "ATZ", name: "ATZ הרצליה" })] }), l = withAir(ar), x = byId(l, "air-controlled");
  assert.equal(x.level, "notice"); assert.equal(x.kind, "airspace"); assert.equal(x.title, "מרחב אווירי מבוקר"); assert.ok(x.text.includes("CTR נתב״ג") && x.text.includes("ATZ הרצליה") && x.text.includes("7(ד)") && x.text.includes("מנהל יחידת הנת״א בשדה התעופה, או מנח״ט תעבורה אווירית רש״ת, או ממפעיל המנחת"));
  assert.ok(!airIds(l).includes("air-unavailable") && !airIds(l).includes("air-near")); assert.equal(x.text.split("7(ד)").length - 1, 1, "7(ד) מוזכר פעם אחת");
  const secs = x.basis.map(b => b.section); assert.deepEqual(secs.slice(0, 3), ["סעיף 7(ד)", "תקנה 34(א)(1)", "תקנה 34(ב)(1)"]); assert.equal(x.basis[1].quote, EXPECT.R12_a1); assert.equal(x.basis[2].quote, EXPECT.R12_b1); assert.equal(x.basis[0].quote, undefined);
  assert.ok(x.basis.some(b => /AIP|גבולות/.test(b.doc + b.short) && b.edition === CLEAR.source), "מקור הגבולות (מהדורה) בבסיס");
  const q7d = "נוסח 7(ד) כפי שבקובץ"; const l2 = withAir(ar, null, { rules09: [{ id: "7א", text: "אחר" }, { id: "7ד", text: q7d }] }); assert.equal(byId(l2, "air-controlled").basis[0].quote, q7d); assert.equal(byId(l2, "air-controlled").basis[0].rule, "7ד");
  for (const bad of ["x", null, [{ id: "7ד" }], [{ id: "7ד", text: 5 }], [null]]) { const b0 = byId(withAir(ar, null, { rules09: bad }), "air-controlled").basis[0]; assert.equal(b0.quote, undefined); assert.ok(!("rule" in b0)); }
  const real = zones.rules09.rules; assert.equal(byId(withAir(ar, null, { rules09: real }), "air-controlled").basis[0].quote, real.find(r => r.id === "7ד").text);
  // מהדורת הכלל מהעמוד עצמו: 4(א) הוא מעדכון 1/25, 7(ד) מ-1/26
  assert.match(byId(withAir(airCk({ tma: [hit({ type: "TMA" })] }), null, { rules09: real }), "air-controlled").basis[0].edition, /1\/25/); assert.match(byId(withAir(ar, null, { rules09: real }), "air-controlled").basis[0].edition, /1\/26/);
});
test("מרחב אווירי: ATZ בלבד (בלי CTR) — air-controlled עם שם ה-ATZ, 7(ד) ותקנה 34; מצדה האמיתי; ATZ ששרצפתו AMSL אינו air-controlled", () => {
  const x = byId(withAir(airCk({ atz: [hit({ id: "LL-ATZ-LLMZ", type: "ATZ", name: "ATZ מצדה" })] })), "air-controlled");
  assert.ok(x && x.level === "notice" && x.text.startsWith("האזור בתחום ATZ מצדה.") && x.text.includes("7(ד)")); assert.deepEqual(x.basis.slice(0, 3).map(b => b.section), ["סעיף 7(ד)", "תקנה 34(א)(1)", "תקנה 34(ב)(1)"]);
  assert.equal(byId(withAir(airCk({ atz: [hit({ type: "ATZ", ground: false })] })), "air-controlled"), undefined); assert.ok(byId(withAir(airCk({ atz: [hit({ type: "ATZ", ground: false })] })), "air-amsl"));
  const { res } = realRes("yarkon", { lat: 31.3158, lon: 35.3926, radius: 200 }), l = A.compute(res, airData, cfg, { rules09: R09, nowMs: now.getTime()}), c = byId(l, "air-controlled");
  assert.ok(c && c.text.includes("ATZ מצדה") && !c.text.includes("CTR") && c.text.includes("7(ד)")); assert.equal(c.basis[0].quote, R09T("7ד")); assert.equal(c.basis[1].quote, EXPECT.R12_a1); checkQuotes(l);
});
test("מרחב אווירי: שמות מרחבים — כפילויות מוסרות, לכל היותר 3 ו״ועוד N״; בכל רשימה (פגיעה, קרבה, שדה קרוב, AMSL)", () => {
  const nm = n => hit({ id: "I" + n, name: "CTR " + n });
  const c = byId(withAir(airCk({ ctr: ["א", "א", "ב", "ג", "ד", "ה"].map(nm) })), "air-controlled").text;
  assert.ok(c.includes("האזור בתחום CTR א, CTR ב, CTR ג ועוד 2.") && !c.includes("CTR ד") && c.split("CTR א").length === 2, c);
  assert.ok(byId(withAir(airCk({ ctr: ["א", "ב", "ג"].map(nm) })), "air-controlled").text.includes("CTR א, CTR ב, CTR ג.") && !byId(withAir(airCk({ ctr: ["א", "ב", "ג"].map(nm) })), "air-controlled").text.includes("ועוד"));
  assert.ok(byId(withAir(airCk({ ctr: ["א", "ב", "ג", "ד"].map(nm) })), "air-controlled").text.includes("ועוד 1."));
  const nr = byId(withAir(airCk({ nearMargin: [1, 2, 3, 4].map(n => hit({ id: "N" + n, name: "CTR " + n, edgeM: 100 * n })) })), "air-near").text; assert.ok(nr.includes("CTR 3 — 300 מ׳ מקצה האזור ועוד 1") && !nr.includes("CTR 4"), nr);
  const pr = byId(withAir(airCk({ proxy: [1, 2, 3, 4, 5].map(n => ({ name: "שדה " + n, icao: "LLA" + n, edgeM: 100 * n })) })), "air-proxy").text; assert.ok(pr.includes("שדה 3 (LLA3) — 300 מ׳ מקצה האזור ועוד 2") && !pr.includes("שדה 4"), pr);
  const px = byId(withAir(airCk({ proxy: [{ name: "שדה א", icao: "LLXX", edgeM: 100 }, { name: "שדה א", icao: "LLXX", edgeM: 100 }] })), "air-proxy").text; assert.equal(px.split("שדה א").length, 2, "שדה כפול מוצג פעם אחת");
  const am = byId(withAir(airCk({ tma: [1, 2, 3, 4].map(n => hit({ id: "T" + n, type: "TMA", name: "TMA " + n, ground: false, floorFt: 1000 * n })) })), "air-amsl").text; assert.ok(am.includes("TMA 3 (מ-3,000 רגל AMSL) ועוד 1") && !am.includes("TMA 4"), am);
});
test("מרחב אווירי: גבול חלקי / מקורב — ״חסרים בנתונים״ (partial) ו-״נסגרו בקו ישר (מקורב)״ (approx); בלי הערה כשהגבול שלם; גם ב-air-near; Herzliya האמיתי", () => {
  const partial = byId(withAir(airCk({ ctr: [hit({ name: "CTR חלקי", partial: true })] })), "air-controlled").text, approx = byId(withAir(airCk({ ctr: [hit({ name: "CTR מקורב", approx: true, partial: true })] })), "air-controlled").text, whole = byId(withAir(airCk({ ctr: [hit({ name: "CTR שלם", partial: false, approx: false })] })), "air-controlled").text;
  assert.ok(partial.includes("חלק מגבולות CTR חלקי חסרים בנתונים.") && !partial.includes("מקורב") && !partial.includes(".."), partial);
  assert.ok(approx.includes("חלק מגבולות CTR מקורב חסרים בנתונים ונסגרו בקו ישר (מקורב).") && !approx.includes(".."), approx);
  assert.ok(!/חסרים|מקורב|חלק מגבולות/.test(whole), whole);
  const approxOnly = byId(withAir(airCk({ ctr: [hit({ name: "CTR קו ישר", approx: true })] })), "air-controlled").text; assert.ok(approxOnly.includes("חלק מגבולות CTR קו ישר חסרים בנתונים ונסגרו בקו ישר (מקורב)."), "approx בלי partial (נתון לא עקבי) — עדיין מצוין: " + approxOnly);
  assert.ok(byId(withAir(airCk({ nearMargin: [hit({ name: "CTR קרוב", edgeM: 300, partial: true })] })), "air-near").text.includes("חלק מגבולות CTR קרוב חסרים בנתונים."));
  assert.ok(!byId(withAir(airCk({ ctr: [hit({ name: "CTR א", partial: true }), hit({ id: "B", name: "CTR ב" })] })), "air-controlled").text.includes("CTR ב חסרים"), "רק הפריטים החלקיים נקובים");
  const { res } = realRes("yarkon", { lat: 32.18, lon: 34.833, radius: 200 }), c = byId(A.compute(res, airData, cfg, { rules09: R09 }), "air-controlled"); assert.ok(c.text.includes("CTR הרצליה") && c.text.includes("חלק מגבולות CTR הרצליה חסרים בנתונים"), c.text);
});
test("מרחב אווירי: TMA / CTA על הקרקע => ניסוח ניטרלי — בלי ״אזור פיקוח״, בלי תקנה 34, בלי 7(ד); בסיס 4(א); ground לא ידוע = קרקע (שמרני); בתערובת עם CTR — 7(ד) רק ל-CTR", () => {
  const x = byId(withAir(airCk({ tma: [hit({ id: "TMA1", type: "TMA", name: "TMA בדיקה" })] })), "air-controlled");
  assert.ok(x.text.includes("האזור בתחום TMA בדיקה (מרחב מבוקר שרצפתו בקרקע)") && x.text.includes("המערכת אינה מכריעה איזה סעיף חל") && x.text.includes("יחידת הנת״א"));
  assert.ok(!/אזור פיקוח|תקנה 34|7\(ד\)/.test(x.text), x.text); assert.deepEqual(x.basis.map(b => b.section), ["סעיף 4(א)", "CTR / ATZ / TMA"]); assert.ok(!JSON.stringify(x).includes("34("));
  assert.equal(byId(withAir(airCk({ tma: [hit({ id: "CTA1", type: "CTA", name: "CTA בדיקה" })] })), "air-controlled").basis[0].section, "סעיף 4(א)");
  const r = byId(withAir(airCk({ tma: [hit({ id: "TMA1", type: "TMA" })] }), null, { rules09: R09 }), "air-controlled"); assert.equal(r.basis[0].quote, R09T("4א")); assert.equal(r.basis[0].rule, "4א");
  const u = hit({ id: "TMA2", type: "TMA", name: "TMA לא ידוע" }); delete u.ground; assert.ok(byId(withAir(airCk({ tma: [u] })), "air-controlled"), "ללא שדה ground = קרקע"); assert.ok(!byId(withAir(airCk({ tma: [u] })), "air-amsl"));
  const mix = byId(withAir(airCk({ ctr: [hit()], tma: [hit({ id: "T", type: "TMA", name: "TMA ב" })] })), "air-controlled"); assert.ok(mix.text.includes("7(ד)") && mix.text.includes("TMA ב") && mix.text.split("7(ד)").length === 2 && !/אזור פיקוח/.test(mix.text), mix.text);
  assert.deepEqual(mix.basis.map(b => b.section).slice(0, 4), ["סעיף 7(ד)", "תקנה 34(א)(1)", "תקנה 34(ב)(1)", "סעיף 4(א)"]);
});
test("מרחב אווירי: חפיפה עם רצפה מעל פני הים בלבד (ground:false) => air-amsl מסוג info; אין air-controlled; ללא נתוני גובה קרקע", () => {
  const l = withAir(airCk({ tma: [hit({ id: "T", type: "TMA", name: "TMA גבוה", ground: false, floorFt: 2000 })] })), x = byId(l, "air-amsl");
  assert.equal(x.level, "info"); assert.ok(x.title.includes("AMSL") && x.text.includes("TMA גבוה (מ-2,000 רגל AMSL)") && x.text.includes("אין במערכת נתוני גובה קרקע") && !x.text.includes("7(ד)")); assert.equal(byId(l, "air-controlled"), undefined);
  const both = withAir(airCk({ ctr: [hit()], tma: [hit({ id: "T", type: "TMA", name: "TMA גבוה", ground: false, floorFt: 2000 })] })); assert.deepEqual(airIds(both), ["air-controlled", "air-amsl"]);
  assert.ok(!byId(both, "air-controlled").text.includes("TMA גבוה"));
});
test("מרחב אווירי: קרבה לגבול (nearMargin) => air-near עם מרחק ומרווח; רק על הקרקע; מרווח ברירת מחדל 1.0 ק״מ כש-marginM חסר", () => {
  const l = withAir(airCk({ nearMargin: [hit({ edgeM: 250, name: "CTR קרוב" }), hit({ id: "B", edgeM: 1500, name: "CTR רחוק" })], marginM: 1000 })), x = byId(l, "air-near");
  assert.equal(x.level, "notice"); assert.ok(x.text.includes("CTR קרוב — 250 מ׳ מקצה האזור") && x.text.includes("1.5 ק״מ מקצה האזור") && x.text.includes("במרווח הבטיחות (1.0 ק״מ)") && x.text.includes("אינו חופף") && x.text.includes("אין בכך קביעה שנדרש אישור")); assert.equal(byId(l, "air-controlled"), undefined);
  assert.equal(byId(withAir(airCk({ nearMargin: [hit({ edgeM: 250, ground: false })] })), "air-near"), undefined, "קרבה לרצפה גבוהה — לא מוצגת");
  assert.deepEqual(x.basis.map(b => b.section), ["סעיף 7(ד)", "CTR / ATZ / TMA"]);
  // marginM: חסר / לא תקין => 1.0 ק״מ; ערך אחר מוצג כמות שהוא
  for (const m of [undefined, 0, -5, "x", NaN]) assert.ok(byId(withAir(airCk({ nearMargin: [hit({ edgeM: 250 })], marginM: m })), "air-near").text.includes("(1.0 ק״מ)"), "marginM=" + String(m));
  assert.ok(byId(withAir(airCk({ nearMargin: [hit({ edgeM: 250 })], marginM: 2500 })), "air-near").text.includes("(2.5 ק״מ)")); assert.ok(byId(withAir(airCk({ nearMargin: [hit({ edgeM: 250 })], marginM: 500 })), "air-near").text.includes("(500 מ׳)"));
});
test("מרחב אווירי: שדה קרוב בלי גבול דיגיטלי (proxy) => air-proxy, מסומן כחלופה שמרנית ולא גבול רשמי; כפילות עם פריט רשמי מוסרת; מרחק ברירת מחדל 9.3 ק״מ כש-proxyM חסר", () => {
  const px = o => Object.assign({ name: "שדה התעופה הרצליה", icao: "LLHZ", edgeM: 9000, type: "aerodrome" }, o);
  const l = withAir(airCk({ proxy: [px(), px({ name: "מנחת ב", icao: "", edgeM: 120 })], proxyM: 9300 })), x = byId(l, "air-proxy");
  assert.equal(x.level, "notice"); assert.ok(x.text.includes("שדה התעופה הרצליה (LLHZ) — 9.0 ק״מ מקצה האזור") && x.text.includes("מנחת ב — 120 מ׳ מקצה האזור") && x.text.includes("עד 9.3 ק״מ") && x.text.includes("לא גבול רשמי ולא קביעה שהאזור במרחב מבוקר"));
  assert.deepEqual(x.basis.map(b => b.section), ["סעיף 7(ד)"], "בלי ציטוט תקנה 34 לשדה קרוב (אין גבול רשמי)");
  for (const m of [undefined, 0, "x"]) assert.ok(byId(withAir(airCk({ proxy: [px()], proxyM: m })), "air-proxy").text.includes("עד 9.3 ק״מ"), "proxyM=" + String(m)); assert.ok(byId(withAir(airCk({ proxy: [px({ edgeM: 100 })], proxyM: 5000 })), "air-proxy").text.includes("עד 5.0 ק״מ"));
  // שדה שה-ICAO שלו כבר בפריט רשמי (LL-CTR-LLBG) — לא מוצג שוב; שדה אחר נשאר
  const l2 = withAir(airCk({ ctr: [hit({ id: "LL-CTR-LLBG" })], proxy: [px({ icao: "LLBG", name: "נתב״ג" }), px()] })); assert.ok(byId(l2, "air-proxy").text.includes("LLHZ") && !byId(l2, "air-proxy").text.includes("נתב״ג"));
  assert.equal(byId(withAir(airCk({ ctr: [hit({ id: "LL-CTR-LLBG" })], proxy: [px({ icao: "LLBG" })] })), "air-proxy"), undefined);
  assert.ok(byId(withAir(airCk({ proxy: [px({ icao: "LL" })], ctr: [hit({ id: "LL-CTR-LLBG" })] })), "air-proxy"), "ICAO קצר מ-3 תווים לא מכסה");
  const nearOnly = withAir(airCk({ nearMargin: [hit({ id: "LL-CTR-LLBG", edgeM: 400 })], proxy: [px({ icao: "LLBG", name: "נתב״ג" })] })); assert.ok(byId(nearOnly, "air-near") && !byId(nearOnly, "air-proxy"), "שדה שמכוסה בפריט קרבה רשמי לא מוצג שוב כ-proxy");
  // בלי שם / בלי ICAO
  assert.ok(byId(withAir(airCk({ proxy: [{ edgeM: 500 }] })), "air-proxy").text.includes("ללא שם — 500 מ׳"));
});
test("מרחב אווירי: controlled === false => רק air-note (pageOnly); controlled === true בלי פריט שניתן להציג => air-unavailable (לעולם לא reasons[0]); פריטים מכריעים גם כש-flag כבוי", () => {
  assert.deepEqual(ids(airOnly(withAir(CLEAR, fakeRes(120, false)))), ["air-note"]); assert.equal(airOnly(withAir(CLEAR))[0].pageOnly, true);
  // controlled === true בלי אף פריט: לא air-controlled ולא 7(ד); ה״סיבה״ אינה שורת ה-TMZ (reasons[0]) ואינה modeSRef
  const g = airCk({ reasons: [TMZ_LINE, "סיבה אחרת מהבדיקה"], modeSRef: "MODES-REF-LINE" }), u = byId(withAir(g), "air-unavailable");
  assert.ok(u && u.level === "info" && u.title === "בדיקת מרחב אווירי מבוקר לא הכריעה" && !byId(withAir(g), "air-controlled") && !JSON.stringify(airOnly(withAir(g))).includes("7(ד)"));
  assert.ok(u.text.includes("סומן מרחב מבוקר או קרבה אליו, אך לא פורט פריט להצגה") && u.text.includes("סיבה אחרת מהבדיקה") && !u.text.includes(TMZ_LINE) && !u.text.includes("TMZ") && !u.text.includes("MODES-REF-LINE") && u.text.includes("אין בכך אישור שהאזור מחוץ למרחב מבוקר"), u.text);
  const only = byId(withAir(airCk({ reasons: [TMZ_LINE] })), "air-unavailable"); assert.ok(!only.text.includes("TMZ") && only.text.includes("אך לא פורט פריט להצגה") && !only.text.includes("; "), only.text);
  const refOnly = byId(withAir(airCk({ reasons: ["MODES-REF-LINE", "MODES-REF-LINE"], modeSRef: "MODES-REF-LINE" })), "air-unavailable"); assert.ok(!refOnly.text.includes("MODES-REF-LINE"), "modeSRef אינו סיבה");
  for (const bad of [undefined, null, "x", 5, {}]) assert.doesNotThrow(() => withAir(airCk({ reasons: bad })));
  // controlled === false מול פריטים: הפריטים קובעים (לא ה-flag) — לא מסתירים פגיעה
  assert.ok(byId(withAir(Object.assign({}, CLEAR, { ctr: [hit()] })), "air-controlled"));
  assert.ok(byId(withAir(airCk({ controlled: undefined })), "air-unavailable") || byId(withAir(airCk({ controlled: undefined })), "air-controlled"));
  assert.deepEqual(airIds(withAir(airCk({ controlled: null }))), ["air-unavailable"]);
});
test("מרחב אווירי: controlled === null לאזור מכוסה => משפט מדויק לכל סיבה (כיסוי / רשימת שדות / סריקה / נתונים פגומים / פער אחר), בלי reasons[0], בלי ״..״", () => {
  const nul = (o, res, opts) => airOnly(withAir(airCk(Object.assign({ controlled: null, reasons: [TMZ_LINE] }, o)), res, opts)).find(x => x.id === "air-unavailable");
  const chk = (x, frag) => { assert.ok(x && x.level === "info" && x.title === "בדיקת מרחב אווירי מבוקר לא הכריעה", x && x.title); assert.ok(x.text.includes(frag), x.text); assert.ok(!x.text.includes("TMZ") && !x.text.includes(".."), x.text); assert.ok(x.text.endsWith("אין בכך אישור שהאזור מחוץ למרחב מבוקר — יש לבדוק מול הפמ״ת ויחידת הנת״א."), x.text); assert.equal(x.basis.length, 0); };
  chk(nul({ covered: false }), "מחוץ לכיסוי נתוני ה-AIP של ישראל"); chk(nul({ gaps: ["האזור מחוץ לכיסוי ה-AIP של ישראל — המרחב האווירי לא נבדק."] }), "מחוץ לכיסוי נתוני ה-AIP");
  chk(nul({}, fakeRes(80, true, { airfields: null })), "רשימת שדות התעופה (OpenStreetMap) חסרה או אינה תקינה"); chk(nul({ gaps: ["נתוני שדות התעופה חסרים או לא תקינים — הקרבה לשדה לא נבדקה."] }), "רשימת שדות התעופה (OpenStreetMap) חסרה"); chk(nul({ gaps: ["2 רשומות שדה תעופה פגומות"] }), "רשימת שדות התעופה");
  chk(nul({ proxyM: 9300 }, fakeRes(80, true), { airfieldScanM: 5000 }), "סריקת שדות התעופה מכסה 5.0 ק״מ מציר האזור — פחות מרדיוס האזור בתוספת מרחק הקרבה (9.3 ק״מ)"); chk(nul({ gaps: ["רשימת השדות מכסה 3.0 ק״מ מציר האזור"] }), "סריקת שדות התעופה מכסה 15.0 ק״מ"); chk(nul({ gaps: ["רשימת השדות מכסה 3.0 ק״מ מציר האזור"], proxyM: undefined }), "בתוספת מרחק הקרבה (9.3 ק״מ)"); chk(nul({ gaps: ["רשימת השדות מכסה 3.0 ק״מ מציר האזור"], proxyM: -1 }), "בתוספת מרחק הקרבה (9.3 ק״מ)");
  chk(nul({ gaps: ["14 פריטים בקובץ נתוני המרחב האווירי פגומים — טופלו כבלי גבול דיגיטלי."] }), "קובץ נתוני המרחב האווירי פגום חלקית");
  chk(nul({ gaps: ["פער חדש שלא הוכר"] }), "פער שדווח בבדיקה: פער חדש שלא הוכר"); chk(nul({ gaps: [] }), "הנתונים אינם מספיקים להכרעה"); chk(nul({ gaps: undefined, reasons: undefined }), "הנתונים אינם מספיקים להכרעה");
  // סדר עדיפויות: כיסוי > רשימת שדות > סריקה > נתונים פגומים
  const all = ["14 פריטים בקובץ נתוני המרחב האווירי פגומים", "רשימת השדות מכסה 3.0 ק״מ", "נתוני שדות התעופה חסרים או לא תקינים", "מחוץ לכיסוי"];
  chk(nul({ gaps: all }), "מחוץ לכיסוי"); chk(nul({ gaps: all.slice(0, 3) }), "רשימת שדות התעופה (OpenStreetMap)"); chk(nul({ gaps: all.slice(0, 2) }), "סריקת שדות התעופה"); chk(nul({ gaps: all.slice(0, 1) }), "פגום חלקית");
  // משפט שמסתיים בנקודה / סימן קריאה — נקודה אחת בלבד
  for (const end of [".", "!", ":", ""]) chk(nul({ gaps: ["פער ללא סיווג" + end] }), "פער ללא סיווג");
});
test("מרחב אווירי: airfield_scan_m מ-config (ו-opts.airfieldScanM) מכובד — בקריאה ל-ReqAirspace ובמשפט פער הסריקה", () => {
  let seen; const fake = { check(i, d, o) { seen = o; return airCk({ controlled: null, proxyM: 9300 }); } }, c20 = JSON.parse(JSON.stringify(cfg)); c20.thresholds.airfield_scan_m = 20000;
  const sentence = (c, o) => byId(A.compute(fakeRes(80, true), airData, c, Object.assign({ airspace: fake }, o)), "air-unavailable").text;
  assert.ok(!sentence(c20).includes("מכסה"), "20 ק״מ מספיק (200 + 9,300 מ׳): אין פער סריקה"); assert.equal(seen.airfieldScanM, 20000);
  const c5 = JSON.parse(JSON.stringify(cfg)); c5.thresholds.airfield_scan_m = 5000; assert.ok(sentence(c5).includes("מכסה 5.0 ק״מ מציר האזור"), sentence(c5)); assert.equal(seen.airfieldScanM, 5000);
  assert.ok(sentence(c5, { airfieldScanM: 3000 }).includes("מכסה 3.0 ק״מ") && seen.airfieldScanM === 3000, "opts.airfieldScanM גובר על ה-config");
  for (const bad of [0, -1, "x", NaN]) { assert.ok(sentence(c5, { airfieldScanM: bad }).includes("מכסה 5.0 ק״מ"), "ערך לא תקין נופל ל-config: " + String(bad)); }
  const c0 = JSON.parse(JSON.stringify(cfg)); delete c0.thresholds.airfield_scan_m; assert.ok(!sentence(c0).includes("מכסה") && seen.airfieldScanM === 15000, "בלי הגדרה — 15 ק״מ");
  // נתיב: הרדיוס W הוא חצי הרוחב (res.R)
  const rt = { kind: "route", pts: [[32.0985, 34.812], [32.0991, 34.8166]], halfWidth: 150 };
  assert.ok(byId(A.compute(fakeRes(80, true, { area: rt, R: 9100 }), airData, c5, { airspace: fake }), "air-unavailable").text.includes("מכסה 5.0 ק״מ"), "W = res.R (9.1 ק״מ) + 9.3 > 5");
});
test("מרחב אווירי אמיתי: כל סיבת ״לא הכריע״ עם ReqAirspace והנתונים האמיתיים — משפט מדויק, בלי שורת ה-TMZ (reasons[0]), בלי ״..״", () => {
  const { res } = realRes("yarkon", { lat: 32.85, lon: 35.45, radius: 200 }), get = (r, d, o) => { const l = A.compute(r, d, cfg, Object.assign({ rules09: R09, nowMs: now.getTime() }, o)), ar = AS.check(A.airInput(r), d, Object.assign({ airfieldScanM: cfg.thresholds.airfield_scan_m, nowMs: now.getTime() }, o)); const u = byId(l, "air-unavailable"); assert.ok(u, JSON.stringify(ar.gaps)); assert.ok(!/\.\./.test(JSON.stringify(l))); assert.ok(!JSON.stringify(l).includes(ar.reasons && ar.reasons[0] ? ar.reasons[0] : "§§"), "reasons[0] אינו בפלט"); return { l, u, ar }; };
  const r1 = JSON.parse(JSON.stringify(res)); r1.airfields = null; let o = get(r1, airData); assert.equal(o.ar.controlled, null); assert.ok(o.u.text.includes("רשימת שדות התעופה (OpenStreetMap) חסרה או אינה תקינה"), o.u.text);
  o = get(res, airData, { airfieldScanM: 3000 }); assert.equal(o.ar.controlled, null); assert.ok(o.u.text.includes("סריקת שדות התעופה מכסה 3.0 ק״מ"), o.u.text);
  const bad = JSON.parse(JSON.stringify(airData)); bad.items.forEach(it => { it.polygon = "BROKEN"; }); o = get(res, bad); assert.equal(o.ar.controlled, null); assert.ok(o.u.text.includes("קובץ נתוני המרחב האווירי פגום חלקית"), o.u.text);
  const far = realRes("yarkon", { lat: 10, lon: 10, radius: 200 }).res, lf = A.compute(far, airData, cfg, {}); assert.equal(byId(lf, "air-unavailable").title, "בדיקת מרחב אווירי מבוקר לא בוצעה"); assert.ok(byId(lf, "air-unavailable").text.includes("מחוץ לכיסוי ה-AIP של ישראל") && !byId(lf, "air-note"));
  // controlled === false (אזור צפוני נקי): בלי air-unavailable; תמיד שורת המקור
  const clean = A.compute(res, airData, cfg, { rules09: R09, nowMs: now.getTime() }); assert.deepEqual(ids(airOnly(clean)), ["air-note"]);
});
test("מרחב אווירי אמיתי: AMSL / קרבה לגבול AMSL בלבד (31.700,35.460) — רק air-amsl (info), בלי air-controlled ובלי 7(ד); ה-reasons[0] לא בפלט", () => {
  const { res } = realRes("yarkon", { lat: 31.700, lon: 35.460, radius: 200 }), ar = AS.check(A.airInput(res), airData, { airfieldScanM: cfg.thresholds.airfield_scan_m, nowMs: now.getTime() });
  assert.equal(ar.controlled, true); assert.ok(ar.nearMargin.length === 1 && ar.nearMargin[0].ground === false && !ar.ctr.length && !ar.atz.length && !ar.tma.length, "הנתונים: קרבה לגבול TMA עם רצפה AMSL בלבד");
  const l = A.compute(res, airData, cfg, { rules09: R09, nowMs: now.getTime() }); assert.deepEqual(airIds(l), ["air-amsl"]); const x = byId(l, "air-amsl"); assert.equal(x.level, "info"); assert.ok(x.text.includes("בסמוך ל-") && x.text.includes("AMSL") && !x.text.includes("בתחום האופקי"), x.text);
  assert.ok(!JSON.stringify(l).includes("7(ד)") && !JSON.stringify(l).includes(ar.reasons[0]), "אין 7(ד) ואין שורת ה-TMZ"); assert.ok(!byId(l, "vlos-exempt").text.includes("7(ג)–(ד)"), "אין משפט 7(ג)–(ד) כשאין הודעת מרחב מבוקר");
  // וחפיפה + קרבה AMSL באותה הודעה (ירקון)
  const y = byId(A.compute(realRes("yarkon").res, airData, cfg, {}), "air-amsl"); assert.ok(y.text.includes("בתחום האופקי של") && y.text.includes("ובסמוך ל-"), y.text);
});
test("מרחב אווירי: הבדיקה לא בוצעה => הודעת info (לא שתיקה): נתונים חסרים, מודול לא נטען, מודול זורק, תוצאה לא תקינה, שגיאת הבדיקה", () => {
  const res = fakeRes(80, true), air = l => l.filter(x => x.kind === "airspace");
  const chk = (l, frag) => { const a = air(l); assert.equal(a.length, 1); assert.equal(a[0].id, "air-unavailable"); assert.equal(a[0].level, "info"); assert.ok(a[0].text.includes("לא בוצעה") && a[0].text.includes("אין בכך אישור שהאזור מחוץ למרחב מבוקר"), a[0].text); if (frag) assert.ok(a[0].text.includes(frag), a[0].text); assert.ok(ids(l).includes("vlos-exempt"), "הודעות הגובה נשמרות"); };
  chk(A.compute(res, null, cfg, {}));   // ReqAirspace האמיתי, נתונים חסרים => bad_data
  chk(A.compute(res, { items: [] }, cfg, {}));
  chk(A.compute(res, airData, cfg, { airspace: false }), "מודול הבדיקה לא נטען");
  chk(A.compute(res, airData, cfg, { airspace: {} }), "מודול הבדיקה לא נטען");
  chk(A.compute(res, airData, cfg, { airspace: { check() { throw new Error("boom"); } } }), "הבדיקה נכשלה");
  chk(A.compute(res, airData, cfg, { airspace: { check: () => "לא אובייקט" } }), "אינה תקינה"); chk(A.compute(res, airData, cfg, { airspace: { check: () => null } }), "אינה תקינה");
  chk(A.compute(res, airData, cfg, { airspace: { check: () => ({ ok: false, error: "x", message: "הודעת כשל בעברית" }) } }), "הודעת כשל בעברית");
  chk(A.compute(res, airData, cfg, { airCheck: { ok: false, error: "out_of_coverage", message: "מחוץ לכיסוי" } }), "מחוץ לכיסוי");
  chk(A.compute(fakeRes(80, true, { inp: { heightM: 80, vlos: true, aircraft: [], lat: 10, lon: 10, radius: 100 } }), airData, cfg, {}));   // מחוץ לכיסוי הגיאוגרפי (ReqAirspace האמיתי)
  assert.doesNotThrow(() => A.compute(res, airData, cfg, { airCheck: "x", airspace: false }));
});
test("air-note: שורת מקור ומגבלות אחת לכל סעיף מרחב אווירי (גם כש-controlled:false) — מהדורה, ״הבדיקה אינה שלמה״ / מרחבים ללא גבול דיגיטלי, התיישנות; pageOnly בנתונים טריים וניתנת לאישור כשהם ישנים", () => {
  const note = (ar, res) => airOnly(withAir(ar, res)).filter(x => x.id === "air-note");
  const n0 = note(CLEAR); assert.equal(n0.length, 1); assert.equal(n0[0].text, "נבדק מול גבולות דיגיטליים של AIP בדיקה, AIRAC 0/00."); assert.equal(n0[0].pageOnly, true); assert.equal(n0[0].level, "info"); assert.equal(n0[0].basis[0].edition, "AIP בדיקה, AIRAC 0/00");
  assert.ok(note(Object.assign({}, CLEAR, { complete: false }))[0].text.endsWith("הבדיקה אינה שלמה.")); assert.ok(!note(Object.assign({}, CLEAR, { complete: true, stats: { none: 0 } }))[0].text.includes("אינה שלמה"));
  const none = note(Object.assign({}, CLEAR, { complete: false, stats: { none: 31 } }))[0].text; assert.ok(none.includes("מרחבים ללא גבול דיגיטלי (בעיקר צבאיים, בתרשים בלבד) נבדקו לפי קרבה לשדה תעופה בלבד.") && !none.includes("אינה שלמה"), none);
  // התיישנות: ניתנת לאישור (בלי pageOnly), מספר עם פסיק נתמך, והמספר נלקח מה-gaps בלבד
  const st = note(Object.assign({}, CLEAR, { gaps: ["נשלפו לפני 1,234 ימים", "אחר"] }))[0]; assert.ok(st.text.includes("הנתונים נשלפו לפני 1,234 ימים — ייתכנו שינויים מאוחרים ב-AIP.") && !("pageOnly" in st)); assert.equal(A.summary([st], {}).total, 1); assert.ok(A.html([st], {}).includes('data-adv="air-note"'));
  assert.equal(note(Object.assign({}, CLEAR, { gaps: ["נתונים חדשים"] }))[0].pageOnly, true);
  // שורה אחת בכל מצב של הבדיקה שהצליחה; לא מופיעה כשהבדיקה לא בוצעה / מחוץ לכיסוי
  for (const ar of [airCk({ ctr: [hit()] }), airCk({ controlled: null }), airCk({ tma: [hit({ ground: false })] }), airCk({ proxy: [{ name: "x", icao: "LLXX", edgeM: 10 }] })]) assert.equal(note(ar).length, 1, JSON.stringify(ids(withAir(ar))));
  for (const ar of [{ ok: false, message: "x" }, Object.assign({}, CLEAR, { covered: false }), "x", null]) assert.equal(note(ar).length, 0, JSON.stringify(ar));
  assert.equal(airOnly(A.compute(fakeRes(80, true), null, cfg, {})).filter(x => x.id === "air-note").length, 0, "נתונים חסרים");
  // עם ReqAirspace האמיתי: טרי => pageOnly; ללא nowMs אין בדיקת התיישנות; עם nowMs ישן — הימים מה-gaps של הבדיקה
  const { res } = realRes("yarkon", { lat: 32.85, lon: 35.45, radius: 200 }), get = o => byId(A.compute(res, airData, cfg, o), "air-note");
  assert.equal(get({ nowMs: now.getTime() }).pageOnly, true); assert.equal(get({}).pageOnly, true);
  const old = get({ nowMs: now.getTime() + 400 * 864e5 }); assert.ok(old && !("pageOnly" in old) && /הנתונים נשלפו לפני \d+ ימים/.test(old.text), old && old.text);
  assert.ok(get({}).text.startsWith("נבדק מול גבולות דיגיטליים של AIP ישראל, AIRAC") && get({}).text.includes("מרחבים ללא גבול דיגיטלי"));
  // ובפאנל / בדף: שורה אחת, ללא כפילות עם שאר ההודעות
  assert.equal(A.reportRows(A.compute(res, airData, cfg, {}), {}, cfg).filter(r => r[0] === "מרחב אווירי: מקור הנתונים ומגבלותיהם").length, 1);
});
test("reasons[0] (שורת ה-TMZ / Mode-S) אינה ״סיבה״ בשום הודעה: נקודות אמיתיות (פגיעה, קרבה, AMSL, שדה קרוב, נקי, מחוץ לכיסוי, לא הכריע) — אין בפלט, אין ״..״, אין ״undefined״", () => {
  const pts = [["ירקון", 32.0991, 34.8166], ["מצדה", 31.3158, 35.3926], ["AMSL", 31.700, 35.460], ["גליל", 32.85, 35.45], ["הרצליה", 32.18, 34.833], ["חוץ", 10, 10]];
  for (const [n, lat, lon] of pts) for (const mut of [r => r, r => { r.airfields = null; return r; }]) {
    const res = mut(realRes("yarkon", { lat, lon, radius: 200 }).res), ar = AS.check(A.airInput(res), airData, { airfieldScanM: cfg.thresholds.airfield_scan_m, nowMs: now.getTime() }), l = A.compute(res, airData, cfg, { rules09: R09, nowMs: now.getTime() }), all = JSON.stringify(l) + A.reportRows(l, {}, cfg).map(r => r.join("|")).join("\n") + A.html(l, {});
    if (ar.ok !== false && ar.reasons && ar.reasons[0]) assert.ok(!all.includes(ar.reasons[0]) && !all.includes(ar.reasons[0].slice(0, 25)), n + ": reasons[0] בפלט"); assert.ok(!/TMZ|Mode-S/.test(all), n); assert.ok(!/\.\.|undefined|NaN/.test(all), n + ": " + (all.match(/.{20}(\.\.|undefined|NaN).{20}/) || [""])[0]);
  }
});
test("h-mass ו-!vlos מעל 100 מ׳: ״25 ק״ג ומעלה״ (לא ״מעל״); בדיוק 25 נכלל; מחוץ לקשר עין וגם מעל 100 — notam-req אחד עם שני התנאים, h-100, ותקנה 27", () => {
  const c2 = { sora: { aircraft: { "כבד": { mtom: 25 }, "קל": { mtom: 24.99 } } } }, run = ac => A.compute(fakeRes(60, true, { inp: { heightM: 60, vlos: true, aircraft: ac } }), null, c2, { airCheck: CLEAR }), x = byId(run(["כבד"]), "h-mass");
  assert.equal(x.title, "כלי טיס במשקל 25 ק״ג ומעלה"); assert.ok(x.text.includes("משקל זה הוא 25 ק״ג ומעלה") && x.text.includes("כבד — 25 ק״ג") && !/מעל 25/.test(x.title + x.text), x.text); assert.equal(byId(run(["קל"]), "h-mass"), undefined);
  const l = heightOnly(130, false), n = byId(l, "notam-req"); assert.deepEqual(ids(l), ["notam-req", "h-100", "h-50"]); assert.equal(ids(l).filter(i => i === "notam-req").length, 1);
  assert.ok(n.text.includes("ללא קשר עין") && n.text.includes("130 מ׳ עולה על 100 מ׳ (330 רגל)") && n.text.includes("תקנה 27") && n.text.includes("קשר עין ישיר במשך כל הטיסה")); assert.deepEqual(n.basis.map(b => b.quote), [EXPECT.R15, EXPECT.R04]);
  assert.equal(n.text.split("סעיף 7(ח)").length - 1, 1, "7(ח) מוזכר פעם אחת בהודעה");
});
test("מרחב אווירי: הקלט ל-ReqAirspace.check (מעגל / נתיב) ואפשרויות — airfieldScanM, nowMs, terrainMaxFt; ערכים לא תקינים נופלים לברירת המחדל", () => {
  let seen; const fake = { check(i, d, o) { seen = { i, d, o }; return CLEAR; } };
  const res = fakeRes(80, true, { airfields: [{ d: 5, type: "aerodrome", name: "n", icao: "LLXX" }] });
  A.compute(res, airData, cfg, { airspace: fake }); assert.deepEqual(seen.i, { area: { kind: "circle", lat: 32.1, lon: 34.8, R: 200 }, heightM: 80, airfields: res.airfields }); assert.equal(seen.d, airData);
  assert.deepEqual(seen.o, { airfieldScanM: cfg.thresholds.airfield_scan_m });
  A.compute(res, airData, cfg, { airspace: fake, airfieldScanM: 20000, nowMs: 1234, terrainMaxFt: 3500 }); assert.deepEqual(seen.o, { airfieldScanM: 20000, nowMs: 1234, terrainMaxFt: 3500 });
  A.compute(res, airData, cfg, { airspace: fake, airfieldScanM: -1, nowMs: "x", terrainMaxFt: NaN }); assert.deepEqual(seen.o, { airfieldScanM: cfg.thresholds.airfield_scan_m });
  A.compute(res, airData, cfg, { airspace: fake, nowMs: null, terrainMaxFt: "" }); assert.deepEqual(seen.o, { airfieldScanM: cfg.thresholds.airfield_scan_m }, "null / מחרוזת ריקה אינם nowMs / terrainMaxFt (היו הופכים ל-0)");
  A.compute(res, airData, cfg, { airspace: fake, nowMs: "1234", terrainMaxFt: 0 }); assert.deepEqual(seen.o, { airfieldScanM: cfg.thresholds.airfield_scan_m, nowMs: 1234, terrainMaxFt: 0 });
  A.compute(res, airData, {}, { airspace: fake }); assert.equal(seen.o.airfieldScanM, 15000, "בלי cfg — 15000");
  { const c2 = JSON.parse(JSON.stringify(cfg)); c2.thresholds.airfield_scan_m = 22000; A.compute(res, airData, c2, { airspace: fake }); assert.equal(seen.o.airfieldScanM, 22000, "airfield_scan_m מ-config"); }
  const pts = [[32.0985, 34.812], [32.0991, 34.8166]], rt = { kind: "route", pts, halfWidth: 150 };
  A.compute(fakeRes(80, true, { area: rt, R: 150 }), airData, cfg, { airspace: fake }); assert.deepEqual(seen.i.area, { kind: "route", pts, halfWidth: 150 });
  A.compute(fakeRes(80, true, { R: 0, inp: { heightM: 80, vlos: true, aircraft: [], area: rt, lat: 1, lon: 1 } }), airData, cfg, { airspace: fake }); assert.deepEqual(seen.i.area, { kind: "route", pts, halfWidth: 150 });
  // airCheck מחושב מראש => ReqAirspace לא נקרא
  seen = null; A.compute(res, airData, cfg, { airspace: fake, airCheck: CLEAR }); assert.equal(seen, null);
});
test("אינטגרציה עם ReqAirspace והנתונים האמיתיים (נקודת ירקון): CTR נתב״ג, שדה קרוב ו-TMA מעל פני הים; כל פריט תקין; res לא משתנה", () => {
  const { res } = realRes("yarkon"), before = JSON.stringify(res, (k, v) => (k === "P" ? undefined : v)), l = A.compute(res, airData, cfg, { rules09: zones.rules09.rules, nowMs: now.getTime() });
  assert.equal(JSON.stringify(res, (k, v) => (k === "P" ? undefined : v)), before, "res לא שונה");
  const c = byId(l, "air-controlled"); assert.ok(c && c.level === "notice" && /CTR/.test(c.text), "CTR"); assert.ok(c.basis[0].quote && c.basis[0].quote.startsWith("אסורה הטסת כטב"), "ציטוט 7(ד) מקובץ הפמ״ת");
  assert.ok(byId(l, "air-proxy") || byId(l, "air-amsl"), "שדה קרוב או TMA"); assert.deepEqual(A.sanitize(l), l, "כבר מנורמל"); assert.deepEqual(A.compute(res, airData, cfg, { rules09: zones.rules09.rules, nowMs: now.getTime() }), l, "דטרמיניסטי");
  for (const x of l) { assert.match(x.id, /^[A-Za-z0-9_.:-]{1,40}$/); assert.ok(["notice", "info"].includes(x.level)); assert.ok(x.title && x.text); }
  assert.ok(ids(l).includes("vlos-exempt") && ids(l).includes("h-50"), "גובה 60 מ׳ בקשר עין");
});
test("מרחב אווירי אמיתי: שם שדה עוין (HTML) בנתוני השדות עובר רק כטקסט — html() ו-reportRows() בורחים ממנו", () => {
  const { res } = realRes("yarkon"); res.airfields = (res.airfields || []).concat([{ d: 100, type: "aerodrome", name: HOSTILE, icao: "LL<b>", inactive: false, id: "w1" }]);
  const l = A.compute(res, airData, cfg, {}); assert.ok(l.length > 0);
  const h = A.html(l, {}), rows = A.reportRows(l, {}, cfg); for (const s of [h, ...rows.map(r => r[2])]) { assert.ok(!/<img|<script/i.test(s), s.slice(0, 200)); }
});

test("מחרוזות עוינות בתוצאת הבדיקה (שם, ICAO, מזהה, מקור, סיבה, הודעת כשל): בלי תווי בקרה / כיווניות, נחתכות, ובכל תצוגה — בריחה מלאה", () => {
  const evil = "<img src=x onerror=alert(1)>\u202eרוע\u0007\n\u2066\"'&" + "ארוך".repeat(60), cc = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/;
  const ar = airCk({ source: evil, reasons: [evil], ctr: [hit({ name: evil, id: "LL-CTR-" + evil })], atz: [hit({ type: "ATZ", name: evil, id: "A" })], tma: [hit({ type: "TMA", name: evil, id: "T" }), hit({ type: "TMA", name: evil, id: "T2", ground: false, floorFt: 1500 })],
    nearMargin: [hit({ name: "ב" + evil, id: "N", edgeM: 300 })], proxy: [{ name: evil, icao: evil, edgeM: 500 }] });   // שם הקרבה שונה משם הפגיעה (אותו שם = אותו פריט, לא מוצג שוב כקרבה)
  const l = withAir(ar, fakeRes(80, true), { airCheck: ar }); assert.deepEqual(airIds(l), ["air-controlled", "air-near", "air-proxy", "air-amsl"]); assert.ok(byId(l, "air-note"));
  for (const x of l) { assert.ok(!cc.test(x.title + x.text + JSON.stringify(x.basis).replace(/\\u[0-9a-f]{4}|\\n/gi, "")), x.id); assert.ok(x.text.length <= 1400 && x.basis.every(b => b.edition.length <= 120)); }
  assert.ok(byId(l, "air-controlled").text.length > 100); assert.ok(byId(l, "air-controlled").text.includes("<img src=x onerror=alert(1)>"), "בתוכן הנתונים הטקסט נשמר כטקסט רגיל (הבריחה בתצוגה)");
  const g = A.compute(fakeRes(80, true), airData, cfg, { airCheck: airCk({ controlled: null, gaps: [evil], reasons: [evil] }) }); assert.ok(!cc.test(byId(g, "air-unavailable").text) && byId(g, "air-unavailable").text.includes("onerror=alert(1)"));
  const f = A.compute(fakeRes(80, true), airData, cfg, { airCheck: { ok: false, error: "x", message: evil } }); assert.ok(!cc.test(byId(f, "air-unavailable").text) && byId(f, "air-unavailable").text.length < 600);
  for (const list of [l, g, f]) { const h = A.html(list, {}), rr = A.reportRows(list, {}, cfg).map(r => r[2]).join("\n"); for (const out of [h, rr]) { assert.ok(!/<img|<script/i.test(out) && out.replace(/<\/?bdi[^>]*>/g, "").includes("&lt;img src=x"), "בריחה"); assert.ok(!cc.test(out.replace(/\n/g, " ")), "בלי תווי בקרה בפלט"); } assert.deepEqual([...h.matchAll(/data-adv="([^"]*)"/g)].map(m => m[1]), list.filter(x => !x.pageOnly).map(x => x.id)); }
});

/* =============== ציטוטי הדגל, אישורים וסיכום =============== */
test("compute: דגל כבוי => []; מפתח חסר = פעיל; compute אינו זורק על קלט פגום ותמיד מחזיר מערך", () => {
  const off = JSON.parse(JSON.stringify(cfg)); off.features = Object.assign({}, off.features, { advisories: false });
  assert.deepEqual(A.compute(fakeRes(120, false), airData, off, { airCheck: airCk({ ctr: [hit()] }) }), []); assert.equal(A.enabled(off), false);
  for (const c of [cfg, {}, null, undefined, { features: {} }, { features: { advisories: true } }, { features: { advisories: 0 } }, { features: null }]) assert.equal(A.enabled(c), true, JSON.stringify(c));
  assert.ok(A.compute(fakeRes(120, false), airData, { features: {} }, { airCheck: CLEAR }).length > 0);
  for (const res of [null, undefined, {}, { inp: null }, { inp: {} }, "x", 5, [], { inp: { get heightM() { throw new Error("g"); } } }, { inp: { heightM: 90, vlos: true }, zones: { get inside() { throw new Error("z"); } } }])
    for (const c of [cfg, null, "x", { thresholds: null, sora: 5 }]) for (const o of [undefined, null, [], "x", { airCheck: CLEAR }, { airspace: 5 }, { rules09: 7 }]) { let l; assert.doesNotThrow(() => { l = A.compute(res, airData, c, o); }); assert.ok(Array.isArray(l)); for (const x of l) assert.ok(x.id && (x.level === "info" || x.level === "notice")); }
  // res פגום: הבדיקה נכשלת בכל חלק => הודעות info ״לא בוצעה״ (לא שתיקה)
  const bad = A.compute(null, airData, cfg, {}); assert.deepEqual(ids(bad), ["air-unavailable", "height-unavailable"]); assert.ok(bad.every(x => x.level === "info" && x.basis.length === 0));
  assert.deepEqual(ids(A.compute(null, null, cfg, { airCheck: CLEAR })), ["air-note", "height-unavailable"]);
});
test("summary: מונה רק הודעות הניתנות לאישור; משפט האחריות רק כשיש הודעה שלא אושרה; ack עוין לא נספר", () => {
  const l = heightOnly(120, false), ack = list => A.summary(list, {});
  const s0 = ack(l); assert.deepEqual(s0.unacked, ["notam-req", "h-100", "h-50"]); assert.deepEqual(s0.acked, []); assert.equal(s0.total, 3, "days-note (pageOnly) לא נספר"); assert.equal(s0.text, SENTENCE);
  const s1 = A.summary(l, { "notam-req": true, "h-100": true, "h-50": true }); assert.deepEqual(s1.acked, ["notam-req", "h-100", "h-50"]); assert.deepEqual(s1.unacked, []); assert.equal(s1.text, "");
  const s2 = A.summary(l, { "notam-req": true, "days-note": true, "nope": true }); assert.deepEqual(s2.acked, ["notam-req"]); assert.deepEqual(s2.unacked, ["h-100", "h-50"]); assert.equal(s2.text, SENTENCE);
  // רק pageOnly בלי אישור — אין מה לאשר
  const only = l.filter(x => x.id === "days-note"); const so = A.summary(only, {}); assert.deepEqual(so, { total: 0, acked: [], unacked: [], text: "" });
  assert.deepEqual(A.summary([], {}), { total: 0, acked: [], unacked: [], text: "" }); assert.deepEqual(A.summary(null, null), { total: 0, acked: [], unacked: [], text: "" });
  // ack עוין: ערכים שאינם true בדיוק, אב-טיפוס, מערכים, מחרוזות
  for (const a of [{ "notam-req": "true" }, { "notam-req": 1 }, { "notam-req": "yes" }, { "notam-req": {} }, { "notam-req": null }, Object.create({ "notam-req": true }), JSON.parse('{"__proto__":{"notam-req":true}}'), ["notam-req"], "notam-req", 5, null, undefined, true]) assert.deepEqual(A.summary(l, a).acked, [], JSON.stringify(a));
  assert.equal(A.summary(l, { "notam-req": true }).acked[0], "notam-req");
  // המשפט נקרא מ-config (advisories.sentence), נחתך ל-400, בלי תווי בקרה; ריק => ברירת המחדל
  assert.equal(A.summary(l, {}, { advisories: { sentence: "משפט מותאם" } }).text, "משפט מותאם"); assert.equal(A.summary(l, {}, { advisories: { sentence: "  " } }).text, SENTENCE); assert.equal(A.summary(l, {}, { advisories: { sentence: 5 } }).text, SENTENCE); assert.equal(A.summary(l, {}, { advisories: "x" }).text, SENTENCE);
  const long = A.summary(l, {}, { advisories: { sentence: "א".repeat(1000) + "\u202e" } }).text; assert.ok(long.length === 400 && !/\u202e/.test(long));
  assert.equal(A.sentence(cfg), cfg.advisories && cfg.advisories.sentence ? cfg.advisories.sentence.replace(/\s+/g, " ").trim() : SENTENCE);
});
test("משפט האחריות זהה לנוסח שבמפרט ולנוסח sora.override_declaration שב-config (אם קיים); ו-DECLARATION לא השתנתה", () => {
  assert.equal(A.TEXT.sentence, SENTENCE); assert.equal(A.sentence({}), SENTENCE);
  if (cfg.sora && cfg.sora.override_declaration && cfg.sora.override_declaration.text) assert.equal(cfg.sora.override_declaration.text, SENTENCE);
  // ההצהרה שהשרת מצמיד (declOf_ ב-Code.gs בודק רק פורמט גרסה YYYY-MM-DD וחותמת ISO) — הנוסח והגרסה מוצמדים
  assert.equal(O.DECLARATION.version, "2026-10-19"); assert.match(O.DECLARATION.version, /^\d{4}-\d{2}-\d{2}$/); assert.equal(O.DECLARATION.title, "הצהרה ואישור המבקש"); assert.equal(O.DECLARATION.paragraphs.length, 3);
  assert.equal(sha(JSON.stringify(O.DECLARATION)), "6df2be69120f1dbf"); assert.ok(!JSON.stringify(O.DECLARATION).includes(SENTENCE.slice(0, 30)), "משפט ההודעות אינו בתוך ההצהרה");
  const rec = O.declarationRecord(new Date(Date.UTC(2026, 11, 1))); assert.equal(rec.version, "2026-10-19"); assert.equal(rec.text, O.DECLARATION.paragraphs.join("\n")); assert.equal(O.declarationRecord(null), null);
  assert.equal(sha(O.reviewText(new Date(0)).replace(/^[^"]*?את ״/, "")), "3db225c05a5aecda");
});
test("pruneAck / carryAck / signature: אישור נשמר רק להודעה שלא השתנתה; pageOnly אינו נשמר; מזהה חדש או שהוסר לא נגרר", () => {
  const l = heightOnly(120, false), ack = { "notam-req": true, "h-100": true, "days-note": true, "nope": true, "h-50": "true" };
  assert.deepEqual(A.pruneAck(l, ack), { "notam-req": true, "h-100": true }); assert.deepEqual(A.pruneAck([], ack), {}); assert.deepEqual(A.pruneAck(l, null), {}); assert.deepEqual(A.pruneAck(null, ack), {});
  assert.deepEqual(A.carryAck(l, l, ack), { "notam-req": true, "h-100": true });
  // גובה 120 -> 130: הטקסט של notam-req ושל h-100 משתנה (הגובה בטקסט) — נדרש סימון מחדש
  const l130 = heightOnly(130, false); assert.deepEqual(A.carryAck(l, l130, ack), {}); assert.notEqual(A.signature(l), A.signature(l130));
  // שינוי שאינו נוגע בהודעה (h-50 בלבד) — האישורים של האחרות נשמרים
  const swap = l.map(x => (x.id === "h-50" ? Object.assign({}, x, { text: x.text + " שינוי" }) : x)); assert.deepEqual(A.carryAck(l, swap, { "h-50": true, "h-100": true }), { "h-100": true });
  // רמה שונה => לא נשמר
  assert.deepEqual(A.carryAck(l, l.map(x => (x.id === "h-100" ? Object.assign({}, x, { level: "info" }) : x)), { "h-100": true }), {});
  // הודעה שנעלמה / הופיעה
  assert.deepEqual(A.carryAck(l, l.filter(x => x.id !== "h-100"), ack), { "notam-req": true }); assert.deepEqual(A.carryAck(l.filter(x => x.id !== "h-100"), l, { "h-100": true }), {});
  assert.deepEqual(A.carryAck(null, l, ack), {}); assert.deepEqual(A.carryAck(l, null, ack), {}); assert.deepEqual(A.carryAck(l, l, null), {});
  assert.equal(A.signature(l), A.signature(JSON.parse(JSON.stringify(l)).map(x => Object.assign(x, { ack: true }))), "ack אינו חלק מהטביעה"); assert.equal(A.signature([]), A.signature(null)); assert.match(A.signature(l), /^[0-9a-f]{8}$/);
});
test("sanitize: מזהה לא חוקי / __proto__ / כפול נזרק, אורכים נחתכים, תווי בקרה וכיווניות מוסרים, לכל היותר 20 הודעות, שדות לא מוכרים נזרקים", () => {
  const ok = o => Object.assign({ id: "a", kind: "height", level: "info", title: "כותרת", text: "טקסט", basis: [] }, o);
  const l = A.sanitize([ok(), ok({ id: "a", title: "כפול" }), ok({ id: "__proto__" }), ok({ id: "" }), ok({ id: "a b" }), ok({ id: "<x>" }), ok({ id: "x".repeat(41) }), ok({ id: "x".repeat(40) }), ok({ id: 5 }), ok({ title: "", text: "" , id: "e" }), null, 5, "s", [], ok({ id: "lv", level: "weird", kind: "weird" })]);
  assert.deepEqual(ids(l), ["a", "x".repeat(40), "lv"]); assert.equal(byId(l, "a").title, "כותרת"); assert.equal(byId(l, "lv").level, "info"); assert.equal(byId(l, "lv").kind, "height");
  const many = Array.from({ length: 50 }, (_, i) => ok({ id: "i" + i })); assert.equal(A.sanitize(many).length, 20);
  const big = A.sanitize([ok({ title: "ת".repeat(500), text: "ט".repeat(5000), basis: Array.from({ length: 10 }, () => ({ doc: "ד", quote: "צ".repeat(4000) })) })])[0]; assert.equal(big.title.length, 160); assert.equal(big.text.length, 1400); assert.equal(big.basis.length, 6); assert.equal(big.basis[0].quote.length, 1500); assert.ok(big.text.endsWith("…"));
  const dirty = A.sanitize([ok({ title: "א\u0000ב\u202eג\u200fד\u2066ה\n\tו", text: "ז\u0007ח\u009fט", basis: [{ doc: "ד\u202e", short: "\u0001ש", section: "ס\u2067", edition: "ע", quote: "צ\u200e" }, null, { doc: "", short: "", section: "" }, "x"] })])[0];
  assert.ok(!/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/.test(JSON.stringify(dirty).replace(/\\u[0-9a-f]{4}/gi, m => String.fromCharCode(parseInt(m.slice(2), 16)))), JSON.stringify(dirty)); assert.equal(dirty.title, "א ב ג ד ה ו"); assert.equal(dirty.basis.length, 1);
  assert.deepEqual(A.sanitize(undefined), []); assert.deepEqual(A.sanitize({}), []);
  assert.deepEqual(Object.keys(A.sanitize([ok({ extra: "x", onclick: "y", pageOnly: "yes" })])[0]).sort(), ["ack", "basis", "id", "kind", "level", "short", "text", "title"]);   // pageOnly רק כ-true בוליאני
  assert.equal(A.sanitize([ok({ pageOnly: true })])[0].pageOnly, true);
});

/* =============== הצגה: html() ו-reportRows() — בריחה, מבנה, סטטוסים =============== */
const hostileList = () => [
  { id: "air-controlled", kind: "airspace", level: "notice", title: HOSTILE + "T", text: "אזור ב-" + HOSTILE + " ושם CTR LLBG-12", basis: [{ doc: HOSTILE + "D", short: HOSTILE + "S", section: HOSTILE + "C", edition: HOSTILE + "E", quote: HOSTILE + "Q" }] },
  { id: "h-50", kind: "height", level: "info", title: "גובה", text: "טקסט <b>מודגש</b> & 5 > 3", basis: [] },
  { id: "days-note", kind: "height", level: "info", title: "ימים", text: "הערה", basis: [], pageOnly: true }
];
test("html(): מבנה הפאנל — תיבת סימון לכל הודעה (data-adv), checked רק כשאושרה, בלי מטפלי אירועים בשורה; pageOnly לא מוצג; רשימה ריקה => מחרוזת ריקה", () => {
  const l = heightOnly(120, false), lp = withAir(CLEAR, fakeRes(120, false)), h = A.html(lp, { "notam-req": true });   // lp: כולל את air-note (pageOnly)
  assert.match(h, /^<section class="adv-panel"/); assert.ok(h.includes(">" + A.TEXT.section + "<") && h.includes(A.TEXT.checkbox) && h.includes(A.TEXT.intro));
  const boxes = [...h.matchAll(/<input type="checkbox" aria-labelledby="[^"]*" data-adv="([^"]*)"( checked)?>/g)]; assert.deepEqual(boxes.map(m => m[1]), ["notam-req", "h-100", "h-50"]); assert.deepEqual(boxes.map(m => !!m[2]), [true, false, false]);
  assert.ok(!h.includes('data-adv="air-note"') && !h.includes(byId(lp, "air-note").title), "pageOnly (air-note) לא בפאנל");
  assert.equal((h.match(/<li /g) || []).length, 3); assert.ok(h.includes("adv-notice") && h.includes("adv-info")); assert.ok(h.includes("1 מתוך 3 הודעות סומנו") && h.includes(A.TEXT.footUnacked));
  { const foot = h.slice(h.lastIndexOf('<p class="adv-foot">')); assert.equal(foot, '<p class="adv-foot">1 מתוך 3 הודעות סומנו. הודעות שלא סומנו הן באחריותו המלאה של המבקש.</p></section>', "תחתית הפאנל: משפט תקין, בלי מקף כפול"); assert.ok(!/ — | - |--/.test(foot)); }
  assert.ok(!/<[^>]+\son[a-z]+\s*=/i.test(h), "בלי on*="); assert.ok(!/<script|javascript:/i.test(h) && !/style\s*=/.test(h));
  assert.ok(h.includes("<details class=\"adv-src\">") && h.includes(EXPECT.R15.replace(/"/g, "&quot;")), "הציטוט בתוך details, בריחה של גרשיים");
  const all = A.html(lp, { "notam-req": true, "h-100": true, "h-50": true }); assert.ok(all.includes("3 מתוך 3 הודעות סומנו") && !all.includes(A.TEXT.footUnacked) && all.endsWith('3 מתוך 3 הודעות סומנו.</p></section>') && (all.match(/ checked>/g) || []).length === 3);
  assert.equal(A.html([], {}), ""); assert.equal(A.html(null, {}), ""); assert.equal(A.html(lp.filter(x => x.pageOnly), {}), ""); assert.equal(A.html(undefined), "");
});
test("html(): כל מחרוזת דינמית (כותרת, טקסט, מקור, מהדורה, ציטוט) נמלטת; אין תג זר; מזהה עוין לא נכנס לתכונה", () => {
  const l = hostileList().concat([{ id: "bad id\"onmouseover=\"x", kind: "height", level: "info", title: "ת", text: "ט", basis: [] }, { id: "ok\"x", kind: "height", level: "info", title: "ת", text: "ט", basis: [] }]);
  const h = A.html(l, {}); assert.ok(!/<img|<script/i.test(h), h.slice(0, 300)); assert.ok(h.includes("&lt;img"));
  assert.ok(h.includes("&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;amp;&lt;script&gt;alert(2)&lt;/script&gt;"), "הנוסח העוין נמלט בדיוק");
  assert.ok(h.replace(/<\/?bdi[^>]*>/g, "").includes("&lt;b&gt;מודגש&lt;/b&gt; &amp; 5 &gt; 3")); assert.ok(!h.includes("onmouseover") && !h.includes('bad id') && !h.includes('ok"x'), "מזהים לא חוקיים נזרקו");
  assert.deepEqual([...h.matchAll(/data-adv="([^"]*)"/g)].map(m => m[1]), ["air-controlled", "h-50"]);
  // ספירת תגים (בלי <bdi>): אותו מבנה כמו ברשימה תמימה — שום נוסח עוין לא הוסיף אלמנט
  const calm = A.html(hostileList().map(x => Object.assign({}, x, { title: "ת", text: "ט", basis: x.basis.map(() => ({ doc: "ד", short: "ש", section: "ס", edition: "ע", quote: "צ" })) })), {});
  const tags = s => (s.replace(/<\/?bdi[^>]*>/g, "").match(/<[a-z/][^>]*>/gi) || []).length; assert.ok(tags(h) > 20); assert.equal(tags(h), tags(calm));
});
test("html(): פונקציית esc שהועברה היא זו שבשימוש על כל מחרוזת דינמית (מרגל); ללא esc — ברירת מחדל בטוחה; esc שמחזיר לא-מחרוזת לא שובר", () => {
  const seen = new Set(); const spy = s => { seen.add(String(s)); return "[[" + C.esc(String(s)) + "]]"; };
  const l = hostileList(), h = A.html(l, { "h-50": true }, spy); for (const s of [l[0].title, l[0].text.slice(0, 5), l[0].basis[0].quote, l[1].title]) assert.ok([...seen].some(x => x.includes(s.slice(0, 10))), s.slice(0, 20));
  assert.ok(h.includes("[[") && !/<img/.test(h)); assert.ok(!h.replace(/\[\[[^\]]*\]\]/g, "").includes("אזור ב-"), "הטקסט עבר דרך ה-esc שהועבר");
  assert.ok(!/<img|<script/.test(A.html(l, {}))); assert.ok(!/<img|<script/.test(A.html(l, {}, null))); assert.doesNotThrow(() => A.html(l, {}, () => 5)); assert.doesNotThrow(() => A.html(l, {}, () => undefined));
  assert.ok(!/<img|<script/.test(A.reportRows(l, {}, cfg).map(r => r[2]).join("")));
});
test("CSS: מכסה כל מחלקת adv-* שבפאנל, בלי טעינה חיצונית", () => {
  const h = A.html(heightOnly(120, false).concat(withAir(airCk({ ctr: [hit()] }))), {}), cls = new Set([...h.matchAll(/class="([^"]+)"/g)].flatMap(m => m[1].split(/\s+/)).filter(c => c.startsWith("adv-")));
  assert.ok(cls.size >= 10); for (const c of cls) assert.ok(A.CSS.includes("." + c), c); assert.ok(!/url\(|@import|expression\(|<\/?style/i.test(A.CSS)); assert.ok(A.CSS.includes("var(--"), "משתני העיצוב הקיימים");
});
test("ltrHtml: אסימונים לטיניים בתוך <bdi dir='ltr'>, כל השאר נמלט", () => {
  const E = C.esc; assert.equal(A.ltrHtml("CTR נתב״ג LLBG", E), "<bdi dir='ltr'>CTR</bdi> נתב״ג <bdi dir='ltr'>LLBG</bdi>");
  assert.equal(A.ltrHtml("Ben-Gurion TMA - Southern Beach Sector (מ-2,000)", E), "<bdi dir='ltr'>Ben-Gurion TMA - Southern Beach Sector</bdi> (מ-<bdi dir='ltr'>2,000</bdi>)", "אלפים: מספר אחד, לא ״2״ + ״000״ (שני bdi מבודדים מוצגים מימין לשמאל כ-״000,2״)");
  assert.equal(A.ltrHtml("<b>X</b> & \"y\"", E), "&lt;<bdi dir='ltr'>b</bdi>&gt;<bdi dir='ltr'>X</bdi>&lt;/<bdi dir='ltr'>b</bdi>&gt; &amp; &quot;<bdi dir='ltr'>y</bdi>&quot;", "גם אות לטינית בתוך ״תג״ מוצג כטקסט"); assert.equal(A.ltrHtml(null, E), ""); assert.equal(A.ltrHtml("", E), "");
  assert.ok(!/<script/.test(A.ltrHtml("<script>alert(1)</script>", E)));
});
test("reportRows(): שורת פתיחה + שורה לכל הודעה; סטטוס לכל הודעה (סומן / לא אושר / לידיעה בלבד); משפט האחריות רק כשיש הודעה שלא אושרה; בריחה מלאה", () => {
  const l = withAir(CLEAR, fakeRes(120, false)), ack = { "notam-req": true, "h-100": true }, rows = A.reportRows(l, ack, cfg), at = id => rows[1 + ids(l).indexOf(id)];
  assert.deepEqual(ids(l), ["air-note", "notam-req", "h-100", "h-50"]); assert.equal(rows.length, 1 + l.length); for (const r of rows) { assert.equal(r.length, 3); assert.ok(typeof r[0] === "string" && typeof r[1] === "string" && typeof r[2] === "string"); }
  for (const frag of ["אינן חוסמות", "אינן חלק מהטופס הרשמי", "״ראיתי / קיבלתי אישור״ אופציונלי", "נרשמת כאחריותו המלאה של המבקש"]) assert.ok(rows[0][2].includes(frag), frag);
  assert.equal(rows[0][0], "הודעות ותזכורות לידיעת המבקש"); assert.equal(rows[0][1], "—"); assert.ok(rows[0][2].includes("4 הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ בשתי הודעות · הודעה אחת לא אושרה על ידי המבקש · הודעה אחת לידיעה בלבד"), rows[0][2]);
  assert.ok(rows[0][2].includes(A.TEXT.intro) && rows[0][2].includes(A.TEXT.sentenceLead) && rows[0][2].includes("״" + SENTENCE + "״"));
  const st = id => plain(at(id)[2]); assert.ok(st("notam-req").includes("המבקש סימן: ראיתי / קיבלתי אישור") && !st("notam-req").includes("לא אושר")); assert.ok(st("h-50").includes("לא אושר על ידי המבקש — באחריותו המלאה")); assert.ok(st("air-note").includes("לידיעה בלבד") && !st("air-note").includes("לא אושר") && !st("air-note").includes("המבקש סימן: ראיתי / קיבלתי אישור"));
  assert.equal(at("notam-req")[0], byId(l, "notam-req").title); assert.ok(at("notam-req")[1].includes("פמ״ת ב-09 סעיף 7(ח)") && !/<|&lt;/.test(at("notam-req")[1]), "עמודת המקור טקסט רגיל");
  assert.ok(at("notam-req")[2].includes("<b>המבקש סימן: ראיתי / קיבלתי אישור</b>") && at("notam-req")[2].includes(EXPECT.R15.replace(/"/g, "&quot;")), "הציטוט המלא בשורה (בלי rules09 / ctx: הנוסח מודפס כאן)"); assert.ok(plain(at("notam-req")[2]).includes(EXPECT.R15));
  // הכל אושר => אין משפט; אין הודעות => []
  const allAck = A.reportRows(l, { "notam-req": true, "h-100": true, "h-50": true }, cfg); assert.ok(!allAck[0][2].includes(A.TEXT.sentenceLead) && !allAck[0][2].includes(SENTENCE) && allAck[0][2].includes("4 הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ ב-3 הודעות · אין הודעה שלא אושרה על ידי המבקש · הודעה אחת לידיעה בלבד"));
  assert.deepEqual(A.reportRows([], {}, cfg), []); assert.deepEqual(A.reportRows(null, {}, cfg), []);
  // משפט מותאם מ-config, עם בריחה
  assert.ok(A.reportRows(l, {}, { advisories: { sentence: "משפט <b>מותאם</b>" } })[0][2].includes("״משפט &lt;b&gt;מותאם&lt;/b&gt;״"));
  // בלי ack בכלל: כולם לא אושרו
  assert.ok(A.reportRows(l, undefined, cfg)[0][2].includes("4 הודעות ותזכורות: המבקש לא סימן אף הודעה · 3 הודעות לא אושרו על ידי המבקש · הודעה אחת לידיעה בלבד"));
});
test("reportRows(): נוסח עוין בכל שדה — אין תג זר בתא התוצאה; הכותרת והמקור כטקסט רגיל; ציטוט שחזר מוצג כהפניה (בלי כפילות)", () => {
  const rows = A.reportRows(hostileList(), {}, cfg); for (const r of rows) assert.ok(!/<img|<script|onerror=/i.test(r[2]) || /&lt;/.test(r[2])); assert.ok(!rows.map(r => r[2]).join("").match(/<img|<script/i));
  assert.ok(rows[1][2].includes("&lt;img src=x onerror=alert(1)&gt;")); assert.equal(rows[1][0].includes("<img"), true, "כותרת: טקסט רגיל (esc אצל המציג)"); assert.ok(!rows[1][0].includes("\u202e"));
  const l = withAir(airCk({ ctr: [hit()], proxy: [{ name: "ש", icao: "LLXX", edgeM: 100 }] }), null, { rules09: R09 }), rr = A.reportRows(l, {}, cfg), all = rr.map(r => r[2]).join("\n");
  assert.equal(all.split(EXPECT.R12_b1.replace(/"/g, "&quot;")).length - 1, 1, "הציטוט המלא מודפס פעם אחת"); assert.ok(all.includes("הציטוט מופיע למעלה")); assert.ok(all.includes(EXPECT.R12_a1.replace(/"/g, "&quot;")));
  assert.equal(all.split(R09T("7ד").replace(/"/g, "&quot;")).length - 1, 1, "נוסח 7(ד) (שמופיע בשתי הודעות) מודפס פעם אחת"); assert.equal(all.split("הציטוט מופיע למעלה").length - 1, 1);
  const dup = { id: "d1", kind: "height", level: "info", title: "כפול", text: "טקסט", basis: [{ doc: "מסמך", short: "קצר", section: "סעיף 1", edition: "מהדורה א" }, { doc: "מסמך", short: "קצר", section: "סעיף 1", edition: "מהדורה א" }, { doc: "מסמך", short: "קצר", section: "סעיף 2", edition: "מהדורה א" }] };
  const dd = A.reportRows([dup], {}, cfg), dr = dd[1]; assert.equal(dr[1], "קצר סעיף 1 · קצר סעיף 2"); assert.equal(dd[0][2].split("קצר — מהדורה א").length - 1, 1, "המהדורה מוצגת פעם אחת — בשורת הפתיחה"); assert.ok(!dr[2].includes("מהדורה"));
  // מקורות בעמודה נפרדת בלי כפילות; מהדורות בשורה קטנה
  assert.ok(!/(פמ״ת ב-09 סעיף 7\(ד\)).*\1/.test(rr[1][1])); assert.ok(rr[0][2].includes("מהדורות: ") && rr[0][2].includes("עדכון 1/26") && rr.slice(1).every(r => !r[2].includes("מהדורות: ")), "המהדורות פעם אחת, בשורת הפתיחה");
});

/* =============== output.js: מודל Word / דף הבדיקות =============== */
const hashModel = m => { const c = JSON.parse(JSON.stringify(m)); delete c.footer; delete c.formFooter; return sha(JSON.stringify(c)); };
const cases = [["yarkon", {}], ["yarkon", { radius: 1500 }], ["hula", { lat: 33.09, lon: 35.6, radius: 300 }], ["metula", { lat: 33.279, lon: 35.578, radius: 100 }], ["nitzana", { lat: 30.887, lon: 34.424, radius: 100 }]];
const PTS = [[32.0985, 34.8120], [32.0991, 34.8166], [32.1002, 34.8200], [32.1030, 34.8215]];
const allCases = () => cases.map(([fx, over]) => { const data = mkData(fx); return [fx + "/" + (over.radius || 200), data, C.analyze(Object.assign({}, base, over), data, cfg, now)]; }).concat([(() => { const a = { kind: "route", pts: C.roundPts(PTS), halfWidth: 150 }, inp = Object.assign({}, base, { area: a, lat: C.routeInfo(a.pts).anchor[0], lon: C.routeInfo(a.pts).anchor[1] }); delete inp.radius; const data = mkData("yarkon"); return ["route", data, C.analyze(inp, data, cfg, now)]; })()]);
const modelOf = (res, data, o) => O.docxModel(res, data, cfg, Object.assign({ now, includeChecks: true, adv: true, review: "אושר" }, o || {}));
const loadOut = adv => { const src = fs.readFileSync(path.join(ROOT, REQ, "js/output.js"), "utf8"), mod = { exports: {} }; new Function("module", "require", src)(mod, n => { if (n === "./core.js") return C; if (n === "./advisory.js" && adv !== undefined) { if (adv instanceof Error) throw adv; return adv; } throw new Error("Cannot find module " + n); }); return mod.exports; };

test("בלי הודעות הפלט זהה: docxModel עם opts הודעות ריק / חסר / דגל כבוי / מודול חסר או זורק שווה למודל שנבנה מחדש ללא כל אפשרות הודעות (לא טביעת אצבע קבועה); מעגל בחמש נקודות ונתיב", () => {
  // ההשוואה היא מול מודל טרי מהקוד הנוכחי — שינוי לגיטימי בדף הבדיקות (כמו הערת 5 מול 7 ימי עבודה) אינו שובר; טביעת האצבע של הפלט שלפני ההודעות נשמרת ב-core.test.mjs (PB_GOLD)
  for (const [name, data, res] of allCases()) {
    const fresh = O.docxModel(res, data, cfg, { now, includeChecks: true, adv: true, review: "אושר" }), freshOff = O.docxModel(res, data, cfg, { now, includeChecks: false }), on = hashModel(fresh), off = hashModel(freshOff);
    assert.ok(!JSON.stringify(fresh).includes("הודעות ותזכורות לידיעת המבקש") && fresh.checks.length > 5, name + ": המודל הטרי ללא הסעיף ועם דף בדיקות");
    const advs = A.compute(res, airData, cfg, {}), offCfg = JSON.parse(JSON.stringify(cfg)); offCfg.features = Object.assign({}, offCfg.features, { advisories: false });
    // גם עם opts.advisories ריק / חסר / לא מערך — אותו מודל בדיוק
    for (const o of [{ advisories: [] }, { advisories: null }, { advisories: "x" }, { advisories: {} }, { advisoryAck: { "notam-req": true } }, {}]) assert.equal(hashModel(modelOf(res, data, o)), on, name + " " + JSON.stringify(o));
    // דגל כבוי: ההודעות לא נכנסות (הדגל נקרא ב-A.enabled(cfg) של docxModel)
    assert.equal(hashModel(O.docxModel(res, data, offCfg, { now, includeChecks: true, adv: true, review: "אושר", advisories: advs, advisoryAck: {} })), hashModel(O.docxModel(res, data, offCfg, { now, includeChecks: true, adv: true, review: "אושר" })), name + " דגל כבוי");
    // דף בדיקות כבוי: ההודעות לא מוצגות
    { const mo = O.docxModel(res, data, cfg, { now, includeChecks: false, advisories: advs, advisoryAck: {} }), a = Object.assign({}, mo), b = Object.assign({}, freshOff); assert.equal(mo.includeChecks, false); delete a.checks; delete b.checks; assert.deepEqual(a, b, name + ": includeChecks כבוי — כל המודל מלבד שורות הדף זהה (הדף עצמו אינו מוצג)"); }
    // מודול ההודעות חסר / זורק: אותו מודל כמו הטרי
    for (const adv of [undefined, new Error("boom")]) assert.equal(hashModel(loadOut(adv).docxModel(res, data, cfg, { now, includeChecks: true, adv: true, review: "אושר", advisories: advs, advisoryAck: {} })), on, name + " מודול חסר");
    assert.ok(advs.length > 0, name + ": יש הודעות");
  }
});
test("עם הודעות: שורות נוספות רק בסוף דף הבדיקות; כל שאר המודל (טופס נספח ג׳, מייל, תמונות, הצהרה) זהה בייט-בבייט", () => {
  for (const [name, data, res] of allCases()) {
    const advs = A.compute(res, airData, cfg, { rules09: zones.rules09.rules }), ack = { [advs.find(x => !x.pageOnly).id]: true };
    const m0 = modelOf(res, data), m1 = modelOf(res, data, { advisories: advs, advisoryAck: ack }), extra = O.advisoryRows({ advisories: advs, advisoryAck: ack }, cfg, data);
    assert.equal(extra.length, 1 + advs.length, name); assert.deepEqual(m1.checks.slice(0, m0.checks.length), m0.checks, name + ": שורות הבדיקות הקיימות לא השתנו"); assert.deepEqual(m1.checks.slice(m0.checks.length), extra);
    assert.equal(m1.checks[m0.checks.length][0], "הודעות ותזכורות לידיעת המבקש"); assert.equal(m1.checks.length, m0.checks.length + 1 + advs.length);
    const a = Object.assign({}, m0), b = Object.assign({}, m1); delete a.checks; delete b.checks; assert.deepEqual(b, a, name + ": שאר המודל זהה");
    assert.deepEqual(m1.rows, m0.rows, "שדות נספח ג׳"); assert.equal(sha(JSON.stringify(O.buildForm(res, cfg))), sha(JSON.stringify(O.buildForm(res, cfg))));
    assert.ok(!JSON.stringify(m1.rows).includes("הודעות ותזכורות") && !JSON.stringify(m1.submission).includes("הודעות ותזכורות") && !JSON.stringify(m1.review).includes("הודעות ותזכורות"));
    for (const r of extra) assert.equal(r.length, 3);
  }
  // המייל והטופס אינם מושפעים (אין opts שלהם להודעות)
  const [, data, res] = allCases()[0]; assert.ok(!JSON.stringify(O.mail(res, cfg)).includes("הודעות ותזכורות")); assert.ok(!JSON.stringify(O.buildForm(res, cfg)).includes("הודעות ותזכורות"));
});
test("סטטוסים ומשפט האחריות במודל: סומן אישור / לא אושר על ידי המבקש — באחריותו המלאה; המשפט רק כשיש הודעה שלא אושרה", () => {
  const [, data, res] = allCases()[0], advs = heightOnly(120, false), mk = ack => modelOf(res, data, { advisories: advs, advisoryAck: ack }), rowsOf = m => m.checks.slice(m.checks.length - 1 - advs.length), rowsOf2 = (m, l) => m.checks.slice(m.checks.length - 1 - l.length);
  const none = rowsOf(mk({})), some = rowsOf(mk({ "notam-req": true })), all = rowsOf(mk({ "notam-req": true, "h-100": true, "h-50": true }));
  assert.ok(none[0][2].includes(SENTENCE) && some[0][2].includes(SENTENCE) && !all[0][2].includes(SENTENCE)); assert.ok(none.slice(1, 4).every(r => plain(r[2]).includes("לא אושר על ידי המבקש — באחריותו המלאה")) && !none.some(r => plain(r[2]).includes("סומן אישור") && r !== none[0]));
  assert.ok(plain(some[1][2]).includes("המבקש סימן: ראיתי / קיבלתי אישור") && plain(some[2][2]).includes("לא אושר על ידי המבקש")); assert.ok(all.slice(1, 4).every(r => plain(r[2]).includes("המבקש סימן: ראיתי / קיבלתי אישור") && !plain(r[2]).includes("לא אושר")));
  { const w = withAir(CLEAR, fakeRes(120, false)), rw = rowsOf2(modelOf(res, data, { advisories: w, advisoryAck: {} }), w); assert.ok(plain(rw[1][2]).includes("לידיעה בלבד") && !plain(rw[1][2]).includes("לא אושר"), "air-note: לידיעה בלבד (אינו ניתן לאישור)"); }
  // המשפט במודל הוא נוסח ה-config כשהוגדר
  const c2 = JSON.parse(JSON.stringify(cfg)); c2.advisories = { sentence: "נוסח אחר מה-config" }; assert.ok(O.docxModel(res, data, c2, { now, includeChecks: true, advisories: advs, advisoryAck: {} }).checks.some(r => r[2].includes("נוסח אחר מה-config")));
  assert.ok(!JSON.stringify(O.DECLARATION).includes("נוסח אחר"));
});
test("שורות המודל (docxModel) עוברות esc: נוסח עוין בהודעות לא מגיע ל-HTML של שורת התוצאה, ובמודל Word הוא מופיע כטקסט", () => {
  const [, data, res] = allCases()[0], hl = hostileList().map(x => Object.assign(x, { id: "x-" + x.id })), m = modelOf(res, data, { advisories: hl, advisoryAck: {} }), extra = m.checks.slice(-1 - hl.length);
  assert.equal(extra.length, 1 + hl.length); for (const r of extra) assert.ok(!/<img|<script/i.test(r[2]), r[0]); assert.ok(extra[1][2].includes("&lt;"));
  assert.ok(O.advisoryRows({ advisories: hl, advisoryAck: {} }, cfg).every(r => !/<img|<script/i.test(r[2])));
});
test("מודול ההודעות חסר / זורק בטעינה / בלי ממשק / דגל כבוי / זורק בהצגה: הפלט כמו לפני ההוספה (או שורת כשל אחת) — ללא קריסה", () => {
  const [, data, res] = allCases()[0], advs = heightOnly(120, false), o = { now, includeChecks: true, adv: true, review: "אושר", advisories: advs, advisoryAck: {} }, plainModel = hashModel(O.docxModel(res, data, cfg, { now, includeChecks: true, adv: true, review: "אושר" }));
  for (const adv of [undefined, new Error("boom"), {}, { enabled: () => true }, { reportRows: () => [] }, { enabled: () => false, reportRows: () => [["x", "y", "z"]] }, null]) assert.equal(hashModel(loadOut(adv).docxModel(res, data, cfg, o)), plainModel, String(adv && adv.message || JSON.stringify(adv)));
  const thrower = { enabled: () => true, reportRows: () => { throw new Error("x"); }, TEXT: { section: "הודעות ותזכורות לידיעת המבקש", failed: "נכשל <b>" } }, m = loadOut(thrower).docxModel(res, data, cfg, o), base0 = O.docxModel(res, data, cfg, { now, includeChecks: true, adv: true, review: "אושר" });
  assert.equal(m.checks.length, base0.checks.length + 1); assert.deepEqual(m.checks[m.checks.length - 1], ["הודעות ותזכורות לידיעת המבקש", "—", "נכשל &lt;b&gt;"]);
  assert.equal(loadOut({ enabled: () => true, reportRows: () => [["a", "b", "c", "extra"]] }).docxModel(res, data, cfg, o).checks.slice(-1)[0].length, 3, "שורות הנוספות נחתכות ל-3 עמודות");
  // דפדפן: self.ReqAdvisory נטען אחרי ReqOut — עובד בהתאם
  const self = { ReqCore: C }, src = fs.readFileSync(path.join(ROOT, REQ, "js/output.js"), "utf8"); new Function("self", src)(self); const out = self.ReqOut;
  assert.equal(hashModel(out.docxModel(res, data, cfg, o)), plainModel, "לפני טעינת advisory.js"); self.ReqAdvisory = A; assert.ok(out.docxModel(res, data, cfg, o).checks.length > base0.checks.length, "אחרי טעינת advisory.js");
  assert.equal(JSON.stringify(Object.keys(out).sort()), JSON.stringify(Object.keys(O).sort())); assert.equal(typeof O.advisoryRows, "function"); assert.deepEqual(O.advisoryRows({}, cfg), []);
});
test("advisory.js בדפדפן (self.ReqAdvisory) וב-Node: אותו ממשק; ReqAirspace נקרא בעת הקריאה (הסדר לא משנה); ללא DOM / רשת / שעון / אקראיות", () => {
  const src = fs.readFileSync(path.join(ROOT, REQ, "js/advisory.js"), "utf8"), self = {}; new Function("self", src)(self);
  assert.equal(JSON.stringify(Object.keys(self.ReqAdvisory).sort()), JSON.stringify(Object.keys(A).sort())); assert.ok(Object.isFrozen(A.TEXT) && Object.isFrozen(A.LIMITS));
  const res = fakeRes(80, true), before = self.ReqAdvisory.compute(res, airData, cfg, {}); assert.ok(byId(before, "air-unavailable").text.includes("מודול הבדיקה לא נטען"));
  self.ReqAirspace = AS; const after = self.ReqAdvisory.compute(fakeRes(80, true, { inp: { heightM: 80, vlos: true, aircraft: [], lat: 32.0991, lon: 34.8166, radius: 200 }, airfields: [] }), airData, cfg, {});
  assert.ok(!byId(after, "air-unavailable") && byId(after, "air-controlled"), "אחרי שנטען ReqAirspace (נקודת נתב״ג) — בדיקה אמיתית");
  for (const bad of [/\bfetch\s*\(/, /\bdocument\b/, /XMLHttpRequest/, /Date\.now|new Date|performance\.now/, /Math\.random/, /localStorage|sessionStorage/, /\binnerHTML\b/, /\beval\s*\(|new Function/, /require\(\s*["'](?!\.\/)/, /https?:\/\//]) assert.ok(!bad.test(src.replace(/\/\*[\s\S]*?\*\//g, "")), String(bad));
  // כל הוראות ה-require הן לקובץ אחיו בלבד
  assert.deepEqual([...src.matchAll(/require\(([^)]*)\)/g)].map(m => m[1]), ['"./" + n + ".js"']);
});
test("Word: D.build מפיק קובץ תקין עם הסעיף, הסטטוסים, הציטוטים והמשפט; נוסח עוין מופיע כטקסט (לא כתג); בלי הודעות — אין הסעיף", async () => {
  const [, data, res] = allCases()[0], advs = A.compute(res, airData, cfg, { rules09: zones.rules09.rules }).concat(hostileList().map(x => Object.assign(x, { id: "x-" + x.id }))), ack = { "air-controlled": true };
  const xml = async m => { const z = await JSZip.loadAsync(await D.build(m)); return z.file("word/document.xml").async("string"); };
  const withX = await xml(modelOf(res, data, { advisories: advs, advisoryAck: ack, images: {} })), t = plainXml(withX), without = plainXml(await xml(modelOf(res, data, { images: {} })));
  assert.ok(t.includes("הודעות ותזכורות לידיעת המבקש") && !without.includes("הודעות ותזכורות לידיעת המבקש"));
  assert.ok(t.includes("המבקש סימן: ראיתי / קיבלתי אישור") && t.includes("לא אושר על ידי המבקש — באחריותו המלאה") && t.includes(SENTENCE) && t.includes("לידיעה בלבד"));
  assert.ok(t.includes(EXPECT.R12_a1) && t.includes(EXPECT.R12_b1), "תקנה 34");
  assert.ok(t.includes("7(ה)") && t.includes(R09T("7ה")) && t.includes("הנוסח המלא בשורה ״הפעלה בקשר עין ללא סגירה אווירית״ למעלה"), "vlos-exempt: נוסח 7(ה) בשורת הכלל בדף, בהודעה — הפניה"); assert.ok(t.includes(R09T("7ד")) && t.includes("הנוסח המלא בשורה ״הפעלה באזור פיקוח שדה תעופה או בתחום אווירי של מנחת״ למעלה"), "7(ד) כלשונו מקובץ הפמ״ת");
  for (const id of ["7ד", "7ה"]) assert.equal(t.split(R09T(id)).length - 1, 1, "נוסח " + id + " מופיע פעם אחת במסמך כולו");
  { const off = plainXml(await xml(modelOf(res, data, { advisories: advs, advisoryAck: ack, images: {}, includeChecks: false }))); assert.ok(!off.includes("הודעות ותזכורות לידיעת המבקש"), "includeChecks כבוי — הסעיף לא נכנס למסמך"); }
  assert.ok(t.includes("<img src=x onerror=alert(1)>") && !/<img/i.test(withX) && !/<script/i.test(withX), "הנוסח העוין הוא טקסט בלבד ב-XML");
  assert.ok(t.includes("אזור ב-" + HOSTILE + " ושם"), "גם בתא התוצאה (לא רק בכותרת) הנוסח העוין מוצג כטקסט, לא נבלע כתג");
  // מסך = Word: אותו טקסט בשורות הדף (כותרות ותוצאות) מופיע ב-Word
  for (const r of O.advisoryRows({ advisories: A.sanitize(advs), advisoryAck: ack }, cfg, data).slice(0, 6)) { assert.ok(t.includes(plain(r[0]).replace(/\s+/g, " ")) || t.includes(r[0]), r[0]); }
  // הנספח (שדות הטופס הרשמי) ללא שינוי: אותו XML של טופס נספח ג׳ — נבדק דרך המודל (rows) ובטקסט: הסעיף אחרי הטופס, בדף הבדיקות
  assert.ok(t.indexOf("הודעות ותזכורות לידיעת המבקש") > t.indexOf(O.docxModel(res, data, cfg, { now }).rows[0].label.slice(0, 8)));
});
const pageText = m => m.checks.map(r => plain(r[0] + " " + r[1] + " " + r[2])).join("\n");
const resAt = (h, vlos, fx) => { const data = mkData(fx || "yarkon"); return [data, C.analyze(Object.assign({}, base, { heightM: h, vlos }), data, cfg, now)]; };
test("דף הבדיקות: נוסח 7(ה) / 7(ח) / 7(ד) כלשונו פעם אחת בדף; ההודעות והערת submissionHtml מפנות לשורה (לא מצטטות שוב); ללא rules09 בנתונים — הציטוט נשאר בהודעה", () => {
  // 7(ח): מחוץ לקשר עין / מעל 100 מ׳; 7(ה): קשר עין עד 100 מ׳; 7(ד): CTR נתב״ג (ירקון)
  for (const [h, vlos] of [[120, false], [120, true], [60, true]]) {
    const [data, res] = resAt(h, vlos), advs = A.compute(res, airData, cfg, { rules09: R09, nowMs: now.getTime() }), m = modelOf(res, data, { advisories: advs, advisoryAck: {} }), pg = pageText(m);
    for (const id of ["7ד", "7ה", "7ח"]) assert.equal(pg.split(R09T(id)).length - 1, 1, id + " פעם אחת בדף (h=" + h + ", vlos=" + vlos + ")");
    const sub = plain(JSON.stringify(m.submission)); assert.ok(!sub.includes(R09T("7ח")), "הערת 5 מול 7 ב-submission אינה מצטטת שוב את 7(ח)");
    const rowOf = id => m.checks.find(r => r[0] === byId(advs, id).title); if (byId(advs, "vlos-exempt")) assert.ok(plain(rowOf("vlos-exempt")[2]).includes("הנוסח המלא בשורה ״הפעלה בקשר עין ללא סגירה אווירית״ למעלה")); if (byId(advs, "notam-req")) assert.ok(plain(rowOf("notam-req")[2]).includes("הנוסח המלא בשורה ״הפעלה שמחייבת בקשת סגירה אווירית״ למעלה"));
    assert.ok(plain(rowOf("air-controlled")[2]).includes("הנוסח המלא בשורה ״הפעלה באזור פיקוח שדה תעופה או בתחום אווירי של מנחת״ למעלה"));
  }
  // בלי rules09 בנתונים: אין שורות כלל בדף ולכן אין הפניה; ההודעה (שחושבה בלי rules09) נושאת את הציטוט מ-rules.json
  const [data, res] = resAt(120, false), data2 = Object.assign({}, data, { zones: Object.assign({}, data.zones, { rules09: undefined }) }), advs2 = A.compute(res, airData, cfg, { nowMs: now.getTime() }), m2 = modelOf(res, data2, { advisories: advs2, advisoryAck: {} });
  assert.ok(!m2.checks.some(r => r[0] === "הפעלה שמחייבת בקשת סגירה אווירית"), "אין שורת כלל 7(ח) בדף בלי rules09"); assert.ok(pageText(m2).includes(EXPECT.R15), "הציטוט בהודעה עצמה"); assert.ok(!pageText(m2).includes("הנוסח המלא בשורה"));
  // rules09 בהודעה אבל לא בדף (קריאה ללא data): הציטוט מודפס — לא הפניה לשורה שאינה קיימת
  const advs3 = A.compute(res, airData, cfg, { rules09: R09, nowMs: now.getTime() }), rowsNoData = O.advisoryRows({ advisories: advs3, advisoryAck: {} }, cfg), rowsData = O.advisoryRows({ advisories: advs3, advisoryAck: {} }, cfg, data);
  assert.ok(rowsNoData.map(r => plain(r[2])).join("\n").includes(R09T("7ח")) && !rowsNoData.map(r => r[2]).join("").includes("הנוסח המלא בשורה")); assert.ok(!rowsData.map(r => plain(r[2])).join("\n").includes(R09T("7ח")) && rowsData.map(r => r[2]).join("").includes("הנוסח המלא בשורה"));
});
test("reportRows ctx.pageRows: ציטוט זהה לנוסח שבשורת הדף => הפניה; נוסח שונה / כלל חסר / ctx פגום => הציטוט מודפס; בריחה; לא זורק", () => {
  const l = withAir(airCk({ ctr: [hit()] }), fakeRes(80, true), { rules09: R09 }), t7e = R09T("7ה"), vi = ids(l).indexOf("vlos-exempt"), row = ctx => A.reportRows(l, {}, cfg, undefined, ctx)[1 + vi][2];
  const ref = "הנוסח המלא בשורה ״שורת 7ה״ למעלה";
  assert.ok(row({ pageRows: { "7ה": { title: "שורת 7ה", text: byId(l, "vlos-exempt").basis[0].quote } } }).includes(ref) && !row({ pageRows: { "7ה": { title: "שורת 7ה", text: byId(l, "vlos-exempt").basis[0].quote } } }).includes("שלושה קילומטרים"));
  assert.ok(row(undefined).includes("שלושה קילומטרים") && !row(undefined).includes("הנוסח המלא בשורה"), "בלי ctx: הציטוט מודפס");
  for (const bad of [{ pageRows: { "7ה": { title: "שורת 7ה", text: t7e + " שונה" } } }, { pageRows: { "7ד": { title: "שורת 7ד", text: t7e } } }, { pageRows: { "7ה": { title: "", text: t7e } } }, { pageRows: { "7ה": { title: "שורת 7ה" } } }, { pageRows: { "7ה": { title: "שורת 7ה", text: 5 } } }, { pageRows: { "7ה": null } }, { pageRows: null }, { pageRows: "x" }, "x", null, []]) { let r; assert.doesNotThrow(() => { r = row(bad); }); assert.ok(r.includes("שלושה קילומטרים") && !r.includes("הנוסח המלא בשורה"), JSON.stringify(bad)); }
  // כותרת עוינת נמלטת; מזהה כלל עוין / מפתח אב-טיפוס לא נקרא
  const h = row({ pageRows: { "7ה": { title: "<img src=x onerror=1>", text: byId(l, "vlos-exempt").basis[0].quote } } }); assert.ok(h.includes("&lt;img src=x onerror=1&gt;") && !/<img/i.test(h));
  assert.ok(row({ pageRows: Object.create({ "7ה": { title: "ירושה", text: byId(l, "vlos-exempt").basis[0].quote } }) }).includes("שלושה קילומטרים"), "מאפיין שעבר בירושה אינו שורה בדף");
  // ציטוט בלי rule (rules.json / תקנה) לעולם לא מוחלף בהפניה
  const rr = A.reportRows(withAir(airCk({ ctr: [hit()] })), {}, cfg, undefined, { pageRows: { "7ד": { title: "x", text: "y" } } }).map(r => r[2]).join(""); assert.ok(rr.includes(EXPECT.R12_a1.replace(/"/g, "&quot;")));
});
test("הערת 5 מול 7 ימי עבודה: מופיעה פעם אחת בדף, עם הפניית א-11 אחת (6.ב); ההודעות אינן חוזרות עליה; בלי days-note", () => {
  const [data, res] = resAt(120, false), advs = A.compute(res, airData, cfg, { rules09: R09, nowMs: now.getTime() }), m = modelOf(res, data, { advisories: advs, advisoryAck: {} }), sub = plain(JSON.stringify(m.submission)), pg = pageText(m);
  assert.equal((sub.match(/5 ימי עבודה מראש/g) || []).length, 1, "הערת 5 ימים: פעם אחת"); assert.equal((sub.match(/א-11 סעיף 6\.ב/g) || []).length, 1, "הפניית א-11 אחת"); assert.ok(sub.includes("(הנוסח המלא בשורה ״הפעלה שמחייבת בקשת סגירה אווירית״ בדף הבדיקות)") && sub.includes("הבדיקה כאן לפי " + cfg.thresholds.min_working_days));
  const advText = A.reportRows(advs, {}, cfg).map(r => plain(r.join(" "))).join("\n"); assert.ok(!/ימי עבודה מראש|7 ימי עבודה|6\.ב|שבעה ימי/.test(advText.replace(R09T("7ח"), "")), "ההודעות אינן חוזרות על 5 מול 7"); assert.ok(!ids(advs).includes("days-note"));
  assert.equal((pg.match(/א-11 סעיף 6\.ב/g) || []).length, 0, "הערת 6.ב אינה בשורות הבדיקות (היא ב-submission)");
});
test("בדיקה חוזרת (recheck) ודף בדיקות בלי includeChecks אינם מושפעים; נתיב: ההודעות מצורפות בסוף דף הבדיקות כמו במעגל", () => {
  const all = allCases(), [, data, res] = all[0], advs = heightOnly(120, false);
  const rc = O.recheckDocxModel(res, data, cfg, { banner: { text: "ב" }, dates: [], sections: [] }, { now }); assert.ok(rc && !JSON.stringify(rc).includes("הודעות ותזכורות לידיעת המבקש")); assert.deepEqual(rc.checks, O.docxModel(res, data, cfg, { now, includeChecks: true }).checks);
  const off = modelOf(res, data, { includeChecks: false, advisories: advs, advisoryAck: {} }); assert.equal(off.includeChecks, false, "includeChecks כבוי => הדף לא יוצג (כמו שורות הבדיקות הקיימות)");
  const [, rdata, rres] = all[5]; assert.ok(O.isRoute(rres)); const rm = modelOf(rres, rdata, { advisories: A.compute(rres, airData, cfg, {}), advisoryAck: {} }); assert.equal(rm.checks[rm.checks.length - 1 - A.compute(rres, airData, cfg, {}).length][0], "הודעות ותזכורות לידיעת המבקש");
  const ai = A.airInput(rres); assert.equal(ai.area.kind, "route"); assert.equal(ai.area.halfWidth, rres.R); assert.deepEqual(ai.area.pts, rres.area.pts);
});
test("אין ממצא ריק ואין חזרה: כל ההודעות בכל החלטות הגובה — כותרת וטקסט לא ריקים, אין כפילות מזהים, אין ״undefined״ / ״NaN״ / ״[object״ בטקסט", () => {
  for (const [name, data, res] of allCases()) for (const h of [20, 50, 80, 100, 100.5, 250]) for (const vlos of [true, false]) {
    const r2 = JSON.parse(JSON.stringify(res)); r2.inp.heightM = h; r2.inp.vlos = vlos; const l = A.compute(r2, airData, cfg, { rules09: zones.rules09.rules });
    assert.equal(new Set(ids(l)).size, l.length, name); for (const x of l) { assert.ok(x.title.length > 3 && x.text.length > 20, x.id); assert.ok(!/undefined|NaN|\[object|null\b/.test(x.title + x.text + JSON.stringify(x.basis)), x.id + ": " + x.text); }
    for (const r of A.reportRows(l, {}, cfg)) assert.ok(!/undefined|NaN|\[object/.test(r.join("|")), name);
    assert.ok(!/undefined|NaN|\[object/.test(A.html(l, {})));
  }
});

/* =============== סיבוב 2 (REVIEW-adv2): ניסוח, סייגים, מהדורות, גבולות, שורת הפתיחה =============== */
const APPROVERS_7D = "מנהל יחידת הנת״א בשדה התעופה, או מנח״ט תעבורה אווירית רש״ת, או ממפעיל המנחת";
test("air-controlled CTR / ATZ: בקשר עין — 7(ד) עם כל שלושת הגורמים כלשון הסעיף המאומת; מחוץ לקשר עין — לא מיוחס ל-7(ד) לבדו (תקנה 34 + ״בנוסח 7(ד) (המתייחס להטסה בקשר עין)״); הנוסח מדויק (אין חיזוק)", () => {
  assert.ok(R09T("7ד").replace(/"/g, "״").includes(APPROVERS_7D), "שלושת הגורמים כלשונם בנוסח 7(ד) שבקובץ הפמ״ת (גרשיים טיפוגרפיים)"); assert.ok(R09T("7ד").includes("בקשר עין"), "7(ד) מתייחס להטסה בקשר עין");
  const mk = (vlos, nm, o) => byId(withAir(airCk({ ctr: [hit({ name: nm })] }), fakeRes(80, vlos), o), "air-controlled");
  const vl = mk(true, "CTR נתב״ג", { rules09: R09 }), nv = mk(false, "CTR נתב״ג", { rules09: R09 });
  assert.equal(vl.text, "האזור בתחום CTR נתב״ג. לפי פמ״ת ב-09 סעיף 7(ד) נדרש אישור מאת " + APPROVERS_7D + ".");
  assert.equal(nv.text, "האזור בתחום CTR נתב״ג. לפי תקנה 34 לתקנות הכטב״ם הקטן הטסה בתחום כזה טעונה אישור מראש של יחידת הנת״א המתאימה או של מי שנקבע לכך בפמ״ת; בנוסח פמ״ת ב-09 סעיף 7(ד) (המתייחס להטסה בקשר עין) האישור הוא מאת " + APPROVERS_7D + ".");
  assert.ok(nv.text.indexOf("תקנה 34") < nv.text.indexOf("7(ד)") && !nv.text.startsWith("האזור בתחום CTR נתב״ג. לפי פמ״ת ב-09 סעיף 7(ד) נדרש"), "מחוץ לקשר עין האישור אינו מיוחס ל-7(ד) לבדו");
  assert.equal(vl.text.split("7(ד)").length - 1, 1); assert.equal(nv.text.split("7(ד)").length - 1, 1);
  // הבסיס זהה: 7(ד) (נוסח מלא מהקובץ), תקנה 34(א)(1) ו-34(ב)(1) (ציטוטים), מקור הגבולות
  for (const x of [vl, nv]) { assert.deepEqual(x.basis.map(b => b.section), ["סעיף 7(ד)", "תקנה 34(א)(1)", "תקנה 34(ב)(1)", "CTR / ATZ / TMA"]); assert.equal(x.basis[0].quote, R09T("7ד")); }
  // vlos לא ידוע (undefined / null / 0 / ״״) = ללא קשר עין (שמרני, כמו בהודעות הגובה)
  for (const v of [undefined, null, 0, ""]) assert.equal(mk(v, "CTR נתב״ג").text, nv.text, "vlos=" + String(v));
  // ATZ בלבד ושמות מרובים: אותו משפט; ב-TMA / CTA — ללא 7(ד) וללא תקנה 34
  assert.ok(byId(withAir(airCk({ atz: [hit({ type: "ATZ", name: "ATZ מצדה" })] })), "air-controlled").text.endsWith("נדרש אישור מאת " + APPROVERS_7D + "."));
  assert.ok(!/7\(ד\)|תקנה 34/.test(byId(withAir(airCk({ tma: [tmaHit()] }), fakeRes(80, false)), "air-controlled").text));
  // air-near: ״7(ד)״ מוגדר כמתייחס להטסה בקשר עין
  assert.ok(byId(withAir(airCk({ nearMargin: [hit({ edgeM: 300 })] })), "air-near").text.includes("הטסה בתחום CTR / ATZ טעונה אישור לפי סעיף 7(ד) (המתייחס להטסה בקשר עין)."));
});
test("air-amsl: בסיס 4(א) כמו ענף ה-TMA ולא תקנה 34(א)(1); בשום פריט TMA / CTA / AMSL אין ״אזור פיקוח״ או תקנה 34 (חפיפה, קרבה, עם / בלי rules09, ובנתוני אמת)", () => {
  for (const ar of [airCk({ tma: [tmaHit({ ground: false, floorFt: 2000 })] }), airCk({ nearMargin: [tmaHit({ ground: false, edgeM: 300 })] }), airCk({ tma: [tmaHit({ ground: false })], nearMargin: [tmaHit({ id: "T3", ground: false, edgeM: 300 })] })]) for (const o of [{}, { rules09: R09 }]) {
    const x = byId(withAir(ar, null, o), "air-amsl"); assert.deepEqual(x.basis.map(b => b.section), ["סעיף 4(א)", "CTR / ATZ / TMA"]); assert.ok(!JSON.stringify(x).includes("34(") && !/אזור פיקוח/.test(JSON.stringify(x)), JSON.stringify(x));
    if (o.rules09) { assert.equal(x.basis[0].quote, R09T("4א")); assert.equal(x.basis[0].rule, "4א"); } else assert.equal(x.basis[0].quote, undefined, "בלי rules09: הפניה בלבד");
  }
  const { res } = realRes("yarkon"), l = A.compute(res, airData, cfg, { rules09: R09, nowMs: now.getTime() }), x = byId(l, "air-amsl"); assert.ok(x && x.basis[0].section === "סעיף 4(א)" && !JSON.stringify(x).includes("34("));
  // ובפריט air-controlled של TMA בלבד / בעמוד הבדיקות (בשורת המקור)
  assert.ok(!A.reportRows([x], {}, cfg).map(r => r.join("|")).join("\n").includes("34("));
});
test("מילות הסייג צמודות להודעה שלהן: תקנה 27 / אזור ב-09 / 7(ח) (notam-req), פנאי (h-50), 50 מול 100 ו-א-11 (vlos-exempt), AMSL (הפרדה אנכית), כותרות h-100 / h-50", () => {
  const z = { zones: { inside: [{ src: "b09", label: "אזור כטב״ם א", kind: "x" }], near: [] } }, n = byId(heightOnly(130, false, null, z), "notam-req").text;
  assert.ok(n.includes("זהו מצב שאליו מתייחס פמ״ת ב-09 סעיף 7(ח) (בקשה לסגירה אווירית למשרד נוטאם); המערכת אינה מכריעה אם הוא חל על בקשה זו."), n);
  assert.ok(n.includes("בנפרד, תקנה 27 לתקנות הכטב״ם הקטן דורשת קשר עין ישיר במשך כל הטיסה; המערכת אינה מכריעה כיצד היא חלה כאן."), "תקנה 27: סייג");
  assert.ok(n.includes("הסגירה חופפת לאזור טיסה לכטב״ם לפי ב-09 (אזור כטב״ם א); הסעיף מתייחס להטסה שלא באזורים כאלה — המערכת אינה מכריעה אם הוא חל."), "אזור ב-09: סייג");
  assert.equal((n.match(/המערכת אינה מכריעה/g) || []).length, 3, "שלושה סייגים נפרדים");
  const h5 = byId(heightOnly(120, true), "h-50"); assert.ok(h5.text.includes("המערכת אינה יודעת אם הטיסה היא פנאי / ספורט — תזכורת בלבד."), h5.text); assert.equal(h5.title, "גובה מעל 50 מ׳"); assert.equal(byId(heightOnly(120, true), "h-100").title, "גובה מעל 100 מ׳");
  const v = byId(heightOnly(80, true), "vlos-exempt").text;
  assert.ok(v.includes("סעיף 7(ה) מזכיר ״כטב״ם או טיסן״ עד 100 מ׳, ותקנה 35(2) לתקנות הטיסן קובעת 50 מ׳ — המערכת אינה מכריעה ביניהם."), v);
  assert.ok(v.endsWith("פמ״ת א-11 סעיף 3.ד.4 מונה בין הפעילויות הדורשות בקשה למשרד נוטאם ״" + EXPECT.R19_trig + "״; היחס בינו לבין 7(ה) לא הוכרע, והמערכת אינה מכריעה."), v);
  assert.ok(v.includes("רק אם כל התנאים שבנוסח מתקיימים. המערכת בודקת רק את גובה הבקשה ואת חפיפתה לאזורים שבמאגר; שאר התנאים שבנוסח אינם נבדקים וההחלטה היא של המבקש."));
  const am = byId(withAir(airCk({ tma: [tmaHit({ ground: false, floorFt: 2000 })] })), "air-amsl"); assert.ok(am.text.includes("ולכן לא הוכחה הפרדה אנכית (הבדיקה שמרנית); יש לבדוק מול יחידת הנת״א אם הרצפה נמוכה מגובה הטיסה במקום."), am.text);
  assert.ok(byId(withAir(airCk({ nearMargin: [hit({ edgeM: 300 })] })), "air-near").text.includes("אין בכך קביעה שנדרש אישור;") && byId(withAir(airCk({ proxy: [px1] })), "air-proxy").text.includes("ייתכן שנדרש אישור יחידת הנת״א / מפעיל המנחת."));
  // הסייגים לא מופיעים בהודעה הלא נכונה: ״פנאי״ רק ב-h-50, ״כטב״ם או טיסן״ רק ב-vlos-exempt, תקנה 27 רק ב-notam-req
  assert.ok(!byId(heightOnly(120, false), "h-100").text.includes("פנאי") && !byId(heightOnly(120, false), "h-50").text.includes("כטב״ם או טיסן") && !byId(heightOnly(120, false), "h-50").text.includes("תקנה 27"));
});
test("מהדורות המקורות מוצמדות (פמ״ת ב-09 1/26, א-11 2/26, ק״ת 11408 / 11409 מ-11.8.2024) — ובדף הבדיקות בשורת הפתיחה פעם אחת לכל מקור", () => {
  const nv = A.compute(fakeRes(130, false), null, cfg, { airCheck: CLEAR }), vx = byId(heightOnly(80, true), "vlos-exempt"), ed = (x, re) => x.basis.find(b => re.test(b.doc)).edition;
  assert.equal(ed(byId(nv, "notam-req"), /ב-09/), "עדכון 1/26 (בתוקף 06.08.2026)"); assert.equal(ed(byId(nv, "notam-req"), /11408/), "11.8.2024"); assert.equal(ed(byId(nv, "h-100"), /11408/), "11.8.2024"); assert.equal(ed(byId(nv, "h-50"), /11409/), "11.8.2024");
  assert.equal(ed(vx, /א-11/), "עדכון 2/26 (בתוקף 26.11.2026)"); assert.equal(ed(vx, /ב-09/), "עדכון 1/26 (בתוקף 06.08.2026)");
  assert.equal(ed(byId(heightOnly(60, true, { sora: { aircraft: { "כבד": { mtom: 30 } } } }, { inp: { heightM: 60, vlos: true, aircraft: ["כבד"] } }), "h-mass"), /11408/), "11.8.2024");
  const head = A.reportRows(withAir(airCk({ ctr: [hit()] }), fakeRes(130, false)), {}, cfg)[0][2], eds = /מהדורות: ([^<]*)</.exec(head)[1].split(" · ");
  assert.deepEqual(eds, ["פמ״ת ב-09 — עדכון 1/26 (בתוקף 06.08.2026)", "ק״ת 11408 — 11.8.2024", "נתוני גבולות — " + CLEAR.source, "ק״ת 11409 — 11.8.2024"], head);
  assert.ok(!/AIP\s*—\s*AIP/.test(head) && (eds[2].match(/AIP/g) || []).length === 1, "בלי ״AIP — AIP״ כפול: " + eds[2]);
  // ובנתוני אמת: ״נתוני גבולות — AIP ישראל, AIRAC …״
  const { res } = realRes("yarkon"), h2 = A.reportRows(A.compute(res, airData, cfg, { rules09: R09, nowMs: now.getTime() }), {}, cfg)[0][2], e0 = /מהדורות: ([^<]*)</.exec(h2)[1].split(" · ").find(x => x.startsWith("נתוני גבולות")); assert.match(e0, /^נתוני גבולות — AIP ישראל, AIRAC \d+\/\d+ \(/); assert.equal((e0.match(/AIP/g) || []).length, 1);
});
test("ניסוח: ״ל-LLP01״ (מקף אחרי ״ל״ לפני אסימון לטיני), ״לאזור״ (ללא מקף לפני שם עברי), ״בסמוך ל-TMA״; הפניית א-11 זהה לזו שבהערת ההגשה של הדף (3.ד.4)", () => {
  const zin = lbls => ({ zones: { inside: lbls.map(l => ({ src: "a17", label: l, kind: "x" })), near: [] } }), t = lbls => byId(heightOnly(80, true, null, zin(lbls)), "vlos-exempt").text;
  assert.ok(t(["LLP01 ״החולה״"]).includes("לפי בדיקת המערכת הסגירה חופפת ל-LLP01 ״החולה״ (אזור אסור/מוגבל/מסוכן)") && !t(["LLP01 ״החולה״"]).includes("חופפת לLLP01"));
  assert.ok(t(["אזור אסור א"]).includes("הסגירה חופפת לאזור אסור א (אזור") && !t(["אזור אסור א"]).includes("ל-אזור")); assert.ok(t(["LLP01", "LLR12"]).includes("חופפת ל-LLP01, LLR12 (")); assert.ok(t(["5 ״הר״"]).includes("חופפת ל-5 ״הר״"), "ספרה ראשונה = אסימון לטיני");
  const near = o => byId(withAir(airCk({ nearMargin: [tmaHit(Object.assign({ ground: false, edgeM: 300 }, o))] })), "air-amsl").text;
  assert.ok(near({ name: "Ben-Gurion TMA" }).includes("בסמוך ל-Ben-Gurion TMA (") && near({ name: "מרחב גבוה" }).includes("בסמוך למרחב גבוה (") && !near({ name: "מרחב גבוה" }).includes("ל-מרחב"));
  assert.ok(byId(withAir(airCk({ tma: [tmaHit({ id: "T1", name: "TMA א", ground: false }), tmaHit({ id: "T2", name: "TMA ב", ground: false, edgeM: 0 })], nearMargin: [tmaHit({ id: "T3", name: "TMA ג", ground: false, edgeM: 300 })] })), "air-amsl").text.includes("ובסמוך ל-TMA ג ("));
  // הפניית א-11: אותה צורה בהודעה, בבסיס ובהערת ההגשה (output.js submissionHtml)
  const [data, res] = resAt(60, true), advs = A.compute(res, airData, cfg, { rules09: R09, nowMs: now.getTime() }), m = modelOf(res, data, { advisories: advs, advisoryAck: {} }), sub = plain(JSON.stringify(m.submission)), cite = /א-11 סעיף ([^\s:]+):/.exec(sub);
  assert.ok(cite, "הערת ההגשה כוללת הפניית א-11 עם ״:״: " + sub.slice(0, 200)); const vx = byId(advs, "vlos-exempt");
  assert.ok(vx.text.includes("פמ״ת א-11 סעיף " + cite[1] + " מונה"), "ההודעה: " + cite[1]); assert.equal(vx.basis.find(b => /א-11/.test(b.doc)).section, "סעיף " + cite[1]); assert.equal(cite[1], "3.ד.4"); assert.ok(!JSON.stringify(advs).includes("3(ד)(4)") && !pageText(m).includes("3(ד)(4)"));
});
test("התאמת מספר (עברית): הודעה אחת — לשון יחיד בפאנל ובשורת הפתיחה; ״לפני יום אחד / יומיים / N ימים״; h-mass ביחיד וברבים", () => {
  const one = heightOnly(30, false), two = heightOnly(60, false); assert.deepEqual(ids(one), ["notam-req"]); assert.deepEqual(ids(two), ["notam-req", "h-50"]);
  const bad = /\b1 הודעות|מתוך 1 |1 לא אושרו|0 מתוך|1 ימים/;
  for (const [ack, cnt, foot] of [[{}, "ההודעה היחידה לא סומנה.", " הודעות שלא סומנו הן באחריותו המלאה של המבקש."], [{ "notam-req": true }, "ההודעה היחידה סומנה.", ""]]) {
    const h = A.html(one, ack), r = A.reportRows(one, ack, cfg)[0][2]; assert.ok(h.endsWith('<p class="adv-foot">' + cnt + foot + "</p></section>"), h.slice(-200)); assert.ok(!bad.test(h) && !bad.test(r), r);
    assert.ok(r.includes(ack["notam-req"] ? "<b>הודעה או תזכורת אחת: המבקש סימן ״ראיתי / קיבלתי אישור״ בהודעה אחת · אין הודעה שלא אושרה על ידי המבקש</b>" : "<b>הודעה או תזכורת אחת: המבקש לא סימן אף הודעה · הודעה אחת לא אושרה על ידי המבקש</b>"), r);
  }
  assert.ok(A.html(two, { "notam-req": true }).includes("1 מתוך 2 הודעות סומנו.") && A.html(two, {}).includes("0 מתוך 2 הודעות סומנו."));
  assert.ok(A.reportRows(two, { "notam-req": true }, cfg)[0][2].includes("<b>שתי הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ בהודעה אחת · הודעה אחת לא אושרה על ידי המבקש</b>") && A.reportRows(two, {}, cfg)[0][2].includes("<b>שתי הודעות ותזכורות: המבקש לא סימן אף הודעה · שתי הודעות לא אושרו על ידי המבקש</b>"));
  assert.equal(A.TEXT.tally(1, 0, 0, 1), "הודעה או תזכורת אחת: המבקש לא סימן אף הודעה · אין הודעה שלא אושרה על ידי המבקש · הודעה אחת לידיעה בלבד"); assert.equal(A.TEXT.count(1, 1), "ההודעה היחידה סומנה"); assert.equal(A.TEXT.count(3, 2), "2 מתוך 3 הודעות סומנו");
  // נתונים ישנים: ימים בלשון יחיד / זוגי / רבים (עם פסיק אלפים)
  const age = n => byId(withAir(Object.assign({}, CLEAR, { gaps: ["נשלפו לפני " + n + " ימים"] })), "air-note").text;
  assert.ok(age("1").includes("הנתונים נשלפו לפני יום אחד — ייתכנו") && age("2").includes("הנתונים נשלפו לפני יומיים — ייתכנו") && age("3").includes("הנתונים נשלפו לפני 3 ימים — ייתכנו") && age("121").includes("לפני 121 ימים") && age("1,234").includes("לפני 1,234 ימים"));
  // h-mass: כלי טיס אחד — ״משקל זה הוא״; כמה — ״משקלים אלה הם״
  const c2 = { sora: { aircraft: { "כבד": { mtom: 25 }, "כבד2": { mtom: 30 } } } }, run = ac => byId(A.compute(fakeRes(60, true, { inp: { heightM: 60, vlos: true, aircraft: ac } }), null, c2, { airCheck: CLEAR }), "h-mass").text;
  assert.ok(run(["כבד"]).includes("משקל ההמראה המרבי הוא: כבד — 25 ק״ג. משקל זה הוא 25 ק״ג ומעלה, ותקנות") && run(["כבד"]).endsWith("על כלי טיס זה."), run(["כבד"]));
  assert.ok(run(["כבד", "כבד2"]).includes("משקלי ההמראה המרביים הם: כבד — 25 ק״ג, כבד2 — 30 ק״ג. משקלים אלה הם 25 ק״ג ומעלה, ותקנות") && run(["כבד", "כבד2"]).endsWith("על כלי טיס אלה."), run(["כבד", "כבד2"]));
  assert.ok(!/זהו 25/.test(run(["כבד"]) + run(["כבד", "כבד2"])));
});
test("גבול פער הסריקה: W + proxyM שווה בדיוק ל-airfield_scan_m => אין ״סריקת שדות התעופה מכסה …״ (המשפט אומר ״פחות מ…״); מעל בבית אחד — יש", () => {
  const nul = scan => airOnly(withAir(airCk({ controlled: null, proxyM: 9300, reasons: [] }), fakeRes(80, true), { airfieldScanM: scan })).find(x => x.id === "air-unavailable").text;   // fakeRes: R = 200 => W + proxyM = 9,500
  assert.ok(nul(9500).includes("הנתונים אינם מספיקים להכרעה") && !nul(9500).includes("סריקת שדות התעופה מכסה"), "שוויון: אין פער סריקה: " + nul(9500));
  assert.ok(nul(9501).includes("הנתונים אינם מספיקים להכרעה") && !nul(9501).includes("סריקת שדות התעופה מכסה"));
  assert.ok(nul(9499).includes("סריקת שדות התעופה מכסה 9.5 ק״מ מציר האזור — פחות מרדיוס האזור בתוספת מרחק הקרבה (9.3 ק״מ)"), nul(9499)); assert.ok(nul(9400).includes("סריקת שדות התעופה מכסה 9.4 ק״מ"));
  // נתיב: W = res.R
  const rt = { kind: "route", pts: [[32.0985, 34.812], [32.0991, 34.8166]], halfWidth: 150 }, rnul = scan => airOnly(A.compute(fakeRes(80, true, { area: rt, R: 700 }), null, cfg, { airCheck: airCk({ controlled: null, proxyM: 9300, reasons: [] }), airfieldScanM: scan })).find(x => x.id === "air-unavailable").text;
  assert.ok(!rnul(10000).includes("מכסה") && rnul(9999).includes("מכסה 10.0 ק״מ"));
});
test("air-note: stats.none === 0 — בלי ״מרחבים ללא גבול דיגיטלי״; עם complete !== true => ״הבדיקה אינה שלמה״; stats.none > 0 => משפט המרחבים הצבאיים (גם כש-complete:false); בלי stats", () => {
  const note = o => byId(withAir(Object.assign({}, CLEAR, o)), "air-note").text, NONE = "מרחבים ללא גבול דיגיטלי (בעיקר צבאיים, בתרשים בלבד) נבדקו לפי קרבה לשדה תעופה בלבד.", INC = "הבדיקה אינה שלמה.";
  const base0 = "נבדק מול גבולות דיגיטליים של AIP בדיקה, AIRAC 0/00.";
  assert.equal(note({ complete: false, stats: { none: 0 } }), base0 + " " + INC); assert.equal(note({ complete: true, stats: { none: 0 } }), base0); assert.equal(note({ complete: undefined, stats: { none: 0 } }), base0 + " " + INC); assert.equal(note({ complete: false, stats: {} }), base0 + " " + INC);
  assert.equal(note({ complete: true, stats: { none: 1 } }), base0 + " " + NONE); assert.equal(note({ complete: false, stats: { none: 31 } }), base0 + " " + NONE); assert.equal(note({ complete: false }), base0 + " " + INC); assert.equal(note({ complete: true }), base0);
  for (const bad of [null, "x", 5, [], { none: "0" }, { none: -3 }, { none: NaN }]) assert.ok(!note({ complete: true, stats: bad }).includes("מרחבים ללא גבול"), JSON.stringify(bad));
});
test("שורת הפתיחה: משפט האחריות מוצג כנוסח עצמו ובלי הנחה על התנהגות מסך (״בעת אישור הסקירה״) — והאחריות על הודעות שלא סומנו מוצהרת בשורה עצמה; לא מופיע כשהכול סומן", () => {
  assert.equal(A.TEXT.sentenceLead, "נוסח משפט האחריות להודעות שלא סומנו:"); assert.ok(!/אישור הסקירה|מוצג|למבקש בעת|בעת|במסך|בלחיצה|בשלב/.test(A.TEXT.sentenceLead + A.TEXT.intro + A.TEXT.footUnacked), "אין טענה על שלב / מסך");
  const l = heightOnly(120, false), r0 = A.reportRows(l, {}, cfg)[0][2];
  assert.ok(r0.includes("<b>" + A.TEXT.sentenceLead + "</b> ״" + SENTENCE + "״") && r0.includes("הודעה שלא סומנה נרשמת כאחריותו המלאה של המבקש") && r0.includes("אינן חלק מהטופס הרשמי"), r0);
  assert.ok(!r0.includes("בעת אישור הסקירה") && !r0.includes("הנוסח שמוצג"));
  assert.ok(!A.reportRows(l, { "notam-req": true, "h-100": true, "h-50": true }, cfg)[0][2].includes(A.TEXT.sentenceLead));
  // וכל הודעה שלא סומנה נושאת בשורה שלה את הסטטוס ״לא אושר על ידי המבקש — באחריותו המלאה״
  assert.ok(A.reportRows(l, {}, cfg).slice(1).every(r => plain(r[2]).includes("לא אושר על ידי המבקש — באחריותו המלאה")));
});

/* =============== סיבוב 3 (REVIEW-adv3, entry 2: 5 הערות קטנות) =============== */
// עזרים: אזור (עיגול) על נקודה מהנתונים האמיתיים (airspace.json) בלי C.analyze; הבדיקה נעשית ב-ReqAirspace האמיתי
const gridRes = (lat, lon, R, vlos, extra) => fakeRes(60, vlos !== false, Object.assign({ inp: { heightM: 60, vlos: vlos !== false, aircraft: [], lat, lon, radius: R }, R }, extra || {}));
const gridCheck = (lat, lon, R) => AS.check(A.airInput(gridRes(lat, lon, R)), airData, { airfieldScanM: cfg.thresholds.airfield_scan_m, nowMs: now.getTime() });
const gridList = (lat, lon, R, vlos) => A.compute(gridRes(lat, lon, R, vlos), airData, cfg, { rules09: R09, nowMs: now.getTime() });
const NEAR_NO = /אינו חופף|אין בכך קביעה|נדרש אישור|טעונה אישור/;   // ניסוח שאסור ב-air-near כשיש חפיפה עם מרחב מבוקר
const DOTS = /\.\.|[.!?:;]\./;   // ״..״ או סימן סיום ואחריו נקודה (״!.״ ״?.״)
// סתירות בין הודעות המרחב האחיות באותו דף (ar = תוצאת הבדיקה שממנה נוצרו). מחזיר רשימת הפרות
const siblingViolations = (l, ar) => {
  const v = [], by = id => l.find(x => x.id === id), over = [].concat(ar.ctr || [], ar.atz || [], ar.tma || []), nm = h => h.name || h.he || h.id, near = by("air-near"), amsl = by("air-amsl");
  const hitOnPage = !!by("air-controlled") || !!(amsl && amsl.text.includes("בתחום האופקי"));
  for (const x of l) if (/האזור אינו חופף למרחב מבוקר/.test(x.text) && hitOnPage) v.push("״אינו חופף למרחב מבוקר״ מעל / מתחת לפגיעה: " + x.id);
  if (near && over.length && NEAR_NO.test(near.text)) v.push("air-near מוחלט מול פגיעה: " + near.text);
  if (near && over.length) for (const h of over) if (near.text.includes(nm(h) + " — ")) v.push("פריט שכבר פגיעה מוצג כקרבה: " + nm(h));
  if (near && !over.length && !near.text.startsWith("האזור אינו חופף למרחב מבוקר, אך נמצא במרווח הבטיחות")) v.push("קרבה בלי פגיעה: ניסוח ״אינו חופף״ נדרש: " + near.text);
  for (const x of l) if (DOTS.test(x.title + " " + x.text)) v.push("נקודה כפולה: " + x.id);
  return v;
};
test("air-near מול ההודעות האחיות — נקודות אמיתיות (32.100,34.890 / 29.88,34.98 / חצאי CTR אילת-רמון / AMSL אופקי + קרבה / TMA על הקרקע + קרבה): בלי ״אינו חופף״ מתחת ל״בתחום CTR … נדרש אישור״; אותו CTR לא מוצג כפגיעה וכקרבה", () => {
  const near = l => byId(l, "air-near"), NEUT = "גם בסמוך לאזור, במרווח הבטיחות (1.0 ק״מ), נמצא: ";
  // נתב״ג: פגיעה ב-CTR + חלק TMA על הקרקע במרווח (393 מ׳) + AMSL אופקי — ההודעה האחות אומרת ״בתחום CTR נתב״ג … נדרש אישור״
  for (const vl of [true, false]) {
    const l = gridList(32.100, 34.890, 200, vl), ar = gridCheck(32.100, 34.890, 200); assert.deepEqual(airIds(l), ["air-controlled", "air-near", "air-amsl"], "vlos=" + vl); assert.deepEqual(siblingViolations(l, ar), []);
    assert.ok(byId(l, "air-controlled").text.startsWith("האזור בתחום CTR נתב״ג.") && byId(l, "air-amsl").text.includes("בתחום האופקי של Ben-Gurion TMA - Southern Beach Sector"));
    assert.equal(near(l).text, NEUT + "Ben-Gurion TMA - Northern Central Sector — 393 מ׳ מקצה האזור."); assert.deepEqual(near(l).basis.map(b => b.section), ["CTR / ATZ / TMA"], "הטקסט אינו מצטט 7(ד) — אין 7(ד) בבסיס"); assert.equal(near(l).level, "notice");
  }
  // אילת-רמון: שני חצאי אותו CTR — S פגיעה ו-N במרווח (448 מ׳ / 239 מ׳): אין air-near; ובלי פגיעה (קרבה בלבד) — החצי הקרוב בלבד, פעם אחת
  for (const [lat, lon, R] of [[29.88, 34.98, 1000], [29.89, 34.98, 100]]) {
    const l = gridList(lat, lon, R), ar = gridCheck(lat, lon, R); assert.equal(ar.ctr.length, 1); assert.equal(ar.nearMargin.length, 1); assert.equal(ar.ctr[0].name, ar.nearMargin[0].name, "אותו CTR (שם זהה)");
    assert.deepEqual(airIds(l), ["air-controlled"], lat + "," + lon + ": אין air-near לאותו CTR"); assert.equal(byId(l, "air-controlled").text.split("CTR אילת-רמון").length - 1, 2, "השם מופיע בפגיעה ובהערת הגבול החלקי בלבד"); assert.deepEqual(siblingViolations(l, ar), []);
  }
  { const l = gridList(29.89, 34.97, 100), ar = gridCheck(29.89, 34.97, 100); assert.equal(ar.ctr.length + ar.atz.length + ar.tma.length, 0); assert.equal(ar.nearMargin.length, 2, "שני החצאים במרווח"); assert.deepEqual(airIds(l), ["air-near"]);
    assert.ok(near(l).text.startsWith("האזור אינו חופף למרחב מבוקר, אך נמצא במרווח הבטיחות (1.0 ק״מ): CTR אילת-רמון — 31 מ׳ מקצה האזור. אין בכך קביעה שנדרש אישור;") && !near(l).text.includes("287") && near(l).text.split("CTR אילת-רמון —").length === 2, near(l).text); assert.deepEqual(siblingViolations(l, ar), []); }
  // AMSL אופקי (Ben-Gurion TMA - Central Sector) + CTR נתב״ג על הקרקע במרווח 885 מ׳: ההודעה האחות אומרת ״בתחום האופקי של …״ — לכן ניטרלי
  { const l = gridList(31.83, 35.04, 100), ar = gridCheck(31.83, 35.04, 100); assert.deepEqual(airIds(l), ["air-near", "air-amsl"]); assert.ok(byId(l, "air-amsl").text.startsWith("האזור בתחום האופקי של Ben-Gurion TMA - Central Sector (מ-6,000 רגל AMSL)")); assert.equal(near(l).text, NEUT + "CTR נתב״ג — 885 מ׳ מקצה האזור."); assert.deepEqual(siblingViolations(l, ar), []);
    assert.ok(byId(l, "vlos-exempt").text.includes(V_HEDGE + D73 + V_HEDGE_END), "ומשפט 7(ה) מסויג (קרבה, בלי פגיעה ב-CTR / ATZ)"); }
  // TMA על הקרקע (פגיעה) + CTR נתב״ג במרווח 81 מ׳ + AMSL: ניטרלי; וגם CTR על הקרקע + TMA במרווח (908 מ׳)
  { const l = gridList(32.09, 34.97, 100), ar = gridCheck(32.09, 34.97, 100); assert.ok(byId(l, "air-controlled").text.startsWith("האזור בתחום Ben-Gurion TMA - Northern Central Sector (מרחב מבוקר שרצפתו בקרקע).")); assert.equal(near(l).text, NEUT + "CTR נתב״ג — 81 מ׳ מקצה האזור."); assert.deepEqual(siblingViolations(l, ar), []); }
  { const l = gridList(32.08, 34.97, 100), ar = gridCheck(32.08, 34.97, 100); assert.equal(near(l).text, NEUT + "Ben-Gurion TMA - Northern Central Sector — 908 מ׳ מקצה האזור."); assert.deepEqual(siblingViolations(l, ar), []); }
  // קרבה בלבד, בלי שום פגיעה: הניסוח המקורי (״אינו חופף״ נכון) ללא שינוי
  { const l = gridList(29.46, 34.92, 200), ar = gridCheck(29.46, 34.92, 200); assert.equal(ar.ctr.length + ar.atz.length + ar.tma.length, 0); assert.deepEqual(airIds(l), ["air-near"]);
    assert.ok(near(l).text.startsWith("האזור אינו חופף למרחב מבוקר, אך נמצא במרווח הבטיחות (1.0 ק״מ): CTR אילת-רמון — 539 מ׳ מקצה האזור. אין בכך קביעה שנדרש אישור; הטסה בתחום CTR / ATZ טעונה אישור לפי סעיף 7(ד)"), near(l).text); assert.deepEqual(siblingViolations(l, ar), []); }
});
test("air-near — מקרים סינתטיים: פגיעה + קרבה בשם אחר (ניטרלי, רק הפריטים שאינם פגיעה), אותו שם / אותו מזהה (נבלע), TMA על הקרקע, AMSL אופקי, ״ועוד N״ וריבוי, הערת גבול חלקי רק לפריטי הקרבה, קרבה בלבד (הניסוח המקורי) וכפילויות בשם", () => {
  const NEUT = "גם בסמוך לאזור, במרווח הבטיחות (1.0 ק״מ), ", nr = (n, d, o) => hit(Object.assign({ id: "N" + n, name: "CTR " + n, edgeM: d }, o || {}));
  const get = (o, vl) => withAir(airCk(o), fakeRes(80, vl !== false)), nt = l => (byId(l, "air-near") || {}).text;
  // פגיעה ב-CTR + קרבה לפריט אחר: ניטרלי, בלי ״אינו חופף״ / ״אין בכך קביעה״ / ״נדרש אישור״; הבסיס — המקור בלבד
  let l = get({ ctr: [hit()], nearMargin: [nr("ב", 300)] }); assert.equal(nt(l), NEUT + "נמצא: CTR ב — 300 מ׳ מקצה האזור."); assert.deepEqual(byId(l, "air-near").basis.map(b => b.section), ["CTR / ATZ / TMA"]); assert.deepEqual(siblingViolations(l, airCk({ ctr: [hit()] })), []);
  // אותו שם (שני החצאים) או אותו מזהה — לא מוצג שוב כקרבה; אם נשאר רק הוא — אין air-near בכלל
  assert.deepEqual(airIds(get({ ctr: [hit()], nearMargin: [hit({ id: "LL-CTR-OTHER", edgeM: 300 })] })), ["air-controlled"], "אותו שם");
  assert.deepEqual(airIds(get({ ctr: [hit()], nearMargin: [hit({ name: "שם אחר", edgeM: 300 })] })), ["air-controlled"], "אותו מזהה (LL-CTR-TEST)");
  // תערובת: אחד נבלע (אותו שם), השני מוצג
  l = get({ ctr: [hit()], nearMargin: [hit({ id: "X1", edgeM: 100 }), nr("ג", 400)] }); assert.equal(nt(l), NEUT + "נמצא: CTR ג — 400 מ׳ מקצה האזור."); assert.ok(!nt(l).includes("CTR בדיקה"));
  // ריבוי: ״נמצאים״ + הגבלה ל-3 + ״ועוד N״; שני פריטי קרבה בשם אחד — הקרוב בלבד
  l = get({ ctr: [hit()], nearMargin: [nr("ב", 300), nr("ג", 400), nr("ד", 500), nr("ה", 600), nr("ב", 250, { id: "N-b2" })] }); assert.equal(nt(l), NEUT + "נמצאים: CTR ב — 250 מ׳ מקצה האזור, CTR ג — 400 מ׳ מקצה האזור, CTR ד — 500 מ׳ מקצה האזור ועוד 1.");
  // TMA על הקרקע כפגיעה + CTR קרוב; AMSL אופקי בלבד + CTR קרוב על הקרקע; AMSL אופקי + קרבה ל-AMSL באותו שם נבלעת
  assert.equal(nt(get({ tma: [tmaHit()], nearMargin: [nr("ב", 300)] })), NEUT + "נמצא: CTR ב — 300 מ׳ מקצה האזור.");
  l = get({ tma: [tmaHit({ id: "TA", name: "TMA א", ground: false, floorFt: 2000 })], nearMargin: [nr("ב", 300)] }); assert.deepEqual(airIds(l), ["air-near", "air-amsl"]); assert.equal(nt(l), NEUT + "נמצא: CTR ב — 300 מ׳ מקצה האזור."); assert.ok(byId(l, "air-amsl").text.includes("בתחום האופקי של TMA א"));
  l = get({ tma: [tmaHit({ id: "TA", name: "TMA א", ground: false, floorFt: 2000 })], nearMargin: [tmaHit({ id: "TB", name: "TMA א", ground: false, floorFt: 3000, edgeM: 300 }), tmaHit({ id: "TC", name: "TMA ב", ground: false, floorFt: 3000, edgeM: 350 })] }); assert.deepEqual(airIds(l), ["air-amsl"]);
  assert.equal(byId(l, "air-amsl").text.split("TMA א").length - 1, 1, "אותו TMA לא כפגיעה אופקית וכקרבה"); assert.ok(byId(l, "air-amsl").text.includes("ובסמוך ל-TMA ב (מ-3,000 רגל AMSL) — 350 מ׳ מקצה האזור"));
  // הערת גבול חלקי: רק לפריטי הקרבה שמוצגים (לא לפגיעה, שיש לה הערה משלה)
  l = get({ ctr: [hit({ partial: true })], nearMargin: [nr("ב", 300, { partial: true }), nr("ג", 400)] }); assert.equal(nt(l), NEUT + "נמצאים: CTR ב — 300 מ׳ מקצה האזור, CTR ג — 400 מ׳ מקצה האזור. חלק מגבולות CTR ב חסרים בנתונים.");
  // קרבה בלבד (בלי פגיעה): ״אינו חופף״ נכון ונשאר; קרבה ל-AMSL בלבד אינה פגיעה; כפילות שם — הקרוב; ללא פגיעה אין ״גם בסמוך״
  l = get({ nearMargin: [nr("ב", 700), nr("ב", 300, { id: "N-b2" }), nr("ג", 400)] }); assert.ok(nt(l).startsWith("האזור אינו חופף למרחב מבוקר, אך נמצא במרווח הבטיחות (1.0 ק״מ): CTR ב — 300 מ׳ מקצה האזור, CTR ג — 400 מ׳ מקצה האזור. אין בכך קביעה שנדרש אישור;") && !nt(l).includes("700") && !nt(l).includes("גם בסמוך"), nt(l));
  l = get({ nearMargin: [nr("ב", 300), tmaHit({ id: "TA", name: "TMA א", ground: false, edgeM: 400 })] }); assert.deepEqual(airIds(l), ["air-near", "air-amsl"]); assert.ok(nt(l).startsWith("האזור אינו חופף למרחב מבוקר") && byId(l, "air-amsl").text.startsWith("האזור בסמוך ל-TMA א"), "AMSL בקרבה בלבד אינו פגיעה: ״אינו חופף״ נכון"); assert.deepEqual(siblingViolations(l, airCk({ nearMargin: [nr("ב", 300)] })), []);
  // proxy אינו משפיע (הוא מסויג בעצמו) ו-covered נשאר לפי כל פריטי הקרבה
  assert.deepEqual(airIds(get({ ctr: [hit()], nearMargin: [nr("ב", 300)], proxy: [px1] })), ["air-controlled", "air-near", "air-proxy"]);
  assert.deepEqual(airIds(get({ nearMargin: [hit({ id: "LL-CTR-LLBG", name: "נתב״ג", edgeM: 400 })], proxy: [{ name: "נתב״ג", icao: "LLBG", edgeM: 100 }] })), ["air-near"], "שדה שמכוסה בפריט קרבה לא מוצג שוב");
  // 7(ה): ההודעה מסויגת כשיש קרבה (גם ניטרלית) ואין פגיעה ב-CTR / ATZ; ובפגיעה ב-CTR — ״חלים״
  assert.ok(byId(get({ tma: [tmaHit()], nearMargin: [nr("ב", 300)] }), "vlos-exempt").text.includes(V_HEDGE + D73 + V_HEDGE_END)); assert.ok(byId(get({ ctr: [hit()], nearMargin: [nr("ב", 300)] }), "vlos-exempt").text.includes(V_DEF));
});
test("air-near: מחוץ לקשר עין (ולא ידוע) — אותו ניסוח של תקנה 34 ו״בנוסח 7(ד) (המתייחס להטסה בקשר עין)״ כמו ב-air-controlled; בקשר עין — הניסוח המקורי; הבסיס תואם לניסוח", () => {
  const nearList = "CTR קרוב — 250 מ׳ מקצה האזור", pre = "האזור אינו חופף למרחב מבוקר, אך נמצא במרווח הבטיחות (1.0 ק״מ): " + nearList + ". אין בכך קביעה שנדרש אישור; ";
  const mkN = (vl, o) => withAir(airCk({ nearMargin: [hit({ name: "CTR קרוב", edgeM: 250 })] }), fakeRes(80, vl), o), ctrText = vl => byId(withAir(airCk({ ctr: [hit()] }), fakeRes(80, vl)), "air-controlled").text;
  const REG = "לפי תקנה 34 לתקנות הכטב״ם הקטן הטסה בתחום CTR / ATZ טעונה אישור מראש של יחידת הנת״א המתאימה או של מי שנקבע לכך בפמ״ת; בנוסח פמ״ת ב-09 סעיף 7(ד) (המתייחס להטסה בקשר עין) האישור הוא מאת " + APPROVERS_7D + ".";
  for (const o of [{}, { rules09: R09 }]) {
    const x = byId(mkN(false, o), "air-near"), v = byId(mkN(true, o), "air-near");
    assert.equal(x.text, pre + REG); assert.equal(v.text, pre + "הטסה בתחום CTR / ATZ טעונה אישור לפי סעיף 7(ד) (המתייחס להטסה בקשר עין).");
    assert.deepEqual(x.basis.map(b => b.section), ["סעיף 7(ד)", "תקנה 34(א)(1)", "תקנה 34(ב)(1)", "CTR / ATZ / TMA"]); assert.deepEqual(v.basis.map(b => b.section), ["סעיף 7(ד)", "CTR / ATZ / TMA"]);
    assert.equal(x.basis[1].quote, EXPECT.R12_a1); assert.equal(x.basis[2].quote, EXPECT.R12_b1); if (o.rules09) assert.equal(x.basis[0].quote, R09T("7ד")); else assert.equal(x.basis[0].quote, undefined);
    checkQuotes([x, v], "near: ");
  }
  // אותו משפט (אחרי ״; ״) כמו ב-air-controlled מחוץ לקשר עין — מילה במילה, חוץ מ״כזה״ מול ״CTR / ATZ״
  const tailOf = t => t.slice(t.indexOf("טעונה אישור מראש")), n0 = byId(mkN(false), "air-near").text;
  assert.equal(tailOf(n0), tailOf(ctrText(false)), "אותו ניסוח תקנה 34 + 7(ד) בשני הפריטים"); assert.ok(ctrText(false).includes("בתחום כזה טעונה") && n0.includes("בתחום CTR / ATZ טעונה"));
  // vlos לא ידוע (undefined / null / 0 / ״״) = מחוץ לקשר עין, כמו ב-air-controlled
  for (const vl of [undefined, null, 0, ""]) assert.equal(byId(mkN(vl), "air-near").text, n0, "vlos=" + String(vl));
  // בקשר עין אין תקנה 34 בטקסט ובבסיס; מחוץ לקשר עין הטקסט אינו מייחס את האישור ל-7(ד) לבדו (7(ד) בא אחרי תקנה 34, עם ״המתייחס להטסה בקשר עין״)
  assert.ok(!/תקנה 34/.test(byId(mkN(true), "air-near").text)); assert.ok(n0.indexOf("תקנה 34") < n0.indexOf("7(ד)") && n0.split("7(ד)").length === 2);
});
test("רשת נקודות על הנתונים האמיתיים (כל המדינה בצעד גס + רשתות צפופות סביב נתב״ג ואילת-רמון, R = 100 / 200 / 1000 / 5000 מ׳, בקשר עין ומחוץ לו): 0 סתירות בין הודעות המרחב האחיות, 0 ״..״, 7(ה) תואם, הטקסט לא נחתך; ובכל סוג מקרה לפחות נקודה אחת (לא ריק)", () => {
  const seen = { ctrNear: 0, hitSameName: 0, amslHNear: 0, tmaNear: 0, pureNear: 0, hedge: 0, def: 0, pureNearBvlos: 0 }, bad = [];
  const sweep = (lat0, lat1, lon0, lon1, st, radii) => { for (const R of radii) for (let lat = lat0; lat <= lat1 + 1e-9; lat += st) for (let lon = lon0; lon <= lon1 + 1e-9; lon += st) for (const vl of [true, false]) {
    const res = gridRes(lat, lon, R, vl), ar = AS.check(A.airInput(res), airData, { airfieldScanM: cfg.thresholds.airfield_scan_m, nowMs: now.getTime() }), l = A.compute(res, airData, cfg, { rules09: R09, nowMs: now.getTime(), airCheck: ar });
    const lbl = [lat.toFixed(3), lon.toFixed(3), R, vl ? "vlos" : "bvlos"].join(","), near = byId(l, "air-near"), over = [].concat(ar.ctr, ar.atz, ar.tma), vx = byId(l, "vlos-exempt") || byId(l, "notam-req");
    for (const v of siblingViolations(l, ar)) bad.push(lbl + ": " + v);
    if (/undefined|NaN|\[object/.test(l.map(x => x.text).join(" "))) bad.push(lbl + ": undefined");
    const hasCtrHit = [].concat(ar.ctr, ar.atz).some(h => h.ground !== false), vE = byId(l, "vlos-exempt");
    if (vE) { if (vE.text.includes("חלים בנפרד") !== hasCtrHit) bad.push(lbl + ": חלים"); if (vE.text.includes(V_HEDGE + D73 + V_HEDGE_END)) seen.hedge++; if (vE.text.includes(V_DEF)) seen.def++; if (/מתייחסים לתחום CTR \/ ATZ/.test(vE.text) || vE.text.length > 1400 || vE.text.endsWith("…")) bad.push(lbl + ": 7(ה)"); if (vE.basis.some(b => b.section === "סעיף 7(ג)") !== (hasCtrHit || vE.text.includes(V_HEDGE) || vE.text.includes(V_UNK))) bad.push(lbl + ": בסיס 7(ג)"); if (vE.basis.some(b => b.section === "סעיף 7(ד)") !== (!hasCtrHit && (vE.text.includes(V_HEDGE) || vE.text.includes(V_UNK)))) bad.push(lbl + ": בסיס 7(ד)"); }
    if (near) {
      if (over.length) { seen.ctrNear++; if ([].concat(ar.nearMargin).some(h => over.some(o => o.name === h.name))) seen.hitSameName++; if (over.every(h => h.ground === false)) seen.amslHNear++; if (over.some(h => h.type === "TMA" && h.ground !== false)) seen.tmaNear++; }
      else { seen.pureNear++; if (!vl) { seen.pureNearBvlos++; if (!near.text.includes("לפי תקנה 34 לתקנות הכטב״ם הקטן הטסה בתחום CTR / ATZ טעונה אישור מראש") || !near.text.includes("(המתייחס להטסה בקשר עין) האישור הוא מאת " + APPROVERS_7D)) bad.push(lbl + ": near !vlos"); } }
    } else if (ar.nearMargin.some(h => h.ground !== false) && over.length && ar.nearMargin.filter(h => h.ground !== false).every(h => over.some(o => o.name === h.name || o.id === h.id))) seen.hitSameName++;
  } };
  sweep(29.4, 33.4, 34.2, 35.95, 0.1, [200, 1000, 5000]); sweep(31.75, 32.25, 34.75, 35.15, 0.02, [100, 200, 1000]); sweep(29.5, 30.0, 34.8, 35.1, 0.02, [100, 200, 1000]);
  assert.deepEqual(bad.slice(0, 8), [], bad.length + " הפרות");
  for (const [k, n] of Object.entries(seen)) assert.ok(n > 0, "הרשת לא כיסתה את המקרה: " + k + " " + JSON.stringify(seen));
});
test("7(ג)–(ד) בהודעת 7(ה) (המשפט המסויג וניסוח ״לא בוצעה / לא הכריעה״): התיאור מדויק מול הנוסח המאומת — 7(ג) מונה גם תחום אווירי של אזור מסוכן, אסור או מוגבל (לא רק CTR / ATZ), 7(ד) עוסק בקשר עין ב-CTR / ATZ; בבסיס נוסח כל סעיף, ובדף הבדיקות הפניה לשורת הכלל (הנוסח פעם אחת)", () => {
  // המקור: 7(ג) — המשפט האחרון קובע ש-CTR, ATZ ותחום אווירי של אזור מסוכן, אסור או מוגבל ״יחשבו כסגירה אווירית״; 7(ד) — הטסה בקשר עין בתחום CTR / ATZ בלי אישור
  const g = R09T("7ג"), last = g.split(". ").pop(), d4 = R09T("7ד");
  for (const f of ["אזור פיקוח שדה תעופה (CTR)", "בתחום אווירי של מנחת (ATZ)", "אזור מסוכן, אסור, או מוגבל", "יחשבו כסגירה אווירית"]) assert.ok(last.includes(f), "המשפט האחרון של 7(ג): " + f);
  for (const f of ["בקשר עין", "אזור פיקוח שדה תעופה", "בתחום אווירי של מנחת", "אישור"]) assert.ok(d4.includes(f), "7(ד): " + f); assert.ok(!/אזור מסוכן|אסור, או מוגבל/.test(d4.split(". ")[0].replace("אסורה הטסת", "")), "7(ד) עצמו אינו מונה אזור מסוכן / מוגבל");
  for (const f of ["אזור מסוכן, אסור, או מוגבל", "יחשבו כסגירה אווירית", "בקשר עין", "7(ג)", "7(ד)", "CTR", "ATZ"]) assert.ok(D73.includes(f), "התיאור כולל: " + f); assert.ok(D73.indexOf("7(ג)") < D73.indexOf("אזור מסוכן") && D73.indexOf("אזור מסוכן") < D73.indexOf("7(ד)"), "אזור מסוכן / אסור / מוגבל שייך ל-7(ג), לא ל-7(ד)");
  // בכל ענף שמתאר את 7(ג)–(ד) — אותו תיאור מלא, ואין עוד ניסוח שמצמצם לשניהם ״CTR / ATZ״ בלבד
  for (const [nm, ar] of [["TMA", airCk({ tma: [tmaHit()] })], ["קרבה", airCk({ nearMargin: [hit({ edgeM: 300 })] })], ["שדה קרוב", airCk({ proxy: [px1] })], ["לא בוצעה", { ok: false, message: "x" }], ["לא הכריעה", airCk({ controlled: null })]]) for (const o of [{}, { rules09: R09 }]) {
    const vx = byId(withAir(ar, fakeRes(80, true), o), "vlos-exempt"), v = vx.text, lbl = nm + (o.rules09 ? " (rules09)" : "");
    assert.ok(v.includes(D73) && v.includes("אזור מסוכן, אסור, או מוגבל") && !/מתייחסים לתחום CTR \/ ATZ|\(CTR \/ ATZ\)/.test(v), lbl + ": " + v);
    assert.equal(v.split("אזור מסוכן, אסור, או מוגבל").length - 1, 1, lbl + ": התיאור פעם אחת");
    assert.deepEqual(vx.basis.map(b => b.section).slice(1, 3), ["סעיף 7(ג)", "סעיף 7(ד)"], lbl);
    if (o.rules09) { assert.equal(vx.basis[1].quote, g); assert.equal(vx.basis[2].quote, d4); } else { assert.equal(vx.basis[1].quote, undefined); assert.equal(vx.basis[2].quote, undefined); }
  }
  // אין תיאור כזה כשההודעה האחות קובעת פגיעה ב-CTR / ATZ (״חלים״) או כשאין הודעת מרחב מבוקר
  for (const ar of [airCk({ ctr: [hit()] }), CLEAR, airCk({ tma: [tmaHit({ ground: false })] })]) assert.ok(!byId(withAir(ar, fakeRes(80, true)), "vlos-exempt").text.includes(D73));
  // אזור אסור / מוגבל / מסוכן שחופף לסגירה (a17, החולה) + שדה קרוב: שתי ההודעות על האזור הזה אינן סותרות — המשפט על האזור, ואחריו 7(ג) כולל אזור מסוכן, אסור או מוגבל
  { const data = mkData("hula"), res = C.analyze(Object.assign({}, base, { lat: 33.09, lon: 35.6, radius: 300, vlos: true, heightM: 80 }), data, cfg, now), advs = A.compute(res, airData, cfg, { rules09: R09, nowMs: now.getTime() }), vx = byId(advs, "vlos-exempt");
    assert.ok(res.zones.inside.some(z => z.src === "a17") && byId(advs, "air-proxy") && !byId(advs, "air-controlled"));
    assert.ok(vx.text.includes("הסגירה חופפת ל-LLP01 ״החולה״ (אזור אסור/מוגבל/מסוכן)") && vx.text.indexOf("הסגירה חופפת") < vx.text.indexOf(V_HEDGE) && vx.text.includes(V_HEDGE + D73 + V_HEDGE_END), vx.text);
    // דף הבדיקות: ההפניה לשורות 7(ג) ו-7(ד) והנוסח של כל אחד פעם אחת בדף
    const m = modelOf(res, data, { advisories: advs, advisoryAck: {} }), row = m.checks.find(r => r[0] === vx.title), pg = pageText(m), cell = plain(row[2]);
    assert.ok(cell.includes("פמ״ת ב-09 סעיף 7(ג): הנוסח המלא בשורה ״מרחק מגבול אזור הפעילות שאושר״ למעלה") && cell.includes("פמ״ת ב-09 סעיף 7(ד): הנוסח המלא בשורה ״הפעלה באזור פיקוח שדה תעופה או בתחום אווירי של מנחת״ למעלה") && cell.includes("פמ״ת ב-09 סעיף 7(ה): הנוסח המלא בשורה"), cell);
    assert.ok(row[1].includes("פמ״ת ב-09 סעיף 7(ג)") && row[1].includes("פמ״ת ב-09 סעיף 7(ד)")); for (const id of ["7ג", "7ד", "7ה"]) assert.equal(pg.split(R09T(id)).length - 1, 1, id + " כלשונו פעם אחת בדף");
    // בפאנל שבמסך — הנוסח המלא של 7(ג) ו-7(ד) בפרטי המקורות של ההודעה
    const h = A.html(advs, {}), at = h.lastIndexOf("<li ", h.indexOf('data-adv="vlos-exempt"')), li = h.slice(at, h.indexOf("</li>", at)); const EH = x => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); assert.ok(li.includes(EH(R09T("7ג"))) && li.includes(EH(R09T("7ד"))), "נוסח 7(ג) ו-7(ד) בפרטי המקורות");
  }
  // ענף ״חלים״ (CTR / ATZ) — לא השתנה: 7(ג) בבסיס; 7(ד) מצוטט בהודעה האחות
  const dd = byId(withAir(airCk({ ctr: [hit()] }), fakeRes(80, true), { rules09: R09 }), "vlos-exempt"); assert.ok(dd.text.includes("האזור בתחום CTR / ATZ (ראו ההודעה למעלה): חלים בנפרד סעיפים 7(ג)–(ד); בנוסח 7(ד) הדרישה לאישור אינה מותנית בגובה הטיסה.")); assert.deepEqual(dd.basis.map(b => b.section), ["סעיף 7(ה)", "סעיף 7(ג)", "סעיף 3.ד.4"]);
});
/* =============== סיבוב 3: בלי ״..״ לעולם (שם / מקור / הודעה שמסתיימים בנקודה, ״!״, ״?״, ״:״, ״;״) =============== */
const AP7 = "מנהל יחידת הנת״א בשדה התעופה, או מנח״ט תעבורה אווירית רש״ת, או ממפעיל המנחת";
test("בלי ״..״ — מחרוזת דינמית שמסתיימת בסימן סיום (שם CTR / ATZ, שם מרחב AMSL, מקור הנתונים, הודעת כשל, פער): משפט אחד נגמר בסימן אחד, במילים המדויקות", () => {
  const T = (ar, id, res) => byId(withAir(ar, res || fakeRes(80, true)), id).text;
  // air-controlled: שם שנגמר בנקודה / ״!״ / ״?״ / ״:״ / ״;״ — בקשר עין ובלעדיו, וגם כשהשם האחרון ברשימה
  for (const e of [".", "!", "?", ":", ";"]) {
    const nm = "CTR נתב״ג" + e, t = T(airCk({ ctr: [hit({ name: nm })] }), "air-controlled");
    assert.equal(t, "האזור בתחום " + nm + " לפי פמ״ת ב-09 סעיף 7(ד) נדרש אישור מאת " + AP7 + ".", e);
    const nv = T(airCk({ ctr: [hit({ name: nm })] }), "air-controlled", fakeRes(80, false));
    assert.ok(nv.startsWith("האזור בתחום " + nm + " לפי תקנה 34 לתקנות הכטב״ם הקטן הטסה בתחום כזה טעונה אישור") && nv.endsWith("או ממפעיל המנחת."), e + ": " + nv);
    assert.ok(!DOTS.test(t) && !DOTS.test(nv), e);
  }
  // שם בלי סימן סיום מקבל נקודה אחת; שני שמות — רק האחרון נגמר במשפט; גבול חלקי אחריו
  assert.equal(T(airCk({ ctr: [hit({ name: "CTR א" }), hit({ id: "B", type: "ATZ", name: "ATZ ב." , partial: true })] }), "air-controlled"), "האזור בתחום CTR א, ATZ ב. לפי פמ״ת ב-09 סעיף 7(ד) נדרש אישור מאת " + AP7 + ". חלק מגבולות ATZ ב. חסרים בנתונים.");
  // TMA על הקרקע + CTR עם שם בנקודה (שני הענפים באותה הודעה)
  { const t = T(airCk({ ctr: [hit({ name: "CTR א." })], tma: [tmaHit({ name: "TMA ב." })] }), "air-controlled"); assert.ok(t.startsWith("האזור בתחום CTR א. לפי פמ״ת ב-09 סעיף 7(ד) נדרש אישור מאת " + AP7 + ". האזור בתחום TMA ב. (מרחב מבוקר שרצפתו בקרקע). המערכת אינה מכריעה"), t); assert.ok(!DOTS.test(t), t); }
  // air-amsl: שם בלי רצפה (אין ״(מ-… רגל AMSL)״) שמסתיים בנקודה — גם כשיש אחריו ״ובסמוך״
  { const am = hit({ name: "מרחב AMSL.", ground: false, floorFt: undefined }), t = T(airCk({ ctr: [am] }), "air-amsl"); assert.equal(t, "האזור בתחום האופקי של מרחב AMSL. הרצפה נמדדת מעל פני הים ואין במערכת נתוני גובה קרקע, ולכן לא הוכחה הפרדה אנכית (הבדיקה שמרנית); יש לבדוק מול יחידת הנת״א אם הרצפה נמוכה מגובה הטיסה במקום.");
    const t2 = T(airCk({ ctr: [am], nearMargin: [hit({ id: "N", name: "ק.", ground: false, floorFt: undefined, edgeM: 300 })] }), "air-amsl"); assert.ok(t2.startsWith("האזור בתחום האופקי של מרחב AMSL. ובסמוך לק. — 300 מ׳ מקצה האזור. הרצפה נמדדת"), t2); assert.ok(!DOTS.test(t) && !DOTS.test(t2)); }
  // air-note: מקור שנגמר בנקודה / ״!״ — המשפט הבא אחריו, ללא נקודה כפולה; ומקור רגיל מקבל נקודה
  const NB = "נבדק מול גבולות דיגיטליים של ", NS = " מרחבים ללא גבול דיגיטלי (בעיקר צבאיים, בתרשים בלבד) נבדקו לפי קרבה לשדה תעופה בלבד.";
  for (const [src, one, two] of [["AIP בדיקה.", NB + "AIP בדיקה.", NB + "AIP בדיקה." + NS], ["AIP בדיקה!", NB + "AIP בדיקה!", NB + "AIP בדיקה!" + NS], ["AIP בדיקה?", NB + "AIP בדיקה?", NB + "AIP בדיקה?" + NS], ["AIP בדיקה", NB + "AIP בדיקה.", NB + "AIP בדיקה." + NS]]) {
    assert.equal(T(Object.assign({}, CLEAR, { source: src }), "air-note"), one, src); assert.equal(T(Object.assign({}, CLEAR, { source: src, stats: { none: 2 } }), "air-note"), two, src);
  }
  // air-unavailable: הודעת כשל / פער / סיבה שנגמרות בנקודה; ללא סיבה — בלי נקודתיים
  const TL = " אין בכך אישור שהאזור מחוץ למרחב מבוקר — יש לבדוק מול הפמ״ת ויחידת הנת״א.", HD = "בדיקת המרחב האווירי המבוקר (CTR / ATZ / TMA) ";
  assert.equal(byId(withAir({ ok: false, message: "הנתונים חסרים." }), "air-unavailable").text, HD + "לא בוצעה: הנתונים חסרים." + TL);
  assert.equal(byId(withAir({ ok: false, message: "הנתונים חסרים" }), "air-unavailable").text, HD + "לא בוצעה: הנתונים חסרים." + TL);
  assert.equal(byId(withAir({ ok: false, message: "חסר!" }), "air-unavailable").text, HD + "לא בוצעה: חסר!" + TL);
  assert.equal(byId(withAir(Object.assign({}, CLEAR, { controlled: null, gaps: ["פער בנתונים."] })), "air-unavailable").text, HD + "לא הכריעה: פער שדווח בבדיקה: פער בנתונים." + TL);
  assert.equal(byId(withAir(airCk({ reasons: ["סיבה."] })), "air-unavailable").text, HD + "לא הכריעה: בבדיקה סומן מרחב מבוקר או קרבה אליו, אך לא פורט פריט להצגה; סיבה." + TL);
  assert.equal(byId(withAir({ ok: false }), "air-unavailable").text, HD + "לא בוצעה: הנתונים חסרים." + TL);
  // הודעות הגובה: שם כלי טיס / תווית אזור שנגמרים בנקודה — באמצע משפט, לא יוצרים ״..״
  const c3 = Object.assign({}, cfg, { sora: { aircraft: { "כבד.": { mtom: 30 }, "כבד!": { mtom: 40 } } } });
  { const r = fakeRes(60, false, { zones: { inside: [{ src: "b09", label: "אזור ב." }, { src: "a17", label: "אזור א." }], near: [] } }); r.inp.aircraft = ["כבד.", "כבד!"];
    const l = A.compute(r, null, c3, { airCheck: CLEAR }); assert.ok(byId(l, "h-mass") && byId(l, "notam-req").text.includes("(אזור ב.);")); for (const x of l) assert.ok(!DOTS.test(x.text) && !DOTS.test(x.title), x.id + ": " + x.text);
    const r2 = fakeRes(60, true, { zones: { inside: [{ src: "a17", label: "אזור א." }], near: [] } }), l2 = A.compute(r2, null, c3, { airCheck: CLEAR }); assert.ok(byId(l2, "vlos-exempt").text.includes("הסגירה חופפת לאזור א. (אזור אסור/מוגבל/מסוכן)")); for (const x of l2) assert.ok(!DOTS.test(x.text), x.id); }
});
// פזז: מחרוזות דינמיות אקראיות (שמות שנגמרים בכל סימן סיום, מקורות, הודעות, פערים, תוויות) על כל צירופי ענפי המרחב האווירי; אין ״..״ ואין ״!.״ ״?.״ בשום פלט (כותרות, טקסטים, שורות דף הבדיקות והפאנל)
test("בלי ״..״ — פזז אקראי (מקור קבוע) על כל ענפי air-* והגובה: כותרות, טקסטים, reportRows ו-html", () => {
  let s = 20240611; const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)], chance = p => rnd() < p, int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const NAMES = ["CTR נתב״ג", "CTR נתב״ג.", "ATZ הרצליה!", "TMA דן?", "TMA דרום:", "מרחב אילת;", "Ben-Gurion TMA.", "A.B.", "LLBG (CTR).", "<b>x</b>.", "שם", "שם.", "ש", "x".repeat(90) + "."];
  const SRCS = ["AIP בדיקה", "AIP בדיקה.", "AIRAC 2/26!", "מקור?", "", "AIP ישראל; 1/26;", "מקור ארוך ".repeat(12)], MSGS = ["הנתונים חסרים.", "חסר!", "שגיאה?", "", "הנתונים: חסרים;", "טקסט"], GAPS = ["נשלפו לפני 3 ימים.", "פער בנתונים.", "פער!", "מחוץ לכיסוי.", "נשלפו לפני 1,234 ימים", "רשימת השדות מכסה 5 ק״מ.", "פגום."];
  const LBL = ["LLP01 ״החולה״", "אזור א.", "אזור ב!", "5 ״הר״.", "x?"], AC = ["כבד.", "כבד!", "קל", "ענק?"];
  const cfgF = Object.assign({}, cfg, { sora: { aircraft: { "כבד.": { mtom: 30 }, "כבד!": { mtom: 40 }, "קל": { mtom: 5 }, "ענק?": { mtom: 150 } } } });
  const mkHit = (i, o) => hit(Object.assign({ id: "H" + i + (chance(0.3) ? "" : "x" + int(0, 3)), type: pick(["CTR", "ATZ", "TMA", "CTA"]), name: pick(NAMES), floorFt: pick([0, 0, undefined, 1500, 5000]), ground: chance(0.7), edgeM: int(0, 900), partial: chance(0.2), approx: chance(0.1) }, o || {}));
  const stripQ = h => h.replace(/<span class='muted'>.*?<\/span>/g, "").replace(/<details.*?<\/details>/g, "");
  const seen = { ctr: 0, tma: 0, near: 0, proxy: 0, amsl: 0, off: 0, note: 0, h: 0 }; let cases = 0;
  for (let n = 0; n < 700; n++) {
    const ar = chance(0.1) ? { ok: false, message: pick(MSGS) } : Object.assign({}, CLEAR, { controlled: pick([true, true, false, null]), source: pick(SRCS), gaps: chance(0.5) ? [pick(GAPS)] : [], complete: chance(0.7), covered: chance(0.9), reasons: chance(0.4) ? [pick(MSGS)] : [], stats: chance(0.3) ? { none: int(0, 3) } : undefined,
      ctr: Array.from({ length: int(0, 2) }, (_, i) => mkHit(i, { type: "CTR" })), atz: Array.from({ length: int(0, 1) }, (_, i) => mkHit(i + 5, { type: "ATZ" })), tma: Array.from({ length: int(0, 2) }, (_, i) => mkHit(i + 7, { type: "TMA" })),
      nearMargin: Array.from({ length: int(0, 4) }, (_, i) => mkHit(i + 9)), proxy: Array.from({ length: int(0, 2) }, () => ({ name: pick(NAMES), icao: pick(["LLXX", "LLBG", "", "AB."]), edgeM: int(0, 9000) })) });
    const vlos = chance(0.5), r = fakeRes(pick([30, 50, 60, 80, 100, 120]), vlos, { zones: { inside: Array.from({ length: int(0, 2) }, () => ({ src: pick(["a17", "b09"]), label: pick(LBL) })), near: [] } }); r.inp.aircraft = Array.from({ length: int(0, 3) }, () => pick(AC));
    const l = A.compute(r, null, cfgF, { airCheck: ar, rules09: chance(0.5) ? R09 : undefined }); cases++;
    for (const x of l) { assert.ok(!DOTS.test(x.title) && !DOTS.test(x.text), "n=" + n + " " + x.id + ": " + x.text); if (x.kind === "airspace") seen[{ "air-controlled": "ctr", "air-near": "near", "air-proxy": "proxy", "air-amsl": "amsl", "air-unavailable": "off", "air-note": "note" }[x.id]]++; else seen.h++; if (x.id === "air-controlled" && /\(מרחב מבוקר שרצפתו בקרקע\)/.test(x.text)) seen.tma++; }
    const rows = A.reportRows(l, {}, cfgF).map(rw => plain(stripQ(rw[2]))).join("\n"), pan = plain(stripQ(A.html(l, {})));
    assert.ok(!DOTS.test(rows), "n=" + n + " reportRows: " + rows.slice(0, 300)); assert.ok(!DOTS.test(pan), "n=" + n + " html");
  }
  // הפזז באמת עבר דרך כל הענפים (אחרת הבדיקה ריקה)
  for (const k of Object.keys(seen)) assert.ok(seen[k] >= 15, "ענף לא נבדק מספיק: " + k + "=" + seen[k]); assert.equal(cases, 700);
});
/* =============== סיבוב 3: התאמת מספר לשם העצם במספרי ההודעות (tally / סומנו / לא אושרו / לידיעה) — 0, 1, 2, 3, 11 =============== */
test("TEXT.tally: התאמת מספר לכל מיקום (סה״כ / סומנו / לא אושרו / לידיעה) ב-0, 1, 2, 3, 11 — מילולית", () => {
  const T = A.TEXT.tally, U = " על ידי המבקש";
  assert.equal(T(0, 0, 0, 0), "אין הודעות ותזכורות");
  // סה״כ: 1 / 2 / 3 / 11 (שאר המיקומים במצב נייטרלי)
  assert.equal(T(1, 0, 1, 0), "הודעה או תזכורת אחת: המבקש לא סימן אף הודעה · הודעה אחת לא אושרה" + U);
  assert.equal(T(2, 0, 2, 0), "שתי הודעות ותזכורות: המבקש לא סימן אף הודעה · שתי הודעות לא אושרו" + U);
  assert.equal(T(3, 0, 3, 0), "3 הודעות ותזכורות: המבקש לא סימן אף הודעה · 3 הודעות לא אושרו" + U);
  assert.equal(T(11, 0, 11, 0), "11 הודעות ותזכורות: המבקש לא סימן אף הודעה · 11 הודעות לא אושרו" + U);
  // סומנו: 0 / 1 / 2 / 3 / 11
  assert.equal(T(1, 1, 0, 0), "הודעה או תזכורת אחת: המבקש סימן ״ראיתי / קיבלתי אישור״ בהודעה אחת · אין הודעה שלא אושרה" + U);
  assert.equal(T(2, 2, 0, 0), "שתי הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ בשתי הודעות · אין הודעה שלא אושרה" + U);
  assert.equal(T(3, 3, 0, 0), "3 הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ ב-3 הודעות · אין הודעה שלא אושרה" + U);
  assert.equal(T(11, 11, 0, 0), "11 הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ ב-11 הודעות · אין הודעה שלא אושרה" + U);
  // לא אושרו: 0 (למעלה) / 1 / 2 / 3 / 11 — ביחד עם סומנו
  assert.equal(T(2, 1, 1, 0), "שתי הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ בהודעה אחת · הודעה אחת לא אושרה" + U);
  assert.equal(T(3, 1, 2, 0), "3 הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ בהודעה אחת · שתי הודעות לא אושרו" + U);
  assert.equal(T(14, 3, 11, 0), "14 הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ ב-3 הודעות · 11 הודעות לא אושרו" + U);
  // לידיעה בלבד: 0 (לא מוצג) / 1 / 2 / 3 / 11
  assert.equal(T(1, 0, 0, 1), "הודעה או תזכורת אחת: המבקש לא סימן אף הודעה · אין הודעה שלא אושרה" + U + " · הודעה אחת לידיעה בלבד");
  assert.equal(T(2, 0, 0, 2), "שתי הודעות ותזכורות: המבקש לא סימן אף הודעה · אין הודעה שלא אושרה" + U + " · שתי הודעות לידיעה בלבד");
  assert.equal(T(3, 0, 0, 3), "3 הודעות ותזכורות: המבקש לא סימן אף הודעה · אין הודעה שלא אושרה" + U + " · 3 הודעות לידיעה בלבד");
  assert.equal(T(11, 0, 0, 11), "11 הודעות ותזכורות: המבקש לא סימן אף הודעה · אין הודעה שלא אושרה" + U + " · 11 הודעות לידיעה בלבד");
  // מעורב
  assert.equal(T(4, 1, 2, 1), "4 הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ בהודעה אחת · שתי הודעות לא אושרו" + U + " · הודעה אחת לידיעה בלבד");
  assert.equal(T(14, 2, 1, 11), "14 הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ בשתי הודעות · הודעה אחת לא אושרה" + U + " · 11 הודעות לידיעה בלבד");
  assert.equal(T(11, 5, 3, 3), "11 הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ ב-5 הודעות · 3 הודעות לא אושרו" + U + " · 3 הודעות לידיעה בלבד");
  assert.equal(T(3, 1, 1, 1), "3 הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ בהודעה אחת · הודעה אחת לא אושרה" + U + " · הודעה אחת לידיעה בלבד");
  // לעולם לא ״1 הודעות״ / ״0 הודעות״ / ״N סומן אישור״ / ״הודעות אחת״; מספר ליד שם עצם רק מ-3 ומעלה
  const bad = /(^|[^\d,])[01] הודעות|[01] מתוך|הודעות אחת|הודעה שתי|\d+ סומן אישור|ב-[012] הודעות|בהודעות אחת|בשתי הודעה\b|בהודעה (שתי|3)|\d+ המבקש סימן|\d+ הודעות סומנה|\d+ הודעות לא אושרה|שתי הודעות (סומנה|לא אושרה)\b|הודעה אחת (סומנו|לא אושרו)/;
  for (let n = 0; n <= 13; n++) for (let a = 0; a <= n; a++) for (let u = 0; a + u <= n; u++) { const t = T(n, a, u, n - a - u); assert.ok(!bad.test(t), n + "," + a + "," + u + ": " + t); }
  // טווח ההתאמה: אין תלות בגודל הקלט (שמות שם עצם רבים ל-3 ומעלה)
  for (const k of [3, 4, 10, 11, 12, 21, 100]) assert.equal(T(k, k, 0, 0), k + " הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ ב-" + k + " הודעות · אין הודעה שלא אושרה" + U);
});
test("שורת הפתיחה בדף הבדיקות (reportRows): התאמת מספר בכל מצב אישור של 11 הודעות (0 / 1 / 2 / 3 / 11 סומנו) ובקבוצות 1 / 2 / 3", () => {
  const mk = n => Array.from({ length: n }, (_, i) => ({ id: "x" + (i + 1), kind: "height", level: "info", title: "כותרת " + (i + 1), text: "טקסט " + (i + 1), basis: [] }));
  const head = (n, k, info) => { const l = mk(n); if (info) l.push(...info); const ack = {}; l.slice(0, k).forEach(x => { ack[x.id] = true; }); return A.reportRows(l, ack, cfg)[0][2].split("</b>")[0].replace(/^<b>/, ""); };
  const U = " על ידי המבקש", L11 = "11 הודעות ותזכורות: ";
  assert.equal(head(11, 0), L11 + "המבקש לא סימן אף הודעה · 11 הודעות לא אושרו" + U);
  assert.equal(head(11, 1), L11 + "המבקש סימן ״ראיתי / קיבלתי אישור״ בהודעה אחת · 10 הודעות לא אושרו" + U);
  assert.equal(head(11, 2), L11 + "המבקש סימן ״ראיתי / קיבלתי אישור״ בשתי הודעות · 9 הודעות לא אושרו" + U);
  assert.equal(head(11, 3), L11 + "המבקש סימן ״ראיתי / קיבלתי אישור״ ב-3 הודעות · 8 הודעות לא אושרו" + U);
  assert.equal(head(11, 11), L11 + "המבקש סימן ״ראיתי / קיבלתי אישור״ ב-11 הודעות · אין הודעה שלא אושרה" + U);
  assert.equal(head(11, 10), L11 + "המבקש סימן ״ראיתי / קיבלתי אישור״ ב-10 הודעות · הודעה אחת לא אושרה" + U);
  assert.equal(head(11, 9), L11 + "המבקש סימן ״ראיתי / קיבלתי אישור״ ב-9 הודעות · שתי הודעות לא אושרו" + U);
  assert.equal(head(1, 0), "הודעה או תזכורת אחת: המבקש לא סימן אף הודעה · הודעה אחת לא אושרה" + U);
  assert.equal(head(2, 2), "שתי הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ בשתי הודעות · אין הודעה שלא אושרה" + U);
  assert.equal(head(3, 1), "3 הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ בהודעה אחת · שתי הודעות לא אושרו" + U);
  // הודעות לידיעה בלבד (pageOnly) נספרות בנפרד: 3 לידיעה + 0 / 2 מסומנות
  const po = c => Array.from({ length: c }, (_, i) => ({ id: "p" + (i + 1), kind: "airspace", level: "info", title: "מקור " + (i + 1), text: "מקור", basis: [], pageOnly: true }));
  assert.equal(head(0, 0, po(1)), "הודעה או תזכורת אחת: המבקש לא סימן אף הודעה · אין הודעה שלא אושרה" + U + " · הודעה אחת לידיעה בלבד");
  assert.equal(head(0, 0, po(2)), "שתי הודעות ותזכורות: המבקש לא סימן אף הודעה · אין הודעה שלא אושרה" + U + " · שתי הודעות לידיעה בלבד");
  assert.equal(head(2, 2, po(3)), "5 הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ בשתי הודעות · אין הודעה שלא אושרה" + U + " · 3 הודעות לידיעה בלבד");
  assert.equal(head(8, 1, po(11)), "19 הודעות ותזכורות: המבקש סימן ״ראיתי / קיבלתי אישור״ בהודעה אחת · 7 הודעות לא אושרו" + U + " · 11 הודעות לידיעה בלבד");
  // אין הודעות כלל: אין שורות (אין שורת פתיחה ״אין הודעות ותזכורות״ בדף — הפונקציה מחזירה [])
  assert.deepEqual(A.reportRows([], {}, cfg), []);
  // הפאנל שבמסך: ״N מתוך M הודעות סומנו״ — לא ״N הודעות לא סומנו״ בלשון רבים שגויה
  assert.ok(A.html(mk(11), {}).includes("0 מתוך 11 הודעות סומנו.")); assert.ok(A.html(mk(11), { x1: true, x2: true }).includes("2 מתוך 11 הודעות סומנו.")); assert.ok(A.html(mk(11), Object.fromEntries(mk(11).map(x => [x.id, true]))).includes("11 מתוך 11 הודעות סומנו."));
  assert.equal(A.TEXT.count(11, 0), "0 מתוך 11 הודעות סומנו"); assert.equal(A.TEXT.count(2, 1), "1 מתוך 2 הודעות סומנו"); assert.equal(A.TEXT.count(1, 0), "ההודעה היחידה לא סומנה");
});

/* =============== סיבוב F1 (תיקוני הביקורת על חיווט הממשק): מספרים בשורת RTL (2,000 ≠ 000,2) ושם נגיש ייחודי לכל תיבת סימון =============== */
// ״<bdi dir=ltr>2</bdi>,<bdi dir=ltr>000</bdi>״ — כל bdi הוא בידוד נפרד, ובשורה מימין לשמאל הפסיק והסדר בין שני הבידודים מתהפכים: ״000,2״. לכן כל צורת מספר שהמודול מפיק חייבת להישאר אסימון אחד
const BD = t => "<bdi dir='ltr'>" + t + "</bdi>";
// פיצול שגוי = שני bdi סמוכים שביניהם רק מפריד של מספר (אלפים / שעה / עשרוני / תאריך / טווח / אחוז / מעלות). מחזיר את מקרי הפיצול שנמצאו
const splitNums = h => [].concat([...h.matchAll(/\d<\/bdi>[,:]<bdi dir='ltr'>\d/g)],            // אלפים / שעה
  [...h.matchAll(/[A-Za-z0-9]<\/bdi>[.\/–-]<bdi dir='ltr'>[A-Za-z0-9]/g)],                        // עשרוני / תאריך / טווח / שם מורכב
  [...h.matchAll(/\d<\/bdi>[%°]/g)]).map(m => m[0]);                                                // אחוז / מעלות מחוץ ל-bdi של המספר
test("ltrHtml: כל צורת מספר נשארת אסימון אחד — אלפים (2,000 / 12,500 / 1,000.5 / 1,000,000), עשרוני, טווח, אחוז, שעה, תאריך, FL, ק״מ, מעלות", () => {
  const E = C.esc;
  for (const [src, want] of [
    ["מ-2,000 רגל", "מ-" + BD("2,000") + " רגל"],
    ["(מ-12,500 רגל AMSL)", "(מ-" + BD("12,500") + " רגל " + BD("AMSL") + ")"],
    ["1,000.5 מ׳", BD("1,000.5") + " מ׳"],
    ["1,000,000 רגל", BD("1,000,000") + " רגל"],
    ["לפני 1,234 ימים", "לפני " + BD("1,234") + " ימים"],
    ["TMA 3 (מ-3,000 רגל AMSL) ועוד 1", BD("TMA 3") + " (מ-" + BD("3,000") + " רגל " + BD("AMSL") + ") ועוד " + BD("1")],
    ["מ-2,000 עד 3,500 רגל", "מ-" + BD("2,000") + " עד " + BD("3,500") + " רגל"],
    ["2,000–3,000 רגל", BD("2,000–3,000") + " רגל"],
    ["100-200 מ׳", BD("100-200") + " מ׳"],
    ["100.004 מ׳", BD("100.004") + " מ׳"],
    ["1.2 ק״מ", BD("1.2") + " ק״מ"],
    ["12.0 ק״מ", BD("12.0") + " ק״מ"],
    ["950 מ׳", BD("950") + " מ׳"],
    ["ב-50% מהשטח", "ב-" + BD("50%") + " מהשטח"],
    ["45° צפון", BD("45°") + " צפון"],
    ["בשעה 12:30", "בשעה " + BD("12:30")],
    ["בין 08:15–17:45 ו-12:30:45", "בין " + BD("08:15–17:45") + " ו-" + BD("12:30:45")],
    ["בתוקף 06.08.2026", "בתוקף " + BD("06.08.2026")],
    ["(בתוקף 06.08.2026)", "(בתוקף " + BD("06.08.2026") + ")"],
    ["עדכון 1/26", "עדכון " + BD("1/26")],
    ["AIP ישראל, AIRAC 2/26 (26.11.2026)", BD("AIP") + " ישראל, " + BD("AIRAC 2/26") + " (" + BD("26.11.2026") + ")"],
    ["מעל FL 095 ומתחת", "מעל " + BD("FL 095") + " ומתחת"],
    ["ENR 1.4 ו-7(ה)", BD("ENR 1.4") + " ו-" + BD("7") + "(ה)"],
    ["(32.099128, 34.816617)", "(" + BD("32.099128") + ", " + BD("34.816617") + ")"],   // זוג עם פסיק ורווח: שני אסימונים, בסדר הקריאה של העברית
    ["סעיפים 7, 8 ו-9", "סעיפים " + BD("7") + ", " + BD("8") + " ו-" + BD("9")],   // רשימה: הפסיק אינו מחבר (אחרת הסדר מתהפך)
    ["הגובה 100. הבא", "הגובה " + BD("100") + ". הבא"],
    ["עד 2,000.", "עד " + BD("2,000") + "."],
    ["LLBG,2000", BD("LLBG") + "," + BD("2000")],   // פסיק אחרי אות לטינית (לא אחרי ספרה) אינו אלפים
    ["FL095,500 ו-LLBG12,500", BD("FL095,500") + " ו-" + BD("LLBG12,500")],
    ["11,000 רגל (צפון) / 5,000 רגל (דרום)", BD("11,000") + " רגל (צפון) / " + BD("5,000") + " רגל (דרום)"],
    ["CTR נתב״ג LLBG", BD("CTR") + " נתב״ג " + BD("LLBG")]
  ]) assert.equal(A.ltrHtml(src, E), want, src);
});
test("ltrHtml: תכונות — הסרת ה-bdi מחזירה בדיוק את הטקסט הנמלט; אין פיצול מספר בין שני bdi (פסיק / נקודתיים / נקודה / טווח / אחוז / מעלות); חסין לקלט עוין ואורך (סדרה דטרמיניסטית)", () => {
  const E = C.esc, FR = ["2,000", "12,500", "1,000.5", "7", "8", ", ", ",", " ", "12:30", "26.11.2026", "AMSL", "LLBG", "Ben-Gurion TMA - Southern", "50%", "45°", "FL 095", "1.2", "ק״מ", "רגל", "(", ")", "מ-", "-", "–", "/", ".", " — ", "0", "ABC,12", "1/26", "<b>", "&", "\"", ":", "%", "°", "100-200", "ב-", "3,000"];
  let seed = 20260101; const rnd = n => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed % n; };
  const strip = h => h.replace(/<bdi dir='ltr'>|<\/bdi>/g, "");
  for (let i = 0; i < 4000; i++) {
    const t = Array.from({ length: 1 + rnd(14) }, () => FR[rnd(FR.length)]).join(" "), h = A.ltrHtml(t, E);   // פריטים מופרדים ברווח (טקסט אמיתי; הדבקה ללא רווח כמו ״AMSL12,500״ אינה צורה שהמודול מפיק)
    assert.equal(strip(h), E(t), JSON.stringify(t));
    assert.deepEqual(splitNums(h), [], JSON.stringify(t) + " → " + h);
    for (const m of h.matchAll(/<bdi dir='ltr'>([^<]*)<\/bdi>/g)) assert.ok(/^[A-Za-z0-9]/.test(m[1]) && /[A-Za-z0-9%°]$/.test(m[1]), "אסימון מתחיל ונגמר בתו אלפא-נומרי (או % / °): " + m[1]);
  }
  const long = "1,000 ".repeat(230); assert.ok(A.ltrHtml(long, E).length > long.length); assert.ok(A.ltrHtml("9".repeat(5000) + ",", E).length > 5000, "מחרוזת ספרות ארוכה: בלי תקיעה");
});
test("מספרים בפלט האמיתי של המודול (air-amsl עם רצפה 2,000 / 12,500, נתוני אמת עם 6,000, ״לפני 1,234 ימים״): הפאנל ודף הבדיקות מכילים את המספר שלם ב-bdi אחד — ואף פיצול", () => {
  const two = withAir(airCk({ tma: [tmaHit({ id: "T2", name: "TMA גבוה", ground: false, floorFt: 2000 }), tmaHit({ id: "T3", name: "TMA עליון", ground: false, floorFt: 12500 })] }), fakeRes(120, false));
  const note = withAir(Object.assign({}, CLEAR, { gaps: ["נשלפו לפני 1,234 ימים"] }));
  const real = gridList(31.83, 35.04, 100), outs = [];
  for (const l of [two, note, real]) outs.push(A.html(l, {}), A.reportRows(l, {}, cfg).map(r => r[2]).join("\n"));
  const [pn, rr] = outs; assert.ok(byId(two, "air-amsl").text.includes("(מ-2,000 רגל AMSL)") && byId(two, "air-amsl").text.includes("12,500"));
  for (const o of [pn, rr]) { assert.ok(o.includes(BD("2,000")) && o.includes(BD("12,500")), o.slice(0, 200)); assert.ok(!o.includes(BD("2") + ",") && !o.includes(BD("12") + ",") && !o.includes(BD("000")), "אין פיצול של מספר האלפים"); }
  assert.ok(outs[2].includes(BD("1,234")) && outs[3].includes(BD("1,234")), "לפני 1,234 ימים");
  assert.ok(outs[4].includes(BD("6,000")) && outs[5].includes(BD("6,000")), "נתוני אמת: 6,000 רגל");
  for (const o of outs) assert.deepEqual(splitNums(o), [], "פיצול מספר בפלט האמיתי");
  // כל סוגי ההודעות בכל המקרים שבקובץ: אף ריצת bdi אינה מפצלת מספר
  for (const [, data, res] of allCases()) for (const l of [A.compute(res, airData, cfg, { rules09: R09, nowMs: now.getTime() }), A.compute(res, null, cfg, {})]) { const all = A.html(l, {}) + A.reportRows(l, {}, cfg).map(r => r[2]).join("\n"); assert.deepEqual(splitNums(all), []); }
});
test("Word: מספר עם פסיק אלפים (2,000 / 12,500 / 1,000.5), שעה, אחוז ותאריך נשארים בריצת טקסט אחת (w:t) — ה-Word מתעלם מ-<bdi>, והמספר לא נחתך לשתי ריצות", async () => {
  const [, data, res] = allCases()[0];
  const advs = withAir(airCk({ tma: [tmaHit({ id: "T2", name: "TMA גבוה", ground: false, floorFt: 2000 }), tmaHit({ id: "T3", name: "TMA עליון", ground: false, floorFt: 12500 })] }), fakeRes(120, false))
    .concat([{ id: "x-num", kind: "height", level: "info", title: "מספרים", text: "גובה 1,000.5 מ׳ ושעה 12:30 ו-50% ב-26.11.2026 (FL 095) ו-2,000–3,000 רגל", basis: [] }]);
  const z = await JSZip.loadAsync(await D.build(modelOf(res, data, { advisories: advs, advisoryAck: {}, images: {} }))), xml = await z.file("word/document.xml").async("string");
  const ts = [...xml.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map(m => m[1].replace(/[\u202a\u202c\u200f]/g, ""));
  for (const num of ["2,000", "12,500", "1,000.5", "12:30", "50%", "26.11.2026", "2,000–3,000"]) assert.ok(ts.some(t => t.includes(num)), num + " בריצה אחת: " + ts.filter(t => /000|12|50/.test(t)).slice(0, 6).join("|"));
  ts.forEach((t, i) => assert.ok(!(/\d$/.test(t) && /^[,:.]\d/.test(ts[i + 1] || "")), "מספר שנחתך בין שתי ריצות: " + t + " | " + ts[i + 1]));
  // הריצה של 2,000 היא ריצת מספרים (בלי w:rtl) ולא מכילה אות עברית: כך ה-Word מציג אותה משמאל לימין בתוך הפסקה
  const rr = [...xml.matchAll(/<w:r>(?:(?!<\/w:r>)[\s\S])*?<w:t(?: [^>]*)?>([^<]*2,000[^<]*)<\/w:t><\/w:r>/g)].map(m => m[0]);
  assert.ok(rr.length >= 2 && rr.every(r => !/<w:rtl\/>/.test(r) && !/[\u0590-\u05ff]/.test(r.replace(/<[^>]+>/g, ""))), "ריצת המספר: ללא w:rtl וללא עברית: " + rr[0]);
});
const textOfId = (h, id) => { const m = new RegExp('<(?:span|b) id="' + id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '">([^<]*)</').exec(h); return m ? plain(m[1]) : null; };
test("html(): שם נגיש ייחודי לכל תיבה — aria-labelledby = התווית הגלויה + כותרת ההודעה; מזהים ייחודיים, בטוחים לתכונה, והתווית הגלויה והמאזין (data-adv) ללא שינוי", () => {
  const l = withAir(airCk({ ctr: [hit()], tma: [tmaHit({ id: "T2", ground: false, floorFt: 2000 })] }), fakeRes(120, false)), h = A.html(l, { "h-100": true }), items = l.filter(x => !x.pageOnly);
  const boxes = [...h.matchAll(/<input type="checkbox" aria-labelledby="([^"]*)" data-adv="([^"]*)"( checked)?>/g)];
  assert.deepEqual(boxes.map(m => m[2]), items.map(x => x.id)); assert.ok(boxes.length >= 5, "הודעות: " + boxes.map(m => m[2]));
  const names = boxes.map(m => { const [lid, tid, ...more] = m[1].split(" "); assert.equal(more.length, 0, "שני מזהים בדיוק"); assert.ok(/^[A-Za-z0-9_-]+$/.test(lid) && /^[A-Za-z0-9_-]+$/.test(tid), "מזהה בטוח: " + m[1]); return [textOfId(h, lid), textOfId(h, tid)]; });
  boxes.forEach((m, i) => { assert.equal(names[i][0], A.TEXT.checkbox, "התווית הגלויה ללא שינוי: " + m[2]); assert.equal(names[i][1], items[i].title, "כותרת ההודעה: " + m[2]); });
  const nm = names.map(n => n.join(" ")); assert.equal(new Set(nm).size, nm.length, "שמות נגישים שונים זה מזה: " + nm.join(" | "));
  nm.forEach(n => assert.ok(n.startsWith(A.TEXT.checkbox + " "), "השם מתחיל בטקסט הגלוי של התווית (WCAG 2.5.3 — תווית בשם): " + n));
  const allIds = [...h.matchAll(/ id="([^"]*)"/g)].map(m => m[1]); assert.equal(new Set(allIds).size, allIds.length, "id ייחודי בפאנל"); assert.equal(allIds.length, 2 * boxes.length);
  for (const m of boxes) for (const t of m[1].split(" ")) assert.equal(allIds.filter(x => x === t).length, 1, "הפניה aria מצביעה על אלמנט אחד בדיוק: " + t);
  assert.ok(h.includes('<label class="adv-ck"><input type="checkbox" aria-labelledby="') && h.includes(">" + A.TEXT.checkbox + "</span></label>"), "התווית הגלויה עוטפת את התיבה כמו קודם");
  assert.equal((h.match(/ checked>/g) || []).length, 1, "סימון נשמר");
  // סימון / ביטול סימון לא משנים מזהים (מיקוד וקישורי aria יציבים בין רינדורים); אותה קלט — אותו פלט בדיוק (ui.js מדלג על רינדור כשהפלט זהה)
  const idsOf = x => [...x.matchAll(/ id="([^"]*)"/g)].map(m => m[1]);
  assert.deepEqual(idsOf(A.html(l, {})), idsOf(A.html(l, { "h-100": true, "h-50": true }))); assert.equal(A.html(l, { "h-100": true }), h); assert.equal(A.html(l, { "h-100": true }, C.esc), h);
});
test("html(): מזהה הודעה עם . : _ הופך למזהה אלמנט בטוח וחד-חד-ערכי (a.b ≠ a_b ≠ a:b ≠ a-b ≠ a_002eb); data-adv נשאר כמו שהוא; כותרת עוינת נשארת טקסט", () => {
  const mk = id => ({ id, kind: "height", level: "info", title: "כותרת " + id, text: "טקסט", basis: [] }), idl = ["a.b", "a_b", "a:b", "a-b", "a_002eb", "A.B", "x".repeat(40)];
  const h = A.html(idl.map(mk).concat([Object.assign(mk("hostile"), { title: HOSTILE })]), {});
  const boxes = [...h.matchAll(/aria-labelledby="([^"]*)" data-adv="([^"]*)"/g)]; assert.deepEqual(boxes.map(m => m[2]), idl.concat(["hostile"]));
  const all = boxes.flatMap(m => m[1].split(" ")); assert.equal(all.length, 2 * boxes.length); assert.equal(new Set(all).size, all.length, "כל המזהים שונים: " + all.join(" "));
  all.forEach(x => assert.match(x, /^[A-Za-z0-9_-]+$/)); boxes.forEach(m => m[1].split(" ").forEach(t => assert.equal(h.split(' id="' + t + '"').length - 1, 1, t)));
  assert.ok(!/<img|<script/i.test(h) && h.includes("&lt;img src=x onerror=alert(1)&gt;"), "הכותרת העוינת נמלטת");
  assert.ok(!boxes.some(m => /[.:]/.test(m[1])), "בלי . ו-: במזהי aria");
});
test("html(): שני פאנלים באותו מסמך — רשימות שונות (גם עם אותם מזהי הודעה) לעולם לא חולקות מזהה; אותה רשימה פעמיים: idPrefix נפרד; idPrefix לא תקין חוזר לברירת המחדל", () => {
  const idsOf = x => [...x.matchAll(/ id="([^"]*)"/g)].map(m => m[1]);
  const l1 = heightOnly(120, false), l2 = heightOnly(120, true), l3 = heightOnly(130, false);   // אותם מזהים (notam-req / h-100 / h-50), טקסטים שונים
  assert.ok(ids(l1).includes("h-100") && ids(l3).includes("h-100"));
  const sets = [l1, l2, l3].map(l => idsOf(A.html(l, {}))), flat = sets.flat(); assert.equal(new Set(flat).size, flat.length, "רשימות שונות — מזהים שונים");
  const same = A.html(l1, {}); assert.equal(same, A.html(l1, {}), "דטרמיניסטי");
  const p1 = idsOf(A.html(l1, {}, undefined, { idPrefix: "box1" })), p2 = idsOf(A.html(l1, {}, undefined, { idPrefix: "box2" })); assert.equal(new Set(p1.concat(p2)).size, p1.length * 2, "אותה רשימה, שני idPrefix");
  assert.ok(p1.every(x => x.startsWith("box1-")) && p2.every(x => x.startsWith("box2-")));
  for (const bad of ["bad id", 'x"y', "", 5, null, undefined, {}, "a".repeat(41), "א", "a.b"]) assert.equal(A.html(l1, {}, undefined, { idPrefix: bad }), same, JSON.stringify(bad));
  assert.equal(A.html(l1, {}, undefined, "box1"), same, "o שאינו אובייקט — מתעלמים");
  assert.ok(idsOf(A.html(l1, {}, undefined, { idPrefix: "a".repeat(40) })).every(x => x.startsWith("a".repeat(40) + "-")));
});

/* =============== P2: נוסח קצר בפאנל (short), ״פירוט״, הצמדת ״ל-״ לשם לטיני, נוסח האישור =============== */
// כל ההודעות האפשריות: גבהים × קשר עין × כל תרחישי מרחב אווירי (AIR_MATRIX) — הנוסח הקצר נבחן מול הנוסח המלא באותה הודעה
const SHORT_GRID = (() => { const out = []; for (const [name, ar] of AIR_MATRIX) for (const [h, vl] of [[30, true], [60, true], [80, true], [100, true], [120, true], [60, false], [120, false], [400, false]]) for (const o of [{}, { rules09: R09 }]) for (const x of withAir(ar, fakeRes(h, vl), o)) out.push({ lbl: name + " h=" + h + " vlos=" + vl + (o.rules09 ? " r09" : ""), x }); return out; })();
const wc = s => String(s).trim().split(/\s+/).length;
test("short: לכל הודעה נוסח קצר (מחרוזת, בלי ״..״, נגמר בסימן סיום אחד), קצר מהמלא או שווה לו, ובלי ספירת מילים חריגה", () => {
  assert.ok(SHORT_GRID.length > 400);
  for (const { lbl, x } of SHORT_GRID) {
    assert.equal(typeof x.short, "string", lbl + " " + x.id); assert.ok(x.short.trim().length > 0, lbl); assert.ok(!/\.\.|!\.|\?\./.test(x.short), lbl + ": " + x.short);
    assert.ok(x.short.length <= x.text.length, lbl + " " + x.id + ": ארוך מהמלא"); assert.ok(!/[ \t]{2,}|\s$|^\s/.test(x.short), lbl);
    assert.ok(wc(x.short) <= 60, lbl + " " + x.id + ": " + wc(x.short) + " מילים — " + x.short); assert.ok(!x.short.includes("undefined") && !x.short.includes("NaN") && !x.short.includes("[object"), lbl);
    if (!x.pageOnly && x.short !== x.text) assert.ok(/[.:״)\u05d0-\u05ea]$/.test(x.short), lbl + ": " + x.short);
  }
  // הודעת 7(ה) הבסיסית (בלי שטח אסור / מוגבל) — שני משפטים, עד ~45 מילים
  const vx = byId(withAir(CLEAR, fakeRes(80, true)), "vlos-exempt"); assert.equal(vx.short.split(/(?<=[.])\s/).length, 2, vx.short); assert.ok(wc(vx.short) <= 45, wc(vx.short) + ": " + vx.short);
});
test("short: אותה תוצאה בכל הרצה, פונקציה של אותם נתונים כמו הטקסט (שווה text => שווה short), ואינה משפיעה על signature / carryAck", () => {
  const a = withAir(airCk({ tma: [tmaHit()] }), fakeRes(80, true)), b = withAir(airCk({ tma: [tmaHit()] }), fakeRes(80, true)); assert.deepEqual(a, b);
  const seen = new Map(); for (const { x } of SHORT_GRID) { const k = x.id + "\u0000" + x.title + "\u0000" + x.text; if (seen.has(k)) assert.equal(seen.get(k), x.short, x.id); else seen.set(k, x.short); }
  assert.ok(seen.size > 30);
  // short אינו חלק מהחתימה: שינוי short בלבד לא משנה את signature / ack
  const l = heightOnly(120, false), s0 = A.signature(l), l2 = l.map(x => Object.assign({}, x, { short: x.short + " שינוי" })); assert.equal(A.signature(l2), s0);
});
test("short: נאמן ולא חזק מהמלא — הסייגים נשמרים, ובלי מילות היתר / פטור שאינן בנוסח המלא", () => {
  const PERMIT = /פטור|אין צורך|לא נדרש|אינו נדרש|אינה נדרשת|מותר|מותרת|רשאי|אפשר |ניתן להטיס|אושר|מאושר|בטוח|בסדר/;
  for (const { lbl, x } of SHORT_GRID) {
    const m = x.short.match(PERMIT); if (m) assert.ok(x.text.includes(m[0]), lbl + " " + x.id + ": ״" + m[0] + "״ בנוסח הקצר ולא במלא: " + x.short);
    if (x.id === "vlos-exempt") {
      assert.ok(x.short.includes("רק אם כל תנאיו מתקיימים") && x.short.includes("את השאר בדקו בעצמכם"), lbl + ": " + x.short);   // ״ללא סגירה אווירית״ מופיע רק מסויג
      if (/ללא סגירה/.test(x.short)) assert.ok(x.short.indexOf("רק אם") > x.short.indexOf("ללא סגירה") || x.short.indexOf("רק אם") >= 0, lbl);
      assert.ok(x.short.includes("א-11") ? x.short.includes("לא הוכרע") : true, lbl + ": א-11 בלי הסייג ״לא הוכרע״: " + x.short);
    }
    if (x.id === "notam-req") assert.ok(/אינה מכריעה/.test(x.short) && !/נדרשת|חייב|חובה/.test(x.short), lbl + ": " + x.short);
    if (x.id === "air-proxy") assert.ok(x.short.includes("הערכה שמרנית") && x.short.includes("ולא קביעה"), lbl + ": " + x.short);
    if (x.id === "air-amsl") assert.ok(x.short.includes("לא הוכחה") && x.short.includes("יש לבדוק מול יחידת הנת״א"), lbl + ": " + x.short);
    if (x.id === "air-controlled" && /^האזור בתחום (CTR|ATZ)/.test(x.text)) assert.ok(x.short.includes("נדרש אישור"), lbl);   // פגיעה בפועל: הקצר שומר את חובת האישור
    if (x.id === "air-controlled" && !/^האזור בתחום (CTR|ATZ)/.test(x.text)) assert.ok(!/נדרש אישור|חייב/.test(x.short.replace(/ייתכן שנדרש אישור/g, "")), lbl + ": TMA/CTA — בלי קביעה: " + x.short);
    if (x.id === "air-unavailable") assert.ok(/לא הכריעה|לא בוצעה/.test(x.title) && /(?:\.|^)[^.]*[נא]?[^.]*$/.test(x.short), lbl);
    if (x.id === "air-near") assert.ok(!/אינו חופף|אין בכך קביעה/.test(x.short) || x.text.includes("אינו חופף") || x.text.includes("אין בכך קביעה"), lbl);
    // כל סימון של אזור חופף בטקסט מלא שומר שם בקצר, או שאין שם בכלל (שמות מקוצצים ל-2 + ״ועוד N״)
    if (/ועוד \d+/.test(x.text)) assert.ok(/ועוד \d+/.test(x.short), lbl + ": " + x.short);
  }
});
test("short: נציגי הנוסח — 7(ה) בבסיסו, 7(ה) + שטח אסור (a17), 7(ח) בשני המצבים, שדה קרוב, AMSL (טקסט מילולי)", () => {
  const vx = byId(withAir(CLEAR, fakeRes(80, true)), "vlos-exempt");
  assert.equal(vx.short, "סעיף 7(ה) מתיר הפעלה בקשר עין עד 100 מ׳ ללא סגירה אווירית וללא תוכנית טיסה רק אם כל תנאיו מתקיימים; המערכת בדקה רק גובה וחפיפה לאזורים, ואת השאר בדקו בעצמכם. פמ״ת א-11 עשוי לדרוש בקשה למשרד נוטאם גם כאן — היחס בין הסעיפים לא הוכרע.");
  const n1 = byId(heightOnly(120, true), "notam-req"), n2 = byId(heightOnly(120, false), "notam-req"); assert.ok(n1.short.includes("7(ח)") && !n1.short.includes("תקנה 27")); assert.ok(n2.short.includes("7(ח)") && n2.short.includes("תקנה 27") && n2.short.includes("אינה מכריעה"), n2.short);
  assert.ok(wc(n1.short) <= 50 && wc(n2.short) <= 55, n1.short + " | " + n2.short);
  const px = byId(withAir(airCk({ proxy: [px1] })), "air-proxy"); assert.ok(px.short.length < px.text.length && px.short.includes("הערכה שמרנית"), px.short);
  const am = byId(withAir(airCk({ tma: [tmaHit({ ground: false, floorFt: 2000 })] })), "air-amsl"); assert.ok(am.short.includes("אין במערכת נתוני גובה קרקע") && am.short.includes("לא הוכחה הפרדה אנכית"), am.short);
});
test("short (סבב F): ההסתייגויות שנשמטו חזרו — h-50 ״אלא אם נקבע אחרת בפמ״ת למרחב״, h-100 ״(60 מ׳ אם נקבע כך בפמ״ת למקום)״ ו-7(ח) מקור נפרד, air-proxy הסף (9.3 ק״מ), vlos-exempt ״וללא תוכנית טיסה״; והמלא והרשומות לא השתנו", () => {
  for (const [lbl, x] of [["h-50", byId(heightOnly(60, true), "h-50")], ["h-50 (120)", byId(heightOnly(120, true), "h-50")]]) {
    assert.ok(x.short.includes("אלא אם נקבע אחרת בפמ״ת למרחב") && x.text.includes("אלא אם נקבע אחרת בפמ״ת למרחב"), lbl + ": " + x.short); assert.ok(x.short.includes("תזכורת בלבד") && x.short.includes("אינה יודעת אם הטיסה היא פנאי / ספורט"), lbl);
    assert.ok(x.short.includes("לפי תקנה 35(2)") && !x.short.includes("תקנה 35(2) בתקנות הטיסן"), lbl + ": הנוסח הקצר נשאר קצר");
  }
  const h100 = byId(heightOnly(120, true), "h-100");
  assert.equal(h100.short, "הגובה 120 מ׳ עולה על 100 מ׳ — תקרת הגובה לכטב״ם קטן (פחות מ-25 ק״ג) לפי תקנה 35(א)(2) (60 מ׳ אם נקבע כך בפמ״ת למקום). סעיף 7(ח) הוא מקור נפרד; המערכת אינה קובעת אם ובאיזו הרשאה מותרת טיסה מעל 100 מ׳ — תזכורת בלבד.");
  assert.ok(h100.text.includes("(60 מ׳ אם נקבע כך בפמ״ת למקום)") && h100.text.includes("תקנה 35(א)(2) וסעיף 7(ח) הם מקורות נפרדים"), "המלא כולל את אותן הסתייגויות");
  const px = byId(withAir(airCk({ proxy: [px1] })), "air-proxy"); assert.ok(px.short.startsWith("האזור נמצא עד 9.3 ק״מ משדה תעופה / מנחת: ") && px.text.startsWith("האזור נמצא עד 9.3 ק״מ משדה תעופה / מנחת: "), px.short);
  assert.ok(px.short.includes("הערכה שמרנית") && px.short.includes("ולא קביעה") && px.short.includes("ייתכן שנדרש אישור"), px.short);
  const px2 = byId(withAir(airCk({ proxy: [px1], proxyM: 5000 })), "air-proxy"); assert.ok(px2.short.startsWith("האזור נמצא עד 5.0 ק״מ משדה תעופה"), "הסף מגיע מהבדיקה (ar.proxyM), לא קבוע בקוד: " + px2.short);
  const vx = byId(withAir(CLEAR, fakeRes(80, true)), "vlos-exempt"); assert.ok(vx.short.includes("ללא סגירה אווירית וללא תוכנית טיסה רק אם כל תנאיו מתקיימים") && vx.text.includes("ללא סגירה אווירית וללא תוכנית טיסה"), vx.short);
  assert.ok(!vx.short.includes("7(ג)"), "בלי הודעת מרחב אווירי רלוונטית אין משפט על 7(ג)–(ד) (גם במלא): " + vx.short); assert.ok(!vx.text.includes("7(ג)"), vx.text);
});
test("short (סבב F): vlos-exempt נושא את משפט 7(ג)–(ד) בדיוק כשהמלא נושא אותו (לא בלי ולא יותר), באותה קביעה ובאותן הסתייגויות, ועד 60 מילים", () => {
  const CTR = airCk({ ctr: [hit()] }), TMA = airCk({ tma: [hit({ type: "TMA", id: "LL-TMA-TEST", name: "TMA בדיקה" })] }), NEAR = airCk({ controlled: false, nearMargin: [hit({ edgeM: 300 })] }), PROX = airCk({ proxy: [px1] }), OFF_DONE = { ok: false, message: "חסר" }, OFF_UNDEC = airCk({ controlled: null });
  const want = [["CTR / ATZ", CTR, "האזור בתחום CTR / ATZ: חלים בנפרד סעיפים 7(ג)–(ד)."], ["TMA", TMA, "לא נקבע שהאזור בתחום CTR / ATZ; המערכת אינה מכריעה אם סעיפים 7(ג)–(ד) חלים."], ["קרבה לגבול", NEAR, "לא נקבע שהאזור בתחום CTR / ATZ; המערכת אינה מכריעה אם סעיפים 7(ג)–(ד) חלים."], ["שדה קרוב", PROX, "לא נקבע שהאזור בתחום CTR / ATZ; המערכת אינה מכריעה אם סעיפים 7(ג)–(ד) חלים."],
    ["הבדיקה לא בוצעה", OFF_DONE, "בדיקת המרחב האווירי לא בוצעה: לא ידוע אם סעיפים 7(ג)–(ד) חלים."], ["הבדיקה לא הכריעה", OFF_UNDEC, "בדיקת המרחב האווירי לא הכריעה: לא ידוע אם סעיפים 7(ג)–(ד) חלים."], ["נקי", CLEAR, ""]];
  for (const [lbl, ar, ptr] of want) for (const o of [{}, { rules09: R09 }]) {
    const x = byId(withAir(ar, fakeRes(80, true), o), "vlos-exempt"); assert.ok(x, lbl);
    assert.equal(x.text.includes("7(ג)"), !!ptr, lbl + ": המלא"); assert.equal(x.short.includes("7(ג)–(ד)"), !!ptr, lbl + ": הקצר " + x.short);
    if (ptr) { assert.ok(x.short.includes(" " + ptr + " "), lbl + ": " + x.short); assert.ok(x.short.indexOf(ptr) < x.short.indexOf("א-11"), lbl + ": לפני א-11"); }
    assert.ok(wc(x.short) <= 60, lbl + ": " + wc(x.short) + " — " + x.short); assert.ok(x.short.length < x.text.length, lbl);
    if (/לא נקבע|לא ידוע|לא הכריעה|לא בוצעה/.test(ptr)) assert.ok(!/חלים בנפרד|חל בנפרד/.test(x.short), lbl + ": בלי קביעה שהסעיפים חלים: " + x.short);
    assert.ok(x.short.includes("רק אם כל תנאיו מתקיימים") && x.short.includes("את השאר בדקו בעצמכם") && x.short.includes("לא הוכרע"), lbl + ": שלוש ההסתייגויות נשארות");
  }
  // הקצר אינו חזק מהמלא: ״חלים בנפרד״ רק כשהמלא קובע זאת (CTR / ATZ בפועל)
  for (const [lbl, ar] of [["TMA", TMA], ["NEAR", NEAR], ["PROX", PROX], ["OFF", OFF_DONE], ["UNDEC", OFF_UNDEC], ["CLEAR", CLEAR]]) { const x = byId(withAir(ar, fakeRes(80, true)), "vlos-exempt"); assert.ok(!/חלים בנפרד/.test(x.short) && !/חלים בנפרד/.test(x.text.replace(/לא ידוע אם הם חלים/g, "")), lbl); }
  // אזור אסור (a17) + CTR: שני המשפטים, בלי לאבד את ההסתייגויות
  const a17 = fakeRes(80, true, { zones: { inside: [{ src: "a17", label: "אזור אסור בדיקה", name: "אזור אסור בדיקה" }], near: [] } }), both = byId(withAir(CTR, a17), "vlos-exempt");
  assert.ok(both.short.includes("אזור אסור בדיקה") && both.short.includes("חלים בנפרד סעיפים 7(ג)–(ד)") && both.short.includes("רק אם כל תנאיו מתקיימים") && both.short.includes("לא הוכרע"), both.short);
});
test("html(): סדר בכל הודעה — כותרת, נוסח קצר, ״פירוט״ (הנוסח המלא + מקורות), ורק אחריהם תיבת האישור; aria-labelledby ייחודי; הנוסח המלא נשמר בדף הבדיקות כלשונו", () => {
  for (const l of [heightOnly(120, false), withAir(airCk({ tma: [tmaHit()], proxy: [px1], nearMargin: [hit({ edgeM: 300 })] }), fakeRes(120, true))]) {
    const h = A.html(l, {}), items = h.split("<li ").slice(1).map(s => "<li " + s.split("</li>")[0]);
    assert.equal(items.length, l.filter(x => !x.pageOnly).length);
    items.forEach(li => {
      const t = li.indexOf('class="adv-title"'), s = li.indexOf('class="adv-text"'), d = li.indexOf('<details class="adv-src">'), c = li.indexOf('<label class="adv-ck">'); assert.ok(t >= 0 && s > t && c > s && (d < 0 || (d > s && c > d)), li.slice(0, 300));
      assert.equal(li.split("<input").length - 1, 1); assert.ok(li.endsWith("</label>") || li.slice(c).includes("</label>"), "תיבת האישור אחרונה");
    });
    l.filter(x => !x.pageOnly).forEach((x, i) => { const li = items[i]; assert.ok(li.includes('data-adv="' + x.id + '"'));
      if (x.short !== x.text) { const det = li.slice(li.indexOf("<details"), li.indexOf("</details>")); assert.ok(det.includes("<summary>פירוט</summary>") && plain(det).includes(x.text.slice(0, 40)) && plain(det).includes(plain(A.ltrHtml(x.text, s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"))).slice(0, 40)), x.id); assert.ok(plain(li.slice(li.indexOf('class="adv-text"'), li.indexOf("<details"))).includes(x.short.slice(0, 30)), x.id); } });
    const lab = [...h.matchAll(/aria-labelledby="([^"]+)"/g)].map(m => m[1]); assert.equal(new Set(lab).size, lab.length); for (const v of lab) for (const id of v.split(" ")) assert.ok(h.includes('id="' + id + '"'), "יעד aria: " + id);
  }
  // הנוסח המלא (reportRows / Word / דף הבדיקות) לא השתנה: כולל את המלא ולא את הקצר
  const l = heightOnly(80, true), r = A.reportRows(l, {}, cfg); assert.ok(plain(r[1][2]).includes(byId(l, "vlos-exempt").text.slice(0, 80)) && !plain(r[1][2]).includes("את השאר בדקו בעצמכם"));
});
test("html(): הודעה שהנוסח הקצר שלה הוא כל הנוסח — ״מקורות״ בלי כפילות; בלי מקורות ובלי הבדל — אין details", () => {
  const same = A.sanitize([{ id: "x1", kind: "airspace", level: "info", title: "כותרת", text: "טקסט קצר.", basis: [{ doc: "פמ״ת", section: "סעיף 1" }] }, { id: "x2", kind: "airspace", level: "info", title: "כותרת ב", text: "טקסט ב.", basis: [] }]); assert.equal(same[0].short, same[0].text);
  const h = A.html(same, {}); assert.ok(h.includes("<summary>מקורות</summary>") && !h.includes("<summary>פירוט</summary>") && h.split("טקסט קצר.").length - 1 === 1, h); assert.equal(h.split("<details").length - 1, 1);
  const j = A.sanitize([{ id: "x3", kind: "airspace", level: "info", title: "כ", text: "ארוך ".repeat(30), short: "קצר.", basis: [] }]); assert.equal(j[0].short, "קצר."); assert.ok(A.html(j, {}).includes("<summary>פירוט</summary>"));
  assert.equal(A.sanitize([{ id: "x4", kind: "airspace", level: "info", title: "כ", text: "טקסט.", short: "", basis: [] }])[0].short, "טקסט.", "short ריק => הנוסח המלא");
});
test("README (סעיף 8, רשימת עורך הדין): כל משפט בנוסח הקצר החי של ההודעות מצוטט שם כלשונו (לא נוסח ישן); המילים של סעיף 7(ג)–(ד) וההסתייגויות כלולים", () => {
  const readme = fs.readFileSync(path.join(ROOT, "apps-script", "README.md"), "utf8"), sec = norm((readme.split("### 8. ")[1] || "").split("\n### 9. ")[0]);
  assert.ok(sec.length > 3000, "סעיף 8 קיים: " + sec.length);
  const px1 = { name: "שדה", icao: "LLXX", edgeM: 100 };
  const scen = [airCk({ ctr: [hit()] }), airCk({ tma: [tmaHit()] }), airCk({ nearMargin: [hit({ edgeM: 300 })] }), airCk({ proxy: [px1] }), airCk({ tma: [tmaHit({ ground: false, floorFt: 2000 })] }), { ok: false, reasons: [], complete: false }]
    .map(ar => [fakeRes(80, true), ar, /^(air-|vlos-)/]).concat([[fakeRes(120, true), CLEAR, /^(notam-req|h-100)$/], [fakeRes(120, false), CLEAR, /^(notam-req|h-100)$/], [fakeRes(60, true), CLEAR, /^h-50$/]]);   // המספרים ב-README: 80 מ׳ (מרחב ו-7(ה)), 120 מ׳ (7(ח) ו-100 מ׳), 60 מ׳ (50 מ׳)
  const seen = new Set();
  for (const [res, ar, only] of scen) for (const x of withAir(ar, res).filter(x => x.id !== "air-note" && only.test(x.id))) for (const sn of x.short.split(/(?<=[.])\s+/)) { assert.ok(sec.includes(norm(sn)), x.id + ": המשפט אינו מצוטט ב-README סעיף 8 (סנכרנו את הרשימה): " + sn); seen.add(x.id); }
  for (const id of ["air-controlled", "air-near", "air-proxy", "air-amsl", "air-unavailable", "vlos-exempt", "notam-req", "h-100", "h-50"]) assert.ok(seen.has(id), "הנוסח הקצר נבדק מול ה-README: " + id);
  // ההסתייגויות שהוחזרו (אותם ביטויים — בנוסח החי וב-README)
  for (const w of ["נבדק מול גבולות דיגיטליים של AIP", "אלא אם נקבע אחרת בפמ״ת למרחב", "וללא תוכנית טיסה", "60 מ׳ אם נקבע כך בפמ״ת למקום", "סעיף 7(ח) הוא מקור נפרד", "9.3 ק״מ", "7(ג)–(ד)"]) assert.ok(sec.includes(w), "README: " + w);
});
test("README (עלייה לאוויר): רשימה ממוספרת אחת בסעיף 2, שלב 1 הוא השרת עם היוצא מן הכלל היחיד (features.backup כבוי) בצידו; אין עוד רשימת סדר; הסעיפים האחרים מפנים אליו בלי לסתור", () => {
  const readme = fs.readFileSync(path.join(ROOT, "apps-script", "README.md"), "utf8"), top = readme.split("\n## מה השרת עושה")[0], s2 = (top.split("### 2. ")[1] || "").split("\n### 3. ")[0];
  assert.ok(!top.includes("סדר חובה") && !top.includes("עלייה בשלבים"), "אין כותרות ישנות של שתי רשימות");
  const items = s2.split("\n").filter(l => /^\d+\. /.test(l)); assert.deepEqual(items.map(l => l.split(".")[0]), ["1", "2", "3", "4", "5", "6"], "רשימה אחת ורציפה, 6 שלבים");
  assert.ok(/^1\. \*\*קודם לעדכן את השרת/.test(items[0]) && /^2\. \*\*למזג/.test(items[1]), "שלב 1 — השרת; שלב 2 — המיזוג");
  const ex = s2.split("\n").filter(l => /^\s+- \*\*היוצא מן הכלל היחיד/.test(l)); assert.equal(ex.length, 1, "יוצא מן הכלל אחד, מיד אחרי שלב 1");
  assert.ok(s2.indexOf(ex[0]) > s2.indexOf(items[0]) && s2.indexOf(ex[0]) < s2.indexOf(items[1]), "היוצא מן הכלל בין שלב 1 לשלב 2");
  assert.ok(/"backup": false/.test(ex[0]) && /מפתח שחסר = פעיל/.test(ex[0]) && /לפני שמדליקים את הגיבוי/.test(ex[0]) && /אפשר להעתיק את `Code.gs` גם מ-`main`/.test(ex[0]), "התנאי: backup כבוי במפורש; מפתח חסר = פעיל; ועדכון השרת לפני הדלקת הגיבוי; ואחרי מיזוג כזה אפשר להעתיק את Code.gs גם מ-main");
  for (const [n, txt] of [["פתיח", top.split("\n### 1. ")[0]], ["מדריך חמש הדקות", (readme.split("\n## עדכון השרת - צעד אחר צעד")[1] || "").split("\n## ")[0]], ["העדכון המלא", (readme.split("\n## עדכון גרסת השרת")[1] || "").split("\n## ")[0]]]) assert.ok(/features\.backup/.test(txt) && /יוצא מן הכלל/.test(txt) && /קודם/.test(txt), n + ": אותו סדר ואותו יוצא מן הכלל");
});
test("ltrHtml: קידומת עברית עם מקף לפני שם לטיני עם רווח / מקף נשארת צמודה לשם (בלי ״ל--״ בשבירת שורה); שמות אחרים ללא שינוי", () => {
  const E = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const o = A.ltrHtml("הסגירה קרובה ל-Ben-Gurion TMA - Northern Sector (1,000 מ׳)", E);
  assert.ok(o.includes("<span style='white-space:nowrap'>ל-<bdi dir='ltr' style='display:inline-block;vertical-align:top;max-width:calc(100% - 1.5em);white-space:normal;box-sizing:border-box;padding-right:.5em;text-align:right'>Ben-Gurion TMA - Northern Sector</bdi></span>"), o);
  assert.ok(/<bdi dir='ltr' style='[^']*padding-right:.5em;text-align:right'>Ben-Gurion/.test(o), "שורות השם צמודות לצד הקידומת (בלי רווח רחב בין ״ל-״ לתחילת השם כשהשורה הראשונה קצרה מהגוש)");
  assert.equal(o.split("<bdi").length - 1, 2, "שם אחד = בידוד אחד; ״1,000״ בידוד נפרד: " + o); assert.ok(!/ל--|\-<bdi[^>]*>-/.test(o));
  // בלי רווח / מקף בשם — הצורה הרגילה; בלי מקף עברי לפני — הצורה הרגילה
  assert.equal(A.ltrHtml("ל-LLBG ו-TMA", E), "ל-<bdi dir='ltr'>LLBG</bdi> ו-<bdi dir='ltr'>TMA</bdi>"); assert.equal(A.ltrHtml("קרוב אל Ben-Gurion TMA", E), "קרוב אל <bdi dir='ltr'>Ben-Gurion TMA</bdi>");
  assert.equal(A.ltrHtml("", E), ""); assert.equal(A.ltrHtml(null, E), ""); assert.equal(A.ltrHtml("ל-<b>X Y</b>", E).includes("<b>"), false);
  // Word: docx.js מדלג על התגיות החדשות (טקסט רגיל בלבד)
  const txt = o.replace(/<[^>]+>/g, ""); assert.equal(txt, "הסגירה קרובה ל-Ben-Gurion TMA - Northern Sector (1,000 מ׳)");
  // התוצאה בפאנל: אותו תיאור, בטקסט הקצר ובפירוט
  const l = withAir(airCk({ nearMargin: [tmaHit({ ground: false, edgeM: 300, floorFt: 2000, name: "Ben-Gurion TMA - Northern Sector" })] }), fakeRes(80, true)), h = A.html(l, {}); assert.ok(!/ל--/.test(plain(h)) && h.includes("ל-<bdi dir='ltr' style='display:inline-block;vertical-align:top;max-width:calc(100% - 1.5em);white-space:normal;box-sizing:border-box;padding-right:.5em;text-align:right'>Ben-Gurion TMA - Northern Sector"), "הצמדה גם בפאנל: " + h.slice(0, 800));
});
test("נוסח האישור והשורות: ״המבקש סימן: ראיתי / קיבלתי אישור״ (בדף הבדיקות / Word) והתיבה בפאנל ״ראיתי / קיבלתי אישור״ — אותו ביטוי; המשפט ללא שינוי", () => {
  assert.equal(A.TEXT.checkbox, "ראיתי / קיבלתי אישור"); assert.equal(A.TEXT.acked, "המבקש סימן: " + A.TEXT.checkbox); assert.ok(!A.TEXT.acked.includes("סומן אישור"));
  assert.equal(A.TEXT.respLead, "אם לא תסמנו, ייכתב בבקשה:"); assert.equal(A.sentence(cfg), SENTENCE, "המשפט עצמו ללא שינוי");
  const l = heightOnly(120, false), r = A.reportRows(l, { "notam-req": true }, cfg); assert.ok(r[1][2].includes("<b>המבקש סימן: ראיתי / קיבלתי אישור</b>")); for (const row of r) assert.ok(!/סומן אישור|הודעה אחת סומנה|הודעות סומנו/.test(row[2]), row[2]);
  assert.ok(A.html(l, {}).includes(">" + A.TEXT.checkbox + "<") || A.html(l, {}).includes(A.TEXT.checkbox));
});
