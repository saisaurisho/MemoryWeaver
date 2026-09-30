import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

const envPath = fileURLToPath(new URL('../.env', import.meta.url));
dotenv.config({ path: envPath });

import mongoose from 'mongoose';
import User from '../models/User.js';
import { UnifiedRetrievalOrchestrator } from '../services/unifiedRetrieval.js';
import EntityRetrievalProvider from '../services/providers/entityProvider.js';
import ImageRetrievalProvider from '../services/providers/imageProvider.js';
import MemoryStructuredProvider from '../services/providers/memoryProvider.js';
import PlaceRetrievalProvider from '../services/providers/placeProvider.js';
import GraphRetrievalProvider from '../services/providers/graphProvider.js';
import { resolveTargetContext } from '../services/targetResolver.js';
import { CandidateCategory } from '../services/targetContext.js';
import {
  scorePersonCandidate,
  scoreRelationshipCandidate,
} from '../services/relevanceScorer.js';

function computeDCG(ranks, k = 5) {
  let dcg = 0;
  for (let i = 0; i < Math.min(ranks.length, k); i++) {
    const rel = ranks[i];
    dcg += (Math.pow(2, rel) - 1) / Math.log2(i + 2);
  }
  return dcg;
}

function computeNDCG(actualGrades, idealGrades, k = 5) {
  const dcg = computeDCG(actualGrades, k);
  const idcg = computeDCG([...idealGrades].sort((a, b) => b - a), k);
  if (idcg === 0) return 0;
  return dcg / idcg;
}

