---
status: RUNNABLE-SAMPLE
todos_open: 2
last_gate: "Verification gate — real join run against 57,496 SEC companies x 30,369 DOL/H-1B companies; regression + break-attempt evidence recorded below. 2026-08-16"
attestation: null
recipe_version: 0.1.0
---

# sec-lca-entity-resolution — Resolve SEC Funding to DOL/H-1B Employer Records, Safely

## Executive Summary

`scripts/sec/entity-resolution.py` joins SEC Form D funding filings against
the DOL/H-1B "80 Days to Stay" employer list, so a company's real
sponsorship history can be attached to its real recent funding — this is
the mechanism that flips a company's sponsorship tier from `Unknown` to
something evidence-backed. The script existed in the repo, fully written,
and had **never been run against real data** — no RUN_LOG entry, no output
file anywhere. It also shipped with fuzzy name-matching enabled by default,
with no human-approval gate — a direct violation of this contribution
type's own stated bar ("must never enable fuzzy matching without a human
sign-off").

This recipe: (1) regenerates the real, full SEC Form D dataset from the raw
data already in the repo (no network calls — the ZIPs are already
downloaded, they were just never re-extracted into the git-ignored
`processed/` output), (2) fixes the fuzzy-matching gate so it is a real,
named-human hard stop, not a default-on threshold, (3) runs the real join
at full scale, and (4) deliberately tests whether the gate is protecting
against something real or decorative — it is: a manual review of a real,
deterministic sample of fuzzy matches at the script's own default threshold
found a **94% false-positive rate** (48 of 51 reviewed matches were
different companies that merely share word structure or a common fund/
series wrapper name).

## Required Reads

- `scripts/sec/entity-resolution.py` — the join logic under contribution.
- `scripts/sec/sec-flatten.py`, `scripts/sec/sec-all-quarters.py` — the
  existing, maintained scripts this recipe reuses to regenerate real SEC
  data locally, without any new network call.
- `data/80-days-to-stay/80-days-csv/mapped_student_employment_targets_v3.csv`
  — the DOL/H-1B employer list (30,369 companies) used as the LCA side of
  the join. Its own provenance is a pre-merged, undocumented black box (see
  `data/80-days-to-stay/data/SEC_DOL_H1b_data_mapped-entity-resolution-readiness-audit.md`)
  — this recipe does not touch or trust that file; it builds an
  independent, fully-audited join from scratch.
- `DATA_CONTRACT.md` — confirms `data/sec/form-d/processed/` and
  `data/sec/form-d/extracted/` are generated/source layers, not to be
  hand-edited, and that large generated files should not be committed.

## Phase Gates

1. **Source gate.** The four raw SEC Form D quarterly ZIPs
   (`data/sec/form-d/raw/2025q2_d.zip` … `2026q1_d.zip`) are present.
   Test: `ls data/sec/form-d/raw/*.zip | wc -l` → `4`.
2. **Regeneration gate.** The full (non-sample) processed JSON exists for
   all four quarters, matching the company counts already on record in
   `data/sec/form-d/processed/recent-sec-quarters-audit.md`
   (13,325 / 14,138 / 14,885 / 15,981).
   Test: reprocess and diff company counts against the audit file.
3. **Script-readiness gate.** `entity-resolution.py` parses and its
   hard-stop gate rejects `--allow-fuzzy` without `--approved-by`.
   Test: `python3 scripts/sec/entity-resolution.py --allow-fuzzy ...`
   (no `--approved-by`) must exit nonzero.
4. **Safe-run gate.** The default (no `--allow-fuzzy`) join completes and
   every matched row is `fein_exact` or `name_exact` only — never
   `name_fuzzy` — confirmed by reading the audit's match-method table.
5. **Approval gate.** Fuzzy matching, if run at all, requires a real
   `--approved-by "<name>"` value and is scoped (`--fuzzy-sample-size`)
   rather than silently run at full, expensive scale.
   **[TODO: DEV]** — the fuzzy pass has no batching/index and does not
   scale to the full ~54K-row unmatched set in reasonable time (see the
   human card). Full-scale fuzzy resolution is out of scope for this
   contribution; only the gate and a bounded, honest sample are shipped.
6. **Report gate.** `outputs/entity-resolution/` (or equivalent) contains
   the resolved CSV and its `-audit.md` for every run described in the
   honest-run write-up.

## Primary Stored Tools

- `scripts/sec/entity-resolution.py` — the join, fixed this contribution
  (hard-stop fuzzy gate, `--fuzzy-sample-size`, a real `write_csv` bug fix
  for mixed-shape rows).
