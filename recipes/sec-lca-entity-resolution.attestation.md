---
status: RUNNABLE-SAMPLE
todos_open: 0
last_gate: "Verification gate — real join, 57,496 x 30,369 companies. 2026-08-16"
attestation: null
recipe_version: 0.1.0
---

# sec-lca-entity-resolution — Verified-Data Attestation

## The Verified-vs-Inferred Boundary Table

| Field / claim | Label | Source |
|---|---|---|
| SEC company counts per quarter (13,325 / 14,138 / 14,885 / 15,981) | **script-output**, cross-checked | `sec-all-quarters.py` output, this run, matching the pre-existing `recent-sec-quarters-audit.md` exactly — an independent reproduction, not a copy |
| 57,496 unique SEC companies after dedup | **script-output** | My own combine-and-dedup step, real output, this run |
| 3,454 name_exact matches, 0 fein_exact matches | **script-output** | `entity-resolution.py` real run, this session, pasted in the honest run |
| 217 raw-string exact matches (the "before" baseline) | **script-output** | A separate, real computation against the same two real input files, this session |
| 16x improvement claim | **model-inference**, arithmetic on two script-outputs | `3454 / 217 = 15.9` |
| 51 fuzzy matches at threshold 0.88, sample size 2000 | **script-output** | `entity-resolution.py --allow-fuzzy --fuzzy-sample-size 2000 --seed 42`, real run |
| 94% false-positive rate among those 51 | **model-inference (my own manual classification)**, explicitly not verified ground truth | I read all 51 pairs myself and judged same-vs-different legal entity; I do not have access to a corporate registry to confirm this with certainty — stated as my judgment, not fact |
| 0% FEIN coverage in this SEC data source | **script-output** | Direct count over all 57,496 real rows, this session |
| `sec-all-quarters.py`'s path-nesting mismatch | **local-evidence** | Observed directly: the script failed with "Missing files" against the real `extracted/` tree; read the script's `os.listdir` logic to confirm the cause |
| The DOL/H-1B CSV's own join provenance is unverified | **local-evidence**, not this contribution's finding | Cited from the pre-existing `SEC_DOL_H1b_data_mapped-entity-resolution-readiness-audit.md`, read directly, not re-derived |
| Real personal data | **N/A — none used** | Every input is either public SEC filings or the repo's own bundled DOL/H-1B research dataset; no `data/ats/` or `private/` content touched |
| Any external API/network call | **N/A — none made** | All source data (raw ZIPs, DOL CSV) was already present locally; regeneration used only local files |

## Every Number Traces

| Number | Script | Real Command |
|---|---|---|
| 13,325 / 14,138 / 14,885 / 15,981 companies per quarter | `scripts/sec/sec-all-quarters.py` | Run via a symlink-shimmed `extracted/` tree, this session |
| 57,496 unique companies | Combine step (ad hoc, documented in the honest run) | Deduped by `Accession_Number` |
| 3,454 / 57,496 = 6.01% | `scripts/sec/entity-resolution.py` (safe mode) | `python3 scripts/sec/entity-resolution.py --sec ... --lca ... --output ...` |
| 217 / 57,496 = 0.38% | Ad hoc comparison script, same two input files | Pasted verbatim in the honest run |
| 51 fuzzy matches, 2000-row sample | `entity-resolution.py --allow-fuzzy --fuzzy-sample-size 2000 --seed 42` | Real run, real output file `/tmp/resolved-fuzzy-sample.csv` |
| 48/51 false positives | My own read of all 51 rows, printed in the honest run | Not a script output — a stated, labeled human judgment |

## The Ethics Gate

### (a) Privacy

No personal data of any kind is touched by this contribution. The SEC data
is public regulatory filings; the DOL/H-1B CSV is the repo's own bundled
research dataset (`data/80-days-to-stay/`), not personal application data.
`npm run doctor` findings are unrelated to this branch's diff (same
pre-existing `search/resume.json` flag documented in the gate-behavior-
harness contribution's attestation, from an unrelated 2026-06-25 exercise).
Large generated files (the 14MB combined SEC CSV, the resolved-join
outputs) are **not committed** — they live in `/tmp` during this run and
are fully reproducible from the raw ZIPs already in the repo, per
`DATA_CONTRACT.md`'s guidance against committing large generated data.

### (b) Honesty

This contribution does not claim: that the 3,454 `name_exact` matches are
all correct (stated explicitly as strong-evidence-not-certainty); that
fuzzy matching is safe to use unattended (the opposite — 94% of a real
sample were false positives, which is *why* the hard-stop gate exists);
that the underlying DOL/H-1B CSV's own provenance is now verified (it is
not, and this contribution says so, citing the pre-existing audit rather
than re-litigating or hiding it); or that the fuzzy path is production-
ready at scale (it explicitly is not — the performance failure mode is
named, and the honest run shows the actual timeout, not a hypothetical
one).

Gate passes: **yes** — every real number traces to a script I actually
ran this session, and the one number that is my own judgment (the 94%
false-positive classification) is labeled as such, not presented as
verified fact.
