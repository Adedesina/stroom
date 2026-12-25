# AEC and rules-as-code formats: what one rule looks like, and what to borrow

Researched 2026-12-23. Every finding carries a reading level:

- **READ** = I opened the source file itself (from its public GitHub repository, at the version current on 2026-12-23) and read the part cited.
- **EXTRACT** = I saw only a search engine's summary of the page or paper, not the page. Treat wording and numbers as second-hand until someone opens the source.
- **RECALL** = from memory, not checked.
- **TEST** = I ran it here. The files were small, made up, and are not kept in the repository.

Network limit: this session could reach GitHub but not help.solibri.com or itcon.org, so I did not try other paper hosts. That is why most academic papers below are EXTRACT, and why there is no real snippet for Solibri, KBimCode, BIMRL, BERA or RASE.

## What does one rule look like in each AEC format?

### Takeaway
Nearly every format splits a rule into the same two parts: **which things it applies to** and **what must be true of them**. They differ in what they can measure. The open standard (IDS) can only read values already written in the model. The formats that handle distance, "next to" and counts all rely on a separate set of named, coded measuring functions. The closest published match to Stroom's question is BIM-kit (University of Alberta), a small JSON rule language where the same rules both check a kitchen and drive its automatic layout.

### Comparison: what each format can say

| Format | Rule is written as | Lookup table (N people → X) | "Next to" | Preference vs requirement | Needs geometry? | Status in Dec 2026 |
|---|---|---|---|---|---|---|
| IDS 1.0 | XML | Only one spec per row, and only if counts are pre-computed (TEST) | No | No (required / optional / prohibited describe data, not strength) | Cannot | Final standard June 2024; 1.1 on a version branch, no 1.1 tag |
| bSDD | JSON dictionary | No (allowed values, min/max only) | No | No | No | Live service |
| Solibri | Filled-in template in a desktop app | Parameter tables | Yes, templates for space distance and direct access | Severity: critical, moderate, low | Built in | Commercial |
| BIM-kit | JSON | One rule per row | Yes, named relations | `Error`, `Warning`, `Recommended` | Coded functions | Research code, last commit July 2021 |
| OpenBimRL | XML graph of functions | Through graph nodes | If the engine has the function | Not in the documented fields | Engine functions | Schema 2023.07.1; repo updated Nov 2026 |
| BIMRL | SQL-like text | Yes (database) | Yes, spatial operators | Not confirmed | Oracle Spatial | Data-loader repo last commit 2017 |
| BERA | Domain language | Not confirmed | Aimed at circulation and space programme | Not confirmed | Via Solibri | Research, 2011 to 2015 |
| KBimCode | Script text | Not confirmed | Not confirmed | Not confirmed | By the checking tool | Korean research programme; current status not found |
| RASE | Marked-up regulation text | Not confirmed | As text only | Not confirmed | No, needs a tool | Method, still used in research |
| LegalRuleML | XML logic | Yes, verbosely | As a predicate | Obligation / permission, plus rule strength | No | OASIS Standard, 30 Aug 2021 |
| SHACL + BOT | RDF shapes, SPARQL | Yes, with a trap (TEST) | Yes (`bot:adjacentZone`) | Five severity levels in the 1.2 draft | Must be pre-computed | 1.0 is a 2017 Recommendation; 1.2 is Working Drafts |
| CORENET X | Not published as a format | n/a | n/a | n/a | n/a | Mandatory for larger projects |
| CityEngine CGA | Text grammar | `case / else` | Weak | No, it generates rather than checks | It is geometry | Commercial engine |
| DMN | Decision table, XML | **Yes, this is its purpose** | No | No | No | OMG standard; 1.5 is the newest I found |

"Not confirmed" means I found no source for it either way.

### Cited Findings

