# Airspace data — sources, editions and extraction method

Maintainer-facing reference for `members-k38p/data/airspace.json` (the controlled-airspace boundaries the requests page checks a flight area against).
The owner's refresh procedure (Hebrew) is in [`README.md`](README.md) next to this file. Nothing here is fetched at build time: every build reads only
the files in this folder, so the result is the same on every machine.

## Pipeline (what produces what)

```
gov.il PDFs (listed below)                         <- read by a person, text copied verbatim
      |  transcribed AIP text + page numbers
      v
scripts/airspace-source/extract-aip.py             <- coordinates are PARSED from the text by regular expressions, never typed by hand
      |  python3 -I scripts/airspace-source/extract-aip.py
      v
scripts/airspace-source/israel-airspace.json       <- the research dataset, 42 items, the single source of truth (committed)
      |  python3 -I scripts/build-airspace.py
      v
members-k38p/data/airspace.json                    <- 39 items (FIR and the two ACC sectors are dropped), Hebrew names and notes added
```

`tests/requests/airspace-build.test.mjs` re-runs both steps in CI and fails if either committed file differs from what the script produces,
so neither file can be edited by hand without the change being visible and reviewed.

## Edition used (fetched 2026-12-17, all from `www.gov.il` only)

| # | Document | Edition | URL (exactly as stored in the data file) |
|---|---|---|---|
| 1 | English AIP Israel, full book (628 PDF pages) | AIRAC AMDT 002/2026, effective 26 Nov 2026 (individual pages keep older page dates, given per item) | https://www.gov.il/BlobFolder/generalpage/electronic-aip/en/Full%20AIP%2002-26.pdf |
| 2 | Domestic (Hebrew) AIP, update file 2/26 — only the changed pages of the aerodrome / landing-strip chapters | 2/26, effective 26 Nov 2026 | https://www.gov.il/BlobFolder/generalpage/idcunim-2026/he/%D7%A7%D7%95%D7%91%D7%A5%20%D7%A2%D7%93%D7%9B%D7%95%D7%9F%20-%202-26.pdf |
| 3 | Domestic (Hebrew) AIP, update file 1/26 | 1/26, effective 06 Aug 2026 | https://www.gov.il/BlobFolder/generalpage/idcunim-2026/he/%D7%A7%D7%95%D7%91%D7%A5%20%D7%A2%D7%93%D7%9B%D7%95%D7%9F%20-%201-26.pdf |
| 4 | Domestic (Hebrew) AIP, update file 2/25 (fallback for pages not re-issued later) | 2/25, effective 02 Oct 2025 | https://www.gov.il/BlobFolder/generalpage/idcunim-2025/he/aip_%D7%A7%D7%95%D7%91%D7%A5%20%D7%A2%D7%93%D7%9B%D7%95%D7%9F%202-25.pdf |
| 5 | Domestic AIP chapter B-09 — unmanned aircraft (UAS) flights | 1/26 (06 Aug 2026), annex B 2/26 | https://www.gov.il/BlobFolder/guide/aip/he/%D7%91'-09.pdf |
| 6 | Domestic AIP chapter A-01 — air traffic services | 2/25 – 1/26 | https://www.gov.il/BlobFolder/guide/aip/he/%D7%90'-01.pdf |
| 7 | Domestic AIP chapter A-13 — transponder | 1/25 | https://www.gov.il/BlobFolder/guide/aip/he/aip_%D7%90'-13.pdf |
| 8 | Domestic AIP chapter A-17 — prohibited / restricted / danger areas | 2/26 | https://www.gov.il/BlobFolder/guide/aip/he/%D7%90'-17.pdf |

Also read in full (text only, no boundary taken from them): domestic A-02 (CVFR), A-07 (ATC), A-11 (flight plans / airspace closures, 1/26), B-03, B-04, B-05, B-07, B-08.
The English AIP is the only source of the Ben-Gurion TMA sectors (ENR 2.1), the CTR polygons of Ben-Gurion, Haifa and Eilat/Ramon (AD 2.17), the airspace
classes (ENR 1.4), the NIL entry for TMZ/RMZ (ENR 2.2) and the military chart labels (ENR 6.1). The domestic update files are the only source of the
landing-strip ATZ circles and of the Rosh Pina and Herzliya zones.

The label that users see is `AIP ישראל, AIRAC 2/26 (26.11.2026)`. It is built in `scripts/build-airspace.py` from `AIRAC_LABEL` and `AIRAC_EFFECTIVE`
(and is pinned in `tests/requests/airspace.test.mjs`). AIRAC cycles are 28 days long; Israel publishes its AIP amendments only a few times a year,
so the edition changes less often than the cycle.

## What is in the data (39 items)

