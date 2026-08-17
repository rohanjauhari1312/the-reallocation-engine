---
status: RUNNABLE-SAMPLE
todos_open: 0
last_gate: "Verification gate — 15/15 tests pass against scripts/score/role-scorer.mjs; regression proof (twice) + blind-spot discovery + a new unclamped-factor finding recorded below. 2026-08-08"
attestation: null
recipe_version: 0.1.0
---

# gate-behavior-harness — The Honest Run

This run grew in two stages: an original 8-test suite (A–H), then 7 more
tests (I–O) added after auditing the human card's own "what it cannot
verify" section for gaps that were genuinely closeable. Both stages ran
for real; both break attempts were re-run against the grown suite to
confirm the earlier findings still held.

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

## Real Terminal Output — the harness against the real scorer, current 15-test suite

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
ok 9 - I — profile-conditional weighting: a non-sponsorship-needing profile zeroes the sponsorship weight entirely
ok 10 - J — missing liveness/timeline fields default to an OPEN gate (factor=1), not a closed one
ok 11 - K — out-of-range gate factor (>1) is not clamped -- the scorer trusts its input, a real risk worth knowing about
ok 12 - L — multiple roles scored in one batch do not cross-contaminate
ok 13 - M — a role missing the fit field entirely silently contributes zero from that vote, not an error
ok 14 - N — malformed JSON input fails loudly (nonzero exit), not silently
ok 15 - O — an empty roles array scores zero roles without crashing
1..15
# tests 15
# pass 15
# fail 0
```

## A New Finding, Not Just More Tests — Test K

Test K is the one worth reading twice. It feeds `liveness.factor: 1.5` —
a value that should never occur if the upstream liveness detector (Ch.8)
is well-formed, since factors are meant to live in `[0,1]`. The scorer
accepts it without complaint:

```
sponsorship 0.90, fit 0.85 -> voteSum 0.57
liveness=1.0, timeline=1.0 -> composite 0.570  (test A)
liveness=1.5, timeline=1.0 -> composite 0.855  (test K)
```

`0.855` is **higher** than a role with a perfectly normal, fully-open gate.
`role-scorer.mjs` never claims to validate its inputs — this is not a
contract violation by the scorer's own documented scope — but it is a
real, previously-unexamined trust boundary: this combiner trusts every
upstream feed completely, with no defensive check of its own. If any
future liveness or timeline script ever emits a value outside `[0,1]` due
to its own bug (a percentage accidentally left un-normalized, for
instance), this scorer will not catch it — it will silently amplify it.
Not fixed here; named as an open DEV item for `role-scorer.mjs` itself in
`gate-behavior-harness.md`, out of scope for a pure test harness to
resolve on its own.

## Deliberate Break Attempt #1 — prove the harness has real teeth (run twice, against both suite sizes)

The obvious risk with any test harness: it might pass regardless of
whether the code under test is right. Tested directly by injecting the
exact bug pattern this recipe is named after — replacing the multiplicative
gate with a weighted-vote (additive) formula — into a temporary copy of
the scorer, never committed to this repository. First run, against the
original 8-test suite:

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

Re-run against the grown 15-test suite, same bug:

```
$ SCORER_PATH=/tmp/video-broken1.mjs node scripts/score/test-gates.mjs
...
ok 1 - A ...
not ok 2 - B ...
not ok 3 - C ...
not ok 4 - D ...
not ok 5 - E ...
ok 6 - F ...
ok 7 - G ...
ok 8 - H ...
ok 9 - I ...
ok 10 - J ...
not ok 11 - K — out-of-range gate factor (>1) is not clamped...
ok 12 - L ...
ok 13 - M ...
ok 14 - N ...
ok 15 - O ...
1..15
# tests 15
# pass 10
# fail 5
```

Test K joined the failure list on the second run — a genuinely useful
side effect of growing the suite: K checks the exact composite value at a
different gate factor (`1.5` instead of `0`/`0.5`/`0.05`), so it catches
the same underlying regression from yet another angle. Five tests now
independently detect this one bug (B, C, D, E, K), all through different
input values, none of them coordinated — that redundancy is a feature,
not noise. Test A still passes both times — the "happy path" baseline
never sees the bug, because with both gates at `1`, the additive error
term is exactly zero. **A smoke test that only exercises the happy path
would never have caught this bug at any suite size.** Both broken copies
were deleted immediately after use; the real scorer was re-confirmed
unmodified (`git status --short scripts/score/role-scorer.mjs` — empty)
and passing 15/15 after each break attempt.

## Deliberate Break Attempt #2 — try to break the harness itself, not just the scorer (also re-run against both suite sizes)

Break attempt #1 proves the harness catches *one* specific bug shape. It
does not prove the harness catches every bug shape. Tried to find a real
bug this harness would **not** catch — and found one, on the first
attempt: patched a temporary copy of the scorer so the `role_quality` vote
reads the wrong field (`role.fit` instead of `role.role_quality`):

```
$ SCORER_PATH=/tmp/gate-bug-test2/blindspot-role-scorer.mjs node scripts/score/test-gates.mjs
...(original 8-test suite)...
# tests 8
# pass 8
# fail 0
```

Re-run against the grown 15-test suite, same bug — the natural question
was whether any of the 7 new tests would happen to catch it:

```
$ SCORER_PATH=/tmp/video-broken2.mjs node scripts/score/test-gates.mjs
...
ok 1 - A ...
ok 2 - B ...
ok 3 - C ...
ok 4 - D ...
ok 5 - E ...
ok 6 - F ...
ok 7 - G ...
ok 8 - H ...
ok 9 - I ...
ok 10 - J ...
ok 11 - K ...
ok 12 - L ...
ok 13 - M ...
ok 14 - N ...
ok 15 - O ...
1..15
# tests 15
# pass 15
# fail 0
```

**All 15 tests passed despite a real, injected bug, in both suite sizes.**
`role_quality`'s weight defaults to `0.0` in `CONFIG.weights`, so
`p × 0 = 0` regardless of which field `p` actually came from — the
miscomputed vote contributes nothing to the composite either way, and no
amount of adding more tests changes that unless one of them actually
populates `role_quality` with nonzero weight, which none currently do
(nor can, without also changing the scorer's own weight config — out of
this contribution's scope). This is a confirmed, not hypothetical,
coverage gap that *survived* the suite nearly doubling in size, and it is
the honest headline of this run: **the harness proves what it was built
to prove (gates are multiplicative) and does not prove things it was
never built to check (every vote's field-read is correct).** Documented
as failure mode 3 in `gate-behavior-harness.card.md` and as an open DEV
item in `gate-behavior-harness.md`, not smoothed over. Both broken copies
deleted immediately after use.

## Metric Readout

| Metric | Value | Source |
|---|---|---|
| Tests passing against real scorer | 15/15 | `npm run score:test-gates`, this run |
| Tests failing against gate-as-vote regression, original suite | 4/8 (B, C, D, E) | Break attempt #1, first run |
| Tests failing against gate-as-vote regression, grown suite | 5/15 (B, C, D, E, K) | Break attempt #1, second run |
| Tests failing against role_quality field-read bug, either suite size | 0/8, then 0/15 (confirmed, persistent blind spot) | Break attempt #2, both runs |
| New real finding from expanded coverage | Gate factors outside `[0,1]` are not clamped (test K) | This run |
| `npm run verify` | clean, 137 files conform | This session |
| `npm run doctor`, this contribution's own files | 0 findings (4/4 files: frontmatter present, TODO counts exact) | This session |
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
  checks, real timeline calculations — are themselves correct, or even
  well-formed (test K shows the scorer would not catch it if they weren't).
  This harness never touches them; by the scorer's own stated scope, it
  "combines, it does not compute the components."
- Whether a human reviewing a "Skip" recommendation from a closed gate
  will actually trust it, or will override without a documented reason in
  a moment of frustration (the scorer logs that as a warning; nothing
  stops a human from ignoring the warning).
- Whether this exact regression (gate-as-vote) is the *only* dangerous
  mutation the scorer is vulnerable to — break attempt #2 already found
  one blind spot this harness does not cover after two honest attempts to
  find more coverage; there may be others this run did not think to try.

The human call this hands back: whether 15 specific, arithmetic-level
guarantees are enough confidence to merge a change to
`scripts/score/role-scorer.mjs`, or whether the confirmed `role_quality`
gap must close first, and whether the newly-found unclamped-factor
behavior needs a validation layer before this scorer is trusted with
upstream feeds it has never been tested against. This recipe recommends
closing the `role_quality` gap before that vote's weight ever moves off
`0.0`, and recommends the unclamped-factor finding be triaged by whoever
owns the upstream liveness/timeline scripts — stated here, not left
implicit.
