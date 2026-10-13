import os
import sys
import math
import tempfile
import requests
import subprocess
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont

AI_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if AI_DIR not in sys.path:
    sys.path.insert(0, AI_DIR)


def _download_image(url_or_path):
    """Download or load image from URL or local file path into PIL Image (RGB)."""
    if not url_or_path:
        return None
    try:
        if str(url_or_path).startswith(("http://", "https://")):
            from io import BytesIO
            # Retry up to 2 times with a 45-second timeout for high-res Cloudinary images
            for attempt in range(2):
                try:
                    res = requests.get(url_or_path, timeout=45)
                    if res.status_code == 200:
                        return Image.open(BytesIO(res.content)).convert("RGB")
                except Exception as req_err:
                    if attempt == 1:
                        raise req_err
        elif os.path.isfile(str(url_or_path)):
            return Image.open(str(url_or_path)).convert("RGB")
    except Exception as err:
        print(f"[video_composer] Image loading failed for '{url_or_path}': {err}")
    return None


def _create_padded_base_frame(pil_img, target_w=1920, target_h=1080):
    """Fit PIL image inside target_w x target_h with dark blurred background."""
    w, h = pil_img.size
    scale = min(target_w / w, target_h / h)
    new_w = max(1, int(w * scale))
    new_h = max(1, int(h * scale))

    scaled_img = pil_img.resize((new_w, new_h), Image.Resampling.LANCZOS)

    # Fast blurred background via downscaling
    arr = np.array(pil_img)
    small = cv2.resize(arr, (192, 108), interpolation=cv2.INTER_LINEAR)
    small_blur = cv2.GaussianBlur(small, (15, 15), 5)
    bg_cv = cv2.resize(small_blur, (target_w, target_h), interpolation=cv2.INTER_LINEAR)

    # Darken background
    bg_cv = (bg_cv * 0.35).astype(np.uint8)
    base_frame = Image.fromarray(bg_cv)

    # Paste scaled image in center
    offset_x = (target_w - new_w) // 2
    offset_y = (target_h - new_h) // 2
    base_frame.paste(scaled_img, (offset_x, offset_y))
    return base_frame


import re

def _clean_caption(cap):
    if not cap:
        return ""
    cap_str = str(cap).strip()
    if cap_str.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
        return ""
    patterns = [
        (r"^the image is a portrait of\s*", "Portrait of "),
        (r"^the image is a digital portrait of\s*", "Portrait of "),
        (r"^the image is a group of\s*", "Group of "),
        (r"^the image is a photo of\s*", ""),
        (r"^the image is a\s*", ""),
        (r"^the image shows\s*", ""),
        (r"^this is a photo of\s*", ""),
        (r"^this is a photograph of\s*", ""),
        (r"^a photograph of\s*", ""),
        (r"^an image of\s*", ""),
    ]
    for p, r in patterns:
        cap_str = re.sub(p, r, cap_str, flags=re.IGNORECASE)
    cap_str = cap_str.strip()
    if not cap_str:
        return ""
    cap_str = cap_str[0].upper() + cap_str[1:]
    if len(cap_str) > 75:
        cap_str = cap_str[:75].rsplit(" ", 1)[0] + "..."
    return cap_str


def _draw_lower_third_card(pil_img, title, caption, date_str, location_str):
    """Draw a semi-transparent glassmorphic card with title, caption, date, location."""
    w, h = pil_img.size
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    cleaned_cap = _clean_caption(caption)

    # Calculate card height based on presence of caption
    card_h = 135 if cleaned_cap else 100
    card_margin = 40
    card_left = card_margin
    card_right = w - card_margin
    card_bottom = h - card_margin
    card_top = card_bottom - card_h

    # Translucent card background
    draw.rounded_rectangle(
        [(card_left, card_top), (card_right, card_bottom)],
        radius=16,
        fill=(15, 23, 42, 200),  # Dark navy translucent
        outline=(255, 255, 255, 60),
        width=1,
    )

    # Font setup
    try:
        font_title = ImageFont.truetype("arial.ttf", 26)
        font_sub = ImageFont.truetype("arial.ttf", 20)
        font_meta = ImageFont.truetype("arial.ttf", 16)
    except IOError:
        font_title = ImageFont.load_default()
        font_sub = font_title
        font_meta = font_title

    # Text rendering
    text_x = card_left + 24
    curr_y = card_top + 16

    # Title
    t_text = title or "Memory Highlight"
    draw.text((text_x, curr_y), t_text[:60], fill=(255, 255, 255, 255), font=font_title)
    curr_y += 34

    # Caption
    if cleaned_cap and cleaned_cap.lower() != t_text.lower():
        draw.text((text_x, curr_y), cleaned_cap, fill=(226, 232, 240, 230), font=font_sub)
        curr_y += 28

    # Metadata (Date & Location)
    meta_parts = []
    if date_str:
        meta_parts.append(f"📅 {date_str}")
    if location_str:
        meta_parts.append(f"📍 {location_str}")
    if meta_parts:
        draw.text((text_x, curr_y), "  |  ".join(meta_parts), fill=(148, 163, 184, 255), font=font_meta)

    # Composite overlay onto main image
    return Image.alpha_composite(pil_img.convert("RGBA"), overlay).convert("RGB")


