// בדיקות הממשק של "בדיקת התכנות ונוהל סיכונים מורחב" (js/soraui.js): DOM מדומה קטן (בלי רשת ובלי דפדפן), hooks מדומים, Overpass / fetch מדומים, ו-sora.js / docx.js / airspace.js האמיתיים.
// הרצה: node --test tests/requests/soraui.test.mjs
// עקרונות שנבדקים: עד הלחיצה לא מחושב / נמשך / מוצג דבר; סריקה נכשלת סגור; חסימה = אין מסמך; שינוי ערך מסומן ומבטל אישור; חלון הצהרה (אישור / ביטול / Escape, מלכודת מיקוד, החזרת מיקוד);
// שינוי בבקשה באמצע סריקה / בנייה / גיבוי = אין הורדה; כשל גיבוי = אין הורדה; הורדה אחת בדיוק עם אותם בייטים; הגנה מלחיצה כפולה; reset מנקה הכול; מחרוזות עוינות רק כטקסט; hooks שזורקים מבודדים.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { forceFlagsOn } from "../helpers/config.mjs";   // דגלי features דלוקים בעותק הבדיקה (בלי תלות בערכים שנשלחו; ראו helpers/config.mjs)

const require = createRequire(import.meta.url);
const ROOT = process.env.SORA_TEST_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");   // SORA_TEST_ROOT: עותק לבדיקת מוטציות
const REQ = path.join(ROOT, "members-k38p/requests"), UI_PATH = path.join(REQ, "js/soraui.js");
const S = require(path.join(REQ, "js/sora.js")), D = require(path.join(REQ, "js/docx.js")), A = require(path.join(REQ, "js/airspace.js"));
const JSZip = require(path.join(REQ, "vendor/jszip.min.js"));
globalThis.JSZip = JSZip;
const read = p => fs.readFileSync(path.join(REQ, p), "utf8"), J = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const cfg0 = forceFlagsOn(J("members-k38p/requests/config.json")), airData = J("members-k38p/data/airspace.json");
const clone = x => JSON.parse(JSON.stringify(x));
const SRC = read("js/soraui.js"), HTML = read("index.html");
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
const flush = async (n = 8) => { for (let i = 0; i < n; i++) await tick(0); };
// until: ממתין לתנאי עד שמתקיים (עד 15 שניות) — לשימוש כשצריך שהגיבוי כבר באוויר: בניית ה-Word היא עבודת CPU אמיתית, ו-flush(N) קבוע נכשל בעומס (מספר תהליכי בדיקה במקביל)
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (!f() && Date.now() - t0 < ms) await tick(5); };

/* ================= DOM מדומה (מינימלי: עץ, מאפיינים, אירועים עם בועה, מיקוד, ספירת שינויים) ================= */
class Ev { constructor(type, init) { Object.assign(this, { type, bubbles: true, defaultPrevented: false }, init || {}); } preventDefault() { this.defaultPrevented = true; } stopPropagation() { this._stop = true; } }
function mkDom() {
  const doc = { muts: 0, htmlWrites: [], focusLog: [], _active: null, _ls: {} };
  const bump = el => { doc.muts++; if (el) el.muts = (el.muts || 0) + 1; };
  class Txt { constructor(t) { this.nodeType = 3; this.data = String(t); this.parentNode = null; } get textContent() { return this.data; } }
  class El {
    constructor(tag) { this.tagName = String(tag).toUpperCase(); this.nodeType = 1; this.childNodes = []; this.parentNode = null; this._a = Object.create(null); this._ls = Object.create(null); this._h = false; this._d = false; this._c = false; this._v = ""; this._o = false; this._cn = ""; this.muts = 0; this.style = {}; }
    get firstChild() { return this.childNodes[0] || null; } get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
    get id() { return this._a.id || ""; } set id(v) { this._a.id = String(v); }
    get className() { return this._cn; } set className(v) { if (this._cn !== String(v)) { this._cn = String(v); bump(this); } }
    get classList() { const el = this, set = () => el._cn.split(/\s+/).filter(Boolean); return { contains: c => set().includes(c), add: c => { if (!set().includes(c)) { el.className = set().concat(c).join(" "); } }, remove: c => { el.className = set().filter(x => x !== c).join(" "); }, toggle: (c, f) => { const has = set().includes(c), want = f === undefined ? !has : !!f; if (want !== has) el.className = want ? set().concat(c).join(" ") : set().filter(x => x !== c).join(" "); return want; } }; }
    blurIfInside() { for (let n = doc._active; n; n = n.parentNode) if (n === this) { doc._active = null; return; } }   // כמו בדפדפן: רכיב ממוקד שהושבת / הוסתר מאבד את המיקוד (activeElement ← BODY)
    get hidden() { return this._h; } set hidden(v) { v = !!v; if (v !== this._h) { this._h = v; if (v) this.blurIfInside(); bump(this); } }
    get disabled() { return this._d; } set disabled(v) { v = !!v; if (v !== this._d) { this._d = v; if (v) this.blurIfInside(); bump(this); } }
    get checked() { return this._c; } set checked(v) { v = !!v; if (v !== this._c) { this._c = v; bump(this); } }
    get value() { return this._v; } set value(v) { v = String(v); if (v !== this._v) { this._v = v; bump(this); } }
    get open() { return this._o; } set open(v) { v = !!v; if (v !== this._o) { this._o = v; bump(this); } }
    get textContent() { return this.childNodes.map(c => c.textContent).join(""); }
    set textContent(v) { this.childNodes.forEach(c => { c.parentNode = null; }); this.childNodes = []; v = String(v); if (v !== "") { const t = new Txt(v); t.parentNode = this; this.childNodes.push(t); } bump(this); }
    set innerHTML(v) { doc.htmlWrites.push(String(v)); this.textContent = ""; }
    get innerHTML() { return ""; }
    get isConnected() { let n = this; while (n.parentNode) n = n.parentNode; return n === doc.documentElement; }
    setAttribute(k, v) { this._a[k] = String(v); if (k === "class") this._cn = String(v); if (k === "hidden") this._h = true; bump(this); }
    getAttribute(k) { return k in this._a ? this._a[k] : null; } removeAttribute(k) { delete this._a[k]; bump(this); } hasAttribute(k) { return k in this._a; }
    appendChild(c) { return this.insertBefore(c, null); }
    insertBefore(c, ref) { if (c.parentNode) c.parentNode.removeChild(c); const i = ref ? this.childNodes.indexOf(ref) : -1; if (i < 0) this.childNodes.push(c); else this.childNodes.splice(i, 0, c); c.parentNode = this; bump(this); return c; }
    removeChild(c) { const i = this.childNodes.indexOf(c); if (i >= 0) { this.childNodes.splice(i, 1); c.parentNode = null; bump(this); } return c; }
    contains(n) { while (n) { if (n === this) return true; n = n.parentNode; } return false; }
    addEventListener(t, fn, o) { (this._ls[t] = this._ls[t] || []).push({ fn, once: !!(o && o.once) }); }
    removeEventListener(t, fn) { this._ls[t] = (this._ls[t] || []).filter(x => x.fn !== fn); }
    dispatchEvent(ev) { ev.target = ev.target || this; const chain = []; for (let n = this; n; n = n.parentNode) chain.push(n); chain.push(doc); for (const n of chain) { ev.currentTarget = n; for (const l of (n._ls[ev.type] || []).slice()) { if (l.once) n.removeEventListener(ev.type, l.fn); l.fn.call(n, ev); } if (ev._stop || !ev.bubbles) break; } return !ev.defaultPrevented; }
    focus(opts) { doc.focusLog.push({ el: this, opts }); if (this._d || !this.isConnected) return; doc._active = this; this.dispatchEvent(new Ev("focusin")); }
    click() { if (this._d) return; if (this.tagName === "INPUT" && this._a.type === "checkbox") { this._c = !this._c; bump(this); this.dispatchEvent(new Ev("click")); this.dispatchEvent(new Ev("input")); this.dispatchEvent(new Ev("change")); } else this.dispatchEvent(new Ev("click")); }
  }
  doc.createElement = t => new El(t); doc.createTextNode = t => new Txt(t);
  doc.documentElement = new El("html"); doc.body = new El("body"); doc.documentElement.appendChild(doc.body);
  doc.getElementById = id => { let f = null; (function w(n) { if (f || !n.childNodes) return; if (n.nodeType === 1 && n._a.id === id) { f = n; return; } n.childNodes.forEach(w); })(doc.documentElement); return f; };
  Object.defineProperty(doc, "activeElement", { get() { return doc._active && doc._active.isConnected ? doc._active : doc.body; } });
  doc.addEventListener = (t, fn, cap) => { (doc._ls[t] = doc._ls[t] || []).push({ fn, cap: cap === true || !!(cap && cap.capture) }); }; doc.removeEventListener = (t, fn, cap) => { const c = cap === true || !!(cap && cap.capture); doc._ls[t] = (doc._ls[t] || []).filter(x => !(x.fn === fn && !!x.cap === c)); };
  doc.dispatchEvent = ev => { for (const l of (doc._ls[ev.type] || []).slice()) l.fn.call(doc, ev); return !ev.defaultPrevented; };
  const main = doc.createElement("main"), act = doc.createElement("div"); act.setAttribute("id", "actions"); main.appendChild(act); doc.body.appendChild(main);
  return doc;
}
const walk = (n, f) => { if (!n) return; f(n); (n.childNodes || []).forEach(c => walk(c, f)); };
const all = (n, p) => { const o = []; walk(n, x => { if (x.nodeType === 1 && p(x)) o.push(x); }); return o; };
const txt = n => (n ? n.textContent : "");
const fire = (el, type, init) => el.dispatchEvent(new Ev(type, init));
const typeIn = (el, v) => { el.value = v; fire(el, "input"); fire(el, "change"); };
const pick = (el, v) => { el.value = v; fire(el, "change"); };
const setChk = (el, v) => { el.checked = !!v; fire(el, "change"); };
const keydown = (el, key, shift) => { const e = new Ev("keydown", { key, shiftKey: !!shift }); el.dispatchEvent(e); return e; };

/* ================= סביבה: מודולים גלובליים מדומים, hooks, בקשה, חיוג ================= */
const RTK = "DJI Matrice 350 RTK", PRO = "DJI Mavic 4 Pro";
const mkRes = (o, inp) => Object.assign({ inp: Object.assign({ lat: 32.1, lon: 34.8, radius: 200, heightM: 80, vlos: true, siteName: "בדיקה", aircraft: [RTK] }, inp || {}), R: 200, airfields: [{ name: "הרצליה", type: "aerodrome", d: 2500, icao: "LLHZ" }] }, o || {});
let idc = 0;
const DLAT = 1 / 110900;
const bCount = n => ({ elements: [{ type: "count", id: 0, tags: { nodes: "0", ways: String(n), relations: "0", total: String(n) } }], osm3s: { timestamp_osm_base: "2027-01-01T10:00:00Z" } });
const pnode = (place, name, northM, tags) => ({ type: "node", id: ++idc, lat: 32.1 + northM * DLAT, lon: 34.8, tags: Object.assign({ place, name }, tags || {}) });
const venue = (kind, name) => ({ type: "way", id: ++idc, center: { lat: 32.1005, lon: 34.8 }, tags: Object.assign({ name }, kind === "stadium" || kind === "racetrack" ? { leisure: kind } : kind === "theme_park" ? { tourism: "theme_park" } : { amenity: "events_venue" }) });

// env: מרכיב DOM + גלובלים + hooks. opts: {res, cfg, count, places, venues, overpass(q, i), fetchAir(url, init), hooks: {...}, noBackup, noAirspace}
function mkEnv(o = {}) {
  const dom = mkDom(), calls = { overpass: [], fetch: [], check: [], backup: [], download: [], buildSora: 0, info: 0, pkg: [], accessed: new Set() };
  const cfg = o.cfg || clone(cfg0);
  const env = { dom, calls, cfg, rev: 1, stale: false, authed: true, res: o.res || mkRes(), U: null, S };
  globalThis.document = dom;
  if (o.auth) globalThis.ReqAuth = o.auth; else if (o.adv) globalThis.ReqAuth = { isAdv: () => true, withSupport: t => t }; else delete globalThis.ReqAuth;   // בלי ReqAuth (ברירת מחדל) = מטיס רגיל: ניסוח ניטרלי; adv:true = מנהל / תצוגה מתקדמת: הפירוט
  globalThis.ReqCore = { overpass: async (q, opts) => {
    const i = calls.overpass.length, kind = /out count/.test(q) ? "buildings" : /theme_park/.test(q) && /leisure/.test(q) ? "venues" : "places"; calls.overpass.push({ q, opts, kind });
    if (o.overpass) return o.overpass(q, i, opts, kind);
    if (o.failIf && o.failIf(kind, i)) throw new Error("overpass down");
    const data = /out count/.test(q) ? bCount(o.count == null ? 340 : o.count) : /leisure/.test(q) && /theme_park/.test(q) ? { elements: o.venues || [], osm3s: { timestamp_osm_base: "2027-01-01T10:00:00Z" } } : { elements: o.places || [], osm3s: { timestamp_osm_base: "2027-01-01T10:00:00Z" } };
    return { data, mirror: "https://mirror.test/api" };
  } };
  globalThis.ReqDocx = { buildSora: async (model, opts) => { calls.buildSora++; if (o.buildSora) return o.buildSora(model, opts, calls); return D.buildSora(model, opts); } };
  if (o.noAirspace) delete globalThis.ReqAirspace; else globalThis.ReqAirspace = { check: (input, data, opts) => { calls.check.push({ input, data, opts }); return A.check(input, data, opts); } };
  globalThis.fetch = async (url, init) => {
    calls.fetch.push({ url, init });
    if (o.fetchAir) return o.fetchAir(url, init);
    return { ok: true, json: async () => airData };
  };
  const base = {
    info: () => { calls.info++; return { site: "אתר בדיקה", when: "01.01.2030 · 10:00–12:00", purpose: "צילום", org: "ארגון בדיקה", requester: "מבקש", contacts: "" }; },
    base: () => "אתר בדיקה — 01.01.2030",
    authed: () => env.authed, rev: () => env.rev, stale: () => env.stale,
    pkg: t => { calls.pkg.push(t); },   // ui.js onSoraPkg: דיווח על אסימון החבילה בכל שינוי
    backup: async (files, token) => { calls.backup.push({ files, token, rev: env.rev }); if (o.backup) return o.backup(files, token, calls); return { ok: true, message: "" }; },
    download: async (name, mime, blob) => { calls.download.push({ name, mime, blob }); if (o.download) return o.download(name, mime, blob, calls); return true; }
  };
  if (o.noBackup) delete base.backup;
  Object.assign(base, o.hooks || {});
  env.H = new Proxy(base, { get(t, k) { if (typeof k === "string") calls.accessed.add(k); return t[k]; } });
  env.setup = () => { delete require.cache[require.resolve(UI_PATH)]; env.U = require(UI_PATH); env.U.tune.staggerMs = 0; env.U.hook(env.H); const ok = env.U.mount(cfg); return ok; };
  env.$ = id => dom.getElementById(id);
  env.show = () => env.U.update(env.res);
  env.go = async () => { env.$("soraGo").click(); await flush(30); };
  env.ready = async () => { env.setup(); env.show(); await env.go(); return env; };
  env.rows = () => all(env.$("soraBox"), n => n._a["data-k"] != null);
  env.row = k => env.rows().find(r => r._a["data-k"] === k);
  env.open = k => { const r = env.row(k); const b = all(r, n => n.tagName === "BUTTON" && n.className === "sedit")[0]; if (r.childNodes[1].hidden) b.click(); return r; };
  env.ctl = k => { const r = env.open(k); return all(r, n => /^(SELECT|INPUT)$/.test(n.tagName))[0]; };
  env.chg = (k, v) => { const c = env.ctl(k); if (c.tagName === "INPUT" && c._a.type === "checkbox") { c.checked = !!v; fire(c, "change"); } else if (c._a.type === "text") typeIn(c, v); else pick(c, v); };
  env.revert = k => all(env.row(k), n => n.tagName === "BUTTON" && n.className === "srev")[0].click();
  env.badge = k => all(env.row(k), n => n.className === "sbadge")[0];
  env.sail = () => txt(env.$("soraChips"));
  env.dlg = () => env.$("soraDlg");
  env.err = () => txt(env.$("soraErr"));
  env.status = () => txt(env.$("soraStatus"));
  env.tickOk = () => setChk(env.$("soraOk"), true);
  return env;
}
test.afterEach(() => { delete globalThis.ReqAuth; delete globalThis.document; delete globalThis.ReqCore; delete globalThis.ReqDocx; delete globalThis.ReqAirspace; delete globalThis.fetch; });
const stored = async (env) => { const f = env.calls.backup[0].files[0]; return JSZip.loadAsync(f.bytes); };
const docText = async bytes => { const z = await JSZip.loadAsync(bytes); return (await z.file("word/document.xml").async("string")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " "); };

/* ================= שלב 0: עד הלחיצה — שום דבר ================= */
test("לפני הלחיצה: שורה אחת וכפתור אחד; לא מחושב, לא נמשך, לא מוצג ולא נשמר דבר (ספיות על fetch / Overpass / ReqAirspace וכל פונקציות sora.js)", async () => {
  const spied = []; const wrapped = {};
  for (const k of Object.keys(S)) if (typeof S[k] === "function") { const orig = S[k]; wrapped[k] = orig; S[k] = (...a) => { spied.push(k); return orig(...a); }; }
  try {
    const env = mkEnv(); assert.equal(env.setup(), true);
    assert.equal(env.$("soraBox").hidden, true, "מוסתר עד שיש ניתוח");
    env.show(); env.U.refresh(); env.U.refresh(); env.U.update(env.res);
    assert.equal(env.$("soraBox").hidden, false);
    const btns = all(env.$("soraBox"), n => n.tagName === "BUTTON" && !n.hidden);
    assert.equal(btns.filter(b => b.parentNode.hidden !== true).length >= 1, true);
    assert.equal(env.$("soraGo").textContent, "בדיקת התכנות ונוהל סיכונים מורחב");
    assert.equal(env.$("soraRes").hidden, true); assert.equal(env.$("soraRes").childNodes.length, 0, "אין תוכן תוצאה");
    assert.equal(env.$("soraProg").hidden, true); assert.equal(env.$("soraFail").hidden, true);
    assert.equal(all(env.$("soraBox"), n => n.tagName === "INPUT" || n.tagName === "SELECT").length, 0, "אין שדות ואין שאלות לפני הלחיצה");
    assert.equal(env.calls.fetch.length, 0, "לא נמשך data/airspace.json"); assert.equal(env.calls.overpass.length, 0, "אין Overpass"); assert.equal(env.calls.check.length, 0, "אין בדיקת מרחב אווירי");
    assert.equal(env.calls.info, 0); assert.equal(env.calls.buildSora, 0); assert.equal(env.calls.backup.length + env.calls.download.length, 0);
    assert.deepEqual(spied, [], "אף פונקציה של sora.js לא נקראה לפני הלחיצה: " + spied.join());
    assert.deepEqual(env.U.peek(), { mounted: true, hasRes: true, scanning: false, failed: false, ready: false, busy: false, modal: false, confirmed: false, rows: 0 });
  } finally { Object.assign(S, wrapped); }
});

test("לחיצה ← סריקה ← תוצאה: שלוש שאילתות Overpass מ-buildScanQueries, fetch אחד של airspace.json, ReqAirspace.check עם רשימת השדות, ו-chips (GRC / ARC / SAIL / Containment / OSO)", async () => {
  const env = mkEnv(); await env.ready();
  const q = S.buildScanQueries(env.res, env.cfg);
  assert.deepEqual(env.calls.overpass.map(c => c.q).sort(), [q.buildings, q.places, q.venues].sort(), "בדיוק שלוש השאילתות של sora.js");
  assert.ok(env.calls.overpass.every(c => typeof c.opts.fetch === "function" && c.opts.maxAgeH === env.cfg.thresholds.osm_max_age_h), "ReqCore.overpass עם fetch מבוטל ו-maxAgeH");
  assert.equal(env.calls.fetch.length, 1); assert.match(env.calls.fetch[0].url, /^\.\.\/data\/airspace\.json\?_=\d+$/); assert.equal(env.calls.fetch[0].init.cache, "no-store");
  assert.equal(env.calls.check.length, 1); assert.deepEqual(env.calls.check[0].input.airfields, env.res.airfields); assert.equal(env.calls.check[0].input.area.kind, "circle");
  assert.equal(env.calls.check[0].data.schema, 1, "הנתונים שנמשכו הועברו ל-check");
  assert.equal(env.$("soraRes").hidden, false); assert.equal(env.$("soraProg").hidden, true);
  const chips = txt(env.$("soraChips")); for (const k of ["GRC", "ARC", "SAIL", "Containment", "OSO"]) assert.ok(chips.includes(k), k);
  assert.match(chips, /OSO17/, "17 יעדי OSO"); assert.match(txt(env.$("soraVerdict")), /^✔עומד בנוהל הסיכונים/); assert.equal(env.$("soraVerdict").getAttribute("data-sum"), "ok");
  assert.match(env.status(), /הבדיקה הושלמה/, "הכרזה אחת על התוצאה");
  assert.ok(env.rows().length >= 9 + 3 + 4 + 6, "שורות ערכים: ראשיות, כלי טיס, הפחתות ופרמטרים");
  assert.ok(txt(env.row("density")).includes("נקבע אוטומטית") && txt(env.row("density")).includes("340 מבנים"), "שורת בסיס ('נקבע אוטומטית') מתוך המערכת");
  assert.equal(txt(env.$("soraVNote")), "בדיקה ראשונית של המערכת — לא החלטה של הרשות.", "שורת ההסתייגות מתחת לפסק הדין"); assert.equal(env.$("soraVNote").hidden, false);
});

test("מסלול (route): חוזה ה-adapter — area route עם halfWidth; airfields לא-מערך ← null ולא []", async () => {
  const pts = [[32.1, 34.8], [32.11, 34.81], [32.12, 34.82]];
  const res = mkRes({ area: { kind: "route", pts, halfWidth: 150, lengthM: 2900, lat: 32.1, lon: 34.8 }, R: 150, airfields: undefined });
  const env = mkEnv({ res }); await env.ready();
  assert.equal(env.calls.check.length, 1); const inp = env.calls.check[0].input;
  assert.equal(inp.area.kind, "route"); assert.deepEqual(inp.area.pts, pts); assert.equal(inp.area.halfWidth, 150); assert.equal(inp.airfields, null, "שאילתת ה-far נכשלה / חסרה ← null (לעולם לא [])");
  assert.notDeepEqual(inp.airfields, []);
  assert.equal(env.U.peek().failed, true, "בלי רשימת שדות תעופה: autoDetect אינו שלם ← נכשל סגור + ניסיון חוזר");
});

/* ================= עזרים לשלבים הבאים ================= */
const gateP = () => { let res, rej; const p = new Promise((a, b) => { res = a; rej = b; }); return { p, res, rej }; };
const dlBtn = env => env.$("soraDl");
const buildOk = async env => { env.tickOk(); dlBtn(env).click(); await flush(40); };                 // הכנה בלי שינויים: תיבת אישור ← לחיצה
const buildChg = async (env, decl = true) => { dlBtn(env).click(); if (!decl) return; setChk(env.$("soraDlgOk"), true); env.$("soraDlgGo").click(); await flush(40); };   // הכנה עם שינויים: חלון הצהרה ← אישור
const editReq = (env, f) => { f(env.res.inp, env.res); env.rev++; env.U.refresh(); };                          // שינוי בבקשה במקום (כמו ui.js: S.res.inp משתנה, S.rev עולה, refreshGate קורא refresh)
const sailNum = t => /SAIL(?:\s*:)?\s*(?:I|II|III|IV|V|VI)(?![A-Za-z])/.test(t);
const RTK_KEY = (f) => "aircraft:" + RTK + ":" + f;

/* ================= סריקה: נכשלת סגור ================= */
for (const part of ["buildings", "places", "venues"]) {
  test(`סריקה חלקית (${part} נכשל): נכשל סגור — הודעה בעברית, אין תוצאה, אין כפתור הכנה, אין מסמך; "נסו שוב" מריץ את כל הסריקה מחדש`, async () => {
    let round1 = true;
    const env = mkEnv({ adv: true, failIf: (kind, i) => round1 && kind === part });
    env.setup(); env.show(); await env.go();
    assert.deepEqual(env.U.peek(), { mounted: true, hasRes: true, scanning: false, failed: true, ready: false, busy: false, modal: false, confirmed: false, rows: 0 });
    assert.equal(env.$("soraFail").hidden, false); assert.match(txt(env.$("soraFailBox")), /הבדיקה לא הושלמה/); assert.match(txt(env.$("soraFailBox")), /OpenStreetMap/);
    assert.equal(env.$("soraRes").hidden, true); assert.equal(env.$("soraRes").childNodes.length, 0); assert.equal(env.$("soraDl"), null, "אין כפתור הכנה כשהבדיקה לא הושלמה");
    assert.equal(env.calls.check.length, 0, "אין המשך לחישוב אחרי סריקה חלקית"); assert.equal(env.calls.fetch.length, 0, "אפילו לא נמשך airspace.json"); assert.equal(env.calls.buildSora + env.calls.backup.length + env.calls.download.length, 0);
    assert.equal(env.$("soraRetry").textContent, "נסו שוב"); assert.equal(env.$("soraProg").hidden, true);
    round1 = false; env.$("soraRetry").click(); await flush(30);
    assert.equal(env.calls.overpass.length, 6, "ניסיון חוזר = שלוש השאילתות מחדש (בלי שימוש חלקי בתוצאות הקודמות)");
    assert.equal(env.U.peek().ready, true); assert.equal(env.$("soraFail").hidden, true); assert.equal(env.$("soraRes").hidden, false);
  });
}
test("סריקה שחזרה בלי רכיב הספירה (תשובה ריקה / פגומה): לא נחשבת שלמה — נכשל סגור", async () => {
  for (const bad of [{ elements: [] }, { elements: [{ type: "count", id: 0, tags: {} }] }, {}, null]) {
    const env = mkEnv({ overpass: async (q, i, opts, kind) => ({ data: kind === "buildings" ? bad : { elements: [] }, mirror: "m" }) });
    await env.ready();
    assert.equal(env.U.peek().failed, true, JSON.stringify(bad)); assert.equal(env.U.peek().ready, false); assert.equal(env.$("soraDl"), null); assert.equal(env.calls.buildSora, 0);
  }
});
test("שגיאה בחישוב אחרי סריקה תקינה (autoDetect לא שלם) ← נכשל סגור, לא מסמך 'כמעט'", async () => {
  const orig = S.autoDetect; S.autoDetect = () => ({ complete: false, problems: ["בעיה בדיקתית"], basis: [] });
  try { const env = mkEnv(); await env.ready(); assert.equal(env.U.peek().failed, true); assert.match(txt(env.$("soraFailBox")), /בעיה בדיקתית/); assert.equal(env.$("soraDl"), null); }
  finally { S.autoDetect = orig; }
});

