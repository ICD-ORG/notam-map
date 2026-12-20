// בדיקות יחידה לגיבוי המלא בדרייב (js/backup.js, ReqBackup) — בלי DOM ובלי רשת: הקריאה לשרת מוזרקת (call).
// הרצה: node --test tests/requests/backup.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import fs from "node:fs";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const B = require(path.join(ROOT, "members-k38p/requests/js/backup.js"));

const RID = "0123456789abcdef01234567", DAY = "2026-12-17";
const b64 = s => Buffer.from(s, "utf8").toString("base64");
const F = (name, s) => ({ name, mime: "application/octet-stream", b64: b64(s == null ? name : s) });
const OK = (status) => ({ ok: true, status: status || "created", name: "x", folder: "f" });
// שרת מדומה: רושם כל בקשה; handler אופציונלי מחליף את התשובה
const mk = (handler, extra) => {
  const log = [];
  const call = async (action, payload) => { log.push({ action, payload }); return handler ? handler(payload, log.length) : OK(); };
  const bk = B.create(Object.assign({ call, ensureRid: () => RID, who: "דנה כהן", day: DAY }, extra || {}));
  return { bk, log };
};

// ממתין (בלי תלות בקצב המעבד) עד שהקריאה הראשונה לשרת באוויר — גיבוב ה-SHA-256 אסינכרוני, ושעון קבוע של 5 מ״ש היה נכשל תחת עומס
const untilT = async fn => { for (let i = 0; i < 1000 && !fn(); i++) await new Promise(r => setTimeout(r, 2)); };

test("צורת הבקשה לשרת: action backupFile ו-{rid, who, day, name, mime, b64} בלבד — בלי טוקן (הוא נוסף ב-ReqAuth.call)", async () => {
  const { bk, log } = mk();
  const r = await bk.backupFiles([{ name: "בקשה.docx", mime: "application/x-docx", b64: b64("abc") }], "v1");
  assert.equal(r.ok, true); assert.equal(r.count, 1); assert.equal(r.uploaded, 1);
  assert.equal(log.length, 1); assert.equal(log[0].action, "backupFile");
  assert.deepEqual(Object.keys(log[0].payload).sort(), ["b64", "day", "mime", "name", "rid", "who"]);
  assert.deepEqual(log[0].payload, { rid: RID, who: "דנה כהן", day: DAY, name: "בקשה.docx", mime: "application/x-docx", b64: b64("abc") });
});

const BD = { bound: true };   // הקורא הוכיח שהאסימון קשור לתוכן (נלקח בלחיצה לפני הבנייה / אסימון כרטיס נוהל הסיכונים)

test("אסימון קשור לתוכן (ctx.bound): אותו קובץ באותה גרסה לא עולה שוב — גם אם הבייטים והאורך שונים (Word אינו דטרמיניסטי); אסימון אחר / שם אחר / מזהה אחר — כן", async () => {
  const { bk, log } = mk();
  assert.equal((await bk.backupFiles([F("a.docx", "11")], "rev1", BD)).uploaded, 1);
  const again = await bk.backupFiles([F("a.docx", "11")], "rev1", BD);
  assert.deepEqual([again.ok, again.count, again.uploaded], [true, 1, 0]);
  assert.equal(log.length, 1);
  // ה-Word אינו דטרמיניסטי: בייטים אחרים באותו אורך ואותו אסימון = אותה גרסה לוגית, לא מועלה שוב (הקורא הוכיח שהאסימון קשור לתוכן)
  assert.equal((await bk.backupFiles([F("a.docx", "22")], "rev1", BD)).uploaded, 0);
  assert.equal(log.length, 1);
  // אורך אחר באותו אסימון (Word שנבנה שוב: ±בייט בגלל חותמת הזמן) — עדיין אותה גרסה: לא מועלה
  assert.equal((await bk.backupFiles([F("a.docx", "1111111")], "rev1", BD)).uploaded, 0);
  assert.equal(log.length, 1);
  assert.equal((await bk.backupFiles([F("a.docx", "11")], "rev2", BD)).uploaded, 1);        // הבקשה השתנתה
  assert.equal((await bk.backupFiles([F("a.docx", "11")], "rev2", BD)).uploaded, 0);
  assert.equal((await bk.backupFiles([F("b.docx", "11")], "rev2", BD)).uploaded, 1);        // שם אחר
  assert.equal(log.length, 3);
  let rid = RID;
  const other = B.create({ call: async (a, p) => { log.push({ a, p }); return OK(); }, ensureRid: () => rid, who: "x", day: DAY });
  await other.backupFiles([F("a.docx", "11")], "rev1", BD); await other.backupFiles([F("a.docx", "11")], "rev1", BD);
  rid = "fedcba9876543210fedcba98";                                                    // בקשה אחרת (מזהה אחר) — מועלה שוב
  await other.backupFiles([F("a.docx", "11")], "rev1", BD);
  assert.equal(log.length, 5);
});

test("הבלוקר: קורא שלא הוכיח קשר לתוכן (בלי ctx.bound) — אותו שם ואותו אסימון אבל בייטים אחרים = מסמך אחר ומועלה תמיד; אותם בייטים בדיוק — פעם אחת (גיבוב SHA-256)", async () => {
  const { bk, log } = mk();
  assert.equal((await bk.backupFiles([F("sora.docx", "גרסה א")], "same-token")).uploaded, 1);
  assert.equal((await bk.backupFiles([F("sora.docx", "גרסה ב")], "same-token")).uploaded, 1, "אותו אסימון, בייטים אחרים: חייב לעלות (אחרת הגיבוי נשאר עם מסמך ישן)");
  assert.equal((await bk.backupFiles([F("sora.docx", "גרסה ב")], "same-token")).uploaded, 0, "אותם בייטים: לא עולה שוב");
  assert.equal((await bk.backupFiles([F("sora.docx", "גרסה א")], "other-token")).uploaded, 0, "אותם בייטים כבר גובו (האסימון אינו משפיע בלי הוכחה)");
  assert.deepEqual(log.map(x => x.payload.b64), [b64("גרסה א"), b64("גרסה ב")]);
  // בלי אסימון בכלל (undefined / ריק) — אותו דבר; Word שאורכו משתנה בבייט — מסמך אחר
  const t = mk(); for (const tk of [undefined, null, ""]) { await t.bk.backupFiles([F("a.docx", "x" + String(tk))], tk); await t.bk.backupFiles([F("a.docx", "x" + String(tk) + "!")], tk); }
  assert.equal(t.log.length, 6);
  // אסימון ריק גם עם bound:true אינו אסימון: גיבוב
  const e = mk(); await e.bk.backupFiles([F("a.docx", "1")], "", BD); await e.bk.backupFiles([F("a.docx", "2")], "", BD); assert.equal(e.log.length, 2);
  // bound ברמת הקובץ גובר על הקריאה: ערך ZIP בלי אסימון בתוך קריאה קשורה — גיבוב; ובקריאה לא קשורה קובץ עם bound:true — אסימון
  const z = mk();
  const mix = v => [{ ...F("w.docx", "W" + v), token: "T" }, { ...F("sora.docx", "S" + v), bound: false, token: "T" }];
  assert.equal((await z.bk.backupFiles(mix(1), "tok", BD)).uploaded, 2);
  assert.equal((await z.bk.backupFiles(mix(2), "tok", BD)).uploaded, 1, "Word: אסימון (דילוג); נוהל בלי הוכחה: גיבוב אחר (העלאה)");
  assert.deepEqual(z.log.map(x => x.payload.name), ["w.docx", "sora.docx", "sora.docx"]);
  const z2 = mk(); await z2.bk.backupFiles([{ ...F("w.docx", "1"), bound: true }], "T"); await z2.bk.backupFiles([{ ...F("w.docx", "2"), bound: true }], "T"); assert.equal(z2.log.length, 1);
});

