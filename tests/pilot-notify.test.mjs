// בדיקות שרת: זכויות נפרדות (מערכת בקשות הטיסה / האפליקציה החדשה ״הודעה על טיסה״), ניסיון והפעלה/הפסקה למנהל, וואטסאפ למטיס, והודעת "הגישה הסתיימה".
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { makeEnv } from "./helpers/apps-script-env.mjs";

const PASS = "correct-horse-1", DAY = 86400000, MAIL = "pilot@example.com";
const EV = { main: "fbcb2cc1-4dc7-4545-b9d5-08febf9f8153", pub: "9b5e4d48-22b3-4003-b2a3-5a6ceb92963b", comm: "8fe82968-fac8-41d5-be67-f69947cdb815" };
const iso = ms => new Date(ms).toISOString();
let seq = 0;

function setup() {
  const env = makeEnv();
  const code = env.run("initialize"), r = env.call({ action: "bootstrap", code, user: "itzik", pass: PASS });
  assert.ok(r.ok, JSON.stringify(r)); env.props.WIX_API_KEY = "test-key";
  return { env, token: r.token };
}
function order(env, over) {
  const o = Object.assign({ orderNumber: "N-" + String(++seq).padStart(4, "0"), status: "PAID", created: iso(env.now() - 2 * DAY), email: MAIL, firstName: "דנה", memberId: "m-1", tickets: [] }, over);
  env.wix.orders.push(o); return o;
}
const codeOf = env => /(\d{6})/.exec(env.mails[env.mails.length - 1].subject)[1];
function register(env, over) {
  assert.ok(env.call({ action: "regStart", email: MAIL }).ok);
  return env.call({ action: "regFinish", email: MAIL, code: codeOf(env), user: "dana.pilot", pass: "dana-pass-1234", ...over });
}
const rec = (env, n = "dana.pilot") => JSON.parse(env.props["U:" + n]);
const setRec = (env, f, n = "dana.pilot") => { const u = rec(env, n); f(u); env.props["U:" + n] = JSON.stringify(u); };
const run = (env, code) => vm.runInContext(code, env.sandbox);
const waOn = env => { env.props.WA_TOKEN = "wa-secret-token"; env.props.WA_PHONE_ID = "1234567890"; env.props.WA_MODE = "live"; };
const ticketWithPhone = (phone, email = MAIL) => [{ guestDetails: { email, phone } }];
const expire = env => setRec(env, u => { u.until = env.now() - DAY; if (u.nu) u.nu = env.now() - DAY; });
const login = env => env.call({ action: "login", user: "dana.pilot", pass: "dana-pass-1234" });

/* ===== זכויות נפרדות ===== */
test("כרטיס מפעיל אווירי → גישה להודעה על טיסה בלבד: שאילתת Wix אחת לכל הכרטיסים, ופעולות מערכת בקשות הטיסה נדחות", () => {
  for (const ev of [EV.pub, EV.comm]) {
    const { env } = setup(); const o = order(env, { eventId: ev });
    const r = register(env); assert.ok(r.ok && r.token, JSON.stringify(r));
    assert.equal(env.wix.calls.length, 2, "regStart ו-regFinish: שאילתה אחת כל אחת, לא אחת לכל כרטיס");
    for (const id of Object.values(EV)) assert.ok(env.wix.calls[0].search.includes("eventId=" + id), "האירוע " + id + " בשאילתה");
    const u = rec(env); assert.equal(u.ev, ev); assert.equal(u.noreq, true); assert.ok(u.nu > env.now()); assert.equal(u.until, u.nu, "until הוא עותק של nu (תזכורות והודעת סיום)");
    assert.deepEqual(Array.from(u.orders), [o.orderNumber]);
    assert.deepEqual(JSON.parse(JSON.stringify(r.access)), { requests: false, notice: true });
    assert.equal(env.call({ action: "myRequests", token: r.token }).error, "no_requests_access");
    assert.equal(env.call({ action: "saveBegin", token: r.token }).error, "no_requests_access");
    const me = env.call({ action: "me", token: r.token }); assert.ok(me.ok); assert.deepEqual(JSON.parse(JSON.stringify(me.access)), { requests: false, notice: true });
    assert.ok(env.call({ action: "setPhone", token: r.token, wa: true }).ok);
  }
});

test("כרטיס ״בקשת אישורי טיסה״ → מערכת בקשות הטיסה בלבד, בלי גישה להודעה על טיסה", () => {
  const { env } = setup(); order(env, { eventId: EV.main }); const r = register(env); assert.ok(r.ok);
  const u = rec(env); assert.equal(u.noreq, undefined); assert.equal(u.nu, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(r.access)), { requests: true, notice: false });
  assert.notEqual(env.call({ action: "myRequests", token: r.token }).error, "no_requests_access");
});

test("חשבון עם שני סוגי כרטיס: כרטיס של הודעה על טיסה מאריך רק אותה; כרטיס של בקשות הטיסה פותח את המערכת לחשבון שהיה רק בהודעה", () => {
  const { env } = setup(); order(env, { eventId: EV.main }); assert.ok(register(env).ok);
  const until0 = rec(env).until;
  order(env, { eventId: EV.pub, created: iso(env.now()) }); assert.ok(env.call({ action: "regStart", email: MAIL }).ok);
  assert.ok(env.call({ action: "regFinish", email: MAIL, code: codeOf(env) }).renewed);
  let u = rec(env); assert.equal(u.until, until0, "תקופת בקשות הטיסה לא השתנתה"); assert.ok(u.nu > env.now()); assert.equal(u.ev, EV.pub);
  assert.deepEqual(JSON.parse(JSON.stringify(login(env).access)), { requests: true, notice: true });
  // להפך: חשבון שהיה רק בהודעה על טיסה קונה כרטיס בקשות הטיסה
  const e2 = setup().env; order(e2, { eventId: EV.comm }); assert.ok(register(e2).ok); assert.equal(rec(e2).noreq, true);
  order(e2, { eventId: EV.main, created: iso(e2.now()) }); assert.ok(e2.call({ action: "regStart", email: MAIL }).ok);
  assert.ok(e2.call({ action: "regFinish", email: MAIL, code: codeOf(e2) }).renewed);
  u = rec(e2); assert.equal(u.noreq, undefined); assert.ok(u.until > e2.now()); assert.ok(u.nu > e2.now());
  assert.deepEqual(JSON.parse(JSON.stringify(login(e2).access)), { requests: true, notice: true });
});

test("כרטיס באירוע שאינו ברשימה לא פותח חשבון", () => {
  const { env } = setup(); order(env, { eventId: "00000000-0000-0000-0000-000000000000" });
  assert.ok(env.call({ action: "regStart", email: MAIL }).ok);
  assert.ok(!/קוד הרשמה/.test(env.mails[env.mails.length - 1].subject), "לא נשלח קוד");
});

test("תוקף לפי אירוע: ברירת מחדל 12 חודשים, ואפשר לקבוע אחרת לכרטיס מסוים", () => {
  const { env } = setup(); run(env, "CFG.VALID_MONTHS_BY_EVENT = " + JSON.stringify({ [EV.comm]: 6 }));
  const o = order(env, { eventId: EV.comm }); const r = register(env);
  const e = new Date(Date.parse(o.created)); e.setUTCMonth(e.getUTCMonth() + 6);
  assert.equal(r.until, e.getTime());
});

test("כתובת החידוש לפי הכרטיס האחרון, ומוחזרת בכניסה אחרי הסיום", () => {
  for (const [ev, want] of [[EV.pub, "krtys-mywhd-lmtys-mshry-1"], [EV.comm, "krtys-mywhd-lmtys-hhwbb-1"], [EV.main, "bqst-yswry-tysh"]]) {
    const { env } = setup(); order(env, { eventId: ev }); assert.ok(register(env).ok);
    expire(env); const l = login(env);
    assert.equal(l.error, "sub_expired"); assert.ok(l.renewUrl.endsWith("/" + want), l.renewUrl);
  }
});

test("בדיקה יומית: ביטול הזמנה בכרטיס מפעיל חוסם את החשבון (הבדיקה מחפשת בכל הכרטיסים)", () => {
  const { env } = setup(); const o = order(env, { eventId: EV.pub }); assert.ok(register(env).ok);
  assert.equal(env.run("dailyCheck").blocked, 0);
  o.status = "CANCELED"; assert.equal(env.run("dailyCheck").blocked, 1);
  assert.equal(rec(env).blockedWhy, "order_CANCELED");
});

/* ===== שליטה של המנהל: הפעלה / הפסקה של ההודעה על טיסה, וניסיון ===== */
test("setService: המנהל מפסיק את ההודעה על טיסה בלבד — המטיס לא נחסם ובקשות הטיסה שלו ממשיכות; הפעלה מחזירה", () => {
  const { env, token } = setup(); order(env, { eventId: EV.main }); const r = register(env); assert.ok(r.ok);
  assert.equal(env.call({ action: "setService", service: "notice", token: r.token, target: "dana.pilot", on: true, until: "2100-01-01" }).error, "forbidden");
  assert.equal(env.call({ action: "setService", service: "notice", token, target: "dana.pilot", on: "yes" }).error, "bad_on");
  assert.equal(env.call({ action: "setService", service: "map", token, target: "dana.pilot", on: false }).error, "bad_service");
  assert.equal(env.call({ action: "setService", service: "notice", token, target: "nobody", on: true, until: "2100-01-01" }).error, "no_user");
  assert.equal(env.call({ action: "setService", service: "notice", token, target: "dana.pilot", on: true }).error, "need_date", "אין תקופה בתוקף וגם לא נבחר תאריך");
  assert.equal(env.call({ action: "setService", service: "notice", token, target: "dana.pilot", on: true, until: "31/12/2027" }).error, "bad_date");
  const on = env.call({ action: "setService", service: "notice", token, target: "dana.pilot", on: true, until: "2100-01-01" });
  assert.deepEqual(JSON.parse(JSON.stringify(on)), { ok: true, service: "notice", active: true, off: false, until: rec(env).nu });
  assert.deepEqual(JSON.parse(JSON.stringify(login(env).access)), { requests: true, notice: true });
  const off = env.call({ action: "setService", service: "notice", token, target: "dana.pilot", on: false });
  assert.deepEqual(JSON.parse(JSON.stringify(off)), { ok: true, service: "notice", active: false, off: true, until: rec(env).nu });
  const l = login(env); assert.ok(l.ok, "המטיס לא נחסם"); assert.deepEqual(JSON.parse(JSON.stringify(l.access)), { requests: true, notice: false });
  assert.equal(rec(env).blocked, false); assert.notEqual(env.call({ action: "myRequests", token: l.token }).error, "no_requests_access");
  assert.equal(env.call({ action: "setService", service: "notice", token, target: "dana.pilot", on: true }).ok, true, "הפעלה מחדש, התקופה עדיין בתוקף");
  assert.equal(login(env).access.notice, true);
});

test("חשבון שיש לו רק הודעה על טיסה: הפסקה סוגרת אותו (notice_off), אבל הוא אינו חסום; הפעלה או רכישה חדשה פותחות", () => {
  const { env, token } = setup(); order(env, { eventId: EV.pub }); const r = register(env); assert.ok(r.ok);
  assert.ok(env.call({ action: "setService", service: "notice", token, target: "dana.pilot", on: false }).ok);
  assert.equal(login(env).error, "service_off"); assert.equal(env.call({ action: "me", token: r.token }).error, "service_off");
  assert.equal(rec(env).blocked, false);
  assert.ok(env.call({ action: "setService", service: "notice", token, target: "dana.pilot", on: true }).ok);
  assert.ok(login(env).ok);
  const row = env.call({ action: "listUsers", token }).users.find(x => x.user === "dana.pilot");
  assert.equal(row.notice, true); assert.equal(row.noReq, true); assert.equal(row.noticeOff, false); assert.ok(row.noticeUntil > env.now());
  assert.ok(env.call({ action: "setService", service: "notice", token, target: "dana.pilot", on: false }).ok);
  order(env, { eventId: EV.pub, created: iso(env.now()) }); assert.ok(env.call({ action: "regStart", email: MAIL }).ok);
  assert.ok(env.call({ action: "regFinish", email: MAIL, code: codeOf(env) }).renewed); assert.ok(login(env).ok, "רכישה חדשה מחזירה את השירות");
});

test("setService: הפסקת מערכת בקשות הטיסה בלבד — ההודעה על טיסה והחשבון נשארים; הפעלה מחזירה; רכישה חדשה מחזירה", () => {
  const { env, token } = setup(); order(env, { eventId: EV.main }); const r = register(env); assert.ok(r.ok);
  assert.ok(env.call({ action: "setService", token, target: "dana.pilot", service: "notice", on: true, until: "2100-01-01" }).ok);
  const off = env.call({ action: "setService", token, target: "dana.pilot", service: "requests", on: false });
  assert.deepEqual(JSON.parse(JSON.stringify(off)), { ok: true, service: "requests", active: false, off: true, until: rec(env).until });
  const l = login(env); assert.ok(l.ok, "לא נחסם: ההודעה על טיסה פעילה"); assert.deepEqual(JSON.parse(JSON.stringify(l.access)), { requests: false, notice: true });
  assert.equal(env.call({ action: "myRequests", token: l.token }).error, "no_requests_access");
  assert.equal(env.run("dailyCheck").reminded, 0, "אין תזכורת לשירות שהופסק");
  assert.ok(env.call({ action: "setService", token, target: "dana.pilot", service: "notice", on: false }).ok);
  assert.equal(login(env).error, "service_off", "שני השירותים כבויים");
  assert.ok(env.call({ action: "setService", token, target: "dana.pilot", service: "requests", on: true }).ok);
  assert.deepEqual(JSON.parse(JSON.stringify(login(env).access)), { requests: true, notice: false });
  assert.equal(rec(env).blocked, false);
  const row = env.call({ action: "listUsers", token }).users.find(x => x.user === "dana.pilot");
  assert.equal(row.reqOn, true); assert.equal(typeof row.requests, "number", "requests = מספר הבקשות השמורות, לא דגל גישה"); assert.equal(row.reqOff, false); assert.equal(row.noticeOff, true);
});

test("setService: תאריך חדש מעדכן גם את התזכורות (חשבון הודעה בלבד)", () => {
  const { env, token } = setup(); order(env, { eventId: EV.comm }); assert.ok(register(env).ok);
  assert.ok(env.call({ action: "setService", service: "notice", token, target: "dana.pilot", on: true, until: "2100-01-01" }).ok);
  const u = rec(env); assert.equal(u.until, u.nu); assert.ok(u.nu > Date.parse("2099-12-31")); assert.deepEqual(JSON.parse(JSON.stringify(u.reminded)), {});
});

