#!/usr/bin/env python3
# © 2026 הארגון הישראלי לרחפנים (ICD) — כל הזכויות שמורות · © 2026 Israel Drone Organization (ICD) — All rights reserved · LICENSE
"""Generate israel-airspace.json (the research dataset) from transcribed AIP text (strings copied verbatim from the PDFs).
Coordinates are parsed from the raw text by regex - never typed by hand.

Usage:  python3 -I scripts/airspace-source/extract-aip.py [OUT.json]
Default output: scripts/airspace-source/israel-airspace.json (next to this file). No network, Python standard library only,
deterministic (the same script always writes the same bytes). The dataset is then turned into members-k38p/data/airspace.json
by scripts/build-airspace.py. See scripts/airspace-source/README.md and SOURCES.md.

The AIP text below was transcribed by hand from the gov.il PDFs listed in SOURCES.md (fetched 2026-12-17); at a refresh the
transcribed text, the page numbers/dates (src(...)) and the `edition` / `fetched` values at the bottom are what changes."""
import json, re, math, sys, os

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "israel-airspace.json")

URL_EN = "https://www.gov.il/BlobFolder/generalpage/electronic-aip/en/Full%20AIP%2002-26.pdf"
URL_U226 = "https://www.gov.il/BlobFolder/generalpage/idcunim-2026/he/%D7%A7%D7%95%D7%91%D7%A5%20%D7%A2%D7%93%D7%9B%D7%95%D7%9F%20-%202-26.pdf"
URL_U126 = "https://www.gov.il/BlobFolder/generalpage/idcunim-2026/he/%D7%A7%D7%95%D7%91%D7%A5%20%D7%A2%D7%93%D7%9B%D7%95%D7%9F%20-%201-26.pdf"
URL_U225 = "https://www.gov.il/BlobFolder/generalpage/idcunim-2025/he/aip_%D7%A7%D7%95%D7%91%D7%A5%20%D7%A2%D7%93%D7%9B%D7%95%D7%9F%202-25.pdf"
URL_B09 = "https://www.gov.il/BlobFolder/guide/aip/he/%D7%91'-09.pdf"
URL_A01 = "https://www.gov.il/BlobFolder/guide/aip/he/%D7%90'-01.pdf"
URL_A13 = "https://www.gov.il/BlobFolder/guide/aip/he/aip_%D7%90'-13.pdf"
URL_A17 = "https://www.gov.il/BlobFolder/guide/aip/he/%D7%90'-17.pdf"

# ---- coordinate parsing -------------------------------------------------
RE_ICAO = re.compile(r"(\d{2})(\d{2})(\d{2})N\s*0?(\d{2})(\d{2})(\d{2})E")
RE_SYM = re.compile(r"(\d{2})\s?[°˚]\s?(\d{2})\s?['′’]\s?(\d{2}(?:\.\d+)?)\s?(?:\"|''|″|”)?\s?N\W{0,4}0?(\d{2,3})\s?[°˚]\s?(\d{2})\s?['′’]\s?(\d{2}(?:\.\d+)?)\s?(?:\"|''|″|”)?\s?E")
RE_PREFIX = re.compile(r"N(\d{2})\s?[°˚]\s?(\d{2})\s?['′’]\s?(\d{2})\s?(?:''|\"|″)\s*E0?(\d{2,3})\s?[°˚]\s?(\d{2})\s?['′’]\s?(\d{2})\s?(?:''|\"|″)")  # N30˚51'33'' E034˚26'36''
RE_NODEG = re.compile(r"(\d{2})(\d{2})'(\d{2})\"N\s*0?(\d{2})(\d{2})'(\d{2})\"E")  # 3247'07"N 03543'02"E (degree sign lost in PDF text layer)

def dd(d, m, s):
    return float(d) + float(m) / 60.0 + float(s) / 3600.0

def parse_coords(text):
    """Return list of (pos, lat, lon) in text order."""
    found = []
    for rx in (RE_ICAO, RE_SYM, RE_NODEG, RE_PREFIX):
        for m in rx.finditer(text):
            g = m.groups()
            lat = dd(*g[0:3]); lon = dd(*g[3:6])
            found.append((m.start(), round(lat, 6), round(lon, 6)))
    found.sort()
    # de-dup overlapping matches from different regexes
    out = []; last = -10
    for pos, la, lo in found:
        if pos - last < 8 and out and (out[-1][1], out[-1][2]) == (la, lo):
            continue
        out.append((pos, la, lo)); last = pos
    return [[la, lo] for _, la, lo in out]

def circle_m(lat, lon, r):
    return {"lat": lat, "lon": lon, "radius_m": r}

NM = 1852.0

items = []
def add(**kw):
    base = {"id": None, "type": None, "name": None, "class": None, "lower": None, "upper": None,
            "vertical_text": None, "polygon": None, "circle": None, "raw_text": None, "src": None}
    base.update(kw)
    items.append(base)