**IDS (buildingSMART Information Delivery Specification)**
- One specification has a description for people, an *applicability* part (which objects) and a *requirements* part. Both are built from six "facets": entity, attribute, classification, property, material, part-of. READ — [IDS specifications manual](https://github.com/buildingSMART/IDS/blob/development/Documentation/UserManual/specifications.md)
- buildingSMART's own example is a room rule: "Bedrooms should have a minimum area of 10m2", checked by finding spaces whose description contains "BEDROOM" and reading the property `Qto_SpaceBaseQuantities.NetFloorArea >= 10`. The area is read from the file, not measured. READ — [same page](https://github.com/buildingSMART/IDS/blob/development/Documentation/UserManual/specifications.md)
- The manual states its limits: "geometry checks, checks that rely on calculated or dynamic values, checks that reference data outside the IFC model ... are not possible." Its listed examples of what cannot be done include "All walls need to be 3m away from the site boundary" and "The total area of all office spaces must be more than 300m2". READ — [same page, Limitations](https://github.com/buildingSMART/IDS/blob/development/Documentation/UserManual/specifications.md)
- It cannot count: only three cardinality settings exist (required 1..unbounded, optional 0..unbounded, prohibited 0..0) and "Other configurations of minOccurs and maxOccurs are currently not allowed". READ — [IDS developer guide](https://github.com/buildingSMART/IDS/blob/development/Documentation/ImplementersDocumentation/developer-guide.md)
- Real snippet from buildingSMART's occupant movement example. IFC 4.3 already has a named place for "how many people use this room". READ — [IDS_oma_input.ids](https://github.com/buildingSMART/IDS/blob/development/Examples/IDS_oma_input.ids)

```xml
<ids:property cardinality="optional" dataType="IFCCOUNTMEASURE"
  instructions="Maximal number of people required for the activity assigned to this space in peak time"
  uri="https://identifier.buildingsmart.org/uri/buildingsmart/ifc/4.3/prop/OccupancyNumberPeak">
  <ids:propertySet><ids:simpleValue>Pset_SpaceOccupancyRequirements</ids:simpleValue></ids:propertySet>
  <ids:baseName><ids:simpleValue>OccupancyNumberPeak</ids:simpleValue></ids:baseName>
</ids:property>
```

- Source and version: the file carries title, copyright, version, author (email), date, purpose, milestone. Each specification carries name, identifier, description, instructions. There is no field for the clause it came from or for "checked / not checked". READ — [IDS metadata guide](https://github.com/buildingSMART/IDS/blob/development/Documentation/UserManual/ids-metadata.md), [ids.xsd](https://github.com/buildingSMART/IDS/blob/development/Schema/ids.xsd)
- Its versioning advice is worth copying: a minor version is wording only; a **major** version is one "where models that used to pass or fail in a previous version may yield a different result". READ — [IDS metadata guide](https://github.com/buildingSMART/IDS/blob/development/Documentation/UserManual/ids-metadata.md)
- The standard ships with paired test files. I counted 187 pass, 120 fail and 27 invalid cases, each an `.ids` file beside a matching `.ifc`; checking software "must comply with the test suite". READ — [Tests folder](https://github.com/buildingSMART/IDS/tree/development/Tests), [developer guide](https://github.com/buildingSMART/IDS/blob/development/Documentation/ImplementersDocumentation/developer-guide.md)
- The 1.1 schema only moves and adds optional `uri` attributes compared with 1.0. It adds no geometry, counting or relation. READ (I compared the two files) — [ver/1.1.x branch](https://github.com/buildingSMART/IDS/blob/ver/1.1.x/Schema/ids.xsd). The newest release tag is v1.0.0, dated 2024-06-03. READ — [tags](https://github.com/buildingSMART/IDS/tags)

**bSDD (buildingSMART Data Dictionary) and IFC property sets**
- A dictionary of classes and properties in JSON, with allowed values, min/max, units and translations. It defines words, not rules. READ — [bSDD import model](https://github.com/buildingSMART/bSDD/blob/master/Documentation/bSDD%20JSON%20import%20model.md)
- It can say one property depends on others, but "There is no field in bSDD to define the exact equation of the formula in a machine-interpretable form", and the page advises avoiding the feature. READ — [same page](https://github.com/buildingSMART/bSDD/blob/master/Documentation/bSDD%20JSON%20import%20model.md)
- Lifecycle: a version starts as `Preview` (can be replaced or deleted), becomes `Active` (permanent, cannot be edited or deleted), and can later be marked `Inactive` while staying readable. Entries also have `DocumentReference`, `DeprecationExplanation`, `ReplacedObjectCodes`, and a licence field that suggests SPDX names such as "CC-BY-4.0". READ — [import tutorial](https://github.com/buildingSMART/bSDD/blob/master/Documentation/bSDD%20import%20tutorial.md), [import model](https://github.com/buildingSMART/bSDD/blob/master/Documentation/bSDD%20JSON%20import%20model.md)

**Solibri**
- More than 50 rule templates ship with the product; users make rules by filling in a template's parameters. EXTRACT — [Solibri rule templates](https://help.solibri.com/hc/en-us/sections/1500000754682-Rule-Templates)
- Rule templates have stable IDs. SOL/161 "Distances Between Spaces" has direct-access and maximum-distance parameters; its result table lists "No Direct Access" and "Spaces too Far". SOL/222 checks component distance; SOL/248 checks free space around a component. EXTRACT — [SOL/222](https://help.solibri.com/hc/en-us/articles/4406899817111-222-Component-Distance), [SOL/248](https://help.solibri.com/hc/en-us/articles/37117476999063-248-Accessible-Area-around-Objects-Rule), [severity table on the Solibri forum](https://society.solibri.com/assets/uploads/files/1647586669178-smc_severity_table.pdf)
- Results are critical, moderate or low; each template has severity parameters that can be overridden. EXTRACT — [rule parameters](https://help.solibri.com/hc/en-us/articles/1500004623681-Rule-Parameters), [severity levels](https://www.solibri.com/learn/understanding-the-severity-levels-of-checking-results)
- Authoring is limited by licence tier: Ruleset Manager is in Solibri Advanced and Premium; Starter and Essential see rules read-only. The older product names (Office, Site, Anywhere) are no longer sold to new customers. EXTRACT — [help centre](https://help.solibri.com/hc/en-us/articles/1500004624081)
- Users can change "the parameters (but not the form)" of provided rules. EXTRACT — [Sydora and Stroulia, ISARC 2019](https://www.iaarc.org/publications/fulltext/ISARC_2019_Paper_253.pdf). New templates can be programmed by experts through an API. EXTRACT — [TU Wien thesis 2024](https://repositum.tuwien.at/bitstream/20.500.12708/198928/1/Zdanowicz%20Sebastian%20-%202024%20-%20Modellbasierte%20UEberpruefung%20baurechtlicher%20und...pdf)

**BIM-kit rule language (Sydora and Stroulia, University of Alberta)**
- Real rule from the project's own documentation, reformatted. READ — [API documentation](https://github.com/vjirgale/bimkit/blob/main/NLPRuleEditor/401_OLD/docs/docs/API%20Documentation.md)

```json
{ "Name": "Rule1",
  "Description": "All windows should have a width of 15 inch and are next to a dishwasher.",
  "ExistentialClauses": {
    "Object0": { "OccurrenceRule": "ALL", "Characteristic": { "Type": "Window", "PropertyChecks": [] } },
    "Object1": { "OccurrenceRule": "ANY", "Characteristic": { "Type": "dishwasher", "PropertyChecks": [] } } },
  "LogicalExpression": {
    "ObjectChecks":   [ { "ObjName": "Object0", "PropertyCheck": { "Name": "Width", "Operation": "EQUAL", "Value": 15.0, "ValueUnit": "inch", "PCType": "NUM" } } ],
    "RelationChecks": [ { "Obj1Name": "Object0", "Obj2Name": "Object1", "PropertyCheck": { "Name": "NextTo", "Operation": "EQUAL", "Value": true, "PCType": "BOOL" } } ],
    "LogicalOperator": "AND" },
  "ErrorLevel": 0 }
```

- Occurrence is `ALL`, `ANY` or `NONE`; logic is `AND`, `OR`, `XOR`; level is `Error`, `Warning`, `Recommended`. READ — [RuleEnums.cs](https://github.com/vjirgale/bimkit/blob/main/RMS/RuleAPI/Models/RuleEnums.cs)
- Relations are named functions in code: distance, facing, in front of, behind, above, next to, inside. It also has "virtual objects", things nobody drew but a rule needs, such as the kitchen working triangle, room corners and landing areas. READ — [RelationMethods.cs](https://github.com/vjirgale/bimkit/blob/main/RMS/RuleAPI/Methods/RelationMethods.cs), [VirtualObjects.cs](https://github.com/vjirgale/bimkit/blob/main/RMS/RuleAPI/Methods/VirtualObjects.cs)
- The same rules drive layout. The generator tries positions for one catalogue object and keeps the one with the highest **sum of rule scores**, stopping when all rules pass. That sum ignores the Error / Warning / Recommended level, so a preference weighs as much as a requirement. READ — [GenerativeDesigner.cs](https://github.com/vjirgale/bimkit/blob/main/GenerativeDesignService/GenerativeDesignPackage/GenerativeDesigner.cs)
- The checker has to be told what score to give when a rule matches nothing (`defaultForNoOutput`). READ — [ModelChecker.cs](https://github.com/vjirgale/bimkit/blob/main/ModelCheckService/ModelCheckPackage/ModelChecker.cs)
- It turns each rule into C# source and compiles it at run time. READ — [same file](https://github.com/vjirgale/bimkit/blob/main/ModelCheckService/ModelCheckPackage/ModelChecker.cs)
- A rule stores name, owner, description, level and logic. It has no source, status, version, unit test or exception field. READ — [Rule.cs](https://github.com/vjirgale/bimkit/blob/main/RMS/RuleAPI/Models/Rule.cs)
- Licence Apache 2.0; last commit 2021-07-16. READ — [repository](https://github.com/vjirgale/bimkit)
- The paper tested kitchen rules supplied by a commercial partner, and living-room rules from earlier research. EXTRACT — [Automation in Construction 2020](https://www.bohrium.com/paper-details/rule-based-compliance-checking-and-generative-design-for-building-interiors-using-bim/812572764417294337-3774)

**OpenBimRL (Ruhr University Bochum)**
- A rule file has two layers: `Precalculations`, a graph of named functions that measures things, then `ModelCheck`, which tests the named results. READ — [OpenBimRL documentation](https://github.com/RUB-Informatik-im-Bauwesen/OpenBimRL/blob/main/doc/README.en.md)

```xml
<Node function="ifc.filterByProperty"> ... </Node>
<RuleIdentifier label="propertyValue" source="85d5009c-..." sourceHandle="0"/>
<ModelSubCheck name="Check PropertySet by Values">
  <Applicability> ... </Applicability>
  <Rules operator="or">
    <Rule label="check01" quantifier="exists" operator="equals" operand1="propertyValue" operand2="true"/>
  </Rules>
</ModelSubCheck>
```

- It checks geometry "as long as the available engine can resolve the associated nodes". Licence: MIT for the Java sources, CC-BY-4.0 for the schema. READ — [README](https://github.com/RUB-Informatik-im-Bauwesen/OpenBimRL/blob/main/README.en.md)

**BIMRL and BERA**
- BIMRL combines an SQL-based query language, built-in spatial operators and function extension. EXTRACT — [CIB W78 2018 paper 69](https://eres.scix.net/pdfs/w78-2018-paper-069.pdf)
- Its open-source loader converts IFC into 20 database tables plus a walking graph of spaces through doors and stairs. It "currently works only with Oracle RDBMS", needs a commercial licence for commercial use of Oracle, is LGPLv3, and was last committed in 2017. READ — [BIMRL-DBETL README](https://github.com/jdimyadi/BIMRL-DBETL)
- BERA is a language for circulation and space-programme evaluation, meant for domain experts including architects, and was implemented on Solibri. EXTRACT — [Lee dissertation, Georgia Tech 2011](https://repository.gatech.edu/entities/publication/4fdfe630-63ec-4b40-8575-1b995ad50ee3), [implementation paper](https://repository.lsu.edu/construction_management_pubs/331)
- RECALL: a BIMRL rule is three blocks, CHECK (find the objects), EVALUATE (measure them), ACTION (report). I could not confirm this.

**KBimCode (Korea)**
- A script language that restates Korean Building Act sentences as explicit computable rules. It is deliberately independent of any checking tool, and was run in a tool called KBimAssess. EXTRACT — [ITcon 2016 paper 26](https://www.itcon.org/papers/2016_26.content.09121.pdf), [ISARC 2016 paper 128](https://www.iaarc.org/publications/fulltext/ISARC2016-Paper128.pdf)
- The Act's sentences refer to each other heavily, which the authors treat as a main translation problem. EXTRACT — [ITcon 2016 paper 26](https://www.itcon.org/papers/2016_26.content.09121.pdf)

**RASE (Requirement, Applicability, Selection, Exception)**
- The author marks up the regulation text itself with four tags instead of rewriting it. EXTRACT — [Hjelseth and Nisbet, CIB W78 2011](https://cumincades.scix.net/pdfs/w78-2011-Paper-45.pdf)
- A 2022 example tabulates a planning rule as tagged sections plus a metric, for instance a dwelling house with a height limit of 8.5 m. EXTRACT — [Nisbet and Ma 2022](https://discovery.ucl.ac.uk/id/eprint/10178378/1/ECPPM-2022-NNa.pdf)
- BREEAM has used it to turn requirements into computable rules. EXTRACT — [paper surfaced in the RASE search](https://discovery.ucl.ac.uk/id/eprint/10178378/1/ECPPM-2022-NNa.pdf) (the extract did not make clear which of the returned papers says this)

**LegalRuleML**
- Covers obligations, permissions, exceptions, time and legal source. Rules have a strength (strict, defeasible, defeater), and an `Override` says which of two rules wins. EXTRACT — [OASIS defeasible module](https://docs.oasis-open.org/legalruleml/legalruleml-core-spec/v1.0/csprd02/relaxng/modules/defeasible_module.rnc), [core specification](https://docs.oasis-open.org/legalruleml/legalruleml-core-spec/v1.0/legalruleml-core-spec-v1.0.html)
- It is very long-winded. In the committee's own GDPR example, the one sentence "If the controller provides information to the data subject, he is permitted to attach an icon" takes 88 lines of XML. READ (I counted) — [OASIS use case 1](https://github.com/oasis-tcs/legalruleml/blob/master/usecases/usecase1.md)

**SHACL with the BOT ontology**
- SHACL 1.0 became a W3C Recommendation in 2017. The 1.2 family is Working Drafts, so it can still change. READ — [SHACL 1.2 overview draft](https://github.com/w3c/data-shapes/blob/gh-pages/shacl12-overview/index.html)
- BOT gives ready-made words for the relations Stroom needs: zones contain, touch or intersect other zones, and contain elements. `bot:adjacentZone` is defined as symmetric. Licence CC-BY; last commit 2021. READ — [bot.ttl](https://github.com/w3c-lbd-cg/bot/blob/master/bot.ttl)
- Severity levels in the 1.2 draft are Trace, Debug, Info, Warning, Violation; Violation is the default if none is given. By default the disallowed levels include Warning and Info, so **a model with only a "preference" warning is reported as not conforming**. READ — [SHACL 1.2 Core draft](https://github.com/w3c/data-shapes/blob/gh-pages/shacl12-core/index.html). TEST: pySHACL 0.40.2 did exactly that.
- It has a published answer to "I want your pack, minus one rule". `sh:deactivated true` is written in **your own** file about an imported rule: "This makes it possible to reuse SHACL graphs developed by others even if you disagree with certain assumptions made by the original authors." It works only if the original author gave each rule a stable ID. READ — [SHACL 1.2 Core draft, deactivated](https://github.com/w3c/data-shapes/blob/gh-pages/shacl12-core/index.html)
- Papers report applying it to building rules, and that hand-writing shapes takes a lot of time. EXTRACT — [CEUR Vol-3633 paper 13](https://ceur-ws.org/Vol-3633/paper13.pdf), [Zentgraf et al. 2022](https://architektur-informatik.scix.net/pdfs/w78-2022-paper_700.pdf)

**CORENET X (Singapore)**
- Its model checker has three groups of checks: IFC schema, model quality, and selected regulatory requirements, to be expanded over time. EXTRACT — [CORENET X model checker](https://info.corenet.gov.sg/submission-portal-resource/more). I found no published rule format; what is published is the data the model must contain (IFC-SG).
- From 1 October 2026 it is mandatory for new projects of 5,000 m² and above, under a circular of 23 July 2026. EXTRACT — [URA circular DC26-08](https://www.ura.gov.sg/guidelines/circulars/dc26-08/). A trade article of September 2026 says "all new building projects"; the later official circular contradicts it. EXTRACT — [TechNode](https://technode.global/2026/09/22/nemetschek-jonathan-ng-corenet-x-ai-assisted-compliance-digital-delivery-qa/)

**CityEngine CGA**
- A CGA rule rewrites a shape into smaller shapes. It builds; it does not check. Real snippet from an Esri sample. READ (extracted from the rule package) — [Candler Building.cga inside candler.rpk](https://github.com/Esri/pyprt-examples/blob/main/data/candler.rpk)

```
@Group("Facade",3) @Order(1) @Range(min=2.5, max=5, restricted=false) @Distance
attr FloorHeight = 3.5
...
	split(y){ ~FloorHeight : Floor(mid1, mid2, mid2) }*  # split middle part into floors
...
	case scope.sx > TileWidth*3+CornerWallWidth*2:  # only for facades which are wide enough
		split(x){ CornerWallWidth : Wall ...
	else: ...
```
(lines picked from one file, in order; `...` marks what I left out)

- Useful detail: parameters declare their range, unit type, group and (sometimes) help text **in the rule file**. READ — [same file](https://github.com/Esri/pyprt-examples/blob/main/data/candler.rpk). CityEngine shows these in its settings panel. EXTRACT — [CityEngine tutorial 9](https://doc.arcgis.com/en/cityengine/latest/tutorials/tutorial-9-advanced-shape-grammar.htm)
- RECALL: `~` means "about this size, stretch to fit", `*` means repeat, and `restricted=false` makes the range a suggestion and not a limit.
- A rule package (`.rpk`) is one archive holding rule source, compiled rule and assets. Two of the three samples I opened contained readable `.cga` source. READ — [pyprt-examples data](https://github.com/Esri/pyprt-examples/tree/main/data)

### Inferences
- The brief's three layers (requirements, adapting layouts, placement) sit on a fourth, which every working format has: **shared words and measures**. OpenBimRL calls it precalculation, BIM-kit calls it methods and virtual objects, IDS and SHACL push it outside the format. A pack that says "backs onto the core" is only portable if "core" and "backs onto" mean the same thing in both architects' projects.
- Requirements and placement may not need two formats. BIM-kit used one rule language for both checking and placing. Adapting layouts do need a different one (CGA's stretch, repeat and case belong there).

### Gaps
- No real snippet for Solibri, KBimCode, BIMRL, BERA or RASE: their pages were outside this session's network settings, and Solibri rules are filled in on screen. The best to open first are ITcon 2016 paper 26 and CIB W78 2011 paper 45.
- Whether Solibri rulesets can be exchanged as an open file was not found.

## What do general rules-as-code languages teach about exceptions, sources and test cases?

### Takeaway
Four habits recur: keep the source next to each rule, date every value, treat an exception as a named override and not as a lucky ordering, and ship example cases with expected answers. PlanX adds the one closest to Stroom's sharing question: the original author marks which parts others may change, and which they must change.

### Cited Findings

**Catala (French-led language for tax and benefit law)**
- The law's text and its code sit in the same file, clause by clause. READ — [US tax code section 121 example](https://github.com/CatalaLang/catala-examples/blob/master/us_tax_code/section_121.catala_en)

```
(4)/(A) ... Paragraph (1) shall be applied by substituting "$500,000" for "$250,000" if ...

  exception
  definition gain_cap
  under condition section_121_b_2_A_condition
  consequence equals $500,000
```
(shortened; the original quotes the full paragraph above the code)

- If two rules both apply and neither is marked as an exception, Catala stops with "conflict between multiple valid consequences for assigning the same variable" and names both clauses. READ — [Catala book, conditional definitions](https://github.com/CatalaLang/catala-book/blob/main/src/en/2-2-conditionals-exceptions.md)
- If `exception` could refer to more than one base rule, it is rejected: "Try using labels to disambiguate." READ — [compiler test](https://github.com/CatalaLang/catala/blob/master/tests/exception/bad/ambiguous_unlabeled_exception.catala_en)
- The team advises against writing an in-between specification document, because the chain from the law to the code gets lost; choices of interpretation should be recorded beside the clause, by reference. READ — [Agile development with lawyers and programmers](https://github.com/CatalaLang/catala-book/blob/main/src/en/3-5-lawyers-agile.md)
- Licence Apache 2.0. READ — [LICENSE](https://github.com/CatalaLang/catala/blob/master/LICENSE.txt)

**OpenFisca (tax and benefit rules, Python)**
- Values live in plain YAML, separate from formulas. Each value is dated and can carry its own legal reference and unit. READ — [Writing parameters](https://github.com/openfisca/openfisca-doc/blob/main/source/coding-the-legislation/legislation_parameters.md)

```yaml
description: Universal income
metadata: { unit: currency }
values:
  1993-01-01: { value: 1000 }
  2010-01-01:
    value: 1500
    metadata: { reference: http://law.reference.org/universal_income }
  2020-01-01: { expected: 1700 }     # announced, not yet law
```
(reformatted)

- Lookup tables are "brackets" of threshold and rate. READ — [country template](https://github.com/openfisca/country-template/blob/main/openfisca_country_template/parameters/taxes/social_security_contribution.yaml)
- Tests are situations with expected answers in the same plain style, for example "Tenant living in a 40 sq. metres accommodation" → `housing_tax: 400`. READ — [housing_tax tests](https://github.com/openfisca/country-template/blob/main/openfisca_country_template/tests/housing_tax.yaml)
- A change to the rules is a separate "reform" applied to a **copy**; "the reference tax and benefit system won't be modified". READ — [Reforms](https://github.com/openfisca/openfisca-doc/blob/main/source/coding-the-legislation/reforms.md)
- The structure holds at scale: the French package has 4,069 YAML files in its parameters folder and 850 YAML test files. READ (I counted) — [openfisca-france](https://github.com/openfisca/openfisca-france)
- Licence AGPL-3.0. READ — [LICENSE](https://github.com/openfisca/openfisca-core/blob/main/LICENSE)

**DMN (OMG Decision Model and Notation)**
- A decision table must state what happens when several rows match. Unique: "Only a single rule can match." First: top to bottom, first match wins. Priority: highest-ranked output wins. Any: matches must agree. Collect: gather, or take sum, min, max or count. READ — [Camunda's guide to DMN hit policies](https://github.com/camunda/camunda-docs/blob/main/docs/components/best-practices/modeling/choosing-the-dmn-hit-policy.md)
- The same guide warns that First tables are "more tricky and error prone" than they look, and that Unique helps show the table is complete. READ — [same page](https://github.com/camunda/camunda-docs/blob/main/docs/components/best-practices/modeling/choosing-the-dmn-hit-policy.md)
- Real rows: `<18,>=60` → 5 extra days, `[15..30)` years of service → 2 extra days, `-` means "any", with a stated default of 0. READ — [DMN conformance kit, vacation days](https://github.com/dmn-tck/tck/blob/master/TestCases/compliance-level-3/0020-vacation-days/0020-vacation-days.dmn)
- Each model in the kit ships beside a file of inputs and expected answers (age 16, 1 year → 27 days). READ — [test file](https://github.com/dmn-tck/tck/blob/master/TestCases/compliance-level-3/0020-vacation-days/0020-vacation-days-test-01.xml)
- Rows can carry annotation columns, which do not affect the result. EXTRACT — [OMG issue DMN13-54](https://issues.omg.org/issues/DMN13-54)

**PlanX / Open Digital Planning (UK)**
- Each question has editable fields labelled "Why it matters", "Policy source" and "How it is defined?". READ — [MoreInformation.tsx](https://github.com/theopensystemslab/planx-new/blob/main/apps/editor.planx.uk/src/ui/editor/MoreInformation/MoreInformation.tsx)
- In a source template, the author sets each node to **"Allow edits"**, with instructions, and optionally **"Require edits"**. READ — [TemplatedNodeConfiguration.tsx](https://github.com/theopensystemslab/planx-new/blob/main/apps/editor.planx.uk/src/ui/editor/TemplatedNodeConfiguration.tsx)
- Local changes are stored separately and laid over the source; the local value wins. When the source is republished, each council's copy is re-merged, gets a history note quoting the source's summary, and a notice that it is ready to review and publish. The live version does not change by itself. READ — [updateTemplatedFlow service](https://github.com/theopensystemslab/planx-new/blob/main/apps/api.planx.uk/modules/flows/updateTemplatedFlow/service.ts), [migration guide](https://github.com/theopensystemslab/planx-new/blob/main/doc/how-to/how-to-migrate-an-existing-flow-to-a-template.md)
- They added this in summer 2025 because plain copying was not enough: "A copy is a one-off snapshot." Moving existing copies over afterwards took a written migration process. READ — [migration guide](https://github.com/theopensystemslab/planx-new/blob/main/doc/how-to/how-to-migrate-an-existing-flow-to-a-template.md)
- In use: live in 16 planning authorities in December 2025. EXTRACT — [MHCLG blog](https://mhclgdigital.blog.gov.uk/2025/12/19/a-year-of-transforming-englands-planning-system/). A supplier listing claims 40% fewer invalid submissions; I found no independent check. EXTRACT — [NDX listing](https://ndx.digital.cabinet-office.gov.uk/catalogue/aws/planx)
- Licence MPL-2.0. READ — [LICENSE](https://github.com/theopensystemslab/planx-new/blob/main/LICENSE.md)

### Inferences
- "House rule" exceptions should be explicit: *this rule replaces that rule, when, and why*. Order in a file is a poor way to say it.
- PlanX suggests starting with a live link between a pack and the project using it (pack ID + version + local changes), because turning copies into links later was real work.

### Gaps
- I did not read the DMN specification text or its licence section, only a vendor's guide and the open conformance kit.
- I found no independent evaluation of any of these with architects as authors.

## Which formats can express layered needs: N people → X fixtures, "backs onto the core", preference vs requirement?

### Takeaway
No single format does all three well. Decision tables (DMN) are best for "N people → X fixtures"; named relations (BIM-kit, SHACL with BOT) are best for "backs onto the core"; severity levels handle preference, but only if they change the total and not just the label. In my tests the main danger was not failing to express the rule. It was **a rule that quietly did nothing and looked like a pass**.

### Cited Findings
- TEST, IDS. "4 to 6 people: at least 2 basins" can be written as one valid IDS specification (it passes the official schema check in IfcTester 0.9.0), but only because I wrote `BasinCount` into the model first. It correctly failed the room with 4 people and 1 basin, and passed the one with 2. A room with **no people count set** was simply not listed: no warning, no "not checked". This matches the documented limits on calculated values — [IDS limitations](https://github.com/buildingSMART/IDS/blob/development/Documentation/UserManual/specifications.md)
- TEST, SHACL with SPARQL, pySHACL 0.40.2. The same rule with a lookup table passed silently twice when it should have failed:
  1. With the table inside the rule file, the room that should fail **passed silently**, because the query looks at the building data, not at the rule file.
  2. With the table copied into the building data, it failed correctly.
  3. With **no basins at all**, it passed again, because my query matched nothing. That is an authoring mistake, and the tool gave no hint of it.
- On point 1: SHACL 1.0 let a tool optionally offer access to the rule file from a query; the 1.2 draft removes that option. READ — [SHACL 1.0](https://github.com/w3c/data-shapes/blob/gh-pages/shacl/index.html), [SHACL 1.2 SPARQL draft, change list](https://github.com/w3c/data-shapes/blob/gh-pages/shacl12-sparql/index.html)
- TEST, SHACL. "Prefer the bathroom to back onto the core" was easy: a `bot:adjacentZone` link to a core, count at least 1, severity Warning. Switching it off from a second file with `sh:deactivated` worked. The adjacency link itself had to be supplied by me.
- BIM-kit meets the same "matched nothing" problem and makes the caller choose the score. READ — [ModelChecker.cs](https://github.com/vjirgale/bimkit/blob/main/ModelCheckService/ModelCheckPackage/ModelChecker.cs)

### Inferences
- A result needs at least four states: **pass, fail, does not apply, could not check** (with the missing input named, such as "no people count"). That follows from Stroom's own principle of never showing a green tick that a wrong value could produce.
- Preference must affect scoring. BIM-kit records the level but its generator ignores it. SHACL reports a preference as non-conformance by default. Both blur what an architect means by "prefer".

### Gaps
- My tests used a handful of made-up rooms and invented numbers. They show how the formats behave, not how often this happens in practice.
- I found no AEC format with a worked way to say how strongly one preference outweighs another.

## Why do these formats succeed or fail with architects as authors?

### Takeaway
The repeated complaints are closed rules you cannot see into, templates you can tune but not extend, and the slow work of interpreting text into logic. The numbers below are real but thin: most are from paper summaries, and most measure how many rules *could* be encoded, not whether architects *would* write them. I found no controlled study of practising architects authoring building rules.

### Cited Findings
- **Adoption is low.** A 2020 study surveyed 60 industry participants and found essentially no meaningful uptake; people thought adoption feasible and desirable if a human stays in charge. EXTRACT — [Beach, Hippolyte and Rezgui 2020](https://orca.cardiff.ac.uk/id/eprint/132143/)
- A 2023 study (18 interviews, 20 experts, eight countries) says automated checking is still not broadly used, and names 12 factors that drive adoption. EXTRACT — [Zou et al. 2023](https://discovery.ucl.ac.uk/10165736/1/2023-JME-Lessons%20Learned%20on%20Adopting%20Automated%20Compliance1%20Checking%20in%20AEC%20Industry-A%20Global%20Study_Zou.pdf)
- **Interpretation is expensive.** From experience with Singapore's earlier ePlanCheck, interpreting a rule can take up to 30% of the time to implement it. This is the authors' estimate, not a measurement. EXTRACT — [Solihin and Eastman 2016](https://itcon.org/papers/2016_24.content.02464.pdf). They add that large written documentation did not stop knowledge being lost along the way. EXTRACT — [2015 version](https://cumincades.scix.net/pdfs/w78-2015-paper-071.pdf)
- **Black boxes.** Commercial tools "mainly follow a black-box approach"; tools that need programming cannot be adapted by the user. EXTRACT — [Preidel and Borrmann, ITcon 2016](https://itcon.org/papers/2016_25.content.01707.pdf). These authors were arguing for their own visual language.
- **Template ceiling.** Rule templates "only cover a limited number of objects, relationships and algorithms". EXTRACT — [UCL paper on multi-representation of building rules](https://discovery.ucl.ac.uk/id/eprint/10156069/1/156_A%20multi-representation%20method%20of%20building%20rules%20for%20automatic%20code%20compliance%20checking.pdf)
- **Most requirements are simple.** In one hospital study, about 70% of requirements were class 1 (the simplest), 28% class 2, and 2% class 3 or 4. EXTRACT — [healthcare rule study](https://research.hud.ac.uk/media/assets/document/schools/artdesignandarchitecture/research/idl/leanandbimabstracts/7-SolimanJrFormoso.pdf), using [Solihin and Eastman's classes](https://structurae.net/en/literature/journal-article/classification-of-rules-for-automated-bim-rule-checking-development). Sample size not seen.
- **Decision tables get part of the way.** For German railway guidelines, BPMN plus DMN could represent 68% of the rules relevant to the digital model; across guideline subsets the range was 37% to 75% of 943 checkable rules. EXTRACT — [Häußler, Esser and Borrmann 2021](https://www.x-mol.com/paper/1322268559043432448). I could not confirm how the 68% is calculated.
- **Some requirements are subjective** and need a person's judgement; one UK programme recommends automating the objective ones and only assisting with the rest. EXTRACT — [CDBB project summary](https://www.cdbb.cam.ac.uk/node/115)
- **Naming breaks rules.** In a reported case, a mechanical room failed because it was not labelled as one, so public-space rules were applied. EXTRACT — [ENR](https://enr.com/articles/8456-making-the-case-for-automated-bim-review?page=10)
- **Vendor-only figure, do not rely on it:** "10 to 20 percent of initial setup cost per year" for rule upkeep, with no study cited. EXTRACT, and the extract did not say which of the site's pages carries it — [archparse](https://archparse.com/knowledge/what_are_automated_code_compliance_verification_tools_and_how_do_they_work.php)

### Inferences
- If the 70% figure holds elsewhere, a small rule form (applies to / measure / limit / level) would cover most of the *requirements* layer. It says nothing about layouts or placement.
- The naming failure applies directly to Stroom, where a room is what someone tagged it. A pack needs to show which of its words did not match the project.

### Gaps
- No measured hours per rule, error rates or upkeep cost from an independent source.
- I did not find why DesignCheck or SMARTcodes ended. Singapore's earlier system is reported as discontinued, without a confirmed reason.
- The search for user studies returned software-engineering work, not architecture.

## Can IDS or another open standard be used directly for spatial layout rules, and under what licence?

### Takeaway
No. IDS cannot measure, count or test adjacency, and its rules forbid adding private extensions. It could be a later **export** for the simplest checks. No open standard I found covers layouts and placement at all, so Stroom would need its own small format, borrowing words from IFC and BOT.

### Cited Findings
- Missing from IDS for this use: geometry, calculated values, totals, uniqueness, counts, and data outside the model. READ — [IDS limitations](https://github.com/buildingSMART/IDS/blob/development/Documentation/UserManual/specifications.md). Adjacency is not among its six relations, which cover containment, grouping, nesting and openings. READ — [part-of facet](https://github.com/buildingSMART/IDS/blob/development/Documentation/UserManual/partof-facet.md)
- It cannot be stretched: "No proprietary extensions are allowed." READ — [developer guide](https://github.com/buildingSMART/IDS/blob/development/Documentation/ImplementersDocumentation/developer-guide.md)

| Item | Licence | Level |
|---|---|---|
| IDS schema and documentation | CC BY-ND 4.0 (share, but no modified versions) | READ — [LICENSE](https://github.com/buildingSMART/IDS/blob/development/LICENSE.md) |
| IDS examples and tests | CC BY-SA 4.0 | READ — same |
| IDS Audit Tool (.NET) | MIT | READ — [repo](https://github.com/buildingSMART/IDS-Audit-tool) |
| IfcTester (Python) | LGPL-3.0-or-later | READ — [pyproject](https://github.com/IfcOpenShell/IfcOpenShell/blob/v0.9.0/src/ifctester/pyproject.toml) |
| That Open `components` 3.6.1 (JavaScript) | MIT | READ — [package](https://github.com/ThatOpen/engine_components/blob/main/packages/core/package.json) |
| BOT ontology | CC BY 1.0 | READ — [bot.ttl](https://github.com/w3c-lbd-cg/bot/blob/master/bot.ttl) |
| SHACL specifications | W3C Software and Document Licence | READ — [LICENSE](https://github.com/w3c/data-shapes/blob/gh-pages/LICENSE.md) |
| DMN conformance kit | Apache 2.0 | READ — [repo](https://github.com/dmn-tck/tck) |

- The JavaScript IDS checker is not ready to rely on. Its own comments say Attribute, Classification and PartOf facets are not fully supported and "match nothing", and by default an object that matches **any** applicability facet counts, although the standard requires **all**. READ — [IDSSpecifications source](https://github.com/ThatOpen/engine_components/blob/main/packages/core/src/openbim/IDSSpecifications/index.ts)

### Inferences
- Writing one's own format is not reinventing something that exists: the parts exist, the combination does not. BIM-kit is the nearest, but it lacks sources, status, versions, exceptions and tests, and compiles rules to code.

### Gaps
- Whether buildingSMART plans geometry in a later IDS was not found.

## What this means for Stroom's rule format

Limited to what the evidence above supports. Items marked *suggestion* are mine.

**Adopt nothing whole. Write a small JSON format of Stroom's own.** Borrow these:

| Need | Borrow from | What exactly |
|---|---|---|
| Basic shape | IDS, OpenBimRL, BIM-kit | Applies-to, then must-be-true, plus a plain sentence for people |
| "N people → X fixtures" | DMN | A table that must say what happens if two rows match; default to "only one may match" |
| "Backs onto the core" | BIM-kit, BOT | A short, fixed list of named relations and measures, coded and tested in Stroom |
| Preference vs requirement | BIM-kit, SHACL | A level on each rule, but one that changes the score |
| Source | OpenFisca, PlanX, Catala | Source on **every value**, plus "why it matters" and "how it is measured" |
| Status and versions | bSDD, IDS | Draft → published (frozen) → retired; a new major version when any pass or fail could change |
| "Your pack, minus one rule" | SHACL, PlanX | Stable rule IDs; local changes kept in a separate layer; author marks "may change" and "must fill in" |
| Exceptions | Catala, LegalRuleML | "Replaces rule X, when, because"; two clashing rules are shown as a conflict, never settled silently |
| Trust | IDS tests, OpenFisca, DMN kit | Each pack ships example rooms with expected results |
| Settings panel | CGA | Range, unit, group and help text declared with each parameter |

**Avoid:**
- **Rules that contain code.** BIM-kit compiles its rules; Stroom's security policy blocks `eval` and `new Function`. A pack should be plain data that Stroom reads, naming measures Stroom already has. This also makes a stranger's pack safe to open.
- **A pass that means "nothing was checked".** Report pass, fail, does not apply, could not check. My SHACL and IDS tests both hid a missing input.
- **Exceptions by order in the file.**
- **LegalRuleML and SHACL as the authoring format.** One is far too long-winded; the other is easy to get silently wrong. SHACL's words and its "deactivate" idea are still worth taking.
- **Editing the IDS schema.** The licence forbids modified versions and the standard forbids extensions.

**On the three-layer frame.** Evidence supports adding a base layer, *words and measures* (what counts as "bathroom", "core", "backs onto", "people using it"). It also suggests layers 1 and 3 can share one rule form, since BIM-kit used one for both. Layer 2, layouts that adapt, needs its own form; of these formats only CGA addresses it, and CGA records no sources or requirements.

**Sketch of one rule** (*suggestion*; numbers are placeholders, not from any code):

```json
{ "id": "bath.basins", "says": "Enough basins for the people sharing the room",
  "appliesTo": { "use": "Bath" }, "needs": ["people"],
  "measure": "count:basin", "atLeast": { "table": "basinsByPeople", "by": "people" },
  "level": "requirement", "mayChange": true,
  "why": "...", "source": { "text": "...", "clause": "...", "status": "recalled, to verify" } }

"tables": { "basinsByPeople": { "match": "one", "rows": [ { "people": [1,3], "is": 1 }, { "people": [4,6], "is": 2 } ] } }
"tests":  [ { "room": { "use": "Bath", "people": 4, "basin": 1 }, "expect": "fail" },
            { "room": { "use": "Bath", "basin": 1 },              "expect": "could not check: people" } ]
```

**Smallest useful experiment** (*suggestion*): the owner's bathroom example, as one pack file with one table rule, one "prefer to back onto the core" rule and four test rooms, including one with no people count and one with no basins. It needs a people count on a room, which the brief says Stroom lacks; IFC already has a name for it (`OccupancyNumberPeak`). Success means the four results come out right **and** a second person can change one row without help.

**Not settled by this evidence:** whether architects would write rules like this themselves, how to weigh one preference against another, and how a pack should describe a layout that stretches or swaps.
