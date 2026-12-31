/* © 2026 הארגון הישראלי לרחפנים (ICD) — כל הזכויות שמורות · © 2026 Israel Drone Organization (ICD) — All rights reserved · LICENSE */
/* ReqNoticeUI — חלון "הודעה על טיסה": טופס קצר → הבדיקות של בקשת הטיסה (אזורי איסור והגבלה, נוטמים, מכשולים, מנחתים, מרחב אווירי) → סיכום על המסך
   ובמייל. הלוגיקה (בדיקת הטופס, בניית הסיכום) ב-js/notice.js; השליחה — פעולת flightNotice בשרת (Code.gs). דפדפן בלבד.
   כללי ברזל: (1) הכפתור והחלון זמינים רק כשהחשבון כולל את השירות (ReqAuth.canNotice: השרת מדווח "notice" וגם access.notice); (2) הניתוח הוא הניתוח הקיים
   של ui.js (recheckAnalyze) — בלי לגעת בטופס בקשת הטיסה ובלי לכתוב ל-S.res; (3) לא נשלח דבר אם הבדיקה לא הושלמה; (4) הערכים נכנסים ל-HTML רק דרך esc;
   (5) כתובת המייל של המשרד אינה מופיעה כאן — המסך אומר רק "למשרד הארגון" כשהשרת במצב ניסיון.
   מפה: הקשה על המפה (או גרירת הסמן, או "המיקום שלי") ממלאת את שדה הקואורדינטות, וההקלדה בשדה מזיזה את הסמן; המפה היא נוחות בלבד — השדה הוא המקור, וכשהספרייה
   לא נטענה הטופס עובד כרגיל. כלי טיס: הוספה חופשית (עד 6 בכל הודעה, כמו בשרת) והסרה, נשמרת במכשיר לפי המשתמש (localStorage) — אין שינוי שרת.
   hook({analyze, advise, busy})  ui.js מחבר את הניתוח הטרי ואת ההודעות (advisory);  open() — פותח את החלון;  mount(el) — מציג את הטופס בתוך מסך (האפליקציה הנפרדת) */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./core.js"), require("./recheck.js"), require("./notice.js"));
  else root.ReqNoticeUI = factory(root.ReqCore, root.ReqRecheck, root.ReqNotice);
})(typeof self !== "undefined" ? self : this, function (C, R, N) {
  "use strict";
  const STR = {
    title: "הודעה על טיסה", intro: "ממלאים את פרטי הטיסה, והמערכת בודקת אותה מול אזורי האיסור וההגבלה, הנוטמים, המכשולים, המנחתים והמרחב האווירי — ושולחת לכם סיכום במייל.",
    date: "תאריך הטיסה", from: "משעה", to: "עד שעה", coord: "מיקום (קואורדינטות)", coordPh: "32.0853, 34.7818", radius: "רדיוס (מטר)", height: "גובה טיסה (מטר)",
    aircraft: "כלי טיס", purpose: "מהות הטיסה", vlos: "קשר עין", yes: "כן", no: "לא", site: "שם המקום (לא חובה)", name: "שם המטיס (לא חובה)", phone: "טלפון (לא חובה)",
    ack: "אני מודע/ת לכך ש" + N.RESP, go: "בדיקה ושליחת סיכום", checking: "בודק מול אזורי האיסור, הנוטמים ו-OpenStreetMap… (עד כדקה)", sending: "שולח את הסיכום…",
    sentYou: "הסיכום נשלח אליכם במייל.", sentOffice: "שלב ניסיון: הסיכום נשלח למשרד הארגון בלבד, ולא אליכם.", retry: "שליחה מחדש", again: "הודעה חדשה",
    noHook: "השירות עדיין נטען — נסו שוב בעוד רגע.", failed: "הבדיקה לא הושלמה, ולכן לא נשלח דבר.", sendFailed: "הסיכום לא נשלח.", close: "סגור",
    mapTitle: "סימון מקום הטיסה על המפה", mapAria: "מפה לסימון מקום הטיסה", mapHint: "הקישו על המפה כדי לסמן את מקום הטיסה (אפשר לגרור את הסמן). הקואורדינטות יתמלאו לבד.",
    mapNo: "המפה לא נטענה (אין חיבור לספריית המפות) — אפשר להקליד קואורדינטות בשדה שמתחת.", mapPicked: "הנקודה סומנה. אפשר לגרור את הסמן לדיוק, או לשנות את הרדיוס.",
    locate: "📍 המיקום שלי", locating: "מאתר את המיקום…", locateFail: "לא הצלחנו לאתר את המיקום. אפשר לסמן על המפה.", locateNo: "הדפדפן לא מאפשר איתור מיקום. אפשר לסמן על המפה.",
    sat: "תצלום אוויר", street: "מפת רחובות", outside: "הנקודה מחוץ לתחום ישראל והסביבה",
    acNew: "כלי טיס אחר (דגם)", acAdd: "הוספה", acDel: "הסרה", acEmpty: "יש להקליד את דגם כלי הטיס.", acMax: "אפשר לבחור עד 6 כלי טיס בהודעה אחת.", acKeep: "אפשר לשמור עד 12 כלי טיס נוספים. הסירו אחד כדי להוסיף.",
    acHint: "לא ברשימה? הקלידו את הדגם ולחצו ״הוספה״ — הוא יישמר במכשיר הזה להודעות הבאות.",
    purposePh: "למשל: צילום אירוע, מיפוי חקלאי, בדיקת תשתית — אפשר לפרט", purposePick: "בחירה מהירה:", purposeFull: "השדה מלא — מחקו חלק מהטקסט כדי להוסיף.",
    locateRough: "המיקום משוער — דיוק של כ-{m} מטר. גררו את הסמן אל המקום המדויק."
  };
  const HELP = "אחרי השליחה מוצג כאן הסיכום, והוא נשלח גם למייל שבחשבון. הסיכום מציין מה נבדק, מתי, ומה נמצא. אם נמצא משהו בטווח הבדיקה — הוא מסומן ״חובה לנקוט זהירות משנה״.";
  const AC_MAX = 6, AC_KEEP = 12;   // AC_MAX זהה לשרת ול-notice.js (עד 6 כלי טיס בהודעה); AC_KEEP — כמה כלי טיס נוספים נשמרים במכשיר
  const IL = { lat: 31.5, lon: 35.0, zoom: 8, latMin: 29, latMax: 34, lonMin: 34, lonMax: 36.5 };   // תחום ישראל והסביבה — זהה לבדיקה ב-notice.js
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const $ = id => (typeof document !== "undefined" ? document.getElementById(id) : null);
  // שדות השגיאה e_* קיימים גם בטופס בקשת הטיסה שבאותו דף — מחפשים רק בתוך טופס ההודעה
  const errEl = f => { const fm = $("ntForm"); return fm ? fm.querySelector("#e_" + f) : null; };
  const A_ = () => (typeof window !== "undefined" && window.ReqAuth) || null;
  const ST = { hooks: null, seq: 0, modal: null, busy: false, last: null };
  const NM = { map: null, marker: null, circle: null, sat: null, osm: null, base: "sat", locating: false };
  const CSS = ".nt .ntRow{display:flex;flex-wrap:wrap;gap:8px}.nt .ntRow>label{flex:1 1 130px}.nt .ntCaution{border:2px solid #ffb347;background:rgba(255,179,71,.12);border-radius:10px;padding:8px 12px;margin:10px 0}" +
    ".nt .ntCaution ul{margin:6px 0 0;padding-inline-start:20px}.nt .ntSec h4{margin:12px 0 4px}.nt .ntSec ul{list-style:none;margin:0;padding:0}.nt .ntSec li{padding:2px 0}.nt .nt-warn{color:#ffb347}.nt .nt-ok{color:#7ddc9a}" +
    ".nt .ntResp{margin:12px 0 4px}.nt .ntStat{min-height:1.4em;margin:8px 0}.nt .ntAc{display:flex;flex-wrap:wrap;gap:6px 14px}.nt .ntAc label{display:flex;gap:6px;align-items:center}" +
    ".nt .ntFld{display:flex;flex-direction:column;gap:5px;font-size:12.5px;color:var(--muted,#8fa0ba);font-weight:500;margin:8px 0}.nt .ntFld>b{color:var(--ink,#e9eff9);font-weight:700;font-size:13px}" +
    ".nt .ntAcW{display:inline-flex;align-items:center;gap:4px}.nt .ntAcDel{min-height:28px;padding:0 8px;line-height:1;border-radius:8px}" +
    ".nt .ntAcAdd{display:flex;gap:8px;margin:6px 0 2px}.nt .ntAcAdd input{flex:1;min-width:0}" +
    ".nt .ntChips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 8px}.nt .ntChip{min-height:32px;padding:4px 12px;font-weight:500;border-radius:16px}" +
    ".nt textarea#ntPurpose{min-height:64px}" +
    ".nt .ntMapBox{margin:10px 0}.nt .ntMapBox>b{display:block;color:var(--ink,#e9eff9);font-size:13px;margin-bottom:6px}" +
    ".nt .ntMap{height:min(340px,48vh);min-height:240px;border-radius:12px;border:1px solid var(--line,#22304a);background:#060a12;direction:ltr;isolation:isolate}" +
    ".nt .ntMapBar{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.nt .ntMapBar button{min-height:36px;padding:6px 12px}.nt .ntMapBar button[aria-pressed=true]{border-color:#67d8e8;color:#67d8e8}" +
    ".nt .ntMapMsg{min-height:1.4em;margin:4px 0}";
  function ensureStyle() { if (typeof document === "undefined" || document.getElementById("ntStyle")) return; const s = document.createElement("style"); s.id = "ntStyle"; s.textContent = CSS; document.head.appendChild(s); }
  const cfgOf = () => { const A = A_(); return (A && A.cfg) || {}; };
  const todayYmd = () => C.ilToday(new Date());

  /* ---------- כלי טיס: רשימת התצורה + מה שהמטיס הוסיף (נשמר במכשיר, לפי משתמש) ---------- */
  const acKey = () => C.userKey("ReqNoticeAc", (A_() && A_().user) || "");   // כמו שאר האחסון במכשיר: שם המשתמש אינו נכתב במפתח, ובלי משתמש — אין מפתח
  const sameAc = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  function loadMyAc(cfgList) {
    try {
      const k = acKey(); if (!k || typeof localStorage === "undefined") return [];
      const raw = JSON.parse(localStorage.getItem(k) || "[]"), out = [];
      (Array.isArray(raw) ? raw : []).slice(0, 100).forEach(x => { if (typeof x !== "string" || out.length >= AC_KEEP) return; const n = N.clean(x, N.LIMITS.aircraft); if (n && !out.some(o => sameAc(o, n)) && !cfgList.some(o => sameAc(o, n))) out.push(n); });
      return out;
    } catch (e) { return []; }
  }
  function saveMyAc() {
    const list = Array.prototype.map.call(document.querySelectorAll('#ntAcList input[data-my="1"]'), i => i.value).slice(0, AC_KEEP);
    try { const k = acKey(); if (k && typeof localStorage !== "undefined") localStorage.setItem(k, JSON.stringify(list)); } catch (e) { /* פרטיות/חסימה: הרשימה נשארת עד סגירת הדף */ }
  }
  function acItemHtml(name, checked, mine) {
    return '<span class="ntAcW"><label><input type="checkbox" name="ntAc" value="' + esc(name) + '"' + (mine ? ' data-my="1"' : "") + (checked ? " checked" : "") + "> " + esc(name) + "</label>" +
      (mine ? '<button type="button" class="ntAcDel" data-ac="' + esc(name) + '" aria-label="' + esc(STR.acDel + " " + name) + '" title="' + esc(STR.acDel) + '">×</button>' : "") + "</span>";
  }
  const acMsg = t => { const e = errEl("aircraft"); if (e) e.textContent = t || ""; if (!t) { const n = $("ntAcNew"); if (n) n.classList.remove("bad"); } };
  const acChecked = () => document.querySelectorAll('input[name="ntAc"]:checked').length;
  function acAdd() {
    const inp = $("ntAcNew"), list = $("ntAcList"); if (!inp || !list) return;
    const name = N.clean(inp.value, N.LIMITS.aircraft);
    if (!name) { acMsg(STR.acEmpty); return; }
    const all = Array.prototype.slice.call(list.querySelectorAll('input[name="ntAc"]')), dup = all.find(i => sameAc(i.value, name));
    if (dup) { if (!dup.checked && acChecked() >= AC_MAX) { acMsg(STR.acMax); return; } dup.checked = true; inp.value = ""; acMsg(""); return; }
    if (list.querySelectorAll('input[data-my="1"]').length >= AC_KEEP) { acMsg(STR.acKeep); return; }
    const mark = acChecked() < AC_MAX;
    list.insertAdjacentHTML("beforeend", acItemHtml(name, mark, true));
    inp.value = ""; acMsg(mark ? "" : STR.acMax); saveMyAc();
  }
  function acChange(ev) { if (ev.target && ev.target.name === "ntAc") acMsg(""); }   // סימון/ביטול סימון — השגיאה הקודמת כבר לא רלוונטית
  function acClick(ev) {
    const b = ev.target && ev.target.closest ? ev.target.closest(".ntAcDel") : null;
    if (!b) return;
    const w = b.closest(".ntAcW"); if (w) w.remove();
    acMsg(""); saveMyAc();
  }

  /* ---------- מפה (Leaflet): נוחות בלבד — שדה הקואורדינטות הוא המקור ---------- */
  const inIl = p => !!p && isFinite(p.lat) && isFinite(p.lon) && p.lat >= IL.latMin && p.lat <= IL.latMax && p.lon >= IL.lonMin && p.lon <= IL.lonMax;
  const fmtLL = (lat, lon) => lat.toFixed(6) + ", " + lon.toFixed(6);
  const mapMsg = t => { const e = $("ntMapMsg"); if (e) e.textContent = t || ""; };
  const coordErr = t => { const e = errEl("coord"); if (e) e.textContent = t || ""; const c = $("ntCoord"); if (c && !t) c.classList.remove("bad"); };
  function radiusNow() {
    const lim = cfgOf().defaults || {}, v = $("ntRadius") ? Number($("ntRadius").value) : NaN;
    return v > 0 && isFinite(v) ? Math.min(v, 50000) : (Number(lim.radius_m) > 0 ? Number(lim.radius_m) : 100);
  }
  function mapDestroy() {
    if (NM.map) { try { NM.map.remove(); } catch (e) { /* המכל כבר הוסר מהדף */ } }
    NM.map = NM.marker = NM.circle = NM.sat = NM.osm = null; NM.base = "sat"; NM.locating = false;
  }
  // מציב את הסמן והמעגל. o.write: לכתוב את השדה; o.view: "fit" — למרכז ולקרב כשהנקודה מחוץ לתצוגה/רחוקה; "none" — בלי להזיז את המפה
  function mapPlace(lat, lon, o) {
    o = o || {};
    if (!NM.map || typeof L === "undefined") return;
    const ll = L.latLng(lat, lon);
    if (!NM.marker) {
      NM.marker = L.marker(ll, { draggable: true, keyboard: false, title: STR.mapTitle }).addTo(NM.map);
      NM.marker.on("dragend", () => { const p = NM.marker.getLatLng().wrap(); mapPicked(p.lat, p.lng, { view: "none" }); });
      NM.circle = L.circle(ll, { radius: radiusNow(), color: "#22c55e", weight: 3, fillColor: "#22c55e", fillOpacity: 0.22, interactive: false }).addTo(NM.map);
    } else { NM.marker.setLatLng(ll); NM.circle.setLatLng(ll).setRadius(radiusNow()); }
    if (o.view === "fit" && (NM.map.getZoom() < 13 || !NM.map.getBounds().contains(ll))) NM.map.setView(ll, Math.max(NM.map.getZoom(), 15));
  }
  // נקודה שנבחרה על המפה (הקשה / גרירה / איתור): כותב את השדה ומציג שגיאה מיד אם היא מחוץ לתחום
  function mapPicked(lat, lon, o) {
    const c = $("ntCoord"); if (c) c.value = fmtLL(lat, lon);
    mapPlace(lat, lon, o);
    if (inIl({ lat, lon })) { coordErr(""); mapMsg(STR.mapPicked); } else { coordErr(STR.outside); const el = $("ntCoord"); if (el) el.classList.add("bad"); mapMsg(""); }
  }
  // מהשדה למפה: הקלדה מזיזה את הסמן; סיום ההקלדה (change) גם מרכז את המפה אליו
  function mapClear() {
    if (NM.marker) { try { NM.marker.remove(); } catch (e) { /* ignore */ } NM.marker = null; }
    if (NM.circle) { try { NM.circle.remove(); } catch (e) { /* ignore */ } NM.circle = null; }
  }
  function mapFromField(final) {
    if (!NM.map) return;
    const c = $("ntCoord"), p = c ? C.parseCoordInput(N.clean(c.value, 120)) : null;   // אותו ניקוי כמו בשליחה (סימני כיוון נעלמים)
    if (inIl(p)) mapPlace(p.lat, p.lon, { view: final ? "fit" : "none" });
    else if (NM.marker) { mapClear(); mapMsg(STR.mapHint); }   // השדה ריק או לא תקין — המפה לא מציגה נקודה שאינה בטופס
  }
  function setBase(which) {
    if (!NM.map || !NM.sat || !NM.osm) return;
    const on = which === "osm" ? NM.osm : NM.sat, off = which === "osm" ? NM.sat : NM.osm;
    if (NM.map.hasLayer(off)) NM.map.removeLayer(off);
    if (!NM.map.hasLayer(on)) on.addTo(NM.map);
    NM.base = which === "osm" ? "osm" : "sat";
    const bs = $("ntBaseSat"), bo = $("ntBaseOsm"); if (bs) bs.setAttribute("aria-pressed", NM.base === "sat" ? "true" : "false"); if (bo) bo.setAttribute("aria-pressed", NM.base === "osm" ? "true" : "false");
  }
  function locateMe() {
    if (!NM.map || NM.locating) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) { mapMsg(STR.locateNo); return; }
    NM.locating = true; mapMsg(STR.locating);
    let fin = false;
    const tm = setTimeout(() => { if (!fin) { fin = true; NM.locating = false; mapMsg(STR.locateFail); } }, 20000);   // הדפדפן לא תמיד קורא לאף פונקציה (חלון ההרשאה נסגר בלי תשובה)
    const done = () => { clearTimeout(tm); const was = fin; fin = true; NM.locating = false; return was; };
    try {
      navigator.geolocation.getCurrentPosition(pos => {
        if (done() || !NM.map) return;
        const lat = pos.coords.latitude, lon = pos.coords.longitude, acc = Number(pos.coords.accuracy);
        if (!inIl({ lat, lon })) { mapMsg(STR.outside); return; }
        mapPicked(lat, lon, { view: "none" }); NM.map.setView([lat, lon], 17);
        if (isFinite(acc) && acc > 300) mapMsg(STR.locateRough.replace("{m}", String(Math.round(acc))));   // איתור גס (אינטרנט/רשת) — לא להציג אותו כמדויק
      }, () => { if (done()) return; mapMsg(STR.locateFail); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    } catch (e) { done(); mapMsg(STR.locateFail); }
  }
  function mapInit() {
    mapDestroy();
    const box = $("ntMap"); if (!box) return false;
    const noMap = () => { box.textContent = STR.mapNo; box.style.minHeight = "0"; box.style.height = "auto"; box.style.padding = "12px"; box.style.direction = "rtl"; box.style.textAlign = "right"; const bar = box.parentNode && box.parentNode.querySelector(".ntMapBar"); if (bar) bar.style.display = "none"; mapMsg(""); return false; };
    if (typeof L === "undefined" || !L || typeof L.map !== "function") return noMap();
    try {
      const m = L.map(box, { attributionControl: true, scrollWheelZoom: false }).setView([IL.lat, IL.lon], IL.zoom);
      NM.map = m;
      NM.sat = L.tileLayer(ESRI, { maxZoom: 19, attribution: "Esri World Imagery" }); NM.osm = L.tileLayer(OSM, { maxZoom: 19, attribution: "OpenStreetMap" });
      NM.sat.addTo(m);
      m.on("click", e => { const p = e.latlng.wrap(); mapPicked(p.lat, p.lng, { view: "fit" }); });
      const bs = $("ntBaseSat"), bo = $("ntBaseOsm"), lc = $("ntLocate"), cd = $("ntCoord"), rd = $("ntRadius");
      if (bs) bs.onclick = () => setBase("sat"); if (bo) bo.onclick = () => setBase("osm"); if (lc) lc.onclick = locateMe;
      if (cd) { cd.addEventListener("input", () => mapFromField(false)); cd.addEventListener("change", () => mapFromField(true)); }
      if (rd) rd.addEventListener("input", () => { if (NM.circle) NM.circle.setRadius(radiusNow()); });
      mapMsg(STR.mapHint);
      mapFromField(true);   // שדה שכבר מולא (למשל אחרי "הודעה חדשה") — הסמן מוצג עליו
      const fix = () => { if (NM.map === m) { try { m.invalidateSize(); } catch (e) { /* ignore */ } } };
      setTimeout(fix, 0); setTimeout(fix, 350);   // החלון/הכיסוי נפתחים אחרי היצירה: מידות המכל מתעדכנות
      return true;
    } catch (e) { mapDestroy(); return noMap(); }
  }

  function formHtml(cfg) {
    const ac = Array.isArray(cfg.aircraft) ? cfg.aircraft : [], pu = Array.isArray(cfg.purposes) ? cfg.purposes : [], lim = cfg.defaults || {}, mine = loadMyAc(ac);
    const f = (id, label, inner) => '<label class="f"><b>' + esc(label) + "</b>" + inner + '<span class="err small" id="e_' + id + '" role="alert"></span></label>';
    return '<h3 id="ntTitle" style="margin:0 0 6px">' + esc(STR.title) + '</h3><p class="small">' + esc(STR.intro) + "</p>" +
      '<form id="ntForm" novalidate autocomplete="off">' +
      '<div class="ntRow">' + f("date", STR.date, '<input id="ntDate" type="date" min="' + esc(todayYmd()) + '" dir="ltr">') + f("from", STR.from, '<input id="ntFrom" type="time" dir="ltr">') + f("to", STR.to, '<input id="ntTo" type="time" dir="ltr">') + "</div>" +
      '<div class="ntMapBox"><b>' + esc(STR.mapTitle) + '</b><div id="ntMap" class="ntMap" role="application" aria-label="' + esc(STR.mapAria) + '"></div>' +
      '<div class="ntMapBar"><button type="button" id="ntLocate">' + esc(STR.locate) + '</button><button type="button" id="ntBaseSat" aria-pressed="true">' + esc(STR.sat) + '</button><button type="button" id="ntBaseOsm" aria-pressed="false">' + esc(STR.street) + "</button></div>" +
      '<div class="ntMapMsg small" id="ntMapMsg" role="status" aria-live="polite"></div></div>' +
      f("coord", STR.coord, '<input id="ntCoord" type="text" inputmode="decimal" dir="ltr" placeholder="' + esc(STR.coordPh) + '">') +
      '<div class="ntRow">' + f("radius", STR.radius, '<input id="ntRadius" type="number" inputmode="numeric" dir="ltr" min="' + esc(lim.min_radius_m || 10) + '" max="' + esc(lim.max_radius_m || 5000) + '" value="' + esc(lim.radius_m || 100) + '">') +
      f("height", STR.height, '<input id="ntHeight" type="number" inputmode="numeric" dir="ltr" min="1" max="' + esc(N.LIMITS.heightMax) + '">') +
      f("vlos", STR.vlos, '<select id="ntVlos"><option value="">—</option><option value="yes">' + esc(STR.yes) + '</option><option value="no">' + esc(STR.no) + "</option></select>") + "</div>" +
      '<div class="ntFld"><b>' + esc(STR.aircraft) + '</b><span class="ntAc" id="ntAcList">' + ac.map((a, i) => acItemHtml(a, i === 0, false)).join("") + mine.map(a => acItemHtml(a, false, true)).join("") + "</span>" +
      '<span class="err small" id="e_aircraft" role="alert"></span>' +
      '<span class="ntAcAdd"><input id="ntAcNew" type="text" maxlength="' + esc(N.LIMITS.aircraft) + '" placeholder="' + esc(STR.acNew) + '" aria-label="' + esc(STR.acNew) + '"><button type="button" id="ntAcAdd">' + esc(STR.acAdd) + "</button></span>" +
      '<span class="small">' + esc(STR.acHint) + "</span></div>" +
      f("purpose", STR.purpose, '<textarea id="ntPurpose" rows="2" maxlength="' + esc(N.LIMITS.purpose) + '" placeholder="' + esc(STR.purposePh) + '"></textarea>') +
      (pu.length ? '<div class="ntChips" id="ntChips"><span class="small">' + esc(STR.purposePick) + "</span>" + pu.map(p => '<button type="button" class="ntChip" data-p="' + esc(p) + '">' + esc(p) + "</button>").join("") + "</div>" : "") +
      f("site", STR.site, '<input id="ntSite" type="text" maxlength="' + esc(N.LIMITS.site) + '">') +
      '<div class="ntRow">' + f("name", STR.name, '<input id="ntName" type="text" maxlength="' + esc(N.LIMITS.name) + '">') + f("phone", STR.phone, '<input id="ntPhone" type="tel" dir="ltr" maxlength="' + esc(N.LIMITS.phone) + '">') + "</div>" +
      '<label class="f" style="flex-direction:row;gap:8px;align-items:flex-start"><input id="ntAck" type="checkbox"><span>' + esc(STR.ack) + '</span></label><span class="err small" id="e_ack" role="alert"></span>' +
      '<div class="ntStat small" id="ntStat" role="status" aria-live="polite"></div>' +
      '<div class="row"><button class="primary" id="ntGo" type="submit">' + esc(STR.go) + "</button></div></form><div id=\"ntOut\"></div>";
  }
  // חיבור הרכיבים שאינם מפה (כלי טיס, מהות הטיסה) וההפעלה של המפה — אחרי שהטופס נכנס לדף
  function wireForm() {
    const add = $("ntAcAdd"), nw = $("ntAcNew"), list = $("ntAcList"), chips = $("ntChips");
    if (add) add.onclick = acAdd;
    if (nw) nw.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); acAdd(); } });   // Enter בשדה ההוספה מוסיף כלי טיס, ולא שולח את הטופס
    if (list) { list.addEventListener("click", acClick); list.addEventListener("change", acChange); }
    if (chips) chips.addEventListener("click", ev => {
      const b = ev.target && ev.target.closest ? ev.target.closest(".ntChip") : null, p = $("ntPurpose");
      if (!b || !p) return;
      const pick = b.getAttribute("data-p") || "", cur = N.clean(p.value, N.LIMITS.purpose), isChip = Array.prototype.some.call(chips.querySelectorAll(".ntChip"), x => x.getAttribute("data-p") === cur), e = errEl("purpose");
      if (!cur || isChip) p.value = pick;                                  // ריק, או שהטקסט הוא בחירה קודמת — מחליפים
      else if (cur.toLowerCase().indexOf(pick.toLowerCase()) >= 0) { /* כבר כלול */ }
      else if ((cur + ", " + pick).length <= N.LIMITS.purpose) p.value = cur + ", " + pick;   // יש טקסט שהמטיס כתב — מוסיפים אחריו
      else { if (e) e.textContent = STR.purposeFull; try { p.focus(); } catch (e3) { /* ignore */ } return; }
      if (e) e.textContent = ""; p.classList.remove("bad"); try { p.focus(); } catch (e2) { /* ignore */ }
    });
    $("ntForm").onsubmit = submit;
    mapInit();
  }
  function readForm() {
    const v = id => { const e = $(id); return e ? e.value : ""; };
    return { date: v("ntDate"), from: v("ntFrom"), to: v("ntTo"), coord: v("ntCoord"), radius: v("ntRadius"), height: v("ntHeight"), vlos: v("ntVlos"), purpose: v("ntPurpose"), site: v("ntSite"), name: v("ntName"), phone: v("ntPhone"),
      aircraft: Array.prototype.map.call(document.querySelectorAll('input[name="ntAc"]:checked'), i => i.value), ack: !!($("ntAck") && $("ntAck").checked) };
  }
  function showErrors(errs) {
    document.querySelectorAll('.nt .err[id^="e_"]').forEach(e => { e.textContent = ""; });
    document.querySelectorAll(".nt input.bad,.nt select.bad,.nt textarea.bad").forEach(e => e.classList.remove("bad"));
    const map = { date: "ntDate", from: "ntFrom", to: "ntTo", coord: "ntCoord", radius: "ntRadius", height: "ntHeight", vlos: "ntVlos", aircraft: "ntAcNew", purpose: "ntPurpose", phone: "ntPhone", ack: "ntAck" };
    let first = null;
    errs.forEach(e => { const m = errEl(e.field); if (m) m.textContent = e.text; const el = $(map[e.field]); if (el) { el.classList.add("bad"); first = first || el; } });
    if (first) { try { first.focus(); } catch (e) { /* ignore */ } }
  }
  const stat = t => { const e = $("ntStat"); if (e) e.textContent = t || ""; };
  const busy = b => { ST.busy = !!b; const A = A_(); if (A && A.setBusy) A.setBusy(!!b); const g = $("ntGo"); if (g) g.disabled = !!b; };

  async function send(seq) {
    const A = A_(), L = ST.last;
    if (!A || !L) return;
    stat(STR.sending); busy(true);
    let r;
    try { r = await A.call("flightNotice", L.payload); } catch (e) { r = { ok: false, error: "network" }; }
    if (seq !== ST.seq) return;
    busy(false);
    const out = $("ntOut"); if (!out) return;
    const note = r && r.ok ? '<p class="ok" role="status"><b>' + esc(r.mode === "office" ? STR.sentOffice : STR.sentYou) + "</b></p>" :
      '<p class="err" role="alert"><b>' + esc(STR.sendFailed) + "</b> " + esc((r && A.msg(r)) || "") + '</p><div class="row"><button type="button" id="ntRetry">' + esc(STR.retry) + "</button></div>";
    stat("");
    out.innerHTML = note + N.toHtml(L.summary, esc);
    if ($("ntRetry")) $("ntRetry").onclick = () => send(seq);
    out.scrollIntoView && out.scrollIntoView({ block: "start" });
  }
  async function submit(ev) {
    if (ev) ev.preventDefault();
    const H = ST.hooks, A = A_();
    if (ST.busy || !A) return;
    if (!H || typeof H.analyze !== "function") { stat(STR.noHook); return; }
    const seq = ++ST.seq, cfg = cfgOf(), raw = readForm();
    $("ntOut").innerHTML = "";
    if (raw.aircraft.length > AC_MAX) { showErrors([{ field: "aircraft", text: STR.acMax }]); return; }   // השרת מקבל עד 6 — לא חותכים בשקט
    const p = N.parseForm(raw, { cfg, today: todayYmd() });
    if (!p.ok) { showErrors(p.errors); return; }
    showErrors([]);
    stat(STR.checking); busy(true);
    let out;
    try { out = await H.analyze(p.inp, t => { if (seq === ST.seq) stat(t); }); } catch (e) { out = { ok: false, message: (e && e.message) || "" }; }
    if (seq !== ST.seq) return;
    let snap = null, model = null;
    if (out && out.ok) {
      try { snap = R.snapshotOf(out.res, out.data, cfg, out.now); const U = (typeof window !== "undefined" && window.ReqRecheckUI) || null; model = U && U.findingsModel ? U.findingsModel(snap) : null; } catch (e) { model = null; }
    }
    if (!out || !out.ok || !model) {
      busy(false); stat("");
      $("ntOut").innerHTML = '<p class="err" role="alert"><b>' + esc(STR.failed) + "</b> " + esc((out && out.message) || "") + "</p>";   // לא נשלח דבר כשהבדיקה לא הושלמה
      return;
    }
    let adv = [];
    try { adv = H.advise ? H.advise(out.res) || [] : []; } catch (e) { adv = []; }
    const summary = N.buildSummary({ form: p.form, model, advisories: adv, cfg, now: out.now, notamFetchedIso: out.data && out.data.notamFetchedIso, edition: out.data && out.data.zones && out.data.zones.edition });
    ST.last = { payload: N.payload(p.form, summary), summary };
    busy(false);
    await send(seq);
  }
  function open() {
    const A = A_();
    if (!A || !A.canNotice || !A.canNotice()) return null;
    ensureStyle();
    const m = A.modal(formHtml(cfgOf()), "nt");
    if (!m) return null;
    ST.seq++; ST.modal = m; ST.last = null; ST.busy = false;
    m.setAttribute("aria-labelledby", "ntTitle"); m.firstElementChild.classList.add("nt");
    wireForm();
    return m;
  }
  // האפליקציה הנפרדת (?app=notice): אותו טופס, אך בתוך מסך מלא ולא בחלון — המטיס רואה רק אותו (auth.js noticeAppGate). אותם כללים: רק כשהחשבון כולל את השירות
  function mount(el) {
    const A = A_();
    if (!el || !A || !A.canNotice || !A.canNotice()) return false;
    ensureStyle();
    el.classList.add("nt"); el.innerHTML = formHtml(cfgOf());
    ST.seq++; ST.modal = el; ST.last = null; ST.busy = false;
    wireForm();
    return true;
  }
  function resetState() { ST.seq++; ST.modal = null; ST.last = null; ST.busy = false; }
  function reset() { resetState(); mapDestroy(); }
  function hook(h) { ST.hooks = h && typeof h === "object" ? h : null; }
  if (typeof document !== "undefined") { document.addEventListener("req-logout", reset); document.addEventListener("req-auth", resetState); }   // req-auth נשלח גם אחרי שהאפליקציה כבר הציגה את הטופס — המפה נהרסת רק ביציאה
  return { STR, HELP, hook, open, mount, reset, formHtml, state: () => ({ seq: ST.seq, busy: ST.busy, hasLast: !!ST.last, map: !!NM.map }), _map: () => NM.map };   // _map: לבדיקות בלבד
});
