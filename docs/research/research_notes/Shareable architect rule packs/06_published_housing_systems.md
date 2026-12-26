# Published housing systems as the first test case for a rule pack

Research date: 23 to 24 December 2026.

**How to read the status marks.** Every rule carries one of three marks.
- **READ**: I opened the publisher's own document and read the clause.
- **EXTRACT**: I saw it only in a search result. Not verified. Do not put the number in Stroom as checked.
- **RECALLED**: from memory. None of the numbers below rely on this.

Units are as published; inches (or square feet) are my own conversion and are marked with "=". "p." is the printed page number unless it says "PDF p.".

**Short links used in the tables**
- [OHFA] Ohio Housing Finance Agency, *2027 Design & Architectural Standards*, effective 1 December 2026: https://ohiohome.org/ppd/documents/2027-DAS-Final.pdf
- [HPD] New York City HPD, *Design Guidelines for New Construction 2026*, for submissions from 1 October 2026: https://www.nyc.gov/assets/hpd/downloads/pdfs/services/hpd-design-guidelines-for-new-construction-2026.pdf
- [NDSS] England, *Technical housing standards: nationally described space standard*, 27 March 2015, notes added 19 May 2016: https://www.gov.uk/government/publications/technical-housing-standards-nationally-described-space-standard/technical-housing-standards-nationally-described-space-standard
- [ADM] England, *Approved Document M Volume 1: Dwellings*, 2015 edition with 2016 amendments: https://assets.publishing.service.gov.uk/media/5a7f8a82ed915d74e622b17b/BR_PDF_AD_M1_2015_with_2016_amendments_V3.pdf
- [LPG] Greater London Authority, *Housing Design Standards LPG*, June 2023: https://www.london.gov.uk/sites/default/files/2023-06/Housing%20design%20standards%20LPG.pdf
- [IE] Ireland, *Planning Design Standards for Apartments: National Planning Statement*, November 2026: https://assets.gov.ie/static/documents/06ccfd53/1._Planning_Design_Standards_for_Apartments_NPS_Final.pdf
- [ADG] New South Wales, *Apartment Design Guide*, Part 4: https://www.planning.nsw.gov.au/sites/default/files/2023-03/apartment-design-guide-part-4-designing-the-building.pdf
- [FHADM] US HUD, *Fair Housing Act Design Manual*, chapter 7: https://www.huduser.gov/portal/sites/default/files/publications/pdf/fairhousing/fairch7.pdf
- [RCO] Residential Code of Ohio chapter 3, OAC 4101:8-3-01, effective 1 July 2019: https://codes.ohio.gov/ohio-administrative-code/rule-4101:8-3-01
- [OH-RCF] OAC 3701-16-14, residential care facilities, effective 12 July 2024: https://codes.ohio.gov/ohio-administrative-code/rule-3701-16-14
- [OH-MH] OAC 5122-30-14, mental health residential facilities, effective 1 January 2018: https://codes.ohio.gov/ohio-administrative-code/rule-5122-30-14
- [OH-DD] OAC 5123-3-02, developmental disabilities residential facilities, effective 1 December 2022: https://codes.ohio.gov/ohio-administrative-code/rule-5123-3-02
- [OH-CH] OAC 5180:2-9-29, children's residential facilities, effective 13 August 2026: https://codes.ohio.gov/ohio-administrative-code/rule-5180:2-9-29

## 1. Which published systems should be encoded first?

### Takeaway
Encode the two US funder standards first (OHFA 2027 and HPD 2026). They answer the same questions in the same units with different numbers, which is exactly what a rule format must cope with. Use the English documents (NDSS, Approved Document M) as the first freely reusable pack, because they count people and carry the Open Government Licence. Use the NSW Apartment Design Guide for placement rules.

### Table 1. Candidate systems
Scores 0 to 3 are my judgement. "People" = ties fixtures to people or bedrooms. "Licence" = how clearly the text and drawings may be reused.

