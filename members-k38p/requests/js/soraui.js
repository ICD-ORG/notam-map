/* © 2026 הארגון הישראלי לרחפנים (ICD) — כל הזכויות שמורות · © 2026 Israel Drone Organization (ICD) — All rights reserved · LICENSE */
/* ReqSoraUI — "בדיקת התכנות ונוהל סיכונים מורחב" (features.sora): שורה דקה אחת בכרטיס; עד הלחיצה לא מחושב, לא נמשך, לא מוצג ולא נשאל דבר (ולא נשמר מצב).
   אחרי הלחיצה המערכת קובעת בעצמה (בלי לשאול את המטיס): סריקת OpenStreetMap (Overpass דרך ReqCore.overpass), נתוני מרחב אווירי (data/airspace.json, פעם אחת לכל לחיצה) ← ReqAirspace.check ← sora.autoDetect,
   ומציגה תוצאה חיה (GRC / ARC / SAIL / Containment / יעדי OSO; ניתן / לא ניתן לביצוע). המטיס רשאי לשנות כל ערך (סימון "שונה על ידי המטיס" + ערך המערכת); שינוי ← הצהרת אחריות קצרה (חלון) לפני ההכנה.
   סדר התוצאה (קצר, הכפתור קרוב לפסק הדין): פסק דין ← שבבים ← אישור ← "הכן נוהל סיכונים (Word)" + שורת מצב / סיבה / שגיאה מיד מתחתיו ← "ערכים שנקבעו אוטומטית (N) — הצג / שנה" (קפול; נפתח לבד רק כשערך שונה או לא תקין).
   הלוגיקה והטבלאות ב-js/sora.js (טהור), בניית ה-Word ב-js/docx.js (buildSora). כללי ברזל:
   (1) דגל config.features.sora === false (מפתח חסר = פעיל), או sora.js / docx.js / ReqCore לא נטענו, או ui.js לא חיבר hook ← אין DOM ואין פלט.
   (2) הקובץ הוא חלק מחבילת הבקשה כשהמבקש הכין ואישר אותו (והסימון ״צרפו לבקשה״ דולק, ברירת מחדל): ui.js שומר אותו בתיקיית הבקשה בדרייב (ומשם השרת מצרף אותו למייל), ב-ZIP ובטיוטת המייל. ui.js מקבל אותו מ-zipFile() ומזהה שהוא עדיין עדכני לפי pkgToken() — אסימון סינכרוני (ריק = לא בחבילה) ש-hook.pkg מדווח עליו בכל שינוי. הכרטיס עצמו אינו שומר ואינו שולח: הבייטים הולכים אל H.backup (עץ הגיבוי) ואל H.download (הורדה), ול-ui.js דרך zipFile.
       קובץ אחד לכל מקום: אותו מסמך בהורדה, בדרייב, במייל, ב-ZIP ובגיבוי. מה שהמבקש צריך לבדוק (S.TEXT.pilotNotes, S.TEXT.verify) מוצג רק כאן, בכרטיס — לא בקובץ.
   (3) כל מחרוזת מ-OSM / מרחב אווירי / המטיס נכנסת ל-DOM ב-textContent / צומת טקסט בלבד (אין innerHTML בקובץ הזה; E נשאר לבדיקות). שמות כלי טיס עטופים ב-<bdi>.
   (4) כל שינוי — בבקשה (update / refresh / H.rev / H.info / H.base), בערך כלשהו או במצב ההצהרה — מבטל את האישור מיד: האישור והבנייה מושווים לחתימה (sora.signature + הבחירות + H.rev + גיבוב המידע מהטופס) לפני הבנייה, אחרי הבנייה ואחרי הגיבוי — ממש לפני H.download.
       שינוי בבקשה (חתימה שונה) משליך גם את תוצאות הסריקה, ונדרשת לחיצה חדשה. מצב ההורדה: אסימון flow לכל הכנה (busy = flow קיים) — אי אפשר להתחיל שתי בניות, וזריקת התוצאה / reset משחררים את הנעילה; גם hook שלא חוזר משוחרר אחרי tune.watchdogMs.
   (5) המצב בזיכרון בלבד (אין localStorage / sessionStorage / IndexedDB) ונמחק ב-reset (התנתקות / החלפת משתמש), כולל כל ההפניות ל-DOM של התוצאה.
   קהל: מנהל / תצוגה מתקדמת (window.ReqAuth.isAdv()) רואים את הפירוט (שם מקור הנתונים, "קובץ", "מודול"); כל השאר — וגם כש-ReqAuth חסר — ניסוח ניטרלי (STR.plain): התקדמות הסריקה, כשל רשת, כשל טעינת המרחב האווירי, מודול חסר, נוסח הצהרה חסר, ובזמן ההורדה — תווית הכפתור, שורת המצב, כשל ופסק זמן של השלב שלפני ההורדה (למטיס רגיל: ״מכין…״ / ״מכין את הקובץ…״ / ״לא ניתן להוריד כרגע…״, בלי ״גיבוי״ / ״דרייב״; כמו ui.js). שורות הבסיס הפתוחות והמסמך (שבנוסף נושאים את שמות המקורות) אינן משתנות: הן שרשרת הראיות.
   API: hook({info, base, download, authed, rev, stale, backup, pkg}) · mount(cfg) · update(res) אחרי כל ניתוח/שינוי בבקשה · refresh() · reset() · zipFile() → Promise<{name,mime,b64,token}|null> · pkgToken() → "" | אסימון תוכן (סינכרוני, בלי תופעות לוואי) · pure/בדיקות: E, STR, tune, peek (+ peek.refs) */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./sora.js"));
  else root.ReqSoraUI = factory(root.ReqSora);
})(typeof self !== "undefined" ? self : this, function (S) {
  "use strict";

  const G = () => globalThis, DOC = () => G().document || null, byId = id => { const d = DOC(); return d ? d.getElementById(id) : null; };
  const safe = (f, d) => { try { return f(); } catch (e) { return d; } };
  const own = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);
  // קהל: מנהל / תצוגה מתקדמת (ReqAuth.isAdv() === true) רואים את הפירוט; כל השאר — וגם כש-ReqAuth חסר או זורק — ניסוח ניטרלי (STR.plain). נקרא ישירות בכל שימוש (לא נשמר): התפקיד יכול להתחלף באמצע
  const isAdv = () => safe(() => { const A = G().ReqAuth; return !!(A && typeof A.isAdv === "function" && A.isAdv() === true); }, false);
  const supT = t => safe(() => { const A = G().ReqAuth; return A && typeof A.withSupport === "function" ? A.withSupport(t) : t; }, t);   // כתובת התמיכה (כמו sup() ב-ui.js)
  const say = k => (isAdv() ? STR[k] : supT(own(STR.plain, k) ? STR.plain[k] : STR[k]));
  const E = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");   // לא בשימוש לבניית DOM (הכול textContent); נשאר לבדיקות ולתאימות
  const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  // staggerMs: השהיה בין שלוש שאילתות Overpass (כמו ui.js — לא להציף שרת אחד); now: שעון ההצהרה; watchdogMs: כמה מחכים ל-H.backup / H.download / בניית ה-Word לפני שמשחררים את הנעילה (בדיקות מחליפות)
  const tune = { staggerMs: 1000, now: () => new Date(), watchdogMs: 150000 };
  const STR = {
    title: "ניתוח נוהל הסיכונים SORA (אופציונלי)", num: "7 · ", line: "רק למי שנדרש לו נוהל סיכונים. הקובץ נפרד מטופס הבקשה, ונשמר ונשלח יחד איתו באותה תיקייה.",
    go: "בדיקת התכנות ונוהל סיכונים מורחב", again: "בדיקה מחדש", againReset: "איפוס ובדיקה מחדש", cancel: "ביטול", retry: "נסו שוב", cancelled: "הבדיקה בוטלה.",
    askRescan: "בדיקה מחדש תמחק את השינויים שביצעתם ותתחיל שוב מערכי המערכת. להמשיך?", askYes: "כן, איפוס ובדיקה מחדש", askNo: "לא, להישאר עם השינויים",
    stScan: "בודק… סורק מבנים, ישובים ומקומות התקהלות ב-OpenStreetMap",   // הנוסח המפורט (מנהל / תצוגה מתקדמת); למטיס רגיל — STR.plain
    stAir: "בודק… מרחב אווירי", stCalc: "בודק… מחשב", scanHint: "הבדיקה עשויה להימשך עד דקה.",
    failHead: "הבדיקה לא הושלמה.", failSub: "אי אפשר להכין נוהל סיכונים מורחב עד שהיא תושלם.", failNet: "לא התקבלה תשובה מלאה מ-OpenStreetMap — בדקו את החיבור ונסו שוב.", failCalc: "לא ניתן היה להשלים את החישוב — נסו שוב.",
    reqChanged: "הבקשה שונתה — הבדיקה בוטלה. לחצו שוב על ״בדיקת התכנות…״.",
    airFail: "קובץ נתוני המרחב האווירי לא נטען — הוחלה הנחה שמרנית (מרחב מבוקר).", airNoMod: "מודול בדיקת המרחב האווירי לא נטען — הוחלה הנחה שמרנית (מרחב מבוקר).", airBad: "בדיקת המרחב האווירי נכשלה — הוחלה הנחה שמרנית (מרחב מבוקר).",
    done0: "הבדיקה הושלמה.", feasible: "ניתן להכין נוהל סיכונים מורחב", blocked: "לא ניתן לבצע בנוהל סיכונים מורחב.", infeasible: "לא ניתן לבצע במצב הזה — Containment מחוץ לתחום. אפשר לשנות ערכים או את הבקשה.",
    noDocBlocked: "לא ניתן להכין נוהל סיכונים מורחב: הפעילות אינה ניתנת לביצוע בנוהל הזה.", noDocInfeasible: "לא ניתן להכין נוהל סיכונים מורחב כל עוד Containment מחוץ לתחום.",
    badVals: "יש ערכים לא תקינים — התוצאה תוצג אחרי התיקון.", needFix: "יש לתקן את הערכים המסומנים לפני שאפשר להמשיך.", dataStale: "הנתונים אינם תואמים לבקשה — לחצו על ״בדיקה מחדש״.",
    expLabel: "הסבר על הערכים",
    op: "סוג הפעלה (מהבקשה)", vnote: "בדיקה ראשונית של המערכת — לא החלטה של הרשות.", info: "מגבלות הבדיקה", edit: "שינוי", close: "סגירה", revert: "החזר לערך המערכת", resetAll: "איפוס הכל", sysVal: "ערך מערכת: ", basis: "נקבע אוטומטית: ", basisMore: "נקבע אוטומטית — לפירוט", detail: "פירוט",
    valsSum: n => "ערכים שנקבעו אוטומטית (" + n + ") — הצג / שנה",
    nVals: n => (n === 1 ? "שונה ערך אחד" : "שונו " + n + " ערכים"),
    nChanged: n => (n === 1 ? "שינוי אחד של המטיס" : n + " שינויים של המטיס"), adv: "הגדרות מתקדמות (אופציונלי)", advAc: "כלי הטיס", advMit: "הפחתות סיכון קרקע", advTech: "פרמטרים טכניים", advUnlisted: "כלי טיס שאינו ברשימה: יש להזין מימד אופייני ומהירות מרבית (חובה) ומסת המראה (אופציונלי).",
    derived: "נגזר מ״מרחב אווירי מבוקר״ — לא רלוונטי כשהמרחב אינו מבוקר", yes: "כן", no: "לא", none: "—",
    ok: "אישרתי את הנתונים שנקבעו על ידי המערכת", changesNote: "בוצעו שינויים בערכי המערכת. בלחיצה על ״הכן נוהל סיכונים מורחב (Word)״ יוצג נוסח אחריות לאישור.",
    dl: "הכן נוהל סיכונים מורחב (Word)", dlPrep: "מכין…", dlBackup: "מגבה…", dlDown: "מוריד…", zip: "לצרף את נוהל הסיכונים לבקשה — יישלח במייל עם הבקשה, וייכלל גם בקובץ ״שמור הכול במחשב״", noteHint: "הנוהל מצורף כמו שהוא. כמה דברים כדאי לבדוק בו לפני השליחה — הפירוט תחת ״דברים לבדוק בנוהל״ למטה.", notes: "דברים לבדוק בנוהל",
    needOk: "יש לאשר את הנתונים (תיבת האישור) לפני ההכנה.", stale: "הטופס שונה מאז הרצת הבדיקות — הריצו אותן מחדש.", changed: "הבקשה או הערכים שונו בזמן ההכנה — לחצו שוב.",
    fail: "לא ניתן היה להכין את הקובץ — נסו שוב.", backupFail: "הגיבוי נכשל — הקובץ לא הורד.", dlFail: "ההורדה לא הושלמה — נסו שוב.", noDecl: "נוסח הצהרת האחריות חסר בהגדרות המערכת — לא ניתן להכין נוהל עם שינויים.",
    declChanged: "נוסח הצהרת האחריות שונה בזמן שהחלון היה פתוח — לחצו שוב על ״הכן נוהל סיכונים מורחב (Word)״.", backupTimeout: "הגיבוי לא הסתיים בזמן — הקובץ לא הורד. נסו שוב.", dlTimeout: "ההורדה לא הסתיימה בזמן — נסו שוב.",
    preparing: "מכין את הקובץ…", backingUp: "מגבה בדרייב…", downloading: "מוריד את הקובץ…", done: "הקובץ הורד.",
    zipNeed: "הנוהל לא יצורף לבקשה: יש לאשר את הנתונים (תיבת האישור) לפני ההכנה.", zipDecl: "הנוהל לא יצורף לבקשה: יש קודם להכין אותו ולאשר את הצהרת האחריות.", zipBad: "הנוהל לא יצורף לבקשה: אי אפשר להכין נוהל כרגע.", zipStale: "הנוהל לא יצורף לבקשה: הטופס שונה מאז הרצת הבדיקות.", zipOn: "הנוהל מאושר ויצורף לבקשה.",
    dlgTitle: "הצהרת אחריות", dlgChanges: "השינויים שביצעתם בערכי המערכת:", dlgOk: "קראתי ואני מאשר/ת", dlgGo: "אישור והכנת הקובץ", dlgCancel: "ביטול",
    numBad: "יש להזין מספר עשרוני פשוט (למשל 12.5).", numReq: "שדה חובה.", numPos: "המספר חייב להיות גדול מ-0.", numMax: m => "הערך גדול מדי (עד " + m + ")."
  };
  // ניסוח ניטרלי למטיס רגיל (בלי שם מקור הנתונים, "קובץ" או "מודול"); מנהל / תצוגה מתקדמת מקבלים את STR[k] המפורט. ההשפעה של הנחה שמרנית (מרחב מבוקר) נשארת גלויה
  STR.plain = {
    stScan: "בודק… סורק מבנים, ישובים ומקומות התקהלות באזור",
    failNet: "הנתונים לא נטענו במלואם — בדקו את החיבור ונסו שוב בעוד מספר דקות.",
    airFail: "נתוני המרחב האווירי לא נטענו — הוחלה הנחה שמרנית (מרחב מבוקר).",
    airNoMod: "בדיקת המרחב האווירי לא זמינה כרגע — הוחלה הנחה שמרנית (מרחב מבוקר).",
    airBad: "בדיקת המרחב האווירי לא הושלמה — הוחלה הנחה שמרנית (מרחב מבוקר).",
    noDecl: "לא ניתן להכין כרגע נוהל עם שינויים בערכים — נסו שוב בעוד מספר דקות, ואם זה נמשך פנו לתמיכה.",
    // ההכנה וההורדה: בלי ״גיבוי / דרייב״ (אותו נוסח ניטרלי שמציגים ui.js / backup.js: bkWork ו-ReqBackup.userMessage — הבדיקות מצמידות את שלושת הנוסחים)
    dlBackup: "מכין…", backingUp: "מכין את הקובץ…",
    backupTimeout: "לא ניתן להוריד כרגע — נסו שוב בעוד כמה דקות; אם הבעיה נמשכת פנו לתמיכה.", backupFail: "לא ניתן להוריד כרגע — נסו שוב בעוד כמה דקות; אם הבעיה נמשכת פנו לתמיכה."
  };
  // שורת הסיכום הבולטת (צבע: ירוק עומד / כתום יש סכנה / אדום לא עומד): נגזרת רק מ-m.blocked / m.feasible / m.warnings (ראו verdictOf)
  STR.sum = {
    ok: { head: "עומד בנוהל הסיכונים", sub: "לפי ה-SORA ניתן להכין נוהל סיכונים מורחב לפעילות הזו.", icon: "\u2714" },
    warn: { head: "יש סכנה — יש אזהרות שחייבים לקרוא", sub: "ניתן להכין נוהל סיכונים, אך המערכת מצאה אזהרות. ראו אותן מתחת.", icon: "\u26A0" },
    no: { head: "לא עומד בנוהל הסיכונים", icon: "\u2716", subNoAc: "לא נבחר כלי טיס, ולכן אי אפשר לבדוק. אפשר לשנות את הבקשה.", subBlocked: "הפעילות אינה ניתנת לביצוע בנוהל הזה: לפחות כלי טיס אחד מחוץ ל-SORA. אפשר לשנות ערכים או את הבקשה.", subCont: "הפעילות אינה ניתנת לביצוע בנוהל הזה (Containment מחוץ לתחום). אפשר לשנות ערכים או את הבקשה." }
  };
  // הסבר קצר בעברית לכל מונח וכל ערך אפשרי (שבב ← שורה): מפתח = מונח; שורות הטווחים [עד ערך, משפט] — השורה הראשונה שהערך קטן ממנה או שווה לה; none = הערך חסר ("לא נקבע" / "—").
  // הסולמות מאומתים מול js/sora.js: GRC (IGRC_TABLE) 1 עד 10, ומעל 7 מחוץ ל-SORA (sailFor); ARC a-d (ARC_ORDER); SAIL I-VI (SAILS); Containment L/M/H/X (+NR ב-ROBUST_HE); OSO = מספר היעדים ברשימה (OSO) והנדרשים מהם (level שאינו NR)
  STR.expl = {
    grc: { none: "לא נקבע — אי אפשר לחשב את הסיכון לאנשים על הקרקע.", rows: [
      [2, "סיכון נמוך מאוד לאנשים על הקרקע (סולם 1 עד 10)"], [3, "סיכון נמוך לאנשים על הקרקע (סולם 1 עד 10)"], [4, "סיכון נמוך עד בינוני לאנשים על הקרקע (סולם 1 עד 10)"], [5, "סיכון בינוני לאנשים על הקרקע (סולם 1 עד 10)"],
      [6, "סיכון בינוני עד גבוה לאנשים על הקרקע (סולם 1 עד 10)"], [7, "סיכון גבוה לאנשים על הקרקע (סולם 1 עד 10)"], [Infinity, "סיכון גבוה מאוד לאנשים על הקרקע — מעל 7 מחוץ ל-SORA (סולם 1 עד 10)"]] },
    arc: { none: "לא נקבע — אי אפשר לקבוע את הסיכון להתנגשות עם כלי טיס מאויש.",
      vals: { a: "סיכון נמוך מאוד להתנגשות באוויר עם כלי טיס מאויש (סולם A עד D)", b: "סיכון נמוך להתנגשות באוויר עם כלי טיס מאויש (סולם A עד D)", c: "סיכון בינוני להתנגשות באוויר עם כלי טיס מאויש (סולם A עד D)", d: "סיכון גבוה להתנגשות באוויר עם כלי טיס מאויש (סולם A עד D)" } },
    sail: { none: "לא נקבע — לא נבחר כלי טיס, או שלפחות אחד מהם מחוץ ל-SORA.",
      vals: { I: "רמת דרישות נמוכה מאוד מהמפעיל (סולם I עד VI)", II: "רמת דרישות נמוכה מהמפעיל (סולם I עד VI)", III: "רמת דרישות בינונית מהמפעיל (סולם I עד VI)", IV: "רמת דרישות בינונית עד גבוהה מהמפעיל (סולם I עד VI)", V: "רמת דרישות גבוהה מהמפעיל (סולם I עד VI)", VI: "רמת דרישות גבוהה מאוד מהמפעיל (סולם I עד VI)" } },
    cont: { none: "לא נקבע — נקבע רק אחרי שנקבע SAIL.",
      vals: { NR: "לא נדרשת הגנה מיוחדת כדי שכלי הטיס לא ייצא מהאזור המותר", L: "נדרשת הגנה נמוכה כדי שכלי הטיס לא ייצא מהאזור המותר", M: "נדרשת הגנה בינונית כדי שכלי הטיס לא ייצא מהאזור המותר", H: "נדרשת הגנה גבוהה כדי שכלי הטיס לא ייצא מהאזור המותר", X: "מחוץ לתחום — האזור הסמוך צפוף מדי לפעילות הזו, ולכן אי אפשר לבצע אותה" } },
    oso: { none: "לא נקבע — יעדי הבטיחות נקבעים לפי ה-SAIL, והוא עדיין לא נקבע.", some: (n, req) => n + " יעדי בטיחות שהמפעיל צריך להוכיח, " + (req >= n ? "וכולם נדרשים" : "ומתוכם " + req + " נדרשים") + " ב-SAIL הזה" },
    ac: { out: "מחוץ ל-SORA — אי אפשר לחשב את הסיכון לאנשים על הקרקע.", same: g => "הסיכון לפני הפחתות (iGRC) ואחריהן (GRC) זהה: " + g + " — ההפחתות לא שינו אותו.", less: (i, g) => "הסיכון לפני הפחתות (iGRC) היה " + i + ", ואחרי ההפחתות (GRC) הוא " + g + ".", more: (i, g) => "הסיכון אחרי הפחתות (GRC) הוא " + g + ", גבוה מהסיכון לפני הפחתות (iGRC): " + i + "." }
  };
  const isN = v => typeof v === "number" && isFinite(v);
  // מחזיר משפט הסבר לערך (אף פעם לא ריק): term = grc | arc | sail | cont | oso ; v = הערך כפי שבמודל (מספר / אות / רמה / null); ctx.req = מספר יעדי ה-OSO הנדרשים (ל-oso)
  function explain(term, v, ctx) {
    const E0 = STR.expl[term]; if (!E0) return "";
    if (term === "grc") { if (!isN(v)) return E0.none; const r = E0.rows.find(x => v <= x[0]); return r ? r[1] : E0.none; }
    if (term === "oso") return isN(v) && v > 0 ? E0.some(v, isN(ctx && ctx.req) ? ctx.req : v) : E0.none;
    return typeof v === "string" && own(E0.vals, v) ? E0.vals[v] : E0.none;
  }
  // הסבר לכלי טיס אחד: iGRC (הסיכון לפני הפחתות) ← GRC (אחריהן); בלי ערך / מחוץ ל-SORA ← משפט "מחוץ ל-SORA"
  function explainAc(u) {
    const A = STR.expl.ac, i = u && u.igrc, g = u && u.final;
    if (!isN(i) || !isN(g)) return A.out;
    return g === i ? A.same(g) : g < i ? A.less(i, g) : A.more(i, g);
  }
  const num = v => { const t = String(v == null ? "" : v).trim(); if (!/^\d{1,9}([.,]\d{1,6})?$/.test(t)) return null; const x = parseFloat(t.replace(",", ".")); return isFinite(x) ? x : null; };   // עשרוני פשוט בלבד: בלי אלפים, חזקות, רווחים פנימיים או טקסט
  const fmtNum = v => (v == null || !isFinite(v) ? "" : String(Math.round(v * 1e6) / 1e6));
  const h32 = s => { let x = 0x811c9dc5; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 0x01000193); } return (x >>> 0).toString(16).padStart(8, "0"); };
  const bytesToB64 = bytes => { let s = ""; const CH = 0x8000; for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH)); return btoa(s); };
  const cloneSel = s => Object.assign({}, s, { aircraft: (s.aircraft || []).map(a => Object.assign({}, a)), air: Object.assign({}, s.air) });   // עותק עמוק של בחירות (Infinity נשמר — לא דרך JSON)

  /* ---------- בניית DOM (בלי innerHTML: כל מחרוזת היא צומת טקסט / textContent) ---------- */
  function add(n, c) { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach(x => add(n, x)); else n.appendChild(typeof c === "string" ? DOC().createTextNode(c) : c); }
  function h(tag, props) {
    const n = DOC().createElement(tag);
    if (props) Object.keys(props).forEach(k => {
      const v = props[k]; if (v == null || v === false) return;
      if (k === "text") n.textContent = String(v); else if (k === "class") n.className = v;
      else if (k === "on") Object.keys(v).forEach(ev => n.addEventListener(ev, v[ev]));
      else if (k === "checked" || k === "disabled" || k === "hidden" || k === "value" || k === "open") n[k] = v;
      else n.setAttribute(k, v === true ? "" : String(v));
    });
    for (let i = 2; i < arguments.length; i++) add(n, arguments[i]);
    return n;
  }
  const setText = (n, t) => { if (n && n.textContent !== t) n.textContent = t; };
  // מקף ארוך באמצע משפט לא פותח שורה: המילה שלפניו והמקף נשארים גוש אחד (span בלי שבירה); הטקסט עצמו (textContent) ללא שינוי
  const dashJoin = t => { t = String(t == null ? "" : t); const m = /(\S+) ([\u2014\u2013]) /.exec(t); return m ? [t.slice(0, m.index), h("span", { class: "snb", text: m[1] + " " + m[2] }), t.slice(m.index + m[0].length - 1)] : t; };
  const setHidden = (n, b) => { if (n && !!n.hidden !== !!b) n.hidden = !!b; };
  const setDis = (n, b) => { if (n && !!n.disabled !== !!b) n.disabled = !!b; };
  const setCls = (n, c, on) => { if (n && n.classList.contains(c) !== !!on) n.classList.toggle(c, !!on); };
  const setAttr = (n, k, v) => { if (n && n.getAttribute(k) !== v) n.setAttribute(k, v); };
  const clear = n => { if (n && (n.firstChild || n.textContent)) n.textContent = ""; };
  const QUIET = { preventScroll: true };   // החזרת מיקוד אל רכיב שהמטיס כבר היה עליו: בלי לגלול את הדף
  const focusEl = (n, o) => { safe(() => { if (n && n.focus) { if (o) n.focus(o); else n.focus(); } }); };
  const activeId = () => { const d = DOC(), a = d && d.activeElement; return a && a.id ? a.id : ""; };
  const inScanUI = () => /^(soraGo|soraRetry|soraCancel|soraAskYes|soraAskNo)$/.test(activeId());   // המיקוד בכפתורי הבדיקה עצמה — רק אז מעבירים אותו (לא גונבים מיקוד ממקום אחר)
  // טקסט עם שמות כלי טיס: כל שם עטוף ב-<bdi> (שם עוין / RLO לא מסדר מחדש את שאר השורה); המחרוזת עצמה נכנסת כצומת טקסט בלבד
  function rich(text, names) {
    const ns = (names || []).filter(x => typeof x === "string" && x).sort((a, b) => b.length - a.length); let rest = String(text == null ? "" : text);
    if (!ns.length) return [rest];
    const out = [];
    while (rest) {
      let at = -1, nm = "";
      for (const n of ns) { const i = rest.indexOf(n); if (i >= 0 && (at < 0 || i < at)) { at = i; nm = n; } }
      if (at < 0) { out.push(rest); break; }
      if (at > 0) out.push(rest.slice(0, at));
      out.push(h("bdi", { dir: "auto", text: nm })); rest = rest.slice(at + nm.length);
    }
    return out;
  }

  /* ---------- מצב (זיכרון בלבד) ---------- */
  let H = null, cfg = null, res = null, mounted = false;
  let st = null;          // תוצאת בדיקה: {scan, airCheck, auto, system, pilot, sig, raw, invalid, conf, decl, incZip, notes} — null עד הלחיצה ואחרי reset / שינוי בבקשה
  let run = null;         // בדיקה באוויר: {id, ctl, aborted, reqSig}
  let fail = null;        // כשל בדיקה: {problems[], reqSig}
  let flow = null;        // הכנה / גיבוי / הורדה באוויר: {id, phase} — אסימון לכל הכנה; busy = flow קיים. discard / reset מאפסים אותו, ואז הכנה ישנה שחוזרת מאוחר לא משחררת נעילה של הכנה חדשה
  let modal = null;       // חלון ההצהרה הפתוח: {key, st0, opener, back, dlg, ok, go, d, pull, keyH}
  let ask = false;        // שאלת "איפוס ובדיקה מחדש" פתוחה (רק כשיש שינויים של המטיס)
  let note = "", doneKey = "", runSeq = 0, flowSeq = 0, uid = 0;
  const mkView = () => ({ mkey: "", vm: null, sumKey: "", ann: "", annDone: false, rows: [], built: false, lastFail: "", names: [], mainKeys: null, nMain: 0, mainOpen: false, advOpen: false, work: false,
    verdict: null, vnote: null, opline: null, chips: null, exp: null, uas: null, warn: null, airNote: null, unlBox: null, errs: null, nchg: null, resetAll: null, conf: null, okLabel: null, ok: null, chgNote: null,
    dl: null, zip: null, dlMsg: null, zipNote: null, hint: null, err: null, vals: null, valsSum: null, adv: null, info: null, notes: null, valsTxt: null, valsChg: null });
  let view = mkView();
  const isBusy = () => !!flow;

  const authed = () => safe(() => !!(H && H.authed && H.authed()), false);
  const revNow = () => safe(() => H.rev(), -1);
  const staleNow = () => safe(() => !!(H && H.stale && H.stale()), true);   // hook שזורק ← נחשב ישן (נכשל סגור)
  const declCfg = () => { const d = cfg && cfg.sora && cfg.sora.override_declaration; return d && typeof d === "object" && Number.isInteger(d.v) && d.v >= 1 && typeof d.text === "string" && d.text.trim() ? d : null; };
  const enabled = () => { const g = G(); return !!(S && cfg && !(cfg.features && cfg.features.sora === false) && DOC() && g.ReqDocx && g.ReqDocx.buildSora && g.ReqCore && g.ReqCore.overpass && H); };

  /* ---------- חתימות ואישור ---------- */
  const sigOf = (r, scan, ac) => safe(() => S.signature(r, scan, cfg, ac), "!");
  const reqSig = () => sigOf(res, null, null);                       // חתימת הבקשה בלבד (בלי סריקה): לבדיקת "הבקשה השתנתה בזמן הסריקה"
  const sigNow = () => (st ? sigOf(res, st.scan, st.airCheck) : "");  // חתימת הבקשה + הסריקה + המרחב האווירי שחושבו
  const pilotJson = () => safe(() => JSON.stringify(S.canonSel(st.pilot), (k, v) => (v === Infinity ? "inf" : v)), "!");
  const invKeys = () => Object.keys(st.invalid).sort();
  const infoKey = () => safe(() => h32(JSON.stringify([H.info(), H.base()])), "!");   // המידע מהטופס (אתר / מועד / מטרה / מבקש / שם קובץ) הוא קלט של המסמך: שינוי בו ← אישור ישן אינו תקף (גם בלי שינוי של H.rev)
  // מפתח האישור: כל מה שהאישור מתייחס אליו — גרסת הבקשה, חתימת הקלט, הבחירות, ערכים לא תקינים והמידע מהטופס. שינוי בכל אחד ← אישור ישן אינו תקף
  const confKey = () => (st ? [revNow(), sigNow(), pilotJson(), invKeys().join(","), infoKey()].join("|") : "");
  const confirmedPlain = (k) => !!st && !!st.conf && st.conf === (k == null ? confKey() : k);
  const declValid = (k) => !!st && !!st.decl && st.decl.key === (k == null ? confKey() : k);
  const hasInvalid = () => !!st && Object.keys(st.invalid).length > 0;
  const workNow = () => !!st && (hasInvalid() || safe(() => S.diffSel(st.system, st.pilot), []).length > 0);   // יש למטיס עבודה שתאבד בבדיקה מחדש

  /* ---------- תוצאה: מודל לתצוגה (נשמר לפי החתימה והבחירות — לא נבנה מחדש בכל refresh) ---------- */
  function viewModel() {
    const key = pilotJson() + "|" + JSON.stringify(invKeys().map(k => [k, st.invalid[k]]));   // כולל את נוסח השגיאות (לא רק את המפתחות): שגיאה שהתחלפה ← סיכום מעודכן
    if (view.mkey === key && view.vm) return view.vm;
    let vm;
    try {
      const errs = invKeys().map(k => st.invalid[k].l + ": " + st.invalid[k].e).concat(S.validateSel(st.pilot));
      vm = errs.length ? { errs } : { errs: [], m: S.buildModel(res, { system: st.system, pilot: st.pilot, auto: st.auto }, cfg, {}) };
    } catch (e) { vm = { errs: [STR.dataStale], broken: true }; }
    view.mkey = key; view.vm = vm; return vm;
  }
  // מחזיר הודעת חסימה (ריק = מותר להכין)
  function gate() {
    if (!st) return STR.dataStale;
    if (staleNow()) return STR.stale;
    const vm = viewModel();
    if (!vm.m) return vm.broken ? STR.dataStale : STR.needFix;
    if (vm.m.blocked || !vm.m.feasible) return vm.m.blocked ? STR.noDocBlocked : STR.noDocInfeasible;
    return "";
  }

  /* ---------- שדות הערכים (מה שהמטיס רואה ויכול לשנות) ---------- */
  const labelOf = key => { const f = S.SEL_FIELDS.find(x => x[0] === key); return f ? f[1] : key; };
  const airOf = (p, k) => S.canonSel(p).air[k];
  function airField(key) {   // key: "air.<k>" ; classBCD מוצג לפי הערך האפקטיבי (נגזר: classBCD && controlled)
    const k = key.slice(4), eff = k === "classBCD";
    return boolField(key, labelOf(key), p => (eff ? airOf(p, k) : !!p.air[k]), (p, v) => { p.air[k] = !!v; }, p => S.fmtVal(key, eff ? airOf(p, k) : !!p.air[k]), { derived: eff });
  }
  const selField = (key, label, opts, extra) => Object.assign({ key, basis: key, label, kind: "select", opts, enc: v => String(v), dec: v => v, get: p => p[key], set: (p, v) => { p[key] = v; }, show: p => S.fmtVal(key, p[key]) }, extra || {});
  const numField = (key, label, lim, get, set) => ({ key, label, kind: "num", lim, get, set, show: p => S.fmtVal(key, get(p)) });
  const boolField = (key, label, get, set, show, o) => Object.assign({ key, basis: key, label, kind: "bool", get, set, show, derived: false }, o || {});
  function mainFields() {
    return [
      selField("density", labelOf("density"), () => S.DENSITY_ROWS.map((d, i) => [String(i), d.he]), { dec: v => +v }),
      selField("adjPop", labelOf("adjPop"), () => S.POP_LIMITS.map(x => [x === Infinity ? "inf" : String(x), S.popHe(x)]), { enc: v => (v === Infinity || v == null ? "inf" : String(v)), dec: v => (v === "inf" ? Infinity : +v), show: p => S.fmtVal("adjPop", p.adjPop) }),
      selField("assembly", labelOf("assembly"), () => Object.keys(S.ASM_HE).map(k => [k, S.ASM_HE[k]])),
      airField("air.airportEnv"), airField("air.controlled"), airField("air.classBCD"), airField("air.modeS"), airField("air.urban"), airField("air.atypical")
    ];
  }
  function advFields() {
    const L = S.LIMITS, mit = ["m1a", "m1b", "m1c", "m2"].map(k => selField(k, S.MITIGATIONS[k].he, () => [["none", S.LV.none]].concat(Object.keys(S.MITIGATIONS[k].levels).map(l => [l, S.LV[l]])), { basis: null }));
    const tech = [
      selField("authorityArc", labelOf("authorityArc"), () => [["", "אין"], ["a", "ARC-A"], ["b", "ARC-B"], ["c", "ARC-C"], ["d", "ARC-D"]], { basis: null, enc: v => String(v || "") }),
      selField("termination", labelOf("termination"), () => Object.keys(S.TERM_HE).map(k => [k, S.TERM_HE[k]]), { basis: null }),
      numField("reactionS", labelOf("reactionS") + " (שניות)", { max: L.reactionS, zero: true }, p => p.reactionS, (p, v) => { p.reactionS = v; }),
      numField("windMs", labelOf("windMs") + " (מ/ש׳)", { max: L.windMs, zero: true }, p => p.windMs, (p, v) => { p.windMs = v; }),
      numField("gpsM", labelOf("gpsM") + " (מ׳)", { max: L.gpsM, zero: true }, p => p.gpsM, (p, v) => { p.gpsM = v; }),
      boolField("shelterAdj", labelOf("shelterAdj"), p => !!p.shelterAdj, (p, v) => { p.shelterAdj = !!v; }, p => S.fmtVal("shelterAdj", !!p.shelterAdj), { basis: null })
    ];
    return { mit, tech };
  }
  function aircraftFields(name) {
    const L = S.LIMITS, one = (f, label, max, empty) => {
      const key = "aircraft:" + name + ":" + f, find = p => (p.aircraft || []).find(a => a.name === name) || {};
      return { key, label: label + " — " + name, lab: label, kind: "num", lim: { max, pos: true, empty }, get: p => find(p)[f], set: (p, v) => { const a = (p.aircraft || []).find(x => x.name === name); if (a) a[f] = v; }, show: p => S.fmtVal(key, find(p)[f]), ac: name };
    };
    return [one("dim", "מימד אופייני (מ׳)", L.dim, false), one("speed", "מהירות מרבית (מ/ש׳)", L.speed, false), one("mtom", "מסת המראה (ק״ג)", L.mtom, true)];
  }
  function parseNum(text, lim) {
    const t = String(text == null ? "" : text).trim();
    if (t === "") return lim.empty ? { v: null } : { err: STR.numReq };
    const v = num(t); if (v == null) return { err: STR.numBad };
    if (lim.pos && !(v > 0)) return { err: STR.numPos };
    if (v > lim.max) return { err: STR.numMax(lim.max) };
    return { v };
  }

  /* ---------- עיצוב שורת הסיכום וההסברים (נטען עם הכרטיס; אותה שפת עיצוב כמו .banner / .schip ב-index.html) ---------- */
  const CSS = [
    "#soraBox #soraVerdict[data-sum]{display:flex;align-items:center;gap:14px;padding:16px 18px;border-radius:14px;border-width:2px;border-style:solid;font-weight:500;line-height:1.4}",
    "#soraBox #soraVerdict[data-sum] .sic{flex:0 0 auto;font-size:34px;line-height:1;font-weight:900}",
    "#soraBox #soraVerdict[data-sum] .sbody{min-width:0;overflow-wrap:anywhere}",
    "#soraBox #soraVerdict[data-sum] .sh{font-size:22px;font-weight:900;line-height:1.3}",
    "#soraBox #soraVerdict[data-sum] .ss{font-size:14px;font-weight:500;margin-top:3px}",
    "#soraBox #soraVerdict[data-sum].ok{background:rgba(74,222,128,.14);border-color:#4ade80;color:#c8f7da}",
    "#soraBox #soraVerdict[data-sum].warn{background:rgba(255,184,77,.14);border-color:#ffb84d;color:#ffe3b3}",
    "#soraBox #soraVerdict[data-sum].no{background:rgba(255,59,59,.14);border-color:#ff3b3b;color:#ffd0d0}",
    "#soraBox .sexp{list-style:none;margin:8px 0 0;padding:0;font-size:13px;color:var(--muted,#8fa0ba);line-height:1.7}",
    "#soraBox .sexp li{margin:2px 0;overflow-wrap:anywhere}",
    "#soraBox .sexp .sxk{color:var(--cyan,#5eead4);font-weight:800;white-space:nowrap}",
    "#soraBox .suas .uasx{flex:1 0 100%;min-width:0;font-size:12.5px;font-weight:400;color:var(--muted,#8fa0ba);overflow-wrap:anywhere}",
    "@media (max-width:420px){#soraBox #soraVerdict[data-sum]{padding:12px 14px;gap:10px}#soraBox #soraVerdict[data-sum] .sic{font-size:28px}#soraBox #soraVerdict[data-sum] .sh{font-size:18px}}"
  ].join("\n");
  function ensureCss() {   // פעם אחת לדף; כשל ← בלי עיצוב מיוחד (התוכן נשאר קריא)
    safe(() => { const d = DOC(); if (!d || byId("soraCss")) return; (d.head || d.documentElement).appendChild(h("style", { id: "soraCss", text: CSS })); });
  }

  /* ---------- בניית הכרטיס (פעם אחת, בעליית הדף: שורה + כפתור בלבד) ---------- */
  function buildShell() {
    return h("section", { id: "soraBox", class: "card nonprint sora", hidden: true, "aria-labelledby": "soraTitle" },
      h("div", { class: "sorabar" }, h("div", { class: "soratxt" }, h("h2", { id: "soraTitle", text: STR.num + STR.title }), h("span", { class: "small", text: STR.line })), h("button", { type: "button", class: "primary", id: "soraGo", text: STR.go, on: { click: onGo } })),
      h("p", { id: "soraNote", class: "banner warn", hidden: true }),
      h("div", { id: "soraAsk", class: "banner warn", role: "group", "aria-labelledby": "soraAskT", hidden: true, on: { keydown: e => { if (e.key === "Escape") { e.preventDefault(); cancelAsk(); } } } },
        h("p", { id: "soraAskT", text: STR.askRescan }), h("div", { class: "row" }, h("button", { type: "button", class: "primary", id: "soraAskYes", text: STR.askYes, on: { click: doRescan } }), h("button", { type: "button", id: "soraAskNo", text: STR.askNo, on: { click: cancelAsk } }))),
      h("div", { id: "soraProg", class: "sprog", hidden: true },
        h("div", { class: "sbar", "aria-hidden": "true" }, h("i", {})), h("p", { id: "soraProgTxt", class: "small" }), h("p", { class: "small", text: STR.scanHint }),
        h("div", { class: "row" }, h("button", { type: "button", id: "soraCancel", text: STR.cancel, on: { click: () => cancelRun(STR.cancelled) } }))),
      h("div", { id: "soraFail", hidden: true }, h("div", { class: "banner no", id: "soraFailBox", tabindex: "-1" }), h("button", { type: "button", class: "primary", id: "soraRetry", text: STR.retry, on: { click: onGo } })),
      h("div", { id: "soraRes", hidden: true }),
      h("div", { id: "soraStatus", class: "sr-only", role: "status", "aria-live": "polite" })   // הכרזות לקורא מסך בלבד (גלוי רק מה שיש לו מקום משלו: התקדמות / הערה / באנר)
    );
  }
  function setStatus(t) { setText(byId("soraStatus"), t || ""); }
  function setProgress(t) { setStatus(t); setText(byId("soraProgTxt"), t || ""); }
  function setErr(t) { setText(view.err || byId("soraErr"), t || ""); }   // נשאל מחדש בכל קריאה (אחרי כל await) — לא נשמר צומת שעלול להתנתק

  // שורת ערך: תווית, ערך נוכחי, "שינוי" (חושף עורך), סימון "שונה על ידי המטיס" + ערך המערכת + "החזר לערך המערכת", שורת בסיס ("נקבע אוטומטית") קצרה עם פירוט
  function buildRow(f) {
    const rec = { f, typing: false }, n = ++uid;
    rec.val = h("span", { class: "sval" });
    rec.edit = h("button", { type: "button", class: "sedit", "aria-expanded": "false", "aria-controls": "soraEd" + n, "aria-label": STR.edit + ": " + f.label, text: STR.edit, on: { click: () => toggleEdit(rec) } });
    rec.fe = h("p", { class: "err small sfe", id: "soraFe" + n, hidden: true });
    let ctl;
    if (f.kind === "select") {
      ctl = h("select", { autocomplete: "off", "aria-label": f.label }); f.opts().forEach(o => ctl.appendChild(h("option", { value: o[0], text: o[1] })));
      ctl.addEventListener("change", () => onPick(rec, f.dec(ctl.value))); rec.ctl = ctl; rec.node = ctl;
    } else if (f.kind === "bool") {
      ctl = h("input", { type: "checkbox", autocomplete: "off", "aria-label": f.label }); ctl.addEventListener("change", () => onPick(rec, !!ctl.checked)); rec.ctl = ctl;
      rec.node = h("label", { class: "chk" }, ctl, h("span", { text: f.derived ? STR.derived : STR.yes }));
      rec.chkText = rec.node.lastChild;
    } else {
      // מספר: מאמתים בסיום ההקלדה (change = יציאה מהשדה / Enter), לא בכל הקשה — "12." בדרך ל-12.5 אינו שגיאה ואינו מוכרז
      ctl = h("input", { type: "text", inputmode: "decimal", autocomplete: "off", "aria-label": f.label, "aria-invalid": "false", "aria-describedby": "soraFe" + n });
      ctl.addEventListener("input", () => { rec.typing = true; });
      ctl.addEventListener("change", () => { rec.typing = false; onNum(rec, ctl.value); });
      rec.ctl = ctl; rec.node = ctl;
    }
    rec.ed = h("div", { class: "sed", id: "soraEd" + n, hidden: true }, rec.node);
    rec.sys = h("span", { class: "ssys" });
    rec.badge = h("div", { class: "sbadge", hidden: true }, h("span", { class: "pill", text: S.TEXT.changedByPilot }), rec.sys, h("button", { type: "button", class: "srev", text: STR.revert, "aria-label": STR.revert + ": " + f.label, on: { click: () => revertOne(rec) } }));
    rec.basis = h("div", { class: "sbasis", hidden: true });
    rec.row = h("div", { class: "srow" }, h("div", { class: "shead" }, h("span", { class: "slab" }, f.ac ? f.lab : f.label), rec.val, rec.edit), rec.ed, rec.badge, rec.fe, rec.basis);
    rec.row.setAttribute("data-k", f.key);
    view.rows.push(rec);
    return rec.row;
  }
  function setEditor(rec, open) {   // עורך פתוח: הכפתור הופך ל"סגירה" (תווית נראית ושם נגיש) ו-aria-expanded
    rec.ed.hidden = !open; setAttr(rec.edit, "aria-expanded", open ? "true" : "false"); setAttr(rec.edit, "aria-label", (open ? STR.close : STR.edit) + ": " + rec.f.label); setText(rec.edit, open ? STR.close : STR.edit);
  }
  // שורת בסיס: נימוק יחיד וקצר — שורה אחת ("נקבע אוטומטית: …"); אחרת קיפול עם תווית קבועה ("נקבע אוטומטית — לפירוט") ובתוכו כל הנימוקים (לא נחתך ולא מוצג בתצוגה מקדימה: בעברית עם לטינית זה יוצא משובש) — מקור: auto.basis מ-sora.autoDetect
  function fillBasis(rec) {
    const f = rec.f; if (!f.basis) return;
    const b = (st.auto.basis || []).find(x => x.key === f.basis), rs = b && Array.isArray(b.reasons) ? b.reasons.filter(x => typeof x === "string" && x) : [];
    if (!rs.length) return;
    clear(rec.basis);
    if (rs.length === 1 && rs[0].length <= 70) rec.basis.appendChild(h("p", { class: "sb1" }, h("span", { class: "sbk", text: STR.basis }), rs[0]));
    else rec.basis.appendChild(h("details", { class: "sbd" }, h("summary", {}, h("span", { class: "sbk", text: STR.basisMore })), h("ul", {}, rs.map(x => h("li", { text: x })))));
    rec.basis.hidden = false;
  }
  function buildResult() {
    const rt = byId("soraRes"); if (!rt) return;
    clear(rt); view = mkView(); uid = 0; view.built = true;
    const main = mainFields(), adv = advFields(), pil = st.pilot.aircraft;
    view.names = pil.map(a => String(a.name == null ? "" : a.name).trim()).filter(Boolean); view.mainKeys = new Set(main.map(f => f.key)); view.nMain = main.length;
    view.verdict = h("div", { id: "soraVerdict", class: "banner", tabindex: "-1" });
    view.vnote = h("p", { id: "soraVNote", class: "small svnote" }, dashJoin(STR.vnote));   // שורה גלויה אחת מתחת לפסק הדין (נכון גם ל-SAIL VI, חסימה ואזהרה): זו בדיקה ראשונית, לא החלטת הרשות
    view.opline = h("p", { id: "soraOp", class: "small" });
    view.chips = h("div", { id: "soraChips", class: "schips", role: "group", "aria-label": "תוצאת הבדיקה" });
    view.exp = h("ul", { id: "soraExp", class: "sexp", "aria-label": STR.expLabel });
    view.uas = h("ul", { id: "soraUas", class: "suas" });
    view.warn = h("div", { id: "soraWarn" });
    view.airNote = h("div", { id: "soraAirNote", class: "banner warn", hidden: !st.notes.length }, h("ul", {}, st.notes.map(x => h("li", { text: x }))));   // הערות גלויות (מרחב אווירי לא נטען וכד׳) — לא רק בתוך פירוט סגור
    view.errs = h("div", { id: "soraErrs", class: "banner warn", hidden: true });
    view.resetAll = h("button", { type: "button", id: "soraResetAll", text: STR.resetAll, hidden: true, on: { click: onResetAll } });
    view.nchg = h("span", { class: "small", id: "soraNchg" });
    const block = n => h("div", { class: "sacb" }, h("div", { class: "sacn" }, h("bdi", { dir: "auto", text: n })), h("div", { class: "sacnums" }, aircraftFields(n).map(f => buildRow(f))));
    const unl = pil.filter(a => !a.listed).map(a => a.name), lst = pil.filter(a => a.listed).map(a => a.name);
    // כלי טיס שאינו ברשימה: המטיס חייב להזין מספרים — השדות גלויים מיד מתחת לפסק הדין (ומסומנים "שדה חובה"), לא בתוך קטע מקופל
    view.unlBox = h("div", { id: "soraUnlBox", hidden: !unl.length }, h("p", { class: "small", id: "soraUnl", text: STR.advUnlisted }), unl.map(block));
    const valRows = main.map(f => buildRow(f));
    view.valsTxt = h("span", { text: STR.valsSum(main.length) });
    view.valsChg = h("span", { id: "soraValsChg", class: "svchg", hidden: true });   // "שונה ערך אחד" / "שונו N ערכים": שבב בתוך #soraValsSum (textContent שלו כולל אותו), בלי "·" שנתקע בקצה שורה
    view.valsSum = h("span", { id: "soraValsSum" }, view.valsTxt, view.valsChg);
    view.vals = h("details", { id: "soraVals", class: "sadv svals" }, h("summary", {}, view.valsSum), h("div", { class: "srows" }, valRows));
    view.adv = h("details", { id: "soraAdv", class: "sadv" }, h("summary", { text: STR.adv }),
      lst.length ? [h("h3", { text: STR.advAc }), lst.map(block)] : null,
      h("h3", { text: STR.advMit }), adv.mit.map(f => buildRow(f)), h("h3", { text: STR.advTech }), adv.tech.map(f => buildRow(f)));
    view.conf = h("div", { id: "soraConf" },
      view.okLabel = h("label", { class: "declok" }, view.ok = h("input", { type: "checkbox", id: "soraOk", autocomplete: "off", on: { change: onOkBox } }), h("b", { text: STR.ok })),
      view.chgNote = h("p", { class: "small", id: "soraChgNote", hidden: true, text: STR.changesNote }));
    view.dl = h("button", { type: "button", class: "primary", id: "soraDl", text: STR.dl, on: { click: onBuild } });
    view.zip = h("input", { type: "checkbox", id: "soraZip", autocomplete: "off", on: { change: onZipBox } });
    view.dlMsg = h("p", { id: "soraDlMsg", class: "small sdlmsg" });
    view.hint = h("p", { class: "small", id: "soraNoteHint", text: STR.noteHint });
    view.zipNote = h("p", { class: "small", id: "soraZipNote" });   // הודעה מסבירה, לא שגיאה: ה-ZIP מסומן כברירת מחדל, ולכן ההודעה מופיעה מיד אחרי הבדיקה כל עוד הנוהל לא אושר
    view.err = h("div", { id: "soraErr", class: "banner no", role: "alert" });
    view.info = h("details", { class: "sinfo" }, h("summary", { text: STR.info }), h("ul", { class: "small" }, [S.TEXT.scanCaveat, S.TEXT.verify].map(x => h("li", { text: x }))));
    view.notes = h("details", { class: "sinfo", id: "soraNotes" }, h("summary", { text: STR.notes }), h("ul", { class: "small" }, S.TEXT.pilotNotes.map(x => h("li", { text: x }))));   // מה שהיה פעם ״הערות מערכת״ בסוף הקובץ: רק כאן, לא בקובץ
    rt.appendChild(h("div", {}, view.verdict, view.vnote, view.opline, view.chips, view.exp, view.uas, view.warn, view.airNote, view.unlBox, view.errs,
      h("div", { class: "row snchg" }, view.nchg, view.resetAll), view.conf,
      h("div", { class: "sdl" }, view.dl, view.dlMsg, view.err), view.hint,   // הכפתור, מה שקורה איתו (התקדמות / סיבת השבתה) והשגיאה — צמודים זה לזה
      h("label", { class: "small chk szip" }, view.zip, h("span", { text: STR.zip })), view.zipNote,
      view.vals, view.adv, view.notes, view.info));
    view.rows.forEach(fillBasis);
    // כלי טיס שאינו ברשימה: העורכים פתוחים מיד
    view.rows.forEach(rec => { if (rec.f.ac && unl.indexOf(rec.f.ac) >= 0) setEditor(rec, true); });
  }

  /* ---------- תצוגה: מצב ← DOM (שינויים בלבד; אותה תוצאה ← אפס כתיבות ל-DOM) ---------- */
  const chip = (k, v, bad) => h("span", { class: "schip" + (bad ? " bad" : "") }, h("span", { class: "sk", text: k }), h("b", { dir: "ltr", text: v }));
  function containmentHe(m) { return m.cont ? (m.cont.level === "X" ? "מחוץ לתחום" : S.ROBUST_HE[m.cont.level]) : "—"; }
  // פסק הדין הצבעוני (רק כשיש תוצאה תקפה ועדכנית): אדום = חסום / מחוץ לתחום, כתום = אפשר אך יש אזהרות, ירוק = עומד. נגזר אך ורק מ-m.blocked / m.feasible / m.warnings
  function verdictOf(m) {
    const S0 = STR.sum;
    if (m.blocked || !m.feasible) return { kind: "no", icon: S0.no.icon, head: S0.no.head, sub: m.blocked ? (m.uas.length ? S0.no.subBlocked : S0.no.subNoAc) : S0.no.subCont };
    return m.warnings.length ? { kind: "warn", icon: S0.warn.icon, head: S0.warn.head, sub: S0.warn.sub } : { kind: "ok", icon: S0.ok.icon, head: S0.ok.head, sub: S0.ok.sub };
  }
  // שורת חריג לדף הבדיקות (ב-Word ובמסך): רק כשנעשתה בדיקת SORA עדכנית והתוצאה אינה ירוקה (כתום = יש אזהרות, אדום = לא עומד בנוהל). ירוק / לא נבדק / בדיקה ישנה / שגיאות בטופס ← אין שורה
  function exceptionRows() {
    if (!st || staleNow()) return [];
    const vm = safe(viewModel, null); if (!vm || vm.errs.length || !vm.m) return [];
    const m = vm.m, V = verdictOf(m); if (V.kind === "ok") return [];
    const warns = (Array.isArray(m.warnings) ? m.warnings : []).map(w => "• " + E(w));
    return [["ניתוח נוהל הסיכונים SORA", "ניתוח SORA (אופציונלי)", "<b>" + E(V.head) + "</b> — " + E(V.sub) + (warns.length ? "<br>" + warns.join("<br>") : "")]];
  }
  function renderSummary(vm, changes) {
    const m = vm.m, st0 = staleNow();
    const key = JSON.stringify([pilotJson(), vm.errs, !!m, m && [m.feasible, m.blocked, m.sail, m.finalMax, m.air.effective, m.warnings], st0, changes.length]);
    if (key === view.sumKey) return; view.sumKey = key;
    clear(view.chips); clear(view.exp); clear(view.uas); clear(view.warn); clear(view.verdict);
    const bad = vm.errs.length > 0, V = bad || st0 ? null : verdictOf(m), bn = V ? V.kind : bad || st0 ? "warn" : m.feasible ? "ok" : "no";   // הטופס שונה מאז הבדיקות ← אזהרה בלי פסק דין צבעוני (לא "ירוק" כשהכפתור חסום)
    view.verdict.className = "banner " + bn; if (V) view.verdict.setAttribute("data-sum", V.kind); else view.verdict.removeAttribute("data-sum");
    if (bad) {
      view.verdict.appendChild(DOC().createTextNode(vm.broken ? STR.dataStale : STR.badVals));
      setHidden(view.errs, false); clear(view.errs); view.errs.appendChild(h("ul", {}, vm.errs.map(e => h("li", {}, rich(e, view.names)))));
      setText(view.opline, ""); return;
    }
    setHidden(view.errs, true);
    const vt = m.blocked ? STR.blocked : m.feasible ? STR.feasible : STR.infeasible;
    if (st0) { view.verdict.appendChild(DOC().createTextNode(STR.stale)); view.verdict.appendChild(h("div", { class: "small", text: vt })); }
    else { view.verdict.appendChild(h("span", { class: "sic", "aria-hidden": "true", text: V.icon })); view.verdict.appendChild(h("div", { class: "sbody" }, h("div", { class: "sh" }, dashJoin(V.head)), h("div", { class: "ss" }, dashJoin(V.sub)))); }   // appendChild מקבל צומת אחד בלבד
    setText(view.opline, STR.op + ": " + (m.bvlos ? "BVLOS" : "VLOS") + " · גובה מרבי " + Math.round(m.heightM) + " מ׳ AGL");
    view.chips.appendChild(chip("GRC", m.finalMax != null ? String(m.finalMax) : "—", false));
    view.chips.appendChild(chip("ARC", m.air.effective.toUpperCase(), false));
    view.chips.appendChild(chip("SAIL", m.sail || "לא נקבע", m.blocked));
    view.chips.appendChild(chip("Containment", containmentHe(m), m.cont && m.cont.level === "X"));
    view.chips.appendChild(chip("OSO", m.oso.length ? String(m.oso.length) : "—", false));
    // הסבר קצר בעברית לכל שבב — מה המונח אומר ומה הערך שמוצג אומר (STR.expl; משפט לכל ערך אפשרי, גם "לא נקבע")
    const nReq = m.oso.filter(o => o.level !== "NR").length, ex = (label, sentence) => view.exp.appendChild(h("li", {}, h("bdi", { dir: "ltr", class: "sxk", text: label }), " — " + sentence));
    ex("GRC" + (m.finalMax != null ? " " + m.finalMax : ""), explain("grc", m.finalMax));
    ex("ARC " + m.air.effective.toUpperCase(), explain("arc", m.air.effective));
    ex("SAIL" + (m.sail ? " " + m.sail : ""), explain("sail", m.sail));
    ex("Containment", explain("cont", m.cont && m.cont.level));
    ex("OSO" + (m.oso.length ? " " + m.oso.length : ""), explain("oso", m.oso.length, { req: nReq }));
    // לכל כלי טיס: שם (span.uasn) ואחריו יחידה אחת שלא נשברת (span.uasm, nowrap): iGRC → GRC · SAIL — בלי "—" / "·" שנתקעים בקצה שורה (CSS: li הוא flex-wrap; היחידה יורדת כולה לשורה הבאה). בחסימה אין SAIL לאף כלי: sailHe הוא "לא נקבע" / "מחוץ ל-SORA" (עברית עם SORA לטינית ← bdi dir=rtl, אחרת "SAIL: מחוץ ל-SORA" מתערבב בתוך כיוון LTR; מספר רומי ← dir=ltr). המספרים בבידוד LTR כך שהחץ מצביע מ-iGRC אל GRC
    // SAIL: מספר רומי ← bdi LTR; כשהערך עברית ("מחוץ ל-SORA" / "לא נקבע") ← bdi RTL (בתוך LTR ה-SORA הלטיני היה מתערבב עם העברית: "SAIL: ל-SORA-מחוץ")
    m.uas.forEach(u => view.uas.appendChild(h("li", {}, h("span", { class: "uasn" }, h("bdi", { dir: "auto", text: u.name })), " ",   // רווח בין הפריטים: ב-flex הוא לא מוצג, אבל טקסט מועתק / נקרא לא נדבק
      h("span", { class: "uasm" }, u.igrc == null ? S.TEXT.outOfSora : h("bdi", { dir: "ltr", text: "iGRC " + u.igrc + " → GRC " + (u.final == null ? "—" : u.final) }), " · ", h("bdi", { dir: /[א-ת]/.test(String(u.sailHe)) ? "rtl" : "ltr", text: "SAIL: " + u.sailHe })),
      h("span", { class: "uasx", text: explainAc(u) }))));
    m.warnings.forEach(w => view.warn.appendChild(h("div", { class: "banner warn" }, rich(w, view.names))));
  }
  function autoOpen(flag, d, work) { if (work && !view[flag] && d && !d.open) d.open = true; view[flag] = work; }   // נפתח לבד רק במעבר ל"יש שינוי / ערך לא תקין" — לא נסגר ולא נפתח מחדש בכל רענון
  function renderRows(changes) {
    const cm = Object.create(null); changes.forEach(c => { cm[c.key] = c; });
    view.rows.forEach(rec => {
      const f = rec.f, c = cm[f.key], raw = own(st.raw, f.key) ? st.raw[f.key] : null, bad = own(st.invalid, f.key);
      const miss = !bad && f.kind === "num" && !f.lim.empty && f.get(st.pilot) == null;   // שדה חובה שעוד לא הוזן (כלי טיס שאינו ברשימה) — מסומן מיד
      setText(rec.val, bad ? (raw || "—") : safe(() => f.show(st.pilot), "—"));
      setCls(rec.row, "chg", !!c); setHidden(rec.badge, !c); if (c) setText(rec.sys, STR.sysVal + c.systemHe);
      setText(rec.fe, bad ? st.invalid[f.key].e : miss ? STR.numReq : ""); setHidden(rec.fe, !(bad || miss));
      const ctl = rec.ctl;
      if (f.kind === "select") { const v = f.enc(f.get(st.pilot)); if (ctl.value !== v) ctl.value = v; }
      else if (f.kind === "bool") {
        const v = !!f.get(st.pilot); if (ctl.checked !== v) ctl.checked = v;
        if (f.derived) { const off = !st.pilot.air.controlled; setDis(ctl, off); setText(rec.chkText, off ? STR.derived : STR.yes); }
      } else { const v = raw != null ? raw : fmtNum(f.get(st.pilot)); if (!rec.typing && ctl.value !== v) ctl.value = v; setAttr(ctl, "aria-invalid", bad || miss ? "true" : "false"); }
    });
    setHidden(view.resetAll, !changes.length);
    setText(view.nchg, changes.length ? STR.nChanged(changes.length) : "");
    const isMain = k => view.mainKeys.has(k), ik = Object.keys(st.invalid), mainChg = changes.filter(x => isMain(x.key)).length;
    setText(view.valsTxt, STR.valsSum(view.nMain)); setText(view.valsChg, mainChg ? " " + STR.nVals(mainChg) : ""); setHidden(view.valsChg, !mainChg);
    autoOpen("mainOpen", view.vals, mainChg > 0); autoOpen("advOpen", view.adv, changes.some(x => !isMain(x.key)) || ik.length > 0);   // מספרים לא תקינים קיימים רק בקטע המתקדם / בכלי טיס
  }
  function zipNoteText(g, ck) {
    if (!st.incZip) return "";
    if (staleNow()) return STR.zipStale;
    if (g) return STR.zipBad;
    const m = viewModel().m;
    return m.changes.length ? (declValid(ck) ? STR.zipOn : STR.zipDecl) : (confirmedPlain(ck) ? STR.zipOn : STR.zipNeed);
  }
  // השורה מתחת לכפתור ההכנה: מה קורה עכשיו (הכנה / גיבוי / הורדה), "הקובץ הורד." כל עוד דבר לא השתנה, או הסיבה שהכפתור מושבת
  function dlMsgText(g, ck) {
    if (flow) return flow.phase === "backup" ? say("backingUp") : flow.phase === "download" ? STR.downloading : STR.preparing;
    if (!g && doneKey && doneKey === ck) return STR.done;
    return g || "";
  }
  function renderResult() {
    if (!st || !view.built) return;
    const vm = viewModel(), changes = safe(() => S.diffSel(st.system, st.pilot), []);
    renderSummary(vm, changes); renderRows(changes);
    const g = gate(), nch = vm.m ? vm.m.changes.length : changes.length, ready = !g, ck = confKey(), busyNow = isBusy();
    view.work = changes.length > 0 || hasInvalid(); setText(byId("soraGo"), run ? STR.go : view.work ? STR.againReset : STR.again);   // יש שינויים של המטיס ← "איפוס ובדיקה מחדש"
    setHidden(view.okLabel, !(ready && nch === 0)); setHidden(view.chgNote, !(ready && nch > 0));
    const okNow = confirmedPlain(ck) && ready && nch === 0; if (view.ok.checked !== okNow) view.ok.checked = okNow;
    setDis(view.dl, busyNow || !ready); setText(view.dl, busyNow ? (flow.phase === "backup" ? say("dlBackup") : flow.phase === "download" ? STR.dlDown : STR.dlPrep) : STR.dl); setDis(view.zip, false); if (view.zip.checked !== !!st.incZip) view.zip.checked = !!st.incZip;   // ברירת מחדל: הנוהל נכלל ב-ZIP (הבקשה והנוהל יחד); המטיס רשאי להסיר את הסימון
    setText(view.dlMsg, dlMsgText(g, ck));
    setText(view.zipNote, zipNoteText(g, ck));
    setHidden(view.hint, !!g);   // רמז ההערות רלוונטי רק כשאפשר להכין את המסמך (לא כשהוא חסום / לא ישים / נדרשת הצהרה)
    // הכרזה אחת לכל שינוי אמיתי בתוצאה (לא בכל refresh, ולא בכל הקשה: מספרים מאומתים ביציאה מהשדה). "הבדיקה הושלמה." רק בהכרזה הראשונה אחרי הבדיקה; "0 שינויים" לא נאמר
    const ann = vm.m ? verdictOf(vm.m).head + (vm.m.blocked ? "" : (vm.m.sail ? " · SAIL " + vm.m.sail : "") + (nch > 0 ? " · " + STR.nChanged(nch) : "")) : STR.needFix;
    if (ann !== view.ann) { view.ann = ann; setStatus(vm.m && !view.annDone ? STR.done0 + " " + ann : ann); if (vm.m) view.annDone = true; }
    pkgNotify();   // אישור / סימון / ערך / הצהרה שהשתנו (אינם משנים את H.rev): ui.js צריך לדעת שהקובץ בדרייב אינו עדכני
  }
  function render() {
    const box = byId("soraBox"); if (!box) return;
    setHidden(box, !res);
    const go = byId("soraGo"), scanning = !!run;
    setDis(go, scanning || isBusy());
    setHidden(byId("soraAsk"), !ask);   // ask נקבע רק כשיש תוצאה (onGo) ומתאפס בכל התחלת בדיקה / השלכה / reset
    setHidden(byId("soraProg"), !scanning);
    setHidden(byId("soraFail"), !fail);   // fail קיים רק כשאין בדיקה באוויר ואין תוצאה (startScan מאפס אותו)
    setHidden(byId("soraRes"), !st);
    setText(byId("soraNote"), note); setHidden(byId("soraNote"), !note);
    if (fail && !view.lastFail) {   // תיבת הכשל נבנית פעם אחת לכל כשל (התצוגה מתאפסת בכל בדיקה חדשה / שינוי בבקשה)
      view.lastFail = "1"; const fb = byId("soraFailBox"); clear(fb);
      fb.appendChild(h("b", { text: STR.failHead })); fb.appendChild(DOC().createTextNode(" " + STR.failSub)); fb.appendChild(h("ul", {}, fail.problems.map(p => h("li", { text: p }))));
    }
    if (st) renderResult(); else setText(go, STR.go);
    pkgNotify();
  }

  /* ---------- שינויים של המטיס ---------- */
  function afterEdit() { st.conf = ""; st.decl = null; doneKey = ""; setErr(""); renderResult(); }   // כל עריכה (גם החזרה לערך המערכת) מבטלת מיד אישור והצהרה (ושגיאה ישנה) — לא נשענים רק על השוואת המפתח
  function toggleEdit(rec) { const open = rec.ed.hidden; setEditor(rec, open); if (open) focusEl(rec.ctl); }
  function onPick(rec, v) { if (!st) return; rec.f.set(st.pilot, v); afterEdit(); }
  function onNum(rec, text) {
    if (!st) return; const f = rec.f, r = parseNum(text, f.lim);
    st.raw[f.key] = text;
    if (r.err) st.invalid[f.key] = { l: f.label, e: r.err }; else { delete st.invalid[f.key]; f.set(st.pilot, r.v); }
    afterEdit();
  }
  function revertOne(rec) {
    if (!st) return; const f = rec.f;
    delete st.raw[f.key]; delete st.invalid[f.key]; rec.typing = false;
    // classBCD: מחזירים את הערך הגולמי (לא האפקטיבי); שאר השדות לפי המפתח
    if (f.key === "air.classBCD") st.pilot.air.classBCD = st.system.air.classBCD; else f.set(st.pilot, f.get(st.system));
    afterEdit();
  }
  function onResetAll() { if (!st) return; st.pilot = cloneSel(st.system); st.raw = Object.create(null); st.invalid = Object.create(null); view.rows.forEach(r => { r.typing = false; }); afterEdit(); }
  function onOkBox() { if (!st) return; st.conf = view.ok.checked ? confKey() : ""; doneKey = ""; setErr(""); renderResult(); }
  function onZipBox() { if (!st) return; st.incZip = !!view.zip.checked; renderResult(); }

  /* ---------- סריקה ובדיקה ---------- */
  function abortableFetch(my) {   // ReqCore.overpass אינו מקבל signal: עוטפים את ה-fetch כך שביטול הבדיקה מבטל גם את הבקשות באוויר
    return (url, init) => {
      const f = G().fetch; if (typeof f !== "function") return Promise.reject(new Error("fetch"));
      if (!my.ctl) return f(url, init);
      const ctl = new AbortController(), inner = init && init.signal, stop = () => safe(() => ctl.abort());
      if (inner) { if (inner.aborted) stop(); else inner.addEventListener("abort", stop, { once: true }); }
      if (my.ctl.signal.aborted) stop(); else my.ctl.signal.addEventListener("abort", stop, { once: true });
      return f(url, Object.assign({}, init, { signal: ctl.signal }));
    };
  }
  const sleep = ms => new Promise(r => { const t = setTimeout(r, ms); if (t && t.unref) t.unref(); });
  async function loadAirData(my) {   // data/airspace.json: אחרי הלחיצה בלבד, פעם אחת לכל לחיצה, אותו מקור; כשל ← null (בדיקת המרחב תחזיר תוצאה זהירה)
    try {
      const f = G().fetch; if (typeof f !== "function") return null;
      const r = await f("../data/airspace.json?_=" + Date.now(), { cache: "no-store", signal: my.ctl ? my.ctl.signal : undefined });
      if (!r || !r.ok) return null;
      const j = await r.json(); return j && typeof j === "object" && !Array.isArray(j) ? j : null;
    } catch (e) { return null; }
  }
  // שדות התעופה ל-ReqAirspace: רשימה תקינה בלבד; כשחסרה (שאילתת ה-far של OSM נכשלה / חלקית) — null, לעולם לא [] (אחרת "אין שדות" ← "לא מבוקר")
  // פוליגון: קו מילוי (זיגזג כל 200 מ׳ על פני תיבת הפוליגון) — כך שבדיקות "מרחק מקו" מכסות גם את פנים השטח (כמו C.queryLine בליבה)
  const polyHatch = a => { const la = a.pts.map(q => q[0]), lo = a.pts.map(q => q[1]), a0 = Math.min.apply(null, la), a1 = Math.max.apply(null, la), o0 = Math.min.apply(null, lo), o1 = Math.max.apply(null, lo), n = Math.max(1, Math.ceil(((a1 - a0) * 111000) / 200)), out = []; for (let k = 0; k <= n; k++) { const x = a0 + ((a1 - a0) * k) / n; if (k % 2) out.push([x, o1], [x, o0]); else out.push([x, o0], [x, o1]); } return out; };
  function airInput() {
    const inp = res.inp, ar = res.area && res.area.pts ? res.area : inp.area && inp.area.pts ? inp.area : null, rt = ar && ar.kind === "route" ? ar : null, pg = ar && ar.kind === "poly" ? ar : null;
    const R = res.R > 0 ? res.R : ar ? ar.halfWidth : inp.radius;
    if (pg) return { area: { kind: "route", pts: polyHatch(pg), halfWidth: R + 100 }, heightM: inp.heightM, airfields: Array.isArray(res.airfields) ? res.airfields : null };
    return { area: rt ? { kind: "route", pts: rt.pts, halfWidth: R } : { kind: "circle", lat: inp.lat, lon: inp.lon, R }, heightM: inp.heightM, airfields: Array.isArray(res.airfields) ? res.airfields : null };
  }
  const uniq = a => a.filter((x, i) => a.indexOf(x) === i);
  async function scanAll(my) {
    const g = G(), notes = [], names = ["buildings", "places", "venues"];
    let q; try { q = S.buildScanQueries(res, cfg); } catch (e) { return { fail: [STR.failCalc] }; }
    const opts = { log: () => {}, maxAgeH: cfg.thresholds && cfg.thresholds.osm_max_age_h, fetch: abortableFetch(my) }, js = {};
    await Promise.all(names.map((n, i) => (async () => {
      if (i && tune.staggerMs > 0) await sleep(i * tune.staggerMs);
      if (my.aborted) return;
      try { const r = await g.ReqCore.overpass(q[n], opts); if (!my.aborted) js[n] = r; } catch (e) { /* חלק חסר ← parseScan מסמן incomplete */ }
    })()));
    if (my.aborted) return null;
    let scan; try { scan = S.parseScan(js, cfg); } catch (e) { return { fail: [say("failNet")] }; }
    if (!scan || scan.complete !== true) return { fail: [say("failNet")] };   // נקודת תורפה אחת בלבד לפני המטיס: אין תשובה מלאה מ-OpenStreetMap (בלי ז׳רגון פנימי לכל חלק)
    setProgress(STR.stAir);
    const airData = await loadAirData(my); if (my.aborted) return null;
    let airCheck = null;
    if (!g.ReqAirspace || typeof g.ReqAirspace.check !== "function") notes.push(say("airNoMod"));
    else {
      try { airCheck = g.ReqAirspace.check(airInput(), airData, { nowMs: Date.now(), airfieldScanM: cfg.thresholds && cfg.thresholds.airfield_scan_m }); } catch (e) { notes.push(say("airBad")); }
      if (!airData) notes.push(say("airFail"));
    }
    setProgress(STR.stCalc);
    const auto = S.autoDetect(res, scan, cfg, airCheck);
    if (!auto || auto.complete !== true) return { fail: uniq(((auto && auto.problems) || []).slice(0, 6).map(p => String(p)).concat([STR.failCalc])) };
    let system; try { system = S.defaultSel(res, auto, cfg); } catch (e) { return { fail: [STR.failCalc] }; }
    return { st: { scan, airCheck, auto, system, pilot: cloneSel(system), sig: sigOf(res, scan, airCheck), raw: Object.create(null), invalid: Object.create(null), conf: "", decl: null, incZip: true, notes } };
  }
  function resetResultView() { view = mkView(); clear(byId("soraRes")); }   // כל ההפניות לצמתי התוצאה מתאפסות (לא נשארים צמתים מנותקים עם שמות ונימוקים בזיכרון)
  // כפתור הבדיקה / "נסו שוב": כשיש שינויים של המטיס — קודם שאלה ("איפוס ובדיקה מחדש"); אחרת מתחילים מיד. לחיצה חוזרת בזמן שהשאלה פתוחה לא מאשרת: רק מחזירה אליה את המיקוד
  function onGo() {
    if (!enabled() || !res || run || isBusy() || !authed()) return;
    if (st && workNow()) { if (!ask) { ask = true; render(); } focusEl(byId("soraAskYes")); return; }
    startScan();
  }
  function doRescan() { if (!enabled() || !res || run || isBusy() || !authed()) return; startScan(); }
  function cancelAsk() { if (!ask) return; ask = false; render(); focusEl(byId("soraGo"), QUIET); }
  async function startScan() {
    const keep = inScanUI();
    const my = run = { id: ++runSeq, ctl: typeof AbortController !== "undefined" ? new AbortController() : null, aborted: false, reqSig: reqSig() };
    ask = false; st = null; fail = null; note = ""; doneKey = ""; closeModal(false); resetResultView(); setProgress(say("stScan")); render();
    if (keep) focusEl(byId("soraCancel"));   // הכפתור שהיה בפוקוס הושבת: המיקוד עובר לביטול (ולא נופל אל BODY)
    try {
      const out = await scanAll(my);
      if (run !== my) return;                                  // בוטל או שהבקשה שונתה — התוצאה נזרקת
      if (reqSig() !== my.reqSig) { cancelRun(STR.reqChanged); return; }
      const take = inScanUI();                                               // המיקוד עדיין בכפתורי הבדיקה (ולא במקום אחר בדף) ← מעבירים אותו אל התוצאה / הכשל
      run = null;
      if (!out || out.fail) { fail = { problems: (out && out.fail) || [STR.failCalc], reqSig: my.reqSig }; setStatus(STR.failHead + " " + STR.failSub); render(); if (take) focusEl(byId("soraFailBox")); return; }
      try { st = out.st; buildResult(); render(); }
      catch (e) { st = null; resetResultView(); fail = { problems: [STR.failCalc], reqSig: my.reqSig }; setStatus(STR.failHead + " " + STR.failSub); safe(render); if (take) focusEl(byId("soraFailBox")); return; }   // תקלה בבניית התוצאה ← כשל סגור עם "נסו שוב", לא כרטיס תקוע
      if (take) focusEl(view.verdict);
    } catch (e) {
      if (run === my) { run = null; fail = { problems: [STR.failCalc], reqSig: my.reqSig }; setStatus(STR.failHead + " " + STR.failSub); safe(render); }
    }
  }
  function cancelRun(msg) {
    const r = run, back = inScanUI(); run = null;
    if (r) { r.aborted = true; if (r.ctl) safe(() => r.ctl.abort()); }
    note = msg; setStatus(note); render();
    if (back) focusEl(byId("soraGo"), QUIET);
  }
  // שינוי בבקשה / בנתונים אחרי שהתוצאה כבר חושבה: התוצאה (וההצהרה והאישור) נזרקות; נדרשת לחיצה חדשה. הכנה שבאוויר מאבדת את האסימון שלה (היא לא תוכל להוריד: same() נכשל) והנעילה משתחררת מיד
  function discard(msg) { st = null; flow = null; ask = false; doneKey = ""; closeModal(false); resetResultView(); note = msg; setStatus(msg); render(); }
  function sync() {
    if (!res) return;
    if (run) { if (reqSig() !== run.reqSig) cancelRun(STR.reqChanged); }
    else if (st) { if (sigNow() !== st.sig) discard(STR.reqChanged); }
    else if (fail && reqSig() !== fail.reqSig) { fail = null; resetResultView(); }
    if (modal && (!st || modal.st0 !== st || modal.key !== confKey() || staleNow())) { closeModal(true); setErr(STR.changed); }
    render();
  }

  /* ---------- חלון הצהרת האחריות (כשיש שינוי של המטיס) ---------- */
  const FOCUSABLE = n => { const out = []; (function w(x) { if (!x || !x.childNodes) return; for (const c of x.childNodes) { if (c.nodeType === 1) { if (/^(button|input|select|textarea|a)$/i.test(c.tagName) && !c.disabled && !c.hidden) out.push(c); w(c); } } })(n); return out; };
  function openModal() {
    if (modal) return;
    const d = declCfg(); if (!d) { setErr(say("noDecl")); return; }
    const m = viewModel().m; if (!m || !m.changes.length) return;
    const doc = DOC(), opener = doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : view.dl;
    const ok = h("input", { type: "checkbox", id: "soraDlgOk", autocomplete: "off", on: { change: () => { setDis(go, !ok.checked); } } });
    const go = h("button", { type: "button", class: "primary", id: "soraDlgGo", text: STR.dlgGo, disabled: true, on: { click: onAcceptDecl } });
    const cancel = h("button", { type: "button", id: "soraDlgCancel", text: STR.dlgCancel, on: { click: () => closeModal(true) } });
    const dlg = h("div", { class: "soraDlg", id: "soraDlg", role: "dialog", "aria-modal": "true", "aria-labelledby": "soraDlgT", "aria-describedby": "soraDlgD", tabindex: "-1" },
      h("h2", { id: "soraDlgT", text: STR.dlgTitle }), h("p", { id: "soraDlgD", class: "soraDlgTxt", text: d.text }),
      h("p", { class: "small", text: STR.dlgChanges }), h("ul", { class: "small soraDlgList" }, m.changes.map(c => h("li", {}, rich(c.he, view.names)))),
      h("label", { class: "declok" }, ok, h("b", { text: STR.dlgOk })), h("div", { class: "row" }, go, cancel));
    const back = h("div", { class: "soraDlgBack", id: "soraDlgBack" }, dlg);
    // המקלדת נתפסת ברמת המסמך (capture) כל עוד החלון פתוח — גם אחרי לחיצה על הרקע, כשהמיקוד נפל אל BODY: Escape סוגר, Tab לא בורח אל הדף שמאחור
    const keyH = e => {
      if (!modal || modal.dlg !== dlg) return;
      if (e.key === "Escape") { e.preventDefault(); closeModal(true); return; }
      if (e.key !== "Tab") return;
      const f = FOCUSABLE(dlg); if (!f.length) { e.preventDefault(); return; }
      const first = f[0], last = f[f.length - 1], cur = doc.activeElement;
      if (!cur || !dlg.contains(cur)) { e.preventDefault(); focusEl(e.shiftKey ? last : first); }
      else if (e.shiftKey && (cur === first || cur === dlg)) { e.preventDefault(); focusEl(last); }
      else if (!e.shiftKey && cur === last) { e.preventDefault(); focusEl(first); }
    };
    const pull = e => { if (modal && modal.dlg && e.target && !modal.dlg.contains(e.target)) focusEl(modal.dlg); };   // המיקוד לא בורח אל הדף שמאחור
    back.addEventListener("mousedown", e => { if (e.target === back) { e.preventDefault(); focusEl(dlg); } });          // לחיצה על הרקע לא מוציאה את המיקוד מהחלון
    doc.addEventListener("keydown", keyH, true); doc.addEventListener("focusin", pull);
    doc.body.appendChild(back);
    modal = { key: confKey(), st0: st, opener, back, dlg, ok, go, d, pull, keyH };   // d = הנוסח שהמטיס רואה: אותו נוסח נרשם במסמך (לא נקרא מחדש מההגדרות)
    focusEl(dlg);
  }
  function closeModal(restore) {
    const m = modal; if (!m) return; modal = null;
    safe(() => DOC().removeEventListener("focusin", m.pull)); safe(() => DOC().removeEventListener("keydown", m.keyH, true));
    safe(() => m.back.parentNode && m.back.parentNode.removeChild(m.back));
    if (restore) focusEl(m.opener && m.opener.isConnected !== false && !m.opener.disabled ? m.opener : view.dl, QUIET);
  }
  function onAcceptDecl() {
    const m = modal; if (!m || isBusy()) return;
    if (!m.ok.checked) return;
    const cur = declCfg();   // הנוסח שאושר = הנוסח שהוצג; אם ההגדרות שונו בינתיים — נכשלים סגור
    if (!cur || cur.v !== m.d.v || cur.text !== m.d.text) { closeModal(true); setErr(STR.declChanged); return; }
    if (!st || m.st0 !== st || m.key !== confKey() || staleNow()) { closeModal(true); setErr(STR.changed); return; }
    const decl = { v: m.d.v, at: safe(() => tune.now().toISOString(), new Date().toISOString()), text: m.d.text };
    closeModal(true);
    st.decl = { decl, key: confKey() };
    proceed(decl);
  }

  /* ---------- בנייה, גיבוי והורדה ---------- */
  // טוקן הגיבוי: משתנה בכל שינוי בתוכן המסמך (חתימת הקלט, הבחירות, מצב ההצהרה והמידע מהבקשה); לא תלוי בזמן הבנייה (ה-Word אינו דטרמיניסטי)
  const backupToken = (decl, info) => "s." + sigNow() + "." + h32(pilotJson()) + "." + (decl ? decl.v + "-" + h32(JSON.stringify(decl)) : "0") + "." + h32(JSON.stringify(info || {}));
  // הקובץ האחרון שנבנה: אותו מסמך (אותו מודל, בהשוואה מלאה) = אותם בייטים בדיוק, גם אם נבנה פעמיים. חותמת הזמן שבתוך קובץ ה-Word הייתה מבדילה ביניהם בבייטים, אף שהתוכן זהה; כך הקובץ בתיקיית הבקשה, במייל, ב-ZIP, בגיבוי ובהורדה הוא עותק אחד זהה. המודל נבנה ונבדק בכל פעם (חסימה, הצהרה חסרה), רק בניית ה-Word נחסכת
  let built = null;
  async function buildFile(decl) {
    const info = Object.assign({}, H.info()), base = H.base(), name = base + " — נוהל סיכונים SORA 2.5.docx", token = backupToken(decl, info);
    const m = S.buildModel(res, { system: st.system, pilot: st.pilot, auto: st.auto, declaration: decl || null }, cfg, info);
    if (m.blocked || !m.feasible || m.needsDeclaration) throw new Error("not allowed");
    const dm = S.docModel(m), creator = info.org || "", key = JSON.stringify([dm, creator]);
    if (built && built.key === key) return { bytes: built.bytes, name, token };
    const bytes = await G().ReqDocx.buildSora(dm, { creator });
    built = { key, bytes };
    return { bytes, name, token };
  }
  // ההקשר שהבנייה והורדה צריכות לשמור: אותה תוצאה, אותה בקשה (res + H.rev + המידע מהטופס), אותו מפתח אישור (חתימה + בחירות), הצהרה תקפה כשיש שינויים
  const stamp = decl => ({ st, res, key: confKey(), rev: revNow(), decl: decl || null });
  function same(a) {
    if (!st || st !== a.st || res !== a.res || revNow() !== a.rev || confKey() !== a.key || staleNow()) return false;
    return a.decl ? declValid() && st.decl.decl === a.decl : confirmedPlain();
  }
  // hook שלא חוזר (גיבוי / הורדה / בניית Word): אחרי tune.watchdogMs מוותרים עליו (נכשל סגור) ומשחררים את הנעילה. הטיימר מתבטל כשההבטחה נסגרת
  function guard(p) {
    return new Promise((resolve, reject) => {
      let t = null, over = false; const end = f => v => { if (over) return; over = true; clearTimeout(t); f(v); };
      t = setTimeout(end(() => reject(Object.assign(new Error("timeout"), { timeout: true }))), tune.watchdogMs); if (t && t.unref) t.unref();
      Promise.resolve(p).then(end(resolve), end(reject));
    });
  }
  async function proceed(decl) {
    if (isBusy() || !st) return;
    const a = stamp(decl), my = flow = { id: ++flowSeq, phase: "prep" }, d0 = DOC(), keepFocus = !!(d0 && view.dl && d0.activeElement === view.dl);
    setErr(""); doneKey = ""; setStatus(STR.preparing); render();
    const fin = msg => { if (flow !== my) return; setErr(msg); setStatus(""); };   // הכנה שנזרקה (שינוי בבקשה / reset) לא כותבת הודעות על כרטיס אחר או נקי
    const phase = p => { if (flow === my) { my.phase = p; setStatus(p === "backup" ? say("backingUp") : STR.downloading); render(); } };
    try {
      const f = await guard(buildFile(decl));
      if (!same(a)) { fin(STR.changed); return; }
      if (H.backup) {
        phase("backup");
        const g = await guard(H.backup([{ name: f.name, mime: DOCX_MIME, bytes: f.bytes }], f.token));
        if (!g || g.ok !== true) { fin(g && typeof g.message === "string" && g.message ? g.message : say("backupFail")); return; }   // כשל גיבוי ← אין הורדה (ההודעה מ-ui.js כבר ניטרלית למטיס רגיל; ברירת המחדל כאן — לפי הקהל)
        if (!same(a)) { fin(STR.changed); return; }
      }
      phase("download");
      const r = await guard(H.download(f.name, DOCX_MIME, new Blob([f.bytes], { type: DOCX_MIME })));
      if (r === false) fin(STR.dlFail); else if (flow === my) { setErr(""); doneKey = confKey(); setStatus(STR.done); }
    } catch (e) { fin(e && e.timeout ? (my.phase === "backup" ? say("backupTimeout") : my.phase === "download" ? STR.dlTimeout : STR.fail) : STR.fail); }
    finally {
      if (flow === my) {
        flow = null; try { render(); } catch (e) { /* הכרטיס אופס בזמן ההכנה */ }
        const d = DOC(), a2 = d && d.activeElement; if (keepFocus && view.dl && !view.dl.disabled && (!a2 || a2 === d.body)) focusEl(view.dl, QUIET);   // רק אם המטיס היה על הכפתור ולא עבר למקום אחר; בלי לגלול את הדף
      }
    }
  }
  async function onBuild() {
    if (modal || isBusy() || !st || !authed()) return;
    setErr("");
    const g = gate(); if (g) { setErr(g); return; }
    const m = viewModel().m;
    if (m.changes.length) { openModal(); return; }              // יש שינויים: הצהרת אחריות (חלון) לפני ההכנה
    if (!confirmedPlain()) { setErr(STR.needOk); return; }       // אין שינויים: תיבת האישור הבודדת
    await proceed(null);
  }
  // האם הנוהל נכלל עכשיו בחבילת הבקשה (דרייב / מייל / ZIP / טיוטה): הסימון דולק, התוצאה תקפה, והאישור (או ההצהרה, כשיש שינויים של המטיס) בתוקף. מחזיר {decl} (decl = null כשאין שינויים) או null.
  // סינכרוני וללא תופעות לוואי; אותם תנאים בדיוק של zipFile, מלבד ההתחברות (ui.js בודק אותה בעצמו)
  function included() {
    if (!enabled() || !st || !res || !st.incZip || gate()) return null;
    const m = viewModel().m, decl = m.changes.length ? (declValid() ? st.decl.decl : null) : null;
    if (m.changes.length ? !decl : !confirmedPlain()) return null;
    return { decl };
  }
  // אסימון החבילה: "" = הנוהל לא בחבילה; אחרת אסימון התוכן (אותו backupToken של הקובץ עצמו) — משתנה בכל שינוי בתוכן המסמך (חתימת הקלט, הבחירות, מצב ההצהרה והמידע מהבקשה), וגם כשהסימון, האישור או התוצאה משתנים (ריק ↔ אסימון).
  // ui.js משווה אותו לאסימון שנשמר עם הקבצים בדרייב: שינוי בכרטיס שאינו שינוי בבקשה (אישור, הסרת הסימון) אינו מקדם את H.rev, ולכן זו הדרך היחידה לדעת שהקובץ בדרייב אינו עדכני
  function pkgToken() {
    try { const inc = included(); return inc ? backupToken(inc.decl, H.info()) : ""; } catch (e) { return ""; }
  }
  // הדיווח ל-ui.js (H.pkg) בכל שינוי באסימון: נקרא בסוף כל ציור של הכרטיס / איפוס — כל נתיב שמשנה אישור, סימון, ערך או מצב ההצהרה עובר שם. כפילות (אותו אסימון) אינה מדווחת; כשל ב-hook נבלע
  let lastPkg = "";
  function pkgNotify() {
    let t = ""; try { t = pkgToken(); } catch (e) { t = ""; }
    if (t === lastPkg) return;
    lastPkg = t;
    try { if (H && typeof H.pkg === "function") H.pkg(t); } catch (e) { /* תוספת */ }
  }
  // לחבילת הבקשה (ZIP, דרייב, טיוטה): אותו קובץ ואותו טוקן כמו בהורדה; כשל — null (ה-ZIP לא נעצר; הסיבה מוצגת בכרטיס)
  async function zipFile() {
    try {
      if (!authed()) return null;
      const inc = included(); if (!inc) return null;
      const a = stamp(inc.decl), f = await buildFile(inc.decl);
      if (!same(a)) return null;
      return { name: f.name, mime: DOCX_MIME, b64: bytesToB64(f.bytes), token: f.token };
    } catch (e) { return null; }
  }

  /* ---------- API ---------- */
  function hook(hk) { H = hk; }
  function mount(c) {
    if (mounted || byId("soraBox")) return false;   // הרכבה כפולה: אינה מחליפה את ההגדרות שכבר בשימוש
    cfg = c; if (!enabled()) return false;
    const anchor = byId("actions"); if (!anchor || !anchor.parentNode) return false;
    ensureCss(); anchor.parentNode.insertBefore(buildShell(), anchor);
    mounted = true; return true;
  }
  function update(r) {
    if (!mounted || !enabled()) return;
    try {
      if (!byId("soraBox")) return;
      if (!r || !r.inp) { reset(); return; }
      res = r; sync();
    } catch (e) { reset(); }
  }
  // רענון (ui.js קורא בכל refreshGate, גם בהקלדה): בלי ציור מחדש, בלי כתיבה ל-DOM כשלא השתנה דבר; שינוי אמיתי ← ביטול / השלכה
  function refresh() { try { if (mounted && enabled() && res) sync(); } catch (e) { reset(); } }
  function reset() {
    if (run) { run.aborted = true; if (run.ctl) safe(() => run.ctl.abort()); }
    run = null; st = null; fail = null; res = null; flow = null; ask = false; note = ""; doneKey = ""; built = null; closeModal(false); resetResultView();
    const box = byId("soraBox");
    if (box) {
      box.hidden = true; setText(byId("soraStatus"), ""); setText(byId("soraProgTxt"), ""); setText(byId("soraNote"), ""); setHidden(byId("soraNote"), true); setHidden(byId("soraAsk"), true);
      setHidden(byId("soraProg"), true); setHidden(byId("soraFail"), true); setHidden(byId("soraRes"), true); const go = byId("soraGo"); setDis(go, false); setText(go, STR.go);
    }
    pkgNotify();
  }
  const peek = () => ({ mounted, hasRes: !!res, scanning: !!run, failed: !!(fail && !run && !st), ready: !!st, busy: isBusy(), modal: !!modal, confirmed: !!st && (confirmedPlain() || declValid()), rows: view.rows.length });
  peek.refs = () => Object.keys(view).filter(k => view[k] && typeof view[k] === "object" && view[k].nodeType === 1).length + view.rows.length + view.names.length;   // כמה הפניות לצמתי DOM / שמות של התוצאה נשמרות (אחרי reset: 0)
  return { hook, mount, update, refresh, reset, zipFile, pkgToken, exceptionRows, E, STR, tune, peek };
});
