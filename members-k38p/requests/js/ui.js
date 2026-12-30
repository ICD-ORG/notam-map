window.ReqUIBackupGate = 1;   /* סימון לשער "סקריפט ישן" שב-index.html (inline): ui.js ישן מהמטמון שנטען עם דף חדש אינו מגבה קבצים — בלי הסימון הדף נחסם. חייב להישאר בשורה הראשונה; ערכו רק יחד עם ה-inline שב-index.html */
/* © 2026 הארגון הישראלי לרחפנים (ICD) — כל הזכויות שמורות · © 2026 Israel Drone Organization (ICD) — All rights reserved · LICENSE */
/* ממשק "בקשת סגירה אווירית": קלט -> הרצת כל הבדיקות -> טופס, מפה, KML, מייל. כל כשל בבדיקה חוסם את "מוכן לשליחה". */
(function () {
  "use strict";
  const C = window.ReqCore, O = window.ReqOut, M = window.ReqMap, H = window.ReqHelp, $ = id => document.getElementById(id);
  // areaKind: סוג אזור הפעילות — "circle" (נקודה ורדיוס; ברירת המחדל) או "route" (נתיב); route.pts: נקודות הנתיב [[lat,lon],...] בסימון על המפה (המצב בזיכרון בלבד; הרוחב מכל צד ב-#halfWidth)
  // rev: מונה גרסת הבקשה (מתקדם בכל שינוי בה, ב-clearOutcome); buildSeq/building: בניית ההדמיות ("האחרון מנצח"); pending: הדמיות ממתינות לעדכון (נגזר מטיימר עריכה ממתין או מבנייה רצה);
  // driveTry: הגרסה האחרונה (S.rev) שנוסתה לשמור בדרייב (אוטומטית, ידנית או בשליחה) — השמירה האוטומטית לא חוזרת עליה, גם אחרי כשל; saved: {rev, pkg, cap, folder} של שמירה מוצלחת בדרייב לגרסה הנוכחית (נמחק בכל שינוי)
  // pkg / driveTryPkg: אסימון נוהל הסיכונים (soraui pkgToken; ריק = לא בחבילה) כפי שדווח לאחרונה, וכפי שהיה בניסיון השמירה האחרון: אישור / הסרת סימון של הנוהל אינם משנים את S.rev, אבל משנים את החבילה בדרייב ובמייל — saved.pkg נבדק לפני כל שליחה
  // cap (ב-saved): האם טופס התיאומים נכנס לתיקיית הבקשה (השרת מדווח mailSkipsCoord) — שינוי ביכולת השרת מחייב שמירה מחדש
  // adv / advAck / advKey: הודעות ותזכורות לידיעת המבקש (features.advisories; ReqAdvisory): הרשימה מהניתוח האחרון, האישורים האופציונליים {id:true}, ומפתח הבקשה שאליה שייכים האישורים. מידע בלבד — אף אחד מהם אינו שער (S.ready) ואינו חלק מההצהרה
  const S = { cfg: null, data: {}, res: null, statuses: {}, imgs: {}, imgSite: null, manual: [], manualKey: "", reviewAt: null, pick: false, scanKey: null, stale: false, running: false, center: null, autoSite: "", lf: {}, report: null, sending: false, rid: "", rev: 0, buildSeq: 0, building: false, pending: false, uk: "", lastUser: "", pkg: "", driveTryPkg: "", driveTry: -1, saved: null, areaKind: "circle", route: { pts: [], cuts: [], starts: [], pend: [], erase: false, eraseA: null, undo: [], newPart: false }, adv: [], advAck: {}, advKey: "" };
  let rebuildTimer = null;   // טיימר העריכה הרכה (null = אין עדכון ממתין)
  let autoTimer = null, autoFor = -1;   // טיימר השמירה האוטומטית בדרייב (null = אין) והגרסה (S.rev) שהוא מתוזמן אליה
  // מפתחות הבסיס של הנתונים השמורים בדפדפן. כולם שייכים למשתמש: הנשמר בפועל הוא <בסיס>:<גיבוב שם המשתמש> (ukey), כך שמשתמש אחר באותו דפדפן לא רואה ולא יורש אותם. מתגי השכבות (icd_req_layers_v1) נשארים גלובליים — אינם נתוני משתמש
  const PERSON_KEY = "icd_req_person_v1", AIRCRAFT_KEY = "icd_req_aircraft_v1";
  const MAX_EXTRA_AC = 30;   // תקרת כלי הטיס הנוספים השמורים בדפדפן — נאכפת גם בהוספה וגם בטעינה (אחרת כלים מעל התקרה נשמרים ואז נעלמים בשקט)
  const PURPOSE_KEY = "icd_req_purposes_v1", MAX_EXTRA_PURPOSES = 30, PURPOSE_MAX = 80;   // מהויות פעילות נוספות (כמו כלי טיס): התקרה נאכפת בהוספה ובטעינה; PURPOSE_MAX זהה ל-PURPOSE_MAX ב-core.js (validateInput)
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  const esc = C.esc;
  const LY = window.ReqLayers;   // שכבות איסורים ונוטמים + פס סיכום לנקודה (js/maplayers.js) — תצוגה מקדימה בלבד
  // ארבע התמונות המצורפות לכל בקשה (המפתחות קבועים בחוזה mapimg/output/ui): אפשרויות הציור, התווית בשם הקובץ, כפתור ההורדה והשם בחלון השליחה
  const IMGS = [
    { k: "aerial", opts: { view: "detail", provider: "esri" }, file: "תצ״א תקריב", btn: "btnAerial", send: "תצ״א — תקריב" },
    { k: "street", opts: { view: "detail", provider: "osm" }, file: "מפת רחובות תקריב", btn: "btnStreet", send: "מפת רחובות — תקריב" },
    { k: "overview", opts: { view: "overview", provider: "esri" }, file: "הדמיה מבט כללי", btn: "btnOverview", send: "הדמיה וסימונים — מבט כללי" },
    { k: "region", opts: { view: "region", provider: "esri", labels: true }, file: "מפת אזור", btn: "btnRegion", send: "מפת אזור — מרוחק" }
  ];

  /* ---------- עזרים ---------- */
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* פרטיות/חסימה */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  // אחסון לפי המשתמש המחובר (S.uk = C.userHash של שם המשתמש, נקבע ב-req-auth). בלי משתמש מחובר אין מפתח ולכן לא קוראים ולא כותבים ("" / null) — אין נתונים "בלי בעלים".
  // הגיבוב סינכרוני (core.js): כל שמירה/טעינה בזמן הקלדה והתחברות סינכרונית. שם המשתמש עצמו לא נכתב בשם המפתח
  const ukey = base => S.uk ? base + ":" + S.uk : "";
  const lsGet = base => { const k = ukey(base); return k ? ls.get(k) : null; };
  const lsSet = (base, v) => { const k = ukey(base); if (k) ls.set(k, v); };
  const lsDel = base => { const k = ukey(base); if (k) ls.del(k); };
  // כתובת ייחודית בכל בקשה: עוקפת את מטמון ה-HTTP של GitHub Pages ואת ה-service worker של המפה (שמגיש מהמטמון כשהרשת איטית)
  const bust = u => u + (u.indexOf("?") >= 0 ? "&" : "?") + "_=" + Date.now();
  async function getJson(url) {
    const r = await fetch(bust(url), { cache: "no-store" });
    if (!r.ok) throw new Error(url + " — HTTP " + r.status);
    return r.json();
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // מזהה בקשה: אותה בקשה נשמרת תמיד לאותה תיקייה בדרייב, ובקשה אחרת (גם באותו מקום ותאריך) — לתיקייה נפרדת
  const newRid = () => { const a = new Uint8Array(12); (window.crypto || window.msCrypto).getRandomValues(a); return [...a].map(x => x.toString(16).padStart(2, "0")).join(""); };
  // תוצאות שמירה/שליחה שייכות לבקשה שנשמרה; כשהבקשה משתנה או מורצת מחדש הן כבר לא נכונות ולא נשארות על המסך
  function clearOutcome() {
    S.rev++;   // כל נתיב ששינה את הבקשה עובר כאן: שמירה בדרייב שהתחילה לפני השינוי תזהה אותו (persistToDrive)
    S.sent = null; S.driveUrl = ""; S.saved = null;
    ["driveMsg", "sendMsg"].forEach(id => { const e = $(id); if (e) { e.textContent = ""; e.className = "small"; } });
    bkOfferClear();   // ״ההורדה לא התחילה?״ של הגרסה הקודמת
    if (S.onStale) { if ($("sendProg")) S.onStale(); else S.onStale = null; }   // חלון שליחה פתוח (sendToNotam): הבקשה השתנתה מאחוריו — הוא ננעל ומסביר, במקום להמתין ללחיצה
  }
  // opts.maint: ההודעה היא פירוט תחזוקה (שמות קבצים, HTTP, מהדורות, הוראות למתחזק) — מוצגת רק למנהל; מטיס רגיל מקבל opts.user אם ניתן, ואחרת ניסוח ניטרלי (maintNote). opts.adv: הפירוט מוצג גם למי שיש לו תצוגה מתקדמת
  function setStatus(k, ok, msg, opts) { S.statuses[k] = { ok: !!ok, msg: msg || "", maint: !!(opts && opts.maint), adv: !!(opts && opts.adv), user: opts && typeof opts.user === "string" ? opts.user : null }; refreshGate(); }
  // כתובת התמיכה (config.json → support_email) מצורפת לכל הודעה שמפנה ל"תמיכה" (auth.js: withSupport); ללא כתובת תקינה — ההודעה כמות שהיא
  const sup = t => (window.ReqAuth && window.ReqAuth.withSupport) ? window.ReqAuth.withSupport(t) : t;
  const maintNote = () => sup("הנתונים מתעדכנים כעת; נסו שוב בעוד מספר דקות, ואם זה נמשך פנו לתמיכה.");
  // st.adv: פירוט שגם משתמש עם תצוגה מתקדמת רואה (הבדיקה העצמית — הפירוט גלוי לו בתיבת הבדיקה העצמית); מטיס בלעדיה מקבל את הניסוח הניטרלי
  const statusMsg = st => !st ? "" : (isAdmin() || !st.maint || (st.adv && isAdv())) ? st.msg : (st.user != null ? st.user : maintNote());

  /* ---------- טעינת נתונים סטטיים ---------- */
  // טוען את כל הנתונים שנגזרים מהמפה ומהנוטמים (אזורים, שמורות, חוקי ב-09, מנחתים חקלאיים, נוטמים) — וגם בטעינה מחדש אחרי עדכון
  function loadData() {
    return [
      ["a17", Promise.all([getJson("../data/zones.json"), getJson("../data/inpa-zones.json"), getJson("../data/pmt-b09-rules.json")]).then(([z, i, r9]) => { z.rules09 = r9; S.data.zones = z; S.data.inpa = i; return (z.edition || "") + " · " + z.zones.length + " אזורים, " + i.sites.length + " אתרי רט״ג"; })],
      ["agri", getJson("../data/agri-airstrips.json").then(a => { S.data.agri = a; return a.airstrips.length + " מנחתים"; })],
      ["notam", loadNotams()]
    ];
  }
  const applyJobs = jobs => Promise.all(jobs.map(([k, p]) => p.then(m => setStatus(k, true, m), e => setStatus(k, false, "לא נטען: " + (e && e.message ? e.message : e), { maint: true })))).then(r => { try { layerDataChanged(); } catch (e) { logLayerErr("layerDataChanged", e); } return r; });   // אחרי כל טעינה (גם טעינה מחדש ב-checkSync): מציירים מחדש את השכבות והפס. כשל בתצוגה לעולם לא דוחה את הטעינה ולא עוצר את init


  async function loadStatic() {
    try { S.cfg = await getJson("config.json"); }
    catch (e) { $("e_run").textContent = "לא נטען קובץ ההגדרות: " + e.message; return false; }
    try { window.ReqAuth.setConfig(S.cfg); } catch (e) { /* ignore */ }   // כתובת התמיכה זמינה להודעות הסנכרון כבר לפני ההתחברות
    buildControls();
    try { bkNoticeRender(); } catch (e) { /* הערה אופציונלית בלבד */ }
    try { advLoadData(); } catch (e) { /* תוספת: data/airspace.json נטען ברקע ולעולם לא עוצר את הטעינה */ }
    const jobs = loadData();
    await applyJobs(jobs);
    await checkSync();
    setInterval(checkSync, (S.cfg && S.cfg.sync_interval_ms) || 15 * 60 * 1000);   // גם בדף שנשאר פתוח שעות
    return true;
  }
  async function loadNotams() {
    const d = await getJson("../../notam-all.json");
    if (!d || !Array.isArray(d.notams) || !d.notams.length || !(d.count > 0) || !(d.listed > 0)) throw new Error("קובץ הנוטמים ריק או חסר — אי אפשר להסיק שאין סגירות");
    const missing = (d.failed && d.failed.length) || (d.listed > d.count ? d.listed - d.count : 0);
    if (missing) throw new Error("הקובץ אינו שלם: חסרים פרטים ל-" + missing + " נוטמים" + (d.failed && d.failed.length ? " (" + d.failed.join(", ") + ")" : "") + " — ממתינים לעדכון הבא");
    S.data.notams = d.notams; S.data.notamFetchedIso = d.fetched_iso;
    return d.notams.length + " נוטמים, נמשכו " + d.fetched_at;
  }

  /* ---------- סנכרון עם מפת החברים: המפה מתעדכנת בפרויקט אחר, ואסור לעבוד על מידע ישן ---------- */
  // כל הקבצים נמשכים טריים (כתובת ייחודית) ומושווים: זה לזה (המפה מול הייצוא), לנתונים שבזיכרון הדף, ולנתונים שעליהם נעשה הניתוח
  let syncBusy = null, syncRetry = null;
  // כשהסנכרון נכשל הדף חוסם — ובודק שוב מעצמו (ברירת מחדל כל 30 שניות) עד שהוא מצליח, כדי שדף פתוח יתאושש אחרי שהייצוא האוטומטי הסתיים
  function scheduleSyncRetry(ok) {
    if (ok) { if (syncRetry) { clearTimeout(syncRetry); syncRetry = null; } return; }
    if (!syncRetry) syncRetry = setTimeout(() => { syncRetry = null; checkSync(); }, (S.cfg && S.cfg.sync_retry_ms) || 30000);
  }
  async function fetchSyncInputs() {
    const getText = async u => { const r = await fetch(bust(u), { cache: "no-store" }); if (!r.ok) throw new Error(u + " — HTTP " + r.status); return r.text(); };
    const [html, meta, mapNotam, notamAll, zones] = await Promise.all([getText("../index.html"), getJson("../pamat-meta.json"), getJson("../../notam-data.json"), getJson("../../notam-all.json"), getJson("../data/zones.json")]);
    return { html, meta, mapNotam, notamAll, zones };
  }
  // מה שמטיס רגיל רואה מתוצאת הסנכרון: הודעות מסוג "user" (הדף טוען מחדש, יש להריץ את הבדיקות שוב) כלשונן, וכל שאר הבעיות (kind "maint": נתוני המפה, מהדורת פמ״ת, קבצי ייצוא — דברים שרק המנהל יכול לטפל בהם) כניסוח ניטרלי אחד. תשובה בלי kind (sync.js ישן) — הכול תחזוקה
  function pilotProblems(res) {
    const items = res.items || res.problems.map(t => ({ kind: "maint", text: t }));
    const out = items.filter(i => i.kind === "user").map(i => i.text);
    if (items.some(i => i.kind !== "user")) out.unshift(maintNote());
    return out;
  }
  // הבאנר בראש הדף: למנהל — כל הפירוט; למטיס רגיל — ניסוח ניטרלי בלי שמות קבצים והוראות תחזוקה. נקרא אחרי כל בדיקה ושוב אחרי ההתחברות (התפקיד ידוע רק אז)
  function renderSyncBanner() {
    const b = $("syncBanner"), res = S.syncRes;
    if (!b) return;
    if (!res || res.ok) { b.style.display = "none"; return; }
    b.style.display = "block";
    b.innerHTML = isAdmin()
      ? "<b>הנתונים אינם מסונכרנים עם מפת החברים — אי אפשר להשלים בקשה עד שהסנכרון יושלם.</b><ul>" + res.problems.map(x => "<li>" + esc(x) + "</li>").join("") + "</ul>"
      : "<b>הנתונים מתעדכנים כעת — אי אפשר להשלים בקשה עד שהעדכון יושלם.</b><ul>" + pilotProblems(res).map(x => "<li>" + esc(x) + "</li>").join("") + "</ul>";
  }
  async function checkSync() {
    if (syncBusy) return syncBusy;
    syncBusy = (async () => {
      try {
        let res = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          const f = await fetchSyncInputs();
          res = await window.ReqSync.check({ ...f, cfg: S.cfg, loaded: { zonesHash: S.data.zones && S.data.zones.dataHash, notamIso: S.data.notamFetchedIso }, analysis: S.analysisStamp || null });
          if (res.reload && attempt === 0) { await applyJobs(loadData()); if (S.res) { S.stale = true; S.staleWhy = "data"; } continue; }   // נתוני הדף ישנים: טוענים מחדש ובודקים שוב
          break;
        }
        if (res.analysisStale && S.res) { S.stale = true; S.staleWhy = "data"; }
        S.syncRes = res;
        setStatus("sync", res.ok, res.problems.join(" · "), { maint: true, user: pilotProblems(res).join(" · ") });
        renderSyncBanner();
        S.syncAt = new Date();
        scheduleSyncRetry(res.ok);
        return res.ok;
      } catch (e) {
        setStatus("sync", false, "לא ניתן לאמת סנכרון עם המפה: " + (e && e.message ? e.message : e), { maint: true });   // הפירוט (כתובות קבצים, HTTP) למנהל; מטיס רגיל מקבל ניסוח ניטרלי
        scheduleSyncRetry(false);
        return false;
      } finally { syncBusy = null; }
    })();
    return syncBusy;
  }

  /* ---------- הסברים ללחצני "!" (js/help.js): כל טקסט מתאר את מה שהכפתור עושה בפועל בקוד ---------- */
  const HELP = {
    qBtn: "מחפש את מה שהקלדתם בתיבת החיפוש (שם מקום או כתובת, למשל ״הרצל 12 תל אביב״) באתר Nominatim של OpenStreetMap (ישראל והשטחים) ומציג עד 6 תוצאות לבחירה. אם הקלדתם קואורדינטות, המפה קופצת אליהן ישר. בחירת תוצאה קובעת אותה כמרכז הסגירה ומזיזה אליה את המפה; ואם כבר הורצו בדיקות, יש להריץ אותן שוב. בנתיב ובפוליגון, בחירת תוצאה רק מזיזה את המפה — בלי להוסיף נקודה. החיפוש עצמו אינו מריץ בדיקות.",
    baseSat: "מחליף את רקע מפת העבודה שלמעלה לצילום אוויר (Esri). זה משפיע רק על התצוגה כאן — לא על ארבע התמונות שנוצרות לבקשה.",
    baseOsm: "מחליף את רקע מפת העבודה שלמעלה למפת רחובות (OpenStreetMap). זה משפיע רק על התצוגה כאן — לא על ארבע התמונות שנוצרות לבקשה.",
    runBtn: "מריץ את כל הבדיקות לנקודה ולרדיוס (או לנתיב ולרוחב מכל צד), לגובה ולמועדים שהוזנו: אזורי פמ״ת א-17 ופרק ב-09, שמורות וגנים, מנחתים חקלאיים, נוטמים, וסריקת מכשולים ותשתיות ב-OpenStreetMap. בסיום הוא מכין את הטופס ואת ארבע תמונות המפה. הבקשה תסומן ״מוכנה לשליחה״ רק אחרי שכל הבדיקות הצליחו ואישרתם את ההצהרה בסעיף 4.",
    mPick: "אחרי הלחיצה, לחיצה אחת על המפה שמעל מכניסה את הנ״צ שנלחץ לשדה ״נ״צ״ של התוספת הידנית. הלחיצה הזו אינה משנה את מרכז הסגירה (ובנתיב — אינה מוסיפה נקודה לנתיב).",
    mAdd: "מוסיף את המכשול או התשתית שהזנתם (שם, נ״צ וגובה אופציונלי) לבקשה: הם נכנסים לשדה 8 בטופס, לתמונות המפה ול-KML. ההוספה מריצה מחדש את הניתוח ומבטלת את אישור ההצהרה — יש לאשר אותה שוב.",
    btnZip: "שומר במחשב שלכם קובץ ZIP אחד עם כל קבצי הבקשה: טופס Word (כולל דף הבדיקות אם ״כולל דף בדיקות״ מסומן), קובץ KML וארבע תמונות המפה, ובנוסף נוהל הסיכונים (אם הוכן ואושר) וטופס התיאומים (אם יש גורמים). אפשר לשמור אותו כארכיון אישי. אין בכך צורך כדי לשלוח את הבקשה.",
    btnPrint: "פותח את חלון ההדפסה של הדפדפן, ומשם אפשר להדפיס או לשמור כ-PDF. מודפס הדוח בלבד: הטופס, ארבע התמונות, וכן דף הבדיקות אם ״כולל דף בדיקות״ מסומן.",
    btnDocx: "מוריד קובץ Word לעריכה: טופס נספח ג׳, ארבע התמונות וטבלת המכשולים והתשתיות. דף הבדיקות נכלל רק אם ״כולל דף בדיקות״ מסומן.",
    incChecks: "קובע אם דף הבדיקות נכלל בקובץ ה-Word, בהדפסה ובקבצים שנשמרים בדרייב ונשלחים במייל. שינוי הסימון מוחק את ההודעות ״נשמר״ ו״נשלח״, והבקשה תישמר מחדש בדרייב (אוטומטית).",
    btnKml: "מוריד קובץ KML לפתיחה ב-Google Earth, עם מעגלי הסגירה (בנתיב: פוליגון הסגירה וציר הנתיב), אזורי האיסור והמכשולים והתשתיות שנמצאו.",
    btnAerial: "מוריד את תמונת התצ״א בתקריב (PNG), עם כל הסימונים — כפי שהיא מצורפת לבקשה.",
    btnStreet: "מוריד את מפת הרחובות (OpenStreetMap) בתקריב (PNG), עם שמות הרחובות וכל הסימונים — כפי שהיא מצורפת לבקשה.",
    btnOverview: "מוריד את ההדמיה במבט כללי (PNG): כל האזורים, המכשולים והתשתיות שמופיעים בשדה 8, ממוספרים לפי הרשימה.",
    btnRegion: "מוריד את מפת האזור המרוחקת (PNG), בטווח של כ-10 ק״מ ומעלה, עם סמן וחץ שמצביעים על המיקום. הפריטים מסומנים בה בלי מספרים.",
    btnDraft: "מכין ומוריד קובץ טיוטת מייל (eml). פותחים אותו בתוכנת המייל במחשב (Outlook או Thunderbird) וההודעה מוכנה לשליחה: נמעני מודיעין טיס, נושא ונוסח, וכל קבצי הבקשה מצורפים (Word, KML וארבע התמונות, ונוהל הסיכונים אם נוצר). כתובת התמיכה של הארגון מצורפת כעותק מוסתר, ואפשר למחוק אותה לפני השליחה. לא שולח ולא נרשם ביומן השליחות. ב-Gmail אי אפשר לפתוח קובץ כזה — שם משתמשים ב״שלח רק לעצמי״ ומעבירים את המייל הלאה.",
    btnMore: "פותח וסוגר את רשימת ההורדות: שמירת כל הקבצים במחשב בקובץ ZIP אחד, הדפסה או שמירה כ-PDF, קובץ Word לעריכה (עם ״כולל דף בדיקות״), קובץ KML וארבע תמונות המפה (PNG). אין בהן צורך כדי לשלוח: השליחה במייל מצרפת את הקבצים בעצמה, והבקשה נשמרת בדרייב אוטומטית.",
    btnCopy: "מעתיק ללוח את נוסח המייל המוכן (נמענים, נושא וגוף ההודעה) כדי להדביק בתוכנת המייל. לא שולח ולא שומר דבר.",
    btnDrive: "שומר את כל קבצי הבקשה — Word, KML, ארבע התמונות וקובץ נתוני הבקשה, ובנוסף נוהל הסיכונים (אם הוכן ואושר) וטופס התיאומים (אם יש גורמים) — בארכיון המרכזי של הארגון בדרייב (בקשות הארגון בתיקיית ״הארגון״, בקשות מטיסים עצמאיים בתיקיית ״מטיסים״ תחת שם המשתמש), בלי לשלוח. השמירה מתבצעת אוטומטית כשכל הבדיקות הושלמו, הכול סומן וההצהרה אושרה — אין צורך ללחוץ; הכפתור מיועד לשמירה ידנית חוזרת, למשל כשהשמירה האוטומטית נכשלה. התיקייה נמצאת בדרייב של בעל המערכת ולכן הקישור אליה מוצג לבעל המערכת בלבד. שמירה חוזרת של אותה בקשה מחליפה את הקבצים באותה תיקייה.",
    btnSend: "פותח חלון אישור; אחרי שתאשרו הוא שולח את הבקשה במייל כשכל הקבצים מצורפים אוטומטית (טופס Word, KML, ארבע תמונות המפה, ונוהל הסיכונים אם הוכן ואושר) — אין צורך להוריד או לצרף דבר; טופס התיאומים נשמר עם הבקשה אך אינו נשלח; גוף המייל קצר, וכל הפרטים בטופס המצורף. אם הגרסה הנוכחית עדיין לא נשמרה בארכיון המרכזי בדרייב (בדרך כלל היא כבר נשמרה אוטומטית) היא נשמרת קודם; התיקייה אינה נפתחת למטיס. במצב חי תבחרו: ״שלח למשרד נוטאם״ (notamoffice@iaa.gov.il, nofm@iaa.gov.il) — המייל יוצא בשם הגורם המבקש שהצהרתם עליו (בתוספת ״— דרך מערכת בקשות הטיסה״), עותק נשלח אליכם לכתובת שנרשמה בחשבון, ותשובות המשרד יגיעו אליכם; או ״שלח רק לעצמי״ — עותק לבדיקה אליכם בלבד, שלא נשלח למשרד. במצב בדיקה המייל נשלח רק אליכם. בכל שליחה צוות התמיכה של המערכת מקבל עותק סמוי לצורכי תמיכה בלבד. שליחה למשרד נוטאם אינה ניתנת לביטול.",
    btnMail: "פותח את תוכנת המייל עם הנמענים, הנושא וגוף ההודעה ממולאים. הקבצים אינם מצורפים אוטומטית — יש לצרף אותם ידנית (לשליחה עם הקבצים מצורפים אוטומטית — ״שלח למשרד נוטאם״).",
    acAdd: "מוסיף את שם כלי הטיס שהקלדתם לרשימה ומסמן אותו. הוא נשמר בדפדפן הזה בלבד (לא בשרת), ורק עבור החשבון שלכם, ויופיע גם בביקורים הבאים — עד " + MAX_EXTRA_AC + " כלי טיס נוספים; מעל זה יש להסיר כלי כדי להוסיף. כלי שנוסף כך מוצג עם × שמסיר אותו מהרשימה השמורה; כלים הקבועים בהגדרות המערכת אינם ניתנים להסרה.",
    puAdd: "מוסיף את המהות שהקלדתם (עד " + PURPOSE_MAX + " תווים) לרשימת ״מהות הפעילות״ ובוחר אותה מיד. היא נשמרת בדפדפן הזה בלבד (לא בשרת), ורק עבור החשבון שלכם, ותופיע גם בביקורים הבאים — עד " + MAX_EXTRA_PURPOSES + " מהויות נוספות; מעל זה יש להסיר אחת כדי להוסיף. בבקשה אחת נבחרת מהות אחת, והיא נכנסת כלשונה לשדה 4 בטופס הרשמי ולקובץ ה-Word (לא לגוף המייל הקצר). מהות שהוספתם מוצגת מתחת לשדה עם × שמסירה אותה מהרשימה השמורה; את המהויות הקבועות בהגדרות המערכת אי אפשר להסיר.",
    addContact: "מוסיף שורה לאיש קשר נוסף בשטח (שם וטלפון), עד 20. נדרשים לפחות שני אנשי קשר עם שם, ולפחות טלפון תקין אחד (נספח ג׳ שדה 12). אנשי הקשר נשמרים בדפדפן הזה בלבד, ורק עבור החשבון שלכם.",
    addPart: "מוסיף שורה למשתתף נוסף בטיסה (שם פרטי, שם משפחה וטלפון), עד 20. הרשימה אופציונלית, ואין חובה לטוס יחד. משתתפים מלאים נכנסים לשדה 11 בטופס ולקובץ ה-Word (לא לגוף המייל הקצר); שורה שמולאה חלקית חוסמת את ההרצה. המשתתפים אינם נשמרים בדפדפן.",
    wipePerson: "מוחק מהדפדפן הזה את הפרטים השמורים של החשבון המחובר: שם וטלפון המבקש, שם הגורם המבקש, אות הקריאה ומס׳ הרישום ואת אנשי הקשר השמורים, מנקה את השדות ומחזיר שתי שורות ריקות לאנשי הקשר; גם רשימת המשתתפים מתרוקנת. קבצים שכבר נשמרו בדרייב אינם משתנים.",
    akTitle: "בוחרים את סוג אזור הפעילות. ״נקודה ורדיוס״: מעגל סביב נקודת מרכז אחת. ״נתיב״: קו שבור שמסמנים על המפה לאורך כביש או דרך (2 עד 20 נקודות, לפי הסדר) ורוחב מכל צד — אזור הסגירה הוא כל מקום שעד הרוחב הזה מהקו, והפוליגון שמודפס בטופס מכיל אותו. ״פוליגון״: שטח סגור שמסמנים בלחיצה על פינותיו (עד 5 פינות, למשל שדה של קילומטר על קילומטר) ומרווח סביבו. בנתיב ובפוליגון אפשר לסמן ״מחק קטע״ — קטע שלא טסים בו ולכן אינו נסגר. המעבר בין מעגל לאזור אינו מוחק את מה שסומן; המעבר בין נתיב לפוליגון כן. אם כבר הורצו בדיקות, יש להריץ אותן שוב.",
    rtUndo: "מוחק את הנקודה האחרונה בנתיב (אפשר ללחוץ שוב כדי להמשיך אחורה). אם כבר הורצו בדיקות, יש להריץ אותן שוב.",
    rtClear: "מוחק את כל נקודות הנתיב כדי להתחיל מחדש. הרוחב שנבחר נשאר, ואין דרך לשחזר את הנקודות שנמחקו.",
    erBtn: "מוחק קטע מתוך האזור שכבר סימנתם — באזור שנמחק אין טיסה ולכן הוא אינו נסגר. בנתיב: לוחצים על הכביש היכן שהקטע מתחיל ואז היכן שהוא נגמר. בפוליגון: לוחצים 3 עד 5 פינות של הקטע שבתוכו, ואז על הכפתור שוב לסיום. אפשר למחוק עד 5 קטעים. הבדיקות ממשיכות להתייחס לשטח שנשאר ולמה שנמצא בקרבתו.",
    erUndo: "מחזיר את המצב שלפני המחיקה האחרונה (קטע שנמחק חוזר להיות חלק מהאזור).",
    npBtn: "ממשיכים לסמן את הנתיב בלי חיבור לקטע הקודם — כשיש חלק של הכביש שלא טסים בו. סמנו לפחות שתי נקודות בקטע הנוכחי, לחצו כאן, ואז לחצו על המפה במקום שבו הקטע הבא מתחיל. בין הקטעים יוצג קו מקווקו (אין טיסה ואין סגירה). בכל קטע צריכות להיות שתי נקודות לפחות.",
    rtApply: "טוען את הנקודות שהודבקו בתיבה — נקודה בכל שורה, ״קו רוחב, קו אורך״, לפי סדר הנתיב — במקום הנתיב הנוכחי, ומקרב אליו את המפה. אם שורה אינה נ״צ תקין, או שיש יותר מדי נקודות, לא נטען דבר. מתאים להדבקה מ-Google Maps או מקובץ.",
    rtFileBtn: "טוען מסלול מקובץ KML (למשל מ-Google Earth) או GPX (ממכשיר ניווט או מאפליקציית מסלולים), במקום הנתיב הנוכחי, ומקרב אליו את המפה. בקובץ צריך להיות קו (מסלול), לא שטח. קו מפורט מפושט למספר הנקודות המותר בנתיב, והסטייה המרבית מהקו שבקובץ מדווחת; אם הסטייה גדולה מחמישית מהרוחב שנבחר, לא נטען דבר וההודעה מסבירה מה לשנות. קודם קובעים את הרוחב ואז טוענים.",
    stRun: "מריץ מחדש את הבדיקה העצמית: מחשב את נקודת הירקון מנתוני אמת שנשמרו מראש ומשווה לתוצאות שחושבו בנפרד. הבדיקה רצה גם אוטומטית בכל טעינת דף; אם נכשלה — הבקשה אינה מסומנת כמוכנה לשליחה."
  };
  // הסבר ״שלח״ לחשבון ארגוני (מוחלף ב-data-help אחרי ההתחברות, ב-applyRole): שליחה בשם הארגון, עותק ותשובות אל הארגון
  const HELP_SEND_ORG = "פותח חלון אישור; אחרי שתאשרו הוא שולח את הבקשה במייל בשם הארגון (שם השולח ״הארגון הישראלי לרב להב״), וכל הקבצים מצורפים אוטומטית (טופס Word, KML, ארבע תמונות המפה, ונוהל הסיכונים אם הוכן ואושר) — אין צורך להוריד או לצרף דבר; טופס התיאומים נשמר עם הבקשה אך אינו נשלח; גוף המייל קצר, וכל הפרטים בטופס המצורף. אם הגרסה הנוכחית עדיין לא נשמרה בארכיון הארגון בדרייב (תיקיית ״הארגון״; בדרך כלל היא כבר נשמרה אוטומטית) היא נשמרת קודם. במצב חי תבחרו: ״שלח למשרד נוטאם״ (notamoffice@iaa.gov.il, nofm@iaa.gov.il) — עותק נשלח לארגון (ולכתובת שנרשמה בחשבונכם, אם יש), ותשובות המשרד יחזרו אל הארגון; או ״שלח רק לעצמי״ — עותק לבדיקה בלבד, שלא נשלח למשרד. במצב בדיקה המייל נשלח רק לכתובת שנרשמה בחשבון (ובלעדיה — לכתובת הארגון). שליחה למשרד נוטאם אינה ניתנת לביטול.";
  // תוספת להסבר ״אפשרויות נוספות״ למנהל (applyRole): רק הוא רואה את המייל הידני
  const HELP_MORE_ADMIN = " למנהל נוספים כאן גם העתקת נוסח המייל ופתיחת המייל בתוכנת המייל — שליחה כזו אינה מצרפת קבצים ואינה נרשמת ביומן השליחות.";
  // שם קצר וסטטי של מה שהלחצן מסביר — ל-aria-label של קורא מסך ("הסבר על: <שם>"). נקבע כאן ולא נקרא מתווית הכפתור, שעשויה להשתנות
  const HELP_NAME = {
    qBtn: "חיפוש לפי שם או כתובת", baseSat: "רקע צילום אוויר", baseOsm: "רקע מפת רחובות", runBtn: "הרצת הבדיקות", mPick: "בחירת מיקום מהמפה", mAdd: "הוספה לבקשה", btnZip: "שמירת כל הקבצים במחשב", btnPrint: "הדפסה או PDF", btnDocx: "הורדת Word",
    incChecks: "כולל דף בדיקות", btnKml: "הורדת KML", btnAerial: "הורדת תצ״א תקריב", btnStreet: "הורדת מפת רחובות תקריב", btnOverview: "הורדת הדמיה במבט כללי", btnRegion: "הורדת מפת אזור", btnDraft: "הכנת טיוטת מייל", btnCopy: "העתקת טקסט מייל",
    btnMore: "אפשרויות נוספות", akTitle: "סוג אזור הפעילות", rtUndo: "מחיקת נקודה אחרונה בנתיב", rtClear: "ניקוי הכול", erBtn: "מחיקת קטע מהאזור", erUndo: "ביטול מחיקה אחרונה", npBtn: "קטע חדש בנתיב, בלי חיבור לקודם", rtApply: "טעינת נקודות נתיב מטקסט", rtFileBtn: "טעינת מסלול מקובץ KML או GPX", btnDrive: "שמירה בדרייב", btnSend: "שליחה למשרד נוטאם", btnMail: "פתיחת מייל", acAdd: "הוספת כלי טיס", puAdd: "הוספת מהות פעילות", addContact: "הוספת איש קשר", addPart: "הוספת משתתף", wipePerson: "מחיקת פרטים מהמכשיר", stRun: "בדיקה עצמית",
    knownObs: "מכשולים שידועים למבקש", visitNotes: "הערות המבקש"
  };
  const HELP_FIELD = {
    knownObs: "מכשולים שאתם מכירים באתר, עד " + (C.KO_MAX || 20) + " פריטים, מופרדים בפסיק, בנקודה-פסיק או בשורה חדשה (יותר מזה חוסם את ההרצה). כל פריט מושווה לסריקה לפי מילים בלבד (בלי מיקום): התאמה אפשרית מוצגת בדף הבדיקות, ופריט שלא נמצא מופיע כאזהרה מעל הדוח וגם בדף הבדיקות. ההשוואה אינה מחליפה סימון ידני בסעיף 4. הטקסט נכנס לשדה 8 בטופס ולקובץ ה-Word כלשונו (לא לגוף המייל הקצר).",
    visitNotes: "מלל חופשי, למשל ממצאי סיור באתר. ההערות, ותאריך הסיור אם הוזן, מופיעים בדף הבדיקות (בסעיף 1: ״הנקודה״ בבקשה לנקודה ורדיוס, ״הנתיב״ בבקשה לנתיב) ובקובץ ה-Word בלבד — לא בשדות הטופס ולא בנוסח המייל. כל שינוי בהן מוחק את ההודעות ״נשמר״ ו״נשלח״."
  };
  function wrapHelp(el, text, name) {
    if (!el || !H || el.closest(".hw")) return;
    const w = document.createElement("span"); w.className = "hw";
    el.parentNode.insertBefore(w, el); w.appendChild(el); w.insertAdjacentHTML("beforeend", H.btn(text, name));
  }
  function attachHelp() {
    Object.keys(HELP).forEach(id => { const el = $(id); if (el) wrapHelp(id === "incChecks" ? el.closest("label") : el, HELP[id], HELP_NAME[id]); });
    Object.keys(HELP_FIELD).forEach(id => { const el = $(id), h = el && el.parentNode.querySelector(".flh"); if (h && H) h.insertAdjacentHTML("beforeend", H.btn(HELP_FIELD[id], HELP_NAME[id])); });
  }

  /* ---------- כלי טיס נוספים (נשמרים בדפדפן) ---------- */
  // ניקוי: בלי תווי בקרה, רווחים מכווצים ו-trim, עד 60 תווים. השוואת כפילויות לא תלויה ברישיות
  const cleanAircraft = t => String(t == null ? "" : t).replace(/[\x00-\x1f\x7f-\x9f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  const acKey = t => cleanAircraft(t).toLowerCase();
  function loadExtraAircraft() {
    let a = []; try { a = JSON.parse(lsGet(AIRCRAFT_KEY) || "[]"); } catch (e) { a = []; }
    const seen = new Set((S.cfg.aircraft || []).map(acKey)), out = [];
    (Array.isArray(a) ? a : []).forEach(x => { const n = cleanAircraft(x); if (n && !seen.has(acKey(n)) && out.length < MAX_EXTRA_AC) { seen.add(acKey(n)); out.push(n); } });
    return out;
  }
  const saveExtraAircraft = () => lsSet(AIRCRAFT_KEY, JSON.stringify(S.extraAc));
  const checkedAc = () => new Set([...document.querySelectorAll('input[name="ac"]:checked')].map(i => acKey(i.value)));
  // keep: קבוצת המפתחות המסומנים כרגע (שומרת את הסימון בעת רינדור מחדש). אף כלי טיס אינו מסומן מראש (גם לא הראשון בהגדרות): הכלי נכנס לבקשה הרשמית לרשות שדות התעופה כהצהרה של המטיס, ולכן הוא חייב לבחור בעצמו;
  // בלי בחירה — שגיאת האימות "יש לבחור כלי טיס" (core.js validateInput) חוסמת את ההרצה. רשימת config.json היא הצעות בלבד
  function renderAircraft(keep) {
    const on = name => !!keep && keep.has(acKey(name));
    $("aircraft").innerHTML = S.cfg.aircraft.map(a => '<label><input autocomplete="off" type="checkbox" name="ac" value="' + esc(a) + '"' + (on(a) ? " checked" : "") + "> " + esc(a) + "</label>").join("") +
      S.extraAc.map((a, i) => '<span class="acx"><label><input autocomplete="off" type="checkbox" name="ac" value="' + esc(a) + '"' + (on(a) ? " checked" : "") + "> " + esc(a) + '</label><button type="button" class="xbtn" data-acrm="' + i + '" title="הסר מהרשימה השמורה" aria-label="' + esc("הסר את " + a + " מהרשימה השמורה") + '">×</button></span>').join("");
  }
  function addAircraft() {
    const name = cleanAircraft($("acNew").value), msg = $("acMsg");
    msg.textContent = "";
    if (!name) { msg.textContent = "יש להקליד שם כלי טיס."; return; }
    const k = acKey(name), have = S.cfg.aircraft.concat(S.extraAc).find(a => acKey(a) === k), keep = checkedAc();
    if (!have && S.extraAc.length >= MAX_EXTRA_AC) { msg.textContent = "ניתן לשמור עד " + MAX_EXTRA_AC + " כלי טיס נוספים — הסירו כלי כדי להוסיף."; return; }   // בלי הוספה; השם נשאר בשדה
    if (!have) { S.extraAc.push(name); saveExtraAircraft(); }
    keep.add(k);   // כלי שכבר קיים (גם קבוע, בכל רישיות) — רק מסמנים אותו, בלי כפילות
    renderAircraft(keep);
    $("acNew").value = "";
    if (have) msg.textContent = "״" + have + "״ כבר ברשימה — סומן.";
    onSoftInputChange();
  }
  function removeAircraft(i) {
    const keep = checkedAc(), gone = S.extraAc.splice(i, 1)[0];
    if (gone == null) return;
    keep.delete(acKey(gone)); saveExtraAircraft(); renderAircraft(keep);
    onSoftInputChange();
  }

  /* ---------- מהויות פעילות נוספות (נשמרות בדפדפן; בבקשה אחת נבחרת מהות אחת, ב-select#purpose) ---------- */
  // אותה תבנית כמו כלי טיס: ניקוי (בלי תווי בקרה, רווחים מכווצים, trim), כפילות לא תלויה ברישיות, תקרה בהוספה ובטעינה. מה שנחשב מהות חוקית נקבע ב-C.validateInput (core.js)
  let extraPu = [];   // המהויות שהמשתמש הוסיף, לפי סדר ההוספה (המהויות הקבועות ב-S.cfg.purposes ואינן ניתנות להסרה)
  // תווים אסורים (בקרה, U+2028/2029, חצי סרוגייט בודד, U+FFFE/FFFF — כמו purposeHasBadChar ב-core.js) הופכים לרווח, ואז רווחים מכווצים ו-trim.
  // בלי חיתוך: מהות ארוכה מ-PURPOSE_MAX נדחית, לא נחתכת בשקט
  function cleanPurpose(t) {
    let o = "";
    for (const ch of String(t == null ? "" : t)) { const c = ch.codePointAt(0); o += (c < 0x20 || (c >= 0x7f && c <= 0x9f) || c === 0x2028 || c === 0x2029 || (c >= 0xd800 && c <= 0xdfff) || c === 0xfffe || c === 0xffff) ? " " : ch; }
    return o.replace(/\s+/g, " ").trim();
  }
  const puKey = t => cleanPurpose(t).toLowerCase();
  // טעינה מוגנת מ-localStorage משובש: JSON שבור / לא מערך -> ריק; ערך שאינו מחרוזת או ארוך מדי נזרק; בלי כפילויות (גם מול הקבועות); לא יותר מהתקרה
  function loadExtraPurposes() {
    let a = []; try { a = JSON.parse(lsGet(PURPOSE_KEY) || "[]"); } catch (e) { a = []; }
    const seen = new Set((S.cfg.purposes || []).map(puKey)), out = [];
    (Array.isArray(a) ? a : []).forEach(x => {
      if (typeof x !== "string" || x.length > 4 * PURPOSE_MAX) return;   // הבדיקה הראשונה חוסכת ניקוי של מחרוזת ענקית
      const n = cleanPurpose(x), k = n.toLowerCase();
      if (n && C.purposeHasVisible(n) && C.purposeLen(n) <= PURPOSE_MAX && !seen.has(k) && out.length < MAX_EXTRA_PURPOSES) { seen.add(k); out.push(n); }   // גם ערך שנשמר בעבר ושכולו תווים בלתי נראים נזרק
    });
    return out;
  }
  const saveExtraPurposes = () => lsSet(PURPOSE_KEY, JSON.stringify(extraPu));
  // sel: המהות שתיבחר ("" = ״בחרו…״; ערך שאינו ברשימה גם הוא חוזר ל״בחרו…״). הכול נכנס ל-HTML דרך esc
  function renderPurposes(sel) {
    const el = $("purpose"), opt = p => '<option value="' + esc(p) + '">' + esc(p) + "</option>";
    el.innerHTML = '<option value="">בחרו…</option>' + S.cfg.purposes.map(opt).join("") + extraPu.map(opt).join("");
    el.value = sel || ""; if (el.value !== (sel || "")) el.value = "";
    $("puList").innerHTML = extraPu.map((p, i) => '<span class="acx pux"><span>' + esc(p) + '</span><button type="button" class="xbtn" data-purm="' + i + '" title="הסר מהרשימה השמורה" aria-label="' + esc("הסר את " + p + " מהרשימה השמורה") + '">×</button></span>').join("");
    $("puSaved").hidden = !extraPu.length;
  }
  function addPurpose() {
    const name = cleanPurpose($("puNew").value), msg = $("puMsg");
    msg.textContent = "";
    if (!name) { msg.textContent = "יש להקליד מהות פעילות."; return; }
    if (!C.purposeHasVisible(name)) { msg.textContent = "המהות אינה מכילה תווים גלויים — יש להקליד מהות פעילות."; return; }   // למשל תו RLM/רווח בלתי נראה שהודבק: נראית ריקה בטופס. בלי הוספה; הטקסט נשאר בשדה
    if (C.purposeLen(name) > PURPOSE_MAX) { msg.textContent = "מהות הפעילות ארוכה מדי — עד " + PURPOSE_MAX + " תווים (הוקלדו " + C.purposeLen(name) + ")."; return; }   // בלי הוספה; השם נשאר בשדה. שדה ההוספה מקבל עד 4×PURPOSE_MAX, ולכן הדבקה ארוכה מגיעה לכאן ולא נחתכת בשקט
    const k = name.toLowerCase(), have = S.cfg.purposes.concat(extraPu).find(p => puKey(p) === k);
    if (!have && extraPu.length >= MAX_EXTRA_PURPOSES) { msg.textContent = "ניתן לשמור עד " + MAX_EXTRA_PURPOSES + " מהויות פעילות נוספות — הסירו אחת כדי להוסיף"; return; }   // בלי הוספה; השם נשאר בשדה
    if (!have) { extraPu.push(name); saveExtraPurposes(); }
    renderPurposes(have || name);   // מהות שכבר קיימת (גם קבועה, בכל רישיות) — רק בוחרים אותה, בלי כפילות
    $("puNew").value = "";
    if (have) msg.textContent = "״" + have + "״ כבר ברשימה — נבחרה.";
    onSoftInputChange();
  }
  function removePurpose(i) {
    const gone = extraPu.splice(i, 1)[0];
    if (gone == null) return;
    const cur = $("purpose").value;
    saveExtraPurposes(); renderPurposes(cur === gone ? "" : cur);   // אם הוסרה הנבחרת — חוזרים ל״בחרו…״
    $("puMsg").textContent = "";
    const xs = document.querySelectorAll("#puList [data-purm]");
    (xs[Math.min(i, xs.length - 1)] || $("purpose")).focus();   // המיקוד לא הולך לאיבוד עם הרינדור מחדש
    onSoftInputChange();
  }

  /* ---------- אנשי קשר ומשתתפים: שורות ב-DOM (ה-DOM הוא המצב; שורה ריקה לגמרי נזרקת בקריאה) ---------- */
  // cols: [שדה, תווית, מחלקה, סוג input, אורך מרבי]
  const LISTS = {
    contacts: { el: "contactList", add: "addContact", min: 2, label: "איש קשר", cls: "cont", cols: [["name", "שם", "pn", "text", 60], ["phone", "טלפון", "pp", "tel", 30]] },
    participants: { el: "partList", add: "addPart", min: 0, label: "משתתף", cls: "part", cols: [["first", "שם פרטי", "pn", "text", 40], ["last", "שם משפחה", "pn", "text", 40], ["phone", "טלפון", "pp", "tel", 30]] }
  };
  const rowsOf = kind => [...$(LISTS[kind].el).querySelectorAll("[data-row]")];
  const cellOf = (row, f) => row.querySelector('[data-f="' + f + '"]');
  const cellVal = (row, f) => (cellOf(row, f).value || "").trim();
  function rowHtml(kind, v) {
    const L = LISTS[kind];
    return '<div class="prow ' + L.cls + '" data-row>' + L.cols.map(([f, ph, cls, type, max]) =>
      '<input type="' + type + '" class="' + cls + '" data-f="' + f + '" placeholder="' + esc(ph) + '" aria-label="' + esc(L.label + " — " + ph) + '" maxlength="' + max + '" autocomplete="off"' + (type === "tel" ? ' dir="ltr"' : "") + ' value="' + esc((v && v[f]) || "") + '">').join("") +
      '<button type="button" class="xbtn" data-rm title="הסר שורה" aria-label="' + esc("הסר " + L.label) + '">×</button></div>';
  }
  // × מוסתר כשנשארו רק השורות המינימליות (שתי אנשי קשר); כפתור ההוספה נחסם בתקרה
  function syncRows(kind) {
    const L = LISTS[kind], rows = rowsOf(kind);
    rows.forEach(r => { r.querySelector("[data-rm]").hidden = L.min > 0 && rows.length <= L.min; });
    $(L.add).disabled = rows.length >= C.MAX_PEOPLE;
  }
  function setRows(kind, arr) {
    const L = LISTS[kind], rows = (arr || []).slice(0, C.MAX_PEOPLE);
    while (rows.length < L.min) rows.push({});
    $(L.el).innerHTML = rows.map(r => rowHtml(kind, r)).join("");
    syncRows(kind);
  }
  function addRow(kind) {
    if (rowsOf(kind).length >= C.MAX_PEOPLE) return;
    $(LISTS[kind].el).insertAdjacentHTML("beforeend", rowHtml(kind, {}));
    syncRows(kind);
    const rows = rowsOf(kind); rows[rows.length - 1].querySelector("input").focus();
    savePerson(); onSoftInputChange();
  }
  function removeRow(btn) {
    const row = btn.closest("[data-row]"); if (!row) return;
    const kind = row.parentNode.id === LISTS.contacts.el ? "contacts" : "participants";
    if (rowsOf(kind).length <= LISTS[kind].min) return;
    row.remove(); syncRows(kind);
    savePerson(); onSoftInputChange();
  }
  function readRows(kind) {
    return rowsOf(kind).map(r => { const o = {}; LISTS[kind].cols.forEach(([f]) => { o[f] = cellVal(r, f); }); return o; }).filter(o => Object.values(o).some(Boolean));
  }

  /* ---------- סוג החשבון (ארגוני / מטיס עצמאי) וברירות המחדל של הארגון ---------- */
  // חשבון ארגוני: השרת מדווח org (שרת ישן — מנהל = ארגוני), ורק כשיש התחברות תקפה. ברירות המחדל הארגוניות (שם הארגון, אות קריאה, רישום) קיימות רק ב-config.json → org_defaults; אין להוסיף כאלה למטיס עצמאי
  const isOrg = () => { const A = window.ReqAuth; return !!(A && A.loggedIn && A.loggedIn() && A.isOrg && A.isOrg()); };
  const orgDefaults = () => { const d = S.cfg && S.cfg.org_defaults; return d && typeof d === "object" ? d : null; };
  const ORG_NAME = () => { const d = orgDefaults(); return d && typeof d.name === "string" && d.name.trim() ? d.name.trim() : "הארגון הישראלי לרב להב"; };   // שם השולח במייל של חשבון ארגוני (CFG.SENDER_NAME בשרת)
  /* ---------- בקרי הטופס ---------- */
  function buildControls() {
    extraPu = loadExtraPurposes(); renderPurposes("");
    S.extraAc = loadExtraAircraft(); renderAircraft(null);
    $("radius").value = S.cfg.defaults.radius_m; $("radius").min = S.cfg.defaults.min_radius_m; $("radius").max = S.cfg.defaults.max_radius_m;
    { const rl = C.routeLim(S.cfg); $("halfWidth").value = S.cfg.defaults.route_half_width_m || 50; $("halfWidth").min = rl.minW; $("halfWidth").max = rl.maxW; }   // נתיב: הרוחב מכל צד (ברירות המחדל והטווח מ-config.json; מפתח חסר — ברירות מחדל בקוד)
    $("mailTo").textContent = S.cfg.mail.to.join(", ");
    loadPerson();
  }
  // פרטי המבקש ואנשי הקשר נשמרים בדפדפן; משתתפים והערות הסיור לא. פורמט ישן (contactNames/contactPhone) עובר מיגרציה לרשימה לפי אינדקס
  function loadPerson() {
    let p = null; try { p = JSON.parse(lsGet(PERSON_KEY) || "null"); } catch (e) { p = null; }
    if (!p || typeof p !== "object") p = {};
    let contacts = Array.isArray(p.contacts) ? p.contacts.filter(c => c && typeof c === "object").map(c => ({ name: String(c.name || ""), phone: String(c.phone || "") })) : null, migrated = false;
    if (!contacts && (p.contactNames || p.contactPhone)) {
      const names = C.splitList(p.contactNames), phones = C.splitList(p.contactPhone);
      contacts = names.map((n, i) => ({ name: n, phone: phones[i] || "" })); migrated = true;
    }
    contacts = contacts || [];
    $("reqName").value = String(p.reqName || ""); $("reqPhone").value = String(p.reqPhone || "");
    // גורם מבקש, אות קריאה ומס׳ רישום: נשמרים מקומית עם שאר פרטי המבקש (לפי חשבון). ברירות המחדל של הארגון (config.json → org_defaults) נטענות רק בחשבון ארגוני ורק לשדה שאין לו ערך שמור (גם ערך שמור ריק הוא בחירה של המשתמש ונשאר);
    // למטיס עצמאי אין ברירת מחדל. רשומה שנשמרה בחשבון ארגוני והחשבון כבר עצמאי — ערך שהוא ברירת המחדל של הארגון לא עובר למטיס
    const od = isOrg() ? orgDefaults() : null, od0 = orgDefaults();
    const legacy = typeof p.org !== "boolean";   // רשומה שנכתבה לפני ההפרדה (בלי org): שדה ריק בה אינו בחירה של המשתמש
    const field = (k, dk) => {
      if (typeof p[k] === "string" && !(legacy && !p[k].trim())) return (p.org === true && !isOrg() && od0 && typeof od0[dk] === "string" && p[k].trim() === od0[dk].trim()) ? "" : p[k];
      return od && typeof od[dk] === "string" ? od[dk] : "";
    };
    $("reqOrg").value = field("reqOrg", "name"); $("reqCallsign").value = field("reqCallsign", "callsign"); $("reqReg").value = field("reqReg", "registration");
    $("reqCallsign").placeholder = $("reqReg").placeholder = (S.cfg.fixed && S.cfg.fixed.not_relevant) || "לא רלוונטי";
    setRows("contacts", contacts); setRows("participants", []);
    $("personBox").open = !(p.reqName && $("reqOrg").value.trim() && contacts.filter(c => c.name.trim()).length >= 2);
    if (migrated) savePerson();   // כותב בפורמט החדש ומסיר את המפתחות הישנים
  }
  function savePerson() {
    lsSet(PERSON_KEY, JSON.stringify({ reqName: $("reqName").value, reqPhone: $("reqPhone").value, reqOrg: $("reqOrg").value, reqCallsign: $("reqCallsign").value, reqReg: $("reqReg").value, contacts: readRows("contacts"), org: isOrg() }));   // org: סוג החשבון בעת השמירה (loadPerson: ברירות מחדל ארגוניות לא עוברות למי שהפך לעצמאי)
  }
  // ניקוי שדות פרטי המבקש בדף בלבד (בלי לגעת באחסון)
  function clearPersonFields() {
    $("reqName").value = ""; $("reqPhone").value = ""; $("reqOrg").value = ""; $("reqCallsign").value = ""; $("reqReg").value = "";
    setRows("contacts", []); setRows("participants", []);
  }
  function wipePerson() {
    if (!authed()) return;
    lsDel(PERSON_KEY);   // רק של המשתמש המחובר
    try { const U = PUI(); if (U) U.wipe(); } catch (e) { /* תוספת: הסימונים השמורים של ״דיווח לגורמים נוספים״ */ }
    clearPersonFields();
    onSoftInputChange();
  }
  /* ---------- הבקשות שלי: בקשה חדשה על בסיס בקשה שמורה (js/myreq.js; הטעינה מהשרת והאישור שם — כאן רק הטופס) ---------- */
  // בקשה בעבודה = יש ניתוח, או שהוזן משהו בשדות הבקשה (נקודה, מועד, אתר, מכשולים, הערות, תוספת ידנית). פרטי המבקש ואנשי הקשר אינם נחשבים: הם שמורים במכשיר ואינם נמחקים.
  // הרצה / שמירה / שליחה בעיצומן חוסמות את הטעינה (לא מחליפים בקשה מתחת לידיים)
  const MYREQ_FIELDS = ["coord", "dateFrom", "dateTo", "siteName", "knownObs", "visitNotes", "mName", "mCoord"];
  const myreqInProgress = () => !!S.res || S.manual.length > 0 || S.route.pts.length > 0 || MYREQ_FIELDS.some(id => { const e = $(id); return !!(e && e.value.trim()); });
  const myreqBusy = () => !!(S.resetting || S.running || S.sending || S.opening || S.zipping || $("sendProg"));
  // inp = ReqRecheck.restoreInputs: נקודה ורדיוס (או inp.area לנתיב: נקודות ורוחב, בלי lat/lon/radius), גובה, מהות, כלי טיס, קשר עין, שם האתר, מכשולים שידועים, הערות סיור ותוספות ידניות — כבר מאומתים (טיפוסים, תחומים, תקרות); תאריכים ושעות ריקים.
  // מוחק את מצב הבקשה והתוצאות כמו תחילת הרצה חדשה (run): ניתוח, דוח, תמונות, הצהרה, שמירה ושליחה — הבדיקות חייבות לרוץ מחדש וההצהרה תאושר שוב; מזהה בקשה חדש (אחרת השמירה הייתה דורסת את הבקשה המקורית בדרייב).
  // לא נוגע בפרטי המבקש, באנשי הקשר ובמשתתפים (פרטי המבקש ואנשי הקשר נטענים מהמכשיר כרגיל; המשתתפים אינם נשמרים בקובץ ולכן נשארים כפי שהוקלדו). מחזיר {ok, notes: מה לא נטען} או {ok:false, error:"busy"}
  function myreqLoadBase(inp) {
    if (myreqBusy()) return { ok: false, error: "busy" };
    const notes = [];
    clearTimeout(rebuildTimer); rebuildTimer = null; cancelAutoSave();
    S.buildSeq++; S.building = false; S.pending = false; S.ready = false; S.pick = false;
    S.res = null; S.report = null; S.reportHtml = false; S.reportDraft = false; S.stale = false; S.staleWhy = ""; S.imgs = {}; S.imgSite = null; S.scanKey = null; S.analysisStamp = null;
    S.sent = null; S.sendFolder = null; S.rid = newRid(); S.ridKey = ""; S.driveUrl = ""; S.autoSite = ""; S.reviewAt = null; $("reviewOk").checked = false; clearUpdate();
    S.data.near = S.data.far = S.data.ext = S.data.reverse = undefined;
    S.statuses.review = { ok: false, msg: O.DECLARATION.gate }; S.statuses.input = { ok: false, msg: "" };
    ["osm_near", "osm_far", "osm_ext", "map"].forEach(k => { S.statuses[k] = { ok: false, msg: "לא הושלם" }; });
    clearOutcome();   // מקדם את S.rev: שמירה או שליחה שהתחילו קודם נעצרות בבדיקת הגרסה
    document.body.classList.remove("pendDraft");
    ["report", "gate", "staleBox", "progress", "limits", "advBox", "mailInfo", "e_manual"].forEach(id => { const e = $(id); if (e) { e.innerHTML = ""; e._html = undefined; e._k = ""; } });
    advReset();   // ״בקשה על בסיס בקשה שמורה״ היא בקשה חדשה: בלי הודעות ואישורים של הקודמת
    document.querySelectorAll(".err[id^=e_]").forEach(e => { e.textContent = ""; });
    document.querySelectorAll("input.bad,select.bad,textarea.bad").forEach(e => e.classList.remove("bad"));
    $("resultsSec").style.display = "none"; $("btnMail").href = "#"; $("mPick").textContent = "בחר מיקום מהמפה";
    ["btnZip", "btnPrint", "btnDocx", "btnKml", "btnAerial", "btnStreet", "btnOverview", "btnRegion", "btnDraft", "btnCopy", "btnDrive", "btnSend"].forEach(id => { $(id).disabled = true; });
    ["dateFrom", "dateTo", "timeFrom", "timeTo", "visitDate", "mName", "mCoord", "mHeight"].forEach(id => { $(id).value = ""; });
    setAreaKind(inp.area ? (inp.area.kind === "poly" ? "poly" : "route") : "circle", true);   // סוג האזור קודם לכול (הטופס יכול להיות במצב השני); quiet: בלי סימון ״ישן״ — הבקשה כבר אופסה כאן
    if (!inp.area) $("radius").value = inp.radius; $("height").value = inp.heightM; $("vlos").value = inp.vlos ? "yes" : "no";
    $("siteName").value = inp.siteName; $("knownObs").value = inp.knownObstacles; $("visitNotes").value = inp.visitNotes;
    // מהות וכלי טיס שאינם ברשימות (למשל נמחקו מהרשימה השמורה): נוספים לרשימה השמורה כמו בהוספה ידנית, בתקרות הרגילות; מה שלא נכנס — לא נבחר ומדווח
    if (inp.purpose) {
      const name = cleanPurpose(inp.purpose), have = S.cfg.purposes.concat(extraPu).find(p => puKey(p) === puKey(name));
      if (!have && name && C.purposeHasVisible(name) && C.purposeLen(name) <= PURPOSE_MAX && extraPu.length < MAX_EXTRA_PURPOSES) { extraPu.push(name); saveExtraPurposes(); }
      renderPurposes(have || name);
      if (!$("purpose").value) notes.push("מהות הפעילות");
    } else renderPurposes("");
    const keep = new Set(), lost = [];
    inp.aircraft.forEach(a => {
      const n = cleanAircraft(a), k = acKey(n);
      if (!n) return;
      if (!S.cfg.aircraft.concat(S.extraAc).some(x => acKey(x) === k)) { if (S.extraAc.length >= MAX_EXTRA_AC) { lost.push(n); return; } S.extraAc.push(n); }
      keep.add(k);
    });
    saveExtraAircraft(); renderAircraft(keep);
    if (lost.length) notes.push("כלי טיס: " + lost.slice(0, 3).join(", ") + (lost.length > 3 ? " ועוד " + (lost.length - 3) : ""));
    if (inp.area) setRoute(inp.area.pts, inp.area.halfWidth, true, inp.area);   // נתיב: הנקודות והרוחב כפי שנשמרו (restoreInputs אימת: 2 עד המקסימום, בתחום, רוחב בטווח); #coord והמעגל נשארים כפי שהיו
    else { dropRoute(); $("coord").value = inp.lat + ", " + inp.lon; setCenter(inp.lat, inp.lon, true); }   // הערכים המדויקים שנשמרו (לא toFixed(6)): אותה נקודה בדיוק בכל בקשה בסדרה. אחרי הרדיוס והגובה: העיגולים ורמז הרגל נגזרים מהם
    S.manual = inp.manualItems.map(m => ({ name: m.name, lat: m.lat, lon: m.lon, heightM: m.heightM })); renderManual();
    const c = readInputs(); S.manualKey = c.lat + "," + c.lon;   // כמו ב-run: הנקודה שנקראת מהשדה (6 ספרות), אחרת ההרצה הייתה מוחקת את התוספות הידניות
    if (c.area) S.manualKey = areaKey(c);   // נתיב: מפתח הנקודות (כמו ב-run)
    refreshGate(); scheduleLayerUpdate();
    return { ok: true, notes };
  }
  /* ---------- בדיקה חוזרת (שלב ב׳, features.recheck; הלוגיקה והחלון ב-js/recheckui.js) ---------- */
  // בקשה שנשלחה נבדקת מחדש בלי לגעת בבקשה שבטופס: recheckAnalyze מושך נתונים טריים (כמו run, אך בלי תמונות, הצהרה ואימות מבקש) ואינו כותב ל-S.res, ל-S.data.near/far/ext, לסטטוסים, לשער או לאחסון.
  // ״הכן בקשה מעודכנת״ (recheckLoadUpdate) טוענת את הטופס כבסיס (myreqLoadBase) ומחזירה את התאריכים והשעות; S.update קושר אותה לבקשה שנשלחה, אך היא ״מחליפה״ אותה רק כל עוד הסריקה
  // (נקודה, רדיוס, גובה, תאריכים ושעות) זהה (updateInfo) — אז הנושא והמייל מציינים עדכון, חלון השליחה מסביר שהיא מחליפה, והשליחה למשרד עוברת דרך again (בלי השאלה ״שלח שוב בכל זאת״). דגל כבוי / מודול חסר ← הכול ריק וזהה לשלב א׳
  const RUI = () => window.ReqRecheckUI || null;
  async function recheckAnalyze(inp, step) {
    if (S.running || S.resetting) return { ok: false, error: "busy" };
    const say = t => { try { if (step) step(t); } catch (e) { /* ignore */ } };
    await checkSync();   // טוען מחדש נתונים ישנים (אזורים, נוטמים, מנחתים) ובודק סנכרון מול מפת החברים — כמו בתחילת run
    for (const k of ["a17", "sync", "agri", "notam"]) if (!(S.statuses[k] && S.statuses[k].ok)) return { ok: false, message: "הבדיקה נעצרה — " + ({ a17: "אזורי איסור וגנים", sync: "סנכרון עם מפת החברים", agri: "מנחתים חקלאיים", notam: "נוטמים" })[k] + " אינם תקינים: " + (S.statuses[k] ? statusMsg(S.statuses[k]) : "ממתין") + (k === "sync" ? "" : ". רעננו את הדף.") };
    const data = { zones: S.data.zones, inpa: S.data.inpa, agri: S.data.agri, notams: S.data.notams, notamFetchedIso: S.data.notamFetchedIso };
    const nf = data.notamFetchedIso ? Date.parse(data.notamFetchedIso) : NaN, age = isFinite(nf) ? (Date.now() - nf) / 3600000 : null;   // נוטמים ישנים מדי — כמו ב-run, לא משווים (ובלי למשוך לחינם נתוני OSM)
    if (age == null || age > S.cfg.thresholds.notam_max_age_h) return { ok: false, message: age == null ? "לא ידוע מתי נמשכו הנוטמים, ולכן אי אפשר לבדוק מחדש." : "נתוני הנוטמים ישנים (" + Math.round(age) + " שעות; מרבי " + S.cfg.thresholds.notam_max_age_h + "), ולכן אי אפשר לבדוק מחדש. " + sup("נסו שוב מאוחר יותר, ואם הבעיה נמשכת פנו לתמיכה.") };
    const q = inp.area ? C.buildQueries(inp.lat, inp.lon, inp.area.halfWidth, S.cfg, inp.area) : C.buildQueries(inp.lat, inp.lon, inp.radius, S.cfg), fetchOpts = { log: () => {}, maxAgeH: S.cfg.thresholds.osm_max_age_h };
    say("בודק מחדש מול אזורי האיסור, הנוטמים ו-OpenStreetMap…");
    const results = await Promise.allSettled(["near", "far", "ext"].map((k, i) => (async () => { await wait(i * 1500); const r = await C.overpass(q[k], fetchOpts); data[k] = r.data; })()));   // מושכים תמיד מחדש (אין שימוש בנתוני OSM של הבקשה שבטופס) ומשאירים ב-data המקומי בלבד
    const failed = results.find(r => r.status === "rejected");
    if (failed) return { ok: false, message: "נתוני OpenStreetMap לא נטענו: " + ((failed.reason && failed.reason.message) || failed.reason) + ". אפשר לנסות שוב." };
    const now = new Date();
    return { ok: true, res: C.analyze(inp, data, S.cfg, now), data, now };
  }
  // ״הודעה על טיסה״ (js/noticeui.js): אותן הודעות ותזכורות (מרחב אווירי, גובה וקשר עין) כמו בבדיקה הרגילה, על תוצאת הניתוח של ההודעה; נכשל בטוח — בלי הודעות
  function noticeAdvise(res) {
    try { const A = ADV(); if (!A || !advOn()) return []; const z = S.data.zones; return A.compute(res, S.data.airspace || null, S.cfg, { rules09: z && z.rules09 && z.rules09.rules, nowMs: Date.now() }) || []; } catch (e) { return []; }
  }
  function recheckLoadUpdate(inp, meta) {
    const r = myreqLoadBase(inp);   // מאפס את הבקשה שבטופס וטוען אותה כבסיס (מזהה בקשה חדש, בלי תוצאות); התאריכים והשעות חוזרים מיד אחר כך
    if (!r.ok) return r;
    ["dateFrom", "dateTo", "timeFrom", "timeTo", "visitDate"].forEach(id => { $(id).value = inp[id] || ""; });
    const U = RUI(), sentAt = meta && typeof meta.sentAt === "number" && meta.sentAt > 0 ? meta.sentAt : null;
    S.update = U ? { sentAt, name: meta && meta.name, live: !(meta && meta.live === false), scan: U.scanOf(inp) } : null;
    onScanInputChange(); scheduleLayerUpdate();
    return r;
  }
  function clearUpdate() { S.update = null; try { const U = RUI(); if (U && U.clearNote) U.clearNote(); } catch (e) { /* ignore */ } }   // טעינת בסיס אחרת (או איפוס): הבקשה כבר אינה מחליפה את זו שנשלחה — גם ההודעה בדף נעלמת
  function updateInfo() {
    try {
      const u = S.update, U = RUI();
      if (!u || !U || !S.res || !U.enabled(S.cfg) || !U.sameScan(u.scan, S.res.inp)) return null;
      // מצב חי: בקשה מעודכנת ״מחליפה״ רק בקשה שנשלחה בפועל למשרד נוטאם (חי). מקור שנשלח רק במצב בדיקה לא הגיע למשרד — אז אין ניסוח החלפה ואין עקיפת ״כבר שלחתם״ (במצב בדיקה הכול נשלח רק למבקש, ולכן אפשר לנסות את הזרימה)
      if (u.live === false && window.ReqAuth && window.ReqAuth.getMailMode && window.ReqAuth.getMailMode() === "live") return null;
      return { sentAt: u.sentAt, name: u.name };
    } catch (e) { return null; }
  }
  const withUpdate = o => { const u = updateInfo(); return u ? Object.assign({}, o || {}, { update: { sentAt: u.sentAt } }) : o; };   // opts למייל (O.mail): מוסיף update רק לבקשה מעודכנת בתוקף; אחרת מחזיר את o כמות שהוא
  /* ---------- בידוד בין חשבונות באותו דפדפן ---------- */
  // מיגרציה חד-פעמית: נתונים שנשמרו לפני שהאחסון הפך לפי משתמש (מפתחות גלובליים) עוברים למשתמש הראשון שמתחבר בדפדפן הזה אחרי העדכון, והמפתחות הגלובליים נמחקים — כך משתמש אחר באותו מכשיר לא יורש אותם.
  // מי שכבר יש לו נתונים משלו לא נדרס (הגלובלי נמחק בלי אימוץ); ואם הכתיבה נכשלה (אחסון חסום/מלא) הוא נמחק בכל זאת — עדיף לאבד נוחות מלהשאיר פרטי מבקש פתוחים לכל משתמש
  function adoptLegacyStorage() {
    [PERSON_KEY, AIRCRAFT_KEY, PURPOSE_KEY].forEach(base => {
      const old = ls.get(base);
      if (old === null) return;
      if (lsGet(base) === null) lsSet(base, old);
      ls.del(base);
    });
  }
  // ניקוי כל השדות החופשיים של הטופס והבקשה (לא פרטי המבקש השמורים — אלה נטענים/נמחקים ב-loadPerson / clearPersonFields): מה שהדפדפן שחזר מהיסטוריה (גם אם התעלם מ-autocomplete="off") או מה שנשאר ממשתמש קודם
  const FREE_FIELDS = ["coord", "rtText", "height", "dateFrom", "dateTo", "timeFrom", "timeTo", "siteName", "knownObs", "visitDate", "visitNotes", "mName", "mCoord", "mHeight", "puNew", "acNew", "q"];
  function resetFormFields() {
    FREE_FIELDS.forEach(id => { const e = $(id); if (e) e.value = ""; });
    $("reviewOk").checked = false;
  }
  // כניסה ראשונה בדף הזה: קובעים את מפתח האחסון של המשתמש, מאמצים נתונים ישנים (פעם אחת), וטוענים את הנתונים השמורים של המשתמש הזה בלבד. הדף הוא מסמך חדש ולכן אין בו בקשה שמתאימה לשדות: כל שדה חופשי שהדפדפן שחזר
  // (ניווט היסטוריה, שחזור לשונית) מנוקה — שלא ייכנס לבקשה של המטיס שנכנס עכשיו (שכבת הגנה נוספת על autocomplete="off" ב-index.html). כניסה חוזרת של אותו משתמש באותו דף (למשל בלי התנתקות) לא מגיעה לכאן
  function enterUser(u) {
    S.uk = C.userHash(u);
    partiesReset(); soraReset();   // ״דיווח לגורמים נוספים״ ו״נוהל סיכונים״: לא נשאר מצב ממשתמש קודם
    resetFormFields();
    resetRoute();   // נתיב: מצב ברירת המחדל (נקודה ורדיוס) וללא נקודות — לא נשאר נתיב ממשתמש קודם
    adoptLegacyStorage();
    extraPu = loadExtraPurposes(); renderPurposes("");
    S.extraAc = loadExtraAircraft(); renderAircraft(null);
    loadPerson();
  }
  // איפוס מלא ומיידי של הדף ושל מצב הבקשה: בהתנתקות (יזומה, פקיעת אסימון, חסימה, שגיאת auth — auth.js: אירוע req-logout), בכניסת משתמש אחר באותו דף ובשחזור מהיסטוריה (pageshow) של דף שהסשן שלו כבר אינו תקף.
  // לא נשאר דבר: לא הבקשה המוכנה, לא הדוח והתמונות, לא הסטטוסים, לא התיקייה ומזהה הבקשה, לא פרטי המבקש ואנשי הקשר, לא חלונות פתוחים ולא ה-DOM של התוצאות; הכפתורים מושבתים. הדרך הבטוחה: טעינת הדף מחדש (תמיד, גם אם שלב באיפוס נכשל).
  // הטעינה מחדש מגיעה לדף נקי: אם יש סשן שמור (כניסת משתמש אחר — האסימון שלו נשמר לפני האירוע) הוא מחובר עם הנתונים השמורים שלו בלבד; אחרת מוצג כיסוי הכניסה. אין לולאה — בדף החדש S.lastUser ריק.
  // S.uk מרוקן כדי שאף ניקוי לא ייכתב או יימחק באחסון של המשתמש הקודם (נשמר שלם לכניסה הבאה שלו). עד שהטעינה מתבצעת הדף נעול (inert), והרינדור חסום (S.resetting)
  function resetPage() {
    if (S.resetting) return;
    S.resetting = true;
    const step = fn => { try { fn(); } catch (e) { /* שלב שנכשל לא עוצר את האיפוס — הטעינה מחדש בסוף היא ההגנה העיקרית */ } };
    try {
      S.uk = "";
      step(() => window.ReqAuth.lock());
      step(() => { clearTimeout(rebuildTimer); rebuildTimer = null; clearTimeout(LAY.timer); LAY.timer = null; });
      step(cancelAutoSave);   // שמירה אוטומטית שממתינה לא תיכתב לדרייב אחרי ההתנתקות / החלפת המשתמש / פקיעת האסימון / החסימה
      S.buildSeq++; S.building = false; S.pending = false; S.ready = false; S.stale = false; S.staleWhy = ""; S.running = false; S.onStale = null;
      S.res = null; S.report = null; S.reportHtml = false; S.reportDraft = false; S.imgs = {}; S.imgSite = null; S.manual = []; S.manualKey = ""; S.reviewAt = null; S.scanKey = null; S.analysisStamp = null;
      S.sent = null; S.sendFolder = null; S.rid = ""; S.ridKey = ""; S.driveUrl = ""; S.center = null; S.autoSite = ""; S.pick = false; S.pkg = ""; S.driveTryPkg = "";
      S.data.near = S.data.far = S.data.ext = S.data.reverse = undefined;
      S.statuses.review = { ok: false, msg: O.DECLARATION.gate }; S.statuses.input = { ok: false, msg: "" };
      ["osm_near", "osm_far", "osm_ext", "map"].forEach(k => { S.statuses[k] = { ok: false, msg: "לא הושלם" }; });   // סטטוסי ההרצה האחרונה
      step(clearOutcome);   // מקדם את S.rev: שמירה או שליחה של הקודם שעדיין באוויר נעצרת בבדיקת הגרסה
      step(partiesReset);   // ״דיווח לגורמים נוספים״: הרשימה והסימונים נמחקים מהזיכרון ומהדף (האחסון בדפדפן נשאר שמור לכניסה הבאה של המשתמש)
      step(soraReset);   // נוהל סיכונים: הכרטיס והבחירות נמחקים (בזיכרון בלבד)
      step(advReset);   // הודעות ותזכורות: הרשימה והאישורים נמחקים מהזיכרון ומהדף
      step(bkReset);   // גיבוי בדרייב: זיכרון הכפילויות והאישורים להורדה נמחקים, וגיבוי שבעיצומו מבוטל (בלי כתיבה בשם המשתמש הקודם)
      step(() => window.ReqAuth.closeModal());
      step(clearPersonFields);
      step(resetFormFields);
      step(() => { extraPu = []; renderPurposes(""); S.extraAc = []; renderAircraft(null); });
      step(() => { S.lf.marker && S.lf.m.removeLayer(S.lf.marker); S.lf.green && S.lf.m.removeLayer(S.lf.green); S.lf.orange && S.lf.m.removeLayer(S.lf.orange); S.lf.marker = S.lf.green = S.lf.orange = null; closeCard(); });
      step(resetRoute);   // הנתיב והשכבות שלו על המפה
      step(() => {
        document.body.classList.remove("pendDraft");
        ["report", "gate", "staleBox", "progress", "limits", "advBox", "manualList", "mailInfo", "places", "qMsg", "ftHint", "acMsg", "puMsg", "e_manual", "pointSummary"].forEach(id => { const e = $(id); if (e) { e.innerHTML = ""; e._html = undefined; e._k = ""; } });
        document.querySelectorAll(".err[id^=e_]").forEach(e => { e.textContent = ""; });
        document.querySelectorAll("input.bad,select.bad,textarea.bad").forEach(e => e.classList.remove("bad"));
        $("resultsSec").style.display = "none";
        $("btnMail").href = "#";
      });
      step(() => {
        ["btnZip", "btnPrint", "btnDocx", "btnKml", "btnAerial", "btnStreet", "btnOverview", "btnRegion", "btnDraft", "btnCopy", "btnDrive", "btnSend"].forEach(id => { $(id).disabled = true; });
        const mailA = $("btnMail"); mailA.querySelector("button").disabled = true; mailA.style.pointerEvents = "none"; mailA.tabIndex = -1; mailA.setAttribute("aria-disabled", "true");
      });
    } finally {
      window.__REQ_SWITCHING = true;   // לבדיקות: הדף נטען מחדש
      location.reload();
    }
  }
  // שחזור מהיסטוריית הדפדפן (bfcache): זה אותו מצב זיכרון שהיה בעת העזיבה, בלי שום אירוע. אם בינתיים הסשן נמחק/פג או שהוא של משתמש אחר מזה שבדף — מאפסים וטוענים מחדש;
  // אם הדף כיסוי נקי (לא היה בו משתמש) אבל יש סשן — טעינה מחדש מחברת אותו בדף נקי
  function onPageShow(ev) {
    if (!ev || !ev.persisted) return;
    const A = window.ReqAuth, stored = A.storedUser();
    if ((S.lastUser && (!A.loggedIn() || stored !== S.lastUser)) || (!S.lastUser && stored)) resetPage();
  }
  function readInputs() {
    const c = C.parseCoordInput($("coord").value) || S.center || {};
    const inp = {
      lat: c.lat, lon: c.lon, radius: parseFloat($("radius").value), heightM: parseFloat($("height").value),
      dateFrom: $("dateFrom").value, dateTo: $("dateTo").value || $("dateFrom").value, timeFrom: $("timeFrom").value, timeTo: $("timeTo").value,
      purpose: $("purpose").value, aircraft: [...document.querySelectorAll('input[name="ac"]:checked')].map(i => i.value),
      vlos: $("vlos").value === "yes", siteName: $("siteName").value.trim(),
      requesterName: $("reqName").value.trim(), requesterPhone: $("reqPhone").value.trim(),
      requesterOrg: $("reqOrg").value.trim(), callsign: $("reqCallsign").value.trim(), registration: $("reqReg").value.trim(),
      contacts: readRows("contacts"), participants: readRows("participants"),
      knownObstacles: $("knownObs").value, visitDate: $("visitDate").value || "", visitNotes: $("visitNotes").value
    };
    return routeMode() ? routeShape(inp) : inp;   // מעגל: האובייקט כמות שהוא (בלי מפתח area, אפילו לא undefined)
  }
  // נתיב: inp.area במקום inp.radius (באותו מקום במפתחות) ו-lat/lon = העוגן שעל הקו (אמצע האורך) — לשעות זריחה ושקיעה, לשם המקום ולפס; לא נקודה שנבחרה. אין radius: קורא שמניח מעגל נכשל בקול רם ולא מצייר מעגל בשקט
  function routeShape(inp) {
    const area = readArea(), an = area.pts.length ? C.areaInfo(area).anchor : [undefined, undefined], o = {};
    Object.keys(inp).forEach(k => { if (k === "radius") o.area = area; else if (k === "lat") o.lat = an[0]; else if (k === "lon") o.lon = an[1]; else o[k] = inp[k]; });
    return o;
  }
  const scanKeyOf = i => (i.area ? JSON.stringify([i.area.kind === "poly" ? "poly" : "route", i.area.pts, i.area.halfWidth, i.heightM, i.dateFrom, i.dateTo, i.timeFrom, i.timeTo].concat(i.area.cuts && i.area.cuts.length ? [i.area.cuts] : i.area.starts && i.area.starts.length ? [i.area.starts] : [])) : JSON.stringify([i.lat, i.lon, i.radius, i.heightM, i.dateFrom, i.dateTo, i.timeFrom, i.timeTo]));
  const scanKey = () => scanKeyOf(readInputs());
  // מסמן ב-bad את השורות והשדות שגורמים לשגיאת אנשי הקשר / המשתתפים (אותם כללים כמו ב-C.validateInput)
  function markPeople(errs) {
    const has = f => errs.some(e => e.field === f), bad = el => { if (el) el.classList.add("bad"); };
    if (has("contacts")) {
      const all = rowsOf("contacts"), named = all.filter(r => cellVal(r, "name"));
      all.forEach(r => { const n = cellVal(r, "name"), ph = cellVal(r, "phone"); if (!n && ph) bad(cellOf(r, "name")); if (ph && !C.validPhone(ph)) bad(cellOf(r, "phone")); });
      if (named.length < 2) all.forEach(r => { if (!cellVal(r, "name")) bad(cellOf(r, "name")); });
      else if (!named.some(r => C.validPhone(cellVal(r, "phone")))) named.forEach(r => bad(cellOf(r, "phone")));
    }
    if (has("participants")) rowsOf("participants").forEach(r => {
      const f = cellVal(r, "first"), l = cellVal(r, "last"), ph = cellVal(r, "phone");
      if (!(f || l || ph)) return;
      if (!f || f.length > 40) bad(cellOf(r, "first")); if (!l || l.length > 40) bad(cellOf(r, "last")); if (!C.validPhone(ph)) bad(cellOf(r, "phone"));
    });
  }
  function showErrors(errs) {
    document.querySelectorAll(".err[id^=e_]").forEach(e => { if (e.id !== "e_run") e.textContent = ""; });
    document.querySelectorAll("input.bad,select.bad,textarea.bad").forEach(e => e.classList.remove("bad"));
    if ($("routeBox")) $("routeBox").classList.remove("bad");
    const idMap = { coord: "coord", radius: "radius", halfWidth: "halfWidth", route: null, height: "height", dateFrom: "dateFrom", dateTo: "dateTo", timeFrom: "timeFrom", timeTo: "timeTo", purpose: "purpose", aircraft: null, siteName: "siteName", knownObstacles: "knownObs", visitNotes: "visitNotes", requesterOrg: "reqOrg", callsign: "reqCallsign", registration: "reqReg" };
    errs.forEach(e => {
      const el = $("e_" + e.field); if (el) el.textContent = e.msg;
      if (e.field === "route" && $("routeBox")) $("routeBox").classList.add("bad");   // אין שדה בודד לסמן: מסגרת סביב נקודות הנתיב
      if (e.field === "route") {   // שגיאה שאותרה לנקודות (rows: אינדקסים מ-0) או לתיבת ההדבקה (paste): הסימון על השורה עצמה, ו-focusFirstError ממקד אותה
        (Array.isArray(e.rows) ? e.rows : []).forEach(i => { const r = document.querySelector('#routeList [data-rt="' + i + '"] input'); if (r) r.classList.add("bad"); });
        if (e.paste && $("rtText")) $("rtText").classList.add("bad");
      }
      const dateErr = e.field === "visitNotes" && /תאריך/.test(e.msg);   // שגיאת תאריך הסיור מדווחת תחת הערות המבקש
      const inp = !dateErr && idMap[e.field] && $(idMap[e.field]); if (inp) inp.classList.add("bad");
      if (dateErr) $("visitDate").classList.add("bad");
      if (e.field === "requester") { if (!$("reqName").value.trim() || !C.purposeHasVisible($("reqName").value)) $("reqName").classList.add("bad"); if (!C.validPhone($("reqPhone").value)) $("reqPhone").classList.add("bad"); }
    });
    markPeople(errs);
    // טקסט שהוקלד בשדה ההוספה ולא נוסף: רמז בלבד (לא חוסם, לא מוסיף לבד) — ההרצה ממילא נעצרת כי לא נבחרה מהות
    if (errs.some(e => e.field === "purpose") && $("puNew").value.trim() && $("e_purpose")) $("e_purpose").textContent += " — הקלדתם מהות אך לא הוספתם אותה: לחצו ״הוסף מהות פעילות״.";
    if (errs.some(e => e.field === "requester" || e.field === "requesterOrg" || e.field === "callsign" || e.field === "registration" || e.field === "contacts" || e.field === "participants")) $("personBox").open = true;   // השגיאה לא תוסתר בתוך תיבה סגורה
  }

  /* ---------- מפה חיה (Leaflet) ---------- */
  function initMap() {
    if (typeof L === "undefined") { $("map").innerHTML = '<div class="hint" style="padding:20px">המפה לא נטענה (אין חיבור לספריית המפות). אפשר להקליד קואורדינטות בשדה.</div>'; return; }
    const m = L.map("map").setView([31.9, 35.0], 8);
    const sat = L.tileLayer(ESRI, { maxZoom: 19, attribution: "Esri World Imagery" }), osm = L.tileLayer(OSM, { maxZoom: 19, attribution: "OpenStreetMap" });
    sat.addTo(m);
    $("baseSat").onclick = () => { m.removeLayer(osm); sat.addTo(m); };
    $("baseOsm").onclick = () => { m.removeLayer(sat); osm.addTo(m); };
    m.on("click", e => {
      if (S.pick) { S.pick = false; $("mCoord").value = e.latlng.lat.toFixed(6) + ", " + e.latlng.lng.toFixed(6); $("mPick").textContent = "בחר מיקום מהמפה"; $("mCoord").scrollIntoView({ behavior: "smooth", block: "center" }); return; }
      if (routeMode()) { const w = e.latlng.wrap(); addRoutePoint(w.lat, w.lng, e); return; }   // נתיב: לחיצה מוסיפה נקודה (גם כרטיס הלחיצה אינו נפתח — הפס מתחת למפה מדווח על הנתיב); בחירת מיקום לתוספת ידנית (S.pick) קודמת
      const moved = setCenter(e.latlng.lat, e.latlng.lng, false);
      showHitsAt(e.latlng, moved);   // הנקודה נבחרת תמיד; במקביל נפתח כרטיס עם האזורים והנוטמים שמתחתיה (אם יש)
    });
    S.lf = { m, sat, osm, marker: null, green: null, orange: null };
    try { initLayers(m); } catch (e) { S.lf.lay = null; LAY.initFailed = true; try { console.error("[layers] initLayers", e); } catch (e2) { /* ignore */ } }   // כשל בהקמת השכבות לעולם לא עוצר את המפה, את הטופס או את ההרצה
  }
  function drawCircles() {
    if (routeMode() || !S.lf.m || !S.center) return;   // נתיב: המעגל אינו מצויר (השכבות שלו מוסרות מהמפה ב-setAreaKind וחוזרות במעבר חזרה)
    const R = parseFloat($("radius").value) || 0, ll = [S.center.lat, S.center.lon];
    if (!S.lf.marker) {
      S.lf.marker = L.marker(ll, { draggable: true }).addTo(S.lf.m);
      S.lf.marker.on("dragend", () => { const p = S.lf.marker.getLatLng(); setCenter(p.lat, p.lng, false, true); });   // גרירה כותבת גם את שדה הנ״צ (אחרת הפס וההרצה ממשיכים לנקודה הישנה שבשדה), ובלי להזיז/לקרב את המפה — המשתמש כבר מסתכל על המקום
      S.lf.orange = L.circle(ll, { radius: 2 * R, color: "#ff9500", weight: 3, fillColor: "#ff9500", fillOpacity: 0.12 }).addTo(S.lf.m);
      S.lf.green = L.circle(ll, { radius: R, color: "#22c55e", weight: 3, fillColor: "#22c55e", fillOpacity: 0.22 }).addTo(S.lf.m);
    } else { S.lf.marker.setLatLng(ll); S.lf.orange.setLatLng(ll).setRadius(2 * R); S.lf.green.setLatLng(ll).setRadius(R); }
  }
  // fromInput: הקריאה באה משדה הנ״צ עצמו (לא כותבים אותו בחזרה). noMove: בלי קירוב/הזזת המפה (גרירת הסמן)
  function setCenter(lat, lon, fromInput, noMove) {
    S.center = { lat, lon };
    if (!fromInput) $("coord").value = lat.toFixed(6) + ", " + lon.toFixed(6);
    closeCard();   // כרטיס שנפתח בלחיצה קודמת מתאר נקודה אחרת (הקלדה, חיפוש מקום, גרירה); בלחיצה על המפה הכרטיס החדש נפתח מיד אחרי הקריאה הזו
    drawCircles();
    let moved = false;   // האם המפה קרבה/זזה (setView) ועוד לא סיימה: כרטיס הלחיצה נפתח רק אחרי שהתנועה הסתיימה
    if (S.lf.m && !noMove) {
      const m = S.lf.m, z = m.getZoom();
      if (z < 15 || !m.getBounds().contains([lat, lon])) {
        // פער זום גדול מ-4 (למשל הלחיצה הראשונה, מזום 8) הוא איפוס סינכרוני: moveend נורה בתוך setView עצמו, לפני שמישהו הספיק להאזין לו. מאזינים לפני הקריאה, ו-moved נקבע לפי מה שקרה בפועל
        let settled = false; const mark = () => { settled = true; };
        m.once("moveend", mark);
        m.setView([lat, lon], Math.max(z, 16));
        if (!settled) { moved = true; m.off("moveend", mark); }
      }
    }
    onScanInputChange();
    scheduleLayerUpdate();   // הפס והנוטמים מתעדכנים בעקבות הנקודה (debounce)
    return moved;
  }

  /* ---------- נתיב (קו) כאזור הפעילות: סימון נקודות על המפה, רשימה, הדבקה ושרטוט ----------
     "circle" (ברירת המחדל) — כל הקוד שמעל כמו תמיד. "route": המשתמש לוחץ 2 עד 20 נקודות לאורך כביש (S.route.pts, 6 ספרות עשרוניות כמו שדה הנ״צ) ומגדיר מרחק מהקו לכל צד (#halfWidth).
     אזור הסגירה = כל נקודה במרחק עד הרוחב מהקו; מה שמצויר (ירוק; כתום = פי 2) והמודפס בשדה 8, ב-KML ובתמונות הוא אותו פוליגון (C.corridorRing). S.center, #coord ו-S.route.pts בלתי תלויים: מעבר בין הסוגים אינו מאבד דבר.
     כל שינוי בנתיב עובר routeChanged: ציור, רשימה ושורת מידע, סימון הניתוח כ״ישן״ (onScanInputChange) ועדכון הפס (scheduleLayerUpdate). הכול בזיכרון בלבד — לא נשמר בדפדפן. */
  const routeMode = () => S.areaKind === "route" || S.areaKind === "poly";   // כל אזור שאינו מעגל (נתיב או פוליגון): הנקודות ב-S.route.pts (בפוליגון: הפינות), S.route.cuts = קטעים שנמחקו בפוליגון, S.route.starts = מחיקות בכביש
  const polyMode = () => S.areaKind === "poly";
  const routeLim = () => C.routeLim(S.cfg);
  const polyLim = () => C.polyLim(S.cfg);
  const ptLimit = () => (polyMode() ? polyLim().maxPts : routeLim().maxPts);
  const ptMin = () => (polyMode() ? 3 : 2);
  const fmtPt = q => q[0].toFixed(6) + ", " + q[1].toFixed(6);
  const round6 = v => Math.round(v * 1e6) / 1e6;
  const widthVal = () => { const v = parseFloat($("halfWidth").value); return isFinite(v) ? v : NaN; };
  // האזור כפי שבטופס (העתק): ממנו נבנים inp.area, מפתח הסריקה ותצוגת הפס
  const readArea = () => (polyMode()
    ? { kind: "poly", pts: S.route.pts.map(q => [q[0], q[1]]), cuts: S.route.cuts.map(c => c.map(q => [q[0], q[1]])), halfWidth: parseFloat($("halfWidth").value) }
    : Object.assign({ kind: "route", pts: S.route.pts.map(q => [q[0], q[1]]), halfWidth: parseFloat($("halfWidth").value) }, S.route.starts.length ? { starts: S.route.starts.slice() } : {}));
  // מפתח "אותה בקשה" לתוספות הידניות: מעגל — הנקודה (כמו תמיד, נקודה אחרת = בקשה אחרת); נתיב — "route" קבוע: הוספה, גרירה, עריכה ומחיקה של קודקודים הן עריכה של אותו נתיב ואינן מוחקות תוספות ידניות בשקט.
  // התחלה מחדש מפורשת (״נקה נתיב״, מעבר בין מעגל לנתיב, טעינת בקשה אחרת) מאפסת: ״נקה נתיב״ מאפס את S.manualKey, מעבר סוג משנה את המפתח, וטעינת בסיס קובעת רשימה ומפתח משלה
  const areaKey = i => (i.area ? (i.area.kind === "poly" ? "poly" : "route") : i.lat + "," + i.lon);
  // routeMsg: הודעות הלחיצה והגרירה על המפה (#rtMsg, בפס שמעל המפה). routeLocal: הודעות ההדבקה ועריכת השורה (#rtLocal) — ממש מתחת לבקרים ולא במפה, שנמצאת הרבה מתחתיהם בעמוד. הודעה אחת בכל רגע: האחרונה מחליפה את הקודמת בשני המקומות
  const routeMsg = t => { const e = $("rtMsg"), l = $("rtLocal"); if (e) e.textContent = t || ""; if (l) l.textContent = ""; };
  const routeLocal = t => { const e = $("rtMsg"), l = $("rtLocal"); if (l) l.textContent = t || ""; if (e) e.textContent = ""; };
  // לחיצה כפולה (עכבר) או הקשה כפולה (מגע) על המפה: הלחיצה השנייה בתוך DBL_MS מהוספת הנקודה ובתוך DBL_PX פיקסלים ממנה מתעלמת (לא תלוי בזום; כלל המטר האחד נשאר בנוסף)
  const DBL_MS = 350, DBL_PX = 10;
  const isDupTap = (prev, t, x, y) => !!prev && t >= prev.t && t - prev.t < DBL_MS && Math.hypot(x - prev.x, y - prev.y) < DBL_PX;
  let lastRouteAdd = null;   // {t, x, y}: ההוספה האחרונה בלחיצה על המפה (זמן ופיקסל בקונטיינר)
  const coarsePointer = () => !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  const mkRtIcon = i => L.divIcon({ className: "rtPt", html: '<span dir="ltr">P' + (i + 1) + "</span>", iconSize: [28, 28], iconAnchor: [14, 14] });
  // שכבות הנתיב נוצרות פעם אחת (ונשארות באובייקט): ציר (קו לבן עם מסגרת כהה), פוליגון ירוק (הרוחב), פוליגון כתום (פי 2), ועיגול ירוק לנקודה בודדת. interactive:false — הלחיצה מגיעה למפה
  function routeLayers() {
    if (S.lf.route) return S.lf.route;
    const poly = (c, op) => L.polygon([], { color: c, weight: 3, fillColor: c, fillOpacity: op, interactive: false });
    return (S.lf.route = { casing: L.polyline([], { color: "#000", weight: 6, opacity: 0.5, interactive: false }), line: L.polyline([], { color: "#ffffff", weight: 3, opacity: 1, interactive: false }), outer: poly("#ff9500", 0.12), corr: poly("#22c55e", 0.22), dot: null, marks: [],
      gap: L.polyline([], { color: "#8b95ad", weight: 3, dashArray: "8 7", opacity: 1, interactive: false }), cuts: L.polygon([], { color: "#e5e7eb", weight: 2, dashArray: "6 5", fillColor: "#1f2937", fillOpacity: 0.7, interactive: false }), pend: L.polygon([], { color: "#f87171", weight: 3, dashArray: "6 5", fillColor: "#f87171", fillOpacity: 0.25, interactive: false }), pendDots: [] });
  }
  // live: גרירת קודקוד בעיצומה — הקו והפוליגונים מתעדכנים והסמנים נשארים (הסמן הנגרר הוא המקור). מעגלי הרוחב מוגבלים לטווח (חריגה מדווחת באימות, לא מצוירת ענקית). לא זורקת לעולם
  function drawRoute(live) {
    const m = S.lf.m;
    if (!m || typeof L === "undefined" || (!S.lf.route && !routeMode())) return;
    try {
      const R = routeLayers(), pts = S.route.pts, on = routeMode(), poly = polyMode(), W = widthVal(), ok2 = on && pts.length >= ptMin(), w = isFinite(W) && W > 0 ? Math.min(W, routeLim().maxW) : 0;
      const put = (l, yes) => { if (yes && !m.hasLayer(l)) l.addTo(m); else if (!yes && m.hasLayer(l)) m.removeLayer(l); };
      const multi = rings => (rings.length === 1 ? rings[0].slice(0, -1) : rings.map(r => [r.slice(0, -1)]));   // טבעת אחת: כמו תמיד; כמה חלקים (מחיקות בכביש): multi-polygon
      let g1 = null, g2 = null;
      if (ok2 && w) { const a = Object.assign(readArea(), { halfWidth: w }), r2 = C.corridorRings(a, 2); g1 = C.corridorRings(a, 1).map(r => r.ring).filter(r => r.length); g2 = r2.filter(r => r.i1 > r.i0).every(r => r.simple) ? r2.map(r => r.ring).filter(r => r.length) : null; }   // הפס הכתום (פי 2) מצויר רק כשהטבעת הכפולה פשוטה ומכילה את הקפסולה; אחרת מושמט, וה-#rtInfo מסביר (orangeCut)
      put(R.outer, !!(g2 && g2.length)); put(R.corr, !!(g1 && g1.length)); put(R.casing, ok2); put(R.line, ok2);
      if (g2 && g2.length) R.outer.setLatLngs(multi(g2));
      if (g1 && g1.length) R.corr.setLatLngs(multi(g1));
      if (ok2) {
        const st = poly ? [] : C.startsOf(S.route.starts, pts.length), parts = poly ? [pts.concat([pts[0]])] : C.routeParts(pts, st).map(x => x.pts);
        R.casing.setLatLngs(parts.length === 1 ? parts[0] : parts); R.line.setLatLngs(parts.length === 1 ? parts[0] : parts);
        R.gap.setLatLngs(st.map(j => [pts[j - 1], pts[j]])); put(R.gap, st.length > 0);
      } else put(R.gap, false);
      put(R.cuts, poly && S.route.cuts.length > 0); if (poly && S.route.cuts.length) R.cuts.setLatLngs(S.route.cuts.length === 1 ? S.route.cuts[0] : S.route.cuts.map(c => [c]));
      const pend = S.route.erase ? S.route.pend : [];
      if (poly) { put(R.pend, pend.length > 1); if (pend.length > 1) R.pend.setLatLngs(pend); } else put(R.pend, false);
      if (R.pendDots.length !== pend.length || !live) { R.pendDots.forEach(d => m.removeLayer(d)); R.pendDots = pend.map((q, i) => L.circleMarker(q, { radius: i === 0 && poly && pend.length >= 3 ? 10 : 6, color: i === 0 && poly && pend.length >= 3 ? "#ffffff" : "#f87171", fillColor: "#f87171", fillOpacity: 1, weight: 2, interactive: false }).addTo(m)); }
      const lone = on && !poly ? (pts.length === 1 ? pts[0] : (S.route.starts.length && C.startsOf(S.route.starts, pts.length).slice(-1)[0] === pts.length - 1 ? pts[pts.length - 1] : null)) : (on && pts.length === 1 ? pts[0] : null);   // נקודה בודדת (או תחילת קטע חדש שעדיין בלי שנייה): עיגול הרוחב סביבה
      if (lone && w) { if (!R.dot) R.dot = L.circle(lone, { radius: w, color: "#22c55e", weight: 3, fillColor: "#22c55e", fillOpacity: 0.22, interactive: false }); else R.dot.setLatLng(lone).setRadius(w); put(R.dot, true); } else if (R.dot) put(R.dot, false);
      if (live) return;
      const want = on ? pts : [];   // הסמנים: מספר שונה ← בונים מחדש את כולם (המספור משתנה); אחרת רק מיקום
      if (R.marks.length !== want.length) {
        R.marks.forEach(mk => m.removeLayer(mk));
        R.marks = want.map((q, i) => {
          const mk = L.marker(q, { draggable: true, keyboard: false, title: "P" + (i + 1), icon: mkRtIcon(i) }).addTo(m);
          mk.on("drag", () => { const p = mk.getLatLng(); S.route.pts[i] = [p.lat, p.lng]; drawRoute(true); });
          mk.on("dragend", () => { const p = mk.getLatLng().wrap(); movePoint(i, p.lat, p.lng); });
          mk.on("contextmenu", ev => { if (ev.originalEvent && ev.originalEvent.preventDefault) ev.originalEvent.preventDefault(); if (!coarsePointer()) removeRoutePoint(i); });   // לחיצה ימנית על קודקוד מוחקת אותו (לא לחיצה כפולה: לחיצה כפולה על המפה נוחתת על הסמן שזה עתה נוסף ומחקה אותו); במגע (לחיצה ארוכה לפני גרירה) לא מוחקים — שם × בשורה, ״מחק נקודה אחרונה״ ו״נקה נתיב״
          return mk;
        });
        if (S.running) syncRunLock();   // סמנים שנבנו באמצע הרצה — לא נגררים
      } else R.marks.forEach((mk, i) => mk.setLatLng(want[i]));
    } catch (e) { try { console.error("[route] drawRoute", e); } catch (e2) { /* ignore */ } }
  }
  // הרשימה נבנית מ-S.route.pts: מספר שורות זהה ← מעדכנים ערכים במקום (בלי להחליף DOM — קליק על × אחרי עריכה לא הולך לאיבוד); אחרת בונים מחדש
  function renderRouteList() {
    const box = $("routeList"); if (!box) return;
    const pts = S.route.pts, rows = [...box.querySelectorAll("[data-rt]")];
    if (rows.length === pts.length) { rows.forEach((r, i) => { const f = r.querySelector("input"); if (f !== document.activeElement) { f.value = fmtPt(pts[i]); f.classList.remove("bad"); } }); return; }
    box.innerHTML = pts.map((q, i) => '<div class="prow rtRow" data-rt="' + i + '"><span class="rtN" dir="ltr">P' + (i + 1) + '</span><input type="text" dir="ltr" inputmode="decimal" data-f="rtpt" value="' + esc(fmtPt(q)) + '" aria-label="' + esc("נקודה P" + (i + 1) + " בנתיב — קו רוחב, קו אורך") + '" autocomplete="off">' +
      '<button type="button" class="xbtn" data-rtrm="' + i + '" title="הסר נקודה" aria-label="' + esc("הסר את P" + (i + 1) + " מהנתיב") + '">×</button></div>').join("");
    if (S.running) syncRunLock();
  }
  // שורת המידע: מספר הנקודות, האורך והרוחב; ואם הנתיב אינו תקין (אותו אימות כמו בהרצה) — הסיבה הראשונה
  function routeInfoLine() {
    const e = $("rtInfo"); if (!e) return;
    const pts = S.route.pts, lim = routeLim(), W = widthVal(), poly = polyMode();
    if (!pts.length) { e.textContent = poly ? "עדיין לא סומנו פינות — לחצו על המפה סביב השטח (3 עד " + polyLim().maxPts + " פינות)." : "עדיין לא סומנו נקודות — לחצו על המפה לאורך הכביש (2 עד " + lim.maxPts + " נקודות)."; e.classList.remove("warnTxt"); return; }
    let t;
    if (poly) {
      t = pts.length + (pts.length === 1 ? " פינה" : " פינות") + " מתוך " + polyLim().maxPts;
      if (pts.length > 2) { const pi = C.polyInfo(pts, S.route.cuts); t += " · שטח " + (pi.areaM2 / 1e6).toFixed(2) + " קמ״ר" + (S.route.cuts.length ? " (נסגר " + (pi.flownM2 / 1e6).toFixed(2) + " קמ״ר, " + (S.route.cuts.length === 1 ? "נמחק קטע אחד)" : "נמחקו " + S.route.cuts.length + " קטעים)") : ""); }
      if (isFinite(W)) t += " · מרווח " + C.fmtInt(W) + " מ׳ מסביב";
    } else {
      t = pts.length + (pts.length === 1 ? " נקודה" : " נקודות") + " מתוך " + lim.maxPts;
      if (pts.length > 1) { const ri = C.routeInfo(pts, S.route.starts); t += " · אורך " + (ri.lengthM / 1000).toFixed(2) + " ק״מ" + (S.route.starts.length ? " (טסים " + (ri.lengthM / 1000).toFixed(2) + " מתוך " + (ri.spanM / 1000).toFixed(2) + " ק״מ; " + (S.route.starts.length === 1 ? "קטע אחד ללא טיסה)" : S.route.starts.length + " קטעים ללא טיסה)") : ""); }
      if (isFinite(W)) t += " · רוחב כולל " + C.fmtInt(2 * W) + " מ׳ (" + C.fmtInt(W) + " מ׳ מכל צד)";
    }
    const a = readArea(), errs = pts.length >= ptMin() ? locateRouteErrs(C.validateArea({ area: a }, S.cfg), a) : [], cut = orangeCut(pts, W);
    const thin = routeDev != null && isFinite(W) && routeDev > RF_FRAC() * W;   // הרוחב הוקטן אחרי טעינת קובץ: המסלול שבקובץ עלול לחרוג מהאזור
    e.textContent = t + (errs.length ? " — " + errs[0].msg : "") + (thin ? " · הסטייה מהקו שבקובץ (עד " + Math.max(1, Math.round(routeDev)) + " מ׳) גדולה מחמישית מהרוחב — הגדילו את הרוחב או טענו את הקובץ מחדש" : "") + (cut ? " · הפס הכתום (עד פי 2) אינו מצויר בצורת נתיב זו — המרחקים והרשימות אינם מושפעים" : ""); e.classList.toggle("warnTxt", errs.length > 0 || cut || thin);
  }
  // הפס הכתום (טבעת הרוחב הכפול) מושמט מהמפה כשהיא אינה פשוטה / אינה מכילה את הקפסולה (C.corridorRing(...).simple === false): פינות פנימיות חולפות על פני קטעים קצרים ביחס לפי 2 מהרוחב
  const orangeCut = (pts, W) => { try { return pts.length >= ptMin() && isFinite(W) && W > 0 && !C.corridorRings(Object.assign(readArea(), { pts, halfWidth: Math.min(W, routeLim().maxW) }), 2).filter(r => r.i1 > r.i0).every(r => r.simple); } catch (e) { return false; } };
  // איתור הנקודה הפגומה לשגיאת אימות נתיב (C.validateRoute אינו מציין נקודה): אותו סדר בדיקות כמו שם. מחזיר {rows: אינדקסים מ-0, txt} או null (שגיאה כללית — מספר נקודות, אורך, רוחב — או נתיב תקין)
  function routeWhere(a) {
    const pts = Array.isArray(a.pts) ? a.pts : [], lim = routeLim(), P = i => "P" + (i + 1), n = pts.length;
    if (n < 2 || n > lim.maxPts) return null;
    const pick = (f, one, many) => { const r = pts.map((q, i) => i).filter(i => f(pts[i], i)); return r.length ? { rows: r, txt: (r.length === 1 ? one : many) + r.map(P).join(", ") } : null; };
    const w = pick(q => !Array.isArray(q) || !isFinite(q[0]) || !isFinite(q[1]), "נקודה ", "נקודות ") || pick(q => !(q[0] >= 29 && q[0] <= 34 && q[1] >= 34 && q[1] <= 36.5), "נקודה ", "נקודות ");
    if (w) return w;
    const info = C.routeInfo(pts), k = info.segs.findIndex(l => l < 1);
    if (k >= 0) return { rows: [k, k + 1], txt: "בין " + P(k) + " ל-" + P(k + 1) };
    const Q = new C.Proj(pts[0][0], pts[0][1]), xy = pts.map(q => Q.xy(q[0], q[1]));
    for (let i = 1; i < n - 1; i++) {   // פנייה של כמעט 180° (C.routeReverses, מעל 170°)
      const ax = xy[i][0] - xy[i - 1][0], ay = xy[i][1] - xy[i - 1][1], bx = xy[i + 1][0] - xy[i][0], by = xy[i + 1][1] - xy[i][1], la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      if (la > 0 && lb > 0 && (ax * bx + ay * by) / (la * lb) < -0.9848) return { rows: [i], txt: "הפנייה ב-" + P(i) };
    }
    if (info.lengthM > lim.maxLen || !(a.halfWidth >= lim.minW && a.halfWidth <= lim.maxW)) return null;
    for (let j = 0; j < n - 1; j++) {   // הטבעת חותכת את עצמה: מחפשים את החלון הקצר הראשון (קטע ושכניו) שהטבעת שלו אינה פשוטה
      const sub = pts.slice(Math.max(0, j - 1), Math.min(n, j + 3));
      if (sub.length > 1 && !C.corridorRing({ kind: "route", pts: sub, halfWidth: a.halfWidth }, 1).simple) return { rows: [j, j + 1], txt: "בקרבת הקטע בין " + P(j) + " ל-" + P(j + 1) };
    }
    return null;
  }
  // מוסיף לשגיאת הנתיב הראשונה את מספר הנקודה (P) ואת השורות לסימון (rows); עורך את errs במקום ומחזיר אותו. שגיאה בלי איתור (כללית) נשארת כמות שהיא
  function locateRouteErrs(errs, a) {
    const i = errs.findIndex(e => e.field === "route"); if (i < 0 || a.kind === "poly") return errs;   // פוליגון: ההודעה כללית (בלי איתור נקודה)
    let w = null; try { w = routeWhere(a); } catch (e) { w = null; }
    if (w) errs[i] = Object.assign({}, errs[i], { msg: errs[i].msg + " (" + w.txt + ")", rows: w.rows });
    return errs;
  }
  // בזמן הרצה (S.running) סוג האזור ועריכת הנתיב נעולים: מעבר סוג או שינוי נקודות באמצע הרצה היו מזרימים אזור אחר לניתוח (ראו run)
  const RUN_LOCK = ["akCircle", "akRoute", "akPoly", "halfWidth", "rtUndo", "rtClear", "rtApply", "rtText", "rtFileBtn", "erBtn", "erUndo", "npBtn", "npCancel"];
  function syncRunLock() {
    const on = !!S.running;
    RUN_LOCK.forEach(id => { const e = $(id); if (e) e.disabled = on; });
    document.querySelectorAll("#routeList input,#routeList button").forEach(e => { e.disabled = on; });
    const R = S.lf.route; if (R) R.marks.forEach(mk => { try { if (mk.dragging) { if (on) mk.dragging.disable(); else mk.dragging.enable(); } } catch (e) { /* תצוגה בלבד */ } });
  }
  const routeBusy = () => { if (!S.running) return false; routeMsg("הבדיקות רצות — אפשר לערוך את הנתיב בסיומן."); return true; };
  function fitRoute() { const m = S.lf.m; if (m && S.route.pts.length && typeof L !== "undefined") { try { m.fitBounds(L.latLngBounds(S.route.pts), { padding: [30, 30], maxZoom: 17 }); } catch (e) { /* תצוגה בלבד */ } } }
  function routeChanged(fit) {
    routeDev = loadingFile ? pendingDev : null;   // הסטייה מקובץ נשמרת רק לטעינה עצמה; כל עריכה אחרת של הנקודות מבטלת אותה
    closeCard();
    drawRoute(); renderRouteList(); routeInfoLine(); syncEraseUi();
    if (fit) fitRoute();
    onScanInputChange(); scheduleLayerUpdate();
  }
  // tap: האירוע של הלחיצה על המפה (Leaflet; containerPoint) — רק לחיצה של משתמש עוברת את שומר הלחיצה הכפולה; קריאה תוכנתית (בדיקות, טעינה) ללא tap אינה מושפעת
  function addRoutePoint(lat, lon, tap) {
    if (routeBusy()) return false;
    if (S.route.erase) return eraseClick(lat, lon, tap);   // מצב ״מחק קטע״: הלחיצה מסמנת את הקטע למחיקה ואינה מוסיפה נקודה
    const lim = routeLim(), pts = S.route.pts, q = [round6(lat), round6(lon)], tp = tap && tap.containerPoint ? { t: Date.now(), x: tap.containerPoint.x, y: tap.containerPoint.y } : null;
    if (pts.length >= ptLimit()) { routeMsg(polyMode() ? "הפוליגון מוגבל ל-" + ptLimit() + " פינות — מחקו פינה כדי להוסיף." : "הנתיב מוגבל ל-" + lim.maxPts + " נקודות — מחקו נקודה כדי להוסיף."); return false; }
    if (tp && isDupTap(lastRouteAdd, tp.t, tp.x, tp.y)) return false;   // החצי השני של לחיצה כפולה / הקשה כפולה: בשקט (הנקודה כבר נוספה בלחיצה הראשונה)
    if (pts.length && C.routeInfo([pts[pts.length - 1], q]).lengthM < 1) { routeMsg("הנקודה קרובה פחות ממטר לנקודה הקודמת — לא נוספה."); return false; }   // לחיצה כפולה לא מוסיפה שתי נקודות
    const brk = S.route.newPart && !polyMode() && !C.routeBreakError(pts, S.route.starts, lim.maxPts);   // ״קטע חדש״: הנקודה הזו פותחת מקטע חדש — בין הנקודה הקודמת אליה אין טיסה ואין סגירה (מצוייר כקו מקווקו)
    if (brk) S.route.starts.push(pts.length);
    S.route.newPart = false;
    pts.push(q); if (tp) lastRouteAdd = tp; routeMsg(brk ? "קטע חדש התחיל — סמנו בו עוד נקודה אחת לפחות." : ""); routeChanged(); return true;
  }
  // fit: עריכה מהרשימה — המפה מתקרבת לנתיב כשהנקודה שנערכה מחוץ לתצוגה או כשהתצוגה רחוקה בהרבה מהנתיב (למשל אחרי תיקון טעות הקלדה שהרחיקה את המפה); גרירה על המפה אינה מקרבת
  function movePoint(i, lat, lon, fit) {
    if (!S.route.pts[i] || routeBusy()) return;
    S.route.pts[i] = [round6(lat), round6(lon)]; routeMsg(""); routeChanged(!!fit && needFit(S.route.pts[i]));
  }
  function needFit(q) {
    const m = S.lf.m; if (!m || typeof L === "undefined") return false;
    try {
      const vb = m.getBounds(), rb = L.latLngBounds(S.route.pts);
      return !vb.contains(q) || ((vb.getNorth() - vb.getSouth()) > 8 * (rb.getNorth() - rb.getSouth()) && (vb.getEast() - vb.getWest()) > 8 * (rb.getEast() - rb.getWest()));
    } catch (e) { return false; }
  }
  function removeRoutePoint(i) {
    if (!S.route.pts[i] || routeBusy()) return;
    S.route.starts = polyMode() ? [] : C.startsAfterRemove(S.route.starts, S.route.pts.length, i);   // הניתוקים שבנתיב נשארים (האינדקסים מוזזים בהתאם); רק ניתוק שלא נשארה לו נקודה נושר
    S.route.pts.splice(i, 1); S.route.undo = []; cancelErase();   // ״בטל מחיקה אחרונה״ מתאפס: ההיסטוריה שלו שייכת למספור הנקודות הקודם
    routeMsg(""); routeChanged();
  }
  const undoRoutePoint = () => { if (S.route.pts.length) removeRoutePoint(S.route.pts.length - 1); };
  // ״נקה נתיב״ = התחלה מחדש: התוספות הידניות של הבקשה הקודמת יימחקו בהרצה הבאה (מפתח התוספות מתאפס; עריכת קודקודים בלבד אינה מוחקת אותן)
  function clearRoute() { if ((!S.route.pts.length && !S.route.cuts.length) || routeBusy()) return; S.route.pts = []; S.route.cuts = []; S.route.starts = []; S.route.undo = []; cancelErase(); S.manualKey = ""; routeMsg(""); routeChanged(); }
  // נתיב שלם (טעינת בסיס, הדבקה): pts מעוגלים ל-6 ספרות; hw — הרוחב (null = כפי שהוא); fit — קירוב המפה לנתיב
  function setRoute(pts, hw, fit, extra) {
    S.route.pts = C.roundPts(pts); S.route.undo = []; cancelErase();
    S.route.starts = !polyMode() && extra && Array.isArray(extra.starts) ? extra.starts.slice() : [];   // מחיקות בכביש / קטעים שנמחקו בפוליגון: רק כשנטענת בקשה שמורה (extra = area); הדבקה וקובץ מחליפים הכול
    S.route.cuts = polyMode() && extra && Array.isArray(extra.cuts) ? extra.cuts.map(c => C.roundPts(c)) : [];
    if (hw != null) $("halfWidth").value = hw;
    routeMsg(""); routeChanged(!!fit);
  }
  // מוחק את נקודות הנתיב בלי לשנות את הסוג ובלי לסמן ״ישן״ (טעינת בסיס של מעגל; איפוס)
  function dropRoute() { S.route.pts = []; S.route.cuts = []; S.route.starts = []; S.route.undo = []; cancelErase(); routeDev = null; if ($("rtText")) $("rtText").value = ""; routeMsg(""); drawRoute(); renderRouteList(); routeInfoLine(); }
  function editRoutePoint(i, el) {
    if (routeBusy()) return;
    const c = C.parseCoordInput(el.value);
    if (!c) { el.classList.add("bad"); routeLocal("P" + (i + 1) + ": הנ״צ אינו חוקי — הקלידו ״קו רוחב, קו אורך״ (למשל 32.099128, 34.816617)."); return; }
    el.classList.remove("bad"); movePoint(i, c.lat, c.lon, true);
  }
  // הדבקת רשימה: הכול או כלום — שורה לא תקינה או חריגה מהתקרה ← לא נטען דבר (ללא חיתוך שקט); תקין ← מחליף את הנתיב ומקרב אליו. ההודעות ליד הבקרים (#rtLocal)
  function applyRouteText() {
    if (routeBusy()) return;
    const t = $("rtText").value, lim = routeLim();
    $("rtText").classList.remove("bad");
    if (!t.trim()) { routeLocal("הדביקו נקודות — נקודה בכל שורה, ״קו רוחב, קו אורך״."); return; }
    const r = C.parseCoordList(t);
    if (r.bad.length) { routeLocal((r.bad.length === 1 ? "שורה " : "שורות ") + r.bad.join(", ") + " אינה נ״צ תקין — לא נטען דבר. הפורמט: ״קו רוחב, קו אורך״ בכל שורה."); return; }
    if (r.pts.length > ptLimit()) { routeLocal("הודבקו " + r.pts.length + " נקודות — " + (polyMode() ? "הפוליגון" : "הנתיב") + " מוגבל ל-" + ptLimit() + ". לא נטען דבר."); return; }
    if (r.pts.length < ptMin()) { routeLocal("יש להדביק לפחות " + (polyMode() ? "שלוש פינות." : "שתי נקודות.")); return; }
    setRoute(r.pts, null, true); $("rtText").value = ""; routeLocal("נטענו " + r.pts.length + " נקודות.");
  }
  // טעינת מסלול מקובץ KML / GPX (js/routefile.js — טהור): הכול או כלום; קו מפורט מפושט למספר הנקודות המותר והסטייה מהקו שבקובץ נמדדת (נדחה כשהיא מעל חמישית מהרוחב). הקובץ נקרא כטקסט בלבד. ההודעות ב-#rtLocal
  let routeShapeKind = "";   // route|poly: הסוג שלפיו סומנו הנקודות שבזיכרון — מעבר בין נתיב לפוליגון מוחק אותן (נקודות של קו אינן פינות של שטח, ולהפך); מעגל ↔ אזור — הנקודות נשמרות
  let routeDev = null, pendingDev = null, loadingFile = false;   // routeDev: הסטייה (מ׳) של הנתיב הנוכחי מהקובץ שנטען (null = הנתיב נערך או הוקלד ידנית)
  const RF_FRAC = () => (window.ReqRouteFile ? window.ReqRouteFile.DEV_FRACTION : 0.2);
  const readFileText = f => (f.text ? f.text() : new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsText(f); }));
  async function applyRouteFile(file) {
    if (!file || routeBusy()) return;
    const RF = window.ReqRouteFile, lim = routeLim();
    if (polyMode()) { routeLocal("טעינת קובץ מיועדת לנתיב — עברו לסוג ״נתיב״."); return; }
    if (!RF) { routeLocal("טעינת קובץ אינה זמינה כרגע — רעננו את הדף."); return; }
    if (file.size > RF.MAX_BYTES) { routeLocal("לא נטען דבר: " + RF.STR.tooBig); return; }
    let text; try { text = await readFileText(file); } catch (e) { routeLocal("לא נטען דבר: " + RF.STR.notText); return; }
    if (S.running) { routeBusy(); return; }   // ההרצה התחילה בזמן הקריאה
    const W = widthVal(), r = RF.load(text, { maxPts: lim.maxPts, maxLen: lim.maxLen, minW: lim.minW, maxW: lim.maxW, halfWidth: W });
    if (!r.ok) { routeLocal("לא נטען דבר: " + r.error); return; }
    pendingDev = r.devM; loadingFile = true;
    try { setRoute(r.pts, null, true); } finally { loadingFile = false; pendingDev = null; }
    const nm = String(file.name || "").replace(/[\x00-\x1f<>]/g, "").slice(0, 60);
    routeLocal("נטען המסלול מהקובץ" + (nm ? " ״" + nm + "״" : "") + ": " + r.pts.length + " נקודות" + (r.original > r.pts.length ? " (מתוך " + C.fmtInt(r.original) + " בקובץ)" : "") + ", אורך " + (r.lengthM / 1000).toFixed(2) + " ק״מ" + (r.simplified ? ", סטייה מרבית מהקו שבקובץ " + Math.max(1, Math.round(r.devM)) + " מ׳" : "") + "." +
      (r.lines > 1 ? " בקובץ היו " + r.lines + " קווים — נטען הארוך ביותר." : "") + " הרוחב: " + C.fmtInt(W) + " מ׳ מכל צד — בדקו שהוא מתאים.");
  }
  // בהרצה על נתיב: טקסט שהוקלד בשורת נקודה ואינו נ״צ חוקי (השורה נשארת עם הטקסט והנתיב נשאר עם הנקודה הקודמת), או נקודות שהודבקו ולא נטענו — חוסמים את ההרצה (כמו נ״צ לא חוקי במעגל), אחרת הבדיקות היו רצות על נתיב שונה ממה שמוצג
  function routePendingErr() {
    const rows = [...document.querySelectorAll("#routeList [data-rt]")].map((r, i) => (r.querySelector("input") && !C.parseCoordInput(r.querySelector("input").value) ? i : -1)).filter(i => i >= 0), paste = !!($("rtText") && $("rtText").value.trim());
    if (!rows.length && !paste) return null;
    const parts = [];
    if (rows.length) parts.push((rows.length === 1 ? "בנקודה " : "בנקודות ") + rows.map(i => "P" + (i + 1)).join(", ") + " הוקלד נ״צ שאינו חוקי — תקנו אותו (אחרת הבדיקות היו רצות על הנקודה הקודמת)");
    if (paste) parts.push("הדבקתם נקודות ולא טענתם אותן — לחצו ״טען את הנקודות שהודבקו״ או מחקו את הטקסט מהתיבה (אחרת הבדיקות רצות על הנקודות שבמפה)");
    return { field: "route", msg: parts.join(" · "), rows, paste };
  }
  // quiet: בלי סימון הניתוח כ״ישן״ ובלי עדכון הפס (אתחול, איפוס, טעינת בסיס — המתקשר אחראי)
  function setAreaKind(k, quiet) {
    const route = k === "route", poly = k === "poly", area = route || poly, m = S.lf.m;
    S.areaKind = poly ? "poly" : route ? "route" : "circle"; cancelErase();
    if (area) {
      let dropped = false;
      if (routeShapeKind && routeShapeKind !== k && (S.route.pts.length || S.route.cuts.length)) { S.route.pts = []; S.route.cuts = []; S.route.starts = []; S.route.undo = []; routeDev = null; dropped = true; }
      routeShapeKind = k;
      if (dropped && !quiet) routeMsg("עברתם בין נתיב לפוליגון — הנקודות הקודמות נמחקו, סמנו מחדש.");
    }
    if ($("akRoute")) { $("akRoute").checked = route; $("akCircle").checked = !area; if ($("akPoly")) $("akPoly").checked = poly; }
    ["coordBox", "radiusBox"].forEach(id => { $(id).hidden = area; });
    ["hwBox", "routeBox", "routeBar"].forEach(id => { $(id).hidden = !area; });
    $("mapTitle").textContent = poly ? "1 · מפה — לחצו כדי לסמן את פינות הפוליגון (עד " + polyLim().maxPts + ")" : route ? "1 · מפה — לחצו כדי להוסיף נקודות לנתיב (עד " + routeLim().maxPts + ")" : "1 · מפה — לחצו כדי לסמן את מרכז הסגירה";
    $("lgGreen").textContent = poly ? "מרווח הסגירה מסביב לפוליגון" : route ? "רוחב הנתיב מכל צד" : "רדיוס הסגירה"; $("lgOrange").textContent = poly ? "עד פי 2 מהמרווח" : route ? "עד פי 2 מהרוחב" : "עד פי 2 מהרדיוס";
    if ($("visitSec")) $("visitSec").textContent = poly ? '"הפוליגון"' : route ? '"הנתיב"' : '"הנקודה"';   // רמז הערות המבקש: שם הסעיף הראשון בדף הבדיקות
    if ($("hwLabel")) { $("hwLabel").textContent = poly ? "מרווח סביב הפוליגון (מטר)" : "מרחק מהקו לכל צד (מטר)"; $("hwHint").textContent = poly ? "ירוק = הפוליגון ועוד מרווח זה מסביבו · כתום = אותו מרווח שוב (עד פי 2) · אדום = אזורי איסור (א-17)" : "ירוק = עד מרחק זה משני צדי הקו · כתום = אותו מרחק שוב (עד פי 2) · אדום = אזורי איסור (א-17)"; }
    if ($("rtTitle")) { $("rtTitle").textContent = poly ? "פינות הפוליגון" : "נקודות הנתיב"; $("rtHint").textContent = poly ? "לפי הסדר, סביב השטח — לחיצה על המפה מוסיפה פינה; אפשר לגרור פינה, ולערוך כאן כל שורה (קו רוחב, קו אורך). לא טסים בחלק מהשטח? ״מחק קטע״." : "לפי הסדר, לאורך הכביש — לחיצה על המפה מוסיפה נקודה; אפשר לגרור נקודה, ולערוך כאן כל שורה (קו רוחב, קו אורך). לא טסים בקטע מהכביש? ״מחק קטע״."; }
    if ($("rtFileBtn")) $("rtFileBtn").hidden = poly;
    if (m) {
      m.getContainer().classList.toggle("routeMode", area);
      try { if (typeof m.invalidateSize === "function") m.invalidateSize({ animate: false }); } catch (e) { /* תצוגה בלבד */ }   // לוח הכלים נפתח / נסגר ליד המפה — רוחבה משתנה
      if (area) m.doubleClickZoom.disable(); else m.doubleClickZoom.enable();   // לחיצה כפולה לא תקרב ולא תוסיף שתי נקודות
      [S.lf.orange, S.lf.green, S.lf.marker].forEach(l => { if (!l) return; if (area) { if (m.hasLayer(l)) m.removeLayer(l); } else if (!m.hasLayer(l)) l.addTo(m); });
      if (!area) drawCircles();
    }
    drawRoute(); renderRouteList(); routeInfoLine(); syncEraseUi();
    if (!quiet) { closeCard(); onScanInputChange(); scheduleLayerUpdate(); }
  }
  /* ---------- ״מחק קטע״: מוחקים חלק מהאזור שכבר סומן — לא טסים בו ולכן אינו נסגר ואינו נבדק (הפריטים שבקרבתו נמדדים ממה שנשאר, כמו כל דבר סמוך) ----------
     נתיב: לוחצים על הכביש תחילת קטע ואז סופו (שתי לחיצות; C.routeCut מצמיד אותן לקו ומשאיר "דילוג" בין שתי הנקודות). פוליגון: לוחצים 3 עד 5 פינות של הקטע בתוך הפוליגון ואז ״סיים מחיקת קטע״ (S.route.cuts).
     ״בטל מחיקה אחרונה״ מחזיר את המצב שלפניה (S.route.undo — עותקים של הנקודות, המחיקות והקטעים). הכול בזיכרון. */
  const eraseSnap = () => ({ pts: S.route.pts.map(q => q.slice()), starts: S.route.starts.slice(), cuts: S.route.cuts.map(c => c.map(q => q.slice())) });
  function cancelErase() { S.route.erase = false; S.route.pend = []; S.route.eraseA = null; S.route.newPart = false; }   // גם ״קטע חדש״ שממתין ללחיצה מתבטל: כל איפוס / עריכה / מחיקה מבטלים אותו
  // לוח הוראות על המפה (בזמן מחיקה): מה לעשות עכשיו + ״סיום״ ו״ביטול״ — בעין, ליד מה שלוחצים עליו (הכפתור שמעל המפה יכול להיות מחוץ למסך)
  function erasePanel() {
    const m = S.lf.m; if (!m || typeof L === "undefined") return null;
    if (S.lf.erCtl) return S.lf.erCtl;
    const C0 = L.Control.extend({
      options: { position: "topright" },
      onAdd() {
        const d = L.DomUtil.create("div", "erPanel nonprint"); d.dir = "rtl";
        d.innerHTML = '<div class="erTitle">✂ מחיקת קטע — לא טסים בו</div><div class="erStep" id="erStep" role="status" aria-live="polite"></div><div class="erBtns"><button type="button" id="erDone">✔ סיום</button><button type="button" id="erCancel">ביטול</button></div>';
        L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d);
        d.querySelector("#erDone").onclick = () => { if (!routeBusy()) finishCut(); };
        d.querySelector("#erCancel").onclick = () => { if (routeBusy()) return; cancelErase(); routeMsg(""); drawRoute(); routeInfoLine(); syncEraseUi(); };
        return d;
      }
    });
    return (S.lf.erCtl = new C0());
  }
  function eraseStepText() {
    const n = S.route.pend.length;
    if (polyMode()) return n === 0 ? "לחצו על המפה, בתוך הפוליגון, בפינות של הקטע שלא טסים בו (3 עד " + polyLim().maxCutPts + " פינות)." : n < 3 ? "יש " + n + (n === 1 ? " פינה" : " פינות") + " — לחצו עוד " + (3 - n) + " לפחות." : "יש " + n + " פינות. אפשר ללחוץ עוד פינה, ואז ״סיום״ (או על הנקודה הראשונה, המסומנת בלבן).";
    return S.route.eraseA ? "עכשיו לחצו על הכביש בסוף הקטע שלא טסים בו." : "לחצו על הכביש בתחילת הקטע שלא טסים בו.";
  }
  /* ---------- ״⤴ קטע חדש״: ממשיכים לסמן נתיב בלי חיבור לקטע הקודם (ניתוק בין שני חלקי כביש) ----------
     הלחיצה על הכפתור רק מכינה (S.route.newPart); הנקודה הבאה על המפה פותחת מקטע חדש ואינה מתחברת לקודמת (addRoutePoint מוסיף את אינדקסה ל-S.route.starts — אותו ייצוג כמו ״מחק קטע״). מותר רק כשבקטע האחרון שתי נקודות לפחות (C.routeBreakError). */
  const setShown = (el, on) => { if (!el) return; const w = el.closest ? el.closest(".hw") : null; el.hidden = !on; if (w) w.hidden = !on; };
  function syncNewPartUi() {
    const kind = S.areaKind === "route", on = kind && !!S.route.newPart, b = $("npBtn"), bar = $("npBar");
    setShown(b, kind);
    if (b) { b.textContent = on ? "✕ ביטול קטע חדש" : "⤴ קטע חדש"; b.classList.toggle("on", on); }
    if (bar) bar.hidden = !on;
  }
  function toggleNewPart() {
    if (routeBusy() || S.areaKind !== "route") return;
    if (S.route.newPart) { S.route.newPart = false; routeMsg(""); syncEraseUi(); return; }
    const err = C.routeBreakError(S.route.pts, S.route.starts, routeLim().maxPts);
    if (err) { routeMsg(err); return; }
    cancelErase(); S.route.newPart = true; drawRoute();
    routeMsg("קטע חדש: לחצו על המפה במקום שבו הקטע הבא מתחיל — הוא לא יתחבר לקטע הקודם.");
    syncEraseUi();
  }
  function syncEraseUi() {
    syncNewPartUi();
    const b = $("erBtn"), u = $("erUndo"); if (!b || !u) return;
    const poly = polyMode(), n = S.route.pend.length, on = !!S.route.erase && !S.running;
    b.textContent = !S.route.erase ? "✂ מחק קטע" : poly ? (n >= 3 ? "✔ סיים מחיקת קטע (" + n + " פינות)" : "ביטול מחיקה") : "ביטול מחיקה";
    b.classList.toggle("on", !!S.route.erase); u.disabled = !S.route.undo.length || !!S.running; if (S.running) b.disabled = true;
    const hint = $("erHint"); if (hint) { const have = routeMode() && S.route.pts.length >= ptMin() && !S.route.erase; hint.hidden = !have; if (have) hint.textContent = poly ? "לא טסים בחלק מהשטח? לחצו ״✂ מחק קטע״ וסמנו אותו על המפה." : "לא טסים בחלק מהכביש? לחצו ״✂ מחק קטע״ ואז על הכביש — בתחילת הקטע ובסופו."; }
    const ctl = erasePanel(), m = S.lf.m;
    if (ctl && m) {
      if (on && routeMode()) {
        if (!ctl._map) ctl.addTo(m);
        const st = ctl.getContainer().querySelector("#erStep"), dn = ctl.getContainer().querySelector("#erDone"); st.textContent = eraseStepText(); dn.hidden = !poly; dn.disabled = n < 3;
      } else if (ctl._map) ctl.remove();
    }
  }
  function toggleErase() {
    if (routeBusy() || !routeMode()) return;
    const poly = polyMode();
    if (!S.route.erase) {
      if (S.route.pts.length < ptMin()) { routeMsg(poly ? "קודם סמנו את הפוליגון (3 פינות לפחות), ואז את הקטע שלא טסים בו." : "קודם סמנו את הכביש (2 נקודות לפחות), ואז את הקטע שלא טסים בו."); return; }
      S.route.erase = true; S.route.pend = []; S.route.eraseA = null; S.route.newPart = false;
      routeMsg(poly ? "מצב מחיקה: לחצו על המפה 3 עד " + polyLim().maxCutPts + " פינות של הקטע שבתוך הפוליגון, ואז ״סיים מחיקת קטע״." : "מצב מחיקה: לחצו על הכביש בתחילת הקטע שלא טסים בו, ואז בסופו.");
    } else if (poly && S.route.pend.length >= 3) { finishCut(); return; }
    else { cancelErase(); routeMsg(""); }
    drawRoute(); routeInfoLine(); syncEraseUi(); if (!S.route.erase) routeChanged();
  }
  // סיום מחיקת קטע בפוליגון: האימות המלא (בתוך הפוליגון, בלי חפיפה, בלי חיתוך עצמי) לפני שהקטע נרשם
  function finishCut() {
    if (!polyMode() || !S.route.erase || S.route.pend.length < 3) return;
    const cand = S.route.cuts.concat([S.route.pend.map(q => q.slice())]), a = Object.assign(readArea(), { cuts: cand }), errs = C.validatePoly({ area: a }, S.cfg).filter(e => e.field === "route");
    if (errs.length) { cancelErase(); routeMsg("לא נמחק: " + errs[0].msg); }
    else { S.route.undo.push(eraseSnap()); S.route.cuts = cand; cancelErase(); routeMsg("הקטע נמחק — לא נסגר ולא נבדק."); }
    drawRoute(); routeInfoLine(); syncEraseUi(); routeChanged();
  }
  // טווח הלחיצה ליד הקו (״מחק קטע״ בכביש): לפחות 150 מ׳ או הרוחב; ובמפה מרוחקת — כ-30 פיקסלים (עד 800 מ׳), כדי שלא יידרש דיוק של פיקסלים בזום נמוך
  function eraseTol(q, W) {
    let t = Math.max(150, isFinite(W) ? W : 0);
    try { const m = S.lf.m; if (m && typeof m.getZoom === "function") { const mpp = 156543.03392 * Math.cos(q[0] * Math.PI / 180) / Math.pow(2, m.getZoom()); if (isFinite(mpp) && mpp > 0) t = Math.max(t, Math.min(800, 30 * mpp)); } } catch (e) { /* בלי מפה: הטווח הרגיל */ }
    return t;
  }
  function eraseClick(lat, lon, tap) {
    const q = [round6(lat), round6(lon)], tp = tap && tap.containerPoint ? { t: Date.now(), x: tap.containerPoint.x, y: tap.containerPoint.y } : null;
    if (tp && isDupTap(lastRouteAdd, tp.t, tp.x, tp.y)) return false;
    if (tp) lastRouteAdd = tp;
    if (polyMode()) {
      if (S.route.pend.length >= 3 && S.lf.m) {   // לחיצה על הנקודה הראשונה (הלבנה) סוגרת את הקטע, כמו בכלי שרטוט
        try { const a = S.lf.m.latLngToContainerPoint(S.route.pend[0]), b = S.lf.m.latLngToContainerPoint(q); if (Math.hypot(a.x - b.x, a.y - b.y) <= 16) { finishCut(); return true; } } catch (e) { /* ממשיכים כפינה רגילה */ }
      }
      if (S.route.pend.length >= polyLim().maxCutPts) { routeMsg("קטע שנמחק מוגבל ל-" + polyLim().maxCutPts + " פינות — לחצו ״סיים מחיקת קטע״."); return false; }
      S.route.pend.push(q); routeMsg(S.route.pend.length < 3 ? "עוד " + (3 - S.route.pend.length) + " פינות לפחות, ואז ״סיים מחיקת קטע״." : "אפשר ללחוץ עוד פינה, או ״סיים מחיקת קטע״.");
      drawRoute(); syncEraseUi(); return true;
    }
    if (!S.route.eraseA) { S.route.eraseA = q; S.route.pend = [q]; routeMsg("עכשיו לחצו על הכביש בסוף הקטע שלא טסים בו."); drawRoute(); syncEraseUi(); return true; }
    const W = widthVal(), r = C.routeCut(S.route.pts, S.route.starts, S.route.eraseA, q, routeLim().maxPts, eraseTol(q, W));
    cancelErase();
    if (r.error) { routeMsg("לא נמחק: " + r.error); drawRoute(); syncEraseUi(); return false; }
    S.route.undo.push(eraseSnap()); S.route.pts = r.pts; S.route.starts = r.starts; routeMsg("הקטע נמחק — לא טסים בו, לא נסגר ולא נבדק."); routeChanged(); syncEraseUi(); return true;
  }
  function undoErase() {
    if (routeBusy() || !S.route.undo.length) return;
    const sn = S.route.undo.pop(); S.route.pts = sn.pts; S.route.starts = sn.starts; S.route.cuts = sn.cuts; cancelErase(); routeMsg("המחיקה האחרונה בוטלה."); routeChanged(); syncEraseUi();
  }
  // החזרה למצב ההתחלתי (כניסת משתמש, איפוס): מעגל, בלי נקודות, בלי טקסט מודבק
  function resetRoute() { S.route.pts = []; S.route.cuts = []; S.route.starts = []; S.route.undo = []; cancelErase(); routeDev = null; routeShapeKind = ""; if ($("rtText")) $("rtText").value = ""; routeMsg(""); setAreaKind("circle", true); }

  /* ---------- שכבות איסורים (פמ״ת) ונוטמים על המפה + פס סיכום לנקודה (js/maplayers.js) ----------
     תצוגה מקדימה ומידעית בלבד: הקוד כאן אינו קורא ל-setStatus/refreshGate ואינו נוגע ב-S.res / S.statuses / S.stale / S.ready — שער "מוכן לשליחה" (C.gate) נקבע אך ורק בהרצת הבדיקות המלאות.
     החלטות: (1) האזורים והנוטמים אינם אינטראקטיביים ב-Leaflet (interactive:false) ולכן אינם "בולעים" לחיצה: לחיצה על המפה תמיד בוחרת נקודה (ה-click ב-initMap),
     ובמקביל נפתח כרטיס אחד עם כל האזורים והנוטמים שמתחת לנקודה (ReqLayers.hitZones/hitNotams) — במקום פופאפ נפרד לכל שכבה שהיה מכסה את הנקודה.
     (2) ציור על קנבס (L.canvas, קל לנייד) בשני panes שמתחת ל-overlayPane — טבעות הסגירה והסמן תמיד מעליהם. (3) טקסט נתונים (שמות אזורים, נוטמים) נכנס לכרטיס רק דרך ReqLayers.popupHtml (escaping מלא), והפס נבנה ב-textContent. */
  // broken: למה שכבה אינה זמינה ("" = תקינה). כשל בציור/בחישוב של התצוגה לעולם לא עוצר את הדף, את ההרצה או את הטעינה מחדש של הנתונים (כל נקודת כניסה כאן אינה זורקת) — השכבה מושבתת עם הסבר, ושום סטטוס/שער אינו נגע
  const LAY = { prefs: LY ? LY.parsePrefs(ls.get(LY.KEY)) : { zones: true, notams: true }, timer: null, seq: 0, broken: { zones: "", notams: "" }, initFailed: false, hidden: false };
  const layerHave = () => ({ zones: !!(S.data.zones && S.data.zones.zones && S.data.inpa && S.data.inpa.sites), notams: Array.isArray(S.data.notams) });
  const numVal = id => { const v = parseFloat($(id).value); return isFinite(v) ? v : NaN; };
  const logLayerErr = (what, e) => { try { console.error("[layers] " + what, e); } catch (e2) { /* ignore */ } };
  // הנקודה שהפס מתאר: הנ״צ שבשדה אם הוא תקין; שדה ריק — הנקודה שעל המפה (S.center); טקסט שאינו נ״צ — אין נקודה (invalid), ולא נפילה שקטה לנקודה הקודמת שהסמן עדיין עליה
  function layerPoint() {
    const raw = $("coord").value.trim(), c = raw ? C.parseCoordInput(raw) : null;
    return raw && !c ? { invalid: true } : { c: c || S.center || {} };
  }
  // שדות הטופס שמשפיעים על התצוגה (נקודה, רדיוס, גובה, תאריכים ושעות) — נקראים ישירות, בלי readInputs
  function layerInputs() {
    if (routeMode()) return { area: readArea(), coordInvalid: false, heightM: numVal("height"), dateFrom: $("dateFrom").value, dateTo: $("dateTo").value || $("dateFrom").value, timeFrom: $("timeFrom").value, timeTo: $("timeTo").value };   // נתיב: האזור במקום נקודה ורדיוס (maplayers.preview מודד מהקו השבור); אין lat/lon/radius ואין עיגול
    const pt = layerPoint(), c = pt.c || {};
    return { lat: c.lat, lon: c.lon, coordInvalid: !!pt.invalid, radius: numVal("radius"), heightM: numVal("height"), dateFrom: $("dateFrom").value, dateTo: $("dateTo").value || $("dateFrom").value, timeFrom: $("timeFrom").value, timeTo: $("timeTo").value };
  }
  // סוגר את כרטיס הלחיצה ומבטל פתיחה ממתינה שלו (moveend/טיימר גיבוי) — כשהנקודה משתנה בדרך אחרת מלחיצה על המפה
  function closeCard() { LAY.seq++; try { if (S.lf.m) S.lf.m.closePopup(); } catch (e) { logLayerErr("closeCard", e); } }
  function initLayers(m) {
    if (!LY) return;
    const pane = (name, z) => { m.createPane(name); m.getPane(name).style.zIndex = z; return L.canvas({ pane: name, padding: 0.4 }); };
    const lay = S.lf.lay = { zoneR: pane("icdZones", 340), notamR: pane("icdNotams", 360), zoneGroup: L.layerGroup(), notamGroup: L.layerGroup(), zoneLayers: [], notamLayers: [], shapes: [], notamItems: [], zonesKey: "", notamKey: "", sel: null, win: null,
      popup: L.popup({ className: "lpop", maxWidth: 300, minWidth: 190, maxHeight: 200, offset: [0, -34], autoPanPadding: [12, 12] }) };
    lay.visible = () => ({ zones: lay.zoneLayers.filter(l => m.hasLayer(l)).length, notams: lay.notamLayers.filter(l => m.hasLayer(l)).length });   // לבדיקות: כמה שכבות מוצגות כרגע במפה
    lay.refresh = refreshLayers; lay.setHidden = setLayersHidden;
    try { hideLayersControl(m); } catch (e) { logLayerErr("hideLayersControl", e); }   // כשל בלחצן אינו עוצר את השכבות
  }
  const showGroup = (g, on) => { const m = S.lf.m; if (on) { if (!m.hasLayer(g)) g.addTo(m); } else if (m.hasLayer(g)) m.removeLayer(g); };
  /* ---------- ״הסתר שכבות״: הסתרה זמנית של שכבות הרקע (איסורים, שמורות, נוטמים) לעבודה נוחה על המפה ----------
     על המסך בלבד: LAY.hidden משפיע רק על מה שמצויר (showGroup ב-refreshLayers) ועל כרטיס הלחיצה. הפס שמתחת למפה, הבדיקות, הדוח, ה-Word והמייל מחושבים תמיד מכל השכבות.
     לא נשמר: רענון הדף ו״הרץ את כל הבדיקות״ מחזירים את השכבות. הנתיב / הפוליגון / המעגל שסימנתם נשארים גלויים. */
  function syncHideBtn() {
    const b = $("hideLyrBtn"); if (!b) return;
    b.textContent = LAY.hidden ? "👁 הצג שכבות" : "🙈 הסתר שכבות"; b.classList.toggle("on", LAY.hidden); b.setAttribute("aria-pressed", LAY.hidden ? "true" : "false");
    b.title = LAY.hidden ? "מחזיר את שכבות הרקע למפה" : "מסתיר זמנית את שכבות הרקע (איסורים, שמורות, נוטמים) — רק על המסך; הבדיקות כוללות את כולן";
  }
  function setLayersHidden(on) {
    on = !!on; if (LAY.hidden === on) return;
    LAY.hidden = on;
    try { closeCard(); } catch (e) { logLayerErr("hide.closeCard", e); }
    try { refreshLayers(); } catch (e) { logLayerErr("hide.refreshLayers", e); }
    syncHideBtn();
  }
  function hideLayersControl(m) {
    const C0 = L.Control.extend({
      options: { position: "topleft" },
      onAdd() {
        const d = L.DomUtil.create("div", "lyrHide nonprint"); d.dir = "rtl";
        d.innerHTML = '<button type="button" id="hideLyrBtn" aria-pressed="false"></button>';
        L.DomEvent.disableClickPropagation(d); L.DomEvent.disableScrollPropagation(d);
        d.querySelector("#hideLyrBtn").onclick = () => setLayersHidden(!LAY.hidden);
        return d;
      }
    });
    new C0().addTo(m); syncHideBtn();
  }
  // כל צורה בציור בתוך try/catch משלה (נספרת); אבל צורה שנכשלה אינה מדולגת בשקט — מפה שחסר בה אזור איסור ומוצגת כשלמה מטעה — ולכן הכשל של אפילו צורה אחת מסמן את כל השכבה כלא זמינה (ראו refreshLayers)
  function buildZones() {
    const lay = S.lf.lay, bad = [];
    lay.zoneGroup.clearLayers(); lay.zoneLayers = [];
    lay.shapes = LY.zoneShapes(S.data.zones, S.data.inpa);   // זורק (badId) על גבול פגום בקובץ
    lay.shapes.forEach(sh => {
      try {
        const c = LY.COLORS[sh.src].line;
        // כמה טבעות = כמה מצולעים נפרדים (multi-polygon) ולא "חורים"; שרטוט בקירוב = קו מקווקו (כמו במפת החברים)
        const ly = L.polygon(sh.rings.length === 1 ? sh.rings[0] : sh.rings.map(r => [r]), { renderer: lay.zoneR, interactive: false, color: c, weight: sh.src === "inpa" ? 1.2 : 1.8, opacity: 0.9, fillColor: c, fillOpacity: sh.src === "inpa" ? 0.12 : 0.18, dashArray: sh.approx ? "7 5" : null });
        lay.zoneGroup.addLayer(ly); lay.zoneLayers.push(ly);
      } catch (e) { bad.push(sh.id); logLayerErr("zone " + sh.id, e); }
    });
    if (bad.length) { const e = new Error("ציור נכשל באזורים: " + bad.slice(0, 5).join(", ")); e.badId = bad[0]; throw e; }
  }
  function buildNotams(sel) {
    const lay = S.lf.lay, c = LY.COLORS.notam.line, bad = [];
    lay.notamGroup.clearLayers(); lay.notamLayers = []; lay.notamItems = sel.items;
    sel.items.forEach(n => {
      try {
        const g = n.geometry, q = g.src === "Q", pts = g.kind === "circle" ? C.circlePoints(new C.Proj(g.c[0], g.c[1]), g.r, 96) : g.pts;   // עיגול כמצולע: בלי רדיוס ענק בפיקסלים כשהעיגול גדול מהמסך
        const base = { renderer: lay.notamR, interactive: false, dashArray: q ? "6 6" : null };
        lay.notamGroup.addLayer(L.polygon(pts, Object.assign({}, base, { color: "#000", opacity: 0.55, weight: 5, fill: false })));   // מסגרת כהה מתחת לצהוב — קריאות גם על מפת רחובות בהירה
        const ly = L.polygon(pts, Object.assign({}, base, { color: c, opacity: 1, weight: 2.4, fillColor: c, fill: !(q && g.r > 20000), fillOpacity: q ? 0.08 : 0.2 }));   // מיקום גס משורת Q: מקווקו; מעל 20 ק״מ — קו מתאר בלבד
        lay.notamGroup.addLayer(ly); lay.notamLayers.push(ly);
      } catch (e) { bad.push(n.id); logLayerErr("notam " + n.id, e); }
    });
    if (bad.length) { const e = new Error("ציור נכשל בנוטמים: " + bad.slice(0, 5).join(", ")); e.badId = bad[0]; throw e; }
  }
  // כשל בשכבה אחת: מנקים אותה (גם את מה שנקלט לצורך כרטיס הלחיצה), רושמים את הסיבה להצגה ליד המתג ובקונסולה. לא נוגעים בסטטוסים, בשער או בהרצה
  function layerFailed(which, e) {
    logLayerErr("build " + which, e);
    const lay = S.lf.lay; if (!lay) return;
    try {
      if (which === "zones") { lay.zoneGroup.clearLayers(); lay.zoneLayers = []; lay.shapes = []; }
      else { lay.notamGroup.clearLayers(); lay.notamLayers = []; lay.notamItems = []; }
    } catch (e2) { logLayerErr("clear " + which, e2); }
    LAY.broken[which] = (which === "zones" ? "תצוגת האיסורים אינה זמינה — נתוני האזורים אינם תקינים" : "תצוגת הנוטמים אינה זמינה — נתוני הנוטמים אינם תקינים") + (e && e.badId ? " (" + e.badId + ")" : "") + ". הבדיקות המלאות נקבעות רק ב״הרץ״.";
  }
  // אחרי טעינה (או טעינה מחדש) של הנתונים מבטלים מפתחות ובנייה קודמת, כדי שהציור יתבסס על הנתונים החדשים וכשל קודם לא יישאר
  function layerDataChanged() {
    LAY.broken.zones = LAY.broken.notams = "";
    const lay = S.lf.lay; if (lay) { lay.zonesKey = ""; lay.notamKey = ""; }
    onLayerData();
  }
  // בונה/מעדכן את הציור לפי הנתונים, המתגים ותאריכי הטופס, ואת בקרות המתגים. בנייה מחדש רק כשהתוכן השתנה (מפתח), כדי שגרירת סמן או הקלדת רדיוס לא יצייר הכול מחדש
  // לא זורקת לעולם: כל שכבה בנויה ב-try/catch משלה (כשל באחת משביתה אותה עם הסבר ואינו פוגע בשנייה), והחלק של בקרות המתגים גם הוא מוגן
  function refreshLayers() {
    if (!LY) return;
    const lay = S.lf.lay, have = layerHave();
    let sel = null, win = null;
    if (lay) {
      if (have.zones) {
        try {
          const key = [S.data.zones.dataHash || "", S.data.zones.zones.length, S.data.inpa.sites.length, S.data.inpa.edition || ""].join("|");
          if (key !== lay.zonesKey) { lay.zonesKey = key; LAY.broken.zones = ""; buildZones(); }   // המפתח נקבע לפני הבנייה: כשל אינו נבנה מחדש בכל עדכון (רק כשהנתונים משתנים)
        } catch (e) { layerFailed("zones", e); }
      }
      if (have.notams) {
        try {
          win = LY.inputWindow(layerInputs(), new Date()); sel = LY.selectNotams(S.data.notams, win);
          const key = sel.items.map(n => n.id).join(",") + "|" + (S.data.notamFetchedIso || "");
          if (key !== lay.notamKey) { lay.notamKey = key; LAY.broken.notams = ""; buildNotams(sel); } else if (!LAY.broken.notams) lay.notamItems = sel.items;
          lay.sel = sel; lay.win = win;
        } catch (e) { layerFailed("notams", e); }
      }
      try {
        showGroup(lay.zoneGroup, have.zones && LAY.prefs.zones && !LAY.broken.zones && !LAY.hidden);
        showGroup(lay.notamGroup, have.notams && LAY.prefs.notams && !LAY.broken.notams && !LAY.hidden);
      } catch (e) { logLayerErr("showGroup", e); }
    }
    try { syncLayerControls(have, sel, win); } catch (e) { logLayerErr("syncLayerControls", e); }
  }
  function syncLayerControls(have, sel, win) {
    const hasMap = !!S.lf.lay, cz = $("lyrZones"), cn = $("lyrNotams"), bz = LAY.broken.zones, bn = LAY.broken.notams;
    cz.checked = LAY.prefs.zones; cn.checked = LAY.prefs.notams;
    cz.disabled = !hasMap || !have.zones || !!bz; cn.disabled = !hasMap || !have.notams || !!bn;
    // מתג מושבת מסביר למה: המפה לא נטענה / הנתונים עוד נטענים / הטעינה נכשלה / הנתונים אינם תקינים (broken)
    const why = (key, what) => LAY.initFailed ? "שכבות המפה אינן זמינות (תקלה בטעינה)." : !hasMap ? "המפה לא נטענה." : S.statuses[key] && !S.statuses[key].ok ? "נתוני " + what + " לא נטענו — רעננו את הדף." : "טוען נתוני " + what + "…";
    $("lyrZonesNote").textContent = bz || (hasMap && have.zones ? (LAY.hidden ? "השכבות מוסתרות על המסך בלבד — הבדיקות כוללות את כולן. ״הצג שכבות״ על המפה מחזיר אותן." : "") : why("a17", "האזורים"));
    let nn = "";
    if (bn) nn = bn;
    else if (!hasMap || !have.notams) nn = why("notam", "הנוטמים");
    else {
      const age = LY.notamAge(S.data.notamFetchedIso, new Date());
      nn = (age ? age.text : "לא ידוע מתי נמשכו נתוני הנוטמים") + ".";
      if (LAY.prefs.notams && sel) {
        const n = sel.items.length, nl = sel.noLocation.length;
        nn += " מוצגים " + n + " " + (n === 1 ? "נוטם" : "נוטמים") + (win.mode === "now" ? " שעדיין בתוקף (" + win.reason + ")" : " לפי התאריכים והשעות שנבחרו") + (nl ? " · " + nl + " ללא מיקום (אינם מצוירים)" : "") + ".";   // win.reason: ״עוד לא נבחרו תאריכים״ או ״התאריכים שנבחרו אינם תקינים״
      }
    }
    $("lyrNotamsNote").textContent = nn;
    document.querySelectorAll("#lyrKey [data-lyr]").forEach(e => { e.hidden = !(hasMap && have[e.dataset.lyr] && LAY.prefs[e.dataset.lyr] && !LAY.broken[e.dataset.lyr] && !LAY.hidden); });
    syncHideBtn();
  }
  // פס הסיכום מתחת למפה: אותן פונקציות חישוב של הבדיקות המלאות (ReqLayers.preview), אך תצוגה בלבד — לא נכנס לדוח, לטופס, ל-Word או למייל
  function updateSummary() {
    const box = $("pointSummary"); if (!box || !LY) return;
    const r = LY.preview(Object.assign(layerInputs(), { zones: S.data.zones, inpa: S.data.inpa, notams: S.data.notams, notamFetchedIso: S.data.notamFetchedIso, thresholds: (S.cfg && S.cfg.thresholds) || {}, now: new Date() }));
    // אזור aria-live: בנייה מחדש של הצמתים גם כשהתוכן זהה גורמת לקורא מסך להקריא את כל הסיכום שוב (בכל תו, בכל change/blur). לכן משווים לתוכן שנבנה בפעם האחרונה ולא נוגעים ב-DOM כשהוא זהה.
    // summaryFailed מאפס את המפתח — אחרת עדכון תקין עם אותו תוכן כמו לפני תקלה היה משאיר את הודעת התקלה על המסך
    const k = JSON.stringify(r.lines);
    if (box._k === k && box.firstChild) return;
    box._k = k;
    box.textContent = "";
    const ttl = document.createElement("div"); ttl.className = "pst"; ttl.textContent = routeMode() ? "סיכום מקדים לנתיב שנבחר" : "סיכום מקדים לנקודה שנבחרה"; box.appendChild(ttl);
    r.lines.forEach(l => {
      const d = document.createElement("div"); d.className = "psl" + (l.cls ? " " + l.cls : ""); d.dataset.k = l.k;
      if (l.label) { const b = document.createElement("b"); b.textContent = l.label + ": "; d.appendChild(b); }
      d.appendChild(document.createTextNode(l.text)); box.appendChild(d);
    });
  }
  // עדכון התצוגה כולה (ציור + פס): לא זורק לעולם — כל חלק בנפרד ב-try/catch. כשל בפס מוצג כהסבר בפס עצמו (לא נעלמת הפס בשקט), ושום סטטוס/שער אינו נגע
  function summaryFailed(e) {
    logLayerErr("updateSummary", e);
    try { const box = $("pointSummary"); if (box) { box._k = ""; box.textContent = "סיכום מקדים אינו זמין (תקלה בחישוב התצוגה). הבדיקות המלאות נקבעות רק ב״הרץ את כל הבדיקות״."; } } catch (e2) { /* ignore */ }
  }
  function onLayerData() {
    try { refreshLayers(); } catch (e) { logLayerErr("refreshLayers", e); }
    try { updateSummary(); } catch (e) { summaryFailed(e); }
  }
  function scheduleLayerUpdate() { clearTimeout(LAY.timer); LAY.timer = setTimeout(() => { LAY.timer = null; onLayerData(); }, 200); }
  // כרטיס בלחיצה על המפה: כל האזורים והנוטמים (של השכבות הדלוקות) שמתחת לנקודה שנלחצה; בלי כלום מתחת — לא נפתח כלום
  function showHitsAt(ll, moved) { try { showHits(ll, moved); } catch (e) { logLayerErr("showHitsAt", e); try { closeCard(); } catch (e2) { /* ignore */ } } }   // כשל בכרטיס אינו נזרק ל-click של המפה: הנקודה כבר נבחרה
  function showHits(ll, moved) {
    const lay = S.lf.lay, m = S.lf.m; if (!lay || !LY) return;
    const zones = m.hasLayer(lay.zoneGroup) ? LY.hitZones(lay.shapes, ll.lat, ll.lng) : [], notams = m.hasLayer(lay.notamGroup) ? LY.hitNotams(lay.notamItems, ll.lat, ll.lng) : [], seq = ++LAY.seq;
    if (!zones.length && !notams.length) { m.closePopup(); return; }
    const gen = S.data.zones && S.data.zones.general, html = LY.popupHtml({ zones, notams }, { b09Footnote: (gen && gen.B09 && gen.B09.footnote) || "" });
    let done = false;
    const open = () => {
      if (done || seq !== LAY.seq) return; done = true;
      try {
      const sz = m.getSize(), o = lay.popup.options;   // הכרטיס תמיד נכנס למפה, גם בטלפון (מפה צרה ונמוכה): רוחב וגובה מרביים לפי גודל המפה, וגלילה פנימית כשיש הרבה פריטים
      o.maxWidth = Math.max(170, Math.min(320, sz.x - 64)); o.minWidth = Math.min(190, o.maxWidth); o.maxHeight = Math.max(140, Math.min(300, sz.y - 120));
      lay.popup.setLatLng(ll).setContent(html); m.openPopup(lay.popup);
      } catch (e) { logLayerErr("openCard", e); }
    };
    if (moved) { m.once("moveend", open); setTimeout(open, 900); } else open();   // המפה זזה: מחכים לסיום התנועה (גיבוי: טיימר) כדי שהכרטיס לא ייפתח במקום הלא נכון
  }
  function initLayerUi() {
    if (!LY || !$("lyrZones")) return;
    [["lyrZones", "zones"], ["lyrNotams", "notams"]].forEach(([id, k]) => {
      const cb = $(id);
      cb.addEventListener("change", () => { LAY.prefs[k] = cb.checked; ls.set(LY.KEY, LY.serializePrefs(LAY.prefs)); if (S.lf.m) S.lf.m.closePopup(); refreshLayers(); });
      wrapHelp(cb.closest("label"), LY.HELP[k], LY.HELP_NAME[k]);
    });
    ["radius", "height", "dateFrom", "dateTo", "timeFrom", "timeTo"].forEach(id => ["input", "change"].forEach(ev => $(id).addEventListener(ev, scheduleLayerUpdate)));
    ["input", "change"].forEach(ev => $("halfWidth").addEventListener(ev, scheduleLayerUpdate));   // נתיב: הרוחב משנה את הפס
    onLayerData();
  }

  /* ---------- חיפוש לפי שם או כתובת (Nominatim של OpenStreetMap; ישראל והשטחים) ----------
     תיבה אחת מעל המפה; חיפוש רק בלחיצה / Enter (מדיניות Nominatim: בלי חיפוש בכל הקלדה). קואורדינטות בתיבה ← קופצים ישר; "רחוב מספר עיר" שלא נמצא ← מנסים שוב בלי מספר הבית.
     בחירת תוצאה: מעגל ← מרכז הסגירה; נתיב/פוליגון ← רק מזיזים את המפה (לא מוסיפים נקודה). תשובה מאוחרת של חיפוש ישן נזרקת (placeSeq). */
  let placeSeq = 0, placeCtl = null;
  const PLACE_MS = 12000;
  // קואורדינטות בתיבת החיפוש: רק טקסט של מספרים/סימנים (או קישור Google Maps עם @lat,lon) ורק בטווח הארץ — "הרצל 12 14" או "12 34" אינם קואורדינטות
  function placeCoords(q) {
    const t = String(q || "").trim();
    if (!t || /[א-ת]/.test(t)) return null;
    if (!(/^[\d\s.,;:°'"′″NSEWnsew+-]+$/.test(t) || /@-?\d+\.\d+,-?\d+\.\d+/.test(t))) return null;
    const c = C.parseCoordInput(t);
    return c && c.lat >= 29 && c.lat <= 34 && c.lon >= 33 && c.lon <= 36.5 ? c : null;
  }
  // כותרת ושורת משנה לתוצאה: כתובת (רחוב + מספר, עיר) / שם מקום (+ עיר) / ברירת מחדל מ-display_name
  function placeLabels(x) {
    const a = x && typeof x.address === "object" && x.address ? x.address : {}, dn = String(x && x.display_name || "").trim();
    const road = a.road || a.pedestrian || a.footway || a.path || "", num = a.house_number || "", nm = typeof x.name === "string" ? x.name.trim() : "";
    const city = a.city || a.town || a.village || a.municipality || a.suburb || a.hamlet || "";
    let title = "";
    if (road && num) title = road + " " + num + (city ? ", " + city : "");
    else if (nm) title = nm + (city && city !== nm ? ", " + city : "");
    else title = dn.split(",").slice(0, 2).map(z => z.trim()).filter(Boolean).join(", ");
    const sub = dn.replace(/,\s*[^,]*$/, m => (/ישראל|Israel/i.test(m) ? "" : m)).slice(0, 120);
    title = title || dn || "מקום ללא שם";
    return { title, sub: (sub.indexOf(title) === 0 ? sub.slice(title.length).replace(/^[,\s]+/, "") : sub) };   // שורת המשנה לא חוזרת על הכותרת
  }
  async function placeFetch(q, ctl) {
    const r = await fetch("https://nominatim.openstreetmap.org/search?" + new URLSearchParams({ format: "jsonv2", q, "accept-language": "he", countrycodes: "il,ps", limit: 6, addressdetails: 1 }), ctl ? { signal: ctl.signal } : undefined);
    if (!r.ok) { const e = new Error("HTTP " + r.status); e.status = r.status; throw e; }
    const j = await r.json();
    return (Array.isArray(j) ? j : []).filter(x => x && isFinite(+x.lat) && isFinite(+x.lon) && Math.abs(+x.lat) <= 90 && Math.abs(+x.lon) <= 180).slice(0, 6);
  }
  const hidePlaces = () => { const e = $("places"); if (e) e.innerHTML = ""; const q = $("q"); if (q) q.setAttribute("aria-expanded", "false"); };
  // קפיצה למקום (מעגל: מרכז הסגירה; נתיב/פוליגון: הזזת המפה בלבד)
  function gotoPlace(x, label) {
    if (routeMode()) { if (S.lf.m) S.lf.m.setView([+x.lat, +x.lon], Math.max(S.lf.m.getZoom(), 16)); } else setCenter(+x.lat, +x.lon, false);
    hidePlaces();
    $("qMsg").textContent = (routeMode() ? "המפה הועברה אל: " : "נקודת המרכז נקבעה: ") + label + (routeMode() ? ". סמנו על המפה את הנתיב או הפינות." : ".");
  }
  async function searchPlace() {
    const q = $("q").value.trim(), msg = $("qMsg");
    const my = ++placeSeq; if (placeCtl) { try { placeCtl.abort(); } catch (e) { /* ignore */ } placeCtl = null; }
    hidePlaces();
    if (!q) { msg.textContent = "הקלידו שם או כתובת, למשל: הרצל 12 תל אביב."; return; }
    const cc = placeCoords(q);
    if (cc) { gotoPlace({ lat: cc.lat, lon: cc.lon }, cc.lat.toFixed(6) + ", " + cc.lon.toFixed(6)); return; }
    msg.textContent = "מחפש…";
    const ctl = typeof AbortController === "function" ? new AbortController() : null; placeCtl = ctl;
    const tm = ctl ? setTimeout(() => { try { ctl.abort(); } catch (e) { /* ignore */ } }, PLACE_MS) : 0;
    try {
      let j = await placeFetch(q, ctl), note = "";
      if (!j.length) {   // כתובת שחסר בה מספר הבית במפה: מנסים רק את הרחוב והעיר
        const tk = q.split(/\s+/).filter(Boolean), rest = tk.filter(w => !/^\d{1,4}[א-תA-Za-z]?$/.test(w));
        if (rest.length && rest.length < tk.length) { j = await placeFetch(rest.join(" "), ctl); if (j.length) note = " (מספר הבית לא נמצא — מוצגים הרחוב והאזור)"; }
      }
      if (my !== placeSeq) return;
      if (!j.length) { msg.textContent = "לא נמצאו תוצאות. אפשר לנסות שם הרחוב והעיר בלבד, בלי מספר בית, או להקליד קואורדינטות."; return; }
      msg.textContent = j.length + (j.length === 1 ? " תוצאה" : " תוצאות") + note + " — בחרו אחת:";
      $("places").innerHTML = j.map((x, i) => { const L = placeLabels(x); return '<button type="button" role="option" data-i="' + i + '"><span class="plT">' + esc(L.title) + "</span>" + (L.sub ? '<span class="plS">' + esc(L.sub) + "</span>" : "") + "</button>"; }).join("");
      $("q").setAttribute("aria-expanded", "true");
      $("places").querySelectorAll("button").forEach(b => b.onclick = () => { const x = j[+b.dataset.i]; gotoPlace(x, placeLabels(x).title); });
    } catch (e) {
      if (my !== placeSeq) return;
      msg.textContent = e && e.status === 429 ? "החיפוש עמוס כרגע. נסו שוב בעוד רגע, או הקלידו קואורדינטות." : "החיפוש לא הצליח (אין חיבור, או שהשירות עמוס). אפשר לנסות שוב, או להקליד קואורדינטות.";
    } finally { if (tm) clearTimeout(tm); if (my === placeSeq) placeCtl = null; }
  }
  // מקלדת: חץ למטה מהתיבה אל התוצאות, חצים בין התוצאות, Escape סוגר את הרשימה; לחיצה מחוץ לתיבה סוגרת אותה
  function placeKeys() {
    const q = $("q"), pl = $("places"); if (!q || !pl) return;
    q.addEventListener("keydown", e => { if (e.key === "ArrowDown") { const b = pl.querySelector("button"); if (b) { e.preventDefault(); b.focus(); } } else if (e.key === "Escape" && pl.firstChild) { e.preventDefault(); hidePlaces(); } });
    pl.addEventListener("keydown", e => {
      const bs = [...pl.querySelectorAll("button")], i = bs.indexOf(document.activeElement);
      if (e.key === "ArrowDown" && i >= 0) { e.preventDefault(); (bs[i + 1] || bs[0]).focus(); }
      else if (e.key === "ArrowUp" && i >= 0) { e.preventDefault(); if (i === 0) q.focus(); else bs[i - 1].focus(); }
      else if (e.key === "Escape") { e.preventDefault(); hidePlaces(); q.focus(); }
    });
    document.addEventListener("click", e => { const box = $("srchBox"); if (box && pl.firstChild && !box.contains(e.target)) hidePlaces(); });
  }

  /* ---------- שער "מוכן לשליחה" ---------- */
  // pending נגזר ממה שבאמת ממתין: טיימר עריכה רכה שעוד לא פעל, או בנייה רצה של ההדמיות. אף בנייה (ובמיוחד לא בנייה מיושנת) לא מאפסת אותו "על דעת עצמה"
  const syncPending = () => { S.pending = rebuildTimer !== null || S.building; };
  // opts.quiet: קריאה מהקלדה בשדה רך. נועלת את הלחצנים מיד (S.ready), אבל לא מרנדרת את הדוח ולא מחליפה את אזור השער אם לא השתנה — אחרת הפריסה מעל תיבת ההקלדה "קופצת" בכל תו
  function refreshGate(opts) {
    const box = $("gate"); if (!box || S.resetting) return;
    const toReview = $("toReview"); if (toReview) toReview.hidden = !S.res;   // קישור קפיצה לכרטיס 4 (סקירה, תאריך סיור והערות המבקש) — אחרי הרצה בלבד; בטלפון הסעיף רחוק מתחת לשער ולאזהרות
    if (!S.res) { $("resultsSec").style.display = "none"; return; }
    $("resultsSec").style.display = "block";
    syncPending();
    const g = C.gate(S.statuses);
    S.ready = g.ready && !S.stale && !S.pending; soraRefresh();     // pending = הדמיות המפה נבנות מחדש אחרי עריכה — עד שהסתיימו אסור לשמור או לשלוח (התמונות עדיין של הגרסה הקודמת)
    // באנר ״מעדכן את ההדמיות״ רק כשההמתנה היא להדמיות (שם האתר שונה או בנייה רצה); עריכה רכה אחרת שממתינה לרינדור נועלת את הלחצנים בלבד, והבאנר נשאר כפי שהיה
    // הודעת השער ליד כפתורי ההפקה (#declGate, כרטיס 8 ״הפקות״) כל עוד ההצהרה לא אושרה; נגזרת מסטטוס "review" (נכשל סגור: בלי סטטוס — מוצגת). textContent רק כשהשתנה, כדי שקורא מסך לא יקריא שוב בכל רינדור
    { const dg = $("declGate"), rv = S.statuses.review, t = rv && rv.ok ? "" : O.DECLARATION.gate; if (dg && dg.textContent !== t) dg.textContent = t; }
    const imgWait = S.pending && !S.stale && (S.building || (S.imgSite != null && S.imgSite !== ($("siteName").value || "").trim()));
    const showReady = S.ready || (S.pending && !imgWait && g.ready && !S.stale);
    const skipHtml = !!(opts && opts.quiet) && !imgWait && box._html !== undefined;   // הקלדה בשדה רך בלי שינוי הדמיות: אזור השער אינו משתנה — לא בונים מחדש (גם לא את האזהרות, שחישובן כבד יחסית) ולא נוגעים ב-DOM
    const w = skipHtml ? [] : warnings();
    let html = "";
    if (S.stale) html += '<div class="banner no">' + (S.staleWhy === "data" ? "נתוני המפה או הנוטמים התעדכנו מאז הרצת הבדיקות." : "הנתונים בטופס השתנו מאז הרצת הבדיקות.") + ' יש ללחוץ שוב על "הרץ את כל הבדיקות" לפני שליחה.</div>';
    if (imgWait) html += '<div class="banner warn">מעדכן את ההדמיות לפי השינוי האחרון… (אפשר לשמור ולשלוח רק אחרי שהסתיים)</div>';
    html += showReady ? '<div class="banner ok">✔ כל הבדיקות הושלמו ללא כשל. הבקשה מוכנה לשליחה.</div>'
      : '<div class="banner no">✖ הבקשה אינה מוכנה לשליחה — בדיקות שלא הושלמו:<ul>' + g.failing.map(f => "<li>" + esc(isAdv() ? f.label : f.label.replace(" (OpenStreetMap)", "")) + ": " + esc(statusMsg(S.statuses[f.key]) || f.msg) + "</li>").join("") + "</ul></div>";
    html += w.map(x => '<div class="banner warn">' + x + "</div>").join("");
    if (!skipHtml && box._html !== html) { box.innerHTML = html; box._html = html; }   // לא מחליפים DOM זהה
    ["btnZip", "btnPrint", "btnDocx", "btnKml", "btnAerial", "btnStreet", "btnOverview", "btnRegion", "btnDraft", "btnCopy", "btnDrive", "btnSend"].forEach(id => { $(id).disabled = !S.ready || ((id === "btnDrive" || id === "btnSend") && S.sending); });
    // הקישור "פתח מייל" הוא <a href=mailto>: disabled על ה-button שבתוכו ו-pointer-events חוסמים עכבר בלבד — Enter על הקישור עצמו (מקלדת) היה פותח את תוכנת המייל גם כשהבקשה אינה מוכנה. לכן גם tabindex ו-aria-disabled, ומאזין click (ב-init) שמבטל את הפעולה כש-!S.ready
    const mailA = $("btnMail");
    mailA.querySelector("button").disabled = !S.ready;
    mailA.style.pointerEvents = S.ready ? "" : "none";
    mailA.tabIndex = S.ready ? 0 : -1;
    if (S.ready) mailA.removeAttribute("aria-disabled"); else mailA.setAttribute("aria-disabled", "true");
    if (S.report && !(opts && opts.quiet)) renderReport();
    markReportDraft();
    scheduleAutoSave();
  }
  // סימון טיוטה מיידי של הדוח המוצג והמודפס (Ctrl+P) בחלון העריכה הרכה: ההקלדה נועלת את הלחצנים מיד אך הדוח (quiet) לא נבנה מחדש עד תום ה-debounce, ולכן הוא עדיין של הגרסה הקודמת וללא באנר טיוטה.
  // מחלקה pendDraft על ה-body (ולא על #report: הדוח אינו נוגע ב-DOM שלו בזמן הקלדה); CSS ב-index.html מציג ממנה באנר על כל עמוד בדוח, גם ב-@media print — בלי להחליף DOM ובלי להזיז שדות. דוח שכבר נבנה כטיוטה (S.reportDraft) מכיל את הבאנר בעצמו
  function markReportDraft() {
    document.body.classList.toggle("pendDraft", !!(S.res && S.report && S.reportHtml && !S.ready && !S.reportDraft));
  }
  function warnings() {
    const out = [], r = S.res; if (!r) return out;
    const th = S.cfg.thresholds;
    if (r.nearScan.inside.length) out.push("<b>נמצאו מכשולים או תשתיות בתוך האזור המיועד לטיסה (" + r.nearScan.inside.length + "):</b> " + esc(r.nearScan.inside.map(O.itemText).join("; ")) + ".");
    const bl = r.nearScan.items.filter(i => /^בלון/.test(i.label));
    if (bl.length) out.push("<b>נמצא בלון (אטרקציה/מעוגן) בקרבת האזור:</b> " + esc(bl.map(O.itemText).join("; ")) + ". גובה ההעלאה ושעות ההפעלה אינם ידועים — יש לוודא מול מפעיל הבלון.");
    const sites = r.nearScan.near; if (sites.length) out.push("<b>אתרים ותשתיות בקרבת האזור (" + sites.length + "):</b> " + esc(sites.map(O.itemText).join("; ")) + ".");
    const a17in = r.zones.inside.filter(z => z.src === "a17"), b09in = r.zones.inside.filter(z => z.src === "b09"), b09near = r.zones.near.filter(z => z.src === "b09");
    const rl = id => ((S.data.zones && S.data.zones.rules09 && S.data.zones.rules09.rules) || []).find(x => x.id === id);
    if (!r.inp.vlos) { const r3 = rl("3ג"); out.push("<b>הבקשה מציינת טיסה ללא קשר עין.</b> " + (r3 ? esc(r3.ref) + ": ״" + esc(r3.text) + "״ " : "") + "המערכת אינה יכולה לאמת אם הדבר מצוין בתעודת כושר הטיסה של כלי הטיס או באישור המנהל."); }
    // איש קשר בלי טלפון תקין: אזהרה בלבד (האימות דורש שני שמות וטלפון תקין אחד לפחות) — לכל איש קשר בנפרד
    (r.inp.contacts || []).filter(c => (c.name || "").trim() && !C.validPhone(c.phone)).forEach(c => out.push("איש הקשר ״" + esc(c.name.trim()) + "״ — חסר מספר טלפון תקין. בנספח ג׳ שדה 12 נדרשים 2 אנשי קשר וטלפונים."));
    // מכשולים שהמבקש הזין: מה שלא נמצא בסריקה, ומה שנמצא רק במצאי הרחב ואינו ברשימת הטופס (פריט שנמצא בטופס — בלי אזהרה, מוצג בדף הבדיקות)
    { const km = C.matchKnownObstacles(r.inp.knownObstacles, r.nearScan), q = t => "״" + esc(t) + "״";
      const none = km.filter(k => k.none);
      if (none.length) out.push("<b>מכשול שהוזן ולא נמצא בסריקה:</b> " + none.map(k => q(k.text)).join(", ") + ". ייתכן שאינו ממופה ב-OpenStreetMap או שהוא מחוץ לטווח הסריקה — אם הוא בטווח, הוסיפו אותו ידנית בסעיף 4.");
      const cen = km.filter(k => !k.found.length && k.census.length);
      if (cen.length) out.push("<b>נמצא בסריקה בקרבה אך אינו ברשימת הטופס:</b> " + cen.map(k => q(k.text) + " (" + k.census.slice(0, 3).map(c => esc(c.title + " — " + O.dLabel(c.d))).join("; ") + (k.census.length > 3 ? "; ועוד " + (k.census.length - 3) : "") + ")").join(", ") + "."); }
    if (a17in.length) out.push("<b>הסגירה המבוקשת חופפת לאזור איסור/הגבלה:</b> " + esc(a17in.map(z => z.label).join("; ")) + ". בקשה לחריגה: א-11 סעיף 3(ג) וא-17 סעיף 5 — <span dir='ltr'>caai-charigot@mot.gov.il</span> (הלשון המלאה בדף הבדיקות).");
    if (b09in.length) out.push("<b>הסגירה המבוקשת חופפת (חלקית או כולה) לאזור טיסה לכטב״ם (פרק ב-09):</b> " + esc(b09in.map(z => z.label + " (" + z.alt + ")").join("; ")) + ". יש לעיין בהערות האזור ובתיאום הנדרש (דף הבדיקות).");
    if (b09near.length) out.push("<b>בקרבת אזור טיסה לכטב״ם (פרק ב-09):</b> " + esc(b09near.map(z => z.label + " — " + C.fmtDist(z.edge) + " מקצה הסגירה (" + C.fmtDist(z.d) + (r.area ? " מהציר)" : " מהנקודה)")).join("; ")) + ". סעיף 7(ג): מרחק של לפחות 500 מ׳ מגבול אזור הפעילות שאושר (דף הבדיקות).");
    const bv = r.borders.filter(b => b.violates); if (bv.length) out.push("<b>הסגירה נכנסת לרצועת הגבול:</b> " + esc(bv.map(b => b.name + " (" + b.km + " ק״מ)").join("; ")) + ".");
    if (r.workingDays != null && r.workingDays < th.min_working_days) out.push("הבקשה מוגשת " + r.workingDays + " ימים (א׳–ה׳) לפני מועד הפעילות; הנוהל (א-11 סעיף 6.ב) דורש לפחות " + th.min_working_days + " ימי עבודה. המערכת אינה מנכה חגים — אם יש חג בטווח, ייתכן שמספר ימי העבודה בפועל נמוך יותר.");
    if (r.notamAgeH != null && r.notamAgeH > th.notam_warn_age_h) out.push("נתוני הנוטמים נמשכו לפני " + Math.round(r.notamAgeH) + " שעות.");
    return out;
  }

  /* ---------- הרצה ---------- */
  function progress(items) {
    $("progress").innerHTML = items.map(i => '<li><span class="s ' + i.s + '">' + ({ ok: "✔", no: "✖", wait: "…" }[i.s]) + "</span><span>" + esc(i.t) + (i.m ? ' <span class="hint">' + esc(i.m) + "</span>" : "") + "</span></li>").join("");
  }
  // שם השדה בהודעה ליד כפתור ההרצה (לפי שדה השגיאה של C.validateInput)
  const FIELD_LABEL = { coord: "נקודת מרכז", radius: "רדיוס", route: "נקודות הנתיב", halfWidth: "רוחב מכל צד", height: "גובה", dateFrom: "מתאריך", dateTo: "עד תאריך", timeFrom: "משעה", timeTo: "עד שעה", purpose: "מהות הפעילות", aircraft: "כלי טיס", siteName: "ישוב / אתר",
    requester: "שם וטלפון המבקש", requesterOrg: "שם הגורם המבקש", callsign: "אות קריאה", registration: "מס׳ רישום כלי הטיס", contacts: "אנשי קשר בשטח", participants: "משתתפים", knownObstacles: "מכשולים שידועים", visitNotes: "הערות המבקש / תאריך סיור" };
  // הראשון בסדר המסמך מבין השדות המסומנים (bad) והודעות השגיאה שליד שדות (גם כשאין שדה מסומן, כמו כלי טיס): גולל אליו למרכז המסך (showErrors כבר פתחה את תיבת פרטי המבקש) וממקד אותו; ב-prefers-reduced-motion — בלי אנימציה
  function focusFirstError() {
    try {
      const cand = [...document.querySelectorAll("input.bad,select.bad,textarea.bad,.err[id^=e_]")].filter(e => e.id !== "e_run" && (e.matches(".bad") || (e.textContent || "").trim()) && e.getClientRects().length > 0);   // רק מה שגלוי: שגיאה בסעיף 4 לפני ההרצה הראשונה (מוסתר) לא תתפוס את המיקוד
      const first = cand[0]; if (!first) return;
      const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      first.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
      const f = first.matches("input,select,textarea") ? first : (first.parentNode && first.parentNode.querySelector("input,select,textarea"));   // הודעה בלי שדה מסומן: השדה הראשון באותו אזור
      if (f) f.focus({ preventScroll: true });
    } catch (e) { /* גלילה/מיקוד הם נוחות בלבד — לעולם לא מפילים את ההרצה */ }
  }
  const NOT_LOADED = "הנתונים לא נטענו, נסו שוב בעוד מספר דקות";
  const MAP_FAIL = { maint: true, adv: true, user: NOT_LOADED };   // כשל תמונות המפה (אריחים, ייצוא): הפירוט הטכני במנהל ובתצוגה מתקדמת; מבקש רגיל מקבל את הניסוח הניטרלי גם בבאנר השער
  let lastSteps = null, lastFail = null;   // ההרצה האחרונה: אם התצוגה המתקדמת של המשתמש משתנה אחריה (req-adv), הרשימה וההודעה ליד הכפתור מצוירות מחדש לפי התפקיד החדש
  const planned = steps => steps.flatMap(x => isAdv() ? [{ s: x.s, t: x.t, m: x.m }] : plainSteps(x));
  const runFailText = e => "הבדיקות לא הושלמו: " + (e.net && !isAdv() ? NOT_LOADED : e.message) + ". הבקשה אינה מסומנת כמוכנה לשליחה — אפשר להריץ שוב.";
  // רשימת ההתקדמות למבקש רגיל: שורה לכל נושא שנבדק, בלי שמות מקורות, שרתים או אריחים; כשל — ניסוח ניטרלי (הפירוט הטכני נשאר למנהל ולתצוגה מתקדמת)
  function plainSteps(x) {
    const one = (waitT, okT, noT) => [{ s: x.s, t: x.s === "ok" ? okT : x.s === "wait" ? waitT : noT, m: x.s === "no" ? NOT_LOADED : "" }];
    switch (x.k) {
      case "osm_near": return one("בודקים מכשולים ותשתיות בסביבה…", "נבדקו " + x.v + " מכשולים ותשתיות בסביבה", "מכשולים ותשתיות בסביבה");
      case "osm_far": return one("בודקים שדות תעופה, מנחתים וישובים…", "נבדקו " + x.v + " שדות תעופה, מנחתים וישובים", "שדות תעופה, מנחתים וישובים");
      case "osm_ext": return one("בודקים גבולות ושטחי טבע…", "נבדקו הגבולות הקרובים לאזור ההטסה ורשות הטבע והגנים באזור הקרוב להטסה", "גבולות ושטחי טבע באזור ההטסה");
      case "reverse": return one("מזהים את שם המקום…", x.v ? "זוהה המקום: " + x.v : "שם המקום נקבע לפי נתוני המפה או לפי מה שהוקלד", "שם המקום");
      case "calc":
        if (x.s !== "ok") return [{ s: x.s, t: x.s === "wait" ? "בודקים אזורי איסור, שמורות טבע, מנחתים ונוטמים…" : "בדיקת אזורי איסור, שמורות טבע, מנחתים ונוטמים", m: x.m }];
        return ["נבדקו אזורי איסור והגבלה באזור ההטסה", "נבדקו שמורות טבע וגנים לאומיים", "נבדקו מנחתים חקלאיים", "נבדקו נוטמים (סגירות מרחב אוויר ומכשולים שפורסמו)"].map(t => ({ s: "ok", t, m: "" }))
          .concat([{ s: "ok", t: "נמצאו " + x.v.obst + " מכשולים ותשתיות עד פי 2 מ" + (x.v.route ? "הרוחב" : "הרדיוס") + " · " + x.v.zones + " אזורי איסור בקרבה", m: "" }]);
      case "map": return one("יוצרים ארבע תמונות מפה…", "נוצרו ארבע תמונות מפה", "תמונות המפה");
      default: return [{ s: x.s, t: x.t, m: x.m }];
    }
  }
  async function run() {
    if (S.running) return;
    if (!window.ReqAuth.loggedIn()) { window.ReqAuth.show(); return; }
    setLayersHidden(false);   // ״הסתר שכבות״ הוא למסך בלבד: ההרצה מחזירה את כל השכבות למפה
    $("e_run").textContent = ""; lastFail = null;
    const inp0 = readInputs();
    const errs = C.validateInput(Object.assign({}, inp0, { siteName: inp0.siteName || "-" }), S.cfg);
    { const raw = $("coord").value.trim(); if (!inp0.area && raw && !C.parseCoordInput(raw)) errs.push({ field: "coord", msg: "הנ״צ שהוקלד אינו חוקי — תקנו אותו או בחרו נקודה במפה (אחרת הבדיקות היו רצות על הנקודה הקודמת)" }); }
    if (inp0.area) { locateRouteErrs(errs, inp0.area); const pend = routePendingErr(); if (pend) errs.push(pend); }   // נתיב: שגיאה עם מספר הנקודה (P) ושורה מסומנת; טקסט שהוקלד או הודבק ולא נקלט חוסם (כמו נ״צ לא חוקי במעגל)
    if (inp0.dateFrom && inp0.dateFrom < C.ilToday(new Date())) errs.push({ field: "dateFrom", msg: "תאריך ההתחלה כבר עבר" });
    showErrors(errs);
    if (errs.length) {
      setStatus("input", false, errs.map(e => e.msg).join(" · "));
      // ההודעה ליד כפתור ההרצה מפרטת אילו שדות (בטלפון הכפתור רחוק מהשדות), והמסך גולל ומתמקד בשדה הפגום הראשון. כאן בלבד, לא ב-showErrors: זו נקראת גם בעריכה רכה אחרי הרצה, וגלילה או מיקוד שם היו גונבים את המקלדת באמצע הקלדה
      const names = [...new Set(errs.map(e => FIELD_LABEL[e.field]).filter(Boolean))];
      $("e_run").textContent = "יש להשלים את השדות המסומנים" + (names.length ? " — חסר או שגוי: " + names.join(", ") : "") + ".";
      focusFirstError();
      return;
    }
    S.analysisStamp = null;   // ניתוח חדש בדרך: 'הניתוח ישן' אינו אמור לחסום את ההרצה שמתקנת אותו
    await checkSync();
    for (const k of ["a17", "sync", "agri", "notam"]) if (!(S.statuses[k] && S.statuses[k].ok)) { $("e_run").textContent = "ההרצה נעצרה — " + ({ a17: "אזורי איסור וגנים", sync: "סנכרון עם מפת החברים", agri: "מנחתים חקלאיים", notam: "נוטמים" })[k] + " אינם תקינים: " + (S.statuses[k] ? statusMsg(S.statuses[k]) : "ממתין") + (k === "sync" ? "" : ". רעננו את הדף."); return; }
    S.running = true; $("runBtn").disabled = true; syncRunLock();   // סוג האזור ועריכת הנתיב נעולים עד סוף ההרצה
    const steps = [
      { k: "osm_near", t: "מכשולים ותשתיות בסביבה (OpenStreetMap)" }, { k: "osm_far", t: "שדות תעופה, מנחתים וישובים (OpenStreetMap)" },
      { k: "osm_ext", t: "גבולות מדינה ושטחי טבע (OpenStreetMap)" }, { k: "reverse", t: "שם המקום (Nominatim)" },
      { k: "calc", t: "חישוב מרחקים ובדיקת א-17, רט״ג, מנחתים ונוטמים" }, { k: "map", t: "ארבע תמונות מפה עם רקע (תצ״א, מפת רחובות, הדמיה, מפת אזור)" }
    ].map(x => Object.assign(x, { s: "wait", m: "" }));
    // מנהל ומשתמש עם תצוגה מתקדמת רואים את הפירוט הטכני (שרתים, מקורות, אריחים); מבקש רגיל — ניסוח פשוט: מה נבדק ומה נמצא, בלי שמות מקורות
    const upd = () => progress(planned(steps));
    lastSteps = steps; lastFail = null;
    const st = (k, s, m, v) => { const x = steps.find(y => y.k === k); x.s = s; x.m = m || ""; x.v = v; upd(); };
    upd();
    // ניתוח חדש בדרך: בנייה שרצה על הניתוח הקודם הופכת למיושנת (buildSeq), ועריכה רכה שממתינה לא תפעל על תוצאה שנמחקת (clearTimeout) — ואז אין טיימר שיזרוק על S.res=null
    S.buildSeq++; S.building = false; clearTimeout(rebuildTimer); rebuildTimer = null; S.pending = false;
    const advPrev = { adv: S.adv, ack: S.advAck, key: S.advKey };   // ההודעות והאישורים של הניתוח הקודם: אישורים עוברים רק לאותה בקשה (ridKeyOf) ורק להודעה שלא השתנתה
    S.res = null; S.report = null; S.stale = false; S.staleWhy = ""; S.imgs = {}; S.imgSite = null; clearOutcome(); advClear();
    { const ck = areaKey(inp0); if (S.manualKey !== ck) { S.manual = []; S.manualKey = ck; } renderManual(); }   // הרשימה שעל המסך תמיד כמו S.manual (וכמו res.inp.manualItems שייבנה ממנה): איפוס שקט בלי רינדור השאיר ברשימה פריטים שנמחקו מהניתוח
    S.reviewAt = null; $("reviewOk").checked = false; S.statuses.review = { ok: false, msg: O.DECLARATION.gate };
    ["osm_near", "osm_far", "osm_ext", "map"].forEach(k => { S.statuses[k] = { ok: false, msg: "לא הושלם" }; });
    const data = { zones: S.data.zones, inpa: S.data.inpa, agri: S.data.agri, notams: S.data.notams, notamFetchedIso: S.data.notamFetchedIso };
    const q = inp0.area ? C.buildQueries(inp0.lat, inp0.lon, inp0.area.halfWidth, S.cfg, inp0.area) : C.buildQueries(inp0.lat, inp0.lon, inp0.radius, S.cfg);   // נתיב: around על הקו השבור כולו (lat/lon = העוגן, לשם המקום)
    const fetchOpts = { log: () => {}, maxAgeH: S.cfg.thresholds.osm_max_age_h };
    try {
      // שלוש השאילתות במקביל (מסונכרנות בהפרש קטן כדי לא להציף שרת אחד); כשל באחת מהן עוצר את ההכנה
      const qs = [["near", "near", "osm_near"], ["far", "far", "osm_far"], ["ext", "ext", "osm_ext"]];
      const roadP = (async () => { await wait(4500); try { data.road = (await C.overpass(inp0.area ? C.buildRoadQuery(inp0.lat, inp0.lon, inp0.area.halfWidth, inp0.area) : C.buildRoadQuery(inp0.lat, inp0.lon, inp0.radius), Object.assign({}, fetchOpts, { rounds: 1, timeoutMs: 45000 }))).data; } catch (e) { data.road = null; } })();   // במקביל לשלוש הראשונות; לא מוסיף סטטוס ולא נספר בהן
      const results = await Promise.allSettled(qs.map(([k, key, sk], i) => (async () => {
        await wait(i * 1500);
        try {
          const r = await C.overpass(q[k], fetchOpts); data[key] = r.data; st(sk, "ok", new URL(r.mirror).hostname + " · " + r.data.elements.length + " אלמנטים", r.data.elements.length);
          setStatus(sk, true, "");
        } catch (e) { st(sk, "no", e.message); setStatus(sk, false, e.message, { maint: true, adv: true, user: NOT_LOADED }); try { e.net = true; } catch (x) { /* סימון בלבד */ } throw e; }
      })()));
      const failed = results.find(r => r.status === "rejected");
      if (failed) throw failed.reason;
      await roadP;   // הכביש הקרוב ביותר — best-effort: כשל בו אינו מכשיל את הבדיקה (res.road נשאר null והתמונה בלי קו הכביש)
      try {
        const ctl = new AbortController(); setTimeout(() => ctl.abort(), 20000);
        const rr = await fetch("https://nominatim.openstreetmap.org/reverse?" + new URLSearchParams({ format: "jsonv2", lat: inp0.lat, lon: inp0.lon, zoom: 18, "accept-language": "he", addressdetails: 1 }), { signal: ctl.signal });
        if (!rr.ok) throw new Error("HTTP " + rr.status);
        data.reverse = await rr.json(); st("reverse", "ok", data.reverse.display_name || "", data.reverse.display_name || "");
      } catch (e) { data.reverse = null; st("reverse", "ok", "לא התקבל שם מ-Nominatim — השם נגזר משכבות OpenStreetMap או מהקלדה"); }
      if (advOn() && !S.data.airspace) await Promise.race([advLoadData(), wait(ADV_WAIT_MS)]);   // data/airspace.json (נטען ברקע מאז פתיחת הדף): עד 5 שניות, ואז ממשיכים בלעדיו — לעולם לא חוסם הרצה
      // שדות הסריקה (נקודה, רדיוס, גובה, מועדים) נלקחים מרגע הלחיצה — עליהם נשלפו נתוני OSM; שדות "רכים" (שם, מטרה, אנשי קשר, משתתפים, הערות) עשויים להשתנות בזמן ההרצה
      const inp = Object.assign(readInputs(), { lat: inp0.lat, lon: inp0.lon, radius: inp0.radius, heightM: inp0.heightM, dateFrom: inp0.dateFrom, dateTo: inp0.dateTo, timeFrom: inp0.timeFrom, timeTo: inp0.timeTo, manualItems: S.manual });
      if (inp0.area) { inp.area = inp0.area; delete inp.radius; } else delete inp.area;   // נתיב: האזור שנשלפו עליו נתוני OSM (לא מה שנקרא מחדש אחרי ההמתנות); אין radius. מעגל: בלי area (גם אם הטופס הוחלף לנתיב בזמן ההמתנה — נעול כעת, אך נשאר כהגנה)
      const res = C.analyze(inp, data, S.cfg, new Date());
      S.analysisStamp = { zonesHash: data.zones.dataHash, notamIso: data.notamFetchedIso };   // לפי הנתונים שהניתוח השתמש בהם, לא לפי מה שנטען בינתיים
      const prevAuto = S.autoSite;
      if (!inp.siteName || inp.siteName === prevAuto) { if (res.siteSuggestion) { $("siteName").value = res.siteSuggestion; S.autoSite = res.siteSuggestion; res.inp.siteName = res.siteSuggestion; } }
      const errs2 = C.validateInput(res.inp, S.cfg); showErrors(errs2);
      if (errs2.length) { setStatus("input", false, errs2.map(e => e.msg).join(" · ")); st("calc", "no", errs2.map(e => e.msg).join(" · ")); throw new Error("חסרים פרטים בטופס"); }
      setStatus("input", true, "");
      const age = res.notamAgeH;
      if (age == null || age > S.cfg.thresholds.notam_max_age_h) { setStatus("notam", false, age == null ? "לא ידוע מתי נמשכו הנוטמים" : "נתוני הנוטמים ישנים (" + Math.round(age) + " שעות; מרבי " + S.cfg.thresholds.notam_max_age_h + ")." + (isAdmin() ? " יש לרענן: GitHub → Actions → עדכון נוטמים יומי → Run workflow. אם הריצה נכשלת בגלל תעודת TLS של אתר רשות שדות התעופה — ממתינים לחידושה (אין לכבות אימות)." : " " + sup("אי אפשר להשלים בקשה עד שיתעדכנו — נסו שוב מאוחר יותר, ואם הבעיה נמשכת פנו לתמיכה."))); }   // ההוראה לרענן ב-GitHub מופנית למנהל בלבד
      else setStatus("notam", true, "");
      S.data.near = data.near; S.data.far = data.far; S.data.ext = data.ext; S.data.reverse = data.reverse;
      S.res = res; S.scanKey = scanKeyOf(inp0);
      soraUpdate();   // כרטיס נוהל הסיכונים מתעדכן מיד עם הניתוח החדש (בעבר רק ב-renderAll, אחרי בניית ההדמיות)
      advCompute(advPrev.key !== "" && advPrev.key === ridKeyOf(res.inp), advPrev);   // הודעות ותזכורות לידיעת המבקש; לא חוסם ולא נוגע במוכנות
      if (scanKey() !== S.scanKey) { S.stale = true; S.staleWhy = ""; }   // הטופס שונה בזמן ההרצה — הבקשה לא תסומן מוכנה
      partiesRebuild(data);   // ״דיווח לגורמים נוספים״: הרשימה מהניתוח הזה, ממוזגת עם הסימונים הקודמים של אותה בקשה (לא חוסמת דבר)
      st("calc", "ok", "נמצאו " + res.nearScan.items.length + " מכשולים/תשתיות עד פי 2 מ" + (res.area ? "הרוחב" : "הרדיוס") + " · " + (res.zones.inside.length + res.zones.near.length) + " אזורי איסור בקרבה", { obst: res.nearScan.items.length, zones: res.zones.inside.length + res.zones.near.length, route: !!res.area });
      await buildMapImage(steps, st);
      S.report = true;
      renderAll();
      $("resultsSec").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      lastFail = e; $("e_run").textContent = runFailText(e);
      if (S.res) { S.report = true; renderAll(); } else { $("resultsSec").style.display = "none"; }
    } finally { S.running = false; $("runBtn").disabled = false; syncRunLock(); }
  }
  // ארבע התמונות במקביל (aerial, street, overview, region); השער נסגר בהצלחה רק כשכולן עם רקע אמיתי ובלי קנבס "מזוהם".
  // "האחרון מנצח": כל בנייה לוכדת בתחילתה מספר רץ (S.buildSeq) ואת ניתוח הבקשה (res). תוצאה שהוחלפה — בבנייה חדשה יותר, בהרצה חדשה או בהוספה ידנית (res אחר) — נזרקת: היא אינה נוגעת
  // ב-S.imgs, בשם האתר שצויר (S.imgSite), בסטטוס map ובדגל ההמתנה. שם האתר נקבע ברגע הציור עצמו (ההמשך של render בלי מעבר בין משימות), לא ברגע שהבנייה מסתיימת.
  let lastBuild = null;
  async function buildMapImage(steps, st) {
    const res = S.res, seq = ++S.buildSeq;
    S.building = true; syncPending();
    const stale = () => seq !== S.buildSeq || res !== S.res;
    const job = (async () => {
      try {
        const out = await Promise.all(IMGS.map(m => M.render(res, m.opts).then(x => { x.site = (res.inp.siteName || "").trim(); return x; })));
        if (stale()) return false;
        const imgs = {}; IMGS.forEach((m, i) => { imgs[m.k] = out[i]; });
        const sites = [...new Set(out.map(x => x.site))];   // יותר משם אחד = השם שונה באמצע הציור; לא אמור לקרות (עריכה כזו מחליפה את הבנייה), ואם קרה — נכשל סגור
        S.imgs = imgs; S.imgSite = sites.length === 1 ? sites[0] : null;
        if (sites.length === 1 && out.every(x => x.background && !x.tainted)) { st && st("map", "ok", "הרקע נטען (" + imgs.aerial.tiles + " אריחים לתקריב)"); setStatus("map", true, ""); }
        else { const why = sites.length > 1 ? "שם האתר שונה בזמן ציור התמונות" : out.some(x => x.tainted) ? "הדפדפן חסם יצוא תמונה" : out.reduce((a, x) => a + x.failedTiles, 0) + " אריחי רקע לא נטענו"; st && st("map", "no", why); setStatus("map", false, why, MAP_FAIL); }
        return true;
      } catch (e) {
        if (stale()) return false;
        S.imgs = {}; S.imgSite = null; st && st("map", "no", e.message); setStatus("map", false, e.message, MAP_FAIL);
        return true;
      } finally { if (seq === S.buildSeq) { S.building = false; syncPending(); } }
    })();
    lastBuild = job;
    const applied = await job;
    // בניית ההרצה הוחלפה בעדכנית יותר: מחכים לה ומדווחים בהתקדמות את התוצאה שלה (שלב "תמונות" לא נשאר תלוי על "…")
    if (!applied && st) {
      let p = lastBuild;
      while (p && p !== job) { await p; if (lastBuild === p) break; p = lastBuild; }
      const m = S.statuses.map;
      st("map", m && m.ok ? "ok" : "no", m && m.ok ? "עודכן לפי השינוי האחרון בטופס" : (m && m.msg) || "");
    }
    return applied;
  }

  /* ---------- שינויי קלט אחרי הרצה ---------- */
  function onScanInputChange() {
    $("ftHint").textContent = isFinite(parseFloat($("height").value)) ? "= " + (parseFloat($("height").value) * C.M2FT).toFixed(1) + " רגל" : "";
    if (S.res && S.scanKey !== scanKey()) { S.stale = true; clearOutcome(); refreshGate(); }
  }
  // שדות "רכים": משנים את הטופס והדוח אך לא את הניתוח. כל שינוי בהם מבטל את תוצאות השמירה/השליחה (הם נכנסים ל-Word) ומרנדר את הדוח מחדש
  const SOFT_KEYS = ["siteName", "purpose", "aircraft", "vlos", "requesterName", "requesterPhone", "requesterOrg", "callsign", "registration", "contacts", "participants", "knownObstacles", "visitDate", "visitNotes"];
  function onSoftInputChange() {
    if (!S.res) return;
    clearOutcome();
    clearTimeout(rebuildTimer);
    const t = rebuildTimer = setTimeout(async () => {
      if (!S.res) { if (rebuildTimer === t) rebuildTimer = null; syncPending(); return; }   // הרצה חדשה אפסה את התוצאה אחרי העריכה (run מנקה את הטיימר; זו רשת ביטחון)
      try {
        const i = readInputs();
        SOFT_KEYS.forEach(k => { S.res.inp[k] = i[k]; });
        S.rev++;   // הערכים של הניתוח שונו במקום (res.inp): clearOutcome בתחילת העריכה קידם את S.rev כ-450 מ״ש קודם — גיבוי / ZIP / נוהל סיכונים שהתחילו בחלון הזה היו רואים אותה גרסה. זו הנקודה היחידה שמשנה את S.res.inp אחרי הרצה
        advCompute(true);   // קשר עין וכלי הטיס משנים את ההודעות; אישור נשמר רק להודעה שלא השתנתה
        const errs = C.validateInput(S.res.inp, S.cfg); showErrors(errs);
        setStatus("input", errs.length === 0, errs.map(e => e.msg).join(" · "));
        // התמונות תלויות רק בשם האתר (כותרת הקנבס): מציירים מחדש כששם האתר השתנה, כשהציור הקודם נכשל/חסר, או כשבנייה רצה כעת (ייתכן שצוירה עם שם ביניים — היא מוחלפת בעדכנית)
        const imgsOk = IMGS.every(m => S.imgs[m.k]) && S.statuses.map && S.statuses.map.ok;
        const building = S.scanKey === scanKey() && (S.building || !imgsOk || S.imgSite !== (S.res.inp.siteName || "").trim()) ? buildMapImage(null, null) : null;
        if (rebuildTimer === t) rebuildTimer = null;   // מכאן "ממתין" נגזר מהבנייה (S.building, שהתחילה מיד) — ובנייה מיושנת שעוד רצה לא תחזיק את השער סגור
        if (building) await building;
      } finally {
        if (rebuildTimer === t) rebuildTimer = null;
        if (S.res && !S.running) renderAll(); else { syncPending(); if (S.res) refreshGate(); }   // באמצע הרצה: run מרנדר בסיומה
      }
    }, 450);
    // בכל תו: הלחצנים ננעלים מיד (pending), אבל אזור השער והדוח אינם מרונדרים מחדש ואין באנר חדש (אלא אם שם האתר שונה — ההדמיות באמת ייבנו מחדש).
    // הרינדור, האימות והמייל קורים פעם אחת אחרי 450 מ״ש בלי הקלדה — כך הפריסה מעל תיבת ההקלדה לא זזה והמיקוד והסמן נשארים
    syncPending(); refreshGate({ quiet: true });
  }

  /* ---------- דיווח לגורמים נוספים (שלב ב׳, features.parties; הלוגיקה והעורך ב-js/partiesui.js) ---------- */
  // הוספה בלבד: דגל כבוי / מודול לא נטען / אין ניתוח עדכני ← כל הפונקציות כאן מחזירות ריק, והדף, ה-Word, המייל וקובץ נתוני הבקשה זהים לשלב א׳. כל כשל בתוספת נבלע — לעולם לא עוצר הרצה, שמירה או שליחה, ולעולם לא נוגע בשער (S.ready).
  // עריכה בעורך עוברת onSoftInputChange (clearOutcome, נעילת הלחצנים עד הרינדור מחדש, שמירה אוטומטית) — כמו כל שדה רך אחר; האחסון בדפדפן לפי המשתמש (PARTIES_KEY) כנוחות בלבד
  const PARTIES_KEY = "icd_req_parties_v1";
  const PUI = () => window.ReqPartiesUI || null;
  function partiesRebuild(data) { try { const U = PUI(); if (U && S.res) U.rebuild(S.res, data, S.cfg); } catch (e) { /* תוספת */ } }
  const partiesOpts = () => { try { const U = PUI(); return (U && S.res && U.modelOpts(S.res)) || {}; } catch (e) { return {}; } };
  // opts למייל (O.mail): הגורמים (parties) ו-sora = נוהל הסיכונים מצורף (אסימון החבילה אינו ריק; soraIn מאפשר לקבע את הערך לרגע פתיחת החלון). בלי שניהם — undefined, והמייל זהה לשלב א׳
  const mailOpts = soraIn => {
    try {
      const U = PUI(), p = (U && S.res && U.mailOpts(S.res)) || null, sora = !!S.res && (soraIn === undefined ? pkgNow() !== "" : !!soraIn);
      return p || sora ? Object.assign({}, p || {}, sora ? { sora: true } : {}) : undefined;
    } catch (e) { return undefined; }
  };
  const partiesRecord = () => { try { const U = PUI(); return (U && S.res && U.record(S.res)) || null; } catch (e) { return null; } };
  const partiesReset = () => { try { const U = PUI(); if (U) U.reset(); } catch (e) { /* תוספת */ } };
  // ״טופס תיאומים ואישורים למטיס״ (ReqParties.coordDoc → ReqDocx.buildSora): קובץ Word נפרד — בארכיון האישי (ZIP), בעץ הגיבוי, בהורדה מהעורך, ובתיקיית הבקשה בדרייב (persistToDrive) כדי שיהיה חלק מחבילת הבקשה. הוא שייך למטיס בלבד ולעולם אינו נשלח למשרד נוטאם:
  // לא ב-requestFiles, לא בטיוטת המייל (eml) ולא מוזכר בנוסח המייל. בתיקיית הבקשה הוא נשמר רק כשהשרת מדווח mailSkipsCoord (coordInFolder): השרת החדש מדלג עליו בשליחה, שרת ישן היה מצרף אותו למייל למשרד נוטאם
  // COORD_NAME: הסימן בסוף השם (לפני הסיומת) הוא החוזה מול השרת (Code.gs COORD_FILE_RE_) — לשנות רק יחד איתו. אורך השם הכולל נשאר מתחת לתקרת השרת לשם קובץ (ראו O.fileBase)
  const COORD_NAME = " — טופס תיאומים ואישורים.docx";
  const coordInFolder = () => { try { return !!(window.ReqAuth && window.ReqAuth.hasFeature && window.ReqAuth.hasFeature("mailSkipsCoord")); } catch (e) { return false; } };
  function coordInfo() {
    const inp = S.res.inp, res = S.res, route = !!res.area, si = soraInfo(), a = C.parseDate(inp.dateFrom);
    const day = n => { const t = new Date(Date.UTC(a.y, a.m - 1, a.d) - n * 86400000); return C.ddmmyyyy({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }); };
    return { site: si.site, when: si.when, date: a ? C.ddmmyyyy(a) : "", purpose: si.purpose, name: inp.requesterName || "", org: inp.requesterOrg || "", phone: inp.requesterPhone || "",
      place: route ? (res.area.kind === "poly" ? "פוליגון בשטח " + (res.area.flownM2 / 1e6).toFixed(2) + " קמ״ר" : "נתיב באורך " + C.fmtDist(res.area.lengthM)) : C.dmsLat(inp.lat) + " " + C.dmsLon(inp.lon),
      radius: route ? (res.area.kind === "poly" ? "מרווח " + res.R + " מ׳ מסביב לפוליגון" : "רוחב " + 2 * res.R + " מ׳ (" + res.R + " מ׳ מכל צד של הציר)") : "רדיוס " + res.R + " מ׳", height: "גובה עד " + C.trimNum(inp.heightM, 2) + " מ׳ מעל פני הקרקע",
      contactBy: a ? day(2) + " עד " + day(1) : "" };
  }
  async function coordFile() {
    try {
      const U = PUI(), P = window.ReqParties, D = window.ReqDocx;
      const rows = U && S.res ? U.rows(S.res) : null;
      if (!rows || !rows.length || !P || !P.coordDoc || !D || !D.buildSora) return null;
      const doc = P.coordDoc(rows, coordInfo()); if (!doc.count) return null;   // כל הגורמים סומנו ״אין צורך״ — אין טופס
      const bytes = await D.buildSora(doc, { creator: S.res.inp.requesterOrg || "" });
      return { name: baseName() + COORD_NAME, mime: DOCX_MIME, b64: bytesToB64(bytes), bytes };
    } catch (e) { return null; }
  }
  async function downloadCoord() {
    if (!authed() || !S.res) return;
    bkOfferClear();   // ניסיון הורדה חדש: הקישור הקודם נעלם
    const ctx = bkCtx(), f = await coordFile(); if (!f) return;
    await download(f.name, DOCX_MIME, new Blob([f.bytes], { type: DOCX_MIME }), ctx);
  }
  /* ---------- נוהל סיכונים לפי SORA 2.5 (features.sora; הלוגיקה והכרטיס ב-js/sora.js, js/soraui.js) ---------- */
  // הוספה בלבד: דגל כבוי / מודול לא נטען ← אין כרטיס ואין קובץ. נוהל הסיכונים הוא קובץ נפרד שנכנס לחבילת הבקשה כשהמבקש הכין ואישר אותו (והסימון ״לצרף לבקשה״ דולק): לא ב-requestFiles עצמו אלא מתווסף אליו ב-persistToDrive (תיקיית הבקשה בדרייב, ומשם השרת מצרף אותו למייל),
  // ב-ZIP האישי, בגיבוי ובטיוטת המייל. כל המקומות מקבלים את אותו קובץ מ-soraZipFile (גרסה אחת), והוא מתאים תמיד לגרסה הנוכחית של הבקשה: האישור בכרטיס תלוי ב-S.rev (שינוי בבקשה מבטל אותו מיד), ואסימון החבילה (pkgNow) נבדק לפני שימוש בקבצים שכבר נשמרו בדרייב. כשל בתוספת נבלע ולעולם לא עוצר הרצה, שמירה או שליחה
  const SUI = () => window.ReqSoraUI || null;
  const soraUpdate = () => { try { const U = SUI(); if (U && S.res) U.update(S.res); } catch (e) { /* תוספת */ } };
  const soraRefresh = () => { try { const U = SUI(); if (U && U.refresh) U.refresh(); } catch (e) { /* תוספת */ } };
  const soraReset = () => { try { const U = SUI(); if (U) U.reset(); } catch (e) { /* תוספת */ } };
  const soraZipFile = async () => { try { const U = SUI(); return (U && S.res && (await U.zipFile())) || null; } catch (e) { return null; } };
  // אסימון נוהל הסיכונים כרגע (סינכרוני, בלי תופעות לוואי): "" = הנוהל אינו בחבילה (לא הוכן / לא אושר / הסימון כבוי / הבקשה שונתה מאז האישור); אחרת אסימון התוכן, זהה ל-token של הקובץ ש-soraZipFile מחזיר
  const pkgNow = () => { try { const U = SUI(); return (U && S.res && window.ReqAuth && window.ReqAuth.loggedIn() && U.pkgToken && U.pkgToken()) || ""; } catch (e) { return ""; } };   // בלי authed(): הוא פותח את חלון ההתחברות
  // הכרטיס מדווח (H.pkg) בכל שינוי באסימון: אישור, הסרת סימון, ערך שהמבקש שינה או הצהרה — שינויים שאינם מקדמים את S.rev. הקבצים בדרייב ונוסח המייל כבר אינם של החבילה הנוכחית:
  // השמירה האוטומטית תחזור (אחרי שקט של AUTO_SLOW_MS, כמו עריכת גורמים), הקישור לפתיחת מייל מתעדכן, וחלון שליחה פתוח ננעל; שליחה בודקת את האסימון בעצמה (startSend), ולכן אין תלות בדיווח הזה לבטיחות
  function onSoraPkg(t) {
    t = typeof t === "string" ? t : "";
    if (t === S.pkg) return;
    S.pkg = t;
    if (!S.res || S.resetting) return;
    S.autoSlowUntil = Date.now() + AUTO_SLOW_MS + 5000;
    if (S.saved && S.saved.pkg !== t) { S.saved = null; const dm = $("driveMsg"); if (dm && !S.sending) { dm.textContent = ""; dm.className = "small"; } }   // הגרסה השמורה בדרייב אינה החבילה הנוכחית
    try { renderMailLink(); } catch (e) { /* תוספת */ }
    if (S.onStale) { if ($("sendProg")) S.onStale(); else S.onStale = null; }   // חלון שליחה פתוח: הנוסח והקבצים שבו אינם של החבילה הנוכחית
    scheduleAutoSave();
  }
  // רשומת גיבוי לקובץ של חבילה שנשמרת בדרייב: נוהל הסיכונים קשור לתוכן באסימון של הכרטיס (כמו ב-ZIP), שאר הקבצים באסימון הלחיצה (c.token)
  function bkEntry(f, sf, tok) {
    const isSora = !!sf && f === sf, tk = isSora && sf.token != null && String(sf.token) !== "" ? String(sf.token) : "";
    return { name: f.name, mime: f.mime, b64: f.b64, bound: isSora ? tk !== "" : true, token: isSora && tk !== "" ? "sora:" + tk + "@" + tok : undefined };
  }
  // ״גיבוי לפני הורדה״ לכרטיס נוהל הסיכונים (soraui.js קורא לו לפני H.download): files = [{name, mime, b64 | bytes | blob}], token = גרסת הנוהל אצלו; מחזיר {ok, message} (message בעברית, ריק בהצלחה) ולעולם לא זורק.
  // החוזה: token חייב להשתנות בכל שינוי בתוכן המסמך (בחירות, שינויי המטיס, מצב ההצהרה) — רק אז כפילות לפי אסימון (בלי גרסה נוספת על כל לחיצה). token ריק / חסר = גיבוב הבייטים (מסמך ששונה מועלה תמיד).
  // הצלחה מעניקה להורדה הבאה של אותם בייטים (שם+גודל+גיבוב) אישור — H.download לא יעלה אותם שוב. כבוי (features.backup=false) = ok בלי קריאה
  async function soraBackup(files, token) {
    bkOfferClear();   // הורדה חדשה של נוהל הסיכונים (H.backup בא לפני H.download): ״ההורדה לא התחילה?״ של הקובץ הקודם נעלם
    try {
      if (!bkOn()) return { ok: true, message: "" };
      const M = BKM(); if (!M) return { ok: false, message: bkText("no_module", NO_BK_MODULE) };
      const list = [];
      for (const f of Array.isArray(files) ? files : []) list.push(await M.normalize(f));
      if (!list.length) return { ok: false, message: bkText("bad_input", M.message("bad_input")) };
      const tk = token == null ? "" : String(token), c = bkCtx();
      c.token = "sora:" + tk + "@" + c.token;
      const r = await backupGate(list, c, { bound: tk !== "", abort: true, grant: true });
      return { ok: !!r.ok, message: r.ok ? "" : r.message };
    } catch (e) { const M = BKM(), c = e && e.code === "bad_input" ? "bad_input" : "internal"; return { ok: false, message: bkText(M ? c : "no_module", M ? M.message(c) : NO_BK_MODULE) }; }
  }
  function soraInfo() {
    const inp = S.res.inp, a = C.parseDate(inp.dateFrom), b = C.parseDate(inp.dateTo), win = S.res.sun && S.res.sun.length ? S.res.sun[0].start + "–" + S.res.sun[0].end : inp.timeFrom + "–" + inp.timeTo;
    const when = C.ddmmyyyy(a) + (inp.dateTo !== inp.dateFrom ? " עד " + C.ddmmyyyy(b) : "") + " · " + win + " (שעון מקומי)";
    return { site: inp.siteName || "", when, purpose: inp.purpose || "", org: inp.requesterOrg || "", requester: [inp.requesterName, inp.requesterOrg, inp.requesterPhone].filter(x => x && String(x).trim()).join(" · "),
      contacts: (inp.contacts || []).filter(c => c && (c.name || c.phone)).map(c => [c.name, c.phone].filter(Boolean).join(" ")).join("; ") };
  }
  /* ---------- הודעות ותזכורות לידיעת המבקש (features.advisories; הלוגיקה והנוסח ב-js/advisory.js, הנתונים ב-data/airspace.json) ---------- */
  // מידע בלבד: אינו שער ואינו חלק מההצהרה. לכל הודעה תיבה אופציונלית ״ראיתי / קיבלתי אישור״; הודעה שלא סומנה נרשמת בדף הבדיקות כ״לא אושר על ידי המבקש — באחריותו המלאה״ (בנייה: O.docxModel, advisories / advisoryAck).
  // לעולם לא נוגע ב-S.ready, ב-S.reviewAt, ב-O.DECLARATION וב-declarationRecord ולא חוסם שמירה / שליחה / הורדה: דגל כבוי / מודול חסר / אין הודעות / חישוב שנכשל ← אין פאנל ואין שורות (הדף זהה לגרסה בלי התוספת).
  // סימון תיבה = שינוי בבקשה (הוא נכנס ל-Word): clearOutcome (S.rev ו-bkToken מתקדמים — Word חדש יעלה לגיבוי, תוצאות שמירה / שליחה נמחקות והשמירה האוטומטית רואה עריכה), רינדור הפאנל והדוח; בלי חישוב מחדש ובלי נגיעה באישור הסקירה.
  // אחרי כל ניתוח / עריכה רכה: advCompute (carryAck — אישור נשמר רק להודעה שנוסחה לא השתנה, ורק לאותה בקשה: ridKeyOf). הבלוק בין BEGIN / END בלבד תלוי בתוכן הדף דרך שמות חופשיים — advisoryui.test.mjs מריץ אותו כמו שהוא
  // BEGIN advisories
  const ADV_ID = /^[A-Za-z0-9_.:-]{1,40}$/, ADV_FETCH_MS = 12000, ADV_WAIT_MS = 5000, ADV_RESP_LEAD = "אם לא תסמנו, ייכתב בבקשה:";   // שורת הקדמה קצרה מעל משפט האחריות (המשפט עצמו — #advResp — ללא שינוי); מודול ישן בלי TEXT.respLead => הקבוע
  // ReqAdvisory.CSS משתמש ב-var(--card,#fff) ובצבעי ברירת מחדל בהירים; הדף כהה (--panel-2 / --ink) — ההתאמה כאן, אחרי הסגנון של המודול
  const ADV_THEME = "#advBox .adv-panel{background:var(--panel-2);color:var(--ink);border-color:var(--line);margin:12px 0 0}#advBox .adv-panel h3{color:var(--amber)}#advBox .adv-tag,#advBox .adv-src,#advBox .adv-foot{color:var(--muted)}" +
    "#advBox .adv-ck{min-height:44px;cursor:pointer}#advBox .adv-ck input{width:22px;height:22px;flex:none;margin:0;accent-color:var(--amber)}#advBox .adv-text,#advBox .adv-title{overflow-wrap:anywhere}#advBox .adv-src>summary{min-height:40px;box-sizing:border-box;padding:11px 0;cursor:pointer}@media (pointer:coarse){#advBox .adv-src>summary{min-height:44px;padding:13px 0}}" +
    "#advBox .adv-item{display:flex;flex-wrap:wrap;align-items:center;column-gap:12px}#advBox .adv-item>*{flex:0 0 100%;min-width:0}#advBox .adv-item>details.adv-src:not([open]){flex:0 0 auto}#advBox .adv-item>details.adv-src:not([open])~.adv-ck{flex:0 1 auto;margin:0;margin-inline-start:auto}" +   // ״פירוט״ סגור ותיבת הסימון באותה שורה (שתי שורות של 44px זו מעל זו השאירו ~35px ריקים); פירוט פתוח — שורה מלאה והתיבה מתחתיו
    "#advBox .adv-resp-lead{margin:10px 0 0;font-size:13.5px;line-height:1.5;font-weight:600;color:var(--ink)}#advBox .adv-resp{margin:4px 0 0;font-size:13.5px;line-height:1.6;color:var(--ink);border:1px solid rgba(255,184,77,.65);border-radius:10px;padding:8px 12px;background:rgba(255,184,77,.12);overflow-wrap:anywhere}";
  const ADV = () => window.ReqAdvisory || null;
  function advOn() { try { const A = ADV(); return !!(A && typeof A.compute === "function" && A.enabled(S.cfg)); } catch (e) { return false; } }
  // data/airspace.json: נטען בנפרד מ-loadData ולא דרך setStatus — כשל בו לעולם לא חוסם הרצה או מוכנות (null ← ההודעה ״בדיקת המרחב האווירי לא בוצעה״); קריאה אחת בכל רגע
  // חתימת הכתובת ?adv= (ולא ?_= כמו כל משיכה אחרת): כרטיס נוהל הסיכונים (soraui) מושך את אותו קובץ רק אחרי הלחיצה, בחתימה ?_=, והבדיקות סופרות את משיכותיו בנפרד — שתי המשיכות בלתי תלויות, שתיהן no-store
  let advAirP = null;
  function advLoadData() {
    try {
      if (!advOn()) return Promise.resolve(null);
      if (S.data.airspace) return Promise.resolve(S.data.airspace);
      if (advAirP) return advAirP;
      const p = (async () => {
        let t = null;
        try {
          const ctl = typeof AbortController === "function" ? new AbortController() : null;
          if (ctl) t = setTimeout(() => ctl.abort(), ADV_FETCH_MS);
          const r = await fetch("../data/airspace.json?adv=" + Date.now(), ctl ? { cache: "no-store", signal: ctl.signal } : { cache: "no-store" });
          if (!r.ok) throw new Error("HTTP " + r.status);
          const d = await r.json();
          S.data.airspace = d && typeof d === "object" && !Array.isArray(d) ? d : null;
        } catch (e) { S.data.airspace = null; } finally { if (t) clearTimeout(t); }
        return S.data.airspace;
      })().then(v => { advAirP = null; return v; }, () => { advAirP = null; return null; });
      advAirP = p;
      return p;
    } catch (e) { return Promise.resolve(null); }
  }
  // חישוב ההודעות לניתוח הנוכחי. keep: אותה בקשה — אישורים נשמרים רק להודעות שלא השתנו (carryAck); אחרת מתחילים בלי אישורים. prev = {adv, ack} של הניתוח הקודם (ברירת מחדל: המצב הנוכחי). כל כשל ← רשימה ריקה, בשקט
  function advCompute(keep, prev) {
    try {
      const A = ADV();
      if (!S.res || !advOn()) { S.adv = []; S.advAck = {}; S.advKey = ""; return; }
      const z = S.data.zones, next = A.compute(S.res, S.data.airspace || null, S.cfg, { rules09: z && z.rules09 && z.rules09.rules, nowMs: Date.now() });
      const list = Array.isArray(next) ? next : [], p = prev || { adv: S.adv, ack: S.advAck };
      const ack = keep ? A.carryAck(Array.isArray(p.adv) ? p.adv : [], list, p.ack && typeof p.ack === "object" ? p.ack : {}) : {};
      S.advAck = A.pruneAck(list, ack); S.adv = list; S.advKey = ridKeyOf(S.res.inp);
    } catch (e) { S.adv = []; S.advAck = {}; S.advKey = ""; }
  }
  // #advBox בתוך כרטיס 5 (#advCard, index.html), מיד לפני כרטיס 6 (#declBox, ההצהרה): הסדר קבוע ב-HTML, ושום עורך אחר אינו מוסיף צמתים ביניהם (עורך ״דיווח לגורמים נוספים״ — כרטיס 9, אחרי ״הפקות״)
  const advClear = () => { S.adv = []; S.advAck = {}; S.advKey = ""; advRender(); };
  const advReset = () => { advClear(); const b = $("advBox"); if (b) { b.innerHTML = ""; b._k = ""; b.hidden = true; } };
  function advStyle() {
    try {
      if (document.getElementById("advStyle")) return;
      const A = ADV(), st = document.createElement("style"); st.id = "advStyle";
      st.textContent = String((A && A.CSS) || "") + ADV_THEME; document.head.appendChild(st);
    } catch (e) { /* עיצוב בלבד */ }
  }
  // הפאנל (A.html) ומשפט האחריות (A.summary().text — רק כשיש הודעה שלא סומנה) בתוך #advBox, מיד לפני ההצהרה: מחוץ ל-#declBox (שמונה בדיוק שלוש פסקאות). בלי הודעות הניתנות לאישור — #advBox ריק ומוסתר
  function advRender(force) {
    const box = $("advBox"); if (!box) return;
    let out = "";
    try {
      const A = ADV();
      if (S.res && !S.resetting && advOn() && Array.isArray(S.adv) && S.adv.length) {
        const html = String(A.html(S.adv, S.advAck, esc) || "");
        if (html) { const t = A.summary(S.adv, S.advAck, S.cfg).text; out = html + (t ? '<p class="adv-resp-lead">' + esc(String(A.TEXT && A.TEXT.respLead || ADV_RESP_LEAD)) + '</p><p class="adv-resp" id="advResp">' + esc(t) + "</p>" : ""); }
      }
    } catch (e) { out = ""; }
    if (!force && box._k === out && box.hidden === !out) return;
    let keep = null;
    try {
      const ae = document.activeElement, id = ae && ae.getAttribute && box.contains(ae) ? ae.getAttribute("data-adv") : null;
      keep = { f: id && ADV_ID.test(id) ? id : "", d: [...box.querySelectorAll("details")].map(d => !!d.open) };
    } catch (e) { keep = null; }
    box.innerHTML = out; box._k = out; box.hidden = !out;
    if (!out) return;
    advStyle();
    try {
      if (keep) {
        [...box.querySelectorAll("details")].forEach((d, i) => { if (keep.d[i]) d.open = true; });   // החלפת התוכן לא סוגרת ציטוט שנפתח; המיקוד נשאר על התיבה שסומנה
        if (keep.f) { const el = box.querySelector('input[data-adv="' + keep.f + '"]'); if (el && el.focus) el.focus(); }
      }
    } catch (e) { /* שימור מצב בלבד */ }
  }
  // אפשרויות ל-O.docxModel (מסך ו-Word, אותו אובייקט): בלי הודעות / דגל כבוי ← {} והמודל זהה לזה שבלי התוספת
  // שורת חריג SORA לדף הבדיקות (רק כשנעשתה בדיקת SORA עדכנית והתוצאה כתומה/אדומה); ריק בכל מקרה אחר, גם כשהכרטיס לא נטען
  const soraRows = () => { try { const U = SUI(); return (U && S.res && U.exceptionRows && U.exceptionRows()) || []; } catch (e) { return []; } };
  // חלק מאסימון הגיבוי (bkToken): תוכן שורת ה-SORA — Word שנבנה לפני בדיקת SORA לא יישאר ״עדכני״ אחריה. ריק כשאין שורה
  function soraTok() { const t = JSON.stringify(soraRows()); if (t === "[]") return ""; let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return "s" + (h >>> 0).toString(36); }
  const advOpts = () => { try { return advOn() && S.res && Array.isArray(S.adv) && S.adv.length ? { advisories: S.adv, advisoryAck: S.advAck } : {}; } catch (e) { return {}; } };
  // חלק מאסימון הגיבוי (bkToken): תוכן ההודעות והאישורים — גם נתיב ששכח clearOutcome לא יכנס לאותו אסימון עם Word שונה. ריק כשאין הודעות
  function advTok() {
    try { const A = ADV(); return A && advOn() && S.res && Array.isArray(S.adv) && S.adv.length ? A.signature(S.adv) + ":" + Object.keys(A.pruneAck(S.adv, S.advAck)).sort().join(",") : ""; } catch (e) { return ""; }
  }
  // סימון / ביטול סימון (מאזין אחד, delegation על #advBox). רק תיבה עם data-adv של הודעה שברשימה (לא ״__proto__״ ולא מזהה זר); שאר המצב — ללא שינוי: לא S.ready, לא S.reviewAt, לא ההצהרה
  function onAdvChange(ev) {
    try {
      const t = ev && ev.target, id = t && t.getAttribute ? t.getAttribute("data-adv") : null;
      if (id == null || !ADV_ID.test(id)) return;
      const A = ADV();
      if (!A || !S.res || S.resetting || S.running || !advOn() || !Array.isArray(S.adv) || !S.adv.some(x => x && x.id === id)) { advRender(true); return; }
      const ack = Object.assign({}, S.advAck);
      if (t.checked) ack[id] = true; else delete ack[id];
      const next = A.pruneAck(S.adv, ack);
      if (Object.keys(next).sort().join("|") === Object.keys(S.advAck).sort().join("|")) { advRender(true); return; }   // אין שינוי (הודעת מקור שאינה ניתנת לאישור, או אירוע כפול): לא מקדמים גרסה
      S.advAck = next;
    } catch (e) { try { advRender(true); } catch (x) { /* ignore */ } return; }
    clearOutcome();   // האישור נכנס ל-Word: הגרסה (S.rev) מתקדמת — תוצאות שמירה / שליחה נמחקות, Word חדש יעלה לגיבוי, והשמירה האוטומטית רואה עריכה
    advRender(true); renderReport(); soraRefresh(); scheduleAutoSave();
  }
  // END advisories
  /* ---------- הדוח ---------- */
  // הקישור ״פתח מייל״ ושורת הנושא: נבנים מנוסח המייל (O.mail), שתלוי גם בנוהל הסיכונים (sora) — לכן גם onSoraPkg קורא לו
  function renderMailLink() { const m = O.mail(S.res, S.cfg, withUpdate(mailOpts())); $("btnMail").href = m.mailto; $("mailInfo").textContent = "נושא: " + (m.subjectFull || m.subject); }
  function renderAll() { if (!S.res || S.resetting) return; S.report = true; refreshGate(); renderLimits(); renderMailLink(); advRender(); soraUpdate(); }
  // מגבלות המקורות הן כלי פנימי (תצוגה מתקדמת): למי שאין לו — התיבה מוסתרת (applyRole) וגם ריקה
  function renderLimits() { if (!isAdv()) { $("limits").innerHTML = ""; return; } $("limits").innerHTML = O.sourceNotes(S.res, S.data.zones ? { zones: S.data.zones, inpa: S.data.inpa } : {}, S.cfg).concat("זריחה ושקיעה לפי חישוב אסטרונומי לנקודה, לא לוח רשמי. ההתייחסות לגובה ולתנאים זהה ביום ובלילה.").map(x => "<li>" + esc(x) + "</li>").join(""); }
  const reportData = () => ({ zones: S.data.zones, inpa: S.data.inpa, agri: S.data.agri, notamFetchedIso: S.data.notamFetchedIso, near: S.data.near });
  const reviewText = () => O.reviewText(S.reviewAt);   // ״אישור סקירה אנושית״ בדף הבדיקות וב-Word: המבקש אישר את ההצהרה ב-<מועד> (הנוסח ב-output.js)
  // אפשרויות משותפות למסך ול-Word: שם ספק הרקע בכל תמונה (לכותרות), טקסט אישור הסקירה, והאם לכלול דף בדיקות
  function modelOpts(images) {
    const pn = {}; IMGS.forEach(m => { const x = S.imgs[m.k]; pn[m.k] = x ? ((M.PROVIDERS[x.provider] || {}).name || "") : ""; });
    const mo = { images: images || {}, providerName: (M.PROVIDERS.esri || {}).name || "", providerNames: pn, includeChecks: $("incChecks").checked, markChecks: true, exceptionsOnly: !window.__REQ_FULL_CHECKS, soraRows: soraRows(), review: reviewText(), draft: S.ready ? "" : "יש בדיקות שלא הושלמו", adv: isAdv() };   // adv: סעיף ההגשה במסך וב-Word לפי תצוגת המבקש (מלא / סיכום)
    mo.base = baseName();   // כותרת המסמך ב-Word נושאת את אותו שם בסיס כמו הקובץ (מבקש - מקום - תאריך הבקשה)
    return Object.assign(mo, partiesOpts(), advOpts());   // partiesOpts: עמוד ״דיווח לגורמים נוספים״ (ריק כשהדגל כבוי); advOpts: שורות ההודעות והתזכורות בדף הבדיקות — המסך וה-Word (אותו נתוני reportData) — ריק כשאין הודעות
  }
  // מבנה הדוח על המסך זהה לזה שב-Word: הכול נבנה מאותו מודל (O.docxModel) — טופס, ארבעה עמודי תמונה, ודף בדיקות עם כותרות סעיף ממוספרות ברצף
  function renderReport() {
    const res = S.res, cfg = S.cfg; if (!res || S.resetting) return;
    const data = reportData(), mdl = O.docxModel(res, data, cfg, modelOpts({})), draft = !S.ready;
    const rowsHtml = mdl.rows.map(r => "<tr" + (r.cls && /^[\w-]+$/.test(r.cls) ? " class='" + r.cls + "'" : "") + "><td class='k'>" + r.n + ". " + esc(r.label) + (r.sub ? "<small>" + esc(r.sub) + "</small>" : "") + "</td><td>" + r.html + "</td></tr>").join("");
    const draftBanner = draft ? "<div class='draft'>טיוטה — לא מוכן לשליחה: " + (S.stale ? "הנתונים השתנו מאז הרצת הבדיקות" : "יש בדיקות שלא הושלמו") + ".</div>" : "";
    const now = new Date();
    const p1 = "<div class='paper'>" + draftBanner + "<div class='hdr'><span>" + esc(mdl.title) + "</span><span>" + esc(mdl.subtitle) + "</span></div><table class='f'>" + rowsHtml + "</table>" +
      "<p style='margin-top:8px'>" + O.attachmentsLine() + "<br>*את הבקשה יש להגיש לכתובות המייל: <span dir='ltr'>" + esc(cfg.mail.to.join(", ")) + "</span></p>" +
      "<div class='foot'><span>" + esc(cfg.form) + "</span><span>הופק " + esc(now.toLocaleDateString("he-IL")) + "</span></div></div>";
    // ארבעה עמודי תמונה: תצ״א, מפת רחובות, מבט כללי (+ טבלת הפריטים) ומפת אזור. מקרא הצבעים מתחת לתצ״א הראשונה
    const imgOf = (m, alt) => m && m.dataUrl ? "<img class='mapimg' alt='" + alt + "' src='" + (m.jpegUrl || m.dataUrl) + "'>" : "<div class='draft'>התמונה לא נוצרה.</div>";
    const imgPage = (title, inner) => "<div class='paper'>" + draftBanner + "<div class='hdr'><span>" + esc(title) + "</span></div>" + inner + "</div>";
    const items = mdl.items.length ? "<h2>מכשולים, אתרים ותשתיות המסומנים במפה</h2><table class='t'><tr><th>#</th><th>מה</th><th>" + esc(mdl.itemsDistHead || "מרחק מהנקודה") + "</th><th>איפה</th></tr>" +
      mdl.items.map(i => "<tr><td>" + esc(i.n) + "</td><td>" + esc(i.title) + "</td><td>" + esc(i.dist) + "</td><td>" + esc(i.where) + "</td></tr>").join("") + "</table>" : "";
    const pImgs = imgPage(mdl.aerialTitle, imgOf(S.imgs.aerial, "תצ״א תקריב") + "<p class='muted' style='margin-top:6px'>" + esc(mdl.mapNote) + "</p>") +
      imgPage(mdl.streetTitle, imgOf(S.imgs.street, "מפת רחובות תקריב")) +
      imgPage(mdl.overviewTitle, imgOf(S.imgs.overview, "הדמיה וסימונים במבט כללי") + items) +
      imgPage(mdl.regionTitle, imgOf(S.imgs.region, "מפת אזור מרוחקת"));
    // דף בדיקות: כותרות סעיף ממוספרות במונה רץ — רק סעיפים שמוצגים
    let sec = 0;
    const secH = t => "<h2>" + (++sec) + ". " + esc(t) + "</h2>";
    const chk = mdl.checks.map((r, k) => "<tr><td>" + (k + 1) + "</td><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td><td>" + r[2] + "</td></tr>").join("");
    const cov = mdl.coverage;
    // covHtml פונקציה: המונה רץ לפי סדר ההצגה, ולכן כותרת הסעיף נוצרת רק במקומה בדף
    // "פריטים נוספים" היא תת-סעיף של המצאי: כותרת משנית "<מס' הסעיף>.1" (לא סעיף ממוספר נפרד, כדי שהמספור יישאר רצוף בלי חורים), כמו ב-Word
    const covHtml = () => { const h = secH("מצאי לפי קבוצות"), n = sec; return h + "<table class='t'><tr><th>קבוצה</th><th>נמצאו</th><th>בתוך הסגירה</th><th>בטבעת הכתומה</th><th>בקרבה</th></tr>" +
      cov.groups.map(g => "<tr><td>" + esc(g.group) + "</td><td>" + g.found + "</td><td>" + g.inside + "</td><td>" + g.ring + "</td><td>" + g.near + "</td></tr>").join("") + "</table>" +
      (cov.censusOnly.length ? "<h3>" + n + ".1 פריטים נוספים שנמצאו בקרבה ואינם בטופס</h3><p>" + cov.censusOnly.map(i => esc(i.title + " — " + i.dist)).join("; ") + (cov.censusMore ? "; ועוד " + cov.censusMore + " פריטים" : "") + ".</p>" : ""); };
    const dn = mdl.dayNight.map(r => "<tr>" + r.map(c => "<td>" + esc(c) + "</td>").join("") + "</tr>").join("");
    const rv = reviewText(), visitNote = O.visitNoteHtml(res);   // הערות המבקש / ממצאי סיור: HTML מוכן (escaped) או ""
    // חריגים בלבד (mdl.exceptionsOnly): בלי הנקודה, המצאי, יום/לילה וההגשה — רק שורות החריגים, הסתייגות כללית אחת ואישור הסקירה; בלי חריגים — שורה אחת ״אין ממצאים״ (ב-Word אין דף כלל)
    const hdr3 = "<div class='paper checks'><div class='hdr'><span>דף בדיקות</span><span>לא חלק מהטופס הרשמי</span></div>";
    const p3ex = !mdl.exceptionsOnly ? "" : hdr3 +
      (mdl.checksNone ? "<p><b>אין ממצאים.</b> לא נמצאו חריגים בבדיקות שהמערכת ביצעה.</p>" :
        (visitNote ? "<p>" + visitNote + "</p>" : "") +
        (chk ? secH(mdl.checksHead || "חריגים שנמצאו") + "<table class='t ck'><tr><th>#</th><th>בדיקה</th><th>מקור</th><th>תוצאה</th></tr>" + chk + "</table>" : "")) +
      "<p><b>" + esc(mdl.checksCaveat || "") + "</b></p>" +
      (!mdl.checksNone && rv ? secH("אישור סקירה אנושית") + "<p>" + esc(rv) + "</p>" : "") +
      "<div class='foot'><span>" + esc(mdl.footer) + "</span></div></div>";
    const p3 = mdl.exceptionsOnly ? "" : "<div class='paper checks'><div class='hdr'><span>דף בדיקות</span><span>לא חלק מהטופס הרשמי</span></div>" +
      secH(mdl.pointHeading || "הנקודה") + (res.area ? "<p>" + esc(mdl.checkPoint).replace(/\n/g, "<br>") + "</p>" : "<p><span dir='ltr'>" + esc(C.dmsLat(res.inp.lat) + " " + C.dmsLon(res.inp.lon)) + "</span> · ירוק: " + res.R + " מ׳ · כתום: עד " + 2 * res.R + " מ׳ · גובה " + C.trimNum(res.inp.heightM, 2) + " מ׳ (" + res.ft.toFixed(1) + " רגל)</p>") +
      (visitNote ? "<p>" + visitNote + "</p>" : "") +
      secH("הבדיקות שבוצעו") + "<table class='t ck'><tr><th>#</th><th>בדיקה</th><th>מקור</th><th>תוצאה</th></tr>" + chk + "</table>" + covHtml() +
      (dn ? secH("יום ולילה בחלון הפעילות") + "<table class='t'><tr>" + mdl.dayNightHead.map(h => "<th>" + esc(h) + "</th>").join("") + "</tr>" + dn + "</table>" : "") +
      secH(mdl.submissionHead) + (mdl.summary ? "<ul>" + mdl.summary.map(l => "<li>" + l + "</li>").join("") + "</ul>" : "<p>" + mdl.submission + "</p>") +   // סיכום בנקודות (בלי תצוגה מתקדמת) או הנוסח המלא
      (rv ? secH("אישור סקירה אנושית") + "<p>" + esc(rv) + "</p>" : "") +
      "<div class='foot'><span>" + esc(mdl.footer) + "</span></div></div>";
    $("report").className = $("incChecks").checked ? "" : "nochecks";
    S.reportDraft = draft;   // הדוח נבנה עכשיו מהמצב הנוכחי: markReportDraft (בסוף refreshGate) מסיר את pendDraft
    $("report").innerHTML = p1 + pImgs + (mdl.parties ? O.partiesHtml(mdl.parties) : "") + (mdl.exceptionsOnly ? p3ex : p3);   // עמוד ״דיווח לגורמים נוספים״ אחרי התמונות ולפני דף הבדיקות; אינו מושפע מ-nochecks
    const style = document.getElementById("nochecksStyle") || Object.assign(document.createElement("style"), { id: "nochecksStyle" });
    style.textContent = ".nochecks .paper.checks{display:none !important}"; document.head.appendChild(style);
    S.reportHtml = true;
    markReportDraft();
  }

  /* ---------- תוספות ידניות ואישור סקירה ---------- */
  function renderManual() {
    $("manualList").innerHTML = S.manual.length ? S.manual.map((m, i) => '<li>' + esc(m.name) + (m.heightM ? " · גובה " + m.heightM + " מ׳" : "") + ' <span class="hint" dir="ltr">(' + m.lat.toFixed(6) + ", " + m.lon.toFixed(6) + ')</span> <button type="button" data-del="' + i + '" style="min-height:28px;padding:2px 10px;font-size:12px">הסר</button></li>').join("") : '<li class="hint">לא הוזנו תוספות.</li>';
    $("manualList").querySelectorAll("[data-del]").forEach(b => b.onclick = () => { S.manual.splice(+b.dataset.del, 1); reanalyze(); });
  }
  async function reanalyze() {
    renderManual();
    if (!S.res) return;
    const inp = Object.assign({}, S.res.inp, { manualItems: S.manual });
    const data = { zones: S.data.zones, inpa: S.data.inpa, agri: S.data.agri, notams: S.data.notams, notamFetchedIso: S.data.notamFetchedIso, near: S.data.near, far: S.data.far, ext: S.data.ext, reverse: S.data.reverse };
    const prev = S.res; S.res = C.analyze(inp, data, S.cfg, new Date());
    soraUpdate(); advCompute(true);   // אותה בקשה: הכרטיס מקבל את הניתוח החדש מיד, ואישורי ההודעות נשמרים להודעה שלא השתנתה
    S.analysisStamp = { zonesHash: data.zones.dataHash, notamIso: data.notamFetchedIso };
    partiesRebuild(data);   // אותה בקשה (אותה נקודה ואותם מועדים): הסימונים והגורמים הידניים נשמרים
    S.reviewAt = null; $("reviewOk").checked = false; S.statuses.review = { ok: false, msg: "הרשימה השתנתה — " + O.DECLARATION.gate + " מחדש" }; clearOutcome();
    const building = buildMapImage(null, null);   // מתחילה מיד ומסמנת "ממתין" (נגזר מהבנייה הרצה ומטיימר עריכה, לא מדגל שבנייה מיושנת מאפסת)
    refreshGate();
    try { await building; } finally { renderAll(); }
  }
  function addManual() {
    const name = $("mName").value.trim(), c = C.parseCoordInput($("mCoord").value), h = parseFloat($("mHeight").value);
    $("e_manual").textContent = "";
    if (!name) { $("e_manual").textContent = "יש להזין שם או תיאור."; return; }
    if (!c) { $("e_manual").textContent = "יש להזין נ״צ (או ללחוץ ״בחר מיקום מהמפה״)."; return; }
    S.manual.push({ name, lat: c.lat, lon: c.lon, heightM: isFinite(h) && h > 0 ? h : null });
    $("mName").value = ""; $("mCoord").value = ""; $("mHeight").value = "";
    reanalyze();
  }
  function onReviewChange() {
    clearOutcome();   // נוסח אישור הסקירה נכנס לקובץ ה-Word, ולכן הגרסה השמורה בדרייב כבר לא תואמת
    S.reviewAt = $("reviewOk").checked ? new Date() : null;
    setStatus("review", $("reviewOk").checked, $("reviewOk").checked ? "" : O.DECLARATION.gate);
  }

  /* ---------- הורדות והעתקה ---------- */
  // כל הפקה/העתקה/הדפסה/מחיקה בודקת התחברות בעצמה — בנוסף לנעילת הדף (inert), לכפתורים המושבתים ולאיפוס בהתנתקות: הפעלה במקלדת, תוכנתית או בטכנולוגיה מסייעת בלי סשן תקף לא עושה דבר ומציגה את מסך הכניסה
  const authed = () => { const A = window.ReqAuth; if (A && A.loggedIn()) return true; try { A && A.show(); } catch (e) { /* ignore */ } return false; };
  /* ---------- גיבוי מלא בדרייב (features.backup; הלוגיקה ב-js/backup.js, חוזה השרת backupFile ב-Code.gs) ---------- */
  // כל קובץ שהדף בונה (Word, KML, ארבע התמונות, נתוני הבקשה, ZIP, נוהל סיכונים, דוח בדיקה חוזרת) נשמר גם בעץ גיבוי נפרד בשרת — לפני שההורדה מתחילה (download), ובשמירה בדרייב מיד אחרי כל saveFile.
  // כשל גיבוי = אין הורדה והודעה בעברית בשורת הסטטוס (#driveMsg) / שגיאת שמירה (נכשל סגור, גם בשרת שטרם עודכן: bad_action). config.json → features.backup === false: אין קריאות ואין חסימה (מנוף חזרה); בלי מודול ReqBackup והדגל פעיל — נכשל סגור.
  const BKM = () => window.ReqBackup || null;
  const bkOn = () => !(S.cfg && S.cfg.features && S.cfg.features.backup === false);
  const NO_BK_MODULE = "מודול הגיבוי לא נטען — רעננו את הדף (Ctrl+F5) ונסו שוב; אם זה חוזר, פנו לתמיכה.";
  // הודעות גיבוי: מנהל / תצוגה מתקדמת (isAdv) — ההודעה המדויקת; נרשם רגיל — שורה ניטרלית אחת (ReqBackup.userMessage: ״לא ניתן להוריד כרגע — נסו שוב בעוד כמה דקות; אם הבעיה נמשכת פנו לתמיכה.״), בלי ״גיבוי / דרייב / מודול / השרת טרם עודכן / Ctrl+F5״.
  // הודעות שאומרות מתי לנסות שוב (מגבלות) זהות לכולם. המודול חסר (אין ReqBackup): שורת הרענון הניטרלית הקבועה. הכשל הוא תמיד כשל סגור — רק הנוסח משתנה
  const BK_NEUTRAL_NOMOD = "לא ניתן להוריד כרגע — רעננו את הדף ונסו שוב; אם הבעיה נמשכת פנו לתמיכה.";
  const bkText = (code, precise) => { const M = BKM(); return sup(isAdv() ? precise : (M && M.userMessage ? M.userMessage(code) : BK_NEUTRAL_NOMOD)); };
  // הטקסט שמוצג בזמן ההכנה, ושורת ״הבקשה שונתה״ (בלי המילה ״גיבוי״ לנרשם רגיל)
  const bkWork = () => isAdv() ? "מגבה בדרייב…" : "מכין את הקובץ…";
  const bkChanged = what => "הבקשה שונתה בזמן " + (isAdv() ? "הגיבוי" : "ההכנה") + " — לחצו שוב על " + what + ".";
  // כשל שמוצג אחרי הקידומת ״הקובץ לא הורד. ״ (וכד׳): לנרשם רגיל ההודעה הניטרלית כבר פותחת ב״לא ניתן להוריד״, ולכן הקידומת נשמטת (בלי חזרה); בהדפסה היא נשארת
  const bkLine = (pre, msg, keep) => (!keep && !isAdv() && msg.indexOf("לא ניתן להוריד") === 0) ? msg : pre + msg;
  let bkInst = null;
  const bkLedger = new Map();   // "<מזהה>|<שם>|<בייטים>" ← {rev, sha}: אישור להורדה אחת של קובץ שכבר גובה במפורש (נוהל סיכונים: sha = גיבוב הבייטים שגובו, ההורדה חייבת להתאים אליו; ZIP: sha=null, אישור באותו רגע בלי await) — download() לא מגבה אותו שוב
  const bkBusy = new Set();     // הורדות בעיצומו של גיבוי: לחיצה כפולה על אותו קובץ לא מורידה פעמיים
  const DL_RETRY_MS = 60000;    // כמה זמן מוצג ״ההורדה לא התחילה? לחצו כאן״ אחרי הורדה (config.json → download_retry_ms, אופציונלי)
  // מזהה הבקשה היחיד של הדף: ההורדות, שמירת הדרייב, השליחה והגיבוי משתמשים באותו מזהה (בקשה אחת = תיקיית בקשה אחת + תיקיית גיבוי אחת). מפתח הבקשה: מקום, תאריכים ובנתיב גם הנקודות — בקשה אחרת = מזהה חדש (כדי לא לדרוס אותה בדרייב)
  const ridKeyOf = i0 => i0.area ? JSON.stringify([i0.lat, i0.lon, i0.dateFrom, i0.dateTo, i0.area.pts].concat(i0.area.cuts && i0.area.cuts.length ? [i0.area.cuts] : i0.area.starts && i0.area.starts.length ? [i0.area.starts] : [])) : JSON.stringify([i0.lat, i0.lon, i0.dateFrom, i0.dateTo]);
  // שם המבקש ותאריך תחילת הבקשה של תיקיית הגיבוי (S.bk) והאישורים להורדה (bkLedger) נשמרים יחד עם המזהה שאליו נקבעו: מי שמחליף את S.rid (בקשה חדשה, איפוס, התנתקות, ״כבר נשלחה״) לא צריך לאפס דבר — נקבע מחדש בשימוש הראשון במזהה החדש
  const bkKey = (rid, name, size) => rid + "|" + name + "|" + size;
  // שם הבסיס של כל קובץ ותיקייה: "<שם המבקש> - <מקום> - <תאריך הבקשה dd.mm.yy>" (O.fileBase). שם המבקש: השדה ״שם המבקש״ בטופס, ובלעדיו שם החשבון המחובר (בלי החלק שאחרי @), ובלעדיו ״ללא שם״.
  // המקום: ״ישוב / אתר״ (גם בנתיב — שדה אחד). התאריך: יום עריכת הבקשה (היום בשעון ישראל), לא יום הפעילות — נקבע פעם אחת לכל מזהה בקשה (S.bk.day), ולכן שמירה חוזרת של אותה בקשה (גם למחרת) נשארת באותה תיקייה ובאותם שמות קבצים
  const formName = () => ($("reqName") ? $("reqName").value : "");
  const bkLogin = () => { try { return String(window.ReqAuth.user_() || ""); } catch (e) { return ""; } };
  // החלקים לתיקיית הגיבוי של מזהה חדש: השם, המקום והיום ברגע השימוש הראשון במזהה (השרת מנקה ומוסיף שוב את החשבון אם השם נשאר ריק)
  function bkFresh() { const day = C.ilToday(new Date()), p = O.baseParts(S.res, { who: formName(), login: bkLogin(), day }); return { who: p.who, place: p.place, day }; }
  function ensureRid() {
    const i0 = S.res && S.res.inp;
    if (!i0) return S.rid || "";
    const key = ridKeyOf(i0);
    if (!S.rid || (S.ridKey && S.ridKey !== key)) S.rid = newRid();
    S.ridKey = key;
    if (!S.bk || S.bk.rid !== S.rid) S.bk = Object.assign({ rid: S.rid }, bkFresh());   // קבועים לכל מזהה: עריכת שם המבקש או המקום אחר כך לא מפצלת את הגיבוי; תאריך = יום תחילת הבקשה בשעון ישראל
    return S.rid;
  }
  const renewRid = () => { S.rid = newRid(); S.ridKey = ""; return ensureRid(); };
  function bkGet() {
    const M = BKM(); if (!M) return null;
    // כל הקוראים ב-ui.js מוסרים ctx.rid / who / day (נקבעו בלחיצה); ensureRid כאן הוא רשת ביטחון שאינה מטביעה מזהה חדש
    if (!bkInst) bkInst = M.create({ call: (a, p) => window.ReqAuth.call(a, p), ensureRid: () => S.rid || "", who: () => S.bk && S.bk.rid === S.rid ? S.bk.who : "", place: () => S.bk && S.bk.rid === S.rid ? S.bk.place : "", day: () => S.bk && S.bk.rid === S.rid ? S.bk.day : "", enabled: bkOn, timeoutMs: S.cfg && S.cfg.backup_timeout_ms });
    return bkInst;
  }
  function bkReset() { if (bkInst) bkInst.reset(); bkLedger.clear(); bkBusy.clear(); bkOfferClear(); S.bk = null; S.bkMsg = ""; }
  // אסימון גרסה: ה-Word אינו דטרמיניסטי (חותמת זמן), ולכן קובץ שכבר גובה לא מועלה שוב רק כשהבקשה לא השתנתה — S.rev (כל עריכה), בניית התמונות מחדש, מוכנות, דף בדיקות ותצוגה מתקדמת (משנים את תוכן ה-Word).
  // האסימון נלקח ברגע הלחיצה, לפני שהקובץ נבנה (bkCtx), ולכן הוא קשור לתוכן: בנייה ששונתה באמצע נתפסת בבדיקת S.rev. קורא שלא לקח אותו בלחיצה (H.download של כרטיס ישן) מגובה לפי גיבוב הבייטים בפועל
  const bkToken = () => [S.rev, S.buildSeq, S.ready ? 1 : 0, $("incChecks") && $("incChecks").checked ? 1 : 0, isAdv() ? 1 : 0, advTok(), soraTok()].join(".");
  // הקשר הגיבוי של פעולה: נלקח ברגע הלחיצה / תחילת השמירה — מזהה הבקשה, שם המבקש והיום (ensureRid קובע אותם בשימוש הראשון במזהה), גרסת הבקשה, התוצאה והאסימון.
  // ההעלאה שבתור שולחת אותם כפי שנקבעו (backup.js לא קורא ל-ensureRid), ולכן בקשה שהוחלפה בינתיים לא מושכת אחריה קבצים של הקודמת ולא מטביעה מזהה חדש
  function bkCtx() {
    const rid = ensureRid(), f = S.bk && S.bk.rid === rid ? S.bk : bkFresh();
    return { rid, who: f.who, place: f.place, day: f.day, rev: S.rev, res: S.res, token: bkToken() };
  }
  const bkStale = c => () => S.rev !== c.rev || S.res !== c.res;   // הבקשה שונתה מאז הלחיצה: העלאה שבתור מדולגת, וההורדה אינה מתבצעת
  // עדיין אותה בקשה (אותו מזהה ואותו מפתח מקום ותאריכים) — רק אז מותר להחליף את המזהה של הדף בשם הקובץ של הפעולה (bad_day, already_sent); אחרת היינו דורסים את המזהה של הבקשה החדשה
  const bkSameReq = c => !!S.res && !!c.res && S.rid === c.rid && ridKeyOf(S.res.inp) === ridKeyOf(c.res.inp);
  function bkShow(text, err) { const out = $("driveMsg"); if (!out) return; out.className = err ? "small err" : "small"; out.textContent = text; S.bkMsg = text; }
  // הערה אופציונלית (config.json → backup_notice: מחרוזת לא ריקה) — שורה קטנה אחת מתחת לשורת הכפתורים של כרטיס ״הפקות״, ורק שם. טקסט בלבד (textContent), עד 200 תווים; חסר / ריק / לא מחרוזת = אין אלמנט
  function bkNoticeRender() {
    const host = $("actions"); if (!host) return;
    const raw = S.cfg && typeof S.cfg.backup_notice === "string" ? S.cfg.backup_notice : "", t = Array.from(raw.replace(/\s+/g, " ").trim()).slice(0, 200).join("");
    let el = $("bkNotice");
    if (!t) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("p"); el.id = "bkNotice"; el.className = "small"; el.setAttribute("dir", "auto"); const row = host.querySelector(".row"); if (row && row.parentNode === host) row.insertAdjacentElement("afterend", el); else host.appendChild(el); }
    el.textContent = t;
  }
  function bkClear() { const out = $("driveMsg"); if (out && S.bkMsg && out.textContent === S.bkMsg) { out.className = "small"; out.textContent = ""; } S.bkMsg = ""; }
  // הורדה בפועל בדפדפן (a.click). ״ההורדה לא התחילה?״ מפעיל אותה שוב מאותו Blob — בלחיצת משתמש (מחוות משתמש), ולכן עובד גם ב-iOS Safari שמפיל a.click() אסינכרוני אחרי גיבוי ארוך
  function startDownload(b, name) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  function bkOfferClear() { const o = S.bkOffer; if (!o) return; clearTimeout(o.timer); try { o.el.remove(); } catch (e) { /* ignore */ } S.bkOffer = null; }
  // אחרי הורדה מוצלחת שעברה את שער הגיבוי: קישור קטן באזור הסטטוס (#dlRetry, מיד אחרי #driveMsg) לכ-60 שניות. הגיבוי כבר בוצע — הקישור רק מוריד שוב את אותו קובץ, בלי גיבוי נוסף
  function bkOffer(b, name) {
    bkOfferClear();
    const host = $("driveMsg"); if (!host || !host.parentNode) return;
    const el = document.createElement("p"); el.id = "dlRetry"; el.className = "small"; el.setAttribute("role", "status");
    const a = document.createElement("a"); a.href = "#"; a.textContent = "ההורדה לא התחילה? לחצו כאן";
    a.addEventListener("click", ev => { ev.preventDefault(); if (authed()) startDownload(b, name); });
    el.appendChild(a); host.insertAdjacentElement("afterend", el);
    const ms = S.cfg && typeof S.cfg.download_retry_ms === "number" && S.cfg.download_retry_ms > 0 ? S.cfg.download_retry_ms : DL_RETRY_MS;
    S.bkOffer = { el, timer: setTimeout(bkOfferClear, ms) };
  }
  // מגבה קבצים ({name,mime,b64[,token,bound]}) לפני פעולה: מחזיר {ok, message} ולעולם לא זורק. c = bkCtx() (המזהה, השם והיום כפי שנקבעו בלחיצה).
  // o.bound: האסימון c.token קשור לתוכן (נלקח בלחיצה לפני הבנייה) — אחרת מפתח הכפילות הוא גיבוב SHA-256 של הבייטים בפועל (מסמך ששונה מועלה תמיד).
  // o.abort: אם הבקשה השתנתה בזמן שההעלאה חיכתה בתור — היא מדולגת (superseded). o.grant: אישור להורדה אחת של כל קובץ (שם+גודל+גיבוב), כדי ש-download() לא יעלה אותו שוב.
  // bad_day: רק כשהדף נשאר פתוח מעבר לחצות (היום שנקבע בלחיצה שונה מהיום עכשיו) — מזהה חדש (תיקיית גיבוי חדשה) וניסיון אחד נוסף. שעון מכשיר שגוי (אותו יום) לא מסובב מזהה: ההודעה מבקשת לבדוק את תאריך המכשיר
  async function backupGate(files, c, o) {
    o = o || {};
    if (!bkOn()) return { ok: true, off: true };
    const bk = bkGet();
    if (!bk) return { ok: false, error: "no_module", message: bkText("no_module", NO_BK_MODULE) };
    const ctx = () => ({ rid: c.rid, who: c.who, place: c.place, day: c.day, bound: !!o.bound, abort: o.abort ? bkStale(c) : undefined });
    let r;
    try {
      r = await bk.backupFiles(files, c.token, ctx());
      if (!r.ok && r.error === "bad_day" && bkSameReq(c) && c.day !== C.ilToday(new Date())) {
        renewRid(); const b = S.bk; c.rid = b.rid; c.who = b.who; c.place = b.place; c.day = b.day;   // אותו הקשר (גם השמירה שבעיצומה ממשיכה במזהה החדש)
        r = await bk.backupFiles(files, c.token, ctx());
      }
    } catch (e) { r = { ok: false, error: "internal", message: BKM().GENERIC }; }
    if (!r.ok) return { ok: false, error: r.error, message: r.error === "superseded" ? (isAdv() ? r.message : BKM().userMessage("superseded")) : bkText(r.reason || r.error, r.message), failed: r.failed || [] };
    if (o.grant) for (const f of files) { const h = await BKM().sha256B64(f.b64); if (h) bkLedger.set(bkKey(c.rid, f.name, BKM().b64Bytes(f.b64)), { rev: c.rev, sha: h }); }   // בלי גיבוב (אין crypto.subtle) אין אישור — ההורדה תגבה בעצמה
    return { ok: true, count: r.count, uploaded: r.uploaded };
  }
  // ההורדה בפועל היא תמיד אחרי גיבוי מוצלח של אותם בייטים (נכשל סגור) — נקודת המעבר היחידה של כל קובץ שיורד למכשיר: Word, KML, תמונות, ZIP (תוכנו מגובה קודם; ראו downloadZip) וכן נוהל הסיכונים (soraui: H.download, אחרי H.backup).
  // ctx = bkCtx() שנלקח בלחיצה, לפני בניית הקובץ — רק קורא שמוסר אותו מוכיח שהאסימון קשור לתוכן (Word, KML, תמונות). בלעדיו (H.download של כרטיס ישן, ללא H.backup) — המזהה נקבע עכשיו והכפילות לפי גיבוב הבייטים: מסמך ששונה מגובה תמיד.
  // מחזיר true רק כשההורדה התחילה
  async function download(name, mime, data, ctx) {
    if (!authed() || !S.res) return false;
    bkOfferClear();   // ניסיון הורדה חדש: ״ההורדה לא התחילה?״ של הניסיון הקודם נעלם מיד (גם כשהניסיון הזה ייכשל בגיבוי) — לא נשאר קישור להורדה ישנה ליד הודעת שגיאה
    const b = data instanceof Blob ? data : new Blob([data], { type: mime });
    if (bkOn()) {
      const c = ctx || bkCtx(), k = bkKey(c.rid, name, b.size), t = bkLedger.get(k);
      let granted = false;
      if (t) {   // אישור שניתן קודם (H.backup של נוהל הסיכונים / ה-ZIP): חד-פעמי, תקף רק לאותה גרסת בקשה, ולאותם בייטים בדיוק (גיבוב) — מסמך אחר בשם ובגודל זהים לא עובר
        bkLedger.delete(k);
        if (t.rev === S.rev) {
          if (t.sha === null) granted = true;
          else { try { granted = (await BKM().sha256B64(bytesToB64(new Uint8Array(await b.arrayBuffer())))) === t.sha && t.rev === S.rev; } catch (e) { granted = false; } }
        }
      }
      if (!granted) {
        if (bkBusy.has(k)) return false;
        bkBusy.add(k);
        try {
          if (!S.sending) bkShow(bkWork(), false);
          const f = { name, mime, b64: bytesToB64(new Uint8Array(await b.arrayBuffer())) };
          const g = await backupGate([f], c, { bound: !!ctx, abort: true });
          if (!g.ok) { bkShow(bkLine("הקובץ לא הורד. ", g.message), true); return false; }
          if (S.rev !== c.rev || S.res !== c.res) { bkShow(bkChanged("ההורדה"), true); return false; }
          bkClear();
        } catch (e) { bkShow(bkLine("הקובץ לא הורד. ", bkText(BKM() ? "internal" : "no_module", BKM() ? BKM().GENERIC : NO_BK_MODULE)), true); return false; }
        finally { bkBusy.delete(k); }
      }
      startDownload(b, name); bkOffer(b, name);
      return true;
    }
    startDownload(b, name);
    return true;
  }
  // שם הבסיס של הבקשה הנוכחית (ראו bkFresh): שם המבקש החי מהטופס (ובלעדיו מה שנקבע למזהה), המקום החי, והתאריך שנקבע למזהה
  function baseName() { const b = S.rid && S.bk && S.bk.rid === S.rid ? S.bk : null; return O.fileBase(S.res, { who: formName(), login: b ? b.who : bkLogin(), day: b ? b.day : C.ilToday(new Date()) }); }
  const rawB64ToBytes = t => { const bin = atob(t), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; };
  const b64ToBytes = u => rawB64ToBytes(u.split(",")[1]);
  async function docxBytes() {
    const img = m => m && m.jpegUrl ? { bytes: b64ToBytes(m.jpegUrl), w: m.canvas.width, h: m.canvas.height } : null;
    const images = {}; IMGS.forEach(m => { images[m.k] = img(S.imgs[m.k]); });
    return window.ReqDocx.build(O.docxModel(S.res, reportData(), S.cfg, modelOpts(images)));
  }
  const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const mimeOf = n => /\.docx$/.test(n) ? DOCX_MIME : /\.kml$/.test(n) ? "application/vnd.google-earth.kml+xml" : /\.png$/.test(n) ? "image/png" : /\.jpe?g$/.test(n) ? "image/jpeg" : /\.json$/.test(n) ? "application/json" : "application/octet-stream";   // סוג הקובץ בשליחה לגיבוי (השרת קובע לפי הסיומת)
  async function downloadDocx() {
    if (!authed() || !S.res) return;
    bkOfferClear();   // ניסיון הורדה חדש (כל כפתור הפקה): הקישור הקודם נעלם
    const ctx = bkCtx(), bytes = await docxBytes();
    await download(baseName() + " — בקשה לסגירה אווירית.docx", DOCX_MIME, new Blob([bytes], { type: DOCX_MIME }), ctx);
  }
  function downloadKml() {
    if (!authed() || !S.res) return;
    bkOfferClear();   // ניסיון הורדה חדש (כל כפתור הפקה): הקישור הקודם נעלם
    return download(baseName() + ".kml", "application/vnd.google-earth.kml+xml", O.kml(S.res, { zones: S.data.zones }, S.cfg), bkCtx());
  }
  // הורדת אחת מארבע התמונות (PNG) בשם לפי החוזה: "<שם המבקש> - <מקום> - <תאריך הבקשה> — <תווית>.png". תמונה שגדולה מדי לשרת כ-PNG יורדת (ומגובה) כ-JPEG, כמו בשמירה בדרייב ובמייל (imageFile)
  async function downloadImg(m) {
    if (!authed() || !S.res) return;
    bkOfferClear();   // ניסיון הורדה חדש (כל כפתור הפקה): הקישור הקודם נעלם
    const x = S.imgs[m.k]; if (!x || !x.dataUrl) return;
    const ctx = bkCtx(), f = imageFile(x, m.file); if (!f) return;
    const blob = f.mime === "image/png" ? await (await fetch(x.dataUrl)).blob() : new Blob([rawB64ToBytes(f.b64)], { type: f.mime });
    await download(f.name, f.mime, blob, ctx);
  }
  // הדפסה / ״שמור כ-PDF״: הדפדפן בונה את הקובץ בעצמו (לדף אין בייטים לגבות), ולכן מגבים את ה-Word של המצב הנוכחי לפני פתיחת חלון ההדפסה — כשל גיבוי = לא מדפיסים (הודעה בעברית).
  // לא ניתן לשער את Ctrl+P / תפריט הדפדפן / ״שמור דף בשם״ — הם אינם עוברים כאן (מתועד ב-API-backup.md). features.backup=false: הדפסה מיידית כמו קודם
  async function printReport() {
    if (!authed() || !S.res) return;
    bkOfferClear();   // ניסיון הורדה חדש (כל כפתור הפקה): הקישור הקודם נעלם
    if (!bkOn()) { window.print(); return; }
    if (bkBusy.has("print")) return;
    bkBusy.add("print");
    try {
      const c = bkCtx();
      if (!S.sending) bkShow(bkWork(), false);
      const f = { name: baseName() + " — בקשה לסגירה אווירית.docx", mime: DOCX_MIME, b64: bytesToB64(await docxBytes()) };
      const g = await backupGate([f], c, { bound: true, abort: true });
      if (!g.ok) { bkShow(bkLine("ההדפסה לא התחילה. ", g.message, true), true); return; }
      if (S.rev !== c.rev || S.res !== c.res) { bkShow(bkChanged("ההדפסה"), true); return; }
      bkClear();
    } catch (e) { bkShow(bkLine("ההדפסה לא התחילה. ", bkText(BKM() ? "internal" : "no_module", BKM() ? BKM().GENERIC : NO_BK_MODULE), true), true); return; }
    finally { bkBusy.delete("print"); }
    window.print();
  }

  /* ---------- שמירה אוטומטית בדרייב (דרך שרת ההתחברות) ---------- */
  const bytesToB64 = bytes => { let s = ""; const CH = 0x8000; for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH)); return btoa(s); };
  const utf8B64 = t => bytesToB64(new TextEncoder().encode(t));
  const MAX_B64 = 8.5 * 1024 * 1024;   // תקרת השרת לקובץ אחד היא 9MB אחרי קידוד
  // הנתונים שהוזנו (בלי שמות וטלפונים) — מאפשרים להריץ את הבדיקות שוב על אותה בקשה
  function inputsForRecord() {
    const o = {}; Object.keys(S.res.inp).forEach(k => { if (!/^(req|contact|requester|participant|callsign|registration)/i.test(k)) o[k] = S.res.inp[k]; });
    if (o.area) { delete o.lat; delete o.lon; delete o.radius; }   // נתיב: הרשומה נושאת רק את area (נקודות ורוחב) — בלי lat/lon/radius, כדי שלקוח ישן (מטמון) ייכשל סגור ולא ינתח אותה כמעגל; העוגן והפוליגון נגזרים מחדש
    // declaration: הצהרת המבקש (גרסת הנוסח, מועד האישור והטקסט) — ללא שם או טלפון; בקשה שנשמרת מוכנה תמיד נושאת אותה (השער S.ready דורש את הסימון), null רק כרשת ביטחון
    const rec = { savedAt: new Date().toISOString(), site: O.baseParts(S.res).place, version: (S.data.zones && S.data.zones.mapVersion) || "", edition: (S.data.zones && S.data.zones.edition) || "", declaration: O.declarationRecord(S.reviewAt), inputs: o,
      zones: [...S.res.zones.inside, ...S.res.zones.near].map(z => ({ id: z.id, d: Math.round(z.d) })), items: S.res.nearScan.items.map(i => ({ n: i.n, title: i.title, d: Math.round(i.d) })) };
    const pr = partiesRecord(); if (pr) rec.parties = pr;   // ״דיווח לגורמים נוספים״ (features.parties): בלוק parties בקובץ הנתונים — הרשימה והסימונים כפי שנשלחו; לפני תמונת המצב, כדי שבדיקת הגודל שלה תכלול אותו
    return myreqSnapRecord(rec);
  }
  // תמונת מצב של הניתוח בקובץ נתוני הבקשה (לבדיקה חוזרת, js/recheck.js). הוספה בלבד: כל כשל — או נתוני דף שאינם של הניתוח הנוכחי, או דגל features.recheck כבוי — מחזיר את הרשומה כפי שהיא (כמו בשלב א׳), ולעולם לא חוסם שמירה או שליחה.
  // בלי פרטי מבקש: ReqRecheck.snapshotOf לא מקבל אותם (בדוק ב-core.test.mjs וב-e2e)
  function myreqSnapRecord(rec) {
    try {
      const M = window.ReqMyReq, a = S.analysisStamp, d = S.data;
      if (!M || !M.withSnapshot || !a || !d.zones || a.zonesHash !== d.zones.dataHash || a.notamIso !== d.notamFetchedIso) return rec;
      return M.withSnapshot(rec, S.res, { zones: d.zones, inpa: d.inpa, agri: d.agri, notams: d.notams, notamFetchedIso: d.notamFetchedIso, near: d.near, far: d.far, ext: d.ext }, S.cfg, new Date());
    } catch (e) { return rec; }
  }
  function imageFile(m, label) {
    if (!m) return null;
    const png = m.dataUrl && m.dataUrl.split(",")[1];
    if (png && png.length < MAX_B64) return { name: baseName() + " — " + label + ".png", mime: "image/png", b64: png };
    return m.jpegUrl ? { name: baseName() + " — " + label + ".jpg", mime: "image/jpeg", b64: m.jpegUrl.split(",")[1] } : null;
  }
  // קבצי הבקשה (Word, KML, ארבע התמונות, ובדרייב גם קובץ נתוני הבקשה) כ-{name,mime,b64}: אותם קבצים נשמרים בדרייב וגם ב״שמור הכול במחשב״ (ZIP)
  async function requestFiles(withData) {
    return [
      { name: baseName() + " — בקשה לסגירה אווירית.docx", mime: DOCX_MIME, b64: bytesToB64(await docxBytes()) },
      { name: baseName() + ".kml", mime: "application/vnd.google-earth.kml+xml", b64: utf8B64(O.kml(S.res, { zones: S.data.zones }, S.cfg)) },
      ...IMGS.map(m => imageFile(S.imgs[m.k], m.file)),
      ...(withData ? [{ name: baseName() + " — נתוני הבקשה.json", mime: "application/json", b64: utf8B64(JSON.stringify(inputsForRecord(), null, 1)) }] : [])
    ].filter(Boolean);
  }
  // ״שמור הכול במחשב״: כל קבצי הבקשה (בלי קובץ הנתונים הפנימי) בקובץ ZIP אחד, בלי שרת ובלי דרייב — ארכיון אישי של המבקש
  async function downloadZip() {
    if (!authed() || !S.res || !S.ready || !window.JSZip || S.zipping) return;
    bkOfferClear();   // ניסיון הורדה חדש: הקישור הקודם נעלם
    const rev0 = S.rev, res0 = S.res, btn = $("btnZip"), out = $("driveMsg");   // הבנייה אסינכרונית: עריכה באמצע (שם האתר, הערות) לא תערבב גרסאות בקובץ אחד
    S.zipping = true; if (btn) btn.disabled = true;
    try {
      const c = bkCtx(), tok = c.token, zip = new window.JSZip();   // המזהה, השם והיום והאסימון נקבעים בלחיצה, לפני שהקבצים נבנים
      (await requestFiles(false)).forEach(f => zip.file(f.name, f.b64, { base64: true }));
      const sf = await soraZipFile(); if (sf) zip.file(sf.name, sf.b64, { base64: true });   // נוהל הסיכונים (אם הוכן ואושר והסימון דולק): אותו קובץ שנשמר בתיקיית הבקשה ויוצא במייל
      const cf = await coordFile(); if (cf) zip.file(cf.name, cf.b64, { base64: true });     // טופס התיאומים והאישורים למטיס (כשיש גורמים ברשימה): בארכיון האישי; נשמר גם בתיקיית הבקשה (כשהשרת תומך) ואינו יוצא במייל
      if (S.rev !== rev0 || S.res !== res0 || (sf ? sf.token : "") !== pkgNow()) { if (out) { out.className = "small err"; out.textContent = "הבקשה שונתה בזמן הכנת הקובץ — לחצו שוב על ״שמור הכול במחשב״."; } return; }
      // הגיבוי הוא של קבצי התוכן שנכנסו בפועל ל-ZIP, כל אחד לחוד (נקראים בחזרה מהארכיון, כך שהבייטים זהים) — לא של עטיפת ה-ZIP. כשל = אין הורדה (והלחצן חוזר לפעול ב-finally)
      const files = [];
      // קבצי הבקשה (Word / KML / תמונות) נבנו אחרי הלחיצה ובדיקת S.rev שלמעלה מבטיחה שלא השתנו: אסימון הלחיצה קשור לתוכן שלהם. נוהל הסיכונים (אם סומן) הוא של הכרטיס: האסימון שלו (sf.token) הוא של הכרטיס, לא של גרסת הבקשה, ולכן הוא קשור לתוכן רק כשהכרטיס מסר אותו;
      // בלי אסימון — כפילות לפי גיבוב הבייטים בפועל (נוהל ששונה מועלה תמיד, והשרת שומר גרסה; Word שהשתנה רק בחותמת הזמן עולה כעותק נוסף — מחיר מתועד)
      if (bkOn()) for (const e of Object.values(zip.files)) if (!e.dir) {
        const isSora = !!sf && e.name === sf.name, tk = isSora && sf.token != null && String(sf.token) !== "" ? String(sf.token) : "";
        files.push({ name: e.name, mime: mimeOf(e.name), b64: await e.async("base64"), bound: isSora ? tk !== "" : true, token: isSora && tk !== "" ? "sora:" + tk + "@" + tok : undefined });
      }
      if (out && bkOn() && !S.sending) bkShow(bkWork(), false);
      const g = await backupGate(files, c, { bound: true, abort: true });
      if (!g.ok) { reportFail("backup", g.message || g.error, g.error); if (out) bkShow(bkLine("קובץ ה-ZIP לא הורד. ", g.message), true); return; }
      const blob = await zip.generateAsync({ type: "blob" }), name = baseName() + " — בקשה לסגירה אווירית.zip";
      if (S.rev !== rev0 || S.res !== res0) { if (out) { out.className = "small err"; out.textContent = "הבקשה שונתה בזמן הכנת הקובץ — לחצו שוב על ״שמור הכול במחשב״."; } return; }
      bkClear();
      if (bkOn()) bkLedger.set(bkKey(c.rid, name, blob.size), { rev: S.rev, sha: null });   // תוכן ה-ZIP גובה קודם: ה-ZIP עצמו יורד בלי גיבוי נוסף (האישור נצרך באותו רגע, בלי await באמצע)
      await download(name, "application/zip", blob);
    } catch (e) {
      reportFail("zip", e);
      if (out) { out.className = "small err"; out.textContent = "לא ניתן היה להכין את קובץ ה-ZIP — " + failWhy(e); }
    } finally { S.zipping = false; if (btn) btn.disabled = !S.ready; }
  }
  // ״הכן טיוטת מייל לשליחה״: קובץ eml (O.eml) — הודעה שנפתחת כטיוטה ב-Outlook / Thunderbird, עם נמעני מודיעין טיס, הנושא, הנוסח וכל קבצי הבקשה (וכן נוהל הסיכונים כשהוכן ואושר: אותו קובץ ואותו אזכור בנוסח כמו במייל מהשרת) כבר מצורפים; המטיס רק לוחץ ״שלח״ בעצמו. עותק סמוי (Bcc) לכתובת התמיכה שבהגדרות, שאפשר להסיר.
  // לא נשלח כלום מהדף ולא מהשרת, ובלי כתובת הארגון. כמו ה-ZIP: קבצי התוכן מגובים כל אחד לחוד לפני ההורדה (נכשל סגור), והקובץ עצמו יורד בלי גיבוי נוסף. טופס התיאומים (coordFile) אינו נכלל — הוא שייך למטיס בלבד
  // תקלה בהכנת טיוטה / שמירה / שליחה: (1) failWhy — הסבר בעברית פשוטה למה זה נכשל (הודעה שכבר בעברית נשארת כמות שהיא; שגיאת דפדפן באנגלית מתורגמת, ומה שלא מוכר מוצג בסוגריים כדי שאפשר יהיה לאתר את הסיבה),
  // (2) reportFail — דיווח אחד לשרת (clientLog, יומן תקלות בדף בדרייב של בעל המערכת) כדי לראות את הסיבה בלי לשאול את המטיס מה הוצג לו. תיעוד בלבד: לא ממתינים לתשובה, ושום כשל בו לא משנה את מה שמוצג
  const failWhy = e => {
    const t = String(e && e.message != null ? e.message : e || "").trim();
    if (/[א-ת]/.test(t)) return t;
    if (/failed to fetch|networkerror|load failed|network request failed|timed? ?out|abort/i.test(t)) return "אין חיבור יציב לשרת (אינטרנט חלש או שהשרת עסוק) — נסו שוב בעוד רגע";
    if (/quota|memory|allocation|too (large|big)|invalid (string|array) length|out of/i.test(t)) return "הקבצים כבדים מדי לדפדפן הזה — נסו בדפדפן אחר או במחשב";
    return "תקלה לא צפויה" + (t ? " (" + t.slice(0, 90) + ")" : "");
  };
  function reportFail(stage, e, code) {
    try {
      const A = window.ReqAuth; if (!A || !A.loggedIn || !A.loggedIn() || !A.hasFeature || !A.hasFeature("clientLog")) return;
      const m = String(e && e.message != null ? e.message : e || "");
      const p = A.call("clientLog", { stage, code: String(code || (e && (e.code || e.name)) || "").slice(0, 60), msg: m.slice(0, 300), ua: String(navigator.userAgent || "").slice(0, 160) });
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch (x) { /* תיעוד בלבד */ }
  }
  const DRAFT_DONE = "✔ טיוטת המייל הורדה. פתחו את הקובץ ב-Outlook (או Thunderbird): תיפתח הודעה מוכנה — הנמענים, הנושא, הנוסח והקבצים כבר בפנים — ונשאר ללחוץ ״שלח״. לא נשלח כלום עד אז. עותק סמוי (Bcc) לארגון מוגדר מראש ואפשר להסיר. ב-Gmail אי אפשר לפתוח טיוטה מקובץ — שם השתמשו ב״שלח רק לעצמי״ והעבירו את ההודעה.";
  async function downloadDraft() {
    if (!authed() || !S.res || !S.ready || S.zipping) return;
    bkOfferClear();   // ניסיון הורדה חדש: הקישור הקודם נעלם
    const rev0 = S.rev, res0 = S.res, btn = $("btnDraft"), out = $("driveMsg");
    const changedMsg = () => { if (out) { out.className = "small err"; out.textContent = "הבקשה שונתה בזמן הכנת הטיוטה — לחצו שוב על ״הכן טיוטת מייל״."; } };
    S.zipping = true; if (btn) btn.disabled = true;   // אותו דגל עבודה של ה-ZIP: בנייה אחת בכל רגע
    try {
      const c = bkCtx(), tok = c.token, list = await requestFiles(false), sf = await soraZipFile();
      if (sf) list.push(sf);   // נוהל הסיכונים (אם הוכן ואושר והסימון דולק): חלק מהחבילה, כמו בדרייב ובמייל מהשרת
      if (S.rev !== rev0 || S.res !== res0 || (sf ? sf.token : "") !== pkgNow()) { changedMsg(); return; }
      if (bkOn()) {
        const files = list.map(f => bkEntry(f, sf, tok));
        if (out && !S.sending) bkShow(bkWork(), false);
        const g = await backupGate(files, c, { bound: true, abort: true });
        if (!g.ok) { reportFail("backup", g.message || g.error, g.error); if (out) bkShow(bkLine("טיוטת המייל לא הורדה. ", g.message), true); return; }
      }
      const m = O.mail(S.res, S.cfg, withUpdate(mailOpts(!!sf)));   // sora = הקובץ שבטיוטה: הנוסח מזכיר אותו רק כשהוא מצורף
      const text = O.eml(m, list, { bcc: S.cfg.support_email ? [S.cfg.support_email] : [] }), blob = new Blob([text], { type: "message/rfc822" }), name = baseName() + " — טיוטת מייל.eml";
      if (S.rev !== rev0 || S.res !== res0 || (sf ? sf.token : "") !== pkgNow()) { changedMsg(); return; }
      bkClear();
      if (bkOn()) bkLedger.set(bkKey(c.rid, name, blob.size), { rev: S.rev, sha: null });   // התוכן גובה קודם: הטיוטה עצמה יורדת בלי גיבוי נוסף
      if (await download(name, "message/rfc822", blob) && out) { out.className = "small ok"; out.textContent = DRAFT_DONE; }
    } catch (e) {
      reportFail("draft", e);
      if (out) { out.className = "small err"; out.textContent = "לא ניתן היה להכין את טיוטת המייל — " + failWhy(e); }
    } finally { S.zipping = false; if (btn) btn.disabled = !S.ready; }
  }
  // שומר את כל קבצי הבקשה בתיקייה בדרייב ומחזיר {folderId,url,name,count}; זורק שגיאה בכשל.
  // rid: אותה בקשה נשמרת לאותה תיקייה; כשהמקום או התאריך השתנו זו בקשה אחרת — מזהה חדש, כדי לא לדרוס בקשה קודמת בדרייב.
  async function persistToDrive(progress) {
    const rev0 = S.rev;   // גרסת הבקשה שממנה נבנים הקבצים; עריכה בזמן השמירה מקדמת אותה (clearOutcome) והקבצים בדרייב כבר אינם מעודכנים
    // pkg0: אסימון נוהל הסיכונים ברגע ההתחלה ("" = אינו בחבילה). אישור / הסרת סימון בכרטיס אינם מקדמים את S.rev, ולכן נבדקים בנפרד: הקובץ שנכתב חייב להיות בדיוק מה שהכרטיס אישר, וגם אחרי ההעלאה
    // cap: האם השרת מדלג על טופס התיאומים בשליחה (mailSkipsCoord) — רק אז הטופס נכנס לתיקיית הבקשה (שרת ישן היה מצרף אותו למייל למשרד נוטאם)
    const pkg0 = pkgNow(), cap = coordInFolder();
    S.driveTry = rev0; S.driveTryPkg = S.pkg;    // הגרסה הזו נוסתה: השמירה האוטומטית לא תחזור עליה (גם אם הניסיון נכשל). driveTryPkg הוא עותק של הדיווח האחרון של הכרטיס (S.pkg), לא של pkg0 — כך אין לולאת שמירה גם אם הדיווח והחישוב החי נבדלים
    S.saved = null;       // שמירה חדשה מתחילה: הקבצים הקודמים בדרייב עומדים להיות מוחלפים, ולכן ״נשמר לגרסה הזו״ אינו נכון עד שהיא מצליחה (אחרת שליחה אחרי כשל תדלג על השמירה)
    // ensureRid (מזהה הבקשה היחיד, ראו למעלה): נתיב — הנקודות במפתח (אחרת נתיב אחר באותו עוגן ותאריך היה דורס את התיקייה)
    // המזהה, שם המבקש והיום נקבעים כאן, בתחילת השמירה, ונשלחים כפי שנקבעו לכל הגיבויים שלה: בקשה שהוחלפה באמצע (אחרי שהקבצים נבנו) לא מושכת אחריה את שאר הקבצים של הקודמת
    const A = window.ReqAuth, c = bkCtx();
    const twin = O.twinKey(S.res);   // מפתח הכפילות בשרת: מקום + תאריך הפעילות (שם התיקייה כבר אינו נושא את תאריך הפעילות)
    let begin = await A.call("saveBegin", { folderName: baseName(), rid: c.rid, twin });
    // הבקשה הקודמת עם אותו מזהה כבר נשלחה (והתיקייה שלה נעולה) והבקשה השתנתה מאז — זו בקשה חדשה, בתיקייה חדשה (ובתיקיית גיבוי חדשה). אם הבקשה שבדף כבר אחרת — לא נוגעים במזהה שלה
    if (!begin.ok && begin.error === "already_sent") {
      if (!bkSameReq(c)) { const e = new Error("הבקשה שונתה בזמן השמירה — הקבצים בדרייב אינם מעודכנים; יש לשמור שוב."); e.code = "request_changed"; throw e; }
      renewRid(); const nb = S.bk; c.rid = nb.rid; c.who = nb.who; c.place = nb.place; c.day = nb.day;
      begin = await A.call("saveBegin", { folderName: baseName(), rid: c.rid, twin });
    }
    if (!begin.ok) { const e = new Error(A.msg(begin)); e.code = begin.error; throw e; }
    const changedErr = () => { const e = new Error("הבקשה שונתה בזמן השמירה — הקבצים בדרייב אינם מעודכנים; יש לשמור שוב."); e.code = "request_changed"; return e; };
    const files = await requestFiles(true);
    // חבילת הבקשה: נוהל הסיכונים (אם הוכן ואושר) נשמר יחד עם ה-Word, והשרת מצרף אותו למייל; טופס התיאומים (אם יש גורמים) נשמר בתיקייה אך השרת אינו מצרף אותו (cap). נוהל מבוקש שלא נבנה — כשל גלוי, לא דילוג שקט
    const sf = await soraZipFile(), cf = cap ? await coordFile() : null;
    if (!sf && pkg0 !== "") throw pkgNow() === pkg0 ? new Error("לא ניתן היה להוסיף את נוהל הסיכונים לבקשה — נסו שוב.") : changedErr();
    if (sf && sf.token !== pkg0) throw changedErr();   // אושר / שונה / הוסר בזמן שהקבצים נבנו: מה שנבנה אינו מה שמאושר עכשיו
    if (sf) files.push(sf);
    if (cf) files.push({ name: cf.name, mime: cf.mime, b64: cf.b64 });
    let n = 0;
    for (const f of files) {
      if (progress) progress(++n, files.length, f.name);
      const r = await A.call("saveFile", { folderId: begin.folderId, name: f.name, mime: f.mime, b64: f.b64 });
      if (!r.ok) throw new Error(f.name + ": " + A.msg(r));
      // גיבוי מלא: כל קובץ מגובה מיד אחרי שנשמר; כשל גיבוי = כשל שמירה (אותה הודעת שגיאה, והבקשה לא תסומן מוכנה)
      const g = await backupGate([bkEntry(f, sf, c.token)], c, { bound: true });   // בלי abort: הקבצים כבר נשמרו בתיקיית הבקשה והם של הבקשה שהתחילה את השמירה — מגובים במזהה שלה גם אם הבקשה שונתה בינתיים
      if (!g.ok) { const e = new Error(f.name + ": " + g.message); e.code = "backup"; throw e; }
    }
    // השרת מסמן את הבקשה "מוכנה" רק כאן, אחרי שכל הקבצים נשמרו, והדפדפן מצהיר שכל הבדיקות עברו — ורק בקשה מסומנת תישלח
    // הבקשה שונתה בזמן ההעלאה: saveEnd נשלח עם ready:false (הקבצים אינם הגרסה הנוכחית, ולכן לא תסומן מוכנה), ונזרקת שגיאה — בלי ״נשמרו״ ובלי תוצאה
    // הקוד request_changed סוגר את חלון השליחה (guarded) ופותח אותו מחדש; בשמירה ידנית ההודעה מוצגת בשורת הסטטוס, ובשמירה אוטומטית היא לא מוצגת (עריכה בזמן השמירה — הבקשה תישמר שוב כשתהיה מוכנה)
    const changed = S.rev !== rev0 || pkgNow() !== pkg0;
    const dr = O.declarationRecord(S.reviewAt);   // הצהרת המבקש: השרת מסמן ״מוכנה״ רק עם גרסת הנוסח ומועד האישור, ורושם אותם ביומן
    const end = await A.call("saveEnd", { folderId: begin.folderId, ready: !!S.ready && !changed, decl: dr ? { v: dr.version, at: dr.confirmedAt } : null });
    if (!end.ok) throw new Error(A.msg(end));
    if (changed || S.rev !== rev0 || pkgNow() !== pkg0) throw changedErr();   // השני: שינוי שהגיע בזמן שקריאת saveEnd עצמה הייתה בדרך
    if (!end.ready) throw new Error(isAdmin() ? "השרת לא סימן את הבקשה כמוכנה לשליחה (חסר קובץ Word או תמונת מפה/תצ״א, או שהבדיקות לא הושלמו) — יש לשמור שוב" : sup("לא ניתן היה להכין את הבקשה לשליחה — נסו שוב; אם הבעיה חוזרת, פנו לתמיכה."));
    S.driveUrl = begin.url;
    const saved = { folderId: begin.folderId, url: begin.url, name: begin.name, count: files.length };
    S.saved = { rev: rev0, pkg: pkg0, cap, folder: saved };   // הגרסה הנוכחית (והחבילה שלה: pkg, cap) שמורה בדרייב: שליחה לא תשמור אותה שוב, והשמירה האוטומטית לא תחזור עליה (S.saved נמחק בכל שינוי — clearOutcome)
    return saved;
  }
  // ״שמור בדרייב״, השמירה האוטומטית ו״אפשרויות נוספות״ (הדפסה/PDF, Word, KML, ארבע התמונות) זמינים לכל חשבון (ארכיון מרכזי: ארגוני תחת ״הארגון״, מטיס תחת ״מטיסים/<משתמש>״). התיקייה בדרייב של בעל המערכת, ולכן הקישור אליה למנהל בלבד;
  // וכן המייל הידני (העתקה ופתיחת mailto, ב-#manualMail) והפירוט הטכני — למנהל בלבד: mailto אינו מצרף קבצים ואינו נרשם ביומן השליחות
  const isAdmin = () => !!(window.ReqAuth && window.ReqAuth.getRole && window.ReqAuth.getRole() === "admin");
  // תצוגה מתקדמת (auth.js: isAdv — מנהל תמיד; אחרת adv מהשרת, ובשרת ישן לפי סוג החשבון): הכלים הפנימיים — מגבלות המקורות, הבדיקה העצמית וסעיף ההגשה המלא בדף הבדיקות ובקובץ ה-Word. מנותק — לא (נכשל סגור)
  const isAdv = () => !!(window.ReqAuth && window.ReqAuth.isAdv && window.ReqAuth.isAdv());
  // באנר כשל הבדיקה העצמית (#selftestBanner). עם תצוגה מתקדמת — הנוסח המפורט שמפנה לתיבת הבדיקה העצמית (נפתחת); בלעדיה — הניסוח הניטרלי של המערכת (maintNote: בלי פירוט טכני ובלי הוראות, עם כתובת התמיכה) והתיבה נשארת מוסתרת.
  // הבדיקה עצמה רצה ומונעת מוכנות לכל משתמש (setStatus); נקרא אחרי כל הרצה ושוב כשהתפקיד / התצוגה המתקדמת ידועים או השתנו
  function renderSelftestBanner() {
    const b = $("selftestBanner"); if (!b) return;
    if (!S.selfFailed) { b.style.display = "none"; return; }
    b.style.display = "block";
    if (isAdv()) { b.textContent = sup("הבדיקה העצמית של המערכת נכשלה — לא ניתן לסמן בקשה כמוכנה לשליחה. פתחו את 'בדיקה עצמית' למטה לפרטים, ואם הבעיה נמשכת פנו לתמיכה."); $("stBox").open = true; }
    else b.textContent = maintNote();
  }
  // רמזי שדות הגורם המבקש, אות הקריאה ומס׳ הרישום בחשבון ארגוני (בחשבון עצמאי נשאר הנוסח שב-index.html: אין ברירת מחדל)
  const ORG_HINTS = {
    hReqOrg: "נספח ג׳ שדה 2 — חובה, עד 80 תווים. בחשבון ארגוני נטען כאן שם הארגון כברירת מחדל; אפשר לערוך אותו, והעריכה נשמרת.",
    hReqCallsign: "נספח ג׳ שדה 13 — עד 40 תווים. בחשבון ארגוני נטענת כאן ברירת המחדל של הארגון; אפשר לערוך אותה, והעריכה נשמרת. ריק = ״לא רלוונטי״.",
    hReqReg: "נספח ג׳ שדה 14 — עד 40 תווים. בחשבון ארגוני נטענת כאן ברירת המחדל של הארגון; אפשר לערוך אותה, והעריכה נשמרת. ריק = ״לא רלוונטי״."
  };
  function applyRole() {
    const mm = $("manualMail");
    if (mm) mm.hidden = !isAdmin();   // המייל הידני (העתקה ופתיחת mailto) — למנהל בלבד (hidden = גם לא נגיש במקלדת ובקורא מסך)
    const mb = $("btnMore") && $("btnMore").closest(".hw") && $("btnMore").closest(".hw").querySelector(".hbtn");
    if (mb) mb.setAttribute("data-help", HELP.btnMore + (isAdmin() ? HELP_MORE_ADMIN : ""));
    // ההסבר של ״שלח״ ורמזי שדות הגורם המבקש לפי סוג החשבון: ארגוני (שולח בשם הארגון, וברירות המחדל שלו נטענות) או מטיס עצמאי (ברירת המחדל; הנוסח הקבוע ב-HELP וב-index.html)
    const org = isOrg(), sb = $("btnSend"), hb = sb && sb.closest(".hw") && sb.closest(".hw").querySelector(".hbtn");
    if (hb) hb.setAttribute("data-help", org ? HELP_SEND_ORG : HELP.btnSend);
    Object.keys(ORG_HINTS).forEach(id => { const e = $(id); if (!e) return; if (e.dataset.base == null) e.dataset.base = e.textContent; e.textContent = org ? ORG_HINTS[id] : e.dataset.base; });
    // הכלים הפנימיים — מגבלות המקורות והבדיקה העצמית (עם כפתור ההרצה וה-״!״ שלו) — רק עם תצוגה מתקדמת. hidden = גם לא נגישים במקלדת ובקורא מסך; מנותק — מוסתרים. הבדיקה העצמית ממשיכה לרוץ ולחסום מוכנות גם כשהתיבה מוסתרת
    const adv = isAdv();
    ["limitsBox", "stBox"].forEach(id => { const e = $(id); if (e) e.hidden = !adv; });
    if (S.res && !S.resetting) renderLimits();
    renderSelftestBanner();
  }
  const hhmm = () => { const d = new Date(); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
  // auto: שמירה אוטומטית (scheduleAutoSave) — אותה זרימה כמו הכפתור, בלי A.setBusy (לא חוסמת חלונות), ובלי הודעת שגיאה כשהבקשה שונתה בזמן השמירה
  async function saveToDrive(auto) {
    const out = $("driveMsg"), btn = $("btnDrive"), A = window.ReqAuth;
    if (!S.ready || S.sending) return;
    if (!A.loggedIn()) { if (!auto) A.show(); return; }
    // גרסה שכבר נשלחה חי למשרד: התיקייה נעולה (already_sent) ושמירה נוספת הייתה פותחת תיקייה כפולה ״פתוחה״ — לא שומרים שוב
    if (S.sent && S.sent.mode === "live" && S.sent.target === "office") { S.driveTry = S.rev; S.driveTryPkg = S.pkg; out.className = "small ok"; out.textContent = "הגרסה הזו כבר נשלחה למשרד נוטאם ושמורה בדרייב — אין צורך לשמור שוב."; return; }   // driveTry: אין חזרה אוטומטית על אותה גרסה (גם לא כשרק נוהל הסיכונים השתנה)
    const rev0 = S.rev;
    S.driveTry = rev0; S.driveTryPkg = S.pkg;   // גם ניסיון שנעצר לפני ההעלאה (סנכרון) סוגר את הגרסה לשמירה אוטומטית — אין לולאת ניסיונות
    S.sending = true; if (!auto) A.setBusy(true); refreshGate();
    try {
      if (!(await checkSync())) { out.className = "small err"; out.textContent = "לא נשמר: הנתונים אינם מסונכרנים עם מפת החברים (ראו ההודעה בראש הדף)."; return; }
      if (!S.ready) { out.className = "small err"; out.textContent = "לא נשמר: הנתונים השתנו מאז הרצת הבדיקות — יש להריץ אותן שוב."; return; }
      out.className = "small"; out.textContent = "שומר בדרייב…";
      const r = await persistToDrive((n, t, name) => { if (S.rev === rev0) out.textContent = "שומר בדרייב… (" + n + "/" + t + ") " + name; });
      const link = isAdmin() ? ' — <a href="' + esc(r.url) + '" target="_blank" rel="noopener">פתח את התיקייה</a>' : "";   // התיקייה בדרייב של בעל המערכת: הקישור למנהל בלבד
      out.className = "small ok";
      out.innerHTML = auto ? "נשמר אוטומטית בדרייב ✔ (" + hhmm() + ")" + link
        : isAdmin() ? "✔ נשמרו " + r.count + " קבצים בדרייב, בתיקייה <b>" + esc(r.name) + "</b>" + link : "✔ נשמרו " + r.count + " קבצים בדרייב (" + hhmm() + ")";
    } catch (e) {
      if (auto && e && e.code === "request_changed") { out.className = "small"; out.textContent = ""; }
      else { reportFail("save", e); out.className = "small err"; out.textContent = (auto ? "השמירה האוטומטית בדרייב נכשלה: " : "השמירה בדרייב נכשלה: ") + failWhy(e); }
    } finally { S.sending = false; if (!auto) A.setBusy(false); btn.disabled = !S.ready; refreshGate(); }
  }

  /* ---------- שמירה אוטומטית בדרייב כשהבקשה מוכנה ---------- */
  // כשכל הבדיקות הושלמו, הכול סומן והסקירה אושרה (S.ready) הבקשה נשמרת בדרייב מעצמה, לכל סוג חשבון, כמו לחיצה על ״שמור בדרייב״: פעם אחת לכל גרסה (S.rev) של הבקשה, כ-1.5 שנ׳ אחרי שנהייתה מוכנה
  // (קריאות חוזרות לא דוחות; הפיכה ללא-מוכנה מבטלת). אחרי עריכה שהפכה אותה ללא-מוכנה ושוב למוכנה — נשמרת שוב לאותה תיקייה (אותו rid, הקבצים מוחלפים). שמירה/שליחה בעיצומה (או חלון שליחה פתוח) נדחית, לא מתחרה.
  // כשל מוצג בשורת הסטטוס (הודעת השרת) ואינו חוזר על עצמו (S.driveTry): הכפתור ״שמור בדרייב״ נשאר זמין לניסיון ידני, ועריכה חדשה מתחילה מחזור חדש. הטיימר מבוטל באיפוס הדף (resetPage). config.json → autosave_ms: 1500 כברירת מחדל, 0 = כבוי
  // עריכה ב״דיווח לגורמים נוספים״ משנה את ה-Word, אבל כל שמירה אוטומטית מעלה מחדש את כל הקבצים (כ-10 עד 15MB; תקרת העלאה לשעה): בעריכת גורמים ממתינים עד 20 שניות של שקט (debounce), כדי שסימון של כמה שורות ברצף יישמר פעם אחת
  const AUTO_SLOW_MS = 20000;
  function autoDelay() { const d = S.cfg && S.cfg.autosave_ms, base = typeof d === "number" && d >= 0 ? d : 1500; return base > 0 && S.autoSlowUntil && Date.now() < S.autoSlowUntil ? Math.max(base, AUTO_SLOW_MS) : base; }
  function cancelAutoSave() { clearTimeout(autoTimer); autoTimer = null; autoFor = -1; }
  function autoDue(rev) { return !S.resetting && !!S.res && !S.running && S.ready && S.rev === rev && (S.driveTry !== rev || S.driveTryPkg !== S.pkg) && autoDelay() > 0 && !!(window.ReqAuth && window.ReqAuth.loggedIn()); }
  function scheduleAutoSave() {
    const rev = S.rev;
    if (!autoDue(rev)) { cancelAutoSave(); return; }
    if (autoTimer !== null && autoFor === rev) return;   // כבר מתוזמנת לגרסה הזו
    cancelAutoSave(); autoFor = rev;
    autoTimer = setTimeout(() => fireAutoSave(rev), autoDelay());
  }
  function fireAutoSave(rev) {
    autoTimer = null; autoFor = -1;
    if (S.rev !== rev) { scheduleAutoSave(); return; }   // הבקשה השתנתה בהמתנה בלי refreshGate: מתזמנים מחדש אם היא מוכנה
    if (!autoDue(rev)) return;
    if (S.sending || S.opening || $("sendProg")) { autoFor = rev; autoTimer = setTimeout(() => fireAutoSave(rev), autoDelay()); return; }   // שמירה/שליחה אחרת בעיצומה או חלון שליחה פתוח (השליחה שומרת בעצמה): לא מתחרים
    saveToDrive(true);
  }

  /* ---------- שליחה למשרד נוטאם (פמ"ת א-11 סעיף 6(א)) ---------- */
  const fmtTime = t => new Date(t).toLocaleString("he-IL", { dateStyle: "short", timeStyle: "short" });
  // קידומות הנושא לפי השרת (Code.gs): בדיקה — לא נשלח למשרד; עותק לעצמי — לא נשלח למשרד. מוצגות בחלון השליחה כדי שהמבקש ידע מה יראה בתיבת הדואר
  const SUBJ_TEST = "[בדיקה — לא נשלח למשרד נוטאם] ", SUBJ_SELF = "[עותק לעצמי — לא נשלח למשרד נוטאם] ";
  const ARCHIVE_NOTE = '<p class="small">הבקשה נשמרת בארכיון המרכזי בדרייב של בעל המערכת, והוא מקבל עותק סמוי של כל שליחה — לצורכי תמיכה בלבד.</p>';
  // הפרדה בין הארגון למטיסים עצמאיים (features.orgSplit): חשבון ארגוני שולח בשם הארגון; מטיס עצמאי — בשם הגורם שהצהיר עליו (fromName), והארגון מקבל עותק סמוי לתמיכה בלבד. למטיס עצמאי לא מוצגת כתובת הארגון ולא נאמר שהארגון הוא השולח או נמען העותק
  const ARCHIVE_ORG = '<p class="small">הבקשה נשמרת בארכיון הארגון בדרייב (תיקיית ״הארגון״).</p>';
  const ARCHIVE_PILOT = '<p class="small">הבקשה נשמרת בארכיון המערכת, וצוות התמיכה של המערכת מקבל עותק סמוי של כל שליחה — לצורכי תמיכה בלבד.</p>';
  const SENDER_SUFFIX = " — דרך מערכת בקשות הטיסה";   // קבוע בשרת (מונע התחזות לרשות); מוצג בחלון השליחה כפי שיופיע בתיבת הדואר
  // שם השולח במייל של מטיס עצמאי כפי שהשרת ינקה אותו (cleanSender_ ב-Code.gs): תווי בקרה וכיווניות (U+0000-001F, 007F-009F, 061C, 200B-200F, 2028-202E, 2066-2069, FEFF) וגם <>"@ ולוכסן הפוך — לרווח; רווחים מכווצים, trim, עד 60 תווים (בלי חצי זוג חלופי בסוף).
  // ריק אחרי ניקוי — השרת משתמש בשם השמור בחשבון (או ״מטיס״); כאן ״מטיס״. הטווחים נבדקים במספרים (בלי רצפי escape בקובץ)
  const SENDER_HIDDEN = [[0, 0x1f], [0x7f, 0x9f], [0x61c, 0x61c], [0x200b, 0x200f], [0x2028, 0x202e], [0x2066, 0x2069], [0xfeff, 0xfeff]];
  function pilotSenderName(raw) {
    let o = "";
    for (const ch of String(raw == null ? "" : raw)) {
      const c = ch.codePointAt(0);
      o += (ch === "<" || ch === ">" || ch === '"' || ch === "@" || ch === String.fromCharCode(92) || SENDER_HIDDEN.some(r => c >= r[0] && c <= r[1])) ? " " : ch;
    }
    let n = o.replace(/\s+/g, " ").trim().slice(0, 60);
    const last = n.charCodeAt(n.length - 1);
    if (last >= 0xd800 && last <= 0xdbff) n = n.slice(0, -1).trim();
    return (n || "מטיס") + SENDER_SUFFIX;
  }
  // S.opening: בזמן שהחלון נבנה (רענון מצב ובדיקת סנכרון מול השרת) השמירה האוטומטית לא מתחילה — אחרת החלון היה נפתח כשזרימה אחרת כבר בעיצומה והלחצן ״שלח״ לא היה עושה כלום
  async function sendToNotam() {
    if (S.opening) return;
    S.opening = true;
    try { await sendToNotamOpen(); } finally { S.opening = false; }
  }
  async function sendToNotamOpen() {
    if (!S.ready || S.sending) return;
    const A = window.ReqAuth;
    if (!A.loggedIn()) { A.show(); return; }
    const out = $("sendMsg");
    // מצב השליחה (בדיקה/חי) נקבע בשרת. מרעננים אותו כאן, ושולחים לשרת את המצב שהוצג למשתמש — אם הוא השתנה, השרת לא שולח
    const me = await A.refresh();
    if (!me.ok) { out.className = "small err"; out.textContent = "לא נשלח: לא ניתן לאמת את מצב השליחה מול השרת — " + A.msg(me); return; }
    if (!(await checkSync())) { out.className = "small err"; out.textContent = "לא נשלח: הנתונים אינם מסונכרנים עם מפת החברים (ראו ההודעה בראש הדף)."; refreshGate(); return; }
    if (!S.ready) { out.className = "small err"; out.textContent = "לא נשלח: הנתונים השתנו מאז הרצת הבדיקות — יש להריץ אותן שוב."; return; }
    // נוסח המייל, האזהרות והאישור שיסומן בחלון הם של גרסת הבקשה הזו (rev0, באותו רגע של בדיקת S.ready). כל שינוי בבקשה מקדם את S.rev (clearOutcome): preflight ולפני כל sendRequest בודקים שהיא לא השתנתה, ואחרי השליחה לא מסמנים S.sent אם השתנתה
    const rev0 = S.rev, pkg0 = pkgNow();   // pkg0: האם נוהל הסיכונים בחבילה (והאסימון שלו) ברגע פתיחת החלון — הנוסח, רשימת הקבצים והאישור שבחלון הם של החבילה הזו
    const mail = O.mail(S.res, S.cfg, withUpdate(mailOpts(pkg0 !== ""))), shown = A.getMailMode() === "live" ? "live" : "test", live = shown === "live", upd = updateInfo();   // upd: בקשה מעודכנת בתוקף (נושא עם קידומת, הסבר בחלון, again) — נקבע ברגע פתיחת החלון, כמו הנוסח שמוצג בו
    const serverTo = (A.getMailTo() || []).slice().sort().join(","), cfgTo = mail.to.slice().sort().join(",");
    // כתובות היעד קבועות בשרת; מוודאים שהן זהות לכתובות שמצוינות בנוהל (config.json) — אחרת לא שולחים
    if (serverTo !== cfgTo) { out.className = "small err"; out.textContent = isAdmin() ? "לא נשלח: כתובות היעד בשרת (" + serverTo + ") שונות מהכתובות בנוהל א-11 סעיף 6(א) שבהגדרות (" + cfgTo + "). יש לעדכן את השרת." : sup("לא נשלח: כתובות היעד בשרת אינן תואמות את הנוהל (א-11 סעיף 6(א)) — השליחה אינה זמינה כרגע, פנו לתמיכה."); return; }
    const names = ["טופס הבקשה (Word)" + ($("incChecks").checked ? " כולל דף בדיקות" : " בלי דף בדיקות"), "קובץ KML"].concat(IMGS.map(m => m.send), pkg0 !== "" ? ["נוהל סיכונים (SORA 2.5)"] : []);   // טופס התיאומים אינו ברשימה: הוא למטיס בלבד ואינו נשלח
    const warn = warnings().filter(w => /ימי עבודה|נוטמים נמשכו|מכשול שהוזן ולא נמצא/.test(w));   // אזהרות שחשוב לראות ממש לפני השליחה
    // יעד השליחה. שרת חדש (features.sendTarget) שולח לפי כתובת המבקש שנשמרה בו (נרשמה עם אימות קוד במייל; הלקוח אינו שולח כתובת כלל): למשרד נוטאם (target "office") — עותק למבקש והתשובות אליו, או רק למבקש עצמו (target "self"); במצב בדיקה — רק למבקש.
    // משתמש בלי כתובת (נוצר ידנית על ידי המנהל) — העותק והתשובות נופלים לבעל המערכת (copyToIsOwner), ורק אז מוצגת כתובתו. שרת ישן: בלי target ובלי "לעצמי", ההתנהגות והטקסט כמו קודם (עותק ותשובות לבעל המערכת; בבדיקה — רק לבעל המערכת)
    // שרת עם הפרדה (orgSplit): org = חשבון ארגוני; fromName = הגורם המבקש שהוקלד (השרת מנקה אותו ומשתמש בו כשם השולח של מטיס עצמאי). מטיס עצמאי חייב כתובת שנשמרה ואומתה בשרת — בלעדיה אין לאן לשלוח עותק ותשובות, ולא נחשפת לו כתובת הארגון
    const newSrv = A.hasFeature("sendTarget"), split = newSrv && A.hasFeature("orgSplit"), org = split && A.isOrg(), toOwner = A.getCopyToIsOwner(), addr = A.getCopyTo(), personal = A.getEmail() || "";
    const fromName = split ? String(S.res.inp.requesterOrg || "") : "";
    if (split && !org && (toOwner || !addr)) { out.className = "small err"; out.textContent = sup("לא נשלח: אין כתובת מייל רשומה בחשבון שלך, ולכן אי אפשר לשלוח את הבקשה — פנו לתמיכה."); return; }
    if (newSrv && !addr) { out.className = "small err"; out.textContent = "לא נשלח: השרת לא החזיר את כתובת העותק — אי אפשר להציג למי יישלח המייל."; return; }
    const adr = '<span dir="ltr">' + esc(addr) + "</span>", officeTo = '<span dir="ltr">' + esc(mail.to.join(", ")) + "</span>";
    const noAddr = "אין כתובת מייל רשומה בחשבון שלך — העותק יישלח לבעל המערכת (" + adr + ")";
    const subjOf = t => esc((t === "self" ? SUBJ_SELF : t === "test" ? SUBJ_TEST : "") + (mail.subjectFull || mail.subject));   // subjectFull: נושא בקשה מעודכנת, כולל הקידומת (השרת אינו מוסיף אותה)
    // שרת ישן: ההוראה לעדכן את השרת (README) מופנית למנהל בלבד; מטיס רגיל אינו יכול ואינו אמור לעדכן שרת — הוא מקבל הודעה ניטרלית
    const adm = isAdmin();
    const oldNote = adm ? '<div class="banner warn" style="margin:8px 0 0"><b>שרת ה-Apps Script עדיין בגרסה הישנה — יש לעדכן אותו (ראו README).</b> עד שיעודכן אי אפשר לשלוח רק לעצמי, והשליחה ממשיכה כמו קודם.</div>'
      : '<div class="banner warn" style="margin:8px 0 0"><b>' + esc(sup("שליחה רק לעצמך אינה זמינה כרגע — פנו לתמיכה.")) + '</b> השליחה ממשיכה כמו קודם.</div>';
    const oldSrvTitle = adm ? "שרת ה-Apps Script בגרסה הישנה — יש לעדכן אותו" : sup("שליחה רק לעצמך אינה זמינה כרגע — פנו לתמיכה");
    const orgName = esc(ORG_NAME()), selfName = esc(pilotSenderName(fromName)), pAdr = '<span dir="ltr">' + esc(personal) + "</span>";
    const sameAddr = !!personal && personal.toLowerCase() === String(addr).toLowerCase();
    // חשבון ארגוני: העותק אל הארגון (כתובת העותק כפי שהשרת מחזיר), ואל כתובת המבקש השמורה אם יש ושונה
    const orgCc = sameAddr ? "הארגון ואליך (" + adr + ")" : "הארגון (" + adr + ")" + (personal ? " ואליך (" + pAdr + ")" : "");
    const dlg = split ? (org ? (live ? {   // הפרדה, חשבון ארגוני, מצב חי
      title: "שליחה למשרד נוטאם",
      banner: '<div class="banner ok" style="margin:0 0 8px"><b>מצב חי:</b> אפשר לשלוח את הבקשה באמת למשרד נוטאם בשם הארגון, או לשלוח רק לעצמך עותק לבדיקה.</div>',
      to: '<p><b>שלח למשרד נוטאם</b><br>אל: ' + officeTo + ' · עותק: ' + orgCc + ' · התשובות יחזרו אל הארגון · שם השולח: ' + orgName + '</p>' +
        '<p><b>שלח רק לעצמי (עותק לבדיקה)</b><br>אל: ' + adr + (toOwner ? ' בלבד' : ' · עותק: הארגון') + ' · התשובות יחזרו אל הארגון · שם השולח: ' + orgName + ' · לא נשלח למשרד</p><p><b>נושא:</b> ' + subjOf("") + ' <span class="hint">(בשליחה לעצמך הנושא יסומן ״' + esc(SUBJ_SELF.trim()) + '״)</span></p>',
      archive: ARCHIVE_ORG, go: "שלח למשרד נוטאם", self: "on"
    } : {   // הפרדה, חשבון ארגוני, מצב בדיקה
      title: "שליחת בדיקה",
      banner: '<div class="banner warn" style="margin:0 0 8px"><b>מצב בדיקה</b> — המייל יישלח ' + (toOwner ? 'רק אל ' + adr : 'אל ' + adr + ' (עם עותק לארגון)') + ' ולא למשרד נוטאם · התשובות יחזרו אל הארגון · שם השולח: ' + orgName + '. (מנהל יכול להעביר למצב חי בניהול משתמשים.)</div>',
      to: '<p><b>אל:</b> ' + adr + '</p>' + (toOwner ? '' : '<p><b>עותק:</b> הארגון</p>') + '<p><b>נושא:</b> ' + subjOf("test") + '</p>',
      archive: ARCHIVE_ORG, go: "שלח בדיקה אליי", self: ""
    }) : (live ? {   // הפרדה, מטיס עצמאי, מצב חי
      title: "שליחה למשרד נוטאם",
      banner: '<div class="banner ok" style="margin:0 0 8px"><b>מצב חי:</b> אפשר לשלוח את הבקשה באמת למשרד נוטאם, או לשלוח רק לעצמך עותק לבדיקה.</div>',
      to: '<p><b>שלח למשרד נוטאם</b><br>אל: ' + officeTo + ' · עותק אליך: ' + adr + ' · התשובות יגיעו אליך</p>' +
        '<p><b>שלח רק לעצמי (עותק לבדיקה)</b><br>אל: ' + adr + ' בלבד · לא נשלח למשרד</p><p><b>שם השולח במייל:</b> ' + selfName + '</p><p><b>נושא:</b> ' + subjOf("") + ' <span class="hint">(בשליחה לעצמך הנושא יסומן ״' + esc(SUBJ_SELF.trim()) + '״)</span></p>',
      archive: ARCHIVE_PILOT, go: "שלח למשרד נוטאם", self: "on"
    } : {   // הפרדה, מטיס עצמאי, מצב בדיקה
      title: "שליחת בדיקה",
      banner: '<div class="banner warn" style="margin:0 0 8px"><b>מצב בדיקה</b> — המייל יישלח רק אליך (' + adr + ') ולא למשרד נוטאם. (בעל המערכת יכול להעביר למצב חי בניהול משתמשים.)</div>',
      to: '<p><b>אל:</b> ' + adr + '</p><p><b>שם השולח במייל:</b> ' + selfName + '</p><p><b>נושא:</b> ' + subjOf("test") + '</p>',
      archive: ARCHIVE_PILOT, go: "שלח בדיקה אליי", self: ""
    })) : !newSrv ? {   // שרת ישן
      title: "שליחה למשרד נוטאם",
      banner: (live ? '<div class="banner ok" style="margin:0 0 8px"><b>מצב חי:</b> המייל יישלח באמת אל ' + officeTo + '. עותק יישלח לחשבון הבעלים של המערכת, ותשובות המשרד יגיעו אליו (ולא אליך).</div>'
        : '<div class="banner warn" style="margin:0 0 8px"><b>מצב בדיקה:</b> המייל יישלח רק לחשבון הבעלים של המערכת (לא אליך) ולא יישלח למשרד נוטאם. (בעל המערכת יכול להעביר למצב חי בניהול משתמשים.)</div>') + oldNote,
      to: '<p><b>אל:</b> <span dir="ltr">' + esc((live ? mail.to : ["בעל המערכת (בדיקה)"]).join(", ")) + '</span></p><p><b>נושא:</b> ' + subjOf(live ? "" : "test") + '</p>',
      archive: "", go: live ? "שלח למשרד נוטאם" : "שלח בדיקה לבעל המערכת", self: live ? "disabled" : ""
    } : live ? {   // שרת חדש, מצב חי: שני יעדים
      title: "שליחה למשרד נוטאם",
      banner: '<div class="banner ok" style="margin:0 0 8px"><b>מצב חי:</b> אפשר לשלוח את הבקשה באמת למשרד נוטאם, או לשלוח רק לעצמך עותק לבדיקה.</div>',
      to: '<p><b>שלח למשרד נוטאם</b><br>אל: ' + officeTo + ' · ' + (toOwner ? noAddr + ' · התשובות יגיעו לבעל המערכת' : 'עותק אליך: ' + adr + ' · התשובות יגיעו אליך') + ' · עותק נשמר גם אצל בעל המערכת לצורכי תמיכה</p>' +
        '<p><b>שלח רק לעצמי (עותק לבדיקה)</b><br>אל: ' + (toOwner ? noAddr : adr) + ' בלבד · לא נשלח למשרד</p><p><b>נושא:</b> ' + subjOf("") + ' <span class="hint">(בשליחה לעצמך הנושא יסומן ״' + esc(SUBJ_SELF.trim()) + '״)</span></p>',
      archive: ARCHIVE_NOTE, go: "שלח למשרד נוטאם", self: "on"
    } : {   // שרת חדש, מצב בדיקה: כפתור אחד, ושליחה ל-office נשלחת ממילא למבקש בלבד
      title: "שליחת בדיקה",
      banner: '<div class="banner warn" style="margin:0 0 8px"><b>מצב בדיקה</b> — ' + (toOwner ? "אין כתובת מייל רשומה בחשבון שלך, ולכן המייל יישלח רק לבעל המערכת (" + adr + ")" : "המייל יישלח רק אליך (" + adr + ")") + ' ולא למשרד נוטאם. (בעל המערכת יכול להעביר למצב חי בניהול משתמשים.)</div>',
      to: '<p><b>אל:</b> ' + adr + '</p><p><b>נושא:</b> ' + subjOf("test") + '</p>',
      archive: ARCHIVE_NOTE, go: "שלח בדיקה אליי", self: ""
    };
    const updBanner = upd ? '<div class="banner warn" id="sendUpdate" style="margin:0 0 8px"><b>בקשה מעודכנת.</b> ' + esc(RUI().updateBanner(upd.sentAt, live)) + "</div>" : "";   // בקשה שמחליפה בקשה שנשלחה (בדיקה חוזרת): נאמר במפורש, בלי שאלות נוספות
    const m = A.modal('<div class="sendBox"><h2>' + dlg.title + '</h2>' + dlg.banner + updBanner + dlg.to +
      '<p><b>קבצים שיצורפו:</b> ' + esc(names.join(" · ")) + '</p><details><summary>נוסח המייל</summary><pre>' + esc(mail.body) + '</pre></details>' +
      warn.map(w => '<div class="banner warn" style="margin:8px 0 0">' + w + '</div>').join("") +
      '<label class="checks" style="margin-top:10px"><span style="display:flex;gap:8px;align-items:flex-start;font-size:14px"><input type="checkbox" id="sendOk" style="margin-top:4px"> עברתי על הבקשה (הטופס, התצ״א והמצאי) והיא מוכנה לשליחה' + (live ? " — שליחה למשרד נוטאם אינה ניתנת לביטול" : "") + '</span></label>' + dlg.archive +
      '<div class="row" style="margin-top:10px"><button type="button" class="primary" id="sendGo" disabled>' + dlg.go + '</button>' +
      (dlg.self ? '<button type="button" id="sendSelf" disabled' + (dlg.self === "disabled" ? ' data-oldsrv="1" title="' + esc(oldSrvTitle) + '"' : "") + '>שלח רק לעצמי (עותק לבדיקה)</button>' : "") +
      '</div><div class="small" id="sendProg" role="status" style="margin-top:8px"></div></div>');
    if (!m) return;
    const ok = document.getElementById("sendOk"), go = document.getElementById("sendGo"), prog = document.getElementById("sendProg"), closeBtn = document.getElementById("mdClose");
    const selfBtn = dlg.self === "on" ? document.getElementById("sendSelf") : null;   // בשרת ישן הכפתור מוצג מושבת תמיד (לא ברשימת הכפתורים הפעילים) — ושום target לא נשלח
    const setGo = d => { go.disabled = d; if (selfBtn) selfBtn.disabled = d; };
    ok.onchange = () => { setGo(!ok.checked); };
    // הבקשה השתנתה בזמן שהחלון פתוח (clearOutcome מקדם את S.rev; הרקע inert, אך שינוי תוכנתי או של טכנולוגיה מסייעת אפשרי): הנוסח והאישור שבחלון אינם של הגרסה העדכנית — נועלים אותו ומסבירים. בזמן שמירה/שליחה (S.sending) הזרימה עצמה בודקת את הגרסה
    S.onStale = () => {
      if (S.sending) return;
      prog.className = "small err"; prog.textContent = "הבקשה שונתה בזמן שהחלון היה פתוח — הנוסח והאישור שבחלון אינם של הגרסה העדכנית, ולא נשלח דבר. יש לסגור את החלון ולפתוח אותו מחדש.";
      setGo(true); ok.disabled = true;
    };
    // target: "office" | "self" (נשלח רק לשרת חדש; expectMode רק ל-office, כמו בחוזה); again: "שלח שוב בכל זאת" — רק ל-office
    const doSend = async (target, again) => {
      const req = { folderId: S.sendFolder.folderId, subject: mail.subjectFull || mail.subject, body: mail.body, again: !!again };
      if (newSrv) req.target = target;
      if (split) req.fromName = fromName;   // שם השולח של מטיס עצמאי (השרת מנקה ומוסיף את הסיומת הקבועה); לחשבון ארגוני השרת משתמש בשם הארגון ומתעלם ממנו
      if (target === "office") req.expectMode = shown;
      const r = await A.call("sendRequest", req);
      if (!r.ok && r.error === "mode_changed") { A.setMailModeValue(r.mailMode); const e = new Error("מצב השליחה השתנה בשרת"); e.code = "mode_changed"; throw e; }
      if (!r.ok && r.error === "already_sent") {
        // בקשה מעודכנת מחליפה את הקודמת: רק כשהשרת מזהה את הקודמת כ״דומה״ (אותו מקום ותאריך של אותו משתמש) עוברים אוטומטית ל-again. כל כפילות אחרת (אותה תיקייה כבר נשלחה: לחיצה כפולה, ניסיון חוזר) מציגה את ״שלח שוב בכל זאת״ כרגיל
        if (upd && target === "office" && !again && r.similar === true) { prog.textContent = "שולח את הבקשה המעודכנת…"; return doSend(target, true); }
        // similar: השרת מזהה בקשה קודמת של אותו משתמש בלבד על אותו מקום ותאריך (בקשה של מטיס אחר לעולם לא נספרת ולא מדווחת) — לכן הניסוח בגוף שני. השעה מוצגת רק כשהשרת מסר זמן תקין
        const when = r.sentAt != null && r.sentAt !== "" && !isNaN(new Date(r.sentAt).getTime()) ? ' ב-<b>' + esc(fmtTime(r.sentAt)) + '</b>' : "";
        prog.innerHTML = (r.similar ? 'כבר שלחתם למשרד נוטאם בקשה על אותו מקום ותאריך' : 'הבקשה כבר נשלחה למשרד נוטאם') + when + '. <button type="button" id="sendAgain">שלח שוב בכל זאת</button>';
        document.getElementById("sendAgain").onclick = () => guarded(async () => { await preflight(); prog.textContent = "שולח…"; await doSend("office", true); });
        setGo(true); return;
      }
      if (!r.ok) { const e = new Error(A.msg(r)); e.code = "srv:" + String(r.error || ""); throw e; }
      // הבקשה שונתה בזמן ש-sendRequest היה באוויר: המייל כן יצא (הגרסה שאושרה בחלון), ולכן לא מסתירים אותו — אבל לא מסמנים S.sent, לא מציגים ✔ ולא קישור לתיקייה, ונועלים את החלון. שליחה נוספת תשמור ותשלח את הגרסה העדכנית
      if (S.rev !== rev0 || pkgNow() !== pkg0) {
        const what = newSrv && r.target === "self" ? "הגרסה שאושרה בחלון נשלחה אליך (לא למשרד נוטאם)" : r.mode === "live" ? "הגרסה שאושרה בחלון נשלחה למשרד נוטאם" : "הגרסה שאושרה בחלון נשלחה במצב בדיקה (לא למשרד נוטאם)";
        const m2 = "⚠ " + what + ". הבקשה שונתה בזמן השליחה ולכן הגרסה העדכנית לא נשלחה — יש לסגור את החלון, לאשר ולשלוח מחדש.";
        prog.className = "small err"; prog.textContent = m2; out.className = "small err"; out.textContent = m2;
        setGo(true); ok.disabled = true; return;
      }
      S.sent = { at: r.sentAt, mode: r.mode, to: r.to, target: r.target || "office" };
      // ההודעה לפי מה שהשרת דיווח בפועל (target / mode), לא לפי מה שהתבקש. הכתובת של הבעלים לא מוצגת (רק "בעל המערכת"); פרט ל-copyToIsOwner שמוצג בחלון עצמו
      // חשבון ארגוני: העותק (ובלי כתובת רשומה — גם שליחה לעצמי) אל הארגון; מטיס עצמאי — אליו
      const who = split ? (org ? (toOwner ? "לארגון" : "אליך") : "אליך") : newSrv && !toOwner ? "אליך" : "לבעל המערכת", whoCopy = split && org ? (toOwner ? "לארגון" : "אליך ולארגון") : who;
      let msgHtml;
      if (newSrv && r.target === "self") msgHtml = "נשלח " + who + " ✔ — לא נשלח למשרד נוטאם.";
      else if (r.mode === "live") msgHtml = "נשלחה למשרד נוטאם ✔ (עותק " + whoCopy + ") — <span dir='ltr'>" + esc((r.to || []).join(", ")) + "</span> · " + esc(fmtTime(r.sentAt)) + ".";
      else msgHtml = "נשלח במצב בדיקה " + who + " ✔ — לא נשלח למשרד נוטאם.";
      // התיקייה בדרייב היא של בעל המערכת: הקישור רק למנהל. מטיס רגיל מקבל הודעה בלי קישור (הבקשה נשמרה בארכיון המרכזי כחלק מהשליחה)
      prog.className = "small ok"; prog.innerHTML = msgHtml; out.className = "small ok"; out.innerHTML = msgHtml + (isAdmin() ? ' <a href="' + esc(S.sendFolder.url) + '" target="_blank" rel="noopener">פתח את התיקייה בדרייב</a>' : "");
      // שליחה לעצמי אינה סוגרת את האפשרות לשלוח אחר כך למשרד: האישור מתאפס וצריך לסמן אותו שוב; כל שליחה אחרת נועלת את החלון
      if (newSrv && r.target === "self") { ok.checked = false; ok.disabled = false; setGo(true); } else { setGo(true); ok.disabled = true; }
    };
    const fail = e => { reportFail("send", e); prog.className = "small err"; prog.textContent = "השליחה נכשלה: " + failWhy(e); setGo(!ok.checked); ok.disabled = false; };
    // זרימה אחת בכל רגע: בזמן שמירה/שליחה אי אפשר לסגור את החלון, לפתוח חלון אחר או להתחיל זרימה שנייה
    const guarded = async fn => {
      if (S.sending) { prog.className = "small"; prog.textContent = "שמירה בדרייב בעיצומה — יש להמתין לסיומה וללחוץ שוב."; return; }
      S.sending = true; A.setBusy(true); refreshGate(); closeBtn.disabled = true; setGo(true); ok.disabled = true; prog.className = "small";
      let reopen = "";
      try { await fn(); }
      catch (e) { if (e && (e.code === "mode_changed" || e.code === "dest_changed" || e.code === "request_changed")) reopen = e.code; else fail(e); }
      finally { S.sending = false; A.setBusy(false); refreshGate(); closeBtn.disabled = false; }
      if (reopen) { A.closeModal(); out.className = "small err"; out.textContent = (reopen === "dest_changed" ? "יעד השליחה בשרת (כתובת העותק) השתנה בזמן שהחלון היה פתוח" : reopen === "request_changed" ? "הבקשה שונתה בזמן שהחלון היה פתוח" : "מצב השליחה בשרת השתנה בזמן שהחלון היה פתוח") + " — לא נשלח דבר. נפתח חלון חדש עם המצב העדכני; יש לאשר מחדש."; sendToNotam(); }
    };
    // בדיקות ממש לפני כל שליחה (גם "שלח שוב בכל זאת"): מצב השליחה בשרת, שהבקשה עדיין מוכנה ומאושרת, והסנכרון עם המפה
    const preflight = async () => {
      prog.textContent = "בודק מצב שליחה…";
      const me2 = await A.refresh();
      if (!me2.ok) throw new Error(A.msg(me2));
      if ((A.getMailMode() === "live" ? "live" : "test") !== shown) { const e = new Error("מצב השליחה השתנה"); e.code = "mode_changed"; throw e; }
      // גם היעד שהוצג בחלון (כתובת העותק, האם היא של הבעלים, ויכולת "לעצמי" של השרת) חייב להיות זהה למה שהשרת מדווח עכשיו — אחרת המשתמש אישר טקסט שאינו תואם למציאות
      if (A.hasFeature("sendTarget") !== newSrv || (A.hasFeature("orgSplit") && newSrv) !== split || (split && A.isOrg() !== org) || A.getCopyTo() !== addr || A.getCopyToIsOwner() !== toOwner || (split && (A.getEmail() || "") !== personal)) { const e = new Error("יעד השליחה השתנה"); e.code = "dest_changed"; throw e; }
      if (!S.ready || !$("reviewOk").checked) throw new Error("הבקשה אינה מוכנה לשליחה (בדיקות שלא הושלמו, נתונים ששונו או הצהרה שלא אושרה) — לא נשלח");
      prog.textContent = "בודק סנכרון עם המפה…";
      if (!(await checkSync())) throw new Error("הנתונים אינם מסונכרנים עם מפת החברים — לא נשלח");
      if (!S.ready) throw new Error("הנתונים השתנו מאז הרצת הבדיקות — לא נשלח");
      // אחרונה, אחרי בדיקות המוכנות (אחרת, כשההדמיות עדיין נבנות, החלון היה נסגר ונפתח מחדש בלי שהפתיחה החוזרת תצליח): האישור שסומן בחלון הוא על גרסה אחת בלבד של הבקשה
      if (S.rev !== rev0 || pkgNow() !== pkg0) { const e = new Error("הבקשה שונתה בזמן שהחלון היה פתוח"); e.code = "request_changed"; throw e; }
    };
    // שני היעדים עוברים אותן הגנות: preflight, שמירה בארכיון המרכזי (persistToDrive) והשער S.ready. "למשרד" ובמצב בדיקה = target "office" (בבדיקה השרת שולח ממילא רק למבקש)
    const startSend = target => guarded(async () => {
      await preflight();
      // הגרסה הנוכחית כבר שמורה בדרייב (שמירה אוטומטית או ידנית, או שליחה קודמת שלה — clearOutcome מאפס כל שינוי) — לא שומרים שוב, כדי שהשרת יזהה שליחה כפולה
      // ״עדכנית״: אותה גרסת בקשה, אותו נוהל סיכונים (אסימון החבילה) ואותה יכולת שרת לגבי טופס התיאומים — אחרת נשמרת מחדש, כדי שהמייל יצא עם החבילה הנוכחית ולא עם קבצים ישנים בתיקייה
      if (S.saved && S.saved.rev === S.rev && S.saved.pkg === pkgNow() && S.saved.cap === coordInFolder()) S.sendFolder = S.saved.folder;
      else S.sendFolder = await persistToDrive((n, t, name) => { prog.textContent = "שומר בדרייב… (" + n + "/" + t + ") " + name; });
      if (!S.ready) throw new Error("הנתונים השתנו בזמן השמירה — לא נשלח. הרצו את הבדיקות שוב");
      if (S.rev !== rev0 || pkgNow() !== pkg0) { const e = new Error("הבקשה שונתה בזמן שהחלון היה פתוח"); e.code = "request_changed"; throw e; }
      prog.textContent = "שולח…";
      await doSend(target, false);   // תמיד קודם בלי again: ההגנה מפני כפילות בשרת פעילה גם לבקשה מעודכנת (ראו doSend: מעבר אוטומטי ל-again רק מול הבקשה שמוחלפת)
    });
    go.onclick = () => startSend("office");
    if (selfBtn) selfBtn.onclick = () => startSend("self");
    return m;
  }
  async function copyMail() {
    if (!authed() || !S.res) return;
    const m = O.mail(S.res, S.cfg, withUpdate(mailOpts())), txt = "אל: " + m.to.join(", ") + "\nנושא: " + (m.subjectFull || m.subject) + "\n\n" + m.body;
    try { await navigator.clipboard.writeText(txt); } catch (e) { const t = document.createElement("textarea"); t.value = txt; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); } catch (e2) { /* ignore */ } t.remove(); }
    $("btnCopy").textContent = "הועתק ✔"; setTimeout(() => { $("btnCopy").textContent = "העתק טקסט מייל"; }, 2000);
  }

  const r_name = (cfg, iso) => (cfg.borders[iso] || {}).name || iso;
  /* ---------- בדיקה עצמית ---------- */
  async function selfTest() {
    const out = [], add = (name, ok, detail) => out.push({ name, ok, detail: detail || "" });
    try {
      const [exp, near, far, ext, rev, nsnap] = await Promise.all(["selftest/expected.json", "selftest/yarkon/near.json", "selftest/yarkon/far.json", "selftest/yarkon/ext.json", "selftest/yarkon/reverse.json", "selftest/notam-data.snap.json"].map(getJson));
      const cfg = S.cfg, inp = Object.assign({}, exp.input, { purpose: cfg.purposes[0], aircraft: [cfg.aircraft[0]], vlos: true, siteName: "בדיקה", requesterName: "בודק", requesterPhone: "050-0000000", requesterOrg: "בודק", callsign: "", registration: "", contacts: [{ name: "א", phone: "050-0000001" }, { name: "ב", phone: "050-0000002" }] });
      const data = { zones: S.data.zones, inpa: S.data.inpa, agri: S.data.agri, notams: nsnap.notams, notamFetchedIso: nsnap.fetched_iso, near, far, ext, reverse: rev };
      const res = C.analyze(inp, data, cfg, new Date(exp.now));
      const near1 = (a, b, tol) => Math.abs(a - b) <= tol;
      exp.items.forEach(e => { const it = res.nearScan.items.find(i => i.title === e.title); add("מכשול: " + e.title + " — " + e.d + " מ׳", !!it && near1(it.d, e.d, e.tol || 1.5) && it.zone === e.zone, it ? "חושב " + it.d.toFixed(1) + " מ׳" : "לא נמצא"); });
      add("מספר המכשולים והתשתיות (" + exp.items.length + ")", res.nearScan.items.length === exp.items.length, "נמצאו " + res.nearScan.items.length);
      exp.zones.forEach(e => { const z = [...res.zones.inside, ...res.zones.near].find(x => x.id === e.id); add("אזור " + e.id + " במרחק " + e.d + " מ׳", !!z && near1(z.d, e.d, e.tol || 1.5) && (e.where === "near" ? res.zones.near.includes(z) : res.zones.inside.includes(z)), z ? "חושב " + z.d.toFixed(1) : "לא נמצא"); });
      add("שקיעות " + exp.sunset.join(", "), JSON.stringify(res.sun.map(r => r.sunset)) === JSON.stringify(exp.sunset), res.sun.map(r => r.sunset).join(", "));
      add("המרה לרגל: " + exp.heightM + " מ׳ = " + exp.ft + " רגל", near1(res.ft, exp.ft, 0.01), res.ft.toFixed(3));
      add("DMS של הנקודה", C.dmsLat(inp.lat) === exp.dmsLat && C.dmsLon(inp.lon) === exp.dmsLon, C.dmsLat(inp.lat) + " " + C.dmsLon(inp.lon));
      add("הצעת שם המקום", res.siteSuggestion === exp.siteSuggestion, res.siteSuggestion);
      add("נוטמים רלוונטיים", JSON.stringify(res.notams.hits.map(h => h.id).sort()) === JSON.stringify(exp.notamHits.slice().sort()), res.notams.hits.map(h => h.id).join(", "));
      const rows = O.buildForm(res, cfg);
      add("בטופס 17 שדות", rows.length === 17, String(rows.length));
      add("אין מילות 'טרם נבדק' בטופס", !/טרם נבדק|לא נבדק/.test(rows.map(r => r.text).join(" ")), "");
      for (const b of exp.borders || []) {
        const bx = await getJson("selftest/" + b.fixture + "/ext.json");
        const r = C.analyzeBorders(new C.Proj(b.lat, b.lon), bx, cfg, b.R).find(y => y.iso === b.iso);
        add("גבול " + r_name(cfg, b.iso) + " — " + b.d + " מ׳ (" + b.fixture + ")", !!r && near1(r.d, b.d, b.tol) && r.violates === b.violates, r ? "חושב " + r.d.toFixed(1) : "לא זוהה");
      }
      const kml = O.kml(res, data, cfg);
      add("KML תקין (XML)", new DOMParser().parseFromString(kml, "application/xml").getElementsByTagName("parsererror").length === 0, kml.length + " תווים");
    } catch (e) { add("טעינת נתוני הבדיקה", false, e.message); }
    const ok = out.every(x => x.ok);
    $("stList").innerHTML = out.map(x => '<li class="' + (x.ok ? "ok" : "no") + '">' + (x.ok ? "✔ " : "✖ ") + esc(x.name) + (x.detail ? ' <span class="hint">— ' + esc(x.detail) + "</span>" : "") + "</li>").join("");
    S.selfFailed = !ok;
    setStatus("selftest", ok, ok ? "" : out.filter(x => !x.ok).map(x => x.name).join("; "), { maint: true, adv: true });   // שמות הבדיקות שנכשלו: למנהל ולמי שיש לו תצוגה מתקדמת (התיבה גלויה לו); מטיס אחר מקבל בשער את הניסוח הניטרלי
    renderSelftestBanner();
    return ok;
  }

  /* ---------- אתחול ---------- */
  async function init() {
    if (H) { H.wire(); attachHelp(); }   // לחצני ״!״ ליד כפתורי הדף (ההסברים ב-HELP)
    applyRole();   // עד שהתחברות מזוהה — המייל הידני (#manualMail) מוסתר (נכשל סגור); המנהל מקבל אותו ב-req-auth
    initMap();
    setAreaKind("circle", true);   // סוג האזור תמיד מתחיל בנקודה ורדיוס (גם אם הדפדפן שחזר את בחירת הרדיו מההיסטוריה — הממשק והמצב לא יסתדרו אחרת)
    try { initLayerUi(); } catch (e) { logLayerErr("initLayerUi", e); }   // מתגי האיסורים והנוטמים + פס הסיכום (גם כשהמפה לא נטענה: המתגים מושבתים עם הסבר); כשל בהם לעולם לא עוצר את האתחול
    const okCfg = await loadStatic();
    // התנתקות מכל סיבה (auth.js): איפוס מלא וטעינה מחדש; preventDefault = ui.js מטפל (auth.js לא מציג כיסוי בדף הישן — הכיסוי יוצג בדף הנקי, עם ההודעה)
    document.addEventListener("req-logout", ev => { ev.preventDefault(); resetPage(); });
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("req-auth", ev => {   // משתמש אחר באותו דף לא יורש דבר מקודמו (הגנה בעומק: ההתנתקות כבר מטעינה את הדף מחדש, כך שהמקרה הזה אינו אמור להתרחש)
      const u = ev.detail && ev.detail.user;
      if (!u) return;
      if (S.lastUser && S.lastUser !== u) { resetPage(); return; }
      if (!S.lastUser) enterUser(u);
      S.lastUser = u;
      applyRole();
      renderSyncBanner(); refreshGate();   // התפקיד ידוע רק עכשיו: הודעות הסנכרון והשער מוצגות לפי תפקיד
    });
    // התצוגה המתקדמת של המשתמש המחובר השתנתה (המנהל החליף אותה; נקלטה ברענון me): הכלים הפנימיים מוצגים / מוסתרים, ואם יש בקשה — סעיף ההגשה בדף ובקובץ ה-Word משתנה איתה, ולכן התוצאות שנשמרו או נשלחו אינן הגרסה הנוכחית (clearOutcome; נשמרת שוב אוטומטית)
    document.addEventListener("req-adv", () => {
      applyRole(); renderSyncBanner();   // הודעת הסנכרון נבחרת לפי תפקיד (מנהל מקבל פירוט) — מצוירת מחדש גם במעבר לתצוגת נרשם רגיל ובחזרה
      if (lastSteps && !S.running) progress(planned(lastSteps));   // סעיף 3 לפי התפקיד החדש (נשלל — בלי הפירוט הטכני שנשאר מהרצה קודמת)
      if (lastFail && !S.running && $("e_run").textContent) $("e_run").textContent = runFailText(lastFail);
      if (S.res && !S.resetting && !S.running) { clearOutcome(); renderAll(); }
    });
    try { if (window.ReqMyReq) window.ReqMyReq.hook({ loadBase: myreqLoadBase, busy: myreqBusy, inProgress: myreqInProgress }); } catch (e) { /* ״הבקשות שלי״ היא תוספת: כשל בחיבור לא עוצר את האתחול */ }
    try { if (window.ReqNoticeUI) window.ReqNoticeUI.hook({ analyze: recheckAnalyze, advise: noticeAdvise, busy: myreqBusy }); } catch (e) { /* ״הודעה על טיסה״ היא תוספת: כשל בחיבור לא עוצר את האתחול */ }
    try { if (window.ReqRecheckUI) window.ReqRecheckUI.hook({ analyze: recheckAnalyze, loadUpdate: recheckLoadUpdate, busy: myreqBusy, inProgress: myreqInProgress }); } catch (e) { /* ״בדיקה חוזרת״ היא תוספת: כשל בחיבור לא עוצר את האתחול */ }
    // ״דיווח לגורמים נוספים״ (js/partiesui.js): דגל features.parties כבוי / מודול לא נטען ← לא נוצר דבר בדף. changed = onSoftInputChange (אותו תזמון של כל שדה רך), store = אחסון לפי המשתמש
    try { const U = PUI(); if (U && okCfg) { U.hook({ changed: () => { S.autoSlowUntil = Date.now() + AUTO_SLOW_MS + 5000; onSoftInputChange(); }, store: { get: () => lsGet(PARTIES_KEY), set: v => lsSet(PARTIES_KEY, v), del: () => lsDel(PARTIES_KEY) }, now: () => new Date() }); U.mount(S.cfg); U.onCoord(downloadCoord); } } catch (e) { /* תוספת: כשל בחיבור לא עוצר את האתחול */ }
    try { const U = SUI(); if (U && okCfg) { U.hook({ info: soraInfo, base: baseName, download, authed, rev: () => S.rev, stale: () => !!S.stale, backup: soraBackup, pkg: onSoraPkg }); U.mount(S.cfg); } } catch (e) { /* תוספת: כשל בחיבור לא עוצר את האתחול */ }
    window.ReqAuth.init(S.cfg);
    ["radius", "height", "dateFrom", "dateTo", "timeFrom", "timeTo"].forEach(id => $(id).addEventListener("input", () => { if (id === "radius") drawCircles(); onScanInputChange(); }));
    // נתיב: סוג האזור, הרוחב, כפתורי ״מחק אחרונה״ ו״נקה״, הדבקת רשימה, ועריכה / הסרה של נקודה בשורה (ייצוג אחד, delegation); עריכת שורה ב-change (לא input) — הקלדה חלקית לא מזיזה את הנתיב
    ["akCircle", "akRoute", "akPoly"].forEach(id => $(id).addEventListener("change", () => { if ($(id).checked) setAreaKind(id === "akRoute" ? "route" : id === "akPoly" ? "poly" : "circle"); }));
    $("erBtn").onclick = toggleErase; $("erUndo").onclick = undoErase;
    if ($("npBtn")) $("npBtn").onclick = toggleNewPart; if ($("npCancel")) $("npCancel").onclick = toggleNewPart;   // ״קטע חדש״ (הכפתור בלוח הכלים; ״ביטול״ בפס הירוק שמעל המפה)
    $("halfWidth").addEventListener("input", () => { drawRoute(); routeInfoLine(); onScanInputChange(); });
    $("rtUndo").onclick = undoRoutePoint; $("rtClear").onclick = clearRoute; $("rtApply").onclick = applyRouteText;
    $("rtFileBtn").onclick = () => { if (!routeBusy()) $("rtFile").click(); };
    $("rtFile").onchange = () => { const f = $("rtFile").files && $("rtFile").files[0]; $("rtFile").value = ""; if (f) applyRouteFile(f); };
    $("routeList").addEventListener("change", ev => { const row = ev.target.closest && ev.target.closest("[data-rt]"); if (row) editRoutePoint(+row.dataset.rt, ev.target); });
    $("routeList").addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-rtrm]"); if (b) removeRoutePoint(+b.dataset.rtrm); });
    $("coord").addEventListener("change", () => { const c = C.parseCoordInput($("coord").value); if (c) setCenter(c.lat, c.lon, true); else scheduleLayerUpdate(); });   // טקסט שאינו נ״צ: הפס מתעדכן להנחיה (layerPoint), ולא ממשיך להציג את הנקודה הקודמת
    ["siteName", "purpose", "vlos", "reqName", "reqPhone", "reqOrg", "reqCallsign", "reqReg", "knownObs", "visitDate", "visitNotes"].forEach(id => (id === "visitDate" ? ["input", "change"] : ["input"]).forEach(ev => $(id).addEventListener(ev, () => { if (id.startsWith("req")) savePerson(); onSoftInputChange(); })));
    // אנשי קשר ומשתתפים: מאזין אחד (delegation) לכל השורות; הוספה והסרה של שורות ב-click
    $("personBox").addEventListener("input", ev => { if (ev.target.closest && ev.target.closest(".plist")) { savePerson(); onSoftInputChange(); } });
    $("personBox").addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-rm]"); if (b) removeRow(b); });
    $("addContact").onclick = () => addRow("contacts"); $("addPart").onclick = () => addRow("participants");
    $("aircraft").addEventListener("change", onSoftInputChange);
    $("aircraft").addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-acrm]"); if (b) removeAircraft(+b.dataset.acrm); });
    $("acAdd").onclick = addAircraft; $("acNew").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); addAircraft(); } });
    $("puAdd").onclick = addPurpose; $("puNew").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); addPurpose(); } });
    $("purpose").addEventListener("change", () => { $("puMsg").textContent = ""; });   // הודעת ההוספה האחרונה ("כבר ברשימה — נבחרה") לא נשארת אחרי שבחרו מהות אחרת
    $("puList").addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest("[data-purm]"); if (b) removePurpose(+b.dataset.purm); });
    $("incChecks").addEventListener("change", () => { if (S.res) { clearOutcome(); renderReport(); scheduleAutoSave(); } });
    { const ab = $("advBox"); if (ab) ab.addEventListener("change", onAdvChange); }   // תיבות ״ראיתי / קיבלתי אישור״ של ההודעות (delegation; הפאנל נבנה מחדש בכל רינדור)
    $("runBtn").onclick = run; $("qBtn").onclick = searchPlace; placeKeys(); $("q").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); searchPlace(); } });
    $("btnPrint").onclick = printReport;
    $("btnMail").addEventListener("click", ev => { if (!S.ready || !authed()) ev.preventDefault(); });   // Enter/הפעלה תוכנתית על הקישור כשהבקשה אינה מוכנה (השער S.ready) — לא פותח את תוכנת המייל, ולא משנה כיצד ה-href נקבע
    $("btnKml").onclick = downloadKml;
    IMGS.forEach(m => { $(m.btn).onclick = () => downloadImg(m); });
    $("btnDocx").onclick = downloadDocx;
    $("btnZip").onclick = downloadZip;
    $("btnDraft").onclick = downloadDraft;
    $("mAdd").onclick = addManual;
    $("mPick").onclick = () => { S.pick = true; $("mPick").textContent = "לחצו על המפה למעלה…"; $("map").scrollIntoView({ behavior: "smooth", block: "center" }); };
    $("reviewOk").addEventListener("change", onReviewChange);
    $("btnCopy").onclick = copyMail;
    $("btnMore").onclick = () => { const p = $("moreOptions"), open = p.hidden; p.hidden = !open; $("btnMore").setAttribute("aria-expanded", String(open)); };   // ״אפשרויות נוספות״: פותח / סוגר את ההורדות (סגור כברירת מחדל)
    $("btnDrive").onclick = () => saveToDrive(false);
    $("btnSend").onclick = sendToNotam;
    $("wipePerson").onclick = wipePerson;
    $("stRun").onclick = selfTest;
    renderManual();
    setStatus("selftest", false, "טרם הורצה");
    if (okCfg) await selfTest();
    window.__REQ = { S, C, O, M, run, selfTest, setCenter, readInputs, userKey: ukey, autoPending: () => autoTimer !== null, bkState: () => ({ ledger: bkLedger.size, busy: bkBusy.size, offer: !!S.bkOffer, inst: bkInst ? bkInst.state() : null, bk: S.bk ? { rid: S.bk.rid, who: S.bk.who, place: S.bk.place, day: S.bk.day } : null }), setAreaKind, addRoutePoint, removeRoutePoint, undoRoutePoint, clearRoute, setRoute };   // autoPending: לבדיקות — האם שמירה אוטומטית ממתינה
    window.__REQ_READY = true;
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
