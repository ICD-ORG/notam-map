# -*- coding: utf-8 -*-
# © 2026 הארגון הישראלי לרחפנים (ICD) — כל הזכויות שמורות · © 2026 Israel Drone Organization (ICD) — All rights reserved · LICENSE
"""
updater.py — תוכנית ב': מחולל notam-data.json מאתר רש"ת
הארגון הישראלי לרחפנים · icd.org.il

שימוש: python updater.py
פלט:  notam-data.json (להעלאה לאתר לצד notam-map.html)
תזמון אוטומטי: Windows Task Scheduler / cron, פעם ביום.
"""
import re, json, sys, time, urllib.request, urllib.parse, datetime, html as H

LIST_URL = 'https://brin.iaa.gov.il/aeroinfo/AeroInfo.aspx?msgType=Notam'
HDRS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Referer': LIST_URL}

PHRASES = [
 ('UAS/UAV ACT WILL TAKE PLACE AT','פעילות כטב"מ/רחפנים תתקיים ב'),
 ('UAS ACT WILL TAKE PLACE AT','פעילות כטב"מ תתקיים ב'),
 ('UAS ACT WILL TAKE PLACE WI AIRSTRIP','פעילות כטב"מ תתקיים בתוך המנחת'),
 ('AN AREA BTN THE FLW PSNS','אזור בין נקודות הציון הבאות'),
 ('AN AREA BTN THE FLW PSN','אזור בין נקודות הציון הבאות'),
 ('AN AREA BTN FLW PSN','אזור בין נקודות הציון הבאות'),
 ('CLSD BTN FLW PSN','סגור בין נקודות הציון הבאות'),
 ('BTN FLW PSN','בין נקודות הציון הבאות'),
 ('RADIUS CENTERED ON PSN','רדיוס שמרכזו בנ.צ.'),
 ('CENTERED ON PSN','שמרכזו בנ.צ.'),
 ('AN AREA AT','אזור ב'),('AN AREA WI','אזור בתוך'),('AN AREA FM','אזור מ'),
 ('CLSD TO ALL FLT INCLUDING AGRICULTURE FLT','סגור לכל הטיסות כולל טיסות ריסוס חקלאיות'),
 ('CLSD TO ALL FLT INCLUDING','סגור לכל הטיסות כולל'),
 ('CLSD TO ALL FLT','סגור לכל הטיסות'),
 ('TO ALL FLT','לכל הטיסות'),
 ('CLSD FM GND UP TO','סגור מהקרקע ועד'),
 ('FM GND UP TO','מהקרקע ועד'),('FM GND UP','מהקרקע ועד'),
 ('OPS WILL BE COORD AND APPROVED BY ATC','הפעילות תתואם ותאושר ע"י בקרת התעופה'),
 ('OPS OF AGRICULTURE FLT AVBL WITH 15MIN PPR FM ATC','טיסות ריסוס יתאפשרו באישור מוקדם של 15 דק\' מהבקרה'),
 ('OPS OF AGRICULTURE FLT WITH 15MIN PPR FM ATC','טיסות ריסוס באישור מוקדם של 15 דק\' מהבקרה'),
 ('OPS OF AGRICULTURE FLT','טיסות ריסוס חקלאיות'),
 ('AGRICULTURE FLT','טיסות ריסוס חקלאיות'),
 ('OPS AVBL WITH PPR FM ATC ONLY','הפעלה באישור מוקדם מהבקרה בלבד'),
 ('BY PPR FM ATC','באישור מוקדם מבקרת התעופה'),
 ('PPR FM ATC','אישור מוקדם מבקרת התעופה'),
 ('XNG CLOSURE BY PPR FM FLW','חציית הסגירה באישור מוקדם מהגורמים הבאים'),
 ('CTN ADZ','מומלצת זהירות'),
 ('FT AMSL','רגל מעל פני הים'),('FT AGL','רגל מעל הקרקע'),('M AGL','מטר מעל הקרקע'),
 ('NM RADIUS','מייל ימי רדיוס'),('KM RADIUS','ק"מ רדיוס'),('M RADIUS','מטר רדיוס'),
 ('ULTRALIGHT BUBBLE','בועת זעירים'),('MODEL ACFT','טיסנים'),('TRG AREA','אזור אימונים'),
 ('DOM FLT','טיסות פנים-ארציות'),('MIL FLT','טיסות צבאיות'),
 ('PROHIBITED','אסור'),('EXC','למעט'),('INCLUDING','כולל'),
 ('FLW PSN','נקודות הציון הבאות'),('PSN','נ.צ.'),('CLSD','סגור'),('BTN','בין'),
 ('OPS OF','הפעלת'),('HEL','מסוקים'),('FLT','טיסות'),('UP TO','עד'),
 (' AT ',' ב-'),(' WI ',' בתוך '),(' FM ',' מ-'),
]

