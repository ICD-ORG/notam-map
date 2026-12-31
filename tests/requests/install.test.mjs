// בדיקות: אפליקציית ״בקשות טיסה ICD״ להתקנה במסך הבית (הטופס ״הודעה על טיסה״ בלבד, בכתובת ?app=notice) — קובץ ההתקנה (manifest), האייקונים, התגים בדף,
// שהדף הרגיל של בקשות הטיסה לא השתנה, ושהחוזה מול הודעות השרת (קישור, שם האייקון) מתאים. (שהדפדפן מכיר את הדף כאפליקציה להתקנה — נבדק ב-Chromium אמיתי ב-e2e.)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { makeEnv } from "../helpers/apps-script-env.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const REQ = path.join(ROOT, "members-k38p", "requests");
const manifest = JSON.parse(fs.readFileSync(path.join(REQ, "manifest-notice.json"), "utf8"));
const html = fs.readFileSync(path.join(REQ, "index.html"), "utf8");
const auth = fs.readFileSync(path.join(REQ, "js", "auth.js"), "utf8");
function png(file) {   // IHDR: רוחב, גובה, עומק, סוג צבע
  const b = fs.readFileSync(path.join(REQ, file));
  assert.equal(b.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", file + ": PNG");
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25] };
}

test("manifest: שם ״בקשות טיסה ICD״, שם קצר, נפתח על ?app=notice בתחום הדף, מסך מלא, עברית מימין לשמאל, צבעים", () => {
  assert.equal(manifest.name, "בקשות טיסה ICD"); assert.equal(manifest.short_name, "בקשות ICD");
  assert.equal(manifest.display, "standalone"); assert.equal(manifest.lang, "he"); assert.equal(manifest.dir, "rtl");
  assert.equal(manifest.start_url, "./?app=notice"); assert.equal(manifest.id, "./?app=notice"); assert.equal(manifest.scope, "./");
  assert.match(manifest.theme_color, /^#[0-9a-f]{6}$/i); assert.equal(manifest.theme_color, manifest.background_color);
});

test("manifest: אייקונים 192 ו-512 (any) ו-512 (maskable) קיימים, בגודל המוצהר, PNG אטום; אייקון מסך הבית של iOS 180; שונים מאייקון המפה", () => {
  const by = (size, purpose) => manifest.icons.find(i => i.sizes === size && i.purpose === purpose);
  for (const [size, purpose] of [["192x192", "any"], ["512x512", "any"], ["512x512", "maskable"]]) {
    const i = by(size, purpose); assert.ok(i, size + " " + purpose); assert.equal(i.type, "image/png");
    const p = png(i.src), [w, h] = size.split("x").map(Number); assert.deepEqual([p.w, p.h], [w, h], i.src);
    assert.ok(p.colorType === 2 || p.colorType === 0, i.src + ": בלי ערוץ שקיפות");
  }
  const apple = png("notice-apple-touch-icon.png"); assert.deepEqual([apple.w, apple.h], [180, 180]);
  const map = JSON.parse(fs.readFileSync(path.join(ROOT, "members-k38p", "manifest.json"), "utf8"));
  assert.notEqual(manifest.name, map.name, "שם שונה מאפליקציית המפה — אפשר להתקין את שתיהן");
  assert.ok(!fs.readFileSync(path.join(REQ, "notice-512.png")).equals(fs.readFileSync(path.join(ROOT, "members-k38p", "icon-512.png"))), "אייקון שונה מאייקון המפה");
});

test("index.html: קובץ ההתקנה, אייקון מסך הבית ותגי iOS נכתבים רק בכתובת ?app=notice — הדף הרגיל של בקשות הטיסה ללא שינוי", () => {
  const m = html.match(/<script>\s*\/\*[^]*?\*\/\s*if \(\/\[\?&\]app=notice[^]*?document\.write\('([^]*?)'\);\s*\}\s*<\/script>/);
  assert.ok(m, "סקריפט ההתקנה בראש הדף"); const w = m[1];
  assert.ok(/documentElement\.className \+= ' noticeApp'/.test(html) && html.includes("html.noticeApp body > header, html.noticeApp body > main { visibility: hidden !important; }"), "הדף של בקשות הטיסה מוסתר מההתחלה באפליקציה הנפרדת (מחלקה על html, בלי תג style בתוך הסקריפט)");
  for (const t of ['<link rel="manifest" href="manifest-notice.json">', '<link rel="apple-touch-icon" href="notice-apple-touch-icon.png">', "<title>בקשות טיסה ICD</title>", '<meta name="apple-mobile-web-app-capable" content="yes">', '<meta name="mobile-web-app-capable" content="yes">', '<meta name="apple-mobile-web-app-title" content="' + manifest.short_name + '">']) assert.ok(w.includes(t), t);
  const outside = html.replace(m[0], "");
  assert.ok(!/rel="manifest"|apple-touch-icon|apple-mobile-web-app/.test(outside), "בדף הרגיל אין קובץ התקנה");
  assert.ok(outside.includes("<title>בקשות טיסה — בקשת סגירה אווירית (נספח ג׳ לפמ״ת א-11)</title>"), "הכותרת הרגילה כפי שהייתה");
  assert.ok(!/\\u[0-9a-fA-F]{4}/.test(html), "בלי רצפי \\uXXXX ב-index.html");
});

test("auth.js: האפליקציה הנפרדת מזוהה לפי ?app=notice בלבד, ומציגה רק את הטופס (בלי הסבר כרטיס בקשות הטיסה, בלי חזרה למפה)", () => {
  assert.match(auth, /const NOTICE_APP = typeof location !== "undefined" && \/\[\?&\]app=notice\(\?:&\|#\|\$\)\/\.test\(String\(location\.search \|\| ""\)\);/);
  for (const t of ['app: NOTICE_APP ? "notice" : undefined', 'id="ntInstall"', 'id="naReq"', "const ownRenew = r =>", "NOTICE_APP ? ownRenew(r) : renewLink()", 'const buyBtn = id => { const h = NOTICE_APP ? "" : renewUrl();', "const regSentMessage = () => NOTICE_APP ?"]) assert.ok(auth.includes(t), t);
  for (const t of ["function noticeAppGate()", "if (NOTICE_APP) return noticeAppGate();", '(boot || NOTICE_APP ? "" : buyBox())', 'const BACK_MAP = NOTICE_APP ? "" :', "ReqNoticeUI.mount("]) assert.ok(auth.includes(t), t);
  assert.ok(!/\\u[0-9a-fA-F]{4}/.test(auth), "בלי רצפי \\uXXXX");
});

test("חוזה מול השרת: הקישור בהודעות הוא האפליקציה הנפרדת, שם האייקון והאפליקציה במייל ההוראות זהים לשמות ב-manifest", () => {
  const env = makeEnv(), run = c => vm.runInContext(c, env.sandbox);
  const u = new URL(run("noticeAppUrl_()")); assert.ok(u.pathname.endsWith("/members-k38p/requests/") && u.search === "?app=notice", u.href);
  assert.equal(run("appUrl_({ noreq: true })"), run("noticeAppUrl_()")); assert.equal(run("appUrl_({})"), run("CFG.APP_URL"));
  const src = fs.readFileSync(path.join(ROOT, "apps-script", "Code.gs"), "utf8");
  assert.ok(src.includes("אייקון בשם ״" + manifest.short_name + "״"), "שם האייקון במייל");
  assert.ok(src.includes("אפליקציית " + manifest.name), "שם האפליקציה במייל");
});

test("auth.js: הזמנה בחודשים, סוג גישה ולחצן מעבר למנוי בתשלום — מבנה הממשק (שילם / קופון / הטבה, כתובת https בלבד, חידוש בלי להתנתק)", () => {
  for (const t of [
    'id="ivM"', '<option value="1">חודש</option><option value="2">חודשיים</option><option value="3">3 חודשים</option>', 'months: Number($("ivM").value) || 0', 'call("inviteUser"', 'call("listInvites")', 'call("cancelInvite"', 'call("resendInvite"',
    'id="rgHave"', "const accTag = u =>", 'data-acc="paid"', 'data-acc="coupon"', 'data-acc="benefit"', 'data-acc="unknown"', 'data-vacc="', 'call("verifyAcc"',
    "const setAcc = r =>", "A.buyUrl = httpsUrl(r && r.buyUrl)", "const benefitBox = () =>", 'id="naBuy"', 'target="_blank" rel="noopener noreferrer">מעבר למנוי בתשלום</a>', 'id="naRenew"', "benefitBox() + (ok ? hint", "r.acc === \"benefit\"", "const leaveReg = () =>"
  ]) assert.ok(auth.includes(t), t);
  assert.ok(!auth.includes('id="ivD"'), "בחירת התאריך הוחלפה בבחירת חודשים");
  assert.equal((auth.match(/setAcc\(r\);/g) || []).length, 4, "סוג הגישה נקלט בכניסה, בהרשמה, ב-me בעליית הדף וברענון");
  assert.ok(!/\\u[0-9a-fA-F]{4}/.test(auth), "בלי רצפי \\uXXXX");
  for (const c of [".benBox", ".accTag.paid", ".accTag.coupon", ".accTag.benefit"]) assert.ok(html.includes(c), c);
  // מטיס בהטבה: הקישור הוא אל הכרטיס שהשרת מדווח ולא אל כרטיס בקשות הטיסה (config.json → renew_url)
  assert.match(auth, /if \(r && r\.acc === "benefit"\) \{[^}]*ownRenew\(r\)/s);
  // תיקוני הסקירה: ״רכשתי״ לא פועל באמצע בדיקה/שליחה (A.busy), אישור אחרי חידוש מתוך האפליקציה, הסבר למוזמנים, והודעת ״ההטבה הסתיימה״ גם באמצע שימוש
  assert.ok(auth.includes('$("naRenew").onclick = () => { if (A.busy) return; showRegister('), "naRenew בודק A.busy");
  assert.ok(auth.includes('id="naRenewed"') && auth.includes('"המנוי חודש עד "'), "אישור אחרי חידוש מתוך האפליקציה");
  assert.ok(auth.includes("מוזמנים אינם צריכים לרכוש"), "הסבר למוזמנים");
  assert.ok(auth.includes('res.error === "sub_expired" && A.acc === "benefit" ? "ההטבה הסתיימה.'), "פקיעת הטבה באמצע שימוש");
});
