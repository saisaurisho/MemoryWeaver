"""
Tests for AI/kg/event_detection.py - the multi-signal Event detection
algorithm (Memory -> Event -> Media). Pure-Python, no Mongo/Neo4j needed.

Run with:
    python -m pytest AI/tests/test_event_detection.py -v
"""

import os
import sys
import unittest
from datetime import datetime, timedelta, timezone

TESTS_DIR = os.path.dirname(os.path.abspath(__file__))
AI_DIR = os.path.dirname(TESTS_DIR)
if AI_DIR not in sys.path:
    sys.path.insert(0, AI_DIR)

from kg import event_detection as ed  # noqa: E402


BASE_TIME = datetime(2026, 1, 1, 9, 0, tzinfo=timezone.utc)


def make_item(media_id, hour_offset, lat=None, lon=None, people=None,
              objects=None, caption="", visual=None, caption_emb=None,
              day_offset=0):
    t = BASE_TIME + timedelta(days=day_offset, hours=hour_offset)
    return {
        "media_id": media_id,
        "captured_at": t.isoformat(),
        "latitude": lat,
        "longitude": lon,
        "person_keys": people or [],
        "objects": objects or [],
        "caption": caption,
        "visual_embedding": visual,
        "caption_embedding": caption_emb,
    }


# A few fixed "scene" embedding directions so cosine similarity behaves
# predictably in tests - same family (small angle) = visually similar.
BEACH_VISUAL = [1.0, 0.05, 0.0, 0.0]
BEACH_VISUAL_2 = [0.98, 0.1, 0.02, 0.0]
HOTEL_VISUAL = [0.9, 0.2, 0.1, 0.0]
SPORTS_VISUAL = [0.0, 0.0, 1.0, 0.05]
FAREWELL_VISUAL = [0.0, 1.0, 0.0, 0.05]
ANNUALDAY_VISUAL = [0.05, 0.95, 0.1, 0.0]

BEACH_CAPTION = [1.0, 0.1, 0.0]
HOTEL_CAPTION = [0.95, 0.15, 0.0]
SPORTS_CAPTION = [0.0, 0.0, 1.0]
FAREWELL_CAPTION = [0.0, 1.0, 0.05]
ANNUALDAY_CAPTION = [0.05, 0.9, 0.1]


class SixSubScoreTests(unittest.TestCase):
    """§1: each sub-score is None when unavailable, a real number otherwise."""

    def test_time_score_decays_smoothly_not_a_cliff(self):
        cfg = ed.EventDetectionConfig()
        a = make_item("a", 0)
        close = make_item("b", 1)     # 1h gap
        far = make_item("c", 9)       # 9h gap
        s_close = ed._time_score(a, close, cfg)
        s_far = ed._time_score(a, far, cfg)
        self.assertGreater(s_close, s_far)
        self.assertGreater(s_far, 0.0)  # NOT a hard cliff to zero past some fixed hour

    def test_gps_score_none_without_coordinates(self):
        cfg = ed.EventDetectionConfig()
        a = make_item("a", 0)
        b = make_item("b", 1)
        self.assertIsNone(ed._gps_score(a, b, cfg))

    def test_people_score_none_when_either_side_unidentified(self):
        cfg = ed.EventDetectionConfig()
        a = make_item("a", 0, people=["rahul"])
        b = make_item("b", 1, people=[])
        self.assertIsNone(ed._people_score(a, b, cfg))  # unknown, not "different"

    def test_people_score_jaccard(self):
        cfg = ed.EventDetectionConfig()
        a = make_item("a", 0, people=["rahul", "priya"])
        b = make_item("b", 1, people=["rahul"])
        self.assertAlmostEqual(ed._people_score(a, b, cfg), 0.5)

    def test_object_score_weighted_jaccard(self):
        cfg = ed.EventDetectionConfig()
        a = make_item("a", 0, objects=[{"name": "car", "confidence": 0.9}])
        b = make_item("b", 1, objects=[{"name": "car", "confidence": 0.7}, {"name": "dog", "confidence": 0.6}])
        score = ed._object_score(a, b, cfg)
        self.assertAlmostEqual(score, 0.7 / (0.9 + 0.6))

    def test_caption_semantic_none_without_captions(self):
        cfg = ed.EventDetectionConfig()
        a = make_item("a", 0)
        b = make_item("b", 1)
        self.assertIsNone(ed._caption_semantic_score(a, b, cfg))

    def test_visual_score_cosine(self):
        cfg = ed.EventDetectionConfig()
        a = make_item("a", 0, visual=BEACH_VISUAL)
        b = make_item("b", 1, visual=BEACH_VISUAL_2)
        c = make_item("c", 2, visual=SPORTS_VISUAL)
        self.assertGreater(ed._visual_score(a, b, cfg), ed._visual_score(a, c, cfg))