def src(url, page, doc_page=None, page_date=None, note=None):
    d = {"url": url, "page": page}
    if doc_page: d["doc_page_label"] = doc_page
    if page_date: d["page_date"] = page_date
    if note: d["note"] = note
    return d

# ========================================================================
# 1. English AIP - ENR 2.1 FIR / sectors
# ========================================================================
raw_fir = ("TEL-AVIV FIR  3306N 03506E - along the Israel/Lebanon and Syria cease-fire lines, and Israel/Jordan border to - "
           "2928N 03457E - 2928N 03454E - along the Israel/Egypt border to - 3118N 03413E - 3150N 03400E, continuing clockwise "
           "on a half-circle of 46 NM centered on BGN VOR to - 3243N 03432E - thence following a line drawn 27 NM parallel to the "
           "coastline to - 3306N 03435E - 3306N 03506E. UNL / GND. Class of airspace outside other regulated airspace: A, C and D")
add(id="LL-FIR-TLV", type="FIR", name="TEL-AVIV FIR", **{"class": "A, C, D (outside other regulated airspace)"},
    lower="GND", upper="UNL", vertical_text="GND - UNL", polygon=None, raw_text=raw_fir,
    geometry_status="not_extractable: boundary follows borders/cease-fire lines, a 46 NM arc and a coast-parallel line; only partial vertices in text (4-digit DDMM format)",
    src=src(URL_EN, 293, "ENR-2.1 - 1", "06 AUG 2026"))

raw_n = ("NORTHERN SECTOR  314200N 0353100E - 314600N 0350800E - 315500N 0345300E - 315600N 0344200E - 315600N 0342900E northward - "
         "along Tel-Aviv FIR boundary, along the Israel/Lebanon and Syria cease-fire lines, and Israel/Jordan border line. "
         "Sub-sectors: PLUTO control (IDFAF ACC, land, domestic IFR/CVFR, 118.400) ; TEL-AVIV control (over water, 121.400) ; Tel-Aviv East (IFR overflights Amman FIR / upper airspace)")
add(id="LL-ACC-N", type="ACC_SECTOR", name="Tel-Aviv FIR - Northern Sector (ACC)",
    **{"class": "A at/above 11000 FT AMSL; C below 11000 FT AMSL (ENR 1.4)"}, lower="GND", upper="UNL",
    vertical_text="class A >= 11000 FT AMSL, class C below (ENR 1.4-1)", polygon=None, raw_text=raw_n,
    geometry_status="partial: southern boundary line vertices only; rest follows FIR boundary",
    partial_points=[p for p in parse_coords("314200N 0353100E 314600N 0350800E 315500N 0345300E 315600N 0344200E 315600N 0342900E")],
    src=src(URL_EN, 293, "ENR-2.1 - 1; class from ENR-1.4 - 1 (pdf p257)", "06 AUG 2026"))

raw_s = ("SOUTHERN SECTOR  From that part of the Tel-Aviv FIR situated between the southern boundary of the northern sector, and the "
         "Tel-Aviv FIR boundary southward along the Israel/Jordan and Israel/Egypt borders. 'SOUTH CONTROL' 120.900 (civil); IDFAF HAGAV control (land, domestic IFR/CVFR) 128.350")
add(id="LL-ACC-S", type="ACC_SECTOR", name="Tel-Aviv FIR - Southern Sector (ACC)",
    **{"class": "A at/above 5000 FT AMSL; C below 5000 FT AMSL (ENR 1.4)"}, lower="GND", upper="UNL",
    vertical_text="class A >= 5000 FT AMSL, class C below (ENR 1.4-1)", polygon=None, raw_text=raw_s,
    geometry_status="not_extractable: defined only relative to the northern sector line and borders",
    src=src(URL_EN, 294, "ENR-2.1 - 2; class from ENR-1.4 - 1 (pdf p257)", "02 NOV 2023"))

