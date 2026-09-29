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


def compile_video_journal(
    image_items: list,
    output_path: str,
    fps: int = 24,
    target_duration: float = 30.0,
    transition_duration: float = 0.4,
    style: str = "nostalgic",
) -> dict:
    """
    Compiles list of image memory items into an HD 1080p MP4 Video Journal matching target_duration & style.

    Parameters
    ----------
    image_items         : List of dicts containing image URL/path, caption, date, location, title.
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

    # 1. Download Images in Parallel & Prepare Base Slides
    from concurrent.futures import ThreadPoolExecutor

    def _fetch_pil(item):
        url_or_path = item.get("url") or item.get("imageUrl") or item.get("image_path") or item.get("id")
        return _download_image(url_or_path)

    with ThreadPoolExecutor(max_workers=8) as executor:
        downloaded_imgs = list(executor.map(_fetch_pil, image_items))

    prepared_slides = []
    for idx, (item, pil_img) in enumerate(zip(image_items, downloaded_imgs)):
        if pil_img is None:
            pil_img = Image.new("RGB", (target_w, target_h), (20, 30, 45))

        base_frame = _create_padded_base_frame(pil_img, target_w, target_h)
        base_frame = _apply_style_filter(base_frame, style)

        caption = item.get("snippet") or item.get("caption") or ""
        if isinstance(caption, dict):
            caption = caption.get("caption", "")
        title = item.get("memoryTitle") or item.get("title") or f"Memory #{idx + 1}"
        date_str = item.get("date") or item.get("dateFormatted") or ""
        loc_str = item.get("location") or ""

        slide_card = _draw_lower_third_card(base_frame, title, caption, date_str, loc_str)
        prepared_slides.append(slide_card)

    if not prepared_slides:
        raise RuntimeError("[video_composer] Failed to prepare any video slides.")

    # 2. Render Motion Frames for Each Slide
    slide_frame_buffers = []
    for s_idx, slide_img in enumerate(prepared_slides):
        frames = []
        for f_idx in range(frames_per_slide):
            frame_rgb = _apply_dynamic_motion(slide_img, f_idx, frames_per_slide, slide_idx=s_idx)
            frame_bgr = cv2.cvtColor(frame_rgb, cv2.COLOR_RGB2BGR)
            frames.append(frame_bgr)
        slide_frame_buffers.append(frames)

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
        print(f"[video_composer] FFmpeg H.264 encoding warning ({err}). Falling back to raw MP4...")
        if os.path.exists(temp_raw_path):
            if os.path.exists(output_path):
                os.remove(output_path)
            os.rename(temp_raw_path, output_path)

    print(f"[video_composer] Video Journal successfully rendered: {output_path} ({duration_sec}s, {total_rendered_frames} frames)")

    return {
        "output_path": output_path,
        "total_frames": total_rendered_frames,
        "duration_seconds": duration_sec,
        "slide_count": len(prepared_slides),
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
