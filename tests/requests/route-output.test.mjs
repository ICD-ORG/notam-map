/* נתיב (קו) כאזור פעילות — פלטים: שדה 8 בטופס, דף הבדיקות, KML, מייל, מודל ה-Word, בדיקה חוזרת ודיווח לגורמים נוספים. המעגל נשמר בייט-בבייט (golden.test.mjs) — כאן רק הנתיב. */
import test, { after } from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { createRequire } from "node:module"; import { spawnSync } from "node:child_process";
import { forceFlagsOn } from "../helpers/config.mjs";   // דגלי features דלוקים בעותק הבדיקה (בלי תלות בערכים שנשלחו; ראו helpers/config.mjs)
const require = createRequire(import.meta.url), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const REQ = "members-k38p/requests/";
const C = require(path.join(ROOT, REQ, "js/core.js")), O = require(path.join(ROOT, REQ, "js/output.js")), D = require(path.join(ROOT, REQ, "js/docx.js")), PP = require(path.join(ROOT, REQ, "js/parties.js")), JSZip = require(path.join(ROOT, REQ, "vendor/jszip.min.js"));
const J = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const cfg = forceFlagsOn(J(REQ + "config.json")), exp = J(REQ + "selftest/expected.json");
const zones = J("members-k38p/data/zones.json"); zones.rules09 = J("members-k38p/data/pmt-b09-rules.json");
const inpa = J("members-k38p/data/inpa-zones.json"), agri = J("members-k38p/data/agri-airstrips.json"), snap = J(REQ + "selftest/notam-data.snap.json");
const fixture = n => ({ near: J(`${REQ}selftest/${n}/near.json`), far: J(`${REQ}selftest/${n}/far.json`), ext: J(`${REQ}selftest/${n}/ext.json`), reverse: J(`${REQ}selftest/${n}/reverse.json`) });
const mkData = fx => Object.assign({ zones, inpa, agri, notams: snap.notams, notamFetchedIso: snap.fetched_iso }, fx);
const baseInput = Object.assign({}, exp.input, { purpose: cfg.purposes[0], aircraft: [cfg.aircraft[0]], vlos: true, siteName: "בדיקה", requesterName: "בודק", requesterPhone: "050-0000000", requesterOrg: "חברת הבדיקה בע״מ", contacts: [{ name: "א", phone: "050-0000001" }, { name: "ב", phone: "050-0000002" }] });
const now = new Date(exp.now);
const xmllint = xml => { const r = spawnSync("xmllint", ["--noout", "-"], { input: xml, encoding: "utf8" }); return r.error ? null : r.status === 0 ? "" : String(r.stderr).slice(0, 300); };   // "" תקין, הודעה לא תקין, null לא מותקן
function wellFormed(xml) { const st = []; for (const m of xml.matchAll(/<(\/?)([A-Za-z0-9:_.-]+)([^>]*?)(\/?)>/g)) { if (m[0].startsWith("<?") || m[0].startsWith("<!") || m[4] === "/") continue; if (m[1] === "/") { if (st.pop() !== m[2]) return false; } else st.push(m[2]); } return st.length === 0; }

// בונה ניתוח של נתיב בדיוק כמו הממשק: inp.area = {kind, pts (6 ספרות), halfWidth}; inp.lat/lon = עוגן הנתיב; בלי inp.radius
function routeRes(pts, W, fx, over) {
  const a = { kind: "route", pts: C.roundPts(pts), halfWidth: W }, inp = Object.assign({}, baseInput, over || {}, { area: a, lat: C.routeInfo(a.pts).anchor[0], lon: C.routeInfo(a.pts).anchor[1] });
  delete inp.radius;
  const data = mkData(fixture(fx || "yarkon"));
  return { res: C.analyze(inp, data, cfg, now), data, inp };
}
const PTS = [[32.0985, 34.8120], [32.0991, 34.8166], [32.1002, 34.8200], [32.1030, 34.8215]];
const R1 = routeRes(PTS, 150), res = R1.res, data = R1.data;
const f8 = () => O.buildForm(res, cfg)[7];
const dmsPt = q => C.dmsLat(q[0]) + " " + C.dmsLon(q[1]);