# ========================================================================
# 2. English AIP - ENR 2.1 Ben-Gurion TMA sectors (polygons fully by coordinates)
# ========================================================================
tma = [
 ("western", "Western Sector", "32°19'17\"N 34°37'14\"E - 32°19'21\"N 34°45'32\"E - 31°56'07\"N 34°36'02\"E - 31°56'04\"N 34°28'58\"E .", 3000, 9000, "3 000 to 9 000 FT", 294, "02 NOV 2023", "ENR-2.1 - 2"),
 ("northern-sea-route", "Northern Sea Route Sector", "32°19'21\"N 34°45'32\"E - 32°17'34\"N 34°50'45\"E - 32°06'22\"N 34°46'26\"E - 32°06'41\"N 34°40'20\"E .", 2500, 8000, "2 500 to 8 000 FT", 294, "02 NOV 2023", "ENR-2.1 - 2"),
 ("southern-sea-route", "Southern Sea Route Sector", "32°06'41\"N 34°40'20\"E - 32°06'22\"N 34°46'26\"E - 31°56'07\"N 34°42'02\"E - 31°56'07\"N 34°36'02\"E .", 1200, 8000, "1 200 to 8 000 FT", 294, "02 NOV 2023", "ENR-2.1 - 2"),
 ("northern-beach", "Northern Beach Sector", "32°17'34\"N 34°50'45\"E - 32°15'53\"N 34°55'39\"E - 32°09'05\"N 34°53'44\"E - 32°06'18\"N 34°53'32\"E - 32°06'00\"N 34°50'51\"E - 32°06'22\"N 34°46'26\"E .", 2500, 8000, "2 500 to 8 000 FT", 294, "02 NOV 2023", "ENR-2.1 - 2"),
 ("southern-beach", "Southern Beach Sector", "32°06'22\"N 34°46'26\"E - 32°06'00\"N 34°50'51\"E - 32°06'18\"N 34°53'32\"E - 31°55'04\"N 34°52'59\"E - 31°56'07\"N 34°42'02\"E.", 2000, 8000, "2 000 to 8 000 FT", 294, "02 NOV 2023", "ENR-2.1 - 2"),
 ("northern-central", "Northern Central Sector", "32°15'53\"N 34°55'39\"E - 32°13'50\"N 35°00'15\"E - 32°04'58\"N 35°00'09\"E - 32°06'18\"N 34°53'32\"E - 32°09'05\"N 34°53'44\"E .", "GND", 9000, "GND to 9 000 FT", 295, "11 AUG 2022", "ENR-2.1 - 3"),
 ("southern-central", "Southern Central Sector", "32°06'18\"N 34°53'32\"E - 32°04'58\"N 35°00'09\"E - 31°55'15\"N 34°59'13\"E - 31°49'58\"N 35°01'48\"E - 31°55'04\"N 34°52'59\"E.", 2000, 9000, "2 000 to 9 000 FT", 295, "11 AUG 2022", "ENR-2.1 - 3"),
 ("central", "Central Sector", "32°13'50\"N 35°00'15\"E - 32°09'28\"N 35°10'03\"E - 31°45'44\"N 35°10'00\"E - 31°46'04\"N 35°07'59\"E - 31°49'58\"N 35°01'48\"E - 31°55'15\"N 34°59'13\"E - 32°04'58\"N 35°00'09\"E .", 6000, 9000, "6 000 to 9 000 FT", 295, "11 AUG 2022", "ENR-2.1 - 3"),
 ("eastern", "Eastern Sector", "32°09'28\"N 35°10'03\"E - 32°00'04\"N 35°31'59\"E - 31°42'04\"N 35°30'59\"E - 31°45'44\"N 35°10'00\"E .", 6000, 10000, "6 000 to 10 000 FT", 295, "11 AUG 2022", "ENR-2.1 - 3"),
]
for key, nm, raw, lo, up, vt, pg, pdate, plabel in tma:
    pts = parse_coords(raw)
    lo_n = 0 if lo == "GND" else lo
    if lo_n >= 4000:
        cls = "C"
    elif up > 4000:
        cls = "D below 4000 FT AMSL; C at and above 4000 FT AMSL"
    else:
        cls = "D"
    note = ("Class derived from ENR 1.4 (TMA/APP Ben-Gurion: class D below 4 000 FT AMSL, class C at and above 4 000 FT AMSL); "
            "ENR 2.1 sector table itself gives no class and no datum for the FT values (AIP convention is AMSL; chart ENR 6.1 labels show the same numbers).")
    add(id=f"LL-TMA-LLBG-{key}", type="TMA", name=f"Ben-Gurion TMA - {nm}", **{"class": cls},
        lower=lo, upper=up, vertical_text=vt, polygon=pts, raw_text=f"{nm}: {raw}",
        vertical_datum="not stated in ENR 2.1 (treated as AMSL; GND = ground)", note=note,
        ground_level_floor=(lo == "GND"),
        src=src(URL_EN, pg, plabel, pdate, "Ben-Gurion TMA/APP 120.500, TMA 119.500; call signs in ENR-2.1 - 2"))

# ========================================================================
# 3. English AIP - AD 2.17 CTRs (LLBG, LLHA, LLER)
# ========================================================================
raw_bg = ("Ben-Gurion CTR  320622N 344626E – 320600N 345051E – 320618N 345332E – 320453N 350008E – 315510N 345912E – "
          "314953N 350147E – 315459N 345257E – 315601N 344201E.  Vertical limits: SFC to 2 000 FT MSL.  Airspace classification: Ben-Gurion TMA (See ENR 2.1-1)")
