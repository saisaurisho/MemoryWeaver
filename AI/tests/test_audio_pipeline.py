import numpy as np
if not hasattr(np, "long"):
    np.long = np.int64
if not hasattr(np, "ulong"):
    np.ulong = np.uint64

import sys
import os

AI_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for d in [AI_DIR, os.path.join(AI_DIR, "pipelines"), os.path.join(AI_DIR, "extractors"), os.path.join(AI_DIR, "core")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

from extractors.audio import embed_text, tag_audio_events, diarize_speakers

def test_audio_pipeline():
    print("Testing Audio Extractor & OpenCLIP Text Encoder...")
    sample_text = "Happy birthday to you! Everyone is singing and laughing."
    
    # 1. OpenCLIP text encoder test
    vec = embed_text(sample_text)
    print("  [OpenCLIP Text Encoder] Vector length:", len(vec) if vec else "None")
    assert vec is not None and len(vec) == 512, "OpenCLIP text embedding must return 512-dimensional vector"

    # 2. Audio ambient event tagging test
    events = tag_audio_events("", sample_text)
    print("  [Ambient Event Tagger] Events detected:", events)
    event_names = [e["event"] for e in events]
    assert "laughter" in event_names or "music" in event_names, "Should detect laughter or music keywords"

    # 3. Speaker diarization test
    sample_segments = [
        {"start": 0.5, "end": 2.0, "text": "Hello world"},
        {"start": 4.5, "end": 6.0, "text": "Hi there!"}
    ]
    turns = diarize_speakers("", sample_segments)
    print("  [Speaker Diarization] Speaker turns:", turns)
    assert len(turns) == 2, "Should create 2 speaker turns"
    assert turns[0]["speaker"] != turns[1]["speaker"], "Should switch speakers across pause > 1.5s"

    print("\n[SUCCESS] All Audio Pipeline unit tests passed successfully!")

if __name__ == "__main__":
    test_audio_pipeline()