test("שדה 8 בנתיב: סדר הבלוקים, תוויות P ו-V, אורך ורוחב, ופינות הפוליגון זהות לטבעת (corridorRing)", () => {
  assert.equal(res.area.kind, "route"); assert.equal(res.inp.radius, undefined);
  const rows = O.buildForm(res, cfg), t = rows[7].text, L = t.split("\n"), ring = C.corridorRing(res.area, 1).ring, corners = ring.slice(0, -1);
  assert.equal(rows[7].label, "סגירה/הגבלה", "תווית הטופס הרשמית נשמרת");
  assert.equal(L[0], "נתיב — 4 נקודות, לפי סדר הטיסה:");
  PTS.forEach((q, i) => { const p = res.area.pts[i]; assert.equal(L[1 + i], `P${i + 1}. ${dmsPt(p)} (עשרוני: ${p[0]}, ${p[1]})`); });
  const km = (res.area.lengthM / 1000).toFixed(2);
  assert.equal(L[5], `אורך הנתיב: ${km} ק״מ (${C.fmtInt(Math.round(res.area.lengthM))} מ׳) · רוחב הסגירה מכל צד של הציר: 150 מ׳ (רוחב כולל 300 מ׳)`);
  assert.equal(L[6], `פינות פוליגון הסגירה (${corners.length} פינות, לפי סדר ההקפה):`);
  corners.forEach((q, i) => assert.equal(L[7 + i], `V${i + 1}. ${dmsPt(q)}`, "פינה " + (i + 1) + " לפי הטבעת, DMS בלבד"));
  assert.equal(corners.length, 8, "נתיב מתון של 4 נקודות: 2N פינות");
  const expl = L[7 + corners.length];
  assert.match(expl, /^הפוליגון נבנה במקביל לציר הנתיב במרחק 150 מ׳ מכל צד; בפנייה חדה הפינה החיצונית נחתכת במרחק 300 מ׳ מהקודקוד, וקצות הנתיב מורחבים ב-150 מ׳\. הפוליגון מכיל את כל אזור הסגירה/);
  const tail = L.slice(8 + corners.length).join("\n");
  assert.match(tail, /^תשתית אווירית מושפעת:\nLLU20 ״[^\n]*״\nמרחק מהציר: 210 מ׳\nמרחק מקצה הסגירה המבוקשת: 60 מ׳\nסוג: /, "אחרי ההסבר: תשתית אווירית, בלוק לכל אזור, ״מהציר״ ושורה לכל מרחק");
  assert.ok(tail.includes("מכשולים ותשתיות בתוך האזור (עד 150 מ׳ מכל צד של הציר):\n1. "), "פריטים ממוספרים 1..n אחרי הפינות (התוויות P/V שמורות לנקודות ולפינות)");
  assert.ok(tail.includes("בקרבת האזור (עד 300 מ׳ מציר הנתיב):") || !res.nearScan.ring.length, "טבעת 2W");
  assert.ok(tail.includes("אתרים ותשתיות נוספים בקרבת האזור (עד " + C.fmtDist(150 + cfg.thresholds.site_near_m) + " מציר הנתיב):"));
  // סדר: נקודות < אורך < פינות < הסבר < פריטים
  const at = s => t.indexOf(s); assert.ok(at("P1.") < at("P4.") && at("P4.") < at("אורך הנתיב") && at("אורך הנתיב") < at("פינות פוליגון") && at("V1.") < at("V8.") && at("V8.") < at("הפוליגון נבנה") && at("הפוליגון נבנה") < at("מכשולים ותשתיות"));
  assert.ok(!/^V\d+\. .*\(עשרוני/m.test(t), "בפינות רק DMS (העשרוני בקובץ ה-KML)");
});

test("שדה 8 ושדה 9 בנתיב: לא רלוונטי (פוליגון), רוחב מכל צד, ובלי מעגל / נ.צ. מרכזי", () => {
  const rows = O.buildForm(res, cfg);
  assert.equal(rows[8].label, "רדיוס הסגירה (אם רלוונטי)", "תווית הטופס הרשמית נשמרת");
  assert.equal(rows[8].text, "לא רלוונטי — הסגירה היא פוליגון לאורך נתיב (פינותיו בשדה 8)\nרוחב מכל צד של הציר: 150 מטר (= 0.15 ק״מ = 0.081 מייל ימי)");
  assert.ok(!/מעגל|נ\.צ\. מרכזי|מהנקודה/.test(rows[7].text));
  // בקשת מעגל: שדה 8 ושדה 9 כמו תמיד (golden מוודא בייט-בבייט; כאן הנוסח)
  const c = C.analyze(baseInput, data, cfg, now), cr = O.buildForm(c, cfg);
  assert.ok(cr[7].text.startsWith("מעגל — נ.צ. מרכזי:")); assert.ok(cr[8].text.startsWith("200 מטר"));
});

test("שדה 8 בנתיב של 20 נקודות: כל הנקודות והפינות (עד 58), בלי חיתוך; ובנתיב מנוון (היפוך מלא בכל נקודה) התקרה 60 שורות עם הפניה ל-KML", () => {
  const ll = (x, y) => [32.0991 + y / 111133, 34.8166 + x / 94400];
  const pts = Array.from({ length: 20 }, (_, i) => ll(i * 200, 90 * Math.sin(i / 2)));
  assert.deepEqual(C.validateRoute({ area: { kind: "route", pts: C.roundPts(pts), halfWidth: 50 } }, cfg), [], "נתיב מתעקל של 20 נקודות תקין");
  const r20 = routeRes(pts, 50).res, L = O.buildForm(r20, cfg)[7].text.split("\n"), M = C.corridorRing(r20.area, 1).ring.length - 1;
  assert.equal(L.filter(l => /^P\d+\. /.test(l)).length, 20); assert.equal(L[0], "נתיב — 20 נקודות, לפי סדר הטיסה:");
  assert.equal(L.filter(l => /^V\d+\. /.test(l)).length, M); assert.ok(M >= 40 && M <= 58, "2N עד 3N-2 פינות: " + M);
  assert.ok(!L.some(l => /^ועוד \d+ פינות/.test(l)), "אין חיתוך כשיש עד 58 פינות");
  // הגנה לעומק: היפוך כיוון מלא בכל נקודה נותן 4 פינות לכל קודקוד (76) — הרשימה נחתכת ב-60 ומפנה ל-KML (בנתיב תקין התקרה אינה מושגת)
  const zz = Array.from({ length: 20 }, (_, i) => ll((i % 2) * 100, 0)), rz = routeRes(zz, 20).res;
  const Lz = O.buildForm(rz, cfg)[7].text.split("\n"), Mz = C.corridorRing(rz.area, 1).ring.length - 1;
  assert.ok(Mz > 60, "תנאי הבדיקה: " + Mz);
  assert.equal(Lz.filter(l => /^V\d+\. /.test(l)).length, 60); assert.equal(Lz.find(l => /^ועוד \d+ פינות/.test(l)), `ועוד ${Mz - 60} פינות (הרשימה המלאה בקובץ ה-KML המצורף)`);
  assert.ok(Lz.find(l => /^פינות פוליגון הסגירה/.test(l)).includes(`(${Mz} פינות`), "הכותרת מציינת את המספר המלא");
});

// מסיר ציטוטי פמ״ת/חוקים כלשונם (״…״ כפי שנכתבו בנתוני האזורים והכללים): בהם מותר ״רדיוס״ וכד׳. מה שנשאר חייב להיות נוסח נתיב בלבד
function stripQuotes(s, extra) {
  const cand = new Set(extra || []);
  (function walk(v) { if (typeof v === "string") { if (v.length > 15) cand.add(v); } else if (v && typeof v === "object") Object.values(v).forEach(walk); })([zones.rules09, zones.general, zones.zones.map(z => z.pmt)]);
  for (const t of cand) {
    const x = String(t).trim().replace(/^"/, "").replace(/"$/, ""), forms = [x, "¹ " + x.replace(/^1\s*/, "")];
    for (const f of forms) { const q = "״" + C.esc(f) + "״"; if (s.includes(q)) s = s.split(q).join(""); }
  }
  return s;
}
const FORBID = /מעגל|רדיוס|נקודת מרכז|נ\.צ\. מרכזי|נקודת ההטסה|מהנקודה|הנקודה/;
const leaks = (name, s) => { const m = String(s).match(new RegExp(".{0,40}(" + FORBID.source + ").{0,40}", "g")); assert.equal(m, null, name + ": נוסח מעגל בפלט נתיב — " + (m || []).join(" | ")); };

test("אין נוסח מעגל בפלטי הנתיב (טופס, בדיקות, כיסוי, KML, מייל, מודל Word, בדיקה חוזרת) — חוץ מציטוטי הפמ״ת ותוויות הטופס הרשמיות", () => {
  const scenarios = [
    ["ירקון", R1],
    ["חדירה לאזור אסור", routeRes([[32.0985, 34.8120], [32.0998, 34.8100]], 100)],
    ["מטולה (גבול)", routeRes([[33.2755, 35.5740], [33.2830, 35.5820]], 120, "metula")],
    ["מנחת חקלאי", routeRes([[32.5355, 35.4300], [32.5358, 35.4350]], 100)]
  ];
  let sawInside = false, sawBorder = false, sawAgri = false;
  for (const [name, s] of scenarios) {
    const { res: r, data: d } = s, form = O.buildForm(r, cfg), checks = O.buildChecks(r, d, cfg);
    sawInside = sawInside || r.zones.inside.length > 0; sawBorder = sawBorder || r.borders.length > 0; sawAgri = sawAgri || r.agri.some(a => a.d - r.R <= cfg.thresholds.agri_near_m);
    leaks(name + " טופס (טקסט השדות)", form.map(x => x.text).join("\n"));
    leaks(name + " טופס (תוויות רשמיות לא נספרות; ערכים בלבד)", form.map(x => x.html).join("\n"));
    // שורת הנוטמים נושאת טקסט נוטם כלשונו (ייתכן ״ברדיוס 500 מטר״): נבדקות רק הכותרת והמקור שלה
    leaks(name + " בדיקות", stripQuotes(checks.map(x => (/^סגירות אוויריות בנוטמים/.test(x[0]) ? x.slice(0, 2) : x).join(" | ")).join("\n"), r.b09Footnote ? [r.b09Footnote.text] : []));
    leaks(name + " כיסוי", JSON.stringify(O.buildCoverage(r, d, cfg)));
    leaks(name + " אזהרות", O.airInfraLines(r, d, cfg).join("\n"));
    leaks(name + " KML", O.kml(r, d, cfg));
    leaks(name + " מייל", O.mail(r, cfg).body);
    const m = O.docxModel(r, d, cfg, { includeChecks: true });
    leaks(name + " מודל Word", JSON.stringify(Object.assign({}, m, { rows: m.rows.map(x => ({ n: x.n, html: x.html })), checks: m.checks.map(x => stripQuotes((/^סגירות אוויריות בנוטמים/.test(x[0]) ? x.slice(0, 2) : x).join(" | "), [])) })));
    const rc = O.recheckDocxModel(r, d, cfg, { banner: { text: "בדיקה חוזרת" }, dates: [{ label: "מועד", value: "20.10.2026" }], sections: [{ title: "מכשולים", total: 1, rows: [{ statusLabel: "חדש", title: "t", dist: "10 מ׳" }] }] }, { now });
    leaks(name + " בדיקה חוזרת (זהות וכותרות)", JSON.stringify([rc.recheck.identity, rc.recheck.sections.map(x => x.head), rc.pointHeading, rc.itemsDistHead, rc.checkPoint]));
  }
  assert.ok(sawInside, "תרחיש חדירה לאזור אסור באמת חופף"); assert.ok(sawBorder, "תרחיש גבול באמת בטווח"); assert.ok(sawAgri, "תרחיש מנחת חקלאי באמת בקרבה");
});

test("נוסח נתיב בשורות המרחק: ״מהציר״ באזהרות הקרבה (אזור, גבול, מנחת) ו״חפיפה״ כשהנתיב חודר לאזור", () => {
  const inside = routeRes([[32.0985, 34.8120], [32.0998, 34.8100]], 100), air = O.airInfraLines(inside.res, inside.data, cfg);
  // תשתית אווירית: בלוק לכל אזור — שורה ראשונה קוד ושם, ואחריה שורות קצרות (חפיפה / מרחק מהציר / מרחק מקצה הסגירה / סוג / טווח גובה)
  assert.ok(inside.res.zones.inside.some(z => z.id === "LLU20")); const i20 = air.findIndex(l => /^LLU20 ״/.test(l)); assert.ok(i20 >= 0 && air[i20 + 1] === "חופף לסגירה המבוקשת", air.join("\n"));
  const nearAir = O.airInfraLines(res, data, cfg), n20 = nearAir.findIndex(l => /^LLU20 ״/.test(l));
  assert.deepEqual(nearAir.slice(n20 + 1, n20 + 3), ["מרחק מהציר: 210 מ׳", "מרחק מקצה הסגירה המבוקשת: 60 מ׳"], "במרחק מהציר (לא מהנקודה) ומקצה הסגירה, כל מרחק בשורה משלו");
  const ck = O.buildChecks(inside.res, inside.data, cfg), a17 = O.toText(ck[0][2]);
  assert.match(a17, /חפיפה לסגירה המבוקשת: LLU20 /); assert.ok(!/מהנקודה/.test(a17));
  const near = O.toText(O.buildChecks(res, data, cfg)[0][2]);
  assert.ok(near.includes("בקרבת הסגירה: LLU20") && near.includes("— 210 מ׳ מהציר — ״"), near);
  assert.ok(near.includes("טווח הבדיקה: חפיפה — בתוך הסגירה (150 מ׳ מכל צד של הציר); בקרבה — עד 1.1 ק״מ מציר הנתיב; אזור שנשרטט בקירוב — עד 1.9 ק״מ."), near);
  const scan = O.toText(O.buildChecks(res, data, cfg).find(r => /^סריקת סביבה/.test(r[0]))[2]);
  assert.ok(scan.includes("בתוך 150 מ׳ מכל צד של הציר:") && scan.includes("בקרבת האזור (עד 300 מ׳ מציר הנתיב):") && scan.includes("(מכשולים — עד 300 מ׳ מציר הנתיב: מגדלים"), scan);
  const ap = O.buildChecks(res, data, cfg).find(r => /^שדות תעופה ומנחתים בסביבה/.test(r[0])); assert.ok(ap[0].endsWith("מציר הנתיב)"), ap[0]);
  const resp = O.buildChecks(res, data, cfg).find(r => /^אחריות המבקש/.test(r[0])); assert.ok(O.toText(resp[2]).includes("אם הרוחב והגובה שנבחרו"));
});

test("KML של נתיב: תקין (xmllint), ציר LineString, פוליגון ירוק = corridorRing(1), טבעת כתומה = corridorRing(2) עם חור הפוך, ונקודות P1..PN; קו מרחק מהציר", () => {
  const k = O.kml(res, data, cfg), lint = xmllint(k); if (lint !== null) assert.equal(lint, "", "xmllint: " + lint);
  assert.ok(wellFormed(k));
  const pm = k.split("<Placemark>").slice(1).map(x => x.split("</Placemark>")[0]), name = x => (x.match(/<name>([^<]*)<\/name>/) || [])[1];
  const parse = s => s.trim().split(/\s+/).map(c => c.split(",").map(Number)), toLL = ring => ring.map(q => [q[1], q[0], 0]);
  assert.ok(!k.includes("נקודת ההטסה") && !k.includes("רדיוס") && !k.includes("מעגל"));
  assert.equal((k.match(/<Style id="route">/g) || []).length, 1); assert.ok(k.indexOf('<Style id="route">') < k.indexOf("<Placemark>"), "הסגנון לפני ה-Placemark הראשון");
  // כל styleUrl מפנה לסגנון מוגדר
  const ids = new Set([...k.matchAll(/<Style id="([^"]+)"/g)].map(m => m[1])); [...k.matchAll(/<styleUrl>#([^<]+)</g)].forEach(m => assert.ok(ids.has(m[1]), "סגנון חסר: " + m[1]));
  // ציר
  const axis = pm.filter(x => /<styleUrl>#route<\/styleUrl>/.test(x)); assert.equal(axis.length, 1);
  assert.deepEqual(parse(axis[0].match(/<LineString><tessellate>1<\/tessellate><coordinates>([^<]*)</)[1]), res.area.pts.map(q => [q[1], q[0], 0]));
  assert.ok(/^ציר הנתיב — 4 נקודות · 1\.12 ק״מ$/.test(name(axis[0])));
  // פוליגונים
  const g1 = C.corridorRing(res.area, 1).ring, g2 = C.corridorRing(res.area, 2).ring;
  const green = pm.filter(x => /<styleUrl>#green<\/styleUrl>/.test(x)), orange = pm.filter(x => /<styleUrl>#orange<\/styleUrl>/.test(x)); assert.equal(green.length, 1); assert.equal(orange.length, 1);
  assert.equal(name(green[0]), "אזור ההטסה — נתיב, 150 מ׳ מכל צד של הציר (אורך 1.12 ק״מ)"); assert.equal(name(orange[0]), "150 מ׳ נוספים (עד 300 מ׳ מהציר)");
  assert.deepEqual(parse(green[0].match(/<outerBoundaryIs><LinearRing><coordinates>([^<]*)</)[1]), toLL(g1), "ירוק = הפוליגון המודפס (אותן פינות כמו ב-V1..VM)");
  assert.deepEqual(parse(orange[0].match(/<outerBoundaryIs><LinearRing><coordinates>([^<]*)</)[1]), toLL(g2));
  assert.deepEqual(parse(orange[0].match(/<innerBoundaryIs><LinearRing><coordinates>([^<]*)</)[1]), toLL(g1.slice().reverse()), "חור הטבעת = הפוליגון הירוק בכיוון הפוך");
  assert.ok(!/<innerBoundaryIs>/.test(green[0]));
  // נקודות
  const wp = pm.filter(x => /^P\d+$/.test(name(x))); assert.deepEqual(wp.map(name), ["P1", "P2", "P3", "P4"]);
  wp.forEach((x, i) => { const p = res.area.pts[i]; assert.deepEqual(parse(x.match(/<Point><coordinates>([^<]*)</)[1]), [[p[1], p[0], 0]]); assert.ok(x.includes(C.esc(dmsPt(p))), "תיאור: DMS"); });
  assert.match(wp[0], /נקודה 1 מתוך 4 \(התחלה\)/); assert.match(wp[3], /נקודה 4 מתוך 4 \(סיום\)/); assert.match(wp[1], /נקודה 2 מתוך 4 ·/);
  // קו מרחק: מהנקודה הקרובה על הציר (לא מהעוגן) אל האזור
  const dist = pm.find(x => /מ׳ עד LLU20/.test(name(x))); assert.ok(dist, "קו מרחק לאזור LLU20");
  const [a, b] = parse(dist.match(/<coordinates>([^<]*)</)[1]), P = res.P, ax = P.xy(a[1], a[0]), bx = P.xy(b[1], b[0]);
  assert.ok(C.routeNearest(P.route, ax[0], ax[1]).d < 0.01, "ראשית הקו על הציר");
  assert.ok(Math.abs(Math.hypot(ax[0] - bx[0], ax[1] - bx[1]) - res.zones.near[0].d) < 1, "אורך הקו = המרחק מהציר: " + Math.hypot(ax[0] - bx[0], ax[1] - bx[1]));
  assert.equal(parse(dist.match(/<coordinates>([^<]*)</)[1]).length, 2);
});

test("KML של מעגל נשאר בלי ציר, נקודות P וסגנון route (המעגל עצמו — golden.test.mjs)", () => {
  const c = C.analyze(baseInput, data, cfg, now), k = O.kml(c, data, cfg);
  assert.ok(!k.includes('id="route"') && !/<name>P\d+<\/name>/.test(k) && !k.includes("ציר הנתיב"));
  assert.ok(k.includes("<name>נקודת ההטסה (מרכז)</name>") && k.includes("אזור ההטסה — רדיוס 200 מ׳"));
});

test("מייל של נתיב: נקודה אחת בלבד לסגירה (אורך, מספר נקודות, רוחב), בלי מעגל; מעגל כמות שהוא", () => {
  const m = O.mail(res, cfg), bullets = m.body.split("\n").filter(l => l.startsWith("• "));
  assert.equal(bullets.length, 4, "גורם, מיקום, מועד, סגירה — כמו במעגל");
  assert.equal(bullets[3], "• סגירה: נתיב באורך 1.1 ק״מ (4 נקודות), רוחב 150 מטר מכל צד של הציר · גובה 262.5 רגל (80 מטר) מעפ״ש (AGL)");
  assert.ok(!/מעגל|רדיוס/.test(m.body)); assert.equal(decodeURIComponent(m.mailto.split("&body=")[1]), m.body);
  const short = routeRes([[32.0985, 34.8120], [32.0985, 34.8166]], 50).res;   // ~430 מ׳: במטרים
  assert.match(O.mail(short, cfg).body, /• סגירה: נתיב באורך 4\d\d מ׳ \(2 נקודות\), רוחב 50 מטר מכל צד של הציר · גובה 262\.5 רגל/);
  assert.ok(O.mail(C.analyze(baseInput, data, cfg, now), cfg).body.includes("• סגירה: מעגל ברדיוס 200 מטר · גובה 262.5 רגל (80 מטר) מעפ״ש (AGL)"));
});

const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64");
const img = { bytes: jpeg, w: 960, h: 1280 };
const plainOf = xml => xml.replace(/<[^>]+>/g, "").replace(new RegExp("[" + String.fromCharCode(0x202a, 0x202c, 0x200f) + "]", "g"), "").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&apos;/g, "'");

test("מודל Word של נתיב: כותרות ״הנתיב״ / ״מרחק מהציר״, מקרא עם קו לבן ו-P1–PN, נקודת התחלה וסיום; במעגל המפתחות האלה אינם במודל", async () => {
  const m = O.docxModel(res, data, cfg, { includeChecks: true, review: "אושר", images: { aerial: img, street: img, overview: img, region: img } }), circ = O.docxModel(C.analyze(baseInput, data, cfg, now), data, cfg, {});
  assert.equal(m.pointHeading, "הנתיב"); assert.equal(m.itemsDistHead, "מרחק מהציר");
  assert.ok(!("pointHeading" in circ) && !("itemsDistHead" in circ), "במעגל המודל זהה לקודם (טביעת האצבע PB_GOLD ב-core.test.mjs)");
  assert.equal(Object.keys(m).length, Object.keys(circ).length + 2);
  assert.ok(m.mapNote.startsWith("ירוק: אזור הסגירה (נתיב, 150 מ׳ מכל צד של הציר) · כתום: עד 300 מ׳ מהציר · לבן: ציר הנתיב ונקודותיו P1–P4 (לפי הסדר) · אדום: אזור אסור/מוגבל (פמ״ת א-17)"), m.mapNote);
  assert.ok(m.mapNote.endsWith(circ.mapNote.slice(circ.mapNote.indexOf(" · אדום:"))), "שאר המקרא זהה למעגל");
  assert.equal(m.checkPoint, `נתיב: 4 נקודות · אורך ${(res.area.lengthM / 1000).toFixed(2)} ק״מ · ירוק: 150 מ׳ מכל צד של הציר · כתום: עד 300 מ׳ מהציר · גובה 80 מ׳ (262.5 רגל)\nהתחלה: P1 ${dmsPt(res.area.pts[0])}\nסוף: P4 ${dmsPt(res.area.pts[3])}`);
  assert.equal(m.rows[7].html, f8().html, "שדה 8 במודל = שדה 8 בטופס");
  // Word: XML תקין, הכותרות החדשות, שורות P/V, ואין ״הנקודה״ / ״מרחק מהנקודה״
  const z = await JSZip.loadAsync(await D.build(m)), xml = await z.file("word/document.xml").async("string"), plain = plainOf(xml);
  assert.ok(wellFormed(xml)); const lint = xmllint(xml); if (lint !== null) assert.equal(lint, "", "xmllint: " + lint);
  assert.equal((xml.match(/<w:tbl>/g) || []).length, (xml.match(/<\/w:tbl>/g) || []).length); assert.equal((xml.match(/<w:drawing>/g) || []).length, 4);
  assert.ok(xml.includes("<w:bidi/>") && xml.includes("<w:bidiVisual/>"));
  for (const f of ["[Content_Types].xml", "_rels/.rels", "word/_rels/document.xml.rels", "word/styles.xml"]) assert.ok(wellFormed(await z.file(f).async("string")), f);
  const paras = xml.split("</w:p>").map(plainOf).map(x => x.trim());
  assert.ok(paras.includes("1. הנתיב"), "כותרת הסעיף הראשון בדף הבדיקות"); assert.ok(!paras.includes("1. הנקודה"), "אין סעיף ״הנקודה״");
  assert.ok(paras.includes("מרחק מהציר") && !paras.includes("מרחק מהנקודה"), "כותרת עמודת המרחק בטבלת הפריטים");
  const norm = x => x.replace(/\s+/g, " ");
  for (const s of ["P1. " + dmsPt(res.area.pts[0]), "P4. " + dmsPt(res.area.pts[3]), "V1. " + dmsPt(C.corridorRing(res.area, 1).ring[0]), "נתיב — 4 נקודות, לפי סדר הטיסה:", "פינות פוליגון הסגירה (8 פינות, לפי סדר ההקפה):"]) {
    assert.ok(norm(plain).includes(norm(s)), "חסר ב-Word: " + s);
  }
  assert.ok(paras.includes("התחלה: P1 " + dmsPt(res.area.pts[0])) && paras.includes("סוף: P4 " + dmsPt(res.area.pts[3])), "התחלה וסוף — פסקה לכל אחת");
  assert.ok(!/\(P\d+\)/.test(plain), "בלי סוגריים סביב P1/P4 (נשברים בכיווניות ב-Word)");
  // מעגל: הכותרות הרגילות
  const cz = await JSZip.loadAsync(await D.build(Object.assign({}, circ, { includeChecks: true, images: { aerial: img } }))), cparas = (await cz.file("word/document.xml").async("string")).split("</w:p>").map(plainOf).map(x => x.trim());
  assert.ok(cparas.includes("1. הנקודה") && !cparas.includes("1. הנתיב"), "מעגל: ״הנקודה״"); assert.ok(cparas.includes("מרחק מהנקודה") && !cparas.includes("מרחק מהציר"));
});

test("בדיקה חוזרת של נתיב: שורות זהות (נתיב; רוחב וגובה), כותרת ״מרחק מהציר״ ו״הנתיב״ גם בדף הבדיקות העדכני; Word תקין", async () => {
  const since = { banner: { text: "בדיקה חוזרת — לא צורף לבקשה" }, title: "שינויים מאז ההגשה", summary: "s", dates: [{ label: "נשלחה", value: "18.10.2026" }], sections: [{ title: "מכשולים", total: 1, rows: [{ statusLabel: "חדש", sevLabel: "", sev: "", id: "node/1", title: "תורן", lines: ["l"], dist: "10 מ׳" }] }] };
  const m = O.recheckDocxModel(res, data, cfg, since, { now });
  assert.deepEqual(m.recheck.identity.map(r => r[0]), ["הבקשה", "נתיב", "רוחב מכל צד וגובה", "נשלחה"]);
  assert.equal(m.recheck.identity[1][1], `4 נקודות · אורך ${(res.area.lengthM / 1000).toFixed(2)} ק״מ · P1 ${dmsPt(res.area.pts[0])} · P4 ${dmsPt(res.area.pts[3])}`);
  assert.equal(m.recheck.identity[2][1], "150 מ׳ מכל צד של הציר · גובה 80 מ׳ (262.5 רגל)");
  assert.deepEqual(m.recheck.sections[0].head, ["סטטוס", "פריט", "פירוט", "מרחק מהציר"]);
  assert.equal(m.pointHeading, "הנתיב"); assert.equal(m.itemsDistHead, "מרחק מהציר"); assert.equal(m.checkPoint, O.docxModel(res, data, cfg, {}).checkPoint);
  const z = await JSZip.loadAsync(await D.buildRecheck(m)), xml = await z.file("word/document.xml").async("string"), plain = plainOf(xml);
  assert.ok(wellFormed(xml)); const lint = xmllint(xml); if (lint !== null) assert.equal(lint, "", "xmllint: " + lint);
  assert.ok(plain.includes("מרחק מהציר") && !plain.includes("מרחק מהנקודה") && plain.includes("רוחב מכל צד וגובה") && !plain.includes("נקודת מרכז"));
  // מעגל: כמו תמיד (recheck.test.mjs / core.test.mjs מוודאים את הנוסח)
  const c = O.recheckDocxModel(C.analyze(baseInput, data, cfg, now), data, cfg, since, { now });
  assert.deepEqual(c.recheck.identity.map(r => r[0]), ["הבקשה", "נקודת מרכז", "רדיוס וגובה", "נשלחה"]); assert.ok(!("pointHeading" in c)); assert.deepEqual(c.recheck.sections[0].head, ["סטטוס", "פריט", "פירוט", "מרחק מהנקודה"]);
});

test("דיווח לגורמים נוספים: תגית המרחק של אתרי OSM בנתיב היא ״מהציר״ (במעגל ״מהנקודה״)", () => {
  const circ = C.analyze(baseInput, data, cfg, now);
  const tagsOf = r => PP.build(r, cfg, data).filter(x => x.src === "osm").map(x => x.tag);
  const rt = tagsOf(res), ct = tagsOf(circ);
  assert.ok(ct.length > 0 && ct.every(t => / מהנקודה$/.test(t)), JSON.stringify(ct));
  assert.ok(rt.length > 0 && rt.every(t => / מהציר$/.test(t)), JSON.stringify(rt));
  assert.ok(!PP.build(res, cfg, data).some(x => /מהנקודה/.test(x.tag)), "אין ״מהנקודה״ באף שורה");
});

test("נתיב: summaryModel, גבולות ופריטים — מרחק מהציר בלבד (res.R = W) ופריט שעל הציר נקרא ״בתוך השטח״", () => {
  const s = O.summaryModel(res, cfg); assert.ok(s.lines[0].startsWith("<b>נמצאו בסריקה:</b>")); assert.ok(!/מעגל|נקודה/.test(s.lines.join(" ")));
  const first = res.nearScan.items[0]; assert.equal(first.d, 0); assert.equal(O.itemText(first), first.n + ". " + first.title + " — בתוך השטח");
  assert.equal(O.isRoute(res), true); assert.equal(O.isRoute(C.analyze(baseInput, data, cfg, now)), false);
});

/* ================= תיקוני סקירה: מעבר עמוד של שדה 8 (Word / הדפסה), כיווניות שורת ההתחלה והסוף, טבעת 2W לא תקינה ב-KML, הגנה לעומק לשדה 8 ================= */
const P0 = new C.Proj(32.0991, 34.8166), llxy = xy => xy.map(q => P0.ll(q[0], q[1]));
const arcXY = (R, n) => Array.from({ length: n }, (_, i) => { const th = (Math.PI / 2) * i / (n - 1); return [R * Math.sin(th), R * (1 - Math.cos(th))]; });
const WIND = [[32.099128, 34.816617], [32.099362, 34.817104], [32.100102, 34.818354], [32.100246, 34.818863], [32.100138, 34.819689], [32.099994, 34.820738], [32.099849, 34.821819]];
// נתיבים תקינים (validateRoute: []) שטבעת ה-2W שלהם אינה תקינה (corridorRing(area, 2).simple === false): רבע מעגל בקוטר 250 מ׳ (10 נקודות, W=150), נתיב מתפתל (W=100), סיכת שיער (W=40), פנייה חדה (W=40)
const BAD2 = [["רבע מעגל R=250", llxy(arcXY(250, 10)), 150], ["מתפתל W=100", WIND, 100], ["סיכת שיער W=40", llxy([[0, 0], [500, 0], [500, 120], [0, 120]]), 40], ["פנייה חדה W=40", llxy([[0, 0], [500, 0], [-100, 150]]), 40]];
const routeOf = (pts, W) => ({ kind: "route", pts: C.roundPts(pts), halfWidth: W });
// מתוך XML של Word: רשימת השורות (w:tr) של הטבלה ה-n (מ-0), ובכל אחת אם היא cantSplit
const tableRows = (xml, n) => { const t = xml.split("<w:tbl>")[n + 1].split("</w:tbl>")[0]; return t.split("<w:tr>").slice(1).map(r => ({ cantSplit: r.split("</w:trPr>")[0].includes("<w:cantSplit/>"), text: plainOf(r) })); };

test("שדה 8 בנתיב מותר לו להישבר בין עמודים: המודל מסמן split ו-cls=f8route לשורה 8 בלבד, ובקובץ ה-Word רק שורה זו בלי cantSplit; מעגל — כל 17 השורות cantSplit וללא מפתחות חדשים", async () => {
  const m = O.docxModel(res, data, cfg, {}), c = O.docxModel(C.analyze(baseInput, data, cfg, now), data, cfg, {});
  assert.equal(m.rows.length, 17);
  m.rows.forEach(r => { if (r.n === 8) { assert.equal(r.split, true); assert.equal(r.cls, "f8route"); } else assert.deepEqual(Object.keys(r), ["n", "label", "sub", "html"], "שורה " + r.n); });
  c.rows.forEach(r => assert.deepEqual(Object.keys(r), ["n", "label", "sub", "html"], "מעגל: שורה " + r.n + " ללא split/cls"));
  const docXml = async mdl => (await JSZip.loadAsync(await D.build(mdl))).file("word/document.xml").async("string");
  const rt = tableRows(await docXml(m), 1), ct = tableRows(await docXml(c), 1);
  assert.equal(rt.length, 17); assert.equal(ct.length, 17);
  assert.ok(ct.every(r => r.cantSplit), "מעגל: כל השורות cantSplit");
  rt.forEach((r, i) => assert.equal(r.cantSplit, i !== 7, "נתיב: שורה " + (i + 1) + (i === 7 ? " (שדה 8) ניתנת לשבירה" : " cantSplit")));
  assert.ok(rt[7].text.includes("סגירה/הגבלה") && rt[7].text.includes("לפי סדר הטיסה"), "שורה 8 היא שדה 8");
});

const sofficeOk = (() => { const r = spawnSync("soffice", ["--version"], { encoding: "utf8", timeout: 60000 }); return !r.error && r.status === 0; })();
const pdfTool = (() => { const r = spawnSync("pdftotext", ["-v"], { encoding: "utf8" }); return !r.error; })();
// ממיר קובצי docx ל-PDF ב-LibreOffice (פרופיל זמני משלו — בלי התנגשות עם ריצות מקבילות); מחזיר {name: נתיב pdf} או null אם ההמרה נכשלה (סביבה)
const tmpDirs = []; after(() => tmpDirs.forEach(d => fs.rmSync(d, { recursive: true, force: true })));
function toPdfs(files) {
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR || "/tmp", "reqdocx-")), out = {}; tmpDirs.push(dir);
  for (const [k, b] of Object.entries(files)) fs.writeFileSync(path.join(dir, k + ".docx"), b);
  const r = spawnSync("soffice", ["-env:UserInstallation=file://" + path.join(dir, "profile"), "--headless", "--convert-to", "pdf", "--outdir", dir, ...Object.keys(files).map(k => path.join(dir, k + ".docx"))], { encoding: "utf8", timeout: 170000 });
  for (const k of Object.keys(files)) { const p = path.join(dir, k + ".pdf"); if (!fs.existsSync(p)) return null; out[k] = p; }
  return r.error ? null : out;
}
const pdfPage = (pdf, n, args) => spawnSync("pdftotext", [...(args || []), "-f", String(n), "-l", String(n), pdf, "-"], { encoding: "utf8" }).stdout;
const pdfPages = pdf => +(spawnSync("pdfinfo", [pdf], { encoding: "utf8" }).stdout.match(/Pages:\s+(\d+)/) || [0, 0])[1];
const bboxWords = html => [...html.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)].map(x => ({ x0: +x[1], y0: +x[2], x1: +x[3], y1: +x[4], t: x[5].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&apos;/g, "'") }));