def http_get(url):
    req = urllib.request.Request(url, headers=HDRS)
    try:
        return urllib.request.urlopen(req, timeout=90).read().decode('utf-8', 'ignore')
    except urllib.error.URLError as e:
        import ssl
        if isinstance(getattr(e, 'reason', None), ssl.SSLError):
            raise SystemExit('שגיאת תעודת TLS מול אתר רשות שדות התעופה (' + str(e.reason) + '). זו תקלה בצד האתר (למשל תעודה שפגה) — '
                             'לא מכבים את אימות התעודה; הריצה הבאה תנסה שוב, ודף בקשות הטיסה יחסום בקשות כשהנוטמים ישנים מדי.')
        raise

def collect_fields(page):
    fields = {}
    for m in re.finditer(r'<input[^>]*name="([^"]+)"[^>]*>', page):
        tag, name = m.group(0), m.group(1)
        vm = re.search(r'value="([^"]*)"', tag)
        tp = re.search(r'type="([^"]*)"', tag); t = tp.group(1) if tp else 'text'
        if t in ('checkbox', 'radio'):
            if 'checked' in tag: fields[name] = vm.group(1) if vm else 'on'
        elif t not in ('submit', 'button'):
            fields[name] = vm.group(1) if vm else ''
    return fields

def fetch_detail(fields0, num):
    f = dict(fields0)
    f.update({'hidMsgNum': num, 'hidMode': 'more', 'hidCurOrHist': 'Current',
              'hidTblClientId': '', 'btnMoreInfo': 'btnMoreInfo'})
    body = urllib.parse.urlencode(f).encode()
    req = urllib.request.Request(LIST_URL, data=body,
        headers={**HDRS, 'Content-Type': 'application/x-www-form-urlencoded'})
    out = urllib.request.urlopen(req, timeout=90).read().decode('utf-8', 'ignore')
    m = re.search(r"\(([A-Z]\d{4}/\d{2}\s+NOTAM[NRC][\s\S]*?)'\);", out)
    if not m: return None
    txt = m.group(1)
    txt = txt.replace('</MsgText><MsgText>', '\n')
    txt = re.sub(r'</?Msg(Text)?>', '', txt)
    txt = txt.replace('\\r\\n', '\n').replace('\\n', '\n').replace("\\'", "'")
    txt = re.sub(r'[ \t]+\n', '\n', txt)
    return txt.strip()

def fmt_coord(a, b, c, d, e, f):
    return f"{int(a)}°{int(b):02d}'{round(float(c)):02d}\"N {int(d)}°{int(e):02d}'{round(float(f)):02d}\"E"

def translate(raw, e_text):
    t = ' ' + re.sub(r'\s+', ' ', e_text).strip() + ' '
    t = re.sub(r'(\d{2})(\d{2})(\d{2}(?:\.\d+)?)N\s?0?(\d{2})(\d{2})(\d{2}(?:\.\d+)?)E',
               lambda m: fmt_coord(*m.groups()), t)
    t = re.sub(r'N(\d{2})(\d{2})(\d{2}(?:\.\d+)?)E\s?0?(\d{2})(\d{2})(\d{2}(?:\.\d+)?)',
               lambda m: fmt_coord(*m.groups()), t)
    for en, he in PHRASES: t = t.replace(en, he)
    t = re.sub(r'\s+,', ',', t); t = re.sub(r'\s+\.', '.', t); t = re.sub(r'\)\s*$', '', t).strip()
    b = re.search(r'B\)\s*(\d{10})', raw); c = re.search(r'C\)\s*(\d{10})', raw)
    perm = bool(re.search(r'C\)\s*PERM', raw))
    fmt = lambda s: f"{s[4:6]}/{s[2:4]}/20{s[0:2]} {s[6:8]}:{s[8:10]} UTC"
    if b:
        t += '\nבתוקף: מ-' + fmt(b.group(1)) + (' (קבוע)' if perm else (' עד ' + fmt(c.group(1)) if c else ''))
    d = re.search(r'D\)\s*([^\n]*)', raw)
    if d: t += '\nלו"ז: ' + d.group(1).strip()
    return t

