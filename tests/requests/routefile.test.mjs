/* ReqRouteFile — טעינת מסלול מקובץ KML / GPX: קריאה (קווים, gx:Track, trk / rte, מרחבי שמות, CDATA, הערות), כשלים סגורים (נקודה פגומה, שטח בלבד, נקודות בודדות, לא קובץ, גדול מדי),
   הכנה לנתיב (מחיקת נקודות קרובות, תחום ישראל, אורך מרבי, פישוט עד מספר הנקודות המותר, מדידת הסטייה ודחייה מעל חמישית מהרוחב עם הרוחב המומלץ), בחירת הקו הארוך, ושהתוצאה עוברת את האימות של core.js. */
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const RF = require(path.join(ROOT, "members-k38p/requests/js/routefile.js")), C = require(path.join(ROOT, "members-k38p/requests/js/core.js"));
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "members-k38p/requests/config.json"), "utf8")), lim = C.routeLim(cfg);
const O = { maxPts: lim.maxPts, maxLen: lim.maxLen, minW: lim.minW, maxW: lim.maxW, halfWidth: 100 };
const road = (n, amp = 0.01, len = 0.09) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [32.0 + t * len, 34.8 + amp * Math.sin(t * 6)]; });   // כביש מתפתל מתון: כ-10 ק״מ
const kmlOf = (lines, extra = "") => '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>' + lines.map(l => "<Placemark><name>x</name><LineString><tessellate>1</tessellate><coordinates>\n" + l.map(p => p[1].toFixed(6) + "," + p[0].toFixed(6) + ",0").join("\n") + "\n</coordinates></LineString></Placemark>").join("") + extra + "</Document></kml>";
const gpxOf = (segs, extra = "") => '<?xml version="1.0"?><gpx version="1.1" creator="t" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>t</name>' + segs.map(s => "<trkseg>" + s.map(p => '<trkpt lat="' + p[0].toFixed(6) + '" lon="' + p[1].toFixed(6) + '"><ele>5</ele></trkpt>').join("") + "</trkseg>").join("") + "</trk>" + extra + "</gpx>";