test("Word (LibreOffice → PDF): נתיב של 5–8 נקודות — שדה 8 מתחיל בעמוד 1 (לא קופץ שלם לעמוד 2), והטופס לא מתארך מעבר למעגל + עמוד", { skip: !sofficeOk || !pdfTool ? "soffice / poppler לא מותקנים" : false, timeout: 200000 }, async () => {
  const files = {}, Ns = [5, 6, 7, 8];
  for (const N of Ns) {
    const pts = Array.from({ length: N }, (_, i) => [32.0991 + 60 * Math.sin(i / 1.5) / 111133, 34.8166 + i * 120 / 94400]);
    files["r" + N] = await D.build(O.docxModel(routeRes(pts, 50).res, data, cfg, { now, includeChecks: false, images: {} }));
  }
  files.circle = await D.build(O.docxModel(C.analyze(baseInput, data, cfg, now), data, cfg, { now, includeChecks: false, images: {} }));
  const pdfs = toPdfs(files); if (!pdfs) return;   // ההמרה נכשלה בסביבה: אין מה לאמת
  const circlePages = pdfPages(pdfs.circle);
  for (const N of Ns) {
    const p1 = pdfPage(pdfs["r" + N], 1);
    assert.ok(p1.includes("לפי סדר הטיסה"), "N=" + N + ": תחילת שדה 8 בעמוד 1");
    assert.ok(p1.split("\n").filter(Boolean).length >= 45, "N=" + N + ": עמוד 1 לא ריק ברובו: " + p1.split("\n").filter(Boolean).length + " שורות");
    assert.ok(pdfPages(pdfs["r" + N]) <= circlePages + 1, "N=" + N + ": " + pdfPages(pdfs["r" + N]) + " עמודים מול " + circlePages + " במעגל");
  }
  assert.ok(pdfPage(pdfs.circle, 1).includes("נ.צ. מרכזי") || pdfPage(pdfs.circle, 1).includes("מרכזי"), "מעגל: שדה 8 בעמוד 1 כמו תמיד");
});

