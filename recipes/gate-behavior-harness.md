---
status: RUNNABLE-SAMPLE
todos_open: 3
last_gate: "Verification gate — 22/22 tests pass against scripts/score/role-scorer.mjs; regression proof recorded in logs/RUN_LOG.md. 2026-08-08"
attestation: null
recipe_version: 0.1.0
---

# gate-behavior-harness — Prove Liveness and Timeline Are Gates, Not Votes

## Executive Summary

The Bayesian Role Scorer (`scripts/score/role-scorer.mjs`, Ch.11) makes one
load-bearing claim in its own header comment: liveness and timeline are
**multiplicative gates** — a dead posting or an impossible start date must
zero the composite regardless of how strong the sponsorship and fit votes
are — not additive votes that merely discount the score. Nothing in the
repo verified that claim before this recipe. If a future edit accidentally
turned a gate into a weighted vote (the exact bug this recipe is named
after), a strong role with a dead posting could still surface as "Apply,"
and nothing would catch it before a human wasted OPT time on a closed
listing. This recipe runs `scripts/score/test-gates.mjs`, a black-box test
harness that invokes the real scorer CLI on synthetic fixtures and asserts
the gate math holds — including the exact boundary condition
(`factor <= 0.05`) and the contrast case that a low VOTE (sponsorship) must
NOT behave like a closed gate.

Use this recipe whenever `scripts/score/role-scorer.mjs` changes, before
merging any PR that touches the scorer, or periodically as a regression
check. It does not score real roles; it verifies the scorer's own
arithmetic against hand-computed expected values.

Beyond the core gate claim, the suite covers fourteen adjacent edge cases
added in two passes, both discovered by deliberately probing paths the
scorer's own code either flags in comments or implements silently:
profile-conditional sponsorship weighting, missing-field defaults, batch
isolation across multiple roles, malformed-input handling, negative and
out-of-range gate factors, compounding of two simultaneously degraded
gates, threshold boundaries (both the `0.05` gate boundary and the `0.30`
apply threshold), and the **soft-demotion branches** (`softSponsor`,
`softTimeline`) that drop an otherwise-Apply-worthy role to Consider —
real recommendation logic that was previously entirely untested.

Two findings are worth flagging beyond simple coverage. First: **gate
factors outside `[0,1]` are not clamped or validated.** A liveness or
timeline value of `1.5`, which should never occur if upstream feeds are
well-formed but which nothing currently prevents, silently *inflates* the
composite rather than being rejected. Second: **the two soft-demotion
threshold checks compound with the gate math in a way a maintainer could
easily miss** — two gates each individually strong enough to survive
(`0.6`) compound to a lower composite than either alone, correctly
demoting Apply to Consider on the real scorer, but under the exact
gate-as-vote bug this recipe targets, that same input incorrectly stays
Apply (see test T in the honest-run write-up) — a concrete, understandable
demonstration of what the bug actually costs a user, not just an abstract
arithmetic mismatch. Neither finding is a contradiction of documented
behavior; both are real, previously-unexamined trust boundaries.

## Required Reads

Read before running:
- `scripts/score/role-scorer.mjs` — the scorer under test; read its header
  comment for the composite formula this harness verifies.
- `scripts/score/test-gates.mjs` — the harness itself; every fixture is
  hand-authored inline, no external data file.
- `DATA_CONTRACT.md` — confirms this contribution touches only
  `scripts/score/` (maintained system layer) and `recipes/`; it reads and
  writes no data under `data/ats/` and stages no private files.

## Phase Gates

1. **Source gate.** `scripts/score/role-scorer.mjs` exists and is the
   unmodified, currently-merged version.
   Test: `test -f scripts/score/role-scorer.mjs && git status --porcelain scripts/score/role-scorer.mjs` (must be empty — no local edits to the scorer under test).
2. **Script-readiness gate.** The harness itself parses and Node's test
   runner is available.
   Test: `node --check scripts/score/test-gates.mjs && node -e "require('node:test')"`.
3. **Verification gate.** All 22 assertions pass against the real,
   unmodified scorer.
   Test: `npm run score:test-gates` — exit code 0, `# fail 0` in the summary line.
4. **Regression-proof gate.** The harness must demonstrably fail when the
   gate math is broken (proves the harness tests something real, not
   nothing). This gate is cleared by a human running the documented
   break-attempt procedure (see the human `.card.md`), not by an automated
   check — a harness cannot certify its own teeth.
   Failure path if this gate is skipped: the recipe stays at
   `RUNNABLE-SAMPLE`, never promotes to `RUNNABLE-LIVE`, and any PR
   description must say so plainly rather than implying the regression
   proof happened.

