import sys
import os
import unittest
from unittest.mock import patch, MagicMock
import numpy as np

# Ensure AI path is on sys.path
AI_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if AI_DIR not in sys.path:
    sys.path.insert(0, AI_DIR)

from pipelines.video_metadata_pipeline import deduplicate_candidate_frames as dedup_meta
from pipelines.video_pipeline import deduplicate_candidate_frames as dedup_standard


class TestTemporalClustering(unittest.TestCase):

    def test_temporally_constrained_clustering_video_metadata_pipeline(self):
        """
        Verify that visually identical frames separated by a large time gap (e.g. 100s)
        are NOT merged into the same cluster, and that start_time, end_time, and duration_seconds
        are accurately computed for each contiguous shot.
        """
        # Create 5 frames at t=0.0, 0.5, 1.0, 1.5, 2.0 (Shot A)
        # and 4 frames at t=100.0, 100.5, 101.0, 101.5 (Shot B, identical visual embedding)
        sampled_frames = []
        for i, t in enumerate([0.0, 0.5, 1.0, 1.5, 2.0]):
            sampled_frames.append({
                "frame_path": f"fake_shot_a_{i}.jpg",
                "frame_number": i * 15,
                "timestamp_seconds": t,
            })
        for i, t in enumerate([100.0, 100.5, 101.0, 101.5]):
            sampled_frames.append({
                "frame_path": f"fake_shot_b_{i}.jpg",
                "frame_number": 3000 + i * 15,
                "timestamp_seconds": t,
            })

        # Mock embedding and aesthetic score extractor calls
        # Embedding is constant [1.0, 0.0, 0.0] for all 9 frames (cosine sim = 1.0)
        # Shot A: aesthetics 5.0, 5.1, 5.9, 5.3, 5.2 -> keyframe is frame 2 (t=1.0)
        # Shot B: aesthetics 7.0, 7.8, 7.1, 7.2 -> keyframe is frame 1 of shot B (t=100.5)
        aes_scores = [5.0, 5.1, 5.9, 5.3, 5.2, 7.0, 7.8, 7.1, 7.2]

        def mock_run(name, fn, path):
            if name == "CLIP":
                return {"embedding": [1.0, 0.0, 0.0]}, "ok"
            elif name == "Aesthetic":
                idx = int(path.split("_")[-1].replace(".jpg", ""))
                if "shot_b" in path:
                    score = aes_scores[5 + idx]
                else:
                    score = aes_scores[idx]
                return {"score": score}, "ok"
            return {}, "ok"

        with patch("pipelines.video_metadata_pipeline._run", side_effect=mock_run):
            keyframes = dedup_meta(sampled_frames, dedup_threshold=0.88)

        # There MUST be 2 distinct keyframes (shots A and B), NOT 1 merged cluster!
        self.assertEqual(len(keyframes), 2, "Frames separated by 100s must not merge into 1 cluster")

        # Verify Shot A
        shot_a = keyframes[0]
        self.assertEqual(shot_a["timestamp_seconds"], 1.0, "Highest aesthetic frame in Shot A must be selected")
        self.assertEqual(shot_a["scene_cluster_size"], 5)
        self.assertEqual(shot_a["start_time"], 0.0)
        self.assertEqual(shot_a["end_time"], 2.5)
        self.assertEqual(shot_a["duration_seconds"], 2.5)

        # Verify Shot B
        shot_b = keyframes[1]
        self.assertEqual(shot_b["timestamp_seconds"], 100.5, "Highest aesthetic frame in Shot B must be selected")
        self.assertEqual(shot_b["scene_cluster_size"], 4)
        self.assertEqual(shot_b["start_time"], 100.0)
        self.assertEqual(shot_b["end_time"], 102.0)
        self.assertEqual(shot_b["duration_seconds"], 2.0)

    def test_temporally_constrained_clustering_video_pipeline(self):
        """
        Verify video_pipeline.py also enforces temporal contiguity and computes boundaries.
        """
        sampled_frames = []
        for i, t in enumerate([0.0, 0.5, 1.0]):
            sampled_frames.append({
                "frame_path": f"fake_std_a_{i}.jpg",
                "frame_number": i * 15,
                "timestamp_seconds": t,
            })
        for i, t in enumerate([60.0, 60.5]):
            sampled_frames.append({
                "frame_path": f"fake_std_b_{i}.jpg",
                "frame_number": 1800 + i * 15,
                "timestamp_seconds": t,
            })

        def mock_run_module(name, fn, path):
            if name == "CLIP":
                return {"embedding": [0.0, 1.0, 0.0]}, "ok"
            elif name == "Aesthetic":
                return {"score": 6.5}, "ok"
            return {}, "ok"

        with patch("pipelines.video_pipeline._run_module", side_effect=mock_run_module):
            keyframes = dedup_standard(sampled_frames, dedup_threshold=0.88)

        self.assertEqual(len(keyframes), 2, "Temporal gap of 60s must separate shots")
        self.assertEqual(keyframes[0]["start_time"], 0.0)
        self.assertEqual(keyframes[0]["end_time"], 1.5)
        self.assertEqual(keyframes[0]["duration_seconds"], 1.5)
        self.assertEqual(keyframes[1]["start_time"], 60.0)
        self.assertEqual(keyframes[1]["end_time"], 61.0)
        self.assertEqual(keyframes[1]["duration_seconds"], 1.0)

    def test_retrieve_continuous_video_clips_single_shot_and_adjacent(self):
        """
        Verify that _retrieve_continuous_video_clips accurately uses startTime and endTime:
        1. A single keyframe whose contiguous shot duration >= 2.0s is extracted as a video_clip.
        2. Two temporally adjacent keyframes whose combined span >= 2.0s are aggregated.
        3. A short isolated shot (< 1.0s) is discarded.
        """
        from tasks.video_journal_tasks import _retrieve_continuous_video_clips

        mock_db = MagicMock()
        mock_vf_col = MagicMock()
        mock_fm_col = MagicMock()
        mock_db.__getitem__.side_effect = lambda name: mock_vf_col if name == "videoframes" else mock_fm_col

        mock_vf_col.find.return_value = [{
            "_id": "vf_123",
            "videoId": "vid_abc",
            "videoUrl": "https://example.com/test.mp4",
            "albumTitle": "Birthday Celebration",
            "durationSeconds": 120.0,
        }]

        # Keyframe 1: Contiguous Shot 1 (startTime=5.0, endTime=8.0, durationSeconds=3.0) -> Single shot >= 2.0s
        # Keyframe 2: Contiguous Shot 2 (startTime=20.0, endTime=21.0, durationSeconds=1.0)
        # Keyframe 3: Contiguous Shot 3 (startTime=21.2, endTime=22.4, durationSeconds=1.2) -> Adjacent to Shot 2 (gap 0.2s <= 1.5s), combined 20.0..22.4 = 2.4s >= 2.0s!
        # Keyframe 4: Isolated Shot 4 (startTime=50.0, endTime=50.5, durationSeconds=0.5) -> < 2.0s, should be omitted
        keyframes_data = [
            {
                "videoId": "vid_abc",
                "timestampSeconds": 6.5,
                "startTime": 5.0,
                "endTime": 8.0,
                "durationSeconds": 3.0,
                "caption": "Friends singing happy birthday around cake",
                "objects": [{"name": "cake"}, {"name": "person"}],
                "faces": [{"personLabel": "Alice"}],
            },
            {
                "videoId": "vid_abc",
                "timestampSeconds": 20.5,
                "startTime": 20.0,
                "endTime": 21.0,
                "durationSeconds": 1.0,
                "caption": "Opening birthday gifts together",
                "objects": [{"name": "gift box"}],
                "faces": [],
            },
            {
                "videoId": "vid_abc",
                "timestampSeconds": 21.8,
                "startTime": 21.2,
                "endTime": 22.4,
                "durationSeconds": 1.2,
                "caption": "Showing birthday card to everyone",
                "objects": [{"name": "card"}],
                "faces": [],
            },
            {
                "videoId": "vid_abc",
                "timestampSeconds": 50.2,
                "startTime": 50.0,
                "endTime": 50.5,
                "durationSeconds": 0.5,
                "caption": "Quick flash of birthday candle",
                "objects": [],
                "faces": [],
            },
        ]

        mock_sort = MagicMock()
        mock_sort.sort.return_value = keyframes_data
        mock_fm_col.find.return_value = mock_sort

        with patch("tasks.video_journal_tasks.get_mongo_db", return_value=mock_db):
            clips = _retrieve_continuous_video_clips(
                user_id="user_1",
                mem_space_id="space_1",
                prompt="birthday celebration with friends and cake",
                album_id="album_1",
                min_clip_duration=2.0
            )

        self.assertEqual(len(clips), 2, "Should retrieve 2 valid clips (single shot >=2s and merged adjacent shots >=2s)")
        
        # Verify first clip (from single shot >= 2.0s)
        clip1 = clips[0]
        self.assertEqual(clip1["type"], "video_clip")
        self.assertEqual(clip1["start_time"], 5.0)
        self.assertEqual(clip1["end_time"], 8.0)
        self.assertEqual(clip1["duration"], 3.0)

        # Verify second clip (from merged adjacent shots >= 2.0s)
        clip2 = clips[1]
        self.assertEqual(clip2["type"], "video_clip")
        self.assertEqual(clip2["start_time"], 20.0)
        self.assertEqual(clip2["end_time"], 22.4)
        self.assertEqual(clip2["duration"], 2.4)


if __name__ == "__main__":
    unittest.main()
