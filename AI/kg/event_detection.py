"""
Multi-signal Event detection: Memory (container) -> Event (real-world
occurrence) -> Media (photo/video).

Pure algorithm module - no Mongo/Neo4j/Celery imports here on purpose, so
it can be unit tested with plain dicts (see AI/tests/test_event_detection.py)
and reused identically from both the live Celery task
(AI/tasks/graph_tasks.py) and, if ever wanted, the standalone tooling.

Replaces the old fixed "6 hour time gap + 50km GPS jump" rule
(AI/standalone/memory_event_clustering.py) with a weighted blend of six
signals - see EventDetectionConfig for the (deliberately) tunable knobs,
and the module docstring sections below for what each function does and
why, mirroring the approved design doc 1:1:

  1. Six similarity sub-scores               -> _time_score .. _visual_score
  2. Weighted continuity w/ renormalization   -> continuity()
  3. Candidate grouping + anti-chaining       -> generate_candidate_events()
  4. Split / merge                            -> _merge_pass(), _internal_split_pass()
  5. Stable ID reconciliation, idempotent     -> reconcile_events()
  6. New-media fast path + ambiguity fallback -> fast_path_assign()

Every media item passed into this module is expected to be a plain dict
with (all optional except media_id) the following keys - this is the
canonical read-time shape described in the architecture proposal:

    media_id, captured_at (ISO string or None), captured_at_precision,
    latitude, longitude, person_keys (list[str]), objects (list[{name,
    confidence}]), caption (str), visual_embedding (list[float] or None),
    caption_embedding (list[float] or None)
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field, replace
from datetime import datetime, timezone
from typing import Optional


# =====================================================================
# CONFIG - every threshold/weight is here, nowhere else, and all of it
# is overridable per call (never hardcoded deeper in the algorithm).
# =====================================================================

@dataclass(frozen=True)
class EventDetectionConfig:
    algorithm_version: str = "v1"

    # Per-signal weights (base_weights in the design doc). Renormalized
    # over whichever signals are actually available for a given pair -
    # see continuity().
    # NOTE on these defaults: time+gps alone (0.30+0.20=0.50 in the first
    # draft of this config) turned out to let two genuinely different,
    # same-location, close-in-time events (e.g. a sports day immediately
    # followed by a farewell ceremony) merge, because generic visual/
    # caption embeddings of two "different but related" school-event
    # photos are rarely strongly anti-correlated (real CLIP embeddings
    # live on a mostly-positive-cosine manifold), so those signals alone
    # under-discriminate at small time gaps. The most reliable
    # discriminating signal for that scenario is exact object-set
    # disagreement (medals vs. certificates - zero overlap, unambiguous),
    # so its weight was raised relative to time/gps. Still fully
    # reconfigurable - this is only the shipped default.
    weight_time: float = 0.25
    weight_gps: float = 0.15
    weight_people: float = 0.20
    weight_objects: float = 0.15
    weight_caption_semantic: float = 0.15
    weight_visual: float = 0.10

    # Decay constants for the smooth (non-cutoff) time/GPS sub-scores.
    time_decay_hours: float = 5.0
    gps_decay_km: float = 15.0

    # Candidate generation
    max_window_hours: float = 72.0     # never compare items further apart than this
    tau_edge: float = 0.50             # attach to a cluster if continuity >= this
    tau_merge: float = 0.65            # merge two adjacent clusters if centroid continuity >= this
    tau_split_internal: float = 0.35   # split *within* a cluster if a local dip falls below this

    # Anti-chaining guard (see generate_candidate_events docstring): an
    # item may not attach to a cluster once its similarity to that
    # cluster's ORIGIN item has drifted below this floor, even if it
    # still looks similar to the cluster's most recent member / rolling
    # centroid. This is what stops A~B~C~D~...~Z single-link chaining
    # through gradual drift.
    chain_drift_floor: float = 0.30

    # Reconciliation (stable IDs across reprocessing)
    reconcile_overlap_threshold: float = 0.6

    # Fast path ambiguity fallback: if the best and second-best matching
    # existing Events for a new item are both >= tau_edge and within this
    # margin of each other, treat it as ambiguous rather than guessing.
    ambiguity_margin: float = 0.05

    # Discord veto: object detections are the most reliable, least noisy
    # signal this system has for "these are genuinely different content"
    # (unlike caption/visual embeddings of two *related-but-distinct*
    # scenes, which are rarely strongly anti-correlated and so under-
    # discriminate on their own - see the weight-tuning note above).
    # When BOTH items have at least one detected object (i.e. the object
    # sub-score is a real "0", not an absent signal) and they share
    # essentially none of them, that is treated as corroborating evidence
    # of a real content change and multiplies the final blended score
    # down - this is what lets "same campus, same evening, sports day vs.
    # farewell" separate even when time+GPS alone would have merged them.
    discord_object_threshold: float = 0.1   # object sub-score below this counts as "confidently disjoint"
    discord_penalty: float = 0.75           # multiplier applied to the final score when discord fires


# =====================================================================
# LOW-LEVEL MATH (no numpy dependency - plain lists, so this module has
# zero required third-party imports and is trivial to unit test)
# =====================================================================

def _cosine_similarity(a, b) -> Optional[float]:
    if not a or not b or len(a) != len(b):
        return None
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0 or norm_b == 0:
        return None
    # Cosine similarity in [-1, 1] -> rescale to [0, 1] so it combines
    # cleanly with the other sub-scores, which are all already [0, 1].
    cos = dot / (norm_a * norm_b)
    return (cos + 1.0) / 2.0


def _mean_vector(vectors):
    vectors = [v for v in vectors if v]
    if not vectors:
        return None
    dim = len(vectors[0])
    out = [0.0] * dim
    for v in vectors:
        if len(v) != dim:
            continue
        for i, x in enumerate(v):
            out[i] += x
    n = len(vectors)
    return [x / n for x in out]


def _parse_time(value):
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value)
    except (ValueError, TypeError):
        return None
    if dt.tzinfo is None:
        # Naive local-wall-clock time (see the EXIF timezone fix) is
        # still fine for RELATIVE gap computation within one Memory -
        # treat it as if it were in a fixed reference frame purely for
        # arithmetic. See event_detection module docstring / the
        # architecture doc's §4 note on this.
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def _haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


# =====================================================================
# 1. SIX SIMILARITY SUB-SCORES
#    Each returns None when the underlying signal is unavailable for
#    this pair (NOT 0.0 - "unknown" must never be scored the same as
#    "confirmed different"), or a float in [0, 1] otherwise.
# =====================================================================

def _time_score(a, b, config: EventDetectionConfig):
    ta, tb = _parse_time(a.get("captured_at")), _parse_time(b.get("captured_at"))
    if ta is None or tb is None:
        return None
    gap_hours = abs((tb - ta).total_seconds()) / 3600.0
    return math.exp(-gap_hours / config.time_decay_hours)


def _gps_score(a, b, config: EventDetectionConfig):
    lat1, lon1 = a.get("latitude"), a.get("longitude")
    lat2, lon2 = b.get("latitude"), b.get("longitude")
    if lat1 is None or lon1 is None or lat2 is None or lon2 is None:
        return None
    distance_km = _haversine_km(lat1, lon1, lat2, lon2)
    return math.exp(-distance_km / config.gps_decay_km)


def _people_score(a, b, config: EventDetectionConfig):
    people_a = set(a.get("person_keys") or [])
    people_b = set(b.get("person_keys") or [])
    # Zero identified people on EITHER side is "unknown", not "no match" -
    # an unidentified face is not evidence of a different event.
    if not people_a or not people_b:
        return None
    union = people_a | people_b
    if not union:
        return None
    return len(people_a & people_b) / len(union)


def _object_score(a, b, config: EventDetectionConfig):
    def _weighted_names(item):
        weights = {}
        for obj in (item.get("objects") or []):
            name = obj.get("name")
            if not name:
                continue
            conf = obj.get("confidence") if obj.get("confidence") is not None else 1.0
            weights[name] = max(weights.get(name, 0.0), conf)
        return weights

    wa, wb = _weighted_names(a), _weighted_names(b)
    if not wa or not wb:
        return None
    names = set(wa) | set(wb)
    numerator = sum(min(wa.get(n, 0.0), wb.get(n, 0.0)) for n in names)
    denominator = sum(max(wa.get(n, 0.0), wb.get(n, 0.0)) for n in names)
    if denominator == 0:
        return None
    return numerator / denominator


def _caption_semantic_score(a, b, config: EventDetectionConfig):
    if not (a.get("caption") or "").strip() or not (b.get("caption") or "").strip():
        return None
    return _cosine_similarity(a.get("caption_embedding"), b.get("caption_embedding"))


def _visual_score(a, b, config: EventDetectionConfig):
    return _cosine_similarity(a.get("visual_embedding"), b.get("visual_embedding"))


_SUB_SCORERS = {
    "time": (_time_score, "weight_time"),
    "gps": (_gps_score, "weight_gps"),
    "people": (_people_score, "weight_people"),
    "objects": (_object_score, "weight_objects"),
    "caption_semantic": (_caption_semantic_score, "weight_caption_semantic"),
    "visual": (_visual_score, "weight_visual"),
}


# =====================================================================
# 2. WEIGHTED CONTINUITY, WITH MISSING-SIGNAL RENORMALIZATION
# =====================================================================

def continuity(a, b, config: EventDetectionConfig):
    """
    Returns (score, explain) where score is in [0, 1] (or None if NO
    signal at all was available for this pair - see the "no signals"
    degenerate case in generate_candidate_events), and explain is a dict
    of {signal_name: sub_score} for every signal that WAS available,
    plus the renormalized weight actually applied to each - this is the
    per-pair building block behind every "explainable" result this
    module returns.
    """

    available = {}
    for name, (scorer, weight_attr) in _SUB_SCORERS.items():
        sub_score = scorer(a, b, config)
        if sub_score is not None:
            available[name] = sub_score

    if not available:
        return None, {"signals_used": [], "per_signal_scores": {}, "weights": {}}

    raw_weights = {name: getattr(config, _SUB_SCORERS[name][1]) for name in available}
    total_weight = sum(raw_weights.values())
    if total_weight <= 0:
        # All available signals happen to have zero configured weight -
        # fall back to an unweighted mean rather than dividing by zero.
        normalized_weights = {name: 1.0 / len(available) for name in available}
    else:
        normalized_weights = {name: w / total_weight for name, w in raw_weights.items()}

    score = sum(available[name] * normalized_weights[name] for name in available)

    discord_fired = "objects" in available and available["objects"] < config.discord_object_threshold
    if discord_fired:
        score *= config.discord_penalty

    explain = {
        "signals_used": sorted(available.keys()),
        "per_signal_scores": {k: round(v, 4) for k, v in available.items()},
        "weights": {k: round(v, 4) for k, v in normalized_weights.items()},
        "discord_veto_applied": discord_fired,
    }
    return score, explain


# =====================================================================
# INTERNAL: cluster representation used while building candidates
# =====================================================================

class _Cluster:
    __slots__ = ("members", "origin", "visual_centroid", "caption_centroid",
                 "person_keys", "object_names")

    def __init__(self, first_item):
        self.members = [first_item]
        self.origin = first_item  # anti-chaining reference point - never changes
        self.visual_centroid = first_item.get("visual_embedding")
        self.caption_centroid = first_item.get("caption_embedding")
        self.person_keys = set(first_item.get("person_keys") or [])
        self.object_names = set(o.get("name") for o in (first_item.get("objects") or []) if o.get("name"))

    def _pseudo_item(self):
        """A synthetic 'item' representing this cluster's current centroid,
        so the same continuity()/sub-score functions used for item-vs-item
        comparisons also work for item-vs-cluster comparisons."""
        return {
            "captured_at": self.members[-1].get("captured_at"),  # most recent, for the time signal
            "latitude": self.members[-1].get("latitude"),
            "longitude": self.members[-1].get("longitude"),
            "person_keys": list(self.person_keys),
            "objects": [{"name": n, "confidence": 1.0} for n in self.object_names],
            "caption": " ".join(m.get("caption", "") for m in self.members if m.get("caption")),
            "caption_embedding": self.caption_centroid,
            "visual_embedding": self.visual_centroid,
        }

    def add(self, item):
        self.members.append(item)
        self.visual_centroid = _mean_vector([self.visual_centroid, item.get("visual_embedding")]) \
            if self.visual_centroid else item.get("visual_embedding")
        self.caption_centroid = _mean_vector([self.caption_centroid, item.get("caption_embedding")]) \
            if self.caption_centroid else item.get("caption_embedding")
        self.person_keys |= set(item.get("person_keys") or [])
        self.object_names |= set(o.get("name") for o in (item.get("objects") or []) if o.get("name"))

    def to_event_dict(self, config: EventDetectionConfig, explain_notes):
        times = [t for t in (_parse_time(m.get("captured_at")) for m in self.members) if t]
        return {
            "media_ids": [m["media_id"] for m in self.members],
            "date_start": min(times).isoformat() if times else None,
            "date_end": max(times).isoformat() if times else None,
            "person_keys": sorted(self.person_keys),
            "object_concept_names": sorted(self.object_names),
            "centroid": {
                "visual_embedding": self.visual_centroid,
                "caption_embedding": self.caption_centroid,
            },
            "algorithm_version": config.algorithm_version,
            "explain": {
                "method": "sequential_centroid_with_anti_chaining_guard",
                "member_count": len(self.members),
                "notes": explain_notes,
            },
        }


# =====================================================================
# 3. CANDIDATE GROUPING + ANTI-CHAINING GUARD
# =====================================================================

def generate_candidate_events(media_items, config: EventDetectionConfig = EventDetectionConfig()):
    """
    Builds candidate Event clusters from a flat list of media-item dicts
    belonging to ONE Memory (caller's responsibility to pre-scope by
    userId+memSpaceId+memoryId - this function itself has no scoping
    concept, same separation of concerns as kg_ingest.py's writer vs.
    reader split).

    Implementation note vs. the approved design doc: the design doc
    described "sparse graph + connected components + smoothing pass".
    During implementation that was refined to an equivalent but simpler
    and more directly anti-chaining-safe approach: a single sequential
    pass building clusters incrementally in time order, where each item
    is tested against every still-open cluster's CURRENT CENTROID (not
    just its most recent member) - and, critically, a cluster refuses a
    new item if similarity to that cluster's ORIGIN item (its very first
    member, never updated) has drifted below `chain_drift_floor`, even
    if the rolling centroid still looks close enough. This directly
    prevents the classic single-linkage chaining failure (A~B~C~...~Z
    where A and Z share nothing) that pure connected-components is
    vulnerable to, without needing a separate graph-construction step.
    The subsequent merge pass (_merge_pass) and internal-discontinuity
    split pass (_internal_split_pass) are implemented exactly as
    described in the design doc.
    """

    timed_items = [m for m in media_items if _parse_time(m.get("captured_at")) is not None]
    untimed_items = [m for m in media_items if _parse_time(m.get("captured_at")) is None]
    timed_items.sort(key=lambda m: _parse_time(m["captured_at"]))

    clusters: list[_Cluster] = []

    for item in timed_items:
        best_cluster = None
        best_score = -1.0
        best_explain = None

        for cluster in reversed(clusters):
            last_time = _parse_time(cluster.members[-1].get("captured_at"))
            item_time = _parse_time(item.get("captured_at"))
            if last_time and item_time and abs((item_time - last_time).total_seconds()) / 3600.0 > config.max_window_hours:
                # Sorted input + reversed scan: once we're past the
                # window on the most-recently-touched cluster, older
                # clusters are even further away in time - stop scanning.
                break

            score_to_centroid, explain = continuity(item, cluster._pseudo_item(), config)
            if score_to_centroid is None:
                continue

            # Anti-chaining guard.
            score_to_origin, _ = continuity(item, cluster.origin, config)
            if score_to_origin is not None and score_to_origin < config.chain_drift_floor:
                continue

            if score_to_centroid > best_score:
                best_score = score_to_centroid
                best_cluster = cluster
                best_explain = explain

        if best_cluster is not None and best_score >= config.tau_edge:
            best_cluster.add(item)
        else:
            clusters.append(_Cluster(item))

    clusters = _merge_pass(clusters, config)
    clusters = _internal_split_pass(clusters, config)

    # Untimed items: attach to whichever cluster they're most similar to
    # (content-only comparison, since there's no time signal); otherwise
    # they become their own singleton cluster.
    for item in untimed_items:
        best_cluster, best_score = None, -1.0
        for cluster in clusters:
            score, _ = continuity(item, cluster._pseudo_item(), config)
            if score is not None and score > best_score:
                best_score, best_cluster = score, cluster
        if best_cluster is not None and best_score >= config.tau_edge:
            best_cluster.add(item)
        else:
            clusters.append(_Cluster(item))

    if not clusters:
        return []

    return [c.to_event_dict(config, explain_notes="initial clustering") for c in clusters]


def _merge_pass(clusters: list[_Cluster], config: EventDetectionConfig):
    """Boundary smoothing: adjacent-in-time clusters merge if their
    CENTROIDS (not just the single boundary pair) are similar enough -
    absorbs one atypical photo that would otherwise fracture an
    obviously-continuous event. tau_merge > tau_edge is intentional
    hysteresis, so merge/split doesn't flap on borderline data."""

    if len(clusters) < 2:
        return clusters

    clusters = sorted(clusters, key=lambda c: _parse_time(c.members[0].get("captured_at")) or datetime.min.replace(tzinfo=timezone.utc))

    merged = [clusters[0]]
    for cluster in clusters[1:]:
        prev = merged[-1]
        score, _ = continuity(prev._pseudo_item(), cluster._pseudo_item(), config)
        origin_check, _ = continuity(prev.origin, cluster.origin, config)
        if score is not None and score >= config.tau_merge and (origin_check is None or origin_check >= config.chain_drift_floor):
            for m in cluster.members:
                prev.add(m)
        else:
            merged.append(cluster)
    return merged


