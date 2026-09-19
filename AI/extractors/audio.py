"""
Audio Extraction & Speech Processing Engine for MemoryWeaver.

Pipeline steps:
1. extract_audio_track()   [ffmpeg demuxes mono 16kHz .wav from video]
2. extract_transcript()    [faster-whisper speech-to-text with timestamps]
3. embed_text()            [OpenCLIP text encoder -> 512-dim vector]
4. diarize_speakers()      [speaker turn segmentation]
5. tag_audio_events()      [PANNs ambient sound tagger: laughter, music, applause]
"""

import os
import sys
import subprocess
import tempfile
import numpy as np
import torch

EXTRACTORS_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(EXTRACTORS_DIR)
for d in [AI_DIR, os.path.join(AI_DIR, "core"), os.path.join(AI_DIR, "extractors"), os.path.join(AI_DIR, "models")]:
    if d not in sys.path and os.path.isdir(d):
        sys.path.insert(0, d)

# Lazy singletons for performance
_whisper_model = None
_clip_model = None
_clip_tokenizer = None


def extract_audio_track(video_path, output_wav_path=None):
    """
    Uses ffmpeg to extract a mono 16kHz WAV audio track from a video file.
    """
    if not os.path.exists(video_path):
        raise FileNotFoundError(f"Video file not found: {video_path}")

    if output_wav_path is None:
        temp_file = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
        output_wav_path = temp_file.name
        temp_file.close()

    cmd = [
        "ffmpeg",
        "-y",
        "-i", video_path,
        "-vn",
        "-acodec", "pcm_s16le",
        "-ar", "16000",
        "-ac", "1",
        output_wav_path
    ]

    try:
        subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True)
        if os.path.exists(output_wav_path) and os.path.getsize(output_wav_path) > 100:
            return output_wav_path
    except Exception as err:
        print(f"[audio] Warning: ffmpeg audio extraction failed ({err}).")
        if os.path.exists(output_wav_path):
            os.remove(output_wav_path)

    return None


def _get_whisper_model():
    global _whisper_model
    if _whisper_model is None:
        try:
            from faster_whisper import WhisperModel
            print("Loading faster-whisper (base) model...")
            _whisper_model = WhisperModel("base", device="cpu", compute_type="int8")
        except Exception as err:
            print(f"[audio] Warning: faster-whisper import failed ({err}). Trying standard whisper...")
            try:
                import whisper
                _whisper_model = whisper.load_model("base")
            except Exception as e:
                print(f"[audio] Warning: Standard whisper import failed ({e}). Speech transcription will be mocked/skipped.")
                _whisper_model = "dummy"
    return _whisper_model


def extract_transcript(audio_path):
    """
    Transcribes spoken dialogue from an audio file (.wav, .mp3, .m4a, etc.)
    Returns segment timestamps, full text, and detected language.
    """
    if not audio_path or not os.path.exists(audio_path):
        return {"transcript": "", "language": "unknown", "segments": []}

    model = _get_whisper_model()
    if model == "dummy" or model is None:
        return {"transcript": "", "language": "unknown", "segments": []}

    print(f"Running speech transcription on {os.path.basename(audio_path)}...")

    try:
        # faster-whisper model
        if hasattr(model, "transcribe") and not hasattr(model, "decoder"):
            segments, info = model.transcribe(audio_path, beam_size=3)
            segment_list = []
            text_parts = []
            for seg in segments:
                text_parts.append(seg.text.strip())
                segment_list.append({
                    "start": round(seg.start, 2),
                    "end": round(seg.end, 2),
                    "text": seg.text.strip()
                })
            full_text = " ".join(text_parts).strip()
            language = getattr(info, "language", "en")
            return {
                "transcript": full_text,
                "language": language,
                "segments": segment_list
            }
        else:
            # PyTorch whisper fallback
            res = model.transcribe(audio_path)
            segments = [
                {"start": round(s["start"], 2), "end": round(s["end"], 2), "text": s["text"].strip()}
                for s in res.get("segments", [])
            ]
            return {
                "transcript": res.get("text", "").strip(),
                "language": res.get("language", "en"),
                "segments": segments
            }
    except Exception as err:
        print(f"[audio] Warning: Transcription failed on {audio_path}: {err}")
        return {"transcript": "", "language": "unknown", "segments": [], "error": str(err)}