def _apply_style_filter(pil_img, style="nostalgic"):
    """Apply visual filters based on user chosen style."""
    w, h = pil_img.size
    arr = np.array(pil_img)

    if style == "nostalgic":
        # Warm film color grade (slightly boost Red/Green for golden hour feel)
        arr_f = arr.astype(np.float32)
        arr_f[:, :, 0] = np.clip(arr_f[:, :, 0] * 1.08, 0, 255)  # Red
        arr_f[:, :, 1] = np.clip(arr_f[:, :, 1] * 1.03, 0, 255)  # Green
        return Image.fromarray(arr_f.astype(np.uint8))
    elif style == "energetic":
        # Boost saturation and contrast
        hsv = cv2.cvtColor(arr, cv2.COLOR_RGB2HSV).astype(np.float32)
        hsv[:, :, 1] = np.clip(hsv[:, :, 1] * 1.25, 0, 255)  # Saturation
        rgb = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2RGB)
        return Image.fromarray(rgb)
    elif style == "cinematic":
        # Dark letterbox bars top & bottom (movie aspect ratio)
        draw = ImageDraw.Draw(pil_img)
        bar_h = 24
        draw.rectangle([(0, 0), (w, bar_h)], fill=(0, 0, 0))
        draw.rectangle([(0, h - bar_h), (w, h)], fill=(0, 0, 0))
        return pil_img
    elif style == "minimal":
        # Soft white inner border accent
        draw = ImageDraw.Draw(pil_img)
        draw.rectangle([(12, 12), (w - 12, h - 12)], outline=(255, 255, 255, 120), width=2)
        return pil_img

    return pil_img


def _apply_dynamic_motion(base_pil_img, frame_idx, total_frames, slide_idx=0):
    """Generate a single frame with dynamic Ken Burns pan & zoom motion."""
    progress = frame_idx / max(1, total_frames - 1)
    mode = slide_idx % 4

    w, h = base_pil_img.size

    if mode == 0:
        # Smooth Zoom In (1.0x -> 1.15x)
        zoom = 1.0 + 0.15 * progress
        crop_w = int(w / zoom)
        crop_h = int(h / zoom)
        crop_x = (w - crop_w) // 2
        crop_y = (h - crop_h) // 2
    elif mode == 1:
        # Pan Left to Right (1.10x zoom)
        zoom = 1.10
        crop_w = int(w / zoom)
        crop_h = int(h / zoom)
        max_pan_x = w - crop_w
        crop_x = int(max_pan_x * progress)
        crop_y = (h - crop_h) // 2
    elif mode == 2:
        # Smooth Zoom Out (1.15x -> 1.0x)
        zoom = 1.15 - 0.15 * progress
        crop_w = int(w / zoom)
        crop_h = int(h / zoom)
        crop_x = (w - crop_w) // 2
        crop_y = (h - crop_h) // 2
    else:
        # Pan Right to Left (1.10x zoom)
        zoom = 1.10
        crop_w = int(w / zoom)
        crop_h = int(h / zoom)
        max_pan_x = w - crop_w
        crop_x = int(max_pan_x * (1.0 - progress))
        crop_y = (h - crop_h) // 2

    cropped = base_pil_img.crop((crop_x, crop_y, crop_x + crop_w, crop_y + crop_h))
    zoomed = cropped.resize((w, h), Image.Resampling.BILINEAR)
    return np.array(zoomed)