add(id="LL-CTR-LLBG", type="CTR", name="Ben-Gurion CTR (LLBG)", **{"class": "D"}, lower="SFC", upper=2000,
    vertical_text="SFC to 2 000 FT MSL", polygon=parse_coords(raw_bg), raw_text=raw_bg, vertical_datum="MSL",
    ground_level_floor=True,
    note="Class D from ENR 1.4 (AD 2.17 row 3 only says 'Ben-Gurion TMA (See ENR 2.1-1)'). Polygon is closed back to the first point by convention (AD 2.17 does not repeat it).",
    src=src(URL_EN, 468, "AD-2-LLBG - 11 (AD 2.17)", "02 OCT 2025"))

raw_ha = ("Haifa CTR  324511N 350418E - 325025N 350740E - 325039N 350602E - 325515N 350550E - 325525N 350455E - 325640N 350454E - "
          "325644N 350421E - 324933N 345631E - 324740N 345631E - 324459N 350151E.  Vertical limits: SFC/MSL - 3 000 FT MSL (3 500 FT during weekends).  Classification D. Haifa Tower")
add(id="LL-CTR-LLHA", type="CTR", name="Haifa CTR (LLHA)", **{"class": "D"}, lower="SFC", upper=3000,
    vertical_text="SFC/MSL - 3 000 FT MSL (3 500 FT during weekends)", polygon=parse_coords(raw_ha), raw_text=raw_ha,
    vertical_datum="MSL", upper_weekend=3500, ground_level_floor=True,
    note=("Domestic (Hebrew) AIP Haifa p.6 (update file 2/26, 26 NOV 2026) describes the same boundary by named landmarks (Yagur junction ... University junction) "
          "with identical coordinates; midweek GND-3000 FT AMSL, weekend GND-3500 FT AMSL. Weekend/midweek definition: Domestic AIP A-11 sec.2 (midweek = Sun 05:00 to Fri 14:00; weekend = Fri 14:00 to Sun 05:00, plus holiday eves)."),
    src=src(URL_EN, 436, "AD-2-LLHA - 7 (AD 2.17)", "06 AUG 2026"))

raw_er = ("Eilat Ramon CTR  CTR North - 295855N 0350540E southward along the Israel/Jordan border to 295335N 0350503E - 295335N 0345819E - "
          "295835N 0345921E - 295835N 0350221E - 300032N 0350247E - to point of origin (295855N 0350540E).  "
          "CTR South - 295335N 0350503E southward along the Israel/Jordan border to 293233N 0345841E - 293109N 0345759E - 292800N 0345601E - "
          "292800N 0345400E - 292931N 0345415E northward along the Israel/Egypt border to 294212N 0345114E - 294335N 0345445E - 294559N 0345606E - "
          "295002N 0345736E - 295334N 0345819E to point of origin (295335N 0350503E).  Vertical limits: CTR North - SFC to 4 000 FT MSL; CTR South - SFC to 6 000 FT MSL. Classification: See ENR 1.4")
north_pts = parse_coords("295855N 0350540E 295335N 0350503E 295335N 0345819E 295835N 0345921E 295835N 0350221E 300032N 0350247E")
south_pts = parse_coords("295335N 0350503E 293233N 0345841E 293109N 0345759E 292800N 0345601E 292800N 0345400E 292931N 0345415E 294212N 0345114E 294335N 0345445E 294559N 0345606E 295002N 0345736E 295334N 0345819E")
add(id="LL-CTR-LLER-N", type="CTR", name="Eilat/Ilan and Asaf Ramon CTR North (LLER)", **{"class": "D"}, lower="SFC", upper=4000,
    vertical_text="CTR North - SFC to 4 000 FT MSL", polygon=None, raw_text=raw_er, vertical_datum="MSL", ground_level_floor=True,
    geometry_status="partial: one edge (point 0 -> point 1) follows the Israel/Jordan border, not given as coordinates; all other vertices are explicit",
    partial_points=north_pts, border_edges=[{"from_index": 0, "to_index": 1, "follows": "Israel/Jordan border"}],
    note="Class D per ENR 1.4 ('CTR Eilat/Ilan and Assaf Ramon'); AD 2.17 row 3 says 'See ENR 1.4'.",
    src=src(URL_EN, 581, "AD-2-LLER - 9 (AD 2.17)", "31 OCT 2024"))
add(id="LL-CTR-LLER-S", type="CTR", name="Eilat/Ilan and Asaf Ramon CTR South (LLER)", **{"class": "D"}, lower="SFC", upper=6000,
    vertical_text="CTR South - SFC to 6 000 FT MSL", polygon=None, raw_text=raw_er, vertical_datum="MSL", ground_level_floor=True,
    geometry_status="partial: edge 0->1 follows Israel/Jordan border and edge 5->6 (292931N 0345415E -> 294212N 0345114E) follows Israel/Egypt border; remaining vertices explicit",
    partial_points=south_pts,
    border_edges=[{"from_index": 0, "to_index": 1, "follows": "Israel/Jordan border"}, {"from_index": 5, "to_index": 6, "follows": "Israel/Egypt border"}],
    note="Class D per ENR 1.4.",
    src=src(URL_EN, 581, "AD-2-LLER - 9 (AD 2.17)", "31 OCT 2024"))
