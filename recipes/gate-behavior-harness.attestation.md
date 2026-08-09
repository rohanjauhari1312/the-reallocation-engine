---
status: RUNNABLE-SAMPLE
todos_open: 0
last_gate: "Verification gate — 8/8 tests pass against scripts/score/role-scorer.mjs. 2026-08-08"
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
| `# pass 8 / # fail 0` (real scorer, first run) | **script-output** | `npm run score:test-gates`, actual terminal output, this run |
| `# pass 4 / # fail 4` (broken copy) | **script-output** | `SCORER_PATH=<tmp> node scripts/score/test-gates.mjs`, actual terminal output |
| Which 4 tests failed (B, C, D, E) | **script-output** | Same run, TAP `not ok` lines, not summarized from memory |
| Test A's expected composite `0.57` | **model-inference**, cross-checked against script-output | Hand-derived from `CONFIG.weights` in `role-scorer.mjs` (`0.90×0.35 + 0.85×0.30`); the *assertion passing* against the real scorer's actual output is the script-output half of this claim |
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
| 8 tests, 8 pass, 0 fail (real scorer) | `scripts/score/test-gates.mjs` via `npm run score:test-gates` | Terminal output, pasted verbatim in the honest-run write-up |
| 8 tests, 4 pass, 4 fail (broken copy) | Same harness, `SCORER_PATH` pointed at a temporary broken copy | Terminal output, pasted verbatim in the honest-run write-up |
| Composite `0.57` (test A) | Hand arithmetic from `CONFIG.weights.sponsorship=0.35`, `CONFIG.weights.fit=0.30` | `role-scorer.mjs` lines 34–36; cross-checked against the scorer's own JSON output field `composite` in the same run |
| Boundary `0.05` / `0.051` | `CONFIG.gate_zero` | `role-scorer.mjs` line 46 |
| 45/45 recipes carry frontmatter (after fix) | `npm run doctor` | Terminal output, this session, after the two frontmatter fixes described below |
| 135 files conform | `npm run verify` (`scripts/conformance.mjs`) | Terminal output, this session |

No number in this contribution's reports is asserted without one of the two columns above naming exactly where it came from.

## The Ethics Gate

### (a) Privacy

`npm run doctor`, run fresh this session, reports one flag:
`search/resume.json` is git-tracked. This is **not** introduced by this
contribution. Verified three ways: (1) `git log -- search/resume.json`
shows the file's commits predate this branch (`contrib/gate-behavior-harness`)
by six weeks; (2) `git status --short` on this branch shows this
contribution's diff touches exactly `package.json`,
`scripts/score/test-gates.mjs`, `recipes/gate-behavior-harness.md`,
`recipes/gate-behavior-harness.card.md`, and this attestation file — never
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
open DEV item in the recipe itself); or that 8 passing tests certify
the scorer's general correctness (the human card names this directly as
failure mode 3, "coverage gap / false confidence").

Gate passes: **yes, with the pre-existing exception named and traced
above, not hidden.**
