#!/usr/bin/env python3
# © 2026 הארגון הישראלי לרחפנים (ICD) — כל הזכויות שמורות · © 2026 Israel Drone Organization (ICD) — All rights reserved · LICENSE
"""Build members-k38p/data/airspace.json (the file the requests page reads) from the committed research dataset.

    python3 -I scripts/build-airspace.py                 # writes members-k38p/data/airspace.json
    python3 -I scripts/build-airspace.py --check         # builds in memory, exits 1 if the committed file differs
    python3 -I scripts/build-airspace.py --out PATH      # write somewhere else (the test does this)
    python3 -I scripts/build-airspace.py --src PATH      # another research dataset (default: scripts/airspace-source/israel-airspace.json)

Python standard library only, no network, no clock, no randomness: the same dataset always gives the same bytes.
The script only reshapes the dataset (drops the FIR / ACC sectors, adds Hebrew display names and the notes); no coordinate
is changed, rounded or invented. The dataset itself comes from scripts/airspace-source/extract-aip.py (AIP text -> coordinates).

At an AIRAC refresh edit ONLY the block "EDITION-SPECIFIC" below (and the dataset); see scripts/airspace-source/README.md.
"""
import argparse
import json
import math
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DEFAULT_SRC = os.path.join(HERE, 'airspace-source', 'israel-airspace.json')
DEFAULT_OUT = os.path.join(ROOT, 'members-k38p', 'data', 'airspace.json')

# ======================================================================================================================
# EDITION-SPECIFIC: change these (and only these) when the AIP edition changes. Everything else is logic.
# ======================================================================================================================
AIRAC_LABEL = 'AIRAC 2/26'                     # shown to the user: "AIP ישראל, AIRAC 2/26 (26.11.2026)" (also pinned in tests/requests/airspace.test.mjs)
AIRAC_AMDT = '002/2026'                        # the English AIP amendment number, as printed in the AIP
AIRAC_EFFECTIVE = '26.11.2026'                 # effective date of that AIRAC cycle (dd.mm.yyyy)
DOMESTIC_UPDATES = '1/26 ו-2/26'               # the Hebrew (domestic) AIP update files used

# Hebrew display names — ONLY where the cached Hebrew AIP chapters / headers give the name
HE = {
    'LL-CTR-LLBG': 'נתב״ג',            # domestic AIP A-01: «שדות הרצליה ונתב"ג»
    'LL-CTR-LLHA': 'חיפה',             # A-07 / A-01
    'LL-CTR-LLER-N': 'אילת-רמון',      # A-07: «אילת-רמון»
    'LL-CTR-LLER-S': 'אילת-רמון',
    'LL-CTA-LLER': 'אילת-רמון',
    'LL-CTR-LLIB': 'ראש פינה',         # domestic AIP chapter «ראש פינה»
    'LL-CTA-LLIB': 'ראש פינה',
    'LL-CTR-LLHZ': 'הרצליה',           # chapter «הרצליה»
    'LL-ATZ-LLBO': 'הבונים',           # chapter header «הבונים - 1»
    'LL-ATZ-LLMZ': 'מצדה',
    'LL-ATZ-LLEY': 'עין יהב',
    'LL-ATZ-LLFK': 'פיק',
    'LL-ATZ-LLKS': 'קרית שמונה',
    'LL-ATZ-LLKZ': 'קציעות',
    'LL-ATZ-LLMG': 'מגידו',
    'LL-ATZ-LLRZ': 'ראשון לציון',
    # military bases that appear by name in A-07 / B-03 / B-08 (ambiguous words — Kedem, Teyman, Ramon — deliberately left out)
    'CHART-tel-nof-1': 'תל נוף', 'CHART-tel-nof-2': 'תל נוף',
    'CHART-hazor': 'חצור',
    'CHART-nevatim-ctr': 'נבטים', 'CHART-nevatim-cta': 'נבטים',
    'CHART-hazerim': 'חצרים',
    'CHART-ovda-1': 'עובדה', 'CHART-ovda-2': 'עובדה',
    'CHART-ramat-david': 'רמת דוד',
    'CHART-palmachim-1': 'פלמחים', 'CHART-palmachim-2': 'פלמחים',
}