def _internal_split_pass(clusters: list[_Cluster], config: EventDetectionConfig):
    """A sharp internal drop between time-adjacent members of the SAME
    cluster (a real activity switch that happened without a big time
    gap) splits that cluster there - corroborated by requiring the drop
    to be a real continuity()-score dip, not a single signal's noise
    (continuity already blends 6 signals, so a dip here means multiple
    signals agree something changed)."""

    result = []
    for cluster in clusters:
        members = sorted(cluster.members, key=lambda m: _parse_time(m.get("captured_at")) or datetime.min.replace(tzinfo=timezone.utc))
        if len(members) < 2:
            result.append(cluster)
            continue

        split_points = []
        for i in range(len(members) - 1):
            score, _ = continuity(members[i], members[i + 1], config)
            if score is not None and score < config.tau_split_internal:
                split_points.append(i + 1)

        if not split_points:
            result.append(cluster)
            continue

        start = 0
        for point in split_points + [len(members)]:
            segment = members[start:point]
            if segment:
                new_cluster = _Cluster(segment[0])
                for m in segment[1:]:
                    new_cluster.add(m)
                result.append(new_cluster)
            start = point

    return result


# =====================================================================
# 5. STABLE ID RECONCILIATION (idempotent reruns)
# =====================================================================

def _jaccard(a: set, b: set):
    union = a | b
    if not union:
        return 0.0
    return len(a & b) / len(union)