add(id="LL-CTA-LLER", type="CTA", name="Eilat/Ilan and Asaf Ramon CTA (LLER)", **{"class": "D"}, lower=None, upper=None,
    vertical_text="not given", polygon=None,
    raw_text="ENR 1.4 - Class D airspace comprises: CTA Eilat/Ilan and Assaf Ramon; CTR Ben-Gurion; CTR Eilat/Ilan and Assaf Ramon; CTR Haifa; TMA/APP Ben-Gurion below 4 000 FT AMSL",
    geometry_status="not_found: the CTA is only named in ENR 1.4 / on the ENR 6.1 chart; no lateral/vertical limits located in the text of the English AIP",
    src=src(URL_EN, 258, "ENR-1.4 - 2", "11 AUG 2022"))

# ========================================================================
# 4. Domestic (Hebrew) AIP - CTR / CTA / ATZ
# ========================================================================
arp_lib = parse_coords("32°58'51\"N 035°34'19\"E")[0]
raw_rp = ("אזור פיקוח שדה (CTR) - האזור המתוחם ברדיוס NM 5 מנקודת הציון המרכזית של השדה, מגובה פני הקרקע ועד גובה 6 000 רגל, ומוגבל לאורך היקף המעגל בקו חולתה - צומת בית המכס - צומת בית צידה, "
          "(לפי תוואי כביש 888, מערבית לכביש). האזור מתוחם בנ.צ. הבאים: 33°02'42.71\"N, 035°37'51.79\"E (ליד חולתה) 33°00'46.64\"N, 035°38'44.21\"E (ליד בית המכס) 32°54'52.85\"N, 035°37'55.38\"E (ליד בית צידה). "
          "ARP: 32°58'51\"N 035°34'19\"E. כל הגבהים מעל פני הים לפי QNH אלא אם צוין אחרת.")
add(id="LL-CTR-LLIB", type="CTR", name="Rosh Pina CTR (LLIB)", **{"class": "C"}, lower="GND", upper=6000,
    vertical_text="from ground level up to 6 000 FT (AMSL/QNH per chapter convention)", polygon=None,
    circle=circle_m(arp_lib[0], arp_lib[1], round(5 * NM)), raw_text=raw_rp, vertical_datum="AMSL (QNH) - chapter states all heights are AMSL unless stated otherwise",
    ground_level_floor=True,
    geometry_status="circle 5 NM around ARP, cut on the east side along the Hula - Customs junction - Beit Zeida line following Road 888 (west of the road); cut-line vertices below, road path between them not given",
    partial_points=parse_coords("33°02'42.71\"N, 035°37'51.79\"E 33°00'46.64\"N, 035°38'44.21\"E 32°54'52.85\"N, 035°37'55.38\"E"),
    note="Class C ('CTR/CTA Rosh-Pina') per English AIP ENR 1.4 (pdf p257). Note beyond the road 888: flight along Road 888 and east of it is under PLUTO control.",
    src=src(URL_U226, 139, "ראש פינה 4 (Rosh Pina p.4) sec.12", "26 NOV 2026 (update 2/26)", "Hebrew domestic AIP chapter D, aerodrome Rosh Pina"))

raw_rpa = ("אזור פיקוח (CTA) - האזור המתוחם בנ.צ. הבאים: 32°51'14.48\"N/035°34'55.44''E, 32°53'59.64\"N/035°35'47.16''E, 32°55'15.99\"N/035°30'04.66''E, 32°52'30.68\"N/035°29'13.07''E, ולאורך היקף מעגל ה-CTR, בחזרה לנקודה הראשונה, מגובה 2 500 רגל ועד גובה 6 000 רגל.")
add(id="LL-CTA-LLIB", type="CTA", name="Rosh Pina CTA (LLIB)", **{"class": "C"}, lower=2500, upper=6000,
    vertical_text="from 2 500 FT up to 6 000 FT (AMSL/QNH per chapter convention)", polygon=None, raw_text=raw_rpa,
    vertical_datum="AMSL (QNH)", ground_level_floor=False,
    geometry_status="partial: 4 listed vertices + 'along the perimeter of the CTR circle back to the first point' (arc not given as coordinates)",
    partial_points=parse_coords(raw_rpa),
    note="Class C per ENR 1.4. Floor 2 500 FT AMSL so not at ground level.",
    src=src(URL_U226, 139, "ראש פינה 4 (Rosh Pina p.4) sec.12ג", "26 NOV 2026 (update 2/26)"))

