// הגדרות לבדיקות: עותק מקומי של members-k38p/requests/config.json שבו כל דגלי התכונות (features.*) דלוקים.
// למה: הדגלים הם מנופי החזרה של בעל האתר (features.backup / sora / advisories = false מחזיר את ההתנהגות הישנה), ובדיקת היחידה של תכונה חייבת לרוץ על התכונה עצמה —
// אחרת משיכת מנוף ב-config.json הייתה מפילה מאות בדיקות (245 עם שלושת הדגלים כבויים) וכל בקשת מיזוג הייתה אדומה. כל בדיקה שצריכה את הגדרות הדף קוראת אותן דרך readConfig / forceFlagsOn,
// והערכים שנשלחו בפועל נבדקים במקום אחד בלבד (wiring.test.mjs: ״config.json — דגלי התכונות קיימים ובוליאניים״) — בלי לדרוש שיהיו true.
// כבוי-מכוון נבדק בנפרד, בבדיקות שמעבירות cfg עם features.X = false במפורש (ולא דרך הקובץ שבדיסק).
import fs from "node:fs";

export const FEATURE_FLAGS = ["myreq", "parties", "recheck", "sora", "backup", "advisories", "notice"];

export function forceFlagsOn(cfg) {
  const c = JSON.parse(JSON.stringify(cfg));
  c.features = Object.assign({}, c.features);
  for (const k of FEATURE_FLAGS) c.features[k] = true;
  return c;
}

export const readConfig = file => forceFlagsOn(JSON.parse(fs.readFileSync(file, "utf8")));