test("דף הבדיקות בנתיב: התחלה וסוף בשתי שורות, כל אחת ״תווית: P# נ.צ.״ — בלי סוגריים ובלי מפריד אחרי הגוש הלטיני (ריצה לטינית אחת מבודדת)", async () => {
  const lines = O.docxModel(res, data, cfg, {}).checkPoint.split("\n");
  assert.equal(lines.length, 3); assert.ok(lines[0].startsWith("נתיב: 4 נקודות · אורך ") && /\(262\.5 רגל\)$/.test(lines[0]));
  const LRE = String.fromCharCode(0x202a), PDF = String.fromCharCode(0x202c), RLM = String.fromCharCode(0x200f);
  [[lines[1], "התחלה: ", "P1 " + dmsPt(res.area.pts[0])], [lines[2], "סוף: ", "P4 " + dmsPt(res.area.pts[3])]].forEach(([ln, label, latin]) => {
    assert.equal(ln, label + latin);
    const ts = [...D.runsOf(ln).matchAll(/<w:t xml:space="preserve">([^<]*)<\/w:t>/g)].map(x => x[1].replace(/&quot;/g, '"'));
    assert.deepEqual(ts, [label, LRE + latin + PDF + RLM], "ריצה עברית ואז ריצה לטינית אחת עטופה (LRE…PDF) — בלי ״ · ״ או סוגר בתוכה");
    assert.ok(!/[()·]/.test(ts[1]));
  });
  // ב-Word: פסקה נפרדת לכל שורה (בבדיקה חוזרת — אותו דף בדיקות)
  const paras = (await (await JSZip.loadAsync(await D.build(O.docxModel(res, data, cfg, { includeChecks: true })))).file("word/document.xml").async("string")).split("</w:p>").map(plainOf).map(x => x.trim());
  lines.forEach(l => assert.ok(paras.includes(l), "פסקה: " + l));
  const rc = O.recheckDocxModel(res, data, cfg, { banner: { text: "ב" }, dates: [], sections: [] }, { now }), rp = (await (await JSZip.loadAsync(await D.buildRecheck(rc))).file("word/document.xml").async("string")).split("</w:p>").map(plainOf).map(x => x.trim());
  lines.forEach(l => assert.ok(rp.includes(l), "בדיקה חוזרת — פסקה: " + l));
  // מעגל: שורה אחת כמו תמיד (אין \n)
  assert.ok(!O.docxModel(C.analyze(baseInput, data, cfg, now), data, cfg, {}).checkPoint.includes("\n"));
});