| Type | Count | Boundary in the data |
|---|---|---|
| CTR (civil) | 6 | Ben-Gurion and Haifa: full polygons. Eilat/Ramon North and South: explicit vertices only (the edges that follow the border are closed with a straight line). Rosh Pina: 5 NM circle (the real zone is cut by Road 888; the circle is larger, i.e. conservative). Herzliya: 3 km circle only (the extension sector exists only on the CVFR chart). |
| CTR (military, chart labels) | 12 | **No boundary** — chart image only (ENR 6.1, page date 02 OCT 25): Tel-Nof ×2, Hazor, Nevatim, Hazerim, Kedem, Ramon, Ovda ×2, Ramat David, Palmachim ×2. Handled by the module as "exists, cannot be placed" (proximity rule to the aerodrome). |
| TMA — Ben-Gurion, 9 sectors | 9 | Full polygons. One sector (Northern Central) reaches the ground. |
| ATZ (landing strips) | 9 | Circles around the ARP for Habonim, Masada, Ein Yahav, Pik, Kiryat Shmona, Ktziot; **no geometry** for Megiddo (no ARP found) and Rishon LeZion (bounded by roads and rivers); Teyman is a military chart label (no boundary). |
| CTA | 3 | Eilat/Ramon: named only. Rosh Pina: 4 vertices plus an arc. Nevatim: military chart label (no boundary). |

Per item (page numbers are PDF pages of the file in the row; `page date` is the date printed on that AIP page):

| Item id | Document # | PDF page | Page date | Page label |
|---|---|---|---|---|
| LL-CTR-LLBG | 1 | 468 | 02 OCT 2025 | AD-2-LLBG - 11 (AD 2.17) |
| LL-CTR-LLHA | 1 | 436 | 06 AUG 2026 | AD-2-LLHA - 7 (AD 2.17) |
| LL-CTR-LLER-N, LL-CTR-LLER-S | 1 | 581 | 31 OCT 2024 | AD-2-LLER - 9 (AD 2.17) |
| LL-CTR-LLIB, LL-CTA-LLIB | 2 | 139 | 26 NOV 2026 (update 2/26) | Rosh Pina p.4, section 12 |
| LL-CTR-LLHZ | 2 | 99 | 26 NOV 2026 (update 2/26) | Herzliya p.4, section 12; ARP from update 1/26 p.113 (Herzliya p.1) |
| LL-TMA-LLBG-western, -northern-sea-route, -southern-sea-route, -northern-beach, -southern-beach | 1 | 294 | 02 NOV 2023 | ENR-2.1 - 2 |
| LL-TMA-LLBG-northern-central, -southern-central, -central, -eastern | 1 | 295 | 11 AUG 2022 | ENR-2.1 - 3 |
| LL-ATZ-LLBO (Habonim) | 3 | 167 | 06 AUG 2026 (update 1/26) | Habonim p.3, section 12 |
| LL-ATZ-LLMZ (Masada) | 3 | 174 | 06 AUG 2026 (update 1/26) | Masada p.2, section 12 |
| LL-ATZ-LLEY (Ein Yahav) | 2 | 165 | 15 MAY 2025 (page date; in the 2/26 file) | Ein Yahav p.2, section 12 |
| LL-ATZ-LLFK (Pik) | 3 | 186 | 02 OCT 2025 (page date; in the 1/26 file) | Pik p.2, section 12 |
| LL-ATZ-LLKS (Kiryat Shmona) | 3 | 189 | 06 AUG 2026 (update 1/26) | Kiryat Shmona p.3, section 12 |
| LL-ATZ-LLKZ (Ktziot) | 4 | 156 | 02 OCT 2025 (update 2/25) | Ktziot p.2, section 12 |
| LL-ATZ-LLMG (Megiddo) | 2 | 155 | 26 NOV 2026 (update 2/26) | Megiddo p.4, section 12 |
| LL-ATZ-LLRZ (Rishon LeZion) | 2 | 169 | 26 NOV 2026 (update 2/26) | Rishon LeZion p.4, section 12 |
| LL-CTA-LLER | 1 | 258 | 11 AUG 2022 | ENR-1.4 - 2 |
| CHART-tel-nof-1, -tel-nof-2, -hazor, -nevatim-ctr, -nevatim-cta, -hazerim, -kedem, -ramon, -teyman, -ovda-1, -ovda-2, -ramat-david, -palmachim-1, -palmachim-2 | 1 | 381 | 02 OCT 25 | ENR 6-1 (chart) |

(The exact page, page date, label and a free-text note are stored on every item in the data file under `src` and `note`.)

Not in the data on purpose: the Tel-Aviv FIR and the two ACC sectors (no polygon in the AIP; land airspace is under military control per domestic B-09 §4(b),
an interpretation that has not been confirmed with the Civil Aviation Authority); prohibited / restricted / danger areas (A-17 annex B / ENR 5.1) and the
published UAS flight areas (B-09 annexes) — those are handled elsewhere in the page (`data/zones.json`).

