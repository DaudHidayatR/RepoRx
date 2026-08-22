import { describe, expect, test } from 'bun:test';
import { analyzeRepository } from './core';
import { loadZip } from './archive';
import { buildDemoZip } from '../scripts/build_demo_fixture';
const DEMO_RULES = ['DEP-002', 'DOC-002', 'DOC-003', 'GHA-001', 'GHA-002', 'GHA-002', 'GHA-004', 'REP-002', 'SEC-002'];

async function demoResult() {
  const file = new File([buildDemoZip()], 'demo-repository.zip', { type: 'application/zip' });
  return analyzeRepository(await loadZip(file, () => {}, 'zip', 'RepoRx Demo Repository'));
}

describe('demo fixture', () => {
  test('produces the exact expected rule set through the real scanner', async () => {
    const r = await demoResult();
    expect(r.findings.map(f => f.ruleId).sort()).toEqual(DEMO_RULES);
  });

  test('is deterministic across runs', async () => {
    const a = await demoResult(), b = await demoResult();
    expect(a.findings.map(f => [f.ruleId, f.file, f.line])).toEqual(b.findings.map(f => [f.ruleId, f.file, f.line]));
    expect(a.summary.counts).toEqual(b.summary.counts);
    expect(a.topFixes.map(f => f.ruleId)).toEqual(b.topFixes.map(f => f.ruleId));
  });

  test('uses only synthetic credentials', async () => {
    const r = await demoResult();
    for (const f of r.findings.filter(f => f.category === 'secret')) {
      expect(f.evidence).not.toContain('DEMO');
    }
    expect(r.summary.findings).toBe(9);
  });

  test('demo zip is byte-stable', () => {
    const a = buildDemoZip(), b = buildDemoZip();
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });
});