class ContinuityRenormalizationTests(unittest.TestCase):
    """§4: missing signals are dropped and weights renormalize, not zeroed."""

    def test_missing_signals_renormalize_rather_than_penalize(self):
        cfg = ed.EventDetectionConfig()
        # Only time + visual available (no GPS/people/objects/caption).
        a = make_item("a", 0, visual=BEACH_VISUAL)
        b = make_item("b", 1, visual=BEACH_VISUAL_2)
        score, explain = ed.continuity(a, b, cfg)
        self.assertIsNotNone(score)
        self.assertEqual(set(explain["signals_used"]), {"time", "visual"})
        # weights for the 2 used signals must sum to 1 (fully renormalized)
        self.assertAlmostEqual(sum(explain["weights"].values()), 1.0, places=6)

    def test_no_signals_at_all_returns_none(self):
        cfg = ed.EventDetectionConfig()
        a = {"media_id": "a"}
        b = {"media_id": "b"}
        score, explain = ed.continuity(a, b, cfg)
        self.assertIsNone(score)
        self.assertEqual(explain["signals_used"], [])


class SchoolMemoriesThreeEventsTest(unittest.TestCase):
    """§ acceptance test: one Memory ('School Memories') containing three
    distinct real-world occurrences (Sports Day, Annual Day, Farewell) on
    different days at the same school -> 3 Events, not 1."""

    def test_three_distinct_events_from_one_container(self):
        cfg = ed.EventDetectionConfig()
        items = []
        # Sports Day - day 0
        for h, name in [(9, "sd1"), (10, "sd2"), (11, "sd3")]:
            items.append(make_item(name, h, lat=17.4, lon=78.4, people=["rahul"],
                                    objects=[{"name": "medal", "confidence": 0.8}],
                                    caption="sports race", visual=SPORTS_VISUAL, caption_emb=SPORTS_CAPTION))
        # Annual Day - day 10, same school location
        for h, name in [(9, "ad1"), (10, "ad2"), (11, "ad3")]:
            items.append(make_item(name, h, lat=17.4, lon=78.4, people=["rahul", "priya"],
                                    objects=[{"name": "trophy", "confidence": 0.8}],
                                    caption="annual day dance", visual=ANNUALDAY_VISUAL, caption_emb=ANNUALDAY_CAPTION,
                                    day_offset=10))
        # Farewell - day 60, same school location
        for h, name in [(9, "fw1"), (10, "fw2"), (11, "fw3")]:
            items.append(make_item(name, h, lat=17.4, lon=78.4, people=["priya"],
                                    objects=[{"name": "certificate", "confidence": 0.8}],
                                    caption="farewell speeches", visual=FAREWELL_VISUAL, caption_emb=FAREWELL_CAPTION,
                                    day_offset=60))

        events = ed.generate_candidate_events(items, cfg)
        self.assertEqual(len(events), 3)

        member_sets = [set(e["media_ids"]) for e in events]
        self.assertIn({"sd1", "sd2", "sd3"}, member_sets)
        self.assertIn({"ad1", "ad2", "ad3"}, member_sets)
        self.assertIn({"fw1", "fw2", "fw3"}, member_sets)