test("אין crypto.subtle (גיבוב לא זמין): קובץ בלי הוכחת קשר לתוכן — תמיד מעלים (אין דילוג ואין רישום); אסימון קשור לתוכן ממשיך לדלג; KML / תמונות גם הם תמיד מועלים", async () => {
  const none = { sha256: async () => "" }, boom = { sha256: async () => { throw new Error("x"); } };
  for (const extra of [none, boom]) {
    const { bk, log } = mk(null, extra);
    await bk.backupFiles([F("a.docx", "1")], "t"); await bk.backupFiles([F("a.docx", "1")], "t");           // אותם בייטים, בלי גיבוב: מעלים שוב
    await bk.backupFiles([F("m.kml", "1")], "t", BD); await bk.backupFiles([F("m.kml", "1")], "t", BD);     // דטרמיניסטי: מפתח = גיבוב, ולכן גם הוא תמיד
    assert.equal(log.length, 4);
    await bk.backupFiles([F("w.docx", "1")], "t", BD); const r = await bk.backupFiles([F("w.docx", "2")], "t", BD);
    assert.deepEqual([r.ok, r.uploaded], [true, 0]); assert.equal(log.length, 5, "אסימון קשור לתוכן אינו תלוי בגיבוב");
  }
  // הגיבוב האמיתי זמין ב-Node: SHA-256 תקני
  assert.equal(await B.sha256B64(b64("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  const saved = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  try { Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true }); assert.equal(await B.sha256B64(b64("abc")), "", "בלי crypto — מחרוזת ריקה, לא זורק"); }
  finally { Object.defineProperty(globalThis, "crypto", saved); }
});

test("קבצים דטרמיניסטיים (KML / תמונות): המפתח הוא גיבוב הבייטים, לא אסימון הגרסה — אסימון חדש + אותם בייטים = לא מועלה (עריכה רכה); אותו אסימון + בייטים אחרים = מועלה (גם באורך זהה)", async () => {
  const { bk, log } = mk();
  await bk.backupFiles([F("m.kml", "1234")], "rev1", BD);
  assert.equal((await bk.backupFiles([F("m.kml", "1234")], "rev2", BD)).uploaded, 0, "הבקשה השתנתה (אסימון אחר) אבל ה-KML זהה בייט בבייט: אפס העלאות");
  assert.equal((await bk.backupFiles([F("m.kml", "1234")], "rev3")).uploaded, 0);
  assert.equal((await bk.backupFiles([F("m.kml", "5678")], "rev3", BD)).uploaded, 1, "אותו אורך, בייטים אחרים: מועלה");
  assert.equal((await bk.backupFiles([F("m.kml", "12345")], "rev3", BD)).uploaded, 1, "אורך אחר: מועלה");
  await bk.backupFiles([F("p.png", "abc")], "r1", BD); await bk.backupFiles([F("p.png", "abc")], "r2", BD);   // אסימון אחר, אותם בייטים: דילוג
  await bk.backupFiles([F("p.png", "abd")], "r2", BD);                                                       // אותו אורך, בייטים אחרים: העלאה
  await bk.backupFiles([F("q.jpg", "abc")], "r1", BD); await bk.backupFiles([F("q.jpg", "abc")], "r1", BD);   // זהה: דילוג
  assert.deepEqual(log.map(x => x.payload.name), ["m.kml", "m.kml", "m.kml", "p.png", "p.png", "q.jpg"]);
  // Word / JSON / ZIP עם אסימון קשור: האורך אינו במפתח (חותמות זמן)
  const n0 = log.length;
  for (const nm of ["d.json", "z.zip", "w.docx"]) { await bk.backupFiles([F(nm, "1")], "rev1", BD); await bk.backupFiles([F(nm, "22222")], "rev1", BD); }
  assert.deepEqual(log.slice(n0).map(x => x.payload.name), ["d.json", "z.zip", "w.docx"], "JSON, ZIP ו-Word: לפי אסימון בלבד כשהוכח");
});

test("אסימון ברמת הקובץ גובר על האסימון של הקריאה (כשהוא קשור לתוכן)", async () => {
  const { bk, log } = mk();
  await bk.backupFiles([{ ...F("a.docx"), token: "t1" }], "r", BD);
  await bk.backupFiles([{ ...F("a.docx"), token: "t1" }], "other-call-token", BD);   // אותו אסימון קובץ: דילוג
  await bk.backupFiles([{ ...F("a.docx"), token: "t2" }], "r", BD);
  assert.equal(log.length, 2);
});

test("מזהה / שם / יום מ-ctx (נקבעו בלחיצה): נשלחים כמות שהם, ensureRid / who / day לא נקראים — העלאה שבתור לא משתמשת במזהה של בקשה אחרת ולא מטביעה מזהה חדש", async () => {
  let ens = 0, rid = RID;
  const log = []; let release; const hold = new Promise(r => { release = r; });
  const bk = B.create({ call: async (a, p) => { log.push(p); if (log.length === 1) await hold; return OK(); }, ensureRid: () => { ens++; return rid; }, who: () => "שם אחר", day: () => "2020-01-01" });
  const c1 = { rid: "aaaa1111aaaa1111aaaa1111", who: "  מבקש   ראשון ", day: "2026-12-18" }, c2 = { rid: "bbbb2222bbbb2222bbbb2222", who: "מבקש שני", day: "2026-12-19" };
  const p1 = bk.backupFiles([F("1.kml", "1")], "v", c1), p2 = bk.backupFiles([F("2.docx", "2")], "v", c2);
  await untilT(() => log.length === 1); rid = "cccc3333cccc3333cccc3333";   // הבקשה שבדף הוחלפה בזמן שההעלאה הראשונה באוויר והשנייה בתור
  release(); const [r1, r2] = await Promise.all([p1, p2]);
  assert.ok(r1.ok && r2.ok);
  assert.deepEqual(log.map(x => [x.rid, x.who, x.day, x.name]), [[c1.rid, "מבקש ראשון", "2026-12-18", "1.kml"], [c2.rid, "מבקש שני", "2026-12-19", "2.docx"]]);
  assert.equal(ens, 0, "ensureRid לא נקרא כשיש ctx.rid");
  // בלי ctx.rid — ההתנהגות הישנה (ensureRid / who / day נקראים עכשיו)
  const old = mk(null, { ensureRid: () => { ens++; return RID; } }); await old.bk.backupFiles([F("a.docx")], "v", {}); assert.equal(ens, 1); assert.equal(old.log[0].payload.rid, RID);
  // ctx.rid תקין בלבד: מזהה / יום פגומים ב-ctx נדחים בלי קריאה
  const bad = mk(); const rb = await bad.bk.backupFiles([F("a.docx")], "v", { rid: "XYZ", who: "x", day: DAY }); assert.deepEqual([rb.ok, rb.error, bad.log.length], [false, "bad_rid", 0]);
  const bd = mk(); const rd = await bd.bk.backupFiles([F("a.docx")], "v", { rid: RID, who: "x", day: "17.12.2026" }); assert.deepEqual([rd.ok, rd.error, bd.log.length], [false, "bad_day", 0]);
  const dd = mk(null, { now: () => new Date("2026-12-17T22:30:00Z") }); await dd.bk.backupFiles([F("a.docx")], "v", { rid: RID, who: "x" }); assert.equal(dd.log[0].payload.day, "2026-12-18", "ctx בלי day: היום בשעון ישראל");
});

test("ctx.abort: העלאה שבתור שהבקשה שלה השתנתה מדולגת (superseded) — לא נשלחת בקשה לשרת, הרשימה failed כנה; העלאה שכבר באוויר מסתיימת; abort שזורק = דילוג (נכשל סגור); מה שגובה קודם נשאר", async () => {
  let stale = false; const log = []; let release; const hold = new Promise(r => { release = r; });
  const bk = B.create({ call: async (a, p) => { log.push(p.name); if (log.length === 1) await hold; return OK(); }, ensureRid: () => RID, who: "x", day: DAY });
  const ctx = { rid: RID, who: "x", day: DAY, abort: () => stale };
  const p1 = bk.backupFiles([F("kml.kml", "k")], "v", ctx), p2 = bk.backupFiles([F("w.docx", "w"), F("z.json", "z")], "v", ctx);
  await untilT(() => log.length === 1); stale = true; release();
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.ok, true, "ההעלאה שכבר באוויר הסתיימה"); assert.deepEqual(log, ["kml.kml"]);
  assert.deepEqual([r2.ok, r2.error, r2.failed, r2.uploaded], [false, "superseded", ["w.docx", "z.json"], 0]);
  assert.equal(r2.message, B.MSG.superseded); assert.match(r2.message, /הבקשה שונתה/);
  // abort מתחלף באמצע הרשימה: הקובץ הראשון עלה, השני והשלישי מדולגים
  const log2 = []; let flip = false;
  const bk2 = B.create({ call: async (a, p) => { log2.push(p.name); flip = true; return OK(); }, ensureRid: () => RID, who: "x", day: DAY });
  const part = await bk2.backupFiles([F("1.docx"), F("2.docx"), F("3.docx")], "v", { rid: RID, who: "x", day: DAY, abort: () => flip });
  assert.deepEqual([part.ok, part.error, part.failed, part.count, part.uploaded, log2], [false, "superseded", ["2.docx", "3.docx"], 1, 1, ["1.docx"]]);
  const thr = mk(); const rt = await thr.bk.backupFiles([F("a.docx")], "v", { abort: () => { throw new Error("x"); } });
  assert.deepEqual([rt.ok, rt.error, thr.log.length], [false, "superseded", 0]);
  // ללא abort — לא מדלג; וקובץ שכבר גובה נספר כמכוסה גם אם הבקשה השתנתה (אין מה להעלות)
  const k = mk(); await k.bk.backupFiles([F("a.docx", "1")], "t", BD);
  const cov = await k.bk.backupFiles([F("a.docx", "1")], "t", { ...BD, abort: () => false }); assert.deepEqual([cov.ok, cov.count, cov.uploaded], [true, 1, 0]);
  // abort כבר אמת בכניסה (הבקשה הוחלפה לפני שהתור הגיע לקריאה): לא מחשבים גיבוב ולא שולחים, והתשובה superseded — גם לקובץ שכבר גובה (בקשה שהוחלפה לא מדווחת הצלחה)
  let hashed = 0, sent = 0; const pre = B.create({ call: async () => { sent++; return OK(); }, ensureRid: () => RID, who: "x", day: DAY, sha256: async () => { hashed++; return "ab"; } });
  await pre.backupFiles([F("a.kml", "1")], "t", BD); const h0 = hashed, s0 = sent;
  const early = await pre.backupFiles([F("a.kml", "1")], "t", { ...BD, abort: () => true });
  assert.deepEqual([early.ok, early.error, early.failed, hashed - h0, sent - s0], [false, "superseded", ["a.kml"], 0, 0]);
});

test("כשל לא נרשם כ״גובה״: ניסיון חוזר מעלה שוב; הצלחה חלקית — ניסיון חוזר מעלה רק את החסר, ורשימת failed כוללת את הכושל ואת מה שאחריו", async () => {
  let n = 0;
  const { bk, log } = mk(() => (++n === 2 ? { ok: false, error: "backup_failed", message: "raw" } : OK()));
  const r = await bk.backupFiles([F("a.docx"), F("b.kml"), F("c.png")], "v");
  assert.equal(r.ok, false); assert.equal(r.error, "backup_failed");
  assert.deepEqual(r.failed, ["b.kml", "c.png"]); assert.equal(r.count, 1); assert.equal(r.uploaded, 1);
  assert.equal(log.length, 2, "עוצר בכשל הראשון — לא ממשיך לקובץ השלישי");
  const r2 = await bk.backupFiles([F("a.docx"), F("b.kml"), F("c.png")], "v");
  assert.equal(r2.ok, true); assert.equal(r2.count, 3); assert.equal(r2.uploaded, 2);
  assert.equal(log.length, 4);
});

test("העלאות טוריות: קבצים בקריאה אחת, ושתי קריאות במקביל, לעולם לא חופפים ומקיימים סדר", async () => {
  const ev = []; let active = 0, maxActive = 0;
  const { bk } = mk(async p => { active++; maxActive = Math.max(maxActive, active); ev.push("s:" + p.name); await new Promise(r => setTimeout(r, 15)); ev.push("e:" + p.name); active--; return OK(); });
  const [r1, r2] = await Promise.all([bk.backupFiles([F("1.docx"), F("2.kml"), F("3.png")], "v"), bk.backupFiles([F("4.json"), F("5.zip")], "v")]);
  assert.ok(r1.ok && r2.ok);
  assert.equal(maxActive, 1);
  assert.deepEqual(ev, ["1.docx", "2.kml", "3.png", "4.json", "5.zip"].flatMap(n => ["s:" + n, "e:" + n]));
});

test("שתי קריאות במקביל על אותו קובץ ואותה גרסה: מעלה פעם אחת (השנייה ממתינה בתור ורואה את הראשונה)", async () => {
  const { bk, log } = mk(async () => { await new Promise(r => setTimeout(r, 10)); return OK(); });
  const [a, b] = await Promise.all([bk.backupFiles([F("a.docx")], "v"), bk.backupFiles([F("a.docx")], "v")]);
  assert.ok(a.ok && b.ok); assert.equal(a.uploaded + b.uploaded, 1); assert.equal(log.length, 1);
});

test("מיפוי שגיאות: כל קוד מהחוזה — הודעה קבועה בעברית, בלי טקסט גולמי מהשרת; קוד לא מוכר — הודעה כללית", async () => {
  const codes = ["bad_rid", "bad_day", "bad_file", "forbidden", "rate", "backup_full", "backup_failed", "backup_quota", "bad_action", "busy", "server", "bad_request", "auth", "expired", "blocked", "sub_expired"];
  for (const code of codes) {
    const { bk } = mk(() => ({ ok: false, error: code, message: "RAW-SERVER-TEXT <b>x</b>", scope: "user" }), { busyRetryMs: 0 });   // busy: ניסיון חוזר אחד (מיידי כאן) — ההודעה זהה
    const r = await bk.backupFiles([F("a.docx")], "v");
    assert.equal(r.ok, false, code); assert.equal(r.error, code);
    assert.equal(r.message, B.MSG[code], code);
    assert.match(r.message, /[\u0590-\u05FF]/, "בעברית: " + code);
    assert.ok(!/RAW-SERVER-TEXT|<b>/.test(r.message), "אין טקסט גולמי: " + code);
    assert.deepEqual(r.failed, ["a.docx"]);
  }
  for (const code of ["weird_code", "", "x".repeat(50), "__proto__", "constructor", "toString"]) {
    const { bk } = mk(() => ({ ok: false, error: code, message: "RAW-SERVER-TEXT" }));
    const r = await bk.backupFiles([F("a.docx")], "v");
    assert.equal(r.ok, false);
    assert.equal(r.message, code === "" ? B.MSG.bad_response : B.GENERIC, JSON.stringify(code));
    assert.ok(!/RAW-SERVER-TEXT/.test(r.message));
  }
  // bad_day = שעון מכשיר שגוי (אותו יום שנקבע בלחיצה): ההודעה אומרת לבדוק את תאריך ושעת המכשיר, ולא להתחיל מחדש
  assert.match(B.MSG.bad_day, /תאריך והשעה במכשיר/); assert.ok(!/רעננו/.test(B.MSG.bad_day));
  { const { bk } = mk(() => ({ ok: false, error: "bad_day", message: "x" })); const r = await bk.backupFiles([F("a.docx")], "v"); assert.equal(r.message, B.MSG.bad_day); }
  // שרת שטרם עודכן: ההודעה אומרת במפורש שהשרת טרם עודכן
  const { bk } = mk(() => ({ ok: false, error: "bad_action", message: "bad_action" }));
  const r = await bk.backupFiles([F("a.docx")], "v");
  assert.match(r.message, /טרם עודכן/);
  // כל הודעות המפה בעברית וקצרות
  for (const [k, m] of Object.entries(B.MSG)) { assert.match(m, /[\u0590-\u05FF]/, k); assert.ok(m.length < 140, k + " קצרה"); }
});

test("לעולם לא זורק: call שזורק סינכרונית / נדחה / נדחה ב-SyntaxError (תשובה שאינה JSON) / מחזיר זבל", async () => {
  const runs = [];
  const mkFail = (call) => B.create({ call, ensureRid: () => RID, who: "x", day: DAY, timeoutMs: 200 });
  const cases = [
    ["זריקה סינכרונית", () => { throw new Error("boom"); }, "network"],
    ["דחייה", () => Promise.reject(new Error("HTTP 502")), "network"],
    ["דחייה בלי ערך", () => Promise.reject(undefined), "network"],
    ["JSON שבור", () => Promise.reject(new SyntaxError("Unexpected token < in JSON at position 0")), "bad_response"],
    ["undefined", async () => undefined, "bad_response"],
    ["null", async () => null, "bad_response"],
    ["מחרוזת", async () => "ok", "bad_response"],
    ["מספר", async () => 42, "bad_response"],
    ["מערך", async () => [], "bad_response"],
    ["אובייקט ריק", async () => ({}), "bad_response"],
    ["ok כמחרוזת", async () => ({ ok: "true", status: "created" }), "bad_response"],
    ["ok:true בלי סטטוס", async () => ({ ok: true }), "bad_response"],
    ["ok:true עם סטטוס לא מוכר", async () => ({ ok: true, status: "weird" }), "bad_response"],
    ["ok:false בלי error", async () => ({ ok: false }), "bad_response"],
    ["ok:false עם error שאינו טקסט", async () => ({ ok: false, error: { x: 1 } }), "bad_response"],
    ["תלייה (פסק זמן)", () => new Promise(() => {}), "timeout"]
  ];
  for (const [name, call, code] of cases) {
    const bk = mkFail(call);
    let r; try { r = await bk.backupFiles([F("a.docx")], "v"); } catch (e) { assert.fail(name + ": זרק " + e); }
    assert.equal(r.ok, false, name); assert.equal(r.error, code, name); assert.equal(r.message, B.MSG[code], name);
    assert.deepEqual(r.failed, ["a.docx"], name);
    runs.push(name);
  }
  assert.equal(runs.length, cases.length);
  // ניסיון חוזר אחרי כשל (מעגל לא נתקע): שרת שחזר לפעול
  let up = false; const bk = B.create({ call: async () => (up ? OK() : Promise.reject(new Error("x"))), ensureRid: () => RID, who: "x", day: DAY });
  assert.equal((await bk.backupFiles([F("a.docx")], "v")).ok, false); up = true;
  assert.equal((await bk.backupFiles([F("a.docx")], "v")).ok, true);
});

test("קלט פגום — לא נשלחת קריאה ולא נזרקת שגיאה: מזהה / תאריך / שם / סיומת / תוכן / מבנה", async () => {
  const bad = async (files, over, code) => {
    const { bk, log } = mk(null, over);
    let r; try { r = await bk.backupFiles(files, "v"); } catch (e) { assert.fail("זרק " + e); }
    assert.equal(r.ok, false); assert.equal(r.error, code); assert.equal(log.length, 0, "אין קריאה לשרת");
  };
  await bad([F("a.docx")], { ensureRid: () => "" }, "no_rid");
  await bad([F("a.docx")], { ensureRid: () => null }, "no_rid");
  await bad([F("a.docx")], { ensureRid: () => { throw new Error("x"); } }, "no_rid");
  await bad([F("a.docx")], { ensureRid: () => "XYZ" }, "bad_rid");
  await bad([F("a.docx")], { ensureRid: () => "0123456789ABCDEF01234567" }, "bad_rid");
  await bad([F("a.docx")], { ensureRid: () => "abc" }, "bad_rid");
  await bad([F("a.docx")], { day: "17.12.2026" }, "bad_day");
  await bad([F("a.docx")], { day: () => "2026-1-7" }, "bad_day");
  await bad([{ name: "", b64: b64("x") }], null, "bad_input");
  await bad([{ b64: b64("x") }], null, "bad_input");
  await bad([{ name: "a.docx" }], null, "bad_input");
  await bad([{ name: "a.docx", b64: "" }], null, "bad_input");
  await bad([null], null, "bad_input");
  await bad(["a.docx"], null, "bad_input");
  await bad([F("a.exe")], null, "bad_file");
  await bad([F("a.DOCX")], null, "bad_file");
  await bad([F("noext")], null, "bad_file");
  await bad("not-an-array", null, "bad_input");
  await bad(undefined, null, "bad_input");
  const none = B.create({ ensureRid: () => RID, who: "x", day: DAY });   // בלי call
  assert.equal((await none.backupFiles([F("a.docx")], "v")).ok, false);
});

test("כבוי (features.backup=false): אין קריאות והתוצאה ok; דגל כפונקציה נבדק בכל קריאה", async () => {
  let on = false; const { bk, log } = mk(null, { enabled: () => on });
  const r = await bk.backupFiles([F("a.docx")], "v");
  assert.deepEqual([r.ok, r.disabled, r.count, r.uploaded, log.length], [true, true, 0, 0, 0]);
  on = true; assert.equal((await bk.backupFiles([F("a.docx")], "v")).uploaded, 1);
  assert.equal((await mk(null, { enabled: false }).bk.backupFiles([F("a.docx")], "v")).disabled, true);
  // דגל שזורק = הגיבוי פעיל (נכשל סגור)
  const t = mk(null, { enabled: () => { throw new Error("x"); } });
  assert.equal((await t.bk.backupFiles([F("a.docx")], "v")).uploaded, 1);
  assert.equal(B.isEnabled(undefined), true); assert.equal(B.isEnabled({}), true); assert.equal(B.isEnabled({ features: {} }), true);
  assert.equal(B.isEnabled({ features: { backup: true } }), true); assert.equal(B.isEnabled({ features: { backup: false } }), false);
  assert.equal(B.isEnabled({ features: { backup: 0 } }), true, "רק false מפורש מכבה");
});

test("who: רווחים מכווצים, נחתך ל-60 תווים (בלי לחצות זוג חלופי), ריק נשלח כריק (השרת משתמש בשם החשבון); day ברירת מחדל = היום בשעון ישראל", async () => {
  const long = "א".repeat(59) + "😀😀😀";
  const { bk, log } = mk(null, { who: () => "  דנה \n  כהן  ", day: undefined, now: () => new Date("2026-12-17T22:30:00Z") });
  await bk.backupFiles([F("a.docx")], "v");
  assert.equal(log[0].payload.who, "דנה כהן"); assert.equal(log[0].payload.day, "2026-12-18");
  const t = mk(null, { who: long }); await t.bk.backupFiles([F("a.docx")], "v");
  assert.equal(Array.from(t.log[0].payload.who).length, 60); assert.ok(!/[\ud800-\udbff]$/.test(t.log[0].payload.who));
  const e = mk(null, { who: undefined }); await e.bk.backupFiles([F("a.docx")], "v"); assert.equal(e.log[0].payload.who, "");
  const a = mk(null, { ensureRid: async () => RID, who: async () => "אסינכרוני" }); await a.bk.backupFiles([F("a.docx")], "v"); assert.equal(a.log[0].payload.who, "אסינכרוני");
});

test("place (שם הקובץ: <שם המבקש> - <מקום> - <תאריך>): נשלח רק כשיש, מרווחים מכווצים, נחתך ל-60 תווים בלי לחצות זוג חלופי; בלי מקום המטען זהה לקודם; ctx.place נשלח כמות שהוא (נקבע בלחיצה)", async () => {
  const none = mk(); await none.bk.backupFiles([F("a.docx")], "v");
  assert.ok(!("place" in none.log[0].payload), "בלי מקום — אין שדה place"); assert.deepEqual(Object.keys(none.log[0].payload).sort(), ["b64", "day", "mime", "name", "rid", "who"]);
  const p = mk(null, { place: () => "  קיבוץ \n  עין   גב  " }); await p.bk.backupFiles([F("a.docx")], "v");
  assert.equal(p.log[0].payload.place, "קיבוץ עין גב"); assert.deepEqual(Object.keys(p.log[0].payload).sort(), ["b64", "day", "mime", "name", "place", "rid", "who"]);
  const long = "ב".repeat(59) + "😀😀😀"; const t = mk(null, { place: long }); await t.bk.backupFiles([F("a.docx")], "v");
  assert.equal(Array.from(t.log[0].payload.place).length, 60); assert.ok(!/[\ud800-\udbff]$/.test(t.log[0].payload.place));
  const e = mk(null, { place: "   " }); await e.bk.backupFiles([F("a.docx")], "v"); assert.ok(!("place" in e.log[0].payload), "מקום ריק — לא נשלח");
  const a = mk(null, { place: async () => "אסינכרוני" }); await a.bk.backupFiles([F("a.docx")], "v"); assert.equal(a.log[0].payload.place, "אסינכרוני");
  // ctx: נשלח כפי שנקבע בלחיצה, גם אם ה-accessor אומר משהו אחר; בלי ctx.place — אין שדה (לא נופלים ל-accessor של בקשה אחרת)
  const c = mk(null, { place: () => "מקום אחר" }); await c.bk.backupFiles([F("a.docx")], "v", { rid: RID, who: "מבקש", place: " חיפה ", day: DAY });
  assert.deepEqual([c.log[0].payload.who, c.log[0].payload.place], ["מבקש", "חיפה"]);
  const c2 = mk(null, { place: () => "מקום אחר" }); await c2.bk.backupFiles([F("a.docx")], "v", { rid: RID, who: "מבקש", day: DAY }); assert.ok(!("place" in c2.log[0].payload));
});

test("reset: מנקה כפילויות (העלאה חוזרת), ומבטל קריאה בעיצומה — היא מסתיימת ב-reset ולא נרשמת", async () => {
  const { bk, log } = mk();
  await bk.backupFiles([F("a.docx")], "v"); bk.reset();
  assert.equal((await bk.backupFiles([F("a.docx")], "v")).uploaded, 1); assert.equal(log.length, 2);
  let release; const gate = new Promise(r => { release = r; });
  const s = mk(async () => { await gate; return OK(); });
  const p = s.bk.backupFiles([F("a.docx"), F("b.kml")], "v");
  await untilT(() => s.log.length === 1); s.bk.reset(); release();
  const r = await p;
  assert.deepEqual([r.ok, r.error], [false, "reset"]); assert.deepEqual(r.failed, ["a.docx", "b.kml"]);
  assert.equal(s.log.length, 1, "הקובץ השני לא נשלח");
  assert.equal(s.bk.state().done, 0, "התוצאה אחרי reset לא נרשמה");
  assert.equal((await s.bk.backupFiles([F("a.docx")], "v")).uploaded, 1, "אחרי reset אפשר להעלות שוב");
});

test("עזרים: normalize (bytes / Blob / טקסט / data URL), b64Bytes, ilDay (חורף וקיץ), newRid", async () => {
  const bytes = new Uint8Array([1, 2, 3, 250, 251]);
  assert.equal((await B.normalize({ name: "a.png", bytes })).b64, Buffer.from(bytes).toString("base64"));
  assert.equal((await B.normalize({ name: "a.png", bytes: bytes.buffer })).b64, Buffer.from(bytes).toString("base64"));
  assert.equal((await B.normalize({ name: "a.png", blob: new Blob([bytes]) })).b64, Buffer.from(bytes).toString("base64"));
  assert.equal((await B.normalize({ name: "a.json", text: "שלום" })).b64, Buffer.from("שלום", "utf8").toString("base64"));
  assert.equal((await B.normalize({ name: "a.png", b64: "data:image/png;base64,AAEC" })).b64, "AAEC");
  assert.equal((await B.normalize({ name: "a.png", b64: "AAEC", mime: "image/png", token: 7 })).token, "7");
  await assert.rejects(B.normalize({ name: "a.png", bytes: 5 }), e => e.code === "bad_input");
  for (const n of [0, 1, 2, 3, 4, 5, 100, 4097]) { const buf = Buffer.alloc(n, 7); assert.equal(B.b64Bytes(buf.toString("base64")), n, "n=" + n); }
  assert.equal(B.ilDay(new Date("2026-12-17T21:59:59Z")), "2026-12-17"); assert.equal(B.ilDay(new Date("2026-12-17T22:00:00Z")), "2026-12-18");   // חורף UTC+2
  assert.equal(B.ilDay(new Date("2026-07-01T20:59:59Z")), "2026-07-01"); assert.equal(B.ilDay(new Date("2026-07-01T21:00:00Z")), "2026-07-02");   // קיץ UTC+3
  const rid = B.newRid(); assert.match(rid, B.RID_RE); assert.notEqual(rid, B.newRid());
});

test("הצלחה לפי סטטוס השרת: created / same / versioned כולם מכוסים", async () => {
  for (const st of ["created", "same", "versioned"]) {
    const { bk } = mk(() => OK(st));
    const r = await bk.backupFiles([F("a.docx")], "v"); assert.equal(r.ok, true, st); assert.equal(r.count, 1);
  }
});

test("רשימה ריקה: ok בלי קריאות", async () => {
  const { bk, log } = mk(); const r = await bk.backupFiles([], "v");
  assert.deepEqual([r.ok, r.count, r.uploaded, log.length], [true, 0, 0, 0]);
});

/* ---------- הודעות מגבלות: הודעה מדויקת לכל סוג מגבלה בשרת (rate / backup_full), בלי טקסט גולמי ---------- */
// הנוסחים כפי ש-Code.gs מרכיב אותם (backupRate_ / backupErr_ ב-backupFile): שעתי / יומי נבחרים לפי המגבלה שנפגעה
const SRV = {
  rate_calls: "יותר מדי פעולות גיבוי בשעה האחרונה — נסו שוב בעוד זמן מה",
  rate_writes_hour: "הגעתם למגבלת מספר הקבצים בגיבוי השעתית (200 בשעה) — נסו שוב מאוחר יותר",
  rate_writes_day: "הגעתם למגבלת מספר הקבצים בגיבוי היומית (1000 ביום) — נסו שוב מאוחר יותר",
  rate_bytes_hour: "הגעתם למגבלת נפח הגיבוי השעתית (600MB בשעה) — נסו שוב מאוחר יותר",
  rate_bytes_day: "הגעתם למגבלת נפח הגיבוי היומית (1500MB ביום) — נסו שוב מאוחר יותר",
  rate_new: "יותר מדי בקשות חדשות בשעה האחרונה — נסו שוב בעוד זמן מה"
};
const SRV_FULL = { backup_full: "תיקיית הגיבוי של הבקשה מלאה (עד 300 קבצים או 400MB) — פנו לתמיכה", backup_full_same: "יש יותר מדי בקשות באותו שם ובאותו תאריך" };

test("מגבלות: כל סוג מגבלה של השרת מקבל הודעה קבועה משלו; error נשאר rate / backup_full ו-reason מפרט", async () => {
  const seen = new Set();
  for (const [reason, text] of Object.entries(SRV)) {
    const { bk } = mk(() => ({ ok: false, error: "rate", scope: "user", kind: "backup", message: text }));
    const r = await bk.backupFiles([F("a.docx")], "v");
    assert.equal(r.ok, false); assert.equal(r.error, "rate", reason); assert.equal(r.reason, reason);
    assert.equal(r.message, B.MSG[reason], reason); assert.notEqual(r.message, B.MSG.rate, reason + ": לא ההודעה הכללית");
    assert.deepEqual(r.failed, ["a.docx"]);
    assert.ok(!seen.has(r.message), reason + ": הודעה ייחודית"); seen.add(r.message);
    assert.ok(!/200|1000|1500|600|MB/.test(r.message), reason + ": בלי מספרי השרת");
  }
  for (const [reason, text] of Object.entries(SRV_FULL)) {
    const { bk } = mk(() => ({ ok: false, error: "backup_full", message: text }));
    const r = await bk.backupFiles([F("a.docx")], "v");
    assert.equal(r.error, "backup_full", reason);
    if (reason === "backup_full") { assert.equal(r.reason, undefined); assert.equal(r.message, B.MSG.backup_full); }
    else { assert.equal(r.reason, reason); assert.equal(r.message, B.MSG[reason]); }
    assert.ok(!/300|400|MB/.test(r.message), reason + ": בלי מספרי השרת");
  }
  assert.equal(seen.size, 6);
});

test("מגבלות: כל הודעה אומרת להמתין (או מה לעשות) ו/או לפנות לתמיכה; מגבלה שעתית ≠ יומית; בלי טקסט גולמי של השרת", async () => {
  for (const k of ["rate", "rate_calls", "rate_writes_hour", "rate_writes_day", "rate_bytes_hour", "rate_bytes_day", "rate_new", "backup_full", "backup_full_same"]) {
    const m = B.MSG[k];
    assert.match(m, /[\u0590-\u05FF]/, k); assert.ok(m.length < 120, k + " קצרה: " + m.length);
    assert.match(m, /המתינו|נסו שוב|פנו לתמיכה/, k + " אומרת מה לעשות");
  }
  for (const k of ["rate_writes_hour", "rate_bytes_hour"]) assert.match(B.MSG[k], /שעתית/, k);
  for (const k of ["rate_writes_day", "rate_bytes_day"]) assert.match(B.MSG[k], /יומית/, k);
  assert.match(B.MSG.rate_writes_hour, /מספר הקבצים/); assert.match(B.MSG.rate_bytes_hour, /נפח/);
  assert.match(B.MSG.rate, /מגבלת הגיבוי/); assert.match(B.MSG.backup_full, /מלאה/);   // ה-e2e מצפה לשתי המחרוזות בהודעות הכלליות
  assert.notEqual(B.MSG.backup_full_same, B.MSG.backup_full); assert.ok(!/מלאה/.test(B.MSG.backup_full_same), "גלישת שם ≠ תיקייה מלאה");
  // backup_full_same: שם תיקיית הגיבוי הוא ״<שם המבקש> - <מקום> - <dd.mm.yy>״ (Code.gs backupFile: backupBase_(who, place, dd); who = שדה ״שם המבקש״ או שם החשבון; המקום והתאריך נקבעים בתחילת הבקשה ואינם משתנים בעריכה) — לכן ההודעה אינה מורה לשנות את שם האתר, ואומרת מה באמת קרה ולמי לפנות
  assert.equal(B.MSG.backup_full_same, "יש יותר מדי בקשות עם אותו שם מבקש, אותו מקום ואותו תאריך — פנו לתמיכה."); assert.ok(!/שם האתר|שנו/.test(B.MSG.backup_full_same), "אין עצה לשנות את שם האתר");
  { const gs = (await import("node:fs")).readFileSync(path.join(ROOT, "apps-script/Code.gs"), "utf8"); assert.ok(/var base = backupBase_\(who, place, dd\)/.test(gs) && /var who = backupText_\(typeof r\.who === 'string' \? r\.who : ''/.test(gs) && /var place = backupText_\(typeof r\.place === 'string' \? r\.place : ''/.test(gs), "Code.gs: שם התיקייה = שם המבקש - מקום - תאריך הבקשה (לא שם האתר החופשי ולא תאריך הטיסה)"); assert.ok(!/siteName|site_name/.test(gs.slice(gs.indexOf("backupFile: function"), gs.indexOf("backupFile: function") + 9000)), "backupFile אינו משתמש בשם האתר"); }
  // מגבלות שעתיות (ספירה לפי שעה שעונית בשרת: readRateHit_ / backupNewKey_ — Math.floor(now / 3600000)): ההמתנה עד שעה, לא ״מעט״
  for (const k of ["rate_calls", "rate_new", "rate_writes_hour", "rate_bytes_hour"]) { assert.match(B.MSG[k], /המתינו עד שעה/, k + ": ההמתנה עד שעה"); assert.ok(!/מעט/.test(B.MSG[k]), k + ": בלי ״מעט״"); }
  for (const k of ["rate_writes_day", "rate_bytes_day"]) assert.match(B.MSG[k], /בעוד כמה שעות/, k);
  // יומי מזוהה לפי כל אחת משתי המילים שבנוסח השרת (״יומית״ בשם המגבלה, ״ביום״ בסוגריים)
  assert.equal(B.rateReason("rate", "מספר הקבצים בגיבוי היומית"), "rate_writes_day"); assert.equal(B.rateReason("rate", "מספר הקבצים (1000 ביום)"), "rate_writes_day");
  assert.equal(B.rateReason("rate", "נפח הגיבוי היומית"), "rate_bytes_day"); assert.equal(B.rateReason("rate", "נפח (1500MB ביום)"), "rate_bytes_day");
  assert.equal(B.rateReason("rate", "מספר הקבצים בגיבוי השעתית"), "rate_writes_hour"); assert.equal(B.rateReason("rate", "נפח הגיבוי השעתית (600MB בשעה)"), "rate_bytes_hour");
  // מילות הזיהוי בתוך טקסט עוין: ההודעה היא עדיין הקבועה (לא הטקסט)
  const evil = "<b>x</b> פעולות גיבוי https://evil.example";
  const { bk } = mk(() => ({ ok: false, error: "rate", message: evil }));
  const r = await bk.backupFiles([F("a.docx")], "v");
  assert.equal(r.reason, "rate_calls"); assert.equal(r.message, B.MSG.rate_calls); assert.ok(!/evil|<b>/.test(r.message));
});

test("מגבלות: טקסט שרת לא מוכר / חסר / לא מחרוזת / קוד אחר ← ההודעה הכללית של הקוד, בלי reason", async () => {
  for (const text of ["RAW-SERVER-TEXT", "", undefined, null, 7, { a: 1 }, ["פעולות גיבוי"]]) {
    for (const [code, generic] of [["rate", B.MSG.rate], ["backup_full", B.MSG.backup_full]]) {
      const { bk } = mk(() => ({ ok: false, error: code, message: text }));
      const r = await bk.backupFiles([F("a.docx")], "v");
      assert.equal(r.error, code); assert.equal(r.message, generic, code + " " + JSON.stringify(text)); assert.equal(r.reason, undefined);
    }
  }
  assert.equal(B.rateReason("busy", SRV.rate_calls), ""); assert.equal(B.rateReason("backup_failed", SRV_FULL.backup_full_same), "");
  assert.equal(B.rateReason("rate", undefined), ""); assert.equal(B.rateReason(undefined, SRV.rate_calls), ""); assert.equal(B.rateReason("__proto__", "x"), "");
  assert.equal(B.rateReason("backup_full", SRV_FULL.backup_full), "");   // מלאה: ההודעה הכללית של הקוד היא כבר המדויקת
  // reason שהשרת מדווח כ-error (לא rate) אינו מפעיל מיפוי: הוא קוד לא מוכר או הודעה קבועה לפי שמו — לעולם לא טקסט השרת
  const { bk } = mk(() => ({ ok: false, error: "rate_calls", message: "RAW-SERVER-TEXT" }));
  const r = await bk.backupFiles([F("a.docx")], "v"); assert.equal(r.message, B.MSG.rate_calls); assert.ok(!/RAW/.test(r.message));
});

test("מגבלות: ההעלאה נעצרת בכשל הראשון (failed = הקבצים שנותרו) וההודעה המפורטת מגיעה גם בקובץ שני", async () => {
  const { bk, log } = mk((p, n) => (n === 2 ? { ok: false, error: "rate", scope: "user", kind: "backup", message: SRV.rate_writes_day } : OK()));
  const r = await bk.backupFiles([F("a.docx"), F("b.kml"), F("c.png")], "v");
  assert.equal(r.ok, false); assert.equal(r.reason, "rate_writes_day"); assert.equal(r.message, B.MSG.rate_writes_day);
  assert.equal(r.count, 1); assert.deepEqual(r.failed, ["b.kml", "c.png"]); assert.equal(log.length, 2);
});

test("מגבלות: נוסחי השרת שהמיפוי מזהה עדיין קיימים ב-Code.gs (backupFile) — שינוי נוסח בשרת מחייב עדכון המיפוי", async () => {
  const fs = await import("node:fs");
  const gs = fs.readFileSync(path.join(ROOT, "apps-script/Code.gs"), "utf8");
  const sec = gs.slice(gs.indexOf("backupRate_("), gs.indexOf("backupRate_(") + 6000);
  for (const frag of ["פעולות גיבוי בשעה האחרונה", "מספר הקבצים בגיבוי ה", "'שעתית (", "'יומית (", "נפח הגיבוי ה", "בקשות חדשות בשעה האחרונה", "תיקיית הגיבוי של הבקשה מלאה", "בקשות באותו שם ובאותו תאריך"])
    assert.ok(gs.includes(frag), "Code.gs: " + frag);
  assert.ok(sec.length > 100);
  // כל נוסח בדיקה כאן הוא בדיוק מה שהשרת מרכיב (אותם תבניות): שעתי / יומי מופרדים במילה ולא במספר
  assert.ok(/יומית|ביום/.test(SRV.rate_writes_day) && !/יומית|ביום/.test(SRV.rate_writes_hour) && /יומית|ביום/.test(SRV.rate_bytes_day) && !/יומית|ביום/.test(SRV.rate_bytes_hour));
});

/* =============== P2: busy — ניסיון חוזר אחד; הודעות ניטרליות למשתמש רגיל (userMessage) =============== */
// ממתינים בפועל כמה מ״ש שביקשו: מחליפים את setTimeout כך שהשהיה של 2000 מ״ש (הניסיון החוזר) רצה מיד, ורושמים כל השהיה
const withFastBusy = async fn => {
  const orig = globalThis.setTimeout, delays = [];
  globalThis.setTimeout = (f, ms, ...a) => { delays.push(ms); return orig(f, ms === B.BUSY_RETRY_MS ? 1 : ms, ...a); };
  try { return await fn(delays); } finally { globalThis.setTimeout = orig; }
};
const BUSY = { ok: false, error: "busy", message: "השרת עסוק, נסו שוב" };

test("busy: הקריאה נשלחת שוב פעם אחת אחרי 2000 מ״ש — אותה בקשה בדיוק; ההצלחה נספרת פעם אחת (count / uploaded) והקובץ מסומן כמגובה", async () => {
  await withFastBusy(async delays => {
    const { bk, log } = mk((p, n) => n === 1 ? BUSY : OK());
    const r = await bk.backupFiles([F("a.docx")], "v");
    assert.deepEqual([r.ok, r.count, r.uploaded], [true, 1, 1]); assert.equal(log.length, 2); assert.deepEqual(log[1].payload, log[0].payload); assert.equal(log[1].action, "backupFile");
    assert.ok(delays.includes(2000) && delays.filter(d => d === 2000).length === 1, "השהיה אחת של 2000 מ״ש: " + delays.join(","));
    const again = await bk.backupFiles([F("a.docx")], "v"); assert.deepEqual([again.ok, again.count, again.uploaded], [true, 1, 0]); assert.equal(log.length, 2, "מגובה פעם אחת — אין העלאה נוספת");
  });
  assert.equal(B.BUSY_RETRY_MS, 2000);
});
test("busy פעמיים: נכשל סגור עם ההודעה של busy — שתי קריאות בלבד (לא שלוש); נכשל חלקי: הקבצים שנותרו ב-failed, והראשון נספר", async () => {
  await withFastBusy(async () => {
    const { bk, log } = mk(() => BUSY);
    const r = await bk.backupFiles([F("a.docx")], "v"); assert.deepEqual([r.ok, r.error, r.message, r.failed, r.count, r.uploaded], [false, "busy", B.MSG.busy, ["a.docx"], 0, 0]); assert.equal(log.length, 2);
    const m = mk((p, n) => n === 1 ? OK() : BUSY); const r2 = await m.bk.backupFiles([F("a.docx"), F("b.docx"), F("c.docx")], "v"); assert.deepEqual([r2.ok, r2.error, r2.failed, r2.count, r2.uploaded], [false, "busy", ["b.docx", "c.docx"], 1, 1]); assert.equal(m.log.length, 3, "a + b + ניסיון חוזר של b");
    const m3 = mk((p, n) => n === 2 ? BUSY : OK()); const r3 = await m3.bk.backupFiles([F("a.docx"), F("b.docx"), F("c.docx")], "v"); assert.deepEqual([r3.ok, r3.count, r3.uploaded], [true, 3, 3]); assert.equal(m3.log.length, 4);
    assert.deepEqual(m3.log.map(x => x.payload.name), ["a.docx", "b.docx", "b.docx", "c.docx"]);
  });
});
test("busy: רק busy מנוסה שוב — כל קוד שגיאה אחר, חריגת רשת, פסק זמן ותשובה לא תקינה = קריאה אחת בלבד", async () => {
  await withFastBusy(async () => {
    for (const code of ["bad_rid", "bad_day", "bad_file", "forbidden", "rate", "backup_full", "backup_failed", "backup_quota", "bad_action", "server", "bad_request", "auth", "expired", "blocked", "sub_expired", "weird"]) {
      const { bk, log } = mk(() => ({ ok: false, error: code, message: "x" })); const r = await bk.backupFiles([F("a.docx")], "v"); assert.equal(r.ok, false, code); assert.equal(log.length, 1, code + ": ללא ניסיון חוזר");
    }
    for (const h of [() => { throw new Error("net"); }, () => Promise.reject(new Error("net")), () => Promise.reject(new SyntaxError("Unexpected token")), () => "לא JSON", () => ({ ok: true, status: "weird" })]) { const { bk, log } = mk(h); const r = await bk.backupFiles([F("a.docx")], "v"); assert.equal(r.ok, false); assert.equal(log.length, 1); }
    const t = mk(() => new Promise(() => {}), { timeoutMs: 20 }); const r = await t.bk.backupFiles([F("a.docx")], "v"); assert.equal(r.error, "timeout"); assert.equal(t.log.length, 1);
    // תשובת הצלחה / כשל אחרי busy: כשל אחר בניסיון השני — הקוד של הניסיון השני
    const m = mk((p, n) => n === 1 ? BUSY : { ok: false, error: "rate", message: "פעולות גיבוי בשעה" }); const r2 = await m.bk.backupFiles([F("a.docx")], "v"); assert.equal(r2.error, "rate"); assert.equal(r2.reason, "rate_calls"); assert.equal(m.log.length, 2);
  });
});
test("busy: reset / superseded בזמן ההמתנה — אין קריאה שנייה (reset / superseded), ההעלאה לא נרשמת", async () => {
  { const { bk, log } = mk((p, n) => n === 1 ? BUSY : OK(), { busyRetryMs: 60 }); const p = bk.backupFiles([F("a.docx")], "v"); await untilT(() => log.length >= 1); bk.reset(); const r = await p;
    assert.deepEqual([r.ok, r.error, r.failed], [false, "reset", ["a.docx"]]); assert.equal(log.length, 1); const again = await bk.backupFiles([F("a.docx")], "v"); assert.equal(again.uploaded, 1, "לא נרשם כמגובה"); }
  { let stale = false; const { bk, log } = mk((p, n) => n === 1 ? BUSY : OK(), { busyRetryMs: 60 }); const p = bk.backupFiles([F("a.docx")], "v", { rid: RID, who: "x", day: DAY, abort: () => stale }); await untilT(() => log.length >= 1); stale = true; const r = await p;
    assert.deepEqual([r.ok, r.error, r.failed], [false, "superseded", ["a.docx"]]); assert.equal(log.length, 1); }
  { const { bk, log } = mk((p, n) => n === 1 ? BUSY : OK(), { busyRetryMs: 5 }); const r = await bk.backupFiles([F("a.docx")], "v", { rid: RID, who: "x", day: DAY, abort: () => { throw new Error("x"); } }); assert.equal(r.error, "superseded"); assert.equal(log.length, 0, "abort שזורק — לא נשלח דבר"); }
});
test("busy: busyRetryMs — 0 מיידי, ערך לא תקין (שלילי / טקסט / מעל 10 שנ׳ / NaN) = ברירת המחדל 2000; ההמתנה אינה חוסמת את התור שמאחוריה בסדר (טורי)", async () => {
  await withFastBusy(async delays => {
    for (const v of [-1, "5", 10001, NaN, null, undefined]) { delays.length = 0; const { bk, log } = mk((p, n) => n === 1 ? BUSY : OK(), { busyRetryMs: v }); const r = await bk.backupFiles([F("a.docx")], "v"); assert.ok(r.ok && log.length === 2, String(v)); assert.ok(delays.includes(2000), String(v) + ": " + delays); }
    delays.length = 0; { const { bk, log } = mk((p, n) => n === 1 ? BUSY : OK(), { busyRetryMs: 0 }); const r = await bk.backupFiles([F("a.docx")], "v"); assert.ok(r.ok && log.length === 2); assert.ok(delays.includes(0) && !delays.includes(2000), delays.join(",")); }
    // טורי: שתי קריאות במקביל — השנייה ממתינה לראשונה כולל הניסיון החוזר שלה
    { const { bk, log } = mk((p, n) => n === 1 ? BUSY : OK()); const [x, y] = await Promise.all([bk.backupFiles([F("a.docx")], "v"), bk.backupFiles([F("b.docx")], "v")]); assert.ok(x.ok && y.ok); assert.deepEqual(log.map(l => l.payload.name), ["a.docx", "a.docx", "b.docx"]); }
  });
});
test("userMessage: משתמש רגיל — שורה ניטרלית אחת בעברית פשוטה, בלי ״גיבוי / דרייב / מודול / השרת טרם עודכן / Ctrl״ וללא פרטי תחזוקה; המדויקת (MSG) נשארת למנהל", () => {
  const TECH = /גיבוי|דרייב|מודול|טרם עודכן|Ctrl|מגבלה|מכסה|תיקיית|מזהה|שרת/;
  const maint = ["timeout", "bad_response", "bad_action", "bad_input", "bad_file", "backup_failed", "backup_quota", "server", "bad_request", "internal", "rate", "bad_rid", "no_rid", "no_module", "forbidden", "backup_full", "backup_full_same", "reset", "superseded"];
  for (const c of maint) { const u = B.userMessage(c); assert.match(u, /[\u0590-\u05FF]/, c); assert.ok(!TECH.test(u), c + ": " + u); assert.notEqual(u, B.MSG[c], c + ": ניטרלי שונה מהמדויק"); assert.ok(u.length <= 90, c + ": " + u.length); }
  assert.equal(B.userMessage("bad_action"), "לא ניתן להוריד כרגע — נסו שוב בעוד כמה דקות; אם הבעיה נמשכת פנו לתמיכה."); assert.equal(B.userMessage("no_module"), "לא ניתן להוריד כרגע — רעננו את הדף ונסו שוב; אם הבעיה נמשכת פנו לתמיכה.");
  assert.equal(B.userMessage("backup_full"), "לא ניתן להוריד כרגע — פנו לתמיכה."); assert.equal(B.userMessage("busy"), "לא ניתן להוריד כרגע — נסו שוב בעוד רגע.");
  assert.match(B.userMessage("network"), /אין חיבור/); assert.match(B.userMessage("bad_day"), /תאריך והשעה במכשיר/); assert.ok(!/גיבוי|דרייב/.test(B.userMessage("network") + B.userMessage("bad_day")));
  // הודעות שאומרות מתי לנסות שוב, וכן התחברות / חסימה — זהות לכולם
  for (const c of ["rate_calls", "rate_writes_hour", "rate_writes_day", "rate_bytes_hour", "rate_bytes_day", "rate_new", "auth", "expired", "blocked", "sub_expired"]) assert.equal(B.userMessage(c), B.MSG[c], c);
  for (const c of ["rate_calls", "rate_writes_hour", "rate_writes_day", "rate_bytes_hour", "rate_bytes_day", "rate_new"]) assert.match(B.userMessage(c), /המתינו|נסו שוב בעוד/, c);
  // קוד לא מוכר / מסוכן => הנוסח הכללי הניטרלי (לא GENERIC שמזכיר דרייב)
  for (const c of ["weird", "", "__proto__", "constructor", "toString", null, undefined, 5, {}]) assert.equal(B.userMessage(c), B.userMessage("server"), String(c)); assert.ok(!TECH.test(B.userMessage("weird")));
  // כל מפתח ניטרלי הוא קוד אמיתי שיש לו הודעה מדויקת; ההודעות המדויקות לא השתנו
  for (const k of Object.keys(B.USER_MSG)) assert.ok(Object.prototype.hasOwnProperty.call(B.MSG, k), k);
  assert.equal(B.MSG.bad_action, "השרת טרם עודכן לגיבוי בדרייב — לא ניתן להוריד כרגע. פנו לתמיכה."); assert.equal(B.MSG.no_module, "מודול הגיבוי לא נטען — רעננו את הדף (Ctrl+F5) ונסו שוב; אם זה חוזר, פנו לתמיכה."); assert.equal(B.GENERIC, "הגיבוי בדרייב נכשל — נסו שוב; אם זה חוזר, פנו לתמיכה.");
});

/* =============== P2: ui.js — ניתוב הודעות הגיבוי (מנהל / תצוגה מתקדמת מול נרשם רגיל) והערת backup_notice =============== */
const UI = fs.readFileSync(path.join(ROOT, "members-k38p/requests/js/ui.js"), "utf8");
const grab = (re, what) => { const m = re.exec(UI); assert.ok(m, "ui.js: " + what); return m[0]; };
const FN_GATE = grab(/  async function backupGate\(files, c, o\) \{[^]*?\n  \}\n/, "backupGate"), FN_NOTICE = grab(/  function bkNoticeRender\(\) \{[^]*?\n  \}\n/, "bkNoticeRender");
const CONSTS = ["NO_BK_MODULE", "BK_NEUTRAL_NOMOD", "bkText", "bkWork", "bkChanged", "bkLine"].map(n => grab(new RegExp("  const " + n + " = [^\\n]*\\n"), n)).join("");
const harness = (o) => {
  o = o || {};
  const S = { cfg: o.cfg || {}, rid: "r", rev: 1, res: {}, sending: false }, C = { ilToday: () => "2026-12-17" };
  const state = { adv: !!o.adv, M: o.noModule ? null : B };
  const el = [];   // אלמנטים מדומים: ה-DOM של כרטיס ״הפקות״
  const row = { parentNode: null, insertAdjacentElement(pos, e) { el.push([pos, e]); e.parentNode = host; this.sibling = e; return e; } }, host = { querySelector: sel => sel === ".row" ? row : null, appendChild(e) { el.push(["append", e]); e.parentNode = host; } };
  row.parentNode = host;
  let notice = null;
  const $ = id => id === "actions" ? host : id === "bkNotice" ? notice : null;
  const document = { createElement: () => new Proxy({ id: "", className: "", attrs: {}, textContent: "", setAttribute(k, v) { this.attrs[k] = v; }, remove() { notice = null; } }, { set(t, k, v) { t[k] = v; if (k === "id" && v === "bkNotice") notice = t; return true; } }) };
  const calls = [];
  const bk = { backupFiles: async () => o.result };
  const f = new Function("BKM", "isAdv", "sup", "bkOn", "bkGet", "bkSameReq", "renewRid", "S", "C", "bkStale", "bkLedger", "bkKey", "$", "document", CONSTS + FN_GATE + FN_NOTICE + "\nreturn { backupGate, bkText, bkWork, bkChanged, bkLine, bkNoticeRender, NO_BK_MODULE, BK_NEUTRAL_NOMOD };");
  const api = f(() => state.M, () => state.adv, t => t + (t.includes("פנו לתמיכה") ? "[SUP]" : ""), () => true, () => (state.M ? bk : null), () => true, () => {}, S, C, () => () => false, new Map(), () => "", $, document);
  return Object.assign(api, { S, state, el, notice: () => notice, calls });
};
test("ui.js backupGate: מנהל / תצוגה מתקדמת — ההודעה המדויקת כמו היום (עם sup); נרשם רגיל — שורה ניטרלית (בלי גיבוי / דרייב / מודול); מגבלות עם זמן המתנה זהות לכולם; superseded ללא sup", async () => {
  const R = (error, extra) => Object.assign({ ok: false, error, message: B.message(error), failed: ["a.docx"], count: 0, uploaded: 0 }, extra || {});
  const TECH = /גיבוי|דרייב|מודול|טרם עודכן|Ctrl/;
  for (const code of ["bad_action", "no_module", "backup_failed", "backup_quota", "busy", "server", "internal", "timeout", "network", "bad_response", "backup_full", "forbidden", "bad_rid"]) {
    const a = harness({ adv: true, result: R(code) }), g1 = await a.backupGate([{ name: "a.docx" }], { rid: "r", rev: 1, res: a.S.res, token: "t" }, {});
    assert.deepEqual([g1.ok, g1.error, g1.message], [false, code, a.state.M.message(code) + (a.state.M.message(code).includes("פנו לתמיכה") ? "[SUP]" : "")], "מנהל: " + code);
    const u = harness({ adv: false, result: R(code) }), g2 = await u.backupGate([{ name: "a.docx" }], { rid: "r", rev: 1, res: u.S.res, token: "t" }, {});
    assert.equal(g2.error, code);
    assert.equal(g2.message.replace("[SUP]", ""), B.userMessage(code), "נרשם: " + code); assert.ok(!TECH.test(g2.message), code + ": " + g2.message);
  }
  // מגבלה עם זמן המתנה: reason מכריע, ההודעה זהה לכולם
  for (const adv of [true, false]) { const h = harness({ adv, result: R("rate", { reason: "rate_calls", message: B.MSG.rate_calls }) }), g = await h.backupGate([{ name: "a.docx" }], { rid: "r", rev: 1, res: h.S.res, token: "t" }, {}); assert.equal(g.message, B.MSG.rate_calls, "adv=" + adv); }
  // superseded: בלי sup; למשתמש רגיל — בלי ״גיבוי״
  { const h = harness({ adv: true, result: R("superseded") }), g = await h.backupGate([{ name: "a.docx" }], { rid: "r", rev: 1, res: h.S.res, token: "t" }, {}); assert.equal(g.message, B.MSG.superseded); }
  { const h = harness({ adv: false, result: R("superseded") }), g = await h.backupGate([{ name: "a.docx" }], { rid: "r", rev: 1, res: h.S.res, token: "t" }, {}); assert.equal(g.message, B.USER_MSG.superseded); assert.ok(!/גיבוי/.test(g.message)); }
  // אין מודול: מנהל — הודעת המודול המדויקת; נרשם — שורת רענון ניטרלית; בשני המקרים error=no_module וכשל סגור
  { const h = harness({ adv: true, noModule: true }), g = await h.backupGate([{ name: "a.docx" }], {}, {}); assert.deepEqual([g.ok, g.error], [false, "no_module"]); assert.ok(g.message.startsWith("מודול הגיבוי לא נטען") && g.message.endsWith("[SUP]")); }
  { const h = harness({ adv: false, noModule: true }), g = await h.backupGate([{ name: "a.docx" }], {}, {}); assert.deepEqual([g.ok, g.error], [false, "no_module"]); assert.equal(g.message, h.BK_NEUTRAL_NOMOD + "[SUP]"); assert.ok(!/מודול|Ctrl|גיבוי/.test(g.message)); }
});
test("ui.js: טקסט ההכנה (״מכין את הקובץ…״ / ״מגבה בדרייב…״), שורת ״הבקשה שונתה״ והקידומת ״הקובץ לא הורד״ לפי סוג המשתמש", () => {
  const u = harness({ adv: false }), a = harness({ adv: true });
  assert.equal(u.bkWork(), "מכין את הקובץ…"); assert.equal(a.bkWork(), "מגבה בדרייב…");
  assert.equal(u.bkChanged("ההורדה"), "הבקשה שונתה בזמן ההכנה — לחצו שוב על ההורדה."); assert.equal(a.bkChanged("ההדפסה"), "הבקשה שונתה בזמן הגיבוי — לחצו שוב על ההדפסה.");
  const n = B.userMessage("bad_action"), w = B.MSG.rate_calls;
  assert.equal(u.bkLine("הקובץ לא הורד. ", n), n, "ההודעה הניטרלית כבר אומרת ״לא ניתן להוריד״ — בלי קידומת כפולה"); assert.equal(u.bkLine("הקובץ לא הורד. ", w), "הקובץ לא הורד. " + w); assert.equal(u.bkLine("ההדפסה לא התחילה. ", n, true), "ההדפסה לא התחילה. " + n);
  assert.equal(a.bkLine("הקובץ לא הורד. ", B.MSG.bad_action), "הקובץ לא הורד. " + B.MSG.bad_action, "מנהל: כמו היום");
  // אין עוד קריאות bkShow עם הטקסט הישן, ואין הודעת GENERIC / מודול גולמית שמוצגת בלי ניתוב
  assert.ok(!/bkShow\("מגבה בדרייב…"/.test(UI) && (UI.match(/bkShow\(bkWork\(\), false\)/g) || []).length === 4, "ארבע הנקודות (הורדה / הדפסה / ZIP / טיוטת מייל) עוברות ב-bkWork");
  assert.ok(!/sup\(BKM\(\) \? BKM\(\)\.GENERIC/.test(UI) && !/message: sup\(NO_BK_MODULE\)/.test(UI) && !/bkShow\("הבקשה שונתה בזמן הגיבוי/.test(UI), "אין עוד נוסח גיבוי גולמי שמוצג ישירות");
});
test("ui.js: backup_notice — שורה קטנה אחת מתחת לשורת הכפתורים של כרטיס ״הפקות״; חסר / ריק / רווחים / לא מחרוזת = אין דבר; טקסט בלבד (בלי HTML); מתעדכן ומוסר", () => {
  for (const v of [undefined, "", "   ", "\n\t", 5, null, true, {}, []]) { const h = harness({ cfg: v === undefined ? {} : { backup_notice: v } }); h.bkNoticeRender(); assert.equal(h.notice(), null, JSON.stringify(v)); assert.equal(h.el.length, 0); }
  const h = harness({ cfg: { backup_notice: '  ההורדות  יכולות\nלקחת רגע <img src=x onerror=alert(1)> & "ok"  ' } }); h.bkNoticeRender();
  const n = h.notice(); assert.ok(n); assert.equal(n.id, "bkNotice"); assert.equal(n.className, "small"); assert.equal(n.attrs.dir, "auto"); assert.equal(n.textContent, 'ההורדות יכולות לקחת רגע <img src=x onerror=alert(1)> & "ok"', "טקסט בלבד, רווחים מכווצים");
  assert.equal(h.el.length, 1); assert.equal(h.el[0][0], "afterend", "מיד אחרי שורת הכפתורים");
  h.S.cfg.backup_notice = "הערה חדשה"; h.bkNoticeRender(); assert.equal(h.notice().textContent, "הערה חדשה"); h.S.cfg.backup_notice = ""; h.bkNoticeRender(); assert.equal(h.notice(), null, "ריק מסיר");
  const long = harness({ cfg: { backup_notice: "א".repeat(500) } }); long.bkNoticeRender(); assert.equal(Array.from(long.notice().textContent).length, 200);
  assert.ok(/try \{ bkNoticeRender\(\); \} catch/.test(UI), "נקרא אחרי טעינת ההגדרות, עטוף ב-try"); assert.equal((UI.match(/\$\("bkNotice"\)/g) || []).length, 1, "כרטיס ״הפקות״ בלבד: אלמנט אחד, נוצר רק ב-bkNoticeRender"); assert.ok(!/bkNotice/.test(fs.readFileSync(path.join(ROOT, "members-k38p/requests/index.html"), "utf8")), "לא קיים ב-HTML — נוצר ב-JS רק כשיש טקסט");
});
