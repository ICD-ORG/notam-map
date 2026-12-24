/* © 2026 הארגון הישראלי לרחפנים (ICD) — כל הזכויות שמורות · © 2026 Israel Drone Organization (ICD) — All rights reserved · LICENSE */
/* ReqAdvisory — הודעות ותזכורות לידיעת המבקש בבדיקה הרגילה (אינן חוסמות; אינן משנות S.ready). UMD כמו core.js: בדפדפן וב-Node, בלי DOM, בלי רשת, בלי שעון, בלי מצב גלובלי.
   שני סוגים: (א) מרחב אווירי מבוקר (ReqAirspace.check מול data/airspace.json), (ב) גובה וקשר עין (תקרות התקנות ופמ״ת ב-09 סעיפים 7(ה) ו-7(ח)).
   כללי ברזל: (1) ציטוט משפטי רק כלשונו מהמקור המאומת (rules.json של המחקר, מועתק כאן ללא שינוי; ראו Q), או מהקובץ שבדף הבדיקות (opts.rules09, פמ״ת ב-09 מאומת מול הדפים) — אחרת הפניה בלבד (מסמך, סעיף, עדכון), לעולם לא נוסח שהומצא או הסקה;
   (2) המערכת אינה שואלת את המטיס דבר ואינה מכריעה: ההודעות הן תזכורות, לא פסק דין (קטגוריית המטיס — כטב״ם קטן 100 מ׳ / טיסן פנאי 50 מ׳ — אינה ידועה, ולכן מוצגות שתי התקרות);
   (3) נכשל בטוח: compute אינו זורק לעולם; כשל בבדיקת המרחב האווירי = הודעת info ״לא בוצעה״ / ״לא הכריעה״ (לא שתיקה); (4) כל המחרוזות בפלט הן טקסט רגיל — המציגים חייבים esc (html/reportRows עושים זאת);
   (5) ״הסיבה״ להודעת מרחב אווירי נגזרת מהשדות המובנים של ReqAirspace (ctr / atz / tma / nearMargin / proxy / covered / gaps), לעולם לא מ-reasons[0] (שהוא תמיד שורת ה-TMZ / Mode-S);
   (6) ההודעות על אותו מרחב אינן סותרות זו את זו (סיבוב 3): כשיש חפיפה עם מרחב מבוקר (air-controlled — CTR / ATZ / TMA על הקרקע, או air-amsl — חפיפה אופקית ברצפה AMSL) הודעת air-near היא רשימה ניטרלית (״גם בסמוך לאזור … נמצא: …״) — בלי ״אינו חופף״ ובלי ״אין בכך קביעה שנדרש אישור״ — ופריט שכבר מופיע כפגיעה (אותו id או אותו שם, למשל חצאי CTR אילת-רמון) לא מופיע שוב כקרבה;
        רק כשאין חפיפה כלל נשארת הנוסחה ״האזור אינו חופף למרחב מבוקר, אך נמצא במרווח הבטיחות״ — ובה, מחוץ לקשר עין (או כשקשר העין לא ידוע), אותו ניסוח של תקנה 34 + ״בנוסח 7(ד) (המתייחס להטסה בקשר עין)״ כמו ב-air-controlled;
        המשפט על 7(ג)–(ד) בהודעת 7(ה) (airLine, D73) מתאר את שני הסעיפים כלשונם: 7(ג) קובע שגם תחום אווירי של אזור מסוכן, אסור או מוגבל (לא רק CTR / ATZ) יחשבו כסגירה אווירית, ו-7(ד) עוסק בהטסה בקשר עין בתחום CTR / ATZ; בבסיס שניהם (ציטוט כלשונו כשיש rules09, ובדף הבדיקות הפניה לשורת הכלל);
   (7) לעולם לא ״..״ (ולא ״!.״ ״?.״): כל משפט שנבנה ממחרוזת דינמית (שם מרחב, מקור, הודעת כשל, פער) עובר ב-sent() / para() — נגמר בסימן סיום אחד בלבד; (8) התאמת מספר בעברית לכל ספירה (0, 1, 2, 3 ומעלה) בשורת הפתיחה, בפאנל ובהודעות (TEXT.tally / TEXT.count).

   ===== API =====
   enabled(cfg)                         true אלא אם cfg.features.advisories === false (מפתח חסר = פעיל)
   compute(res, airspaceData, cfg, opts) => [{id, kind:"airspace"|"height", level:"info"|"notice", title, text, short, basis:[{doc, short, section, edition, quote?, rule?}], ack: undefined, pageOnly?: true}]
        text = הנוסח המלא (כלשונו, עם כל ההסתייגויות) — דף הבדיקות וה-Word (הרשומה) וה״פירוט״ בפאנל. short = נוסח קצר ופשוט (1–2 משפטים) שמוצג בפאנל: ניסוח מחדש נאמן של text, לעולם לא חזק ממנו (בלי ״פטור״ / ״אין צורך״ / ״לא נדרש״ שאינם ב-text; כל ״אינה מכריעה״ נשארת); בלעדיו short = text
        res = תוצאת C.analyze; airspaceData = data/airspace.json (או null — אז הודעת info ״לא בוצעה״); cfg = config.json.
        opts (כולם אופציונליים): airCheck (תוצאת ReqAirspace.check שכבר חושבה — מדלג על הבדיקה), airspace (מודול תואם ReqAirspace; ברירת מחדל: ReqAirspace הטעון),
                                 rules09 (data.zones.rules09.rules — הנוסח המאומת של סעיפים 7(ג), 7(ד), 7(ה), 7(ח), 4(א); כשחסר: 7(ה) ו-7(ח) מצוטטים מ-rules.json, והאחרים בהפניה בלבד),
                                 nowMs (בלעדיו אין בדיקת התיישנות), terrainMaxFt, airfieldScanM (ברירת מחדל cfg.thresholds.airfield_scan_m)
        דגל כבוי => []. ה-ack אינו חלק מהפריט: מועבר בנפרד ({id:true}).
   html(list, ack, esc, o)              => HTML בטוח לפאנל שבמסך ("" כשאין הודעה הניתנת לאישור). לכל הודעה: כותרת ← הנוסח הקצר (item.short) ← ״פירוט״ (details סגור: הנוסח המלא + המקורות; כש-short = text רק ״מקורות״) ← תיבת הסימון ״ראיתי / קיבלתי אישור״ עם data-adv="<id>" (אחרי הטקסט; בלי מטפלי אירועים בשורה — האזנה אצל ui.js), הטקסט עובר esc.
                                        שם נגיש ייחודי לכל תיבה: aria-labelledby = [id של הטקסט הגלוי ״ראיתי / קיבלתי אישור״] + [id של כותרת ההודעה] (״ראיתי / קיבלתי אישור מרחב אווירי מבוקר״). המזהים [A-Za-z0-9_-] בלבד, ייחודיים בפאנל, דטרמיניסטיים,
                                        ושתי רשימות שונות באותו מסמך לא חולקות מזהה (קידומת = טביעת אצבע של התוכן); o.idPrefix (אופציונלי, [A-Za-z0-9_-]{1,40}) — כשצריך אותה רשימה פעמיים באותו מסמך
   summary(list, ack, cfg)              => {total, acked:[ids], unacked:[ids], text}  — text = משפט האחריות הקצר כשיש הודעה שלא אושרה, אחרת "" (לשלב אישור הסקירה)
   reportRows(list, ack, cfg, esc, ctx) => שורות [בדיקה, מקור, תוצאה(HTML)] לטבלת דף הבדיקות (output.js docxModel מוסיף אותן בסוף; מסך ו-Word מציגים את אותו מודל)
        ctx (אופציונלי) = {pageRows: {"7ה": {title, text}, …}} — כללי ב-09 שכבר מופיעים כלשונם בשורה אחרת בדף; ציטוט זהה לנוסח שם מוחלף בהפניה לשורה (מקור אחד בדף)
   pruneAck(list, ack)                  => {id:true} רק להודעות שברשימה;  carryAck(prev, next, ack) => אישורים רק להודעות שהטקסט שלהן לא השתנה (כל שינוי בבקשה שמשנה את ההודעה דורש סימון מחדש)
   sanitize(list) / signature(list)     => רשימה מנורמלת (מזהה תקין, אורכים חתוכים, בלי תווי בקרה) / טביעת אצבע קצרה של התוכן
   sentence(cfg) / TEXT / CSS / VERSION */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(n => { try { return require("./" + n + ".js"); } catch (e) { return null; } });
  else root.ReqAdvisory = factory(n => (n === "airspace" ? root.ReqAirspace : null) || null);
})(typeof self !== "undefined" ? self : this, function (lazy) {
  "use strict";
  const VERSION = 2;
  const LIMITS = Object.freeze({ items: 20, basis: 6, id: 40, title: 160, text: 1400, brief: 600, doc: 200, short: 60, section: 120, edition: 120, quote: 1500, names: 3, rule: 12 });

  /* ---------- נוסח קבוע ---------- */
  // משפט האחריות: זהה למשפט שבסעיף 6 של המפרט (ושל config.json → sora.override_declaration); ניתן לעריכה ב-config.json → advisories.sentence (נוסח משפטי — באישור עורך דין לפני עלייה לאוויר)
  const TEXT_CHECKBOX = "ראיתי / קיבלתי אישור";
  const TEXT = Object.freeze({
    section: "הודעות ותזכורות לידיעת המבקש",
    intro: "תזכורות לידיעה בלבד: אינן חוסמות ואינן חלק מהטופס הרשמי. סימון ״ראיתי / קיבלתי אישור״ אופציונלי; הודעה שלא סומנה נרשמת כאחריותו המלאה של המבקש.",
    checkbox: TEXT_CHECKBOX,
    acked: "המבקש סימן: " + TEXT_CHECKBOX,   // הנוסח הרשום בדף הבדיקות וב-Word (היה ״סומן אישור״ — נקרא כ״התקבל אישור״; כאן נרשם מה שהמבקש סימן בפועל)
    detail: "פירוט",   // כותרת ה-details בכל הודעה בפאנל: הנוסח המלא + המקורות (הטקסט הגלוי הוא הנוסח הקצר, item.short)
    respLead: "אם לא תסמנו, ייכתב בבקשה:",   // שורת הפתיחה למשפט האחריות בפאנל (ב-Word: sentenceLead) — אותה משמעות; המשפט עצמו (sentence) ללא שינוי
    unacked: "לא אושר על ידי המבקש — באחריותו המלאה",
    infoOnly: "לידיעה בלבד",
    tagNotice: "הודעה",
    tagInfo: "לידיעה",
    sources: "מקורות",
    editions: "מהדורות",
    quoteAbove: "הציטוט מופיע למעלה",
    pageRef: t => "הנוסח המלא בשורה ״" + t + "״ למעלה",
    sentenceLead: "נוסח משפט האחריות להודעות שלא סומנו:",
    sentence: "אני מאשר/ת את התקנון ואת ביצוע הטיסה באחריותי המלאה. כל המידע בהתאם לתקנות הטיס; בכל טעות — תקנות הטיס גוברות על כל החלטה של המערכת.",
    failed: "לא ניתן היה להפיק את ההודעות והתזכורות לבקשה זו.",
    count: (n, k) => (n === 1 ? (k ? "ההודעה היחידה סומנה" : "ההודעה היחידה לא סומנה") : k + " מתוך " + n + " הודעות סומנו"),   // התאמת מספר: הודעה אחת — לשון יחיד
    footUnacked: "הודעות שלא סומנו הן באחריותו המלאה של המבקש.",
    // התאמת מספר לכל ספירה (0 / 1 / 2 / 3 / 11): שם העצם (״הודעה אחת״ / ״שתי הודעות״ / ״11 הודעות״) והפועל (״סומנה״ / ״סומנו״) — לא ״3 סומן אישור״
    tally: (n, a, u, i) => {
      const cnt = (k, sg, pl) => (k === 1 ? "הודעה אחת " + sg : k === 2 ? "שתי הודעות " + pl : k + " הודעות " + pl);
      const inN = k => (k === 1 ? "בהודעה אחת" : k === 2 ? "בשתי הודעות" : "ב-" + k + " הודעות");   // ״המבקש סימן ״ראיתי / קיבלתי אישור״ בהודעה אחת / בשתי הודעות / ב-3 הודעות״
      if (!n) return "אין הודעות ותזכורות";
      return (n === 1 ? "הודעה או תזכורת אחת" : n === 2 ? "שתי הודעות ותזכורות" : n + " הודעות ותזכורות") + ": " + (a ? "המבקש סימן ״" + TEXT_CHECKBOX + "״ " + inN(a) : "המבקש לא סימן אף הודעה") + " · " +
        (u ? cnt(u, "לא אושרה על ידי המבקש", "לא אושרו על ידי המבקש") : "אין הודעה שלא אושרה על ידי המבקש") + (i ? " · " + cnt(i, "לידיעה בלבד", "לידיעה בלבד") : "");
    }
  });
  // CSS לפאנל (ui.js מזריק פעם אחת; משתמש במשתני העיצוב הקיימים עם ברירת מחדל)
  const CSS = ".adv-panel{border:1px solid var(--line,#c9d1dc);border-radius:10px;padding:10px 12px;margin:10px 0;background:var(--card,#fff)}.adv-panel h3{margin:0 0 4px;font-size:15px}" +
    ".adv-list{list-style:none;margin:8px 0 0;padding:0}.adv-item{border-top:1px solid var(--line,#e3e8ef);padding:8px 0}.adv-item:first-child{border-top:0}" +
    ".adv-notice{border-inline-start:4px solid #d9822b;padding-inline-start:8px}.adv-info{border-inline-start:4px solid #6b8cc7;padding-inline-start:8px}" +
    ".adv-ck{display:flex;gap:8px;align-items:center;font-size:13px;margin-top:6px}.adv-title{font-size:14px;margin-bottom:2px}.adv-tag{font-size:11px;color:var(--muted,#667);margin-inline-end:4px}" +
    ".adv-text{font-size:13px;line-height:1.6}.adv-src{font-size:12px;margin-top:4px;color:var(--muted,#667)}.adv-full{font-size:12.5px;line-height:1.6;margin:2px 0 6px;overflow-wrap:anywhere}.adv-srch{font-weight:bold;margin:4px 0 2px}.adv-q{margin:2px 0 6px;overflow-wrap:anywhere}.adv-foot{font-size:12px;color:var(--muted,#667);margin:8px 0 0}";

  /* ---------- ציטוטים מילוליים (rules.json של המחקר; לא נוגעים בהם) ---------- */
  const Q = Object.freeze({
    R01: "גובה הטיסה של הכטב\"ם הקטן אינו עולה על 100 מטרים מעל פני השטח, אלא אם כן נקבע בפמ\"ת כי גובה הטיסה המרבי לגבי המקום שבו מתקיימת הטיסה הוא 60 מטרים, שאז לא יטיס אדם כטב\"ם קטן בגובה מעל פני השטח העולה על 60 מטרים; קביעה כאמור בפמ\"ת ושינויה טעונים את הסכמת מי שמפקד חיל האוויר הסמיכו לכך;",
    R04: "לא יטיס אדם כטב\"ם קטן אלא אם כן, במשך כל הטיסה, המטיס-המפקד והמטיס, או, כאשר מערכת הכטב\"ם הקטן מופעלת בסיוע תצפיתן - התצפיתן, מקיימים קשר עין ישיר עם הכטב\"ם הקטן.",
    R06_2: "(2) גובה הטיסה של הטיסן לא עולה על 50 מטרים מעל פני השטח, אלא אם כן נקבע אחרת בפמ\"ת לגבי המרחב האווירי שבו הוא מבקש להפעיל את הטיסן כאמור;",
    R12_a1: "לא יטיס אדם כטב\"ם קטן באחד מאלה: (1) באזור פיקוח, באזור פיקוח שדה או באזור שדה;",
    R12_b1: "(1) הטסת הכטב\"ם הקטן אושרה מראש בידי יחידת הנת\"א המתאימה או בידי מי שנקבע לכך בפמ\"ת",
    R14: "הפעלת כטב\"ם או טיסן בקשר עין אפשרית גם ללא סגירה אווירית והגשת תוכנית טיסה, ובלבד שהפעלת הכטב\"ם או טיסן מתבצעת: (1) בגובה שאינו עולה על 100 מטר מעל פני הקרקע; (2) באזורים שאינם אזורים אסורים/מוגבלים/מסוכנים אלא אם קיבל אישור מאחראי האזור האמור, כפי שנקבעו בפמ\"ת או בספר עזר מבצעי של מחזיק הרישיון; (3) במרחק הגדול מ-500 רגל מבסיס ענן; (4) בתנאי הראות אופקית העולים על שלושה קילומטרים; (5) מחוץ לתשתית תעופתית (נתיבים).",
    R15: "הטסת כטב\"ם מחוץ לקשר עין שלא באזורי כטב\"ם המוגדרים בפמ\"ת, וכן באזורים שמחוץ ל ATZ/CTR ובהטסת כטב\"ם בקשר עין כאשר ההטסה מעל גובה 330 רגל 100/מטר מעפ\"ש - מחייבת הגשת בקשה לסגירה אווירית למשרד נוטאם, 5 ימי עבודה מראש, כמוגדר בפרק א-11.",
    R19_trig: "פעילות כטב\"מ ומיני כטב\"מ מחוץ לאזורי טיסה מוגדרים"
  });
  const SRC = Object.freeze({
    KT11408: { doc: "ק״ת 11408 — תקנות הטיס (הפעלת מערכת כטב״ם קטן), התשפ״ד-2024", short: "ק״ת 11408", edition: "11.8.2024" },
    KT11409: { doc: "ק״ת 11409 — תקנות הטיס (הפעלת טיסן), התשפ״ד-2024", short: "ק״ת 11409", edition: "11.8.2024" },
    B09: { doc: "פמ״ת פנים ארצי ב-09 — טיסות כלי טיס בלתי מאוישים (כטב״ם)", short: "פמ״ת ב-09", edition: "עדכון 1/26 (בתוקף 06.08.2026)" },
    A11: { doc: "פמ״ת פנים ארצי א-11 — תוכנית טיסה ואישורה", short: "פמ״ת א-11", edition: "עדכון 2/26 (בתוקף 26.11.2026)" }
  });
  // הפניה לפסקה בפמ״ת א-11 (טריגרים לבקשה למשרד נוטאם): באותה צורה שבה היא מופיעה בהערת ההגשה שבדף הבדיקות (output.js submissionHtml: ״א-11 סעיף 3.ד.4״, ״6.ב״) — סימון הפסקאות של פרק א-11 עצמו (״3.״ / ״ד.״)
  const A11_PARA = "3.ד.4";
  const basis = (src, section, quote) => { const b = { doc: src.doc, short: src.short, section, edition: src.edition }; if (quote) b.quote = quote; return b; };

  /* ---------- כלים ---------- */
  const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const BAD = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;   // בקרה וכיווניות (RLO וכד׳) — לא נכנסים לשום פלט
  const clean = (s, n) => { const t = String(s == null ? "" : s).replace(BAD, " ").replace(/\s+/g, " ").trim(); return n && t.length > n ? t.slice(0, n - 1) + "…" : t; };
  const fmtInt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fmtDist = m => (m < 1000 ? fmtInt(m) + " מ׳" : (Math.round(m / 100) / 10).toFixed(1) + " ק״מ");
  const fmtH = h => String(+Number(h).toFixed(3));   // עד 3 ספרות: 100.004 לא יוצג כ-"100" כשהוא מעל התקרה
  const enabled = cfg => !(cfg && cfg.features && cfg.features.advisories === false);
  const sentence = cfg => { const s = cfg && isObj(cfg.advisories) && typeof cfg.advisories.sentence === "string" ? clean(cfg.advisories.sentence, 400) : ""; return s || TEXT.sentence; };
  // short: הנוסח הקצר שמוצג בפאנל (1–2 משפטים פשוטים; ניסוח מחדש נאמן של text — לעולם לא חזק ממנו); בלעדיו — text עצמו. text נשאר הנוסח המלא (דף הבדיקות / Word / ״פירוט״)
  const mk = (id, kind, level, title, text, bs, extra, short) => Object.assign({ id, kind, level, title, text, short: short == null ? text : short, basis: bs || [], ack: undefined }, extra || {});
  const nameList = (names, cap) => { const u = names.filter((n, i) => n && names.indexOf(n) === i), shown = u.slice(0, cap || LIMITS.names); return shown.join(", ") + (u.length > shown.length ? " ועוד " + (u.length - shown.length) : ""); };
  const sent = s => { const t = clean(s); return t && !/[.!?:;]$/.test(t) ? t + "." : t; };   // משפט שמסתיים בסימן סיום אחד בלבד (בלי ״..״ גם כששם / מקור / הודעה מהנתונים מסתיימים בנקודה / ״!״ / ״?״)
  const para = (...ps) => ps.map(sent).filter(Boolean).join(" ");   // משפטים מחוברים: כל מקום שבו מחרוזת דינמית (שם, מקור, סיבה) נגמרת ומתווספת אחריה נקודה עובר כאן או ב-sent
  const lam = s => (/^[A-Za-z0-9]/.test(s) ? "ל-" : "ל") + s;   // קידומת ״ל״ לפני שם: מקף רק לפני אסימון לטיני / ספרה (״ל-LLP01״), אחרת צמוד (״לאזור״)
  const daysAgo = s => { const n = parseInt(String(s).replace(/,/g, ""), 10); return n === 1 ? "לפני יום אחד" : n === 2 ? "לפני יומיים" : "לפני " + s + " ימים"; };   // התאמת מספר (״1 ימים״ אינו תקין)
  const arr = v => (Array.isArray(v) ? v.filter(isObj) : []);
  const num = v => (typeof v === "number" || (typeof v === "string" && v.trim() !== "")) && isFinite(+v);
  const pos = (v, d) => (isFinite(+v) && +v > 0 ? +v : d);   // מספר חיובי, אחרת ברירת מחדל (מרווחים לא תקינים — שלילי / אפס / מחרוזת — לא מוצגים כמות שהם)

  // הנוסח המאומת של כללי ב-09 מהקובץ שבדף הבדיקות (opts.rules09); כלל חסר => ללא ציטוט (או ציטוט rules.json כשיש fallback)
  const ruleLookup = opts => { const rs = Array.isArray(opts.rules09) ? opts.rules09 : []; return id => { const r = rs.find(x => isObj(x) && x.id === id); return r && typeof r.text === "string" && clean(r.text) ? r : null; }; };
  function ruleBasis(rule, src, section, id, fallback) {
    const r = rule(id), q = r ? clean(r.text, LIMITS.quote) : "", b = basis(src, section, q || fallback || undefined);
    if (q) {
      b.rule = id;
      const m = /עדכון\s+(\d{1,2}\/\d{2})/.exec(typeof r.ref === "string" ? r.ref : "");   // העדכון של העמוד עצמו (למשל 4(א) בעמוד מעדכון 1/25)
      if (m && src.edition.indexOf(m[1]) < 0) b.edition = "עדכון " + m[1];
    }
    return b;
  }

  /* ---------- מרחב אווירי מבוקר ---------- */
  // הקלט ל-ReqAirspace.check מתוצאת C.analyze (כמו ב-API-airspace.md §1.1): עיגול (lat, lon, R) או נתיב (pts, halfWidth = res.R)
  // פוליגון: קו מילוי (זיגזג כל 200 מ׳ על פני תיבת הפוליגון) — כך שבדיקות "מרחק מקו" מכסות גם את פנים השטח (כמו C.queryLine בליבה)
  const polyHatch = a => { const la = a.pts.map(q => q[0]), lo = a.pts.map(q => q[1]), a0 = Math.min.apply(null, la), a1 = Math.max.apply(null, la), o0 = Math.min.apply(null, lo), o1 = Math.max.apply(null, lo), n = Math.max(1, Math.ceil(((a1 - a0) * 111000) / 200)), out = []; for (let k = 0; k <= n; k++) { const x = a0 + ((a1 - a0) * k) / n; if (k % 2) out.push([x, o1], [x, o0]); else out.push([x, o0], [x, o1]); } return out; };
  function airInput(res) {
    const inp = res.inp, ar = res.area && res.area.pts ? res.area : inp && inp.area && inp.area.pts ? inp.area : null, rt = ar && ar.kind === "route" ? ar : null, pg = ar && ar.kind === "poly" ? ar : null;
    const R = res.R > 0 ? res.R : ar ? ar.halfWidth : inp.radius;
    if (pg) return { area: { kind: "route", pts: polyHatch(pg), halfWidth: R + 100 }, heightM: inp.heightM, airfields: res.airfields };   // פוליגון: בדיקת המרחב המבוקר על קו המילוי ברוחב R+100 (שמרני: מכסה את כל השטח, כולל קטעים שנמחקו)
    return { area: rt ? { kind: "route", pts: rt.pts, halfWidth: R } : { kind: "circle", lat: inp.lat, lon: inp.lon, R }, heightM: inp.heightM, airfields: res.airfields };
  }
  // מי שמאשר לפי 7(ד): כלשון הסעיף בקובץ הפמ״ת המאומת (data/pmt-b09-rules.json, כלל 7ד; גרשיים טיפוגרפיים) — כל שלושת הגורמים, בלי קיצור
  const APPROVERS_7D = "מנהל יחידת הנת״א בשדה התעופה, או מנח״ט תעבורה אווירית רש״ת, או ממפעיל המנחת";
  // מחוץ לקשר עין (או vlos לא ידוע): האישור אינו מיוחס ל-7(ד) לבדו — תקנה 34 (הציטוטים ב-airBasis) ונוסח 7(ד) (שמתייחס להטסה בקשר עין) כל אחד בנפרד. אותו ניסוח ב-air-controlled וב-air-near (zone: ״כזה״ / ״CTR / ATZ״)
  const REG34 = zone => "לפי תקנה 34 לתקנות הכטב״ם הקטן הטסה בתחום " + zone + " טעונה אישור מראש של יחידת הנת״א המתאימה או של מי שנקבע לכך בפמ״ת";
  const D7_BVLOS = "בנוסח פמ״ת ב-09 סעיף 7(ד) (המתייחס להטסה בקשר עין) האישור הוא מאת " + APPROVERS_7D + ".";
  // מה אומרים 7(ג) ו-7(ד) — לפי הנוסח המאומת (data/pmt-b09-rules.json, כללים 7ג ו-7ד; הקטעים ״אזור מסוכן, אסור, או מוגבל״ / ״יחשבו כסגירה אווירית״ / ״בקשר עין״ כלשונם — בדיקה מוודאת). 7(ג) אינו מתייחס רק ל-CTR / ATZ: גם לתחום אווירי של אזור מסוכן, אסור או מוגבל
  const D73 = "סעיף 7(ג) קובע בין השאר כי CTR, ATZ ותחום אווירי של אזור מסוכן, אסור, או מוגבל יחשבו כסגירה אווירית, וסעיף 7(ד) עוסק בהטסה בקשר עין בתחום CTR / ATZ";
  const TAIL = " אין בכך אישור שהאזור מחוץ למרחב מבוקר — יש לבדוק מול הפמ״ת ויחידת הנת״א.";
  // short: בלי ״הסיבה״ (פירוט טכני: מקורות נתונים, פערים) — היא ב-text / ב״פירוט״; האזהרה (אין בכך אישור שהאזור מחוץ למרחב מבוקר) נשארת
  const unavailable = (why, undecided) => mk("air-unavailable", "airspace", "info", undecided ? "בדיקת מרחב אווירי מבוקר לא הכריעה" : "בדיקת מרחב אווירי מבוקר לא בוצעה",
    sent("בדיקת המרחב האווירי המבוקר (CTR / ATZ / TMA) " + (undecided ? "לא הכריעה" : "לא בוצעה") + (why ? ": " + clean(why, 400) : "")) + TAIL, [], null, sent("בדיקת המרחב האווירי המבוקר " + (undecided ? "לא הכריעה" : "לא בוצעה")) + TAIL);
  const airSource = ar => ({ doc: "AIP ישראל — גבולות CTR / ATZ / TMA (data/airspace.json)", short: "נתוני גבולות", section: "CTR / ATZ / TMA", edition: clean(ar.source, LIMITS.edition) || "AIP ישראל" });
  const hitName = h => clean(h.name || h.he || h.id, 70);
  const isGround = h => h.ground !== false;   // רצפה לא ידועה = קרקע (שמרני)
  // גבול חלקי / מקורב: ״חסרים״ כשהגיאומטריה חלקית (partial כולל גם גבול שנסגר בקו ישר — approx)
  const partialNote = hits => { const p = hits.filter(h => h.partial || h.approx); return p.length ? "חלק מגבולות " + nameList(p.map(hitName)) + " חסרים בנתונים" + (p.some(h => h.approx) ? " ונסגרו בקו ישר (מקורב)" : "") + "." : ""; };
  const notModeS = (ar, line) => { const l = clean(line, 240); return l && l !== clean(ar.modeSRef, 240) && !/TMZ|Mode-S/i.test(l) ? l : ""; };   // שורת ה-TMZ / Mode-S אינה ״סיבה״ לשום הודעה

  // למה controlled === null (תחום מכוסה, אך הבדיקה לא הכריעה): משפט מדויק לפי הסיבה — מהשדות המובנים ומה-gaps של הבדיקה
  function whyUndecided(ar, res, scanM) {
    const gaps = (Array.isArray(ar.gaps) ? ar.gaps : []).map(g => clean(g, 300)).filter(Boolean), has = re => gaps.some(g => re.test(g));
    let W = 0; try { const a = airInput(res).area; W = +(a.kind === "route" ? a.halfWidth : a.R) || 0; } catch (e) { W = 0; }
    const proxyM = pos(ar.proxyM, 9300);
    if (ar.covered === false || has(/מחוץ לכיסוי/)) return "האזור (או חלק ממנו) מחוץ לכיסוי נתוני ה-AIP של ישראל, ולכן לא ניתן לקבוע אם הוא במרחב מבוקר";
    if (!Array.isArray(res.airfields) || has(/שדות התעופה חסרים או לא תקינים|רשומות שדה תעופה פגומות/)) return "רשימת שדות התעופה (OpenStreetMap) חסרה או אינה תקינה, ולכן לא נבדקה קרבה לשדה תעופה";
    if ((W > 0 && W + proxyM > scanM) || has(/רשימת השדות מכסה/)) return "סריקת שדות התעופה מכסה " + fmtDist(scanM) + " מציר האזור — פחות מרדיוס האזור בתוספת מרחק הקרבה (" + fmtDist(proxyM) + "), ולכן לא נבדקה קרבה לשדה תעופה";
    if (has(/פגומים|פגום|לא תקין/)) return "קובץ נתוני המרחב האווירי פגום חלקית (פריטים עם גבולות לא תקינים), ולכן אין הכרעה";
    return gaps.length ? "פער שדווח בבדיקה: " + gaps[0] : "הנתונים אינם מספיקים להכרעה";
  }

  // מחזיר את סוגי הודעות המרחב שנוצרו (ctr: פגיעה ב-CTR / ATZ על הקרקע; tma: מרחב מבוקר אחר על הקרקע; near / proxy / amsl; off: ״notDone״ = הבדיקה לא בוצעה, ״undecided״ = לא הכריעה) — הקלט לשורת המרחב האווירי בהודעת 7(ה) (airLine)
  function airAdvisories(res, data, cfg, opts, out) {
    const th = (cfg && cfg.thresholds) || {}, kinds = { ctr: false, tma: false, near: false, proxy: false, amsl: false, off: "" };
    const vlos = !!(res && res.inp && res.inp.vlos);   // לא ידוע = ללא קשר עין (שמרני, כמו בהודעות הגובה)
    const scanM = pos(opts.airfieldScanM, pos(th.airfield_scan_m, 15000));
    let ar = isObj(opts.airCheck) ? opts.airCheck : null;
    if (!ar) {
      const AS = opts.airspace === false ? null : opts.airspace != null ? opts.airspace : lazy("airspace");   // opts.airspace === false: מודול לא נטען (בדיקות)
      if (!AS || typeof AS.check !== "function") { out.push(unavailable("מודול הבדיקה לא נטען")); kinds.off = "notDone"; return kinds; }
      const o = { airfieldScanM: scanM };
      if (num(opts.nowMs)) o.nowMs = +opts.nowMs;   // null / "" / NaN אינם שעון: בלי nowMs אין בדיקת התיישנות
      if (num(opts.terrainMaxFt)) o.terrainMaxFt = +opts.terrainMaxFt;
      ar = AS.check(airInput(res), data, o);
    }
    if (!isObj(ar)) { out.push(unavailable("תוצאת הבדיקה אינה תקינה")); kinds.off = "notDone"; return kinds; }
    if (ar.ok === false) { out.push(unavailable(clean(ar.message, 200) || "הנתונים חסרים")); kinds.off = "notDone"; return kinds; }
    const rule = ruleLookup(opts);
    const over = arr(ar.ctr).concat(arr(ar.atz), arr(ar.tma)), nearAll = arr(ar.nearMargin), prox = arr(ar.proxy);
    const aero = h => h.type === "CTR" || h.type === "ATZ";
    // פריט קרבה שכבר מופיע כפגיעה (אותו מזהה, או אותו שם — למשל שני החצאים של CTR אילת-רמון: אחד פגיעה והשני במרווח) לא מוצג שוב כ״קרבה״; ושני פריטי קרבה בשם אחד — הקרוב מביניהם
    const same = (h, o) => !!((h.id && o.id === h.id) || (hitName(h) && hitName(h) === hitName(o)));
    const fresh = (list, against) => { const o = []; list.forEach(h => { if (against.some(x => same(h, x))) return; const i = o.findIndex(x => same(h, x)); if (i < 0) o.push(h); else if ((+h.edgeM || 0) < (+o[i].edgeM || 0)) o[i] = h; }); return o; };
    const gr = over.filter(isGround), am = over.filter(h => !isGround(h)), nr = fresh(nearAll.filter(isGround), over), nrAm = fresh(nearAll.filter(h => !isGround(h)), over);
    const src = airSource(ar), b7d = () => ruleBasis(rule, SRC.B09, "סעיף 7(ד)", "7ד");
    const airBasis = () => [b7d(), basis(SRC.KT11408, "תקנה 34(א)(1)", Q.R12_a1), basis(SRC.KT11408, "תקנה 34(ב)(1)", Q.R12_b1)];
    let made = 0;
    if (gr.length) {
      const a = gr.filter(aero), b = gr.filter(h => !aero(h)), parts = [], sh = [], bs = [];   // sh = הנוסח הקצר (item.short): אותם משפטים, בלי רשימת שלושת הגורמים המאשרים ובלי D7_BVLOS (הנוסח המלא ב-text וב״פירוט״)
      if (a.length) {
        // 7(ד) מתייחס להטסה בקשר עין בלבד; מחוץ לקשר עין לא מייחסים את האישור ל-7(ד) לבדו — תקנה 34 (ציטוט ב-airBasis) ונוסח 7(ד) כל אחד בנפרד. הגורמים המאשרים: כלשון 7(ד), כולם
        const nm = nameList(a.map(hitName));
        parts.push(para("האזור בתחום " + nm, vlos ? "לפי פמ״ת ב-09 סעיף 7(ד) נדרש אישור מאת " + APPROVERS_7D + "." : REG34("כזה") + "; " + D7_BVLOS));
        sh.push(para("האזור בתחום " + nm, vlos ? "לפי פמ״ת ב-09 סעיף 7(ד) נדרש אישור מהגורם שנקבע בסעיף" : "לפי תקנה 34 לתקנות הכטב״ם הקטן נדרש אישור מראש מיחידת הנת״א המתאימה או ממי שנקבע לכך בפמ״ת"));
        bs.push.apply(bs, airBasis()); kinds.ctr = true;
      }
      if (b.length) { const t = para("האזור בתחום " + nameList(b.map(hitName)) + " (מרחב מבוקר שרצפתו בקרקע)", "המערכת אינה מכריעה איזה סעיף חל על מרחב מסוג זה — יש לבדוק מול יחידת הנת״א."); parts.push(t); sh.push(t); bs.push(ruleBasis(rule, SRC.B09, "סעיף 4(א)", "4א")); kinds.tma = true; }
      const pn = partialNote(gr); if (pn) { parts.push(pn); sh.push(pn); }
      out.push(mk("air-controlled", "airspace", "notice", "מרחב אווירי מבוקר", para.apply(null, parts), bs.concat([src]), null, para.apply(null, sh))); made++;
    }
    if (nr.length) {
      const lines = nr.map(h => hitName(h) + " — " + fmtDist(+h.edgeM || 0) + " מקצה האזור"), list = nameList(lines), listS = nameList(lines, 2), pn = partialNote(nr), mg = fmtDist(pos(ar.marginM, 1000));
      if (over.length) {
        // יש חפיפה עם מרחב מבוקר (פגיעה על הקרקע — air-controlled, או פגיעה אופקית ברצפה AMSL — air-amsl): לא נאמר ״האזור אינו חופף למרחב מבוקר״ ולא ״אין בכך קביעה שנדרש אישור״ (סותרים את ההודעה האחות); רק רשימה ניטרלית של מה שנמצא בנוסף במרווח הבטיחות, בלי הפריטים שכבר מופיעים כפגיעה
        const verb = nr.length > 1 ? "נמצאים" : "נמצא";
        out.push(mk("air-near", "airspace", "notice", "קרבה למרחב אווירי מבוקר", para("גם בסמוך לאזור, במרווח הבטיחות (" + mg + "), " + verb + ": " + list) + (pn ? " " + pn : ""), [src], null, para("גם בסמוך לאזור, במרווח הבטיחות (" + mg + "), " + verb + ": " + listS) + (pn ? " " + pn : ""))); made++; kinds.near = true;
      } else {
        // אין חפיפה: ״אינו חופף״ נכון. הטסה בתחום CTR / ATZ — אותו ניסוח כמו ב-air-controlled (בקשר עין: 7(ד); מחוץ לקשר עין: תקנה 34 + ״בנוסח 7(ד) (המתייחס להטסה בקשר עין)״)
        const ap = vlos ? "הטסה בתחום CTR / ATZ טעונה אישור לפי סעיף 7(ד) (המתייחס להטסה בקשר עין)." : REG34("CTR / ATZ") + "; " + D7_BVLOS;
        const apS = vlos ? "הטסה בתחום CTR / ATZ טעונה אישור לפי סעיף 7(ד)." : REG34("CTR / ATZ") + ".";   // קצר: בלי ״(המתייחס להטסה בקשר עין)״ (הבקשה בקשר עין) ובלי הנוסח של 7(ד) למי שמחוץ לקשר עין (ב״פירוט״)
        out.push(mk("air-near", "airspace", "notice", "קרבה למרחב אווירי מבוקר", "האזור אינו חופף למרחב מבוקר, אך נמצא במרווח הבטיחות (" + mg + "): " + list + ". אין בכך קביעה שנדרש אישור; " + ap + (pn ? " " + pn : ""), (vlos ? [b7d()] : airBasis()).concat([src]),
          null, "האזור אינו חופף למרחב מבוקר, אך נמצא במרווח הבטיחות (" + mg + "): " + listS + ". אין בכך קביעה שנדרש אישור; " + apS + (pn ? " " + pn : ""))); made++; kinds.near = true;
      }
    }
    // קרבה לשדה תעופה כחלופה לגבול חסר: שדה שכבר מכוסה בפריט רשמי (ה-ICAO בתוך מזהה הפריט, למשל LL-CTR-LLBG) לא מוצג שוב
    const covered = p => { const ic = clean(p.icao, 8).toUpperCase(); return ic.length >= 3 && over.concat(nearAll).some(h => String(h.id || "").toUpperCase().indexOf(ic) >= 0); };
    const px = prox.filter(p => !covered(p));
    if (px.length) {
      const lines = px.map(p => (clean(p.name, 60) || "ללא שם") + (clean(p.icao, 8) ? " (" + clean(p.icao, 8) + ")" : "") + " — " + fmtDist(+p.edgeM || 0) + " מקצה האזור"), list = nameList(lines);
      out.push(mk("air-proxy", "airspace", "notice", "קרבה לשדה תעופה / מנחת",
        "האזור נמצא עד " + fmtDist(pos(ar.proxyM, 9300)) + " משדה תעופה / מנחת: " + list + ". גבולות המרחב המבוקר של חלק מהשדות אינם זמינים בפורמט דיגיטלי, ולכן הקרבה לשדה משמשת כחלופה שמרנית — לא גבול רשמי ולא קביעה שהאזור במרחב מבוקר; ייתכן שנדרש אישור יחידת הנת״א / מפעיל המנחת.",
        [b7d()], null, "האזור נמצא עד " + fmtDist(pos(ar.proxyM, 9300)) + " משדה תעופה / מנחת: " + nameList(lines, 2) + ". גבולות המרחב של חלק מהשדות אינם זמינים בפורמט דיגיטלי, ולכן זו הערכה שמרנית ולא קביעה שהאזור במרחב מבוקר; ייתכן שנדרש אישור יחידת הנת״א / מפעיל המנחת.")); made++; kinds.proxy = true;
    }
    if (am.length || nrAm.length) {
      // רצפה מעל פני הים ואין נתוני גובה קרקע: אין כאן מרחב ברצפת הקרקע, ולכן info בלבד (בלי סעיף 7(ד))
      const fl = h => (isFinite(+h.floorFt) ? " (מ-" + fmtInt(+h.floorFt) + " רגל AMSL)" : "");
      const parts = cap => {
        const p = [];
        if (am.length) p.push("בתחום האופקי של " + nameList(am.map(h => hitName(h) + fl(h)), cap));
        if (nrAm.length) p.push((am.length ? "ובסמוך " : "בסמוך ") + lam(nameList(nrAm.map(h => hitName(h) + fl(h) + " — " + fmtDist(+h.edgeM || 0) + " מקצה האזור"), cap)));
        return "האזור " + p.join(" ");
      };
      out.push(mk("air-amsl", "airspace", "info", "מרחב מבוקר עם רצפה מעל פני הים (AMSL)", para(parts(), "הרצפה נמדדת מעל פני הים ואין במערכת נתוני גובה קרקע, ולכן לא הוכחה הפרדה אנכית (הבדיקה שמרנית); יש לבדוק מול יחידת הנת״א אם הרצפה נמוכה מגובה הטיסה במקום."),
        [ruleBasis(rule, SRC.B09, "סעיף 4(א)", "4א"), src], null, para(parts(2), "אין במערכת נתוני גובה קרקע, ולכן לא הוכחה הפרדה אנכית — יש לבדוק מול יחידת הנת״א אם הרצפה נמוכה מגובה הטיסה."))); made++; kinds.amsl = true;   // כמו ענף ה-TMA: סעיף 4(א) (מרחב מבוקר) — לא תקנה 34(א)(1), שמדברת על ״אזור פיקוח״ ואינה מזוהה ב-rules.json עם TMA / CTA
    }
    if (!made) {
      // controlled === true בלי פריט שניתן להציג (תוצאה לא עקבית) או controlled === null: לא שתיקה, ולעולם לא ״סיבה״ מ-reasons[0]
      if (ar.controlled === true) {
        const why = (Array.isArray(ar.reasons) ? ar.reasons : []).map(r => notModeS(ar, r)).find(Boolean) || "";
        out.push(unavailable("בבדיקה סומן מרחב מבוקר או קרבה אליו, אך לא פורט פריט להצגה" + (why ? "; " + why : ""), true)); kinds.off = "undecided";
      } else if (ar.controlled !== false) { out.push(unavailable(whyUndecided(ar, res, scanM), true)); kinds.off = "undecided"; }
    }
    // שורת מקור ומגבלות אחת לכל סעיף המרחב האווירי (גם כש-controlled === false): מהדורה, מרחבים צבאיים בתרשים בלבד, התיישנות. הודעה מסומנת (ackable) רק כשהנתונים ישנים
    if (ar.covered !== false) {
      const ed = clean(ar.source, LIMITS.edition) || "AIP ישראל", gaps = (Array.isArray(ar.gaps) ? ar.gaps : []).map(g => clean(g, 300));
      const st = gaps.map(g => /נשלפו לפני\s+([\d,]+)\s+ימים/.exec(g)).find(Boolean), parts = [sent("נבדק מול גבולות דיגיטליים של " + ed)];
      if (isObj(ar.stats) && +ar.stats.none > 0) parts.push("מרחבים ללא גבול דיגיטלי (בעיקר צבאיים, בתרשים בלבד) נבדקו לפי קרבה לשדה תעופה בלבד.");
      else if (ar.complete !== true) parts.push("הבדיקה אינה שלמה.");
      if (st) parts.push("הנתונים נשלפו " + daysAgo(st[1]) + " — ייתכנו שינויים מאוחרים ב-AIP.");
      out.push(mk("air-note", "airspace", "info", "מרחב אווירי: מקור הנתונים ומגבלותיהם", para.apply(null, parts), [src], st ? {} : { pageOnly: true }));
    }
    return kinds;
  }

  /* ---------- גובה, קשר עין וכלי הטיסה ---------- */
  // המשפט על סעיפים 7(ג)–(ד) בהודעת 7(ה), לפי הודעות המרחב האווירי שבאותו דף — לעולם לא חזק מההודעה האחות:
  //   פגיעה ב-CTR / ATZ על הקרקע (air-controlled) => ״חלים״ + בסיס 7(ג) (r: ["7ג"]; 7(ד) מצוטט בהודעה האחות);
  //   TMA / CTA בלבד, קרבה לגבול (air-near) או שדה קרוב (air-proxy) => ללא קביעה: ״לא נקבע שהאזור בתחום CTR / ATZ״ + מה ש-7(ג) ו-7(ד) אומרים (D73: 7(ג) כולל גם אזור מסוכן, אסור או מוגבל — לא רק CTR / ATZ) + ״המערכת אינה מכריעה״;
  //   הבדיקה לא בוצעה / לא הכריעה => אותו ניסוח כמו כותרת air-unavailable + D73 + ״לא ידוע אם הם חלים״;  AMSL בלבד / נקי => אין משפט.
  //   כל משפט שמתאר את 7(ג) ו-7(ד) נושא בבסיס את שני הסעיפים (r) — ציטוט כלשונו כשהועבר rules09, ובדף הבדיקות הפניה לשורת הכלל; הפניה בלבד כשאין rules09
  // s = הנוסח הקצר של אותו משפט (item.short של vlos-exempt): אותה קביעה ואותן הסתייגויות (חלים בנפרד / לא ידוע אם חלים / המערכת אינה מכריעה), בלי המשפט על 7(ג) ו-7(ד) עצמם ובלי ״ראו ההודעה למעלה״ (ההודעה האחות באותו פאנל)
  function airLine(air) {
    if (air.ctr) return { t: "האזור בתחום CTR / ATZ (ראו ההודעה למעלה): חלים בנפרד סעיפים 7(ג)–(ד); בנוסח 7(ד) הדרישה לאישור אינה מותנית בגובה הטיסה.", s: "האזור בתחום CTR / ATZ: חלים בנפרד סעיפים 7(ג)–(ד).", r: ["7ג"] };
    if (air.off) return { t: "בדיקת מרחב אווירי מבוקר " + (air.off === "undecided" ? "לא הכריעה" : "לא בוצעה") + " (ראו ההודעה למעלה): לא ידוע אם האזור בתחום CTR / ATZ. " + D73 + ". לא ידוע אם הם חלים על בקשה זו.", s: "בדיקת המרחב האווירי " + (air.off === "undecided" ? "לא הכריעה" : "לא בוצעה") + ": לא ידוע אם סעיפים 7(ג)–(ד) חלים.", r: ["7ג", "7ד"] };
    if (air.tma || air.near || air.proxy) return { t: "לפי בדיקת המרחב האווירי שלמעלה לא נקבע שהאזור בתחום CTR / ATZ. " + D73 + ". המערכת אינה מכריעה אם הם חלים על בקשה זו.", s: "לא נקבע שהאזור בתחום CTR / ATZ; המערכת אינה מכריעה אם סעיפים 7(ג)–(ד) חלים.", r: ["7ג", "7ד"] };
    return { t: "", s: "", r: [] };
  }
  const zoneLabels = zs => nameList(zs.map(z => clean(z.label || z.name || z.id, 50)));
  const insideOf = (res, src) => ((res.zones && Array.isArray(res.zones.inside)) ? res.zones.inside : []).filter(z => isObj(z) && z.src === src);
  function heightAdvisories(res, cfg, opts, out, air) {
    const inp = res.inp, h = +inp.heightM;
    if (!isFinite(h) || h <= 0) return;
    const vlos = !!inp.vlos, H = fmtH(h), over100 = h > 100, over50 = h > 50, rule = ruleLookup(opts);
    const a17 = insideOf(res, "a17"), b09 = insideOf(res, "b09");
    if (!vlos || over100) {
      const t = [];
      if (!vlos) t.push("הבקשה מציינת: ללא קשר עין.");
      if (over100) t.push("הגובה " + H + " מ׳ עולה על 100 מ׳ (330 רגל).");
      t.push("זהו מצב שאליו מתייחס פמ״ת ב-09 סעיף 7(ח) (בקשה לסגירה אווירית למשרד נוטאם); המערכת אינה מכריעה אם הוא חל על בקשה זו.");
      if (!vlos) t.push("בנפרד, תקנה 27 לתקנות הכטב״ם הקטן דורשת קשר עין ישיר במשך כל הטיסה; המערכת אינה מכריעה כיצד היא חלה כאן.");
      if (!vlos && b09.length) t.push("הסגירה חופפת לאזור טיסה לכטב״ם לפי ב-09 (" + zoneLabels(b09) + "); הסעיף מתייחס להטסה שלא באזורים כאלה — המערכת אינה מכריעה אם הוא חל.");
      const bs = [ruleBasis(rule, SRC.B09, "סעיף 7(ח)", "7ח", Q.R15)];
      if (!vlos) bs.push(basis(SRC.KT11408, "תקנה 27", Q.R04));
      // הנוסח הקצר: אותה קביעה ואותן הסתייגויות (המערכת אינה מכריעה אם 7(ח) חל / איך תקנה 27 חלה); בלי משפט חפיפת אזור הטיסה לכטב״ם (ב״פירוט״)
      const ts = [];
      if (!vlos && over100) ts.push("הבקשה מציינת טיסה ללא קשר עין בגובה " + H + " מ׳ (מעל 100 מ׳).");
      else if (!vlos) ts.push("הבקשה מציינת טיסה ללא קשר עין.");
      else ts.push("הגובה " + H + " מ׳ עולה על 100 מ׳ (330 רגל).");
      if (vlos) ts.push("פמ״ת ב-09 סעיף 7(ח) מתייחס למצב כזה (בקשה לסגירה אווירית למשרד נוטאם); המערכת אינה מכריעה אם הוא חל על בקשה זו.");
      else ts.push("פמ״ת ב-09 סעיף 7(ח) מתייחס למצב כזה (בקשה לסגירה אווירית למשרד נוטאם), ותקנה 27 דורשת קשר עין ישיר בכל הטיסה; המערכת אינה מכריעה אם סעיף 7(ח) חל וכיצד חלה תקנה 27.");
      out.push(mk("notam-req", "height", "notice", "מחוץ לקשר עין / מעל 100 מ׳ — פמ״ת ב-09 סעיף 7(ח)", t.join(" "), bs, null, ts.join(" ")));
    }
    if (vlos && !over100) {
      // סעיף 7(ה): תנאים מצטברים — התנאים מופיעים פעם אחת, בציטוט (הנוסח המאומת מ-opts.rules09, אחרת rules.json); כותרת וטקסט ניטרליים, בלי קביעה שאין צורך בסגירה
      const t = ["הבקשה מציינת קשר עין וגובה " + H + " מ׳ (עד 100 מ׳). סעיף 7(ה) מתיר הפעלה בקשר עין ללא סגירה אווירית וללא תוכנית טיסה רק אם כל התנאים שבנוסח מתקיימים. המערכת בודקת רק את גובה הבקשה ואת חפיפתה לאזורים שבמאגר; שאר התנאים שבנוסח אינם נבדקים וההחלטה היא של המבקש."];
      const a17s = a17.length ? "לפי בדיקת המערכת הסגירה חופפת " + lam(zoneLabels(a17)) + " (אזור אסור/מוגבל/מסוכן) — תנאי האזורים אינו מתקיים בלי אישור אחראי האזור." : "";
      if (a17s) t.push(a17s);
      const al = airLine(air); if (al.t) t.push(al.t);
      if (over50) t.push("סעיף 7(ה) מזכיר ״כטב״ם או טיסן״ עד 100 מ׳, ותקנה 35(2) לתקנות הטיסן קובעת 50 מ׳ — המערכת אינה מכריעה ביניהם.");
      t.push("פמ״ת א-11 סעיף " + A11_PARA + " מונה בין הפעילויות הדורשות בקשה למשרד נוטאם ״" + Q.R19_trig + "״; היחס בינו לבין 7(ה) לא הוכרע, והמערכת אינה מכריעה.");
      const bs = [ruleBasis(rule, SRC.B09, "סעיף 7(ה)", "7ה", Q.R14)];
      al.r.forEach(id => bs.push(ruleBasis(rule, SRC.B09, "סעיף 7(" + (id === "7ג" ? "ג" : "ד") + ")", id)));
      bs.push(basis(SRC.A11, "סעיף " + A11_PARA));   // הציטוט (R19_trig) מופיע בטקסט עצמו
      // הנוסח הקצר (המסך): (1) 7(ה) מתיר (ללא סגירה אווירית וללא תוכנית טיסה, כלשון הנוסח המלא) רק אם כל התנאים מתקיימים, והמערכת בדקה רק גובה וחפיפה לאזורים; (2) א-11 עשוי לדרוש בקשה והיחס בין הסעיפים לא הוכרע. ההסתייגויות נשארות; בלי פטור / ״אין צורך״ / ״לא נדרש״.
      // משפט האזור האסור (a17: ממצא של המערכת ששולל את תנאי האזורים) ומשפט 7(ג)–(ד) (airLine.s: ״חלים בנפרד״ / ״לא ידוע אם חלים״ / ״המערכת אינה מכריעה״) נוספים רק כשהם נכונים לבקשה, כמו ב-text; נוסח 7(ג) ו-7(ד) עצמו ב״פירוט״
      const ts = ["סעיף 7(ה) מתיר הפעלה בקשר עין עד 100 מ׳ ללא סגירה אווירית וללא תוכנית טיסה רק אם כל תנאיו מתקיימים; המערכת בדקה רק גובה וחפיפה לאזורים, ואת השאר בדקו בעצמכם."];
      if (a17s) ts.push(a17s);
      if (al.s) ts.push(al.s);
      ts.push("פמ״ת א-11 עשוי לדרוש בקשה למשרד נוטאם גם כאן — היחס בין הסעיפים לא הוכרע.");
      out.push(mk("vlos-exempt", "height", "info", "סעיף 7(ה): הפעלה בקשר עין עד 100 מ׳ — תנאי הסעיף", t.join(" "), bs, null, ts.join(" ")));
    }
    if (over100) out.push(mk("h-100", "height", "notice", "גובה מעל 100 מ׳",
      "הגובה המבוקש " + H + " מ׳ עולה על 100 מ׳ — תקרת הגובה לכטב״ם קטן (פחות מ-25 ק״ג) לפי תקנה 35(א)(2) בתקנות הכטב״ם הקטן (60 מ׳ אם נקבע כך בפמ״ת למקום). תקנה 35(א)(2) וסעיף 7(ח) הם מקורות נפרדים; המערכת אינה קובעת אם ובאיזו הרשאה מותרת טיסה מעל 100 מ׳ — תזכורת בלבד.",
      [basis(SRC.KT11408, "תקנה 35(א)(2)", Q.R01)], null,
      "הגובה " + H + " מ׳ עולה על 100 מ׳ — תקרת הגובה לכטב״ם קטן (פחות מ-25 ק״ג) לפי תקנה 35(א)(2) (60 מ׳ אם נקבע כך בפמ״ת למקום). סעיף 7(ח) הוא מקור נפרד; המערכת אינה קובעת אם ובאיזו הרשאה מותרת טיסה מעל 100 מ׳ — תזכורת בלבד."));
    if (over50) out.push(mk("h-50", "height", "info", "גובה מעל 50 מ׳",
      "הגובה המבוקש " + H + " מ׳ עולה על 50 מ׳ — תקרת הגובה לטיסן המופעל למטרות פנאי או ספורט לפי תקנה 35(2) בתקנות הטיסן, אלא אם נקבע אחרת בפמ״ת למרחב. המערכת אינה יודעת אם הטיסה היא פנאי / ספורט — תזכורת בלבד.",
      [basis(SRC.KT11409, "תקנה 35(2)", Q.R06_2)], null,
      "הגובה " + H + " מ׳ עולה על 50 מ׳ — תקרת הגובה לטיסן המופעל למטרות פנאי או ספורט לפי תקנה 35(2), אלא אם נקבע אחרת בפמ״ת למרחב. המערכת אינה יודעת אם הטיסה היא פנאי / ספורט — תזכורת בלבד."));
    // כלי טיס כבד: המשקל מהגדרות המערכת (config.json → sora.aircraft, נתון ראשוני שאינו מאומת). תקנות הכטב״ם הקטן חלות על כטב״ם קטן (פחות מ-25 ק״ג)
    const heavy = (Array.isArray(inp.aircraft) ? inp.aircraft : []).map(n => { const s = cfg && cfg.sora && isObj(cfg.sora.aircraft) && typeof n === "string" && own(cfg.sora.aircraft, n) ? cfg.sora.aircraft[n] : null; return s && isFinite(+s.mtom) && +s.mtom >= 25 ? { name: clean(n, 60), kg: +s.mtom } : null; }).filter(Boolean);
    if (heavy.length) {
      const many = heavy.length > 1;   // התאמת מספר: כלי טיס אחד / כמה
      out.push(mk("h-mass", "height", "info", "כלי טיס במשקל 25 ק״ג ומעלה",
        "לפי הגדרות המערכת (נתון ראשוני שלא אומת מול היצרן) " + (many ? "משקלי ההמראה המרביים הם: " : "משקל ההמראה המרבי הוא: ") + nameList(heavy.map(x => x.name + " — " + String(+x.kg.toFixed(1)) + " ק״ג"), 2) + ". " + (many ? "משקלים אלה הם" : "משקל זה הוא") + " 25 ק״ג ומעלה, ותקנות הכטב״ם הקטן (ק״ת 11408) נקבעו לכטב״ם קטן (פחות מ-25 ק״ג); המערכת לא בדקה איזה דין חל על " + (many ? "כלי טיס אלה" : "כלי טיס זה") + ".",
        [basis(SRC.KT11408, "הגדרת כטב״ם קטן (פחות מ-25 ק״ג)")], null,
        "לפי הגדרות המערכת (לא אומת מול היצרן) " + (many ? "משקלי ההמראה המרביים הם: " : "משקל ההמראה המרבי הוא: ") + nameList(heavy.map(x => x.name + " — " + String(+x.kg.toFixed(1)) + " ק״ג"), 2) + ". תקנות הכטב״ם הקטן נקבעו לכטב״ם קטן (פחות מ-25 ק״ג); המערכת לא בדקה איזה דין חל על " + (many ? "כלי טיס אלה" : "כלי טיס זה") + "."));
    }
  }

  /* ---------- compute ---------- */
  function compute(res, airspaceData, cfg, opts) {
    if (!enabled(cfg)) return [];
    opts = isObj(opts) ? opts : {};
    const out = [];
    let air;
    try { air = airAdvisories(res, airspaceData, cfg, opts, out); } catch (e) { air = null; out.length = 0; out.push(unavailable("הבדיקה נכשלה")); }   // כשל באמצע: רק ״לא בוצעה״ (לא הודעות חלקיות שסותרות אותה)
    if (!isObj(air)) air = { off: "notDone" };
    try { heightAdvisories(res, cfg, opts, out, air); } catch (e) { out.push(mk("height-unavailable", "height", "info", "בדיקת הגובה לא בוצעה", "לא ניתן היה להפיק את התזכורות על גובה וקשר עין לבקשה זו — יש לבדוק את תקרות הגובה והסעיפים 7(ה) ו-7(ח) בפמ״ת ב-09.", [])); }
    return sanitize(out);
  }

  /* ---------- נרמול ואישורים ---------- */
  function normBasis(b) {
    if (!isObj(b)) return null;
    const o = { doc: clean(b.doc, LIMITS.doc), short: clean(b.short, LIMITS.short), section: clean(b.section, LIMITS.section), edition: clean(b.edition, LIMITS.edition) };
    const q = clean(b.quote, LIMITS.quote); if (q) { o.quote = q; const r = clean(b.rule, LIMITS.rule); if (r) o.rule = r; }   // rule: מזהה הכלל בקובץ ב-09 שממנו הועתק הציטוט (להפניה בדף הבדיקות)
    return o.doc || o.short || o.section ? o : null;
  }
  function normItem(it) {
    try {
      if (!isObj(it) || typeof it.id !== "string" || !/^[A-Za-z0-9_.:-]{1,40}$/.test(it.id) || it.id === "__proto__") return null;   // __proto__ אסור: מפתח כזה לא נשמר כמאפיין עצמי באובייקט האישורים
      const o = { id: it.id, kind: it.kind === "airspace" ? "airspace" : "height", level: it.level === "notice" ? "notice" : "info", title: clean(it.title, LIMITS.title), text: clean(it.text, LIMITS.text), short: clean(it.short == null ? it.text : it.short, LIMITS.brief) || clean(it.text, LIMITS.brief), basis: (Array.isArray(it.basis) ? it.basis : []).slice(0, LIMITS.basis).map(normBasis).filter(Boolean), ack: undefined };
      if (!o.title && !o.text) return null;
      if (it.pageOnly === true) o.pageOnly = true;
      return o;
    } catch (e) { return null; }
  }
  function sanitize(list) {
    const seen = {}, out = [];
    (Array.isArray(list) ? list : []).forEach(it => { const n = normItem(it); if (n && !own(seen, n.id) && out.length < LIMITS.items) { seen[n.id] = 1; out.push(n); } });
    return out;
  }
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, "0"); };
  const signature = list => hash(JSON.stringify(sanitize(list).map(x => [x.id, x.level, x.title, x.text])));
  const ackOf = (ack, id) => isObj(ack) && own(ack, id) && ack[id] === true;
  const ackable = list => sanitize(list).filter(x => !x.pageOnly);
  function pruneAck(list, ack) { const out = {}; ackable(list).forEach(x => { if (ackOf(ack, x.id)) out[x.id] = true; }); return out; }
  function carryAck(prev, next, ack) {
    const before = {}; ackable(prev).forEach(x => { before[x.id] = hash(x.level + "|" + x.title + "|" + x.text); });
    const out = {}; ackable(next).forEach(x => { if (ackOf(ack, x.id) && own(before, x.id) && before[x.id] === hash(x.level + "|" + x.title + "|" + x.text)) out[x.id] = true; });
    return out;
  }
  function summary(list, ack, cfg) {
    const items = ackable(list), acked = items.filter(x => ackOf(ack, x.id)).map(x => x.id), unacked = items.filter(x => !ackOf(ack, x.id)).map(x => x.id);
    return { total: items.length, acked, unacked, text: unacked.length ? sentence(cfg) : "" };
  }

  /* ---------- תצוגה ---------- */
  const defEsc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const escOf = esc => (typeof esc === "function" ? s => String(esc(s)) : defEsc);
  // טקסט עם אסימונים לטיניים ומספרים (שמות מרחבים באנגלית, ICAO, ״2,000״, ״12:30״, ״1.2״, ״26.11.2026״, ״FL 095״) בתוך <bdi dir='ltr'> כדי שלא יתהפכו בפסקה מימין לשמאל; ב-Word התגית מדולגת (docx.js htmlRuns: הטקסט ריצה אחת)
  // כל bdi הוא בידוד נפרד: מספר שנחתך באמצע (״2,000״ ← ״2״ + ״,״ + ״000״) מוצג בשורה מימין לשמאל כ-״000,2״ — לכן כל צורת מספר שהמודול מפיק נשארת אסימון אחד:
  //   אלפים ושעות (ספרות מחוברות ב-״,״ או ב-״:״ ללא רווח ביניהן), עשרוני / תאריך / טווח / שם (״.״ ״/״ ״-״ ״–״ או רווח בין שני אסימונים), ואחרי מספר ״%״ או ״°״. פסיק עם רווח אחריו (רשימה ״7, 8״ או זוג ״a, b״) אינו מחבר — כל פריט נשאר נפרד, כסדר הקריאה בעברית.
  // אין lookbehind בכוונה (Safari ישן זורק SyntaxError בטעינת הקובץ כולו)
  const LTR_ATOM = "(?:[A-Za-z0-9]*\\d(?:[,:]\\d+)+[A-Za-z0-9]*|[A-Za-z0-9]+)[%°]?";
  const LTR = new RegExp(LTR_ATOM + "(?:(?:\\s+[-–]\\s+|[-–./\\s])" + LTR_ATOM + ")*", "g");
  // קידומת עברית עם מקף (״ל-״ ״ב-״ ״ו-״) לפני שם לטיני שיש בו רווח או מקף (״ל-Ben-Gurion TMA - Northern…״): כשהשורה נשברת בתוך השם, החלק הראשון ״Ben-״ / ״TMA -״ מסתיים במקף ונצמד חזותית למקף של הקידומת — ״ל--״.
  // לכן השם כולו נשאר גוש אחד (inline-block, נשבר פנימית רק אם הוא רחב מהשורה כולה; max-width משאיר 1.5em לקידומת; vertical-align:top — הקידומת על השורה הראשונה של השם ולא על האחרונה). הגוש מיושר לימין עם ריפוד של חצי em בצד הקידומת: השורה הראשונה של השם צמודה לקידומת במרווח קבוע (גם כשהיא מסתיימת במקף — אין ״ל--״); בלי זה השורה הראשונה מיושרת לשמאל בגוש שרוחבו כרוחב השורה הרחבה ביותר, ובין ״ל-״ לשם נפער רווח של עשרות פיקסלים. הקידומת צמודה לגוש (nowrap); סגנון inline כדי שיעבוד גם בדף הבדיקות (בלי CSS של הפאנל); ב-Word התגיות מדולגות. כל שאר האסימונים ללא שינוי
  const HEB_HY = /[\u05D0-\u05EA]-$/, BRK_IN = /[-–\s]/;
  function ltrHtml(t, E) {
    t = String(t == null ? "" : t); let o = "", i = 0, m;
    LTR.lastIndex = 0;
    while ((m = LTR.exec(t))) {
      const pre = t.slice(i, m.index);
      if (HEB_HY.test(pre) && BRK_IN.test(m[0])) o += E(pre.slice(0, -2)) + "<span style='white-space:nowrap'>" + E(pre.slice(-2)) + "<bdi dir='ltr' style='display:inline-block;vertical-align:top;max-width:calc(100% - 1.5em);white-space:normal;box-sizing:border-box;padding-right:.5em;text-align:right'>" + E(m[0]) + "</bdi></span>";
      else o += E(pre) + "<bdi dir='ltr'>" + E(m[0]) + "</bdi>";
      i = m.index + m[0].length;
    }
    return o + E(t.slice(i));
  }
  const basisLine = b => (b.short || b.doc) + (b.section ? " " + b.section : "") + (b.edition ? " (" + b.edition + ")" : "");
  // מזהה אלמנט (id) בטוח לתכונה ול-aria-labelledby: רק [A-Za-z0-9_-]. כל תו אחר (״.״ ״:״ ו-״_״ עצמו) הופך ל-״_״ + 4 ספרות הקס — החלפה חד-חד-ערכית, ולכן שני מזהי הודעה שונים לעולם לא מתנגשים
  const domId = s => String(s).replace(/[^A-Za-z0-9-]/g, c => "_" + c.charCodeAt(0).toString(16).padStart(4, "0"));
  // הקידומת של מזהי האלמנטים בפאנל: o.idPrefix (מחרוזת [A-Za-z0-9_-]{1,40}) כשצריך כמה פאנלים באותו מסמך עם אותן הודעות; אחרת ״adv-<טביעת אצבע של תוכן הרשימה>״ — פלט דטרמיניסטי (ui.js מדלג על רינדור כשהפלט לא השתנה, והמזהים לא משתנים בסימון / ביטול סימון),
  // ושתי רשימות בעלות תוכן שונה (גם עם אותם מזהי הודעה) לעולם לא חולקות מזהה. אותה רשימה פעמיים באותו מסמך — רק עם idPrefix שונה (אחרת המזהים זהים, אך כל קישור aria מצביע על טקסט זהה)
  const idScope = (items, o) => { const p = isObj(o) && typeof o.idPrefix === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(o.idPrefix) ? o.idPrefix : ""; return p || "adv-" + signature(items); };
  function html(list, ack, esc, o) {
    const E = escOf(esc), items = ackable(list);
    if (!items.length) return "";
    const k = items.filter(x => ackOf(ack, x.id)).length, sc = idScope(items, o);
    // שם נגיש ייחודי לכל תיבה: aria-labelledby = [הטקסט הגלוי ״ראיתי / קיבלתי אישור״] + [כותרת ההודעה] — ״ראיתי / קיבלתי אישור מרחב אווירי מבוקר״; בלי זה חמש תיבות נקראות זהות. התווית הגלויה והמאזין (data-adv) ללא שינוי
    return "<section class=\"adv-panel\" aria-label=\"" + E(TEXT.section) + "\"><h3>" + E(TEXT.section) + "</h3><p class=\"adv-foot\">" + E(TEXT.intro) + "</p><ul class=\"adv-list\">" +
      items.map(x => {
        const lid = sc + "-l-" + domId(x.id), tid = sc + "-t-" + domId(x.id), same = x.short === x.text;   // same: הנוסח הקצר הוא כל הנוסח — ״פירוט״ נושא רק את המקורות (בלי לחזור על הטקסט)
        const srcs = x.basis.map(b => "<div>" + E(basisLine(b)) + (b.quote ? "<div class=\"adv-q\">״" + E(b.quote) + "״</div>" : "") + "</div>").join("");
        const det = same && !x.basis.length ? "" : "<details class=\"adv-src\"><summary>" + E(same ? TEXT.sources : TEXT.detail) + "</summary>" + (same ? "" : "<div class=\"adv-full\">" + ltrHtml(x.text, E) + "</div>" + (x.basis.length ? "<div class=\"adv-srch\">" + E(TEXT.sources) + "</div>" : "")) + srcs + "</details>";
        // סדר: כותרת ← הנוסח הקצר (הגלוי) ← ״פירוט״ (הנוסח המלא כלשונו + מקורות, סגור) ← תיבת הסימון; התיבה אחרי הטקסט שהיא מאשרת. aria-labelledby = התווית הגלויה + כותרת ההודעה
        return "<li class=\"adv-item adv-" + x.level + "\"><div class=\"adv-title\"><span class=\"adv-tag\">" + E(x.level === "notice" ? TEXT.tagNotice : TEXT.tagInfo) + "</span><b id=\"" + tid + "\">" + E(x.title) + "</b></div>" +
          "<div class=\"adv-text\">" + ltrHtml(x.short, E) + "</div>" + det +
          "<label class=\"adv-ck\"><input type=\"checkbox\" aria-labelledby=\"" + lid + " " + tid + "\" data-adv=\"" + x.id + "\"" + (ackOf(ack, x.id) ? " checked" : "") + "> <span id=\"" + lid + "\">" + E(TEXT.checkbox) + "</span></label></li>"; }).join("") +
      "</ul><p class=\"adv-foot\">" + E(TEXT.count(items.length, k) + ".") + (k < items.length ? " " + E(TEXT.footUnacked) : "") + "</p></section>";
  }
  // שורות לטבלת דף הבדיקות: שורת פתיחה (סיכום + משפט האחריות כשיש הודעה שלא אושרה) ושורה לכל הודעה (טקסט, סטטוס, ציטוטים). עמודת המקור היא טקסט רגיל; התוצאה HTML (esc על כל מחרוזת דינמית).
  // ציטוט שכבר הופיע בשורה קודמת לא מודפס שוב (״הציטוט המלא מופיע למעלה״); ציטוט שזהה לנוסח כלל ב-09 שכבר מוצג בשורה אחרת בדף (ctx.pageRows) מוחלף בהפניה לאותה שורה — הנוסח מופיע פעם אחת בדף
  const srcLine = b => (b.short || b.doc) + (b.section ? " " + b.section : "");
  const uniq = a => a.filter((x, i) => x && a.indexOf(x) === i);
  function reportRows(list, ack, cfg, esc, ctx) {
    const E = escOf(esc), items = sanitize(list), pr = isObj(ctx) && isObj(ctx.pageRows) ? ctx.pageRows : {};
    if (!items.length) return [];
    const onPage = b => { const r = b.rule && own(pr, b.rule) && isObj(pr[b.rule]) ? pr[b.rule] : null; return r && clean(r.text, LIMITS.quote) === b.quote && clean(r.title, 120) ? clean(r.title, 120) : ""; };
    const ak = items.filter(x => !x.pageOnly), a = ak.filter(x => ackOf(ack, x.id)).length, u = ak.length - a, info = items.length - ak.length;
    const eds = uniq([].concat.apply([], items.map(x => x.basis.filter(b => b.edition).map(b => (b.short || b.doc) + " — " + b.edition))));
    const head = "<b>" + E(TEXT.tally(items.length, a, u, info)) + "</b><br>" + E(TEXT.intro) + (u ? "<br><b>" + E(TEXT.sentenceLead) + "</b> ״" + E(sentence(cfg)) + "״" : "") + (eds.length ? "<br><span class='muted'>" + E(TEXT.editions + ": " + eds.join(" · ")) + "</span>" : "");
    const rows = [[TEXT.section, "—", head]], seen = {};
    items.forEach(x => {
      const st = x.pageOnly ? TEXT.infoOnly : ackOf(ack, x.id) ? TEXT.acked : TEXT.unacked;
      const qs = x.basis.filter(b => b.quote).map(b => { const k = srcLine(b) + "|" + b.quote, again = own(seen, k), pg = onPage(b); seen[k] = 1; return "<br><span class='muted'>" + E(srcLine(b)) + ": " + (pg ? E(TEXT.pageRef(pg)) : again ? E(TEXT.quoteAbove) : "״" + E(b.quote) + "״") + "</span>"; }).join("");
      rows.push([x.title, uniq(x.basis.map(srcLine)).join(" · ") || "—", ltrHtml(x.text, E) + "<br><b>" + E(st) + "</b>" + qs]);
    });
    return rows;
  }

  return { VERSION, LIMITS, TEXT, CSS, enabled, compute, html, summary, reportRows, pruneAck, carryAck, sanitize, signature, sentence, ltrHtml, airInput };
});
