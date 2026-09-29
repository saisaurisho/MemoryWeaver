"""
Standalone Audio processing pipeline for MemoryWeaver.

Handles standalone audio files (.mp3, .wav, .m4a, .flac, .aac, .ogg):
1. Runs speech transcription (faster-whisper) -> segments + timestamps
2. OpenCLIP text encoder -> 512-dim vector matching image/frame embeddings
3. Speaker turn tracking (Speaker_1, Speaker_2)
4. Ambient acoustic sound tagging (laughter, music, applause)
5. Persists metadata document (media_type: "Audio") to MongoDB
"""

import os
import sys
import argparse
from datetime import datetime, timezone

PIPELINES_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(PIPELINES_DIR)
for d in [AI_DIR, os.path.join(AI_DIR, "core"), os.path.join(AI_DIR, "extractors"), os.path.join(AI_DIR, "pipelines"), os.path.join(AI_DIR, "models")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

try:
    from extractors.audio import process_audio_file
    from core.mongo_client import save_image_metadata
except ImportError:
    from audio import process_audio_file
    from mongo_client import save_image_metadata

SUPPORTED_AUDIO_EXTENSIONS = (".mp3", ".wav", ".m4a", ".flac", ".aac", ".ogg", ".wma")


def process_audio(audio_path, uploaded_by="User", source="Audio Upload", memory_id=None, user_id=None, audio_id=None, audio_url=None):
    print(f"\n=== Processing standalone audio file {audio_path} ===")

    if not os.path.exists(audio_path):
        raise FileNotFoundError(f"Audio file not found: {audio_path}")

    file_size = os.path.getsize(audio_path)
    file_name = os.path.basename(audio_path)
    now = datetime.now(timezone.utc).isoformat()

    audio_res = process_audio_file(audio_path)

    document = {
        "file_name": file_name,
        "file_path": os.path.abspath(audio_path),
        "file_size": file_size,
        "media_type": "Audio",
        "captured_at": now,
        "uploaded_by": uploaded_by,
        "owner": uploaded_by,
        "source": source,
        "caption": {"caption": audio_res.get("transcript", "")},
        "audio_transcript": audio_res.get("transcript", ""),
        "language": audio_res.get("language", "en"),
        "segments": audio_res.get("segments", []),
        "speaker_turns": audio_res.get("speaker_turns", []),
        "audio_events": audio_res.get("audio_events", []),
        "clip": audio_res.get("text_embedding"),
        "updated_at": now
    }

    if memory_id and user_id and audio_id and audio_url:
        metadata_payload = {
            "caption": {"caption": audio_res.get("transcript", "")},
            "audioTranscript": audio_res.get("transcript", ""),
            "language": audio_res.get("language", "en"),
            "segments": audio_res.get("segments", []),
            "speakerTurns": audio_res.get("speaker_turns", []),
            "audioEvents": audio_res.get("audio_events", []),
            "clip": audio_res.get("text_embedding"),
            "mediaType": "Audio"
        }
        save_image_metadata(user_id, memory_id, audio_id, audio_url, metadata_payload)
        print(f"[audio_pipeline] Persisted standalone audio metadata for {audio_id} to MongoDB.")

    return document


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Process standalone audio file.")
    parser.add_argument("--input", required=True, help="Path to audio file")
    parser.add_argument("--uploaded-by", default="User", help="Uploader name")

    args = parser.parse_args()
    doc = process_audio(args.input, uploaded_by=args.uploaded_by)
    print("\nProcessed Audio Document:")
    print("Transcript:", doc["audio_transcript"])
    print("Language:", doc["language"])
    print("Audio Events:", doc["audio_events"])
    print("Embedding length:", len(doc["clip"]) if doc["clip"] else "None")
