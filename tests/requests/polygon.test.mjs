/* פוליגון (עד 5 פינות) ומחיקת קטעים (״✂ מחק קטע״) — ליבה (אימות, מרחקים, שאילתות, טבעות), טופס, KML, מייל, שמירה ובדיקה חוזרת.
   כללי המוצר: אין טיסה בקטע שנמחק ולכן הוא אינו נסגר; הפריטים שבקרבתו נמדדים ממה שנשאר (כמו כל דבר סמוך); בטופס — הפוליגון כפי שצויר ושורה אחת פשוטה, בכביש — המקטעים והשורה ״בין Pi ל-Pj אין טיסה״.
   המעגל נשמר בייט-בבייט (golden.test.mjs). */
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
import { forceFlagsOn } from "../helpers/config.mjs";
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const REQ = "members-k38p/requests/";
const C = require(path.join(ROOT, REQ, "js/core.js")), O = require(path.join(ROOT, REQ, "js/output.js")), RC = require(path.join(ROOT, REQ, "js/recheck.js")), D = require(path.join(ROOT, REQ, "js/docx.js")), PP = require(path.join(ROOT, REQ, "js/parties.js")), JSZip = require(path.join(ROOT, REQ, "vendor/jszip.min.js"));
const J = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const cfg = forceFlagsOn(J(REQ + "config.json")), exp = J(REQ + "selftest/expected.json");
const zones = J("members-k38p/data/zones.json"); zones.rules09 = J("members-k38p/data/pmt-b09-rules.json");
const inpa = J("members-k38p/data/inpa-zones.json"), agri = J("members-k38p/data/agri-airstrips.json"), snap = J(REQ + "selftest/notam-data.snap.json");
const fixture = n => ({ near: J(`${REQ}selftest/${n}/near.json`), far: J(`${REQ}selftest/${n}/far.json`), ext: J(`${REQ}selftest/${n}/ext.json`), reverse: J(`${REQ}selftest/${n}/reverse.json`) });
const data = Object.assign({ zones, inpa, agri, notams: snap.notams, notamFetchedIso: snap.fetched_iso }, fixture("yarkon"));
const base = Object.assign({}, exp.input, { purpose: cfg.purposes[0], aircraft: [cfg.aircraft[0]], vlos: true, siteName: "בדיקה", requesterName: "בודק", requesterPhone: "050-0000000", requesterOrg: "חברת הבדיקה בע״מ", contacts: [] });
const now = new Date(exp.now);
const P0 = new C.Proj(32.1, 34.81), ll = (x, y) => P0.ll(x, y).map(v => Math.round(v * 1e6) / 1e6);
const sq = (h, cx = 0, cy = 0) => [ll(cx - h, cy - h), ll(cx + h, cy - h), ll(cx + h, cy + h), ll(cx - h, cy + h)];
const polyArea = (over) => Object.assign({ kind: "poly", pts: sq(500), cuts: [sq(150)], halfWidth: 100 }, over || {});
const errs = a => C.validateArea({ area: a }, cfg), has = (a, field) => errs(a).some(e => e.field === field);
const mkInp = a => { const an = C.areaInfo(a).anchor, inp = Object.assign({}, base, { area: a, lat: an[0], lon: an[1] }); delete inp.radius; return inp; };
const analyze = (a, d) => C.analyze(mkInp(a), d || data, cfg, now);
const road = (km, W = 60, starts) => { const pts = []; for (let k = 0; k <= km; k += 2) pts.push(ll(k * 1000, 0)); const a = { kind: "route", pts, halfWidth: W }; if (starts) a.starts = starts; return a; };