# FIR / ACC sectors: no polygon, cannot be a low-altitude boundary (see notes[2] and standing_gaps[0])
DROP = {'LL-FIR-TLV', 'LL-ACC-N', 'LL-ACC-S'}

# Static Hebrew notes. {amdt} {effective} {domestic} {fetched} come from the constants / the dataset; {nogeo} {partial} {vdiff}
# are computed below from the items, so they can never disagree with the data.
NOTES_FIRST = (
    'מקור: AIP ישראל (gov.il) — ה-AIP האנגלי, AIRAC AMDT {amdt} בתוקף מ-{effective}, והפמ״ת הפנים-ארצי (עדכונים {domestic}). '
    'נשלף ב-{fetched}. לכל פריט מצוינים עמוד ותאריך העמוד (תאריכי העמודים ב-AIP משתנים מעמוד לעמוד).'
)
NOTES_STATIC_A = [   # notes[1..3]
    'הקואורדינטות נגזרו מטקסט ה-AIP בסקריפט, ולא עוגלו או הושלמו ידנית; חולצו מחדש בנפרד מטקסט ה-AIP (CTR נתב״ג וחיפה, 9 גזרות ה-TMA) ונבדקו מול הדפים המצולמים של ה-AIP (CTR נתב״ג, CTR חיפה, ARP של מנחתים).',
    'לא נכללו: ה-FIR וגזרות ה-ACC (צפון/דרום) — אין להן פוליגון ב-AIP. ENR 1.4 מסווג את כל ה-FIR כמחלקה C מתחת ל-11,000 רגל (צפון) / 5,000 רגל (דרום), אך מרחב היבשה מנוהל בבקרה צבאית (IDFAF ACC, ENR 2.1) ולפי פמ״ת ב-09 סעיף 4(ב) מרחב שהועבר לבקרה צבאית אינו מרחב מבוקר אזרחי; לכן אינו נספר כמרחב מבוקר. זו פרשנות שטרם אושרה מול רת״א.',
    'TMZ / RMZ / Mode-S Veil: אין ב-AIP ישראל (ENR 2.2 — NIL; חיפוש טקסטואלי בכל ה-AIP האנגלי). דרישת משדר (Transponder) היא ארצית ואינה אזור גיאוגרפי (פמ״ת א-13).',
]
NOTE_COUNTS = (   # notes[4]
    '{nogeo} פריטים נשמרו בלי גיאומטריה לרוחב (14 מרחבים צבאיים הקיימים רק כתרשים ב-ENR 6.1, CTA אילת-רמון ללא גבולות בטקסט, ATZ מגידו וראשון לציון); {partial} פריטים חלקיים. כללי הטיפול בהם נמצאים ב-ReqAirspace (קרבה לשדה תעופה כחלופה שמרנית).'
)
NOTE_HEIGHTS = (  # notes[5]
    'גבהים: ENR 2.1 אינו מציין AMSL/AGL לגזרות ה-TMA — הונח AMSL (מוסכמת ה-AIP). בפמ״ת: גבהים AMSL לפי QNH אלא אם צוין אחרת. רצפה או תקרה שאינה צוינה ← מטופלת כמתחילה מהקרקע (שמרני).'
)
NOTE_VDIFF = (    # notes[6]
    'קודקודים משותפים של ה-CTR (AD 2.17) וגזרות ה-TMA (ENR 2.1) של נתב״ג שונים זה מזה עד כ-{vdiff} מ׳ בנתוני ה-AIP עצמם (עד 6 שניות קשת בקו הרוחב); שני הערכים נשמרו כפי שפורסמו.'
)
NOTES_STATIC_B = [   # notes[7..9] and notes[10..12]
    'ATZ הבונים: העיגול הוא ה-ATZ הנומינלי; הרחבות אמצע שבוע/סוף שבוע קיימות רק בתרשים. תרשים ENR 6.1 (תיקון 2/25) מציג גבהים שונים (2,500–6,000) מהטקסט הפנים-ארצי (GND–11,000) — הטקסט הפנים-ארצי נבחר.',
    'CTR ראש פינה: נשמר העיגול המלא (5 NM) — הגבול המזרחי לפי כביש 888 אינו מוגדר בקואורדינטות, והעיגול גדול מהמרחב בפועל (שמרני). CTR הרצליה: עיגול 3 ק״מ בלבד; ההרחבה (לנקודות הדיווח בצרה וגני עם) קיימת בתרשים בלבד. CTA ראש פינה ואילת-רמון CTR צפון/דרום: רק הקודקודים המפורשים נשמרו (partial_points); קטעי גבול בינלאומי/קשת אינם בקואורדינטות, והמודול סוגר אותם בקו ישר (קירוב).',
    'ATZ מגידו (ללא ARP בקבצים שנמצאו) וראשון לציון (גבולות בכבישים ובנחלים): ללא גיאומטריה. מקור התרשימים הצבאיים: ENR 6.1 (תיקון 2/25, 02.10.2025) — ללא קואורדינטות בטקסט.',
    'רשימת ה-ATZ של מנחתים: נבנתה מעמודי העדכון שנמצאו (עדכונים 2/25, 1/26, 2/26); הפרקים המלאים של שדות התעופה הפנים-ארציים (D/E/F) לא נמצאו. באר שבע (LLBS) — רק ATZ תימן בתרשים; מגידו — אין ARP; ראשון לציון — אין גבולות בקואורדינטות. ייתכנו מנחתים נוספים שאינם ברשימה.',
    'סיווג המרחב (class) של גזרות ה-TMA הוא מ-ENR 1.4 (D מתחת ל-4,000 רגל, C מ-4,000 רגל) ולא מ-ENR 2.1; ההתייחסות האנכית AMSL הונחה לפי מוסכמת ה-AIP. נתוני ה-AIP אינם מכילים רצפות במסגרת AGL לגזרות אלה.',
    'כיסוי: הנתונים הם של AIP ישראל בלבד. מעטפת הכיסוי הגסה (ישראל, יהודה ושומרון ועזה + שולי ים של 14–25 ק״מ; 130 קודקודים) נמצאת במודול airspace.js (COVER), לא בקובץ זה; אזור (כולו) מחוץ לה אינו מקבל קביעה של ״לא מבוקר״. המעטפת כוללת במרווח את כל נתוני ישראל שבמאגר (פריטי AIP, מנחתי חקלאות, INPA, אזורי פמ״ת — כולל אזור הרחפנים LLD42 של ים המלח) מלבד אזור הים LLP25. רצועת הגבול: בגבול היבשה המעטפת חורגת אל מעבר לקו הגבול — נמדד מול Natural Earth 1:50m (שמדויק עצמו ל-1–3 ק״מ): ערבה/ירדן עד 3.7 ק״מ, עמק הירדן 3.0, לבנון 3.0, גולן וחרמון 2.4, מצרים 1.6, ים המלח 5.3 (NE משייך את כל האגם לירדן). נקודה זרה בתוך הרצועה (למשל טאבה) עשויה לקבל covered:true ו-modeS:false, ו-controlled:false כשאין פגיעה בפריט AIP ואין שדה תעופה בקרבה — אין להתייחס לרצועה כסמכותית.',
]
STANDING_GAPS = [
    'הסיווג הכללי של ה-FIR (ENR 1.4: מחלקה C מתחת ל-11,000 רגל בצפון ול-5,000 רגל בדרום) לא נספר כמרחב מבוקר: מרחב היבשה בבקרה צבאית (IDFAF ACC), ולפי פמ״ת ב-09 סעיף 4(ב) מרחב כזה אינו מרחב מבוקר אזרחי — פרשנות שטרם אושרה מול רת״א.',
    'רשימת ה-ATZ של מנחתי התעופה הכללית (פמ״ת פנים-ארצי) נבנתה מעמודי העדכון שנמצאו בלבד (פרקי המנחתים המלאים לא היו זמינים), ולכן ייתכן שחסרים מנחתים; למשל באר שבע (ATZ תימן — תרשים בלבד), מגידו (ללא ARP) וראשון לציון (ללא גבולות).',
    'מחלקת המרחב (C/D) והבסיס האנכי (AMSL) של גזרות ה-TMA הונחו לפי ENR 1.4 ומוסכמת ה-AIP — ENR 2.1 אינו מציין אותם.',
]
TMZ = {
    'status': 'none',
    'ref': 'AIP ישראל ENR 2.2 — NIL',
    'text': 'לפי AIP ישראל ENR 2.2 (Other regulated airspace) — NIL: אין מרחב TMZ, RMZ או Mode-S Veil בישראל (המונחים אינם מופיעים בכל ה-AIP האנגלי). חובת משדר (Transponder) היא ארצית ולא גיאוגרפית (פמ״ת א-13).',
}
# ======================================================================================================================
# end of EDITION-SPECIFIC
# ======================================================================================================================

