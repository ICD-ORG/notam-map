/* © 2026 הארגון הישראלי לרחפנים (ICD) — כל הזכויות שמורות · © 2026 Israel Drone Organization (ICD) — All rights reserved · LICENSE */
/**
 * שרת בקשות הטיסה של הארגון הישראלי לרחפנים — Google Apps Script (רץ בחשבון של הבעלים).
 *  - התחברות נפרדת בשם משתמש וסיסמה (לא קשורה לשער חברי האתר).
 *  - ניהול משתמשים: הוספה, חסימה/ביטול חסימה, איפוס סיסמה, החלפת סיסמה עצמית, מחיקה — הכול נאכף כאן, בשרת, בכל קריאה.
 *  - שמירת קבצי הבקשה (Word, KML, תמונות) בדרייב, בתיקייה "<שם המבקש> - <מקום> - <תאריך הבקשה dd.mm.yy>" שנפרדת לפי סוג החשבון: "הארגון" (בקשות הארגון), "מטיסים/<משתמש>" (בקשות מטיסים עצמאיים).
 *  - הפרדה בין חשבון ארגוני (org=true: מנהלים, ומשתמשים שהמנהל הוסיף ידנית) לבין מטיס עצמאי (org=false: נרשם עם כרטיס): הארגון שולח בשם הארגון, מטיס שולח בשם הגורם שהצהיר עליו.
 *  - יומן בקשות: מי שמר ושלח מה ומתי (קובץ _יומן בקשות.json בתיקיית הבקשות), עם סוג כל בקשה (kind) — המנהל רואה את כולם.
 *  - שליחה במייל, עם הקבצים מהתיקייה: למשרד נוטאם (הכתובות הקבועות מפמ"ת א-11 סעיף 6(א) בלבד) או רק למבקש עצמו.
 *    המבקש = המשתמש המחובר, בכתובת המייל ששמורה אצלו (נרשמה ואומתה בקוד). כתובת הארגון (CFG.ADMIN_COPY_TO) מקבלת עותק: סמוי (BCC) ממטיס עצמאי, גלוי (CC) מחשבון ארגוני בכל שליחה (חיה, בדיקה ו״לעצמי״; אם אינה כתובת המשתמש עצמו).
 *  - "הבקשות שלי" (myRequests), טעינת בקשה שנשמרה (getRequest) ושמירת דוח בדיקה חוזרת בתת-תיקייה של הבקשה (saveRecheck) — פעולות נוספות בלבד, השמירה והשליחה אינן משתנות.
 *  - גיבוי מלא (backupFile): כל קובץ שהדף בונה ומורידים (Word, KML, תמונות, JSON, ZIP, דוחות…) נשמר גם בעץ גיבוי נפרד בדרייב — "גיבוי 01012027" ← "רישום בקשות טיסה" ← "<שם המבקש> - <מקום> - <dd.mm.yy>" לכל בקשה (אותו שם כמו תיקיית הבקשה).
 *    העץ נוצר לצד תיקיית הבקשות (תחת CFG.BACKUP_PARENT_FOLDER_ID אם הוגדר, ואחרת תחת תיקיית האב שלה — והוא יורש את השיתוף שלה: חובה לבדוק בפריסה, ראו README), לא בתוכה: שמירה, שליחה, "הבקשות שלי" ובדיקה חוזרת לא מגיעות אליו, שום מייל לא מצרף ממנו קובץ, ומטיס לא מקבל ממנו מזהה או קישור ולא יכול לקרוא, לרשום או למחוק בו דבר.
 *    גרסאות נשמרות (קובץ ששונה מקבל "(גרסה N)" ולא נדרס), בייטים זהים לא נכתבים פעמיים (גיבוב sha256), ושום דבר לא נשלח לפח ולא נמחק. תיקיית הבקשה נמצאת לפי ה-rid (זיכרון במטמון וב-Script Properties, מאומת מול הדרייב), ועלות כל קריאה חסומה מפני שהיא רצה תחת נעילת הסקריפט הכללית. פריסת השרת צריכה להקדים את פרסום הדף (שרת שלא נפרס מחדש מחזיר bad_action והדף לא מוריד).
 * התקנה: ראו apps-script/README.md. הקוד אינו מכיל סיסמאות או מזהים סודיים; הם נשמרים ב-Script Properties בלבד.
 */

var CFG = {
  APP: 'icd-flight-requests',
  ROOT_FOLDER_ID: '1930z-meY-gWRZAJm8Ksn03eMcf0tDSFe',   // "בקשות טיסה באפליקציה" בדרייב של הבעלים (מסונכרנת לכונן J: במחשב). עד 19.12.2026 הייתה כאן התיקייה הישנה 1UvfFhmCau9P_mbfhSFP2AmOHMbvkVbtL ("בקשות סגירה אווירית — מערכת אוטומטית") — החזרתה מחזירה את ההתנהגות הקודמת
  TOKEN_HOURS: 8,
  MIN_PASS: 10,
  MAX_FAILS: 5,            // ניסיונות כושלים לפני נעילה
  LOCK_MINUTES: 15,
  HASH_ROUNDS: 200,
  MAX_FILE_B64: 9 * 1024 * 1024,   // תקרת קובץ בודד אחרי קידוד base64
  // פמ"ת פנים ארצי א-11 (עדכון 1/26), סעיף 6(א): "יש להגיש בקשה לסגירה אווירית למשרד נוטאם בכתובות המייל הבאות:
  // notamoffice@iaa.gov.il, nofm@iaa.gov.il על גבי טופס כמפורט בנספח ג'". הנמענים קבועים כאן ואינם מתקבלים מהדפדפן.
  MAIL_TO: ['notamoffice@iaa.gov.il', 'nofm@iaa.gov.il'],
  SENDER_NAME: 'הארגון הישראלי לרחפנים - ICD',   // שם השולח בכל מיילי הארגון: חשבון ארגוני, ומיילי מערכת (קודי הרשמה, הזמנות, סיכומי הודעה על טיסה, תזכורות). אינו שם הגורם המבקש בטופס (org_defaults.name ב-config.json)
  // שם השולח במייל של מטיס עצמאי = שם הגורם המבקש שהצהיר עליו (מנוקה, עד SENDER_MAX תווים) + הסיומת הקבועה הזו, שנועדה למנוע התחזות לרשות או לגוף אחר.
  // בלי שם בבקשה: displayName השמור (מ-Wix), ובלי גם אותו: SENDER_FALLBACK
  SENDER_SUFFIX: ' — דרך מערכת בקשות הטיסה',
  SENDER_FALLBACK: 'מטיס',
  SENDER_MAX: 60,
  // כתובת הארגון: מקבלת עותק מכל שליחה (סמוי ממטיס עצמאי, גלוי מחשבון ארגוני בשליחה חיה) והיא "המבקש" של חשבון ארגוני בלי כתובת שמורה. מפורשת — לא תלויה בבעל הסקריפט.
  // ריקה/לא תקינה: נופלים לכתובת הבעלים (Session.getEffectiveUser). אם גם היא לא ידועה — השליחה נכשלת סגור (no_owner). לעולם לא מוחזרת ללקוח אלא לחשבון ארגוני.
  ADMIN_COPY_TO: 'office@icd.org.il',
  // כתובת התמיכה שמוצגת למטיסים בגוף המיילים (זהה ל-support_email ב-config.json). כתובת הארגון עצמה לעולם לא מודפסת למטיס
  SUPPORT_EMAIL: 'info@icd.org.il',
  // לוגו הארגון בראש מיילים למטיסים (תמונה שמתארחת ב-Wix — אותה תמונה כמו בלוגו של המפה) והקישור שהוא פותח. https בלבד; ריק = בלי לוגו
  SITE_URL: 'https://www.icd.org.il',
  LOGO_URL: 'https://static.wixstatic.com/media/3ae480_bd1aa7403fb5415ca03a36a0b07933b3~mv2.png/v1/crop/x_230,y_546,w_6464,h_3101/fill/w_300,h_144,al_c,q_95/logo%20new22-07.png',
  // תיקיות הדרייב החדשות מתחת ל-ROOT_FOLDER_ID: בקשות ארגוניות ב-ORG_FOLDER_NAME, בקשות מטיסים ב-PILOTS_FOLDER_NAME/<שם המשתמש>. נוצרות לפי דרישה; תיקיות בקשה ישנות (ישירות תחת התיקייה הראשית) נשארות במקומן
  ORG_FOLDER_NAME: 'הארגון',
  PILOTS_FOLDER_NAME: 'מטיסים',
  // הגבלת קצב שעתית בשני דליים נפרדים: 'o' = שליחה חיה למשרד נוטאם (בקשה אמיתית), 'c' = עותקים ("שלח רק לעצמי", וגם "שלח למשרד" במצב בדיקה שנשלח למבקש בלבד).
  // כך עיון בעותקים (הפעולה השכיחה ביותר) לא חוסם שליחה אמיתית — לא של אותו מטיס ולא של אחרים. אלה תקרות קצב בלבד; מכסת המיילים היומית של גוגל נבדקת בנפרד (MAIL_QUOTA_RESERVE).
  // חשבון ארגוני (org) פטור מהתקרות הכוללות (..._ALL) ומהרזרבה — כדי שמטיסים לא ירעיבו את הארגון — אך לא מהתקרות האישיות; שליחותיו עדיין נספרות בסך הכול.
  MAX_OFFICE_PER_HOUR: 10,       // שליחות חיות למשרד נוטאם — לכל משתמש בנפרד
  MAX_OFFICE_PER_HOUR_ALL: 60,   // ... ובסך הכול לכל המערכת
  MAX_COPIES_PER_HOUR: 10,       // עותקים (לעצמו / בדיקה) — לכל משתמש בנפרד
  MAX_COPIES_PER_HOUR_ALL: 120,  // ... ובסך הכול לכל המערכת (לא נמוכה מ-60: עיון בעותקים הוא הפעולה השכיחה, ומאה מטיסים לא אמורים לחסום זה את זה)
  MAX_SEND_ATTEMPTS_PER_HOUR: 40, // ניסיונות שליחה שהגיעו עד MailApp (גם כושלים) לכל משתמש — שליחה שנכשלה אינה צורכת את הדליים למעלה, אבל לולאת ניסיונות לא תציף את היומן
  MAIL_QUOTA_RESERVE: 20,        // רזרבה במכסת המיילים היומית של גוגל (נמענים) שעותקים אינם צורכים — כדי שהשליחה האמיתית למשרד וקודי ההרשמה לא יורעבו
  FEATURES: ['sendTarget', 'orgSplit', 'advView', 'myRequests', 'recheck', 'mailSkipsCoord', 'clientLog'],      // יכולות שהשרת מדווח עליהן ללקוח (שרת ישן לא מדווח — והלקוח משבית "שלח רק לעצמי"; בלי orgSplit הלקוח גוזר את סוג החשבון מ-role ואינו שולח שם שולח; בלי advView אין שדה adv והלקוח נשאר עם ברירת המחדל לפי סוג החשבון; בלי myRequests אין "הבקשות שלי" (myRequests/getRequest); בלי recheck אין בדיקה חוזרת (saveRecheck); בלי mailSkipsCoord הלקוח אינו שומר את טופס התיאומים בתיקיית הבקשה — כי שרת ישן היה מצרף אותו למייל למשרד נוטאם (folderFiles_ מדלג עליו רק בשרת החדש))
  MAX_MAIL_BYTES: 24 * 1024 * 1024,
  LOG_NAME: '_יומן בקשות.json',
  LOG_MAX: 2000,           // יעד רך: מעבר לכך נמחקות רק הישנות ביותר שלא נשלחו חי ולא נגעו בהן LOG_KEEP_DAYS ימים; כשהכול מוגן היומן פשוט גדל
  LOG_KEEP_DAYS: 30,       // בקשה שלא נשלחה חי ושונתה/נשלחה לעצמה בתקופה הזו לעולם אינה נמחקת בגיזום (של אף משתמש)
  MAX_NEW_FOLDERS_PER_HOUR: 30,  // תקרת תיקיות בקשה חדשות למשתמש בשעה — מונע הצפה של הדרייב והיומן
  // --- תקרות אחסון (saveFile / saveBegin): מטיס אחד לא ממלא את הדרייב של הבעלים, לא מנפח את היומן ולא מאט את השרת (נעילת הסקריפט) לאחרים. מנהל פטור מהמכסות האישיות (לא מהתקרות לתיקייה).
  MAX_FOLDER_FILES: 12,          // קבצי בקשה (Word, KML, תמונות, JSON) בתיקייה אחת — הלקוח כותב עד 9 (Word, KML, 4 תמונות, JSON, נוהל סיכונים SORA וטופס תיאומים); סימוני "נשלח — ....txt" אינם נספרים
  MAX_FOLDER_BYTES: 24 * 1024 * 1024,   // נפח כולל של קבצי הבקשה בתיקייה — לא מעל תקרת המייל (MAX_MAIL_BYTES): בקשה גדולה יותר לא תישלח בכל מקרה
  // הדף מעלה לדרייב אוטומטית בכל פעם שהבקשה הופכת מוכנה (saveBegin + 7-8 קבצים + saveEnd, ושמירה חוזרת מוחקת את הקודמים — הקבצים בתיקייה לא מצטברים), ולכן נפח השעה והיום מוגדר לפי מחזורים:
  // מחזור שמגיע לתקרת התיקייה (24MB, המקסימום האפשרי) × 5 מחזורים × 3 בקשות בשעה = 360MB ≤ 400MB; ו-10 בקשות × 4 מחזורים ביום = 960MB ≤ 1000MB. (בגודל טיפוסי, כ-10–15MB למחזור: ארבע תמונות 1280×960 + Word + KML, אלה 26–40 מחזורים בשעה)
  MAX_UPLOAD_BYTES_PER_HOUR: 400 * 1024 * 1024,   // בייטים שנכתבו בשעה לכל משתמש (נמדדים בכתיבה, לא בנפח שנשמר: גרסה ישנה שנזרקה לאשפה עדיין תופסת מקום בדרייב)
  MAX_UPLOAD_BYTES_PER_DAY: 1000 * 1024 * 1024,   // ... וביום (שעון ישראל) לכל משתמש
  MAX_OPEN_REQUESTS_PER_USER: 60, // בקשות של משתמש שלא נשלחו חי ושנגעו בהן ב-LOG_KEEP_DAYS הימים האחרונים — מעבר לכך אין תיקייה חדשה (בקשה שנשלחה חי משחררת מקום)
  MAX_SENT_PER_REQUEST: 100,     // רשומות שליחה בבקשה אחת ביומן; מעבר לכך נמחקות הישנות ביותר שאינן שליחה חיה
  // --- שלב ב׳: "הבקשות שלי" (myRequests, getRequest) ובדיקה חוזרת (saveRecheck). כל הקריאות רצות תחת נעילת הסקריפט הכללית, ולכן קטנות וחסומות: myRequests נבנית מהיומן בלבד (בלי קריאת דרייב לכל שורה),
  // getRequest קוראת קובץ אחד קטן, saveRecheck מפענחת קובץ אחד קטן. בדיקה חוזרת נכתבת בתת-תיקייה של תיקיית הבקשה (לא בתיקייה עצמה: שם היא הייתה מצורפת למייל ונספרת בתקרות הקבצים)
  MAX_MYREQ_ROWS: 50,            // שורות ב"הבקשות שלי" (החדשות ביותר)
  MAX_MYREQ_ROWS_ADMIN: 100,     // ... למנהל (כולל all / user)
  MAX_MYREQ_PER_HOUR: 60,        // קריאות myRequests בשעה לכל משתמש
  // --- יומן תקלות מהדף (clientLog): הדף מדווח שהכנת טיוטה / שליחה / שמירה נכשלה — כדי שהסיבה תהיה גלויה לבעל המערכת בלי לשאול את המטיס מה הוצג לו. שורה לכל תקלה בקובץ טקסט אחד בתיקייה הראשית
  CLIENT_LOG_NAME: '_יומן תקלות בדף.txt',
  MAX_CLIENT_LOGS_PER_HOUR: 30,  // דיווחים בשעה לכל משתמש (מעבר לכך מתעלמים בשקט)
  CLIENT_LOG_MAX_CHARS: 60000,   // גודל הקובץ: כשחורגים נמחקות השורות הישנות
  MAX_RECORD_BYTES: 600000,      // גודל מרבי של קובץ "נתוני הבקשה" ש-getRequest מוכנה לקרוא (תחת הנעילה)
  MAX_RECORD_SCAN_FILES: 80,     // כמה קבצים בתיקיית הבקשה getRequest סורקת בחיפוש קובץ נתוני הבקשה (תיקייה מנופחת לא נסרקת עד הסוף)
  MAX_RECORD_READS_PER_HOUR: 30, // קריאות getRequest בשעה לכל משתמש (מנהל פטור)
  RECHECK_FOLDER_NAME: 'בדיקות חוזרות',   // תת-התיקייה (בתוך תיקיית הבקשה) שבה נשמרים דוחות הבדיקה החוזרת; נוצרת לפי דרישה
  MAX_RECHECK_B64: 3 * 1024 * 1024,        // תקרת דוח בדיקה חוזרת אחד אחרי קידוד base64
  MAX_RECHECKS_PER_REQUEST: 20,            // דוחות בדיקה חוזרת לבקשה אחת
  MAX_RECHECK_FOLDER_BYTES: 16 * 1024 * 1024,   // נפח כולל של תת-התיקייה
  MAX_RECHECK_SAVES_PER_HOUR: 10,          // שמירות בדיקה חוזרת בשעה לכל משתמש (מנהל פטור); בנוסף נספרות בתקציבי ההעלאה (MAX_UPLOAD_BYTES_PER_HOUR / PER_DAY)
  // --- גיבוי מלא (backupFile). עץ נפרד לצד תיקיית הבקשות (תחת ההורה הראשון של ROOT_FOLDER_ID, ובלעדיו תחת שורש הדרייב של הבעלים) — לעולם לא בתוכה, ולכן requestFolder_ דוחה אותו (bad_folder בכל פעולת בקשה).
  // כל הקבועים כאן "נדיבים אבל סופיים": מטיס רגיל לא מתקרב אליהם; הם נועדו לעצור לולאה או התעללות לפני שהדרייב של הבעלים מתמלא. מנהל פטור מתקרות הקצב והתקציבים האישיים — לא מתקרות התיקייה.
  BACKUP_FOLDER_NAME: 'גיבוי 01012027',         // תיקיית הגיבוי (נוצרת לפי דרישה, ללא כפילויות; תיקייה שבפח מדולגת)
  BACKUP_REGISTRY_NAME: 'רישום בקשות טיסה',     // בתוכה: תיקייה לכל בקשה, "<שם המבקש> - <מקום> - <dd.mm.yy>" (שם מתנגש: " (2)", " (3)"…)
  BACKUP_WHO_MAX: 60,             // אורך שם המבקש בשם התיקייה (אחרי ניקוי); ריק — שם החשבון המחובר
  BACKUP_PLACE_MAX: 60,           // אורך המקום בשם התיקייה (אחרי ניקוי); ריק (לקוח ישן, או בקשה בלי מקום) — השם בלי מקום
  BACKUP_DAYS_BACK: 3,            // התאריך (day) מותר עד כך ימים אחורה ...
  BACKUP_DAYS_FWD: 1,             // ... ועד כך ימים קדימה, לפי שעון ישראל — בקשה שהתחילה לפני חצות ממשיכה אחריו, ותאריך שרירותי נדחה (bad_day)
  BACKUP_PARENT_FOLDER_ID: '',    // ריק = ההורה הראשון של ROOT_FOLDER_ID (ובלעדיו שורש הדרייב). אחרת: מזהה תיקייה פרטית של הבעלים שבה ייווצר עץ הגיבוי — חייבת להיות מחוץ לעץ הבקשות (ROOT_FOLDER_ID ומה שבתוכו) ולא משותפת מעבר לבעלים; ראו README, "בדיקת שיתוף" — הדבקת Code.gs חדש מאפסת אותו לריק: אם הגדרתם, מחזירים (README, "עדכון גרסת השרת", שלב 4)
  // החיפוש לפי שם מתבצע רק כשהבקשה אינה זכורה (ראו BACKUP_MEMO_*), ומוגבל: לכל שם עד BACKUP_MAX_SAME_NAME תיקיות נבדקות, ועד BACKUP_MAX_CANDIDATES+1 שמות — כלומר לכל היותר (BACKUP_MAX_CANDIDATES+1)*(1+BACKUP_MAX_SAME_NAME) קריאות דרייב
  BACKUP_MAX_CANDIDATES: 20,      // חיפוש תיקיית הבקשה: "<שם>", "<שם> (2)"… עד כך שמות, ואחריהם שם שנגזר מה-rid ("<שם> [<8 תווים>]") — בלי סריקת הרישום כולו
  BACKUP_GAP_TOLERANCE: 2,        // שמות חסרים ברצף שמותר לחצות בחיפוש לפני שעוצרים: תיקייה שנזרקה לפח באמצע הרצף ("<שם> (3)") אינה מסתירה את "<שם> (4)". הבקשה החדשה נוצרת בשם החסר הראשון
  BACKUP_MAX_SAME_NAME: 3,        // כמה תיקיות באותו שם נבדקות (לפי התיאור) בחיפוש — תקרה לכמות הקריאות
  BACKUP_VERSION_PROBES: 5,       // מספר גרסה: מונה התיקייה + 1, ובדיקת פנוי עד כך פעמים; אחר כך מעבר אחד על רשימת הקבצים (חסום) — לא סריקה מ-1
  BACKUP_MAX_FILES: 300,          // קבצים (כל הגרסאות) בתיקיית גיבוי אחת של בקשה
  BACKUP_MAX_BYTES: 400 * 1024 * 1024,           // נפח כולל (כל הגרסאות) בתיקיית גיבוי אחת של בקשה
  BACKUP_MAX_NEW_FOLDERS_PER_HOUR: 60,           // חיפושי שם בשעה לכל משתמש (מנהל פטור) = בקשות חדשות, וגם בקשות ישנות שרשומת הזיכרון שלהן נגרעה; כתיבה לבקשה זכורה אינה נספרת. חיפוש שם הוא החלק היקר (עד כ-99 קריאות דרייב תחת הנעילה), ולכן זו תקרה קשיחה עליו; מי שמיצה אותה (או את תקציב הכתיבות / הנפח), ובקשתו אינה זכורה, נדחה (rate) לפני החיפוש
  // תקציב נפח הגיבוי האישי (נפרד מ-MAX_UPLOAD_BYTES_PER_*, שאותו הוא אינו צורך): נספרים רק בייטים שנכתבו בפועל (קובץ זהה שכבר גובה — לא). מנהל פטור. גבוה ב-50% מתקציב השמירה בבקשה, כי הגיבוי מקבל גם קבצים שאינם נשמרים בתיקיית הבקשה (דוח SORA, ZIP, בדיקה חוזרת)
  BACKUP_MAX_BYTES_PER_HOUR: 600 * 1024 * 1024,
  BACKUP_MAX_BYTES_PER_DAY: 1500 * 1024 * 1024,
  // קצב (לא נפח), לכל משתמש; מנהל פטור. כל קריאה לשרת רצה תחת נעילת הסקריפט הכללית ועלולה לעלות עד כעשר קריאות דרייב (דחייה — 0 עד 4, חיפוש שם — עד כ-99; ראו backupFile), ולכן גם קריאה ש"אינה עושה כלום" (same / forbidden / חיפוש בלבד) נספרת — אחרת לולאה אחת הייתה מרעיבה את כל המטיסים ("השרת עסוק").
  // מחזור הורדה אחד של בקשה הוא כ-8-14 קריאות (Word, KML, 4 תמונות, JSON, ZIP, SORA): 300 קריאות בשעה הן 20+ מחזורים — נדיב, אך סופי. כתיבות (קובץ חדש או גרסה) נספרות בנפרד מהבייטים: אלפי קבצים זעירים לא עוברים את תקרות הנפח
  BACKUP_MAX_CALLS_PER_HOUR: 300,    // כל קריאת backupFile שעברה אימות, בכל תוצאה (גם bad_*, same, forbidden)
  BACKUP_MAX_WRITES_PER_HOUR: 200,   // כתיבות בפועל (created / versioned) בשעה
  BACKUP_MAX_WRITES_PER_DAY: 1000,   // ... וביום (שעון ישראל)
  // זיכרון rid ← מזהה תיקיית הבקשה (CacheService ל-6 שעות, וגם Script Properties — קטן, חסום וגזום): הקריאה הבאה מאמתת את המזהה (getFolderById + ה-rid בתיאור) ולא מחפשת לפי שם.
  // כך גם אינדקס החיפוש של דרייב, שמתעדכן באיחור של שניות, לא יוצר תיקיית בקשה כפולה; ו"הבקשה" היא ה-rid — לא השם
  BACKUP_MEMO_MAX: 100,              // רשומות ב-Script Properties (מאפיין אחד, עד 9KB; כ-65 בייטים לרשומה). מעבר לכך נגרעות הישנות ביותר
  BACKUP_MEMO_DAYS: 7,               // רשומה שלא נכתבה מחדש כל כך הרבה זמן נגרעת בכתיבה הבאה
  // --- מנוי מטיס מסחרי: כרטיס "בקשת אישורי טיסה" באתר הארגון (Wix Events). הרשמה רק למי שיש לו הזמנה ששולמה בפועל.
  WIX_SITE_ID: '29dca6d8-08d4-4679-a6e5-c5f4f3317d90',        // icd.org.il
  WIX_EVENT_ID: 'fbcb2cc1-4dc7-4545-b9d5-08febf9f8153',       // האירוע "בקשת אישורי טיסה"
  // כל הכרטיסים שמזכים בגישה: "בקשת אישורי טיסה", ו"כרטיס מיוחד" של מפעיל אווירי — למוסדות ציבוריים ולמטיס מסחרי. כרטיס ששולם בכל אחד מהם פותח חשבון ומאריך תקופה.
  WIX_EVENT_IDS: ['fbcb2cc1-4dc7-4545-b9d5-08febf9f8153', '9b5e4d48-22b3-4003-b2a3-5a6ceb92963b', '8fe82968-fac8-41d5-be67-f69947cdb815', '2efd7cdc-03d9-43bf-ba25-0dfac5d5bec5'],
  // מי מהכרטיסים פותח את האפליקציה החדשה ״הודעה על טיסה״ (ולא את מערכת בקשות הטיסה): שני כרטיסי המפעיל האווירי, וכרטיס השנתי לניסיון שהסתיים (TRIAL_EVENT_ID). "בקשת אישורי טיסה" נשאר למערכת בקשות הטיסה בלבד.
  WIX_NOTICE_EVENT_IDS: ['9b5e4d48-22b3-4003-b2a3-5a6ceb92963b', '8fe82968-fac8-41d5-be67-f69947cdb815', '2efd7cdc-03d9-43bf-ba25-0dfac5d5bec5'],
  VALID_MONTHS_BY_EVENT: {},    // חריג לפי אירוע (eventId → מספר חודשים). ברירת מחדל: VALID_MONTHS
  RENEW_URL: 'https://www.icd.org.il/events-1/bqst-yswry-tysh',
  // כתובת החידוש לפי הכרטיס האחרון של המטיס (eventId → כתובת https). ברירת מחדל: RENEW_URL. אותו דפוס כתובת כמו RENEW_URL (events-1/<slug>); לאמת בדפדפן לפני העלייה לאוויר
  RENEW_URL_BY_EVENT: {
    '9b5e4d48-22b3-4003-b2a3-5a6ceb92963b': 'https://www.icd.org.il/events-1/krtys-mywhd-lmtys-mshry-1',
    '8fe82968-fac8-41d5-be67-f69947cdb815': 'https://www.icd.org.il/events-1/krtys-mywhd-lmtys-hhwbb-1',
    '2efd7cdc-03d9-43bf-ba25-0dfac5d5bec5': 'https://www.icd.org.il/events-1/mnwy-snty-plyqzyyt-hwdh-l-tysh'
  },
  APP_URL: 'https://icd-org.github.io/notam-map/members-k38p/requests/',      // דף בקשות הטיסה (הקישור בהודעת הברוכים-הבאים)
  TRIAL_EVENT_ID: '2efd7cdc-03d9-43bf-ba25-0dfac5d5bec5',           // כרטיס המנוי השנתי להודעה על טיסה (150 ₪, נוצר ב-Wix; נמצא גם ב-WIX_EVENT_IDS ו-RENEW_URL_BY_EVENT)
  INVITE_CODE_HOURS: 72,         // תוקף הקוד שבמייל ההזמנה (שעות); קוד שנשלח בהרשמה עצמית נשאר CODE_TTL_MIN
  INVITE_MONTHS: [1, 2, 3],      // משכי הטבה שהמנהל יכול לבחור (חודשים). הספירה מתחילה ברגע ההרשמה בפועל
  INVITE_VALID_DAYS: 30,         // הזמנה שלא נוצלה תוך כך פגה (אפשר לשלוח שוב)
  NOTICE_BUY_URL: 'https://www.icd.org.il/events-1/mnwy-snty-plyqzyyt-hwdh-l-tysh',            // דף הכרטיס השנתי של ״הודעה על טיסה״ (150 ₪) באתר — לשם מוביל הלחצן באפליקציה, ובו מפנות ההודעות למטיס בהטבה. ריק = הלחצן מוסתר
  INVITE_RESEND_SEC: 60,         // הזמנה חוזרת לאותה כתובת — לא לפני שחלפה דקה (מניעת הצפה)
  NOTICE_PER_HOUR: 6,           // הודעות על טיסה לשעה לכל מטיס (CacheService)
  ENDED_NOTICE_DAYS: 14,        // הודעת "התקופה הסתיימה" נשלחת פעם אחת, ובתוך חלון הזה אחרי הסיום (לא למנויים שפקעו מזמן)
  AUTO_INVITE_MAX: 40,          // הזמנות אוטומטיות לבעלי כרטיס ״הודעה על טיסה״ בריצה יומית אחת (השאר ביום הבא) — מגן על מכסת המיילים
  // --- וואטסאפ (Meta Cloud API). כבוי כברירת מחדל. ההפעלה: Script Properties — WA_TOKEN, WA_PHONE_ID, WA_MODE ('off' | 'test' | 'live'), WA_TEST_TO (מספר בדיקה, למצב test). המפתח לעולם לא בקוד ולא ביומן.
  WA_API_VERSION: 'v21.0',
  WA_LANG: 'he',
  WA_TEMPLATES: { welcome: 'icd_pilot_welcome', remind: 'icd_pilot_remind', ended: 'icd_pilot_ended', summary: 'icd_flight_summary' },
  REQUIRE_MEMBER: true,         // הרוכש חייב להיות חבר רשום באתר (להזמנה memberId)
  VALID_MONTHS: 12,             // כל כרטיס ששולם מזכה בתקופה הזו, מיום הרכישה (ובחידוש מוקדם — מתווסף לסוף התקופה הנוכחית)
  REMIND_DAYS: [30, 3],         // תזכורות: חודש לפני הסיום, ו-3 ימים לפני
  CODE_TTL_MIN: 15, CODE_MAX_TRIES: 5,
  CODE_FAIL_MAX: 10, CODE_FAIL_HOURS: 6,   // ניחושי קוד שגויים לכתובת מצטברים בין קודים: אחרי CODE_FAIL_MAX כשלונות מושהית ההרשמה לכתובת (בשקט) עד שחלון CODE_FAIL_HOURS חולף
  // --- הרשמה (regStart, ללא התחברות). כל שער כאן זהה לכל כתובת: אסור שתשובה כלשהי תגלה מי רכש כרטיס או מי רשום.
  REG_PER_EMAIL_HOUR: 5,         // בקשות תקינות לכתובת בשעה — נספרות בכל בקשה, בלי קשר לכרטיס (ספירה רק של מיילים שנשלחו הייתה מגלה בעלי כרטיס)
  REG_WIX_PER_HOUR: 600,         // שאילתות Wix בשעה לכל המערכת (כל בקשה שעוברת את שאר השערים) — מגן על מכסת UrlFetch היומית (20,000 בחשבון Gmail רגיל) ועל נעילת הסקריפט; חריגה = אותה תשובה לכולם
  REG_MAILS_PER_HOUR: 150,       // מיילי הרשמה שנשלחו בפועל (קודים והודעת "כבר קיים חשבון") בשעה, בסך הכול — מותאם להשקה של כ-100 נרשמים בשעה אחת
  REG_MAILS_PER_DAY: 400,        // ... וביום (שעון ישראל)
  REG_MAILS_PER_EMAIL_DAY: 10,   // קודי הרשמה/חידוש שנשלחו בפועל לכתובת ביום — מעבר לכך נדחה בשקט (אותה תשובה), כדי שכתובת אחת לא תצרוך את התקציב הכללי ולא תוצף
  REG_EXISTS_HOURS: 24,          // הודעת "כבר קיים חשבון" לכל היותר פעם בחלון הזה לכתובת (חותמת ב-Script Properties; המטמון מוגבל ל-6 שעות)
  // הודעת "לא נמצא כרטיס" (regStart): נשלחת רק לכתובת שהקלידו, ורק כששאילתת Wix הצליחה ואין לכתובת כרטיס זכאי וגם לא חשבון. התקציב שלה נפרד לגמרי מתקציב קודי ההרשמה (REG_MAILS_*), כדי שמי שמקליד כתובות אקראיות לא יאכל קודים אמיתיים
  REG_NOTICKET_HOURS: 24,        // לכל היותר הודעה אחת בחלון הזה לכתובת (נרשם ברשומה אחת ב-Script Properties בשם REG_NOTICKET, שגוזמת את עצמה — לא נוצר מאפיין לכל כתובת זבל)
  REG_NOTICKET_PER_HOUR: 20,     // הודעות כאלה שיצאו בפועל בשעה האחרונה, בסך הכול (חלון מתגלגל)
  REG_NOTICKET_PER_DAY: 100,     // ... ובעשרים וארבע השעות האחרונות (עד 300 — הרשומה היא מאפיין אחד, עד 9KB). חריגה מכל תקרה = דילוג בשקט, באותה תשובה; ההודעה משאירה גם את MAIL_QUOTA_RESERVE
  MAIL_QUOTA_RESERVE_REG: 8,     // רזרבה במכסת המיילים היומית שקודי הרשמה אינם צורכים (שתי שליחות חיות למשרד נוטאם); הודעת "כבר קיים חשבון" משאירה MAIL_QUOTA_RESERVE כמו עותקים
  RECHECK_ORDERS: true,         // בבדיקה היומית: הזמנה שבוטלה/הוחזרה — החשבון נחסם
  WIX_MAX_PAGES: 5
};

