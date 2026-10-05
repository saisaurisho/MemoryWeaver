import re
from datetime import datetime
import numpy as np

def _normalize_vec(vec):
    """Safely normalizes a 1D vector to unit length."""
    if vec is None:
        return None
    arr = np.array(vec, dtype=np.float32)
    norm = np.linalg.norm(arr)
    if norm == 0:
        return None
    return arr / norm


def parse_timestamp_seconds(ts_val):
    """Attempts to parse string/numeric timestamps into Unix epoch seconds."""
    if not ts_val:
        return None
    if isinstance(ts_val, (int, float)):
        return float(ts_val)
    s = str(ts_val).strip()
    # Try ISO formats
    for fmt in ("%Y-%m-%dT%H:%M:%S.%fZ", "%Y-%m-%dT%H:%M:%SZ", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d"):
        try:
            return datetime.strptime(s, fmt).timestamp()
        except Exception:
            pass
    return None


def deduplicate_and_diversify_images(
    items: list,
    query_vector: list = None,
    target_count: int = None,
    similarity_threshold: float = 0.88,
    burst_window_seconds: float = 15.0,
    lambda_mmr: float = 0.65,
) -> list:
    """
    Intelligently deduplicates a pool of image candidates using a multi-stage approach:
    1. Exact URL / mediaId deduplication.
    2. Temporal burst suppression: Groups shots from the same album within burst_window_seconds.
    3. CLIP embedding near-duplicate clustering: Prunes shots with cosine similarity >= similarity_threshold.
    4. Maximal Marginal Relevance (MMR) & Fair Per-Album Diversity selection:
       Maximizes prompt relevance while penalizing visual redundancy against already selected images.
    """
    if not items:
        return []

    # ---------------------------------------------------------
    # Stage 1: Exact URL & Identifier Deduplication
    # ---------------------------------------------------------
    seen_identifiers = set()
    unique_candidates = []
    for it in items:
        uid = it.get("url") or it.get("path") or it.get("imageId") or it.get("id")
        if not uid or uid in seen_identifiers:
            continue
        seen_identifiers.add(uid)
        unique_candidates.append(dict(it))

    if len(unique_candidates) <= 1:
        return unique_candidates

    # Pre-normalize embeddings if present
    for it in unique_candidates:
        emb = it.get("embedding")
        if emb is not None:
            it["_norm_emb"] = _normalize_vec(emb)
        else:
            it["_norm_emb"] = None

    # ---------------------------------------------------------
    # Stage 2: Temporal Burst Suppression (per album)
    # ---------------------------------------------------------
    # If consecutive photos in the same album were taken within 15 seconds,
    # keep only the one with higher aestheticScore / prompt score.
    albums = {}
    for it in unique_candidates:
        alb = it.get("albumName") or it.get("title") or "default"
        albums.setdefault(alb, []).append(it)

    burst_filtered = []
    for alb, alb_items in albums.items():
        # Sort by timestamp if available
        def _get_ts(x):
            return parse_timestamp_seconds(x.get("timestamp") or x.get("date") or x.get("capturedAt")) or 0.0

        alb_items.sort(key=_get_ts)
        kept_in_album = []
        for it in alb_items:
            ts = _get_ts(it)
            if not kept_in_album or ts == 0.0:
                kept_in_album.append(it)
                continue

            last_kept = kept_in_album[-1]
            last_ts = _get_ts(last_kept)
            # If within burst window
            if last_ts > 0.0 and abs(ts - last_ts) <= burst_window_seconds:
                # Compare scores: aesthetic score or relevance score
                it_score = float(it.get("aestheticScore") or it.get("score") or it.get("graphScore") or 0.0)
                last_score = float(last_kept.get("aestheticScore") or last_kept.get("score") or last_kept.get("graphScore") or 0.0)
                if it_score > last_score:
                    # Replace last kept with better shot
                    kept_in_album[-1] = it
            else:
                kept_in_album.append(it)

        burst_filtered.extend(kept_in_album)

    # ---------------------------------------------------------
    # Stage 3: CLIP Embedding Near-Duplicate Pruning
    # ---------------------------------------------------------
    # Prune any candidate pair with cosine similarity >= similarity_threshold (e.g. 0.88)
    pruned_candidates = []
    for cand in burst_filtered:
        cand_emb = cand.get("_norm_emb")
        if cand_emb is None:
            pruned_candidates.append(cand)
            continue

        is_near_dup = False
        for existing in pruned_candidates:
            ex_emb = existing.get("_norm_emb")
            if ex_emb is not None:
                sim = float(np.dot(cand_emb, ex_emb))
                if sim >= similarity_threshold:
                    # Near-duplicate shot detected!
                    # Keep existing unless cand has a substantially higher aesthetic or relevance score
                    c_score = float(cand.get("aestheticScore") or cand.get("score") or cand.get("graphScore") or 0.0)
                    e_score = float(existing.get("aestheticScore") or existing.get("score") or existing.get("graphScore") or 0.0)
                    if c_score > e_score:
                        existing.update(cand)
                    is_near_dup = True
                    break

        if not is_near_dup:
            pruned_candidates.append(cand)

    # If no target count or candidates <= target_count, return balanced pool
    if target_count is None or len(pruned_candidates) <= target_count:
        for it in pruned_candidates:
            it.pop("_norm_emb", None)
        return pruned_candidates

    # ---------------------------------------------------------
    # Stage 4: Maximal Marginal Relevance (MMR) & Fair Selection
    # ---------------------------------------------------------
    # Group pruned candidates by album so all mentioned albums get representation
    by_album = {}
    for it in pruned_candidates:
        alb = it.get("albumName") or it.get("title") or "default"
        by_album.setdefault(alb, []).append(it)

    num_albums = len(by_album)
    per_album_quota = max(1, target_count // num_albums)

    selected = []
    selected_embs = []

    q_vec = _normalize_vec(query_vector) if query_vector is not None else None

    # Iterative round-robin selection with MMR within albums
    while len(selected) < target_count and any(by_album.values()):
        for alb, alb_list in list(by_album.items()):
            if not alb_list or len(selected) >= target_count:
                continue

            # Pick best item from this album using MMR against already selected pool
            best_idx = -1
            best_mmr_score = float("-inf")

            for idx, candidate in enumerate(alb_list):
                cand_score = float(candidate.get("score") or candidate.get("graphScore") or 1.0)
                cand_emb = candidate.get("_norm_emb")

                # Relevance component (either dot product with query_vec or existing score)
                if q_vec is not None and cand_emb is not None:
                    sim_to_query = float(np.dot(q_vec, cand_emb))
                else:
                    sim_to_query = cand_score

                # Redundancy component: max similarity to already selected images
                max_sim_to_selected = 0.0
                if selected_embs and cand_emb is not None:
                    max_sim_to_selected = max(float(np.dot(cand_emb, s_emb)) for s_emb in selected_embs)

                mmr = (lambda_mmr * sim_to_query) - ((1.0 - lambda_mmr) * max_sim_to_selected)
                if mmr > best_mmr_score:
                    best_mmr_score = mmr
                    best_idx = idx

            if best_idx >= 0:
                picked = alb_list.pop(best_idx)
                selected.append(picked)
                if picked.get("_norm_emb") is not None:
                    selected_embs.append(picked["_norm_emb"])

    for it in selected:
        it.pop("_norm_emb", None)

    return selected
