// בדיקות יחידה ל"הודעה על טיסה": בדיקת הטופס (קלט עוין), בניית הסיכום על ניתוח אמיתי (נתוני selftest), ניסוח (בלי "אושר/מותר"), HTML מוגן,
// והתאמה לשרת: מה שהלקוח שולח עובר את cleanNotice_ של Code.gs. הרצה: node --test tests/requests/notice.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { forceFlagsOn } from "../helpers/config.mjs";
import { makeEnv } from "../helpers/apps-script-env.mjs";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const JS = f => path.join(ROOT, "members-k38p/requests/js", f);
const C = require(JS("core.js")), RC = require(JS("recheck.js")), RUI = require(JS("recheckui.js")), N = require(JS("notice.js"));
const J = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const cfg = forceFlagsOn(J("members-k38p/requests/config.json")), exp = J("members-k38p/requests/selftest/expected.json");
const zones = J("members-k38p/data/zones.json"), rules09 = J("members-k38p/data/pmt-b09-rules.json"), inpa = J("members-k38p/data/inpa-zones.json"), agri = J("members-k38p/data/agri-airstrips.json");
zones.rules09 = rules09;
const snap = J("members-k38p/requests/selftest/notam-data.snap.json");
const fixture = n => { const f = k => { const p = `members-k38p/requests/selftest/${n}/${k}.json`; return J(fs.existsSync(path.join(ROOT, p)) ? p : `members-k38p/requests/selftest/${n}/near.json`); }; return { near: f("near"), far: f("far"), ext: f("ext") }; };
const meta = J("members-k38p/requests/selftest/yarkon/meta.json");
const data = Object.assign({ zones, inpa, agri, notams: snap.notams, notamFetchedIso: snap.fetched_iso }, fixture("yarkon"));
const now = new Date(exp.now), today = C.ilToday(now);
const plus = n => { const d = C.parseDate(today); const t = new Date(Date.UTC(d.y, d.m - 1, d.d + n)); return t.getUTCFullYear() + "-" + String(t.getUTCMonth() + 1).padStart(2, "0") + "-" + String(t.getUTCDate()).padStart(2, "0"); };
const raw = (o = {}) => Object.assign({ date: plus(3), from: "09:00", to: "11:30", coord: meta.lat + ", " + meta.lon, radius: "", height: "80", vlos: "yes", aircraft: [cfg.aircraft[0]], purpose: cfg.purposes[0], site: "פארק", name: "דנה", phone: "050-1234567", ack: true }, o);
const parse = (o) => N.parseForm(raw(o), { cfg, today });

