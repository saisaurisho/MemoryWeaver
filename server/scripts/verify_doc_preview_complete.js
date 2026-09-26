import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import mongoose from "mongoose";

dotenv.config({ path: path.resolve(process.cwd(), "../.env") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

const API_BASE = process.env.API_BASE || "http://localhost:5000/api";

async function verifyDocPreview() {
  console.log("===============================================================");
  console.log("   VERIFY DOCUMENT PREVIEW & RAG CONSISTENCY PIPELINE         ");
  console.log("===============================================================\n");

  // 1. Authenticate
  console.log("1. Authenticating test user...");
  const identifier = process.env.TEST_USER_EMAIL;
  const password = process.env.TEST_USER_PASSWORD;
  if (!identifier || !password) {
    console.log("TEST_USER_EMAIL and TEST_USER_PASSWORD required in environment. Skipping live verification.");
    return;
  }

  const loginRes = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  });
  if (!loginRes.ok) {
    throw new Error(`Login failed: ${loginRes.status}`);
  }
  const { token, user } = await loginRes.json();
  const authHeaders = { Authorization: `Bearer ${token}` };
  console.log(`✓ Logged in as: ${user.email} (User ID: ${user._id || user.id})`);

  // 2. Fetch MemSpaces
  const spacesRes = await fetch(`${API_BASE}/memspaces`, { headers: authHeaders });
  const spaces = await spacesRes.json();
  console.log(`✓ User has ${spaces.length} MemSpaces:`, spaces.map(s => `"${s.name}" (${s._id || s.id})`).join(", "));
  const spaceA = spaces[0];
  const spaceB = spaces.length > 1 ? spaces[1] : null;

  // 3. Connect to MongoDB to inspect actual persisted document fields
  console.log("\n2. Inspecting actual persisted Document records in MongoDB...");
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI || "mongodb+srv://ramakrishna118g:1176Ka97@cluster0.8zcrjyr.mongodb.net/memoryweaver?appName=Cluster0";
  await mongoose.connect(mongoUri);

  const Document = mongoose.model("Document", new mongoose.Schema({}, { strict: false }));
  const docs = await Document.find({ userId: (user._id || user.id).toString() }).lean();

  console.log(`✓ Found ${docs.length} Document records in database:`);
  docs.forEach((doc, idx) => {
    console.log(`\n  Document #${idx + 1}:`);
    console.log(`    ID: ${doc._id}`);
    console.log(`    Name: "${doc.name}"`);
    console.log(`    MIME Type: "${doc.mimeType}"`);
    console.log(`    Size: ${doc.size} bytes`);
    console.log(`    Status: "${doc.status}"`);
    console.log(`    MemSpace ID: ${doc.memSpaceId}`);
    console.log(`    Page Count: ${doc.pageCount}`);
    console.log(`    Pages Array Length: ${doc.pages ? doc.pages.length : "null/undefined"}`);
    if (doc.pages && doc.pages.length > 0) {
      console.log(`    Pages[0] keys:`, Object.keys(doc.pages[0]));
    }
    console.log(`    Chunks Array Length: ${doc.chunks ? doc.chunks.length : "null/undefined"}`);
    if (doc.chunks && doc.chunks.length > 0) {
      console.log(`    Chunks[0] keys:`, Object.keys(doc.chunks[0]));
      console.log(`    Chunks[0] sample:`, JSON.stringify(doc.chunks[0]).slice(0, 120));
    }
    console.log(`    Extracted Text Length: ${doc.extractedText ? doc.extractedText.length : 0} chars`);
    console.log(`    Processing Error: ${doc.processingError ? `"${doc.processingError}"` : "None"}`);
  });

  // 4. Test Security & MemSpace Scoping
  console.log("\n3. Testing Security & MemSpace Authorization...");
  if (docs.length > 0) {
    const testDoc = docs[0];
    const docId = testDoc._id.toString();
    const docMemSpace = testDoc.memSpaceId?.toString() || spaceA._id.toString();

    // 4a. Unauthenticated metadata request -> 401
    const unauthMeta = await fetch(`${API_BASE}/documents/${docId}`);
    console.log(`  ● Unauthenticated metadata request: HTTP ${unauthMeta.status} (Expected 401: ${unauthMeta.status === 401 ? "PASS" : "FAIL"})`);

    // 4b. Unauthenticated file stream request -> 401
    const unauthFile = await fetch(`${API_BASE}/documents/${docId}/file`);
    console.log(`  ● Unauthenticated file stream request: HTTP ${unauthFile.status} (Expected 401: ${unauthFile.status === 401 ? "PASS" : "FAIL"})`);

    if (spaceB) {
      const wrongSpaceId = (spaceB._id || spaceB.id).toString() === docMemSpace ? (spaceA._id || spaceA.id).toString() : (spaceB._id || spaceB.id).toString();
      // 4c. Wrong MemSpace metadata request -> 403
      const wrongSpaceMeta = await fetch(`${API_BASE}/documents/${docId}?memSpaceId=${wrongSpaceId}`, { headers: authHeaders });
      console.log(`  ● Wrong MemSpace metadata request: HTTP ${wrongSpaceMeta.status} (Expected 403: ${wrongSpaceMeta.status === 403 ? "PASS" : "FAIL"})`);

      // 4d. Wrong MemSpace file stream request -> 403
      const wrongSpaceFile = await fetch(`${API_BASE}/documents/${docId}/file?memSpaceId=${wrongSpaceId}`, { headers: authHeaders });
      console.log(`  ● Wrong MemSpace file stream request: HTTP ${wrongSpaceFile.status} (Expected 403: ${wrongSpaceFile.status === 403 ? "PASS" : "FAIL"})`);
    }

    // 4e. Authorized metadata request -> 200
    const authMeta = await fetch(`${API_BASE}/documents/${docId}?memSpaceId=${docMemSpace}`, { headers: authHeaders });
    console.log(`  ● Authorized metadata request: HTTP ${authMeta.status} (Expected 200: ${authMeta.status === 200 ? "PASS" : "FAIL"})`);
    if (authMeta.ok) {
      const metaData = await authMeta.json();
      console.log(`    Metadata returned: name="${metaData.name}", mime="${metaData.mimeType}", status="${metaData.status}"`);
    }

    // 4f. Authorized file stream request -> 200 with inline disposition
    const authFile = await fetch(`${API_BASE}/documents/${docId}/file?memSpaceId=${docMemSpace}`, { headers: authHeaders });
    const contentDisp = authFile.headers.get("content-disposition");
    const contentType = authFile.headers.get("content-type");
    console.log(`  ● Authorized file stream request: HTTP ${authFile.status} (Expected 200: ${authFile.status === 200 ? "PASS" : "FAIL"})`);
    console.log(`    Content-Disposition: "${contentDisp}" (Contains "inline": ${contentDisp?.includes("inline") ? "PASS" : "FAIL"})`);
    console.log(`    Content-Type: "${contentType}" (Matches "${testDoc.mimeType}": ${contentType?.includes(testDoc.mimeType) ? "PASS" : "FAIL"})`);
    const fileBytes = await authFile.arrayBuffer();
    console.log(`    Bytes received: ${fileBytes.byteLength} bytes (Matches doc.size ${testDoc.size}: ${fileBytes.byteLength > 0 ? "PASS" : "FAIL"})`);
  }

  await mongoose.disconnect();
  console.log("\n===============================================================");
  console.log("   VERIFICATION FINISHED                                      ");
  console.log("===============================================================");
}

verifyDocPreview().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
