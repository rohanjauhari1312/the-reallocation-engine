#!/usr/bin/env node
// test-gates.mjs — gate-behavior harness for the Bayesian Role Scorer (Ch.11).
//
// Closes a real, currently-open gap: role-scorer.mjs has no automated test
// proving its central claim — "liveness and timeline are GATES (multipliers),
// not votes (addends)" — a claim the scorer's own header comment makes but
// nothing in the repo verifies. This harness black-box tests the real CLI
// (`node scripts/score/role-scorer.mjs <fixture> --out-dir <tmp>`), the exact
// path `npm run score` and every recipe that calls it actually exercise —
// not an internal function import, so a passing harness proves the shipped
// behavior, not a refactored stand-in for it.
//
// Run: node scripts/score/test-gates.mjs
// Or, to prove it catches the bug it targets, point it at a different
// scorer file: SCORER_PATH=/path/to/broken-copy.mjs node scripts/score/test-gates.mjs
//
// Every fixture below is synthetic and hand-authored in this file — no
// personal data, no data/ats/ content (DATA_CONTRACT.md privacy rule).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCORER_PATH = process.env.SCORER_PATH || path.join(__dirname, 'role-scorer.mjs');

function runScorer(roles, profile) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-harness-'));
  const inputPath = path.join(tmpDir, 'roles.json');
  fs.writeFileSync(inputPath, JSON.stringify(roles, null, 2));
  const args = [SCORER_PATH, inputPath, '--out-dir', tmpDir];
  if (profile) {
    const profilePath = path.join(tmpDir, 'profile.json');
    fs.writeFileSync(profilePath, JSON.stringify(profile, null, 2));
    args.push('--profile', profilePath);
  }
  execFileSync('node', args, { encoding: 'utf8' });
  const out = JSON.parse(fs.readFileSync(path.join(tmpDir, 'role-scores.json'), 'utf8'));
  fs.rmSync(tmpDir, { recursive: true, force: true });
  return out.roles;
}