/* ===== הטופס ===== */
test("טופס תקין: מחזיר form ו-inp לניתוח (רדיוס ברירת מחדל 100, בלי פרטי מבקש/אנשי קשר)", () => {
  const r = parse(); assert.ok(r.ok, JSON.stringify(r));
  assert.equal(r.form.radius, 100); assert.equal(r.form.vlos, true); assert.equal(r.form.lat, +meta.lat.toFixed(6));
  assert.equal(r.inp.dateFrom, r.inp.dateTo); assert.deepEqual(r.inp.contacts, []); assert.equal(r.inp.requesterName, ""); assert.equal(r.inp.radius, 100); assert.equal(r.inp.heightM, 80);
  assert.equal(parse({ vlos: "no" }).form.vlos, false);
});
test("טופס: כל שדה חובה נבדק (תאריך, שעות, נקודה, רדיוס, גובה, כלי טיס, מהות, קשר עין, אישור האחריות)", () => {
  const fields = o => (parse(o).errors || []).map(e => e.field);
  assert.ok(fields({ date: "" }).includes("date")); assert.ok(fields({ date: plus(-1) }).includes("date")); assert.ok(fields({ date: "2026-02-30" }).includes("date")); assert.ok(fields({ date: plus(400) }).includes("date"));
  assert.ok(!fields({ date: today }).includes("date"), "היום מותר");
  assert.ok(fields({ from: "" }).includes("from")); assert.ok(fields({ to: "" }).includes("to")); assert.ok(fields({ from: "11:00", to: "10:00" }).includes("to")); assert.ok(fields({ from: "10:00", to: "10:00" }).includes("to")); assert.ok(fields({ to: "25:00" }).includes("to"));
  assert.ok(fields({ coord: "" }).includes("coord")); assert.ok(fields({ coord: "abc" }).includes("coord")); assert.ok(fields({ coord: "10, 10" }).includes("coord"), "מחוץ לישראל");
  assert.ok(fields({ radius: "5" }).includes("radius")); assert.ok(fields({ radius: "99999" }).includes("radius")); assert.ok(fields({ radius: "x" }).includes("radius"));
  assert.ok(fields({ height: "" }).includes("height")); assert.ok(fields({ height: "0" }).includes("height")); assert.ok(fields({ height: "500" }).includes("height")); assert.ok(!fields({ height: "400" }).includes("height"));
  assert.ok(fields({ aircraft: [] }).includes("aircraft")); assert.ok(fields({ purpose: "  " }).includes("purpose")); assert.ok(fields({ vlos: "" }).includes("vlos")); assert.ok(fields({ ack: false }).includes("ack")); assert.ok(fields({ ack: "true" }).includes("ack"), "רק true בוליאני");
  assert.ok(fields({ phone: "12" }).includes("phone")); assert.ok(!fields({ phone: "" }).includes("phone"), "טלפון אופציונלי");
  assert.equal(N.parseForm(null, { cfg, today }).ok, false); assert.equal(N.parseForm("x", { cfg, today }).ok, false);
});
test("טופס: טקסט עוין מנוקה (בקרה/כיווניות נסתרים/אורך)", () => {
  const r = parse({ site: "א\u202eב\u0000ג\n\nד", purpose: "ב".repeat(900), name: "x".repeat(200), aircraft: ["<b>" + "ז".repeat(300)] });
  assert.ok(r.ok); assert.ok(!/[\u0000-\u001f\u202e]/.test(r.form.site)); assert.equal(r.form.purpose.length, N.LIMITS.purpose); assert.equal(r.form.name.length, N.LIMITS.name); assert.ok(r.form.aircraft[0].length <= N.LIMITS.aircraft);
});
test("טופס: קואורדינטות בכמה פורמטים (עשרוני, היפוך קו אורך/רוחב, קישור מפות)", () => {
  assert.ok(parse({ coord: "32.0853 34.7818" }).ok); assert.ok(parse({ coord: "32.0853,34.7818" }).ok);
  const r = parse({ coord: "34.7818, 32.0853" }); assert.ok(r.ok && Math.abs(r.form.lat - 32.0853) < 1e-6, "היפוך אוטומטי בתוך ישראל");
});