KNOWN_TYPES = ('CTR', 'TMA', 'ATZ', 'CTA')      # the only types the page understands (js/airspace.js TYPES); order = output order
BBOX = (29.0, 33.6, 34.0, 36.2)                 # lat min/max, lon min/max — the same box js/airspace.js accepts as input
DATE_RE = re.compile(r'^(\d{4})-(\d{2})-(\d{2})$')


class BuildError(Exception):
    pass


def fmt_ft(n):
    return '{:,}'.format(n).replace(',', ' ')


def floor_of(it):
    lo = it.get('lower')
    if lo in ('GND', 'SFC'):
        return {'ft': 0, 'datum': 'GND', 'text': lo}
    if isinstance(lo, (int, float)):
        return {'ft': lo, 'datum': 'AMSL', 'text': fmt_ft(lo) + ' FT AMSL'}
    return {'ft': None, 'datum': 'GND', 'text': 'not stated in the AIP text — treated as starting at ground (conservative)'}


def ceiling_of(it):
    up = it.get('upper')
    if it['id'] == 'LL-CTR-LLHA':
        return {'ft': it['upper_weekend'], 'datum': 'AMSL', 'text': '3 000 FT MSL (3 500 FT during weekends); ft = the higher value'}
    if it['id'] == 'LL-ATZ-LLMG':
        return {'ft': 1200, 'datum': 'AMSL', 'text': 'N of runways 1 000 FT / S of runways 1 200 FT (QNH assumed); ft = the higher value'}
    if isinstance(up, (int, float)):
        return {'ft': up, 'datum': 'AMSL', 'text': fmt_ft(up) + ' FT AMSL'}
    return {'ft': None, 'datum': 'AMSL', 'text': 'not stated in the AIP text'}


