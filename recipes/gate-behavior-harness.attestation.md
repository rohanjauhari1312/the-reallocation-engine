---
status: RUNNABLE-SAMPLE
todos_open: 0
last_gate: "Verification gate — 22/22 tests pass against scripts/score/role-scorer.mjs. 2026-08-08"
attestation: null
recipe_version: 0.1.0
---

# gate-behavior-harness — Verified-Data Attestation

## The Verified-vs-Inferred Boundary Table

Every field or number this contribution emits, labeled per the book's
taxonomy: `record` / `script-output` / `local-evidence` / `external-source`
/ `model-inference` / `your-input` / `missing`.

| Field / claim | Label | Source |
|---|---|---|
| `# pass 22 / # fail 0` (real scorer, current suite) | **script-output** | `npm run score:test-gates`, actual terminal output, this run |
| `# pass 4 / # fail 4` (broken copy, original 8-test suite) | **script-output** | `SCORER_PATH=<tmp> node scripts/score/test-gates.mjs`, actual terminal output, first pass |
| `# pass 10 / # fail 5` (broken copy, 15-test suite) | **script-output** | Same procedure, re-run after the first expansion |
| `# pass 14 / # fail 8` (broken copy, 22-test suite) | **script-output** | Same procedure, re-run after the second expansion |
| Which tests failed at each stage (B,C,D,E; then +K; then +Q,S,T) | **script-output** | Same runs, TAP `not ok` lines, not summarized from memory — each new failure independently probes gate arithmetic or its downstream soft-demotion logic from a different angle |
| Test A's expected composite `0.57` | **model-inference**, cross-checked against script-output | Hand-derived from `CONFIG.weights` in `role-scorer.mjs` (`0.90×0.35 + 0.85×0.30`); the *assertion passing* against the real scorer's actual output is the script-output half of this claim |
| Test K's expected composite `0.855` (liveness factor 1.5) | **model-inference**, cross-checked against script-output | Hand-derived (`0.57 × 1.5`); confirms the scorer does not clamp gate factors to `[0,1]` |
| Test I's expected composite `0.255` (US-citizen profile, fit only) | **model-inference**, cross-checked against script-output | Hand-derived (`0.85 × 0.30`); confirms `applyProfile` zeroes the sponsorship weight for non-sponsorship profiles |
| Test M's expected composite `0.315` (fit field absent) | **model-inference**, cross-checked against script-output | Hand-derived (`0.90 × 0.35`); confirms a missing vote is silently absent from the trace, not present as zero |
| Test Q's expected composite `0.3135` (timeline 0.55, soft-demotion) | **model-inference**, cross-checked against script-output | Hand-derived (`0.57 × 0.55`); confirms `softTimeline` demotes Apply to Consider below the 0.6 cutoff |
| Test T's expected composite `0.2052` (two gates at 0.6 each) | **model-inference**, cross-checked against script-output | Hand-derived (`0.57 × 0.6 × 0.6`); confirms multiplicative compounding of two simultaneously degraded gates |
| Test U's expected composite `0.30` (exact apply-threshold boundary) | **model-inference**, cross-checked against script-output | Hand-derived (`1.0 × 0.30`, sponsorship weight zeroed via p=0); confirms the `>=` comparison is inclusive |
| "Liveness/timeline are multiplicative gates" | **local-evidence** | `role-scorer.mjs` lines 6, 89–90 — the scorer's own header comment and formula, read directly, not inferred |
| `gate_zero = 0.05` | **local-evidence** | `role-scorer.mjs` line 46, read directly |
| `role_quality` weight is `[VERIFY]`, unpinned | **local-evidence** | `DOMAIN.md`, gap #3 entry, read directly — not this contribution's finding, cited from the existing record |
| `search/resume.json` privacy flag in `npm run doctor` | **local-evidence**, pre-existing | `logs/RUN_LOG.md`, 2026-06-25 entry — a documented, intentional exception from an earlier, unrelated course exercise; confirmed via `git log -- search/resume.json` that the file predates this branch and this contribution's diff never touches it |
| "This is the flagship failure mode the capstone names" | **model-inference** | My own reading of the assignment text, stated as interpretation, not fact |
| Node version `v22.22.3`, npm `10.9.8` | **script-output** | `node --version && npm --version`, this session |
| Anything about upstream sponsorship/liveness/timeline data being *correct* | **missing** | Out of scope by design — this harness tests only the combiner, never the components (per the scorer's own stated scope) |
| Real personal data (résumé, applications, contacts) | **N/A — none used** | This contribution reads and writes zero real personal data; all fixtures are hand-authored synthetic JSON literals inside `test-gates.mjs` |
| Any external API/network call | **N/A — none made** | The harness makes zero network calls; it only spawns local `node` subprocesses against local files |

## Every Number Traces

| Number reported | Script | Record |
|---|---|---|
| 22 tests, 22 pass, 0 fail (real scorer) | `scripts/score/test-gates.mjs` via `npm run score:test-gates` | Terminal output, pasted verbatim in the honest-run write-up |
| 22 tests, 14 pass, 8 fail (broken copy, gate-as-vote bug) | Same harness, `SCORER_PATH` pointed at a temporary broken copy | Terminal output, pasted verbatim in the honest-run write-up |
| 22 tests, 22 pass, 0 fail (broken copy, role_quality field-read bug) | Same harness, different temporary broken copy | Terminal output, pasted verbatim in the honest-run write-up — this is the confirmed blind spot, not a clean result |
| Composite `0.57` (test A) | Hand arithmetic from `CONFIG.weights.sponsorship=0.35`, `CONFIG.weights.fit=0.30` | `role-scorer.mjs` lines 34–36; cross-checked against the scorer's own JSON output field `composite` in the same run |
| Composite `0.855` (test K, factor 1.5) | Hand arithmetic, `0.57 × 1.5` | Same cross-check method |
| Boundary `0.05` / `0.051` | `CONFIG.gate_zero` | `role-scorer.mjs` line 46 |
| 47/47 recipes carry frontmatter (after fix) | `npm run doctor` | Terminal output, this session, after the frontmatter fixes described below |
| 137 files conform | `npm run verify` (`scripts/conformance.mjs`) | Terminal output, this session |

No number in this contribution's reports is asserted without one of the two columns above naming exactly where it came from.

## The Ethics Gate

### (a) Privacy

`npm run doctor`, run fresh this session, reports one flag:
`search/resume.json` is git-tracked. This is **not** introduced by this
contribution. Verified three ways: (1) `git log -- search/resume.json`
shows the file's commits predate this branch
(`contrib/rohanjauhari-gate-behavior-harness`) by six weeks; (2) `git
status --short` on this branch shows this contribution's diff touches
exactly `package.json`, `scripts/score/test-gates.mjs`,
`recipes/gate-behavior-harness.md`, `recipes/gate-behavior-harness.card.md`,
this attestation file, and the honest-run write-up — never
`search/resume.json` or anything under `data/ats/`; (3) `logs/RUN_LOG.md`'s
2026-06-25 entry documents this file's tracking as a deliberate,
gitignore-excepted decision for a separate, earlier course exercise
("INFO 7375 setup exercise... required committing it"), not an accidental
leak. Two frontmatter issues that *were* real and mine — a `todos_open`
count mismatch and a missing-frontmatter flag on the new `.card.md` — were
found by this same `npm run doctor` run and fixed before this attestation
was written (see the honest-run write-up for the before/after).

No file under `data/ats/` or `private/` was read, written, or staged by
this contribution. No personal data of any kind appears in
`scripts/score/test-gates.mjs`'s fixtures — every fixture is a hand-authored
synthetic JSON object with placeholder company/role names ("Acme", "Eng").

### (b) Honesty

This contribution does not print, claim, or imply any status this document
cannot trace. Specifically it does **not** claim: that `npm run doctor` is
fully clean repo-wide (it is not, for a documented, pre-existing, unrelated
reason); that the scorer's weights or thresholds are validated (they are
explicitly out of scope, per the scorer's own `[VERIFY]` labels); that the
regression-proof procedure is automated (it is manual, disclosed as an
open DEV item in the recipe itself); or that 22 passing tests certify
the scorer's general correctness (the human card names this directly as
failure mode 3, "coverage gap / false confidence" — a claim re-confirmed,
not weakened, across two suite expansions: 8→15→22 tests, the same blind
spot surviving both times). It also does not claim the newly-found
unclamped-factor behavior (test K) is a defect — it is reported as a real,
previously unexamined trust boundary, not overstated as a bug the scorer's own
documentation contradicts.

Gate passes: **yes, with the pre-existing exception named and traced
above, not hidden.**
