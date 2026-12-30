/* © 2026 הארגון הישראלי לרחפנים (ICD) — כל הזכויות שמורות · © 2026 Israel Drone Organization (ICD) — All rights reserved · LICENSE */
/* ReqNotice — "הודעה על טיסה": ליבה טהורה (UMD כמו core.js; בדפדפן וב-Node) — בלי DOM, בלי רשת, בלי שעון.
   המטיס ממלא טופס קצר (תאריך, שעות, מקום, גובה, כלי טיס); המערכת מריצה את אותן בדיקות של בקשת הטיסה (אזורי איסור והגבלה, נוטמים, מכשולים, מנחתים,
   מרחב אווירי) ושולחת לו סיכום במייל. אין כאן הכרעה אם הטיסה מותרת: הסיכום מציין מה נבדק, מתי, ומה נמצא — ואם יש ממצא: ״חובה לנקוט זהירות משנה״.
   כללי ברזל: (1) הקלט לא נסמך: parseForm בודק כל שדה (תאריך תקין ולא בעבר, שעות, נקודה בתוך ישראל, רדיוס וגובה בתקרות, מחרוזות בלי תווי בקרה);
   (2) כל מחרוזת בפלט היא טקסט רגיל; toHtml מחזיר HTML שכל ערך דינמי בו עבר esc; (3) הניסוח אינו אומר ״אושר״ / ״מותר״ / ״אין איסור״ — רק מה נבדק ומה נמצא;
   (4) משפט האחריות (RESP) קבוע ומופיע בכל סיכום; (5) payload הוא מה שהשרת מקבל — גם הוא חתוך ומנוקה כאן, והשרת בודק אותו שוב.

   ===== API =====
   RESP                                    משפט האחריות: "ביצוע הטיסה באחריות המטיס בלבד, ויש לפעול בהתאם לתקנות הטיס."
   CAUTION                                 "⚠ חובה לנקוט זהירות משנה"
   LIMITS                                  תקרות (סעיפים, שורות, אורכי טקסט) — זהות לאלו שבשרת (Code.gs flightNotice)
   enabled(cfg)                            true אלא אם config.features.notice === false (מפתח חסר = פעיל; הכפתור מופיע רק כשהשרת מדווח features: notice)
   parseForm(raw, o)                       => {ok:true, form, inp} | {ok:false, errors:[{field,text}]}.  raw = {date, from, to, coord, radius, height, aircraft:[], vlos, purpose, site, name, phone, ack}
                                           o = {cfg, today:"YYYY-MM-DD"}. inp = קלט ל-C.analyze (בלי פרטי מבקש/אנשי קשר — זו הודעה ולא בקשה)
   buildSummary(a)                         => {sections:[{h, lines:[{k,t}]}], caution:[טקסט], checked, notams, text}   a = {form, model, advisories, cfg, now, notamFetchedIso, edition, errors}
   toHtml(summary, esc)                    => HTML בטוח למסך (סעיפים, ורצועת ״זהירות משנה״ כשצריך)
   payload(form, summary)                  => האובייקט ששולחים לשרת ({notice, summary}) — חתוך ומנוקה */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./core.js"));
  else root.ReqNotice = factory(root.ReqCore);
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";
  const RESP = "ביצוע הטיסה באחריות המטיס בלבד, ויש לפעול בהתאם לתקנות הטיס.";
  const CAUTION = "⚠ חובה לנקוט זהירות משנה";
  const LIMITS = Object.freeze({ sections: 10, lines: 30, text: 240, caution: 8, cautionText: 160, head: 80, place: 200, name: 60, phone: 30, aircraft: 80, purpose: 200, site: 80, rows: 8, maxDays: 365, radiusMax: 5000, radiusMin: 10, heightMax: 400 });
  const STR = {
    title: "הודעה על טיסה", checking: "בודק…", kinds: { ok: "✔", info: "•", warn: "⚠" },
    noteAck: "אני מודע/ת לכך ש" + RESP
  };
  const isObj = o => o !== null && typeof o === "object" && !Array.isArray(o);
  const num = v => typeof v === "number" && isFinite(v);
  // טקסט נקי: בלי תווי בקרה / כיווניות נסתרים, רווחים מכווצים, חתוך — הערכים נכנסים למייל ולמסך
  const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim().slice(0, max || LIMITS.text);
  const pl = (n, one, many) => (n === 1 ? one : many.replace("#", n));
  const E = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const enabled = cfg => !(cfg && cfg.features && cfg.features.notice === false);
  const pad = n => String(n).padStart(2, "0");
  const ilParts = ms => {
    const f = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)), o = {};
    f.forEach(p => { o[p.type] = p.value; }); return o;
  };
  const fmtDateTime = ms => { if (!num(ms)) return ""; const o = ilParts(ms); return o.day + "." + o.month + "." + o.year + " בשעה " + o.hour + ":" + o.minute; };   // מילה עברית בין התאריך לשעה: בשורת RTL שני רצפי מספרים צמודים מתהפכים
  const addDaysYmd = (ymd, n) => { const d = C.parseDate(ymd); if (!d) return ""; const t = new Date(Date.UTC(d.y, d.m - 1, d.d + n)); return t.getUTCFullYear() + "-" + pad(t.getUTCMonth() + 1) + "-" + pad(t.getUTCDate()); };
  const minutes = t => { const p = C.parseTime(t); return p && p.h >= 0 && p.h < 24 && p.mi >= 0 && p.mi < 60 ? p.h * 60 + p.mi : NaN; };

  /* ================= הטופס ================= */
  function parseForm(raw, o) {
    raw = isObj(raw) ? raw : {}; o = o || {};
    const cfg = o.cfg || {}, today = typeof o.today === "string" ? o.today : "", errors = [], bad = (field, text) => errors.push({ field, text });
    const lim = (cfg.defaults || {}), rMin = num(lim.min_radius_m) ? lim.min_radius_m : LIMITS.radiusMin, rMax = num(lim.max_radius_m) ? lim.max_radius_m : LIMITS.radiusMax;
    // תאריך: תקין, לא בעבר (שעון ישראל), ולא רחוק מדי
    const date = clean(raw.date, 10), d = C.parseDate(date);
    if (!d || date !== d.y + "-" + pad(d.m) + "-" + pad(d.d) || isNaN(new Date(Date.UTC(d.y, d.m - 1, d.d)).getTime()) || new Date(Date.UTC(d.y, d.m - 1, d.d)).getUTCMonth() !== d.m - 1) bad("date", "יש לבחור תאריך טיסה");
    else if (today && date < today) bad("date", "תאריך הטיסה כבר עבר");
    else if (today && date > addDaysYmd(today, LIMITS.maxDays)) bad("date", "אפשר להודיע על טיסה עד שנה מראש");
    // שעות (שעון מקומי): הסיום אחרי ההתחלה, באותו יום
    const from = clean(raw.from, 5), to = clean(raw.to, 5), mf = minutes(from), mt = minutes(to);
    if (isNaN(mf)) bad("from", "שעת התחלה חסרה"); if (isNaN(mt)) bad("to", "שעת סיום חסרה");
    if (!isNaN(mf) && !isNaN(mt) && mt <= mf) bad("to", "שעת הסיום חייבת להיות אחרי שעת ההתחלה (באותו יום)");
    // מקום: נקודה בתוך ישראל והסביבה (אותו תחום של בקשת הטיסה)
    const pt = C.parseCoordInput(clean(raw.coord, 120));
    if (!pt || !isFinite(pt.lat) || !isFinite(pt.lon)) bad("coord", "יש להזין קואורדינטות (למשל 32.0853, 34.7818)");
    else if (!(pt.lat >= 29 && pt.lat <= 34 && pt.lon >= 34 && pt.lon <= 36.5)) bad("coord", "הנקודה מחוץ לתחום ישראל והסביבה");
    const radius = raw.radius === "" || raw.radius == null ? (num(lim.radius_m) ? lim.radius_m : 100) : Number(raw.radius);
    if (!(radius >= rMin && radius <= rMax)) bad("radius", "רדיוס בין " + rMin + " ל-" + C.fmtInt(rMax) + " מטר");
    const height = Number(raw.height);
    if (!(height > 0 && height <= LIMITS.heightMax)) bad("height", "גובה טיסה במטרים (עד " + LIMITS.heightMax + ")");
    const aircraft = (Array.isArray(raw.aircraft) ? raw.aircraft : []).map(x => clean(x, LIMITS.aircraft)).filter(Boolean).slice(0, 6);
    if (!aircraft.length) bad("aircraft", "יש לבחור כלי טיס");
    const purpose = clean(raw.purpose, LIMITS.purpose);
    if (!purpose) bad("purpose", "יש לציין מהות הטיסה");
    if (raw.vlos !== true && raw.vlos !== false && raw.vlos !== "yes" && raw.vlos !== "no") bad("vlos", "יש לציין אם הטיסה בקשר עין");
    if (raw.ack !== true) bad("ack", "יש לאשר את הסעיף האחרון לפני שליחה");
    const phone = clean(raw.phone, LIMITS.phone);
    if (phone && !C.validPhone(phone)) bad("phone", "מספר טלפון לא תקין");
    if (errors.length) return { ok: false, errors };
    const vlos = raw.vlos === true || raw.vlos === "yes", site = clean(raw.site, LIMITS.site), name = clean(raw.name, LIMITS.name);
    const form = { date, from, to, lat: +pt.lat.toFixed(6), lon: +pt.lon.toFixed(6), radius, height, aircraft, vlos, purpose, site, name, phone };
    // קלט הניתוח — כמו בבדיקה החוזרת: בלי פרטי מבקש ואנשי קשר (זו הודעה על טיסה, לא בקשה)
    const inp = { lat: form.lat, lon: form.lon, radius, heightM: height, dateFrom: date, dateTo: date, timeFrom: from, timeTo: to, purpose, aircraft: aircraft.slice(), vlos, siteName: site || "", requesterName: "", requesterPhone: "", requesterOrg: "", callsign: "", registration: "", contacts: [], participants: [], knownObstacles: "", visitDate: "", visitNotes: "", manualItems: [] };
    return { ok: true, form, inp };
  }

  /* ================= הסיכום ================= */
  const line = (k, t) => ({ k: k === "ok" || k === "warn" ? k : "info", t: clean(t, LIMITS.text) });
  const groupLines = (title, g, none) => {
    g = isObj(g) ? g : { rows: [], more: 0 };
    const rows = Array.isArray(g.rows) ? g.rows : [], total = rows.length + (num(g.more) ? g.more : 0);
    if (!total) return [line("ok", none)];
    const out = [line("warn", title + ": " + total)];
    rows.slice(0, LIMITS.rows).forEach(r => { r = isObj(r) ? r : {}; out.push(line("info", (r.id ? r.id + " · " : "") + clean(r.text, 120) + " — " + clean(r.dist, 40) + (r.note ? " · " + clean(r.note, 60) : ""))); });
    if (total > Math.min(rows.length, LIMITS.rows)) out.push(line("info", "ועוד " + (total - Math.min(rows.length, LIMITS.rows))));
    return out;
  };
  function buildSummary(a) {
    a = isObj(a) ? a : {}; const f = a.form || {}, m = isObj(a.model) ? a.model : null, adv = Array.isArray(a.advisories) ? a.advisories : [];
    const now = a.now instanceof Date ? a.now.getTime() : (num(a.now) ? a.now : NaN), checked = fmtDateTime(now);
    const nf = a.notamFetchedIso ? Date.parse(a.notamFetchedIso) : NaN, notams = fmtDateTime(nf);
    const dt = C.parseDate(f.date), dateText = dt ? C.ddmmyyyy(dt) + " (" + C.dayName(dt) + ")" : clean(f.date, 10);
    const sections = [];
    // 1. פרטי הטיסה (כפי שהוזנו)
    sections.push({ h: "פרטי הטיסה", lines: [
      line("info", "תאריך: " + dateText + " · משעה " + clean(f.from, 5) + " עד " + clean(f.to, 5) + " (שעון מקומי)"),
      line("info", "מקום: " + (num(f.lat) && num(f.lon) ? "קו רוחב " + f.lat.toFixed(5) + " · קו אורך " + f.lon.toFixed(5) : "") + (f.site ? " · " + clean(f.site, LIMITS.site) : "") + " · רדיוס " + clean(f.radius, 8) + " מ׳"),
      line("info", "גובה טיסה: " + clean(f.height, 8) + " מ׳ (כ-" + Math.round(Number(f.height) * C.M2FT) + " רגל)"),
      line("info", "כלי טיס: " + (Array.isArray(f.aircraft) ? f.aircraft.join(", ") : "") + " · קשר עין: " + (f.vlos ? "כן" : "לא")),
      line("info", "מהות הטיסה: " + clean(f.purpose, LIMITS.purpose))
    ] });
    // 2. מה נבדק ומתי
    const src = [line("info", "אזורי איסור והגבלה (א-17, רט״ג, פמ״ת)" + (a.edition ? " — " + clean(a.edition, 120) : "")),
      line("info", "נוטמים" + (notams ? " — נמשכו ב-" + notams : "")),
      line("info", "מכשולים ותשתיות (OpenStreetMap), מנחתים חקלאיים, שדות תעופה וגבולות"),
      line("info", "מרחב אווירי מבוקר, גובה וקשר עין")];
    if (checked) src.push(line("info", "הבדיקה בוצעה ב-" + checked + " (שעון ישראל)"));
    sections.push({ h: "מה נבדק", lines: src });
    // 3. ממצאים
    const c = m ? m : null, caution = [];
    const find = [];
    if (c) {
      groupLines("נוטמים", c.notams, "לא נמצאו נוטמים של סגירה בטווח הבדיקה").forEach(x => find.push(x));
      groupLines("אזורי איסור והגבלה", c.zones, "לא נמצאו אזורי איסור או הגבלה בטווח הבדיקה").forEach(x => find.push(x));
      groupLines("מכשולים ותשתיות", c.items, "לא נמצאו מכשולים ותשתיות בטווח הבדיקה").forEach(x => find.push(x));
      groupLines("גבולות, שדות תעופה ומנחתים", c.other, "לא נמצאו גבולות, שדות תעופה או מנחתים בטווח הבדיקה").forEach(x => find.push(x));
      const n = c.counts || {};
      if (n.notams > 0) caution.push(pl(n.notams, "יש נוטם אחד בטווח הבדיקה", "יש # נוטמים בטווח הבדיקה"));
      if (n.zones > 0) caution.push(pl(n.zones, "יש אזור איסור או הגבלה אחד בטווח הבדיקה", "יש # אזורי איסור או הגבלה בטווח הבדיקה"));
      const inside = (c.items && Array.isArray(c.items.rows) ? c.items.rows : []).filter(r => r && r.note === "בתוך הסגירה").length;
      if (inside > 0) caution.push(pl(inside, "יש מכשול או תשתית אחד בשטח הטיסה", "יש # מכשולים או תשתיות בשטח הטיסה"));
      if ((c.other && Array.isArray(c.other.rows) && c.other.rows.length) || (c.other && c.other.more > 0)) caution.push("יש גבול, שדה תעופה או מנחת בקרבת המקום");
    } else find.push(line("warn", "תוצאות הבדיקה לא זמינות — לא ניתן לסכם ממצאים"));
    sections.push({ h: "ממצאי הבדיקה", lines: find });
    // 4. הודעות ותזכורות (מרחב אווירי, גובה וקשר עין)
    const al = adv.filter(x => isObj(x) && (x.short || x.title)).slice(0, 8);
    if (al.length) sections.push({ h: "הודעות ותזכורות", lines: al.map(x => line(x.level === "notice" ? "warn" : "info", (x.title ? clean(x.title, 100) + ": " : "") + clean(x.short || x.text, 160))) });
    al.filter(x => x.level === "notice").forEach(x => caution.push("הודעה לתשומת לב: " + clean(x.title || x.short, 100)));
    const cs = caution.map(t => clean(t, LIMITS.cautionText)).slice(0, LIMITS.caution);
    const summary = { sections: sections.slice(0, LIMITS.sections), caution: cs, checked, notams };
    summary.text = toText(summary);
    return summary;
  }
  function toText(s) {
    const out = [];
    if (s.caution.length) { out.push(CAUTION); s.caution.forEach(t => out.push("  - " + t)); out.push(""); }
    s.sections.forEach(sec => { out.push(sec.h + ":"); sec.lines.forEach(l => out.push("  " + STR.kinds[l.k] + " " + l.t)); out.push(""); });
    out.push(RESP);
    return out.join("\n");
  }
  function toHtml(s, esc) {
    esc = typeof esc === "function" ? esc : E;
    if (!isObj(s)) return "";
    const cl = Array.isArray(s.caution) ? s.caution : [], sec = Array.isArray(s.sections) ? s.sections : [];
    return (cl.length ? '<div class="ntCaution" role="alert"><b>' + esc(CAUTION) + "</b><ul>" + cl.map(t => "<li>" + esc(t) + "</li>").join("") + "</ul></div>" : "") +
      sec.map(x => '<section class="ntSec"><h4>' + esc(x.h) + "</h4><ul>" + (Array.isArray(x.lines) ? x.lines : []).map(l => '<li class="nt-' + (l.k === "ok" || l.k === "warn" ? l.k : "info") + '"><span class="ntK" aria-hidden="true">' + esc(STR.kinds[l.k] || STR.kinds.info) + '</span> <span dir="auto">' + esc(l.t) + "</span></li>").join("") + "</ul></section>").join("") +
      '<p class="ntResp"><b>' + esc(RESP) + "</b></p>";
  }

  /* ================= מה שנשלח לשרת ================= */
  function payload(form, summary) {
    const f = isObj(form) ? form : {}, s = isObj(summary) ? summary : { sections: [], caution: [] };
    return {
      notice: { date: clean(f.date, 10), from: clean(f.from, 5), to: clean(f.to, 5), lat: num(f.lat) ? f.lat : null, lon: num(f.lon) ? f.lon : null, radius: num(f.radius) ? f.radius : null, height: num(f.height) ? f.height : null,
        aircraft: (Array.isArray(f.aircraft) ? f.aircraft : []).map(x => clean(x, LIMITS.aircraft)).slice(0, 6), vlos: f.vlos === true, purpose: clean(f.purpose, LIMITS.purpose), site: clean(f.site, LIMITS.site), name: clean(f.name, LIMITS.name), phone: clean(f.phone, LIMITS.phone) },
      summary: {
        sections: (Array.isArray(s.sections) ? s.sections : []).slice(0, LIMITS.sections).map(x => ({ h: clean(x.h, LIMITS.head), lines: (Array.isArray(x.lines) ? x.lines : []).slice(0, LIMITS.lines).map(l => line(l.k, l.t)) })),
        caution: (Array.isArray(s.caution) ? s.caution : []).slice(0, LIMITS.caution).map(t => clean(t, LIMITS.cautionText)), checked: clean(s.checked, 30), notams: clean(s.notams, 30)
      }
    };
  }

  return { RESP, CAUTION, LIMITS, STR, enabled, parseForm, buildSummary, toText, toHtml, payload, clean, fmtDateTime };
});