arp_hz = parse_coords("32°10'46\"N 034°50'04\"E")[0]
raw_hz = ("אזור פיקוח השדה (CTR) - ראה נספח ג'. האזור המתוחם ברדיוס 3 ק\"מ מנקודת הציון המרכזית (ARP) ובנוסף, הגזרה בין המשיק של הרדיוס ונקודת הדיווח \"בצרה\" "
          "(כפי שהיא מפורסמת במפת נתיבי התובלה הנמוכים) ובין המשיק הדרומי לנקודת הדיווח \"גני עם\" (כפי שהיא מפורסמת במפת נתיבי התובלה הנמוכים) ומשתרע מגובה פני הקרקע ועד גובה 2 000 רגל. "
          "ARP: 32°10'46\"N 034°50'04\"E. All altitudes in the chapter: AMSL per QNH unless stated otherwise.")
add(id="LL-CTR-LLHZ", type="CTR", name="Herzliya CTR (LLHZ)", **{"class": None}, lower="GND", upper=2000,
    vertical_text="from ground level up to 2 000 FT (AMSL/QNH per chapter convention)", polygon=None,
    circle=circle_m(arp_hz[0], arp_hz[1], 3000), raw_text=raw_hz, vertical_datum="AMSL (QNH)", ground_level_floor=True,
    geometry_status="partial: 3 km circle around ARP + an extension sector to reporting points 'Bsra' and 'Gane Am' that is defined only on the CVFR low-level routes chart / Annex C (image) - no coordinates in text",
    note=("Airspace class not stated for Herzliya in the Hebrew chapter and not listed in English AIP ENR 1.4 (which lists D: Ben-Gurion/Eilat-Ramon/Haifa, C: Rosh-Pina). "
          "Domestic AIP A-01 sec.4b mentions 'CTR, CTA of Herzliya and Ben-Gurion' but no Herzliya CTA definition was found in the extracted pages."),
    src=src(URL_U226, 99, "הרצליה 4 (Herzliya p.4) sec.12; ARP from update 1/26 p.113 (Herzliya p.1)", "26 NOV 2026 (update 2/26)"))

# ATZs of landing strips
def atz(id_, name, icao, arp_text, rad_m, upper, vt, raw, pg, label, url, pdate, arp_src, note=None, datum="AMSL (QNH)", extra=None):
    arp = parse_coords(arp_text)[0] if arp_text else None
    kw = dict(id=id_, type="ATZ", name=name, **{"class": None}, lower="GND", upper=upper, vertical_text=vt, polygon=None,
              circle=(circle_m(arp[0], arp[1], rad_m) if (arp and rad_m) else None), raw_text=raw, vertical_datum=datum,
              ground_level_floor=True, arp_source=arp_src, src=src(url, pg, label, pdate))
    if note: kw["note"] = note
    if extra: kw.update(extra)
    add(**kw)

atz("LL-ATZ-LLBO", "Habonim ATZ (LLBO)", "LLBO", "32˚39'15''N 034˚56'02''E", 3000, 11000,
    "radius 3 km from ARP, GND up to 11 000 FT (QNH), except the part east of Road 4 (parachute cylinder)",
    "אזור שדה (ATZ) א. אזור השדה של המנחת מתוחם ברדיוס 3 ק\"מ מנקודת הציון המרכזית, מגובה פני הקרקע ועד 11 000 רגל, למעט התחום שנמצא מזרחית לכביש 4. בתחום זה מוגדר גליל הצנחה. ... ג. תחום המנחת בו ניתן לבצע טיסה מקומית ... עד גובה 3 000 רגל. ד. קיימות הרחבות של תחום ה-ATZ (מצומצמת - לשימוש באמצע שבוע בלבד, ומורחבת לשימוש בסופ\"ש) ... ARP 32˚39'15''N 034˚56'02''E",
    167, "הבונים 3 (Habonim p.3) sec.12", URL_U126, "06 AUG 2026 (update 1/26)", "update 1/26 pdf p.165 (Habonim p.1)",
    note="ENR 6.1 chart label (Amendment 2/25) shows 'HABONIM ATZ 2500-6000' and 'MSL/GND-3000' - differs from the 11 000 FT in the current domestic AIP text; extended/restricted ATZ shapes exist (mid-week vs weekend) only on the CVFR chart (image). Treat the circle as the nominal ATZ only.",
    extra={"geometry_status": "circle (nominal); eastern part and mid-week/weekend extensions only on chart"})
atz("LL-ATZ-LLMZ", "Masada ATZ (LLMZ)", "LLMZ", "31˚19'45''N 035˚23'18''E", 3000, 300,
    "radius 3 km from ARP, GND up to 300 FT QNH",
    "אזור השדה של המנחת מתוחם ברדיוס 3 ק\"מ מנקודת הציון המרכזית (ARP) מגובה פני הקרקע ועד 300 רגל QNH. ARP 31˚19'45''N 035˚23'18''E (elevation -1233 FT)",
    174, "מצדה 2 (Masada p.2) sec.12", URL_U126, "06 AUG 2026 (update 1/26)", "update 1/26 pdf p.173 (Masada p.1)",
    note="Matches ENR 6.1 chart label 'LLMZ ATZ GND-300'. Aerodrome elevation is 1 233 FT below sea level: the '300 FT QNH' ceiling is therefore about 1 533 FT above ground.")
