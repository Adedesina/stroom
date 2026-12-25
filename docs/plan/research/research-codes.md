# Stroom research: typed spaces and vertical elements (2026-12-18)

## Status key (read this first)
- **VERIFIED-ADOPTION**: I fetched and read the page myself. It is a state adoption of the ICC text, not codes.iccsafe.org.
- **SNIPPET**: seen only in a web-search summary of the URL given. I did not read the primary document. Treat as "recalled, to verify" in `src/rules.js` until opened.
- **RECALLED**: from memory, no source read. Enter as "recalled, to verify".

Access problems: codes.iccsafe.org returned 403. up.codes returned 404. The ICC Means-of-Egress PDF, the USA Pickleball PDF and the NFHS PDF either returned 403 or arrived as unreadable binary, and no pdftotext is installed. No value below was read from the ICC/IBC viewer. Section numbers shift between IBC 2018, 2021 and 2024, so confirm each against the edition Stroom targets.

## 1. Occupancy classification (IBC Ch. 3) and load factors (Table 1004.5)

| Use | Group | Section | Status |
|---|---|---|---|
| Hotel, transient (<=30 days) | R-1 | 310.4 | RECALLED |
| Gym without spectator seating, indoor pool or tennis court without spectators, community hall, library, museum, lobby/waiting area of a transport terminal | A-3 | 303.4 | RECALLED |
| Arena, skating rink, indoor pool or court with spectator seating | A-4 | 303.5 | RECALLED |
| Outdoor stadium, bleachers, amusement park structures, pools outdoors | A-5 | 303.6 | RECALLED |
| Offices, outpatient clinics, training/skill studios | B | 304.1 | RECALLED |
| Storage | S-1 (moderate), S-2 (low) | 311 | RECALLED |

Hotel lobbies and gyms inside a hotel are usually accessory to R-1 or treated as separate occupancies under 508. That is a judgment call for the engine, not a code lookup.

Table 1004.5 (section 1004.5), from the Washington State adoption of the IFC chapter 10 table, which mirrors the IBC table: VERIFIED-ADOPTION, https://lawfilesext.leg.wa.gov/Law/WACArchive/2024/htm/WAC%20%2051%20-%2054A%20CHAPTER/WAC%20%2051%20-%2054A-1004.htm . Washington may amend values, so compare with the ICC text.

| Function of space | ft² per occupant |
|---|---|
| Exercise rooms | 50 gross |
| Locker rooms | 50 gross |
| Assembly, unconcentrated (tables and chairs) | 15 net |
| Assembly, concentrated (chairs only, not fixed) | 7 net |
| Assembly, standing space | 5 net |
| Assembly, exhibit gallery and museum | 30 net |
| Assembly, billiard/game tables | 50 gross |
| Assembly with fixed seats | see 1004.6 |
| Bowling centers | 7 net |
| Skating rinks and swimming pools, rink or pool | 50 gross |
| Skating rinks and swimming pools, decks | 15 gross |
| Stages and platforms | 15 net |
| Business areas | 150 gross |
| Residential (hotel rooms use this) | 200 gross |
| Dormitories | 50 gross |
| Courtrooms (non-fixed seating) | 40 net |
| Mercantile | 60 gross |
| Accessory storage, mechanical rooms | 300 gross |
| Warehouses | 500 gross |
| Kitchens, commercial | 200 gross |
| Library reading rooms / stacks | 50 net / 100 gross |
| Airport waiting areas / concourse | 15 / 100 gross |

Gaps: there is no row for a sports court (basketball, tennis). 1004.5 says to use the nearest listed function. A court with no spectators is most likely "exercise rooms" (50 gross) or concentrated assembly (7 net). Stroom should flag this as "AHJ decides". Hotel lobby and corridor loads are not listed, so use the nearest function. Section 1004.5.1 lets the AHJ raise a load, and a raised load is capped at 1 per 7 ft² (stated in the Washington text).

## 2. Atriums, vertical openings, shafts, elevators

