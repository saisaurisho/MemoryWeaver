import json
import ollama


def narration_agent(user_prompt, selected_memories):
    """
    Narration & Timeline Agent

    Creates one continuous story/narration and a video timeline
    from the selected memories.

    Output:
        {
            "title": "...",
            "narration": "...",
            "scenes": [
                {
                    "image_id": "...",
                    "arrival_time": 0,
                    "duration": 5
                }
            ]
        }
    """

    memory_context = []

    for idx, memory in enumerate(selected_memories):
        img_id = (
            memory.get("imageId")
            or memory.get("image_id")
            or memory.get("id")
            or memory.get("mediaId")
            or f"img_{idx + 1}"
        )
        memory_context.append({
            "image_id": str(img_id),
            "timestamp": memory.get("timestamp") or memory.get("date") or memory.get("dateFormatted") or "",
            "caption": memory.get("caption") or memory.get("snippet") or "",
            "objects": memory.get("objects") or [],
            "faces": memory.get("faces") or [],
            "emotions": memory.get("emotions") or [],
            "ocr": memory.get("ocr") or "",
            "aesthetic": memory.get("aesthetic") or memory.get("score")
        })

    prompt = f"""
You are the Narration and Timeline Agent for a personal memory
video-generation system.

USER REQUEST:
{user_prompt}

SELECTED MEMORIES:
{json.dumps(memory_context, indent=2, default=str)}

Your task is to create ONE continuous story for the selected memories
and create a timeline showing when each selected image should appear
in the generated video.

IMPORTANT RULES:

1. Create ONE continuous narration/story.
   Do NOT create separate narration for every image.

2. Use the USER REQUEST to understand what kind of story the user wants.

3. Use the memory metadata to construct a meaningful story.

4. Use timestamps and temporal information when available to determine
   the logical order of memories.

5. The timestamp of a memory represents when the real-world memory
   happened. It is NOT the video's arrival_time.

6. arrival_time represents when that image should appear in the
   generated video.

7. duration represents how long that image should remain visible.

8. The first scene must have arrival_time = 0.

9. Every next scene's arrival_time must equal the previous scene's
   arrival_time + previous scene's duration.

10. Do not create gaps or overlapping arrival times.

11. Choose reasonable durations based on the importance of the
    memory and the flow of the narration.

12. Keep each image visible long enough for the story to flow naturally.

13. Every image_id in the output MUST come from the selected memories.

14. Do NOT invent people, locations, activities, dates, events,
    relationships, or other facts that are not supported by the
    provided memory metadata or user request.

15. If a trip starts and ends with different memories of the same
    type of location, such as an airport, preserve both if their
    timestamps/events indicate that they represent the beginning
    and ending of the trip.

16. The story should have a natural beginning, middle, and ending.

17. The narration should describe the overall journey/story rather
    than describing each image separately.

18. Return ONLY valid JSON.
   Do not include markdown.
   Do not include explanations outside the JSON.

OUTPUT FORMAT:

{{
    "title": "Short title for the story",
    "narration": "One continuous narration for the complete video",
    "scenes": [
        {{
            "image_id": "image_id",
            "arrival_time": 0,
            "duration": 5
        }},
        {{
            "image_id": "image_id",
            "arrival_time": 5,
            "duration": 5
        }}
    ]
}}
"""

    response = ollama.chat(
        model="llama3:latest",
        messages=[
            {
                "role": "system",
                "content": (
                    "You are a grounded personal-memory "
                    "storytelling and video timeline agent. "
                    "Never invent unsupported memory details."
                )
            },
            {
                "role": "user",
                "content": prompt
            }
        ]
    )

    content = response["message"]["content"]

    # Remove accidental markdown code fences if Llama adds them
    content = content.strip()

    if content.startswith("```json"):
        content = content[7:]

    if content.startswith("```"):
        content = content[3:]

    if content.endswith("```"):
        content = content[:-3]

    content = content.strip()

    return json.loads(content)


if __name__ == "__main__":

    print("Narration & Timeline Agent")
    print("--------------------------")

    user_prompt = input("\nEnter your memory request: ")

    # Temporary test memories
    # Later these will come directly from Memory Selection Agent.
    selected_memories = [
        {
            "imageId": "IMG001",
            "timestamp": "2026-01-15T08:30:00",
            "caption": "Friends at an airport with luggage",
            "objects": ["person", "luggage"],
            "faces": ["person_1", "person_2"],
            "emotions": ["happy"],
            "ocr": "",
            "aesthetic": 7.5
        },
        {
            "imageId": "IMG005",
            "timestamp": "2026-01-15T13:00:00",
            "caption": "Friends standing together near a beach",
            "objects": ["person", "beach"],
            "faces": ["person_1", "person_2"],
            "emotions": ["happy"],
            "ocr": "",
            "aesthetic": 8.2
        },
        {
            "imageId": "IMG008",
            "timestamp": "2026-01-15T16:00:00",
            "caption": "Friends exploring a historical location",
            "objects": ["person", "building"],
            "faces": ["person_1", "person_2"],
            "emotions": ["happy"],
            "ocr": "",
            "aesthetic": 7.9
        },
        {
            "imageId": "IMG012",
            "timestamp": "2026-01-15T18:30:00",
            "caption": "Friends watching the sunset",
            "objects": ["person", "sunset"],
            "faces": ["person_1", "person_2"],
            "emotions": ["happy"],
            "ocr": "",
            "aesthetic": 8.8
        },
        {
            "imageId": "IMG025",
            "timestamp": "2026-01-16T18:00:00",
            "caption": "Friends at an airport",
            "objects": ["person", "luggage"],
            "faces": ["person_1", "person_2"],
            "emotions": ["happy"],
            "ocr": "",
            "aesthetic": 7.3
        }
    ]

    result = narration_agent(
        user_prompt,
        selected_memories
    )

    print("\n\nGenerated Story:")
    print(json.dumps(result, indent=4))