test("ניסיון (הטבה): המנהל מוסיף מטיס עם שם, מייל, טלפון ותאריך סיום — גישה להודעה על טיסה בלבד; ביום הסיום נסגר ונשלחת הודעה עם הקישור", () => {
  const { env, token } = setup();
  const add = o => env.call({ action: "addUser", token, newUser: "trial.pilot", newPass: "trial-pass-12345", org: false, ...o });
  assert.equal(add({ trial: true }).error, "trial_needs_date");
  assert.equal(add({ trial: true, until: "2100-01-01", email: "bad" }).error, "bad_email");
  assert.equal(add({ trial: true, until: "2100-01-01", phone: "12" }).error, "bad_phone");
  const until = new Date(env.now() + 30 * DAY).toISOString().slice(0, 10);
  assert.ok(add({ trial: true, until, email: "Trial@Example.com", phone: "050-7654321", displayName: "דנה כהן" }).ok);
  const u = rec(env, "trial.pilot");
  assert.equal(u.source, "trial"); assert.equal(u.noreq, true); assert.equal(u.nu, u.until); assert.equal(u.email, "trial@example.com"); assert.equal(u.phone, "972507654321"); assert.equal(u.displayName, "דנה כהן");
  assert.equal(add({ trial: true, until, email: "trial@example.com" }).error, "exists", "שם משתמש כבר קיים");
  assert.equal(env.call({ action: "addUser", token, newUser: "other.pilot", newPass: "trial-pass-12345", trial: true, until, email: "trial@example.com" }).error, "email_exists");
  const l = env.call({ action: "login", user: "trial.pilot", pass: "trial-pass-12345" });
  assert.ok(l.ok); assert.deepEqual(JSON.parse(JSON.stringify(l.access)), { requests: false, notice: true });
  // רכישה באותו מייל (הכרטיס השנתי) מאריכה את אותו חשבון ולא פותחת חדש
  run(env, "CFG.TRIAL_EVENT_ID = '" + EV.comm + "'");
  order(env, { eventId: EV.comm, email: "trial@example.com", created: iso(env.now()) });
  assert.ok(env.call({ action: "regStart", email: "trial@example.com" }).ok);
  assert.ok(env.call({ action: "regFinish", email: "trial@example.com", code: codeOf(env) }).renewed);
  assert.ok(rec(env, "trial.pilot").nu > env.now() + 300 * DAY);
  // סיום הניסיון (בלי רכישה): הודעת סיום עם קישור החידוש
  const e2 = setup(); const t2 = e2.token;
  e2.env.call({ action: "addUser", token: t2, newUser: "trial.two", newPass: "trial-pass-12345", org: false, trial: true, until: new Date(e2.env.now() + DAY).toISOString().slice(0, 10), email: "two@example.com", displayName: "דנה" });
  e2.env.advance(3 * DAY);
  run(e2.env, "CFG.NOTICE_BUY_URL = 'https://example.org/buy-notice'");      // הכרטיס השנתי של ההודעה על טיסה (150 ₪) — לשם מוביל מטיס בהטבה
  const before = e2.env.mails.length, st = e2.env.run("dailyCheck"); assert.equal(st.reminded, 1);
  const m = e2.env.mails[e2.env.mails.length - 1]; assert.equal(e2.env.mails.length, before + 1); assert.equal(m.to, "two@example.com");
  assert.match(m.subject, /הודעה על טיסה/); assert.match(m.body, /הסתיימה/); assert.match(m.body, /הרשמה \/ חידוש מנוי/); assert.ok(m.body.includes("https://example.org/buy-notice") || m.htmlBody.includes("https://example.org/buy-notice"), "קישור לכרטיס השנתי של ההודעה על טיסה");
  assert.equal(e2.env.call({ action: "login", user: "trial.two", pass: "trial-pass-12345" }).error, "sub_expired");
});

/* ===== טלפון ===== */
test("waPhone_: מספר ישראלי מקומי/בינלאומי מומר ל-972, ומה שאינו מספר נדחה", () => {
  const { env } = setup(); const f = v => run(env, "waPhone_(" + JSON.stringify(v) + ")");
  for (const v of ["050-1234567", "0501234567", "+972 50-123-4567", "972501234567", "00972501234567", "501234567"]) assert.equal(f(v), "972501234567", v);
  assert.equal(f("+1 415 555 0100"), "14155550100");
  for (const v of ["", "   ", "abc", "123", "+97250123", "0501", null]) assert.equal(f(v), "", String(v));
});

test("טלפון נלקח מכרטיס ה-Wix של אותו מייל בלבד (לא ממשתתף אחר בהזמנה), ונשמר מנורמל", () => {
  const { env } = setup();
  order(env, { tickets: [{ guestDetails: { email: "other@example.com", phone: "052-9999999" } }, { guestDetails: { email: MAIL, phone: "050-1234567" } }] });
  assert.ok(register(env).ok); assert.equal(rec(env).phone, "972501234567");
  const e2 = setup().env; order(e2, { tickets: [{ guestDetails: { email: "other@example.com", phone: "052-9999999" } }, { guestDetails: { email: MAIL } }] });
  assert.ok(register(e2).ok); assert.equal(rec(e2).phone, undefined, "בלי טלפון לכתובת הזו — אין טלפון");
});

test("setPhone: מטיס מעדכן טלפון (מוחזר מוסתר), מבטל/מחזיר וואטסאפ; טלפון לא תקין נדחה; בלי כניסה נדחה", () => {
  const { env } = setup(); order(env); const r = register(env); assert.ok(r.ok);
  assert.equal(env.call({ action: "setPhone", phone: "050-1234567" }).error, "auth");
  assert.equal(env.call({ action: "setPhone", token: r.token, phone: "12" }).error, "bad_phone");
  const a = env.call({ action: "setPhone", token: r.token, phone: "052-7654321" });
  assert.deepEqual(JSON.parse(JSON.stringify(a)), { ok: true, phone: "***321", wa: true });
  assert.equal(rec(env).phone, "972527654321");
  assert.equal(env.call({ action: "setPhone", token: r.token, wa: false }).wa, false); assert.equal(rec(env).waOff, 1);
  const me = env.call({ action: "me", token: r.token }); assert.equal(me.phone, "***321"); assert.equal(me.wa, false);
  assert.ok(!JSON.stringify(me).includes("972527654321"), "הטלפון המלא לא יוצא לדפדפן");
  assert.equal(env.call({ action: "setPhone", token: r.token, wa: true }).wa, true);
  assert.equal(env.call({ action: "setPhone", token: r.token, phone: "" }).phone, ""); assert.equal(rec(env).phone, undefined);
});

/* ===== וואטסאפ ===== */
function pilotWithPhone(env, ev = EV.main) { order(env, { eventId: ev, tickets: ticketWithPhone("050-1234567") }); const r = register(env); assert.ok(r.ok); return r; }
const soon = (env, days) => setRec(env, u => { u.until = env.now() + days * DAY; if (u.nu) u.nu = u.until; u.reminded = {}; });

test("וואטסאפ כבוי כברירת מחדל: תזכורת יוצאת במייל בלבד, בלי שום קריאה ל-Meta", () => {
  const { env } = setup(); pilotWithPhone(env); soon(env, 2);
  const st = env.run("dailyCheck"); assert.equal(st.reminded, 1); assert.equal(env.wa.calls.length, 0);
  assert.equal(run(env, "waMode_()"), "off");
});

test("מצב test: הבדיקה היומית לא שולחת למטיסים; waTest שולחת הודעה אחת, למספר הבדיקה בלבד", () => {
  const { env } = setup(); pilotWithPhone(env); soon(env, 2); waOn(env); env.props.WA_MODE = "test"; env.props.WA_TEST_TO = "054-1112233";
  env.run("dailyCheck"); assert.equal(env.wa.calls.length, 0, "מצב בדיקה: לא למטיסים");
  const r = env.run("waTest"); assert.ok(r.ok);
  assert.equal(env.wa.calls.length, 1); assert.equal(env.wa.calls[0].body.to, "972541112233");
});

test("מצב live: התבנית, השפה, הפרמטרים והכותרת נכונים; פעם אחת לכל שלב; המפתח לא ביומן ולא בגוף", () => {
  const { env } = setup(); pilotWithPhone(env); waOn(env); env.wa.calls.length = 0; soon(env, 2);
  const st = env.run("dailyCheck"); assert.equal(st.reminded, 1); assert.equal(st.wa, 1); assert.equal(env.wa.calls.length, 1);
  const c = env.wa.calls[0];
  assert.equal(c.path, "/v21.0/1234567890/messages"); assert.equal(c.headers.Authorization, "Bearer wa-secret-token");
  assert.equal(c.body.messaging_product, "whatsapp"); assert.equal(c.body.to, "972501234567"); assert.equal(c.body.type, "template");
  assert.equal(c.body.template.name, "icd_pilot_remind"); assert.equal(c.body.template.language.code, "he");
  const p = c.body.template.components[0].parameters.map(x => x.text);
  assert.equal(p.length, 5); assert.equal(p[0], "דנה"); assert.equal(p[1], "מערכת בקשות הטיסה"); assert.match(p[2], /^\d{2}\.\d{2}\.\d{4}$/); assert.equal(p[3], "יומיים"); assert.ok(p[4].endsWith("/bqst-yswry-tysh"));
  assert.ok(p.every(x => x && !/[\n\t]/.test(x)), "פרמטרים בלי שורות חדשות / טאבים");
  assert.equal(env.run("dailyCheck").wa || 0, 0, "אותו שלב לא נשלח שוב"); assert.equal(env.wa.calls.length, 1);
  assert.ok(!env.logs.join("\n").includes("wa-secret-token") && !env.logs.join("\n").includes("972501234567"), "אין מפתח וטלפון ביומן");
});

test("וואטסאפ שנכשל לא מבטל את המייל ואינו מכשיל: נספר כשגיאה, והמייל יצא", () => {
  const { env } = setup(); pilotWithPhone(env); waOn(env); soon(env, 2); env.wa.code = 400;
  const before = env.mails.length, st = env.run("dailyCheck");
  assert.equal(st.reminded, 1); assert.equal(st.waErrors, 1); assert.equal(env.mails.length, before + 1);
  assert.equal(rec(env).reminded.d3 > 0, true); assert.equal(rec(env).reminded.wd3, undefined);
});

test("בלי טלפון, או אחרי ביטול וואטסאפ — לא נשלח וואטסאפ, וזה לא שגיאה", () => {
  const { env } = setup(); order(env); assert.ok(register(env).ok); waOn(env); soon(env, 2);
  let st = env.run("dailyCheck"); assert.equal(st.reminded, 1); assert.equal(env.wa.calls.length, 0); assert.equal(st.waErrors || 0, 0);
  const e2 = setup().env; pilotWithPhone(e2); waOn(e2); setRec(e2, u => { u.waOff = 1; u.until = e2.now() + 2 * DAY; u.reminded = {}; });
  st = e2.run("dailyCheck"); assert.equal(st.reminded, 1); assert.equal(e2.wa.calls.length, 0);
});

test("ברוכים הבאים: אחרי הרשמה (וגם חידוש) יוצא וואטסאפ בתבנית welcome; כשל בו לא מכשיל את ההרשמה; כבוי = כלום", () => {
  const { env } = setup(); waOn(env); env.props.NOTICE_MODE = "live"; order(env, { eventId: EV.pub, tickets: ticketWithPhone("050-1234567") });
  const mailsBefore = env.mails.length, r = register(env); assert.ok(r.ok);
  assert.equal(env.mails.length - mailsBefore, 1, "במייל רק קוד ההרשמה — בלי מייל ברוכים-הבאים נוסף");
  assert.equal(env.wa.calls.length, 1); const b = env.wa.calls[0].body;
  assert.equal(b.template.name, "icd_pilot_welcome"); assert.equal(b.to, "972501234567");
  const p = b.template.components[0].parameters.map(x => x.text);
  assert.equal(p.length, 4); assert.equal(p[0], "דנה"); assert.equal(p[1], "אפליקציית ״הודעה על טיסה״"); assert.match(p[2], /^\d{2}\.\d{2}\.\d{4}$/);
  assert.equal(p[3], run(env, "CFG.APP_URL") + "?app=notice", "מטיס בלי מערכת בקשות הטיסה מקבל קישור לאפליקציה הנפרדת (הטופס בלבד)");
  const eq = setup().env; waOn(eq); order(eq, { eventId: EV.main, tickets: ticketWithPhone("050-1234567") }); assert.ok(register(eq).ok);
  const pq = eq.wa.calls[0].body.template.components[0].parameters.map(x => x.text); assert.equal(pq[1], "מערכת בקשות הטיסה"); assert.equal(pq[3], run(eq, "CFG.APP_URL"), "מי שיש לו בקשות טיסה — הקישור למערכת");
  order(env, { eventId: EV.pub, created: iso(env.now()) }); assert.ok(env.call({ action: "regStart", email: MAIL }).ok);
  assert.ok(env.call({ action: "regFinish", email: MAIL, code: codeOf(env) }).renewed); assert.equal(env.wa.calls.length, 2, "גם חידוש");
  const e2 = setup().env; waOn(e2); e2.wa.code = 500; order(e2, { tickets: ticketWithPhone("050-1234567") }); assert.ok(register(e2).ok, "כשל וואטסאפ לא מכשיל הרשמה");
  const e3 = setup().env; order(e3, { tickets: ticketWithPhone("050-1234567") }); assert.ok(register(e3).ok); assert.equal(e3.wa.calls.length, 0);
});

/* ===== הודעת "הגישה הסתיימה" ===== */
test("הגישה הסתיימה: מייל אחד (עם כפתור וקישור החידוש של הכרטיס, ושלבי החידוש המדויקים), פעם אחת בלבד; וואטסאפ בתבנית ended", () => {
  const { env } = setup(); pilotWithPhone(env, EV.pub); waOn(env); env.wa.calls.length = 0;
  setRec(env, u => { u.until = env.now() - DAY; u.nu = u.until; u.reminded = { d30: 1, d3: 1 }; });
  const before = env.mails.length, st = env.run("dailyCheck"); assert.equal(st.reminded, 1);
  assert.equal(env.mails.length, before + 1); const m = env.mails[env.mails.length - 1];
  assert.equal(m.to, MAIL); assert.match(m.subject, /הודעה על טיסה.*הסתיימה/); assert.match(m.body, /dana\.pilot/); assert.match(m.body, /״הודעה על טיסה״/);
  assert.match(m.body, /הרשמה \/ חידוש מנוי/); assert.match(m.body, /נספרת מיום הרכישה/);
  assert.ok(m.body.includes("krtys-mywhd-lmtys-mshry-1") && m.htmlBody.includes('href="https://www.icd.org.il/events-1/krtys-mywhd-lmtys-mshry-1"'));
  assert.ok(!/אושר|מותר|אין איסור/.test(m.body), "בלי ניסוח של אישור");
  assert.equal(env.wa.calls.length, 1); assert.equal(env.wa.calls[0].body.template.name, "icd_pilot_ended");
  assert.equal(env.wa.calls[0].body.template.components[0].parameters.length, 4);
  assert.equal(env.run("dailyCheck").reminded, 0); assert.equal(env.mails.length, before + 1, "לא שוב");
  assert.equal(env.wa.calls.length, 1);
});

test("הגישה הסתיימה (בקשות טיסה): הנוסח מציין את מערכת בקשות הטיסה", () => {
  const { env } = setup(); pilotWithPhone(env, EV.main);
  setRec(env, u => { u.until = env.now() - DAY; u.reminded = { d30: 1, d3: 1 }; });
  env.run("dailyCheck"); const m = env.mails[env.mails.length - 1];
  assert.match(m.subject, /בקשות טיסה.*הסתיימה/); assert.match(m.body, /מערכת בקשות הטיסה/); assert.ok(m.body.includes("bqst-yswry-tysh"));
});