- `scripts/sec/sec-all-quarters.py` — regenerates full processed SEC JSON
  from the already-downloaded raw ZIPs/extracted TSVs. **Known defect,
  not fixed here (out of scope):** it expects TSVs directly under each
  quarter directory, but the actual extraction layout nests them one level
  deeper (`extracted/2026q1-d/2026q1-d/*.tsv`). Worked around this run via
  a read-only symlink shim in the scratchpad directory — the real
  `extracted/` tree was never modified. **[TODO: DEV]** for whoever owns
  the extraction step: fix the path mismatch at the source.
- `scripts/sec/sec-flatten.py` — converts processed JSON to the CSV shape
  `entity-resolution.py` expects (`top_n=0` for the full set, not the
  default top-100).

## Workflow

1. Confirm the four raw ZIPs are present (Phase Gate 1).
2. Regenerate full processed JSON per quarter via `sec-all-quarters.py`
   (using the symlink-shim workaround for its path-nesting defect), or use
   the already-processed files if present and their counts match the
   on-record audit.
3. Flatten each quarter to CSV via `sec-flatten.py ... 0`, combine and
   deduplicate by `Accession_Number` into one CSV (57,496 rows after
   dedup, from 58,329 total records across quarters).
4. Run the join in **safe mode first, always**:
   `python3 scripts/sec/entity-resolution.py --sec <combined.csv> --lca <80-days.csv> --output <path>`
   — read the audit, confirm zero `name_fuzzy` rows.
5. Only if a human decides fuzzy matching is worth the false-positive risk
   for a specific, bounded review task, re-run with
   `--allow-fuzzy --approved-by "<real name>" --fuzzy-sample-size <N>`,
   and manually review every `name_fuzzy` row before trusting any of them
   as a real sponsorship signal.
6. Log the run in `logs/RUN_LOG.md`.

## Output Contract

### Agent log
Fields printed to stdout by the script itself: resolved-row count, output
paths. No separate JSON log — the `-audit.md` file is both the script's
own record and (per the Output Contract below) the human report, since a
match-method breakdown table is already human-readable.

### Human report
File: `<output>-audit.md`, next to the resolved CSV.
Reader: whoever is deciding whether to trust a company's sponsorship tier.
Fields: fuzzy threshold, whether fuzzy matching ran and who approved it,
per-method row counts and shares, and notes on how to read each method.
Decision enabled: whether a specific company's `Unknown` tier can be
upgraded, and on what evidence basis (exact match = trust it; fuzzy match
= do not trust without independent manual verification, regardless of
score).

## Verification Checks

- The safe-mode run's audit shows zero `name_fuzzy` rows and a nonzero
  `name_exact` count.
- `--allow-fuzzy` without `--approved-by` exits nonzero (tested, see honest
  run).
- The before/after coverage claim (raw-string match vs. normalized-name
  match) is computed from the same real combined CSV and DOL CSV used in
  the actual join, not estimated.
- The false-positive rate claimed for the fuzzy path is from a real,
  seeded, reproducible sample (`--seed 42 --fuzzy-sample-size 2000`), not
  a cherry-picked handful of examples.

## Stop Conditions

- Stop and do not trust any `name_fuzzy` row as evidence of real
  sponsorship history without independent manual confirmation — the
  measured false-positive rate at the script's own default threshold is
  too high to treat a fuzzy match as anything but a lead.
- Stop before running `--allow-fuzzy` against the full ~54K-row unmatched
  set — it is not batched/indexed and the honest run shows it does not
  finish in reasonable time; use `--fuzzy-sample-size` for any real review
  task until that gap is closed.
- Stop before committing the combined SEC CSV or the resolved output to
  git — both are large, fully regenerable from data already in the repo,
  and belong in the generated-data layer per `DATA_CONTRACT.md`, not
  tracked as source.
- Never treat the DOL/H-1B CSV's own `Total Approvals`/`Approval_Rate`
  fields as ground truth for a company found via this join without
  checking `data/80-days-to-stay/data/SEC_DOL_H1b_data_mapped-join-validation-audit.md`'s
  own caveats first — that file's provenance is independently unverified.

## Log Template

```
## [DATE] — sec-lca-entity-resolution run

- Mode: safe / fuzzy-sampled(N) / fuzzy-full
- Inputs: N SEC companies (M quarters), N DOL/H-1B companies
- Commands: [verbatim]
- Output: N matched (fein_exact/name_exact/name_fuzzy split), N unmatched
- Before/after (if computed): raw-match rate -> normalized-match rate
- False-positive spot-check (if fuzzy ran): N/M reviewed as false, method
- Open issues: [any]
```
