import os
import sys
import unittest
import numpy as np

AI_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if AI_DIR not in sys.path:
    sys.path.insert(0, AI_DIR)

from generator.video_composer import compile_video_journal, _extract_video_clip_slide_frames


class TestVideoClipJournal(unittest.TestCase):
    def test_extract_video_clip_slide_frames(self):
        video_path = os.path.join(AI_DIR, "assets", "video1.mp4")
        self.assertTrue(os.path.exists(video_path), "video1.mp4 should exist for test")

        frames = _extract_video_clip_slide_frames(
            video_url_or_path=video_path,
            start_time=1.0,
            end_time=3.5,
            frames_needed=48,
            target_w=1920,
            target_h=1080,
            style="nostalgic",
        )
        self.assertEqual(len(frames), 48, "Should extract exactly 48 frames")
        self.assertEqual(frames[0].shape, (1080, 1920, 3), "Frame dimensions must be 1080x1920x3")

    def test_compile_hybrid_journal(self):
        video_path = os.path.join(AI_DIR, "assets", "video1.mp4")
        self.assertTrue(os.path.exists(video_path))

        # Mixed media items: 1 video clip + 1 static image
        items = [
            {
                "type": "video_clip",
                "media_type": "video_clip",
                "video_url": video_path,
                "start_time": 1.0,
                "end_time": 4.0,
                "title": "Action Clip",
                "caption": "Friends running along the beach",
            },
            {
                "type": "image",
                "url": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800",
                "title": "Sunset Shot",
                "caption": "Beautiful golden hour view",
            },
        ]

        out_path = os.path.join(AI_DIR, "assets", "test_hybrid_journal.mp4")
        res = compile_video_journal(
            image_items=items,
            output_path=out_path,
            fps=24,
            target_duration=6.0,
            transition_duration=0.3,
            style="cinematic",
        )

        self.assertTrue(os.path.exists(out_path), "Rendered mp4 must exist")
        self.assertGreater(res["total_frames"], 0)
        self.assertEqual(res["slide_count"], 2)
        print("\n[SUCCESS] Test hybrid journal successfully compiled:", res)


if __name__ == "__main__":
    unittest.main()
