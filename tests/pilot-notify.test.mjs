// בדיקות שרת: הכרטיסים של המפעיל האווירי (שלושה אירועים ב-Wix), וואטסאפ למטיס (תבניות, מצבים, ביטול), והודעת "הרישום הסתיים".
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

/* ===== שלושת הכרטיסים ===== */
test("הרשמה עם כרטיס מפעיל אווירי (מוסדות ציבוריים / מטיס מסחרי): שאילתת Wix אחת לכל האירועים, החשבון נפתח, והכרטיס האחרון נשמר", () => {
  for (const ev of [EV.pub, EV.comm]) {
    const { env } = setup(); const o = order(env, { eventId: ev });
    const r = register(env); assert.ok(r.ok && r.token, JSON.stringify(r));
    const start = env.wix.calls[0].search;
    assert.equal(env.wix.calls.length, 2, "regStart ו-regFinish: שאילתה אחת כל אחת, לא אחת לכל כרטיס");
    for (const id of Object.values(EV)) assert.ok(start.includes("eventId=" + id), "האירוע " + id + " בשאילתה");
    assert.equal(rec(env).ev, ev); assert.deepEqual(Array.from(rec(env).orders), [o.orderNumber]);
  }
});

test("כרטיס באירוע שאינו ברשימה לא פותח חשבון", () => {
  const { env } = setup(); order(env, { eventId: "00000000-0000-0000-0000-000000000000" });
  assert.ok(env.call({ action: "regStart", email: MAIL }).ok);
  assert.ok(!/קוד הרשמה/.test(env.mails[env.mails.length - 1].subject), "לא נשלח קוד");
});

test("תוקף לפי אירוע: ברירת מחדל 12 חודשים, ואפשר לקבוע אחרת לכרטיס מסוים", () => {
  const { env } = setup(); const vmSet = (k, v) => run(env, "CFG." + k + " = " + JSON.stringify(v));
  vmSet("VALID_MONTHS_BY_EVENT", { [EV.comm]: 6 });
  const o = order(env, { eventId: EV.comm }); const r = register(env);
  const e = new Date(Date.parse(o.created)); e.setUTCMonth(e.getUTCMonth() + 6);
  assert.equal(r.until, e.getTime());
});

test("כתובת החידוש לפי הכרטיס האחרון: כרטיס מפעיל → הדף שלו; כרטיס ראשי → ברירת המחדל; מוחזרת בכניסה אחרי הסיום", () => {
  for (const [ev, want] of [[EV.pub, "krtys-mywhd-lmtys-mshry-1"], [EV.comm, "krtys-mywhd-lmtys-hhwbb-1"], [EV.main, "bqst-yswry-tysh"]]) {
    const { env } = setup(); order(env, { eventId: ev }); assert.ok(register(env).ok);
    setRec(env, u => { u.until = env.now() - DAY; });
    const l = env.call({ action: "login", user: "dana.pilot", pass: "dana-pass-1234" });
    assert.equal(l.error, "sub_expired"); assert.ok(l.renewUrl.endsWith("/" + want), l.renewUrl);
  }
});

test("בדיקה יומית: ביטול הזמנה בכרטיס מפעיל חוסם את החשבון (הבדיקה מחפשת בכל הכרטיסים)", () => {
  const { env } = setup(); const o = order(env, { eventId: EV.pub }); assert.ok(register(env).ok);
  assert.equal(env.run("dailyCheck").blocked, 0);
  o.status = "CANCELED"; assert.equal(env.run("dailyCheck").blocked, 1);
  assert.equal(rec(env).blockedWhy, "order_CANCELED");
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
function pilotWithPhone(env) { order(env, { tickets: ticketWithPhone("050-1234567") }); const r = register(env); assert.ok(r.ok); return r; }
const soon = (env, days) => setRec(env, u => { u.until = env.now() + days * DAY; u.reminded = {}; });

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
  assert.equal(p.length, 4); assert.equal(p[0], "דנה"); assert.equal(p[2], "2"); assert.ok(p[3].endsWith("/bqst-yswry-tysh"));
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
  const { env } = setup(); waOn(env); order(env, { tickets: ticketWithPhone("050-1234567") });
  const mailsBefore = env.mails.length, r = register(env); assert.ok(r.ok);
  const regMails = env.mails.length - mailsBefore; assert.equal(regMails, 1, "במייל רק קוד ההרשמה — בלי מייל ברוכים-הבאים נוסף");
  assert.equal(env.wa.calls.length, 1); const b = env.wa.calls[0].body;
  assert.equal(b.template.name, "icd_pilot_welcome"); assert.equal(b.to, "972501234567");
  const p = b.template.components[0].parameters.map(x => x.text); assert.equal(p[0], "דנה"); assert.match(p[1], /^\d{2}\.\d{2}\.\d{4}$/); assert.ok(p[2].startsWith("https://"));
  order(env, { created: iso(env.now()) }); assert.ok(env.call({ action: "regStart", email: MAIL }).ok);
  assert.ok(env.call({ action: "regFinish", email: MAIL, code: codeOf(env) }).renewed); assert.equal(env.wa.calls.length, 2, "גם חידוש");
  const e2 = setup().env; waOn(e2); e2.wa.code = 500; order(e2, { tickets: ticketWithPhone("050-1234567") }); assert.ok(register(e2).ok, "כשל וואטסאפ לא מכשיל הרשמה");
  const e3 = setup().env; order(e3, { tickets: ticketWithPhone("050-1234567") }); assert.ok(register(e3).ok); assert.equal(e3.wa.calls.length, 0);
});

/* ===== הודעת "הרישום הסתיים" ===== */
test("הרישום הסתיים: מייל אחד (עם כפתור וקישור החידוש של הכרטיס, ושלבי החידוש המדויקים), פעם אחת בלבד; וואטסאפ בתבנית ended", () => {
  const { env } = setup(); order(env, { eventId: EV.pub, tickets: ticketWithPhone("050-1234567") }); assert.ok(register(env).ok); waOn(env); env.wa.calls.length = 0;
  setRec(env, u => { u.until = env.now() - DAY; u.reminded = { d30: 1, d3: 1 }; });
  const before = env.mails.length, st = env.run("dailyCheck"); assert.equal(st.reminded, 1);
  assert.equal(env.mails.length, before + 1); const m = env.mails[env.mails.length - 1];
  assert.equal(m.to, MAIL); assert.match(m.subject, /הסתיימה/); assert.match(m.body, /dana\.pilot/);
  assert.match(m.body, /הרשמה \/ חידוש מנוי/); assert.match(m.body, /נספרת מיום הרכישה/);
  assert.ok(m.body.includes("krtys-mywhd-lmtys-mshry-1") && m.htmlBody.includes('href="https://www.icd.org.il/events-1/krtys-mywhd-lmtys-mshry-1"'));
  assert.ok(!/אושר|מותר|אין איסור/.test(m.body), "בלי ניסוח של אישור");
  assert.equal(env.wa.calls.length, 1); assert.equal(env.wa.calls[0].body.template.name, "icd_pilot_ended");
  assert.equal(env.wa.calls[0].body.template.components[0].parameters.length, 3);
  assert.equal(env.run("dailyCheck").reminded, 0); assert.equal(env.mails.length, before + 1, "לא שוב");
  assert.equal(env.wa.calls.length, 1);
});

test("הרישום הסתיים: לא נשלח למי שהסתיים מזמן, לחשבון חסום, או למי שחידש — וחידוש פותח שוב את האפשרות לסיום הבא", () => {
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