test("הגישה הסתיימה: לא נשלח למי שהסתיים מזמן, לחשבון חסום, או למי שחידש — וחידוש מאפס את הסימונים", () => {
  const { env } = setup(); order(env); assert.ok(register(env).ok);
  setRec(env, u => { u.until = env.now() - 30 * DAY; u.reminded = {}; });
  assert.equal(env.run("dailyCheck").reminded, 0, "הסתיים לפני 30 יום — מחוץ לחלון");
  setRec(env, u => { u.until = env.now() - DAY; u.blocked = true; });
  assert.equal(env.run("dailyCheck").reminded, 0, "חשבון חסום");
  setRec(env, u => { u.blocked = false; u.until = env.now() + 200 * DAY; });
  assert.equal(env.run("dailyCheck").reminded, 0, "מנוי בתוקף");
  setRec(env, u => { u.until = env.now() - DAY; u.reminded = { end: 1 }; });
  assert.equal(env.run("dailyCheck").reminded, 0, "כבר נשלחה");
  order(env, { created: iso(env.now()) }); assert.ok(env.call({ action: "regStart", email: MAIL }).ok);
  assert.ok(env.call({ action: "regFinish", email: MAIL, code: codeOf(env) }).renewed);
  assert.deepEqual(JSON.parse(JSON.stringify(rec(env).reminded)), {}, "חידוש מאפס את סימוני ההודעות");
});

/* ===== הודעה על טיסה (flightNotice) ===== */
const orgOf = env => run(env, "orgAddr_()");
const ilDay = (env, plus = 3) => new Date(env.now() + plus * DAY + 2 * 3600000).toISOString().slice(0, 10);
const noticeBody = (env, over = {}) => ({
  notice: { date: ilDay(env), from: "09:00", to: "11:30", lat: 32.0853, lon: 34.7818, radius: 100, height: 80, vlos: true, aircraft: ["DJI Mavic 4 Pro"], purpose: "צילום", site: "פארק", name: "דנה", phone: "050-1234567", ...(over.notice || {}) },
  summary: { sections: [{ h: "פרטי הטיסה", lines: [{ k: "info", t: "תאריך ושעות: בדיקה" }] }, { h: "ממצאי הבדיקה", lines: [{ k: "warn", t: "נוטמים: 1" }, { k: "ok", t: "לא נמצאו אזורי איסור או הגבלה בטווח הבדיקה" }] }], caution: ["יש 1 נוטמים בטווח הבדיקה"], checked: "30.12.2026 10:00", notams: "30.12.2026 08:00", ...(over.summary || {}) }
});
const noticePilot = (env, ev = EV.pub) => { order(env, { eventId: ev, tickets: ticketWithPhone("050-1234567") }); const r = register(env); assert.ok(r.ok, JSON.stringify(r)); env.mails.length = 0; return r; };
const fn = (env, token, over) => env.call({ action: "flightNotice", token, ...noticeBody(env, over) });

test("הודעה על טיסה: כבויה כברירת מחדל — נדחית, ולא מדווחת ללקוח כיכולת", () => {
  const { env } = setup(); const r = noticePilot(env);
  assert.equal(fn(env, r.token).error, "notice_off"); assert.equal(env.mails.length, 0);
  assert.ok(!env.call({ action: "me", token: r.token }).features.includes("notice"));
  env.props.NOTICE_MODE = "office"; assert.ok(env.call({ action: "me", token: r.token }).features.includes("notice"));
  env.props.NOTICE_MODE = "bogus"; assert.equal(run(env, "noticeMode_()"), "off", "ערך לא מוכר = כבוי");
});

test("הודעה על טיסה, שלב ניסיון (office): המייל נשלח למשרד בלבד — לא למטיס, וכתובת המשרד לא חוזרת ללקוח", () => {
  const { env } = setup(); const r = noticePilot(env); env.props.NOTICE_MODE = "office";
  const res = fn(env, r.token); assert.deepEqual(JSON.parse(JSON.stringify(res)), { ok: true, mode: "office", wa: false });
  assert.equal(env.mails.length, 1); const m = env.mails[0];
  assert.equal(m.to, orgOf(env)); assert.ok(!m.bcc && !m.cc); assert.ok(!JSON.stringify(m).includes(MAIL), "המטיס לא בנמענים");
  assert.match(m.subject, /^\[שלב ניסיון — למשרד בלבד\] סיכום הודעה על טיסה — \d{2}\.\d{2}\.\d{4} — פארק$/);
  assert.match(m.body, /שלב ניסיון: זהו הסיכום שיישלח למטיס \(dana\.pilot\)/);
  assert.ok(!JSON.stringify(res).includes(orgOf(env)), "התשובה ללקוח בלי כתובת המשרד");
  assert.equal(env.wa.calls.length, 0, "בשלב ניסיון אין וואטסאפ");
});

test("הודעה על טיסה, חי: המייל למטיס, עם עותק סמוי (BCC) למשרד, והשולח/תשובות לכתובת התמיכה הציבורית — ובגוף ״זהירות משנה״ ומשפט האחריות", () => {
  const { env } = setup(); const r = noticePilot(env); env.props.NOTICE_MODE = "live"; waOn(env); env.wa.calls.length = 0;
  const res = fn(env, r.token); assert.deepEqual(JSON.parse(JSON.stringify(res)), { ok: true, mode: "live", wa: true });
  const m = env.mails[0]; assert.equal(m.to, MAIL); assert.equal(m.bcc, orgOf(env)); assert.ok(!m.cc, "בלי עותק גלוי");
  assert.equal(m.replyTo, run(env, "normEmail_(CFG.SUPPORT_EMAIL)")); assert.notEqual(m.replyTo, orgOf(env));
  assert.ok(!m.body.includes(orgOf(env)) && !m.htmlBody.includes(orgOf(env)), "כתובת המשרד לא בגוף");
  assert.match(m.body, /⚠ חובה לנקוט זהירות משנה/); assert.match(m.body, /ביצוע הטיסה באחריות המטיס בלבד, ויש לפעול בהתאם לתקנות הטיס\./);
  assert.match(m.body, /שלום דנה/); assert.match(m.body, /• ⚠ נוטמים: 1/); assert.match(m.body, /• ✔ לא נמצאו אזורי איסור/);
  assert.ok(!/אושר|מותר|אין איסור|מאושר/.test(m.body), "בלי ניסוח של אישור");
  assert.equal(env.wa.calls.length, 1); assert.equal(env.wa.calls[0].body.template.name, "icd_flight_summary");
  assert.equal(env.wa.calls[0].body.template.components[0].parameters.length, 2);
  assert.equal(rec(env).lastNotice > 0, true);
});

test("הודעה על טיסה: בלי ממצאים אין רצועת ״זהירות משנה״", () => {
  const { env } = setup(); const r = noticePilot(env); env.props.NOTICE_MODE = "live";
  assert.ok(fn(env, r.token, { summary: { caution: [] } }).ok); assert.ok(!/זהירות משנה/.test(env.mails[0].body));
});

test("הודעה על טיסה: רק מי שיש לו את השירות — בקשות טיסה בלבד / שירות שהופסק / חשבון חסום / בלי כניסה", () => {
  const { env, token } = setup(); env.props.NOTICE_MODE = "live";
  order(env, { eventId: EV.main }); const r = register(env); assert.ok(r.ok);
  assert.equal(fn(env, r.token).error, "no_notice_access", "כרטיס בקשות טיסה בלבד");
  assert.equal(env.call({ action: "flightNotice", ...noticeBody(env) }).error, "auth", "בלי אסימון");
  assert.ok(env.call({ action: "setService", token, target: "dana.pilot", service: "notice", on: true, until: "2100-01-01" }).ok); assert.ok(fn(env, r.token).ok);
  assert.ok(env.call({ action: "setService", token, target: "dana.pilot", service: "notice", on: false }).ok); assert.equal(fn(env, r.token).error, "no_notice_access");
  assert.ok(env.call({ action: "setService", token, target: "dana.pilot", service: "notice", on: true }).ok); assert.ok(fn(env, r.token).ok);
  assert.ok(env.call({ action: "setBlocked", token, target: "dana.pilot", blocked: true }).ok); assert.equal(fn(env, r.token).error, "blocked");
});

test("הודעה על טיסה: קלט פגום נדחה — תאריך שעבר/לא קיים, שעות, נקודה מחוץ לישראל, חסר כלי טיס/מהות/סעיפים", () => {
  const { env } = setup(); const r = noticePilot(env); env.props.NOTICE_MODE = "live";
  const bad = over => assert.equal(fn(env, r.token, over).error, "bad_notice", JSON.stringify(over).slice(0, 80));
  bad({ notice: { date: ilDay(env, -1) } }); bad({ notice: { date: "2026-02-30" } }); bad({ notice: { date: "" } });
  bad({ notice: { from: "11:00", to: "10:00" } }); bad({ notice: { from: "9:00" } }); bad({ notice: { to: "25:00" } });
  bad({ notice: { lat: 40 } }); bad({ notice: { lon: 10 } }); bad({ notice: { lat: "x" } });
  bad({ notice: { radius: 0 } }); bad({ notice: { height: -5 } }); bad({ notice: { height: true } });
  bad({ notice: { aircraft: [] } }); bad({ notice: { purpose: "  " } });
  bad({ summary: { sections: [] } }); bad({ summary: { sections: [{ h: "", lines: [{ t: "x" }] }] } });
  assert.equal(env.call({ action: "flightNotice", token: r.token, notice: "x", summary: null }).error, "bad_notice");
  assert.equal(env.call({ action: "flightNotice", token: r.token }).error, "bad_notice");
  assert.equal(env.mails.length, 0, "לא נשלח דבר");
});

test("הודעה על טיסה: טקסט עוין מנוקה — HTML בורח, תווי בקרה ו-RTL נסתר מוסרים, אורכים נחתכים, ובלי כתובת/שורת כותרת מוזרקת בנושא", () => {
  const { env } = setup(); const r = noticePilot(env); env.props.NOTICE_MODE = "live";
  const evil = '<img src=x onerror=alert(1)>\u202e\u0000\r\nBcc: x@evil.test';
  const res = fn(env, r.token, { notice: { site: evil, purpose: "ב".repeat(900), name: evil }, summary: { sections: [{ h: evil, lines: [{ k: "<b>", t: evil + "ג".repeat(900) }] }], caution: [evil] } });
  assert.ok(res.ok, JSON.stringify(res)); const m = env.mails[0];
  assert.ok(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202e]/.test(m.subject + m.body), "בלי תווי בקרה");
  assert.ok(!/[\r\n]/.test(m.subject), "הנושא בשורה אחת");
  assert.equal(m.htmlBody.split("<img").length - 1, 1, "רק תמונת הלוגו; ערך מהמשתמש לא נכנס כ-HTML"); assert.ok(m.htmlBody.includes("&lt;img"), "HTML בורח");
  assert.ok(m.body.length < 4000, "אורך נחתך");
  assert.equal(m.to, MAIL); assert.ok(!JSON.stringify(m).includes("x@evil.test") || !m.bcc.includes("evil"));
});

test("הודעה על טיסה: מגבלת קצב לשעה לכל מטיס; כשל במייל = mail_failed; חסר מייל בחשבון (חי) / חסרה כתובת משרד (ניסיון) = שגיאה ברורה", () => {
  const { env } = setup(); const r = noticePilot(env); env.props.NOTICE_MODE = "live";
  for (let i = 0; i < 6; i++) assert.ok(fn(env, r.token).ok, "הודעה " + (i + 1));
  const lim = fn(env, r.token); assert.equal(lim.error, "rate"); assert.equal(lim.scope, "user"); assert.equal(env.mails.length, 6);
  const e2 = setup().env; const r2 = noticePilot(e2); e2.props.NOTICE_MODE = "live"; e2.fail.mail = true; assert.equal(fn(e2, r2.token).error, "mail_failed");
  const e3 = setup().env; const r3 = noticePilot(e3); e3.props.NOTICE_MODE = "live"; setRec(e3, u => { delete u.email; }); assert.equal(fn(e3, r3.token).error, "no_email");
  const e4 = setup().env; const r4 = noticePilot(e4); e4.props.NOTICE_MODE = "office"; run(e4, "CFG.ADMIN_COPY_TO = ''; ownerEmail_ = function () { return ''; };"); assert.equal(fn(e4, r4.token).error, "not_configured");
});

test("הודעה על טיסה: ניסיון (הטבה) שנסגר — אחרי תאריך הסיום אי אפשר לשלוח", () => {
  const { env, token } = setup(); env.props.NOTICE_MODE = "live";
  const until = new Date(env.now() + 2 * DAY).toISOString().slice(0, 10);
  assert.ok(env.call({ action: "addUser", token, newUser: "trial.pilot", newPass: "trial-pass-12345", org: false, trial: true, until, email: "trial@example.com", displayName: "דנה" }).ok);
  const l = env.call({ action: "login", user: "trial.pilot", pass: "trial-pass-12345" }); assert.ok(l.ok);
  assert.ok(fn(env, l.token).ok); assert.equal(env.mails[0].to, "trial@example.com");
  env.advance(5 * DAY); assert.notEqual(fn(env, l.token).ok, true, "האסימון הקיים אינו עובד אחרי הסיום");
  assert.equal(env.call({ action: "login", user: "trial.pilot", pass: "trial-pass-12345" }).error, "sub_expired");
});

/* ===== מייל התקנה והוראות (WELCOME_MAIL) ===== */
const SUPPORT = env => run(env, "normEmail_(CFG.SUPPORT_EMAIL)");
const installMails = env => env.mails.filter(m => /אפליקציית בקשות טיסה ICD/.test(m.subject));
const trialAdd = (env, token, over) => env.call({ action: "addUser", token, newUser: "trial.pilot", newPass: "trial-pass-12345", org: false, trial: true, until: new Date(env.now() + 30 * DAY).toISOString().slice(0, 10), email: "trial@example.com", displayName: "דנה", ...over });

test("מייל התקנה: כבוי כברירת מחדל; וגם כשהוא דלוק — בלי שירות זמין (הודעה על טיסה כבויה) אין מה לשלוח", () => {
  const { env, token } = setup();
  assert.equal(run(env, "installMode_()"), "off"); assert.ok(trialAdd(env, token).ok);
  assert.equal(env.mails.length, 0, "ברירת מחדל: לא נשלח כלום");
  env.props.WELCOME_MAIL = "bogus"; assert.equal(run(env, "installMode_()"), "off", "ערך לא מוכר = כבוי");
  env.props.WELCOME_MAIL = "live"; assert.ok(trialAdd(env, token, { newUser: "trial.two", email: "two@example.com" }).ok);
  assert.equal(env.mails.length, 0, "מטיס בניסיון כשההודעה על טיסה כבויה בשרת: אין לו שירות זמין, ולכן אין מייל");
  assert.equal(rec(env, "trial.two").imAt, undefined);
});