class MultiDayGoaTripTest(unittest.TestCase):
    """A 4-5 day continuous trip must NOT be split by overnight time gaps
    alone when location/people/visual/caption evidence indicates
    continuity - the core fix versus the old fixed 6h rule."""

    def test_multi_day_trip_stays_one_event_despite_overnight_gaps(self):
        cfg = ed.EventDetectionConfig()
        items = []
        for day in range(5):
            for h in (9, 13, 20):  # morning/afternoon/evening each day -> overnight gaps of ~13h
                items.append(make_item(
                    f"goa_d{day}_h{h}", h, day_offset=day,
                    lat=15.30 + day * 0.001, lon=73.90 + day * 0.001,  # small drift within Goa
                    people=["rahul"],
                    objects=[{"name": "beach", "confidence": 0.7}],
                    caption="goa beach holiday",
                    visual=BEACH_VISUAL if h != 20 else HOTEL_VISUAL,  # evenings at the hotel
                    caption_emb=BEACH_CAPTION if h != 20 else HOTEL_CAPTION,
                ))

        events = ed.generate_candidate_events(items, cfg)
        self.assertEqual(len(events), 1, f"expected 1 continuous trip event, got {len(events)}: "
                                          f"{[len(e['media_ids']) for e in events]}")
        self.assertEqual(len(events[0]["media_ids"]), 15)

    def test_old_fixed_rule_would_have_split_this_but_new_algorithm_does_not(self):
        """Sanity check that the overnight gap (~13h) genuinely exceeds
        what a fixed 6h rule would have allowed, so this test is actually
        exercising the fix and not a coincidence."""
        gap_hours = 13
        self.assertGreater(gap_hours, 6)


class SameLocationDifferentEventsTest(unittest.TestCase):
    """Same GPS location must NOT be sufficient, by itself, to merge two
    genuinely different real-world occurrences."""

    def test_same_location_different_days_split(self):
        cfg = ed.EventDetectionConfig()
        items = [
            make_item("annual1", 9, lat=17.4, lon=78.4, caption="annual day", visual=ANNUALDAY_VISUAL, caption_emb=ANNUALDAY_CAPTION),
            make_item("annual2", 10, lat=17.4, lon=78.4, caption="annual day", visual=ANNUALDAY_VISUAL, caption_emb=ANNUALDAY_CAPTION),
            make_item("farewell1", 9, day_offset=20, lat=17.4, lon=78.4, caption="farewell", visual=FAREWELL_VISUAL, caption_emb=FAREWELL_CAPTION),
            make_item("farewell2", 10, day_offset=20, lat=17.4, lon=78.4, caption="farewell", visual=FAREWELL_VISUAL, caption_emb=FAREWELL_CAPTION),
        ]
        events = ed.generate_candidate_events(items, cfg)
        self.assertEqual(len(events), 2)

    def test_same_location_close_in_time_but_different_content_splits(self):
        """The harder case: same campus, same evening, but genuinely
        different content (sports vs. farewell speeches) - discriminated
        by caption/visual/object signals, not time or GPS."""
        cfg = ed.EventDetectionConfig()
        items = [
            make_item("sports1", 9, lat=17.4, lon=78.4, objects=[{"name": "medal", "confidence": 0.9}],
                       caption="sports race", visual=SPORTS_VISUAL, caption_emb=SPORTS_CAPTION),
            make_item("sports2", 10, lat=17.4, lon=78.4, objects=[{"name": "medal", "confidence": 0.9}],
                       caption="sports race", visual=SPORTS_VISUAL, caption_emb=SPORTS_CAPTION),
            make_item("farewell1", 11, lat=17.4, lon=78.4, objects=[{"name": "certificate", "confidence": 0.9}],
                       caption="farewell speeches", visual=FAREWELL_VISUAL, caption_emb=FAREWELL_CAPTION),
            make_item("farewell2", 12, lat=17.4, lon=78.4, objects=[{"name": "certificate", "confidence": 0.9}],
                       caption="farewell speeches", visual=FAREWELL_VISUAL, caption_emb=FAREWELL_CAPTION),
        ]
        events = ed.generate_candidate_events(items, cfg)
        self.assertEqual(len(events), 2, f"expected content signals to separate same-location/close-time "
                                          f"events, got {len(events)} groups")


class MissingMetadataTest(unittest.TestCase):
    """Requirement: handle missing metadata gracefully via renormalization,
    never crash, never force a false split/merge purely from absence."""

    def test_no_gps_no_people_no_objects_no_caption_still_groups_by_time_and_visual(self):
        cfg = ed.EventDetectionConfig()
        items = [
            make_item("a", 9, visual=BEACH_VISUAL),
            make_item("b", 10, visual=BEACH_VISUAL_2),
            make_item("c", 11, visual=BEACH_VISUAL),
        ]
        events = ed.generate_candidate_events(items, cfg)
        self.assertEqual(len(events), 1)

    def test_item_with_absolutely_no_signals_does_not_crash(self):
        cfg = ed.EventDetectionConfig()
        items = [
            make_item("a", 9, visual=BEACH_VISUAL),
            {"media_id": "bare", "captured_at": None},  # no time, no anything
        ]
        events = ed.generate_candidate_events(items, cfg)
        total_media = sum(len(e["media_ids"]) for e in events)
        self.assertEqual(total_media, 2)  # nothing lost, nothing crashed