test("פוליגון: אימות — 3 עד 5 פינות, בתחום, מרווח בטווח, עד 5 מחיקות של 3 עד 5 פינות בתוך הפוליגון, בלי חפיפה או חיתוך עצמי", () => {
  assert.deepEqual(errs(polyArea()), [], "פוליגון של 1 קמ״ר עם מחיקה — תקין");
  assert.deepEqual(errs(polyArea({ cuts: [] })), []); assert.deepEqual(errs({ kind: "poly", pts: sq(500), halfWidth: 100 }), [], "בלי cuts בכלל — תקין");
  const lim = C.polyLim(cfg); assert.deepEqual([lim.maxPts, lim.maxCuts, lim.maxCutPts, lim.maxSpan], [5, 5, 5, 5000]);
  assert.ok(has(polyArea({ pts: sq(500).slice(0, 2) }), "route"), "פחות משלוש פינות");
  const six = [ll(0, 0), ll(400, -100), ll(800, 0), ll(800, 800), ll(400, 900), ll(0, 800)]; assert.ok(has(polyArea({ pts: six, cuts: [] }), "route"), "שש פינות — נדחה"); assert.match(errs(polyArea({ pts: six, cuts: [] }))[0].msg, /5/);
  assert.deepEqual(errs(polyArea({ pts: six.slice(0, 5), cuts: [] })), [], "חמש פינות — תקין");
  const bow = [ll(0, 0), ll(800, 800), ll(800, 0), ll(0, 800)]; assert.ok(has(polyArea({ pts: bow, cuts: [] }), "route"), "פוליגון שחותך את עצמו");
  assert.ok(has(polyArea({ pts: sq(3000) , cuts: []}), "route"), "רוחב מעל 5 ק״מ");
  assert.ok(has(polyArea({ cuts: [sq(150, 2000, 0)] }), "route"), "מחיקה מחוץ לפוליגון");
  assert.ok(has(polyArea({ cuts: [sq(150), sq(80)] }), "route"), "שתי מחיקות שחופפות");
  assert.deepEqual(errs(polyArea({ cuts: [sq(60, -300, -300), sq(60, 300, 300), sq(60, -300, 300), sq(60, 300, -300), sq(40, 0, 0)] })), [], "חמש מחיקות — תקין");
  assert.ok(has(polyArea({ cuts: [sq(40, -300, -300), sq(40, 300, 300), sq(40, -300, 300), sq(40, 300, -300), sq(40, 0, 0), sq(20, 0, 400)] }), "route"), "שש מחיקות");
  assert.ok(has(polyArea({ cuts: [[ll(0, 0), ll(100, 0), ll(100, 100), ll(0, 100), ll(-50, 50), ll(-60, 20)]] }), "route"), "מחיקה של שש פינות");
  assert.ok(has(polyArea({ cuts: [[ll(0, 0), ll(100, 100)]] }), "route"), "מחיקה של שתי פינות");
  assert.ok(has(polyArea({ cuts: [[ll(0, 0), ll(100, 100), ll(100, 0), ll(0, 100)]] }), "route"), "מחיקה שחותכת את עצמה");
  assert.ok(has(polyArea({ halfWidth: 5 }), "halfWidth") && has(polyArea({ halfWidth: 5000 }), "halfWidth"), "מרווח מחוץ לטווח");
  assert.ok(has({ kind: "poly", pts: [[10, 10], [10, 11], [11, 11]], halfWidth: 100 }, "route"), "מחוץ לישראל");
});

test("פוליגון: שטח, היקף, עוגן ומרחקים — בפנים 0, בתוך המחיקה — מהקצה של מה שנשאר, מבחוץ — מהגבול", () => {
  const a = polyArea(), info = C.polyInfo(a.pts, a.cuts);
  assert.ok(Math.abs(info.areaM2 - 1e6) < 3000, "שטח 1 קמ״ר: " + info.areaM2); assert.ok(Math.abs(info.flownM2 - (1e6 - 90000)) < 3000, "פחות המחיקה (300×300)");
  assert.ok(Math.abs(info.lengthM - 4000) < 20, "היקף"); assert.ok(Math.abs(info.spanM - 1000) < 10, "רוחב כולל (תיבה)"); assert.deepEqual(info.anchor.map(v => Math.round(v * 1e3) / 1e3), [32.1, 34.81]);
  const P = C.projFor(mkInp(a)), d = (x, y) => { const q = P.xy(...ll(x, y)); return C.routeNearest(P.route, q[0], q[1]).d; };
  assert.equal(d(400, 400), 0, "בתוך הפוליגון ומחוץ למחיקה"); assert.ok(Math.abs(d(0, 0) - 150) < 3, "במרכז המחיקה: 150 מ׳ מהקצה של מה שנשאר (" + d(0, 0) + ")");
  assert.ok(Math.abs(d(140, 0) - 10) < 3, "בתוך המחיקה ליד הקצה: 10 מ׳"); assert.ok(Math.abs(d(700, 0) - 200) < 3, "מחוץ לפוליגון: 200 מ׳ מהגבול");
  assert.equal(d(160, 0), 0, "מיד מחוץ למחיקה — בתוך אזור הטיסה");
});