SEEN_KEEP_DAYS = 60   # כמה זמן זוכרים נוט"ם שנעלם מהרשימה (כדי שחזרה אחרי כשל משיכה לא תיחשב "חדש")

def merge_first_seen(prev, notams, now_iso):
    """מוסיף לכל נוט"ם first_seen = מתי המפה קלטה אותו לראשונה, ושומר זאת בין ריצות.
    prev: תוכן notam-data.json הקודם (dict) או None. המילון 'seen' נשמר גם לנוט"מים שנעלמו זמנית.
    כלל: נוט"ם שלא הופיע בקובץ הקודם ובמילון seen = חדש => first_seen = עכשיו.
    אם אין קובץ קודם תקין — הזמן לא ידוע (None) ולא מסומן "חדש"; ההיסטוריה לא מומצאת."""
    old = {}                                    # id -> {'f': first_seen|None, 'l': last_seen|None}
    seen = prev.get('seen') if isinstance(prev, dict) else None
    notams_prev = prev.get('notams') if isinstance(prev, dict) else None
    if isinstance(notams_prev, list):
        for n in notams_prev:
            if isinstance(n, dict) and n.get('id'):
                old[n['id']] = {'f': n.get('first_seen') or None, 'l': prev.get('fetched_iso')}
    if isinstance(seen, dict):
        for k, v in seen.items():
            if isinstance(v, dict):
                cur = old.get(k, {})
                old[k] = {'f': v.get('f') or cur.get('f'), 'l': v.get('l') or cur.get('l')}
    # בסיס השוואה תקף רק אם יש בו נוט"מים מוכרים או מילון seen; קובץ ריק בפורמט ישן (ריצה שכשלה) = לא ידוע, לא "הכול חדש"
    valid = bool(old) or isinstance(seen, dict)
    new_seen = {}
    for n in notams:
        rec = old.get(n['id'])
        f = rec['f'] if rec else (now_iso if valid else None)
        if f: n['first_seen'] = f
        else: n.pop('first_seen', None)
        new_seen[n['id']] = {'f': f, 'l': now_iso}
    cutoff = (datetime.datetime.strptime(now_iso, '%Y-%m-%dT%H:%M:%SZ') -
              datetime.timedelta(days=SEEN_KEEP_DAYS)).strftime('%Y-%m-%dT%H:%M:%SZ')
    for k, rec in old.items():                  # נוט"מים שנעלמו הפעם: נשמרים עד SEEN_KEEP_DAYS
        if k not in new_seen and rec.get('l') and rec['l'] >= cutoff:
            new_seen[k] = {'f': rec['f'], 'l': rec['l']}
    return new_seen

def load_previous(path='notam-data.json'):
    try:
        with open(path, encoding='utf-8') as f: return json.load(f)
    except Exception:
        return None

def from_raw(path='notam-raw.json'):
    """(16.12.2026) מקור חלופי: notam-raw.json שנשלח מאפליקציית הצוות (עובד פתח את דף הנוטמים של רש"ת ולחץ "שלח לאפליקציה").
    מחזיר את אותם מבנים שהמשיכה מהאתר מחזירה; fetch_detail מוחלף בקריאה מהקובץ."""
    with open(path, encoding='utf-8') as f:
        d = json.load(f)
    raw = {it['id']: it['raw'] for it in d.get('items', []) if it.get('id') and it.get('raw')}
    if len(raw) < 5:
        raise SystemExit('שגיאה: notam-raw.json ריק או חלקי')
    globals()['fetch_detail'] = lambda fields0, num: raw.get(num)
    locs = {it['id']: it.get('loc', '') for it in d.get('items', []) if it.get('id')}
    return {k: k for k in raw}, dict(raw), locs, {}