/* ===== הסיכום על ניתוח אמיתי ===== */
const run = (o = {}) => {
  const p = parse(Object.assign({ radius: "200" }, o)); assert.ok(p.ok, JSON.stringify(p));
  const res = C.analyze(p.inp, data, cfg, now), s = RC.snapshotOf(res, data, cfg, now), model = RUI.findingsModel(s);
  const sum = N.buildSummary({ form: p.form, model, advisories: [], cfg, now, notamFetchedIso: data.notamFetchedIso, edition: data.zones.edition });
  return { p, res, model, sum };
};
test("סיכום: פרטי הטיסה, מה נבדק ומתי (כולל מועד משיכת הנוטמים), ממצאים — ומשפט האחריות בסוף הטקסט", () => {
  const { sum } = run(); const heads = sum.sections.map(x => x.h);
  assert.deepEqual(heads.slice(0, 3), ["פרטי הטיסה", "מה נבדק", "ממצאי הבדיקה"]);
  const txt = sum.text; assert.match(txt, /תאריך: \d{2}\.\d{2}\.\d{4} \(.+\) · משעה 09:00 עד 11:30 \(שעון מקומי\)/); assert.match(txt, /קו רוחב \d+\.\d{5} · קו אורך \d+\.\d{5}/); assert.match(txt, /רדיוס 200 מ׳/); assert.match(txt, /גובה טיסה: 80 מ׳/);
  assert.match(txt, /הבדיקה בוצעה ב-\d{2}\.\d{2}\.\d{4} בשעה \d{2}:\d{2} \(שעון ישראל\)/); assert.match(txt, /נוטמים — נמשכו ב-\d{2}\.\d{2}\.\d{4} בשעה \d{2}:\d{2}/);
  assert.ok(txt.trimEnd().endsWith(N.RESP)); assert.equal(N.RESP, "ביצוע הטיסה באחריות המטיס בלבד, ויש לפעול בהתאם לתקנות הטיס.");
  assert.ok(sum.checked && sum.notams);
});
test("סיכום: ניסוח — בלי ״אושר / מותר / אין איסור״; ״לא נמצאו״ מציין מה נבדק", () => {
  for (const o of [{}, { coord: "32.3, 34.9" }]) { const { sum } = run(o); assert.ok(!/אושר|מאושר|מותר|אין איסור|ניתן לטוס|בטוח לטוס/.test(sum.text), sum.text); }
});
test("סיכום: ממצא (נוטם/אזור/מכשול/גבול) ← ״חובה לנקוט זהירות משנה״ עם הסיבות; בלי ממצאים ← בלי רצועה", () => {
  let withCaution = 0, without = 0;
  for (const name of ["yarkon", "golan", "hula", "metula", "nitzana"].filter(n => fs.existsSync(path.join(ROOT, "members-k38p/requests/selftest/" + n + "/meta.json")))) {
    const m = J(`members-k38p/requests/selftest/${name}/meta.json`), d = Object.assign({ zones, inpa, agri, notams: snap.notams, notamFetchedIso: snap.fetched_iso }, fixture(name));
    for (const R of [100, 1500]) {
      const p = N.parseForm(raw({ coord: m.lat + ", " + m.lon, radius: String(R) }), { cfg, today }); if (!p.ok) continue;
      const res = C.analyze(p.inp, d, cfg, now), model = RUI.findingsModel(RC.snapshotOf(res, d, cfg, now));
      const sum = N.buildSummary({ form: p.form, model, advisories: [], cfg, now, notamFetchedIso: d.notamFetchedIso, edition: d.zones.edition });
      const n = model.counts, any = n.notams > 0 || n.zones > 0 || model.other.rows.length > 0 || model.items.rows.some(r => r.note === "בתוך הסגירה");
      assert.equal(sum.caution.length > 0, any, name + " " + R);
      assert.equal(sum.text.startsWith(N.CAUTION), sum.caution.length > 0);
      sum.caution.length ? withCaution++ : without++;
    }
  }
  assert.ok(withCaution > 0 && without >= 0, "נבדקו מקרים עם ממצאים");
});
test("סיכום: מקום בלי ממצאים בטווח — כל הקבוצות ״לא נמצאו״, בלי רצועת זהירות, עם משפט האחריות", () => {
  const { sum, model } = run({ coord: "31.0, 35.3", radius: "100" });
  assert.deepEqual(model.counts, { notams: 0, zones: 0, items: 0 }); assert.equal(sum.caution.length, 0); assert.ok(!sum.text.includes(N.CAUTION));
  assert.match(sum.text, /לא נמצאו נוטמים של סגירה בטווח הבדיקה/); assert.match(sum.text, /לא נמצאו אזורי איסור או הגבלה בטווח הבדיקה/);
  assert.ok(sum.text.trimEnd().endsWith(N.RESP)); assert.ok(!/ntCaution/.test(N.toHtml(sum)));
});
test("סיכום: הודעות ותזכורות (advisory) נכנסות; level=notice מוסיף סיבה ל״זהירות משנה״", () => {
  const p = parse(); const res = C.analyze(p.inp, data, cfg, now), model = RUI.findingsModel(RC.snapshotOf(res, data, cfg, now));
  const adv = [{ id: "a", level: "info", title: "גובה", short: "תקרה 150 רגל" }, { id: "b", level: "notice", title: "מרחב אווירי", short: "בתוך CTR" }];
  const sum = N.buildSummary({ form: p.form, model, advisories: adv, cfg, now });
  assert.ok(sum.sections.some(x => x.h === "הודעות ותזכורות")); assert.ok(sum.caution.some(t => /מרחב אווירי/.test(t)));
  assert.ok(sum.text.startsWith(N.CAUTION));
});
test("סיכום: בלי תוצאות (model חסר) — מסומן ״לא זמינות״ ולא מציג ״לא נמצא״", () => {
  const p = parse(); const sum = N.buildSummary({ form: p.form, model: null, advisories: [], cfg, now });
  assert.match(sum.text, /תוצאות הבדיקה לא זמינות/); assert.ok(!/לא נמצאו/.test(sum.text));
});
test("HTML: כל ערך עובר esc, והרצועה מופיעה רק כשיש סיבות", () => {
  const evil = '<img src=x onerror=alert(1)>';
  const html = N.toHtml({ sections: [{ h: evil, lines: [{ k: "warn", t: evil }] }], caution: [evil] });
  assert.ok(!html.includes("<img") && html.includes("&lt;img")); assert.match(html, /ntCaution/); assert.ok(html.includes(N.RESP));
  assert.ok(!/ntCaution/.test(N.toHtml({ sections: [], caution: [] })));
  assert.equal(N.toHtml(null), ""); assert.equal(N.toHtml("x"), "");
});

