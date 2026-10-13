import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();
dotenv.config({ path: 'server/.env' });

import DocumentRetrievalProvider from './services/providers/documentProvider.js';
import MemoryStructuredProvider from './services/providers/memoryProvider.js';
import EntityRetrievalProvider from './services/providers/entityProvider.js';
import PlaceRetrievalProvider from './services/providers/placeProvider.js';
import ImageRetrievalProvider from './services/providers/imageProvider.js';
import { UnifiedRetrievalOrchestrator } from './services/unifiedRetrieval.js';

await mongoose.connect(process.env.MONGODB_URI);

const userId = '6aa955921f67c4d635e13dd4';
const spaceA = '6aa955921f67c4d635e13dd8'; // Vacation
const spaceB = '6aa955921f67c4d635e13ddc'; // Work

console.log('=== TESTING PROVIDER ISOLATION AND BEHAVIOR ===\n');

// 1. Memory Structured Provider
console.log('--- 1. Memory Structured Provider ---');
const memoryProvider = new MemoryStructuredProvider();
const memsA = await memoryProvider.retrieve({ userId, memSpaceId: spaceA, query: 'Beach sunset retreat' });
console.log('Memories in Space A (Vacation):', memsA.length, memsA.map(m => m.title));
const memsB = await memoryProvider.retrieve({ userId, memSpaceId: spaceB, query: 'Beach sunset retreat' });
console.log('Memories in Space B (Work):', memsB.length);
if (memsB.length === 0) console.log('Memory Provider Isolation: PASSED (Zero leak)');
else console.log('Memory Provider Isolation: FAILED');

// 2. Entity Provider
console.log('\n--- 2. Entity Provider ---');
const entityProvider = new EntityRetrievalProvider();
const entA = await entityProvider.retrieve({ userId, memSpaceId: spaceA, query: 'Beach' });
console.log('Entities in Space A:', entA.length);
const entB = await entityProvider.retrieve({ userId, memSpaceId: spaceB, query: 'Beach' });
console.log('Entities in Space B:', entB.length);
if (entB.length === 0) console.log('Entity Provider Isolation: PASSED (Zero leak)');
else console.log('Entity Provider Isolation: FAILED');

// 3. Place Provider
console.log('\n--- 3. Place Provider ---');
const placeProvider = new PlaceRetrievalProvider();
const plcA = await placeProvider.retrieve({ userId, memSpaceId: spaceA, query: 'Beach' });
console.log('Places in Space A:', plcA.length);
const plcB = await placeProvider.retrieve({ userId, memSpaceId: spaceB, query: 'Beach' });
console.log('Places in Space B:', plcB.length);
if (plcB.length === 0) console.log('Place Provider Isolation: PASSED (Zero leak)');
else console.log('Place Provider Isolation: FAILED');

// 4. Image Provider
console.log('\n--- 4. Image Provider ---');
const imageProvider = new ImageRetrievalProvider();
const imgA = await imageProvider.retrieve({ userId, memSpaceId: spaceA, query: 'Beach sunset' });
console.log('Image results in Space A:', imgA?.length);
const imgB = await imageProvider.retrieve({ userId, memSpaceId: spaceB, query: 'Beach sunset' });
console.log('Image results in Space B:', imgB?.length);
if ((imgB?.length || 0) === 0) console.log('Image Provider Isolation: PASSED (Zero leak)');

// 5. Document Provider (via Python / Milvus)
console.log('\n--- 5. Document Provider ---');
const docProvider = new DocumentRetrievalProvider();
const docA = await docProvider.retrieve({ userId, memSpaceId: spaceA, query: 'MemoryWeaver' });
console.log('Doc results in Space A:', docA?.length);
const docB = await docProvider.retrieve({ userId, memSpaceId: spaceB, query: 'MemoryWeaver' });
console.log('Doc results in Space B:', docB?.length);
if ((docB?.length || 0) === 0) console.log('Document Provider Isolation: PASSED (Zero leak)');

// 6. Unified Orchestrator Test
console.log('\n--- 6. Unified Retrieval Orchestrator ---');
const orchestrator = new UnifiedRetrievalOrchestrator();
const uniA = await orchestrator.retrieve({ userId, memSpaceId: spaceA, query: 'Beach sunset' });
console.log('Unified Space A results count:', uniA.results.length, 'hasContext:', uniA.hasContext);
console.log('Unified Space A match types:', uniA.matchTypes);

const uniB = await orchestrator.retrieve({ userId, memSpaceId: spaceB, query: 'Beach sunset' });
console.log('Unified Space B results count:', uniB.results.length, 'hasContext:', uniB.hasContext);
if (uniB.results.length === 0 && !uniB.hasContext) {
  console.log('Unified Orchestrator Cross-MemSpace Isolation: PASSED (Zero leak)');
} else {
  console.log('Unified Orchestrator Cross-MemSpace Isolation: FAILED');
}

await mongoose.disconnect();
console.log('\n=== ALL PROVIDER ISOLATION TESTS COMPLETED ===');