async function runScoringAblationBenchmark() {
  const gtPath = fileURLToPath(new URL('../../evaluation/ground_truth.json', import.meta.url));
  const queriesPath = fileURLToPath(new URL('../../evaluation/queries.json', import.meta.url));

  const gtData = JSON.parse(fs.readFileSync(gtPath, 'utf8'));
  const queriesData = JSON.parse(fs.readFileSync(queriesPath, 'utf8'));

  await mongoose.connect(process.env.MONGODB_URI);
  const userId = gtData.dataset_metadata?.userId || '6a7888cf198c00b714d6e6b6';
  const memSpaceId = gtData.dataset_metadata?.memSpaceId || '6a7888f5198c00b714d6e701';
  const user = await User.findById(userId).lean();

  const providers = [
    new EntityRetrievalProvider(),
    new ImageRetrievalProvider(),
    new MemoryStructuredProvider(),
    new PlaceRetrievalProvider(),
    new GraphRetrievalProvider(),
  ];

  // Target queries with multiple / relationship targets where score(A)+score(B) is applicable
  const targetQueries = queriesData.filter(
    (q) => (q.category === 'RELATIONSHIP' || q.category === 'MULTI_PERSON') && q.target_people.length >= 2
  );

  console.log(`========================================================================`);
  console.log(`BENCHMARK: Naive score(A)+score(B) Baseline vs Proposed Joint Scorer`);
  console.log(`Evaluating ${targetQueries.length} Relationship/Multi-Person Queries`);
  console.log(`========================================================================\n`);

  const queryComparisons = [];

  let aggBaselineP5 = 0;
  let aggBaselineR5 = 0;
  let aggBaselineNDCG5 = 0;
  let aggBaselineMRR = 0;
  let aggBaselineTop1Precision = 0;
  let aggBaselineCoPresenceRatio = 0;

  let aggProposedP5 = 0;
  let aggProposedR5 = 0;
  let aggProposedNDCG5 = 0;
  let aggProposedMRR = 0;
  let aggProposedTop1Precision = 0;
  let aggProposedCoPresenceRatio = 0;

  for (const qItem of targetQueries) {
    const qId = qItem.id;
    const query = qItem.query;
    const gtItem = gtData.ground_truth.find((g) => g.query_id === qId);

    // Ground truth mappings
    const expectedMediaMap = new Map();
    if (gtItem?.expected_media) {
      for (const m of gtItem.expected_media) {
        expectedMediaMap.set(m.mediaId, m);
      }
    }
    const expectedMemoryMap = new Map();
    if (gtItem?.expected_memories) {
      for (const mem of gtItem.expected_memories) {
        expectedMemoryMap.set(mem.memoryId, mem);
      }
    }

    // Resolve targets
    const targetContext = await resolveTargetContext({
      query,
      userId,
      memSpaceId,
      currentUser: user,
    });

    const targets = targetContext.targets || [];
    const [targetA, targetB] = targets;

    if (!targetA || !targetB) {
      console.warn(`[Skip] Insufficient targets resolved for ${qId}: "${query}"`);
      continue;
    }

    // Gather candidate pool from providers
    const retrievalParams = {
      userId,
      memSpaceId,
      query,
      targetContext,
      limit: 30,
    };

    const rawCandidates = [];
    for (const p of providers) {
      if (p.canHandle(retrievalParams)) {
        try {
          const res = await p.retrieve(retrievalParams);
          if (res && Array.isArray(res.memories)) {
            rawCandidates.push(...res.memories);
          } else if (Array.isArray(res)) {
            rawCandidates.push(...res);
          }
        } catch (pErr) {
          console.warn(`[Benchmark] Provider ${p.name} failed:`, pErr.message);
        }
      }
    }

    // Deduplicate candidate pool
    const candidateMap = new Map();
    for (const item of rawCandidates) {
      const canonicalId = item.id || item.memoryId;
      if (!canonicalId) continue;
      if (candidateMap.has(canonicalId)) {
        const ex = candidateMap.get(canonicalId);
        if (item.bothInSameMedia) ex.bothInSameMedia = true;
        if (item.bothInSameMemory) ex.bothInSameMemory = true;
        if (item.matchedTargetIds?.length) {
          ex.matchedTargetIds = [...new Set([...(ex.matchedTargetIds || []), ...item.matchedTargetIds])];
        }
        if (item.peopleIds?.length) {
          ex.peopleIds = [...new Set([...(ex.peopleIds || []), ...item.peopleIds])];
        }
        if (item.personNames?.length) {
          ex.personNames = [...new Set([...(ex.personNames || []), ...item.personNames])];
        }
      } else {
        candidateMap.set(canonicalId, { ...item });
      }
    }

    const candidatePool = Array.from(candidateMap.values());
    if (!candidatePool.length) {
      console.warn(`[Skip] Empty candidate pool for ${qId}: "${query}"`);
      continue;
    }

    // ---------------------------------------------------------
    // 1. BASELINE: Naive Additive Scorer score(A) + score(B)
    // ---------------------------------------------------------
    const baselineCandidates = candidatePool.map((candidate) => {
      const resA = scorePersonCandidate(candidate, { target: targetA, query });
      const resB = scorePersonCandidate(candidate, { target: targetB, query });
      const additiveScore = Number(((resA.score + resB.score) / 2).toFixed(3));
      return {
        ...candidate,
        baselineScore: additiveScore,
        scoreA: resA.score,
        scoreB: resB.score,
      };
    });
    baselineCandidates.sort((a, b) => b.baselineScore - a.baselineScore);

    // ---------------------------------------------------------
    // 2. PROPOSED: Joint Relationship-Aware Scorer
    // ---------------------------------------------------------
    const proposedCandidates = candidatePool.map((candidate) => {
      const res = scoreRelationshipCandidate(candidate, {
        targets: [targetA, targetB],
        query,
      });
      return {
        ...candidate,
        proposedScore: res.score,
        category: res.category,
        evidence: res.evidence,
      };
    });
    proposedCandidates.sort((a, b) => b.proposedScore - a.proposedScore);

    // ---------------------------------------------------------
    // Evaluate Top-5 for both methods
    // ---------------------------------------------------------
    const K = 5;
    const topBaseline = baselineCandidates.slice(0, K);
    const topProposed = proposedCandidates.slice(0, K);

    const getGrade = (item) => {
      const id = item.id || item.memoryId || item.mediaId;
      if (expectedMediaMap.has(id)) {
        return expectedMediaMap.get(id).relevance_grade;
      }
      if (expectedMemoryMap.has(id)) {
        return expectedMemoryMap.get(id).relevance_grade;
      }
      if (item.mediaId && expectedMediaMap.has(item.mediaId)) {
        return expectedMediaMap.get(item.mediaId).relevance_grade;
      }
      return 0;
    };

    const isCoPresence = (item) => {
      const id = item.id || item.memoryId || item.mediaId;
      if (expectedMediaMap.has(id)) {
        return expectedMediaMap.get(id).evidence_type === 'DIRECT_CO_PRESENCE';
      }
      if (item.mediaId && expectedMediaMap.has(item.mediaId)) {
        return expectedMediaMap.get(item.mediaId).evidence_type === 'DIRECT_CO_PRESENCE';
      }
      return Boolean(item.bothInSameMedia || item.category === CandidateCategory.DIRECT_SHARED);
    };

    // Standard Ideal DCG (IDCG@K) from all known ground truth relevance grades sorted descending
    const idealGrades = [
      ...Array.from(expectedMediaMap.values()).map((m) => m.relevance_grade),
      ...Array.from(expectedMemoryMap.values()).map((m) => m.relevance_grade),
    ].sort((a, b) => b - a);
    const idcg5 = computeDCG(idealGrades, K);

    // Baseline metrics
    const baselineGrades = topBaseline.map(getGrade);
    const baselineHits = baselineGrades.filter((g) => g >= 2).length;
    const baselineP5 = baselineHits / K;
    const totalPossible = Math.max(1, expectedMediaMap.size + expectedMemoryMap.size);
    const baselineR5 = Math.min(1.0, baselineHits / totalPossible);
    const baselineDCG5 = computeDCG(baselineGrades, K);
    const baselineNDCG5 = idcg5 > 0 ? baselineDCG5 / idcg5 : 0;
    const baselineFirstHit = baselineGrades.findIndex((g) => g >= 2);
    const baselineMRR = baselineFirstHit >= 0 ? 1 / (baselineFirstHit + 1) : 0;
    const baselineTop1Pres = isCoPresence(topBaseline[0]) ? 1.0 : 0.0;
    const baselineCoPresCount = topBaseline.filter(isCoPresence).length;
    const baselineCoPresRatio = baselineCoPresCount / K;

    // Proposed metrics
    const proposedGrades = topProposed.map(getGrade);
    const proposedHits = proposedGrades.filter((g) => g >= 2).length;
    const proposedP5 = proposedHits / K;
    const proposedR5 = Math.min(1.0, proposedHits / totalPossible);
    const proposedDCG5 = computeDCG(proposedGrades, K);
    const proposedNDCG5 = idcg5 > 0 ? proposedDCG5 / idcg5 : 0;
    const proposedFirstHit = proposedGrades.findIndex((g) => g >= 2);
    const proposedMRR = proposedFirstHit >= 0 ? 1 / (proposedFirstHit + 1) : 0;
    const proposedTop1Pres = isCoPresence(topProposed[0]) ? 1.0 : 0.0;
    const proposedCoPresCount = topProposed.filter(isCoPresence).length;
    const proposedCoPresRatio = proposedCoPresCount / K;

    // Accumulate aggregate metrics
    aggBaselineP5 += baselineP5;
    aggBaselineR5 += baselineR5;
    aggBaselineNDCG5 += baselineNDCG5;
    aggBaselineMRR += baselineMRR;
    aggBaselineTop1Precision += baselineTop1Pres;
    aggBaselineCoPresenceRatio += baselineCoPresRatio;

    aggProposedP5 += proposedP5;
    aggProposedR5 += proposedR5;
    aggProposedNDCG5 += proposedNDCG5;
    aggProposedMRR += proposedMRR;
    aggProposedTop1Precision += proposedTop1Pres;
    aggProposedCoPresenceRatio += proposedCoPresRatio;

    // Check for rank inversions / Solo-Person Domination
    // A solo-person domination occurs when a candidate with only ONE target present
    // outranks a candidate with BOTH targets present in the baseline ranking.
    let soloPersonDominationDetected = false;
    let rankInversionCount = 0;

    for (let i = 0; i < baselineCandidates.length; i++) {
      const itemI = baselineCandidates[i];
      if (!isCoPresence(itemI)) {
        for (let j = i + 1; j < baselineCandidates.length; j++) {
          const itemJ = baselineCandidates[j];
          if (isCoPresence(itemJ)) {
            soloPersonDominationDetected = true;
            rankInversionCount++;
            break;
          }
        }
      }
      if (soloPersonDominationDetected) break;
    }

    const rankComparisonTable = [];
    for (let r = 0; r < K; r++) {
      const bItem = topBaseline[r];
      const pItem = topProposed[r];

      const bId = bItem.id || bItem.memoryId || bItem.mediaId;
      const pId = pItem.id || pItem.memoryId || pItem.mediaId;

      const bGrade = baselineGrades[r];
      const pGrade = proposedGrades[r];

      const bIsCo = isCoPresence(bItem);
      const pIsCo = isCoPresence(pItem);

      rankComparisonTable.push({
        rank: r + 1,
        baseline: {
          id: bId,
          score: bItem.baselineScore,
          scoreA: bItem.scoreA,
          scoreB: bItem.scoreB,
          isCoPresence: bIsCo,
          grade: bGrade,
        },
        proposed: {
          id: pId,
          score: pItem.proposedScore,
          category: pItem.category,
          isCoPresence: pIsCo,
          grade: pGrade,
        },
      });
    }

    const queryAnalysis = {
      queryId: qId,
      query,
      targets: targets.map((t) => t.name || t.relation),
      baselineMetrics: {
        p5: baselineP5,
        r5: baselineR5,
        ndcg5: baselineNDCG5,
        mrr: baselineMRR,
        top1Precision: baselineTop1Pres,
        coPresenceRatio: baselineCoPresRatio,
      },
      proposedMetrics: {
        p5: proposedP5,
        r5: proposedR5,
        ndcg5: proposedNDCG5,
        mrr: proposedMRR,
        top1Precision: proposedTop1Pres,
        coPresenceRatio: proposedCoPresRatio,
      },
      rankComparison: rankComparisonTable,
      soloPersonDominationInBaseline: soloPersonDominationDetected,
      rankInversions: rankInversionCount,
      status:
        proposedNDCG5 > baselineNDCG5 || proposedCoPresRatio > baselineCoPresRatio
          ? 'PROPOSED_SUPERIOR'
          : proposedNDCG5 === baselineNDCG5 && proposedCoPresRatio === baselineCoPresRatio
          ? 'TIED_OR_EQUIVALENT'
          : 'BASELINE_SUPERIOR',
    };

    queryComparisons.push(queryAnalysis);
  }

  const N = targetQueries.length;
  const aggregateSummary = {
    totalQueries: N,
    baseline: {
      p5: aggBaselineP5 / N,
      r5: aggBaselineR5 / N,
      ndcg5: aggBaselineNDCG5 / N,
      mrr: aggBaselineMRR / N,
      top1Precision: aggBaselineTop1Precision / N,
      coPresenceRatio: aggBaselineCoPresenceRatio / N,
    },
    proposed: {
      p5: aggProposedP5 / N,
      r5: aggProposedR5 / N,
      ndcg5: aggProposedNDCG5 / N,
      mrr: aggProposedMRR / N,
      top1Precision: aggProposedTop1Precision / N,
      coPresenceRatio: aggProposedCoPresenceRatio / N,
    },
  };

  await mongoose.disconnect();

  // Save report to disk
  const outputPath = fileURLToPath(new URL('../../evaluation/scoring_ablation_results.json', import.meta.url));
  fs.writeFileSync(
    outputPath,
    JSON.stringify(
      {
        benchmark_date: new Date().toISOString(),
        aggregate_summary: aggregateSummary,
        per_query_results: queryComparisons,
      },
      null,
      2
    )
  );
  console.log(`Saved benchmark results to ${outputPath}\n`);

  // Print Summary Table
  console.log(`========================================================================`);
  console.log(`AGGREGATE METRICS COMPARISON (K=5)`);
  console.log(`========================================================================`);
  console.log(`| Metric | Naive score(A)+score(B) | Proposed Joint Scorer | Absolute Δ | Relative % |`);
  console.log(`|---|---|---|---|---|`);

  const metricsList = [
    { key: 'ndcg5', label: 'NDCG@5' },
    { key: 'p5', label: 'Precision@5 (P@5)' },
    { key: 'r5', label: 'Recall@5 (R@5)' },
    { key: 'mrr', label: 'MRR' },
    { key: 'top1Precision', label: 'Top-1 Co-Presence Precision' },
    { key: 'coPresenceRatio', label: 'Co-Presence Ratio @ 5' },
  ];

  for (const m of metricsList) {
    const bVal = aggregateSummary.baseline[m.key];
    const pVal = aggregateSummary.proposed[m.key];
    const delta = pVal - bVal;
    const rel = bVal > 0 ? ((delta / bVal) * 100).toFixed(1) + '%' : delta > 0 ? '+100%' : '0%';
    const sign = delta > 0 ? '+' : '';
    console.log(`| ${m.label} | ${bVal.toFixed(3)} | ${pVal.toFixed(3)} | ${sign}${delta.toFixed(3)} | ${rel} |`);
  }

  console.log(`\n========================================================================`);
  console.log(`PER-QUERY COMPARISON & DIAGNOSTICS`);
  console.log(`========================================================================\n`);

  for (const qc of queryComparisons) {
    console.log(`------------------------------------------------------------------------`);
    console.log(`Query [${qc.queryId}]: "${qc.query}"`);
    console.log(`Targets: [${qc.targets.join(', ')}] | Status: ${qc.status}`);
    console.log(
      `Baseline NDCG@5: ${qc.baselineMetrics.ndcg5.toFixed(3)} | Proposed NDCG@5: ${qc.proposedMetrics.ndcg5.toFixed(3)}`
    );
    console.log(
      `Baseline Co-Pres@5: ${(qc.baselineMetrics.coPresenceRatio * 100).toFixed(0)}% | Proposed Co-Pres@5: ${(
        qc.proposedMetrics.coPresenceRatio * 100
      ).toFixed(0)}%`
    );
    console.log(`Solo-Person Domination in Baseline: ${qc.soloPersonDominationInBaseline ? 'YES (DETECTED)' : 'NO'}\n`);

    console.log(`| Rank | Baseline Item ID | Score(A+B) | Base Rel? | Proposed Item ID | Category | Joint Score | Prop Rel? |`);
    console.log(`|---|---|---|---|---|---|---|---|`);
    for (const r of qc.rankComparison) {
      console.log(
        `| #${r.rank} | ${r.baseline.id.slice(0, 22)}... | ${r.baseline.score.toFixed(3)} (A:${r.baseline.scoreA.toFixed(2)}, B:${r.baseline.scoreB.toFixed(2)}) | ${r.baseline.isCoPresence ? 'YES' : 'NO'} (G:${r.baseline.grade}) | ${r.proposed.id.slice(0, 22)}... | ${r.proposed.category} | ${r.proposed.score.toFixed(3)} | ${r.proposed.isCoPresence ? 'YES' : 'NO'} (G:${r.proposed.grade}) |`
      );
    }
    console.log('');
  }
}

runScoringAblationBenchmark().catch((err) => {
  console.error('Benchmark execution error:', err);
  process.exit(1);
});