/* ===== חוזה מול השרת ===== */
test("חוזה: payload של הלקוח עובר את cleanNotice_ של השרת, והתקרות זהות", () => {
  const { p, sum } = run(); const env = makeEnv();
  const pl = N.payload(p.form, sum); assert.deepEqual(Object.keys(pl), ["notice", "summary"]);
  env.advance(0);
  const date = pl.notice.date; pl.notice.date = new Date(env.now() + 2 * 86400000).toISOString().slice(0, 10);   // השרת בודק מול השעון שלו
  const out = vm.runInContext("cleanNotice_(" + JSON.stringify(pl) + ")", env.sandbox);
  assert.ok(out, "השרת קיבל"); assert.equal(out.sections.length, pl.summary.sections.length); assert.equal(out.caution.length, pl.summary.caution.length); assert.equal(out.aircraft[0], pl.notice.aircraft[0]);
  assert.ok(date);
  const bad = JSON.parse(JSON.stringify(pl)); bad.notice.to = bad.notice.from;
  assert.equal(vm.runInContext("cleanNotice_(" + JSON.stringify(bad) + ")", env.sandbox), null);
});
test("חוזה: payload חותך סעיפים/שורות/טקסט לתקרות", () => {
  const big = { sections: Array.from({ length: 20 }, (_, i) => ({ h: "ח".repeat(200), lines: Array.from({ length: 50 }, () => ({ k: "x", t: "ט".repeat(900) })) })), caution: Array.from({ length: 20 }, () => "ס".repeat(500)), checked: "ת".repeat(90), notams: "" };
  const pl = N.payload(parse().form, big).summary;
  assert.equal(pl.sections.length, N.LIMITS.sections); assert.equal(pl.sections[0].lines.length, N.LIMITS.lines); assert.ok(pl.sections[0].lines[0].t.length <= N.LIMITS.text); assert.equal(pl.sections[0].lines[0].k, "info");
  assert.equal(pl.caution.length, N.LIMITS.caution); assert.ok(pl.caution[0].length <= N.LIMITS.cautionText); assert.ok(pl.sections[0].h.length <= N.LIMITS.head);
});
test("enabled: מפתח חסר = פעיל, false = כבוי", () => { assert.equal(N.enabled({}), true); assert.equal(N.enabled(null), true); assert.equal(N.enabled({ features: { notice: false } }), false); assert.equal(N.enabled({ features: { notice: true } }), true); });

