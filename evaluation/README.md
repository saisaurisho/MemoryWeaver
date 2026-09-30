# MemoryWeaver Retrieval Benchmark Dataset & Ground Truth

## Overview
This benchmark evaluates multimodal person-aware and relationship-aware video journal and memory retrieval in MemoryWeaver.

## Dataset Structure
* **Domain:** Personal photo & video albums with facial recognition, relationship tags, and knowledge graph representations.
* **Annotated Entities:** 8 unique identified people across family, friends, and self (Tulasi [Sister], Surya [Brother], Karthik [Relative], Srujana [Friend], Varshini [Friend], Raju [Friend], Tejashwini [Friend], Me [Self]).
* **Memories & Media:** 1 multi-event Memory album (`rama`), comprising 31 indexed media items.
* **Ground Truth Co-presence:** 11 photos verified to contain both `Me` and `Tulasi` simultaneously in the unit visual scene.

## Relevance Grading Scheme
* **Grade 3 (Directly Relevant):** Target entity or target pair is explicitly co-present in the exact media item or memory.
* **Grade 2 (Relevant):** Target entity is present in the memory/event, or related shared contextual event.
* **Grade 1 (Contextual / Weak):** Same user space, but does not feature the queried target entity.
* **Grade 0 (Irrelevant / Negative):** Unrelated content or unknown person queries (e.g., Sarah, XYZ) where zero target records exist.

## Benchmark Execution
Evaluation queries cover:
1. `PERSON`: Single named entity or relationship term (e.g., "Show me photos of Tulasi", "Show me photos of my sister").
2. `RELATIONSHIP`: Dyadic co-presence queries (e.g., "Show me photos of me and my sister").
3. `MULTI_PERSON`: Multiple distinct third-party targets (e.g., "Show me photos of Tulasi and Surya").
4. `EVENT`: Event-driven memory queries without person scoping.
5. `PLACE`: Location queries (e.g., "Show me photos from Hyderabad").
6. `TEMPORAL`: Date/year-scoped queries (e.g., "Show me photos from 2025").
7. `NEGATIVE`: Non-existent or unknown person names to evaluate hallucination prevention.
