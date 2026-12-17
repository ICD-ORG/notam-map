/* נוהל סיכונים לפי SORA 2.5 (JARUS, JAR-doc-25, 13.05.2024) — נתונים, חישוב ובניית מודל למסמך. קוד נקי (בלי DOM): רץ בדפדפן וב-Node.
   הטבלאות הועתקו מתמלולים ציבוריים בלתי רשמיים של SORA 2.5 והושוו ביניהם (iGRC, הפחתות M1/M2, SAIL, TMPR, 17 ה-OSO — זהים בין שני מקורות; הבדלים/חוסרים שנפתרו כאן: OSO#04 (JARUS מול AMC של EASA — שני הנוסחים מוצגים במסמך); טבלאות Containment 8–13 ממקור יחיד (EASA); תקרת M1 של 3− ממקור משני בלבד (מימוש EASA מיישם רק רצפת עמודה); ב-VLOS לא מוחלת הפחתת ARC (מימוש JARUS-sora מפחית דרגה אחת, מימוש EASA לא — נבחר השמרני).
   אינן מסמכי JARUS עצמם: המסמך שמופק נושא הערת אימות מול המסמך הרשמי (ראו VERIFY). אסור לשנות ערך כאן בלי לבדוק מול המקור. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ReqSora = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const VERSION = "SORA 2.5 (JARUS JAR-doc-25, מהדורה 13.05.2024)";
  const VERIFY = "הטבלאות והכללים במסמך זה הוזנו לפי SORA 2.5 (JARUS JAR-doc-25) והושוו בין תמלולים ציבוריים בלתי רשמיים — לא מול המסמך הרשמי; יש לאמת אותם מול המסמך הרשמי של JARUS / ה-AMC של EASA לפני הגשה לרשות. טבלאות ה-Containment מגיעות ממקור יחיד; ביעד OSO#04 יש הבדל בין JARUS ל-EASA (שני הנוסחים מוצגים); תקרת ההפחתה המצטברת של M1 (3−) היא כלל ממקור משני; ולא יושמה הפחתת ARC בגין VLOS. הנוסח הרשמי גובר.";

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
  const isLight = ua => !!ua && ua.mtom != null && ua.mtom <= LIGHT_UA.massKg && ua.speed != null && ua.speed <= LIGHT_UA.speedMs;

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
    2: { he: "פעילות מעל 150 מ׳ AGL במרחב Mode-S Veil או TMZ", arc: "d" },
    3: { he: "פעילות מעל 150 מ׳ AGL במרחב מבוקר", arc: "d" },
    4: { he: "פעילות מעל 150 מ׳ AGL, מרחב לא מבוקר, מעל אזור עירוני", arc: "c" },
    5: { he: "פעילות מעל 150 מ׳ AGL, מרחב לא מבוקר, מעל אזור כפרי", arc: "c" },
    6: { he: "סביבת שדה תעופה/מנחת במרחב מסוג E, F או G", arc: "c" },
    7: { he: "פעילות מתחת ל-150 מ׳ AGL במרחב Mode-S Veil או TMZ", arc: "c" },
    8: { he: "פעילות מתחת ל-150 מ׳ AGL במרחב מבוקר", arc: "c" },
    9: { he: "פעילות מתחת ל-150 מ׳ AGL, מרחב לא מבוקר, מעל אזור עירוני", arc: "c" },
    10: { he: "פעילות מתחת ל-150 מ׳ AGL, מרחב לא מבוקר, מעל אזור כפרי (סביבת ייחוס)", arc: "b" },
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
  const CONTAIN = {
    t8: { name: "Table 8 — UA עד 1 מ׳ (<25 מ/ש׳)", cols: [[INF, 2], [INF, 1], [50000, 0]], rows: [["H", "M", "L"], ["H", "M", "L"], ["M", "L", "L"], ["L", "L", "L"], ["L", "L", "L"], ["L", "L", "L"]] },
    t9: { name: "Table 9 — UA עד 3 מ׳ (<35 מ/ש׳), מיגון חל באזור הסמוך", cols: [[INF, 2], [INF, 1], [50000, 0], [5000, 0]], rows: [["X", "H", "M", "L"], ["X", "H", "M", "L"], ["X", "M", "L", "L"], ["M", "L", "L", "L"], ["L", "L", "L", "L"], ["L", "L", "L", "L"]] },
    t10: { name: "Table 10 — UA עד 3 מ׳ (<35 מ/ש׳), מיגון אינו חל באזור הסמוך", cols: [[INF, 2], [50000, 1], [5000, 0], [500, 0]], rows: [["X", "H", "M", "L"], ["X", "H", "M", "L"], ["X", "M", "L", "L"], ["M", "L", "L", "L"], ["L", "L", "L", "L"], ["L", "L", "L", "L"]] },
    t11: { name: "Table 11 — UA עד 8 מ׳ (<75 מ/ש׳)", cols: CONTAIN_COLS_LARGE, rows: [["X", "X", "H", "M", "L"], ["X", "X", "H", "M", "L"], ["X", "X", "M", "L", "L"], ["X", "M", "L", "L", "L"], ["M", "L", "L", "L", "L"], ["L", "L", "L", "L", "L"]] },
    t12: { name: "Table 12 — UA עד 20 מ׳ (<120 מ/ש׳)", cols: CONTAIN_COLS_LARGE, rows: [["X", "X", "X", "H", "M"], ["X", "X", "X", "H", "M"], ["X", "X", "X", "M", "L"], ["X", "X", "M", "L", "L"], ["X", "M", "L", "L", "L"], ["M", "L", "L", "L", "L"]] },
    t13: { name: "Table 13 — UA עד 40 מ׳ (<200 מ/ש׳)", cols: CONTAIN_COLS_LARGE, rows: [["X", "X", "X", "X", "H"], ["X", "X", "X", "X", "H"], ["X", "X", "X", "X", "M"], ["X", "X", "X", "M", "L"], ["X", "X", "M", "L", "L"], ["X", "M", "L", "L", "L"]] }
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
    else if (p.above150m) n = p.modeS ? 2 : p.controlled ? 3 : p.urban ? 4 : 5;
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
    const t = CONTAIN[key], rank = ASSEMBLY[assembly] == null ? 2 : ASSEMBLY[assembly], row = t.rows[SAILS.indexOf(sail)];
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
    return { fg: Math.round(fg), cv: Math.round(cv), grb: Math.round(grb), total: Math.round(fg + cv + grb), basis };
  }

  /* ---------- הצעות אוטומטיות מנתוני הבדיקה (res = C.analyze) ---------- */
  const PLACE_ROW = { city: 5, town: 4, suburb: 4, neighbourhood: 4, quarter: 4, village: 3, hamlet: 2, isolated_dwelling: 2, farm: 2, locality: 2 };
  const PLACE_HE = { city: "עיר", town: "עיירה", suburb: "פרבר", neighbourhood: "שכונה", quarter: "רובע", village: "ישוב כפרי", hamlet: "כפר קטן", isolated_dwelling: "בית בודד", farm: "חווה", locality: "מקום מיושב" };
  function suggestDensity(res) {
    const places = (res && res.places) || [], reasons = [];
    let row = 2;
    if (!places.length) reasons.push("לא נמצא ישוב בקרבת האזור — הצעה: מיושב בדלילות (<50 איש/קמ״ר).");
    const p = places.find(x => PLACE_ROW[x.place] != null) || places[0];
    if (p) {
      const base = PLACE_ROW[p.place] != null ? PLACE_ROW[p.place] : 3, nm = (p.name ? "״" + p.name + "״ " : "") + (PLACE_HE[p.place] || p.place);
      if (p.d <= 1500) { row = base; reasons.push(nm + " במרחק " + Math.round(p.d) + " מ׳ מהאזור — הצעה לפי סוג הישוב: " + DENSITY_ROWS[row].he + "."); }
      else if (p.d <= 3000) { row = Math.max(2, base - 1); reasons.push(nm + " במרחק " + Math.round(p.d) + " מ׳ — הצעה: " + DENSITY_ROWS[row].he + "."); }
      else reasons.push("הישוב הקרוב ביותר (" + nm + ") במרחק " + Math.round(p.d) + " מ׳ — הצעה: מיושב בדלילות.");
    }
    return { row, reasons };
  }
  function suggestAir(res, density) {
    const af = ((res && res.airfields) || []).filter(a => !a.inactive && /^(aerodrome|heliport)$/.test(a.type) && a.d <= 5000).sort((a, b) => a.d - b.d)[0];
    const h = res && res.inp ? res.inp.heightM : 0, reasons = [];
    const airportEnv = !!af;
    if (af) reasons.push("שדה/מנחת קרוב: " + (af.name || af.icao || "ללא שם") + " במרחק " + Math.round(af.d) + " מ׳ — סביבת שדה תעופה (יש לקבוע את סוג המרחב).");
    const above150m = h > 150;
    if (above150m) reasons.push("גובה מרבי " + Math.round(h) + " מ׳ — מעל 150 מ׳ AGL.");
    const urban = density >= 4;
    if (urban) reasons.push("צפיפות אוכלוסין עירונית (לפחות פרברי) — אזור עירוני.");
    return { airportEnv, above150m, urban, controlled: false, modeS: false, classBCD: false, reasons };
  }

  /* ---------- בניית המודל ---------- */
  // sel: {aircraft:[{name, dim, speed, mtom}], density:0..6, bvlos, m1a,m1b,m1c,m2, air:{...}, authorityArc, termination, reactionS, windMs, gpsM, adjPop, assembly, shelterAdj}
  // res: C.analyze. כלי טיס רבים: כל כלי מוערך בנפרד (iGRC, GRC, SAIL, Containment); ה-SAIL המכריע והיעדים (OSO) לפי הגבוה שבהם, וה-Containment הנדרש — המחמיר שבהם. כלי טיס אחד מחוץ ל-SORA ← blocked: אין SAIL, אין OSO, אין Containment
  const LEVEL_RANK = { L: 0, M: 1, H: 2, X: 3 };
  function buildModel(res, sel, cfg, info) {
    info = info || {};
    const warns = [], inp = res.inp, route = !!res.area, heightM = inp.heightM;
    const uas = (sel.aircraft || []).filter(a => a && a.name).map(a => {
      const g = intrinsicGrc(a, sel.density), f = g.igrc == null ? null : finalGrc(g.igrc, g.col, sel);
      return { name: a.name, dim: a.dim, speed: a.speed, mtom: a.mtom, colLabel: colLabel(g.col), col: g.col, igrc: g.igrc, final: f ? f.final : null, fin: f, outOfSora: g.outOfSora, note: g.note };
    });
    if (!uas.length) warns.push("לא נבחר כלי טיס — אי אפשר לחשב iGRC.");
    // גובה: נגזר מהבקשה (לא מסימון נפרד), כדי שהמסמך והבקשה לא יסתרו זה את זה
    const air = Object.assign({}, sel.air, { above150m: heightM > 150 });
    const ia = initialArc(Object.assign({}, air, { atypical: !!air.atypical }));
    const arc0 = ia.arc, arc = effectiveArc(arc0, sel.authorityArc), bvlos = !!sel.bvlos, tm = TMPR[arc];
    uas.forEach(u => { u.sail = u.final == null ? null : sailFor(u.final, arc); });
    const bad = uas.filter(u => u.outOfSora || u.final == null || u.sail == null);
    if (bad.length) warns.push("כלי הטיס " + bad.map(u => u.name).join(", ") + " מחוץ ל-SORA (קטגוריה מאושרת / GRC מעל 7) — אי אפשר להשלים הערכה ולכן לא נקבעו SAIL, יעדי בטיחות (OSO) ו-Containment. יש להסיר את כלי הטיס מהבקשה או להעריך אותו בדרך אחרת.");
    const blocked = !uas.length || bad.length > 0, ok = blocked ? [] : uas;
    // המכריע: SAIL גבוה יותר; בשוויון — GRC סופי גבוה יותר, ואחריו עמודת גודל גדולה יותר (לא תלוי בסדר הרשימה)
    const better = (u, m) => { const a = SAILS.indexOf(u.sail), b = SAILS.indexOf(m.sail); return a !== b ? a > b : u.final !== m.final ? u.final > m.final : u.col > m.col; };
    const gov = ok.length ? ok.reduce((m, u) => (better(u, m) ? u : m), ok[0]) : null;
    const maxSpeed = uas.reduce((m, u) => Math.max(m, u.speed || 0), 0) || 0;
    const vol = operationalVolume({ heightM, speed: maxSpeed, windMs: sel.windMs, reactionS: sel.reactionS, gpsM: sel.gpsM, termination: sel.termination });
    const oso = gov ? osoFor(gov.sail) : [];
    uas.forEach(u => { u.cont = !blocked && u.sail ? containment(u.col, u.sail, sel.adjPop, sel.assembly, !!sel.shelterAdj, u) : null; });
    // המחמיר: רמת Containment גבוהה יותר; בשוויון — SAIL גבוה יותר, ואז עמודת גודל גדולה יותר, ואז שם (תוצאה זהה בכל סדר של הרשימה)
    const worseCont = (u, w) => { const a = LEVEL_RANK[u.cont.level], b = LEVEL_RANK[w.cont.level]; if (a !== b) return a > b; const sa = SAILS.indexOf(u.sail), sb = SAILS.indexOf(w.sail); if (sa !== sb) return sa > sb; if (u.col !== w.col) return u.col > w.col; return u.name < w.name; };
    const worst = uas.filter(u => u.cont).reduce((w, u) => (!w || worseCont(u, w) ? u : w), null);
    const cont = worst ? Object.assign({}, worst.cont, { aircraft: worst.name }) : null;
    if (cont && cont.level === "X") warns.push("הגבלות האזור הסמוך שנבחרו אינן עומדות בדרישות Containment עבור ה-SAIL הזה (X) — יש להגביל את הפעילות או להעריך מחדש.");
    const finals = ok.map(u => u.final);
    const area = route
      ? { kind: "route", text: "נתיב באורך " + (res.area.lengthM / 1000).toFixed(2) + " ק״מ, " + res.area.pts.length + " נקודות, רוחב " + res.area.halfWidth + " מ׳ מכל צד של הציר" }
      : { kind: "circle", text: "עיגול ברדיוס " + res.R + " מ׳ סביב נקודת מרכז" };
    return {
      version: VERSION, verify: VERIFY, info, area, heightM, bvlos, blocked,
      density: { row: sel.density, he: DENSITY_ROWS[sel.density].he, en: DENSITY_ROWS[sel.density].en, suggested: info.suggestedRow != null ? info.suggestedRow : null, reasons: info.densityReasons || [] },
      uas, governing: gov ? gov.name : "", finalMax: finals.length ? Math.max.apply(null, finals) : null,
      air: { aec: ia.aec, aecHe: ia.he, initial: arc0, effective: arc, override: arc !== arc0, tmpr: bvlos ? tm : null, tmprVlos: !bvlos, reasons: info.airReasons || [], inputs: air },
      sail: gov ? gov.sail : null, oso, vol, adjKm: adjacentKm(maxSpeed), cont, mitigations: { m1a: sel.m1a || "none", m1b: sel.m1b || "none", m1c: sel.m1c || "none", m2: sel.m2 || "none" },
      adjPop: sel.adjPop, assembly: sel.assembly, shelterAdj: !!sel.shelterAdj, params: { windMs: sel.windMs, reactionS: sel.reactionS, gpsM: sel.gpsM, termination: sel.termination },
      places: ((res.places || []).slice(0, 5)).map(p => ({ name: p.name, place: p.place, d: Math.round(p.d) })),
      airfields: ((res.airfields || []).slice(0, 5)).map(a => ({ name: a.name || a.icao || "", type: a.type, d: Math.round(a.d) })),
      warnings: warns
    };
  }

  /* ---------- מבנה המסמך (בלוקים) — משמש את ה-Word ואת הסיכום שעל המסך ---------- */
  const LV = { none: "לא נטענה הפחתה", low: "Low", medium: "Medium", high: "High" };
  const yn = b => (b ? "כן" : "לא");
  const f1 = n => String(Math.round(n * 100) / 100);
  // m = buildModel(...). מחזיר {title, subtitle, blocks:[{t:"h"|"p"|"kv"|"table"|"list"|"note", ...}]}. טקסט: מחרוזת (שורות ב-\n); התאים בטבלה — מחרוזות
  function docModel(m) {
    const B = [], H = text => B.push({ t: "h", text }), P = (text, o) => B.push(Object.assign({ t: "p", text }, o || {})), KV = rows => B.push({ t: "kv", rows }), TB = (head, rows, w) => B.push({ t: "table", head, rows, w }), LI = items => B.push({ t: "list", items });
    const i = m.info || {}, gov = m.uas.find(u => u.name === m.governing), sailTxt = m.sail ? "SAIL " + m.sail : "לא נקבע";
    P("מסמך זה נערך בנוסף לבקשה לסגירה אווירית (נספח ג׳ לפמ״ת א-11) ומתייחס לאותו אזור. הוא הערכת סיכונים לפי מתודולוגיית " + m.version + ", המבוססת על נתוני הבקשה ועל הנתונים שהוזנו על ידי המפעיל (ערכי ברירת מחדל של כלי הטיס והפרמטרים — יש לאמתם).", { size: 19 });
    P(m.verify, { size: 17, color: "9A3412" });
    if (m.blocked) (m.warnings || []).forEach(w => P("אזהרה: " + w, { bold: true, size: 20, color: "B00020" }));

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

    H("2. נפח תפעולי — Flight Geography, Contingency Volume, Ground Risk Buffer");
    P("הנפח התפעולי הוא האזור המבוקש (Flight Geography) בתוספת Contingency Volume ו-Ground Risk Buffer. צפיפות האוכלוסין והסיכון האווירי נבחנים בכל הנפח. המרווחים להלן הם הערכה מפושטת בלבד (נוסחאות משוערות, לא החישוב המפורט של Annex A) — יש להחליפם בחישוב לפי נתוני היצרן והנהלים של המפעיל.", { size: 19 });
    TB(["רכיב", "מרווח (מ׳)", "בסיס החישוב"], [
      ["Flight Geography (FG) — שגיאת מיקום", String(m.vol.fg), "שגיאת מיקום GNSS משוערת: " + m.params.gpsM + " מ׳"],
      ["Contingency Volume (CV)", String(m.vol.cv), "(מהירות מרבית + רוח) × זמן תגובה: (" + f1(m.uas.reduce((x, u) => Math.max(x, u.speed || 0), 0)) + " + " + m.params.windMs + ") × " + m.params.reactionS + " שנ׳"],
      ["Ground Risk Buffer (GRB)", String(m.vol.grb), m.vol.basis],
      ["סה״כ מרווח מעבר לאזור המבוקש", String(m.vol.total), ""]
    ], [4200, 1800, 3300]);

    H("3. סיכון קרקע (Ground Risk) — Step #2 ו-Step #3");
    KV([["צפיפות אוכלוסין שנקבעה", m.density.he + "\n" + m.density.en]]);
    if (m.density.suggested != null) P((m.density.suggested === m.density.row ? "הצפיפות תואמת את הצעת המערכת" : "המפעיל בחר צפיפות שונה מהצעת המערכת (ההצעה הייתה: " + DENSITY_ROWS[m.density.suggested].he + ")") + ". הצפיפות נקבעה ואושרה על ידי המפעיל; הצעת המערכת מבוססת על ישובים בקרבת האזור ב-OpenStreetMap בלבד" + (m.density.reasons.length ? ": " + m.density.reasons.join(" ") : ".") , { size: 18, color: "444444" });
    TB(["כלי טיס", "מימד אופייני / מהירות / מסה", "עמודה בטבלה", "iGRC", "הפחתות שנטענו", "GRC סופי"], m.uas.map(u => [
      u.name,
      (u.dim != null ? f1(u.dim) + " מ׳" : "—") + " / " + (u.speed != null ? f1(u.speed) + " מ/ש׳" : "—") + " / " + (u.mtom != null ? f1(u.mtom) + " ק״ג" : "—"),
      u.colLabel,
      u.igrc == null ? "מחוץ ל-SORA" : String(u.igrc),
      u.fin ? (["m1a", "m1b", "m1c", "m2"].filter(k => u.fin.credits[k]).map(k => k.toUpperCase().replace("M1", "M1(").replace(/([ABC])$/, "$1)") + " " + u.fin.credits[k]).join(", ") || "ללא") + (u.fin.capped ? " (סך M1 הוגבל ל-3−)" : "") : "—",
      u.final == null ? "—" : String(u.final) + (u.fin && u.fin.floored ? " (רצפת עמודה)" : "")
    ]), [1900, 2300, 1500, 800, 1900, 900]);
    P("הערות: (1) iGRC לפי Table 2 — העמודה היא הראשונה משמאל שמתאימה גם למימד וגם למהירות. (2) הפחתות M1 מצטברות עד 3− (כלל ממקור משני — יש לאמת) ואינן מורידות את ה-GRC מתחת לערך ״שטח מבוקר״ בעמודה; M2 חלה אחריהן. (3) מסה עד 250 גרם ועד 25 מ/ש׳ — iGRC 1 (פרט להתקהלויות).", { size: 17, color: "444444" });
    const claimed = ["m1a", "m1b", "m1c", "m2"].filter(k => m.mitigations[k] && m.mitigations[k] !== "none");
    if (claimed.length) {
      P("הפחתות שהמפעיל טוען להן — נדרשת אסמכתא לכל אחת (Annex B):", { bold: true, size: 20 });
      TB(["הפחתה", "רמת חוסן", "מה נדרש להראות"], claimed.map(k => [MITIGATIONS[k].he, LV[m.mitigations[k]], ({
        m1a: "הערכת מיגון (Sheltering): קיום מחסה בפועל באזור התוצאה, ותיעוד.",
        m1b: "הגבלות תפעוליות: צמצום משך הפעילות/מיקום/אנשים באזור, ותיעוד מגבלות מחייבות בנוהל.",
        m1c: "תצפית קרקעית: משקיפים בשטח שמסוגלים לזהות נוכחות אנשים ולעצור/להסיט את הפעילות.",
        m2: "הפחתת השפעת פגיעה: מצנח/מגן/עיצוב שמוכחים להפחית אנרגיית פגיעה, ותיעוד בדיקות."
      })[k]]), [3200, 1500, 4600]);
    } else P("המפעיל לא טוען להפחתות סיכון קרקע (M1/M2): ה-GRC הסופי שווה ל-iGRC.", { size: 19 });

    H("4. סיכון אווירי (Air Risk) — Steps #4 עד #6");
    KV([
      ["Airspace Encounter Category (AEC)", "AEC " + m.air.aec + " — " + m.air.aecHe],
      ["ARC התחלתי", ARC_HE[m.air.initial]],
      ["הגדלה בידי הרשות (אם יש)", m.air.override ? "כן — ARC הועלה ל-" + m.air.effective.toUpperCase() : "אין"],
      ["הפחתות אסטרטגיות (Step #5)", "לא נטענו (גם לא הפחתה בגין VLOS)"],
      ["ARC שיורי", ARC_HE[m.air.effective]],
      ["TMPR (Step #6)", m.air.tmprVlos ? "הפעלה ב-VLOS: הימנעות מתנגשות בעין הטייס (see-and-avoid) — יש לתעד את השיטה ולאמת את דרישת ה-TMPR להפעלה ב-VLOS מול Step #6 במסמך הרשמי" : "BVLOS: TMPR " + m.air.tmpr[0] + ", חוסן " + m.air.tmpr[1]]
    ]);
    P("נתוני הקלט לקביעה (סיווג המרחב האווירי הוזן ואושר על ידי המפעיל ואינו נבדק אוטומטית מול נתוני מרחב; הגובה נגזר מהבקשה): סביבת שדה תעופה — " + yn(m.air.inputs.airportEnv) + (m.air.inputs.airportEnv ? " (מרחב מבוקר B/C/D: " + yn(m.air.inputs.classBCD) + ")" : "") + "; מרחב מבוקר — " + yn(m.air.inputs.controlled) + "; Mode-S Veil/TMZ — " + yn(m.air.inputs.modeS) + "; אזור עירוני — " + yn(m.air.inputs.urban) + "; גובה מעל 150 מ׳ AGL — " + yn(m.air.inputs.above150m) + ". " + (m.air.reasons.length ? "הערכת המערכת: " + m.air.reasons.join(" ") : ""), { size: 18, color: "444444" });
    if (m.airfields.length) P("שדות ומנחתים בקרבת האזור (OpenStreetMap): " + m.airfields.map(a => (a.name || "ללא שם") + " (" + a.d + " מ׳)").join("; ") + ".", { size: 18, color: "444444" });

    H("5. רמת האבטחה והשלמות (SAIL) — Step #7");
    TB(["כלי טיס", "GRC סופי", "ARC שיורי", "SAIL"], m.uas.map(u => [u.name, u.final == null ? "—" : String(u.final), m.air.effective.toUpperCase(), u.sail || "מחוץ ל-SORA"]), [4300, 1500, 1700, 1800]);
    P(m.sail ? "ה-SAIL המכריע (הגבוה מבין כלי הטיס): " + sailTxt + " — כלי הטיס: " + m.governing + ". יעדי הבטיחות (OSO) וה-Containment נקבעים לפיו." : "לא נקבע SAIL — לפחות כלי טיס אחד מחוץ ל-SORA או שלא נבחר כלי טיס.", { bold: true, size: 20 });

    H("6. אזור סמוך ו-Containment — Step #8");
    KV([
      ["רדיוס האזור הסמוך (Adjacent Area)", f1(m.adjKm) + " ק״מ מהנפח התפעולי (מרחק של 3 דקות במהירות מרבית; לפחות 5 ולא יותר מ-35 ק״מ)"],
      ["מגבלות שהמפעיל מתחייב להן", "צפיפות ממוצעת באזור הסמוך: " + (m.adjPop === Infinity ? "ללא הגבלה" : "פחות מ-" + Number(m.adjPop).toLocaleString("en-US") + " איש/קמ״ר") + "; התקהלות חיצונית במרחק עד 1 ק״מ: " + ({ under40k: "פחות מ-40,000 איש", "40k_400k": "40,000 עד 400,000 איש", over400k: "מעל 400,000 איש" })[m.assembly] + (m.shelterAdj ? "; מיגון חל באזור הסמוך" : "")],
      ["Containment נדרש (המחמיר מבין כלי הטיס)", m.cont ? (m.cont.level === "X" ? "מחוץ לטבלה (X) — אי אפשר לעמוד בדרישות עם המגבלות שנבחרו" : "חוסן " + ROBUST_HE[m.cont.level]) + "\n" + m.cont.table + (m.uas.length > 1 ? "\nכלי הטיס שקבע: " + m.cont.aircraft : "") : "לא נקבע"]
    ]);
    if (m.uas.length > 1 && m.cont) TB(["כלי טיס", "SAIL", "Containment"], m.uas.map(u => [u.name, u.sail || "—", u.cont ? (u.cont.level === "X" ? "X — מחוץ לתחום" : ROBUST_HE[u.cont.level]) : "—"]), [4600, 1500, 3200]);
    if (m.places.length) P("ישובים בקרבת האזור: " + m.places.map(p => (p.name || "ללא שם") + " (" + (PLACE_HE[p.place] || p.place) + ", " + p.d + " מ׳)").join("; ") + ".", { size: 18, color: "444444" });
    P("המערכת אינה סורקת את האזור הסמוך (עד " + f1(m.adjKm) + " ק״מ) ואת המרחב האווירי שבו: הצפיפות וההתקהלות שנבחרו הן התחייבות המפעיל, ועליו לוודא שאין באזור הסמוך התקהלויות, אזורי איסור או מרחב אווירי שמשנים את ההערכה.", { size: 18, color: "444444" });

    H("7. יעדי בטיחות תפעוליים (OSO) — Step #9");
    P(m.sail ? "הדרישות מתייחסות ל-" + sailTxt + ". בעמודה ״אסמכתא של המפעיל״ יש לציין את המסמך, הסעיף או הראיה שמוכיחים עמידה ברמת החוסן הנדרשת." : "לא ניתן להציג דרישות OSO — לא נקבע SAIL.", { size: 19 });
    if (m.oso.length) TB(["יעד", "תיאור", "חוסן נדרש", "אסמכתא של המפעיל"], m.oso.map(o => [o.code, o.he + "\n" + o.en + (o.note ? "\n" + o.note : ""), ROBUST_HE[o.level] + (o.alt ? "\nבנוסח ה-AMC של EASA: " + ROBUST_HE[o.alt] : ""), (m.osoRefs && m.osoRefs[o.id]) || "____________"]), [1100, 4200, 1700, 2300]);
    P("הערה: טבלת ה-OSO של SORA 2.5 כוללת 17 יעדים (OSO#01–09, 13, 16–20, 23, 24). יעדים שמספרם 10–12, 14–15 ו-21–22 (מ-SORA 2.0) אינם מופיעים בטבלה זו.", { size: 17, color: "444444" });

    H("8. נהלי חירום בסיסיים (נוסח בסיס — תשתית ל-Comprehensive Safety Portfolio, Step #10)");
    P("נוסח בסיס בלבד: יש להתאים לנהלי הארגון ולמדריך ההפעלה, ולצרף את הנהלים המאושרים כאסמכתא ל-OSO#08.", { size: 18, color: "9A3412" });
    TB(["תרחיש", "פעולת הטייס / הצוות"], [
      ["אובדן קישור (C3)", "המתנה קצרה לחידוש הקישור, ואם לא חודש — חזרה אוטומטית לנקודת הבית (RTH) בגובה בטוח מעל המכשולים; הודעה לצוות ולאנשי הקשר."],
      ["תקלת ניווט / סטייה מהאזור", "מעבר לשליטה ידנית; אם הסטייה ממשיכה — נחיתה מיידית בנקודה פנויה בתוך הנפח התפעולי; קריאה לצוות לפינוי הסביבה."],
      ["סוללה נמוכה", "חזרה לנחיתה לפי סף ההתראה; אסור להמשיך בפעילות מתחת לסף; החלפת סוללה לפני טיסה נוספת."],
      ["תנאי מזג אוויר חורגים", "הפסקת הפעילות ונחיתה כשהרוח או הראות חורגים ממגבלות היצרן או מהמגבלות שנקבעו בנוהל (OSO#23)."],
      ["כניסת אדם או כלי טיס מאויש לאזור", "הפסקת הפעילות ונחיתה/שמירה בגובה בטוח לפי מיקום הכלי; הודעה לגורמי הפיקוח/הרשות לפי הצורך."],
      ["אירוע או פגיעה", "נחיתה בטוחה, סיוע לנפגעים, קריאה לכוחות הצלה, תיעוד והודעה לרשות לפי החובה."]
    ], [2600, 6700]);

    H("9. סיכום והצהרה");
    LI([
      "אזור הפעילות: " + m.area.text + "; גובה מרבי " + Math.round(m.heightM) + " מ׳ AGL; " + (m.bvlos ? "BVLOS" : "VLOS") + ".",
      "צפיפות אוכלוסין: " + m.density.he + ".",
      "GRC סופי (הגבוה מבין כלי הטיס): " + (m.finalMax != null ? m.finalMax : "—") + "; ARC שיורי: " + m.air.effective.toUpperCase() + "; " + sailTxt + ".",
      "Containment נדרש (המחמיר): " + (m.cont ? (m.cont.level === "X" ? "מחוץ לתחום" : ROBUST_HE[m.cont.level]) : "—") + "; אזור סמוך: " + f1(m.adjKm) + " ק״מ."
    ]);
    if (!m.blocked) (m.warnings || []).forEach(w => P("אזהרה: " + w, { bold: true, size: 19, color: "B00020" }));
    P("המפעיל מצהיר כי הנתונים שהוזנו נכונים, וכי יפעל במסגרת הנפח התפעולי והמגבלות שפורטו, ובכפוף לאישורי הרשות.", { size: 19 });
    KV([["שם המפעיל / האחראי", ""], ["חתימה", ""], ["תאריך", ""]]);
    P(m.verify, { size: 16, color: "555555" });
    return { title: "נוהל סיכונים — הערכת סיכונים לפי SORA 2.5", subtitle: (i.site || "") + (i.when ? " · " + i.when : ""), blocks: B };
  }

  return { VERSION, VERIFY, IGRC_COLUMNS, IGRC_TABLE, DENSITY_ROWS, MITIGATIONS, M1_CAP, AEC, ARC_ORDER, ARC_HE, TMPR, SAIL_TABLE, SAILS, OSO, ROBUST_HE, CONTAIN, POP_LIMITS, ASSEMBLY,
    ucol, colLabel, intrinsicGrc, finalGrc, initialArc, effectiveArc, sailFor, osoFor, adjacentKm, containment, operationalVolume, suggestDensity, suggestAir, buildModel, docModel };
});
