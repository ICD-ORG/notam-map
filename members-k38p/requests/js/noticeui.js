/* © 2026 הארגון הישראלי לרחפנים (ICD) — כל הזכויות שמורות · © 2026 Israel Drone Organization (ICD) — All rights reserved · LICENSE */
/* ReqNoticeUI — חלון "הודעה על טיסה": טופס קצר → הבדיקות של בקשת הטיסה (אזורי איסור והגבלה, נוטמים, מכשולים, מנחתים, מרחב אווירי) → סיכום על המסך
   ובמייל. הלוגיקה (בדיקת הטופס, בניית הסיכום) ב-js/notice.js; השליחה — פעולת flightNotice בשרת (Code.gs). דפדפן בלבד.
   כללי ברזל: (1) הכפתור והחלון זמינים רק כשהחשבון כולל את השירות (ReqAuth.canNotice: השרת מדווח "notice" וגם access.notice); (2) הניתוח הוא הניתוח הקיים
   של ui.js (recheckAnalyze) — בלי לגעת בטופס בקשת הטיסה ובלי לכתוב ל-S.res; (3) לא נשלח דבר אם הבדיקה לא הושלמה; (4) הערכים נכנסים ל-HTML רק דרך esc;
   (5) כתובת המייל של המשרד אינה מופיעה כאן — המסך אומר רק "למשרד הארגון" כשהשרת במצב ניסיון.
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
    noHook: "השירות עדיין נטען — נסו שוב בעוד רגע.", failed: "הבדיקה לא הושלמה, ולכן לא נשלח דבר.", sendFailed: "הסיכום לא נשלח.", close: "סגור"
  };
  const HELP = "אחרי השליחה מוצג כאן הסיכום, והוא נשלח גם למייל שבחשבון. הסיכום מציין מה נבדק, מתי, ומה נמצא. אם נמצא משהו בטווח הבדיקה — הוא מסומן ״חובה לנקוט זהירות משנה״.";
  const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const $ = id => (typeof document !== "undefined" ? document.getElementById(id) : null);
  const A_ = () => (typeof window !== "undefined" && window.ReqAuth) || null;
  const ST = { hooks: null, seq: 0, modal: null, busy: false, last: null };
  const CSS = ".nt .ntRow{display:flex;flex-wrap:wrap;gap:8px}.nt .ntRow>label{flex:1 1 130px}.nt .ntCaution{border:2px solid #ffb347;background:rgba(255,179,71,.12);border-radius:10px;padding:8px 12px;margin:10px 0}" +
    ".nt .ntCaution ul{margin:6px 0 0;padding-inline-start:20px}.nt .ntSec h4{margin:12px 0 4px}.nt .ntSec ul{list-style:none;margin:0;padding:0}.nt .ntSec li{padding:2px 0}.nt .nt-warn{color:#ffb347}.nt .nt-ok{color:#7ddc9a}" +
    ".nt .ntResp{margin:12px 0 4px}.nt .ntStat{min-height:1.4em;margin:8px 0}.nt .ntAc{display:flex;flex-wrap:wrap;gap:6px 14px}.nt .ntAc label{display:flex;gap:6px;align-items:center}";
  function ensureStyle() { if (typeof document === "undefined" || document.getElementById("ntStyle")) return; const s = document.createElement("style"); s.id = "ntStyle"; s.textContent = CSS; document.head.appendChild(s); }
  const cfgOf = () => { const A = A_(); return (A && A.cfg) || {}; };
  const todayYmd = () => C.ilToday(new Date());

  function formHtml(cfg) {
    const ac = Array.isArray(cfg.aircraft) ? cfg.aircraft : [], pu = Array.isArray(cfg.purposes) ? cfg.purposes : [], lim = cfg.defaults || {};
    const f = (id, label, inner) => '<label class="f"><b>' + esc(label) + "</b>" + inner + '<span class="err small" id="e_' + id + '" role="alert"></span></label>';
    return '<h3 id="ntTitle" style="margin:0 0 6px">' + esc(STR.title) + '</h3><p class="small">' + esc(STR.intro) + "</p>" +
      '<form id="ntForm" novalidate autocomplete="off">' +
      '<div class="ntRow">' + f("date", STR.date, '<input id="ntDate" type="date" min="' + esc(todayYmd()) + '" dir="ltr">') + f("from", STR.from, '<input id="ntFrom" type="time" dir="ltr">') + f("to", STR.to, '<input id="ntTo" type="time" dir="ltr">') + "</div>" +
      f("coord", STR.coord, '<input id="ntCoord" type="text" inputmode="decimal" dir="ltr" placeholder="' + esc(STR.coordPh) + '">') +
      '<div class="ntRow">' + f("radius", STR.radius, '<input id="ntRadius" type="number" inputmode="numeric" dir="ltr" min="' + esc(lim.min_radius_m || 10) + '" max="' + esc(lim.max_radius_m || 5000) + '" value="' + esc(lim.radius_m || 100) + '">') +
      f("height", STR.height, '<input id="ntHeight" type="number" inputmode="numeric" dir="ltr" min="1" max="' + esc(N.LIMITS.heightMax) + '">') +
      f("vlos", STR.vlos, '<select id="ntVlos"><option value="">—</option><option value="yes">' + esc(STR.yes) + '</option><option value="no">' + esc(STR.no) + "</option></select>") + "</div>" +
      f("aircraft", STR.aircraft, '<span class="ntAc">' + ac.map((a, i) => '<label><input type="checkbox" name="ntAc" value="' + esc(a) + '"' + (i === 0 ? " checked" : "") + "> " + esc(a) + "</label>").join("") + "</span>") +
      f("purpose", STR.purpose, '<input id="ntPurpose" type="text" list="ntPurposes" maxlength="' + esc(N.LIMITS.purpose) + '"><datalist id="ntPurposes">' + pu.map(p => '<option value="' + esc(p) + '">').join("") + "</datalist>") +
      f("site", STR.site, '<input id="ntSite" type="text" maxlength="' + esc(N.LIMITS.site) + '">') +
      '<div class="ntRow">' + f("name", STR.name, '<input id="ntName" type="text" maxlength="' + esc(N.LIMITS.name) + '">') + f("phone", STR.phone, '<input id="ntPhone" type="tel" dir="ltr" maxlength="' + esc(N.LIMITS.phone) + '">') + "</div>" +
      '<label class="f" style="flex-direction:row;gap:8px;align-items:flex-start"><input id="ntAck" type="checkbox"><span>' + esc(STR.ack) + '</span></label><span class="err small" id="e_ack" role="alert"></span>' +
      '<div class="ntStat small" id="ntStat" role="status" aria-live="polite"></div>' +
      '<div class="row"><button class="primary" id="ntGo" type="submit">' + esc(STR.go) + "</button></div></form><div id=\"ntOut\"></div>";
  }
  function readForm() {
    const v = id => { const e = $(id); return e ? e.value : ""; };
    return { date: v("ntDate"), from: v("ntFrom"), to: v("ntTo"), coord: v("ntCoord"), radius: v("ntRadius"), height: v("ntHeight"), vlos: v("ntVlos"), purpose: v("ntPurpose"), site: v("ntSite"), name: v("ntName"), phone: v("ntPhone"),
      aircraft: Array.prototype.map.call(document.querySelectorAll('input[name="ntAc"]:checked'), i => i.value), ack: !!($("ntAck") && $("ntAck").checked) };
  }
  function showErrors(errs) {
    document.querySelectorAll('.nt .err[id^="e_"]').forEach(e => { e.textContent = ""; });
    document.querySelectorAll(".nt input.bad,.nt select.bad").forEach(e => e.classList.remove("bad"));
    const map = { date: "ntDate", from: "ntFrom", to: "ntTo", coord: "ntCoord", radius: "ntRadius", height: "ntHeight", vlos: "ntVlos", purpose: "ntPurpose", phone: "ntPhone", ack: "ntAck" };
    let first = null;
    errs.forEach(e => { const m = $("e_" + e.field); if (m) m.textContent = e.text; const el = $(map[e.field]); if (el) { el.classList.add("bad"); first = first || el; } });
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
    const seq = ++ST.seq, cfg = cfgOf(), p = N.parseForm(readForm(), { cfg, today: todayYmd() });
    $("ntOut").innerHTML = "";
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
    $("ntForm").onsubmit = submit;
    return m;
  }
  // האפליקציה הנפרדת (?app=notice): אותו טופס, אך בתוך מסך מלא ולא בחלון — המטיס רואה רק אותו (auth.js noticeAppGate). אותם כללים: רק כשהחשבון כולל את השירות
  function mount(el) {
    const A = A_();
    if (!el || !A || !A.canNotice || !A.canNotice()) return false;
    ensureStyle();
    el.classList.add("nt"); el.innerHTML = formHtml(cfgOf());
    ST.seq++; ST.modal = el; ST.last = null; ST.busy = false;
    $("ntForm").onsubmit = submit;
    return true;
  }
  function reset() { ST.seq++; ST.modal = null; ST.last = null; ST.busy = false; }
  function hook(h) { ST.hooks = h && typeof h === "object" ? h : null; }
  if (typeof document !== "undefined") { document.addEventListener("req-logout", reset); document.addEventListener("req-auth", reset); }
  return { STR, HELP, hook, open, mount, reset, formHtml, state: () => ({ seq: ST.seq, busy: ST.busy, hasLast: !!ST.last }) };
});
