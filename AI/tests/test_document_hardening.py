"""
Comprehensive verification test for Document Pipeline Hardening.
Tests:
  A: Milvus startup & collection initialization
  B: Initial indexing (5 chunks -> 5 vectors)
  C: Reindex with fewer chunks (3 chunks -> exactly 3 vectors, no stale chunks)
  D: Reindex with zero chunks (0 chunks -> 0 vectors)
  E: Document vector deletion
  F: Multi-document scoped retrieval (document_id filter)
  G: Cross-MemSpace isolation
  H: Cross-user isolation

All tests use isolated test IDs prefixed with 'TEST_FIXTURE_' and clean up after execution.
"""

import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from vector_store.milvus_store import (
    COLLECTION_NAME,
    delete_document_vectors,
    get_milvus_client,
    index_chunks,
    search_chunks,
)

TEST_USER_1 = "TEST_USER_1111111111111111"
TEST_USER_2 = "TEST_USER_2222222222222222"
TEST_SPACE_A = "TEST_SPACE_AAAAAAAAAAAAAAAA"
TEST_SPACE_B = "TEST_SPACE_BBBBBBBBBBBBBBBB"

TEST_DOC_1 = "TEST_DOC_1111111111111111"
TEST_DOC_2 = "TEST_DOC_2222222222222222"


def count_vectors_for_doc(client, doc_id):
    results = client.query(
        collection_name=COLLECTION_NAME,
        filter=f'document_id == "{doc_id}"',
        output_fields=["id", "chunk_index"],
    )
    return results


