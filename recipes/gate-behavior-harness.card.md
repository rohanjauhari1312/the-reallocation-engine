---
status: RUNNABLE-SAMPLE
todos_open: 0
last_gate: "Verification gate — 22/22 tests pass against scripts/score/role-scorer.mjs. 2026-08-08"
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

- That 22 specific, named claims about `role-scorer.mjs`'s current
  behavior hold, each traced to an exact line in the source (see
  "Annotated commands" below) — the original 8 gate/vote/override claims,
  7 added in a first audit pass (profile-conditional weighting,
  missing-field defaults, out-of-range factors, batch isolation,
  missing-vote silence, malformed input, empty-batch handling), and 7
  more added in a second pass specifically targeting the scorer's
  **soft-demotion recommendation logic** — the `softSponsor`/`softTimeline`
  branches that drop an otherwise-Apply-worthy role to Consider — plus
  negative gate factors, compounding of two degraded gates, an exact
  threshold boundary, and case-insensitive tier matching.
- That the harness itself is capable of failing — proven three times by
  deliberately breaking a temporary copy of the scorer against three
  successive suite sizes: 4 of 8 failed (original), 5 of 15 failed (first
  expansion, gaining test K), 8 of 22 failed (second expansion, gaining
  tests Q, S, and T) — in every case exactly the tests that probe gate
  *values* or their downstream soft-demotion logic failed, and no others.
  Test T is the most concrete of the eight: under the bug, two gates each
  individually strong enough to survive (`0.6`) compound on the real
  scorer to correctly demote Apply → Consider, but under the bug that same
  input incorrectly stays Apply — a real recommendation flip, not just a
  wrong number in a JSON field.
- The exact boundary behavior of the `gate_zero` constant (currently
  `0.05`) — a real edge case a human reviewing this scorer by eye could
  easily get wrong in either direction.
- That out-of-range gate factors (e.g. `1.5`) are silently accepted and
  inflate the composite, rather than being rejected — a real trust
  boundary this scorer has with its upstream feeds, found by test K and
  not previously documented anywhere in the repo.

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

Each of the 22 assertions traces to a specific claim in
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
| I (profile-conditional weighting) | Lines 56–63 (`applyProfile` — sponsorship weight → 0 for non-sponsorship profiles) |
| J (missing-field default) | Lines 83–84 (`num(role.liveness?.factor) ?? 1`) |
| K (unclamped out-of-range factor) | Line 89 (`gateProduct`) — proves the multiplier accepts any numeric factor, not just `[0,1]` |
| L (batch isolation) | Line 171 (`roles.map((r) => scoreRole(r, w, needsSponsor))`) — confirms no shared mutable state across roles |
| M (missing-vote silence) | Lines 71–74 (`push`) — a vote is omitted from the trace, not zero-valued, when its field is absent |
| N (malformed JSON) | Line 167 (`JSON.parse`) — confirms the CLI's failure mode is a nonzero exit, not a silent bad output |
| O (empty batch) | Line 171 — confirms `[]` in produces `[]` out |
| P (soft-sponsorship demotion) | Lines 99–100, 104 (`softSponsor` check and its Consider path) |
| Q (soft-timeline demotion) | Lines 101, 104 (`softTimeline = timeline < 0.6`) |
| R (needsSponsor short-circuit) | Line 100 (`needsSponsor && tier && ...` — confirms the `&&` short-circuits correctly) |
| S (negative gate factor) | Line 93 (`<=` comparison against a negative number) and line 90 (unclamped composite) |
| T (compounding gates) | Line 89 (`gateProduct`) — the same multiplier proof as test E, at two simultaneous factors instead of one |
| U (apply_threshold boundary) | Line 44 (`apply_threshold: 0.30`) and line 98 (`>=` comparison) |
| V (case-insensitive tier) | Line 99 (`.toLowerCase()`) |

## What It Produces

Console TAP output only (pass/fail per named test, a final summary line).
No files are written to the repository by a normal run — the harness
writes its scorer-invocation fixtures and reads its output from a
`fs.mkdtempSync` temporary directory that it creates and deletes itself,
every run, regardless of pass or fail.