/* ---------- עזרים ---------- */
function props_() { return PropertiesService.getScriptProperties(); }
function now_() { return Date.now(); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function fail_(code, msg) { return json_({ ok: false, error: code, message: msg || code }); }
function bytesToHex_(b) { var s = ''; for (var i = 0; i < b.length; i++) { var v = (b[i] & 0xff).toString(16); s += (v.length < 2 ? '0' : '') + v; } return s; }
function sha256Hex_(str) { return bytesToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, str, Utilities.Charset.UTF_8)); }
function hashPass_(salt, pass) { var h = salt + '|' + pass; for (var i = 0; i < CFG.HASH_ROUNDS; i++) h = sha256Hex_(salt + h); return h; }
function randHex_(n) { var s = ''; while (s.length < n) s += sha256Hex_(Utilities.getUuid() + now_() + Math.random()); return s.slice(0, n); }
function safeEq_(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

/* משתמשים: כל משתמש במאפיין נפרד "U:<שם>" — כדי לא להיתקל במגבלת 9KB של מאפיין בודד */
var UP = 'U:';
function users_() {
  var all = props_().getProperties(), out = {};
  for (var k in all) if (k.indexOf(UP) === 0) { try { out[k.slice(UP.length)] = JSON.parse(all[k]); } catch (e) { /* מדלגים על רשומה פגומה */ } }
  return out;
}
function getUser_(name) { var v = props_().getProperty(UP + name); if (!v) return null; try { return JSON.parse(v); } catch (e) { return null; } }
function putUser_(name, u) { props_().setProperty(UP + name, JSON.stringify(u)); }
function delUser_(name) { props_().deleteProperty(UP + name); }
function countUsers_() { return Object.keys(users_()).length; }
// הקמה ראשונה נדרשת כשאין אף מנהל *פעיל* (לא כשאין אף משתמש): מי ששכח את סיסמת המנהל מוחק רק את חשבון המנהל, ומאות המטיסים נשארים.
// מנהל חסום או שפג תוקפו אינו נספר: הוא לא יכול להתחבר, ואם אין עוד מי שישחרר אותו הספירה שלו הייתה נועלת את השחזור ("כבר מאותחל ויש מנהל") בלי רמז.
// אין בכך פתח לתוקף: הקמה דורשת את SETUP_CODE, שרק הבעלים מנפיק (initialize מהעורך, ואין לו מקבילה בשרת), ו-initialize מוחק קוד ישן כשיש מנהל פעיל. ראו גם bootstrap.
// שתי זכויות נפרדות לכל חשבון: מערכת בקשות הטיסה (until; noreq = אין בה גישה בכלל; reqOff = המנהל הפסיק אותה) והאפליקציה ״הודעה על טיסה״ (nu; noticeOff = המנהל הפסיק אותה).
// הפסקה על ידי המנהל אינה חסימה: המטיס נשאר רשום, והשירות השני שלו ממשיך. הפעלה מחדש מחזירה את השירות. (מפת הנוט״מים נשלטת באתר, ב-Wix — לא כאן.)
// חשבון ישן (בלי אף אחד מהשדות) מתנהג בדיוק כמו תמיד. חשבון שיש לו רק גישה להודעה על טיסה מחזיק ב-until עותק של nu, כדי שהתזכורות והודעת הסיום ימשיכו לעבוד כרגיל.
function hasReq_(u, t) { return !!u && !u.noreq && !u.reqOff && !(u.until && Number(u.until) < t); }
function hasNotice_(u, t) { return !!u && !u.noticeOff && Number(u.nu) > t; }
function accessOk_(u, t) { return hasReq_(u, t) || hasNotice_(u, t); }
// הפסקה ידנית (service_off) או שהתקופה הסתיימה (sub_expired — רק כאן חידוש עוזר): אם אחד השירותים פשוט הסתיים, מציגים סיום
function accessErr_(u) {
  var t = now_(), reqExpired = !u.noreq && !u.reqOff && u.until && Number(u.until) < t, noteExpired = !u.noticeOff && u.nu && Number(u.nu) <= t;
  return (reqExpired || noteExpired || !(u.reqOff || u.noticeOff)) ? 'sub_expired' : 'service_off';
}
function accessInfo_(u) { var t = now_(); return { requests: hasReq_(u, t), notice: hasNotice_(u, t) }; }
function isActiveAdmin_(u) { return !!u && u.role === 'admin' && !u.blocked && !(u.until && Number(u.until) < now_()); }
function countAdmins_() { var us = users_(), n = 0; for (var k in us) if (isActiveAdmin_(us[k])) n++; return n; }
// כל מנהלי ה-U: (גם חסומים/שפג תוקפם) עם הסטטוס — להדפסה ביומן ההרצה של initialize, כדי שהבעלים יידע מה עוד מחזיק את הנעילה
function adminSummary_() {
  var us = users_(), out = [];
  Object.keys(us).sort().forEach(function (k) { if (us[k] && us[k].role === 'admin') out.push(k + (us[k].blocked ? ' (חסום)' : (us[k].until && Number(us[k].until) < now_()) ? ' (פג תוקף)' : ' (פעיל)')); });
  return out;
}
function secret_() { var s = props_().getProperty('SECRET'); if (!s) throw new Error('לא בוצעה אתחול — להריץ initialize()'); return s; }
function ownerEmail_() { try { return Session.getEffectiveUser().getEmail() || ''; } catch (e) { return ''; } }
// כתובת הארגון (orgAddr): CFG.ADMIN_COPY_TO כשהיא כתובת תקינה אחת (normEmail_ דוחה פסיק/כמה כתובות), ואחרת כתובת הבעלים; '' כשאף אחת לא ידועה (נכשל סגור)
function orgAddr_() { return normEmail_(CFG.ADMIN_COPY_TO) || normEmail_(ownerEmail_()); }
// סוג חשבון: מנהל הוא תמיד ארגוני (גם אם מישהו ערך את הרשומה ב-Properties); אחרת לפי השדה org (רק true בדיוק). משתמש קיים בלי שדה — עצמאי
function isOrg_(u) { return !!u && (u.role === 'admin' || u.org === true); }
// "תצוגה מתקדמת" (adv) — הרשאה אישית לכל משתמש, נפרדת מסוג החשבון: מנהל תמיד כן (גם אם הרשומה נערכה ל-false); אחרת הערך הבוליאני השמור ברשומה (ההכרעה של המנהל, setAdv);
// ובלי ערך שמור (או ערך שאינו בוליאני) — ברירת מחדל לפי סוג החשבון: ארגוני כן, מטיס עצמאי לא. כך משתמש קיים בלי השדה שומר על ברירת המחדל. נקרא מהרשומה בכל קריאה, לא מהאסימון
function advOf_(u) { return !!u && (u.role === 'admin' || (typeof u.adv === 'boolean' ? u.adv : isOrg_(u))); }
// ההכרעה השמורה כפי שהיא (true / false), או null = ברירת המחדל לפי הסוג (גם למנהל: ערך שמור אצלו אינו נקרא) — כדי שהמנהל יראה מה ברירת מחדל ומה עקיפה
function advExplicit_(u) { return (u && u.role !== 'admin' && typeof u.adv === 'boolean') ? u.adv : null; }
// סוג בקשה ביומן: 'pilot' רק כשנרשם כך ב-saveBegin; רשומה ישנה (בלי kind, בתיקייה ישירות תחת הראשית) נחשבת ארגונית
function kindOf_(e) { return e && e.kind === 'pilot' ? 'pilot' : 'org'; }
// מצב שליחה: 'test' (ברירת מחדל) — "שלח למשרד" נשלח רק למבקש עצמו; 'live' — למשרד נוטאם. רק מנהל משנה (setMailMode).
function mailMode_() { return props_().getProperty('MAIL_MODE') === 'live' ? 'live' : 'test'; }
// כתובת המבקש = הכתובת ששמורה אצל המשתמש (נשמרת רק ברישום עם כרטיס, אחרי אימות קוד שנשלח אליה). אין שום קלט בבקשה שקובע אותה —
// אחרת השרת היה הופך לממסר דואר זבל. נבדקת שוב בכל שימוש. משתמש בלי כתובת (נוצר ידנית ע"י המנהל, כולל המנהל עצמו) — מחזיר ''.
function requesterEmail_(u) { return normEmail_(u && u.email); }
// מה שהלקוח צריך לדעת על המייל: email = כתובת המבקש השמורה (או ''), org = חשבון ארגוני, copyTo = לאן יישלחו עותקים/"שלח לעצמי" (בלי כתובת — כתובת הארגון).
// copyToIsOwner (שם ישן, לתאימות) = העותק יוצא לכתובת הארגון כי אין כתובת למשתמש. כתובת הארגון מוחזרת רק לחשבון ארגוני: מטיס עצמאי בלי כתובת שמורה
// (נוצר ידנית עם org:false) מקבל copyTo ריק ו-false — לעולם לא את כתובת הארגון. adv = התצוגה המתקדמת בפועל (advOf_) של המשתמש עצמו בלבד — לא של אחרים.
function mailInfo_(u) {
  var email = requesterEmail_(u), org = isOrg_(u), oa = org ? orgAddr_() : '';
  var feats = CFG.FEATURES.slice(); if (noticeMode_() !== 'off') feats.push('notice');      // ״הודעה על טיסה״ מדווחת ללקוח רק כשהמנהל הדליק אותה (NOTICE_MODE)
  return { email: email, copyTo: email || oa, copyToIsOwner: !email && !!oa, org: org, adv: advOf_(u), features: feats };
}
function withMailInfo_(o, u) { var m = mailInfo_(u); for (var k in m) o[k] = m[k]; return o; }
// מוסיף כתובת לרשימה אם אינה ריקה ועדיין לא נכללה (השוואה באותיות קטנות) — אותה כתובת לא מופיעה פעמיים באותה הודעה
function addRcpt_(list, seen, addr) {
  var a = String(addr || '').trim(), k = 'k:' + a.toLowerCase();
  if (!a || seen[k]) return;
  seen[k] = true; list.push(a);
}
// מכסת המיילים היומית של גוגל (MailApp סופר כל נמען: to+cc+bcc). מספר, או null כשלא ידוע (שרת/מדמה בלי הפונקציה, או שהקריאה נכשלה) —
// אז מדלגים על הבדיקה המוקדמת; השליחה עצמה עדיין נכשלת סגור כי MailApp זורק כשהמכסה נגמרה.
function mailQuotaLeft_() {
  try {
    if (typeof MailApp.getRemainingDailyQuota !== 'function') return null;
    var q = MailApp.getRemainingDailyQuota();
    return (typeof q === 'number' && q === q) ? q : null;      // null / '' / NaN = לא ידוע (Number(null) === 0 היה נקרא "המכסה נגמרה" ונועל את כל ההרשמות)
  } catch (e) { return null; }
}
// להרצה ידנית מהעורך (בוחרים showMailQuota ← הפעלה ← יומן ביצוע): כמה נמענים נשארו היום במכסת המייל של גוגל — אותו מספר שהמנהל מקבל כ-mailQuotaLeft
function showMailQuota() {
  var q = mailQuotaLeft_();
  Logger.log(q === null ? 'לא ניתן לקרוא את מכסת המייל היומית' : 'נשארו להיום ' + q + ' נמענים במכסת המייל היומית של גוגל');
  return q;
}
function quotaErr_() { return { ok: false, error: 'mail_quota', message: 'מכסת המיילים היומית של המערכת התמלאה — נסו שוב מחר או פנו למנהל' }; }
// האם נשארו מספיק נמענים ביום (need) מעבר לרזרבה (reserve); null = לא ידוע = כן
function mailQuotaOk_(need, reserve) { var left = mailQuotaLeft_(); return left === null || left >= need + (reserve || 0); }
// שגיאת קצב בשליחה. scope: 'user' = המגבלה האישית של המשתמש, 'all' = מגבלה כללית של המערכת (לא קשורה אליו). kind: 'o' = שליחה למשרד נוטאם, 'c' = עותקים, 't' = ניסיונות שליחה
function rateErr_(scope, kind) {
  var what = kind === 'o' ? 'השליחות למשרד נוטאם' : kind === 'c' ? 'העותקים' : 'ניסיונות השליחה';
  var msg = scope === 'all'
    ? 'המערכת הגיעה למגבלה הכללית של ' + what + ' בשעה האחרונה (המגבלה אינה אישית ואינה קשורה אליכם) — נסו שוב בעוד זמן קצר'
    : 'הגעתם למגבלה האישית של ' + what + ' בשעה האחרונה — נסו שוב בעוד שעה';
  return { ok: false, error: 'rate', scope: scope, kind: kind === 'o' ? 'office' : kind === 'c' ? 'copy' : 'attempts', message: msg };
}
// מחזיר שליחה אחת לדלי קצב (כשהמייל לא יצא). מיטב המאמץ: בכשל המונה נשאר גבוה — שמרני
function rateRefund_(cache, key) {
  try { var n = Number(cache.get(key)) || 0; if (n > 0) cache.put(key, String(n - 1), 3600); } catch (e) { /* שמרני */ }
}
// נמענים לפי סוג החשבון, המצב והיעד. stored = כתובת המשתמש השמורה (או ''), orgA = כתובת הארגון; אותה כתובת (באותיות קטנות) לא מופיעה פעמיים (addRcpt_).
//  ארגוני — חי + משרד: to = משרד נוטאם (קבוע בקוד), cc = כתובת הארגון (וגם כתובת המשתמש השמורה אם שונה), בלי BCC, replyTo = כתובת הארגון.
//           בדיקה + משרד, או "לעצמי": to = כתובת המשתמש השמורה, ובלי — כתובת הארגון; cc = כתובת הארגון (אם שונה, כדי שהארגון יקבל עותק מכל שליחה של עובד, גם בדיקה); בלי BCC; replyTo = כתובת הארגון.
//  עצמאי — חי + משרד: to = משרד נוטאם, cc = המבקש (הכתובת השמורה), BCC = כתובת הארגון, replyTo = המבקש.
//           בדיקה + משרד, או "לעצמי": to = המבקש, BCC = כתובת הארגון, replyTo = המבקש. (המבקש בלי כתובת שמורה = כתובת הארגון.)
function mailPlan_(org, mode, target, stored, orgA) {
  var seen = {}, to = [], cc = [], bcc = [], live = target === 'office' && mode === 'live', requester = stored || orgA;
  if (live) CFG.MAIL_TO.forEach(function (x) { addRcpt_(to, seen, x); });
  if (org) {
    if (live) { addRcpt_(cc, seen, orgA); addRcpt_(cc, seen, stored); } else { addRcpt_(to, seen, requester); addRcpt_(cc, seen, orgA); }
    return { to: to, cc: cc, bcc: bcc, replyTo: orgA };
  }
  addRcpt_(live ? cc : to, seen, requester);
  addRcpt_(bcc, seen, orgA);
  return { to: to, cc: cc, bcc: bcc, replyTo: requester };
}
// שם השולח (name של MailApp). ארגוני: CFG.SENDER_NAME. עצמאי: שם הגורם המבקש שהמטיס הצהיר עליו (fromName, מנוקה) + CFG.SENDER_SUFFIX הקבועה — כך אי אפשר להתחזות
// לרשות ("משטרת ישראל — דרך מערכת בקשות הטיסה"). בלי שם אחרי הניקוי: displayName השמור, ובלי גם אותו: SENDER_FALLBACK. הסיומת נוספת בכל שלושת המקרים.
// הניקוי מסיר בקרה/כיווניות/שורות חדשות, וגם <>"@ ולוכסן הפוך (שם תצוגה שנראה ככתובת מייל או שבורח ממירכאות), מכווץ רווחים וחותך ל-SENDER_MAX
function cleanSender_(s) {
  var t = (typeof s === 'string' ? s : '').replace(SENDER_BAD_RE_, ' ').replace(/\s+/g, ' ').trim().slice(0, CFG.SENDER_MAX), last = t.charCodeAt(t.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) t = t.slice(0, -1).trim();      // לא נחתכים באמצע זוג חלופי (אימוג'י)
  return t;
}
function senderName_(u, fromName) {
  if (isOrg_(u)) return CFG.SENDER_NAME;
  return (cleanSender_(fromName) || cleanSender_(u && u.displayName) || CFG.SENDER_FALLBACK) + CFG.SENDER_SUFFIX;
}

/* ---------- אסימון חתום ---------- */
function sign_(payload) {
  var sig = Utilities.computeHmacSha256Signature(payload, secret_());
  return Utilities.base64EncodeWebSafe(sig);
}
function makeToken_(name, u) {
  var exp = now_() + CFG.TOKEN_HOURS * 3600 * 1000;
  var payload = Utilities.base64EncodeWebSafe([name, u.role, u.tv, exp].join('|'), Utilities.Charset.UTF_8);
  return { token: payload + '.' + sign_(payload), exp: exp };
}
// מחזיר {name,user} או {error}. בודק חתימה, תפוגה, שהמשתמש קיים, לא חסום, ושגרסת האסימון (tv) עדכנית.
function auth_(token) {
  if (!token || String(token).indexOf('.') < 0) return { error: 'auth' };
  var parts = String(token).split('.');
  if (!safeEq_(parts[1], sign_(parts[0]))) return { error: 'auth' };
  var f;
  try { f = Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString('UTF-8').split('|'); } catch (e) { return { error: 'auth' }; }
  var name = f[0], exp = Number(f[3]);
  if (!(exp > now_())) return { error: 'expired' };
  var u = getUser_(name);
  if (!u) return { error: 'auth' };
  if (u.blocked) return { error: 'blocked' };
  if (String(u.tv) !== f[2] || u.role !== f[1]) return { error: 'auth' };
  if (!accessOk_(u, now_())) return { error: accessErr_(u) };      // המנוי הסתיים (או שירות ההודעה על טיסה הופסק): האסימון הקיים מפסיק לעבוד באותו רגע
  return { name: name, user: u };
}

/* ---------- הגבלת ניסיונות כניסה ---------- */
function failsKey_(name) { return 'fails:' + sha256Hex_(String(name).toLowerCase()).slice(0, 24); }
function lockedFor_(name) {
  var c = CacheService.getScriptCache().get(failsKey_(name));
  return c && Number(c) >= CFG.MAX_FAILS;
}
function noteFail_(name) {
  var cache = CacheService.getScriptCache(), k = failsKey_(name);
  cache.put(k, String((Number(cache.get(k)) || 0) + 1), CFG.LOCK_MINUTES * 60);
}
function clearFails_(name) { CacheService.getScriptCache().remove(failsKey_(name)); }

/* ---------- בדיקות קלט ---------- */
function validName_(n) { return typeof n === 'string' && /^[A-Za-z0-9._\-\u0590-\u05FF ]{3,40}$/.test(n) && n === n.trim(); }
function validPass_(p) { return typeof p === 'string' && p.length >= CFG.MIN_PASS && p.length <= 200; }
// תווים בלתי נראים שאסור להשאיר בשמות תיקיות/קבצים ובנושא המייל: בקרה (C0 ו-C1, כולל NUL ו-NEL), סימוני כיווניות (U+200B-200F, U+202A-202E, U+2066-2069, U+061C),
// מפרידי שורה/פסקה (U+2028-2029) ו-BOM. הטווחים נבנים ב-String.fromCharCode כדי שהקוד עצמו לא יכיל תווים בלתי נראים (או רצפי escape שכלי עריכה מפענחים)
var HIDDEN_CHARS_ = [[0, 0x1f], [0x7f, 0x9f], [0x61c, 0x61c], [0x200b, 0x200f], [0x2028, 0x202e], [0x2066, 0x2069], [0xfeff, 0xfeff]]
  .map(function (r) { return String.fromCharCode(r[0]) + (r[1] > r[0] ? '-' + String.fromCharCode(r[1]) : ''); }).join('');
var HIDDEN_RE_ = new RegExp('[' + HIDDEN_CHARS_ + ']', 'g');
var SENDER_BAD_RE_ = new RegExp('[<>"@' + String.fromCharCode(92) + String.fromCharCode(92) + HIDDEN_CHARS_ + ']', 'g');   // לוכסן הפוך כפול: בתוך מחלקת תווים ברגקס הוא תו מילולי אחד
function cleanFolderName_(s) { return String(s || '').replace(/[\\/:*?"<>|]/g, ' ').replace(HIDDEN_RE_, ' ').replace(/\s+/g, ' ').trim().slice(0, 120); }
function cleanFileName_(s) {   // חיתוך אורך לא שומט את הסיומת (אחרת הקובץ לא יזוהה כ-Word/תמונה בשליחה)
  var raw = String(s || '').trim(), m = /\.[A-Za-z0-9]{1,5}$/.exec(raw), ext = m ? m[0].toLowerCase() : '';
  var base = cleanFolderName_(ext ? raw.slice(0, -ext.length) : raw).slice(0, 110).trim();
  return (base || 'file') + ext;
}
// נושא מייל: שורה אחת בלבד (מונע הזרקת כותרות), ללא תווי בקרה — כולל תווי C1 (ביניהם NEL), מפרידי השורה של יוניקוד וסימוני כיווניות (שמסתירים/הופכים טקסט)
function cleanSubject_(s) { return String(s || '').replace(HIDDEN_RE_, ' ').replace(/\s+/g, ' ').trim().slice(0, 200); }
function cleanBody_(s) { return String(s || '').replace(/\r\n?/g, '\n').replace(/\r/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, 20000); }
// גרסת ה-HTML של גוף המייל (htmlBody; ה-body הטקסטואלי נשאר כגיבוי לקורא בלי HTML), מימין לשמאל ומיושרת לימין: שורות רצופות שמתחילות ב"• " (תבליט + רווח) הופכות לרשימה אחת,
// שורה אחרת — שורה בפני עצמה (גוף ישן בלי תבליטים נשאר שורות), שורה ריקה — רווח. הגוף מגיע מהלקוח ואינו אמין: כל טקסט עובר escape, ולא נוצרים קישורים, תמונות או סקריפטים.
function escapeHtml_(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function htmlBody_(text) { return rtlWrap_(htmlLines_(text)); }
// העטיפה המשותפת (מימין לשמאל, מיושרת לימין) — גם למייל "לא נמצא כרטיס", שמוסיף לה כפתור אחד משלו (ראו noTicketMail_)
function rtlWrap_(inner) { return '<div dir="rtl" style="direction:rtl;text-align:right;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6">' + inner + '</div>'; }
function htmlLines_(text) {
  var out = [], items = null;
  var flush = function () {
    if (items) out.push('<ul dir="rtl" style="direction:rtl;text-align:right;margin:4px 0;padding:0 22px 0 0">' + items.join('') + '</ul>');
    items = null;
  };
  var lines = String(text).split('\n'), a = 0, b = lines.length;
  while (a < b && !lines[a].trim()) a++;                  // שורות ריקות בהתחלה ובסוף לא הופכות לרווח (בלי regex על רצף רווחים: ריצוד ריבועי)
  while (b > a && !lines[b - 1].trim()) b--;
  lines.slice(a, b).forEach(function (line) {
    var m = /^\u2022 ([\s\S]*)$/.exec(line);       // [\s\S] ולא . — נקודה לא תופסת U+2028/2029 שנשארים בגוף
    if (m) { (items = items || []).push('<li style="text-align:right">' + escapeHtml_(m[1].trim()) + '</li>'); return; }
    flush();
    out.push(line.trim() ? '<div style="text-align:right">' + escapeHtml_(line.trim()) + '</div>' : '<br>');
  });
  flush();
  return out.join('');
}

/* ---------- אתחול (פעם אחת, מהעורך) ---------- */
// קוד ההקמה הוא הדבר היחיד שמאפשר ליצור מנהל מרחוק, ולכן הוא ארוך (128 ביט) ו*אין נעילה לניסיונות שגויים* ב-bootstrap: כל נעילה ללא זהות (Apps Script לא מוסר כתובת IP)
// היא כפתור שכל אחד לוחץ עליו כדי לחסום את שחזור המנהל לצמיתות; את ניחוש הקוד עוצרת האנטרופיה, לא ספירת ניסיונות. הקוד אינו נשלח לאף מקום והוא נשמר מגובב.
function initialize() {
  var p = props_();
  if (!p.getProperty('SECRET')) p.setProperty('SECRET', randHex_(64));
  if (!countAdmins_()) {
    var code = randHex_(32);
    p.setProperty('SETUP_CODE', sha256Hex_(code));
    Logger.log('קוד הקמה חד-פעמי (להקליד בדף ההתחברות בשדה "קוד הקמה"): ' + code);
    var held = adminSummary_();
    if (held.length) Logger.log('שימו לב: קיימים חשבונות מנהל לא פעילים (' + held.join(', ') + '). הם נשארים ואינם נספרים; מנהל חדש ייווצר בשם אחר.');
    return code;
  }
  p.deleteProperty('SETUP_CODE');      // קוד הקמה ישן שלא נוצל: כשיש מנהל פעיל הוא לא אמור להישאר (אחרת יופעל אם כל המנהלים יחסמו בעתיד)
  Logger.log('כבר מאותחל ויש מנהל פעיל (' + adminSummary_().join(', ') + '). אם שכחת את סיסמת המנהל — ב-Script Properties מחק רק את המאפיין של המנהל ("U:" ואחריו שם המשתמש שלו), והרץ שוב. מטיסים רשומים נשארים. מנהל חסום או שפג תוקפו אינו נספר כמנהל פעיל.');
  return null;
}

/* ---------- נקודות כניסה ---------- */
function doGet() {
  return json_({ ok: true, app: CFG.APP, needsBootstrap: countAdmins_() === 0 && !!props_().getProperty('SETUP_CODE') });
}

var NOTICE_OK_ = { bootstrap: 1, login: 1, me: 1, changePassword: 1, setPhone: 1, flightNotice: 1, regStart: 1, regFinish: 1, clientLog: 1 };
function doPost(e) {
  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(20000);
  try {
    if (!locked) return fail_('busy', 'השרת עסוק, נסו שוב');
    var req;
    try { req = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return fail_('bad_request'); }
    // גוף שאינו אובייקט (null / מערך / מספר / טקסט / true) — שגיאה מקודדת ולא הודעת מנוע גולמית ("Cannot read properties of null"). הפעולה חייבת להיות טקסט ומפתח עצמי של ACTIONS:
    // מפתחות שבשרשרת האב (constructor / toString / __proto__ / hasOwnProperty …) אינם פעולות, וערך שאינו טקסט (מערך שהופך ל"login") אינו שם פעולה
    if (!req || typeof req !== 'object' || Array.isArray(req)) return fail_('bad_request');
    var h = (typeof req.action === 'string' && Object.prototype.hasOwnProperty.call(ACTIONS, req.action)) ? ACTIONS[req.action] : null;
    if (!h) return fail_('bad_action');
    // חשבון שיש לו רק גישה להודעה על טיסה אינו משתמש במערכת בקשות הטיסה: כל פעולה שאינה ברשימה נדחית (האכיפה כאן, לא בדפדפן)
    if (req.token && !NOTICE_OK_[req.action]) { var ga = auth_(req.token); if (ga.user && !hasReq_(ga.user, now_())) return fail_('no_requests_access'); }
    return json_(h(req));
  } catch (err) {
    return fail_('server', String(err && err.message || err));
  } finally {
    if (locked) lock.releaseLock();
  }
}

/* ---------- מנוי מטיס מסחרי: אימות כרטיס מול Wix ---------- */
// המפתח (API key של Wix עם הרשאת "Read Basic Events Order Info") נשמר ב-Script Properties בשם WIX_API_KEY — לא בקוד ולא ביומן.
// כתובת אחת בלבד: בלי פסיק/נקודה-פסיק/סוגריים/מירכאות — כתובת כזו יכלה להפוך נמען אחד לכמה נמענים כשהיא משמשת בשדה to/cc
function normEmail_(e) { e = String(e || '').trim().toLowerCase(); return (e.length <= 120 && /^[^\s@,;:<>()\[\]"\\]+@[^\s@,;:<>()\[\]"\\]+\.[^\s@,;:<>()\[\]"\\]{2,}$/.test(e)) ? e : ''; }
// הטבה של N חודשים: אותו יום בחודש היעד, ובסוף חודש קצר — היום האחרון שלו (31.1 + חודש = 28.2 ולא 3.3)
function addMonthsClamp_(ms, n) {
  var d = new Date(ms), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  var e = new Date(d.getTime()); e.setUTCMonth(e.getUTCMonth() + 1); e.setUTCDate(0);      // היום האחרון של חודש היעד
  d.setUTCDate(Math.min(day, e.getUTCDate()));
  return d.getTime();
}
function addMonths_(ms, n) { var d = new Date(ms); d.setUTCMonth(d.getUTCMonth() + n); return d.getTime(); }
// YYYY-MM-DD (או מספר מילישניות) -> סוף אותו יום בשעון ישראל (בקירוב: 21:00 UTC)
function parseUntil_(v) {
  if (typeof v === 'number' && v > 0) return v;
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '').trim());
  if (!m) return 0;
  var t = new Date(m[1] + '-' + m[2] + '-' + m[3] + 'T21:00:00Z').getTime();
  return t > 0 ? t : 0;
}
function fmtDate_(ms) { return Utilities.formatDate(new Date(ms), 'Asia/Jerusalem', 'dd.MM.yyyy'); }
function emailKey_(email) { return 'E:' + sha256Hex_(email).slice(0, 30); }
function orderKey_(orderNumber) { return 'O:' + sha256Hex_(String(orderNumber)).slice(0, 30); }
function wixFetch_(path) {
  var key = props_().getProperty('WIX_API_KEY');
  if (!key) throw new Error('not_configured');
  var res = UrlFetchApp.fetch('https://www.wixapis.com' + path, { method: 'get', muteHttpExceptions: true, headers: { Authorization: key, 'wix-site-id': CFG.WIX_SITE_ID } });
  var code = res.getResponseCode();
  if (code !== 200) throw new Error('wix_http_' + code);
  try { return JSON.parse(res.getContentText()); } catch (e) { throw new Error('wix_bad_json'); }
}
// הזמנה שהקופון הפך לחינם: status=FREE, ובחשבונית (fieldset=INVOICE) הנחה של קופון בסכום חיובי. כרטיס שמלכתחילה חינם (בלי קופון) אינו כזה — ואינו מתקבל
function couponFree_(o) {
  if (!o || o.status !== 'FREE') return false;
  var d = o.invoice && o.invoice.discount;
  if (!d) return false;
  var amt = parseFloat(String(d.amount && (d.amount.value || d.amount.amount) || '0'));
  var coupon = !!(d.code || d.couponId || (d.discounts || []).some(function (x) { return x && x.coupon; }));
  return amt > 0 && coupon;
}
// כל ההזמנות שזכאיות באירוע, עבור כתובת מייל. אימות סגור: רק status=PAID בפועל, או FREE שהקופון הפך לחינם (couponFree_) — לא FREE בלי קופון ולא OFFLINE_PENDING;
// הסינון לפי סטטוס נעשה כאן ולא בשאילתה (מסנן status חוזר ב-Wix אינו מובטח), והמייל חייב להיות זהה (לא חיפוש חלקי).
// מחזיר [{orderNumber, created(ms), email, name, member(bool), status, coupon(bool)}]
function noticeEvent_(eid) { return (CFG.WIX_NOTICE_EVENT_IDS || []).indexOf(eid) >= 0 || (!!CFG.TRIAL_EVENT_ID && eid === CFG.TRIAL_EVENT_ID); }
function wixEventIds_() { var l = CFG.WIX_EVENT_IDS; return (l && l.length) ? l : [CFG.WIX_EVENT_ID]; }
// eventId הוא פרמטר חוזר בשאילתה (עד 100): שאילתה אחת לכל הכרטיסים, כך שמספר הקריאות ל-Wix לא גדל עם מספר הכרטיסים
function wixEventQuery_() { return wixEventIds_().map(function (e) { return 'eventId=' + encodeURIComponent(e); }).join('&'); }
function wixPaidOrders_(email) {
  var out = [], offset = 0, ids = wixEventIds_();
  for (var page = 0; page < CFG.WIX_MAX_PAGES; page++) {
    var r = wixFetch_('/events/v1/orders?' + wixEventQuery_() + '&fieldset=DETAILS&fieldset=TICKETS&fieldset=INVOICE&searchPhrase=' + encodeURIComponent(email) + '&limit=100&offset=' + offset);
    var list = (r && r.orders) || [];
    list.forEach(function (o) {
      if (!o || !o.orderNumber || !(o.status === 'PAID' || couponFree_(o))) return;
      var mails = [o.email], phone = '';
      (o.tickets || []).forEach(function (t) {
        var g = t && t.guestDetails;
        mails.push(g && g.email);
        if (!phone && g && g.phone && normEmail_(g.email) === email) phone = String(g.phone);     // טלפון הכרטיס של אותו מייל (לא של משתתף אחר באותה הזמנה)
      });
      if (!mails.some(function (m) { return normEmail_(m) === email; })) return;
      var created = new Date(o.created).getTime();
      if (!(created > 0)) return;
      var eid = ids.indexOf(o.eventId) >= 0 ? o.eventId : (ids.length === 1 ? ids[0] : CFG.WIX_EVENT_ID);     // אירוע שאינו ברשימה לא מתקבל; תשובה בלי eventId נזקפת לאירוע הראשי
      out.push({ orderNumber: String(o.orderNumber), created: created, email: email, name: String(o.firstName || '').slice(0, 40), member: !!o.memberId, status: o.status, coupon: o.status === 'FREE', eventId: eid, phone: phone, scope: noticeEvent_(eid) ? 'notice' : 'req' });
    });
    if (list.length < 100) break;
    offset += 100;
  }
  return out.sort(function (a, b) { return a.created - b.created; });
}
// שגיאת Wix -> קוד שהלקוח מבין: לא הוגדר מפתח / Wix לא זמין (בשני המקרים לא מאשרים כלום — נכשל סגור)
function wixErr_(e) { return String(e && e.message || e) === 'not_configured' ? 'not_configured' : 'wix_down'; }
function wixOrderStatus_(orderNumber) {
  var r = wixFetch_('/events/v1/orders?' + wixEventQuery_() + '&orderNumber=' + encodeURIComponent(orderNumber) + '&fieldset=DETAILS&limit=1');
  var o = r && r.orders && r.orders[0];
  return o ? String(o.status || '') : '';
}
// החשבון של כתובת מייל — רק אם המיפוי E: עדיין נכון: המשתמש קיים והכתובת השמורה אצלו זהה. מיפוי עקר (חשבון שנמחק ידנית ב-Script Properties,
// או שמו נתפס מחדש בידי מטיס אחר) אינו חשבון: אחרת הרשמה שקטה נכשלת, וכרטיס חדש היה מתווסף לחשבון של אדם אחר.
function emailUser_(email) {
  var n = props_().getProperty(emailKey_(email));
  if (!n) return null;
  var u = getUser_(n);
  return (u && normEmail_(u.email) === email) ? { name: n, user: u } : null;
}
function orderOwner_(orderNumber) { return props_().getProperty(orderKey_(orderNumber)); }
// בעל ההזמנה בפועל: שם חשבון קיים שההזמנה רשומה אצלו. מיפוי עקר (O: שנשאר אחרי מחיקת חשבון, גם אם השם נתפס מחדש) — אין בעלים, וההזמנה פנויה
function orderHolder_(orderNumber) {
  var n = orderOwner_(orderNumber);
  if (!n) return '';
  var u = getUser_(n);
  return (u && (u.orders || []).indexOf(String(orderNumber)) >= 0) ? n : '';
}
// רישום ההזמנות החדשות על רשומת המשתמש: אילו הזמנות (orders), הכרטיס האחרון (ev — לכתובת החידוש), והטלפון מהרכישה (phone) אם עוד אין לחשבון
function noteOrders_(u, fresh) {
  u.orders = (u.orders || []).concat(fresh.map(function (o) { return o.orderNumber; }));
  var last = null;
  fresh.forEach(function (o) { if (!last || o.created >= last.created) last = o; });
  if (last && last.eventId) u.ev = last.eventId;
  if (!u.phone) { var ph = waPhone_((fresh.filter(function (o) { return o.phone; })[0] || {}).phone); if (ph) u.phone = ph; }
}
function renewUrl_(u) { if (isBenefit_(u)) return buyUrl_(); var ev = u && u.ev; return (ev && CFG.RENEW_URL_BY_EVENT && CFG.RENEW_URL_BY_EVENT[ev]) || CFG.RENEW_URL; }
// ההזמנות שזכאות להרשמה/חידוש: שולמו, הרוכש חבר (אם נדרש), ועדיין לא נוצלו ע"י אף חשבון קיים
function eligibleOrders_(orders) {
  return orders.filter(function (o) { return (!CFG.REQUIRE_MEMBER || o.member) && !orderHolder_(o.orderNumber); });
}
// רשומת קוד ההרשמה לכתובת (R:) — הקוד המגובב, תוקפו, ניסיונות, ומונה כשלונות מצטבר לכתובת (f עד fx) שאינו מתאפס בבקשת קוד חדשה
function regKey_(email) { return 'R:' + sha256Hex_(email).slice(0, 30); }
function readJsonProp_(k) { var raw = props_().getProperty(k); if (!raw) return null; try { var o = JSON.parse(raw); return (o && typeof o === 'object') ? o : null; } catch (e) { return null; } }
function readReg_(rk) { return readJsonProp_(rk); }
function regLocked_(rec) { return !!rec && rec.fx > now_() && (Number(rec.f) || 0) >= CFG.CODE_FAIL_MAX; }
// סוגרים רשומת קוד שאינה בשימוש: אם יש מונה כשלונות בתוקף — נשאר רק המונה (בלי הקוד), אחרת נמחקת
function closeReg_(rk, rec) {
  if (rec && rec.fx > now_() && (Number(rec.f) || 0) > 0) props_().setProperty(rk, JSON.stringify({ f: Number(rec.f), fx: rec.fx, exp: 0, tries: 0 }));
  else props_().deleteProperty(rk);
}
// ----- הרשמה: תקציבי מיילים ושערים כלליים (regStart). כולם תלויים רק במצב המערכת, אף פעם לא בכתובת/כרטיס/חשבון — כדי שאי אפשר יהיה לגלות דרכם מי רכש כרטיס או מי רשום -----
function dayKey_() { return Utilities.formatDate(new Date(now_()), 'Asia/Jerusalem', 'yyyy-MM-dd'); }
// סיכום מיילי הרשמה לכתובת שהמערכת שלחה לה בפועל (M:): d = יום, n = קודים שנשלחו באותו יום, x = מתי נשלחה לאחרונה הודעת "כבר קיים חשבון".
// נוצר רק אחרי שליחה אמיתית — בקשות זבל לכתובות שרירותיות לא יוצרות אותו, ולכן מספרו חסום במספר בעלי הכרטיסים/החשבונות
function mailRecKey_(email) { return 'M:' + sha256Hex_(email).slice(0, 30); }
// תקציב מיילי ההרשמה הכללי (קודים והודעת "כבר קיים חשבון" שיצאו בפועל): שעתי במטמון ויומי ב-Script Properties (המטמון מוגבל ל-6 שעות). נבדק בתחילת regStart ונספר רק אחרי ש-MailApp הצליח
function regBudgetFull_(cache, hk) {
  if ((Number(cache.get('regM:' + hk)) || 0) >= CFG.REG_MAILS_PER_HOUR) return true;
  var d = readJsonProp_('REG_MAILS');
  return (d && d.d === dayKey_() ? Number(d.n) || 0 : 0) >= CFG.REG_MAILS_PER_DAY;
}
function regBudgetAdd_(cache, hk) {
  cache.put('regM:' + hk, String((Number(cache.get('regM:' + hk)) || 0) + 1), 3600);
  var d = readJsonProp_('REG_MAILS'), day = dayKey_();
  props_().setProperty('REG_MAILS', JSON.stringify({ d: day, n: (d && d.d === day ? Number(d.n) || 0 : 0) + 1 }));
}
function regOk_() { return { ok: true, sent: true }; }
// חריגה במכסה כללית (שאילתות Wix / תקציב מיילי ההרשמה): אותה תשובה לכל כתובת. scope:'all' = המגבלה אינה אישית (הדף מציג את ההודעה כפי שהיא)
function regBusyErr_() { return { ok: false, error: 'rate', scope: 'all', message: 'המערכת עמוסה כרגע בבקשות הרשמה — המגבלה אינה אישית; נסו שוב בעוד זמן קצר' }; }
// ----- הודעת "לא נמצא כרטיס": ספר ההודעות שיצאו (REG_NOTICKET) -----
// מאפיין אחד בלבד: { l: ['<10 תווי גיבוב של הכתובת>:<שניות>', ...] }, נגזם לפי הזמן בכל קריאה — כך כתובות זבל שרירותיות לא יוצרות מאפיין לכל כתובת ולא ממלאות את Script Properties
// (בניגוד ל-M:, שנוצר רק לבעלי כרטיס/חשבון). משמש גם לחותמת הכתובת (REG_NOTICKET_HOURS) וגם לתקציב השעתי והיומי; המערכת רצה תחת נעילת הסקריפט, ולכן אין מרוץ בין קריאה לכתיבה.
var NOTICKET_PROP_ = 'REG_NOTICKET', NOTICKET_MAX_TRACKED_ = 300;   // 300 רשומות ≈ 8KB, מתחת לתקרת מאפיין בודד (9KB)
function noTicketLog_(t0) {
  var rec = readJsonProp_(NOTICKET_PROP_), cut = Math.floor(t0 / 1000) - Math.max(CFG.REG_NOTICKET_HOURS, 24) * 3600, out = [];
  ((rec && Array.isArray(rec.l)) ? rec.l : []).forEach(function (s) {
    var m = /^([0-9a-f]{10}):([0-9]{9,11})$/.exec(String(s));
    if (m && Number(m[2]) > cut) out.push({ h: m[1], s: Number(m[2]) });      // רשומה פגומה או ישנה נשמטת
  });
  return out;
}
// מותר לשלוח עכשיו? הכתובת לא קיבלה בחלון REG_NOTICKET_HOURS, התקציב השעתי והיומי של ההודעה הזו לא מלאים (נפרדים מתקציב הקודים), והרשומה לא גדולה מדי. תלוי רק בכתובת ובמצב המערכת
function noTicketOk_(log, h, t0) {
  var sec = Math.floor(t0 / 1000), seen = false, hour = 0, day = 0;
  log.forEach(function (e) {
    if (e.h === h && sec - e.s < CFG.REG_NOTICKET_HOURS * 3600) seen = true;
    if (sec - e.s < 3600) hour++;
    if (sec - e.s < 86400) day++;
  });
  return !seen && hour < CFG.REG_NOTICKET_PER_HOUR && day < CFG.REG_NOTICKET_PER_DAY && log.length < NOTICKET_MAX_TRACKED_;
}
function noTicketWrite_(log, h, t0) {
  var l = log.map(function (e) { return e.h + ':' + e.s; });
  l.push(h + ':' + Math.floor(t0 / 1000));
  props_().setProperty(NOTICKET_PROP_, JSON.stringify({ l: l }));
}
// בעת מחיקת משתמש: מונים שעתיים/יומיים ששמורים לפי שם המשתמש לא עוברים למי שיתפוס את השם אחריו
function clearUserCounters_(name) {
  var c = CacheService.getScriptCache(), uh = sha256Hex_(name).slice(0, 16), h = Math.floor(now_() / 3600000);
  ['nf:' + uh + ':' + h, 'up:' + uh + ':' + h, 'sends:u:o:' + uh + ':' + h, 'sends:u:c:' + uh + ':' + h, 'sends:t:' + uh + ':' + h, 'bnf:' + uh + ':' + h, 'bup:' + uh + ':' + h, 'bkw:' + uh + ':' + h, 'bkc:' + uh + ':' + h].forEach(function (k) { c.remove(k); });
  props_().deleteProperty('B:' + uh);
  props_().deleteProperty('BK:' + uh);      // תקציב הגיבוי היומי (backupFile): נפח וכתיבות
}
// תוקף חדש אחרי הוספת הזמנות: כל הזמנה מוסיפה VALID_MONTHS, מהמאוחר מבין (סוף התקופה הנוכחית, יום ההזמנה)
function applyOrders_(until, orders) {
  var u = Number(until) || 0;
  orders.forEach(function (o) { u = addMonths_(Math.max(u, o.created), (CFG.VALID_MONTHS_BY_EVENT || {})[o.eventId] || CFG.VALID_MONTHS); });
  return u;
}
// כתובת https בלבד לכפתור: מארח (בלי פרטי משתמש) ונתיב ב-ASCII הניתן להדפסה, בלי רווחים, מירכאות, סוגריים משולשים ולוכסן הפוך. כל דבר אחר = '' (בלי כפתור; נכשל סגור)
function safeHttpsUrl_(u) {
  u = String(u || '');
  return (u.length <= 300 && /^https:\/\/[a-z0-9]([a-z0-9.\-]*[a-z0-9])?(:[0-9]{1,5})?([\/?#][\x21-\x7e]*)?$/i.test(u) && !/[<>"'\\]/.test(u)) ? u : '';
}
// מייל "לא נמצא כרטיס" (regStart): נבנה אך ורק ממחרוזות קבועות בשרת וממה שבקונפיגורציה — שום טקסט מהלקוח, והנמען הוא הכתובת שהוקלדה בלבד.
// כפתור אחד לכל היותר (<a> עם כתובת CFG.RENEW_URL אם היא https תקינה, אחרת בלי כפתור); כתובת הארגון אינה מופיעה בגוף (רק ב"השב ל"); כתובת התמיכה נדפסת רק אם היא לא כתובת הארגון.
function noTicketMail_(email, app) {
  if (app === 'notice') return noTicketNoticeMail_(email);
  var sup = normEmail_(CFG.SUPPORT_EMAIL), url = safeHttpsUrl_(CFG.RENEW_URL), label = 'לרכישת הכרטיס והצטרפות';
  if (sup && sup === orgAddr_()) sup = '';
  var head = ['שלום,', '',
    'ביקשתם להירשם לבקשות טיסה בכתובת הזו. בדקנו את הרישומים ולא נמצא כרטיס ששולם עבור ״בקשת אישורי טיסה״.', '',
    'ייתכן שנרשמתם רק למפת הנוט״מים — היא אינה כוללת בקשות טיסה, שמיועדות למטיסים מסחריים ודורשות רכישה נפרדת של הכרטיס.', '',
    'הצטרפות למערכת בקשות הטיסה מאפשרת להכין ולהגיש בקשות לסגירה אווירית בקלות ובמהירות, עם פחות בירוקרטיה. המערכת בודקת מראש אזורי איסור, נוטמים ומכשולים באזור, ובכך מסייעת למנוע תאונות שנובעות מחוסר ידיעה.'].join('\n');
  var tail = 'אם כבר רכשתם את הכרטיס, ודאו שהמייל שהקלדתם הוא מייל הרכישה' + (CFG.REQUIRE_MEMBER ? ', ושהכרטיס נרכש כשאתם מחוברים כחברים רשומים באתר' : '') + '.' + (sup ? ' לשאלות: ' + sup : '');
  var button = url ? '<div style="text-align:right;margin:12px 0"><a href="' + escapeHtml_(url) + '" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 22px;background:#0b5cad;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold">' + escapeHtml_(label) + '</a></div>' : '<br>';
  return { to: email, name: CFG.SENDER_NAME, replyTo: orgAddr_() || '', subject: 'לא נמצא כרטיס ״בקשת אישורי טיסה״ על הכתובת הזו',
    body: head + '\n\n' + (url ? label + ': ' + url + '\n\n' : '') + tail,      // גיבוי טקסטואלי לקורא בלי HTML
    htmlBody: rtlWrap_(htmlLines_(head) + button + htmlLines_(tail)) };
}
// האפליקציה הנפרדת ״בקשות טיסה ICD״ (הלקוח שולח app: 'notice'): אין בה כרטיס בקשות הטיסה ואין לינק רכישה — רק מה שחסר ומה לבדוק; כתובת התשובה היא כתובת התמיכה הציבורית
function noTicketNoticeMail_(email) {
  var sup = normEmail_(CFG.SUPPORT_EMAIL);
  var head = ['שלום,', '', 'ביקשתם להירשם לאפליקציית בקשות טיסה ICD בכתובת הזו. בדקנו את הרישומים ולא נמצא כרטיס מפעיל אווירי ששולם עבור הכתובת הזו.'];
  var tail = 'אם כבר רכשתם את הכרטיס, ודאו שהמייל שהקלדתם הוא מייל הרכישה' + (CFG.REQUIRE_MEMBER ? ', ושהכרטיס נרכש כשאתם מחוברים כחברים רשומים באתר' : '') + '.' + (sup ? ' לשאלות: ' + sup : '');
  return { to: email, name: CFG.SENDER_NAME, replyTo: sup || '', subject: 'לא נמצא כרטיס מפעיל אווירי על הכתובת הזו',
    body: head.join('\n') + '\n\n' + tail, htmlBody: rtlWrap_(htmlLines_(head) + htmlLines_(tail)) };
}
/* ---------- הזמנה לשירות: מטיס שהמנהל בוחר (למשל נרשם אצלנו כבר במקום אחר) ---------- */
// אותו מסלול כמו הרשמה עצמית: מייל עם קוד ← פותחים את האפליקציה ← קוד + שם משתמש וסיסמה (שהמטיס בוחר בעצמו) ← טופס ״הודעה על טיסה״.
// ההבדל היחיד: הזכאות באה מהזמנה (רשומה I:) ולא מכרטיס ב-Wix. ההזמנה פותחת גישה להודעה על טיסה בלבד, עד התאריך שהמנהל קבע.
function inviteKey_(email) { return 'I:' + sha256Hex_(email).slice(0, 30); }
function readInvite_(email) { return readJsonProp_(inviteKey_(email)); }
function activeInvite_(email, t) { var i = readInvite_(email); return (i && Number(i.exp) > t && (CFG.INVITE_MONTHS.indexOf(Number(i.months)) >= 0 || GRANT_MONTHS_.indexOf(Number(i.months)) >= 0 || GRANT_MONTHS_.indexOf(Number(i.reqMonths)) >= 0)) ? i : null; }
// הטבות מאפליקציית הצוות (teamGrant): חודש עד שנה, לכל אחד משני השירותים בנפרד. בהזמנה: months = הודעה על טיסה, reqMonths = מערכת בקשות הטיסה
var GRANT_MONTHS_ = [1, 2, 3, 6, 12];
function monthsWord_(n) { return n === 1 ? 'חודש' : n === 2 ? 'חודשיים' : n + ' חודשים'; }
function invites_() {
  var all = props_().getProperties(), out = [];
  for (var k in all) if (k.indexOf('I:') === 0) { try { var o = JSON.parse(all[k]); if (o && o.email) out.push(o); } catch (e) { /* מדלגים על רשומה פגומה */ } }
  return out;
}
// סוג גישה לכל חשבון (נקבע בשרת בלבד): paid = הזמנה ששולמה בפועל ב-Wix · coupon = כרטיס שהקופון הפך לחינם · benefit = הטבה של המנהל (בלי כרטיס).
// מי שהיה בהטבה והזמנה ששולמה מאומתת מול Wix נכנסה — עובר ל-paid. אין דרך לסמן ״שילם״ בלי הזמנה.
var ACC_RANK_ = { paid: 3, coupon: 2, benefit: 1 };
function accOfOrders_(fresh) { return fresh.some(function (o) { return o.status === 'PAID'; }) ? 'paid' : 'coupon'; }
function accUp_(cur, next) { return (ACC_RANK_[next] || 0) > (ACC_RANK_[cur] || 0) ? next : (cur || next); }
function isBenefit_(u) { return !!u && (u.acc === 'benefit' || ((u.source === 'trial' || u.source === 'invite') && !u.acc && !(u.orders || []).length)); }
function buyUrl_() { return safeHttpsUrl_(CFG.NOTICE_BUY_URL) || ''; }
function accInfo_(u) { return { acc: u.acc || (isBenefit_(u) ? 'benefit' : ''), buyUrl: isBenefit_(u) ? buyUrl_() : '' }; }
function inviteMail_(inv, code) {
  var lines = ['שלום' + (inv.name ? ' ' + inv.name : '') + ',', '',
    (inv.reqMonths ? 'הארגון הישראלי לרחפנים פתח לך גישה ללא עלות למערכת בקשות הטיסה, למשך ' + monthsWord_(inv.reqMonths) + ' מרגע ההרשמה' + (inv.months ? ', ולאפליקציית ״הודעה על טיסה״, למשך ' + monthsWord_(inv.months) : '') + '.'
      : 'הארגון הישראלי לרחפנים פתח לך גישה בהטבה לאפליקציית בקשות טיסה ICD (מסך ״הודעה על טיסה״), למשך ' + monthsWord_(inv.months) + ' מרגע ההרשמה.') + ' ההזמנה תקפה עד ' + fmtDate_(inv.exp) + '.', '',
    'הקוד שלך להרשמה: ' + code + ' (תקף ל-' + Math.round(CFG.INVITE_CODE_HOURS / 24) + ' ימים).', '',
    'איך מתחילים:',
    '1. פותחים את האפליקציה (הקישור למטה).',
    '2. לוחצים על ״הרשמה / חידוש מנוי״ ומקלידים את כתובת המייל הזו.',
    '3. לוחצים ״יש לי כבר קוד מהמייל״ ומקלידים את הקוד שלמעלה. אם הקוד כבר לא תקף — לוחצים ״שלחו לי קוד״ ומקבלים חדש.',
    '4. בוחרים שם משתמש וסיסמה לבחירתכם, ולוחצים ״אישור״' + (inv.reqMonths ? '.' : ' — והאפליקציה נפתחת על טופס ההודעה על טיסה.'),
    '5. אחרי ההרשמה אפשר להוסיף את האפליקציה למסך הבית (ההסבר מופיע בתוך האפליקציה).', '',
    'ביצוע הטיסה באחריות המטיס בלבד, ויש לפעול בהתאם לתקנות הטיס.'];
  var sup = normEmail_(CFG.SUPPORT_EMAIL); if (sup) lines.push('', 'לשאלות: ' + sup);
  return pilotMail_({ email: inv.email }, 'הזמנה לאפליקציית בקשות טיסה ICD — קוד הרשמה: ' + code, lines, 'פתיחת האפליקציה', inv.reqMonths ? CFG.APP_URL : noticeAppUrl_());
}
// יוצר (או מחדש) הזמנה ושולח את המייל עם הקוד. by = מי הזמין (שם מנהל / מערכת הצוות)
function inviteCore_(r, by) {
  var t = now_(), em = normEmail_(r.email);
  if (!em) return { ok: false, error: 'bad_email' };
  var gr = r.grant === true, rqm = gr ? Number(r.reqMonths) || 0 : 0;       // grant מגיע רק מ-teamGrant (בקוד), לעולם לא מהבקשה עצמה
  if (noticeMode_() === 'off' && !(gr && !r.months)) return { ok: false, error: 'notice_off' };       // השירות כבוי בשרת: הזמנה הייתה מתחילה לספור הטבה ולשלוח הבטחה למטיס בלי שיש מה לפתוח
  var mo = r.months;        // מספר שלם מהרשימה בלבד (או ספרות בלבד במחרוזת). true / מערך / 1.5 / ״0x2״ — נדחים
  if (typeof mo === 'string' && /^\s*\d{1,2}\s*$/.test(mo)) mo = Number(mo);
  var months = (typeof mo === 'number' && isFinite(mo) && Math.floor(mo) === mo) ? mo : 0;
  if (gr ? !((months === 0 || GRANT_MONTHS_.indexOf(months) >= 0) && (rqm === 0 || GRANT_MONTHS_.indexOf(rqm) >= 0) && (months || rqm)) : CFG.INVITE_MONTHS.indexOf(months) < 0) return { ok: false, error: 'bad_months' };
  if (emailUser_(em)) return { ok: false, error: 'email_exists' };      // כבר יש חשבון על המייל הזה: משנים לו תוקף/שירות במסך המנהל, לא מזמינים שוב
  var ph = '';
  if (r.phone != null && String(r.phone).trim() !== '') { ph = waPhone_(r.phone); if (!ph) return { ok: false, error: 'bad_phone' }; }
  var name = (r.name != null) ? String(r.name).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').trim().slice(0, 40) : '';
  var ik = inviteKey_(em), prevInvRaw = props_().getProperty(ik), prevInv = readJsonProp_(ik);
  if (prevInv && t - (Number(prevInv.sentAt) || 0) < CFG.INVITE_RESEND_SEC * 1000) return { ok: false, error: 'too_soon' };
  if (!mailQuotaOk_(1, CFG.MAIL_QUOTA_RESERVE)) return quotaErr_();
  var rk = regKey_(em), prevRegRaw = props_().getProperty(rk);
  var code = ('000000' + (parseInt(randHex_(8), 16) % 1000000)).slice(-6), salt = randHex_(16);
  var inv = { email: em, name: name, phone: ph, months: months, exp: t + CFG.INVITE_VALID_DAYS * 86400000, by: String(by || '').slice(0, 60), created: prevInv ? (Number(prevInv.created) || t) : t, sentAt: t };
  if (gr) inv.tg = 1;
  if (rqm) inv.reqMonths = rqm; else if (!gr && prevInv && prevInv.reqMonths && Number(prevInv.exp) > t) inv.reqMonths = prevInv.reqMonths;       // שליחה חוזרת / הזמנה רגילה לא מוחקות הטבה של השירות השני
  props_().setProperty(rk, JSON.stringify({ h: sha256Hex_(salt + ':' + code), s: salt, exp: t + CFG.INVITE_CODE_HOURS * 3600000, tries: 0, f: 0, fx: 0 }));
  props_().setProperty(ik, JSON.stringify(inv));
  try { MailApp.sendEmail(inviteMail_(inv, code)); }
  catch (err) {
    Logger.log('invite: שליחת מייל נכשלה — ' + String(err && err.message || err));
    try { if (prevRegRaw) props_().setProperty(rk, prevRegRaw); else props_().deleteProperty(rk); if (prevInvRaw) props_().setProperty(ik, prevInvRaw); else props_().deleteProperty(ik); } catch (e2) { /* שמרני: ממשיכים */ }
    return { ok: false, error: 'mail_failed' };
  }
  return { ok: true, sent: true, months: months };
}
function subscriptionMail_(u, name, days, until) {
  if (u && u.noreq) return noticeSubMail_(u, name, days, until);
  return subscriptionMail0_(u, name, days, until);
}
// תזכורת סיום לחשבון של ״הודעה על טיסה״ בלבד (משלם או בהטבה): נוסח משלה, בלי אזכור של בקשות טיסה או אישורים; הקישור — לכרטיס של האפליקציה (ולמי שבהטבה: רק אם הוגדר NOTICE_BUY_URL)
function noticeSubMail_(u, name, days, until) {
  var hi = pilotHello_(u), date = fmtDate_(until), ben = isBenefit_(u), buy = renewUrl_(u), sup = normEmail_(CFG.SUPPORT_EMAIL);
  var what = (ben ? 'ההטבה שלכם' : 'הגישה שלכם') + ' לאפליקציית ״הודעה על טיסה״';
  var how = buy ? (ben ? 'להמשך השימוש — מנוי שנתי: ' : 'לחידוש: ') + buy + '\nאחרי הרכישה פותחים את האפליקציה (' + noticeAppUrl_() + '), לוחצים על ״הרשמה / חידוש מנוי״ ומקלידים את כתובת המייל שבה רכשתם. זה הכול — והתקופה החדשה מתווספת לסוף התקופה הנוכחית.'
    : 'להמשך השימוש פנו אלינו' + (sup ? ': ' + sup : '') + '.';
  if (days > CFG.REMIND_DAYS[CFG.REMIND_DAYS.length - 1]) {
    return { subject: 'הגישה שלך להודעה על טיסה מסתיימת בעוד כחודש', body: [hi, '', 'רצינו לעדכן ש' + what + ' (שם משתמש: ' + name + ') מסתיימת ב-' + date + ' — בעוד ' + days + ' ימים.', '', how, '', 'צוות הארגון הישראלי לרחפנים'].join('\n') };
  }
  return { subject: 'תזכורת: הגישה שלך להודעה על טיסה מסתיימת בעוד ' + (days <= 1 ? 'יום' : days + ' ימים'), body: [hi, '', 'תזכורת קצרה: ' + what + ' (שם משתמש: ' + name + ') מסתיימת ב-' + date + '. אחרי התאריך הגישה נסגרת עד שתחודש.', '', how, '', 'אם כבר חידשתם — תודה, ואפשר להתעלם מהמייל.', 'צוות הארגון הישראלי לרחפנים'].join('\n') };
}
function subscriptionMail0_(u, name, days, until) {
  var first = String(u.displayName || '').trim(), hi = first ? 'שלום ' + first + ',' : 'שלום,', date = fmtDate_(until);
  var renew = 'לחידוש המנוי: ' + CFG.RENEW_URL + '\nאחרי הרכישה נכנסים לדף בקשות הטיסה, לוחצים על "הרשמה / חידוש מנוי" ומקלידים את כתובת המייל שבה קניתם את הכרטיס. זה הכול — והתקופה החדשה מתווספת לסוף התקופה הנוכחית, כך שלא מפסידים אף יום.';
  if (days > CFG.REMIND_DAYS[CFG.REMIND_DAYS.length - 1]) {
    return { subject: 'המנוי שלך לבקשות טיסה מסתיים בעוד כחודש ✈', body: [hi, '',
      'תודה שאתה חלק מהארגון הישראלי לרחפנים, ושאתה משתמש במערכת בקשות הטיסה שלנו — זה בדיוק בשביל זה היא נבנתה.',
      'רצינו רק לעדכן שהמנוי שלך (שם משתמש: ' + name + ') מסתיים ב-' + date + ' — בעוד ' + days + ' ימים.', '',
      renew, '', 'בהצלחה בטיסות ובאישורים,', 'צוות הארגון הישראלי לרחפנים'].join('\n') };
  }
  return { subject: 'תזכורת: המנוי שלך לבקשות טיסה מסתיים בעוד ' + (days <= 1 ? 'יום' : days + ' ימים'), body: [hi, '',
    'תזכורת קצרה: המנוי שלך לבקשות טיסה (שם משתמש: ' + name + ') מסתיים ב-' + date + '. אחרי התאריך הזה לא יהיה אפשר להתחבר ולהגיש בקשות עד שהמנוי יחודש.', '',
    renew, '', 'אם כבר חידשת — תודה, ואפשר להתעלם מהמייל.', 'צוות הארגון הישראלי לרחפנים'].join('\n') };
}
// ====================== הודעות למטיס: וואטסאפ + מיילי הרשמה וסיום ======================
// וואטסאפ דרך Meta Cloud API, בתבניות מאושרות מראש (CFG.WA_TEMPLATES). ההגדרה — אצל בעל הסקריפט בלבד, ב-Script Properties: WA_TOKEN, WA_PHONE_ID, WA_MODE.
//  WA_MODE: 'off' (ברירת מחדל — לא נשלח כלום) · 'test' (הריצה היומית לא שולחת; רק waTest() שולחת הודעה אחת למספר WA_TEST_TO) · 'live' (שולח למטיסים בפועל).
// המפתח והטלפון אינם נכתבים ליומן ואינם נשלחים לדפדפן. טלפון נלקח מכרטיס ה-Wix של המטיס (או שהמטיס מזין בעצמו), והוא יכול לבטל וואטסאפ (waOff).
function waMode_() { var m = String(props_().getProperty('WA_MODE') || 'off').toLowerCase(); return (m === 'live' || m === 'test') ? m : 'off'; }
// טלפון → ספרות בלבד בפורמט בינלאומי (972501234567), או '' אם אינו נראה כמספר תקין. מקומי ישראלי (050-1234567 / 501234567) מומר ל-972
function waPhone_(raw) {
  var t = String(raw == null ? '' : raw).trim();
  if (!t) return '';
  var plus = t.charAt(0) === '+', d = t.replace(/\D/g, '');
  if (!d) return '';
  if (d.indexOf('00') === 0) d = d.slice(2);
  else if (!plus && d.charAt(0) === '0') d = '972' + d.slice(1);
  else if (!plus && d.length === 9 && d.charAt(0) === '5') d = '972' + d;
  if (d.length < 11 || d.length > 15) return '';
  if (d.indexOf('972') === 0 && d.length !== 12 && d.length !== 11) return '';
  return d;
}
function waMask_(phone) { var d = String(phone || ''); return d ? '***' + d.slice(-3) : ''; }
// פרמטר בתבנית וואטסאפ: בלי שורות חדשות / טאבים / רווחים כפולים (דרישת Meta), ולא ריק
function waText_(t) { return String(t == null ? '' : t).replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, 500) || '-'; }
function waSend_(phone, kind, params) {
  var pr = props_(), tok = pr.getProperty('WA_TOKEN'), pid = pr.getProperty('WA_PHONE_ID'), tpl = (CFG.WA_TEMPLATES || {})[kind];
  if (!tok || !pid || !tpl || !phone) return { ok: false, error: 'not_configured' };
  var payload = { messaging_product: 'whatsapp', to: String(phone), type: 'template', template: { name: tpl, language: { code: CFG.WA_LANG }, components: [{ type: 'body', parameters: (params || []).map(function (x) { return { type: 'text', text: waText_(x) }; }) }] } };
  try {
    var res = UrlFetchApp.fetch('https://graph.facebook.com/' + CFG.WA_API_VERSION + '/' + encodeURIComponent(pid) + '/messages',
      { method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + tok }, payload: JSON.stringify(payload) });
    var code = res.getResponseCode();
    return (code >= 200 && code < 300) ? { ok: true } : { ok: false, error: 'wa_http_' + code };
  } catch (e) { return { ok: false, error: 'wa_fetch' }; }
}
// שליחה למטיס לפי מצב המערכת: off/test = לא שולחים. מי שאין לו טלפון, או שביטל וואטסאפ — לא שולחים
function waSendUser_(u, kind, params) {
  var mode = waMode_();
  if (mode !== 'live') return { ok: false, skipped: mode };
  if (!u || !u.phone) return { ok: false, skipped: 'no_phone' };
  if (u.waOff) return { ok: false, skipped: 'opt_out' };
  return waSend_(u.phone, kind, params);
}
// בדיקת חיבור: מריצים פעם אחת ידנית מעורך הסקריפט (אחרי שהוגדרו WA_TOKEN, WA_PHONE_ID, WA_TEST_TO). שולחת הודעה אחת, למספר הבדיקה בלבד
function waTest() {
  var to = waPhone_(props_().getProperty('WA_TEST_TO'));
  if (!to) { Logger.log('חסר WA_TEST_TO תקין ב-Script Properties'); return { ok: false, error: 'no_test_number' }; }
  var r = waSend_(to, 'welcome', ['בדיקה', appName_({ noreq: true }), fmtDate_(now_() + 365 * 86400000), appUrl_({ noreq: true })]);
  Logger.log('waTest ' + JSON.stringify(r));
  return r;
}
// ----- מיילים למטיס: אותו נוסח כמו בהודעות הקיימות (subscriptionMail_), כפתור אחד, ובלי כתובת המשרד בגוף -----
// שם השירות בהודעות: חשבון שיש לו רק את ההודעה על טיסה — האפליקציה החדשה; אחרת מערכת בקשות הטיסה
function appName_(u) { return (u && u.noreq) ? 'אפליקציית ״הודעה על טיסה״' : 'מערכת בקשות הטיסה'; }
// מטיס בלי מערכת בקשות הטיסה מקבל קישור לאפליקציה הנפרדת שמציגה רק את טופס ״הודעה על טיסה״ (אותו דף, בכתובת ?app=notice — הלקוח מציג בה רק את הטופס)
function noticeAppUrl_() { return CFG.APP_URL + '?app=notice'; }
function appUrl_(u) { return (u && u.noreq) ? noticeAppUrl_() : CFG.APP_URL; }
// "בעוד …" בעברית תקנית לתבנית התזכורת: יום אחד / יומיים / N ימים
function daysPhrase_(days) { return days <= 1 ? 'יום אחד' : days === 2 ? 'יומיים' : days + ' ימים'; }
function pilotHello_(u) { var first = String(u && u.displayName || '').trim(); return first ? 'שלום ' + first + ',' : 'שלום,'; }
function pilotMail_(u, subject, lines, btnLabel, btnUrl) {
  var url = safeHttpsUrl_(btnUrl), head = lines.join('\n'), site = safeHttpsUrl_(CFG.SITE_URL), logo = safeHttpsUrl_(CFG.LOGO_URL);
  var img = logo ? '<img src="' + escapeHtml_(logo) + '" alt="הארגון הישראלי לרחפנים" width="150" height="72" style="display:block;border:0;width:150px;height:auto">' : '';
  var top = img ? '<div style="text-align:right;margin:0 0 16px">' + (site ? '<a href="' + escapeHtml_(site) + '" target="_blank" rel="noopener noreferrer">' + img + '</a>' : img) + '</div>' : '';
  // כפתור + קישור גלוי מתחתיו: ספק שמסיר רקע (כפתור לבן על לבן) משאיר קישור כחול קריא, כך שהקישור נראה בכל מכשיר ובכל תוכנת דואר
  var ue = escapeHtml_(url);
  var button = url ? '<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="right" style="margin:12px 0"><tr><td bgcolor="#0b5cad" style="background-color:#0b5cad;border-radius:6px"><a href="' + ue + '" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:10px 22px;background-color:#0b5cad;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold">' + escapeHtml_(btnLabel) + '</a></td></tr></table><div style="clear:both"></div>'
    + '<div style="text-align:right;font-size:13px;margin:4px 0 12px">' + escapeHtml_(btnLabel) + ': <a href="' + ue + '" target="_blank" rel="noopener noreferrer" style="color:#0b5cad;text-decoration:underline">' + ue + '</a></div>' : '<br>';
  return { to: u.email, name: CFG.SENDER_NAME, replyTo: normEmail_(CFG.SUPPORT_EMAIL) || orgAddr_() || '', subject: subject,      // מייל למטיס: כתובת התמיכה הציבורית, לא כתובת המשרד
    body: head + (url ? '\n\n' + btnLabel + ': ' + url : '') + (site ? '\n\nהארגון הישראלי לרחפנים: ' + site : ''), htmlBody: rtlWrap_(top + htmlLines_(head) + button) };
}
/* ---------- הודעה על טיסה: סיכום במייל ---------- */
// NOTICE_MODE (Script Property): off = כבוי (ברירת מחדל) | office = שלב ניסיון: המייל נשלח למשרד הארגון בלבד | live = למטיס, עם עותק סמוי למשרד
function noticeMode_() { var m = String(props_().getProperty('NOTICE_MODE') || '').toLowerCase(); return (m === 'office' || m === 'live') ? m : 'off'; }
// טקסט נקי: בלי תווי בקרה וכיווניות נסתרים, רווחים מכווצים, חתוך. הערכים נכנסים למייל ולנושא — לעולם לא ל-HTML בלי escapeHtml_
function noticeStr_(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\u2028\u2029]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); }
function noticeNum_(v, lo, hi) { var n = Number(v); return (typeof v !== 'boolean' && v !== '' && v != null && isFinite(n) && n >= lo && n <= hi) ? n : null; }
function noticeDate_(ymd) { var v = String(ymd || ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return ''; var d = new Date(v + 'T12:00:00Z'); return (d.getTime() > 0 && d.toISOString().slice(0, 10) === v) ? v : ''; }
function noticeTime_(t) { var m = /^(\d{2}):(\d{2})$/.exec(String(t || '')); return (m && +m[1] < 24 && +m[2] < 60) ? String(t) : ''; }
// בדיקה מחודשת של מה שהלקוח שולח; null = פגום. הסיכום (sections) הוא טקסט בלבד — השרת אינו מריץ את הבדיקות, ולכן אינו מוסיף ממצאים משלו
function cleanNotice_(r) {
  var n = r && r.notice, s = r && r.summary;
  if (!n || typeof n !== 'object' || Array.isArray(n) || !s || typeof s !== 'object' || Array.isArray(s)) return null;
  var today = Utilities.formatDate(new Date(now_()), 'Asia/Jerusalem', 'yyyy-MM-dd');
  var date = noticeDate_(n.date), from = noticeTime_(n.from), to = noticeTime_(n.to), lat = noticeNum_(n.lat, 29, 34), lon = noticeNum_(n.lon, 34, 36.5);
  var radius = noticeNum_(n.radius, 1, 20000), height = noticeNum_(n.height, 1, 20000);
  if (!date || date < today || !from || !to || to <= from || lat == null || lon == null || radius == null || height == null) return null;
  var out = { date: date, from: from, to: to, lat: lat, lon: lon, radius: radius, height: height, vlos: n.vlos === true,
    aircraft: (Array.isArray(n.aircraft) ? n.aircraft : []).slice(0, 6).map(function (x) { return noticeStr_(x, 80); }).filter(Boolean),
    purpose: noticeStr_(n.purpose, 200), site: noticeStr_(n.site, 80), name: noticeStr_(n.name, 60), phone: noticeStr_(n.phone, 30) };
  if (!out.aircraft.length || !out.purpose) return null;
  var secs = Array.isArray(s.sections) ? s.sections.slice(0, 10) : [];
  if (!secs.length) return null;
  out.sections = secs.map(function (x) {
    var ls = x && Array.isArray(x.lines) ? x.lines.slice(0, 30) : [];
    return { h: noticeStr_(x && x.h, 80), lines: ls.map(function (l) { return { k: (l && (l.k === 'ok' || l.k === 'warn')) ? l.k : 'info', t: noticeStr_(l && l.t, 240) }; }).filter(function (l) { return l.t; }) };
  }).filter(function (x) { return x.h && x.lines.length; });
  if (!out.sections.length) return null;
  out.caution = (Array.isArray(s.caution) ? s.caution : []).slice(0, 8).map(function (t) { return noticeStr_(t, 160); }).filter(Boolean);
  out.checked = noticeStr_(s.checked, 30); out.notams = noticeStr_(s.notams, 30);
  return out;
}
function noticeMail_(u, userName, n, mode) {
  var dt = n.date.split('-'), dd = dt[2] + '.' + dt[1] + '.' + dt[0];
  var lines = [];
  if (mode === 'office') lines.push('שלב ניסיון: זהו הסיכום שיישלח למטיס (' + userName + '). הוא נשלח למשרד בלבד.', '');
  lines.push(pilotHello_(u), '', 'סיכום ההודעה על הטיסה ב-' + dd + ', ' + n.from + '–' + n.to + ':', '');
  if (n.caution.length) { lines.push('⚠ חובה לנקוט זהירות משנה'); n.caution.forEach(function (t) { lines.push('\u2022 ' + t); }); lines.push(''); }
  n.sections.forEach(function (x) {
    lines.push(x.h + ':');
    x.lines.forEach(function (l) { lines.push('\u2022 ' + (l.k === 'ok' ? '✔ ' : l.k === 'warn' ? '⚠ ' : '') + l.t); });
    lines.push('');
  });
  lines.push(RESP_LINE_, '', 'צוות הארגון הישראלי לרחפנים');
  var m = pilotMail_(u, (mode === 'office' ? '[שלב ניסיון — למשרד בלבד] ' : '') + 'סיכום הודעה על טיסה — ' + dd + (n.site ? ' — ' + n.site : ''), lines, '', '');
  return m;
}
var RESP_LINE_ = 'ביצוע הטיסה באחריות המטיס בלבד, ויש לפעול בהתאם לתקנות הטיס.';
// הגישה נסגרה: איך מחדשים, במדויק כפי שהמערכת עובדת (אחרי הרכישה נדרשת פעולה אחת של המטיס)
function endedMail_(u, name, until) {
  var url = renewUrl_(u), app = appName_(u), notice = !!u.noreq, ben = isBenefit_(u), sup = normEmail_(CFG.SUPPORT_EMAIL);
  var how = (ben && !url) ? ['להמשך השימוש פנו אלינו' + (sup ? ': ' + sup : '') + '.']
    : ['איך מחדשים:', '1. רוכשים את הכרטיס באתר.', notice ? '2. פותחים את האפליקציה (' + noticeAppUrl_() + ') ולוחצים על "הרשמה / חידוש מנוי".' : '2. נכנסים לדף הכניסה ולוחצים על "הרשמה / חידוש מנוי".', '3. מקלידים את כתובת המייל שבה קניתם את הכרטיס.', '',
      'הגישה נפתחת מיד אחרי החידוש, והתקופה החדשה נספרת מיום הרכישה.'];
  return pilotMail_(u, 'הגישה שלך ל' + (notice ? 'הודעה על טיסה' : 'בקשות טיסה') + ' הסתיימה', [pilotHello_(u), '',
    (ben ? 'ההטבה שלך אל ' : 'תקופת הגישה שלך אל ') + app + ' של הארגון הישראלי לרחפנים (שם משתמש: ' + name + ') הסתיימה ב-' + fmtDate_(until) + ', ולכן הגישה נסגרה.', ''].concat(how, ['', 'צוות הארגון הישראלי לרחפנים']), url ? 'לרכישת הכרטיס' : '', url);
}
// הודעת ברוכים הבאים אחרי הרשמה/חידוש — בוואטסאפ בלבד (במייל המטיס כבר קיבל את קוד ההרשמה והוא בתוך המערכת). כשל לעולם לא מכשיל את ההרשמה
function welcomeNotify_(name, u) {
  try {
    if (!u || u.blocked) return;
    if (u.noreq && noticeMode_() === 'off') return;       // השירות היחיד של החשבון (הודעה על טיסה) עדיין כבוי בשרת: אין מה לפתוח, ואסור להודיע ״הגישה נפתחה״
    waSendUser_(u, 'welcome', [String(u.displayName || '').trim() || 'מטיס', appName_(u), fmtDate_(u.until), appUrl_(u)]);
  } catch (e) { Logger.log('welcome wa failed'); }
}
/* ---------- מייל התקנה והוראות: נשלח כשנפתחת למטיס גישה לשירות ----------
   מתי: הרשמה בכרטיס (חשבון חדש), רכישה שמוסיפה לחשבון קיים שירות שלא היה לו, הפעלת שירות על ידי מנהל, והוספת מטיס בניסיון.
   מה: איך מתקינים את האפליקציה ״בקשות טיסה ICD״ (טופס ״הודעה על טיסה״ בלבד, בכתובת ?app=notice) במסך הבית (אייפון / אנדרואיד), ואיך משתמשים בה. בלי סיסמה במייל. נשלח רק למי שיש לו הודעה על טיסה.
   WELCOME_MAIL (Script Property): off = כבוי (ברירת מחדל) | office = שלב ניסיון: המייל נשלח למשרד הארגון בלבד | live = למטיס. כשל בשליחה לעולם אינו מכשיל את ההרשמה / ההפעלה. */
function installMode_() { var m = String(props_().getProperty('WELCOME_MAIL') || '').toLowerCase(); return (m === 'office' || m === 'live') ? m : 'off'; }
function installMail_(u, name, mode) {
  var t = now_(), nm = noticeMode_(), reqOn = hasReq_(u, t), sup = normEmail_(CFG.SUPPORT_EMAIL);
  var pw = (u.source === 'ticket' || u.source === 'invite') ? 'הסיסמה היא זו שבחרתם בהרשמה.' : 'את הסיסמה קיבלתם מהארגון בנפרד.';
  var lines = [];
  if (mode === 'office') lines.push('שלב ניסיון: זהו המייל שיישלח למטיס (' + name + '). הוא נשלח למשרד בלבד.', '');
  lines.push(pilotHello_(u), '', 'נפתחה לך גישה לאפליקציית בקשות טיסה ICD של הארגון הישראלי לרחפנים — טופס קצר להודעה על טיסה (בתוקף עד ' + fmtDate_(u.nu) + ').', '',
    'שם משתמש: ' + name + '. ' + pw, '',
    'האפליקציה נפתחת ישירות ממסך הבית בטלפון, בלי לחפש באתר. ההתקנה נעשית פעם אחת ולוקחת כחצי דקה:', '',
    'באייפון:', '1. פותחים את הקישור שבהמשך ב-Safari.', '2. לוחצים על כפתור השיתוף (ריבוע עם חץ כלפי מעלה).', '3. בוחרים "הוספה למסך הבית" ולוחצים "הוספה".', '',
    'באנדרואיד:', '1. פותחים את הקישור שבהמשך ב-Chrome.', '2. לוחצים על שלוש הנקודות בפינה העליונה.', '3. בוחרים "התקנת אפליקציה" (או "הוספה למסך הבית") ומאשרים.', '',
    'אחרי ההתקנה יופיע במסך הבית אייקון בשם ״בקשות ICD״.', '',
    'איך משתמשים:', '1. פותחים את האפליקציה ומתחברים.', '2. ממלאים את פרטי הטיסה: תאריך, שעות, מיקום (קואורדינטות), רדיוס, גובה ומהות הטיסה.',
    '3. לוחצים על "בדיקה ושליחת סיכום". הבדיקה נעשית אוטומטית, ובתוך דקה מתקבלים כל הממצאים.',
    nm === 'live' ? '4. הסיכום מוצג על המסך ונשלח אליכם במייל, ועותק ממנו נשלח לארגון.' : '4. הסיכום מוצג על המסך ונשלח לארגון.',
    '5. צוות הארגון עובר על ההודעה, ואם צריך — חוזר אליכם.', '');
  if (reqOn) lines.push('לחשבון שלך גם מערכת בקשות הטיסה המלאה: ' + CFG.APP_URL, '');
  lines.push(RESP_LINE_, '');
  if (sup) lines.push('לשאלות: ' + sup);
  lines.push('צוות הארגון הישראלי לרחפנים');
  var m = pilotMail_(u, (mode === 'office' ? '[שלב ניסיון — למשרד בלבד] ' : '') + 'הגישה שלך נפתחה — אפליקציית בקשות טיסה ICD', lines, 'פתיחת האפליקציה', noticeAppUrl_());
  if (mode === 'office') m.to = orgAddr_();
  return m;
}
// שולח לפי WELCOME_MAIL. כפילות מהירה (לחיצה כפולה של מנהל, באותו הרכב שירותים) נחסמת ל-12 שעות. מחזיר { ok } או { skipped }
function installNotify_(name, u) {
  try {
    var mode = installMode_();
    if (mode === 'off') return { ok: false, skipped: 'off' };
    if (!u || !u.email || u.blocked) return { ok: false, skipped: 'no_email' };
    var t = now_(), reqOn = hasReq_(u, t), noteOn = noticeMode_() !== 'off' && hasNotice_(u, t), sig = (reqOn ? 'r' : '') + 'n';
    if (!noteOn) return { ok: false, skipped: 'no_service' };       // המייל מיועד לאפליקציית ״הודעה על טיסה״: בלי השירות הזה (או כשהוא כבוי בשרת) אין מה להתקין
    if (mode === 'live' && u.imAt && u.imSig === sig && t - Number(u.imAt) < 12 * 3600000) return { ok: false, skipped: 'recent' };     // אותו הרכב שירותים בתוך 12 שעות = כפילות
    var m = installMail_(u, name, mode);
    if (!m.to) return { ok: false, skipped: 'no_target' };
    MailApp.sendEmail({ to: m.to, subject: m.subject, body: m.body, htmlBody: m.htmlBody, name: m.name, replyTo: m.replyTo });
    if (mode === 'live') { u.imAt = t; u.imSig = sig; putUser_(name, u); }
    return { ok: true };
  } catch (e) { Logger.log('install mail failed'); return { ok: false, error: 'mail_failed' }; }
}
// בדיקה יומית (טריגר): תזכורות חודש ו-3 ימים לפני הסיום, וחסימת חשבון שהזמנתו בוטלה. להתקנה — להריץ פעם אחת installTrigger().
// נעילת הסקריפט הגלובלית (שאותה לוקח כל doPost) אינה מוחזקת בזמן קריאות רשת: עד 200 שאילתות Wix ומאות מיילים הן דקות, ובהן כל מטיס היה מקבל "השרת עסוק".
//  שלב א' — בלי נעילה: צילום קריא-בלבד של המשתמשים ושאילתות Wix; יוצא ממנו רק מי שיש לגביו מה לעשות (חסימה / תזכורת).
//  שלב ב' — לכל משתמש כזה נעילה קצרה: קוראים את הרשומה מחדש (לא את הצילום — חידוש, איפוס סיסמה או חסימה שהגיעו בינתיים לא נדרסים; כתיבת הצילום החזירה
//  למשל הזמנה שנוצלה לפנויה ושחזרה סיסמה ישנה), בודקים שהתנאי עדיין נכון, משנים ושולחים את התזכורת (מייל אחד), ומשחררים. הרשמה במקביל מחכה לכל היותר מייל אחד.
// מגבלת 200 השאילתות מסתובבת בין המשתמשים (DC_CURSOR): מי שנבדק אתמול נבדק שוב רק אחרי שהאחרים קיבלו תור, כך שאף משתמש לא נשאר בסוף הרשימה ללא בדיקה.
var DAILY_WIX_CALLS = 200;
function rotateFrom_(names, after) {
  if (!after) return names;
  var i = 0; while (i < names.length && names[i] <= after) i++;
  return names.slice(i).concat(names.slice(0, i));
}
function dailyCheck() {
  var stat = { checked: 0, reminded: 0, blocked: 0, errors: 0, busy: 0 };
  cleanInvites_();      // הזמנות שפגו ולא נוצלו
  var us = users_(), now = now_(), calls = 0, cut = false, lastDone = '', orgA = orgAddr_(), jobs = [];
  rotateFrom_(Object.keys(us).sort(), props_().getProperty('DC_CURSOR')).forEach(function (name) {
    var u = us[name], job = { name: name, bad: '', remind: false };
    if (!u || !u.until) return;
    stat.checked++;
    if (CFG.RECHECK_ORDERS && !u.blocked && u.orders && u.orders.length && !cut) {
      try {
        for (var i = 0; i < u.orders.length; i++) {
          if (calls >= DAILY_WIX_CALLS) { cut = true; break; }
          calls++;
          var st = wixOrderStatus_(u.orders[i]);
          if (st === 'CANCELED' || st === 'DECLINED' || st === 'VOIDED') { job.bad = String(u.orders[i]); job.why = 'order_' + st; break; }
        }
      } catch (e) { stat.errors++; /* תקלה ב-Wix אינה חוסמת משתמשים */ }
      if (!cut) lastDone = name;
    }
    if (job.bad || reminderStep_(u, now)) jobs.push(job);
  });
  if (cut) props_().setProperty('DC_CURSOR', lastDone); else props_().deleteProperty('DC_CURSOR');
  jobs.forEach(function (job) {
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(30000)) { stat.busy++; return; }       // השרת עסוק מאוד: המשתמש הזה יטופל בריצה הבאה
    try {
      var u = getUser_(job.name), changed = false;
      if (!u) return;
      if (job.bad && !u.blocked && (u.orders || []).indexOf(job.bad) >= 0) { u.blocked = true; u.blockedWhy = job.why; u.tv = (Number(u.tv) || 1) + 1; changed = true; stat.blocked++; }
      var step = u.blocked ? '' : reminderStep_(u, now);
      if (step) {
        try {
          var days = Math.ceil((u.until - now) / 86400000), rem = u.reminded || {};
          if (step === 'end') {
            var em = endedMail_(u, job.name, u.until);
            MailApp.sendEmail({ to: em.to, subject: em.subject, body: em.body, htmlBody: em.htmlBody, name: em.name, replyTo: em.replyTo });
          } else {
            var m = subscriptionMail_(u, job.name, days, u.until);
            MailApp.sendEmail({ to: u.email, subject: m.subject, body: m.body, name: CFG.SENDER_NAME, replyTo: (u.noreq ? normEmail_(CFG.SUPPORT_EMAIL) : '') || orgA || '' });      // חשבון של הודעה על טיסה בלבד: התמיכה הציבורית; חשבון בקשות הטיסה — כתובת הארגון, כמו תמיד
          }
          rem[step] = now; if (step === 'd3') rem.d30 = rem.d30 || now;
          u.reminded = rem; changed = true; stat.reminded++;
          // וואטסאפ — פעם אחת לכל שלב, ובנפרד מהמייל: כשל בו לא מבטל את המייל ולא נספר כתזכורת שלא נשלחה
          if (!rem['w' + step]) {
            var first = String(u.displayName || '').trim() || 'מטיס', wr = (isBenefit_(u) && !renewUrl_(u)) ? { ok: false, skipped: true }      // הטבה בלי כרטיס מכירה מוגדר: אין קישור לשלוח — בלי וואטסאפ (המייל כן יצא)
              : step === 'end'
              ? waSendUser_(u, 'ended', [first, appName_(u), fmtDate_(u.until), renewUrl_(u)])
              : waSendUser_(u, 'remind', [first, appName_(u), fmtDate_(u.until), daysPhrase_(days), renewUrl_(u)]);
            if (wr.ok) { rem['w' + step] = now; stat.wa = (stat.wa || 0) + 1; } else if (!wr.skipped) stat.waErrors = (stat.waErrors || 0) + 1;
          }
        } catch (e) { stat.errors++; }
      }
      if (changed) putUser_(job.name, u);
    } finally { lock.releaseLock(); }
  });
  try { stat.autoInvite = autoInviteRun_(); } catch (e) { stat.errors++; Logger.log('autoInvite נכשל — ' + String(e && e.message || e).slice(0, 120)); }       // הזמנה אוטומטית + מעקב (INVITE_MODE; כבוי כברירת מחדל). כשל בה לעולם אינו עוצר את שאר הבדיקה היומית
  Logger.log('dailyCheck ' + JSON.stringify(stat));
  return stat;
}
/* ---------- הזמנה אוטומטית לבעלי כרטיס ״הודעה על טיסה״ + מעקב (חלק מהבדיקה היומית) ----------
   מה: בכל ריצה השרת שואל את Wix מי שילם / קיבל בקופון כרטיס של ״הודעה על טיסה״ ועדיין לא נרשם (או שיש לו כרטיס חדש שטרם נוצל על חשבון), ושולח לו מייל אחד עם הקישור והצעדים — פעם אחת לכל הזמנה (AI:<הזמנה>).
   מי לא מוזמן: הזמנה שכבר נוצלה אצל חשבון, כרטיס שהתוקף שלו הסתיים, חשבון חסום, ומי שההרשמה שלו הייתה נדחית: הרוכש אינו חבר רשום באתר (REQUIRE_MEMBER), או שיש לאותה כתובת כרטיס אחר שפג ושטרם נוצל (regFinish בודק את כולם יחד
   ודוחה ticket_expired). כולם מופיעים בדוח למשרד. השירות עצמו (NOTICE_MODE) חייב להיות פעיל — כמו בהזמנת מנהל, לא מבטיחים אפליקציה שאינה פועלת.
   INVITE_MODE (Script Property): off = כבוי (ברירת מחדל) | office = שלב ניסיון: למשרד בלבד סיכום של מי יוזמן (בלי לשלוח למטיסים ובלי לסמן) | live = יוצא למטיס, והמשרד מקבל דוח מעקב.
   הדוח למשרד נשלח רק כשיש חדש (הזמנות שיצאו, גישה שהסתיימה מאז הריצה הקודמת, או שינוי ברשימת מי שאינו יכול להירשם / שההזמנה אליו נכשלה). נוסח המייל נייטרלי: לא ״רכשתם״ — חלק מהכרטיסים ניתנו בקופון. */
function inviteAutoMode_() { var m = String(props_().getProperty('INVITE_MODE') || '').toLowerCase(); return (m === 'office' || m === 'live') ? m : 'off'; }
function autoInviteKey_(orderNumber) { return 'AI:' + sha256Hex_(String(orderNumber)).slice(0, 30); }
// כל ההזמנות הזכאיות (PAID, או FREE בקופון) בכל הכרטיסים — גם של בקשות הטיסה: ההרשמה בודקת את כל ההזמנות שלא נוצלו של אותה כתובת יחד. truncated = הגענו לתקרת העמודים
function wixAutoOrders_() {
  var ids = wixEventIds_(), out = [], offset = 0, full = true, q = wixEventQuery_();
  for (var page = 0; page < CFG.WIX_MAX_PAGES; page++) {
    var r = wixFetch_('/events/v1/orders?' + q + '&fieldset=DETAILS&fieldset=INVOICE&limit=100&offset=' + offset);
    var list = (r && r.orders) || [];
    list.forEach(function (o) {
      if (!o || !o.orderNumber || !(o.status === 'PAID' || couponFree_(o))) return;
      var email = normEmail_(o.email), created = new Date(o.created).getTime();
      if (!email || !(created > 0)) return;
      var eid = ids.indexOf(o.eventId) >= 0 ? o.eventId : (ids.length === 1 ? ids[0] : CFG.WIX_EVENT_ID);      // כמו wixPaidOrders_
      out.push({ orderNumber: String(o.orderNumber), created: created, email: email, member: !!o.memberId, eventId: eid, scope: noticeEvent_(eid) ? 'notice' : 'req',
        first: noticeStr_(o.firstName, 40), name: noticeStr_(String(o.firstName || '') + ' ' + String(o.lastName || ''), 60) });
    });
    if (list.length < 100) { full = false; break; }
    offset += 100;
  }
  out.truncated = full;
  return out;
}
// מי מוזמן עכשיו. send = יש הזמנה של ״הודעה על טיסה״ בתוקף שהרישום יקבל ועוד לא נשלחה עליה הודעה · waiting = נשלחה ועוד לא נרשם ·
// noMember = הרוכש אינו חבר רשום (לא יוכל להירשם) · blocked = ההרשמה תידחה בגלל כרטיס אחר של אותה כתובת שפג
function inviteSplit_(orders, t) {
  var by = {}, res = { send: [], waiting: [], noMember: [], blocked: [] };
  orders.forEach(function (o) { (by[o.email] = by[o.email] || []).push(o); });
  Object.keys(by).sort().forEach(function (em) {
    var unused = by[em].sort(function (a, b) { return a.created - b.created; }).filter(function (o) { return !orderHolder_(o.orderNumber); });
    var openNote = unused.filter(function (o) { return o.scope === 'notice' && applyOrders_(0, [o]) > t; });      // כרטיס ״הודעה על טיסה״ בתוקף שמחכה לניצול
    if (!openNote.length) return;
    var last = openNote[openNote.length - 1], who = { email: em, name: last.name, first: last.first };
    var elig = unused.filter(function (o) { return !CFG.REQUIRE_MEMBER || o.member; });
    var noteN = elig.filter(function (o) { return o.scope === 'notice'; }), reqN = elig.filter(function (o) { return o.scope !== 'notice'; });
    if (!noteN.length) { res.noMember.push(who); return; }
    var eu = emailUser_(em), acct = eu && eu.user;
    if (acct && acct.blocked) return;                           // חשבון חסום: ההרשמה אינה מבטלת חסימה — עניין למנהל
    var untilR = reqN.length ? applyOrders_(acct ? (acct.noreq ? 0 : acct.until) : 0, reqN) : 0, untilN = applyOrders_(acct ? acct.nu : 0, noteN);      // כמו regFinish
    if ((reqN.length && untilR <= t) || untilN <= t) { res.blocked.push(who); return; }
    var fresh = noteN.filter(function (o) { return !props_().getProperty(autoInviteKey_(o.orderNumber)); });
    if (!fresh.length) { res.waiting.push(who); return; }
    res.send.push({ email: em, name: last.name, first: last.first, kind: acct ? 'renew' : 'invite', orders: fresh.map(function (o) { return o.orderNumber; }) });
  });
  return res;
}
function autoInviteMail_(c) {
  var u = { email: c.email, displayName: c.first || '', noreq: true }, org = orgAddr_(), sup = normEmail_(CFG.SUPPORT_EMAIL);
  var how = ['1. פותחים את האפליקציה (הקישור למטה).', '2. לוחצים על ״הרשמה / חידוש מנוי״.', '3. מקלידים את כתובת המייל הזו — הכתובת של הכרטיס.', '4. מקלידים את הקוד שמגיע למייל, ובוחרים שם משתמש וסיסמה.'];
  var lines = c.kind === 'renew'
    ? [pilotHello_(u), '', 'התקבל כרטיס חדש של הארגון הישראלי לרחפנים על הכתובת הזו. כדי שהגישה לאפליקציית ״הודעה על טיסה״ תתחדש:', ''].concat(how, ['', 'התקופה החדשה נספרת מיום הכרטיס, ואם הגישה עדיין בתוקף היא מתווספת לסופה.'])
    : [pilotHello_(u), '', 'יש לכם כרטיס בתוקף באתר הארגון הישראלי לרחפנים, והוא נותן גישה לאפליקציית ״הודעה על טיסה״: ממלאים את פרטי הטיסה, מסמנים את המקום על המפה ומקבלים סיכום.', '', 'להתחלה (פעם אחת בלבד):', ''].concat(how, ['', 'אם כבר נרשמתם, אין צורך לעשות דבר.']);
  if (sup && sup !== org) lines.push('', 'לשאלות: ' + sup);
  var m = pilotMail_(u, c.kind === 'renew' ? 'הכרטיס החדש התקבל: חידוש הגישה ל״הודעה על טיסה״' : 'אפליקציה חדשה בשבילכם: הודעה על טיסה', lines, 'פתיחת האפליקציה', noticeAppUrl_());
  if (m.replyTo && m.replyTo === org) m.replyTo = '';          // כתובת המשרד אינה נחשפת למטיס גם אם כתובת התמיכה לא הוגדרה
  return m;
}
function autoInviteRun_() {
  var mode = inviteAutoMode_();
  if (mode === 'off') return { mode: 'off' };
  if (noticeMode_() === 'off') return { mode: mode, skipped: 'notice_off' };
  var t = now_(), orders = wixAutoOrders_(), sp = inviteSplit_(orders, t);
  var st = { mode: mode, candidates: sp.send.length, waiting: sp.waiting.length, noMember: sp.noMember.length, blocked: sp.blocked.length, sent: 0, errors: 0, report: false };
  if (orders.truncated) { st.truncated = true; Logger.log('autoInvite: רשימת ההזמנות ב-Wix הגיעה לתקרת העמודים — ייתכן שלא כולם נבדקו'); }
  var sentNow = [], failed = [];
  if (mode === 'live') {
    sp.send.slice(0, CFG.AUTO_INVITE_MAX).forEach(function (c) {
      if (!mailQuotaOk_(2, CFG.MAIL_QUOTA_RESERVE)) { st.quota = true; return; }
      var open = c.orders.filter(function (n) { return !props_().getProperty(autoInviteKey_(n)) && !orderHolder_(n); });      // בינתיים נשלח / נרשם
      if (!open.length) return;
      try {
        var m = autoInviteMail_(c);
        open.forEach(function (n) { props_().setProperty(autoInviteKey_(n), String(t)); });      // מסמנים לפני השליחה: ריצה חופפת לא תשלח שוב; כשל בשליחה מבטל את הסימון
        try { MailApp.sendEmail({ to: m.to, subject: m.subject, body: m.body, htmlBody: m.htmlBody, name: m.name, replyTo: m.replyTo }); }
        catch (e1) { open.forEach(function (n) { props_().deleteProperty(autoInviteKey_(n)); }); throw e1; }
        st.sent++; sentNow.push(c);
      } catch (e) { st.errors++; failed.push(c); }
    });
  }
  var org = orgAddr_();
  if (!org) return st;
  var prevRun = Number(props_().getProperty('AI_LAST')) || 0, since = prevRun > 0 ? Math.max(prevRun, t - 3 * 86400000) : t - 86400000;
  var us = users_(), ended = [], soon = [];
  Object.keys(us).sort().forEach(function (n) {
    var u = us[n], nu = u && !u.noticeOff ? Number(u.nu) : 0;
    if (!nu) return;
    var label = (String(u.displayName || '').trim() || n) + ' (' + n + ')';
    if (nu <= t && nu > since) ended.push(label + ' — הסתיים ב-' + fmtDate_(nu));
    else if (nu > t && nu - t <= 30 * 86400000) soon.push(label + ' — עד ' + fmtDate_(nu));
  });
  var lab = function (c) { return (c.name || c.email) + (c.kind === 'renew' ? ' — חידוש' : ''); };
  var bullets = function (a) { return a.map(function (c) { return '\u2022 ' + (typeof c === 'string' ? c : lab(c)); }); };
  var prev = props_().getProperty('AI_SIG') || '', lines = [], sig, news;
  var probs = sp.noMember.map(function (c) { return 'n:' + c.email; }).concat(sp.blocked.map(function (c) { return 'b:' + c.email; }), failed.map(function (c) { return 'f:' + c.email; }), orders.truncated ? ['T'] : []);
  var groups = [['כרטיס בתוקף אבל אי אפשר להירשם (הכרטיס נרכש בלי חיבור כחבר רשום באתר)', sp.noMember], ['כרטיס בתוקף אבל ההרשמה תידחה (יש לאותה כתובת כרטיס אחר שפג)', sp.blocked], ['ההזמנה לא נשלחה (תקלה בשליחה, ננסה שוב)', failed]];
  if (mode === 'office') {
    sig = sha256Hex_('O|' + sp.send.map(function (c) { return c.email; }).join(',') + '|' + probs.join(','));
    news = sp.send.length > 0 && sig !== prev;
    lines = ['שלב ניסיון: כך יראה הדוח כשההזמנה האוטומטית פעילה. לא נשלח כלום למטיסים, ולא נרשם שמישהו הוזמן.', '', 'יוזמנו כשתעבירו את INVITE_MODE ל-live (' + sp.send.length + '):'].concat(bullets(sp.send));
  } else {
    sig = sha256Hex_('L|' + probs.join(','));
    news = sentNow.length > 0 || ended.length > 0 || (probs.length > 0 && sig !== prev);
    lines = ['מעקב ״הודעה על טיסה״'];
    if (sentNow.length) lines = lines.concat(['', 'הוזמנו היום (' + sentNow.length + '):'], bullets(sentNow));
    if (sp.waiting.length) lines = lines.concat(['', 'הוזמנו וטרם נרשמו (' + sp.waiting.length + '):'], bullets(sp.waiting));
    if (ended.length) lines = lines.concat(['', 'הגישה הסתיימה מאז הדוח הקודם (' + ended.length + '):'], bullets(ended));
    if (soon.length) lines = lines.concat(['', 'מסתיימים ב-30 הימים הקרובים (' + soon.length + '):'], bullets(soon));
    if (st.quota) lines.push('', 'מכסת המיילים היומית הגבילה את השליחה — הנותרים יוזמנו מחר.');
    else if (sp.send.length > sentNow.length + failed.length) lines.push('', 'עוד ' + (sp.send.length - sentNow.length - failed.length) + ' ממתינים לשליחה בריצה הבאה.');
  }
  groups.forEach(function (g) { if (g[1].length) lines = lines.concat(['', g[0] + ' (' + g[1].length + '):'], bullets(g[1])); });
  if (orders.truncated) lines.push('', 'שימו לב: רשימת ההזמנות ב-Wix ארוכה מהמותר לבדיקה (' + (CFG.WIX_MAX_PAGES * 100) + ') — ייתכן שלא כולם נבדקו.');
  if (news) {
    try {
      var body = lines.join('\n');
      MailApp.sendEmail({ to: org, subject: (mode === 'office' ? 'שלב ניסיון: ' : '') + 'מעקב ״הודעה על טיסה״: ' + (mode === 'office' ? sp.send.length + ' ימתינו להזמנה' : sentNow.length + ' הוזמנו, ' + sp.waiting.length + ' ממתינים'), body: body, htmlBody: rtlWrap_(htmlLines_(body)), name: CFG.SENDER_NAME });
      props_().setProperty('AI_SIG', sig); st.report = true;
    } catch (e) { st.errors++; }
  }
  if (!news || st.report) props_().setProperty('AI_LAST', String(t));      // דוח שלא יצא — החלון של ״הסתיימו״ נשאר פתוח לריצה הבאה
  return st;
}
// איזו הודעה מגיעה למשתמש עכשיו: 'd30' / 'd3' (לפני הסיום), 'end' (פעם אחת אחרי שהסתיים, בתוך ENDED_NOTICE_DAYS ימים), או '' — יש כתובת מאומתת, החשבון פעיל וההודעה הזו (או המאוחרת ממנה) עוד לא נשלחה
function reminderStep_(u, now) {
  if (!u || !u.email || !u.until || u.blocked || (u.noreq ? u.noticeOff : u.reqOff)) return '';      // שירות שהמנהל הפסיק — אין תזכורת לחידושו
  var rem = u.reminded || {};
  if (Number(u.until) < now) return (!rem.end && now - Number(u.until) <= CFG.ENDED_NOTICE_DAYS * 86400000) ? 'end' : '';
  var days = Math.ceil((u.until - now) / 86400000);
  var gf = u.gift && u.gift[u.noreq ? 'notice' : 'requests'];
  if (gf && Number(gf.until) === Number(u.until)) return '';       // הטבה מאפליקציית הצוות: התזכורת (אחת, 14 יום לפני) יוצאת משם. הודעת הסיום נשארת כאן
  var step = days <= CFG.REMIND_DAYS[1] ? 'd3' : days <= CFG.REMIND_DAYS[0] ? 'd30' : '';
  return (step && !rem[step] && !(step === 'd30' && rem.d3)) ? step : '';
}
// הזמנות שפגו ולא נוצלו (ושארית הקוד שלהן): נמחקות, כדי שלא יצטברו ב-Script Properties
function cleanInvites_() {
  var t = now_(), n = 0;
  try {
    invites_().forEach(function (i) {
      if (!i || !i.email || Number(i.exp) > t) return;
      props_().deleteProperty(inviteKey_(i.email)); var rk = regKey_(i.email), rr = readReg_(rk);
      if (!rr || Number(rr.exp) < t) props_().deleteProperty(rk);
      n++;
    });
  } catch (e) { Logger.log('cleanInvites_ failed'); }
  return n;
}
function installTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'dailyCheck') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('dailyCheck').timeBased().everyDays(1).atHour(8).inTimezone('Asia/Jerusalem').create();
  Logger.log('נוצר טריגר יומי (08:00 שעון ישראל) ל-dailyCheck');
}

/* ---------- יומן בקשות (קובץ בתיקיית הבקשות) ---------- */
// היומן הוא גם ההגנה משליחה כפולה, ולכן הוא "נכשל סגור": שגיאת דרייב או JSON פגום זורקים שגיאה (ולא מחזירים רשימה ריקה),
// כדי שלא יימחק ההיסטוריה ולא תתאפשר שליחה כפולה בגלל תקלה זמנית.
function logFile_() {
  var root = DriveApp.getFolderById(CFG.ROOT_FOLDER_ID), it = root.getFilesByName(CFG.LOG_NAME);
  return it.hasNext() ? it.next() : root.createFile(CFG.LOG_NAME, '[]', 'application/json');
}
function readLog_() {
  var it = DriveApp.getFolderById(CFG.ROOT_FOLDER_ID).getFilesByName(CFG.LOG_NAME);
  if (!it.hasNext()) return [];                       // עדיין לא נוצר יומן
  var txt = it.next().getBlob().getDataAsString('UTF-8'), a;
  if (!String(txt).trim()) return [];
  try { a = JSON.parse(txt); } catch (e) { throw new Error('יומן הבקשות פגום — העבודה נעצרה כדי לא לאבד היסטוריה. יש לתקן או לשחזר את הקובץ בדרייב.'); }
  if (!Array.isArray(a)) throw new Error('יומן הבקשות פגום — העבודה נעצרה כדי לא לאבד היסטוריה.');
  return a;
}
// שליחה "פעילה" = לא נכשלה (כולל שליחה שהתחילה ולא ידוע אם הסתיימה — לכן שמרנית)
function sentOk_(s) { return s.st !== 'failed'; }
// סוג שליחה ברשומת יומן: 'live' = נשלחה חי למשרד נוטאם; 'test' = מצב בדיקה (למבקש בלבד); 'self' = "שלח רק לעצמי" (target:'self').
// שליחה לעצמו נרשמת עם mode:'self' (ולא 'live') — כך גם קוד שאינו מכיר את target לעולם לא יחשיב אותה כשליחה למשרד נוטאם.
// רשומות ישנות (בלי target) הן שליחות למשרד נוטאם: 'live' או 'test' לפי mode.
function sendKind_(s) { return (s.target === 'self' || s.mode === 'self') ? 'self' : (s.mode === 'live' ? 'live' : 'test'); }
// רק שליחה חיה למשרד נוטאם נועלת עריכה וחוסמת שליחה כפולה; שליחה לעצמו/בדיקה לא
function liveSentAt_(entry) { var last = 0; ((entry && entry.sent) || []).forEach(function (s) { if (sendKind_(s) === 'live' && sentOk_(s) && s.t > last) last = s.t; }); return last; }
// מתי נגעו ברשומה לאחרונה: שמירה, יצירה, או שליחה (גם לעצמו / בדיקה)
function lastTouch_(e) {
  var t = Math.max(Number(e && e.saved) || 0, Number(e && e.created) || 0);
  ((e && e.sent) || []).forEach(function (s) { var st = Number(s && s.t) || 0; if (st > t) t = st; });
  return t;
}
// גיזום: LOG_MAX הוא יעד רך. נמחקות רק הרשומות הישנות ביותר שאין סיבה לשמור: לא נשלחו חי, לא נגעו בהן LOG_KEEP_DAYS ימים, ואינן הרשומה שזה עתה נכתבה (keepId).
// בקשה של מטיס אחר שנשמרה/הוכנה לשליחה ועדיין צעירה לעולם אינה נמחקת בכתיבה של מישהו אחר; כשכל מה שנשאר מוגן — היומן פשוט גדל מעבר ל-LOG_MAX.
function trimLog_(arr, keepId) {
  var drop = arr.length - CFG.LOG_MAX;
  if (drop <= 0) return arr;
  var cutoff = now_() - CFG.LOG_KEEP_DAYS * 86400000;
  var victims = arr.filter(function (e) { return e.id !== keepId && !liveSentAt_(e) && lastTouch_(e) < cutoff; })
    .sort(function (x, y) { return lastTouch_(x) - lastTouch_(y); }).slice(0, drop);
  if (!victims.length) return arr;
  return arr.filter(function (e) { return victims.indexOf(e) < 0; });
}
function writeLog_(arr, keepId) { logFile_().setContent(JSON.stringify(trimLog_(arr, keepId))); }
function findByRid_(log, rid) { for (var i = 0; i < log.length; i++) if (log[i].rid === rid) return log[i]; return null; }
function findById_(log, id) { for (var i = 0; i < log.length; i++) if (log[i].id === id) return log[i]; return null; }
// שם תיקייה ייחודי בתוך תיקיית האב (parentId): בקשה אחרת באותו מקום ותאריך *באותה תיקיית אב* מקבלת סיומת (2), (3)… — בקשות ארגוניות בתיקיית "הארגון", ובקשות של מטיס בתיקייה האישית שלו
// (רשומה ישנה בלי parent היא בתיקייה הראשית). owner (לא חובה): מתחשב רק בבקשות של אותו משתמש — כך מטיס אינו יכול ללמוד משם שקיבל (סיומת "(2)") שבקשה של מישהו אחר כבר קיימת
function uniqueName_(log, name, rid, parentId, owner) {
  var taken = {};
  log.forEach(function (e) { if (e.rid !== rid && (e.parent || CFG.ROOT_FOLDER_ID) === parentId && (owner === undefined || e.user === owner)) taken[e.name] = true; });
  var u = name, n = 1;
  while (taken[u]) u = name.slice(0, 112) + ' (' + (++n) + ')';
  return u;
}
// "השליחה התחילה" נרשמת לפני שהמייל יוצא; בסיום מתעדכנת ל-sent, ובכשל ל-failed
function logSentBegin_(user, folderId, name, mode, target, to, sid, from) {
  var log = readLog_(), t = now_(), e = findById_(log, folderId);
  if (!e) { e = { id: folderId, rid: '', name: name, user: user, created: t, saved: t, lastUser: user, ready: false, sent: [] }; log.push(e); }
  e.sent = e.sent || [];
  e.sent.push({ sid: sid, t: t, user: user, mode: mode, target: target, to: to, from: from || '', st: 'sending' });
  trimSent_(e);
  writeLog_(log, folderId);
  return t;
}
// תקרת רשומות שליחה בבקשה אחת (MAX_SENT_PER_REQUEST): מטיס שמשגר שוב ושוב עותקים/בדיקות/ניסיונות כושלים לא מנפח את היומן. נמחקות הישנות ביותר שאינן שליחה חיה פעילה —
// שליחה חיה נועלת עריכה וחוסמת כפילות, ולכן לעולם אינה נמחקת כאן
function trimSent_(e) {
  var drop = (e.sent || []).length - CFG.MAX_SENT_PER_REQUEST;
  if (drop <= 0) return;
  e.sent = e.sent.filter(function (x) { if (drop > 0 && !(sendKind_(x) === 'live' && sentOk_(x))) { drop--; return false; } return true; });
}
function logSentEnd_(folderId, sid, st) {
  var log = readLog_(), e = findById_(log, folderId);
  if (!e) return;
  (e.sent || []).forEach(function (x) { if (x.sid === sid) x.st = st; });
  writeLog_(log, folderId);
}

/* ---------- פעולות ---------- */
var ACTIONS = {
  // הקמת מנהל ראשון/שחזור: רק כשאין מנהל פעיל וקיים SETUP_CODE (שרק הבעלים יכול להנפיק, מהעורך). בכוונה בלי נעילה אחרי קודים שגויים — ראו הערה ב-initialize
  bootstrap: function (r) {
    if (countAdmins_()) return { ok: false, error: 'exists' };
    var sc = props_().getProperty('SETUP_CODE');
    if (!sc) return { ok: false, error: 'no_setup' };
    if (!safeEq_(sha256Hex_(String(r.code || '')), sc)) return { ok: false, error: 'bad_code' };
    if (!validName_(r.user)) return { ok: false, error: 'bad_user' };
    if (!validPass_(r.pass)) return { ok: false, error: 'weak_pass' };
    if (getUser_(r.user)) return { ok: false, error: 'exists' };      // לא דורסים חשבון קיים (מטיס) בשם שנבחר למנהל
    var salt = randHex_(24), u = { role: 'admin', org: true, blocked: false, tv: now_(), salt: salt, hash: hashPass_(salt, r.pass), created: now_(), changed: now_() };
    putUser_(r.user, u);
    props_().deleteProperty('SETUP_CODE');
    return loginOk_(r.user, u);
  },

  login: function (r) {
    var name = String(r.user || ''), fk = 'u:' + name;     // מפתח הנעילה של כניסה בקידומת משלו: שם שמוקלד בדף ("bootstrap", "pw:...") לא מתנגש במפתחות נעילה אחרים (שחזור מנהל, החלפת סיסמה)
    if (lockedFor_(fk)) return { ok: false, error: 'locked', message: 'יותר מדי ניסיונות — נסו שוב בעוד ' + CFG.LOCK_MINUTES + ' דקות' };
    var u = getUser_(name);
    var good = !!u && safeEq_(hashPass_(u.salt, String(r.pass || '')), u.hash);
    if (!good) { noteFail_(fk); return { ok: false, error: 'bad_login' }; }
    if (u.blocked) return { ok: false, error: 'blocked' };
    if (!accessOk_(u, now_())) { clearFails_(fk); return { ok: false, error: accessErr_(u), until: u.until || u.nu || null, renewUrl: renewUrl_(u), acc: accInfo_(u).acc }; }
    clearFails_(fk);
    u.lastLogin = now_(); putUser_(name, u);
    return loginOk_(name, u);
  },

  me: function (r) {
    var a = auth_(r.token); if (a.error) return { ok: false, error: a.error };
    var out = withMailInfo_({ ok: true, user: a.name, role: a.user.role, mailMode: mailMode_(), mailTo: CFG.MAIL_TO, until: a.user.until || null, renewUrl: renewUrl_(a.user), phone: waMask_(a.user.phone), wa: !a.user.waOff, access: accessInfo_(a.user), acc: accInfo_(a.user).acc, buyUrl: accInfo_(a.user).buyUrl }, a.user);
    if (a.user.role === 'admin') out.mailQuotaLeft = mailQuotaLeft_();      // מכסת המייל היומית שנותרה (נמענים): למנהל בלבד; null = לא ידוע
    return out;
  },

  changePassword: function (r) {
    var a = auth_(r.token); if (a.error) return { ok: false, error: a.error };
    if (!validPass_(r.newPass)) return { ok: false, error: 'weak_pass' };
    var u = a.user, lk = 'pw:' + a.name;      // גם ניחוש הסיסמה הישנה (למי שמחזיק אסימון) מוגבל, כמו בכניסה
    if (lockedFor_(lk)) return { ok: false, error: 'locked', message: 'יותר מדי ניסיונות — נסו שוב בעוד ' + CFG.LOCK_MINUTES + ' דקות' };
    if (!safeEq_(hashPass_(u.salt, String(r.oldPass || '')), u.hash)) { noteFail_(lk); return { ok: false, error: 'bad_login' }; }
    clearFails_(lk);
    u.salt = randHex_(24); u.hash = hashPass_(u.salt, r.newPass); u.tv = (Number(u.tv) || 1) + 1; u.changed = now_();
    putUser_(a.name, u);
    return loginOk_(a.name, u);
  },

  // המנהל רואה את כל המשתמשים, וליד כל אחד: סוג חשבון (org), כמה בקשות שמר/שלח ומתי לאחרונה. totals = סיכומי היומן כולו לפי סוג הבקשה (kind), להפרדה בין הארגון למטיסים:
  // { org: { requests, sent }, pilot: { requests, sent } } — requests = רשומות ביומן, sent = שליחות חיות למשרד נוטאם (כמו sent ליד כל משתמש). בקשה ישנה בלי kind נספרת כארגונית.
  listUsers: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    var us = users_(), log = [], st = {}, logError = '', totals = { org: { requests: 0, sent: 0 }, pilot: { requests: 0, sent: 0 } };
    try { log = readLog_(); } catch (err) { logError = String(err && err.message || err); }   // תקלת יומן לא מונעת מהמנהל לחסום משתמשים
    log.forEach(function (e) {
      var s = st[e.user] || (st[e.user] = { requests: 0, sent: 0, lastRequest: 0, lastSent: 0 }), tk = totals[kindOf_(e)];
      s.requests++; tk.requests++; if (e.saved > s.lastRequest) s.lastRequest = e.saved;
      (e.sent || []).forEach(function (x) { if (sendKind_(x) === 'live' && sentOk_(x)) { s.sent++; tk.sent++; if (x.t > s.lastSent) s.lastSent = x.t; } });   // רק שליחות חיות למשרד נוטאם
    });
    var out = withMailInfo_({ ok: true, mailMode: mailMode_(), logError: logError, totals: totals, users: Object.keys(us).sort().map(function (k) {
      var u = us[k], s = st[k] || { requests: 0, sent: 0, lastRequest: 0, lastSent: 0 };
      return { user: k, role: u.role, org: isOrg_(u), blocked: !!u.blocked, created: u.created, changed: u.changed, lastLogin: u.lastLogin || null, requests: s.requests, sent: s.sent, lastRequest: s.lastRequest || null, lastSent: s.lastSent || null,
        email: u.email || '', until: u.until || null, source: u.source || 'manual', acc: accInfo_(u).acc, benefitMonths: (u.benefit && u.benefit.months) || null, blockedWhy: u.blockedWhy || '', reqOn: hasReq_(u, now_()), reqOff: !!u.reqOff, noReq: !!u.noreq, notice: hasNotice_(u, now_()), noticeUntil: u.nu || null, noticeOff: !!u.noticeOff, wa: u.phone ? (u.waOff ? 'off' : 'on') : 'none', adv: advOf_(u), advExplicit: advExplicit_(u) };
    }) }, a.user);
    out.mailQuotaLeft = mailQuotaLeft_();      // מכסת המייל היומית שנותרה (נמענים), למנהל בלבד; null = לא ידוע
    return out;
  },

  // יומן הבקשות: כל מי שהגיש בקשה (או רק משתמש מסוים), מהחדשה לישנה
  listRequests: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    var limit = Math.max(1, Math.min(200, Number(r.limit) || 100)), who = r.user ? String(r.user) : '', only = (r.kind === 'org' || r.kind === 'pilot') ? r.kind : '';   // kind (לא חובה): רק בקשות ארגוניות / של מטיסים
    var rows = readLog_().filter(function (e) { return (!only || kindOf_(e) === only) && (!who || e.user === who || e.lastUser === who || (e.sent || []).some(function (s) { return s.user === who; })); })
      .sort(function (x, y) { return y.saved - x.saved; }).slice(0, limit)
      .map(function (e) {
        // sentLive = שליחות חיות למשרד נוטאם; sentTest = מצב בדיקה (למבקש); sentSelf = "שלח רק לעצמי". כל שליחה נספרת באחד בלבד.
        // lastSent = השליחה החיה האחרונה למשרד אם יש (כדי שהזמן שמוצג ליד "נשלחה למשרד נוטאם" לא יהיה של שליחה לעצמו); אחרת האחרונה מכל סוג.
        var sent = e.sent || [], last = sent.length ? sent[sent.length - 1] : null, lastLive = null;
        sent.forEach(function (s) { if (sendKind_(s) === 'live' && sentOk_(s)) lastLive = s; });
        var shown = lastLive || last, kinds = sent.filter(sentOk_).map(sendKind_);
        return { name: e.name, kind: kindOf_(e), user: e.user, lastUser: e.lastUser, created: e.created, saved: e.saved, url: 'https://drive.google.com/drive/folders/' + e.id,
          sentLive: kinds.filter(function (k) { return k === 'live'; }).length, sentTest: kinds.filter(function (k) { return k === 'test'; }).length, sentSelf: kinds.filter(function (k) { return k === 'self'; }).length,
          lastSent: shown ? { t: shown.t, user: shown.user, mode: shown.mode, target: sendKind_(shown) === 'self' ? 'self' : 'office', st: shown.st || 'sent' } : null, ready: !!e.ready };
      });
    return { ok: true, requests: rows };
  },

  addUser: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    if (!validName_(r.newUser)) return { ok: false, error: 'bad_user' };
    if (!validPass_(r.newPass)) return { ok: false, error: 'weak_pass' };
    if (getUser_(r.newUser)) return { ok: false, error: 'exists' };
    // org: חשבון ארגוני (ברירת מחדל true — משתמש שהמנהל מוסיף ידנית הוא של הארגון) או false = מטיס עצמאי. מנהל הוא תמיד ארגוני. ערך שאינו בוליאני נדחה (לא מנחשים הרשאה)
    if (r.org != null && typeof r.org !== 'boolean') return { ok: false, error: 'bad_org' };
    var salt = randHex_(24), role = r.role === 'admin' ? 'admin' : 'user';
    var nu = { role: role, org: role === 'admin' || r.org !== false, blocked: false, tv: now_(),   // tv=זמן יצירה: משתמש שנמחק ונוצר מחדש באותו שם לא מחייה אסימונים ישנים
      salt: salt, hash: hashPass_(salt, r.newPass), created: now_(), changed: now_(), source: 'manual' };
    if (r.until) { var ut = parseUntil_(r.until); if (!ut) return { ok: false, error: 'bad_date' }; nu.until = ut; }
    // מטיס בניסיון (הטבה): מייל (לחידוש ולהודעות), טלפון לוואטסאפ ושם לברכה — כולם אופציונליים. מייל שכבר שייך לחשבון אחר נדחה.
    var em = '';
    if (r.email != null && String(r.email).trim() !== '') {
      em = normEmail_(r.email); if (!em) return { ok: false, error: 'bad_email' };
      if (emailUser_(em)) return { ok: false, error: 'email_exists' };
      nu.email = em;
    }
    if (r.phone != null && String(r.phone).trim() !== '') { var ph = waPhone_(r.phone); if (!ph) return { ok: false, error: 'bad_phone' }; nu.phone = ph; }
    if (r.displayName != null && String(r.displayName).trim() !== '') nu.displayName = String(r.displayName).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ').trim().slice(0, 40);
    if (r.trial === true) {
      if (!nu.until) return { ok: false, error: 'trial_needs_date' };      // ניסיון בלי תאריך סיום אינו ניסיון
      nu.source = 'trial'; nu.acc = 'benefit'; nu.noreq = true; nu.nu = nu.until; if (CFG.TRIAL_EVENT_ID) nu.ev = CFG.TRIAL_EVENT_ID;     // ניסיון: גישה להודעה על טיסה בלבד, עד התאריך
    }
    putUser_(r.newUser, nu);
    if (em) props_().setProperty(emailKey_(em), r.newUser);       // כך רכישה ו"הרשמה / חידוש מנוי" באותו מייל מאריכות את אותו חשבון, ולא פותחות חדש
    if (em && role === 'user') installNotify_(r.newUser, nu);       // מטיס שנוסף עם מייל (בניסיון): מייל התקנה והוראות
    return { ok: true };
  },

  // מנהל: הזמנת מטיס להודעה על טיסה. המטיס מקבל מייל עם קוד, ונרשם בעצמו (שם משתמש וסיסמה שהוא בוחר) — כמו מי שרכש כרטיס
  inviteUser: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    return inviteCore_(r, a.name);
  },
  // אפליקציית הצוות (שרת לשרת): אותה הזמנה, בלי התחברות מנהל — עם מפתח סודי (Script Property בשם TEAM_INVITE_KEY, לפחות 24 תווים). בלי המפתח ב-Script Properties הפעולה כבויה
  teamInvite: function (r) {
    var key = String(props_().getProperty('TEAM_INVITE_KEY') || ''), given = String(r.key || '');
    if (key.length < 24 || !safeEq_(given, key)) return { ok: false, error: 'unauthorized' };
    var by = 'מערכת הצוות' + (r.by ? ' (' + String(r.by).replace(/[<>\u0000-\u001f\u007f-\u009f]/g, ' ').trim().slice(0, 40) + ')' : '');
    return inviteCore_({ email: r.email, name: r.name, phone: r.phone, months: r.months }, by);
  },
  // אפליקציית הצוות (שרת לשרת, אותו מפתח): מתן הטבה ללא עלות לשירות אחד — 'requests' (בקשות טיסה) או 'notice' (הודעה על טיסה) — ל-1/2/3/6/12 חודשים.
  // יש חשבון: התקופה מתווספת לסוף התקופה הקיימת (או מהיום), אף פעם לא מקצרת ולא סוגרת גישה שנרכשה; השירות השני לא משתנה. אין חשבון: הזמנה במייל עם קוד, והזמן נספר מההרשמה.
  // op = מזהה הפעולה: אותה פעולה שנשלחה פעמיים (ניתוק) לא מוסיפה תקופה שנייה. התקופה נסגרת לבד בתאריך הסיום, כמו כל מנוי.
  teamGrant: function (r) {
    var key = String(props_().getProperty('TEAM_INVITE_KEY') || ''), given = String(r.key || '');
    if (key.length < 24 || !safeEq_(given, key)) return { ok: false, error: 'unauthorized' };
    var em = normEmail_(r.email), isReq = r.service === 'requests', mo = Number(r.months), t = now_(), op = String(r.op || '').slice(0, 60);
    if (!em) return { ok: false, error: 'bad_email' };
    if (!isReq && r.service !== 'notice') return { ok: false, error: 'bad_service' };
    if (GRANT_MONTHS_.indexOf(mo) < 0) return { ok: false, error: 'bad_months' };
    if (!isReq && noticeMode_() === 'off') return { ok: false, error: 'notice_off' };
    var by = 'מערכת הצוות' + (r.by ? ' (' + String(r.by).replace(/[<>\u0000-\u001f\u007f-\u009f]/g, ' ').trim().slice(0, 40) + ')' : '');
    var eu = emailUser_(em);
    if (!eu || !eu.user) {
      var prev = activeInvite_(em, t) || {};
      var j = inviteCore_({ email: em, name: r.name, phone: waPhone_(r.phone) ? r.phone : '', months: isReq ? (Number(prev.months) || 0) : mo, reqMonths: isReq ? mo : (Number(prev.reqMonths) || 0), grant: true }, by);
      return j.ok ? { ok: true, active: false, sent: true } : j;
    }
    var u = eu.user, k = isReq ? 'requests' : 'notice';
    if (u.blocked) return { ok: false, error: 'blocked' };
    if (isOrg_(u) || (isReq && !u.noreq && !u.reqOff && !Number(u.until))) return { ok: false, error: 'unlimited' };
    u.gift = u.gift || {};
    if (op && u.gift[k] && u.gift[k].op === op) return { ok: true, active: true, from: u.gift[k].from, until: u.gift[k].until };
    var cur = isReq ? (u.noreq ? 0 : Number(u.until) || 0) : Number(u.nu) || 0, was = isReq ? hasReq_(u, t) : hasNotice_(u, t);
    var start = cur > t ? cur : t, end = addMonthsClamp_(start, mo);
    if (isReq) { u.until = end; delete u.noreq; delete u.reqOff; } else { u.nu = end; delete u.noticeOff; if (u.noreq) u.until = end; }
    u.gift[k] = { from: start, until: end, months: mo, by: by, at: t, op: op };
    u.acc = accUp_(u.acc, 'benefit'); u.reminded = {};
    putUser_(eu.name, u);
    if (!was && !isReq) installNotify_(eu.name, u);
    return { ok: true, active: true, from: start, until: end };
  },
  // אפליקציית הצוות: מצב שני השירותים לפי מייל (עד 20 בקריאה): פעיל, עד מתי, והאם התקופה הנוכחית היא הטבה. בלי שמות, טלפונים או שם משתמש
  teamStatus: function (r) {
    var key = String(props_().getProperty('TEAM_INVITE_KEY') || ''), given = String(r.key || '');
    if (key.length < 24 || !safeEq_(given, key)) return { ok: false, error: 'unauthorized' };
    var t = now_(), L = Array.isArray(r.emails) ? r.emails.slice(0, 20) : [];
    return { ok: true, rows: L.map(function (e) {
      var em = normEmail_(e), eu = em ? emailUser_(em) : null, u = eu && eu.user, g = (u && u.gift) || {}, free = !!u && u.acc === 'benefit', iv = (em && !u && activeInvite_(em, t)) || null, op = String(r.op || '');
      var x = function (k) { return { opDone: !!(op && g[k] && g[k].op === op), from: (g[k] && g[k].from) || null, invited: !!iv && !!Number(k === 'requests' ? iv.reqMonths : iv.months) }; }, xr = x('requests'), xn = x('notice');
      return { email: em, account: !!u, invited: !!em && !u && !!activeInvite_(em, t),
        requests: { opDone: xr.opDone, from: xr.from, invited: xr.invited, active: !!u && !u.blocked && hasReq_(u, t), until: (u && !u.noreq && Number(u.until)) || null, gift: free || !!(u && g.requests && g.requests.until === Number(u.until)) },
        notice: { opDone: xn.opDone, from: xn.from, invited: xn.invited, active: !!u && !u.blocked && hasNotice_(u, t), until: (u && Number(u.nu)) || null, gift: free || !!(u && g.notice && g.notice.until === Number(u.nu)) } };
    }) };
  },
  // אפליקציית הצוות (שרת לשרת): ספירות מצטברות בלבד — מספרים, בלי שמות, מיילים או טלפונים — באותו מפתח TEAM_INVITE_KEY (בלי מפתח תקף הפעולה כבויה).
  // לכל שירות: total = נרשמו | active = פעילים עכשיו | soon = פעילים שמסתיימים ב-30 הימים הקרובים | ended = התקופה הסתיימה. חשבון מנהל / של הארגון אינו נספר; חשבון חסום נספר ב-blocked ואינו פעיל.
  // invited = הזמנות מנהל שעדיין ממתינות להרשמה. נשמר 5 דקות במטמון, כך שפתיחה חוזרת של האפליקציה לא סורקת את כל החשבונות.
  teamStats: function (r) {
    var key = String(props_().getProperty('TEAM_INVITE_KEY') || ''), given = String(r.key || '');
    if (key.length < 24 || !safeEq_(given, key)) return { ok: false, error: 'unauthorized' };
    var cache = CacheService.getScriptCache(), hit = cache.get('teamStats');
    if (hit) { try { var c = JSON.parse(hit); if (c && c.ok) return c; } catch (e) { /* מחשבים מחדש */ } }
    var t = now_(), soonEnd = t + 30 * 86400000, us = users_(), blocked = 0;
    var zero = function () { return { total: 0, active: 0, soon: 0, ended: 0 }; }, req = zero(), note = zero();
    Object.keys(us).forEach(function (n) {
      var u = us[n]; if (!u || isOrg_(u)) return;
      var bl = !!u.blocked; if (bl) blocked++;
      if (!u.noreq) {                                                 // מערכת בקשות הטיסה: ״until״ חסר = בלי הגבלה
        var un = Number(u.until) || 0;
        req.total++;
        if (!bl && hasReq_(u, t)) { req.active++; if (un && un <= soonEnd) req.soon++; }
        if (un && un <= t) req.ended++;
      }
      var nu = Number(u.nu) || 0;
      if (nu) {                                                       // ״הודעה על טיסה״
        note.total++;
        if (!bl && hasNotice_(u, t)) { note.active++; if (nu <= soonEnd) note.soon++; }
        if (nu <= t) note.ended++;
      }
    });
    var out = { ok: true, req: req, notice: note, blocked: blocked, invited: invites_().filter(function (i) { return Number(i.exp) > t; }).length };
    try { cache.put('teamStats', JSON.stringify(out), 300); } catch (e) { /* המטמון אינו חובה */ }
    return out;
  },
  listInvites: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    var t = now_();
    return { ok: true, invites: invites_().filter(function (i) { return Number(i.exp) > t; }).sort(function (x, y) { return (y.sentAt || 0) - (x.sentAt || 0); })
      .map(function (i) { return { email: i.email, name: i.name || '', phone: waMask_(i.phone), months: i.months, exp: i.exp, created: i.created || null, sentAt: i.sentAt || null, by: i.by || '' }; }) };
  },
  cancelInvite: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    var em = normEmail_(r.email); if (!em || !readInvite_(em)) return { ok: false, error: 'no_invite' };
    props_().deleteProperty(inviteKey_(em)); props_().deleteProperty(regKey_(em));      // גם הקוד שנשלח אליו מפסיק לעבוד
    return { ok: true };
  },
  resendInvite: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    var em = normEmail_(r.email), inv = em ? readInvite_(em) : null; if (!inv) return { ok: false, error: 'no_invite' };
    return inviteCore_({ email: em, name: inv.name, phone: inv.phone, months: inv.months, grant: !!inv.tg || !!inv.reqMonths || CFG.INVITE_MONTHS.indexOf(Number(inv.months)) < 0, reqMonths: inv.reqMonths }, a.name);
  },

  setBlocked: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    var u = getUser_(String(r.target || ''));
    if (!u) return { ok: false, error: 'no_user' };
    if (r.target === a.name) return { ok: false, error: 'self' };
    u.blocked = !!r.blocked; u.tv = (u.tv || 1) + 1;     // מבטל מיידית כל אסימון קיים
    putUser_(r.target, u);
    return { ok: true };
  },

  // מנהל: שינוי סוג חשבון (org: true = ארגוני, false = מטיס עצמאי). רק למשתמש שאינו מנהל — מנהל הוא תמיד ארגוני (is_admin). לא מבטל אסימונים: הסוג נקרא מהרשומה בכל קריאה.
  // משפיע על שליחות ובקשות חדשות בלבד; בקשות קיימות נשארות במקומן ובסוגן (kind)
  setOrg: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    var u = getUser_(String(r.target || ''));
    if (!u) return { ok: false, error: 'no_user' };
    if (typeof r.org !== 'boolean') return { ok: false, error: 'bad_org' };
    if (u.role === 'admin') return { ok: false, error: 'is_admin', message: 'חשבון מנהל הוא תמיד חשבון ארגוני' };
    u.org = r.org;
    putUser_(r.target, u);
    return { ok: true, org: r.org };
  },

  // מנהל: הרשאת תצוגה מתקדמת למשתמש (adv: true = מוצגת, false = מוסתרת), בלי קשר לסוג החשבון — גם למטיס שנרשם לבד. רק למשתמש שאינו מנהל: מנהל תמיד רואה (is_admin).
  // לא מבטלת אסימונים: ההרשאה נקראת מהרשומה בכל קריאה. מחזירה את הערך בפועל (advOf_). משתמש שלא הוכרע לגביו (או רשומה ישנה בלי השדה) נשאר בברירת המחדל לפי סוג החשבון
  setAdv: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    var u = getUser_(String(r.target || ''));
    if (!u) return { ok: false, error: 'no_user' };
    if (typeof r.adv !== 'boolean') return { ok: false, error: 'bad_adv' };
    if (u.role === 'admin') return { ok: false, error: 'is_admin', message: 'חשבון מנהל תמיד רואה את התצוגה המתקדמת' };
    u.adv = r.adv;
    putUser_(r.target, u);
    return { ok: true, adv: advOf_(u) };
  },

  resetPassword: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    var u = getUser_(String(r.target || ''));
    if (!u) return { ok: false, error: 'no_user' };
    if (!validPass_(r.newPass)) return { ok: false, error: 'weak_pass' };
    u.salt = randHex_(24); u.hash = hashPass_(u.salt, r.newPass); u.tv = (u.tv || 1) + 1; u.changed = now_();
    putUser_(r.target, u);
    return { ok: true };
  },

  // מחיקת משתמש משחררת את השם: מטיס חדש יכול להירשם באותו שם. לכן ביומן הבקשות שם המשתמש של הנמחק מוחלף בשם מוחלף ("<שם>:נמחק:<מזהה>") — validName_ אוסר ':', אז אי אפשר להירשם בשם הזה —
  // וכך המשתמש החדש לא יורש יומן: לא רואה, לא עורך ולא שולח את הבקשות של הקודם, ואין חשיפה של "כבר נשלח"/שעת שליחה שלו. הרשומות והתיקיות נשארות למנהל (listRequests מציג את השם המוחלף).
  // נעשה לפני מחיקת החשבון: אם היומן פגום/הדרייב נופל — המחיקה נכשלת (נכשל סגור, ואפשר לחסום את המשתמש במקום). מחיר מוסכם: מטיס שנמחק ונרשם מחדש מאבד את אזהרת הכפילות על בקשות שכבר שלח.
  deleteUser: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    if (!getUser_(String(r.target || ''))) return { ok: false, error: 'no_user' };
    if (r.target === a.name) return { ok: false, error: 'self' };
    var du = getUser_(r.target);
    var tomb = r.target + ':נמחק:' + randHex_(8), log = readLog_(), touched = false;
    log.forEach(function (e) {
      if (e.user === r.target) { e.user = tomb; touched = true; }
      if (e.lastUser === r.target) { e.lastUser = tomb; touched = true; }
      (e.sent || []).forEach(function (x) { if (x.user === r.target) { x.user = tomb; touched = true; } });
    });
    if (touched) writeLog_(log, '');
    // הכרטיסים משתחררים: אפשר להירשם מחדש איתם. מנקים רק מיפויים ששייכים לחשבון הזה (לא של מי שתפס את השם או הכתובת בעקבות מיפוי עקר)
    (du && du.orders || []).forEach(function (o) { if (orderOwner_(o) === r.target) props_().deleteProperty(orderKey_(o)); });
    if (du && du.email) {
      if (props_().getProperty(emailKey_(du.email)) === r.target) props_().deleteProperty(emailKey_(du.email));
      props_().deleteProperty(regKey_(normEmail_(du.email)));      // קוד הרשמה פתוח/מונה כשלונות של הכתובת
      props_().deleteProperty(mailRecKey_(normEmail_(du.email)));  // וסיכום מיילי ההרשמה של הכתובת (מכסת קודים יומית, חותמת "כבר קיים חשבון")
    }
    clearUserCounters_(r.target);
    delUser_(r.target);
    return { ok: true };
  },

  // מצב שליחה (מנהל בלבד): test = "שלח למשרד" נשלח רק למבקש עצמו (והארגון בעותק: סמוי ממטיס עצמאי, גלוי מחשבון ארגוני); live = למשרד נוטאם
  setMailMode: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    var m = r.mode === 'live' ? 'live' : 'test';
    props_().setProperty('MAIL_MODE', m);
    return withMailInfo_({ ok: true, mailMode: m }, a.user);
  },

  // ----- הרשמה וחידוש מנוי (ללא התחברות): רק למי שרכש כרטיס "בקשת אישורי טיסה" ששולם בפועל -----
  // כלל ברזל: התשובה כאן זהה בין אם יש כרטיס, חשבון או שום דבר, כדי שאי אפשר לברר דרכה מי רכש כרטיס או מי רשום. מייל יוצא רק לכתובת שהשרת אימת: זו שבהזמנה ששולמה ב-Wix
  // (נבדקת בשוויון מלא, ראו wixPaidOrders_) או זו ששמורה בחשבון (emailUser_) — מה שהוקלד בדף לא נשלח אליו קוד או פרטי חשבון בלי אחד משני אלה.
  // יוצא מן הכלל היחיד: הודעת "לא נמצא כרטיס" לכתובת שהוקלדה — טקסט קבוע לגמרי (שום קלט מהלקוח, בלי פרטי חשבון), רק אחרי ששאילתת Wix הצליחה, פעם ב-REG_NOTICKET_HOURS לכתובת ובתקציב משלה (REG_NOTICKET_*).
  // לכן כל השערים שמחזירים שגיאה עומדים *לפני* בדיקת הכרטיס ותלויים רק בכתובת שהוקלדה (מספר בקשות) ובמצב המערכת הכללי; מה שתלוי בכרטיס/חשבון (מכסת קודים לכתובת,
  // חותמת "כבר קיים חשבון", נעילת ניחושים, כשל שליחה) נדחה או נכשל *בשקט* — עם אותה תשובה { ok:true, sent:true } שמקבלת גם כתובת בלי כרטיס.
  //  1. מכסה לכתובת (REG_PER_EMAIL_HOUR) — נספרת בכל בקשה תקינה, גם בלי כרטיס (ספירה רק של מיילים שנשלחו הייתה מגלה בעלי כרטיס).
  //  2. מכסת המייל היומית של גוגל (עם רזרבה למשרד נוטאם) · 3. תקציב מיילי ההרשמה הכללי (נספר רק על מיילים שיצאו) · 4. שאילתות Wix (REG_WIX_PER_HOUR) — כולן כלליות.
  // בקשות זבל לכתובות שרירותיות אינן צורכות את תקציב המיילים, ולכן אינן חוסמות מטיס אמיתי; הן צורכות רק שאילתות Wix (מאות בשעה).
  // הודעה על טיסה (מטיס): הלקוח מריץ את הבדיקות ושולח את הסיכום; השרת בודק את הקלט מחדש, בונה את המייל מטקסט מנוקה בלבד ושולח.
  // NOTICE_MODE: off (ברירת מחדל) = נדחה | office = המייל למשרד הארגון בלבד (שלב ניסיון) | live = למטיס, עם עותק סמוי למשרד. כתובת המשרד אינה חוזרת ללקוח.
  flightNotice: function (r) {
    var a = auth_(r.token); if (a.error) return { ok: false, error: a.error };
    var mode = noticeMode_();
    if (mode === 'off') return { ok: false, error: 'notice_off' };
    if (!hasNotice_(a.user, now_())) return { ok: false, error: 'no_notice_access' };
    var n = cleanNotice_(r); if (!n) return { ok: false, error: 'bad_notice' };
    var org = orgAddr_();
    if (mode === 'office' && !org) return { ok: false, error: 'not_configured' };
    if (mode === 'live' && !a.user.email) return { ok: false, error: 'no_email' };
    if (readRateHit_('notice', a.name, CFG.NOTICE_PER_HOUR)) return { ok: false, error: 'rate', scope: 'user', kind: 'notice', message: 'יותר מדי הודעות על טיסה בשעה האחרונה — נסו שוב בעוד זמן מה' };
    var m = noticeMail_(a.user, a.name, n, mode);
    try {
      var o = { name: CFG.SENDER_NAME, replyTo: m.replyTo, subject: m.subject, body: m.body, htmlBody: m.htmlBody };
      if (mode === 'office') o.to = org; else { o.to = a.user.email; if (org && org.toLowerCase() !== String(a.user.email).toLowerCase()) o.bcc = org; }
      MailApp.sendEmail(o);
    } catch (e) { return { ok: false, error: 'mail_failed' }; }
    var u = getUser_(a.name); if (u) { u.lastNotice = now_(); putUser_(a.name, u); }
    var wa = mode === 'live' ? waSendUser_(a.user, 'summary', [String(a.user.displayName || '').trim() || 'מטיס', fmtDate_(new Date(n.date + 'T12:00:00Z').getTime())]) : { skipped: true };
    return { ok: true, mode: mode, wa: !!(wa && wa.ok) };
  },

  // מנהל: מפעיל או מפסיק שירות אחד למטיס מסוים — בלי לחסום אותו ובלי לגעת בשירות האחר.
  // service: 'requests' (מערכת בקשות הטיסה) | 'notice' (הודעה על טיסה). on:true = מפעיל (until = תאריך סיום YYYY-MM-DD; חובה אם אין תקופה בתוקף); on:false = מפסיק (גם אם שולם).
  setService: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    var u = getUser_(String(r.target || ''));
    if (!u) return { ok: false, error: 'no_user' };
    if (r.service !== 'requests' && r.service !== 'notice') return { ok: false, error: 'bad_service' };
    if (typeof r.on !== 'boolean') return { ok: false, error: 'bad_on' };
    var t = now_(), isReq = r.service === 'requests', offKey = isReq ? 'reqOff' : 'noticeOff', wasOn = isReq ? hasReq_(u, t) : hasNotice_(u, t);
    if (r.on) {
      var cur = isReq ? (u.noreq ? 0 : Number(u.until)) : Number(u.nu);
      if (r.until != null && String(r.until).trim() !== '') {
        var ut = parseUntil_(r.until); if (!ut) return { ok: false, error: 'bad_date' };
        if (isReq) { u.until = ut; delete u.noreq; } else { u.nu = ut; if (u.noreq) u.until = ut; }
        u.reminded = {};
      } else if (!(cur > t) && !(isReq && !u.noreq && !u.until)) return { ok: false, error: 'need_date' };   // מערכת בקשות הטיסה בלי תאריך סיום כלל = ללא הגבלה, ומפעילים בלי תאריך
      delete u[offKey];
    } else u[offKey] = true;
    putUser_(String(r.target), u);
    if (r.on && !wasOn && !isReq && hasNotice_(u, t)) installNotify_(String(r.target), u);     // הפעלה על ידי מנהל של שירות שלא היה פעיל: מייל התקנה והוראות
    return { ok: true, service: r.service, active: isReq ? hasReq_(u, t) : hasNotice_(u, t), off: !!u[offKey], until: (isReq ? (u.noreq ? null : u.until) : u.nu) || null };
  },

  // מטיס: טלפון לוואטסאפ (ברירת מחדל נלקח מכרטיס ה-Wix) וביטול/חידוש וואטסאפ. phone ריק = מוחקים. מחזיר טלפון מוסתר בלבד
  setPhone: function (r) {
    var a = auth_(r.token); if (a.error) return { ok: false, error: a.error };
    var u = a.user;
    if (r.phone !== undefined) {
      var raw = String(r.phone == null ? '' : r.phone).trim(), ph = waPhone_(raw);
      if (raw && !ph) return { ok: false, error: 'bad_phone' };
      if (ph) u.phone = ph; else delete u.phone;
    }
    if (r.wa !== undefined) { if (r.wa) delete u.waOff; else u.waOff = 1; }
    putUser_(a.name, u);
    return { ok: true, phone: waMask_(u.phone), wa: !u.waOff };
  },

  regStart: function (r) {
    var email = normEmail_(r.email);
    if (!email) return { ok: false, error: 'bad_email' };
    var cache = CacheService.getScriptCache(), t0 = now_(), hk = Math.floor(t0 / 3600000), ek = 'regE:' + sha256Hex_(email).slice(0, 20) + ':' + hk, wk = 'regW:' + hk;
    var ne = Number(cache.get(ek)) || 0, nw = Number(cache.get(wk)) || 0;
    if (ne >= CFG.REG_PER_EMAIL_HOUR) return { ok: false, error: 'rate', message: 'יותר מדי ניסיונות לכתובת הזו — נסו שוב בעוד זמן מה (עד שעה)' };
    // מכסת המיילים היומית של גוגל, עם רזרבה לשליחה האמיתית למשרד נוטאם: תנאי כללי שנבדק בתחילה, זהה לכל כתובת
    if (!mailQuotaOk_(1, CFG.MAIL_QUOTA_RESERVE_REG)) return quotaErr_();
    if (regBudgetFull_(cache, hk) || nw >= CFG.REG_WIX_PER_HOUR) return regBusyErr_();
    cache.put(ek, String(ne + 1), 3600); cache.put(wk, String(nw + 1), 3600);
    var rk = regKey_(email), prevRaw = props_().getProperty(rk), prev = readReg_(rk), orders;
    try { orders = wixPaidOrders_(email); } catch (e) { return { ok: false, error: wixErr_(e) }; }
    // כשלונות קוד מצטברים לכתובת בין קודים (חלון CODE_FAIL_HOURS): אחרי CODE_FAIL_MAX כשלונות לא נוצר קוד ולא נשלח מייל, והתשובה זהה לכתובת בלי כרטיס.
    // הבדיקה אחרי שאילתת Wix (ולא לפניה) כדי שגם כשל Wix יהיה זהה לכל הכתובות, כולל נעולות
    if (regLocked_(prev)) return regOk_();
    // 'noticket' = שאילתת Wix הצליחה (כשל כבר חזר למעלה) ואין כרטיס זכאי ואין חשבון: הודעה מנומסת שמסבירה מה חסר (ראו noTicketMail_). כל ענף שלא נדחה בשקט שולח בדיוק מייל אחד
    var eu = emailUser_(email), fresh = eligibleOrders_(orders), mode = '';
    var invOk = !(eu && eu.user) && !!activeInvite_(email, t0);       // הזמנה פעילה של המנהל (בלי חשבון): זכאי להירשם גם בלי כרטיס
    if (eu && eu.user) mode = fresh.length ? 'renew' : 'exists';
    else mode = (fresh.length || invOk) ? 'register' : 'noticket';
    var mk = mailRecKey_(email), mrec = readJsonProp_(mk), day = dayKey_(), codes = (mrec && mrec.d === day) ? Number(mrec.n) || 0 : 0, lastExists = Number(mrec && mrec.x) || 0;
    var msg, wroteReg = false, ntWrote = false, ntRaw = null;
    try {
      if (mode === 'noticket') {
        // תקציב משלה (REG_NOTICKET_*), לא מתקציב הקודים, ורזרבת עותקים כמו ב"כבר קיים חשבון": כתובות אקראיות לא מרוקנות לא את הקודים ולא את מכסת גוגל. חריגה = דילוג בשקט
        var ntLog = noTicketLog_(t0), ntH = sha256Hex_(email).slice(0, 10);
        if (!noTicketOk_(ntLog, ntH, t0) || !mailQuotaOk_(1, CFG.MAIL_QUOTA_RESERVE)) return regOk_();
        ntRaw = props_().getProperty(NOTICKET_PROP_);
        noTicketWrite_(ntLog, ntH, t0); ntWrote = true;       // נרשם לפני השליחה (נכשל סגור: אם הרישום נכשל לא שולחים) ומוחזר אם השליחה נכשלה — נספרים רק מיילים שיצאו
        msg = noTicketMail_(email, r.app);
      } else if (mode === 'exists') {
        // הודעת נימוס בלבד: פעם ב-REG_EXISTS_HOURS לכתובת (בלי להפריע לקודים), ומשאירה את הרזרבה של עותקים; אחרת מדלגים בשקט
        if (t0 - lastExists < CFG.REG_EXISTS_HOURS * 3600000 || !mailQuotaOk_(1, CFG.MAIL_QUOTA_RESERVE)) return regOk_();
        if (eu.user.noreq) {       // חשבון של ״הודעה על טיסה״ בלבד (כרטיס מפעיל אווירי / הטבה): נוסח משלו, כתובת התשובה — התמיכה הציבורית, והקישור לכרטיס שלו (בהטבה בלי כרטיס שהוגדר: פנייה לתמיכה)
          var supN = normEmail_(CFG.SUPPORT_EMAIL), buyN = renewUrl_(eu.user);
          msg = { to: email, name: CFG.SENDER_NAME, replyTo: supN || '', subject: 'כבר קיים חשבון להודעה על טיסה בכתובת הזו',
            body: 'שלום,\n\nכבר קיים חשבון באפליקציית ״הודעה על טיסה״ המשויך לכתובת הזו. שם המשתמש: ' + eu.name + (Number(eu.user.nu || eu.user.until) >= t0 ? '\nהגישה בתוקף עד ' + fmtDate_(eu.user.nu || eu.user.until) + '.' : '') + '\n\nאם שכחתם את הסיסמה — פנו לתמיכה' + (supN ? ' (' + supN + ')' : '') + ' ונאפס אותה.\n' + (buyN ? 'לרכישה או לחידוש: ' + buyN : 'להמשך השימוש לאחר סיום התקופה — פנו לתמיכה.') + '\n\nצוות הארגון הישראלי לרחפנים' };
        } else
        msg = { to: email, name: CFG.SENDER_NAME, replyTo: orgAddr_() || '', subject: 'כבר קיים חשבון לבקשות טיסה בכתובת הזו',
          body: 'שלום,\n\nכבר קיים חשבון בבקשות טיסה המשויך לכתובת הזו. שם המשתמש: ' + eu.name + (eu.user.until && Number(eu.user.until) >= t0 ? '\nהמנוי בתוך תוקף עד ' + fmtDate_(eu.user.until) + '.' : '') + '\n\nאם שכחת את הסיסמה — פנה לתמיכה' + (normEmail_(CFG.SUPPORT_EMAIL) ? ' (' + normEmail_(CFG.SUPPORT_EMAIL) + ')' : '') + ' ונאפס אותה.\nלחידוש מנוי: ' + CFG.RENEW_URL + '\n\nצוות הארגון הישראלי לרחפנים' };
      } else {
        if (codes >= CFG.REG_MAILS_PER_EMAIL_DAY) return regOk_();      // מכסת קודים יומית לכתובת: נדחה בשקט (אחרת התשובה הייתה מבדילה כתובת עם כרטיס)
        var code = ('000000' + (parseInt(randHex_(8), 16) % 1000000)).slice(-6), salt = randHex_(16);
        var carry = (prev && prev.fx > t0) ? { f: Number(prev.f) || 0, fx: prev.fx } : { f: 0, fx: 0 };   // מונה הכשלונות עובר לקוד החדש — לא מתאפס
        props_().setProperty(rk, JSON.stringify({ h: sha256Hex_(salt + ':' + code), s: salt, exp: t0 + CFG.CODE_TTL_MIN * 60000, tries: 0, f: carry.f, fx: carry.fx })); wroteReg = true;
        var nApp = r.app === 'notice' || (mode === 'register' && !fresh.length), appWord = nApp ? 'לאפליקציית בקשות טיסה ICD' : 'לבקשות טיסה';       // האפליקציה הנפרדת: בלי ״בקשות טיסה״ כשם המערכת; כתובת התשובה — התמיכה הציבורית
        msg = { to: email, name: CFG.SENDER_NAME, replyTo: nApp ? (normEmail_(CFG.SUPPORT_EMAIL) || '') : (orgAddr_() || ''), subject: (mode === 'renew' ? 'קוד לחידוש המנוי ' + appWord : 'קוד הרשמה ' + appWord) + ': ' + code,
          body: 'שלום,\n\nהקוד שלך ' + (mode === 'renew' ? 'לחידוש המנוי' : 'להרשמה ' + appWord) + ': ' + code + '\nהקוד תקף ל-' + CFG.CODE_TTL_MIN + ' דקות. אם לא ביקשת — אפשר להתעלם מהמייל.\n\nצוות הארגון הישראלי לרחפנים' };
      }
      MailApp.sendEmail(msg);
      wroteReg = false; ntWrote = false;
      if (mode === 'noticket') return regOk_();               // כבר נרשם בספר ההודעות; לא נספר בתקציב מיילי ההרשמה (קודים)
      // נספר רק אחרי שהמייל יצא
      regBudgetAdd_(cache, hk);
      props_().setProperty(mk, JSON.stringify({ d: day, n: mode === 'exists' ? codes : codes + 1, x: mode === 'exists' ? t0 : lastExists }));
    } catch (err) {
      // כשל שליחה (MailApp זרק, מכסה, כתיבה): לא מגלים אותו — אותה תשובה כמו לכתובת בלי כרטיס. הרשומה הקודמת חוזרת במקום להימחק (מוני הכשלונות וקוד קודם שעדיין תקף נשמרים)
      Logger.log('regStart: שליחת מייל נכשלה — ' + String(err && err.message || err));
      if (wroteReg) { try { if (prevRaw) props_().setProperty(rk, prevRaw); else props_().deleteProperty(rk); } catch (e2) { /* שמרני: ממשיכים */ } }
      if (ntWrote) { try { if (ntRaw) props_().setProperty(NOTICKET_PROP_, ntRaw); else props_().deleteProperty(NOTICKET_PROP_); } catch (e3) { /* שמרני: ממשיכים */ } }
    }
    return regOk_();
  },

  regFinish: function (r) {
    var email = normEmail_(r.email), code = String(r.code || '').replace(/\D/g, '');
    if (!email || code.length !== 6) return { ok: false, error: 'bad_code' };
    var rk = regKey_(email), rec = readReg_(rk), t0 = now_();
    if (!rec) return { ok: false, error: 'bad_code' };
    if (regLocked_(rec)) return { ok: false, error: 'bad_code' };          // יותר מדי כשלונות לכתובת בחלון — בלי להשוות בכלל (גם לקוד הנכון)
    if (!rec.h || rec.exp < t0 || rec.tries >= CFG.CODE_MAX_TRIES) { closeReg_(rk, rec); return { ok: false, error: 'bad_code' }; }
    if (!safeEq_(sha256Hex_(rec.s + ':' + code), rec.h)) {
      rec.tries++;
      if (!(rec.fx > t0)) { rec.f = 0; rec.fx = t0 + CFG.CODE_FAIL_HOURS * 3600000; }     // כשלון ראשון בחלון חדש
      rec.f = (Number(rec.f) || 0) + 1;
      props_().setProperty(rk, JSON.stringify(rec));
      return { ok: false, error: 'bad_code' };
    }
    // הקוד נכון: בודקים שוב מול Wix (ייתכן שההזמנה בוטלה/נוצלה בינתיים)
    var orders;
    try { orders = wixPaidOrders_(email); } catch (e) { return { ok: false, error: wixErr_(e) }; }
    var eu = emailUser_(email), fresh = eligibleOrders_(orders);
    var inv0 = (eu && eu.user) ? null : activeInvite_(email, now_());     // הזמנה פעילה של המנהל (רק לכתובת שעדיין בלי חשבון)
    if (!fresh.length && !inv0) { props_().deleteProperty(rk); return { ok: false, error: 'no_ticket' }; }
    var t = now_();
    if (eu && eu.user) {                                              // חידוש
      var u = eu.user, reqF = fresh.filter(function (o) { return o.scope !== 'notice'; }), noteF = fresh.filter(function (o) { return o.scope === 'notice'; });
      var newSvc = noteF.length && !Number(u.nu);          // שירות שלא היה לחשבון עד עכשיו — נשלח לו מייל התקנה והוראות
      var nu = reqF.length ? applyOrders_(u.noreq ? 0 : u.until, reqF) : 0, nn = noteF.length ? applyOrders_(u.nu, noteF) : 0;
      if ((reqF.length && nu <= t) || (noteF.length && nn <= t)) { props_().deleteProperty(rk); return { ok: false, error: 'ticket_expired' }; }
      if (reqF.length) { u.until = nu; delete u.noreq; delete u.reqOff; }                   // כרטיס של מערכת בקשות הטיסה: מאריך (או פותח) אותה
      if (noteF.length) { u.nu = nn; delete u.noticeOff; if (u.noreq) u.until = nn; }     // כרטיס של ההודעה על טיסה: מאריך אותה בלבד; רכישה חדשה מחזירה את השירות שהמנהל הפסיק
      noteOrders_(u, fresh); u.acc = accUp_(u.acc, accOfOrders_(fresh)); u.reminded = {}; u.renewed = t;
      fresh.forEach(function (o) { props_().setProperty(orderKey_(o.orderNumber), eu.name); });
      putUser_(eu.name, u); props_().deleteProperty(rk);
      welcomeNotify_(eu.name, u);
      if (newSvc) installNotify_(eu.name, u);
      return { ok: true, renewed: true, until: (noteF.length && !reqF.length) ? (u.nu || u.until) : (u.until || u.nu) };     // התאריך של השירות שחודש (רכישת הודעה על טיסה בלבד — תאריך ההודעה על טיסה)
    }
    var name = String(r.user || '').trim(), pass = String(r.pass || '');
    if (!name || !pass) return { ok: false, error: 'need_credentials' };     // הקוד נשאר תקף
    if (!validName_(name)) return { ok: false, error: 'bad_user' };
    if (!validPass_(pass)) return { ok: false, error: 'weak_pass' };
    if (getUser_(name)) return { ok: false, error: 'exists' };
    if (!fresh.length) {                       // הזמנה של המנהל (אין כרטיס): חשבון להודעה על טיסה בלבד, עד תאריך ההזמנה; שם המשתמש והסיסמה — שהמטיס בחר
      var si = randHex_(24), ni = { role: 'user', org: false, blocked: false, tv: t, salt: si, hash: hashPass_(si, pass), created: t, changed: t, source: 'invite', acc: 'benefit', benefit: { months: inv0.months, from: t, by: inv0.by || '' }, email: email, displayName: inv0.name || '', until: addMonthsClamp_(t, inv0.months), nu: addMonthsClamp_(t, inv0.months), noreq: true, orders: [], reminded: {}, lastLogin: t };
      if (inv0.reqMonths) {       // הטבה למערכת בקשות הטיסה (לבד או יחד עם ההודעה על טיסה)
        ni.until = addMonthsClamp_(t, Number(inv0.reqMonths)); delete ni.noreq; ni.benefit.reqMonths = inv0.reqMonths;
        if (!Number(inv0.months)) delete ni.nu;
      }
      if (inv0.tg || inv0.reqMonths) {       // הוזמן מכרטיס ההטבות: התקופה מסומנת כהטבה, כמו אצל מי שכבר היה לו חשבון
        ni.gift = {};
        if (inv0.tg && Number(inv0.months)) ni.gift.notice = { from: t, until: ni.nu, months: inv0.months, by: inv0.by || '', at: t };
        if (inv0.reqMonths) ni.gift.requests = { from: t, until: ni.until, months: inv0.reqMonths, by: inv0.by || '', at: t };
      }
      if (inv0.phone) ni.phone = inv0.phone;
      if (CFG.TRIAL_EVENT_ID) ni.ev = CFG.TRIAL_EVENT_ID;
      putUser_(name, ni);
      props_().setProperty(emailKey_(email), name);
      props_().deleteProperty(inviteKey_(email)); props_().deleteProperty(rk);
      welcomeNotify_(name, ni);
      installNotify_(name, ni);
      return loginOk_(name, ni);
    }
    var reqN = fresh.filter(function (o) { return o.scope !== 'notice'; }), noteN = fresh.filter(function (o) { return o.scope === 'notice'; });
    var untilR = reqN.length ? applyOrders_(0, reqN) : 0, untilN = noteN.length ? applyOrders_(0, noteN) : 0, until = reqN.length ? untilR : untilN;
    if ((reqN.length && untilR <= t) || (noteN.length && untilN <= t)) { props_().deleteProperty(rk); return { ok: false, error: 'ticket_expired' }; }
    var salt = randHex_(24), nu2 = { role: 'user', org: false, blocked: false, tv: t, salt: salt, hash: hashPass_(salt, pass), created: t, changed: t, source: 'ticket', acc: accOfOrders_(fresh), email: email, displayName: fresh[0].name || '', until: until, orders: [], reminded: {}, lastLogin: t };
    if (!reqN.length) nu2.noreq = true;                  // כרטיס של ההודעה על טיסה בלבד: אין גישה למערכת בקשות הטיסה
    if (noteN.length) nu2.nu = untilN;
    noteOrders_(nu2, fresh);
    putUser_(name, nu2);
    props_().setProperty(emailKey_(email), name);
    fresh.forEach(function (o) { props_().setProperty(orderKey_(o.orderNumber), name); });
    props_().deleteProperty(rk); props_().deleteProperty(inviteKey_(email));      // נרשם בכרטיס: גם הזמנה שהייתה לכתובת הזו הסתיימה
    welcomeNotify_(name, nu2);
    installNotify_(name, nu2);
    return loginOk_(name, nu2);
  },

  // מנהל: שינוי תאריך סיום מנוי של משתמש (until = YYYY-MM-DD, או ריק = ללא הגבלה)
  setExpiry: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    var u = getUser_(String(r.target || ''));
    if (!u) return { ok: false, error: 'no_user' };
    var ut = r.until ? parseUntil_(r.until) : 0;
    if (r.until && !ut) return { ok: false, error: 'bad_date' };
    if (u.noreq && Number(u.nu)) {              // חשבון של ״הודעה על טיסה״ בלבד (הטבה/כרטיס שלה): התוקף האמיתי הוא nu, ו-until עותק שלו. בלי תאריך אין תוקף — לא מוחקים
      if (!ut) return { ok: false, error: 'need_date' };
      u.nu = ut;
    }
    if (ut) u.until = ut; else delete u.until;
    u.reminded = {}; putUser_(r.target, u);
    return { ok: true, until: ut || null };
  },

  // מנהל: קביעת סוג הגישה של חשבון ישן (נרשם לפני שהסימון נוסף) לפי ההזמנות שלו ב-Wix: שולם בפועל = paid, כרטיס שהקופון הפך לחינם = coupon. לא משנה דבר אם ההזמנות לא נמצאו. אין דרך לקבוע ״שילם״ בלי הזמנה ששולמה
  verifyAcc: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    var target = String(r.target || ''), u = getUser_(target);
    if (!u) return { ok: false, error: 'no_user' };
    if (u.role === 'admin' || !u.email || !(u.orders || []).length) return { ok: false, error: 'no_orders' };
    if (u.acc) return { ok: true, acc: u.acc };       // כבר מסווג: הסוג רק עולה (בהרשמה / חידוש), לא נקבע מחדש כאן
    var orders;
    try { orders = wixPaidOrders_(normEmail_(u.email)); } catch (e) { return { ok: false, error: wixErr_(e) }; }
    var mine = orders.filter(function (o) { return u.orders.indexOf(o.orderNumber) >= 0; });
    if (!mine.length) return { ok: false, error: 'not_found' };
    u.acc = accOfOrders_(mine); putUser_(target, u);
    return { ok: true, acc: u.acc };
  },

  // מנהל: אבחון — מה Wix מחזיר עבור כתובת מייל (לבדיקת ההגדרה אחרי הפעלה ולתמיכה). לא משנה דבר.
  wixCheck: function (r) {
    var a = admin_(r); if (a.error) return { ok: false, error: a.error };
    var email = normEmail_(r.email);
    if (!email) return { ok: false, error: 'bad_email' };
    var orders;
    try { orders = wixPaidOrders_(email); } catch (e) { return { ok: false, error: wixErr_(e) }; }
    return { ok: true, requireMember: CFG.REQUIRE_MEMBER, orders: orders.map(function (o) {
      return { orderNumber: o.orderNumber, created: o.created, member: o.member, coupon: !!o.coupon, used: !!orderHolder_(o.orderNumber), by: orderHolder_(o.orderNumber), eligible: (!CFG.REQUIRE_MEMBER || o.member) && !orderHolder_(o.orderNumber) };
    }), account: (emailUser_(email) || {}).name || '' };
  },

  // פותח (או ממשיך) תיקיית בקשה. rid = מזהה בקשה שהדפדפן יוצר: אותה בקשה חוזרת לאותה תיקייה, ובקשה אחרת — גם באותו מקום ותאריך —
  // מקבלת תיקייה נפרדת. בקשה שכבר נשלחה "חי" אינה נערכת מחדש (מתחילים בקשה חדשה).
  // התיקייה נוצרת לפי סוג החשבון ברגע הפתיחה (kind נרשם ביומן): ארגוני ← "הארגון"; עצמאי ← "מטיסים/<שם המשתמש>" (ראו requestParent_). בקשה קיימת נשארת בתיקייה שלה.
  // התחלת שמירה מוחקת את קבצי הבקשה הקודמים בתיקייה ומאפסת את סימון ה"מוכנה"; רק saveEnd מסמן מוכנה.
  saveBegin: function (r) {
    var a = auth_(r.token); if (a.error) return { ok: false, error: a.error };
    var name = cleanFolderName_(r.folderName);
    if (!name) return { ok: false, error: 'bad_name' };
    var twin = typeof r.twin === 'string' ? cleanFolderName_(r.twin) : '';      // לא חובה: מפתח הכפילות "<מקום> — <תאריך הפעילות>" (ראו sendRequest). שם התיקייה הוא "<שם המבקש> - <מקום> - <תאריך הבקשה>" ואינו נושא את תאריך הפעילות; לקוח ישן לא שולח ו-base משמש כמו קודם
    var rid = String(r.rid || '');
    if (!/^[a-f0-9]{16,64}$/.test(rid)) return { ok: false, error: 'bad_rid' };
    var log = readLog_(), entry = findByRid_(log, rid), folder = null, t = now_(), unique, parentId;
    if (entry) {
      if (entry.user !== a.name && a.user.role !== 'admin') return { ok: false, error: 'forbidden' };
      if (liveSentAt_(entry)) return { ok: false, error: 'already_sent', sentAt: liveSentAt_(entry) };
      try { folder = DriveApp.getFolderById(entry.id); if (folder.isTrashed()) folder = null; } catch (err) { folder = null; }
    }
    if (!folder) {
      var cache = CacheService.getScriptCache(), nk = 'nf:' + sha256Hex_(a.name).slice(0, 16) + ':' + Math.floor(t / 3600000), made = Number(cache.get(nk)) || 0;
      if (made >= CFG.MAX_NEW_FOLDERS_PER_HOUR) return { ok: false, error: 'rate', message: 'יותר מדי בקשות חדשות בשעה האחרונה' };
      // תקרת בקשות פתוחות למשתמש (לא נשלחו חי, ונגעו בהן בחודש האחרון): מטיס אחד לא מנפח את היומן ואת הדרייב. רק בקשה חדשה נבדקת (שמירה חוזרת לא), ומנהל פטור.
      // בקשה שנשלחה חי, או שלא נגעו בה LOG_KEEP_DAYS ימים, אינה "פתוחה" — כך ששימוש רגיל לעולם לא נתקע בתקרה
      if (!entry && a.user.role !== 'admin' && openRequests_(log, a.name, t) >= CFG.MAX_OPEN_REQUESTS_PER_USER)
        return { ok: false, error: 'too_many_open', message: 'יש לכם יותר מדי בקשות שמורות שעדיין לא נשלחו (' + CFG.MAX_OPEN_REQUESTS_PER_USER + ') — שלחו או המתינו, ואם נדרש פנו לתמיכה' };
      cache.put(nk, String(made + 1), 3600);
      // סוג התיקייה לפי הבקשה (אם כבר ביומן: תיקייה שנמחקה נוצרת מחדש אצל בעליה, גם כשמנהל הוא שמשחזר), ואחרת לפי המשתמש שפותח. התיקיות העוטפות נוצרות רק כאן — אחרי כל הבדיקות
      var kind = entry ? kindOf_(entry) : (isOrg_(a.user) ? 'org' : 'pilot'), parent = requestParent_(kind, entry ? entry.user : a.name, log);
      parentId = parent.getId();
      unique = uniqueName_(log, name, rid, parentId);
      folder = parent.createFolder(unique);
      if (!entry) { entry = { id: folder.getId(), rid: rid, name: unique, user: a.name, kind: kind, created: t, sent: [] }; log.push(entry); }
    } else {
      parentId = entry.parent || CFG.ROOT_FOLDER_ID;
      unique = uniqueName_(log, name, rid, parentId);
      if (folder.getName() !== unique) folder.setName(unique);
      var old = folder.getFiles();
      while (old.hasNext()) { var of = old.next(); if (REQ_FILE_RE_.test(of.getName())) of.setTrashed(true); }   // אין שאריות מגרסה קודמת (שם אחר) שיצורפו בטעות
    }
    entry.id = folder.getId(); entry.name = unique; entry.base = name; if (twin) entry.twin = twin; entry.parent = parentId; entry.saved = t; entry.lastUser = a.name; entry.ready = false; entry.readyAt = 0;
    writeLog_(log, entry.id);
    // השם בדרייב ייחודי בתוך תיקיית האב, אבל מטיס רגיל מקבל בחזרה שם שחושב מהבקשות שלו בלבד — סיומת "(2)" שנגרמה מבקשה של מישהו אחר (למשל בעל קודם של אותו שם משתמש, שנמחק
    // והתיקייה האישית שלו נשארה) הייתה מגלה לו שקיימת בקשה כזו. קישור התיקייה בדרייב מוחזר למנהל בלבד: למטיס אין גישה אליה
    var out = { ok: true, folderId: folder.getId(), name: a.user.role === 'admin' ? unique : uniqueName_(log, name, rid, parentId, a.name) };
    if (a.user.role === 'admin') out.url = folder.getUrl();
    return out;
  },

  // סוף שמירה: מסמן את הבקשה "מוכנה לשליחה" רק אם הלקוח אישר שהיא מוכנה והתיקייה מכילה Word ותמונה
  saveEnd: function (r) {
    var a = auth_(r.token); if (a.error) return { ok: false, error: a.error };
    var folder = requestFolder_(r.folderId);
    if (!folder) return { ok: false, error: 'bad_folder' };
    var log = readLog_(), e = findById_(log, folder.getId());
    if (!e) return { ok: false, error: 'bad_folder' };
    if (e.user !== a.name && a.user.role !== 'admin') return { ok: false, error: 'forbidden' };
    var c = folderFiles_(folder);
    if (c.tooMany) return { ok: false, error: 'folder_full', message: folderFullMsg_() };      // תיקייה מנופחת (לא נוצרה דרך saveFile): לא מסמנים מוכנה
    // הצהרת המבקש: גרסת הנוסח ומועד האישור (מהדפדפן) נרשמות ביומן וב״נשלח — ....txt״. בלי הצהרה תקינה הבקשה אינה מסומנת מוכנה — גם כשדף ישן, בלי שער ההצהרה, נשאר פתוח בדפדפן
    var decl = declOf_(r.decl);
    e.decl = decl;
    e.ready = !!r.ready && c.hasDocx && c.hasImage && !!decl; e.readyAt = e.ready ? now_() : 0;
    writeLog_(log, e.id);
    return { ok: true, ready: e.ready };
  },

  // שמירת קובץ בתיקיית בקשה. רק סוגי הקבצים של בקשה (Word, KML, תמונות, JSON), ותקרות: קבצים ונפח לתיקייה (folder_full), ונפח העלאה לשעה וליום לכל משתמש (rate, kind:'upload').
  // חריגה מחזירה שגיאה ברורה ואינה מוחקת דבר ממה שכבר נשמר (גם לא מבטלת "מוכנה"). הסוגים המותרים סוגרים גם זיוף/דריסה של סימון "נשלח — ....txt" שהשרת כותב בתיקייה.
  saveFile: function (r) {
    var a = auth_(r.token); if (a.error) return { ok: false, error: a.error };
    var b64 = String(r.b64 || '');
    if (!b64 || b64.length > CFG.MAX_FILE_B64) return { ok: false, error: 'bad_file' };
    var folder = requestFolder_(r.folderId);
    if (!folder) return { ok: false, error: 'bad_folder' };     // כתיבה רק לתוך תיקיית הבקשות
    // כתיבה רק לבקשה שביומן, רק לבעליה (או מנהל), ולא לבקשה שכבר נשלחה חי. כתיבה לבקשה שסומנה "מוכנה" מבטלת את הסימון עד saveEnd.
    var log = readLog_(), e = findById_(log, folder.getId());
    if (!e) return { ok: false, error: 'bad_folder' };
    if (e.user !== a.name && a.user.role !== 'admin') return { ok: false, error: 'forbidden' };
    if (liveSentAt_(e)) return { ok: false, error: 'already_sent', sentAt: liveSentAt_(e) };
    var fname = cleanFileName_(r.name);
    if (!REQ_FILE_RE_.test(fname)) return { ok: false, error: 'bad_file', message: 'סוג קובץ לא נתמך (נשמרים רק Word, KML, תמונות ו-JSON של הבקשה)' };
    var size = Math.floor(b64.length * 3 / 4), use = folderUsage_(folder, fname);      // use: הקבצים שכבר בתיקייה, בלי הקובץ שיוחלף באותו שם
    if (use.count >= CFG.MAX_FOLDER_FILES || use.bytes + size > CFG.MAX_FOLDER_BYTES) return { ok: false, error: 'folder_full', message: folderFullMsg_() };
    var up = a.user.role === 'admin' ? null : uploadUsed_(a.name);
    if (up && (up.h + size > CFG.MAX_UPLOAD_BYTES_PER_HOUR || up.d + size > CFG.MAX_UPLOAD_BYTES_PER_DAY))
      return { ok: false, error: 'rate', scope: 'user', kind: 'upload', message: 'הגעתם למגבלת נפח ההעלאה ה' + (up.h + size > CFG.MAX_UPLOAD_BYTES_PER_HOUR ? 'שעתית (' + Math.round(CFG.MAX_UPLOAD_BYTES_PER_HOUR / 1048576) + 'MB בשעה)' : 'יומית (' + Math.round(CFG.MAX_UPLOAD_BYTES_PER_DAY / 1048576) + 'MB ביום)') + ' — נסו שוב מאוחר יותר' };
    if (e.ready) { e.ready = false; e.readyAt = 0; writeLog_(log, e.id); }
    var old = folder.getFilesByName(fname);
    while (old.hasNext()) old.next().setTrashed(true);           // גרסה חדשה מחליפה ישנה באותו שם
    var blob = Utilities.newBlob(Utilities.base64Decode(b64), String(r.mime || 'application/octet-stream'), fname);
    var file = folder.createFile(blob);
    if (up) uploadAdd_(up, size);
    return { ok: true, id: file.getId(), url: file.getUrl() };
  },

  // שליחת הבקשה במייל. target: 'office' (ברירת מחדל; כמו בשרת הישן) = "שלח למשרד", 'self' = "שלח רק לעצמי"; כל ערך אחר => bad_target.
  // הנמענים נקבעים בשרת בלבד (ראו mailPlan_ — לפי סוג החשבון, המצב והיעד): משרד נוטאם = CFG.MAIL_TO הקבוע (רק במצב חי + office), המבקש = כתובת המשתמש המחובר
  // השמורה אצלו (או כתובת הארגון, למשתמש בלי כתובת), וכתובת הארגון מקבלת עותק. שום שדה בבקשה לא קובע נמען. שם השולח (name) נקבע ב-senderName_: ארגוני — שם הארגון;
  // עצמאי — fromName מהבקשה (הגורם שהמטיס הצהיר עליו) אחרי ניקוי ועם סיומת קבועה. fromName אינו משפיע על שום דבר חוץ משם השולח, ואינו נקרא מחשבון ארגוני.
  // תנאים שנאכפים כאן ולא רק בדפדפן: הבקשה ביומן ונשמרה כ"מוכנה" (saveEnd), רק בעליה או מנהל שולחים אותה,
  // ב-office הלקוח חייב לציין באיזה מצב (test/live) הוצג למשתמש — אם המצב השתנה השרת לא שולח (mode_changed),
  // ושליחה חוזרת למשרד של בקשה שכבר נשלחה "חי" דורשת again:true במפורש. שליחה לעצמו אינה נחשבת "נשלחה למשרד נוטאם":
  // היא לא נועלת את הבקשה, לא חוסמת שליחה אמיתית ולא נבדקת מול expectMode — אבל נספרת בהגבלת הקצב וב"נשלח — ....txt".
  sendRequest: function (r) {
    var a = auth_(r.token); if (a.error) return { ok: false, error: a.error };
    var target = r.target === undefined ? 'office' : r.target;      // חסר => office (לקוח ישן); null/ריק/מחרוזת אחרת => נדחה
    if (target !== 'office' && target !== 'self') return { ok: false, error: 'bad_target' };
    var mode = mailMode_(), toOffice = target === 'office', org = isOrg_(a.user);
    if (toOffice && r.expectMode !== mode) return withMailInfo_({ ok: false, error: 'mode_changed', mailMode: mode }, a.user);
    var folder = requestFolder_(r.folderId);
    if (!folder) return { ok: false, error: 'bad_folder' };
    var subject = cleanSubject_(r.subject), body = cleanBody_(r.body);
    if (!subject || !body) return { ok: false, error: 'bad_mail' };

    var log = readLog_(), entry = findById_(log, folder.getId());
    if (!entry) return { ok: false, error: 'bad_folder' };
    if (entry.user !== a.name && a.user.role !== 'admin') return { ok: false, error: 'forbidden' };
    if (!entry.ready) return { ok: false, error: 'not_ready', message: 'הבקשה לא נשמרה כמוכנה לשליחה — יש להשלים את הבדיקות ולשמור שוב בדרייב' };
    if (toOffice && mode === 'live' && !r.again) {
      if (liveSentAt_(entry)) return { ok: false, error: 'already_sent', sentAt: liveSentAt_(entry) };
      // אותו מקום ותאריך שכבר נשלחו חי מבקשה אחרת של אותו מבקש (למשל אחרי רענון הדף, כשמזהה הבקשה אבד) — גם זו כפילות אפשרית למשרד נוטאם.
      // רק של אותו מבקש (entry.user): מטיסים שונים הם בקשות שונות ולגיטימיות, ומטיס לעולם לא מקבל הודעה או שעה על שליחה של מטיס אחר
      // המפתח: twin (מקום + תאריך הפעילות, ששולח הדף) ואם אין — base (בקשה ישנה, או לקוח ישן: שם התיקייה היה אז "<מקום> — <תאריך הפעילות>", ולכן שני הסוגים משווים באותו פורמט). שם התיקייה החדש כולל את תאריך הבקשה ולא את תאריך הפעילות, ולכן אינו מתאים להשוואה הזו
      var base = entry.twin || entry.base || entry.name, twin = 0;
      log.forEach(function (e) { if (e.id !== entry.id && e.user === entry.user && (e.twin || e.base || e.name) === base) twin = Math.max(twin, liveSentAt_(e)); });
      if (twin) return { ok: false, error: 'already_sent', sentAt: twin, similar: true };
    }

    // הגבלת קצב שעתית בדליים נפרדים לפי סוג ('o' = שליחה חיה למשרד נוטאם, 'c' = עותקים: לעצמו / בדיקה), כל אחד לכל משתמש ובסך הכול — עיון בעותקים לא חוסם שליחה אמיתית.
    // הדליים עולים לפני היציאה ויורדים בחזרה אם MailApp נכשל (שליחה שלא יצאה לא צורכת מכסה); ניסיונות שהגיעו עד MailApp נספרים בנפרד (tryKey) ואינם יורדים — תקרה נגד לולאת ניסיונות.
    var kind = (toOffice && mode === 'live') ? 'o' : 'c', lim = kind === 'o' ? { u: CFG.MAX_OFFICE_PER_HOUR, a: CFG.MAX_OFFICE_PER_HOUR_ALL } : { u: CFG.MAX_COPIES_PER_HOUR, a: CFG.MAX_COPIES_PER_HOUR_ALL };
    var cache = CacheService.getScriptCache(), hour = Math.floor(now_() / 3600000), uh = sha256Hex_(a.name).slice(0, 16);
    var allKey = 'sends:' + kind + ':' + hour, userKey = 'sends:u:' + kind + ':' + uh + ':' + hour, tryKey = 'sends:t:' + uh + ':' + hour;
    var sendsAll = Number(cache.get(allKey)) || 0, sendsUser = Number(cache.get(userKey)) || 0, tries = Number(cache.get(tryKey)) || 0;
    // חשבון ארגוני פטור מהתקרה הכוללת בלבד (לא מהאישית): מטיסים שמילאו את הדלי הכללי לא מרעיבים את הארגון. השליחה עדיין נספרת בסך הכול
    if (sendsUser >= lim.u) return rateErr_('user', kind);
    if (!org && sendsAll >= lim.a) return rateErr_('all', kind);
    if (tries >= CFG.MAX_SEND_ATTEMPTS_PER_HOUR) return rateErr_('user', 't');

    var c = folderFiles_(folder);
    if (c.tooMany) return { ok: false, error: 'folder_full', message: folderFullMsg_() };
    if (!c.hasDocx || !c.hasImage) return { ok: false, error: 'missing_files', message: 'חסר קובץ Word או תמונת מפה/תצ"א בתיקייה' };   // א-11 נספח ג': חובה לצרף מפה/תצ"א
    if (c.total > CFG.MAX_MAIL_BYTES) return { ok: false, error: 'too_big' };

    // המבקש = כתובת המשתמש המחובר (שמורה ומאומתת); בלי כתובת — כתובת הארגון. כתובת הארגון חייבת להיות ידועה: היא מקבלת עותק מכל שליחה של מטיס
    // וכתובת ה"השב ל" של חשבון ארגוני (נכשל סגור)
    var orgA = orgAddr_(), stored = requesterEmail_(a.user);
    if (!orgA) return { ok: false, error: 'no_owner' };
    var plan = mailPlan_(org, mode, target, stored, orgA), to = plan.to, sender = senderName_(a.user, r.fromName);
    // מכסת המיילים היומית של גוגל נספרת לפי נמענים (to+cc+bcc): בודקים מראש, כדי שהכשל יהיה ברור, לא יירשם "failed" ביומן ולא יצרוך קצב.
    // עותקים משאירים רזרבה (MAIL_QUOTA_RESERVE) לשליחה האמיתית למשרד ולקודי ההרשמה — מלבד חשבון ארגוני, שפטור מהרזרבה (הרזרבה נועדה לשמור מכסה *לארגון* מפני מטיסים).
    var need = plan.to.length + plan.cc.length + plan.bcc.length;
    if (!mailQuotaOk_(need, (kind === 'o' || org) ? 0 : CFG.MAIL_QUOTA_RESERVE)) return quotaErr_();
    var prefix = !toOffice ? '[עותק לעצמי — לא נשלח למשרד נוטאם] ' : mode === 'live' ? '' : '[בדיקה — לא נשלח למשרד נוטאם] ';
    // ביומן: שליחה לעצמו נרשמת כ-mode:'self' (ראו sendKind_) — לעולם לא כ"נשלחה חי"
    var sid = randHex_(12), t = logSentBegin_(a.name, folder.getId(), folder.getName(), toOffice ? mode : 'self', target, to, sid, sender);   // נרשם לפני היציאה: אם משהו קורס אחרי השליחה, אין מייל כפול
    cache.put(allKey, String(sendsAll + 1), 3600); cache.put(userKey, String(sendsUser + 1), 3600); cache.put(tryKey, String(tries + 1), 3600);
    try {
      var opts = { to: to.join(','), replyTo: plan.replyTo, name: sender, subject: prefix + subject, body: body, htmlBody: htmlBody_(body), attachments: c.blobs };   // body = גיבוי טקסטואלי, htmlBody = המייל שנראה (RTL, תבליטים)
      if (plan.cc.length) opts.cc = plan.cc.join(',');
      if (plan.bcc.length) opts.bcc = plan.bcc.join(',');
      MailApp.sendEmail(opts);
    } catch (err) {
      rateRefund_(cache, allKey); rateRefund_(cache, userKey);      // המייל לא יצא — לא צורכים מכסת שליחות (קריסה באמצע נשארת צרוכה: שמרני)
      try { logSentEnd_(folder.getId(), sid, 'failed'); } catch (e2) { /* הרשומה נשארת "בשליחה" — שמרני */ }
      throw err;
    }
    try { logSentEnd_(folder.getId(), sid, 'sent'); } catch (e3) { /* המייל כבר יצא; הרשומה נשארת "בשליחה" וממשיכה לחסום כפילות */ }
    // כתובת הארגון לא נחשפת למטיס עצמאי (בתשובה ובסימון): היא מוסתרת ממנו, אלא אם זו כתובתו השמורה. חשבון ארגוני רואה הכול
    var show = function (list) { return org ? list : list.filter(function (x) { x = String(x).toLowerCase(); return x !== orgA || x === stored; }); };
    var shownTo = show(to), shownCc = show(plan.cc);
    try {   // סימון בתוך תיקיית הבקשה, כדי שגם מי שפותח את התיקייה בדרייב יראה שנשלחה
      var kindName = !toOffice ? 'עותק לעצמו — לא נשלח למשרד נוטאם' : mode === 'live' ? 'חי — למשרד נוטאם' : 'בדיקה — למבקש בלבד, לא נשלח למשרד נוטאם';
      folder.createFile('נשלח — ' + Utilities.formatDate(new Date(t), 'Asia/Jerusalem', 'yyyy-MM-dd HH-mm') + (!toOffice ? ' (לעצמו)' : mode === 'live' ? '' : ' (בדיקה)') + '.txt',
        ['נשלח ע"י: ' + a.name, 'סוג חשבון: ' + (org ? 'ארגוני' : 'עצמאי'), 'שם השולח: ' + sender, 'יעד: ' + (toOffice ? 'משרד' : 'לעצמו'), 'מצב: ' + kindName,
          'אל: ' + (shownTo.length ? shownTo.join(', ') : '—'), 'עותק: ' + (shownCc.length ? shownCc.join(', ') : '—'), 'עותק סמוי לארגון: ' + (plan.bcc.length ? 'כן' : 'לא'),
          'הצהרת המבקש: ' + (entry.decl ? 'אושרה ' + entry.decl.at + ' (נוסח ' + entry.decl.v + ')' : 'לא נרשמה'),
          'נושא: ' + prefix + subject, 'קבצים: ' + c.names.join(' | ')].join('\n'), 'text/plain');
    } catch (e4) { /* הסימון אינו חיוני */ }
    // כתובת הארגון לא מוחזרת ללקוח אלא לחשבון ארגוני (to/cc של מטיס מכילים רק את כתובת המבקש וכתובות משרד נוטאם; ה-BCC לא מוחזר). adminCopy = כתובת הארגון בין הנמענים (בכל תפקיד)
    return { ok: true, mode: mode, target: target, to: shownTo, cc: shownCc, adminCopy: [].concat(plan.to, plan.cc, plan.bcc).some(function (x) { return String(x).toLowerCase() === orgA; }), from: sender, files: c.names, sentAt: t };
  },

  // יומן תקלות מהדף: דיווח אחד על תקלה בהכנת טיוטה / שליחה / שמירה / ZIP. הוא רק כותב שורה לקובץ טקסט בתיקייה הראשית — לא קורא, לא משנה ולא שולח דבר אחר. כל שדה נחתך ומנוקה משורות חדשות; מוגבל בקצב (לכל משתמש) ובגודל (הישן נמחק).
  // תיעוד בלבד: חריגה או חריגת קצב אינן מחזירות שגיאה לדף (הדף ממילא אינו ממתין לתשובה)
  clientLog: function (r) {
    var a = auth_(r.token); if (a.error) return { ok: false, error: a.error };
    if (readRateHit_('clog', a.name, CFG.MAX_CLIENT_LOGS_PER_HOUR)) return { ok: true, logged: false };
    var clean = function (v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').slice(0, n); };
    var stage = ({ draft: 1, send: 1, save: 1, zip: 1, backup: 1 })[String(r.stage)] === 1 ? String(r.stage) : 'other';
    var line = [Utilities.formatDate(new Date(now_()), 'Asia/Jerusalem', 'yyyy-MM-dd HH:mm:ss'), clean(a.name, 40), stage, clean(r.code, 60), clean(r.msg, 300), clean(r.ua, 160)].join(' | ');
    try {
      var root = DriveApp.getFolderById(CFG.ROOT_FOLDER_ID), it = root.getFilesByName(CFG.CLIENT_LOG_NAME), f = it.hasNext() ? it.next() : null;
      var text = (f ? String(f.getBlob().getDataAsString('UTF-8')).replace(/\s+$/, '') + '\n' : '') + line + '\n';
      while (text.length > CFG.CLIENT_LOG_MAX_CHARS) { var k = text.indexOf('\n'); if (k < 0 || k >= text.length - 1) break; text = text.slice(k + 1); }
      if (f) f.setContent(text); else root.createFile(CFG.CLIENT_LOG_NAME, text, 'text/plain');
      return { ok: true, logged: true };
    } catch (err) { return { ok: true, logged: false }; }
  },

  // ----- שלב ב׳: "הבקשות שלי" ובדיקה חוזרת. רק מוסיפות פעולות: שמירה ושליחה (saveBegin / saveFile / saveEnd / sendRequest) לא נוגעות בשום שדה או קובץ שהפעולות האלה כותבות -----

  // "הבקשות שלי": הבקשות של המשתמש המחובר (e.user === שמו; לא lastUser: מנהל ששמר בשם מטיס לא "גונב" לו שורה), מהחדשה לישנה, עד MAX_MYREQ_ROWS (למנהל MAX_MYREQ_ROWS_ADMIN).
  // נבנית מהיומן בלבד — אין קריאת דרייב לשורה (נעילת הסקריפט כללית). כל משתמש מחובר (לא חסום) רשאי, גם מטיס עצמאי; רק מנהל רשאי להעביר all:true (כל הבקשות) או user (בקשות משתמש אחר).
  // רשומה של משתמש שנמחק נושאת שם מוחלף (ראו deleteUser) ולכן לא מופיעה אצל מי שנרשם אחריו בשם הזה. קישור לתיקיית הדרייב (folderUrl) ושם הבעלים (user) — למנהל בלבד.
  myRequests: function (r) {
    var a = auth_(r.token); if (a.error) return { ok: false, error: a.error };
    var admin = a.user.role === 'admin', wantAll = r.all === true, hasUser = r.user !== undefined && r.user !== null && r.user !== '';
    if ((wantAll || hasUser) && !admin) return { ok: false, error: 'forbidden' };
    if (hasUser && typeof r.user !== 'string') return { ok: false, error: 'bad_user' };
    if (readRateHit_('myreq', a.name, CFG.MAX_MYREQ_PER_HOUR)) return readRateErr_();
    var who = hasUser ? r.user : a.name, cap = admin ? CFG.MAX_MYREQ_ROWS_ADMIN : CFG.MAX_MYREQ_ROWS;
    var log = readLog_(), mine = log.filter(function (e) { return e && typeof e === 'object' && (wantAll || e.user === who); })
      .sort(function (x, y) { return (Number(y.saved) || 0) - (Number(x.saved) || 0) || (Number(y.created) || 0) - (Number(x.created) || 0); });
    return { ok: true, requests: mine.slice(0, cap).map(function (e) { return myReqRow_(e, admin, log); }), total: mine.length };
  },

  // בקשה אחת במלואה (נתוני הבקשה ששמר הדפדפן, JSON) — לטעינת בקשה לבדיקה חוזרת. בעלים או מנהל. התיקייה חייבת להיות תיקיית בקשה תקפה ורשומה ביומן ולא בפח; הקובץ נבחר בשרת
  // (קובץ אחד ששמו מסתיים ב-" — נתוני הבקשה.json", בסריקה חסומה של MAX_RECORD_SCAN_FILES קבצים), נקרא רק אם גודלו עד MAX_RECORD_BYTES, ומוחזר רק אם הוא JSON תקין מסוג אובייקט.
  // תוכן הקובץ מגיע מהדפדפן ואינו אמין — השרת מחזיר אותו כמות שהוא והלקוח מאמת אותו לפני שימוש.
  getRequest: function (r) {
    var a = auth_(r.token); if (a.error) return { ok: false, error: a.error };
    var admin = a.user.role === 'admin';
    if (typeof r.folderId !== 'string' || !r.folderId) return { ok: false, error: 'bad_folder' };
    if (!admin && readRateHit_('rrec', a.name, CFG.MAX_RECORD_READS_PER_HOUR)) return readRateErr_();
    var folder = requestFolder_(r.folderId);
    if (!folder || folder.isTrashed()) return { ok: false, error: 'bad_folder' };
    var log = readLog_(), e = findById_(log, folder.getId());
    if (!e) return { ok: false, error: 'bad_folder' };
    if (e.user !== a.name && !admin) return { ok: false, error: 'forbidden' };
    var f = recordFile_(folder);
    if (!f) return { ok: false, error: 'no_record', message: 'לא נמצא קובץ נתוני הבקשה בתיקיית הבקשה' };
    if (f.getSize() > CFG.MAX_RECORD_BYTES) return { ok: false, error: 'too_big', message: 'קובץ נתוני הבקשה גדול מדי' };
    var rec = null;
    try {
      var txt = String(f.getBlob().getDataAsString('UTF-8'));
      rec = JSON.parse(txt.charCodeAt(0) === 0xfeff ? txt.slice(1) : txt);      // BOM בתחילת הקובץ נסבל (editor/כלי חיצוני)
      JSON.stringify(rec);      // קינון עמוק מאוד (שהפענוח עוד עובר) היה מפיל את בניית התשובה; רשומה אמיתית רדודה — כאן הוא נדחה כפגום
    } catch (err) { rec = null; }
    if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return { ok: false, error: 'bad_record', message: 'קובץ נתוני הבקשה פגום' };
    return { ok: true, meta: myReqRow_(e, admin, log), rec: rec };
  },

  // שמירת דוח "בדיקה חוזרת" (Word) לבקשה שכבר נשלחה (חי או בדיקה). בעלים או מנהל, ורק מי שיש לו תצוגה מתקדמת (advOf_; אחרת recheck_off).
  // הדוח נכתב בתת-התיקייה RECHECK_FOLDER_NAME של תיקיית הבקשה — לא בתיקייה עצמה: folderFiles_ מצרף למייל כל Word שבה, ו-MAX_FOLDER_FILES / MAX_FOLDER_BYTES נספרים עליה; תת-תיקייה אינה נראית להם,
  // ואינה נמחקת בניקוי של saveBegin. שם הקובץ נבנה בשרת בלבד (בלי שום שם מהלקוח). בתיקיית הבקשה נכתב סימון .txt ("לא צורף לבקשה שנשלחה ב-...") — גם הוא לא מצורף ולא נספר.
  // הפעולה לא נוגעת ב-ready, ב-sent[] ובקבצי הבקשה, ולכן אינה פותחת את הבקשה לעריכה ואינה משנה מה שיצורף בשליחה הבאה. הבקשה נשארת נעולה לשמירה (saveFile) אם נשלחה חי.
  // sum = ספירות הממצאים {a: חדשים, r: הוסרו, c: שונו} — מספרים שלמים בלבד (כל ערך אחר הופך ל-0); נרשמות ביומן ב-rc כ-[זמן, a, r, c].
  saveRecheck: function (r) {
    var a = auth_(r.token); if (a.error) return { ok: false, error: a.error };
    if (!advOf_(a.user)) return { ok: false, error: 'recheck_off', message: 'בדיקה חוזרת זמינה רק בתצוגה מתקדמת — פנו לבעל המערכת' };
    var b64 = r.b64;
    if (typeof b64 !== 'string' || !b64 || b64.length > CFG.MAX_RECHECK_B64 || b64.indexOf('UEsD') !== 0 || !/^[A-Za-z0-9+\/]+={0,2}$/.test(b64))
      return { ok: false, error: 'bad_file', message: 'הקובץ אינו דוח Word תקין' };
    var admin = a.user.role === 'admin';
    if (typeof r.folderId !== 'string' || !r.folderId) return { ok: false, error: 'bad_folder' };
    if (!admin && readRateHit_('rsave', a.name, CFG.MAX_RECHECK_SAVES_PER_HOUR)) return readRateErr_();
    var folder = requestFolder_(r.folderId);
    if (!folder || folder.isTrashed()) return { ok: false, error: 'bad_folder' };
    var log = readLog_(), e = findById_(log, folder.getId());
    if (!e) return { ok: false, error: 'bad_folder' };
    if (e.user !== a.name && !admin) return { ok: false, error: 'forbidden' };
    var sent = sentSummary_(e), rc = Array.isArray(e.rc) ? e.rc : [];
    if (!(sent.live || sent.test)) return { ok: false, error: 'not_sent', message: 'בדיקה חוזרת נשמרת רק לבקשה שנשלחה' };
    if (rc.length >= CFG.MAX_RECHECKS_PER_REQUEST) return { ok: false, error: 'recheck_limit', message: 'הגעתם למספר הבדיקות המרבי לבקשה זו — פנו לתמיכה' };
    var size = Math.floor(b64.length * 3 / 4), skip = folderIdSet_(log), subName = cleanFolderName_(CFG.RECHECK_FOLDER_NAME) || 'בדיקות חוזרות';
    var sub = findFolder_(folder, subName, skip);
    if (sub) { var use = subUsage_(sub); if (use.full || use.bytes + size > CFG.MAX_RECHECK_FOLDER_BYTES) return { ok: false, error: 'recheck_full', message: 'תיקיית הבדיקות החוזרות מלאה — פנו לתמיכה' }; }
    var up = admin ? null : uploadUsed_(a.name);
    if (up && (up.h + size > CFG.MAX_UPLOAD_BYTES_PER_HOUR || up.d + size > CFG.MAX_UPLOAD_BYTES_PER_DAY))
      return { ok: false, error: 'rate', scope: 'user', kind: 'upload', message: 'הגעתם למגבלת נפח ההעלאה ה' + (up.h + size > CFG.MAX_UPLOAD_BYTES_PER_HOUR ? 'שעתית (' + Math.round(CFG.MAX_UPLOAD_BYTES_PER_HOUR / 1048576) + 'MB בשעה)' : 'יומית (' + Math.round(CFG.MAX_UPLOAD_BYTES_PER_DAY / 1048576) + 'MB ביום)') + ' — נסו שוב מאוחר יותר' };
    var sm = r.sum && typeof r.sum === 'object' ? r.sum : {}, cnt = [cleanCount_(sm.a), cleanCount_(sm.r), cleanCount_(sm.c)];
    var t = now_(), stem = recheckStem_(t, sub, folder), name = stem + '.docx';
    sub = sub || childFolder_(folder, subName, skip);
    var file = sub.createFile(Utilities.newBlob(Utilities.base64Decode(b64), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', name));
    if (up) uploadAdd_(up, size);
    rc = rc.slice(-(CFG.MAX_RECHECKS_PER_REQUEST - 1)); rc.push([t, cnt[0], cnt[1], cnt[2]]); e.rc = rc;
    try { writeLog_(log, e.id); } catch (err) { try { file.setTrashed(true); } catch (e1) { /* מיטב המאמץ */ } throw err; }      // הרישום נכשל: לא משאירים דוח יתום שאינו נספר
    try {   // סימון בתיקיית הבקשה, כדי שגם מי שפותח את התיקייה בדרייב יראה שנעשתה בדיקה חוזרת ושהיא לא חלק ממה שנשלח
      folder.createFile(stem + '.txt', ['בדיקה חוזרת — דוח נפרד, לא חלק מהבקשה שנשלחה', 'נשמרה ע"י: ' + a.name, 'מתי: ' + Utilities.formatDate(new Date(t), 'Asia/Jerusalem', 'dd.MM.yyyy HH:mm'),
        'ממצאים: חדשים ' + cnt[0] + ' · הוסרו ' + cnt[1] + ' · שונו ' + cnt[2],
        'דוח זה לא צורף לבקשה שנשלחה ב-' + (sent.at ? fmtDate_(sent.at) : '—'), 'סוג השליחה: ' + (sent.mode === 'live' ? 'חי — למודיעין טיס' : 'בדיקה — למבקש בלבד, לא נשלח למודיעין טיס'),
        'קובץ הדוח: ' + subName + '/' + name].join('\n'), 'text/plain');
    } catch (e2) { /* הסימון אינו חיוני */ }
    var out = { ok: true, name: name, rechecks: rc.length };
    if (admin) out.url = file.getUrl();
    return out;
  },

  // ----- גיבוי מלא: כל קובץ שהדף בונה נשמר גם בעץ גיבוי נפרד בדרייב. בקשה: { token, rid, who, day, name, mime, b64 } (mime מתעלמים ממנו — הסוג נקבע בשרת לפי הסיומת). -----
  // המיקום: <CFG.BACKUP_PARENT_FOLDER_ID, ואם ריק — ההורה הראשון של ROOT_FOLDER_ID, ובלעדיו שורש הדרייב> / BACKUP_FOLDER_NAME / BACKUP_REGISTRY_NAME / "<who> - <place> - <dd.mm.yy>" (place לא חובה) — מחוץ לעץ הבקשות, ולכן requestFolder_ דוחה כל תיקייה בו
  // (saveFile / saveEnd / sendRequest / getRequest / saveRecheck מחזירות bad_folder), המייל מצרף רק מתיקיות בקשה, ו-myRequests / היומן אינם יודעים עליו. אין פעולה שמוחקת, מפרטת או קוראת ממנו — לאף מטיס.
  // מי רואה את העץ נקבע בשיתוף של תיקיית ההורה, שהעץ יורש — לא בקוד. בדיקת שיתוף חובה בפריסה: README, "בדיקת שיתוף".
  // תיקיית הבקשה נמצאת לפי ה-rid: קודם הזיכרון (rid ← מזהה תיקייה, מטמון ו-Script Properties; מאומת ב-getFolderById + ה-rid בתיאור), ורק כשאין — חיפוש לפי שם, חסום: "<שם>", "<שם> (2)"… עד BACKUP_MAX_CANDIDATES (בלי סריקת הרישום כולו).
  // תיקייה שבתיאור שלה {rid, acct, n, b, v} ה-rid הזה היא התיקייה. acct = החשבון שפתח אותה (עקבת ביקורת; who הוא תווית תצוגה בלבד) — חשבון אחר שאינו מנהל מקבל forbidden ולא כותב דבר.
  // n, b = כמה קבצים וכמה בייטים נכתבו אליה (בלי סריקה בכל קריאה; הם גם מקור התקרות), v = מספר הגרסה הגבוה ביותר שנתנו בה (בלי סריקה ליצירת מספר הגרסה הבא).
  // הקובץ: sha256 של הבייטים בתיאורו. אותו שם ואותם בייטים — status:'same' בלי כתיבה; אותו שם ובייטים אחרים — הישן משנה שם ל-"<שם> (גרסה N)<סיומת>" והחדש נכתב בשם הרגיל (status:'versioned'); אחרת 'created'. לעולם לא נמחק ולא נשלח לפח דבר.
  // תשובה: { ok, status, name, folder } — folder = שם התיקייה לתצוגה (למי שאינו מנהל: בלי סיומת (2) שנגרמה מבקשה של מישהו אחר); url של התיקייה — למנהל בלבד. אף מזהה או קישור דרייב לא חוזרים למטיס, גם לא בשגיאה.
  // כשל דרייב/מכסה מוחזר כ-backup_failed / backup_quota בעברית, בלי הודעת החריגה הגולמית (היא נרשמת ביומן ההרצה בלבד). כל הפעולה רצה תחת נעילת הסקריפט של doPost, ולכן עלות הדרייב לקריאה חסומה במבנה:
  // בקשה זכורה ≈ 10 קריאות; בקשה חדשה ≤ (BACKUP_MAX_CANDIDATES+1)*(1+BACKUP_MAX_SAME_NAME) + 15; גרסה — O(1) בלי קשר למספר הגרסאות. בנוסף: BACKUP_MAX_CALLS_PER_HOUR (כל קריאה נספרת), BACKUP_MAX_WRITES_PER_HOUR / PER_DAY, ותקציבי הנפח.
  // סדר הדחיות — מהזולה ליקרה, כך שמי שכבר חרג אינו יכול להחזיק את הנעילה: (0 קריאות דרייב) תקרת הקריאות, קלט פסול, בעלות מהמטמון (forbidden), ובקשה שאינה זכורה של משתמש שחרג מתקציב הכתיבות / הנפח / התיקיות החדשות (rate) — כל אלה לפני רישום וחיפוש שם;
  // (2 קריאות) forbidden מהזיכרון; (3-4 קריאות) תקציב כתיבות / נפח של בקשה זכורה ותקרות התיקייה — אחרי בדיקת 'same', שאינה צורכת תקציב; (עד ~99) חיפוש שם, רק לבקשה חדשה או שנגרעה מהזיכרון, רק למי שבתוך התקציבים, ולא יותר מ-BACKUP_MAX_NEW_FOLDERS_PER_HOUR בשעה לכל משתמש.
  backupFile: function (r) {
    var a = auth_(r.token); if (a.error) return { ok: false, error: a.error };
    var admin = a.user.role === 'admin';
    try {
      // תקרת קריאות לשעה: נספרת לפני כל בדיקה אחרת, ולכן גם קריאה פסולה / same / forbidden צורכת ממנה. מנהל פטור
      if (!admin && readRateHit_('bkc', a.name, CFG.BACKUP_MAX_CALLS_PER_HOUR)) return backupRate_('יותר מדי פעולות גיבוי בשעה האחרונה — נסו שוב בעוד זמן מה');
      // קלט: הכול נבדק לפני כל קריאת דרייב, ורק מחרוזות (מערך/אובייקט במקום טקסט נדחה). כל מה שאחרי האימות בתוך try אחד: שום חריגה גולמית לא יוצאת (ראו backupFail_)
      var rid = typeof r.rid === 'string' ? r.rid : '';
      if (!/^[a-f0-9]{16,64}$/.test(rid)) return backupErr_('bad_rid', 'מזהה הבקשה אינו תקין');
      var dd = backupDay_(r.day);
      if (!dd) return backupErr_('bad_day', 'תאריך הבקשה אינו תקין');
      var fname = backupFileName_(r.name);
      if (!fname) return backupErr_('bad_file', 'סוג הקובץ אינו נתמך בגיבוי');
      var b64 = typeof r.b64 === 'string' ? r.b64 : '';
      // base64 תקני בלבד: אלף-בית, ריפוד רק בסוף, ואורך שהוא כפולה של 4. Utilities.base64Decode האמיתי עלול לזרוק על אורך אחר (וההדמיה מפענחת בסלחנות), ולכן הבדיקה כאן — דטרמיניסטית, לפני כל פענוח וכל קריאת דרייב, ועם bad_file ולא backup_failed. בלי סבלנות לרווחים (כמו saveRecheck)
      if (!b64 || b64.length > CFG.MAX_FILE_B64 || b64.length % 4 !== 0 || !/^[A-Za-z0-9+\/]+={0,2}$/.test(b64)) return backupErr_('bad_file', 'הקובץ ריק, גדול מדי או אינו תקין');
      var who = backupText_(typeof r.who === 'string' ? r.who : '', CFG.BACKUP_WHO_MAX) || backupText_(a.name, CFG.BACKUP_WHO_MAX) || CFG.SENDER_FALLBACK;
      var place = backupText_(typeof r.place === 'string' ? r.place : '', CFG.BACKUP_PLACE_MAX);      // לא חובה (לקוח ישן לא שולח): בלעדיו התיקייה "<שם המבקש> - <dd.mm.yy>"
      var base = backupBase_(who, place, dd), cache = CacheService.getScriptCache(), ownerKey = 'bko:' + sha256Hex_(rid).slice(0, 24);
      // שכבת הגנה נוספת (מיטב המאמץ, עד 6 שעות — המטמון אינו מתמיד): מזהה בקשה שכבר נפתח בידי חשבון אחר נדחה בלי שום קריאת דרייב, גם כשהתווית who שונה.
      // הבדיקה המתמדת היא ה-acct בתיאור התיקייה למטה (גם כשהתיקייה נמצאה לפי הזיכרון ולא לפי השם). מנהל פטור
      var owner = cache.get(ownerKey);
      if (owner && owner !== a.name && !admin) return backupErr_('forbidden', 'מזהה הבקשה שייך למשתמש אחר');
      var bytes = Utilities.base64Decode(b64), size = bytes.length;
      if (!size) return backupErr_('bad_file', 'הקובץ ריק');
      var hash = bytesToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes));
      // איתור תיקיית הבקשה: זיכרון (מאומת) ← אחרת חיפוש לפי שם. הרישום (והחיפוש) נדרשים רק כשהבקשה אינה זכורה
      var folder = null, meta = null, registry = null, free = '', remembered = backupMemoGet_(rid, cache);
      if (remembered) { var mf = backupMemoFolder_(remembered, rid); if (mf) { folder = mf.folder; meta = mf.meta; } }
      var up = admin ? null : uploadUsed_(a.name, true);      // תקציבי הכתיבות והנפח של המשתמש: מטמון + Script Properties בלבד, בלי דרייב
      if (!folder) {
        // בקשה שאינה זכורה (אין רשומה, או שהיא לא אומתה מול הדרייב): כאן ורק כאן החיפוש לפי שם יקר (רישום + עד BACKUP_MAX_CANDIDATES+1 שמות). משתמש שכבר חרג מתקציב כתיבות / נפח / תיקיות חדשות נדחה לפניו, בלי שום קריאת דרייב:
        // בקשה חדשה תיחסם בהמשך בכל מקרה, ובקשה ישנה שנגרעה מהזיכרון תקבל rate במקום 'same' עד שהתקציב מתאפס (בקשה זכורה אינה מושפעת: היא ממשיכה לקבל 'same' גם בתקרה). שום תוכן לא אובד — הקובץ נשאר אצל הדף ונשלח שוב. מנהל פטור
        if (!admin) {
          var over = backupBudgetHit_(up, size) || backupNewFolderHit_(a.name, cache);
          if (over) return over;
          var nk = backupNewKey_(a.name);
          cache.put(nk, String((Number(cache.get(nk)) || 0) + 1), 3600);      // כל חיפוש שם נספר, גם כשנמצאה תיקייה קיימת (זיכרון שנגרע) או שהוא נגמר ב-forbidden: תקרה קשיחה על כמות החיפושים לשעה. נספר לפני החיפוש/היצירה (כמו saveBegin): כשל באמצע אינו מאפשר לולאה בלי תקרה
        }
        registry = backupRegistry_();
        var found = backupFindFolder_(registry, base, rid); folder = found.folder; meta = found.meta; free = found.free;
        if (folder) backupMemoPut_(rid, folder.getId(), cache);
      }
      if (folder && meta.acct !== a.name && !admin) return backupErr_('forbidden', 'מזהה הבקשה שייך למשתמש אחר');
      if (!folder && !free) return backupErr_('backup_full', 'יש יותר מדי בקשות באותו שם ובאותו תאריך');
      var hits = folder ? backupSameName_(folder, fname) : [], status = 'created';
      var done = function (st) {
        cache.put(ownerKey, meta.acct, 21600);
        cache.put('bkf:' + backupMemoKey_(rid), folder.getId(), 21600);      // בקשה פעילה נשארת זכורה במטמון
        var out = { ok: true, status: st, name: fname, folder: admin ? folder.getName() : backupDisplay_(folder.getName()) };
        if (admin) out.url = folder.getUrl();
        return out;
      };
      if (hits.some(function (f) { return backupSameBytes_(f, hash, size); })) return done('same');      // אותם בייטים כבר מגובים — בלי כתיבה ובלי צריכת תקציב
      // מכאן כותבים (קובץ חדש או גרסה): תקציב הכתיבות והנפח האישי, תקרות התיקייה, ובתיקייה חדשה גם קצב פתיחת תיקיות
      var budget = backupBudgetHit_(up, size); if (budget) return budget;
      if (folder ? (meta.n >= CFG.BACKUP_MAX_FILES || meta.b + size > CFG.BACKUP_MAX_BYTES) : size > CFG.BACKUP_MAX_BYTES)
        return backupErr_('backup_full', 'תיקיית הגיבוי של הבקשה מלאה (עד ' + CFG.BACKUP_MAX_FILES + ' קבצים או ' + Math.round(CFG.BACKUP_MAX_BYTES / 1048576) + 'MB) — פנו לתמיכה');
      if (!folder) {
        meta = { rid: rid, acct: a.name, n: 0, b: 0, v: 0 };
        folder = registry.createFolder(free);
        folder.setDescription(JSON.stringify(meta));
        backupMemoPut_(rid, folder.getId(), cache);      // מיד אחרי היצירה: הקריאה הבאה (גם כשאינדקס החיפוש של דרייב עוד לא עודכן) מוצאת אותה לפי המזהה
      }
      if (hits.length) {      // אותו שם, בייטים אחרים: הישן נשמר בשם גרסה (לפני יצירת החדש — כשל באמצע משאיר הכול קיים, רק בשם אחר)
        hits.forEach(function (f) { f.setName(backupVersionName_(folder, fname, meta)); });
        status = 'versioned';
      }
      var file = folder.createFile(Utilities.newBlob(bytes, backupMime_(fname), fname));
      // החיוב מיד אחרי הכתיבה ולפני כל פעולה אופציונלית: כשל ב-setDescription של הגיבוב (או בעדכון המונים) אינו משאיר כתיבה בלי חיוב, וכשל ב-createFile עצמו אינו מחויב.
      // הגיבוב שלא נכתב אינו מאבד דבר: הניסיון החוזר מזהה את הקובץ לפי הבייטים ומחזיר 'same' (בלי כתיבה ובלי חיוב נוסף). מוני התיקייה נכתבים גם כשהגיבוב נכשל (finally), והכשל עצמו חוזר ללקוח כ-backup_failed
      if (up) uploadAdd_(up, size);
      meta.n++; meta.b += size;
      try { file.setDescription('sha256:' + hash); }
      finally { try { folder.setDescription(JSON.stringify(meta)); } catch (e1) { Logger.log('backupFile: עדכון המונים נכשל (הקובץ נשמר) — ' + String(e1 && e1.message || e1).slice(0, 300)); } }
      return done(status);
    } catch (err) {
      return backupFail_(err);
    }
  }
};

