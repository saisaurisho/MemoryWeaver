import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
_AI_DIR = os.path.dirname(_HERE)
for _p in [_HERE, _AI_DIR]:
    if os.path.isdir(_p) and _p not in sys.path:
        sys.path.insert(0, _p)

from MemoryRAG.agent import memory_rag_agent
from generator.video_composer import compile_video_journal


def test_user_prompt_video_journal(user_prompt, user_id="test_user", mem_space_id="test_space"):
    print("\n" + "=" * 60)
    print(f"TESTING VIDEO JOURNAL CREATION FOR USER PROMPT: '{user_prompt}'")
    print("=" * 60)

    # Step 1: Prompt Enhancement & RAG Retrieval
    print("\n[Step 1] Running Prompt Enhancement & RAG Retrieval...")
    rag_result = memory_rag_agent(
        user_prompt=user_prompt,
        user_id=str(user_id),
        mem_space_id=str(mem_space_id),
        top_k=5,
    )

    refined_prompt = rag_result.get("refined_prompt") or user_prompt
    image_results = rag_result.get("image_results", [])
    doc_results = rag_result.get("document_results", [])

    print(f"  * Original Prompt : {user_prompt}")
    print(f"  * Refined Prompt  : {refined_prompt}")
    print(f"  * Retrived Images : {len(image_results)}")
    print(f"  * Retrived Docs   : {len(doc_results)}")

    # Step 2: Prepare Render Items
    render_items = image_results
    if not render_items:
        print("  [INFO] No vector images found in DB for this user/space. Using high-quality sample image for demo video.")
        render_items = [
            {
                "title": user_prompt[:35],
                "snippet": f"Enhanced prompt: {refined_prompt}",
                "date": "MemoryWeaver Journal",
                "location": "Goa Beach",
                "url": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800",
            },
            {
                "title": "Group Moments",
                "snippet": "Memories captured during travel with friends.",
                "date": "MemoryWeaver Journal",
                "location": "Resort",
                "url": "https://images.unsplash.com/photo-1513151233558-d860c5398176?w=800",
            },
        ]

    # Step 3: Video Rendering
    print("\n[Step 2] Rendering 1080p Video Journal (Ken Burns motion + glassmorphic overlays)...")
    out_dir = os.path.join(_AI_DIR, "assets", "video_journals")
    os.makedirs(out_dir, exist_ok=True)
    out_file = os.path.join(out_dir, "user_prompt_test_journal.mp4")

    video_meta = compile_video_journal(
        image_items=render_items,
        output_path=out_file,
        slide_duration=3.5,
    )

    print("\n" + "=" * 60)
    print("SUCCESS: VIDEO JOURNAL CREATED SUCCESSFULLY!")
    print("=" * 60)
    print(f"  - Video Path       : {video_meta['output_path']}")
    print(f"  - Duration         : {video_meta['duration_seconds']} seconds")
    print(f"  - Total Frames     : {video_meta['total_frames']}")
    print(f"  - Slides Compiled  : {video_meta['slide_count']}")
    print("=" * 60 + "\n")

    return video_meta


if __name__ == "__main__":
    prompt = sys.argv[1] if len(sys.argv) > 1 else "make a video of my Goa trip with my friends"
    test_user_prompt_video_journal(prompt)

