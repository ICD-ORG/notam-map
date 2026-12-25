/* חיפוש לפי שם או כתובת: (א) הבקשות שלי — סינון הרשימה לפי שם/כתובת (נרמול עברית, סימון, הודעות) ומספר הבקשות על הכפתור;
   (ב) חיפוש מקום מעל המפה — מבנה הדף והקוד (התנהגות בדפדפן נבדקת ב-e2e). */
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const REQ = "members-k38p/requests/", src = f => fs.readFileSync(path.join(ROOT, REQ, f), "utf8");
const M = require(path.join(ROOT, REQ, "js/myreq.js"));
const row = (id, name, state = "sent_live") => ({ id, name, state, saved: Date.UTC(2026, 11, 18, 7, 14), sentAt: state === "draft" ? 0 : Date.UTC(2026, 11, 18, 7, 20) });
const ROWS = ["רחוב הרצל 12, תל אביב-יפו", "שדרות הרצל, חיפה", "מרכז הרצליה — מגרש הכדורגל", "גבעת המופעים, רמת גן", "דרך השלום 40, תל אביב-יפו", "קיבוץ ג׳ולס"].map((n, i) => M.rowModel(row("id" + i, n, i === 1 ? "draft" : "sent_live")));

test("חיפוש בהבקשות שלי: נרמול — אותיות, ניקוד, גרשיים, מקפים ופיסוק לא מפריעים", () => {
  assert.equal(M.normMap("ב״ש, תל-אביב (יפו)").t, "בש  תל אביב  יפו ", "גרשיים נמחקים; מקף, פסיק וסוגריים ← רווח");
  assert.equal(M.normMap("תֵּל אָבִיב").t, "תל אביב", "ניקוד נמחק");
  assert.deepEqual(M.normMap("אֵב").map, [0, 2], "המפה חוזרת לאינדקס במחרוזת המקורית (בלי הניקוד)");
  assert.deepEqual(M.tokensOf("  הרצל   12 "), ["הרצל", "12"]);
  assert.deepEqual(M.tokensOf(""), []); assert.deepEqual(M.tokensOf("   "), []); assert.deepEqual(M.tokensOf(null), []);
  assert.equal(M.tokensOf("א ב ג ד ה ו ז ח ט י").length, 8, "לא יותר מ-8 מילות חיפוש");
  assert.equal(M.matches("Tel Aviv", "TEL aviv"), true, "לא רגיש לגודל אותיות");
});

test("חיפוש בהבקשות שלי: כל המילים חייבות להופיע (בכל סדר), חלק ממילה מספיק, בלי חיפוש ← הכול", () => {
  const f = q => M.filterRows(ROWS, q).map(r => r.name);
  assert.equal(f("").length, 6); assert.equal(f("   ").length, 6);
  assert.deepEqual(f("הרצל"), ["רחוב הרצל 12, תל אביב-יפו", "שדרות הרצל, חיפה", "מרכז הרצליה — מגרש הכדורגל"], "״הרצל״ מוצא גם ״הרצליה״ (חלק ממילה)");
  assert.deepEqual(f("הרצל 12"), ["רחוב הרצל 12, תל אביב-יפו"]);
  assert.deepEqual(f("12 הרצל"), ["רחוב הרצל 12, תל אביב-יפו"], "סדר המילים לא משנה");
  assert.deepEqual(f("תל אביב"), ["רחוב הרצל 12, תל אביב-יפו", "דרך השלום 40, תל אביב-יפו"]);
  assert.deepEqual(f("תל-אביב יפו"), ["רחוב הרצל 12, תל אביב-יפו", "דרך השלום 40, תל אביב-יפו"], "מקף בחיפוש כמו רווח");
  assert.deepEqual(f("ג׳ולס"), ["קיבוץ ג׳ולס"]); assert.deepEqual(f("גולס"), ["קיבוץ ג׳ולס"], "גרש בשם — אפשר גם בלעדיו");
  assert.deepEqual(f("אילת"), []);
  assert.deepEqual(M.filterRows(null, "א"), []); assert.deepEqual(M.filterRows([null, { name: "אבג" }], "ב").length, 1, "שורה פגומה לא מפילה");
});