test("פוליגון: ניתוח — res.area (שטח כולל ושטח הטיסה, מחיקות), עוגן, בלי radius; פריט בתוך המחיקה נמדד ממה שנשאר, לא ״בתוך השטח״", () => {
  const res = analyze(polyArea()); assert.equal(res.area.kind, "poly"); assert.equal(res.inp.radius, undefined); assert.equal(res.area.cuts.length, 1); assert.equal(res.R, 100);
  assert.ok(res.area.areaM2 > res.area.flownM2 && res.area.flownM2 > 0); assert.equal(res.area.pts.length, 4);
  const ring = C.corridorRing(res.area, 1); assert.ok(ring.simple && ring.ring.length >= 5, "טבעת הסגירה פשוטה, בלי חורים (המחיקה אינה חלק מהצורה)");
  assert.equal(C.corridorRings(res.area, 1).length, 1, "פוליגון אחד");
  const q = C.queryLine(res.area); assert.ok(q.length >= 6, "קו מילוי מכסה את כל התיבה"); const bb = C.areaInfo(res.area).bbox; assert.ok(q.every(p => p[0] >= bb[0] - 1e-6 && p[0] <= bb[2] + 1e-6 && p[1] >= bb[1] - 1e-6 && p[1] <= bb[3] + 1e-6));
  const noCut = analyze(polyArea({ cuts: [] })); assert.equal(noCut.area.cuts.length, 0); assert.ok(Math.abs(noCut.area.flownM2 - noCut.area.areaM2) < 1);
});

test("כביש עם מחיקה: starts — אורך שטסים בו, מקטעים, מרחק מהדילוג, שתי טבעות; ״routeCut״ מצמיד שתי לחיצות לקו ומשאיר דילוג", () => {
  const a = road(10, 60, [3]), info = C.routeInfo(a.pts, a.starts);
  assert.equal(info.parts, 2); assert.ok(Math.abs(info.lengthM - 8000) < 40, "רק מה שטסים בו"); assert.ok(Math.abs(info.spanM - 10000) < 40);
  assert.deepEqual(errs(a), []); assert.ok(has(road(10, 60, [1]), "route") && has(road(10, 60, [9]), "route"), "מקטע של נקודה אחת — נדחה");
  assert.equal(C.corridorRings(a, 1).length, 2, "שני פוליגונים נפרדים"); assert.ok(C.corridorRings(a, 1).every(r => r.simple));
  const res = analyze(a); assert.deepEqual(res.area.starts, [3]); assert.ok(Math.abs(res.area.lengthM - 8000) < 40);
  const P = C.projFor(mkInp(a)), d = (x) => { const q = P.xy(...ll(x, 0)); return C.routeNearest(P.route, q[0], q[1]).d; };
  assert.equal(d(1000), 0); assert.ok(Math.abs(d(5000) - 1000) < 5, "באמצע הדילוג: 1 ק״מ מקצה הטיסה (" + d(5000) + ")"); assert.equal(d(8000), 0);
  const base4 = { pts: [ll(0, 0), ll(5000, 0), ll(10000, 0)], starts: undefined };
  const cut = C.routeCut(base4.pts, undefined, ll(2000, 30), ll(7000, -30), 20, 100);
  assert.ok(!cut.error, JSON.stringify(cut)); assert.equal(cut.starts.length, 1); assert.equal(C.routeInfo(cut.pts, cut.starts).parts, 2); assert.ok(cut.pts.length <= 20);
  assert.ok(Math.abs(C.routeInfo(cut.pts, cut.starts).lengthM - 5000) < 80, "נשארו 2 ק״מ ועוד 3 ק״מ");
  assert.match(C.routeCut(base4.pts, undefined, ll(2000, 5000), ll(7000, 0), 20, 100).error, /[א-ת]/, "לחיצה רחוקה מהקו — שגיאה בעברית");
  assert.match(C.routeCut(base4.pts, undefined, ll(3000, 0), ll(3001, 0), 20, 100).error, /קרובות מדי/, "שתי לחיצות כמעט באותו מקום");
  const t = C.routeCut(base4.pts, undefined, ll(-5, 0), ll(2000, 0), 20, 100); assert.ok(!t.error && C.routeInfo(t.pts, t.starts).parts === 1, "מחיקה מתחילת הנתיב — חיתוך הקצה בלי דילוג");
  assert.ok(has(Object.assign(road(10, 60), { starts: "x" }), "route"), "starts לא מערך");
});

