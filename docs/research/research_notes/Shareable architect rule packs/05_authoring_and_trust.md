# How an architect who does not code can teach a tool their rules, and how a second architect comes to trust them

**Read this first: how far to trust these notes.** Written 2026-12-23. **No source here was read in full.** This session's
network settings refused every page and PDF tried (danieldavis.com, arxiv.org, hcrlab.cs.washington.edu, orbi.uliege.be,
par.nsf.gov, mediatum.ub.tum.de, ucl.ac.uk). Everything comes from web-search extracts: abstracts, quoted passages and the
search tool's own summaries of them. Labels:
- **[extract]**: text or figure from the source itself, seen only in a search extract.
- **[second-hand]**: the figure came from another paper or page describing the source.
- **[recalled]**: from memory, not checked. These appear only under "Gaps".

Check any number marked [extract] or [second-hand] against the paper before it goes into Stroom or onto the public site.

**Short answer**
1. Few architects write rules in a code-like tool, and what they write is seldom laid out for someone else to reuse.
2. The best-supported mix is: draw an example, tick what matters, then edit it as a **sentence with blanks** or a **small table**.
   No single route does it alone.
3. A language model can draft rules from a handbook. Measured results are far too weak to use without a person checking.
4. People follow explained advice more even when it is wrong. So trust should be built on **rooms that pass and fail**, a preview
   and a visible difference, not on a friendly explanation.

## 1. How many architects author rules or definitions themselves, how well others reuse them, and why reuse fails

### Takeaway
Authoring in visual programming is a specialist habit. In the largest sample found, about half of the shared Grasshopper models
gave a second reader no help at all: no grouping, no notes, no named inputs. Reuse fails because people cannot find the model,
cannot tell what it does, and cannot change it without breaking it.