| Item | Value | Section | Status |
|---|---|---|---|
| Atrium definition | "An opening connecting two or more stories other than enclosed stairway, elevator hoistway, escalator opening or utility shaft", covered at the top | 202 / 404.1.1 | RECALLED |
| Sprinklers | automatic sprinkler system throughout the building | 404.3 | RECALLED |
| Fire alarm | required | 404.4 | RECALLED |
| Smoke control | engineered system | 404.5 | RECALLED |
| Enclosure | 1-hr fire barriers and horizontal assemblies, with glass-wall exceptions | 404.6 | RECALLED |
| Standby power | for smoke control and elevators | 404.7 | RECALLED |
| Interior finish | Class B walls/ceilings in atrium | 404.8 | RECALLED |
| Travel distance | measured per 1017, including path across the atrium floor | 404.9 | RECALLED |
| Vertical openings | protect with shaft enclosure unless exceptions | 712.1 | RECALLED |
| Shaft enclosure rating | 1 hr if connecting fewer than 4 stories, 2 hr if connecting 4 or more | 713.4 | RECALLED |
| Elevator hoistway | enclosed per 713 and 3002.1; hoistway venting | 3002 | RECALLED |
| Elevator lobbies | 3006 (rated lobby where required, e.g. high-rise) | 3006 | RECALLED |
| Accessible route to all levels (elevator) | exceptions for buildings under 3 stories or under 3,000 ft² per story (not malls, health care, transport terminals) | IBC 1104.4; ADA 206.2.3 | RECALLED |

Engine note: the "opening connecting two or more stories" test is exactly what a void in a slab is. Compute it from the slab polygons, then require sprinkler true and show hard flags for enclosure and smoke control.

## 3. Stairs and egress

| Item | Value | Section | Status |
|---|---|---|---|
| Stair width, non-residential | 44 in min; 36 in if occupant load served is under 50 | 1011.2 | RECALLED |
| Headroom | 80 in min | 1011.3 | RECALLED |
| Riser / tread, IBC | riser 4 in min, 7 in max; tread 11 in min | 1011.5.2 | RECALLED |
| Max rise between landings | 12 ft | 1011.8 | RECALLED |
| Landing depth | at least stair width, no more than 48 in required on straight run | 1011.6 | RECALLED |
| Residential stair (IRC) | riser 7-3/4 in max, tread 10 in min, width 36 in, headroom 6 ft 8 in, rise 12 ft 7 in max | R311.7.1 to R311.7.5 | RECALLED |
| Exits per story | 1 to 500 persons: 2; 501 to 1,000: 3; over 1,000: 4 | 1006.3.2 (2021 numbering; 2018 is 1006.3.1) | RECALLED |
| Single exit stories | limited by occupancy, occupant count and travel distance | Table 1006.3.3 in 2021 (2024 renumbers) | RECALLED |
| Common path of egress travel | about 75 ft unsprinklered, 100 ft sprinklered for B, S; A and R-1 differ | Table 1006.2.1 | RECALLED |
| Exit access travel distance | sprinklered / unsprinklered, ft: A 250/200, B 300/200, M 250/200, S-1 250/200, R-1 250/200 | Table 1017.2 | RECALLED |
| Corridor width | 44 in min; 36 in if load served under 50; 24 in for electrical access | 1020.2 (2021: width; fire rating is in a separate Table) | RECALLED |

I could not read any of these. The WAC page for 1011 returned only 1011.1, and the ICC PDF was image-based. First thing to do next: open the 2021 or 2024 IBC in a browser with a human, or use `https://www.iccsafe.org/wp-content/uploads/2021-IBC-Means-of-Egress.pdf` with OCR.

## 4. Sports courts

| Sport | Playing surface | Run-off / free zone | Clear height | Status / source |
|---|---|---|---|---|
| Basketball NBA | 94 x 50 ft | not found | not found | SNIPPET (low-quality sites). RECALLED: NBA 94 x 50 |
| Basketball NCAA | 94 x 50 ft | RECALLED about 3 ft min boundary | RECALLED about 20 ft | SNIPPET for size |
| Basketball NFHS (HS) | 84 x 50 ft (25.6 x 15.24 m) | RECALLED 3 ft min, 10 ft preferred | RECALLED about 20 ft | SNIPPET for size |
| Basketball FIBA | 28 x 15 m | RECALLED 2 m | RECALLED 7 m | SNIPPET for size |
| Volleyball, general | 18 x 9 m | free zone min 3 m all sides | free space min 7 m | SNIPPET, https://www.fivb.com/wp-content/uploads/2025/01/FIVB-Volleyball_Rules2025_2028-EN-v05.pdf |
| Volleyball, FIVB/world/official | 18 x 9 m | 5 m sides, 6.5 m end lines (play area 31 x 19 m) | 12.5 m min | SNIPPET, same FIVB rules; the Event Regulations 2025 and 2026 agree. The 2023 version said 8 m ends, 7 m height. |
| Pickleball | 20 x 44 ft (6.10 x 13.41 m), same for singles and doubles | min playing surface 30 x 60 ft; recommended 34 x 64 ft; 40 x 64 ft with 10 ft margin appears in the 2025 text; wheelchair 44 x 74 ft | not found (RECALLED about 18 ft or more, no official minimum) | SNIPPET, https://www.usapickleball.org/docs/rules/USAP-Official-Rulebook.pdf |
| Tennis | 78 x 36 ft doubles (27 ft singles) | RECALLED 21 ft behind baseline, 12 ft each side (minimum); angi.com says the same; alibaba site gives 21 to 35 and 12 to 20 as recommended | RECALLED about 30 ft for indoor | SNIPPET for 21/12. ITF Rule 1 at https://www.itftennis.com/media/7221/2026-rules-of-tennis-english.pdf is the primary source and I did not open it. |
| Badminton | 13.4 x 6.1 m doubles (44 x 20 ft), singles width 5.18 m | RECALLED about 2 m | RECALLED 9 m BWF min | RECALLED |
| Futsal | RECALLED 25 to 42 m long, 16 to 25 m wide; international 38 to 42 x 20 to 25 | RECALLED boards or 1 m | RECALLED 4 to 5 m | RECALLED (FIFA Laws of Futsal) |
| Indoor track | 200 m oval, banked | RECALLED lanes about 0.9 to 1.1 m wide, 4 to 6 lanes | RECALLED 4.5 m or more | RECALLED (World Athletics TR) |
| Pool | 25 yd or 25 m; lane width RECALLED 7 ft (USA Swimming min) to 2.5 m (World Aquatics) | n/a | RECALLED about 7.8 m for competition | RECALLED |