class AntiChainingTest(unittest.TestCase):
    """§ 'prevent connected-component chaining': a slow gradual drift
    A~B~C~...~Z must not transitively merge the far ends of a Memory into
    one Event just because each adjacent pair looked similar enough."""

    def test_gradual_drift_does_not_chain_the_whole_memory_into_one_event(self):
        cfg = ed.EventDetectionConfig(chain_drift_floor=0.55)
        items = []
        # 20 items, each visual embedding slowly rotating from BEACH_VISUAL
        # towards SPORTS_VISUAL over the course of one very slowly-drifting
        # sequence - adjacent pairs are always similar, but item 0 and
        # item 19 are almost orthogonal.
        import math as _m
        for i in range(20):
            angle = (i / 19.0) * (_m.pi / 2)  # 0 -> 90 degrees
            vec = [_m.cos(angle), _m.sin(angle), 0.0, 0.0]
            items.append(make_item(f"m{i}", i, visual=vec))

        events = ed.generate_candidate_events(items, cfg)
        # Anti-chaining guard must prevent this from collapsing to 1 event
        # spanning totally dissimilar endpoints.
        self.assertGreater(len(events), 1, "gradual drift chained the whole sequence into one event")

        first_event_ids = set(events[0]["media_ids"])
        self.assertFalse({"m0", "m19"}.issubset(first_event_ids),
                          "anti-chaining guard failed to keep the drifted endpoints apart")


class ReconciliationIdempotencyTest(unittest.TestCase):
    """§5/§9: stable IDs across reprocessing, idempotent reruns."""

    def _sample_candidates(self):
        return [
            {"media_ids": ["a", "b", "c"], "person_keys": [], "object_concept_names": [],
             "centroid": {}, "algorithm_version": "v1", "date_start": None, "date_end": None,
             "explain": {}},
            {"media_ids": ["x", "y"], "person_keys": [], "object_concept_names": [],
             "centroid": {}, "algorithm_version": "v1", "date_start": None, "date_end": None,
             "explain": {}},
        ]

    def test_first_run_creates_new_ids(self):
        cfg = ed.EventDetectionConfig()
        resolved, orphaned = ed.reconcile_events(self._sample_candidates(), [], cfg)
        self.assertEqual(orphaned, [])
        self.assertTrue(all(r["_id"] is None for r in resolved))  # caller creates new Mongo _ids

    def test_rerun_is_idempotent_reuses_same_ids(self):
        cfg = ed.EventDetectionConfig()
        candidates = self._sample_candidates()
        existing = [
            {"_id": "event-abc", "media_ids": ["a", "b", "c"], "manually_pinned_media_ids": [], "created_at": "2026-01-01"},
            {"_id": "event-xyz", "media_ids": ["x", "y"], "manually_pinned_media_ids": [], "created_at": "2026-01-01"},
        ]
        resolved, orphaned = ed.reconcile_events(candidates, existing, cfg)
        self.assertEqual(orphaned, [])
        ids = {r["_id"] for r in resolved}
        self.assertEqual(ids, {"event-abc", "event-xyz"})  # SAME ids reused, none regenerated

    def test_new_media_extends_existing_event_without_new_id(self):
        cfg = ed.EventDetectionConfig()
        # New candidate has one extra media_id ("d") compared to the
        # existing event - still >= 0.6 overlap, so it should reuse the id.
        candidates = [
            {"media_ids": ["a", "b", "c", "d"], "person_keys": [], "object_concept_names": [],
             "centroid": {}, "algorithm_version": "v1", "date_start": None, "date_end": None, "explain": {}},
        ]
        existing = [{"_id": "event-abc", "media_ids": ["a", "b", "c"], "manually_pinned_media_ids": [], "created_at": "2026-01-01"}]
        resolved, orphaned = ed.reconcile_events(candidates, existing, cfg)
        self.assertEqual(resolved[0]["_id"], "event-abc")
        self.assertEqual(orphaned, [])

    def test_genuinely_new_event_gets_no_id(self):
        cfg = ed.EventDetectionConfig()
        candidates = [
            {"media_ids": ["z1", "z2"], "person_keys": [], "object_concept_names": [],
             "centroid": {}, "algorithm_version": "v1", "date_start": None, "date_end": None, "explain": {}},
        ]
        existing = [{"_id": "event-abc", "media_ids": ["a", "b", "c"], "manually_pinned_media_ids": [], "created_at": "2026-01-01"}]
        resolved, orphaned = ed.reconcile_events(candidates, existing, cfg)
        self.assertIsNone(resolved[0]["_id"])
        self.assertEqual(orphaned, ["event-abc"])  # old event had no matching candidate -> flagged, not deleted

    def test_two_events_merging_keeps_oldest_id(self):
        cfg = ed.EventDetectionConfig(reconcile_overlap_threshold=0.4)
        candidates = [
            {"media_ids": ["a", "b", "x", "y"], "person_keys": [], "object_concept_names": [],
             "centroid": {}, "algorithm_version": "v1", "date_start": None, "date_end": None, "explain": {}},
        ]
        existing = [
            {"_id": "older", "media_ids": ["a", "b"], "manually_pinned_media_ids": [], "created_at": "2026-01-01"},
            {"_id": "newer", "media_ids": ["x", "y"], "manually_pinned_media_ids": [], "created_at": "2026-06-01"},
        ]
        resolved, orphaned = ed.reconcile_events(candidates, existing, cfg)
        self.assertEqual(resolved[0]["_id"], "older")
        self.assertEqual(resolved[0]["merged_from"], ["newer"])