## Extraction method

1. The AIP text of each boundary was copied verbatim from the PDF text layer into `extract-aip.py` (`raw_text` of each item), together with the
   page number and the page date printed on the page. Altitudes are taken from the same text (domestic AIP altitudes are AMSL per QNH unless stated otherwise).
2. Coordinates are **parsed from that text by regular expressions in the script** — four notations occur: `DDMMSSN DDDMMSSE`, `DD°MM'SS"N DDD°MM'SS"E`,
   `N DD°MM'SS'' E DDD°MM'SS''` and `DDMM'SS"N DDDMM'SS"E` (degree sign lost in the PDF text layer). No coordinate is typed, rounded off a chart or interpolated.
3. A polygon is stored only when **every** vertex is given as a coordinate; a circle only when the ARP and the radius are both stated. Everything else is kept
   as `partial_points` / `border_edges` / `geometry_status` and the page treats it as incomplete (never as "not controlled").
4. Verification done on this edition: the Ben-Gurion and Haifa CTR and the nine TMA sectors were re-extracted separately from the AIP text; the Ben-Gurion CTR,
   the Haifa CTR and the landing-strip ARPs were compared with the rendered PDF pages; the Ben-Gurion and Haifa ARPs fall inside their CTRs, the Herzliya ARP falls
   under the TMA Northern Beach sector (floor 2 500 FT, above the Herzliya CTR top of 2 000 FT) and the TMA polygons are not self-intersecting. The AIP itself
   publishes slightly different vertices for the Ben-Gurion CTR (AD 2.17) and the TMA sectors (ENR 2.1) (about 190 m apart); both are kept as published.
5. Text-layer problems found: the Pik and Kiryat Shmona ARPs lack degree signs (read as DDMM'SS"); the Ktziot page has corrupted digits in the text layer —
   the values were read from the rendered page and cross-checked against the 4/21 edition of the ARP.
6. `build-airspace.py` does not change geometry. It drops the FIR / ACC items, adds the Hebrew display names (`HE`), the Hebrew notes and standing gaps,
   orders the items (civil CTR, TMA, ATZ, CTA, then chart-only military items) and refuses to build when a coordinate is outside Israel, an id is duplicated, a
   type is unknown, a boundary has no source page, or the `fetched` date is not a real date.

## Interpretations recorded in the data (so a reviewer can find them)

* TMA vertical reference: ENR 2.1 gives "3 000 to 9 000 FT" without AMSL/AGL and without a class; AMSL was assumed (AIP convention) and the class taken from ENR 1.4
  (D below 4 000 FT AMSL, C from 4 000 FT). For sectors whose floor is the ground this changes nothing.
* Whether the B-09 §7(e) exemption (VLOS up to 100 m, no airspace closure) applies inside a TMA that reaches the ground (Ben-Gurion Northern Central) is not settled by the text.
* ENR 6.1 chart labels disagree with the domestic text in places (Habonim: chart "2 500–6 000", domestic AIP "GND–11 000 FT"); the domestic text is used. Tel-Nof, Ovda and
  Palmachim each have two chart labels with different tops; which part of the zone each refers to cannot be told from the text, so both are kept.
* Herzliya: A-01 §4(b) mentions "CTR, CTA of Herzliya and Ben-Gurion", but only the CTR was found; its class is not stated.
* TMZ / RMZ / Mode-S Veil: none exists (English AIP ENR 2.2 "Other regulated airspace" = NIL; the terms do not occur anywhere in the English AIP). The transponder
  requirement is nationwide (domestic A-13), not a geographic zone.

## Not produced by this builder

* The coverage envelope (`COVER`, 130 vertices) lives in `members-k38p/requests/js/airspace.js`, not in the data file. It is built from Natural Earth 1:50m (public domain)
  plus design margins and the in-repo Israeli data points; its derivation scripts were kept outside the repository. A new AIP edition does not change it unless a new
  item lies outside it (the tests in `tests/requests/airspace.test.mjs` check that every in-repo Israeli data point is inside, with clearance).
* The advisory rules (altitude and line-of-sight reminders) come from the regulations and domestic AIP B-09 / A-11, not from this dataset (`js/advisory.js`).

## Official sources that could not be read in the session that built this

The gov.il HTML index pages (`/he/pages/aip`, `/en/pages/electronic-aip`) were not readable there, so the file list was not checked against the official index (file URLs were found
by search and by probing `/BlobFolder/`). The HTML eAIP (`e-aip.azurefd.net`) is the other official source and was not reachable. At a refresh, check the official index for a newer file
before downloading.