def _is_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def check_point(p, where):
    if not (isinstance(p, (list, tuple)) and len(p) == 2 and _is_num(p[0]) and _is_num(p[1])):
        raise BuildError('%s: a coordinate must be [lat, lon] numbers, got %r' % (where, p))
    if not (BBOX[0] <= p[0] <= BBOX[1] and BBOX[2] <= p[1] <= BBOX[3]):
        raise BuildError('%s: coordinate %r is outside Israel (lat %s..%s, lon %s..%s) — a typo in the extraction?' % ((where, p) + BBOX))


def check_dataset(R):
    if not isinstance(R, dict) or not isinstance(R.get('items'), list) or not R['items']:
        raise BuildError('the dataset must be an object with a non-empty "items" list')
    for k in ('source', 'edition', 'fetched'):
        if k not in R:
            raise BuildError('the dataset has no "%s"' % k)
    if not isinstance(R['source'], list) or not R['source'] or not all(isinstance(u, str) and u.startswith('https://www.gov.il/') for u in R['source']):
        raise BuildError('"source" must be a list of https://www.gov.il/ URLs')
    m = DATE_RE.match(R['fetched']) if isinstance(R['fetched'], str) else None
    if not m or not (1 <= int(m.group(2)) <= 12 and 1 <= int(m.group(3)) <= 31):
        raise BuildError('"fetched" must be a real date written YYYY-MM-DD, got %r' % (R['fetched'],))
    seen = set()
    for it in R['items']:
        if not isinstance(it, dict) or not isinstance(it.get('id'), str) or not it['id']:
            raise BuildError('every item needs a text "id": %r' % (it,))
        if it['id'] in seen:
            raise BuildError('duplicate item id %s' % it['id'])
        seen.add(it['id'])
        if it['id'] in DROP:
            continue
        if it.get('type') not in KNOWN_TYPES:
            raise BuildError('%s: type %r is not one of %s' % (it['id'], it.get('type'), '/'.join(KNOWN_TYPES)))
        if not isinstance(it.get('name'), str) or not it['name']:
            raise BuildError('%s: no name' % it['id'])
        s = it.get('src')
        if not isinstance(s, dict) or not s.get('url') or not _is_num(s.get('page')) or not s.get('page_date'):
            raise BuildError('%s: "src" needs url, page and page_date (so every boundary can be traced to a page)' % it['id'])
        poly, circ, pp = it.get('polygon'), it.get('circle'), it.get('partial_points')
        if poly is not None:
            if not isinstance(poly, list) or len(poly) < 3:
                raise BuildError('%s: a polygon needs at least 3 points' % it['id'])
            for p in poly:
                check_point(p, it['id'] + ' polygon')
        if pp:
            for p in pp:
                check_point(p, it['id'] + ' partial_points')
        if circ is not None:
            if not (isinstance(circ, dict) and _is_num(circ.get('lat')) and _is_num(circ.get('lon')) and _is_num(circ.get('radius_m')) and circ['radius_m'] > 0):
                raise BuildError('%s: a circle needs lat, lon and a positive radius_m' % it['id'])
            check_point([circ['lat'], circ['lon']], it['id'] + ' circle')
    for hid in HE:
        if hid not in seen:
            raise BuildError('HE (Hebrew names) mentions %s, which is not in the dataset — remove it from the EDITION-SPECIFIC block' % hid)


