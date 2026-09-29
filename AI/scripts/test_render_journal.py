import numpy as np
if not hasattr(np, "long"):
    np.long = int
if not hasattr(np, "ulong"):
    np.ulong = int

import os
import sys

_AI_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _AI_DIR not in sys.path:
    sys.path.insert(0, _AI_DIR)

from tasks.video_journal_tasks import _fetch_album_media_items
from generator.video_composer import compile_video_journal

album_id = "6aa8f702672dde0b404c35ae"
print(f"Fetching album items for '{album_id}'...")
items = _fetch_album_media_items(album_id)
print(f"Fetched {len(items)} items from album.")

if items:
    out_file = os.path.join(_AI_DIR, "assets", "video_journals", "user_prompt_test_journal.mp4")
    print(f"Compiling video journal to {out_file}...")
    res = compile_video_journal(image_items=items[:5], output_path=out_file, slide_duration=3.0)
    print("Video journal compilation success!", res)
else:
    print("No items found to compile.")
