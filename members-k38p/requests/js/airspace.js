/* © 2026 הארגון הישראלי לרחפנים (ICD) — כל הזכויות שמורות · © 2026 Israel Drone Organization (ICD) — All rights reserved · LICENSE */
/* בדיקת מרחב אווירי מבוקר (CTR / ATZ / TMA / CTA) מול נתוני AIP ישראל (data/airspace.json) — קוד נקי (בלי DOM, בלי רשת, בלי מצב גלובלי): רץ בדפדפן וגם ב-Node.
   ReqAirspace.check({area, heightM, airfields}, data, opts) → airCheck לצריכה ב-ReqSora.autoDetect (בדיקת המרחב האווירי שם מחליפה את ההנחה השמרנית הגורפת).
   עקרונות (שמרנות בכל מקום; ספק ← "מבוקר"):
   • השטח הנבדק (עיגול R או נתיב ברוחב halfWidth = איחוד קפסולות) מוגדל במרווח בטיחות (ברירת מחדל 1,000 מ׳); חפיפה = מרחק 0, קרבה = מרחק עד המרווח.
   • רצפה על הקרקע (GND/SFC, או רצפה לא ידועה) נספרת בכל גובה. רצפה מעל פני הים (AMSL) נספרת כחפיפה בכל חפיפה לרוחב — אין נתוני גובה קרקע, ולכן אי אפשר להוכיח הפרדה אנכית;
     היחיד שמוכיח הפרדה הוא סף גלובלי (opts.terrainMaxFt, ברירת מחדל 9,500 רגל — הנקודה הגבוהה בישראל, אותו סף כמו ב-core.js): רצפה ≥ גובה הפעילות + הסף ← אין חפיפה. תקרות לעולם אינן מוציאות פריט.
   • פריט בלי גבול דיגיטלי (תרשים בלבד / צבאי / חלקי) מטופל בכלל קרבה: שדה תעופה/מנחת (OSM, res.airfields) במרחק עד proxyM (9,300 מ׳ = 5 NM) מקצה השטח ← מבוקר.
     פריט חלקי משתמש בחלק הידוע (עיגול / קודקודים מפורשים סגורים בקו ישר = "מקורב") ובנוסף בכלל הקרבה.
   • אין TMZ / RMZ / Mode-S Veil בישראל (AIP ENR 2.2 — NIL) ← modeS=false (רק כשהנתונים מצהירים tmz.status="none" והאזור בתוך כיסוי ה-AIP; אחרת modeS=null). שורת ההפניה (ENR 2.2 NIL) היא תמיד הנימוק הראשון, ונחשפת גם בנפרד ב-modeSRef.
   • כיסוי: הנתונים הם של AIP ישראל בלבד. אזור (כולו) שאינו בתוך מעטפת הכיסוי הגסה COVER (ישראל + יהודה ושומרון ועזה — בתוך ה-FIR — + שולי ים של 14–25 ק״מ) ← controlled לעולם אינו false (null, או true אם נמצא ממצא), modeS=null ופער "מחוץ לכיסוי ה-AIP של ישראל". בגבול היבשה יש רצועה מדודה (עד כ-3.7 ק״מ מקו המתאר של NE בירדן, 3.0 בלבנון; ראו COVER): נקודה זרה בתוכה עשויה לקבל covered=true ו-controlled=false — אין להתייחס אליה כסמכותית.
   • controlled=false נשען על רשימת שדות תעופה שמישה: airfields חסר/null/לא מערך/פגום ← null (המטפל חייב להעביר null כשהשאילתה הרחוקה של OSM נכשלה — לא []).
   • מחרוזות לתצוגה (clip) מנוטרלות מ-HTML (< > & " ' מוחלפים בתווים דומים בלתי מזיקים) — אך הצרכן חייב עדיין להשתמש ב-E()/textContent (HTML) וב-sClean (DOCX).
   • לעולם אינו זורק: קלט פגום ← {error, controlled:null, modeS:null, …} (null = "לא נבדק", ו-autoDetect מחיל הנחה שמרנית); נתונים פגומים ← אותו דבר, או הפריט הפגום מוחמר לבדיקת קרבה בלבד.
   דיוק גיאומטרי: היטל אזימוטלי שווה-מרחק על כדור היחידה, כשציר x מוכפל ב-N וציר y ב-M של WGS84 בנקודת המוצא (= מרכז השטח) — מרחק ממרכז ההיטל מדויק (ב-0.005%), ומרחק בין נקודות קרובות (עד כמה ק״מ) סוטה מ-Vincenty בפחות מ-0.015% × (מרחקן מהמרכז / 100 ק״מ): פחות מ-0.4 מ׳ ב-100 ק״מ, פחות מ-1 מ׳ ב-200 ק״מ (ראו הבדיקות מול Vincenty). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ReqAirspace = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const VERSION = "ReqAirspace 2";
  const DEFAULTS = Object.freeze({ marginM: 1000, proxyM: 9300, terrainMaxFt: 9500, airfieldScanM: 15000, staleDays: 120, proxyTypes: Object.freeze(["aerodrome", "heliport"]) });
  const LIMITS = Object.freeze({
    maxR: 100000, maxPts: 5000, maxAirfields: 20000, maxMarginM: 100000, maxHeightM: 100000, maxProxyOut: 20, maxItems: 500,
    cover: Object.freeze({ latMin: 29.0, latMax: 33.6, lonMin: 34.0, lonMax: 36.2 }),   // תחום הקלט המותר (ישראל והסביבה הקרובה); מחוץ לו אין נתונים ← שגיאה
    dataBox: Object.freeze({ latMin: 29, latMax: 34, lonMin: 34, lonMax: 36 })          // תחום הקודקודים המותר בקובץ הנתונים
  });
  const TYPES = ["CTR", "ATZ", "TMA", "CTA"];
  const M2FT = 3.28084, RAD = Math.PI / 180, EPS = 1e-6;
  const WGS_A = 6378137, WGS_E2 = 0.00669437999014133;
  const SOURCE_FALLBACK = "AIP ישראל";

  /* מעטפת כיסוי גסה של ה-AIP של ישראל, [קו רוחב, קו אורך], עם כיוון השעון (130 קודקודים, כ-34,900 קמ״ר): ישראל + יהודה ושומרון ועזה (כולם בתוך ה-FIR של תל אביב; ובתוך מעטפת אחת כי אין דרך לנתק את המובלעות) + שולי ים של 14.1–25.2 ק״מ מול החוף (נמדד מול קו החוף של NE).
     גזירה (סקריפט מחוץ לריפו; סבב 3): גבול היבשה = קו המתאר של ישראל ∪ פלסטין ב-Natural Earth 1:50m (נחלת הכלל) מורחב בשוליים — יעד תכנון ≥2.0 ק״מ מול ירדן, ≥1.5 לבנון, ≥1.0 סוריה ומצרים; מרווח מזערי נמדד מקו NE: ירדן ≥ 1.7 (ערבה ≥ 2.0), לבנון ≥ 1.4, גולן וחרמון ≥ 1.0, מצרים ≥ 1.08 (1.084 בקודקוד 30.431,34.525) — ובנוסף כל נקודת נתונים ישראלית שבמאגר בפנים ובמרווח: קודקודי פריטי AIP (ומעגליהם),
     מנחתי חקלאות, גבולות INPA ואזורי פמ״ת ≥ 0.5 ק״מ, מרחבי החיץ (buf) של INPA ≥ 0.3 ק״מ, ואזור הרחפנים הרשמי של ים המלח LLD42 ≥ 1.0 ק״מ (כל נקודה בו מכוסה גם בעיגול של 1,000 מ׳). המעטפת פשוטה (בלי חיתוך עצמי). הבדיקות מצמידות כל מספר שבהערה זו לגיאומטריה.
     היוצא מן הכלל היחיד בין נתוני המאגר: אזור הים LLP25 (תמר / ים טטיס, 16–23 ק״מ מול חוף עזה-אשקלון לפי NE) — 36 מתוך 73 קודקודיו מחוץ למעטפת (עד 6.3 ק״מ). ערי ישראל בפנים; ערים/ים זרים (עמאן, עקבה, סיני, לבנון, סוריה, ים מול עזה) בחוץ, כולם ≥ 2.1 ק״מ מחוץ לקצה.
     רוחב הרצועה בגבול היבשה — מדוד, לא משוער: המרחק המרבי של שפת המעטפת מקו המתאר הישראלי של Natural Earth, שהוא עצמו מדויק רק ל-1–3 ק״מ (בנתוני המאגר עצמם הגבול עם ירדן באזור אילת נמצא 3.0 ק״מ מזרחית לקו NE, ולכן חלק מהרצועה הוא שגיאת NE ולא שטח זר):
     ערבה / ירדן ≤ 3.7 ק״מ (29.896,35.092 — מעוגן בקודקוד הגבול הרשמי של CTR אילת ב-AIP), עמק הירדן והירמוך ≤ 3.0, לבנון ≤ 3.0 (33.11,35.31), גולן וחרמון ≤ 2.4, מצרים (נגב/סיני) ≤ 1.6, ים המלח ≤ 5.3 (NE משייך את כל האגם לירדן; LLD42 עצמו מגיע 4.0 ק״מ מקו החוף הישראלי של NE).
     לפני התיקון (אותה מדידה): ערבה 6.0, עמק הירדן 4.5, לבנון 4.4, גולן 3.5, מצרים 1.7, ים המלח 3.4 — אך LLD42 נשאר בחוץ.
     המשמעות: נקודה זרה בתוך הרצועה (למשל טאבה, 0.8 ק״מ בפנים) מקבלת covered:true ו-modeS:false, ו-controlled:false כשאין פגיעה בפריט AIP ואין שדה תעופה בקרבה (ורשימת השדות תקינה) — כלומר "לא מבוקר" שגוי למרחב זר; טאבה מקבלת controlled:true רק בגלל פגיעה ב-CTR אילת.
     לכן אין להתייחס לרצועה כסמכותית: המעטפת מונעת קביעת "לא מבוקר" רחוק מישראל בלבד ואינה מבחינה בין שני צדי הגבול בתוך כ-3–5 ק״מ ממנו. */
  const COVER = Object.freeze([
    [33.105, 34.85], [33.105, 35.121], [33.105, 35.248], [33.103, 35.271], [33.103, 35.288], [33.109, 35.295], [33.107, 35.31],
    [33.094, 35.323], [33.094, 35.413], [33.133, 35.479], [33.26, 35.516], [33.29, 35.579], [33.286, 35.592], [33.279, 35.605],
    [33.327, 35.689], [33.358, 35.74], [33.406, 35.805], [33.431, 35.833], [33.429, 35.853], [33.422, 35.859], [33.406, 35.857],
    [33.361, 35.828], [33.319, 35.804], [33.278, 35.804], [33.245, 35.817], [33.209, 35.827], [33.2, 35.84], [33.159, 35.846],
    [33.124, 35.833], [33.09, 35.858], [33.065, 35.862], [33.032, 35.868], [32.982, 35.879], [32.949, 35.902], [32.935, 35.897],
    [32.872, 35.856], [32.816, 35.845], [32.744, 35.81], [32.726, 35.81], [32.715, 35.797], [32.707, 35.733], [32.683, 35.681],
    [32.673, 35.666], [32.664, 35.622], [32.644, 35.609], [32.628, 35.594], [32.437, 35.578], [32.328, 35.583], [32.251, 35.596],
    [32.222, 35.593], [32.105, 35.559], [32.051, 35.556], [31.91, 35.564], [31.782, 35.582], [31.753, 35.58], [31.656, 35.518],
    [31.508, 35.479], [31.301, 35.438], [31.22, 35.427], [31.128, 35.46], [31.097, 35.456], [31.074, 35.462], [31.039, 35.439],
    [30.96, 35.432], [30.951, 35.42], [30.946, 35.401], [30.84, 35.346], [30.829, 35.331], [30.769, 35.308], [30.746, 35.3],
    [30.728, 35.298], [30.712, 35.287], [30.694, 35.27], [30.62, 35.241], [30.603, 35.237], [30.558, 35.216], [30.542, 35.214],
    [30.517, 35.195], [30.459, 35.176], [30.41, 35.168], [30.364, 35.174], [30.36, 35.178], [30.344, 35.176], [30.337, 35.167],
    [30.172, 35.159], [30.136, 35.165], [29.985, 35.101], [29.976, 35.099], [29.963, 35.088], [29.942, 35.084], [29.9, 35.084],
    [29.896, 35.092], [29.886, 35.086], [29.873, 35.072], [29.857, 35.074], [29.851, 35.072], [29.823, 35.059], [29.803, 35.055],
    [29.689, 35.028], [29.642, 35.024], [29.617, 35.009], [29.545, 34.995], [29.523, 34.978], [29.498, 34.974], [29.449, 34.946],
    [29.449, 34.88], [29.46, 34.882], [29.476, 34.892], [29.487, 34.886], [29.492, 34.886], [29.579, 34.85], [29.954, 34.73],
    [30.215, 34.633], [30.431, 34.525], [30.444, 34.516], [30.568, 34.486], [30.738, 34.423], [30.815, 34.393], [31.047, 34.293],
    [31.278, 34.205], [31.31, 34.186], [31.299, 34.161], [31.33, 34.04], [31.49, 34.12], [31.6, 34.21], [31.9, 34.41],
    [32.2, 34.53], [32.62, 34.65], [32.83, 34.74], [32.97, 34.81]
  ].map(q => Object.freeze(q)));

  const isNum = v => typeof v === "number" && isFinite(v);
  // תווי HTML מיוחדים ← תווים דומים בלתי מזיקים (כולם ניטרליים בכיוון הטקסט); אינו תחליף ל-E()/textContent אצל הצרכן
  const HTML_LOOK = { "<": "\u2039", ">": "\u203a", "&": "\uff06", "\"": "\u201d", "'": "\u2019" };
  // טקסט בטוח לתצוגה: בלי תווי בקרה ותווי כיוון (RLO וכד׳), בלי < > & " ', רווחים מכווצים, חתוך לאורך נתון
  const clip = (s, n) => { const t = String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/[<>&"']/g, c => HTML_LOOK[c]).replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, Math.max(0, n - 1)) + "…" : t; };
  const fmtInt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fmtDist = m => (m < 1000 ? fmtInt(m) + " מ׳" : (Math.round(m / 100) / 10).toFixed(1) + " ק״מ");
  const uniq = arr => arr.filter((x, i) => arr.indexOf(x) === i);

  /* ================= גיאומטריה ================= */
  // היטל אזימוטלי שווה-מרחק על כדור היחידה סביב (lat0,lon0); x מוכפל ב-N ו-y ב-M של האליפסואיד בנקודת המוצא — כך המרחק המקומי בכל כיוון נכון (ds² = (M·dφ)² + (N·cosφ·dλ)²)
  function makeProj(lat0, lon0) {
    const p0 = lat0 * RAD, s0 = Math.sin(p0), c0 = Math.cos(p0), w = Math.sqrt(1 - WGS_E2 * s0 * s0);
    const N = WGS_A / w, M = (WGS_A * (1 - WGS_E2)) / (w * w * w);
    return function (lat, lon) {
      const p = lat * RAD, dl = (lon - lon0) * RAD, sp = Math.sin(p), cp = Math.cos(p), cd = Math.cos(dl);
      const X = cp * Math.sin(dl), Y = c0 * sp - s0 * cp * cd, Z = s0 * sp + c0 * cp * cd, h = Math.hypot(X, Y);
      const k = h < 1e-14 ? 1 : Math.atan2(h, Z) / h;
      return [N * k * X, M * k * Y];
    };
  }
  function ptSegDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    let t = L > 0 ? ((px - ax) * dx + (py - ay) * dy) / L : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }
  const orient = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  // מרחק בין שני קטעים: 0 בחיתוך (גם נגיעה/חפיפה קולינארית), אחרת הקטן מבין ארבעת מרחקי הקצוות
  function segSegDist(ax, ay, bx, by, cx, cy, dx, dy) {
    const o1 = orient(ax, ay, bx, by, cx, cy), o2 = orient(ax, ay, bx, by, dx, dy), o3 = orient(cx, cy, dx, dy, ax, ay), o4 = orient(cx, cy, dx, dy, bx, by);
    if (o1 * o2 < 0 && o3 * o4 < 0) return 0;
    return Math.min(ptSegDist(ax, ay, cx, cy, dx, dy), ptSegDist(bx, by, cx, cy, dx, dy), ptSegDist(cx, cy, ax, ay, bx, by), ptSegDist(dx, dy, ax, ay, bx, by));
  }
  function pointInRing(x, y, ring) {   // קרן אופקית (even-odd); נקודה על הקצה — ראו distPointRing
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function distPointRing(x, y, ring) {   // 0 בתוך הפוליגון או על שפתו
    let m = Infinity;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) m = Math.min(m, ptSegDist(x, y, ring[j][0], ring[j][1], ring[i][0], ring[i][1]));
    return m < EPS || pointInRing(x, y, ring) ? 0 : m;
  }
  function distLineRing(line, ring) {   // הקו השבור מול הפוליגון: 0 אם קודקוד בפנים או חיתוך; אחרת המרחק הקטן בין קטע לצלע
    for (let i = 0; i < line.length; i++) if (pointInRing(line[i][0], line[i][1], ring)) return 0;
    let m = Infinity;
    for (let s = 0; s + 1 < line.length; s++) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        m = Math.min(m, segSegDist(line[s][0], line[s][1], line[s + 1][0], line[s + 1][1], ring[j][0], ring[j][1], ring[i][0], ring[i][1]));
        if (m < EPS) return 0;
      }
    }
    return m;
  }
  function distLinePoint(line, x, y) {
    let m = Infinity;
    for (let s = 0; s + 1 < line.length; s++) m = Math.min(m, ptSegDist(x, y, line[s][0], line[s][1], line[s + 1][0], line[s + 1][1]));
    return m;
  }
  // האם כל הקו/הנקודה בתוך הטבעת ובמרחק ≥ W מכל צלע שלה (כלומר השטח המורחב ב-W כולו בפנים): כל הקודקודים בפנים, ואין צלע במרחק < W (חיתוך = 0)
  function insideWithClearance(pts, ring, W) {
    for (let i = 0; i < pts.length; i++) if (!pointInRing(pts[i][0], pts[i][1], ring)) return false;
    for (let j = ring.length - 1, i = 0; i < ring.length; j = i++) {
      const ax = ring[j][0], ay = ring[j][1], bx = ring[i][0], by = ring[i][1];
      if (pts.length === 1) { if (ptSegDist(pts[0][0], pts[0][1], ax, ay, bx, by) < W) return false; continue; }
      for (let s = 0; s + 1 < pts.length; s++) if (segSegDist(pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1], ax, ay, bx, by) < W) return false;
    }
    return true;
  }

  /* ---------- בדיקת תקינות פוליגון [[lat,lon],…] (פתוח או סגור; משמש גם את הבדיקות) ---------- */
  const inBox = (la, lo, b) => isNum(la) && isNum(lo) && la >= b.latMin && la <= b.latMax && lo >= b.lonMin && lo <= b.lonMax;
  // רשימת קודקודים בלי הקודקוד הסוגר (אם קיים), או null כשהמבנה פגום / קודקוד מחוץ לתחום
  function normRing(pts) {
    if (!Array.isArray(pts) || pts.length < 3 || pts.length > 500) return null;
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i];
      if (!Array.isArray(q) || q.length !== 2 || !inBox(q[0], q[1], LIMITS.dataBox)) return null;
      out.push([q[0], q[1]]);
    }
    const f = out[0], l = out[out.length - 1];
    if (f[0] === l[0] && f[1] === l[1]) out.pop();
    return out.length >= 3 ? out : null;
  }
  // קודי בעיות: dup (שני קודקודים עוקבים זהים, כולל האחרון והראשון) | area (שטח מחוץ ל-0.05–5,000 קמ״ר) | self_intersect | spike (קיפול של 180°)
  function ringProblems(ring) {
    const out = [], n = ring.length;
    for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; if (a[0] === b[0] && a[1] === b[1]) { out.push("dup"); break; } }
    let la = 0, lo = 0;
    ring.forEach(q => { la += q[0]; lo += q[1]; });
    const P = makeProj(la / n, lo / n), xy = ring.map(q => P(q[0], q[1]));
    let a2 = 0;
    for (let i = 0; i < n; i++) { const p = xy[i], q = xy[(i + 1) % n]; a2 += p[0] * q[1] - q[0] * p[1]; }
    const km2 = Math.abs(a2) / 2e6;
    if (!(km2 >= 0.05 && km2 <= 5000)) out.push("area");
    let crossed = false;
    for (let i = 0; i < n && !crossed; i++) {
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;   // צלעות סמוכות (האחרונה והראשונה)
        if (segSegDist(xy[i][0], xy[i][1], xy[i + 1][0], xy[i + 1][1], xy[j][0], xy[j][1], xy[(j + 1) % n][0], xy[(j + 1) % n][1]) < 1e-3) { crossed = true; break; }
      }
    }
    if (crossed) out.push("self_intersect");
    for (let i = 0; i < n; i++) {
      const a = xy[(i + n - 1) % n], b = xy[i], c = xy[(i + 1) % n], ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
      const cr = ux * vy - uy * vx, dt = ux * vx + uy * vy, lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
      if (lu > 0 && lv > 0 && Math.abs(cr) <= 2e-3 * lu * lv && dt < 0) { out.push("spike"); break; }
    }
    return out;
  }
  const ringAreaKm2 = ring => {
    const n = ring.length; let la = 0, lo = 0;
    ring.forEach(q => { la += q[0]; lo += q[1]; });
    const P = makeProj(la / n, lo / n), xy = ring.map(q => P(q[0], q[1]));
    let a2 = 0;
    for (let i = 0; i < n; i++) { const p = xy[i], q = xy[(i + 1) % n]; a2 += p[0] * q[1] - q[0] * p[1]; }
    return Math.abs(a2) / 2e6;
  };

  /* ================= נתונים ================= */
  function prepItem(it) {
    if (!it || typeof it !== "object") return { bad: "item" };
    const id = typeof it.id === "string" && it.id.length > 0 && it.id.length <= 80 ? clip(it.id, 80) : null;   // מזהה בטוח לתצוגה (HTML-ניטרול); ריק אחרי הניקוי ← פריט פגום
    if (!id) return { bad: "id" };
    if (TYPES.indexOf(it.type) < 0) return { id, bad: "type" };
    const he = typeof it.he === "string" && it.he ? clip(it.he, 40) : "", nameEn = typeof it.name === "string" && it.name ? clip(it.name, 100) : id;
    const f = it.floor, c = it.ceiling;
    const ground = !(f && typeof f === "object" && f.datum === "AMSL" && isNum(f.ft) && f.ft >= 0);   // רצפה חסרה/פגומה/לא ידועה ← קרקע (שמרני)
    const floorFt = ground ? 0 : f.ft, ceilFt = c && typeof c === "object" && isNum(c.ft) && c.ft >= 0 ? c.ft : null;
    let geo = { kind: "none" };
    const problems = [];
    if (it.polygon != null) { const r = normRing(it.polygon); if (!r || ringProblems(r).length) problems.push("polygon"); else geo = { kind: "polygon", ring: r }; }
    if (geo.kind === "none" && it.circle != null) {
      const k = it.circle;
      if (k && typeof k === "object" && inBox(k.lat, k.lon, LIMITS.dataBox) && isNum(k.r_m) && k.r_m > 0 && k.r_m <= 50000) geo = { kind: "circle", lat: k.lat, lon: k.lon, r: k.r_m };
      else problems.push("circle");
    }
    if (geo.kind === "none" && it.partial_points != null) { const r = normRing(it.partial_points); if (!r || ringProblems(r).length) problems.push("partial_points"); else geo = { kind: "approx", ring: r }; }
    const partial = it.partial === true || geo.kind === "approx";
    return { item: { id, type: it.type, he, nameEn, label: he ? it.type + " " + he : nameEn, cls: typeof it.class === "string" ? clip(it.class, 80) : null, ground, floorFt, ceilFt, geo, partial, page: isNum(it.src && it.src.page) ? it.src.page : null, pageDate: it.src && typeof it.src.page_date === "string" ? clip(it.src.page_date, 40) : "" }, problems };
  }
  // מחזיר {ok:false} כשהקובץ אינו שמיש בכלל (אין items); פריט פגום לא מפיל את הכול — הוא מדווח ב-problems ומוחמר ל"בלי גיאומטריה"
  function prepareData(data) {
    if (!data || typeof data !== "object" || !Array.isArray(data.items) || data.items.length === 0 || data.items.length > LIMITS.maxItems) return { ok: false };
    const items = [], problems = [];
    data.items.forEach(raw => {
      const r = prepItem(raw);
      if (r.bad) { problems.push({ id: r.id || null, code: r.bad }); return; }
      r.problems.forEach(p => problems.push({ id: r.item.id, code: p }));
      items.push(r.item);
    });
    if (!items.length) return { ok: false };
    const stats = { items: items.length, polygon: 0, circle: 0, approx: 0, none: 0, partial: 0 };
    items.forEach(it => { stats[it.geo.kind]++; if (it.partial) stats.partial++; });
    const tmz = data.tmz && typeof data.tmz === "object" ? data.tmz : null;
    const fetchedMs = typeof data.fetched === "string" ? Date.parse(data.fetched) : NaN;
    return {
      ok: true, items, problems, stats,
      tmzNone: !!tmz && tmz.status === "none", tmzRef: tmz && typeof tmz.ref === "string" ? clip(tmz.ref, 80) : "",
      source: typeof data.edition === "string" && data.edition ? clip(data.edition, 120) : SOURCE_FALLBACK,
      fetchedMs: isFinite(fetchedMs) ? fetchedMs : NaN,
      standing: Array.isArray(data.standing_gaps) ? data.standing_gaps.filter(x => typeof x === "string" && x).slice(0, 3).map(x => clip(x, 300)) : []
    };
  }
  // בדיקת תקינות מלאה של קובץ הנתונים (לבדיקות ולכלי תחזוקה): [{id, code}] — ריק = תקין
  function validateData(data) {
    const p = prepareData(data);
    return p.ok ? p.problems : [{ id: null, code: "data" }];
  }

  /* ================= קלט ·dce3f1· ================= */
  function readOpts(o) {
    o = o && typeof o === "object" ? o : {};
    const num = (v, def, lo, hi) => (isNum(v) && v >= lo && v <= hi ? v : def);
    return {
      marginM: num(o.marginM, DEFAULTS.marginM, 0, LIMITS.maxMarginM), proxyM: num(o.proxyM, DEFAULTS.proxyM, 0, LIMITS.maxMarginM),
      terrainMaxFt: num(o.terrainMaxFt, DEFAULTS.terrainMaxFt, 0, 1e6), airfieldScanM: num(o.airfieldScanM, DEFAULTS.airfieldScanM, 1, 1e7), staleDays: num(o.staleDays, DEFAULTS.staleDays, 0, 36500),
      nowMs: isNum(o.nowMs) ? o.nowMs : NaN, ignoreInactive: o.proxyIgnoreInactive === true,
      proxyTypes: Array.isArray(o.proxyTypes) ? o.proxyTypes.filter(t => typeof t === "string").slice(0, 10) : DEFAULTS.proxyTypes
    };
  }
  // מחזיר {area} או {error}. area: {kind:'circle', lat, lon, R, W:R} | {kind:'route', pts, W}
  function readArea(a) {
    if (!a || typeof a !== "object") return { error: "bad_input" };
    const C = LIMITS.cover;
    if (a.kind === "circle") {
      if (!isNum(a.lat) || !isNum(a.lon) || !isNum(a.R) || !(a.R > 0) || a.R > LIMITS.maxR) return { error: "bad_input" };
      if (!inBox(a.lat, a.lon, C)) return { error: "out_of_coverage" };
      return { area: { kind: "circle", lat: a.lat, lon: a.lon, W: a.R } };
    }
    if (a.kind === "route") {
      if (!Array.isArray(a.pts) || a.pts.length < 2 || a.pts.length > LIMITS.maxPts || !isNum(a.halfWidth) || !(a.halfWidth > 0) || a.halfWidth > LIMITS.maxR) return { error: "bad_input" };
      const pts = [];
      for (let i = 0; i < a.pts.length; i++) {
        const q = a.pts[i];
        if (!Array.isArray(q) || q.length < 2 || !isNum(q[0]) || !isNum(q[1])) return { error: "bad_input" };
        if (!inBox(q[0], q[1], C)) return { error: "out_of_coverage" };
        pts.push([q[0], q[1]]);
      }
      return { area: { kind: "route", pts, W: a.halfWidth } };
    }
    return { error: "bad_input" };
  }

  /* ================= תוצאה ================= */
  const MSG = {
    bad_input: "קלט בדיקת המרחב האווירי אינו תקין — המרחב לא נבדק.",
    out_of_coverage: "האזור מחוץ לכיסוי ה-AIP של ישראל — המרחב האווירי לא נבדק.",
    bad_data: "קובץ נתוני המרחב האווירי חסר או פגום — המרחב לא נבדק.",
    internal: "שגיאה פנימית בבדיקת המרחב האווירי — המרחב לא נבדק."
  };
  const COVER_GAP = "האזור מחוץ לכיסוי ה-AIP של ישראל — נתוני המרחב האווירי אינם חלים עליו, ולכן לא נקבע אם הוא מבוקר.";
  const COVER_REASON = "האזור מחוץ לכיסוי ה-AIP של ישראל — קיום TMZ / Mode-S Veil והסיווג של המרחב האווירי שלו לא נקבעו.";
  // תוצאת כשל: מבנה airCheck תקין עם null ("לא נבדק") — צרכן שמרני (autoDetect) מחיל הנחה שמרנית; error מציין את הסיבה
  function fail(code, source) {
    return { ok: false, error: code, message: MSG[code] || MSG.internal, controlled: null, groundLevel: null, modeS: null, modeSRef: "", covered: code === "out_of_coverage" ? false : null, tmz: [], ctr: [], atz: [], tma: [], nearMargin: [], proxy: [], excluded: [], reasons: [MSG[code] || MSG.internal], gaps: [MSG[code] || MSG.internal], complete: false, lowerFtAgl: null, source: source || SOURCE_FALLBACK, marginM: null, proxyM: null, terrainMaxFt: null, stats: null, hint: "" };
  }
  const vertTxt = r => (r.ground ? (r.ceilFt != null ? "קרקע–" + fmtInt(r.ceilFt) + " רגל" : "מהקרקע") : "מ-" + fmtInt(r.floorFt) + " רגל AMSL");
  // רשימה קצרה: עד cap טקסטים שונים (בסדר המופע), ואז "ועוד N" אחד — N = כל שאר הרשומות (כולל כפילויות של אותו טקסט), כך שהסכום ברור
  const listText = (arr, fn, cap) => {
    const groups = [], at = new Map();
    arr.forEach(x => { const t = fn(x); if (!at.has(t)) { at.set(t, groups.length); groups.push({ t, n: 0 }); } groups[at.get(t)].n++; });
    const shown = groups.slice(0, cap), used = shown.reduce((s, g) => s + g.n, 0);
    return shown.map(g => g.t).join("; ") + (arr.length > used ? " ועוד " + (arr.length - used) : "");
  };

  function checkImpl(input, data, opts) {
    const o = readOpts(opts);
    if (!input || typeof input !== "object") return fail("bad_input");
    const ar = readArea(input.area);
    if (ar.error) return fail(ar.error);
    const prep = prepareData(data);
    if (!prep.ok) return fail("bad_data");
    const area = ar.area, W = area.W;
    // הפערים נאספים בקבוצות לפי חשיבות, וה-slice(0,10) הסופי חותך את הזנב: כיסוי ← קלט ← נתונים ← פערים קבועים של הנתונים ← תיאור מרחבים ← TMZ
    const gInput = [];

    // גובה הפעילות: משמש רק להוכחת הפרדה אנכית (סף גלובלי); חסר/פגום ← אין הוכחה
    const hv = input.heightM, heightM = isNum(hv) && hv >= 0 && hv <= LIMITS.maxHeightM ? hv : null, hint = typeof input.hint === "string" ? clip(input.hint, 80) : "";
    const topFt = heightM == null ? null : heightM * M2FT;
    if (heightM == null) gInput.push("גובה הפעילות חסר או לא תקין — לא נבדקה הפרדה אנכית מרצפות מעל פני הים.");

    // שדות תעופה (קרבה): רשימה חסרה/פגומה ← הכלל לא נבדק (controlled לא יהיה false). המטפל מעביר null (לא []) כשהשאילתה הרחוקה של OSM נכשלה.
    // הלולאה היא לפי אינדקס (לא forEach) כדי שחור במערך דליל (new Array(n)) ייספר כרשומה פגומה ולא יידלג
    let afOk = true, afBad = 0;
    const proxy = [];
    if (!Array.isArray(input.airfields) || input.airfields.length > LIMITS.maxAirfields) { afOk = false; gInput.push("נתוני שדות התעופה חסרים או לא תקינים — קרבה לשדה תעופה לא נבדקה."); }
    else {
      const list = input.airfields;
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (!a || typeof a !== "object" || !isNum(a.d) || a.d < 0) { afBad++; continue; }
        const type = typeof a.type === "string" ? a.type : "";
        if (o.proxyTypes.indexOf(type) < 0) continue;
        if (a.inactive === true && o.ignoreInactive) continue;
        const edge = Math.max(0, a.d - W);
        if (edge > o.proxyM) continue;
        proxy.push({ id: typeof a.id === "string" ? clip(a.id, 40) : "", name: clip((typeof a.name === "string" && a.name) || (typeof a.icao === "string" && a.icao) || "", 60) || "ללא שם", icao: typeof a.icao === "string" ? clip(a.icao, 8) : "", type, d: Math.round(a.d), edgeM: Math.round(edge), inactive: a.inactive === true });
      }
      if (afBad) { afOk = false; gInput.push(afBad + " רשומות שדה תעופה פגומות הושמטו מבדיקת הקרבה."); }
    }
    proxy.sort((x, y) => x.edgeM - y.edgeM || (x.name < y.name ? -1 : x.name > y.name ? 1 : 0));
    const proxyAll = proxy.slice();   // כל הממצאים (לנימוק: "ועוד N" אחד מכל המספר); ברשימת התוצאה — רק LIMITS.maxProxyOut הראשונים
    proxy.length = Math.min(proxy.length, LIMITS.maxProxyOut);
    const scanGap = afOk && W + o.proxyM > o.airfieldScanM;
    if (scanGap) gInput.push("רשימת השדות מכסה " + fmtDist(o.airfieldScanM) + " מציר האזור; שדה במרחק הקרבה (" + fmtDist(o.proxyM) + " מהקצה) עשוי שלא להופיע בה.");

    // היטל סביב מרכז השטח: עיגול — מרכזו; נתיב — מרכז תיבת הגבולות
    let la0, lo0;
    if (area.kind === "circle") { la0 = area.lat; lo0 = area.lon; }
    else { const la = area.pts.map(q => q[0]), lo = area.pts.map(q => q[1]); la0 = (Math.min.apply(null, la) + Math.max.apply(null, la)) / 2; lo0 = (Math.min.apply(null, lo) + Math.max.apply(null, lo)) / 2; }
    const P = makeProj(la0, lo0), line = area.kind === "route" ? area.pts.map(q => P(q[0], q[1])) : null;
    // כיסוי: כל השטח (כולל רוחבו W) בתוך מעטפת הכיסוי; מחוץ לה אין קביעה "לא מבוקר" ואין קביעה על Mode-S
    const covered = insideWithClearance(line || [[0, 0]], COVER.map(q => P(q[0], q[1])), W);

    const overlap = [], near = [], excluded = [];
    prep.items.forEach(it => {
      const g = it.geo;
      if (g.kind === "none") return;
      let core;
      if (g.kind === "circle") {
        const c = P(g.lat, g.lon);
        core = (line ? distLinePoint(line, c[0], c[1]) : Math.hypot(c[0], c[1])) - g.r;
      } else {
        const ring = g.ring.map(q => P(q[0], q[1]));
        core = line ? distLineRing(line, ring) : distPointRing(0, 0, ring);
      }
      let d = core - W;
      if (!(d >= EPS)) d = 0;
      if (d > o.marginM) return;
      const rec = { id: it.id, type: it.type, name: it.label, nameEn: it.nameEn, he: it.he, cls: it.cls, floorFt: it.floorFt, ceilFt: it.ceilFt, ground: it.ground, edgeM: d === 0 ? 0 : Math.max(1, Math.round(d)), approx: g.kind === "approx", partial: it.partial, page: it.page, pageDate: it.pageDate };
      if (!it.ground && topFt != null && it.floorFt >= topFt + o.terrainMaxFt) { excluded.push({ id: it.id, type: it.type, name: it.label, edgeM: rec.edgeM, floorFt: it.floorFt, reason: "floor_above_terrain" }); return; }
      (d === 0 ? overlap : near).push(rec);
    });
    const byDist = (x, y) => x.edgeM - y.edgeM || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0);
    overlap.sort(byDist); near.sort(byDist); excluded.sort(byDist);
    const ctr = overlap.filter(r => r.type === "CTR"), atz = overlap.filter(r => r.type === "ATZ"), tma = overlap.filter(r => r.type === "TMA" || r.type === "CTA");

    const hit = overlap.length > 0 || near.length > 0 || proxy.length > 0;
    const groundHit = overlap.some(r => r.ground) || near.some(r => r.ground) || proxy.length > 0;
    const dataOk = prep.problems.length === 0;
    // "false" הוא קביעה חיובית: רק כשהאזור כולו בכיסוי, הנתונים תקינים, רשימת השדות שמישה וסורקת עד מרחק הקרבה. ממצא חיובי (true) תקף גם מחוץ לכיסוי (שמרני)
    const controlled = hit ? true : (covered && dataOk && afOk && !scanGap ? false : null);
    const complete = covered && dataOk && afOk && !scanGap && prep.stats.none === 0 && prep.stats.partial === 0;
    const modeS = prep.tmzNone && covered ? false : null;

    /* --- נימוקים (עובדות בלבד; עד 4 שורות). שורת ה-TMZ / Mode-S (הפניית ENR 2.2 NIL) היא תמיד הראשונה — צרכן ששומר רק N שורות ראשונות שומר את ההפניה --- */
    const modeSLine = !covered ? COVER_REASON : prep.tmzNone ? "אין מרחב TMZ, RMZ או Mode-S Veil בישראל (" + (prep.tmzRef || SOURCE_FALLBACK) + ")." : "קיום TMZ / Mode-S Veil אינו מצוין בנתוני המרחב האווירי — לא נקבע.";
    const reasons = [clip(modeSLine, 238)];
    if (overlap.length) reasons.push(clip("האזור נמצא בתוך: " + listText(overlap, r => r.name + " (" + vertTxt(r) + ")", 2) + ".", 238));
    if (near.length) reasons.push(clip("במרווח הבטיחות (" + fmtInt(o.marginM) + " מ׳) מקצה האזור: " + listText(near, r => r.name + " — " + fmtDist(r.edgeM), 2) + ".", 238));
    if (proxyAll.length) reasons.push(clip("גבולות המרחב אינם זמינים בפורמט דיגיטלי — הוחל קרבה לשדה תעופה כחלופה שמרנית: " + listText(proxyAll, p => clip(p.name, 28) + " — " + fmtDist(p.edgeM) + " מקצה האזור", 2) + ".", 238));
    if (!hit && covered) reasons.push(afOk ? "לא נמצאה חפיפה עם מרחב מבוקר שגבולותיו זמינים בפורמט דיגיטלי, ולא שדה תעופה בטווח " + fmtDist(o.proxyM) + " מקצה האזור." : "לא נמצאה חפיפה עם מרחב מבוקר שגבולותיו זמינים בפורמט דיגיטלי; קרבה לשדות תעופה לא נבדקה.");

    /* --- מגבלות ופערים --- */
    const found = overlap.concat(near);
    const amsl = found.filter(r => !r.ground), approx = found.filter(r => r.approx);
    const gCover = covered ? [] : [COVER_GAP], gData = [], gDesc = [], gTmz = [];
    if (!dataOk) gData.push(prep.problems.length + " פריטים בקובץ נתוני המרחב האווירי פגומים — טופלו כבלי גבול דיגיטלי (קרבה לשדה תעופה בלבד).");
    if (isFinite(o.nowMs) && isFinite(prep.fetchedMs)) {
      const days = Math.floor((o.nowMs - prep.fetchedMs) / 86400000);
      if (days > o.staleDays) gData.push("נתוני המרחב האווירי נשלפו לפני " + days + " ימים (" + prep.source + "); שינויים מאוחרים ב-AIP אינם כלולים.");
    }
    if (amsl.length) gDesc.push("רצפת " + listText(amsl, r => r.name, 2) + " מעל פני הים — אין נתוני גובה קרקע (סף גובה קרקע מרבי " + fmtInt(o.terrainMaxFt) + " רגל), ולכן לא ניתן להוכיח הפרדה אנכית והמרחב נספר כחפיפה.");
    if (approx.length) gDesc.push("גבול " + listText(approx, r => r.name, 2) + " מקורב: קטעי גבול בינלאומי או קשת אינם בקואורדינטות ונסגרו בקו ישר.");
    if (prep.stats.none) gDesc.push(prep.stats.none + " מרחבים ב-AIP (בעיקר CTR/ATZ צבאיים) קיימים רק כתרשים או בלי גבולות — אין להם גבול דיגיטלי, ונבדקו רק לפי קרבה לשדה תעופה.");
    if (prep.stats.partial) {
      const names = uniq(prep.items.filter(it => it.partial).map(it => it.he || it.nameEn));
      gDesc.push(prep.stats.partial + " מרחבים בגבולות חלקיים או מקורבים (" + names.slice(0, 6).join(", ") + (names.length > 6 ? " ועוד " + (names.length - 6) : "") + ") — החלק החסר נבדק לפי קרבה לשדה תעופה.");
    }
    if (!prep.tmzNone) gTmz.push("נתוני ה-TMZ / Mode-S Veil חסרים — modeS לא נקבע.");
    const gaps = uniq([].concat(gCover, gInput, gData, prep.standing, gDesc, gTmz).map(g => clip(g, 300))).slice(0, 10);

    return {
      ok: true, controlled, groundLevel: hit ? groundHit : (controlled === false ? false : null), modeS, modeSRef: modeS === false ? reasons[0] : "", covered, tmz: [],
      ctr, atz, tma, nearMargin: near, proxy, excluded, reasons, gaps, complete,
      lowerFtAgl: groundHit ? 0 : null, source: prep.source, marginM: o.marginM, proxyM: o.proxyM, terrainMaxFt: o.terrainMaxFt, stats: prep.stats, hint
    };
  }

  // האם נקודה (lat, lon) בתוך מעטפת הכיסוי הגסה של ה-AIP (בלי שטח; לשימוש ממשק/בדיקות)
  function coversPoint(lat, lon) {
    if (!isNum(lat) || !isNum(lon)) return false;
    const P = makeProj(lat, lon);
    return insideWithClearance([[0, 0]], COVER.map(q => P(q[0], q[1])), 0);
  }

  // הכניסה הציבורית: לעולם אינה זורקת
  function check(input, data, opts) {
    try { return checkImpl(input, data, opts); } catch (e) { return fail("internal"); }
  }

  return { VERSION, DEFAULTS, LIMITS, TYPES, MSG, check, validateData, prepareData, makeProj, pointInRing, distPointRing, distLineRing, distLinePoint, segSegDist, ptSegDist, normRing, ringProblems, ringAreaKm2, insideWithClearance, COVER, coversPoint };
});