test("מייל התקנה, שלב ניסיון (office): נשלח למשרד בלבד — לא למטיס; עם שלבי התקנה לאייפון ולאנדרואיד, שם משתמש, ובלי הסיסמה", () => {
  const { env, token } = setup(); env.props.WELCOME_MAIL = "office"; env.props.NOTICE_MODE = "live";
  assert.ok(trialAdd(env, token).ok);
  const ms = installMails(env); assert.equal(ms.length, 1, JSON.stringify(env.mails.map(m => m.subject))); const m = ms[0];
  assert.equal(m.to, orgOf(env)); assert.ok(!m.bcc && !m.cc); assert.ok(!JSON.stringify(m).includes("trial@example.com"), "המטיס לא בנמענים");
  assert.match(m.subject, /^\[שלב ניסיון — למשרד בלבד\] הגישה שלך נפתחה — אפליקציית בקשות טיסה ICD$/);
  assert.match(m.body, /שלב ניסיון: זהו המייל שיישלח למטיס \(trial\.pilot\)\. הוא נשלח למשרד בלבד\./);
  for (const re of [/שלום דנה/, /אפליקציית בקשות טיסה ICD/, /באייפון:/, /Safari/, /באנדרואיד:/, /Chrome/, /"הוספה למסך הבית"/, /"התקנת אפליקציה"/, /אייקון בשם ״בקשות ICD״/, /שם משתמש: trial\.pilot\. את הסיסמה קיבלתם מהארגון בנפרד\./,
    /טופס קצר להודעה על טיסה \(בתוקף עד \d{1,2}\.\d{1,2}\.\d{4}\)/, /ממלאים את פרטי הטיסה: תאריך, שעות, מיקום/, /"בדיקה ושליחת סיכום"/, /הבדיקה נעשית אוטומטית/, /נשלח אליכם במייל, ועותק ממנו נשלח לארגון/, /צוות הארגון עובר על ההודעה/,
    /ביצוע הטיסה באחריות המטיס בלבד, ויש לפעול בהתאם לתקנות הטיס\./, /צוות הארגון הישראלי לרחפנים/]) assert.match(m.body, re);
  assert.ok(!m.body.replace(run(env, "noticeAppUrl_()"), "").includes(run(env, "CFG.APP_URL")), "חשבון בלי בקשות טיסה: הקישור היחיד הוא לאפליקציה הנפרדת (?app=notice), לא למערכת בקשות הטיסה");
  assert.ok(!/מערכת בקשות הטיסה המלאה|המפה/.test(m.body), "בלי מערכת בקשות הטיסה והמפה");
  assert.ok(!m.body.includes("trial-pass-12345") && !m.htmlBody.includes("trial-pass-12345"), "הסיסמה לא במייל");
  assert.ok(!/אושר|מותר|אין איסור|מאושר/.test(m.body), "בלי ניסוח של אישור");
  assert.equal(m.replyTo, SUPPORT(env)); assert.ok(m.body.includes("לשאלות: " + SUPPORT(env)));
  assert.ok(m.htmlBody.includes('href="' + run(env, "noticeAppUrl_()") + '"') && m.body.includes("פתיחת האפליקציה: " + run(env, "noticeAppUrl_()")) && /\?app=notice$/m.test(m.body.split("פתיחת האפליקציה: ")[1].split("\n")[0]), "כפתור וקישור לאפליקציה הנפרדת");
  assert.ok(!m.body.includes(orgOf(env)) && !m.htmlBody.includes(orgOf(env)), "כתובת המשרד לא בגוף");
  assert.equal(rec(env, "trial.pilot").imAt, undefined, "בשלב ניסיון לא נרשם כנשלח למטיס");
  env.props.NOTICE_MODE = "office"; env.mails.length = 0; assert.ok(trialAdd(env, token, { newUser: "trial.two", email: "two@example.com" }).ok);
  assert.match(installMails(env)[0].body, /הסיכום מוצג על המסך ונשלח לארגון\./); assert.ok(!/נשלח אליכם במייל/.test(installMails(env)[0].body), "הנוסח מותאם למצב: בשלב ניסיון המטיס לא מקבל מייל");
});

