import os
import sys
import unittest
from unittest.mock import MagicMock, patch
import cv2

AI_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if AI_DIR not in sys.path:
    sys.path.insert(0, AI_DIR)

from tasks.video_journal_tasks import _retrieve_continuous_video_clips
from generator.video_composer import compile_video_journal


class TestEndToEndJournalRetrievalAndCreation(unittest.TestCase):
    def test_e2e_retrieval_and_journal_creation(self):
        video_real_path = os.path.join(AI_DIR, "assets", "video1.mp4")
        self.assertTrue(os.path.exists(video_real_path), f"Video missing: {video_real_path}")

        print("\n" + "=" * 80)
        print("[E2E TEST] STAGE 1: Testing Video Clip Retrieval from Database Records")
        print("=" * 80)

        # Mock MongoDB collections to simulate user database state with video1.mp4
        mock_db = MagicMock()
        mock_vf_col = MagicMock()
        mock_fm_col = MagicMock()
        mock_db.__getitem__.side_effect = lambda name: mock_vf_col if name == "videoframes" else mock_fm_col

        mock_vf_col.find.return_value = [{
            "_id": "vf_video1_test",
            "videoId": "vid_video1",
            "videoUrl": video_real_path,
            "albumTitle": "Weekend Trip Highlights",
            "durationSeconds": 13.0,
            "createdAt": "2026-10-06T00:00:00Z"
        }]

        # Keyframe representing a 4.0s shot segment from video1.mp4
        keyframes_mock = [
            {
                "videoId": "vid_video1",
                "timestampSeconds": 2.0,
                "startTime": 1.0,
                "endTime": 5.0,
                "durationSeconds": 4.0,
                "caption": "Friends smiling and walking outdoors in nature",
                "objects": [{"name": "person"}],
                "faces": [{"personLabel": "Friend_1"}],
                "ocrText": [],
                "createdAt": "2026-10-06T00:00:00Z"
            }
        ]

        mock_sort = MagicMock()
        mock_sort.sort.return_value = keyframes_mock
        mock_fm_col.find.return_value = mock_sort

        prompt = "Create a journal of friends walking outside in nature"

        with patch("tasks.video_journal_tasks.get_mongo_db", return_value=mock_db):
            retrieved_clips = _retrieve_continuous_video_clips(
                user_id="user_test_99",
                mem_space_id="mem_space_test_99",
                prompt=prompt,
                min_clip_duration=2.0
            )

        print(f"Retrieved {len(retrieved_clips)} video clip(s) for prompt '{prompt}':")
        for c in retrieved_clips:
            print(f"  Clip ID: {c['id']}")
            print(f"  Time Span: {c['start_time']}s to {c['end_time']}s (Duration: {c['duration']}s)")
            print(f"  Snippet: {c['snippet']}")
            print(f"  Priority Score: {c['score']}")

        self.assertEqual(len(retrieved_clips), 1, "Should retrieve exactly 1 clip matching the shot")
        clip = retrieved_clips[0]
        self.assertEqual(clip["type"], "video_clip")
        self.assertEqual(clip["start_time"], 1.0)
        self.assertEqual(clip["end_time"], 5.0)
        self.assertEqual(clip["duration"], 4.0)
        self.assertGreaterEqual(clip["duration"], 2.0)

        print("\n" + "=" * 80)
        print("[E2E TEST] STAGE 2: Testing Video Journal Creation with Retrieved Clip + Photo")
        print("=" * 80)

        # Create a local test photo image to avoid network flakiness
        local_photo_path = os.path.join(AI_DIR, "assets", "temp_test_photo.jpg")
        cap_v = cv2.VideoCapture(video_real_path)
        ret, sample_img = cap_v.read()
        cap_v.release()
        self.assertTrue(ret, "Should read frame from video1.mp4 to make local photo")
        cv2.imwrite(local_photo_path, sample_img)

        try:
            render_items = [
                clip,  # The retrieved 4.0s video clip
                {
                    "type": "image",
                    "url": local_photo_path,
                    "title": "Campground Arrival",
                    "caption": "Sunny morning at the campsite",
                }
            ]

            output_journal_path = os.path.join(AI_DIR, "assets", "test_e2e_journal_output.mp4")
            if os.path.exists(output_journal_path):
                os.remove(output_journal_path)

            compilation_result = compile_video_journal(
                image_items=render_items,
                output_path=output_journal_path,
                fps=24,
                target_duration=6.0,
                transition_duration=0.3,
                style="nostalgic",
            )

            print("\nCompilation Result:", compilation_result)
            self.assertTrue(os.path.exists(output_journal_path), "Rendered video file must exist on disk")
            self.assertGreater(os.path.getsize(output_journal_path), 50000, "Rendered video file must be non-empty (>50KB)")

            # Verify the resulting MP4 using OpenCV VideoCapture
            reader = cv2.VideoCapture(output_journal_path)
            self.assertTrue(reader.isOpened(), "Rendered MP4 must be valid and readable by cv2")

            w = int(reader.get(cv2.CAP_PROP_FRAME_WIDTH))
            h = int(reader.get(cv2.CAP_PROP_FRAME_HEIGHT))
            fps = reader.get(cv2.CAP_PROP_FPS)
            frame_count = int(reader.get(cv2.CAP_PROP_FRAME_COUNT))
            duration_secs = frame_count / fps if fps > 0 else 0
            reader.release()

            print(f"Rendered Video Invariants:")
            print(f"  Resolution: {w} x {h} (Expected: 1920 x 1080)")
            print(f"  FPS: {fps}")
            print(f"  Total Frames: {frame_count}")
            print(f"  Playable Duration: {duration_secs:.2f}s")

            self.assertEqual(w, 1920)
            self.assertEqual(h, 1080)
            self.assertGreater(frame_count, 100)
            self.assertGreaterEqual(duration_secs, 5.0)

            print("\n[SUCCESS] E2E Retrieval and Video Journal Creation completed and verified successfully!")

        finally:
            if os.path.exists(local_photo_path):
                os.remove(local_photo_path)
            if os.path.exists(output_journal_path):
                os.remove(output_journal_path)


if __name__ == "__main__":
    unittest.main()