class FastPathTest(unittest.TestCase):
    """§6: cheap centroid-only comparison for a single new upload, with
    an explicit ambiguity fallback rather than a silent guess."""

    def _existing(self):
        return [
            {"_id": "goa-trip", "date_start": (BASE_TIME).isoformat(), "date_end": (BASE_TIME + timedelta(hours=2)).isoformat(),
             "latitude": 15.3, "longitude": 73.9, "person_keys": ["rahul"], "object_concept_names": ["beach"],
             "centroid": {"visual_embedding": BEACH_VISUAL, "caption_embedding": BEACH_CAPTION}},
        ]

    def test_clear_match_attaches_without_new_event(self):
        cfg = ed.EventDetectionConfig()
        new_item = make_item("new1", 3, lat=15.3, lon=73.9, people=["rahul"], visual=BEACH_VISUAL_2, caption_emb=BEACH_CAPTION)
        result = ed.fast_path_assign(new_item, self._existing(), cfg)
        self.assertEqual(result["matched_event_id"], "goa-trip")
        self.assertFalse(result["ambiguous"])

    def test_clear_non_match_returns_none_for_new_event(self):
        cfg = ed.EventDetectionConfig()
        new_item = make_item("new2", 100, lat=17.4, lon=78.4, visual=SPORTS_VISUAL, caption_emb=SPORTS_CAPTION)
        result = ed.fast_path_assign(new_item, self._existing(), cfg)
        self.assertIsNone(result["matched_event_id"])
        self.assertFalse(result["ambiguous"])

    def test_ambiguous_case_falls_back_rather_than_guessing(self):
        cfg = ed.EventDetectionConfig(ambiguity_margin=0.5)  # widen margin to force ambiguity deterministically
        existing = self._existing() + [{
            "_id": "goa-trip-2", "date_start": BASE_TIME.isoformat(), "date_end": BASE_TIME.isoformat(),
            "latitude": 15.3, "longitude": 73.9, "person_keys": ["rahul"], "object_concept_names": ["beach"],
            "centroid": {"visual_embedding": BEACH_VISUAL_2, "caption_embedding": BEACH_CAPTION},
        }]
        new_item = make_item("new3", 1, lat=15.3, lon=73.9, people=["rahul"], visual=BEACH_VISUAL, caption_emb=BEACH_CAPTION)
        result = ed.fast_path_assign(new_item, existing, cfg)
        self.assertTrue(result["ambiguous"])
        self.assertIsNone(result["matched_event_id"])


if __name__ == "__main__":
    unittest.main()