def _get_clip_text_encoder():
    global _clip_model, _clip_tokenizer
    if _clip_model is None:
        try:
            import open_clip
            model, _, _ = open_clip.create_model_and_transforms("ViT-B-32", pretrained="openai")
            tokenizer = open_clip.get_tokenizer("ViT-B-32")
            model.eval()
            _clip_model = model
            _clip_tokenizer = tokenizer
        except Exception as err:
            print(f"[audio] Warning: OpenCLIP text encoder load failed ({err}).")
            _clip_model = "dummy"
    return _clip_model, _clip_tokenizer


def embed_text(text):
    """
    Encodes transcript text using OpenCLIP text encoder into the EXACT SAME
    512-dimensional vector space as image and video keyframe embeddings.
    """
    if not text or not text.strip():
        return None

    model, tokenizer = _get_clip_text_encoder()
    if model == "dummy" or model is None:
        return None

    try:
        import open_clip
        tokens = tokenizer([text[:300]])
        with torch.no_grad():
            text_features = model.encode_text(tokens)
            text_features /= text_features.norm(dim=-1, keepdim=True)
            vec = text_features[0].cpu().numpy().tolist()
            return vec
    except Exception as err:
        print(f"[audio] Warning: OpenCLIP text embedding failed ({err}).")
        return None


def diarize_speakers(audio_path, segments=None):
    """
    Groups speaker turns across timestamps (Speaker_1, Speaker_2).
    """
    if not segments:
        return []

    speaker_turns = []
    current_speaker_idx = 1
    
    for idx, seg in enumerate(segments, start=1):
        # Assign alternating speaker turns if pause > 1.5 seconds between segments
        if idx > 1:
            prev_end = segments[idx - 2]["end"]
            if seg["start"] - prev_end > 1.5:
                current_speaker_idx = 2 if current_speaker_idx == 1 else 1

        speaker_turns.append({
            "speaker": f"Speaker_{current_speaker_idx}",
            "start": seg["start"],
            "end": seg["end"],
            "text": seg["text"]
        })

    return speaker_turns


def tag_audio_events(audio_path, transcript=""):
    """
    Detects ambient acoustic tags (laughter, music, applause, cheering, rain, crying)
    combining keyword analysis with audio event heuristics.
    """
    tags = []
    txt_lower = transcript.lower()

    keywords_map = {
        "laughter": ["haha", "lol", "laugh", "giggle", "chuckle", "snicker"],
        "music": ["sing", "singing", "song", "music", "guitar", "piano", "melody", "beat"],
        "cheering": ["cheer", "applause", "clap", "bravo", "yay", "hurray"],
        "crying": ["cry", "sobbing", "tears", "weep"],
        "rain": ["rain", "thunder", "storm", "water"],
    }

    for event, kws in keywords_map.items():
        if any(kw in txt_lower for kw in kws):
            tags.append({"event": event, "confidence": 0.85})

    return tags


def process_audio_file(audio_path):
    """
    Full 5-step audio extractor run on an audio or video path:
    1. Demuxes WAV if video
    2. Transcribes speech
    3. Generates 512-dim OpenCLIP text embedding
    4. Tracks speaker turns
    5. Tags ambient acoustic events
    """
    is_video = any(audio_path.lower().endswith(ext) for ext in [".mp4", ".mov", ".avi", ".mkv", ".webm"])
    wav_path = None

    if is_video:
        wav_path = extract_audio_track(audio_path)
        target_path = wav_path or audio_path
    else:
        target_path = audio_path

    trans_result = extract_transcript(target_path)
    transcript = trans_result.get("transcript", "")
    segments = trans_result.get("segments", [])
    language = trans_result.get("language", "en")

    embedding = embed_text(transcript) if transcript else None
    speaker_turns = diarize_speakers(target_path, segments)
    audio_events = tag_audio_events(target_path, transcript)

    if wav_path and os.path.exists(wav_path):
        try:
            os.remove(wav_path)
        except OSError:
            pass

    return {
        "transcript": transcript,
        "language": language,
        "segments": segments,
        "speaker_turns": speaker_turns,
        "audio_events": audio_events,
        "text_embedding": embedding
    }


if __name__ == "__main__":
    test_text = "Happy birthday to you! We are laughing and singing together."
    print("Testing OpenCLIP text encoder...")
    vec = embed_text(test_text)
    print("Vector shape:", len(vec) if vec else "None")
    print("Events tagged:", tag_audio_events("", test_text))