## Failure Modes (7, exceeding the ≥4 minimum; including drift and contract-violation)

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
3. **Coverage gap / false confidence — CONFIRMED, not hypothetical, and
   confirmed AGAIN twice as the suite grew.** A temporary broken copy of
   `role-scorer.mjs` had its `role_quality` field-read changed to
   `push('role_quality', role.fit, SRC.record)` (silently reading the
   wrong field). All tests still passed at every suite size tried — 8/8,
   then 15/15, then 22/22 — because `role_quality`'s weight defaults to
   `0.0` (`CONFIG.weights.role_quality`), so the miscomputed vote
   contributes `p × 0 = 0` regardless of which field it actually read.
   Growing the suite from 8 to 15 to 22 tests, including seven tests
   specifically targeting previously-untested recommendation logic
   (I–O, then P–V), did NOT close this gap, because none of them populate
   `role_quality` either — this is not a coverage-count problem, it is a
   structural one, and re-confirming it a second time after a second
   expansion is stronger evidence of that than confirming it once.
   "22/22 passing" certifies exactly twenty-two named claims, not the
   scorer's general correctness, and this specific blind spot is proof of
   that boundary, not a caveat to it. **Fix path, not yet implemented:**
   once `role_quality` carries nonzero weight (the open authorial decision
   in `DOMAIN.md` gap #3), a new test must exercise that vote's
   field-read specifically — tracked as an open DEV item in
   `gate-behavior-harness.md`, not silently deferred. This harness now
   covers — added across two audit passes — multiple roles scored in one
   batch (test L), `applyProfile`'s sponsorship-zeroing (test I),
   malformed JSON input (test N), and the soft-demotion recommendation
   branches (tests P, Q, R), all of which were named as untested in
   earlier revisions of this card.
4. **Unclamped, out-of-range gate factors — a real, newly-found trust
   boundary, not a bug in the strict sense.** Test K feeds
   `liveness.factor: 1.5` — a value that should never occur if upstream
   feeds (Ch.8's liveness detector) are well-formed — and the scorer
   accepts it without complaint, producing a composite *higher* than the
   same role with a normal `factor: 1`. `role-scorer.mjs` never claims to
   validate its inputs are in `[0,1]`; this is not a contract violation by
   the scorer's own documented scope ("this script COMBINES; it does not
   compute the components"). But it is a real, previously-unexamined
   dependency: this combiner trusts every upstream feed to already be
   well-formed, with no defensive check of its own. If any future upstream
   script (liveness, timeline, or a new feed) ever emits an out-of-range
   number due to its own bug, this scorer will silently propagate and
   amplify that bug rather than catching it. Not fixed here — flagged as
   a candidate open DEV item for `role-scorer.mjs` itself, out of scope
   for a pure test harness to resolve, but real enough to name.
5. **The regression-proof is a manual procedure, not a CI check.** Phase
   Gate 4 in the recipe requires a human to deliberately break a temporary
   copy of the scorer and confirm the harness actually fails on it. This
   was done three times, by hand, at authoring time — against the
   original 8-test suite, the grown 15-test suite, and the grown 22-test
   suite, each time with the same qualitative result (see the worked-run
   write-up). Nothing
   currently re-runs that procedure automatically on every future change
   to `test-gates.mjs` itself — if a future edit to the harness silently
   weakened an assertion (e.g., loosened `assert.equal` to `assert.ok`),
   the 22/22-passing signal would keep looking healthy while actually
   testing less than before.
6. **Boundary constants are hardcoded, not imported.** The harness's
   expectation for the gate-boundary test (`0.05` / `0.051`) and the
   apply-threshold test (`0.30`) are written as literals in
   `test-gates.mjs`, matching `CONFIG.gate_zero` and
   `CONFIG.apply_threshold` in `role-scorer.mjs` by eye, not by importing
   the constants. If either changes, tests D or U silently start asserting
   the *old* boundary instead of failing loudly about a stale assumption —
   a subtler version of failure mode 1, specific to these two tests.
7. **The soft-demotion branches were a real, significant blind spot until
   the second audit pass — worth naming even though it's now closed.**
   For the first 15 tests, the `softSponsor`/`softTimeline` logic in
   `scoreRole()` — the code path that decides whether a strong composite
   actually becomes "Apply" or gets quietly demoted to "Consider" — was
   never exercised at all. That's not a minor omission: it's the exact
   business logic a hiring student would rely on to trust an "Apply"
   recommendation. Test T's discovery (the gate-as-vote bug lets a
   correctly-demotable role incorrectly stay "Apply") would have been
   completely invisible without this second pass. The lesson generalizes:
   a harness's first draft tends to cover the mechanism the author already
   understood (the gates) and skip the mechanism they didn't think to
   look for (the demotion logic) — closing that gap took a second,
   deliberate audit of the source, not more tests of the same kind.