test("Word (LibreOffice → PDF): בדף הבדיקות ״התחלה: P1 …״ ו״סוף: P4 …״ נקראות נכון — התווית מימין והגוש הלטיני משמאלה בסדר P → קו רוחב → קו אורך, באותה שורה", { skip: !sofficeOk || !pdfTool ? "soffice / poppler לא מותקנים" : false, timeout: 200000 }, async () => {
  const pdfs = toPdfs({ chk: await D.build(O.docxModel(res, data, cfg, { now, includeChecks: true, images: {} })) }); if (!pdfs) return;
  let page = 0; for (let p = 1; p <= pdfPages(pdfs.chk); p++) if (pdfPage(pdfs.chk, p).includes("דף בדיקות")) { page = p; break; }
  assert.ok(page > 0, "דף הבדיקות נמצא");
  const words = bboxWords(pdfPage(pdfs.chk, page, ["-bbox"])), want = [["התחלה:", "P1", res.area.pts[0]], ["סוף:", "P4", res.area.pts[3]]];
  want.forEach(([label, pn, q]) => {
    const lab = words.find(w => w.t === [...label].reverse().join("")); assert.ok(lab, "מילה (pdftotext -bbox נותן עברית בסדר חזותי הפוך): " + label);
    const row = words.filter(w => Math.abs(w.y0 - lab.y0) < 3), at = t => row.find(w => w.t === t);
    const lat = at(C.dmsLat(q[0])), lon = at(C.dmsLon(q[1])), pw = at(pn);
    assert.ok(pw && lat && lon, label + ": כל מילות הגוש באותה שורה: " + row.map(w => w.t).join(" | "));
    assert.ok(pw.x0 < lat.x0 && lat.x0 < lon.x0 && lon.x1 <= lab.x0 + 1, label + ": סדר חזותי (משמאל לימין): " + [pw.t, lat.t, lon.t, lab.t].join(" ") + " " + [pw.x0, lat.x0, lon.x0, lab.x0]);
    assert.ok(!row.some(w => /[()·]/.test(w.t) && w !== lab), label + ": אין סוגר/מפריד תועה בשורה: " + row.map(w => w.t).join(" | "));
  });
});

