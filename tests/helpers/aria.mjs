// ניתוח פלט ariaSnapshot() של Playwright לשמות תיבות סימון — עובד עם כל הגרסאות שרצות בפועל:
//   1.49.1 (נעוץ ב-tests.yml): שורת תיבה נושאת סיומת ערך — `- checkbox "שם": "on"`, ושם עם נקודתיים מצוטט כולו בגרש בודד: `- 'checkbox "סעיף 7(ה): …"': "on"`.
//   1.63 (מקומי): בלי הסיומת — `- checkbox "שם"` / `- 'checkbox "סעיף 7(ה): …"'`.
//   בשתיהן: מצב מסומן/מושבת בא בסוגריים מרובעים בתוך השם המצוטט (`checkbox "שם" [checked]`), גרש בתוך שם מצוטט-בגרש מוכפל (''), ומירכאות/לוכסן בשם מוברחים (\" ו-\\).
// לא מנתחים YAML מלא: מפתח מצוטט-בגרש נקרא עד הגרש הסוגר (כשהוא אינו כפול), ומפתח רגיל — עד ה-״: ״ הראשון (ב-YAML מפתח רגיל אינו יכול להכיל אותו).
export function ariaKey(line) {
  const m = /^\s*- (.*)$/.exec(line);
  if (!m) return null;
  const rest = m[1];
  if (rest[0] === "'") {
    let k = "";
    for (let i = 1; i < rest.length; i++) {
      if (rest[i] === "'") { if (rest[i + 1] === "'") { k += "'"; i++; continue; } return k; }
      k += rest[i];
    }
    return null;   // גרש סוגר חסר
  }
  const j = rest.indexOf(": ");
  return (j < 0 ? rest : rest.slice(0, j)).replace(/:$/, "");
}

export function ariaCheckboxNames(snapshot) {
  const out = [];
  for (const line of String(snapshot).split("\n")) {
    const key = ariaKey(line);
    const c = key && /^checkbox "((?:[^"\\]|\\.)*)"(?: \[[^\]]*\])*$/.exec(key);
    if (c) out.push(c[1].replace(/\\(.)/g, "$1"));
  }
  return out;
}
