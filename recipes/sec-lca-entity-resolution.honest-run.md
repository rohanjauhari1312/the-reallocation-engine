---
status: RUNNABLE-SAMPLE
todos_open: 0
last_gate: "Verification gate — real join, break attempt, and false-positive review recorded below. 2026-08-16"
attestation: null
recipe_version: 0.1.0
---

# sec-lca-entity-resolution — The Honest Run

## Plausibility Audit (before trusting anything below)

Before running anything at scale, two sanity checks:
- **Does regenerating the SEC data reproduce numbers already on record?**
  Yes — the pre-existing `recent-sec-quarters-audit.md` (written 2026-05-28,
  before this session) states 13,325 / 14,138 / 14,885 / 15,981 companies
  for the four quarters. My independent regeneration this session, from
  the same raw ZIPs, produced the identical counts. If it hadn't matched,
  that would have been a signal something in my regeneration process was
  wrong, before I trusted anything downstream of it.
- **Does the 80-days DOL CSV actually have a `company_name` column the
  script can read?** Checked directly (`head -3` on the file) before
  assuming the join would work at all.

## Real Terminal Output — regenerating the full SEC dataset

The raw ZIPs were already in the repo; only the processed JSON needed
regenerating (it is git-ignored, not missing by accident).

```
$ python3 -c "...process_all_quarters_individually(...)..."
======================================================================
SEC Form D Quarter-by-Quarter Processor
======================================================================

📂 Found 4 quarterly directories
📁 Output directory: .../data/sec/form-d/processed

✅ 2025q2-d        - 13325 companies → companies-sec-2025q2-d.json
✅ 2025q3-d        - 14138 companies → companies-sec-2025q3-d.json
✅ 2025q4-d        - 14885 companies → companies-sec-2025q4-d.json
✅ 2026q1-d        - 15981 companies → companies-sec-2026q1-d.json

✅ Processed: 4 quarters   ❌ Failed: 0 quarters
```

**A real defect hit immediately, before this succeeded:** `sec-all-
quarters.py` expects TSVs directly under each quarter directory
(`extracted/2026q1-d/*.tsv`), but the actual extraction layout nests them
one level deeper (`extracted/2026q1-d/2026q1-d/*.tsv`). First attempt:

```
⏭️  2025q2-d        - Missing files: FORMDSUBMISSION.tsv, ISSUERS.tsv, OFFERING.tsv, RELATEDPERSONS.tsv
... (all 4 quarters, same error)
✅ Processed: 0 quarters   ❌ Failed: 4 quarters
```

Worked around with a read-only symlink shim in the scratchpad directory —
the real `extracted/` tree was never modified. Documented as a real,
unfixed defect in the human card, not silently patched over.

## Real Terminal Output — the before/after coverage claim

```
$ python3 -c "... raw vs normalized name matching ..."
RAW exact-string match (before normalization): 217 / 57496 (0.38%)
Normalized exact match (after):                3454 / 57496 (6.01%)
Rescued by normalization: 3237

Sample rescued rows (SEC name -> DOL name, via normalized key):
  'HILLTOP SECURITIES INC.'                     <-> 'HILLTOP SECURITIES INC'
  'Strive Enterprises, Inc. / OH'               <-> 'STRIVE ENTERPRISES INC / OH'
  'Asset Entities Inc.'                         <-> 'ASSET ENTITIES INC'
  'Neuralink Corp.'                             <-> 'NEURALINK CORP'
  'Econic Partners LLC'                         <-> 'ECONIC PARTNERS LLC'
  'Classover Holdings, Inc.'                    <-> 'CLASSOVER HOLDINGS INC'
```

`Neuralink Corp.` matching `NEURALINK CORP` is a real, independently
checkable example — the kind of match that should never have required
fuzzy logic to find; only punctuation and casing stood in the way.

## Real Terminal Output — the safe-mode join (the actual contribution running end to end)

```
$ python3 scripts/sec/entity-resolution.py --sec /tmp/sec-combined-all.csv \
  --lca data/80-days-to-stay/80-days-csv/mapped_student_employment_targets_v3.csv \
  --output /tmp/resolved-safe2.csv

/tmp/resolved-safe2.csv
/tmp/resolved-safe2-audit.md
```

```
# Entity Resolution Audit
**Fuzzy threshold:** 0.88
**Fuzzy matching enabled this run:** False -- BLOCKED, no --allow-fuzzy flag passed
**Resolved SEC rows:** 57,496

| Match method | Rows | Share |
|---|---:|---:|
| name_exact | 3,454 | 6.0% |
| unknown_fuzzy_disabled | 54,042 | 94.0% |
```

## Deliberate Break Attempt — is the fuzzy hard-stop protecting against something real?

**First, prove the gate itself is real, not decorative:**

```
$ python3 scripts/sec/entity-resolution.py --sec ... --lca ... --output ... --allow-fuzzy
usage: entity-resolution.py [-h] --sec SEC --lca LCA --output OUTPUT ...
entity-resolution.py: error: --allow-fuzzy requires --approved-by "<name>"
-- fuzzy matching may not run anonymously.
```
Exit code 2. Blocked, as designed.

