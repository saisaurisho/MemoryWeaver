import sys
import os
import shutil

AI_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if AI_DIR not in sys.path:
    sys.path.insert(0, AI_DIR)

from pipelines.video_metadata_pipeline import extract_frames, deduplicate_candidate_frames, DEFAULT_SAMPLE_INTERVAL_SECONDS

def run_real_video_test():
    video_path = os.path.join(AI_DIR, "assets", "video1.mp4")
    assert os.path.exists(video_path), f"Video file not found at {video_path}"

    test_out_dir = os.path.join(AI_DIR, "assets", "test_video1_frames")
    os.makedirs(test_out_dir, exist_ok=True)

    try:
        print(f"\n[Step 1] Extracting frames from {video_path}...")
        sampled_frames, video_info = extract_frames(
            video_path=video_path,
            output_dir=test_out_dir,
            sample_interval_seconds=0.5
        )
        print(f"Video Info: duration={video_info['duration_seconds']}s, fps={video_info['fps']}, sampled={len(sampled_frames)} frames")
        assert len(sampled_frames) > 0, "Failed to sample any frames from video1.mp4"

        print(f"\n[Step 2] Running deduplicate_candidate_frames with real OpenCLIP & Aesthetic models...")
        keyframes = deduplicate_candidate_frames(sampled_frames, dedup_threshold=0.88)
        print(f"Total keyframes identified: {len(keyframes)}")

        print("\n[Step 3] Validating shot boundaries and temporal constraints on all keyframes:")
        for idx, kf in enumerate(keyframes):
            fn = kf["frame_number"]
            ts = kf["timestamp_seconds"]
            st = kf["start_time"]
            et = kf["end_time"]
            dur = kf["duration_seconds"]
            size = kf["scene_cluster_size"]

            print(f"  Keyframe #{idx+1}: frame={fn}, ts={ts}s | Shot: [{st}s -> {et}s] (dur={dur}s, cluster_size={size})")

            # Assert boundary invariants
            assert st <= ts <= et, f"Keyframe timestamp {ts}s outside [{st}s, {et}s]"
            assert round(et - st, 2) == dur, f"Shot duration mismatch: {et - st} != {dur}"
            assert dur >= DEFAULT_SAMPLE_INTERVAL_SECONDS, f"Duration {dur}s smaller than sample interval"

            # Check if this shot qualifies as a >= 2.0s native clip
            is_clip_candidate = dur >= 2.0
            print(f"    -> Qualifies for video clip (>= 2.0s): {is_clip_candidate}")

        print("\n[SUCCESS] All keyframes passed temporal boundary and shot clustering validation on real video!")

    finally:
        # Cleanup temp frames
        if os.path.exists(test_out_dir):
            shutil.rmtree(test_out_dir, ignore_errors=True)

if __name__ == "__main__":
    run_real_video_test()