## Primary Stored Tools

- `scripts/score/test-gates.mjs` — the harness. Invocable directly
  (`node scripts/score/test-gates.mjs`) or via `npm run score:test-gates`.
- `scripts/score/role-scorer.mjs` — the scorer under test (pre-existing,
  unmodified by this contribution).

No new script exists for the regression-proof step (Phase Gate 4) — it is
a documented manual procedure (create a temporary broken copy outside the
repo, point `SCORER_PATH` at it, run the harness, observe failures, delete
the copy). **[TODO: DEV]** — a future contribution could automate this as
a CI step that patches a throwaway copy and asserts a nonzero exit code,
rather than requiring a human to run it by hand each time.

A second, confirmed gap (not hypothetical — reproduced during this
contribution's own honest run): the `role_quality` vote's field-read is
untested, because its weight defaults to `0.0` and masks any bug in how
that field is read. **[TODO: DEV]** — once `role_quality` carries nonzero
weight (the open authorial decision in `DOMAIN.md` gap #3), add a test
that exercises that vote's field-read directly, the same way tests B/C/D/E
exercise the gates.

A third, newly-found gap in `role-scorer.mjs` itself (not this harness):
test K shows gate factors outside `[0,1]` are accepted and silently
inflate the composite rather than being validated or rejected. **[TODO: DEV]**
— add input validation to `scoreRole()` (or to the upstream feeds that
populate `liveness.factor`/`timeline.factor`) so an out-of-range value
fails loudly instead of silently propagating. Out of scope for this
harness to fix directly since it targets `role-scorer.mjs`'s own logic,
not the test suite — recorded here so it is not lost.

## Workflow

1. Confirm the scorer is unmodified (Phase Gate 1).
2. Run `npm run score:test-gates`. Read the TAP output; every line must
   read `ok`, not `not ok`.
3. If any test fails against the *real* scorer, treat this as a real
   regression in `role-scorer.mjs` — stop, do not merge, file the failure
   in `logs/RUN_LOG.md` with the exact failing assertion.
4. Periodically (at minimum: before trusting a `VERIFIED` promotion of
   this recipe), run the regression-proof procedure: patch a temporary
   copy of the scorer to replace the multiplicative gate with an additive
   one, run `SCORER_PATH=<tmp-copy> node scripts/score/test-gates.mjs`,
   confirm tests B/C/D/E/K/Q/S/T fail (eight tests now independently
   detect this one regression, up from four in the original suite),
   delete the temporary copy, re-run against the real scorer to confirm a
   clean pass.

## Output Contract

### Agent log
Printed to stdout by Node's built-in TAP reporter — no separate JSON log
is generated by this recipe (this is a test harness, not a scoring run;
its "log" is the test process's own exit code and TAP output). A human
running the workflow above is expected to paste that output into
`logs/RUN_LOG.md` per the Logging Rules below.

### Human report
This file plus `recipes/gate-behavior-harness.card.md` (the human-facing
card) together serve as the human report — no separate generated Markdown
report, because a test harness's output (pass/fail per named assertion)
is already human-readable without a translation layer.

## Verification Checks

- `npm run score:test-gates` exits 0 and reports `# fail 0`.
- Each of the 22 named assertions maps to one documented, real behavior in
  `role-scorer.mjs` (cited by line reference in the human card) — a
  passing test with no corresponding source-code claim is not evidence of
  anything and must not be added.
- The regression-proof procedure has been run at least once and its
  output recorded (see `logs/RUN_LOG.md` and the worked-run write-up in
  this PR) — an unexercised harness is a decoration, not a gate.

## Logging Rules

Record in `logs/RUN_LOG.md` on every run of this recipe: date, command run
verbatim, pass/fail count, and — for the regression-proof procedure
specifically — which named tests failed against the broken copy and
whether that matches the tests targeting gate behavior (B, C, D, E).

## Stop Conditions

- Stop and do not merge any scorer change if `npm run score:test-gates`
  fails against it.
- Stop and treat the harness itself as broken (not the scorer) if the
  regression-proof procedure does NOT produce failures on tests B, C, D,
  E when the gate math is deliberately broken — a harness that cannot be
  made to fail on the bug it targets is not verifying anything.
- Never commit a deliberately-broken copy of the scorer to this repository,
  even temporarily, even on a branch — the regression proof is destructive
  test data and must exist only outside the working tree (e.g. `/tmp`) for
  the duration of the manual procedure.