test("טופס: פוליגון — כפי שצויר, שורה אחת על המחיקה, בלי חורים ובלי פיצול; כביש — מקטעים ושורת ״אין טיסה ואין סגירה: בין Pi ל-Pj״", () => {
  const t = O.buildForm(analyze(polyArea()), cfg)[7].text, L = t.split("\n");
  assert.equal(L[0], "פוליגון — 4 פינות, לפי הסדר:"); assert.ok(L[1].startsWith("P1. ") && L[4].startsWith("P4. "));
  assert.equal(t.split("בתוך הפוליגון יש קטע שאין אנו טסים בו, כי אין בכך צורך").length, 2, "המשפט מופיע פעם אחת בדיוק");
  assert.ok(/שטח הפוליגון: 1\.00 קמ״ר/.test(t) && /מרווח הסגירה מסביב לפוליגון: 100 מ׳/.test(t) && /V1\. /.test(t)); assert.ok(!/מקטע 2/.test(t));
  assert.ok(!O.buildForm(analyze(polyArea({ cuts: [] })), cfg)[7].text.includes("בתוך הפוליגון יש קטע"), "בלי מחיקה — בלי המשפט");
  const r = O.buildForm(analyze(road(10, 60, [3])), cfg)[7].text;
  assert.ok(r.includes("נתיב — 6 נקודות, לפי סדר הטיסה (2 מקטעים):") && r.includes("אין טיסה ואין סגירה: בין P3 ל-P4 (2.00 ק״מ), כי אין בכך צורך.") && r.includes("מקטע 1 (P1–P3):") && r.includes("מקטע 2 (P4–P6):"), r.slice(0, 700));
  assert.ok(!O.buildForm(analyze(road(10, 60)), cfg)[7].text.includes("אין טיסה ואין סגירה"), "כביש בלי מחיקה — בלי השורה");
});

