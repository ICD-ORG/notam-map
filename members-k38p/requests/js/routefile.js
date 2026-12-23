/* © 2026 הארגון הישראלי לרחפנים (ICD) — כל הזכויות שמורות · © 2026 Israel Drone Organization (ICD) — All rights reserved · LICENSE */
/* ReqRouteFile — טעינת מסלול מקובץ KML או GPX לאזור הפעילות מסוג "נתיב". UMD, טהור (בלי DOM, בלי רשת): ui.js קורא את הקובץ ומעביר את הטקסט לכאן.
   הקובץ הוא מידע לא מהימן: הוא נקרא כטקסט בלבד (בלי DOMParser, בלי ישויות חיצוניות, בלי הרצה), ומכל מה שבו נלקחים מספרים בלבד — קו רוחב וקו אורך. שמות וטקסטים מהקובץ לא נכנסים לבקשה.
   כללי ברזל: (1) הכול או כלום — נקודה פגומה, קובץ גדול מדי, קו מחוץ לתחום ישראל, או מסלול שאי אפשר לייצג בנאמנות ← הודעה בעברית פשוטה ולא טעינה חלקית; (2) הנתיב באתר מוגבל ל-maxPts נקודות ול-maxLen מטר
   (config.json), לכן קו מפורט מפושט (Douglas-Peucker: מפצלים שוב ושוב את הקטע שהכי רחוק מהקו הישר) ל-maxPts נקודות לכל היותר, והסטייה המרבית מהקו שבקובץ נמדדת ומדווחת; (3) סטייה גדולה מחמישית מהרוחב שנבחר נדחית —
   אזור הסגירה לא היה מכסה את המסלול האמיתי — ההודעה מציינת את הרוחב המינימלי שמתאים, או מציעה לפצל לכמה בקשות; (4) בקובץ עם כמה קווים נטען הארוך ביותר, וההודעה אומרת זאת.
   ===== API =====
   parse(text)                 → {ok:true, kind:"kml"|"gpx", lines:[[[lat,lon],...],...], skipped:{polygons, points}} | {ok:false, error}   (רק קווים בני 2 נקודות ומעלה; KML: LineString ו-gx:Track; GPX: trk (כל המקטעים ברצף) ו-rte)
   prepare(pts, opts)          → {ok:true, pts, original, dropped, lengthM, devM, simplified} | {ok:false, error}   opts: {maxPts, maxLen, minW, maxW, halfWidth}
   load(text, opts)            → parse + בחירת הקו הארוך + prepare; מוסיף lines (כמה קווים היו) ו-kind
   STR                         טקסטי העברית */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ReqRouteFile = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const MAX_BYTES = 5 * 1048576, MAX_PTS = 400000, DEV_FRACTION = 0.2;   // DEV_FRACTION: הסטייה המותרת מהקו שבקובץ, כשבר מהרוחב לכל צד
  const BOX = { latMin: 29, latMax: 34, lonMin: 34, lonMax: 36.5 };   // כמו ב-core.js (validateRoute): ישראל והסביבה
  const STR = {
    notText: "לא ניתן לקרוא את הקובץ.",
    tooBig: "הקובץ גדול מדי (מעל 5 מגה-בייט). אפשר לייצא ממנו רק את המסלול הנדרש, בלי שאר הנתונים.",
    unknown: "הקובץ אינו KML או GPX תקין. אפשר לייצא מסלול מ-Google Earth כ-KML, או ממכשיר ניווט ואפליקציות מסלולים כ-GPX.",
    bad: "בקובץ יש נקודה שאינה נ״צ תקין.",
    tooMany: "בקובץ יותר מדי נקודות (מעל 400,000).",
    onlyAreas: "הקובץ מכיל רק שטחים (פוליגונים) ולא קו. הנתיב נקבע לפי קו לאורך הכביש, והרוחב נקבע בנפרד — יש לטעון קובץ עם קו (LineString ב-KML, או trk / rte ב-GPX).",
    onlyPoints: "בקובץ יש רק נקודות בודדות (למשל ציוני דרך) ולא קו. יש לטעון קובץ עם מסלול רציף (trk / rte ב-GPX, או קו ב-KML).",
    noLine: "לא נמצא בקובץ מסלול (קו עם שתי נקודות לפחות).",
    outside: "המסלול בקובץ חורג מהתחום של ישראל והסביבה.",
    same: "כל נקודות המסלול בקובץ נמצאות באותו מקום (פחות ממטר זו מזו).",
    noWidth: "יש להגדיר קודם את המרחק מהקו לכל צד (מטר), ורק אז לטעון קובץ — הרוחב קובע אם המסלול מפושט מספיק בנאמנות."
  };
  const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const NUM = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
  const num = s => (NUM.test(s) ? parseFloat(s) : NaN);
  const okLL = (la, lo) => isFinite(la) && isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180;
  const clean = t => t.replace(/<!--[\s\S]*?-->/g, " ").replace(/<!\[CDATA\[/g, " ").replace(/\]\]>/g, " ");
  const tag = n => "(?:[A-Za-z_][\\w.-]*:)?" + n;   // קידומת מרחב שמות אופציונלית (gx:Track, kml:LineString)

  // KML: tuples של "lon,lat[,alt]" מופרדות ברווחים; gx:coord = "lon lat [alt]"
  function kmlLines(src, st) {
    const lines = [];
    let bad = false, m;
    const reLS = new RegExp("<" + tag("LineString") + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + tag("LineString") + "\\s*>", "g");
    while ((m = reLS.exec(src))) {
      const c = new RegExp("<" + tag("coordinates") + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + tag("coordinates") + "\\s*>").exec(m[1]), pts = [];
      if (!c) continue;
      for (const tup of c[1].split(/\s+/)) {
        if (!tup) continue;
        const a = tup.split(","), lo = num(a[0]), la = num(a[1]);
        if (a.length < 2 || a.length > 3 || !okLL(la, lo) || (a.length === 3 && !isFinite(num(a[2])))) { bad = true; continue; }
        pts.push([la, lo]);
      }
      if (pts.length >= 2) lines.push(pts);
    }
    const reTr = new RegExp("<" + tag("Track") + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + tag("Track") + "\\s*>", "g");
    while ((m = reTr.exec(src))) {
      const reC = new RegExp("<" + tag("coord") + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + tag("coord") + "\\s*>", "g"), pts = [];
      let c;
      while ((c = reC.exec(m[1]))) {
        const a = c[1].trim().split(/\s+/), lo = num(a[0]), la = num(a[1]);
        if (a.length < 2 || a.length > 3 || !okLL(la, lo)) { bad = true; continue; }
        pts.push([la, lo]);
      }
      if (pts.length >= 2) lines.push(pts);
    }
    st.polygons = (src.match(new RegExp("<" + tag("Polygon") + "[\\s>]", "g")) || []).length;
    st.points = (src.match(new RegExp("<" + tag("Point") + "[\\s>]", "g")) || []).length;
    return { lines, bad };
  }
  // GPX: trk (כל המקטעים trkseg ברצף כקו אחד) ו-rte; הנ״צ בתכונות lat / lon
  function gpxLines(src, st) {
    const lines = [];
    let bad = false, m;
    const ptsOf = (body, re) => {
      const pts = []; let p;
      while ((p = re.exec(body))) {
        const la = /(?:^|\s)lat\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(p[1]), lo = /(?:^|\s)lon\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(p[1]);
        const a = la ? num((la[1] !== undefined ? la[1] : la[2]).trim()) : NaN, b = lo ? num((lo[1] !== undefined ? lo[1] : lo[2]).trim()) : NaN;
        if (!okLL(a, b)) { bad = true; continue; }
        pts.push([a, b]);
      }
      return pts;
    };
    const reTrk = /<trk(?:\s[^>]*)?>([\s\S]*?)<\/trk\s*>/gi;
    while ((m = reTrk.exec(src))) { const pts = ptsOf(m[1], /<trkpt\b([^>]*)>/gi); if (pts.length >= 2) lines.push(pts); }
    const reRte = /<rte(?:\s[^>]*)?>([\s\S]*?)<\/rte\s*>/gi;
    while ((m = reRte.exec(src))) { const pts = ptsOf(m[1], /<rtept\b([^>]*)>/gi); if (pts.length >= 2) lines.push(pts); }
    st.polygons = 0; st.points = (src.match(/<wpt[\s>]/gi) || []).length;
    return { lines, bad };
  }
  function parse(text) {
    if (typeof text !== "string" || !text.trim()) return { ok: false, error: STR.notText };
    if (text.length > MAX_BYTES) return { ok: false, error: STR.tooBig };
    const src = clean(text.replace(/^\uFEFF/, "")), st = { polygons: 0, points: 0 };
    const isGpx = /<gpx[\s>]/i.test(src), isKml = /<(?:[A-Za-z_][\w.-]*:)?(?:kml|Placemark|LineString|Document)[\s>]/.test(src) || /<(?:[A-Za-z_][\w.-]*:)?Track[\s>]/.test(src);
    if (!isGpx && !isKml) return { ok: false, error: STR.unknown };
    const r = isGpx ? gpxLines(src, st) : kmlLines(src, st);
    if (r.bad) return { ok: false, error: STR.bad };
    if (!r.lines.length) return { ok: false, error: st.polygons ? STR.onlyAreas : st.points ? STR.onlyPoints : STR.noLine };
    if (r.lines.reduce((s, l) => s + l.length, 0) > MAX_PTS) return { ok: false, error: STR.tooMany };
    return { ok: true, kind: isGpx ? "gpx" : "kml", lines: r.lines, skipped: st };
  }

  // היטל מקומי במטרים (מספיק לנתיב עד עשרות ק״מ): x מזרחה, y צפונה
  function projector(pts) {
    const la0 = pts.reduce((s, p) => s + p[0], 0) / pts.length, lo0 = pts[0][1], kx = 111320 * Math.cos((la0 * Math.PI) / 180), ky = 110574;
    return p => [(p[1] - lo0) * kx, (p[0] - la0) * ky];
  }
  function dSeg(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  }
  const lenOf = xy => { let s = 0; for (let i = 1; i < xy.length; i++) s += Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]); return s; };
  // הקודקוד הרחוק ביותר מהמיתר בין i ל-j: {k, d} (d = 0 כשאין קודקודים בין השניים)
  function farthest(xy, i, j) {
    let k = -1, d = 0;
    for (let q = i + 1; q < j; q++) { const v = dSeg(xy[q], xy[i], xy[j]); if (v > d) { d = v; k = q; } }
    return { k, d };
  }
  // Douglas-Peucker עם מספר נקודות יעד: בכל צעד מפצלים את הקטע בעל הסטייה הגדולה ביותר. מחזיר את האינדקסים הנבחרים ואת הסטייה המרבית שנשארה (מטרים)
  function simplifyTo(xy, K) {
    const n = xy.length;
    if (n <= K) return { idx: xy.map((_, i) => i), dev: 0 };
    let segs = [Object.assign({ i: 0, j: n - 1 }, farthest(xy, 0, n - 1))], count = 2;
    while (count < K) {
      let b = -1;
      for (let s = 0; s < segs.length; s++) if (segs[s].d > 0 && (b < 0 || segs[s].d > segs[b].d)) b = s;
      if (b < 0) break;
      const s = segs[b], k = s.k;
      segs.splice(b, 1, Object.assign({ i: s.i, j: k }, farthest(xy, s.i, k)), Object.assign({ i: k, j: s.j }, farthest(xy, k, s.j)));
      count++;
    }
    const idx = [0]; segs.sort((a, b) => a.i - b.i).forEach(s => idx.push(s.j));
    return { idx, dev: segs.reduce((m, s) => Math.max(m, s.d), 0) };
  }
  function prepare(pts, opts) {
    const o = Object.assign({ maxPts: 20, maxLen: 25000, minW: 10, maxW: 1000, halfWidth: NaN }, opts || {});
    if (!Array.isArray(pts) || pts.length < 2) return { ok: false, error: STR.noLine };
    if (pts.some(q => !(q[0] >= BOX.latMin && q[0] <= BOX.latMax && q[1] >= BOX.lonMin && q[1] <= BOX.lonMax))) return { ok: false, error: STR.outside };
    const r6 = v => Math.round(v * 1e6) / 1e6, all = pts.map(q => [r6(q[0]), r6(q[1])]), P = projector(all), xyAll = all.map(P);
    const keep = [0];   // מוחקים נקודות עוקבות הקרובות פחות ממטר (הנתיב באתר דוחה אותן); הנקודה האחרונה נשמרת תמיד
    for (let i = 1; i < all.length; i++) {
      const last = xyAll[keep[keep.length - 1]];
      if (Math.hypot(xyAll[i][0] - last[0], xyAll[i][1] - last[1]) >= 1) keep.push(i);
      else if (i === all.length - 1 && keep.length > 1) keep[keep.length - 1] = i;
    }
    if (keep.length < 2) return { ok: false, error: STR.same };
    const base = keep.map(i => all[i]), xy = keep.map(i => xyAll[i]), lengthM = lenOf(xy);
    if (lengthM > o.maxLen) return { ok: false, error: "אורך המסלול בקובץ " + (lengthM / 1000).toFixed(1) + " ק״מ — מעל המותר בבקשה אחת (עד " + (o.maxLen / 1000).toFixed(0) + " ק״מ). יש לפצל את המסלול לכמה בקשות, או לטעון קובץ קצר יותר." };
    const s = simplifyTo(xy, o.maxPts), dev = s.dev, out = s.idx.map(i => base[i]);
    if (!isFinite(o.halfWidth) || o.halfWidth <= 0) return { ok: false, error: STR.noWidth };
    if (dev > DEV_FRACTION * o.halfWidth) {
      const need = Math.ceil((dev / DEV_FRACTION) / 10) * 10, d = Math.ceil(dev);
      return { ok: false, error: "המסלול בקובץ מפורט מדי ל-" + o.maxPts + " נקודות: גם אחרי הפישוט הוא סוטה עד " + d + " מ׳ מהקו שבקובץ, ויותר מחמישית מהרוחב שנבחר (" + o.halfWidth + " מ׳) — אזור הסגירה לא היה מכסה את המסלול האמיתי. " +
        (need <= o.maxW ? "אפשר להגדיל את המרחק מהקו לכל צד ל-" + need + " מ׳ לפחות ולטעון שוב, או לפצל את המסלול לכמה בקשות." : "הרוחב שהיה נדרש (" + need + " מ׳) חורג מהמותר (עד " + o.maxW + " מ׳) — יש לפצל את המסלול לכמה בקשות."), devM: dev, needW: need };
    }
    return { ok: true, pts: out, original: pts.length, dropped: pts.length - base.length, lengthM, devM: dev, simplified: out.length < base.length };
  }
  function load(text, opts) {
    const p = parse(text); if (!p.ok) return p;
    const len = l => lenOf(l.map(projector(l)));
    const best = p.lines.reduce((a, l) => (len(l) > len(a) ? l : a), p.lines[0]);
    const r = prepare(best, opts); if (!r.ok) return r;
    return Object.assign(r, { kind: p.kind, lines: p.lines.length, skipped: p.skipped });
  }
  return { parse, prepare, load, STR, fmt, simplifyTo, DEV_FRACTION, MAX_BYTES };
});
