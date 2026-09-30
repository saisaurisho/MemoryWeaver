import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import User from '../models/User.js';
import { UnifiedRetrievalOrchestrator } from '../services/unifiedRetrieval.js';
import EntityRetrievalProvider from '../services/providers/entityProvider.js';
import ImageRetrievalProvider from '../services/providers/imageProvider.js';
import DocumentRetrievalProvider from '../services/providers/documentProvider.js';
import MemoryStructuredProvider from '../services/providers/memoryProvider.js';
import PlaceRetrievalProvider from '../services/providers/placeProvider.js';
import GraphRetrievalProvider from '../services/providers/graphProvider.js';
import { resolveTargetContext } from '../services/targetResolver.js';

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

async function runBenchmark() {
  const gtPath = path.resolve('../evaluation/ground_truth.json');
  const gtData = JSON.parse(fs.readFileSync(gtPath, 'utf8'));

  await mongoose.connect(process.env.MONGODB_URI);
  const userId = '6a7888cf198c00b714d6e6b6';
  const memSpaceId = '6a7888f5198c00b714d6e701';
  const user = await User.findById(userId).lean();

  // Define Configurations to evaluate:
  // Config A: Entity Retrieval only
  // Config B: Entity + Semantic Image/Doc
  // Config C: Full target-aware with GraphRAG
  const configs = [
    {
      name: "Config A: Entity Only",
      createOrchestrator: () => new UnifiedRetrievalOrchestrator([new EntityRetrievalProvider()]),
      useTargets: false,
    },
    {
      name: "Config B: Semantic + Entity (No Graph)",
      createOrchestrator: () => new UnifiedRetrievalOrchestrator([
        new EntityRetrievalProvider(),
        new ImageRetrievalProvider(),
        new MemoryStructuredProvider(),
      ]),
      useTargets: true,
      graphConfig: null,
    },
    {
      name: "Config C: Full System (Target-Aware + Live GraphRAG)",
      createOrchestrator: () => new UnifiedRetrievalOrchestrator([
        new EntityRetrievalProvider(),
        new ImageRetrievalProvider(),
        new MemoryStructuredProvider(),
        new PlaceRetrievalProvider(),
        new GraphRetrievalProvider(),
      ]),
      useTargets: true,
      graphConfig: true,
    },
  ];

  const evalQueries = gtData.ground_truth.filter(q => q.expected_memories.length > 0 || q.expected_media.length > 0);

  console.log(`Evaluating ${evalQueries.length} ground truth queries across ${configs.length} retrieval configurations...\n`);

  const summary = [];

  for (const cfg of configs) {
    let totalP5 = 0;
    let totalR5 = 0;
    let totalNDCG5 = 0;
    let totalRR = 0;
    let totalLatency = 0;
    const latencies = [];

    const orchestrator = cfg.createOrchestrator();

    for (const item of evalQueries) {
      const targetContext = cfg.useTargets ? await resolveTargetContext({
        query: item.query,
        userId,
        memSpaceId,
        currentUser: user,
      }) : null;

      const t0 = Date.now();
      const res = await orchestrator.retrieve({
        userId,
        memSpaceId,
        query: item.query,
        targetContext: targetContext?.resolved ? targetContext : undefined,
        limit: 5,
      });
      const elapsed = Date.now() - t0;
      latencies.push(elapsed);
      totalLatency += elapsed;

      // Extract returned media/memory IDs
      const returnedIds = res.results.map(r => r.id || r.memoryId || r.mediaId);
      const expectedRelevantMedia = new Set(item.expected_media.map(m => m.mediaId));
      const expectedRelevantMemories = new Set(item.expected_memories.map(m => m.memoryId));

      const grades = [];
      let hits = 0;
      let firstHitRank = null;

      for (let i = 0; i < Math.min(returnedIds.length, 5); i++) {
        const id = returnedIds[i];
        let grade = 0;
        if (expectedRelevantMedia.has(id)) {
          grade = 3;
          hits++;
          if (firstHitRank === null) firstHitRank = i + 1;
        } else if (expectedRelevantMemories.has(id)) {
          grade = 2;
          hits++;
          if (firstHitRank === null) firstHitRank = i + 1;
        }
        grades.push(grade);
      }

      const p5 = hits / 5;
      const totalPossible = Math.max(1, expectedRelevantMedia.size + expectedRelevantMemories.size);
      const r5 = Math.min(1.0, hits / totalPossible);
      const rr = firstHitRank ? 1 / firstHitRank : 0;

      const idealGrades = [
        ...item.expected_media.map((m) => m.relevance_grade),
        ...item.expected_memories.map((m) => m.relevance_grade),
      ].sort((a, b) => b - a);
      const ndcg5 = computeNDCG(grades, idealGrades, 5);

      totalP5 += p5;
      totalR5 += r5;
      totalNDCG5 += ndcg5;
      totalRR += rr;
    }

    const n = evalQueries.length;
    latencies.sort((a, b) => a - b);
    const meanLatency = Math.round(totalLatency / n);
    const medianLatency = latencies[Math.floor(latencies.length / 2)];
    const p95Latency = latencies[Math.floor(latencies.length * 0.95)];

    summary.push({
      config: cfg.name,
      precision5: (totalP5 / n).toFixed(3),
      recall5: (totalR5 / n).toFixed(3),
      ndcg5: (totalNDCG5 / n).toFixed(3),
      mrr: (totalRR / n).toFixed(3),
      meanLatency: `${meanLatency}ms`,
      medianLatency: `${medianLatency}ms`,
      p95Latency: `${p95Latency}ms`,
    });
  }

  await mongoose.disconnect();

  console.log('| Configuration | P@5 | R@5 | NDCG@5 | MRR | Mean Latency | Median Latency | P95 Latency |');
  console.log('|---|---|---|---|---|---|---|---|');
  for (const s of summary) {
    console.log(`| ${s.config} | ${s.precision5} | ${s.recall5} | ${s.ndcg5} | ${s.mrr} | ${s.meanLatency} | ${s.medianLatency} | ${s.p95Latency} |`);
  }
}

runBenchmark().catch(e => {
  console.error(e);
  process.exit(1);
});