function runScorerRaw(roleJsonText) {
  // for malformed-input tests: write raw text (possibly invalid JSON) and
  // capture stdout/stderr/exit code rather than assuming success.
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-harness-raw-'));
  const inputPath = path.join(tmpDir, 'roles.json');
  fs.writeFileSync(inputPath, roleJsonText);
  let result;
  try {
    const stdout = execFileSync('node', [SCORER_PATH, inputPath, '--out-dir', tmpDir], { encoding: 'utf8' });
    result = { ok: true, stdout, status: 0 };
  } catch (e) {
    result = { ok: false, stdout: e.stdout?.toString() || '', stderr: e.stderr?.toString() || '', status: e.status };
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
  return result;
}

const strong = {
  role_id: 'strong', company: 'Acme', title: 'Eng',
  sponsorship: { p: 0.90, tier: 'Proven', source: 'record' },
  fit: { p: 0.85, source: 'model-judgment' },
};

test('A — baseline: strong votes, healthy gates -> Apply, composite matches hand math', () => {
  const [r] = runScorer([{ ...strong, liveness: { factor: 1 }, timeline: { factor: 1 } }]);
  // hand math: (0.90*0.35 + 0.85*0.30) * 1 * 1 = 0.315 + 0.255 = 0.57
  assert.ok(Math.abs(r.composite - 0.57) < 0.001, `expected composite ~0.57, got ${r.composite}`);
  assert.equal(r.recommendation, 'Apply');
});

test('B — liveness gate zeros the composite regardless of strong votes', () => {
  const [r] = runScorer([{ ...strong, liveness: { factor: 0 }, timeline: { factor: 1 } }]);
  assert.equal(r.composite, 0, `a dead posting must zero the composite; got ${r.composite}`);
  assert.equal(r.recommendation, 'Skip');
  assert.match(r.reason, /gated/i);
  assert.match(r.reason, /liveness/i);
});

test('C — timeline gate zeros the composite regardless of strong votes', () => {
  const [r] = runScorer([{ ...strong, liveness: { factor: 1 }, timeline: { factor: 0 } }]);
  assert.equal(r.composite, 0, `an impossible start date must zero the composite; got ${r.composite}`);
  assert.equal(r.recommendation, 'Skip');
  assert.match(r.reason, /gated/i);
  assert.match(r.reason, /timeline/i);
});

test('D — gate boundary: factor <= 0.05 is "closed" (gated path); 0.051 is not', () => {
  const [atBoundary] = runScorer([{ ...strong, liveness: { factor: 1 }, timeline: { factor: 0.05 } }]);
  const [justAbove] = runScorer([{ ...strong, liveness: { factor: 1 }, timeline: { factor: 0.051 } }]);
  assert.match(atBoundary.reason, /gated/i, 'factor exactly at the 0.05 threshold must take the explicit gated path');
  assert.doesNotMatch(justAbove.reason, /gated/i, 'factor just above 0.05 must NOT take the explicit gated path (it is merely a heavy discount, still classified by composite)');
  assert.equal(justAbove.recommendation, 'Skip', 'still ends up Skip via the ordinary composite-vs-floor threshold, not the gate path -- both outcomes are Skip, only the REASON differs, which is the point of this test');
});

test('E — gate is multiplicative: halving liveness exactly halves the composite', () => {
  const [full] = runScorer([{ ...strong, liveness: { factor: 1 }, timeline: { factor: 1 } }]);
  const [halved] = runScorer([{ ...strong, liveness: { factor: 0.5 }, timeline: { factor: 1 } }]);
  assert.ok(
    Math.abs(halved.composite - full.composite * 0.5) < 0.001,
    `expected exactly half of ${full.composite}, got ${halved.composite} -- if this fails, the gate is no longer a pure multiplier`
  );
});

test('F — contrast: a near-zero VOTE (sponsorship) does NOT gate the way liveness/timeline do', () => {
  const [r] = runScorer([{
    role_id: 'low-sponsor', company: 'Acme', title: 'Eng',
    sponsorship: { p: 0.01, tier: 'Unknown', source: 'record' },
    fit: { p: 0.90, source: 'model-judgment' },
    liveness: { factor: 1 }, timeline: { factor: 1 },
  }]);
  // hand math: (0.01*0.35 + 0.90*0.30) * 1 * 1 = 0.0035 + 0.27 = 0.2735 -> Consider band, not gated
  assert.notEqual(r.composite, 0, 'a low VOTE must not zero the composite the way a closed GATE does');
  assert.doesNotMatch(r.reason, /gated/i, 'sponsorship is a vote, not a gate -- it must never produce a "gated" reason');
  assert.equal(r.recommendation, 'Consider');
});

test('G — an override with no documented reason is ignored (machine recommendation stands)', () => {
  const [r] = runScorer([{
    ...strong, liveness: { factor: 0 }, timeline: { factor: 1 },
    override: { decision: 'Apply' }, // no reason
  }]);
  assert.equal(r.recommendation, 'Skip', 'an undocumented override must not change the outcome');
  assert.ok(r.override && r.override._warning, 'an undocumented override must be flagged, not silently dropped');
});

test('H — an override with a documented reason does change the outcome, and the machine verdict is preserved for audit', () => {
  const [r] = runScorer([{
    ...strong, liveness: { factor: 0 }, timeline: { factor: 1 },
    override: { decision: 'Apply', reason: 'Recruiter confirmed live posting by phone; portal not yet updated.' },
  }]);
  assert.equal(r.recommendation, 'Apply', 'a documented override must change the final recommendation');
  assert.equal(r.machine_recommendation, 'Skip', 'the machine\'s original (gated) verdict must remain visible in the trace, not be overwritten');
});

test('I — profile-conditional weighting: a non-sponsorship-needing profile zeroes the sponsorship weight entirely', () => {
  const usCitizenProfile = { authorization: 'US Citizen' };
  const [withStrongSponsor] = runScorer(
    [{ ...strong, liveness: { factor: 1 }, timeline: { factor: 1 } }],
    usCitizenProfile
  );
  const [withZeroSponsor] = runScorer(
    [{ ...strong, sponsorship: { p: 0.0, tier: 'None', source: 'record' }, liveness: { factor: 1 }, timeline: { factor: 1 } }],
    usCitizenProfile
  );
  assert.equal(
    withStrongSponsor.composite, withZeroSponsor.composite,
    'once a profile does not need sponsorship, the sponsorship vote must contribute nothing -- strong and zero sponsorship must score identically'
  );
  // hand math: fit alone, weight 0.30 -> 0.85*0.30 = 0.255
  assert.ok(Math.abs(withZeroSponsor.composite - 0.255) < 0.001, `expected ~0.255 (fit only), got ${withZeroSponsor.composite}`);
});

test('J — missing liveness/timeline fields default to an OPEN gate (factor=1), not a closed one', () => {
  const [r] = runScorer([{
    role_id: 'no-gates-declared', company: 'Acme', title: 'Eng',
    sponsorship: { p: 0.90, tier: 'Proven', source: 'record' },
    fit: { p: 0.85, source: 'model-judgment' },
    // liveness and timeline entirely absent from the record
  }]);
  assert.equal(r.composite, 0.57, 'absent gate fields must default to factor=1 (open), matching the documented ?? 1 fallback -- NOT default to closed/zero');
  assert.equal(r.recommendation, 'Apply');
});

test('K — out-of-range gate factor (>1) is not clamped -- the scorer trusts its input, a real risk worth knowing about', () => {
  const [r] = runScorer([{ ...strong, liveness: { factor: 1.5 }, timeline: { factor: 1 } }]);
  // hand math: 0.57 * 1.5 = 0.855 -- an out-of-range upstream value inflates the composite silently
  assert.ok(Math.abs(r.composite - 0.855) < 0.001, `expected 0.855 (unclamped), got ${r.composite}`);
  assert.ok(r.composite > 0.57, 'documents that the scorer does not validate factor is within [0,1] -- an upstream bug feeding liveness=1.5 would silently inflate every composite it touches');
});

test('L — multiple roles scored in one batch do not cross-contaminate', () => {
  const results = runScorer([
    { ...strong, role_id: 'role-A', liveness: { factor: 0 }, timeline: { factor: 1 } },   // should gate to Skip
    { ...strong, role_id: 'role-B', liveness: { factor: 1 }, timeline: { factor: 1 } },   // should Apply
  ]);
  const a = results.find((r) => r.role_id === 'role-A');
  const b = results.find((r) => r.role_id === 'role-B');
  assert.equal(a.recommendation, 'Skip', 'role A gated by its own liveness=0 must not be affected by role B in the same batch');
  assert.equal(b.recommendation, 'Apply', 'role B with healthy gates must not be affected by role A being gated in the same batch');
  assert.notEqual(a.composite, b.composite, 'sanity: the two roles must not have been accidentally merged or overwritten');
});

test('M — a role missing the fit field entirely silently contributes zero from that vote, not an error', () => {
  const [r] = runScorer([{
    role_id: 'no-fit', company: 'Acme', title: 'Eng',
    sponsorship: { p: 0.90, tier: 'Proven', source: 'record' },
    // fit entirely absent
    liveness: { factor: 1 }, timeline: { factor: 1 },
  }]);
  // hand math: sponsorship only, 0.90*0.35 = 0.315 -- below apply_threshold 0.30? no, 0.315 >= 0.30
  assert.ok(Math.abs(r.composite - 0.315) < 0.001, `expected 0.315 (sponsorship only, fit silently missing), got ${r.composite}`);
  assert.equal(r.trace.votes.find((v) => v.factor === 'fit'), undefined, 'a missing fit field must be silently absent from the vote trace, not present as a zero-value vote -- documents that "no fit assessment" and "fit assessed at zero" are indistinguishable in the output, a real ambiguity');
});

test('N — malformed JSON input fails loudly (nonzero exit), not silently', () => {
  const result = runScorerRaw('{ this is not valid json ');
  assert.notEqual(result.status, 0, 'malformed input must not exit 0 -- a silent success on garbage input would be far worse than a crash');
});

test('O — an empty roles array scores zero roles without crashing', () => {
  const results = runScorer([]);
  assert.deepEqual(results, [], 'an empty batch must produce an empty result, not an error and not a crash');
});