class TestDocumentHardening(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = get_milvus_client()

    @classmethod
    def tearDownClass(cls):
        # Ensure cleanup of all test fixtures
        delete_document_vectors(TEST_DOC_1)
        delete_document_vectors(TEST_DOC_2)
        try:
            cls.client.close()
        except Exception:
            pass

    def setUp(self):
        delete_document_vectors(TEST_DOC_1)
        delete_document_vectors(TEST_DOC_2)

    def tearDown(self):
        delete_document_vectors(TEST_DOC_1)
        delete_document_vectors(TEST_DOC_2)

    def test_A_milvus_startup_and_collection(self):
        """Test A: Milvus startup and collection existence."""
        self.assertTrue(self.client.has_collection(COLLECTION_NAME))

    def test_B_initial_indexing_5_chunks(self):
        """Test B: Initial indexing of 5 chunks yields exactly 5 vectors."""
        doc = {
            "_id": TEST_DOC_1,
            "name": "Audit Test Document",
            "userId": TEST_USER_1,
            "memSpaceId": TEST_SPACE_A,
            "source": "local",
        }
        chunks = [
            {"chunkIndex": i, "pageStart": 1, "pageEnd": 1, "text": f"Alpha report section {i} details financial data."}
            for i in range(5)
        ]
        result = index_chunks(doc, chunks)
        self.assertEqual(result["indexed"], 5)
        self.assertEqual(result["dimension"], 384)

        rows = count_vectors_for_doc(self.client, TEST_DOC_1)
        self.assertEqual(len(rows), 5)
        chunk_indices = sorted(r["chunk_index"] for r in rows)
        self.assertEqual(chunk_indices, [0, 1, 2, 3, 4])

    def test_C_reindex_with_fewer_chunks(self):
        """Test C: Reindexing with fewer chunks removes stale chunks."""
        doc = {
            "_id": TEST_DOC_1,
            "name": "Audit Test Document",
            "userId": TEST_USER_1,
            "memSpaceId": TEST_SPACE_A,
            "source": "local",
        }
        # First index 5 chunks
        chunks_5 = [
            {"chunkIndex": i, "pageStart": 1, "pageEnd": 1, "text": f"Alpha report section {i} details financial data."}
            for i in range(5)
        ]
        index_chunks(doc, chunks_5)

        # Reprocess with only 3 chunks
        chunks_3 = [
            {"chunkIndex": i, "pageStart": 1, "pageEnd": 1, "text": f"Updated alpha report section {i} summary."}
            for i in range(3)
        ]
        result = index_chunks(doc, chunks_3)
        self.assertEqual(result["indexed"], 3)

        rows = count_vectors_for_doc(self.client, TEST_DOC_1)
        self.assertEqual(len(rows), 3, "Expected exactly 3 vectors; stale chunks were not deleted")
        chunk_indices = sorted(r["chunk_index"] for r in rows)
        self.assertEqual(chunk_indices, [0, 1, 2], "Chunks 3 and 4 must not exist")

    def test_D_reindex_with_zero_chunks(self):
        """Test D: Reindexing with 0 chunks clears all previous vectors."""
        doc = {
            "_id": TEST_DOC_1,
            "name": "Audit Test Document",
            "userId": TEST_USER_1,
            "memSpaceId": TEST_SPACE_A,
            "source": "local",
        }
        # Index 3 chunks first
        chunks = [
            {"chunkIndex": i, "pageStart": 1, "pageEnd": 1, "text": f"Content {i}"}
            for i in range(3)
        ]
        index_chunks(doc, chunks)
        self.assertEqual(len(count_vectors_for_doc(self.client, TEST_DOC_1)), 3)

        # Reprocess with 0 chunks
        result = index_chunks(doc, [])
        self.assertEqual(result["indexed"], 0)

        rows = count_vectors_for_doc(self.client, TEST_DOC_1)
        self.assertEqual(len(rows), 0, "All vectors should be deleted for a 0-chunk document")

    def test_E_document_deletion(self):
        """Test E: delete_document_vectors completely removes all vectors for that document."""
        doc = {
            "_id": TEST_DOC_1,
            "name": "To Be Deleted",
            "userId": TEST_USER_1,
            "memSpaceId": TEST_SPACE_A,
            "source": "local",
        }
        chunks = [
            {"chunkIndex": 0, "pageStart": 1, "pageEnd": 1, "text": "Secret project details."}
        ]
        index_chunks(doc, chunks)
        self.assertEqual(len(count_vectors_for_doc(self.client, TEST_DOC_1)), 1)

        res = delete_document_vectors(TEST_DOC_1)
        self.assertTrue(res.get("deleted"))

        rows = count_vectors_for_doc(self.client, TEST_DOC_1)
        self.assertEqual(len(rows), 0)

    def test_F_multi_document_scoped_retrieval(self):
        """Test F: When document_id is specified, retrieval scopes strictly to that document."""
        # Doc 1 has high-similarity keyword text
        doc1 = {
            "_id": TEST_DOC_1,
            "name": "Quantum Physics Overview",
            "userId": TEST_USER_1,
            "memSpaceId": TEST_SPACE_A,
            "source": "local",
        }
        chunks1 = [
            {"chunkIndex": 0, "pageStart": 1, "pageEnd": 1, "text": "Quantum entanglement in photon experiments."}
        ]
        index_chunks(doc1, chunks1)

        # Doc 2 has relevant text
        doc2 = {
            "_id": TEST_DOC_2,
            "name": "General Science Notes",
            "userId": TEST_USER_1,
            "memSpaceId": TEST_SPACE_A,
            "source": "local",
        }
        chunks2 = [
            {"chunkIndex": 0, "pageStart": 1, "pageEnd": 1, "text": "Quantum teleportation principles in modern physics."}
        ]
        index_chunks(doc2, chunks2)

        # Query scoped to Doc 2
        results = search_chunks(
            query="quantum physics",
            user_id=TEST_USER_1,
            mem_space_id=TEST_SPACE_A,
            limit=5,
            document_id=TEST_DOC_2,
        )
        self.assertTrue(len(results) > 0)
        for r in results:
            self.assertEqual(r["document_id"], TEST_DOC_2, "All retrieved chunks must belong to TEST_DOC_2")

    def test_G_cross_mem_space_isolation(self):
        """Test G: Querying MemSpace A does not return chunks from MemSpace B."""
        doc_b = {
            "_id": TEST_DOC_1,
            "name": "Space B Confidential",
            "userId": TEST_USER_1,
            "memSpaceId": TEST_SPACE_B,
            "source": "local",
        }
        chunks = [
            {"chunkIndex": 0, "pageStart": 1, "pageEnd": 1, "text": "Confidential budget for MemSpace B project."}
        ]
        index_chunks(doc_b, chunks)

        # Query in MemSpace A
        results = search_chunks(
            query="confidential budget",
            user_id=TEST_USER_1,
            mem_space_id=TEST_SPACE_A,
            limit=5,
        )
        self.assertEqual(len(results), 0, "Should return no chunks from MemSpace B when querying MemSpace A")

    def test_H_cross_user_isolation(self):
        """Test H: Querying User 1 does not return chunks belonging to User 2."""
        doc_u2 = {
            "_id": TEST_DOC_1,
            "name": "User 2 Diary",
            "userId": TEST_USER_2,
            "memSpaceId": TEST_SPACE_A,
            "source": "local",
        }
        chunks = [
            {"chunkIndex": 0, "pageStart": 1, "pageEnd": 1, "text": "User 2 personal private memories and secrets."}
        ]
        index_chunks(doc_u2, chunks)

        # Query as User 1
        results = search_chunks(
            query="personal private memories",
            user_id=TEST_USER_1,
            mem_space_id=TEST_SPACE_A,
            limit=5,
        )
        self.assertEqual(len(results), 0, "Should return no chunks from User 2 when querying as User 1")


if __name__ == "__main__":
    unittest.main()
