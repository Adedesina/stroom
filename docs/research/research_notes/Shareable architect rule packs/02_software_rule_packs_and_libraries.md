# Software rule packs: how rule sets are shared, and which libraries could run them in Stroom

Checked 2026-12-23. How each claim was checked:
- **[read]** I read the source text (mostly the project's own docs in its GitHub repository).
- **[tested]** I ran it. Tests ran in Chrome 159 with Stroom's exact Content-Security-Policy (copied from `vercel.json`), in `/tmp/claude-0/s/122595840053/scratchpad/libtest`. Nothing was installed in the Stroom repository.
- **[npm]** npm registry metadata, or the published package itself.
- **[extract]** seen only as a search result extract. eslint.org, semgrep.dev and help.figma.com are blocked in this session; ESLint's docs were read from GitHub instead.
- **[recalled]** from memory, not checked.

---

# Part A. Patterns for sharing rule sets

## A1. What does a rule set look like, and how do sets extend, override and conflict?

### Takeaway
Every mature system has the same parts: rules with a stable id, a severity the user can change without touching the rule, an ordered list of sets to build on, and local changes applied last. They differ most on conflicts, where there are four strategies: last one wins, one kind always wins, any disagreement is an error, and everything runs.

### Cited findings

| System | A rule looks like | Building on a set | Changing one rule | When two sets disagree |
|---|---|---|---|---|
| ESLint 10 (10.17.0, 2026-12-11) | Code plus a `meta` block: type, docs, messages, options schema, default options | `extends: [configA, configB]` | `"rule-id": "warn"` changes only the severity and keeps the options | Later object wins |
| Stylelint 18 (18.3.0, 2026-12-23) | Named rule with an option, plus optional `message`, `url`, `severity` | `extends`, one or many | Restate the rule; `null` turns it off | Later item wins |
| Spectral (CLI 6.17.1, 2026-11-06) | YAML/JSON data: `description`, `message`, `severity`, `given` (where to look), `then` (function and options) | `extends`: file, URL or npm package | `rule-id: warn`, or redefine some fields | Later wins; overriding a rule that does not exist is an error |
| Semgrep | YAML data: `id`, `message`, `severity`, patterns, `metadata` (source URL, confidence, impact) | Not established | Not established | Not established |
| OPA/Rego, Conftest | Logic: `deny contains msg if {...}` | Bundles, pulled from a URL, git or an OCI registry | No severity override found; `exception` rules exempt named rules | `deny` messages add up. A single-valued rule with two values is an error |
| Cedar (4.16.0, 2026-12-16) | `permit` or `forbid` with `when` / `unless` | Templates with slots | Edit the policy | `forbid` always beats `permit` |
| CUE | Data and constraints in one language | Unification (`&`) | Only by filling in a default | Order never matters; disagreement is an error |
| JSON Schema | Data | `allOf` | Not possible with `allOf` | All must hold |

**ESLint** [read]
- When several config objects name the same rule, the later one takes precedence. Giving only a severity keeps the earlier options, so `["error","never"]` followed by `"warn"` gives `["warn","never"]` — [ESLint, configure rules](https://github.com/eslint/eslint/blob/main/docs/src/use/configure/rules.md)
- A shareable config is just an npm package that exports a config object or array; anything after `extends` overrides it — [ESLint, shareable configs](https://github.com/eslint/eslint/blob/main/docs/src/extend/shareable-configs.md)
- `meta` separates `problem`, `suggestion` and `layout` rules, holds message templates, and has a schema so that invalid options are rejected — [ESLint, custom rules](https://github.com/eslint/eslint/blob/main/docs/src/extend/custom-rules.md)
- A visual config inspector exists for understanding what a layered config does — [ESLint config-inspector](https://github.com/eslint/config-inspector)

**Stylelint** [read]
- "Each item in the array taking precedence over the previous item." The user can replace a rule's message, link and severity without changing its logic — [Stylelint, configure](https://github.com/stylelint/stylelint/blob/main/docs/user-guide/configure.md)

**Spectral** [read]: the closest match to a rule pack made of plain data
- Example rule: `given: $.paths[*]~`, `then: {function: pattern, functionOptions: {match: ...}}` — [Spectral, rulesets](https://github.com/stoplightio/spectral/blob/develop/docs/getting-started/3-rulesets.md)
- Setting a severity on an unknown rule throws `Cannot extend non-existing rule`, so a typo cannot silently do nothing — [Spectral source, mergers/rules.ts](https://github.com/stoplightio/spectral/blob/develop/packages/core/src/ruleset/mergers/rules.ts)
- With several extended rulesets, a later one replaces a same-named rule from an earlier one, with no warning. A set can also be extended with a severity such as `off`, which brings its rules in switched off — [Spectral source, ruleset.ts](https://github.com/stoplightio/spectral/blob/develop/packages/core/src/ruleset/ruleset.ts)
- `overrides` can target one file, or one element inside a file. Where several match, the last wins. Trap: overrides inside an extended ruleset are ignored — [Spectral, overrides](https://github.com/stoplightio/spectral/blob/develop/docs/guides/4d-overrides.md)

**Semgrep** [read, one rule only]
- The rule `eval-detected` carries `metadata.source-rule-url`, `references`, `likelihood`, `impact` and `confidence`, next to `severity` — [semgrep-rules, eval-detected.yaml](https://github.com/semgrep/semgrep-rules/blob/develop/python/lang/security/audit/eval-detected.yaml)

**OPA and Conftest** [read]
- Conftest collects `deny`, `violation` and `warn` rules, each adding a message — [Conftest docs](https://github.com/open-policy-agent/conftest/blob/master/docs/index.md)
- Rules that produce conflicting single values cause an error — [OPA, policy language](https://github.com/open-policy-agent/opa/blob/main/docs/docs/policy-language.md)
- A bundle can declare which namespaces ("roots") it owns. Overlap is checked inside one bundle but not across bundles, and OPA advises combining sets centrally — [OPA, bundles](https://github.com/open-policy-agent/opa/blob/main/docs/docs/management-bundles/index.md)

**Cedar** [read]
- "Forbid overrides permit" lets a reader understand each `forbid` on its own, as a guardrail nothing else can cross. A policy that errors is skipped and reported in the diagnostics — [Cedar, authorization](https://github.com/cedar-policy/cedar-docs/blob/main/docs/collections/_auth/authorization.md)
- Policies are checked against a schema before use, which catches misspelled attribute names and wrong types — [Cedar, validation](https://github.com/cedar-policy/cedar-docs/blob/main/docs/collections/_policies/validation.md)
- A template-linked policy changes at once when its template changes — [Cedar, templates](https://github.com/cedar-policy/cedar-docs/blob/main/docs/collections/_policies/templates.md)

**CUE and JSON Schema** [read]
- In CUE "the order in which configurations are combined is unimportant", and all occurrences of a field must not conflict — [CUE tour](https://github.com/cue-lang/cuelang.org/blob/master/hugo/content/en/docs/tour/basics/order-irrelevance/index.md)
- `allOf` cannot "extend" a schema in the object-oriented sense; data must satisfy every part — [JSON Schema docs](https://github.com/json-schema-org/website/blob/main/pages/understanding-json-schema/reference/combining.md)

**Tables have named conflict policies too** [extract]
- DMN decision tables declare a "hit policy". *Unique*: only one row may match. *First*: top to bottom. *Any*: overlapping rows must agree. *Collect*: all matching rows count. Camunda warns that *First* tables are harder to reason about than they look — [Camunda, hit policy](https://docs.camunda.io/docs/components/modeler/dmn/decision-table-hit-policy/), [Camunda, choosing one](https://docs.camunda.io/docs/components/best-practices/modeling/choosing-the-dmn-hit-policy/)

### Inferences
- **Last wins** suits taste and thresholds. **Everything runs** suits checks. **Error on disagreement** suits facts that must have one value. Stroom needs all three, in different places.
- CUE and `allOf` can only tighten. They suit code minimums and are poor for "use this architect's pack but relax one number".
- Cedar's live-linked templates are the wrong default for Stroom: a finished project would change by itself.
- Cedar's skip-on-error is risky for Stroom unless the skipped rule is shown as "could not check".

### Gaps
- How Semgrep combines several rulesets, or overrides a severity, was not confirmed: its docs site is blocked here.
- Current OPA, Conftest, CUE and Semgrep version numbers were not checked.

---

## A2. How is a waiver with a reason recorded?

### Takeaway
The good pattern is a waiver tied to one rule and one place, with a required reason, counted separately, and flagged when it is no longer needed.

### Cited findings
- **ESLint** takes a description after `--` in a disable comment, and its docs say to document the reason [read] — [ESLint, configure rules](https://github.com/eslint/eslint/blob/main/docs/src/use/configure/rules.md)
- **Stylelint** can report disables with no description, disables that are no longer needed, and disables not limited to a named rule [read] — [Stylelint, configure](https://github.com/stylelint/stylelint/blob/main/docs/user-guide/configure.md)
- **Stylelint** lets a rule set `reportDisables`, which disallows opting out of that rule [read] — [same page](https://github.com/stylelint/stylelint/blob/main/docs/user-guide/configure.md)
- **Conftest** reports exceptions as their own tally: `2 tests, 1 passed, 0 warnings, 0 failures, 1 exception` [read] — [Conftest, exceptions](https://github.com/open-policy-agent/conftest/blob/master/docs/exceptions.md)
- **ESLint bulk suppressions** record existing problems in a file when a new rule is switched on. New problems still show, and leftover suppressions are reported once the problem is fixed [read] — [ESLint, suppressions](https://github.com/eslint/eslint/blob/main/docs/src/use/suppressions.md)
- **Semgrep** still produces an ignored finding, with its state set to Ignored. Its platform offers reasons: false positive, acceptable risk, no time to fix [extract] — [Semgrep, ignoring code](https://docs.semgrep.dev/ignoring-files-folders-code)

### Inferences
- A waived rule must never look like a passed rule. Conftest's separate count is the one to copy.
- Bulk suppressions answer a real Stroom case: applying a pack to a half-finished plan without 40 warnings at once.

---

## A3. How are versions pinned, and what counts as a breaking change to a rule?

### Takeaway
Pin an exact version **and** a content hash, and keep the pack inside the project. ESLint and Stylelint define a breaking change by its effect on the user, "you will see new problems", not by what changed in the code.

### Cited findings
- **ESLint's policy** [read] — [ESLint README](https://github.com/eslint/eslint/blob/main/README.md#semantic-versioning-policy)
  - *Patch*: a rule fix that reports **fewer** errors.
  - *Minor*: a fix that reports **more** errors, a new rule, a deprecation, or a recommended set that gets strictly **looser**.
  - *Major*: the recommended set may report **new** errors, or a new option reports more by default.
  - It recommends `~` ranges, because any minor version may report more errors.
- **Stylelint's policy** is nearly identical [read] — [Stylelint, semantic versioning](https://github.com/stylelint/stylelint/blob/main/docs/about/semantic-versioning.md)
- **Real example**: ESLint 10 added three rules to `eslint:recommended`. The migration guide lists each breaking change with a "To address" line and a link to the discussion [read] — [Migrate to v10](https://github.com/eslint/eslint/blob/main/docs/src/use/migrate-to-10.0.0.md)
- **Retiring a rule**: ESLint records a message, a replacement rule, `deprecatedSince` and `availableUntil` [read] — [ESLint, rule deprecation](https://github.com/eslint/eslint/blob/main/docs/src/extend/rule-deprecation.md)
- **npm lockfile** describes the exact tree so later installs are identical, and stores a `sha512` or `sha1` integrity hash per package [read] — [npm, package-lock.json](https://github.com/npm/cli/blob/latest/docs/lib/content/configuring-npm/package-lock-json.md)
- **CUE** needs no lock file. A version is an immutable snapshot, and minimal version selection does not change when newer versions are released [read] — [CUE modules reference](https://github.com/cue-lang/cuelang.org/blob/master/hugo/content/en/docs/reference/modules/index.md)
- **OPA bundles** carry a `revision` (the example is a git commit) and can be signed with a hash per file. If verification fails, OPA keeps the old bundle [read] — [OPA, bundles](https://github.com/open-policy-agent/opa/blob/main/docs/docs/management-bundles/index.md)
- **Spectral** allows a pinned URL such as `https://unpkg.com/example-spectral-ruleset@0.2.0` [read] — [Spectral, sharing rulesets](https://github.com/stoplightio/spectral/blob/develop/docs/guides/7-sharing-rulesets.md)

### Inferences
- Stroom's `connect-src 'self'` blocks loading packs from other sites, so a pack has to arrive as an imported file or from Stroom's own server. That favours storing the full pack in the project, which also solves "a finished project must not change".
- Stroom's state is a replay of ops. Adding, updating or overriding a pack should be an op that records id, version and hash. An old branch then replays with its old rules.
- For planning rules, treat any changed number as major. A smaller minimum still changes what the architect is promising.

---

## A4. How are rules tested?

### Takeaway
Each rule ships with examples that must pass and examples that must fail. This is the cheapest trust signal a pack can carry.

### Cited findings
- **ESLint RuleTester** takes a `valid` list and an `invalid` list, with the expected errors for each invalid case [read] — [ESLint, Node.js API](https://github.com/eslint/eslint/blob/main/docs/src/integrate/nodejs-api.md#ruletester)
- **Semgrep** puts a sample file beside the rule. `ruleid:` marks a line that must be caught and `ok:` one that must not [read] — [eval-detected.py](https://github.com/semgrep/semgrep-rules/blob/develop/python/lang/security/audit/eval-detected.py). `todoruleid` and `todook` record known gaps without failing [extract] — [Semgrep, testing rules](https://docs.semgrep.dev/writing-rules/testing-rules)
- **OPA** runs rules named `test_...` against sample input and can print the exact expression and values that failed [read] — [OPA, policy testing](https://github.com/open-policy-agent/opa/blob/main/docs/docs/policy-testing.md)

### Inferences
- For Stroom, an example is a tiny plan: "this bathroom passes, this one fails with this message". The same examples can double as the pack's preview pictures and as lines in `/tests.html`.
- Semgrep's `todo` markers match Stroom's "recalled, to verify" status.

---

## A5. What do design systems teach?

### Takeaway
Name values once and point to them, and let the user review updates instead of receiving them silently.

### Cited findings
**W3C Design Tokens** (community group report, first stable version 2025-10-28)
- Stable release confirmed [extract] — [W3C community group](https://www.w3.org/community/design-tokens/2025/10/28/design-tokens-specification-reaches-first-stable-version/)
- A token can be an alias of another, written `{colors.blue}` [read] — [Format, aliases](https://github.com/design-tokens/community-group/blob/main/technical-reports/format/aliases.md)
- A group can `$extends` another. The same path overrides, different paths merge, an override replaces the whole token, and circular chains are invalid [read] — [Format, groups](https://github.com/design-tokens/community-group/blob/main/technical-reports/format/groups.md)
- `$deprecated` can hold an explanation. Tools **must** keep `$extensions` data they do not understand [read] — [Format, design token](https://github.com/design-tokens/community-group/blob/main/technical-reports/format/design-token.md)
- The resolver combines *sets* and *modifiers* (light/dark, small/large) in a stated order. The last wins, and aliases resolve only at the end [read] — [Resolver, resolution logic](https://github.com/design-tokens/community-group/blob/main/technical-reports/resolver/resolution-logic.md)
- It advises that modifiers should not touch the same tokens, so order does not matter [read] — [Resolver, terminology](https://github.com/design-tokens/community-group/blob/main/technical-reports/resolver/terminology.md)

**Figma** (all [extract]; the help site is blocked here)
- Published library changes show as a badge, and people with edit access review and accept them — [Figma, review library updates](https://help.figma.com/hc/en-us/articles/360039234193)
- Figma tries to keep overrides on a swap, but two help pages differ on how much is kept. Forum users report overrides lost on nested instances — [Figma, component properties](https://help.figma.com/hc/en-us/articles/5579474826519), [forum thread](https://forum.figma.com/t/swap-library-reset-overrides/83777)

### Inferences
- "Resolve aliases last" is powerful for packs: change `door.clear` once and every rule that points to it follows.
- Modifiers fit variants such as "2-bed / 3-bed" or "standard / accessible".
- Figma's lost overrides show the cost of matching by position. Stroom should key overrides to stable rule ids.

### Gaps
- Figma details on accepting updates one at a time, detaching, and property types were not confirmed.

---

# Part B. Libraries that could run user-written rules in Stroom

## B1. Which expression languages work under Stroom's security policy?

### Takeaway
**`@marcbachmann/cel-js` is the best fit found.** It runs under the policy, has no dependencies, checks a rule before running it, points at the exact error, refuses to guess when a fact is missing, and can be taught units. Its main risk is a single maintainer who has shipped eight major versions in about 18 months.

### Cited findings
Size is my minified and gzipped test bundle [tested]. Version, date and licence are from [npm].

| Library | Version, date, licence | Size | Under Stroom's policy | Missing fact | Which facts a rule reads |
|---|---|---|---|---|---|
| [@marcbachmann/cel-js](https://www.npmjs.com/package/@marcbachmann/cel-js) | 8.0.1, 2026-12-23, MIT | 24 kB | Works | Error | Yes, from the syntax tree |
| [@bufbuild/cel](https://www.npmjs.com/package/@bufbuild/cel) | 0.6.2, 2026-11-04, Apache-2.0 | 70 kB | Works | Returns an error value | Yes, from the syntax tree |
| [feelin](https://www.npmjs.com/package/feelin) (FEEL, the DMN language) | 8.7.0, 2026-12-16, MIT | 60 kB | Works | `null` plus a warning with position | Yes, from the syntax tree |
| [mathjs](https://www.npmjs.com/package/mathjs) | 15.3.0, 2026-11-23, Apache-2.0 | 192 kB | Works | Threw in the case I could read | Yes, from the syntax tree |
| [jsonata](https://www.npmjs.com/package/jsonata) | 2.3.3, 2026-12-10, MIT | 30 kB | Works | `undefined` | Yes, from the syntax tree |
| [json-logic-js](https://www.npmjs.com/package/json-logic-js) | 2.0.5, 2024-07-09, MIT | 2 kB | Works | **Silently answers** | Yes, built in (`uses_data`) |
| [json-logic-engine](https://www.npmjs.com/package/json-logic-engine) | 5.0.10, 2026-12-17, MIT | 12 kB | Partly: `run()` works, `build()` is blocked | Not tested | Not tested |
| [json-rules-engine](https://www.npmjs.com/package/json-rules-engine) | 7.3.1, 2025-02-20, ISC | 24 kB | Works | Not tested | Conditions are plain data |
| [expr-eval-fork](https://www.npmjs.com/package/expr-eval-fork) | 3.0.3, 2026-02-02, MIT | 8 kB | Works except `toJSFunction` | **Silently answers** | Yes, built in (`variables()`) |
| [cel-js](https://www.npmjs.com/package/cel-js) | 0.8.2, 2025-07-11, MIT | 46 kB | Works | Error | Not tested |
| [filtrex](https://www.npmjs.com/package/filtrex) | 3.1.0, 2024-10-14, MIT | 8 kB | **Blocked** (uses `new Function`) | n/a | n/a |
| [expr-eval](https://www.npmjs.com/package/expr-eval) | 2.0.2, 2019-09-28, MIT | n/a | Do not use (security) | n/a | n/a |

**The missing-fact test matters most for Stroom** [tested]. The rule was "at most 2 basins", on a room whose basin count was not known:
- `json-logic-js` answered **true**, a green tick for something never checked.
- `expr-eval-fork` answered false, but **true** once the rule was written the other way round ("not fewer than 2").
- Both CEL libraries reported an error, and `feelin` returned `null` with a warning, both ways round.

**CEL, `@marcbachmann/cel-js`** [tested]
- *Errors*: `No such key: basinz` with a caret under the word, found before running.
- *Units*: I declared `Length` and `Area` types. `width >= ft(5) + mm(100)` worked, while `width >= area` and `width >= 5` were rejected before running.
- *Speed*: 100,000 checks of that rule took 29 to 35 ms, so running on drag is realistic.
- *Limits*: built-in caps on expression size stopped an oversized list.
- *Trap*: whole numbers and decimals are different types, so `room.area / 2` fails with `no such overload: double / int`. Registering four mixed operators fixed it. Architects would hit this at once, so the fix must ship with it.
- *No bundler needed*: its 14 files (about 161 kB unminified) import only each other, so they could be vendored as they are. I checked the imports but did not load it unbundled.
- *Risks*: one npm maintainer, and majors 1.0 (2025-06-13) to 8.0 (2026-07-07) [npm]. Its README says both "most of the CEL spec" and "full CEL spec coverage" [read] — [README](https://github.com/marcbachmann/cel-js)

**CEL, `@bufbuild/cel`**: labelled "Status: Beta" [read] — [cel-es README](https://github.com/bufbuild/cel-es). It has seven npm maintainers [npm]. I found no type-check function in its exports [tested].

**FEEL, `feelin`** [tested]: accepts names with spaces (`number of basins >= 2`) and ranges such as `[5..6]`, which suit table cells. It is tested against the DMN standard's test kit [read] — [feelin, DMN TCK](https://github.com/nikku/feelin/blob/main/docs/DMN_TCK.md). It has no unit types that I found, and was slower: about 335 ms for 10,000 parse-and-run calls.

**mathjs** [tested]: the only one with real units built in (`5 ft + 2 inch` converts to `1574.8 mm`). Comparing a bare number with a length throws, but the message is long and technical. It took 512 ms per 100,000 checks.

**json-rules-engine** [tested]: the best "why" output. A failure returns the fact's actual value, the required value, the operator and the result.

**Tables**
- No expression library above has a built-in table type. A table can be a function or plain data.
- [`@gorules/zen-engine-wasm`](https://www.npmjs.com/package/@gorules/zen-engine-wasm) (0.23.1, 2026-03-17, MIT, 464 kB gzipped WASM) works under the policy [tested], but its README says "Experimental" and "supports only expressions", so no decision tables in the browser [npm].
- [`dmn-js`](https://www.npmjs.com/package/dmn-js) (18.2.0, 2026-12-17) is a DMN table editor. Its licence requires a visible bpmn.io watermark that must not be removed or covered [read] — [licence](https://github.com/bpmn-io/dmn-js/blob/main/LICENSE)
- `dmn-eval-js` is not on npm under that name (404) [npm].

**Security advisories** [tested with `npm audit`, 2026-12-23]
- `expr-eval` up to 2.0.2 is **critical**, including code execution — [GHSA-jc85-fpwf-qm7x](https://github.com/advisories/GHSA-jc85-fpwf-qm7x), [GHSA-q9v2-7m5w-4693](https://github.com/advisories/GHSA-q9v2-7m5w-4693). `expr-eval-fork` 3.0.3 came back clean.
- `cel-js` is flagged **high** through a dependency on `lodash-es` — [GHSA-r5fr-rjxr-66jc](https://github.com/advisories/GHSA-r5fr-rjxr-66jc)
- No advisories for the other libraries tested. `dmn-js` and the OPA SDK were not audited.

### Inferences
- A plain true/false cannot explain itself. "Has 1 basin, needs 2" is only possible if the comparison is stored as data (fact, operator, required value) and the expression only works out the required value.

### Gaps
- Speeds are from one machine and are only indicative.
- CEL conformance results were not compared.

---

## B2. Which schema validators work without eval?

### Takeaway
Use **`@cfworker/json-schema`** if the pack format should be a standard JSON Schema that other tools can read, or **valibot** for the smallest size and clearest messages. Ajv as normally used is blocked.

### Cited findings

| Library | Version, date | Size | Under Stroom's policy [tested] |
|---|---|---|---|
| [@cfworker/json-schema](https://www.npmjs.com/package/@cfworker/json-schema) | 4.1.9, 2026-12-17 | 6.5 kB | Works, no violations; errors say where and which keyword |
| [valibot](https://www.npmjs.com/package/valibot) | 1.6.0, 2026-12-04 | 1.4 kB | Works, no violations; readable messages |
| [zod](https://www.npmjs.com/package/zod) | 4.6.7, 2026-10-12 | 27 kB | Works; set `jitless: true` or it triggers a policy violation while probing |
| [typebox](https://www.npmjs.com/package/typebox) | 1.4.12, 2026-12-22 | 42 kB | Works by falling back, but triggers a violation |
| [@hyperjump/json-schema](https://www.npmjs.com/package/@hyperjump/json-schema) | 1.18.1, 2026-11-14 | 17 kB | Works only after I replaced its Node file modules; errors are terse |
| [ajv](https://www.npmjs.com/package/ajv) | 8.20.0, 2026-04-24 | 38 kB | **Blocked** |

- All six are MIT [npm].
- Ajv's docs say the browser policy must include `unsafe-eval`, or schemas must be compiled ahead of time into a file. They also warn that untrusted schemas increase security risk [read] — [Ajv, security](https://github.com/ajv-validator/ajv/blob/master/docs/security.md)

### Inferences
- Ajv's ahead-of-time file would work, since Stroom's pack schema is fixed, but it adds a build step the project avoids.
- zod can also export JSON Schema [tested], if one definition should serve both uses.

---

## B3. Which sandboxes could run untrusted code?

### Takeaway
None is needed if packs are data. If packs ever need real code, such as a layout generator, **QuickJS in WASM** is the one that worked.

### Cited findings
- **QuickJS** ([quickjs-emscripten-core](https://www.npmjs.com/package/quickjs-emscripten-core) 0.32.0, 2026-02-16, MIT; 231 kB gzipped WASM plus 15 kB) [tested]
  - It worked under the policy and loaded in 11 to 43 ms.
  - It stopped an endless loop at about 103 ms with a 100 ms limit.
  - Code inside could not see `fetch` or `document`.
  - The README says it "has not been audited" and to expect breaking changes [read] — [README](https://github.com/justjake/quickjs-emscripten)
- **SES / Endo** ([ses](https://www.npmjs.com/package/ses) 2.4.1, 2026-12-11, Apache-2.0): `lockdown()` ran, but running code in a compartment was **blocked** by the policy [tested]. The README mentions a precompiled form for places without eval, which I did not test — [SES README](https://github.com/endojs/endo/blob/master/packages/ses/README.md)
- **OPA in WASM** ([opa-wasm](https://www.npmjs.com/package/@open-policy-agent/opa-wasm) 1.10.0, 2024-11-08, Apache-2.0): runs policies already compiled to WASM, so authors would need the `opa` command-line tool. Its README says "Work in Progress" [read] — [npm-opa-wasm](https://github.com/open-policy-agent/npm-opa-wasm). Not tested.
- **Cedar in WASM** ([cedar-wasm](https://www.npmjs.com/package/@cedar-policy/cedar-wasm) 4.16.0, Apache-2.0): works, and names the rule that decided the result [tested]. But it is 1.46 MB gzipped and built for allow/deny questions.
- **Web Workers** are not a sandbox alone: a worker can still use the network and browser storage. Their value is that a stuck one can be stopped [recalled]. Stroom's policy already allows them (`worker-src 'self' blob:`).

---

# What this means for Stroom's rule packs

All of this section is inference from the evidence above.

## Patterns to copy

| Need | Copy | How it would look in Stroom |
|---|---|---|
| Rule as data | Spectral | A pack is a JSON file, never code. Importing one cannot run anything |
| Provenance | Semgrep metadata, OPA annotations | Keep today's `text`, `source`, `status`; add author and confidence |
| Change one rule | ESLint | `"bath.basins": "soft"` changes the level and keeps the numbers |
| Catch typos | Spectral, Cedar | Overriding an unknown rule, or reading an unknown fact, is an error on import |
| Shared values | Design token aliases | Rules point to `{bath.door.clear}`, resolved last |
| Waivers | Stylelint and Conftest | One rule, one place, a required reason, its own count, flagged when no longer needed |
| Joining a plan late | ESLint suppressions | "Accept what is here now, warn me about anything new" |
| Pinning | npm lockfile, OPA revision | Full pack stored in the project; an op records id, version and hash |
| Updates | Figma review, ESLint migration guide | Show "3 rules changed, 2 rooms affected", then a tap to accept |
| Trust | RuleTester, Semgrep test files | Every rule ships one plan that passes and one that fails |

**Version policy for packs** (adapted from ESLint)
- *Patch*: wording or source fixes.
- *Minor*: new rules that start switched off.
- *Major*: any changed number, or any rule that can produce new findings by default.

**When two packs disagree**
1. Packs have a visible order. Only a deliberate override replaces a rule.
2. Different rules about the same thing all run, and both are shown: "Pack A asks 5 ft, Pack B asks 6 ft".
3. A table where two rows match is an error on import, like DMN's *Unique* policy.
4. Geometry checks stay outside packs. No pack can switch them off.

**Three results, not two.** Pass, fail, and **could not check**. This follows directly from the missing-fact test and from Stroom's rule about never showing a false green tick.

## A sketch of one rule
The numbers are placeholders, not from any standard.

```json
{
  "id": "bath.basins",
  "applies": { "use": "Bath" },
  "fact": "basins",
  "op": ">=",
  "need": { "table": "basins_by_people", "by": "people" },
  "level": "soft",
  "text": "Enough basins for the people sharing this bathroom",
  "source": "EXAMPLE ONLY", "status": "recalled, to verify",
  "examples": { "pass": ["bath_4p_ok"], "fail": ["bath_6p_one_basin"] }
}
```

- The comparison is data, so Stroom can say "has 1, needs 2, because 5 to 6 people share it".
- An expression is needed only when `need` or `applies` must be calculated, for example `ceil(people / 4.0)`. `ceil` is not in the CEL library's basic function list, so Stroom would register it, along with `ft` and `mm`. I did this in the test.
- Two gaps in Stroom come first: a room cannot yet hold a number of users, and `analyze.js` would have to publish named facts (such as basins, clear width and area).

## Ranked shortlist

1. **`@marcbachmann/cel-js`** for calculated values and conditions. Best errors, checks before running, unit types, small, no dependencies. Pin the exact version, vendor it, and keep it behind one small Stroom file so it can be swapped for number 4.
2. **`@cfworker/json-schema`** to check a pack file on import. A standard schema also lets editors and AI tools help people write packs. *valibot* is the alternative if size matters more.
3. **`feelin`** if testing shows architects think in tables and prefer names with spaces. The second choice for expressions, not an addition.
4. **`@bufbuild/cel`** as the fallback. Same language, more maintainers, but beta, larger, and with no pre-run check found.
5. **`quickjs-emscripten-core`** only if packs later need real code for adaptive layouts. Not for checks.

**Not recommended**
- *Blocked by the policy*: filtrex, Ajv as normally used, SES compartments.
- *Unsafe*: expr-eval.
- *Can give a false green tick*: json-logic-js, expr-eval-fork.
- *Wrong shape or too heavy*: Cedar, OPA, mathjs. For reading "5 ft 2 in", [js-quantities](https://www.npmjs.com/package/js-quantities) (1.9.0, 2026-12-03, MIT, 9 kB) worked [tested].

## "Write our own small evaluator", judged honestly

**For**
- The first rules (a number, a table, a comparison) need no expression language at all.
- `json-logic-js` shows that a whole evaluator fits in under 6 kB minified.
- Stroom's special needs (three results, provenance, units, "why") come from no library.

**Against**
- As soon as a pack needs "people divided by 4, rounded up" or "if there is no window", a home-made version starts growing a parser, operator order, type checks, size limits and error positions. CEL already has these for 24 kB.
- A private language has no outside documentation, no editor support, and nothing for AI tools to have learned from.

**Verdict: write the runner, not the language.** Stroom should own the thin layer no library provides: loading packs, layering, tables, waivers, the three results and the explanation. It should borrow the expression language.

**Suggested first release**: the bathroom pack using only the fact / operator / table form, with no library. Add CEL when the first rule needs a calculation. This fits "ship a working version first", and nothing is thrown away.