test("KML ומייל: פוליגון — מסגרת, פינות P ומחיקה אפורה; כביש — מקטעים וקו דילוג; המעגל והנתיב הרגיל בלי הסגנונות החדשים; המייל מציין אזור ומחיקות", () => {
  const rp = analyze(polyArea()), kp = O.kml(rp, data, cfg), rr = analyze(road(10, 60, [3])), kr = O.kml(rr, data, cfg), rn = analyze(road(10, 60)), kn = O.kml(rn, data, cfg), kc = O.kml(C.analyze(base, data, cfg, now), data, cfg);
  assert.ok(kp.includes('<Style id="cut">') && kp.includes("#cut") && !kp.includes('id="gap"')); assert.ok(kr.includes('<Style id="gap">') && kr.includes("#gap") && !kr.includes('id="cut"'));
  assert.ok(!kn.includes('id="gap"') && !kn.includes('id="cut"') && !kc.includes('id="gap"') && !kc.includes('id="cut"'), "בלי מחיקות — אותו KML כמו קודם");
  for (const [n, k] of [["poly", kp], ["gap", kr]]) { assert.ok(k.startsWith("<?xml") && k.trim().endsWith("</kml>"), n); const open = (k.match(/<Placemark[ >]/g) || []).length, close = (k.match(/<\/Placemark>/g) || []).length; assert.equal(open, close, n + " תגיות Placemark מאוזנות"); }
  assert.ok(/P1/.test(kp) && /P4/.test(kp), "פינות הפוליגון");
  const mp = O.mail(rp, cfg), mr = O.mail(rr, cfg), body = m => (typeof m === "string" ? m : JSON.stringify(m));
  assert.ok(/פוליגון בשטח 1\.00 קמ״ר \(4 פינות\)/.test(body(mp)) && /100 מטר/.test(body(mp)) && /ללא קטע אחד שאין בו טיסה/.test(body(mp)), body(mp).slice(0, 900));
  assert.ok(/שטסים בו \(מתוך 10\.0 ק״מ; 2 מקטעים, בלי טיסה ובלי סגירה בין הנקודות P3–P4\)/.test(body(mr)), "כביש עם מחיקה — המייל מציין: " + body(mr).slice(380, 700)); assert.ok(!/שטסים בו/.test(body(O.mail(rn, cfg))), "בלי מחיקה — כמו תמיד");
});

test("שמירה ובדיקה חוזרת: פוליגון עם מחיקות וכביש עם דילוג נשמרים, נטענים ונבדקים כמו שהוגשו; סריקה שונה = אזור שונה", () => {
  for (const a of [polyArea(), road(10, 60, [3])]) {
    const res = analyze(a), s = RC.snapshotOf(res, data, cfg, now); assert.equal(s.v, RC.VERSION_ROUTE); const clean = RC.cleanSnapshot(JSON.parse(JSON.stringify(s))); assert.ok(clean.ok, a.kind + " " + JSON.stringify(clean).slice(0, 200));
    assert.deepEqual(clean.snapshot.scan.ak, a.kind === "poly" ? "poly" : undefined); if (a.kind === "poly") assert.deepEqual(clean.snapshot.scan.cuts, a.cuts); else assert.deepEqual(clean.snapshot.scan.st, a.starts);
    const inputs = Object.assign({}, res.inp, { area: a }); delete inputs.lat; delete inputs.lon; delete inputs.radius;
    const rec = { inputs: JSON.parse(JSON.stringify(inputs)), site: "בדיקה", savedAt: now.toISOString(), snapshot: s }, v = RC.validateRecord(rec, cfg);
    assert.ok(v.ok, a.kind + " " + JSON.stringify(v).slice(0, 300)); assert.deepEqual(v.rec.inputs.area, a, "האזור חוזר כפי שנשמר"); assert.equal(v.rec.snapshotStatus, "ok");
    const rest = RC.restoreInputs(rec, { cfg }); assert.deepEqual(rest.area, a); assert.ok(!("radius" in rest));
    const d = RC.diffSnapshots(s, RC.snapshotOf(analyze(a), data, cfg, now)); assert.ok(d && !d.areaChanged, "אותה סריקה — בלי הבדל אזור");
  }
  const a = polyArea(), s1 = RC.snapshotOf(analyze(a), data, cfg, now), s2 = RC.snapshotOf(analyze(polyArea({ cuts: [] })), data, cfg, now);
  assert.ok(JSON.stringify(RC.diffSnapshots(s1, s2)).length > 0); const bad = [Object.assign({}, a, { cuts: [sq(150)].concat([[ll(0, 0), ll(10, 10)]]) }), Object.assign({}, a, { pts: sq(500).slice(0, 2) }), Object.assign({}, a, { kind: "blob" })];
  bad.forEach(b => { const inputs = Object.assign({}, mkInp(a), { area: b }); delete inputs.lat; delete inputs.lon; delete inputs.radius; assert.equal(RC.validateRecord({ inputs, site: "x", savedAt: now.toISOString() }, cfg).ok, false, JSON.stringify(b).slice(0, 80)); });
});