| System | Real numbers | People | Unit logic | Licence | Ohio relevance | Access and licence seen | Read? |
|---|---|---|---|---|---|---|---|
| OHFA 2027 Design & Architectural Standards | 3 | 2 (by bedrooms) | 1 | 1 | 3 | Free PDF. No reuse licence found in it | READ |
| NYC HPD Design Guidelines 2026 | 3 | 2 (by bedrooms) | 2 | 1 | 2 | Free PDF. No reuse licence found in it | READ |
| England NDSS | 3 | 1 (area allowance only) | 2 | 3 | 1 | Free page. Open Government Licence v3.0, confirmed on the page | READ |
| England Approved Document M vol. 1 | 3 | 3 (by bedspaces, M4(3)) | 1 | 3 | 1 | Free PDF. Open Government Licence v3, excluding logos and third-party material (PDF p. 69) | READ |
| London Housing Design Standards LPG | 3 | 2 (by bedspaces) | 3 | 1 | 1 | Free PDF. "Copyright Greater London Authority June 2023"; no open licence found in it | READ |
| Ireland Apartment Standards, Nov 2026 | 3 | 0 (no bathroom count for homes) | 2 | 1 | 1 | Free PDF. No licence statement found in it | READ |
| NSW Apartment Design Guide | 3 | 1 (area per extra bathroom) | 3 | 3 | 1 | Free PDF. Site terms: CC BY 4.0 unless otherwise stated; third-party photos and drawings excluded | READ |
| Ohio licensing rules for shared homes (four rules) | 2 | 3 (true ratios per person) | 0 | 2 | 3 | Free on codes.ohio.gov. Reuse terms not checked | READ |
| Residential Code of Ohio, 306 and 307 | 2 | 1 (one set per home) | 0 | 1 | 3 | Free on codes.ohio.gov; ICC-derived wording, so rights in the text need checking | READ |
| HUD Fair Housing Act Design Manual | 3 | 1 | 0 | 2 | 3 | Free PDF. No copyright notice found in a text search; status not confirmed | READ (ch. 7 only) |
| NSW Housing Pattern Book | 2 | 0 | 3 | 0 | 1 | Drawings sold per site and per building; software use needs written consent | Terms READ, drawings not |
| CMHC Housing Design Catalogue (Canada) | 2 | not checked | 2 | 1 | 1 | Free; "revocable, royalty-free" licence | EXTRACT |
| VDI 6000 Blatt 2 (Germany, homes and hotel rooms, July 2024) | not checked | not checked | 0 | 0 | 0 | Paid standard | EXTRACT |
| NKBA Planning Guidelines, 5th edition | 2 | 0 | 0 | 0 | 3 | Trade body publication, numbers seen only second-hand | EXTRACT |
| SAR 65 (Habraken) | 1 | 0 | 3 | 0 | 1 | Book, *Variations* (1976) | EXTRACT |
| Duarte's Malagueira grammar | 1 | 1 | 3 | 1 | 1 | MIT thesis, 2001 | EXTRACT |
| *A Pattern Language* | 1 | 0 | 2 | 0 | 2 | Copyright book, 1977 | EXTRACT |
| WBS 70, Unite d'Habitation, Lacaton & Vassal | 1 | 0 | 2 | 0 | 0 | Built work, not published rule sets | EXTRACT |