atz("LL-ATZ-LLEY", "Ein Yahav ATZ (LLEY)", "LLEY", "30˚37'18''N 035˚12'11''E", 3000, 1000,
    "radius 3 km from ARP, GND up to 1 000 FT QNH (stated as about 1 200 FT AGL)",
    "אזור השדה (ATZ) של המנחת מתוחם ברדיוס 3 ק\"מ מנקודת הציון המרכזית (ARP) מגובה פני הקרקע ועד 1000 רגל (QNH כ-1200 רגל מעפה\"ש). ARP 30˚37'18''N 035˚12'11''E",
    165, "עין יהב 2 (Ein Yahav p.2) sec.12", URL_U226, "15 MAY 2025 (page date; in update 2/26 file)", "update 2/26 pdf p.164 (Ein Yahav p.1)")
atz("LL-ATZ-LLFK", "Pik (Afik) ATZ (LLFK)", "LLFK", "3247'07\"N 03543'02\"E", 3000, 3000,
    "radius 3 km around airstrip centre, GND up to 3 000 FT QNH",
    "אזור השדה (ATZ) של המנחת מתוחם ברדיוס 3 ק\"מ סביב נ.צ. מרכז המנחת, מגובה פני הקרקע ועד גובה 3 000 רגל (QNH). ARP 3247'07\"N 03543'02\"E (degree signs missing in PDF text layer; read as 32°47'07\"N 035°43'02\"E)",
    186, "פיק 2 (Pik p.2) sec.12", URL_U126, "02 OCT 2025 (page date; in update 1/26 file)", "update 1/26 pdf p.185 (Pik p.1)",
    note="Matches ENR 6.1 chart label 'LLFK ATZ GND-3000'. ARP digits lack degree signs in the text layer; plausibility checked (Afik, Golan).")
atz("LL-ATZ-LLKS", "Kiryat Shmona ATZ (LLKS)", "LLKS", "3312'51\"N 03535'39\"E", 3000, 1200,
    "radius 3 km from ARP, GND up to 1 200 FT QNH",
    "אזור השדה (ATZ) של המנחת מתוחם ברדיוס 3 ק\"מ סביב נקודת הציון המרכזית (ARP), מגובה פני הקרקע ועד לגובה 1,200 רגל QNH. ARP 3312'51\"N 03535'39\"E (degree signs missing in PDF text layer; read as 33°12'51\"N 035°35'39\"E)",
    189, "קרית שמונה 3 (Kiryat Shmona p.3) sec.12", URL_U126, "06 AUG 2026 (update 1/26)", "update 1/26 pdf p.187 (Kiryat Shmona p.1)")
atz("LL-ATZ-LLKZ", "Ktziot ATZ (LLKZ)", "LLKZ", "N30˚51'33'' E034˚26'36''", round(2 * NM), 2000,
    "radius 2 NM from ARP, GND up to 2 000 FT (AMSL)",
    "אזור שדה (ATZ) א. אזור השדה של המנחת מתוחם ברדיוס 2 מייל ימי מנקודת הציון המרכזית, מגובה פני הקרקע ועד גובה 2000 מעפ\"י. ARP N30˚51'33'' E034˚26'36'' (the text layer of this page has corrupted digits; values read from the rendered page image)",
    156, "קציעות 2 (Ktziot p.2) sec.12", URL_U225, "02 OCT 2025 (update 2/25)", "update 2/25 pdf p.155 (Ktziot p.1); same ARP in update 4/21",
    note="UAS/defence-system use only per chapter. Matches ENR 6.1 chart label 'KTZIOT ATZ GND-2000'. Communications: 'Hagav Darom' (military frequencies, A-07).")
add(id="LL-ATZ-LLMG", type="ATZ", name="Megiddo ATZ (LLMG)", **{"class": None}, lower="GND", upper="1000 (N of runways) / 1200 (S of runways)",
    vertical_text="north of runways: radius 1.8 km up to 1 000 FT; south of runways: radius 3 km up to 1 200 FT",
    polygon=None, circle=None,
    raw_text="אזור השדה של המנחת מתוחם באופן הבא: מצפון למסלולים, רדיוס 1.8 ק\"מ מנצ\"מ השדה עד גובה 1 000 רגל; מדרום למסלולים, רדיוס 3 ק\"מ מנצ\"מ השדה עד גובה 1 200 רגל. מנחת מגידו מצוי בתחומי אזור הפיקוח של בסיס רמת דוד.",
    vertical_datum="AMSL (QNH) assumed from chapter convention - not restated in this paragraph", ground_level_floor=True,
    geometry_status="not_extractable: ARP / 'nitzmat' coordinates of Megiddo are on page 1 of the chapter, which is not in any downloadable file I found (only the amended pages 3-8 are)",
    note="Megiddo lies inside the Ramat David control area (military CTR GND-10 000 per ENR 6.1 chart).",
    src=src(URL_U226, 155, "מגידו 4 (Megiddo p.4) sec.12", "26 NOV 2026 (update 2/26)"))