def main():
    if '--from-raw' in sys.argv:
        print('קורא נוטמים מ-notam-raw.json (נשלח מאפליקציית הצוות)...')
        num_map, previews, locs, fields0 = from_raw()
    else:
        num_map, previews, locs, fields0 = from_site()
    _process(num_map, previews, locs, fields0)

def from_site():
    print('מושך רשימת נוטמים...')
    page = http_get(LIST_URL)
    if 'NotamID' not in page:
        raise SystemExit('שגיאה: הרשימה לא נטענה (ייתכן שהכתובת חסומה מהרשת הזו)')

    num_map = {}
    for m in re.finditer(r'divMainInfo_(\d+)"[\s\S]{0,2500}?<td class="NotamID">\s*([A-Z]\d{4}/\d{2})', page):
        num_map.setdefault(m.group(2), m.group(1))

    cells = re.findall(r'<td class="(NotamID|Location|MsgText)">\s*([\s\S]*?)\s*</td>', page)
    previews, locs, cur = {}, {}, None
    i = 0
    while i < len(cells):
        typ, val = cells[i]; val = H.unescape(val).strip()
        if typ == 'NotamID' and val:
            cur = val; previews.setdefault(cur, '')
            if i + 1 < len(cells) and cells[i+1][0] == 'Location':
                locs[cur] = cells[i+1][1].strip(); i += 1
        elif typ == 'MsgText' and cur and val and val != '&nbsp;':
            previews[cur] += ' ' + val
        i += 1
    return num_map, previews, locs, collect_fields(page)

def _process(num_map, previews, locs, fields0):
    uas = [k for k, v in previews.items() if re.search(r'\bUAS\b|\bUAV\b', v)]
    print(f'סה"כ {len(previews)} נוטמים, מהם {len(uas)} כטב"מ. מושך פרטים מלאים...')

    notams = []
    for k, nid in enumerate(uas, 1):
        num = num_map.get(nid)
        if not num: continue
        try:
            raw = fetch_detail(fields0, num)
            if not raw: print(f'[{k}/{len(uas)}] {nid} — אין פירוט'); continue
            eM = re.search(r'E\)\s*([\s\S]*?)(?=\n[FG]\)|$)', raw)
            e_text = eM.group(1).strip() if eM else raw
            nm = re.search(r'AT\s+([A-Z][A-Z0-9\-/ ]{2,40}?)(?:[,\.\n]|$)', e_text)
            name = nm.group(1).strip() if nm else nid
            notams.append({'id': nid, 'loc': locs.get(nid, ''), 'name': name,
                           'heb': translate(raw, e_text), 'raw': raw})
            print(f'[{k}/{len(uas)}] {nid} — OK')
            time.sleep(1.0)
        except Exception as e:
            print(f'[{k}/{len(uas)}] {nid} — שגיאה: {e}')

    now = datetime.datetime.now(datetime.timezone.utc)
    now_iso = now.strftime('%Y-%m-%dT%H:%M:%SZ')
    seen = merge_first_seen(load_previous(), notams, now_iso)
    out = {'fetched_at': now.strftime('%d/%m/%Y %H:%M UTC'),
           'fetched_iso': now_iso,
           'count': len(notams), 'notams': notams, 'seen': seen}
    with open('notam-data.json', 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print(f'נשמר notam-data.json עם {len(notams)} נוטמים. העלו את הקובץ לאתר.')

    # קובץ נפרד עם כל הנוט"מים (לבדיקות בקשות טיסה). כשל כאן לא פוגע בעדכון המפה שלמעלה.
    try:
        import notam_all
        have = {n['id']: n['raw'] for n in notams}
        allx, failed = notam_all.collect(list(previews.keys()), locs,
                                         lambda nid: fetch_detail(fields0, num_map[nid]) if nid in num_map else None,
                                         notam_all.load_prev_raw('notam-all.json'), have)
        notam_all.write('notam-all.json', allx, failed, len(previews), now_iso, now.strftime('%d/%m/%Y %H:%M UTC'))
        print(f'נשמר notam-all.json: {len(allx)} מתוך {len(previews)} נוטמים' + (f', לא נמשכו: {failed}' if failed else ''))
    except Exception as e:
        print(f'אזהרה: notam-all.json לא עודכן — {e}')

if __name__ == '__main__':
    main()
