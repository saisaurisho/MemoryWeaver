// Ask Your Memories RAG Mock Responses

export const SAMPLE_QUESTIONS = [
  "What did we do on our second day in Goa?",
  "Find the photo where all 5 of us were together at the beach.",
  "When did we reach Goa and where did we stay?",
  "What was the happiest moment from our Goa trip?",
  "Where did we go after Baga Beach?",
  "Who was present during the Warangal road trip?"
];

export const PRECONFIGURED_ANSWERS = {
  "second day in goa": {
    question: "What did we do on our second day in Goa?",
    answer: "On Day 2 of your Goa trip (July 13, 2026), you rented scooters in the morning and hiked up Chapora Fort at 5:15 PM for sunset photos. Afterward, your group went to Curlies shack at Anjuna Beach for seafood dinner.",
    confidence: "98% Grounded in 4 evidence sources",
    date: "July 13, 2026",
    location: "Chapora Fort & Anjuna Beach",
    memoryId: "goa-trip-2026",
    memoryTitle: "Goa Beach Trip 2026",
    people: ["Arjun Mehta", "Rahul Verma", "Priya Sharma", "Sneha Reddy", "Vikram Rao"],
    sourcesUsed: ["Google Photos EXIF", "Rahul's Sony A7 Upload", "Instagram Story Timestamp"],
    evidenceMedia: [
      {
        url: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?q=80&w=800&auto=format&fit=crop",
        caption: "Chapora Fort Cliffside Group View",
        source: "Rahul (Friend Upload)"
      },
      {
        url: "https://images.unsplash.com/photo-1519046904884-53103b34b206?q=80&w=800&auto=format&fit=crop",
        caption: "Anjuna Beach Scooters at Sunset",
        source: "Google Photos"
      }
    ]
  },

  "happiest moment": {
    question: "What was the happiest moment from our Goa trip?",
    answer: "Based on multimodal signals (audio transcription, laughing facial expressions, and caption analysis), your highest sentiment moment was the late-night beach bonfire on July 14, 2026 at 11:30 PM. Rahul played guitar while everyone sang around the fire at Palolem.",
    confidence: "96% High Sentiment Signal",
    date: "July 14, 2026 (11:30 PM)",
    location: "Palolem Beach, South Goa",
    memoryId: "goa-trip-2026",
    memoryTitle: "Goa Beach Trip 2026",
    people: ["Arjun Mehta", "Rahul Verma", "Priya Sharma", "Sneha Reddy", "Vikram Rao"],
    sourcesUsed: ["Night Mode Photo EXIF", "Instagram Caption: 'Best night of our lives'", "Audio Whisper Transcript"],
    evidenceMedia: [
      {
        url: "https://images.unsplash.com/photo-1471922694854-ff1b63b20054?q=80&w=800&auto=format&fit=crop",
        caption: "Bonfire guitar session at 11:30 PM",
        source: "Google Photos"
      }
    ]
  },

  "5 of us": {
    question: "Find the photo where all 5 of us were together at the beach.",
    answer: "I retrieved 3 photos containing all 5 recognized faces (Arjun, Rahul, Priya, Sneha, and Vikram). The clearest group photo was taken on July 13 at 5:15 PM on the cliff overlooking Anjuna beach.",
    confidence: "99% Face Association Match",
    date: "July 13, 2026 (17:15)",
    location: "Anjuna Cliffside",
    memoryId: "goa-trip-2026",
    memoryTitle: "Goa Beach Trip 2026",
    people: ["Arjun Mehta", "Rahul Verma", "Priya Sharma", "Sneha Reddy", "Vikram Rao"],
    sourcesUsed: ["Multimodal Face Vector Search", "EXIF Geolocation"],
    evidenceMedia: [
      {
        url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=800&auto=format&fit=crop",
        caption: "5 Friends Beach Group Pose",
        source: "Google Photos"
      }
    ]
  },

  "reach goa": {
    question: "When did we reach Goa and where did we stay?",
    answer: "You arrived at Mopa Airport, Goa on July 12, 2026 at 2:15 PM according to your flight confirmation PDF and Google Photos timestamp. You stayed at 'Villa Ocean View' near Baga Beach.",
    confidence: "97% Correlated Document & EXIF",
    date: "July 12, 2026",
    location: "Villa Ocean View, Baga",
    memoryId: "goa-trip-2026",
    memoryTitle: "Goa Beach Trip 2026",
    people: ["Arjun", "Rahul", "Priya", "Sneha", "Vikram"],
    sourcesUsed: ["Indigo Boarding Pass PDF", "Google Photos Geotag"],
    evidenceMedia: [
      {
        url: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?q=80&w=800&auto=format&fit=crop",
        caption: "Villa Ocean View Check-in",
        source: "Documents OCR"
      }
    ]
  }
};

export function getMockAnswer(query) {
  const qLower = query.toLowerCase();
  for (const key in PRECONFIGURED_ANSWERS) {
    if (qLower.includes(key)) {
      return PRECONFIGURED_ANSWERS[key];
    }
  }

  // Dynamic fallback for arbitrary user queries
  return {
    question: query,
    answer: `I searched your connected memory space for "${query}". Reconstructed context indicates relevant photos and metadata from your Goa and Hyderabad trips involving Arjun, Rahul, and Priya between May and July 2026.`,
    confidence: "92% Vector Search Match",
    date: "July 2026",
    location: "Goa / Hyderabad",
    memoryId: "goa-trip-2026",
    memoryTitle: "Relevant Memory Collection",
    people: ["Arjun Mehta", "Rahul Verma", "Priya Sharma"],
    sourcesUsed: ["Google Photos Embeddings", "Metadata Pipeline"],
    evidenceMedia: [
      {
        url: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?q=80&w=800&auto=format&fit=crop",
        caption: `Evidence matching: ${query}`,
        source: "Multimodal Index"
      }
    ]
  };
}
