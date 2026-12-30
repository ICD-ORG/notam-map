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
  assert.equal(row.requests, true); assert.equal(row.reqOff, false); assert.equal(row.noticeOff, true);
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
  const before = e2.env.mails.length, st = e2.env.run("dailyCheck"); assert.equal(st.reminded, 1);
  const m = e2.env.mails[e2.env.mails.length - 1]; assert.equal(e2.env.mails.length, before + 1); assert.equal(m.to, "two@example.com");
  assert.match(m.subject, /הודעה על טיסה/); assert.match(m.body, /הסתיימה/); assert.match(m.body, /הרשמה \/ חידוש מנוי/);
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
  const { env } = setup(); waOn(env); order(env, { eventId: EV.pub, tickets: ticketWithPhone("050-1234567") });
  const mailsBefore = env.mails.length, r = register(env); assert.ok(r.ok);
  assert.equal(env.mails.length - mailsBefore, 1, "במייל רק קוד ההרשמה — בלי מייל ברוכים-הבאים נוסף");
  assert.equal(env.wa.calls.length, 1); const b = env.wa.calls[0].body;
  assert.equal(b.template.name, "icd_pilot_welcome"); assert.equal(b.to, "972501234567");
  const p = b.template.components[0].parameters.map(x => x.text);
  assert.equal(p.length, 4); assert.equal(p[0], "דנה"); assert.equal(p[1], "אפליקציית ״הודעה על טיסה״"); assert.match(p[2], /^\d{2}\.\d{2}\.\d{4}$/); assert.ok(p[3].startsWith("https://"));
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