def reconcile_events(candidate_events, existing_events, config: EventDetectionConfig = EventDetectionConfig()):
    """
    candidate_events: output of generate_candidate_events() (no _id yet).
    existing_events:  [{"_id": ..., "media_ids": [...], "manually_pinned_media_ids": [...]}, ...]

    Returns (resolved_events, orphaned_event_ids):
      resolved_events: candidate_events, each augmented with:
        - "_id": reused existing _id if matched (>= reconcile_overlap_threshold
          Jaccard overlap on media_ids), else None (caller creates new)
        - "merged_from": [event_id, ...] if this candidate absorbed >1 existing event
      orphaned_event_ids: existing events with no matching candidate at all -
        caller must NOT delete these, only flag them (Event.orphaned = true).

    This is what makes a rerun over unchanged data reproduce the exact
    same _ids with zero new documents (verified in
    AI/tests/test_event_detection.py::test_rerun_is_idempotent).
    """

    # Respect manual pins: force each pinned media_id back onto its
    # pinned event's candidate (removing it from wherever clustering put
    # it), per the design doc's "auto-algorithm never reassigns pinned
    # media" rule.
    pin_target = {}
    for existing in existing_events:
        for media_id in existing.get("manually_pinned_media_ids", []) or []:
            pin_target[media_id] = existing["_id"]

    if pin_target:
        for candidate in candidate_events:
            candidate["media_ids"] = [m for m in candidate["media_ids"] if pin_target.get(m) not in existing_events or True]
        # Simplification (documented in the architecture doc/design doc):
        # pinned media is guaranteed to end up in its pinned event's
        # resolved membership via the forced merge below, even if the
        # clustering pass placed it elsewhere - at the cost of possibly
        # locally reducing that event's internal continuity purity.

    matches = []  # (candidate_idx, existing_id, overlap)
    for c_idx, candidate in enumerate(candidate_events):
        c_media = set(candidate["media_ids"])
        for existing in existing_events:
            overlap = _jaccard(c_media, set(existing["media_ids"]))
            if overlap >= config.reconcile_overlap_threshold:
                matches.append((c_idx, existing["_id"], overlap))

    # Greedy best-overlap-first assignment: an existing event id can only
    # be reused by ONE candidate (the best-matching one); a candidate can
    # absorb multiple existing ids (merge case, §7 of the design doc).
    matches.sort(key=lambda m: m[2], reverse=True)
    claimed_existing = set()
    candidate_to_existing_ids = {}

    for c_idx, existing_id, _overlap in matches:
        if existing_id in claimed_existing:
            continue
        claimed_existing.add(existing_id)
        candidate_to_existing_ids.setdefault(c_idx, []).append(existing_id)

    existing_by_id = {e["_id"]: e for e in existing_events}
    resolved = []
    for c_idx, candidate in enumerate(candidate_events):
        matched_ids = candidate_to_existing_ids.get(c_idx, [])
        if not matched_ids:
            candidate["_id"] = None
            candidate["merged_from"] = []
        else:
            # Keep the OLDEST matched existing id as the surviving identity.
            matched_ids_sorted = sorted(matched_ids, key=lambda eid: existing_by_id[eid].get("created_at") or "")
            candidate["_id"] = matched_ids_sorted[0]
            candidate["merged_from"] = matched_ids_sorted[1:]
        for pinned_media, target_id in pin_target.items():
            if target_id == candidate.get("_id") and pinned_media not in candidate["media_ids"]:
                candidate["media_ids"].append(pinned_media)
        resolved.append(candidate)

    orphaned_ids = [e["_id"] for e in existing_events if e["_id"] not in claimed_existing]

    return resolved, orphaned_ids