/* ---------- שלב ב׳: "הבקשות שלי" ובדיקה חוזרת — עזרים ---------- */
// סיכום השליחות של בקשה ליומן: live / test = כמה שליחות שלא נכשלו (sentOk_) בכל סוג, ו-at / mode = המועד והמצב של השליחה האחרונה — חיה אם יש כזו, אחרת בדיקה (0 / '' כשאין).
// "לעצמו" (sendKind_ === 'self') אינה שליחה למשרד ואינה נספרת בשום שדה. אותו סיווג כמו liveSentAt_: שליחה שלא ידוע אם הסתיימה ('sending') נחשבת שליחה (שמרני)
function sentSummary_(e) {
  var out = { live: 0, test: 0, at: 0, mode: '' }, lastLive = 0, lastTest = 0;
  ((e && e.sent) || []).forEach(function (s) {
    if (!s || !sentOk_(s)) return;
    var k = sendKind_(s), t = Number(s.t) || 0;
    if (k === 'live') { out.live++; if (t > lastLive) lastLive = t; } else if (k === 'test') { out.test++; if (t > lastTest) lastTest = t; }
  });
  if (out.live) { out.at = lastLive; out.mode = 'live'; } else if (out.test) { out.at = lastTest; out.mode = 'test'; }
  return out;
}
// שורה ל"הבקשות שלי" (גם meta של getRequest). state: draft = לא נשלחה למשרד (גם לא בבדיקה), sent_test = נשלחה רק במצב בדיקה, sent_live = נשלחה חי.
// folderUrl ו-user — למנהל בלבד (למטיס אין גישה לדרייב, ושם בעלים אחר לא רלוונטי לו)
// log: לשם תצוגה למי שאינו מנהל — השם מחושב כמו ב-saveBegin, לפי בקשות אותו משתמש בלבד: סיומת "(2)" שנגרמה מבקשה של מישהו אחר (עמית בארגון, או בעל קודם של אותו שם משתמש שנמחק) הייתה מגלה שקיימת בקשה כזו
function myReqRow_(e, admin, log) {
  var shown = e.name;
  if (!admin && Array.isArray(log)) { try { shown = uniqueName_(log, e.base || e.name, e.rid, e.parent || CFG.ROOT_FOLDER_ID, e.user); } catch (err) { shown = e.name; } }
  var s = sentSummary_(e), row = { id: e.id, name: shown, kind: kindOf_(e), created: Number(e.created) || 0, saved: Number(e.saved) || 0, ready: !!e.ready,
    state: s.live ? 'sent_live' : s.test ? 'sent_test' : 'draft', sentAt: s.at, sentMode: s.mode, sentLive: s.live, sentTest: s.test, rechecks: Array.isArray(e.rc) ? e.rc.length : 0 };
  if (admin) { row.folderUrl = 'https://drive.google.com/drive/folders/' + e.id; row.user = e.user; }
  return row;
}
// הגבלת קצב שעתית לקריאות (מונה ב-CacheService לכל משתמש): true = עברו את התקרה (לא נספר), אחרת הקריאה נספרת
function readRateHit_(kind, name, limit) {
  var cache = CacheService.getScriptCache(), k = kind + ':' + sha256Hex_(name).slice(0, 16) + ':' + Math.floor(now_() / 3600000), n = Number(cache.get(k)) || 0;
  if (n >= limit) return true;
  cache.put(k, String(n + 1), 3600);
  return false;
}
function readRateErr_() { return { ok: false, error: 'rate', scope: 'user', kind: 'read', message: 'יותר מדי פעולות בשעה האחרונה — נסו שוב בעוד זמן מה' }; }
// מספר שלם 0..99999 (ספירת ממצאים מהלקוח); כל ערך אחר (טקסט, שלילי, NaN, אובייקט) הופך ל-0
function cleanCount_(v) { return (typeof v === 'number' && v >= 0) ? Math.min(Math.floor(v), 99999) : 0; }
var RECORD_SUFFIX_ = ' — נתוני הבקשה.json';   // כמו שהדף כותב אותו: "<שם המבקש> - <מקום> - <תאריך הבקשה> — נתוני הבקשה.json" (הסיומת במקף ארוך; הבסיס שלפניה במקף רגיל — השרת בודק רק את הסיומת)
// קובץ נתוני הבקשה בתיקייה: בדיוק אחד ששמו מסתיים ב-RECORD_SUFFIX_, בין MAX_RECORD_SCAN_FILES הקבצים הראשונים (ילדים ישירים בלבד). אין / כמה כאלה = null
function recordFile_(folder) {
  var it = folder.getFiles(), seen = 0, hits = [], sl = RECORD_SUFFIX_.length;
  while (it.hasNext() && seen < CFG.MAX_RECORD_SCAN_FILES && hits.length < 2) {
    var f = it.next(), n = String(f.getName()); seen++;
    if (n.length >= sl && n.slice(-sl) === RECORD_SUFFIX_) hits.push(f);
  }
  return hits.length === 1 ? hits[0] : null;
}
// תת-תיקייה בשם נתון *בלי ליצור אותה*: הראשונה שאינה בפח ואינה תיקיית בקשה מהיומן (כמו childFolder_), או null
function findFolder_(parent, name, skip) {
  var it = parent.getFoldersByName(name);
  while (it.hasNext()) { var f = it.next(); if (!skip[f.getId()] && !f.isTrashed()) return f; }
  return null;
}
// נפח הדוחות בתת-התיקייה. הסריקה חסומה (פי 3 מתקרת הדוחות לבקשה): תת-תיקייה מנופחת (למשל קבצים שנוספו ידנית) מסומנת full ואינה נסרקת עד הסוף
function subUsage_(sub) {
  var out = { count: 0, bytes: 0, full: false }, it = sub.getFiles(), cap = CFG.MAX_RECHECKS_PER_REQUEST * 3;
  while (it.hasNext()) {
    if (out.count >= cap) { out.full = true; break; }
    out.count++; out.bytes += it.next().getSize();
  }
  return out;
}
// שם הדוח (ללא סיומת): "בדיקה חוזרת — yyyy-MM-dd HH-mm" בשעון ישראל, ו-" (2)", " (3)"… כשכבר קיים דוח (בתת-התיקייה) או סימון (בתיקיית הבקשה) בשם הזה. sub יכול להיות null (עוד לא נוצרה)
function recheckStem_(t, sub, folder) {
  var base = 'בדיקה חוזרת — ' + Utilities.formatDate(new Date(t), 'Asia/Jerusalem', 'yyyy-MM-dd HH-mm'), stem = base, n = 1;
  while (n < 50 && ((sub && sub.getFilesByName(stem + '.docx').hasNext()) || folder.getFilesByName(stem + '.txt').hasNext())) stem = base + ' (' + (++n) + ')';
  return stem;
}