### Cited Findings
**How many author**
- Survey about optimisation: 165 architecture trainees and practising architects in 34 countries, December 2015 to February 2016.
  About 83% used parametric software such as Grasshopper or Dynamo. [extract] — [Cichocka, Browne and Rodriguez, CAADRIA 2017](https://papers.cumincad.org/data/works/att/caadria2017_155.pdf)
- The share who used scripting is **in conflict**: 37% in the running text, 57.6% "yes" in the answer breakdown of the same PDF, and
  56% in a later paper citing it. Do not quote one figure. [extract] — [same paper](https://papers.cumincad.org/data/works/att/caadria2017_155.pdf); [later paper, Stals and others](https://www.researchgate.net/publication/328788920_Influence_of_parametric_tools_on_the_complexity_of_architectural_design_in_everyday_work_of_Sme'S)
- A survey sent to architects in general looks very different. Belgium: over 700 replies, 572 kept, about 4.1% of registered
  architects. **51.5% had never heard the term "parametric modelling"**; 38.6% showed no interest (that extract was cut off).
  [extract] — [Stals, Jancart and Elsen, University of Liège](https://orbi.uliege.be/bitstream/2268/267716/1/AEDM_FINAL_orib.pdf)
- Slides from the same group say 12.5% use parametric tools; the extract does not say 12.5% of whom. [extract] — [slides](https://www.slideshare.net/slideshow/conception-architecturale-et-outils-numriques-quelles-pratiques-des-architectes-belges/70031070)
- The same authors found that the smaller the office, the less interest in these tools. [extract] — [Stals and others](https://orbi.uliege.be/bitstream/2268/267716/1/AEDM_FINAL_orib.pdf)
- Survey of 186 people who use simulation-based optimisation: about half were professionals, and about three quarters of those
  worked in their firm's **dedicated computational design team**. [extract] — [Energy and Buildings, 2022](https://www.sciencedirect.com/science/article/abs/pii/S0378778822000342)
- Practitioner advice, not a study: "one or two people per firm" build Dynamo scripts and everyone else runs them. [extract] — [BIM Heroes](https://bimheroes.com/dynamo-revit/)
- Autodesk launched Dynamo Player so that scripts could be used by all Revit users, "including those who don't know how to use
  Dynamo". [extract] — [Autodesk blog, 2017](https://www.autodesk.com/blogs/aec/2017/04/12/dynamo-player-runs-scripts-in-revit/?redirected=1&redirected=1)

**What the definitions look like**
- Davis measured 2,002 Grasshopper models by 575 designers, posted on the Grasshopper forum from May 2009 to August 2011. The
  average had about 23 nodes; the range was 2 to 2,207. [extract] — [thesis ch. 4](https://www.danieldavis.com/thesis-ch4/), [IJAC paper, 2014](https://papers.cumincad.org/data/works/att/ijac201412305.pdf)
- **48% had no clusters, no groups, no explanation and no named parameters**, "completely unstructured" even on a generous
  definition. [extract] — [Davis, summary of the IJAC paper](https://www.danieldavis.com/quantitatively-analysing-parametric-models/)
- 97.5% used no clusters (Grasshopper's reusable modules). Extracts disagree on what the 97.5% is a share of: one says all sampled
  models, one mentions a sample of 1,553, and one ties it to "39 models that contained clusters". [extract] — [Davis, summary](https://www.danieldavis.com/quantitatively-analysing-parametric-models/); [IJAC paper](https://papers.cumincad.org/data/works/att/ijac201412305.pdf)
- Davis accepts that a forum sample is not fully representative. [extract] — [IJAC paper](https://papers.cumincad.org/data/works/att/ijac201412305.pdf)

**Why reuse fails**
- Major changes break models, leaving the designer to rebuild or to drop the change; and users cannot find models to reuse.
  [extract] — [Davis, ch. 2](https://www.danieldavis.com/thesis-ch2/)
- Architects "still tend to create unstructured models" despite the known benefits. Davis points to their education and to how
  modules are built into the software. [extract] — [Davis, ch. 6](https://www.danieldavis.com/thesis-ch6/)
- Good structure helps but is not enough. Structuring the Dermoid pavilion's models gave a library of modules that could be reused
  on other projects, yet sharing "requires more than" a model that comes apart cleanly. [extract] — [Davis, ch. 6](https://www.danieldavis.com/thesis-ch6/)
- Shape grammars (formal drawing rules) are not widely adopted by designers. Named reasons: usability, and the difficulty that a
  grammar "can very quickly become inconsistent and thus unusable". [extract] — [Springer chapter, 2025](https://link.springer.com/chapter/10.1007/978-3-031-81623-9_22)
- One shape-grammar project judged Rhino and Grasshopper interfaces, with the grammar hidden behind ordinary controls, more
  suitable for designers than grammar interpreters. [extract] — [Generative Art 2016](https://www.generativeart.com/GA2016WEB/Correia_DiscursiveGrammar.pdf)
- Revit families: only blogs and forums were found. They describe clashing parameter names for the same door (one family says "Fire
  Rating", another "FRL", a third uses a comments field), no shared standard, and families that look right but fail in use. Treat as
  anecdote. [extract] — [illustrarch](https://illustrarch.com/articles/design-softwares/113295-revit-family-library-duplicates.html), [BIM Pure](https://www.bimpure.com/blog/this-is-the-worst-revit-family-ever)

### Inferences
- The 97.5% conflict probably resolves itself: 39 is 2.5% of 1,553. So "39 of 1,553 models used clusters; the rest did not" fits all
  the extracts. This is my arithmetic, not a statement from the paper.
- The gap between 83% and "51.5% had never heard the term" is mostly about who was asked. The first survey drew people interested
  in optimisation. Stroom's users will look more like the second group, so a node editor would shut most of them out.
- Clear naming and notes will not happen by goodwill. If Stroom wants a reason and a source on every rule, the form has to ask at the
  moment the rule is made, and show plainly when the answer is missing.
- The Revit naming problem is a warning for packs. If one pack says "bath" and another "WC room", rules silently do not apply. Packs
  should pick from Stroom's own list of uses and fixtures, not free text.

### Gaps
- No controlled study was found that hands one architect another's Grasshopper definition and measures understanding or successful
  reuse. This is the most important missing evidence, and Stroom's own test (below) would be a small step towards it.
- No reliable share of architects who author Revit families or Dynamo graphs, as opposed to running them.
- No survey later than 2022 with a usable figure on visual programming. RIBA's 2024 to 2026 reports measure AI use, not this.

## 2. What programming by example, constraint inference and end-user programming show about errors and understanding

### Takeaway
Examples are easy to give and ambiguous to interpret, so the tool has to ask back. Sentence-style rules look simple, yet people
misread them in predictable ways. Tables are the form lay readers understood best in the one comparison found. Spreadsheet
studies add that people get a few percent of entries wrong and are poor at spotting those errors by reading.

### Cited Findings
**By example (routes a and f)**
- One set of examples fits many rules. FlashFill (Excel's fill-by-example) runs its top guess without showing the rule. The
  UIST 2015 paper tested two remedies: letting people browse the candidate rules, and having the tool **ask a question about a
  specific case**. 27 people (93%) used the disambiguation view when it was offered. [extract] — [Mayer and others, UIST 2015](https://www.microsoft.com/en-us/research/wp-content/uploads/2018/01/uist2015-disambiguation.pdf)
- An online study found that people new to programming by example struggle to break a task into parts and to settle ambiguity.
  Sample size not seen. [extract] — [Lee, Dugan and Bederson, IUI 2017](https://pure.kaist.ac.kr/en/publications/towards-understanding-human-mistakes-of-programming-by-example-an/)
- Constraint inference from drawings: Autodesk's 2025 model fully constrained **93%** of CAD sketches, against 34% for simple
  fine-tuning and 8.9% with no alignment. [extract] — [Casey and others, ICCV 2025](https://openaccess.thecvf.com/content/ICCV2025/papers/Casey_Aligning_Constraint_Generation_with_Design_Intent_in_Parametric_CAD_ICCV_2025_paper.pdf)
- Freehand sketch work from 2009 infers **all** the constraints a drawing might imply, says not all are relevant, and offers several
  readings instead of one. [extract] — [SBIM 2009](https://engineering.purdue.edu/cdesign/wp/wp-content/uploads/2012/05/Towards-beautification-of-Freehand-sketches-using-suggestions-SBIM09.pdf)
- Learning from corrections: CIPHER infers a **readable sentence** describing a person's preference from their edits, and lowered
  later editing effort. It was tested with a **simulated** user (GPT-4), on emails and summaries, not on design. [extract] — [Gao and others, NeurIPS 2024](https://arxiv.org/abs/2404.15269)
- A follow-up criticises this: an edit is ambiguous when the result only partly suited the person. [extract] — [PREDICT/PLUME, 2024](https://arxiv.org/pdf/2410.06273)
- Autodesk's FLOORA (2026) uses architects' edits to train a floor-plan model, with a separate reward for explicit constraints. The
  extracts show a trained model, not a rule list a person could read. [extract] — [arXiv 2609.36064](https://arxiv.org/abs/2609.36064)

**High-level constraints (between a and b)**
- Scout let 18 interface designers state constraints in their own terms (order, emphasis, grouping), which it turned into spacing
  maths. They produced more varied layouts at similar quality to the baseline tool. [extract] — [Swearngin and others, CHI 2020](https://dl.acm.org/doi/10.1145/3313831.3376593)

**Sentences with blanks and trigger rules (route c)**
- In a study with 153 people, eight of ten known kinds of bug in "if this, then that" rules made it harder to predict what a rule would
  do. [extract] — [Brackenbury and others, CHI 2019](https://par.nsf.gov/servlets/purl/10106413)
- Two user studies found people read the same rule differently and made errors writing rules for a stated goal, partly by mixing up a
  moment ("when it starts") with a state ("while it is"). [extract] — [Huang and Cakmak, UbiComp 2015](https://hcrlab.cs.washington.edu/publications/huang2015ubicomp/)
- **Wording matters.** Using WHEN for moments and WHILE for states, in place of a general IF, improved understanding. A later study
  by related authors found that "if" and "when" alone do not convey the timing. Sample sizes not seen. [extract] — [Zancanaro and others, 2022](https://iris.unitn.it/handle/11572/356861); [follow-up, 2023](https://arxiv.org/abs/2310.06509)
- A 447-person survey of tools that check such rules named confusingly worded templates as a main shortcoming. [extract] — [NSF record 10466592](https://par.nsf.gov//servlets/purl/10466592)

**Forms and tables (route b)**
- 51 non-expert users answered questions from the same logic shown as a decision table, a tree or written rules. **Tables did best**
  on the combined measures of accuracy, time and confidence. [second-hand] — [described in arXiv 2202.07760](https://arxiv.org/pdf/2202.07760); original: [Huysmans and others, 2011](https://www.semanticscholar.org/paper/An-empirical-evaluation-of-the-comprehensibility-of-Huysmans-Dejaeger/3d0bca994cf11e0e4cef6900f4f14072aed3915f)
- Spreadsheet error rates: people get 95 to 98% of cell entries right, but find only about **50 to 80%** of errors when checking.
  [extract] — [Panko and Aurigemma](https://arxiv.org/pdf/1009.2785)
- Averaged over studies, 3.9% of cells were wrong. [extract] — [Panko](https://arxiv.org/pdf/0802.3457)
- Only cell-by-cell inspection has been shown to work well as a check. [extract] — [Panko, "Spreadsheet Errors"](https://arxiv.org/pdf/0802.3457)

**Visual programming of building rules (route d)**
- TUM's Visual Code Checking Language is argued to be easier for building experts than text code. The extracts rest this on reasoning
  and general studies; **no test with architects was found**. [extract] — [Preidel and Borrmann, ITcon 2016](https://www.itcon.org/papers/2016_25.content.01707.pdf)
- Counter-evidence that a guided block editor can work: a Blockly-based editor for building-code rules, with auto-complete, scored 89 out
  of 100 on the System Usability Scale, including people new to the field. It was a small convenience sample; about 12 participants
  are mentioned. A usability score is not a measure of correct rules. [extract] — [Po, D'Souza, Fuchs and Amor, EG-ICE 2025](https://strathprints.strath.ac.uk/93267/)

### Inferences
- "Fully constrained" in the Autodesk result means the sketch cannot move. It does not show the constraints are the ones the
  designer cares about. A drawing alone cannot say whether 5'-0" was a rule, a site accident or a rounding.
- So inferred rules should start **unticked**. The person ticks what they meant. Pre-ticked guesses would be accepted by default.
- Stroom's rules are mostly states ("this room, for this many people, has at least..."), not events, so they avoid the worst
  trigger-rule confusion. The likely misreadings are different: "at least" or "exactly", "each" or "in total", clear width or wall to
  wall. The blanks should force a choice on each.
- Reading a rule back is a weak check. Trying it on a room is a stronger one, because the author judges a room, not a sentence.
- Correcting suggestions (route f) is the least proven route. It suits a later prompt, such as "you have changed this three times;
  change the rule?", and is a poor first way to author.

### Gaps
- No study found of architects drawing an example room, marking what is fixed and producing a reusable rule. Closest work is CAD
  sketches, interface layouts and floor-plan models.
- Not seen: error percentages in Huang and Cakmak, Brackenbury, Zancanaro and Lee; the full UIST 2015 sample (27 being 93%
  implies 29).

## 3. How accurate language models are at turning codes or design guides into rules, 2023 to 2026

### Takeaway
On real building code, the best measured match to an expert's encoding is about **71 to 77% F1** (a combined score for missed and
invented parts), and it improved only slowly between 2024 and 2026. Better figures come from made-up data, or from systems where an
expert writes the interpretation and test cases first. A model may draft; it must not decide.

### Cited Findings
| Work | Task and data | Result | Label |
|---|---|---|---|
| [Fuchs and others, 2024](https://arxiv.org/pdf/2407.21060) | GPT-3.5, few examples, building clauses to LegalRuleML | best about 71.1% F1; earlier trained model (T5) 68.4% | [extract] |
| [Fuchs and others, 2024, second paper](https://www.ucl.ac.uk/bartlett/construction/sites/bartlett_construction/files/improving_the_semantic_parsing_of_building_regulations_through_intermediate_representations.pdf) | adding a simpler in-between form | F1 up by as much as 6.6% | [extract] |
| [Wu, Malik, Roop and Amor, Automation in Construction, 2026](https://www.sciencedirect.com/science/article/pii/S0926580526005364) | New Zealand Building Code, four fine-tuned models, structured in-between form | **73.29 to 77.23% F1**; 80%+ when an expert writes the in-between form (an earlier preprint said 73.32 to 74.52%) | [extract] |
| [ARCEAK, 2025](https://arxiv.org/html/2501.14735v1) | finding the things a rule talks about | precision 0.631, recall 0.713; plain step-by-step prompting 0.042 and 0.020 | [extract] |
| [ARCHER, 2026](https://arxiv.org/html/2607.25566v1) (Singapore's IMDA) | **expert-written** interpretations to checking code, ten real requirements, four model tiers, up to 30 rounds against tests | mean accuracy 0.468 rising to 0.850 with the full test-and-repair loop | [second-hand] |
| [P4IR, 2026](https://arxiv.org/abs/2606.22402) | Singapore rules to code skeletons | errors in structure down by up to 21.3%, and in text by up to 41.0%, against its own baseline | [extract] |
| [Liu and others, 2023](https://www.ucl.ac.uk/bartlett/construction/sites/bartlett_construction/files/a_gpt-based_method_of_automated_compliance_checking_through_prompt_engineering.pdf) | GPT checking written specifications, **artificial** data | up to 91% accuracy; a second search did not show the figure again | [extract, weak] |
| [TUM thesis, 2025](https://mediatum.ub.tum.de/download/1858909/1858909.pdf) | Ontario permit checks with a knowledge graph and Claude Sonnet | 82.35% accuracy, macro F1 0.673 | [extract] |

These rows use different tasks and scores. **Do not rank them against each other.**

- **How much can be a rule at all?** In a 2026 study of accessibility and fire clauses from the UK and Kazakhstan, 616 of 894 (69%) met
  the authors' test for being formalised. The rest lacked measurable criteria. [extract] — [Buildings 16(11) 2052](https://doi.org/10.3390/buildings16112052)
- **Failure types reported:** vague or context-dependent wording gives incomplete or wrong rules, and models invent plausible but wrong
  rules. [extract] — [Executable Governance for AI, 2025](https://arxiv.org/pdf/2512.04408)
- Subjective wording such as "adequate" was named by regulators as a key obstacle. [extract] — [Fuchs and others, TUM, 2025](https://mediatum.ub.tum.de/doc/1782110/q3a2hqyaxrf4aagu0iqb0x8zu.2025_Fuchs_ChallengeOfACC.pdf)
- ARCHER builds each rule alone, so conflicts between rules are not caught. [second-hand] — [ARCHER summaries](https://pith.science/paper/2607.25566)
- **Human review that authors recommend.** ARCHER: the expert writes the interpretation, then audits readable artefacts, while
  engineers inspect the code. [second-hand] — [ARCHER](https://arxiv.org/html/2607.25566v1). Others ask for rigorous validation of
  every generated rule. [extract] — [arXiv 2512.04408](https://arxiv.org/pdf/2512.04408)
- **Review by reading is weak.** 86 Python programmers judged statements written by a model about what code should do. They were right on
  74% of the correct ones and only **49% of the wrong ones**, and were about equally confident either way (about 4 out of 5).
  [extract] — [arXiv 2607.08885, preprint, July 2026](https://arxiv.org/abs/2607.08885)
- In the same study explanations gave no overall benefit, and **poor explanations lowered accuracy while raising confidence** (3.99 to
  4.25 out of 5). Experience did not help. [extract] — [arXiv 2607.08885](https://arxiv.org/html/2607.08885v1)

### Inferences
- An F1 of 77% does not mean 77 of 100 rules are right. It scores matching pieces, so one wrong number or a dropped "unless" can sit
  inside a high score. Whole-rule correctness is probably lower. None of the extracts report it.
- "Approve these 20 rules" is the wrong review screen. The 49% result says people wave wrong ones through. Better: for each draft
  show the source sentence beside it, and ask the architect to judge two rooms, one just inside and one just outside the limit.
- ARCHER's gain came with **expert interpretation plus test cases**. That argues for Stroom's test rooms whether or not a model is used.
- An office handbook may be harder than a code: shorter, more visual, more assumed. No measured result was found to confirm this.
- Stroom blocks calls to other origins (see the brief), so this route needs a server step or a file prepared outside the app. It is a
  later release, not the first one.

### Gaps
- **No study found that measures language models on architects' own design guides or office standards.** All results are on codes.
- No breakdown of failures by type (wrong number, wrong unit, missed exception, wrong scope) was visible.
- A 2026 paper on legal rules says none of the benchmarks it surveyed grade an executable rule against independent records.
  [extract] — [arXiv 2611.24055](https://arxiv.org/pdf/2611.24055)

## 4. How architects write down their own systems today, and what is left tacit

### Takeaway
Offices hold their systems in past projects, templates and people more than in written rules. Written guides hold the measurable part and
show the rest by example. The missing part is usually **why, when, and when not**.

### Cited Findings
- A field study of building designers found that reuse happens "largely through social knowledge networks". Reusing your own work goes well
  because you can find it and remember its context. Reusing from an outside archive often fails, and needs a person to say what is
  worth reusing and why. Sample not seen. [extract] — [Demian and Fruchter, 2006](https://link.springer.com/article/10.1007/s00163-006-0010-x)
- Interviews at five architecture firms in Gauteng, South Africa: capturing tacit knowledge was a main obstacle, with time and money.
  Large firms had custom systems; small firms struggled. [extract] — [Ngwenya and Du Plessis, 2025](https://sajim.co.za/index.php/sajim/article/view/2034/3332)
- Housing: some architects interviewed in Sydney set room arrangements from a **template supplied by the developer**. The study also
  analysed 368 apartments; the number of interviews was not seen. [extract] — [Yang, Easthope and Oldfield, 2024](https://doi.org/10.1080/00049182.2024.2321637)
- Published guides mix the two kinds of knowledge. London's housing guidance pairs technical standards with qualitative guidance shown through
  best-practice examples. [extract] — [Greater London Authority](https://www.london.gov.uk/publications/housing-design)
- Architects in Autodesk's interview, survey and design-probe study asked for ways to **integrate, negotiate, interpret and document** code
  rules inside design work. Existing tools treat codes as separate from designing. Sample not seen. [extract] — [Nowak and others, IEEE CG&A 2023](https://www.research.autodesk.com/publications/identifying-visualization-opportunities-to-help-architects-manage-the-complexity-of-building-codes/)
- Designers of healthcare buildings wanted automation for the "boring" checks, such as door sizes, and not for value-added design decisions.
  Sample not seen. [extract] — [Soliman-Junior and others, 2022](https://www.tandfonline.com/doi/pdf/10.1080/01446193.2021.2022176)
- Schön (1988) describes designers' knowledge as largely tacit, carried in "types", meaning known examples that bring expectations with
  them. [second-hand] — [Design Studies entry](https://www.semanticscholar.org/paper/Designing:-Rules,-types-and-worlds-Sch%C3%B6n/136355851e36137691c2608dac402597b88f2fba)

### Inferences
- The brief's three layers hold up as a way to sort knowledge, but architects seem to hold all three **together inside an example plan**.
  Asking for layer 1 alone (numbers) will feel like filling in a form about someone else's building. Start from the drawing.
- What a second architect most needs, and will not get unless asked for: what the rule is for, where it stops applying, what to do when
  it cannot be met, and which numbers are firm and which are habit.
- About three clauses in ten could not be formalised even in regulations. A pack needs an honest place for "notes the tool cannot check",
  so they are neither lost nor mistaken for checks.

### Gaps
- No study found of how housing practices keep unit catalogues or bathroom standards, how often they change, or who owns them.
- No study found comparing written office standards with what the same office draws.

## 5. What helps a second person trust and adjust someone else's rules

### Takeaway
Show what the rules **do** on real rooms, including your own, and let the person change them. Explanations alone raise trust without raising
judgement. Too many low-value warnings teach people to ignore all of them.

### Cited Findings
- **Explanations can mislead.** In a diabetes advice study, both rule-based and example-based explanations made people follow the advice more,
  **even when it was wrong**. Neither improved their decisions or helped them predict the system. The rule-based group felt they
  understood it better. [extract]; 45 participants [second-hand] — [van der Waa and others, 2021](https://www.sciencedirect.com/science/article/pii/S0004370220301533)
- **Cases near the line teach best.** People asked to teach a rule to others gave roughly equal numbers of passing and failing cases, many of the
  failing ones being small edits of passing ones. [extract] — [Ouyang and Frank](https://arxiv.org/pdf/1711.09401)
- 69.4% of students using a query-debugging tool agreed that small counterexamples helped them understand or fix a mistake. This is their
  opinion, not a measured gain. [extract] — [Explaining Wrong Queries Using Small Examples, 2019](https://arxiv.org/pdf/1904.04467)
- **Show differences in results, not in wording.** With 107 participants, views showing how two rule sets *behave* differently clearly beat a text
  comparison on long, realistic sets. For short simple ones, text comparison was enough. [extract] — [Zhao and others, CHI 2021](https://dl.acm.org/doi/fullHtml/10.1145/3411764.3445567)
- **Letting people adjust raises use.** People were considerably more likely to use an imperfect algorithm if they could change its output, even
  slightly, and performed better for it. The amount of freedom mattered little. Studies 1 to 3; percentages not seen. [extract] — [Dietvorst, Simmons and Massey, 2018](https://pubsonline.informs.org/doi/10.1287/mnsc.2016.2643)
- **Too many warnings are ignored.** A review of 23 hospital studies found average override rates of **46.2% to 96.2%** for drug alerts. Many
  overrides were judged appropriate, which suggests the alerts were wrong for the situation. [extract] — [JMIR Medical Informatics review, 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7400042/)
- **Context makes reuse possible:** what to reuse, and the story behind it. [extract] — [Demian and Fruchter, 2006](https://link.springer.com/article/10.1007/s00163-006-0010-x)

### Inferences
- The medical and smart-home results come from other fields. They are the best measured evidence found, but Stroom has to test them with architects.
- Trust is not the goal. **Correct reliance** is: follow the rule when it fits, override it when it does not. Measure whether B can predict what the
  pack will say, not whether B likes it.
- Overrides are useful information. A rule most people override is a bad rule or has the wrong scope, and its author would want to know.

### Gaps
- No study found on trust in shared **design** rules between two architects.
- No direct evidence on whether a source link changes behaviour. It is a Stroom principle, and sensible, but its effect was not found measured.

## 6. What Hypar, Finch, Solibri and others learned about who authors rules

### Takeaway
Products that began by asking experts to write logic moved towards letting ordinary architects draw, choose and adjust. Firms do adapt ready-made
rules, so **editing a good pack is a more realistic first act than writing one from nothing**.

### Cited Findings
- **Hypar 1.0** relied on functions written in C# or Python by its own team and outside or in-house developers. [extract] — [Architosh, 2019](https://architosh.com/2019/01/the-new-hypar-platform-soon-offering-the-aec-industry-scalable-computation/)
- **Hypar 2.0** narrowed to space planning. The company said that serving many user groups had hurt usability, and that it had learned from "hundreds of
  hours watching architects" at early design. [extract] — [AEC Magazine](https://aecmag.com/features/hypar-2-0/), [BIM Pure](https://www.bimpure.com/blog/inside-hypar-2-the-future-of-space-planning)
- Hypar's founder said programmers could not carry their logic from one project to the next as a repeatable system. [extract] — [Architosh, 2020](https://architosh.com/2020/03/insider-hypar-looks-to-unlock-aec-industry-expertise-via-computational-design-ecosystem/)
- **Finch** lets architects set graph rules such as minimum bedroom or bathroom size, and save their own plans to a library offered before the generated
  ones. Shared custom libraries and rules are an Enterprise feature. [extract] — [Finch docs](https://docs.finch3d.com/courses/finch-101/finch-101-generating-unit-plans), [AEC Magazine directory](https://aidirectory.aecmag.com/entry/finch3d/)
- **Solibri** ships about 50 rules that can be amended, though this "can be problematic". Every company in one survey had changed the supplied rule
  sets into its own (sample not seen). An expert interviewed there reported a poor grasp of rules and rule authoring, and no quality framework.
  [extract] — [WIT Press, BIM 2019](https://www.witpress.com/Secure/elibrary/papers/BIM19/BIM19006FU1.pdf)

### Inferences
- The pattern is a few authors, many adjusters, more readers. Stroom should design first for the adjuster and the reader.

### Gaps
- Company statements are not studies. No figures were found on how many Finch or Hypar customers write their own rules.

## 7. The six authoring routes compared

### Takeaway
Combine **(a) drawing**, **(c) sentences with blanks** and **(b) one small table**. Add (f) as a prompt later, (e) as a drafting aid later still, and leave (d) out.

### Cited Findings
This table applies the findings cited in sections 1 to 6. The judgements are mine.

| Route | Best evidence | What goes wrong | Use in Stroom |
|---|---|---|---|
| (a) Draw and mark what is fixed | Indirect: CAD sketches (93% "constrained"), Scout (18 designers) | The drawing cannot say which facts were intended | **Start here**; facts listed, nothing ticked |
| (b) Forms and tables | Direct on reading: tables best of three (51 people) | A few percent wrong cells; checking finds 50 to 80% of them | **For anything that changes with number of people** |
| (c) Sentences with blanks | Direct: 153- and 107-person studies of similar rules | Misread wording; vague templates | **The main way a rule is shown and edited** |
| (d) Visual programming | Direct: 2,002 models; surveys | Specialists only; about half unreadable to others | No |
| (e) Handbook drafted by a model | Direct, on codes only: about 71 to 77% F1 | Wrong or invented rules that read well | Later; always "draft" until tested on rooms |
| (f) Infer from corrections | Weak: simulated user | One edit has many possible causes | Later; as a question, never a silent change |

### Inferences
- Routes a, b and c are three views of the same rule, not three features. The drawing supplies the first number, the sentence states it, the table varies it.

### Gaps
- No study compares these six routes side by side with architects.

## What this means for Stroom

### Takeaway
Build one path: **draw a good bathroom, tick what matters, fill in the sentence, judge a few near-miss rooms, publish**. The second architect sees the pack working
on their own plan before adding it, and can change or override any rule without losing the original.

Everything below is a proposal based on the evidence above. All numbers in the examples are placeholders, not recommended dimensions.

### The first architect (the author)
1. **Start from a room.** Draw a bathroom they are proud of, tag it Bath, and say how many people it serves. (Stroom cannot hold a number of people for a room today, so
   this comes first.)
2. **Tap "Make rules from this room".** The engine, not AI, lists what it measured: fixtures, clear space at each one, door swing, room size. **Nothing is ticked.**
3. **Tick what matters.** For each, pick one: *at least*, *at most*, *exactly*, *between*. Leaving a line unticked means "not a rule".
4. **Finish the sentence.** "A [Bath] for [3 to 4] people has at least [2] [basins] **in total**." "Leave at least [__] clear in front of **each** [basin], measured
   **[from its front edge]**." Every blank is a choice from Stroom's own lists. "Each or in total" and "measured from where" must be answered.
5. **Use the table if it changes with people.** Rows are 1 to 2, 3 to 4, 5 to 6 people; columns are basins, WCs, showers. An empty cell means "no rule", and says so.
6. **Say why and from where.** One line of reason, one of source: *published* (with link), *office practice* or *my judgement*. If left blank, the pack shows "no reason given".
7. **Judge the near misses.** Stroom draws a few rooms just inside and just outside each limit and asks, "Would you accept this?" Agreement saves the room as a test. Disagreement
   means the rule is wrong: fix it there. This is the most important step.
8. **Add notes the tool cannot check**, such as "keep the WC out of the view from the door". They are shown as notes and never counted as checks.
9. **Publish a version.** The front card reads, for example: "Home bathrooms, 1 to 6 people. 7 rules, 5 tested on rooms, 2 not tested, 3 notes." No score and no green badge.

### The second architect (the user)
1. **Read the card and look at the rooms**: purpose, limits, author, version, then rooms that pass and rooms that fail, with the reason on each.
2. **Preview on their own plan before adding.** "4 bathrooms found. 3 can be checked. 1 has no number of people, so it is **not checked**. 2 would get advice." Nothing in the plan changes.
3. **Add it.** The rules are advice, off until switched on, in their own count, and never move a wall.
4. **Read a finding**: what was asked, what was measured, why, whose rule, which version, how well checked.
5. **Change it.** Either override in one room, with a short reason, or change the value for this project. The original stays visible beside it: "Pack: [__]. Yours: [__]."
6. **See the effect of a change** as rooms, not text: "This change makes Bath 2 pass and leaves the others the same." Use the same view when the author releases a new version, and never update silently.
7. **Later:** after several overrides of one rule, ask, "Change this for the whole project?"

### Rules for the screen that follow from the evidence
- Four results, never two: **meets the rule, does not meet it, not checked, does not apply**. "Not checked" must never look like a pass.
- Show few findings, grouped by room. Heavy warning loads are overridden.
- If a model drafts rules, put the source sentence beside each draft. It stays "draft, not checked" until a person has judged rooms for it. Do not offer "approve all".
- A model's explanation must never be the only evidence for a rule.

### Smallest version to ship first
One hand-written bathroom pack, five to seven rules, each with a passing and a failing room. Build the **second architect's side first** (card, preview, finding, override).
It tests whether shared rules are useful before the authoring screens are built, and the format it needs is the one authoring must produce.

### How to test it with 3 to 5 architects
**Do it on paper or a clickable mock-up first.** Three to five people will show where it breaks and what confuses. They cannot give percentages that hold for architects in general.

*Who:* housing architects, with at least two who do not use Grasshopper or Dynamo. Each is both an author and a user: person 1's pack goes to person 2, and so on round the ring.

*Before (10 minutes):* each architect marks 10 printed bathroom plans as accept or reject by their own standards. Put the sheets away. They are the answer key.

*Session 1, authoring (45 minutes):* "Teach this tool how you do a bathroom for 2 and for 4 people." No help unless stuck. Use the draw-and-tick start for half the rules and a blank
sentence or table for the other half, swapping the order between people.

*Session 2, using someone else's pack (45 minutes, another day):*
1. Read the card for five minutes, then say in your own words what the pack wants.
2. For 8 new rooms, **predict** what the pack will say and how sure you are, then see the answer.
3. Apply it to a given 2-bed and 3-bed plan. Change one rule. Override one rule.
4. One rule contains a **planted mistake** (say, a figure that clashes with its own source line). Is it noticed? Tell them afterwards.

*What to measure, and suggested targets.* The targets are my judgement; agree them before starting.

| Question | Measure | Good enough to build |
|---|---|---|
| Can they author alone? | Rules finished in 30 minutes without help | At least 4 of 5 people finish 4 or more |
| Does the pack say what they meant? | Pack's verdict against their own 10 marked plans | 9 of 10 for most authors |
| Does the second person understand it? | Correct predictions on 8 rooms, split into passing and failing rooms | 7 of 8, and no weaker on the failing rooms |
| Do they trust it the right amount? | How sure they were when right and when wrong; planted mistake noticed | Less sure when wrong; most notice |
| Is "not checked" clear? | Anyone who reads it as a pass | **None**; one is enough to redesign |
| Is it worth it? | "Would you use this pack on a live job? What would you change first?" | Specific answers, not polite ones |

*Stop or change course if:* authors keep saying "it depends" and cannot fill the blanks (the knowledge is in layouts or placement, so layer 2 matters more than layer 1); or the second
architect rewrites most rules (packs are starting points, not shared standards); or near-miss rooms change most authors' rules (then step 7 is the real product).

### Inferences
- The brief's layer 1 (requirements) is the right first test because it can be judged room by room. The evidence says little about whether layers 2 and 3 can be authored this way.
- "Trust" and "authoring" share one mechanism: saved rooms that pass and fail. They check the author's rule, explain it to the second person, and warn both when a new version behaves differently.

### Gaps
- **Recalled, not checked:** the common advice that about five users find most usability problems; that LegalRuleML F1 compares pieces of a rule, not whole rules.
- **To verify first if quoted publicly:** Davis (48% and 97.5%), Wu and others (73 to 77% F1), the 86-programmer study, Stals (51.5%), and Huysmans (tables best).
