import mongoose from "mongoose";

/**
 * Event = a meaningful real-world occurrence (derived, evidence-based
 * grouping of media) inside a Memory (user-created container).
 *
 *   Memory  ("School Memories")   — container, unchanged, still owns media[]
 *     └── Event ("Annual Day")    — THIS model, derived by AI/kg/event_detection.py
 *           └── Media (subset of Memory.media[], referenced by id)
 *
 * Identity: _id is generated once, the first time a cluster is confirmed
 * as a new Event, and never regenerated for the life of that logical
 * grouping - see AI/kg/event_detection.py's reconcile_events() for how
 * stability across reprocessing is guaranteed (overlap-based matching
 * against existing Event docs, not "delete everything and re-cluster").
 *
 * Event.mediaIds is authoritative. Memory.media[].eventId is a
 * synchronized, denormalized pointer for cheap "what event is this photo
 * in" lookups from the UI without a join - it is written ONLY by the
 * event-detection sync step (see server/routes/internal.js's
 * /memories/:id/events/sync route), never directly by the client.
 */

const EventSignalWeightsSchema = new mongoose.Schema(
  {
    time: Number,
    gps: Number,
    people: Number,
    objects: Number,
    captionSemantic: Number,
    visual: Number,
  },
  { _id: false }
);

const EventSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    memSpaceId: { type: String, required: true },
    memoryId: { type: String, required: true, index: true },

    title: { type: String, required: true },
    dateStart: { type: String },
    dateEnd: { type: String },
    location: { type: String, default: "" },

    // Authoritative membership - see module docstring above.
    mediaIds: { type: [String], default: [] },

    // Evidence the event was built from - kept so the KG and the UI can
    // both explain *why* media ended up grouped together, per the
    // "make assignments explainable" requirement.
    peopleKeys: { type: [String], default: [] },
    objectConceptNames: { type: [String], default: [] },

    // Running centroid used by the new-media fast path
    // (AI/kg/event_detection.py::fast_path_assign) to cheaply test "does
    // this new photo belong to an existing Event?" without re-comparing
    // against every historical media item.
    centroid: {
      visualEmbedding: { type: [Number], default: undefined },
      captionEmbedding: { type: [Number], default: undefined },
    },

    // Config actually used to build/last-update this Event, so a future
    // change to the algorithm's weights/thresholds can be identified and
    // selectively reconciled instead of silently reinterpreting old data.
    algorithmVersion: { type: String, default: "v1" },
    signalWeights: { type: EventSignalWeightsSchema, default: undefined },
    confidence: { type: Number, default: null }, // null when signals were too sparse to be confident

    // Media a human explicitly pinned in/out of this Event via a future
    // UI action. The auto-algorithm treats these as fixed inputs on every
    // future run and never reassigns them - see event_detection.py.
    manuallyPinnedMediaIds: { type: [String], default: [] },

    // Set instead of deleted when a reconciliation run finds no matching
    // candidate cluster for a previously-real Event - see
    // event_detection.py::reconcile_events(). Never auto-deleted.
    orphaned: { type: Boolean, default: false },
  },
  { timestamps: true }
);

EventSchema.index({ userId: 1, memSpaceId: 1, memoryId: 1 });
EventSchema.index({ userId: 1, memSpaceId: 1, mediaIds: 1 });

const Event = mongoose.model("Event", EventSchema);
export default Event;
