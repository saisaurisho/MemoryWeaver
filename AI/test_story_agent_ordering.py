"""
Story Agent Chronological Image Ordering & Narrative Alignment Test
-------------------------------------------------------------------
Demonstrates how to take retrieved images (which often arrive out of chronological order),
sort them chronologically using metadata/timestamps, generate a narrative story using a Story Agent,
and align each image to its corresponding narrative scene.

Usage:
    python AI/test_story_agent_ordering.py
"""

import json
from datetime import datetime
from typing import List, Dict, Any


# ==========================================
# 1. Sample Data: Retrieved Images (Unsorted)
# ==========================================
# When vector search / RAG retrieves images based on similarity, 
# they are ordered by similarity score, NOT chronologically.
SAMPLE_RETRIEVED_IMAGES = [
    {
        "id": "img_003",
        "url": "https://example.com/photos/sunset_beach.jpg",
        "caption": "Enjoying a beautiful golden sunset by the ocean shore.",
        "timestamp": "2026-06-15T19:30:00Z",
        "location": "Malibu Beach",
        "similarity_score": 0.92
    },
    {
        "id": "img_001",
        "url": "https://example.com/photos/morning_coffee.jpg",
        "caption": "Starting the morning drive with fresh espresso and road trip map.",
        "timestamp": "2026-06-15T08:15:00Z",
        "location": "Home Cafe",
        "similarity_score": 0.84
    },
    {
        "id": "img_004",
        "url": "https://example.com/photos/campfire_singing.jpg",
        "caption": "Sitting around the cozy campfire singing songs under the stars.",
        "timestamp": "2026-06-15T21:45:00Z",
        "location": "Campground",
        "similarity_score": 0.88
    },
    {
        "id": "img_002",
        "url": "https://example.com/photos/hiking_trail.jpg",
        "caption": "Trekking along the scenic mountain trail surrounded by green pines.",
        "timestamp": "2026-06-15T13:40:00Z",
        "location": "Pine Creek Trail",
        "similarity_score": 0.89
    }
]


# ==========================================
# 2. Chronological Ordering Function
# ==========================================
def sort_images_chronologically(images: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """
    Sorts retrieved images by timestamp in ascending order.
    Handles ISO 8601 string timestamps or fallback to datetime objects.
    """
    def get_sort_key(img):
        ts = img.get("timestamp") or img.get("created_at") or ""
        try:
            return datetime.fromisoformat(ts.replace("Z", "+00:00"))
        except Exception:
            return datetime.min

    return sorted(images, key=get_sort_key)


# ==========================================
# 3. Story Agent Narration Generator
# ==========================================
def generate_story_narrative(sorted_images: List[Dict[str, Any]], user_prompt: str) -> List[Dict[str, Any]]:
    """
    Simulates or calls a Story Agent LLM to produce a chronologically ordered 
    narrative story, binding each narrative beat/chapter to the corresponding image ID.
    
    In production, you would call your LLM (OpenAI, Gemini, Llama 3) with a prompt 
    requesting a JSON output.
    """
    # System / LLM Prompt Construction Example (for reference)
    llm_prompt = f"""
    You are a Story Agent. The user wants a story about: "{user_prompt}".
    Below is a list of chronologically ordered photos with captions and timestamps:
    {json.dumps(sorted_images, indent=2)}
    
    Generate a sequential, multi-part story narration where each paragraph weaves the image 
    caption into a smooth, natural story. Return JSON format with fields:
    scene_index, image_id, timestamp, location, narration.
    """
    
    # Mocking Story Agent output structure (which mirrors actual LLM JSON response):
    story_chapters = []
    for idx, img in enumerate(sorted_images, start=1):
        # Generate narrative text bound to each chronologically ordered image
        if "morning" in img["caption"].lower() or idx == 1:
            narration = f"Chapter {idx}: The Day Begins. {img['caption']} We packed up with excitement, ready for the adventure ahead at {img['location']}."
        elif "trekking" in img["caption"].lower() or "hiking" in img["caption"].lower():
            narration = f"Chapter {idx}: Midday Adventure. As the sun reached its peak, {img['caption'].lower()} The fresh mountain air invigorated every step."
        elif "sunset" in img["caption"].lower():
            narration = f"Chapter {idx}: Twilight Harmony. Later that evening, {img['caption'].lower()} The sky turned shades of orange and pink at {img['location']}."
        else:
            narration = f"Chapter {idx}: Nightfall Memories. To wrap up an unforgettable day, {img['caption'].lower()} Silence fell as night took over."
            
        story_chapters.append({
            "scene_index": idx,
            "image_id": img["id"],
            "url": img["url"],
            "timestamp": img["timestamp"],
            "location": img["location"],
            "caption": img["caption"],
            "narration": narration
        })
        
    return story_chapters


# ==========================================
# 4. Main Execution & Testing
# ==========================================
def run_test():
    user_prompt = "Tell me a story about our summer day trip and camping night."
    
    print("=" * 70)
    print(" 1. RETRIEVED IMAGES (Unsorted / By Vector Similarity)")
    print("=" * 70)
    for img in SAMPLE_RETRIEVED_IMAGES:
        print(f"[{img['id']}] Score: {img['similarity_score']:.2f} | Time: {img['timestamp']} | Location: {img['location']}")
        print(f"     Caption: {img['caption']}\n")
        
    # Step 1: Chronological Sorting
    sorted_images = sort_images_chronologically(SAMPLE_RETRIEVED_IMAGES)
    
    print("=" * 70)
    print(" 2. CHRONOLOGICALLY SORTED IMAGES")
    print("=" * 70)
    for img in sorted_images:
        print(f"[{img['id']}] Time: {img['timestamp']} | Location: {img['location']}")
        print(f"     Caption: {img['caption']}\n")
        
    # Step 2: Story Narration Generation
    story = generate_story_narrative(sorted_images, user_prompt)
    
    print("=" * 70)
    print(f" 3. GENERATED CHRONOLOGICAL STORY NARRATION (Prompt: '{user_prompt}')")
    print("=" * 70)
    for chapter in story:
        print(f"Scene #{chapter['scene_index']} (Image: {chapter['image_id']} @ {chapter['timestamp']})")
        print(f"URL: {chapter['url']}")
        print(f"Narration: {chapter['narration']}\n" + "-" * 50)
        
    print("\n[SUCCESS] Images successfully arranged chronologically and aligned with the Story Agent narration!")
if __name__ == "__main__":
    run_test()
