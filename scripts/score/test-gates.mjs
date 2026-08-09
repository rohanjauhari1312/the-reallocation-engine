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

function runScorer(roles) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-harness-'));
  const inputPath = path.join(tmpDir, 'roles.json');
  fs.writeFileSync(inputPath, JSON.stringify(roles, null, 2));
  execFileSync('node', [SCORER_PATH, inputPath, '--out-dir', tmpDir], { encoding: 'utf8' });
  const out = JSON.parse(fs.readFileSync(path.join(tmpDir, 'role-scores.json'), 'utf8'));
  fs.rmSync(tmpDir, { recursive: true, force: true });
  return out.roles;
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