test("חיפוש בהבקשות שלי: הדגשה — <mark> רק סביב מה שנמצא, כל שאר הטקסט מוגן (XSS)", () => {
  assert.equal(M.markHtml("רחוב הרצל 12, תל אביב-יפו", ""), "רחוב הרצל 12, תל אביב-יפו", "בלי חיפוש ← כמו E(name)");
  assert.equal(M.markHtml("רחוב הרצל 12, תל אביב-יפו", "הרצל 12"), "רחוב <mark>הרצל</mark> <mark>12</mark>, תל אביב-יפו");
  assert.equal(M.markHtml("תל אביב", "תל"), "<mark>תל</mark> אביב");
  assert.equal(M.markHtml("הרצליה הרצל", "הרצל"), "<mark>הרצל</mark>יה <mark>הרצל</mark>");
  assert.equal(M.markHtml("אבגאבג", "אבג בגא"), "<mark>אבגאבג</mark>", "טווחים חופפים מתמזגים");
  const evil = '<img src=x onerror=alert(1)> "הרצל" & \'x\'';
  const h = M.markHtml(evil, "הרצל");
  assert.ok(!/<img/i.test(h) && /&lt;img/.test(h) && /&amp;/.test(h) && /<mark>הרצל<\/mark>/.test(h), h);
  assert.equal(M.markHtml("מילה", "אין"), "מילה", "לא נמצא ← בלי mark");
  assert.equal(M.markHtml("ג׳ולס", "גולס"), "<mark>ג׳ולס</mark>", "הדגשה כוללת את הגרש שבתוך התאמה");
});

test("חיפוש בהבקשות שלי: הודעות הסטטוס והרשימה המסוננת", () => {
  const all = { rows: ROWS, total: 6 };
  assert.match(M.statusText(all), /^6 בקשות\.$/, "בלי חיפוש — כמו קודם");
  const hit = { rows: M.filterRows(ROWS, "הרצל"), all: 6, total: 6, query: "הרצל" };
  assert.equal(M.statusText(hit), "נמצאו 3 מתוך 6 בקשות.");
  assert.equal(M.statusText({ rows: M.filterRows(ROWS, "גבעת"), all: 1, total: 1, query: "גבעת" }), "נמצאו 1 מתוך 1 בקשה.");
  assert.equal(M.statusText({ rows: M.filterRows(ROWS, "אילת"), all: 6, total: 6, query: "אילת" }), "לא נמצאו בקשות שמתאימות ל״אילת״. אפשר לנסות חלק מהשם, בלי מספר בית.");
  const capped = M.statusText({ rows: [ROWS[0]], all: 50, total: 120, query: "הרצל" });
  assert.match(capped, /נמצאו 1 מתוך 50 הבקשות האחרונות \(בחשבון יש 120 בקשות; החיפוש בודק את האחרונות בלבד\)\./);
  assert.equal(M.statusText({ rows: ROWS, all: 6, total: 6, query: "   " }), "6 בקשות.", "חיפוש של רווחים בלבד = בלי חיפוש");
  const html = M.listHtml(hit);
  assert.equal((html.match(/class="mrRow"/g) || []).length, 3); assert.ok(/<mark>הרצל<\/mark>/.test(html));
  assert.equal(M.listHtml({ rows: [], all: 6, total: 6, query: "אילת" }), "", "אין תוצאות ← אין רשימה (ההודעה בסטטוס)");
  assert.equal(M.listHtml({ rows: ROWS, total: 6 }), M.listHtml({ rows: ROWS, total: 6, query: "" }), "שורה בלי חיפוש זהה לשלב א׳");
  assert.ok(!/<mark>/.test(M.listHtml({ rows: ROWS, total: 6 })), "בלי חיפוש אין mark");
});