def build(R):
    check_dataset(R)
    items = []
    for it in R['items']:
        if it['id'] in DROP:
            continue
        poly = it.get('polygon')
        circ = it.get('circle')
        pp = it.get('partial_points')
        gs = it.get('geometry_status')
        partial = bool(gs and gs.startswith(('partial', 'circle (nominal)', 'circle 5 NM')))
        if it['id'] == 'LL-CTR-LLHZ':
            partial = True
        out = {'id': it['id'], 'type': it['type'], 'name': it['name']}
        if it['id'] in HE:
            out['he'] = HE[it['id']]
        out['class'] = it.get('class')
        out['floor'] = floor_of(it)
        out['ceiling'] = ceiling_of(it)
        out['polygon'] = poly if poly else None
        out['circle'] = {'lat': circ['lat'], 'lon': circ['lon'], 'r_m': circ['radius_m']} if circ else None
        out['partial'] = partial
        if gs:
            out['geometry_status'] = gs
        elif poly:
            out['geometry_status'] = 'complete_polygon: every vertex explicit in the AIP text'
        elif circ:
            out['geometry_status'] = 'complete_circle: ARP and radius explicit in the AIP text'
        else:
            raise BuildError('no geometry_status and no geometry for ' + it['id'])
        if pp and not poly:
            out['partial_points'] = pp
            if it.get('border_edges'):
                out['border_edges'] = it['border_edges']
        s = it['src']
        out['src'] = {'url': s['url'], 'page': s['page'], 'page_date': s['page_date']}
        if s.get('doc_page_label'):
            out['src']['label'] = s['doc_page_label']
        if it.get('note'):
            out['note'] = it['note']
        items.append(out)

    # order: civil CTR, TMA, ATZ, CTA, then chart-only military items (stable: by type, then original order)
    rank = {t: i for i, t in enumerate(KNOWN_TYPES)}
    items = sorted(items, key=lambda o: (1 if o['id'].startswith('CHART') else 0, rank[o['type']]))

    by = {o['id']: o for o in items}
    if 'LL-CTR-LLBG' not in by or not by['LL-CTR-LLBG']['polygon'] or not any(o['type'] == 'TMA' for o in items):
        raise BuildError('the Ben-Gurion CTR polygon and the TMA sectors are required (the vertex-difference note is computed from them)')
    # max published disagreement between BG CTR vertices (AD 2.17) and TMA sector vertices (ENR 2.1)
    ctr = by['LL-CTR-LLBG']['polygon']
    tv = [p for o in items if o['type'] == 'TMA' for p in o['polygon']]

    def dm(a, b):
        return math.hypot((a[0] - b[0]) * 110900, (a[1] - b[1]) * 94400)
    vdiff = max(min(dm(c, t) for t in tv) for c in ctr)

    nogeo = [o for o in items if not o['polygon'] and not o['circle'] and 'partial_points' not in o]
    y, mo, d = R['fetched'].split('-')
    notes = [NOTES_FIRST.format(amdt=AIRAC_AMDT, effective=AIRAC_EFFECTIVE, domestic=DOMESTIC_UPDATES, fetched='%s.%s.%s' % (d, mo, y))]
    notes += NOTES_STATIC_A
    notes.append(NOTE_COUNTS.format(nogeo=len(nogeo), partial=sum(1 for o in items if o['partial'])))
    notes.append(NOTE_HEIGHTS)
    notes.append(NOTE_VDIFF.format(vdiff=int(round(vdiff, -1))))
    notes += NOTES_STATIC_B

    return {
        'schema': 1,
        'edition': 'AIP ישראל, %s (%s)' % (AIRAC_LABEL, AIRAC_EFFECTIVE),
        'edition_detail': R['edition'],
        'fetched': R['fetched'],
        'sources': R['source'],
        'notes': notes,
        'standing_gaps': STANDING_GAPS,
        'tmz': TMZ,
        'items': items,
    }


