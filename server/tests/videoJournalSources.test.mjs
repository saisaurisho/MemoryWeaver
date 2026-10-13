import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { isVerifiedVideoMetadata, journalMemoryIds, memoryIdsFromSources } from "../../src/utils/videoJournal.js";
import Journal from "../models/Journal.js";

const idA = "6a7888cf198c00b714d6e6b6";
const idB = "6a7888cf198c00b714d6e6b7";

assert.deepEqual(memoryIdsFromSources([
  { type: "memory", memoryId: idA },
  { type: "image", memoryId: idA },
  { type: "image", memoryId: idB },
  { type: "document", memoryId: idA },
  { type: "memory", memoryId: "media-file-id" },
]), [idA, idB], "Ask retrieval normalizes actual Memory IDs and drops media/document IDs");

assert.deepEqual(journalMemoryIds({ memoryIds: [idA, { _id: idB }, idA, "bad-id"] }), [idA, idB], "View Memories reads unique canonical Journal.memoryIds");
assert.deepEqual(journalMemoryIds({ memoryIds: [], retrievedMemories: [{ id: idA }] }), [], "View Memories never fabricates source IDs from a count or display list");
assert.equal(isVerifiedVideoMetadata({ video_duration: 15.04, video_stream: true }), true);
assert.equal(isVerifiedVideoMetadata({ video_duration: 0, video_stream: true }), false);
assert.equal(isVerifiedVideoMetadata({ video_duration: 30 }), false);

const projectRoot = fileURLToPath(new URL("../../", import.meta.url));
const askPage = fs.readFileSync(`${projectRoot}/src/pages/AskMemoryWeaverPage.jsx`, "utf8");
const route = fs.readFileSync(`${projectRoot}/server/routes/videoJournals.js`, "utf8");
const trigger = fs.readFileSync(`${projectRoot}/AI/services/trigger_service.py`, "utf8");
const task = fs.readFileSync(`${projectRoot}/AI/tasks/video_journal_tasks.py`, "utf8");
assert.equal(Journal.schema.path("memoryIds").instance, "Array", "Journal persists the canonical source-memory IDs");
assert.ok(Journal.schema.path("output.duration"), "Journal has a persisted duration field");
assert.match(route, /memory_ids:\s*journalMemIds/);
assert.match(route, /memoryIds:\s*journalMemIds/);
assert.match(trigger, /data\.get\("memory_ids",\s*\[\]\)/, "Flask dispatch preserves the source-memory IDs");
assert.match(task, /memory_ids=None,\s*memory_refs=None/, "Celery task accepts source-memory IDs and scoped owner references");
assert.match(task, /source_memory_items\.extend\(extract_source_memory_media\(memory\)\)/, "Worker converts loaded source Memory documents into composer media");
assert.match(askPage, /I'm putting your memories together into a video journal/);
assert.doesNotMatch(askPage, /Celery|RabbitMQ|video_journal_generation|Task Dispatched/);
console.log("[PASS] Video journal source IDs, truthful duration, and user-facing status contract");
