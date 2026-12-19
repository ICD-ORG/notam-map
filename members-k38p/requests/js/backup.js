/* © 2026 הארגון הישראלי לרחפנים (ICD) — כל הזכויות שמורות · © 2026 Israel Drone Organization (ICD) — All rights reserved · LICENSE */
/* ReqBackup — גיבוי מלא בדרייב: כל קובץ שהדף בונה (Word, KML, תמונות, נתוני הבקשה, ZIP, נוהל סיכונים, דוחות בדיקה חוזרת) נשמר גם בעץ גיבוי נפרד בשרת (Code.gs: backupFile),
   לפני שההורדה מתחילה או יחד עם השמירה. UMD כמו core.js: קוד נקי בלי DOM ובלי רשת — הקריאה לשרת (call) מוזרקת, ולכן המודול נבדק ב-Node עם שרת מדומה (tests/requests/backup.test.mjs).
   כללי ברזל: (1) נכשל סגור — כל כשל (שגיאת שרת, רשת, פסק זמן, תשובה שאינה JSON, פעולה לא מוכרת בשרת שטרם עודכן) מוחזר כ-{ok:false} עם הודעה בעברית, והקורא לא מוריד ולא ממשיך; (2) לעולם לא זורק;
   (3) הודעות קבועות בעברית לפי קוד השגיאה בלבד — לעולם לא טקסט גולמי מהשרת; (4) העלאות טורית (תור אחד לכל מופע) ובלי העלאה כפולה. מפתח הכפילות (מזהה בקשה, שם קובץ, X) תלוי בסוג הקובץ ובמי שקורא:
     • KML ותמונות (דטרמיניסטיים) — X = גיבוב SHA-256 של הבייטים בפועל, לעולם לא אסימון הגרסה: עריכה רכה של הבקשה לא מעלה מחדש קובץ שלא השתנה, וקובץ ששונה תמיד מועלה;
     • Word / JSON / ZIP (לא דטרמיניסטיים: חותמת זמן ב-core.xml — אותו מודל נבנה בבייטים שונים, נמדד 17801 מול 17802) — X = אסימון הגרסה, אך רק כשהקורא הוכיח שהאסימון קשור לתוכן (ctx.bound / file.bound: אסימון שנלקח בלחיצה לפני הבנייה, או האסימון של כרטיס נוהל הסיכונים);
     • כל קובץ אחר (קורא שלא הוכיח קשר לתוכן: H.download של כרטיס ישן, ערך ZIP בלי אסימון, דוח בדיקה חוזרת) — X = גיבוב SHA-256 של הבייטים בפועל: מסמך שונה תמיד מועלה (Word ששונה רק בחותמת הזמן עולה כעותק נוסף ״(גרסה N)״ — מחיר מתועד). אם crypto.subtle אינו זמין — ״תמיד להעלות״ (אין כפילות, אין דילוג).
     אסימון ללא קשר לתוכן הוא הדרך היחידה להשאיר גיבוי ישן מאחור, ולכן ברירת המחדל היא הגיבוב.
   (5) מזהה הבקשה, שם המבקש, המקום והיום נקבעים ברגע הלחיצה / תחילת השמירה (ctx.rid / who / place / day) ונשלחים כפי שנקבעו — לא כפי שהם כשההעלאה שבתור רצה בפועל; ctx.abort() אמת = ההעלאה מדולגת (superseded) והקורא מדווח בכנות. (6) בלי נתונים אישיים ביומן — המודול אינו כותב לשום יומן.

   ===== API =====
   create({call, ensureRid, who, day, enabled, now, timeoutMs, sha256}) => {backupFiles(files, token, ctx), reset(), state()}
     call(action, payload) => Promise<תשובת שרת>   (ui.js: ReqAuth.call — מוסיף את האסימון)
     ensureRid()           => מזהה הבקשה (hex 16–64) — אותו מזהה של saveBegin; נקרא פעם אחת בתחילת כל קריאה (גם אסינכרוני) — רק כשלא נמסר ctx.rid (קורא שלא קבע מזהה בלחיצה)
     who / place / day     => מחרוזת או פונקציה: שם המבקש לתיקיית הגיבוי (ריק — השרת משתמש בשם החשבון), המקום (לא חובה; ריק — בלעדיו) ותאריך תחילת הבקשה YYYY-MM-DD (שעון ישראל; ברירת מחדל: היום). שם התיקייה בשרת: "<שם המבקש> - <מקום> - <dd.mm.yy>". קבועים לכל מזהה — האחריות על הקורא
     sha256(b64)           => (לבדיקות) Promise<hex|""> במקום crypto.subtle; "" = אין גיבוב ← ״תמיד להעלות״
     enabled               => בוליאני או פונקציה (features.backup !== false); כבוי: אין קריאות, ok:true
     now                   => () => Date (לבדיקות), timeoutMs: פסק זמן לקריאה בודדת (ברירת מחדל 120 שנ׳)
   backupFiles(files, token, ctx) => Promise<{ok:true, count, uploaded}|{ok:false, error, message, failed:[שמות], count, uploaded}>   (לעולם לא נדחה)
     files: [{name, mime, b64}] — או במקום b64: bytes (Uint8Array / ArrayBuffer), blob או text. token: אסימון גרסה (טקסט); לקובץ בודד אפשר token ו-bound משלו.
     ctx (אופציונלי): {rid, who, place, day} — נקבעו בלחיצה / תחילת השמירה ונשלחים כמות שהם (ensureRid אינו נקרא ולעולם לא מטביע מזהה חדש); bound — האסימון קשור לתוכן (ראו כלל 4; ברירת מחדל false = גיבוב); abort — פונקציה: אמת = מדלגים על ההעלאה (שגיאה "superseded")
     count = קבצים שמכוסים בגיבוי (כולל כאלה שדולגו כי כבר גובו באותה גרסה); uploaded = כמה נשלחו בפועל לשרת.
   reset()   מנקה את זיכרון הכפילויות ומבטל קריאות שבתור (התנתקות / החלפת משתמש) — קריאה בעיצומה מסתיימת ב-error "reset" ולא נרשמת
   normalize(file) / toB64(data) / b64Bytes(b64) / newRid(crypto) / ilDay(date) / isEnabled(cfg) / message(code) / userMessage(code) / rateReason(code, serverText) / MSG / USER_MSG / EXT_RE — עזרים לקוראים
   message(code) = ההודעה המדויקת (מנהל / תצוגה מתקדמת). userMessage(code) = הנוסח לרישום רגיל (ui.js: !ReqAuth.isAdv()): שורה ניטרלית אחת בעברית פשוטה, בלי ״גיבוי / דרייב / מודול / השרת טרם עודכן״ ובלי פרטי תחזוקה
     (״לא ניתן להוריד כרגע — נסו שוב בעוד כמה דקות; אם הבעיה נמשכת פנו לתמיכה.״). הודעות שאומרות מתי לנסות שוב (rate_calls / rate_writes_* / rate_bytes_* / rate_new) וכן התחברות / חסימה — זהות לכולם. הקוד (error / reason) והודעת ה-result לא משתנים; הבחירה היא של הקורא
   ניסיון חוזר ל-busy: תשובת השרת "busy" (נעילת הסקריפט תפוסה — השרת מחזיר אותה לפני כל ספירת מכסה ולפני כל כתיבה) => אותה קריאה בדיוק פעם אחת נוספת, אחרי o.busyRetryMs (ברירת מחדל 2000 מ״ש; 0 = מיידי). בין שני הניסיונות נבדקים reset ו-abort
     (reset => "reset", superseded => "superseded", בלי קריאה שנייה); כשל נוסף (גם busy שוב) = כשל רגיל, ושום קוד אחר אינו נוסה שוב. הקובץ נספר פעם אחת (count / uploaded) והקריאה השנייה היא אותה העלאה ולא קובץ נוסף
   שגיאות rate / backup_full: error נשאר "rate" / "backup_full"; כשהשרת דיווח סוג מוכר, מתווסף reason ("rate_calls" / "rate_writes_hour" / "rate_writes_day" / "rate_bytes_hour" / "rate_bytes_day" / "rate_new" / "backup_full_same") וה-message הוא ההודעה הקבועה של הסוג; סוג לא מוכר — ההודעה הכללית של הקוד */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ReqBackup = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // הודעות קצרות בעברית לפי קוד שגיאה (חוזה השרת: SPEC §2). קוד לא מוכר — הודעה כללית; טקסט השרת אינו מוצג לעולם
  const GENERIC = "הגיבוי בדרייב נכשל — נסו שוב; אם זה חוזר, פנו לתמיכה.";
  const MSG = {
    network: "הגיבוי בדרייב נכשל — אין חיבור לשרת. נסו שוב.",
    timeout: "הגיבוי בדרייב נכשל — השרת לא ענה בזמן. נסו שוב.",
    bad_response: "הגיבוי בדרייב נכשל — התשובה מהשרת אינה תקינה. נסו שוב.",
    bad_action: "השרת טרם עודכן לגיבוי בדרייב — לא ניתן להוריד כרגע. פנו לתמיכה.",
    bad_rid: "הגיבוי נכשל — מזהה הבקשה אינו תקין. רעננו את הדף ונסו שוב.",
    bad_day: "הגיבוי נכשל — תאריך המכשיר נראה שגוי. בדקו את התאריך והשעה במכשיר ונסו שוב.",
    bad_file: "הגיבוי נכשל — הקובץ ריק, גדול מדי או מסוג שאינו נתמך.",
    bad_input: "הגיבוי נכשל — הקובץ לא נבנה כראוי. נסו שוב.",
    forbidden: "הגיבוי נכשל — אין הרשאה לבקשה הזו. רעננו את הדף והתחילו מחדש.",
    rate: "הגעתם למגבלת הגיבוי — נסו שוב מאוחר יותר; אם זה חוזר, פנו לתמיכה.",
    // rate / backup_full לפי הסוג שהשרת דיווח (rateReason; הטקסט עצמו נקבע כאן, לעולם לא מהשרת): מה נחסם, כמה להמתין, ומתי לפנות לתמיכה
    rate_calls: "בוצעו יותר מדי פעולות גיבוי בשעה האחרונה — המתינו עד שעה ונסו שוב.",
    rate_writes_hour: "הגעתם למגבלת הגיבוי השעתית (מספר הקבצים) — המתינו עד שעה ונסו שוב; אם זה דחוף, פנו לתמיכה.",
    rate_writes_day: "הגעתם למגבלת הגיבוי היומית (מספר הקבצים) — נסו שוב בעוד כמה שעות; אם זה דחוף, פנו לתמיכה.",
    rate_bytes_hour: "הגעתם למגבלת הגיבוי השעתית (נפח הקבצים) — המתינו עד שעה ונסו שוב; אם זה דחוף, פנו לתמיכה.",
    rate_bytes_day: "הגעתם למגבלת הגיבוי היומית (נפח הקבצים) — נסו שוב בעוד כמה שעות; אם זה דחוף, פנו לתמיכה.",
    rate_new: "נפתחו יותר מדי בקשות חדשות בשעה האחרונה — המתינו עד שעה ונסו שוב.",
    backup_full: "תיקיית הגיבוי של הבקשה מלאה — פנו לתמיכה.",
    backup_full_same: "יש יותר מדי בקשות עם אותו שם מבקש, אותו מקום ואותו תאריך — פנו לתמיכה.",   // תיקיית הגיבוי נקראת ״<שם המבקש> - <מקום> - <dd.mm.yy>״ (Code.gs backupFile: base = who - place - day; who = שדה ״שם המבקש״ או שם החשבון; מקום ותאריך נקבעים בתחילת הבקשה ואינם משתנים בעריכה) — שינוי שם האתר אינו עוזר
    backup_failed: "הגיבוי בדרייב נכשל — נסו שוב בעוד רגע.",
    backup_quota: "מכסת הדרייב של המערכת התמלאה זמנית — נסו שוב בעוד זמן מה; אם זה חוזר, פנו לתמיכה.",
    busy: "השרת עסוק — נסו שוב בעוד רגע.",
    server: "שגיאת שרת בגיבוי — נסו שוב; אם זה חוזר, פנו לתמיכה.",
    bad_request: "שגיאת שרת בגיבוי — נסו שוב; אם זה חוזר, פנו לתמיכה.",
    auth: "ההתחברות אינה תקפה — יש להתחבר מחדש.",
    expired: "פג תוקף ההתחברות — יש להתחבר מחדש.",
    blocked: "המשתמש חסום — פנו לתמיכה.",
    sub_expired: "תוקף המנוי הסתיים — יש להתחבר מחדש.",
    no_rid: "אין בקשה פעילה לגיבוי — רעננו את הדף ונסו שוב.",
    no_module: "מודול הגיבוי לא נטען — רעננו את הדף (Ctrl+F5) ונסו שוב; אם זה חוזר, פנו לתמיכה.",
    reset: "הגיבוי בוטל (התנתקות או בקשה חדשה) — נסו שוב.",
    superseded: "הבקשה שונתה בזמן הגיבוי — לחצו שוב על הפעולה.",
    internal: GENERIC
  };
  const message = code => Object.prototype.hasOwnProperty.call(MSG, code) ? MSG[code] : GENERIC;
  // הנוסח למשתמש רגיל (לא מנהל ולא תצוגה מתקדמת): שורה אחת ניטרלית — מה קרה (לא ניתן להוריד), ומה לעשות. בלי ״גיבוי / דרייב / מודול / השרת טרם עודכן / מגבלה״. פרטי התחזוקה נשארים ב-MSG (למנהל)
  const N_RETRY = "לא ניתן להוריד כרגע — נסו שוב בעוד כמה דקות; אם הבעיה נמשכת פנו לתמיכה.";
  const N_REFRESH = "לא ניתן להוריד כרגע — רעננו את הדף ונסו שוב; אם הבעיה נמשכת פנו לתמיכה.";
  const N_SUPPORT = "לא ניתן להוריד כרגע — פנו לתמיכה.";
  const USER_MSG = {
    network: "לא ניתן להוריד כרגע — אין חיבור לשרת. בדקו את החיבור ונסו שוב.",
    timeout: N_RETRY, bad_response: N_RETRY, bad_action: N_RETRY, bad_input: N_RETRY, bad_file: N_RETRY, backup_failed: N_RETRY, backup_quota: N_RETRY, server: N_RETRY, bad_request: N_RETRY, internal: N_RETRY,
    rate: "לא ניתן להוריד כרגע — נסו שוב מאוחר יותר; אם הבעיה נמשכת פנו לתמיכה.",
    busy: "לא ניתן להוריד כרגע — נסו שוב בעוד רגע.",
    bad_rid: N_REFRESH, no_rid: N_REFRESH, no_module: N_REFRESH, forbidden: N_REFRESH,
    bad_day: "לא ניתן להוריד — תאריך המכשיר נראה שגוי. בדקו את התאריך והשעה במכשיר ונסו שוב.",
    backup_full: N_SUPPORT, backup_full_same: N_SUPPORT,
    reset: "הפעולה בוטלה (התנתקות או בקשה חדשה) — נסו שוב.",
    superseded: "הבקשה שונתה בזמן ההכנה — לחצו שוב על הפעולה."
  };
  // קוד לא מוכר => הנוסח הכללי הניטרלי. קודים שאינם ב-USER_MSG ויש להם הודעה ב-MSG (מגבלות עם זמן המתנה, התחברות, חסימה) — ההודעה עצמה, זהה לכולם
  const userMessage = code => Object.prototype.hasOwnProperty.call(USER_MSG, code) ? USER_MSG[code] : Object.prototype.hasOwnProperty.call(MSG, code) ? MSG[code] : N_RETRY;
  // סוג המגבלה לפי תשובת השרת (error "rate" / "backup_full" + הודעה שלו): מפתח ב-MSG, או "" כשאין התאמה (אז ההודעה הכללית של הקוד). הטקסט של השרת משמש כאן לזיהוי בלבד ואינו מוצג אף פעם.
  // נוסחי השרת (Code.gs: backupFile, backupRate_ / backupErr_): ״פעולות גיבוי בשעה״, ״מספר הקבצים בגיבוי השעתית / היומית״, ״נפח הגיבוי השעתית / היומית״, ״בקשות חדשות בשעה״, ״תיקיית הגיבוי של הבקשה מלאה״, ״בקשות באותו שם ובאותו תאריך״
  function rateReason(code, text) {
    const t = typeof text === "string" ? text : "";
    if (code === "rate") {
      const day = /יומית|ביום/.test(t);
      if (/פעולות גיבוי/.test(t)) return "rate_calls";
      if (/מספר הקבצים/.test(t)) return day ? "rate_writes_day" : "rate_writes_hour";
      if (/נפח/.test(t)) return day ? "rate_bytes_day" : "rate_bytes_hour";
      if (/בקשות חדשות/.test(t)) return "rate_new";
    } else if (code === "backup_full") {
      if (/באותו שם/.test(t)) return "backup_full_same";
    }
    return "";
  }
  const STATUS = ["created", "same", "versioned"];
  const RID_RE = /^[a-f0-9]{16,64}$/, DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const EXT_RE = /\.(docx|kml|kmz|png|jpe?g|json|zip|txt|pdf|csv)$/;   // כמו רשימת הסיומות המותרות בשרת (SPEC §2; אותיות קטנות, כמו בשרת)
  const STABLE_RE = /\.(kml|kmz|png|jpe?g)$/;   // סוגי קבצים שהבייטים שלהם דטרמיניסטיים: מפתח הכפילות שלהם הוא תמיד גיבוב הבייטים, לא אסימון גרסה (Word / JSON / ZIP אינם דטרמיניסטיים: חותמות זמן)
  const WHO_MAX = 60, PLACE_MAX = 60, DEFAULT_TIMEOUT = 120000, DONE_MAX = 2000, BUSY_RETRY_MS = 2000;

  const isObj = x => !!x && typeof x === "object" && !Array.isArray(x);
  const isOn = cfg => !(isObj(cfg) && isObj(cfg.features) && cfg.features.backup === false);   // ברירת מחדל: פעיל (מפתח חסר = פעיל)

  // תאריך בשעון ישראל, YYYY-MM-DD (כמו ReqCore.ilToday): תאריך תחילת הבקשה בשם תיקיית הגיבוי
  function ilDay(d) {
    d = d instanceof Date && !isNaN(d.getTime()) ? d : new Date();
    const p = {};
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d).forEach(x => { p[x.type] = x.value; });
    return p.year + "-" + p.month + "-" + p.day;
  }
  // מזהה בקשה: 24 תווי hex (כמו newRid ב-ui.js); cr = אובייקט crypto (ברירת מחדל: הגלובלי)
  function newRid(cr) {
    cr = cr || (typeof crypto !== "undefined" ? crypto : null);
    const a = new Uint8Array(12);
    if (cr && cr.getRandomValues) cr.getRandomValues(a); else throw new Error("no crypto");
    return Array.from(a, x => x.toString(16).padStart(2, "0")).join("");
  }
  // אורך הבייטים המפוענחים של מחרוזת base64 (תקנית, עם ריפוד) — זהה ל-Blob.size של אותם בייטים
  function b64Bytes(b64) {
    const s = String(b64 || ""), pad = s.endsWith("==") ? 2 : s.endsWith("=") ? 1 : 0;
    return Math.max(0, Math.floor(s.length * 3 / 4) - pad);
  }
  // base64 → Uint8Array (דפדפן: atob; Node: Buffer)
  function b64ToBytes(b64) {
    const s = String(b64 || "");
    if (typeof atob === "function") { const bin = atob(s), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
    return new Uint8Array(Buffer.from(s, "base64"));
  }
  // SHA-256 (hex) של הבייטים שמקודדים ב-base64; "" כשאין crypto.subtle (הקורא נופל ל״תמיד להעלות״) או כשהחישוב נכשל — לעולם לא זורק
  async function sha256B64(b64) {
    try {
      const cr = typeof crypto !== "undefined" ? crypto : null;
      if (!cr || !cr.subtle || typeof cr.subtle.digest !== "function") return "";
      const d = new Uint8Array(await cr.subtle.digest("SHA-256", b64ToBytes(b64)));
      return Array.from(d, x => x.toString(16).padStart(2, "0")).join("");
    } catch (e) { return ""; }
  }
  function bytesToB64(bytes) {
    if (typeof btoa === "function") { let s = ""; const CH = 0x8000; for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH)); return btoa(s); }
    return Buffer.from(bytes).toString("base64");
  }
  // Blob / Uint8Array / ArrayBuffer / טקסט (UTF-8) ← base64
  async function toB64(data) {
    if (typeof data === "string") return bytesToB64(new TextEncoder().encode(data));
    if (data instanceof Uint8Array) return bytesToB64(data);
    if (data instanceof ArrayBuffer) return bytesToB64(new Uint8Array(data));
    if (data && typeof data.arrayBuffer === "function") return bytesToB64(new Uint8Array(await data.arrayBuffer()));
    const e = new Error("bad data"); e.code = "bad_input"; throw e;
  }
  // קובץ לגיבוי בצורה אחת: {name, mime, b64, token?}; זורק Error עם code "bad_input" כשחסר שם או תוכן
  async function normalize(f) {
    const bad = () => { const e = new Error("bad file"); e.code = "bad_input"; return e; };
    if (!isObj(f) || typeof f.name !== "string" || !f.name.trim()) throw bad();
    let b64 = null;
    if (typeof f.b64 === "string") b64 = f.b64.replace(/^data:[^,]*,/, "");
    else if (f.bytes != null) b64 = await toB64(f.bytes);
    else if (f.blob != null) b64 = await toB64(f.blob);
    else if (typeof f.text === "string") b64 = await toB64(f.text);
    if (!b64) throw bad();
    const o = { name: f.name, mime: typeof f.mime === "string" ? f.mime : "application/octet-stream", b64 };
    if (f.token != null) o.token = String(f.token);
    if (typeof f.bound === "boolean") o.bound = f.bound;   // רמת הקובץ גוברת על ctx.bound (למשל ערך ZIP בלי אסימון בתוך ZIP שרוב קבציו קשורים)
    return o;
  }

  const val = x => (typeof x === "function" ? x() : x);

  function create(o) {
    o = isObj(o) ? o : {};
    const call = typeof o.call === "function" ? o.call : null;
    const nowFn = typeof o.now === "function" ? o.now : () => new Date();
    const timeoutMs = typeof o.timeoutMs === "number" && o.timeoutMs > 0 ? o.timeoutMs : DEFAULT_TIMEOUT;
    const busyMs = typeof o.busyRetryMs === "number" && o.busyRetryMs >= 0 && o.busyRetryMs <= 10000 ? o.busyRetryMs : BUSY_RETRY_MS;   // ההמתנה לפני הניסיון החוזר היחיד ל-busy
    const shaFn = typeof o.sha256 === "function" ? o.sha256 : sha256B64;
    const sha = async b64 => { try { const h = await shaFn(b64); return typeof h === "string" ? h : ""; } catch (e) { return ""; } };
    let gen = 0, chain = Promise.resolve();
    const done = new Set();   // מפתחות של קבצים שכבר גובו (באותה גרסה)

    const enabledNow = () => { try { return o.enabled === undefined ? true : !!val(o.enabled); } catch (e) { return true; } };   // כשל בבדיקת הדגל — הגיבוי נשאר פעיל (נכשל סגור)
    const fail = (error, extra) => Object.assign({ ok: false, error, message: message(error), failed: [], count: 0, uploaded: 0 }, extra || {});

    // קריאה אחת לשרת עם פסק זמן; מחזיר {v} (תשובה) או {err:קוד}. לעולם לא נדחה
    function send(payload) {
      return new Promise(resolve => {
        let settled = false, t = null;
        const fin = x => { if (settled) return; settled = true; if (t) clearTimeout(t); resolve(x); };
        t = setTimeout(() => fin({ err: "timeout" }), timeoutMs);
        let p;
        try { p = Promise.resolve(call("backupFile", payload)); } catch (e) { p = Promise.reject(e); }
        p.then(v => fin({ v }), e => fin({ err: e && (e instanceof SyntaxError || /JSON|Unexpected (token|end)/i.test(String(e.message || ""))) ? "bad_response" : "network" }));
      });
    }
    // סיווג תשובה: null = הצליח; אחרת קוד שגיאה
    function classify(x) {
      if (x.err) return x.err;
      const r = x.v;
      if (!isObj(r) || typeof r.ok !== "boolean") return "bad_response";
      if (r.ok === true) return STATUS.indexOf(r.status) >= 0 ? null : "bad_response";   // הצלחה בלי סטטוס מוכר = שרת אחר / לא נכון: נכשל סגור
      return typeof r.error === "string" && r.error ? r.error : "bad_response";
    }

    async function run(files, token, ctx, gen0) {
      if (!enabledNow()) return { ok: true, count: 0, uploaded: 0, disabled: true };
      if (!Array.isArray(files)) return fail("bad_input");
      if (!call) return fail("network");
      if (!files.length) return { ok: true, count: 0, uploaded: 0 };
      const c = isObj(ctx) ? ctx : {};
      const names = files.map(f => (isObj(f) && typeof f.name === "string" ? f.name : ""));
      // abort: הבקשה שהקובץ שייך לה השתנתה בזמן שההעלאה חיכתה בתור — מדלגים (לא נשלח דבר) והקורא מדווח. פונקציה שזורקת = מדלגים (נכשל סגור)
      const aborted = () => { if (typeof c.abort !== "function") return false; try { return !!c.abort(); } catch (e) { return true; } };
      if (aborted()) return fail("superseded", { failed: names });
      // מזהה / שם / יום: כפי שנקבעו בלחיצה (ctx.rid) — ensureRid אינו נקרא (ולכן אינו מטביע מזהה חדש בהעלאה מאוחרת). בלי ctx.rid — הקורא הישן: ensureRid / who / day נקראים עכשיו
      let rid = "", who = "", place = "", day = "";
      try {
        if (typeof c.rid === "string" && c.rid) { rid = c.rid; who = String(c.who == null ? "" : c.who); place = String(c.place == null ? "" : c.place); day = String(c.day || "") || ilDay(nowFn()); }
        else { rid = String((await val(o.ensureRid)) || ""); who = String((await val(o.who)) || ""); place = String((await val(o.place)) || ""); day = String((await val(o.day)) || "") || ilDay(nowFn()); }
      } catch (e) { return fail("no_rid"); }
      who = Array.from(who.replace(/\s+/g, " ").trim()).slice(0, WHO_MAX).join("");
      place = Array.from(place.replace(/\s+/g, " ").trim()).slice(0, PLACE_MAX).join("");   // המקום בשם התיקייה (ריק — בלעדיו): ״<שם המבקש> - <מקום> - <תאריך>״
      if (!rid) return fail("no_rid", { failed: names });
      if (!RID_RE.test(rid)) return fail("bad_rid", { failed: names });
      if (!DAY_RE.test(day)) return fail("bad_day", { failed: names });
      const tok = token == null ? "" : String(token);
      let covered = 0, uploaded = 0;
      for (let i = 0; i < files.length; i++) {
        const rest = names.slice(i), part = () => ({ count: covered, uploaded });
        if (gen !== gen0) return fail("reset", Object.assign({ failed: rest }, part()));
        let f;
        try { f = await normalize(files[i]); } catch (e) { return fail("bad_input", Object.assign({ failed: rest }, part())); }
        if (!EXT_RE.test(f.name)) return fail("bad_file", Object.assign({ failed: rest }, part()));
        // מפתח הכפילות: אסימון גרסה רק לקובץ לא-דטרמיניסטי שהקורא הוכיח שהאסימון שלו קשור לתוכן; אחרת גיבוב הבייטים בפועל (אין גיבוב — אין מפתח: תמיד מעלים)
        const ftok = f.token != null ? f.token : tok, bound = typeof f.bound === "boolean" ? f.bound : c.bound === true;
        let kp = null;
        if (!STABLE_RE.test(f.name) && bound && ftok !== "") kp = "t\u0001" + ftok;
        else { const h = await sha(f.b64); if (h) kp = "h\u0001" + h; }
        const key = kp === null ? null : [rid, f.name, kp].join("\u0001");
        if (key !== null && done.has(key)) { covered++; continue; }
        if (gen !== gen0) return fail("reset", Object.assign({ failed: rest }, part()));
        if (aborted()) return fail("superseded", Object.assign({ failed: rest }, part()));
        const payload = { rid, who, day, name: f.name, mime: f.mime, b64: f.b64 };
        if (place) payload.place = place;   // רק כשיש (שרת שטרם עודכן מתעלם משדה לא מוכר; קורא בלי מקום — המטען כמו קודם)
        let sres = await send(payload), code = classify(sres);
        // busy (נעילת הסקריפט תפוסה; השרת מחזיר אותה לפני כל ספירת מכסה וכל כתיבה): אותה קריאה פעם אחת נוספת אחרי ~2 שנ׳. בין הניסיונות — reset / abort מכובדים; שום קוד אחר אינו נוסה שוב, ושני כשלונות = כשל רגיל
        if (code === "busy" && gen === gen0) {
          await new Promise(res => setTimeout(res, busyMs));
          if (gen !== gen0) return fail("reset", Object.assign({ failed: rest }, part()));
          if (aborted()) return fail("superseded", Object.assign({ failed: rest }, part()));
          sres = await send(payload); code = classify(sres);
        }
        if (gen !== gen0) return fail("reset", Object.assign({ failed: rest }, part()));   // התנתקות באמצע: התוצאה לא נרשמת
        if (code) {
          // rate / backup_full: הקוד (error) נשאר כפי שהשרת דיווח; reason + message מפרטים איזו מגבלה (הודעה קבועה בעברית — לא טקסט השרת)
          const reason = rateReason(code, isObj(sres.v) ? sres.v.message : "");
          return fail(code, Object.assign({ failed: rest }, part(), reason ? { reason, message: message(reason) } : {}));
        }
        if (key !== null) { if (done.size >= DONE_MAX) done.clear(); done.add(key); }
        covered++; uploaded++;
      }
      return { ok: true, count: covered, uploaded };
    }

    function backupFiles(files, token, ctx) {
      const gen0 = gen;
      const p = chain.then(() => run(files, token, ctx, gen0)).catch(() => fail("internal"));   // תור אחד: העלאות טוריות, וקריאה שנייה על אותו קובץ רואה את תוצאת הראשונה
      chain = p.then(() => undefined, () => undefined);
      return p;
    }
    function reset() { gen++; done.clear(); }
    return { backupFiles, reset, state: () => ({ done: done.size, gen }) };
  }

  return { create, normalize, toB64, b64Bytes, b64ToBytes, sha256B64, newRid, ilDay, isEnabled: isOn, message, userMessage, rateReason, MSG, USER_MSG, GENERIC, EXT_RE, RID_RE, BUSY_RETRY_MS };
});
