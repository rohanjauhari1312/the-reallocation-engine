---
status: RUNNABLE-SAMPLE
todos_open: 0
last_gate: "Verification gate — real join against 57,496 SEC x 30,369 DOL companies. 2026-08-16"
attestation: null
recipe_version: 0.1.0
---

# sec-lca-entity-resolution — Human Card

## Purpose

Independently, transparently join SEC Form D funding records to DOL/H-1B
employer records — the mechanism that turns a company's sponsorship tier
from `Unknown` into something with a traceable evidence source. The code
already existed in the repo; it had never been run against real data, and
it shipped with fuzzy name-matching **on by default with no human-approval
requirement** — a real safety gap for a join whose whole purpose is
deciding who counts as a "Proven" H-1B sponsor.

## What It Can Verify

- Real coverage: **6.01%** of 57,496 real SEC companies match a real DOL/
  H-1B employer by normalized company name alone (`fein_exact`: 0%, because
  this SEC data source carries no FEIN — confirmed empirically, not
  assumed). That is **3,454 real companies** with a traceable funding-to-
  sponsorship link that did not exist as a runnable artifact before this
  contribution.
- The real value of normalization: raw, case-sensitive exact-string
  matching on the same two datasets finds only **217 matches (0.38%)**.
  Stripping legal suffixes, punctuation, and casing takes that to 3,454 —
  a **16x** improvement, all real, all reproducible from the same two
  input files.
- That the fuzzy-matching hard stop is not decorative: `--allow-fuzzy`
  without `--approved-by` exits nonzero (tested directly). And when fuzzy
  matching *is* approved and run against a real, seeded 2,000-row sample
  of otherwise-unmatched companies, manual review of all 51 resulting
  matches found **48 (94%) were different legal entities** that merely
  share word structure or a common fund/series wrapper name (e.g. "Series
  59-1, a series of StartEngine Private LLC" fuzzy-matching "Series 5-1, a
  series of StartEngine Private LLC" — a materially different SPV under
  the same umbrella LLC).

## What It Cannot Verify

- Whether the 3,454 `name_exact` matches are all correct — "exact name
  match after normalization" is strong evidence, not certainty; two
  unrelated companies could theoretically share a normalized name.
- Whether the DOL/H-1B source CSV's own company records are accurate — its
  provenance is independently unverified (see
  `SEC_DOL_H1b_data_mapped-entity-resolution-readiness-audit.md`, a
  pre-existing, unrelated finding this contribution did not create and
  does not resolve).
- Whether a company with zero match (93.9% of the real SEC dataset under
  safe mode) genuinely has no DOL/H-1B sponsorship history, or simply
  isn't in this particular 30,369-row DOL extract. Absence of a match is
  not evidence of absence.

## Dependencies

- Python 3.9+, `pandas` (already a repo dependency via `sec-all-quarters.py`).
- `rapidfuzz` (optional but strongly recommended) — without it, the fuzzy
  path silently falls back to `difflib`, which is materially slower (see
  failure mode 5).
- No network access required — all source data (raw SEC ZIPs, the DOL/
  H-1B CSV) is already present locally in the repo.

## Annotated Commands

```bash
# Safe mode (default) -- the only mode that should run unattended.
python3 scripts/sec/entity-resolution.py \
  --sec <combined-sec.csv> --lca <80-days-csv> --output <path>
# Every matched row is fein_exact or name_exact. Zero name_fuzzy rows,
# guaranteed by the hard-stop gate, not by convention.

# Fuzzy mode -- requires a named human, and should be scoped, not run at
# full (currently impractical) scale.
python3 scripts/sec/entity-resolution.py \
  --sec <combined-sec.csv> --lca <80-days-csv> --output <path> \
  --allow-fuzzy --approved-by "Rohan Jauhari" \
  --fuzzy-sample-size 2000 --seed 42
```

## What It Produces

A resolved CSV (every SEC row, with `match_status`/`match_method`/
`match_score`/`lca_employer_name` columns) and a Markdown audit next to it,
reporting the real match-method breakdown and, when fuzzy matching ran,
who approved it and at what sample scope.

## Failure Modes (5, including drift and contract-violation)

1. **Drift.** `normalize_company_name()`'s legal-suffix stripping list
   (INC, LLC, CORP, LP, PLC, …) is a fixed, hand-maintained regex list. If
   the real-world company-naming conventions in a future SEC or DOL data
   refresh include a suffix not on that list (e.g., "GmbH", "S.A.", "PBC"),
   matches involving those companies silently degrade — no error, just a
   lower match rate that looks like "these companies aren't sponsors" when
   it's actually "the normalizer doesn't know this suffix yet."
2. **Contract-violation.** The script reads specific, hardcoded column
   names (`LCA_NAME_COLUMNS`, `SEC_NAME_COLUMNS`). If the DOL/H-1B CSV's
   schema changes column names in a future refresh (e.g.
   `mapped_student_employment_targets_v4.csv` renames `company_name`),
   every row silently falls to `unknown_fuzzy_disabled` with no error and
   no obvious signal that the failure is a schema mismatch, not an
   absence of real matches. A human reading only the match-rate summary
   could misdiagnose "the join stopped working" as "there really are no
   sponsors this quarter."
3. **Structural data gap: FEIN coverage is 0%, not degraded, zero.**
   Confirmed empirically against all 57,496 real SEC rows this run: none
   carry a FEIN. `fein_exact` — the highest-confidence match method the
   script implements — is currently **completely unusable** with this
   exact SEC Form D data source, not merely weak. Every real match this
   contribution found came from name-based matching alone. If a future
   SEC data refresh does carry a FEIN column, this changes; until then,
   name-normalization quality is the entire coverage story.
4. **Performance: the fuzzy path is unbatched and does not scale.**
   `fuzzy_extract_one()` calls `rapidfuzz.process.extractOne()` once per
   unmatched row against the *entire* ~30K-name candidate list — no index,
   no caching, no early termination. A full pass over the real 54,042
   unmatched rows did not complete in 5 minutes and was intentionally
   scoped down to a 2,000-row deterministic sample for this honest run.
   Not fixed here (an open DEV item in the recipe): a proper fuzzy-search index (e.g. a
   BK-tree, or blocking by first-letter/length before scoring) would make
   full-scale fuzzy resolution tractable; out of scope for this
   contribution, which prioritized the safety gate over performance.
5. **`sec-all-quarters.py`'s own extraction-path assumption is wrong,
   worked around, not fixed.** The script expects TSVs directly under each
   quarter directory; the real `extracted/` tree nests them one level
   deeper. This run used a read-only symlink shim in the scratchpad
   directory to work around it without touching the real `extracted/`
   tree — but the underlying script still has this defect for the next
   person who runs it without knowing to work around it.
