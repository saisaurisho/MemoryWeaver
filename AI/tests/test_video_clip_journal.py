import os
import sys
import unittest
import tempfile
import numpy as np
from PIL import Image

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

        # Use a deterministic local image fixture so this regression works offline.
        with tempfile.TemporaryDirectory() as temp_dir:
            image_path = os.path.join(temp_dir, "sunset.png")
            Image.new("RGB", (640, 480), (220, 135, 75)).save(image_path)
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
                    "url": image_path,
                    "title": "Sunset Shot",
                    "caption": "Beautiful golden hour view",
                },
            ]
            out_path = os.path.join(temp_dir, "test_hybrid_journal.mp4")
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
            self.assertGreater(res["duration_seconds"], 0)
            self.assertEqual(res["slide_count"], 2)
            capture = __import__("cv2").VideoCapture(out_path)
            try:
                self.assertTrue(capture.isOpened(), "Rendered MP4 must expose a video stream")
                self.assertGreater(capture.get(__import__("cv2").CAP_PROP_FPS), 0)
                self.assertTrue(capture.read()[0], "Rendered MP4 must decode a frame")
            finally:
                capture.release()
            print("\n[SUCCESS] Test hybrid journal successfully compiled:", res)

    def test_undecodable_source_fails_instead_of_rendering_blank_slide(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            with self.assertRaisesRegex(RuntimeError, "Could not decode source media"):
                compile_video_journal(
                    image_items=[{"type": "image", "url": os.path.join(temp_dir, "missing.png")}],
                    output_path=os.path.join(temp_dir, "should_not_exist.mp4"),
                    fps=24,
                    target_duration=3.0,
                )


if __name__ == "__main__":
    unittest.main()
