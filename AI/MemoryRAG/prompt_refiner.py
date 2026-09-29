import os
import re

try:
    import ollama
except ImportError:
    ollama = None


MODEL = os.environ.get("LOCAL_LLM_MODEL", "llama3:latest")


def _heuristic_refine(prompt: str) -> str:
    """
    Intelligent heuristic fallback when local or cloud LLM is unavailable.
    Strips command prefixes and enriches semantic retrieval intent.
    """
    clean = prompt.strip()
    # Strip common command prefixes
    prefixes = [
        r"^(please\s+)?(can\s+you\s+)?(create|make|generate|build|compose)\s+(a\s+)?(video\s+journal|video|highlight|slideshow|reel)\s+(from|of|for|about|with)\s+",
        r"^(show\s+me|find|get|bring\s+up|search\s+for)\s+(photos|pics|pictures|images|memories|moments)\s+(of|from|with|about)\s+",
        r"^(i\s+want\s+to\s+see|i\s+need|give\s+me)\s+",
    ]
    core_topic = clean
    for pat in prefixes:
        core_topic = re.sub(pat, "", core_topic, flags=re.IGNORECASE).strip()

    if not core_topic:
        core_topic = clean

    # Recognize key relationships / themes and enrich search query
    enhancements = []
    lower = core_topic.lower()
    if any(k in lower for k in ["sister", "sibling"]):
        enhancements.append("sister family moments")
    if any(k in lower for k in ["friend", "friends", "group", "team"]):
        enhancements.append("friends group photos together")
    if any(k in lower for k in ["birthday", "party", "celebration"]):
        enhancements.append("celebration party memories")
    if any(k in lower for k in ["trip", "vacation", "tour", "travel"]):
        enhancements.append("travel vacation outdoor photos")
    if any(k in lower for k in ["beach", "sea", "ocean"]):
        enhancements.append("beach coastal scenic views")

    if enhancements:
        return f"Photos and memories of {core_topic}, focusing on {', '.join(enhancements)}."
    return f"Photos and visual memories of {core_topic}."


def refine_prompt(user_prompt: str) -> str:
    if not user_prompt or not user_prompt.strip():
        return ""

    clean_prompt = user_prompt.strip()

    system_prompt = """
You are a query refinement assistant for a personal memory retrieval system.

The user will provide a request about their personal photos, videos, or memories.

Your task is to rewrite the request into ONE clear and descriptive search query
that can be used to retrieve relevant images from a memory database.

Rules:
1. Preserve every important detail explicitly mentioned by the user.
2. Include people, locations, events, activities, time, emotions, objects,
   and visual scenes when they are actually mentioned.
3. Do NOT invent dates, events, people, emotions, activities, or other details.
4. Do NOT use placeholders such as [insert date].
5. Do NOT add information that is not present in the user's request.
6. Do NOT explain your answer.
7. Return ONLY the refined search query as plain text.

Example:
User: "make a video of my Goa trip with my friends"
Output: "Photos from my Goa trip with my friends, focusing on memories involving Goa, friends, travel, and group moments."

User: "show me pictures of my birthday party where I was happy"
Output: "Photos from my birthday party showing happy moments."
"""

    # 1. Try Ollama if available
    if ollama is not None:
        try:
            from concurrent.futures import ThreadPoolExecutor

            def _call_ollama():
                # Discover model if needed
                target_model = MODEL
                try:
                    models_info = ollama.list()
                    available = [m.get("name") or m.get("model") for m in models_info.get("models", [])]
                    if available and target_model not in available:
                        target_model = available[0]
                except Exception:
                    pass

                return ollama.chat(
                    model=target_model,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": clean_prompt},
                    ],
                )

            with ThreadPoolExecutor(max_workers=1) as executor:
                future = executor.submit(_call_ollama)
                response = future.result(timeout=3.0)

            refined = response["message"]["content"].strip()
            if refined:
                return refined
        except Exception as e:
            print(f"[prompt_refiner] Ollama refinement bypassed ({e}). Falling back to heuristic refinement.")

    # 2. Try OpenAI if configured
    openai_key = os.environ.get("OPENAI_API_KEY")
    if openai_key:
        try:
            import urllib.request
            import json

            req_body = json.dumps({
                "model": os.environ.get("OPENAI_CHAT_MODEL", "gpt-4o-mini"),
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": clean_prompt}
                ],
                "temperature": 0.3,
                "max_tokens": 100
            }).encode("utf-8")

            req = urllib.request.Request(
                "https://api.openai.com/v1/chat/completions",
                data=req_body,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {openai_key}"
                }
            )
            with urllib.request.urlopen(req, timeout=3.0) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                refined = data["choices"][0]["message"]["content"].strip()
                if refined:
                    return refined
        except Exception as e:
            print(f"[prompt_refiner] OpenAI refinement note: {e}")

    # 3. Deterministic semantic heuristic refiner
    return _heuristic_refine(clean_prompt)



if __name__ == "__main__":

    user_prompt = input("Enter your memory request: ")

    refined = refine_prompt(user_prompt)

    print("\nOriginal Prompt:")
    print(user_prompt)

    print("\nRefined Prompt:")
    print(refined)