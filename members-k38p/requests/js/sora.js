/* © 2026 הארגון הישראלי לרחפנים (ICD) — כל הזכויות שמורות · © 2026 Israel Drone Organization (ICD) — All rights reserved · LICENSE */
/* נוהל סיכונים לפי SORA 2.5 (JARUS, JAR-doc-25, 13.05.2024) — נתונים, חישוב ובניית מודל למסמך. קוד נקי (בלי DOM): רץ בדפדפן וב-Node.
   הטבלאות הועתקו מתמלולים ציבוריים בלתי רשמיים של SORA 2.5 והושוו ביניהם (iGRC, הפחתות M1/M2, SAIL, TMPR, 17 ה-OSO — זהים בין שני מקורות; הבדלים/חוסרים שנפתרו כאן: OSO#04 (JARUS מול AMC של EASA — שני הנוסחים מוצגים במסמך); טבלאות Containment 8–13 ממקור יחיד (EASA); תקרת M1 של 3− ממקור משני בלבד (מימוש EASA מיישם רק רצפת עמודה); ב-VLOS לא מוחלת הפחתת ARC (מימוש JARUS-sora מפחית דרגה אחת, מימוש EASA לא — נבחר השמרני).
   אינן מסמכי JARUS עצמם: הפירוט על האימות מול המסמך הרשמי (VERIFY) מוצג למבקש בכרטיס שעל המסך, והקובץ נושא רק משפט בסיס ניטרלי (TEXT.docBasis). אסור לשנות ערך כאן בלי לבדוק מול המקור. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ReqSora = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const VERSION = "SORA 2.5 (JARUS JAR-doc-25), מהדורה 13.05.2024";
  const VERIFY = "הטבלאות והכללים במסמך זה הוזנו לפי SORA 2.5 (JARUS JAR-doc-25) והושוו בין תמלולים ציבוריים בלתי רשמיים — לא מול המסמך הרשמי; יש לאמת אותם מול המסמך הרשמי של JARUS / ה-AMC של EASA לפני הגשה לרשות. טבלאות ה-Containment מגיעות ממקור יחיד; ביעד OSO#04 יש הבדל בין JARUS ל-EASA (שני הנוסחים מוצגים); תקרת ההפחתה המצטברת של M1 (3−) היא כלל ממקור משני; ולא יושמה הפחתת ARC (בגין VLOS). הנוסח הרשמי גובר.";

  /* ---------- Step #2: iGRC (Table 2) ---------- */
  // עמודות: [מימד אופייני מרבי (מ׳), מהירות מרבית (מ/ש׳)]; שורות: בקרה, ואז צפיפות <5, <50, <500, <5,000, <50,000, ≥50,000 איש/קמ״ר. null = מחוץ ל-SORA (קטגוריה מאושרת)
  const IGRC_COLUMNS = [[1, 25], [3, 35], [8, 75], [20, 120], [40, 200]];
  const IGRC_TABLE = [
    [1, 1, 2, 3, 3],
    [2, 3, 4, 5, 6],
    [3, 4, 5, 6, 7],
    [4, 5, 6, 7, 8],
    [5, 6, 7, 8, 9],
    [6, 7, 8, 9, 10],
    [7, 8, null, null, null]
  ];
  const DENSITY_ROWS = [
    { key: "controlled", he: "שטח קרקע מבוקר (רק אנשים מעורבים)", en: "Controlled ground area", bound: 0 },
    { key: "remote", he: "מרוחק — פחות מ-5 איש/קמ״ר", en: "Remote (<5 ppl/km²)", bound: 5 },
    { key: "lightly", he: "מיושב בדלילות — פחות מ-50 איש/קמ״ר", en: "Lightly populated (<50 ppl/km²)", bound: 50 },
    { key: "sparse", he: "מיושב דליל / פרברי דליל — פחות מ-500 איש/קמ״ר", en: "Sparsely populated (<500 ppl/km²)", bound: 500 },
    { key: "suburban", he: "פרברי / מטרופולין בצפיפות נמוכה — פחות מ-5,000 איש/קמ״ר", en: "Suburban / low-density metropolitan (<5,000 ppl/km²)", bound: 5000 },
    { key: "metro", he: "מטרופולין בצפיפות גבוהה — פחות מ-50,000 איש/קמ״ר", en: "High-density metropolitan (<50,000 ppl/km²)", bound: 50000 },
    { key: "assemblies", he: "התקהלויות — 50,000 איש/קמ״ר ומעלה", en: "Assemblies of people (≥50,000 ppl/km²)", bound: Infinity }
  ];
  const LIGHT_UA = { massKg: 0.25, speedMs: 25 };   // UA עד 250 גרם ועד 25 מ/ש׳: iGRC 1 בכל צפיפות, פרט להתקהלויות (AMC1 Art. 11, S.4.2.3); אותו סף משמש גם ל-Containment (S.4.8.3(a))
  // רק מספרים סופיים וחיוביים (מסה ריקה/null/"" אינה "קלה": שדה ריק לא מפחית את הסיכון); השוואה כוללת (≤) — ראו ההכרעה בהערת CONTAIN
  const isLight = ua => !!ua && typeof ua.mtom === "number" && isFinite(ua.mtom) && ua.mtom > 0 && ua.mtom <= LIGHT_UA.massKg && typeof ua.speed === "number" && isFinite(ua.speed) && ua.speed > 0 && ua.speed <= LIGHT_UA.speedMs;

  /* ---------- Step #3: הפחתות סיכון קרקע (Table 5) ---------- */
  const MITIGATIONS = {
    m1a: { he: "M1(A) — מיגון (Sheltering)", levels: { low: -1, medium: -2 } },
    m1b: { he: "M1(B) — הגבלות תפעוליות (Operational restrictions)", levels: { medium: -1, high: -2 } },
    m1c: { he: "M1(C) — תצפית קרקעית (Ground observation)", levels: { low: -1 } },
    m2: { he: "M2 — הפחתת השפעת פגיעה (Impact dynamics)", levels: { medium: -1, high: -2 } }
  };
  const M1_CAP = 3;   // סך הפחתת M1 מרבי (מקור משני; שמרני: מוביל ל-GRC גבוה יותר אם הכלל הרשמי נדיב יותר)

  /* ---------- Step #4: ARC התחלתי (Figure 6, Annex C Table C.1) ---------- */
  const AEC = {
    1: { he: "סביבת שדה תעופה/מנחת במרחב מבוקר מסוג B, C או D", arc: "d" },
    2: { he: "פעילות מעל 500 רגל AGL במרחב Mode-S Veil או TMZ", arc: "d" },
    3: { he: "פעילות מעל 500 רגל AGL במרחב מבוקר", arc: "d" },
    4: { he: "פעילות מעל 500 רגל AGL, מרחב לא מבוקר, מעל אזור עירוני", arc: "c" },
    5: { he: "פעילות מעל 500 רגל AGL, מרחב לא מבוקר, מעל אזור כפרי", arc: "c" },
    6: { he: "סביבת שדה תעופה/מנחת במרחב מסוג E, F או G", arc: "c" },
    7: { he: "פעילות עד 500 רגל AGL במרחב Mode-S Veil או TMZ", arc: "c" },
    8: { he: "פעילות עד 500 רגל AGL במרחב מבוקר", arc: "c" },
    9: { he: "פעילות עד 500 רגל AGL, מרחב לא מבוקר, מעל אזור עירוני", arc: "c" },
    10: { he: "פעילות עד 500 רגל AGL, מרחב לא מבוקר, מעל אזור כפרי (סביבת ייחוס)", arc: "b" },
    11: { he: "פעילות מעל FL600", arc: "b" },
    12: { he: "פעילות במרחב אטיפי או מופרד", arc: "a" }
  };
  const ARC_ORDER = ["a", "b", "c", "d"];
  const ARC_HE = { a: "ARC-a — סיכון נמוך מאוד להתנגשות עם כלי טיס מאוייש", b: "ARC-b — קצב מפגש נמוך", c: "ARC-c — קצב מפגש בינוני", d: "ARC-d — קצב מפגש גבוה" };

  /* ---------- Step #6: TMPR (Table 6) ---------- */
  const TMPR = { a: ["אין דרישה", "אין דרישה"], b: ["Low", "Low"], c: ["Medium", "Medium"], d: ["High", "High"] };

  /* ---------- Step #7: SAIL (Table 7) ---------- */
  const SAIL_TABLE = [["I", "II", "IV", "VI"], ["II", "II", "IV", "VI"], ["III", "III", "IV", "VI"], ["IV", "IV", "IV", "VI"], ["V", "V", "V", "VI"], ["VI", "VI", "VI", "VI"]];   // שורות: GRC ≤2, 3, 4, 5, 6, 7; עמודות ARC a-d
  const SAILS = ["I", "II", "III", "IV", "V", "VI"];

  /* ---------- Step #9: OSO (Table 14). חוסן לפי SAIL I..VI: NR לא נדרש, L נמוך, M בינוני, H גבוה ---------- */
  const OSO = [
    [1, "Ensure the Operator is competent and/or proven", "המפעיל כשיר ו/או מוכח", ["NR", "L", "M", "H", "H", "H"]],
    [2, "UAS manufactured by competent and/or proven entity", "ה-UAS יוצר בידי גוף כשיר ו/או מוכח", ["NR", "NR", "L", "M", "H", "H"]],
    [3, "UAS maintained by competent and/or proven entity", "ה-UAS מתוחזק בידי גוף כשיר ו/או מוכח", ["L", "L", "M", "M", "H", "H"]],
    [4, "UAS components essential to safe operations are designed to an Airworthiness Design Standard (ADS)", "רכיבים חיוניים לבטיחות מתוכננים לפי תקן כשירות אוויר (ADS)", ["NR", "NR", "NR", "L", "M", "H"],
      "", ["NR", "NR", "NR", "M", "H", "H"]],
    [5, "UAS is designed considering system safety and reliability", "ה-UAS מתוכנן תוך התחשבות בבטיחות ובאמינות המערכת", ["NR", "NR", "L", "M", "H", "H"],
      "ב-SAIL II: NR, אלא אם ל-UAS יש מאפיינים חדשים או מורכבים עם ניסיון תפעולי מוגבל — הרשות רשאית לדרוש (Table 14, הערה c)."],
    [6, "C3 link characteristics are appropriate for the operation", "מאפייני קישור הפיקוד, הבקרה והתקשורת (C3) מתאימים לפעילות", ["NR", "L", "L", "M", "H", "H"]],
    [7, "Conformity check of the UAS configuration", "בדיקת התאמה של תצורת ה-UAS", ["L", "L", "M", "M", "H", "H"]],
    [8, "Operational procedures are defined, validated and adhered to", "נהלי הפעלה מוגדרים, מאומתים ומיושמים", ["L", "M", "H", "H", "H", "H"]],
    [9, "Remote crew trained and current", "צוות ההפעלה מוכשר ובתוקף", ["L", "L", "M", "M", "H", "H"]],
    [13, "External services supporting UAS operations are adequate to the operation", "שירותים חיצוניים התומכים בפעילות מתאימים לה", ["L", "L", "M", "H", "H", "H"]],
    [16, "Multi crew coordination", "תיאום בין חברי הצוות", ["L", "L", "M", "M", "H", "H"]],
    [17, "Remote crew is fit to operate", "צוות ההפעלה כשיר לפעול (כושר פיזי ונפשי)", ["L", "L", "M", "M", "H", "H"]],
    [18, "Automatic protection of the flight envelope from human errors", "הגנה אוטומטית על מעטפת הטיסה מטעות אנוש", ["NR", "NR", "L", "M", "H", "H"]],
    [19, "Safe recovery from human error", "התאוששות בטוחה מטעות אנוש", ["NR", "NR", "L", "M", "M", "H"]],
    [20, "A Human Factors evaluation has been performed and the HMI found appropriate for the mission", "בוצעה הערכת גורמי אנוש וממשק האדם-מכונה מתאים למשימה", ["NR", "L", "L", "M", "M", "H"]],
    [23, "Environmental conditions for safe operations defined, measurable and adhered to", "תנאי הסביבה לפעילות בטוחה מוגדרים, ניתנים למדידה ומקוימים", ["L", "L", "M", "M", "H", "H"]],
    [24, "UAS designed and qualified for adverse environmental conditions", "ה-UAS מתוכנן ומוסמך לתנאי סביבה קשים", ["NR", "NR", "M", "H", "H", "H"]]
  ];
  const ROBUST_HE = { NR: "לא נדרש", L: "נמוך (Low)", M: "בינוני (Medium)", H: "גבוה (High)" };

  /* ---------- Step #8: אזור סמוך ו-Containment (AMC1 Art. 11 S.4.8.3, Tables 8–13) ---------- */
  const INF = Infinity;
  const CONTAIN_COLS_LARGE = [[INF, 2], [50000, 1], [5000, 0], [500, 0], [50, 0]];
  // כל טבלה: עמודות [תקרת צפיפות ממוצעת באזור הסמוך, דרגת התקהלות חיצונית ב-1 ק״מ (2 מעל 400,000; 1 בין 40,000 ל-400,000; 0 מתחת ל-40,000)], ושורות לפי SAIL 1..6. X = מחוץ לתחום
  // הכרעת גבולות (מימד/מהירות): בחירת מחלקת הגודל בהשוואה כוללת (≤) לערכים המרביים שבכותרות העמודות של Table 2 (1 מ׳/25, 3 מ׳/35, 8 מ׳/75, 20 מ׳/120, 40 מ׳/200 מ/ש׳) — כך ב-ucol, ב-isLight וב-containment.
  // שני מימושים ציבוריים בלתי רשמיים שנבדקו בוחרים עמודה כך (≤), גם כשכותרות טבלאות ה-Containment שלהם כתובות ב-"<"; לכן שמות הטבלאות כאן מנוסחים "עד … ועד …" (כולל). מימוש ציבורי שלישי משתמש ב-<25 מ/ש׳ בחריג UA הקל —
  // ההבדל משפיע רק על UA של בדיוק 25 מ/ש׳. לא אומת מול הטקסט הרשמי (ראו VERIFY); לא שונה בלי מקור רשמי
  const CONTAIN = {
    t8: { name: "Table 8 — UA עד 1 מ׳ ועד 25 מ/ש׳", cols: [[INF, 2], [INF, 1], [50000, 0]], rows: [["H", "M", "L"], ["H", "M", "L"], ["M", "L", "L"], ["L", "L", "L"], ["L", "L", "L"], ["L", "L", "L"]] },
    t9: { name: "Table 9 — UA עד 3 מ׳ ועד 35 מ/ש׳, מיגון חל באזור הסמוך", cols: [[INF, 2], [INF, 1], [50000, 0], [5000, 0]], rows: [["X", "H", "M", "L"], ["X", "H", "M", "L"], ["X", "M", "L", "L"], ["M", "L", "L", "L"], ["L", "L", "L", "L"], ["L", "L", "L", "L"]] },
    t10: { name: "Table 10 — UA עד 3 מ׳ ועד 35 מ/ש׳, מיגון אינו חל באזור הסמוך", cols: [[INF, 2], [50000, 1], [5000, 0], [500, 0]], rows: [["X", "H", "M", "L"], ["X", "H", "M", "L"], ["X", "M", "L", "L"], ["M", "L", "L", "L"], ["L", "L", "L", "L"], ["L", "L", "L", "L"]] },
    t11: { name: "Table 11 — UA עד 8 מ׳ ועד 75 מ/ש׳", cols: CONTAIN_COLS_LARGE, rows: [["X", "X", "H", "M", "L"], ["X", "X", "H", "M", "L"], ["X", "X", "M", "L", "L"], ["X", "M", "L", "L", "L"], ["M", "L", "L", "L", "L"], ["L", "L", "L", "L", "L"]] },
    t12: { name: "Table 12 — UA עד 20 מ׳ ועד 120 מ/ש׳", cols: CONTAIN_COLS_LARGE, rows: [["X", "X", "X", "H", "M"], ["X", "X", "X", "H", "M"], ["X", "X", "X", "M", "L"], ["X", "X", "M", "L", "L"], ["X", "M", "L", "L", "L"], ["M", "L", "L", "L", "L"]] },
    t13: { name: "Table 13 — UA עד 40 מ׳ ועד 200 מ/ש׳", cols: CONTAIN_COLS_LARGE, rows: [["X", "X", "X", "X", "H"], ["X", "X", "X", "X", "H"], ["X", "X", "X", "X", "M"], ["X", "X", "X", "M", "L"], ["X", "X", "M", "L", "L"], ["X", "M", "L", "L", "L"]] }
  };
  const POP_LIMITS = [50, 500, 5000, 50000, INF];   // ערכי הבחירה לצפיפות ממוצעת באזור הסמוך (החסם העליון)
  const ASSEMBLY = { under40k: 0, "40k_400k": 1, over400k: 2 };

  /* ---------- פונקציות חישוב ---------- */
  const ucol = (dim, speed) => {
    for (let i = 0; i < IGRC_COLUMNS.length; i++) if (dim <= IGRC_COLUMNS[i][0] && speed <= IGRC_COLUMNS[i][1]) return i;
    return -1;   // מעבר ל-40 מ׳ או 200 מ/ש׳ — מחוץ ל-SORA (Annex F)
  };
  const colLabel = i => (i < 0 ? "מחוץ לטבלה" : "עד " + IGRC_COLUMNS[i][0] + " מ׳ / " + IGRC_COLUMNS[i][1] + " מ/ש׳");
  // iGRC לכלי טיס: {igrc|null, col, outOfSora, note}
  function intrinsicGrc(ua, row) {
    const col = ucol(ua.dim, ua.speed);
    if (col < 0) return { igrc: null, col, outOfSora: true, note: "מימד או מהירות מעבר לטבלה (מעל 40 מ׳ או 200 מ/ש׳) — הערכה לפי Annex F או קטגוריה מאושרת." };
    if (isLight(ua) && row !== 6) return { igrc: 1, col, outOfSora: false, note: "UA עד 250 גרם ועד 25 מ/ש׳ — iGRC 1 בכל צפיפות (פרט להתקהלויות)." };
    const v = IGRC_TABLE[row][col];
    if (v == null) return { igrc: null, col, outOfSora: true, note: "כלי טיס בגודל זה מעל התקהלויות — מחוץ ל-SORA (קטגוריה מאושרת)." };
    return { igrc: v, col, outOfSora: false, note: "" };
  }
  // GRC סופי: הפחתות M1 (A,B,C) עד סך 3 ולא מתחת לערך ״שטח מבוקר״ של אותה עמודה; ואז M2; לפחות 1
  function finalGrc(igrc, col, mit) {
    mit = mit || {};
    const cred = k => { const lv = mit[k]; if (!lv || lv === "none") return 0; const v = MITIGATIONS[k].levels[lv]; if (v == null) throw new Error("רמת חוסן לא חוקית ל-" + k + ": " + lv); return v; };
    const a = cred("m1a"), b = cred("m1b"), c = cred("m1c"), m2 = cred("m2");
    const rawM1 = a + b + c, m1 = Math.max(rawM1, -M1_CAP), floor = Math.min(IGRC_TABLE[0][col], igrc);   // הרצפה אינה עולה על ה-iGRC עצמו (UA קל מ-250 גרם: iGRC 1 בכל עמודה)
    const afterM1 = Math.max(igrc + m1, floor);
    const final = Math.max(afterM1 + m2, 1);
    return { final, credits: { m1a: a, m1b: b, m1c: c, m2 }, m1Applied: afterM1 - igrc, floor, capped: rawM1 < -M1_CAP, floored: igrc + m1 < floor };
  }
  const arcIdx = a => ARC_ORDER.indexOf(a);
  function initialArc(p) {
    p = p || {};
    let n;
    if (p.atypical) n = 12;
    else if (p.aboveFL600) n = 11;
    else if (p.airportEnv) n = p.classBCD ? 1 : 6;
    else if (p.above500ft) n = p.modeS ? 2 : p.controlled ? 3 : p.urban ? 4 : 5;
    else n = p.modeS ? 7 : p.controlled ? 8 : p.urban ? 9 : 10;
    return { aec: n, arc: AEC[n].arc, he: AEC[n].he };
  }
  // הרשות רשאית רק להעלות ARC (Main Body 4.4.4(d))
  function effectiveArc(arc, override) { return override && arcIdx(override) > arcIdx(arc) ? override : arc; }
  function sailFor(finalGrc, arc) {
    if (finalGrc > 7) return null;
    const row = finalGrc <= 2 ? 0 : finalGrc - 2;
    return SAIL_TABLE[row][arcIdx(arc)];
  }
  // alt: רמת החוסן בנוסח ה-AMC של EASA כשהיא שונה מנוסח JARUS (OSO#04 בלבד); note: הערה לתא
  const osoFor = sail => OSO.map(o => { const i = SAILS.indexOf(sail), alt = o[5] && o[5][i] !== o[3][i] ? o[5][i] : ""; return { id: o[0], code: "OSO#" + String(o[0]).padStart(2, "0"), en: o[1], he: o[2], level: o[3][i], alt, note: o[0] === 5 && sail === "II" ? o[4] || "" : "" }; });
  const adjacentKm = speed => Math.max(5, Math.min(35, (speed * 180) / 1000));
  // טבלת ה-Containment: לפי מחלקת הגודל (כמו עמודת iGRC), האם מיגון חל באזור הסמוך, צפיפות ממוצעת באזור הסמוך ודרגת ההתקהלות; מחזיר {table, level (L/M/H/X), col}
  // ua: {mtom, speed} של כלי הטיס (לחריג של UA קל)
  function containment(col, sail, adjPop, assembly, shelter, ua) {
    if (isLight(ua)) return { table: "S.4.8.3(a) — UA עד 250 גרם ועד 25 מ/ש׳: Containment נמוך, בלי הגבלות על האזור הסמוך", level: "L", col: -1, key: "u250" };
    const key = col === 0 ? "t8" : col === 1 ? (shelter ? "t9" : "t10") : col === 2 ? "t11" : col === 3 ? "t12" : col === 4 ? "t13" : null;
    if (!key) return { table: null, level: "X", col: -1 };
    const t = CONTAIN[key], rank = typeof own(ASSEMBLY, assembly) === "number" ? own(ASSEMBLY, assembly) : 2, row = t.rows[SAILS.indexOf(sail)];
    const pop = POP_LIMITS.indexOf(adjPop) >= 0 ? adjPop : INF;
    // העמודה המתאימה: הבחירה בין העמודות נעשית מהקפדנית אל הרחבה (הלולאה למטה) — העמודה הצרה ביותר שהמגבלות של המפעיל עומדות בה (צפיפות עד התקרה והתקהלות עד הדרגה); עמודה צרה = דרישת חוסן נמוכה יותר
    let idx = -1;
    for (let i = t.cols.length - 1; i >= 0; i--) { if (pop <= t.cols[i][0] && rank <= t.cols[i][1]) { idx = i; break; } }   // מהקפדנית (ימין) אל הרחבה (שמאל): ההגבלה החמורה מחילה את הטבלה
    if (idx < 0) idx = 0;
    return { table: t.name, level: row[idx], col: idx, key };
  }

  // מרווחי נפח תפעולי (Annex A, הערכה מפושטת): FG = שגיאת מיקום; CV = (מהירות + רוח) × זמן תגובה; GRB לפי שיטת סיום הטיסה
  function operationalVolume(p) {
    const g = 9.81, H = p.heightM, v = p.speed, w = p.windMs, tr = p.reactionS, fg = p.gpsM;
    const cv = (v + w) * tr;
    let grb = 0, basis = "";
    if (p.termination === "parachute") { grb = (w * H) / 4; basis = "מצנח (קצב ירידה משוער 4 מ/ש׳): רוח × זמן ירידה"; }
    else if (p.termination === "glide") { grb = H * 3; basis = "גלישה (יחס 3:1)"; }
    else { grb = Math.max(H, v * Math.sqrt((2 * H) / g)); basis = "נפילה בליסטית: הגדול מבין כלל 1:1 (גובה) ל-V·√(2H/g)"; }
    const fgR = Math.round(fg), cvR = Math.round(cv), grbR = Math.round(grb);   // עיגול הרכיבים לפני הסכום: שורות הטבלה מסתכמות בדיוק לסה״כ המודפס
    return { fg: fgR, cv: cvR, grb: grbR, total: fgR + cvR + grbR, basis };
  }

  /* ---------- כלים כלליים ---------- */
  // חיפוש בטוח במאפיינים עצמיים בלבד: ערכים שמגיעים מ-OSM או מהמשתמש (place=constructor, __proto__ …) לא פוגעים באב-טיפוס ואינם מזהים כמפתח
  const own = (o, k) => (o != null && typeof o === "object" && typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
  const isNum = v => typeof v === "number" && isFinite(v);
  const numOr = (v, d) => (isNum(v) ? v : d);
  const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);   // השוואת נקודות-קוד (לא תלוית locale): סדר יציב בכל סביבה
  // תווי פורמט בלתי נראים (סימוני כיוון סמויים LRM/RLM/ALM, רווח ברוחב אפס, מחבר מילים, BOM, עוגני הערה בין-שורתית, תווי Tag) — אין להם שימוש במחרוזות שנשלפות מ-OSM, והם עלולים לשבש את סדר הקריאה; ZWNJ/ZWJ נשארים (צורת אותיות בערבית/פרסית). אותה רשימה כמו ב-sClean של docx.js
  const INVISIBLE = /[\u200B\u200E\u200F\u061C\u2060-\u2064\uFEFF\uFFF9-\uFFFB]|[\u{E0000}-\u{E007F}]/gu;
  const clip = (s, n) => String(s == null ? "" : s).replace(/[\u202A-\u202E\u2066-\u2069]/g, "").replace(INVISIBLE, "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);   // טקסט מ-OSM: בלי תווי שליטה וכיווניות, באורך מוגבל
  const yn = b => (b ? "כן" : "לא");
  // חיתוך טקסט ארוך (נימוקים, פערים, תא בטבלה) בגבול שורה / משפט / מילה — לעולם לא באמצע מילה — ובסוף "…"; רק כשבאמת ארוך מדי (לא נחתך כלום מתחת ל-n). docx.js חותך קשיח ב-3,000 תווים לכל מחרוזת: TEXT_MAX נשאר מתחתיו, ולכן המסמך והמסך מציגים אותו נימוק (הנימוק הארוך ביותר שמערכת ה-AIP מייצרת, עם 10 פערים, הוא כ-3,100 תווים; בפועל כ-700–1,300)
  const TEXT_MAX = 2900;
  const stripEnd = s => String(s).replace(/[\s.;,:]+$/, "");
  function cutAt(t, n) {
    t = String(t == null ? "" : t);
    if (t.length <= n) return t;
    const lo = Math.floor(n / 2); let end = -1;
    for (let i = n - 2; i >= lo && end < 0; i--) { const c = t[i]; if (c === "\n" || ((c === "." || c === ";" || c === "!" || c === "?") && /\s/.test(t[i + 1]))) end = i + 1; }   // סוף משפט / שורה
    if (end < 0) { const sp = t.lastIndexOf(" ", n - 2); end = sp >= lo ? sp : n - 1; }                                                                                          // אחרת סוף מילה
    return stripEnd(t.slice(0, end)) + "…";
  }
  const clipSoft = (s, n) => cutAt(clip(s, 1e9), n);
  // רשימת פערים: כל פער כבר מסתיים בנקודה — מורידים אותה לפני החיבור ("; "), כדי שלא יופיעו ".;" ו-".." (המשפט המחבר מוסיף נקודה אחת בסוף)
  const joinGaps = a => (Array.isArray(a) ? a : []).map(stripEnd).filter(Boolean).join("; ");
  const f1 = n => String(Math.round(n * 100) / 100);
  const fmtKm = m => (Math.round(m / 100) / 10).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const fmtArea = km2 => (km2 >= 10 ? km2.toFixed(1) : km2 >= 0.1 ? km2.toFixed(2) : km2.toFixed(3));

  const FT500_M = 152.4;   // 500 רגל במטרים — גבול ה-AEC בין פעילות מעל 500 רגל AGL לפעילות עד 500 רגל (SORA 2.5, Figure 6). הגובה נגזר מהבקשה ואינו בחירה של המטיס
  const ADJ_MIN_KM = 5, ADJ_MAX_KM = 35, NAME_MAX = 120;
  const LIMITS = { dim: 100, speed: 500, mtom: 100000, gpsM: 1000, reactionS: 600, windMs: 100 };   // טווחי קלט תקפים (מימד מ׳, מהירות מ/ש׳, מסה ק״ג, שגיאת מיקום מ׳, זמן תגובה ש׳, רוח מ/ש׳)
  const TERMINATIONS = ["ballistic", "parachute", "glide"];
  const TERM_HE = { ballistic: "נפילה בליסטית (ללא מצנח)", parachute: "מצנח", glide: "גלישה" };
  const ASM_HE = { under40k: "פחות מ-40,000 איש", "40k_400k": "40,000 עד 400,000 איש", over400k: "מעל 400,000 איש" };
  const AIR_KEYS = ["airportEnv", "classBCD", "controlled", "modeS", "urban", "atypical"];
  const LV = { none: "לא נטענה הפחתה", low: "Low", medium: "Medium", high: "High" };
  const popHe = p => (p === Infinity ? "ללא הגבלה" : "פחות מ-" + Number(p).toLocaleString("en-US") + " איש/קמ״ר");
  // דרגת צפיפות ← חסם הצפיפות הממוצעת באזור הסמוך (אחד מ-POP_LIMITS). דרגות 0–2 ← 50 (הערך הנמוך ביותר שבטבלאות ה-Containment)
  const rowToPop = row => (row <= 2 ? 50 : row === 3 ? 500 : row === 4 ? 5000 : row === 5 ? 50000 : Infinity);
  // auto.adjacent.nearest: לכל דרגה 3/4/5 — מרחק (מ׳) מקצה האזור לישוב הקרוב ביותר שדרגתו לפחות כזו, בטווח הסריקה (35 ק״מ); null = אין. הצפיפות לרדיוס km = max(דרגת האזור, הדרגה הגבוהה ביותר שמרחקה ≤ km)
  const NEAREST_ROWS = [3, 4, 5];
  const nearestOk = n => Array.isArray(n) && n.length === NEAREST_ROWS.length && n.every((x, i) => !!x && typeof x === "object" && x.row === NEAREST_ROWS[i] && (x.dEdgeM === null || (isNum(x.dEdgeM) && x.dEdgeM >= 0)));
  const adjRowAt = (densityRow, nearest, km) => nearest.reduce((r, x) => (x.dEdgeM !== null && x.dEdgeM <= km * 1000 ? Math.max(r, x.row) : r), densityRow);
  // טקסט כיסוי האזור הסמוך (אזהרה ושורה בסעיף 8): הרדיוס שהצפיפות האוטומטית הוערכה לו, מול הרדיוס שנסרק בפועל ומול הנדרש, ומה נעשה (הוחל חישוב מדויק לרדיוס הנדרש או הנחה שמרנית)
  const covText = c => {
    const head = "כלי הטיס שנבחרו מחייבים רדיוס אזור סמוך של " + f1(c.requiredKm) + " ק״מ, אך הצפיפות באזור הסמוך הוערכה לרדיוס של " + f1(c.evaluatedKm) + " ק״מ בלבד (סריקת הישובים כיסתה " + f1(c.scannedKm) + " ק״מ).";
    if (c.basis === "exact") {
      const lead = " לפי הישובים שנסרקו, ברדיוס הנדרש: ";
      return head + (c.raised ? lead + "הצפיפות באזור הסמוך הועלתה מ״" + popHe(c.pilotPop) + "״ ל״" + popHe(c.usedPop) + "״ (הישוב הצפוף ביותר ברדיוס " + f1(c.requiredKm) + " ק״מ)."
        : c.pilotSet ? " הצפיפות באזור הסמוך נשארה כפי שנקבעה על ידי המפעיל (״" + popHe(c.pilotPop) + "״)." + (c.pilotBelow ? " לפי הישובים שנסרקו, ברדיוס הנדרש הערך הנגזר מנתוני הסריקה הוא ״" + popHe(c.requiredPop) + "״." : "")
        : lead + "הצפיפות באזור הסמוך נשארת ״" + popHe(c.usedPop) + "״.");
    }
    return head + (c.raised ? " לא ניתן היה לחשב את הצפיפות ברדיוס הנדרש מנתוני הסריקה, ולכן הצפיפות באזור הסמוך הועלתה מ״" + popHe(c.pilotPop) + "״ ל״" + popHe(c.usedPop) + "״ (הנחה שמרנית: " + (c.usedPop === INF ? "אין נתוני סריקה לרדיוס הנדרש" : "הישוב הצפוף ביותר ברדיוס " + f1(c.scannedKm) + " ק״מ") + ")."
      : c.pilotSet ? " הצפיפות באזור הסמוך נשארה כפי שנקבעה על ידי המפעיל, והיא אינה נשענת על סריקה של הרדיוס הנדרש."
      : " הצפיפות באזור הסמוך כבר תואמת לחסם השמרני (״" + popHe(c.usedPop) + "״).");
  };

  // המחרוזות שהממשק והמסמך מציגים כמות שהן (מקור יחיד)
  const TEXT = {
    notDetermined: "לא נקבע", outOfSora: "מחוץ ל-SORA", auto: "נקבע אוטומטית", changedByPilot: "שונה על ידי המטיס",
    noChanges: "כל הערכים שבסעיף 2 הם הערכים שבהם נעשה החישוב",
    systemSection: "ערכי ההערכה והבסיס שלהם", changesSection: "ערכים שנקבעו על ידי המפעיל",
    airAssumption: "גבולות CTR/TMA ו-Mode-S/TMZ לא נבדקו — הוחלה הנחה שמרנית",
    scanCaveat: "הנתונים נקבעו אוטומטית מ-OpenStreetMap בלבד: כיסוי המבנים והישובים והעדכניות אינם מובטחים, והם אינם תחליף לנתוני אוכלוסין ומרחב אווירי רשמיים.",
    adjLimit: "שיטת הספירה: הצפיפות באזור הסמוך נקבעת לפי נקודת המרכז של כל ישוב ב-OpenStreetMap (place node), לא לפי שטחו הבנוי.",
    verify: VERIFY,
    // משפט עובדתי אחד שנכתב בקובץ (בלי הוראה למבקש): על מה הטבלאות והכללים מבוססים. הפירוט המלא על האימות (VERIFY) מוצג רק בכרטיס שעל המסך
    docBasis: "הטבלאות והכללים במסמך לפי SORA 2.5 (JARUS JAR-doc-25)."
  };

  /* ---------- ישובים (OSM place=*): חיפוש בטוח בטבלאות ---------- */
  const PLACE_ROW = Object.freeze({ city: 5, town: 4, suburb: 4, neighbourhood: 4, quarter: 4, village: 3, hamlet: 2, isolated_dwelling: 2, farm: 2, locality: 2 });
  const PLACE_HE = Object.freeze({ city: "עיר", town: "עיירה", suburb: "פרבר", neighbourhood: "שכונה", quarter: "רובע", village: "ישוב כפרי", hamlet: "כפר קטן", isolated_dwelling: "בית בודד", farm: "חווה", locality: "מקום מיושב" });
  const VENUE_HE = Object.freeze({ stadium: "אצטדיון", racetrack: "מסלול מרוצים", theme_park: "פארק שעשועים", events_venue: "אולם אירועים" });
  const placeRow = t => { const v = own(PLACE_ROW, t); return typeof v === "number" ? v : null; };
  const placeHe = t => own(PLACE_HE, t) || "מקום מיושב";
  const popRowOf = (pop, bands) => (!isNum(pop) ? 0 : pop < bands[0] ? 2 : pop < bands[1] ? 3 : pop < bands[2] ? 4 : 5);

  /* ---------- בחירות (selection): קנוני, אימות, ברירת מחדל והפרש ---------- */
  const acCmp = (a, b) => cmpStr(a.name, b.name) || (a.dim - b.dim) || (a.speed - b.speed) || ((a.mtom == null ? -1 : a.mtom) - (b.mtom == null ? -1 : b.mtom)) || 0;
  // "ללא הגבלה" (Infinity) אינו שורד JSON: JSON.stringify(Infinity) === "null". לכן בבחירות (adjPop) גם null וגם "unlimited" הם קידוד תקף של Infinity; canonSel מנרמל אותם ל-Infinity, ו-validateSel מקבל אותם.
  // null הוא הקידוד המחמיר (החסם הגבוה ביותר), כך שערך חסר-משמעות שנהפך ל-null אינו מקל; מפתח שחסר לגמרי (undefined) נשאר לא תקין
  const popIn = v => (v === null || v === "unlimited" ? INF : v);
  // צורה קנונית (בלי זריקות): כלי הטיס ממוינים לפי שם — כך כל תוצר זהה בכל סדר של הרשימה; מספרים לא סופיים הופכים ל-null (ו-validateSel מדווח עליהם).
  // air.classBCD נגזר: B/C/D הוא מרחב מבוקר מעצם הגדרתו, ולכן הוא חל רק כשהמרחב מבוקר (classBCD && controlled) — מטיס שמבטל רק את "מרחב מבוקר" אינו נתקל בשגיאה, והסימון נשלל אוטומטית
  function canonSel(sel) {
    const s = sel && typeof sel === "object" ? sel : {}, air = s.air && typeof s.air === "object" ? s.air : {};
    const aircraft = (Array.isArray(s.aircraft) ? s.aircraft : []).filter(a => a && typeof a.name === "string" && a.name.trim()).map(a => ({ name: a.name.trim().slice(0, NAME_MAX), dim: isNum(a.dim) ? a.dim : null, speed: isNum(a.speed) ? a.speed : null, mtom: isNum(a.mtom) ? a.mtom : null, listed: !!a.listed })).sort(acCmp);
    const lv = k => (s[k] == null || s[k] === "" ? "none" : s[k]);
    return {
      aircraft, density: s.density, bvlos: !!s.bvlos, m1a: lv("m1a"), m1b: lv("m1b"), m1c: lv("m1c"), m2: lv("m2"),
      air: { airportEnv: !!air.airportEnv, classBCD: !!air.classBCD && !!air.controlled, controlled: !!air.controlled, modeS: !!air.modeS, urban: !!air.urban, atypical: !!air.atypical },
      authorityArc: s.authorityArc || "", termination: s.termination, reactionS: isNum(s.reactionS) ? s.reactionS : null, windMs: isNum(s.windMs) ? s.windMs : null, gpsM: isNum(s.gpsM) ? s.gpsM : null,
      adjPop: popIn(s.adjPop), assembly: s.assembly, shelterAdj: !!s.shelterAdj
    };
  }
  // אימות קפדני של בחירות (הקלט כפי שהוא, לפני canonSel). מחזיר רשימת שגיאות בעברית; ריק = תקין. buildModel זורק אם יש שגיאות
  function validateSel(sel) {
    const E = [];
    if (!sel || typeof sel !== "object") return ["הבחירות חסרות."];
    if (!Number.isInteger(sel.density) || sel.density < 0 || sel.density > 6) E.push("צפיפות האוכלוסין שנבחרה אינה חוקית.");
    if (!Array.isArray(sel.aircraft)) E.push("רשימת כלי הטיס חסרה.");
    else {
      const seen = new Set();
      sel.aircraft.forEach(a => {
        const nm = a && typeof a.name === "string" ? a.name.trim().slice(0, NAME_MAX) : "";
        if (!nm) { E.push("כלי טיס ללא שם."); return; }
        if (seen.has(nm)) E.push("כלי הטיס " + nm + " מופיע יותר מפעם אחת.");
        seen.add(nm);
        if (!(isNum(a.dim) && a.dim > 0) || !(isNum(a.speed) && a.speed > 0)) { E.push("חסרים מימד אופייני או מהירות מרבית (מספר חיובי) עבור " + nm + "."); return; }
        if (a.dim > LIMITS.dim || a.speed > LIMITS.speed) { E.push("המימד או המהירות של " + nm + " חורגים מהטווח (עד " + LIMITS.dim + " מ׳ ו-" + LIMITS.speed + " מ/ש׳)."); return; }
        if (a.mtom != null && !(isNum(a.mtom) && a.mtom > 0 && a.mtom <= LIMITS.mtom)) E.push("מסת ההמראה של " + nm + " אינה חוקית.");
      });
    }
    Object.keys(MITIGATIONS).forEach(k => { const v = sel[k] == null || sel[k] === "" ? "none" : sel[k]; if (v !== "none" && !(typeof own(MITIGATIONS[k].levels, v) === "number")) E.push("רמת חוסן לא חוקית ל-" + k.toUpperCase() + ": " + clip(v, 20) + "."); });
    if (!sel.air || typeof sel.air !== "object") E.push("נתוני המרחב האווירי חסרים.");
    else {
      AIR_KEYS.forEach(k => { if (sel.air[k] != null && typeof sel.air[k] !== "boolean") E.push("סימון המרחב האווירי " + k + " אינו חוקי."); });
      // אין כאן כלל classBCD/controlled: B/C/D חל רק במרחב מבוקר, אך מטיס שמבטל רק את "מרחב מבוקר" משאיר classBCD מסומן — זה אינו שגיאה, ו-canonSel שולל את classBCD (ראו שם)
    }
    if (["", "a", "b", "c", "d"].indexOf(sel.authorityArc == null ? "" : sel.authorityArc) < 0) E.push("הגדלת ה-ARC בידי הרשות אינה חוקית.");
    if (TERMINATIONS.indexOf(sel.termination) < 0) E.push("שיטת סיום הטיסה אינה חוקית.");
    [["gpsM", "שגיאת מיקום"], ["reactionS", "זמן תגובה"], ["windMs", "רוח"]].forEach(([k, l]) => { if (!(isNum(sel[k]) && sel[k] >= 0 && sel[k] <= LIMITS[k])) E.push("הערך של " + l + " אינו חוקי."); });
    if (POP_LIMITS.indexOf(popIn(sel.adjPop)) < 0) E.push("הצפיפות הממוצעת באזור הסמוך אינה חוקית.");   // null / "unlimited" = ללא הגבלה (קידוד JSON של Infinity, ראו popIn)
    if (own(ASSEMBLY, sel.assembly) == null) E.push("דרגת ההתקהלות החיצונית אינה חוקית.");
    if (sel.shelterAdj != null && typeof sel.shelterAdj !== "boolean") E.push("סימון המיגון באזור הסמוך אינו חוקי.");
    return E;
  }

  /* ---------- כלי טיס: ברירות מחדל מהגדרות המערכת ---------- */
  const fleetNames = res => {
    const a = res && res.inp && Array.isArray(res.inp.aircraft) ? res.inp.aircraft : [], seen = new Set(), out = [];
    a.forEach(n => { if (typeof n !== "string") return; const t = n.trim().slice(0, NAME_MAX); if (t && !seen.has(t)) { seen.add(t); out.push(t); } });
    return out.sort(cmpStr);
  };
  const listedSpec = (cfg, name) => {
    const s = own(cfg && cfg.sora && cfg.sora.aircraft, name);
    return s && typeof s === "object" && isNum(s.dim) && s.dim > 0 && isNum(s.speed) && s.speed > 0 && (s.mtom == null || (isNum(s.mtom) && s.mtom > 0)) ? { dim: s.dim, speed: s.speed, mtom: s.mtom == null ? null : s.mtom } : null;
  };
  // המהירות המרבית של הצי להערכת האזור הסמוך; null = לפחות כלי אחד שאינו ברשימת המערכת (המטיס מזין מספרים בעצמו) או שאין כלי טיס
  function fleetSpeed(res, cfg) {
    const names = fleetNames(res); if (!names.length) return null;
    let m = 0; for (const n of names) { const sp = listedSpec(cfg, n); if (!sp) return null; m = Math.max(m, sp.speed); }
    return m;
  }

  // הבחירות של המערכת: כל מה שהמטיס יכול לשנות. כלי טיס מהרשימה — מפרט מההגדרות (שינוי שלו נחשב שינוי); כלי שאינו ברשימה — המטיס מזין מספרים, אין "ערך מערכת" (null) ואין שינוי
  function defaultSel(res, auto, cfg) {
    if (!auto || auto.complete !== true) throw new Error("defaultSel: הזיהוי האוטומטי לא הושלם");
    const d = (cfg && cfg.sora && cfg.sora.defaults) || {};
    const aircraft = fleetNames(res).map(name => { const sp = listedSpec(cfg, name); return sp ? { name, dim: sp.dim, speed: sp.speed, mtom: sp.mtom, listed: true } : { name, dim: null, speed: null, mtom: null, listed: false }; });
    const a = auto.air;
    return {
      aircraft, density: auto.density.row, bvlos: !(res && res.inp && res.inp.vlos === true),
      m1a: "none", m1b: "none", m1c: "none", m2: "none",
      air: { airportEnv: !!a.airportEnv, classBCD: !!a.classBCD, controlled: !!a.controlled, modeS: !!a.modeS, urban: !!a.urban, atypical: !!a.atypical },
      authorityArc: "", termination: TERMINATIONS.indexOf(d.termination) >= 0 ? d.termination : "ballistic",
      reactionS: numOr(d.reactionS, 4), windMs: numOr(d.windMs, 8), gpsM: numOr(d.gpsM, 3),
      adjPop: auto.adjacent.adjPop, assembly: auto.assembly.key, shelterAdj: false
    };
  }

  // ערך קריא בעברית לפי מפתח שדה (מפתחות diffSel): "density", "air.controlled", "adjPop", "aircraft:<שם>:dim" …
  function fmtVal(key, v) {
    const k = String(key);
    if (k === "density") return Number.isInteger(v) && v >= 0 && v <= 6 ? DENSITY_ROWS[v].he : "—";
    if (/^air\./.test(k) || k === "shelterAdj") return v == null ? "—" : yn(v);
    if (k === "adjPop") { const p = popIn(v); return POP_LIMITS.indexOf(p) >= 0 ? popHe(p) : "—"; }
    if (k === "assembly") return own(ASM_HE, v) || "—";
    if (k === "authorityArc") return v ? "ARC-" + String(v).toUpperCase() : "אין";
    if (own(MITIGATIONS, k)) return own(LV, v) || "—";
    if (k === "termination") return own(TERM_HE, v) || "—";
    if (k === "gpsM") return isNum(v) ? f1(v) + " מ׳" : "—";
    if (k === "reactionS") return isNum(v) ? f1(v) + " שנ׳" : "—";
    if (k === "windMs") return isNum(v) ? f1(v) + " מ/ש׳" : "—";
    if (/^aircraft:/.test(k)) { const f = k.slice(k.lastIndexOf(":") + 1); return !isNum(v) ? "—" : f1(v) + (f === "dim" ? " מ׳" : f === "speed" ? " מ/ש׳" : " ק״ג"); }
    return v == null ? "—" : String(v);
  }
  const SEL_FIELDS = [
    ["density", "צפיפות אוכלוסין באזור הפעילות"], ["air.airportEnv", "סביבת שדה תעופה / מנחת"], ["air.classBCD", "מרחב מבוקר B/C/D בסביבת השדה"],
    ["air.controlled", "מרחב אווירי מבוקר (CTR/TMA)"], ["air.modeS", "Mode-S Veil או TMZ"], ["air.urban", "פעילות מעל אזור עירוני"], ["air.atypical", "מרחב אטיפי או מופרד"],
    ["adjPop", "צפיפות ממוצעת באזור הסמוך"], ["assembly", "התקהלות חיצונית במרחק עד 1 ק״מ"], ["shelterAdj", "מיגון (Sheltering) חל גם באזור הסמוך"],
    ["m1a", MITIGATIONS.m1a.he], ["m1b", MITIGATIONS.m1b.he], ["m1c", MITIGATIONS.m1c.he], ["m2", MITIGATIONS.m2.he],
    ["authorityArc", "הגדלת ARC בידי הרשות"], ["termination", "שיטת סיום טיסה"], ["reactionS", "זמן תגובה"], ["windMs", "רוח מרבית"], ["gpsM", "שגיאת מיקום GNSS"]
  ];
  const selGet = (s, k) => (/^air\./.test(k) ? s.air[k.slice(4)] : s[k]);
  const sameVal = (a, b) => (isNum(a) && isNum(b) ? a === b : Object.is(a, b));
  // כל הבדל מהותי בין בחירות המערכת לבחירות המטיס, בסדר יציב: [{key, label, system, pilot, systemHe, pilotHe, he}]. VLOS/BVLOS והגובה (מהבקשה) אינם נבחנים; כלי טיס שאינו ברשימה — אין "ערך מערכת"
  function diffSel(systemSel, pilotSel) {
    const a = canonSel(systemSel), b = canonSel(pilotSel), out = [];
    const add = (key, label, sv, pv) => { if (sameVal(sv, pv)) return; const sh = fmtVal(key, sv), ph = fmtVal(key, pv); out.push({ key, label, system: sv, pilot: pv, systemHe: sh, pilotHe: ph, he: label + ": " + sh + " ← " + ph }); };
    // classBCD נגזר מ-controlled (ראו canonSel): כשהמטיס ביטל את "מרחב מבוקר" שלילת classBCD נובעת מכך ואינה שינוי נפרד — שינוי אחד בלבד ברשימה
    SEL_FIELDS.forEach(([k, label]) => { if (k === "air.classBCD" && !b.air.controlled) return; add(k, label, selGet(a, k), selGet(b, k)); });
    const an = a.aircraft.map(x => x.name), bn = b.aircraft.map(x => x.name);
    if (an.join("\u0001") !== bn.join("\u0001")) out.push({ key: "aircraft.list", label: "רשימת כלי הטיס", system: an.join(", "), pilot: bn.join(", "), systemHe: an.join(", ") || "—", pilotHe: bn.join(", ") || "—", he: "רשימת כלי הטיס: " + (an.join(", ") || "—") + " ← " + (bn.join(", ") || "—") });
    a.aircraft.forEach(x => {
      const y = b.aircraft.find(z => z.name === x.name); if (!x.listed || !y) return;
      [["dim", "מימד אופייני"], ["speed", "מהירות מרבית"], ["mtom", "מסת המראה"]].forEach(([f, l]) => add("aircraft:" + x.name + ":" + f, l + " — " + x.name, x[f], y[f]));
    });
    return out;
  }

  /* ---------- סריקת OpenStreetMap (Overpass) וזיהוי אוטומטי ---------- */
  const scanCfg = cfg => {
    const c = (cfg && cfg.sora && cfg.sora.scan) || {}, pick = (v, d, lo, hi) => (isNum(v) && v >= lo && v <= hi ? v : d);
    return { timeoutS: pick(c.timeout_s, 60, 5, 180), assemblyM: pick(c.assembly_m, 1000, 100, 5000), maxPlaces: pick(c.max_places, 5000, 10, 50000), maxVenues: pick(c.max_venues, 500, 1, 10000), maxBuildings: pick(c.max_buildings, 5e6, 1000, 1e8) };
  };
  const bandsOf = cfg => {   // null = הוגדר אך אינו תקין (נכשל סגור); חסר = ברירת המחדל
    const b = cfg && cfg.sora && cfg.sora.density_bands_per_km2;
    return b == null ? [12, 120, 1000] : Array.isArray(b) && b.length === 3 && b.every(x => isNum(x) && x > 0) && b[0] < b[1] && b[1] < b[2] ? b.slice() : null;
  };
  const popBandsOf = cfg => {
    const b = cfg && cfg.sora && cfg.sora.place_population_bands;
    return b == null ? [1000, 10000, 100000] : Array.isArray(b) && b.length === 3 && b.every(x => isNum(x) && x > 0) && b[0] < b[1] && b[1] < b[2] ? b.slice() : null;
  };
  // פוליגון: קו מילוי (זיגזג כל 200 מ׳ על פני תיבת הפוליגון) — כך שבדיקות "מרחק מקו" מכסות גם את פנים השטח (כמו C.queryLine בליבה)
  const polyHatch = a => { const la = a.pts.map(q => q[0]), lo = a.pts.map(q => q[1]), a0 = Math.min.apply(null, la), a1 = Math.max.apply(null, la), o0 = Math.min.apply(null, lo), o1 = Math.max.apply(null, lo), n = Math.max(1, Math.ceil(((a1 - a0) * 111000) / 200)), out = []; for (let k = 0; k <= n; k++) { const x = a0 + ((a1 - a0) * k) / n; if (k % 2) out.push([x, o1], [x, o0]); else out.push([x, o0], [x, o1]); } return out; };
  const validLL = (la, lo) => isNum(la) && isNum(lo) && la >= -90 && la <= 90 && lo >= -180 && lo <= 180;
  const projK = lat => { const p = (lat * Math.PI) / 180; return { ky: 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p) - 0.0023 * Math.cos(6 * p), kx: 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p) + 0.118 * Math.cos(5 * p) }; };
  function segDist(px, py, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L2));
    return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
  }
  // אזור הפעילות מהבקשה: מעגל (inp.lat/lon + R) או נתיב (קו שבור + halfWidth = res.R). null אם חסר/לא תקין. km2: שטח משוער (נתיב: "קפסולה")
  function areaOf(res) {
    const inp = res && res.inp; if (!inp || typeof inp !== "object") return null;
    const ar0 = res.area && res.area.pts ? res.area : inp.area && inp.area.pts ? inp.area : null, rt = ar0 && ar0.kind === "route" ? ar0 : null, pg = ar0 && ar0.kind === "poly" ? ar0 : null;
    const R = isNum(res.R) && res.R > 0 ? res.R : ar0 ? ar0.halfWidth : inp.radius;
    if (!(isNum(R) && R > 0 && R <= 50000)) return null;
    if (pg) {   // פוליגון: גבול (xy) וקטעים שנמחקו (cuts), היקף ושטח משוער (שטח הפוליגון בלי הקטעים + היקף×R + πR²); המרחק מהקצה — 0 בתוך השטח הנסגר
      const pts = pg.pts, cuts0 = Array.isArray(pg.cuts) ? pg.cuts : [];
      if (!Array.isArray(pts) || pts.length < 3 || pts.length > 100 || !pts.every(q => Array.isArray(q) && validLL(q[0], q[1])) || cuts0.length > 20 || !cuts0.every(c => Array.isArray(c) && c.length >= 3 && c.length <= 100 && c.every(q => Array.isArray(q) && validLL(q[0], q[1])))) return null;
      const k = projK(pts[0][0]), xyOf = r => r.map(q => [(q[1] - pts[0][1]) * k.kx, (q[0] - pts[0][0]) * k.ky]), xy = xyOf(pts), cuts = cuts0.map(xyOf);
      const ar2 = r => { let t = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; t += p[0] * q[1] - q[0] * p[1]; } return Math.abs(t) / 2; };
      let L = 0; for (let i = 0; i < xy.length; i++) { const p = xy[i], q = xy[(i + 1) % xy.length]; L += Math.hypot(q[0] - p[0], q[1] - p[1]); }
      const flown = Math.max(0, ar2(xy) - cuts.reduce((t, c) => t + ar2(c), 0)), hatch = polyHatch(pg);
      return { kind: "poly", R, k, xy, cuts, lat: pts[0][0], lon: pts[0][1], lengthM: L, km2: (flown + R * L + Math.PI * R * R) / 1e6, pl: hatch.map(q => q[0].toFixed(6) + "," + q[1].toFixed(6)).join(",") };
    }
    if (rt) {
      const pts = rt.pts;
      if (!Array.isArray(pts) || pts.length < 2 || pts.length > 100 || !pts.every(q => Array.isArray(q) && validLL(q[0], q[1]))) return null;
      const k = projK(pts[0][0]), xy = pts.map(q => [(q[1] - pts[0][1]) * k.kx, (q[0] - pts[0][0]) * k.ky]);
      let L = 0; for (let i = 1; i < xy.length; i++) L += Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]);
      return { kind: "route", R, k, xy, lat: pts[0][0], lon: pts[0][1], lengthM: L, km2: (2 * R * L + Math.PI * R * R) / 1e6, pl: pts.map(q => q[0].toFixed(6) + "," + q[1].toFixed(6)).join(",") };
    }
    if (!validLL(inp.lat, inp.lon)) return null;
    return { kind: "circle", R, k: projK(inp.lat), lat: inp.lat, lon: inp.lon, lengthM: 0, km2: (Math.PI * R * R) / 1e6, pl: inp.lat.toFixed(6) + "," + inp.lon.toFixed(6) };
  }
  // מרחק מקצה אזור הפעילות (לא מהציר/המרכז): 0 = בתוך האזור
  function edgeM(a, lat, lon) {
    const x = (lon - a.lon) * a.k.kx, y = (lat - a.lat) * a.k.ky;
    let d = Math.hypot(x, y);
    if (a.kind === "route") { d = Infinity; for (let i = 1; i < a.xy.length; i++) d = Math.min(d, segDist(x, y, a.xy[i - 1], a.xy[i])); }
    else if (a.kind === "poly") {
      const inR = (r, px, py) => { let c = false; for (let i = 0, n = r.length; i < n; i++) { const p = r[i], q = r[(i + 1) % n]; if ((p[1] > py) !== (q[1] > py) && px < ((q[0] - p[0]) * (py - p[1])) / (q[1] - p[1]) + p[0]) c = !c; } return c; };
      if (inR(a.xy, x, y) && !a.cuts.some(c => inR(c, x, y))) return 0;
      d = Infinity; [a.xy].concat(a.cuts).forEach(r => { for (let i = 0; i < r.length; i++) d = Math.min(d, segDist(x, y, r[i], r[(i + 1) % r.length])); });
    }
    return Math.max(0, d - a.R);
  }

  // שאילתות Overpass לסריקה (טהור): buildings — ספירת way[building] באזור; places — ישובים עד R+35 ק״מ (הסינון לרדיוס האזור הסמוך נעשה בצד הלקוח); venues — אצטדיון/מסלול מרוצים/פארק שעשועים/אולם אירועים עד 1 ק״מ מקצה האזור.
  // סימון around כמו ב-core.buildQueries: מעגל — "lat,lon"; נתיב — רשימת נקודות (קו שבור). זורק אם נתוני האזור חסרים
  function buildScanQueries(res, cfg) {
    const a = areaOf(res); if (!a) throw new Error("buildScanQueries: נתוני אזור הפעילות בבקשה חסרים או אינם תקינים");
    const sc = scanCfg(cfg), T = "[out:json][timeout:" + sc.timeoutS + "];", ar = m => "(around:" + Math.ceil(a.kind === "poly" ? Math.max(m, 100) : m) + "," + a.pl + ")";   // פוליגון: קו מילוי כל 200 מ׳ — רדיוס של 100 מ׳ לפחות מכסה את כל הפנים
    const hi = Object.keys(PLACE_ROW).filter(k => PLACE_ROW[k] >= 3).join("|"), lo = Object.keys(PLACE_ROW).filter(k => PLACE_ROW[k] < 3).join("|");
    return {
      buildings: T + 'way["building"]' + ar(a.R) + ";out count;",
      places: T + '(node["place"~"^(' + hi + ')$"]' + ar(a.R + ADJ_MAX_KM * 1000) + ';node["place"~"^(' + lo + ')$"]["population"]' + ar(a.R + ADJ_MAX_KM * 1000) + ";);out body;",
      venues: T + '(nwr["leisure"~"^(stadium|racetrack)$"]' + ar(a.R + sc.assemblyM) + ';nwr["tourism"="theme_park"]' + ar(a.R + sc.assemblyM) + ';nwr["amenity"="events_venue"]' + ar(a.R + sc.assemblyM) + ";);out center tags;"
    };
  }
  const unwrap = x => (x && typeof x === "object" && !Array.isArray(x) && x.data && typeof x.data === "object" && Array.isArray(x.data.elements) ? x.data : x);
  const nameOf = t => { const a = own(t, "name:he"), b = own(t, "name"); return clip(typeof a === "string" && a.trim() ? a : typeof b === "string" ? b : "", 60); };   // שם: מחרוזת בלבד (לא אובייקט/מספר מתוך OSM)
  const parsePop = v => { const t = typeof v === "string" ? v.replace(/[\s,]/g, "") : typeof v === "number" ? String(v) : ""; return /^\d{1,9}$/.test(t) ? Number(t) : null; };
  const venueKind = t => (t.leisure === "stadium" ? "stadium" : t.leisure === "racetrack" ? "racetrack" : t.tourism === "theme_park" ? "theme_park" : t.amenity === "events_venue" ? "events_venue" : null);
  // נרמול + אימות תשובות Overpass: js = {buildings, places, venues} (כל אחד: ה-JSON של התשובה, או {data} כפי ש-ReqCore.overpass מחזיר). כל חלק חסר/פגום/חלקי ← complete:false עם problems (בלי ערך ברירת מחדל שקט)
  // החוזה: אינה זורקת עבור קלט בצורת JSON (כל מה ש-JSON.parse מפיק). אובייקטים עוינים שאינם JSON (Proxy שה-traps שלו זורקים, getter שזורק) מחוץ לחוזה — הם קוראים js[name] ישירות והחריגה מגיעה לקורא; ב-autoDetect/signature יש הגנה מפניהם
  function parseScan(js, cfg) {
    const sc = scanCfg(cfg), problems = [], out = { complete: false, problems, buildings: null, places: [], venues: [], ignored: { places: 0, venues: 0 }, osmBase: null };
    const part = (name, he) => {
      const j = unwrap(js && typeof js === "object" ? js[name] : null);
      if (!j || typeof j !== "object" || Array.isArray(j) || !Array.isArray(j.elements)) { problems.push("תשובת " + he + " חסרה או פגומה."); return null; }
      if (typeof j.remark === "string" && /error|timed out|out of memory|runtime/i.test(j.remark)) { problems.push("תשובת " + he + " כוללת שגיאת שרת."); return null; }
      const ts = j.osm3s && typeof j.osm3s === "object" && typeof j.osm3s.timestamp_osm_base === "string" ? j.osm3s.timestamp_osm_base : null;
      if (ts && isFinite(Date.parse(ts)) && (!out.osmBase || ts < out.osmBase)) out.osmBase = ts;
      return j;
    };
    const b = part("buildings", "ספירת המבנים");
    if (b) {
      const c = b.elements.length === 1 ? b.elements[0] : null, t = c && typeof c === "object" && c.type === "count" && c.tags && typeof c.tags === "object" ? c.tags : null;
      const w = t ? own(t, "ways") : undefined, n = (typeof w === "string" || typeof w === "number") && /^\d{1,9}$/.test(String(w)) ? Number(w) : null;
      if (n == null) problems.push("ספירת המבנים אינה במבנה הצפוי.");
      else if (n > sc.maxBuildings) problems.push("ספירת המבנים חריגה (" + n + ").");
      else out.buildings = { count: n };
    }
    const pl = part("places", "סריקת הישובים");
    if (pl) {
      if (pl.elements.length > sc.maxPlaces) problems.push("סריקת הישובים החזירה יותר מדי פריטים (" + pl.elements.length + ").");
      else {
        let bad = 0;
        pl.elements.forEach(e => {
          const t = e && typeof e === "object" && e.type === "node" && validLL(e.lat, e.lon) && e.tags && typeof e.tags === "object" && !Array.isArray(e.tags) ? e.tags : null;
          if (!t || typeof own(t, "place") !== "string") { bad++; return; }
          if (placeRow(t.place) == null) { out.ignored.places++; return; }   // סוג ישוב לא מוכר (או מפתח אב-טיפוס כמו constructor): לא נכנס לחישוב
          out.places.push({ place: t.place, name: nameOf(t), lat: e.lat, lon: e.lon, pop: parsePop(own(t, "population")) });
        });
        if (bad) problems.push("בסריקת הישובים " + bad + " פריטים פגומים.");
      }
    }
    const vn = part("venues", "סריקת מקומות ההתקהלות");
    if (vn) {
      if (vn.elements.length > sc.maxVenues) problems.push("סריקת מקומות ההתקהלות החזירה יותר מדי פריטים (" + vn.elements.length + ").");
      else {
        let bad = 0;
        vn.elements.forEach(e => {
          const t = e && typeof e === "object" && (e.type === "node" || e.type === "way" || e.type === "relation") && e.tags && typeof e.tags === "object" && !Array.isArray(e.tags) ? e.tags : null;
          if (!t) { bad++; return; }
          const kind = venueKind(t); if (!kind) { out.ignored.venues++; return; }
          const c = e.type === "node" ? e : e.center && typeof e.center === "object" ? e.center : null;
          out.venues.push({ kind, name: nameOf(t), lat: c && validLL(c.lat, c.lon) ? c.lat : null, lon: c && validLL(c.lat, c.lon) ? c.lon : null });
        });
        if (bad) problems.push("בסריקת מקומות ההתקהלות " + bad + " פריטים פגומים.");
      }
    }
    out.places.sort((x, y) => cmpStr(x.place, y.place) || cmpStr(x.name, y.name) || x.lat - y.lat || x.lon - y.lon);
    out.venues.sort((x, y) => cmpStr(x.kind, y.kind) || cmpStr(x.name, y.name));
    out.complete = problems.length === 0;
    return out;
  }
  // אימות מחדש של תוצאת parseScan לפני השימוש (המבנה יכול להגיע מכל מקום). מחזיר רשימת בעיות (ריק = תקין). lim = {maxPlaces, maxVenues} (גבולות parseScan; סריקה מזויפת אינה עוקפת אותם)
  function checkScan(scan, lim) {
    if (!scan || typeof scan !== "object") return ["לא בוצעה סריקה של האזור."];
    if (scan.complete !== true) return Array.isArray(scan.problems) && scan.problems.length ? scan.problems.slice(0, 5).map(p => clip(p, 200)) : ["סריקת האזור לא הושלמה."];
    const P = [];
    if (!(scan.buildings && Number.isInteger(scan.buildings.count) && scan.buildings.count >= 0)) P.push("ספירת המבנים חסרה.");
    // שם: מחרוזת; אוכלוסייה: null או מספר סופי לא שלילי (parseScan מפיק רק כאלה) — כל מבנה אחר (אובייקט, פונקציה…) אינו מגיע ל-autoDetect
    if (!Array.isArray(scan.places) || !scan.places.every(p => p && typeof p === "object" && placeRow(p.place) != null && validLL(p.lat, p.lon) && typeof p.name === "string" && (p.pop == null || (isNum(p.pop) && p.pop >= 0)))) P.push("רשימת הישובים אינה תקינה.");
    else if (lim && scan.places.length > lim.maxPlaces) P.push("רשימת הישובים ארוכה מהמותר (" + scan.places.length + ").");
    if (!Array.isArray(scan.venues) || !scan.venues.every(v => v && typeof v === "object" && own(VENUE_HE, v.kind) != null && typeof v.name === "string")) P.push("רשימת מקומות ההתקהלות אינה תקינה.");
    else if (lim && scan.venues.length > lim.maxVenues) P.push("רשימת מקומות ההתקהלות ארוכה מהמותר (" + scan.venues.length + ").");
    return P;
  }
  // airCheck (אופציונלי, ממודול המרחב האווירי ReqAirspace.check): {controlled:boolean|null, modeS:boolean|null, ctr|atz|tma|tmz|nearMargin|proxy:[שם או {name}], reasons:[טקסט], gaps:[טקסט], complete:boolean|null, lowerFtAgl:number|null, source:string, modeSRef?:string}.
  // מבנה לא תקין ← מתעלמים ממנו כולו (הנחה שמרנית) ומציינים זאת. שדות שאינם מוכרים מתעלמים מהם. חוזה ה-reasons: כשקיים modeSRef (מחרוזת לא ריקה, למשל "AIP ישראל ENR 2.2 — NIL") — reasons[0] היא שורת ה-Mode-S/TMZ והיתר עובדות על המרחב המבוקר;
  // בלי modeSRef (מודול ישן, או שדה חסר) אין הנחה על מיקום השורה: כל השורות (עד 4) שייכות לנושא המרחב המבוקר. modeSRef שאינו מחרוזת/null ← airCheck לא תקין
  function normAirCheck(ac) {
    if (ac == null) return { present: false, valid: true };
    if (typeof ac !== "object" || Array.isArray(ac)) return { present: true, valid: false };
    const tri = v => (v === true || v === false ? v : v == null ? null : undefined);
    const nm1 = x => (typeof x === "string" ? x : x && typeof x === "object" && !Array.isArray(x) ? (typeof x.name === "string" ? x.name : typeof x.id === "string" ? x.id : typeof x.icao === "string" ? x.icao : "") : undefined);
    const names = v => { if (v == null) return []; if (!Array.isArray(v) || v.length > 200) return undefined; const out = []; for (const x of v) { const t = nm1(x); if (t === undefined) return undefined; out.push(clip(t, 60) || "(ללא שם)"); } return out; };
    const texts = (v, n, w) => (Array.isArray(v) ? v.filter(x => typeof x === "string").slice(0, n).map(x => clip(x, w)).filter(Boolean) : []);
    const c = tri(ac.controlled), m = tri(ac.modeS), L = {}, ref = ac.modeSRef == null ? "" : typeof ac.modeSRef === "string" ? clip(ac.modeSRef, 120) : undefined;
    for (const k of ["ctr", "atz", "tma", "tmz", "nearMargin", "proxy"]) { L[k] = names(ac[k]); if (L[k] === undefined) return { present: true, valid: false }; }
    if (c === undefined || m === undefined || ref === undefined || (ac.lowerFtAgl != null && !(isNum(ac.lowerFtAgl) && ac.lowerFtAgl >= 0)) || (ac.source != null && typeof ac.source !== "string")) return { present: true, valid: false };
    const raw = Array.isArray(ac.reasons) ? ac.reasons : [], modeFirst = !!ref && typeof raw[0] === "string";
    return { present: true, valid: true, controlled: c, modeS: m, ctr: L.ctr, atz: L.atz, tma: L.tma, tmz: L.tmz, nearMargin: L.nearMargin, proxy: L.proxy,
      modeSRef: ref, modeLine: modeFirst ? clip(raw[0], 240) : "", reasons: modeFirst ? texts(raw.slice(1), 3, 240) : texts(raw, 4, 240),
      gaps: texts(ac.gaps, 10, 300), complete: ac.complete === true ? true : ac.complete === false ? false : null, lowerFtAgl: ac.lowerFtAgl == null ? null : ac.lowerFtAgl, source: clip(ac.source || "", 120) || "מקור לא צוין" };
  }
  const qn = p => (p.name ? "״" + p.name + "״" : "(ללא שם)");

  // סביבת שדה תעופה: שדה/מנחת פעיל (לא helipad) ב-res.airfields במרחק ≤ airport_env_m מקצה האזור. נתונים חסרים/פגומים ← true (שמרני)
  const airfieldsOk = af => !!af && !af.some(x => !x || typeof x !== "object" || !isNum(x.d));
  function airportEnvOf(res, cfg, R) {
    const af = res && Array.isArray(res.airfields) ? res.airfields : null, afOk = airfieldsOk(af), envM = isNum(cfg && cfg.sora && cfg.sora.airport_env_m) ? cfg.sora.airport_env_m : 5000;
    const near = afOk ? af.filter(x => !x.inactive && /^(aerodrome|heliport)$/.test(String(x.type)) && Math.max(0, x.d - R) <= envM).sort((x, y) => x.d - y.d || cmpStr(String(x.name || ""), String(y.name || "")))[0] : null;
    return { afOk, envM, near, airportEnv: afOk ? !!near : true };
  }
  const areaRadius = (res, area) => (area ? area.R : isNum(res && res.R) ? res.R : 0);
  // רדיוס האזור הסמוך שהמערכת סורקת לפי הצי שבבקשה (מהירות מרבית מההגדרות; כלי שאינו ברשימה, או אין כלי ← הרדיוס המרבי)
  const systemAdjKm = (res, cfg) => { const fs = fleetSpeed(res, cfg); return { fs, km: fs == null ? ADJ_MAX_KM : adjacentKm(fs) }; };
  const FAIL_MSG = "הזיהוי האוטומטי נכשל בשל נתוני קלט בלתי צפויים — הוחלו הנחות שמרניות והפקת המסמך חסומה.";
  // תוצאת כשל סגורה (autoDetect אינו זורק): complete:false, דרגות null, מרחב אווירי שמרני לגמרי (כל הערכים "מחמירים"); בלי לגעת בקלט
  function failedAuto() {
    const why = [FAIL_MSG], keys = ["air.airportEnv", "air.classBCD", "air.controlled", "air.modeS", "air.urban", "above500ft", "air.atypical"], by = {};
    keys.forEach(k => { by[k] = [FAIL_MSG]; });
    return { complete: false, problems: why.slice(), density: { row: null, reasons: why.slice(), buildings: null, areaKm2: null, perKm2: null }, adjacent: { row: null, adjPop: null, adjKm: null, scanMax: null, nearest: null, reasons: why.slice() }, assembly: { key: null, reasons: why.slice() },
      air: { airportEnv: true, classBCD: true, controlled: true, modeS: true, urban: true, above500ft: true, atypical: false, reasons: [FAIL_MSG], byKey: by, checked: [], assumed: ["airportEnv", "classBCD", "controlled", "modeS", "urban", "above500ft", "atypical"], source: null, airCheckUsed: false, airCheckComplete: null, gaps: [] },
      basis: [], facts: { areaKm2: null, buildings: null, perKm2: null, adjKm: null, placesInArea: 0, placesInRange: 0, venues: 0, osmBase: null } };
  }

  // זיהוי אוטומטי של כל הנתונים שהמטיס אינו נשאל עליהם. שמרני בכל מקום: נתון חסר/עמום ← הברירה המחמירה, והסיבה נאמרת בגלוי. res = C.analyze; scan = parseScan(...); airCheck — אופציונלי
  // complete:false (אין סריקה תקינה / נתוני אזור חסרים) ← בלי דרגות (null) והממשק חוסם הפקה ומציע ניסיון חוזר; problems מסבירות. אינו זורק לעולם: כל חריגה בלתי צפויה (getter שזורק, Proxy, toString פגום) ← failedAuto() (complete:false + ערכים שמרניים)
  function autoDetect(res, scan, cfg, airCheck) {
    try { return autoDetectImpl(res, scan, cfg, airCheck); } catch (e) { return failedAuto(); }
  }
  function autoDetectImpl(res, scan, cfg, airCheck) {
    const problems = [], area = areaOf(res), bands = bandsOf(cfg), popBands = popBandsOf(cfg), sc = scanCfg(cfg);
    const heightM = res && res.inp ? res.inp.heightM : NaN, af = res && Array.isArray(res.airfields) ? res.airfields : null;
    if (!area) problems.push("נתוני אזור הפעילות בבקשה חסרים או אינם תקינים.");
    if (!(isNum(heightM) && heightM > 0)) problems.push("גובה הפעילות בבקשה חסר או אינו תקין.");
    if (!af) problems.push("נתוני שדות התעופה בבדיקה חסרים."); else if (!airfieldsOk(af)) problems.push("נתוני שדות התעופה בבדיקה פגומים.");
    if (!bands) problems.push("הגדרת פסי צפיפות המבנים (density_bands_per_km2) אינה תקינה.");
    if (!popBands) problems.push("הגדרת פסי האוכלוסין של ישובים (place_population_bands) אינה תקינה.");
    const scanProblems = checkScan(scan, sc); scanProblems.forEach(p => problems.push(p));
    const scanOk = scanProblems.length === 0 && !!area && !!bands && !!popBands;

    /* --- צפיפות האזור, האזור הסמוך והתקהלויות (דורשים סריקה תקינה) --- */
    let density = { row: null, reasons: [], buildings: null, areaKm2: area ? area.km2 : null, perKm2: null }, adjacent = { row: null, adjPop: null, adjKm: null, scanMax: null, nearest: null, reasons: [] }, assembly = { key: null, reasons: [] }, facts = { areaKm2: area ? area.km2 : null, buildings: null, perKm2: null, adjKm: null, placesInArea: 0, placesInRange: 0, venues: 0, osmBase: scan && typeof scan.osmBase === "string" ? scan.osmBase : null };
    if (scanOk) {
      const places = scan.places.map(p => Object.assign({}, p, { row: Math.max(placeRow(p.place), popRowOf(p.pop, popBands)), dEdge: edgeM(area, p.lat, p.lon) }));
      const byDens = (a, b) => b.row - a.row || a.dEdge - b.dEdge || cmpStr(a.name, b.name) || cmpStr(a.place, b.place);
      const count = scan.buildings.count, perKm2 = count / area.km2;
      const bandRow = perKm2 < bands[0] ? 2 : perKm2 < bands[1] ? 3 : perKm2 < bands[2] ? 4 : 5;
      const inside = places.filter(p => p.dEdge === 0).sort(byDens), sRow = inside.length ? inside[0].row : 0, row = Math.max(bandRow, sRow, 2);
      const perN = Math.round(perKm2), dr = [(count === 1 ? "נספר מבנה אחד" : "נספרו " + count.toLocaleString("en-US") + " מבנים") + " ב-OpenStreetMap בשטח " + fmtArea(area.km2) + " קמ״ר — כ-" + perN.toLocaleString("en-US") + (perN === 1 ? " מבנה" : " מבנים") + " לקמ״ר.",
        "לפי פסי צפיפות המבנים (" + bands.map(x => x.toLocaleString("en-US")).join(" / ") + " מבנים לקמ״ר): " + DENSITY_ROWS[bandRow].he + "."];
      if (sRow > bandRow) dr.push("בתוך האזור נמצא ישוב " + qn(inside[0]) + " (" + placeHe(inside[0].place) + (inside[0].pop != null ? ", אוכלוסייה " + inside[0].pop.toLocaleString("en-US") : "") + ") — לפי סוג הישוב לפחות: " + DENSITY_ROWS[sRow].he + ".");
      else if (inside.length) dr.push("בתוך האזור נמצא ישוב " + qn(inside[0]) + " (" + placeHe(inside[0].place) + ") — אינו מעלה את הדרגה.");
      else dr.push("לא נמצא ישוב (עיר, עיירה, פרבר, שכונה או כפר) בתוך האזור.");
      dr.push("הדרגה המינימלית היא: " + DENSITY_ROWS[2].he + ". הספירה מתייחסת לאזור המבוקש בלבד (ללא מרווחי Contingency Volume ו-Ground Risk Buffer).");
      density = { row, reasons: dr, buildings: count, areaKm2: area.km2, perKm2, bandRow, settlementRow: sRow };

      const sa = systemAdjKm(res, cfg), fs = sa.fs, adjKm = sa.km, inRange = places.filter(p => p.dEdge <= adjKm * 1000).sort(byDens), top = inRange[0];
      // הסריקה מכסה תמיד את הישובים עד R + 35 ק״מ. כדי ש-buildModel יוכל לחשב את הצפיפות המדויקת לכל רדיוס עד 35 ק״מ (כשצי המטיס דורש רדיוס גדול מהרדיוס שהמערכת העריכה), נשמרת לכל דרגה (3, 4, 5) המרחק מקצה האזור לישוב הקרוב ביותר שדרגתו לפחות כזו;
      // null = אין ישוב כזה ברדיוס 35 ק״מ. הצפיפות לרדיוס r היא max(דרגת האזור, הדרגה הגבוהה ביותר שמרחקה ≤ r) — adjRowAt. אותה פונקציה קובעת כאן את דרגת האזור הסמוך שהמערכת העריכה (עקביות מובנית)
      const nearest = NEAREST_ROWS.map(r => { const c = places.filter(p => p.row >= r && p.dEdge <= ADJ_MAX_KM * 1000); return { row: r, dEdgeM: c.length ? Math.min.apply(null, c.map(p => p.dEdge)) : null }; });
      const aRow = adjRowAt(row, nearest, adjKm);
      // הגבול העליון השמרני לרדיוס 35 ק״מ (ישוב הכי צפוף שמרכזו עד 35 ק״מ מקצה האזור): משמש את buildModel רק כשהחישוב המדויק אינו אפשרי (מצב בנוי ידנית בלי nearest)
      const maxRow = adjRowAt(row, nearest, ADJ_MAX_KM);
      const ar = ["רדיוס האזור הסמוך שנבדק: " + f1(adjKm) + " ק״מ מקצה האזור (3 דקות במהירות מרבית, לפחות " + ADJ_MIN_KM + " ולא יותר מ-" + ADJ_MAX_KM + " ק״מ)" + (fs == null ? " — לפחות כלי טיס אחד ללא מפרט מוגדר, ולכן נבדק הרדיוס המרבי." : ".")];
      if (top) ar.push("הישוב הצפוף ביותר ברדיוס: " + qn(top) + " (" + placeHe(top.place) + (top.pop != null ? ", אוכלוסייה " + top.pop.toLocaleString("en-US") : "") + ") במרחק " + fmtKm(top.dEdge) + " ק״מ מקצה האזור — " + DENSITY_ROWS[top.row].he + "; " + (inRange.length === 1 ? "ישוב אחד ברדיוס" : inRange.length + " ישובים ברדיוס") + ".");
      else ar.push("לא נמצא ישוב (עיר, עיירה, פרבר, שכונה או כפר) ברדיוס זה ב-OpenStreetMap.");
      ar.push("צפיפות ממוצעת באזור הסמוך: " + popHe(rowToPop(aRow)) + " (החסם העליון של דרגת הצפיפות הגבוהה מבין האזור והישובים ברדיוס).");
      ar.push(TEXT.adjLimit);
      adjacent = { row: aRow, adjPop: rowToPop(aRow), adjKm, scanMax: { row: maxRow, adjPop: rowToPop(maxRow), km: ADJ_MAX_KM }, nearest, reasons: ar };

      const vnear = scan.venues.slice().sort((x, y) => cmpStr(x.kind, y.kind) || cmpStr(x.name, y.name));
      const asr = vnear.length
        ? ["בטווח " + f1(sc.assemblyM / 1000) + " ק״מ מקצה האזור " + (vnear.length === 1 ? "נמצא מקום התקהלות אפשרי אחד" : "נמצאו " + vnear.length + " מקומות התקהלות אפשריים") + ": " + vnear.slice(0, 5).map(v => VENUE_HE[v.kind] + (v.name ? " " + qn(v) : "")).join("; ") + (vnear.length > 5 ? " ועוד" : "") + ".", "הקיבולת אינה ידועה ולכן הוחלה הנחה שמרנית: התקהלות של 40,000 עד 400,000 איש."]
        : ["לא נמצאו אצטדיון, מסלול מרוצים, פארק שעשועים או אולם אירועים בטווח " + f1(sc.assemblyM / 1000) + " ק״מ מקצה האזור ב-OpenStreetMap. אירועים זמניים והתקהלויות אחרות אינם נבדקים."];
      assembly = { key: vnear.length ? "40k_400k" : "under40k", reasons: asr };
      facts = { areaKm2: area.km2, buildings: count, perKm2, adjKm, placesInArea: inside.length, placesInRange: inRange.length, venues: vnear.length, osmBase: scan.osmBase || null };
    } else {
      const why = problems.length ? problems.slice(0, 3).join(" ") : "";
      density.reasons = ["צפיפות האזור לא נקבעה: " + why]; adjacent.reasons = ["האזור הסמוך לא נבדק: " + why]; assembly.reasons = ["ההתקהלויות לא נבדקו: " + why];
    }

    /* --- מרחב אווירי --- */
    let ac; try { ac = normAirCheck(airCheck); } catch (e) { ac = { present: true, valid: false }; }   // airCheck עוין (getter שזורק, Proxy) ← כאילו לא תקין: נזנח כולו ונוספת הערה
    const assume = !(cfg && cfg.sora && cfg.sora.assume_controlled === false), R = areaRadius(res, area), checked = [], assumed = [], by = {};
    const ae = airportEnvOf(res, cfg, R), afOk = ae.afOk, near = ae.near, envM = ae.envM, airportEnv = ae.airportEnv;   // נתונים חסרים או פגומים ← סביבת שדה (שמרני)
    checked.push("airportEnv");
    by["air.airportEnv"] = near ? ["שדה/מנחת קרוב: " + (clip(near.name || near.icao, 60) || "ללא שם") + " במרחק " + fmtKm(Math.max(0, near.d - R)) + " ק״מ מקצה האזור (OpenStreetMap) — סביבת שדה תעופה."] : afOk ? ["לא נמצא שדה תעופה או מנחת פעיל ברדיוס " + f1(envM / 1000) + " ק״מ מקצה האזור (OpenStreetMap)."] : ["נתוני שדות התעופה חסרים או פגומים — הוחלה הנחה שמרנית: סביבת שדה תעופה."];
    let controlled, modeS, acNote = "";
    if (ac.present && !ac.valid) acNote = "נתוני בדיקת המרחב האווירי שהתקבלו אינם תקינים — הוחלה הנחה שמרנית.";
    const useAc = ac.present && ac.valid, src = useAc ? ac.source : "";
    if (useAc && ac.controlled !== null) {
      const hits = [["CTR", ac.ctr], ["ATZ", ac.atz], ["TMA", ac.tma], ["קרבה בתוך מרווח הבטיחות", ac.nearMargin], ["חלופה לפי קרבה לשדה (גבולות המרחב אינם זמינים בפורמט דיגיטלי)", ac.proxy]].filter(h => h[1].length > 0);
      const conflict = ac.controlled === false && hits.length > 0;
      controlled = ac.controlled || conflict; checked.push("controlled");
      // "לא מבוקר" אינו אישור: הנתונים הרשמיים הדיגיטליים חלקיים (גבולות צבאיים אינם זמינים) וקרבת שדה נבדקת לפי OpenStreetMap — המשפט מנוסח כאינדיקציה בלבד
      // שורת הכותרת קצרה; פירוט הממצאים (באיזה מרחב האזור, מה קרוב אליו, שדות תעופה) בשורות נפרדות — ac.reasons מפרט אותם עם גבהים ומרחקים; בלעדיו (קלט בלי reasons) נרשמים שמות הממצאים עצמם
      const hitLines = controlled && !ac.reasons.length ? hits.map(h => h[0] + ": " + h[1].join(", ") + ".") : [];
      by["air.controlled"] = [controlled ? "נבדק מול " + src + ": האזור נמצא במרחב מבוקר" + (ac.lowerFtAgl != null ? "; הרצפה: " + Math.round(ac.lowerFtAgl).toLocaleString("en-US") + " רגל AGL" : "") + (conflict ? " (נתוני הבדיקה סותרים — הוחל הסיווג המחמיר)" : "") + "." : "לפי " + src + " ובדיקת קרבה לשדות תעופה לפי OpenStreetMap: לא נמצאה חפיפה עם מרחב מבוקר שגבולותיו זמינים בפורמט דיגיטלי."].concat(hitLines, ac.reasons);
    } else {
      controlled = assume; assumed.push("controlled");
      by["air.controlled"] = [useAc
        ? "בדיקת המרחב האווירי שהתקבלה לא הכריעה אם האזור במרחב מבוקר (מחוץ לכיסוי הנתונים, או שנתוני המרחב או רשימת שדות התעופה אינם שמישים) — " + (assume ? "הוחלה הנחה שמרנית: מרחב מבוקר." : "הוחל מרחב לא מבוקר; המרחב לא נבדק.")
        : assume ? TEXT.airAssumption + ": מרחב מבוקר." : "הוחל מרחב לא מבוקר; המרחב לא נבדק."].concat(useAc ? ac.reasons : []);
    }
    if (useAc && ac.modeS !== null) {
      const conflict = ac.modeS === false && ac.tmz.length > 0;
      modeS = ac.modeS || conflict; checked.push("modeS");
      by["air.modeS"] = [modeS ? "נבדק מול " + src + ": האזור נמצא ב-Mode-S Veil או TMZ" + (ac.tmz.length ? " — TMZ: " + ac.tmz.join(", ") : "") + (conflict ? " (נתוני הבדיקה סותרים — הוחל הסיווג המחמיר)" : "") + "." : "נבדק מול " + src + ": האזור אינו ב-Mode-S Veil או TMZ."].concat(!modeS && ac.modeLine ? [ac.modeLine] : !modeS && ac.modeSRef ? ["מקור: " + ac.modeSRef + "."] : []);
    } else { modeS = assume; assumed.push("modeS"); by["air.modeS"] = [assume ? TEXT.airAssumption + ": Mode-S Veil/TMZ." : "הוחל שאין Mode-S Veil/TMZ; הנושא לא נבדק."].concat(useAc && ac.modeLine ? [ac.modeLine] : []); }
    const classBCD = airportEnv && controlled;
    if (!airportEnv || (useAc && ac.controlled !== null)) checked.push("classBCD"); else assumed.push("classBCD");
    by["air.classBCD"] = [airportEnv ? (controlled ? "סביבת שדה תעופה ומרחב מבוקר — מרחב מסוג B/C/D (" + (useAc && ac.controlled !== null ? "לפי " + src : "הנחה שמרנית") + ")." : "סביבת שדה תעופה במרחב שלא זוהה כמבוקר (E/F/G).") : "אין סביבת שדה תעופה — לא רלוונטי."];
    const urban = density.row != null ? density.row >= 4 : true;
    if (density.row != null) checked.push("urban"); else assumed.push("urban");
    by["air.urban"] = [density.row != null ? (urban ? "צפיפות האוכלוסין שנקבעה (" + DENSITY_ROWS[density.row].he + ") היא לפחות פרברית — אזור עירוני." : "צפיפות האוכלוסין שנקבעה (" + DENSITY_ROWS[density.row].he + ") נמוכה מפרברית — אזור לא עירוני.") : "הצפיפות לא נקבעה — הוחל אזור עירוני (שמרני)."];
    const heightOk = isNum(heightM) && heightM > 0, above500ft = heightOk ? heightM > FT500_M : true;   // גובה חסר/לא תקין ← מעל 500 רגל (שמרני)
    checked.push("above500ft");
    by.above500ft = [heightOk ? "גובה מרבי " + Math.round(heightM) + " מ׳ (" + f1(heightM * 3.28084) + " רגל) AGL — " + (above500ft ? "מעל" : "עד") + " 500 רגל AGL; הגובה נלקח מהבקשה." : "הגובה חסר — הוחל גובה מעל 500 רגל (שמרני)."];
    assumed.push("atypical");
    by["air.atypical"] = ["מרחב אטיפי או מופרד לא נבדק — הונח שהפעילות אינה במרחב כזה."];
    if (acNote) by["air.controlled"].push(acNote);
    if (useAc && (ac.complete === false || ac.gaps.length)) by["air.controlled"].push("בדיקת המרחב האווירי שהתקבלה אינה שלמה" + (ac.gaps.length ? ": " + joinGaps(ac.gaps) : "") + ".");
    const order = ["air.airportEnv", "air.classBCD", "air.controlled", "air.modeS", "air.urban", "above500ft", "air.atypical"];
    const air = { airportEnv, classBCD, controlled, modeS, urban, above500ft, atypical: false, reasons: [].concat.apply([], order.map(k => by[k])), byKey: by, checked, assumed, source: useAc && (ac.controlled !== null || ac.modeS !== null) ? ac.source : null, airCheckUsed: useAc && (ac.controlled !== null || ac.modeS !== null), airCheckComplete: useAc ? ac.complete : null, gaps: useAc ? ac.gaps : [] };

    const basis = [{ key: "density", label: "צפיפות אוכלוסין באזור הפעילות", reasons: density.reasons }, { key: "adjPop", label: "צפיפות ממוצעת באזור הסמוך", reasons: adjacent.reasons }, { key: "assembly", label: "התקהלות חיצונית עד 1 ק״מ", reasons: assembly.reasons }]
      .concat(["air.airportEnv", "air.classBCD", "air.controlled", "air.modeS", "air.urban", "above500ft", "air.atypical"].map(k => ({ key: k, label: k === "above500ft" ? "גובה מעל 500 רגל AGL" : (SEL_FIELDS.find(f => f[0] === k) || [k, k])[1], reasons: by[k] })));
    return { complete: problems.length === 0, problems, density, adjacent, assembly, air, basis, facts };
  }

  /* ---------- חתימת קלט: מזהה יציב לכל מה שערכי המערכת תלויים בו ---------- */
  // מחרוזת קנונית (מפתחות ממוינים, מספרים לא סופיים מסומנים, עומק וגודל מוגבלים; אינה זורקת — חלק שאי אפשר לקרוא הופך ל-"!") ← גיבוב 128 סיביות (cyrb128; לא קריפטוגרפי — מיועד לזיהוי שינוי, לא להגנה מפני תוקף)
  function canonText(v, depth) {
    if (v === null || v === undefined) return "n";
    const t = typeof v;
    if (t === "number") return isFinite(v) ? String(v) : "#" + String(v);
    if (t === "string") return JSON.stringify(v);
    if (t === "boolean") return v ? "T" : "F";
    if (t !== "object" || depth > 8) return "!";
    if (Array.isArray(v)) return "[" + v.slice(0, 100000).map(x => canonText(x, depth + 1)).join(",") + "]";
    return "{" + Object.keys(v).sort().map(k => JSON.stringify(k) + ":" + canonText(v[k], depth + 1)).join(",") + "}";
  }
  function hash128(str) {
    let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (let i = 0, k; i < str.length; i++) {
      k = str.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067); h2 = h3 ^ Math.imul(h2 ^ k, 2869860233); h3 = h4 ^ Math.imul(h3 ^ k, 951274213); h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067); h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233); h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213); h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    h1 ^= h2 ^ h3 ^ h4; h2 ^= h1; h3 ^= h1; h4 ^= h1;
    return [h1, h2, h3, h4].map(x => (x >>> 0).toString(16).padStart(8, "0")).join("");
  }
  // signature(res, scan, cfg, airCheck?) -> מחרוזת יציבה "sora1-<אורך>-<גיבוב>" של כל מה ש-autoDetect/defaultSel/buildModel תלויים בו: אזור הפעילות (מעגל/נתיב), גובה, VLOS, שמות כלי הטיס (ללא תלות בסדר) ומפרטיהם מההגדרות, שדות התעופה, הסריקה, ה-airCheck (אחרי נרמול) וההגדרות הרלוונטיות.
  // הממשק משווה אותה בין הפעלות כדי לבטל מצב (system/pilot/declaration) כשאחד הקלטים השתנה. אינה כוללת בחירות מטיס, info או הצהרה. אינה זורקת
  function signature(res, scan, cfg, airCheck) {
    const part = f => { try { return canonText(f(), 0); } catch (e) { return "!"; } };   // כל חלק מומר למחרוזת בנפרד: חלק עוין (Proxy / getter שזורק) פוגע רק בעצמו
    const inp = (() => { try { return res && res.inp && typeof res.inp === "object" ? res.inp : {}; } catch (e) { return {}; } })();
    const parts = [
      part(() => { const a = areaOf(res); return a ? { kind: a.kind, R: a.R, lat: a.lat, lon: a.lon, pl: a.pl } : null; }),
      part(() => ({ h: inp.heightM, vlos: inp.vlos === true, ra: res && res.area ? Object.assign({ lengthM: res.area.lengthM, halfWidth: res.area.halfWidth, n: Array.isArray(res.area.pts) ? res.area.pts.length : null }, Array.isArray(res.area.cuts) && res.area.cuts.length ? { cuts: res.area.cuts } : {}, Array.isArray(res.area.starts) && res.area.starts.length ? { st: res.area.starts } : {}) : null })),
      part(() => fleetNames(res).map(n => [n, listedSpec(cfg, n)])),
      part(() => (res && Array.isArray(res.airfields) ? res.airfields.slice(0, 2000).map(a => (a && typeof a === "object" ? [a.type, a.name, a.icao, a.d, a.inactive === true] : "!")) : null)),
      part(() => (scan && typeof scan === "object" ? { complete: scan.complete, problems: scan.problems, buildings: scan.buildings, places: scan.places, venues: scan.venues, ignored: scan.ignored, osmBase: scan.osmBase } : null)),
      part(() => normAirCheck(airCheck)),
      part(() => { const d = (cfg && cfg.sora && cfg.sora.defaults) || {}; return { bands: bandsOf(cfg), pop: popBandsOf(cfg), assume: !(cfg && cfg.sora && cfg.sora.assume_controlled === false), env: isNum(cfg && cfg.sora && cfg.sora.airport_env_m) ? cfg.sora.airport_env_m : 5000, scan: scanCfg(cfg), term: TERMINATIONS.indexOf(d.termination) >= 0 ? d.termination : "ballistic", r: numOr(d.reactionS, 4), w: numOr(d.windMs, 8), g: numOr(d.gpsM, 3) }; })
    ];
    const text = parts.join("|");
    return "sora1-" + text.length.toString(36) + "-" + hash128(text);
  }

  /* ---------- בניית המודל ---------- */
  // הצהרת האחריות שהמטיס אישר ({v, at, text}): חייבת להתאים בדיוק לנוסח שבהגדרות (config.sora.override_declaration) — אחרת היא נדחית (המסמך לא יכלול הצהרה שלא הוגדרה)
  function checkDeclaration(d, cfg) {
    if (d == null) return { decl: null, problem: "" };
    const cd = cfg && cfg.sora && cfg.sora.override_declaration;
    if (typeof d !== "object" || Array.isArray(d) || !Number.isInteger(d.v) || d.v < 1 || typeof d.at !== "string" || !isFinite(Date.parse(d.at)) || typeof d.text !== "string" || !d.text.trim() || d.text.length > 2000) return { decl: null, problem: "הצהרת האחריות שהתקבלה אינה תקינה." };
    if (!cd || typeof cd !== "object" || cd.v !== d.v || cd.text !== d.text) return { decl: null, problem: "נוסח הצהרת האחריות שאושרה אינו תואם לנוסח המוגדר במערכת." };
    return { decl: { v: d.v, at: d.at, text: d.text }, problem: "" };
  }
  const fmtAt = iso => {   // תאריך ושעה בשעון ישראל: dd.mm.yyyy HH:MM
    try {
      const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)), g = t => (p.find(x => x.type === t) || {}).value;
      return g("day") + "." + g("month") + "." + g("year") + " " + g("hour") + ":" + g("minute");
    } catch (e) { return String(iso).slice(0, 30); }
  };

  // state: {system, pilot, auto?, declaration?}. system = defaultSel (ערכי המערכת), pilot = הבחירות הסופיות של המטיס (שוות ל-system כשלא שונה דבר); auto = autoDetect (לבסיס/נימוקים במסמך); declaration = {v, at, text}|null.
  // changes נגזר תמיד מ-diffSel(system, pilot) (changes שמועבר מבחוץ מתעלמים ממנו — כך המסמך לא יכול לטעון לשינוי שלא היה או להסתיר אחד). החישוב כולו לפי pilot. זורק אם הבחירות לא תקינות (validateSel) — נכשל סגור.
  // כלי טיס רבים: כל כלי מוערך בנפרד (iGRC, GRC, SAIL, Containment); ה-SAIL המכריע והיעדים (OSO) לפי הגבוה שבהם, וה-Containment הנדרש — המחמיר שבהם. כלי טיס אחד מחוץ ל-SORA ← blocked: אין SAIL (גם לא לכלי שבתחום), אין OSO, אין Containment
  const LEVEL_RANK = { L: 0, M: 1, H: 2, X: 3 };
  const deepSame = (a, b) => (a === b || Object.is(a, b) ? true : a && b && typeof a === "object" && typeof b === "object" && Array.isArray(a) === Array.isArray(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => Object.prototype.hasOwnProperty.call(b, k) && deepSame(a[k], b[k])));
  // נתונים ישנים (stale): ערכי המערכת שבמצב (state.system) חייבים להיות בדיוק מה ש-defaultSel(res, auto, cfg) מפיק עכשיו, ותוצאת הזיהוי (auto) חייבת להתאים לבקשה הנוכחית (שטח האזור, צי כלי הטיס ← רדיוס האזור הסמוך, סביבת שדה, גובה ביחס ל-500 רגל).
  // אחרת המסמך היה טוען "המערכת קבעה X" על בסיס בקשה אחרת. מחזיר רשימת בעיות (ריק = תקין). הסריקה עצמה אינה זמינה כאן — הממשק מבטל מצב לפי signature() כשאחד הקלטים משתנה
  function staleProblems(res, auto, system, cfg, A, heightM) {
    if (!auto || typeof auto !== "object" || auto.complete !== true) return ["תוצאת הזיהוי האוטומטי חסרה או לא הושלמה."];
    let fresh; try { fresh = canonSel(defaultSel(res, auto, cfg)); } catch (e) { return ["תוצאת הזיהוי האוטומטי אינה תקינה."]; }
    const P = [], sys = canonSel(system);
    if (!deepSame(fresh, sys)) { const ds = diffSel(fresh, sys).map(c => c.label); P.push("ערכי המערכת אינם תואמים לזיהוי האוטומטי עבור הבקשה הנוכחית" + (ds.length ? ": " + ds.join(", ") : " (סוג ההפעלה VLOS/BVLOS)") + "."); }
    const f = auto.facts && typeof auto.facts === "object" ? auto.facts : {};
    if (!A || f.areaKm2 !== A.km2) P.push("שטח האזור שבזיהוי האוטומטי אינו תואם לאזור שבבקשה.");
    if (!auto.adjacent || auto.adjacent.adjKm !== systemAdjKm(res, cfg).km) P.push("רדיוס האזור הסמוך שבזיהוי האוטומטי אינו תואם לכלי הטיס שבבקשה.");
    if (!auto.air || auto.air.airportEnv !== airportEnvOf(res, cfg, areaRadius(res, A)).airportEnv) P.push("סביבת שדה התעופה שבזיהוי האוטומטי אינה תואמת לנתוני שדות התעופה שבבקשה.");
    if (!auto.air || auto.air.above500ft !== heightM > FT500_M) P.push("הגובה ביחס ל-500 רגל שבזיהוי האוטומטי אינו תואם לגובה שבבקשה.");
    return P;
  }
  function buildModel(res, state, cfg, info) {
    info = info || {};
    if (!res || !res.inp || typeof res.inp !== "object") throw new Error("buildModel: חסרים נתוני הבקשה (res.inp)");
    if (!state || typeof state !== "object" || !state.system || !state.pilot) throw new Error("buildModel: חסרים state.system ו-state.pilot");
    const errs = validateSel(state.pilot); if (errs.length) throw new Error("buildModel: " + errs.join(" "));
    const heightM = res.inp.heightM; if (!(isNum(heightM) && heightM > 0)) throw new Error("buildModel: גובה הפעילות בבקשה חסר או אינו תקין");
    if (!state.auto || typeof state.auto !== "object") throw new Error("buildModel: חסר state.auto (תוצאת הזיהוי האוטומטי) — בלעדיו אי אפשר לאמת שערכי המערכת תואמים לבקשה");
    const A = areaOf(res), stale = staleProblems(res, state.auto, state.system, cfg, A, heightM); if (stale.length) throw new Error("buildModel: נתונים ישנים — " + stale.join(" "));
    const sel = canonSel(state.pilot), sys = canonSel(state.system), changes = diffSel(sys, sel), warns = [], route = !!res.area;
    const dc = checkDeclaration(state.declaration, cfg), needsDeclaration = changes.length > 0 && !dc.decl;
    const uas = sel.aircraft.map(a => {
      const g = intrinsicGrc(a, sel.density), f = g.igrc == null ? null : finalGrc(g.igrc, g.col, sel);
      return { name: a.name, dim: a.dim, speed: a.speed, mtom: a.mtom, listed: a.listed, colLabel: colLabel(g.col), col: g.col, igrc: g.igrc, final: f ? f.final : null, fin: f, outOfSora: g.outOfSora, note: g.note };
    });
    if (!uas.length) warns.push("לא נבחר כלי טיס — אי אפשר לחשב iGRC.");
    // הגובה נגזר מהבקשה (לא מסימון נפרד), כדי שהמסמך והבקשה לא יסתרו זה את זה
    const air = Object.assign({}, sel.air, { above500ft: heightM > FT500_M });
    const ia = initialArc(air), arc0 = ia.arc, arc = effectiveArc(arc0, sel.authorityArc), bvlos = res.inp.vlos !== true, tm = TMPR[arc];   // VLOS/BVLOS נקבע בבקשה בלבד (לא בבחירות המטיס): ערך חסר ← BVLOS (שמרני)
    uas.forEach(u => { u.sail = u.final == null ? null : sailFor(u.final, arc); });
    const bad = uas.filter(u => u.outOfSora || u.final == null || u.sail == null);
    const blocked = !uas.length || bad.length > 0, ok = blocked ? [] : uas;
    if (bad.length) warns.push("כלי הטיס " + bad.map(u => u.name).join(", ") + " מחוץ ל-SORA (קטגוריה מאושרת / GRC מעל 7) — אי אפשר להשלים הערכה ולכן לא נקבעו SAIL, יעדי בטיחות (OSO) ו-Containment.");
    if (blocked) uas.forEach(u => { u.sail = null; });   // הערכה חסומה: אין SAIL לאף כלי טיס
    uas.forEach(u => { u.status = bad.indexOf(u) >= 0 ? "out" : blocked ? "blocked" : "ok"; u.sailHe = u.status === "out" ? TEXT.outOfSora : u.status === "blocked" ? TEXT.notDetermined : u.sail; });
    // המכריע: SAIL גבוה יותר; בשוויון — GRC סופי גבוה יותר, ואחריו עמודת גודל גדולה יותר, ולבסוף שם (לא תלוי בסדר הרשימה)
    const better = (u, m) => { const a = SAILS.indexOf(u.sail), b = SAILS.indexOf(m.sail); return a !== b ? a > b : u.final !== m.final ? u.final > m.final : u.col !== m.col ? u.col > m.col : u.name < m.name; };
    const gov = ok.length ? ok.reduce((m, u) => (better(u, m) ? u : m), ok[0]) : null;
    const maxSpeed = uas.reduce((m, u) => Math.max(m, u.speed || 0), 0) || 0;
    const vol = operationalVolume({ heightM, speed: maxSpeed, windMs: sel.windMs, reactionS: sel.reactionS, gpsM: sel.gpsM, termination: sel.termination });
    // כיסוי האזור הסמוך: auto.adjacent.adjKm הוא הרדיוס שהמערכת העריכה לפי צי כלי הטיס שבבקשה. אם הצי של המטיס דורש רדיוס גדול יותר (מהירות מוגברת / כלי נוסף), הצפיפות שהוערכה לרדיוס הקטן אינה תקפה לרדיוס הנדרש.
    // הסריקה עצמה כיסתה תמיד ישובים עד 35 ק״מ (auto.adjacent.scanMax.km), ולכן הצפיפות לרדיוס הנדרש מחושבת במדויק מ-auto.adjacent.nearest (adjRowAt) — לא לפי הישוב הצפוף ביותר ב-35 ק״מ. חסם שמרני (scanMax, ואם גם הוא חסר או אינו מכסה את הרדיוס — ללא הגבלה)
    // חל רק כשהחישוב המדויק אינו אפשרי (אין nearest תקין, או שהרדיוס הנדרש גדול ממה שנסרק). ההעלאה חלה על הערך הנגזר מהמערכת בלבד: כשהצפיפות שבבחירת המטיס שווה לערך המערכת (לא שונתה, או "אושרה" באותו ערך — אין הבדל בין השניים) היא מועלית לערך הנדרש;
    // ערך אחר שהמטיס קבע (גבוה או נמוך) הוא שינוי מוצהר ונשאר כפי שהוא. השינוי מוצג תמיד ב-adjCoverage ובשורה בסעיף 8; אזהרה (m.warnings) רק כשהערך הועלה או כשערך המטיס נמוך מהערך הנגזר מהמערכת לרדיוס הנדרש
    const reqKm = adjacentKm(maxSpeed), adj = state.auto.adjacent, evalKm = adj.adjKm;
    let adjPop = sel.adjPop, adjCov = null;
    if (reqKm > evalKm + 1e-9) {
      const sm = adj.scanMax, smOk = !!sm && typeof sm === "object" && POP_LIMITS.indexOf(sm.adjPop) >= 0 && isNum(sm.km) && sm.km > 0, covers = smOk && sm.km + 1e-9 >= reqKm;
      const dRow = Number.isInteger(sys.density) && sys.density >= 0 && sys.density <= 6 ? sys.density : null, exact = covers && dRow !== null && nearestOk(adj.nearest);
      const requiredPop = exact ? rowToPop(adjRowAt(dRow, adj.nearest, reqKm)) : covers ? sm.adjPop : INF, pilotSet = sel.adjPop !== sys.adjPop;
      if (!pilotSet && requiredPop > sel.adjPop) adjPop = requiredPop;
      adjCov = { requiredKm: reqKm, evaluatedKm: evalKm, scannedKm: smOk ? sm.km : evalKm, basis: exact ? "exact" : "conservative", systemPop: sys.adjPop, requiredPop, pilotPop: sel.adjPop, usedPop: adjPop, raised: adjPop !== sel.adjPop, pilotSet, pilotBelow: pilotSet && sel.adjPop < requiredPop };
      if (adjCov.raised || adjCov.pilotBelow) warns.push(covText(adjCov));
    }
    const oso = gov ? osoFor(gov.sail) : [];
    uas.forEach(u => { u.cont = !blocked && u.sail ? containment(u.col, u.sail, adjPop, sel.assembly, sel.shelterAdj, u) : null; });
    // המחמיר: רמת Containment גבוהה יותר; בשוויון — SAIL גבוה יותר, ואז עמודת גודל גדולה יותר, ואז שם (תוצאה זהה בכל סדר של הרשימה)
    const worseCont = (u, w) => { const a = LEVEL_RANK[u.cont.level], b = LEVEL_RANK[w.cont.level]; if (a !== b) return a > b; const sa = SAILS.indexOf(u.sail), sb = SAILS.indexOf(w.sail); if (sa !== sb) return sa > sb; if (u.col !== w.col) return u.col > w.col; return u.name < w.name; };
    const worst = uas.filter(u => u.cont).reduce((w, u) => (!w || worseCont(u, w) ? u : w), null);
    const cont = worst ? Object.assign({}, worst.cont, { aircraft: worst.name }) : null;
    if (cont && cont.level === "X") warns.push("ערכי האזור הסמוך (צפיפות והתקהלות) אינם עומדים בדרישות Containment עבור ה-SAIL הזה (X) — נדרש להגביל את הפעילות או להעריך מחדש.");
    const finals = ok.map(u => u.final);
    const lenM = route ? (isNum(res.area.lengthM) ? res.area.lengthM : A ? A.lengthM : 0) : 0, hw = route ? (isNum(res.area.halfWidth) ? res.area.halfWidth : A ? A.R : 0) : 0, circR = isNum(res.R) ? res.R : A ? A.R : 0;
    const areaTxt = route && res.area.kind === "poly"
      ? { kind: "poly", text: "פוליגון בשטח " + (isNum(res.area.areaM2) ? (res.area.areaM2 / 1e6).toFixed(2) : "?") + " קמ״ר, " + (Array.isArray(res.area.pts) ? res.area.pts.length : 0) + " פינות, מרווח " + hw + " מ׳ מסביבו" + (Array.isArray(res.area.cuts) && res.area.cuts.length ? ", ללא " + res.area.cuts.length + " קטעים שאין בהם טיסה" : "") }
      : route
      ? { kind: "route", text: "נתיב באורך " + (lenM / 1000).toFixed(2) + " ק״מ, " + (Array.isArray(res.area.pts) ? res.area.pts.length : 0) + " נקודות, רוחב " + hw + " מ׳ מכל צד של הציר" }
      : { kind: "circle", text: "עיגול ברדיוס " + circR + " מ׳ סביב נקודת מרכז" };
    const auto = state.auto, aAir = auto.air;
    const strs = (a, n, w) => (Array.isArray(a) ? a.filter(x => typeof x === "string").slice(0, n).map(x => clip(x, w)) : []);
    const rsn = (a, n) => (Array.isArray(a) ? a.filter(x => typeof x === "string").slice(0, n).map(x => clipSoft(x, TEXT_MAX)) : []);   // נימוקים: חיתוך רך (ראו cutAt), לא 500 תווים באמצע מילה
    const autoBasis = Array.isArray(auto.basis) ? auto.basis.filter(b => b && typeof b.key === "string").map(b => ({ key: b.key, label: clip(b.label, 100), reasons: rsn(b.reasons, 10) })) : [];
    const R = isNum(res.R) ? res.R : A ? A.R : 0;
    const afl = (Array.isArray(res.airfields) ? res.airfields : []).filter(a => a && typeof a === "object" && isNum(a.d)).slice(0, 5).map(a => ({ name: clip(a.name || a.icao, 60), type: String(a.type || ""), d: Math.max(0, Math.round(a.d - R)) }));
    return {
      version: VERSION, verify: VERIFY, info, area: areaTxt, heightM, bvlos, blocked, feasible: !blocked && !(cont && cont.level === "X"),
      density: { row: sel.density, he: DENSITY_ROWS[sel.density].he, en: DENSITY_ROWS[sel.density].en, system: sys.density, changed: sel.density !== sys.density, reasons: rsn(auto.density && auto.density.reasons, 10) },
      uas, governing: gov ? gov.name : "", finalMax: finals.length ? Math.max.apply(null, finals) : null,
      air: { aec: ia.aec, aecHe: ia.he, initial: arc0, effective: arc, override: arc !== arc0, tmpr: bvlos ? tm : null, tmprVlos: !bvlos, reasons: rsn(aAir.reasons, 20), inputs: air,
        provenance: { checked: strs(aAir.checked, 12, 30), assumed: strs(aAir.assumed, 12, 30), source: typeof aAir.source === "string" ? clip(aAir.source, 120) : "", complete: typeof aAir.airCheckComplete === "boolean" ? aAir.airCheckComplete : null, gaps: strs(aAir.gaps, 10, 300), known: true } },
      sail: gov ? gov.sail : null, oso, vol, adjKm: adjacentKm(maxSpeed), cont, mitigations: { m1a: sel.m1a, m1b: sel.m1b, m1c: sel.m1c, m2: sel.m2 },
      adjPop, adjCoverage: adjCov, assembly: sel.assembly, shelterAdj: sel.shelterAdj, params: { windMs: sel.windMs, reactionS: sel.reactionS, gpsM: sel.gpsM, termination: sel.termination },
      airfields: afl, warnings: warns,
      systemSel: sys, pilotSel: sel, changes, declaration: dc.decl, declarationProblem: dc.problem, needsDeclaration,
      auto: { known: true, complete: true, basis: autoBasis, osmBase: auto.facts && typeof auto.facts.osmBase === "string" ? clip(auto.facts.osmBase, 40) : "" }
    };
  }

  /* ---------- מבנה המסמך (בלוקים) — משמש את ה-Word ואת הסיכום שעל המסך ---------- */
  // m = buildModel(...). מחזיר {title, subtitle, blocks:[{t:"h"|"p"|"kv"|"table"|"list", ...}]}. טקסט: מחרוזת (שורות ב-\n); התאים בטבלה — מחרוזות. p.keep = הפסקה צמודה למה שאחריה (כותרת טבלה)
  // זורק אם יש שינויי מטיס בלי הצהרה תקפה (m.needsDeclaration): מסמך כזה אינו מופק
  function docModel(m) {
    if (m.needsDeclaration) throw new Error("docModel: יש שינויים של המטיס ואין הצהרת אחריות תקפה" + (m.declarationProblem ? " (" + m.declarationProblem + ")" : ""));
    // H: כותרת סעיף. text נשאר המחרוזת המלאה ("7. רמת האבטחה והשלמות (SAIL) — Step #7"); בנוסף num / title / tag / sub — כדי שהמסמך יצייר מספר, שם ושלב בתאים נפרדים (docx.js, design 2)
    const STEP_HE = s => s.replace(/Steps #(\d+) עד #(\d+)/, "שלבים $1–$2").replace(/Step #(\d+) ו-Step #(\d+)/, "שלבים $1–$2").replace(/Step #(\d+)/, "שלב $1");
    const B = [], H = text => {
      const h = { t: "h", text }, mn = /^(\d+)\.\s+(.*)$/.exec(text); let rest = mn ? mn[2] : text;
      if (mn) h.num = mn[1];
      const ms = /\s+—\s+(Steps?\s.*)$/.exec(rest); if (ms) { h.tag = STEP_HE(ms[1]); rest = rest.slice(0, ms.index); }
      const mv = /\s+—\s+(Flight Geography.*)$/.exec(rest); if (mv) { h.sub = mv[1].replace(/,\s*/g, " · "); rest = rest.slice(0, mv.index); }
      h.title = rest; B.push(h);
    }, P = (text, o) => B.push(Object.assign({ t: "p", text }, o || {})), SUB = text => B.push({ t: "sub", text }), KV = rows => B.push({ t: "kv", rows }), TB = (head, rows, w, o) => B.push(Object.assign({ t: "table", head, rows, w }, o || {})), LI = items => B.push({ t: "list", items });
    // המסמך נקי לקריאה בידי הרשות (בקרת טיס) והוא גרסה אחת בלבד, זהה בכל מקום (הורדה, תיקיית הבקשה, המייל, ה-ZIP והגיבוי): אין בו הערות למבקש, תזכורות "למחיקה לפני השליחה" או הוראות בדיקה.
    // מה שהמבקש צריך לבדוק (TEXT.pilotNotes, ו-VERIFY) מוצג בכרטיס שעל המסך (soraui.js) ולא בקובץ. מה שהוא תוכן של הערכת הסיכונים עצמה — הנחות, מגבלות השיטה ומה נבדק — נשאר בקובץ כמשפט עובדתי, במקום שבו הוא שייך
    const i = m.info || {}, sailTxt = m.sail ? "SAIL " + m.sail : TEXT.notDetermined, sy = m.systemSel, sv = k => fmtVal(k, selGet(sy, k));
    // בסיס הערך: שורה לכל נימוק (נקודה כשיש כמה). short — ערך שפירוטו בסעיף 6: השורה הראשונה והפניה
    const bk = (key, short) => { const b = m.auto.basis.find(x => x.key === key); if (!b || !b.reasons.length) return "לא נמסר פירוט בסיס"; const r = short && b.reasons.length > 1 ? [b.reasons[0], "הפירוט — בסעיף 6 (ממצאי בדיקת המרחב האווירי)."] : b.reasons; return cutAt(r.length > 1 ? r.map(x => "• " + x).join("\n") : r[0], TEXT_MAX); };
    B.push({ t: "summary", items: [["רמת אבטחה (SAIL)", sailTxt], ["GRC סופי", m.finalMax != null ? String(m.finalMax) : "—"], ["ARC שיורי", m.air.effective.toUpperCase()], ["Containment נדרש", m.cont ? (m.cont.level === "X" ? "מחוץ לתחום" : ROBUST_HE[m.cont.level]) : "—"], ["סוג הפעלה", m.bvlos ? "BVLOS" : "VLOS"]] });
    P("מסמך זה נערך בנוסף לבקשה לסגירה אווירית (נספח ג׳ לפמ״ת א-11) ומתייחס לאותו אזור. הוא הערכת סיכונים לפי מתודולוגיית " + m.version + ", המבוססת על נתוני הבקשה ועל נתוני הסביבה של אזור הפעילות (סעיפים 2–3).", { size: 19 });
    P(TEXT.docBasis, { size: 18, color: "444444" });

    H("1. תיאור הפעילות (ConOps) — Step #1");
    KV([
      ["אתר / אזור", i.site || ""],
      ["אזור הפעילות (Flight Geography)", m.area.text],
      ["גובה טיסה מרבי (AGL)", Math.round(m.heightM) + " מ׳ (" + Math.round(m.heightM * 3.28084 * 10) / 10 + " רגל)"],
      ["מועד הפעילות", i.when || ""],
      ["סוג הפעלה", m.bvlos ? "BVLOS — מעבר לטווח ראייה" : "VLOS — בטווח ראייה של הטייס"],
      ["מהות הפעילות", i.purpose || ""],
      ["כלי טיס", m.uas.map(u => u.name).join("; ") || "—"],
      ["מבקש / מפעיל", i.requester || ""],
      ["אנשי קשר בשטח", i.contacts || ""]
    ]);

    H("2. " + TEXT.systemSection);
    P("הערכים שלהלן הם הערכים שבהם נעשתה ההערכה, לפי נתוני הבקשה ונתוני OpenStreetMap; ליד כל ערך מצוין הבסיס שלו." + (m.auto.osmBase ? " נתוני OpenStreetMap נכון ל-" + fmtAt(m.auto.osmBase) + " (שעון ישראל)." : ""), { size: 18, color: "444444", keep: true });
    // סעיף 2 מציג את הערכים שבהם נעשה החישוב בפועל (ערכי המפעיל). ערך שהמפעיל קבע בעצמו מסומן כך, והבסיס שלו הוא סעיף 3
    const chg = new Set(m.changes.map(c => c.key)), pl = m.pilotSel, fv = k => fmtVal(k, selGet(pl, k)), SETBY = "נקבע על ידי המפעיל (סעיף 3).";
    const bs = (key, txt) => (chg.has(key) ? SETBY : txt), derivedBCD = !!(sy.air.classBCD && !pl.air.classBCD && !pl.air.controlled);
    const mitSel = Object.keys(MITIGATIONS).filter(k => pl[k] !== "none"), mitCh = Object.keys(MITIGATIONS).some(k => chg.has(k));
    const acRows = pl.aircraft.map(a => {
      const sa = sy.aircraft.find(x => x.name === a.name), spec = fmtVal("aircraft:x:dim", a.dim) + " / " + fmtVal("aircraft:x:speed", a.speed) + " / " + fmtVal("aircraft:x:mtom", a.mtom);
      const edited = ["dim", "speed", "mtom"].some(f => chg.has("aircraft:" + a.name + ":" + f));
      return ["כלי טיס — " + a.name + " (מימד / מהירות / מסה)", spec, edited ? SETBY : sa && sa.listed ? "לפי מפרט כלי הטיס." : "מפרט כלי הטיס כפי שנמסר על ידי המפעיל."];
    });
    const DEF = "הערך שבו נעשה החישוב.";
    TB(["נושא", "ערך", "בסיס"], [
      ["צפיפות אוכלוסין באזור הפעילות", fv("density"), bs("density", bk("density"))],
      ["צפיפות ממוצעת באזור הסמוך", fv("adjPop"), bs("adjPop", bk("adjPop"))],
      ["התקהלות חיצונית במרחק עד 1 ק״מ", fv("assembly"), bs("assembly", bk("assembly"))],
      ["סביבת שדה תעופה / מנחת", fv("air.airportEnv"), bs("air.airportEnv", bk("air.airportEnv"))],
      ["מרחב מבוקר B/C/D בסביבת השדה", fv("air.classBCD"), derivedBCD ? "אינו חל: נגזר מהערך שנקבע ל״מרחב אווירי מבוקר״ (סעיף 3)." : bs("air.classBCD", bk("air.classBCD"))],
      ["מרחב אווירי מבוקר (CTR/TMA)", fv("air.controlled"), bs("air.controlled", bk("air.controlled", true))],
      ["Mode-S Veil או TMZ", fv("air.modeS"), bs("air.modeS", bk("air.modeS"))],
      ["פעילות מעל אזור עירוני", fv("air.urban"), bs("air.urban", chg.has("density") ? "לפי נתוני OpenStreetMap." : bk("air.urban"))],
      ["גובה מעל 500 רגל AGL (נגזר מהבקשה)", yn(m.heightM > FT500_M), bk("above500ft")],
      ["מרחב אטיפי או מופרד", fv("air.atypical"), bs("air.atypical", bk("air.atypical"))],
      ["הפחתות סיכון קרקע (M1/M2)", mitSel.length ? mitSel.map(k => MITIGATIONS[k].he + ": " + fv(k)).join("\n") : "לא נטענו", (mitCh ? SETBY + " " : "") + "הפחתה היא טענה של המפעיל הדורשת אסמכתא."],
      ["מיגון באזור הסמוך", fv("shelterAdj"), bs("shelterAdj", pl.shelterAdj ? "—" : "לא נטען מיגון באזור הסמוך.")],
      ["הגדלת ARC בידי הרשות", fv("authorityArc"), bs("authorityArc", pl.authorityArc ? "—" : "לא הוגדרה הגדלה בידי הרשות.")],
      ["שיטת סיום טיסה", fv("termination"), bs("termination", DEF)], ["זמן תגובה", fv("reactionS"), bs("reactionS", DEF)], ["רוח מרבית", fv("windMs"), bs("windMs", DEF)], ["שגיאת מיקום GNSS", fv("gpsM"), bs("gpsM", DEF)]
    ].concat(acRows), [2500, 2600, 4200], { lead: true });

    H("3. " + TEXT.changesSection);
    if (!m.changes.length) P(TEXT.noChanges + ".", { size: 20 });
    else {
      P((m.changes.length === 1 ? "המפעיל קבע ערך אחד בהערכה" : "המפעיל קבע " + m.changes.length + " ערכים בהערכה") + ". כל ערך שנקבע על ידי המפעיל הוא החלטה שלו בלבד; החישובים בסעיפים הבאים נעשו לפי ערכיו.", { size: 19, keep: true });
      TB(["נושא", "הערך שנקבע"], m.changes.map(c => [c.label, c.pilotHe]), [5000, 4300], { lead: true });
      // B/C/D נגזר מ-"מרחב מבוקר" (canonSel): כשהמטיס ביטל את "מרחב מבוקר" וערך המערכת של B/C/D היה "כן" — B/C/D אינו חל, וזה נאמר במפורש (בלי שורה נפרדת ברשימת השינויים)
      if (m.systemSel.air.classBCD && !m.pilotSel.air.classBCD && !m.pilotSel.air.controlled) P("בעקבות הערך שנקבע ל״מרחב אווירי מבוקר״ גם ״מרחב מבוקר B/C/D בסביבת השדה״ אינו חל (מרחב B/C/D הוא מרחב מבוקר מעצם הגדרתו).", { size: 18, color: "444444" });
      P("הצהרת אחריות שאושרה על ידי המפעיל", { bold: true, size: 20, keep: true });
      KV([["גרסת ההצהרה", String(m.declaration.v)], ["מועד האישור (שעון ישראל)", fmtAt(m.declaration.at)], ["נוסח ההצהרה", m.declaration.text]]);
    }

    H("4. נפח תפעולי — Flight Geography, Contingency Volume, Ground Risk Buffer");
    P("הנפח התפעולי (Operational Volume) הוא ה-Flight Geography בתוספת Contingency Volume; סביבו, על הקרקע, נמצא אזור חיץ קרקעי (Ground Risk Buffer). הסיכון האווירי נבחן בנפח התפעולי, וצפיפות האוכלוסין — בשטח הקרקע שמתחת לנפח התפעולי ולאזור החיץ. המרווחים בטבלה מחושבים בנוסחאות מפושטות. הערכת הצפיפות (סעיף 2) מתייחסת לשטח המבוקש בלבד, ולא למרווחים אלה.", { size: 19, keep: true });
    TB(["רכיב", "מרווח (מ׳)", "בסיס החישוב"], [
      ["Flight Geography (FG) — שגיאת מיקום", String(m.vol.fg), "שגיאת מיקום GNSS משוערת: " + m.params.gpsM + " מ׳"],
      ["Contingency Volume (CV)", String(m.vol.cv), "(מהירות מרבית + רוח) × זמן תגובה: (" + f1(m.uas.reduce((x, u) => Math.max(x, u.speed || 0), 0)) + " + " + m.params.windMs + ") × " + m.params.reactionS + " שנ׳"],
      ["Ground Risk Buffer (GRB)", String(m.vol.grb), m.vol.basis],
      ["סה״כ מרווח מעבר לאזור המבוקש", String(m.vol.total), ""]
    ], [4200, 1800, 3300], { lead: true });

    H("5. סיכון קרקע (Ground Risk) — Step #2 ו-Step #3");
    KV([["צפיפות אוכלוסין (הערך שבו נעשה החישוב)", m.density.he + "\n" + m.density.en]]);
    P(m.density.changed ? "הצפיפות נקבעה על ידי המפעיל (סעיף 3)." : "הצפיפות נקבעה לפי נתוני OpenStreetMap (סעיף 2).", { size: 18, color: "444444" });
    TB(["כלי טיס", "מימד אופייני / מהירות / מסה", "עמודה בטבלה", "iGRC", "הפחתות שנטענו", "GRC סופי"], m.uas.map(u => [
      u.name,
      (u.dim != null ? f1(u.dim) + " מ׳" : "—") + " / " + (u.speed != null ? f1(u.speed) + " מ/ש׳" : "—") + " / " + (u.mtom != null ? f1(u.mtom) + " ק״ג" : "—"),
      u.colLabel,
      u.igrc == null ? TEXT.outOfSora : String(u.igrc),
      u.fin ? (["m1a", "m1b", "m1c", "m2"].filter(k => u.fin.credits[k]).map(k => k.toUpperCase().replace("M1", "M1(").replace(/([ABC])$/, "$1)") + " " + u.fin.credits[k]).join(", ") || "ללא") + (u.fin.capped ? " (סך M1 הוגבל ל-3−)" : "") : "—",
      u.final == null ? "—" : String(u.final) + (u.fin && u.fin.floored ? " (רצפת עמודה)" : "")
    ]), [1900, 2300, 1500, 800, 1900, 900]);
    P("הסבר: (1) iGRC לפי Table 2 — העמודה היא הראשונה משמאל שמתאימה גם למימד וגם למהירות (ערכי העמודה הם מרביים, והשוואה כוללת). (2) הפחתות M1 מצטברות עד 3− ואינן מורידות את ה-GRC מתחת לערך ״שטח מבוקר״ בעמודה; M2 חלה אחריהן. (3) מסה עד 250 גרם ועד 25 מ/ש׳ — iGRC 1 (פרט להתקהלויות).", { size: 17, color: "444444" });
    const claimed = ["m1a", "m1b", "m1c", "m2"].filter(k => m.mitigations[k] && m.mitigations[k] !== "none");
    if (claimed.length) {
      P("הפחתות שהמפעיל טוען להן — נדרשת אסמכתא לכל אחת (Annex B):", { bold: true, size: 20, keep: true });
      TB(["הפחתה", "רמת חוסן", "מה נדרש להראות"], claimed.map(k => [MITIGATIONS[k].he, LV[m.mitigations[k]], ({
        m1a: "הערכת מיגון (Sheltering): קיום מחסה בפועל באזור התוצאה, ותיעוד.",
        m1b: "הגבלות תפעוליות: צמצום משך הפעילות/מיקום/אנשים באזור, ותיעוד מגבלות מחייבות בנוהל.",
        m1c: "תצפית קרקעית: משקיפים בשטח שמסוגלים לזהות נוכחות אנשים ולעצור/להסיט את הפעילות.",
        m2: "הפחתת השפעת פגיעה: מצנח/מגן/עיצוב שמוכחים להפחית אנרגיית פגיעה, ותיעוד בדיקות."
      })[k]]), [3200, 1500, 4600], { lead: true });
    } else P("המפעיל לא טוען להפחתות סיכון קרקע (M1/M2): ה-GRC הסופי שווה ל-iGRC.", { size: 19 });

    H("6. סיכון אווירי (Air Risk) — Steps #4 עד #6");
    KV([
      ["Airspace Encounter Category (AEC)", "AEC " + m.air.aec + " — " + m.air.aecHe],
      ["ARC התחלתי", ARC_HE[m.air.initial]],
      ["הגדלה בידי הרשות", m.air.override ? "כן — ARC הועלה ל-" + m.air.effective.toUpperCase() : "אין"],
      ["הפחתות אסטרטגיות (Step #5)", "לא נטענו (גם לא הפחתה בגין VLOS)"],
      ["ARC שיורי", ARC_HE[m.air.effective]],
      ["TMPR (Step #6)", m.air.tmprVlos ? "הפעלה ב-VLOS: הימנעות מתנגשות בעין הטייס (see-and-avoid)" : "BVLOS: TMPR " + m.air.tmpr[0] + ", חוסן " + m.air.tmpr[1]]
    ]);
    const AIR_LBL = { airportEnv: "סביבת שדה תעופה", classBCD: "מרחב B/C/D בסביבת השדה", controlled: "מרחב מבוקר (CTR/TMA)", modeS: "Mode-S Veil/TMZ", urban: "אזור עירוני", above500ft: "גובה מעל 500 רגל AGL", atypical: "מרחב אטיפי או מופרד" };
    const lbl = k => AIR_LBL[k] || k, pv = m.air.provenance, ai = m.air.inputs, byAir = {};
    m.auto.basis.forEach(b => { byAir[b.key] = b.reasons; });
    SUB("ערכי הקלט לקביעה");
    P("הערכים שבהם נעשה החישוב (ראו סעיפים 2–3).", { size: 18, color: "444444", keep: true });
    KV([["סביבת שדה תעופה", yn(ai.airportEnv) + (ai.airportEnv ? " (מרחב מבוקר B/C/D: " + yn(ai.classBCD) + ")" : "")], ["מרחב מבוקר", yn(ai.controlled)], ["Mode-S Veil/TMZ", yn(ai.modeS)], ["אזור עירוני", yn(ai.urban)], ["גובה מעל 500 רגל AGL", yn(ai.above500ft)], ["מרחב אטיפי", yn(ai.atypical)]]);
    SUB("ממצאי בדיקת המרחב האווירי");
    // ממצאי המערכת מוצגים רק לערך שהמפעיל לא שינה (ערך ששונה מתועד בסעיף 3). שורת "הבדיקה אינה שלמה" מוצגת בנפרד, כרשימת הנחות
    const airLines = k => (byAir[k] || []).filter(x => typeof x === "string" && !/^בדיקת המרחב האווירי שהתקבלה אינה שלמה/.test(x)).map(x => "• " + x).join("\n");
    const rows6 = [];
    if (pv.source) rows6.push(["מקור נתוני המרחב האווירי", pv.source]);
    rows6.push(["נבדקו", pv.checked.length ? pv.checked.map(k => "• " + lbl(k) + (k === "airportEnv" ? " (OpenStreetMap)" : k === "above500ft" ? " (מהבקשה)" : k === "urban" ? " (נגזר מהצפיפות)" : k === "controlled" ? " (לפי נתוני AIP הדיגיטליים וקרבת שדות תעופה ב-OpenStreetMap)" : "")).join("\n") : "—"]);
    if (pv.assumed.length) rows6.push(["לא נבדקו והונחו", pv.assumed.map(k => "• " + lbl(k)).join("\n")]);
    if (!chg.has("air.controlled") && airLines("air.controlled")) rows6.push(["מרחב מבוקר (CTR/TMA)", airLines("air.controlled")]);
    if (!chg.has("air.modeS") && airLines("air.modeS")) rows6.push(["Mode-S Veil / TMZ", airLines("air.modeS")]);
    if (m.airfields.length) rows6.push(["שדות ומנחתים בקרבת האזור (OpenStreetMap; מרחק מקצה האזור)", m.airfields.map(a => "• " + (a.name || "ללא שם") + " — " + fmtKm(a.d) + " ק״מ").join("\n")]);
    KV(rows6);
    if (pv.complete === false || pv.gaps.length) {
      SUB("הנחות והגבלות בנתוני המרחב האווירי");
      if (pv.gaps.length) LI(pv.gaps.map(g => stripEnd(g) + ".")); else P("בדיקת המרחב האווירי שהתקבלה אינה שלמה.", { size: 18, color: "444444" });
    }
    if (pv.assumed.some(k => k === "controlled" || k === "modeS")) P(TEXT.airAssumption + ".", { size: 18, color: "444444" });

    H("7. רמת האבטחה והשלמות (SAIL) — Step #7");
    TB(["כלי טיס", "GRC סופי", "ARC שיורי", "SAIL"], m.uas.map(u => [u.name, u.final == null ? "—" : String(u.final), m.air.effective.toUpperCase(), u.sailHe]), [4300, 1500, 1700, 1800]);
    P(m.sail ? "ה-SAIL המכריע (הגבוה מבין כלי הטיס): " + sailTxt + " — כלי הטיס: " + m.governing + ". יעדי הבטיחות (OSO) וה-Containment נקבעים לפיו." : "לא נקבע SAIL — לפחות כלי טיס אחד מחוץ ל-SORA או שלא נבחר כלי טיס.", { bold: true, size: 20 });

    H("8. אזור סמוך ו-Containment — Step #8");
    KV([
      ["רדיוס האזור הסמוך (Adjacent Area)", f1(m.adjKm) + " ק״מ מהנפח התפעולי (מרחק של 3 דקות במהירות מרבית; לפחות 5 ולא יותר מ-35 ק״מ)"],
      ["ערכי האזור הסמוך (הערכים שבהם נעשה החישוב)", "• צפיפות ממוצעת באזור הסמוך: " + popHe(m.adjPop) + "\n• התקהלות חיצונית במרחק עד 1 ק״מ: " + ASM_HE[m.assembly] + (m.shelterAdj ? "\n• מיגון חל באזור הסמוך" : "")]
    ].concat(m.adjCoverage ? [["כיסוי הסריקה של האזור הסמוך", covText(m.adjCoverage)]] : []).concat([
      ["Containment נדרש (המחמיר מבין כלי הטיס)", m.cont ? (m.cont.level === "X" ? "מחוץ לטבלה (X) — אי אפשר לעמוד בדרישות עם הערכים שנבחרו" : "חוסן " + ROBUST_HE[m.cont.level]) + "\n" + m.cont.table + (m.uas.length > 1 ? "\nכלי הטיס שקבע: " + m.cont.aircraft : "") : TEXT.notDetermined]
    ]));
    if (m.uas.length > 1 && m.cont) TB(["כלי טיס", "SAIL", "Containment"], m.uas.map(u => [u.name, u.sail || "—", u.cont ? (u.cont.level === "X" ? "X — מחוץ לתחום" : ROBUST_HE[u.cont.level]) : "—"]), [4600, 1500, 3200]);
    P("הצפיפות באזור הסמוך וההתקהלויות נקבעו מנתוני OpenStreetMap (ערים, עיירות, פרברים וכפרים; אצטדיונים, מסלולי מרוצים, פארקי שעשועים ואולמות אירועים). מרחב אווירי באזור הסמוך לא נבדק. " + TEXT.adjLimit, { size: 18, color: "444444" });

    H("9. יעדי בטיחות תפעוליים (OSO) — Step #9");
    P(m.sail ? "הדרישות מתייחסות ל-" + sailTxt + "." : "לא ניתן להציג דרישות OSO — לא נקבע SAIL.", { size: 19 });
    if (m.oso.length) {
      TB(["יעד", "תיאור", "חוסן נדרש"], m.oso.map(o => [o.code, o.he + "\n" + o.en + (o.note ? "\n" + o.note : ""), ROBUST_HE[o.level] + (o.alt ? "\nלפי EASA:\n" + ROBUST_HE[o.alt] : "")]), [1200, 6000, 2100], { mute: [1] });
      P("האסמכתאות ליעדי הבטיחות מוחזקות אצל המפעיל ויוצגו לפי דרישת הרשות.", { size: 19 });
    }
    P("טבלת ה-OSO של SORA 2.5 כוללת 17 יעדים — OSO#01 עד OSO#09, OSO#13, OSO#16 עד OSO#20, OSO#23 ו-OSO#24. היעדים שמספרם 10–12, 14–15 ו-21–22, הידועים מ-SORA 2.0, אינם מופיעים בטבלה זו.", { size: 17, color: "444444" });

    H("10. נהלי חירום");
    P("נהלי החירום הם חלק מ-Comprehensive Safety Portfolio (Step #10).", { size: 18, color: "444444", keep: true });
    TB(["תרחיש", "פעולת הטייס / הצוות"], [
      ["אובדן קישור (C3)", "המתנה קצרה לחידוש הקישור, ואם לא חודש — חזרה אוטומטית לנקודת הבית (RTH) בגובה בטוח מעל המכשולים; הודעה לצוות ולאנשי הקשר."],
      ["תקלת ניווט / סטייה מהאזור", "מעבר לשליטה ידנית; אם הסטייה ממשיכה — נחיתה מיידית בנקודה פנויה בתוך הנפח התפעולי; קריאה לצוות לפינוי הסביבה."],
      ["סוללה נמוכה", "חזרה לנחיתה לפי סף ההתראה; אסור להמשיך בפעילות מתחת לסף; החלפת סוללה לפני טיסה נוספת."],
      ["תנאי מזג אוויר חורגים", "הפסקת הפעילות ונחיתה כשהרוח או הראות חורגים ממגבלות היצרן או מהמגבלות שנקבעו בנוהל (OSO#23)."],
      ["כניסת אדם או כלי טיס מאויש לאזור", "הפסקת הפעילות ונחיתה/שמירה בגובה בטוח לפי מיקום הכלי; הודעה לגורמי הפיקוח/הרשות לפי הצורך."],
      ["אירוע או פגיעה", "נחיתה בטוחה, סיוע לנפגעים, קריאה לכוחות הצלה, תיעוד והודעה לרשות לפי החובה."]
    ], [2600, 6700], { lead: true });

    H("11. סיכום והצהרה");
    LI([
      "אזור הפעילות: " + m.area.text + "; גובה מרבי " + Math.round(m.heightM) + " מ׳ AGL; " + (m.bvlos ? "BVLOS" : "VLOS") + ".",
      "צפיפות אוכלוסין: " + m.density.he + ".",
      "GRC סופי (הגבוה מבין כלי הטיס): " + (m.finalMax != null ? m.finalMax : "—") + "; ARC שיורי: " + m.air.effective.toUpperCase() + "; " + sailTxt + ".",
      "Containment נדרש (המחמיר): " + (m.cont ? (m.cont.level === "X" ? "מחוץ לתחום" : ROBUST_HE[m.cont.level]) : "—") + "; אזור סמוך: " + f1(m.adjKm) + " ק״מ."
    ].concat(m.changes.length ? ["ערכים שנקבעו על ידי המפעיל: " + m.changes.length + " (סעיף 3), בהצהרת אחריות מאושרת."] : []));
    P("המפעיל מצהיר כי הנתונים שבמסמך מאושרים על ידיו, וכי יפעל במסגרת הנפח התפעולי והמגבלות שפורטו, ובכפוף לאישורי הרשות.", { size: 19 });
    KV([["שם המפעיל / האחראי", ""], ["חתימה", ""], ["תאריך", ""]]);
    return { design: 2, title: "נוהל סיכונים — הערכת סיכונים לפי SORA 2.5", subtitle: (i.site || "") + (i.when ? " · " + i.when : ""), blocks: B };
  }

  return { VERSION, VERIFY, TEXT, LIMITS, FT500_M, IGRC_COLUMNS, IGRC_TABLE, DENSITY_ROWS, MITIGATIONS, M1_CAP, AEC, ARC_ORDER, ARC_HE, TMPR, SAIL_TABLE, SAILS, OSO, ROBUST_HE, CONTAIN, POP_LIMITS, ASSEMBLY, PLACE_ROW, PLACE_HE, VENUE_HE, ASM_HE, TERM_HE, LV, SEL_FIELDS,
    ucol, colLabel, intrinsicGrc, finalGrc, initialArc, effectiveArc, sailFor, osoFor, adjacentKm, containment, operationalVolume, rowToPop, popHe,
    buildScanQueries, parseScan, autoDetect, signature, defaultSel, canonSel, validateSel, diffSel, fmtVal, fmtAt, buildModel, docModel };
});