add(id="LL-ATZ-LLRZ", type="ATZ", name="Rishon LeZion ATZ (landing strip / helipad)", **{"class": None}, lower="GND", upper=None,
    vertical_text="not stated in the extracted paragraph (see Annex D chart)", polygon=None, circle=None,
    raw_text="אזור השדה (ATZ) (ראה נספח ד') א. בימי חול: בצפון - שדרות משה דיין בראשון לציון, במערב - גבול שטח אש 24, בדרום - נחל שורק, במזרח - כביש איילון דרום (כביש 20). ... המנחת נמצא בתחום ה-CTR של בסיס פלמחים, ומתחת לנתיב התובלה הנמוך בין תל-יונה לבית-עובד שגובהו 800-1200 רגל.",
    ground_level_floor=True,
    geometry_status="not_extractable: bounded by roads/rivers (weekday zone) - boundaries given in words; weekend variant and vertical limits on Annex D (image)",
    note="Lies inside the Palmachim (military) CTR and under the CVFR low-level route Tel Yona - Beit Oved (800-1200 FT).",
    src=src(URL_U226, 169, "ראשון לציון 4 (Rishon LeZion p.4) sec.12", "26 NOV 2026 (update 2/26)"))

# ========================================================================
# 5. Military CTR / CTA / ATZ - chart labels only (ENR 6.1 chart in English AIP)
# ========================================================================
chart = [
 ("tel-nof-1", "CTR", "TEL-NOF CTR (label 1)", "GND - 11 000"),
 ("tel-nof-2", "CTR", "TEL-NOF CTR (label 2)", "GND - 12 000"),
 ("hazor", "CTR", "HAZOR CTR", "GND - 10 000"),
 ("nevatim-ctr", "CTR", "NEVATIM CTR", "GND - 10 000"),
 ("nevatim-cta", "CTA", "NEVATIM CTA", "GND - 4 000"),
 ("hazerim", "CTR", "HAZERIM CTR", "GND - 10 000"),
 ("kedem", "CTR", "KEDEM CTR", "GND - 2 000"),
 ("ramon", "CTR", "RAMON CTR (military, LLRM)", "GND - 10 000"),
 ("teyman", "ATZ", "TEYMAN ATZ", "GND - 1 500"),
 ("ovda-1", "CTR", "OVDA CTR (label 1)", "GND - 3 000"),
 ("ovda-2", "CTR", "OVDA CTR (label 2, rotated label W of Ovda)", "GND - 10 000"),
 ("ramat-david", "CTR", "RAMAT DAVID CTR", "GND - 10 000"),
 ("palmachim-1", "CTR", "PALMAHIM CTR (label 1)", "MSL/GND - 1 200"),
 ("palmachim-2", "CTR", "PALMAHIM CTR (label 2)", "MSL/GND - 4 000"),
]
for key, typ, nm, vt in chart:
    m = re.search(r"(\d[\d ]*)$", vt); up = int(m.group(1).replace(" ", ""))
    add(id=f"CHART-{key}", type=typ, name=nm, **{"class": None}, lower="GND", upper=up, vertical_text=vt, polygon=None,
        raw_text=f"ENR 6.1 en-route chart label: '{nm.split(' (')[0]} {vt}'", ground_level_floor=True,
        geometry_status="chart_only: boundary is drawn on the chart image; no coordinates in the AIP text",
        note="Military aerodrome control zone; chart page is Amendment 2/25 (02 OCT 25), older than AIRAC 002/2026. Domestic AIP B-03 (helicopter routes of the Air Force): commercial helicopters may not fly inside IAF-base CTRs except take-off/landing from a pre-coordinated operating surface; Domestic AIP B-09 sec.7c treats any CTR/ATZ as an airspace closure for UAS.",
        src=src(URL_EN, 381, "ENR 6-1 (chart)", "02 OCT 25"))

with open(OUT, "w", encoding="utf-8") as f:
    json.dump({
        "source": [URL_EN, URL_U226, URL_U126, URL_U225, URL_B09, URL_A01, URL_A13, URL_A17],
        "edition": ("English AIP Israel: AIRAC AMDT 002/2026, effective 26 Nov 2026 (full AIP book 628 pdf pages; individual pages carry older page dates, given per item). "
                    "Domestic (Hebrew) AIP: amendments 1/26 (eff. 06 Aug 2026) and 2/26 (eff. 26 Nov 2026) update files + chapters A-01, A-13, A-17, B-09 current as of 26 Nov 2026. "
                    "Chart ENR 6.1 labels: Amendment 2/25 (02 Oct 2025)."),
        "fetched": "2026-12-17",
        "items": items,
    }, f, ensure_ascii=False, indent=1)
print("items:", len(items))
from collections import Counter
print(Counter(i["type"] for i in items))