### Cited Findings
**US funder standards**
- OHFA's standards "apply to all Ohio Housing Finance Agency (OHFA) funded projects" and are "the minimum requirements necessary to receive OHFA funding" (G1, p. 4). They do not bind a privately funded home. READ — [OHFA](https://ohiohome.org/ppd/documents/2027-DAS-Final.pdf)
- OHFA already organises its rules as a versioned, layered set: "G" sections for all projects, "N" for new construction, "R" for rehabilitation. It adds "The DAS under which the project was approved for funding must be used from application throughout compliance" (G1, p. 4). READ — [OHFA](https://ohiohome.org/ppd/documents/2027-DAS-Final.pdf)
- HPD sorts every rule into two levels: "Requirements" (mandatory) and "Reach" (aspirational). READ — [HPD, Framework](https://www.nyc.gov/assets/hpd/downloads/pdfs/services/hpd-design-guidelines-for-new-construction-2026.pdf)
- HPD's own document disagrees with itself in one place. The summary chart (p. 44) gives a one-bedroom unit's bedroom as 110 sf with a 9'-6" minimum; the 1BR rule text (4.5.3) gives no size. READ — [HPD](https://www.nyc.gov/assets/hpd/downloads/pdfs/services/hpd-design-guidelines-for-new-construction-2026.pdf)

**Standards with a clear open licence**
- NDSS: "licensed under the terms of the Open Government Licence v3.0 except where otherwise stated". READ — [NDSS](https://www.gov.uk/government/publications/technical-housing-standards-nationally-described-space-standard/technical-housing-standards-nationally-described-space-standard)
- Approved Document M: "You may re-use this information (excluding logos) free of charge in any format or medium, under the terms of the Open Government Licence v3" (PDF p. 69). READ — [ADM](https://assets.publishing.service.gov.uk/media/5a7f8a82ed915d74e622b17b/BR_PDF_AD_M1_2015_with_2016_amendments_V3.pdf)
- NSW planning website: "Unless otherwise stated, all department material available on this website is licensed under the Creative Commons Attribution 4.0 International (CC BY 4.0)"; third-party photographs, drawings and plans are excluded. READ — [NSW copyright page](https://www.planning.nsw.gov.au/copyright-and-disclaimer)

**Ireland changed in November 2026**
- The National Planning Statement of November 2026 is final; the 2025 guidelines were revoked. Older figures still circulating online are out of date. READ (final text and publication page; I did not open the separate revocation notice) — [gov.ie publication page](https://www.gov.ie/en/department-of-housing-local-government-and-heritage/publications/national-planning-statement-on-planning-design-standards-for-apartments/)

**The closest existing model of "one architect's system, reused by others"**
- The NSW Housing Pattern Book sells architects' designs that others may change only within set limits. "Pattern Adaptations means the prescribed options and limitations for the modification and adaptation of the Patterns". READ — [NSW terms](https://www.planning.nsw.gov.au/government-architect-nsw/housing-design/nsw-housing-pattern-book/terms-and-conditions-for-the-use-of-patterns)
- Its terms cover one building on one site, require the original architect to be named on all materials, and require a Design Verification Statement that design integrity was kept. "The development of software and digital resources" falls outside the terms and needs written consent. READ — [NSW terms](https://www.planning.nsw.gov.au/government-architect-nsw/housing-design/nsw-housing-pattern-book/terms-and-conditions-for-the-use-of-patterns)
- Mid-rise patterns come for small, corner and large lots. An applicant can adjust the mix, but "no individual dwelling type should exceed 50% of the total yield". READ — [NSW mid-rise designs](https://www.planning.nsw.gov.au/government-architect-nsw/housing-design/nsw-housing-pattern-book/mid-rise-designs)
- CMHC grants "a revocable, royalty-free" licence, and derived drawings must carry a disclaimer. EXTRACT — [CMHC catalogue FAQ](https://housingcatalogue.cmhc-schl.gc.ca/how-it-works/frequently-asked-questions)

**Systems by architects and researchers (all EXTRACT)**
- SAR 65 divides a floor into bands from alpha to delta, with margins between them that absorb changes in room size. — [paper on SAR-based planning](https://informahealthcare.com/doi/abs/10.1080/13467581.2020.1800472)
- The method produces "a series of VARIATIONS, a number of possible solutions" for each operation. — [Open Building on *Variations*](https://openbuilding.squarespace.com/literature/variations)
- Duarte's grammar works "by the recursive dissection of rectangles locating four different functional zones (patio, living, services, and sleeping)" and is based on 35 houses. It pairs a shape grammar with a description grammar tied to Portuguese housing regulations. — [2005 article record](https://econpapers.repec.org/RePEc:sae:envirb:v:32:y:2005:i:3:p:347-380), [MIT thesis record](https://dspace.mit.edu/handle/1721.1/8189)
- *A Pattern Language* pattern 159 (light on two sides) includes a usable number: a one-sided room works if it is "not more than about eight feet deep" with at least two windows side by side. — [patternlanguage.com](https://www.patternlanguage.com/apl/apl159/apl159.htm)
- WBS 70: 6.00 m x 6.00 m grid, building depths of 10.8, 12.0 or 14.4 m, 2.80 m storey height, from an unofficial overview. — [cavac.at](https://cavac.at/cavacopedia/WBS%2070)
- Lacaton & Vassal's Grand Parc added 3.8 m of depth to each of 530 homes. — [Dezeen](https://www.dezeen.com/2025/01/22/lacaton-vassal-530-dwellings-21st-century-architecture/amp/)

### Inferences
- Government standards give numbers but almost no arrangement. Architects' systems give arrangement but few open numbers. No source I found gives both under an open licence. Stroom's test tower (one half-home drawn in code and mirrored) is therefore a better first "layout" test than any published system.
- Licences split the same way: the numbers in NSW are openly licensed, the drawings are sold per site. Stroom should let a pack license its rules and its layouts separately.
- SAR 65 is the best conceptual match for layer 3 (bands and margins), but its definitions need the book itself.

### Gaps
- Not opened: CMHC licence text, VDI 6000 Blatt 2, DIN 18040-2, SS 91 42 21/22, *Metric Handbook*, *Variations*, Duarte's thesis, ANSI A117.1 and the full IPC and IBC tables. Most sit on hosts this session cannot reach or behind a paywall. DIN 18040-2 and the *Metric Handbook* were not searched at all.
- Unite d'Habitation: the often-quoted 3.66 m bay width was not confirmed. One source gives a 21 m block depth — [Dezeen](https://www.dezeen.com/2014/09/15/le-corbusier-unite-d-habitation-cite-radieuse-marseille-brutalist-architecture/amp/).
- Copyright law on facts and numbers belongs to another researcher and is not covered here.

## 2. Which real rules can stress-test the format?

### Takeaway
Table 2 holds 40 rules, all READ in the publisher's document. They cover all three layers, but layer 3 (placement) is thin and mostly worded as a preference.

### Table 2. Forty real rules
"Layer": 1 requirement, 2 adaptable layout, 3 placement strategy. "Kind" is how the source itself words it, within its own scope.

| # | Rule as written | Source and place | Layer | Facts needed | Kind | Exceptions | Read? |
|---|---|---|---|---|---|---|---|
| 1 | "3-bedroom units: 1.5 bathrooms" (0, 1 and 2 bedrooms: 1 full; 4+: 2 full) | [OHFA] N2.4.1, pp. 15-16 | 1 | bedrooms, fixtures per bathroom | Requirement (OHFA funding) | New construction and adaptive reuse only | READ |
| 2 | "Provide a secondary Bathroom or Half-bath, minimally containing sink and toilet" (3BR; same words for 4BR) | [HPD] 4.7.6, p. 39; 4.8.6, p. 42 | 1 | bedrooms, fixtures | Requirement (HPD loans) | Waiver, case by case | READ |
| 3 | "Homes with five or more bedspaces and all dwellings with two or more storeys should provide at least two WCs" | [LPG] C2.12 Note 4, p. 22 | 1 | bedspaces, storeys, toilets | "Should" | None stated | READ |
| 4 | "Any dwelling with four or more bedspaces provides access to a minimum of two WCs in separate bathrooms or WC/cloakrooms" | [ADM] 3.36b, p. 40 | 1 | bedspaces, toilets, rooms they sit in | Guidance for optional requirement M4(3) | Only where planning permission asks for wheelchair homes | READ |
| 5 | 5 bedspaces or more, one storey: "Bathroom with level access shower and separate WC/cloakroom (or second bathroom)" | [ADM] Table 3.5, p. 41 | 1 | bedspaces, storeys, fixtures, room types | As above | Wheelchair accessible homes also need both a shower and a bath | READ |
| 6 | "Provide an additional bathroom or shower room in homes for six or more people" | [LPG] C2.10, p. 21 | 1 | people | "Best practice" | M4(3) homes follow ADM | READ |
| 7 | "Provide a WC on every floor that includes a bedroom" | [LPG] C2.9, p. 21 | 1 | storey, bedrooms per storey, toilets | "Best practice" | None stated | READ |
| 8 | "Every dwelling has a bathroom that contains a WC, a basin and a bath, that is located on the same floor as the double bedroom, described as the principal bedroom" | [ADM] 2.29a, p. 21 | 1 | storey, principal bedroom, fixtures | Guidance for optional M4(2) | Only where planning permission asks | READ |
| 9 | "at least one toilet, one shower or bathtub, and one sink for every eight residents" | [OH-RCF] (D) | 1 | people, fixtures | Requirement (licensed facility) | None in the paragraph | READ |
| 10 | "At least one toilet and one lavatory shall be provided for each six household members ... at least one bath tub or shower for each eight household members" | [OH-MH] (O) | 1 | people, fixtures by type | Requirement (licensed) | Existing licensed facilities exempt while bathroom count does not fall | READ |
| 11 | "toilet and bathing facilities at a minimum ratio of one to four ... provided on each floor with bedrooms" | [OH-DD] (4)(c) | 1 | people, storey, bedrooms | Requirement (licensed) | None in the paragraph | READ |
| 12 | "a bathroom for every eight children of the same sex", counted per eight "or fraction thereof" | [OH-CH] (A)(1), (B) | 1 | people, age, sex | Requirement (licensed) | Children under three in diapers at a crisis care facility are not counted | READ |
| 13 | "Accessibility to toilets, lavatories, bathtubs and showers for resident use shall not be through another bedroom or bathroom" | [OH-MH] (O) | 1 | path from each bedroom | Requirement (licensed) | As rule 10 | READ |
| 14 | "Every dwelling unit shall be provided with a water closet, lavatory, and a bathtub or shower" | [RCO] 306.1, p. 39 | 1 | home, fixtures | Requirement (code) | None in the section | READ |
| 15 | Figure 307.1: toilet centre 15 in. from a wall or tub; 21 in. clear in front of toilet and lavatory; shower 30 x 30 in. minimum with 24 in. clear at its opening | [RCO] 307.1, p. 40 | 1 | fixture position, walls, neighbours | Requirement (code) | Also the plumbing code | READ (drawing) |
| 16 | M4(1) toilet: 750 mm (= 29.5 in) clear depth in front; 450 mm (= 17.7 in) each side of the centre line; "The door to the room opens outwards" | [ADM] 1.17 and Diagram 1.3, p. 8 | 1 | toilet position, basin, door swing | Guidance | Oblique approach allows 400 mm (= 15.7 in) on one side; 500 mm preferred | READ |
| 17 | M4(2) bathroom: clear zone 700 x 1100 mm (= 27.6 x 43.3 in) at the basin and at the bath; 1100 mm (= 43.3 in) deep in front of the toilet, 350 + 1000 mm (= 13.8 + 39.4 in) across; shower 1000 x 1000 mm (= 39.4 in square). A basin may enter the toilet zone by 200 or 300 mm (= 7.9 or 11.8 in), depending on basin type and place | [ADM] Diagram 2.5, p. 20 | 1 | zones per fixture, overlaps | Guidance for optional M4(2) | "Access zones may overlap except where noted" | READ (drawing) |
| 18 | "A 30-inch x 48-inch clear floor space outside the swing of the door as it is closed" | [FHADM] p. 7.39 | 1 | door swing, free floor | Federal guidance (covered multifamily homes) | Clear spaces may overlap | READ |
| 19 | "if Specification A is selected ... all bathrooms in the dwelling unit also must comply ... If Specification B is selected, only one bathroom in the dwelling unit must meet those requirements" | [FHADM] p. 7.34 | 1 | choice per home, all bathrooms | Federal guidance | Powder rooms are treated separately | READ |
| 20 | "Multi-story townhomes must have a visitable toilet room ... on the accessible floor" | [OHFA] N2.4.2, p. 16 | 1 | home type, storey, toilet room | Requirement (OHFA) | None stated | READ |
| 21 | "The minimum internal areas include only one bathroom. Additional bathrooms increase the minimum internal area by 5m2 each" (= 54 sf) | [ADG] 4D-1, p. 89 | 1 | bathrooms, unit area | Design criterion | May be met another way if the objective is met | READ |
| 22 | One-storey areas "include enough space for 1 bathroom and 1 additional WC (or shower room) in dwellings with 5 or more bedspaces" | [NDSS] Table 1 notes | 1 | bedspaces, area | Allowance, not a requirement to provide | More rooms allowed inside the same area | READ |
| 23 | Minimum one-storey areas: 2b3p 61 m2 (= 657 sf), 2b4p 70 (= 753), 3b4p 74 (= 797), 3b5p 86 (= 926), 3b6p 95 (= 1,023) | [NDSS] Table 1 | 1 | bedrooms, bedspaces, storeys, area | Requirement where a council adopts it | 2 and 3 storey homes have larger figures | READ |
| 24 | "2-bedroom units: 750 square feet"; "3-bedroom units: 950 square feet" | [OHFA] N2.3.1, p. 15 | 1 | bedrooms, gross area | Requirement (OHFA) | Rehabilitation: 700 and 950 | READ |
| 25 | "3-Bedroom units must have a target net area of 850-950 sf" (2BR: 650-725) | [HPD] 4.7.1, p. 39; 4.6.1, p. 36 | 1 | bedrooms, net area | Requirement (HPD) | Up to 25 sf more for UFAS units or a workspace | READ |
| 26 | 3-bedroom (4 persons) 76 sq.m (= 818 sf); 3-bedroom (5 persons) 90 sq.m (= 969 sf); 2-bedroom 63 or 73 sq.m (= 678 or 786 sf) | [IE] Measure 2, p. 21 | 1 | bedrooms, people, area | Requirement | Not student housing | READ |
| 27 | "1 double (or twin bedroom) is at least 2.75m wide and every other double (or twin) bedroom is at least 2.55m wide" (= 108.3 and 100.4 in) | [NDSS] 10e | 1 | room width, rank of bedrooms | Requirement where adopted | Built-in wardrobe must not reduce the width | READ |
| 28 | "Required area in excess of 80SF in second bedroom can be allocated to Living Room/Dining Area. In such cases, the minimum dimension of the affected bedroom can be reduced to as little as 8'-0"" | [HPD] 4.6.3, p. 36 | 2 | areas of several rooms, widths | Permitted trade | Second bedroom is otherwise 100 sf and 9'-0" | READ |
| 29 | "At least 6 LF of hanging storage for Efficiency and 1-bedroom units, plus an additional 4 LF for every additional bedroom" | [OHFA] N2.3.4.1, p. 15 | 1 | closet length, bedrooms | Requirement (OHFA) | None stated | READ |
| 30 | "in open plan layouts ... the maximum habitable room depth is 8m from a window" (= 26'-3"); other habitable rooms 2.5 x ceiling height | [ADG] 4D-2, p. 89 | 1 | window positions, depth, ceiling height | Design criterion | Taller ceilings allow deeper rooms, up to the maximum | READ |
| 31 | "The width of cross-over or cross-through apartments are at least 4m internally" (= 13'-1") | [ADG] 4D-3, p. 91 | 2 | unit width, unit type | Design criterion | As rule 21 | READ |
| 32 | "The number of homes accessed by a core should not exceed eight per floor" | [LPG] B2.5, p. 14 | 3 | homes per core per floor | "Should" | Allowed if justified and mitigated: 1800 mm (= 70.9 in) corridors, homes on both sides of the core, doors making sub-clusters | READ |
| 33 | "The maximum number of apartments off a circulation core on a single level is eight"; if not achieved, no more than 12 | [ADG] 4F-1, p. 97 | 3 | homes per core per floor | Design criterion plus fallback | Ten storeys and over: at most 40 apartments per lift | READ |
| 34 | "Walking distance from the elevators to the farthest unit should not exceed 180 feet" | [HPD] 3.4.3, p. 22 | 3 | corridor path length | "Reach" | None stated | READ |
| 35 | "New homes should be dual aspect unless exceptional circumstances make this impractical ... single aspect dwellings ... should be restricted to homes with one or two bedspaces; should not face north" | [LPG] C4.1, p. 23 | 3 | aspects, bedspaces, orientation | "Should" | Noise or air pollution on one side | READ |
| 36 | "A minimum of 25% of units within a development are required to be dual aspect" | [IE] Measure 3, p. 22 | 3 | every home in the scheme | Requirement | Discretion for refurbishment and infill sites up to 0.25 ha | READ |
| 37 | "At least 60% of apartments are naturally cross ventilated in the first nine storeys"; depth of cross-through homes at most 18 m (= 59'-1") glass to glass | [ADG] 4B-3, p. 85 | 3 | all homes, storey, openings | Design criterion | Tenth storey and up judged by balcony enclosure | READ |
| 38 | "Living areas are best located to the north and service areas to the south and west of apartments" (southern hemisphere) | [ADG] 4A-1, p. 79 | 3 | orientation, room use | Design guidance | Slope, noise or view | READ |
| 39 | "Best practice: Bathrooms should receive natural light through openable window/s" | [LPG] C4.8, p. 23 | 3 | bathroom on an outside wall | "Best practice" | None stated | READ |
| 40 | Unit categories "must be distributed both horizontally and vertically" | [HPD] 4.1.5, p. 27 | 3 | every home, its category and position | Requirement (HPD) | "To the maximum extent feasible" (4.1.4) | READ |

### Cited Findings
- NSW separates an *objective* from *design criteria* and *design guidance*. Its July 2026 note says criteria "provide examples of how to satisfy the objectives, but do not represent the only way to do this". READ — [NSW practice note, 1 July 2026](https://www.planning.nsw.gov.au/sites/default/files/2026-07/using-the-apartment-design-guide.pdf)
- London and England both publish furniture schedules by occupancy with sizes: toilet 500 x 700 mm (= 19.7 x 27.6 in), bath 700 x 1700 mm (= 27.6 x 66.9 in), wash basin 600 x 450 mm (= 23.6 x 17.7 in). READ — [ADM Appendix D, p. 56](https://assets.publishing.service.gov.uk/media/5a7f8a82ed915d74e622b17b/BR_PDF_AD_M1_2015_with_2016_amendments_V3.pdf), [LPG Table A2.1, p. 35](https://www.london.gov.uk/sites/default/files/2023-06/Housing%20design%20standards%20LPG.pdf)

### Inferences
- The owner's example "bathrooms back onto the core" does not appear in the sources I read. London (rule 39) and NSW ("bathrooms and laundries should have an external openable window", p. 91) lean the other way, preferring windows. Backing bathrooms onto a core is a legitimate strategy, but it should be stored as an architect's own preference, not as a cited standard.
- Metric values do not land on Stroom's 6-inch grid: 750 mm is 29.5 in, 2.75 m is 108.3 in. A rule should store the published value and unit, and compare without rounding first.
- Stroom has no field today for people per room, bedspaces, storeys per home, core or category of home, going by the shared brief. Rules 1 to 14 need at least the first three.

### Gaps
- Rules 15 to 17 come from drawings that I viewed as page images. An architect should confirm them before they become live numbers.
- The RCO page shows an effective date of 1 July 2019 and a five-year review date of 28 December 2024. I did not check for a pending replacement.

## 3. How does each source size a bathroom provision by number of people?

### Takeaway
The sources disagree, and they count different things: bedspaces, bedrooms, residents or homes. None of the sources I read asks for a second basin because of the number of people in a private home.

### Cited Findings
Table 3. What each source asks for in a one-storey home (rows 1 to 5) or a shared licensed home (rows 6 to 9)

| Source | Counts | 1-2 | 3 | 4 | 5 | 6 | 7-8 | Read? |
|---|---|---|---|---|---|---|---|---|
| RCO 306.1 | homes | 1 set | 1 set | 1 set | 1 set | 1 set | 1 set | READ |
| London C2.12 note and C2.10 | bedspaces / people | 1 WC | 1 WC | 1 WC | 2 WCs | 2 WCs + extra bathroom (best practice) | as 6 | READ |
| ADM M4(3) | bedspaces | bathroom with shower | same | + separate WC | + separate WC or second bathroom | same | same | READ |
| OHFA 2027 | bedrooms | 1 full | 1.5 | 2 full | 2 full | 2 full | 2 full | READ |
| HPD 2026 | bedrooms | 1 full | 1 full + half | 1 full + half | not covered | not covered | not covered | READ |
| OH-RCF | residents | 1 set | 1 | 1 | 1 | 1 | 1 | READ |
| OH-MH | household members | 1 WC, 1 basin, 1 bath | same | same | same | same | 2 WCs, 2 basins, 1 bath | READ |
| OH-DD (1 to 4) | individuals | 1 | 1 | 1 | 2 | 2 | 2 | READ |
| England HMO rules (SI 2006/373, Sch. 3) | sharers | - | - | - | 1 separate WC with basin + 1 bathroom | councils step up to 2 + 2 for 6-10 | same | EXTRACT |

The counts in the Ohio rows for more than one ratio step are my rounding up; only [OH-CH] states "or fraction thereof".
- England HMO source, EXTRACT: [SI 2006/373 Schedule 3](https://www.legislation.gov.uk/uksi/2006/373/schedule/3/made)
- "Bedspace" itself has two definitions. NDSS: a room of at least 7.5 m2 (= 81 sf) gives one, 11.5 m2 (= 124 sf) gives two. READ — [NDSS 10c-d](https://www.gov.uk/government/publications/technical-housing-standards-nationally-described-space-standard/technical-housing-standards-nationally-described-space-standard). ADM M4(3): 8.5 m2 (= 91 sf) gives one, 12.5 m2 (= 135 sf) gives two. READ — [ADM 3.36 Note 3, p. 40](https://assets.publishing.service.gov.uk/media/5a7f8a82ed915d74e622b17b/BR_PDF_AD_M1_2015_with_2016_amendments_V3.pdf)
- Ireland's November 2026 statement sets no bathroom count for homes; bathrooms appear only under student housing. READ (text search of the whole document) — [IE](https://assets.gov.ie/static/documents/06ccfd53/1._Planning_Design_Standards_for_Apartments_NPS_Final.pdf)
- New York State's occupancy memo gives a three-bedroom unit a required minimum of 3 and maximum of 6 occupants. It could convert bedrooms to people for US packs. EXTRACT — [HCR memo, April 2025](https://hcr.ny.gov/system/files/documents/2025/04/occupancy-standards-management-memo-v8-20250424.pdf)
- Singapore HDB: 3-, 4- and 5-room flats each have two bathrooms, one attached to the main bedroom. EXTRACT, third-party guides — [99.co](https://www.99.co/singapore/insider/hdb-space-really-need/)
- Japan: unit bathrooms are named by size, "1216" for one person (120 x 160 cm = 47 x 63 in) and "1616" for families. EXTRACT, rental guides — [INA Group](https://media.ina-gr.com/en/archives/column/rental-bathroom-types-features-checklist)
- Double basins: 30 in minimum and 36 in recommended between centre lines. This is spacing, not a trigger by people. EXTRACT — [JLC field guide](https://www.jlconline.com/how-to/interiors/baths/baths-field-guide)

### Inferences
- The owner's example "a bathroom for 4 people needs 2 basins and a separate toilet" is half supported. ADM M4(3) asks for a second, separate toilet at 4 bedspaces. The two basins are a house preference and should be labelled so.
- "How many people" is not one fact. Each pack must say what it counts and how it derives the count, or a bedroom of 12 m2 will be one person in one pack and two in another.
- True per-person ratios exist only for shared or licensed homes. They should not be presented as rules for a family home.

### Gaps
- Not confirmed: German (VDI 6000 Blatt 2, DIN 18040-2) and Swedish (SS 91 42 21) counts by household size.
- The IPC table's dwelling-unit row was not read. Ohio's amendment to that chapter was read and changes nothing about fixtures inside homes — [OAC 4101:3-4-01](https://codes.ohio.gov/ohio-administrative-code/rule-4101:3-4-01).

## 4. Which rules would be hard to express in a simple format?

### Takeaway
A format of "value, unit, minimum" would cover perhaps a third of Table 2. The rest need conditions, alternatives, counts across a whole home or building, or a person's judgement.

### Cited Findings
Each row cites a rule in Table 2 or the source directly. All READ.

| # | Rule | Why it is hard |
|---|---|---|
| H1 | FHADM A or B choice (rule 19) | One choice for the whole home changes whether the rule covers all bathrooms or just one |
| H2 | "separate WC/cloakroom (or second bathroom)" (rule 5); shower and bath "either in one bathroom or in more than one bathroom on the same storey" ([ADM] 3.43c, p. 46) | Several valid arrangements; must report which one was met |
| H3 | HPD's area trade (rule 28) | One room's shortfall is legal if another room gains it, and the width limit moves too |
| H4 | NSW +5 m2 per bathroom (rule 21) | One rule's threshold depends on another count |
| H5 | NDSS allowance (rule 22) | It looks like a requirement for two toilets but is only a statement about area. A tool could easily report it wrongly |
| H6 | Overlapping access zones, limited encroachment, "one of three" clear spaces at the toilet (rules 17, 18; [FHADM] p. 7.43) | Needs geometry and "any one of", not a number |
| H7 | London's dual aspect definition: openings at least halfway down the depth, internal angle not over 135 degrees, distance to a neighbouring wall ([LPG] Appendix 3, p. 36) | A named test in its own right, which other rules then use |
| H8 | 25%, 60% and 50% shares (rules 36, 37; NSW dwelling mix) | Judged over all homes; no single home passes or fails |
| H9 | Core limit with permitted deviation and mitigation (rules 32, 33) | A second tier applies when the first is missed, and part of it is a written justification |
| H10 | "or fraction thereof", same sex, under-threes not counted (rule 12) | Rounding and who counts must be stated |
| H11 | Bedspaces derived from room area, two definitions (section 3) | The same word means different things in different packs |
| H12 | "A furniture layout is provided demonstrating that the room as a whole accommodates the required furniture arrangement" ([HPD] room area rules, pp. 28 and 44); London refuses layouts that cannot fit the schedule ([LPG] C2.12, p. 22) | Needs a placement search. Stroom's furniture could do this |
| H13 | OHFA measures gross area to BOMA (p. 6); HPD measures net and leaves out shafts; NDSS includes partitions; Ireland measures wall to wall | "950 sf" is not the same quantity in each. A pack must carry its measuring method |
| H14 | "the most stringent requirement will prevail" ([OHFA] G1, p. 4); "statutory plans shall not specify minimum floor areas that exceed the minimum floor areas set out below" ([IE] Measure 2) | Rules about other rules. One raises, the other caps |
| H15 | "optimised to make the most of the best views and the orientation" ([LPG] C4.2, p. 23) | No threshold; can only be a reminder or a comparison between options |
| H16 | "potential level access shower" ([ADM] 2.29c, p. 21); existing facilities exempt while bathroom count does not fall (rule 10) | Depends on a possible future or on past state |

### Inferences
- The minimum useful format needs: applicability (building type, funding, storeys), derived facts defined inside the pack, counts across a scope (room, home, floor, building), "any one of" alternatives, tables looked up by two keys, a stated measuring method, and a "cannot check, ask the designer" result.
- H13 and H14 matter most when packs are combined. Comparing two packs' area limits without the measuring method would produce a false green tick.
- Of the 16, H15 should stay as text. Trying to score it would imply a precision the source does not have.

### Gaps
- "Perhaps a third" is my own estimate from reading Table 2, not a measured result.

## 5. What should the first pack contain?

### Takeaway
Ship "Bathroom for N people" as 14 cited rules in three switchable profiles. Do not merge the profiles: they count different things and give different answers.

### Cited Findings
Table 4. Proposed pack. Numbers refer to Table 2, where each rule's source, page and link are given. All READ.

| Pack rule | From | Plain wording for the user | Profile |
|---|---|---|---|
| B1 | 14 | Every home has a toilet, a basin and a bath or shower | all homes |
| B2 | 15 | Toilet centre 15 in from a wall or tub; 21 in clear in front of toilet and basin | all homes |
| B3 | 15 | Shower at least 30 x 30 in, with 24 in clear at its opening | all homes |
| B4 | 1 | 3 bedrooms: 1.5 bathrooms. 4 or more: 2 full | US, by bedrooms (OHFA) |
| B5 | 2 | 3 or 4 bedrooms: one bathroom plus a second or half bath | US, by bedrooms (HPD) |
| B6 | 20 | Multi-storey townhome: a visitable toilet room on the accessible floor | US, by bedrooms (OHFA) |
| B7 | 3 | 5 or more people, or 2 or more storeys: at least two toilets | home, by people (London) |
| B8 | 4 | Wheelchair home for 4 or more people: two toilets in separate rooms | home, by people (ADM) |
| B9 | 6 | 6 or more people: an extra bathroom or shower room (preference) | home, by people (London) |
| B10 | 7 | A toilet on every floor with a bedroom (preference) | home, by people (London) |
| B11 | 10 | Licensed shared home: 1 toilet and 1 basin per 6 people, 1 bath or shower per 8 | shared home (Ohio) |
| B12 | 13 | Nobody reaches the bathroom through another bedroom or bathroom | shared home (Ohio) |
| B13 | 18 | A 30 x 48 in space stays clear outside the door swing | accessibility, opt-in |
| B14 | 39 | The bathroom has a window that opens (preference) | placement, opt-in |

### Inferences
- **Worked example, 5 people in a 3-bedroom flat on one floor.** OHFA: 1.5 bathrooms. HPD: one bathroom plus a half bath. London: two toilets. ADM M4(3), if it applies: a bathroom plus a separate toilet or second bathroom. Ohio code alone: one bathroom. The pack should show these side by side, not one verdict.
- **First experiment.** Add two facts to a "Bath" tag: people served, and which profile. Then show each rule as met, not met, or not checkable, with its source and page. B1, B2, B3, B5 and B13 use facts Stroom already draws (rooms, fixtures, door swings, bedrooms). B7, B9 and B11 need only the new people number.
- **Test of the format.** Encode OHFA and HPD unit rules as two packs next (rules 1, 2, 24, 25, 28, 29). If the format can hold HPD's area trade (H3) and the two measuring methods (H13), it can probably hold an architect's own system.
- **Before launch:** list the "2 basins for 4 people" idea as a house rule by its author, with no citation.
- **Side finding for `src/rules.js`.** `tubFront` cites IRC R307.1 for 21 in "clear space beside the tub". In Ohio's Figure 307.1 the 21 in shown at the tub is between the toilet and the tub, not a general clearance beside every tub. The wording or source should be checked.

### Gaps
- No rule here says how large a bathroom for N people should be. The sources read give fixture counts and clear zones, and one area figure (NSW, 5 m2 per extra bathroom). Bathroom size would have to come out of a fitted layout.
- Reuse of OHFA, HPD and London wording was not cleared. Until it is, state the numbers in your own words and link to the source.