/* ---------- גיבוי מלא (backupFile) — עזרים ---------- */
function backupErr_(code, msg) { return { ok: false, error: code, message: msg }; }
// חריגה מתקרת קצב/תקציב (קריאות, כתיבות, נפח, בקשות חדשות): אותו מבנה לכולן, kind 'backup' כדי שהדף יציג הודעת גיבוי ולא "יותר מדי שליחות"
function backupRate_(msg) { return { ok: false, error: 'rate', scope: 'user', kind: 'backup', message: msg }; }
// תקציב הכתיבות והנפח האישי (up = uploadUsed_(שם, true); null למנהל): null = בתוך התקציב, אחרת תשובת rate. מוכרע ממונים במטמון וב-Script Properties בלבד — בלי שום קריאת דרייב, ולכן אפשר לדחות בו לפני כל חיפוש
function backupBudgetHit_(up, size) {
  if (!up) return null;
  if (up.wh >= CFG.BACKUP_MAX_WRITES_PER_HOUR || up.wd >= CFG.BACKUP_MAX_WRITES_PER_DAY)
    return backupRate_('הגעתם למגבלת מספר הקבצים בגיבוי ה' + (up.wh >= CFG.BACKUP_MAX_WRITES_PER_HOUR ? 'שעתית (' + CFG.BACKUP_MAX_WRITES_PER_HOUR + ' בשעה)' : 'יומית (' + CFG.BACKUP_MAX_WRITES_PER_DAY + ' ביום)') + ' — נסו שוב מאוחר יותר');
  if (up.h + size > CFG.BACKUP_MAX_BYTES_PER_HOUR || up.d + size > CFG.BACKUP_MAX_BYTES_PER_DAY)
    return backupRate_('הגעתם למגבלת נפח הגיבוי ה' + (up.h + size > CFG.BACKUP_MAX_BYTES_PER_HOUR ? 'שעתית (' + Math.round(CFG.BACKUP_MAX_BYTES_PER_HOUR / 1048576) + 'MB בשעה)' : 'יומית (' + Math.round(CFG.BACKUP_MAX_BYTES_PER_DAY / 1048576) + 'MB ביום)') + ' — נסו שוב מאוחר יותר');
  return null;
}
// מונה התיקיות החדשות של משתמש בשעה הנוכחית (מטמון). backupNewFolderHit_: null = יש עוד מקום, אחרת תשובת rate (גם זו מוכרעת מהמטמון בלבד)
function backupNewKey_(name) { return 'bnf:' + sha256Hex_(name).slice(0, 16) + ':' + Math.floor(now_() / 3600000); }
function backupNewFolderHit_(name, cache) {
  return (Number(cache.get(backupNewKey_(name))) || 0) >= CFG.BACKUP_MAX_NEW_FOLDERS_PER_HOUR ? backupRate_('יותר מדי בקשות חדשות בשעה האחרונה — נסו שוב בעוד זמן מה') : null;
}
// כשל דרייב/מכסה: הודעה קבועה בעברית בלבד. חריגה גולמית (עם מזהים או פרטי שירות) נרשמת ביומן ההרצה ואינה חוזרת ללקוח — בניגוד ל-doPost, ששם מחזיר את הודעת החריגה (server)
function backupFail_(err) {
  var msg = String(err && err.message || err);
  Logger.log('backupFile: ' + msg.slice(0, 300));
  return /too many times|quota|storage|limit exceeded|rate limit/i.test(msg)
    ? backupErr_('backup_quota', 'מכסת הדרייב של המערכת התמלאה זמנית — נסו שוב בעוד זמן מה, ואם זה חוזר פנו לתמיכה')
    : backupErr_('backup_failed', 'הגיבוי בדרייב נכשל — נסו שוב בעוד רגע');
}
// סוגי הקבצים שהדף בונה ומוריד (Word, KML/KMZ, תמונות, JSON, ZIP, טקסט, PDF, CSV). הסוג (mime) נקבע בשרת לפי הסיומת — לא מהלקוח
var BACKUP_EXT_RE_ = /\.(docx|kml|kmz|png|jpe?g|json|zip|txt|pdf|csv)$/;
var BACKUP_MIME_ = { docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', kml: 'application/vnd.google-earth.kml+xml', kmz: 'application/vnd.google-earth.kmz', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  json: 'application/json', zip: 'application/zip', txt: 'text/plain', pdf: 'application/pdf', csv: 'text/csv' };
function backupMime_(fname) { return BACKUP_MIME_[fname.slice(fname.lastIndexOf('.') + 1)] || 'application/octet-stream'; }
// בנוסף ל-HIDDEN_RE_ (שמופעל ב-cleanFolderName_): תווי עיצוב בלתי נראים שנשארו — מקף רך, CGJ, מפריד תנועות מונגולי, U+2060-206F (מצרף מילים, מפעילים בלתי נראים), U+FFF9-FFFC, ותווי תגית (U+E0000-E007F, כזוג חלופי).
// בנוי ב-fromCharCode כמו HIDDEN_CHARS_: הקוד עצמו אינו מכיל תווים בלתי נראים. LONE_SURROGATE_RE_ = חצי זוג חלופי בודד (נוצר מחיתוך אורך או מקלט פגום) — דרייב עלול לדחות שם כזה
var BACKUP_HIDDEN_RE_ = new RegExp('[' + [[0xad, 0xad], [0x34f, 0x34f], [0x180e, 0x180e], [0x2060, 0x206f], [0xfff9, 0xfffc]].map(function (r) { return String.fromCharCode(r[0]) + (r[1] > r[0] ? '-' + String.fromCharCode(r[1]) : ''); }).join('')
  + ']|' + String.fromCharCode(0xdb40) + '[' + String.fromCharCode(0xdc00) + '-' + String.fromCharCode(0xdc7f) + ']', 'g');
var LONE_SURROGATE_RE_ = (function () {
  var hi = '[' + String.fromCharCode(0xd800) + '-' + String.fromCharCode(0xdbff) + ']', lo = '[' + String.fromCharCode(0xdc00) + '-' + String.fromCharCode(0xdfff) + ']';
  return new RegExp(hi + '(?!' + lo + ')|(?<!' + hi + ')' + lo, 'g');
})();
// שם מבקש לשם תיקייה: ללא מפרידי נתיב ותווים אסורים (cleanFolderName_), ללא בקרה/כיווניות/בלתי נראים, רווחים מכווצים, עד max תווים; ריק אם לא נשאר דבר
function backupText_(s, max) {
  var t = cleanFolderName_(String(s || '').slice(0, 500).replace(BACKUP_HIDDEN_RE_, ' ').replace(LONE_SURROGATE_RE_, '')).slice(0, max);
  return t.replace(LONE_SURROGATE_RE_, '').trim();
}
// שם קובץ: cleanFileName_ (חותך את השם ולא את הסיומת) + ניקוי הבלתי נראים, ורק סיומת מהרשימה. שם ארוך בצורה מופרכת (מעל 4096 תווים) או סיומת אחרת — '' (נדחה)
function backupFileName_(s) {
  if (typeof s !== 'string' || s.length > 4096) return '';
  var n = cleanFileName_(s.replace(BACKUP_HIDDEN_RE_, ' ').replace(LONE_SURROGATE_RE_, '')).replace(LONE_SURROGATE_RE_, '');
  return BACKUP_EXT_RE_.test(n) ? n : '';
}
// שם תיקיית הבקשה בעץ הגיבוי: "<שם המבקש> - <מקום> - <dd.mm.yy>" (בלי מקום: "<שם המבקש> - <dd.mm.yy>"), מקף רגיל עם רווחים — אותו פורמט כמו שם תיקיית הבקשה והקבצים שהדף בונה
function backupBase_(who, place, dd) { return [who, place, dd].filter(function (x) { return !!x; }).join(' - '); }
// day (YYYY-MM-DD) → "dd.mm.yy", או null: חייב להיות תאריך לוח אמיתי (30 בפברואר נדחה, ולא מתגלגל ל-1 במרץ) ובטווח [היום-BACKUP_DAYS_BACK, היום+BACKUP_DAYS_FWD] לפי שעון ישראל
function backupDay_(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  var ms = new Date(day + 'T00:00:00Z').getTime();
  if (!(ms > 0) || new Date(ms).toISOString().slice(0, 10) !== day) return null;
  var diff = Math.round((ms - new Date(dayKey_() + 'T00:00:00Z').getTime()) / 86400000);
  return (diff >= -CFG.BACKUP_DAYS_BACK && diff <= CFG.BACKUP_DAYS_FWD) ? day.slice(8) + '.' + day.slice(5, 7) + '.' + day.slice(2, 4) : null;
}
// ההורה של עץ הגיבוי: CFG.BACKUP_PARENT_FOLDER_ID אם הוגדר, ואחרת ההורה הראשון של ROOT_FOLDER_ID (ובלעדיו שורש הדרייב של הבעלים). תמיד מחוץ לעץ הבקשות: אם ההגדרה שגויה עד כדי כך שההורה הוא התיקייה הראשית עצמה
// (ROOT_FOLDER_ID הוא שורש הדרייב), או — כשהוגדר הורה — שהוא התיקייה הראשית או אחד מצאצאיה, נכשלים סגור ולא יוצרים גיבוי בתוך עץ הבקשות. הבדיקה רצה רק כשהרישום אינו זכור (יצירה / החלפת הגדרה)
function backupParent_() {
  var pid = String(CFG.BACKUP_PARENT_FOLDER_ID || ''), parent;
  if (pid) parent = DriveApp.getFolderById(pid);
  else { var ps = DriveApp.getFolderById(CFG.ROOT_FOLDER_ID).getParents(); parent = ps.hasNext() ? ps.next() : DriveApp.getRootFolder(); }
  if (!parent || parent.getId() === CFG.ROOT_FOLDER_ID) throw new Error('backup_parent');
  if (pid) {      // הורה מוגדר: אף אחד מאבותיו אינו התיקייה הראשית (עד 12 רמות; עמוק מזה — אי אפשר להוכיח, נכשלים סגור)
    var cur = parent, depth = 0;
    while (cur) {
      if (cur.getId() === CFG.ROOT_FOLDER_ID || ++depth > 12) throw new Error('backup_parent');
      var up = cur.getParents(); cur = up.hasNext() ? up.next() : null;
    }
  }
  return parent;
}
// תיקיית הרישום: <הורה> / BACKUP_FOLDER_NAME / BACKUP_REGISTRY_NAME. נוצרת לפי דרישה ובלי כפילויות (childFolder_ מדלג על תיקיות שבפח; קריאה שנייה מוצאת ואינה יוצרת).
// המזהה זכור (מטמון 6 שעות + Script Properties 'BKREG', מפתח = גיבוב ההגדרות, כך ששינוי שם/הורה/תיקייה ראשית מייצר עץ חדש) ומאומת (getFolderById, לא בפח, אותו שם): בלי זה, אינדקס החיפוש של דרייב שמתעדכן באיחור
// היה יוצר עץ כפול בבקשה השנייה (childFolder_ מחפש לפי שם), וכל קריאה הייתה עולה ארבע-חמש קריאות דרייב מיותרות
// שינוי הגדרה — גם איפוס לא מכוון של BACKUP_PARENT_FOLDER_ID בהדבקת Code.gs חדש — פותח עץ חדש בלי כשל ובלי אזהרה: אי אפשר להבדיל בין שינוי מכוון (README, "בדיקת שיתוף", סעיף 5) לאיפוס, ובקשות זכורות ממשיכות לעץ הקודם. לכן ה-README מורה לבדוק את ההורה והשיתוף אחרי כל עדכון
function backupRegistry_() {
  var cache = CacheService.getScriptCache(), rootName = cleanFolderName_(CFG.BACKUP_FOLDER_NAME) || 'גיבוי', regName = cleanFolderName_(CFG.BACKUP_REGISTRY_NAME) || 'רישום בקשות טיסה';
  var ck = sha256Hex_([CFG.ROOT_FOLDER_ID, String(CFG.BACKUP_PARENT_FOLDER_ID || ''), rootName, regName].join('|')).slice(0, 16), id = cache.get('bkr:' + ck);
  if (!id) { var p = readJsonProp_('BKREG'); if (p && p.k === ck && typeof p.id === 'string') id = p.id; }
  if (id) { try { var g = DriveApp.getFolderById(id); if (!g.isTrashed() && g.getName() === regName) { cache.put('bkr:' + ck, id, 21600); return g; } } catch (e) { /* לא קיים / אין גישה — בונים מחדש */ } }
  var none = {}, reg = childFolder_(childFolder_(backupParent_(), rootName, none), regName, none);
  cache.put('bkr:' + ck, reg.getId(), 21600);
  props_().setProperty('BKREG', JSON.stringify({ k: ck, id: reg.getId() }));
  return reg;
}
// ----- זיכרון rid ← מזהה תיקיית הבקשה. מטמון ('bkf:', 6 שעות) ו-Script Properties ('BKM': {m: {<גיבוב-rid 16 תווים>: [מזהה, שעה]}} — עד BACKUP_MEMO_MAX רשומות ו-8KB, הישנות נגרעות) -----
function backupMemoKey_(rid) { return sha256Hex_(rid).slice(0, 24); }
function backupMemoGet_(rid, cache) {
  var k = backupMemoKey_(rid), id = cache.get('bkf:' + k);
  if (id) return id;
  var o = readJsonProp_('BKM'), e = (o && o.m && typeof o.m === 'object') ? o.m[k.slice(0, 16)] : null;
  return (Array.isArray(e) && typeof e[0] === 'string') ? e[0] : '';
}
// התיקייה הזכורה, אם היא עדיין תיקיית הבקשה הזו: קיימת, לא בפח (כולל בפח דרך הורה), ובתיאור שלה אותו rid. אחרת null — והחיפוש לפי שם ירוץ. הזיכרון נכתב רק בשרת, והאימות מגן גם מפני מזהה שהוחלף/נמחק
function backupMemoFolder_(id, rid) {
  var f; try { f = DriveApp.getFolderById(String(id)); } catch (e) { return null; }
  if (!f || f.isTrashed()) return null;
  var m = backupMeta_(f);
  return (m && m.rid === rid) ? { folder: f, meta: m } : null;
}
function backupMemoPut_(rid, id, cache) {
  var k = backupMemoKey_(rid), k16 = k.slice(0, 16), h = Math.floor(now_() / 3600000), oldest = h - CFG.BACKUP_MEMO_DAYS * 24;
  cache.put('bkf:' + k, id, 21600);
  var o = readJsonProp_('BKM'), m = (o && o.m && typeof o.m === 'object' && !Array.isArray(o.m)) ? o.m : {}, keys = [k16];
  Object.keys(m).filter(function (x) { return x !== k16 && Array.isArray(m[x]) && typeof m[x][0] === 'string' && Number(m[x][1]) >= oldest; })
    .sort(function (x, y) { return Number(m[y][1]) - Number(m[x][1]); }).forEach(function (x) { keys.push(x); });      // החדשה ראשונה, אחריה הצעירות ביותר
  keys = keys.slice(0, Math.max(1, CFG.BACKUP_MEMO_MAX));
  var out = {}, size = 0;
  keys.forEach(function (x, i) { var e = x === k16 ? [id, h] : [String(m[x][0]), Number(m[x][1])], len = x.length + e[0].length + 16; if (i === 0 || size + len < 8000) { out[x] = e; size += len; } });
  props_().setProperty('BKM', JSON.stringify({ m: out }));
}
// שם התיקייה כפי שמטיס רואה אותו: בלי הסיומת " (2)" / " [<8 תווים>]" (שהייתה מגלה שמטיס אחר פתח בקשה באותו שם ותאריך). השם תמיד מסתיים בתאריך, ולכן הסיומת אינה חלק מהשם עצמו
function backupDisplay_(name) { return String(name).replace(/ \(\d+\)$| \[[a-f0-9]{8}\]$/, ''); }
// תיאור תיקיית בקשה בגיבוי: {rid, acct, n, b, v} — או null (תיקייה שאינה שלנו / בלי תיאור תקין). n, b = קבצים ובייטים שנכתבו אליה, v = מספר הגרסה הגבוה ביותר שניתן בה
function backupMeta_(folder) {
  var o = null;
  try { o = JSON.parse(String(folder.getDescription() || '')); } catch (e) { o = null; }
  return (o && typeof o === 'object' && !Array.isArray(o) && typeof o.rid === 'string') ? { rid: o.rid, acct: String(o.acct || ''), n: Math.max(0, Number(o.n) || 0), b: Math.max(0, Number(o.b) || 0), v: Math.max(0, Math.floor(Number(o.v)) || 0) } : null;
}
// מחפש את תיקיית ה-rid ברישום לפי שמות המועמדים בלבד (כשהבקשה אינה זכורה): base, base (2), base (3)… עד BACKUP_MAX_CANDIDATES, ואחריהם שם שנגזר מה-rid עצמו — "base [<8 תווים ראשונים של ה-rid>]" —
// כדי שמי שממלא את כל השמות של שם ותאריך מסוימים בבקשות משלו לא יחסום מטיס אחר באותו שם (ההורדה נחסמת כשהגיבוי נכשל).
// שם שאין תיקייה (לא בפח) בשמו הוא "חסר": הראשון מהם הוא השם הפנוי ליצירה (free), אבל החיפוש ממשיך עוד BACKUP_GAP_TOLERANCE שמות — תיקייה שנזרקה לפח באמצע הרצף ("base (3)", ש-getFoldersByName אינו מחזיר,
// או שהחזיר ואנו מדלגים עליה) אינה מסתירה את "base (4)". לכל שם נבדקות עד BACKUP_MAX_SAME_NAME תיקיות (לפי התיאור). אין סריקה של הרישום (מאות/אלפי תיקיות)
// מחזיר {folder, meta} כשנמצאה; {folder:null, free:<שם פנוי>} כשלא; {folder:null, free:''} רק כשכל השמות תפוסים, גם זה הנגזר מה-rid (בתיקייה של בקשה אחרת)
function backupFindFolder_(registry, base, rid) {
  var free = '', gap = 0, last = CFG.BACKUP_MAX_CANDIDATES;
  for (var i = 1; i <= last + 1; i++) {
    var name = i === 1 ? base : i <= last ? base + ' (' + i + ')' : base + ' [' + rid.slice(0, 8) + ']', it = registry.getFoldersByName(name), any = false, seen = 0;
    while (it.hasNext() && seen < CFG.BACKUP_MAX_SAME_NAME) {
      var f = it.next();
      if (f.isTrashed()) continue;
      any = true; seen++;
      var m = backupMeta_(f);
      if (m && m.rid === rid) return { folder: f, meta: m, free: '' };
    }
    if (any) { gap = 0; continue; }
    if (!free) free = name;
    if (++gap > CFG.BACKUP_GAP_TOLERANCE) break;
  }
  return { folder: null, meta: null, free: free };
}
// קבצים (לא בפח) בשם הזה בתיקייה — בדרך כלל אחד או אפס
function backupSameName_(folder, fname) {
  var it = folder.getFilesByName(fname), out = [];
  while (it.hasNext() && out.length < 20) { var f = it.next(); if (!f.isTrashed()) out.push(f); }
  return out;
}
// האם הקובץ הקיים זהה בבייטים: לפי הגיבוב בתיאורו ("sha256:<hex>"). קובץ בלי גיבוב תקין (נוצר ידנית, או שהכתיבה נקטעה אחרי יצירתו) — משווים את הבייטים עצמם, רק כשהגודל זהה
function backupSameBytes_(f, hash, size) {
  var m = /^sha256:([0-9a-f]{64})$/.exec(String(f.getDescription() || ''));
  if (m) return m[1] === hash;
  if (f.getSize() !== size) return false;
  return bytesToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, f.getBlob().getBytes())) === hash;
}
// "<שם> (גרסה N)<סיומת>": N = מונה התיקייה (meta.v, הגרסה הגבוהה ביותר שניתנה בה — לכל הקבצים יחד, ולכן המספרים אינם רצופים לכל קובץ) + 1, כך שמספר הגרסה אינו תלוי בכמות הגרסאות הקודמות.
// שם שכבר תפוס (קובץ שנוצר ידנית, מונה שלא נשמר, תיקייה מגרסת קוד קודמת) — לא נדרס: בודקים עד BACKUP_VERSION_PROBES מספרים עוקבים, ואחר כך עוברים פעם אחת על רשימת הקבצים (חסום) ולוקחים את הגבוה ביותר + 1. meta.v מתעדכן
function backupVersionName_(folder, fname, meta) {
  var m = /^([\s\S]*)(\.[A-Za-z0-9]{1,5})$/.exec(fname), stem = m ? m[1] : fname, ext = m ? m[2] : '', n = (Number(meta.v) || 0) + 1;
  var nm = function (k) { return stem + ' (גרסה ' + k + ')' + ext; };
  for (var p = 0; p < CFG.BACKUP_VERSION_PROBES; p++, n++) {
    if (!folder.getFilesByName(nm(n)).hasNext()) { meta.v = n; return nm(n); }
  }
  var max = n - 1, re = /\(גרסה (\d+)\)(?:\.[A-Za-z0-9]{1,5})?$/, it = folder.getFiles(), seen = 0;
  while (it.hasNext() && seen++ < CFG.BACKUP_MAX_FILES * 2) { var x = re.exec(String(it.next().getName())); if (x) max = Math.max(max, Number(x[1]) || 0); }
  meta.v = max + 1;
  return nm(max + 1);
}