test("KML: LineString (lon,lat,alt) נקרא כ-[lat,lon] בסדר המקורי; הערות, CDATA ומרחבי שמות לא מפריעים", () => {
  const r = RF.parse(kmlOf([[[32.1, 34.8], [32.2, 34.9], [32.3, 34.95]]]));
  assert.equal(r.ok, true); assert.equal(r.kind, "kml"); assert.deepEqual(r.lines, [[[32.1, 34.8], [32.2, 34.9], [32.3, 34.95]]]);
  const r2 = RF.parse('<kml:kml xmlns:kml="x"><!-- <LineString><coordinates>1,1 2,2</coordinates></LineString> --><kml:Placemark><kml:LineString><kml:coordinates><![CDATA[34.8,32.1 34.9,32.2]]></kml:coordinates></kml:LineString></kml:Placemark></kml:kml>');
  assert.equal(r2.ok, true, r2.error); assert.deepEqual(r2.lines, [[[32.1, 34.8], [32.2, 34.9]]], "ההערה המוסתרת אינה נקראת");
});
test("KML: gx:Track (lon lat alt ברווחים) נקרא; GPX: כמה מקטעי trkseg הם קו אחד, ו-rte נקרא; תכונות בכל סדר ובגרש בודד", () => {
  const r = RF.parse('<kml xmlns:gx="g"><Placemark><gx:Track><when>1</when><gx:coord>34.8 32.1 5</gx:coord><when>2</when><gx:coord>34.9 32.2 6</gx:coord></gx:Track></Placemark></kml>');
  assert.equal(r.ok, true, r.error); assert.deepEqual(r.lines, [[[32.1, 34.8], [32.2, 34.9]]]);
  const g = RF.parse(gpxOf([[[32.1, 34.8], [32.2, 34.9]], [[32.3, 35.0], [32.4, 35.1]]]));
  assert.equal(g.kind, "gpx"); assert.equal(g.lines.length, 1); assert.equal(g.lines[0].length, 4);
  const q = RF.parse("<gpx><rte><rtept lon='34.9' lat='32.2'/><rtept lat='32.3' lon='35.0'></rtept></rte></gpx>");
  assert.equal(q.ok, true, q.error); assert.deepEqual(q.lines, [[[32.2, 34.9], [32.3, 35.0]]]);
});
test("כשלים סגורים: לא קובץ / ריק / נקודה פגומה / שטח בלבד / נקודות בודדות / קו בנקודה אחת — הודעה בעברית ובלי טעינה חלקית", () => {
  for (const bad of [null, "", "   ", 5]) assert.equal(RF.parse(bad).ok, false);
  assert.equal(RF.parse("hello world").error, RF.STR.unknown); assert.equal(RF.parse("<html><body>x</body></html>").error, RF.STR.unknown);
  assert.equal(RF.parse('<kml><Placemark><LineString><coordinates>34.8,32.1 abc,32.2 34.9,32.3</coordinates></LineString></Placemark></kml>').error, RF.STR.bad, "נקודה אחת פגומה פוסלת את הקובץ");
  assert.equal(RF.parse('<kml><Placemark><LineString><coordinates>34.8,32.1 34.9,99.2</coordinates></LineString></Placemark></kml>').error, RF.STR.bad, "קו רוחב מחוץ ל-±90");
  assert.equal(RF.parse('<gpx><trk><trkseg><trkpt lat="32.1" lon="x"/><trkpt lat="32.2" lon="34.9"/></trkseg></trk></gpx>').error, RF.STR.bad);
  assert.equal(RF.parse("<kml><Placemark><Polygon><outerBoundaryIs><LinearRing><coordinates>34.8,32.0 34.9,32.0 34.9,32.1 34.8,32.0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>").error, RF.STR.onlyAreas);
  assert.equal(RF.parse("<kml><Placemark><Point><coordinates>34.8,32.0</coordinates></Point></Placemark></kml>").error, RF.STR.onlyPoints);
  assert.equal(RF.parse('<gpx><wpt lat="32.1" lon="34.8"/></gpx>').error, RF.STR.onlyPoints);
  assert.equal(RF.parse("<kml><Placemark><LineString><coordinates>34.8,32.1</coordinates></LineString></Placemark></kml>").error, RF.STR.noLine);
  assert.equal(RF.parse("x".repeat(RF.MAX_BYTES + 1)).error, RF.STR.tooBig);
  for (const k of ["notText", "tooBig", "unknown", "bad", "tooMany", "onlyAreas", "onlyPoints", "noLine", "outside", "same", "noWidth"]) assert.match(RF.STR[k], /[\u0590-\u05FF]/, k + " בעברית");
});
test("אבטחה: ישויות, DOCTYPE, סקריפטים ושמות מהקובץ אינם נקראים ואינם מגיעים לפלט (רק מספרים)", () => {
  const evil = '<?xml version="1.0"?><!DOCTYPE kml [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><kml><Document><name>&xxe;<script>alert(1)</script></name><Placemark><name><![CDATA[<img src=x onerror=alert(1)>]]></name><LineString><coordinates>34.8,32.1 34.9,32.2</coordinates></LineString></Placemark></Document></kml>';
  const r = RF.load(evil, Object.assign({}, O));
  assert.equal(r.ok, true, r.error); assert.ok(JSON.stringify(r).indexOf("passwd") < 0 && JSON.stringify(r).indexOf("script") < 0 && JSON.stringify(r).indexOf("onerror") < 0);
  assert.ok(r.pts.every(p => p.length === 2 && p.every(v => typeof v === "number")));
});
test("prepare: מחיקת נקודות קרובות פחות ממטר (הנקודה האחרונה נשמרת), עיגול ל-6 ספרות, ותחום ישראל", () => {
  const r = RF.prepare([[32.1, 34.8], [32.1000001, 34.8000001], [32.1005, 34.8], [32.1005000004, 34.8000000004]], O);
  assert.equal(r.ok, true, r.error); assert.equal(r.dropped, 2); assert.equal(r.pts.length, 2); assert.deepEqual(r.pts[1], [32.1005, 34.8]);
  assert.equal(RF.prepare([[32.1, 34.8], [32.1000001, 34.8]], O).error, RF.STR.same);
  assert.equal(RF.prepare([[40.0, 34.8], [40.1, 34.8]], O).error, RF.STR.outside); assert.equal(RF.prepare([[32.0, 20.0], [32.1, 20.1]], O).error, RF.STR.outside);
});
test("prepare: עד 20 נקודות, הסטייה נמדדת מול הקו המקורי (לא קטנה ממה שהיא), בלי פישוט כשאין צורך; הקצוות נשמרים", () => {
  const pts = road(600), r = RF.prepare(pts, O);
  assert.equal(r.ok, true, r.error); assert.equal(r.pts.length, 20); assert.equal(r.simplified, true); assert.equal(r.original, 600);
  assert.deepEqual(r.pts[0], pts[0].map(v => Math.round(v * 1e6) / 1e6)); assert.deepEqual(r.pts[19], pts[599].map(v => Math.round(v * 1e6) / 1e6));
  // מדידה עצמאית: המרחק המרבי של כל נקודה מקורית מהקו המפושט ≤ devM (+ שגיאת עיגול)
  const P = ([la, lo]) => [(lo - 34.8) * 111320 * Math.cos(32.045 * Math.PI / 180), (la - 32.0) * 110574];
  const seg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
  const out = r.pts.map(P); let worst = 0; for (const q of pts.map(P)) worst = Math.max(worst, Math.min(...out.slice(1).map((b, i) => seg(q, out[i], b))));
  assert.ok(worst <= r.devM + 1, "הסטייה בפועל " + worst.toFixed(1) + " מול המדווחת " + r.devM.toFixed(1));
  assert.ok(r.devM > 0 && r.devM < 40, "כביש מתון: סטייה של עשרות מטרים לכל היותר — " + r.devM);
  const few = RF.prepare(road(8), O); assert.equal(few.pts.length, 8); assert.equal(few.simplified, false); assert.equal(few.devM, 0);
});
test("prepare: הסטייה מעל חמישית מהרוחב — נדחה עם ההודעה והרוחב המינימלי; מעל הרוחב המרבי — מציע לפצל; בלי רוחב — מבקש רוחב", () => {
  const pts = road(600), ok = RF.prepare(pts, Object.assign({}, O, { halfWidth: 100 })); assert.equal(ok.ok, true);
  const no = RF.prepare(pts, Object.assign({}, O, { halfWidth: 20 }));
  assert.equal(no.ok, false); assert.ok(no.needW >= 10 && no.needW % 10 === 0 && no.needW <= 1000 && no.devM * 1 <= RF.DEV_FRACTION * no.needW + 1e-9, "הרוחב המומלץ מספיק: " + no.needW);
  assert.match(no.error, new RegExp("ל-" + no.needW + " מ׳ לפחות")); assert.match(no.error, /לפצל את המסלול/);
  // והרוחב שהומלץ אכן מתקבל
  assert.equal(RF.prepare(pts, Object.assign({}, O, { halfWidth: no.needW })).ok, true);
  const zig = Array.from({ length: 300 }, (_, i) => [32.0 + i * 0.0002, 34.8 + (i % 2 ? 0.004 : 0)]);   // זיגזג של 400 מ׳: אין רוחב סביר שמכסה אחרי פישוט ל-20
  const z = RF.prepare(zig, Object.assign({}, O, { halfWidth: 50 })); assert.equal(z.ok, false); assert.match(z.error, /חורג מהמותר|לפצל/);
  assert.equal(RF.prepare(pts, Object.assign({}, O, { halfWidth: NaN })).error, RF.STR.noWidth); assert.equal(RF.prepare(pts, Object.assign({}, O, { halfWidth: 0 })).error, RF.STR.noWidth);
});
test("prepare: אורך מעל המרבי (25 ק״מ) נדחה עם האורך בק״מ", () => {
  const r = RF.prepare(road(50, 0.01, 0.4), O);   // 0.4° ≈ 44 ק״מ
  assert.equal(r.ok, false); assert.match(r.error, /^אורך המסלול בקובץ \d+\.\d ק״מ — מעל המותר בבקשה אחת \(עד 25 ק״מ\)/);
});
test("load: כמה קווים — נטען הארוך ביותר (גם ב-GPX עם כמה trk); המספר מדווח", () => {
  const short = road(30, 0.002, 0.02), long = road(30, 0.002, 0.06);
  const r = RF.load(kmlOf([short, long, short]), O); assert.equal(r.ok, true, r.error); assert.equal(r.lines, 3);
  assert.ok(r.lengthM > 5000 && r.lengthM < 8000, "הארוך נבחר: " + r.lengthM);
  const g = RF.load(gpxOf([short]).replace("</gpx>", "") + gpxOf([long]).replace(/^[\s\S]*?<trk>/, "<trk>"), O); assert.equal(g.ok, true, g.error); assert.equal(g.lines, 2); assert.ok(g.lengthM > 5000);
});
test("התוצאה עוברת את האימות של האתר (C.validateRoute) — מספר הנקודות, התחום, האורך והטבעת הפשוטה", () => {
  const r = RF.load(gpxOf([road(900)]), O); assert.equal(r.ok, true, r.error);
  assert.deepEqual(C.validateRoute({ area: { kind: "route", pts: r.pts, halfWidth: 100 } }, cfg), [], "נתיב מקובץ תקין לאתר");
  assert.ok(r.pts.length <= lim.maxPts && C.routeInfo(r.pts).lengthM <= lim.maxLen);
});
test("ביצועים: מסלול של 60,000 נקודות (כ-3.5 מגה-בייט) נקרא ומפושט בפחות מכמה שניות", () => {
  const t0 = Date.now(), r = RF.load(gpxOf([road(60000, 0.01, 0.2)]), Object.assign({}, O, { maxLen: 40000 })); const ms = Date.now() - t0;
  assert.ok(r.ok || /מפורט מדי|אורך/.test(r.error), String(r.error)); assert.ok(ms < 6000, "זמן: " + ms + " ms");
});
