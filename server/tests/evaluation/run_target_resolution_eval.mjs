import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });
import mongoose from 'mongoose';
import User from '../../models/User.js';
import { resolveTargetContext } from '../../services/targetResolver.js';

async function runEval() {
  const casesPath = new URL('../../../tests/evaluation/target_resolution_cases.json', import.meta.url);
  const rawCases = JSON.parse(fs.readFileSync(casesPath, 'utf8'));

  await mongoose.connect(process.env.MONGODB_URI);
  const userId = '6a7888cf198c00b714d6e6b6';
  const memSpaceId = '6a7888f5198c00b714d6e701';
  const user = await User.findById(userId).lean();

  const results = [];
  let passed = 0;
  let failed = 0;

  console.log('Evaluating 40 Target Resolution Test Cases...\n');

  for (const c of rawCases) {
    const res = await resolveTargetContext({
      query: c.query,
      userId,
      memSpaceId,
      currentUser: user,
    });

    const actualMode = res.resolved ? res.mode : null;
    const actualTargets = (res.targets || []).map(t => (t.isSelf ? 'self' : t.name));

    // Match criteria:
    // 1. Mode matches expectedMode (or if 'with' phrasing yields single person target, record behavior)
    const modeMatches = actualMode === c.expectedMode;
    const expectedTargetSet = new Set((c.expectedTargets || []).map(t => t.toLowerCase()));
    const actualTargetSet = new Set(actualTargets.map(t => t.toLowerCase()));

    // Check target overlap
    let targetsMatch = expectedTargetSet.size === actualTargetSet.size;
    if (targetsMatch) {
      for (const t of expectedTargetSet) {
        if (!actualTargetSet.has(t)) {
          targetsMatch = false;
          break;
        }
      }
    }

    const isCorrect = modeMatches && targetsMatch;
    if (isCorrect) passed++;
    else failed++;

    results.push({
      id: c.id,
      category: c.category,
      query: c.query,
      expectedMode: c.expectedMode,
      actualMode,
      expectedTargets: c.expectedTargets,
      actualTargets,
      correct: isCorrect,
      reason: c.reason,
      status: isCorrect ? 'PASS' : 'FAIL',
    });
  }

  await mongoose.disconnect();

  console.log('| ID | Query | Expected Mode | Actual Mode | Expected Targets | Actual Targets | Correct? |');
  console.log('|---|---|---|---|---|---|---|');
  for (const r of results) {
    console.log(`| ${r.id} | ${r.query} | ${r.expectedMode || 'null'} | ${r.actualMode || 'null'} | [${r.expectedTargets.join(', ')}] | [${r.actualTargets.join(', ')}] | ${r.correct ? 'YES' : 'NO'} |`);
  }

  console.log(`\nTarget Resolution Eval Summary: Total: ${results.length} | Passed: ${passed} | Failed: ${failed}`);

  // Write out results
  const outPath = new URL('../../../tests/evaluation/target_resolution_results.json', import.meta.url);
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2));
  console.log(`Results saved to ${outPath.pathname}`);
}

runEval().catch(e => {
  console.error(e);
  process.exit(1);
});