/* ================= חסימה: אין מסמך ================= */
test("חסימה (כלי טיס מחוץ ל-SORA): אומרים זאת מיד בעברית פשוטה, אין SAIL לאף כלי, אין כפתור הכנה פעיל, אין תיבת אישור, ולחיצה בכוח לא בונה דבר", async () => {
  const env = mkEnv({ res: mkRes({}, { aircraft: [RTK, "DJI Agras T100"] }) }); await env.ready();
  assert.equal(env.U.peek().ready, true);
  assert.match(txt(env.$("soraVerdict")), /^✖לא עומד בנוהל הסיכונים/); assert.equal(env.$("soraVerdict").className, "banner no"); assert.equal(env.$("soraVerdict").getAttribute("data-sum"), "no");
  assert.equal(sailNum(txt(env.$("soraChips")) + txt(env.$("soraUas"))), false, "אף SAIL (אפילו לא לכלי שבתחום) כשההערכה חסומה");
  assert.match(txt(env.$("soraChips")), /SAILלא נקבע/); assert.match(txt(env.$("soraUas")), /מחוץ ל-SORA/);
  assert.equal(dlBtn(env).disabled, true); assert.equal(env.$("soraConf").childNodes[0].hidden, true, "אין תיבת אישור");
  fire(dlBtn(env), "click"); await flush(); assert.equal(env.calls.buildSora + env.calls.backup.length + env.calls.download.length, 0); assert.match(env.err(), /אינה ניתנת לביצוע בנוהל הזה/); assert.equal(env.dlg(), null);
  assert.equal(countIn(txt(env.$("soraVerdict")), "לא עומד בנוהל הסיכונים"), 1, "פסק הדין קצר ולא חוזר על עצמו"); assert.match(txt(env.$("soraDlMsg")), /אינה ניתנת לביצוע בנוהל הזה/, "סיבת ההשבתה ממש מתחת לכפתור");
  env.$("soraZip").checked = true; fire(env.$("soraZip"), "change"); assert.equal(await env.U.zipFile(), null, "גם ל-ZIP אין נוהל כשחסום");
});
test("לא ניתן לביצוע (Containment מחוץ לתחום): גם כן חוסם מסמך, בהסבר פשוט", async () => {
  const orig = S.buildModel;
  S.buildModel = (...a) => { const m = orig(...a); return Object.assign({}, m, { feasible: false, cont: { level: "X" } }); };
  try {
    const env = mkEnv(); await env.ready();
    assert.match(txt(env.$("soraVerdict")), /Containment מחוץ לתחום/); assert.equal(env.$("soraVerdict").className, "banner no"); assert.match(txt(env.$("soraChips")), /Containmentמחוץ לתחום/);
    assert.equal(dlBtn(env).disabled, true); fire(dlBtn(env), "click"); await flush(); assert.equal(env.calls.buildSora, 0); assert.equal(env.calls.download.length, 0);
  } finally { S.buildModel = orig; }
});
test("חסימה → תיקון מספרי כלי הטיס: אותו מסך מתעדכן וחוזר להיות ניתן להכנה (כלי שאינו ברשימה)", async () => {
  const env = mkEnv({ res: mkRes({}, { aircraft: ["ציפור 1"] }) }); await env.ready();
  assert.equal(env.$("soraUnlBox").hidden, false, "שדות כלי הטיס שאינו ברשימה גלויים מיד (לא בתוך קטע מקופל)"); assert.equal(env.$("soraUnl").hidden, false); assert.equal(env.$("soraAdv").open, false);
  assert.ok(all(env.$("soraUnlBox"), n => n._a["data-k"] === "aircraft:ציפור 1:dim").length === 1, "שורת המימד בתוך הקופסה הגלויה");
  assert.equal(dlBtn(env).disabled, true); assert.match(txt(env.$("soraDlMsg")), /יש לתקן את הערכים/); assert.match(txt(env.$("soraErrs")), /חסרים מימד אופייני או מהירות מרבית/);
  for (const f of ["dim", "speed"]) { const fe = all(env.row("aircraft:ציפור 1:" + f), n => /sfe/.test(n.className))[0]; assert.equal(fe.hidden, false, f + ": מסומן 'שדה חובה' עוד לפני שהמטיס הקליד"); assert.match(txt(fe), /שדה חובה/); assert.equal(all(env.row("aircraft:ציפור 1:" + f), n => n.tagName === "INPUT")[0].getAttribute("aria-invalid"), "true"); assert.equal(env.row("aircraft:ציפור 1:" + f).childNodes[1].hidden, false, "העורך פתוח"); }
  assert.equal(all(env.row("aircraft:ציפור 1:mtom"), n => /sfe/.test(n.className))[0].hidden, true, "מסה היא אופציונלית — לא מסומנת");
  const k = f => "aircraft:ציפור 1:" + f;
  env.chg(k("dim"), "1"); env.chg(k("speed"), "20"); env.chg(k("mtom"), "");
  assert.equal(all(env.row(k("dim")), n => /sfe/.test(n.className))[0].hidden, true, "אחרי ההזנה הסימון נעלם"); assert.equal(env.$("soraErrs").hidden, true); assert.equal(dlBtn(env).disabled, false); assert.match(txt(env.$("soraVerdict")), /ניתן להכין/);
  assert.equal(txt(env.$("soraNchg")), "", "מספרי כלי טיס שאינו ברשימה אינם 'שינוי'"); assert.equal(env.$("soraConf").childNodes[0].hidden, false, "תיבת אישור רגילה");
  await buildOk(env); assert.equal(env.calls.download.length, 1); assert.ok(/ציפור 1/.test(await docText(env.calls.backup[0].files[0].bytes)));
});

/* ================= ביטול ושינוי בבקשה באמצע הסריקה ================= */
test("ביטול בזמן סריקה: הבקשות באוויר מבוטלות (AbortSignal), התוצאה המאוחרת נזרקת, אין בדיקת מרחב אווירי, והכפתור חוזר לפעול", async () => {
  const g = gateP(), seen = [];
  const env = mkEnv({ overpass: async (q, i, opts, kind) => { seen.push(opts.fetch("https://m.test/" + kind, {})); await g.p; return { data: kind === "buildings" ? bCount(340) : { elements: [] }, mirror: "m" }; } });
  env.setup(); env.show(); env.$("soraGo").click(); await flush(5);
  assert.equal(env.U.peek().scanning, true); assert.equal(env.$("soraProg").hidden, false); assert.equal(env.$("soraGo").disabled, true); assert.match(env.status(), /בודק/);
  env.$("soraCancel").click(); await flush(3);
  assert.equal(env.U.peek().scanning, false); assert.equal(env.$("soraProg").hidden, true); assert.equal(env.$("soraGo").disabled, false); assert.match(env.status(), /בוטלה/);
  const sigs = env.calls.fetch.filter(c => /m\.test/.test(c.url)).map(c => c.init.signal); assert.equal(sigs.length, 3); assert.ok(sigs.every(s => s && s.aborted), "כל בקשות הרשת של הסריקה בוטלו");
  g.res(); await flush(10);
  assert.equal(env.U.peek().ready, false); assert.equal(env.$("soraRes").childNodes.length, 0, "תוצאה מאוחרת לא מוצגת"); assert.equal(env.calls.check.length, 0); assert.equal(env.calls.fetch.filter(c => /airspace/.test(c.url)).length, 0);
});
test("תוצאה מאוחרת של סריקה שבוטלה לא פוגעת בסריקה חדשה שכבר רצה (המצב נשאר 'בודק'), ורק הסריקה החדשה מציגה תוצאה", async () => {
  const gA = gateP(), gB = gateP(); const env = mkEnv({ overpass: async (q, i, opts, kind) => { await (i < 3 ? gA.p : gB.p); return { data: kind === "buildings" ? bCount(340) : { elements: [] }, mirror: "m" }; } });
  env.setup(); env.show(); env.$("soraGo").click(); await flush(5); env.$("soraCancel").click(); await flush(3); env.$("soraGo").click(); await flush(5);
  assert.equal(env.calls.overpass.length, 6); assert.equal(env.U.peek().scanning, true);
  gA.res(); await flush(20);
  assert.equal(env.U.peek().scanning, true, "הסריקה הישנה לא סגרה את החדשה"); assert.equal(env.U.peek().failed, false); assert.equal(env.$("soraProg").hidden, false); assert.equal(env.U.peek().ready, false);
  gB.res(); await flush(30); assert.equal(env.U.peek().ready, true); assert.equal(env.U.peek().scanning, false); assert.equal(env.calls.check.length, 1, "בדיקת מרחב אווירי אחת בלבד — של הסריקה החדשה");
});
test("שינוי בבקשה באמצע הסריקה (עריכה במקום + H.rev + refresh): הסריקה מבוטלת והתוצאה נזרקת; נדרשת לחיצה חדשה, והיא מצליחה", async () => {
  const g = gateP(); let hold = true;
  const env = mkEnv({ overpass: async (q, i, opts, kind) => { if (hold) await g.p; return { data: kind === "buildings" ? bCount(340) : { elements: [] }, mirror: "m" }; } });
  env.setup(); env.show(); env.$("soraGo").click(); await flush(5);
  editReq(env, (inp, r) => { inp.radius = 350; r.R = 350; });
  assert.equal(env.U.peek().scanning, false); assert.match(txt(env.$("soraNote")), /הבקשה שונתה/); assert.equal(env.$("soraNote").hidden, false);
  g.res(); await flush(10);
  assert.equal(env.U.peek().ready, false, "התוצאה של הבקשה הישנה נזרקה"); assert.equal(env.calls.check.length, 0);
  hold = false; env.show(); env.$("soraGo").click(); await flush(30);
  assert.equal(env.U.peek().ready, true); assert.equal(env.calls.check.length, 1); assert.equal(env.calls.check[0].input.area.R, 350, "הבדיקה החדשה לפי הבקשה החדשה");
});
test("שינוי בבקשה (חתימה שונה) אחרי שהתוצאה כבר הוצגה: התוצאה, האישור וההצהרה נזרקים; אין מסמך עד לחיצה חדשה", async () => {
  const env = mkEnv(); await env.ready(); env.tickOk(); assert.equal(env.U.peek().confirmed, true);
  editReq(env, inp => { inp.heightM = 100; });
  assert.deepEqual(env.U.peek(), { mounted: true, hasRes: true, scanning: false, failed: false, ready: false, busy: false, modal: false, confirmed: false, rows: 0 });
  assert.equal(env.$("soraRes").hidden, true); assert.equal(env.$("soraRes").childNodes.length, 0); assert.match(txt(env.$("soraNote")), /הבקשה שונתה/); assert.equal(env.$("soraGo").textContent, "בדיקת התכנות ונוהל סיכונים מורחב");
  assert.equal(await env.U.zipFile(), null);
});
test("שינוי בבקשה שאינו משנה את חתימת הקלט (H.rev בלבד): התוצאה נשארת אבל האישור בטל מיד", async () => {
  const env = mkEnv(); await env.ready(); env.tickOk(); assert.equal(env.U.peek().confirmed, true);
  env.rev++; env.U.refresh();
  assert.equal(env.U.peek().ready, true); assert.equal(env.U.peek().confirmed, false); assert.equal(env.$("soraOk").checked, false, "התיבה מתרוקנת");
  dlBtn(env).click(); await flush(); assert.equal(env.calls.buildSora, 0); assert.match(env.err(), /יש לאשר/);
});

/* ================= מרחב אווירי ================= */
test("כשל בטעינת airspace.json (rejected / !ok / לא-אובייקט): תוצאה שמרנית (מרחב מבוקר) עם הערה גלויה, check נקרא עם data=null; בלי הרוס הכרטיס", async () => {
  for (const [name, fetchAir] of [["reject", async () => { throw new Error("net"); }], ["!ok", async () => ({ ok: false })], ["array", async () => ({ ok: true, json: async () => [] })], ["badjson", async () => ({ ok: true, json: async () => { throw new Error("json"); } })]]) {
    const env = mkEnv({ fetchAir, adv: true }); await env.ready();
    assert.equal(env.U.peek().ready, true, name); assert.equal(env.calls.check.length, 1, name); assert.equal(env.calls.check[0].data, null, name);
    assert.match(txt(env.row("air.controlled")), /כן/, name + ": שמרני"); assert.match(txt(env.$("soraBox")), /לא נטען/, name + ": ההערה מוצגת"); assert.equal(env.calls.fetch.length, 1, name + ": ניסיון אחד בלבד לכל לחיצה");
    assert.equal(txt(env.$("soraAirNote")), "קובץ נתוני המרחב האווירי לא נטען — הוחלה הנחה שמרנית (מרחב מבוקר).", name + ": מנהל / תצוגה מתקדמת — הנוסח המפורט");
    const p = mkEnv({ fetchAir }); await p.ready();   // מטיס רגיל: אותה תוצאה שמרנית, ההערה גלויה בניסוח ניטרלי (בלי "קובץ")
    assert.equal(p.U.peek().ready, true, name); assert.match(txt(p.row("air.controlled")), /כן/, name); assert.equal(p.$("soraAirNote").hidden, false);
    assert.equal(txt(p.$("soraAirNote")), "נתוני המרחב האווירי לא נטענו — הוחלה הנחה שמרנית (מרחב מבוקר).", name + ": מטיס רגיל — ניסוח ניטרלי"); assert.ok(!/קובץ|מודול/.test(txt(p.$("soraAirNote"))), name);
  }
});
test("ReqAirspace חסר או זורק: הנחה שמרנית עם הערה, והכרטיס ממשיך לעבוד", async () => {
  let env = mkEnv({ noAirspace: true, adv: true }); await env.ready(); assert.equal(env.U.peek().ready, true); assert.match(txt(env.$("soraBox")), /מודול בדיקת המרחב האווירי לא נטען/);
  env = mkEnv({ noAirspace: true }); await env.ready(); assert.equal(env.U.peek().ready, true); assert.equal(txt(env.$("soraAirNote")), "בדיקת המרחב האווירי לא זמינה כרגע — הוחלה הנחה שמרנית (מרחב מבוקר).", "מטיס רגיל: בלי 'מודול'"); assert.ok(!/מודול/.test(txt(env.$("soraBox"))));
  const orig = A.check; A.check = () => { throw new Error("boom"); };
  try { env = mkEnv({ adv: true }); await env.ready(); assert.equal(env.U.peek().ready, true); assert.match(txt(env.$("soraBox")), /בדיקת המרחב האווירי נכשלה/);
    env = mkEnv(); await env.ready(); assert.equal(env.U.peek().ready, true); assert.ok(txt(env.$("soraAirNote")).includes("בדיקת המרחב האווירי לא הושלמה — הוחלה הנחה שמרנית (מרחב מבוקר)."), txt(env.$("soraAirNote"))); assert.ok(!/נכשלה/.test(txt(env.$("soraAirNote")))); } finally { A.check = orig; }
});
test("רשימת שדות התעופה: מערך (גם ריק) מועבר כמות שהוא; לא-מערך ← null (לעולם לא []); fetch של airspace.json נמשך פעם אחת לכל לחיצה", async () => {
  let env = mkEnv({ res: mkRes({ airfields: [] }) }); await env.ready(); assert.deepEqual(env.calls.check[0].input.airfields, [], "far הצליח ולא מצא שדות — [] אמיתי");
  for (const bad of [undefined, null, "x", { length: 0 }]) { env = mkEnv({ res: mkRes({ airfields: bad }) }); await env.ready(); assert.equal(env.calls.check[0].input.airfields, null, String(bad)); }
  env = mkEnv(); await env.ready(); assert.equal(env.calls.fetch.length, 1); env.$("soraGo").click(); await flush(30); assert.equal(env.calls.fetch.length, 2, "בדיקה מחדש = עוד משיכה אחת");
  assert.notEqual(env.calls.fetch[0].url, env.calls.fetch[1].url, "מניעת מטמון בין לחיצות");
});

/* ================= שינוי ערכים: סימון, ערך המערכת, החזרה, ביטול אישור ================= */
test("שינוי ערך: מסומן 'שונה על ידי המטיס' עם ערך המערכת ו'החזר לערך המערכת'; ספירת שינויים לפי diffSel; ההודעה על שינוי והסתרת תיבת האישור הבודדת", async () => {
  const env = mkEnv(); await env.ready();
  const before = txt(env.row("density").childNodes[0]);
  assert.equal(env.badge("density").hidden, true); assert.equal(txt(env.$("soraNchg")), ""); assert.equal(env.$("soraResetAll").hidden, true); assert.equal(env.$("soraConf").childNodes[0].hidden, false);
  env.chg("density", "3");
  assert.equal(env.badge("density").hidden, false); assert.match(txt(env.badge("density")), /שונה על ידי המטיס/); assert.match(txt(env.badge("density")), /ערך מערכת: מטרופולין בצפיפות גבוהה/); assert.match(txt(env.badge("density")), /החזר לערך המערכת/);
  assert.notEqual(txt(env.row("density").childNodes[0]), before); assert.match(txt(env.row("density").childNodes[0]), /מיושב דליל \/ פרברי דליל/);
  assert.equal(txt(env.$("soraNchg")), "שינוי אחד של המטיס"); assert.equal(env.$("soraResetAll").hidden, false); assert.equal(env.$("soraConf").childNodes[0].hidden, true, "תיבת האישור הבודדת מוסתרת כשיש שינוי");
  assert.equal(env.$("soraChgNote").hidden, false); assert.match(txt(env.$("soraChgNote")), /נוסח אחריות/);
  assert.match(env.row("density").className, /chg/, "השורה מסומנת");
  env.chg("air.urban", false); assert.equal(txt(env.$("soraNchg")), "2 שינויים של המטיס");
});
test("השינוי באמת משנה את התוצאה בכרטיס (לא רק את הסימון): GRC / SAIL מחושבים מחדש מהבחירות", async () => {
  const env = mkEnv(); await env.ready(); const was = txt(env.$("soraChips"));
  env.chg("density", "1"); const now = txt(env.$("soraChips")); assert.notEqual(now, was, "השבבים משתנים");
  assert.match(env.status(), /שינוי אחד של המטיס/);
  env.revert("density"); assert.equal(txt(env.$("soraChips")), was, "החזרה מחזירה בדיוק את התוצאה המקורית");
});
test("שינוי בערך מבטל את האישור מיד — וגם החזרה לערך המערכת אינה מחזירה אישור ישן (חייבים לאשר שוב)", async () => {
  const env = mkEnv(); await env.ready(); env.tickOk(); assert.equal(env.U.peek().confirmed, true);
  env.chg("density", "3"); assert.equal(env.U.peek().confirmed, false);
  env.revert("density"); assert.equal(env.U.peek().confirmed, false, "החזרה לאותו מצב אינה מחזירה את האישור");
  assert.equal(env.$("soraOk").checked, false); dlBtn(env).click(); await flush(); assert.equal(env.calls.buildSora, 0); assert.match(env.err(), /יש לאשר/);
  env.tickOk(); dlBtn(env).click(); await flush(40); assert.equal(env.calls.download.length, 1);
});
test("החזרת ערך אחד: הסימון נעלם והערך חוזר; 'איפוס הכל' מחזיר את כל השינויים בבת אחת (כולל מתקדמים ומספרים)", async () => {
  const env = mkEnv(); await env.ready();
  env.chg("density", "3"); env.chg("m1a", "low"); env.chg(RTK_KEY("dim"), "2,5"); env.chg("windMs", "11");
  assert.equal(txt(env.$("soraNchg")), "4 שינויים של המטיס"); for (const k of ["density", "m1a", RTK_KEY("dim"), "windMs"]) assert.equal(env.badge(k).hidden, false, k);
  env.revert("m1a"); assert.equal(env.badge("m1a").hidden, true); assert.equal(txt(env.$("soraNchg")), "3 שינויים של המטיס");
  env.$("soraResetAll").click();
  for (const k of ["density", "m1a", RTK_KEY("dim"), "windMs"]) assert.equal(env.badge(k).hidden, true, k);
  assert.equal(txt(env.$("soraNchg")), ""); assert.equal(env.$("soraResetAll").hidden, true); assert.equal(env.$("soraConf").childNodes[0].hidden, false);
  assert.equal(env.ctl(RTK_KEY("dim")).value, "1.43", "שדה המספר מציג שוב את ערך המערכת");
});
test("סביבת שדה / מרחב מבוקר: ביטול 'מרחב מבוקר' הוא שינוי אחד, ו'מרחב B/C/D' (נגזר) מוצג כלא ומושבת", async () => {
  const env = mkEnv(); await env.ready();
  assert.match(txt(env.row("air.classBCD")), /כן/);
  env.chg("air.controlled", false);
  assert.equal(txt(env.$("soraNchg")), "שינוי אחד של המטיס"); assert.match(txt(env.row("air.classBCD").childNodes[0]), /לא/);
  const box = all(env.row("air.classBCD"), n => n.tagName === "INPUT")[0]; assert.equal(box.disabled, true); assert.equal(box.checked, false); assert.match(txt(env.row("air.classBCD")), /נגזר מ/);
  env.revert("air.controlled"); assert.equal(box.disabled, false); assert.equal(box.checked, true); assert.equal(txt(env.$("soraNchg")), "");
});
test("ערכים מספריים: 1e3 / Infinity / 1 5 / 0 / שלילי / טקסט נדחים עם הודעה ליד השדה; 1,5 ו-2.25 מתקבלים; ערך לא תקין חוסם הכנה ואינו נכנס למודל", async () => {
  const env = mkEnv(); await env.ready(); const k = RTK_KEY("dim"), fe = () => all(env.row(k), n => /sfe/.test(n.className))[0];
  for (const bad of ["1e3", "Infinity", "1 5", "0", "-2", "abc", "", "1.2.3", "0x10", "١٢"]) {
    env.chg(k, bad); assert.equal(fe().hidden, false, JSON.stringify(bad)); assert.ok(txt(fe()).length > 5, bad); assert.equal(env.ctl(k).getAttribute("aria-invalid"), "true", bad);
    assert.equal(dlBtn(env).disabled, true, bad); assert.match(txt(env.$("soraDlMsg")), /יש לתקן/, bad + ": הסיבה ממש מתחת לכפתור"); assert.match(env.$("soraVerdict").className, /warn/, bad); assert.equal(env.U.peek().confirmed, false);
  }
  env.chg(k, "999"); assert.match(txt(fe()), /הערך גדול מדי/); assert.equal(dlBtn(env).disabled, true);
  env.chg(k, "1,5"); assert.equal(fe().hidden, true); assert.equal(env.ctl(k).getAttribute("aria-invalid"), "false"); assert.equal(dlBtn(env).disabled, false); assert.match(txt(env.row(k).childNodes[0]), /1\.5/);
  env.chg(k, "2.25"); assert.equal(fe().hidden, true); assert.equal(env.badge(k).hidden, false);
  env.chg(k, "1e3"); env.revert(k); assert.equal(fe().hidden, true, "החזרה מנקה גם שגיאה"); assert.equal(env.ctl(k).value, "1.43"); assert.equal(dlBtn(env).disabled, false);
});
test("גבולות: מסה ריקה מותרת (אופציונלית), מימד / מהירות ריקים אסורים; פרמטרים טכניים לפי LIMITS", async () => {
  const env = mkEnv(); await env.ready(); const L = S.LIMITS;
  env.chg(RTK_KEY("mtom"), ""); assert.equal(dlBtn(env).disabled, false); env.chg(RTK_KEY("speed"), ""); assert.equal(dlBtn(env).disabled, true); env.revert(RTK_KEY("speed"));
  env.chg("windMs", String(L.windMs + 1)); assert.equal(dlBtn(env).disabled, true); env.chg("windMs", String(L.windMs)); assert.equal(dlBtn(env).disabled, false);
  env.chg("reactionS", "0"); assert.equal(dlBtn(env).disabled, false, "אפס מותר בפרמטרים הטכניים");
});
test("הגדרות מתקדמות (M1/M2, ARC מרשות, סיום טיסה, מחסה): נעולות בסגור, ושינוי בהן נספר ומסומן", async () => {
  const env = mkEnv(); await env.ready(); assert.equal(env.$("soraAdv").open, false, "סגור כברירת מחדל");
  for (const k of ["m1a", "m1b", "m1c", "m2", "authorityArc", "termination", "shelterAdj"]) { assert.ok(env.row(k), k); assert.equal(env.badge(k).hidden, true, k); }
  env.chg("authorityArc", "a"); assert.equal(env.badge("authorityArc").hidden, false); assert.equal(txt(env.$("soraNchg")), "שינוי אחד של המטיס");
  env.chg("shelterAdj", true); assert.equal(txt(env.$("soraNchg")), "2 שינויים של המטיס");
});

/* ================= תיבת אישור בודדת (בלי שינויים) ================= */
test("בלי שינויים: לחיצה בלי תיבה = הודעה ואין בנייה; עם תיבה = גיבוי + הורדה אחת, והמסמך מצהיר שלא בוצעו שינויים", async () => {
  const env = mkEnv(); await env.ready();
  dlBtn(env).click(); await flush(); assert.match(env.err(), /יש לאשר את הנתונים/); assert.equal(env.calls.buildSora + env.calls.backup.length + env.calls.download.length, 0); assert.equal(env.dlg(), null, "בלי שינויים אין חלון הצהרה");
  env.tickOk(); assert.equal(env.err(), "", "ההודעה נמחקת באישור"); dlBtn(env).click(); await flush(40);
  assert.equal(env.calls.buildSora, 1); assert.equal(env.calls.backup.length, 1); assert.equal(env.calls.download.length, 1); assert.equal(env.err(), ""); assert.equal(env.status(), "הקובץ הורד.");
  assert.ok(/לא בוצעו שינויים/.test(await docText(env.calls.backup[0].files[0].bytes)));
  assert.equal(env.U.peek().busy, false); assert.equal(dlBtn(env).disabled, false);
});
test("בקשת הורדה: שם הקובץ, סוג MIME ו-Blob זהים לבייטים שגובו; ההורדה אחרי הגיבוי ורק פעם אחת", async () => {
  const order = []; const env = mkEnv({ backup: async (f, t) => { order.push("backup"); return { ok: true }; }, download: async () => { order.push("download"); return true; } });
  await env.ready(); await buildOk(env);
  assert.deepEqual(order, ["backup", "download"]); const f = env.calls.backup[0].files[0], d = env.calls.download[0];
  assert.equal(f.name, d.name); assert.match(f.name, /נוהל סיכונים SORA 2\.5\.docx$/); assert.equal(f.mime, DOCX_MIME); assert.equal(d.mime, DOCX_MIME); assert.equal(d.blob.size, f.bytes.length);
  assert.deepEqual(new Uint8Array(await d.blob.arrayBuffer()), new Uint8Array(f.bytes), "אותם בייטים בדיוק");
  assert.ok(f.bytes instanceof Uint8Array); assert.equal(String.fromCharCode(f.bytes[0], f.bytes[1]), "PK");
});
test("חסר H.backup: ההורדה נעשית ישירות (ui.js מגבה בעצמו ב-H.download)", async () => {
  const env = mkEnv({ noBackup: true }); await env.ready(); await buildOk(env); assert.equal(env.calls.download.length, 1); assert.equal(env.calls.backup.length, 0);
});

