/* ReqSoraUI — כרטיס "נוהל סיכונים לפי SORA 2.5" (features.sora): טופס קצר + סיכום חי + הורדת קובץ Word נפרד. הלוגיקה והטבלאות ב-js/sora.js (טהור), בניית ה-Word ב-js/docx.js (buildSora).
   כללי ברזל: (1) דגל config.features.sora === false (מפתח חסר = פעיל), או sora.js / docx.js לא נטענו, או ui.js לא חיבר hook ← אין DOM ואין פלט; (2) הקובץ נפרד לחלוטין מבקשת הסגירה: לא נכנס לתיקיית הדרייב ולא למייל לנוטאם
   (השרת מצרף למייל כל קובץ docx שבתיקייה) — רק הורדה ידנית, ובאופן אופציונלי בקובץ ה-ZIP האישי (zipFile); (3) כל מחרוזת שנכנסת ל-HTML עוברת E; (4) הורדה (וכניסה ל-ZIP) רק אחרי שהמפעיל אישר במפורש את הנתונים שנקבעו בידיו
   (צפיפות, מרחב אווירי, אזור סמוך — לא נבדקו אוטומטית); כל שינוי בכרטיס מבטל את האישור; (5) המצב בזיכרון בלבד (בלי אחסון בדפדפן) ונמחק בהתנתקות/החלפת משתמש (reset); (6) VLOS/BVLOS והגובה נגזרים מטופס הבקשה (לא ניתנים לעריכה כאן), כדי שהמסמך והבקשה לא יסתרו זה את זה.
   API: hook({info, base, download, authed, rev, stale}) · mount(cfg) · update(res) אחרי כל ניתוח/שינוי רך · reset() · zipFile() → Promise<{name,mime,b64}|null> · pure: E, readSel, STR, fresh */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./sora.js"));
  else root.ReqSoraUI = factory(root.ReqSora);
})(typeof self !== "undefined" ? self : this, function (S) {
  "use strict";

  const doc = typeof document !== "undefined" ? document : null, byId = id => (doc ? doc.getElementById(id) : null);
  const root_ = typeof window !== "undefined" ? window : {};
  const E = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const STR = {
    title: "נוהל סיכונים לפי SORA 2.5 (אופציונלי — קובץ Word נפרד)",
    lead: "מכינים בנוסף לבקשה הערכת סיכונים לאותו אזור לפי מתודולוגיית SORA 2.5: סיכון קרקע, סיכון אווירי, SAIL, יעדי בטיחות (OSO) ו-Containment. הקובץ נפרד מהבקשה — הוא לא נשמר בתיקיית הבקשה ולא נשלח למשרד נוטאם; מורידים אותו כאן ומצרפים לפי הצורך.",
    verify: "הטבלאות הוזנו לפי SORA 2.5 והושוו בין תמלולים ציבוריים בלתי רשמיים — יש לאמת מול המסמך הרשמי של JARUS לפני הגשה לרשות. ערכי כלי הטיס הם ברירת מחדל לאימות מול היצרן.",
    ok: "אישרתי: צפיפות האוכלוסין, סיווג המרחב האווירי ומגבלות האזור הסמוך שנבחרו כאן נכונים (המערכת לא בדקה אותם)",
    dl: "הורד נוהל סיכונים (Word)", zip: "כלול את נוהל הסיכונים גם בקובץ ה-ZIP (״שמור הכול במחשב״)",
    needOk: "יש לאשר את הנתונים (תיבת האישור) לפני ההורדה.", fail: "לא ניתן היה להכין את הקובץ — נסו שוב.", changed: "הבקשה שונתה בזמן הכנת הקובץ — לחצו שוב על ההורדה.",
    stale: "הטופס שונה מאז הרצת הבדיקות — הריצו אותן מחדש לפני הורדת הנוהל.",
    zipNeedOk: "הנוהל לא ייכלל ב-ZIP: יש לאשר את הנתונים (תיבת האישור) ", zipBad: "הנוהל לא ייכלל ב-ZIP: יש לתקן את הקלט שבכרטיס.", zipStale: "הנוהל לא ייכלל ב-ZIP: הטופס שונה מאז הרצת הבדיקות."
  };
  const MIT_KEYS = ["m1a", "m1b", "m1c", "m2"], LEVEL_HE = { none: "לא טוען", low: "Low — נמוך", medium: "Medium — בינוני", high: "High — גבוה" };
  const POP_HE = [[50, "פחות מ-50 איש/קמ״ר"], [500, "פחות מ-500 איש/קמ״ר"], [5000, "פחות מ-5,000 איש/קמ״ר"], [50000, "פחות מ-50,000 איש/קמ״ר"], [Infinity, "ללא הגבלה (50,000 ומעלה)"]];
  const ASM_HE = { under40k: "פחות מ-40,000 איש", "40k_400k": "40,000 עד 400,000 איש", over400k: "מעל 400,000 איש" };
  const TERM_HE = { ballistic: "נפילה בליסטית (ללא מצנח)", parachute: "מצנח", glide: "גלישה" };
  // הגובה מעל 150 מ׳ נגזר מהבקשה (לא מסימון); סיווג המרחב האווירי הוא קלט המפעיל — המערכת אינה בודקת אותו
  const AIR_FLAGS = [["airportEnv", "סביבת שדה תעופה / מנחת"], ["classBCD", "המרחב בסביבת השדה הוא מבוקר מסוג B, C או D (רלוונטי רק בסביבת שדה)"], ["controlled", "האזור נמצא במרחב אווירי מבוקר (CTR/TMA)"], ["modeS", "Mode-S Veil או TMZ"], ["urban", "מעל אזור עירוני"], ["atypical", "מרחב אטיפי או מופרד (לפי הצהרת המפעיל)"]];
  const LIM = { dim: 100, speed: 500, mtom: 100000, gpsM: 1000, reactionS: 600, windMs: 100 };

  let H = null, cfg = null, res = null, st = null, mounted = false;
  // מספר עשרוני פשוט בלבד (נקודה או פסיק עשרוני): בלי אלפים, חזקות, רווחים פנימיים או טקסט; אחרת null
  const num = v => { const t = String(v == null ? "" : v).trim(); if (!/^\d{1,9}([.,]\d{1,6})?$/.test(t)) return null; const x = parseFloat(t.replace(",", ".")); return isFinite(x) ? x : null; };
  const rowToPop = row => (row <= 2 ? 50 : row === 3 ? 500 : row === 4 ? 5000 : row === 5 ? 50000 : Infinity);   // ברירת מחדל לצפיפות באזור הסמוך — כמו האזור עצמו (המפעיל מתאים ומאשר)
  const areaKey = r => { const i = r.inp; return JSON.stringify([i.lat, i.lon, i.area ? [i.area.pts, i.area.halfWidth] : i.radius, i.heightM]); };
  const vlosOf = r => !!(r && r.inp && r.inp.vlos);

  function fresh(r) {
    const d = (cfg && cfg.sora && cfg.sora.defaults) || {}, sd = S.suggestDensity(r), sa = S.suggestAir(r, sd.row);
    return {
      key: areaKey(r), ac: Object.create(null), density: sd.row, suggestedRow: sd.row, densityReasons: sd.reasons, ok: false,
      mit: { m1a: "none", m1b: "none", m1c: "none", m2: "none" },
      // ליד שדה תעופה ברירת המחדל שמרנית: מרחב מבוקר B/C/D (ARC-d) — המפעיל מבטל את הסימון אם המרחב אינו מבוקר
      air: { airportEnv: sa.airportEnv, classBCD: sa.airportEnv, controlled: false, modeS: false, urban: sa.urban, atypical: false },
      airReasons: sa.reasons.concat(sa.airportEnv ? ["ברירת המחדל שמרנית: מרחב מבוקר B/C/D — בטלו את הסימון אם המרחב בסביבת השדה אינו מבוקר."] : []), authorityArc: "",
      gpsM: d.gpsM != null ? d.gpsM : 3, reactionS: d.reactionS != null ? d.reactionS : 4, windMs: d.windMs != null ? d.windMs : 8, termination: d.termination || "ballistic",
      adjPop: rowToPop(sd.row), assembly: "under40k", shelter: false, incZip: false, drawn: false, names: ""
    };
  }
  const acNames = r => (r && r.inp && Array.isArray(r.inp.aircraft) ? r.inp.aircraft : []).filter(n => typeof n === "string" && n.trim());
  const acVal = (s, n, k) => { const e = s.ac[n]; if (e && e[k] != null) return e[k]; const dflt = cfg && cfg.sora && cfg.sora.aircraft && Object.prototype.hasOwnProperty.call(cfg.sora.aircraft, n) ? cfg.sora.aircraft[n] : null; return dflt && dflt[k] != null ? String(dflt[k]) : ""; };

  // קריאת הבחירות כמודל חישוב; errors: שדות חסרים/לא חוקיים (מונעים הורדה). bvlos נגזר מהבקשה (r.inp.vlos)
  function readSel(r, s) {
    const errors = [], aircraft = [], names = acNames(r);
    names.forEach(n => {
      const dim = num(acVal(s, n, "dim")), speed = num(acVal(s, n, "speed")), mraw = String(acVal(s, n, "mtom")).trim(), mt = mraw === "" ? null : num(mraw);
      if (!(dim > 0) || !(speed > 0)) { errors.push("חסרים מימד אופייני או מהירות מרבית (מספר חיובי) עבור " + n + "."); return; }
      if (dim > LIM.dim || speed > LIM.speed) { errors.push("המימד או המהירות של " + n + " חורגים מהטווח (עד " + LIM.dim + " מ׳ ו-" + LIM.speed + " מ/ש׳)."); return; }
      if (mraw !== "" && (!(mt > 0) || mt > LIM.mtom)) { errors.push("מסת ההמראה של " + n + " אינה חוקית."); return; }
      aircraft.push({ name: n, dim, speed, mtom: mt });
    });
    if (!names.length) errors.push("לא נבחר כלי טיס בטופס הבקשה.");
    [["gpsM", "שגיאת מיקום"], ["reactionS", "זמן תגובה"], ["windMs", "רוח"]].forEach(([k, l]) => { const v = num(s[k]); if (v == null || v > LIM[k]) errors.push("הערך של " + l + " אינו חוקי."); });
    return { errors, sel: { aircraft, density: s.density, bvlos: !vlosOf(r), m1a: s.mit.m1a, m1b: s.mit.m1b, m1c: s.mit.m1c, m2: s.mit.m2, air: s.air, authorityArc: s.authorityArc || "", termination: s.termination, reactionS: num(s.reactionS), windMs: num(s.windMs), gpsM: num(s.gpsM), adjPop: s.adjPop, assembly: s.assembly, shelterAdj: s.shelter } };
  }
  const model = () => {
    try {
      const rd = readSel(res, st); if (rd.errors.length) return { errors: rd.errors };
      const info = Object.assign({}, H.info(), { densityReasons: st.densityReasons, airReasons: st.airReasons, suggestedRow: st.suggestedRow });
      return { errors: [], m: S.buildModel(res, rd.sel, cfg, info) };
    } catch (e) { return { errors: ["הנתונים אינם זמינים כרגע — הריצו את הבדיקות מחדש."] }; }
  };

  /* ---------- תצוגה ---------- */
  const sel = (id, opts, cur) => '<select id="' + id + '" autocomplete="off">' + opts.map(o => '<option value="' + E(o[0]) + '"' + (String(o[0]) === String(cur) ? " selected" : "") + ">" + E(o[1]) + "</option>").join("") + "</select>";
  const acInput = (n, k, lbl) => '<input autocomplete="off" type="text" inputmode="decimal" data-n="' + E(n) + '" data-k="' + k + '" value="' + E(acVal(st, n, k)) + '" aria-label="' + E(lbl + " — " + n) + '">';
  function bodyHtml() {
    const rows = acNames(res).map(n => "<tr><td>" + E(n) + "</td><td>" + acInput(n, "dim", "מימד אופייני") + "</td><td>" + acInput(n, "speed", "מהירות מרבית") + "</td><td>" + acInput(n, "mtom", "מסת המראה") + "</td></tr>").join("");
    const dens = sel("soraDens", S.DENSITY_ROWS.map((d, i) => [i, d.he]), st.density);
    const mits = MIT_KEYS.map(k => '<label class="f"><b>' + E(S.MITIGATIONS[k].he) + '</b>' + sel("soraMit_" + k, [["none", LEVEL_HE.none]].concat(Object.keys(S.MITIGATIONS[k].levels).map(l => [l, LEVEL_HE[l]])), st.mit[k]) + "</label>").join("");
    const air = AIR_FLAGS.map(([k, l]) => '<label class="small" style="display:flex;gap:6px;align-items:center"><input autocomplete="off" type="checkbox" data-air="' + k + '"' + (st.air[k] ? " checked" : "") + "> " + E(l) + "</label>").join("");
    return '<p class="small">' + E(STR.lead) + '</p><p class="small" style="color:#9a3412">' + E(STR.verify) + "</p>" +
      '<p class="small" id="soraOpLine"></p>' +
      '<h3 style="margin:10px 0 4px">כלי הטיס</h3><table class="t" style="width:100%"><tr><th>כלי טיס</th><th>מימד אופייני מרבי (מ׳)</th><th>מהירות מרבית (מ/ש׳)</th><th>מסת המראה (ק״ג)</th></tr>' + rows + "</table>" +
      '<p class="hint">' + E((cfg.sora && cfg.sora.aircraft_verify) || "") + "</p>" +
      '<h3 style="margin:10px 0 4px">סיכון קרקע</h3><div class="grid"><label class="f"><b>צפיפות אוכלוסין באזור הפעילות</b>' + dens + "</label></div>" +
      '<p class="hint" id="soraDensHint"></p>' +
      '<p class="small" style="margin-top:8px">הפחתות סיכון קרקע — מסמנים רק אם יש לכם הוכחה (הערכה בלבד; הרשות רשאית לדרוש אסמכתא):</p><div class="grid">' + mits + "</div>" +
      '<h3 style="margin:10px 0 4px">סיכון אווירי</h3><div>' + air + "</div>" + (st.airReasons.length ? '<p class="hint">' + E(st.airReasons.join(" ")) + "</p>" : "") +
      '<p class="hint">המערכת אינה בודקת את סיווג המרחב האווירי (מבוקר / Mode-S / TMZ) — סמנו לפי הידוע לכם. הגובה (מעל / מתחת ל-150 מ׳) נלקח מטופס הבקשה.</p>' +
      '<div class="grid" style="margin-top:6px"><label class="f"><b>הגדלת ARC בידי הרשות (אם נדרש)</b>' + sel("soraArc", [["", "אין"], ["b", "ARC-b"], ["c", "ARC-c"], ["d", "ARC-d"]], st.authorityArc) + "</label></div>" +
      '<h3 style="margin:10px 0 4px">נפח תפעולי ואזור סמוך</h3><div class="grid">' +
      '<label class="f"><b>שגיאת מיקום GNSS (מ׳)</b><input autocomplete="off" type="text" inputmode="decimal" id="soraGps" value="' + E(st.gpsM) + '"></label>' +
      '<label class="f"><b>זמן תגובה (שניות)</b><input autocomplete="off" type="text" inputmode="decimal" id="soraReact" value="' + E(st.reactionS) + '"></label>' +
      '<label class="f"><b>רוח מרבית (מ/ש׳)</b><input autocomplete="off" type="text" inputmode="decimal" id="soraWind" value="' + E(st.windMs) + '"></label>' +
      '<label class="f"><b>סיום טיסה</b>' + sel("soraTerm", Object.keys(TERM_HE).map(k => [k, TERM_HE[k]]), st.termination) + "</label>" +
      '<label class="f"><b>צפיפות ממוצעת באזור הסמוך (מחויבות המפעיל)</b>' + sel("soraAdj", POP_HE.map(p => [p[0] === Infinity ? "inf" : p[0], p[1]]), st.adjPop === Infinity ? "inf" : st.adjPop) + "</label>" +
      '<label class="f"><b>התקהלות חיצונית במרחק עד 1 ק״מ</b>' + sel("soraAsm", Object.keys(ASM_HE).map(k => [k, ASM_HE[k]]), st.assembly) + "</label></div>" +
      '<label class="small" style="display:flex;gap:6px;align-items:center;margin-top:6px"><input autocomplete="off" type="checkbox" id="soraShelter"' + (st.shelter ? " checked" : "") + "> מיגון (Sheltering) חל גם באזור הסמוך</label>" +
      '<div id="soraSummary" class="small" role="status" aria-live="polite" style="margin-top:10px;padding:8px;border:1px solid #ccc;border-radius:6px"></div>' +
      '<label class="declok" style="margin:8px 0 4px"><input autocomplete="off" type="checkbox" id="soraOk"' + (st.ok ? " checked" : "") + "><b>" + E(STR.ok) + '</b></label><span class="err" id="soraErr"></span>' +
      '<div class="row" style="margin-top:8px"><button type="button" class="primary" id="soraDl">' + E(STR.dl) + '</button><label class="small" style="display:flex;gap:6px;align-items:center"><input autocomplete="off" type="checkbox" id="soraZip"' + (st.incZip ? " checked" : "") + "> " + E(STR.zip) + '</label></div><p class="small err" id="soraZipNote"></p>';
  }
  // שורות שתלויות בבקשה ובהצעה (מתעדכנות בכל update בלי לצייר מחדש את הטופס ובלי לאבד את מה שהוקלד)
  function liveLines() {
    const op = byId("soraOpLine"), hint = byId("soraDensHint"); if (!op || !hint) return;
    op.textContent = "סוג הפעלה (נלקח מטופס הבקשה — קשר עין): " + (vlosOf(res) ? "VLOS" : "BVLOS") + " · גובה מרבי: " + Math.round(res.inp.heightM) + " מ׳ AGL (" + (res.inp.heightM > 150 ? "מעל" : "עד") + " 150 מ׳)";
    hint.textContent = "הצעת המערכת: " + S.DENSITY_ROWS[st.suggestedRow].he + ". " + st.densityReasons.join(" ") + (st.density !== st.suggestedRow ? " בחרתם צפיפות שונה מההצעה." : "");
  }

  function summary() {
    const el = byId("soraSummary"), dl = byId("soraDl"), zn = byId("soraZipNote"); if (!el || !st) return;
    const r = model(), stale = !!(H && H.stale && H.stale());
    let ok = false;
    if (r.errors.length) el.innerHTML = r.errors.map(e => "<div>⚠ " + E(e) + "</div>").join("");
    else {
      const m = r.m, L = x => "<div>" + x + "</div>", bd = x => '<bdi dir="ltr">' + E(x) + "</bdi>";
      el.innerHTML = "<b>סיכום:</b>" + m.uas.map(u => L(bd(u.name) + " — " + (u.igrc == null ? "מחוץ ל-SORA" : bd("iGRC " + u.igrc)) + " ← " + bd("GRC " + (u.final == null ? "—" : u.final)) + " · " + bd("SAIL " + (u.sail || "—")))).join("") +
        L("ARC שיורי: <b>" + bd(m.air.effective.toUpperCase()) + "</b>") + L("SAIL מכריע: <b>" + (m.sail ? bd(m.sail) : "לא נקבע") + "</b>") + (m.cont ? L("Containment: <b>" + E(m.cont.level === "X" ? "מחוץ לתחום" : S.ROBUST_HE[m.cont.level]) + "</b>") : "") +
        m.warnings.map(w => '<div style="color:#ff8a8a">' + E(w) + "</div>").join("") + (stale ? '<div style="color:#ff8a8a">' + E(STR.stale) + "</div>" : "");
      ok = !m.blocked && !stale;
    }
    if (dl) dl.disabled = !ok;
    const gate = byId("soraErr"); if (gate && gate.textContent === STR.needOk && st.ok) gate.textContent = "";
    // ZIP: סימון שלא יתממש — מוסבר, לא נבלע
    if (zn) zn.textContent = !st.incZip ? "" : !ok ? (stale ? STR.zipStale : STR.zipBad) : !st.ok ? STR.zipNeedOk : "";
  }

  /* ---------- אירועים ---------- */
  function onChange(e) {
    const t = e.target; if (!t || !st || !res) return;
    const keep = t.id === "soraOk" || t.id === "soraZip";   // כל שינוי אחר בכרטיס מבטל את האישור (הוא מתייחס למצב שאושר)
    if (t.dataset && t.dataset.n != null) { const n = t.dataset.n; if (acNames(res).indexOf(n) >= 0 && /^(dim|speed|mtom)$/.test(t.dataset.k || "")) { (st.ac[n] = st.ac[n] || {})[t.dataset.k] = t.value; } }
    else if (t.dataset && t.dataset.air) { if (Object.prototype.hasOwnProperty.call(st.air, t.dataset.air)) st.air[t.dataset.air] = t.checked; }
    else if (t.id === "soraDens") { st.density = +t.value; st.adjPop = rowToPop(st.density); const a = byId("soraAdj"); if (a) a.value = st.adjPop === Infinity ? "inf" : String(st.adjPop); liveLines(); }
    else if (t.id === "soraOk") st.ok = t.checked;
    else if (/^soraMit_/.test(t.id)) st.mit[t.id.slice(8)] = t.value;
    else if (t.id === "soraArc") st.authorityArc = t.value;
    else if (t.id === "soraGps") st.gpsM = t.value; else if (t.id === "soraReact") st.reactionS = t.value; else if (t.id === "soraWind") st.windMs = t.value;
    else if (t.id === "soraTerm") st.termination = t.value;
    else if (t.id === "soraAdj") st.adjPop = t.value === "inf" ? Infinity : +t.value;
    else if (t.id === "soraAsm") st.assembly = t.value;
    else if (t.id === "soraShelter") st.shelter = t.checked;
    else if (t.id === "soraZip") st.incZip = t.checked;
    else return;
    if (!keep && st.ok) { st.ok = false; const o = byId("soraOk"); if (o) o.checked = false; }
    summary();
  }

  const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  // הקלט נקרא סינכרונית לפני ה-await; ההורדה נבדקת מול גרסת הבקשה שבתחילת ההכנה (H.rev)
  async function buildFile() {
    const r = model(); if (r.errors.length || r.m.blocked) return null;
    const info = H.info(), base = H.base(), bytes = await root_.ReqDocx.buildSora(S.docModel(r.m), { creator: (info || {}).org || "" });
    return { bytes, name: base + " — נוהל סיכונים SORA 2.5.docx" };
  }
  async function onDownload() {
    const err = byId("soraErr"), btn = byId("soraDl"); if (!st || !res || !err) return;
    if (!H.authed()) return;
    err.textContent = "";
    if (H.stale && H.stale()) { err.textContent = STR.stale; return; }
    if (!st.ok) { err.textContent = STR.needOk; return; }
    const res0 = res, rev0 = H.rev();
    btn.disabled = true;
    try {
      const f = await buildFile();
      if (!f) err.textContent = STR.fail;
      else if (res !== res0 || H.rev() !== rev0 || !st || !st.ok) err.textContent = STR.changed;
      else H.download(f.name, DOCX_MIME, new Blob([f.bytes], { type: DOCX_MIME }));
    } catch (e) { err.textContent = STR.fail; }
    finally { try { summary(); } catch (e) { /* הכרטיס אופס בזמן ההכנה */ } }
  }
  const bytesToB64 = bytes => { let s = ""; const CH = 0x8000; for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH)); return btoa(s); };

  /* ---------- API ---------- */
  const enabled = () => !!(S && cfg && !(cfg.features && cfg.features.sora === false) && doc && root_.ReqDocx && root_.ReqDocx.buildSora && H);
  function hook(h) { H = h; }
  function mount(c) {
    cfg = c; if (!enabled() || mounted || byId("soraBox")) return false;
    const anchor = byId("actions"); if (!anchor || !anchor.parentNode) return false;
    const box = doc.createElement("details"); box.id = "soraBox"; box.className = "card nonprint"; box.hidden = true;
    box.innerHTML = "<summary>" + E(STR.title) + '</summary><div id="soraBody"></div>';
    anchor.parentNode.insertBefore(box, anchor);
    box.addEventListener("change", onChange); box.addEventListener("input", e => { if (e.target && e.target.type === "text") onChange(e); });
    box.addEventListener("click", e => { if (e.target && e.target.id === "soraDl") onDownload(); });
    mounted = true; return true;
  }
  function update(r) {
    if (!mounted || !enabled()) return;
    try {
      const box = byId("soraBox"); if (!box) return;
      if (!r || !r.inp) { reset(); return; }
      const k = areaKey(r);
      // אותו אזור, גובה ורוחב: הבחירות נשמרות; אחר — הצעות חדשות והאישור מתבטל
      if (!st || st.key !== k) st = fresh(r);
      if (st.vlos !== vlosOf(r)) { st.ok = st.vlos === undefined ? st.ok : false; st.vlos = vlosOf(r); }   // סוג ההפעלה (VLOS/BVLOS) משנה את המסמך: האישור הקודם אינו תקף
      res = r; box.hidden = false;
      const names = acNames(r).join("\u0001"), body = byId("soraBody");
      if (!st.drawn || st.names !== names || !body.firstChild) {
        if (st.names !== names) st.ok = false;   // רשימת כלי הטיס השתנתה: האישור הקודם אינו תקף
        const open = box.open; body.innerHTML = bodyHtml(); st.names = names; st.drawn = true; box.open = open;
      }
      const okBox = byId("soraOk"); if (okBox) okBox.checked = !!st.ok;
      liveLines(); summary();
    } catch (e) { reset(); }   // כשל בתוספת מסתיר את הכרטיס ולא משאיר מצב של ניתוח קודם
  }
  // רענון הסיכום בלבד (למשל כשהבקשה נהייתה ישנה בלי ניתוח חדש): בלי ציור מחדש ובלי לגעת בבחירות
  function refresh() { try { if (mounted && enabled() && st && res) summary(); } catch (e) { reset(); } }
  function reset() { st = null; res = null; const box = byId("soraBox"); if (box) { box.hidden = true; box.open = false; const b = byId("soraBody"); if (b) b.innerHTML = ""; } }
  // לקובץ ה-ZIP האישי: רק אם סומן, הנתונים אושרו, הקלט תקין והטופס עדכני; כשל — null (ה-ZIP לא נעצר; הסיבה מוצגת בכרטיס)
  async function zipFile() {
    try {
      if (!enabled() || !st || !res || !st.incZip || !st.ok || (H.stale && H.stale())) return null;
      const res0 = res, rev0 = H.rev(), f = await buildFile();
      return f && res === res0 && H.rev() === rev0 ? { name: f.name, mime: DOCX_MIME, b64: bytesToB64(f.bytes) } : null;
    } catch (e) { return null; }
  }
  return { hook, mount, update, refresh, reset, zipFile, readSel, E, STR, fresh: r => { cfg = cfg || {}; return fresh(r); } };
});