test("מייל התקנה, חי: הרשמה בכרטיס מפעיל — למטיס, עם הסיסמה ״שבחרתם בהרשמה״, בלי BCC ובלי כתובת המשרד; הרשמה לבקשות טיסה בלבד — בלי מייל התקנה", () => {
  const { env } = setup(); env.props.WELCOME_MAIL = "live"; env.props.NOTICE_MODE = "live";
  order(env, { eventId: EV.pub }); assert.ok(register(env).ok);
  const ms = installMails(env); assert.equal(ms.length, 1); const m = ms[0];
  assert.equal(m.to, MAIL); assert.ok(!m.bcc && !m.cc); assert.equal(m.replyTo, SUPPORT(env)); assert.ok(!/^\[שלב ניסיון/.test(m.subject));
  assert.match(m.body, /הסיסמה היא זו שבחרתם בהרשמה\./); assert.ok(!m.body.includes("dana-pass-1234") && !m.htmlBody.includes("dana-pass-1234"));
  assert.ok(!m.body.includes(orgOf(env)) && !m.htmlBody.includes(orgOf(env)));
  assert.ok(m.body.includes(run(env, "noticeAppUrl_()")), "קישור לאפליקציה הנפרדת");
  assert.ok(rec(env).imAt > 0, "נרשם שנשלח");
  const e2 = setup().env; e2.props.WELCOME_MAIL = "live"; e2.props.NOTICE_MODE = "live"; order(e2, { eventId: EV.main }); assert.ok(register(e2).ok);
  assert.equal(installMails(e2).length, 0, "כרטיס בקשות טיסה בלבד: המערכת הרגילה, בלי אפליקציית ההודעה — אין מייל התקנה");
});

test("מייל התקנה: מנהל מפעיל שירות שלא היה פעיל — נשלח; שירות שכבר פעיל — לא; לחיצה כפולה בתוך 12 שעות — פעם אחת; אחרי 12 שעות — שוב", () => {
  const { env, token } = setup(); env.props.WELCOME_MAIL = "live"; env.props.NOTICE_MODE = "live";
  order(env, { eventId: EV.main }); assert.ok(register(env).ok); env.mails.length = 0;
  const set = (service, on, until) => env.call({ action: "setService", token, target: "dana.pilot", service, on, ...(until ? { until } : {}) });
  const d = new Date(env.now() + 90 * DAY).toISOString().slice(0, 10);
  assert.ok(set("requests", true).ok); assert.equal(installMails(env).length, 0, "שירות שכבר פעיל: אין מייל");
  assert.ok(set("notice", true, d).ok); assert.equal(installMails(env).length, 1, "שירות חדש שהמנהל הפעיל"); assert.match(installMails(env)[0].body, /טופס קצר להודעה על טיסה \(בתוקף עד/);
  assert.ok(set("notice", false).ok); assert.ok(set("notice", true).ok); assert.equal(installMails(env).length, 1, "הפסקה והפעלה חוזרת באותה שעה: בלי כפילות");
  assert.ok(set("requests", false).ok); assert.ok(set("requests", true).ok); assert.equal(installMails(env).length, 1, "הפעלת בקשות טיסה אינה מייל התקנה של אפליקציית ההודעה");
  assert.ok(set("requests", false).ok); assert.ok(set("notice", false).ok); assert.ok(set("notice", true).ok); assert.equal(installMails(env).length, 2, "הרכב השירותים בעת השליחה השתנה (בלי בקשות טיסה) — מייל חדש");
  setRec(env, u => { u.imAt = env.now() - 13 * 3600000; });
  assert.ok(set("notice", false).ok); assert.ok(set("notice", true).ok); assert.equal(installMails(env).length, 3, "אחרי 12 שעות");
  setRec(env, u => { u.blocked = true; u.imAt = 0; }); assert.ok(set("notice", false).ok); assert.ok(set("notice", true).ok); assert.equal(installMails(env).length, 3, "חשבון חסום: אין מייל");
});

test("מייל התקנה: רכישה שמוסיפה הודעה על טיסה לחשבון קיים — נשלח (עם הקישור גם למערכת בקשות הטיסה); חידוש של מה שכבר היה — לא", () => {
  const { env } = setup(); env.props.WELCOME_MAIL = "live"; env.props.NOTICE_MODE = "live";
  order(env, { eventId: EV.main }); assert.ok(register(env).ok); assert.equal(installMails(env).length, 0, "בקשות טיסה בלבד: אין מייל התקנה");
  const again = () => { assert.ok(env.call({ action: "regStart", email: MAIL }).ok); return env.call({ action: "regFinish", email: MAIL, code: codeOf(env), user: "x", pass: "x-pass-1234567" }); };
  order(env, { eventId: EV.pub }); assert.ok(again().ok);
  assert.equal(installMails(env).length, 1, "נוסף שירות הודעה על טיסה: מייל התקנה"); const m = installMails(env)[0];
  assert.match(m.body, /טופס קצר להודעה על טיסה \(בתוקף עד/); assert.ok(m.body.includes("מערכת בקשות הטיסה המלאה: " + run(env, "CFG.APP_URL")), "יש לו גם בקשות טיסה — גם הקישור אליהן");
  assert.ok(m.htmlBody.includes('href="' + run(env, "noticeAppUrl_()") + '"'), "הכפתור — לאפליקציה הנפרדת");
  order(env, { eventId: EV.pub }); assert.ok(again().ok); assert.equal(installMails(env).length, 1, "חידוש של שירות שכבר היה: בלי מייל התקנה");
  order(env, { eventId: EV.main }); assert.ok(again().ok); assert.equal(installMails(env).length, 1, "חידוש בקשות טיסה: בלי מייל התקנה");
});

test("מייל התקנה: כשל במייל לא מכשיל הוספה / הפעלה / הרשמה; שם עוין בברכה — HTML בורח", () => {
  const { env, token } = setup(); env.props.WELCOME_MAIL = "live"; env.props.NOTICE_MODE = "live"; env.fail.mail = true;
  assert.ok(trialAdd(env, token).ok); assert.ok(rec(env, "trial.pilot")); assert.equal(rec(env, "trial.pilot").imAt, undefined, "לא נרשם כנשלח");
  const r = env.call({ action: "setService", token, target: "trial.pilot", service: "notice", on: false }); assert.ok(r.ok);
  assert.ok(env.call({ action: "setService", token, target: "trial.pilot", service: "notice", on: true }).ok);
  env.fail.mail = false;
  assert.ok(trialAdd(env, token, { newUser: "trial.evil", email: "evil@example.com", displayName: "<img src=x onerror=alert(1)>" }).ok);
  const m = installMails(env).find(x => x.to === "evil@example.com"); assert.ok(m);
  assert.equal(m.htmlBody.split("<img").length - 1, 1, "רק תמונת הלוגו; ערך מהמשתמש לא נכנס כ-HTML"); assert.ok(m.htmlBody.includes("&lt;img"), "HTML בורח");
});

/* ===== אפליקציה נפרדת: ניסוח הרשמה, ברוכים הבאים, וחידוש ===== */
test("ברוכים הבאים בוואטסאפ: לא נשלח כשהשירות היחיד של החשבון (הודעה על טיסה) כבוי בשרת, ולא לחשבון חסום", () => {
  const { env } = setup(); waOn(env); order(env, { eventId: EV.pub, tickets: ticketWithPhone("050-1234567") });
  assert.ok(register(env).ok); assert.equal(env.wa.calls.length, 0, "NOTICE_MODE כבוי: אין מה לפתוח — אין הודעת ״הגישה נפתחה״");
  const e2 = setup().env; waOn(e2); e2.props.NOTICE_MODE = "office"; order(e2, { eventId: EV.pub, tickets: ticketWithPhone("050-1234567") });
  assert.ok(register(e2).ok); assert.equal(e2.wa.calls.length, 1, "שלב ניסיון (office): השירות קיים — נשלח");
  const e3 = setup().env; waOn(e3); e3.props.NOTICE_MODE = "live"; order(e3, { eventId: EV.pub, tickets: ticketWithPhone("050-1234567") });
  assert.ok(e3.call({ action: "regStart", email: MAIL }).ok); const cd = codeOf(e3);
  assert.ok(e3.call({ action: "regFinish", email: MAIL, code: cd, user: "blk.pilot", pass: "blk-pass-1234567" }).ok); e3.wa.calls.length = 0;
  setRec(e3, u => { u.blocked = true; }, "blk.pilot"); order(e3, { eventId: EV.pub, created: iso(e3.now()) });
  assert.ok(e3.call({ action: "regStart", email: MAIL }).ok); assert.ok(e3.call({ action: "regFinish", email: MAIL, code: codeOf(e3) }).ok); assert.equal(e3.wa.calls.length, 0, "חשבון חסום: בלי וואטסאפ");
});

test("הרשמה מהאפליקציה הנפרדת (app: notice): מייל הקוד בלי ״בקשות טיסה״ כשם המערכת, תשובה לתמיכה הציבורית; בלי app — כמו תמיד", () => {
  const { env } = setup(); order(env, { eventId: EV.pub });
  assert.ok(env.call({ action: "regStart", email: MAIL, app: "notice" }).ok); const m = env.mails[env.mails.length - 1];
  assert.match(m.subject, /^קוד הרשמה לאפליקציית בקשות טיסה ICD: \d{6}$/); assert.match(m.body, /הקוד שלך להרשמה לאפליקציית בקשות טיסה ICD: \d{6}/);
  assert.ok(!/לבקשות טיסה/.test(m.subject + m.body)); assert.equal(m.replyTo, SUPPORT(env)); assert.equal(m.to, MAIL);
  const e2 = setup().env; order(e2, { eventId: EV.pub }); assert.ok(e2.call({ action: "regStart", email: MAIL }).ok);
  assert.match(e2.mails[e2.mails.length - 1].subject, /^קוד הרשמה לבקשות טיסה: \d{6}$/, "הדף הרגיל — הנוסח הקיים");
  assert.equal(e2.mails[e2.mails.length - 1].replyTo, orgOf(e2), "הדף הרגיל — כתובת התשובה כמו קודם");
  // חידוש
  assert.ok(env.call({ action: "regFinish", email: MAIL, code: codeOf(env), user: "dana.pilot", pass: "dana-pass-1234" }).ok);
  order(env, { eventId: EV.pub, created: iso(env.now()) }); assert.ok(env.call({ action: "regStart", email: MAIL, app: "notice" }).ok);
  assert.match(env.mails[env.mails.length - 1].subject, /^קוד לחידוש המנוי לאפליקציית בקשות טיסה ICD: \d{6}$/);
});

test("אין כרטיס (app: notice): מייל ״לא נמצא כרטיס מפעיל אווירי״ בלי כרטיס בקשות הטיסה ובלי קישור רכישה שלו; בלי app — הנוסח הקיים", () => {
  const { env } = setup(); assert.ok(env.call({ action: "regStart", email: "nobody@example.com", app: "notice" }).ok);
  const m = env.mails.find(x => x.to === "nobody@example.com"); assert.ok(m, "נשלח מייל לכתובת שהוקלדה");
  assert.equal(m.subject, "לא נמצא כרטיס מפעיל אווירי על הכתובת הזו"); assert.ok(!/בקשת אישורי טיסה|הנוט״מים|bqst-yswry/.test(m.body + m.htmlBody + m.subject), "בלי כרטיס בקשות הטיסה");
  assert.equal(m.replyTo, SUPPORT(env)); assert.ok(m.body.includes("מייל הרכישה"));
  const e2 = setup().env; assert.ok(e2.call({ action: "regStart", email: "nobody@example.com" }).ok);
  assert.match(e2.mails.find(x => x.to === "nobody@example.com").subject, /בקשת אישורי טיסה/, "הדף הרגיל — הנוסח הקיים");
});

test("חידוש מכרטיס הודעה על טיסה בלבד, בחשבון שיש לו גם בקשות טיסה: התאריך שמוחזר הוא של ההודעה על טיסה (nu), לא של בקשות הטיסה", () => {
  const { env } = setup(); order(env, { eventId: EV.main }); assert.ok(register(env).ok);
  order(env, { eventId: EV.pub, created: iso(env.now()) }); assert.ok(env.call({ action: "regStart", email: MAIL }).ok);
  const r = env.call({ action: "regFinish", email: MAIL, code: codeOf(env) }); assert.ok(r.ok && r.renewed);
  assert.equal(r.until, rec(env).nu);
  assert.ok(rec(env).nu !== rec(env).until, "שני התאריכים שונים בחשבון הזה");
});

/* ===== הזמנה מהצוות · הטבה בחודשים · סוג גישה (שילם / קופון / הטבה) ===== */
const setupN = () => { const x = setup(); x.env.props.NOTICE_MODE = "office"; vm.runInContext("CFG.NOTICE_BUY_URL = ''", x.env.sandbox); return x; };      // הבדיקות מניחות שכתובת הרכישה ריקה אלא אם הבדיקה מגדירה אותה; ברירת המחדל האמיתית נבדקת בנפרד      // הזמנות דורשות ששירות ההודעה על טיסה אינו כבוי בשרת
const INV = "invited@example.com", BUY = "https://example.org/buy-notice", KEY = "team-invite-secret-0123456789";
const codeFrom = m => /(\d{6})/.exec(m.subject)[1];
const invite = (env, token, over) => env.call({ action: "inviteUser", token, email: INV, name: "דנה", months: 3, ...over });
const finishInvite = (env, over) => env.call({ action: "regFinish", email: INV, code: codeFrom(env.mails[env.mails.length - 1]), user: "inv.pilot", pass: "inv-pass-12345", ...over });
const plain = x => JSON.parse(JSON.stringify(x));
const propKeys = (env, pre) => Object.keys(env.props).filter(k => k.startsWith(pre));

test("הזמנה: רק משכי הטבה חוקיים (1/2/3 חודשים), חשבון קיים לא מוזמן שוב, המייל כולל קוד והוראות, והפעולה למנהל בלבד", () => {
  const { env, token } = setupN();
  for (const months of [0, 4, 1.5, "x", undefined]) assert.equal(invite(env, token, { months }).error, "bad_months", String(months));
  assert.equal(invite(env, token, { email: "bad" }).error, "bad_email");
  assert.equal(invite(env, token, { phone: "12" }).error, "bad_phone");
  assert.equal(env.mails.length, 0, "בקשה לא תקינה לא שולחת מייל");
  const r = invite(env, token, { phone: "050-7654321" }); assert.ok(r.ok && r.sent && r.months === 3, JSON.stringify(r));
  assert.equal(env.mails.length, 1); const m = env.mails[0];
  assert.equal(m.to, INV); assert.match(m.subject, /\d{6}/); assert.match(m.body, /3 חודשים/); assert.match(m.body, /יש לי כבר קוד מהמייל/); assert.match(m.body, /הרשמה \/ חידוש מנוי/);
  assert.equal(invite(env, token).error, "too_soon", "אותה כתובת פעמיים בתוך דקה");
  const li = env.call({ action: "listInvites", token }); assert.ok(li.ok); assert.equal(li.invites.length, 1); assert.equal(li.invites[0].months, 3);
  assert.ok(!JSON.stringify(plain(li)).includes("972507654321"), "הטלפון מוסתר ברשימה");
  order(env, { eventId: EV.main }); const p = register(env); assert.ok(p.ok);
  assert.equal(env.call({ action: "inviteUser", token: p.token, email: "x@example.com", months: 1 }).error, "forbidden");
  assert.equal(env.call({ action: "listInvites", token: p.token }).error, "forbidden");
  assert.equal(env.call({ action: "cancelInvite", token: p.token, email: INV }).error, "forbidden");
  assert.equal(invite(env, token, { email: MAIL }).error, "email_exists", "יש כבר חשבון על הכתובת");
});

test("הזמנה → הרשמה: אותו מסלול כמו כרטיס; חשבון הטבה להודעה על טיסה בלבד, מסומן ״הטבה״ ומתוארך מרגע ההרשמה (חודש / חודשיים / 3 חודשים)", () => {
  for (const months of [1, 2, 3]) {
    const { env, token } = setupN(); assert.ok(invite(env, token, { months }).ok);
    env.advance(2 * DAY);        // נרשם יומיים אחרי ההזמנה: הספירה מההרשמה ולא מההזמנה
    const t0 = env.now(), r = finishInvite(env); assert.ok(r.ok && r.token, JSON.stringify(r));
    const u = rec(env, "inv.pilot");
    assert.equal(u.source, "invite"); assert.equal(u.acc, "benefit"); assert.equal(u.noreq, true); assert.equal(u.nu, u.until); assert.equal(u.email, INV); assert.equal(u.displayName, "דנה"); assert.equal(u.benefit.months, months);
    assert.equal(u.nu, run(env, "addMonthsClamp_(" + t0 + ", " + months + ")"), "ההטבה נספרת מרגע ההרשמה (לא מההזמנה, יומיים קודם)");
    assert.deepEqual(plain(r.access), { requests: false, notice: true }); assert.equal(r.acc, "benefit"); assert.equal(r.buyUrl, "");
    assert.equal(env.call({ action: "myRequests", token: r.token }).error, "no_requests_access");
    assert.equal(propKeys(env, "I:").length, 0, "ההזמנה נסגרה"); assert.equal(propKeys(env, "R:").length, 0, "הקוד נסגר");
    assert.equal(finishInvite(env, { user: "second.pilot" }).error, "bad_code", "הקוד אינו משמש פעמיים");
    assert.ok(env.call({ action: "login", user: "inv.pilot", pass: "inv-pass-12345" }).ok);
    const me = env.call({ action: "me", token: r.token }); assert.equal(me.acc, "benefit");
    const row = plain(env.call({ action: "listUsers", token: env.call({ action: "login", user: "itzik", pass: PASS }).token }).users).find(x => x.user === "inv.pilot"); assert.equal(row.acc, "benefit"); assert.equal(row.benefitMonths, months);
  }
});

test("הזמנה: ״שלחו לי קוד״ בהרשמה עצמית עובד לכתובת מוזמנת (בלי כרטיס); לכתובת אחרת התשובה זהה ולא נשלח קוד ולא נפתח חשבון", () => {
  const { env, token } = setupN(); assert.ok(invite(env, token, { months: 1 }).ok);
  env.advance(2 * 60000); const n0 = env.mails.length;
  const a = env.call({ action: "regStart", email: INV }), b = env.call({ action: "regStart", email: "stranger@example.com" });
  assert.deepEqual(plain(a), plain(b), "אותה תשובה לכל כתובת");
  const mine = env.mails.slice(n0).filter(m => m.to === INV); assert.equal(mine.length, 1); assert.match(mine[0].subject, /קוד הרשמה/);
  assert.ok(!env.mails.slice(n0).some(m => m.to === "stranger@example.com" && /\d{6}/.test(m.subject)), "זר לא מקבל קוד");
  assert.ok(env.call({ action: "regFinish", email: INV, code: codeFrom(mine[0]), user: "inv.pilot", pass: "inv-pass-12345" }).ok);
  assert.equal(env.call({ action: "regFinish", email: "stranger@example.com", code: "123456", user: "x.pilot", pass: "inv-pass-12345" }).error, "bad_code");
  assert.equal(Object.keys(env.props).filter(k => k.startsWith("U:")).length, 2, "מנהל + המוזמן בלבד");
});

test("הזמנה שפגה (30 יום) / בוטלה / נשלחה מחדש: הקוד והבקשה העצמית לא פותחים חשבון אחרי הפקיעה והביטול; שליחה חוזרת מחדשת", () => {
  const { env, token } = setupN(); assert.ok(invite(env, token).ok); const first = codeFrom(env.mails[0]);
  env.advance(31 * DAY);
  assert.equal(env.call({ action: "regFinish", email: INV, code: first, user: "inv.pilot", pass: "inv-pass-12345" }).error, "bad_code");
  const n = env.mails.length; assert.ok(env.call({ action: "regStart", email: INV }).ok);
  assert.ok(!env.mails.slice(n).some(m => m.to === INV && /\d{6}/.test(m.subject)), "הזמנה שפגה: לא נשלח קוד");
  const tk = env.call({ action: "login", user: "itzik", pass: PASS }).token;
  assert.equal(env.call({ action: "listInvites", token: tk }).invites.length, 0, "הזמנה שפגה לא ברשימה");
  const re = env.call({ action: "resendInvite", token: tk, email: INV }); assert.ok(re.ok, JSON.stringify(re));
  assert.equal(env.call({ action: "resendInvite", token: tk, email: INV }).error, "too_soon");
  assert.equal(env.call({ action: "listInvites", token: tk }).invites.length, 1);
  const code2 = codeFrom(env.mails[env.mails.length - 1]);
  assert.ok(env.call({ action: "cancelInvite", token: tk, email: INV }).ok); assert.equal(env.call({ action: "cancelInvite", token: tk, email: INV }).error, "no_invite");
  assert.equal(env.call({ action: "regFinish", email: INV, code: code2, user: "inv.pilot", pass: "inv-pass-12345" }).error, "bad_code", "הקוד של הזמנה שבוטלה אינו עובד");
  assert.equal(env.call({ action: "resendInvite", token: tk, email: INV }).error, "no_invite");
});

test("teamInvite: בלי מפתח בשרת / מפתח קצר / שגוי — נדחה; מפתח נכון — נשלחת הזמנה בשם מערכת הצוות, והמפתח לא יוצא בשום מייל או תשובה", () => {
  const { env, token } = setupN(); const call = key => env.call({ action: "teamInvite", key, email: INV, name: "דנה", months: 2, by: "יוסי" });
  assert.equal(call(KEY).error, "unauthorized", "בלי המפתח ב-Script Properties הפעולה כבויה");
  env.props.TEAM_INVITE_KEY = "short"; assert.equal(call("short").error, "unauthorized");
  env.props.TEAM_INVITE_KEY = KEY;
  for (const k of ["", KEY + "x", KEY.slice(1), undefined]) assert.equal(call(k).error, "unauthorized");
  assert.equal(env.mails.length, 0);
  const r = call(KEY); assert.ok(r.ok && r.months === 2, JSON.stringify(r)); assert.equal(env.mails.length, 1);
  assert.ok(!JSON.stringify(plain(r)).includes(KEY) && !JSON.stringify(env.mails).includes(KEY), "המפתח לא בתשובה ולא במייל");
  const li = env.call({ action: "listInvites", token }); assert.match(li.invites[0].by, /^מערכת הצוות \(יוסי\)$/); assert.equal(li.invites[0].months, 2);
  assert.ok(!JSON.stringify(plain(li)).includes(KEY));
});

test("מטיס בהטבה שרוכש את הכרטיס השנתי: אותו חשבון, ״שילם״, והתקופה בתשלום מתווספת אחרי סוף ההטבה (בלי לאבד ימים)", () => {
  const { env, token } = setupN(); assert.ok(invite(env, token, { months: 1 }).ok); assert.ok(finishInvite(env).ok);
  const before = rec(env, "inv.pilot"); assert.equal(before.acc, "benefit");
  order(env, { eventId: EV.comm, email: INV, created: iso(env.now()) });
  assert.ok(env.call({ action: "regStart", email: INV }).ok);
  const r = env.call({ action: "regFinish", email: INV, code: codeOf(env) }); assert.ok(r.ok && r.renewed, JSON.stringify(r));
  const u = rec(env, "inv.pilot"); assert.equal(u.acc, "paid"); assert.equal(u.until, u.nu); assert.equal(u.nu, run(env, "addMonths_(" + before.nu + ", 12)"), "12 חודשים מתווספים בדיוק אחרי סוף ההטבה");
  assert.equal(Object.keys(env.props).filter(k => k.startsWith("U:")).length, 2, "לא נפתח חשבון שני");
  const row = plain(env.call({ action: "listUsers", token }).users).find(x => x.user === "inv.pilot"); assert.equal(row.acc, "paid");
  assert.equal(env.call({ action: "me", token: env.call({ action: "login", user: "inv.pilot", pass: "inv-pass-12345" }).token }).buyUrl, "", "מי ששילם לא מקבל כפתור מעבר לתשלום");
});

test("סוג גישה בהרשמה בכרטיס: ששולם = paid, וכרטיס שקופון הפך לחינם = coupon; שדרוג בלבד (benefit < coupon < paid), בלי הורדה", () => {
  const a = setupN().env; order(a, { eventId: EV.comm }); assert.ok(register(a).ok); assert.equal(rec(a).acc, "paid");
  const b = setupN().env; order(b, { eventId: EV.comm, status: "FREE", invoice: { discount: { amount: { value: "150.00" }, code: "X", couponId: "c-1" } } });
  assert.ok(register(b).ok, "כרטיס קופון נרשם"); assert.equal(rec(b).acc, "coupon");
  assert.equal(run(a, "accUp_('paid', 'coupon')"), "paid"); assert.equal(run(a, "accUp_('coupon', 'paid')"), "paid"); assert.equal(run(a, "accUp_('benefit', 'coupon')"), "coupon"); assert.equal(run(a, "accUp_(undefined, 'paid')"), "paid");
  // חידוש בכרטיס ששולם אחרי קופון: coupon → paid
  order(b, { eventId: EV.comm, created: iso(b.now()) }); assert.ok(b.call({ action: "regStart", email: MAIL }).ok);
  assert.ok(b.call({ action: "regFinish", email: MAIL, code: codeOf(b) }).renewed); assert.equal(rec(b).acc, "paid");
});

test("הוספת מטיס בניסיון ידנית נרשמת כהטבה; verifyAcc קובע סוג גישה לחשבון ישן רק לפי הזמנות אמיתיות ב-Wix, ורק למנהל", () => {
  const { env, token } = setupN();
  assert.ok(env.call({ action: "addUser", token, newUser: "trial.pilot", newPass: "trial-pass-12345", org: false, trial: true, until: new Date(env.now() + 30 * DAY).toISOString().slice(0, 10), email: "trial@example.com" }).ok);
  assert.equal(rec(env, "trial.pilot").acc, "benefit");
  order(env, { eventId: EV.main }); const p = register(env); assert.ok(p.ok);
  setRec(env, u => { delete u.acc; });                                   // חשבון ישן, לפני שהסימון נוסף
  const row = () => plain(env.call({ action: "listUsers", token }).users).find(x => x.user === "dana.pilot");
  assert.equal(row().acc, ""); assert.equal(row().source, "ticket");
  assert.equal(env.call({ action: "verifyAcc", token: p.token, target: "dana.pilot" }).error, "forbidden");
  const v = env.call({ action: "verifyAcc", token, target: "dana.pilot" }); assert.ok(v.ok); assert.equal(v.acc, "paid"); assert.equal(rec(env).acc, "paid");
  setRec(env, u => { delete u.acc; }); const saved = env.wix.orders.splice(0);
  assert.equal(env.call({ action: "verifyAcc", token, target: "dana.pilot" }).error, "not_found"); assert.equal(rec(env).acc, undefined, "בלי הזמנה אין ״שילם״");
  env.wix.orders.push(...saved);
  assert.equal(env.call({ action: "verifyAcc", token, target: "trial.pilot" }).error, "no_orders", "מי שבהטבה אינו יכול להיקבע ״שילם״ בלי הזמנה");
  assert.equal(env.call({ action: "verifyAcc", token, target: "nobody" }).error, "no_user");
});

test("כתובת הרכישה למטיס בהטבה (NOTICE_BUY_URL): רק https תקין ורק למי שבהטבה — אחרת ריקה; כך גם בכניסה שנסגרה", () => {
  const { env, token } = setupN(); assert.ok(invite(env, token, { months: 1 }).ok); assert.ok(finishInvite(env).ok);
  const who = () => env.call({ action: "login", user: "inv.pilot", pass: "inv-pass-12345" });
  assert.equal(who().buyUrl, "", "לא הוגדר: אין כפתור");
  for (const bad of ["http://example.org/buy", "javascript:alert(1)", "https://user:pw@example.org/x", "https://exa mple.org"]) { run(env, "CFG.NOTICE_BUY_URL = " + JSON.stringify(bad)); assert.equal(who().buyUrl, "", bad); }
  run(env, "CFG.NOTICE_BUY_URL = '" + BUY + "'"); assert.equal(who().buyUrl, BUY); assert.equal(who().renewUrl, BUY, "ההפניה לחידוש של מי שבהטבה היא לכרטיס השנתי ולא לכרטיס בקשות הטיסה");
  env.advance(100 * DAY);
  const closed = env.call({ action: "login", user: "inv.pilot", pass: "inv-pass-12345" });
  assert.equal(closed.error, "sub_expired"); assert.equal(closed.acc, "benefit"); assert.equal(closed.renewUrl, BUY);
  run(env, "CFG.NOTICE_BUY_URL = ''"); assert.equal(env.call({ action: "login", user: "inv.pilot", pass: "inv-pass-12345" }).renewUrl, "");
});

test("כתובת הרכישה מוחזרת רק למי שבהטבה: מטיס ששילם, מטיס בכרטיס קופון ומטיס בכרטיס בקשות הטיסה לא מקבלים אותה, גם כשהיא מוגדרת", () => {
  for (const [label, over] of [["שילם", { eventId: EV.comm }], ["קופון", { eventId: EV.comm, status: "FREE", invoice: { discount: { amount: { value: "150.00" }, code: "X", couponId: "c-1" } } }], ["בקשות טיסה", { eventId: EV.main }]]) {
    const { env } = setup(); run(env, "CFG.NOTICE_BUY_URL = '" + BUY + "'"); order(env, over); const r = register(env); assert.ok(r.ok, label);
    assert.equal(r.buyUrl, "", label); assert.equal(login(env).buyUrl, "", label); assert.equal(env.call({ action: "me", token: r.token }).buyUrl, "", label);
  }
});

test("תזכורות וסיום למטיס בהטבה: נוסח ״הודעה על טיסה״ בלבד, הקישור לכרטיס השנתי; בלי כתובת רכישה — פנייה לתמיכה ובלי וואטסאפ", () => {
  for (const withUrl of [true, false]) {
    const { env, token } = setupN(); waOn(env); env.props.NOTICE_MODE = "live";
    if (withUrl) run(env, "CFG.NOTICE_BUY_URL = '" + BUY + "'");
    assert.ok(invite(env, token, { months: 1, phone: "050-7654321" }).ok); assert.ok(finishInvite(env).ok);
    const reqUrl = run(env, "CFG.RENEW_URL"), sup = run(env, "normEmail_(CFG.SUPPORT_EMAIL)");
    env.advance(5 * DAY);
    let w0 = env.wa.calls.length, n = env.mails.length; assert.equal(env.run("dailyCheck").reminded, 1);
    let m = env.mails[env.mails.length - 1]; assert.equal(env.mails.length, n + 1); assert.equal(m.to, INV);
    assert.match(m.subject, /הגישה שלך להודעה על טיסה מסתיימת/); assert.doesNotMatch(m.subject + m.body, /בקשות הטיסה|לבקשות טיסה|אישורים/); assert.ok(!(m.body + (m.htmlBody || "")).includes(reqUrl), "בלי קישור לכרטיס בקשות הטיסה");
    assert.match(m.body, /ההטבה שלכם/);
    if (withUrl) { assert.ok((m.body + m.htmlBody).includes(BUY)); assert.match(m.body, /הרשמה \/ חידוש מנוי/); assert.equal(env.wa.calls.length, w0 + 1, "וואטסאפ עם קישור"); }
    else { assert.match(m.body, /פנו אלינו/); assert.ok(m.body.includes(sup)); assert.doesNotMatch(m.body, /הרשמה \/ חידוש מנוי/); assert.equal(env.wa.calls.length, w0, "אין קישור — אין וואטסאפ"); }
    env.advance(40 * DAY);
    w0 = env.wa.calls.length; n = env.mails.length; assert.equal(env.run("dailyCheck").reminded, 1);
    m = env.mails[env.mails.length - 1]; assert.equal(env.mails.length, n + 1); assert.match(m.subject, /הגישה שלך להודעה על טיסה הסתיימה/); assert.match(m.body, /ההטבה שלך/); assert.doesNotMatch(m.subject + m.body, /בקשות הטיסה|לבקשות טיסה/);
    if (withUrl) { assert.ok((m.body + m.htmlBody).includes(BUY)); assert.match(m.body, /הרשמה \/ חידוש מנוי/); } else { assert.match(m.body, /פנו אלינו/); assert.doesNotMatch(m.body, /הרשמה \/ חידוש מנוי/); assert.equal(env.wa.calls.length, w0); }
  }
});

test("תזכורת למטיס ששילם בכרטיס של הודעה על טיסה: נוסח משלה וקישור החידוש של הכרטיס שלו, בלי אזכור בקשות טיסה", () => {
  const { env } = setupN(); order(env, { eventId: EV.comm, created: iso(env.now() - 340 * DAY) }); assert.ok(register(env).ok); assert.equal(rec(env).acc, "paid");
  setRec(env, u => { u.nu = u.until = env.now() + 20 * DAY; });
  assert.equal(env.run("dailyCheck").reminded, 1);
  const m = env.mails[env.mails.length - 1]; assert.equal(m.to, MAIL); assert.match(m.subject, /הגישה שלך להודעה על טיסה מסתיימת/); assert.match(m.body, /הגישה שלכם/); assert.match(m.body, /לחידוש: /);
  assert.doesNotMatch(m.subject + m.body, /בקשות הטיסה|לבקשות טיסה/); assert.ok(m.body.includes(run(env, "renewUrl_(" + JSON.stringify(rec(env)) + ")")), "הקישור לכרטיס שלו");
});

test("שינוי תוקף לחשבון של הודעה על טיסה בלבד מאריך את הגישה בפועל (nu) ולא רק את התאריך המוצג; מחיקת תאריך נדחית", () => {
  const { env, token } = setupN(); assert.ok(invite(env, token, { months: 1 }).ok); assert.ok(finishInvite(env).ok);
  assert.equal(env.call({ action: "setExpiry", token, target: "inv.pilot", until: "" }).error, "need_date");
  const far = new Date(env.now() + 200 * DAY).toISOString().slice(0, 10);
  assert.ok(env.call({ action: "setExpiry", token, target: "inv.pilot", until: far }).ok);
  const u = rec(env, "inv.pilot"); assert.equal(u.nu, u.until); assert.ok(u.nu > env.now() + 150 * DAY);
  env.advance(60 * DAY); assert.ok(env.call({ action: "login", user: "inv.pilot", pass: "inv-pass-12345" }).ok, "עדיין בתוך התקופה שהמנהל קבע");
});

test("פרטיות: כתובת המשרד אינה מופיעה בתשובות למנהל על הזמנות, ולא בתשובות המטיס (כניסה / me / הרשמה)", () => {
  const { env, token } = setupN(); const org = run(env, "orgAddr_()"); assert.ok(org && org.includes("@"), "כתובת משרד מוגדרת בסביבת הבדיקה");
  const out = [];
  out.push(invite(env, token), env.call({ action: "listInvites", token }), env.call({ action: "regStart", email: INV }));
  const r = finishInvite(env); out.push(r, env.call({ action: "me", token: r.token }), env.call({ action: "login", user: "inv.pilot", pass: "inv-pass-12345" }));
  for (const x of out) assert.ok(!JSON.stringify(plain(x)).includes(org), "כתובת המשרד לא נחשפת");
});

test("הזמנה נדחית כשהשירות ״הודעה על טיסה״ כבוי בשרת (NOTICE_MODE=off) — כדי שלא תתחיל הטבה ולא תישלח הבטחה לשירות שאין בו מה לפתוח", () => {
  const { env, token } = setup(); assert.equal(env.props.NOTICE_MODE, undefined);
  assert.equal(invite(env, token).error, "notice_off"); assert.equal(env.mails.length, 0); assert.equal(propKeys(env, "I:").length, 0);
  env.props.NOTICE_MODE = "office"; assert.ok(invite(env, token).ok);
  const e2 = setup().env; e2.props.TEAM_INVITE_KEY = KEY; assert.equal(e2.call({ action: "teamInvite", key: KEY, email: INV, months: 1 }).error, "notice_off");
});

test("מייל ״כבר קיים חשבון״ לחשבון של הודעה על טיסה בלבד: נוסח משלו, כתובת תשובה של התמיכה (לא של המשרד), והקישור לכרטיס השנתי — או פנייה לתמיכה כשלא הוגדר", () => {
  for (const withUrl of [true, false]) {
    const { env, token } = setupN(); if (withUrl) run(env, "CFG.NOTICE_BUY_URL = '" + BUY + "'");
    assert.ok(invite(env, token, { months: 1 }).ok); assert.ok(finishInvite(env).ok);
    const org = run(env, "orgAddr_()"), sup = run(env, "normEmail_(CFG.SUPPORT_EMAIL)"), n = env.mails.length;
    assert.ok(env.call({ action: "regStart", email: INV, app: "notice" }).ok);
    const m = env.mails[env.mails.length - 1]; assert.equal(env.mails.length, n + 1); assert.equal(m.to, INV);
    assert.match(m.subject, /כבר קיים חשבון להודעה על טיסה/); assert.doesNotMatch(m.subject + m.body, /בקשות טיסה|בקשות הטיסה/); assert.ok(m.body.includes("inv.pilot"), "שם המשתמש");
    assert.equal(m.replyTo, sup, "כתובת התשובה: התמיכה"); assert.ok(!JSON.stringify(m).includes(org), "כתובת המשרד לא במייל");
    assert.ok(!m.body.includes(run(env, "CFG.RENEW_URL")), "לא הקישור לכרטיס בקשות הטיסה");
    if (withUrl) assert.ok(m.body.includes(BUY)); else assert.match(m.body, /פנו לתמיכה/);
  }
});

test("מוזמן שמבקש קוד בדף הרגיל (בלי ?app=notice): מייל הקוד בנוסח של האפליקציה, עם כתובת התשובה של התמיכה", () => {
  const { env, token } = setupN(); assert.ok(invite(env, token).ok); env.advance(2 * 60000);
  const org = run(env, "orgAddr_()"), n = env.mails.length;
  assert.ok(env.call({ action: "regStart", email: INV }).ok);     // בלי app: כמו הדף הרגיל
  const m = env.mails[env.mails.length - 1]; assert.equal(env.mails.length, n + 1); assert.match(m.subject, /קוד הרשמה לאפליקציית בקשות טיסה ICD/); assert.doesNotMatch(m.body, /לבקשות טיסה:|להרשמה לבקשות טיסה/);
  assert.equal(m.replyTo, run(env, "normEmail_(CFG.SUPPORT_EMAIL)")); assert.ok(!JSON.stringify(m).includes(org));
});

test("הטבה של N חודשים: סוף חודש קצר נקבע ליום האחרון שלו (31.1 + חודש = 28.2; 30.11 + 3 חודשים = 29.2 בשנה מעוברת), ולא גולש לחודש שאחריו", () => {
  const { env } = setupN(), iso1 = (y, m, d, n) => new Date(run(env, "addMonthsClamp_(" + Date.UTC(y, m, d) + ", " + n + ")")).toISOString().slice(0, 10);
  assert.equal(iso1(2027, 0, 31, 1), "2027-02-28"); assert.equal(iso1(2027, 10, 30, 3), "2028-02-29"); assert.equal(iso1(2027, 0, 15, 2), "2027-03-15"); assert.equal(iso1(2027, 11, 31, 2), "2028-02-29");
  assert.equal(iso1(2027, 4, 31, 1), "2027-06-30");
});

test("verifyAcc לא משנה חשבון שכבר מסווג, ו״הטבה״ בחשבון ישן (ניסיון בלי סימון) נקבעת רק כשאין לו הזמנות", () => {
  const { env, token } = setupN(); order(env, { eventId: EV.main }); assert.ok(register(env).ok); assert.equal(rec(env).acc, "paid");
  const saved = env.wix.orders.splice(0), v = env.call({ action: "verifyAcc", token, target: "dana.pilot" }); assert.ok(v.ok && v.acc === "paid", "כבר מסווג: מוחזר כפי שהוא"); assert.equal(rec(env).acc, "paid"); env.wix.orders.push(...saved);
  assert.equal(run(env, "isBenefit_({ source: 'trial', orders: [] })"), true); assert.equal(run(env, "isBenefit_({ source: 'trial', orders: ['N-9'] })"), false, "ניסיון ישן ששילם אינו הטבה");
  assert.equal(run(env, "isBenefit_({ source: 'invite', acc: 'paid' })"), false); assert.equal(run(env, "isBenefit_({ source: 'ticket' })"), false);
});

test("הזמנות שפגו ולא נוצלו נמחקות בריצה היומית (גם שארית הקוד שלהן), והזמנה בתוקף נשארת", () => {
  const { env, token } = setupN();
  assert.ok(invite(env, token, { email: "old@example.com" }).ok); env.advance(40 * DAY);
  const tk = env.call({ action: "login", user: "itzik", pass: PASS }).token; assert.ok(env.call({ action: "inviteUser", token: tk, email: "fresh@example.com", name: "דנה", months: 1 }).ok);
  assert.equal(propKeys(env, "I:").length, 2); assert.equal(propKeys(env, "R:").length, 2);
  env.run("dailyCheck");
  assert.equal(propKeys(env, "I:").length, 1, "רק הטרייה נשארה"); assert.equal(propKeys(env, "R:").length, 1);
  assert.equal(env.call({ action: "listInvites", token: tk }).invites.length, 1);
});

test("כתובת התשובה במייל התזכורת: חשבון בקשות הטיסה — כתובת הארגון כמו תמיד; חשבון של הודעה על טיסה בלבד — התמיכה הציבורית", () => {
  const a = setup().env; order(a, { eventId: EV.main, created: iso(a.now() - 340 * DAY) }); assert.ok(register(a).ok);
  setRec(a, u => { u.until = a.now() + 20 * DAY; }); assert.equal(a.run("dailyCheck").reminded, 1);
  assert.equal(a.mails[a.mails.length - 1].replyTo, run(a, "orgAddr_()"), "חשבון בקשות טיסה: כתובת הארגון");
  const b = setup().env; order(b, { eventId: EV.comm, created: iso(b.now() - 340 * DAY) }); assert.ok(register(b).ok);
  setRec(b, u => { u.nu = u.until = b.now() + 20 * DAY; }); assert.equal(b.run("dailyCheck").reminded, 1);
  assert.equal(b.mails[b.mails.length - 1].replyTo, run(b, "normEmail_(CFG.SUPPORT_EMAIL)"), "הודעה על טיסה בלבד: התמיכה");
});

const noOffice = (m, org, what) => { assert.ok(org && org.includes("@"), "כתובת משרד מוגדרת"); assert.ok(!JSON.stringify(m).includes(org), what + ": כתובת המשרד לא בשום שדה של המייל (כתובת תשובה, גוף, HTML)"); assert.ok(m.replyTo && m.replyTo.includes("@"), what + ": יש כתובת תשובה"); };

test("פרטיות המיילים של מטיס בהטבה: הזמנה, תזכורת חודש, תזכורת 3 ימים והודעת סיום — בלי כתובת המשרד באף שדה, ובנוסח של ״הודעה על טיסה״ בלבד", () => {
  const { env, token } = setupN(); run(env, "CFG.NOTICE_BUY_URL = '" + BUY + "'"); const org = run(env, "orgAddr_()");
  assert.ok(invite(env, token, { months: 2 }).ok); noOffice(env.mails[env.mails.length - 1], org, "הזמנה");
  assert.ok(finishInvite(env).ok);
  const steps = [[20, "תזכורת חודש", /מסתיימת בעוד/], [18, "תזכורת 3 ימים", /מסתיימת בעוד (\d+ ימים|יום)/], [5, "הודעת סיום", /הסתיימה/]];
  for (const [adv, what, subj] of steps) {
    if (what === "תזכורת חודש") setRec(env, u => { u.nu = u.until = env.now() + 20 * DAY; }, "inv.pilot");
    if (what === "תזכורת 3 ימים") setRec(env, u => { u.nu = u.until = env.now() + 2 * DAY; u.reminded = { d30: 1 }; }, "inv.pilot");
    if (what === "הודעת סיום") env.advance(5 * DAY);
    const n = env.mails.length; assert.equal(env.run("dailyCheck").reminded, 1, what); const m = env.mails[env.mails.length - 1]; assert.equal(env.mails.length, n + 1, what);
    assert.match(m.subject, subj, what); assert.doesNotMatch(m.subject + m.body, /בקשות הטיסה|לבקשות טיסה|אישורים/, what); noOffice(m, org, what);
  }
});

test("הזמנה: כשל בשליחת המייל / מכסה — לא נשמרת הזמנה ולא קוד (והזמנה קודמת נשמרת); מפתח הצוות: 24 תווים בדיוק מספיקים, 23 לא; ולא נכתב ליומן", () => {
  const { env, token } = setupN(); env.fail.mail = true;
  assert.equal(invite(env, token).error, "mail_failed"); assert.equal(propKeys(env, "I:").length, 0); assert.equal(propKeys(env, "R:").length, 0);
  env.fail.mail = false; assert.ok(invite(env, token, { name: "דנה" }).ok); const rk0 = env.props[propKeys(env, "R:")[0]], ik0 = env.props[propKeys(env, "I:")[0]]; env.advance(2 * 60000);
  env.fail.mail = true; assert.equal(invite(env, token, { name: "אחר" }).error, "mail_failed"); env.fail.mail = false;
  assert.equal(env.props[propKeys(env, "R:")[0]], rk0, "הקוד הקודם נשמר"); assert.equal(env.props[propKeys(env, "I:")[0]], ik0, "ההזמנה הקודמת נשמרה");
  env.mailQuota.left = 0; env.advance(2 * 60000); assert.equal(invite(env, token, { name: "אחר" }).error, "mail_quota"); env.mailQuota.left = 100000;
  const k23 = "a".repeat(23), k24 = "b".repeat(24);
  env.props.TEAM_INVITE_KEY = k23; assert.equal(env.call({ action: "teamInvite", key: k23, email: "k@example.com", months: 1 }).error, "unauthorized");
  env.props.TEAM_INVITE_KEY = k24; assert.ok(env.call({ action: "teamInvite", key: k24, email: "k@example.com", months: 1, by: "<b>x</b>\n\u0007יוסי", name: "<i>ד</i>\u0001נה" }).ok);
  const inv = JSON.parse(env.props[propKeys(env, "I:").find(k => JSON.parse(env.props[k]).email === "k@example.com")]);
  assert.ok(!/[<>\u0000-\u001f]/.test(inv.by), "המזמין נוקה מתגיות ותווי בקרה: " + inv.by); assert.ok(!/[\u0000-\u001f]/.test(inv.name), "השם נוקה מתווי בקרה");
  const im = env.mails[env.mails.length - 1]; assert.ok(!im.htmlBody.includes("<i>"), "שם עם תגית לא נכנס כ-HTML למייל");
  assert.ok(!JSON.stringify(env.logs).includes(k24) && !JSON.stringify(env.logs).includes(k23), "המפתח לא ביומן");
});

test("מוזמן שנרשם בכרטיס: ההזמנה נסגרת והחשבון ״שולם״; הזמנה שפגה (גם כשהקוד עוד תקף) לא פותחת חשבון; שליחה חוזרת שומרת שם וטלפון", () => {
  const a = setupN(); assert.ok(invite(a.env, a.token, { phone: "050-7654321" }).ok); order(a.env, { eventId: EV.comm, email: INV });
  assert.ok(a.env.call({ action: "regStart", email: INV }).ok); const r = a.env.call({ action: "regFinish", email: INV, code: codeOf(a.env), user: "inv.pilot", pass: "inv-pass-12345" }); assert.ok(r.ok, JSON.stringify(r));
  assert.equal(propKeys(a.env, "I:").length, 0, "ההזמנה נסגרה בהרשמה בכרטיס"); assert.equal(rec(a.env, "inv.pilot").acc, "paid"); assert.equal(rec(a.env, "inv.pilot").source, "ticket");
  const b = setupN(); assert.ok(invite(b.env, b.token).ok); const code = codeFrom(b.env.mails[0]);
  const ik = propKeys(b.env, "I:")[0], ir = JSON.parse(b.env.props[ik]); ir.exp = b.env.now() - 1; b.env.props[ik] = JSON.stringify(ir);
  assert.equal(b.env.call({ action: "regFinish", email: INV, code, user: "inv.pilot", pass: "inv-pass-12345" }).error, "no_ticket", "הקוד תקף אבל ההזמנה פגה");
  const c = setupN(); assert.ok(invite(c.env, c.token, { phone: "050-7654321", name: "דנה" }).ok); c.env.advance(2 * 60000);
  assert.ok(c.env.call({ action: "resendInvite", token: c.token, email: INV }).ok); const i2 = JSON.parse(c.env.props[propKeys(c.env, "I:")[0]]); assert.equal(i2.name, "דנה"); assert.equal(i2.phone, "972507654321");
});

test("מוזמן שנרשם: מייל ההתקנה וברוכים הבאים (WELCOME_MAIL=live) נשלחים, והסיסמה היא זו שבחר; סוג הגישה אינו נקבע מהבקשה; חשבון ששילם שחודש בקופון נשאר ״שולם״", () => {
  const { env, token } = setupN(); env.props.WELCOME_MAIL = "live"; env.props.NOTICE_MODE = "live";
  assert.ok(invite(env, token).ok); assert.ok(finishInvite(env, { acc: "paid", source: "ticket" }).ok);
  assert.equal(rec(env, "inv.pilot").acc, "benefit", "acc לא נקבע מהבקשה"); assert.equal(rec(env, "inv.pilot").source, "invite");
  const inst = env.mails.filter(m => m.to === INV && /אפליקציית בקשות טיסה ICD/.test(m.subject) && !/קוד/.test(m.subject)); assert.equal(inst.length, 1, "מייל התקנה אחד"); assert.match(inst[0].body, /בחרתם בהרשמה/);
  assert.ok(env.call({ action: "addUser", token: env.call({ action: "login", user: "itzik", pass: PASS }).token, newUser: "manual.one", newPass: "manual-pass-12345", org: false, acc: "paid" }).ok); assert.equal(rec(env, "manual.one").acc, undefined, "הוספה ידנית: בלי סוג גישה מהבקשה");
  const e2 = setupN().env; order(e2, { eventId: EV.comm }); assert.ok(register(e2).ok); assert.equal(rec(e2).acc, "paid");
  order(e2, { eventId: EV.comm, status: "FREE", created: iso(e2.now()), invoice: { discount: { amount: { value: "150.00" }, code: "X", couponId: "c-1" } } });
  assert.ok(e2.call({ action: "regStart", email: MAIL }).ok); assert.ok(e2.call({ action: "regFinish", email: MAIL, code: codeOf(e2) }).renewed); assert.equal(rec(e2).acc, "paid", "קופון לא מוריד מ״שולם״");
});

test("הזמנה: months מתקבל כמספר שלם (או ספרות בלבד), ולא true / מערך / עשרוני / הקסה", () => {
  const { env, token } = setupN();
  for (const bad of [true, [2], 1.5, "0x2", "2.5", "", null, {}, -1, "٢"]) assert.equal(invite(env, token, { months: bad }).error, "bad_months", JSON.stringify(bad));
  assert.ok(invite(env, token, { months: "3" }).ok);
});

test("מיילים למטיס: לוגו הארגון בראש המייל, עם קישור לאתר; הקישור והתמונה https בלבד; בלי כתובת המשרד; ובלי לוגו כשההגדרה ריקה או לא תקינה", () => {
  const { env, token } = setupN(); const org = run(env, "orgAddr_()"), logo = run(env, "CFG.LOGO_URL"), site = run(env, "CFG.SITE_URL");
  assert.ok(logo.startsWith("https://") && site === "https://www.icd.org.il");
  assert.ok(invite(env, token).ok); const m = env.mails[env.mails.length - 1];
  assert.ok(m.htmlBody.indexOf("<img") >= 0 && m.htmlBody.indexOf("<img") < m.htmlBody.indexOf("שלום"), "הלוגו לפני הטקסט");
  assert.ok(m.htmlBody.includes('<a href="' + site + '" target="_blank" rel="noopener noreferrer"><img src="' + logo + '"'), "הלוגו עטוף בקישור לאתר");
  assert.match(m.htmlBody, /alt="הארגון הישראלי לרחפנים"/); assert.ok(m.body.includes("הארגון הישראלי לרחפנים: " + site), "גם בגרסת הטקסט");
  assert.ok(!JSON.stringify(m).includes(org), "כתובת המשרד לא במייל");
  for (const bad of ["", "http://example.org/a.png", 'https://example.org/"onerror="x', "javascript:alert(1)"]) {
    run(env, "CFG.LOGO_URL = " + JSON.stringify(bad)); env.advance(2 * 60000); assert.ok(env.call({ action: "resendInvite", token, email: INV }).ok);
    assert.ok(!env.mails[env.mails.length - 1].htmlBody.includes("<img"), "בלי לוגו: " + bad);
  }
  run(env, "CFG.LOGO_URL = " + JSON.stringify(logo)); run(env, "CFG.SITE_URL = ''"); env.advance(2 * 60000); assert.ok(env.call({ action: "resendInvite", token, email: INV }).ok);
  const n = env.mails[env.mails.length - 1]; assert.ok(n.htmlBody.includes("<img") && !n.htmlBody.includes("<a href=\"" + logo), "בלי כתובת אתר — לוגו בלי קישור"); assert.ok(!n.body.includes("הארגון הישראלי לרחפנים: "));
});

test("מיילים למטיס: הקישור גלוי גם כשספק הדואר מסיר רקע ותמונות — כפתור בטבלה עם צבע רקע, וקישור כחול עם הכתובת עצמה כטקסט", () => {
  const { env, token } = setupN(); assert.ok(invite(env, token).ok); const m = env.mails[env.mails.length - 1], url = run(env, "noticeAppUrl_()");
  assert.ok(m.htmlBody.includes('<td bgcolor="#0b5cad" style="background-color:#0b5cad;'), "כפתור עם רקע בתא טבלה");
  assert.ok(m.htmlBody.includes('style="color:#0b5cad;text-decoration:underline">' + url + "</a>"), "קישור גלוי: הכתובת עצמה כטקסט כחול");
  const stripped = m.htmlBody.replace(/background(-color)?:[^;"]+;?/g, "").replace(/ bgcolor="[^"]*"/g, "").replace(/<img[^>]*>/g, "");
  assert.ok(stripped.includes(">" + url + "</a>"), "גם אחרי הסרת רקעים ותמונות הקישור קריא (טקסט כחול, לא לבן על לבן)");
  assert.ok(m.body.includes(url), "וגם בגרסת הטקסט"); assert.match(m.body, /הקישור למטה/);
});

test("הכרטיס השנתי (150 ₪) מחובר: מזהה האירוע ב-WIX_EVENT_IDS, ב-WIX_NOTICE_EVENT_IDS וב-TRIAL_EVENT_ID, והכתובת שלו ב-RENEW_URL_BY_EVENT וב-NOTICE_BUY_URL (https, באתר הארגון)", () => {
  const { env } = setup(); const id = run(env, "CFG.TRIAL_EVENT_ID"), url = run(env, "CFG.NOTICE_BUY_URL");
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.ok(run(env, "CFG.WIX_EVENT_IDS").includes(id) && run(env, "CFG.WIX_NOTICE_EVENT_IDS").includes(id), "הכרטיס פותח גישה להודעה על טיסה בלבד");
  assert.ok(url.startsWith("https://www.icd.org.il/events-1/") && run(env, "CFG.RENEW_URL_BY_EVENT")[id] === url, "אותה כתובת בכל המקומות");
  assert.equal(run(env, "noticeEvent_(" + JSON.stringify(id) + ")"), true);
  assert.equal(run(env, "buyUrl_()"), url);
  // רכישת הכרטיס השנתי פותחת חשבון להודעה על טיסה בלבד, ״שילם״, ל-12 חודשים
  order(env, { eventId: id }); const r = register(env); assert.ok(r.ok, JSON.stringify(r));
  const u = rec(env); assert.equal(u.acc, "paid"); assert.equal(!!u.noreq, true); assert.equal(u.nu, run(env, "addMonths_(" + Number(u.nu - 0) + ", 0)")); assert.ok(u.nu - env.now() > 360 * DAY && u.nu - env.now() < 372 * DAY, "12 חודשים");
});

/* ===== הזמנה אוטומטית לבעלי כרטיס ״הודעה על טיסה״ + מעקב למשרד (INVITE_MODE) ===== */
const SENDER = "הארגון הישראלי לרחפנים - ICD";
const toPilots = env => env.mails.filter(m => m.to !== orgOf(env));
const toOrg = env => env.mails.filter(m => m.to === orgOf(env));
const daily = env => JSON.parse(JSON.stringify(env.run("dailyCheck")));
const liveInv = env => { env.props.INVITE_MODE = "live"; env.props.NOTICE_MODE = "live"; return env; };

test("הזמנה אוטומטית: כבויה כברירת מחדל — בלי שאילתת Wix ובלי מיילים", () => {
  const { env } = setup(); order(env, { eventId: EV.comm });
  const st = daily(env);
  assert.deepEqual(st.autoInvite, { mode: "off" });
  assert.equal(env.mails.length, 0); assert.equal(env.wix.calls.length, 0);
});

test("הזמנה אוטומטית (live): בעל כרטיס בתוקף שעוד לא נרשם מקבל מייל אחד בשם הארגון, והמשרד מקבל דוח; ריצה שנייה לא שולחת שוב", () => {
  const { env } = setup(); liveInv(env); const o = order(env, { eventId: EV.comm });
  const st = daily(env);
  assert.equal(st.autoInvite.sent, 1, JSON.stringify(st.autoInvite));
  const p = toPilots(env); assert.equal(p.length, 1); assert.equal(p[0].to, MAIL);
  assert.equal(p[0].name, SENDER); assert.ok(p[0].replyTo !== orgOf(env), "כתובת התשובה אינה כתובת המשרד");
  assert.match(p[0].subject, /הודעה על טיסה/); assert.ok(p[0].body.includes("?app=notice"), "קישור לאפליקציה הנפרדת");
  assert.ok(!/רכש/.test(p[0].body + p[0].subject), "הנוסח נייטרלי — חלק מהכרטיסים ניתנו בקופון");
  assert.ok(!JSON.stringify(p[0]).includes(orgOf(env)), "כתובת המשרד לא במייל למטיס");
  assert.ok(env.props["AI:" + run(env, "sha256Hex_(" + JSON.stringify(o.orderNumber) + ")").slice(0, 30)], "ההזמנה סומנה");
  const r = toOrg(env); assert.equal(r.length, 1); assert.match(r[0].body, /הוזמנו היום \(1\)/);
  env.advance(DAY); const n = env.mails.length; const st2 = daily(env);
  assert.equal(st2.autoInvite.sent, 0); assert.equal(env.mails.length, n, "אין מייל נוסף — לא למטיס ולא למשרד");
});

test("הזמנה אוטומטית: מי שכבר נרשם (ההזמנה נוצלה), כרטיס שפג, וכרטיס של בקשות הטיסה — לא מוזמנים", () => {
  const { env } = setup(); order(env, { eventId: EV.comm }); assert.ok(register(env).ok); env.mails.length = 0;
  liveInv(env);
  order(env, { eventId: EV.pub, email: "old@example.com", created: iso(env.now() - 400 * DAY) });
  order(env, { eventId: EV.main, email: "req@example.com" });
  const st = daily(env);
  assert.equal(st.autoInvite.sent, 0, JSON.stringify(st.autoInvite)); assert.equal(st.autoInvite.candidates, 0);
  assert.equal(toPilots(env).length, 0);
});

test("הזמנה אוטומטית: מי שכבר רשום וקנה כרטיס חדש מקבל הודעת חידוש (פעם אחת)", () => {
  const { env } = setup(); order(env, { eventId: EV.comm }); assert.ok(register(env).ok); env.mails.length = 0; liveInv(env);
  order(env, { eventId: EV.comm, created: iso(env.now()) });
  assert.equal(daily(env).autoInvite.sent, 1);
  const p = toPilots(env); assert.equal(p.length, 1); assert.match(p[0].subject, /הכרטיס החדש התקבל/); assert.ok(!/רכש/.test(p[0].body));
  env.advance(DAY); const n = env.mails.length; assert.equal(daily(env).autoInvite.sent, 0); assert.equal(env.mails.length, n);
  // אחרי שהחידוש בוצע בפועל — אין יותר הודעות
  assert.ok(env.call({ action: "regStart", email: MAIL }).ok); assert.ok(env.call({ action: "regFinish", email: MAIL, code: codeOf(env) }).renewed);
  env.advance(DAY); const n2 = env.mails.length; assert.equal(daily(env).autoInvite.sent, 0); assert.equal(env.mails.length, n2);
});

test("הזמנה אוטומטית: כרטיס בקופון (חינם) מוזמן בנוסח שאינו ״רכשתם״", () => {
  const { env } = setup(); liveInv(env);
  order(env, { eventId: EV.pub, status: "FREE", invoice: { discount: { amount: { value: "100" }, code: "VIP" } } });
  assert.equal(daily(env).autoInvite.sent, 1);
  const p = toPilots(env); assert.equal(p.length, 1); assert.ok(!/רכש|רוכש/.test(p[0].body + p[0].subject));
  const free = order(env, { eventId: EV.pub, status: "FREE", email: "free@example.com" });   // חינם בלי קופון — לא זכאי
  env.advance(DAY); assert.equal(daily(env).autoInvite.candidates, 0, free.orderNumber);
});

test("הזמנה אוטומטית: רוכש שאינו חבר רשום לא יצליח להירשם — לא מוזמן, ומופיע בדוח למשרד פעם אחת", () => {
  const { env } = setup(); liveInv(env); order(env, { eventId: EV.comm, memberId: undefined, firstName: "דנה", lastName: "בדיקה" });
  const st = daily(env);
  assert.equal(st.autoInvite.sent, 0); assert.equal(st.autoInvite.noMember, 1); assert.equal(toPilots(env).length, 0);
  const r = toOrg(env); assert.equal(r.length, 1); assert.match(r[0].body, /אי אפשר להירשם/); assert.match(r[0].body, /דנה בדיקה/);
  env.advance(DAY); assert.equal(daily(env).autoInvite.report, false); assert.equal(toOrg(env).length, 1, "אותו דוח לא נשלח שוב ושוב");
});

test("הזמנה אוטומטית (office): למשרד בלבד סיכום של מי יוזמן — בלי מייל למטיס ובלי סימון; אותו סיכום לא חוזר", () => {
  const { env } = setup(); env.props.INVITE_MODE = "office"; env.props.NOTICE_MODE = "live"; order(env, { eventId: EV.pub });
  const st = daily(env);
  assert.equal(st.autoInvite.mode, "office"); assert.equal(st.autoInvite.sent, 0); assert.equal(toPilots(env).length, 0);
  const r = toOrg(env); assert.equal(r.length, 1); assert.match(r[0].subject, /שלב ניסיון/); assert.match(r[0].body, /יוזמנו כשתעבירו/);
  assert.ok(!Object.keys(env.props).some(k => k.startsWith("AI:")), "לא סומנה אף הזמנה");
  env.advance(DAY); const n = env.mails.length; daily(env); assert.equal(env.mails.length, n);
});

test("הזמנה אוטומטית: כשל בשליחה לא מסמן — ההזמנה נשלחת בריצה הבאה", () => {
  const { env } = setup(); liveInv(env); order(env, { eventId: EV.comm });
  env.fail.mail = true; const st = daily(env);
  assert.equal(st.autoInvite.sent, 0); assert.ok(st.autoInvite.errors >= 1);
  assert.ok(!Object.keys(env.props).some(k => k.startsWith("AI:")));
  env.fail.mail = false; env.advance(DAY); assert.equal(daily(env).autoInvite.sent, 1); assert.equal(toPilots(env).length, 1);
});

test("הזמנה אוטומטית: תקרה לריצה (AUTO_INVITE_MAX) — השאר ביום הבא; ושגיאת Wix לא עוצרת את שאר הבדיקה היומית", () => {
  const { env } = setup(); liveInv(env); run(env, "CFG.AUTO_INVITE_MAX = 2");
  for (let i = 0; i < 5; i++) order(env, { eventId: EV.comm, email: "p" + i + "@example.com" });
  assert.equal(daily(env).autoInvite.sent, 2); env.advance(DAY); assert.equal(daily(env).autoInvite.sent, 2); env.advance(DAY); assert.equal(daily(env).autoInvite.sent, 1);
  assert.equal(toPilots(env).length, 5);
  env.fail.wix = 500; env.advance(DAY); const st = daily(env);
  assert.ok(st.errors >= 1 && st.autoInvite === undefined, "השגיאה נספרה והבדיקה היומית חזרה כרגיל");
});

test("הזמנה אוטומטית: מעקב — מי שהגישה שלו הסתיימה ב-24 השעות האחרונות מופיע בדוח, ומסתיימים בחודש הקרוב", () => {
  const { env } = setup(); order(env, { eventId: EV.comm }); assert.ok(register(env).ok); env.mails.length = 0; liveInv(env);
  env.advance(DAY); setRec(env, u => { u.nu = env.now() + 10 * DAY; u.until = u.nu; });
  order(env, { eventId: EV.comm, email: "newp@example.com", created: iso(env.now()) });
  daily(env); const r = toOrg(env); assert.equal(r.length, 1); assert.match(r[0].body, /מסתיימים ב-30 הימים הקרובים/);
  env.advance(DAY); setRec(env, u => { u.nu = env.now() - 3600000; u.until = u.nu; });
  daily(env); const r2 = toOrg(env); assert.equal(r2.length, 2); assert.match(r2[1].body, /הגישה הסתיימה מאז הדוח הקודם/);
});

test("הזמנה אוטומטית: אם השירות עצמו (NOTICE_MODE) כבוי — לא שולחים הזמנות ולא שואלים את Wix", () => {
  const { env } = setup(); env.props.INVITE_MODE = "live"; order(env, { eventId: EV.comm });
  const st = daily(env); assert.deepEqual(st.autoInvite, { mode: "live", skipped: "notice_off" });
  assert.equal(env.mails.length, 0); assert.equal(env.wix.calls.length, 0);
});

test("הזמנה אוטומטית: כרטיס בקשות טיסה שפג ושטרם נוצל מונע הרשמה (ticket_expired) — לכן לא מזמינים, והמקרה בדוח למשרד", () => {
  const { env } = setup(); liveInv(env);
  order(env, { eventId: EV.main, created: iso(env.now() - 400 * DAY) }); order(env, { eventId: EV.comm });
  const st = daily(env); assert.equal(st.autoInvite.sent, 0); assert.equal(st.autoInvite.blocked, 1);
  assert.equal(toPilots(env).length, 0); assert.match(toOrg(env)[0].body, /ההרשמה תידחה/);
  assert.equal(env.call({ action: "regStart", email: MAIL }).ok, true);   // וההרשמה אכן נדחית — ההזמנה הייתה מטעה
  assert.equal(env.call({ action: "regFinish", email: MAIL, code: codeOf(env), user: "dana.pilot", pass: "dana-pass-1234" }).error, "ticket_expired");
});

test("הזמנה אוטומטית: בלי שם בהזמנה — הדוח מציג את הכתובת (לא undefined), והברכה ״שלום,״; חשבון חסום לא מקבל חידוש", () => {
  const { env } = setup(); liveInv(env); order(env, { eventId: EV.comm, firstName: "", lastName: "" });
  daily(env); assert.match(toPilots(env)[0].body, /^שלום,/); const rep = toOrg(env)[0].body;
  assert.ok(!/undefined/.test(rep)); assert.ok(rep.includes(MAIL));
  const e2 = setup().env; order(e2, { eventId: EV.comm }); assert.ok(register(e2).ok); e2.mails.length = 0; liveInv(e2);
  setRec(e2, u => { u.blocked = true; }); order(e2, { eventId: EV.comm, created: iso(e2.now()) });
  assert.equal(daily(e2).autoInvite.sent, 0); assert.equal(toPilots(e2).length, 0);
});

test("הזמנה אוטומטית: כתובת המשרד לא נחשפת למטיס גם כשכתובת התמיכה לא הוגדרה", () => {
  const { env } = setup(); liveInv(env); run(env, "CFG.SUPPORT_EMAIL = ''"); order(env, { eventId: EV.comm });
  daily(env); const p = toPilots(env)[0]; assert.ok(!p.replyTo); assert.ok(!JSON.stringify(p).includes(orgOf(env)));
});

test("הזמנה אוטומטית: ״הסתיימו״ מדווח פעם אחת בלבד, ורשימת מי שאינו יכול להירשם לא חוזרת כשחשבון מסתיים", () => {
  const { env } = setup(); order(env, { eventId: EV.comm }); assert.ok(register(env).ok); env.mails.length = 0; liveInv(env);
  order(env, { eventId: EV.comm, email: "nm@example.com", memberId: undefined });
  daily(env); assert.equal(toOrg(env).length, 1);                           // רשימת ״לא יכול להירשם״
  env.advance(DAY); setRec(env, u => { u.nu = env.now() - 3600000; u.until = u.nu; });
  daily(env); assert.equal(toOrg(env).length, 2); assert.match(toOrg(env)[1].body, /הגישה הסתיימה מאז הדוח הקודם/);
  env.advance(DAY); daily(env); assert.equal(toOrg(env).length, 2, "אותו סיום לא מדווח שוב");
  env.advance(DAY); daily(env); assert.equal(toOrg(env).length, 2, "והרשימה הקבועה לא חוזרת");
});

test("הזמנה אוטומטית: הגעה לתקרת העמודים של Wix מופיעה בדוח למשרד", () => {
  const { env } = setup(); liveInv(env); run(env, "CFG.WIX_MAX_PAGES = 1");
  for (let i = 0; i < 100; i++) order(env, { eventId: EV.comm, email: "q" + i + "@example.com" });
  const st = daily(env); assert.equal(st.autoInvite.truncated, true); assert.match(toOrg(env)[0].body, /ארוכה מהמותר/);
});

/* ===== ספירות לאפליקציית הצוות (teamStats) ===== */
test("teamStats: בלי מפתח תקף נדחה; עם מפתח — ספירות בלבד (בלי שמות ומיילים), מנהל לא נספר, חסום לא פעיל, ושמור במטמון", () => {
  const { env } = setup(); const t = env.now(), D = DAY;
  const put = (n, u) => { env.props["U:" + n] = JSON.stringify(Object.assign({ role: "pilot", email: n + "@secret-example.com", displayName: "שם-סודי-" + n, tv: 1 }, u)); };
  put("a", { until: t + 100 * D });                          // בקשות פעיל
  put("b", { noreq: true, nu: t + 10 * D, until: t + 10 * D });   // הודעה פעיל, מסתיים בקרוב
  put("c", { noreq: true, nu: t - D, until: t - D });         // הודעה שהסתיימה
  put("d", { until: t + 5 * D, nu: t + 200 * D });            // בקשות מסתיים בקרוב + הודעה פעיל
  put("e", { until: t + 100 * D, blocked: true });            // חסום: נספר, לא פעיל
  put("f", { until: t - 2 * D });                             // בקשות שהסתיים
  const call = key => env.call({ action: "teamStats", key });
  assert.equal(call(KEY).error, "unauthorized", "בלי המפתח ב-Script Properties הפעולה כבויה");
  env.props.TEAM_INVITE_KEY = "short"; assert.equal(call("short").error, "unauthorized");
  env.props.TEAM_INVITE_KEY = KEY;
  for (const k of ["", KEY + "x", KEY.slice(1), undefined]) assert.equal(call(k).error, "unauthorized");
  const r = call(KEY); assert.ok(r.ok, JSON.stringify(r));
  assert.deepEqual(plain(r.req), { total: 4, active: 2, soon: 1, ended: 1 }, "a,d,e,f (בלי הכרטיסים של הודעה בלבד ובלי המנהל)");
  assert.deepEqual(plain(r.notice), { total: 3, active: 2, soon: 1, ended: 1 }, "b,c,d");
  assert.equal(r.blocked, 1); assert.equal(r.invited, 0);
  const s = JSON.stringify(plain(r));
  assert.ok(!s.includes("secret-example") && !s.includes("שם-סודי") && !s.includes("itzik") && !s.includes(KEY), "אין בתשובה שם, מייל או מפתח");
  put("g", { until: t + 100 * D });
  assert.equal(call(KEY).req.total, 4, "הספירה נשמרת 5 דקות — פתיחה חוזרת אינה סורקת שוב");
});