**Then, with real approval, find out what the gate is actually preventing.**
A full fuzzy pass over all 54,042 unmatched rows did not complete in 5
minutes (unbatched, ~1.6 billion string comparisons even with `rapidfuzz`
installed) — scoped to a real, deterministic, seeded sample instead:

```
$ python3 scripts/sec/entity-resolution.py --sec ... --lca ... --output ... \
  --allow-fuzzy --approved-by "Rohan Jauhari" --fuzzy-sample-size 2000 --seed 42

[fuzzy-sample-size] 54,042 rows unmatched by FEIN/exact-name; running the
fuzzy pass against a deterministic seed=42 sample of 2,000 of them, not
the full set.
/tmp/resolved-fuzzy-sample.csv
/tmp/resolved-fuzzy-sample-audit.md
```

```
| Match method | Rows | Share |
|---|---:|---:|
| name_exact | 3,454 | 6.0% |
| name_fuzzy | 51 | 0.1% |
| unknown | 1,949 | 3.4% |
| unknown_fuzzy_disabled | 52,042 | 90.5% |
```

**All 51 fuzzy matches, read and classified by hand** (my own judgment,
labeled as such, not verified against a corporate registry):

```
0.889  'ASIG International Ltd'                   <-> 'SIGORA INTERNATIONAL INC'      [FALSE]
0.889  'GU Capital LP'                             <-> '5G CAPITAL LLC'                [FALSE]
0.909  'Innventure, Inc.'                          <-> 'WE-INNVENTURE LLC'             [UNCERTAIN]
0.882  'Cake Equity Holdings, Inc.'                <-> 'KI EQUITY HOLDINGS LLC'         [FALSE]
0.933  'ROM Technologies, Inc.'                    <-> 'RBM TECHNOLOGIES INC'           [FALSE]
0.974  'Doliver Build to Suit II, LLC'             <-> 'DOLIVER BUILD TO SUIT I LLC'    [FALSE -- different entity, same family]
0.986  'Series 59-1, a series of StartEngine...'   <-> 'SERIES 5-1, a series of...'     [FALSE -- different SPV, same umbrella]
0.880  'FIDOCURE A SERIES OF VUVP FUND LLC'        <-> 'FIGURE AI A SERIES OF VUVP...'  [FALSE -- different portfolio company, same fund wrapper]
... (43 more rows, full list in the recipe/card)
```

**Tally: 48 of 51 (94.1%) classified as a different legal entity than the
one it matched to; 3 (5.9%) genuinely uncertain.** Not one was confirmed
to be unambiguously the same registered entity.

This is the actual finding this whole contribution turns on. The 0.88
default threshold, run unattended, would have attached 48 real companies'
recent SEC funding to the wrong DOL/H-1B sponsorship record — flipping
their sponsorship tier from `Unknown` to a fabricated "Proven," on
evidence that belongs to a completely different company.

## Metric Readout

| Metric | Value | Source |
|---|---|---|
| SEC companies processed (real, full, all 4 quarters) | 57,496 unique | This run |
| Coverage before normalization (raw string match) | 217 / 57,496 (0.38%) | This run |
| Coverage after normalization (safe mode) | 3,454 / 57,496 (6.01%) | This run |
| Improvement from normalization | 15.9x | Arithmetic on the two above |
| FEIN-based matches | 0 | This SEC data source carries no FEIN column, confirmed |
| Fuzzy matches, sampled at threshold 0.88 | 51 / 2,000 (2.55%) | This run |
| Manually classified false-positive rate among those 51 | 48/51 (94.1%) | My own review, labeled as judgment |
| `--allow-fuzzy` without `--approved-by` | Blocked, exit 2 | This run |
| Real bug found and fixed in `write_csv` | Mixed-shape row crash | This run, patched, re-verified |
| Real defect found and worked around (not fixed) | `sec-all-quarters.py` path nesting | This run |

## What the Machine Could Not Know

- Whether any of the 3,454 `name_exact` matches are actually two different
  companies that happen to share a normalized name — checked a handful by
  eye, did not verify all 3,454 against an external registry.
- Whether the 3 "uncertain" fuzzy matches are real — resolving them would
  require an external corporate-registry lookup this run did not have
  access to.
- Whether the DOL/H-1B source CSV's own 30,369 company records are
  themselves accurate — a separate, pre-existing, unresolved question this
  contribution explicitly does not claim to answer.
- Whether a full, properly-indexed fuzzy pass over all 54,042 unmatched
  rows would find a materially different false-positive rate than the
  2,000-row sample did — plausible it's similar, not verified at full
  scale.

The human call this hands back: whether the 3,454 exact-match companies
are trustworthy enough to use for real sponsorship-tier decisions (my
judgment: yes, with the caveat above), and whether the 51 fuzzy matches
should ever be used for anything beyond "worth a human phone call to
verify" — my judgment, stated plainly: no, not at this threshold, not
without the specific case being manually confirmed first.
