---
status: RUNNABLE-SAMPLE
todos_open: 0
last_gate: "Verification gate — 8/8 tests pass against scripts/score/role-scorer.mjs; regression proof + blind-spot discovery recorded below. 2026-08-08"
attestation: null
recipe_version: 0.1.0
---

# gate-behavior-harness — The Honest Run

## Plausibility Audit (before trusting anything below)

The capstone poses two sanity checks directly. Both are answered here with
real evidence from this contribution's own test suite, not asserted from
memory:

- **"Does a ~0 sponsorship collapse the composite?"** No — and it
  shouldn't. Sponsorship is a graduated *vote*, not a gate. Test F proves
  this empirically: `sponsorship.p=0.01` alongside `fit.p=0.90` yields
  composite `0.2735` (Consider band), not zero. A reader who expected
  "near-zero anything" to zero the whole score would be wrong, and this
  harness catches that expectation being wrong on the record.
- **"Does a role past the OPT window get gated, not merely down-weighted?"**
  Yes. Test C proves `timeline.factor=0` zeros the composite exactly
  (`0.000`) and the reason string explicitly says `gated: timeline`, not a
  generic low-score message. Test D goes further and finds the *exact*
  boundary — `0.05` is still treated as closed, `0.051` is not.

## Real Terminal Output — the harness against the real scorer

```
$ npm run score:test-gates

> the-reallocation-engine@1.0.0 score:test-gates
> node scripts/score/test-gates.mjs

TAP version 13
ok 1 - A — baseline: strong votes, healthy gates -> Apply, composite matches hand math
ok 2 - B — liveness gate zeros the composite regardless of strong votes
ok 3 - C — timeline gate zeros the composite regardless of strong votes
ok 4 - D — gate boundary: factor <= 0.05 is "closed" (gated path); 0.051 is not
ok 5 - E — gate is multiplicative: halving liveness exactly halves the composite
ok 6 - F — contrast: a near-zero VOTE (sponsorship) does NOT gate the way liveness/timeline do
ok 7 - G — an override with no documented reason is ignored (machine recommendation stands)
ok 8 - H — an override with a documented reason does change the outcome, and the machine verdict is preserved for audit
1..8
# tests 8
# pass 8
# fail 0
```

## Deliberate Break Attempt #1 — prove the harness has real teeth

The obvious risk with any test harness: it might pass regardless of
whether the code under test is right. Tested directly by injecting the
exact bug pattern this recipe is named after — replacing the multiplicative
gate with a weighted-vote (additive) formula — into a temporary copy of
the scorer, never committed to this repository:

```
$ SCORER_PATH=/tmp/gate-bug-test/broken-role-scorer.mjs node scripts/score/test-gates.mjs
...
ok 1 - A — baseline...
not ok 2 - B — liveness gate zeros the composite regardless of strong votes
not ok 3 - C — timeline gate zeros the composite regardless of strong votes
not ok 4 - D — gate boundary...
not ok 5 - E — gate is multiplicative...
ok 6 - F — contrast...
ok 7 - G — an override with no documented reason...
ok 8 - H — an override with a documented reason...
1..8
# tests 8
# pass 4
# fail 4
```

Exactly the 4 tests that specifically probe gate *values* (B, C, D, E)
failed; the 4 unrelated to the gate formula (A, F, G, H) still passed.
Notably, test A — the "happy path" baseline — still passed against the
broken scorer, because with both gates at `1`, the additive bug's error
term is `(1-1)×0.15 = 0`, mathematically invisible. **A smoke test that
only exercises the happy path would never have caught this bug; only a
harness that deliberately probes gate=0 and gate=0.5 does.** The broken
copy was deleted immediately after (`rm -rf /tmp/gate-bug-test`); the real
scorer was re-run afterward and confirmed unmodified (`git status --short
scripts/score/role-scorer.mjs` — empty) and the harness confirmed passing
8/8 again against it.

## Deliberate Break Attempt #2 — try to break the harness itself, not just the scorer

Break attempt #1 proves the harness catches *one* specific bug shape. It
does not prove the harness catches every bug shape. Tried to find a real
bug this harness would **not** catch — and found one, on the first
attempt: patched a temporary copy of the scorer so the `role_quality` vote
reads the wrong field (`role.fit` instead of `role.role_quality`):

```
$ SCORER_PATH=/tmp/gate-bug-test2/blindspot-role-scorer.mjs node scripts/score/test-gates.mjs
...
ok 1 - A ... 
ok 2 - B ...
ok 3 - C ...
ok 4 - D ...
ok 5 - E ...
ok 6 - F ...
ok 7 - G ...
ok 8 - H ...
1..8
# tests 8
# pass 8
# fail 0
```

**All 8 tests passed despite a real, injected bug.** `role_quality`'s
weight defaults to `0.0` in `CONFIG.weights`, so `p × 0 = 0` regardless of
which field `p` actually came from — the miscomputed vote contributes
nothing to the composite either way, so nothing in this test suite can
observe the difference. This is a confirmed, not hypothetical, coverage
gap, and it is the honest headline of this run: **the harness proves what
it was built to prove (gates are multiplicative) and does not prove
things it was never built to check (every vote's field-read is correct).**
Documented as failure mode 3 in `gate-behavior-harness.card.md` and as an
open DEV item in `gate-behavior-harness.md`, not smoothed over. Broken
copy deleted immediately after (`rm -rf /tmp/gate-bug-test2`).

## Metric Readout

| Metric | Value | Source |
|---|---|---|
| Tests passing against real scorer | 8/8 | `npm run score:test-gates`, this run |
| Tests failing against gate-as-vote regression | 4/8 (B, C, D, E) | Break attempt #1 |
| Tests failing against role_quality field-read bug | 0/8 (confirmed blind spot) | Break attempt #2 |
| `npm run verify` | clean, 135 files conform | This session |
| `npm run doctor`, this contribution's own files | 0 findings (3/3 files: frontmatter present, TODO counts exact) | This session, before/after fix shown in the attestation |
| `npm run doctor`, repo-wide | 1 pre-existing, documented, unrelated flag | Traced to `logs/RUN_LOG.md`, 2026-06-25 entry, in the attestation |

## What the Machine Could Not Know

This harness can prove the scorer's *arithmetic* matches its documented
design. It cannot know, and does not claim to know:

- Whether `0.35` sponsorship weight, `0.30` fit weight, or the `0.30` /
  `0.20` thresholds are the *correct* numbers for a real job search — that
  is a calibration and policy judgment the scorer's own `[VERIFY]` labels
  already flag as unresolved, and no amount of testing the combiner's
  arithmetic touches that question.
- Whether the upstream feeds — real sponsorship records, real liveness
  checks, real timeline calculations — are themselves correct. This
  harness never touches them; by the scorer's own stated scope, it
  "combines, it does not compute the components."
- Whether a human reviewing a "Skip" recommendation from a closed gate
  will actually trust it, or will override without a documented reason in
  a moment of frustration (the scorer logs that as a warning; nothing
  stops a human from ignoring the warning).
- Whether this exact regression (gate-as-vote) is the *only* dangerous
  mutation the scorer is vulnerable to — break attempt #2 already found
  one blind spot this harness does not cover; there may be others this
  run did not think to try.

The human call this hands back: whether 8 specific, arithmetic-level
guarantees are enough confidence to merge a change to
`scripts/score/role-scorer.mjs`, or whether the confirmed `role_quality`
gap must close first. This recipe recommends the latter before any future
change activates that vote's weight — stated here, not left implicit.