test("KML של נתיב עם טבעת 2W לא תקינה (corridorRing(area,2).simple=false גם כשהנתיב עבר אימות): אין Placemark כתום, יש הערה ב-Document וב-Placemark הירוק, הירוק מלא, ה-KML תקין", () => {
  for (const [name, pts, W] of BAD2) {
    const a = routeOf(pts, W);
    assert.deepEqual(C.validateRoute({ area: a }, cfg), [], name + ": הנתיב עבר אימות"); assert.equal(C.corridorRing(a, 1).simple, true, name); assert.equal(C.corridorRing(a, 2).simple, false, name + ": טבעת ה-2W לא תקינה");
    const r = routeRes(pts, W), k = O.kml(r.res, r.data, cfg), lint = xmllint(k); if (lint !== null) assert.equal(lint, "", name + " xmllint: " + lint);
    assert.ok(wellFormed(k), name);
    const pm = k.split("<Placemark>").slice(1).map(x => x.split("</Placemark>")[0]);
    assert.equal(pm.filter(x => /<styleUrl>#orange<\/styleUrl>/.test(x)).length, 0, name + ": בלי פוליגון כתום (גאומטריה לא תקינה)");
    assert.ok(!k.includes("<innerBoundaryIs>") || !/<styleUrl>#orange/.test(k), name);
    const green = pm.filter(x => /<styleUrl>#green<\/styleUrl>/.test(x)); assert.equal(green.length, 1, name + ": הירוק נשאר");
    const note = k.match(/<description>(טבעת ה-2W[^<]*)<\/description>/); assert.ok(note, name + ": הערה"); assert.match(note[1], /אינה מצוירת בקובץ זה/);
    assert.ok(green[0].includes(note[1]), name + ": ההערה גם על הפוליגון הירוק");
    assert.ok(/<\/name>\s*<description>טבעת ה-2W/.test(k.split("<Style")[0]), name + ": description של ה-Document מיד אחרי ה-name ולפני הסגנונות (סדר הסכמה)");
    assert.equal(k.split("טבעת ה-2W (הכתומה) אינה מצוירת").length - 1, 2, name + ": הערה אחת ב-Document ואחת בירוק");
    assert.ok(pm.some(x => /^<name>ציר הנתיב/.test(x)) && pm.filter(x => /^<name>P\d+<\/name>/.test(x)).length === pts.length, name + ": ציר ונקודות נשארים");
    // כל שאר הפלטים בנויים בלי הנחה על טבעת ה-2W: שדה 8 (ירוק), מודל וקובץ Word, מייל
    const f = O.buildForm(r.res, cfg)[7].text; assert.ok(f.includes("הפוליגון מכיל את כל אזור הסגירה"), name);
    assert.ok(O.mail(r.res, cfg).body.includes("נתיב באורך")); assert.ok(O.docxModel(r.res, r.data, cfg, { includeChecks: true }).mapNote.includes("כתום: עד " + 2 * W + " מ׳ מהציר"), name + ": מקרא המפה נשאר (התמונות מציירות את הקפסולה המדויקת)");
  }
});

test("KML של נתיב רגיל (טבעת 2W תקינה): הפוליגון הכתום קיים ואין הערה; KML של מעגל — בלי description ב-Document", () => {
  const k = O.kml(res, data, cfg); assert.equal(C.corridorRing(res.area, 2).simple, true);
  assert.ok(/<styleUrl>#orange<\/styleUrl><Polygon>/.test(k) && !k.includes("אינה מצוירת בקובץ זה") && !/<\/name>\s*<description>/.test(k.split("<Style")[0]));
  const ck = O.kml(C.analyze(baseInput, data, cfg, now), data, cfg); assert.ok(!/<\/name>\s*<description>/.test(ck.split("<Style")[0]) && !ck.includes("אינה מצוירת בקובץ זה") && ck.includes("<styleUrl>#orange</styleUrl>"));
});

test("הגנה לעומק לשדה 8: ״הפוליגון מכיל את כל אזור הסגירה״ מודפס רק לנתיב שטבעתו תקינה (corridorRing(area,1).simple); נתיב עם simple=false נדחה כבר ב-validateInput ולכן לא מגיע לפלט", () => {
  const SENT = "הפוליגון מכיל את כל אזור הסגירה", c = Math.cos, sn = Math.sin, d2r = Math.PI / 180;
  const bad = [["קצה 10 מ׳ ואז פנייה של 130°", [[0, 0], [10, 0], [10 + 400 * c(130 * d2r), 400 * sn(130 * d2r)]], 50], ["סיכת שיער צפופה (רגליים 60 מ׳ זו מזו, W=40)", [[0, 0], [500, 0], [500, 60], [0, 60]], 40],
    ["S עם קטע אמצעי 60 מ׳, W=500", [[0, 0], [1500, 0], [1500 + 60 * c(0.7), 60 * sn(0.7)], [1500 + 60 * c(0.7) + 800 * c(-0.7), 60 * sn(0.7) + 800 * sn(-0.7)]], 500]];
  for (const [name, xy, W] of bad) {
    const a = routeOf(llxy(xy), W); assert.equal(C.corridorRing(a, 1).simple, false, name + ": simple=false");
    const inp = Object.assign({}, baseInput, { area: a, lat: C.routeInfo(a.pts).anchor[0], lon: C.routeInfo(a.pts).anchor[1] }); delete inp.radius;
    const errs = C.validateInput(inp, cfg); assert.ok(errs.some(e => e.field === "route" && /חד או צפוף/.test(e.msg)), name + ": נדחה ב-validateInput: " + JSON.stringify(errs.map(e => e.field)));
    // אילו הגיע בכל זאת (בקשה שנשמרה בכללים ישנים, בדיקה חוזרת): הטענה לא מודפסת, ובמקומה אזהרה
    const f8 = O.buildForm(C.analyze(inp, data, cfg, now), cfg)[7].text; assert.ok(!f8.includes(SENT), name + ": בלי הטענה"); assert.ok(f8.includes("אינו מכיל בהכרח את כל אזור הסגירה"), name + ": אזהרה");
  }
  // כל נתיב תקין (ואלה שבקובץ זה): simple=true והמשפט מודפס
  const good = [R1.res, routeRes([[32.0985, 34.8120], [32.0998, 34.8100]], 100).res, ...BAD2.map(([, pts, W]) => routeRes(pts, W).res)];
  good.forEach(r => { assert.equal(C.corridorRing(r.area, 1).simple, true); assert.ok(O.buildForm(r, cfg)[7].text.includes(SENT)); assert.ok(!O.buildForm(r, cfg)[7].text.includes("אינו מכיל בהכרח")); });
});

/* ===== שדה 8 ב-Word בנתיב: פסקה לכל שורה, וכל אסימון לטיני/מספרי בריצה משלו בכיוון מפורש (סידור הטקסט לבודק) ===== */
test("Word שדה 8 בנתיב: פסקה לכל שורה (נקודות P, פינות V, אורך ורוחב, אזורים), בלי <w:br/> ובלי ריצה שמערבבת עברית עם לטינית/ספרות", async () => {
  const model = O.docxModel(res, data, cfg, { now, includeChecks: false, images: {} }), xml = await (await JSZip.loadAsync(await D.build(model))).file("word/document.xml").async("string");
  const rows = xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g)[1].match(/<w:tr>[\s\S]*?<\/w:tr>/g), cell = rows[7].split("<w:tc>")[2];
  assert.ok(cell.includes("P1.") && cell.includes("V1."), "תנאי: זה תא שדה 8 של נתיב");
  assert.ok(!/<w:br\/>|<w:tab\/>|w:leader/.test(cell), "בלי שבירת שורה בתוך פסקה, בלי טאב ובלי קו מנחה");
  const ps = cell.split("<w:p>").slice(1), plain = p => p.replace(/<[^>]+>/g, "").replace(/[\u202a\u202c\u200f]/g, "").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&apos;/g, "'");
  const lines = f8().text.split("\n"); assert.equal(ps.length, lines.length, "פסקה לכל שורה של הטקסט שבמסך");
  assert.deepEqual(ps.map(p => plain(p).replace(/\s+/g, " ").trim()), lines.map(l => l.replace(/\s+/g, " ").trim()));
  const HEB = /[\u0590-\u05ff]/, LAT = /[A-Za-z0-9]/;
  ps.forEach(p => [...p.matchAll(/<w:r>(.*?)<\/w:r>/gs)].forEach(m => {
    const rtl = /<w:rtl\/>/.test(m[1]), body = ((m[1].match(/<w:t[^>]*>(.*?)<\/w:t>/s) || [, ""])[1]).replace(/[\u202a\u202c\u200f]/g, "");
    assert.ok(!(HEB.test(body) && LAT.test(body)), "ריצה מערבבת עברית ולטינית: " + body); if (HEB.test(body)) assert.ok(rtl, "עברית בלי rtl: " + body); if (LAT.test(body)) assert.ok(!rtl, "לטינית עם rtl: " + body);
  }));
  // כל נקודת נתיב: התווית P בראש הפסקה, אחריה קו הרוחב והאורך כאסימון DMS אחד ואחריו העשרוני כאסימון אחד שסדר הזוג (רוחב, אורך) בו נשמר
  PTS.forEach((q, i) => { const p = res.area.pts[i], para = ps.find(x => plain(x).startsWith("P" + (i + 1) + ".")); assert.ok(para, "פסקה לנקודה " + (i + 1)); assert.ok(para.includes(p[0] + ", " + p[1]), "הזוג העשרוני שלם ובסדר רוחב, אורך"); });
});

test("Word שדה 8: תא ארוך (יותר מ-40 שורות) מותר לפיצול בין עמודים, ושדות קצרים נשארים בלי פיצול (cantSplit)", async () => {
  const circ = C.analyze(baseInput, data, cfg, now), short = O.docxModel(circ, data, cfg, { now, includeChecks: false });
  const rowsOf = async mdl => (await (await JSZip.loadAsync(await D.build(mdl))).file("word/document.xml").async("string")).match(/<w:tbl>[\s\S]*?<\/w:tbl>/g)[1].match(/<w:tr>[\s\S]*?<\/w:tr>/g);
  assert.ok(short.rows[7].html.split("<br>").length <= 40 && !short.rows[7].split, "תנאי: תא קצר, בלי split"); const rs = await rowsOf(short);
  assert.ok(rs.every(r => /<w:cantSplit\/>/.test(r)), "תא שדה 8 קצר: כל השורות cantSplit כמו תמיד");
  // מעגל עם הרבה פריטים: יותר מ-40 שורות בתא — המודל מסמן split, וב-Word אין cantSplit בשורה זו בלבד
  const manual = Array.from({ length: 30 }, (_, i) => ({ name: "עגורן " + (i + 1), lat: 32.0995, lon: 34.8168 + i * 0.00001, heightM: 20 }));
  const big = O.docxModel(C.analyze(Object.assign({}, baseInput, { manualItems: manual }), data, cfg, now), data, cfg, { now, includeChecks: false });
  assert.ok(big.rows[7].html.split("<br>").length > 40 && big.rows[7].split === true, "תנאי: תא ארוך מסומן split: " + big.rows[7].html.split("<br>").length);
  const rl = await rowsOf(big); assert.ok(!/<w:cantSplit\/>/.test(rl[7]), "תא ארוך — בלי cantSplit"); assert.ok(rl.every((r, i) => i === 7 || /<w:cantSplit\/>/.test(r)), "שאר השדות לא השתנו");
});
