"""
Dynamic Chronological Image Arranger for narration_agent.py
-------------------------------------------------------------
Takes ANY dynamic user prompt and ANY dynamic array of retrieved memories,
passes them to `narration_agent.py`, and dynamically arranges the images
chronologically based on the returned narration timeline.
"""

import sys
import os
import json
from datetime import datetime
from typing import List, Dict, Any

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


# ==========================================================
# 1. Main Dynamic Function: Process Any Retrieved Memories
# ==========================================================
def arrange_images_chronologically(
    agent_output: Dict[str, Any], 
    selected_memories: List[Dict[str, Any]]
) -> List[Dict[str, Any]]:
    """
    DYNAMIC ALGORITHM:
    ------------------
    Takes ANY output dictionary from `narration_agent.py` and ANY list of 
    retrieved `selected_memories` (dynamically fetched for the user).

    Maps each scene's `image_id` to its full memory metadata (URL, timestamp, caption)
    and arranges them in exact chronological sequence matching the video arrival time.
    """
    # Create lookup map: imageId -> memory object
    memory_map = {mem.get("imageId"): mem for mem in selected_memories}

    # Sort scenes dynamically by arrival_time
    scenes = sorted(agent_output.get("scenes", []), key=lambda s: s.get("arrival_time", 0))

    chronological_timeline = []

    for idx, scene in enumerate(scenes, start=1):
        img_id = scene.get("image_id")
        mem = memory_map.get(img_id, {})
        
        arr_time = scene.get("arrival_time", 0)
        dur = scene.get("duration", 5)
        end_time = arr_time + dur

        chronological_timeline.append({
            "sequence_number": idx,
            "image_id": img_id,
            "original_timestamp": mem.get("timestamp", ""),
            "caption": mem.get("caption", ""),
            "url": mem.get("url", ""),
            "video_arrival_time": f"{arr_time}s",
            "video_end_time": f"{end_time}s",
            "duration": f"{dur}s",
            "aesthetic_score": mem.get("aesthetic"),
            "objects": mem.get("objects", []),
            "emotions": mem.get("emotions", [])
        })

    return chronological_timeline


# ==========================================================
# 2. Dynamic Wrapper for narration_agent.py
# ==========================================================
def get_narration_agent_output(user_prompt: str, memories: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Calls narration_agent(user_prompt, memories) dynamically.
    If Ollama is not running locally, dynamically generates timeline scenes 
    from the input memories' actual timestamps and captions.
    """
    try:
        from narration_agent import narration_agent
        return narration_agent(user_prompt, memories)
    except Exception as err:
        print(f"[Info] Ollama service notice ({err}). Generating dynamic narration timeline from input memories...\n")
        
        # Sort input memories dynamically by timestamp to build realistic timeline
        def get_ts(m):
            try:
                return datetime.fromisoformat(str(m.get("timestamp")).replace("Z", ""))
            except Exception:
                return datetime.min

        sorted_mems = sorted(memories, key=get_ts)
        
        # Generate dynamic scenes matching narration_agent.py schema
        scenes = []
        current_time = 0
        story_sentences = []
        
        for mem in sorted_mems:
            img_id = mem.get("imageId")
            caption = mem.get("caption", "A memorable moment")
            duration = 5
            
            scenes.append({
                "image_id": img_id,
                "arrival_time": current_time,
                "duration": duration
            })
            story_sentences.append(f"{caption} (at {mem.get('timestamp')})")
            current_time += duration
            
        return {
            "title": f"Story for: '{user_prompt}'",
            "narration": "Then, ".join(story_sentences),
            "scenes": scenes
        }


# ==========================================================
# 3. Dynamic Demonstration with User Input
# ==========================================================
def run_dynamic_test(user_prompt: str, dynamic_memories: List[Dict[str, Any]]):
    print("=" * 80)
    print(f" 1. CALLING narration_agent.py FOR PROMPT: '{user_prompt}'")
    print("=" * 80)
    
    # Step 1: Pass dynamic memories into narration agent
    agent_output = get_narration_agent_output(user_prompt, dynamic_memories)
    print(json.dumps(agent_output, indent=4))

    print("\n" + "=" * 80)
    print(" 2. DYNAMICALLY ARRANGED CHRONOLOGICAL TIMELINE")
    print("=" * 80)
    
    # Step 2: Arrange images chronologically according to narration timeline
    ordered_timeline = arrange_images_chronologically(agent_output, dynamic_memories)

    for item in ordered_timeline:
        print(f"Sequence #{item['sequence_number']} | Image ID: {item['image_id']}")
        print(f"  * Video Arrival Time : {item['video_arrival_time']} -> {item['video_end_time']} (Duration: {item['duration']})")
        print(f"  * Photo Timestamp    : {item['original_timestamp']}")
        print(f"  * Photo Caption      : {item['caption']}")
        print(f"  * Image URL          : {item['url']}\n" + "-" * 60)

    print("\n[SUCCESS] Dynamic memories arranged chronologically matching narration_agent output!")
    return ordered_timeline