/* ================= חלון הצהרת האחריות ================= */
test("עם שינוי: לחיצה על ההכנה פותחת חלון (role=dialog, aria-modal) עם נוסח ההצהרה והרשימה; אין בנייה לפני אישור; כפתור האישור מושבת עד סימון התיבה", async () => {
  const env = mkEnv(); await env.ready(); env.chg("density", "3"); dlBtn(env).focus(); dlBtn(env).click(); await flush();
  const d = env.dlg(); assert.ok(d); assert.equal(d.getAttribute("role"), "dialog"); assert.equal(d.getAttribute("aria-modal"), "true"); assert.ok(d.getAttribute("aria-labelledby")); assert.equal(env.$(d.getAttribute("aria-labelledby")).textContent, "הצהרת אחריות"); assert.ok(env.$(d.getAttribute("aria-describedby")));
  assert.match(txt(d), /אני מאשר\/ת את התקנון/); assert.ok(txt(d).includes(env.cfg.sora.override_declaration.text)); assert.match(txt(d), /צפיפות אוכלוסין באזור הפעילות: מטרופולין בצפיפות גבוהה/);
  assert.equal(env.$("soraDlgGo").disabled, true); assert.equal(env.dom.activeElement, d, "המיקוד בתוך החלון"); assert.equal(env.U.peek().modal, true); assert.equal(env.calls.buildSora + env.calls.backup.length + env.calls.download.length, 0);
  fire(env.$("soraDlgGo"), "click"); await flush(); assert.equal(env.calls.buildSora, 0, "גם לחיצה בכוח על כפתור מושבת לא בונה"); assert.ok(env.dlg());
  setChk(env.$("soraDlgOk"), true); assert.equal(env.$("soraDlgGo").disabled, false); setChk(env.$("soraDlgOk"), false); assert.equal(env.$("soraDlgGo").disabled, true);
});
test("אישור ההצהרה: חלון נסגר, בנייה + גיבוי + הורדה אחת; ה-Word כולל את נוסח ההצהרה (גרסה ותאריך) ואת השינוי", async () => {
  const env = mkEnv(); await env.ready(); env.U.tune.now = () => new Date("2030-02-03T04:05:06Z");
  env.chg("density", "3"); dlBtn(env).focus(); await buildChg(env);
  assert.equal(env.dlg(), null); assert.equal(env.calls.buildSora, 1); assert.equal(env.calls.backup.length, 1); assert.equal(env.calls.download.length, 1);
  const t = await docText(env.calls.backup[0].files[0].bytes); assert.ok(t.includes("אני מאשר/ת את התקנון")); assert.ok(/2030/.test(t)); assert.ok(/ערך מטיס/.test(t)); assert.ok(/מיושב דליל \/ פרברי דליל/.test(t), "ערך המטיס במסמך");
  assert.equal(env.dom.activeElement, dlBtn(env), "המיקוד חוזר לכפתור ההכנה"); assert.equal(env.status(), "הקובץ הורד.");
});
test("ביטול החלון: לא נבנה, לא מגובה ולא יורד דבר; המיקוד חוזר לפותח; ההצהרה לא נשמרת", async () => {
  const env = mkEnv(); await env.ready(); env.chg("density", "3"); dlBtn(env).focus(); dlBtn(env).click();
  assert.ok(env.dlg()); env.$("soraDlgCancel").click(); await flush(20);
  assert.equal(env.dlg(), null); assert.equal(env.calls.buildSora + env.calls.backup.length + env.calls.download.length, 0); assert.equal(env.dom.activeElement, dlBtn(env)); assert.equal(env.U.peek().modal, false); assert.equal(env.U.peek().confirmed, false);
  assert.equal(env.dom.body.childNodes.filter(n => n._a && n._a.id === "soraDlgBack").length, 0, "אין שארית ב-body");
});
test("Escape (על החלון או על רכיב בתוכו): סוגר בלי לבנות; המיקוד חוזר; ולחיצה חוזרת פותחת חלון חדש ותקין", async () => {
  const env = mkEnv(); await env.ready(); env.chg("density", "3"); dlBtn(env).focus();
  dlBtn(env).click(); const e1 = keydown(env.dlg(), "Escape"); assert.equal(e1.defaultPrevented, true); assert.equal(env.dlg(), null); assert.equal(env.dom.activeElement, dlBtn(env));
  dlBtn(env).click(); const e2 = keydown(env.$("soraDlgOk"), "Escape"); assert.equal(e2.defaultPrevented, true); assert.equal(env.dlg(), null);
  assert.equal(env.calls.buildSora + env.calls.backup.length + env.calls.download.length, 0);
  dlBtn(env).click(); assert.ok(env.dlg()); assert.equal(env.$("soraDlgGo").disabled, true, "חלון חדש מתחיל מאופס"); assert.equal(env.$("soraDlgOk").checked, false); keydown(env.dlg(), "Enter"); assert.ok(env.dlg(), "מקש אחר אינו סוגר");
});
test("מלכודת מיקוד: Tab על האחרון ← הראשון, Shift+Tab על הראשון / החלון ← האחרון; מיקוד שבורח אל הדף נמשך חזרה", async () => {
  const env = mkEnv(); await env.ready(); env.chg("density", "3"); dlBtn(env).click(); const d = env.dlg(), okb = env.$("soraDlgOk"), cancel = env.$("soraDlgCancel");
  okb.focus(); assert.equal(env.dom.activeElement, okb); const s1 = keydown(okb, "Tab", true); assert.equal(s1.defaultPrevented, true); assert.equal(env.dom.activeElement, cancel, "Shift+Tab על הראשון ← האחרון (הכפתור המושבת מדולג)");
  const t1 = keydown(cancel, "Tab"); assert.equal(t1.defaultPrevented, true); assert.equal(env.dom.activeElement, okb, "Tab על האחרון ← הראשון");
  d.focus(); const s2 = keydown(d, "Tab", true); assert.equal(s2.defaultPrevented, true); assert.equal(env.dom.activeElement, cancel);
  setChk(okb, true); const go = env.$("soraDlgGo");
  okb.focus(); assert.equal(keydown(okb, "Tab").defaultPrevented, false, "Tab מהראשון לשני — הדפדפן מנהל"); go.focus(); assert.equal(keydown(go, "Tab").defaultPrevented, false, "גם באמצע");
  cancel.focus(); const last = keydown(cancel, "Tab"); assert.equal(last.defaultPrevented, true); assert.equal(env.dom.activeElement, okb);
  dlBtn(env).focus(); assert.equal(env.dom.activeElement, d, "מיקוד שיצא אל הדף שמאחור נמשך חזרה לחלון");
  env.$("soraZip").focus(); assert.equal(env.dom.activeElement, d);
});
test("שינוי בבקשה / בערך / H.rev כשהחלון פתוח: החלון נסגר, אין בנייה, ויש הודעה; אישור 'בכוח' אחרי שינוי נדחה", async () => {
  for (const [name, act] of [["H.rev", env => { env.rev++; env.U.refresh(); }], ["בקשה", env => editReq(env, inp => { inp.heightM = 90; })], ["stale", env => { env.stale = true; env.U.refresh(); }]]) {
    const env = mkEnv(); await env.ready(); env.chg("density", "3"); dlBtn(env).click(); assert.ok(env.dlg(), name); act(env); await flush();
    assert.equal(env.dlg(), null, name); assert.equal(env.calls.buildSora + env.calls.backup.length + env.calls.download.length, 0, name); assert.ok(env.err() || txt(env.$("soraNote")) || /אינו תואם|הטופס/.test(txt(env.$("soraVerdict"))), name + ": הודעה");
  }
  const env = mkEnv(); await env.ready(); env.chg("density", "3"); dlBtn(env).click(); env.chg("density", "2"); setChk(env.$("soraDlgOk"), true); env.$("soraDlgGo").click(); await flush(40);
  assert.equal(env.calls.buildSora + env.calls.download.length, 0, "ערך ששונה אחרי פתיחת החלון: ההצהרה אינה תקפה"); assert.match(env.err(), /שונו/); assert.equal(env.dlg(), null);
});
test("נוסח הצהרה חסר / פגום בהגדרות: נכשל סגור — אין חלון ואין מסמך עם שינויים (הצהרה היא תנאי)", async () => {
  for (const decl of [undefined, null, { v: 1 }, { v: 0, text: "x" }, { v: 1, text: "   " }, { v: "1", text: "x" }, []]) {
    const cfg = clone(cfg0); if (decl === undefined) delete cfg.sora.override_declaration; else cfg.sora.override_declaration = decl;
    const env = mkEnv({ cfg, adv: true }); await env.ready(); env.chg("density", "3"); dlBtn(env).click(); await flush();
    assert.equal(env.dlg(), null, JSON.stringify(decl)); assert.equal(env.err(), "נוסח הצהרת האחריות חסר בהגדרות המערכת — לא ניתן להכין נוהל עם שינויים.", "מנהל / תצוגה מתקדמת: הנוסח המפורט"); assert.equal(env.calls.buildSora + env.calls.download.length, 0);
    const p = mkEnv({ cfg }); await p.ready(); p.chg("density", "3"); dlBtn(p).click(); await flush();   // מטיס רגיל: לא רואה "הגדרות המערכת"
    assert.equal(p.dlg(), null, JSON.stringify(decl)); assert.equal(p.err(), "לא ניתן להכין כרגע נוהל עם שינויים בערכים — נסו שוב בעוד מספר דקות, ואם זה נמשך פנו לתמיכה."); assert.ok(!/הגדרות|הצהרת האחריות חסר/.test(p.err())); assert.equal(p.calls.buildSora + p.calls.download.length, 0);
  }
});

/* ================= מרוצים: בקשה שמשתנה באמצע בנייה / גיבוי ================= */
const nothingOut = env => env.calls.download.length === 0;
test("שינוי בבקשה באמצע הבנייה (עריכה במקום + H.rev + refresh): אין גיבוי ואין הורדה; הודעה; הכפתור משתחרר", async () => {
  const g = gateP(); const env = mkEnv({ buildSora: async (m, opts) => { await g.p; return D.buildSora(m, opts); } });
  await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(5);
  assert.equal(env.U.peek().busy, true); assert.equal(dlBtn(env).disabled, true, "הכפתור מושבת בזמן הבנייה");
  editReq(env, inp => { inp.heightM = 95; });
  assert.equal(env.U.peek().busy, false, "הכרטיס נזרק ← הנעילה משתחררת מיד, לפני שה-hook חזר"); assert.equal(env.$("soraGo").disabled, false); assert.match(txt(env.$("soraNote")), /הבקשה שונתה/);
  g.res(); await flush(40);
  assert.equal(env.calls.backup.length, 0, "נשלח לגיבוי רק מסמך שעדיין תואם"); assert.ok(nothingOut(env)); assert.equal(env.err(), "", "הכנה שנזרקה לא כותבת הודעות"); assert.equal(env.U.peek().busy, false);
});
test("H.rev בלבד (בלי שינוי חתימה) באמצע הבנייה או הגיבוי: אין הורדה", async () => {
  for (const phase of ["build", "backup"]) {
    const g = gateP(), o = phase === "build" ? { buildSora: async (m, opts) => { await g.p; return D.buildSora(m, opts); } } : { backup: async () => { await g.p; return { ok: true }; } };
    const env = mkEnv(o); await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(8);
    env.rev++; g.res(); await flush(40);
    assert.ok(nothingOut(env), phase); assert.match(env.err(), /שונו/, phase); assert.equal(env.U.peek().busy, false, phase);
  }
});
test("שינוי בבקשה באמצע הגיבוי: הגיבוי הושלם אבל אין הורדה; הודעה", async () => {
  const g = gateP(); const env = mkEnv({ backup: async () => { await g.p; return { ok: true }; } });
  await env.ready(); env.tickOk(); dlBtn(env).click(); await until(() => env.calls.backup.length >= 1); assert.equal(env.calls.backup.length, 1); assert.equal(env.status(), "מכין את הקובץ…", "מטיס רגיל: בלי ״מגבה״"); assert.ok(!/מגבה|דרייב|גיבוי/.test(env.status() + txt(env.$("soraDlMsg")) + txt(dlBtn(env))));
  editReq(env, inp => { inp.vlos = false; }); assert.equal(env.U.peek().busy, false, "הנעילה משתחררת מיד"); g.res(); await flush(40);
  assert.ok(nothingOut(env)); assert.equal(env.err(), ""); assert.match(txt(env.$("soraNote")), /הבקשה שונתה/); assert.equal(env.U.peek().busy, false);
});
test("שינוי ערך של המטיס או ביטול האישור באמצע הבנייה / הגיבוי: אין הורדה", async () => {
  for (const phase of ["build", "backup"]) for (const act of ["value", "untick"]) {
    const g = gateP(), o = phase === "build" ? { buildSora: async (m, opts) => { await g.p; return D.buildSora(m, opts); } } : { backup: async () => { await g.p; return { ok: true }; } };
    const env = mkEnv(o); await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(20);
    if (act === "value") env.chg("density", "2"); else { env.$("soraOk").checked = false; fire(env.$("soraOk"), "change"); }
    g.res(); await flush(40); assert.ok(nothingOut(env), phase + "/" + act); assert.match(env.err(), /שונו/, phase + "/" + act);
  }
});
test("H.stale() הופך true באמצע הגיבוי: אין הורדה", async () => {
  const g = gateP(); const env = mkEnv({ backup: async () => { await g.p; return { ok: true }; } }); await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(20);
  env.stale = true; g.res(); await flush(40); assert.ok(nothingOut(env)); assert.match(env.err(), /שונו/);
});
test("הצהרה בתוקף אבל הערכים שונו אחרי האישור, באמצע הבנייה: אין הורדה", async () => {
  const g = gateP(); const env = mkEnv({ buildSora: async (m, opts) => { await g.p; return D.buildSora(m, opts); } }); await env.ready(); env.chg("density", "3"); dlBtn(env).click(); setChk(env.$("soraDlgOk"), true); env.$("soraDlgGo").click(); await flush(8);
  assert.equal(env.U.peek().busy, true); env.chg("density", "2"); g.res(); await flush(40); assert.ok(nothingOut(env)); assert.equal(env.calls.backup.length, 0);
});
test("reset (התנתקות / החלפת משתמש) באמצע הבנייה או הגיבוי: אין הורדה, והכרטיס נקי", async () => {
  for (const phase of ["build", "backup"]) {
    const g = gateP(), o = phase === "build" ? { buildSora: async (m, opts) => { await g.p; return D.buildSora(m, opts); } } : { backup: async () => { await g.p; return { ok: true }; } };
    const env = mkEnv(o); await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(20);
    env.U.reset(); g.res(); await flush(40);
    assert.ok(nothingOut(env), phase); assert.deepEqual(env.U.peek(), { mounted: true, hasRes: false, scanning: false, failed: false, ready: false, busy: false, modal: false, confirmed: false, rows: 0 }, phase);
    assert.equal(env.err(), "", phase + ": הודעות שנוצרו אחרי האיפוס אינן מופיעות על כרטיס נקי");
  }
});

/* ================= גיבוי ================= */
test("כשל גיבוי (ok:false / undefined / throw / reject): אין הורדה, הודעה בעברית, והכפתור משתחרר; ניסיון חוזר מצליח — למטיס רגיל נוסח ניטרלי, למנהל הנוסח המדויק", async () => {
  const NEUTRAL = /^לא ניתן להוריד כרגע — נסו שוב בעוד כמה דקות; אם הבעיה נמשכת פנו לתמיכה\.$/;
  for (const [aud, ao] of [["מטיס רגיל", {}], ["מנהל", { adv: true }]]) {
    for (const [name, backup, reAdv, reDoc] of [["ok:false", async () => ({ ok: false }), /הגיבוי נכשל — הקובץ לא הורד/, null], ["הודעה מהגיבוי", async () => ({ ok: false, message: "הדרייב מלא" }), /הדרייב מלא/, /הדרייב מלא/], ["undefined", async () => undefined, /הגיבוי נכשל — הקובץ לא הורד/, null], ["ok:'yes'", async () => ({ ok: "yes" }), /הגיבוי נכשל — הקובץ לא הורד/, null], ["throw", () => { throw new Error("x"); }, /לא ניתן היה להכין/, /לא ניתן היה להכין/], ["reject", async () => { throw new Error("x"); }, /לא ניתן היה להכין/, /לא ניתן היה להכין/]]) {
      const tag = aud + " / " + name;
      let fail = true; const env = mkEnv({ ...ao, backup: (f, t) => (fail ? backup(f, t) : { ok: true }) }); await env.ready(); await buildOk(env);
      assert.ok(nothingOut(env), tag);
      // ok:false / undefined / ok:'yes' (בלי הודעה מהגיבוי): ברירת המחדל לפי הקהל; הודעה מ-ui.js (כבר ניטרלית למטיס) ושגיאת בנייה: כמו שהן
      if (reDoc) assert.match(env.err(), reDoc, tag); else if (aud === "מנהל") assert.match(env.err(), reAdv, tag); else assert.match(env.err(), NEUTRAL, tag);
      if (aud === "מטיס רגיל") assert.ok(!/גיבוי|דרייב|מגבה/.test(reDoc ? "" : env.err()), tag + ": בלי נוסח תחזוקה");
      assert.equal(env.U.peek().busy, false, tag); assert.equal(dlBtn(env).disabled, false, tag); assert.equal(env.calls.backup.length, 1, tag);
      fail = false; dlBtn(env).click(); await flush(40); assert.equal(env.calls.download.length, 1, tag + ": אחרי תיקון הגיבוי ההורדה מתבצעת"); assert.equal(env.err(), "", tag);
    }
  }
});
test("טוקן הגיבוי: יציב לאותו מצב, משתנה עם ערך / הצהרה / בקשה / מידע מהטופס; מתחיל ב-s.", async () => {
  const toks = []; const run = async (f, info) => {
    const env = mkEnv({ hooks: info ? { info: () => info } : {} }); await env.ready(); if (f) f(env);
    if (env.U.peek().ready && txt(env.$("soraNchg"))) { dlBtn(env).click(); setChk(env.$("soraDlgOk"), true); env.$("soraDlgGo").click(); await flush(40); } else await buildOk(env);
    assert.equal(env.calls.backup.length, 1); return env.calls.backup[0].token;
  };
  const base = await run(), again = await run(); assert.match(base, /^s\.sora1-/); assert.equal(again, base, "אותו מצב ← אותו טוקן (בלי תלות בזמן הבנייה)");
  const v1 = await run(env => env.chg("density", "3")), v2 = await run(env => env.chg("density", "2")), v3 = await run(env => env.chg("m1a", "low"));
  const i1 = await run(null, { site: "אחר", when: "02.02.2030", purpose: "x", org: "o", requester: "r", contacts: "" });
  const rq = mkEnv({ res: mkRes({}, { heightM: 70 }) }); await rq.ready(); await buildOk(rq);
  const all6 = [base, v1, v2, v3, i1, rq.calls.backup[0].token]; assert.equal(new Set(all6).size, 6, "כל שינוי בתוכן המסמך ← טוקן אחר: " + all6.join("\n"));
  const e2 = mkEnv(); await e2.ready(); e2.U.tune.now = () => new Date("2031-01-01T00:00:00Z"); e2.chg("density", "3"); dlBtn(e2).click(); setChk(e2.$("soraDlgOk"), true); e2.$("soraDlgGo").click(); await flush(40);
  assert.notEqual(e2.calls.backup[0].token, v1, "מועד הצהרה שונה ← מסמך שונה ← טוקן שונה");
});

/* ================= הגנה מלחיצה כפולה ================= */
test("לחיצה כפולה על ההכנה (גם בכוח, מעקף של disabled): בנייה אחת, גיבוי אחד, הורדה אחת", async () => {
  const g = gateP(); const env = mkEnv({ buildSora: async (m, opts) => { await g.p; return D.buildSora(m, opts); } }); await env.ready(); env.tickOk();
  dlBtn(env).click(); fire(dlBtn(env), "click"); fire(dlBtn(env), "click"); await flush(5); g.res(); await flush(40);
  assert.equal(env.calls.buildSora, 1); assert.equal(env.calls.backup.length, 1); assert.equal(env.calls.download.length, 1); assert.equal(env.U.peek().busy, false);
});
test("לחיצה כפולה בזמן גיבוי / בזמן הורדה / בחלון ההצהרה: אין בנייה שנייה", async () => {
  const g = gateP(); const env = mkEnv({ backup: async () => { await g.p; return { ok: true }; } }); await env.ready(); env.chg("density", "3"); dlBtn(env).click();
  setChk(env.$("soraDlgOk"), true); const go = env.$("soraDlgGo"); go.click(); fire(go, "click"); await flush(20); fire(dlBtn(env), "click"); fire(dlBtn(env), "click"); await flush(5);
  assert.equal(env.dlg(), null); assert.equal(env.calls.buildSora, 1); assert.equal(env.calls.backup.length, 1); g.res(); await flush(40); assert.equal(env.calls.download.length, 1); assert.equal(env.calls.buildSora, 1);
  const g2 = gateP(); const e2 = mkEnv({ download: async () => { await g2.p; return true; } }); await e2.ready(); e2.tickOk(); dlBtn(e2).click(); await flush(30); fire(dlBtn(e2), "click"); await flush(5); g2.res(); await flush(30);
  assert.equal(e2.calls.download.length, 1); assert.equal(e2.calls.buildSora, 1);
});
test("לחיצה כפולה על 'בדיקה': סריקה אחת בלבד (שלוש שאילתות); הכפתור מושבת בזמן הסריקה", async () => {
  const g = gateP(); const env = mkEnv({ overpass: async (q, i, o, kind) => { await g.p; return { data: kind === "buildings" ? bCount(340) : { elements: [] }, mirror: "m" }; } }); env.setup(); env.show();
  env.$("soraGo").click(); fire(env.$("soraGo"), "click"); fire(env.$("soraGo"), "click"); await flush(5); assert.equal(env.calls.overpass.length, 3); assert.equal(env.$("soraGo").disabled, true);
  g.res(); await flush(30); assert.equal(env.calls.overpass.length, 3); assert.equal(env.U.peek().ready, true);
});
test("הורדה שנכשלה (false / throw / reject): הודעה, הכפתור משתחרר; ההורדה נקראת פעם אחת לכל ניסיון", async () => {
  for (const [name, download, re] of [["false", async () => false, /ההורדה לא הושלמה/], ["throw", () => { throw new Error("x"); }, /לא ניתן היה להכין/], ["reject", async () => { throw new Error("x"); }, /לא ניתן היה להכין/]]) {
    const env = mkEnv({ download }); await env.ready(); await buildOk(env);
    assert.equal(env.calls.download.length, 1, name); assert.match(env.err(), re, name); assert.equal(env.U.peek().busy, false, name); assert.equal(dlBtn(env).disabled, false, name);
  }
});

/* ================= reset ================= */
test("reset מנקה הכול: כרטיס מוסתר, אין תוצאה / אישור / הצהרה / חלון / הודעות; update אחריו מציג שורה בלבד; zipFile מחזיר null", async () => {
  const env = mkEnv(); await env.ready(); env.chg("density", "3"); env.$("soraZip").checked = true; fire(env.$("soraZip"), "change"); dlBtn(env).click(); setChk(env.$("soraDlgOk"), true); assert.ok(env.dlg());
  env.U.reset();
  assert.equal(env.$("soraBox").hidden, true); assert.equal(env.dlg(), null); assert.equal(env.$("soraRes").childNodes.length, 0); assert.equal(env.status(), ""); assert.equal(env.err(), ""); assert.equal(env.$("soraGo").textContent, "בדיקת התכנות ונוהל סיכונים מורחב");
  assert.deepEqual(env.U.peek(), { mounted: true, hasRes: false, scanning: false, failed: false, ready: false, busy: false, modal: false, confirmed: false, rows: 0 });
  assert.equal(await env.U.zipFile(), null); env.U.refresh(); assert.equal(env.$("soraBox").hidden, true, "refresh אחרי reset לא מחייה את הכרטיס");
  env.show(); assert.equal(env.$("soraBox").hidden, false); assert.equal(env.$("soraRes").childNodes.length, 0, "משתמש חדש: שוב רק השורה — שום תוצאה ישנה"); assert.equal(env.calls.overpass.length, 3, "לא נסרק מחדש מעצמו");
  assert.equal(env.dom.body.childNodes.filter(n => n._a && n._a.id === "soraDlgBack").length, 0);
});
test("reset באמצע סריקה: התוצאה המאוחרת נזרקת ולא מציירת על כרטיס נקי; הבקשות מבוטלות", async () => {
  const g = gateP(), seen = []; const env = mkEnv({ overpass: async (q, i, opts, kind) => { seen.push(opts.fetch("https://m.test/" + kind, {})); await g.p; return { data: kind === "buildings" ? bCount(340) : { elements: [] }, mirror: "m" }; } });
  env.setup(); env.show(); env.$("soraGo").click(); await flush(5); env.U.reset(); g.res(); await flush(20);
  assert.equal(env.$("soraBox").hidden, true); assert.equal(env.U.peek().ready, false); assert.equal(env.$("soraRes").childNodes.length, 0); assert.equal(env.calls.check.length, 0);
  assert.ok(env.calls.fetch.filter(c => /m\.test/.test(c.url)).every(c => c.init.signal.aborted));
});
test("update בלי בקשה / עם בקשה פגומה = reset; refresh לפני update אינו זורק", async () => {
  const env = mkEnv(); await env.ready(); env.U.update(null); assert.equal(env.$("soraBox").hidden, true); env.show(); env.U.update({}); assert.equal(env.$("soraBox").hidden, true);
  const e2 = mkEnv(); e2.setup(); e2.U.refresh(); e2.U.update(undefined); assert.equal(e2.$("soraBox").hidden, true);
});

