// בדיקות שרת Apps Script (apps-script/Code.gs) עם הדמיה של שירותי גוגל: משתמשים, חסימה, סיסמאות, אסימונים ושמירה לדרייב.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeEnv } from "./helpers/apps-script-env.mjs";

// הצהרת המבקש כפי שהדפדפן שולח ב-saveEnd (נוסח 2026-10-19 ומועד האישור): בלעדיה השרת לא מסמן בקשה מוכנה
const DECL = { v: "2026-10-19", at: "2026-10-19T10:00:00.000Z" };
const PASS = "correct-horse-1";
// כתובת הארגון (CFG.ADMIN_COPY_TO): מקבלת עותק מכל שליחה, והיא "המבקש" של חשבון ארגוני בלי כתובת שמורה. כתובת הבעלים (Session) היא רק נפילה כשהיא ריקה/לא תקינה
const ORG = "office@icd.org.il";
function bootstrapped() {
  const env = makeEnv();
  const code = env.run("initialize");
  const r = env.call({ action: "bootstrap", code, user: "itzik", pass: PASS });
  assert.ok(r.ok, JSON.stringify(r));
  return { env, token: r.token };
}

test("לפני אתחול: בלי קוד הקמה אי אפשר ליצור מנהל, והשרת מדווח שצריך הקמה רק אחרי initialize", () => {
  const env = makeEnv();
  assert.equal(env.doGet().needsBootstrap, false);
  assert.equal(env.call({ action: "bootstrap", code: "x", user: "itzik", pass: PASS }).ok, false);
  env.run("initialize");
  assert.equal(env.doGet().needsBootstrap, true);
});

test("הקמת מנהל ראשון: קוד שגוי נדחה, קוד נכון עובד פעם אחת בלבד", () => {
  const env = makeEnv();
  const code = env.run("initialize");
  assert.equal(env.call({ action: "bootstrap", code: "wrong", user: "itzik", pass: PASS }).error, "bad_code");
  assert.equal(env.call({ action: "bootstrap", code, user: "itzik", pass: "short" }).error, "weak_pass");
  const ok = env.call({ action: "bootstrap", code, user: "itzik", pass: PASS });
  assert.ok(ok.ok && ok.role === "admin" && ok.token);
  assert.equal(env.call({ action: "bootstrap", code, user: "other", pass: PASS }).ok, false);
  assert.equal(env.doGet().needsBootstrap, false);
});

test("הסיסמה לא נשמרת גלויה ב-Properties", () => {
  const { env } = bootstrapped();
  assert.ok(!JSON.stringify(env.props).includes(PASS));
});

test("כניסה: סיסמה נכונה מצליחה, שגויה נכשלת, משתמש לא קיים נכשל באותה הודעה", () => {
  const { env } = bootstrapped();
  assert.ok(env.call({ action: "login", user: "itzik", pass: PASS }).ok);
  assert.equal(env.call({ action: "login", user: "itzik", pass: "nope-nope-nope" }).error, "bad_login");
  assert.equal(env.call({ action: "login", user: "ghost", pass: PASS }).error, "bad_login");
});

test("נעילה אחרי 5 ניסיונות כושלים, ושחרור אחרי 15 דקות", () => {
  const { env } = bootstrapped();
  for (let i = 0; i < 5; i++) env.call({ action: "login", user: "itzik", pass: "bad-bad-bad-" + i });
  assert.equal(env.call({ action: "login", user: "itzik", pass: PASS }).error, "locked");
  env.advance(16 * 60 * 1000);
  assert.ok(env.call({ action: "login", user: "itzik", pass: PASS }).ok);
});

test("אסימון: מזויף נדחה, שונה נדחה, פג תוקף אחרי 8 שעות", () => {
  const { env, token } = bootstrapped();
  assert.ok(env.call({ action: "me", token }).ok);
  assert.equal(env.call({ action: "me", token: token + "x" }).ok, false);
  const [p, s] = token.split(".");
  const forged = Buffer.from("itzik|admin|1|" + (Date.now() + 1e12)).toString("base64url");
  assert.equal(env.call({ action: "me", token: forged + "." + s }).ok, false);
  assert.equal(env.call({ action: "me", token: "garbage" }).ok, false);
  env.advance(9 * 3600 * 1000);
  assert.equal(env.call({ action: "me", token }).error, "expired");
});

test("מנהל מוסיף משתמש; משתמש רגיל נכנס אבל לא יכול לנהל משתמשים", () => {
  const { env, token } = bootstrapped();
  assert.ok(env.call({ action: "addUser", token, newUser: "dave", newPass: "dave-pass-123", role: "user" }).ok);
  const u = env.call({ action: "login", user: "dave", pass: "dave-pass-123" });
  assert.ok(u.ok && u.role === "user");
  for (const a of [{ action: "listUsers" }, { action: "addUser", newUser: "x-user", newPass: "xxxxxxxxxx1" }, { action: "setBlocked", target: "itzik", blocked: true }, { action: "resetPassword", target: "itzik", newPass: "zzzzzzzzzz1" }, { action: "deleteUser", target: "itzik" }]) {
    assert.equal(env.call({ ...a, token: u.token }).error, "forbidden", a.action);
  }
});

test("חסימה: משתמש חסום לא נכנס, והאסימון שכבר בידיו נפסל מיד גם לשמירה בדרייב; ביטול חסימה מחזיר כניסה", () => {
  const { env, token } = bootstrapped();
  env.call({ action: "addUser", token, newUser: "dave", newPass: "dave-pass-123" });
  const dave = env.call({ action: "login", user: "dave", pass: "dave-pass-123" });
  assert.ok(env.call({ action: "saveBegin", token: dave.token, folderName: "בדיקה", rid: newRid() }).ok);
  assert.ok(env.call({ action: "setBlocked", token, target: "dave", blocked: true }).ok);
  assert.equal(env.call({ action: "me", token: dave.token }).error, "blocked");
  assert.equal(env.call({ action: "saveBegin", token: dave.token, folderName: "אחרי חסימה", rid: newRid() }).error, "blocked");
  assert.equal(env.call({ action: "login", user: "dave", pass: "dave-pass-123" }).error, "blocked");
  assert.ok(env.call({ action: "setBlocked", token, target: "dave", blocked: false }).ok);
  assert.ok(env.call({ action: "login", user: "dave", pass: "dave-pass-123" }).ok);
  assert.equal(env.call({ action: "me", token: dave.token }).ok, false, "האסימון הישן נשאר פסול גם אחרי ביטול החסימה");
});

test("מנהל לא יכול לחסום או למחוק את עצמו", () => {
  const { env, token } = bootstrapped();
  assert.equal(env.call({ action: "setBlocked", token, target: "itzik", blocked: true }).error, "self");
  assert.equal(env.call({ action: "deleteUser", token, target: "itzik" }).error, "self");
});

test("החלפת סיסמה: צריך את הישנה; הישנה אינה עובדת יותר; אסימונים קודמים נפסלים", () => {
  const { env, token } = bootstrapped();
  assert.equal(env.call({ action: "changePassword", token, oldPass: "wrong-wrong-1", newPass: "brand-new-pass-1" }).error, "bad_login");
  assert.equal(env.call({ action: "changePassword", token, oldPass: PASS, newPass: "short" }).error, "weak_pass");
  const ch = env.call({ action: "changePassword", token, oldPass: PASS, newPass: "brand-new-pass-1" });
  assert.ok(ch.ok && ch.token);
  assert.equal(env.call({ action: "me", token }).ok, false);
  assert.ok(env.call({ action: "me", token: ch.token }).ok);
  assert.equal(env.call({ action: "login", user: "itzik", pass: PASS }).error, "bad_login");
  assert.ok(env.call({ action: "login", user: "itzik", pass: "brand-new-pass-1" }).ok);
});

test("איפוס סיסמה ע״י מנהל: הסיסמה הישנה והאסימונים של המשתמש נפסלים", () => {
  const { env, token } = bootstrapped();
  env.call({ action: "addUser", token, newUser: "dave", newPass: "dave-pass-123" });
  const dave = env.call({ action: "login", user: "dave", pass: "dave-pass-123" });
  assert.ok(env.call({ action: "resetPassword", token, target: "dave", newPass: "reset-pass-456" }).ok);
  assert.equal(env.call({ action: "me", token: dave.token }).ok, false);
  assert.equal(env.call({ action: "login", user: "dave", pass: "dave-pass-123" }).error, "bad_login");
  assert.ok(env.call({ action: "login", user: "dave", pass: "reset-pass-456" }).ok);
});

test("רשימת משתמשים לא חושפת סיסמאות או גיבובים", () => {
  const { env, token } = bootstrapped();
  const r = env.call({ action: "listUsers", token });
  assert.equal(r.users.length, 1);
  const txt = JSON.stringify(r);
  assert.ok(!/hash|salt|pass/i.test(txt.replace(/"newPass"/g, "")));
});

test("מחיקת משתמש", () => {
  const { env, token } = bootstrapped();
  env.call({ action: "addUser", token, newUser: "dave", newPass: "dave-pass-123" });
  assert.ok(env.call({ action: "deleteUser", token, target: "dave" }).ok);
  assert.equal(env.call({ action: "login", user: "dave", pass: "dave-pass-123" }).error, "bad_login");
});

test("שמירה לדרייב: תת-תיקייה בשם המקום והתאריך, קבצים נשמרים, אותו שם מחליף ישן, אותה תיקייה לא מוכפלת", () => {
  const { env, token } = bootstrapped();
  const rid = newRid();
  const b = env.call({ action: "saveBegin", token, folderName: 'פי גלילות, תל אביב — 22.10.2026', rid });
  assert.ok(b.ok);
  const content = Buffer.from("שלום docx").toString("base64");
  const f1 = env.call({ action: "saveFile", token, folderId: b.folderId, name: "בקשה.docx", mime: "application/octet-stream", b64: content });
  assert.ok(f1.ok);
  const f2 = env.call({ action: "saveFile", token, folderId: b.folderId, name: "בקשה.docx", mime: "application/octet-stream", b64: content });
  assert.ok(f2.ok);
  const live = env.folders[b.folderId].files.filter(f => !f.trashed);
  assert.equal(live.length, 1);
  assert.equal(live[0].bytes.toString("utf8"), "שלום docx");
  const again = env.call({ action: "saveBegin", token, folderName: 'פי גלילות, תל אביב — 22.10.2026', rid });
  assert.equal(again.folderId, b.folderId, "אותו rid חוזר לאותה תיקייה");
});

test("שמירה: אי אפשר לכתוב מחוץ לתיקיית הבקשות, שמות מנוקים, ללא אסימון נדחה", () => {
  const { env, token } = bootstrapped();
  env.folders.OUT = { id: "OUT", name: "פרטי", parent: null, files: [] };
  assert.equal(env.call({ action: "saveFile", token, folderId: "OUT", name: "x.txt", b64: "AAAA" }).error, "bad_folder");
  assert.equal(env.call({ action: "saveFile", token, folderId: "nope", name: "x.txt", b64: "AAAA" }).error, "bad_folder");
  const b = env.call({ action: "saveBegin", token, folderName: '../..\\evil:*?"<>|', rid: newRid() });
  assert.ok(b.ok && !/[\\/:*?"<>|]/.test(b.name));
  assert.equal(env.call({ action: "saveBegin", folderName: "x", rid: newRid() }).ok, false);
  assert.equal(env.call({ action: "saveFile", token: "bad", folderId: "ROOT", name: "x", b64: "AAAA" }).ok, false);
});

test("פעולה לא קיימת וגוף שבור נדחים בלי קריסה", () => {
  const { env } = bootstrapped();
  assert.equal(env.call({ action: "nope" }).error, "bad_action");
  const out = JSON.parse(vm.runInContext("doPost", env.sandbox)({ postData: { contents: "{not json" } }).text);
  assert.equal(out.error, "bad_request");
});

/* ===== שליחה למשרד נוטאם, מצב בדיקה/חי, יומן בקשות וניהול ===== */
const b64 = t => Buffer.from(t).toString("base64");
const newRid = () => crypto.randomBytes(12).toString("hex");
const modeOf = env => (env.props.MAIL_MODE === "live" ? "live" : "test");
const STD_FILES = [["בקשה.docx", "application/octet-stream"], ["הדמיה.png", "image/png"], ["תצ״א.png", "image/png"], ["קובץ.kml", "application/vnd.google-earth.kml+xml"], ["נתונים.json", "application/json"]];
// שמירה מלאה כמו בדפדפן: saveBegin (עם rid) → saveFile לכל קובץ → saveEnd (ready)
function savedRequest(env, token, name = "פי גלילות, תל אביב — 22.10.2026", files, rid = newRid(), ready = true) {
  const b = env.call({ action: "saveBegin", token, folderName: name, rid });
  assert.ok(b.ok, JSON.stringify(b));
  for (const [n, mime] of (files || STD_FILES))
    assert.ok(env.call({ action: "saveFile", token, folderId: b.folderId, name: n, mime, b64: b64("תוכן " + n) }).ok);
  const e = env.call({ action: "saveEnd", decl: DECL, token, folderId: b.folderId, ready });
  assert.ok(e.ok, JSON.stringify(e));
  return Object.assign(b, { rid, ready: e.ready });
}
const goLive = (env, token) => assert.ok(env.call({ action: "setMailMode", token, mode: "live" }).ok);

// עודכן לדרישת עצמאות המבקש: מצב בדיקה שולח לכתובת המבקש (ולא "לבעלים"); כאן המבקש הוא המנהל — משתמש בלי כתובת שמורה — ולכן הכתובת היא כתובת הארגון (ADMIN_COPY_TO, לא כתובת הבעלים)
test("ברירת מחדל: מצב בדיקה — המייל נשלח רק לכתובת המבקש (מנהל בלי כתובת = כתובת הארגון), עם קידומת בדיקה ובלי עותק למשרד נוטאם", () => {
  const { env, token } = bootstrapped();
  assert.equal(env.call({ action: "me", token }).mailMode, "test");
  const b = savedRequest(env, token);
  const r = env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: b.folderId, subject: "בקשה לסגירה אווירית — פי גלילות", body: "שלום" });
  assert.ok(r.ok && r.mode === "test", JSON.stringify(r));
  assert.deepEqual(r.to, [ORG]);
  assert.equal(env.mails.length, 1);
  assert.equal(env.mails[0].to, ORG);
  assert.equal(env.mails[0].bcc, undefined, "הארגון כבר ב-to — לא נשלח אליו פעמיים");
  assert.match(env.mails[0].subject, /^\[בדיקה — לא נשלח למשרד נוטאם\] בקשה לסגירה אווירית/);
  assert.ok(!/iaa\.gov\.il/.test(JSON.stringify(env.mails[0])));
});

test("מצב חי: נמענים קבועים מפמ״ת א-11 סעיף 6(א) בלבד, עותק גלוי לכתובת הארגון (חשבון ארגוני; בלי BCC), נושא ללא קידומת", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  const b = savedRequest(env, token);
  const r = env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: b.folderId, subject: "בקשה לסגירה אווירית — פי גלילות", body: "שלום" });
  assert.ok(r.ok && r.mode === "live");
  assert.deepEqual(r.to, ["notamoffice@iaa.gov.il", "nofm@iaa.gov.il"]);
  const m = env.mails[0];
  assert.equal(m.to, "notamoffice@iaa.gov.il,nofm@iaa.gov.il");
  assert.equal(m.cc, ORG);
  assert.equal(m.bcc, undefined, "חשבון ארגוני: אין עותק סמוי, הארגון ב-cc");
  assert.equal(m.subject, "בקשה לסגירה אווירית — פי גלילות");
  assert.equal(m.replyTo, ORG);
  assert.deepEqual(r.cc, [ORG]); assert.equal(r.target, "office"); assert.equal(r.adminCopy, true);
});

test("הלקוח לא יכול לקבוע נמענים: שדות to/cc/bcc בבקשה מתעלמים", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  const b = savedRequest(env, token);
  const r = env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: b.folderId, subject: "נושא", body: "גוף", to: "evil@example.com", cc: "evil@example.com", bcc: "evil@example.com", recipients: ["evil@example.com"] });
  assert.ok(r.ok);
  assert.ok(!/evil@example/.test(JSON.stringify(env.mails[0])));
});

test("מצורפים רק Word, KML ותמונות; לא JSON, לא יומן ולא סימוני שליחה", () => {
  const { env, token } = bootstrapped();
  const b = savedRequest(env, token);
  const r = env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: b.folderId, subject: "נושא", body: "גוף" });
  assert.deepEqual(r.files.sort(), ["בקשה.docx", "הדמיה.png", "קובץ.kml", "תצ״א.png"].sort());
  assert.equal(env.mails[0].attachments.length, 4);
  const marks = env.folders[b.folderId].files.filter(f => /^נשלח — /.test(f.name));
  assert.equal(marks.length, 1);
  assert.match(marks[0].name, /\(בדיקה\)\.txt$/);
  // שליחה נוספת לא מצרפת את סימון השליחה הקודם
  const r2 = env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: b.folderId, subject: "נושא", body: "גוף" });
  assert.ok(r2.ok && !r2.files.some(n => /^נשלח/.test(n)));
});

test("חובה לצרף Word ותמונת מפה/תצ״א (א-11 נספח ג׳): בלי אחד מהם — נדחה", () => {
  const { env, token } = bootstrapped();
  // שמירה חלקית לא מסומנת "מוכנה" בשרת (saveEnd), ולכן השליחה נדחית
  const noImg = savedRequest(env, token, "בלי תמונה", [["בקשה.docx", "x"]]);
  assert.equal(noImg.ready, false);
  assert.equal(env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: noImg.folderId, subject: "נ", body: "ג" }).error, "not_ready");
  const noDoc = savedRequest(env, token, "בלי וורד", [["הדמיה.png", "image/png"]]);
  assert.equal(env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: noDoc.folderId, subject: "נ", body: "ג" }).error, "not_ready");
  // ואם הקובץ נמחק מהתיקייה אחרי שהבקשה סומנה מוכנה — השליחה עדיין נחסמת
  const full = savedRequest(env, token, "נמחק אחרי");
  env.folders[full.folderId].files.filter(f => /\.png$/.test(f.name)).forEach(f => { f.trashed = true; });
  assert.equal(env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: full.folderId, subject: "נ", body: "ג" }).error, "missing_files");
  assert.equal(env.mails.length, 0);
});

test("שליחה חוזרת למשרד נוטאם של אותה בקשה נחסמת, ורק again:true מאפשר; שליחות בדיקה לא חוסמות", () => {
  const { env, token } = bootstrapped();
  const b = savedRequest(env, token);
  assert.ok(env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: b.folderId, subject: "נ", body: "ג" }).ok);
  assert.ok(env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: b.folderId, subject: "נ", body: "ג" }).ok);   // בדיקה פעמיים — מותר
  goLive(env, token);
  const first = env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: b.folderId, subject: "נ", body: "ג" });
  assert.ok(first.ok && first.mode === "live");
  const dup = env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: b.folderId, subject: "נ", body: "ג" });
  assert.equal(dup.error, "already_sent"); assert.ok(dup.sentAt > 0);
  assert.equal(env.mails.length, 3);
  assert.ok(env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: b.folderId, subject: "נ", body: "ג", again: true }).ok);
  assert.equal(env.mails.length, 4);
});

test("הזרקת כותרות: שורות חדשות ותווי בקרה בנושא מנוקים; גוף נחתך", () => {
  const { env, token } = bootstrapped();
  const b = savedRequest(env, token);
  env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: b.folderId, subject: "נושא\r\nBcc: evil@example.com\u2028x", body: "א".repeat(30000) });
  assert.ok(!/[\r\n]/.test(env.mails[0].subject));
  assert.ok(!/\u2028/.test(env.mails[0].subject));
  assert.equal(env.mails[0].body.length, 20000);
  assert.equal(env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: b.folderId, subject: "  ", body: "ג" }).error, "bad_mail");
  assert.equal(env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: b.folderId, subject: "נ", body: "" }).error, "bad_mail");
});

test("שליחה: רק מתוך תיקיית הבקשות, רק למשתמש מחובר ולא חסום, והגבלת קצב בשעה", () => {
  const { env, token } = bootstrapped();
  env.folders.OUT = { id: "OUT", name: "פרטי", parent: null, files: [{ id: "q", name: "בקשה.docx", mime: "x", bytes: Buffer.from("x"), trashed: false }, { id: "q2", name: "a.png", mime: "x", bytes: Buffer.from("x"), trashed: false }] };
  assert.equal(env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: "OUT", subject: "נ", body: "ג" }).error, "bad_folder");
  assert.equal(env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: "ROOT", subject: "נ", body: "ג" }).error, "bad_folder");
  assert.equal(env.call({ action: "sendRequest", expectMode: modeOf(env), folderId: "x", subject: "נ", body: "ג" }).ok, false);
  const b = savedRequest(env, token);
  env.call({ action: "addUser", token, newUser: "dave", newPass: "dave-pass-123" });
  const dave = env.call({ action: "login", user: "dave", pass: "dave-pass-123" });
  env.call({ action: "setBlocked", token, target: "dave", blocked: true });
  assert.equal(env.call({ action: "sendRequest", expectMode: modeOf(env), token: dave.token, folderId: b.folderId, subject: "נ", body: "ג" }).error, "blocked");
  for (let i = 0; i < 10; i++) assert.ok(env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: b.folderId, subject: "נ", body: "ג" }).ok);
  assert.equal(env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId: b.folderId, subject: "נ", body: "ג" }).error, "rate");
  assert.equal(env.mails.length, 10);
});

test("מצב שליחה: רק מנהל משנה; משתמש רגיל לא יכול להעביר ל'חי'", () => {
  const { env, token } = bootstrapped();
  env.call({ action: "addUser", token, newUser: "dave", newPass: "dave-pass-123" });
  const dave = env.call({ action: "login", user: "dave", pass: "dave-pass-123" });
  assert.equal(env.call({ action: "setMailMode", token: dave.token, mode: "live" }).error, "forbidden");
  assert.equal(env.call({ action: "me", token: dave.token }).mailMode, "test");
  assert.ok(env.call({ action: "setMailMode", token, mode: "live" }).ok);
  assert.equal(env.call({ action: "me", token: dave.token }).mailMode, "live");
  assert.ok(env.call({ action: "setMailMode", token, mode: "garbage" }).ok);
  assert.equal(env.call({ action: "me", token }).mailMode, "test");
});

test("יומן בקשות: המנהל רואה את כל מי שהגיש, מתי, ומה נשלח; משתמש רגיל לא רואה", () => {
  const { env, token } = bootstrapped();
  env.call({ action: "addUser", token, newUser: "dave", newPass: "dave-pass-123" });
  const dave = env.call({ action: "login", user: "dave", pass: "dave-pass-123" });
  const b1 = savedRequest(env, token, "אתר א — 01.11.2026");
  const b2 = savedRequest(env, dave.token, "אתר ב — 02.11.2026");
  env.call({ action: "sendRequest", expectMode: modeOf(env), token: dave.token, folderId: b2.folderId, subject: "נ", body: "ג" });
  const reqs = env.call({ action: "listRequests", token });
  assert.ok(reqs.ok); assert.equal(reqs.requests.length, 2);
  const byName = Object.fromEntries(reqs.requests.map(x => [x.name, x]));
  assert.equal(byName["אתר ב — 02.11.2026"].user, "dave");
  assert.equal(byName["אתר ב — 02.11.2026"].sentTest, 1); assert.equal(byName["אתר ב — 02.11.2026"].sentLive, 0);
  assert.equal(byName["אתר א — 01.11.2026"].user, "itzik");
  assert.match(byName["אתר א — 01.11.2026"].url, /drive\.google\.com\/drive\/folders\//);
  assert.equal(env.call({ action: "listRequests", token, user: "dave" }).requests.length, 1);
  assert.equal(env.call({ action: "listRequests", token: dave.token }).error, "forbidden");
  const users = env.call({ action: "listUsers", token }).users;
  const d = users.find(u => u.user === "dave"), i = users.find(u => u.user === "itzik");
  assert.equal(d.requests, 1); assert.ok(d.lastRequest > 0); assert.equal(i.requests, 1);
  assert.equal(d.sent, 0);   // שליחת בדיקה לא נספרת כהגשה למשרד נוטאם
});

test("יומן: שמירה חוזרת של אותה בקשה לא יוצרת שורה נוספת; משתמש חסום נשאר ברשימה עם הבקשות שלו", () => {
  const { env, token } = bootstrapped();
  env.call({ action: "addUser", token, newUser: "dave", newPass: "dave-pass-123" });
  const dave = env.call({ action: "login", user: "dave", pass: "dave-pass-123" });
  const rid = newRid();
  savedRequest(env, dave.token, "אתר ג — 03.11.2026", null, rid); savedRequest(env, dave.token, "אתר ג — 03.11.2026", null, rid);
  assert.equal(env.call({ action: "listRequests", token }).requests.length, 1);
  env.call({ action: "setBlocked", token, target: "dave", blocked: true });
  const users = env.call({ action: "listUsers", token }).users, d = users.find(u => u.user === "dave");
  assert.ok(d.blocked && d.requests === 1);
});

test("מספר גדול של משתמשים: אין מגבלת 9KB של מאפיין בודד (80 משתמשים)", () => {
  const { env, token } = bootstrapped();
  for (let i = 0; i < 80; i++) assert.ok(env.call({ action: "addUser", token, newUser: "pilot." + String(i).padStart(3, "0"), newPass: "pilot-pass-" + i + "xx" }).ok, "i=" + i);
  assert.equal(env.call({ action: "listUsers", token }).users.length, 81);
  assert.ok(Object.keys(env.props).filter(k => k.startsWith("U:")).every(k => env.props[k].length < 9000));
  assert.ok(env.call({ action: "login", user: "pilot.079", pass: "pilot-pass-79xx" }).ok);
});

test("שם משתמש בעברית נתמך; שמות לא תקינים נדחים", () => {
  const { env, token } = bootstrapped();
  assert.ok(env.call({ action: "addUser", token, newUser: "יצחק בן שבת", newPass: "dave-pass-123" }).ok);
  assert.ok(env.call({ action: "login", user: "יצחק בן שבת", pass: "dave-pass-123" }).ok);
  for (const bad of ["ab", " lead", "x".repeat(41), "a/b", "evil\nname", "a<script>b"]) assert.equal(env.call({ action: "addUser", token, newUser: bad, newPass: "dave-pass-123" }).error, "bad_user", JSON.stringify(bad));
});

/* ===== תיקוני סקירה: מצב שליחה, מזהה בקשה, "מוכנה", יומן שנכשל סגור ===== */
const sendBody = (env, token, folderId, extra) => ({ action: "sendRequest", expectMode: modeOf(env), token, folderId, subject: "נ", body: "ג", ...extra });

test("מצב שליחה מיושן בדפדפן: אם הלקוח הציג 'בדיקה' והשרת במצב 'חי' — לא נשלח כלום (mode_changed)", () => {
  const { env, token } = bootstrapped();
  const b = savedRequest(env, token);
  goLive(env, token);
  const r = env.call({ action: "sendRequest", token, folderId: b.folderId, subject: "נ", body: "ג", expectMode: "test" });
  assert.equal(r.error, "mode_changed"); assert.equal(r.mailMode, "live");
  assert.equal(env.mails.length, 0);
  // ובכיוון ההפוך, ובלי expectMode בכלל
  assert.equal(env.call({ action: "sendRequest", token, folderId: b.folderId, subject: "נ", body: "ג" }).error, "mode_changed");
  assert.equal(env.call({ action: "sendRequest", token, folderId: b.folderId, subject: "נ", body: "ג", expectMode: "garbage" }).error, "mode_changed");
  assert.equal(env.mails.length, 0);
  assert.ok(env.call(sendBody(env, token, b.folderId)).ok);
});

test("מזהה בקשה (rid): בקשה אחרת באותו מקום ותאריך מקבלת תיקייה נפרדת ולא דורסת קבצים; rid לא תקין נדחה", () => {
  const { env, token } = bootstrapped();
  const one = savedRequest(env, token, "אתר — 01.11.2026", [["בקשה.docx", "x"], ["a.png", "image/png"]]);
  const two = savedRequest(env, token, "אתר — 01.11.2026", [["בקשה.docx", "y"], ["a.png", "image/png"]]);
  assert.notEqual(one.folderId, two.folderId);
  assert.equal(one.name, "אתר — 01.11.2026"); assert.equal(two.name, "אתר — 01.11.2026 (2)");
  const text = id => env.folders[id].files.filter(f => !f.trashed && /\.docx$/.test(f.name)).map(f => f.bytes.toString());
  assert.deepEqual(text(one.folderId), ["תוכן בקשה.docx"]);
  for (const bad of ["", "abc", "ZZZZZZZZZZZZZZZZ", "a".repeat(80), undefined])
    assert.equal(env.call({ action: "saveBegin", token, folderName: "x", rid: bad }).error, "bad_rid", String(bad));
});

test("שמירה חוזרת של אותו rid מנקה קבצים ישנים (גם אם השם השתנה) ומאפסת את סימון 'מוכנה' עד saveEnd", () => {
  const { env, token } = bootstrapped();
  const rid = newRid();
  const a = savedRequest(env, token, "שם ישן — 01.11.2026", [["שם ישן.docx", "x"], ["שם ישן.png", "image/png"]], rid);
  const b = env.call({ action: "saveBegin", token, folderName: "שם חדש — 01.11.2026", rid });
  assert.equal(b.folderId, a.folderId); assert.equal(env.folders[a.folderId].name, "שם חדש — 01.11.2026");
  assert.equal(env.folders[a.folderId].files.filter(f => !f.trashed).length, 0, "אין שאריות מהגרסה הקודמת");
  assert.equal(env.call(sendBody(env, token, a.folderId)).error, "not_ready", "באמצע שמירה אי אפשר לשלוח");
  env.call({ action: "saveFile", token, folderId: b.folderId, name: "שם חדש.docx", mime: "x", b64: b64("1") });
  assert.equal(env.call({ action: "saveEnd", decl: DECL, token, folderId: b.folderId, ready: true }).ready, false, "בלי תמונה — לא מוכנה");
  env.call({ action: "saveFile", token, folderId: b.folderId, name: "שם חדש.png", mime: "image/png", b64: b64("2") });
  assert.equal(env.call({ action: "saveEnd", decl: DECL, token, folderId: b.folderId, ready: false }).ready, false, "הלקוח לא אישר מוכנה");
  assert.equal(env.call(sendBody(env, token, b.folderId)).error, "not_ready");
  assert.equal(env.call({ action: "saveEnd", decl: DECL, token, folderId: b.folderId, ready: true }).ready, true);
  assert.ok(env.call(sendBody(env, token, b.folderId)).ok);
  assert.deepEqual(Array.from(env.mails[0].attachments, x => x.name).sort(), ["שם חדש.docx", "שם חדש.png"]);
});

test("בקשה שנשלחה חי נעולה: אותו rid לא נערך מחדש (already_sent), ושמירה כבקשה חדשה מקבלת תיקייה אחרת", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  const first = savedRequest(env, token, "אתר — 02.11.2026");
  assert.ok(env.call(sendBody(env, token, first.folderId)).ok);
  const again = env.call({ action: "saveBegin", token, folderName: "אתר — 02.11.2026", rid: first.rid });
  assert.equal(again.error, "already_sent"); assert.ok(again.sentAt > 0);
  assert.equal(env.folders[first.folderId].files.filter(f => !f.trashed && /docx$/.test(f.name)).length, 1, "הקבצים שנשלחו לא נדרסו");
  const fresh = savedRequest(env, token, "אתר — 02.11.2026");
  assert.notEqual(fresh.folderId, first.folderId);
  assert.equal(env.call(sendBody(env, token, fresh.folderId)).similar, true, "אותו מקום ותאריך שכבר נשלחו — השרת מזהה כפילות אפשרית");
  assert.ok(env.call(sendBody(env, token, fresh.folderId, { again: true })).ok, "בקשה מעודכנת נשלחת רק באישור מפורש");
});

test("בעלות: משתמש אחר לא שומר לתוך rid של אחרים ולא שולח את התיקייה שלהם; מנהל כן", () => {
  const { env, token } = bootstrapped();
  env.call({ action: "addUser", token, newUser: "dave", newPass: "dave-pass-123" });
  const dave = env.call({ action: "login", user: "dave", pass: "dave-pass-123" });
  const mine = savedRequest(env, token, "של המנהל — 03.11.2026");
  assert.equal(env.call({ action: "saveBegin", token: dave.token, folderName: "x", rid: mine.rid }).error, "forbidden");
  assert.equal(env.call({ action: "saveEnd", decl: DECL, token: dave.token, folderId: mine.folderId, ready: true }).error, "forbidden");
  assert.equal(env.call(sendBody(env, dave.token, mine.folderId)).error, "forbidden");
  assert.equal(env.mails.length, 0);
  const his = savedRequest(env, dave.token, "של דייב — 03.11.2026");
  assert.ok(env.call(sendBody(env, token, his.folderId)).ok, "מנהל רשאי");
  // תיקייה שהמערכת לא יצרה (אין ביומן) לא נשלחת גם אם היא בתוך תיקיית הבקשות
  const rogue = env.folders.ROOT && { id: "R1", name: "ידנית", parent: "ROOT", files: [{ id: "r1", name: "בקשה.docx", mime: "x", bytes: Buffer.from("x"), trashed: false }, { id: "r2", name: "a.png", mime: "x", bytes: Buffer.from("x"), trashed: false }] };
  env.folders.R1 = rogue;
  assert.equal(env.call(sendBody(env, token, "R1")).error, "bad_folder");
});

test("יומן נכשל סגור: JSON פגום או תקלת דרייב לא מאפסים אותו ולא מתירים שליחה כפולה", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  const b = savedRequest(env, token);
  assert.ok(env.call(sendBody(env, token, b.folderId)).ok);
  const logF = env.folders.ROOT.files.find(f => f.name === "_יומן בקשות.json");
  const good = logF.bytes.toString();
  // JSON פגום
  logF.bytes = Buffer.from("{corrupt");
  const dup = env.call(sendBody(env, token, b.folderId, { again: false }));
  assert.equal(dup.ok, false); assert.equal(dup.error, "server");
  assert.equal(env.mails.length, 1, "לא נשלח מייל נוסף");
  assert.equal(logF.bytes.toString(), "{corrupt", "היומן הפגום לא נדרס בריק");
  assert.equal(env.call({ action: "saveBegin", token, folderName: "חדש", rid: newRid() }).error, "server");
  assert.equal(logF.bytes.toString(), "{corrupt");
  // המנהל עדיין יכול לנהל משתמשים (חסימה) גם כשהיומן פגום, ורואה את התקלה
  const lu = env.call({ action: "listUsers", token });
  assert.ok(lu.ok && lu.logError && lu.users.length === 1);
  logF.bytes = Buffer.from(good);
  // תקלת דרייב חולפת
  env.fail.drive = true;
  assert.equal(env.call(sendBody(env, token, b.folderId)).ok, false);
  env.fail.drive = false;
  assert.equal(env.call(sendBody(env, token, b.folderId)).error, "already_sent");
  assert.equal(env.mails.length, 1);
});

test("'השליחה התחילה' נרשמת לפני יציאת המייל; כשל שליחה מתועד כ-failed ולא חוסם; כשל אחרי השליחה לא מתיר כפילות", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  const logOf = () => JSON.parse(env.folders.ROOT.files.find(f => f.name === "_יומן בקשות.json").bytes.toString());
  const b = savedRequest(env, token);
  let seen = null;
  env.hooks.beforeMail = () => { seen = logOf()[0].sent.map(x => x.st); };
  env.fail.mail = true;
  const bad = env.call(sendBody(env, token, b.folderId));
  assert.equal(bad.ok, false);
  assert.deepEqual(seen, ["sending"], "הרשומה קיימת לפני שהמייל יוצא");
  assert.deepEqual(logOf()[0].sent.map(x => x.st), ["failed"]);
  assert.equal(env.call({ action: "listRequests", token }).requests[0].sentLive, 0, "שליחה שנכשלה לא נספרת");
  env.fail.mail = false; env.hooks.beforeMail = null;
  assert.ok(env.call(sendBody(env, token, b.folderId)).ok, "אפשר לנסות שוב אחרי כשל");
  assert.deepEqual(logOf()[0].sent.map(x => x.st), ["failed", "sent"]);
  // קריסה אחרי היציאה: הרשומה נשארת "sending" וממשיכה לחסום כפילות
  const c = savedRequest(env, token, "אתר קריסה — 04.11.2026");
  env.hooks.beforeMail = () => { throw new Error("simulated crash after intent"); };
  env.call(sendBody(env, token, c.folderId));
  env.hooks.beforeMail = null;
  const entry = logOf().find(x => x.id === c.folderId);
  assert.ok(["failed", "sending"].includes(entry.sent[0].st));
});

// עודכן לדרישת הגיזום הבטוח (n=3): LOG_MAX הוא יעד רך. בקשה שלא נשלחה חי נמחקת רק אחרי LOG_KEEP_DAYS (30) ימים בלי מגע; צעירות מוגנות גם כשהיומן חורג.
test("גיזום היומן לא מוחק רשומה עם שליחה חיה ולא בקשה צעירה מ-30 יום; מוחק רק ישנות שלא נשלחו, הישנות ביותר קודם", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  vm.runInContext("CFG.LOG_MAX = 4", env.sandbox);
  const logF = () => env.folders.ROOT.files.find(f => f.name === "_יומן בקשות.json");
  const readL = () => JSON.parse(logF().bytes.toString());
  const sent = savedRequest(env, token, "נשלחה — 01.11.2026");
  assert.ok(env.call(sendBody(env, token, sent.folderId)).ok);
  for (let i = 0; i < 8; i++) savedRequest(env, token, "טיוטה " + i);
  assert.equal(readL().length, 9, "כל הטיוטות צעירות מ-30 יום: מוגנות גם כשהיומן חורג מ-LOG_MAX");
  assert.ok(readL().some(x => x.id === sent.folderId), "הרשומה שנשלחה חי נשמרה");
  // מזקינים 6 טיוטות (טיוטה 0 הישנה ביותר) ל-40..45 ימים אחורה
  const log = readL(), DAYMS = 86400000;
  for (let i = 0; i < 6; i++) { const e = log.find(x => x.base === "טיוטה " + i); e.saved = e.created = env.now() - (45 - i) * DAYMS; }
  logF().bytes = Buffer.from(JSON.stringify(log));
  vm.runInContext("CFG.LOG_MAX = 7", env.sandbox);
  savedRequest(env, token, "חדשה א");                       // 10 רשומות, יעד 7 => נמחקות 3: הישנות ביותר מבין המוזקנות
  let after = readL();
  assert.equal(after.length, 7);
  assert.deepEqual(["טיוטה 0", "טיוטה 1", "טיוטה 2"].filter(n => after.some(x => x.base === n)), [], "הישנות ביותר נמחקו");
  assert.ok(["טיוטה 3", "טיוטה 4", "טיוטה 5"].every(n => after.some(x => x.base === n)));
  vm.runInContext("CFG.LOG_MAX = 4", env.sandbox);
  savedRequest(env, token, "חדשה ב");
  after = readL();
  assert.ok(after.some(x => x.id === sent.folderId), "שליחה חיה לעולם לא נמחקת");
  assert.ok(!after.some(x => ["טיוטה 3", "טיוטה 4", "טיוטה 5"].includes(x.base)), "כל המוזקנות נמחקו, ורק הן");
  assert.ok(after.some(x => x.base === "טיוטה 6") && after.some(x => x.base === "טיוטה 7") && after.some(x => x.base === "חדשה א") && after.some(x => x.base === "חדשה ב"), "הצעירות נשארו, בלי קשר ליעד");
  assert.equal(env.call({ action: "sendRequest", expectMode: "live", token, folderId: sent.folderId, subject: "נ", body: "ג" }).error, "already_sent");
});

test("גיזום היומן: יומן מלא ברשומות שנשלחו חי — כתיבה של מטיס אחד לא מוחקת בקשה שמורה/מוכנה של מטיס אחר, גם באמצע זרימה", () => {
  const { env, token } = withWix(); goLive(env, token);
  vm.runInContext("CFG.LOG_MAX = 3", env.sandbox);
  const pilot = pilotUser(env, "b@example.com", "pilot.bravo");
  const b = savedRequest(env, pilot.token, "של בראבו — 20.12.2026");       // מוכנה, לא נשלחה
  for (let i = 0; i < 4; i++) assert.ok(env.call(sendBody(env, token, savedRequest(env, token, "חי " + i + " — 21.12.2026").folderId)).ok);   // 4 > LOG_MAX רשומות חיות
  const b2 = env.call({ action: "saveBegin", token: pilot.token, folderName: "באמצע זרימה — 22.12.2026", rid: newRid() });
  assert.ok(b2.ok);
  savedRequest(env, token, "מנהל כותב — 23.12.2026");              // כתיבה של משתמש אחר
  assert.ok(env.call({ action: "saveFile", token: pilot.token, folderId: b2.folderId, name: "בקשה.docx", mime: "x", b64: b64("1") }).ok, "saveFile באמצע זרימה לא קיבל bad_folder");
  const logNow = JSON.parse(env.folders.ROOT.files.find(f => f.name === "_יומן בקשות.json").bytes.toString());
  assert.ok(logNow.some(x => x.id === b.folderId), "הבקשה המוכנה של בראבו נשארה");
  assert.ok(env.call(sendBody(env, pilot.token, b.folderId)).ok, "והיא עדיין ניתנת לשליחה");
});

test("הצפה: תקרת תיקיות חדשות בשעה למשתמש; שמירה חוזרת של אותה בקשה אינה נספרת", () => {
  const { env, token } = bootstrapped();
  const rid = newRid();
  for (let i = 0; i < 30; i++) assert.ok(env.call({ action: "saveBegin", token, folderName: "בקשה " + i, rid: i === 0 ? rid : newRid() }).ok, "i=" + i);
  assert.equal(env.call({ action: "saveBegin", token, folderName: "אחת יותר מדי", rid: newRid() }).error, "rate");
  assert.ok(env.call({ action: "saveBegin", token, folderName: "בקשה 0", rid }).ok, "עריכה של בקשה קיימת מותרת");
  env.advance(61 * 60 * 1000);
  assert.ok(env.call({ action: "saveBegin", token, folderName: "אחרי שעה", rid: newRid() }).ok);
});

test("משתמש שנמחק ונוצר מחדש באותו שם: אסימון ישן לא חוזר לחיים", () => {
  const { env, token } = bootstrapped();
  env.call({ action: "addUser", token, newUser: "dave", newPass: "dave-pass-123" });
  const old = env.call({ action: "login", user: "dave", pass: "dave-pass-123" });
  assert.ok(env.call({ action: "me", token: old.token }).ok);
  env.call({ action: "deleteUser", token, target: "dave" });
  env.advance(5);
  env.call({ action: "addUser", token, newUser: "dave", newPass: "dave-pass-123" });
  assert.equal(env.call({ action: "me", token: old.token }).ok, false);
  assert.ok(env.call({ action: "me", token: env.call({ action: "login", user: "dave", pass: "dave-pass-123" }).token }).ok);
  // כנ"ל להקמת מנהל מחדש: tv אינו קבוע
  assert.ok(Number(JSON.parse(env.props["U:dave"]).tv) > 1000);
});

test("החלפת סיסמה: ניחושי סיסמה ישנה מוגבלים (5) ונעילה נפרדת מנעילת הכניסה", () => {
  const { env, token } = bootstrapped();
  for (let i = 0; i < 5; i++) assert.equal(env.call({ action: "changePassword", token, oldPass: "wrong-guess-" + i, newPass: "brand-new-pass-1" }).error, "bad_login");
  assert.equal(env.call({ action: "changePassword", token, oldPass: PASS, newPass: "brand-new-pass-1" }).error, "locked", "גם הסיסמה הנכונה נדחית בזמן הנעילה");
  assert.ok(env.call({ action: "login", user: "itzik", pass: PASS }).ok, "הכניסה עצמה לא ננעלה");
  env.advance(16 * 60 * 1000);
  assert.ok(env.call({ action: "changePassword", token: env.call({ action: "login", user: "itzik", pass: PASS }).token, oldPass: PASS, newPass: "brand-new-pass-1" }).ok);
});

test("שם קובץ ארוך נחתך בלי לאבד את הסיומת (אחרת Word לא יזוהה ויצורף)", () => {
  const { env, token } = bootstrapped();
  const long = "מקום ארוך מאוד ".repeat(12) + "— 22.10.2026 עד 30.10.2026 — בקשה לסגירה אווירית.docx";
  const b = env.call({ action: "saveBegin", token, folderName: "ארוך", rid: newRid() });
  const f = env.call({ action: "saveFile", token, folderId: b.folderId, name: long, mime: "x", b64: b64("1") });
  assert.ok(f.ok);
  const name = env.folders[b.folderId].files.find(x => !x.trashed).name;
  assert.match(name, /\.docx$/); assert.ok(name.length <= 120);
});

test("אותו מקום ותאריך שכבר נשלחו חי מבקשה אחרת (למשל אחרי רענון הדף) — נחסם כשליחה כפולה עד again:true", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  const first = savedRequest(env, token, "אתר כפול — 05.11.2026");
  assert.ok(env.call(sendBody(env, token, first.folderId)).ok);
  const second = savedRequest(env, token, "אתר כפול — 05.11.2026");   // rid חדש
  assert.equal(second.name, "אתר כפול — 05.11.2026 (2)");
  const dup = env.call(sendBody(env, token, second.folderId));
  assert.equal(dup.error, "already_sent"); assert.equal(dup.similar, true); assert.equal(env.mails.length, 1);
  assert.ok(env.call(sendBody(env, token, second.folderId, { again: true })).ok);
  // מקום אחר לא נחסם
  assert.ok(env.call(sendBody(env, token, savedRequest(env, token, "אתר אחר — 05.11.2026").folderId)).ok);
});

/* ===== מנוי מטיס מסחרי: כרטיס Wix → הרשמה בקוד מייל → תוקף, חידוש ותזכורות ===== */
const DAY = 86400000;
function withWix() {
  const r = bootstrapped(); r.env.props.WIX_API_KEY = "test-key";
  return r;
}
const iso = ms => new Date(ms).toISOString();
let ordSeq = 0;
function addOrder(env, over) {
  const o = Object.assign({ orderNumber: "ORD-" + String(++ordSeq).padStart(4, "0"), status: "PAID", created: iso(env.now() - 2 * DAY), email: "pilot@example.com", firstName: "דנה", memberId: "m-1", tickets: [] }, over);
  env.wix.orders.push(o); return o;
}
const codeFrom = env => { const m = env.mails[env.mails.length - 1]; const c = /(\d{6})/.exec(m.subject); assert.ok(c, "אין קוד בנושא: " + m.subject); return c[1]; };
const regOk = (env, over) => {
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);
  return env.call({ action: "regFinish", email: "pilot@example.com", code: codeFrom(env), user: "dana.pilot", pass: "dana-pass-1234", ...over });
};
const HOUR = 3600000;
// מיישר את השעון המדומה ל-09:20 UTC (כ-12:20 בישראל): אמצע שעה ואמצע יום, כך שבדיקות שמונות לפי שעה/יום לא ייחתכו בגבול אקראי של השעון האמיתי. לקרוא לפני יצירת אסימונים (קידום עד 24 שעות)
function calm(env) {
  const day = 24 * HOUR, target = 9 * HOUR + 20 * 60000, off = env.now() % day;
  env.advance(off <= target ? target - off : day - off + target);
}
// כמו withWix, עם שעון מיושר (ראו calm)
function calmWix() {
  const env = makeEnv(); calm(env);
  const code = env.run("initialize"), r = env.call({ action: "bootstrap", code, user: "itzik", pass: PASS });
  assert.ok(r.ok, JSON.stringify(r)); env.props.WIX_API_KEY = "test-key";
  return { env, token: r.token };
}
const regAns = (env, email) => JSON.parse(JSON.stringify(env.call({ action: "regStart", email })));    // תשובת regStart כעותק פשוט להשוואת deepEqual
const setCfg = (env, k, v) => vm.runInContext("CFG." + k + " = " + JSON.stringify(v), env.sandbox);
const withWixInto = env => { env.props.WIX_API_KEY = "test-key"; return env; };    // מפעיל את מפתח Wix המדומה בסביבה קיימת
// הודעת "לא נמצא כרטיס" (regStart לכתובת בלי כרטיס זכאי ובלי חשבון) היא סוג מייל נפרד מקודי ההרשמה ומ"כבר קיים חשבון"; בדיקות שסופרות קודים מסננות אותה (ובדיקות ייעודיות בודקות אותה: "הודעת 'לא נמצא כרטיס'" בהמשך)
const NOTICKET_SUBJECT = "לא נמצא כרטיס ״בקשת אישורי טיסה״ על הכתובת הזו";
const isNotice = m => m.subject === NOTICKET_SUBJECT;
const notices = env => env.mails.filter(isNotice);
const nonNotice = env => env.mails.filter(m => !isNotice(m));

test("הרשמה: כרטיס ששולם → קוד למייל → שם משתמש וסיסמה שהמשתמש בוחר → כניסה; תוקף 12 חודשים מיום הרכישה", () => {
  const { env, token } = withWix(); const o = addOrder(env);
  const s = env.call({ action: "regStart", email: "Pilot@Example.com " });
  assert.ok(s.ok);
  assert.equal(env.mails.length, 1); assert.equal(env.mails[0].to, "pilot@example.com");
  assert.match(env.mails[0].subject, /קוד הרשמה לבקשות טיסה: \d{6}/);
  const r = env.call({ action: "regFinish", email: "pilot@example.com", code: codeFrom(env), user: "dana.pilot", pass: "dana-pass-1234" });
  assert.ok(r.ok && r.token && r.role === "user", JSON.stringify(r));
  const created = new Date(o.created); created.setUTCMonth(created.getUTCMonth() + 12);
  assert.equal(r.until, created.getTime());
  assert.ok(env.call({ action: "login", user: "dana.pilot", pass: "dana-pass-1234" }).ok);
  const u = JSON.parse(env.props["U:dana.pilot"]); assert.equal(u.email, "pilot@example.com"); assert.deepEqual(Array.from(u.orders), [o.orderNumber]);
  assert.ok(!JSON.stringify(env.props).includes("dana-pass-1234"));
  // המשתמש הרגיל לא מנהל, והמנהל רואה אימייל ותוקף
  assert.equal(env.call({ action: "listUsers", token: r.token }).error, "forbidden");
  const row = env.call({ action: "listUsers", token }).users.find(x => x.user === "dana.pilot");
  assert.equal(row.email, "pilot@example.com"); assert.equal(row.until, r.until); assert.equal(row.source, "ticket");
  // בקריאות ל-Wix נשלחים מפתח וזיהוי אתר, ורק האירוע הנכון; החשבונית נשלפת (לזיהוי קופון) והסינון לפי סטטוס נעשה בקוד, לא בשאילתה
  const c = env.wix.calls[0]; assert.equal(c.headers.Authorization, "test-key"); assert.equal(c.headers["wix-site-id"], "29dca6d8-08d4-4679-a6e5-c5f4f3317d90");
  assert.match(c.search, /eventId=fbcb2cc1-4dc7-4545-b9d5-08febf9f8153/); assert.match(c.search, /fieldset=INVOICE/); assert.doesNotMatch(c.search, /status=/);
});

test("הרשמה: בלי כרטיס ששולם בפועל — לא נשלח קוד, והתשובה זהה (אי אפשר לברר מי רכש)", () => {
  const { env } = withWix();
  const base = env.call({ action: "regStart", email: "nobody@example.com" });   // אין הזמנות כלל
  addOrder(env, { email: "free@example.com", status: "FREE" });   // חינם בלי קופון (כרטיס חינם מלכתחילה)
  addOrder(env, { email: "offline@example.com", status: "OFFLINE_PENDING" });
  addOrder(env, { email: "canceled@example.com", status: "CANCELED" });
  addOrder(env, { email: "pending@example.com", status: "PENDING" });
  addOrder(env, { email: "visitor@example.com", memberId: "" });                    // לא חבר רשום באתר
  addOrder(env, { email: "other@example.com", eventId: "00000000-0000-0000-0000-000000000000" });   // אירוע אחר
  addOrder(env, { email: "pilot@example.com.evil", status: "PAID" });                // התאמה חלקית
  const answers = ["free", "offline", "canceled", "pending", "visitor", "other", "pilot"].map(n => env.call({ action: "regStart", email: n + "@example.com" }));
  for (const a of answers) assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(base)));
  assert.equal(nonNotice(env).length, 0, "לא נשלח אף קוד (ולא 'כבר קיים חשבון')");
  assert.equal(notices(env).length, 8, "כל כתובת בלי כרטיס זכאי קיבלה רק את הודעת 'לא נמצא כרטיס' — אל הכתובת שהוקלדה בלבד");
});

// הזמנה שקופון הפך לחינם, בצורה שבה Wix מחזיר אותה (נבדק מול האירוע האמיתי): status=FREE, מחיר הכרטיס 0, ובחשבונית הנחת קופון בסכום מלא
const couponInvoice = (over) => ({ discount: { amount: { amount: "650.00", currency: "ILS", value: "650.00" }, afterDiscount: { amount: "0.00", currency: "ILS", value: "0.00" }, code: "TESTCODE", name: "TESTCODE", couponId: "c-1", discounts: [{ amount: { amount: "650.00", currency: "ILS", value: "650.00" }, coupon: { name: "TESTCODE", code: "TESTCODE", couponId: "c-1" } }], ...(over || {}) }, grandTotal: { amount: "0.00" } });

test("הרשמה: הזמנה שקופון הפך לחינם (status=FREE עם הנחת קופון) מתקבלת — נשלח קוד, נוצר חשבון, והכרטיס נרשם על החשבון", () => {
  const { env, token } = withWix();
  const o = addOrder(env, { status: "FREE", invoice: couponInvoice() });
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);
  assert.equal(nonNotice(env).length, 1, "נשלח קוד הרשמה");
  const r = env.call({ action: "regFinish", email: "pilot@example.com", code: codeFrom(env), user: "dana.pilot", pass: "dana-pass-1234" });
  assert.ok(r.ok, JSON.stringify(r)); assert.equal(r.org, false);
  const u = JSON.parse(env.props["U:dana.pilot"]); assert.deepEqual(Array.from(u.orders), [o.orderNumber]); assert.equal(u.source, "ticket");
  assert.ok(env.call({ action: "login", user: "dana.pilot", pass: "dana-pass-1234" }).ok);
  // המנהל רואה אותו ברשימה, והאבחון מסמן שההזמנה חינם בקופון
  assert.ok(env.call({ action: "listUsers", token }).users.some(x => x.user === "dana.pilot"));
  const chk = env.call({ action: "wixCheck", token, email: "pilot@example.com" });
  assert.equal(chk.orders.length, 1); assert.equal(chk.orders[0].coupon, true); assert.equal(chk.orders[0].used, true);
});

test("הרשמה: הזמנה חינם נדחית כשאין הנחת קופון אמיתית (בלי חשבונית, הנחה אפס, הנחה בלי קופון), כשהרוכש אינו חבר, או כשההזמנה מבוטלת — והתשובה זהה לבלי כרטיס", () => {
  const { env } = withWix();
  const base = env.call({ action: "regStart", email: "nobody@example.com" });
  const zero = couponInvoice(); zero.discount.amount = { amount: "0.00", value: "0.00" };
  const noCoupon = couponInvoice(); delete noCoupon.discount.code; delete noCoupon.discount.couponId; noCoupon.discount.discounts = [];
  addOrder(env, { email: "nofree1@example.com", status: "FREE" });                                      // בלי חשבונית
  addOrder(env, { email: "nofree2@example.com", status: "FREE", invoice: { discount: null } });           // בלי הנחה
  addOrder(env, { email: "nofree3@example.com", status: "FREE", invoice: zero });                         // הנחה בסכום אפס
  addOrder(env, { email: "nofree4@example.com", status: "FREE", invoice: noCoupon });                     // הנחה שאינה קופון
  addOrder(env, { email: "nofree5@example.com", status: "FREE", invoice: couponInvoice(), memberId: "" }); // הרוכש אינו חבר רשום
  addOrder(env, { email: "nofree6@example.com", status: "CANCELED", invoice: couponInvoice() });          // קופון על הזמנה מבוטלת
  addOrder(env, { email: "nofree7@example.com", status: "PENDING", invoice: couponInvoice() });
  for (const n of ["nofree1", "nofree2", "nofree3", "nofree4", "nofree5", "nofree6", "nofree7"]) assert.deepEqual(JSON.parse(JSON.stringify(env.call({ action: "regStart", email: n + "@example.com" }))), JSON.parse(JSON.stringify(base)), n);
  assert.equal(nonNotice(env).length, 0, "לא נשלח אף קוד");
});

test("הזמנה חינם בקופון: חידוש שנה הבאה באותו כרטיס-קופון חדש עובד, וביטול ההזמנה חוסם בבדיקה היומית", () => {
  const { env } = withWix();
  const o = addOrder(env, { status: "FREE", invoice: couponInvoice(), created: iso(env.now() - 2 * DAY) });
  assert.ok(regOk(env).ok);
  const u0 = JSON.parse(env.props["U:dana.pilot"]); assert.equal(u0.blocked, false);
  o.status = "CANCELED"; env.run("dailyCheck");
  const u1 = JSON.parse(env.props["U:dana.pilot"]); assert.equal(u1.blocked, true); assert.equal(u1.blockedWhy, "order_CANCELED");
});

test("הרשמה: הזמנה שנרשמה בשם מייל אחר/בכרטיס של משתתף אחר — מתאימים לפי המייל שבהזמנה או שבכרטיס, בשוויון מלא", () => {
  const { env } = withWix();
  addOrder(env, { email: "buyer@example.com", tickets: [{ guestDetails: { email: "holder@example.com" } }] });
  assert.ok(env.call({ action: "regStart", email: "holder@example.com" }).ok);
  assert.equal(nonNotice(env).length, 1, "בעל הכרטיס (לא הרוכש) זכאי");
  assert.ok(env.call({ action: "regStart", email: "holder@example.co" }).ok);
  assert.equal(nonNotice(env).length, 1, "מייל דומה אינו זכאי (לא נשלח לו קוד)");
});

test("הרשמה: קוד שגוי נספר ונחסם אחרי 5, קוד פג תוקף אחרי 15 דקות, ושם משתמש/סיסמה נבדקים בלי לשרוף את הקוד", () => {
  const { env } = withWix(); addOrder(env);
  env.call({ action: "regStart", email: "pilot@example.com" }); const code = codeFrom(env);
  assert.equal(env.call({ action: "regFinish", email: "pilot@example.com", code, user: "dana.pilot" }).error, "need_credentials");
  assert.equal(env.call({ action: "regFinish", email: "pilot@example.com", code, user: "dana.pilot", pass: "short" }).error, "weak_pass");
  assert.equal(env.call({ action: "regFinish", email: "pilot@example.com", code, user: "a/b", pass: "dana-pass-1234" }).error, "bad_user");
  assert.equal(env.call({ action: "regFinish", email: "pilot@example.com", code, user: "itzik", pass: "dana-pass-1234" }).error, "exists");
  for (let i = 0; i < 5; i++) assert.equal(env.call({ action: "regFinish", email: "pilot@example.com", code: "000000", user: "dana.pilot", pass: "dana-pass-1234" }).error, "bad_code");
  assert.equal(env.call({ action: "regFinish", email: "pilot@example.com", code, user: "dana.pilot", pass: "dana-pass-1234" }).error, "bad_code", "אחרי 5 כשלונות גם הקוד הנכון נדחה");
  env.call({ action: "regStart", email: "pilot@example.com" }); const c2 = codeFrom(env);
  env.advance(16 * 60000);
  assert.equal(env.call({ action: "regFinish", email: "pilot@example.com", code: c2, user: "dana.pilot", pass: "dana-pass-1234" }).error, "bad_code", "פג תוקף");
});

test("הרשמה: מייל \"כבר קיים חשבון\" לא טוען שהמנוי בתוקף כשהוא כבר פג", () => {
  const { env } = withWix(); addOrder(env); assert.ok(regOk(env).ok);
  const u = userRec(env, "dana.pilot"); u.until = env.now() - 40 * DAY; env.props["U:dana.pilot"] = JSON.stringify(u);   // מנוי שפג לפני 40 יום, ואין כרטיס חדש
  let before = env.mails.length; env.call({ action: "regStart", email: "pilot@example.com" });
  assert.equal(env.mails.length, before + 1); assert.match(env.mails[before].subject, /כבר קיים חשבון/); assert.match(env.mails[before].body, /dana\.pilot/);
  assert.ok(!/בתוך תוקף/.test(env.mails[before].body), "מנוי שפג אינו מתואר כ״בתוך תוקף״");
  // בקרה: מנוי בתוקף — המשפט נשאר
  env.advance(25 * HOUR); const u2 = userRec(env, "dana.pilot"); u2.until = env.now() + 20 * DAY; env.props["U:dana.pilot"] = JSON.stringify(u2);
  before = env.mails.length; env.call({ action: "regStart", email: "pilot@example.com" });
  assert.equal(env.mails.length, before + 1); assert.match(env.mails[before].body, /המנוי בתוך תוקף עד/);
});

test("הרשמה: כל הזמנה נצרכת פעם אחת — לא אפשר להירשם פעמיים עם אותו כרטיס (גם במייל שני)", () => {
  const { env } = withWix(); addOrder(env, { tickets: [{ guestDetails: { email: "friend@example.com" } }] });
  assert.ok(regOk(env).ok);
  env.call({ action: "regStart", email: "friend@example.com" });                    // אותה הזמנה, משתתף אחר
  assert.equal(env.mails.filter(m => /קוד/.test(m.subject)).length, 1, "ההזמנה כבר נוצלה — אין קוד נוסף");
  // מייל שכבר רשום ללא כרטיס חדש: מקבל תזכורת שם משתמש (לא קוד)
  const before = env.mails.length; env.call({ action: "regStart", email: "pilot@example.com" });
  assert.equal(env.mails.length, before + 1); assert.match(env.mails[before].subject, /כבר קיים חשבון/); assert.match(env.mails[before].body, /dana\.pilot/);
});

test("כרטיס ישן מ-12 חודשים — אי אפשר להירשם איתו (ticket_expired)", () => {
  const { env } = withWix(); addOrder(env, { created: iso(env.now() - 400 * DAY) });
  env.call({ action: "regStart", email: "pilot@example.com" });
  assert.equal(env.call({ action: "regFinish", email: "pilot@example.com", code: codeFrom(env), user: "dana.pilot", pass: "dana-pass-1234" }).error, "ticket_expired");
  assert.equal(env.props["U:dana.pilot"], undefined);
});

test("בלי מפתח Wix או כש-Wix נופל: נכשל סגור, בלי קוד ובלי חשבון", () => {
  const a = bootstrapped(); addOrder(a.env);
  assert.equal(a.env.call({ action: "regStart", email: "pilot@example.com" }).error, "not_configured");
  const { env } = withWix(); addOrder(env);
  env.fail.wix = 500;
  assert.equal(env.call({ action: "regStart", email: "pilot@example.com" }).error, "wix_down");
  env.fail.wix = 401;
  assert.equal(env.call({ action: "regStart", email: "pilot@example.com" }).error, "wix_down");
  assert.equal(env.mails.length, 0);
  assert.equal(env.call({ action: "regStart", email: "not-an-email" }).error, "bad_email");
});

// עודכן לדרישת ההשקה (n=1/13): המכסה הכללית של 60 בקשות בשעה נעלה את ההרשמה לכולם (60 כתובות זבל חסמו מטיס אמיתי, ו-100 מטיסים לגיטימיים — 40 מהם) והוחלפה בשערים כלליים
// שאינם צורכים את תקציב המיילים (ראו "השקה" בהמשך). נשארה המכסה לכתובת — והיא נספרת בכל בקשה תקינה, בלי קשר לכרטיס: ספירה רק של מיילים שנשלחו הייתה מגלה בעלי כרטיס.
test("הרשמה: מכסה לכתובת (5 בשעה) נספרת בכל בקשה תקינה — עם כרטיס ובלי — ומתאפסת בשעה הבאה; הסדרה זהה", () => {
  const { env } = withWix(); calm(env); addOrder(env, { email: "holder@example.com" });
  const seq = email => Array.from({ length: 7 }, () => regAns(env, email));
  const holder = seq("holder@example.com"), none = seq("nobody@example.com");
  assert.deepEqual(holder, none, "אין הבדל בין כתובת עם כרטיס לכתובת בלי");
  assert.deepEqual(holder.map(x => x.error || "ok"), ["ok", "ok", "ok", "ok", "ok", "rate", "rate"]);
  assert.equal(holder[5].scope, undefined, "מגבלה אישית של הכתובת, לא כללית");
  assert.equal(nonNotice(env).length, 5, "5 קודים לבעל הכרטיס; לכתובת בלי כרטיס לא נשלח קוד");
  assert.equal(notices(env).length, 1, "ולכתובת בלי כרטיס הודעת 'לא נמצא כרטיס' אחת בלבד (פעם ב-24 שעות לכתובת)");
  env.advance(61 * 60000);
  assert.ok(regAns(env, "holder@example.com").ok);
  assert.ok(regAns(env, "nobody@example.com").ok);
});

test("תוקף: אחרי תאריך הסיום אי אפשר להתחבר, והאסימון הקיים נפסל; מנהל ומשתמשים ידניים — ללא הגבלה", () => {
  const { env, token } = withWix(); addOrder(env);
  const r = regOk(env);
  assert.ok(env.call({ action: "me", token: r.token }).ok);
  assert.equal(env.call({ action: "me", token: r.token }).until, r.until);
  const rec = JSON.parse(env.props["U:dana.pilot"]); rec.until = env.now() + 3600000; env.props["U:dana.pilot"] = JSON.stringify(rec);   // שעה לפני הסיום, בתוך חיי האסימון (8 שעות)
  assert.ok(env.call({ action: "me", token: r.token }).ok);
  env.advance(2 * 3600000);
  const lg = env.call({ action: "login", user: "dana.pilot", pass: "dana-pass-1234" });
  assert.equal(lg.error, "sub_expired"); assert.match(lg.renewUrl, /icd\.org\.il\/events-1\//);
  assert.equal(env.call({ action: "me", token: r.token }).error, "sub_expired");
  assert.equal(env.call({ action: "saveBegin", token: r.token, folderName: "x", rid: newRid() }).error, "sub_expired");
  assert.equal(env.call({ action: "login", user: "dana.pilot", pass: "wrong-wrong-12" }).error, "bad_login", "סיסמה שגויה לא מגלה תפוגה");
  const adm = env.call({ action: "login", user: "itzik", pass: PASS }); assert.ok(adm.ok && adm.until === null);
});

test("חידוש: כרטיס חדש מאריך מהמאוחר מבין סוף התקופה ויום הרכישה; כרטיס שנוצל לא; התזכורות מתאפסות", () => {
  const { env } = withWix(); const o1 = addOrder(env, { created: iso(env.now() - 340 * DAY) });
  const r = regOk(env), end1 = r.until;
  env.advance(end1 - env.now() - 11 * DAY);                      // 11 ימים לפני הסיום
  const o2 = addOrder(env, { created: iso(env.now() - DAY) });   // חידוש מוקדם
  env.call({ action: "regStart", email: "pilot@example.com" });
  const fin = env.call({ action: "regFinish", email: "pilot@example.com", code: codeFrom(env) });
  assert.ok(fin.ok && fin.renewed, JSON.stringify(fin));
  const e = new Date(end1); e.setUTCMonth(e.getUTCMonth() + 12);
  assert.equal(fin.until, e.getTime(), "מתווסף לסוף התקופה הנוכחית — לא מפסידים ימים");
  assert.ok(env.call({ action: "login", user: "dana.pilot", pass: "dana-pass-1234" }).ok);
  assert.deepEqual(Array.from(JSON.parse(env.props["U:dana.pilot"]).orders), [o1.orderNumber, o2.orderNumber]);
  // אין כרטיס חדש → אין קוד חידוש
  const n = env.mails.length; env.call({ action: "regStart", email: "pilot@example.com" });
  assert.match(env.mails[n].subject, /כבר קיים חשבון/);
});

test("חידוש אחרי שהמנוי כבר פג: מתחיל מיום הרכישה החדשה", () => {
  const { env } = withWix(); addOrder(env, { created: iso(env.now() - 300 * DAY) });
  const r = regOk(env);
  env.advance(r.until - env.now() + 10 * DAY);                   // פג לפני 10 ימים
  const o2 = addOrder(env, { created: iso(env.now() - 1000) });
  env.call({ action: "regStart", email: "pilot@example.com" });
  const fin = env.call({ action: "regFinish", email: "pilot@example.com", code: codeFrom(env) });
  const e = new Date(Date.parse(o2.created)); e.setUTCMonth(e.getUTCMonth() + 12);
  assert.equal(fin.until, e.getTime());
  assert.ok(env.call({ action: "login", user: "dana.pilot", pass: "dana-pass-1234" }).ok);
});

test("תזכורות: חודש לפני (פעם אחת), 3 ימים לפני (פעם אחת), בלי כפילויות, עם קישור חידוש ושם המשתמש", () => {
  const { env } = withWix(); addOrder(env, { created: iso(env.now() - 300 * DAY) });
  const r = regOk(env), end = r.until, mailsBefore = () => env.mails.filter(m => /המנוי שלך לבקשות טיסה/.test(m.subject));
  assert.equal(env.run("dailyCheck").reminded, 0, "רחוק מהסיום — אין תזכורת");
  env.advance(end - env.now() - 29 * DAY);                       // 29 ימים לפני
  assert.equal(env.run("dailyCheck").reminded, 1);
  let ms = mailsBefore(); assert.equal(ms.length, 1);
  assert.match(ms[0].subject, /מסתיים בעוד כחודש/); assert.equal(ms[0].to, "pilot@example.com");
  assert.match(ms[0].body, /dana\.pilot/); assert.match(ms[0].body, /https:\/\/www\.icd\.org\.il\/events-1\/bqst-yswry-tysh/); assert.match(ms[0].body, /שלום דנה/);
  assert.equal(env.run("dailyCheck").reminded, 0, "אותה תזכורת לא נשלחת פעמיים");
  env.advance(25 * DAY);                                         // 4 ימים לפני: עדיין לא
  assert.equal(env.run("dailyCheck").reminded, 0);
  env.advance(DAY);                                              // 3 ימים לפני
  assert.equal(env.run("dailyCheck").reminded, 1);
  ms = mailsBefore(); assert.equal(ms.length, 2); assert.match(ms[1].subject, /תזכורת: .*מסתיים בעוד 3 ימים/); assert.match(ms[1].body, /bqst-yswry-tysh/);
  assert.equal(env.run("dailyCheck").reminded, 0);
  env.advance(5 * DAY);                                          // אחרי הסיום: הודעת "הסתיים" פעם אחת (המנוי עצמו נבדק בבדיקה הייעודית), ולא שוב
  assert.equal(env.run("dailyCheck").reminded, 1); assert.match(env.mails[env.mails.length - 1].subject, /הסתיימה/);
  assert.equal(env.run("dailyCheck").reminded, 0);
});

test("תזכורות: אם הבדיקה הראשונה כבר בתוך 3 הימים — נשלח מייל אחד בלבד (לא שניים); חידוש מאפס את התזכורות", () => {
  const { env } = withWix(); addOrder(env, { created: iso(env.now() - 340 * DAY) });
  const r = regOk(env);
  env.advance(r.until - env.now() - 2 * DAY);
  assert.equal(env.run("dailyCheck").reminded, 1); assert.equal(env.run("dailyCheck").reminded, 0);
  assert.equal(env.mails.filter(m => /המנוי שלך/.test(m.subject)).length, 1);
  addOrder(env, { created: iso(env.now()) });
  env.call({ action: "regStart", email: "pilot@example.com" });
  assert.ok(env.call({ action: "regFinish", email: "pilot@example.com", code: codeFrom(env) }).renewed);
  assert.deepEqual(JSON.parse(JSON.stringify(JSON.parse(env.props["U:dana.pilot"]).reminded)), {});
});

test("בדיקה יומית: הזמנה שבוטלה/הוחזרה — החשבון נחסם והאסימון נפסל; תקלת Wix לא חוסמת אף אחד; מנהל ידני לא נבדק", () => {
  const { env, token } = withWix(); const o = addOrder(env); const r = regOk(env);
  env.fail.wix = 503;
  assert.equal(env.run("dailyCheck").blocked, 0); assert.ok(env.call({ action: "me", token: r.token }).ok);
  env.fail.wix = 0;
  assert.equal(env.run("dailyCheck").blocked, 0, "הזמנה עדיין שולמה");
  o.status = "CANCELED";
  const st = env.run("dailyCheck"); assert.equal(st.blocked, 1);
  assert.equal(env.call({ action: "me", token: r.token }).error, "blocked");
  assert.equal(env.call({ action: "login", user: "dana.pilot", pass: "dana-pass-1234" }).error, "blocked");
  assert.equal(env.call({ action: "listUsers", token }).users.find(x => x.user === "dana.pilot").blockedWhy, "order_CANCELED");
  // המנהל יכול לשחרר (חסימה/ביטול חסימה קיימים)
  assert.ok(env.call({ action: "setBlocked", token, target: "dana.pilot", blocked: false }).ok);
});

test("טריגר יומי: installTrigger יוצר טריגר אחד ל-dailyCheck ב-08:00 שעון ישראל, וגם בהרצה חוזרת", () => {
  const { env } = withWix();
  env.run("installTrigger"); env.run("installTrigger");
  assert.equal(env.triggers.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(env.triggers[0].spec)), { days: 1, hour: 8, tz: "Asia/Jerusalem" });
  assert.equal(env.triggers[0].getHandlerFunction(), "dailyCheck");
});

test("מנהל: שינוי תאריך סיום, הסרת הגבלה, משתמש ידני עם תוקף, אבחון Wix; משתמש רגיל לא; מחיקת משתמש משחררת את הכרטיס", () => {
  const { env, token } = withWix(); addOrder(env); const r = regOk(env);
  assert.equal(env.call({ action: "setExpiry", token: r.token, target: "dana.pilot", until: "2030-01-01" }).error, "forbidden");
  assert.equal(env.call({ action: "setExpiry", token, target: "dana.pilot", until: "31/12/2030" }).error, "bad_date");
  assert.ok(env.call({ action: "setExpiry", token, target: "dana.pilot", until: "2030-01-01" }).ok);
  assert.ok(env.call({ action: "listUsers", token }).users.find(x => x.user === "dana.pilot").until > Date.parse("2030-01-01T00:00:00Z"));
  assert.ok(env.call({ action: "setExpiry", token, target: "dana.pilot", until: "" }).ok);
  assert.equal(env.call({ action: "listUsers", token }).users.find(x => x.user === "dana.pilot").until, null);
  assert.ok(env.call({ action: "addUser", token, newUser: "tmp.user", newPass: "tmp-pass-12345", until: "2000-01-01" }).ok);
  assert.equal(env.call({ action: "login", user: "tmp.user", pass: "tmp-pass-12345" }).error, "sub_expired");
  const chk = env.call({ action: "wixCheck", token, email: "pilot@example.com" });
  assert.ok(chk.ok && chk.orders.length === 1 && chk.orders[0].used && chk.orders[0].by === "dana.pilot" && chk.account === "dana.pilot");
  assert.equal(env.call({ action: "wixCheck", token: r.token, email: "pilot@example.com" }).error, "forbidden");
  assert.ok(env.call({ action: "deleteUser", token, target: "dana.pilot" }).ok);
  assert.equal(env.call({ action: "wixCheck", token, email: "pilot@example.com" }).orders[0].eligible, true, "הכרטיס משתחרר");
  assert.ok(regOk(env, { user: "dana.second" }).ok, "אפשר להירשם מחדש עם אותו כרטיס");
});

test("אבחון Wix מציג למה כרטיס לא זכאי (הרוכש אינו חבר רשום)", () => {
  const { env, token } = withWix(); addOrder(env, { memberId: "" });
  const chk = env.call({ action: "wixCheck", token, email: "pilot@example.com" });
  assert.equal(chk.requireMember, true); assert.equal(chk.orders[0].member, false); assert.equal(chk.orders[0].eligible, false);
});

/* ===== תיקוני סקירה עצמאית: כשל כתיבה ליומן, קריסה אחרי שליחה, בעלות על saveFile, גיזום, נעילה ===== */
const readLogRaw = env => JSON.parse(env.folders.ROOT.files.find(f => f.name === "_יומן בקשות.json").bytes.toString());

test("כשל בכתיבת רשומת 'השליחה התחילה' ליומן — המייל לא יוצא (נכשל סגור)", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  const b = savedRequest(env, token);
  env.fail.logWrite = true;
  const r = env.call(sendBody(env, token, b.folderId));
  assert.equal(r.ok, false); assert.equal(r.error, "server");
  assert.equal(env.mails.length, 0, "לא נשלח מייל כשאי אפשר לתעד");
  env.fail.logWrite = false;
  assert.ok(env.call(sendBody(env, token, b.folderId)).ok, "אחרי שהיומן חזר — נשלח כרגיל");
});

test("קריסה אחרי יציאת המייל (כתיבת הסיום ליומן נכשלת): התשובה 'נשלח', הרשומה נשארת 'sending' וממשיכה לחסום שליחה חוזרת", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  const b = savedRequest(env, token);
  env.hooks.beforeMail = () => { env.fail.logWrite = true; };            // המייל יוצא, ואז כתיבת הסיום נכשלת
  const r = env.call(sendBody(env, token, b.folderId));
  env.hooks.beforeMail = null; env.fail.logWrite = false;
  assert.ok(r.ok, JSON.stringify(r)); assert.equal(env.mails.length, 1);
  assert.deepEqual(readLogRaw(env)[0].sent.map(x => x.st), ["sending"]);
  assert.equal(env.call(sendBody(env, token, b.folderId)).error, "already_sent");
  assert.equal(env.mails.length, 1);
  assert.equal(env.call({ action: "listUsers", token }).users.find(u => u.user === "itzik").sent, 1, "נספרת כשליחה חיה");
});

test("יומן שאינו מערך (JSON תקין אבל לא רשימה) נכשל סגור ולא נדרס; קובץ ריק נחשב יומן ריק", () => {
  const { env, token } = bootstrapped();
  const b = savedRequest(env, token);
  const f = env.folders.ROOT.files.find(x => x.name === "_יומן בקשות.json");
  f.bytes = Buffer.from('{"not":"an array"}');
  assert.equal(env.call(sendBody(env, token, b.folderId)).error, "server");
  assert.equal(f.bytes.toString(), '{"not":"an array"}');
  f.bytes = Buffer.from("   ");
  assert.equal(env.call({ action: "listRequests", token }).requests.length, 0);
});

test("השרת עסוק (נעילת הסקריפט): doPost מחזיר busy ולא מבצע פעולה", () => {
  const { env, token } = bootstrapped();
  env.fail.lockBusy = true;
  assert.equal(env.call({ action: "me", token }).error, "busy");
  env.fail.lockBusy = false;
  assert.ok(env.call({ action: "me", token }).ok);
});

test("expectMode בכיוון ההפוך: השרת במצב בדיקה והלקוח מצפה ל'חי' — לא נשלח", () => {
  const { env, token } = bootstrapped();
  const b = savedRequest(env, token);
  const r = env.call({ action: "sendRequest", token, folderId: b.folderId, subject: "נ", body: "ג", expectMode: "live" });
  assert.equal(r.error, "mode_changed"); assert.equal(r.mailMode, "test"); assert.equal(env.mails.length, 0);
});

test("מנהל שהוקם ב-bootstrap מקבל tv לפי זמן יצירה (לא קבוע) — כמו משתמש שנוסף", () => {
  const { env } = bootstrapped();
  assert.ok(Number(JSON.parse(env.props["U:itzik"]).tv) > 1e12);
});

test("גיזום היומן: רשומה חדשה נשמרת גם כשהיומן מלא ברשומות עם שליחה חיה, וניתנת לשליחה", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  vm.runInContext("CFG.LOG_MAX = 2", env.sandbox);
  for (const n of ["א — 01.11.2026", "ב — 02.11.2026"]) assert.ok(env.call(sendBody(env, token, savedRequest(env, token, n).folderId)).ok);
  const third = savedRequest(env, token, "ג — 03.11.2026");
  assert.equal(readLogRaw(env).length, 3, "היומן גדל מעבר ל-LOG_MAX במקום למחוק שליחה חיה או את הרשומה החדשה");
  assert.ok(readLogRaw(env).some(x => x.id === third.folderId));
  assert.ok(env.call(sendBody(env, token, third.folderId)).ok);
});

test("saveFile: רק לבקשה שביומן, רק לבעלים או מנהל, לא לבקשה שנשלחה חי; כתיבה לבקשה 'מוכנה' מבטלת את הסימון עד saveEnd", () => {
  const { env, token } = bootstrapped();
  env.call({ action: "addUser", token, newUser: "dave", newPass: "dave-pass-123" });
  const dave = env.call({ action: "login", user: "dave", pass: "dave-pass-123" });
  const mine = savedRequest(env, token, "של המנהל — 04.11.2026");
  const put = (tok, folderId, name = "תוספת.png") => env.call({ action: "saveFile", token: tok, folderId, name, mime: "image/png", b64: b64("x") });
  assert.equal(put(dave.token, mine.folderId).error, "forbidden");
  env.folders.R2 = { id: "R2", name: "ידנית", parent: "ROOT", files: [] };
  assert.equal(put(token, "R2").error, "bad_folder", "תיקייה שאינה ביומן");
  // כתיבה לבקשה מוכנה מבטלת 'מוכנה'
  assert.equal(env.call(sendBody(env, token, mine.folderId)).ok, true);
  assert.ok(put(token, mine.folderId).ok);
  assert.equal(env.call(sendBody(env, token, mine.folderId)).error, "not_ready");
  assert.ok(env.call({ action: "saveEnd", decl: DECL, token, folderId: mine.folderId, ready: true }).ready);
  // אחרי שליחה חיה — נעולה
  goLive(env, token);
  const live = savedRequest(env, token, "חי — 05.11.2026");
  assert.ok(env.call(sendBody(env, token, live.folderId)).ok);
  assert.equal(put(token, live.folderId).error, "already_sent");
  // מנהל רשאי לכתוב לבקשה של אחר (שלא נשלחה)
  const his = savedRequest(env, dave.token, "של דייב — 06.11.2026");
  assert.ok(put(token, his.folderId).ok);
});

/* ===== עצמאות המבקש: נמענים לפי המבקש (לא לפי הבעלים), יעד office/self, עותק סמוי למנהל, הגבלת קצב לכל משתמש ===== */
const OFFICE = ["notamoffice@iaa.gov.il", "nofm@iaa.gov.il"], OWNER = "owner@icd.test";
// מטיס עצמאי: נרשם בכרטיס Wix + קוד במייל (כמו בפועל); הכתובת שלו נשמרת רק כך. מנקה את מייל הקוד מ-env.mails
function pilotUser(env, email = "pilot@example.com", user = "dana.pilot") {
  addOrder(env, { email });
  assert.ok(env.call({ action: "regStart", email }).ok);
  const r = env.call({ action: "regFinish", email, code: codeFrom(env), user, pass: "dana-pass-1234" });
  assert.ok(r.ok, JSON.stringify(r));
  env.mails.length = 0;
  return r;
}
const sendTo = (env, token, folderId, extra) => env.call({ action: "sendRequest", expectMode: modeOf(env), token, folderId, subject: "בקשה — נושא", body: "גוף", ...extra });
const rcpts = v => (v === undefined || v === "" ? [] : String(v).split(","));   // רשימת נמענים כפי שנמסרה ל-MailApp
const SELF_PREFIX = "[עותק לעצמי — לא נשלח למשרד נוטאם] ", TEST_PREFIX = "[בדיקה — לא נשלח למשרד נוטאם] ";
const SENDER_SUFFIX = " — דרך מערכת בקשות הטיסה", ORG_NAME = "הארגון הישראלי לרחפנים - ICD", FEATURES = ["sendTarget", "orgSplit", "advView", "myRequests", "recheck", "mailSkipsCoord", "clientLog"];

for (const [mode, target, want] of [
  ["test", "office", { to: ["pilot@example.com"], cc: [], prefix: TEST_PREFIX }],
  ["test", "self", { to: ["pilot@example.com"], cc: [], prefix: SELF_PREFIX }],
  ["live", "office", { to: OFFICE, cc: ["pilot@example.com"], prefix: "" }],
  ["live", "self", { to: ["pilot@example.com"], cc: [], prefix: SELF_PREFIX }],
]) {
  test(`נמענים — מטיס עצמאי, מצב ${mode} × יעד ${target}: to/cc/bcc/replyTo/נושא לפי המבקש (המטיס), כתובת הארגון רק בעותק סמוי`, () => {
    const { env, token } = withWix(); if (mode === "live") goLive(env, token);
    const pilot = pilotUser(env);
    const b = savedRequest(env, pilot.token, "אתר מטיס — 01.12.2026");
    const r = sendTo(env, pilot.token, b.folderId, { target });
    assert.ok(r.ok, JSON.stringify(r));
    assert.equal(env.mails.length, 1);
    const m = env.mails[0];
    assert.deepEqual(rcpts(m.to), want.to, "to");
    assert.deepEqual(rcpts(m.cc), want.cc, "cc");
    assert.deepEqual(rcpts(m.bcc), [ORG], "הארגון מקבל עותק סמוי ממטיס עצמאי");
    assert.equal(m.replyTo, "pilot@example.com", "תשובות חוזרות למבקש ולא לארגון");
    assert.equal(m.name, "דנה" + SENDER_SUFFIX, "שם השולח = displayName של המטיס (מ-Wix) + הסיומת הקבועה, לא שם הארגון");
    assert.equal(m.subject, want.prefix + "בקשה — נושא");
    assert.equal(m.attachments.length, 4);
    // כתובת הארגון לעולם לא ב-to/cc של מטיס ולא מוחזרת לו; כתובת הבעלים (Session) לא משמשת בכלל כשיש ADMIN_COPY_TO
    assert.ok(![...rcpts(m.to), ...rcpts(m.cc)].includes(ORG));
    assert.ok(!JSON.stringify(m).includes(OWNER));
    assert.equal(r.target, target); assert.equal(r.mode, mode); assert.equal(r.adminCopy, true);
    assert.deepEqual(r.to, want.to); assert.deepEqual(r.cc, want.cc);
    assert.ok(!JSON.stringify(r).includes(ORG) && !JSON.stringify(r).includes(OWNER), "כתובת הארגון לא נחשפת למטיס: " + JSON.stringify(r));
    assert.ok(r.sentAt > 0 && r.files.length === 4);
  });
}

test("המבקש הוא כתובת הארגון (מנהל בלי כתובת, או מטיס שנרשם עם כתובת הארגון): אין כפילות כתובות בשום צירוף", () => {
  const { env, token } = withWix();
  const owner = pilotUser(env, "Office@ICD.org.il", "owner.pilot");   // נרשם עם כתובת הארגון (באותיות אחרות) — הכתובת נשמרת מנורמלת
  const cases = [["admin", token], ["org-address-as-pilot", owner.token]];
  for (const [who, tok] of cases) for (const mode of ["test", "live"]) for (const target of ["office", "self"]) {
    if (mode === "live") goLive(env, token); else env.call({ action: "setMailMode", token, mode: "test" });
    const b = savedRequest(env, tok, who + " " + mode + " " + target + " — 02.12.2026");
    const before = env.mails.length;
    const r = sendTo(env, tok, b.folderId, { target });
    assert.ok(r.ok, JSON.stringify(r));
    const m = env.mails[before], all = [...rcpts(m.to), ...rcpts(m.cc), ...rcpts(m.bcc)].map(x => x.toLowerCase());
    assert.equal(new Set(all).size, all.length, who + " " + mode + " " + target + ": כתובת כפולה " + all.join(","));
    assert.ok(all.includes(ORG), "הארגון מקבל עותק (ב-to/cc כשהוא המבקש)");
    assert.equal(m.bcc, undefined, "הארגון כבר ב-to/cc");
    assert.equal(m.replyTo.toLowerCase(), ORG);
    if (mode === "live" && target === "office") { assert.deepEqual(rcpts(m.to), OFFICE); assert.deepEqual(rcpts(m.cc).map(x => x.toLowerCase()), [ORG]); }
    else assert.deepEqual(rcpts(m.to).map(x => x.toLowerCase()), [ORG]);
  }
});

test("כתובת המבקש גם אחד מנמעני משרד נוטאם — לא נשלח פעמיים לאותה כתובת (נרמול אותיות)", () => {
  const { env, token } = withWix(); goLive(env, token);
  const odd = pilotUser(env, "NOFM@iaa.gov.il", "odd.pilot");
  const r = sendTo(env, odd.token, savedRequest(env, odd.token, "כפילות — 03.12.2026").folderId);
  assert.ok(r.ok, JSON.stringify(r));
  const m = env.mails[0];
  assert.deepEqual(rcpts(m.to), OFFICE); assert.equal(m.cc, undefined);
  assert.deepEqual(rcpts(m.bcc), [ORG]); assert.equal(m.replyTo, "nofm@iaa.gov.il");
});

test("משתמש בלי כתובת שמורה (נוצר ידנית, ארגוני) נופל לכתובת הארגון; copyTo/email/org/features בכל תשובת כניסה", () => {
  const { env, token } = bootstrapped();
  env.call({ action: "addUser", token, newUser: "dave", newPass: "dave-pass-123" });
  const dave = env.call({ action: "login", user: "dave", pass: "dave-pass-123" });
  assert.equal(dave.email, ""); assert.equal(dave.copyTo, ORG); assert.equal(dave.copyToIsOwner, true); assert.equal(dave.org, true); assert.equal(dave.adv, true, "ארגוני בלי הכרעה: תצוגה מתקדמת"); assert.deepEqual(dave.features, FEATURES);
  const b = savedRequest(env, dave.token, "דייב — 04.12.2026");
  assert.ok(sendTo(env, dave.token, b.folderId, { target: "self" }).ok);
  assert.equal(env.mails[0].to, ORG); assert.equal(env.mails[0].replyTo, ORG); assert.equal(env.mails[0].bcc, undefined);
  // מנהל: אותו דבר
  const adm = env.call({ action: "me", token });
  assert.equal(adm.email, ""); assert.equal(adm.copyTo, ORG); assert.equal(adm.copyToIsOwner, true); assert.equal(adm.org, true); assert.equal(adm.adv, true); assert.deepEqual(adm.features, FEATURES);
});

test("תשובות login/me/changePassword/regFinish/listUsers/setMailMode מחזירות email, copyTo, copyToIsOwner, org, adv ו-features (מטיס עם כתובת; מנהל = ארגוני)", () => {
  const { env, token } = withWix();
  const reg = pilotUser(env);
  const check = (r, what) => {
    assert.ok(r.ok, what + " " + JSON.stringify(r));
    assert.equal(r.email, "pilot@example.com", what); assert.equal(r.copyTo, "pilot@example.com", what);
    assert.equal(r.copyToIsOwner, false, what); assert.equal(r.org, false, what); assert.equal(r.adv, false, what + ": מטיס עצמאי בלי הכרעה — בלי תצוגה מתקדמת"); assert.deepEqual(r.features, FEATURES, what);
    assert.ok(!JSON.stringify(r).includes(OWNER) && !JSON.stringify(r).includes(ORG), what + ": הבעלים וכתובת הארגון לא נחשפים");
  };
  check(reg, "regFinish");
  const lg = env.call({ action: "login", user: "dana.pilot", pass: "dana-pass-1234" }); check(lg, "login");
  check(env.call({ action: "me", token: lg.token }), "me");
  const cp = env.call({ action: "changePassword", token: lg.token, oldPass: "dana-pass-1234", newPass: "dana-new-pass-5678" }); check(cp, "changePassword");
  // תשובות מנהל (listUsers / setMailMode) נושאות את פרטי המנהל עצמו
  const lu = env.call({ action: "listUsers", token }), sm = env.call({ action: "setMailMode", token, mode: "live" });
  for (const r of [lu, sm]) { assert.equal(r.email, ""); assert.equal(r.copyTo, ORG); assert.equal(r.copyToIsOwner, true); assert.equal(r.org, true); assert.equal(r.adv, true); assert.deepEqual(r.features, FEATURES); }
  // וגם בשגיאת mode_changed (תשובה שמחזירה mailMode)
  const b = savedRequest(env, cp.token, "מוד — 05.12.2026");
  const mc = env.call({ action: "sendRequest", token: cp.token, folderId: b.folderId, subject: "נ", body: "ג", expectMode: "test" });
  assert.equal(mc.error, "mode_changed"); assert.equal(mc.mailMode, "live"); assert.deepEqual(mc.features, FEATURES); assert.equal(mc.org, false); assert.equal(mc.adv, false);
  assert.ok(!JSON.stringify(mc).includes(ORG));
});

test("אין שום קלט שקובע נמען: to/cc/bcc/replyTo/email/requester/recipients/copyTo בבקשה מתעלמים, בכל יעד ומצב", () => {
  const { env, token } = withWix(); const pilot = pilotUser(env);
  const evil = "evil@example.com";
  for (const mode of ["test", "live"]) for (const target of ["office", "self"]) {
    if (mode === "live") goLive(env, token);
    const b = savedRequest(env, pilot.token, "הזרקה " + mode + target + " — 06.12.2026");
    const r = sendTo(env, pilot.token, b.folderId, { target, to: evil, cc: evil, bcc: evil, replyTo: evil, email: evil, requester: evil, copyTo: evil, recipients: [evil], from: evil, name: evil });
    assert.ok(r.ok, JSON.stringify(r));
  }
  assert.equal(env.mails.length, 4);
  assert.ok(!/evil@example/.test(JSON.stringify(env.mails)), "אף שדה של המייל לא כולל כתובת שהלקוח שלח");
  // גם נושא עם כתובת/כותרת מוזרקת לא מייצר נמען: הנושא שורה אחת, בלי תווי בקרה
  const b2 = savedRequest(env, pilot.token, "נושא — 07.12.2026");
  sendTo(env, pilot.token, b2.folderId, { target: "self", subject: "נושא\r\nBcc: " + evil + "\nTo: " + evil });
  const last = env.mails[env.mails.length - 1];
  assert.ok(!/[\r\n]/.test(last.subject)); assert.equal(last.bcc, ORG); assert.equal(last.to, "pilot@example.com");
});

test("כתובת שמורה פגומה (פסיק/כמה כתובות) לא הופכת לכמה נמענים: נפילה לכתובת הארגון (בלי חשיפה למטיס); והרשמה עם כתובת כזו נדחית", () => {
  const { env, token } = withWix(); const pilot = pilotUser(env);
  const rec = JSON.parse(env.props["U:dana.pilot"]); rec.email = "a@example.com,victim@example.com"; env.props["U:dana.pilot"] = JSON.stringify(rec);
  const lg = env.call({ action: "login", user: "dana.pilot", pass: "dana-pass-1234" });
  assert.equal(lg.email, ""); assert.equal(lg.copyTo, "", "מטיס עצמאי בלי כתובת תקפה: כתובת הארגון לא מוחזרת לו"); assert.equal(lg.copyToIsOwner, false); assert.equal(lg.org, false);
  const r = sendTo(env, lg.token, savedRequest(env, lg.token, "פגום — 08.12.2026").folderId, { target: "self" });
  assert.ok(r.ok); assert.ok(!/victim|a@example/.test(JSON.stringify(env.mails[0])));
  assert.equal(env.mails[0].to, ORG); assert.equal(env.mails[0].replyTo, ORG); assert.equal(env.mails[0].bcc, undefined);
  assert.deepEqual([r.to, r.cc], [[], []], "התשובה למטיס לא כוללת את כתובת הארגון"); assert.ok(!JSON.stringify(r).includes(ORG));
  for (const bad of ["a,b@example.com", "a@example.com,b@example.com", "a;b@example.com", "<a@example.com>", "a b@example.com", '"a"@example.com', "a@b@example.com"])
    assert.equal(env.call({ action: "regStart", email: bad }).error, "bad_email", bad);
  assert.equal(env.call({ action: "wixCheck", token, email: "a,b@example.com" }).error, "bad_email");
});

test("target לא תקין נדחה (bad_target) בלי מייל ובלי רשומת יומן; חסר = office (שרת ישן/לקוח ישן)", () => {
  const { env, token } = bootstrapped();
  const b = savedRequest(env, token);
  for (const bad of ["", null, "OFFICE", "Self", "both", "owner", "x@y.com", 1, 0, true, false, ["self"], { a: 1 }]) {
    const r = sendTo(env, token, b.folderId, { target: bad });
    assert.equal(r.error, "bad_target", JSON.stringify(bad));
  }
  assert.equal(env.mails.length, 0);
  assert.equal(readLogRaw(env)[0].sent.length, 0, "לא נרשמה שליחה");
  const dflt = sendTo(env, token, b.folderId);
  assert.ok(dflt.ok && dflt.target === "office", JSON.stringify(dflt));
  // bad_target נבדק לפני expectMode ולפני כל גישה לתיקייה
  assert.equal(env.call({ action: "sendRequest", token, folderId: "nope", subject: "נ", body: "ג", target: "zzz" }).error, "bad_target");
  assert.equal(env.call({ action: "sendRequest", folderId: b.folderId, subject: "נ", body: "ג", target: "self" }).ok, false, "בלי אסימון נדחה");
});

test("שליחה לעצמו אינה 'נשלחה למשרד נוטאם': לא חוסמת שליחה חיה אחריה, לא נועלת עריכה, לא נבדקת מול expectMode; ובמצב חי office כן", () => {
  const { env, token } = withWix(); goLive(env, token);
  const pilot = pilotUser(env), rid = newRid();
  const b = savedRequest(env, pilot.token, "אתר עצמי — 09.12.2026", null, rid);
  // expectMode שגוי / חסר לא משפיע על self
  for (const expectMode of ["test", undefined, "garbage"]) assert.ok(sendTo(env, pilot.token, b.folderId, { target: "self", expectMode }).ok);
  assert.equal(env.mails.length, 3);
  assert.equal(sendTo(env, pilot.token, b.folderId, { target: "office", expectMode: "test" }).error, "mode_changed", "office עדיין נבדק");
  assert.equal(env.mails.length, 3);
  // עדיין ניתנת לעריכה (לא נעולה) ולא נחשבת כפילות
  assert.ok(env.call({ action: "saveBegin", token: pilot.token, folderName: "אתר עצמי — 09.12.2026", rid }).ok, "שליחה לעצמו לא נועלת עריכה");
  assert.equal(env.call({ action: "saveEnd", decl: DECL, token: pilot.token, folderId: b.folderId, ready: true }).ready, false, "אחרי saveBegin צריך לשמור מחדש (אין קבצים)");
  const b2 = savedRequest(env, pilot.token, "אתר עצמי — 09.12.2026", null, rid);
  const live = sendTo(env, pilot.token, b2.folderId, { target: "office" });
  assert.ok(live.ok && live.mode === "live", JSON.stringify(live));
  assert.deepEqual(rcpts(env.mails[3].to), OFFICE);
  // אחרי שליחה חיה: הבקשה נעולה לעריכה וכפילות למשרד נחסמת — אבל שליחה לעצמו עדיין מותרת
  assert.equal(sendTo(env, pilot.token, b2.folderId, { target: "office" }).error, "already_sent");
  assert.equal(env.call({ action: "saveBegin", token: pilot.token, folderName: "אתר עצמי — 09.12.2026", rid }).error, "already_sent");
  assert.ok(sendTo(env, pilot.token, b2.folderId, { target: "self" }).ok);
  assert.equal(env.mails.length, 5);
});

test("שליחה לעצמו לא יוצרת 'דומה' (similar) ולא מונעת למשרד שליחה חיה של בקשה אחרת באותו מקום ותאריך", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  const first = savedRequest(env, token, "אתר תאום — 10.12.2026");
  assert.ok(sendTo(env, token, first.folderId, { target: "self" }).ok);
  const second = savedRequest(env, token, "אתר תאום — 10.12.2026");
  const r = sendTo(env, token, second.folderId);
  assert.ok(r.ok && r.mode === "live", JSON.stringify(r));
});

test("יומן: שליחה לעצמו נרשמת עם target ו-mode='self' (לעולם לא 'live'); listRequests מסווג sentSelf/sentTest/sentLive; listUsers.sent לא סופר אותה", () => {
  const { env, token } = withWix();
  const pilot = pilotUser(env);
  const b = savedRequest(env, pilot.token, "סיווג — 11.12.2026");
  assert.ok(sendTo(env, pilot.token, b.folderId, { target: "self" }).ok);
  let log = readLogRaw(env);
  assert.equal(log[0].sent[0].target, "self"); assert.equal(log[0].sent[0].mode, "self"); assert.deepEqual(log[0].sent[0].to, ["pilot@example.com"]);
  let row = env.call({ action: "listRequests", token }).requests[0];
  assert.deepEqual([row.sentLive, row.sentTest, row.sentSelf], [0, 0, 1]);
  assert.equal(row.lastSent.target, "self"); assert.equal(row.lastSent.st, "sent");
  assert.ok(sendTo(env, pilot.token, b.folderId, { target: "office" }).ok);      // מצב בדיקה → sentTest
  row = env.call({ action: "listRequests", token }).requests[0];
  assert.deepEqual([row.sentLive, row.sentTest, row.sentSelf], [0, 1, 1]);
  goLive(env, token);
  assert.ok(sendTo(env, pilot.token, b.folderId, { target: "office" }).ok);
  assert.ok(sendTo(env, pilot.token, b.folderId, { target: "self" }).ok);        // self אחרי החיה — lastSent נשאר השליחה החיה
  row = env.call({ action: "listRequests", token }).requests[0];
  assert.deepEqual([row.sentLive, row.sentTest, row.sentSelf], [1, 1, 2]);
  assert.equal(row.lastSent.target, "office"); assert.equal(row.lastSent.mode, "live");
  log = readLogRaw(env);
  assert.deepEqual(log[0].sent.map(x => x.target), ["self", "office", "office", "self"]);
  const u = env.call({ action: "listUsers", token }).users.find(x => x.user === "dana.pilot");
  assert.equal(u.sent, 1, "רק השליחה החיה למשרד נספרת כהגשה");
  // שליחה שנכשלה לא נספרת באף סיווג
  env.fail.mail = true;
  const b2 = savedRequest(env, pilot.token, "נכשלת — 12.12.2026");
  assert.equal(sendTo(env, pilot.token, b2.folderId, { target: "self" }).ok, false);
  env.fail.mail = false;
  const r2 = env.call({ action: "listRequests", token }).requests.find(x => x.name === "נכשלת — 12.12.2026");
  assert.deepEqual([r2.sentLive, r2.sentTest, r2.sentSelf], [0, 0, 0]);
});

test("תאימות לאחור ביומן: רשומת שליחה ישנה (בלי target) נחשבת שליחה למשרד — חיה חוסמת כפילות, בדיקה נספרת כבדיקה", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  const b = savedRequest(env, token, "ישן — 13.12.2026");
  const f = env.folders.ROOT.files.find(x => x.name === "_יומן בקשות.json"), log = JSON.parse(f.bytes.toString());
  log[0].sent = [{ sid: "a", t: Date.now() - 5000, user: "itzik", mode: "live", to: OFFICE, st: "sent" }, { sid: "b", t: Date.now() - 4000, user: "itzik", mode: "test", to: [OWNER], st: "sent" }];
  f.bytes = Buffer.from(JSON.stringify(log));
  assert.equal(sendTo(env, token, b.folderId).error, "already_sent");
  const row = env.call({ action: "listRequests", token }).requests[0];
  assert.deepEqual([row.sentLive, row.sentTest, row.sentSelf], [1, 1, 0]);
  assert.equal(row.lastSent.target, "office");
});

test("סימון 'נשלח — ....txt' בתיקייה: יעד, מצב ועותק סמוי; לא מצורף למייל הבא", () => {
  const { env, token } = withWix();
  const pilot = pilotUser(env), b = savedRequest(env, pilot.token, "סימון — 14.12.2026");
  const marks = () => env.folders[b.folderId].files.filter(f => /^נשלח — /.test(f.name));
  assert.ok(sendTo(env, pilot.token, b.folderId, { target: "self" }).ok);
  assert.equal(marks().length, 1); assert.match(marks()[0].name, /\(לעצמו\)\.txt$/);
  const t1 = marks()[0].bytes.toString();
  assert.match(t1, /יעד: לעצמו/); assert.match(t1, /אל: pilot@example\.com/); assert.match(t1, /עותק סמוי לארגון: כן/); assert.match(t1, /לא נשלח למשרד נוטאם/);
  assert.match(t1, /סוג חשבון: עצמאי/); assert.match(t1, new RegExp("שם השולח: דנה" + SENDER_SUFFIX)); assert.ok(!t1.includes(ORG), "כתובת הארגון לא נכתבת בסימון של מטיס");
  assert.ok(sendTo(env, pilot.token, b.folderId, { target: "office" }).ok);
  assert.ok(marks().some(f => /\(בדיקה\)\.txt$/.test(f.name)));
  goLive(env, token);
  assert.ok(sendTo(env, pilot.token, b.folderId, { target: "office" }).ok);
  const live = marks().find(f => !/\((לעצמו|בדיקה)\)/.test(f.name));
  assert.ok(live, "סימון חי ללא סיומת"); assert.match(live.bytes.toString(), /יעד: משרד/); assert.match(live.bytes.toString(), /חי — למשרד נוטאם/); assert.match(live.bytes.toString(), /עותק: pilot@example\.com/);
  assert.ok(env.mails.every(m => m.attachments.every(a => !/^נשלח/.test(a.name))));
});

// עודכן לדרישת פיצול הדליים (n=1): עותקים (לעצמו, וגם "שלח למשרד" במצב בדיקה שנשלח למבקש בלבד) בדלי נפרד משליחה חיה למשרד נוטאם — לכל משתמש ובסך הכול
test("הגבלת קצב: עותקים נספרים לכל משתמש בנפרד (שליחה לעצמו, ובמצב בדיקה גם 'שלח למשרד'); מטיס אחד לא חוסם אחרים; יש תקרה כוללת; מתאפסת אחרי שעה", () => {
  const { env, token } = withWix();
  const a = pilotUser(env, "a@example.com", "pilot.a"), c = pilotUser(env, "c@example.com", "pilot.c");
  const ba = savedRequest(env, a.token, "קצב א — 15.12.2026"), bc = savedRequest(env, c.token, "קצב ג — 15.12.2026");
  for (let i = 0; i < 10; i++) assert.ok(sendTo(env, a.token, ba.folderId, { target: "self" }).ok, "i=" + i);
  const r11 = sendTo(env, a.token, ba.folderId, { target: "self" });
  assert.equal(r11.error, "rate", "שליחה 11 לעצמו"); assert.equal(r11.scope, "user"); assert.equal(r11.kind, "copy");
  assert.equal(sendTo(env, a.token, ba.folderId, { target: "office" }).error, "rate", "במצב בדיקה 'שלח למשרד' הוא עותק למבקש — אותו דלי");
  assert.equal(env.mails.length, 10);
  assert.ok(sendTo(env, c.token, bc.folderId, { target: "office" }).ok, "מטיס אחר לא נחסם");
  assert.ok(sendTo(env, token, savedRequest(env, token, "מנהל — 15.12.2026").folderId, { target: "self" }).ok, "המנהל לא נחסם");
  env.advance(61 * 60000);
  assert.ok(sendTo(env, a.token, ba.folderId, { target: "self" }).ok, "אחרי שעה");
  // תקרה כוללת לעותקים
  vm.runInContext("CFG.MAX_COPIES_PER_HOUR_ALL = 3", env.sandbox);
  env.advance(61 * 60000);
  const d = pilotUser(env, "d@example.com", "pilot.d"), bd = savedRequest(env, d.token, "קצב ד — 15.12.2026");
  const e = pilotUser(env, "e@example.com", "pilot.e"), be = savedRequest(env, e.token, "קצב ה — 15.12.2026");
  const got = [[a, ba], [c, bc], [d, bd], [e, be]].map(([u, b]) => sendTo(env, u.token, b.folderId, { target: "self" }));
  assert.deepEqual(got.map(x => x.ok || x.error), [true, true, true, "rate"]);
  assert.equal(got[3].scope, "all"); assert.equal(got[3].kind, "copy");
  // חשבון ארגוני (המנהל) פטור מהתקרה הכוללת: עובר גם כשהיא מלאה (ראו גם "חשבון ארגוני פטור...")
  assert.ok(sendTo(env, token, savedRequest(env, token, "מנהל ב — 15.12.2026").folderId, { target: "self" }).ok);
});

test("שליחה: בלי כתובת ארגון ידועה (ADMIN_COPY_TO ריק/לא תקין ואין בעלים) — נכשל סגור: לא נשלח, לא נרשמת שליחה; כתובת הארגון או הבעלים — עותק לא נפגע", () => {
  const { env, token } = bootstrapped();
  const b = savedRequest(env, token);
  const noOwner = () => { env.sandbox.Session = { getEffectiveUser: () => ({ getEmail: () => "" }) }; };
  // כתובת הארגון מפורשת: לא תלויה בבעלים, גם כשאין כתובת בעלים
  noOwner();
  assert.ok(sendTo(env, token, b.folderId, { target: "self" }).ok, "ADMIN_COPY_TO מספיק");
  assert.equal(env.mails[0].to, ORG); env.mails.length = 0;
  // ריקה / לא תקינה / כמה כתובות + אין בעלים => no_owner (בשני היעדים)
  for (const bad of ["", "   ", "not-an-address", "a@example.com,b@example.com", "<a@example.com>", null]) {
    setCfg(env, "ADMIN_COPY_TO", bad);
    for (const target of ["office", "self"]) assert.equal(sendTo(env, token, b.folderId, { target }).error, "no_owner", JSON.stringify(bad) + " " + target);
  }
  assert.equal(env.mails.length, 0); assert.equal(readLogRaw(env)[0].sent.length, 1, "רק השליחה התקינה הראשונה נרשמה");
  // כתובת הארגון מנורמלת (רווחים, אותיות); ובלי שום כתובת ידועה copyTo ריק (ולא כתובת שגויה)
  setCfg(env, "ADMIN_COPY_TO", "  Office@ICD.org.il ");
  assert.equal(env.call({ action: "me", token }).copyTo, ORG);
  setCfg(env, "ADMIN_COPY_TO", "");
  { const me = env.call({ action: "me", token }); assert.deepEqual([me.copyTo, me.copyToIsOwner, me.org], ["", false, true]); }
  // עם כתובת בעלים תקינה, ADMIN_COPY_TO ריק/לא תקין => הכתובת היא כתובת הבעלים (ובתשובות me — copyTo)
  env.sandbox.Session = { getEffectiveUser: () => ({ getEmail: () => OWNER }) };
  for (const bad of ["", "a@example.com,b@example.com", "x"]) {
    setCfg(env, "ADMIN_COPY_TO", bad);
    assert.equal(env.call({ action: "me", token }).copyTo, OWNER, JSON.stringify(bad));
    assert.ok(sendTo(env, token, b.folderId, { target: "self" }).ok);
    const m = env.mails.pop(); assert.equal(m.to, OWNER); assert.equal(m.replyTo, OWNER);
  }
  // וגם מטיס עצמאי: העותק הסמוי לכתובת הבעלים כשאין ADMIN_COPY_TO
  setCfg(env, "ADMIN_COPY_TO", "");
  const pilot = pilotUser(withWixInto(env), "fallback@example.com", "pilot.fallback");
  assert.ok(sendTo(env, pilot.token, savedRequest(env, pilot.token, "נפילה — 08.12.2026").folderId, { target: "self" }).ok);
  assert.equal(env.mails.pop().bcc, OWNER);
});

// תווים שאסור שיישארו בנושא: שורה חדשה, C1 (כולל NEL) ומפרידי שורה/פסקה של יוניקוד — נבנה בלי רצפי escape בקובץ
const BAD_SUBJECT_CHARS = new RegExp("[\r\n" + [0x85, 0x9f, 0x2028, 0x2029].map(c => String.fromCharCode(c)).join("") + "]");
test("הזרקת כותרות: גם תווי C1 (NEL ועוד) ומפרידי שורה בנושא מנוקים, בכל יעד; הנושא נשאר שורה אחת עם הקידומת", () => {
  const { env, token } = bootstrapped();
  const b = savedRequest(env, token);
  const nasty = "א" + String.fromCharCode(0x85) + "ב" + String.fromCharCode(0x9f) + "ג" + String.fromCharCode(0x2028) + "ד\r\nBcc: evil@example.com\nCc: evil@example.com";
  for (const target of ["office", "self"]) assert.ok(sendTo(env, token, b.folderId, { target, subject: nasty }).ok);
  for (const m of env.mails) {
    assert.ok(!BAD_SUBJECT_CHARS.test(m.subject), JSON.stringify(m.subject));
    assert.ok(!m.bcc || m.bcc === OWNER);
    assert.ok(!/evil@example\.com/.test(JSON.stringify([m.to, m.cc, m.bcc, m.replyTo])));
  }
  assert.ok(env.mails[1].subject.startsWith(SELF_PREFIX + "א ב ג ד"));
});

test("עצמאות בין מטיסים: כל אחד שולח רק את הבקשות שלו, למבקש שלו; הארגון נכנס לתמונה רק כעותק סמוי ובתמיכה", () => {
  const { env, token } = withWix(); goLive(env, token);
  const p1 = pilotUser(env, "p1@example.com", "pilot.one"), p2 = pilotUser(env, "p2@example.com", "pilot.two");
  const b1 = savedRequest(env, p1.token, "אתר 1 — 16.12.2026"), b2 = savedRequest(env, p2.token, "אתר 2 — 16.12.2026");
  assert.equal(sendTo(env, p2.token, b1.folderId).error, "forbidden");
  assert.equal(sendTo(env, p1.token, b2.folderId, { target: "self" }).error, "forbidden");
  assert.equal(env.mails.length, 0);
  assert.ok(sendTo(env, p1.token, b1.folderId).ok); assert.ok(sendTo(env, p2.token, b2.folderId).ok);
  const [m1, m2] = env.mails;
  assert.deepEqual([m1.cc, m1.replyTo, m1.bcc], ["p1@example.com", "p1@example.com", ORG]);
  assert.deepEqual([m2.cc, m2.replyTo, m2.bcc], ["p2@example.com", "p2@example.com", ORG]);
  assert.deepEqual([m1.name, m2.name], ["דנה" + SENDER_SUFFIX, "דנה" + SENDER_SUFFIX]);
  assert.ok(!/p2@/.test(JSON.stringify(m1)) && !/p1@/.test(JSON.stringify(m2)));
  // תמיכה: המנהל שולח בקשה של מטיס — המבקש הוא המנהל המחובר (כמו שהלקוח מציג ב-copyTo), לא המטיס, ובשם הארגון
  const sup = savedRequest(env, p1.token, "תמיכה — 16.12.2026");
  assert.ok(sendTo(env, token, sup.folderId, { target: "self" }).ok);
  assert.equal(env.mails[2].to, ORG); assert.equal(env.mails[2].replyTo, ORG); assert.equal(env.mails[2].name, ORG_NAME);
});

/* ===== תיקוני סקירה ג׳ (שרת): דליי קצב נפרדים, מכסת מייל יומית, כפילות רק של אותו מבקש, מצב עקר, ניחושי קוד ===== */
const logOf = env => JSON.parse(env.folders.ROOT.files.find(f => f.name === "_יומן בקשות.json").bytes.toString());
const QUOTA_MSG = "מכסת המיילים היומית של המערכת התמלאה — נסו שוב מחר או פנו למנהל";

test("דליי קצב נפרדים (n=1): עותקים — של מטיסים אחרים ושלו — לא חוסמים שליחה חיה למשרד נוטאם; ההודעה מבחינה בין תקרה כללית לאישית", () => {
  const { env, token } = withWix(); goLive(env, token);
  vm.runInContext("CFG.MAX_COPIES_PER_HOUR_ALL = 4; CFG.MAX_OFFICE_PER_HOUR_ALL = 3", env.sandbox);
  const ps = [1, 2, 3, 4, 5, 6].map(i => pilotUser(env, "p" + i + "@example.com", "pilot.p" + i));
  const rs = ps.map((p, i) => savedRequest(env, p.token, "אתר " + i + " — 24.12.2026"));
  for (let i = 0; i < 4; i++) assert.ok(sendTo(env, ps[i].token, rs[i].folderId, { target: "self" }).ok, "עותק " + i);
  const copyAll = sendTo(env, ps[4].token, rs[4].folderId, { target: "self" });
  assert.deepEqual([copyAll.ok, copyAll.error, copyAll.scope, copyAll.kind], [false, "rate", "all", "copy"]);
  assert.match(copyAll.message, /הכללית/); assert.doesNotMatch(copyAll.message, /האישית/);
  // התקרה הכללית של עותקים אזלה — ושליחה חיה למשרד עוברת: של המטיס שנחסם, של מטיס שכבר שלח עותק, ושל המנהל
  for (const [p, r] of [[ps[4], rs[4]], [ps[0], rs[0]]]) { const live = sendTo(env, p.token, r.folderId); assert.ok(live.ok && live.mode === "live", JSON.stringify(live)); }
  assert.ok(sendTo(env, token, savedRequest(env, token, "מנהל — 24.12.2026").folderId).ok);
  // ולהפך: תקרה כללית של שליחות למשרד נחסמת בהודעה כללית, והעותקים נשארים בדלי שלהם
  const officeAll = sendTo(env, ps[5].token, rs[5].folderId);
  assert.deepEqual([officeAll.ok, officeAll.error, officeAll.scope, officeAll.kind], [false, "rate", "all", "office"]);
  assert.match(officeAll.message, /הכללית/); assert.notEqual(officeAll.message, copyAll.message);
  assert.equal(env.mails.length, 7);
});

test("דליי קצב נפרדים לכל משתמש (n=1): מטיס שניצל את העותקים שלו עדיין שולח חי; לשליחות חיות תקרה אישית נפרדת, והשגיאה אומרת שהיא אישית", () => {
  const { env, token } = withWix(); goLive(env, token);
  vm.runInContext("CFG.MAX_COPIES_PER_HOUR = 3; CFG.MAX_OFFICE_PER_HOUR = 2", env.sandbox);
  const a = pilotUser(env, "a@example.com", "pilot.a"), c = pilotUser(env, "c@example.com", "pilot.c");
  const rs = [1, 2, 3].map(i => savedRequest(env, a.token, "של א " + i + " — 25.12.2026"));
  for (let i = 0; i < 3; i++) assert.ok(sendTo(env, a.token, rs[0].folderId, { target: "self" }).ok);
  const copyUser = sendTo(env, a.token, rs[0].folderId, { target: "self" });
  assert.deepEqual([copyUser.error, copyUser.scope, copyUser.kind], ["rate", "user", "copy"]);
  assert.match(copyUser.message, /האישית/); assert.doesNotMatch(copyUser.message, /הכללית/);
  assert.ok(sendTo(env, a.token, rs[0].folderId).ok, "שליחה חיה אמיתית עוברת למרות שהעותקים נגמרו");
  assert.ok(sendTo(env, a.token, rs[1].folderId).ok);
  const officeUser = sendTo(env, a.token, rs[2].folderId);
  assert.deepEqual([officeUser.error, officeUser.scope, officeUser.kind], ["rate", "user", "office"]);
  assert.match(officeUser.message, /האישית/); assert.notEqual(officeUser.message, copyUser.message);
  assert.ok(sendTo(env, c.token, savedRequest(env, c.token, "של ג — 25.12.2026").folderId).ok, "מטיס אחר לא נחסם");
  env.advance(61 * 60000);
  assert.ok(sendTo(env, a.token, rs[2].folderId).ok, "אחרי שעה");
});

test("שליחה שנכשלה ב-MailApp לא צורכת מכסת שליחות (אישית וכללית); ניסיונות כושלים מוגבלים בתקרה נפרדת", () => {
  const { env, token } = withWix();
  const a = pilotUser(env, "a@example.com", "pilot.a"), c = pilotUser(env, "c@example.com", "pilot.c");
  const ra = savedRequest(env, a.token, "כשל א — 26.12.2026"), rc = savedRequest(env, c.token, "כשל ג — 26.12.2026");
  env.fail.mail = true;
  for (let i = 0; i < 6; i++) assert.equal(sendTo(env, a.token, ra.folderId, { target: "self" }).error, "server");
  env.fail.mail = false;
  for (let i = 0; i < 10; i++) assert.ok(sendTo(env, a.token, ra.folderId, { target: "self" }).ok, "6 כשלונות לא אכלו מעשר השליחות, i=" + i);
  assert.equal(sendTo(env, a.token, ra.folderId, { target: "self" }).error, "rate");
  // תקרה כוללת: כשלונות לא אוכלים ממנה
  env.advance(61 * 60000);
  vm.runInContext("CFG.MAX_COPIES_PER_HOUR_ALL = 2", env.sandbox);
  env.fail.mail = true;
  for (let i = 0; i < 4; i++) assert.equal(sendTo(env, c.token, rc.folderId, { target: "self" }).error, "server");
  env.fail.mail = false;
  assert.ok(sendTo(env, c.token, rc.folderId, { target: "self" }).ok); assert.ok(sendTo(env, a.token, ra.folderId, { target: "self" }).ok);
  const dd = pilotUser(env, "dd@example.com", "pilot.dd");
  assert.equal(sendTo(env, dd.token, savedRequest(env, dd.token, "כשל ד — 26.12.2026").folderId, { target: "self" }).scope, "all");
  // ניסיונות שהגיעו עד MailApp נספרים בנפרד: לולאת כשלונות נעצרת בתקרה (לא מציפה את היומן ואת MailApp)
  env.advance(61 * 60000);
  vm.runInContext("CFG.MAX_SEND_ATTEMPTS_PER_HOUR = 4", env.sandbox);
  let reached = 0; env.hooks.beforeMail = () => { reached++; };
  env.fail.mail = true;
  const res = []; for (let i = 0; i < 6; i++) res.push(sendTo(env, a.token, ra.folderId, { target: "self" }));
  assert.deepEqual(res.map(x => x.error), ["server", "server", "server", "server", "rate", "rate"]);
  assert.equal(res[4].kind, "attempts"); assert.equal(res[4].scope, "user");
  assert.equal(reached, 4, "MailApp נקרא רק 4 פעמים");
  assert.equal(logOf(env).find(e => e.id === ra.folderId).sent.filter(s => s.st === "failed").length, 4 + 6, "6 מהשעה הראשונה + 4");
});

test("מכסת המיילים היומית (n=2): בדיקה מוקדמת לפי מספר הנמענים — mail_quota בלי רשומת failed ובלי צריכת קצב; לעותקים נשמרת רזרבה לשליחה האמיתית", () => {
  const { env, token } = withWix(); goLive(env, token);
  const a = pilotUser(env, "a@example.com", "pilot.a"), b = pilotUser(env, "b@example.com", "pilot.b");
  const ra = savedRequest(env, a.token, "א — 27.12.2026"), rb = savedRequest(env, b.token, "ב — 27.12.2026");
  env.mailQuota.left = 6;
  assert.ok(sendTo(env, a.token, ra.folderId).ok);
  assert.equal(env.mailQuota.left, 2, "שליחה חיה = 4 נמענים: שניים במשרד, המבקש, והבעלים בעותק סמוי");
  const noq = sendTo(env, b.token, rb.folderId);
  assert.deepEqual([noq.ok, noq.error, noq.message], [false, "mail_quota", QUOTA_MSG]);
  assert.equal(env.mails.length, 1);
  assert.equal(logOf(env).find(e => e.id === rb.folderId).sent.length, 0, "לא נרשמה שליחה, גם לא failed");
  // לא נצרך קצב: 12 ניסיונות שנחסמו במכסה, ואז המכסה חוזרת — מלוא התקרה האישית (10) זמינה
  for (let i = 0; i < 11; i++) assert.equal(sendTo(env, b.token, rb.folderId).error, "mail_quota");
  env.mailQuota.left = 100000;
  for (let i = 0; i < 10; i++) assert.ok(sendTo(env, b.token, rb.folderId, { again: true }).ok, "i=" + i);
  assert.equal(sendTo(env, b.token, rb.folderId, { again: true }).error, "rate");
  // גבול מדויק לשליחה חיה: 4 נמענים
  env.advance(61 * 60000);
  env.mailQuota.left = 3; assert.equal(sendTo(env, a.token, ra.folderId, { again: true }).error, "mail_quota");
  env.mailQuota.left = 4; assert.ok(sendTo(env, a.token, ra.folderId, { again: true }).ok); assert.equal(env.mailQuota.left, 0);
  // עותקים: 2 נמענים + רזרבה של 20 שאינה נצרכת על ידם; שליחה חיה (4) ממשיכה לעבור
  env.advance(61 * 60000);
  env.mailQuota.left = 21;
  assert.equal(sendTo(env, b.token, rb.folderId, { target: "self" }).error, "mail_quota");
  assert.ok(sendTo(env, b.token, rb.folderId, { again: true }).ok); assert.equal(env.mailQuota.left, 17);
  assert.equal(sendTo(env, b.token, rb.folderId, { target: "self" }).error, "mail_quota");
  env.mailQuota.left = 22; assert.ok(sendTo(env, b.token, rb.folderId, { target: "self" }).ok); assert.equal(env.mailQuota.left, 20);
  // גם "שלח למשרד" במצב בדיקה (עותק למבקש) נשאר מחוץ לרזרבה (ממטיס: מבקש + עותק סמוי לארגון = 2 נמענים)
  assert.ok(env.call({ action: "setMailMode", token, mode: "test" }).ok);
  env.mailQuota.left = 21; assert.equal(sendTo(env, b.token, rb.folderId).error, "mail_quota");
  env.mailQuota.left = 22; assert.ok(sendTo(env, b.token, rb.folderId).ok);
  // חשבון ארגוני (המנהל; נמען אחד: כתובת הארגון) פטור מהרזרבה — לא מורעב בידי מטיסים — ורק מכסה ריקה לגמרי עוצרת אותו
  const adm = savedRequest(env, token, "מנהל — 27.12.2026");
  env.mailQuota.left = 1; assert.ok(sendTo(env, token, adm.folderId, { target: "self" }).ok); assert.equal(env.mailQuota.left, 0);
  assert.equal(sendTo(env, token, adm.folderId, { target: "self" }).error, "mail_quota");
  assert.equal(logOf(env).find(e => e.id === adm.folderId).sent.length, 1, "החסימה לא נרשמה");
  assert.ok(logOf(env).every(e => (e.sent || []).every(s => s.st !== "failed")), "אף אחת מהחסימות לא נרשמה כ-failed");
});

test("מכסת המיילים היומית בהרשמה (n=2): regStart נכשל mail_quota לפני כתיבת קוד, שאילתת Wix וצריכת קצב — אותה תשובה לכל כתובת", () => {
  const { env } = withWix(); addOrder(env);
  env.mailQuota.left = 0;
  const withTicket = env.call({ action: "regStart", email: "pilot@example.com" }), noTicket = env.call({ action: "regStart", email: "nobody@example.com" });
  assert.deepEqual(withTicket, noTicket);
  assert.deepEqual([withTicket.ok, withTicket.error, withTicket.message], [false, "mail_quota", QUOTA_MSG]);
  assert.ok(!Object.keys(env.props).some(k => k.startsWith("R:")), "לא נכתבה רשומת קוד");
  assert.equal(env.wix.calls.length, 0, "גם לא נשלחה שאילתה ל-Wix");
  assert.equal(env.call({ action: "regStart", email: "not-an-email" }).error, "bad_email", "אימות הקלט קודם");
  // עודכן לדרישת ההשקה (n=1/2/14): קודי הרשמה כבר לא יורדים עד האפס — הם משאירים MAIL_QUOTA_RESERVE_REG (8 נמענים = שתי שליחות חיות למשרד נוטאם), כדי שהרשמות לא ישאירו את הארגון בלי יכולת לשלוח בקשה אמיתית
  env.mailQuota.left = 8;                                  // בדיוק הרזרבה: אין נמען פנוי להרשמה
  assert.deepEqual([env.call({ action: "regStart", email: "pilot@example.com" }).error, env.call({ action: "regStart", email: "nobody@example.com" }).error], ["mail_quota", "mail_quota"]);
  env.mailQuota.left = 9;                                  // נמען אחד מעל הרזרבה מספיק
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok); assert.equal(env.mails.length, 1); assert.equal(env.mailQuota.left, 8);
  assert.equal(env.call({ action: "regStart", email: "pilot@example.com" }).error, "mail_quota");
  env.mailQuota.left = 100000;
  for (let i = 0; i < 4; i++) assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok, "הניסיונות שנחסמו לא נצרכו מהקצב (נשארו 4 מתוך 5), i=" + i);
  assert.equal(env.call({ action: "regStart", email: "pilot@example.com" }).error, "rate");
});

test("mailQuotaLeft (n=2): למנהל בלבד (me, listUsers); מספר או null כשלא ידוע; בלי הפונקציה או כשהקריאה נכשלת — מדלגים על הבדיקה המוקדמת והשליחה נכשלת סגור", () => {
  const { env, token } = withWix(); const pilot = pilotUser(env);
  env.mailQuota.left = 123;
  assert.equal(env.run("showMailQuota"), 123, "פונקציית העורך למנהל לא מתכנת");
  assert.equal(env.call({ action: "me", token }).mailQuotaLeft, 123);
  assert.equal(env.call({ action: "listUsers", token }).mailQuotaLeft, 123);
  const pme = env.call({ action: "me", token: pilot.token });
  assert.ok(pme.ok && !("mailQuotaLeft" in pme), "משתמש רגיל לא מקבל את המכסה");
  assert.ok(!("mailQuotaLeft" in env.call({ action: "login", user: "dana.pilot", pass: "dana-pass-1234" })));
  const lu = env.call({ action: "listUsers", token: pilot.token }); assert.equal(lu.error, "forbidden"); assert.ok(!("mailQuotaLeft" in lu));
  const b = savedRequest(env, pilot.token, "מכסה — 28.12.2026");
  // קריאת המכסה נכשלת: null למנהל, מדלגים; MailApp האמיתי זורק כשהמכסה נגמרה — נכשל סגור, ה-intent נרשם failed והקצב מוחזר
  env.fail.quotaCall = true;
  assert.equal(env.call({ action: "me", token }).mailQuotaLeft, null);
  env.mailQuota.left = 0;
  const r = sendTo(env, pilot.token, b.folderId, { target: "self" });
  assert.equal(r.ok, false); assert.equal(r.error, "server"); assert.match(r.message, /too many times/);
  assert.deepEqual(logOf(env)[0].sent.map(x => x.st), ["failed"]);
  // הפונקציה חסרה (שרת/מדמה ישן)
  env.fail.quotaCall = false; delete env.sandbox.MailApp.getRemainingDailyQuota;
  assert.equal(env.call({ action: "me", token }).mailQuotaLeft, null); assert.equal(env.call({ action: "listUsers", token }).mailQuotaLeft, null);
  env.mailQuota.left = 100000;
  assert.ok(sendTo(env, pilot.token, b.folderId, { target: "self" }).ok);
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);
});

test("כפילות 'אותו מקום ותאריך' (n=4/9): נבדקת רק מול שליחות חיות של אותו מבקש — מטיס אחר לא חוסם, לא מקבל שעה ולא מקבל סיומת (2)", () => {
  const { env, token } = withWix(); goLive(env, token);
  const a = pilotUser(env, "a@example.com", "pilot.alpha"), b = pilotUser(env, "b@example.com", "pilot.bravo");
  const NAME = "קיבוץ נחשון — 22.10.2026";
  const ra = savedRequest(env, a.token, NAME);
  assert.ok(sendTo(env, a.token, ra.folderId).ok);
  const aSentAt = logOf(env).find(e => e.id === ra.folderId).sent[0].t;
  env.advance(5000);
  // בראבו שומר אותו שם ותאריך: בלי סיומת (גם כשהבקשה של אלפא רק טיוטה). לכל מטיס תיקייה אישית, ולכן השם ייחודי בתוכה בלבד — גם בדרייב אין סיומת (2) שמעידה על אחר
  const draftA = savedRequest(env, a.token, "טיוטה משותפת — 22.10.2026");
  assert.equal(savedRequest(env, b.token, "טיוטה משותפת — 22.10.2026").name, "טיוטה משותפת — 22.10.2026", "טיוטה של אחר לא יוצרת סיומת");
  const rb = savedRequest(env, b.token, NAME);
  assert.equal(rb.name, NAME, "מטיס רגיל לא מקבל '(2)' בגלל בקשה של מישהו אחר");
  assert.equal(env.folders[rb.folderId].name, NAME, "בדרייב: השם ייחודי בתוך תיקיית האב (התיקייה האישית של בראבו), לא גלובלית");
  assert.notEqual(env.folders[rb.folderId].parent, env.folders[ra.folderId].parent, "תיקייה אישית נפרדת לכל מטיס");
  const live = sendTo(env, b.token, rb.folderId);
  assert.ok(live.ok && live.mode === "live" && !("similar" in live), JSON.stringify(live));
  const bSentAt = logOf(env).find(e => e.id === rb.folderId).sent[0].t;
  assert.notEqual(bSentAt, aSentAt);
  assert.deepEqual(rcpts(env.mails[env.mails.length - 1].cc), ["b@example.com"]);
  // אלפא עצמו: בקשה חדשה באותו שם ותאריך — עדיין כפילות אפשרית, עם השעה שלו
  env.advance(5000);
  const dupA = sendTo(env, a.token, savedRequest(env, a.token, NAME).folderId);
  assert.deepEqual([dupA.error, dupA.similar, dupA.sentAt], ["already_sent", true, aSentAt]);
  // ובראבו: כפילות שלו עצמו מקבלת את השעה שלו, לא של אלפא
  const dupB = sendTo(env, b.token, savedRequest(env, b.token, NAME).folderId);
  assert.deepEqual([dupB.error, dupB.similar, dupB.sentAt], ["already_sent", true, bSentAt]);
  // המנהל (בקשות הארגון, בתיקיית "הארגון"): שמות ייחודיים בתוך התיקייה — בקשה שנייה באותו שם מקבלת סיומת, ובקשות המטיסים אינן משפיעות
  assert.equal(env.call({ action: "saveBegin", token, folderName: NAME, rid: newRid() }).name, NAME);
  assert.match(env.call({ action: "saveBegin", token, folderName: NAME, rid: newRid() }).name, / \(2\)$/);
  assert.ok(draftA.ok !== false);
});

test("בלי דליפת מידע בין מטיסים (n=4/9): אף תשובה למטיס רגיל לא מכילה שם משתמש, שם בקשה, כתובת או שעת שליחה של מטיס אחר", () => {
  const { env, token } = withWix(); goLive(env, token);
  const a = pilotUser(env, "alpha.secret@example.com", "pilot.alphasecret"), b = pilotUser(env, "b@example.com", "pilot.bravo");
  const NAME = "אתר משותף — 29.12.2026", PRIVATE = "פרטי של אלפא בלבד — 30.12.2026";
  const ra = savedRequest(env, a.token, NAME); assert.ok(sendTo(env, a.token, ra.folderId).ok);
  savedRequest(env, a.token, PRIVATE);
  const aSentAt = logOf(env).find(e => e.id === ra.folderId).sent[0].t;
  env.advance(7777);
  const seen = [], mine = env.mails.length;
  const call = o => { const r = env.call(Object.assign({ token: b.token }, o)); seen.push(JSON.stringify(r)); return r; };
  call({ action: "me" }); call({ action: "listUsers" }); call({ action: "listRequests" }); call({ action: "listRequests", user: "pilot.alphasecret" }); call({ action: "wixCheck", email: "alpha.secret@example.com" });
  call({ action: "setMailMode", mode: "test" }); call({ action: "deleteUser", target: "pilot.alphasecret" }); call({ action: "setBlocked", target: "pilot.alphasecret", blocked: true });
  call({ action: "saveBegin", folderName: NAME, rid: ra.rid }); call({ action: "saveEnd", decl: DECL, folderId: ra.folderId, ready: true });
  call({ action: "saveFile", folderId: ra.folderId, name: "x.png", mime: "image/png", b64: b64("x") }); call({ action: "sendRequest", folderId: ra.folderId, subject: "נ", body: "ג", expectMode: "live" });
  const begin = call({ action: "saveBegin", folderName: NAME, rid: newRid() });
  for (const [n, mime] of STD_FILES) call({ action: "saveFile", folderId: begin.folderId, name: n, mime, b64: b64("x") });
  call({ action: "saveEnd", decl: DECL, folderId: begin.folderId, ready: true });
  const live = call({ action: "sendRequest", folderId: begin.folderId, subject: "נ", body: "ג", expectMode: "live" });
  call({ action: "sendRequest", folderId: begin.folderId, subject: "נ", body: "ג", expectMode: "live", target: "self" });
  const dup = call({ action: "sendRequest", folderId: begin.folderId, subject: "נ", body: "ג", expectMode: "live" });
  assert.ok(live.ok, JSON.stringify(live)); assert.equal(dup.error, "already_sent");
  call({ action: "regStart", email: "b@example.com" }); call({ action: "login", user: "pilot.bravo", pass: "dana-pass-1234" });
  const all = seen.join("\n");
  // שם הבקשה של בראבו עצמו זהה לשל אלפא (קלט שלו); מה שאסור הוא סיומת "(2)" שמעידה על בקשה אחרת, או כל פרט אחר של אלפא
  for (const secret of ["pilot.alphasecret", "alpha.secret", "אלפא", "(2)", ra.rid, String(aSentAt)]) assert.ok(!all.includes(secret), "דליפה: " + secret);
  assert.ok(!seen.map(x => JSON.parse(x)).some(r => r.folderId === ra.folderId || String(r.url || "").endsWith("/" + ra.folderId)), "מזהה התיקייה של אלפא לא מוחזר");
  for (const m of env.mails.slice(mine)) assert.ok(!/alpha\.secret|alphasecret/.test(JSON.stringify(m)), "המייל של בראבו חושף את אלפא");
});

test("מצב עקר אחרי מחיקת חשבונות ידנית (n=5): E:/O: שנשארו לא חוסמים הרשמה שקטה, לא חושפים שם של אחר ולא מצרפים כרטיס לחשבון של אדם אחר", () => {
  const { env } = withWix();
  addOrder(env);                                                           // הכרטיס הישן של X (pilot@example.com)
  assert.ok(regOk(env).ok);
  Object.keys(env.props).filter(k => k.startsWith("U:")).forEach(k => { delete env.props[k]; });     // מחיקה ידנית של כל חשבונות U: (נוהל 'שכחתי סיסמה' הישן)
  env.mails.length = 0;
  // (א) אין חשבון בכלל: ההרשמה לא נתקעת בשקט — נשלח קוד הרשמה
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);
  assert.equal(env.mails.length, 1); assert.match(env.mails[0].subject, /קוד הרשמה/);
  // (ב) מטיס אחר תפס את השם הפנוי; X קנה כרטיס חדש
  addOrder(env, { email: "y@example.com", firstName: "יוסי" });
  assert.ok(env.call({ action: "regStart", email: "y@example.com" }).ok);
  const y = env.call({ action: "regFinish", email: "y@example.com", code: codeFrom(env), user: "dana.pilot", pass: "yossi-pass-1234" });
  assert.ok(y.ok, JSON.stringify(y));
  const before = env.props["U:dana.pilot"];
  addOrder(env, { email: "pilot@example.com" });
  env.mails.length = 0;
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);
  assert.equal(env.mails.length, 1); assert.match(env.mails[0].subject, /קוד הרשמה/, "לא 'כבר קיים חשבון' (שהיה חושף את שם המשתמש של Y)");
  assert.ok(!/dana\.pilot/.test(JSON.stringify(env.mails[0])));
  const fin = env.call({ action: "regFinish", email: "pilot@example.com", code: codeFrom(env) });
  assert.equal(fin.error, "need_credentials", "אין חשבון על הכתובת הזו: זו הרשמה ולא חידוש של חשבון Y");
  assert.equal(env.props["U:dana.pilot"], before, "החשבון של Y לא השתנה");
  const fin2 = env.call({ action: "regFinish", email: "pilot@example.com", code: codeFrom(env), user: "pilot.x2", pass: "xavier-pass-1234" });
  assert.ok(fin2.ok && !fin2.renewed, JSON.stringify(fin2));
  assert.equal(JSON.parse(env.props["U:pilot.x2"]).orders.length, 2, "שני הכרטיסים של X אצלו");
  assert.equal(JSON.parse(env.props["U:dana.pilot"]).orders.length, 1);
  assert.equal(JSON.parse(env.props["U:dana.pilot"]).email, "y@example.com");
});

test("מצב עקר (n=5): הכרטיס הישן של X אינו תפוס כשבעל המיפוי O: כבר אינו קיים או אינו מחזיק בו; wixCheck מדווח בהתאם", () => {
  const { env, token } = withWix();
  const old = addOrder(env); assert.ok(regOk(env).ok);
  delete env.props["U:dana.pilot"];                                       // החשבון נמחק ידנית; E:/O: נשארו
  const chk = env.call({ action: "wixCheck", token, email: "pilot@example.com" });
  assert.deepEqual([chk.orders[0].used, chk.orders[0].by, chk.orders[0].eligible, chk.account], [false, "", true, ""]);
  addOrder(env, { email: "y@example.com" });                              // Y נרשם בשם הפנוי
  assert.ok(env.call({ action: "regStart", email: "y@example.com" }).ok);
  assert.ok(env.call({ action: "regFinish", email: "y@example.com", code: codeFrom(env), user: "dana.pilot", pass: "yossi-pass-1234" }).ok);
  env.mails.length = 0;
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);
  assert.equal(env.mails.length, 1); assert.match(env.mails[0].subject, /קוד הרשמה/);
  assert.ok(!/dana\.pilot/.test(JSON.stringify(env.mails[0])), "לא חושף את שמו של Y");
  const chk2 = env.call({ action: "wixCheck", token, email: "pilot@example.com" });
  assert.deepEqual([chk2.orders[0].used, chk2.orders[0].eligible, chk2.account], [false, true, ""]);
  assert.equal(chk2.orders[0].orderNumber, old.orderNumber);
});

test("מחיקת משתמש (n=5): מנקה E:/O:/R: של אותו משתמש בלבד — מיפוי ששייך לחשבון אחר נשאר", () => {
  const { env, token } = withWix();
  addOrder(env); assert.ok(regOk(env).ok);
  const ek = vm.runInContext("emailKey_('pilot@example.com')", env.sandbox), rk = vm.runInContext("regKey_('pilot@example.com')", env.sandbox);
  addOrder(env);                                                           // כרטיס נוסף => regStart יוצר רשומת קוד (חידוש)
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);
  assert.ok(env.props[rk], "יש רשומת קוד פתוחה");
  assert.ok(env.call({ action: "deleteUser", token, target: "dana.pilot" }).ok);
  assert.equal(env.props[ek], undefined); assert.equal(env.props[rk], undefined, "גם קוד ההרשמה הפתוח של הכתובת נמחק");
  assert.ok(!Object.keys(env.props).some(k => k.startsWith("O:")), "הכרטיסים של החשבון שוחררו");
  // מיפוי E: שכבר שייך לחשבון אחר (מצב עקר) לא נמחק במחיקת חשבון שנושא את אותה כתובת
  assert.ok(env.call({ action: "addUser", token, newUser: "pilot.other", newPass: "other-pass-12345" }).ok);
  assert.ok(env.call({ action: "addUser", token, newUser: "pilot.third", newPass: "third-pass-12345" }).ok);
  const t = JSON.parse(env.props["U:pilot.third"]); t.email = "pilot@example.com"; env.props["U:pilot.third"] = JSON.stringify(t);
  env.props[ek] = "pilot.other";
  assert.ok(env.call({ action: "deleteUser", token, target: "pilot.third" }).ok);
  assert.equal(env.props[ek], "pilot.other");
});

test("שכחתי סיסמת מנהל (n=5): מחיקת חשבון המנהל בלבד מאפשרת הקמה מחדש בלי למחוק את המטיסים; חשבון מטיס לא נדרס", () => {
  const { env } = withWix(); addOrder(env); regOk(env);
  delete env.props["U:itzik"];
  assert.equal(env.doGet().needsBootstrap, false, "לפני initialize אין קוד הקמה");
  const code = env.run("initialize"); assert.ok(code, "יש מטיסים אבל אין מנהל — מונפק קוד הקמה");
  assert.equal(env.doGet().needsBootstrap, true);
  assert.equal(env.call({ action: "bootstrap", code, user: "dana.pilot", pass: PASS }).error, "exists", "לא דורסים חשבון מטיס בשם שנבחר למנהל");
  const ok = env.call({ action: "bootstrap", code, user: "itzik2", pass: PASS });
  assert.ok(ok.ok && ok.role === "admin", JSON.stringify(ok));
  assert.ok(env.call({ action: "login", user: "dana.pilot", pass: "dana-pass-1234" }).ok, "המטיס נשאר");
  assert.equal(env.doGet().needsBootstrap, false);
  assert.equal(env.run("initialize"), null, "כשיש מנהל לא מונפק קוד הקמה");
  assert.equal(env.call({ action: "bootstrap", code, user: "itzik3", pass: PASS }).error, "exists");
});

test("ניחושי קוד הרשמה (n=6): הכשלונות מצטברים לכתובת בין קודים — אחרי CODE_FAIL_MAX לא נוצר קוד (בשקט, אותה תשובה), והחלון חולף אחרי CODE_FAIL_HOURS", () => {
  const { env } = withWix(); addOrder(env);
  const bad = c => env.call({ action: "regFinish", email: "pilot@example.com", code: c, user: "dana.pilot", pass: "dana-pass-1234" });
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);
  const c1 = codeFrom(env);
  for (let i = 0; i < 5; i++) assert.equal(bad("000000").error, "bad_code");
  assert.equal(bad(c1).error, "bad_code", "הקוד נשרף אחרי 5 ניחושים (הרשומה נסגרת, מונה הכשלונות נשאר)");
  env.advance(20 * 60000);                                                 // הקוד הראשון פג — המונה נשאר
  assert.equal(bad("000000").error, "bad_code");
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);
  const c2 = codeFrom(env), sent = env.mails.length;
  assert.equal(sent, 2);
  for (let i = 0; i < 4; i++) assert.equal(bad("000000").error, "bad_code");     // 9 כשלונות עד כה
  assert.equal(bad("000000").error, "bad_code");                                  // 10
  assert.equal(bad(c2).error, "bad_code", "אחרי 10 כשלונות בחלון גם הקוד הנכון נדחה");
  const r = env.call({ action: "regStart", email: "pilot@example.com" });
  assert.deepEqual(r, { ok: true, sent: true }, "אותה תשובה כרגיל");
  assert.equal(env.mails.length, sent, "אבל לא נוצר קוד חדש ולא נשלח מייל (גם לא 'לא נמצא כרטיס' — לכתובת נעולה יש כרטיס)");
  assert.deepEqual(env.call({ action: "regStart", email: "nobody@example.com" }), r, "אי אפשר להבחין בין כתובת נעולה לכתובת בלי כרטיס");
  assert.equal(bad(c2).error, "bad_code");
  env.advance(7 * 3600000);                                                // CODE_FAIL_HOURS = 6
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);
  assert.equal(nonNotice(env).length, sent + 1, "אחרי החלון נשלח קוד חדש");
  const ok = bad(codeFrom(env));
  assert.ok(ok.ok && ok.token, JSON.stringify(ok));
  assert.ok(!Object.keys(env.props).some(k => k.startsWith("R:")), "הצלחה מנקה את הרשומה כולה");
});

test("ניחושי קוד הרשמה (n=6): טעות הקלדה בודדת לא נועלת; הצלחה מאפסת את המונה לפעם הבאה", () => {
  const { env } = withWix(); addOrder(env);
  const fin = (c, extra) => env.call({ action: "regFinish", email: "pilot@example.com", code: c, user: "dana.pilot", pass: "dana-pass-1234", ...extra });
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);
  assert.equal(fin("000000").error, "bad_code"); assert.equal(fin("111111").error, "bad_code");
  assert.ok(fin(codeFrom(env)).ok);
  // חידוש אחרי רכישה חדשה: המונה התחיל מאפס
  addOrder(env);
  for (let i = 0; i < 3; i++) {
    assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);
    for (let j = 0; j < 3; j++) assert.equal(env.call({ action: "regFinish", email: "pilot@example.com", code: "000000" }).error, "bad_code");
    env.advance(20 * 60000);
  }
  // 9 כשלונות ולא 10: עדיין לא נעול
  const sent = env.mails.length;
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok); assert.equal(env.mails.length, sent + 1);
  const renewed = env.call({ action: "regFinish", email: "pilot@example.com", code: codeFrom(env) });
  assert.ok(renewed.ok && renewed.renewed, JSON.stringify(renewed));
});

/* ===== השקה של כ-100 מטיסים: הרשמה במקביל, מכסות שאינן ניתנות לניצול, אותה תשובה לכל כתובת (n=1/2/7/13/14) ===== */
test("השקה (n=1/13): 100 מטיסים שונים נרשמים באותה שעה, כל אחד עם כרטיס ששולם — כולם מקבלים קוד אל הכתובת שבהזמנה ומשלימים הרשמה", () => {
  const { env } = calmWix();
  const emails = Array.from({ length: 100 }, (_, i) => "pilot" + i + "@example.com");
  emails.forEach((email, i) => addOrder(env, { email, firstName: "מטיס" + i }));
  for (const email of emails) assert.deepEqual(regAns(env, email), { ok: true, sent: true }, email);
  assert.equal(env.mails.length, 100, "100 קודים");
  emails.forEach((email, i) => assert.equal(env.mails[i].to, email, "הקוד נשלח לכתובת שבהזמנה בלבד"));
  emails.forEach((email, i) => {
    const f = env.call({ action: "regFinish", email, code: /(\d{6})/.exec(env.mails[i].subject)[1], user: "pilot.n" + i, pass: "pilot-pass-" + i + "-xx" });
    assert.ok(f.ok && f.token, email + " " + JSON.stringify(f));
  });
  assert.equal(Object.keys(env.props).filter(k => k.startsWith("U:")).length, 101, "המנהל ו-100 המטיסים");
  // מטיס 101 באותה שעה עדיין מקבל קוד (התקציב השעתי 150, שאילתות Wix 600)
  addOrder(env, { email: "late@example.com" });
  assert.deepEqual(regAns(env, "late@example.com"), { ok: true, sent: true }); assert.equal(env.mails.length, 101);
});

test("השקה (n=1/13): 150 בקשות אנונימיות לכתובות זבל לא חוסמות מטיס אמיתי ולא צורכות את תקציב מיילי ההרשמה (הוא נספר רק על מיילים שיצאו)", () => {
  const { env } = calmWix(); addOrder(env, { email: "real@example.com" });
  for (let i = 0; i < 150; i++) assert.deepEqual(regAns(env, "junk" + i + "@attacker.example"), { ok: true, sent: true });
  assert.equal(nonNotice(env).length, 0); assert.equal(env.wix.calls.length, 150, "כל בקשה שאלה את Wix פעם אחת");
  assert.equal(notices(env).length, 20, "הודעות 'לא נמצא כרטיס' חסומות בתקציב משלהן (REG_NOTICKET_PER_HOUR = 20) — לא 150 מיילים");
  assert.equal(env.props.REG_MAILS, undefined, "זבל לא נגע בתקציב המיילים היומי (קודים)");
  assert.deepEqual(regAns(env, "real@example.com"), { ok: true, sent: true });
  assert.equal(nonNotice(env).length, 1); assert.equal(nonNotice(env)[0].to, "real@example.com", "הקוד יצא למרות שתקציב ההודעות מלא");
  assert.equal(JSON.parse(env.props.REG_MAILS).n, 1, "נספר רק המייל שיצא");
});

// כל תרחיש מפעיל את אותה הפרעה בעולם זהה (כרטיס / חשבון קיים / כלום), ושולח 7 בקשות לכתובת אחת — הסדרות חייבות להיות זהות
function oracleWorld() {
  const { env } = calmWix();
  addOrder(env, { email: "holder@example.com" });
  pilotUser(env, "acct@example.com", "acct.user");           // חשבון קיים, בלי כרטיס חדש
  env.mails.length = 0; env.advance(61 * 60000);              // שעה חדשה: מוני הכתובת מתאפסים
  return env;
}
const ORACLE_SCENARIOS = {
  "רגיל": () => {},
  "MailApp זורק (n=7)": env => { env.fail.mail = true; },
  "קריאת המכסה נכשלת והמכסה 0 (n=7)": env => { env.fail.quotaCall = true; env.mailQuota.left = 0; },
  "המכסה על הרזרבה": env => { env.mailQuota.left = 8; },
  "המכסה בין הרזרבות (קודים כן, 'כבר קיים' לא)": env => { env.mailQuota.left = 15; },
  "תקציב מיילים שעתי מלא": env => setCfg(env, "REG_MAILS_PER_HOUR", 0),
  "תקציב מיילים יומי מלא": env => setCfg(env, "REG_MAILS_PER_DAY", 0),
  "שאילתות Wix מלאות": env => setCfg(env, "REG_WIX_PER_HOUR", 0),
  "מכסת קודים יומית לכתובת מלאה": env => setCfg(env, "REG_MAILS_PER_EMAIL_DAY", 0),
  "Wix נופל": env => { env.fail.wix = 500; },
  "בלי מפתח Wix": env => { delete env.props.WIX_API_KEY; },
};
test("הרשמה — אין אורקל (n=1/2/7/13/14): סדרת תשובות זהה לכתובת עם כרטיס, עם חשבון קיים ובלי כלום — גם בכשל מייל, כשל קריאת מכסה, מכסה נמוכה וחריגת כל מכסה כללית", () => {
  for (const [title, perturb] of Object.entries(ORACLE_SCENARIOS)) {
    const seqs = ["holder@example.com", "acct@example.com", "nobody@example.com"].map(email => { const env = oracleWorld(); perturb(env); return Array.from({ length: 7 }, () => regAns(env, email)); });
    assert.deepEqual(seqs[0], seqs[2], title + ": כתובת עם כרטיס שונה מכתובת בלי");
    assert.deepEqual(seqs[1], seqs[2], title + ": כתובת עם חשבון שונה מכתובת בלי");
  }
  // ובסדרה הרגילה: 5 תשובות ok ואז rate לכולם
  const env = oracleWorld(); assert.deepEqual(Array.from({ length: 7 }, () => regAns(env, "holder@example.com")).map(x => x.error || "ok"), ["ok", "ok", "ok", "ok", "ok", "rate", "rate"]);
});

test("הרשמה — כתובת נעולה (10 כשלונות קוד) אינה מובחנת מכתובת בלי כרטיס גם כש-Wix נופל או שמכסת Wix מלאה (n=1/13)", () => {
  const { env } = calmWix(); addOrder(env, { email: "holder@example.com" });
  const rk = email => vm.runInContext("regKey_(" + JSON.stringify(email) + ")", env.sandbox);
  env.props[rk("holder@example.com")] = JSON.stringify({ f: 10, fx: env.now() + 3 * HOUR, exp: 0, tries: 0 });
  const both = () => [regAns(env, "holder@example.com"), regAns(env, "nobody@example.com")];
  let [a, b] = both(); assert.deepEqual(a, b); assert.deepEqual(a, { ok: true, sent: true });
  env.fail.wix = 500; [a, b] = both(); assert.deepEqual(a, b); assert.equal(a.error, "wix_down", "הנעולה לא מדלגת על שאילתת Wix — אחרת כשל Wix היה מגלה אותה");
  env.fail.wix = 0; setCfg(env, "REG_WIX_PER_HOUR", 0); [a, b] = both(); assert.deepEqual(a, b); assert.equal(a.error, "rate"); assert.equal(a.scope, "all");
  assert.equal(nonNotice(env).length, 0);
  assert.deepEqual(notices(env).map(m => m.to), ["nobody@example.com"], "רק בבקשה הראשונה (Wix עבד) נשלחה 'לא נמצא כרטיס', ורק לכתובת בלי כרטיס — לא לנעולה, ולא כש-Wix נופל או מכסת Wix מלאה");
});

test("תקציב מיילי ההרשמה (n=1/2/14): נספר רק על מיילים שיצאו בפועל; חריגה שעתית ויומית = אותה תשובה לכולם; שעה/יום חדשים משחררים", () => {
  const { env } = calmWix(); setCfg(env, "REG_MAILS_PER_HOUR", 3); setCfg(env, "REG_MAILS_PER_DAY", 5);
  for (const n of "abcdef") addOrder(env, { email: n + "@example.com" });
  for (let i = 0; i < 20; i++) regAns(env, "junk" + i + "@attacker.example");
  env.fail.mail = true; regAns(env, "a@example.com"); regAns(env, "b@example.com"); env.fail.mail = false;     // כשלי שליחה אינם נספרים
  assert.equal(env.props.REG_MAILS, undefined);
  for (const n of "abc") assert.deepEqual(regAns(env, n + "@example.com"), { ok: true, sent: true });
  assert.equal(nonNotice(env).length, 3);
  const busy = regAns(env, "d@example.com"), junk = regAns(env, "junk99@attacker.example");
  assert.deepEqual(busy, junk, "תשובה אחידה לכתובת עם כרטיס ולכתובת בלי"); assert.deepEqual([busy.ok, busy.error, busy.scope], [false, "rate", "all"]);
  assert.equal(nonNotice(env).length, 3, "החריגה לא שלחה ולא כתבה קוד"); assert.ok(!env.props[vm.runInContext("regKey_('d@example.com')", env.sandbox)]);
  env.advance(61 * 60000);                                                // שעה חדשה
  assert.deepEqual(regAns(env, "d@example.com"), { ok: true, sent: true }); assert.deepEqual(regAns(env, "e@example.com"), { ok: true, sent: true });
  assert.equal(nonNotice(env).length, 5);
  assert.equal(regAns(env, "f@example.com").error, "rate", "התקציב היומי (5) מלא גם בשעה חדשה"); assert.equal(regAns(env, "junk100@attacker.example").error, "rate");
  env.advance(24 * HOUR);
  assert.deepEqual(regAns(env, "f@example.com"), { ok: true, sent: true }); assert.equal(nonNotice(env).length, 6);
});

test("שאילתות Wix (n=1/13): מכסה כללית בשעה — חריגה היא אותה תשובה לכולם, לא צורכת מכסת כתובת ולא שולחת מייל; שעה חדשה משחררת", () => {
  const { env } = calmWix(); setCfg(env, "REG_WIX_PER_HOUR", 10); addOrder(env, { email: "holder@example.com" });
  for (let i = 0; i < 10; i++) regAns(env, "junk" + i + "@attacker.example");
  assert.equal(env.wix.calls.length, 10);
  const h = regAns(env, "holder@example.com"), n = regAns(env, "nobody@example.com");
  assert.deepEqual(h, n); assert.deepEqual([h.ok, h.error, h.scope], [false, "rate", "all"]); assert.match(h.message, /המגבלה אינה אישית/);
  assert.equal(env.wix.calls.length, 10, "הבקשות שנדחו לא שאלו את Wix"); assert.equal(nonNotice(env).length, 0);
  env.advance(61 * 60000);
  for (let i = 0; i < 5; i++) assert.ok(regAns(env, "holder@example.com").ok, "מכסת הכתובת לא נצרכה בבקשות שנדחו, i=" + i);
  assert.equal(nonNotice(env).length, 5);
});

test("'כבר קיים חשבון' (n=2/14): לכל היותר פעם ב-24 שעות לכתובת (חותמת ב-Properties) ולא מפריע לקודי חידוש — והתשובה תמיד זהה", () => {
  const { env } = calmWix(); pilotUser(env, "acct@example.com", "acct.user");
  const existsMails = () => env.mails.filter(m => /כבר קיים חשבון/.test(m.subject)).length, mk = vm.runInContext("mailRecKey_('acct@example.com')", env.sandbox);
  for (let i = 0; i < 3; i++) assert.deepEqual(regAns(env, "acct@example.com"), { ok: true, sent: true });
  assert.equal(existsMails(), 1, "שלוש בקשות באותה שעה — הודעה אחת");
  assert.ok(JSON.parse(env.props[mk]).x > 0, "חותמת ב-Script Properties (המטמון מוגבל ל-6 שעות)");
  env.advance(7 * HOUR); regAns(env, "acct@example.com"); assert.equal(existsMails(), 1, "גם אחרי 7 שעות (מעבר לחיי מטמון) — עדיין לא");
  env.advance(18 * HOUR); assert.deepEqual(regAns(env, "acct@example.com"), { ok: true, sent: true }); assert.equal(existsMails(), 2, "אחרי 24 שעות — שוב");
  // כרטיס חדש = חידוש: הקוד יוצא מיד, בלי קשר לחותמת
  addOrder(env, { email: "acct@example.com" }); assert.ok(regAns(env, "acct@example.com").ok);
  assert.match(env.mails[env.mails.length - 1].subject, /קוד לחידוש המנוי.*: \d{6}/); assert.equal(existsMails(), 2);
});

test("'כבר קיים חשבון' (n=2/14): הודעת נימוס בלבד — מתחת לרזרבת העותקים היא מדולגת בשקט (אותה תשובה כמו לכתובת בלי חשבון), וקודי הרשמה עדיין עוברים מעל רזרבת ההרשמה", () => {
  const { env } = calmWix(); pilotUser(env, "acct@example.com", "acct.user"); addOrder(env, { email: "holder@example.com" });
  const existsMails = () => env.mails.filter(m => /כבר קיים חשבון/.test(m.subject)).length;
  env.mailQuota.left = 15;                                              // מעל רזרבת ההרשמה (8), מתחת לרזרבת העותקים (20)
  assert.deepEqual(regAns(env, "acct@example.com"), regAns(env, "nobody@example.com")); assert.equal(existsMails(), 0, "לא נשלחה");
  assert.deepEqual(regAns(env, "holder@example.com"), { ok: true, sent: true }); assert.match(env.mails[env.mails.length - 1].subject, /קוד הרשמה/, "קוד כן יצא");
  env.mailQuota.left = 21;                                              // 1 + רזרבת העותקים
  regAns(env, "acct@example.com"); assert.equal(existsMails(), 1, "מעל הרזרבה — נשלחה");
  assert.equal(env.mailQuota.left, 20);
});

test("כשל שליחה ב-regStart (n=7): MailApp זורק בכל ענף — אותה תשובה לכולם, רשומת הקוד הקודמת (מוני כשלונות וקוד תקף) חוזרת במקום להימחק, והתקציב לא נצרך", () => {
  const { env } = calmWix(); addOrder(env, { email: "holder@example.com" }); pilotUser(env, "acct@example.com", "acct.user");
  const rk = vm.runInContext("regKey_('holder@example.com')", env.sandbox), mk = vm.runInContext("mailRecKey_('acct@example.com')", env.sandbox);
  assert.ok(regAns(env, "holder@example.com").ok); const code1 = codeFrom(env);
  for (let i = 0; i < 3; i++) assert.equal(env.call({ action: "regFinish", email: "holder@example.com", code: "000000", user: "h.user", pass: "holder-pass-1234" }).error, "bad_code");
  const prevRaw = env.props[rk], budget = env.props.REG_MAILS, mBefore = env.props[mk]; assert.equal(JSON.parse(prevRaw).f, 3);
  env.fail.mail = true;
  const h = regAns(env, "holder@example.com"), a = regAns(env, "acct@example.com"), n = regAns(env, "nobody@example.com");
  assert.deepEqual([h, a], [n, n]); assert.deepEqual(n, { ok: true, sent: true });
  assert.equal(env.props[rk], prevRaw, "רשומת הקוד הקודמת (כולל מונה הכשלונות) חזרה כפי שהייתה");
  assert.equal(env.props[mk], mBefore, "גם חותמת 'כבר קיים' לא נכתבה — אחרי שהמייל יעבוד ההודעה תצא"); assert.equal(env.props.REG_MAILS, budget, "התקציב לא נצרך");
  env.fail.mail = false;
  const fin = env.call({ action: "regFinish", email: "holder@example.com", code: code1, user: "h.user", pass: "holder-pass-1234" });
  assert.ok(fin.ok, "הקוד הקודם עדיין תקף: " + JSON.stringify(fin));
  // בלי רשומה קודמת: הכשל לא משאיר רשומת קוד
  addOrder(env, { email: "second@example.com" }); env.fail.mail = true;
  assert.deepEqual(regAns(env, "second@example.com"), n); assert.ok(!env.props[vm.runInContext("regKey_('second@example.com')", env.sandbox)]);
  env.fail.mail = false; assert.ok(regAns(env, "second@example.com").ok); assert.match(env.mails[env.mails.length - 1].subject, /קוד הרשמה/);
});

test("כשל קריאת מכסה (n=7): מכסה שחוזרת null / ריקה / NaN / טקסט היא 'לא ידוע' ולא 0 — ההרשמה לא ננעלת; ו-MailApp שזורק כשהמכסה באמת נגמרה לא מבדיל כתובות", () => {
  const { env } = calmWix(); addOrder(env, { email: "holder@example.com" });
  for (const bad of [null, undefined, "", NaN, "5"]) {
    env.sandbox.MailApp.getRemainingDailyQuota = () => bad;
    assert.equal(env.run("showMailQuota"), null, "ערך לא מספרי = לא ידוע: " + String(bad));
    assert.ok(regAns(env, "nobody" + String(bad) + "@example.com").ok);
  }
  env.sandbox.MailApp.getRemainingDailyQuota = () => null;
  assert.deepEqual(regAns(env, "holder@example.com"), { ok: true, sent: true }); assert.equal(nonNotice(env).length, 1, "קוד יצא למרות שהמכסה לא ידועה");
  // הקריאה נכשלת והמכסה בפועל 0: MailApp זורק — אותה תשובה לכולם (ולא error:'server' רק לבעלי כרטיס)
  const { env: e2 } = calmWix(); addOrder(e2, { email: "holder@example.com" }); e2.fail.quotaCall = true; e2.mailQuota.left = 0;
  const h = regAns(e2, "holder@example.com"), n = regAns(e2, "nobody@example.com");
  assert.deepEqual(h, n); assert.deepEqual(n, { ok: true, sent: true }); assert.equal(e2.mails.length, 0);
});

test("מכסת קודים יומית לכתובת (n=2/14): מעבר ל-REG_MAILS_PER_EMAIL_DAY קוד לא נשלח — בשקט ובאותה תשובה — כך שכתובת אחת לא צורכת את התקציב הכללי ולא מוצפת", () => {
  const { env } = calmWix(); setCfg(env, "REG_MAILS_PER_EMAIL_DAY", 2); addOrder(env, { email: "victim@example.com" });
  const sendAt = () => { const r = regAns(env, "victim@example.com"); env.advance(61 * 60000); return r; };
  assert.deepEqual([sendAt(), sendAt(), sendAt(), sendAt()], Array(4).fill({ ok: true, sent: true }));
  assert.equal(nonNotice(env).length, 2, "שני קודים ביום, והשאר נדחו בשקט"); assert.equal(JSON.parse(env.props.REG_MAILS).n, 2, "רק מיילים שיצאו נספרים");
  assert.deepEqual(regAns(env, "nobody@example.com"), { ok: true, sent: true });
  env.advance(24 * HOUR); sendAt(); assert.equal(nonNotice(env).length, 3, "יום חדש — שוב");
});

/* ===== הודעת "לא נמצא כרטיס" (regStart): כתובת בלי כרטיס זכאי ובלי חשבון, אחרי ששאילתת Wix הצליחה ===== */
// הנוסח שאושר, מילה במילה (נפרד מהקוד בכוונה — טעות בקוד תיתפס כאן). ״ = ״, מקף ארוך = —
const NT = {
  hi: "שלום,",
  p1: "ביקשתם להירשם לבקשות טיסה בכתובת הזו. בדקנו את הרישומים ולא נמצא כרטיס ששולם עבור ״בקשת אישורי טיסה״.",
  p2: "ייתכן שנרשמתם רק למפת הנוט״מים — היא אינה כוללת בקשות טיסה, שמיועדות למטיסים מסחריים ודורשות רכישה נפרדת של הכרטיס.",
  benefit: "הצטרפות למערכת בקשות הטיסה מאפשרת להכין ולהגיש בקשות לסגירה אווירית בקלות ובמהירות, עם פחות בירוקרטיה. המערכת בודקת מראש אזורי איסור, נוטמים ומכשולים באזור, ובכך מסייעת למנוע תאונות שנובעות מחוסר ידיעה.",
  label: "לרכישת הכרטיס והצטרפות",
  member: ", ושהכרטיס נרכש כשאתם מחוברים כחברים רשומים באתר",
};
const ntTail = (member, support) => "אם כבר רכשתם את הכרטיס, ודאו שהמייל שהקלדתם הוא מייל הרכישה" + (member ? NT.member : "") + "." + (support ? " לשאלות: " + support : "");
const ntBody = (url, tail) => [NT.hi, "", NT.p1, "", NT.p2, "", NT.benefit, "", ...(url ? [NT.label + ": " + url, ""] : []), tail].join("\n");
const ntRtl = '<div dir="rtl" style="direction:rtl;text-align:right;';
const ntNoTicketEnv = () => { const r = calmWix(); addOrder(r.env, { email: "holder@example.com" }); return r.env; };
const ntRun = (env, email) => { const n = env.mails.length; assert.deepEqual(regAns(env, email), { ok: true, sent: true }, email); return env.mails.slice(n); };
const ntLedger = env => env.props.REG_NOTICKET === undefined ? [] : JSON.parse(env.props.REG_NOTICKET).l;

test("הודעת 'לא נמצא כרטיס': כתובת בלי כרטיס זכאי ובלי חשבון מקבלת מייל RTL בנוסח המאושר — לכתובת שהוקלדה בלבד, בשם הארגון, 'השב ל' כתובת הארגון, כפתור https אחד, ובלי כתובת הארגון בגוף", () => {
  const env = ntNoTicketEnv(), url = vm.runInContext("CFG.RENEW_URL", env.sandbox), senderName = vm.runInContext("CFG.SENDER_NAME", env.sandbox);
  const sent = ntRun(env, " Nobody@Example.com ");
  assert.equal(sent.length, 1); const m = sent[0];
  assert.deepEqual(Object.keys(m).sort(), ["body", "htmlBody", "name", "replyTo", "subject", "to"], "אין שדות נמענים נוספים (cc / bcc)");
  assert.equal(m.to, "nobody@example.com"); assert.equal(m.name, senderName); assert.equal(m.replyTo, ORG);
  assert.equal(m.subject, NOTICKET_SUBJECT);
  assert.equal(m.body, ntBody(url, ntTail(true, "info@icd.org.il")), "גוף הטקסט הרגיל (גיבוי) — הנוסח המאושר בלבד");
  // HTML: מימין לשמאל, פסקאות, כפתור אחד שכתובתו RENEW_URL, בלי כלום מעבר ל-div / br / a
  const h = m.htmlBody;
  assert.ok(h.startsWith(ntRtl) && h.endsWith("</div>") && h.includes('dir="rtl"'), h);
  assert.equal((h.match(/<a[\s>]/g) || []).length, 1, "כפתור אחד בלבד");
  assert.equal((h.match(/href=/g) || []).length, 1);
  assert.ok(h.includes('<a href="' + url + '" target="_blank" rel="noopener noreferrer" style="'), "כתובת הכפתור = RENEW_URL, בלשונית חדשה, עם noopener noreferrer");
  assert.ok(h.includes(">" + NT.label + "</a>"), "תווית הכפתור");
  assert.ok(url.startsWith("https://"));
  assert.deepEqual([...new Set([...h.matchAll(/<\/?([a-z0-9]+)/gi)].map(x => x[1].toLowerCase()))].sort(), ["a", "br", "div"], "בלי סקריפט / תמונה / רשימה");
  for (const p of [NT.hi, NT.p1, NT.p2, NT.benefit, ntTail(true, "info@icd.org.il")]) assert.ok(h.includes(p), "ב-HTML: " + p.slice(0, 30));
  assert.ok(h.indexOf(NT.benefit) < h.indexOf("<a ") && h.indexOf("<a ") < h.indexOf("אם כבר רכשתם"), "סדר: תועלת, כפתור, ואז 'אם כבר רכשתם'");
  // כתובת הארגון והבעלים לעולם לא בגוף / בנושא / בכותרת השולח; רק ב'השב ל'. ובנוסח פונה למטיס: בלי 'מנהל המערכת'
  for (const field of ["subject", "body", "htmlBody", "to", "name"]) assert.ok(!/office@icd\.org\.il|owner@icd\.test/i.test(m[field]) && !/מנהל המערכת/.test(m[field]), field);
  assert.ok(m.htmlBody.includes("info@icd.org.il") && m.body.includes("info@icd.org.il"), "כתובת התמיכה");
  assert.equal(env.props.REG_MAILS, undefined, "לא נספר בתקציב מיילי ההרשמה (קודים)");
});

test("הודעת 'לא נמצא כרטיס': ההסתייגות על חברות באתר רק כש-REQUIRE_MEMBER; כתובת התמיכה נדפסת רק אם תקינה ואינה כתובת הארגון; 'השב ל' נופל לכתובת הבעלים וגם היא לא בגוף", () => {
  const env = ntNoTicketEnv(), url = vm.runInContext("CFG.RENEW_URL", env.sandbox);
  const body = (email, member, support) => { const [m] = ntRun(env, email); assert.equal(m.body, ntBody(url, ntTail(member, support)), email); assert.ok(m.htmlBody.includes(ntTail(member, support)), email); return m; };
  body("a1@example.com", true, "info@icd.org.il");
  setCfg(env, "REQUIRE_MEMBER", false); body("a2@example.com", false, "info@icd.org.il");
  setCfg(env, "REQUIRE_MEMBER", true);
  setCfg(env, "SUPPORT_EMAIL", ""); body("a3@example.com", true, "");
  setCfg(env, "SUPPORT_EMAIL", "not an address"); body("a4@example.com", true, "");
  setCfg(env, "SUPPORT_EMAIL", ORG); const m5 = body("a5@example.com", true, ""); assert.ok(!JSON.stringify([m5.subject, m5.body, m5.htmlBody]).includes(ORG), "כתובת הארגון לא מודפסת גם אם הוגדרה בטעות כתובת תמיכה");
  setCfg(env, "SUPPORT_EMAIL", "info@icd.org.il"); setCfg(env, "ADMIN_COPY_TO", "");
  const m6 = body("a6@example.com", true, "info@icd.org.il"); assert.equal(m6.replyTo, "owner@icd.test", "כתובת הארגון ריקה: נופלים לכתובת הבעלים, כמו בשאר מיילי המערכת");
  assert.ok(!JSON.stringify([m6.subject, m6.body, m6.htmlBody]).includes("owner@icd.test"));
});

test("הודעת 'לא נמצא כרטיס': גם כרטיס ששולם בלי חברות באתר אינו 'כרטיס זכאי' — הודעה עם ההסתייגות על חברות; ועם כרטיס זכאי יוצא קוד ולא הודעה", () => {
  const env = ntNoTicketEnv();
  addOrder(env, { email: "visitor@example.com", memberId: "" });
  const [m] = ntRun(env, "visitor@example.com"); assert.equal(m.subject, NOTICKET_SUBJECT); assert.ok(m.body.includes(NT.member.slice(2)));
  const [c] = ntRun(env, "holder@example.com"); assert.match(c.subject, /^קוד הרשמה לבקשות טיסה: \d{6}$/);
  setCfg(env, "REQUIRE_MEMBER", false);                                        // בלי הדרישה — הכרטיס של visitor זכאי
  const [c2] = ntRun(env, "visitor@example.com"); assert.match(c2.subject, /^קוד הרשמה/, "כרטיס זכאי = קוד, לא הודעה (גם לכתובת שכבר קיבלה הודעה)");
});

test("הודעת 'לא נמצא כרטיס': כפתור רק עם RENEW_URL תקין ב-https — כתובת אחרת/מסוכנת = בלי כפתור וגם בלי הכתובת בגוף הטקסט; המייל עדיין יוצא; כתובת תקינה עוברת escape ב-HTML", () => {
  const env = ntNoTicketEnv(); let i = 0; setCfg(env, "REG_NOTICKET_PER_HOUR", 1000);
  const bad = ["http://www.icd.org.il/x", "javascript:alert(1)", "//www.icd.org.il/x", "ftp://x.example/z", "https://", "https:///x", 'https://evil.example/"><script>alert(1)</script>', "https://evil.example/x'onmouseover='y",
    "https://evil.example/a b", "https://u:p@evil.example/", "https://u:80@evil.example/", "https://evil.example/א", "https://evil.example/\\x", "https://evil.example/<x>", "", null, 12345, "https://" + "a".repeat(400) + ".com"];
  for (const u of bad) {
    setCfg(env, "RENEW_URL", u);
    const [m] = ntRun(env, "bad" + ++i + "@example.com");
    assert.ok(m, String(u).slice(0, 40)); assert.equal(m.subject, NOTICKET_SUBJECT);
    assert.ok(!/<a[\s>]|href|<script|javascript/i.test(m.htmlBody), "אין כפתור / קישור: " + String(u).slice(0, 40));
    assert.equal(m.body, ntBody("", ntTail(true, "info@icd.org.il")), "בלי שורת הכפתור והכתובת בטקסט: " + String(u).slice(0, 40));
    assert.ok(m.htmlBody.includes(NT.benefit) && m.htmlBody.includes("אם כבר רכשתם"), "שאר הנוסח נשאר");
  }
  setCfg(env, "RENEW_URL", "https://www.icd.org.il/events-1/x?a=1&b=2#f");
  let [m] = ntRun(env, "good1@example.com");
  assert.ok(m.htmlBody.includes('href="https://www.icd.org.il/events-1/x?a=1&amp;b=2#f"'), "escape של & ב-HTML"); assert.ok(m.body.includes("\nhttps://www.icd.org.il/events-1/x?a=1&b=2#f\n") || m.body.includes(NT.label + ": https://www.icd.org.il/events-1/x?a=1&b=2#f"));
  setCfg(env, "RENEW_URL", "https://icd.org.il");
  [m] = ntRun(env, "good2@example.com"); assert.equal((m.htmlBody.match(/<a[\s>]/g) || []).length, 1); assert.ok(m.htmlBody.includes('href="https://icd.org.il"'));
});

test("הודעת 'לא נמצא כרטיס': אותה תשובה לכתובת עם כרטיס, עם חשבון, בלי כלום ומוגבלת — וכל ענף שלא נדחה שולח בדיוק מייל אחד מסוגו (קוד / 'כבר קיים חשבון' / 'לא נמצא כרטיס'), בלי שינוי בשניים הראשונים", () => {
  const env = ntNoTicketEnv(); pilotUser(env, "acct@example.com", "acct.user"); env.mails.length = 0; env.advance(61 * 60000);
  const kind = m => isNotice(m) ? "notice" : /^כבר קיים חשבון/.test(m.subject) ? "exists" : /^קוד הרשמה/.test(m.subject) ? "code" : "other";
  const one = email => { const sent = ntRun(env, email); return sent.map(kind); };
  assert.deepEqual(one("holder@example.com"), ["code"]);
  assert.deepEqual(one("acct@example.com"), ["exists"]);
  assert.deepEqual(one("nobody@example.com"), ["notice"]);
  assert.deepEqual(one("nobody@example.com"), [], "מוגבלת (כבר קיבלה): אותה תשובה, בלי מייל");
  assert.deepEqual(one("acct@example.com"), [], "'כבר קיים חשבון' מוגבלת כמו קודם");
  assert.deepEqual(env.mails.map(kind), ["code", "exists", "notice"]);
  const [code, exists, notice] = env.mails;
  for (const [m, to] of [[code, "holder@example.com"], [exists, "acct@example.com"]]) { assert.deepEqual(Object.keys(m).sort(), ["body", "name", "replyTo", "subject", "to"], "מיילי הקוד ו'כבר קיים' ללא htmlBody (ללא שינוי)"); assert.equal(m.to, to); assert.equal(m.replyTo, ORG); }
  assert.match(code.body, /^שלום,\n\nהקוד שלך להרשמה לבקשות טיסה: \d{6}\nהקוד תקף ל-15 דקות\. אם לא ביקשת — אפשר להתעלם מהמייל\.\n\nצוות הארגון הישראלי לרחפנים$/);
  assert.equal(exists.subject, "כבר קיים חשבון לבקשות טיסה בכתובת הזו"); assert.match(exists.body, /^שלום,\n\nכבר קיים חשבון בבקשות טיסה המשויך לכתובת הזו\. שם המשתמש: acct\.user\n/); assert.ok(exists.body.includes("info@icd.org.il") && !exists.body.includes(ORG));
  assert.equal(notice.to, "nobody@example.com");
  // והתשובות זהות גם אחרי שהתקציב והמכסות מלאים
  setCfg(env, "REG_NOTICKET_PER_HOUR", 0); setCfg(env, "REG_NOTICKET_PER_DAY", 0);
  for (const e of ["holder@example.com", "acct@example.com", "nobody@example.com", "other-nobody@example.com"]) assert.deepEqual(regAns(env, e), { ok: true, sent: true });
});

test("הודעת 'לא נמצא כרטיס': נכשל סגור — לא נשלחת כש-Wix לא מוגדר, נופל או מחזיר שגיאה (בלי טענה שווא 'אין כרטיס'); ורק כש-Wix עונה היא יוצאת", () => {
  const a = bootstrapped();                                                      // בלי WIX_API_KEY
  assert.equal(a.env.call({ action: "regStart", email: "nobody@example.com" }).error, "not_configured");
  assert.equal(a.env.mails.length, 0); assert.equal(a.env.props.REG_NOTICKET, undefined);
  const { env } = calmWix();
  for (const code of [500, 401, 404, 429]) { env.fail.wix = code; assert.equal(env.call({ action: "regStart", email: "nobody@example.com" }).error, "wix_down", String(code)); }
  assert.equal(env.mails.length, 0); assert.equal(env.props.REG_NOTICKET, undefined, "גם לא נרשם בספר ההודעות");
  env.fail.wix = 0; delete env.props.WIX_API_KEY;
  assert.equal(env.call({ action: "regStart", email: "nobody@example.com" }).error, "not_configured"); assert.equal(env.mails.length, 0);
  env.props.WIX_API_KEY = "test-key"; env.advance(61 * 60000);                  // שעה חדשה: מכסת הכתובת (5 בשעה) מתאפסת
  const sent = ntRun(env, "nobody@example.com"); assert.equal(sent.length, 1, "Wix חזר: ההודעה יוצאת (לא נחסמה בגלל הניסיונות הקודמים)"); assert.equal(sent[0].subject, NOTICKET_SUBJECT);
});

test("הודעת 'לא נמצא כרטיס': לכל היותר אחת ב-24 שעות לכתובת (גם אחרי שהמטמון פג, ובלי רגישות לאותיות / רווחים) — ושוב אחרי החלון; הספר ב-Script Properties", () => {
  const env = ntNoTicketEnv(), N = () => notices(env).length;
  ntRun(env, "nobody@example.com"); assert.equal(N(), 1);
  assert.ok(ntLedger(env).length === 1, "נרשם ב-Script Properties (המטמון מוגבל ל-6 שעות)");
  assert.deepEqual(ntRun(env, "NOBODY@example.com "), [], "אותה כתובת (נורמלית) באותה שעה");
  env.advance(61 * 60000); assert.deepEqual(ntRun(env, "nobody@example.com"), []);
  env.advance(7 * HOUR); assert.deepEqual(ntRun(env, "nobody@example.com"), [], "אחרי 8 שעות — מעבר לחיי המטמון — עדיין לא");
  env.advance(15 * HOUR + 50 * 60000); assert.deepEqual(ntRun(env, "nobody@example.com"), [], "23 שעות ו-51 דקות מהראשונה");
  assert.equal(N(), 1);
  env.advance(11 * 60000); assert.equal(ntRun(env, "nobody@example.com").length, 1, "אחרי 24 שעות — שוב"); assert.equal(N(), 2);
  assert.equal(ntRun(env, "someone.else@example.com").length, 1, "כתובת אחרת לא הושפעה");
});

test("הודעת 'לא נמצא כרטיס': תקציב שעתי ויומי משלה (REG_NOTICKET_PER_HOUR / PER_DAY, חלון מתגלגל) — חריגה = דילוג בשקט באותה תשובה, ושעה/יממה חולפות משחררות", () => {
  const env = ntNoTicketEnv(); setCfg(env, "REG_NOTICKET_PER_HOUR", 3); setCfg(env, "REG_NOTICKET_PER_DAY", 5);
  const to = (...a) => a.map(x => x + "@example.com");
  const run = (...a) => a.flatMap(x => ntRun(env, x + "@example.com")).map(m => m.to);
  assert.deepEqual(run("a", "b", "c", "d", "e"), to("a", "b", "c"), "3 בשעה; השאר נדחו בשקט");
  env.advance(61 * 60000);
  assert.deepEqual(run("d", "e", "f"), to("d", "e"), "שעה חדשה: עוד שתיים עד תקרת היום (5); f נדחתה");
  env.advance(23 * HOUR);                                                      // 24 שעות ודקה מהשליחות הראשונות
  assert.deepEqual(run("f", "g", "h", "i"), to("f", "g", "h"), "היממה הראשונה חלפה (נשארו d, e): שלוש שוב עד תקרת השעה; i נדחתה");
  assert.equal(env.props.REG_MAILS, undefined, "ההודעות לא נספרו בתקציב מיילי ההרשמה"); assert.equal(env.mails.length, 8);
});

test("הודעת 'לא נמצא כרטיס': מיצוי התקציב שלה (גם 100 כתובות בלי כרטיס) לא חוסם קודי הרשמה ו'כבר קיים חשבון', ואינו צורך את תקציב הקודים (ובקשות 'עמוס' גורפות לא שולחות אותה)", () => {
  const { env } = calmWix(); pilotUser(env, "acct@example.com", "acct.user"); env.mails.length = 0; env.advance(61 * 60000);
  const codesBefore = JSON.parse(env.props.REG_MAILS).n;                       // הקוד של ההרשמה של acct
  for (let i = 0; i < 100; i++) regAns(env, "junk" + i + "@attacker.example");
  assert.equal(notices(env).length, 20, "REG_NOTICKET_PER_HOUR = 20");
  for (let i = 0; i < 100; i++) addOrder(env, { email: "pilot" + i + "@example.com" });
  for (let i = 0; i < 100; i++) assert.deepEqual(regAns(env, "pilot" + i + "@example.com"), { ok: true, sent: true });
  assert.equal(nonNotice(env).length, 100, "כל 100 הקודים יצאו"); assert.equal(JSON.parse(env.props.REG_MAILS).n, codesBefore + 100, "רק הקודים נספרו בתקציב ההרשמה");
  assert.deepEqual(ntRun(env, "acct@example.com").map(m => m.subject), ["כבר קיים חשבון לבקשות טיסה בכתובת הזו"], "'כבר קיים חשבון' עובדת");
  assert.equal(notices(env).length, 20, "ותקציב ההודעות עדיין מלא");
  // תקציב הקודים מלא: כל התשובות 'עמוס' לפני שאילתת Wix — ולכן גם לא נשלחת הודעה
  setCfg(env, "REG_MAILS_PER_HOUR", 0); const n = env.mails.length;
  assert.equal(regAns(env, "fresh@example.com").error, "rate"); assert.equal(env.mails.length, n);
});

test("הודעת 'לא נמצא כרטיס': מכבדת את MAIL_QUOTA_RESERVE — מתחת לרזרבת העותקים היא מדולגת בשקט (ולא נרשמת), וקודי הרשמה עדיין יוצאים", () => {
  const env = ntNoTicketEnv();
  env.mailQuota.left = 20;                                                     // 1 + רזרבה (20) = 21 נדרשים
  assert.deepEqual(ntRun(env, "nobody@example.com"), []); assert.equal(env.mailQuota.left, 20); assert.equal(env.props.REG_NOTICKET, undefined, "דילוג לפני הרישום");
  const [c] = ntRun(env, "holder@example.com"); assert.match(c.subject, /^קוד הרשמה/, "קוד כן (רזרבת הקודים 8)"); assert.equal(env.mailQuota.left, 19);
  env.mailQuota.left = 21; assert.equal(ntRun(env, "nobody@example.com").length, 1, "מעל הרזרבה — נשלחה (ולא נחסמה בגלל הניסיון שדולג)"); assert.equal(env.mailQuota.left, 20);
  env.mailQuota.left = 15; assert.deepEqual(ntRun(env, "someone@example.com"), []);
});

test("הודעת 'לא נמצא כרטיס': נרשמת רק אם יצאה — MailApp זורק = אותה תשובה, בלי רישום ובלי צריכת תקציב; ואם אי אפשר לרשום, לא שולחים (נכשל סגור)", () => {
  const env = ntNoTicketEnv(); setCfg(env, "REG_NOTICKET_PER_HOUR", 1);
  env.fail.mail = true; assert.deepEqual(ntRun(env, "a@example.com"), []); assert.equal(env.props.REG_NOTICKET, undefined, "הרישום שנכתב לפני השליחה חזר אחורה");
  env.fail.mail = false; assert.equal(ntRun(env, "a@example.com").length, 1, "הניסיון הכושל לא נחשב: לא תקציב ולא חותמת לכתובת");
  assert.deepEqual(ntRun(env, "b@example.com"), [], "התקציב (1) נצרך רק על מה שיצא");
  const ledger = env.props.REG_NOTICKET; setCfg(env, "REG_NOTICKET_PER_HOUR", 5);
  env.fail.mail = true; assert.deepEqual(ntRun(env, "c@example.com"), []); assert.equal(env.props.REG_NOTICKET, ledger, "הספר הקודם חזר כפי שהיה");
  env.fail.mail = false;
  const real = env.sandbox.PropertiesService.getScriptProperties;
  env.sandbox.PropertiesService.getScriptProperties = () => { const p = real(); return { ...p, setProperty: (k, v) => { if (k === "REG_NOTICKET") throw new Error("props full"); return p.setProperty(k, v); } }; };
  assert.deepEqual(ntRun(env, "d@example.com"), [], "הרישום נכשל — לא נשלח מייל שלא ניתן להגביל");
  env.sandbox.PropertiesService.getScriptProperties = real;
  assert.equal(ntRun(env, "d@example.com").length, 1);
});

test("הודעת 'לא נמצא כרטיס': הספר קטן ומגזים את עצמו — מאפיין אחד, גיבובים בלבד (בלי כתובות), בלי מאפיין לכל כתובת זבל, ישנים נשמטים, פגום מתעלמים, ותקרת 300 רשומות מתחת ל-9KB", () => {
  const env = ntNoTicketEnv();
  for (const n of "abc") ntRun(env, n + "@example.com");
  assert.equal(ntLedger(env).length, 3); for (const e of ntLedger(env)) assert.match(e, /^[0-9a-f]{10}:\d{10}$/);
  assert.ok(!/example|@/.test(env.props.REG_NOTICKET), "אין כתובות בספר");
  assert.deepEqual(Object.keys(env.props).filter(k => /^[MR]:/.test(k)), [], "לא נוצר M: / R: לכתובות בלי כרטיס");
  env.advance(25 * HOUR); ntRun(env, "d@example.com"); assert.equal(ntLedger(env).length, 1, "הישנות נגזמו");
  env.props.REG_NOTICKET = "not json"; assert.equal(ntRun(env, "e@example.com").length, 1); assert.equal(ntLedger(env).length, 1);
  env.props.REG_NOTICKET = JSON.stringify({ l: ["zz", 5, null, "0123456789:1"] }); assert.equal(ntRun(env, "f@example.com").length, 1); assert.equal(ntLedger(env).length, 1, "רשומות פגומות / ישנות נשמטות");
  setCfg(env, "REG_NOTICKET_PER_HOUR", 100000); setCfg(env, "REG_NOTICKET_PER_DAY", 100000);
  for (let i = 0; i < 310; i++) regAns(env, "bulk" + i + "@example.com");
  assert.equal(ntLedger(env).length, 300, "תקרת רשומות"); assert.ok(env.props.REG_NOTICKET.length < 9000, "מתחת לתקרת מאפיין בודד: " + env.props.REG_NOTICKET.length);
});

test("הודעת 'לא נמצא כרטיס': כתובת לא תקינה לא מקבלת דבר (ולא נשאלת ב-Wix); מכסת הכתובת לשעה חלה קודם — ההודעה יוצאת פעם אחת בלבד", () => {
  const env = ntNoTicketEnv();
  for (const bad of ["not-an-email", "a@b.com,c@d.com", "x@y.com\nbcc:z@w.com", "", "a b@c.com", "<a@b.com>", "a@b.com;c@d.com", "x".repeat(130) + "@example.com"]) assert.equal(env.call({ action: "regStart", email: bad }).error, "bad_email", bad.slice(0, 30));
  assert.equal(env.mails.length, 0); assert.equal(env.wix.calls.length, 0); assert.equal(env.props.REG_NOTICKET, undefined);
  const answers = Array.from({ length: 7 }, () => regAns(env, "nobody@example.com"));
  assert.deepEqual(answers.map(x => x.error || "ok"), ["ok", "ok", "ok", "ok", "ok", "rate", "rate"]);
  assert.equal(notices(env).length, 1); assert.equal(env.wix.calls.length, 5, "הבקשות שנדחו במכסת הכתובת לא שאלו את Wix");
});

/* ===== שחזור גישת מנהל (n=3/6) ===== */
test("שחזור מנהל (n=3): ניסיונות כניסה בשם 'Bootstrap'/'pw:...' וקודי הקמה שגויים לא נועלים את ההקמה ולא את החלפת הסיסמה", () => {
  const { env, token } = bootstrapped();
  assert.ok(env.call({ action: "addUser", token, newUser: "pilot.p1", newPass: "pilot-pass-12345" }).ok);
  const p1 = env.call({ action: "login", user: "pilot.p1", pass: "pilot-pass-12345" });
  delete env.props["U:itzik"];
  const code = env.run("initialize"); assert.match(code, /^[0-9a-f]{32}$/, "קוד הקמה של 128 ביט");
  for (const name of ["Bootstrap", "bootstrap", "BOOTSTRAP"]) for (let i = 0; i < 6; i++) env.call({ action: "login", user: name, pass: "x" + i });
  for (let i = 0; i < 6; i++) env.call({ action: "login", user: "pw:pilot.p1", pass: "x" + i });
  assert.equal(env.call({ action: "login", user: "Bootstrap", pass: "x" }).error, "locked", "נעילת הכניסה עצמה לא נפגעה (שם שהוקלד נעול)");
  for (let i = 0; i < 40; i++) assert.equal(env.call({ action: "bootstrap", code: "wrong" + i, user: "itzik2", pass: PASS }).error, "bad_code");
  assert.equal(env.doGet().needsBootstrap, true);
  const cp = env.call({ action: "changePassword", token: p1.token, oldPass: "pilot-pass-12345", newPass: "pilot-pass-67890" });
  assert.ok(cp.ok, "החלפת סיסמה של pilot.p1 לא ננעלה ע״י כניסות בשם pw:pilot.p1: " + JSON.stringify(cp));
  const ok = env.call({ action: "bootstrap", code, user: "itzik2", pass: PASS });
  assert.ok(ok.ok && ok.role === "admin", "הקוד הנכון עובד אחרי 40 ניסיונות שגויים: " + JSON.stringify(ok));
});

test("שחזור מנהל (n=6): מנהל חסום או שפג תוקפו אינו נספר כ'קיים' — initialize מנפיק קוד ומדפיס את כל המנהלים, ו-bootstrap יוצר מנהל חדש", () => {
  const { env, token } = bootstrapped();
  assert.ok(env.call({ action: "addUser", token, newUser: "volunteer", newPass: "volunteer-pass-1", role: "admin" }).ok);
  assert.ok(env.call({ action: "addUser", token, newUser: "old.admin", newPass: "old-admin-pass-1", role: "admin", until: "2000-01-01" }).ok);
  assert.ok(env.call({ action: "setBlocked", token, target: "volunteer", blocked: true }).ok);
  delete env.props["U:itzik"];                                          // כפי שה-README מורה: מוחקים רק את מנהל המטיס/הבעלים
  assert.equal(env.doGet().needsBootstrap, false, "בלי initialize אין הקמה (לא ניתן להפעיל מרחוק)");
  assert.equal(env.call({ action: "bootstrap", code: "anything", user: "itzik2", pass: PASS }).error, "no_setup");
  const code = env.run("initialize"); assert.match(code, /^[0-9a-f]{32}$/, "מונפק קוד גם שיש מנהל חסום ומנהל שפג תוקפו");
  const log = env.logs.join("\n"); assert.match(log, /volunteer \(חסום\)/); assert.match(log, /old\.admin \(פג תוקף\)/);
  assert.equal(env.doGet().needsBootstrap, true);
  const ok = env.call({ action: "bootstrap", code, user: "itzik2", pass: PASS });
  assert.ok(ok.ok && ok.role === "admin", JSON.stringify(ok));
  assert.ok(JSON.parse(env.props["U:volunteer"]).blocked, "החסום נשאר חסום"); assert.equal(env.doGet().needsBootstrap, false);
  // כשיש מנהל פעיל: initialize לא מנפיק, ומוחק קוד הקמה ישן שלא נוצל — כך שחסימת כל המנהלים בעתיד לא תפעיל אותו
  env.props.SETUP_CODE = vm.runInContext("sha256Hex_('stale-code')", env.sandbox);
  assert.equal(env.run("initialize"), null); assert.equal(env.props.SETUP_CODE, undefined);
  const u = JSON.parse(env.props["U:itzik2"]); u.blocked = true; env.props["U:itzik2"] = JSON.stringify(u);
  assert.equal(env.call({ action: "bootstrap", code: "stale-code", user: "itzik3", pass: PASS }).error, "no_setup", "לא ניתן להקים מנהל בלי initialize חדש");
  assert.equal(env.doGet().needsBootstrap, false);
});

/* ===== מחיקת משתמש לא משאירה יומן שאפשר לרשת (n=4) ===== */
test("מחיקת משתמש (n=4): ביומן שמו מוחלף בשם שאי אפשר להירשם בו — משתמש חדש באותו שם לא יורש יומן, לא רואה, לא עורך ולא שולח את הבקשות של הקודם", () => {
  const { env, token } = withWix(); goLive(env, token);
  const old = pilotUser(env, "old@example.com", "pilot.shared");
  const NAME = "מקום סודי — 05.12.2026", ro = savedRequest(env, old.token, NAME);
  assert.ok(sendTo(env, old.token, ro.folderId).ok);
  assert.ok(env.call({ action: "deleteUser", token, target: "pilot.shared" }).ok);
  const e0 = logOf(env).find(e => e.id === ro.folderId);
  assert.match(e0.user, /^pilot\.shared:נמחק:[0-9a-f]{8}$/); assert.equal(e0.lastUser, e0.user); assert.equal(e0.sent[0].user, e0.user);
  assert.equal(vm.runInContext("validName_(" + JSON.stringify(e0.user) + ")", env.sandbox), false, "אי אפשר להירשם בשם המוחלף");
  assert.ok(!JSON.stringify(logOf(env)).includes('"user":"pilot.shared"'), "אין יותר רשומה על השם הפנוי");
  // אדם אחר נרשם באותו שם, שומר את אותו מקום ותאריך ושולח: בלי 'כבר נשלח', בלי שעה של הקודם, בלי סיומת (2)
  const fresh = pilotUser(env, "new@example.com", "pilot.shared");
  const rn = savedRequest(env, fresh.token, NAME); assert.equal(rn.name, NAME);
  const sent = sendTo(env, fresh.token, rn.folderId); assert.ok(sent.ok, JSON.stringify(sent));
  // ואי אפשר לגעת בבקשה של הקודם
  assert.equal(env.call({ action: "saveFile", token: fresh.token, folderId: ro.folderId, name: "x.png", mime: "image/png", b64: b64("x") }).error, "forbidden");
  assert.equal(sendTo(env, fresh.token, ro.folderId).error, "forbidden");
  assert.equal(env.call({ action: "saveBegin", token: fresh.token, folderName: NAME, rid: ro.rid }).error, "forbidden");
  // המנהל רואה הכול, בשמות נפרדים; הסטטיסטיקה לא מערבבת שני אנשים
  const rows = env.call({ action: "listRequests", token }).requests; assert.equal(rows.length, 2);
  assert.ok(rows.some(r => r.user === e0.user && r.sentLive === 1) && rows.some(r => r.user === "pilot.shared" && r.sentLive === 1));
  const st = env.call({ action: "listUsers", token }).users.find(u => u.user === "pilot.shared"); assert.deepEqual([st.requests, st.sent], [1, 1]);
});

test("מחיקת משתמש (n=4): נכשלת סגור כשהיומן פגום (החשבון נשאר, אפשר לחסום במקום), ומונים שעתיים לפי שם לא עוברים למי שיתפוס את השם", () => {
  const { env, token } = calmWix();
  assert.ok(env.call({ action: "addUser", token, newUser: "dave", newPass: "dave-pass-1234" }).ok);
  const dave = env.call({ action: "login", user: "dave", pass: "dave-pass-1234" });
  savedRequest(env, dave.token, "של דייב — 07.12.2026");
  const f = env.folders.ROOT.files.find(x => x.name === "_יומן בקשות.json"), good = f.bytes;
  f.bytes = Buffer.from("{not json");
  const r = env.call({ action: "deleteUser", token, target: "dave" }); assert.deepEqual([r.ok, r.error], [false, "server"]);
  assert.ok(env.props["U:dave"], "החשבון לא נמחק"); assert.ok(env.call({ action: "setBlocked", token, target: "dave", blocked: true }).ok, "חסימה עדיין אפשרית");
  f.bytes = good;
  // מונה תיקיות חדשות וניסיונות כניסה של דייב: אחרי מחיקה ויצירה מחדש — מכסה נקייה
  setCfg(env, "MAX_NEW_FOLDERS_PER_HOUR", 2);
  assert.ok(env.call({ action: "setBlocked", token, target: "dave", blocked: false }).ok);
  const d2 = env.call({ action: "login", user: "dave", pass: "dave-pass-1234" });
  assert.ok(env.call({ action: "saveBegin", token: d2.token, folderName: "ב", rid: newRid() }).ok);       // השני בשעה (הראשון היה קודם)
  assert.equal(env.call({ action: "saveBegin", token: d2.token, folderName: "ג", rid: newRid() }).error, "rate");
  assert.ok(env.call({ action: "deleteUser", token, target: "dave" }).ok);
  assert.ok(env.call({ action: "addUser", token, newUser: "dave", newPass: "dave-pass-5678" }).ok);
  const d3 = env.call({ action: "login", user: "dave", pass: "dave-pass-5678" });
  assert.ok(env.call({ action: "saveBegin", token: d3.token, folderName: "חדש", rid: newRid() }).ok, "מכסת התיקיות של הקודם לא עברה");
});

/* ===== תקרות אחסון (n=5/16) וסוגי קבצים (n=8) ===== */
const bytesB64 = n => Buffer.alloc(n, 7).toString("base64");
const putFile = (env, tok, folderId, name, n = 3, mime = "application/octet-stream") => env.call({ action: "saveFile", token: tok, folderId, name, mime, b64: bytesB64(n) });
const livesIn = (env, folderId) => env.folders[folderId].files.filter(f => !f.trashed);
function daveUser(env, token, name = "dave") {
  assert.ok(env.call({ action: "addUser", token, newUser: name, newPass: "dave-pass-1234" }).ok);
  return env.call({ action: "login", user: name, pass: "dave-pass-1234" });
}

test("saveFile (n=8/16): רק סוגי קבצי הבקשה — אי אפשר לזייף או לדרוס את סימון 'נשלח — ....txt', וסיומות אחרות נדחות", () => {
  const { env, token } = bootstrapped();
  const b = savedRequest(env, token, "סימון — 06.12.2026");
  assert.ok(sendTo(env, token, b.folderId, { target: "self" }).ok);
  const marker = () => livesIn(env, b.folderId).filter(f => f.name.startsWith("נשלח — "));
  assert.equal(marker().length, 1); const name = marker()[0].name, content = marker()[0].bytes.toString();
  for (const bad of [name, "נשלח — 2026-01-01 00-00.txt", "x.txt", "x.bin", "noext", "x.docx.exe", "x.html"]) {
    const r = putFile(env, token, b.folderId, bad); assert.deepEqual([r.ok, r.error], [false, "bad_file"], bad);
  }
  assert.equal(marker().length, 1); assert.equal(marker()[0].name, name); assert.equal(marker()[0].bytes.toString(), content, "הסימון האמיתי לא נדרס ולא נשלח לאשפה");
  assert.ok(putFile(env, token, b.folderId, "ח.PNG").ok, "סיומת באותיות גדולות מותרת (מנורמלת)"); assert.ok(livesIn(env, b.folderId).some(f => f.name === "ח.png"));
  for (const okName of ["a.docx", "a.kml", "a.png", "a.jpg", "a.jpeg", "a.json"]) assert.ok(putFile(env, token, b.folderId, okName).ok, okName);
  assert.equal(env.call({ action: "saveFile", token: "bad", folderId: b.folderId, name: "x.txt", b64: "AAAA" }).ok, false);
});

test("תקרת קבצים לתיקייה (n=5/16): 12 קבצי בקשה לכל היותר — סימוני שליחה לא נספרים, החלפה באותו שם מותרת, חריגה לא מוחקת דבר ולא מבטלת 'מוכנה'", () => {
  const { env, token } = bootstrapped();
  const b = savedRequest(env, token, "מלא — 08.12.2026");                                  // 5 קבצים, מוכנה
  assert.ok(sendTo(env, token, b.folderId, { target: "self" }).ok); assert.ok(sendTo(env, token, b.folderId, { target: "self" }).ok);   // שני סימוני 'נשלח'
  for (let i = 0; i < 7; i++) assert.ok(putFile(env, token, b.folderId, "נוסף" + i + ".png").ok, "קובץ " + i);
  assert.equal(livesIn(env, b.folderId).filter(f => /\.(docx|kml|png|json)$/.test(f.name)).length, 12);
  assert.ok(env.call({ action: "saveEnd", decl: DECL, token, folderId: b.folderId, ready: true }).ready);
  const before = livesIn(env, b.folderId).map(f => f.id).sort();
  const r = putFile(env, token, b.folderId, "אחד-יותר-מדי.png"); assert.deepEqual([r.ok, r.error], [false, "folder_full"]); assert.match(r.message, /12/);
  assert.deepEqual(livesIn(env, b.folderId).map(f => f.id).sort(), before, "לא נמחק ולא נוסף דבר");
  assert.equal(logOf(env).find(e => e.id === b.folderId).ready, true, "החריגה לא ביטלה 'מוכנה'");
  assert.ok(putFile(env, token, b.folderId, "נוסף3.png", 5).ok, "החלפה באותו שם מותרת גם כשהתיקייה מלאה");
  assert.equal(livesIn(env, b.folderId).filter(f => /\.(docx|kml|png|json)$/.test(f.name)).length, 12);
});

test("תקרת נפח לתיקייה (n=5/16): קבצי הבקשה לא עוברים את MAX_FOLDER_BYTES (≤ תקרת המייל); החלפה מנכה את הקובץ שיוחלף; חריגה לא מוחקת דבר", () => {
  const { env, token } = bootstrapped();
  const cfg = vm.runInContext("CFG", env.sandbox); assert.ok(cfg.MAX_FOLDER_BYTES <= cfg.MAX_MAIL_BYTES, "לא מעל תקרת המייל");
  setCfg(env, "MAX_FOLDER_BYTES", 1000);
  const b = env.call({ action: "saveBegin", token, folderName: "נפח — 09.12.2026", rid: newRid() });
  assert.ok(putFile(env, token, b.folderId, "א.png", 399).ok); assert.ok(putFile(env, token, b.folderId, "ב.png", 399).ok);
  const r = putFile(env, token, b.folderId, "ג.png", 300); assert.deepEqual([r.ok, r.error], [false, "folder_full"]); assert.match(r.message, /MB/);
  assert.equal(livesIn(env, b.folderId).length, 2);
  assert.ok(putFile(env, token, b.folderId, "א.png", 501).ok, "החלפת א.png ב-501: 399+501=900"); assert.equal(livesIn(env, b.folderId).length, 2);
  assert.equal(putFile(env, token, b.folderId, "א.png", 603).error, "folder_full", "399+603>1000");
});

test("תקרות העלאה למשתמש (n=5/16): נפח שעתי ויומי נמדדים בכתיבה (לא בנפח שנשמר), חריגה לא נספרת, מנהל פטור, ומונה של משתמש שנמחק לא עובר למחליפו", () => {
  const { env, token } = calmWix(); setCfg(env, "MAX_UPLOAD_BYTES_PER_HOUR", 1000); setCfg(env, "MAX_UPLOAD_BYTES_PER_DAY", 1500);
  const dave = daveUser(env, token), b = env.call({ action: "saveBegin", token: dave.token, folderName: "העלאות — 10.12.2026", rid: newRid() });
  assert.ok(putFile(env, dave.token, b.folderId, "א.png", 399).ok); assert.ok(putFile(env, dave.token, b.folderId, "א.png", 399).ok);     // אותו שם: הישן באשפה, אבל נכתבו 798
  const r = putFile(env, dave.token, b.folderId, "א.png", 399);
  assert.deepEqual([r.ok, r.error, r.scope, r.kind], [false, "rate", "user", "upload"]); assert.match(r.message, /השעתית/);
  assert.equal(livesIn(env, b.folderId).length, 1, "בתיקייה קובץ אחד, ובכל זאת הגרסאות החוזרות נספרו");
  env.advance(61 * 60000);                                                                  // שעה חדשה: 798 היום, 399 → 1197 ≤ 1500
  assert.ok(putFile(env, dave.token, b.folderId, "ב.png", 399).ok);
  const r2 = putFile(env, dave.token, b.folderId, "ב.png", 399); assert.equal(r2.error, "rate", "1596 > 1500 ביום"); assert.match(r2.message, /היומית/);
  for (let i = 0; i < 6; i++) assert.ok(putFile(env, token, savedRequest(env, token, "מנהל " + i + " — 10.12.2026").folderId, "ענק.png", 3000).ok, "מנהל פטור מהמכסות האישיות");
  // מחיקה ויצירה מחדש: המכסה (שעתית ויומית) של הקודם לא עוברת
  assert.ok(env.call({ action: "deleteUser", token, target: "dave" }).ok);
  const d2 = daveUser(env, token), b2 = env.call({ action: "saveBegin", token: d2.token, folderName: "אחרי — 10.12.2026", rid: newRid() });
  assert.ok(putFile(env, d2.token, b2.folderId, "ג.png", 399).ok); assert.ok(putFile(env, d2.token, b2.folderId, "ג.png", 399).ok);
  env.advance(24 * HOUR);
  const d3 = env.call({ action: "login", user: "dave", pass: "dave-pass-1234" }); assert.ok(d3.ok);
  assert.ok(putFile(env, d3.token, b2.folderId, "ד.png", 399).ok, "יום חדש — המכסה היומית מתאפסת");
});

test("תקרת בקשות פתוחות (n=5): משתמש עם יותר מדי בקשות שלא נשלחו חי לא פותח תיקייה חדשה; שמירה חוזרת, שליחה חיה ובקשות ישנות משחררות; אחרים ומנהל לא נפגעים", () => {
  const { env, token } = bootstrapped(); setCfg(env, "MAX_OPEN_REQUESTS_PER_USER", 3);
  const dave = daveUser(env, token), eve = daveUser(env, token, "eve.pilot"), rids = [newRid(), newRid(), newRid()];
  rids.forEach((rid, i) => assert.ok(env.call({ action: "saveBegin", token: dave.token, folderName: "פתוחה " + i, rid }).ok));
  const full = env.call({ action: "saveBegin", token: dave.token, folderName: "פתוחה 3", rid: newRid() });
  assert.deepEqual([full.ok, full.error], [false, "too_many_open"]); assert.match(full.message, /3/);
  assert.ok(env.call({ action: "saveBegin", token: dave.token, folderName: "פתוחה 0", rid: rids[0] }).ok, "שמירה חוזרת של בקשה קיימת אינה בקשה חדשה");
  const foldersBefore = Object.keys(env.folders).length;
  assert.equal(env.call({ action: "saveBegin", token: dave.token, folderName: "ועוד", rid: newRid() }).error, "too_many_open"); assert.equal(Object.keys(env.folders).length, foldersBefore, "לא נוצרה תיקייה");
  assert.ok(env.call({ action: "saveBegin", token: eve.token, folderName: "של חוה", rid: newRid() }).ok, "משתמש אחר לא נפגע");
  assert.ok(env.call({ action: "saveBegin", token, folderName: "מנהל 1", rid: newRid() }).ok && env.call({ action: "saveBegin", token, folderName: "מנהל 2", rid: newRid() }).ok && env.call({ action: "saveBegin", token, folderName: "מנהל 3", rid: newRid() }).ok && env.call({ action: "saveBegin", token, folderName: "מנהל 4", rid: newRid() }).ok, "מנהל פטור");
  // בקשה שנשלחה חי אינה 'פתוחה'
  goLive(env, token);
  const sent = savedRequest(env, eve.token, "של חוה לשליחה"); assert.ok(sendTo(env, eve.token, sent.folderId).ok);
  const log = logOf(env), mine = log.find(e => e.rid === rids[1]); mine.sent = [{ sid: "s1", t: env.now(), user: "dave", mode: "live", target: "office", to: [], st: "sent" }];   // dave שלח חי בקשה אחת
  env.folders.ROOT.files.find(f => f.name === "_יומן בקשות.json").bytes = Buffer.from(JSON.stringify(log));
  assert.ok(env.call({ action: "saveBegin", token: dave.token, folderName: "אחרי שחרור", rid: newRid() }).ok, "שליחה חיה משחררת מקום");
  assert.equal(env.call({ action: "saveBegin", token: dave.token, folderName: "מלא שוב", rid: newRid() }).error, "too_many_open");
  // בקשות שלא נגעו בהן LOG_KEEP_DAYS ימים אינן פתוחות
  const log2 = logOf(env); log2.filter(e => e.user === "dave" && !e.sent.length).forEach(e => { e.created = e.saved = env.now() - 40 * 86400000; });
  env.folders.ROOT.files.find(f => f.name === "_יומן בקשות.json").bytes = Buffer.from(JSON.stringify(log2));
  assert.ok(env.call({ action: "saveBegin", token: dave.token, folderName: "אחרי חודש", rid: newRid() }).ok);
  assert.ok(logOf(env).some(e => e.user === "eve.pilot" && e.name === "של חוה"), "הבקשות של אחרים נשארו ביומן");
});

test("רשומות שליחה בבקשה אחת (n=5): MAX_SENT_PER_REQUEST — נמחקות הישנות ביותר שאינן שליחה חיה; שליחה חיה לעולם לא נמחקת וממשיכה לחסום כפילות", () => {
  const { env, token } = bootstrapped(); goLive(env, token); setCfg(env, "MAX_SENT_PER_REQUEST", 4);
  const b = savedRequest(env, token, "הרבה שליחות — 11.12.2026");
  assert.ok(sendTo(env, token, b.folderId).ok);                                              // חיה
  for (let i = 0; i < 7; i++) { assert.ok(sendTo(env, token, b.folderId, { target: "self" }).ok, "עותק " + i); }
  const e = logOf(env).find(x => x.id === b.folderId);
  assert.equal(e.sent.length, 4, "התקרה נאכפת"); assert.equal(e.sent[0].mode, "live", "השליחה החיה נשארה, הישנות מבין העותקים נמחקו");
  assert.deepEqual(e.sent.slice(1).map(s => s.target), ["self", "self", "self"]);
  assert.equal(sendTo(env, token, b.folderId).error, "already_sent");
});

test("תיקייה מנופחת (שלא נוצרה דרך saveFile) (n=16): saveEnd ו-sendRequest מסרבים (folder_full) בלי לקרוא את תכני הקבצים ובלי לשלוח", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  const b = savedRequest(env, token, "מנופחת — 12.12.2026"); let reads = 0;
  for (let i = 0; i < 40; i++) env.folders[b.folderId].files.push({ id: "rogue" + i, name: "r" + i + ".docx", mime: "x", get bytes() { reads++; return Buffer.from("x"); }, trashed: false });
  const end = env.call({ action: "saveEnd", decl: DECL, token, folderId: b.folderId, ready: true }); assert.deepEqual([end.ok, end.error], [false, "folder_full"]);
  assert.equal(sendTo(env, token, b.folderId).error, "folder_full"); assert.equal(env.mails.length, 0);
  assert.ok(reads <= 2 * 12, "לא נקראו תכני 40 הקבצים תחת הנעילה (נקראו " + reads + ")");
});

test("ניקוי שמות (n=8): תווי כיווניות, NUL, NEL ומפרידי שורה מוסרים משמות תיקיות, קבצים ונושא מייל; שם שכולו תווים בלתי נראים נדחה", () => {
  const { env, token } = bootstrapped();
  const dirty = [0x2066, 0x2067, 0x2068, 0x2069, 0x61c, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x0, 0x85, 0x2028, 0x2029, 0x200b, 0xfeff].map(c => String.fromCharCode(c)).join("");
  const hidden = new RegExp("[" + [[0, 0x1f], [0x7f, 0x9f], [0x61c, 0x61c], [0x200b, 0x200f], [0x2028, 0x202e], [0x2066, 0x2069], [0xfeff, 0xfeff]].map(([a, z]) => String.fromCharCode(a) + "-" + String.fromCharCode(z)).join("") + "]");
  const b = env.call({ action: "saveBegin", token, folderName: "פי" + dirty + " גלילות — 01.01.2026", rid: newRid() });
  assert.ok(b.ok); assert.equal(b.name, "פי גלילות — 01.01.2026");
  assert.ok(!hidden.test(env.folders[b.folderId].name) && !hidden.test(logOf(env)[0].name) && !hidden.test(logOf(env)[0].base), "גם בדרייב וגם ביומן");
  assert.ok(putFile(env, token, b.folderId, "a" + dirty + "b.png").ok);
  assert.deepEqual(livesIn(env, b.folderId).map(f => f.name), ["a b.png"]);
  assert.equal(env.call({ action: "saveBegin", token, folderName: dirty, rid: newRid() }).error, "bad_name");
  const ready = savedRequest(env, token, "נושא — 02.01.2026");
  assert.ok(sendTo(env, token, ready.folderId, { subject: "נושא" + dirty + "כלשהו", target: "self" }).ok);
  const m = env.mails[env.mails.length - 1]; assert.ok(!hidden.test(m.subject), "הנושא נקי"); assert.match(m.subject, /נושא כלשהו$/);
});

/* ===== הבדיקה היומית לא מחזיקה את נעילת הסקריפט בזמן קריאות רשת (n=19) ===== */
test("בדיקה יומית (n=19): נעילת הסקריפט לא מוחזקת בזמן Wix; doPost במקביל לא מקבל busy; חידוש, איפוס סיסמה ומחיקה שהגיעו באמצע לא נדרסים; תזכורת בנעילה קצרה", () => {
  const { env, token } = withWix();
  const a = pilotUser(env, "a@example.com", "pilot.a"), b = pilotUser(env, "b@example.com", "pilot.b"), c = pilotUser(env, "c@example.com", "pilot.c");
  const orderOf = email => env.wix.orders.find(o => o.email === email);
  orderOf("a@example.com").status = "CANCELED";
  for (const n of ["pilot.b", "pilot.c"]) { const u = JSON.parse(env.props["U:" + n]); u.until = env.now() + 20 * DAY; env.props["U:" + n] = JSON.stringify(u); }     // תזכורת חודש מגיעה
  env.mails.length = 0; env.lock.strict = true;
  const hookResults = []; let fired = false;
  env.hooks.beforeFetch = () => {                               // doPost מקביל בתוך שאילתת ה-Wix הראשונה
    if (fired) return; fired = true;
    hookResults.push(env.call({ action: "setExpiry", token, target: "pilot.b", until: "2100-01-01" }));          // חידוש (תוקף חדש, תזכורות מתאפסות)
    hookResults.push(env.call({ action: "resetPassword", token, target: "pilot.a", newPass: "brand-new-pass-1" }));
    hookResults.push(env.call({ action: "deleteUser", token, target: "pilot.c" }));                              // נמחק באמצע
  };
  const stat = env.run("dailyCheck");
  assert.ok(hookResults.length === 3 && hookResults.every(r => r.ok), "doPost שהגיע באמצע לא קיבל busy: " + JSON.stringify(hookResults));
  assert.equal(stat.blocked, 1, "pilot.a נחסם (הזמנה בוטלה)");
  assert.equal(env.call({ action: "login", user: "pilot.a", pass: "brand-new-pass-1" }).error, "blocked", "איפוס הסיסמה שהגיע באמצע לא נדרס (אחרת bad_login)");
  const ub = JSON.parse(env.props["U:pilot.b"]); assert.ok(ub.until > Date.parse("2099-12-31"), "החידוש לא נדרס"); assert.deepEqual(JSON.parse(JSON.stringify(ub.reminded)), {}, "ולא נשלחה תזכורת על תקופה שכבר חודשה");
  assert.equal(env.props["U:pilot.c"], undefined, "משתמש שנמחק באמצע לא קם לתחייה");
  assert.equal(env.mails.filter(m => /המנוי שלך/.test(m.subject)).length, 0, "אין תזכורות לאף אחד מהשלושה");
  assert.ok(env.lock.holds.length >= 4 && env.lock.holds.every(h => h.fetches === 0), "אף קריאת Wix לא בוצעה כשהנעילה מוחזקת: " + JSON.stringify(env.lock.holds));
  // ריצה רגילה: תזכורת אחת בנעילה קצרה (מייל אחד לכל היותר בכל החזקה)
  env.hooks.beforeFetch = null; env.lock.holds.length = 0;
  const u = JSON.parse(env.props["U:pilot.b"]); u.until = env.now() + 20 * DAY; env.props["U:pilot.b"] = JSON.stringify(u);
  assert.equal(env.run("dailyCheck").reminded, 1); assert.equal(env.mails.filter(m => /המנוי שלך/.test(m.subject)).length, 1);
  assert.ok(env.lock.holds.every(h => h.fetches === 0 && h.mails <= 1), JSON.stringify(env.lock.holds));
});

test("בדיקה יומית (n=19): מגבלת 200 השאילתות מסתובבת בין המשתמשים — אף משתמש לא נשאר בסוף הרשימה בלי בדיקה", () => {
  const { env, token } = withWix();
  for (const n of ["u1", "u2", "u3"]) {
    assert.ok(env.call({ action: "addUser", token, newUser: "pilot." + n, newPass: "pilot-pass-12345", until: "2100-01-01" }).ok);
    const rec = JSON.parse(env.props["U:pilot." + n]); rec.orders = [n.toUpperCase() + "-A", n.toUpperCase() + "-B"]; rec.email = n + "@example.com"; env.props["U:pilot." + n] = JSON.stringify(rec);
    for (const s of ["A", "B"]) env.wix.orders.push({ orderNumber: n.toUpperCase() + "-" + s, status: "PAID", created: iso(env.now()), email: n + "@example.com", memberId: "m" });
  }
  vm.runInContext("DAILY_WIX_CALLS = 4", env.sandbox);
  const checked = () => env.wix.calls.map(c => /orderNumber=([^&]+)/.exec(c.search)[1]);
  env.run("dailyCheck"); assert.deepEqual(checked(), ["U1-A", "U1-B", "U2-A", "U2-B"], "ריצה ראשונה: שני משתמשים ראשונים");
  env.wix.calls.length = 0; env.run("dailyCheck");
  assert.deepEqual(checked().slice(0, 2), ["U3-A", "U3-B"], "ריצה שנייה מתחילה אחרי מי שנבדק");
  env.wix.orders.find(o => o.orderNumber === "U3-B").status = "CANCELED"; env.wix.calls.length = 0;
  env.run("dailyCheck"); env.run("dailyCheck");
  assert.equal(JSON.parse(env.props["U:pilot.u3"]).blocked, true, "הזמנה שבוטלה אצל משתמש שבסוף הרשימה נתפסת");
});


/* ===== הפרדה בין הארגון למטיסים עצמאיים: סוג חשבון (org), ניתוב מייל ושם שולח, יומן (kind), תיקיות דרייב, מכסות ===== */
const childrenOf = (env, id) => Object.values(env.folders).filter(f => f.parent === id && !f.trashed);
const pathOf = (env, id) => { const parts = []; for (let f = env.folders[id]; f && f.parent; f = env.folders[f.parent]) parts.unshift(f.name); return parts; };
const userRec = (env, name) => JSON.parse(env.props["U:" + name]);
const setOrg = (env, token, target, org) => env.call({ action: "setOrg", token, target, org });
// מטיס שנוצר ידנית בלי כתובת שמורה (addUser עם org:false) ונכנס
function manualPilot(env, token, name = "manual.pilot") {
  assert.ok(env.call({ action: "addUser", token, newUser: name, newPass: "manual-pass-123", org: false }).ok);
  const r = env.call({ action: "login", user: name, pass: "manual-pass-123" }); assert.ok(r.ok, JSON.stringify(r)); return r;
}

test("חשבון ארגוני × מצב × יעד: to/cc/bcc/replyTo/שם שולח/נושא — כתובת הארגון ב-cc גלוי (שליחה חיה), בלי BCC, השב-ל הארגון, ושם הארגון; גם כשנשלח fromName", () => {
  // מקרים: מנהל בלי כתובת שמורה; חשבון ארגוני עם כתובת שמורה שונה; חשבון ארגוני שכתובתו השמורה היא כתובת הארגון עצמה (בלי כפילות)
  const variants = [
    { who: "admin", stored: "", liveCc: [ORG], softTo: [ORG], softCc: [] },
    { who: "org-with-email", stored: "staff@example.com", liveCc: [ORG, "staff@example.com"], softTo: ["staff@example.com"], softCc: [ORG] },   // עובד ארגון עם כתובת משלו: הארגון מקבל עותק גם מבדיקה ומ"לעצמי"
    { who: "org-is-org-addr", stored: "Office@ICD.org.il", liveCc: [ORG], softTo: [ORG], softCc: [] },
  ];
  for (const v of variants) for (const [mode, target] of [["test", "office"], ["test", "self"], ["live", "office"], ["live", "self"]]) {
    const { env, token } = withWix(); if (mode === "live") goLive(env, token);
    let tok = token;
    if (v.stored) { const p = pilotUser(env, v.stored, "org.staff"); assert.ok(setOrg(env, token, "org.staff", true).ok); tok = p.token; }
    const b = savedRequest(env, tok, "אתר ארגוני — 01.03.2027");
    const r = sendTo(env, tok, b.folderId, { target, fromName: "משטרת ישראל" });
    const tag = v.who + " " + mode + " " + target;
    assert.ok(r.ok, tag + " " + JSON.stringify(r));
    const m = env.mails[env.mails.length - 1], live = mode === "live" && target === "office";
    assert.deepEqual(rcpts(m.to), live ? OFFICE : v.softTo, tag + " to");
    assert.deepEqual(rcpts(m.cc), live ? v.liveCc : v.softCc, tag + " cc");
    assert.equal(m.bcc, undefined, tag + ": חשבון ארגוני — אין BCC");
    assert.equal(m.replyTo, ORG, tag + ": השב-ל הארגון");
    assert.equal(m.name, ORG_NAME, tag + ": שם הארגון, fromName מתעלמים");
    assert.equal(m.subject, (target === "self" ? SELF_PREFIX : mode === "test" ? TEST_PREFIX : "") + "בקשה — נושא", tag);
    const all = [...rcpts(m.to), ...rcpts(m.cc)].map(x => x.toLowerCase());
    assert.equal(new Set(all).size, all.length, tag + ": כתובת כפולה");
    // חשבון ארגוני רואה את הכתובות בתשובה (כולל כתובת הארגון)
    assert.deepEqual(r.to, rcpts(m.to)); assert.deepEqual(r.cc, rcpts(m.cc)); assert.equal(r.from, ORG_NAME);
    assert.equal(r.adminCopy, all.includes(ORG), tag + " adminCopy");
    const mark = env.folders[b.folderId].files.find(f => /^נשלח — /.test(f.name)).bytes.toString();
    assert.match(mark, /סוג חשבון: ארגוני/); assert.match(mark, new RegExp("שם השולח: " + ORG_NAME)); assert.match(mark, /עותק סמוי לארגון: לא/);
  }
});

test("שם השולח של מטיס עצמאי: fromName מנוקה ועם סיומת קבועה; ניסיון התחזות, כיווניות, <script>, שורה חדשה, ארוך מדי; חסר => displayName => 'מטיס'", () => {
  const { env, token } = withWix(); goLive(env, token);
  vm.runInContext("CFG.MAX_OFFICE_PER_HOUR = 1000; CFG.MAX_COPIES_PER_HOUR = 1000; CFG.MAX_SEND_ATTEMPTS_PER_HOUR = 1000; CFG.MAX_NEW_FOLDERS_PER_HOUR = 1000; CFG.MAX_OPEN_REQUESTS_PER_USER = 1000", env.sandbox);
  const pilot = pilotUser(env);
  const fc = String.fromCharCode;
  const sendAs = (fromName, tag) => {
    const r = sendTo(env, pilot.token, savedRequest(env, pilot.token, "שולח " + tag + " — 02.03.2027").folderId, { fromName, again: true });
    assert.ok(r.ok, tag + " " + JSON.stringify(r));
    return env.mails[env.mails.length - 1];
  };
  const cases = [
    ["חברת רחפנים בע״מ", "חברת רחפנים בע״מ"],                                   // שם רגיל נשמר כמות שהוא
    ["  משטרת   ישראל  ", "משטרת ישראל"],                                         // התחזות: מותר לכתוב, אבל הסיומת הקבועה מבהירה שזו לא הרשות
    ["רשות שדות התעופה", "רשות שדות התעופה"],
    ["<script>alert(1)</script>", "script alert(1) /script"],                    // <> מוסרים
    ['שם "מצוטט" ו\\עוד', "שם מצוטט ו עוד"],                                       // מירכאות ולוכסן הפוך מוסרים
    ["שורה א\r\nBcc: evil@example.com\nשורה ב", "שורה א Bcc: evil example.com שורה ב"],   // הזרקת כותרת: שורות חדשות נאכלות, וגם @ (שם תצוגה שנראה ככתובת)
    [fc(0x202e) + "חברה" + fc(0x200f) + "בע״מ" + fc(0x2066) + fc(0x0) + fc(0x85) + fc(0x2028), "חברה בע״מ"],     // כיווניות/בקרה/NEL/מפריד שורה
    ["א".repeat(100), "א".repeat(60)],                                           // ארוך מדי: נחתך ל-60
    ["א".repeat(59) + "😀", "א".repeat(59)],                                      // חיתוך לא שובר זוג חלופי
  ];
  for (const [input, want] of cases) {
    const m = sendAs(input, input.length + ":" + input.slice(0, 6));
    assert.equal(m.name, want + SENDER_SUFFIX, JSON.stringify(input));
    assert.ok(!/[\r\n<>"@\\]/.test(m.name) && !new RegExp("[" + fc(0x202a) + "-" + fc(0x202e) + fc(0x2066) + "-" + fc(0x2069) + fc(0x200b) + "-" + fc(0x200f) + fc(0x2028) + fc(0x2029) + fc(0x85) + fc(0) + "]").test(m.name), "תווים אסורים בשם: " + JSON.stringify(m.name));
    assert.equal(m.replyTo, "pilot@example.com"); assert.equal(m.bcc, ORG);
    assert.equal(m.subject, "בקשה — נושא", "fromName לא משפיע על הנושא והגוף"); assert.equal(m.body, "גוף");
  }
  // חסר / ריק / כולו תווים אסורים / לא מחרוזת => displayName שנשמר מ-Wix ("דנה")
  for (const missing of [undefined, null, "", "   ", "<>", fc(0x202e) + fc(0x200f), 5, true, ["x"], { a: 1 }])
    assert.equal(sendAs(missing, "missing" + String(typeof missing)).name, "דנה" + SENDER_SUFFIX, JSON.stringify(missing));
  // ואם גם displayName חסר => "מטיס"
  const rec = userRec(env, "dana.pilot"); delete rec.displayName; env.props["U:dana.pilot"] = JSON.stringify(rec);
  assert.equal(sendAs(undefined, "nodisp").name, "מטיס" + SENDER_SUFFIX);
  assert.equal(sendAs("  ", "nodisp2").name, "מטיס" + SENDER_SUFFIX);
  assert.equal(sendAs("גוף אמיתי", "real").name, "גוף אמיתי" + SENDER_SUFFIX);
  // displayName עצמו מנוקה באותו אופן (נשמר מ-Wix, בלי שליטה של המטיס, אבל לא נסמך עליו)
  rec.displayName = "<b>דנה</b>\n@x"; env.props["U:dana.pilot"] = JSON.stringify(rec);
  assert.equal(sendAs(undefined, "dirtydisp").name, "b דנה /b x" + SENDER_SUFFIX);
  // בכל מצב ויעד: אותו שם; והשם נשלח גם בשליחה לעצמו ובמצב בדיקה
  env.call({ action: "setMailMode", token, mode: "test" });
  for (const target of ["office", "self"]) {
    const r = sendTo(env, pilot.token, savedRequest(env, pilot.token, "שולח יעד " + target + " — 03.03.2027").folderId, { target, fromName: "גוף " + target });
    assert.equal(r.from, "גוף " + target + SENDER_SUFFIX); assert.equal(env.mails[env.mails.length - 1].name, "גוף " + target + SENDER_SUFFIX);
  }
  // ביומן נרשם גם שם השולח (למנהל, לבירור שימוש לרעה)
  const sent = logOf(env).flatMap(e => e.sent || []);
  assert.ok(sent.some(s => s.from === "משטרת ישראל" + SENDER_SUFFIX), "שם השולח מתועד ברשומת השליחה");
});

test("מיילי מערכת (קוד הרשמה, תזכורת, 'כבר קיים חשבון') נשלחים בשם הארגון עם השב-ל כתובת הארגון — לא כתובת הבעלים", () => {
  const { env } = withWix(); addOrder(env);
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);
  let m = env.mails[env.mails.length - 1];
  assert.equal(m.name, ORG_NAME); assert.equal(m.replyTo, ORG); assert.ok(!JSON.stringify(m).includes(OWNER));
  const r = env.call({ action: "regFinish", email: "pilot@example.com", code: codeFrom(env), user: "dana.pilot", pass: "dana-pass-1234" });
  assert.ok(r.ok);
  env.advance(25 * HOUR);
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);      // כבר קיים חשבון
  m = env.mails[env.mails.length - 1];
  assert.match(m.subject, /כבר קיים חשבון/); assert.equal(m.name, ORG_NAME); assert.equal(m.replyTo, ORG); assert.ok(m.body.includes("info@icd.org.il") && !m.body.includes(ORG) && !m.body.includes(OWNER), "הודעת 'כבר קיים חשבון' מפנה לכתובת התמיכה ולא לכתובת הארגון או הבעלים");
  const u = userRec(env, "dana.pilot"); u.until = env.now() + 20 * DAY; env.props["U:dana.pilot"] = JSON.stringify(u);
  env.mails.length = 0; env.run("dailyCheck");
  assert.equal(env.mails.length, 1); assert.equal(env.mails[0].name, ORG_NAME); assert.equal(env.mails[0].replyTo, ORG);
});

test("בלי דליפה של כתובת הארגון למטיס עצמאי: לא בשום תשובה, לא בקובץ הסימון, לא בנושא ובגוף; המייל הסמוי בלבד מגיע אליה", () => {
  const { env, token } = withWix();
  const reg = pilotUser(env);
  const seen = [JSON.stringify(reg)];
  const call = o => { const r = env.call(Object.assign({ token: reg.token }, o)); seen.push(JSON.stringify(r)); return r; };
  call({ action: "me" }); call({ action: "listUsers" }); call({ action: "listRequests" }); call({ action: "setOrg", target: "dana.pilot", org: true }); call({ action: "setMailMode", mode: "live" });
  call({ action: "addUser", newUser: "x.y.z", newPass: "xyz-pass-123456", org: true });
  seen.push(JSON.stringify(env.call({ action: "login", user: "dana.pilot", pass: "dana-pass-1234" })));
  for (const mode of ["test", "live"]) {
    if (mode === "live") goLive(env, token);
    for (const target of ["office", "self"]) {
      const b = savedRequest(env, reg.token, "דליפה " + mode + target + " — 04.03.2027"); seen.push(JSON.stringify(b));
      const r = sendTo(env, reg.token, b.folderId, { target, fromName: "מטיס פרטי" }); seen.push(JSON.stringify(r)); assert.ok(r.ok, JSON.stringify(r));
      assert.ok(!env.folders[b.folderId].files.some(f => /^נשלח — /.test(f.name) && f.bytes.toString().includes(ORG)), "קובץ הסימון");
      const m = env.mails[env.mails.length - 1];
      assert.deepEqual(rcpts(m.bcc), [ORG], "העותק הסמוי כן מגיע לארגון");
      for (const k of ["to", "cc", "replyTo", "name", "subject", "body"]) assert.ok(!String(m[k] || "").includes(ORG), k);
    }
  }
  seen.push(JSON.stringify(call({ action: "sendRequest", folderId: "nope", subject: "נ", body: "ג", expectMode: "test" })));
  seen.push(JSON.stringify(call({ action: "changePassword", oldPass: "dana-pass-1234", newPass: "dana-new-pass-5678" })));
  assert.ok(!seen.join("\n").includes(ORG), "כתובת הארגון נחשפה למטיס");
  assert.ok(!seen.join("\n").includes(OWNER));
});

test("מטיס עצמאי שנוצר ידנית בלי כתובת שמורה: copyTo ריק (הארגון לא נחשף), והמייל יוצא לכתובת הארגון בלבד (בלי כפילות) ובלי חשיפה בתשובה ובסימון", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  const m1 = manualPilot(env, token);
  assert.deepEqual([m1.email, m1.copyTo, m1.copyToIsOwner, m1.org, m1.adv], ["", "", false, false, false]); assert.deepEqual(m1.features, FEATURES);
  assert.ok(!JSON.stringify(m1).includes(ORG));
  for (const target of ["office", "self"]) {
    const b = savedRequest(env, m1.token, "ידני " + target + " — 05.03.2027");
    const r = sendTo(env, m1.token, b.folderId, { target });
    assert.ok(r.ok, JSON.stringify(r));
    const m = env.mails[env.mails.length - 1];
    assert.deepEqual(rcpts(m.to), target === "office" ? OFFICE : [ORG]); assert.deepEqual(rcpts(m.cc), target === "office" ? [ORG] : []);
    assert.equal(m.bcc, undefined, "הארגון כבר נמען גלוי"); assert.equal(m.replyTo, ORG); assert.equal(m.name, "מטיס" + SENDER_SUFFIX);
    assert.ok(!JSON.stringify(r).includes(ORG), "תשובה: " + JSON.stringify(r)); assert.deepEqual(r.cc, []);
    assert.ok(!env.folders[b.folderId].files.find(f => /^נשלח — /.test(f.name)).bytes.toString().includes(ORG));
  }
});

test("setOrg: מנהל בלבד; מנהל אינו ניתן להורדה; ערך בוליאני בלבד; משתמש לא קיים; משנה ניתוב ושם שולח בלי לבטל אסימונים; listUsers/me מדווחים org", () => {
  const { env, token } = withWix(); goLive(env, token);
  const pilot = pilotUser(env);
  const row = () => env.call({ action: "listUsers", token }).users.find(x => x.user === "dana.pilot");
  assert.equal(row().org, false); assert.equal(userRec(env, "dana.pilot").org, false, "regFinish: org=false שמור");
  // הרשאות
  assert.equal(setOrg(env, pilot.token, "dana.pilot", true).error, "forbidden");
  assert.equal(env.call({ action: "setOrg", target: "dana.pilot", org: true }).ok, false);
  assert.equal(setOrg(env, "bad", "dana.pilot", true).ok, false);
  assert.equal(row().org, false, "ניסיונות לא מורשים לא שינו דבר");
  // קלט
  assert.equal(setOrg(env, token, "nobody", true).error, "no_user");
  for (const bad of [undefined, null, "true", "false", 1, 0, [], {}]) assert.equal(setOrg(env, token, "dana.pilot", bad).error, "bad_org", JSON.stringify(bad));
  assert.equal(row().org, false);
  // מנהל אינו ניתן להורדה (גם לא הוא עצמו), ונשאר ארגוני
  for (const target of ["itzik"]) { const r = setOrg(env, token, target, false); assert.deepEqual([r.ok, r.error], [false, "is_admin"]); }
  env.call({ action: "addUser", token, newUser: "second.admin", newPass: "admin-pass-12345", role: "admin" });
  assert.equal(setOrg(env, token, "second.admin", false).error, "is_admin");
  assert.equal(setOrg(env, token, "second.admin", true).error, "is_admin", "גם true נדחה: מנהל אינו ניתן לשינוי");
  assert.equal(env.call({ action: "me", token }).org, true);
  // עצמאי -> ארגוני: האסימון הקיים ממשיך לעבוד, הניתוב והשם משתנים, ו-me/listUsers מדווחים
  const b = savedRequest(env, pilot.token, "הסבה — 06.03.2027");
  assert.ok(sendTo(env, pilot.token, b.folderId).ok);
  let m = env.mails[env.mails.length - 1];
  assert.deepEqual([m.cc, m.bcc, m.replyTo, m.name], ["pilot@example.com", ORG, "pilot@example.com", "דנה" + SENDER_SUFFIX]);
  const set = setOrg(env, token, "dana.pilot", true);
  assert.deepEqual([set.ok, set.org], [true, true]);
  assert.equal(row().org, true); assert.equal(env.call({ action: "me", token: pilot.token }).org, true, "האסימון הקיים תקף");
  assert.equal(env.call({ action: "me", token: pilot.token }).copyTo, "pilot@example.com");
  assert.ok(sendTo(env, pilot.token, b.folderId, { again: true, fromName: "מתחזה" }).ok);
  m = env.mails[env.mails.length - 1];
  assert.deepEqual([rcpts(m.cc), m.bcc, m.replyTo, m.name], [[ORG, "pilot@example.com"], undefined, ORG, ORG_NAME]);
  // חידוש מנוי לא מחזיר אותו לעצמאי
  addOrder(env, { email: "pilot@example.com", created: iso(env.now() - DAY) });
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);
  assert.ok(env.call({ action: "regFinish", email: "pilot@example.com", code: codeFrom(env) }).renewed);
  assert.equal(userRec(env, "dana.pilot").org, true);
  // ארגוני -> עצמאי: חוזר לניתוב של מטיס
  assert.ok(setOrg(env, token, "dana.pilot", false).ok);
  assert.ok(sendTo(env, pilot.token, b.folderId, { again: true }).ok);
  m = env.mails[env.mails.length - 1]; assert.deepEqual([m.bcc, m.replyTo], [ORG, "pilot@example.com"]);
  // משתמש חסום אפשר לסווג מחדש; הסוג לא נוגע בחסימה
  assert.ok(env.call({ action: "setBlocked", token, target: "dana.pilot", blocked: true }).ok);
  assert.ok(setOrg(env, token, "dana.pilot", true).ok); assert.equal(userRec(env, "dana.pilot").blocked, true);
});

/* ===== תצוגה מתקדמת (adv): הרשאה אישית לכל משתמש, נפרדת מסוג החשבון. בפועל: מנהל תמיד כן; אחרת הערך הבוליאני השמור; בלי ערך — לפי הסוג (ארגוני כן, עצמאי לא) ===== */
const setAdv = (env, token, target, adv) => env.call({ action: "setAdv", token, target, adv });
const rowOf = (env, token, name) => env.call({ action: "listUsers", token }).users.find(x => x.user === name);
const writeRec = (env, name, rec) => { env.props["U:" + name] = JSON.stringify(rec); };

test("adv: מטריצת הערך בפועל — מנהל / ארגוני / עצמאי × לא הוכרע / true / false / ערך משובש — בכניסה, ב-me, בהחלפת סיסמה וב-listUsers (advExplicit = ההכרעה השמורה או null)", () => {
  const { env, token } = bootstrapped();
  const stores = [undefined, true, false, "true", 1, null];     // לא-בוליאני ברשומה = לא הוכרע
  let n = 0;
  for (const kind of ["admin", "org", "pilot"]) for (const stored of stores) {
    const name = "adv.user." + (++n);
    const req = { action: "addUser", token, newUser: name, newPass: "some-pass-12345", role: kind === "admin" ? "admin" : "user" };
    if (kind === "pilot") req.org = false;
    assert.ok(env.call(req).ok);
    if (stored !== undefined) { const rec = userRec(env, name); rec.adv = stored; writeRec(env, name, rec); }
    const want = kind === "admin" ? true : (typeof stored === "boolean" ? stored : kind === "org"), what = `${kind} / ${JSON.stringify(stored)}`;
    const lg = env.call({ action: "login", user: name, pass: "some-pass-12345" });
    assert.ok(lg.ok, what); assert.strictEqual(lg.adv, want, "login " + what); assert.ok(lg.features.includes("advView"), what);
    assert.strictEqual(env.call({ action: "me", token: lg.token }).adv, want, "me " + what);
    const row = rowOf(env, token, name);
    assert.strictEqual(row.adv, want, "listUsers " + what);
    assert.strictEqual(row.advExplicit, kind !== "admin" && typeof stored === "boolean" ? stored : null, "advExplicit " + what);
    const cp = env.call({ action: "changePassword", token: lg.token, oldPass: "some-pass-12345", newPass: "other-pass-12345" });
    assert.strictEqual(cp.adv, want, "changePassword " + what);
  }
  assert.equal(n, 18);
  // המנהל שהוקם ב-bootstrap, ומשתמש ישן בלי השדה adv (כמו בכל רשומה שנוצרה לפני העדכון): ברירת מחדל לפי הסוג
  assert.strictEqual(env.call({ action: "login", user: "itzik", pass: PASS }).adv, true);
  assert.deepEqual([rowOf(env, token, "itzik").adv, rowOf(env, token, "itzik").advExplicit], [true, null]);
  assert.ok(!("adv" in userRec(env, "itzik")), "הקמת מנהל לא כותבת adv");
});

test("setAdv: מנהל בלבד; ערך בוליאני בלבד; משתמש לא קיים; מנהל אינו ניתן לשינוי; מטיס שנרשם לבד מקבל ומאבד תצוגה מתקדמת; לא מבטל אסימונים; נשמר בכניסה, בהחלפת סיסמה ובחידוש מנוי; setOrg לא נוגע בהכרעה", () => {
  const { env, token } = withWix();
  const pilot = pilotUser(env);
  assert.strictEqual(pilot.adv, false, "regFinish: מי שנרשם לבד — בלי תצוגה מתקדמת כברירת מחדל");
  assert.ok(!("adv" in userRec(env, "dana.pilot")), "ההרשמה לא כותבת adv: ההכרעה היא של המנהל בלבד");
  const row = () => rowOf(env, token, "dana.pilot"), me = () => env.call({ action: "me", token: pilot.token });
  assert.deepEqual([row().adv, row().advExplicit, row().org], [false, null, false]);
  // הרשאות: מטיס (גם על עצמו), עובד ארגוני (גם על עצמו), בלי אסימון, אסימון שגוי
  assert.ok(env.call({ action: "addUser", token, newUser: "org.staff", newPass: "staff-pass-12345" }).ok);
  const staff = env.call({ action: "login", user: "org.staff", pass: "staff-pass-12345" });
  assert.strictEqual(staff.adv, true);
  assert.equal(setAdv(env, pilot.token, "dana.pilot", true).error, "forbidden");
  assert.equal(setAdv(env, pilot.token, "org.staff", false).error, "forbidden");
  assert.equal(setAdv(env, staff.token, "org.staff", false).error, "forbidden");
  assert.equal(setAdv(env, staff.token, "dana.pilot", true).error, "forbidden");
  assert.equal(env.call({ action: "setAdv", target: "dana.pilot", adv: true }).ok, false);
  assert.equal(setAdv(env, "bad", "dana.pilot", true).ok, false);
  assert.ok(!("adv" in userRec(env, "dana.pilot")) && !("adv" in userRec(env, "org.staff")), "ניסיונות לא מורשים לא שינו דבר");
  assert.strictEqual(me().adv, false); assert.strictEqual(env.call({ action: "me", token: staff.token }).adv, true);
  // קלט
  assert.equal(setAdv(env, token, "nobody", true).error, "no_user");
  assert.equal(setAdv(env, token, undefined, true).error, "no_user");
  for (const bad of [undefined, null, "true", "false", 1, 0, [], {}]) assert.equal(setAdv(env, token, "dana.pilot", bad).error, "bad_adv", JSON.stringify(bad));
  assert.ok(!("adv" in userRec(env, "dana.pilot")), "ערך לא בוליאני לא נשמר");
  // מנהל אינו ניתן לשינוי (גם לא הוא עצמו, ובשני הכיוונים) ונשאר עם תצוגה מתקדמת
  assert.ok(env.call({ action: "addUser", token, newUser: "second.admin", newPass: "admin-pass-12345", role: "admin" }).ok);
  for (const target of ["itzik", "second.admin"]) for (const v of [true, false]) {
    const r = setAdv(env, token, target, v); assert.deepEqual([r.ok, r.error], [false, "is_admin"], target + " " + v);
    assert.ok(!("adv" in userRec(env, target)), target + ": לא נכתב adv");
  }
  assert.strictEqual(env.call({ action: "me", token }).adv, true);
  // מטיס שנרשם לבד: הפעלה — האסימון הקיים ממשיך לעבוד (הרשומה לא עברה tv), סוג החשבון לא משתנה, וכל התשובות מדווחות
  const tv = userRec(env, "dana.pilot").tv;
  const on = setAdv(env, token, "dana.pilot", true);
  assert.deepEqual([on.ok, on.adv], [true, true]);
  assert.strictEqual(userRec(env, "dana.pilot").adv, true); assert.equal(userRec(env, "dana.pilot").tv, tv, "setAdv לא מבטל אסימונים");
  assert.equal(userRec(env, "dana.pilot").org, false, "ההרשאה לא משנה את סוג החשבון");
  let m = me(); assert.ok(m.ok, "האסימון הקיים תקף"); assert.deepEqual([m.adv, m.org], [true, false]);
  assert.deepEqual([row().adv, row().advExplicit, row().org], [true, true, false]);
  // כיבוי: אותו אסימון, מיד
  const off = setAdv(env, token, "dana.pilot", false);
  assert.deepEqual([off.ok, off.adv], [true, false]);
  assert.deepEqual([me().adv, row().adv, row().advExplicit], [false, false, false], "הכרעה מפורשת לכבות");
  // setOrg לא נוגע בהכרעה המפורשת (בשני הכיוונים), גם כשהיא מנוגדת לברירת המחדל של הסוג החדש
  assert.ok(setOrg(env, token, "dana.pilot", true).ok); assert.deepEqual([me().adv, me().org, row().advExplicit], [false, true, false], "ארגוני שהמנהל כיבה לו — נשאר מכובה");
  assert.ok(setAdv(env, token, "dana.pilot", true).ok); assert.ok(setOrg(env, token, "dana.pilot", false).ok);
  assert.deepEqual([me().adv, me().org, row().advExplicit], [true, false, true], "עצמאי שהמנהל הפעיל לו — נשאר מופעל");
  // בכניסה חוזרת, בהחלפת סיסמה ובחידוש מנוי ההכרעה נשמרת
  const lg = env.call({ action: "login", user: "dana.pilot", pass: "dana-pass-1234" }); assert.strictEqual(lg.adv, true);
  const cp = env.call({ action: "changePassword", token: lg.token, oldPass: "dana-pass-1234", newPass: "dana-new-pass-5678" }); assert.strictEqual(cp.adv, true);
  addOrder(env, { email: "pilot@example.com", created: iso(env.now() - DAY) });
  assert.ok(env.call({ action: "regStart", email: "pilot@example.com" }).ok);
  assert.ok(env.call({ action: "regFinish", email: "pilot@example.com", code: codeFrom(env) }).renewed);
  assert.strictEqual(userRec(env, "dana.pilot").adv, true, "חידוש מנוי לא מאפס את ההכרעה");
  assert.strictEqual(env.call({ action: "login", user: "dana.pilot", pass: "dana-new-pass-5678" }).adv, true);
  // משתמש חסום אפשר להכריע לגביו; החסימה לא משתנה
  assert.ok(env.call({ action: "setBlocked", token, target: "dana.pilot", blocked: true }).ok);
  assert.ok(setAdv(env, token, "dana.pilot", false).ok); assert.equal(userRec(env, "dana.pilot").blocked, true);
  // עובד ארגוני: כיבוי אישי; הסוג נשאר ארגוני (שליחה בשם הארגון) והאסימון תקף
  const so = setAdv(env, token, "org.staff", false);
  assert.deepEqual([so.ok, so.adv], [true, false]);
  const sm = env.call({ action: "me", token: staff.token }); assert.deepEqual([sm.ok, sm.adv, sm.org], [true, false, true]);
  assert.deepEqual([rowOf(env, token, "org.staff").adv, rowOf(env, token, "org.staff").advExplicit], [false, false]);
  // ללא הכרעה — ברירת המחדל עוקבת אחרי הסוג (setOrg)
  assert.ok(env.call({ action: "addUser", token, newUser: "flip.user", newPass: "some-pass-12345" }).ok);
  const fl = env.call({ action: "login", user: "flip.user", pass: "some-pass-12345" }); assert.strictEqual(fl.adv, true);
  assert.ok(setOrg(env, token, "flip.user", false).ok); assert.deepEqual([env.call({ action: "me", token: fl.token }).adv, rowOf(env, token, "flip.user").advExplicit], [false, null]);
  assert.ok(setOrg(env, token, "flip.user", true).ok); assert.strictEqual(env.call({ action: "me", token: fl.token }).adv, true);
});

test("adv: לא חושף דבר על משתמשים אחרים — משתמש רגיל מקבל רק את הדגל של עצמו; listUsers/setAdv חסומים לו; הכרעה על אחר לא משנה את תשובותיו", () => {
  const { env, token } = withWix();
  const pilot = pilotUser(env);
  assert.ok(env.call({ action: "addUser", token, newUser: "org.staff", newPass: "staff-pass-12345" }).ok);
  const seen = [JSON.stringify(pilot)];
  const call = o => { const r = env.call(Object.assign({ token: pilot.token }, o)); seen.push(JSON.stringify(r)); return r; };
  const meBefore = call({ action: "me" });
  assert.strictEqual(meBefore.adv, false);
  const lu = call({ action: "listUsers" }); assert.deepEqual([lu.ok, lu.error], [false, "forbidden"]); assert.ok(!("users" in lu));
  call({ action: "listRequests" }); call({ action: "setAdv", target: "org.staff", adv: false }); call({ action: "setAdv", target: "dana.pilot", adv: true });
  assert.ok(setAdv(env, token, "org.staff", false).ok);       // החלטת מנהל על אחר
  const meAfter = call({ action: "me" });
  assert.deepEqual(meAfter, meBefore, "ההכרעה על משתמש אחר לא משנה את תשובת המטיס");
  seen.push(JSON.stringify(env.call({ action: "login", user: "dana.pilot", pass: "dana-pass-1234" })));
  const all = seen.join("\n");
  assert.ok(!all.includes("advExplicit"), "advExplicit הוא של המנהל בלבד");
  assert.ok(!all.includes("org.staff") && !all.includes("itzik"), "שמות משתמשים אחרים לא נחשפים");
  assert.ok(!all.includes(ORG) && !all.includes(OWNER));
  // למנהל כן: השורות נושאות adv ו-advExplicit לכל משתמש
  const rows = env.call({ action: "listUsers", token }).users;
  assert.ok(rows.every(x => typeof x.adv === "boolean" && (x.advExplicit === null || typeof x.advExplicit === "boolean")), JSON.stringify(rows));
  assert.deepEqual(rows.map(x => [x.user, x.adv, x.advExplicit]), [["dana.pilot", false, null], ["itzik", true, null], ["org.staff", false, false]]);
});

test("addUser: org ברירת מחדל true (ארגוני), org:false = מטיס עצמאי, מנהל תמיד ארגוני, ערך לא בוליאני נדחה; משתמשים קיימים בלי שדה: admin => ארגוני, אחרת עצמאי", () => {
  const { env, token } = bootstrapped();
  const add = (name, extra) => env.call({ action: "addUser", token, newUser: name, newPass: "some-pass-12345", ...extra });
  assert.ok(add("def.user").ok); assert.ok(add("pil.user", { org: false }).ok); assert.ok(add("org.user", { org: true }).ok);
  assert.ok(add("adm.one", { role: "admin" }).ok); assert.ok(add("adm.two", { role: "admin", org: false }).ok);
  assert.deepEqual(["def.user", "pil.user", "org.user", "adm.one", "adm.two"].map(n => userRec(env, n).org), [true, false, true, true, true]);
  for (const bad of ["false", "true", 0, 1, [], {}]) assert.equal(add("bad" + String(typeof bad) + JSON.stringify(bad).length, { org: bad }).error, "bad_org", JSON.stringify(bad));
  assert.equal(add("null.org", { org: null }).ok, true, "null = לא צוין => ברירת מחדל"); assert.equal(userRec(env, "null.org").org, true);
  const lu = env.call({ action: "listUsers", token }).users, orgOf = n => lu.find(u => u.user === n).org;
  assert.deepEqual(["def.user", "pil.user", "org.user", "adm.one", "adm.two", "itzik"].map(orgOf), [true, false, true, true, true, true]);
  assert.equal(userRec(env, "itzik").org, true, "מנהל שהוקם ב-bootstrap");
  // רשומות ישנות בלי שדה org
  for (const n of ["def.user", "pil.user", "adm.two", "itzik"]) { const r = userRec(env, n); delete r.org; env.props["U:" + n] = JSON.stringify(r); }
  const lu2 = env.call({ action: "listUsers", token }).users, org2 = n => lu2.find(u => u.user === n).org;
  assert.deepEqual(["def.user", "pil.user", "adm.two", "itzik"].map(org2), [false, false, true, true], "בלי שדה: role admin => ארגוני, אחרת עצמאי");
  assert.equal(env.call({ action: "login", user: "pil.user", pass: "some-pass-12345" }).org, false);
  assert.equal(env.call({ action: "login", user: "itzik", pass: PASS }).org, true);
  // ערך משובש ברשומה (למשל מחרוזת) אינו נחשב ארגוני, ומנהל נשאר ארגוני גם אם הרשומה נערכה ל-false
  const r1 = userRec(env, "def.user"); r1.org = "true"; env.props["U:def.user"] = JSON.stringify(r1);
  const r2 = userRec(env, "adm.one"); r2.org = false; env.props["U:adm.one"] = JSON.stringify(r2);
  const lu3 = env.call({ action: "listUsers", token }).users;
  assert.equal(lu3.find(u => u.user === "def.user").org, false); assert.equal(lu3.find(u => u.user === "adm.one").org, true);
});

test("יומן: כל בקשה נושאת kind לפי סוג החשבון ברגע saveBegin ('org'|'pilot'); listRequests מחזיר kind (ומסנן לפיו); ישנה בלי kind = ארגונית; הסוג נשאר גם אחרי setOrg", () => {
  const { env, token } = withWix(); goLive(env, token);
  const pilot = pilotUser(env);
  const ra = savedRequest(env, token, "ארגוני — 07.03.2027"), rp = savedRequest(env, pilot.token, "עצמאי — 07.03.2027");
  let log = logOf(env);
  assert.equal(log.find(e => e.id === ra.folderId).kind, "org"); assert.equal(log.find(e => e.id === rp.folderId).kind, "pilot");
  const rows = () => env.call({ action: "listRequests", token }).requests;
  assert.deepEqual(rows().map(x => [x.name, x.kind]).sort(), [["ארגוני — 07.03.2027", "org"], ["עצמאי — 07.03.2027", "pilot"]]);
  assert.deepEqual(env.call({ action: "listRequests", token, kind: "pilot" }).requests.map(x => x.name), ["עצמאי — 07.03.2027"]);
  assert.deepEqual(env.call({ action: "listRequests", token, kind: "org" }).requests.map(x => x.name), ["ארגוני — 07.03.2027"]);
  assert.equal(env.call({ action: "listRequests", token, kind: "other" }).requests.length, 2, "kind לא מוכר = בלי סינון");
  assert.equal(env.call({ action: "listRequests", token: pilot.token }).error, "forbidden", "רק מנהל רואה את היומן");
  // שמירה חוזרת (גם בידי מנהל, בתמיכה) לא משנה את הסוג; הסבה לארגוני לא משנה בקשות קיימות
  const again = env.call({ action: "saveBegin", token, folderName: "עצמאי — 07.03.2027", rid: rp.rid });
  assert.ok(again.ok); assert.equal(again.folderId, rp.folderId);
  assert.ok(setOrg(env, token, "dana.pilot", true).ok);
  const rp2 = savedRequest(env, pilot.token, "אחרי הסבה — 07.03.2027");
  assert.equal(rows().find(x => x.name === "עצמאי — 07.03.2027").kind, "pilot");
  assert.equal(rows().find(x => x.name === "אחרי הסבה — 07.03.2027").kind, "org", "בקשה חדשה אחרי ההסבה היא ארגונית");
  assert.deepEqual(pathOf(env, rp2.folderId), ["הארגון", "אחרי הסבה — 07.03.2027"]);
  // רשומה ישנה בלי kind
  log = logOf(env); delete log.find(e => e.id === rp.folderId).kind;
  env.folders.ROOT.files.find(f => f.name === "_יומן בקשות.json").bytes = Buffer.from(JSON.stringify(log));
  assert.equal(rows().find(x => x.name === "עצמאי — 07.03.2027").kind, "org", "בלי kind נחשבת ארגונית");
});

test("listUsers: סיכומים נפרדים לפי סוג בקשה (totals.org / totals.pilot) — בקשות ושליחות חיות; org לכל משתמש", () => {
  const { env, token } = withWix(); goLive(env, token);
  const pa = pilotUser(env, "a@example.com", "pilot.a"), pb = pilotUser(env, "b@example.com", "pilot.b");
  const orgReqs = ["א", "ב", "ג"].map(x => savedRequest(env, token, "ארגון " + x + " — 08.03.2027"));
  const pilotReqs = [[pa, "א"], [pa, "ב"], [pb, "ג"], [pb, "ד"], [pb, "ה"]].map(([p, x]) => savedRequest(env, p.token, "מטיס " + x + " — 08.03.2027"));
  assert.ok(sendTo(env, token, orgReqs[0].folderId).ok); assert.ok(sendTo(env, token, orgReqs[1].folderId, { target: "self" }).ok);
  assert.ok(sendTo(env, pa.token, pilotReqs[0].folderId).ok); assert.ok(sendTo(env, pb.token, pilotReqs[2].folderId).ok); assert.ok(sendTo(env, pb.token, pilotReqs[3].folderId).ok);
  assert.ok(sendTo(env, pb.token, pilotReqs[4].folderId, { target: "self" }).ok);
  const lu = env.call({ action: "listUsers", token });
  assert.deepEqual(lu.totals, { org: { requests: 3, sent: 1 }, pilot: { requests: 5, sent: 3 } });
  const u = n => lu.users.find(x => x.user === n);
  assert.deepEqual([u("itzik").requests, u("itzik").sent, u("itzik").org], [3, 1, true]);
  assert.deepEqual([u("pilot.a").requests, u("pilot.a").sent, u("pilot.a").org], [2, 1, false]);
  assert.deepEqual([u("pilot.b").requests, u("pilot.b").sent, u("pilot.b").org], [3, 2, false]);
  assert.equal(env.call({ action: "listUsers", token: pa.token }).error, "forbidden", "הסיכומים למנהל בלבד");
  // יומן פגום: totals מאופסים והמנהל עדיין מנהל משתמשים
  env.folders.ROOT.files.find(f => f.name === "_יומן בקשות.json").bytes = Buffer.from("{not json");
  const bad = env.call({ action: "listUsers", token });
  assert.ok(bad.ok && bad.logError); assert.deepEqual(bad.totals, { org: { requests: 0, sent: 0 }, pilot: { requests: 0, sent: 0 } });
});

test("תיקיות דרייב: בקשה ארגונית ב'הארגון', בקשת מטיס ב'מטיסים/<משתמש>'; יצירה לפי דרישה וללא כפילויות; שם ייחודי בתוך תיקיית האב; הקישור למנהל בלבד", () => {
  const { env, token } = withWix();
  assert.deepEqual(childrenOf(env, "ROOT").map(f => f.name), [], "בהתחלה אין תיקיות");
  const p1 = pilotUser(env, "p1@example.com", "pilot.one"), p2 = pilotUser(env, "p2@example.com", "pilot.two");
  const NAME = "אתר — 09.03.2027";
  const a1 = savedRequest(env, token, NAME), a2 = savedRequest(env, token, NAME), x1 = savedRequest(env, p1.token, NAME), x2 = savedRequest(env, p1.token, NAME), y1 = savedRequest(env, p2.token, NAME);
  assert.deepEqual(pathOf(env, a1.folderId), ["הארגון", NAME]); assert.deepEqual(pathOf(env, a2.folderId), ["הארגון", NAME + " (2)"]);
  assert.deepEqual(pathOf(env, x1.folderId), ["מטיסים", "pilot.one", NAME]); assert.deepEqual(pathOf(env, x2.folderId), ["מטיסים", "pilot.one", NAME + " (2)"]);
  assert.deepEqual(pathOf(env, y1.folderId), ["מטיסים", "pilot.two", NAME], "אותו שם אצל מטיס אחר: תיקייה אישית נפרדת, בלי סיומת");
  // השם שמוחזר לכל אחד = השם בפועל; אין כפילות של תיקיות עוטפות
  assert.deepEqual([a2.name, x2.name, y1.name], [NAME + " (2)", NAME + " (2)", NAME]);
  const names = id => childrenOf(env, id).map(f => f.name).sort();
  assert.deepEqual(names("ROOT"), ["הארגון", "מטיסים"]);
  const pilotsId = childrenOf(env, "ROOT").find(f => f.name === "מטיסים").id;
  assert.deepEqual(names(pilotsId), ["pilot.one", "pilot.two"]);
  // הקישור (url) מוחזר למנהל בלבד; למטיס — לא
  assert.match(a1.url, /^https:\/\/drive\//); assert.ok(!("url" in x1), "מטיס לא מקבל קישור לדרייב");
  // שמירה חוזרת (אותו rid) נשארת באותה תיקייה, בלי תיקיות חדשות
  const before = Object.keys(env.folders).length;
  assert.equal(env.call({ action: "saveBegin", token: p1.token, folderName: NAME, rid: x1.rid }).folderId, x1.folderId);
  assert.equal(env.call({ action: "saveBegin", token, folderName: NAME, rid: a1.rid }).folderId, a1.folderId);
  assert.equal(Object.keys(env.folders).length, before);
  // תיקייה שנזרקה לפח נוצרת מחדש אצל הבעלים (גם כשמנהל משחזר), לא אצל המנהל
  env.folders[x1.folderId].trashed = true;
  const re = env.call({ action: "saveBegin", token, folderName: NAME, rid: x1.rid });
  assert.ok(re.ok && re.folderId !== x1.folderId, JSON.stringify(re));
  assert.deepEqual(pathOf(env, re.folderId), ["מטיסים", "pilot.one", NAME], "נוצרה מחדש בתיקייה האישית של המטיס, ולא ב'הארגון'");
  assert.equal(names(pilotsId).length, 2, "אין תיקייה אישית כפולה");
  assert.equal(logOf(env).find(e => e.rid === x1.rid).kind, "pilot");
  // מחיקת המטיס: התיקייה נשארת בדרייב
  assert.ok(env.call({ action: "deleteUser", token, target: "pilot.two" }).ok);
  assert.deepEqual(pathOf(env, y1.folderId), ["מטיסים", "pilot.two", NAME]); assert.ok(!env.folders[y1.folderId].trashed);
});

test("תיקיות דרייב: יצירה אידמפוטנטית גם בקריאות מקבילות (נעילת הסקריפט), ולא נוצרות תיקיות עוטפות כשהבקשה נדחית; כפילות ידנית/פח/בקשה ישנה בשם עוטף", () => {
  const { env, token } = withWix();
  const p1 = pilotUser(env, "p1@example.com", "pilot.one"), p2 = pilotUser(env, "p2@example.com", "pilot.two");
  // קריאה מקבילה באמצע יצירת התיקייה העוטפת: הנעילה מחזירה busy, ואחרי שהראשונה מסתיימת — אין כפילות
  env.lock.strict = true;
  let nested = null;
  env.hooks.beforeCreateFolder = n => { if (n === "מטיסים" && !nested) nested = env.call({ action: "saveBegin", token: p2.token, folderName: "מקביל — 10.03.2027", rid: newRid() }); };
  const first = env.call({ action: "saveBegin", token: p1.token, folderName: "ראשון — 10.03.2027", rid: newRid() });
  env.hooks.beforeCreateFolder = null;
  assert.ok(first.ok, JSON.stringify(first)); assert.equal(nested.error, "busy", "קריאה מקבילה נדחית בנעילה");
  const retry = env.call({ action: "saveBegin", token: p2.token, folderName: "מקביל — 10.03.2027", rid: newRid() });
  assert.ok(retry.ok);
  assert.equal(childrenOf(env, "ROOT").filter(f => f.name === "מטיסים").length, 1);
  env.lock.strict = false;
  // בקשה שנדחתה (תקרה) לא יוצרת תיקיות עוטפות
  const { env: e2, token: t2 } = withWix(); const q = pilotUser(e2, "q@example.com", "pilot.q");
  vm.runInContext("CFG.MAX_NEW_FOLDERS_PER_HOUR = 0", e2.sandbox);
  assert.equal(e2.call({ action: "saveBegin", token: q.token, folderName: "דחוי — 10.03.2027", rid: newRid() }).error, "rate");
  assert.equal(e2.call({ action: "saveBegin", token: t2, folderName: "דחוי — 10.03.2027", rid: newRid() }).error, "rate");
  assert.deepEqual(childrenOf(e2, "ROOT").map(f => f.name), [], "לא נוצרו 'הארגון'/'מטיסים' לבקשה שנדחתה");
  // תיקיית 'הארגון' שבפח: נוצרת חדשה (כמו Drive האמיתי, getFoldersByName לא מחזיר פריטים בפח)
  const a = savedRequest(env, token, "פח — 10.03.2027");
  const orgId = childrenOf(env, "ROOT").find(f => f.name === "הארגון").id; env.folders[orgId].trashed = true;
  const b = savedRequest(env, token, "אחרי פח — 10.03.2027");
  assert.notEqual(env.folders[b.folderId].parent, orgId); assert.equal(childrenOf(env, "ROOT").filter(f => f.name === "הארגון").length, 1);
  assert.ok(a.ok);
  // בקשה ישנה (תיקיית בקשה בעומק 1) ששמה במקרה 'מטיסים' אינה נחשבת תיקייה עוטפת
  const { env: e3, token: t3 } = withWix(); const w = pilotUser(e3, "w@example.com", "pilot.w");
  const legacy = e3.call({ action: "saveBegin", token: t3, folderName: "שם", rid: newRid() });
  e3.folders[legacy.folderId].parent = "ROOT"; e3.folders[legacy.folderId].name = "מטיסים";      // כמו בקשה ישנה בעומק 1 ששמה זהה לשם העוטף
  const log3 = logOf(e3); log3[0].parent = "ROOT"; delete log3[0].kind; e3.folders.ROOT.files.find(f => f.name === "_יומן בקשות.json").bytes = Buffer.from(JSON.stringify(log3));
  const fresh = savedRequest(e3, w.token, "חדש — 10.03.2027");
  assert.deepEqual(pathOf(e3, fresh.folderId), ["מטיסים", "pilot.w", "חדש — 10.03.2027"]);
  assert.equal(childrenOf(e3, legacy.folderId).length, 0, "לא נכנס לתוך הבקשה הישנה");
  assert.equal(childrenOf(e3, "ROOT").filter(f => f.name === "מטיסים").length, 2, "נוצרה תיקייה עוטפת אמיתית לצד הבקשה הישנה");
});

test("requestFolder_: עומק 1 (ישנות, כולל ללא סוג) ועומק 2-3 החדשות עובדות בכל הפעולות; התיקייה הראשית, עומק 4, תיקיות עוטפות ותיקיות מחוץ לעץ נדחות", () => {
  const { env, token } = withWix(); goLive(env, token);
  const pilot = pilotUser(env);
  // בקשה ישנה בעומק 1 (נוצרה לפני ההפרדה): תיקייה ישירות תחת הראשית, רשומת יומן בלי kind ובלי parent — של מנהל ושל מטיס
  let legSeq = 0;
  const mkLegacy = (owner, name) => {
    const id = "LEG" + ++legSeq; env.folders[id] = { id, name, parent: "ROOT", files: [] };
    const f = env.folders.ROOT.files.find(x => x.name === "_יומן בקשות.json"), log = JSON.parse(f.bytes.toString());
    log.push({ id, rid: crypto.randomBytes(12).toString("hex"), name, user: owner, created: Date.now(), saved: Date.now(), lastUser: owner, ready: false, sent: [] });
    f.bytes = Buffer.from(JSON.stringify(log)); return { id, rid: log[log.length - 1].rid };
  };
  savedRequest(env, token, "פתיח — 11.03.2027");        // יוצר את קובץ היומן
  for (const [who, tok, owner] of [["מנהל", token, "itzik"], ["מטיס", pilot.token, "dana.pilot"]]) {
    const leg = mkLegacy(owner, "ישנה של " + who + " — 11.03.2027");
    for (const [n, mime] of STD_FILES) assert.ok(env.call({ action: "saveFile", token: tok, folderId: leg.id, name: n, mime, b64: b64("x") }).ok, who + " saveFile " + n);
    assert.equal(env.call({ action: "saveEnd", decl: DECL, token: tok, folderId: leg.id, ready: true }).ready, true, who);
    const r = sendTo(env, tok, leg.id); assert.ok(r.ok, who + " " + JSON.stringify(r));
    const row = env.call({ action: "listRequests", token }).requests.find(x => x.name.startsWith("ישנה של " + who));
    assert.equal(row.kind, "org", "בלי kind = ארגונית"); assert.equal(row.sentLive, 1);
    // saveBegin על rid ישן ממשיך באותה תיקייה (לא עוברת) — אחרי שליחה חיה נעולה
    assert.equal(env.call({ action: "saveBegin", token: tok, folderName: "x", rid: leg.rid }).error, "already_sent");
  }
  const leg2 = mkLegacy("dana.pilot", "ישנה פתוחה — 11.03.2027");
  const sb = env.call({ action: "saveBegin", token: pilot.token, folderName: "ישנה פתוחה — 11.03.2027", rid: leg2.rid });
  assert.ok(sb.ok && sb.folderId === leg2.id, "המשך עריכה בתיקייה הישנה"); assert.deepEqual(pathOf(env, leg2.id), ["ישנה פתוחה — 11.03.2027"]);
  // בקשות חדשות בעומק 2 (ארגוני) ו-3 (מטיס)
  const orgReq = savedRequest(env, token, "חדשה ארגונית — 11.03.2027"), pilotReq = savedRequest(env, pilot.token, "חדשה מטיס — 11.03.2027");
  assert.ok(sendTo(env, token, orgReq.folderId, { target: "self" }).ok); assert.ok(sendTo(env, pilot.token, pilotReq.folderId, { target: "self" }).ok);
  // דחייה: הראשית עצמה (גם אם רשומה ביומן), עומק 4, תיקיית אב עוטפת, תיקייה מחוץ לעץ, ותיקייה שאינה קיימת
  const logFile = env.folders.ROOT.files.find(x => x.name === "_יומן בקשות.json");
  const addEntry = id => { const log = JSON.parse(logFile.bytes.toString()); log.push({ id, rid: crypto.randomBytes(12).toString("hex"), name: id, user: "itzik", created: 1, saved: 1, lastUser: "itzik", ready: true, sent: [] }); logFile.bytes = Buffer.from(JSON.stringify(log)); };
  env.folders.DEEP = { id: "DEEP", name: "עמוק", parent: pilotReq.folderId, files: [] };            // עומק 4
  env.folders.OUT = { id: "OUT", name: "מחוץ", parent: null, files: [] };
  env.folders.OUTKID = { id: "OUTKID", name: "ילד", parent: "OUT", files: [] };
  env.folders.OFFCHAIN = { id: "OFFCHAIN", name: "שרשרת", parent: "OUTKID", files: [] };
  for (const id of ["ROOT", "DEEP", "OUT", "OUTKID", "OFFCHAIN", "nope"]) {
    if (id !== "nope") addEntry(id);      // גם עם רשומת יומן — התיקייה נדחית בגלל מיקומה
    const tag = id + " (" + (env.folders[id] ? env.folders[id].name : "-") + ")";
    for (const r of [
      env.call({ action: "saveFile", token, folderId: id, name: "x.png", mime: "image/png", b64: b64("x") }),
      env.call({ action: "saveEnd", decl: DECL, token, folderId: id, ready: true }),
      sendTo(env, token, id, { target: "self" }),
    ]) assert.equal(r.error, "bad_folder", tag + " " + JSON.stringify(r));
  }
  // התיקיות העוטפות עצמן (עומק 1-2) נדחות אם אין להן רשומת יומן
  const { env: e2, token: t2 } = withWix(); savedRequest(e2, t2, "ר — 11.03.2027");
  const w2 = childrenOf(e2, "ROOT").find(f => f.name === "הארגון").id;
  for (const r of [e2.call({ action: "saveFile", token: t2, folderId: w2, name: "x.png", mime: "image/png", b64: b64("x") }), e2.call({ action: "saveEnd", decl: DECL, token: t2, folderId: w2, ready: true }), sendTo(e2, t2, w2)]) assert.equal(r.error, "bad_folder");
  assert.equal(readLogRaw(e2).length, 1);
});

test("חשבון ארגוני פטור מהתקרות הכוללות של דליי הקצב (לא מהאישיות); מטיסים שמילאו אותן לא מרעיבים אותו", () => {
  const { env, token } = calmWix(); goLive(env, token);      // שעון מיושר: מוני השעה לא מתאפסים באמצע הבדיקה
  vm.runInContext("CFG.MAX_COPIES_PER_HOUR_ALL = 2; CFG.MAX_OFFICE_PER_HOUR_ALL = 1", env.sandbox);
  const ps = [1, 2, 3, 4].map(i => pilotUser(env, "ex" + i + "@example.com", "pilot.ex" + i));
  const rs = ps.map((p, i) => savedRequest(env, p.token, "פטור " + i + " — 12.03.2027"));
  assert.ok(sendTo(env, ps[0].token, rs[0].folderId, { target: "self" }).ok); assert.ok(sendTo(env, ps[1].token, rs[1].folderId, { target: "self" }).ok);
  assert.deepEqual(["scope", "kind"].map(k => sendTo(env, ps[2].token, rs[2].folderId, { target: "self" })[k]), ["all", "copy"], "מטיס חוסם בתקרה הכוללת של עותקים");
  assert.ok(sendTo(env, ps[0].token, rs[0].folderId).ok);
  assert.deepEqual(["scope", "kind"].map(k => sendTo(env, ps[3].token, rs[3].folderId)[k]), ["all", "office"], "ומטיס חוסם בתקרה הכוללת של שליחות חיות");
  // המנהל, וכל חשבון ארגוני אחר (נוסף ידנית), עוברים — בשני הדליים
  env.call({ action: "addUser", token, newUser: "org.staff", newPass: "staff-pass-12345" });
  const staff = env.call({ action: "login", user: "org.staff", pass: "staff-pass-12345" });
  let seq = 0;
  for (const tok of [token, staff.token]) {
    assert.ok(sendTo(env, tok, savedRequest(env, tok, "ארגון עותק " + ++seq + " — 12.03.2027").folderId, { target: "self" }).ok, "עותק");
    assert.ok(sendTo(env, tok, savedRequest(env, tok, "ארגון חי " + ++seq + " — 12.03.2027").folderId).ok, "שליחה חיה");
  }
  // והם עדיין נספרים בסך הכול (הדלי הכללי נשאר מדויק) ובמגבלה האישית
  assert.deepEqual(["scope", "kind"].map(k => sendTo(env, ps[3].token, rs[3].folderId)[k]), ["all", "office"]);
  vm.runInContext("CFG.MAX_COPIES_PER_HOUR = 2; CFG.MAX_OFFICE_PER_HOUR = 2", env.sandbox);
  env.advance(61 * 60000);
  const rr = [1, 2, 3].map(i => savedRequest(env, token, "אישי " + i + " — 12.03.2027").folderId);
  assert.ok(sendTo(env, token, rr[0], { target: "self" }).ok); assert.ok(sendTo(env, token, rr[1], { target: "self" }).ok);
  assert.deepEqual(["scope", "kind"].map(k => sendTo(env, token, rr[2], { target: "self" })[k]), ["user", "copy"], "התקרה האישית של עותקים חלה גם על הארגון");
  assert.ok(sendTo(env, token, rr[0]).ok); assert.ok(sendTo(env, token, rr[1]).ok);
  assert.deepEqual(["scope", "kind"].map(k => sendTo(env, token, rr[2])[k]), ["user", "office"], "והתקרה האישית של שליחות חיות");
  // חשבון שהוסב מארגוני לעצמאי מאבד את הפטור
  assert.ok(setOrg(env, token, "org.staff", false).ok);
  env.advance(61 * 60000);
  vm.runInContext("CFG.MAX_COPIES_PER_HOUR_ALL = 0", env.sandbox);
  assert.equal(sendTo(env, staff.token, savedRequest(env, staff.token, "הוסב — 12.03.2027").folderId, { target: "self" }).scope, "all");
  assert.ok(sendTo(env, token, rr[0], { target: "self" }).ok, "המנהל עדיין פטור");
});

test("מטיס עצמאי: כל הפעולות על בקשות של עצמו בלבד גם עם התיקיות החדשות (עצמאות בין מטיסים בדרייב ובשליחה); מנהל ממשיך לתמוך", () => {
  const { env, token } = withWix(); goLive(env, token);
  const p1 = pilotUser(env, "p1@example.com", "pilot.one"), p2 = pilotUser(env, "p2@example.com", "pilot.two");
  const r1 = savedRequest(env, p1.token, "פרטי — 13.03.2027");
  assert.equal(env.call({ action: "saveFile", token: p2.token, folderId: r1.folderId, name: "x.png", mime: "image/png", b64: b64("x") }).error, "forbidden");
  assert.equal(env.call({ action: "saveEnd", decl: DECL, token: p2.token, folderId: r1.folderId, ready: true }).error, "forbidden");
  assert.equal(sendTo(env, p2.token, r1.folderId).error, "forbidden");
  assert.equal(env.call({ action: "saveBegin", token: p2.token, folderName: "פרטי — 13.03.2027", rid: r1.rid }).error, "forbidden");
  assert.ok(env.call({ action: "saveFile", token, folderId: r1.folderId, name: "תמיכה.png", mime: "image/png", b64: b64("x") }).ok, "מנהל (תמיכה) כותב");
  assert.equal(env.call({ action: "saveEnd", decl: DECL, token, folderId: r1.folderId, ready: true }).ready, true);
  assert.ok(sendTo(env, p1.token, r1.folderId).ok);
});

test("README של השרת: כל קבוע CFG שמוזכר בו קיים בקוד (מונע סטייה בין התיעוד למימוש), והמספרים שנקבעו מופיעים בו", () => {
  const readme = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "apps-script", "README.md"), "utf8");
  const { sandbox } = makeEnv();
  const cfg = vm.runInContext("CFG", sandbox);
  const named = [...new Set([...readme.matchAll(/`([A-Z][A-Z0-9_]{3,})`/g)].map(m => m[1]))].filter(n => /^(MAX|LOG|CODE|MAIL|REQUIRE|VALID|REMIND|ROOT|WIX|SENDER|RENEW|REG|ADMIN|ORG|PILOTS|RECHECK)_/.test(n) && !["WIX_API_KEY", "MAIL_MODE", "REG_MAILS", "REG_NOTICKET"].includes(n));   // אלה Script Properties ולא CFG
  assert.ok(named.length >= 10, "נמצאו קבועים: " + named.join(","));
  for (const n of named) assert.ok(n in cfg, "README מזכיר את " + n + " אבל אין אותו ב-CFG");
  for (const [k, v] of [["MAX_OFFICE_PER_HOUR", 10], ["MAX_OFFICE_PER_HOUR_ALL", 60], ["MAX_COPIES_PER_HOUR", 10], ["MAX_COPIES_PER_HOUR_ALL", 120], ["MAX_SEND_ATTEMPTS_PER_HOUR", 40], ["MAIL_QUOTA_RESERVE", 20], ["LOG_MAX", 2000], ["LOG_KEEP_DAYS", 30], ["CODE_FAIL_MAX", 10], ["CODE_FAIL_HOURS", 6],
    ["MAIL_QUOTA_RESERVE_REG", 8], ["REG_PER_EMAIL_HOUR", 5], ["REG_WIX_PER_HOUR", 600], ["REG_MAILS_PER_HOUR", 150], ["REG_MAILS_PER_DAY", 400], ["REG_MAILS_PER_EMAIL_DAY", 10], ["REG_EXISTS_HOURS", 24], ["REG_NOTICKET_HOURS", 24], ["REG_NOTICKET_PER_HOUR", 20], ["REG_NOTICKET_PER_DAY", 100],
    ["MAX_FOLDER_FILES", 12], ["MAX_UPLOAD_BYTES_PER_HOUR", 400 * 1048576], ["MAX_UPLOAD_BYTES_PER_DAY", 1000 * 1048576], ["MAX_OPEN_REQUESTS_PER_USER", 60], ["MAX_SENT_PER_REQUEST", 100]])
    assert.equal(cfg[k], v, k);
  assert.ok(!("REG_PER_HOUR" in cfg), "המכסה הכללית הישנה (60 בשעה) בוטלה");
  assert.ok(cfg.MAIL_QUOTA_RESERVE_REG < cfg.MAIL_QUOTA_RESERVE, "קודי הרשמה משאירים רזרבה קטנה מזו של עותקים: משרד נוטאם ← קודים ← עותקים");
  assert.ok(cfg.MAX_FOLDER_BYTES <= cfg.MAX_MAIL_BYTES && cfg.REG_MAILS_PER_HOUR > 100, "תקרת תיקייה ≤ תקרת מייל; התקציב השעתי מכסה 100 נרשמים");
  assert.ok(cfg.MAX_COPIES_PER_HOUR_ALL >= 60, "תקרה כוללת לעותקים לא נמוכה מ-60");
  for (const fn of ["showMailQuota", "initialize", "installTrigger"]) assert.ok(readme.includes("`" + fn + "`"), "README מזכיר את " + fn);
  for (const k of ["REG_NOTICKET_HOURS", "REG_NOTICKET_PER_HOUR", "REG_NOTICKET_PER_DAY", "REG_NOTICKET"]) assert.ok(readme.includes("`" + k + "`"), "README מזכיר את " + k);   // הודעת 'לא נמצא כרטיס': שלושת הקבועים והספר ב-Script Properties
  assert.ok(cfg.REG_NOTICKET_PER_HOUR <= cfg.REG_NOTICKET_PER_DAY && cfg.REG_NOTICKET_PER_DAY <= 300, "התקציב השעתי ≤ היומי, והיומי בתוך תקרת הרשומה (300)");
  // הפרדה בין הארגון למטיסים: הקבועים החדשים, הפעולות והשדות מתועדים, וערכי ברירת המחדל זהים לחוזה
  for (const [k, v] of [["ADMIN_COPY_TO", "office@icd.org.il"], ["ORG_FOLDER_NAME", "הארגון"], ["PILOTS_FOLDER_NAME", "מטיסים"], ["SENDER_NAME", "הארגון הישראלי לרחפנים - ICD"], ["SENDER_SUFFIX", " — דרך מערכת בקשות הטיסה"], ["SENDER_FALLBACK", "מטיס"], ["SENDER_MAX", 60]]) {
    assert.equal(cfg[k], v, k);
    assert.ok(readme.includes("`" + k + "`"), "README מזכיר את " + k);
  }
  assert.deepEqual(Array.from(cfg.FEATURES), ["sendTarget", "orgSplit", "advView", "myRequests", "recheck", "mailSkipsCoord", "clientLog"]);
  for (const w of ["setAdv", "advView", "bad_adv", "advExplicit", "setOrg", "fromName", "orgSplit", "totals", "kind", "copyToIsOwner", "is_admin", "bad_org", "no_owner", "הארגון/", "מטיסים/<", "htmlBody"]) assert.ok(readme.includes(w), "README מזכיר את " + w);
});

/* ===== גוף המייל: htmlBody (מימין לשמאל, תבליטים) לצד גוף טקסט רגיל ===== */
const htmlOf = (env, text) => vm.runInContext("htmlBody_", env.sandbox)(text);
const RTL_ROOT = '<div dir="rtl" style="direction:rtl;text-align:right;';
const tagNames = html => [...html.matchAll(/<\/?([a-z0-9]+)/gi)].map(m => m[1].toLowerCase());
const bareHtml = html => html.replace(/ style="[^"]*"/g, "");      // המבנה בלי העיצוב
const BULLET_BODY = "הבקשה לסגירה אווירית מצורפת (טופס Word מלא).\n• מקום: פי גלילות, תל אביב\n• תאריך: 22.10.2026, 08:00–12:00\n• קבצים: Word, KML, ארבע מפות\n\nבברכה,\nדנה";

test("htmlBody_: שורש מימין לשמאל ומיושר לימין; שורות '• ' רצופות = רשימה אחת (RTL, תבליטים מימין); שורה ריקה = רווח; שורה אחרת = שורה בפני עצמה", () => {
  const { env } = bootstrapped();
  const h = htmlOf(env, BULLET_BODY);
  assert.ok(h.startsWith(RTL_ROOT) && h.endsWith("</div>"), h);
  assert.equal(bareHtml(h), '<div dir="rtl"><div>הבקשה לסגירה אווירית מצורפת (טופס Word מלא).</div><ul dir="rtl"><li>מקום: פי גלילות, תל אביב</li><li>תאריך: 22.10.2026, 08:00–12:00</li><li>קבצים: Word, KML, ארבע מפות</li></ul><br><div>בברכה,</div><div>דנה</div></div>');
  const ul = /<ul dir="rtl" style="([^"]*)">/.exec(h)[1];
  assert.match(ul, /direction:rtl/); assert.match(ul, /text-align:right/); assert.match(ul, /padding:0 \d+px 0 0/, "מרווח לתבליט מצד ימין");
  assert.equal([...h.matchAll(/<li style="text-align:right">/g)].length, 3);
  assert.match(h.slice(RTL_ROOT.length, h.indexOf('">')), /font-family:[^;]+;font-size:\d+px/, "גופן קריא");
  assert.ok(!h.includes("• "), "התבליט הטקסטואלי הוחלף בתבליט של הרשימה");
});

test("htmlBody_: שתי רשימות מופרדות בשורה ריקה = שתי רשימות; שורה ריקה בהתחלה/בסוף לא הופכת לרווח; כמה שורות ריקות = כמה רווחים", () => {
  const { env } = bootstrapped();
  assert.equal(bareHtml(htmlOf(env, "• א\n• ב\n\n• ג")), '<div dir="rtl"><ul dir="rtl"><li>א</li><li>ב</li></ul><br><ul dir="rtl"><li>ג</li></ul></div>');
  assert.equal(bareHtml(htmlOf(env, "\n  \nשלום\n\n\n\nסוף\n \n")), '<div dir="rtl"><div>שלום</div><br><br><br><div>סוף</div></div>');
  for (const empty of ["", "\n\n", "   "]) { const h = htmlOf(env, empty); assert.ok(h.startsWith(RTL_ROOT) && h.endsWith("</div>") && !/<(ul|li|br)/.test(h), JSON.stringify(empty)); }
});

test("htmlBody_: גוף ישן בלי תבליטים נשאר שורות (RTL תקין); '•' בלי רווח או עם הזחה אינו תבליט", () => {
  const { env } = bootstrapped();
  const h = htmlOf(env, "שם: פי גלילות\nתאריך: 22.10.2026\n\nמצורף טופס.");
  assert.ok(h.startsWith(RTL_ROOT) && !h.includes("<ul"));
  assert.equal(bareHtml(h), '<div dir="rtl"><div>שם: פי גלילות</div><div>תאריך: 22.10.2026</div><br><div>מצורף טופס.</div></div>');
  const h2 = htmlOf(env, "•בלי רווח\n  • מוזח\n• באמת");
  assert.equal([...h2.matchAll(/<li/g)].length, 1); assert.equal(bareHtml(h2), '<div dir="rtl"><div>•בלי רווח</div><div>• מוזח</div><ul dir="rtl"><li>באמת</li></ul></div>');
  assert.equal(bareHtml(htmlOf(env, "• א ב\n• ג")), '<div dir="rtl"><ul dir="rtl"><li>א ב</li><li>ג</li></ul></div>', "U+2028 בתוך שורת תבליט לא שובר אותה");
});

test("htmlBody_: כל הטקסט עובר escape (& < > \" ') — אין תגית, תכונה, קישור או תמונה שנוצרים מהגוף", () => {
  const { env } = bootstrapped();
  const evil = "<script>alert(\"x\")</script> & 'q' <img src=x onerror=1> <a href=\"http://evil.example\">לחצו</a>\n• <b>x</b>\n• a&amp;b \" onmouseover=\"alert(1)\n</div><div dir=\"ltr\">";
  const h = htmlOf(env, evil);
  assert.deepEqual([...new Set(tagNames(h))].sort(), ["div", "li", "ul"], "רק התגיות שהקוד יצר: " + h);
  const text = h.replace(/<\/?(div|ul|li|br)\b[^>]*>/g, "");        // מה שנשאר אחרי הסרת תגיות הקוד: טקסט בלבד
  assert.ok(!/[<>"']/.test(text), "אין תו מסוכן גולמי: " + text);
  assert.ok(!/&(?!(amp|lt|gt|quot|#39);)/.test(text), "כל & הוא ישות: " + text);
  assert.ok(text.includes("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;q&#39; &lt;img src=x onerror=1&gt;"));
  assert.ok(h.includes('<li style="text-align:right">&lt;b&gt;x&lt;/b&gt;</li>'), "שורת התבליט '• <b>x</b>' נשארת טקסט");
  assert.ok(h.includes("a&amp;amp;b &quot; onmouseover=&quot;alert(1)"), "ישות שהוקלדה כטקסט לא מפוענחת, ומירכאות לא בורחות");
  assert.ok(h.includes("&lt;/div&gt;&lt;div dir=&quot;ltr&quot;&gt;"), "ניסיון לסגור את השורש ולפתוח אחר נשאר טקסט");
  assert.equal((h.match(/<div dir=/g) || []).length, 1, "שורש יחיד");
});

test("htmlBody_: גוף ארוך (20,000 תווים) מתעבד מיד — רווחים ארוכים ושורות רבות לא גורמים לריצוד ריבועי", () => {
  const { env } = bootstrapped();
  const t0 = Date.now();
  const spaces = htmlOf(env, " ".repeat(19999) + "x"), lines = htmlOf(env, "• א\n".repeat(5000)), blanks = htmlOf(env, "\n".repeat(19999) + "x");
  assert.ok(Date.now() - t0 < 2000, "לקח " + (Date.now() - t0) + "ms");
  assert.ok(spaces.includes(">x</div>") && [...lines.matchAll(/<li /g)].length === 5000 && blanks.includes(">x</div>"));
});

// 3 חשבונות (מנהל = ארגוני בלי כתובת שמורה; עובד ארגון עם כתובת; מטיס עצמאי) × כל צירופי מצב ויעד
for (const who of ["admin", "org-worker", "pilot"]) {
  test(`שליחה — ${who}: ל-MailApp מועבר htmlBody (RTL, תבליטים) לצד body הטקסטואלי ללא שינוי, בכל מצב ויעד; שאר שדות המייל כמקודם`, () => {
    const { env, token } = withWix();
    let tok = token;
    if (who !== "admin") { const p = pilotUser(env, "staff@example.com", "worker.user"); tok = p.token; if (who === "org-worker") assert.ok(setOrg(env, token, "worker.user", true).ok); }
    for (const [mode, target] of [["test", "office"], ["test", "self"], ["live", "office"], ["live", "self"]]) {
      if (mode === "live") goLive(env, token); else env.call({ action: "setMailMode", token, mode: "test" });
      const tag = who + " " + mode + " " + target, before = env.mails.length;
      const b = savedRequest(env, tok, tag + " — 03.01.2027");
      const r = sendTo(env, tok, b.folderId, { target, body: BULLET_BODY });
      assert.ok(r.ok, tag + " " + JSON.stringify(r));
      assert.equal(env.mails.length, before + 1, tag); const m = env.mails[before];
      assert.equal(m.body, BULLET_BODY, tag + ": הגוף הטקסטואלי כפי שנשלח (שורות '• ' גולמיות)");
      assert.equal(m.htmlBody, htmlOf(env, BULLET_BODY), tag);
      assert.ok(m.htmlBody.startsWith(RTL_ROOT) && m.htmlBody.endsWith("</div>"), tag);
      assert.equal([...m.htmlBody.matchAll(/<ul /g)].length, 1, tag); assert.equal([...m.htmlBody.matchAll(/<li /g)].length, 3, tag);
      assert.deepEqual(Object.keys(m).filter(k => !["to", "cc", "bcc", "replyTo", "name", "subject", "body", "htmlBody", "attachments"].includes(k)), [], tag + ": אין שדות חדשים מלבד htmlBody");
      assert.equal(m.attachments.length, 4, tag + ": הקבצים מצורפים אוטומטית מהתיקייה");
      assert.equal(m.name, who === "pilot" ? "דנה" + SENDER_SUFFIX : ORG_NAME, tag);
      assert.equal(m.subject, (target === "self" ? SELF_PREFIX : mode === "test" ? TEST_PREFIX : "") + "בקשה — נושא", tag);
    }
  });
}

test("שליחה: גוף עוין (<script>, &, מירכאות, '• <b>x</b>') — ה-body נשאר גולמי כפי שנשלח, ה-htmlBody עובר escape", () => {
  const { env, token } = bootstrapped();
  const evil = "<script>alert(1)</script> & \"ציטוט\" 'x'\n• <b>x</b>\n• <img src=x onerror=alert(1)>";
  assert.ok(sendTo(env, token, savedRequest(env, token).folderId, { body: evil }).ok);
  const m = env.mails[0];
  assert.equal(m.body, evil, "הטקסט הרגיל אינו מקודד");
  assert.equal(m.htmlBody, htmlOf(env, evil));
  assert.deepEqual([...new Set(tagNames(m.htmlBody))].sort(), ["div", "li", "ul"]);
  assert.ok(!m.htmlBody.includes("<script") && !m.htmlBody.includes("<b>") && !m.htmlBody.includes("<img"));
  assert.ok(m.htmlBody.includes("&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;ציטוט&quot; &#39;x&#39;") && m.htmlBody.includes("<li style=\"text-align:right\">&lt;b&gt;x&lt;/b&gt;</li>"));
});

test("שליחה: ניקוי הגוף לא משנה תבליט, פיסוק עברי (״ ׳ — –) ומבנה שורות; CRLF הופך ל-LF ותווי בקרה מוסרים; htmlBody נבנה מהגוף המנוקה", () => {
  const { env, token } = bootstrapped();
  const sent = "שלום\r\n• אתר ״גני יהושע״ — ת״א\r\n• מס׳ 5 – שעה 08:00\u0001\r\n\r\nסיום\tבטאב\u0000";
  const clean = "שלום\n• אתר ״גני יהושע״ — ת״א\n• מס׳ 5 – שעה 08:00\n\nסיום\tבטאב";
  assert.ok(sendTo(env, token, savedRequest(env, token).folderId, { body: sent }).ok);
  const m = env.mails[0];
  assert.equal(m.body, clean);
  assert.equal(bareHtml(m.htmlBody), '<div dir="rtl"><div>שלום</div><ul dir="rtl"><li>אתר ״גני יהושע״ — ת״א</li><li>מס׳ 5 – שעה 08:00</li></ul><br><div>סיום\tבטאב</div></div>');
  assert.ok(!/[\u0000-\u0008\r]/.test(m.htmlBody));
});

test("שליחה: גוף ישן (בלי תבליטים) ו-20,000 תווים — htmlBody תקין (RTL, שורות), נחתך כמו ה-body, ו'גוף ריק' עדיין נדחה בלי לשלוח", () => {
  const { env, token } = bootstrapped();
  const b = savedRequest(env, token);
  assert.ok(sendTo(env, token, b.folderId, { body: "בקשה לסגירה אווירית\nמקום: פי גלילות\nתאריך: 22.10.2026" }).ok);
  assert.equal(bareHtml(env.mails[0].htmlBody), '<div dir="rtl"><div>בקשה לסגירה אווירית</div><div>מקום: פי גלילות</div><div>תאריך: 22.10.2026</div></div>');
  assert.ok(sendTo(env, token, b.folderId, { body: "א".repeat(30000) }).ok);
  assert.equal(env.mails[1].body.length, 20000); assert.equal(env.mails[1].htmlBody, htmlOf(env, "א".repeat(20000)));
  assert.equal(sendTo(env, token, b.folderId, { body: "" }).error, "bad_mail"); assert.equal(env.mails.length, 2);
});

/* ===== העלאה אוטומטית לדרייב בכל מחזור 'מוכנה': תקרות האחסון מחזיקות סשן ריאליסטי (עובד ארגון + מטיס) ===== */
// מחזור = saveBegin + קבצי הבקשה (Word, KML, ארבע תמונות, JSON) + saveEnd, כמו persistToDrive בדפדפן. גדלי הקבצים ב-MB כך שהמחזור כולו (23.9MB) ממש מתחת לתקרת התיקייה (24MB) — המקסימום האפשרי.
// כל תקרות הנפח לינאריות בבייטים, ולכן הבדיקה מקטינה פי 1024 גם את הקבצים וגם את התקרות האמיתיות (MAX_UPLOAD_BYTES_PER_HOUR/DAY, MAX_FOLDER_BYTES) — במקום להעביר מאות MB בזיכרון
const MB_K = 1048576 / 1024;
const MAX_CYCLE = [["בקשה לסגירה אווירית.docx", 2.9], ["אתר.kml", 0.1], ["תצ״א תקריב.png", 6.8], ["מפת רחובות.png", 2.0], ["מבט כללי.png", 6.0], ["מפת אזור.png", 6.0], ["נתוני הבקשה.json", 0.1]];
const scaleCaps = env => ["MAX_UPLOAD_BYTES_PER_HOUR", "MAX_UPLOAD_BYTES_PER_DAY", "MAX_FOLDER_BYTES"].forEach(k => setCfg(env, k, vm.runInContext("CFG." + k, env.sandbox) / 1024));
function readyCycle(env, tok, rid, place) {
  const b = env.call({ action: "saveBegin", token: tok, folderName: place, rid });
  if (!b.ok) return { ok: false, step: "saveBegin", error: b.error, message: b.message };
  for (const [n, mb] of MAX_CYCLE) {
    const r = env.call({ action: "saveFile", token: tok, folderId: b.folderId, name: place + " — " + n, mime: "application/octet-stream", b64: bytesB64(Math.floor(mb * MB_K)) });
    if (!r.ok) return { ok: false, step: n, error: r.error, kind: r.kind, message: r.message, folderId: b.folderId };
  }
  const e = env.call({ action: "saveEnd", decl: DECL, token: tok, folderId: b.folderId, ready: true });
  return { ok: !!(e.ok && e.ready), step: "saveEnd", folderId: b.folderId };
}
function orgWorker(env, token, name = "org.worker") {
  assert.ok(env.call({ action: "addUser", token, newUser: name, newPass: "worker-pass-1234", org: true }).ok);
  const r = env.call({ action: "login", user: name, pass: "worker-pass-1234" }); assert.ok(r.ok && r.org === true); return r;
}

test("העלאה אוטומטית (מחזור 'מוכנה' בגודל תקרת התיקייה): 3 בקשות × 5 מחזורים בשעה לעובד ארגון ולמטיס במקביל לא נחסמים, התיקייה לא מצטברת, ותקרת השעה עדיין נאכפת", () => {
  const { env, token } = calmWix(); scaleCaps(env);
  const cfg = vm.runInContext("CFG", env.sandbox), cycleBytes = MAX_CYCLE.reduce((s, f) => s + Math.floor(f[1] * MB_K), 0);
  assert.ok(cycleBytes <= cfg.MAX_FOLDER_BYTES, "המחזור נכנס לתיקייה");
  const worker = orgWorker(env, token), pilot = pilotUser(env);
  const users = [{ n: "עובד", tok: worker.token, path: ["הארגון"] }, { n: "מטיס", tok: pilot.token, path: ["מטיסים", "dana.pilot"] }];
  users.forEach(u => { u.rids = [newRid(), newRid(), newRid()]; u.folders = {}; });
  for (let cycle = 1; cycle <= 5; cycle++) for (let q = 0; q < 3; q++) for (const u of users) {
    const place = "אתר " + (q + 1) + (cycle >= 3 ? " (מקום עודכן)" : "") + " — 20.11.2026";       // ממחזור 3 שם המקום משתנה: אותו rid, אותה תיקייה, קבצים בשמות חדשים
    const r = readyCycle(env, u.tok, u.rids[q], place), tag = u.n + " בקשה " + (q + 1) + " מחזור " + cycle;
    assert.ok(r.ok, tag + " נחסם: " + JSON.stringify(r));
    assert.equal(u.folders[q] || r.folderId, r.folderId, tag + ": אותה תיקייה בכל מחזור"); u.folders[q] = r.folderId;
    const files = livesIn(env, r.folderId);
    assert.equal(files.length, MAX_CYCLE.length, tag + ": הגרסה הקודמת הוחלפה ולא הצטברה (מקסימום " + cfg.MAX_FOLDER_FILES + ")");
    assert.equal(logOf(env).find(e => e.id === r.folderId).ready, true, tag);
  }
  for (const u of users) {
    const folders = Object.values(u.folders);
    assert.equal(new Set(folders).size, 3, u.n + ": תיקייה אחת לכל בקשה, לא תיקייה למחזור");
    folders.forEach(id => assert.deepEqual(pathOf(env, id).slice(0, -1), u.path, u.n + ": הארכיון המרכזי לפי סוג החשבון"));
    assert.equal(logOf(env).filter(e => folders.includes(e.id)).length, 3);
  }
  // המונים נפרדים לכל משתמש: מחזור 16 עובר לשניהם (16 × 23.9MB ≤ 400MB), ומחזור 17 נחסם לעובד בתקרת הנפח השעתית — בלי להפריע למטיס
  const w16 = readyCycle(env, worker.token, users[0].rids[0], "אתר 1 (מקום עודכן) — 20.11.2026"), p16 = readyCycle(env, pilot.token, users[1].rids[0], "אתר 1 (מקום עודכן) — 20.11.2026");
  assert.ok(w16.ok && p16.ok, JSON.stringify([w16, p16]));
  const w17 = readyCycle(env, worker.token, users[0].rids[0], "אתר 1 (מקום עודכן) — 20.11.2026");
  assert.deepEqual([w17.ok, w17.error, w17.kind], [false, "rate", "upload"]); assert.match(w17.message, /השעתית/);
  assert.equal(logOf(env).find(e => e.id === w17.folderId).ready, false, "מחזור שנחסם באמצע לא משאיר בקשה מסומנת מוכנה");
  env.advance(61 * 60000);
  assert.ok(readyCycle(env, worker.token, users[0].rids[0], "אתר 1 (מקום עודכן) — 20.11.2026").ok, "שעה חדשה — ההעלאה חוזרת לעבוד");
});

test("העלאה אוטומטית ביום עבודה של עובד ארגון: 10 בקשות × 4 מחזורים (מחזורי תקרה) לא נחסמים בשעה ולא ביום, ותקרת היום עדיין נאכפת", () => {
  const { env, token } = calmWix(); scaleCaps(env);
  const worker = orgWorker(env, token), rids = Array.from({ length: 10 }, newRid);
  let done = 0;
  const run = (q, tag) => { const r = readyCycle(env, worker.token, rids[q], "אתר " + (q + 1) + " — 21.11.2026"); assert.ok(r.ok, tag + " (מחזור " + (done + 1) + ") נחסם: " + JSON.stringify(r)); done++; };
  for (let hour = 0; hour < 3; hour++) {
    for (let i = 0; i < (hour < 2 ? 15 : 10); i++) { const k = done; run(k % 10, "שעה " + (hour + 1)); }
    env.advance(61 * 60000);
  }
  assert.equal(done, 40);
  run(0, "מחזור 41 (979.9MB מתוך 1000MB)");
  const r = readyCycle(env, worker.token, rids[1], "אתר 2 — 21.11.2026");
  assert.deepEqual([r.ok, r.error, r.kind], [false, "rate", "upload"]); assert.match(r.message, /היומית/);
  assert.equal(logOf(env).filter(e => e.user === "org.worker").length, 10, "עשר בקשות, לא תיקייה למחזור");
});


/* ===== שלב ב׳: "הבקשות שלי" (myRequests), טעינת בקשה (getRequest) ובדיקה חוזרת (saveRecheck) ===== */
// שלוש פעולות חדשות בלבד: אין שינוי בשמירה ובשליחה (saveBegin / saveFile / saveEnd / sendRequest) — בדיקות "הרגרסיה" למטה מוכיחות שהן לא נפגעות
const REC_SUFFIX = " — נתוני הבקשה.json", SUBNAME = "בדיקות חוזרות";
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document", BOM = String.fromCharCode(0xfeff);   // BOM בלי תו בלתי נראה בקוד
const zipB64 = (n = 64, fill = 1) => Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(n, fill)]).toString("base64");   // מתחיל ב-"UEsD" (חתימת ZIP)
const entryOf = (env, folderId) => logOf(env).find(e => e.id === folderId);
const subOf = (env, folderId) => Object.values(env.folders).find(f => f.parent === folderId && f.name === SUBNAME && !f.trashed);
const subFiles = (env, folderId) => { const s = subOf(env, folderId); return s ? s.files.filter(f => !f.trashed) : []; };
const reqNames = (env, folderId) => env.folders[folderId].files.filter(f => !f.trashed).map(f => f.name).sort();
const anySub = env => Object.values(env.folders).some(f => f.name === SUBNAME);
const seedLog = (env, entries) => vm.runInContext("(function (a) { writeLog_(readLog_().concat(a), ''); })", env.sandbox)(entries);
// בקשה שמורה כמו בדפדפן, כולל קובץ נתוני הבקשה בשם שהדף כותב (rec = אובייקט, או מחרוזת גולמית)
function recReq(env, tok, base = "פי גלילות — 22.10.2026", rec = { site: "פי גלילות", inputs: { lat: 32.1, lon: 34.8 }, zones: [], items: [] }, rid = newRid()) {
  const b = env.call({ action: "saveBegin", token: tok, folderName: base, rid }); assert.ok(b.ok, JSON.stringify(b));
  for (const [n, c] of [[base + " — בקשה.docx", "W"], [base + " — מפה.png", "P"], [base + REC_SUFFIX, typeof rec === "string" ? rec : JSON.stringify(rec)]])
    assert.ok(env.call({ action: "saveFile", token: tok, folderId: b.folderId, name: n, mime: "application/octet-stream", b64: b64(c) }).ok, n);
  assert.equal(env.call({ action: "saveEnd", decl: DECL, token: tok, folderId: b.folderId, ready: true }).ready, true);
  return Object.assign(b, { rid, base });
}
// מנהל (itzik), עובד ארגון (adv כברירת מחדל), ושני מטיסים עצמאיים בלי כתובת (בלי adv כברירת מחדל)
function recWorld() {
  const { env, token } = bootstrapped();
  return { env, admin: token, org: daveUser(env, token, "org.worker").token, pilot: manualPilot(env, token, "pilot.one").token, pilot2: manualPilot(env, token, "pilot.two").token };
}
const recheck = (env, tok, folderId, extra) => env.call({ action: "saveRecheck", token: tok, folderId, b64: zipB64(), sum: { a: 1, r: 2, c: 3 }, ...extra });
const myReqs = (env, tok, extra) => env.call({ action: "myRequests", token: tok, ...extra });
const getReq = (env, tok, folderId) => env.call({ action: "getRequest", token: tok, folderId });
function envAt(isoTime) {    // סביבה עם שעון מדומה במועד מוחלט (אחרי ההקמה השעון נייח, עד advance)
  const env = makeEnv(); env.advance(Date.parse(isoTime) - env.now());
  const r = env.call({ action: "bootstrap", code: env.run("initialize"), user: "itzik", pass: PASS }); assert.ok(r.ok, JSON.stringify(r));
  return { env, token: r.token };
}
const FULL_ENTRY = (over) => ({ id: "S" + Math.random().toString(36).slice(2), rid: newRid(), name: "אתר", user: "pilot.one", kind: "pilot", created: 1000, saved: 2000, ready: true, sent: [], ...over });

test("CFG ו-features של שלב ב׳: ערכי ברירת המחדל שנקבעו, ושני ה-features מדווחים בכל תשובה שנושאת features (כניסה, me) לכל סוג משתמש", () => {
  const { env, admin, org, pilot } = recWorld();
  const cfg = vm.runInContext("CFG", env.sandbox);
  for (const [k, v] of [["MAX_MYREQ_ROWS", 50], ["MAX_MYREQ_ROWS_ADMIN", 100], ["MAX_MYREQ_PER_HOUR", 60], ["MAX_RECORD_BYTES", 600000], ["MAX_RECORD_SCAN_FILES", 80], ["MAX_RECORD_READS_PER_HOUR", 30],
    ["RECHECK_FOLDER_NAME", SUBNAME], ["MAX_RECHECK_B64", 3 * 1048576], ["MAX_RECHECKS_PER_REQUEST", 20], ["MAX_RECHECK_FOLDER_BYTES", 16 * 1048576], ["MAX_RECHECK_SAVES_PER_HOUR", 10]])
    assert.equal(cfg[k], v, k);
  for (const tok of [admin, org, pilot]) { const m = env.call({ action: "me", token: tok }); assert.ok(m.features.includes("myRequests") && m.features.includes("recheck"), JSON.stringify(m.features)); assert.deepEqual(m.features.slice(0, 3), ["sendTarget", "orgSplit", "advView"]); }
});

/* ---- myRequests ---- */
test("myRequests: כל משתמש מחובר רואה רק את בקשותיו (e.user), מהחדשה לישנה, עם השדות שנקבעו; מטיס לא מקבל קישור דרייב, שם בעלים או כתובת הארגון", () => {
  const { env, admin, pilot, pilot2 } = recWorld();
  const a = recReq(env, pilot, "אתר א — 01.01.2027"); env.advance(1000);
  const b = recReq(env, pilot, "אתר ב — 02.01.2027"); env.advance(1000);
  const other = recReq(env, pilot2, "של אחר — 03.01.2027"); env.advance(1000);
  const adm = recReq(env, admin, "של מנהל — 04.01.2027");
  const r = myReqs(env, pilot);
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepEqual(r.requests.map(x => x.id), [b.folderId, a.folderId], "החדשה (לפי saved) ראשונה, ורק של המטיס");
  assert.equal(r.total, 2);
  const row = r.requests[0];
  assert.deepEqual(Object.keys(row).sort(), ["created", "id", "kind", "name", "ready", "rechecks", "saved", "sentAt", "sentLive", "sentMode", "sentTest", "state"].sort());
  assert.deepEqual([row.name, row.kind, row.ready, row.state, row.sentAt, row.sentMode, row.sentLive, row.sentTest, row.rechecks], ["אתר ב — 02.01.2027", "pilot", true, "draft", 0, "", 0, 0, 0]);
  assert.equal(row.saved, entryOf(env, b.folderId).saved); assert.equal(row.created, entryOf(env, b.folderId).created);
  const text = JSON.stringify(r);
  for (const bad of [ORG, OWNER, "drive.google.com", other.folderId, adm.folderId, "pilot.two", "itzik"]) assert.ok(!text.includes(bad), "לא נחשף: " + bad);
  assert.deepEqual(myReqs(env, pilot2).requests.map(x => x.id), [other.folderId]);
  assert.deepEqual(myReqs(env, admin).requests.map(x => x.id), [adm.folderId], "גם מנהל, בלי פרמטרים: רק שלו");
  assert.equal(myReqs(env, admin).requests[0].kind, "org");
});

test("myRequests: state / sentAt / sentMode / sentLive / sentTest — טיוטה, נשלחה בבדיקה, נשלחה חי; חי עדיף על בדיקה מאוחרת; 'לעצמו' וכשל אינם שליחה; שליחה שלא ידוע אם הסתיימה נחשבת שליחה", () => {
  const { env, admin, pilot } = recWorld();
  const T = 5_000_000;
  const sends = {
    draft: [], onlySelf: [{ sid: "s1", t: T, user: "pilot.one", mode: "self", target: "self", st: "sent" }],
    onlyFailed: [{ sid: "s2", t: T, user: "pilot.one", mode: "live", target: "office", st: "failed" }],
    test: [{ sid: "s3", t: T + 10, user: "pilot.one", mode: "test", target: "office", st: "sent" }, { sid: "s4", t: T + 30, user: "pilot.one", mode: "test", target: "office", st: "sent" }, { sid: "s5", t: T + 50, user: "pilot.one", mode: "self", target: "self", st: "sent" }],
    live: [{ sid: "s6", t: T + 20, user: "pilot.one", mode: "live", target: "office", st: "sent" }],
    liveThenTest: [{ sid: "s7", t: T + 20, user: "pilot.one", mode: "live", target: "office", st: "sent" }, { sid: "s8", t: T + 90, user: "pilot.one", mode: "test", target: "office", st: "sent" }, { sid: "s9", t: T + 95, user: "pilot.one", mode: "live", target: "office", st: "failed" }],
    sending: [{ sid: "s10", t: T + 40, user: "pilot.one", mode: "live", target: "office", st: "sending" }],
    legacy: [{ sid: "s11", t: T + 60, user: "pilot.one", mode: "live", st: "sent" }, { sid: "s12", t: T + 70, user: "pilot.one", mode: "test", st: "sent" }],   // רשומות ישנות בלי target
  };
  const ids = {};
  Object.entries(sends).forEach(([k, sent], i) => { ids[k] = "ID" + k; seedLog(env, [FULL_ENTRY({ id: ids[k], name: k, saved: T + i, sent, rc: k === "live" ? [[1, 0, 0, 0], [2, 1, 1, 1]] : undefined })]); });
  const by = Object.fromEntries(myReqs(env, pilot).requests.map(x => [x.name, x]));
  const pick = k => [by[k].state, by[k].sentAt, by[k].sentMode, by[k].sentLive, by[k].sentTest, by[k].rechecks];
  assert.deepEqual(pick("draft"), ["draft", 0, "", 0, 0, 0]);
  assert.deepEqual(pick("onlySelf"), ["draft", 0, "", 0, 0, 0], "'לעצמו' אינה שליחה למשרד");
  assert.deepEqual(pick("onlyFailed"), ["draft", 0, "", 0, 0, 0], "שליחה שנכשלה אינה שליחה");
  assert.deepEqual(pick("test"), ["sent_test", T + 30, "test", 0, 2, 0], "האחרונה מבין שליחות הבדיקה; 'לעצמו' מאוחרת יותר לא נספרת");
  assert.deepEqual(pick("live"), ["sent_live", T + 20, "live", 1, 0, 2]);
  assert.deepEqual(pick("liveThenTest"), ["sent_live", T + 20, "live", 1, 1, 0], "שליחה חיה עדיפה על בדיקה מאוחרת; חיה שנכשלה אינה נספרת");
  assert.deepEqual(pick("sending"), ["sent_live", T + 40, "live", 1, 0, 0], "כמו liveSentAt_: שליחה שלא ידוע אם הסתיימה נחשבת שליחה");
  assert.deepEqual(pick("legacy"), ["sent_live", T + 60, "live", 1, 1, 0], "רשומה ישנה בלי target = שליחה למשרד לפי mode");
  assert.deepEqual(myReqs(env, admin, { all: true }).requests.map(x => x.name).sort(), Object.keys(sends).sort());
});

test("myRequests: רק e.user — 'lastUser' (מנהל ששמר בבקשה של מטיס) לא מכניס את הבקשה לרשימת המנהל, והמטיס ממשיך לראות אותה", () => {
  const { env, admin, pilot } = recWorld();
  const b = recReq(env, pilot, "תמיכה — 05.01.2027");
  assert.ok(env.call({ action: "saveBegin", token: admin, folderName: b.base, rid: b.rid }).ok, "מנהל (תמיכה) פותח מחדש את הבקשה של המטיס");
  assert.equal(entryOf(env, b.folderId).lastUser, "itzik", "המנהל הוא lastUser"); assert.equal(entryOf(env, b.folderId).user, "pilot.one");
  assert.deepEqual(myReqs(env, admin).requests.map(x => x.id), []);
  assert.deepEqual(myReqs(env, pilot).requests.map(x => x.id), [b.folderId]);
  const sup = myReqs(env, admin, { all: true });
  assert.deepEqual(sup.requests.map(x => [x.id, x.user]), [[b.folderId, "pilot.one"]]);
});

test("myRequests: all / user — רק מנהל; מטיס ועובד ארגון שמעבירים אותם מקבלים forbidden (גם user ריק-לכאורה אחר); מנהל עם user רואה רק את בקשות אותו משתמש, עם folderUrl ו-user", () => {
  const { env, admin, org, pilot, pilot2 } = recWorld();
  const a = recReq(env, pilot, "א — 01.02.2027"), b = recReq(env, pilot2, "ב — 02.02.2027"), c = recReq(env, org, "ג — 03.02.2027");
  for (const tok of [pilot, org]) for (const extra of [{ all: true }, { user: "pilot.two" }, { user: "pilot.one", all: true }, { user: 5 }, { user: {} }, { user: ["x"] }, { all: true, user: "" }])
    assert.equal(myReqs(env, tok, extra).error, "forbidden", JSON.stringify(extra));
  for (const extra of [{ all: false }, { all: "true" }, { all: 1 }, { user: "" }, { user: null }, { all: false, user: null }]) {
    const r = myReqs(env, pilot, extra); assert.ok(r.ok, JSON.stringify(extra)); assert.deepEqual(r.requests.map(x => x.id), [a.folderId], "ערכים שאינם all:true / user מחרוזת אינם מרחיבים: " + JSON.stringify(extra));
  }
  const all = myReqs(env, admin, { all: true });
  assert.deepEqual(all.requests.map(x => x.id).sort(), [a.folderId, b.folderId, c.folderId].sort());
  assert.ok(all.requests.every(x => x.folderUrl === "https://drive.google.com/drive/folders/" + x.id && typeof x.user === "string"));
  const only = myReqs(env, admin, { user: "pilot.two" });
  assert.deepEqual(only.requests.map(x => [x.id, x.user]), [[b.folderId, "pilot.two"]]);
  assert.deepEqual(myReqs(env, admin, { user: "nobody" }).requests, []);
  assert.equal(myReqs(env, admin, { user: 7 }).error, "bad_user");
  assert.equal(myReqs(env, admin, { user: { a: 1 } }).error, "bad_user");
});

test("myRequests: תקרת שורות — 50 למשתמש רגיל, 100 למנהל; total הוא הכמות המלאה; הכי חדשות נשארות", () => {
  const { env, admin, pilot } = recWorld();
  seedLog(env, Array.from({ length: 130 }, (_, i) => FULL_ENTRY({ id: "P" + i, user: i < 70 ? "pilot.one" : "other.user", saved: 10_000 + i, name: "n" + i })));
  const p = myReqs(env, pilot);
  assert.equal(p.requests.length, 50); assert.equal(p.total, 70);
  assert.deepEqual(p.requests.map(x => x.name).slice(0, 2), ["n69", "n68"]); assert.equal(p.requests[49].name, "n20");
  const a = myReqs(env, admin, { all: true });
  assert.equal(a.requests.length, 100); assert.equal(a.total, 130); assert.equal(a.requests[0].name, "n129");
  assert.equal(myReqs(env, admin, { user: "pilot.one" }).requests.length, 70);
});

test("myRequests: נבנית מהיומן בלבד — קריאת דרייב אחת (קריאת היומן) בלי קשר למספר השורות, בלי כתיבה ובלי פתיחת תיקיות", () => {
  const { env, admin, pilot } = recWorld();
  seedLog(env, Array.from({ length: 120 }, (_, i) => FULL_ENTRY({ id: "Q" + i, user: i % 2 ? "pilot.one" : "x", saved: i, sent: [{ sid: "s" + i, t: i + 5, user: "pilot.one", mode: "live", target: "office", st: "sent" }] })));
  for (const [tok, extra, n] of [[pilot, {}, 50], [admin, { all: true }, 100]]) {
    env.driveCalls.reset();
    const r = myReqs(env, tok, extra); assert.ok(r.ok && r.requests.length === n, r.requests && r.requests.length);
    assert.deepEqual(env.driveCalls.by, { getFolderById: 1, getFilesByName: 1, getBlob: 1 }, "רק קריאת היומן: " + JSON.stringify(env.driveCalls.by));
  }
});

test("myRequests: הגבלת קצב — MAX_MYREQ_PER_HOUR לכל משתמש בשעה (גם מנהל), משתמש אחר לא מושפע, ובשעה הבאה מתחילים מחדש; קריאה שנדחתה לא נספרת", () => {
  const { env, admin, pilot, pilot2 } = recWorld();
  for (let i = 0; i < 60; i++) assert.ok(myReqs(env, pilot).ok, "קריאה " + i);
  const r = myReqs(env, pilot);
  assert.deepEqual([r.ok, r.error, r.scope, r.kind], [false, "rate", "user", "read"]); assert.ok(r.message && !r.message.includes("@"));
  assert.ok(myReqs(env, pilot2).ok, "משתמש אחר");
  for (let i = 0; i < 60; i++) assert.ok(myReqs(env, admin, { all: true }).ok);
  assert.equal(myReqs(env, admin).error, "rate", "מנהל לא פטור מהגבלת myRequests");
  env.advance(HOUR);
  assert.ok(myReqs(env, pilot).ok && myReqs(env, admin).ok);
  vm.runInContext("CFG.MAX_MYREQ_PER_HOUR = 2", env.sandbox);
  env.advance(HOUR);
  assert.ok(myReqs(env, pilot2).ok && myReqs(env, pilot2).ok); assert.equal(myReqs(env, pilot2).error, "rate", "התקרה נקראת מ-CFG בכל קריאה");
  assert.equal(myReqs(env, pilot2).error, "rate", "קריאה שנדחתה לא מגדילה את המונה (נשארת נדחית, ולא מתאפסת)");
});

test("myRequests: אימות — בלי אסימון / אסימון מזויף / משתמש חסום / פג תוקף / מנוי שפג נדחים באותן שגיאות כמו שאר הפעולות, ובלי נתונים", () => {
  const { env, admin, pilot } = recWorld();
  recReq(env, pilot, "אתר — 06.02.2027");
  assert.equal(env.call({ action: "myRequests" }).error, "auth");
  assert.equal(myReqs(env, pilot + "x").error, "auth");
  assert.equal(myReqs(env, "garbage").error, "auth");
  assert.ok(env.call({ action: "setBlocked", token: admin, target: "pilot.one", blocked: true }).ok);
  const r = myReqs(env, pilot); assert.deepEqual([r.ok, r.error, r.requests], [false, "blocked", undefined]);
  env.advance(9 * 3600 * 1000);
  assert.equal(myReqs(env, admin).error, "expired");
});

test("myRequests: משתמש שנמחק — הבקשות נשארות על השם המוחלף; מי שנרשם אחריו באותו שם לא רואה אותן, והמנהל כן", () => {
  const { env, admin, pilot } = recWorld();
  const b = recReq(env, pilot, "ישן — 07.02.2027");
  assert.ok(env.call({ action: "deleteUser", token: admin, target: "pilot.one" }).ok);
  const again = manualPilot(env, admin, "pilot.one");
  assert.deepEqual(myReqs(env, again.token).requests, [], "בלי הבקשות של הקודם");
  assert.equal(myReqs(env, again.token).total, 0);
  const row = myReqs(env, admin, { all: true }).requests.find(x => x.id === b.folderId);
  assert.ok(row && row.user.startsWith("pilot.one:נמחק:"), JSON.stringify(row));
  assert.equal(getReq(env, again.token, b.folderId).error, "forbidden");
  assert.equal(recheck(env, again.token, b.folderId).error, "recheck_off");
});

test("myRequests: יומן פגום או דרייב לא זמין = שגיאה (נכשל סגור), לא רשימה ריקה; רשומות ישנות בלי שדות לא שוברות את הרשימה", () => {
  const { env, pilot } = recWorld();
  seedLog(env, [{ id: "OLD1", name: "ישנה", user: "pilot.one" }, { id: "OLD2", user: "pilot.one", saved: "x", sent: null }, null]);
  const ok = myReqs(env, pilot); assert.ok(ok.ok, JSON.stringify(ok));
  const o = ok.requests.find(x => x.id === "OLD1"); assert.deepEqual([o.kind, o.created, o.saved, o.ready, o.state, o.rechecks], ["org", 0, 0, false, "draft", 0]);
  env.fail.drive = true;
  const r = myReqs(env, pilot); assert.equal(r.ok, false); assert.equal(r.error, "server"); assert.equal(r.requests, undefined);
  env.fail.drive = false;
  env.folders.ROOT.files.find(f => f.name === "_יומן בקשות.json").bytes = Buffer.from("{ not json");
  const bad = myReqs(env, pilot); assert.equal(bad.ok, false); assert.equal(bad.error, "server"); assert.ok(/פגום/.test(bad.message));
});

/* ---- getRequest ---- */
test("getRequest: בעלים מקבל meta + rec כמו ששמר (גם תוכן עוין מוחזר כנתונים בלבד); מנהל מקבל גם user ו-folderUrl; מטיס בלי תצוגה מתקדמת רשאי לקרוא את שלו", () => {
  const { env, admin, org, pilot } = recWorld();
  const rec = { site: "<script>alert(1)</script> & \"x\"", inputs: { lat: 32.1, siteName: "</td><img src=x onerror=1>" }, zones: [{ id: "A-17", d: 3 }], items: [], extra: { nested: [1, 2, { a: null }] } };
  const b = recReq(env, pilot, "אתר — 08.02.2027", rec);
  const r = getReq(env, pilot, b.folderId);
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepEqual(r.rec, rec);
  const e = entryOf(env, b.folderId);
  assert.deepEqual(r.meta, { id: b.folderId, name: e.name, kind: "pilot", created: e.created, saved: e.saved, ready: true, state: "draft", sentAt: 0, sentMode: "", sentLive: 0, sentTest: 0, rechecks: 0 });
  assert.ok(!JSON.stringify(r).includes(ORG) && !JSON.stringify(r).includes("drive.google.com"));
  const adm = getReq(env, admin, b.folderId);
  assert.ok(adm.ok); assert.deepEqual(adm.rec, rec); assert.equal(adm.meta.user, "pilot.one"); assert.equal(adm.meta.folderUrl, "https://drive.google.com/drive/folders/" + b.folderId);
  const ob = recReq(env, org, "ארגוני — 09.02.2027", { site: "ארגון" });
  assert.deepEqual(getReq(env, org, ob.folderId).rec, { site: "ארגון" });
  assert.equal(getReq(env, org, ob.folderId).meta.kind, "org");
});

test("getRequest: משתמש אחר — forbidden (גם עובד ארגון עם תצוגה מתקדמת, גם מטיס אחר), בלי לקרוא את הקובץ; משתמש חסום / בלי אסימון נדחה", () => {
  const { env, admin, org, pilot, pilot2 } = recWorld();
  const b = recReq(env, pilot, "פרטי — 10.02.2027", { secret: "לא לאחרים" });
  env.driveCalls.reset();
  for (const tok of [pilot2, org]) { const r = getReq(env, tok, b.folderId); assert.deepEqual([r.ok, r.error, r.rec, r.meta], [false, "forbidden", undefined, undefined]); }
  assert.equal(env.driveCalls.by.getBlob || 0, 2, "נקרא רק היומן (פעם לכל קריאה), לא קובץ הנתונים");
  assert.equal(env.call({ action: "getRequest", folderId: b.folderId }).error, "auth");
  assert.equal(env.call({ action: "getRequest", token: pilot + "x", folderId: b.folderId }).error, "auth");
  assert.ok(env.call({ action: "setBlocked", token: admin, target: "pilot.one", blocked: true }).ok);
  assert.equal(getReq(env, pilot, b.folderId).error, "blocked");
});

test("getRequest: bad_folder — מזהה חסר / לא מחרוזת / לא קיים / התיקייה הראשית / מחוץ לעץ / תיקייה בעץ שאינה ביומן (כולל תת-תיקיית בדיקות חוזרות) / תיקייה בפח", () => {
  const { env, admin, org } = recWorld();
  const b = recReq(env, org, "תקינה — 11.02.2027");
  for (const bad of [undefined, null, "", 0, 7, {}, [], [b.folderId], { id: b.folderId }, "nope", "ROOT", "F999"]) {
    const r = env.call({ action: "getRequest", token: org, folderId: bad }); assert.deepEqual([r.ok, r.error], [false, "bad_folder"], JSON.stringify(bad));
  }
  env.folders.STRAY = { id: "STRAY", name: "מחוץ לעץ", parent: null, files: [] };
  assert.equal(getReq(env, admin, "STRAY").error, "bad_folder");
  const orphan = env.folders.ROOT && vm.runInContext("DriveApp", env.sandbox).getFolderById("ROOT").createFolder("תיקייה שלא ביומן");
  assert.equal(getReq(env, admin, orphan.getId()).error, "bad_folder", "בתוך העץ אבל בלי רשומה ביומן");
  assert.ok(recheck(env, admin, b.folderId).error === "not_sent");
  assert.ok(sendTo(env, org, b.folderId).ok);
  assert.ok(recheck(env, admin, b.folderId).ok);
  const sub = subOf(env, b.folderId); assert.ok(sub);
  assert.equal(getReq(env, admin, sub.id).error, "bad_folder", "תת-תיקיית הבדיקות החוזרות אינה בקשה");
  env.folders[b.folderId].trashed = true;
  const t = getReq(env, org, b.folderId); assert.deepEqual([t.ok, t.error], [false, "bad_folder"], "תיקייה בפח");
  assert.equal(getReq(env, admin, b.folderId).error, "bad_folder", "גם למנהל");
});

test("getRequest: no_record — אין קובץ נתונים / שם אחר / שני קבצים מתאימים / הקובץ בפח / קובץ נתונים שהוא תת-תיקייה; הסריקה חסומה ב-MAX_RECORD_SCAN_FILES (גבול מדויק)", () => {
  const { env, org } = recWorld();
  const noJson = savedRequest(env, org, "בלי נתונים — 12.02.2027", [["בקשה.docx", "x"], ["הדמיה.png", "x"], ["נתונים.json", "{}"]]);   // JSON בשם אחר
  const r0 = getReq(env, org, noJson.folderId); assert.deepEqual([r0.ok, r0.error], [false, "no_record"]); assert.ok(r0.message && /נתוני הבקשה/.test(r0.message));
  const two = recReq(env, org, "שניים — 13.02.2027", { a: 1 });
  assert.ok(env.call({ action: "saveFile", token: org, folderId: two.folderId, name: "אחר" + REC_SUFFIX, mime: "application/json", b64: b64("{\"b\":2}") }).ok);
  assert.equal(getReq(env, org, two.folderId).error, "no_record", "שני קבצים מתאימים = לא ברור איזה (נכשל סגור)");
  const gone = recReq(env, org, "בפח — 14.02.2027", { a: 1 });
  env.folders[gone.folderId].files.find(f => f.name.endsWith(REC_SUFFIX)).trashed = true;
  assert.equal(getReq(env, org, gone.folderId).error, "no_record");
  const lim = recReq(env, org, "גבול — 15.02.2027", { at: "limit" }), files = env.folders[lim.folderId].files;
  const rec = files.splice(files.findIndex(f => f.name.endsWith(REC_SUFFIX)), 1)[0];
  const fill = n => { for (let i = 0; i < n; i++) files.push({ id: "FILL" + lim.folderId + files.length, name: "נשלח — מילוי " + files.length + ".txt", mime: "text/plain", bytes: Buffer.from("x"), trashed: false }); };
  files.length = 0; fill(79); files.push(rec);
  assert.equal(files.length, 80); assert.deepEqual(getReq(env, org, lim.folderId).rec, { at: "limit" }, "הקובץ ה-80 עדיין נסרק");
  files.length = 0; fill(80); files.push(rec);
  assert.equal(getReq(env, org, lim.folderId).error, "no_record", "הקובץ ה-81 כבר לא נסרק (תיקייה מנופחת לא נסרקת תחת הנעילה)");
  vm.runInContext("CFG.MAX_RECORD_SCAN_FILES = 100", env.sandbox);
  assert.deepEqual(getReq(env, org, lim.folderId).rec, { at: "limit" }, "הסריקה נקראת מ-CFG");
});

test("getRequest: too_big — מעל MAX_RECORD_BYTES לא נקרא כלל (גבול מדויק), ו-bad_record — JSON פגום / ריק / לא אובייקט (מערך, מחרוזת, מספר, null) / קטוע; BOM בתחילת הקובץ נסבל", () => {
  const { env, org } = recWorld();
  const mk = (n, raw) => recReq(env, org, "מקרה " + n + " — 16.02.2027", raw);
  const rec = JSON.stringify({ k: "v".repeat(40) }), size = Buffer.byteLength(rec);
  const exact = mk(1, rec);
  vm.runInContext("CFG.MAX_RECORD_BYTES = " + size, env.sandbox);
  assert.ok(getReq(env, org, exact.folderId).ok, "בדיוק בגודל התקרה");
  vm.runInContext("CFG.MAX_RECORD_BYTES = " + (size - 1), env.sandbox);
  env.driveCalls.reset();
  const big = getReq(env, org, exact.folderId); assert.deepEqual([big.ok, big.error, big.rec], [false, "too_big", undefined]); assert.ok(big.message);
  assert.equal(env.driveCalls.by.getBlob, 1, "הקובץ עצמו לא נקרא (רק היומן)");
  vm.runInContext("CFG.MAX_RECORD_BYTES = 600000", env.sandbox);
  const huge = mk(2, JSON.stringify({ pad: "x".repeat(600000) }));
  assert.equal(getReq(env, org, huge.folderId).error, "too_big", "ברירת המחדל 600KB");
  const bads = ["", "   ", "{ not json", "{\"a\":", "[1,2,3]", "\"str\"", "42", "null", "true", "{}x", "<html>"];
  bads.forEach((raw, i) => {
    const q = mk(10 + i, raw || "{}");
    if (!raw) env.folders[q.folderId].files.find(f => f.name.endsWith(REC_SUFFIX)).bytes = Buffer.alloc(0);   // saveFile לא מקבלת קובץ ריק; מדמים קובץ ריק בדרייב
    const r = getReq(env, org, q.folderId); assert.deepEqual([r.ok, r.error], [false, "bad_record"], JSON.stringify(raw)); assert.equal(r.rec, undefined); });
  const bom = mk(30, BOM + JSON.stringify({ with: "bom" }));
  assert.deepEqual(getReq(env, org, bom.folderId).rec, { with: "bom" });
  const empty = mk(31, "{}"); assert.deepEqual(getReq(env, org, empty.folderId).rec, {});
});

test("getRequest: הגבלת קצב — MAX_RECORD_READS_PER_HOUR למשתמש (נספרות גם קריאות שנכשלו); מנהל פטור; הספירה נפרדת מ-myRequests; מתאפסת בשעה הבאה", () => {
  const { env, admin, org, pilot } = recWorld();
  const b = recReq(env, pilot, "קצב — 17.02.2027"), c = recReq(env, org, "קצב ארגוני — 17.02.2027");
  for (let i = 0; i < 30; i++) assert.ok(getReq(env, pilot, b.folderId).ok, "קריאה " + i);
  const r = getReq(env, pilot, b.folderId); assert.deepEqual([r.ok, r.error, r.scope, r.kind], [false, "rate", "user", "read"]);
  assert.equal(getReq(env, pilot, "nope").error, "rate", "הגבלה לפני כל עבודת דרייב");
  assert.ok(getReq(env, org, c.folderId).ok, "משתמש אחר");
  assert.ok(myReqs(env, pilot).ok, "myRequests נספרת בנפרד");
  for (let i = 0; i < 35; i++) assert.ok(getReq(env, admin, b.folderId).ok, "מנהל פטור");
  env.advance(HOUR);
  assert.ok(getReq(env, pilot, b.folderId).ok);
  const e = recWorld(); const q = recReq(e.env, e.org, "כשלים — 18.02.2027");
  for (let i = 0; i < 30; i++) assert.equal(getReq(e.env, e.org, "bad-" + i).error, "bad_folder");
  assert.equal(getReq(e.env, e.org, q.folderId).error, "rate", "גם קריאות שנכשלו נספרות (מונע הצפה בפעולות דרייב)");
});

test("getRequest: יומן פגום / דרייב לא זמין = שגיאה (נכשל סגור); בקשה של Phase A בלי נתונים נשארת ללא שינוי", () => {
  const { env, org } = recWorld();
  const b = recReq(env, org, "כשל — 19.02.2027");
  env.fail.drive = true;
  const r = getReq(env, org, b.folderId); assert.deepEqual([r.ok, r.error], [false, "bad_folder"], "requestFolder_ מחזירה null כשהדרייב נופל — אותה שגיאה קיימת");
  env.fail.drive = false;
  env.folders.ROOT.files.find(f => f.name === "_יומן בקשות.json").bytes = Buffer.from("garbage");
  const bad = getReq(env, org, b.folderId); assert.equal(bad.ok, false); assert.equal(bad.error, "server"); assert.equal(bad.rec, undefined);
});

/* ---- saveRecheck ---- */
test("saveRecheck: דוח נשמר בתת-תיקייה 'בדיקות חוזרות' של תיקיית הבקשה בשם שנבנה בשרת (שעון ישראל), סימון .txt בתיקיית הבקשה, ורישום [t,a,r,c] ב-rc; תשובה {ok,name,rechecks}, url רק למנהל", () => {
  const { env, admin, org } = recWorld();
  const b = recReq(env, org, "שמירה — 20.02.2027");
  assert.ok(sendTo(env, org, b.folderId).ok);     // מצב בדיקה (ברירת מחדל)
  const body = zipB64(500, 9), t0 = env.now();
  const r = env.call({ action: "saveRecheck", token: org, folderId: b.folderId, b64: body, sum: { a: 4, r: 5, c: 6 } });
  const stamp = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(t0).replace(" ", " ").replace(":", "-");
  assert.deepEqual(r, { ok: true, name: "בדיקה חוזרת — " + stamp + ".docx", rechecks: 1 });
  assert.ok(/^בדיקה חוזרת — \d{4}-\d{2}-\d{2} \d{2}-\d{2}\.docx$/.test(r.name));
  const sub = subOf(env, b.folderId), files = subFiles(env, b.folderId);
  assert.ok(sub); assert.equal(sub.parent, b.folderId); assert.equal(files.length, 1);
  assert.equal(files[0].name, r.name); assert.equal(files[0].mime, DOCX_MIME); assert.ok(files[0].bytes.equals(Buffer.from(body, "base64")));
  const marker = env.folders[b.folderId].files.find(f => f.name === "בדיקה חוזרת — " + stamp + ".txt");
  assert.ok(marker, reqNames(env, b.folderId).join(" | "));
  const lines = marker.bytes.toString().split("\n");
  assert.ok(lines.includes("נשמרה ע\"י: org.worker") && lines.includes("ממצאים: חדשים 4 · הוסרו 5 · שונו 6") && lines.includes("קובץ הדוח: בדיקות חוזרות/" + r.name), marker.bytes.toString());
  assert.ok(lines.includes("דוח זה לא צורף לבקשה שנשלחה ב-" + new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", day: "2-digit", month: "2-digit", year: "numeric" }).format(t0).replace(/\//g, ".")));
  assert.ok(lines.includes("סוג השליחה: בדיקה — למבקש בלבד, לא נשלח למודיעין טיס"));
  assert.deepEqual(entryOf(env, b.folderId).rc, [[t0, 4, 5, 6]]);
  const ra = recheck(env, admin, b.folderId, { b64: zipB64(10) });
  assert.ok(ra.ok && /^https:\/\/drive\/file\//.test(ra.url), JSON.stringify(ra)); assert.equal(ra.rechecks, 2);
  assert.equal(r.url, undefined, "קישור לדרייב — למנהל בלבד");
  assert.equal(Object.values(env.folders).filter(f => f.name === SUBNAME).length, 1, "תת-תיקייה אחת, לא כפילות");
});

test("saveRecheck: שם הקובץ והסימון לפי שעון ישראל (חורף ו-DST, חצות), ו-(2)/(3) באותה דקה — בדוח ובסימון יחד; דקה אחרת = שם רגיל", () => {
  for (const [utc, ymd, hm, dmy, label] of [["2026-12-31T22:30:00Z", "2027-01-01", "00-30", "01.01.2027 00:30", "חורף: UTC+2, מעבר יום"], ["2026-07-15T21:30:00Z", "2026-07-16", "00-30", "16.07.2026 00:30", "קיץ: UTC+3, מעבר יום"]]) {
    const { env, token } = envAt(utc);
    const b = recReq(env, token, "אזור זמן — 21.02.2027"); assert.ok(sendTo(env, token, b.folderId).ok);
    const r1 = recheck(env, token, b.folderId), r2 = recheck(env, token, b.folderId), r3 = recheck(env, token, b.folderId);
    const base = "בדיקה חוזרת — " + ymd + " " + hm;
    assert.deepEqual([r1.name, r2.name, r3.name], [base + ".docx", base + " (2).docx", base + " (3).docx"], label);
    assert.deepEqual(subFiles(env, b.folderId).map(f => f.name).sort(), [base + ".docx", base + " (2).docx", base + " (3).docx"].sort());
    const markers = reqNames(env, b.folderId).filter(n => n.startsWith("בדיקה חוזרת"));
    assert.deepEqual(markers, [base + ".txt", base + " (2).txt", base + " (3).txt"].sort(), label);
    assert.ok(env.folders[b.folderId].files.find(f => f.name === base + ".txt").bytes.toString().includes("מתי: " + dmy), label);
    env.advance(60000);
    assert.equal(recheck(env, token, b.folderId).name, "בדיקה חוזרת — " + ymd + " " + hm.replace("30", "31") + ".docx");
    assert.equal(entryOf(env, b.folderId).rc.length, 4);
  }
});

test("saveRecheck: הרשאות — recheck_off למי שאין לו תצוגה מתקדמת (נבדק בכל קריאה, לפני כל עבודת דרייב); עובד ארגון ומנהל כברירת מחדל; מטיס שהמנהל נתן לו adv רשאי", () => {
  const { env, admin, org, pilot } = recWorld();
  const pb = recReq(env, pilot, "מטיס — 22.02.2027"); assert.ok(sendTo(env, pilot, pb.folderId).ok);
  env.driveCalls.reset();
  const off = recheck(env, pilot, pb.folderId); assert.deepEqual([off.ok, off.error], [false, "recheck_off"]); assert.ok(off.message);
  assert.deepEqual(env.driveCalls.by, {}, "אפס קריאות דרייב");
  assert.equal(recheck(env, pilot, "whatever").error, "recheck_off");
  assert.equal(subOf(env, pb.folderId), undefined); assert.equal(entryOf(env, pb.folderId).rc, undefined);
  assert.ok(env.call({ action: "setAdv", token: admin, target: "pilot.one", adv: true }).ok);
  assert.ok(recheck(env, pilot, pb.folderId).ok, "adv הוענק — נקרא מהרשומה בלי כניסה מחדש");
  assert.ok(env.call({ action: "setAdv", token: admin, target: "pilot.one", adv: false }).ok);
  assert.equal(recheck(env, pilot, pb.folderId).error, "recheck_off", "adv נשלל — מיד");
  const ob = recReq(env, org, "ארגוני — 23.02.2027"); assert.ok(sendTo(env, org, ob.folderId).ok);
  assert.ok(recheck(env, org, ob.folderId).ok, "עובד ארגון: adv כברירת מחדל");
  assert.ok(env.call({ action: "setAdv", token: admin, target: "org.worker", adv: false }).ok);
  assert.equal(recheck(env, org, ob.folderId).error, "recheck_off");
  assert.ok(recheck(env, admin, pb.folderId).ok && recheck(env, admin, ob.folderId).ok, "מנהל תמיד");
  assert.equal(env.call({ action: "saveRecheck", folderId: ob.folderId, b64: zipB64() }).error, "auth");
  assert.equal(env.call({ action: "saveRecheck", token: "x.y", folderId: ob.folderId, b64: zipB64() }).error, "auth");
});

test("saveRecheck: בעלות — משתמש אחר (גם עם adv) forbidden ולא נוצר דבר; מנהל רשאי לבקשת מטיס; בקשה של משתמש שנמחק — רק מנהל", () => {
  const { env, admin, org, pilot, pilot2 } = recWorld();
  assert.ok(env.call({ action: "setAdv", token: admin, target: "pilot.two", adv: true }).ok);
  const b = recReq(env, pilot, "בעלות — 24.02.2027"); assert.ok(sendTo(env, pilot, b.folderId, { target: "office" }).ok);
  assert.ok(env.call({ action: "setAdv", token: admin, target: "pilot.one", adv: true }).ok);
  for (const tok of [pilot2, org]) { const r = recheck(env, tok, b.folderId); assert.deepEqual([r.ok, r.error], [false, "forbidden"]); }
  assert.equal(subOf(env, b.folderId), undefined); assert.equal(entryOf(env, b.folderId).rc, undefined);
  assert.ok(recheck(env, admin, b.folderId).ok, "תמיכה");
  assert.ok(recheck(env, pilot, b.folderId).ok, "הבעלים");
  assert.ok(env.call({ action: "deleteUser", token: admin, target: "pilot.one" }).ok);
  const again = manualPilot(env, admin, "pilot.one"); assert.ok(env.call({ action: "setAdv", token: admin, target: "pilot.one", adv: true }).ok);
  assert.equal(recheck(env, again.token, b.folderId).error, "forbidden", "שם מחדש אינו יורש בקשות");
  assert.ok(recheck(env, admin, b.folderId).ok);
});

test("saveRecheck: not_sent — טיוטה / 'לעצמו' בלבד / שליחה שנכשלה; נשלחה בבדיקה או חי — מותר; שום דבר לא נוצר בדחייה", () => {
  const { env, admin, org } = recWorld();
  const draft = recReq(env, org, "טיוטה — 25.02.2027");
  const self = recReq(env, org, "לעצמו — 25.02.2027"); assert.ok(sendTo(env, org, self.folderId, { target: "self" }).ok);
  const failed = recReq(env, org, "נכשלה — 25.02.2027"); env.fail.mail = true; assert.equal(sendTo(env, org, failed.folderId).error, "server"); env.fail.mail = false;
  assert.equal(entryOf(env, failed.folderId).sent[0].st, "failed");
  for (const x of [draft, self, failed]) { const r = recheck(env, org, x.folderId); assert.deepEqual([r.ok, r.error], [false, "not_sent"], x.base); assert.ok(r.message); }
  assert.ok(!anySub(env), "לא נוצרה תת-תיקייה בדחייה");
  assert.deepEqual(reqNames(env, draft.folderId).filter(n => n.startsWith("בדיקה חוזרת")), []);
  const test1 = recReq(env, org, "בדיקה — 25.02.2027"); assert.ok(sendTo(env, org, test1.folderId).ok);
  assert.ok(recheck(env, org, test1.folderId).ok);
  assert.ok(env.call({ action: "setMailMode", token: admin, mode: "live" }).ok);
  const live = recReq(env, org, "חי — 25.02.2027"); assert.ok(sendTo(env, org, live.folderId).ok);
  assert.ok(recheck(env, org, live.folderId).ok);
  assert.ok(recheck(env, org, self.folderId).error === "not_sent");
});

test("saveRecheck: bad_folder — מזהה לא תקף / לא מחרוזת / מחוץ לעץ / לא ביומן / תת-תיקיית הבדיקות עצמה / בפח; ו-bad_file — מזהה תקין עם קובץ שאינו Word/ZIP", () => {
  const { env, admin, org } = recWorld();
  const b = recReq(env, org, "תיקייה — 26.02.2027"); assert.ok(sendTo(env, org, b.folderId).ok); assert.ok(recheck(env, org, b.folderId).ok);
  for (const bad of [undefined, null, "", 7, {}, [b.folderId], "nope", "ROOT", "F999"]) { const r = recheck(env, org, bad); assert.deepEqual([r.ok, r.error], [false, "bad_folder"], JSON.stringify(bad)); }
  env.folders.STRAY = { id: "STRAY", name: "מחוץ לעץ", parent: null, files: [] };
  assert.equal(recheck(env, admin, "STRAY").error, "bad_folder");
  const orphan = vm.runInContext("DriveApp", env.sandbox).getFolderById("ROOT").createFolder("לא ביומן");
  assert.equal(recheck(env, admin, orphan.getId()).error, "bad_folder");
  const sub = subOf(env, b.folderId);
  assert.equal(recheck(env, admin, sub.id).error, "bad_folder", "אי אפשר לכתוב בתת-התיקייה כאילו הייתה בקשה");
  assert.equal(Object.values(env.folders).filter(f => f.parent === sub.id).length, 0, "ובלי תת-תיקייה בתוכה");
  const before = subFiles(env, b.folderId).length;
  env.folders[b.folderId].trashed = true;
  assert.equal(recheck(env, org, b.folderId).error, "bad_folder"); assert.equal(recheck(env, admin, b.folderId).error, "bad_folder");
  assert.equal(subFiles(env, b.folderId).length, before);
});

test("saveRecheck: bad_file — רק base64 של ZIP (מתחיל UEsD) עד MAX_RECHECK_B64; טקסט, חתימות אחרות, תווים לא חוקיים, רווחים, ריק, לא מחרוזת — נדחים בלי תת-תיקייה ובלי רישום", () => {
  const { env, org } = recWorld();
  const b = recReq(env, org, "קובץ — 27.02.2027"); assert.ok(sendTo(env, org, b.folderId).ok);
  const good = zipB64(30);
  const bads = [undefined, null, "", 0, 12345, {}, [good], true, "hello world", b64("PK\x03\x04abc") + "!", b64("plain text, not zip"), b64("\x50\x4b\x01\x02xxxx"), "PK\x03\x04", good.slice(1), " " + good, good + "\n", good.slice(0, 20) + " " + good.slice(20), good.replace(/.$/, "*"), "UEsD====", good + "=x", "UEsD" + "_-".repeat(10), "UEsD*", BOM + good];
  for (const bad of bads) { const r = recheck(env, org, b.folderId, { b64: bad }); assert.deepEqual([r.ok, r.error], [false, "bad_file"], JSON.stringify(bad)); assert.ok(r.message); }
  assert.ok(!anySub(env)); assert.equal(entryOf(env, b.folderId).rc, undefined);
  const noB64 = env.call({ action: "saveRecheck", token: org, folderId: b.folderId, sum: {} }); assert.equal(noB64.error, "bad_file");
  vm.runInContext("CFG.MAX_RECHECK_B64 = 40", env.sandbox);
  const at = "UEsD" + "A".repeat(36), over = at + "A";
  assert.equal(at.length, 40);
  assert.ok(recheck(env, org, b.folderId, { b64: at }).ok, "בדיוק בתקרה");
  assert.equal(recheck(env, org, b.folderId, { b64: over }).error, "bad_file", "תו אחד מעל התקרה");
  vm.runInContext("CFG.MAX_RECHECK_B64 = 3 * 1024 * 1024", env.sandbox);
  const big = "UEsD" + "A".repeat(3 * 1024 * 1024 - 4);
  env.driveCalls.reset();
  assert.ok(recheck(env, org, b.folderId, { b64: big }).ok, "3MB בדיוק עובר");
  assert.equal(recheck(env, org, b.folderId, { b64: big + "AAAA" }).error, "bad_file", "מעל 3MB נדחה לפני כל קריאת דרייב");
});

test("saveRecheck: השרת בונה את כל השמות — name / fileName / mime / folderName / path מהלקוח מתעלמים; sum משובש הופך לאפסים ונחסם ב-99999", () => {
  const { env, org } = recWorld();
  const b = recReq(env, org, "שמות — 28.02.2027"); assert.ok(sendTo(env, org, b.folderId).ok);
  const r = recheck(env, org, b.folderId, { name: "../../evil.docx", fileName: "x.exe", mime: "text/html", folderName: "פרצה", path: "/etc", folder: "ROOT", sum: { a: "7", r: -3, c: 1e12 } });
  assert.ok(r.ok && /^בדיקה חוזרת — \d{4}-\d{2}-\d{2} \d{2}-\d{2}\.docx$/.test(r.name), r.name);
  const f = subFiles(env, b.folderId)[0]; assert.equal(f.name, r.name); assert.equal(f.mime, DOCX_MIME);
  assert.deepEqual(entryOf(env, b.folderId).rc[0].slice(1), [0, 0, 99999], "מחרוזת → 0, שלילי → 0, ענק → 99999");
  const odd = [undefined, null, 5, "x", [], [1], { a: [1], r: { v: 1 }, c: null }, { a: NaN, r: Infinity, c: 2.9 }];
  for (const sum of odd) assert.ok(recheck(env, org, b.folderId, { sum }).ok, JSON.stringify(sum));
  const rcs = entryOf(env, b.folderId).rc.slice(1).map(x => x.slice(1));
  assert.deepEqual(rcs, [...Array(7).fill([0, 0, 0]), [0, 0, 2]], "NaN / Infinity הופכים ל-null ב-JSON ← 0; שבר נחתך");
  assert.ok(env.folders[b.folderId].files.every(x => !/evil|exe|פרצה/.test(x.name)));
  assert.ok(Object.values(env.folders).every(x => !/evil|פרצה/.test(x.name)));
  const marker = env.folders[b.folderId].files.find(x => x.name.startsWith("בדיקה חוזרת") && x.name.endsWith(".txt") && x.bytes.toString().includes("חדשים 0 · הוסרו 0 · שונו 99999"));
  assert.ok(marker, "הסימון נושא רק מספרים");
});

test("saveRecheck: recheck_limit — עד MAX_RECHECKS_PER_REQUEST (20) לבקשה, rc נשאר בגודל התקרה, ואחרי הדחייה לא נוצר קובץ או סימון; בקשה אחרת לא מושפעת", () => {
  const { env, admin, org } = recWorld();
  const b = recReq(env, org, "תקרה — 01.03.2027"), c = recReq(env, org, "אחרת — 01.03.2027");
  assert.ok(sendTo(env, org, b.folderId).ok); assert.ok(sendTo(env, org, c.folderId).ok);
  for (let i = 0; i < 20; i++) { const r = recheck(env, admin, b.folderId); assert.ok(r.ok, "שמירה " + i + ": " + JSON.stringify(r)); assert.equal(r.rechecks, i + 1); }
  assert.equal(subFiles(env, b.folderId).length, 20);
  const nMarkers = () => reqNames(env, b.folderId).filter(n => n.startsWith("בדיקה חוזרת")).length;
  assert.equal(nMarkers(), 20);
  const r = recheck(env, admin, b.folderId); assert.deepEqual([r.ok, r.error], [false, "recheck_limit"]); assert.ok(r.message && !r.message.includes("@"));
  assert.equal(recheck(env, org, b.folderId).error, "recheck_limit");
  assert.equal(subFiles(env, b.folderId).length, 20); assert.equal(nMarkers(), 20); assert.equal(entryOf(env, b.folderId).rc.length, 20);
  assert.ok(recheck(env, admin, c.folderId).ok, "הגבלה לכל בקשה בנפרד");
  vm.runInContext("CFG.MAX_RECHECKS_PER_REQUEST = 21", env.sandbox);
  assert.ok(recheck(env, admin, b.folderId).ok, "התקרה נקראת מ-CFG"); assert.equal(entryOf(env, b.folderId).rc.length, 21);
  vm.runInContext("CFG.MAX_RECHECKS_PER_REQUEST = 5", env.sandbox);
  assert.equal(recheck(env, admin, b.folderId).error, "recheck_limit", "רשומה שכבר חורגת מהתקרה לא נפתחת מחדש");
});

test("saveRecheck: הגבלת קצב — MAX_RECHECK_SAVES_PER_HOUR למשתמש שאינו מנהל (עובד ארגון: 10 בשעה), מנהל פטור, ובשעה הבאה ממשיכים", () => {
  const { env, admin, org } = recWorld();
  const b = recReq(env, org, "קצב — 02.03.2027"), c = recReq(env, org, "קצב ב — 02.03.2027");
  assert.ok(sendTo(env, org, b.folderId).ok); assert.ok(sendTo(env, org, c.folderId).ok);
  for (let i = 0; i < 10; i++) assert.ok(recheck(env, org, i % 2 ? b.folderId : c.folderId).ok, "שמירה " + i);
  const r = recheck(env, org, b.folderId); assert.deepEqual([r.ok, r.error, r.scope, r.kind], [false, "rate", "user", "read"]);
  assert.equal(entryOf(env, b.folderId).rc.length, 5); assert.equal(entryOf(env, c.folderId).rc.length, 5);
  assert.ok(recheck(env, admin, b.folderId).ok && recheck(env, admin, b.folderId).ok, "מנהל פטור");
  env.advance(HOUR);
  assert.ok(recheck(env, org, b.folderId).ok);
});

test("saveRecheck: recheck_full — נפח תת-התיקייה עד MAX_RECHECK_FOLDER_BYTES (גבול מדויק), ותת-תיקייה מנופחת (קבצים שנוספו ידנית) נחסמת בלי סריקה מלאה", () => {
  const { env, admin, org } = recWorld();
  const b = recReq(env, org, "נפח — 03.03.2027"); assert.ok(sendTo(env, org, b.folderId).ok);
  vm.runInContext("CFG.MAX_RECHECK_FOLDER_BYTES = 1002", env.sandbox);
  const mkB64 = bytes => Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(bytes - 4, 2)]).toString("base64");   // bytes כפולה של 3: אין ריפוד, והגודל המשוער בשרת מדויק
  assert.ok(recheck(env, org, b.folderId, { b64: mkB64(600) }).ok);
  const full = recheck(env, org, b.folderId, { b64: mkB64(609) }); assert.deepEqual([full.ok, full.error], [false, "recheck_full"]); assert.ok(full.message);
  assert.equal(subFiles(env, b.folderId).length, 1); assert.equal(entryOf(env, b.folderId).rc.length, 1);
  assert.ok(recheck(env, org, b.folderId, { b64: mkB64(300) }).ok, "600 + 300 < 1002");
  assert.equal(subFiles(env, b.folderId).reduce((n, f) => n + f.bytes.length, 0), 900);
  const c = recReq(env, org, "גבול מדויק — 03.03.2027"); assert.ok(sendTo(env, org, c.folderId).ok);
  assert.ok(recheck(env, org, c.folderId, { b64: mkB64(600) }).ok); assert.ok(recheck(env, org, c.folderId, { b64: mkB64(402) }).ok, "600 + 402 = בדיוק התקרה");
  assert.equal(recheck(env, org, c.folderId, { b64: mkB64(6) }).error, "recheck_full", "שישה בייטים מעל");
  assert.equal(recheck(env, admin, c.folderId, { b64: mkB64(6) }).error, "recheck_full", "תקרת התיקייה חלה גם על מנהל");
  vm.runInContext("CFG.MAX_RECHECK_FOLDER_BYTES = 16 * 1024 * 1024", env.sandbox);
  const d = recReq(env, org, "מנופחת — 03.03.2027"); assert.ok(sendTo(env, org, d.folderId).ok); assert.ok(recheck(env, org, d.folderId).ok);
  const sub = subOf(env, d.folderId);
  for (let i = 0; i < 70; i++) sub.files.push({ id: "J" + i, name: "ידני " + i + ".docx", mime: "x", bytes: Buffer.alloc(1), trashed: false });
  env.driveCalls.reset();
  const inflated = recheck(env, org, d.folderId); assert.equal(inflated.error, "recheck_full");
  assert.ok(env.driveCalls.by.getSize <= 61, "סריקה חסומה: " + env.driveCalls.by.getSize);
});

test("saveRecheck: נספר בתקציבי ההעלאה (שעתי/יומי, כמו saveFile) — חורג = rate/upload בלי קובץ; מנהל פטור; saveFile ו-saveRecheck חולקים את אותו תקציב", () => {
  const { env, admin, org } = recWorld();
  const b = recReq(env, org, "תקציב — 04.03.2027"); assert.ok(sendTo(env, org, b.folderId).ok);
  const up0 = () => Number(vm.runInContext("CacheService", env.sandbox).getScriptCache().get("up:" + crypto.createHash("sha256").update("org.worker").digest("hex").slice(0, 16) + ":" + Math.floor(env.now() / HOUR))) || 0;
  const dayBytes = () => (env.props["B:" + crypto.createHash("sha256").update("org.worker").digest("hex").slice(0, 16)] ? JSON.parse(env.props["B:" + crypto.createHash("sha256").update("org.worker").digest("hex").slice(0, 16)]).b : 0);
  const base0 = up0(), day0 = dayBytes();
  const body = zipB64(1000), size = Math.floor(body.length * 3 / 4);
  assert.ok(recheck(env, org, b.folderId, { b64: body }).ok);
  assert.equal(up0() - base0, size, "השעתי עלה בגודל הדוח"); assert.equal(dayBytes() - day0, size, "היומי עלה בגודל הדוח");
  const admBefore = Object.keys(env.props).filter(k => k.startsWith("B:")).length;
  assert.ok(recheck(env, admin, b.folderId, { b64: body }).ok);
  assert.equal(Object.keys(env.props).filter(k => k.startsWith("B:")).length, admBefore, "מנהל פטור: אין רישום תקציב");
  vm.runInContext("CFG.MAX_UPLOAD_BYTES_PER_HOUR = " + (up0() + 100), env.sandbox);
  const n = subFiles(env, b.folderId).length;
  const over = recheck(env, org, b.folderId, { b64: zipB64(1000) });
  assert.deepEqual([over.ok, over.error, over.scope, over.kind], [false, "rate", "user", "upload"]); assert.ok(/שעתית/.test(over.message));
  assert.equal(subFiles(env, b.folderId).length, n); assert.equal(entryOf(env, b.folderId).rc.length, 2);
  assert.ok(recheck(env, admin, b.folderId, { b64: zipB64(1000) }).ok, "מנהל פטור גם כשהתקציב מלא");
  const c = recReq(env, org, "משותף — 04.03.2027"); assert.ok(sendTo(env, org, c.folderId).ok);
  vm.runInContext("CFG.MAX_UPLOAD_BYTES_PER_HOUR = " + (up0() + 500), env.sandbox);
  assert.equal(putFile(env, org, c.folderId, "גדול.png", 600).error, "rate", "saveFile לא יכול לחרוג מהתקציב שהדוחות אכלו");
  assert.ok(recheck(env, org, c.folderId, { b64: zipB64(300) }).ok, "ושמירה קטנה מספיק עדיין עוברת");
  assert.equal(putFile(env, org, c.folderId, "עוד.png", 300).error, "rate", "ו-saveFile נחסם אחרי שהדוח השתמש בתקציב");
  vm.runInContext("CFG.MAX_UPLOAD_BYTES_PER_HOUR = 400 * 1024 * 1024; CFG.MAX_UPLOAD_BYTES_PER_DAY = " + (dayBytes() + 100), env.sandbox);
  const dayOver = recheck(env, org, c.folderId, { b64: zipB64(1000) }); assert.deepEqual([dayOver.error, dayOver.kind], ["rate", "upload"]); assert.ok(/יומית/.test(dayOver.message));
});

/* ---- saveRecheck: רגרסיה — השליחה, השמירה והתקרות של שלב א׳ לא נפגעות (הסיכון המרכזי: דוח שמצורף בטעות לבקשה) ---- */
const attNames = m => Array.from(m.attachments || [], a => a.name).sort();   // Array.from: המערך מגיע מה-sandbox (מרחב אחר)

test("רגרסיה: אחרי saveRecheck (בדיקה וחי) השליחה הבאה מצרפת בדיוק את אותם קבצים כמו לפניה — בלי הדוח, בלי הסימון — והתשובה זהה", () => {
  const { env, admin, org } = recWorld();
  const b = savedRequest(env, org, "צירוף — 05.03.2027", [...STD_FILES, ["קובץ נוסף.jpg", "image/jpeg"]]);
  const s1 = sendTo(env, org, b.folderId); assert.ok(s1.ok, JSON.stringify(s1));
  const before = attNames(env.mails[env.mails.length - 1]);
  assert.equal(before.length, 5, "Word, KML, שתי תמונות, JPG (ה-JSON לא מצורף)"); assert.ok(before.every(n => !/בדיקה חוזרת/.test(n)));
  for (let i = 0; i < 3; i++) assert.ok(recheck(env, org, b.folderId, { b64: zipB64(5000 + i) }).ok);
  const s2 = sendTo(env, org, b.folderId); assert.ok(s2.ok, JSON.stringify(s2));
  assert.deepEqual(attNames(env.mails[env.mails.length - 1]), before, "אותם קבצים בדיוק");
  assert.deepEqual(s2.files.slice().sort(), s1.files.slice().sort()); assert.deepEqual(Object.keys(s2).sort(), Object.keys(s1).sort());
  assert.deepEqual(Array.from(env.mails[env.mails.length - 1].attachments, a => a.bytes.length), Array.from(env.mails[env.mails.length - 2].attachments, a => a.bytes.length));
  assert.ok(env.mails.every(m => !JSON.stringify([m.subject, m.body, m.htmlBody]).includes("בדיקה חוזרת")));
  // חי: הדוח נשמר *אחרי* ששלחו, ובשליחה חוזרת (again) הצירוף זהה
  assert.ok(env.call({ action: "setMailMode", token: admin, mode: "live" }).ok);
  const lb = savedRequest(env, org, "צירוף חי — 05.03.2027"); const live = sendTo(env, org, lb.folderId); assert.ok(live.ok && live.mode === "live");
  const liveBefore = attNames(env.mails[env.mails.length - 1]);
  assert.ok(recheck(env, org, lb.folderId).ok && recheck(env, admin, lb.folderId).ok);
  assert.equal(sendTo(env, org, lb.folderId).error, "already_sent", "נעילת השליחה החוזרת לא השתנתה");
  const again = sendTo(env, org, lb.folderId, { again: true }); assert.ok(again.ok);
  assert.deepEqual(attNames(env.mails[env.mails.length - 1]), liveBefore);
  assert.ok(reqNames(env, lb.folderId).some(n => /^בדיקה חוזרת — .*\.txt$/.test(n)) && reqNames(env, lb.folderId).every(n => !/\.docx$/.test(n) || n === "בקשה.docx"), reqNames(env, lb.folderId).join(" | "));
});

test("רגרסיה: ספירת MAX_FOLDER_FILES / MAX_FOLDER_BYTES לא משתנה — הדוחות והסימונים לא נספרים ואינם משחררים מקום; 20 סימונים לא הופכים את התיקייה ל'מנופחת' לשליחה", () => {
  const { env, admin, org } = recWorld();
  const ctl = savedRequest(env, org, "ביקורת — 06.03.2027"), rc = savedRequest(env, org, "עם דוחות — 06.03.2027");
  for (const x of [ctl, rc]) assert.ok(sendTo(env, org, x.folderId).ok);
  for (let i = 0; i < 20; i++) assert.ok(recheck(env, admin, rc.folderId, { b64: zipB64(2000) }).ok);
  const fill = x => { let n = 0; while (n < 50) { const r = putFile(env, org, x.folderId, "מילוי " + n + ".png", 3); if (!r.ok) return { n, error: r.error }; n++; } return { n, error: null }; };
  const a = fill(ctl), b = fill(rc);
  assert.deepEqual(b, a, "אותו מספר קבצים נוסף עד folder_full"); assert.equal(b.error, "folder_full"); assert.equal(b.n, 12 - STD_FILES.length);
  assert.equal(folderUsageOf(env, rc.folderId).count, 12);
  assert.equal(env.call({ action: "saveEnd", decl: DECL, token: org, folderId: rc.folderId, ready: true }).ready, true);
  const s = sendTo(env, org, rc.folderId); assert.ok(s.ok, "שליחה עם 12 קבצי בקשה ו-20 סימוני בדיקה חוזרת — לא folder_full: " + JSON.stringify(s));
  assert.equal(s.files.length, 11, "11 מצורפים: 12 קבצי בקשה פחות ה-JSON");
  // נפח: תקרת MAX_FOLDER_BYTES לקבצי הבקשה בלבד
  vm.runInContext("CFG.MAX_FOLDER_BYTES = 10000", env.sandbox);
  const big = savedRequest(env, org, "נפח — 06.03.2027", [["בקשה.docx", "x"], ["הדמיה.png", "x"]]);
  assert.ok(sendTo(env, org, big.folderId).ok);
  for (let i = 0; i < 3; i++) assert.ok(recheck(env, admin, big.folderId, { b64: zipB64(3000) }).ok, "9000 בייטים של דוחות");
  assert.ok(putFile(env, org, big.folderId, "גדול.png", 9000).ok, "דוחות לא אכלו מהתקרה");
  assert.equal(putFile(env, org, big.folderId, "עוד.png", 9000).error, "folder_full", "והתקרה עצמה נשארת");
});
const folderUsageOf = (env, folderId) => vm.runInContext("folderUsage_", env.sandbox)(vm.runInContext("DriveApp", env.sandbox).getFolderById(folderId), "");

test("רגרסיה: saveRecheck לא נוגע ב-ready, ב-sent[], ב-saved, ב-lastUser ובשום שדה אחר ברשומה (רק rc נוסף) ולא בקבצי הבקשה — גם בבקשה שנפתחה לעריכה אחרי שליחה (ready:false)", () => {
  const { env, admin, org } = recWorld();
  const b = savedRequest(env, org, "שלמות — 07.03.2027"); assert.ok(sendTo(env, org, b.folderId).ok);
  const files0 = env.folders[b.folderId].files.map(f => [f.id, f.name, f.trashed, f.bytes.toString()]);
  const snap = () => JSON.stringify(entryOf(env, b.folderId), (k, v) => k === "rc" ? undefined : v);
  const s0 = snap(), e0 = entryOf(env, b.folderId);
  env.advance(5000);
  assert.ok(recheck(env, org, b.folderId).ok && recheck(env, admin, b.folderId).ok);
  assert.equal(snap(), s0, "רק rc השתנה");
  assert.deepEqual(Object.keys(entryOf(env, b.folderId)).sort(), [...Object.keys(e0), "rc"].sort());
  assert.equal(entryOf(env, b.folderId).ready, true);
  assert.deepEqual(env.folders[b.folderId].files.slice(0, files0.length).map(f => [f.id, f.name, f.trashed, f.bytes.toString()]), files0, "קבצי הבקשה והסימון 'נשלח' כמו שהיו");
  // בקשה שנשלחה בבדיקה ואז נערכה (ready:false): הבדיקה החוזרת לא "מכשירה" אותה
  assert.ok(putFile(env, org, b.folderId, "ערוך.png", 3).ok);
  assert.equal(entryOf(env, b.folderId).ready, false);
  assert.ok(recheck(env, org, b.folderId).ok);
  assert.equal(entryOf(env, b.folderId).ready, false); assert.equal(entryOf(env, b.folderId).readyAt, 0);
  assert.equal(sendTo(env, org, b.folderId).error, "not_ready", "עדיין לא ניתנת לשליחה עד saveEnd");
  assert.equal(env.call({ action: "saveEnd", decl: DECL, token: org, folderId: b.folderId, ready: true }).ready, true);
});

test("רגרסיה: saveBegin (שמירה חוזרת) אחרי בדיקות חוזרות מוחק רק את קבצי הבקשה — תת-התיקייה והסימונים נשארים; בקשה שנשלחה חי נשארת נעולה לשמירה אבל מקבלת בדיקות חוזרות", () => {
  const { env, admin, org } = recWorld();
  const b = savedRequest(env, org, "שמירה חוזרת — 08.03.2027"); assert.ok(sendTo(env, org, b.folderId).ok);
  for (let i = 0; i < 3; i++) assert.ok(recheck(env, org, b.folderId, { b64: zipB64(100 + i) }).ok);
  const subIds = subFiles(env, b.folderId).map(f => f.id), markers0 = reqNames(env, b.folderId).filter(n => n.startsWith("בדיקה חוזרת"));
  assert.equal(subIds.length, 3); assert.equal(markers0.length, 3);
  const re = env.call({ action: "saveBegin", token: org, folderName: "שמירה חוזרת — 08.03.2027", rid: b.rid }); assert.ok(re.ok && re.folderId === b.folderId);
  assert.deepEqual(subFiles(env, b.folderId).map(f => f.id), subIds, "הדוחות לא נמחקו"); assert.ok(subFiles(env, b.folderId).every(f => !f.trashed));
  assert.deepEqual(reqNames(env, b.folderId).filter(n => n.startsWith("בדיקה חוזרת")), markers0, "הסימונים לא נמחקו");
  assert.ok(reqNames(env, b.folderId).every(n => !/\.(docx|png|kml)$/.test(n)), "קבצי הבקשה נוקו כרגיל");
  for (const [n, m] of STD_FILES) assert.ok(env.call({ action: "saveFile", token: org, folderId: b.folderId, name: n, mime: m, b64: b64("חדש " + n) }).ok);
  assert.equal(env.call({ action: "saveEnd", decl: DECL, token: org, folderId: b.folderId, ready: true }).ready, true);
  assert.ok(sendTo(env, org, b.folderId).ok);
  assert.deepEqual(attNames(env.mails[env.mails.length - 1]), STD_FILES.map(f => f[0]).filter(n => !n.endsWith(".json")).sort());
  assert.equal(entryOf(env, b.folderId).rc.length, 3, "ההיסטוריה ביומן נשמרה");
  // חי: נעולה
  assert.ok(env.call({ action: "setMailMode", token: admin, mode: "live" }).ok);
  const lv = savedRequest(env, org, "נעולה — 08.03.2027"); assert.ok(sendTo(env, org, lv.folderId).ok);
  assert.ok(recheck(env, org, lv.folderId).ok);
  assert.equal(env.call({ action: "saveBegin", token: org, folderName: "נעולה — 08.03.2027", rid: lv.rid }).error, "already_sent");
  assert.equal(putFile(env, org, lv.folderId, "x.png").error, "already_sent");
});

test("Phase A: זרימה ישנה (בלי שום פרמטר חדש) לא משתנה — מפתחות הרשומה ביומן, תשובות saveBegin/saveFile/saveEnd/sendRequest ו-listRequests זהים; פרמטרים של הפרוטוקול שהוסרו (updateOf / act / snap / rc) מתעלמים", () => {
  const { env, admin, org } = recWorld();
  const b = env.call({ action: "saveBegin", token: org, folderName: "ישן — 09.03.2027", rid: newRid() });
  assert.deepEqual(Object.keys(b).sort(), ["folderId", "name", "ok"]);
  const f = env.call({ action: "saveFile", token: org, folderId: b.folderId, name: "בקשה.docx", mime: "x", b64: b64("w"), updateOf: "x", act: { f: "2027-01-01", t: "2027-01-02" }, snap: true, rc: [[1, 2, 3, 4]] });
  assert.deepEqual(Object.keys(f).sort(), ["id", "ok", "url"]);
  assert.ok(env.call({ action: "saveFile", token: org, folderId: b.folderId, name: "מפה.png", mime: "x", b64: b64("p") }).ok);
  const en = env.call({ action: "saveEnd", decl: DECL, token: org, folderId: b.folderId, ready: true, act: { f: "2027-01-01", t: "2027-01-02" }, snap: true });
  assert.deepEqual(Object.keys(en).sort(), ["ok", "ready"]); assert.equal(en.ready, true);
  const send = sendTo(env, org, b.folderId, { updateOf: b.folderId, rc: 1, snap: true, act: 5 });
  assert.deepEqual(Object.keys(send).sort(), ["adminCopy", "cc", "files", "from", "mode", "ok", "sentAt", "target", "to"]);
  assert.deepEqual(Object.keys(entryOf(env, b.folderId)).sort(), ["base", "created", "decl", "id", "kind", "lastUser", "name", "parent", "ready", "readyAt", "rid", "saved", "sent", "user"]);
  assert.equal(env.mails[0].subject.includes("עדכון"), false, "אין קידומת עדכון");
  const lr = env.call({ action: "listRequests", token: admin }).requests[0];
  assert.deepEqual(Object.keys(lr).sort(), ["created", "kind", "lastSent", "lastUser", "name", "ready", "saved", "sentLive", "sentSelf", "sentTest", "url", "user"]);
});

test("saveRecheck: הסימון בתיקיית הבקשה — 'לא צורף לבקשה שנשלחה ב-<תאריך>' לפי השליחה החיה (לא בדיקה מאוחרת יותר), ובבקשה שנשלחה רק בבדיקה — תאריך הבדיקה; לעצמו בלבד אינה נחשבת", () => {
  const { env, token } = envAt("2027-03-10T10:00:00Z");
  daveUser(env, token, "org.worker");
  const login = (u, p) => env.call({ action: "login", user: u, pass: p }).token;      // אסימון תקף 8 שעות: מתחברים מחדש אחרי קפיצות בזמן
  let org = login("org.worker", "dave-pass-1234"), adm = token;
  const t = recReq(env, org, "רק בדיקה — 10.03.2027"); assert.ok(sendTo(env, org, t.folderId).ok);   // 10.03.2027 (בדיקה)
  env.advance(2 * DAY); org = login("org.worker", "dave-pass-1234"); adm = login("itzik", PASS);
  const l = recReq(env, org, "חי — 10.03.2027"); assert.ok(env.call({ action: "setMailMode", token: adm, mode: "live" }).ok);
  assert.ok(sendTo(env, org, l.folderId).ok);                                                         // 12.03.2027 (חי)
  env.advance(3 * DAY); org = login("org.worker", "dave-pass-1234"); adm = login("itzik", PASS);
  assert.ok(env.call({ action: "setMailMode", token: adm, mode: "test" }).ok);
  assert.ok(sendTo(env, org, l.folderId).ok, "אחרי חי, שליחת בדיקה מאוחרת");                           // 15.03.2027 (בדיקה)
  assert.ok(sendTo(env, org, l.folderId, { target: "self" }).ok);
  env.advance(DAY); org = login("org.worker", "dave-pass-1234");                                       // 16.03.2027
  assert.ok(recheck(env, org, t.folderId).ok && recheck(env, org, l.folderId).ok);
  const txt = id => env.folders[id].files.find(f => /^בדיקה חוזרת — .*\.txt$/.test(f.name)).bytes.toString().split("\n");
  assert.ok(txt(t.folderId).includes("דוח זה לא צורף לבקשה שנשלחה ב-10.03.2027")); assert.ok(txt(t.folderId).includes("סוג השליחה: בדיקה — למבקש בלבד, לא נשלח למודיעין טיס"));
  assert.ok(txt(l.folderId).includes("דוח זה לא צורף לבקשה שנשלחה ב-12.03.2027"), txt(l.folderId).join("|")); assert.ok(txt(l.folderId).includes("סוג השליחה: חי — למודיעין טיס"));
  assert.ok(txt(l.folderId).includes("מתי: 16.03.2027 12:00"));
  const row = myReqs(env, org).requests.find(x => x.id === l.folderId);
  assert.deepEqual([row.state, row.sentMode, row.sentLive, row.sentTest, row.rechecks], ["sent_live", "live", 1, 1, 1]);
  assert.equal(new Date(row.sentAt).toISOString(), "2027-03-12T10:00:00.000Z");
  assert.equal(getReq(env, org, l.folderId).meta.rechecks, 1);
});

test("saveRecheck: תת-התיקייה נוצרת רק בהצלחה ונמצאת שוב (אידמפוטנטי); תת-תיקייה בפח לא בשימוש; תיקיית בקשה מהיומן בשם הזה לא משמשת כתת-תיקייה; תיקיות של בקשות אחרות לא נפגעות", () => {
  const { env, org } = recWorld();
  const b = recReq(env, org, "תת — 11.03.2027"), c = recReq(env, org, "אחר — 11.03.2027");
  assert.ok(sendTo(env, org, b.folderId).ok); assert.ok(sendTo(env, org, c.folderId).ok);
  assert.ok(recheck(env, org, b.folderId, { b64: zipB64(5), sum: {} }).ok);
  const first = subOf(env, b.folderId).id;
  assert.ok(recheck(env, org, b.folderId).ok);
  assert.equal(subOf(env, b.folderId).id, first, "אותה תת-תיקייה"); assert.equal(subFiles(env, b.folderId).length, 2);
  env.folders[first].trashed = true;     // נמחקה בדרייב: נוצרת חדשה (getFoldersByName לא מחזירה פריטי פח)
  assert.ok(recheck(env, org, b.folderId).ok);
  const second = subOf(env, b.folderId); assert.notEqual(second.id, first); assert.equal(subFiles(env, b.folderId).length, 1);
  assert.equal(env.folders[first].files.filter(f => !f.trashed).length, 2, "התוכן שבפח לא נגע");
  // רשומת יומן שהמזהה שלה הוא תיקייה בשם "בדיקות חוזרות" בתוך תיקיית הבקשה: אסור להשתמש בה
  const trap = vm.runInContext("DriveApp", env.sandbox).getFolderById(c.folderId).createFolder(SUBNAME);
  seedLog(env, [FULL_ENTRY({ id: trap.getId(), user: "org.worker", name: SUBNAME })]);
  assert.ok(recheck(env, org, c.folderId).ok);
  assert.equal(env.folders[trap.getId()].files.length, 0, "התיקייה שביומן לא קיבלה דוח");
  const cs = Object.values(env.folders).filter(f => f.parent === c.folderId && f.name === SUBNAME && !f.trashed);
  assert.equal(cs.length, 2, "נוצרה תת-תיקייה אמיתית נוספת");
  const real = cs.find(f => f.id !== trap.getId()); assert.equal(real.files.filter(f => !f.trashed).length, 1, "הדוח בתת-התיקייה החדשה");
});

test("saveRecheck: כשל כתיבת היומן — שגיאה, לא נרשם דבר והדוח שנוצר נשלח לפח (אין דוח יתום); כשל ביצירת הסימון לא מכשיל (הסימון אינו חיוני); דרייב נופל / יומן פגום — נכשל סגור", () => {
  const { env, org } = recWorld();
  const b = recReq(env, org, "כשלים — 12.03.2027"); assert.ok(sendTo(env, org, b.folderId).ok);
  env.fail.logWrite = true;
  const r = recheck(env, org, b.folderId); assert.deepEqual([r.ok, r.error], [false, "server"]);
  env.fail.logWrite = false;
  assert.equal(entryOf(env, b.folderId).rc, undefined, "לא נרשם");
  assert.equal(subFiles(env, b.folderId).length, 0, "הדוח שנוצר נזרק לפח");
  assert.deepEqual(reqNames(env, b.folderId).filter(n => /^בדיקה חוזרת/.test(n)), [], "ובלי סימון");
  env.hooks.beforeCreateFile = n => { if (/^בדיקה חוזרת — .*\.txt$/.test(n)) throw new Error("drive: cannot create marker"); };
  const m = recheck(env, org, b.folderId); assert.ok(m.ok, JSON.stringify(m));
  assert.equal(subFiles(env, b.folderId).length, 1); assert.equal(entryOf(env, b.folderId).rc.length, 1);
  assert.deepEqual(reqNames(env, b.folderId).filter(n => /^בדיקה חוזרת/.test(n)), []);
  env.hooks.beforeCreateFile = null;
  env.fail.drive = true;
  const d = recheck(env, org, b.folderId); assert.deepEqual([d.ok, d.error], [false, "bad_folder"], "requestFolder_ מחזירה null כשהדרייב נופל (כמו בשאר הפעולות)");
  env.fail.drive = false;
  assert.equal(entryOf(env, b.folderId).rc.length, 1);
  env.folders.ROOT.files.find(f => f.name === "_יומן בקשות.json").bytes = Buffer.from("not json");
  const bad = recheck(env, org, b.folderId); assert.deepEqual([bad.ok, bad.error], [false, "server"]);
  assert.equal(subFiles(env, b.folderId).length, 1, "ולא נכתב דבר");
});

test("נכשל סגור וללא דליפה: getRequest דוחה JSON עמוק מאוד כפגום (bad_record) בלי להפיל את השרת; מטיס עם כתובת שמורה לא רואה את כתובת הארגון/הבעלים בשום תשובה או סימון של שלב ב׳", () => {
  const { env, admin, org } = recWorld();
  const deep = "{\"a\":".repeat(90000) + "1" + "}".repeat(90000);
  const d = recReq(env, org, "עמוק — 13.03.2027", deep);
  const r = getReq(env, org, d.folderId);
  assert.deepEqual([r.ok, r.error], [false, "bad_record"], "קינון של 90,000 רמות: נדחה כפגום ולא כשגיאת שרת/קריסה: " + JSON.stringify(r).slice(0, 120));
  assert.ok(myReqs(env, org).ok, "השרת ממשיך לענות");
  const w = withWix(); goLive(w.env, w.token);
  const p = pilotUser(w.env, "owner.pilot@example.com", "dana.pilot"); assert.ok(w.env.call({ action: "setAdv", token: w.token, target: "dana.pilot", adv: true }).ok);
  const pr = recReq(w.env, p.token, "דליפה — 14.03.2027"); assert.ok(sendTo(w.env, p.token, pr.folderId).ok);
  const rc = recheck(w.env, p.token, pr.folderId), list = myReqs(w.env, p.token), got = getReq(w.env, p.token, pr.folderId);
  for (const [what, resp] of [["saveRecheck", rc], ["myRequests", list], ["getRequest", got]]) {
    assert.ok(resp.ok, what);
    const text = JSON.stringify(resp);
    for (const bad of [ORG, OWNER, "notamoffice", "drive.google.com", "folderUrl"]) assert.ok(!text.includes(bad), what + " חושף: " + bad);
  }
  for (const f of w.env.folders[pr.folderId].files.filter(x => /^בדיקה חוזרת/.test(x.name))) for (const bad of [ORG, OWNER, "@"]) assert.ok(!f.bytes.toString().includes(bad), f.name + " חושף " + bad);
  const mk = w.env.folders[pr.folderId].files.find(x => /^בדיקה חוזרת — .*\.txt$/.test(x.name)).bytes.toString();
  assert.ok(mk.includes("נשמרה ע\"י: dana.pilot"));
});

test("שרת ישן / לקוח ישן: פעולות שלב ב׳ אינן מוכרות בשרת הישן (bad_action → הלקוח מסתיר את התכונה לפי features); בשרת החדש פעולות Phase A ממשיכות לעבוד בלי שדות חדשים בקלט", () => {
  const { env, token } = bootstrapped();
  const names = Object.keys(vm.runInContext("ACTIONS", env.sandbox)).sort();
  for (const a of ["myRequests", "getRequest", "saveRecheck"]) assert.ok(names.includes(a), a);
  for (const a of ["setRecheck", "updateOf"]) assert.ok(!names.includes(a), "הוחלט שלא: " + a);
  assert.equal(env.call({ action: "setRecheck", token, target: "x", rc: true }).error, "bad_action");
  assert.ok(env.call({ action: "me", token }).features.every(f => typeof f === "string"));
});

test("README של שלב ב׳: שלוש הפעולות, השדות והשגיאות, כל קבועי CFG החדשים (בקוד ובערך המתועד), הסעיף 'עדכון השרת - צעד אחר צעד' ושלביו; שום דבר מהפעולות שהוחלט לא לבנות (updateOf / setRecheck)", () => {
  const readme = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "apps-script", "README.md"), "utf8");
  const { sandbox } = makeEnv(), cfg = vm.runInContext("CFG", sandbox);
  for (const w of ["myRequests", "getRequest", "saveRecheck", "recheck_off", "not_sent", "recheck_limit", "recheck_full", "no_record", "too_big", "bad_record", "sent_test", "sent_live", "folderUrl", "sum", "rc", "UEsD", "בדיקות חוזרות", "נתוני הבקשה.json", "לא צורף לבקשה שנשלחה ב-", '"myRequests"', '"recheck"', "נשלח — "])
    assert.ok(readme.includes(w), "README מזכיר: " + w);
  for (const [k, v] of [["MAX_MYREQ_ROWS", "50"], ["MAX_MYREQ_ROWS_ADMIN", "100"], ["MAX_MYREQ_PER_HOUR", "60"], ["MAX_RECORD_BYTES", "600000"], ["MAX_RECORD_SCAN_FILES", "80"], ["MAX_RECORD_READS_PER_HOUR", "30"],
    ["RECHECK_FOLDER_NAME", "בדיקות חוזרות"], ["MAX_RECHECK_B64", "3MB"], ["MAX_RECHECKS_PER_REQUEST", "20"], ["MAX_RECHECK_FOLDER_BYTES", "16MB"], ["MAX_RECHECK_SAVES_PER_HOUR", "10"]]) {
    assert.ok(k in cfg, k + " קיים ב-CFG"); assert.ok(readme.includes("`" + k + "`"), "README מזכיר את " + k);
    assert.ok(new RegExp("`" + k + "`[^·.]{0,12}= `?" + v).test(readme), "README מציין את ערך ברירת המחדל של " + k + " (" + v + ")");
  }
  const sec = readme.split("## עדכון השרת - צעד אחר צעד")[1];
  assert.ok(sec, "קיים סעיף 'עדכון השרת - צעד אחר צעד'");
  const body = sec.split("\n## ")[0];
  for (const w of ["גיבוי", "Ctrl+A", "הדבקה", "גרסה חדשה", "פריסה חדשה", "ניהול פריסות", "בדיקה מהירה", "initialize", "installTrigger", "api_url"]) assert.ok(body.includes(w), "בסעיף העדכון: " + w);
  assert.ok(body.indexOf("גיבוי") < body.indexOf("הדבקה") && body.indexOf("הדבקה") < body.indexOf("גרסה חדשה") && body.indexOf("גרסה חדשה") < body.indexOf("בדיקה מהירה"), "סדר הצעדים: גיבוי, הדבקה, גרסה חדשה, בדיקה");
  assert.ok(body.length < 3500, "קצר: " + body.length);
  assert.ok(!/updateOf|setRecheck/.test(readme), "הוחלט שלא לבנות");
});

/* ===== הצהרת המבקש בשרת: saveEnd מסמן ״מוכנה״ רק עם הצהרה תקינה (גרסת נוסח + מועד אישור), והיא נרשמת ביומן וב״נשלח — ....txt״ ===== */
test("saveEnd: בלי הצהרה תקינה הבקשה אינה מוכנה (דף ישן ללא שער ההצהרה, קריאה ישירה, ערכים פגומים); הצהרה תקינה נרשמת ביומן ובסימון השליחה", () => {
  const { env, token } = bootstrapped();
  const b = savedRequest(env, token, "הצהרה — 20.11.2026", undefined, newRid(), false);
  const end = decl => env.call({ action: "saveEnd", token, folderId: b.folderId, ready: true, ...(decl === undefined ? {} : { decl }) });
  for (const bad of [undefined, null, "2026-10-19", 5, [], {}, { v: "2026-10-19" }, { at: DECL.at }, { v: "2026-10-19", at: "ממש עכשיו" }, { v: "x", at: DECL.at }, { v: "2026-10-19", at: "2026-10-19T10:00:00+03:00" }, { v: "2026-10-19", at: DECL.at + "x" }, { v: 20261019, at: DECL.at }, { v: "2026-10-19\n", at: DECL.at }]) {
    const r = end(bad); assert.equal(r.ok, true); assert.equal(r.ready, false, "הצהרה לא תקינה: " + JSON.stringify(bad));
    assert.equal(logOf(env).find(e => e.id === b.folderId).decl, null, "לא נרשמת הצהרה פגומה");
    assert.equal(env.call(sendBody(env, token, b.folderId)).error, "not_ready");
  }
  const ok = end(DECL); assert.equal(ok.ready, true);
  assert.deepEqual(logOf(env).find(e => e.id === b.folderId).decl, DECL, "גרסה ומועד נרשמים ביומן");
  const r = sendTo(env, token, b.folderId, { target: "self" }); assert.ok(r.ok, JSON.stringify(r));
  const mark = env.folders[b.folderId].files.find(f => /^נשלח — /.test(f.name)).bytes.toString();
  assert.match(mark, /הצהרת המבקש: אושרה 2026-10-19T10:00:00\.000Z \(נוסח 2026-10-19\)/);
  // שמירה חוזרת (saveBegin) מאפסת מוכנות; saveEnd חדש בלי הצהרה לא מחזיר אותה, ומוחק את ההצהרה הקודמת מהרשומה
  env.call({ action: "saveBegin", token, folderName: "הצהרה — 20.11.2026", rid: b.rid });
  for (const [n, mime] of STD_FILES) env.call({ action: "saveFile", token, folderId: b.folderId, name: n, mime, b64: b64("x" + n) });
  assert.equal(end(undefined).ready, false); assert.equal(logOf(env).find(e => e.id === b.folderId).decl, null);
});

/* ===== תיקון סקירה: myRequests מציג למי שאינו מנהל את השם כפי שחושב לו ב-saveBegin (בלי סיומת ״(2)״ מבקשת עמית); המנהל רואה את השם המלא ===== */
test("myRequests: עובד ארגון שני עם אותו מקום ותאריך לא רואה (2) — המנהל כן", () => {
  const { env, token } = bootstrapped();
  const mk = name => { assert.ok(env.call({ action: "addUser", token, newUser: name, newPass: "pass-12345678", org: true }).ok); return env.call({ action: "login", user: name, pass: "pass-12345678" }); };
  const o1 = mk("org.one"), o2 = mk("org.two");
  const b1 = savedRequest(env, o1.token, "אתר — 01.01.2027"), b2 = savedRequest(env, o2.token, "אתר — 01.01.2027");
  assert.equal(env.call({ action: "saveBegin", token: o2.token, folderName: "אתר — 01.01.2027", rid: b2.rid }).name, "אתר — 01.01.2027", "saveBegin מחזיר לעמית את השם בלי (2)");
  const mine = env.call({ action: "myRequests", token: o2.token });
  assert.deepEqual(mine.requests.map(r => r.name), ["אתר — 01.01.2027"], "אותו שם ברשימה (בלי (2))");
  const adm = env.call({ action: "myRequests", token, all: true });
  assert.deepEqual(adm.requests.map(r => r.name).sort(), ["אתר — 01.01.2027", "אתר — 01.01.2027 (2)"], "המנהל רואה את השמות המלאים בדרייב");
  assert.equal(env.call({ action: "myRequests", token: o1.token }).requests[0].name, "אתר — 01.01.2027");
});

/* ===== גיבוי מלא (backupFile): עץ גיבוי נפרד לצד תיקיית הבקשות, גרסאות, גיבוב, תקרות, בידוד ואי-חשיפה (הכותרות כולן בקידומת "גיבוי מלא") ===== */
const sha = buf => crypto.createHash("sha256").update(buf).digest("hex");
const ddmmyy = day => day.slice(8) + "." + day.slice(5, 7) + "." + day.slice(2, 4);
// שם תיקיית הבקשה בעץ הגיבוי: "<שם המבקש> - <מקום> - <dd.mm.yy>" (בלי מקום: "<שם המבקש> - <dd.mm.yy>")
const bkName = (who, day, place) => [who, place, ddmmyy(day)].filter(Boolean).join(" - ");
// יום לוח בשעון ישראל, מחושב כאן בלי הקוד הנבדק (שעון המדמה + offsetDays)
const ilDay = (env, offsetDays = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(env.now() + offsetDays * 86400000));
const BK_ROOT = "גיבוי 01012027", BK_REG = "רישום בקשות טיסה", BK_PASS = "pass-12345678";
const BK_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const liveFiles = f => f.files.filter(x => !x.trashed);
const bkLive = (env, f) => { for (let x = f; x; x = env.folders[x.parent]) if (x.trashed) return false; return true; };    // כמו Drive: תיקייה שאחד ממעליה בפח אינה חיה
const bkTree = env => {
  const all = Object.values(env.folders).filter(f => bkLive(env, f));
  const roots = all.filter(f => f.name === BK_ROOT), regs = all.filter(f => f.name === BK_REG);
  return { roots, regs, reqs: all.filter(f => regs.some(g => g.id === f.parent)) };
};
const bkRelog = (env, name) => { const r = env.call({ action: "login", user: name, pass: BK_PASS }); assert.ok(r.ok, JSON.stringify(r)); return r.token; };
// עולם הבדיקה: מנהל + שני מטיסים עצמאיים (dave, eve) + משתמש ארגוני לא-מנהל; w.req שולח backupFile תקין (אפשר לדרוס שדות)
function bkWorld() {
  const { env, token } = bootstrapped();
  const mk = (name, org) => { assert.ok(env.call({ action: "addUser", token, newUser: name, newPass: BK_PASS, org }).ok); return bkRelog(env, name); };
  const w = { env, admin: token, dave: mk("dave", false), eve: mk("eve", false), orgu: mk("org.user", true), day: ilDay(env), rid: newRid() };
  w.req = (tok, over = {}) => env.call({ action: "backupFile", token: tok, rid: w.rid, who: "דני כהן", day: w.day, name: "בקשה.docx", mime: "application/octet-stream", b64: b64("תוכן ראשון"), ...over });
  return w;
}
// מפיל את פעולת הדרייב op בהופעה ה-nth שלה (פעם אחת) — למשל מכסה של גוגל שנגמרת באמצע
function bkFailOn(env, op, msg, nth = 1) { let seen = 0; env.hooks.onDrive = o => { if (o === op && ++seen === nth) throw new Error(msg); }; }
const bkAllFiles = env => Object.values(env.folders).flatMap(f => liveFiles(f).map(x => ({ folder: f, file: x })));
// זיכרון rid ← תיקייה (מטמון 'bkf:' ו-Script Properties 'BKM') ובעלות (מטמון 'bko:'): מקבילים לשמות ב-Code.gs. הבדיקות מוחקים מהם כדי לבדוק את המסלול שבלי זיכרון (חיפוש לפי שם), כמו אחרי פקיעה / גיזום
const bkCache = env => env.sandbox.CacheService.getScriptCache();
const bkForgetMemo = (env, rid, { cache = true, props = true } = {}) => {
  const k = sha(rid).slice(0, 24);
  if (cache) bkCache(env).remove("bkf:" + k);
  if (props && env.props.BKM) { const o = JSON.parse(env.props.BKM); delete o.m[k.slice(0, 16)]; env.props.BKM = JSON.stringify(o); }
};
const bkForgetOwner = (env, rid) => bkCache(env).remove("bko:" + sha(rid).slice(0, 24));
const bkMemoProp = env => (env.props.BKM ? JSON.parse(env.props.BKM).m : {});
// מזיז את השעון המדומה לשעה 09:00 UTC הקרובה (11:00-12:00 בישראל), כך שבדיקות של "אותו יום" לא יחצו חצות בישראל אם רצות בשעה לא נוחה; מי שמחזיק אסימון צריך להתחבר מחדש
const bkMidday = env => { const t = new Date(env.now()), at = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), 9); env.advance((at > env.now() ? at : at + 86400000) - env.now()); };

test("גיבוי מלא — מבנה העץ, תוכן הקובץ, גיבוב בתיאור ותיאור התיקייה; הסוג נקבע בשרת; התשובה בלי מזהים", () => {
  const w = bkWorld(), { env } = w, bytes = Buffer.from("תוכן Word ראשון");
  const r = w.req(w.dave, { b64: bytes.toString("base64"), mime: "text/html" });
  assert.deepEqual(r, { ok: true, status: "created", name: "בקשה.docx", folder: bkName("דני כהן", w.day) });
  const t = bkTree(env);
  assert.equal(t.roots.length, 1); assert.equal(t.regs.length, 1); assert.equal(t.reqs.length, 1);
  assert.equal(t.roots[0].parent, "MYDRIVE", "ל-ROOT אין הורה ← שורש הדרייב");
  assert.equal(t.regs[0].parent, t.roots[0].id); assert.equal(t.reqs[0].name, bkName("דני כהן", w.day));
  const f = liveFiles(t.reqs[0]); assert.equal(f.length, 1);
  assert.ok(f[0].bytes.equals(bytes), "הבייטים נשמרו כפי שהם"); assert.equal(f[0].name, "בקשה.docx");
  assert.equal(f[0].description, "sha256:" + sha(bytes)); assert.equal(f[0].mime, BK_DOCX, "הסוג לפי הסיומת, לא ה-mime של הלקוח");
  assert.deepEqual(JSON.parse(t.reqs[0].description), { rid: w.rid, acct: "dave", n: 1, b: bytes.length, v: 0 });
  assert.equal(liveFiles(env.folders.ROOT).filter(x => x.name !== "_יומן בקשות.json").length, 0, "שום דבר לא נכתב בתיקיית הבקשות");
  assert.ok(Object.values(env.folders).filter(x => x.parent === "ROOT").length === 0, "העץ אינו בתוך ROOT");
});

test("גיבוי מלא — ההורה הוא ההורה הראשון של ROOT_FOLDER_ID (לא שורש הדרייב); ובהגדרה שבה ההורה הוא ROOT עצמו — נכשל סגור ולא יוצר גיבוי בעץ הבקשות", () => {
  const w = bkWorld(), { env } = w;
  env.folders.PARENT = { id: "PARENT", name: "אחסון", parent: null, files: [] }; env.folders.ROOT.parent = "PARENT";
  assert.ok(w.req(w.dave).ok);
  assert.equal(bkTree(env).roots[0].parent, "PARENT"); assert.ok(!env.folders.MYDRIVE && !env.driveCalls.by.getRootFolder, "שורש הדרייב לא נדרש כשיש הורה");
  const v = bkWorld(); v.env.sandbox.DriveApp.getRootFolder();      // יוצר את MYDRIVE בהדמיה
  vm.runInContext("CFG.ROOT_FOLDER_ID = 'MYDRIVE'", v.env.sandbox);   // הגדרה שגויה: התיקייה הראשית היא שורש הדרייב עצמו
  const bad = v.req(v.dave);
  assert.equal(bad.ok, false); assert.equal(bad.error, "backup_failed");
  assert.equal(bkTree(v.env).roots.length, 0, "לא נוצר עץ גיבוי בתוך עץ הבקשות");
});

test("גיבוי מלא — אסימון: בלי / מזויף / פג תוקף / חסום נדחים לפני כל עבודת דרייב", () => {
  const w = bkWorld(), { env } = w;
  for (const tok of [undefined, "", "garbage", w.dave + "x"]) assert.equal(w.req(tok).ok, false, String(tok));
  assert.ok(env.call({ action: "setBlocked", token: w.admin, target: "eve", blocked: true }).ok);
  assert.equal(w.req(w.eve).error, "blocked");
  env.advance(9 * 3600 * 1000); assert.equal(w.req(w.dave).error, "expired");
  assert.equal(env.driveCalls.n, 0, "אפס קריאות דרייב"); assert.equal(Object.keys(env.folders).length, 1);
});

test("גיבוי מלא — rid: אותו ביטוי כמו saveBegin (16-64 תווי hex קטנים), וכל דבר אחר נדחה bad_rid בלי דרייב", () => {
  const w = bkWorld(), { env } = w;
  for (const rid of [undefined, null, "", "abc", "a".repeat(15), "a".repeat(65), "A".repeat(20), "g".repeat(20), "../" + "a".repeat(20), "a".repeat(20) + "\n", 12345678901234567890, [w.rid], { rid: w.rid }]) {
    const r = w.req(w.dave, { rid }); assert.equal(r.error, "bad_rid", JSON.stringify(rid)); assert.equal(r.ok, false);
  }
  assert.equal(env.driveCalls.n, 0); assert.equal(Object.keys(env.folders).length, 1, "לא נוצרה אף תיקייה");
  for (const n of [16, 32, 64]) assert.ok(w.req(w.dave, { rid: "a".repeat(n) }).ok, "אורך " + n);
});

test("גיבוי מלא — day: תאריך לוח אמיתי בלבד, בטווח [היום-3, היום+1] לפי שעון ישראל (לא UTC); אחרת bad_day", () => {
  const w = bkWorld(), { env } = w;
  for (const off of [-3, -2, -1, 0, 1]) { const d = ilDay(env, off), r = w.req(w.dave, { rid: newRid(), day: d }); assert.ok(r.ok, d); assert.ok(r.folder.endsWith(" - " + ddmmyy(d)), "השם מ-day: " + r.folder); }
  for (const off of [-4, 2, 30, -400]) assert.equal(w.req(w.dave, { rid: newRid(), day: ilDay(env, off) }).error, "bad_day", "offset " + off);
  for (const day of [undefined, null, "", 20261217, "2026-1-5", "17.12.2026", "2026-12-17T00:00:00Z", " " + w.day, w.day + "\n", w.day + " ", [w.day], { d: w.day }, "2026-13-01", "2026-00-10", "2026-12-00", "2026-12-32"])
    assert.equal(w.req(w.dave, { rid: newRid(), day }).error, "bad_day", JSON.stringify(day));
  // תאריך שאינו קיים בלוח (V8 מגלגל את 30 בפברואר ל-2 במרץ — בתוך החלון): נדחה ולא מתגלגל
  env.advance(Date.parse("2027-03-01T10:00:00Z") - env.now()); w.dave = bkRelog(env, "dave");
  assert.equal(ilDay(env), "2027-03-01");
  for (const day of ["2027-02-30", "2027-02-29", "2027-04-31", "2027-02-31"]) assert.equal(w.req(w.dave, { rid: newRid(), day }).error, "bad_day", day);
  assert.ok(w.req(w.dave, { rid: newRid(), day: "2027-02-28" }).ok);
  // שעון ישראל, לא UTC: 22:30 UTC בחורף הוא 00:30 למחרת בישראל — "היום" כבר 18, לכן 14 נדחה (4 ימים אחורה) ו-19 מותר (+1)
  env.advance(Date.parse("2027-03-10T22:30:00Z") - env.now()); w.dave = bkRelog(env, "dave");
  assert.equal(ilDay(env), "2027-03-11");
  assert.ok(w.req(w.dave, { rid: newRid(), day: "2027-03-08" }).ok, "-3"); assert.equal(w.req(w.dave, { rid: newRid(), day: "2027-03-07" }).error, "bad_day", "-4");
  assert.ok(w.req(w.dave, { rid: newRid(), day: "2027-03-12" }).ok, "+1"); assert.equal(w.req(w.dave, { rid: newRid(), day: "2027-03-13" }).error, "bad_day", "+2");
});

test("גיבוי מלא — who: ריק/חסר/לא-טקסט/בלתי נראה → שם החשבון; ללא מפרידי נתיב ובלתי נראים/כיווניות; עד 60 תווים בלי חצי זוג חלופי", () => {
  const w = bkWorld(), { env } = w, suffix = " - " + ddmmyy(w.day);
  const who = who => { const r = w.req(w.dave, { rid: newRid(), who }); assert.ok(r.ok, JSON.stringify(who) + JSON.stringify(r)); assert.ok(r.folder.endsWith(suffix)); return r.folder.slice(0, -suffix.length); };
  for (const v of [undefined, null, "", "   ", "\u200f\u202e\u2066\u0000\u00ad\u2060", [], {}, 5, true]) assert.equal(who(v), "dave", "fallback: " + JSON.stringify(v));
  assert.equal(who("דני כהן"), "דני כהן");
  const evil = who('../..\\evil:*?"<>|x'); assert.ok(!/[\\/:*?"<>|]/.test(evil), evil); assert.ok(evil.includes("evil") && evil.includes("x"));
  assert.equal(who("דני\u202Eכהן\u200F\u2066\u00AD\u2060\u0000\u{E0041}!"), "דני כהן !", "בקרה, כיווניות, מקף רך, מצרף מילים, תווי תגית — הופכים לרווח אחד");
  const longWho = who("א".repeat(500)); assert.equal(longWho.length, 60);
  const cut = who("x".repeat(59) + "😀😀"); assert.equal(cut, "x".repeat(59), "הזוג החלופי שנחתך נשמט");
  assert.equal(who("😀".repeat(40)).length, 60, "60 יחידות קוד = 30 אימוג'י שלמים"); assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(who("a\ud800b\udc00")));
  for (const f of Object.values(env.folders)) assert.ok(!/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(f.name), "שם תיקייה נקי: " + JSON.stringify(f.name));
  const t = bkTree(env); assert.equal(t.roots.length, 1); assert.equal(t.regs.length, 1);
});

test("גיבוי מלא — name: רק סיומות מהרשימה (בלי רגישות לאותיות), בלי מפרידי נתיב/בלתי נראים; שם ארוך נחתך בלי לאבד סיומת; אחרת bad_file", () => {
  const w = bkWorld(), { env } = w, put = name => w.req(w.dave, { name, b64: b64("x" + name) });
  for (const ext of ["docx", "kml", "kmz", "png", "jpg", "jpeg", "json", "zip", "txt", "pdf", "csv"]) { const r = put("קובץ." + ext); assert.ok(r.ok && r.name === "קובץ." + ext, ext + JSON.stringify(r)); }
  assert.equal(put("BIG.DOCX").name, "BIG.docx"); assert.equal(put("Photo.JpG").name, "Photo.jpg"); assert.equal(put(".docx").name, "file.docx");
  for (const n of ["a.exe", "a.html", "a.docx.exe", "a", "", "a.xlsx", ".htaccess", "a.js", "a.docx\\x", "a.svg", "a.docxx", "a.", undefined, null, 5, ["a.docx"], { n: "a.docx" }, "a".repeat(5000) + ".docx"])
    { const r = put(n); assert.equal(r.error, "bad_file", JSON.stringify(n)); assert.equal(r.ok, false); }
  assert.equal(put("a.docx/").name, "a.docx", "מפריד נתיב בסוף השם מנוקה (לא נדחה)");
  const trav = put("../../etc/passwd.txt").name; assert.ok(!/[\\/]/.test(trav) && trav.endsWith(".txt"), trav);
  const bidi = put("evil\u202Egnp\u200F\u2066.docx\u2060").name; assert.ok(bidi.endsWith(".docx") && !/[\u202a-\u202e\u200b-\u200f\u2060-\u2069]/.test(bidi), JSON.stringify(bidi));
  const long = put("ב".repeat(400) + ".docx").name; assert.ok(long.endsWith(".docx") && long.length <= 110 + 5, long.length);
  assert.ok(!/[\ud800-\udbff](?![\udc00-\udfff])/.test(put("ב".repeat(108) + "😀😀.png").name), "בלי חצי זוג חלופי בשם");
  const names = bkAllFiles(env).map(x => x.file.name); assert.ok(names.every(n => /\.(docx|kml|kmz|png|jpe?g|json|zip|txt|pdf|csv)$/.test(n)), names.join());
  assert.ok(!names.some(n => /exe|html|xlsx|svg/.test(n)));
});

test("גיבוי מלא — b64: ריק/חסר/לא-טקסט/לא base64/גדול מ-MAX_FILE_B64/מתפענח לכלום → bad_file, בלי תיקייה ובלי דרייב", () => {
  const w = bkWorld(), { env } = w;
  setCfg(env, "MAX_FILE_B64", 100);
  for (const v of [undefined, null, "", 5, ["QUJD"], { a: 1 }, "!!!!", "QU JD", "QUJD\nQUJD", "====", "QU=D", "QUJD-_", "A".repeat(101), "A"]) {
    const r = w.req(w.dave, { b64: v }); assert.equal(r.error, "bad_file", JSON.stringify(v)); assert.equal(r.ok, false);
  }
  assert.equal(env.driveCalls.n, 0); assert.equal(Object.keys(env.folders).length, 1);
  assert.ok(w.req(w.dave, { b64: "A".repeat(100) }).ok, "בדיוק התקרה מותר"); assert.equal(w.req(w.dave, { b64: "A".repeat(101), name: "ב.docx" }).error, "bad_file");
});

test("גיבוי מלא — אותם בייטים פעמיים: 'same' בלי כתיבה, בלי צריכת תקציב, בלי שינוי מונים; גם בשם אחר נשמר", () => {
  const w = bkWorld(), { env } = w, uh = sha("dave").slice(0, 16);
  assert.equal(w.req(w.dave).status, "created");
  const creates = env.driveCalls.by.createFile, budget = env.props["BK:" + uh], fdesc = bkTree(env).reqs[0].description;
  for (let i = 0; i < 3; i++) { const r = w.req(w.dave); assert.deepEqual(r, { ok: true, status: "same", name: "בקשה.docx", folder: bkName("דני כהן", w.day) }); }
  assert.equal(env.driveCalls.by.createFile, creates, "לא נכתב קובץ"); assert.equal(env.driveCalls.by.setFileName, undefined, "לא שונה שם");
  assert.equal(env.props["BK:" + uh], budget); assert.equal(bkTree(env).reqs[0].description, fdesc, "המונים לא השתנו");
  assert.equal(liveFiles(bkTree(env).reqs[0]).length, 1);
  assert.equal(w.req(w.dave, { name: "אחר.docx" }).status, "created", "אותם בייטים בשם אחר — קובץ נפרד");
  assert.equal(liveFiles(bkTree(env).reqs[0]).length, 2);
});

test("גיבוי מלא — בייטים שהשתנו: הישן עובר ל-'(גרסה N)' ולא אובד, החדש בשם הרגיל; שום דבר לא בפח ולא נדרס; מספר גרסה פנוי תמיד", () => {
  const w = bkWorld(), { env } = w, v = [Buffer.from("גרסה א"), Buffer.from("גרסה ב"), Buffer.from("גרסה ג"), Buffer.from("גרסה ד")];
  assert.equal(w.req(w.dave, { b64: v[0].toString("base64") }).status, "created");
  assert.equal(w.req(w.dave, { b64: v[1].toString("base64") }).status, "versioned");
  const dir = () => bkTree(env).reqs[0], byName = n => liveFiles(dir()).find(x => x.name === n);
  assert.ok(byName("בקשה (גרסה 1).docx").bytes.equals(v[0]) && byName("בקשה.docx").bytes.equals(v[1]));
  // קובץ שכבר נושא את שם הגרסה הבאה (נוצר ידנית / הועלה בשם הזה): לא נדרס — הגרסה מקבלת את המספר הפנוי הבא
  const planted = Buffer.from("תפוס בידי מישהו"); dir().files.push({ id: "XP", name: "בקשה (גרסה 2).docx", mime: "x", bytes: planted, trashed: false, description: "" });
  assert.equal(w.req(w.dave, { b64: v[2].toString("base64") }).status, "versioned");
  assert.ok(byName("בקשה (גרסה 2).docx").bytes.equals(planted), "הקובץ התפוס לא נדרס"); assert.ok(byName("בקשה (גרסה 3).docx").bytes.equals(v[1])); assert.ok(byName("בקשה.docx").bytes.equals(v[2]));
  assert.equal(w.req(w.dave, { b64: v[0].toString("base64") }).status, "versioned", "חזרה לבייטים ישנים — ההשוואה רק לקובץ הנוכחי");
  assert.equal(dir().files.filter(x => x.trashed).length, 0, "שום דבר לא נשלח לפח"); assert.equal(env.driveCalls.by.setTrashed, undefined);
  assert.equal(liveFiles(dir()).length, 5, "כל הגרסאות קיימות: " + liveFiles(dir()).map(x => x.name).join(" | "));
  for (const x of liveFiles(dir())) if (x.name !== "בקשה (גרסה 2).docx") assert.equal(x.description, "sha256:" + sha(x.bytes), x.name);
  assert.deepEqual(JSON.parse(dir().description), { rid: w.rid, acct: "dave", n: 4, b: v[0].length + v[1].length + v[2].length + v[0].length, v: 4 }, "המונים מצטברים על כל גרסה שנכתבה; v = מספר הגרסה הגבוה ביותר שניתן (4: הגרסה התפוסה 2 דולגה)");
});

test("גיבוי מלא — קובץ קיים בלי גיבוב תקין: מושווה לפי הבייטים (זהה → 'same'); אחר / גיבוב שגוי → גרסה; קובץ שבפח אינו נחשב (גם כשההדמיה מחזירה פריטים שבפח)", () => {
  for (const showTrashed of [false, true]) {
    const w = bkWorld(), { env } = w; env.hooks.showTrashed = showTrashed;
    const bytes = Buffer.from("אותו תוכן"); assert.ok(w.req(w.dave, { b64: bytes.toString("base64") }).ok);
    const f = liveFiles(bkTree(env).reqs[0])[0]; f.description = "";                              // כתיבה שנקטעה אחרי יצירת הקובץ
    assert.equal(w.req(w.dave, { b64: bytes.toString("base64") }).status, "same", "בייטים זהים בלי גיבוב — אין כפילות");
    f.description = "sha256:" + "0".repeat(64);                                                   // גיבוב שאינו של הבייטים
    assert.equal(w.req(w.dave, { b64: bytes.toString("base64") }).status, "versioned");
    assert.equal(w.req(w.dave, { b64: b64("אחר לגמרי") }).status, "versioned");
    liveFiles(bkTree(env).reqs[0]).find(x => x.name === "בקשה.docx").description = "garbage";
    assert.equal(w.req(w.dave, { b64: b64("אחר לגמרי") }).status, "same", "גיבוב לא תקין ← בייטים זהים בפועל");
    // קובץ בשם הרגיל שבפח (למשל שנמחק ידנית): לא מושווה ולא משנים לו שם — נכתב קובץ חדש
    const dir = bkTree(env).reqs[0], plain = dir.files.find(x => x.name === "בקשה.docx"); plain.trashed = true;
    const before = dir.files.length, r = w.req(w.dave, { b64: b64("אחר לגמרי") });
    assert.equal(r.status, "created", "showTrashed=" + showTrashed); assert.equal(plain.name, "בקשה.docx", "הקובץ שבפח לא שונה"); assert.equal(dir.files.length, before + 1);
  }
});

test("גיבוי מלא — חטיפת rid (c): חשבון אחר שאינו מנהל — forbidden ולא נכתב דבר לתיקייה של הבעלים; גם עם who אחר; מנהל כן", () => {
  const w = bkWorld(), { env } = w;
  assert.ok(w.req(w.dave).ok);
  const snap = () => JSON.stringify(Object.values(env.folders).map(f => [f.id, f.name, f.parent, f.description, f.files.map(x => [x.name, x.description, x.trashed, x.bytes.toString("hex")])]));
  const before = snap();
  for (const tok of [w.eve, w.orgu]) {
    for (const over of [{}, { b64: b64("זדוני") }, { name: "אחר.png", b64: b64("זדוני") }, { who: "מישהו אחר" }, { who: "" }, { who: "דני כהן", name: "בקשה.docx", b64: b64("זדוני") }]) {
      const r = w.req(tok, over); assert.equal(r.error, "forbidden", JSON.stringify(over)); assert.equal(r.ok, false);
    }
  }
  assert.equal(snap(), before, "אפס שינוי בדרייב: אין תיקייה חדשה, אין קובץ, אין גרסה, אין מונה");
  // השכבה המתמדת (acct בתיאור התיקייה), בלי המטמון: אותו who ואותו יום → נמצאת תיקיית הבעלים ← forbidden
  env.advance(7 * 3600 * 1000); const eve = bkRelog(env, "eve");
  assert.equal(w.req(eve, { b64: b64("זדוני") }).error, "forbidden"); assert.equal(snap(), before);
  // הבעלים ממשיך כרגיל; מנהל רשאי (ולא משנה את הבעלות)
  assert.equal(w.req(bkRelog(env, "dave"), { b64: b64("תוכן שני") }).status, "versioned");
  const adm = w.req(w.admin, { name: "תמיכה.txt", b64: b64("הערת מנהל") }); assert.equal(adm.status, "created");
  assert.equal(JSON.parse(bkTree(env).reqs[0].description).acct, "dave"); assert.equal(bkTree(env).reqs.length, 1);
  assert.equal(w.req(eve, { name: "עוד.txt" }).error, "forbidden", "מנהל שכתב לא הופך את התיקייה לפתוחה לאחרים");
});

test("גיבוי מלא — חטיפת rid עם who שונה: בתוך חלון המטמון — forbidden בלי קריאת דרייב; אחריו — forbidden גם מהזיכרון המתמיד (Script Properties); רק בלי שום זיכרון נפתחת תיקייה נפרדת של התוקף, ותיקיית הבעלים לא נוגעת", () => {
  const w = bkWorld(), { env } = w;
  assert.ok(w.req(w.dave).ok); const mine = bkTree(env).reqs[0], filesBefore = mine.files.length, descBefore = mine.description;
  env.driveCalls.reset(); assert.equal(w.req(w.eve, { who: "שם אחר לגמרי" }).error, "forbidden"); assert.equal(bkTree(env).reqs.length, 1, "לא נוצרה תיקייה לתוקף");
  assert.equal(env.driveCalls.n, 0, "בתוך חלון המטמון הדחייה אינה עולה קריאת דרייב");
  env.advance(7 * 3600 * 1000); const eve = bkRelog(env, "eve");        // המטמון פג — הזיכרון ב-Script Properties עדיין מחזיק את rid ← תיקיית הבעלים
  assert.equal(w.req(eve, { who: "שם אחר לגמרי", b64: b64("של התוקף") }).error, "forbidden", "הזיכרון המתמיד סוגר את החלון שאחרי המטמון");
  assert.equal(bkTree(env).reqs.length, 1, "גם עכשיו לא נוצרה תיקייה לתוקף"); assert.equal(mine.files.length, filesBefore); assert.equal(mine.description, descBefore, "תיקיית הבעלים לא נגעה");
  // מגבלה מתועדת שנשארה: אם הרשומה נגרעה מהזיכרון (נגזמה, או נמחקו מאפייני הסקריפט) ושם התיקייה שונה — תיקייה נפרדת של התוקף, ובלי לגעת בתיקיית הבעלים
  bkForgetMemo(env, w.rid);
  const r = w.req(eve, { who: "שם אחר לגמרי", b64: b64("של התוקף") });
  assert.ok(r.ok, "בלי זיכרון הבדיקה המתמדת תלויה בשם התיקייה (who+תאריך)");
  assert.equal(mine.files.length, filesBefore); assert.equal(mine.description, descBefore, "תיקיית הבעלים לא נגעה");
  const t = bkTree(env); assert.equal(t.reqs.length, 2); assert.equal(JSON.parse(t.reqs.find(f => f.id !== mine.id).description).acct, "eve");
});

test("גיבוי מלא — בידוד מעץ הבקשות (a): requestFolder_ דוחה כל תיקייה בעץ הגיבוי, וכל פעולת בקשה (גם מנהל) מחזירה bad_folder; היומן ו'הבקשות שלי' לא משתנים", () => {
  const w = bkWorld(), { env } = w, rq = id => env.sandbox.requestFolder_(id);
  // ביקורת חיובית: תיקייה עמוק בתוך ROOT כן מתקבלת — כך הבדיקה למטה אינה ריקה
  env.folders.C1 = { id: "C1", name: "הארגון", parent: "ROOT", files: [] }; env.folders.C2 = { id: "C2", name: "בקשה", parent: "C1", files: [] };
  assert.ok(rq("C2") && !rq("ROOT"), "בקרה: תיקיית בקשה בעומק 2 תקפה");
  const real = savedRequest(env, w.admin, "בקשה אמיתית — 01.01.2027"); const logBefore = JSON.stringify(logOf(env)), mineBefore = JSON.stringify(env.call({ action: "myRequests", token: w.admin }));
  assert.ok(w.req(w.dave).ok); assert.ok(w.req(w.dave, { name: "מפה.png", b64: b64("png") }).ok);
  const t = bkTree(env), ids = [t.roots[0].id, t.regs[0].id, t.reqs[0].id, "MYDRIVE"];
  for (const id of ids) assert.equal(rq(id), null, "requestFolder_(" + env.folders[id].name + ")");
  const zip = "UEsD" + Buffer.from("zzzzzzzz").toString("base64");
  for (const id of ids) for (const tok of [w.admin, w.dave]) {
    for (const body of [{ action: "saveFile", name: "a.docx", b64: "QUJD" }, { action: "saveEnd", ready: true, decl: DECL }, { action: "sendRequest", expectMode: "test", subject: "s", body: "b", target: "self" }, { action: "getRequest" }, { action: "saveRecheck", b64: zip }]) {
      const r = env.call({ ...body, token: tok, folderId: id }); assert.ok(r.error === "bad_folder" || (body.action === "saveRecheck" && r.error === "recheck_off"), body.action + " " + env.folders[id].name + " " + JSON.stringify(r));
    }
    if (tok === w.admin) assert.equal(env.call({ action: "saveRecheck", token: tok, folderId: id, b64: zip }).error, "bad_folder");
  }
  assert.equal(JSON.stringify(logOf(env)), logBefore, "יומן הבקשות לא נגע"); assert.equal(JSON.stringify(env.call({ action: "myRequests", token: w.admin })), mineBefore);
  assert.equal(env.call({ action: "listRequests", token: w.admin }).requests.length, 1);
  // שליחת הבקשה האמיתית מצרפת רק את קבצי הבקשה — לא אף קובץ מהגיבוי (גם לא קובץ בשם זהה)
  assert.ok(w.req(w.admin, { name: "בקשה.docx", b64: b64("גיבוי של בקשה") }).ok);
  const sent = sendTo(env, w.admin, real.folderId, { target: "self" }); assert.ok(sent.ok, JSON.stringify(sent));
  const mail = env.mails[env.mails.length - 1]; assert.deepEqual([...mail.attachments.map(b => b.name)].sort(), STD_FILES.map(f => f[0]).filter(n => !n.endsWith(".json")).sort());
  for (const b of mail.attachments) assert.ok(!b.bytes.toString().includes("גיבוי של בקשה"));
  // אותו rid ב-saveBegin: תיקיית בקשה נפרדת לגמרי, בלי קשר לגיבוי
  const sb = env.call({ action: "saveBegin", token: w.dave, folderName: "אחרי גיבוי — 01.01.2027", rid: w.rid }); assert.ok(sb.ok); assert.ok(!ids.includes(sb.folderId));
  assert.equal(liveFiles(t.reqs[0]).length, 3, "saveBegin לא נגע בגיבוי (ולא ניקה אותו)");
});

test("גיבוי מלא — אין פעולה שמפרטת/קוראת/מוחקת את הגיבוי; שדות folderId/delete/list בבקשה מתעלמים; backupFile רצה רק תחת נעילת doPost", () => {
  const w = bkWorld(), { env } = w;
  assert.deepEqual(Object.keys(vm.runInContext("ACTIONS", env.sandbox)).filter(k => /backup|gibui|archive/i.test(k)), ["backupFile"]);
  for (const a of ["listBackup", "getBackup", "deleteBackup", "backupList", "backupGet", "backupDelete", "listBackups", "backup"]) assert.equal(env.call({ action: a, token: w.admin }).error, "bad_action", a);
  assert.ok(w.req(w.dave).ok); const t = bkTree(env), other = env.folders.ROOT;
  const r = w.req(w.dave, { name: "ב.docx", b64: b64("ב"), folderId: other.id, delete: true, list: true, parent: "ROOT", folder: "ROOT", acct: "eve", trash: true });
  assert.deepEqual(Object.keys(r).sort(), ["folder", "name", "ok", "status"]); assert.equal(t.reqs.length, 1); assert.equal(liveFiles(other).filter(x => x.name === "ב.docx").length, 0);
  env.fail.lockBusy = true; const n = env.driveCalls.n; const busy = w.req(w.dave, { name: "ג.docx" }); assert.equal(busy.error, "busy"); assert.equal(env.driveCalls.n, n, "בלי נעילה אין עבודה");
});

test("גיבוי מלא — מטיס (גם ארגוני) לעולם לא מקבל מזהה/קישור דרייב, בשום תשובה — הצלחה, same, גרסה, ושגיאות; מנהל מקבל url בלבד", () => {
  const w = bkWorld(), { env } = w;
  setCfg(env, "BACKUP_MAX_FILES", 4);
  const resp = [];
  for (const tok of [w.dave, w.orgu]) {
    const rid = newRid(), q = over => resp.push(w.req(tok, { rid, ...over }));
    q({}); q({}); q({ b64: b64("שונה") }); q({ name: "ב.png" }); q({ name: "ג.png" }); q({ name: "ד.png" });          // created, same, versioned, created, created, backup_full (4 קבצים כולל גרסאות)
    q({ day: "1999-01-01" }); q({ rid: "bad" }); q({ name: "x.exe" }); q({ b64: "" });
    resp.push(w.req(tok === w.dave ? w.eve : w.dave, { rid }));                                              // forbidden
  }
  env.fail.drive = true; resp.push(w.req(w.dave, { rid: newRid() })); env.fail.drive = false;
  const errs = new Set(resp.map(r => r.error || r.status)); for (const e of ["created", "same", "versioned", "backup_full", "bad_day", "bad_rid", "bad_file", "forbidden", "backup_failed"]) assert.ok(errs.has(e), "נבדקה תשובה: " + e + " — " + [...errs]);
  const ids = [...Object.keys(env.folders), ...bkAllFiles(env).map(x => x.file.id)];
  for (const r of resp) {
    const j = JSON.stringify(r); assert.ok(!/drive|https?:|"url"|folderId|fileId|MYDRIVE/i.test(j), j);
    for (const id of ids) assert.ok(!new RegExp('"' + id + '"|[^A-Za-z0-9]' + id + '[^A-Za-z0-9]').test(j), "מזהה " + id + " ב-" + j);
    if (r.ok) assert.deepEqual(Object.keys(r).sort(), ["folder", "name", "ok", "status"]);
  }
  const adm = w.req(w.admin, { rid: newRid(), name: "מנהל.docx" }); assert.ok(adm.ok && /^https:\/\/drive\/F\d+$/.test(adm.url), JSON.stringify(adm));
  const admRid = JSON.parse(Object.values(env.folders).find(f => "https://drive/" + f.id === adm.url).description).rid, same = w.req(w.admin, { rid: admRid, name: "מנהל.docx" });
  assert.equal(same.status, "same"); assert.equal(same.url, adm.url, "גם 'same' מחזיר url למנהל");
});

test("גיבוי מלא — כשל דרייב/מכסה בכל שלב (g): {ok:false} נקי בעברית, בלי הודעת החריגה הגולמית (נרשמת ביומן ההרצה), ללא חריגה מ-doPost; ניסיון חוזר מצליח בלי כפילות", () => {
  const SECRET = "SECRET-1AbC-internal-id-xyz";
  for (const [op, nth] of [["getFolderById", 1], ["getRootFolder", 1], ["getFoldersByName", 1], ["getFoldersByName", 3], ["createFolder", 1], ["createFolder", 3], ["setDescription", 1], ["getFilesByName", 1], ["createFile", 1], ["setDescription", 2]]) {
    for (const [msg, code] of [[SECRET, "backup_failed"], ["Service invoked too many times for one day: drive. " + SECRET, "backup_quota"]]) {
      const w = bkWorld(), { env } = w; bkFailOn(env, op, msg, nth);
      const r = w.req(w.dave, { b64: b64("תוכן") });
      if (op === "getFilesByName") { assert.ok(r.ok, "ביצירה ראשונה אין getFilesByName"); continue; }
      assert.equal(r.ok, false, op + nth); assert.equal(r.error, code, op + nth + " " + JSON.stringify(r)); assert.match(r.message, /[\u0590-\u05ff]/); assert.ok(!JSON.stringify(r).includes(SECRET) && !JSON.stringify(r).includes("drive."), "אין דליפת הודעה: " + JSON.stringify(r));
      assert.ok(env.logs.some(l => l.includes(SECRET)), "ההודעה נרשמה ביומן ההרצה"); env.hooks.onDrive = null;
      const again = w.req(w.dave, { b64: b64("תוכן") }), hashless = op === "setDescription" && nth === 2;      // כשל בכתיבת הגיבוב: הקובץ כבר נוצר, והניסיון החוזר מזהה אותו לפי הבייטים
      assert.ok(again.ok && again.status === (hashless ? "same" : "created"), op + nth + " retry " + JSON.stringify(again));
      assert.equal(bkAllFiles(env).filter(x => x.file.name === "בקשה.docx").length, 1, op + nth + ": קובץ אחד בלבד");
      const t = bkTree(env); assert.equal(t.roots.length, 1); assert.equal(t.regs.length, 1);
    }
  }
  const w = bkWorld(), { env } = w; env.fail.drive = true;
  const r = w.req(w.dave); assert.equal(r.error, "backup_failed"); assert.ok(!JSON.stringify(r).includes("drive down")); env.fail.drive = false;
  assert.ok(env.logs.some(l => l.includes("drive down")));
  assert.ok(w.req(w.dave).ok);
});

test("גיבוי מלא — חריגה שאינה מהדרייב (המטמון נופל בבדיקת הבעלות) ← backup_failed נקי, לא חריגה גולמית מ-doPost; אחרי שהמטמון חוזר הכול עובד", () => {
  const SECRET = "SECRET-cache-internal-qrs", w = bkWorld(), { env } = w, real = env.sandbox.CacheService;
  env.sandbox.CacheService = { getScriptCache: () => { const c = real.getScriptCache(); return { get: k => { if (String(k).startsWith("bko:")) throw new Error(SECRET); return c.get(k); }, put: (k, v, s) => c.put(k, v, s), remove: k => c.remove(k) }; } };
  const r = w.req(w.dave); assert.equal(r.ok, false); assert.equal(r.error, "backup_failed"); assert.ok(!JSON.stringify(r).includes(SECRET), JSON.stringify(r)); assert.ok(env.logs.some(l => l.includes(SECRET)), "ההודעה נרשמה ביומן ההרצה");
  assert.equal(bkAllFiles(env).length, 0, "שום דבר לא נכתב"); env.sandbox.CacheService = real;
  assert.equal(w.req(w.dave).status, "created");
});

test("גיבוי מלא — כשל בשלבי הכתיבה של קובץ קיים: שינוי שם שנכשל לא מאבד דבר; יצירה שנכשלה אחרי שינוי שם משאירה הכול קיים; כשל בעדכון המונים לא מכשיל (הקובץ נשמר)", () => {
  const SECRET = "SECRET-rename-xyz", v1 = Buffer.from("גרסה 1"), v2 = Buffer.from("גרסה 2");
  { const w = bkWorld(), { env } = w; assert.ok(w.req(w.dave, { b64: v1.toString("base64") }).ok); bkFailOn(env, "setFileName", SECRET);
    const r = w.req(w.dave, { b64: v2.toString("base64") }); assert.equal(r.error, "backup_failed"); assert.ok(!JSON.stringify(r).includes(SECRET));
    const f = liveFiles(bkTree(env).reqs[0]); assert.deepEqual(f.map(x => x.name), ["בקשה.docx"]); assert.ok(f[0].bytes.equals(v1), "הקובץ המקורי שלם בשמו");
    env.hooks.onDrive = null; assert.equal(w.req(w.dave, { b64: v2.toString("base64") }).status, "versioned"); }
  { const w = bkWorld(), { env } = w; assert.ok(w.req(w.dave, { b64: v1.toString("base64") }).ok); bkFailOn(env, "createFile", SECRET);
    assert.equal(w.req(w.dave, { b64: v2.toString("base64") }).error, "backup_failed");
    const f = liveFiles(bkTree(env).reqs[0]); assert.deepEqual(f.map(x => x.name), ["בקשה (גרסה 1).docx"]); assert.ok(f[0].bytes.equals(v1), "התוכן הישן נשמר בשם גרסה — לא אבד");
    env.hooks.onDrive = null; assert.equal(w.req(w.dave, { b64: v2.toString("base64") }).status, "created");
    assert.equal(liveFiles(bkTree(env).reqs[0]).length, 2); }
  { const w = bkWorld(), { env } = w; bkFailOn(env, "setDescription", SECRET, 3);      // 1 = תיאור התיקייה, 2 = גיבוב הקובץ, 3 = המונים
    const r = w.req(w.dave); assert.deepEqual(r.status, "created"); assert.ok(env.logs.some(l => l.includes(SECRET)));
    env.hooks.onDrive = null; assert.equal(w.req(w.dave).status, "same", "הקובץ נשמר עם גיבוב; ניסיון חוזר לא יוצר כפילות"); assert.equal(liveFiles(bkTree(env).reqs[0]).length, 1); }
  { const w = bkWorld(), { env } = w; bkFailOn(env, "setDescription", SECRET, 2);      // הגיבוב של הקובץ לא נכתב
    assert.equal(w.req(w.dave).error, "backup_failed"); env.hooks.onDrive = null;
    assert.equal(w.req(w.dave).status, "same", "הקובץ שנוצר בלי גיבוב מזוהה לפי הבייטים — אין כפילות"); assert.equal(liveFiles(bkTree(env).reqs[0]).length, 1); }
});

test("גיבוי מלא — תקרות תיקייה: BACKUP_MAX_FILES (כולל גרסאות) ו-BACKUP_MAX_BYTES → backup_full; 'same' עדיין מותר; מנהל לא פטור; בקשה אחרת לא מושפעת", () => {
  const w = bkWorld(), { env } = w; setCfg(env, "BACKUP_MAX_FILES", 3);
  for (const n of ["a", "b", "c"]) assert.equal(w.req(w.dave, { name: n + ".txt", b64: b64(n) }).status, "created");
  for (const [tok, over] of [[w.dave, { name: "d.txt" }], [w.dave, { name: "a.txt", b64: b64("שונה") }], [w.admin, { name: "e.txt" }]]) { const r = w.req(tok, over); assert.equal(r.error, "backup_full", JSON.stringify(over)); assert.match(r.message, /[\u0590-\u05ff]/); }
  assert.equal(w.req(w.dave, { name: "a.txt", b64: b64("a") }).status, "same"); assert.equal(liveFiles(bkTree(env).reqs[0]).length, 3);
  assert.equal(w.req(w.dave, { rid: newRid(), name: "z.txt" }).status, "created", "בקשה אחרת — תיקייה אחרת");
  const x = bkWorld(); setCfg(x.env, "BACKUP_MAX_BYTES", 100);
  assert.ok(x.req(x.dave, { name: "a.txt", b64: Buffer.alloc(60, 1).toString("base64") }).ok);
  assert.equal(x.req(x.dave, { name: "b.txt", b64: Buffer.alloc(50, 2).toString("base64") }).error, "backup_full", "60+50>100");
  assert.ok(x.req(x.dave, { name: "b.txt", b64: Buffer.alloc(40, 2).toString("base64") }).ok, "60+40=100 מותר");
  assert.equal(x.req(x.dave, { name: "c.txt", b64: Buffer.alloc(1, 3).toString("base64") }).error, "backup_full"); assert.equal(x.req(x.admin, { name: "c.txt", b64: Buffer.alloc(1, 3).toString("base64") }).error, "backup_full");
  assert.equal(x.req(x.dave, { name: "a.txt", b64: Buffer.alloc(60, 1).toString("base64") }).status, "same");
  const y = bkWorld(); setCfg(y.env, "BACKUP_MAX_BYTES", 10); assert.equal(y.req(y.dave, { b64: Buffer.alloc(11, 1).toString("base64") }).error, "backup_full", "קובץ בודד מעל התקרה — גם בתיקייה חדשה");
  assert.equal(bkTree(y.env).reqs.length, 0, "לא נוצרת תיקייה ריקה");
});

test("גיבוי מלא — קצב פתיחת תיקיות (BACKUP_MAX_NEW_FOLDERS_PER_HOUR) לכל משתמש בנפרד; כתיבה לתיקייה קיימת לא נספרת; מנהל פטור; נפרד מ-saveBegin; מתאפס אחרי שעה", () => {
  const w = bkWorld(), { env } = w; setCfg(env, "BACKUP_MAX_NEW_FOLDERS_PER_HOUR", 2);
  const [r1, r2, r3] = [newRid(), newRid(), newRid()];
  assert.ok(w.req(w.dave, { rid: r1 }).ok); assert.ok(w.req(w.dave, { rid: r2 }).ok);
  const lim = w.req(w.dave, { rid: r3 }); assert.equal(lim.error, "rate"); assert.equal(lim.kind, "backup"); assert.equal(lim.scope, "user"); assert.match(lim.message, /[\u0590-\u05ff]/);
  assert.equal(bkTree(env).reqs.length, 2, "לא נוצרה תיקייה מעבר לתקרה");
  assert.equal(w.req(w.dave, { rid: r1, name: "עוד.png" }).status, "created", "תיקייה קיימת — אינה נספרת"); assert.equal(w.req(w.dave, { rid: r1 }).status, "same");
  assert.ok(w.req(w.eve, { rid: newRid() }).ok, "מטיס אחר לא מושפע"); for (let i = 0; i < 5; i++) assert.ok(w.req(w.admin, { rid: newRid() }).ok, "מנהל פטור");
  env.advance(3601 * 1000); assert.ok(w.req(w.dave, { rid: r3 }).ok, "מתאפס אחרי שעה");
  // נפרד מתקרת saveBegin בשני הכיוונים
  const z = bkWorld(); setCfg(z.env, "MAX_NEW_FOLDERS_PER_HOUR", 1);
  assert.ok(z.env.call({ action: "saveBegin", token: z.dave, folderName: "א — 01.01.2027", rid: newRid() }).ok); assert.equal(z.env.call({ action: "saveBegin", token: z.dave, folderName: "ב — 01.01.2027", rid: newRid() }).error, "rate");
  assert.ok(z.req(z.dave, { rid: newRid() }).ok && z.req(z.dave, { rid: newRid() }).ok, "גיבוי לא נחסם בתקרת saveBegin");
  const y = bkWorld(); setCfg(y.env, "BACKUP_MAX_NEW_FOLDERS_PER_HOUR", 1); assert.ok(y.req(y.dave, { rid: newRid() }).ok); assert.equal(y.req(y.dave, { rid: newRid() }).error, "rate");
  assert.ok(y.env.call({ action: "saveBegin", token: y.dave, folderName: "א — 01.01.2027", rid: newRid() }).ok, "saveBegin לא נחסם בתקרת הגיבוי");
});

test("גיבוי מלא — תקציב נפח אישי (שעתי ויומי): נספרים רק בייטים שנכתבו; 'same' לא נחסם; מנהל פטור; נפרד מתקציב saveFile בשני הכיוונים; מתאפס", () => {
  const w = bkWorld(), { env } = w, uh = sha("dave").slice(0, 16), blob = (n, c) => Buffer.alloc(n, c).toString("base64");
  setCfg(env, "BACKUP_MAX_BYTES_PER_HOUR", 100);
  assert.ok(w.req(w.dave, { name: "a.txt", b64: blob(60, 1) }).ok);
  const lim = w.req(w.dave, { name: "b.txt", b64: blob(50, 2) }); assert.equal(lim.error, "rate"); assert.equal(lim.kind, "backup"); assert.equal(lim.scope, "user"); assert.match(lim.message, /שעתית/);
  assert.equal(w.req(w.dave, { name: "a.txt", b64: blob(60, 1) }).status, "same", "אין כתיבה — אין חסימה"); assert.equal(JSON.parse(env.props["BK:" + uh]).b, 60, "נספר רק מה שנכתב");
  assert.equal(w.req(w.dave, { rid: newRid(), name: "c.txt", b64: blob(50, 3) }).error, "rate"); assert.equal(bkTree(env).reqs.length, 1, "בקשה שנחסמה בתקציב לא יוצרת תיקייה");
  assert.ok(w.req(w.eve, { name: "a.txt", b64: blob(60, 1), rid: newRid() }).ok, "מטיס אחר לא מושפע"); assert.ok(w.req(w.admin, { name: "big.txt", b64: blob(500, 4), rid: newRid() }).ok, "מנהל פטור");
  assert.ok(!Object.keys(env.props).some(k => k === "BK:" + sha("itzik").slice(0, 16)), "למנהל אין רישום תקציב");
  // נפרד מתקציב השמירה בבקשה: מיצוי אחד לא חוסם את השני (בשני הכיוונים)
  assert.equal(env.props["B:" + uh], undefined, "הגיבוי לא נרשם בתקציב ההעלאה הקיים");
  setCfg(env, "MAX_UPLOAD_BYTES_PER_HOUR", 10); const sb = savedRequestLoose(env, w.dave); assert.equal(sb.file.error, "rate", "תקציב השמירה מוצה"); assert.ok(w.req(w.dave, { rid: newRid(), name: "d.txt", b64: blob(30, 5) }).ok, "גיבוי לא נחסם בתקציב השמירה");
  const v = bkWorld(); setCfg(v.env, "BACKUP_MAX_BYTES_PER_HOUR", 10); assert.ok(v.req(v.dave, { b64: blob(10, 1) }).ok); assert.equal(v.req(v.dave, { name: "z.txt", b64: blob(10, 2) }).error, "rate");
  assert.ok(savedRequestLoose(v.env, v.dave).file.ok, "שמירה בבקשה לא נחסמת בתקציב הגיבוי");
  env.advance(3601 * 1000); const dave2 = bkRelog(env, "dave"); assert.ok(w.req(dave2, { name: "b.txt", b64: blob(50, 2) }).ok, "תקציב שעתי מתאפס אחרי שעה");
  // תקציב יומי (שעון ישראל)
  const d = bkWorld(); setCfg(d.env, "BACKUP_MAX_BYTES_PER_DAY", 100); bkMidday(d.env); d.dave = bkRelog(d.env, "dave");      // צהריים: "שעה אחרת" לא חוצה חצות בישראל, גם כשהבדיקה רצה אחרי 23:00
  assert.ok(d.req(d.dave, { name: "a.txt", b64: blob(60, 1) }).ok);
  assert.match(d.req(d.dave, { name: "b.txt", b64: blob(50, 2) }).message, /יומית/); d.env.advance(3601 * 1000); assert.equal(d.req(bkRelog(d.env, "dave"), { name: "b.txt", b64: blob(50, 2) }).error, "rate", "שעה אחרת — עדיין אותו יום");
  d.env.advance(25 * 3600 * 1000); assert.ok(d.req(bkRelog(d.env, "dave"), { day: ilDay(d.env), rid: newRid(), name: "b.txt", b64: blob(50, 2) }).ok, "יום חדש");
});
// שמירה מלאה (saveBegin + saveFile) בלי הנחות על הצלחה: מחזיר את תשובת ה-saveFile האחרונה — לבדיקת תקציב ההעלאה הקיים
function savedRequestLoose(env, token) { const b = env.call({ action: "saveBegin", token, folderName: "קיימת — 01.01.2027", rid: newRid() }); return { begin: b, file: env.call({ action: "saveFile", token, folderId: b.folderId, name: "בקשה.docx", mime: "x", b64: Buffer.alloc(30, 7).toString("base64") }) }; }

test("גיבוי מלא — מחיקת משתמש מנקה את מוני הגיבוי (שעתי, יומי, תיקיות חדשות): מי שנרשם אחריו באותו שם מתחיל נקי", () => {
  const w = bkWorld(), { env } = w, blob = (n, c) => Buffer.alloc(n, c).toString("base64");
  setCfg(env, "BACKUP_MAX_BYTES_PER_HOUR", 50); setCfg(env, "BACKUP_MAX_NEW_FOLDERS_PER_HOUR", 1);
  assert.ok(w.req(w.dave, { name: "a.txt", b64: blob(50, 1) }).ok); assert.equal(w.req(w.dave, { rid: newRid(), name: "b.txt" }).error, "rate");
  assert.equal(w.req(w.dave, { name: "c.txt", b64: blob(10, 3) }).error, "rate");
  const uh = sha("dave").slice(0, 16); assert.ok(env.props["BK:" + uh], "יש מונה יומי");
  assert.ok(env.call({ action: "deleteUser", token: w.admin, target: "dave" }).ok); assert.equal(env.props["BK:" + uh], undefined, "המונה היומי נמחק");
  assert.ok(env.call({ action: "addUser", token: w.admin, newUser: "dave", newPass: BK_PASS, org: false }).ok);
  const dave = bkRelog(env, "dave"), rid = newRid();
  assert.ok(w.req(dave, { rid, name: "a.txt", b64: blob(50, 1) }).ok, "תקציב נקי"); assert.ok(env.props["BK:" + uh], "ונרשם מחדש");
});

test("גיבוי מלא — התנגשות שמות: אותו who ויום ← 'שם', 'שם (2)', 'שם (3)'; כל בקשה מוצאת את התיקייה שלה לפי ה-rid; מטיס לא רואה סיומת (2); מנהל כן; עד BACKUP_MAX_CANDIDATES", () => {
  const w = bkWorld(), { env } = w, [rA, rB, rC] = [newRid(), newRid(), newRid()], base = bkName("דני כהן", w.day);
  const a = w.req(w.dave, { rid: rA }), b = w.req(w.eve, { rid: rB }), c = w.req(w.dave, { rid: rC });
  for (const r of [a, b, c]) assert.equal(r.folder, base, "המטיס לא מקבל את הסיומת (2) — היא הייתה מגלה בקשה של מישהו אחר");
  const t = bkTree(env); assert.deepEqual(t.reqs.map(f => f.name).sort(), [base, base + " (2)", base + " (3)"].sort());
  const rid = f => JSON.parse(f.description).rid, nameOf = id => t.reqs.find(f => rid(f) === id).name;
  assert.equal(nameOf(rA), base); assert.equal(nameOf(rB), base + " (2)"); assert.equal(nameOf(rC), base + " (3)");
  for (const x of [rA, rB, rC]) bkForgetMemo(env, x);      // בלי זיכרון: החיפוש לפי שם (ולפי ה-rid שבתיאור) הוא שמוצא את התיקייה
  assert.equal(w.req(w.eve, { rid: rB, name: "נוסף.png" }).status, "created"); assert.equal(w.req(w.dave, { rid: rA, name: "נוסף.png" }).status, "created");
  assert.deepEqual(liveFiles(t.reqs.find(f => rid(f) === rB)).map(x => x.name).sort(), ["בקשה.docx", "נוסף.png"]); assert.equal(t.reqs.length, 3, "אין תיקיות מיותרות");
  const adm = w.req(w.admin, { rid: rB, name: "נוסף.png" }); assert.equal(adm.status, "same"); assert.equal(adm.folder, base + " (2)", "מנהל רואה את השם האמיתי"); assert.equal(adm.url, "https://drive/" + t.reqs.find(f => rid(f) === rB).id);
  setCfg(env, "BACKUP_MAX_CANDIDATES", 3);
  // כל שלושת המועמדים תפוסים: הבקשה הבאה מקבלת שם שנגזר מה-rid שלה ("base [8 תווים]") — מי שממלא את השמות לא חוסם מטיס אחר באותו שם ותאריך
  const rO = newRid(), ovr = w.req(w.eve, { rid: rO }); assert.equal(ovr.status, "created", JSON.stringify(ovr)); assert.equal(ovr.folder, base, "גם כאן המטיס לא רואה את הסיומת");
  const ovrName = base + " [" + rO.slice(0, 8) + "]", t2 = bkTree(env); assert.equal(t2.reqs.length, 4); assert.ok(t2.reqs.some(f => f.name === ovrName && JSON.parse(f.description).rid === rO), "שם הגלישה נגזר מה-rid");
  assert.equal(w.req(w.eve, { rid: rO, name: "גלישה.txt" }).status, "created"); assert.equal(w.req(w.eve, { rid: rO }).status, "same"); assert.equal(bkTree(env).reqs.length, 4, "הבקשה שגלשה נמצאת שוב לפי שמה ואינה נוצרת מחדש");
  assert.equal(w.req(w.dave, { rid: rO, name: "חטיפה.txt" }).error, "forbidden", "חטיפת rid גם בתיקיית הגלישה");
  // רק rid שחולק את אותם 8 תווים ראשונים (וכבר ידוע לתוקף) מוצא את השם תפוס בתיקיית בקשה אחרת: backup_full, בלי תיקייה חדשה
  const clash = w.req(w.dave, { rid: rO.slice(0, 8) + newRid().slice(8) }); assert.equal(clash.error, "backup_full"); assert.equal(bkTree(env).reqs.length, 4, "לא נוצרה תיקייה בשם ריק או נוסף");
  assert.equal(w.req(w.dave, { rid: rC, name: "עוד.txt" }).status, "created", "בקשה שכבר קיימת עדיין נמצאת");
  // אותה בקשה, יום אחר: ה-rid הוא זהות הבקשה — כשהיא זכורה הקובץ נכנס לאותה תיקייה (ושמה לא משתנה), ולא נפתחת תיקייה
  const othDay = w.req(w.dave, { rid: rA, day: ilDay(env, -1), name: "יום אחר.txt" }); assert.equal(othDay.status, "created"); assert.equal(othDay.folder, base, "השם שהמטיס מקבל הוא שם התיקייה האמיתית, לא התאריך החדש"); assert.equal(bkTree(env).reqs.length, 4);
  assert.equal(liveFiles(t.reqs.find(f => rid(f) === rA)).length, 3, "הקובץ נכנס לתיקיית הבקשה");
  // בלי זיכרון (חיפוש לפי שם) השם נגזר מהיום ← תיקייה אחרת, ולא נוגעים בקיימת
  bkForgetMemo(env, rA); const othDay2 = w.req(w.dave, { rid: rA, day: ilDay(env, -1), name: "יום אחר 2.txt" }); assert.equal(othDay2.status, "created"); assert.equal(othDay2.folder, bkName("דני כהן", ilDay(env, -1))); assert.equal(bkTree(env).reqs.length, 5);
  assert.equal(liveFiles(t.reqs.find(f => rid(f) === rA)).length, 3, "התיקייה של היום המקורי לא נגעה");
});

test("גיבוי מלא — בניית העץ אידמפוטנטית (h): קריאות חוזרות ובקשות שונות ← עץ אחד; עץ קיים ידנית נעשה בו שימוש; תיקיות שבפח מדולגות (גם כשההדמיה מחזירה אותן); כשל באמצע לא יוצר כפילות", () => {
  for (const showTrashed of [false, true]) {
    const w = bkWorld(), { env } = w; env.hooks.showTrashed = showTrashed;
    for (let i = 0; i < 4; i++) assert.ok(w.req(i % 2 ? w.dave : w.eve, { rid: newRid() }).ok);
    assert.ok(w.req(w.dave, { rid: w.rid }).ok); assert.ok(w.req(w.dave, { rid: w.rid, name: "ב.txt" }).ok);
    const t = bkTree(env); assert.equal(t.roots.length, 1, "תיקיית גיבוי אחת"); assert.equal(t.regs.length, 1, "רישום אחד");
    env.folders[t.roots[0].id].trashed = true;                                      // המנהל זרק את התיקייה לפח
    const r = w.req(w.dave, { rid: newRid() }); assert.ok(r.ok, JSON.stringify(r));
    const live = bkTree(env); assert.equal(live.roots.length, 1, "נוצרה תיקייה חדשה במקום זו שבפח"); assert.notEqual(live.roots[0].id, t.roots[0].id);
    assert.equal(live.reqs.length, 1, "הכתיבה הלכה לעץ החדש, לא לזה שבפח");
    // תיקיית בקשה שהמנהל זרק לפח: לא כותבים אליה אלא פותחים חדשה (גם כשההדמיה מחזירה אותה בחיפוש לפי שם)
    const reqF = live.reqs[0], rid1 = JSON.parse(reqF.description).rid; reqF.trashed = true;
    const nr = w.req(w.dave, { rid: rid1, name: "אחרי פח.txt" }); assert.equal(nr.status, "created", "showTrashed=" + showTrashed);
    assert.equal(liveFiles(reqF).filter(x => x.name === "אחרי פח.txt").length, 0, "לא נכתב לתיקייה שבפח");
    assert.equal(bkTree(env).reqs.length, 1); assert.notEqual(bkTree(env).reqs[0].id, reqF.id); assert.equal(JSON.parse(bkTree(env).reqs[0].description).rid, rid1);
  }
  // עץ שהמנהל יצר ידנית (באותם שמות) — בשימוש, בלי עץ מקביל
  const m = bkWorld(), { env } = m; env.sandbox.DriveApp.getRootFolder();
  env.folders.G1 = { id: "G1", name: BK_ROOT, parent: "MYDRIVE", files: [], description: "" }; env.folders.G2 = { id: "G2", name: BK_REG, parent: "G1", files: [], description: "" };
  assert.ok(m.req(m.dave).ok); assert.equal(bkTree(env).reqs[0].parent, "G2"); assert.equal(Object.values(env.folders).filter(f => f.name === BK_ROOT).length, 1);
  // כשל ביצירת הרישום (אחרי יצירת תיקיית הגיבוי) והמשך — עץ אחד
  const k = bkWorld(); bkFailOn(k.env, "createFolder", "boom", 2); assert.equal(k.req(k.dave).error, "backup_failed"); k.env.hooks.onDrive = null;
  assert.ok(k.req(k.dave).ok); assert.equal(bkTree(k.env).roots.length, 1); assert.equal(bkTree(k.env).regs.length, 1);
  // שני עצים בשמות שונים לא מתערבבים: שינוי שם ההגדרה יוצר עץ נפרד
  setCfg(k.env, "BACKUP_FOLDER_NAME", "גיבוי אחר"); assert.ok(k.req(k.dave, { rid: newRid() }).ok); assert.equal(Object.values(k.env.folders).filter(f => f.name === "גיבוי אחר").length, 1);
});

test("גיבוי מלא — ביצועים (i): מספר קריאות הדרייב לא תלוי בגודל הרישום או בכמות הקבצים בתיקייה; אין סריקה (getFiles/getSize); בקשה זכורה אינה מחפשת לפי שם כלל", () => {
  const calls = (fn) => { const w = fn.w; w.env.driveCalls.reset(); const r = fn(); return { r, n: w.env.driveCalls.n, by: { ...w.env.driveCalls.by } }; };
  const run = (size, files) => {
    const w = bkWorld(), { env } = w; assert.ok(w.req(w.dave, { rid: newRid(), who: "בסיס", name: "ראשון.txt" }).ok);
    const reg = bkTree(env).regs[0];
    for (let i = 0; i < size; i++) env.folders["Z" + i] = { id: "Z" + i, name: "מישהו " + i + " — 01.01.2027", parent: reg.id, files: [], description: JSON.stringify({ rid: "f".repeat(20) + i, acct: "x", n: 0, b: 0 }) };
    const mine = bkTree(env).reqs.find(f => f.name.startsWith("בסיס")); for (let i = 0; i < files; i++) mine.files.push({ id: "Y" + i, name: "ישן " + i + ".txt", mime: "x", bytes: Buffer.from("x" + i), trashed: false, description: "" });
    const meta = JSON.parse(mine.description); meta.n += files; mine.description = JSON.stringify(meta);
    const rid = JSON.parse(mine.description).rid;
    const f = () => w.req(w.dave, { rid, who: "בסיס", name: "חדש.txt", b64: b64("חדש") }); f.w = w;
    const newReq = () => w.req(w.dave, { rid: newRid(), who: "אחר לגמרי", name: "חדש.txt" }); newReq.w = w;
    return { existing: calls(f), fresh: calls(newReq) };
  };
  const small = run(2, 2), big = run(600, 250);
  assert.equal(small.existing.r.status, "created"); assert.equal(big.existing.r.status, "created"); assert.equal(big.fresh.r.status, "created");
  assert.equal(big.existing.n, small.existing.n, "קבצים/תיקיות רבים לא מוסיפים קריאות: " + JSON.stringify([small.existing.by, big.existing.by]));
  assert.equal(big.fresh.n, small.fresh.n);
  assert.ok(big.existing.n <= 7, "קריאות לכתיבת קובץ בתיקייה קיימת (זכורה): " + big.existing.n); assert.ok(big.fresh.n <= 10, "וליצירת בקשה חדשה: " + big.fresh.n);
  assert.equal(big.existing.by.getFoldersByName, undefined, "בקשה זכורה: אפס חיפושי שם"); assert.equal(big.existing.by.getRootFolder, undefined);
  for (const op of ["getFiles", "getSize", "getBlob"]) assert.equal(big.existing.by[op], undefined, "אין " + op);
  // בלי זיכרון: חיפוש בשמות מועמדים בלבד — עד המקום שבו נמצאה התיקייה (בקשה 12 בשם זהה ← 12 חיפושי שם), ואחרי שנמצאה היא זכורה שוב
  const w = bkWorld(), { env } = w; for (let i = 0; i < 12; i++) assert.ok(w.req(i % 2 ? w.eve : w.dave, { rid: newRid() }).ok);
  const last = bkTree(env).reqs.find(f => f.name.endsWith(" (12)")), lrid = JSON.parse(last.description).rid, acct = JSON.parse(last.description).acct, tok = acct === "eve" ? w.eve : w.dave;
  bkForgetMemo(env, lrid); env.driveCalls.reset();
  assert.equal(w.req(tok, { rid: lrid, name: "ב.txt", b64: b64("ב") }).status, "created");
  assert.ok(env.driveCalls.by.getFoldersByName <= 12 + 1, "חיפוש לפי שמות מועמדים: " + env.driveCalls.by.getFoldersByName); assert.equal(env.driveCalls.by.getFiles, undefined);
  env.driveCalls.reset(); assert.equal(w.req(tok, { rid: lrid, name: "ג.txt", b64: b64("ג") }).status, "created"); assert.equal(env.driveCalls.by.getFoldersByName, undefined, "אחרי החיפוש הבקשה זכורה");
});

test("גיבוי מלא — קובץ גדול (כ-6MB) נכתב ונקרא כמו שהוא; פרטי הקריאה (mime/שדות עודפים) לא משפיעים על התוצאה", () => {
  const w = bkWorld(), { env } = w, big = crypto.randomBytes(6 * 1024 * 1024), t0 = Date.now();
  const r = w.req(w.dave, { name: "גדול.zip", b64: big.toString("base64"), mime: "text/html", extra: { a: 1 } });
  assert.equal(r.status, "created"); const f = liveFiles(bkTree(env).reqs[0])[0]; assert.ok(f.bytes.equals(big)); assert.equal(f.description, "sha256:" + sha(big)); assert.equal(f.mime, "application/zip");
  assert.equal(w.req(w.dave, { name: "גדול.zip", b64: big.toString("base64") }).status, "same"); assert.ok(Date.now() - t0 < 20000, "סביר: " + (Date.now() - t0));
  assert.equal(JSON.parse(bkTree(env).reqs[0].description).b, big.length);
});

test("גיבוי מלא — מנהל ומשתמש ארגוני: ארגוני לא-מנהל כמטיס (בלי url ובלי כתיבה לבקשת אחרים); מנהל מקבל url ושם תיקייה אמיתי, ופטור מתקרות הקצב בלבד", () => {
  const w = bkWorld(), { env } = w;
  const o = w.req(w.orgu, { rid: newRid() }); assert.ok(o.ok); assert.equal(o.url, undefined);
  const a = w.req(w.admin, { rid: newRid(), who: "" }); assert.ok(a.ok); assert.ok(a.url.startsWith("https://drive/")); assert.ok(a.folder.startsWith("itzik - "), "who ריק ← שם המנהל: " + a.folder);
  assert.equal(JSON.parse(bkTree(env).reqs.find(f => f.name.startsWith("itzik")).description).acct, "itzik");
  assert.equal(w.req(w.dave, { rid: JSON.parse(bkTree(env).reqs.find(f => f.name.startsWith("itzik")).description).rid, who: "itzik" }).error, "forbidden", "מטיס לא כותב לתיקייה שנפתחה בידי מנהל");
});

/* ----- תיקוני סקירה: עומס על נעילת הסקריפט (קריאות/כתיבות לשעה, מספור גרסאות O(1), זיכרון rid ← תיקייה, חסמי עלות), פער של תיקייה שבפח, הורה מוגדר, ותרחישי שמירה A-E ----- */

test("גיבוי מלא — תקרת קריאות לשעה (BACKUP_MAX_CALLS_PER_HOUR): כל קריאה נספרת — גם same, forbidden ופסולה; נדחית לפני כל קריאת דרייב ולפני בדיקת הקלט; לכל משתמש בנפרד; מנהל פטור; מתאפס", () => {
  const w = bkWorld(), { env } = w; setCfg(env, "BACKUP_MAX_CALLS_PER_HOUR", 6);
  assert.equal(w.req(w.dave).status, "created"); assert.equal(w.req(w.dave).status, "same"); assert.equal(w.req(w.dave).status, "same");
  assert.equal(w.req(w.dave, { name: "x.exe" }).error, "bad_file"); assert.equal(w.req(w.dave, { day: "1999-01-01" }).error, "bad_day");      // קלט פסול נספר גם הוא
  assert.equal(w.req(w.dave, { b64: b64("אחר") }).status, "versioned", "הקריאה השישית — עדיין מותרת (בדיוק התקרה)");
  env.driveCalls.reset();
  for (const over of [{}, { b64: b64("חדש") }, { name: "x.exe" }, { rid: "bad" }]) {
    const r = w.req(w.dave, over); assert.equal(r.error, "rate", JSON.stringify(over)); assert.equal(r.kind, "backup"); assert.equal(r.scope, "user"); assert.equal(r.ok, false); assert.match(r.message, /[\u0590-\u05ff]/);
  }
  assert.equal(env.driveCalls.n, 0, "נדחית בלי שום קריאת דרייב"); assert.equal(liveFiles(bkTree(env).reqs[0]).length, 2, "ושום דבר לא נכתב");
  // forbidden נספר (על החשבון הקורא): תוקף שמנסה rid של אחר שוב ושוב מגיע לתקרה
  for (let i = 0; i < 6; i++) assert.equal(w.req(w.eve).error, "forbidden", "קריאה " + (i + 1)); assert.equal(w.req(w.eve).error, "rate", "forbidden שנספר מביא לתקרה");
  assert.ok(w.req(w.orgu, { rid: newRid() }).ok, "משתמש אחר לא מושפע");
  for (let i = 0; i < 12; i++) assert.ok(w.req(w.admin, { rid: newRid() }).ok, "מנהל פטור מהקצב");
  env.advance(3601 * 1000); assert.equal(w.req(bkRelog(env, "dave"), { b64: b64("אחר") }).status, "same", "מתאפס אחרי שעה");
});

test("גיבוי מלא — תקרת כתיבות לשעה וליום (BACKUP_MAX_WRITES_PER_HOUR / PER_DAY): נספרות כתיבות בפועל (חדש וגרסה) בנפרד מהבייטים; same אינו נספר ואינו נחסם; מנהל פטור; מתאפס; נמחק עם המשתמש", () => {
  const w = bkWorld(), { env } = w, uh = sha("dave").slice(0, 16); setCfg(env, "BACKUP_MAX_WRITES_PER_HOUR", 3);
  assert.equal(w.req(w.dave, { name: "a.txt", b64: b64("1") }).status, "created"); assert.equal(w.req(w.dave, { name: "b.txt", b64: b64("2") }).status, "created"); assert.equal(w.req(w.dave, { name: "a.txt", b64: b64("3") }).status, "versioned");
  const lim = w.req(w.dave, { name: "c.txt", b64: b64("4") }); assert.equal(lim.error, "rate"); assert.equal(lim.kind, "backup"); assert.equal(lim.scope, "user"); assert.match(lim.message, /מספר הקבצים/); assert.match(lim.message, /שעתית/);
  assert.equal(w.req(w.dave, { name: "a.txt", b64: b64("5") }).error, "rate", "גם גרסה היא כתיבה"); assert.equal(w.req(w.dave, { rid: newRid(), name: "d.txt" }).error, "rate"); assert.equal(bkTree(env).reqs.length, 1, "בקשה חדשה שנחסמה לא יוצרת תיקייה");
  assert.equal(w.req(w.dave, { name: "a.txt", b64: b64("3") }).status, "same", "same אינו כתיבה — לא נספר ולא נחסם"); assert.equal(w.req(w.dave, { name: "b.txt", b64: b64("2") }).status, "same");
  const rec = JSON.parse(env.props["BK:" + uh]); assert.equal(rec.w, 3, "נספרו כתיבות בלבד"); assert.equal(rec.b, 3, "והנפח נפרד: שלושה בייטים בלבד — התקרה נעצרה על מספר הקבצים, לא על הבייטים");
  assert.ok(w.req(w.eve, { rid: newRid(), name: "a.txt" }).ok, "משתמש אחר לא מושפע"); for (let i = 0; i < 6; i++) assert.ok(w.req(w.admin, { rid: newRid(), name: "m" + i + ".txt" }).ok, "מנהל פטור");
  assert.equal(env.props["BK:" + sha("itzik").slice(0, 16)], undefined, "למנהל אין רישום");
  env.advance(3601 * 1000); const dave2 = bkRelog(env, "dave"); assert.equal(w.req(dave2, { name: "c.txt", b64: b64("4") }).status, "created", "תקרת השעה מתאפסת אחרי שעה");
  // תקרה יומית (שעון ישראל), בנפרד מהשעתית. השעון מוזז לצהריים, כדי ששעתיים קדימה לא יחצו חצות בישראל
  const d = bkWorld(); setCfg(d.env, "BACKUP_MAX_WRITES_PER_DAY", 4); bkMidday(d.env); d.dave = bkRelog(d.env, "dave");
  for (let i = 0; i < 4; i++) assert.ok(d.req(d.dave, { name: "f" + i + ".txt", b64: b64("x" + i) }).ok);
  assert.match(d.req(d.dave, { name: "f4.txt", b64: b64("x4") }).message, /יומית/); d.env.advance(2 * 3600 * 1000); assert.equal(d.req(bkRelog(d.env, "dave"), { name: "f4.txt", b64: b64("x4") }).error, "rate", "שעה אחרת — עדיין אותו יום");
  assert.equal(d.req(d.dave, { name: "f0.txt", b64: b64("x0") }).status, "same", "same אינו נחסם גם בתקרה היומית");
  d.env.advance(24 * 3600 * 1000); assert.ok(d.req(bkRelog(d.env, "dave"), { name: "f4.txt", b64: b64("x4") }).ok, "יום חדש");
  // מחיקת משתמש מנקה את מוני הקצב (קריאות ושעתי כתיבות) — מי שנרשם אחריו באותו שם מתחיל נקי
  const x = bkWorld(); setCfg(x.env, "BACKUP_MAX_WRITES_PER_HOUR", 1); setCfg(x.env, "BACKUP_MAX_CALLS_PER_HOUR", 2);
  assert.ok(x.req(x.dave, { name: "a.txt", b64: b64("a") }).ok); assert.equal(x.req(x.dave, { name: "b.txt", b64: b64("b") }).error, "rate"); assert.equal(x.req(x.dave).error, "rate", "תקרת הקריאות");
  assert.ok(x.env.call({ action: "deleteUser", token: x.admin, target: "dave" }).ok); assert.equal(x.env.props["BK:" + uh], undefined);
  assert.ok(x.env.call({ action: "addUser", token: x.admin, newUser: "dave", newPass: BK_PASS, org: false }).ok);
  const dave3 = bkRelog(x.env, "dave"); assert.ok(x.req(dave3, { name: "z.txt", b64: b64("z") }).ok, "המונים נוקו");
});

test("גיבוי מלא — מספור גרסאות ב-O(1) (לא O(n²)): 299 כתיבות באותו שם ובייטים שונים עולות כל אחת אותו מספר קריאות; מונה v בתיאור התיקייה; שם תפוס — בדיקה חסומה ואז מעבר אחד על הרשימה, בלי דריסה", () => {
  const w = bkWorld(), { env } = w; setCfg(env, "BACKUP_MAX_WRITES_PER_HOUR", 1000); setCfg(env, "BACKUP_MAX_CALLS_PER_HOUR", 1000);
  const per = [], tot = {};
  for (let i = 0; i < 299; i++) {
    env.driveCalls.reset(); const r = w.req(w.dave, { name: "v.txt", b64: b64("content-" + i) }); assert.equal(r.status, i ? "versioned" : "created", "קריאה " + i);
    per.push(env.driveCalls.n); for (const [k, v] of Object.entries(env.driveCalls.by)) tot[k] = (tot[k] || 0) + v;
  }
  const steady = per.slice(1), sum = per.reduce((a, b) => a + b, 0);
  assert.equal(Math.min(...steady), Math.max(...steady), "אותה עלות לכל כתיבה (הראשונה והמאתיים-תשעים-ותשע זהות): " + [per[1], per[150], per[298]]); assert.ok(steady[0] <= 10, "עלות לגרסה: " + steady[0]);
  assert.ok(sum <= 10 * 299, "סך הכול O(n): " + sum); assert.equal(tot.getFiles, undefined, "אין סריקת תיקייה בנתיב הרגיל"); assert.ok(tot.getFilesByName <= 3 * 299, "חיפושי שם בקבצים: " + tot.getFilesByName);
  const dir = bkTree(env).reqs[0], names = liveFiles(dir).map(x => x.name); assert.equal(names.length, 299); assert.equal(new Set(names).size, 299, "אין שם כפול");
  assert.deepEqual(JSON.parse(dir.description).v, 298); assert.ok(names.includes("v (גרסה 1).txt") && names.includes("v (גרסה 298).txt") && names.includes("v.txt"));
  assert.equal(w.req(w.dave, { name: "v.txt", b64: b64("עוד") }).status, "versioned", "הקובץ ה-300"); assert.equal(w.req(w.dave, { name: "v.txt", b64: b64("ועוד") }).error, "backup_full", "301 — תקרת BACKUP_MAX_FILES");
  // שם תפוס מראש (מונה שאבד / תיקייה מגרסת קוד קודמת / קבצים שנוספו ידנית): 3 תפוסים ← 3 בדיקות; 8 תפוסים (מעבר ל-BACKUP_VERSION_PROBES) ← מעבר אחד על הרשימה; בלי דריסה
  for (const planted of [3, 8]) {
    const x = bkWorld(), { env: e2 } = x; assert.ok(x.req(x.dave, { name: "a.txt", b64: b64("0") }).ok);
    const d2 = bkTree(e2).reqs[0]; for (let i = 1; i <= planted; i++) d2.files.push({ id: "P" + i, name: "a (גרסה " + i + ").txt", mime: "x", bytes: Buffer.from("תפוס " + i), trashed: false, description: "" });
    const m = JSON.parse(d2.description); delete m.v; d2.description = JSON.stringify(m);                                 // תיקייה שנוצרה לפני שהיה מונה
    e2.driveCalls.reset(); const r = x.req(x.dave, { name: "a.txt", b64: b64("1") }); assert.equal(r.status, "versioned");
    const got = liveFiles(d2).find(f => f.name === "a (גרסה " + (planted + 1) + ").txt"); assert.ok(got && got.bytes.equals(Buffer.from("0")), "המספר הפנוי הראשון (" + (planted + 1) + ") קיבל את הישן");
    for (let i = 1; i <= planted; i++) assert.ok(liveFiles(d2).find(f => f.name === "a (גרסה " + i + ").txt").bytes.equals(Buffer.from("תפוס " + i)), "הקובץ התפוס " + i + " לא נדרס");
    assert.equal(JSON.parse(d2.description).v, planted + 1);
    if (planted === 3) { assert.equal(e2.driveCalls.by.getFiles, undefined, "בתוך מכסת הבדיקות — בלי סריקה"); assert.equal(e2.driveCalls.by.getFilesByName, 1 + 4, "חיפוש הקובץ + 4 בדיקות (3 תפוסים + פנוי)"); }
    else { assert.equal(e2.driveCalls.by.getFiles, 1, "מעבר אחד על הרשימה"); assert.equal(e2.driveCalls.by.getFilesByName, 1 + 5, "חיפוש הקובץ + BACKUP_VERSION_PROBES בדיקות"); }
    e2.driveCalls.reset(); assert.equal(x.req(x.dave, { name: "a.txt", b64: b64("2") }).status, "versioned"); assert.equal(e2.driveCalls.by.getFiles, undefined, "המונה נשמר — הגרסה הבאה בלי סריקה");
    assert.ok(liveFiles(d2).find(f => f.name === "a (גרסה " + (planted + 2) + ").txt"));
  }
  // המעבר על הרשימה חסום (2*BACKUP_MAX_FILES פריטים), גם בתיקייה מנופחת
  const y = bkWorld(), { env: e3 } = y; setCfg(e3, "BACKUP_MAX_FILES", 10); assert.ok(y.req(y.dave, { name: "a.txt", b64: b64("0") }).ok);
  const d3 = bkTree(e3).reqs[0]; for (let i = 1; i <= 100; i++) d3.files.push({ id: "Q" + i, name: "a (גרסה " + i + ").txt", mime: "x", bytes: Buffer.from("q" + i), trashed: false, description: "" });
  e3.driveCalls.reset(); assert.equal(y.req(y.dave, { name: "a.txt", b64: b64("1") }).status, "versioned"); assert.ok(e3.driveCalls.iter <= 2 * 10 + 10, "פריטים שנמשכו מהרשימה: " + e3.driveCalls.iter);
});

test("גיבוי מלא — זיכרון rid ← תיקייה: בקשה זכורה אינה מחפשת לפי שם (גם אחרי פקיעת המטמון — מ-Script Properties); מאומת מול הדרייב (נעלם / בפח / rid אחר / לא תיקיית גיבוי); אינו עוקף את בדיקת הבעלות; ה-rid הוא הזהות, לא who", () => {
  const w = bkWorld(), { env } = w, rids = [newRid(), newRid(), newRid()];
  for (const rid of rids) assert.ok(w.req(w.dave, { rid }).ok);
  const dirOf = rid => bkTree(env).reqs.find(f => JSON.parse(f.description).rid === rid);
  assert.deepEqual(Object.keys(bkMemoProp(env)).sort(), rids.map(r => sha(r).slice(0, 16)).sort(), "שלוש רשומות ב-Script Properties");
  for (const [id, h] of Object.values(bkMemoProp(env))) { assert.ok(env.folders[id], "מזהה אמיתי"); assert.equal(h, Math.floor(env.now() / 3600000)); }
  const lookups = (rid, tag) => { env.driveCalls.reset(); const r = w.req(bkRelog(env, "dave"), { rid, name: "נוסף-" + tag + ".png", b64: b64("png-" + tag + rid.slice(0, 4)) }); assert.equal(r.status, "created", JSON.stringify(r)); return { ...env.driveCalls.by }; };
  for (const rid of rids) { const by = lookups(rid, 1); assert.equal(by.getFoldersByName, undefined, "מהמטמון: אפס חיפושי שם"); assert.equal(by.getRootFolder, undefined); }
  env.advance(7 * 3600 * 1000);      // המטמון פג לגמרי — נשאר רק ה-Script Properties
  for (const rid of rids) { const by = lookups(rid, 2); assert.equal(by.getFoldersByName, undefined, "אחרי פקיעת המטמון: אפס חיפושי שם (הזיכרון המתמיד)"); }
  assert.equal(bkTree(env).reqs.length, 3, "אין תיקיות מיותרות");
  // ה-rid הוא הזהות: אותו חשבון, who ו-day אחרים ← אותה תיקייה, והשם שמוחזר הוא של התיקייה האמיתית
  const od = w.req(bkRelog(env, "dave"), { rid: rids[0], who: "שם שונה לגמרי", day: ilDay(env, -1), name: "אחר.txt" }); assert.equal(od.status, "created"); assert.equal(od.folder, bkName("דני כהן", w.day)); assert.equal(bkTree(env).reqs.length, 3);
  // אימות הזיכרון מול הדרייב: כל מזהה שגוי נדחה ← חיפוש לפי שם ← התיקייה הנכונה; הזיכרון מתוקן; שום דבר לא נכתב למקום הלא נכון
  const fresh = bkWorld(), { env: e2 } = fresh, a = newRid(), b = newRid(); assert.ok(fresh.req(fresh.dave, { rid: a }).ok); assert.ok(fresh.req(fresh.dave, { rid: b, name: "של-ב.txt" }).ok);
  const dA = bkTree(e2).reqs.find(f => JSON.parse(f.description).rid === a), dB = bkTree(e2).reqs.find(f => JSON.parse(f.description).rid === b), snapB = JSON.stringify([dB.description, dB.files.map(x => x.name)]);
  const poison2 = (rid, id) => { const k = sha(rid).slice(0, 24), o = JSON.parse(e2.props.BKM); o.m[k.slice(0, 16)] = [id, 1]; e2.props.BKM = JSON.stringify(o); bkCache(e2).put("bkf:" + k, id, 21600); };
  for (const [i, [what, id]] of [["מזהה שאינו קיים", "NO-SUCH-ID"], ["תיקיית בקשה של rid אחר", dB.id], ["התיקייה הראשית של הבקשות", "ROOT"], ["הרישום עצמו (תיקייה בלי rid בתיאור)", dA.parent]].entries()) {
    poison2(a, id); const fn = "בדיקה-" + i + ".txt", r = fresh.req(fresh.dave, { rid: a, name: fn, b64: b64(what) }); assert.equal(r.status, "created", what + " " + JSON.stringify(r));
    assert.ok(liveFiles(dA).some(x => x.name === fn), what + ": נכתב לתיקייה הנכונה"); assert.equal(JSON.stringify([dB.description, dB.files.map(x => x.name)]), snapB, what + ": תיקיית rid אחר לא נגעה");
    assert.equal(liveFiles(e2.folders.ROOT).filter(x => x.name.startsWith("בדיקה")).length, 0, what + ": שום דבר לא נכתב בתיקייה הראשית"); assert.equal(bkMemoProp(e2)[sha(a).slice(0, 16)][0], dA.id, "הזיכרון תוקן");
  }
  poison2(a, dA.id); dA.trashed = true;      // תיקיית הבקשה עצמה נזרקה לפח ← לא כותבים אליה
  const tr = fresh.req(fresh.dave, { rid: a, name: "אחרי-פח.txt" }); assert.equal(tr.status, "created"); assert.equal(liveFiles(dA).filter(x => x.name === "אחרי-פח.txt").length, 0, "לא נכתב לתיקייה שבפח"); dA.trashed = false;
  const dC = bkTree(e2).reqs.find(f => f.id !== dA.id && f.id !== dB.id && JSON.parse(f.description).rid === a); assert.ok(dC, "נוצרה תיקייה חדשה במקומה"); poison2(a, dC.id); e2.folders[dC.parent].trashed = true;      // אב בפח (דרך הורה) ← גם נדחה
  assert.equal(fresh.req(fresh.dave, { rid: a, name: "אב-בפח.txt" }).status, "created"); assert.equal(liveFiles(dC).filter(x => x.name === "אב-בפח.txt").length, 0, "לא נכתב לתיקייה שהורה שלה בפח");
  assert.ok(bkTree(e2).reqs.some(f => f.id !== dA.id && f.id !== dC.id && JSON.parse(f.description).rid === a && liveFiles(f).some(x => x.name === "אב-בפח.txt")), "הרישום שבפח לא שימש: נבנה עץ חי חדש והקובץ נכתב בו");
  // הזיכרון אינו עוקף את בדיקת הבעלות: חשבון אחר ← forbidden (גם כשהמטמון פג ואין בעלות במטמון), ושום דבר לא נכתב
  const g = bkWorld(), { env: e3 } = g; assert.ok(g.req(g.dave).ok); const mine = bkTree(e3).reqs[0], snap = JSON.stringify([mine.description, mine.files.map(x => x.name)]);
  bkForgetOwner(e3, g.rid); e3.driveCalls.reset(); assert.equal(g.req(g.eve, { who: "שם אחר", name: "גניבה.txt" }).error, "forbidden"); assert.ok(e3.driveCalls.n > 0 && e3.driveCalls.by.getFoldersByName === undefined, "נדחה מהזיכרון (בלי חיפוש שם)");
  assert.equal(JSON.stringify([mine.description, mine.files.map(x => x.name)]), snap); assert.equal(bkTree(e3).reqs.length, 1);
  const adm = g.req(g.admin, { who: "כלשהו", name: "תמיכה.txt" }); assert.equal(adm.status, "created"); assert.equal(adm.folder, mine.name, "מנהל: שם התיקייה האמיתי");
});

test("גיבוי מלא — הזיכרון ב-Script Properties חסום וגזום: עד BACKUP_MEMO_MAX רשומות (הישנות נגרעות), רשומות מעל BACKUP_MEMO_DAYS ימים נגרעות, גודל מאפיין < 9KB; מאפיין פגום אינו מכשיל", () => {
  const w = bkWorld(), { env } = w, big = e => { for (const [k, v] of [["BACKUP_MAX_NEW_FOLDERS_PER_HOUR", 1000], ["BACKUP_MAX_CALLS_PER_HOUR", 1000], ["BACKUP_MAX_WRITES_PER_HOUR", 1000]]) setCfg(e, k, v); }; big(env);
  setCfg(env, "BACKUP_MEMO_MAX", 5); const rids = [];
  for (let i = 0; i < 12; i++) { env.advance(3600 * 1000); rids.push(newRid()); assert.ok(w.req(bkRelog(env, "dave"), { rid: rids[i] }).ok); }      // כל בקשה בשעה אחרת: הסדר לפי הגיל
  assert.equal(Object.keys(bkMemoProp(env)).length, 5, "עד BACKUP_MEMO_MAX"); assert.deepEqual(Object.keys(bkMemoProp(env)).sort(), rids.slice(-5).map(r => sha(r).slice(0, 16)).sort(), "נשארות החדשות ביותר");
  const dave = bkRelog(env, "dave"), gone = rids[0];
  assert.equal(w.req(dave, { rid: gone, name: "ב.txt", b64: b64("ב") }).status, "created", "בקשה שנגרעה מהזיכרון (אך המטמון שלה חי) — עדיין עובדת");
  bkForgetMemo(env, gone, { props: false }); assert.equal(w.req(dave, { rid: gone, name: "ג.txt", b64: b64("ג") }).status, "created", "גם בלי זיכרון כלל — החיפוש לפי שם מוצא אותה");
  assert.ok(bkMemoProp(env)[sha(gone).slice(0, 16)], "והיא חוזרת לזיכרון"); assert.equal(Object.keys(bkMemoProp(env)).length, 5); assert.equal(Object.keys(bkMemoProp(env)).includes(sha(rids[7]).slice(0, 16)), false, "והישנה ביותר שבזיכרון יצאה");
  // ברירת המחדל: 100 רשומות, פחות מ-9KB (מגבלת מאפיין)
  const v = bkWorld(), { env: e2 } = v; big(e2); assert.equal(vm.runInContext("CFG.BACKUP_MEMO_MAX", e2.sandbox), 100); for (let i = 0; i < 130; i++) assert.ok(v.req(v.dave, { rid: newRid() }).ok);
  assert.equal(Object.keys(bkMemoProp(e2)).length, 100); assert.ok(e2.props.BKM.length < 9000, "גודל המאפיין: " + e2.props.BKM.length);
  // מזהי תיקייה ארוכים (60 תווים): הגודל נשמר מתחת ל-9KB גם כשמאה רשומות היו חורגות; החדשה נשמרת תמיד
  const z = bkWorld(), { env: e4 } = z, last = []; for (let i = 0; i < 120; i++) { last.push(newRid()); e4.sandbox.backupMemoPut_(last[i], "I".repeat(56) + String(1000 + i), bkCache(e4)); }
  assert.ok(e4.props.BKM.length < 8300, "גודל המאפיין עם מזהים ארוכים: " + e4.props.BKM.length); const n4 = Object.keys(bkMemoProp(e4)).length; assert.ok(n4 > 50 && n4 < 100, "נגרעו הישנות: " + n4);
  assert.equal(bkMemoProp(e4)[sha(last[119]).slice(0, 16)][0], "I".repeat(56) + "1119", "החדשה ביותר נשמרת");
  // גיל: רשומות ישנות מ-BACKUP_MEMO_DAYS נגרעות בכתיבה הבאה
  e2.advance(8 * 24 * 3600 * 1000); const d8 = bkRelog(e2, "dave"); assert.ok(v.req(d8, { rid: newRid(), day: ilDay(e2) }).ok); assert.equal(Object.keys(bkMemoProp(e2)).length, 1, "כל הישנות נגרעו");
  // מאפיין פגום אינו מכשיל (וגם לא רשומות לא תקינות בתוכו)
  e2.props.BKM = "{לא json"; assert.ok(v.req(d8, { rid: newRid(), day: ilDay(e2) }).ok); e2.props.BKM = JSON.stringify({ m: { aaaa: 5, bbbb: ["x"], cccc: [null, 1] } }); assert.ok(v.req(d8, { rid: newRid(), day: ilDay(e2) }).ok); assert.equal(Object.keys(bkMemoProp(e2)).length, 1);
});

test("גיבוי מלא — זיכרון הרישום (גיבוי 01012027 ← רישום): הקריאה הבאה אינה בונה ואינה מחפשת אותו לפי שם; מאומת (קיים, לא בפח, אותו שם); מפתח לפי ההגדרות — שינוי שם/הורה יוצר עץ חדש; נעלם ← נבנה מחדש בלי כפילות", () => {
  const w = bkWorld(), { env } = w; assert.ok(w.req(w.dave).ok); const reg = bkTree(env).regs[0], k = JSON.parse(env.props.BKREG); assert.equal(k.id, reg.id);
  env.driveCalls.reset(); assert.ok(w.req(w.dave, { rid: newRid(), who: "אחר" }).ok); assert.equal(env.driveCalls.by.getRootFolder, undefined); assert.equal(env.driveCalls.by.getFoldersByName, 1 + 2, "רק חיפוש שם הבקשה (+ סבולת הפערים): לא העץ"); assert.equal(env.driveCalls.by.createFolder, 1, "נוצרה רק תיקיית הבקשה");
  env.advance(7 * 3600 * 1000); env.driveCalls.reset(); assert.ok(w.req(bkRelog(env, "dave"), { rid: newRid(), who: "עוד אחד" }).ok); assert.equal(env.driveCalls.by.getRootFolder, undefined, "המטמון פג — Script Properties מחזיק את הרישום"); assert.equal(env.driveCalls.by.createFolder, 1);
  assert.equal(bkTree(env).roots.length, 1);
  // הרישום שונה שם ← לא משתמשים בו (נבנה לפי שם); מזהה שגוי בזיכרון ← בנייה לפי שמות ובלי עץ כפול
  const dave = () => bkRelog(env, "dave"), memoIs = id => assert.equal(JSON.parse(env.props.BKREG).id, id);
  reg.name = "שונה ידנית"; assert.ok(w.req(dave(), { rid: newRid(), who: "ג" }).ok);
  const regs = bkTree(env).regs; assert.equal(regs.length, 1, "נוצר רישום חדש בשם הנכון (לא משתמשים בזה ששונה שמו)"); assert.notEqual(regs[0].id, reg.id); memoIs(regs[0].id);
  const key = JSON.parse(env.props.BKREG).k; env.props.BKREG = JSON.stringify({ k: key, id: "NO-SUCH" }); bkCache(env).remove("bkr:" + key);
  assert.ok(w.req(dave(), { rid: newRid(), who: "ד" }).ok); assert.equal(bkTree(env).roots.length, 1, "מזהה שגוי בזיכרון ← בנייה לפי שמות, בלי עץ כפול"); assert.equal(bkTree(env).regs.length, 1); memoIs(regs[0].id);
  // שינוי הגדרה (שם) ← מפתח אחר ← עץ חדש (כמו קודם), והזיכרון מתעדכן
  setCfg(env, "BACKUP_FOLDER_NAME", "גיבוי אחר"); assert.ok(w.req(dave(), { rid: newRid(), who: "ה" }).ok); assert.equal(Object.values(env.folders).filter(f => f.name === "גיבוי אחר").length, 1);
});

test("גיבוי מלא — אינדקס חיפוש מתעכב של דרייב (תיקייה שנוצרה לפני שניות אינה נראית ל-getFoldersByName): הזיכרון מונע תיקיית בקשה כפולה ועץ כפול", () => {
  const w = bkWorld(), { env } = w; env.hooks.searchLagMs = 60000;
  assert.equal(w.req(w.dave, { name: "א.docx" }).status, "created");
  env.advance(5000); assert.equal(w.req(w.dave, { name: "ב.png" }).status, "created"); assert.equal(w.req(w.dave, { name: "א.docx", b64: b64("שונה") }).status, "versioned", "אותה בקשה, כמה שניות אחר כך: אותה תיקייה");
  env.advance(5000); assert.ok(w.req(w.dave, { rid: newRid(), who: "בקשה שנייה" }).ok, "בקשה חדשה בתוך חלון האיחור: אותו רישום");
  env.advance(5000); assert.ok(w.req(w.eve, { rid: newRid(), who: "בקשה שלישית" }).ok, "ועוד אחת של משתמש אחר, עדיין בתוך האיחור");
  const t = bkTree(env); assert.equal(t.roots.length, 1, "תיקיית גיבוי אחת"); assert.equal(t.regs.length, 1, "רישום אחד");
  const mine = t.reqs.filter(f => JSON.parse(f.description).rid === w.rid); assert.equal(mine.length, 1, "תיקיית בקשה אחת ל-rid"); assert.deepEqual(liveFiles(mine[0]).map(x => x.name).sort(), ["א (גרסה 1).docx", "א.docx", "ב.png"].sort());
  assert.equal(JSON.parse(mine[0].description).n, 3);
  // ללא איחור — אותה תמונה (הבדיקה אינה תלויה בהדמיית האיחור)
  const v = bkWorld(); assert.ok(v.req(v.dave).ok); assert.ok(v.req(v.dave, { name: "ב.png" }).ok); assert.equal(bkTree(v.env).reqs.length, 1);
});

test("גיבוי מלא — חיפוש השם אינו נעצר בפער של תיקייה שבפח (ההדגמה מהסקירה): X, X (2), X (3), X (4) ← X (3) נזרקה לפח ← הבקשה של X (4) נמצאת ואינה משוכפלת; הפער חסום (BACKUP_GAP_TOLERANCE)", () => {
  for (const showTrashed of [false, true]) {
    const w = bkWorld(), { env } = w; env.hooks.showTrashed = showTrashed; const base = bkName("דני כהן", w.day), rids = [newRid(), newRid(), newRid(), newRid()];
    rids.forEach((rid, i) => assert.ok(w.req(i % 2 ? w.eve : w.dave, { rid }).ok));
    const byName = n => Object.values(env.folders).find(f => f.name === n && f.parent === bkTree(env).regs[0].id);
    assert.deepEqual(bkTree(env).reqs.map(f => f.name).sort(), [base, base + " (2)", base + " (3)", base + " (4)"].sort());
    const x4 = byName(base + " (4)"), x3 = byName(base + " (3)"); assert.equal(JSON.parse(x4.description).rid, rids[3]); x3.trashed = true;       // המנהל זרק את X (3) לפח
    for (const r of rids) bkForgetMemo(env, r);
    const tok = JSON.parse(x4.description).acct === "eve" ? w.eve : w.dave, r = w.req(tok, { rid: rids[3], name: "אחרי הפח.txt", b64: b64("כן") });
    assert.equal(r.status, "created", "showTrashed=" + showTrashed + " " + JSON.stringify(r)); assert.ok(liveFiles(x4).some(f => f.name === "אחרי הפח.txt"), "נכתב לתיקייה של X (4)");
    assert.equal(bkTree(env).reqs.length, 3, "לא נוצרה תיקייה כפולה (חיים: X, X (2), X (4))"); assert.equal(Object.values(env.folders).filter(f => f.name === base + " (3)" && !f.trashed).length, 0, "לא נוצרה X (3) חדשה");
    // בקשה חדשה נכנסת לפער (השם החסר הראשון), ושוב נמצאת בלי זיכרון
    const nr = newRid(); assert.ok(w.req(w.dave, { rid: nr }).ok); const gapFolder = bkTree(env).reqs.find(f => JSON.parse(f.description).rid === nr); assert.equal(gapFolder.name, base + " (3)"); bkForgetMemo(env, nr);
    assert.equal(w.req(w.dave, { rid: nr, name: "עוד.txt" }).status, "created"); assert.equal(bkTree(env).reqs.length, 4, "נמצאה — לא נוצרה שוב");
    // מקרה ללא פער לא עולה יותר מ-1 + BACKUP_GAP_TOLERANCE חיפושי שם
    env.driveCalls.reset(); assert.ok(w.req(w.dave, { rid: newRid(), who: "ייחודי" }).ok); assert.equal(env.driveCalls.by.getFoldersByName, 1 + 2, "בקשה חדשה בשם ייחודי: שם ראשון + שני שמות פער");
  }
  // פער גדול מהסבולת (3 תיקיות בפח ברצף): חסום — בלי זיכרון נפתחת תיקייה חדשה בפער הראשון (המקור נשאר שלם); עם זיכרון — נמצאת לפי המזהה
  const g = bkWorld(), { env } = g, base = bkName("דני כהן", g.day), rs = [1, 2, 3, 4, 5].map(() => newRid()); rs.forEach(rid => assert.ok(g.req(g.dave, { rid }).ok));
  const reg = bkTree(env).regs[0].id, at = n => Object.values(env.folders).find(f => f.parent === reg && f.name === n); [2, 3, 4].forEach(i => { at(base + " (" + i + ")").trashed = true; });
  const last = at(base + " (5)"); assert.equal(JSON.parse(last.description).rid, rs[4]);
  assert.equal(g.req(g.dave, { rid: rs[4], name: "מזיכרון.txt", b64: b64("1") }).status, "created"); assert.ok(liveFiles(last).some(f => f.name === "מזיכרון.txt"), "עם זיכרון נמצאת מעבר לכל פער");
  const desc2 = last.description; bkForgetMemo(env, rs[4]); const n1 = bkTree(env).reqs.length; assert.equal(g.req(g.dave, { rid: rs[4], name: "בלי-זיכרון.txt", b64: b64("2") }).status, "created");
  assert.equal(bkTree(env).reqs.length, n1 + 1, "מעבר לסבולת, בלי זיכרון: תיקייה חדשה (מגבלה מתועדת), והמקור לא נגע"); assert.equal(last.description, desc2);
  setCfg(env, "BACKUP_GAP_TOLERANCE", 0); env.driveCalls.reset(); assert.ok(g.req(g.dave, { rid: newRid(), who: "ייחודי" }).ok); assert.equal(env.driveCalls.by.getFoldersByName, 1, "סבולת 0 = ההתנהגות הישנה: עוצר בשם הראשון שחסר");
});

test("גיבוי מלא — CFG.BACKUP_PARENT_FOLDER_ID: ריק = ההורה הראשון של ROOT_FOLDER_ID; מוגדר = העץ נוצר שם; ההורה אינו יכול להיות התיקייה הראשית או בתוכה (נכשל סגור, בלי עץ); מזהה לא קיים נכשל סגור; שינוי ההגדרה לא משתמש בזיכרון הישן", () => {
  const mkIn = (e, id, parent) => { e.folders[id] = { id, name: id, parent, files: [], description: "" }; };
  const w = bkWorld(), { env } = w; mkIn(env, "PRIV", null); mkIn(env, "PRIV_SUB", "PRIV");
  assert.ok(w.req(w.dave, { rid: newRid() }).ok); assert.equal(bkTree(env).roots[0].parent, "MYDRIVE", "ברירת המחדל: ל-ROOT אין הורה ← שורש הדרייב");
  const rp = newRid(); setCfg(env, "BACKUP_PARENT_FOLDER_ID", "PRIV"); assert.ok(w.req(w.dave, { rid: rp }).ok);
  const t = bkTree(env), inPriv = t.roots.filter(f => f.parent === "PRIV"); assert.equal(t.roots.length, 2, "עץ חדש בהורה החדש — הזיכרון של הרישום הישן אינו בשימוש"); assert.equal(inPriv.length, 1);
  const regP = t.regs.find(f => f.parent === inPriv[0].id); assert.ok(regP); assert.ok(t.reqs.some(f => f.parent === regP.id && JSON.parse(f.description).rid === rp), "תיקיית הבקשה בעץ שב-PRIV");
  setCfg(env, "BACKUP_PARENT_FOLDER_ID", "PRIV_SUB"); assert.ok(w.req(w.dave, { rid: newRid() }).ok); assert.equal(bkTree(env).roots.filter(f => f.parent === "PRIV_SUB").length, 1, "תת-תיקייה פרטית אחרת — מותר");
  setCfg(env, "BACKUP_PARENT_FOLDER_ID", ""); assert.ok(w.req(w.dave, { rid: newRid() }).ok); assert.equal(bkTree(env).roots.length, 3, "חזרה לברירת המחדל: העץ הראשון נמצא ונעשה בו שימוש (בלי עץ רביעי)");
  for (const [what, pid, setup] of [["התיקייה הראשית עצמה", "ROOT", () => {}], ["תיקייה בתוך עץ הבקשות (עומק 1)", "C1", e => mkIn(e, "C1", "ROOT")],
    ["תיקייה עמוק בתוך עץ הבקשות", "C4", e => { mkIn(e, "C1", "ROOT"); mkIn(e, "C2", "C1"); mkIn(e, "C3", "C2"); mkIn(e, "C4", "C3"); }], ["מזהה שאינו קיים", "NO-SUCH-FOLDER", () => {}]]) {
    const x = bkWorld(), { env: e2 } = x; setup(e2); setCfg(e2, "BACKUP_PARENT_FOLDER_ID", pid); const before = Object.keys(e2.folders).length, r = x.req(x.dave);
    assert.equal(r.error, "backup_failed", what + " " + JSON.stringify(r)); assert.equal(Object.keys(e2.folders).length, before, what + ": לא נוצרה אף תיקייה"); assert.equal(bkTree(e2).roots.length, 0, what);
    assert.ok(e2.logs.some(l => /backup_parent|no folder/.test(l)), what + ": נרשם ביומן ההרצה"); assert.ok(!JSON.stringify(r).includes(pid), "אין מזהה בתשובה");
    setCfg(e2, "BACKUP_PARENT_FOLDER_ID", ""); assert.ok(x.req(x.dave).ok, what + ": ביטול ההגדרה מחזיר לברירת המחדל");
  }
  // עומק: שרשרת הורים ארוכה (מעל 12 רמות) — אי אפשר להוכיח שהיא מחוץ לעץ הבקשות, ולכן נכשל סגור; שרשרת קצרה — מותר
  const d = bkWorld(), { env: e3 } = d; let prev = null; for (let i = 0; i < 14; i++) { mkIn(e3, "D" + i, prev); prev = "D" + i; }
  setCfg(e3, "BACKUP_PARENT_FOLDER_ID", "D13"); assert.equal(d.req(d.dave).error, "backup_failed", "עמוק מ-12 רמות"); setCfg(e3, "BACKUP_PARENT_FOLDER_ID", "D8"); assert.ok(d.req(d.dave).ok, "9 רמות");
});

test("גיבוי מלא — חסם עלות הדרייב לבקשה בחיפוש הגרוע ביותר: כל המועמדים תפוסים ולכל שם כמה תיקיות ← לכל היותר (BACKUP_MAX_CANDIDATES+1)*(1+BACKUP_MAX_SAME_NAME)+15 קריאות, ואז שם הגלישה / backup_full", () => {
  const w = bkWorld(), { env } = w, cfg = vm.runInContext("CFG", env.sandbox), CAND = cfg.BACKUP_MAX_CANDIDATES, SAME = cfg.BACKUP_MAX_SAME_NAME, base = bkName("קורבן", w.day), BOUND = (CAND + 1) * (1 + SAME) + 15;
  assert.equal(CAND, 20); assert.equal(SAME, 3); assert.ok(w.req(w.dave, { rid: newRid(), who: "פתיחת עץ" }).ok);
  const reg = bkTree(env).regs[0]; let seq = 0;
  const put = (name, k) => { for (let j = 0; j < k; j++) { const id = "W" + (seq++); env.folders[id] = { id, name, parent: reg.id, files: [], description: JSON.stringify({ rid: "e".repeat(20) + id, acct: "zed", n: 0, b: 0 }) }; } };
  put(base, 6); for (let i = 2; i <= CAND; i++) put(base + " (" + i + ")", 6);        // 6 תיקיות בכל שם — יותר מ-BACKUP_MAX_SAME_NAME
  const rid = newRid(); env.driveCalls.reset(); const r = w.req(w.dave, { rid, who: "קורבן" });
  assert.equal(r.status, "created", JSON.stringify(r)); assert.ok(bkTree(env).reqs.some(f => f.name === base + " [" + rid.slice(0, 8) + "]"), "נוצרה בשם הגלישה");
  assert.ok(env.driveCalls.n <= BOUND, "בקשה חדשה בחיפוש הגרוע: " + env.driveCalls.n + " ≤ " + BOUND); assert.equal(env.driveCalls.by.getFoldersByName, CAND + 1, "חיפוש אחד לכל שם"); assert.equal(env.driveCalls.by.getDescription, CAND * SAME, "לכל שם נקראים עד BACKUP_MAX_SAME_NAME תיאורים");
  assert.ok(env.driveCalls.iter <= (CAND + 1) * SAME + 5, "פריטים שנמשכו מהרשימות: " + env.driveCalls.iter);
  // גם שם הגלישה תפוס (בבקשה אחרת): backup_full בלי תיקייה חדשה, ובאותו חסם
  const rid2 = newRid(); put(base + " [" + rid2.slice(0, 8) + "]", 1); env.driveCalls.reset(); const full = w.req(w.dave, { rid: rid2, who: "קורבן"});
  assert.equal(full.error, "backup_full"); assert.ok(env.driveCalls.n <= BOUND, "backup_full: " + env.driveCalls.n); assert.equal(env.driveCalls.by.createFolder, undefined);
  // בקשה זכורה: חסם קבוע קטן בלי קשר לצפיפות השמות; וגרסה — אותו חסם
  env.driveCalls.reset(); assert.equal(w.req(w.dave, { rid, who: "קורבן", name: "ב.txt", b64: b64("ב") }).status, "created"); assert.ok(env.driveCalls.n <= 7, "בקשה זכורה: " + env.driveCalls.n); assert.equal(env.driveCalls.by.getFoldersByName, undefined);
  env.driveCalls.reset(); assert.equal(w.req(w.dave, { rid, who: "קורבן", name: "ב.txt", b64: b64("ג") }).status, "versioned"); assert.ok(env.driveCalls.n <= 10, "גרסה: " + env.driveCalls.n);
});

/* ----- תרחישי שמירה A-E מהסקירה (שומרים שנשארו בלי בדיקה כושלת) ----- */
test("גיבוי מלא — (A) כתיבת מנהל לבקשה של מטיס אינה הופכת את המנהל לבעלים: המטיס כותב שוב אחריה (בעלות המטמון נשארת של בעל התיקייה, גם ב-'same')", () => {
  const w = bkWorld(), { env } = w;
  assert.ok(w.req(w.dave).ok); assert.ok(w.req(w.admin, { name: "תמיכה.txt" }).ok, "מנהל כותב לבקשת המטיס");
  const r = w.req(w.dave, { name: "אחרי.txt" }); assert.ok(r.ok, "המטיס עדיין הבעלים: " + JSON.stringify(r));
  assert.equal(w.req(w.admin, { name: "תמיכה.txt" }).status, "same", "'same' של מנהל"); assert.ok(w.req(w.dave, { name: "אחרי 2.txt" }).ok, "גם אחרי 'same' של מנהל");
  assert.equal(w.req(w.eve, { name: "גניבה.txt" }).error, "forbidden"); assert.equal(JSON.parse(bkTree(env).reqs[0].description).acct, "dave");
});

test("גיבוי מלא — (B) תקציב הנפח השעתי של הגיבוי נפרד מתקציב השמירה בבקשה (saveFile) גם בכיוון הזה: 60B שמורים בבקשה ו-60B בגיבוי, תקרה 100B לכל אחד", () => {
  const w = bkWorld(), { env } = w; setCfg(env, "BACKUP_MAX_BYTES_PER_HOUR", 100); setCfg(env, "MAX_UPLOAD_BYTES_PER_HOUR", 100);
  const sb = env.call({ action: "saveBegin", token: w.dave, folderName: "ק — 01.01.2027", rid: newRid() }), sf = env.call({ action: "saveFile", token: w.dave, folderId: sb.folderId, name: "בקשה.docx", mime: "x", b64: Buffer.alloc(60, 1).toString("base64") });
  assert.ok(sf.ok, JSON.stringify(sf)); const r = w.req(w.dave, { name: "a.txt", b64: Buffer.alloc(60, 2).toString("base64") }); assert.ok(r.ok, JSON.stringify(r));
  const sf2 = env.call({ action: "saveFile", token: w.dave, folderId: sb.folderId, name: "מפה.kml", mime: "x", b64: Buffer.alloc(30, 3).toString("base64") }); assert.ok(sf2.ok, "ושמירה בבקשה לא נחסמת בתקציב הגיבוי (60+30 ≤ 100): " + JSON.stringify(sf2));
});

test("גיבוי מלא — (C) מוני התיקיות החדשות של saveBegin ושל הגיבוי נפרדים: שתי תיקיות גיבוי לא מחסירות מהמכסה של saveBegin", () => {
  const w = bkWorld(), { env } = w; setCfg(env, "MAX_NEW_FOLDERS_PER_HOUR", 3);
  for (let i = 0; i < 2; i++) assert.ok(env.call({ action: "saveBegin", token: w.dave, folderName: "ק" + i + " — 01.01.2027", rid: newRid() }).ok);
  for (let i = 0; i < 2; i++) assert.ok(w.req(w.dave, { rid: newRid() }).ok);
  const r = env.call({ action: "saveBegin", token: w.dave, folderName: "ז — 01.01.2027", rid: newRid() }); assert.ok(r.ok, JSON.stringify(r));
  assert.equal(env.call({ action: "saveBegin", token: w.dave, folderName: "ח — 01.01.2027", rid: newRid() }).error, "rate", "והמכסה של saveBegin עדיין נאכפת");
});

test("גיבוי מלא — (D) הבדיקה המתמדת (acct בתיאור התיקייה) נאכפת גם כשהמטמון כבר מכריז על הקורא כבעלים — כשהתיקייה נמצאת לפי השם", () => {
  const w = bkWorld(), { env } = w;
  assert.ok(w.req(w.dave, { who: "דני" }).ok); const mine = bkTree(env).reqs[0], snap = JSON.stringify([mine.description, mine.files.map(x => x.name)]);
  env.advance(7 * 3600 * 1000); const eve = bkRelog(env, "eve"); bkForgetMemo(env, w.rid);                  // המטמון והזיכרון נעלמו (גיזום / פקיעה)
  assert.ok(w.req(eve, { who: "אחר" }).ok, "בלי זיכרון, who שונה פותח תיקייה נפרדת לתוקף — והמטמון מכריז עליו כבעלים"); assert.equal(bkCache(env).get("bko:" + sha(w.rid).slice(0, 24)), "eve");
  bkForgetMemo(env, w.rid);                                                                                  // הזיכרון מצביע כעת על תיקיית התוקף; מוחקים אותו כדי שהחיפוש לפי שם ימצא את זו של דני
  const r = w.req(eve, { who: "דני", name: "x.txt" });
  assert.equal(r.error, "forbidden", "נמצאה תיקיית הבעלים לפי השם ← acct שלה אינו התוקף: " + JSON.stringify(r)); assert.equal(JSON.stringify([mine.description, mine.files.map(x => x.name)]), snap, "לא נכתב דבר לתיקיית דני");
});

test("גיבוי מלא — (E) בעלות המטמון נשמרת 6 שעות: בתוך החלון הדחייה עולה אפס קריאות דרייב (ואחריו — מהזיכרון, עם קריאות); 'same' של הבעלים מרענן את החלון", () => {
  const w = bkWorld(), { env } = w; assert.ok(w.req(w.dave, { who: "דני" }).ok);
  env.advance(5 * 3600 * 1000); const eve = bkRelog(env, "eve"); env.driveCalls.reset();
  assert.equal(w.req(eve, { who: "שונה לגמרי" }).error, "forbidden"); assert.equal(env.driveCalls.n, 0, "אחרי 5 שעות עדיין במטמון: בלי דרייב");
  env.advance(2 * 3600 * 1000); const eve2 = bkRelog(env, "eve"); env.driveCalls.reset(); assert.equal(w.req(eve2, { who: "שונה לגמרי" }).error, "forbidden"); assert.ok(env.driveCalls.n > 0, "אחרי 7 שעות המטמון פג — נדחה מהזיכרון המתמיד (עם קריאות דרייב)");
  // רענון: 'same' של הבעלים בשעה 5 מאריך את החלון עד שעה 11
  const x = bkWorld(), { env: e2 } = x; assert.ok(x.req(x.dave).ok); e2.advance(5 * 3600 * 1000); const dave = bkRelog(e2, "dave"); assert.equal(x.req(dave).status, "same");
  e2.advance(2 * 3600 * 1000); const eve3 = bkRelog(e2, "eve"); e2.driveCalls.reset(); assert.equal(x.req(eve3, { who: "אחר" }).error, "forbidden"); assert.equal(e2.driveCalls.n, 0, "שעה 7, והרענון בשעה 5 עדיין בתוקף");
});

test("גיבוי מלא — תווים בלתי נראים: כל תו ב-U+00AD, U+034F, U+180E, U+2060-206F, U+FFF9-FFFC ותווי תגית (U+E0000-E007F) הופך לרווח בשם המבקש ובשם הקובץ; תווים שמחוץ לטווחים (U+2070, U+FFFD, U+00AC, U+034E…) נשארים", () => {
  const w = bkWorld(), { env } = w; for (const [k, v] of [["BACKUP_MAX_NEW_FOLDERS_PER_HOUR", 1000], ["BACKUP_MAX_CALLS_PER_HOUR", 1000], ["BACKUP_MAX_WRITES_PER_HOUR", 1000]]) setCfg(env, k, v);
  const cps = [0xad, 0x34f, 0x180e, ...Array.from({ length: 16 }, (_, i) => 0x2060 + i), 0xfff9, 0xfffa, 0xfffb, 0xfffc, 0xe0000, 0xe0001, 0xe0020, 0xe0041, 0xe007f], keep = [0x2070, 0xfffd, 0xac, 0xae, 0x34e, 0x350, 0x180f, 0xe0080, 0x2fff, 0xffe0];
  const suffix = " - " + ddmmyy(w.day), nameRid = newRid();
  const who = ch => { const r = w.req(w.dave, { rid: newRid(), who: "a" + ch + "b" }); assert.ok(r.ok, "who U+" + (ch.codePointAt(0).toString(16)) + " " + JSON.stringify(r)); return r.folder.slice(0, -suffix.length); };
  const file = ch => { const r = w.req(w.dave, { rid: nameRid, name: "a" + ch + "b.txt", b64: b64("n" + ch.codePointAt(0)) }); assert.ok(r.ok, "name U+" + ch.codePointAt(0).toString(16) + " " + JSON.stringify(r)); return r.name; };
  for (const cp of cps) { const ch = String.fromCodePoint(cp), hex = "U+" + cp.toString(16).toUpperCase(); assert.equal(who(ch), "a b", "who " + hex); assert.equal(file(ch), "a b.txt", "name " + hex); }
  for (const cp of keep) { const ch = String.fromCodePoint(cp), hex = "U+" + cp.toString(16).toUpperCase(); const wh = who(ch), fl = file(ch); assert.equal(wh, "a" + ch + "b", "נשאר (who) " + hex); assert.equal(fl, "a" + ch + "b.txt", "נשאר (name) " + hex); }
  for (const f of Object.values(env.folders)) assert.ok(!/[\u00ad\u034f\u180e\u2060-\u206f\ufff9-\ufffc]|\udb40[\udc00-\udc7f]/.test(f.name), "שם תיקייה נקי: " + JSON.stringify(f.name));
  for (const x of bkAllFiles(env)) assert.ok(!/[\u00ad\u034f\u180e\u2060-\u206f\ufff9-\ufffc]|\udb40[\udc00-\udc7f]/.test(x.file.name), "שם קובץ נקי: " + JSON.stringify(x.file.name));
});

/* ===== גיבוי מלא — עלות הנעילה (דחייה מוקדמת לפני חיפוש שם), נעילת הבעלים, סבולת פערים, מפתח הרישום, ברירות מחדל ו-README ===== */
// מדידת עלות הדרייב של קריאה אחת: { r: התשובה, n: סך הקריאות, by: לפי פעולה }
const bkCost = (env, f) => { env.driveCalls.reset(); const r = f(); return { r, n: env.driveCalls.n, by: { ...env.driveCalls.by } }; };
// תיקייה זרה (acct אחר, rid אחר) בשם נתון ברישום — כמו בבדיקת החסם: חיפוש שם שעובר עליה עולה קריאת תיאור
let bkSeedSeq = 0;
const bkSeed = (env, regId, name, rid, acct = "zed") => { const id = "S" + ++bkSeedSeq; env.folders[id] = { id, name, parent: regId, files: [], description: JSON.stringify({ rid, acct, n: 0, b: 0, v: 0 }) }; return env.folders[id]; };
// ממלא את כל 20 השמות של who+יום (תיקייה אחת בכל שם): חיפוש שם מלא עולה 21 חיפושי שם + 20 קריאות תיאור (כ-41), ובקשה חדשה נוצרת בשם הגלישה
const bkSaturate = (env, w, who) => { const reg = bkTree(env).regs[0], base = bkName(who, w.day); for (let i = 1; i <= 20; i++) bkSeed(env, reg.id, i === 1 ? base : base + " (" + i + ")", "e".repeat(20) + (bkSeedSeq + 1)); };
const bkCfg = env => vm.runInContext("CFG", env.sandbox);
const bkAdminLogin = env => { const r = env.call({ action: "login", user: "itzik", pass: PASS }); assert.ok(r.ok, JSON.stringify(r)); return r.token; };
const bkBound = cfg => (cfg.BACKUP_MAX_CANDIDATES + 1) * (1 + cfg.BACKUP_MAX_SAME_NAME) + 15;
// README: אפשר להצביע על עותק אחר (APPS_SCRIPT_README) כדי להוכיח שהבדיקה נכשלת כשמספר ב-README שגוי
const bkReadme = () => fs.readFileSync(process.env.APPS_SCRIPT_README || path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "apps-script", "README.md"), "utf8");
const bkSection = readme => (readme.split("## גיבוי מלא של כל קובץ")[1] || "").split("\n## ")[0];

test("גיבוי מלא — דחייה מוקדמת לפני חיפוש שם: מי שמיצה את תקציב התיקיות החדשות ובקשתו אינה זכורה מקבל rate באפס קריאות דרייב, גם כשכל 20 השמות תפוסים; אחרים, מנהל ובקשות זכורות — ללא שינוי", () => {
  const w = bkWorld(), { env } = w, cfg = bkCfg(env); setCfg(env, "BACKUP_MAX_NEW_FOLDERS_PER_HOUR", 2);
  assert.ok(w.req(w.admin, { rid: newRid(), who: "פתיחת עץ" }).ok); bkSaturate(env, w, "קורבן");
  const [r1, r2] = [newRid(), newRid()], eveNew = rid => bkCost(env, () => w.req(w.eve, { rid, who: "קורבן", name: "x.txt", b64: b64("x" + rid.slice(0, 4)) }));
  const c1 = eveNew(r1), c2 = eveNew(r2);
  for (const c of [c1, c2]) { assert.equal(c.r.status, "created", JSON.stringify(c.r)); assert.ok(c.n > 2 * cfg.BACKUP_MAX_CANDIDATES, "בתוך התקציב: חיפוש שם מלא — יקר (" + c.n + ")"); assert.ok(c.n <= bkBound(cfg), "ועדיין חסום: " + c.n); }
  const reqsBefore = bkTree(env).reqs.length, foldersBefore = Object.keys(env.folders).length;
  for (let i = 0; i < 40; i++) {
    const c = eveNew(newRid()); assert.equal(c.r.error, "rate", "קריאה " + i); assert.equal(c.r.kind, "backup"); assert.equal(c.r.scope, "user"); assert.equal(c.r.ok, false); assert.match(c.r.message, /בקשות חדשות/);
    assert.equal(c.n, 0, "אחרי המיצוי: אפס קריאות דרייב (לפני התיקון — חיפוש שם מלא לכל קריאה): " + JSON.stringify(c.by));
  }
  assert.equal(bkTree(env).reqs.length, reqsBefore); assert.equal(Object.keys(env.folders).length, foldersBefore, "לא נוצר דבר");
  // התקציב אישי: מטיס אחר באותם שמות עדיין מחפש ויוצר; מנהל פטור מהדחייה המוקדמת
  const dv = bkCost(env, () => w.req(w.dave, { rid: newRid(), who: "קורבן" })); assert.equal(dv.r.status, "created"); assert.ok(dv.n > 2 * cfg.BACKUP_MAX_CANDIDATES, "מטיס אחר: חיפוש מלא (" + dv.n + ")");
  for (let i = 0; i < 3 * cfg.BACKUP_MAX_NEW_FOLDERS_PER_HOUR; i++) { const ad = bkCost(env, () => w.req(w.admin, { rid: newRid(), who: "קורבן" })); assert.equal(ad.r.status, "created", "מנהל פטור מהתקרה גם אחרי שחרג ממנה (קריאה " + i + "): " + JSON.stringify(ad.r)); assert.ok(ad.n > 2 * cfg.BACKUP_MAX_CANDIDATES, "מנהל: חיפוש מלא (" + ad.n + ")"); }
  // בקשה זכורה: התקרה היא על יצירה בלבד — ממשיכה לכתוב לתיקייה שלה בעלות הקבועה
  const mem = bkCost(env, () => w.req(w.eve, { rid: r1, who: "קורבן", name: "עוד.txt", b64: b64("עוד") })); assert.equal(mem.r.status, "created"); assert.ok(mem.n <= 10, "בקשה זכורה: " + mem.n); assert.equal(mem.by.getFoldersByName, undefined);
  // רשומת זיכרון שאינה מאומתת (התיקייה בפח): עלות האימות בלבד, ואז rate — בלי חיפוש שם
  const dirOf = rid => bkTree(env).reqs.find(f => JSON.parse(f.description).rid === rid); const f2 = dirOf(r2); f2.trashed = true;
  const tr = bkCost(env, () => w.req(w.eve, { rid: r2, who: "קורבן", name: "אחרי-פח.txt", b64: b64("p") })); assert.equal(tr.r.error, "rate"); assert.ok(tr.n <= 2 && tr.by.getFoldersByName === undefined, "אימות הרשומה בלבד: " + JSON.stringify(tr.by)); f2.trashed = false;
  // בקשה ישנה שהזיכרון שלה נגרע: בתקרה — rate בלי חיפוש (מגבלה מתועדת: גם 'same' לא מובטח); שום דבר לא אובד, ואחרי שעה נמצאת לפי השם ונכתבת לאותה תיקייה, בלי כפילות
  bkForgetMemo(env, r1); bkForgetOwner(env, r1); const old = dirOf(r1), filesBefore = old.files.length, descBefore = old.description;
  for (const over of [{ name: "עוד.txt", b64: b64("עוד") }, { name: "חדש.txt", b64: b64("חדש") }]) { const c = bkCost(env, () => w.req(w.eve, { rid: r1, who: "קורבן", ...over })); assert.equal(c.r.error, "rate", JSON.stringify(over)); assert.equal(c.n, 0); }
  assert.equal(old.files.length, filesBefore); assert.equal(old.description, descBefore, "תיקיית הבקשה לא נגעה");
  env.advance(3601 * 1000); const nAll = bkTree(env).reqs.length;
  const back = bkCost(env, () => w.req(w.eve, { rid: r1, who: "קורבן", name: "עוד.txt", b64: b64("עוד") })); assert.equal(back.r.status, "same", JSON.stringify(back.r)); assert.ok(back.by.getFoldersByName > 0, "נמצאה בחיפוש שם");
  assert.equal(bkTree(env).reqs.length, nAll, "בלי תיקייה כפולה"); assert.equal(old.files.length, filesBefore, "שום תוכן לא אבד ולא הוכפל");
});

test("גיבוי מלא — דחייה מוקדמת לפי תקציב הכתיבות והנפח (שעתי ויומי): בקשה שאינה זכורה — rate באפס קריאות; בקשה זכורה — 3-4 קריאות, ו-'same' עדיין מתקבל; מנהל פטור; אחרי האיפוס הכול חוזר בלי כפילות", () => {
  for (const [key, limit, re, daily] of [["BACKUP_MAX_WRITES_PER_HOUR", 2, /שעתית/, false], ["BACKUP_MAX_WRITES_PER_DAY", 2, /יומית/, true], ["BACKUP_MAX_BYTES_PER_HOUR", 10, /שעתית/, false], ["BACKUP_MAX_BYTES_PER_DAY", 10, /יומית/, true]]) {
    const w = bkWorld(), { env } = w; setCfg(env, key, limit); if (daily) { bkMidday(env); w.dave = bkRelog(env, "dave"); w.admin = bkAdminLogin(env); w.day = ilDay(env); }
    assert.ok(w.req(w.admin, { rid: newRid(), who: "פתיחת עץ" }).ok);
    assert.equal(w.req(w.dave, { name: "a.txt", b64: b64("12345") }).status, "created", key); assert.equal(w.req(w.dave, { name: "b.txt", b64: b64("67890") }).status, "created", key);
    const cost = over => bkCost(env, () => w.req(w.dave, over));
    // בקשה זכורה: צריך לאמת את התיקייה ולבדוק 'same' לפני שמחליטים, ולכן 3 קריאות (4 כשיש קובץ באותו שם) — קבוע
    const fresh = cost({ name: "c.txt", b64: b64("abcde") }); assert.equal(fresh.r.error, "rate", key); assert.match(fresh.r.message, re, key); assert.equal(fresh.n, 3, key + " " + JSON.stringify(fresh.by));
    const ver = cost({ name: "a.txt", b64: b64("zzzzz") }); assert.equal(ver.r.error, "rate", key); assert.equal(ver.n, 4, key + " " + JSON.stringify(ver.by));
    const same = cost({ name: "a.txt", b64: b64("12345") }); assert.equal(same.r.status, "same", key + ": 'same' אינו כתיבה — לא נספר ולא נחסם"); assert.equal(same.n, 4);
    // בקשה שאינה זכורה: נדחית לפני כל קריאת דרייב — חדשה או ישנה שהזיכרון שלה נגרע (גם כשהקובץ זהה)
    const nw = cost({ rid: newRid(), name: "c.txt", b64: b64("abcde") }); assert.equal(nw.r.error, "rate", key); assert.match(nw.r.message, re); assert.equal(nw.n, 0, key + " " + JSON.stringify(nw.by));
    bkForgetMemo(env, w.rid); bkForgetOwner(env, w.rid);
    const old = cost({ name: "a.txt", b64: b64("12345") }); assert.equal(old.r.error, "rate", key + ": מגבלה מתועדת — 'same' מובטח בתקרה רק לבקשה זכורה"); assert.equal(old.n, 0, key);
    const foldersN = bkTree(env).reqs.length; assert.equal(foldersN, 2, "פתיחת עץ + הבקשה; לא נוצר דבר");
    const ad = bkCost(env, () => w.req(w.admin, { rid: newRid(), who: "מנהל", name: "c.txt", b64: b64("abcde") })); assert.equal(ad.r.status, "created", key + " מנהל פטור"); assert.ok(ad.n > 0);
    // איפוס (שעה / יום): הבקשה הישנה נמצאת לפי השם ו-'same' חוזר, בלי תיקייה כפולה
    env.advance(daily ? 24 * 3600 * 1000 : 3601 * 1000); w.dave = bkRelog(env, "dave");
    const back = bkCost(env, () => w.req(w.dave, { name: "a.txt", b64: b64("12345") })); assert.equal(back.r.status, "same", key + " " + JSON.stringify(back.r)); assert.ok(back.by.getFoldersByName > 0);
    assert.equal(bkTree(env).reqs.filter(f => JSON.parse(f.description).rid === w.rid).length, 1, key + ": תיקייה אחת ל-rid");
  }
});

test("גיבוי מלא — הצפה (ההדגמה מהסקירה): 300 קריאות עם rid חדש בכל אחת, כל 20 השמות תפוסים — חיפוש שם רק לתיקיות שהתקציב מתיר (BACKUP_MAX_NEW_FOLDERS_PER_HOUR), כל קריאה אחריהן בלי קריאת דרייב; סך השעה חסום; מטיס אחר לא נחסם", () => {
  const w = bkWorld(), { env } = w, cfg = bkCfg(env), CAP = cfg.BACKUP_MAX_NEW_FOLDERS_PER_HOUR, BOUND = bkBound(cfg);
  assert.equal(CAP, 60); assert.ok(w.req(w.admin, { rid: newRid(), who: "פתיחת עץ" }).ok); bkSaturate(env, w, "ארגון קורבן");
  const res = []; for (let i = 0; i < cfg.BACKUP_MAX_CALLS_PER_HOUR; i++) { const c = bkCost(env, () => w.req(w.eve, { rid: newRid(), who: "ארגון קורבן", name: "x.txt", b64: b64("x" + i) })); res.push({ ok: !!c.r.ok, err: c.r.error, n: c.n }); }
  const made = res.filter(x => x.ok), rated = res.filter(x => x.err === "rate");
  assert.equal(made.length, CAP, "נוצרו בדיוק עד התקרה"); assert.equal(rated.length, res.length - CAP, "כל השאר rate"); assert.ok(rated.every(x => x.n === 0), "דחיות: אפס קריאות דרייב");
  assert.ok(made.every(x => x.n <= BOUND), "כל יצירה חסומה: " + Math.max(...made.map(x => x.n)));
  const total = res.reduce((s, x) => s + x.n, 0); assert.ok(total <= CAP * BOUND, "סך קריאות הדרייב בשעה: " + total + " ≤ " + CAP * BOUND);
  assert.ok(total < (res.length * 41) / 2, "פחות ממחצית מהעלות כשכל אחת מ-300 הקריאות הייתה חיפוש מלא: " + total);
  const claim = /כ-([\d,]+) קריאות דרייב בשעה במקום כ-([\d,]+)/.exec(bkSection(bkReadme())); assert.ok(claim, "ה-README מצטט את המדידה (כ-N קריאות דרייב בשעה במקום כ-M)");
  assert.ok(Math.abs(total - Number(claim[1].replace(/,/g, ""))) <= 0.1 * total, "המספר ב-README (" + claim[1] + ") תואם את המדידה (" + total + ")");
  assert.equal(w.req(w.eve, { rid: newRid() }).error, "rate", "הקריאה ה-301 נדחית (תקרת הקריאות)");
  const victim = bkCost(env, () => w.req(w.dave, { rid: newRid(), who: "אחר לגמרי" })); assert.equal(victim.r.status, "created"); assert.ok(victim.n <= BOUND);
});

test("גיבוי מלא — עלות כל סוג דחייה כפי שה-README מתעד אותה (בלי 'אפס קריאות' כללי): נמדד מול טבלת העלויות ב-README", () => {
  const sec = bkSection(bkReadme()), cfg0 = bkCfg(makeEnv()), BOUND = bkBound(cfg0);
  const tbl = (sec.split("| דחייה | קריאות דרייב |")[1] || "").split("\n\n")[0].split("\n").filter(l => l.startsWith("| ") && !l.startsWith("| ---")).map(l => l.split("|").map(x => x.trim()).filter(Boolean));
  assert.equal(tbl.length, 7, "שבע שורות בטבלת העלויות");
  const row = key => { const r = tbl.filter(c => c[0].includes(key)); assert.equal(r.length, 1, "שורה ב-README: " + key); return { label: r[0][0], nums: (r[0][1].match(/\d+/g) || []).map(Number) }; };
  const R = { calls: row("תקרת הקריאות לשעה"), bad: row("קלט פסול"), bko: row("מבעלות המטמון"), unrem: row("בבקשה שאינה זכורה"), memo: row("מהזיכרון, אחרי שהמטמון פג"), rem: row("בבקשה זכורה"), walk: row("אחרי חיפוש שם") };
  // 1. תקרת הקריאות
  { const w = bkWorld(), { env } = w; setCfg(env, "BACKUP_MAX_CALLS_PER_HOUR", 1); assert.ok(w.req(w.dave).ok); const c = bkCost(env, () => w.req(w.dave)); assert.equal(c.r.error, "rate"); assert.deepEqual(R.calls.nums, [c.n]); assert.equal(c.n, 0); }
  // 2. קלט פסול (כל אחד משלושת הסוגים) ו-3. forbidden מבעלות המטמון
  { const w = bkWorld(), { env } = w; assert.ok(w.req(w.dave).ok);
    const bad = [{ rid: "xx" }, { day: "1999-01-01" }, { name: "x.exe" }].map(o => bkCost(env, () => w.req(w.dave, o))); assert.deepEqual(bad.map(c => c.r.error), ["bad_rid", "bad_day", "bad_file"]); assert.deepEqual(R.bad.nums, [0]); assert.ok(bad.every(c => c.n === 0));
    const fb = bkCost(env, () => w.req(w.eve, { who: "אחר" })); assert.equal(fb.r.error, "forbidden"); assert.deepEqual(R.bko.nums, [fb.n]); assert.equal(fb.n, 0);
    // 5. forbidden מהזיכרון (המטמון פג)
    env.advance(7 * 3600 * 1000); const eve = bkRelog(env, "eve"), fm = bkCost(env, () => w.req(eve, { who: "אחר" })); assert.equal(fm.r.error, "forbidden"); assert.deepEqual(R.memo.nums, [fm.n]); assert.equal(fm.n, 2, JSON.stringify(fm.by)); }
  // 4. rate בבקשה שאינה זכורה: אין רשומה (0); תיקייה שבפח (1); רשומה שה-rid בתיאורה אחר (2)
  { const w = bkWorld(), { env } = w; setCfg(env, "BACKUP_MAX_NEW_FOLDERS_PER_HOUR", 1); const r1 = newRid(); assert.ok(w.req(w.dave, { rid: r1 }).ok);
    const nm = bkCost(env, () => w.req(w.dave, { rid: newRid() })); assert.equal(nm.r.error, "rate"); assert.equal(nm.n, 0);
    const d1 = bkTree(env).reqs[0]; d1.trashed = true; const tr = bkCost(env, () => w.req(w.dave, { rid: r1, name: "ב.txt" })); assert.equal(tr.r.error, "rate"); assert.equal(tr.n, 1); d1.trashed = false;
    const other = bkSeed(env, bkTree(env).regs[0].id, "אחרת", "d".repeat(20)), k = sha(r1).slice(0, 24); bkCache(env).put("bkf:" + k, other.id, 21600);
    const mm = bkCost(env, () => w.req(w.dave, { rid: r1, name: "ב.txt" })); assert.equal(mm.r.error, "rate"); assert.equal(mm.n, 2, JSON.stringify(mm.by));
    assert.deepEqual(R.unrem.nums, [nm.n, tr.n, mm.n]); }
  // 6. בבקשה זכורה: תקציב כתיבות (rate) ותקרת תיקייה (backup_full) — 3, ו-4 כשיש קובץ באותו שם
  for (const [key, val, err] of [["BACKUP_MAX_WRITES_PER_HOUR", 1, "rate"], ["BACKUP_MAX_FILES", 1, "backup_full"]]) {
    const w = bkWorld(), { env } = w; setCfg(env, key, val); assert.ok(w.req(w.dave).ok);
    const a = bkCost(env, () => w.req(w.dave, { name: "ב.txt", b64: b64("x") })), b = bkCost(env, () => w.req(w.dave, { b64: b64("שונה") }));
    assert.equal(a.r.error, err, key); assert.equal(b.r.error, err, key); assert.deepEqual(R.rem.nums, [a.n, b.n], key); assert.deepEqual([a.n, b.n], [3, 4], key + " " + JSON.stringify([a.by, b.by]));
  }
  // 7. אחרי חיפוש שם: forbidden (התיקייה של הבעלים רחוקה ברשימה, בלי זיכרון) ו-backup_full (כל השמות תפוסים, גם שם הגלישה) — חסום ב-(BACKUP_MAX_CANDIDATES+1)*(1+BACKUP_MAX_SAME_NAME)+15
  { const w = bkWorld(), { env } = w; assert.ok(w.req(w.dave, { who: "קורבן" }).ok); bkForgetMemo(env, w.rid); bkForgetOwner(env, w.rid);
    const reg = bkTree(env).regs[0], mine = bkTree(env).reqs[0], base = bkName("קורבן", w.day); mine.name = base + " (20)"; for (let i = 1; i < 20; i++) bkSeed(env, reg.id, i === 1 ? base : base + " (" + i + ")", "c".repeat(20) + i);
    const fb = bkCost(env, () => w.req(w.eve, { who: "קורבן" })); assert.equal(fb.r.error, "forbidden"); assert.ok(fb.n > 0 && fb.n <= BOUND, "forbidden אחרי חיפוש: " + fb.n);
    const rid2 = newRid(); bkSeed(env, reg.id, base + " [" + rid2.slice(0, 8) + "]", "b".repeat(20)); const full = bkCost(env, () => w.req(w.dave, { rid: rid2, who: "קורבן" })); assert.equal(full.r.error, "backup_full"); assert.ok(full.n <= BOUND, "backup_full: " + full.n);
    assert.deepEqual(R.walk.nums, [BOUND]); }
  assert.equal(BOUND, 99, "(20+1)*(1+3)+15");
});

test("גיבוי מלא — נעילת הבעלים (מגבלה מתועדת, נעולה בבדיקה): דליפת rid + זיכרון נגרע + בעלות מטמון פגה + who אחר ← תיקיית התוקף נזכרת כתיקיית ה-rid והבעלים מקבל forbidden; שום דבר לא אובד, אף חשבון לא נוגע בתיקיית האחר, בקשה חדשה עובדת, והנעילה נגמרת כשהרשומות נעלמות", () => {
  const w = bkWorld(), { env } = w; assert.ok(w.req(w.dave, { who: "דני", name: "של-הבעלים.txt", b64: b64("של דני") }).ok); const D = bkTree(env).reqs[0];
  const snap = f => JSON.stringify([f.description, f.files.map(x => [x.name, x.description, x.trashed, x.bytes.toString("hex")])]); const snapD = snap(D);
  bkForgetMemo(env, w.rid); bkForgetOwner(env, w.rid);                    // הרשומה נגרעה (או נמחקו מאפייני הסקריפט) והמטמון פג
  const hit = w.req(w.eve, { who: "אחר", name: "של-התוקף.txt", b64: b64("של איב") }); assert.equal(hit.status, "created", "בלי שום זיכרון — תיקייה נפרדת לתוקף");
  const E = bkTree(env).reqs.find(f => f.id !== D.id); assert.deepEqual([JSON.parse(E.description).rid, JSON.parse(E.description).acct], [w.rid, "eve"]); assert.equal(snap(D), snapD, "תיקיית הבעלים לא נגעה");
  assert.equal(bkMemoProp(env)[sha(w.rid).slice(0, 16)][0], E.id, "הזיכרון זוכר את תיקיית התוקף"); assert.equal(bkCache(env).get("bko:" + sha(w.rid).slice(0, 24)), "eve");
  // הנעילה: כל קריאה של הבעלים נדחית — קודם מהמטמון (בלי דרייב), ואחרי שהמטמון פג — מהזיכרון (2 קריאות)
  const lock1 = bkCost(env, () => w.req(w.dave, { who: "דני", name: "אחרי.txt", b64: b64("d2") })); assert.equal(lock1.r.error, "forbidden"); assert.equal(lock1.n, 0);
  env.advance(7 * 3600 * 1000); const dave = bkRelog(env, "dave"), eve = bkRelog(env, "eve");
  const lock2 = bkCost(env, () => w.req(dave, { who: "דני", name: "אחרי.txt", b64: b64("d2") })); assert.equal(lock2.r.error, "forbidden"); assert.equal(lock2.n, 2, JSON.stringify(lock2.by));
  assert.equal(w.req(dave, { who: "דני", name: "של-הבעלים.txt", b64: b64("של דני") }).error, "forbidden", "גם הקובץ שכבר מגובה ('same' לולא הנעילה) נחסם: הבעלים לא מגיע לתיקייה שלו דרך הבקשה הזו");
  // לא אבד דבר ולא נחצה גבול: הבעלים לא כתב אצל התוקף, התוקף ממשיך לכתוב רק אצל עצמו (ולא אצל הבעלים)
  assert.equal(snap(D), snapD); assert.deepEqual(liveFiles(E).map(x => x.name), ["של-התוקף.txt"]); assert.ok(!bkAllFiles(env).some(x => x.file.name === "אחרי.txt"), "הקובץ של הבעלים לא נכתב לשום מקום");
  assert.equal(w.req(eve, { who: "אחר", name: "עוד-של-התוקף.txt", b64: b64("עוד") }).status, "created"); assert.equal(snap(D), snapD, "התוקף לא הגיע לתיקיית הבעלים");
  assert.deepEqual(liveFiles(D).map(x => x.name), ["של-הבעלים.txt"]);
  // התיקון לבעלים: בקשה חדשה (rid חדש) עובדת כרגיל
  const fresh = w.req(dave, { rid: newRid(), who: "דני", name: "בקשה-חדשה.txt", b64: b64("חדש") }); assert.equal(fresh.status, "created"); assert.equal(fresh.folder, bkName("דני", w.day));
  // הנעילה נגמרת כששתי השכבות נעלמות (הרשומה נגרעה / המטמון פג): הבעלים נמצא לפי השם, התיקייה שלו, בלי תיקייה חדשה ובלי לגעת בתיקיית התוקף
  bkForgetMemo(env, w.rid); bkForgetOwner(env, w.rid); const snapE = snap(E), n = bkTree(env).reqs.length;
  const back = w.req(dave, { who: "דני", name: "אחרי.txt", b64: b64("d2") }); assert.equal(back.status, "created", JSON.stringify(back)); assert.ok(liveFiles(D).some(x => x.name === "אחרי.txt"), "נכתב לתיקיית הבעלים"); assert.equal(snap(E), snapE); assert.equal(bkTree(env).reqs.length, n);
});

test("גיבוי מלא — BACKUP_GAP_TOLERANCE נספר ברצף: שם תפוס מאפס את הספירה (חסר, תפוס, חסר, תפוס, חסר ← תיקיית ה-rid בשם השישי נמצאת), ושלושה שמות חסרים ברצף עוצרים את החיפוש", () => {
  const w = bkWorld(), { env } = w, cfg = bkCfg(env); assert.equal(cfg.BACKUP_GAP_TOLERANCE, 2); assert.ok(w.req(w.admin, { rid: newRid(), who: "פתיחת עץ" }).ok);
  const reg = bkTree(env).regs[0], base = bkName("דני כהן", w.day), nm = i => (i === 1 ? base : base + " (" + i + ")");
  // חסר, תפוס, חסר, תפוס, חסר, [rid]: כל פער בודד קצר מהסבולת
  bkSeed(env, reg.id, nm(2), "a".repeat(20)); bkSeed(env, reg.id, nm(4), "b".repeat(20)); const mine = bkSeed(env, reg.id, nm(6), w.rid, "dave");
  const before = bkTree(env).reqs.length; env.driveCalls.reset(); const r = w.req(w.dave, { name: "בפער.txt", b64: b64("א") });
  assert.equal(r.status, "created", JSON.stringify(r)); assert.ok(mine.files.some(f => f.name === "בפער.txt"), "נכתב לתיקיית ה-rid (השישית)"); assert.equal(bkTree(env).reqs.length, before, "לא נוצרה תיקייה כפולה בשם החסר הראשון");
  assert.equal(env.driveCalls.by.getFoldersByName, 6, "ששה שמות נבדקו, בלי לעצור באמצע");
  // שלושה חסרים ברצף (הסבולת 2): החיפוש נעצר בשם הרביעי ואינו מגיע לשם החמישי — בקשה שאינה זכורה נפתחת בשם החסר הראשון (מגבלה מתועדת)
  const v = bkWorld(), { env: e2 } = v; assert.ok(v.req(v.admin, { rid: newRid(), who: "פתיחת עץ" }).ok);
  const reg2 = bkTree(e2).regs[0]; bkSeed(e2, reg2.id, nm(1), "a".repeat(20)); const far = bkSeed(e2, reg2.id, nm(5), v.rid, "dave"), n2 = bkTree(e2).reqs.length; e2.driveCalls.reset();
  const r2 = v.req(v.dave, { name: "רחוק.txt", b64: b64("ב") }); assert.equal(r2.status, "created"); assert.equal(e2.driveCalls.by.getFoldersByName, 4, "שם ראשון תפוס + שלושה חסרים ברצף"); assert.equal(far.files.length, 0, "תיקיית ה-rid הרחוקה לא נמצאה"); assert.equal(bkTree(e2).reqs.length, n2 + 1);
  assert.ok(bkTree(e2).reqs.some(f => f.name === nm(2) && JSON.parse(f.description).rid === v.rid), "נוצרה בשם החסר הראשון");
});

test("גיבוי מלא — מפתח זיכרון הרישום כולל את ROOT_FOLDER_ID: שינוי התיקייה הראשית יוצר עץ חדש לצד ההורה החדש, ואם העץ הקיים נמצא כעת בתוך עץ הבקשות — נכשל סגור במקום להשתמש בו", () => {
  const w = bkWorld(), { env } = w; assert.ok(w.req(w.dave, { rid: newRid() }).ok); assert.equal(bkTree(env).roots[0].parent, "MYDRIVE");
  // א. התיקייה הראשית החדשה יושבת תחת הורה אחר ← עץ חדש שם (הרישום הישן בהורה הישן אינו משמש), והישן לא נגע
  env.folders.PB = { id: "PB", name: "אחסון ב", parent: null, files: [], description: "" }; env.folders.ROOT_B = { id: "ROOT_B", name: "בקשות ב", parent: "PB", files: [], description: "" };
  const oldRegs = bkTree(env).regs.map(f => f.id), oldReqs = bkTree(env).reqs.length; setCfg(env, "ROOT_FOLDER_ID", "ROOT_B"); const rb = newRid(); assert.ok(w.req(w.dave, { rid: rb }).ok);
  const t = bkTree(env), regB = t.regs.find(f => !oldRegs.includes(f.id)); assert.ok(regB, "נוצר רישום חדש"); assert.equal(env.folders[env.folders[regB.id].parent].parent, "PB", "העץ החדש תחת ההורה של ROOT_B");
  assert.ok(t.reqs.some(f => f.parent === regB.id && JSON.parse(f.description).rid === rb), "הבקשה החדשה בעץ החדש"); assert.equal(t.reqs.filter(f => oldRegs.includes(f.parent)).length, oldReqs, "העץ הישן לא קיבל דבר");
  // חזרה להגדרה הראשונה: העץ הראשון נמצא ונעשה בו שימוש (אותו מפתח), בלי עץ שלישי
  setCfg(env, "ROOT_FOLDER_ID", "ROOT"); assert.ok(w.req(w.dave, { rid: newRid() }).ok); assert.equal(bkTree(env).regs.length, 2, "שני עצים בלבד");
  // ב. בטיחות: ROOT_FOLDER_ID משתנה כך שהעץ הקיים נמצא בתוך עץ הבקשות (התיקייה הראשית היא שורש הדרייב שבו הוא יושב) ← בלי ROOT במפתח הרישום הישן היה בשימוש וגיבויים נכתבים לעץ הבקשות; עם ROOT — נכשל סגור
  const x = bkWorld(), { env: e2 } = x; assert.ok(x.req(x.dave, { rid: newRid() }).ok); const nFolders = Object.keys(e2.folders).length; setCfg(e2, "ROOT_FOLDER_ID", "MYDRIVE");
  const bad = x.req(x.dave, { rid: newRid() }); assert.equal(bad.error, "backup_failed", JSON.stringify(bad)); assert.equal(Object.keys(e2.folders).length, nFolders, "לא נוצרה אף תיקייה"); assert.ok(e2.logs.some(l => /backup_parent/.test(l)), "נרשם ביומן ההרצה");
});

test("גיבוי מלא — ברירות המחדל של התקרות נעולות (300 קריאות / 200 כתיבות לשעה / 1000 ביום / 60 תיקיות חדשות לשעה) ושוות לכל מספר שה-README מציין לאותו קבוע", () => {
  const cfg = bkCfg(makeEnv());
  for (const [k, v] of [["BACKUP_MAX_CALLS_PER_HOUR", 300], ["BACKUP_MAX_WRITES_PER_HOUR", 200], ["BACKUP_MAX_WRITES_PER_DAY", 1000], ["BACKUP_MAX_NEW_FOLDERS_PER_HOUR", 60]]) assert.strictEqual(cfg[k], v, k + " — ברירת המחדל ב-Code.gs");
  const sec = bkSection(bkReadme()), cell = s => s.startsWith("`") ? s.slice(1, -1) : s === "ריק" ? "" : /MB$/.test(s) ? parseFloat(s) * 1048576 : Number(s);
  const seen = {}; for (const m of sec.matchAll(/`(BACKUP_[A-Z0-9_]+)`\s*=\s*(`[^`]*`|ריק|\d[\d.]*(?:MB)?)/g)) (seen[m[1]] ||= []).push(cell(m[2]));
  for (const [k, vals] of Object.entries(seen)) { assert.ok(k in cfg, "README מזכיר קבוע שאינו קיים: " + k); for (const v of vals) assert.strictEqual(v, cfg[k], "README: " + k + " = " + JSON.stringify(v) + ", בקוד: " + JSON.stringify(cfg[k])); }
  const all = Object.keys(cfg).filter(k => k.startsWith("BACKUP_")); assert.equal(all.length, 21, "כל קבועי הגיבוי: " + all.join(","));
  const list = (sec.split("**קבועים (`CFG`):**")[1] || "").split("\n")[0], inList = {}; for (const m of list.matchAll(/`(BACKUP_[A-Z0-9_]+)`\s*=\s*(`[^`]*`|ריק|\d[\d.]*(?:MB)?)/g)) inList[m[1]] = cell(m[2]);
  assert.deepEqual(Object.keys(inList).sort(), all.sort(), "רשימת הקבועים ב-README = כל קבועי BACKUP_ שב-CFG"); for (const k of all) assert.strictEqual(inList[k], cfg[k], "ברשימת הקבועים: " + k);
  // הנוסחה של חסם הקריאות (README) מחושבת מהקבועים: (BACKUP_MAX_CANDIDATES + 1) × (1 + BACKUP_MAX_SAME_NAME) + 15
  assert.ok(new RegExp("\\(BACKUP_MAX_CANDIDATES \\+ 1\\) × \\(1 \\+ BACKUP_MAX_SAME_NAME\\) \\+ 15` = " + bkBound(cfg) + "\\b").test(sec), "חסם החיפוש ב-README = " + bkBound(cfg));
  // התקרה המבנית לשעה למשתמש (README, "ביצועים"): BACKUP_MAX_NEW_FOLDERS_PER_HOUR × חסם החיפוש + (BACKUP_MAX_CALLS_PER_HOUR − BACKUP_MAX_NEW_FOLDERS_PER_HOUR) × 10
  { const cap = cfg.BACKUP_MAX_NEW_FOLDERS_PER_HOUR, rest = cfg.BACKUP_MAX_CALLS_PER_HOUR - cap, worst = cap * bkBound(cfg) + rest * 10;
    assert.ok(sec.includes(cap + " בקשות חדשות × עד " + bkBound(cfg) + " + " + rest + " קריאות אחרות × עד 10 = " + worst.toLocaleString("en-US") + " קריאות דרייב"), "התקרה המבנית ב-README מחושבת מהקבועים: " + worst); }
});

test("גיבוי מלא — README: שני הטענות הכוזבות תוקנו (דחייה 'חינם', וכתיבה לדרייב 'רק לתיקיית הבקשות'), ומגבלת נעילת הבעלים מתועדת עם המחיר והסיבה שאין הקלה בקוד", () => {
  const readme = bkReadme(), sec = bkSection(readme);
  assert.ok(!/קריאה שנדחתה[^\n]*אפס קריאות דרייב/.test(sec), "אין עוד 'כל דחייה — אפס קריאות דרייב'");
  const line = readme.split("\n").find(l => l.includes("כתיבה לדרייב אפשרית")); assert.ok(line, "השורה קיימת"); assert.ok(!/רק לתוך תיקיית הבקשות/.test(line), "הניסוח הישן הוסר");
  for (const w of ["ROOT_FOLDER_ID", "backupFile", "גיבוי 01012027", "בלי מחיקה"]) assert.ok(line.includes(w), "השורה מזכירה את עץ הגיבוי ואת ה-ROOT: " + w);
  // מגבלת נעילת הבעלים: הפסקה עצמה (לא "מופיע איפשהו בסעיף") — המצב, המחיר לתוקף, מה לא קורה, והפתרון לבעלים; ופסקת המשנה שמסבירה למה אין הקלה בקוד
  const para = sec.split("\n").find(l => l.startsWith("- **מגבלה מתועדת (2) — נעילת הבעלים:**")); assert.ok(para, "פסקת נעילת הבעלים קיימת");
  for (const w of ["96 ביט", "forbidden", "בקשה חדשה", "שום דבר לא אובד", "הדף מוריד רק אחרי גיבוי מוצלח", "`rid` אקראי"]) assert.ok(para.includes(w), "בפסקת נעילת הבעלים: " + w);
  const why = sec.split("\n").find(l => l.includes("למה אין בקוד הקלה")); assert.ok(why, "פסקת 'למה אין בקוד הקלה' קיימת"); for (const w of ["אינדקס `rid`", "`acct`", "לא נוסף"]) assert.ok(why.includes(w), "בפסקת ההחלטה: " + w);
  assert.ok(sec.includes("לפני כל חיפוש שם"), "בסעיף הביצועים: דחייה לפני חיפוש שם");
  assert.ok(!sec.includes("החריג היחיד שאינו מתוקצב הוא חיפוש של בקשה ישנה"), "הטענה הישנה (חיפוש של בקשה ישנה אינו מתוקצב) הוסרה: כל חיפוש שם נספר");
  assert.ok(sec.includes("כל חיפוש שם נספר בתקציב הזה") && sec.includes("רק מנהל (פטור מתקרות הקצב) אינו מתוקצב"), "המשפט המתוקן קיים");
});

test("גיבוי מלא — README: סעיף הגיבוי, סדר הפריסה, הערה משפטית, כל קבועי CFG החדשים עם ערכי ברירת המחדל, ומה שהוחלט", () => {
  const readme = bkReadme();
  const cfg = vm.runInContext("CFG", makeEnv().sandbox), sec = bkSection(readme);
  assert.ok(sec.length > 1500, "קיים סעיף 'גיבוי מלא של כל קובץ': " + sec.length);
  for (const w of ["backupFile", "גיבוי 01012027", "רישום בקשות טיסה", "<שם המבקש> - <מקום> - <dd.mm.yy>", "sha256", "(גרסה N)", "same", "versioned", "created", "bad_rid", "bad_day", "bad_file", "forbidden", "backup_full", "backup_failed", "backup_quota", "rate",
    "לפני שמפרסמים", "Apps Script", "אינו מצורף", "מנהל", "ROOT_FOLDER_ID", "requestFolder_", "מטמון", "ללא מחיקה", "mime"]) assert.ok(sec.includes(w), "בסעיף הגיבוי: " + w);
  for (const [k, v] of [["BACKUP_FOLDER_NAME", "גיבוי 01012027"], ["BACKUP_REGISTRY_NAME", "רישום בקשות טיסה"], ["BACKUP_WHO_MAX", "60"], ["BACKUP_DAYS_BACK", "3"], ["BACKUP_DAYS_FWD", "1"], ["BACKUP_MAX_CANDIDATES", "20"], ["BACKUP_MAX_FILES", "300"],
    ["BACKUP_MAX_BYTES", "400MB"], ["BACKUP_MAX_NEW_FOLDERS_PER_HOUR", "60"], ["BACKUP_MAX_BYTES_PER_HOUR", "600MB"], ["BACKUP_MAX_BYTES_PER_DAY", "1500MB"],
    ["BACKUP_GAP_TOLERANCE", "2"], ["BACKUP_MAX_SAME_NAME", "3"], ["BACKUP_VERSION_PROBES", "5"], ["BACKUP_MAX_CALLS_PER_HOUR", "300"], ["BACKUP_MAX_WRITES_PER_HOUR", "200"], ["BACKUP_MAX_WRITES_PER_DAY", "1000"],
    ["BACKUP_MEMO_MAX", "100"], ["BACKUP_MEMO_DAYS", "7"]]) {
    assert.ok(k in cfg, k + " קיים ב-CFG"); assert.ok(new RegExp("`" + k + "`[^·.]{0,12}= `?" + v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(sec), "README מציין את ברירת המחדל של " + k + " (" + v + ")");
  }
  assert.equal(cfg.BACKUP_MAX_BYTES, 400 * 1048576); assert.equal(cfg.BACKUP_MAX_BYTES_PER_HOUR, 600 * 1048576); assert.equal(cfg.BACKUP_MAX_BYTES_PER_DAY, 1500 * 1048576);
  assert.ok(/מבנה הדרייב/.test(readme) && readme.split("## מבנה הדרייב")[1].split("\n## ")[0].includes("גיבוי 01012027"), "מבנה הדרייב מזכיר את עץ הגיבוי");
  assert.ok(!/features.*backup|"backup"/.test(sec) || /אינו מדווח|לא נוסף/.test(sec), "ההחלטה על features מתועדת");
  // שיתוף: הקוד לא מבטיח "בעל הדרייב בלבד"; קיימת בדיקת שיתוף חובה בפריסה, ומוסבר איפה מגדירים הורה פרטי
  assert.ok(cfg.BACKUP_PARENT_FOLDER_ID === "", "ברירת המחדל של BACKUP_PARENT_FOLDER_ID ריקה");
  assert.ok(/`BACKUP_PARENT_FOLDER_ID`[^\n]{0,40}ריק/.test(sec), "README מציין שברירת המחדל של BACKUP_PARENT_FOLDER_ID ריקה");
  for (const w of ["בדיקת שיתוף", "BACKUP_PARENT_FOLDER_ID: '<המזהה>'", "ניהול גישה", "גישה כללית", "תיקיית ההורה", "Shared Drive", "לפני הבקשה הראשונה"]) assert.ok(sec.includes(w), "בדיקת השיתוף בפריסה: " + w);
  assert.ok(!/בעל הדרייב בלבד/.test(readme.replace('אין לראות ב"בעל הדרייב בלבד" עובדה', "")) && !/כרגע: בעל הדרייב/.test(readme), "README אינו טוען 'בעל הדרייב בלבד' כעובדה (מופיע רק בניסוח שמכחיש זאת)");
  assert.ok(/אין לראות ב"בעל הדרייב בלבד" עובדה/.test(sec), "README אומר במפורש שזו אינה עובדה אלא תוצאת ההגדרות");
  // מספור גרסאות בלי סריקה, אי-דטרמיניזם של ה-DOCX, זיכרון rid, חלון חטיפה, פער בפח, איחור אינדקס, חסמי ביצועים
  for (const w of ["אינו דטרמיניסטי", "עשויות אפוא להיבדל בבייטים", "core.xml", "BKM", "BKREG", "Script Properties", "CacheService", "getFolderById", "זהות הבקשה", "BACKUP_GAP_TOLERANCE", "איחור", "מונה התיקייה", "אינם רצופים",
    "BACKUP_VERSION_PROBES", "BACKUP_MAX_CALLS_PER_HOUR", "BACKUP_MAX_WRITES_PER_HOUR", "BACKUP_MAX_WRITES_PER_DAY", "הנעילה", "נעילת הסקריפט", "99"]) assert.ok(sec.includes(w), "בסעיף הגיבוי: " + w);
  const props = (readme.split("Script Properties")[1] || "");
  assert.ok(/`BKM`/.test(readme) && /`BKREG`/.test(readme) && props.length > 0, "BKM / BKREG מתועדים ברשימת ה-Script Properties");
});

/* ===== תיקוני הסקירה הסופית של שרת הגיבוי: סדר החיוב, שינוי שם של כל הקבצים באותו שם, base64 תקני, doPost (מפתחות שרשרת האב וגוף שאינו אובייקט), ו-README של העדכון ===== */
const bkPost = (env, contents) => JSON.parse(vm.runInContext("doPost", env.sandbox)({ postData: { contents } }).text);
// מצב החיוב של משתמש: מוני השעה (מטמון: bkw = כתיבות, bup = בייטים), מוני היום (Script Properties 'BK:') ומוני תיקיית הבקשה הראשונה בעץ (תיאור: n, b, v)
const bkCharge = (env, name) => {
  const uh = sha(name).slice(0, 16), hour = Math.floor(env.now() / 3600000), c = bkCache(env), bk = env.props["BK:" + uh] ? JSON.parse(env.props["BK:" + uh]) : {}, req = bkTree(env).reqs[0];
  const m = req ? JSON.parse(req.description) : null;
  return { wh: Number(c.get("bkw:" + uh + ":" + hour)) || 0, h: Number(c.get("bup:" + uh + ":" + hour)) || 0, d: bk.b || 0, wd: bk.w || 0, meta: m ? { n: m.n, b: m.b, v: m.v } : null };
};

test("doPost — פעולה היא מפתח עצמי של ACTIONS בלבד: constructor / toString / __proto__ ושאר מפתחות שרשרת האב ← bad_action נקי (בלי הד של הבקשה); ערך שאינו טקסט אינו שם פעולה; כל פעולה אמיתית עדיין מוכרת", () => {
  const { env, token } = bootstrapped();
  for (const a of ["constructor", "toString", "__proto__", "hasOwnProperty", "valueOf", "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "__lookupSetter__"])
    for (const extra of [{}, { token }]) assert.deepEqual(env.call({ action: a, ...extra }), { ok: false, error: "bad_action", message: "bad_action" }, a);
  // ערך שאינו טקסט (מערך עם "login" היה הופך לשם פעולה בהמרה לטקסט): נדחה, ואין כניסה
  for (const a of [["login"], { toString: "login" }, 5, true, null, ""]) { const r = env.call({ action: a, user: "itzik", pass: PASS }); assert.equal(r.error, "bad_action", JSON.stringify(a)); assert.equal(r.token, undefined, JSON.stringify(a)); }
  assert.equal(bkPost(env, '{"__proto__":{"action":"login"},"user":"itzik","pass":"' + PASS + '"}').error, "bad_action", "__proto__ כמפתח בגוף אינו פעולה");
  const fresh = bootstrapped().env, names = vm.runInContext("Object.keys(ACTIONS)", fresh.sandbox);
  assert.ok(names.length > 20 && names.includes("backupFile") && names.includes("login") && names.includes("saveFile"), "רשימת הפעולות: " + names.length);
  for (const n of names) assert.notEqual(fresh.call({ action: n }).error, "bad_action", "פעולה אמיתית: " + n);
});

test("doPost — גוף שאינו אובייקט (null / מערך / מספר / טקסט / בוליאני) ← bad_request מקודד, בלי הודעת מנוע גולמית; הנעילה משתחררת; JSON שבור וגוף ריק כמו קודם", () => {
  const { env } = bootstrapped(); env.lock.strict = true;
  const post = c => vm.runInContext("doPost", env.sandbox)(c === undefined ? undefined : { postData: { contents: c } }).text;
  for (const c of ["null", "[]", "[1,2]", '["login"]', '[{"action":"login"}]', "0", "5", '"x"', "true", "false"]) {
    const t = post(c); assert.deepEqual(JSON.parse(t), { ok: false, error: "bad_request", message: "bad_request" }, c); assert.ok(!/Cannot read|TypeError|undefined/.test(t), "אין הודעת מנוע: " + t);
    assert.equal(env.lock.held, false, "הנעילה שוחררה אחרי " + c);
  }
  assert.equal(JSON.parse(post("{not json")).error, "bad_request");
  for (const c of ["", "{}", '{"action":null}', '{"action":"nope"}']) assert.equal(JSON.parse(post(c)).error, "bad_action", JSON.stringify(c));
  assert.equal(JSON.parse(vm.runInContext("doPost", env.sandbox)({}).text).error, "bad_action", "בלי postData");
  assert.equal(JSON.parse(vm.runInContext("doPost", env.sandbox)().text).error, "bad_action", "בלי אירוע");
  assert.ok(env.call({ action: "login", user: "itzik", pass: PASS }).ok, "אחרי גוף null הכול עובד (הנעילה פנויה)");
});

test("גיבוי מלא — base64 שאורכו אינו כפולה של 4 (גם כשהאלף-בית והריפוד תקינים) ← bad_file דטרמיניסטי: לפני כל פענוח וכל דרייב, בלי חיוב, גם כש-Utilities.base64Decode האמיתי זורק; אורך תקין (עם ריפוד ובלי) עובר", () => {
  const w = bkWorld(), { env } = w, real = env.sandbox.Utilities.base64Decode; let decodes = 0;
  env.sandbox.Utilities.base64Decode = s => { decodes++; if (String(s).length % 4) throw new Error("Illegal base64 length SECRET-b64"); return real(s); };      // כמו האמיתי (שעלול לזרוק): אורך שגוי זורק
  const bad = ["A", "QQ", "QUJ", "QUJDRA", "QUJDRAA", "QUJDRA=", "QQ=", "QUI", "A".repeat(5), "A".repeat(7), "A".repeat(4097), "A".repeat(4098), "A".repeat(4099), "Zm9v".repeat(100) + "Zg", "Zm9v".repeat(100) + "Zg="];
  for (const v of bad) {
    const r = w.req(w.dave, { b64: v }); assert.equal(r.ok, false, v.slice(0, 12) + " " + v.length); assert.equal(r.error, "bad_file", v.length + " " + JSON.stringify(r));
    assert.ok(!/SECRET-b64|Illegal|base64/.test(JSON.stringify(r)), "אין הודעה גולמית: " + JSON.stringify(r));
  }
  assert.equal(decodes, 0, "אף אורך שגוי לא הגיע לפענוח"); assert.equal(env.driveCalls.n, 0, "בלי דרייב"); assert.equal(Object.keys(env.folders).length, 1, "לא נוצרה תיקייה");
  assert.deepEqual(bkCharge(env, "dave"), { wh: 0, h: 0, d: 0, wd: 0, meta: null }, "בלי חיוב");
  assert.equal(env.logs.filter(l => l.includes("SECRET-b64")).length, 0, "גם לא ביומן ההרצה: הדחייה קודמת לפענוח");
  // אורך תקין: ריפוד 0 / 1 / 2 — כל אחד נכתב והבייטים נכונים; כל אחד מפוענח פעם אחת
  for (const [v, text] of [["QUJD", "ABC"], ["QUJDRA==", "ABCD"], ["QUJDREU=", "ABCDE"], ["QUJDREVG", "ABCDEF"]]) assert.ok(w.req(w.dave, { rid: newRid(), b64: v }).ok, v);
  assert.deepEqual(bkAllFiles(env).map(x => x.file.bytes.toString()).sort(), ["ABC", "ABCD", "ABCDE", "ABCDEF"]); assert.equal(decodes, 4);
  // התקרה אינה כפולה של 4: רק אורכים תקינים עד התקרה עוברים
  setCfg(env, "MAX_FILE_B64", 102); assert.ok(w.req(w.dave, { rid: newRid(), b64: "A".repeat(100) }).ok, "100 ≤ 102 וכפולה של 4");
  for (const n of [101, 102, 103, 104]) assert.equal(w.req(w.dave, { rid: newRid(), b64: "A".repeat(n) }).error, "bad_file", "אורך " + n);
});

test("גיבוי מלא — כמה קבצים חיים בשם הרגיל (אינדקס חיפוש מתעכב / קבצים ידניים): כולם עוברים לשם גרסה ייחודי, שום תוכן לא אובד, ורק החדש נשאר בשם הרגיל; מונה הגרסאות מתעדכן; בייטים זהים באחד מהם ← same בלי שינוי שם", () => {
  const w = bkWorld(), { env } = w, T = ["אחד", "שניים", "שלושה", "ארבעה"].map(s => Buffer.from(s));
  assert.equal(w.req(w.dave, { b64: T[0].toString("base64") }).status, "created");
  const dir = bkTree(env).reqs[0];
  for (const i of [1, 2]) dir.files.push({ id: "XD" + i, name: "בקשה.docx", mime: "x", bytes: T[i], trashed: false, description: "" });      // עוד שני קבצים חיים באותו שם, בלי גיבוב
  assert.equal(liveFiles(dir).filter(x => x.name === "בקשה.docx").length, 3, "שלושה בשם הרגיל");
  assert.equal(w.req(w.dave, { b64: T[3].toString("base64") }).status, "versioned");
  const live = liveFiles(dir), plain = live.filter(x => x.name === "בקשה.docx"), others = live.filter(x => x.name !== "בקשה.docx");
  assert.equal(plain.length, 1, "רק אחד בשם הרגיל: " + live.map(x => x.name).join(" | ")); assert.ok(plain[0].bytes.equals(T[3]), "והוא החדש");
  assert.equal(others.length, 3, "שלושת הישנים נשמרו"); assert.equal(new Set(others.map(x => x.name)).size, 3, "בשמות שונים");
  for (const x of others) assert.match(x.name, /^בקשה \(גרסה \d+\)\.docx$/, x.name);
  assert.deepEqual(others.map(x => x.bytes.toString()).sort(), [T[0], T[1], T[2]].map(x => x.toString()).sort(), "כל התכנים הישנים קיימים");
  assert.equal(dir.files.filter(x => x.trashed).length, 0, "שום דבר לא בפח");
  assert.deepEqual(JSON.parse(dir.description), { rid: w.rid, acct: "dave", n: 2, b: T[0].length + T[3].length, v: 3 }, "v = מספר הגרסה הגבוה ביותר שניתן (3 שינויי שם); n/b נספרים רק מה שנכתב");
  // בייטים זהים לאחד מכמה קבצים באותו שם ← same: לא משנים שם ולא כותבים
  const names = live.map(x => x.name).sort(); assert.equal(w.req(w.dave, { b64: T[3].toString("base64") }).status, "same");
  assert.deepEqual(liveFiles(dir).map(x => x.name).sort(), names, "same אינו משנה דבר");
  const extra = Buffer.from("חמישה"); dir.files.push({ id: "XD9", name: "בקשה.docx", mime: "x", bytes: extra, trashed: false, description: "" });
  assert.equal(w.req(w.dave, { b64: extra.toString("base64") }).status, "same", "אחד משני הקבצים בשם הרגיל זהה ← same"); assert.equal(liveFiles(dir).filter(x => x.name === "בקשה.docx").length, 2, "בלי שינוי שם");
});

test("גיבוי מלא — החיוב (כתיבות, בייטים, מוני התיקייה) מיד אחרי יצירת הקובץ ולפני כתיבת הגיבוב: כשל ב-createFile אינו מחויב; כשל בגיבוב (קובץ חדש וגרסה) מחויב פעם אחת ומוני התיקייה נכתבים; ניסיון חוזר 'same' אינו מחייב שוב", () => {
  const SECRET = "SECRET-charge-xyz", A = Buffer.from("תוכן א"), B = Buffer.from("תוכן ב, ארוך יותר"), a = A.toString("base64"), b = B.toString("base64");
  // (1) createFile נכשל בבקשה חדשה: אפס חיוב — גם לא במונה התיקייה — ואחרי הניסיון החוזר חיוב אחד בדיוק
  { const w = bkWorld(), { env } = w; bkFailOn(env, "createFile", SECRET);
    assert.equal(w.req(w.dave, { b64: a }).error, "backup_failed");
    assert.deepEqual(bkCharge(env, "dave"), { wh: 0, h: 0, d: 0, wd: 0, meta: { n: 0, b: 0, v: 0 } }, "כשל ב-createFile אינו מחויב");
    env.hooks.onDrive = null; assert.equal(w.req(w.dave, { b64: a }).status, "created");
    assert.deepEqual(bkCharge(env, "dave"), { wh: 1, h: A.length, d: A.length, wd: 1, meta: { n: 1, b: A.length, v: 0 } }, "חיוב אחד אחרי ההצלחה"); }
  // (2) createFile נכשל בכתיבת גרסה: החיוב נשאר כמו אחרי הכתיבה הראשונה; הניסיון החוזר מחייב פעם אחת
  { const w = bkWorld(), { env } = w; assert.ok(w.req(w.dave, { b64: a }).ok); const one = bkCharge(env, "dave"); bkFailOn(env, "createFile", SECRET);
    assert.equal(w.req(w.dave, { b64: b }).error, "backup_failed"); assert.deepEqual(bkCharge(env, "dave"), one, "כשל ב-createFile של גרסה אינו מחויב");
    env.hooks.onDrive = null; assert.ok(w.req(w.dave, { b64: b }).ok);
    assert.deepEqual(bkCharge(env, "dave"), { wh: 2, h: A.length + B.length, d: A.length + B.length, wd: 2, meta: { n: 2, b: A.length + B.length, v: 0 } }); }
  // (3) כתיבת הגיבוב נכשלת בקובץ חדש: הכתיבה כבר מחויבת (פעם אחת) ומוני התיקייה נכתבו; הניסיון החוזר מזהה לפי הבייטים ← same, בלי חיוב נוסף
  { const w = bkWorld(), { env } = w; bkFailOn(env, "setDescription", SECRET, 2);      // 1 = תיאור התיקייה החדשה, 2 = גיבוב הקובץ
    const r = w.req(w.dave, { b64: a }); assert.equal(r.error, "backup_failed"); assert.ok(!JSON.stringify(r).includes(SECRET)); assert.ok(env.logs.some(l => l.includes(SECRET)));
    const charged = { wh: 1, h: A.length, d: A.length, wd: 1, meta: { n: 1, b: A.length, v: 0 } };
    assert.deepEqual(bkCharge(env, "dave"), charged, "כשל בגיבוב אינו משאיר כתיבה בלי חיוב ובלי מוני תיקייה"); assert.equal(liveFiles(bkTree(env).reqs[0]).length, 1);
    env.hooks.onDrive = null; assert.equal(w.req(w.dave, { b64: a }).status, "same"); assert.deepEqual(bkCharge(env, "dave"), charged, "same אינו מחייב שוב"); assert.equal(liveFiles(bkTree(env).reqs[0]).length, 1, "בלי כפילות"); }
  // (4) כתיבת הגיבוב נכשלת בגרסה: אותו דבר, והישן נשמר בשם גרסה
  { const w = bkWorld(), { env } = w; assert.ok(w.req(w.dave, { b64: a }).ok); bkFailOn(env, "setDescription", SECRET, 1);      // קיימת תיקייה: הכתיבה הראשונה של תיאור היא הגיבוב
    assert.equal(w.req(w.dave, { b64: b }).error, "backup_failed");
    const charged = { wh: 2, h: A.length + B.length, d: A.length + B.length, wd: 2, meta: { n: 2, b: A.length + B.length, v: 1 } };
    assert.deepEqual(bkCharge(env, "dave"), charged, "גרסה שהגיבוב שלה נכשל — מחויבת פעם אחת, והמונים (כולל v) נכתבו");
    env.hooks.onDrive = null; assert.equal(w.req(w.dave, { b64: b }).status, "same"); assert.deepEqual(bkCharge(env, "dave"), charged);
    assert.deepEqual(liveFiles(bkTree(env).reqs[0]).map(x => x.name).sort(), ["בקשה (גרסה 1).docx", "בקשה.docx"].sort(), "הישן נשמר בשם גרסה, והחדש בשם הרגיל"); }
  // (5) כשל בעדכון מוני התיקייה (אחרי החיוב ואחרי הגיבוב): הקובץ מחויב והתשובה הצלחה (כמו קודם)
  { const w = bkWorld(), { env } = w; bkFailOn(env, "setDescription", SECRET, 3);
    assert.equal(w.req(w.dave, { b64: a }).status, "created"); const c = bkCharge(env, "dave"); assert.deepEqual({ wh: c.wh, h: c.h, d: c.d, wd: c.wd }, { wh: 1, h: A.length, d: A.length, wd: 1 }); }
  // (6) הסדר עצמו: ברגע יצירת הקובץ עוד אין חיוב; ברגע כתיבת הגיבוב כבר יש (ומוני התיקייה עדיין לא נכתבו)
  { const w = bkWorld(), { env } = w, snap = {};
    env.hooks.onDrive = (op, arg) => { if (op === "createFile") snap.atCreate = bkCharge(env, "dave"); if (op === "setDescription" && arg === "בקשה.docx") snap.atHash = bkCharge(env, "dave"); };
    assert.ok(w.req(w.dave, { b64: a }).ok);
    assert.equal(snap.atCreate.wh, 0, "לפני createFile אין חיוב"); assert.equal(snap.atCreate.d, 0);
    assert.deepEqual(snap.atHash, { wh: 1, h: A.length, d: A.length, wd: 1, meta: { n: 0, b: 0, v: 0 } }, "בכתיבת הגיבוב: מחויב כבר, ומוני התיקייה (בדרייב) עדיין לא עודכנו"); }
  // (7) מנהל פטור: אין חיוב וגם לא רשומת תקציב, והכתיבה והמונים עובדים כרגיל
  { const w = bkWorld(), { env } = w; bkFailOn(env, "setDescription", SECRET, 2); assert.equal(w.req(w.admin, { b64: a }).error, "backup_failed");
    assert.deepEqual(bkCharge(env, "itzik"), { wh: 0, h: 0, d: 0, wd: 0, meta: { n: 1, b: A.length, v: 0 } }, "מנהל: מוני התיקייה כן, תקציב אישי לא"); assert.equal(env.props["BK:" + sha("itzik").slice(0, 16)], undefined); }
});

test("גיבוי מלא — איפוס BACKUP_PARENT_FOLDER_ID בהדבקת Code.gs (כמתועד ב-README): בקשה זכורה ממשיכה לעץ הפרטי, בקשה חדשה נפתחת בעץ חדש בהורה ברירת המחדל, בלי כשל — ולכן ה-README מורה לבדוק אחרי כל עדכון", () => {
  const w = bkWorld(), { env } = w, mk = (id, parent) => { env.folders[id] = { id, name: id, parent, files: [], description: "" }; };
  mk("PRIV", null); mk("SHARED", null); env.folders.ROOT.parent = "SHARED";
  setCfg(env, "BACKUP_PARENT_FOLDER_ID", "PRIV"); const r1 = newRid(), r2 = newRid();
  assert.equal(w.req(w.dave, { rid: r1, b64: b64("א") }).status, "created"); assert.equal(bkTree(env).roots.filter(f => f.parent === "PRIV").length, 1);
  setCfg(env, "BACKUP_PARENT_FOLDER_ID", "");      // הדבקה של Code.gs חדש: הערך חוזר לריק
  const same = w.req(w.dave, { rid: r1, b64: b64("ב") }); assert.equal(same.status, "versioned", "בקשה זכורה — ממשיכה לתיקייה הקיימת"); assert.equal(bkTree(env).roots.filter(f => f.parent === "SHARED").length, 0, "עדיין אין עץ בהורה המשותף");
  const fresh = w.req(w.dave, { rid: r2, b64: b64("ג") }); assert.equal(fresh.status, "created", "בקשה חדשה: הצלחה (השרת אינו חוסם ואינו מזהיר)");
  const t = bkTree(env), shared = t.roots.filter(f => f.parent === "SHARED"); assert.equal(shared.length, 1, "נוצר עץ חדש בהורה ברירת המחדל");
  const inPriv = t.reqs.filter(f => JSON.parse(f.description).rid === r1), inShared = t.reqs.filter(f => JSON.parse(f.description).rid === r2);
  assert.equal(inPriv.length, 1); assert.equal(liveFiles(inPriv[0]).length, 2, "שתי הגרסאות של הבקשה הזכורה בעץ הפרטי"); assert.equal(inShared.length, 1);
  const s = bkReadme().split("\n## עדכון גרסת השרת")[1].split("\n## ")[0]; assert.ok(s.includes("BACKUP_PARENT_FOLDER_ID") && s.includes("מאפסת"), "README מזהיר מהאיפוס");
});

test("README — עדכון השרת: BACKUP_PARENT_FOLDER_ID בטבלת הערכים להחזרה, ברשימת 'לבדוק שהעדכון תפס' ובמדריך החמש דקות; המשפט 'אין סכנה אם הדף עלה לפני השרת' הוסר ובמקומו: ההורדות חסומות עד שהשרת מתעדכן", () => {
  const readme = bkReadme(), long = (readme.split("\n## עדכון גרסת השרת")[1] || "").split("\n## ")[0], quick = (readme.split("\n## עדכון השרת - צעד אחר צעד")[1] || "").split("\n## ")[0];
  assert.ok(long.length > 3000 && quick.length > 1000, "שני סעיפי העדכון קיימים: " + long.length + " / " + quick.length);
  const step = (txt, n, next) => { const p = txt.split("\n" + n + ". ")[1]; assert.ok(p, "שלב " + n); return p.split("\n" + next + ". ")[0]; };
  const row = step(long, 4, 5).split("\n").find(l => /^\s*\| `BACKUP_PARENT_FOLDER_ID` \|/.test(l)); assert.ok(row, "שורה לטבלת הערכים להחזרה");
  for (const w of ["ROOT_FOLDER_ID", "חובה להחזיר", "מאפסת", "בדיקת שיתוף", "משותף", "גיבוי 01012027"]) assert.ok(row.includes(w), "בשורת הטבלה: " + w);
  const s6 = step(long, 6, 7); for (const w of ["BACKUP_PARENT_FOLDER_ID", "בדיקת שיתוף", "גיבוי 01012027", "תיקייה חדשה", "הקבצים שנכתבו אליה חשופים"]) assert.ok(s6.includes(w), "ברשימת 'לבדוק שהעדכון תפס': " + w);
  const q2 = step(quick, 2, 3), q4 = step(quick, 4, 5).split("\n\n")[0]; assert.ok(q2.includes("BACKUP_PARENT_FOLDER_ID") && q2.includes("מאפסת"), "מדריך חמש הדקות, שלב 2: החזרת הערך"); assert.ok(q4.includes("BACKUP_PARENT_FOLDER_ID") && q4.includes("בדיקת שיתוף") && q4.includes("גיבוי 01012027"), "מדריך חמש הדקות, שלב 4: בדיקה מחדש");
  for (const [name, txt] of [["העדכון המלא", long], ["חמש הדקות", quick]]) for (const w of ["חוץ מהגיבוי בדרייב", "bad_action", "קודם"]) assert.ok(txt.includes(w), name + ": " + w);
  assert.ok(!readme.includes("אין סכנה אם הדף עלה"), "המשפט הישן (בשני המקומות) הוסר"); assert.ok(quick.includes("features.backup: false"), "מדריך חמש הדקות: איך מכבים זמנית את הגיבוי בדף");
  const sh = bkSection(readme).split("\n").find(l => l.startsWith("5. שינוי ההורה")); assert.ok(sh && sh.includes("בלי כוונה") && sh.includes("מאפסת"), "בדיקת השיתוף, סעיף 5: האיפוס בהדבקה והסיבה שאין חסימה בשרת");
});

/* ===== שמות קבצים ותיקיות: <שם המבקש> - <מקום> - <תאריך הבקשה> (dd.mm.yy) — שרת: place בגיבוי, twin בשמירה, שינוי שם בשמירה חוזרת ===== */
test("שמות — גיבוי: place נכנס לשם התיקייה (<שם המבקש> - <מקום> - <dd.mm.yy>), מנוקה כמו who; בלי place / ריק / לא-טקסט — <שם המבקש> - <dd.mm.yy>; התאריך הוא תאריך הבקשה (day), שנה בשתי ספרות", () => {
  const w = bkWorld(), { env } = w;
  const r = w.req(w.dave, { place: "חיפה" }); assert.equal(r.ok, true); assert.equal(r.folder, bkName("דני כהן", w.day, "חיפה"));
  assert.match(r.folder, /^דני כהן - חיפה - \d\d\.\d\d\.\d\d$/, "הצורה שביקש הבעלים: שם - מקום - dd.mm.yy");
  assert.ok(r.folder.endsWith(w.day.slice(8) + "." + w.day.slice(5, 7) + "." + w.day.slice(2, 4)), "היום, החודש והשנה בשתי ספרות");
  assert.equal(bkTree(env).reqs[0].name, "דני כהן - חיפה - " + ddmmyy(w.day));
  // בלי place / ריק / רווחים / לא-טקסט — בלי המקום (לקוח ישן)
  for (const [i, place] of [undefined, "", "   ", 5, null, {}, ["חיפה"]].entries()) { const x = w.req(w.dave, { rid: newRid(), who: "מבקש" + i, place }); assert.equal(x.folder, bkName("מבקש" + i, w.day), "place=" + JSON.stringify(place)); }
  // ניקוי: מפרידי נתיב, בקרה, רווחים כפולים, תווים בלתי נראים; נחתך ל-BACKUP_PLACE_MAX בלי לחצות זוג חלופי
  const dirty = w.req(w.dave, { rid: newRid(), who: "ניקוי", place: "  עין\u200b/גב\\\u0007  קיבוץ  " });
  assert.ok(!/[\/\\\u0000-\u001f\u200b]/.test(dirty.folder), "אין תווים אסורים בשם: " + JSON.stringify(dirty.folder)); assert.equal(dirty.folder.split(" - ").length, 3); assert.ok(dirty.folder.startsWith("ניקוי - ") && dirty.folder.endsWith(" - " + ddmmyy(w.day)));
  const long = w.req(w.dave, { rid: newRid(), who: "ארוך", place: "ב".repeat(59) + "😀😀😀" }); const mid = long.folder.split(" - ")[1];
  assert.ok(mid.length <= 60 && mid.startsWith("ב".repeat(59)), "BACKUP_PLACE_MAX (60 תווים)"); assert.ok(!/[\ud800-\udbff]$/.test(mid), "בלי חציית זוג חלופי");
  // ה-rid הוא הזהות: אותה בקשה עם place אחר (נערך בטופס) כותבת לאותה תיקייה
  const again = w.req(w.dave, { place: "קיסריה", name: "שני.kml", b64: b64("2") }); assert.equal(again.folder, bkName("דני כהן", w.day, "חיפה"), "התיקייה הקיימת של ה-rid");
  assert.equal(bkTree(env).reqs.filter(f => JSON.parse(f.description).rid === w.rid).length, 1);
  assert.equal(env.call({ action: "backupFile", token: w.dave, rid: w.rid, who: "x", place: "חיפה", day: "17.12.2026", name: "a.docx", mime: "x", b64: b64("a") }).error, "bad_day", "פורמט היום של הלקוח (YYYY-MM-DD) לא השתנה");
});

test("שמות — גיבוי: שני מבקשים באותו מקום וביום זהים מקבלים (2); מבקש אחר או מקום אחר — שם נפרד; שם ישן (בלי place) ושם חדש לא מתנגשים", () => {
  const w = bkWorld(), { env } = w;
  const a = w.req(w.dave, { rid: newRid(), place: "חיפה" }), b = w.req(w.dave, { rid: newRid(), place: "חיפה" }), c = w.req(w.dave, { rid: newRid(), place: "עכו" }), d = w.req(w.dave, { rid: newRid(), who: "אחר", place: "חיפה" }), e = w.req(w.dave, { rid: newRid() });
  assert.deepEqual([a.folder, b.folder, c.folder, d.folder, e.folder], [bkName("דני כהן", w.day, "חיפה"), bkName("דני כהן", w.day, "חיפה"), bkName("דני כהן", w.day, "עכו"), bkName("אחר", w.day, "חיפה"), bkName("דני כהן", w.day)], "מטיס רגיל מקבל בחזרה שם בלי סיומת");
  const names = bkTree(env).reqs.map(f => f.name).sort(); assert.equal(new Set(names).size, 5, "חמש תיקיות שונות");
  assert.ok(names.includes(bkName("דני כהן", w.day, "חיפה") + " (2)"), "הבקשה השנייה — (2) בדרייב: " + JSON.stringify(names));
});

test("שמות — saveBegin: twin (מקום + תאריכי הפעילות) נשמר ביומן; שם התיקייה החדש לא נכנס לבדיקת השליחה הכפולה: אותו twin מאותו משתמש = כפילות (גם בשמות תיקייה שונים), twin שונה = לא כפילות (גם בשם תיקייה זהה), ובלי twin (לקוח / רשומה ישנים) — לפי השם כמו קודם", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  const begin = (folderName, twin) => { const rid = newRid(), b = env.call({ action: "saveBegin", token, folderName, rid, ...(twin === undefined ? {} : { twin }) }); assert.ok(b.ok, JSON.stringify(b));
    for (const [n, mime] of STD_FILES) assert.ok(env.call({ action: "saveFile", token, folderId: b.folderId, name: n, mime, b64: b64("תוכן " + n) }).ok); assert.ok(env.call({ action: "saveEnd", decl: DECL, token, folderId: b.folderId, ready: true }).ok); return b; };
  const tw = "חיפה — 05.11.2026";
  const first = begin("איציק בן שבת - חיפה - 25.12.26", tw);
  assert.equal(logOf(env).find(e => e.id === first.folderId).twin, tw, "twin ביומן"); assert.equal(logOf(env).find(e => e.id === first.folderId).base, "איציק בן שבת - חיפה - 25.12.26");
  assert.ok(env.call(sendBody(env, token, first.folderId)).ok);
  // שם תיקייה אחר לגמרי (מבקש אחר ויום אחר) אבל אותה טיסה = כפילות
  const dup = begin("דני כהן - חיפה - 26.12.26", tw); const rd = env.call(sendBody(env, token, dup.folderId));
  assert.equal(rd.error, "already_sent"); assert.equal(rd.similar, true); assert.equal(env.mails.length, 1);
  // אותו שם תיקייה בדיוק (אותו מבקש, מקום ויום בקשה) אבל תאריכי טיסה אחרים = לא כפילות
  const other = begin("איציק בן שבת - חיפה - 25.12.26", "חיפה — 09.11.2026"); assert.equal(other.name, "איציק בן שבת - חיפה - 25.12.26 (2)");
  assert.ok(env.call(sendBody(env, token, other.folderId)).ok, "טיסה אחרת באותו מקום וביום בקשה זהה אינה כפילות"); assert.equal(env.mails.length, 2);
  // שליחה חוזרת מותרת עם again, ואותה טיסה עם twin זהה עדיין נחסמת
  assert.ok(env.call(sendBody(env, token, dup.folderId, { again: true })).ok);
  // twin לא חובה ומנוקה: לא-טקסט / ארוך מדי אינו שובר
  const weird = begin("מבקש - מקום - 01.01.27", { x: 1 }); assert.ok(!("twin" in logOf(env).find(e => e.id === weird.folderId)), "twin לא-טקסט — לא נשמר");
  const longTw = begin("מבקש - מקום - 02.01.27", "ש".repeat(500)); assert.ok(logOf(env).find(e => e.id === longTw.folderId).twin.length <= 120, "twin נחתך כמו שם תיקייה");
  // רשומה ישנה (בלי twin; base בצורה הישנה "<מקום> — <תאריכים>") וחדשה עם twin זהה לה — כפילות: הלקוח החדש מרכיב את ה-twin באותה צורה בדיוק
  const legacy = begin("אתר ישן — 07.11.2026"); assert.ok(env.call(sendBody(env, token, legacy.folderId)).ok);
  const fresh = begin("דנה - אתר ישן - 20.12.26", "אתר ישן — 07.11.2026"); assert.equal(env.call(sendBody(env, token, fresh.folderId)).error, "already_sent", "twin חדש נפגש עם base ישן");
  const old2 = begin("אתר ישן — 07.11.2026"); assert.equal(env.call(sendBody(env, token, old2.folderId)).error, "already_sent", "בלי twin — השם כמו קודם");
});

test("שמות — saveBegin חוזר באותו rid: אותה תיקייה, השם החדש נקבע, קבצי הבקשה הקודמים בפח, ושמירה חוזרת בלי שינוי היא אידמפוטנטית (אותו שם, בלי (2)); rid אחר באותו שם — (2)", () => {
  const { env, token } = bootstrapped(); const rid = newRid();
  const b1 = env.call({ action: "saveBegin", token, folderName: "איציק בן שבת - חיפה - 25.12.26", rid }); assert.ok(b1.ok);
  assert.ok(env.call({ action: "saveFile", token, folderId: b1.folderId, name: "איציק בן שבת - חיפה - 25.12.26 — בקשה לסגירה אווירית.docx", mime: "x", b64: b64("1") }).ok);
  const b2 = env.call({ action: "saveBegin", token, folderName: "איציק בן שבת - חיפה - 25.12.26", rid }); assert.equal(b2.folderId, b1.folderId); assert.equal(b2.name, "איציק בן שבת - חיפה - 25.12.26", "אותו שם — בלי (2)");
  assert.equal(env.folders[b1.folderId].files.filter(f => !f.trashed).length, 0, "הקבצים הקודמים בפח");
  assert.ok(env.call({ action: "saveFile", token, folderId: b1.folderId, name: "איציק בן שבת - חיפה - 25.12.26 — בקשה לסגירה אווירית.docx", mime: "x", b64: b64("2") }).ok);
  // שם אחר (נערך שם המבקש / המקום) — אותה תיקייה משנה שם, לא נוצרת תיקייה נוספת
  const b3 = env.call({ action: "saveBegin", token, folderName: "איציק בן שבת - עכו - 25.12.26", rid }); assert.equal(b3.folderId, b1.folderId); assert.equal(env.folders[b1.folderId].name, "איציק בן שבת - עכו - 25.12.26");
  assert.equal(Object.values(env.folders).filter(f => f.name.startsWith("איציק בן שבת")).length, 1, "תיקייה אחת בלבד");
  // בקשה אחרת (rid אחר) באותו שם — (2)
  const c = env.call({ action: "saveBegin", token, folderName: "איציק בן שבת - עכו - 25.12.26", rid: newRid() }); assert.ok(c.ok); assert.notEqual(c.folderId, b1.folderId); assert.equal(c.name, "איציק בן שבת - עכו - 25.12.26 (2)");
  // קובץ נתוני הבקשה בשם החדש מזוהה כרשומה (הסיומת — אותה סיומת כמו קודם) ונקרא חזרה
  assert.ok(env.call({ action: "saveFile", token, folderId: b1.folderId, name: "איציק בן שבת - עכו - 25.12.26 — נתוני הבקשה.json", mime: "application/json", b64: b64(JSON.stringify({ v: 1, site: "עכו" })) }).ok);
  assert.ok(env.call({ action: "saveFile", token, folderId: b1.folderId, name: "איציק בן שבת - עכו - 25.12.26 — בקשה לסגירה אווירית.docx", mime: "x", b64: b64("w") }).ok);
  assert.ok(env.call({ action: "saveFile", token, folderId: b1.folderId, name: "איציק בן שבת - עכו - 25.12.26 — תצ״א תקריב.png", mime: "image/png", b64: b64("p") }).ok);
  assert.ok(env.call({ action: "saveEnd", decl: DECL, token, folderId: b1.folderId, ready: true }).ok);
  const got = env.call({ action: "getRequest", token, folderId: b1.folderId }); assert.ok(got.ok, JSON.stringify(got)); assert.ok(JSON.stringify(got).includes("עכו"), "נתוני הבקשה נקראו מהקובץ בשם החדש");
});

/* ===== חבילת הבקשה: נוהל סיכונים SORA וטופס תיאומים בתיקיית הבקשה (mailSkipsCoord) ===== */
const FOLD_BASE = "דנה כהן - פי גלילות - 22.10.26";
const SORA_NAME = FOLD_BASE + " — נוהל סיכונים SORA 2.5.docx", COORD_NAME = FOLD_BASE + " — טופס תיאומים ואישורים.docx";
const PKG_FILES = [[FOLD_BASE + " — בקשה לסגירה אווירית.docx", "x"], [FOLD_BASE + " — הדמיה.png", "image/png"], [FOLD_BASE + " — תצ״א.png", "image/png"], [FOLD_BASE + " — קובץ KML.kml", "application/vnd.google-earth.kml+xml"],
  [FOLD_BASE + " — נתוני הבקשה.json", "application/json"], [SORA_NAME, "application/octet-stream"], [COORD_NAME, "application/octet-stream"]];

test("חבילת הבקשה: השרת מדווח mailSkipsCoord — כך הלקוח יודע שמותר לשמור את טופס התיאומים בתיקיית הבקשה", () => {
  const { env, token } = bootstrapped();
  assert.ok(env.call({ action: "me", token }).features.includes("mailSkipsCoord"));
  assert.ok(Array.from(vm.runInContext("CFG.FEATURES", env.sandbox)).includes("mailSkipsCoord"));
});

test("חבילת הבקשה: נוהל הסיכונים (SORA) מצורף למייל עם הבקשה, וטופס התיאומים נשאר בתיקייה אבל אינו מצורף ואינו מופיע ברשימת הקבצים ובסימון השליחה", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  const b = savedRequest(env, token, FOLD_BASE, PKG_FILES);
  assert.ok(b.ready, "בקשה עם SORA וטופס תיאומים מסומנת מוכנה");
  const names = livesIn(env, b.folderId).map(f => f.name);
  assert.ok(names.includes(SORA_NAME) && names.includes(COORD_NAME), "שני הקבצים נשמרו בתיקיית הבקשה (saveFile מקבל סוג, נפח ותקרת קבצים)");
  const r = sendTo(env, token, b.folderId); assert.ok(r.ok, JSON.stringify(r));
  const att = env.mails[0].attachments.map(a => a.getName ? a.getName() : a.name);
  assert.ok(att.includes(SORA_NAME), "נוהל הסיכונים מצורף");
  assert.ok(!att.some(n => /טופס תיאומים ואישורים/.test(n)), "טופס התיאומים אינו מצורף למייל");
  assert.equal(att.length, 5, "Word, KML, שתי תמונות ו-SORA — בלי JSON ובלי טופס התיאומים");
  assert.ok(r.files.includes(SORA_NAME) && !r.files.some(n => /טופס תיאומים/.test(n)), "גם בתשובה: " + r.files.join(" | "));
  const mark = env.folders[b.folderId].files.find(f => /^נשלח — /.test(f.name));
  assert.ok(/נוהל סיכונים SORA/.test(mark.bytes.toString()) && !/טופס תיאומים/.test(mark.bytes.toString()), "סימון השליחה בתיקייה מפרט רק מה שנשלח");
  assert.ok(!/טופס תיאומים/.test(JSON.stringify(env.mails[0].body) + JSON.stringify(env.mails[0].htmlBody)), "ובגוף המייל אין אזכור לו");
});

test("חבילת הבקשה: טופס התיאומים אינו נספר בתקרות המייל — לא בתקרת הקבצים (tooMany), לא בנפח (too_big) ולא כ-Word (hasDocx): בלעדיו הבקשה חסרה Word ונדחית", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  // (א) 12 קבצי בקשה מצורפים + טופס תיאומים (13 בסך הכול, שלא דרך saveFile) — הטופס אינו נספר, ולכן אין folder_full
  const a = savedRequest(env, token, FOLD_BASE, [[FOLD_BASE + " — בקשה.docx", "x"], [FOLD_BASE + " — הדמיה.png", "image/png"]]);
  for (let i = 0; i < 10; i++) assert.ok(putFile(env, token, a.folderId, "מפה " + i + ".png").ok);
  assert.equal(folderUsageOf(env, a.folderId).count, 12);
  env.folders[a.folderId].files.push({ id: "coordX", name: COORD_NAME, mime: "x", bytes: Buffer.from("x"), trashed: false });
  assert.ok(env.call({ action: "saveEnd", decl: DECL, token, folderId: a.folderId, ready: true }).ready, "saveEnd לא מתעלם מהקובץ ולא נתקע: 12 מצורפים + הטופס");
  const r = sendTo(env, token, a.folderId); assert.ok(r.ok, "12 מצורפים והטופס לא הופכים את התיקייה ל'מנופחת' לשליחה: " + JSON.stringify(r));
  assert.equal(r.files.length, 12, "כל 12 המצורפים, בלי הטופס");
  // (ב) טופס תיאומים כבד מאוד אינו נספר בנפח המייל (MAX_MAIL_BYTES)
  const b = savedRequest(env, token, FOLD_BASE + " ב", [[FOLD_BASE + " ב — בקשה.docx", "x"], [FOLD_BASE + " ב — הדמיה.png", "image/png"]]);
  env.folders[b.folderId].files.push({ id: "coordBig", name: FOLD_BASE + " ב — טופס תיאומים ואישורים.docx", mime: "x", bytes: Buffer.alloc(30 * 1048576), trashed: false });
  const rb = sendTo(env, token, b.folderId); assert.ok(rb.ok, "הטופס אינו מצטרף לנפח המייל: " + JSON.stringify(rb));
  assert.ok(!rb.files.some(n => /טופס תיאומים/.test(n)));
  // (ג) טופס תיאומים בלי Word של הבקשה אינו מספק את חובת ה-Word
  const c = savedRequest(env, token, FOLD_BASE + " ג", [[FOLD_BASE + " ג — הדמיה.png", "image/png"], [FOLD_BASE + " ג — טופס תיאומים ואישורים.docx", "x"]]);
  assert.equal(c.ready, false, "saveEnd: טופס התיאומים אינו Word של הבקשה");
  env.folders[c.folderId].files.push({ id: "okDoc", name: "x.docx", mime: "x", bytes: Buffer.from("x"), trashed: false });
  assert.ok(env.call({ action: "saveEnd", decl: DECL, token, folderId: c.folderId, ready: true }).ready);
  env.folders[c.folderId].files.find(f => f.id === "okDoc").trashed = true;
  assert.equal(sendTo(env, token, c.folderId).error, "missing_files", "בלי Word של הבקשה — נדחה גם אם הטופס בתיקייה");
});

test("חבילת הבקשה: הסימן מזהה רק שם שמסתיים בדיוק ב'טופס תיאומים ואישורים.docx' — Word של הבקשה, נוהל הסיכונים וקבצים אחרים עם המילים בשם נשארים מצורפים", () => {
  const { env, token } = bootstrapped(); goLive(env, token);
  const odd = FOLD_BASE + " — טופס תיאומים ואישורים נוסף.docx", odd2 = "טופס תיאומים ואישורים — " + FOLD_BASE + ".docx";
  const b = savedRequest(env, token, FOLD_BASE, [[FOLD_BASE + " — בקשה.docx", "x"], [FOLD_BASE + " — הדמיה.png", "image/png"], [odd, "x"], [odd2, "x"], [COORD_NAME, "x"]]);
  const r = sendTo(env, token, b.folderId); assert.ok(r.ok);
  assert.deepEqual(r.files.slice().sort(), [FOLD_BASE + " — בקשה.docx", FOLD_BASE + " — הדמיה.png", odd, odd2].sort(), "רק שם שהסימן בסופו (לפני הסיומת) מוחרג");
  const fn = vm.runInContext("folderFiles_", env.sandbox), fold = vm.runInContext("DriveApp", env.sandbox).getFolderById(b.folderId);
  const c = fn(fold); assert.equal(c.blobs.length, 4); assert.equal(c.names.length, 4);
});

test("חבילת הבקשה: saveFile מקבל נוהל סיכונים וטופס תיאומים (Word), אוכף עליהם את תקרת הקבצים והנפח כמו על כל קובץ בקשה, ושמירה חוזרת מוחקת גרסאות קודמות שלהם", () => {
  const { env, token } = bootstrapped();
  const rid = newRid(), b = env.call({ action: "saveBegin", token, folderName: FOLD_BASE, rid });
  for (const [n, m] of PKG_FILES) assert.ok(putFile(env, token, b.folderId, n, 5, m).ok, n);
  assert.equal(livesIn(env, b.folderId).length, 7);
  // תקרת הקבצים (12): הטופס ו-SORA נספרים בה — 7 + 5 = 12, ואחד נוסף נדחה
  for (let i = 0; i < 5; i++) assert.ok(putFile(env, token, b.folderId, "נוסף" + i + ".png").ok);
  assert.equal(putFile(env, token, b.folderId, "עוד.png").error, "folder_full");
  assert.ok(putFile(env, token, b.folderId, COORD_NAME, 9).ok, "החלפת הטופס באותו שם מותרת גם כשהתיקייה מלאה");
  assert.equal(livesIn(env, b.folderId).filter(f => f.name === COORD_NAME).length, 1, "גרסה אחת");
  // תקרת הנפח: טופס גדול מדי נדחה
  const c = env.call({ action: "saveBegin", token, folderName: FOLD_BASE + " ב", rid: newRid() });
  setCfg(env, "MAX_FOLDER_BYTES", 1000);
  assert.ok(putFile(env, token, c.folderId, FOLD_BASE + " ב — נוהל סיכונים SORA 2.5.docx", 600).ok);
  assert.equal(putFile(env, token, c.folderId, FOLD_BASE + " ב — טופס תיאומים ואישורים.docx", 600).error, "folder_full");
  // שמירה חוזרת (אותו rid): קבצי הבקשה הקודמים, גם SORA וטופס התיאומים, בפח — בקשה שבה אין עוד SORA לא משאירה אותו בתיקייה (והוא לא יצורף למייל)
  const again = env.call({ action: "saveBegin", token, folderName: FOLD_BASE, rid });
  assert.equal(again.folderId, b.folderId); assert.equal(livesIn(env, b.folderId).length, 0, "שמירה חוזרת מנקה הכול, כולל SORA וטופס התיאומים");
  assert.ok(putFile(env, token, b.folderId, FOLD_BASE + " — בקשה.docx", 3).ok); assert.ok(putFile(env, token, b.folderId, FOLD_BASE + " — הדמיה.png", 3).ok);
  assert.ok(env.call({ action: "saveEnd", decl: DECL, token, folderId: b.folderId, ready: true }).ready);
  const r = sendTo(env, token, b.folderId); assert.ok(r.ok); assert.ok(!r.files.some(n => /SORA|תיאומים/.test(n)), "אין SORA ישן במייל: " + r.files.join(" | "));
});

test("חבילת הבקשה: README מתעד את סדר הפריסה (שרת קודם, אחר כך מיזוג), את mailSkipsCoord ואת הבדיקה שטופס התיאומים לא יוצא במייל", () => {
  const readme = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "apps-script", "README.md"), "utf8");
  const sec = readme.split("### 3ב.")[1].split("\n### 4.")[0];
  for (const w of ["mailSkipsCoord", "טופס תיאומים ואישורים", "נוהל סיכונים SORA 2.5", "קודם השרת", "רק אחרי זה למזג", "אינו נשלח למשרד נוטאם", "features"]) assert.ok(sec.includes(w), "בסעיף 3ב: " + w);
  assert.ok(sec.indexOf("קודם השרת") < sec.indexOf("רק אחרי זה למזג"), "השרת לפני המיזוג");
  assert.ok(!/office@icd\.org\.il/.test(sec) && !/עורך דין/.test(sec));
  assert.ok(/עד 9/.test(readme), "ספירת קבצי הבקשה בתקרה מעודכנת");
});

/* ===== יומן תקלות מהדף (clientLog): תיעוד בלבד ===== */
test("clientLog: דיווח תקלה = שורה אחת בקובץ טקסט בתיקייה הראשית (מנוקה מירידות שורה ונחתך); בלי כניסה נדחה; חריגת קצב מתעלמת בשקט; הקובץ אינו גדל בלי גבול", () => {
  const { env, token } = bootstrapped();
  const read = () => { try { return vm.runInContext('DriveApp.getFolderById(CFG.ROOT_FOLDER_ID).getFilesByName(CFG.CLIENT_LOG_NAME).next().getBlob().getDataAsString("UTF-8")', env.sandbox); } catch (e) { return null; } };
  assert.equal(env.call({ action: "clientLog", stage: "send", code: "x" }).ok, false, "בלי token");
  assert.equal(read(), null, "לא נוצר קובץ");
  const r = env.call({ action: "clientLog", token, stage: "draft", code: "TypeError", msg: "שורה\nחדשה\r\n" + "x".repeat(900), ua: "Mozilla/5.0 (test)" });
  assert.deepEqual(JSON.parse(JSON.stringify(r)), { ok: true, logged: true });
  const t1 = read(); assert.equal(t1.trim().split("\n").length, 1, "שורה אחת בלבד"); assert.ok(/ \| itzik \| draft \| TypeError \| שורה חדשה /.test(t1), t1.slice(0, 200)); assert.ok(t1.length < 700, "השדות נחתכים");
  env.call({ action: "clientLog", token, stage: "<script>", code: "c" }); assert.ok(/ \| other \| c \| /.test(read()), "שלב לא מוכר ← other");
  for (let i = 0; i < 40; i++) env.call({ action: "clientLog", token, stage: "send", code: "n" + i });
  const lines = read().trim().split("\n"); assert.ok(lines.length <= 2 + 28 + 2, "מוגבל בקצב לשעה: " + lines.length);
  const cfg = vm.runInContext("CFG", env.sandbox); assert.equal(cfg.CLIENT_LOG_NAME, "_יומן תקלות בדף.txt"); assert.equal(cfg.MAX_CLIENT_LOGS_PER_HOUR, 30);
  env.advance(2 * 3600000); vm.runInContext("CFG.CLIENT_LOG_MAX_CHARS = 400", env.sandbox);
  for (let i = 0; i < 12; i++) env.call({ action: "clientLog", token, stage: "zip", code: "g" + i, msg: "y".repeat(60) });
  const t2 = read(); assert.ok(t2.length <= 400, "נחתך לגודל המרבי: " + t2.length); assert.ok(t2.includes("g11") && !t2.includes("TypeError"), "הישן נמחק והחדש נשמר");
  assert.ok(env.call({ action: "me", token }).features.includes("clientLog"));
});