test("שאר המודולים: שכנים ויועץ מרחב אווירי מקבלים פוליגון כקו מילוי; SORA מחשב שטח ומרחק מהשטח הנסגר; מפת הבקשה מציירת מחיקות", async () => {
  const src = f => fs.readFileSync(path.join(ROOT, REQ, "js", f), "utf8");
  assert.ok(/kind === "poly"/.test(src("advisory.js")) && /polyHatch/.test(src("advisory.js")) && /R \+ 100/.test(src("advisory.js")), "advisory.js");
  assert.ok(/polyHatch/.test(src("soraui.js")) && /kind: "poly"/.test(src("sora.js")), "sora");
  assert.ok(/res\.area\.kind === "poly" \? " מהשטח"/.test(src("parties.js")), "parties");
  assert.ok(/RL\.cuts\.forEach/.test(src("mapimg.js")) && /RL\.gaps/.test(src("mapimg.js")), "mapimg");
  const S = require(path.join(ROOT, REQ, "js/sora.js")), res = analyze(polyArea()), q = S.buildScanQueries(res, cfg);
  assert.ok(/around:\d+,32\.\d+,34\.\d+,32\.\d+,34\.\d+/.test(q.buildings) && /around:(1\d\d|[2-9]\d\d),/.test(q.buildings), "ספירת מבנים לאורך קו המילוי ברדיוס שמכסה את הפנים: " + q.buildings.slice(0, 120));
});

const plainOf = xml => xml.replace(/<w:tab\/>/g, " ").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/[\u200e\u200f\u202a-\u202e]/g, "");   // בלי סימוני כיוון
test("קובץ ה-Word: פוליגון וכביש עם מחיקה נבנים — הנוסח כמו בטופס (שורה אחת / מקטעים), בלי שינוי במבנה הרשמי", async () => {
  for (const [a, must, not] of [[polyArea(), ["פוליגון — 4 פינות", "בתוך הפוליגון יש קטע שאין אנו טסים בו, כי אין בכך צורך", "P4."], ["מקטע 2"]], [road(10, 60, [3]), ["אין טיסה ואין סגירה: בין P3 ל-P4", "מקטע 2 (P4–P6)"], ["בתוך הפוליגון"]]]) {
    const m = O.docxModel(analyze(a), data, cfg, { now, includeChecks: false, images: {} }), z = await JSZip.loadAsync(await D.build(m)), plain = plainOf(await z.file("word/document.xml").async("string"));
    must.forEach(t => assert.ok(plain.includes(t), a.kind + ": חסר בקובץ ה-Word: " + t)); not.forEach(t => assert.ok(!plain.includes(t), a.kind + ": לא אמור להופיע: " + t));
    assert.ok(/(מהציר|מהשטח|מהנקודה)/.test(JSON.stringify([m.pointHeading, m.itemsDistHead])), "כותרות המרחק");
    const rc = O.recheckDocxModel(analyze(a), data, cfg, { banner: { text: "בדיקה חוזרת" }, dates: [], sections: [] }, { now }); assert.ok((await D.buildRecheck(rc)).length > 1000, "מסמך בדיקה חוזרת נבנה");
  }
});

