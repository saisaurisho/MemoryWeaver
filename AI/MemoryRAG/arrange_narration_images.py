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


def _normalize_memory(mem: Dict[str, Any], idx: int = 0) -> Dict[str, Any]:
    norm = dict(mem)
    img_id = (
        mem.get("imageId")
        or mem.get("image_id")
        or mem.get("id")
        or mem.get("mediaId")
    )
    if not img_id and mem.get("url"):
        base = os.path.basename(str(mem["url"])).split("?")[0].split(".")[0]
        img_id = base if base else f"img_{idx + 1}"
    elif not img_id:
        img_id = f"img_{idx + 1}"

    norm["imageId"] = str(img_id)
    norm["image_id"] = str(img_id)
    norm["caption"] = mem.get("caption") or mem.get("snippet") or mem.get("title") or "A memorable moment"
    norm["timestamp"] = mem.get("timestamp") or mem.get("date") or mem.get("dateFormatted") or mem.get("created_at") or ""
    norm["url"] = mem.get("url") or mem.get("path") or ""
    return norm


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
    if not selected_memories:
        return []

    # Normalize input memories and build comprehensive lookup map
    normalized_memories = [_normalize_memory(m, i) for i, m in enumerate(selected_memories)]
    memory_map = {}
    for idx, mem in enumerate(normalized_memories):
        keys_to_index = [
            mem.get("imageId"),
            mem.get("image_id"),
            selected_memories[idx].get("id"),
            selected_memories[idx].get("mediaId"),
            mem.get("url"),
            selected_memories[idx].get("path"),
            str(idx + 1),
            f"img_{idx + 1}",
        ]
        for k in keys_to_index:
            if k:
                memory_map[str(k)] = mem

    # Sort scenes dynamically by arrival_time
    scenes = sorted(agent_output.get("scenes", []), key=lambda s: s.get("arrival_time", 0))

    chronological_timeline = []

    if scenes:
        seen_used_ids = set()
        for idx, scene in enumerate(scenes, start=1):
            img_id = str(scene.get("image_id") or "")
            mem = memory_map.get(img_id)
            if not mem and idx - 1 < len(normalized_memories):
                # Fallback to positional index if LLM returned an altered ID
                mem = normalized_memories[idx - 1]
            if not mem:
                mem = {}

            arr_time = scene.get("arrival_time", (idx - 1) * 5)
            dur = scene.get("duration", 5)
            end_time = arr_time + dur

            item = dict(mem)  # Preserve all original properties (location, title, etc.)
            item.update({
                "sequence_number": idx,
                "image_id": img_id or mem.get("image_id", f"img_{idx}"),
                "original_timestamp": mem.get("timestamp", ""),
                "caption": mem.get("caption", ""),
                "url": mem.get("url", ""),
                "video_arrival_time": f"{arr_time}s",
                "video_end_time": f"{end_time}s",
                "duration": f"{dur}s",
                "duration_seconds": dur,
                "aesthetic_score": mem.get("aesthetic"),
                "objects": mem.get("objects", []),
                "emotions": mem.get("emotions", [])
            })
            chronological_timeline.append(item)
    else:
        # Fallback if scenes was empty: sort directly by timestamp
        def _get_ts(m):
            ts = m.get("timestamp") or ""
            try:
                return datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
            except Exception:
                return datetime.min

        sorted_mems = sorted(normalized_memories, key=_get_ts)
        curr_time = 0
        for idx, mem in enumerate(sorted_mems, start=1):
            dur = 5
            item = dict(mem)
            item.update({
                "sequence_number": idx,
                "image_id": mem.get("image_id"),
                "original_timestamp": mem.get("timestamp", ""),
                "caption": mem.get("caption", ""),
                "url": mem.get("url", ""),
                "video_arrival_time": f"{curr_time}s",
                "video_end_time": f"{curr_time + dur}s",
                "duration": f"{dur}s",
                "duration_seconds": dur,
                "aesthetic_score": mem.get("aesthetic"),
                "objects": mem.get("objects", []),
                "emotions": mem.get("emotions", [])
            })
            chronological_timeline.append(item)
            curr_time += dur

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
    normalized = [_normalize_memory(m, i) for i, m in enumerate(memories)]
    try:
        try:
            from narration_agent import narration_agent
        except ImportError:
            from AI.MemoryRAG.narration_agent import narration_agent
        return narration_agent(user_prompt, normalized)
    except Exception as err:
        print(f"[Info] Ollama service notice ({err}). Generating dynamic narration timeline from input memories...\n")
        
        # Sort input memories dynamically by timestamp to build realistic timeline
        def get_ts(m):
            ts = m.get("timestamp") or ""
            try:
                return datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
            except Exception:
                return datetime.min

        sorted_mems = sorted(normalized, key=get_ts)
        
        # Generate dynamic scenes matching narration_agent.py schema
        scenes = []
        current_time = 0
        story_sentences = []
        
        for idx, mem in enumerate(sorted_mems, start=1):
            img_id = mem.get("image_id", f"img_{idx}")
            caption = mem.get("caption", "A memorable moment")
            loc = mem.get("location")
            loc_str = f" at {loc}" if loc else ""
            ts = mem.get("timestamp")
            time_str = f" ({ts[:10]})" if ts else ""
            duration = 5
            
            scenes.append({
                "image_id": img_id,
                "arrival_time": current_time,
                "duration": duration
            })
            
            if idx == 1:
                story_sentences.append(f"Our journey begins with {caption}{loc_str}{time_str}.")
            elif idx == len(sorted_mems):
                story_sentences.append(f"Finally, we reflect back on {caption}{loc_str}{time_str}.")
            else:
                story_sentences.append(f"Next, {caption}{loc_str}.")
            current_time += duration
            
        return {
            "title": f"Story for: '{user_prompt}'",
            "narration": " ".join(story_sentences),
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