def dump(o):
    return json.dumps(o, ensure_ascii=False, separators=(',', ':'))


def render(out):
    """The exact bytes layout of members-k38p/data/airspace.json: one top-level key per line, one item per line."""
    parts = ['{\n']
    for k in (k for k in out if k != 'items'):
        parts.append('"%s":%s,\n' % (k, dump(out[k])))
    parts.append('"items":[\n')
    parts.append(',\n'.join(dump(o) for o in out['items']))
    parts.append('\n]\n}\n')
    return ''.join(parts)


def summary(out):
    counts = {}
    for o in out['items']:
        counts[o['type']] = counts.get(o['type'], 0) + 1
    return 'items %d %s | %s | fetched %s' % (len(out['items']), json.dumps(counts, sort_keys=True), out['edition'], out['fetched'])


def main(argv):
    ap = argparse.ArgumentParser(description='Build members-k38p/data/airspace.json from the research dataset (no network, standard library only).')
    ap.add_argument('--src', default=DEFAULT_SRC, help='research dataset (default: scripts/airspace-source/israel-airspace.json)')
    ap.add_argument('--out', default=DEFAULT_OUT, help='output file (default: members-k38p/data/airspace.json)')
    ap.add_argument('--check', action='store_true', help='do not write; exit 1 if --out differs from what the dataset builds')
    a = ap.parse_args(argv)
    try:
        with open(a.src, encoding='utf-8') as f:
            R = json.load(f)
        out = build(R)
    except (OSError, ValueError, KeyError, BuildError) as e:
        sys.stderr.write('build-airspace: ERROR: %s\n' % (e,))
        return 2
    text = render(out)
    data = text.encode('utf-8')
    if a.check:
        try:
            with open(a.out, 'rb') as f:
                cur = f.read()
        except OSError as e:
            sys.stderr.write('build-airspace: ERROR: cannot read %s: %s\n' % (a.out, e))
            return 2
        if cur.replace(b'\r\n', b'\n') != data:
            sys.stderr.write('build-airspace: %s DIFFERS from what %s builds — run python3 -I scripts/build-airspace.py and commit the result\n' % (a.out, a.src))
            return 1
        print('build-airspace: OK, %s is identical to the build (%s)' % (a.out, summary(out)))
        return 0
    with open(a.out, 'wb') as f:
        f.write(data)
    print('build-airspace: wrote %s (%d bytes; %s)' % (a.out, len(data), summary(out)))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
