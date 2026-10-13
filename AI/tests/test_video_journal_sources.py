import unittest
import os
import sys

AI_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if AI_DIR not in sys.path:
    sys.path.insert(0, AI_DIR)
from services.video_journal_sources import extract_source_memory_media, memory_lookup_filter


class VideoJournalSourceTests(unittest.TestCase):
    def test_memory_lookup_is_scoped_by_id_owner_and_memspace(self):
        query = memory_lookup_filter("memory-1", "owner-1", "space-1")
        self.assertEqual(query, {"_id": "memory-1", "userId": "owner-1", "memSpaceId": "space-1"})

    def test_task_resolves_real_media_with_canonical_memory_id(self):
        memory = {
            "_id": "memory-1",
            "title": "Rotaract",
            "media": [
                {"id": "photo-1", "url": "https://cdn.example/photo.jpg", "mimeType": "image/jpeg"},
                {"id": "document-1", "url": "https://cdn.example/doc.pdf", "mimeType": "application/pdf"},
                {"id": "missing-url"},
            ],
        }
        items = extract_source_memory_media(memory)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["memoryId"], "memory-1")
        self.assertEqual(items[0]["url"], "https://cdn.example/photo.jpg")
        self.assertEqual(items[0]["source"], "journal_memory")

    def test_empty_or_unsupported_media_cannot_become_composer_items(self):
        self.assertEqual(extract_source_memory_media({"_id": "memory-2", "media": []}), [])
        self.assertEqual(extract_source_memory_media({"_id": "memory-3", "media": [{"url": "https://cdn.example/clip.mp4", "mimeType": "video/mp4"}]}), [])


if __name__ == "__main__":
    unittest.main()
