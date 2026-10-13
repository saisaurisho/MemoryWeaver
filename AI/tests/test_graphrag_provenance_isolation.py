"""
Regression and isolation test suite for GraphRAG provenance and tenant scoping.

Covers:
- Provenance separation (genuine Neo4j vs MongoDB fallback)
- Elimination of synthetic relationship claims as genuine graph edges
- Strict Cypher tenant scoping (no wildcard bypasses for 'default' or empty string)
- Guard rails on missing/empty userId and memSpaceId
- Multi-user isolation when both users use 'default' memSpaceId
"""

import inspect
import unittest
from unittest.mock import MagicMock, patch

import os
import sys

_AI_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_MEMORY_RAG_DIR = os.path.join(_AI_DIR, "MemoryRAG")
for p in [_AI_DIR, _MEMORY_RAG_DIR]:
    if p not in sys.path:
        sys.path.insert(0, p)

from graph_retrieval import retrieve_knowledge_graph, _mongo_entity_fallback


class TestGraphRAGProvenanceAndIsolation(unittest.TestCase):
    """Test suite verifying GraphRAG provenance labels and tenant isolation."""

    def test_missing_user_id_returns_controlled_empty_response(self):
        """ISSUE 4 / Test 4: Empty or missing userId must never execute broad query."""
        res = retrieve_knowledge_graph("memories with Sarah", user_id="", mem_space_id="space_1")
        self.assertEqual(res["nodes"], [])
        self.assertEqual(res["relationships"], [])
        self.assertEqual(res["media_results"], [])
        self.assertFalse(res.get("is_fallback", False))

        res_spaces = retrieve_knowledge_graph("memories with Sarah", user_id="   ", mem_space_id="space_1")
        self.assertEqual(res_spaces["media_results"], [])

    def test_missing_mem_space_id_returns_controlled_empty_response(self):
        """ISSUE 4 / Test 3: Empty or missing memSpaceId must never execute broad query."""
        res = retrieve_knowledge_graph("memories with Sarah", user_id="user_123", mem_space_id="")
        self.assertEqual(res["nodes"], [])
        self.assertEqual(res["relationships"], [])
        self.assertEqual(res["media_results"], [])
        self.assertFalse(res.get("is_fallback", False))

        res_none = retrieve_knowledge_graph("memories with Sarah", user_id="user_123", mem_space_id=None)
        self.assertEqual(res_none["media_results"], [])

    def test_cypher_query_enforces_strict_tenant_invariant(self):
        """ISSUE 3: Cypher query must enforce m.userId = $user_id AND m.memSpaceId = $mem_space_id."""
        source_code = inspect.getsource(retrieve_knowledge_graph)

        # Must enforce strict equality on both tenant fields
        self.assertIn("m.userId = $user_id AND m.memSpaceId = $mem_space_id", source_code)

        # Must NOT contain the insecure permissive wildcards
        self.assertNotIn('$mem_space_id = "default"', source_code)
        self.assertNotIn('$user_id = ""', source_code)

    def test_critical_provenance_mongo_fallback_not_knowledge_graph(self):
        """CRITICAL PROVENANCE TEST & Test 1: Fallback must be source='mongo_fallback', matchType='entity_lookup'."""
        mock_mongo_media = [
            {
                "id": "media_mock_1",
                "mediaId": "media_mock_1",
                "memoryId": "mem_mock_1",
                "url": "http://example.com/1.jpg",
                "fileName": "photo1.jpg",
                "caption": "Photo with Sarah",
                "eventTitle": "Summer Trip",
                "location": "Paris",
                "tags": ["vacation"],
                "people": ["Sarah"],
                "graphScore": 0.0,
                "score": 15.0,
                "source": "mongo_fallback",
                "matchType": "entity_lookup",
            }
        ]

        # Force Neo4j driver to None so fallback is invoked
        with patch("graph_retrieval.get_neo4j_driver", return_value=None):
            with patch("graph_retrieval._mongo_entity_fallback", return_value=mock_mongo_media):
                res = retrieve_knowledge_graph(
                    "memories with Sarah",
                    user_id="user_test",
                    mem_space_id="space_test",
                )

                self.assertTrue(res.get("is_fallback"))
                self.assertEqual(res.get("source"), "mongo_fallback")
                self.assertNotEqual(res.get("source"), "knowledge_graph")

                self.assertEqual(len(res["media_results"]), 1)
                item = res["media_results"][0]
                self.assertEqual(item["source"], "mongo_fallback")
                self.assertNotEqual(item["source"], "knowledge_graph")
                self.assertEqual(item["matchType"], "entity_lookup")
                self.assertNotEqual(item["matchType"], "graph_traversal")
                self.assertEqual(item["graphScore"], 0.0)

                # Synthetic relationships in fallback must be explicitly marked as fallback/derived
                for rel in res["relationships"]:
                    self.assertTrue(rel.get("isFallback"))
                    self.assertTrue(rel.get("derived"))

                # Nodes must also be flagged as fallback
                for node in res["nodes"]:
                    self.assertTrue(node.get("isFallback"))

    def test_genuine_neo4j_traversal_has_knowledge_graph_provenance(self):
        """Test 2: Genuine Neo4j results must have source='knowledge_graph', matchType='graph_traversal'."""
        mock_record = {
            "mediaId": "media_neo_1",
            "memoryId": "mem_neo_1",
            "url": "http://example.com/neo.jpg",
            "fileName": "neo.jpg",
            "caption": "Trip with Alice",
            "capturedAt": "2026-05-01",
            "aestheticScore": 0.85,
            "location": "Rome",
            "eventTitle": "Rome Holiday",
            "tags": ["colosseum"],
            "people": ["Alice"],
            "score": 25.0,
        }

        mock_session = MagicMock()
        mock_session.run.return_value = [mock_record]
        mock_session_ctx = MagicMock()
        mock_session_ctx.__enter__.return_value = mock_session
        mock_session_ctx.__exit__.return_value = None

        mock_driver = MagicMock()
        mock_driver.session.return_value = mock_session_ctx

        with patch("graph_retrieval.get_neo4j_driver", return_value=mock_driver):
            res = retrieve_knowledge_graph(
                "memories with Alice",
                user_id="user_neo",
                mem_space_id="space_neo",
            )

            self.assertFalse(res.get("is_fallback"))
            self.assertEqual(res.get("source"), "knowledge_graph")
            self.assertEqual(len(res["media_results"]), 1)

            item = res["media_results"][0]
            self.assertEqual(item["source"], "knowledge_graph")
            self.assertEqual(item["matchType"], "graph_traversal")
            self.assertEqual(item["score"], 25.0)

            # Verified genuine relationships must NOT be flagged as fallback
            for rel in res["relationships"]:
                self.assertFalse(rel.get("isFallback", False))

            for node in res["nodes"]:
                self.assertFalse(node.get("isFallback", False))

    def test_default_memspace_isolation_two_users(self):
        """Test 5 & 6: Two users both using memSpaceId='default' pass strict user_id to session.run."""
        mock_session = MagicMock()
        mock_session.run.return_value = []
        mock_session_ctx = MagicMock()
        mock_session_ctx.__enter__.return_value = mock_session
        mock_session_ctx.__exit__.return_value = None

        mock_driver = MagicMock()
        mock_driver.session.return_value = mock_session_ctx

        with patch("graph_retrieval.get_neo4j_driver", return_value=mock_driver):
            # Query as User A in "default"
            retrieve_knowledge_graph("photos with Bob", user_id="user_alice", mem_space_id="default")
            args_alice, kwargs_alice = mock_session.run.call_args
            self.assertEqual(kwargs_alice["user_id"], "user_alice")
            self.assertEqual(kwargs_alice["mem_space_id"], "default")

            # Query as User B in "default"
            retrieve_knowledge_graph("photos with Bob", user_id="user_bob", mem_space_id="default")
            args_bob, kwargs_bob = mock_session.run.call_args
            self.assertEqual(kwargs_bob["user_id"], "user_bob")
            self.assertEqual(kwargs_bob["mem_space_id"], "default")

            # Invariant: Each query is explicitly scoped to its own user, never cross-contaminating
            self.assertNotEqual(kwargs_alice["user_id"], kwargs_bob["user_id"])


if __name__ == "__main__":
    unittest.main()