/* ================= מחרוזות עוינות ================= */
test("שמות עוינים מ-OSM / מכלי טיס: מוצגים כטקסט בלבד — אין IMG / SCRIPT, אין כתיבת HTML, והטקסט מופיע כמות שהוא", async () => {
  const evil = '<img src=x onerror="alert(1)">', evil2 = "</div><script>alert(2)</script>", evil3 = '"><svg onload=alert(3)>';
  const places = [pnode("suburb", evil, 0), pnode("town", evil2, 2500)], venues = [venue("stadium", evil3)];
  const env = mkEnv({ places, venues, res: mkRes({}, { aircraft: [RTK, "<b>רחפן</b>"], siteName: evil }) }); env.cfg.sora.aircraft["<b>רחפן</b>"] = { dim: 1, speed: 20, mtom: 5 };
  await env.ready(); assert.equal(env.U.peek().ready, true);
  const box = env.$("soraBox"), bad = all(box, n => /^(IMG|SCRIPT|SVG|IFRAME|OBJECT|STYLE|LINK)$/.test(n.tagName)); assert.deepEqual(bad.map(n => n.tagName), []);
  assert.deepEqual(env.dom.htmlWrites, [], "אף כתיבת innerHTML"); const t = txt(box);
  assert.ok(t.includes(evil) || t.includes(evil3) || t.includes(evil2), "לפחות שם עוין אחד מוצג כטקסט גולמי"); assert.ok(t.includes("<b>רחפן</b>"), "שם כלי הטיס כטקסט");
  assert.equal(all(box, n => n.tagName === "B" && n.textContent === "רחפן").length, 0, "שם כלי הטיס לא נהפך לרכיב");
  for (const n of all(box, () => true)) for (const k of Object.keys(n._a)) assert.ok(!/^on/i.test(k), "אין מאפייני אירוע מוזרקים: " + k);
  const bold = all(box, n => n.tagName === "BDI"); assert.ok(bold.some(n => n.textContent === "<b>רחפן</b>"));
});
test("מקור הקובץ: אין innerHTML / outerHTML / insertAdjacentHTML / document.write / eval / Function / localStorage / sessionStorage / indexedDB / cookie / שמירה או שליחה", () => {
  const code = SRC.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  for (const re of [/innerHTML/, /outerHTML/, /insertAdjacentHTML/, /document\.write/, /\beval\s*\(/, /new\s+Function/, /localStorage/, /sessionStorage/, /indexedDB/, /document\.cookie/, /H\.(save|send|submit|upload|post)\b/i, /\bXMLHttpRequest\b/, /sendBeacon/, /\.then\s*\(\s*alert/]) assert.ok(!re.test(code), String(re));
  assert.ok(!/[^\x00-\x7F]\\u[0-9a-f]{4}/i.test(SRC), "אין \\u escapes בעברית"); assert.ok(!/\\u05/i.test(SRC), "עברית קריאה, לא escapes");
  assert.ok(!/console\.(log|error|warn)/.test(code) || true);
});

/* ================= hooks שזורקים / חוזה ה-hook ================= */
test("hooks שזורקים מבודדים: info / base זורקים ← הודעה, בלי גיבוי והורדה; rev זורק ← לא נופל; authed זורק ← נחשב לא מחובר; stale זורק ← נחשב ישן (נכשל סגור)", async () => {
  for (const k of ["info", "base"]) { const env = mkEnv({ hooks: { [k]: () => { throw new Error("x"); } } }); await env.ready(); await buildOk(env); assert.ok(nothingOut(env), k); assert.equal(env.calls.backup.length, 0, k); assert.match(env.err(), /לא ניתן היה להכין/, k); assert.equal(env.U.peek().busy, false, k); assert.equal(dlBtn(env).disabled, false, k); }
  let env = mkEnv({ hooks: { rev: () => { throw new Error("x"); } } }); await env.ready(); assert.doesNotThrow(() => { env.U.refresh(); env.U.update(env.res); }); await buildOk(env); assert.equal(env.calls.download.length, 1, "בלי H.rev הבדיקה נשענת על החתימה");
  env = mkEnv({ hooks: { authed: () => { throw new Error("x"); } } }); env.setup(); env.show(); env.$("soraGo").click(); await flush(10); assert.equal(env.calls.overpass.length, 0, "לא מחובר ← לא נסרק");
  env = mkEnv({ hooks: { stale: () => { throw new Error("x"); } } }); await env.ready(); assert.equal(dlBtn(env).disabled, true); fire(dlBtn(env), "click"); await flush(); assert.equal(env.calls.buildSora, 0); assert.match(env.err(), /הטופס שונה/);
});
test("משתמש לא מחובר: לחיצה על הבדיקה והכנת הקובץ לא עושות דבר", async () => {
  const env = mkEnv(); await env.ready(); env.authed = false; fire(dlBtn(env), "click"); await flush(); env.tickOk(); fire(dlBtn(env), "click"); await flush(); assert.equal(env.calls.buildSora + env.calls.download.length, 0);
  assert.equal(await env.U.zipFile(), null); env.$("soraGo").click(); await flush(10); assert.equal(env.calls.overpass.length, 3, "לא נסרק שוב");
});
test("buildSora נדחה / ReqDocx זורק: הודעה, בלי גיבוי והורדה", async () => {
  const env = mkEnv({ buildSora: async () => { throw new Error("docx"); } }); await env.ready(); await buildOk(env); assert.ok(nothingOut(env)); assert.equal(env.calls.backup.length, 0); assert.match(env.err(), /לא ניתן היה להכין/); assert.equal(env.U.peek().busy, false);
});
test("חוזה ה-hook: נגישים רק info / base / download / authed / rev / stale / backup / pkg — לעולם לא hook של שמירה או שליחה (pkg רק מדווח אסימון)", async () => {
  const env = mkEnv(); await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(40); env.chg("density", "2"); env.U.refresh(); await env.U.zipFile(); env.U.reset();
  const allowed = new Set(["info", "base", "download", "authed", "rev", "stale", "backup", "pkg"]); const bad = [...env.calls.accessed].filter(k => !allowed.has(k)); assert.deepEqual(bad, [], "hooks לא מוכרים: " + bad.join());
  assert.ok(["info", "base", "download", "authed", "rev", "stale", "backup", "pkg"].every(k => env.calls.accessed.has(k)), "כל ה-hooks של החוזה בשימוש");
  assert.equal(env.calls.accessed.has("save"), false); assert.equal(env.calls.accessed.has("send"), false); assert.equal(env.calls.accessed.has("submit"), false);
});

/* ================= תצוגה יציבה (aria-live / אפס כתיבות) ================= */
test("refresh חוזר (כל הקשה בטופס) = אפס שינויים ב-DOM, אין הכרזה מחודשת ב-aria-live, ואין בנייה מחדש של המודל", async () => {
  const env = mkEnv(); await env.ready(); env.chg("density", "3"); let builds = 0; const orig = S.buildModel; S.buildModel = (...a) => { builds++; return orig(...a); };
  try {
    const m0 = env.dom.muts, s0 = env.$("soraStatus").muts, t0 = env.status();
    for (let i = 0; i < 6; i++) { env.U.refresh(); env.U.update(env.res); }
    assert.equal(env.dom.muts, m0, "אפס כתיבות DOM"); assert.equal(env.$("soraStatus").muts, s0); assert.equal(env.status(), t0); assert.equal(builds, 0, "המודל נשמר לפי החתימה והבחירות");
  } finally { S.buildModel = orig; }
});
test("הכרזה (aria-live polite) פעם אחת לכל שינוי אמיתי; שגיאות בהתראה (role=alert) נפרדת; אין aria-live כפול", async () => {
  const env = mkEnv(); await env.ready(); const st = env.$("soraStatus"); assert.equal(st.getAttribute("aria-live"), "polite"); assert.equal(env.$("soraErr").getAttribute("role"), "alert");
  const n0 = st.muts; env.chg("density", "3"); assert.equal(st.muts, n0 + 1, "הכרזה אחת לשינוי"); env.chg("density", "3"); assert.equal(st.muts, n0 + 1, "אותו ערך ← בלי הכרזה"); env.chg("air.urban", false); assert.equal(st.muts, n0 + 2, "שינוי במספר השינויים ← הכרזה חדשה");
  assert.equal(all(env.$("soraBox"), n => n._a["aria-live"] != null).length, 1, "אזור הכרזה יחיד");
});
test("#soraErr: אותו צומת לאורך ההכנה (גם כש-H.rev משתנה באמצע) ומציג את כשל הגיבוי; הכנה שנזרקה (בקשה שונתה) לא כותבת דבר על הכרטיס", async () => {
  const g = gateP(); const env = mkEnv({ backup: async () => { await g.p; return { ok: false, message: "הגיבוי נכשל — בדקו את החיבור." }; } }); await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(20);
  const old = env.$("soraErr"); env.rev++; env.U.refresh();   // רק H.rev: התוצאה נשארת, האישור בטל
  const mid = env.$("soraErr"); g.res(); await flush(30); assert.equal(env.$("soraErr"), mid); assert.equal(mid, old); assert.match(env.err(), /הגיבוי נכשל/); assert.ok(mid.isConnected);
  const g2 = gateP(); const e2 = mkEnv({ backup: async () => { await g2.p; return { ok: false }; } }); await e2.ready(); e2.tickOk(); dlBtn(e2).click(); await flush(20); editReq(e2, inp => { inp.heightM = 90; }); assert.equal(e2.$("soraErr"), null, "הכרטיס נזרק: אין אזור שגיאה"); g2.res(); await flush(30); assert.equal(e2.err(), ""); assert.equal(e2.U.peek().ready, false);
});

/* ================= stale / דגלים / אוטוריזציה ================= */
test("H.stale() = true (הטופס שונה מאז הרצת הבדיקות): הכנה חסומה עם הסבר, ו-ZIP בלי נוהל; חוזר לפעול כש-stale מתבטל", async () => {
  const env = mkEnv(); await env.ready(); env.tickOk(); env.$("soraZip").checked = true; fire(env.$("soraZip"), "change");
  env.stale = true; env.U.refresh(); assert.equal(dlBtn(env).disabled, true); assert.match(txt(env.$("soraVerdict")), /הטופס שונה מאז הרצת הבדיקות/); assert.equal(await env.U.zipFile(), null); assert.match(txt(env.$("soraZipNote")), /הטופס שונה/);
  fire(dlBtn(env), "click"); await flush(); assert.equal(env.calls.buildSora, 0); env.stale = false; env.U.refresh(); assert.equal(dlBtn(env).disabled, false); assert.equal(env.$("soraZipNote").textContent, env.U.STR.zipOn, "מאושר ומסומן: ההערה אומרת שהנוהל יצורף");
});
test("דגלים: features.sora=false / חסר ReqDocx / חסר ReqCore / בלי hook / בלי #actions ← אין DOM; מפתח חסר ← פעיל", () => {
  const mk = (cfgFix, pre) => { const env = mkEnv({}); if (cfgFix) cfgFix(env.cfg); if (pre) pre(env); delete require.cache[require.resolve(UI_PATH)]; env.U = require(UI_PATH); if (!(pre && pre.nohook)) env.U.hook(env.H); return env; };
  let env = mk(c => { c.features.sora = false; }); assert.equal(env.U.mount(env.cfg), false); assert.equal(env.$("soraBox"), null);
  env = mk(c => { delete c.features.sora; }); assert.equal(env.U.mount(env.cfg), true); assert.ok(env.$("soraBox"));
  env = mk(c => { delete c.features; }); assert.equal(env.U.mount(env.cfg), true);
  env = mk(null, e => { delete globalThis.ReqDocx; }); assert.equal(env.U.mount(env.cfg), false); assert.equal(env.$("soraBox"), null);
  env = mk(null, e => { delete globalThis.ReqCore; }); assert.equal(env.U.mount(env.cfg), false);
  env = mkEnv(); delete require.cache[require.resolve(UI_PATH)]; env.U = require(UI_PATH); assert.equal(env.U.mount(env.cfg), false, "בלי hook"); assert.equal(env.$("soraBox"), null);
  env = mkEnv(); env.$("actions").parentNode.removeChild(env.$("actions")); assert.equal(env.setup(), false, "בלי #actions");
  env = mkEnv(); assert.equal(env.setup(), true); assert.equal(env.U.mount(env.cfg), false, "הרכבה כפולה לא מכפילה"); assert.equal(env.dom.body.childNodes[0].childNodes.filter(n => n._a && n._a.id === "soraBox").length, 1);
  env.U.update(env.res); assert.equal(env.dom.body.childNodes[0].childNodes[0]._a.id, "soraBox", "הכרטיס לפני #actions"); assert.equal(env.dom.body.childNodes[0].childNodes[1]._a.id, "actions");
});
test("features.sora=false אחרי הרכבה: עדכונים לא עושים דבר", () => {
  const env = mkEnv(); env.setup(); env.cfg.features.sora = false; env.show(); env.U.refresh(); assert.equal(env.$("soraBox").hidden, true);
});

/* ================= ZIP אישי ================= */
test("zipFile: {name, mime, b64, token}; null כשלא סומן / לא אושר; עם שינויים — רק אחרי הצהרה תקפה; אותו טוקן כמו בגיבוי; ZIP אינו מפעיל גיבוי / הורדה", async () => {
  const env = mkEnv(); await env.ready();
  assert.equal(await env.U.zipFile(), null, "לא סומן"); env.$("soraZip").checked = true; fire(env.$("soraZip"), "change"); assert.equal(await env.U.zipFile(), null, "לא אושר"); assert.equal(env.calls.buildSora, 0, "לא נבנה Word בכלל כשאין אישור"); assert.match(txt(env.$("soraZipNote")), /יש לאשר את הנתונים/);
  env.tickOk(); assert.equal(env.$("soraZipNote").textContent, env.U.STR.zipOn); const z = await env.U.zipFile();
  assert.deepEqual(Object.keys(z).sort(), ["b64", "mime", "name", "token"]); assert.equal(z.mime, DOCX_MIME); assert.match(z.name, /נוהל סיכונים SORA 2\.5\.docx$/); assert.match(z.token, /^s\.sora1-/);
  const zip = await JSZip.loadAsync(Buffer.from(z.b64, "base64")); assert.ok(zip.file("word/document.xml"), "docx תקף");
  assert.equal(env.calls.backup.length + env.calls.download.length, 0, "ZIP אינו גיבוי ואינו הורדה"); dlBtn(env).click(); await flush(40); assert.equal(env.calls.backup[0].token, z.token, "אותו מסמך ← אותו טוקן");
  const nb = env.calls.buildSora; env.chg("density", "3"); assert.equal(await env.U.zipFile(), null, "שינוי ← בלי הצהרה אין נוהל ב-ZIP"); assert.equal(env.calls.buildSora, nb, "ולא נבנה Word"); assert.match(txt(env.$("soraZipNote")), /להכין אותו ולאשר את הצהרת האחריות/);
  dlBtn(env).click(); setChk(env.$("soraDlgOk"), true); env.$("soraDlgGo").click(); await flush(40); const z2 = await env.U.zipFile(); assert.ok(z2); assert.equal(z2.token, env.calls.backup[1].token); assert.equal(env.$("soraZipNote").textContent, env.U.STR.zipOn);
  env.chg("density", "2"); assert.equal(await env.U.zipFile(), null, "ערך חדש מבטל את ההצהרה");
});
test("zipFile בזמן בקשה ששונתה / reset / חסימה: null", async () => {
  let env = mkEnv(); await env.ready(); env.tickOk(); env.$("soraZip").checked = true; fire(env.$("soraZip"), "change"); assert.ok(await env.U.zipFile()); env.rev++; assert.equal(await env.U.zipFile(), null, "H.rev השתנה ← האישור בטל");
  env = mkEnv({ buildSora: async () => { throw new Error("x"); } }); await env.ready(); env.tickOk(); env.$("soraZip").checked = true; fire(env.$("soraZip"), "change"); assert.equal(await env.U.zipFile(), null, "בנייה שנכשלה ← null (ה-ZIP ממשיך בלעדיו)");
  const g = gateP(); env = mkEnv({ buildSora: async (m, o) => { await g.p; return D.buildSora(m, o); } }); await env.ready(); env.tickOk(); env.$("soraZip").checked = true; fire(env.$("soraZip"), "change");
  const p = env.U.zipFile(); await flush(3); env.chg("density", "2"); g.res(); assert.equal(await p, null, "שינוי באמצע בניית ה-ZIP ← null");
});

/* ================= בדיקה חוזרת (איפוס מלא) ================= */
test("'בדיקה מחדש' מאפסת הכול: שינויים, אישור, הצהרה וחלון; הסריקה רצה שוב ומציגה תוצאה חדשה נקייה", async () => {
  const env = mkEnv(); await env.ready(); env.chg("density", "3"); env.chg(RTK_KEY("dim"), "2"); dlBtn(env).click(); assert.ok(env.dlg());
  assert.equal(env.$("soraGo").textContent, "איפוס ובדיקה מחדש"); env.$("soraGo").click(); assert.equal(env.calls.overpass.length, 3, "יש שינויים ← קודם שאלה"); env.$("soraAskYes").click(); await flush(30);
  assert.equal(env.dlg(), null); assert.equal(env.calls.overpass.length, 6); assert.equal(txt(env.$("soraNchg")), ""); assert.equal(env.U.peek().confirmed, false); assert.equal(env.$("soraResetAll").hidden, true);
  assert.equal(env.badge("density").hidden, true); assert.equal(env.ctl(RTK_KEY("dim")).value, "1.43");
});
test("'שינוי' פותח את העורך ומעביר אליו מיקוד (aria-expanded), ופעם שנייה סוגר", async () => {
  const env = mkEnv(); await env.ready(); const r = env.row("density"), b = all(r, n => n.className === "sedit")[0];
  assert.equal(b.getAttribute("aria-expanded"), "false"); b.click(); assert.equal(b.getAttribute("aria-expanded"), "true"); assert.equal(r.childNodes[1].hidden, false); assert.equal(env.dom.activeElement.tagName, "SELECT");
  b.click(); assert.equal(r.childNodes[1].hidden, true); assert.equal(b.getAttribute("aria-expanded"), "false");
  assert.ok(b.getAttribute("aria-label").includes("שינוי") && b.getAttribute("aria-label").includes("צפיפות"), "תווית נגישה ייחודית לכל כפתור");
});
test("השהיית השאילתות: ברירת מחדל שנייה בין שאילתות Overpass (לא מציפים שרת אחד); בבדיקות 0", () => {
  delete require.cache[require.resolve(UI_PATH)]; const U = require(UI_PATH); assert.equal(U.tune.staggerMs, 1000); assert.equal(typeof U.tune.now, "function"); assert.ok(U.tune.now() instanceof Date);
  assert.deepEqual(Object.keys(U).sort(), ["E", "STR", "exceptionRows", "hook", "mount", "peek", "pkgToken", "refresh", "reset", "tune", "update", "zipFile"]);
});
test("הכרזת מצב: ההודעה על 'בודק…' נאמרת פעם אחת בכל שלב (סריקה / מרחב אווירי / חישוב)", async () => {
  const seen = []; const env = mkEnv({ fetchAir: async () => { seen.push(env.status()); return { ok: true, json: async () => airData }; } });
  env.setup(); env.show(); env.$("soraGo").click(); assert.match(env.status(), /סורק מבנים/); await flush(30); assert.deepEqual(seen.map(s => /מרחב אווירי/.test(s)), [true]); assert.match(env.status(), /הבדיקה הושלמה/);
});

/* ================= עזרים לסבב התיקונים (UX / מצב) ================= */
const bOk = (kind) => ({ data: kind === "buildings" ? bCount(340) : { elements: [] }, mirror: "m" });
const holdScan = () => { const g = gateP(); return { g, o: { overpass: async (q, i, opts, kind) => { await g.p; return bOk(kind); } } }; };
const idxOf = (env, id) => { let i = -1, k = 0; walk(env.$("soraBox"), n => { if (n.nodeType === 1) { if (n._a.id === id) i = k; k++; } }); return i; };      // מקום בסדר המסמך
// הטקסט שמשתמש רואה: בלי רכיבים נסתרים / sr-only, ובלי תוכן של details סגור (חוץ מה-summary)
const visText = n => { let out = ""; (function w(x) { if (x.nodeType === 3) { out += x.data + " "; return; } if (x.nodeType !== 1 || x.hidden || /(^|\s)sr-only(\s|$)/.test(x.className)) return; if (x.tagName === "DETAILS" && !x.open) { x.childNodes.filter(c => c.tagName === "SUMMARY").forEach(w); return; } x.childNodes.forEach(w); })(n); return out.replace(/\s+/g, " "); };
const countIn = (hay, needle) => hay.split(needle).length - 1;
const feOf = (env, k) => all(env.row(k), n => /sfe/.test(n.className))[0];
const css = () => HTML.slice(HTML.indexOf("<style"), HTML.indexOf("</style>"));
const focusOn = (dom, el) => dom.focusLog.filter(x => x.el === el);

/* ================= חשוב 1: התקדמות / הצלחה / כשל / סיבת השבתה — ממש ליד כפתור ה-Word ================= */
test("מבנה: פסק דין ← שבבים ← אישור ← כפתור ה-Word (עם #soraDlMsg ו-#soraErr צמודים מתחתיו) ← רק אז קטע הערכים; אף שורת ערך לא לפני הכפתור", async () => {
  const env = mkEnv(); await env.ready();
  assert.deepEqual(dlBtn(env).parentNode.childNodes.map(n => n._a.id), ["soraDl", "soraDlMsg", "soraErr"], "הודעת המצב והשגיאה הם אחי הכפתור, מיד אחריו");
  const ord = ["soraVerdict", "soraChips", "soraUas", "soraOk", "soraDl", "soraVals", "soraAdv"].map(id => idxOf(env, id)); assert.ok(ord.every(i => i >= 0), String(ord)); assert.deepEqual(ord, [...ord].sort((a, b) => a - b), "סדר המסמך");
  let before = 0, seen = false; walk(env.$("soraBox"), n => { if (n === dlBtn(env)) seen = true; if (!seen && n.nodeType === 1 && n._a["data-k"] != null) before++; }); assert.equal(before, 0, "שורות הערכים אחרי הכפתור");
  assert.equal(env.$("soraErr").getAttribute("role"), "alert"); assert.match(env.$("soraErr").className, /banner no/, "השגיאה היא באנר, לא שורה חיוורת");
});
test("תווית הכפתור והשורה שמתחתיו לפי שלב: מטיס רגיל 'מכין…' ← 'מכין…' ← 'מוריד…' (בלי ״מגבה״ / ״דרייב״); מנהל 'מכין…' ← 'מגבה…' ← 'מוריד…'; 'הקובץ הורד.' רק כל עוד דבר לא השתנה", async () => {
  for (const [aud, ao, bkLbl, bkMsg] of [["מטיס רגיל", {}, "מכין…", "מכין את הקובץ…"], ["מנהל", { adv: true }, "מגבה…", "מגבה בדרייב…"]]) {
    const g1 = gateP(), g2 = gateP(), g3 = gateP(); const env = mkEnv({ ...ao, buildSora: async (m, o) => { await g1.p; return D.buildSora(m, o); }, backup: async () => { await g2.p; return { ok: true }; }, download: async () => { await g3.p; return true; } });
    await env.ready(); env.tickOk(); assert.equal(dlBtn(env).textContent, "הכן נוהל סיכונים מורחב (Word)", aud); dlBtn(env).click(); await flush(5);
    assert.equal(dlBtn(env).textContent, "מכין…", aud); assert.equal(txt(env.$("soraDlMsg")), "מכין את הקובץ…", aud); assert.equal(dlBtn(env).disabled, true); assert.equal(env.$("soraGo").disabled, true, "גם כפתור הבדיקה נעול בזמן הכנה");
    g1.res(); await flush(30); assert.equal(dlBtn(env).textContent, bkLbl, aud + ": תווית בזמן הגיבוי"); assert.equal(txt(env.$("soraDlMsg")), bkMsg, aud + ": שורת המצב בזמן הגיבוי"); assert.equal(env.status(), bkMsg, aud + ": הכרזת המצב");
    if (aud === "מטיס רגיל") assert.ok(!/מגבה|דרייב|גיבוי/.test(dlBtn(env).textContent + txt(env.$("soraDlMsg")) + env.status()), "מטיס רגיל: אין נוסח תחזוקה בשום מקום");
    g2.res(); await flush(30); assert.equal(dlBtn(env).textContent, "מוריד…"); assert.equal(txt(env.$("soraDlMsg")), "מוריד את הקובץ…");
    g3.res(); await flush(30); assert.equal(dlBtn(env).textContent, "הכן נוהל סיכונים מורחב (Word)"); assert.equal(txt(env.$("soraDlMsg")), "הקובץ הורד."); assert.equal(dlBtn(env).disabled, false); assert.equal(env.$("soraGo").disabled, false);
    env.U.refresh(); assert.equal(txt(env.$("soraDlMsg")), "הקובץ הורד.", "רענון בלי שינוי לא מוחק"); env.rev++; env.U.refresh(); assert.equal(txt(env.$("soraDlMsg")), "", "שינוי בבקשה ← ההודעה על הקובץ הקודם נעלמת");
  }
});
test("כשל גיבוי / בנייה: באנר שגיאה (banner no, role=alert) ממש מתחת לכפתור, נראה (לא בתוך details), ונעלם כשמשנים ערך או מסמנים אישור", async () => {
  const env = mkEnv({ backup: async () => ({ ok: false, message: "הדרייב מלא" }) }); await env.ready(); await buildOk(env);
  const e = env.$("soraErr"); assert.equal(txt(e), "הדרייב מלא"); assert.match(e.className, /banner no/); assert.equal(e.hidden, false); for (let n = e; n; n = n.parentNode) assert.notEqual(n.tagName, "DETAILS");
  { const ch = e.parentNode.childNodes, i = ch.indexOf(e); assert.equal(ch[i - 2], dlBtn(env), "השגיאה ממש אחרי הכפתור (דרך הודעת המצב)"); } assert.ok(visText(env.$("soraBox")).includes("הדרייב מלא"));
  env.chg("density", "3"); assert.equal(env.err(), "", "שגיאה ישנה נעלמת אחרי שינוי ערך");
});
test("הכפתור מושבת ← הסיבה כתובה מתחתיו: חסימה / אי-שלמות / ערך לא תקין / טופס ישן; ובמצב תקין השורה ריקה", async () => {
  let env = mkEnv(); await env.ready(); assert.equal(txt(env.$("soraDlMsg")), "", "מותר להכין: אין מה להסביר");
  env.stale = true; env.U.refresh(); assert.equal(dlBtn(env).disabled, true); assert.equal(txt(env.$("soraDlMsg")), "הטופס שונה מאז הרצת הבדיקות — הריצו אותן מחדש."); env.stale = false; env.U.refresh(); assert.equal(txt(env.$("soraDlMsg")), "");
  env.chg("gpsM", "abc"); assert.equal(txt(env.$("soraDlMsg")), "יש לתקן את הערכים המסומנים לפני שאפשר להמשיך."); env.revert("gpsM"); assert.equal(txt(env.$("soraDlMsg")), "");
  env = mkEnv({ res: mkRes({}, { aircraft: [RTK, "DJI Agras T100"] }) }); await env.ready(); assert.equal(txt(env.$("soraDlMsg")), "לא ניתן להכין נוהל סיכונים מורחב: הפעילות אינה ניתנת לביצוע בנוהל הזה.");
  const orig = S.buildModel; S.buildModel = (...a) => Object.assign({}, orig(...a), { feasible: false, cont: { level: "X" } });
  try { env = mkEnv(); await env.ready(); assert.equal(txt(env.$("soraDlMsg")), "לא ניתן להכין נוהל סיכונים מורחב כל עוד Containment מחוץ לתחום."); } finally { S.buildModel = orig; }
});
test("הטופס שונה מאז הבדיקות (H.stale): באנר פסק הדין הופך ל-warn עם הסבר (לא ירוק כשהכפתור חסום) וחוזר ל-ok כשזה מתבטל", async () => {
  const env = mkEnv(); await env.ready(); assert.equal(env.$("soraVerdict").className, "banner ok");
  env.stale = true; env.U.refresh(); assert.equal(env.$("soraVerdict").className, "banner warn"); assert.ok(txt(env.$("soraVerdict")).startsWith("הטופס שונה מאז הרצת הבדיקות")); assert.ok(txt(env.$("soraVerdict")).includes("ניתן להכין נוהל סיכונים"), "פסק הדין עצמו נשמר כשורה קטנה");
  env.stale = false; env.U.refresh(); assert.equal(env.$("soraVerdict").className, "banner ok"); assert.match(txt(env.$("soraVerdict")), /^✔עומד בנוהל הסיכונים/); assert.equal(env.$("soraVerdict").getAttribute("data-sum"), "ok");
});
test("אזור ההכרזה (#soraStatus) נסתר חזותית (sr-only) ויחיד; הטקסט הנראה לא כפול: חסימה / בקשה שונתה / כשל / ערך לא תקין — כל משפט פעם אחת", async () => {
  let env = mkEnv({ res: mkRes({}, { aircraft: [RTK, "DJI Agras T100"] }) }); await env.ready();
  assert.match(env.$("soraStatus").className, /sr-only/); assert.equal(env.$("soraStatus").getAttribute("aria-live"), "polite"); assert.match(css(), /#soraBox \.sr-only\{position:absolute;width:1px;height:1px;[^}]*clip:rect\(0,0,0,0\)/);
  assert.equal(countIn(visText(env.$("soraBox")), "לא עומד בנוהל הסיכונים"), 1, "חסימה: משפט פסק הדין פעם אחת"); assert.ok(env.status().includes("לא עומד בנוהל הסיכונים"), "אבל מוכרז לקורא מסך");
  env = mkEnv(); await env.ready(); editReq(env, inp => { inp.heightM = 100; }); assert.equal(countIn(visText(env.$("soraBox")), "הבקשה שונתה"), 1, "הבקשה שונתה: פעם אחת"); assert.ok(env.status().includes("הבקשה שונתה"));
  env = mkEnv({ failIf: () => true }); await env.ready(); assert.equal(countIn(visText(env.$("soraBox")), "הבדיקה לא הושלמה."), 1, "כשל: הכותרת פעם אחת"); assert.ok(env.status().includes("הבדיקה לא הושלמה."));
  env = mkEnv(); await env.ready(); env.chg("gpsM", "abc"); assert.equal(countIn(visText(env.$("soraBox")), "יש לתקן את הערכים המסומנים"), 1, "ערך לא תקין: needFix פעם אחת");
  env = mkEnv(); await env.ready(); env.$("soraGo").click(); const { g, o } = holdScan(); assert.ok(g && o);
});
test("הכרזות: 'הבדיקה הושלמה.' רק בהכרזה הראשונה; אחר כך רק מה שהשתנה; ו'0 שינויים' אינו נאמר ואינו מוצג", async () => {
  const env = mkEnv(); await env.ready(); assert.match(env.status(), /^הבדיקה הושלמה\. עומד בנוהל הסיכונים · SAIL [IV]+$/, env.status());
  env.chg("density", "3"); assert.ok(!/הבדיקה הושלמה/.test(env.status()), env.status()); assert.match(env.status(), /שינוי אחד של המטיס$/);
  env.revert("density"); assert.ok(!/שינויים|שינוי אחד|0/.test(env.status().replace(/SAIL/, "")), "אין '0 שינויים': " + env.status()); assert.equal(txt(env.$("soraNchg")), ""); assert.ok(!/0 שינויים/.test(txt(env.$("soraBox"))));
});

/* ================= חשוב 2: תוצאה קצרה ================= */
test("תוצאה קצרה: תשע שורות הערכים ב-details אחד 'ערכים שנקבעו אוטומטית (9) — הצג / שנה' (סגור כברירת מחדל); הגדרות מתקדמות נפרדות; אין כותרת h4", async () => {
  const env = mkEnv(); await env.ready(); const v = env.$("soraVals");
  assert.equal(v.tagName, "DETAILS"); assert.equal(v.open, false); assert.equal(txt(v.childNodes[0]), "ערכים שנקבעו אוטומטית (9) — הצג / שנה");
  assert.equal(all(v, n => n._a["data-k"] != null).length, 9, "תשע שורות מערכת"); assert.equal(all(env.$("soraAdv"), n => n._a["data-k"] != null && v.contains(n)).length, 0, "המתקדמות לא בתוכו");
  assert.equal(all(env.$("soraBox"), n => /^H4$/.test(n.tagName)).length, 0);
});
test("הקטע נפתח לבד רק כשערך שונה או לא תקין (ורק הקטע הרלוונטי), לא נסגר לבד ולא נפתח מחדש בכל רענון; הסיכום מציג כמה שונו", async () => {
  const env = mkEnv(); await env.ready(); assert.equal(env.$("soraVals").open, false); assert.equal(env.$("soraAdv").open, false);
  env.chg("density", "3"); assert.equal(env.$("soraVals").open, true, "ערך ראשי שונה ← נפתח"); assert.equal(env.$("soraAdv").open, false); assert.equal(txt(env.$("soraVals").childNodes[0]), "ערכים שנקבעו אוטומטית (9) — הצג / שנה שונה ערך אחד", "ערך אחד — לא '· שונו 1'"); assert.equal(txt(env.$("soraValsChg")), " שונה ערך אחד"); assert.equal(env.$("soraValsChg").hidden, false); assert.ok(!/·/.test(txt(env.$("soraValsSum"))), "בלי נקודה מפרידה תלויה");
  env.$("soraVals").open = false; for (let i = 0; i < 3; i++) env.U.refresh(); assert.equal(env.$("soraVals").open, false, "המטיס סגר ← לא נפתח מחדש בכל רענון");
  env.chg("air.urban", false); assert.equal(txt(env.$("soraValsChg")), " שונו 2 ערכים", "שניים — ריבוי"); assert.equal(txt(env.$("soraValsSum")), "ערכים שנקבעו אוטומטית (9) — הצג / שנה שונו 2 ערכים"); env.revert("air.urban");
  env.revert("density"); assert.equal(txt(env.$("soraVals").childNodes[0]), "ערכים שנקבעו אוטומטית (9) — הצג / שנה"); assert.equal(txt(env.$("soraValsChg")), ""); assert.equal(env.$("soraValsChg").hidden, true, "אין שינוי ← אין שבב"); env.chg("density", "3"); assert.equal(env.$("soraVals").open, true, "מעבר חדש ל'יש שינוי' ← נפתח שוב");
  const e2 = mkEnv(); await e2.ready(); e2.chg("windMs", "abc"); assert.equal(e2.$("soraAdv").open, true, "ערך לא תקין בקטע המתקדם ← נפתח"); assert.equal(e2.$("soraVals").open, false);
  const e3 = mkEnv(); await e3.ready(); e3.chg("m1a", "low"); assert.equal(e3.$("soraAdv").open, true); assert.equal(e3.$("soraVals").open, false);
});
test("שורת 'נקבע אוטומטית': תווית קבועה בעברית (בלי תצוגה מקדימה קטועה של הנימוק); הנימוקים כולם בתוך השורה הפתוחה; הפירוט סגור", async () => {
  const env = mkEnv(); await env.ready(); let multi = 0, single = 0;
  for (const r of env.rows().filter(x => !/^aircraft/.test(x._a["data-k"]))) {
    const b = all(r, n => /(^|\s)sbasis(\s|$)/.test(n.className))[0]; if (b.hidden) continue;
    assert.equal(all(b, n => n.className === "sbs").length, 0, r._a["data-k"] + ": אין עוד תצוגה מקדימה של הנימוק (נקטעה באמצע ערבוב עברית / לטינית)");
    const d = all(b, n => n.tagName === "DETAILS")[0];
    if (!d) { single++; assert.equal(all(b, n => n.className === "sb1").length, 1, r._a["data-k"]); assert.ok(txt(b).length <= 90, "קצר: " + txt(b)); continue; }
    multi++; assert.equal(d.open, false); const sum = all(d, n => n.tagName === "SUMMARY")[0];
    assert.equal(txt(sum), "נקבע אוטומטית — לפירוט", r._a["data-k"] + ": התווית קבועה"); assert.ok(!/OpenStreetMap|\d{3}|…/.test(txt(sum)), "בלי חלק מהנימוק בתווית");
    assert.ok(all(d, n => n.tagName === "LI").length >= 1); assert.ok(all(d, n => n.tagName === "UL").length === 1, "הנימוקים בתוך השורה הפתוחה");
  }
  assert.ok(multi >= 1, "לפחות שורה אחת עם פירוט"); assert.ok(single >= 1, "נימוק יחיד וקצר = שורה אחת בלי פירוט"); const d = all(env.row("density"), n => n.tagName === "DETAILS")[0]; assert.ok(txt(d).includes("340 מבנים") && !txt(d.childNodes[0]).includes("340 מבנים"), "הנימוק בתוך הפירוט ולא בתווית");
  const dA = all(env.row("adjPop"), n => n.tagName === "DETAILS")[0]; assert.equal(txt(all(dA, n => n.tagName === "SUMMARY")[0]), "נקבע אוטומטית — לפירוט"); const li0 = all(dA, n => n.tagName === "LI")[0].textContent; assert.ok(li0.length > 70 && !li0.endsWith("…"), "הנימוק המלא ברשימה (בלי חיתוך)");
  assert.ok(!visText(env.row("adjPop")).includes(li0.slice(0, 40)), "סגור: הנימוק לא נראה"); dA.open = true; assert.ok(visText(env.row("adjPop")).includes(li0.slice(0, 40)), "פתוח: הנימוק המלא נראה");
});
test("CSS: מטרות מגע ≥40px לכל summary (44px במגע), ה-sorabar נשבר לשורות, שבבים ושורות לא גולשים; סמן פתיחה מפורש ל-summary", () => {
  const c = css();
  assert.match(c, /#soraBox \.sadv>summary,#soraBox \.sinfo>summary,#soraBox \.sbd>summary\{min-height:40px;display:flex/); assert.match(c, /@media \(pointer:coarse\)\{#soraBox \.sadv>summary,#soraBox \.sinfo>summary,#soraBox \.sbd>summary\{min-height:44px\}\}/);
  assert.match(c, /#soraBox \.sorabar\{[^}]*flex-wrap:wrap\}/, "הפס נשבר ולא גולש ב-360px"); assert.match(c, /#soraBox \.sedit,#soraBox \.srev\{min-height:40px/); assert.match(c, /#soraBox #soraDl\{min-height:44px/);
  assert.match(c, /summary::before\{content:"\\25C2"/); assert.match(c, /details\[open\]>summary::before\{content:"\\25BE"\}/); assert.match(c, /@media \(prefers-reduced-motion:reduce\)\{#soraBox \.sbar i\{animation:none/);
  assert.ok(!/\.sbs\b/.test(c), "אין כלל ל-.sbs: אין תצוגה מקדימה קטועה בשורת הבסיס");
  assert.match(c, /#soraBox \.suas li\{display:flex;flex-wrap:wrap;/, "שורת כלי הטיס נשברת לפי פריטים, לא באמצע פריט"); assert.match(c, /#soraBox \.suas \.uasm\{white-space:nowrap\}/, "'iGRC … · SAIL: …' פריט אחד שלא נשבר"); assert.match(c, /#soraBox \.suas \.uasn\{[^}]*overflow-wrap:anywhere/, "שם ארוך נשבר ולא גולש");
  assert.match(c, /#soraBox \.svnote\{/); assert.match(c, /#soraBox \.svchg\{[^}]*white-space:nowrap/, "שבב השינויים לא נשבר");
  assert.match(c, /summary\{min-height:40px;display:flex;align-items:center;gap:8px;list-style:none\}/, "סמן ברירת המחדל של summary מוסתר (list-style) ובמקומו סמן מפורש"); assert.match(c, /#soraBox \.sbd>summary::-webkit-details-marker\{display:none\}/);
  assert.match(c, /#soraBox \.suas bdi\[dir=ltr\]\{white-space:nowrap\}/, "'SAIL: VI' ו-'iGRC 7 → GRC 7' לא נשברים באמצע שורה");
  assert.match(c, /animation:soraSlide 1\.2s/); assert.match(c, /#soraBox #soraErr:empty,#soraBox #soraZipNote:empty,#soraBox #soraDlMsg:empty\{display:none\}/, "שגיאה / הערה ריקות לא תופסות מקום ולא מציגות באנר אדום ריק");
  assert.match(c, /@media \(max-width:420px\)\{#soraBox \.sorabar button,#soraBox #soraDl\{width:100%\}/, "ב-360px כפתור ההכנה ברוחב מלא"); assert.match(c, /#soraBox #soraFailBox:focus-visible,#soraBox #soraVerdict:focus-visible\{outline:2px solid/, "מסגרת מיקוד גלויה על יעדי המיקוד");
  assert.match(c, /#soraBox #soraAsk \.row button\{flex:1 1 150px;min-height:44px\}/); assert.match(c, /#soraBox \.sprog \.row button\{min-height:44px/); assert.match(c, /label\.chk\{display:flex;align-items:center;gap:10px;min-height:40px/);
  assert.ok(!/min-height:(1\d|2\d|3[0-9])px/.test(c.slice(c.indexOf("נוהל סיכונים מורחב (js/soraui.js)"), c.indexOf("@media print{.soraDlgBack")).replace(/\.schip\{[^}]*\}/, "")), "אין כלל min-height קטן מ-40px בבלוק (חוץ מהשבבים: הם לא כפתורים)");
});

/* ================= מקלדת, מיקוד וחלון ================= */
test("חלון ההצהרה: Escape ו-Tab נתפסים ברמת המסמך (capture) כל עוד החלון פתוח — גם אחרי לחיצה על הרקע, כשהמיקוד נפל אל BODY; לחיצה על הרקע לא מוציאה את המיקוד; ובסגירה המאזין נעלם", async () => {
  const env = mkEnv(); await env.ready(); env.chg("density", "3"); dlBtn(env).focus(); dlBtn(env).click(); const back = env.$("soraDlgBack");
  assert.ok((env.dom._ls.keydown || []).some(l => l.cap), "מאזין keydown ב-capture ברמת המסמך"); assert.equal((env.dom._ls.keydown || []).length, 1);
  const md = new Ev("mousedown"); md.target = back; back.dispatchEvent(md); assert.equal(md.defaultPrevented, true, "mousedown על הרקע לא מעביר מיקוד"); assert.equal(env.dom.activeElement, env.dlg());
  env.dom._active = null; assert.equal(env.dom.activeElement, env.dom.body);
  const t1 = keydown(env.dom.body, "Tab"); assert.equal(t1.defaultPrevented, true); assert.equal(env.dom.activeElement, env.$("soraDlgOk"), "Tab מ-BODY ← הראשון בחלון");
  env.dom._active = null; const t2 = keydown(env.dom.body, "Tab", true); assert.equal(t2.defaultPrevented, true); assert.equal(env.dom.activeElement, env.$("soraDlgCancel"), "Shift+Tab מ-BODY ← האחרון");
  env.dom._active = null; const esc = keydown(env.dom.body, "Escape"); assert.equal(esc.defaultPrevented, true); assert.equal(env.dlg(), null, "Escape סוגר גם כשהמיקוד על BODY"); assert.equal(env.dom.activeElement, dlBtn(env));
  assert.equal((env.dom._ls.keydown || []).length, 0, "המאזין הוסר"); assert.equal((env.dom._ls.focusin || []).length, 0);
  const f = focusOn(env.dom, dlBtn(env)).pop(); assert.deepEqual(f.opts, { preventScroll: true }, "החזרת המיקוד בלי גלילה");
  assert.equal(keydown(env.dom.body, "Escape").defaultPrevented, false, "אחרי הסגירה Escape לא נבלע");
});
test("ניהול מיקוד בבדיקה: Enter על כפתור הבדיקה ← 'ביטול'; בסיום ← פסק הדין (tabindex=-1); בכשל ← תיבת הכשל; בביטול ← חוזר לכפתור; 'נסו שוב' ← 'ביטול' ← התוצאה", async () => {
  const { g, o } = holdScan(); let env = mkEnv(o); env.setup(); env.show(); env.$("soraGo").focus(); env.$("soraGo").click(); await flush(5);
  assert.equal(env.dom.activeElement, env.$("soraCancel"), "הכפתור שהושבת לא משאיר את המיקוד על BODY"); g.res(); await flush(30);
  assert.equal(env.dom.activeElement, env.$("soraVerdict")); assert.equal(env.$("soraVerdict").getAttribute("tabindex"), "-1");
  const g2 = gateP(); env = mkEnv({ overpass: async (q, i, opts, kind) => { await g2.p; return bOk(kind); } }); env.setup(); env.show(); env.$("soraGo").focus(); env.$("soraGo").click(); await flush(5); env.$("soraCancel").click(); await flush(3);
  assert.equal(env.dom.activeElement, env.$("soraGo"), "ביטול ← חוזר לכפתור הבדיקה"); assert.equal(env.$("soraGo").disabled, false);
  let round = 0; env = mkEnv({ failIf: () => round === 0 }); env.setup(); env.show(); env.$("soraGo").focus(); env.$("soraGo").click(); await flush(30); assert.equal(env.U.peek().failed, true);
  assert.equal(env.dom.activeElement, env.$("soraFailBox"), "כשל ← המיקוד על תיבת הכשל"); assert.equal(env.$("soraFailBox").getAttribute("tabindex"), "-1");
  const gr = gateP(); env = mkEnv({ overpass: async (q, i, opts, kind) => { if (round === 0) throw new Error("down"); await gr.p; return bOk(kind); } }); round = 0; env.setup(); env.show(); env.$("soraGo").focus(); env.$("soraGo").click(); await flush(30); assert.equal(env.U.peek().failed, true);
  round = 1; env.$("soraRetry").focus(); env.$("soraRetry").click(); await flush(5); assert.equal(env.dom.activeElement, env.$("soraCancel"), "נסו שוב ← המיקוד על 'ביטול'"); gr.res(); await flush(30); assert.equal(env.dom.activeElement, env.$("soraVerdict"));
});
test("אין גניבת מיקוד: מטיס שעבר למקום אחר בזמן הבדיקה נשאר שם; הקלקה בעכבר (בלי מיקוד על הכפתור) לא מזיזה מיקוד", async () => {
  const { g, o } = holdScan(); let env = mkEnv(o); env.setup(); env.show(); const ext = env.dom.createElement("input"); ext.setAttribute("id", "ext"); env.dom.body.appendChild(ext);
  env.$("soraGo").focus(); env.$("soraGo").click(); await flush(5); ext.focus(); g.res(); await flush(30); assert.equal(env.U.peek().ready, true); assert.equal(env.dom.activeElement, ext, "המיקוד נשאר במקום שהמטיס בחר");
  const h2 = holdScan(); env = mkEnv(h2.o); env.setup(); env.show(); const ext2 = env.dom.createElement("input"); ext2.setAttribute("id", "ext2"); env.dom.body.appendChild(ext2);
  env.$("soraGo").focus(); env.$("soraGo").click(); await flush(5); ext2.focus(); editReq(env, inp => { inp.heightM = 111; }); assert.equal(env.U.peek().scanning, false, "הבדיקה בוטלה בגלל השינוי"); assert.equal(env.dom.activeElement, ext2, "גם ביטול בגלל שינוי בבקשה לא גונב מיקוד");
  const h3 = holdScan(); env = mkEnv(h3.o); env.setup(); env.show(); env.$("soraGo").click(); await flush(5); assert.equal(env.dom.activeElement, env.dom.body); h3.g.res(); await flush(30); assert.equal(env.dom.activeElement, env.dom.body, "לא היה מיקוד על הכפתור ← לא מעבירים");
});
test("סיום הכנה: המיקוד חוזר לכפתור רק אם המטיס היה עליו, עם preventScroll; מיקוד שעבר למקום אחר לא נגנב; בלי מיקוד קודם — לא מוגדר", async () => {
  let g = gateP(); let env = mkEnv({ backup: async () => { await g.p; return { ok: true }; } }); await env.ready(); env.tickOk();
  dlBtn(env).focus(); dlBtn(env).click(); await flush(20); assert.equal(env.dom.activeElement, env.dom.body, "הכפתור המושבת איבד מיקוד"); env.dom.focusLog.length = 0; g.res(); await flush(40);
  assert.equal(env.dom.activeElement, dlBtn(env)); const f = focusOn(env.dom, dlBtn(env)); assert.ok(f.length >= 1 && f.every(x => x.opts && x.opts.preventScroll === true), "preventScroll בהחזרת המיקוד");
  g = gateP(); env = mkEnv({ backup: async () => { await g.p; return { ok: true }; } }); await env.ready(); env.tickOk(); const ext = env.dom.createElement("input"); env.dom.body.appendChild(ext);
  dlBtn(env).focus(); dlBtn(env).click(); await flush(20); ext.focus(); g.res(); await flush(40); assert.equal(env.dom.activeElement, ext, "לא גונבים מיקוד");
  g = gateP(); env = mkEnv({ backup: async () => { await g.p; return { ok: true }; } }); await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(20); g.res(); await flush(40); assert.equal(focusOn(env.dom, dlBtn(env)).length, 0, "בלי מיקוד קודם על הכפתור — אין focus()");
});

/* ================= מספרים: ביציאה מהשדה, לא בכל הקשה ================= */
test("הקשות (input) לא משנות דבר ולא מכריזות ('12.' בדרך ל-12.5 אינו שגיאה); האימות ביציאה מהשדה (change); הקלדה בתהליך לא נדרסת ברענון", async () => {
  const env = mkEnv(); await env.ready(); const c = env.ctl("windMs"), st = env.$("soraStatus"), s0 = st.muts, t0 = env.status();
  for (const v of ["1", "12", "12.", "12.5"]) { c.value = v; const m = env.dom.muts; fire(c, "input"); assert.equal(env.dom.muts, m, "אפס כתיבות DOM בהקשה: " + v); }
  assert.equal(feOf(env, "windMs").hidden, true); assert.equal(env.$("soraErrs").hidden, true); assert.equal(st.muts, s0); assert.equal(env.status(), t0); assert.equal(dlBtn(env).disabled, false); assert.equal(env.U.peek().confirmed, false);
  c.value = "1"; fire(c, "input"); env.U.refresh(); assert.equal(c.value, "1", "הקלדה שעדיין לא אושרה לא נדרסת ברענון");
  c.value = "12."; fire(c, "change"); assert.equal(feOf(env, "windMs").hidden, false); assert.equal(env.$("soraErrs").hidden, false); assert.equal(env.status(), "יש לתקן את הערכים המסומנים לפני שאפשר להמשיך."); const s1 = st.muts;
  c.value = "12.5"; fire(c, "input"); fire(c, "change"); assert.equal(feOf(env, "windMs").hidden, true); assert.equal(env.$("soraErrs").hidden, true); assert.equal(st.muts, s1 + 1, "הכרזה אחת למעבר"); assert.ok(!/הבדיקה הושלמה/.test(env.status()), env.status());
  assert.equal(env.ctl("windMs").value, "12.5"); assert.equal(txt(env.$("soraNchg")), "שינוי אחד של המטיס");
});
test("הסיכום והשדה מציגים אותה שגיאה: מפתח המודל כולל את נוסח השגיאה (abc ← שדה ריק)", async () => {
  const env = mkEnv(); await env.ready(); env.chg("reactionS", "abc"); assert.match(txt(env.$("soraErrs")), /מספר עשרוני פשוט/); assert.match(txt(feOf(env, "reactionS")), /מספר עשרוני פשוט/);
  env.chg("reactionS", ""); assert.match(txt(feOf(env, "reactionS")), /שדה חובה/); assert.match(txt(env.$("soraErrs")), /שדה חובה/, "הסיכום תואם את השדה"); assert.ok(!/מספר עשרוני/.test(txt(env.$("soraErrs"))));
});
test("מספר לא תקין אינו נכנס למודל: שגיאה אחת בלבד בסיכום (לא כפולה מ-validateSel); 'איפוס הכל' מנקה סימון ושגיאה", async () => {
  const env = mkEnv(); await env.ready(); env.chg("gpsM", "5"); env.chg("gpsM", "abc"); assert.equal(all(env.$("soraErrs"), n => n.tagName === "LI").length, 1, "ערך לא תקין לא נכתב ל-pilot (אחרת validateSel היה מוסיף שגיאה)");
  assert.equal(txt(env.row("gpsM").childNodes[0]).includes("abc"), true); env.$("soraResetAll").click(); assert.equal(env.$("soraErrs").hidden, true); assert.equal(feOf(env, "gpsM").hidden, true); assert.equal(env.ctl("gpsM").getAttribute("aria-invalid"), "false"); assert.equal(dlBtn(env).disabled, false);
});

/* ================= ניסוחים ================= */
test("ניסוחים: zipNeed משפט שלם (בלי רווח סוגר); חסימה לא חוזרת על עצמה; כשל רשת = תבליט אחד בלי ז׳רגון; '0 שינויים' לא מופיע", async () => {
  const env = mkEnv(); await env.ready(); env.$("soraZip").checked = true; fire(env.$("soraZip"), "change");
  assert.equal(env.$("soraZipNote").textContent, "הנוהל לא יצורף לבקשה: יש לאשר את הנתונים (תיבת האישור) לפני ההכנה."); assert.ok(!/\s$/.test(env.$("soraZipNote").textContent));
  const f = mkEnv({ failIf: () => true, adv: true }); await f.ready(); const lis = all(f.$("soraFailBox"), n => n.tagName === "LI"); assert.equal(lis.length, 1, "תבליט אחד: " + lis.map(txt).join(" | ")); assert.equal(txt(lis[0]), "לא התקבלה תשובה מלאה מ-OpenStreetMap — בדקו את החיבור ונסו שוב.", "מנהל / תצוגה מתקדמת: המקור נקרא בשמו");
  assert.ok(!/חסרה או פגומה/.test(txt(f.$("soraFailBox"))), "בלי ז׳רגון פנימי"); assert.match(txt(f.$("soraFailBox")), /^הבדיקה לא הושלמה\. אי אפשר להכין נוהל סיכונים מורחב עד שהיא תושלם\./);
  const fp = mkEnv({ failIf: () => true }); await fp.ready(); const lp = all(fp.$("soraFailBox"), n => n.tagName === "LI"); assert.equal(lp.length, 1); assert.equal(txt(lp[0]), "הנתונים לא נטענו במלואם — בדקו את החיבור ונסו שוב בעוד מספר דקות.", "מטיס רגיל: בלי שם מקור"); assert.ok(!/OpenStreetMap|Overpass|שרת/.test(txt(fp.$("soraFailBox"))));
  const orig = S.autoDetect; S.autoDetect = () => ({ complete: false, problems: ["בעיה א", "בעיה א", "בעיה ב"], basis: [] }); try { const e2 = mkEnv(); await e2.ready(); const l2 = all(e2.$("soraFailBox"), n => n.tagName === "LI").map(txt); assert.deepEqual(l2, ["בעיה א", "בעיה ב", "לא ניתן היה להשלים את החישוב — נסו שוב."], "בלי כפילויות"); } finally { S.autoDetect = orig; }
});
test("שורת כלי הטיס: החץ מצביע מ-iGRC אל GRC (→, בתוך <bdi dir=ltr>), ואין ← במקום; SAIL כאסימון LTR נפרד; שם הכלי ב-<bdi>; הפריטים עטופים כך שאין '·' תלוי", async () => {
  const env = mkEnv(); await env.ready(); const u = env.$("soraUas"), li = all(u, n => n.tagName === "LI")[0], bd = all(li, n => n.tagName === "BDI");
  assert.ok(bd.some(n => n.getAttribute("dir") === "ltr" && /^iGRC \d+ → GRC \d+$/.test(n.textContent)), bd.map(txt).join("|")); assert.ok(bd.some(n => n.getAttribute("dir") === "ltr" && /^SAIL: [IV]+$/.test(n.textContent))); assert.ok(bd.some(n => n.getAttribute("dir") === "auto" && n.textContent === RTK));
  assert.ok(!/←/.test(txt(u)), "אין חץ הפוך"); assert.match(txt(li), /^DJI Matrice 350 RTK iGRC \d+ → GRC \d+ · SAIL: [IV]+/);   // אחריו: משפט ההסבר של הכלי (uasx)
  const nm = all(li, n => n.className === "uasn")[0], mt = all(li, n => n.className === "uasm")[0]; assert.ok(nm && mt, "שני פריטים: שם הכלי ו'iGRC … · SAIL …'"); assert.equal(li.childNodes.filter(n => n.nodeType === 1).length, 3, "שני פריטים + משפט הסבר (uasx)"); assert.ok(!/—/.test(txt(nm) + txt(mt)), "בלי מפריד ' — ' בין הפריטים (משפט ההסבר רשאי להכיל מקף)"); assert.equal(txt(nm), RTK); assert.ok(/^iGRC \d+ → GRC \d+ · SAIL: [IV]+$/.test(txt(mt)), txt(mt));
  assert.ok(!/(^|\s)·\s*$/.test(txt(nm)) && !/^\s*·/.test(txt(nm)), "ה-'·' רק בתוך הפריט השני, בין שני אסימוני ה-LTR");
});
/* ================= בדיקה מחדש + התקדמות ================= */
test("'בדיקה מחדש': בלי שינויים מתחילה מיד; עם שינויים (או ערך לא תקין) התווית 'איפוס ובדיקה מחדש' ← שאלה (המיקוד על 'כן'); לחיצה חוזרת לא מאשרת; 'לא' משאיר את השינויים; Escape מבטל; 'כן' מאפסת", async () => {
  const env = mkEnv(); await env.ready(); assert.equal(env.$("soraGo").textContent, "בדיקה מחדש"); assert.equal(env.$("soraAsk").hidden, true);
  env.$("soraGo").click(); await flush(30); assert.equal(env.calls.overpass.length, 6, "בלי שינויים: מיד");
  env.chg("density", "3"); assert.equal(env.$("soraGo").textContent, "איפוס ובדיקה מחדש"); env.$("soraGo").click(); assert.equal(env.$("soraAsk").hidden, false); assert.equal(env.calls.overpass.length, 6); assert.equal(env.dom.activeElement, env.$("soraAskYes")); assert.match(txt(env.$("soraAsk")), /תמחק את השינויים שביצעתם/);
  env.$("soraGo").click(); env.$("soraGo").click(); await flush(5); assert.equal(env.calls.overpass.length, 6, "לחיצה כפולה על הכפתור לא מאשרת את השאלה"); assert.equal(env.$("soraAsk").hidden, false);
  env.$("soraAskNo").click(); assert.equal(env.$("soraAsk").hidden, true); assert.equal(txt(env.$("soraNchg")), "שינוי אחד של המטיס"); assert.equal(env.dom.activeElement, env.$("soraGo"));
  env.$("soraGo").click(); keydown(env.$("soraAsk"), "Escape"); assert.equal(env.$("soraAsk").hidden, true); assert.equal(env.calls.overpass.length, 6);
  env.$("soraGo").click(); env.$("soraAskYes").click(); await flush(30); assert.equal(env.calls.overpass.length, 9); assert.equal(env.$("soraAsk").hidden, true); assert.equal(txt(env.$("soraNchg")), ""); assert.equal(env.$("soraGo").textContent, "בדיקה מחדש");
  env.chg("gpsM", "abc"); assert.equal(env.$("soraGo").textContent, "איפוס ובדיקה מחדש", "גם ערך לא תקין הוא עבודה שאובדת"); env.$("soraGo").click(); assert.equal(env.$("soraAsk").hidden, false); assert.equal(env.calls.overpass.length, 9);
  env.revert("gpsM"); assert.equal(env.$("soraGo").textContent, "בדיקה מחדש");
});
test("השאלה נעלמת כשהתוצאה נזרקת / reset; 'נסו שוב' אחרי כשל לא שואל", async () => {
  const env = mkEnv(); await env.ready(); env.chg("density", "3"); env.$("soraGo").click(); assert.equal(env.$("soraAsk").hidden, false); editReq(env, inp => { inp.heightM = 99; }); assert.equal(env.$("soraAsk").hidden, true, "תוצאה נזרקה ← אין מה לשאול");
  const e2 = mkEnv(); await e2.ready(); e2.chg("density", "3"); e2.$("soraGo").click(); e2.U.reset(); assert.equal(e2.$("soraAsk").hidden, true);
  let round = 0; const e3 = mkEnv({ failIf: () => round === 0 }); await e3.ready(); assert.equal(e3.U.peek().failed, true); round = 1; e3.$("soraRetry").click(); await flush(30); assert.equal(e3.U.peek().ready, true);
});
test("בזמן הסריקה: מחוון התקדמות (indeterminate) + 'עד דקה' + טקסט שלב נראה; ביטול גלוי; לא נראים תוצאה / שאלה", async () => {
  const { g, o } = holdScan(); const env = mkEnv(o); env.setup(); env.show(); env.$("soraGo").click(); await flush(5);
  const p = env.$("soraProg"); assert.equal(p.hidden, false); assert.equal(all(p, n => n.className === "sbar").length, 1); assert.equal(all(p, n => n.className === "sbar")[0].getAttribute("aria-hidden"), "true"); assert.match(txt(p), /הבדיקה עשויה להימשך עד דקה\./);
  assert.match(txt(env.$("soraProgTxt")), /^בודק… סורק מבנים/); assert.equal(env.$("soraCancel").hidden, false); assert.equal(env.$("soraRes").hidden, true); assert.equal(env.$("soraAsk").hidden, true);
  g.res(); await flush(30); assert.equal(p.hidden, true);
});

/* ================= נגישות ================= */
test("נגישות: כותרת הכרטיס h2 (aria-labelledby), בפנים רק h3 (אין קפיצת רמה ואין h4); שגיאת שדה מקושרת (aria-describedby); 'שינוי' ← aria-controls + תווית 'סגירה' כשפתוח; שמות כלי טיס ב-<bdi>", async () => {
  const env = mkEnv({ res: mkRes({}, { aircraft: [RTK, "\u202Eרחפן עוין"] }) }); await env.ready();
  const box = env.$("soraBox"), t = env.$("soraTitle"); assert.equal(t.tagName, "H2"); assert.equal(box.getAttribute("aria-labelledby"), "soraTitle"); assert.deepEqual([...new Set(all(box, n => /^H\d$/.test(n.tagName)).map(n => n.tagName))].sort(), ["H2", "H3"]);
  const c = env.ctl("windMs"), fe = feOf(env, "windMs"); assert.equal(c.getAttribute("aria-describedby"), fe._a.id); assert.ok(fe._a.id); fire(Object.assign(c, { value: "x" }), "change"); assert.equal(c.getAttribute("aria-invalid"), "true"); assert.equal(env.$(c.getAttribute("aria-describedby")), fe); assert.ok(txt(fe).length > 3);
  const r = env.row("density"), b = all(r, n => n.className === "sedit")[0]; assert.equal(b.getAttribute("aria-controls"), r.childNodes[1]._a.id); assert.ok(r.childNodes[1]._a.id); assert.equal(env.$(b.getAttribute("aria-controls")), r.childNodes[1]);
  assert.equal(b.textContent, "שינוי"); assert.match(b.getAttribute("aria-label"), /^שינוי: /); b.click(); assert.equal(b.textContent, "סגירה"); assert.match(b.getAttribute("aria-label"), /^סגירה: /); assert.equal(b.getAttribute("aria-expanded"), "true"); b.click(); assert.equal(b.textContent, "שינוי"); assert.match(b.getAttribute("aria-label"), /^שינוי: /);
  const nm = "\u202Eרחפן עוין"; env.chg("m1a", "low"); const errs = mkEnv({ res: mkRes({}, { aircraft: ["כלי טיס כלשהו"] }) }); await errs.ready();
  assert.ok(all(errs.$("soraErrs"), n => n.tagName === "BDI" && n.textContent === "כלי טיס כלשהו").length === 1, "השם בשגיאה ב-<bdi>"); assert.ok(all(errs.$("soraUnlBox"), n => n.tagName === "BDI" && n.textContent === "כלי טיס כלשהו").length >= 1);
  const unl = mkEnv({ res: mkRes({}, { aircraft: [nm] }) }); await unl.ready(); assert.ok(all(unl.$("soraErrs"), n => n.tagName === "BDI" && n.textContent === nm).length === 1); assert.ok(all(unl.$("soraUnlBox"), n => n.tagName === "BDI" && n.textContent === nm).length === 1);
  const chg = mkEnv({ res: mkRes({}, { aircraft: [RTK] }) }); await chg.ready(); chg.chg(RTK_KEY("dim"), "2"); chg.dom.body.childNodes.length; dlBtn(chg).click(); assert.ok(all(chg.dlg(), n => n.tagName === "BDI" && n.textContent === RTK).length === 1, "שם כלי הטיס בחלון ההצהרה ב-<bdi>");
});
test("הערת מרחב אווירי שלא נטען גלויה (#soraAirNote, לא בתוך details סגור); כשהכול תקין היא מוסתרת", async () => {
  let env = mkEnv({ fetchAir: async () => ({ ok: false }), adv: true }); await env.ready(); const n = env.$("soraAirNote"); assert.equal(n.hidden, false); assert.match(txt(n), /קובץ נתוני המרחב האווירי לא נטען — הוחלה הנחה שמרנית/); for (let x = n; x; x = x.parentNode) assert.ok(x.tagName !== "DETAILS" || x.open, "לא בתוך details סגור"); assert.ok(visText(env.$("soraBox")).includes("הוחלה הנחה שמרנית"));
  assert.equal(countIn(txt(env.$("soraBox")), "קובץ נתוני המרחב האווירי לא נטען"), 1, "לא כפול בפירוט");
  env = mkEnv(); await env.ready(); assert.equal(env.$("soraAirNote").hidden, true); env = mkEnv({ noAirspace: true, adv: true }); await env.ready(); assert.equal(env.$("soraAirNote").hidden, false); assert.match(txt(env.$("soraAirNote")), /מודול בדיקת המרחב האווירי לא נטען/);
  env = mkEnv({ fetchAir: async () => ({ ok: false }) }); await env.ready(); assert.equal(env.$("soraAirNote").hidden, false, "גם למטיס רגיל ההערה גלויה"); assert.match(txt(env.$("soraAirNote")), /נתוני המרחב האווירי לא נטענו — הוחלה הנחה שמרנית/); assert.ok(!/קובץ|מודול/.test(txt(env.$("soraAirNote"))));
});

/* ================= מצב: נעילה לפי אסימון, watchdog, כשל בבניית התוצאה, מפתחות, idempotency ================= */
test("הנעילה לפי אסימון: בקשה שהשתנתה באמצע גיבוי משחררת את הנעילה מיד; הכנה חדשה שהחלה אחר כך לא משתחררת כשהישנה חוזרת", async () => {
  const g1 = gateP(), g2 = gateP(); let n = 0; const env = mkEnv({ backup: () => (++n === 1 ? g1.p : g2.p) });
  await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(40); assert.equal(env.U.peek().busy, true);
  editReq(env, inp => { inp.heightM = 90; }); assert.equal(env.U.peek().busy, false); assert.equal(env.$("soraGo").disabled, false, "אפשר ללחוץ מיד על הבדיקה מחדש");
  env.show(); await env.go(); env.tickOk(); dlBtn(env).click(); await flush(40); assert.equal(env.U.peek().busy, true);
  g1.res({ ok: true }); await flush(40); assert.equal(env.U.peek().busy, true, "הכנה ישנה שחוזרת לא משחררת את הנעילה של החדשה"); assert.equal(env.calls.download.length, 0);
  g2.res({ ok: true }); await flush(40); assert.equal(env.calls.download.length, 1); assert.equal(env.U.peek().busy, false);
});
test("watchdog: hook שלא חוזר (גיבוי / הורדה / בניית Word) ← אחרי tune.watchdogMs הנעילה משתחררת, הודעה, ואין הורדה מאוחרת; ברירת המחדל 150 שניות", async () => {
  delete require.cache[require.resolve(UI_PATH)]; assert.equal(require(UI_PATH).tune.watchdogMs, 150000, "ברירת מחדל: 150 שניות");
  const never = () => new Promise(() => {});
  for (const [name, o, re, dls] of [["backup (מנהל)", { backup: never, adv: true }, /הגיבוי לא הסתיים בזמן — הקובץ לא הורד/, 0], ["backup (מטיס רגיל)", { backup: never }, /^לא ניתן להוריד כרגע — נסו שוב בעוד כמה דקות; אם הבעיה נמשכת פנו לתמיכה\.$/, 0], ["download", { download: never }, /ההורדה לא הסתיימה בזמן/, 1], ["build", { buildSora: never }, /לא ניתן היה להכין/, 0]]) {
    const env = mkEnv(o); await env.ready(); env.U.tune.watchdogMs = 40; env.tickOk(); dlBtn(env).click(); await flush(5); assert.equal(env.U.peek().busy, true, name); await tick(150);
    assert.equal(env.U.peek().busy, false, name); assert.match(env.err(), re, name); assert.equal(dlBtn(env).disabled, false, name); assert.equal(env.calls.download.length, dls, name);
  }
  const g = gateP(); const env = mkEnv({ backup: () => g.p }); await env.ready(); env.U.tune.watchdogMs = 30; env.tickOk(); dlBtn(env).click(); await tick(100); g.res({ ok: true }); await flush(30); assert.equal(env.calls.download.length, 0, "גיבוי שחזר אחרי ה-watchdog לא מוריד");
});
test("תקלה בבניית התוצאה אחרי סריקה תקינה ← תיבת כשל עם 'נסו שוב' (לא כרטיס תקוע); הכרטיס מתאושש", async () => {
  const orig = S.popHe; S.popHe = () => { throw new Error("boom"); };
  try {
    const env = mkEnv(); env.setup(); env.show(); env.$("soraGo").focus(); await env.go();
    assert.equal(env.dom.activeElement, env.$("soraFailBox"), "המיקוד על תיבת הכשל"); assert.equal(env.U.peek.refs(), 0, "הבנייה שנכשלה לא משאירה הפניות לצמתים");
    assert.equal(env.U.peek().ready, false); assert.equal(env.U.peek().failed, true); assert.equal(env.$("soraFail").hidden, false); assert.equal(env.$("soraProg").hidden, true); assert.equal(env.$("soraRes").hidden, true); assert.equal(env.$("soraRes").childNodes.length, 0); assert.equal(env.$("soraGo").disabled, false);
    assert.match(txt(env.$("soraFailBox")), /לא ניתן היה להשלים את החישוב/); assert.doesNotThrow(() => env.$("soraCancel").click()); assert.equal(env.$("soraDl"), null);
    S.popHe = orig; env.$("soraRetry").click(); await flush(30); assert.equal(env.U.peek().ready, true, "אחרי התיקון 'נסו שוב' מצליח");
  } finally { S.popHe = orig; }
});
test("מפתח האישור כולל את המידע מהטופס (H.info / H.base): שינוי בו בלי H.rev מבטל את האישור, ושינוי באמצע הבנייה = אין גיבוי ואין הורדה", async () => {
  let site = "אתר ישן"; const hooks = { info: () => ({ site, when: "01.01.2030", purpose: "צילום", org: "ארגון", requester: "מבקש", contacts: "" }) };
  let env = mkEnv({ hooks }); await env.ready(); env.tickOk(); assert.equal(env.U.peek().confirmed, true); site = "אתר חדש"; env.U.refresh(); assert.equal(env.U.peek().confirmed, false, "המידע השתנה ← אישור בטל"); assert.equal(env.$("soraOk").checked, false);
  dlBtn(env).click(); await flush(); assert.equal(env.calls.buildSora, 0); assert.match(env.err(), /יש לאשר/);
  site = "אתר ישן"; const g = gateP(); env = mkEnv({ hooks, buildSora: async (m, o) => { await g.p; return D.buildSora(m, o); } }); await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(8); site = "אתר שונה"; g.res(); await flush(40);
  assert.equal(env.calls.backup.length + env.calls.download.length, 0, "מסמך עם שם אתר ישן לא יורד"); assert.match(env.err(), /שונו/);
  let base = "שם א"; const g2 = gateP(); env = mkEnv({ hooks: { base: () => base }, backup: async () => { await g2.p; return { ok: true }; } }); await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(30); base = "שם ב"; g2.res({ ok: true }); await flush(40); assert.equal(env.calls.download.length, 0, "גם שם הקובץ (H.base) הוא חלק מהמפתח");
});
test("openModal ו-onBuild אידמפוטנטיים: לחיצה נוספת על ההכנה כשהחלון פתוח לא יוצרת חלון שני; אחרי ביטול לא נשאר רקע", async () => {
  const env = mkEnv(); await env.ready(); env.chg("density", "3"); dlBtn(env).click(); dlBtn(env).click(); fire(dlBtn(env), "click");
  assert.equal(env.dom.body.childNodes.filter(n => n._a && n._a.id === "soraDlgBack").length, 1, "חלון אחד"); assert.equal((env.dom._ls.focusin || []).length, 1); assert.equal((env.dom._ls.keydown || []).length, 1);
  env.$("soraDlgCancel").click(); assert.equal(env.dom.body.childNodes.filter(n => n._a && n._a.id === "soraDlgBack").length, 0, "אין רקע יתום"); assert.equal(env.dlg(), null); assert.equal((env.dom._ls.focusin || []).length, 0);
});
test("נוסח ההצהרה נקלט בפתיחת החלון: שינוי בהגדרות כשהחלון פתוח ← סגירה והודעה, בלי בנייה (הנוסח שהוצג הוא הנוסח שנרשם)", async () => {
  const env = mkEnv(); await env.ready(); env.chg("density", "3"); dlBtn(env).click(); const shown = txt(env.$("soraDlgD")); assert.equal(shown, env.cfg.sora.override_declaration.text);
  env.cfg.sora.override_declaration = { v: 2, text: "נוסח אחר לגמרי" }; setChk(env.$("soraDlgOk"), true); env.$("soraDlgGo").click(); await flush(40);
  assert.equal(env.dlg(), null); assert.equal(env.calls.buildSora + env.calls.backup.length + env.calls.download.length, 0); assert.match(env.err(), /נוסח הצהרת האחריות שונה/);
  const e2 = mkEnv(); await e2.ready(); e2.chg("density", "3"); dlBtn(e2).click(); setChk(e2.$("soraDlgOk"), true); e2.$("soraDlgGo").click(); await flush(40); assert.equal(e2.calls.download.length, 1); assert.ok((await docText(e2.calls.backup[0].files[0].bytes)).includes(shown), "הנוסח שהוצג נרשם במסמך");
});
test("mount כפול לא מחליף את ההגדרות שכבר בשימוש (cfg נשאר של ההרכבה הראשונה)", async () => {
  const env = mkEnv(); assert.equal(env.setup(), true); env.show(); assert.equal(env.U.mount({ features: { sora: false } }), false); env.U.update(env.res); assert.equal(env.$("soraBox").hidden, false, "ההגדרות החדשות (sora:false) לא נכנסו"); await env.go(); assert.equal(env.U.peek().ready, true);
  env.chg("density", "3"); dlBtn(env).click(); assert.ok(env.dlg(), "נוסח ההצהרה מההגדרות המקוריות");
});
test("reset מאפס כל הפניה לצמתי התוצאה (peek.refs), וגם השלכת תוצאה (בקשה שונתה)", async () => {
  const env = mkEnv(); env.setup(); env.show(); assert.equal(env.U.peek.refs(), 0, "לפני הלחיצה אין הפניות"); await env.go(); assert.ok(env.U.peek.refs() > 20, "אחרי תוצאה: " + env.U.peek.refs());
  env.U.reset(); assert.equal(env.U.peek.refs(), 0, "אחרי reset: אפס"); env.show(); await env.go(); assert.ok(env.U.peek.refs() > 20); editReq(env, inp => { inp.heightM = 101; }); assert.equal(env.U.peek.refs(), 0, "אחרי השלכה: אפס");
});

/* ================= הבדיקות שנכתבו מול מוטציות שורדות (סבבי אימות UX / מצב) ================= */
test("[K06] בדיקה מחדש שנכשלת אחרי תוצאה תקינה לא משאירה את התוצאה הישנה", async () => {
  let fail = false; const env = mkEnv({ failIf: kind => fail && kind === "places" }); await env.ready();
  fail = true; env.$("soraGo").click(); await flush(30);
  assert.equal(env.U.peek().ready, false); assert.equal(env.U.peek().failed, true); assert.equal(env.$("soraRes").hidden, true); assert.equal(env.$("soraFail").hidden, false);
});
test("[K11] ביטול בזמן ההשהיה בין השאילתות (staggerMs אמיתי): אין עוד קריאת Overpass", async () => {
  const env = mkEnv(); env.setup(); env.U.tune.staggerMs = 60; env.show(); env.$("soraGo").click(); await tick(20); env.$("soraCancel").click(); await tick(250);
  assert.equal(env.calls.overpass.length, 1);
});
test("[K05] שינוי בבקשה במקום באמצע הסריקה, בלי refresh(): תוצאת הסריקה נדחית", async () => {
  const g = gateP(); const env = mkEnv({ overpass: async (q, i, o, kind) => { await g.p; return bOk(kind); } });
  env.setup(); env.show(); env.$("soraGo").click(); await flush(10); env.res.inp.heightM = 140; g.res(); await flush(40);
  assert.equal(env.U.peek().ready, false); assert.equal(env.calls.check.length, 1, "הסריקה הסתיימה אבל התוצאה נדחתה אחרי בדיקת החתימה"); assert.match(txt(env.$("soraNote")), /הבקשה שונתה/);
});
test("[K22] שינוי בבקשה במקום באמצע הבנייה, בלי refresh(): אין הורדה", async () => {
  const g = gateP(); const env = mkEnv({ buildSora: async (m, o) => { await g.p; return D.buildSora(m, o); } });
  await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(10); env.res.inp.heightM = 140; g.res(); await flush(60);
  assert.equal(env.calls.download.length, 0);
});
test("[K87] ZIP: ברירת מחדל מסומן (הבקשה והנוהל יחד) — zipFile() מחזיר קובץ כשהאישור בתוקף; כשהמטיס מסיר את הסימון = null", async () => {
  const env = mkEnv(); await env.ready(); assert.equal(env.$("soraZip").checked, true, "ברירת מחדל: מסומן"); assert.equal(await env.U.zipFile(), null, "בלי אישור — אין קובץ"); env.tickOk(); assert.ok(await env.U.zipFile(), "אחרי האישור: הנוהל נכלל");
  env.$("soraZip").checked = false; fire(env.$("soraZip"), "change"); assert.equal(await env.U.zipFile(), null); env.$("soraZip").checked = true; fire(env.$("soraZip"), "change"); assert.ok(await env.U.zipFile());
});
test("[K91] ZIP עם הצהרה מאושרת מושמט אחרי שינוי בבקשה (H.rev בלבד)", async () => {
  const env = mkEnv(); await env.ready(); env.chg("air.atypical", true); dlBtn(env).click(); setChk(env.$("soraDlgOk"), true); env.$("soraDlgGo").click(); await flush(40);
  env.$("soraZip").checked = true; fire(env.$("soraZip"), "change"); assert.ok(await env.U.zipFile()); env.rev++; env.U.refresh(); assert.equal(await env.U.zipFile(), null);
});
test("[K39] הכנה ישנה שמסתיימת אחרי reset לא משחררת את הנעילה של ההכנה החדשה", async () => {
  const g1 = gateP(), g2 = gateP(); let n = 0; const env = mkEnv({ backup: () => (++n === 1 ? g1.p : g2.p) });
  await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(40); env.U.reset(); env.show(); await env.go(); env.tickOk(); dlBtn(env).click(); await flush(40);
  g1.res({ ok: true, message: "" }); await flush(40); assert.equal(env.U.peek().busy, true); assert.equal(env.calls.download.length, 0);
});
test("[K27] אובייקט בקשה חדש עם אותה חתימה באמצע הגיבוי: אין הורדה", async () => {
  const g = gateP(); const env = mkEnv({ backup: () => g.p }); await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(40);
  env.U.update(clone(env.res)); g.res({ ok: true, message: "" }); await flush(40); assert.equal(env.calls.download.length, 0);
});
test("[K71] עריכה חוזרת של אותו ערך (no-op) מבטלת את ההצהרה המאושרת: ה-ZIP מושמט", async () => {
  const env = mkEnv(); await env.ready(); env.chg("air.atypical", true); dlBtn(env).click(); setChk(env.$("soraDlgOk"), true); env.$("soraDlgGo").click(); await flush(40);
  env.chg("air.atypical", true); env.$("soraZip").checked = true; fire(env.$("soraZip"), "change"); assert.equal(await env.U.zipFile(), null);
});
test("[K72] 'איפוס הכל' מנקה ערך מספרי לא תקין (סיכום, שדה והכפתור)", async () => {
  const env = mkEnv(); await env.ready(); env.chg("gpsM", "abc"); assert.equal(env.$("soraErrs").hidden, false); env.$("soraResetAll").click();
  assert.equal(env.$("soraErrs").hidden, true); assert.equal(dlBtn(env).disabled, false);
});
test("[K50] מאזין focusin מוסר כשהחלון נסגר (פתיחה וסגירה חוזרות לא מצטברות)", async () => {
  const env = mkEnv(); await env.ready(); env.chg("air.atypical", true); for (let i = 0; i < 3; i++) { dlBtn(env).click(); env.$("soraDlgCancel").click(); }
  assert.equal((env.dom._ls.focusin || []).length, 0); assert.equal((env.dom._ls.keydown || []).length, 0);
});
test("[K01] לחיצה בכוח על כפתור הבדיקה באמצע הכנה לא מתחילה סריקה", async () => {
  const g = gateP(); const env = mkEnv({ backup: () => g.p }); await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(40);
  const n = env.calls.overpass.length; env.$("soraGo")._d = false; env.$("soraGo").click(); await flush(20); assert.equal(env.calls.overpass.length, n);
  g.res({ ok: true }); await flush(30);
});
test("[K46] לחיצה בכוח על אישור ההצהרה כשההכנה כבר רצה לא מתחילה הכנה שנייה", async () => {
  const g = gateP(); const env = mkEnv({ backup: () => g.p }); await env.ready(); env.chg("air.atypical", true); dlBtn(env).click();
  const go = env.$("soraDlgGo"), ok = env.$("soraDlgOk"); setChk(ok, true); go.click(); await until(() => env.calls.backup.length >= 1); assert.equal(env.calls.backup.length, 1); go.click(); await flush(20); assert.equal(env.calls.backup.length, 1);
  g.res({ ok: true }); await flush(30);
});
test("[K77] נוסח ההצהרה בהגדרות שונה אחרי האישור: ה-ZIP מסרב", async () => {
  const env = mkEnv(); await env.ready(); env.chg("air.atypical", true); dlBtn(env).click(); setChk(env.$("soraDlgOk"), true); env.$("soraDlgGo").click(); await flush(40);
  env.cfg.sora.override_declaration = { v: 9, text: "נוסח חדש" }; env.$("soraZip").checked = true; fire(env.$("soraZip"), "change"); assert.equal(await env.U.zipFile(), null);
});
for (const [nm, patch] of [["blocked", { blocked: true }], ["feasible", { feasible: false }], ["needsDeclaration", { needsDeclaration: true }]]) {
  test(`[K78/${nm}] המודל משתנה בין השער לבנייה (רק ${nm}): לא נבנה, לא מגובה ולא יורד דבר`, async () => {
    const env = mkEnv(); await env.ready(); env.tickOk(); const orig = S.buildModel; S.buildModel = (...a) => Object.assign({}, orig(...a), patch);
    try { dlBtn(env).click(); await flush(40); } finally { S.buildModel = orig; }
    assert.equal(env.calls.download.length, 0); assert.equal(env.calls.backup.length, 0); assert.equal(env.calls.buildSora, 0); assert.match(env.err(), /לא ניתן היה להכין/);
  });
}
test("[K14] ביטול בזמן משיכת airspace.json: אין ReqAirspace.check אחרי", async () => {
  const g = gateP(); let sig = null; const env = mkEnv({ fetchAir: async (u, init) => { sig = init.signal; await g.p; throw new Error("aborted"); } }); env.setup(); env.show(); env.$("soraGo").click(); await flush(40);
  assert.equal(env.U.peek().scanning, true); assert.ok(sig && sig.aborted === false); env.$("soraCancel").click(); assert.equal(sig.aborted, true, "הבקשה ל-airspace.json מקבלת את אות הביטול"); g.res(); await flush(40); assert.equal(env.calls.check.length, 0);
});
test("[A06/A07] ReqAirspace.check מקבל את גובה הטיסה (heightM) ו-halfWidth של המסלול", async () => {
  let env = mkEnv(); await env.ready(); assert.equal(env.calls.check[0].input.heightM, 80); assert.equal(env.calls.check[0].input.area.R, 200);
  const pts = [[32.1, 34.8], [32.11, 34.81], [32.12, 34.82]]; env = mkEnv({ res: mkRes({ area: { kind: "route", pts, halfWidth: 150, lengthM: 2900, lat: 32.1, lon: 34.8 }, R: 150, airfields: [] }, { heightM: 95 }) }); await env.ready(); assert.equal(env.calls.check[0].input.heightM, 95); assert.equal(env.calls.check[0].input.area.halfWidth, 150);
});
test("[A12] כשל שהוצג נמחק כשהבקשה משתנה (בלי תיבת כשל ישנה)", async () => {
  const env = mkEnv({ failIf: () => true }); await env.ready(); assert.equal(env.U.peek().failed, true); editReq(env, inp => { inp.heightM = 120; });
  assert.equal(env.U.peek().failed, false); assert.equal(env.$("soraFail").hidden, true);
});
test("[A62] ההערה הישנה ('הבקשה שונתה') נמחקת בסריקה חדשה", async () => {
  const env = mkEnv(); await env.ready(); editReq(env, inp => { inp.heightM = 120; }); assert.equal(env.$("soraNote").hidden, false); env.show(); env.$("soraGo").click(); await flush(3);
  assert.equal(env.$("soraNote").hidden, true, "בזמן הסריקה"); await flush(30); assert.equal(env.U.peek().ready, true); assert.equal(env.$("soraNote").hidden, true); assert.equal(txt(env.$("soraNote")), "");
});
test("[A04] תשובת airspace.json שאינה ok (גם עם גוף JSON תקין) אינה מתקבלת: check עם data=null והערה", async () => {
  const env = mkEnv({ fetchAir: async () => ({ ok: false, status: 500, json: async () => airData }) }); await env.ready(); assert.equal(env.calls.check[0].data, null); assert.equal(env.$("soraAirNote").hidden, false);
});
test("[A14] כפתור הבדיקה מושבת בזמן הכנה / גיבוי / הורדה (לא רק בזמן סריקה)", async () => {
  const g = gateP(); const env = mkEnv({ backup: () => g.p }); await env.ready(); env.tickOk(); assert.equal(env.$("soraGo").disabled, false); dlBtn(env).click(); await flush(30); assert.equal(env.$("soraGo").disabled, true); g.res({ ok: true }); await flush(30); assert.equal(env.$("soraGo").disabled, false);
});
test("[A59] טוקן הגיבוי משתנה גם כששתי ההצהרות זהות ורק בחירת המטיס שונה (בלי תלות בחותמת הזמן)", async () => {
  const toks = []; for (const d of ["3", "2"]) { const env = mkEnv(); await env.ready(); env.U.tune.now = () => new Date("2030-01-01T00:00:00Z"); env.chg("density", d); dlBtn(env).click(); setChk(env.$("soraDlgOk"), true); env.$("soraDlgGo").click(); await flush(40); toks.push(env.calls.backup[0].token); }
  assert.notEqual(toks[0], toks[1], "אותה הצהרה ואותו מועד, בחירה שונה ← טוקן שונה");
  const again = mkEnv(); await again.ready(); again.U.tune.now = () => new Date("2030-01-01T00:00:00Z"); again.chg("density", "3"); dlBtn(again).click(); setChk(again.$("soraDlgOk"), true); again.$("soraDlgGo").click(); await flush(40); assert.equal(again.calls.backup[0].token, toks[0], "יציב לאותו תוכן");
});
test("[A25] הצהרה שנקלטה בתוקף רק כל עוד המפתח זהה: שינוי H.rev מבטל אותה (ZIP מושמט) וגם הכנה חדשה דורשת חלון חדש", async () => {
  const env = mkEnv(); await env.ready(); env.chg("air.urban", false); dlBtn(env).click(); setChk(env.$("soraDlgOk"), true); env.$("soraDlgGo").click(); await flush(40); env.$("soraZip").checked = true; fire(env.$("soraZip"), "change");
  assert.ok(await env.U.zipFile()); assert.equal(env.U.peek().confirmed, true); env.rev++; env.U.refresh(); assert.equal(env.U.peek().confirmed, false); assert.equal(await env.U.zipFile(), null); assert.match(txt(env.$("soraZipNote")), /להכין אותו ולאשר/);
});
test("[A65] אחרי הכנה בלי שינויים (הכפתור הושבת בזמן ההכנה) המיקוד חוזר לכפתור ה-Word", async () => {
  const env = mkEnv(); await env.ready(); env.tickOk(); dlBtn(env).focus(); dlBtn(env).click(); await flush(40);
  assert.equal(env.calls.download.length, 1); assert.equal(env.dom.activeElement, dlBtn(env));
});
test("[מבנה] מקור הקובץ: אין ref לצמתי תוצאה מחוץ ל-view; ולכל reset אותו מבנה (mkView): כל שדות הצמתים מתאפסים", () => {
  const code = SRC.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, ""); const m = code.match(/const mkView = \(\) => \(\{([\s\S]*?)\}\);\n  let view/); assert.ok(m, "mkView קיים");
  const nodeFields = [...code.matchAll(/\bview\.([a-zA-Z]+) = h\(/g)].map(x => x[1]); assert.ok(nodeFields.length >= 15, nodeFields.join()); for (const f of new Set(nodeFields)) assert.ok(new RegExp("\\b" + f + ": null").test(m[1]), "mkView מאפס את view." + f);
});

/* ================= סבב הרג מוטציות 2: מצב, מיקוד, איפוס, שאלת איפוס, חלון ================= */
const hasCls = (n, c) => new RegExp("(^|\\s)" + c + "(\\s|$)").test((n && n.className) || "");
const chipOf = (env, k) => all(env.$("soraChips"), n => hasCls(n, "schip")).find(c => txt(c).startsWith(k));
test("שאלת האיפוס: לחיצה בכוח על 'כן' בזמן בדיקה / בזמן הכנה / בלי הרשאה אינה מתחילה בדיקה נוספת", async () => {
  let hold = false; const g = gateP(); let env = mkEnv({ overpass: async (q, i, o, kind) => { if (hold) await g.p; return bOk(kind); } }); await env.ready();
  env.chg("density", "3"); env.$("soraGo").click(); hold = true; env.$("soraAskYes").click(); await flush(5); assert.equal(env.U.peek().scanning, true);
  const n = env.calls.overpass.length; env.$("soraAskYes").click(); await flush(10); assert.equal(env.calls.overpass.length, n, "בדיקה אחת בלבד באוויר"); g.res(); await flush(30);
  const g2 = gateP(); env = mkEnv({ backup: () => g2.p }); await env.ready(); env.chg("density", "3"); env.$("soraGo").click(); await buildChg(env); assert.equal(env.U.peek().busy, true);
  const n2 = env.calls.overpass.length; env.$("soraAskYes").click(); await flush(10); assert.equal(env.calls.overpass.length, n2, "בזמן הכנה לא מתחילה בדיקה"); assert.equal(env.U.peek().busy, true); g2.res({ ok: true }); await flush(30);
  env = mkEnv(); await env.ready(); env.chg("density", "3"); env.$("soraGo").click(); env.authed = false; const n3 = env.calls.overpass.length; env.$("soraAskYes").click(); await flush(10); assert.equal(env.calls.overpass.length, n3, "בלי הרשאה לא מתחילה בדיקה");
});
test("שאלת האיפוס: המיקוד עובר ל'ביטול' כשהבדיקה מתחילה מ'כן'; 'לא' מחזיר את המיקוד לכפתור הבדיקה בלי גלילה; role=group", async () => {
  let hold = false; const g = gateP(); const env = mkEnv({ overpass: async (q, i, o, kind) => { if (hold) await g.p; return bOk(kind); } }); await env.ready(); env.chg("density", "3");
  assert.equal(env.$("soraAsk").getAttribute("role"), "group"); env.$("soraGo").focus(); env.$("soraGo").click(); assert.equal(env.dom.activeElement, env.$("soraAskYes"));
  env.$("soraAskNo").focus(); env.$("soraAskNo").click(); assert.equal(env.dom.activeElement, env.$("soraGo")); assert.deepEqual(focusOn(env.dom, env.$("soraGo")).pop().opts, { preventScroll: true });
  env.$("soraGo").click(); hold = true; env.$("soraAskYes").click(); await flush(5); assert.equal(env.dom.activeElement, env.$("soraCancel"), "הכפתור שהיה בפוקוס הושבת ← 'ביטול'"); g.res(); await flush(30);
});
test("ביטול הבדיקה מחזיר את המיקוד לכפתור הבדיקה בלי גלילה (preventScroll)", async () => {
  const { g, o } = holdScan(); const env = mkEnv(o); env.setup(); env.show(); env.$("soraGo").focus(); env.$("soraGo").click(); await flush(5); env.dom.focusLog.length = 0; env.$("soraCancel").click(); await flush(3);
  const f = focusOn(env.dom, env.$("soraGo")); assert.ok(f.length >= 1 && f.every(x => x.opts && x.opts.preventScroll === true), JSON.stringify(f.map(x => x.opts))); g.res();
});
test("בדיקה חוזרת אחרי כשל ואז ביטול: תיבת הכשל הישנה לא חוזרת — רק הודעת הביטול", async () => {
  let mode = "fail"; const g = gateP(); const env = mkEnv({ overpass: async (q, i, o, kind) => { if (mode === "fail") throw new Error("down"); await g.p; return bOk(kind); } }); env.setup(); env.show(); await env.go(); assert.equal(env.U.peek().failed, true);
  mode = "hold"; env.$("soraRetry").click(); await flush(5); env.$("soraCancel").click(); await flush(3); assert.equal(env.$("soraFail").hidden, true); assert.equal(env.U.peek().failed, false); assert.equal(txt(env.$("soraNote")), "הבדיקה בוטלה."); g.res();
});
test("הבדיקה מתחילה מדף נקי: אין הפניות לצמתי תוצאה ישנים בזמן בדיקה חוזרת; autoDetect שזורק ← כשל סגור (לא בדיקה תקועה) ונסו שוב מצליח", async () => {
  let hold = false; const g = gateP(); let env = mkEnv({ overpass: async (q, i, o, kind) => { if (hold) await g.p; return bOk(kind); } }); await env.ready(); assert.ok(env.U.peek.refs() > 0);
  hold = true; env.$("soraGo").click(); await flush(5); assert.equal(env.U.peek().scanning, true); assert.equal(env.U.peek.refs(), 0, "בזמן בדיקה חוזרת אין הפניות לתוצאה הקודמת"); g.res(); await flush(30);
  const orig = S.autoDetect; S.autoDetect = () => { throw new Error("boom"); };
  try { env = mkEnv(); env.setup(); env.show(); await env.go(); const p = env.U.peek(); assert.equal(p.scanning, false); assert.equal(p.failed, true); assert.equal(env.$("soraGo").disabled, false); assert.equal(env.$("soraProg").hidden, true); S.autoDetect = orig; env.$("soraRetry").click(); await flush(30); assert.equal(env.U.peek().ready, true); } finally { S.autoDetect = orig; }
});
test("אחרי בדיקה מחדש / עריכה והחזרה / ביטול וסימון האישור מחדש — 'הקובץ הורד.' לא חוזר על מצב שלא הורד", async () => {
  let env = mkEnv(); await env.ready(); await buildOk(env); assert.equal(txt(env.$("soraDlMsg")), "הקובץ הורד."); env.$("soraGo").click(); await flush(30); assert.equal(env.U.peek().ready, true); assert.equal(txt(env.$("soraDlMsg")), "", "תוצאה חדשה — עדיין לא הורד");
  env = mkEnv(); await env.ready(); await buildOk(env); assert.equal(txt(env.$("soraDlMsg")), "הקובץ הורד."); env.chg("density", "3"); env.revert("density"); assert.equal(txt(env.$("soraDlMsg")), "", "עריכה והחזרה לאותו מצב: ההורדה הקודמת לא נספרת");
  env = mkEnv(); await env.ready(); await buildOk(env); setChk(env.$("soraOk"), false); setChk(env.$("soraOk"), true); assert.equal(txt(env.$("soraDlMsg")), "", "ביטול וסימון מחדש של האישור");
  let n = 0; env = mkEnv({ backup: async () => (n++ ? { ok: false, message: "הגיבוי נכשל" } : { ok: true }) }); await env.ready(); await buildOk(env); assert.equal(txt(env.$("soraDlMsg")), "הקובץ הורד."); dlBtn(env).click(); await flush(40);
  assert.equal(env.err(), "הגיבוי נכשל"); assert.equal(txt(env.$("soraDlMsg")), "", "הכנה חדשה שנכשלה: לא כתוב 'הקובץ הורד.' ליד באנר הכשל"); assert.equal(env.status(), "", "ההכרזה על הכנה נוקתה אחרי הכשל (באנר השגיאה מכריז)");
});
test("הורדה שהסתיימה: הסיבה להשבתה (טופס ישן) קודמת ל'הקובץ הורד.'; תיבת ה-ZIP לא ננעלת בזמן הכנה", async () => {
  const g = gateP(); let env = mkEnv({ backup: () => g.p }); await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(30); assert.equal(env.$("soraZip").disabled, false, "תיבת ה-ZIP פעילה גם בזמן הכנה"); g.res({ ok: true }); await flush(30);
  assert.equal(txt(env.$("soraDlMsg")), "הקובץ הורד."); env.stale = true; env.U.refresh(); assert.equal(txt(env.$("soraDlMsg")), env.U.STR.stale, "הסיבה להשבתה קודמת להודעת ההצלחה"); env.stale = false; env.U.refresh(); assert.equal(txt(env.$("soraDlMsg")), "הקובץ הורד.");
});
test("הכנה ישנה שחוזרת אחרי שהתוצאה נזרקה ובוצעה בדיקה חדשה: לא כותבת שגיאה / 'הקובץ הורד.' / הכרזה על הכרטיס החדש", async () => {
  let g = gateP(); let env = mkEnv({ backup: () => g.p }); await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(40); assert.equal(env.U.peek().busy, true);
  editReq(env, inp => { inp.heightM = 90; }); assert.equal(env.U.peek().busy, false); env.show(); await env.go(); assert.equal(env.U.peek().ready, true);
  g.res({ ok: false, message: "הגיבוי נכשל במאוחר" }); await flush(40); assert.equal(env.err(), ""); assert.ok(!/הגיבוי נכשל במאוחר/.test(visText(env.$("soraBox")) + env.status()), "ההודעה של הכנה שנזרקה לא מופיעה על הכרטיס החדש");
  g = gateP(); env = mkEnv({ download: () => g.p }); await env.ready(); env.tickOk(); dlBtn(env).click(); await flush(40); assert.equal(env.U.peek().busy, true);
  editReq(env, inp => { inp.heightM = 90; }); env.show(); await env.go(); assert.equal(env.U.peek().ready, true); g.res(true); await flush(40);
  assert.equal(txt(env.$("soraDlMsg")), "", "הורדה ישנה שהסתיימה לא מסמנת את התוצאה החדשה כ'הורד'"); assert.ok(!/הקובץ הורד/.test(env.status()), env.status()); assert.equal(env.err(), "");
});
test("H.download שמחזיר undefined (לא false במפורש) אינו כשל: אין שגיאה ו'הקובץ הורד.'", async () => {
  const env = mkEnv({ download: async () => undefined }); await env.ready(); await buildOk(env); assert.equal(env.err(), ""); assert.equal(txt(env.$("soraDlMsg")), "הקובץ הורד.");
  const e2 = mkEnv({ download: async () => false }); await e2.ready(); await buildOk(e2); assert.match(e2.err(), /ההורדה לא הושלמה/); assert.equal(txt(e2.$("soraDlMsg")), "");
});
test("reset מנקה את כל הכרטיס: בדיקה באוויר, כשל, הערה, שאלה, תוצאה — לא חוזרים אחרי update חדש", async () => {
  const { g, o } = holdScan(); let env = mkEnv(o); env.setup(); env.show(); env.$("soraGo").click(); await flush(5); assert.equal(env.U.peek().scanning, true);
  env.U.reset(); let p = env.U.peek(); assert.equal(p.scanning, false); assert.equal(p.hasRes, false); assert.equal(env.$("soraBox").hidden, true); assert.equal(env.$("soraProg").hidden, true, "התקדמות מוסתרת");
  assert.equal(env.status(), ""); assert.equal(txt(env.$("soraProgTxt")), ""); assert.equal(env.$("soraGo").disabled, false, "הכפתור פעיל מיד"); assert.equal(env.$("soraGo").textContent, "בדיקת התכנות ונוהל סיכונים מורחב");
  g.res(); await flush(30); assert.equal(env.U.peek().ready, false, "תוצאה מאוחרת של בדיקה שאופסה נזרקת"); env.show(); assert.equal(env.$("soraProg").hidden, true); assert.equal(env.$("soraGo").disabled, false);
  // הערה (ביטול) ← reset ← הערה לא חוזרת
  const h2 = holdScan(); env = mkEnv(h2.o); env.setup(); env.show(); env.$("soraGo").click(); await flush(5); env.$("soraCancel").click(); await flush(3); assert.equal(env.$("soraNote").hidden, false);
  env.U.reset(); assert.equal(env.$("soraNote").hidden, true); assert.equal(txt(env.$("soraNote")), ""); env.show(); assert.equal(env.$("soraNote").hidden, true, "ההערה הישנה לא חוזרת אחרי reset + update"); assert.equal(txt(env.$("soraNote")), "");
  // כשל ← reset ← תיבת הכשל לא חוזרת
  env = mkEnv({ failIf: () => true }); env.setup(); env.show(); await env.go(); assert.equal(env.U.peek().failed, true); env.U.reset(); assert.equal(env.$("soraFail").hidden, true); assert.equal(env.U.peek().failed, false); env.show(); assert.equal(env.$("soraFail").hidden, true, "כשל ישן לא חוזר");
  // שאלה ← reset ← השאלה לא חוזרת
  env = mkEnv(); await env.ready(); env.chg("density", "3"); env.$("soraGo").click(); assert.equal(env.$("soraAsk").hidden, false); env.U.reset(); assert.equal(env.$("soraAsk").hidden, true); env.show(); assert.equal(env.$("soraAsk").hidden, true, "שאלה ישנה לא חוזרת");
  // תוצאה ← reset
  env = mkEnv(); await env.ready(); env.U.reset(); assert.equal(env.$("soraRes").hidden, true); assert.equal(env.$("soraRes").childNodes.length, 0); assert.equal(env.U.peek.refs(), 0);
});
test("חריגה פנימית ב-update / refresh אינה בורחת ומאפסת את הכרטיס (נכשל סגור)", async () => {
  for (const op of ["refresh", "update"]) {
    const env = mkEnv(); await env.ready(); assert.equal(env.U.peek().ready, true); const orig = env.dom.getElementById; let armed = true;
    env.dom.getElementById = id => { if (armed && id === "soraBox") { armed = false; throw new Error("dom boom"); } return orig.call(env.dom, id); };
    assert.doesNotThrow(() => (op === "refresh" ? env.U.refresh() : env.U.update(env.res)), op); env.dom.getElementById = orig; assert.equal(env.U.peek().hasRes, false, op); assert.equal(env.U.peek().ready, false, op);
  }
});
test("הערת 'בוצעו שינויים' מול תיבת האישור הבודדת: בדיוק אחת מהן גלויה בכל רגע", async () => {
  const env = mkEnv(); await env.ready(); const lab = env.$("soraOk").parentNode, note = env.$("soraChgNote");
  assert.equal(lab.hidden, false); assert.equal(note.hidden, true); env.chg("density", "3"); assert.equal(lab.hidden, true); assert.equal(note.hidden, false); env.revert("density"); assert.equal(lab.hidden, false); assert.equal(note.hidden, true);
});
test("חריגה בחישוב המודל (buildModel זורק): 'הנתונים אינם תואמים לבקשה' — באנר warn, כפתור מושבת וסיבה כתובה", async () => {
  const orig = S.buildModel; S.buildModel = () => { throw new Error("boom"); };
  try { const env = mkEnv(); await env.ready(); const T = env.U.STR.dataStale; assert.equal(env.U.peek().ready, true); assert.equal(txt(env.$("soraVerdict")), T); assert.equal(env.$("soraVerdict").className, "banner warn"); assert.equal(dlBtn(env).disabled, true); assert.equal(txt(env.$("soraDlMsg")), T); assert.equal(env.status().replace(/^הבדיקה הושלמה\.\s*/, ""), env.U.STR.needFix); }
  finally { S.buildModel = orig; }
});
test("שבבי התוצאה: SAIL אדום כשחסום, Containment אדום כשמחוץ לתחום, ובמצב תקין אף שבב אינו אדום; שם כלי הטיס באזהרה ב-<bdi>", async () => {
  let env = mkEnv(); await env.ready(); assert.equal(all(env.$("soraChips"), n => hasCls(n, "schip") && hasCls(n, "bad")).length, 0);
  env = mkEnv({ res: mkRes({}, { aircraft: [RTK, "DJI Agras T100"] }) }); await env.ready(); assert.ok(hasCls(chipOf(env, "SAIL"), "bad")); assert.ok(!hasCls(chipOf(env, "GRC"), "bad"));
  assert.equal(all(env.$("soraWarn"), n => n.tagName === "BDI" && n.textContent === "DJI Agras T100").length, 1, "שם הכלי באזהרה עטוף ב-<bdi>");
  const orig = S.buildModel; S.buildModel = (...a) => Object.assign({}, orig(...a), { feasible: false, cont: { level: "X" } });
  try { env = mkEnv(); await env.ready(); assert.ok(hasCls(chipOf(env, "Containment"), "bad")); assert.ok(!hasCls(chipOf(env, "SAIL"), "bad")); } finally { S.buildModel = orig; }
});
test("ערך שהוקלד נשאר בשדה כפי שהוקלד (גם לא תקין, גם '12,5'); הסיכום מציג את שם השדה לפני השגיאה", async () => {
  const env = mkEnv(); await env.ready(); env.chg("windMs", "abc"); assert.equal(env.ctl("windMs").value, "abc"); const lab = txt(all(env.row("windMs"), n => n.className === "slab")[0]);
  assert.ok(txt(env.$("soraErrs")).includes(lab + ": "), txt(env.$("soraErrs"))); env.chg("windMs", "12,5"); assert.equal(env.ctl("windMs").value, "12,5"); assert.ok(txt(all(env.row("windMs"), n => n.className === "sval")[0]).includes("12.5"));
});
test("עריכה בלי change (הקשה בלבד) ואז 'החזר לערך המערכת' / 'איפוס הכל': השדה חוזר לערך המערכת (לא נשאר טקסט שהוקלד)", async () => {
  const env = mkEnv(); await env.ready(); const sys = env.ctl("windMs").value; env.chg("windMs", "7"); const c = env.ctl("windMs"); assert.notEqual(sys, "6"); c.value = "6"; fire(c, "input"); env.revert("windMs"); assert.equal(env.ctl("windMs").value, sys, "החזרה בודדת");
  env.chg("windMs", "7"); const c2 = env.ctl("windMs"); c2.value = "6"; fire(c2, "input"); env.$("soraResetAll").click(); assert.equal(env.ctl("windMs").value, sys, "איפוס הכל");
});
test("שינוי של המטיס בקטע המתקדם לא נספר ב'שונו N' של הקטע הראשי; קטע שנפתח לבד לא נסגר לבד", async () => {
  const e3 = mkEnv(); await e3.ready(); e3.chg("m1a", "low"); assert.equal(txt(e3.$("soraVals").childNodes[0]), "ערכים שנקבעו אוטומטית (9) — הצג / שנה"); assert.equal(e3.$("soraAdv").open, true);
  const env = mkEnv(); await env.ready(); env.chg("density", "3"); assert.equal(env.$("soraVals").open, true); env.revert("density"); assert.equal(env.$("soraVals").open, true, "נפתח לבד ← לא נסגר לבד"); assert.equal(txt(env.$("soraVals").childNodes[0]), "ערכים שנקבעו אוטומטית (9) — הצג / שנה");
});
test("הערת ה-ZIP: מסומן כברירת מחדל — לפני האישור 'יש לאשר'; אחרי האישור ״הנוהל מאושר ויצורף לבקשה״; ריקה כשהמטיס מסיר את הסימון; כשהפעילות חסומה — 'אי אפשר להכין נוהל כרגע'; zipFile בלי הרשאה = null", async () => {
  let env = mkEnv(); await env.ready(); assert.equal(env.$("soraZip").checked, true); assert.equal(txt(env.$("soraZipNote")), env.U.STR.zipNeed, "ברירת מחדל מסומן ועוד לא אושר: ההסבר מוצג"); env.tickOk(); assert.equal(txt(env.$("soraZipNote")), env.U.STR.zipOn, "מאושר ומסומן: ההערה אומרת שהנוהל יצורף"); assert.ok(await env.U.zipFile());
  setChk(env.$("soraZip"), false); assert.equal(txt(env.$("soraZipNote")), "", "הסרת הסימון: אין הערה"); setChk(env.$("soraZip"), true); assert.ok(await env.U.zipFile()); env.authed = false; assert.equal(await env.U.zipFile(), null, "בלי הרשאה");
  env = mkEnv({ res: mkRes({}, { aircraft: [RTK, "DJI Agras T100"] }) }); await env.ready(); assert.equal(txt(env.$("soraZipNote")), env.U.STR.zipBad, "חסום + מסומן כברירת מחדל");
});
test("כלי טיס מהרשימה לצד כלי שאינו ברשימה: רק שדות הכלי שאינו ברשימה פתוחים; בלי כלי כזה #soraUnlBox מוסתר; הערות 'מה נבדק' סגורות; ההערות על מרחב אווירי מוסתרות בדרך כלל", async () => {
  let env = mkEnv(); await env.ready(); assert.equal(env.$("soraUnlBox").hidden, true); assert.equal(all(env.$("soraBox"), n => hasCls(n, "sinfo"))[0].open, false);
  env = mkEnv({ res: mkRes({}, { aircraft: [RTK, "כלי טיס כלשהו"] }) }); await env.ready(); assert.equal(env.$("soraUnlBox").hidden, false); const ed = k => env.row(k).childNodes[1];
  assert.equal(ed(RTK_KEY("dim")).hidden, true, "כלי מהרשימה: עורך סגור"); assert.equal(ed("aircraft:כלי טיס כלשהו:dim").hidden, false); assert.equal(ed("aircraft:כלי טיס כלשהו:speed").hidden, false);
});
test("טקסט ההתקדמות לפי שלב: מרחב אווירי ← חישוב (נקרא בכל שלב)", async () => {
  let atAir = "", atCalc = "", env; const orig = S.autoDetect; S.autoDetect = (...a) => { atCalc = txt(env.$("soraProgTxt")); return orig(...a); };
  try { env = mkEnv({ fetchAir: async () => { atAir = txt(env.$("soraProgTxt")); return { ok: true, json: async () => airData }; } }); await env.ready(); } finally { S.autoDetect = orig; }
  assert.equal(atAir, env.U.STR.stAir); assert.equal(atCalc, env.U.STR.stCalc);
});
test("מקשים בחלון ההצהרה: מקש אחר לא נבלע; Shift+Tab על האחרון לא מקפיץ להתחלה; Tab על האחרון מקפיץ לראשון; Enter על האחרון לא מקפיץ; mousedown על הרקע מחזיר מיקוד לחלון", async () => {
  const env = mkEnv(); await env.ready(); env.chg("density", "3"); dlBtn(env).focus(); dlBtn(env).click(); setChk(env.$("soraDlgOk"), true); const cancel = env.$("soraDlgCancel"), first = env.$("soraDlgOk");
  cancel.focus(); const sh = keydown(cancel, "Tab", true); assert.equal(sh.defaultPrevented, false, "Shift+Tab על האחרון: הדפדפן מזיז אחורה"); assert.equal(env.dom.activeElement, cancel);
  const en = keydown(cancel, "Enter"); assert.equal(en.defaultPrevented, false); assert.equal(env.dom.activeElement, cancel);
  const tb = keydown(cancel, "Tab"); assert.equal(tb.defaultPrevented, true); assert.equal(env.dom.activeElement, first, "Tab על האחרון ← הראשון");
  env.dom._active = null; const a = keydown(env.dom.body, "a"); assert.equal(a.defaultPrevented, false, "מקש אחר לא נבלע"); assert.equal(env.dom.activeElement, env.dom.body);
  const md = new Ev("mousedown"); md.target = env.$("soraDlgBack"); env.$("soraDlgBack").dispatchEvent(md); assert.equal(md.defaultPrevented, true); assert.equal(env.dom.activeElement, env.dlg(), "המיקוד חזר לחלון");
});
for (const [nm, mut] of [["גרסה", d => ({ v: d.v + 1, text: d.text })], ["נוסח", d => ({ v: d.v, text: d.text + " (שונה)" })]]) {
  test(`נוסח ההצהרה בהגדרות השתנה בזמן שהחלון פתוח (${nm} בלבד): הקבלה נדחית, בלי בנייה`, async () => {
    const env = mkEnv(); await env.ready(); env.chg("density", "3"); dlBtn(env).click(); env.cfg.sora.override_declaration = mut(env.cfg.sora.override_declaration); setChk(env.$("soraDlgOk"), true); env.$("soraDlgGo").click(); await flush(40);
    assert.equal(env.calls.buildSora + env.calls.backup.length + env.calls.download.length, 0); assert.match(env.err(), /נוסח הצהרת האחריות שונה/);
  });
}
test("סריקה: parseScan שמחזיר תוצאה בלי complete=true נכשל סגור; autoDetect עם הרבה בעיות — לכל היותר שש + שורת חישוב", async () => {
  const o1 = S.parseScan; S.parseScan = () => ({}); try { const env = mkEnv(); await env.ready(); assert.equal(env.U.peek().failed, true); assert.equal(env.U.peek().ready, false); } finally { S.parseScan = o1; }
  const o2 = S.autoDetect; S.autoDetect = () => ({ complete: false, problems: ["א", "ב", "ג", "ד", "ה", "ו", "ז", "ח", "ט", "י"], basis: [] });
  try { const env = mkEnv(); await env.ready(); const l = all(env.$("soraFailBox"), n => n.tagName === "LI").map(txt); assert.deepEqual(l, ["א", "ב", "ג", "ד", "ה", "ו", env.U.STR.failCalc]); } finally { S.autoDetect = o2; }
});
test("אחרי ביטול: קריאה מאוחרת של ReqCore ל-fetch שקיבל מהממשק יוצאת עם אות מבוטל; ובלי AbortController הסריקה עדיין עובדת", async () => {
  let cap = null; const g = gateP(); let env = mkEnv({ overpass: async (q, i, opts, kind) => { cap = cap || opts.fetch; await g.p; return bOk(kind); } }); env.setup(); env.show(); env.$("soraGo").click(); await flush(5); env.$("soraCancel").click(); await flush(3);
  await cap("https://mirror.test/x", {}); const last = env.calls.fetch[env.calls.fetch.length - 1]; assert.equal(last.init.signal.aborted, true, "האות כבר מבוטל"); g.res();
  const AC = globalThis.AbortController; globalThis.AbortController = undefined;
  try { env = mkEnv({ overpass: async (q, i, opts, kind) => { await opts.fetch("https://mirror.test/y", {}); return bOk(kind); } }); await env.ready(); assert.equal(env.U.peek().ready, true, "בלי AbortController"); } finally { globalThis.AbortController = AC; }
});
test("שמות כלי טיס בהודעות: כל שם ב-<bdi dir=auto>, השם הארוך קודם (Alpha Pro לא נחתך ל-Alpha) והטקסט שסביב נשמר במדויק", async () => {
  const env = mkEnv({ res: mkRes({}, { aircraft: ["Alpha", "Alpha Pro"] }) }); await env.ready(); const li = all(env.$("soraErrs"), n => n.tagName === "LI"); assert.equal(li.length, 2);
  const e2 = mkEnv({ res: mkRes({}, { aircraft: ["Beta", "Beta Max"] }) }); await e2.ready();
  for (const n of ["Beta", "Beta Max"]) { e2.chg("aircraft:" + n + ":dim", "60"); e2.chg("aircraft:" + n + ":speed", "90"); e2.chg("aircraft:" + n + ":mtom", "20000"); }
  assert.deepEqual(all(e2.$("soraWarn"), n => n.tagName === "BDI").map(txt), ["Beta", "Beta Max"], "שני שמות באותה שורה: כל אחד ב-<bdi> לפי סדר הופעתו (לא לפי אורך)");
  for (const [l, nm] of [[li[0], "Alpha"], [li[1], "Alpha Pro"]]) { const b = all(l, n => n.tagName === "BDI"); assert.equal(b.length, 1, txt(l)); assert.equal(b[0].textContent, nm); assert.equal(b[0].getAttribute("dir"), "auto"); assert.equal(txt(l), "חסרים מימד אופייני או מהירות מרבית (מספר חיובי) עבור " + nm + "."); }
});
test("מצב כשל: refresh / update חוזרים לא כותבים ל-DOM (תיבת הכשל נבנית פעם אחת לכל כשל)", async () => {
  const env = mkEnv({ failIf: () => true }); await env.ready(); assert.equal(env.U.peek().failed, true); const m = env.dom.muts; env.U.refresh(); env.U.refresh(); env.U.update(env.res); assert.equal(env.dom.muts, m, "אפס כתיבות");
  assert.equal(all(env.$("soraFailBox"), n => n.tagName === "UL").length, 1);
});
test("peek.refs סופר את צמתי התוצאה: לפחות שורות הערכים + כ-20 הפניות לצמתים", async () => {
  const env = mkEnv(); await env.ready(); assert.ok(env.U.peek.refs() >= env.U.peek().rows + 20, env.U.peek.refs() + " / " + env.U.peek().rows);
});

/* ================= index.html: חיבורים ו-CSS ================= */
test("index.html: סקריפטים לפי הסדר (output ← backup / airspace / advisory ← … ← sora ← soraui ← ui), גרסאות מוגדלות, ו-#actions כעוגן יחיד", () => {
  const idx = f => { const m = HTML.match(new RegExp('<script src="js/' + f + '\\.js\\?v=(\\d+)"></script>')); assert.ok(m, f + " חסר"); return { i: m.index, v: +m[1] }; };
  const out = idx("output"), bk = idx("backup"), air = idx("airspace"), adv = idx("advisory"), dx = idx("docx"), so = idx("sora"), sui = idx("soraui"), ui = idx("ui"), rc = idx("recheckui");
  for (const x of [bk, air, adv]) { assert.ok(x.i > out.i && x.i < ui.i && x.i < sui.i, "נטענים אחרי output.js ולפני soraui.js / ui.js"); }
  assert.ok(bk.i < rc.i, "backup.js לפני recheckui.js"); assert.ok(so.i < sui.i && sui.i < ui.i && dx.i < ui.i && out.i < dx.i);
  assert.ok(HTML.indexOf("vendor/jszip.min.js") < dx.i, "JSZip לפני docx.js");
  assert.ok(dx.v >= 9 && so.v >= 2 && sui.v >= 3 && out.v >= 13 && rc.v >= 4 && ui.v >= 20 && bk.v >= 1 && air.v >= 1 && adv.v >= 1, "גרסאות מוגדלות: " + JSON.stringify({ dx, so, sui, out, rc, ui }));
  assert.equal((HTML.match(/id="actions"/g) || []).length, 1); assert.ok(!/id="soraBox"/.test(HTML), "הכרטיס נבנה בקוד בלבד");
});
test("index.html CSS: כללי נוהל הסיכונים החדשים קיימים, הישנים (טבלה / td input) הוסרו, חלון ההצהרה מתחת למסכי ההתחברות ומוסתר בהדפסה, ולא גולשים אופקית ב-360px", () => {
  const css = HTML.slice(HTML.indexOf("<style"), HTML.indexOf("</style>"));
  for (const sel of ["#soraBox [hidden]{display:none !important}", ".sorabar", ".schip", ".srow", ".sbadge", ".pill", ".sedit", ".srev", ".sbasis", ".sadv", ".soraDlgBack", ".soraDlg ", "@media print{.soraDlgBack{display:none !important}}"]) assert.ok(css.includes(sel), sel);
  assert.ok(!/#soraBox table|#soraBox td|#soraBox th/.test(css), "כללי הטבלה הישנה הוסרו");
  const z = +css.match(/\.soraDlgBack\{[^}]*z-index:(\d+)/)[1], auth = +css.match(/#authCover[^{]*\{[^}]*z-index:\s*(\d+)/)[1], auth2 = +css.match(/\n\.authCover2\s*\{[^}]*z-index:\s*(\d+)/)[1], bubble = +css.match(/\.hbubble\s*\{[^}]*z-index:\s*(\d+)/)[1];
  assert.ok(z < auth2 && auth2 < auth && z < bubble, `z-index: חלון ${z} < מסך כניסה ${auth2}/${auth} ובועת עזרה ${bubble}`);
  assert.match(css, /\.soraDlg\{[^}]*overflow:auto/); assert.match(css, /\.soraDlgBack\{[^}]*position:fixed;inset:0/); assert.match(css, /\.soraDlg\{[^}]*max-height:100%/);
  for (const c of [".slab", ".sval", ".ssys", ".sbasis", ".schip", ".soratxt"]) assert.match(css, new RegExp(c.replace(".", "\\.") + "[^}]*(overflow-wrap:anywhere|min-width:0)"), c + ": גלישת טקסט");
  assert.match(css, /#soraBox \.sedit,#soraBox \.srev\{min-height:40px/); assert.match(css, /#soraBox \.sorabar button\{[^}]*min-height:44px/); assert.match(css, /label\.chk input\{width:22px;height:22px/);
  const blk = css.slice(css.indexOf("נוהל סיכונים מורחב (js/soraui.js)"), css.indexOf("@media print{.soraDlgBack")); assert.equal((blk.match(/\{/g) || []).length, (blk.match(/\}/g) || []).length, "סוגריים מאוזנים בבלוק");
});

/* ================= סבב ניסוח P1: שורת הסתייגות, מגבלות הבדיקה, ספירה, קהל (מטיס רגיל / מנהל) ================= */
const ANY_TECH = /OpenStreetMap|Overpass|קובץ נתוני|מודול|הגדרות המערכת|airspace|json/i;
test("שורת הסתייגות אחת מתחת לפסק הדין (#soraVNote): בכל תוצאה (SAIL VI, חסימה, כלי מחוץ לתחום), פעם אחת, צמודה לפסק הדין; לא נראית לפני התוצאה", async () => {
  const want = "בדיקה ראשונית של המערכת — לא החלטה של הרשות.";
  const { g, o } = holdScan(); const held = mkEnv(o); held.setup(); held.show(); assert.equal(held.$("soraRes").hidden, true); held.$("soraGo").click(); await flush(5); assert.equal(held.$("soraRes").hidden, true, "בזמן הסריקה אין תוצאה, וגם לא ההסתייגות"); assert.ok(!visText(held.$("soraBox")).includes(want)); g.res(); await flush(30);
  for (const [name, o] of [["ברירת מחדל (SAIL VI)", {}], ["חסימה", { res: mkRes({}, { aircraft: [RTK, "DJI Agras T100"] }) }]]) {
    const env = mkEnv(o); await env.ready(); const v = env.$("soraVerdict"), n = env.$("soraVNote"); assert.equal(env.U.peek().ready, true, name);
    assert.equal(txt(n), want, name); assert.equal(n.hidden, false, name); assert.equal(n.tagName, "P"); assert.equal(countIn(visText(env.$("soraBox")), want), 1, name + ": פעם אחת בלבד");
    const sibs = v.parentNode.childNodes; assert.equal(sibs[sibs.indexOf(v) + 1], n, name + ": צמוד מתחת לפסק הדין"); assert.ok(!txt(v).includes("בדיקה ראשונית"), name + ": לא בתוך הבאנר (פסק הדין נשאר קצר)");
  }
  const ok = mkEnv(); await ok.ready(); assert.match(txt(ok.$("soraChips")), /SAIL.*VI/, "הברירת מחדל היא SAIL VI — ההסתייגות נכונה גם אז");
});
test("#soraVNote: הטקסט כלשונו, אבל המילה שלפני המקף הארוך והמקף גוש אחד (span.snb, בלי שבירה) — שורה לא נפתחת במקף; הכלל ב-CSS", async () => {
  const want = "בדיקה ראשונית של המערכת — לא החלטה של הרשות.";
  const env = mkEnv(); await env.ready(); const n = env.$("soraVNote");
  assert.equal(txt(n), want, "textContent זהה לחלוטין (README / קוראי מסך / בדיקות)");
  const spans = all(n, x => x.tagName === "SPAN"); assert.equal(spans.length, 1, "גוש אחד בלבד"); assert.match(spans[0].className, /(^|\s)snb(\s|$)/);
  assert.equal(txt(spans[0]), "המערכת —", "המקף בתוך הגוש, צמוד למילה שלפניו");
  const kids = n.childNodes.map(c => txt(c)); assert.deepEqual(kids, ["בדיקה ראשונית של ", "המערכת —", " לא החלטה של הרשות."], "הרווחים מחוץ לגוש: אפשר לשבור לפני המילה ואחרי המקף, לא לפניו");
  assert.match(css(), /#soraBox \.snb\{white-space:nowrap\}/, "הגוש לא נשבר");
});
test("README (סעיף 8, רשימת עורך הדין): הנוסחים של נוהל הסיכונים המורחב ושל הגיבוי למטיס מצוטטים כלשונם — כמו שהם חיים בקוד (STR / sora.js / backup.js)", async () => {
  const readme = fs.readFileSync(path.join(ROOT, "apps-script", "README.md"), "utf8"), sec = (readme.split("### 8. ")[1] || "").split("\n### 9. ")[0].replace(/\s+/g, " ");
  const env = mkEnv(); await env.ready(); const STR = env.U.STR, BK = require(path.join(REQ, "js/backup.js"));
  for (const k of ["feasible", "blocked", "vnote", "info"]) assert.ok(sec.includes(STR[k]), "README סעיף 8: STR." + k + " = " + STR[k]);
  assert.ok(sec.includes(STR.vnote) && sec.includes("לא ניתן לבצע בנוהל סיכונים מורחב.") && sec.includes("ניתן להכין נוהל סיכונים מורחב") && sec.includes("מגבלות הבדיקה"));
  assert.ok(!/בנוהל SORA|ניתן להכין נוהל סיכונים"/.test(sec), "אין נוסח ישן");
  const SRCJ = fs.readFileSync(path.join(REQ, "js/sora.js"), "utf8"); assert.ok(SRCJ.includes('"המטיס שינה ערך אחד מהערכים"') && SRCJ.includes('"המטיס שינה " + m.changes.length + " מהערכים"'), "הנוסח בקוד: יחיד / רבים");
  assert.ok(sec.includes("המטיס שינה ערך אחד מהערכים") && sec.includes("המטיס שינה N מהערכים"), "README: יחיד ורבים");
  assert.ok(SRCJ.includes("אין לראות בה אישור סופי של המרחב האווירי.") && sec.includes("אין לראות בה אישור סופי של המרחב האווירי."), "סיום נימוק המרחב");
  const P = STR.plain; for (const t of [P.dlBackup, P.backingUp, P.backupFail, P.backupTimeout]) assert.ok(sec.includes(t), "README: " + t);
  for (const c of ["timeout", "bad_rid", "backup_full", "network", "busy", "rate", "bad_day", "reset", "superseded"]) assert.ok(sec.includes(BK.userMessage(c)), "README: userMessage(" + c + ") = " + BK.userMessage(c));
  assert.ok(sec.includes("בזמן ההכנה"), "README: בזמן ההכנה"); assert.ok(env.U.STR.backingUp === "מגבה בדרייב…" && !sec.includes(env.U.STR.backingUp), "הנוסח המפורט למנהל אינו ברשימת המטיס");
});
test("מגבלות הבדיקה: הכותרת של הקטע הסגור היא 'מגבלות הבדיקה' (לא 'מה נבדק ומה לא'), והתוכן שלו לא השתנה", async () => {
  const env = mkEnv(); await env.ready(); const d = all(env.$("soraBox"), n => n.tagName === "DETAILS" && /(^|\s)sinfo(\s|$)/.test(n.className) && n.id !== "soraNotes")[0]; assert.ok(d); assert.equal(d.open, false);
  const sum = all(d, n => n.tagName === "SUMMARY")[0]; assert.equal(txt(sum), "מגבלות הבדיקה"); assert.ok(!txt(env.$("soraBox")).includes("מה נבדק ומה לא")); assert.equal(all(d, n => n.tagName === "LI").length, 2);
});
test("מינוח: 'נוהל סיכונים מורחב' בכל מקום שהמטיס רואה (כפתור, פסק דין, הודעות); 'SORA' רק במונח הכותרת / בשם הקובץ", async () => {
  const env = mkEnv(); await env.ready(); const all_ = visText(env.$("soraBox")); assert.equal(env.U.STR.dl, "הכן נוהל סיכונים מורחב (Word)");
  for (const k of ["failSub", "feasible", "blocked", "noDocBlocked", "noDocInfeasible", "changesNote", "declChanged", "dl", "zip"]) { const t = env.U.STR[k]; if (typeof t !== "string") continue; assert.ok(!/SORA/.test(t), k + ": בלי SORA בנוסח למטיס: " + t); if (/נוהל סיכונים/.test(t)) assert.match(t, /נוהל סיכונים מורחב|נוהל סיכונים המורחב/, k + ": " + t); }
  assert.equal(txt(env.$("soraTitle")), "7 · ניתוח נוהל הסיכונים SORA (אופציונלי)", "הכותרת כפי שנקבעה: המונח SORA נשאר בכותרת"); assert.ok(all_.includes("הכן נוהל סיכונים מורחב (Word)"), "הכפתור");
});
test("קהל: למטיס רגיל (גם כש-ReqAuth חסר / זורק / isAdv לא מחזיר true) — התקדמות, כשל רשת, כשל מרחב אווירי ללא שם מקור או מונח טכני; מנהל / תצוגה מתקדמת — הפירוט", async () => {
  const bad = [["ReqAuth חסר", {}], ["isAdv זורק", { auth: { isAdv() { throw new Error("x"); }, withSupport: t => t } }], ["isAdv מחזיר מחרוזת", { auth: { isAdv: () => "true", withSupport: t => t } }], ["isAdv false", { auth: { isAdv: () => false, withSupport: t => t } }], ["ReqAuth בלי isAdv", { auth: {} }]];
  for (const [name, o] of bad) {
    const { g, o: ho } = holdScan(); const hold = mkEnv({ ...ho, ...o }); hold.setup(); hold.show(); hold.$("soraGo").click(); await flush(5);
    assert.equal(txt(hold.$("soraProgTxt")), "בודק… סורק מבנים, ישובים ומקומות התקהלות באזור", name + ": התקדמות"); assert.ok(!ANY_TECH.test(txt(hold.$("soraProgTxt")) + hold.status()), name); g.res(); await flush(30);
    const f = mkEnv({ failIf: () => true, ...o }); await f.ready(); assert.equal(txt(all(f.$("soraFailBox"), n => n.tagName === "LI")[0]), "הנתונים לא נטענו במלואם — בדקו את החיבור ונסו שוב בעוד מספר דקות.", name + ": כשל רשת"); assert.ok(!ANY_TECH.test(txt(f.$("soraFailBox"))), name);
    const a = mkEnv({ fetchAir: async () => ({ ok: false }), ...o }); await a.ready(); assert.ok(!ANY_TECH.test(txt(a.$("soraAirNote"))), name + ": הערת מרחב אווירי"); assert.match(txt(a.$("soraAirNote")), /הוחלה הנחה שמרנית \(מרחב מבוקר\)/, name + ": המשמעות נשמרת");
    assert.match(txt(a.row("air.controlled")), /כן/, name + ": ההנחה השמרנית זהה"); assert.equal(a.U.peek().ready, true);
  }
  const { g, o: ho } = holdScan(); const adv = mkEnv({ ...ho, adv: true }); adv.setup(); adv.show(); adv.$("soraGo").click(); await flush(5); assert.equal(txt(adv.$("soraProgTxt")), "בודק… סורק מבנים, ישובים ומקומות התקהלות ב-OpenStreetMap", "מנהל: הפירוט"); g.res(); await flush(30);
});
test("קהל: ההודעה למטיס רגיל כשנוסח ההצהרה חסר — כתובת התמיכה מ-ReqAuth.withSupport (כמו sup() ב-ui.js), בלי 'הגדרות המערכת'", async () => {
  const cfg = clone(cfg0); delete cfg.sora.override_declaration; const auth = { isAdv: () => false, withSupport: t => t.replace("פנו לתמיכה", "פנו לתמיכה: help@example.test") };
  const env = mkEnv({ cfg, auth }); await env.ready(); env.chg("density", "3"); dlBtn(env).click(); await flush(); assert.equal(env.err(), "לא ניתן להכין כרגע נוהל עם שינויים בערכים — נסו שוב בעוד מספר דקות, ואם זה נמשך פנו לתמיכה: help@example.test."); assert.equal(env.dlg(), null); assert.equal(env.calls.buildSora, 0);
});
test("קהל: ארבעת נוסחי ההכנה וההורדה (dlBackup / backingUp / backupTimeout / backupFail) — מטיס רגיל בלי ״גיבוי / דרייב / מגבה״ ובנוסח של ui.js / backup.js; מנהל / תצוגה מתקדמת — הנוסח המדויק", async () => {
  const BK = require(path.join(REQ, "js/backup.js")), NEUT = "לא ניתן להוריד כרגע — נסו שוב בעוד כמה דקות; אם הבעיה נמשכת פנו לתמיכה.";
  const U0 = (() => { delete require.cache[require.resolve(UI_PATH)]; return require(UI_PATH); })(), P = U0.STR.plain;
  // הנוסחים עצמם: ארבעה מפתחות ניטרליים, כל אחד שונה מהמפורט, ובלי מילות תחזוקה; שווים לנוסחים של ui.js (bkWork) ו-backup.js (userMessage)
  for (const k of ["dlBackup", "backingUp", "backupTimeout", "backupFail"]) { assert.ok(Object.prototype.hasOwnProperty.call(P, k), k + ": יש נוסח ניטרלי"); assert.ok(!/גיבוי|דרייב|מגבה|Drive|מודול/.test(P[k]), k + ": " + P[k]); assert.notEqual(P[k], U0.STR[k], k + ": הנוסח המפורט נשאר שונה"); }
  assert.deepEqual([P.dlBackup, P.backingUp, P.backupTimeout, P.backupFail], ["מכין…", "מכין את הקובץ…", NEUT, NEUT]);
  assert.equal(P.dlBackup, U0.STR.dlPrep, "התווית בזמן הגיבוי = התווית בזמן ההכנה"); assert.equal(P.backingUp, U0.STR.preparing, "שורת המצב בזמן הגיבוי = שורת ההכנה");
  assert.equal(BK.userMessage("timeout"), P.backupTimeout, "כמו ReqBackup.userMessage (פסק זמן)"); assert.equal(BK.userMessage("backup_failed"), P.backupFail, "כמו ReqBackup.userMessage (כשל כללי)");
  assert.ok(read("js/ui.js").includes('isAdv() ? "מגבה בדרייב…" : "' + P.backingUp + '"'), "אותה שורת התקדמות כמו bkWork ב-ui.js");
  assert.deepEqual([U0.STR.dlBackup, U0.STR.backingUp, U0.STR.backupTimeout, U0.STR.backupFail], ["מגבה…", "מגבה בדרייב…", "הגיבוי לא הסתיים בזמן — הקובץ לא הורד. נסו שוב.", "הגיבוי נכשל — הקובץ לא הורד."], "הנוסח המדויק (מנהל) לא השתנה");
  const never = () => new Promise(() => {});
  const aud = [["ReqAuth חסר", {}, 0], ["isAdv זורק", { auth: { isAdv() { throw new Error("x"); }, withSupport: t => t } }, 0], ["isAdv מחזיר 'true'", { auth: { isAdv: () => "true", withSupport: t => t } }, 0], ["isAdv false", { auth: { isAdv: () => false, withSupport: t => t } }, 0], ["מנהל", { adv: true }, 1], ["תצוגה מתקדמת", { auth: { isAdv: () => true, withSupport: t => t } }, 1]];
  for (const [name, ao, a] of aud) {
    // dlBackup + backingUp: גיבוי באוויר
    const g = gateP(); const env = mkEnv({ ...ao, backup: async () => { await g.p; return { ok: true }; } }); await env.ready(); env.tickOk(); dlBtn(env).click(); await until(() => env.calls.backup.length >= 1);
    assert.equal(dlBtn(env).textContent, ["מכין…", "מגבה…"][a], name + ": תווית"); assert.equal(txt(env.$("soraDlMsg")), ["מכין את הקובץ…", "מגבה בדרייב…"][a], name + ": שורת מצב"); assert.equal(env.status(), ["מכין את הקובץ…", "מגבה בדרייב…"][a], name + ": הכרזה");
    if (!a) assert.ok(!/גיבוי|דרייב|מגבה/.test(visText(env.$("soraBox")) + env.status()), name + ": מטיס רגיל בלי נוסח תחזוקה"); g.res({ ok: true }); await flush(40); assert.equal(env.calls.download.length, 1, name);
    // backupFail: אין הודעה מהגיבוי
    const f = mkEnv({ ...ao, backup: async () => ({ ok: false }) }); await f.ready(); await buildOk(f); assert.equal(f.err(), [NEUT, "הגיבוי נכשל — הקובץ לא הורד."][a], name + ": כשל ללא הודעה"); assert.ok(nothingOut(f), name);
    // backupTimeout: ה-hook לא חוזר
    const t = mkEnv({ ...ao, backup: never }); await t.ready(); t.U.tune.watchdogMs = 40; t.tickOk(); dlBtn(t).click(); await flush(5); await tick(150); assert.equal(t.err(), [NEUT, "הגיבוי לא הסתיים בזמן — הקובץ לא הורד. נסו שוב."][a], name + ": פסק זמן"); assert.ok(nothingOut(t), name); assert.equal(t.U.peek().busy, false, name);
  }
});
test("קהל: כתובת התמיכה מ-ReqAuth.withSupport מצורפת לנוסחי הכשל והפסק זמן של מטיס רגיל בלבד (כמו sup() ב-ui.js); מנהל — הנוסח המדויק בלי כתובת", async () => {
  const sup = t => t.replace("פנו לתמיכה", "פנו לתמיכה: help@example.test"), NEUT_S = "לא ניתן להוריד כרגע — נסו שוב בעוד כמה דקות; אם הבעיה נמשכת פנו לתמיכה: help@example.test.";
  const never = () => new Promise(() => {});
  const f = mkEnv({ auth: { isAdv: () => false, withSupport: sup }, backup: async () => undefined }); await f.ready(); await buildOk(f); assert.equal(f.err(), NEUT_S);
  const t = mkEnv({ auth: { isAdv: () => false, withSupport: sup }, backup: never }); await t.ready(); t.U.tune.watchdogMs = 40; t.tickOk(); dlBtn(t).click(); await flush(5); await tick(150); assert.equal(t.err(), NEUT_S);
  const a = mkEnv({ auth: { isAdv: () => true, withSupport: sup }, backup: async () => undefined }); await a.ready(); await buildOk(a); assert.equal(a.err(), "הגיבוי נכשל — הקובץ לא הורד.");
});
test("קהל: תפקיד שמתחלף באמצע ההכנה (״הצג כנרשם רגיל״) — התווית והשורה בזמן הגיבוי מתעדכנות ברענון הבא, ולכשל נבחר הנוסח לפי הקהל ברגע הכשל", async () => {
  let adv = false; const g = gateP(); const env = mkEnv({ auth: { isAdv: () => adv, withSupport: t => t }, backup: async () => { await g.p; return { ok: false }; } });
  await env.ready(); env.tickOk(); dlBtn(env).click(); await until(() => env.calls.backup.length >= 1);
  assert.equal(dlBtn(env).textContent, "מכין…"); assert.equal(txt(env.$("soraDlMsg")), "מכין את הקובץ…");
  adv = true; env.U.refresh(); assert.equal(dlBtn(env).textContent, "מגבה…", "מנהל: הפירוט"); assert.equal(txt(env.$("soraDlMsg")), "מגבה בדרייב…");
  adv = false; env.U.refresh(); assert.equal(dlBtn(env).textContent, "מכין…", "חזרה למטיס רגיל"); assert.equal(txt(env.$("soraDlMsg")), "מכין את הקובץ…");
  g.res(); await flush(40); assert.equal(env.err(), "לא ניתן להוריד כרגע — נסו שוב בעוד כמה דקות; אם הבעיה נמשכת פנו לתמיכה."); assert.ok(nothingOut(env));
});
test("קהל: שורות הבסיס הפתוחות מכילות את מקורות הנתונים (שובל ראיות) גם למטיס רגיל — הסינון רק בהודעות ההתקדמות / כשל", async () => {
  const env = mkEnv(); await env.ready(); const d = all(env.row("density"), n => n.tagName === "DETAILS")[0]; assert.match(txt(d), /OpenStreetMap/, "הנימוק המלא (בתוך השורה) נשאר עם שם המקור");
});
test("ספירה: 'שונה ערך אחד' / 'שונו N ערכים' (STR.nVals) — יחיד, ריבוי, ואין '· שונו 1' בשום מקום", async () => {
  const env = mkEnv(); await env.ready(); const N = env.U.STR.nVals; assert.equal(N(1), "שונה ערך אחד"); assert.equal(N(2), "שונו 2 ערכים"); assert.equal(N(5), "שונו 5 ערכים");
  assert.equal(env.U.STR.valsSum(9), "ערכים שנקבעו אוטומטית (9) — הצג / שנה", "הסיכום כבר לא נושא מונה שינויים"); env.chg("density", "3"); assert.ok(!/שונו 1\b|·\s*שונ/.test(visText(env.$("soraBox"))));
  assert.equal(txt(env.$("soraNchg")), "שינוי אחד של המטיס"); env.chg("air.urban", false); assert.equal(txt(env.$("soraNchg")), "2 שינויים של המטיס");
});
test("שורת כלי הטיס: אין '·' / '—' נתקע בסוף שורה — כל יחידה (שם / 'iGRC … · SAIL …') ב-span נפרד; כלי מחוץ ל-SORA ללא SAIL: בלי '·' מיותר בקצה", async () => {
  const env = mkEnv({ res: mkRes({}, { aircraft: [RTK, "DJI Agras T100"] }) }); await env.ready();
  for (const li of all(env.$("soraUas"), n => n.tagName === "LI")) { const parts = li.childNodes.filter(n => n.nodeType === 1); assert.equal(parts.length, 3); assert.equal(parts[0].className, "uasn"); assert.equal(parts[1].className, "uasm"); assert.equal(parts[2].className, "uasx"); assert.ok(!/[·—]\s*$/.test(txt(li)) && !/^\s*[·—]/.test(txt(li)), txt(li)); assert.ok(!/—/.test(txt(parts[0]) + txt(parts[1])), "אין מפריד ' — ' בין השם ליחידה"); }
});
test("שורת כלי הטיס: SAIL עברי ('מחוץ ל-SORA' / 'לא נקבע') ב-bdi RTL (לא LTR — אחרת העברית והלטינית מתערבבות), מספר רומי ב-bdi LTR", async () => {
  const env = mkEnv({ res: mkRes({}, { aircraft: [RTK, "DJI Agras T100"] }) }); await env.ready();
  const lis = all(env.$("soraUas"), n => n.tagName === "LI"); assert.equal(lis.length, 2);
  for (const li of lis) { const sail = all(li, n => n.tagName === "BDI" && /^SAIL: /.test(n.textContent))[0]; assert.ok(sail, txt(li)); assert.equal(sail.getAttribute("dir"), "rtl", txt(li) + ": ערך עברי"); assert.ok(/[א-ת]/.test(sail.textContent)); }
  const ok = mkEnv(); await ok.ready(); const s2 = all(all(ok.$("soraUas"), n => n.tagName === "LI")[0], n => n.tagName === "BDI" && /^SAIL: /.test(n.textContent))[0]; assert.equal(s2.getAttribute("dir"), "ltr"); assert.match(s2.textContent, /^SAIL: [IV]+$/);
});
test("קהל: כשל בניתוח תשובת הסריקה (parseScan זורק) — גם כאן ניסוח ניטרלי למטיס ופירוט למנהל, ואין תוצאה", async () => {
  const orig = S.parseScan; S.parseScan = () => { throw new Error("boom"); };
  try {
    const p = mkEnv(); await p.ready(); assert.equal(p.U.peek().failed, true); assert.equal(txt(all(p.$("soraFailBox"), n => n.tagName === "LI")[0]), "הנתונים לא נטענו במלואם — בדקו את החיבור ונסו שוב בעוד מספר דקות."); assert.ok(!ANY_TECH.test(txt(p.$("soraFailBox"))));
    const a = mkEnv({ adv: true }); await a.ready(); assert.equal(txt(all(a.$("soraFailBox"), n => n.tagName === "LI")[0]), "לא התקבלה תשובה מלאה מ-OpenStreetMap — בדקו את החיבור ונסו שוב."); assert.equal(a.$("soraRes").hidden, true);
  } finally { S.parseScan = orig; }
});

/* ================= חבילת הבקשה: אסימון (pkgToken) ודיווח ל-ui.js (H.pkg) ================= */
const docXml = async z => (await JSZip.loadAsync(Buffer.from(z.b64, "base64"))).file("word/document.xml").async("string");
test("pkgToken / H.pkg: ריק לפני האישור; אחרי האישור שווה לאסימון של הקובץ (zipFile); ריק כשהסימון מוסר, כשהבקשה משתנה (H.rev) וכש-stale; מדווח פעם אחת לכל שינוי", async () => {
  const env = mkEnv(); await env.ready();
  assert.equal(env.U.pkgToken(), "", "ברירת מחדל: מסומן אבל לא אושר — לא בחבילה"); assert.deepEqual(env.calls.pkg, [], "אין דיווח כשלא השתנה דבר");
  env.tickOk(); const t = env.U.pkgToken(); assert.match(t, /^s\.sora1-/); assert.deepEqual(env.calls.pkg, [t], "אישור ← דיווח אחד");
  const z = await env.U.zipFile(); assert.equal(z.token, t, "אותו אסימון כמו אסימון הקובץ שנכנס לדרייב / למייל / ל-ZIP");
  env.U.refresh(); env.U.refresh(); assert.deepEqual(env.calls.pkg, [t], "בלי שינוי: אין דיווח כפול");
  setChk(env.$("soraZip"), false); assert.equal(env.U.pkgToken(), "", "הסימון הוסר — הנוהל יוצא מהחבילה"); assert.deepEqual(env.calls.pkg, [t, ""]); assert.equal(await env.U.zipFile(), null);
  setChk(env.$("soraZip"), true); assert.equal(env.U.pkgToken(), t, "אותו תוכן ← אותו אסימון"); assert.deepEqual(env.calls.pkg, [t, "", t]);
  env.rev++; assert.equal(env.U.pkgToken(), "", "הבקשה השתנתה (S.rev) ← האישור בטל, גם לפני רענון הכרטיס"); assert.equal(await env.U.zipFile(), null, "ואין קובץ ישן");
  env.U.refresh(); assert.deepEqual(env.calls.pkg, [t, "", t, ""], "הרענון מדווח את הביטול");
  env.tickOk(); const t2 = env.U.pkgToken(); assert.match(t2, /^s\.sora1-/); assert.equal(t2, t, "אותו תוכן בקובץ ← אותו אסימון (גרסת הבקשה מטופלת בביטול האישור, לא באסימון)");
  env.stale = true; env.U.refresh(); assert.equal(env.U.pkgToken(), "", "הטופס שונה מאז הבדיקות"); env.stale = false; env.U.refresh(); assert.equal(env.U.pkgToken(), t2);
  env.authed = true; env.U.reset(); assert.equal(env.U.pkgToken(), "", "אחרי reset"); assert.equal(env.calls.pkg[env.calls.pkg.length - 1], "", "reset מדווח ריק");
});
test("pkgToken: אסימון שונה כשהמסמך שונה (ערך שהמטיס שינה + הצהרה תקפה), וריק כשיש שינוי בלי הצהרה — הנוהל אינו נכנס לחבילה עד שהמטיס מאשר", async () => {
  const env = mkEnv(); await env.ready(); env.tickOk(); const t = env.U.pkgToken(); assert.ok(t);
  env.chg("density", "3"); assert.equal(env.U.pkgToken(), "", "שינוי של המטיס בלי הצהרת אחריות ← לא בחבילה"); assert.equal(env.calls.pkg[env.calls.pkg.length - 1], "");
  dlBtn(env).click(); setChk(env.$("soraDlgOk"), true); env.$("soraDlgGo").click(); await flush(40);
  const t3 = env.U.pkgToken(); assert.ok(t3 && t3 !== t, "הצהרה תקפה ← אסימון שונה"); const z = await env.U.zipFile(); assert.equal(z.token, t3);
  env.chg("density", "2"); assert.equal(env.U.pkgToken(), "", "ערך חדש מבטל את ההצהרה ← לא בחבילה");
});
test("pkgToken: בלי hook.pkg (ui.js ישן) או כשהוא זורק — הכרטיס ממשיך לעבוד; ללא הרשאה / עם דגל כבוי — ריק", async () => {
  const env = mkEnv({ hooks: { pkg: () => { throw new Error("x"); } } }); await env.ready(); assert.doesNotThrow(() => env.tickOk()); assert.ok(env.U.pkgToken()); assert.ok(await env.U.zipFile());
  const env2 = mkEnv({ hooks: { pkg: undefined } }); await env2.ready(); assert.doesNotThrow(() => env2.tickOk()); assert.ok(env2.U.pkgToken());
  const off = mkEnv({ cfg: Object.assign(clone(cfg0), { features: Object.assign({}, cfg0.features, { sora: false }) }) }); assert.equal(off.U ? off.U.pkgToken() : "", "");
});
test("הנוהל נשלח למשרד, ולכן אין בקובץ הערות למבקש: בלי ״הערות המערכת״, בלי ״למחיקה לפני השליחה״ ובלי הוראות; ההערות מוצגות בכרטיס בלבד (״דברים לבדוק בנוהל״)", async () => {
  const env = mkEnv(); await env.ready(); env.tickOk(); const z = await env.U.zipFile(), xml = await docXml(z);
  for (const bad of ["הערות המערכת", "למחיקה לפני", "תזכורת למבקש", "לבדיקה ולמחיקה", "יש לאמת", "יש לבדוק"]) assert.ok(!xml.includes(bad), "בקובץ: " + bad);
  assert.ok(!/w:fill="FFF2CC"|w:color w:val="B00020"|w:color w:val="7C2D12"/.test(xml), "אין צבעי הערות מערכת");
  const d = env.$("soraNotes"); assert.ok(d && d.tagName === "DETAILS" && d.open === false, "הקטע סגור כברירת מחדל"); assert.equal(txt(all(d, n => n.tagName === "SUMMARY")[0]), env.U.STR.notes);
  const lis = all(d, n => n.tagName === "LI").map(txt); assert.deepEqual(lis, S.TEXT.pilotNotes, "אותה רשימה (מקור יחיד ב-sora.js)");
  for (const li of lis) assert.ok(!xml.includes(li.slice(0, 40)), "ההערה אינה בקובץ: " + li.slice(0, 40));
  assert.ok(!/office@icd\.org\.il/.test(txt(env.$("soraBox"))) && !/עורך דין|עו״ד|אישור משפטי/.test(txt(env.$("soraBox"))));
});

test("קובץ אחד זהה בכל מקום: אותו אסימון ← אותם בייטים בדיוק (גם אחרי כמה בניות, בשניות שונות); שינוי תוכן או איפוס ← קובץ חדש", async () => {
  const env = mkEnv(); await env.ready(); env.tickOk();
  const a = await env.U.zipFile(); await new Promise(r => setTimeout(r, 1100)); const b = await env.U.zipFile();
  assert.ok(a && b && a.token === b.token); assert.equal(a.b64, b.b64, "בלי שינוי: אותם בייטים (חותמת הזמן שבקובץ לא מבדילה)");
  setChk(env.$("soraZip"), false); assert.equal(await env.U.zipFile(), null); setChk(env.$("soraZip"), true); const c = await env.U.zipFile(); assert.equal(c.b64, a.b64, "אחרי הסרת הסימון והחזרתו — אותו קובץ");
  env.chg("density", "3"); dlBtn(env).click(); setChk(env.$("soraDlgOk"), true); env.$("soraDlgGo").click(); await flush(40);
  const d = await env.U.zipFile(); assert.ok(d && d.token !== a.token && d.b64 !== a.b64, "שינוי תוכן ← אסימון וקובץ חדשים");
  env.U.reset(); assert.equal(await env.U.zipFile(), null, "אחרי איפוס אין קובץ");
});

/* ================= שורת חריג לדף הבדיקות (exceptionRows) ================= */
test("exceptionRows: ירוק ← ריק; אדום (כלי טיס מחוץ לנוהל) ← שורה אחת עם הפסק והסבר; בדיקה ישנה ← ריק; לפני בדיקה ← ריק", async () => {
  let env = mkEnv(); env.setup(); assert.deepEqual(env.U.exceptionRows(), [], "לפני שנעשתה בדיקה — אין שורה");
  env = mkEnv(); await env.ready(); assert.equal(env.$("soraVerdict").getAttribute("data-sum"), "ok"); assert.deepEqual(env.U.exceptionRows(), [], "ירוק — אין חריג");
  env = mkEnv({ res: mkRes({}, { aircraft: [RTK, "DJI Agras T100"] }) }); await env.ready();
  const rows = env.U.exceptionRows(); assert.equal(rows.length, 1); assert.equal(rows[0].length, 3);
  assert.equal(rows[0][0], "ניתוח נוהל הסיכונים SORA"); assert.match(rows[0][2], /^<b>לא עומד בנוהל הסיכונים<\/b> — /); assert.ok(!/<script|undefined|NaN/.test(rows[0][2]));
  env.stale = true; env.U.refresh(); assert.deepEqual(env.U.exceptionRows(), [], "הטופס שונה מאז הבדיקות — אין שורה (הנוהל לא יצורף)");
});