test("הבקשות שלי: מבנה הקוד — תיבת חיפוש, ניקוי, מספר על הכפתור וקריאה שקטה אחת אחרי כניסה", () => {
  const my = src("js/myreq.js"), au = src("js/auth.js"), html = src("index.html");
  assert.ok(/id="mrSearchBox"[^>]*hidden/.test(my) && /id="mrSearch"/.test(my) && /id="mrClear"[^>]*hidden/.test(my), "תיבת חיפוש וכפתור ניקוי, מוסתרים עד שיש רשימה");
  assert.ok(/m\.addEventListener\("input", onInput\)/.test(my) && /function renderFiltered\(\)/.test(my), "סינון תוך כדי הקלדה");
  assert.ok(/showSearch\(false\)/.test(my) && /showSearch\(ST\.rows\.length > 0\)/.test(my), "התיבה מוסתרת בטעינה/תצוגה/אישור ומוצגת ברשימה");
  assert.ok(/ev\.key === "Escape" && ST\.q/.test(my), "Escape ראשון מנקה את החיפוש");
  assert.ok(/ST\.q = ""/.test(my.slice(my.indexOf("function open()"))), "פתיחה מחדש מתחילה בלי חיפוש");
  assert.ok(/document\.addEventListener\("req-auth", \(\) => \{ reset\(\); setTimeout\(\(\) => \{ prefetch\(\)/.test(my), "קריאה שקטה אחת אחרי כניסה");
  assert.ok(/if \(!A \|\| !A\.loggedIn\(\) \|\| !available\(A\.cfg, A\.getFeatures\(\)\)\) return;/.test(my), "בלי הרשאה/שרת ישן — בלי קריאה");
  assert.ok(/id="ubMyReq" class="ubBig">📂 הבקשות שלי<span class="ubN" id="ubMyReqN" hidden><\/span>/.test(au), "כפתור גדול עם מספר מוסתר");
  assert.ok(/window\.ReqMyReq\.paintBadge\(\)/.test(au), "ציור השורה מחדש משחזר את המספר");
  assert.ok(/\.userBar button\.ubBig/.test(html) && /\.userBar \.ubN/.test(html));
});

test("חיפוש לפי שם או כתובת מעל המפה: תיבה אחת בראש כרטיס המפה, ולא עוד בכרטיס 2", () => {
  const html = src("index.html"), ui = src("js/ui.js");
  const map = html.indexOf('<h2 id="mapTitle">'), box = html.indexOf('id="srchBox"'), layers = html.indexOf('id="layerBar"'), card2 = html.indexOf('<h2>2 · מה מבקשים</h2>');
  assert.ok(map > 0 && map < box && box < layers && layers < card2, "החיפוש בין כותרת המפה לשכבות, לפני כרטיס 2");
  assert.equal((html.match(/id="q"/g) || []).length, 1); assert.equal((html.match(/id="places"/g) || []).length, 1); assert.equal((html.match(/id="qBtn"/g) || []).length, 1); assert.equal((html.match(/id="qMsg"/g) || []).length, 1);
  assert.ok(!html.includes("חיפוש מקום (אופציונלי)"), "התווית הישנה הוסרה");
  assert.ok(/🔍 חיפוש לפי שם או כתובת/.test(html) && /<label for="q" class="srchLbl">/.test(html));
  assert.ok(/#places:empty\{display:none\}/.test(html) && /#places\{[^}]*position:absolute/.test(html), "הרשימה צפה מעל המפה ונעלמת כשהיא ריקה");
  assert.ok(/qBtn: "חיפוש לפי שם או כתובת"/.test(ui), "שם הכפתור בהסבר ה-״!״");
  assert.ok(/placeKeys\(\);/.test(ui) && /async function searchPlace\(\)/.test(ui));
  assert.ok(/if \(routeMode\(\)\) \{ if \(S\.lf\.m\) S\.lf\.m\.setView\(\[\+x\.lat, \+x\.lon\], Math\.max\(S\.lf\.m\.getZoom\(\), 16\)\); \} else setCenter\(\+x\.lat, \+x\.lon, false\);/.test(ui), "נתיב/פוליגון — רק הזזת מפה; מעגל — קביעת המרכז");
  assert.ok(/countrycodes: "il,ps", limit: 6, addressdetails: 1/.test(ui) && /placeSeq/.test(ui) && /signal: ctl\.signal/.test(ui), "ישראל והשטחים, עד 6, כתובת מפורטת, ביטול חיפוש ישן");
});