def _download_video_temp(video_url_or_path):
    """
    Ensures video is available locally. Returns (local_path, is_temporary_file).
    """
    if not video_url_or_path:
        return None, False
    str_path = str(video_url_or_path).strip()
    if os.path.isfile(str_path):
        return os.path.abspath(str_path), False

    if str_path.startswith(("http://", "https://")):
        fd, temp_path = tempfile.mkstemp(suffix=".mp4", prefix="mw_clip_")
        os.close(fd)
        try:
            with requests.get(str_path, stream=True, timeout=60) as r:
                r.raise_for_status()
                with open(temp_path, "wb") as f:
                    for chunk in r.iter_content(chunk_size=65536):
                        f.write(chunk)
            return temp_path, True
        except Exception as err:
            if os.path.exists(temp_path):
                try:
                    os.remove(temp_path)
                except Exception:
                    pass
            print(f"[video_composer] Video download failed for '{str_path}': {err}")
            return None, False

    return None, False


def _extract_video_clip_slide_frames(
    video_url_or_path,
    start_time,
    end_time,
    frames_needed,
    target_w=1920,
    target_h=1080,
    style="nostalgic",
):
    """
    Extracts, letterboxes, styles, and returns exactly `frames_needed` BGR frames
    from a video segment between start_time and end_time.
    """
    local_path, is_temp = _download_video_temp(video_url_or_path)
    if not local_path or not os.path.isfile(local_path):
        return []

    try:
        cap = cv2.VideoCapture(local_path)
        if not cap.isOpened():
            print(f"[video_composer] Unable to open video: {local_path}")
            return []

        src_fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
        total_src_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        duration = total_src_frames / src_fps if src_fps > 0 else 0.0

        start_sec = max(0.0, float(start_time or 0.0))
        end_sec = min(duration, float(end_time or (start_sec + 2.0)))
        if end_sec <= start_sec:
            end_sec = min(duration, start_sec + 2.0)

        start_f = int(start_sec * src_fps)
        end_f = int(end_sec * src_fps)
        if end_f <= start_f:
            end_f = min(total_src_frames - 1, start_f + int(src_fps * 2))

        sample_indices = np.linspace(start_f, max(start_f, end_f), frames_needed, dtype=int)

        frames = []
        last_valid_bgr = None
        current_pos = -1

        for target_idx in sample_indices:
            if target_idx != current_pos:
                cap.set(cv2.CAP_PROP_POS_FRAMES, int(target_idx))
                current_pos = target_idx

            ret, bgr_frame = cap.read()
            current_pos += 1

            if not ret or bgr_frame is None:
                if last_valid_bgr is not None:
                    frames.append(last_valid_bgr.copy())
                continue

            # Convert to PIL, apply high-quality blurred padding and style filter
            rgb_frame = cv2.cvtColor(bgr_frame, cv2.COLOR_BGR2RGB)
            pil_frame = Image.fromarray(rgb_frame)
            padded_pil = _create_padded_base_frame(pil_frame, target_w, target_h)
            padded_pil = _apply_style_filter(padded_pil, style)

            processed_bgr = cv2.cvtColor(np.array(padded_pil), cv2.COLOR_RGB2BGR)
            last_valid_bgr = processed_bgr
            frames.append(processed_bgr)

        cap.release()

        # If any frames missed at the end, pad with last valid frame
        while len(frames) < frames_needed:
            if frames:
                frames.append(frames[-1].copy())
            else:
                blank = np.zeros((target_h, target_w, 3), dtype=np.uint8)
                frames.append(blank)

        return frames[:frames_needed]
    finally:
        if is_temp and os.path.exists(local_path):
            try:
                os.remove(local_path)
            except Exception:
                pass


