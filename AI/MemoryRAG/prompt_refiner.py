import ollama


MODEL = "llama3:latest"


def refine_prompt(user_prompt):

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

User:
"make a video of my Goa trip with my friends"

Output:
"Photos from my Goa trip with my friends, focusing on memories involving
Goa, friends, travel, and group moments."

User:
"show me pictures of my birthday party where I was happy"

Output:
"Photos from my birthday party showing happy moments."

Now refine the user's request.
"""

    response = ollama.chat(
        model=MODEL,
        messages=[
            {
                "role": "system",
                "content": system_prompt
            },
            {
                "role": "user",
                "content": user_prompt
            }
        ]
    )

    refined_prompt = response["message"]["content"].strip()

    return refined_prompt


if __name__ == "__main__":

    user_prompt = input("Enter your memory request: ")

    refined = refine_prompt(user_prompt)

    print("\nOriginal Prompt:")
    print(user_prompt)

    print("\nRefined Prompt:")
    print(refined)