// הצהרת המבקש כפי שהדפדפן מדווח ב-saveEnd: {v: גרסת הנוסח (yyyy-mm-dd), at: מועד האישור ISO}. כל דבר אחר — null (הבקשה לא תסומן מוכנה)
function declOf_(d) {
  if (!d || typeof d !== 'object') return null;
  var v = typeof d.v === 'string' ? d.v : '', at = typeof d.at === 'string' ? d.at : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(at)) return null;
  return { v: v, at: at };
}
// טופס תיאומים ואישורים למטיס — קובץ Word בתיקיית הבקשה שנועד למטיס בלבד ואינו נשלח למשרד נוטאם. הסימן קבוע בסוף השם (לפני הסיומת): הלקוח (ui.js COORD_NAME) כותב "<שם הבקשה> — טופס תיאומים ואישורים.docx".
// שם הבקשה בא מהמטיס, אבל הסימן חייב להיות בדיוק לפני ".docx" — שם ה-Word של הבקשה (".docx" אחרי "מקום — תאריך") ושם נוהל הסיכונים ("נוהל סיכונים SORA 2.5.docx") אינם מסתיימים בו
var COORD_FILE_RE_ = /טופס תיאומים ואישורים\.docx$/i;
// קבצי הבקשה בתיקייה (Word, KML, תמונות) — לא יומן, לא JSON ולא סימוני שליחה. טופס התיאומים (COORD_FILE_RE_) נשאר בתיקייה אבל אינו מצורף למייל ואינו נספר בבדיקות המייל (תקרת הקבצים, הנפח, hasDocx): הוא נספר בתקרת התיקייה של saveFile בלבד
// תיקייה עם יותר מ-MAX_FOLDER_FILES קבצים (לא נוצרה דרך saveFile, שאוכף תקרה) מסומנת tooMany ותכניה לא נקראים: קריאת מאות קבצים תחת נעילת הסקריפט הייתה מחזיקה את כל המטיסים ב"השרת עסוק"
function folderFiles_(folder) {
  var out = { blobs: [], names: [], total: 0, hasDocx: false, hasImage: false, tooMany: false }, it = folder.getFiles(), picked = [];
  while (it.hasNext()) {
    var f = it.next(), n = f.getName();
    if (!/\.(docx|kml|png|jpe?g)$/i.test(n) || COORD_FILE_RE_.test(n)) continue;
    if (picked.length >= CFG.MAX_FOLDER_FILES) { out.tooMany = true; return out; }
    picked.push(f);
    out.total += f.getSize();
    if (/\.docx$/i.test(n)) out.hasDocx = true;
    if (/\.(png|jpe?g)$/i.test(n)) out.hasImage = true;
    out.names.push(n);
  }
  picked.forEach(function (f) { out.blobs.push(f.getBlob()); });
  return out;
}
// הסוגים היחידים ש-saveFile כותב ושהניקוי ב-saveBegin מכיר (Word, KML, תמונות, JSON של הבקשה). סימוני "נשלח — ....txt" ויומן אינם ביניהם
var REQ_FILE_RE_ = /\.(docx|kml|png|jpe?g|json)$/i;
function folderFullMsg_() { return 'בתיקיית הבקשה יותר מדי קבצים (עד ' + CFG.MAX_FOLDER_FILES + ') או נפח גדול מדי (עד ' + Math.round(CFG.MAX_FOLDER_BYTES / 1048576) + 'MB) — שמרו את הבקשה מחדש'; }
// כמה קבצי בקשה (REQ_FILE_RE_) וכמה בייטים כבר בתיקייה, בלי קובץ בשם exceptName (הוא יוחלף). עוצר כשהגיע לתקרת הקבצים — תיקייה מנופחת לא נסרקת עד הסוף
function folderUsage_(folder, exceptName) {
  var out = { count: 0, bytes: 0 }, it = folder.getFiles();
  while (it.hasNext() && out.count < CFG.MAX_FOLDER_FILES) {
    var f = it.next(), n = f.getName();
    if (n === exceptName || !REQ_FILE_RE_.test(n)) continue;
    out.count++; out.bytes += f.getSize();
  }
  return out;
}
// נפח העלאה של משתמש: שעתי (CacheService) ויומי (Script Properties, כי המטמון מוגבל ל-6 שעות). נמדדים בייטים שנכתבו (לא מה שנשמר): setTrashed לא מפנה מקום בדרייב
// backup (לא חובה): true = תקציב הגיבוי (backupFile) — מפתחות נפרדים ('bup:' / 'BK:'), כך שגיבוי אינו צורך את תקציב השמירה בתיקיית הבקשה ולהפך.
// בתקציב הגיבוי נספרות גם כתיבות (מספר קבצים, בנפרד מהנפח): wh = בשעה הנוכחית (מטמון, 'bkw:'), wd = ביום (באותה רשומת BK: שבה הנפח היומי)
function uploadUsed_(name, backup) {
  var uh = sha256Hex_(name).slice(0, 16), cache = CacheService.getScriptCache(), hour = Math.floor(now_() / 3600000), hk = (backup ? 'bup:' : 'up:') + uh + ':' + hour, bk = (backup ? 'BK:' : 'B:') + uh, day = dayKey_(), d = readJsonProp_(bk), cur = !!(d && d.d === day);
  return { hk: hk, bk: bk, wk: 'bkw:' + uh + ':' + hour, day: day, backup: !!backup, h: Number(cache.get(hk)) || 0, d: cur ? Number(d.b) || 0 : 0, wh: backup ? Number(cache.get('bkw:' + uh + ':' + hour)) || 0 : 0, wd: (backup && cur) ? Number(d.w) || 0 : 0 };
}
function uploadAdd_(u, bytes) {
  var cache = CacheService.getScriptCache(), rec = { d: u.day, b: u.d + bytes };
  cache.put(u.hk, String(u.h + bytes), 3600);
  if (u.backup) { cache.put(u.wk, String(u.wh + 1), 3600); rec.w = u.wd + 1; }
  props_().setProperty(u.bk, JSON.stringify(rec));
}
// בקשות "פתוחות" של משתמש: לא נשלחו חי ונגעו בהן בתוך LOG_KEEP_DAYS הימים האחרונים
function openRequests_(log, user, t) {
  var cutoff = t - CFG.LOG_KEEP_DAYS * 86400000, n = 0;
  log.forEach(function (e) { if (e.user === user && !liveSentAt_(e) && lastTouch_(e) >= cutoff) n++; });
  return n;
}