def compile_video_journal(
    image_items: list,
    output_path: str,
    fps: int = 24,
    target_duration: float = 30.0,
    transition_duration: float = 0.4,
    style: str = "nostalgic",
) -> dict:
    """
    Compiles list of image and video clip memory items into an HD 1080p MP4 Video Journal matching target_duration & style.

    Parameters
    ----------
    image_items         : List of dicts containing image URL/path or video clip metadata (url, start_time, end_time).
    output_path         : Absolute destination .mp4 path.
    fps                 : Frames per second (default 24).
    target_duration     : Target total video duration in seconds (15s, 30s, 60s, 90s).
    transition_duration : Crossfade transition duration (default 0.4s).
    style               : Aesthetic style ('nostalgic', 'energetic', 'cinematic', 'minimal').

    Returns
    -------
    dict with keys: output_path, total_frames, duration_seconds, slide_count.
    """
    if not image_items:
        raise ValueError("[video_composer] No image items provided for video journal compilation.")

    target_w, target_h = 1920, 1080
    target_duration = float(target_duration or 30.0)

    # Determine slide count based on target duration
    if target_duration <= 20:
        max_slides = 5
    elif target_duration <= 45:
        max_slides = 10
    elif target_duration <= 75:
        max_slides = 15
    else:
        max_slides = 20

    num_slides = min(len(image_items), max_slides)
    if num_slides < 1:
        num_slides = 1

    slide_duration = (target_duration + max(0, num_slides - 1) * transition_duration) / num_slides
    slide_duration = max(2.0, min(8.0, slide_duration))

    frames_per_slide = int(slide_duration * fps)
    transition_frames = int(transition_duration * fps)

    image_items = image_items[:num_slides]

    # Render Frames for Each Slide (Dynamic Video Clips or Animated Static Images)
    slide_frame_buffers = []

    for s_idx, item in enumerate(image_items):
        is_clip = (item.get("type") == "video_clip" or item.get("media_type") == "video_clip")
        
        # ── Case A: Genuine Video Clip (Extracted continuous frames >= 2s) ──
        if is_clip:
            video_url = item.get("video_url") or item.get("url") or item.get("path")
            start_t = float(item.get("start_time", 0.0) or 0.0)
            end_t = float(item.get("end_time", start_t + slide_duration) or (start_t + slide_duration))
            print(f"  [video_composer] Slide #{s_idx+1}: Extracting {round(end_t - start_t, 2)}s video clip from '{os.path.basename(str(video_url))}' (t={start_t}s..{end_t}s)...")
            clip_frames = _extract_video_clip_slide_frames(
                video_url, start_t, end_t, frames_per_slide, target_w, target_h, style=style
            )
            if clip_frames and len(clip_frames) == frames_per_slide:
                slide_frame_buffers.append(clip_frames)
                continue
            print(f"  [video_composer] Slide #{s_idx+1}: Video clip fallback to static image frame.")

        # ── Case B: Static Image with Dynamic Motion ──
        url_or_path = item.get("url") or item.get("imageUrl") or item.get("image_path") or item.get("id")
        pil_img = _download_image(url_or_path)
        if pil_img is None:
            raise RuntimeError(f"[video_composer] Could not decode source media for slide #{s_idx + 1}.")

        base_frame = _create_padded_base_frame(pil_img, target_w, target_h)
        base_frame = _apply_style_filter(base_frame, style)

        frames = []
        for f_idx in range(frames_per_slide):
            frame_rgb = _apply_dynamic_motion(base_frame, f_idx, frames_per_slide, slide_idx=s_idx)
            frame_bgr = cv2.cvtColor(frame_rgb, cv2.COLOR_RGB2BGR)
            frames.append(frame_bgr)
        slide_frame_buffers.append(frames)

    if not slide_frame_buffers:
        raise RuntimeError("[video_composer] Failed to prepare any video slides.")

    # 3. Assemble Full Video Frame Sequence with Dynamic Transitions (Crossfade, Push Wipe, Flash)
    final_frames = []

    for s_idx, current_frames in enumerate(slide_frame_buffers):
        if s_idx == 0:
            if len(slide_frame_buffers) > 1:
                final_frames.extend(current_frames[:-transition_frames])
            else:
                final_frames.extend(current_frames)
        else:
            prev_frames = slide_frame_buffers[s_idx - 1]
            prev_tail = prev_frames[-transition_frames:]
            curr_head = current_frames[:transition_frames]

            trans_mode = s_idx % 3

            if trans_mode == 1:
                # Horizontal Push Wipe Transition
                for i in range(transition_frames):
                    alpha = (i + 1) / transition_frames
                    shift_x = int(target_w * alpha)
                    canvas = np.zeros_like(prev_tail[i])
                    canvas[:, :target_w - shift_x] = prev_tail[i][:, shift_x:]
                    canvas[:, target_w - shift_x:] = curr_head[i][:, :shift_x]
                    final_frames.append(canvas)
            elif trans_mode == 2:
                # Dip to White Flash Transition
                white_frame = np.full_like(prev_tail[0], 255)
                for i in range(transition_frames):
                    alpha = (i + 1) / transition_frames
                    if alpha < 0.5:
                        w_alpha = alpha * 2.0
                        blended = cv2.addWeighted(prev_tail[i], 1.0 - w_alpha, white_frame, w_alpha, 0)
                    else:
                        w_alpha = (1.0 - alpha) * 2.0
                        blended = cv2.addWeighted(curr_head[i], 1.0 - w_alpha, white_frame, w_alpha, 0)
                    final_frames.append(blended)
            else:
                # Standard Dissolve Crossfade
                for i in range(transition_frames):
                    alpha = (i + 1) / transition_frames
                    blended = cv2.addWeighted(prev_tail[i], 1.0 - alpha, curr_head[i], alpha, 0)
                    final_frames.append(blended)

            if s_idx < len(slide_frame_buffers) - 1:
                final_frames.extend(current_frames[transition_frames:-transition_frames])
            else:
                final_frames.extend(current_frames[transition_frames:])

    # 4. Write Raw Video via OpenCV
    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    temp_raw_path = output_path.replace(".mp4", "_raw.mp4")

    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(temp_raw_path, fourcc, fps, (target_w, target_h))
    if not writer.isOpened():
        raise RuntimeError("[video_composer] Could not initialize the temporary video writer.")

    for frame in final_frames:
        writer.write(frame)
    writer.release()
    import time
    time.sleep(0.5)

    total_rendered_frames = len(final_frames)
    duration_sec = round(total_rendered_frames / fps, 2)

    # 5. FFmpeg Remux to H.264 for Universal Web Browser Player Compatibility
    try:
        ffmpeg_bin = "ffmpeg"
        try:
            import imageio_ffmpeg
            ffmpeg_bin = imageio_ffmpeg.get_ffmpeg_exe()
        except Exception:
            pass

        ffmpeg_cmd = [
            ffmpeg_bin,
            "-y",
            "-i", temp_raw_path,
            "-c:v", "libx264",
            "-pix_fmt", "yuv420p",
            "-preset", "fast",
            "-crf", "22",
            "-movflags", "+faststart",
            output_path,
        ]
        res = subprocess.run(ffmpeg_cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"FFmpeg exit code {res.returncode}: {res.stderr[-200:]}")

        if os.path.exists(temp_raw_path):
            os.remove(temp_raw_path)
    except Exception as err:
        print(f"[video_composer] Required H.264 encoding failed: {err}")
        if os.path.exists(temp_raw_path):
            os.remove(temp_raw_path)
        if os.path.exists(output_path):
            os.remove(output_path)
        raise RuntimeError("[video_composer] Could not produce a browser-playable H.264 MP4.") from err

    if not os.path.isfile(output_path) or os.path.getsize(output_path) <= 0:
        raise RuntimeError("[video_composer] H.264 encoder produced an empty output.")

    print(f"[video_composer] Video Journal successfully rendered: {output_path} ({duration_sec}s, {total_rendered_frames} frames)")

    return {
        "output_path": output_path,
        "total_frames": total_rendered_frames,
        "duration_seconds": duration_sec,
        "slide_count": len(slide_frame_buffers),
    }


# Standalone Test Runner
if __name__ == "__main__":
    sample_items = [
        {
            "title": "Goa Beach Memories",
            "snippet": "Sunset view at Anjuna beach with friends enjoying the waves.",
            "date": "Oct 14, 2025",
            "location": "Anjuna, Goa",
            "url": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800",
        },
        {
            "title": "Birthday Celebration",
            "snippet": "Cake cutting ceremony with best friends.",
            "date": "Dec 20, 2025",
            "location": "Mumbai, India",
            "url": "https://images.unsplash.com/photo-1513151233558-d860c5398176?w=800",
        },
    ]

    out_file = os.path.join(AI_DIR, "assets", "sample_journal.mp4")
    result = compile_video_journal(sample_items, out_file, slide_duration=3.0)
    print("Test video compilation result:", result)
