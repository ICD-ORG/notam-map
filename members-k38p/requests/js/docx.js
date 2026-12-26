/* © 2026 הארגון הישראלי לרחפנים (ICD) — כל הזכויות שמורות · © 2026 Israel Drone Organization (ICD) — All rights reserved · LICENSE */
/* הפקת קובץ Word (.docx) ניתן לעריכה מהבקשה: טופס נספח ג׳ (17 שדות), ארבע תמונות (תצ״א תקריב, מפת רחובות תקריב, הדמיה במבט כללי, מפת אזור מרוחקת) ודף בדיקות; בשלב ב׳ — עמוד "דיווח לגורמים נוספים" (model.parties) ודוח "בדיקה חוזרת" נפרד (buildRecheck).
   בלי תלות חיצונית מלבד JSZip (request/vendor/jszip.min.js). רץ בדפדפן וב-Node. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../vendor/jszip.min.js"));
  else root.ReqDocx = factory(root.JSZip);
})(typeof self !== "undefined" ? self : this, function (JSZip) {
  "use strict";

  // תווים שאסורים ב-XML 1.0 — בקרה פרט לטאב/LF/CR (למשל U+000B מהדבקה מ-Word), חצאי סרוגייט, U+FFFE ו-U+FFFF — מוסרים לפני ה-escape;
  // אחרת document.xml לא תקין ו-Word מסרב לפתוח את הקובץ. esc משמשת את כל טקסט המשתמש: w:t, שמות/תיאורי תמונות ו-core.xml
  const xmlClean = s => {
    let o = "";
    for (const ch of String(s == null ? "" : s)) {
      const c = ch.codePointAt(0);
      if (c === 9 || c === 10 || c === 13 || (c >= 0x20 && c <= 0xd7ff) || (c >= 0xe000 && c <= 0xfffd) || c >= 0x10000) o += ch;
    }
    return o;
  };
  const esc = s => xmlClean(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const decode = s => s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");
  const FONT = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial" w:eastAsia="Arial"/>';
  const LRE = String.fromCharCode(0x202a), PDF = String.fromCharCode(0x202c), RLM = String.fromCharCode(0x200f), LATIN_LETTER = /[A-Za-z]/;
  const HEB = /[֐-׿יִ-ﭏ]/, LAT = /[A-Za-z0-9]/;

  // o.strictBidi (עמודי שלב ב׳ בלבד): ריצה לטינית מסתיימת באות/ספרה האחרונה שלה — רווח, פיסוק וסוגר סוגר שאחריה עוברים לריצת ה-RTL הבאה, כך ש"(LLU)" ו-"OpenStreetMap (שדות תעופה)" אינם מתהפכים.
  // סוגר שנפתח בתוך הריצה הלטינית ("OpenStreetMap (phone, website)") נשאר בה עם הסוגר שלו. בלי strictBidi — הפלט כפי שהיה בשלב א׳ בדיוק
  const TAIL = /[\s()\[\]{}.,;:!?'"״׳\-–—…]+$/;
  // o.pullOpen (נוהל הסיכונים בלבד; פרמטר, לא מצב גלובלי — כך שום בנייה אחרת, גם אחרי כשל, אינה מושפעת): "(" שבסוף הריצה הקודמת עובר אל ריצה לטינית שסוגרת אותו באמצעה ("(ConOps) — Step #1") — כך הגוש הלטיני כולו, כולל הסוגריים, מוצג משמאל לימין כיחידה ולא כ-"(Step #1 — ConOps)"
  const unmatchedClosers = s => { let d = 0, u = 0; for (const ch of s) { if (ch === "(") d++; else if (ch === ")") { if (d > 0) d--; else u++; } } return u; };
  function tailsOut(parts, pullOpen) {
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (pullOpen && i > 0 && p.t === "L" && LATIN_LETTER.test(p.s) && /\($/.test(parts[i - 1].s)) {
        const m0 = TAIL.exec(p.s);
        if (unmatchedClosers(m0 ? p.s.slice(0, m0.index) : p.s) > 0) { parts[i - 1].s = parts[i - 1].s.slice(0, -1); p.s = "(" + p.s; }
      }
      const m = p.t === "L" && LATIN_LETTER.test(p.s) ? TAIL.exec(p.s) : null; if (!m) continue;
      let core = p.s.slice(0, m.index), tail = m[0], open = (core.match(/\(/g) || []).length - (core.match(/\)/g) || []).length;
      while (open-- > 0 && tail[0] === ")") { core += ")"; tail = tail.slice(1); }
      if (!tail) { p.s = core; continue; }
      p.s = core;
      if (parts[i + 1]) parts[i + 1].s = tail + parts[i + 1].s; else parts.push({ t: "N", s: tail });
    }
  }
  // טקסט -> ריצות: עברית (rtl) מופרדת מלטינית/מספרים (ltr), תווים ניטרליים מצטרפים לריצה הקודמת
  function runsOf(text, o) {
    o = o || {};
    const size = o.size || 22, parts = [];
    let cur = null;
    for (const ch of String(text)) {
      const t = HEB.test(ch) ? "H" : LAT.test(ch) ? "L" : null;
      if (t && (!cur || cur.t !== t)) { cur = { t, s: "" }; parts.push(cur); }
      if (!cur) { cur = { t: "N", s: "" }; parts.push(cur); }
      cur.s += ch;
    }
    if (o.strictBidi) tailsOut(parts, !!o.pullOpen);
    return (o.pullOpen ? parts.filter(p => p.s !== "") : parts).map(p => {
      const rtl = p.t !== "L" && p.t !== "N" ? "<w:rtl/>" : p.t === "N" ? "<w:rtl/>" : "";
      const rpr = "<w:rPr>" + FONT + (o.bold ? "<w:b/><w:bCs/>" : "") + (o.italic ? "<w:i/><w:iCs/>" : "") + (o.color ? '<w:color w:val="' + o.color + '"/>' : "") +
        '<w:sz w:val="' + size + '"/><w:szCs w:val="' + size + '"/>' + rtl + "</w:rPr>";
      // מקטע שיש בו אות לטינית נעטף ב-LRE…PDF כדי שסימנים כמו ° ' " : – לא יתהפכו בתוך פסקה מימין לשמאל, ואחרי ה-PDF בא RLM כדי שהריצה הבאה לא תתחיל במצב "שמאל"
      // ותתמזג עם הגוש הלטיני (אחרת המספור "1. " נדבק למזהה שאחריו והיחידה נפרדת מהמספר). מקטע של ספרות/סוגריים/פיסוק בלבד ("1. ", "7(", "(1") נשאר בתוך ריצת ה-RTL — עטיפה שלו הופכת סוגריים
      const txt = p.t === "L" && LATIN_LETTER.test(p.s) ? LRE + p.s.replace(/\s+$/, "") + PDF + RLM + (/\s+$/.test(p.s) ? p.s.match(/\s+$/)[0] : "") : p.s;
      return "<w:r>" + rpr + '<w:t xml:space="preserve">' + esc(txt) + "</w:t></w:r>";
    }).join("");
  }
  const brRun = size => "<w:r><w:rPr>" + FONT + '<w:sz w:val="' + (size || 22) + '"/></w:rPr><w:br/></w:r>';
  const tabRun = size => "<w:r><w:rPr>" + FONT + '<w:sz w:val="' + (size || 22) + '"/></w:rPr><w:tab/></w:r>';

  // HTML מצומצם (<br>, <b>, <i>, <small>, <span>) -> ריצות.
  // <span class='fs'>…</span> הוא מפריד שורת פריט (output.js itemLine): הטקסט שבו (" — ") לא נכתב ובמקומו בא טאב — הטאב ימני עם קו מנחה (pos בפסקה, ראו para ו-tabEnd), ולכן המרחק שאחריו נצמד לקצה השורה
  function htmlRuns(html, o) {
    o = o || {};
    let bold = !!o.bold, italic = !!o.italic, small = false, sep = false, out = "";
    String(html).split(/(<[^>]+>)/).forEach(tok => {
      if (!tok) return;
      if (tok[0] === "<") {
        const tag = tok.toLowerCase();
        if (/^<br\s*\/?>/.test(tag)) out += brRun(o.size);
        else if (tag === "<b>") bold = true; else if (tag === "</b>") bold = !!o.bold;
        else if (tag === "<i>") italic = true; else if (tag === "</i>") italic = !!o.italic;
        else if (tag === "<small>") small = true; else if (tag === "</small>") small = false;
        else if (/^<span class=['"]fs['"]>$/.test(tag)) { out += tabRun(o.size); sep = true; }
        else if (tag === "</span>") sep = false;
        return;
      }
      if (sep) return;
      const txt = decode(tok); if (!txt) return;
      out += runsOf(txt, { bold, italic, size: small ? Math.max(16, (o.size || 22) - 4) : o.size, color: o.color, strictBidi: o.strictBidi, pullOpen: o.pullOpen });
    });
    return out;
  }

  /* ---------- שדה 8 וכל תאי הטופס: פסקה לכל שורה, וכל אסימון לטיני/מספרי בריצה נפרדת עם כיוון מפורש ----------
     למה: בפסקה אחת ארוכה הסימנים הניטרליים (סוגריים, מקפים, פסיקים, נקודות) נתפסים בין ריצות בכיוונים שונים ומתהפכים, וסוגר שנפתח בריצה אחת ונסגר באחרת מוצג הפוך; ומספרים בלי אות לטינית לא נעטפו כלל.
     כאן: (א) כל שורה (<br> ב-HTML) היא פסקה משלה, כך ששום סימן לא "זולג" משורה לשורה; (ב) אסימון לטיני/מספרי — קוד, מספר, טווח גובה, קואורדינטה — הוא ריצה אחת בלי w:rtl, והסימנים הניטרליים שביניהם נשארים בתוכו; אסימון שנפתח בספרה או בסימן (17:00–20:00, 32°08׳, -530) מוקף LRE…PDF, כי בלי זה הסימנים שבין הספרות מתהפכים; אסימון שנפתח באות לטינית (LLU71, GND – 300 ft AGL) לא צריך LRE — האות היא L חזק והשאר מתיישר אחריה — ובלעדיו LibreOffice לא שובר אותו באמצע מילה בסוף שורה; אחרי כל אסימון כזה RLM;
     (ג) כל מה שמחוץ לאסימון (עברית, רווחים, פיסוק, סוגריים) הוא ריצת RTL, כך שאין סימן ניטרלי בין שני כיוונים בלי עוגן (ה-RLM שאחרי כל אסימון). אסימון שמופיע ב-HTML בתוך <bdi dir='ltr'> / <span dir='ltr'> נכתב כיחידה אחת (גבולותיו נקבעו ב-output.js);
     טקסט אחר נחלק אוטומטית (ltrSplit). סוגר ששני צדדיו לא באותו אסימון נשאר מחוץ לו. המפריד fs (" — ") נכתב כטקסט, לא כטאב עם קו מנחה. עמודי שלב ב׳ וכל שאר התאים בטופס לא משתמשים בזה */
  const CTRL = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\u061c]/g;   // סימוני כיוון שהגיעו בקלט — מוסרים; הכיוון נקבע כאן
  const GAP = /[\s.,:;/\\\-–—−°'"′″‘’“”+=%&@#_×·•()[\]{}*|!?~^<>]/, SIGN = /[+\-−]/;   // סימנים ניטרליים שמותר להם להחזיק שני חלקים לטיניים/מספריים באותו אסימון
  const PLAIN_NUM = /^[0-9]+(?:[.,:/-][0-9]+)*[%°]?$/;
  function ltrSplit(str) {
    const c = Array.from(String(str == null ? "" : str).replace(CTRL, "")), n = c.length, out = [];
    let text = "", i = 0;
    const flush = () => { if (text) { out.push({ s: text, ltr: false }); text = ""; } };
    while (i < n) {
      if (!LAT.test(c[i])) { text += c[i++]; continue; }
      let end = i, k = i + 1, sign = "";
      if (text && SIGN.test(text[text.length - 1]) && (text.length === 1 || /[\s([{]/.test(text[text.length - 2]))) { sign = text[text.length - 1]; text = text.slice(0, -1); }   // סימן צמוד לפני מספר ("-530") נשאר איתו
      for (;;) {
        if (k < n && LAT.test(c[k])) { end = k++; continue; }
        let g = k; while (g < n && GAP.test(c[g])) g++;
        if (g > k && g < n && LAT.test(c[g])) { end = g; k = g + 1; continue; }
        break;
      }
      const stack = []; let cut = -1;   // סוגריים: רק זוגות שנפתחים ונסגרים בתוך האסימון; אחרת האסימון נחתך לפני הסוגר
      for (let q = i; q <= end; q++) { const ch = c[q]; if (ch === "(" || ch === "[") stack.push(q); else if (ch === ")" || ch === "]") { if (stack.length) stack.pop(); else { cut = q; break; } } }
      if (cut < 0 && stack.length) cut = stack[0];
      if (cut >= 0) { let e2 = cut - 1; while (e2 > i && !LAT.test(c[e2])) e2--; end = e2; }
      while (end + 1 < n && /[°%]/.test(c[end + 1])) end++;   // יחידה צמודה אחרי מספר (45°, 80%)
      flush();
      out.push({ s: sign + c.slice(i, end + 1).join(""), ltr: true });
      i = end + 1;
    }
    flush();
    return out;
  }
  // HTML מצומצם -> פסקאות (מחרוזת XML): פסקה לכל <br>. o: {size, line, before (ריווח לפני שורה מודגשת כולה — כותרת בלוק, לא בשורה הראשונה)}. bdi/span עם dir='ltr' = אסימון מפורש; שאר הטקסט — ltrSplit
  function robustParas(html, o) {
    o = o || {};
    const base = o.size || 22, ltrStack = [], paras = [];
    let bold = !!o.bold, italic = false, small = false, runs = "", plain = false, any = false;
    const rpr = rtl => "<w:rPr>" + FONT + (bold ? "<w:b/><w:bCs/>" : "") + (italic ? "<w:i/><w:iCs/>" : "") + (o.color ? '<w:color w:val="' + o.color + '"/>' : "") +
      '<w:sz w:val="' + (small ? Math.max(16, base - 4) : base) + '"/><w:szCs w:val="' + (small ? Math.max(16, base - 4) : base) + '"/>' + (rtl ? "<w:rtl/>" : "") + "</w:rPr>";
    // מספר "נקי" (ספרות עם נקודה / פסיק / נקודתיים / לוכסן / מקף בין ספרות, ואחריו ° או %: 412, 1.1, 20.10.2026, 050-0000001) נשאר ריצה נפרדת בלי w:rtl וללא תווי כיוון בטקסט — הסדר שלו נכון גם כך, וטקסט המסמך נשאר נקי למי שקורא אותו במכונה.
    // אסימון שנפתח באות לטינית (LLU71, GND – 300 ft AGL, m/feet): ריצה בלי w:rtl ואחריה RLM; כל אסימון אחר (טווח עם –, מעלות/דקות/שניות, זוג מספרים עם פסיק ורווח, מספר עם סימן): נעטף LRE…PDF + RLM
    const put = (t, ltr) => {
      if (!t) return;
      any = true; if (!bold && /\S/.test(t)) plain = true;
      const mark = ltr && !PLAIN_NUM.test(t), lead = mark && /^[A-Za-z]/.test(t);   // lead: אסימון שנפתח באות לטינית — האותיות הן "L" חזק, ולכן הספרות והסימנים שבתוכו מתיישרים כ-LTR בלי LRE (ובלי שבירת שורה באמצע מילה ב-LibreOffice); רק RLM אחריו
      runs += "<w:r>" + rpr(!ltr) + '<w:t xml:space="preserve">' + esc(lead ? t + RLM : mark ? LRE + t + PDF + RLM : t) + "</w:t></w:r>";
    };
    const text = (raw) => {
      const t = decode(raw).replace(CTRL, "");
      if (ltrStack.some(Boolean)) { const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(t); put(m[1], false); put(m[2], true); put(m[3], false); }
      else ltrSplit(t).forEach(p => put(p.s, p.ltr));
    };
    const endPara = () => {
      if (any) paras.push(paraS(runs, { before: paras.length && !plain && o.before ? o.before : 0, after: 0, line: o.line || 245 }));
      runs = ""; plain = false; any = false;
    };
    String(html).split(/(<[^>]+>)/).forEach(tok => {
      if (!tok) return;
      if (tok[0] !== "<") { text(tok); return; }
      const tag = tok.toLowerCase();
      if (/^<br\s*\/?>/.test(tag)) endPara();
      else if (tag === "<b>") bold = true; else if (tag === "</b>") bold = !!o.bold;
      else if (tag === "<i>") italic = true; else if (tag === "</i>") italic = false;
      else if (tag === "<small>") small = true; else if (tag === "</small>") small = false;
      else if (/^<(span|bdi)\b/.test(tag)) ltrStack.push(/dir=['"]ltr['"]/.test(tag));
      else if (tag === "</span>" || tag === "</bdi>") ltrStack.pop();
    });
    endPara();
    return paras.join("");
  }

  const para = (runs, o) => {
    o = o || {};
    // o.tabEnd: טאב ימני עם קו מנחה בקצה השורה (twips מתחילת הפסקה). בפסקה מימין לשמאל "ימני" הוא קצה השורה (שמאל חזותי) — כך המרחק בשורת פריט נצמד לקצה (ראו htmlRuns)
    return "<w:p><w:pPr>" + (o.tabEnd ? '<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="' + o.tabEnd + '"/></w:tabs>' : "") + "<w:bidi/>" + (o.keepNext ? "<w:keepNext/>" : "") + (o.pageBreakBefore ? "<w:pageBreakBefore/>" : "") +
      '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after == null ? 60 : o.after) + '" w:line="' + (o.line || 264) + '" w:lineRule="auto"/>' +
      (o.shade ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.shade + '"/>' : "") + (o.center ? '<w:jc w:val="center"/>' : "") + "</w:pPr>" + runs + "</w:p>";
  };
  const textPara = (text, o) => para(runsOf(text, o), o);
  const htmlPara = (html, o) => para(htmlRuns(html, o), o);
  const heading = text => textPara(text, { bold: true, size: 26, before: 160, after: 80, keepNext: true });

  const cell = (inner, w, o) => {
    o = o || {};
    return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (o.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.fill + '"/>' : "") + '<w:vAlign w:val="' + (o.valign || "center") + '"/></w:tcPr>' + inner + "</w:tc>";
  };
  const tableXml = (colWidths, rows, o) => {
    o = o || {};
    const b = '<w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>';
    // o.strict (עמודי שלב ב׳): bidiVisual לפני tblW, כסדר הסכמה (CT_TblPr); בלי strict — הפלט כפי שהיה בשלב א׳ בדיוק
    return '<w:tbl><w:tblPr>' + (o.strict ? "<w:bidiVisual/>" : "") + '<w:tblW w:w="' + colWidths.reduce((a, c) => a + c, 0) + '" w:type="dxa"/>' + (o.strict ? "" : "<w:bidiVisual/>") + '<w:tblBorders>' + b + '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="25" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="25" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
      "<w:tblGrid>" + colWidths.map(w => '<w:gridCol w:w="' + w + '"/>').join("") + "</w:tblGrid>" +
      rows.map(r => "<w:tr><w:trPr>" + (r.split ? "" : "<w:cantSplit/>") + (r.header ? "<w:tblHeader/>" : "") + "</w:trPr>" + r.cells.join("") + "</w:tr>").join("") + "</w:tbl>";   // r.split: שורה ארוכה שמותר לה להישבר בין עמודים (שדה 8 בנתיב); כל שאר השורות cantSplit
  };

  /* ---------- בנאים בסדר האלמנטים של הסכמה (ECMA-376) — לעמודי שלב ב׳ בלבד ---------- */
  // para/tableXml הקיימות (שלב א׳) מסדרות חלק מהאלמנטים אחרת (למשל keepNext אחרי bidi), והפלט שלהן חייב להישאר זהה בדיוק כשדגלי שלב ב׳ כבויים — לכן העמודים החדשים נבנים בבנאים נפרדים.
  // CT_PPr: keepNext, pageBreakBefore, pBdr, shd, bidi, spacing, jc. o.box = צבע מסגרת (6 ספרות הקס) סביב הפסקה; פסקאות סמוכות עם אותה מסגרת מתמזגות ל"קופסה" אחת
  const HEX6 = /^[0-9A-Fa-f]{6}$/, hex = v => (typeof v === "string" && HEX6.test(v) ? v.toUpperCase() : "");   // צבעים נכנסים כמאפיין XML: רק 6 ספרות הקס, אחרת מושמטים
  const paraS = (runs, o) => {
    o = o || {};
    const box = hex(o.box), shade = hex(o.shade), bd = side => "<w:" + side + ' w:val="single" w:sz="12" w:space="4" w:color="' + box + '"/>';
    return "<w:p><w:pPr>" + (o.keepNext ? "<w:keepNext/>" : "") + (o.pageBreakBefore ? "<w:pageBreakBefore/>" : "") +
      (box ? "<w:pBdr>" + bd("top") + bd("left") + bd("bottom") + bd("right") + "</w:pBdr>" : "") +
      (shade ? '<w:shd w:val="clear" w:color="auto" w:fill="' + shade + '"/>' : "") + "<w:bidi/>" +
      '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after == null ? 60 : o.after) + '" w:line="' + (o.line || 264) + '" w:lineRule="auto"/>' + (o.center ? '<w:jc w:val="center"/>' : "") + "</w:pPr>" + runs + "</w:p>";
  };
  const textParaS = (text, o) => { o = o || {}; return paraS(runsOf(text == null ? "" : text, Object.assign({}, o, { color: hex(o.color) || undefined, strictBidi: true })), o); };
  const htmlParaS = (html, o) => paraS(htmlRuns(html, Object.assign({}, o, { color: hex((o || {}).color) || undefined, strictBidi: true })), o);
  const headingS = (text, o) => textParaS(text, Object.assign({ bold: true, size: 26, before: 160, after: 80, keepNext: true }, o));
  // שורות תא: [{t, b (מודגש), s (קטן), m (אפור), c (צבע)}] — כל שורה בפסקה משלה, בלי HTML; base = גודל הגופן הרגיל (חצאי נקודות)
  const cellLines = (lines, base, pullOpen) => {
    const ls = (Array.isArray(lines) ? lines : []).filter(l => l && l.t != null && String(l.t) !== "");
    return (ls.length ? ls : [{ t: "" }]).map((l, i) => textParaS(l.t, { size: l.s ? Math.max(14, base - 3) : base, bold: !!l.b, color: hex(l.c) || (l.m ? "666666" : ""), after: i === ls.length - 1 ? 0 : 20, line: 245, pullOpen: !!pullOpen })).join("");
  };
  const hdrRow = (cols, w, pullOpen) => ({ header: true, cells: cols.map((t, i) => cell(textParaS(t, { bold: true, size: 19, after: 0, pullOpen: !!pullOpen }), w[i], { fill: "EEEEEE" })) });

  function imageXml(rid, id, wEmu, hEmu, name, descr) {
    return '<w:p><w:pPr><w:bidi/><w:spacing w:before="60" w:after="60"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + wEmu + '" cy="' + hEmu + '"/><wp:docPr id="' + id + '" name="' + esc(name) + '" descr="' + esc(descr) + '"/>' +
      '<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="' + id + '" name="' + esc(name) + '"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + wEmu + '" cy="' + hEmu + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
  }

  const PAGE_W = 11906, PAGE_H = 16838, MARGIN = 1000, CONTENT_W = PAGE_W - 2 * MARGIN; // twips
  const NOTE_FILL = "FFF2CC", NOTE_BOX = "D97706", NOTE_HEAD = "B00020", NOTE_TEXT = "7C2D12";   // צבעי דף הבדיקות שבבקשה (״לא חלק מהטופס הרשמי״): רקע צהוב בהיר, מסגרת כתומה, כותרת אדומה, טקסט חום-כהה. נוהל הסיכונים (buildSora) אינו משתמש בהם
  // דף הבדיקות שבקובץ הבקשה: מסומן באותו אופן כהערות המערכת של נוהל הסיכונים — צבעוני ו"למחיקה לפני שליחה" — ושורת תזכורת בראש המסמך; רק כש-m.markChecks (O.docxModel, מ-ui.js) וכש-includeChecks. בלי m.markChecks הפלט זהה לשלב א׳ בייט-בבייט. דוח הבדיקה החוזרת (strict) מסומן באנר משלו
  const CHECKS_HEAD_FILL = "FDE7B0";
  const CHECKS_MARK = "למחיקה לפני השליחה — דף עזר לבדיקה בלבד, ואינו חלק מהטופס. יש לעבור עליו ואז למחוק אותו.";
  const CHECKS_REMIND = "תזכורת למבקש — למחיקה לפני השליחה: בסוף המסמך מצורף ״דף בדיקות״ (מסומן בצבע). יש לעבור עליו, ואז למחוק אותו ואת שורה זו.";
  const CM = 360000; // EMU לסנטימטר

  // model: {title, subtitle, draftText, rows:[{n,label,sub,html}], attachLine, mailLine, formFooter, aerialTitle, streetTitle, overviewTitle, regionTitle, mapNote, items:[{n,title,dist,where}],
  //         images:{aerial,street,overview,region} (כל אחד {bytes,w,h}), checkPoint, pointHeading (נתיב בלבד: "הנתיב" במקום "הנקודה" בדף הבדיקות), itemsDistHead (נתיב בלבד: "מרחק מהציר" במקום "מרחק מהנקודה" בטבלת הפריטים), visitNote (HTML), checks:[[name,source,html]], coverage:{groups,censusOnly,censusMore}, dayNight:[[...]], dayNightHead,
  //         submissionHead, submission (HTML; הנוסח המלא) או summary ([HTML] נקודות הסיכום), review, footer, includeChecks}
  async function build(m) {
    const body = [];
    // תזכורת בראש המסמך כשדף הבדיקות כלול (נמחקת יחד איתו לפני השליחה)
    if (m.includeChecks && m.markChecks && !m.checksNone) body.push(textParaS(m.checksRemind || CHECKS_REMIND, { bold: true, size: 19, color: NOTE_TEXT, shade: NOTE_FILL, box: NOTE_BOX, after: 120 }));
    // ----- עמוד 1: הטופס -----
    if (m.draftText) body.push(textPara(m.draftText, { bold: true, color: "8A1010", shade: "FFE3E3", after: 100 }));
    body.push(tableXml([CONTENT_W * 0.55 | 0, CONTENT_W - (CONTENT_W * 0.55 | 0)], [{ cells: [
      cell(textPara(m.title, { bold: true, size: 24, after: 0 }), CONTENT_W * 0.55 | 0, { fill: "FFFFFF" }),
      cell(textPara(m.subtitle, { bold: true, size: 24, after: 0 }), CONTENT_W - (CONTENT_W * 0.55 | 0), { fill: "FFFFFF" })] }]));
    body.push(para("", { after: 80 }));
    const wl = (CONTENT_W * 0.40) | 0, wv = CONTENT_W - wl;
    body.push(tableXml([wl, wv], m.rows.map(r => ({ split: !!r.split, cells: [
      cell(para(runsOf(r.n + ". " + r.label, { bold: true, size: 19 }), { after: r.sub ? 20 : 0 }) + (r.sub ? (LAT.test(r.sub) ? robustParas(esc(r.sub), { size: 14, color: "444444", line: 264 }) : textPara(r.sub, { size: 14, color: "444444", after: 0 })) : ""), wl, r.split ? { fill: "EFEFEF", valign: "top" } : { fill: "EFEFEF" }),
      cell(robustParas(r.html, { size: 19, line: 245, before: r.n === 8 ? 60 : 0 }), wv)] }))));   // תא הערך: פסקה לכל שורה (<br>) ואסימונים לטיניים/מספריים עם כיוון מפורש (robustParas) — בכל שדות הטופס. הערת התווית (sub) עם אותיות/ספרות לטיניות — באותו מנגנון, אותו טקסט בדיוק
    body.push(htmlPara((m.attachLine || "<b>חובה לצרף מפה/תצ״א</b>") + "<br>" + esc(m.mailLine || ""), { size: 20, before: 100 }));
    body.push(textPara(m.formFooter || "", { size: 16, color: "555555" }));

    // ----- עמודי התמונות: תצ״א, מפת רחובות, מבט כללי (+ טבלת הפריטים), מפת אזור -----
    const imgs = [];
    const addImg = (img, name, descr) => {
      const w = 16.6 * CM, h = w * img.h / img.w, rid = "rId" + (100 + imgs.length);
      imgs.push({ rid, bytes: img.bytes, name: name + ".jpeg" });
      return imageXml(rid, imgs.length, Math.round(w), Math.round(h), name, descr);
    };
    const im = m.images || {};
    let noteDone = !m.mapNote;   // מקרא הצבעים מתחת לתמונה הראשונה (בדרך כלל התצ״א; אם היא חסרה — מתחת לראשונה שקיימת)
    const imagePage = (key, title) => {
      body.push(textPara(title, { bold: true, size: 26, pageBreakBefore: true, after: 80 })); body.push(addImg(im[key], key, title));
      if (!noteDone) { noteDone = true; body.push(textPara(m.mapNote, { size: 18, color: "444444" })); }
    };
    if (im.aerial) imagePage("aerial", m.aerialTitle || "תצ״א תקריב");
    if (im.street) imagePage("street", m.streetTitle || "מפת רחובות תקריב");
    if (im.overview) imagePage("overview", m.overviewTitle || "מבט כללי");
    if (m.items && m.items.length) {
      if (!im.overview) body.push(textPara(m.overviewTitle || "מבט כללי", { bold: true, size: 26, pageBreakBefore: true, after: 80 }));
      body.push(heading("מכשולים, אתרים ותשתיות המסומנים במפה"));
      const w = [700, 4700, 1800, CONTENT_W - 7200];
      body.push(tableXml(w, [{ header: true, cells: ["#", "מה", m.itemsDistHead || "מרחק מהנקודה", "איפה"].map((t, i) => cell(textPara(t, { bold: true, size: 20, after: 0 }), w[i], { fill: "EEEEEE" })) }]
        .concat(m.items.map(it => ({ cells: [String(it.n), it.title, it.dist, it.where].map((t, i) => cell(textPara(t, { size: 20, after: 0 }), w[i])) })))));
    }
    if (m.roadLine) body.push(textPara(m.roadLine, { size: 20, bold: true, before: 80 }));   // הכביש הקרוב ביותר — מתחת לטבלת הפריטים של המבט הכללי
    if (im.region) imagePage("region", m.regionTitle || "מפת אזור (מרוחק)");
    // ----- דיווח לגורמים נוספים (שלב ב׳, features.parties): עמוד נלווה אחרי הטופס והתמונות ולפני דף הבדיקות; נכלל תמיד כשיש מודל (גם כש-includeChecks כבוי) -----
    if (m.parties) partiesBody(m.parties).forEach(x => body.push(x));
    // ----- דף בדיקות -----
    if (m.includeChecks && !m.checksNone) checksPages(body, m);   // checksNone (חריגים בלבד ואין חריגים): אין דף בדיקות
    body.push(textPara(m.footer || "", { size: 16, color: "555555", before: 120 }));

    return pack(body, imgs, m);
  }

  // דף הבדיקות: כותרות סעיף ממוספרות במונה רץ (רק סעיפים שמוצגים). משותף לבקשה (build) ולדוח הבדיקה החוזרת (buildRecheck); גוף הפונקציה הועבר מ-build כמות שהוא
  // strict (דוח הבדיקה החוזרת בלבד): בנאים בסדר האלמנטים של הסכמה; בלעדיו — הבנאים של שלב א׳, והפלט זהה לו בדיוק
  function checksPages(body, m, strict) {
    const mark = !strict && !!m.markChecks, mk = mark ? { shade: NOTE_FILL, color: NOTE_TEXT } : {};   // mark: דף הבדיקות שבבקשה (לא בדוח הבדיקה החוזרת) — כל הפסקאות בצבע ההערות
    const tp0 = strict ? textParaS : textPara, hp0 = strict ? htmlParaS : htmlPara, tb = (w, r) => tableXml(w, r, strict ? { strict: true } : undefined);
    const tp = mark ? (t, o) => tp0(t, Object.assign({}, o, mk)) : tp0, hp = mark ? (t, o) => hp0(t, Object.assign({}, o, mk)) : hp0;
    const hd = strict ? headingS : t => textPara(t, Object.assign({ bold: true, size: 26, before: 160, after: 80, keepNext: true }, mk, { color: mark ? NOTE_HEAD : undefined }));
    const cellO = o => mark ? Object.assign({ fill: NOTE_FILL }, o) : o, headFill = mark ? CHECKS_HEAD_FILL : "EEEEEE";
    let sec = 0;
    const secHeading = t => hd(++sec + ". " + t);
    if (mark) {   // כותרת ושורת הסבר בקופסה אחת (פסקאות סמוכות באותה מסגרת מתמזגות)
      body.push(textParaS(m.checksTitle || "דף בדיקות — לא חלק מהטופס הרשמי", { bold: true, size: 26, pageBreakBefore: true, after: 0, color: NOTE_HEAD, shade: NOTE_FILL, box: NOTE_BOX, keepNext: true }));
      body.push(textParaS(m.checksMark || CHECKS_MARK, { bold: true, size: 19, color: NOTE_TEXT, shade: NOTE_FILL, box: NOTE_BOX, after: 80 }));
    } else body.push(tp(m.checksTitle || "דף בדיקות — לא חלק מהטופס הרשמי", { bold: true, size: 26, pageBreakBefore: true, after: 80 }));
    if (!m.exceptionsOnly) { body.push(secHeading(m.pointHeading || "הנקודה"));
    String(m.checkPoint || "").split("\n").forEach(ln => body.push(tp(ln, { size: 20 }))); }   // נתיב: checkPoint בכמה שורות (סיכום / התחלה / סוף), פסקה לכל שורה; במעגל שורה אחת — כמו תמיד
    if (m.visitNote) body.push(hp(m.visitNote, { size: 20 }));
    const showTable = !m.exceptionsOnly || (m.checks || []).length > 0;   // חריגים בלבד ובלי שורות (רק הערת סיור) ← בלי טבלה ריקה
    if (showTable) body.push(secHeading(m.checksHead || "הבדיקות שבוצעו"));   // חריגים בלבד: ״חריגים שנמצאו״
    // עמודה ראשונה צרה "#" = מספר השורה; שאר העמודות: בדיקה / מקור / תוצאה
    const nw = 560, cw = [nw, CONTENT_W * 0.20 | 0, CONTENT_W * 0.16 | 0, CONTENT_W - nw - (CONTENT_W * 0.20 | 0) - (CONTENT_W * 0.16 | 0)];
    if (showTable) body.push(tb(cw, [{ header: true, cells: ["#", "בדיקה", "מקור", "תוצאה"].map((t, i) => cell(tp(t, { bold: true, size: 19, after: 0 }), cw[i], { fill: headFill })) }]
      .concat((m.checks || []).map((r, k) => ({ cells: [cell(tp(String(k + 1), { size: 19, after: 0 }), cw[0], cellO({ valign: "top" })), cell(tp(r[0], { size: 19, after: 0 }), cw[1], cellO({ valign: "top" })), cell(tp(r[1], { size: 17, after: 0 }), cw[2], cellO({ valign: "top" })), cell(hp(r[2], { size: 19, after: 0 }), cw[3], cellO({ valign: "top" }))] })))));
    if (m.checksCaveat) body.push(tp(m.checksCaveat, { size: 19, bold: true, before: 120 }));   // חריגים בלבד: שורת הסתייגות כללית אחת
    if (m.coverage) {
      body.push(secHeading("מצאי לפי קבוצות"));
      const gw = [CONTENT_W * 0.40 | 0, 1200, 1400, 1400, CONTENT_W - (CONTENT_W * 0.40 | 0) - 4000];
      body.push(tb(gw, [{ header: true, cells: ["קבוצה", "נמצאו", "בתוך הסגירה", "בטבעת הכתומה", "בקרבה"].map((t, i) => cell(tp(t, { bold: true, size: 19, after: 0 }), gw[i], { fill: headFill })) }]
        .concat(m.coverage.groups.map(g => ({ cells: [g.group, String(g.found), String(g.inside), String(g.ring), String(g.near)].map((t, i) => cell(tp(t, { size: 19, after: 0 }), gw[i], cellO())) })))));
      if (m.coverage.censusOnly && m.coverage.censusOnly.length) {
        // תת-סעיף של סעיף המצאי ("3.1"), לא סעיף חדש — כדי שמספור הסעיפים יישאר ברצף; הנוסח זהה לצד המסך (ui.js)
        body.push(tp(sec + ".1 פריטים נוספים שנמצאו בקרבה ואינם בטופס", { bold: true, size: 22, before: 100, after: 60, keepNext: true }));
        body.push(tp(m.coverage.censusOnly.map(i => i.title + " — " + i.dist).join("; ") + (m.coverage.censusMore ? "; ועוד " + m.coverage.censusMore + " פריטים" : "") + ".", { size: 19 }));
      }
    }
    if (m.dayNight && m.dayNight.length) {
      body.push(secHeading("יום ולילה בחלון הפעילות"));
      const dw = [CONTENT_W * 0.28 | 0, 1500, 1500, 1800, CONTENT_W - (CONTENT_W * 0.28 | 0) - 4800];
      body.push(tb(dw, [{ header: true, cells: (m.dayNightHead || []).map((t, i) => cell(tp(t, { bold: true, size: 19, after: 0 }), dw[i], { fill: headFill })) }]
        .concat(m.dayNight.map(r => ({ cells: r.map((t, i) => cell(tp(String(t), { size: 19, after: 0 }), dw[i], cellO())) })))));
    }
    // סעיף ההגשה לפי תצוגת המבקש (O.docxModel): סיכום קצר בנקודות ("סיכום והגשה") או הנוסח המלא ("הגשה")
    if (m.summary && m.summary.length) { body.push(secHeading(m.submissionHead || "סיכום והגשה")); m.summary.forEach(l => body.push(hp("• " + l, { size: 20 }))); }
    else if (m.submission) { body.push(secHeading(m.submissionHead || "הגשה")); body.push(hp(m.submission, { size: 20 })); }
    if (m.review) { body.push(secHeading("אישור סקירה אנושית")); body.push(tp(m.review, { size: 20 })); }
  }

  /* ---------- עמוד "דיווח לגורמים נוספים" (שלב ב׳) ---------- */
  // p = O.partiesPage(...) (= model.parties של O.docxModel): {head, sub, summary, rows:[{n, party:[שורות], type, contact:[שורות], status, note}], empty, note, footer}. רוחב העמודות (#, גורם, סוג, פרטי קשר, סטטוס, הערה) = רוחב התוכן
  const PARTY_COLS = ["#", "גורם", "סוג", "פרטי קשר", "סטטוס", "הערה"], PARTY_W = [460, 2300, 900, 2900, 1200, 2146];
  function partiesBody(p) {
    const out = [], w = PARTY_W, top = { valign: "top" }, cl = (lines, i) => cell(cellLines(lines, 19), w[i], top);
    out.push(textParaS(p.head, { bold: true, size: 26, pageBreakBefore: true, after: 40, keepNext: true }));
    out.push(textParaS(p.sub, { size: 16, color: "555555", after: 60, keepNext: true }));
    if (p.summary) out.push(textParaS(p.summary, { bold: true, size: 20, after: 80, keepNext: true }));
    const rows = Array.isArray(p.rows) ? p.rows : [];
    if (rows.length) {
      out.push(tableXml(w, [hdrRow(PARTY_COLS, w)].concat(rows.map(r => ({ cells: [cl([{ t: String(r.n) }], 0), cl(r.party, 1), cl([{ t: r.type }], 2), cl(r.contact, 3), cl([{ t: r.status }], 4), cl([{ t: r.note }], 5)] }))), { strict: true }));
    } else out.push(textParaS(p.empty, { size: 20 }));
    if (p.note) out.push(textParaS(p.note, { size: 18, color: "444444", before: 60 }));
    out.push(textParaS(p.footer, { size: 16, color: "555555", before: 120 }));
    return out;
  }

  /* ---------- דוח "בדיקה חוזרת" (Word נפרד, לא חלק מהבקשה שנשלחה) ---------- */
  // rc = O.recheckDocxModel(...).recheck: {banner:[{t,b,size}], title, identity:[[תווית, ערך]], heading, summary, checkedLine, notes:[], sourcesTitle, sourcesHead:[3], sources:[[מקור, בהגשה, כעת, שונה]],
  //   sections:[{title, head:[4], rows:[{status, sev (טקסט חומרה), high, id, title, lines:[], dist}], more}], limitation}. כל הטקסט רגיל (esc ב-runsOf); בלי תמונות ובלי טופס
  function recheckBody(rc) {
    const out = [], B = rc.banner || [], bw = [2700, CONTENT_W - 2700];
    B.forEach((l, i) => out.push(textParaS(l.t, { bold: !!l.b, size: l.size || 22, color: "4A3500", shade: "FFF3CD", box: "E0A800", after: i === B.length - 1 ? 120 : 0 })));
    out.push(textParaS(rc.title, { bold: true, size: 30, before: 120, after: 80, keepNext: true }));
    if ((rc.identity || []).length) out.push(tableXml(bw, rc.identity.map(r => ({ cells: [cell(textParaS(r[0], { bold: true, size: 19, after: 0 }), bw[0], { fill: "EFEFEF" }), cell(textParaS(r[1], { size: 19, after: 0 }), bw[1])] })), { strict: true }));
    out.push(headingS(rc.heading));
    if (rc.summary) out.push(textParaS(rc.summary, { bold: true, size: 22, after: 60 }));
    if (rc.checkedLine) out.push(textParaS(rc.checkedLine, { size: 19 }));
    (rc.notes || []).forEach(n => out.push(textParaS(n, { size: 18, color: "444444" })));
    if ((rc.sources || []).length) {
      const sw = [3000, 3453, CONTENT_W - 6453];
      out.push(headingS(rc.sourcesTitle, { size: 22 }));
      out.push(tableXml(sw, [hdrRow(rc.sourcesHead || [], sw)].concat(rc.sources.map(r => ({ cells: [0, 1, 2].map(i => cell(textParaS(r[i], { size: 19, bold: i === 2 && !!r[3], after: 0 }), sw[i], { valign: "top" })) }))), { strict: true }));
    }
    (rc.sections || []).forEach(sc => {
      const xw = [1500, 2900, 4006, CONTENT_W - 8406];
      out.push(headingS(sc.title, { size: 22, before: 200 }));
      out.push(tableXml(xw, [hdrRow(sc.head || [], xw)].concat((sc.rows || []).map(r => ({ cells: [
        cell(cellLines([{ t: r.status, b: !!r.high, c: r.high ? "B00020" : "" }].concat(r.sev ? [{ t: r.sev, b: true, c: "B00020" }] : []), 18), xw[0], { valign: "top" }),
        cell(cellLines([{ t: (r.id ? r.id + " " : "") + (r.title || ""), b: !!r.id }], 18), xw[1], { valign: "top" }),
        cell(cellLines((r.lines || []).map(t => ({ t })), 18), xw[2], { valign: "top" }),
        cell(cellLines([{ t: r.dist }], 18), xw[3], { valign: "top" })] }))), { strict: true }));
      if (sc.more) out.push(textParaS(sc.more, { size: 18, color: "444444", before: 40 }));
    });
    if (rc.limitation) out.push(textParaS(rc.limitation, { size: 18, color: "444444", before: 120 }));
    return out;
  }
  // m = O.recheckDocxModel: {recheck, includeChecks + שדות דף הבדיקות כמו ב-build (checkPoint, visitNote, checks, coverage, dayNight…), checksTitle, docTitle, creator, footer}. מחזיר ZIP (bytes) כמו build
  async function buildRecheck(m) {
    if (!m || !m.recheck) throw new Error("buildRecheck: חסר m.recheck");
    const body = recheckBody(m.recheck);
    if (m.includeChecks) checksPages(body, m, true);
    body.push(textParaS(m.footer || "", { size: 16, color: "555555", before: 120 }));
    return pack(body, [], m);
  }

  /* ---------- נוהל סיכונים לפי SORA 2.5 (Word נפרד) ---------- */
  // d = ReqSora.docModel(...): {title, subtitle, blocks:[{t:"h",text} | {t:"p",text,size,bold,color,keep} | {t:"list",items} | {t:"kv",rows:[[תווית,ערך]]} | {t:"table",head,rows,w}]}. טקסט רגיל בלבד (esc ב-runsOf); בלי תמונות
  // כל מחרוזת שנכנסת למסמך (שמות כלי טיס, שם אתר, מטרה… — קלט משתמש) נשטפת: ללא תווי שליטה (כולל U+000B), ללא תווי כיווניות מפורשים (LRE/RLE/PDF/LRO/RLO ו-LRI/RLI/FSI/PDI — שמבלבלים את סדר הקריאה), ללא סימוני כיוון סמויים ותווי פורמט בלתי נראים, ומקוצרת — הגבלה על עבודת הפיענוח
  // CRLF / CR / NEL / LS / PS הופכים ל-\n (שורה חדשה אחת), כדי שתא עם \r\n לא ישאיר \r גולמי ב-XML ולא יוצג כשורה כפולה
  // תווי הפורמט שנמחקים — ואין להם שימוש לגיטימי במסמך הזה: U+200E/U+200F/U+061C (סימוני כיוון סמויים: LRM/RLM/ALM — docx.js מוסיף RLM משלו בשלב ה-XML, אחרי הניקוי, ולכן סימון שהגיע בקלט רק יכול לשבש את סדר הקריאה), U+200B (רווח ברוחב אפס),
  // U+2060–U+2064 (מחבר מילים ואופרטורים סמויים), U+FEFF (BOM), U+FFF9–U+FFFB (עוגני הערה בין-שורתית — מוצגים כסימן נראה) ותווי ה-Tag (U+E0000–U+E007F; טקסט סמוי שאינו נראה לעין).
  // במכוון לא נמחקים U+200C (ZWNJ) ו-U+200D (ZWJ): הם דרושים לצורת האותיות בערבית ובפרסית (ושרשראות אימוג׳י), ושמות מ-OpenStreetMap עשויים להכיל אותם; הם אינם משנים את סדר הקריאה
  const SORA_MAX = 3000;
  const sClean = v => String(v == null ? "" : v).replace(/\r\n?|[\u0085\u2028\u2029]/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069\u200B\u200E\u200F\u061C\u2060-\u2064\uFEFF\uFFF9-\uFFFB]|[\u{E0000}-\u{E007F}]/gu, "").slice(0, SORA_MAX);
  const SORA_SIZE_MIN = 8, SORA_SIZE_MAX = 96;   // גודל גופן בחצאי נקודות (4–48 נק׳)
  const bad = what => { throw new Error("buildSora: מודל המסמך אינו תקין — " + what); };
  const needArr = (v, what) => (Array.isArray(v) ? v : bad(what));
  // תכונות עיצוב נכנסות כמאפייני XML: רק ערכים שעברו אימות (6 ספרות הקס; מספר שלם בטווח) — אחרת המודל נדחה (נכשל סגור), לא נכתב ל-XML כמות שהוא
  const checkSize = v => (v == null ? 20 : Number.isInteger(v) && v >= SORA_SIZE_MIN && v <= SORA_SIZE_MAX ? v : bad("גודל גופן אינו מספר שלם בין " + SORA_SIZE_MIN + " ל-" + SORA_SIZE_MAX));
  const checkColor = v => (v == null || v === "" ? undefined : typeof v === "string" && HEX6.test(v) ? v.toUpperCase() : bad("צבע אינו 6 ספרות הקס"));
  /* ---------- נוהל הסיכונים — עיצוב שני (d.design === 2) ----------
     למה: בעיצוב הקודם כל סעיף היה כותרת אחת ארוכה "7. עברית — English (X) — Step #7" בפסקה אחת, וטבלאות עם תאים של מאות מילים; המספרים, הסוגריים והמונחים באנגלית התהפכו וקשה היה לקרוא.
     כאן: (א) כותרת סעיף = פס צבעוני בן שלושה תאים — מספר, שם, שלב — כך שהמספר לא נתפס בין ריצות בכיוונים שונים; (ב) כל אסימון לטיני/מספרי הוא ריצה אחת עם כיוון מפורש (ltrRuns — אותה שיטה כמו בשדה 8 ובתאי הטופס); (ג) שורה אחת לעובדה — שורה שנפתחת ב"• " היא נקודה עם כניסה תלויה;
     (ד) עמודת תוויות מוצללת, כותרות טבלה כחולות, תיבת סיכום בראש המסמך, ומספור עמודים בתחתית. מודל בלי design === 2 (טופס התיאום של parties.js) נבנה בעיצוב הקודם, בייט-בבייט */
  const SC = { dark: "1F3864", mid: "2F5597", light: "E8EEF7", label: "F3F6FA", line: "BFC8D6", gray: "595959", white: "FFFFFF" };
  function ltrRuns(text, o) {
    o = o || {};
    const sz = o.size || 20, rpr = rtl => "<w:rPr>" + FONT + (o.bold ? "<w:b/><w:bCs/>" : "") + (o.color ? '<w:color w:val="' + o.color + '"/>' : "") + '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/>' + (rtl ? "<w:rtl/>" : "") + "</w:rPr>";
    return ltrSplit(text).map(p => {
      if (!p.s) return "";
      const mark = p.ltr && !PLAIN_NUM.test(p.s), lead = mark && /^[A-Za-z]/.test(p.s);   // כמו robustParas: אסימון שנפתח באות לטינית — RLM אחריו; אסימון אחר עם סימנים — LRE…PDF+RLM; מספר נקי — כמות שהוא
      return "<w:r>" + rpr(!p.ltr) + '<w:t xml:space="preserve">' + esc(lead ? p.s + RLM : mark ? LRE + p.s + PDF + RLM : p.s) + "</w:t></w:r>";
    }).join("");
  }
  // CT_PPr: keepNext, pBdr, bidi, spacing, ind, jc. הכניסה התלויה: w:left הוא צד ההתחלה (בפסקה מימין לשמאל — הימני)
  const p2 = (inner, o) => {
    o = o || {};
    return "<w:p><w:pPr>" + (o.keepNext ? "<w:keepNext/>" : "") + (o.border ? '<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="6" w:color="' + o.border + '"/></w:pBdr>' : "") + "<w:bidi/>" +
      '<w:spacing w:before="' + (o.before || 0) + '" w:after="' + (o.after == null ? 80 : o.after) + '" w:line="' + (o.line || 276) + '" w:lineRule="auto"/>' +
      (o.hang ? '<w:ind w:left="' + o.hang + '" w:hanging="' + (o.hangBy || 230) + '"/>' : "") + (o.center ? '<w:jc w:val="center"/>' : "") + "</w:pPr>" + inner + "</w:p>";
  };
  const t2 = (text, o) => p2(ltrRuns(text, o), o);
  const BUL = /^•\s+/;
  // שורות תא: שורה שנפתחת ב"• " — נקודה; שאר השורות — פסקאות רגילות
  // mute: השורה הראשונה רגילה והשורות שאחריה קטנות ואפורות (תיאור באנגלית מתחת לעברית)
  const cellParas = (ls, o, mute) => {
    const a = ls.length ? ls : [""];
    return a.map((l, i) => { const b = BUL.test(l), last = i === a.length - 1; return t2(b ? "•  " + l.replace(BUL, "") : l, Object.assign({}, o, { line: 264, after: last ? 0 : b ? 30 : 50 }, mute && i > 0 ? { size: 16, color: SC.gray } : {}, b ? { hang: 260, hangBy: 200 } : {})); }).join("");
  };
  const tc2 = (inner, w, o) => '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + ((o || {}).fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + o.fill + '"/>' : "") + '<w:vAlign w:val="' + ((o || {}).valign || "top") + '"/></w:tcPr>' + inner + "</w:tc>";
  const tbl2 = (ws, rows, o) => {
    const bd = (o || {}).plain ? "" : "<w:tblBorders>" + ["top", "left", "bottom", "right", "insideH", "insideV"].map(s => "<w:" + s + ' w:val="single" w:sz="4" w:space="0" w:color="' + SC.line + '"/>').join("") + "</w:tblBorders>", pv = (o || {}).padV || 55;
    return "<w:tbl><w:tblPr><w:bidiVisual/>" + '<w:tblW w:w="' + ws.reduce((a, c) => a + c, 0) + '" w:type="dxa"/>' + bd + '<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="' + pv + '" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="' + pv + '" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
      "<w:tblGrid>" + ws.map(x => '<w:gridCol w:w="' + x + '"/>').join("") + "</w:tblGrid>" +
      rows.map(r => "<w:tr><w:trPr>" + (r.split ? "" : "<w:cantSplit/>") + (r.header ? "<w:tblHeader/>" : "") + "</w:trPr>" + r.cells.join("") + "</w:tr>").join("") + "</w:tbl>";
  };
  const gap2 = n => p2("", { size: 8, after: n == null ? 60 : n, line: 200 });
  // כותרת סעיף: פס בן שלושה תאים — מספר (כחול כהה), שם (+ שורת משנה), שלב. בלי מספר/שלב — התאים החסרים נשמטים
  function headBand2(b, W) {
    const num = b.num == null ? "" : sClean(b.num).replace(/\n/g, " "), title = sClean(b.title != null ? b.title : b.text).replace(/\n/g, " "), tag = sClean(b.tag).replace(/\n/g, " "), sub = sClean(b.sub).replace(/\n/g, " ");
    const wn = num ? 620 : 0, wt = tag ? 1700 : 0, wm = W - wn - wt, cells = [], ws = [];
    if (num) { cells.push(tc2(t2(num, { size: 28, bold: true, color: SC.white, center: true, after: 0, keepNext: true }), wn, { fill: SC.dark, valign: "center" })); ws.push(wn); }
    cells.push(tc2(t2(title, { size: 26, bold: true, color: SC.dark, after: sub ? 20 : 0, keepNext: true }) + (sub ? t2(sub, { size: 17, color: SC.gray, after: 0, keepNext: true }) : ""), wm, { fill: SC.light, valign: "center" })); ws.push(wm);
    if (tag) { cells.push(tc2(t2(tag, { size: 18, color: SC.gray, after: 0, keepNext: true }), wt, { fill: SC.light, valign: "center" })); ws.push(wt); }
    return gap2(100) + tbl2(ws, [{ cells }], { plain: true, padV: 90 }) + gap2(40);
  }
  function soraBody2(d) {
    const out = [], W = CONTENT_W, scale = ws => { const t = ws.reduce((a, c) => a + c, 0); const r = ws.map(x => Math.floor(x * W / t)); r[r.length - 1] += W - r.reduce((a, c) => a + c, 0); return r; };
    const lines = v => sClean(v).split("\n");
    const one = v => sClean(v).replace(/\s*\n+\s*/g, " ");
    const okWidths = (w, n) => Array.isArray(w) && w.length === n && w.every(x => typeof x === "number" && isFinite(x) && x > 0);
    const long = rows => rows.some(r => r.some(c => String(c == null ? "" : c).length > 700));   // שורה ארוכה מאוד רשאית להישבר בין עמודים; שאר השורות — לא
    out.push(t2(one(d.title), { bold: true, size: 38, color: SC.dark, after: 40, border: SC.mid }));
    if (d.subtitle) out.push(t2(one(d.subtitle), { size: 21, color: SC.gray, after: 140 }));
    needArr(d.blocks, "blocks חסר").forEach(b => {
      if (!b || typeof b !== "object") bad("בלוק אינו אובייקט");
      if (b.t === "h") out.push(headBand2(b, W));
      else if (b.t === "sub") out.push(t2(one(b.text), { size: 21, bold: true, color: SC.dark, before: 60, after: 50, keepNext: true }));
      else if (b.t === "p") out.push(t2(one(b.text), { size: checkSize(b.size), bold: !!b.bold, color: checkColor(b.color), after: 90, keepNext: !!b.keep }));
      else if (b.t === "list") { needArr(b.items, "items חסר").forEach(x => out.push(t2("•  " + one(x), { size: 20, after: 50, hang: 300, hangBy: 230 }))); out.push(gap2(60)); }
      else if (b.t === "summary") {
        const its = needArr(b.items, "items חסר").map(r => { if (!Array.isArray(r) || r.length !== 2) bad("פריט סיכום אינו זוג"); return [one(r[0]), one(r[1])]; });
        if (its.length) {
          const cw = scale(its.map(() => 1));
          out.push(tbl2(cw, [{ cells: its.map((r, i) => tc2(t2(r[0], { size: 17, color: SC.gray, center: true, after: 0 }), cw[i], { fill: SC.label, valign: "center" })) }, { cells: its.map((r, i) => tc2(t2(r[1], { size: 26, bold: true, color: SC.dark, center: true, after: 0 }), cw[i], { valign: "center" })) }], { padV: 70 }));
          out.push(gap2(80));
        }
      } else if (b.t === "kv") {
        const cw = scale([2700, 7200]), rr = needArr(b.rows, "rows חסר").map(r => { needArr(r, "שורת kv אינה מערך"); return r; });
        if (rr.length) {
          out.push(tbl2(cw, rr.map(r => ({ split: long([r]), cells: [tc2(cellParas(lines(r[0]), { size: 19, bold: true, color: SC.dark }), cw[0], { fill: SC.label }), tc2(cellParas(lines(r[1]), { size: 19 }), cw[1], {})] }))));
          out.push(gap2(80));
        }
      } else if (b.t === "table") {
        const head = needArr(b.head, "head חסר");
        if (!head.length) bad("טבלה בלי כותרות");
        const cw = scale(okWidths(b.w, head.length) ? b.w : head.map(() => 1)), rr = needArr(b.rows, "rows חסר");
        const body = rr.map(r => { if (!Array.isArray(r) || r.length !== head.length) bad("שורת טבלה שמספר תאיה שונה ממספר הכותרות"); return { split: long([r]), cells: r.map((v, i) => tc2(cellParas(lines(v), Object.assign({ size: 18 }, b.lead && i === 0 ? { bold: true, color: SC.dark } : {}), Array.isArray(b.mute) && b.mute.indexOf(i) >= 0), cw[i], b.lead && i === 0 ? { fill: SC.label } : {})) }; });
        out.push(tbl2(cw, [{ header: true, cells: head.map((h, i) => tc2(t2(one(h), { size: 19, bold: true, color: SC.white, after: 0 }), cw[i], { fill: SC.mid, valign: "center" })) }].concat(body)));
        out.push(gap2(80));
      } else bad("סוג בלוק לא מוכר: " + clipT(b.t));
    });
    return out;
  }
  function soraBody(d) {
    if (d && d.design === 2) return soraBody2(d);
    const out = [], W = CONTENT_W, scale = ws => { const t = ws.reduce((a, c) => a + c, 0); const r = ws.map(x => Math.floor(x * W / t)); r[r.length - 1] += W - r.reduce((a, c) => a + c, 0); return r; };
    const PULL = { pullOpen: true }, T = (text, o) => textParaS(text, Object.assign({}, o, PULL)), HD = text => headingS(text, PULL);
    const lines = (v, o) => sClean(v).split("\n").map(t => Object.assign({ t }, o || {}));
    const one = v => sClean(v).replace(/\s*\n+\s*/g, " ");   // פסקה/כותרת/כיתוב: שורה אחת (שורה חדשה גולמית בתוך w:t אינה מוצגת כשבירת שורה); תאי טבלה ו-kv מתפצלים לפסקאות
    const okWidths = (w, n) => Array.isArray(w) && w.length === n && w.every(x => typeof x === "number" && isFinite(x) && x > 0);   // רוחבי עמודות הם רמז עיצוב: לא תקין ← רוחב שווה לכל העמודות
    out.push(T(one(d.title), { bold: true, size: 32, after: 40 }));
    if (d.subtitle) out.push(T(one(d.subtitle), { size: 22, color: "444444", after: 100 }));
    needArr(d.blocks, "blocks חסר").forEach(b => {
      if (!b || typeof b !== "object") bad("בלוק אינו אובייקט");
      // אין עיצוב של "הערות מערכת למחיקה": קובץ נוהל הסיכונים הוא גרסה אחת נקייה, בלי קטע הערות ובלי שורת תזכורת (מה שהמבקש צריך לבדוק מוצג בכרטיס שעל המסך). שדה note שמגיע במודל נתעלם ממנו — הבלוק נכתב כרגיל
      if (b.t === "h") out.push(HD(one(b.text)));
      else if (b.t === "p") out.push(T(one(b.text), { size: checkSize(b.size), bold: !!b.bold, color: checkColor(b.color), after: 80, keepNext: !!b.keep }));
      else if (b.t === "list") needArr(b.items, "items חסר").forEach(x => out.push(T("• " + one(x), { size: 20, after: 40 })));
      else if (b.t === "kv") {
        const cw = scale([3000, 6300]), rows = needArr(b.rows, "rows חסר").map(r => { needArr(r, "שורת kv אינה מערך"); return { cells: [cell(cellLines(lines(r[0], { b: true }), 19, true), cw[0], { valign: "top", fill: "F2F2F2" }), cell(cellLines(lines(r[1]), 19, true), cw[1], { valign: "top" })] }; });
        if (rows.length) { out.push(tableXml(cw, rows, { strict: true })); out.push(T("", { size: 8, after: 40 })); }   // טבלה בלי שורות אינה תקינה ב-Word — לא נכתבת
      } else if (b.t === "table") {
        const head = needArr(b.head, "head חסר");
        if (!head.length) bad("טבלה בלי כותרות");
        const cw = scale(okWidths(b.w, head.length) ? b.w : head.map(() => 1));
        out.push(tableXml(cw, [hdrRow(head.map(one), cw, true)].concat(needArr(b.rows, "rows חסר").map(r => { if (!Array.isArray(r) || r.length !== head.length) bad("שורת טבלה שמספר תאיה שונה ממספר הכותרות"); return { cells: r.map((v, i) => cell(cellLines(lines(v), 18, true), cw[i], { valign: "top" })) }; })), { strict: true }));
        out.push(T("", { size: 8, after: 40 }));
      } else bad("סוג בלוק לא מוכר: " + clipT(b.t));
    });
    return out;
  }
  const clipT = v => String(v).replace(/[^\w.-]/g, "?").slice(0, 20);
  async function buildSora(d, m) {
    if (!d || !Array.isArray(d.blocks)) throw new Error("buildSora: חסר מודל מסמך");
    m = m || {};
    return pack(soraBody(d), [], { docTitle: sClean(d.title), creator: sClean(m.creator), pageNumbers: d.design === 2 });
  }

  // אורז גוף מסמך (מערך XML של פסקאות/טבלאות) + תמונות לקובץ docx
  async function pack(body, imgs, m) {
    m = m || {};
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
    const sect = '<w:sectPr>' + (m.pageNumbers === true ? '<w:footerReference w:type="default" r:id="rIdFtr"/>' : "") + '<w:pgSz w:w="' + PAGE_W + '" w:h="' + PAGE_H + '"/><w:pgMar w:top="' + MARGIN + '" w:right="' + MARGIN + '" w:bottom="' + MARGIN + '" w:left="' + MARGIN + '" w:header="500" w:footer="500" w:gutter="0"/><w:bidi/></w:sectPr>';
    const documentXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ' + NS + "><w:body>" + body.join("") + sect + "</w:body></w:document>";

    const zip = new JSZip();
    zip.file("[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' + (m.pageNumbers === true ? '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' : "") + '</Types>');
    zip.file("_rels/.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
    zip.file("docProps/core.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + esc(m.docTitle || m.title) + '</dc:title><dc:creator>' + esc(m.creator || "") + '</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">' + new Date().toISOString().replace(/\.\d+Z$/, "Z") + "</dcterms:created></cp:coreProperties>");
    zip.file("word/_rels/document.xml.rels", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      imgs.map(i => '<Relationship Id="' + i.rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + i.name + '"/>').join("") + (m.pageNumbers === true ? '<Relationship Id="rIdFtr" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' : "") + "</Relationships>");
    zip.file("word/styles.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr>' + FONT + '<w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="he-IL"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:bidi/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>');
    if (m.pageNumbers === true) {   // תחתית: "עמוד X מתוך Y" (שדות PAGE ו-NUMPAGES), בפסקה מימין לשמאל, עם קו עליון דק
      const fr = (t, rtl) => "<w:r><w:rPr>" + FONT + '<w:color w:val="595959"/><w:sz w:val="17"/><w:szCs w:val="17"/>' + (rtl ? "<w:rtl/>" : "") + "</w:rPr><w:t xml:space=\"preserve\">" + t + "</w:t></w:r>";
      const fld = ins => '<w:fldSimple w:instr="' + ins + '">' + fr("1", false) + "</w:fldSimple>";
      zip.file("word/footer1.xml", '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="4" w:space="6" w:color="BFC8D6"/></w:pBdr><w:bidi/><w:jc w:val="center"/></w:pPr>' + fr("עמוד ", true) + fld("PAGE") + fr(" מתוך ", true) + fld("NUMPAGES") + "</w:p></w:ftr>");
    }
    zip.file("word/document.xml", documentXml);
    imgs.forEach(i => zip.file("word/media/" + i.name, i.bytes));
    return zip.generateAsync({ type: "uint8array", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  }

  return { build, buildRecheck, buildSora, pack, runsOf, htmlRuns, sClean, ltrSplit, robustParas, helpers: { para, textPara, htmlPara, heading, cell, tableXml, CONTENT_W, paraS, textParaS, partiesBody, recheckBody } };
});