Pickleball note: the 2025 and 2026 editions differ in what they list as the 10 ft margin, so Stroom needs a rule edition field.

## 5. Fitness equipment clearance

| Item | Value | Status / source |
|---|---|---|
| Treadmill sides | 0.5 m (19.7 in) each side | SNIPPET: Precor P80 manual (manufacturer), citing ASTM and EN as of Oct 2012, https://www.manualslib.com/manual/706911/Precor-P80.html?page=84 |
| Treadmill behind | 2 m (78 in) | same SNIPPET |
| Other cardio | 0.5 m on at least one side, 0.5 m front or back | same SNIPPET |
| Treadmill overhead | 8 in above user (secondary source, garagegymreviews.com) | SNIPPET |
| ASTM F2115 (treadmills) / F2276 (fitness equipment) | clearance text not found in the extracts | not verified; standards are paid at store.astm.org |
| ACSM spacing | not found | open |
| Footprints | treadmill about 2.0 to 2.2 x 0.9 m; bike about 1.2 x 0.55 m; power rack about 1.2 x 1.5 m plus 2 m bar clearance | RECALLED |

## What Stroom can ship now
1. Table 1004.5 values above are the only ones with a read source. Mark them "verified from the Washington adoption URL, compare with ICC".
2. Everything else enters `src/rules.js` as "recalled, to verify".
3. Primary documents to open by hand: IBC 2021 chapters 4, 7, 10, 11 and 30 on codes.iccsafe.org; USAP rulebook section 2; ITF Rule 1; FIVB rules; ASTM F2276.

## Three questions
- Better: add a `verify_queue` list in `docs/reuse.md` with the exact URLs above so each item is closed by a person with browser access.
- Existing tools: none read the ICC text for free here. Reuse the Washington WAC pages (they are plain HTML and fetchable) as the verification source for chapter 10 sections 1004 to 1020 where Washington does not amend.
- Fast: ship Table 1004.5 as `occupantLoad(type, area)` first, then stairs and exits once verified.

## Read on 23 December 2026
- **Residential Code of Ohio, section 3** (Ohio Administrative Code 4101:8-3-01, in effect since 1 July 2019, 99-page PDF at `codes.ohio.gov/ohio-administrative-code/rule-4101:8-3-01`). Read: 303.1, 304.1 to 304.3, 305.1, Figure 307.1, 310.1, 310.2, 311.2, 311.7, 312.1. It is not the model code word for word: risers up to 8¼ in (311.7.5.1), treads from 9 in (311.7.5.2), a flight up to 148½ in (311.7.3).
- **2010 ADA Standards** (`www.access-board.gov/ada`). Read: 304.3.1, 403.5.1 with its exception (32 in for at most 24 in), 404.2.3, Table 407.4.1 with its notes, 505.4, 604.2, 604.3.1.
- **Not read:** the model codes (IRC, IBC). `codes.iccsafe.org` answers a program with "Request blocked". A person can open them in a browser.
- Not used in Stroom yet, and worth adding: a bedroom's escape window opens at least 5.7 sq ft, 24 in high and 20 in wide, with its sill at most 44 in up (310.2.1, 310.2.2); glass at least 8% of a room's floor (303.1).