/* ===== ״⤴ קטע חדש״ (ניתוק בלי חיבור) ומחיקת נקודה שמשמרת ניתוקים: C.routeBreakError, C.startsAfterRemove ===== */
test("קטע חדש: routeBreakError — מותר רק כשבקטע האחרון שתי נקודות ויש מקום לעוד שתיים", () => {
  const P = n => Array.from({ length: n }, (_, i) => [32.1, 34.8 + i * 0.01]);
  assert.match(C.routeBreakError([], [], 20), /קודם סמנו לפחות שתי נקודות/); assert.match(C.routeBreakError(P(1), [], 20), /קודם סמנו לפחות שתי נקודות/);
  assert.equal(C.routeBreakError(P(2), [], 20), ""); assert.equal(C.routeBreakError(P(5), [], 20), "");
  assert.match(C.routeBreakError(P(4), [3], 20), /נקודה אחת בלבד/, "בקטע האחרון נקודה אחת");
  assert.equal(C.routeBreakError(P(5), [3], 20), "", "בקטע האחרון שתי נקודות");
  assert.equal(C.routeBreakError(P(18), [], 20), ""); assert.match(C.routeBreakError(P(19), [], 20), /אין מקום לקטע נוסף: מותר עד 20/); assert.match(C.routeBreakError(P(8), [], 9), /אין מקום/);
  assert.equal(C.routeBreakError(P(6), "x", 20), "", "starts שאינו מערך מתעלמים ממנו"); assert.equal(C.routeBreakError(P(6), [3.5, -1, 99], 20), "", "אינדקסים לא תקינים נזרקים (startsOf)");
  assert.equal(C.routeBreakError(P(3), [], undefined), "", "ברירת מחדל 20");
});
test("מחיקת נקודה: startsAfterRemove — הניתוקים נשארים ומוזזים, ניתוק שנשאר בלי נקודה נושר, בלי שינוי בקלט", () => {
  const f = C.startsAfterRemove;
  assert.deepEqual(f([3], 7, 6), [3], "מחיקת הנקודה האחרונה: הניתוק נשאר"); assert.deepEqual(f([3], 7, 0), [2], "נקודה לפני הניתוק: מוזז אחורה"); assert.deepEqual(f([3], 7, 2), [2]);
  assert.deepEqual(f([3], 7, 3), [3], "הנקודה שפותחת את המקטע נמחקה: הבאה אחריה פותחת אותו"); assert.deepEqual(f([3], 7, 4), [3], "נקודה אחרי הניתוק: לא משפיעה");
  assert.deepEqual(f([3], 4, 3), [], "הנקודה הבודדת של מקטע אחרון נמחקה: הניתוק נושר"); assert.deepEqual(f([1], 3, 0), [], "נקודה בודדת בתחילת הנתיב נמחקה");
  assert.deepEqual(f([2, 3], 5, 2), [2], "מקטע של נקודה אחת נמחק: שני הניתוקים מתמזגים לאחד (בלי כפילות)");
  assert.deepEqual(f([2, 5], 8, 4), [2, 4], "כמה ניתוקים: רק מה שאחרי הנקודה מוזז"); assert.deepEqual(f([], 5, 2), []); assert.deepEqual(f(undefined, 5, 2), []); assert.deepEqual(f([3], 7, 99), [3], "אינדקס מחוץ לטווח: בלי שינוי");
  const inp = [2, 5]; f(inp, 8, 0); assert.deepEqual(inp, [2, 5], "הקלט לא משתנה");
  // רציפות: אחרי כל מחיקה אפשרית בנתיב עם ניתוק תקין, הנקודות והניתוקים מסכימים (startsOf אינו זורק אף אחד)
  const pts = Array.from({ length: 7 }, (_, i) => [32.1, 34.8 + i * 0.01]);
  for (let i = 0; i < 7; i++) { const st = f([3], 7, i), rest = pts.filter((_, k) => k !== i); assert.deepEqual(C.startsOf(st, rest.length), st, "מחיקת " + i); }
});
test("אימות נתיב: מקטע של נקודה אחת — הודעה בעברית שמסבירה מה לעשות (הדף מציג אותה בעת סימון קטע חדש)", () => {
  const cfg0 = JSON.parse(fs.readFileSync(path.join(ROOT, "members-k38p/requests/config.json"), "utf8"));
  const pts = Array.from({ length: 4 }, (_, i) => [32.1, 34.8 + i * 0.02]);
  const bad = C.validateRoute({ area: { kind: "route", pts, halfWidth: 50, starts: [3] } }, cfg0), ok = C.validateRoute({ area: { kind: "route", pts: pts.concat([[32.1, 34.9]]), halfWidth: 50, starts: [2] } }, cfg0);
  assert.equal(bad.length, 1); assert.match(bad[0].msg, /בכל קטע בנתיב צריכות להיות לפחות שתי נקודות/);
  assert.deepEqual(ok, [], "שני מקטעים: 2 + 3 נקודות");
});