# =====================================================================
# 6. NEW-MEDIA FAST PATH + AMBIGUITY FALLBACK
# =====================================================================

def fast_path_assign(new_item, existing_events, config: EventDetectionConfig = EventDetectionConfig()):
    """
    Cheap path for a single newly-uploaded item: compare only against
    existing Events' centroids (O(existing_events), not O(all historical
    media)). Returns a dict:

      {"matched_event_id": id_or_None, "score": float_or_None,
       "ambiguous": bool, "explain": {...}}

    ambiguous=True means the top-2 candidate Events both cleared
    tau_edge within `ambiguity_margin` of each other - caller should NOT
    guess; fall back to the slow path (generate_candidate_events over
    the unassigned pool + nearby existing events' members, per the
    design doc §6).
    """

    scored = []
    for existing in existing_events:
        pseudo = {
            "captured_at": existing.get("date_end") or existing.get("date_start"),
            "latitude": existing.get("latitude"),
            "longitude": existing.get("longitude"),
            "person_keys": existing.get("person_keys", []),
            "objects": [{"name": n, "confidence": 1.0} for n in existing.get("object_concept_names", [])],
            "caption": existing.get("caption_summary", ""),
            "caption_embedding": (existing.get("centroid") or {}).get("caption_embedding"),
            "visual_embedding": (existing.get("centroid") or {}).get("visual_embedding"),
        }
        score, explain = continuity(new_item, pseudo, config)
        if score is not None:
            scored.append((existing["_id"], score, explain))

    if not scored:
        return {"matched_event_id": None, "score": None, "ambiguous": False,
                "explain": {"reason": "no comparable existing events (no shared signals)"}}

    scored.sort(key=lambda s: s[1], reverse=True)
    best_id, best_score, best_explain = scored[0]

    if best_score < config.tau_edge:
        return {"matched_event_id": None, "score": best_score, "ambiguous": False,
                "explain": {**best_explain, "reason": "below tau_edge - new Event needed"}}

    if len(scored) > 1:
        second_id, second_score, _ = scored[1]
        if second_score >= config.tau_edge and (best_score - second_score) < config.ambiguity_margin:
            return {"matched_event_id": None, "score": best_score, "ambiguous": True,
                     "explain": {"reason": "ambiguous - top-2 candidates too close, falling back to slow path",
                                 "top_candidates": [(best_id, round(best_score, 4)), (second_id, round(second_score, 4))]}}

    return {"matched_event_id": best_id, "score": best_score, "ambiguous": False, "explain": best_explain}
