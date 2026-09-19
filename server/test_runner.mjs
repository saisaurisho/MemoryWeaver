import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import http from 'http';
import fs from 'fs';
import path from 'path';

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET;
const userId = '6aa955921f67c4d635e13dd4';
const memSpaceA = '6aa955921f67c4d635e13dd8'; // Space A - Vacation
const memSpaceB = '6aa955921f67c4d635e13ddc'; // Space B - Work

const tokenA = jwt.sign({ id: userId, activeMemSpace: memSpaceA }, JWT_SECRET, { expiresIn: '7d' });
const tokenB = jwt.sign({ id: userId, activeMemSpace: memSpaceB }, JWT_SECRET, { expiresIn: '7d' });

function post(urlPath, payload, token) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify(payload);
    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(postData)
    };
    if (token) headers['Authorization'] = 'Bearer ' + token;
    
    const req = http.request({
      host: '127.0.0.1',
      port: 5000,
      path: urlPath,
      method: 'POST',
      headers
    }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch(e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

async function runRuntimeTests() {
  console.log('====================================================');
  console.log('MEMORYWEAVER RUNTIME AUDIT SUITE');
  console.log('====================================================\n');

  // Test 1: Ask in Space A (Happy path: Vacation)
  console.log('--- TEST 1: Ask in Space A (MemSpace A: Vacation) ---');
  const t0 = Date.now();
  const resA = await post('/api/ask', { question: 'What happened at the beach during sunset in 2026?', memSpaceId: memSpaceA }, tokenA);
  const durA = Date.now() - t0;
  console.log(`Status: ${resA.status} (${durA}ms)`);
  console.log('Refined Query:', resA.data?.refinedQuery);
  console.log('Answer preview:', resA.data?.answer?.slice(0, 300));
  console.log('Citations count:', resA.data?.citations?.length);
  console.log('Sources:', resA.data?.sources?.map(s => ({ type: s.type, title: s.title || s.name, id: s.id })));

  // Test 2: MemSpace Isolation (Asking for Vacation info from Space B - Work)
  console.log('\n--- TEST 2: MemSpace Isolation (Querying Vacation from Space B) ---');
  const t1 = Date.now();
  const resB = await post('/api/ask', { question: 'What happened at the beach during sunset in 2026?', memSpaceId: memSpaceB }, tokenB);
  const durB = Date.now() - t1;
  console.log(`Status: ${resB.status} (${durB}ms)`);
  console.log('Refined Query in Space B:', resB.data?.refinedQuery);
  console.log('Answer preview in Space B:', resB.data?.answer?.slice(0, 200));
  console.log('Citations count in Space B:', resB.data?.citations?.length);
  console.log('Sources in Space B:', resB.data?.sources?.length || 0);
  const leaked = (resB.data?.sources || []).some(s => (s.title || '').includes('Beach') || (s.title || '').includes('Sunset'));
  console.log('MemSpace Isolation Check:', leaked ? 'FAILED (Data Leaked!)' : 'PASSED (0 leaks from Space A)');

  // Test 3: Document RAG Ingestion & Retrieval
  console.log('\n--- TEST 3: Document RAG Retrieval ---');
  const resDoc = await post('/api/ask', { question: 'What is in the documents?', memSpaceId: memSpaceA }, tokenA);
  console.log('Document query status:', resDoc.status);
  console.log('Doc answer preview:', resDoc.data?.answer?.slice(0, 200));
  console.log('Doc sources:', resDoc.data?.sources?.filter(s => s.type === 'document'));

  // Test 4: Unrelated Query Honest "No Context" Behavior
  console.log('\n--- TEST 4: Unrelated Query (No Context / Hallucination resistance) ---');
  const resUnrelated = await post('/api/ask', { question: 'What is the secret nuclear launch code in Atlantis?', memSpaceId: memSpaceA }, tokenA);
  console.log('Unrelated Query Answer:', resUnrelated.data?.answer);
  console.log('Unrelated Query Sources:', resUnrelated.data?.sources?.length);

  // Test 5: Controlled Failure Injection - Malformed Auth & Bad Payload
  console.log('\n--- TEST 5: Security / Auth Edge Cases ---');
  const resNoAuth = await post('/api/ask', { question: 'Hello', memSpaceId: memSpaceA }, null);
  console.log('No Auth Header:', resNoAuth.status, '(Expected 401)');

  const resBadToken = await post('/api/ask', { question: 'Hello', memSpaceId: memSpaceA }, 'invalid.jwt.token');
  console.log('Invalid Token:', resBadToken.status, '(Expected 401)');

  const resEmptyQ = await post('/api/ask', { question: '   ', memSpaceId: memSpaceA }, tokenA);
  console.log('Empty Question:', resEmptyQ.status, '(Expected 400)');

  const resUnauthSpace = await post('/api/ask', { question: 'Hello', memSpaceId: '6a7888cf198c00b714d6e6b7' }, tokenA);
  console.log('Unauthorized MemSpace:', resUnauthSpace.status, '(Expected 403)');

  console.log('\n====================================================');
  console.log('SUITE EXECUTION COMPLETE');
  console.log('====================================================');
}

runRuntimeTests().catch(console.error);