/* ===== חיבורים בדף ===== */
test("wiring: index.html טוען notice.js ו-noticeui.js (?v=1) אחרי core/recheck ולפני ui.js; ui.js מחבר את החלון (hook) לניתוח ולהודעות; config.json features.notice בוליאני; הכפתור והכיסוי ב-auth.js", () => {
  const html = fs.readFileSync(path.join(ROOT, "members-k38p/requests/index.html"), "utf8"), srcs = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map(m => m[1]), at = n => srcs.findIndex(s => s.startsWith("js/" + n + ".js"));
  assert.ok(srcs.includes("js/notice.js?v=1") && srcs.includes("js/noticeui.js?v=3"), "תגי הסקריפט");
  assert.ok(at("core") < at("notice") && at("recheck") < at("notice") && at("recheckui") < at("noticeui") && at("notice") < at("noticeui") && at("noticeui") < at("ui"), "סדר הטעינה");
  const ui = fs.readFileSync(JS("ui.js"), "utf8");
  assert.ok(/window\.ReqNoticeUI\.hook\(\{ analyze: recheckAnalyze, advise: noticeAdvise, busy: myreqBusy \}\)/.test(ui), "hook ב-ui.js");
  assert.ok(/function noticeAdvise\(res\)/.test(ui));
  assert.equal(typeof J("members-k38p/requests/config.json").features.notice, "boolean");
  const auth = fs.readFileSync(JS("auth.js"), "utf8");
  assert.ok(/const noticeOn = \(\) => !!\(A\.access && A\.access\.notice && A\.hasFeature\("notice"\)\);/.test(auth), "הכפתור רק כשהשירות פעיל בחשבון ובשרת");
  assert.ok(/noticeBtn\(\) \+ myReqBtn\(\) \+ withHelp\('<button type="button" id="ubPass">/.test(auth), "הכפתור בשורת המשתמש");
  assert.ok(/if \(!reqGate\(\)\) hideCover\(\); renderBar\(\);/.test(auth), "כיסוי לחשבון בלי בקשות טיסה");
  for (const k of ["service_off", "no_requests_access", "notice_off", "no_notice_access", "no_email", "bad_notice", "need_date", "trial_needs_date"]) assert.ok(new RegExp("\\b" + k + ":").test(auth), "הודעת שגיאה " + k);
  const orgAddr = vm.runInContext("orgAddr_()", makeEnv().sandbox);   // כתובת המשרד כפי שהשרת מחזיק (לא נכתבת כאן)
  assert.ok(orgAddr && !(fs.readFileSync(JS("noticeui.js"), "utf8") + fs.readFileSync(JS("notice.js"), "utf8") + auth + html).includes(orgAddr), "כתובת המשרד לא בקוד הלקוח");
});

/* ===== מפה, כלי טיס ומהות הטיסה בטופס (noticeui.js) ===== */
const NUI = require(JS("noticeui.js"));
test("noticeui: הטופס כולל מפה, שדה קואורדינטות, הוספת כלי טיס, ושדה מהות מרובה שורות עם הצעות מהתצורה", () => {
  const h = NUI.formHtml(cfg);
  for (const id of ["ntMap", "ntLocate", "ntBaseSat", "ntBaseOsm", "ntMapMsg", "ntCoord", "ntRadius", "ntAcList", "ntAcNew", "ntAcAdd", "ntChips", "ntPurpose"]) assert.ok(h.includes('id="' + id + '"'), id);
  assert.ok(h.indexOf('id="ntMap"') < h.indexOf('id="ntCoord"'), "המפה מעל שדה הקואורדינטות");
  assert.ok(/<textarea id="ntPurpose"[^>]*maxlength="200"/.test(h) && !/list="ntPurposes"/.test(h), "מהות: textarea עד 200 תווים, בלי datalist");
  cfg.aircraft.forEach((a, i) => assert.ok(h.includes('name="ntAc" value="' + a + '"' + (i === 0 ? " checked" : "") + ">"), "כלי טיס מהתצורה: " + a));
  assert.equal((h.match(/class="ntChip"/g) || []).length, cfg.purposes.length, "הצעה לכל מהות בתצורה");
  assert.ok(!h.includes('data-my="1"'), "בלי window/localStorage אין כלי טיס אישיים");
});
test("noticeui: ערכים מהתצורה נכנסים ל-HTML רק דרך esc (שם כלי טיס והצעת מהות עם תווי HTML)", () => {
  const h = NUI.formHtml(Object.assign({}, cfg, { aircraft: ['<img src=x onerror=alert(1)>'], purposes: ['"><script>x</script>'] }));
  assert.ok(!/<img src=x|<script>x/.test(h) && h.includes("&lt;img src=x onerror=alert(1)&gt;") && h.includes("&quot;&gt;&lt;script&gt;"), "מוצפן");
});
test("noticeui: מגבלות — עד 6 כלי טיס (כמו השרת), Enter בשדה ההוספה לא שולח, ואין \\uXXXX בקוד", () => {
  const src = fs.readFileSync(JS("noticeui.js"), "utf8"), gs = fs.readFileSync(path.join(ROOT, "apps-script/Code.gs"), "utf8");
  assert.ok(/const AC_MAX = 6\b/.test(src) && /\.slice\(0, 6\)\.map\(function \(x\) \{ return noticeStr_\(x, 80\); \}\)/.test(gs), "AC_MAX זהה לחיתוך בשרת (Code.gs flightNotice)");
  assert.ok(/ev\.key === "Enter"\) \{ ev\.preventDefault\(\); acAdd\(\);/.test(src), "Enter מוסיף כלי טיס ואינו שולח");
  assert.ok(/raw\.aircraft\.length > AC_MAX/.test(src), "יותר מ-6 מסומנים — שגיאה ולא חיתוך שקט");
  assert.ok(!/\\u[0-9a-fA-F]{4}/.test(src), "אין \\uXXXX בקובץ");
  assert.equal(N.LIMITS.aircraft, 80); assert.equal(N.LIMITS.purpose, 200);
});
test("noticeui: המפה לא נהרסת באירוע ההתחברות (האפליקציה מציגה את הטופס לפניו) — רק ביציאה; כלי הטיס נשמרים במפתח מגובב; שגיאות מחופשות בתוך הטופס", () => {
  const src = fs.readFileSync(JS("noticeui.js"), "utf8");
  assert.ok(/function resetState\(\) \{[^}]*\}/.test(src) && !/function resetState\(\) \{[^}]*mapDestroy/.test(src), "resetState בלי הרס המפה");
  assert.ok(/function reset\(\) \{ resetState\(\); mapDestroy\(\); \}/.test(src), "reset (יציאה) הורס את המפה");
  assert.ok(/addEventListener\("req-logout", reset\)/.test(src) && /addEventListener\("req-auth", resetState\)/.test(src), "req-logout מאפס ומוחק; req-auth רק מאפס מצב");
  assert.ok(/C\.userKey\("ReqNoticeAc"/.test(src) && !/"ReqNoticeAc:" \+/.test(src), "מפתח האחסון מגובב לפי המשתמש (אותה מוסכמה כמו שאר האחסון)");
  assert.equal(C.userKey("ReqNoticeAc", ""), "", "בלי משתמש אין מפתח");
  const k = C.userKey("ReqNoticeAc", "dana.pilot"); assert.ok(/^ReqNoticeAc:[0-9a-f]{16}$/.test(k) && !k.includes("dana"), k);
  assert.ok(/typeof x !== "string"/.test(src) && /if \(!k \|\| typeof localStorage === "undefined"\) return \[\]/.test(src), "אחסון פגום/זר נסנן, ובלי מפתח לא קוראים ולא כותבים");
  assert.ok(/errEl = f =>/.test(src) && !/\$\("e_"/.test(src), "שדות השגיאה e_* נשלפים מתוך טופס ההודעה בלבד (אותם מזהים קיימים בטופס בקשת הטיסה)");
  assert.ok(/N\.clean\(c\.value, 120\)/.test(src), "המפה מנתחת את אותו טקסט ש-parseForm מנתח");
});
test("שם השולח במיילים: Code.gs ותצוגת חלון השליחה (ui.js) זהים, ושם הגורם המבקש בטופס (org_defaults) לא השתנה", () => {
  const gs = fs.readFileSync(path.join(ROOT, "apps-script/Code.gs"), "utf8"), ui = fs.readFileSync(JS("ui.js"), "utf8"), auth = fs.readFileSync(JS("auth.js"), "utf8");
  const m = /SENDER_NAME: '([^']+)'/.exec(gs); assert.ok(m, "SENDER_NAME ב-Code.gs");
  assert.equal(m[1], "הארגון הישראלי לרחפנים - ICD");
  assert.ok(ui.includes('const ORG_NAME = () => "' + m[1] + '";'), "ui.js: אותו שם בתצוגה המקדימה");
  assert.ok(ui.includes("(שם השולח ״" + m[1] + "״)") && (auth.match(new RegExp("שם השולח ״" + m[1] + "״", "g")) || []).length === 4, "טקסטי העזרה");
  assert.ok(!ui.includes("לרב להב״)") && !auth.includes("שם השולח ״הארגון הישראלי לרב להב"), "אין שם שולח ישן בטקסטי העזרה");
  assert.equal(J("members-k38p/requests/config.json").org_defaults.name, "הארגון הישראלי לרב להב", "הגורם המבקש בטופס — כמו שהיה");
});
