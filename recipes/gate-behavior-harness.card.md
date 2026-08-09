---
status: RUNNABLE-SAMPLE
todos_open: 0
last_gate: "Verification gate — 8/8 tests pass against scripts/score/role-scorer.mjs. 2026-08-08"
attestation: null
recipe_version: 0.1.0
---

# gate-behavior-harness — Human Card

## Purpose

A regression test proving that `scripts/score/role-scorer.mjs`'s liveness
and timeline factors behave as **multiplicative gates** (a closed gate
zeroes the whole recommendation) rather than **additive votes** (a closed
gate merely lowers the score a bit). This distinction is the scorer's
entire safety property: it is what stops a strong-looking role at a dead
job posting, or a role whose start date is past your OPT window, from
still surfacing as "Apply." Before this contribution, that property was
documented in a code comment and nowhere else — nothing would have caught
it breaking.

## What It Can Verify

- That 8 specific, named claims about `role-scorer.mjs`'s current
  behavior hold, each traced to an exact line in the source (see
  "Annotated commands" below).
- That the harness itself is capable of failing — proven by deliberately
  breaking a temporary copy of the scorer and watching 4 of 8 tests fail
  in exactly the way the broken math predicts.
- The exact boundary behavior of the `gate_zero` constant (currently
  `0.05`) — a real edge case a human reviewing this scorer by eye could
  easily get wrong in either direction.

## What It Cannot Verify

- Whether `0.35` / `0.30` / `0.30` (sponsorship weight, fit weight, apply
  threshold) are the *right* numbers for a real hiring decision — that is
  a calibration and policy question, entirely out of scope, and the
  scorer's own `[VERIFY]` labels on `role_quality` and `consider_floor`
  already flag it as unresolved (`DOMAIN.md` gap #3).
- Whether the upstream feeds that populate `sponsorship.p`, `fit.p`,
  `liveness.factor`, and `timeline.factor` are themselves correct — this
  harness only tests the *combiner*, never the components (exactly the
  scorer's own stated scope, per its header comment: "This script
  COMBINES; it does not compute the components").
- Whether a real user's `roles.json` file is well-formed — this harness
  never touches real input data, only hand-authored synthetic fixtures.

## Dependencies

- Node.js ≥18 (`node:test` is a built-in module; no new npm dependency
  added). Verified against Node v22.22.3 in this environment.
- `scripts/score/role-scorer.mjs` — must exist, unmodified, at its current
  path and CLI interface (`node role-scorer.mjs <file> --out-dir <dir>`
  writing `role-scores.json` into that directory).
- No network access, no `data/ats/`, no personal data of any kind.

## Annotated Commands

```bash
npm run score:test-gates
# runs: node scripts/score/test-gates.mjs
# exits 0 and prints "# fail 0" if every gate-behavior claim holds.
```

```bash
SCORER_PATH=/tmp/some-broken-copy.mjs node scripts/score/test-gates.mjs
# points the harness at an alternate scorer file -- used ONLY for the
# regression-proof procedure (see the recipe's Workflow section). Never
# point this at a file inside the repository; the broken copy must live
# outside the working tree and must never be committed.
```

Each of the 8 assertions traces to a specific claim in
`scripts/score/role-scorer.mjs`:

| Test | Traces to |
|---|---|
| A (baseline) | Lines 80, 89–90 — the composite formula, on the happy path |
| B (liveness gate) | Lines 93–97 — the `closedGate` check and its Skip path |
| C (timeline gate) | Same lines, timeline branch |
| D (boundary) | Line 46 (`gate_zero: 0.05`) and line 93 (`<=` comparison) |
| E (multiplicative proof) | Line 89 (`gateProduct`) and line 90 (`voteSum * gateProduct`) |
| F (vote contrast) | Lines 80–81 (votes are summed, not gated) |
| G (undocumented override) | Lines 116–119 |
| H (documented override) | Lines 127 and 128 (`recommendation` vs `machine_recommendation`) |

## What It Produces

Console TAP output only (pass/fail per named test, a final summary line).
No files are written to the repository by a normal run — the harness
writes its scorer-invocation fixtures and reads its output from a
`fs.mkdtempSync` temporary directory that it creates and deletes itself,
every run, regardless of pass or fail.

## Failure Modes (≥4, including drift and contract-violation)

1. **Drift.** If `role-scorer.mjs`'s composite formula, weights, or
   `gate_zero` threshold change for a legitimate reason (e.g., the
   `role_quality` weight moves off `0.0` per the open authorial decision
   in `DOMAIN.md` gap #3), several of this harness's hand-computed
   expected values (e.g., test A's `0.57`) will go stale and fail — not
   because the scorer is broken, but because the harness's fixtures
   assumed the old weights. A failing test after an *intentional* scorer
   change must be triaged as "update the harness's expected values," not
   reflexively as "revert the scorer change." The harness does not
   distinguish these two cases for you.
2. **Contract-violation.** The harness assumes the scorer's CLI writes to
   `<out-dir>/role-scores.json` given `--out-dir <dir>`. If a future
   change to `role-scorer.mjs` changes that output filename, flag name,
   or writes nothing when given only a positional argument, every test
   fails with a file-read error that looks identical to a genuine gate
   regression in the TAP output. A human reading only "4 failures" without
   reading the error text could misdiagnose a harmless CLI refactor as a
   safety-critical math bug.
3. **Coverage gap / false confidence — CONFIRMED, not hypothetical.** This
   was tested directly, not just suspected: a temporary broken copy of
   `role-scorer.mjs` had its `role_quality` field-read changed to
   `push('role_quality', role.fit, SRC.record)` (silently reading the
   wrong field). All 8 tests still passed, 8/8, because `role_quality`'s
   weight defaults to `0.0` (`CONFIG.weights.role_quality`), so the
   miscomputed vote contributes `p × 0 = 0` regardless of which field it
   actually read — the bug is mathematically invisible to every current
   fixture. "8/8 passing" certifies exactly eight named claims, not the
   scorer's general correctness, and this specific blind spot is proof,
   not a caveat. **Fix path, not yet implemented:** once `role_quality`
   carries nonzero weight (the open authorial decision in `DOMAIN.md` gap
   #3), a new test must exercise that vote's field-read specifically —
   tracked as an open DEV item in `gate-behavior-harness.md`, not silently
   deferred. This harness also does not test: multiple roles scored in one
   batch, `applyProfile`'s sponsorship-zeroing for non-sponsorship
   profiles, or malformed input (a `liveness` key present with no `factor`
   field, versus absent entirely).
4. **The regression-proof is a manual procedure, not a CI check.** Phase
   Gate 4 in the recipe requires a human to deliberately break a temporary
   copy of the scorer and confirm the harness actually fails on it. This
   was done once, by hand, at authoring time (see the worked-run
   write-up). Nothing currently re-runs that procedure automatically on
   every future change to `test-gates.mjs` itself — if a future edit to
   the harness silently weakened an assertion (e.g., loosened `assert.equal`
   to `assert.ok`), the 8/8-passing signal would keep looking healthy
   while actually testing less than before.
5. **Boundary constants are hardcoded, not imported.** The harness's
   expectation for the gate-boundary test (`0.05` / `0.051`) is written
   as a literal in `test-gates.mjs`, matching `CONFIG.gate_zero` in
   `role-scorer.mjs` by eye, not by importing the constant. If
   `gate_zero` changes, test D silently starts asserting the *old*
   boundary instead of failing loudly about a stale assumption — a subtler
   version of failure mode 1, specific to this one test.