function loginOk_(name, u) {
  var t = makeToken_(name, u);
  return withMailInfo_({ ok: true, token: t.token, exp: t.exp, user: name, role: u.role, mailMode: mailMode_(), mailTo: CFG.MAIL_TO, until: u.until || null, renewUrl: renewUrl_(u), access: accessInfo_(u), acc: accInfo_(u).acc, buyUrl: accInfo_(u).buyUrl }, u);
}
function admin_(r) {
  var a = auth_(r.token);
  if (a.error) return a;
  if (a.user.role !== 'admin') return { error: 'forbidden' };
  return a;
}
// תיקיית בקשה תקפה = תיקייה בעומק 1-3 מתחת לתיקייה הראשית ורק כזו: עומק 1 = תיקיות ישנות (נוצרו לפני ההפרדה לפי סוג; ללא סוג — נחשבות ארגוניות),
// עומק 2 = "הארגון/<בקשה>", עומק 3 = "מטיסים/<משתמש>/<בקשה>". התיקייה הראשית עצמה, תיקייה עמוקה יותר ותיקייה מחוץ לעץ — נדחות.
// שמות התיקיות העוטפות אינם נבדקים (שינוי שם ידני בדרייב לא שובר בקשות קיימות); הפעולות שמשתמשות בה דורשות בנוסף רשומה ביומן, שאותה יוצרת רק saveBegin
function requestFolder_(id) {
  var folder;
  try { folder = DriveApp.getFolderById(String(id)); } catch (err) { return null; }
  var depth = 0, cur = folder;
  while (cur && depth <= 3) {
    if (cur.getId() === CFG.ROOT_FOLDER_ID) return depth >= 1 ? folder : null;
    var ps = cur.getParents();
    cur = ps.hasNext() ? ps.next() : null;
    depth++;
  }
  return null;
}
// ----- תיקיות הדרייב של הבקשות לפי סוג -----
function folderIdSet_(log) { var o = {}; log.forEach(function (e) { o[e.id] = true; }); return o; }
// תת-תיקייה בשם נתון: הראשונה שאינה בפח ואינה תיקיית בקשה מהיומן (בקשה ישנה ששמה במקרה "הארגון"/"מטיסים" אינה תיקייה עוטפת); אחרת נוצרת.
// אידמפוטנטית: קריאה שנייה מוצאת את התיקייה ואינה יוצרת כפילות. קריאות מקבילות מסודרות בנעילת הסקריפט של doPost
function childFolder_(parent, name, skip) {
  var it = parent.getFoldersByName(name);
  while (it.hasNext()) { var f = it.next(); if (!skip[f.getId()] && !f.isTrashed()) return f; }
  return parent.createFolder(name);
}
// שם התיקייה האישית של מטיס = שם המשתמש, מנוקה. שם שהניקוי שינה (למשל רווחים כפולים, או שם מוחלף של משתמש שנמחק) מקבל סיומת גיבוב, כדי ששני משתמשים לא יתכנסו לאותה תיקייה
function pilotFolderName_(user) {
  var raw = String(user || ''), c = cleanFolderName_(raw);
  return (c && c === raw) ? c : ((c || 'user') + ' ~' + sha256Hex_(raw).slice(0, 6)).slice(0, 120);
}
// תיקיית האב של בקשה חדשה: ארגוני — "הארגון" תחת התיקייה הראשית; עצמאי — "מטיסים/<משתמש>". נוצרת לפי דרישה
function requestParent_(kind, owner, log) {
  var skip = folderIdSet_(log), root = DriveApp.getFolderById(CFG.ROOT_FOLDER_ID);
  if (kind !== 'pilot') return childFolder_(root, cleanFolderName_(CFG.ORG_FOLDER_NAME) || 'הארגון', skip);
  return childFolder_(childFolder_(root, cleanFolderName_(CFG.PILOTS_FOLDER_NAME) || 'מטיסים', skip), pilotFolderName_(owner), skip);
}
