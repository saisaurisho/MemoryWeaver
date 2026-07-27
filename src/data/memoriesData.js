// Comprehensive Mock Memory Data for MemoryWeaver

export const MOCK_MEMORIES = [
  {
    id: "goa-trip-2026",
    title: "Goa Beach Trip 2026",
    subtitle: "5 Days of Sun, Waves, and Unforgettable Moments",
    description: "An unforgettable summer getaway with college friends exploring North & South Goa, beach cafes, fort sunsets, and late night conversations.",
    startDate: "2026-07-12",
    endDate: "2026-07-16",
    dateFormatted: "July 12–16, 2026",
    location: "Goa, India",
    locationGeo: { lat: 15.2993, lng: 74.124 },
    coverImage: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?q=80&w=1200&auto=format&fit=crop",
    mediaCount: 247,
    videoCount: 38,
    peopleCount: 5,
    peopleIds: ["arjun", "rahul", "priya", "sneha", "vikram"],
    memSpaceId: "friends",
    sources: [
      { name: "Google Photos", type: "google_photos", count: 142 },
      { name: "Instagram", type: "instagram", count: 48 },
      { name: "Friend Export (Rahul)", type: "friend_upload", count: 57 }
    ],
    aiSummary: "The Goa trip took place from July 12 to July 16, 2026. The group stayed near Baga Beach and visited Chapora Fort for sunset on Day 2. Key highlight was the night bonfire at Anjuna Beach where Rahul played guitar. Overall sentiment score: 98% Positive (Happiest moment recorded on July 14, 11:30 PM).",
    timeline: [
      {
        day: "Day 1",
        date: "July 12, 2026",
        title: "Arrival & Baga Beach Evening",
        description: "Landed at Mopa Airport at 2:15 PM. Checked into Villa Ocean View. Spent the evening relaxing at Baga beach followed by seafood dinner.",
        time: "14:15 - 23:00",
        location: "Baga Beach, North Goa",
        media: [
          {
            id: "goa-1",
            url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=800&auto=format&fit=crop",
            caption: "First sunset at Baga Beach",
            type: "image",
            source: "Google Photos",
            timestamp: "2026-07-12 18:45",
            exif: "iPhone 15 Pro • f/1.8 • 1/120s • ISO 50"
          },
          {
            id: "goa-2",
            url: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?q=80&w=800&auto=format&fit=crop",
            caption: "Dinner at Brittos Shack",
            type: "image",
            source: "Instagram Archive",
            timestamp: "2026-07-12 21:10",
            exif: "EXIF Extracted"
          }
        ]
      },
      {
        day: "Day 2",
        date: "July 13, 2026",
        title: "Chapora Fort & Anjuna Beach Sunset",
        description: "Rented scooters early morning. Hiked up Chapora Fort for iconic scenic photos, then had lunch at Curlies, Anjuna.",
        time: "10:00 - 20:30",
        location: "Chapora Fort & Anjuna",
        media: [
          {
            id: "goa-3",
            url: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?q=80&w=800&auto=format&fit=crop",
            caption: "Group cliffside view at Chapora Fort",
            type: "image",
            source: "Friend Upload (Rahul)",
            timestamp: "2026-07-13 17:15",
            exif: "Sony A7 III • 35mm • f/2.8"
          },
          {
            id: "goa-4",
            url: "https://images.unsplash.com/photo-1519046904884-53103b34b206?q=80&w=800&auto=format&fit=crop",
            caption: "Waves washing over scooters",
            type: "image",
            source: "Google Photos",
            timestamp: "2026-07-13 19:00",
            exif: "Pixel 8 Pro"
          }
        ]
      },
      {
        day: "Day 3",
        date: "July 14, 2026",
        title: "South Goa Heritage & Bonfire Night",
        description: "Drove down to Old Goa churches, Fontainhas Latin Quarter, and ended the night with a beachside guitar session.",
        time: "09:30 - 01:00",
        location: "Fontainhas & Palolem",
        media: [
          {
            id: "goa-5",
            url: "https://images.unsplash.com/photo-1582510003544-4d00b7f74220?q=80&w=800&auto=format&fit=crop",
            caption: "Colorful lanes of Fontainhas",
            type: "image",
            source: "Instagram Archive",
            timestamp: "2026-07-14 12:40",
            exif: "Instagram Story Metadata"
          },
          {
            id: "goa-6",
            url: "https://images.unsplash.com/photo-1471922694854-ff1b63b20054?q=80&w=800&auto=format&fit=crop",
            caption: "Happiest moment: Bonfire guitar session",
            type: "image",
            source: "Google Photos",
            timestamp: "2026-07-14 23:30",
            exif: "Night Mode • ISO 1600"
          }
        ]
      }
    ]
  },
  {
    id: "college-farewell-2026",
    title: "College Farewell 2026",
    subtitle: "Celebrating 4 Years of Memories and Brotherhood",
    description: "The official graduation farewell party, speeches, awards, and emotional goodbyes before stepping into the professional world.",
    startDate: "2026-05-20",
    endDate: "2026-05-20",
    dateFormatted: "May 20, 2026",
    location: "Hyderabad, India",
    locationGeo: { lat: 17.385, lng: 78.4867 },
    coverImage: "https://images.unsplash.com/photo-1523580494863-6f3031224c94?q=80&w=1200&auto=format&fit=crop",
    mediaCount: 182,
    videoCount: 22,
    peopleCount: 14,
    peopleIds: ["arjun", "rahul", "priya", "sneha", "vikram", "ananya"],
    memSpaceId: "work",
    sources: [
      { name: "Google Photos", type: "google_photos", count: 110 },
      { name: "Snapchat Archive", type: "snapchat", count: 42 },
      { name: "Local Gallery", type: "local", count: 30 }
    ],
    aiSummary: "Graduation Farewell organized at Grand Ballroom. Highlight included batch video presentation, song performance by Rahul, and trophy distribution.",
    timeline: [
      {
        day: "Main Event",
        date: "May 20, 2026",
        title: "Farewell Ceremony & Gala Night",
        description: "Official ceremony started at 5 PM. Faculty speeches followed by student awards and late night dinner.",
        time: "17:00 - 23:30",
        location: "Grand Ballroom, Hyderabad",
        media: [
          {
            id: "farewell-1",
            url: "https://images.unsplash.com/photo-1523580494863-6f3031224c94?q=80&w=800&auto=format&fit=crop",
            caption: "Class of 2026 group photo in suits",
            type: "image",
            source: "Google Photos",
            timestamp: "2026-05-20 18:30",
            exif: "DSLR Raw Sync"
          },
          {
            id: "farewell-2",
            url: "https://images.unsplash.com/photo-1511632765486-a01980e01a18?q=80&w=800&auto=format&fit=crop",
            caption: "Award presentation moment",
            type: "image",
            source: "Snapchat Export",
            timestamp: "2026-05-20 20:15",
            exif: "Snapchat Memories"
          }
        ]
      }
    ]
  },
  {
    id: "hyderabad-night-out-2026",
    title: "Hyderabad Midnight Food Trail",
    subtitle: "Biryani, Chai at Charminar & Late Night Drive",
    description: "Spontaneous Saturday midnight drive through Tank Bund, Nimrah Cafe chai, and late night Biryani in Old City.",
    startDate: "2026-06-18",
    endDate: "2026-06-19",
    dateFormatted: "June 18–19, 2026",
    location: "Hyderabad, India",
    locationGeo: { lat: 17.3616, lng: 78.4747 },
    coverImage: "https://images.unsplash.com/photo-1578632767115-351597cf2477?q=80&w=1200&auto=format&fit=crop",
    mediaCount: 64,
    videoCount: 12,
    peopleCount: 4,
    peopleIds: ["arjun", "rahul", "priya"],
    memSpaceId: "friends",
    sources: [
      { name: "Instagram Stories", type: "instagram", count: 35 },
      { name: "Google Photos", type: "google_photos", count: 29 }
    ],
    aiSummary: "Midnight food ride starting from Gachibowli to Charminar. Stopped at Nimrah Bakery at 2 AM for Irani Chai and Osmania biscuits.",
    timeline: [
      {
        day: "Night",
        date: "June 18, 2026",
        title: "Irani Chai at Charminar",
        description: "Gathered at 11:30 PM. Drove to Charminar, enjoyed hot Irani chai with friends under the illuminated monument.",
        time: "23:30 - 03:00",
        location: "Charminar, Hyderabad",
        media: [
          {
            id: "hyd-1",
            url: "https://images.unsplash.com/photo-1578632767115-351597cf2477?q=80&w=800&auto=format&fit=crop",
            caption: "Charminar glowing at midnight",
            type: "image",
            source: "Instagram Archive",
            timestamp: "2026-06-19 01:15",
            exif: "Night Mode • f/1.6"
          }
        ]
      }
    ]
  },
  {
    id: "birthday-celebration-2026",
    title: "Surprise Birthday Bash 2026",
    subtitle: "Rooftop Party, Secret Cake, and Gifts",
    description: "Friends organized a surprise rooftop birthday party with fairy lights, homemade cake, and custom memory photo wall.",
    startDate: "2026-04-10",
    endDate: "2026-04-10",
    dateFormatted: "April 10, 2026",
    location: "Hyderabad, India",
    locationGeo: { lat: 17.44, lng: 78.38 },
    coverImage: "https://images.unsplash.com/photo-1530103862676-de8c9debad1d?q=80&w=1200&auto=format&fit=crop",
    mediaCount: 95,
    videoCount: 15,
    peopleCount: 8,
    peopleIds: ["arjun", "rahul", "priya", "sneha"],
    memSpaceId: "personal",
    sources: [
      { name: "Google Photos", type: "google_photos", count: 60 },
      { name: "Friend Upload (Priya)", type: "friend_upload", count: 35 }
    ],
    aiSummary: "Rooftop birthday surprise. Sneha baked chocolate cake, Arjun created the memory timeline wall. Unwrapped custom gifts.",
    timeline: [
      {
        day: "Evening",
        date: "April 10, 2026",
        title: "The Surprise Reveal",
        description: "Walked into the rooftop unaware, lights turned on with everyone shouting Happy Birthday!",
        time: "20:00 - 00:30",
        location: "Jubilee Hills Rooftop",
        media: [
          {
            id: "bday-1",
            url: "https://images.unsplash.com/photo-1530103862676-de8c9debad1d?q=80&w=800&auto=format&fit=crop",
            caption: "Blowing out candles under fairy lights",
            type: "image",
            source: "Google Photos",
            timestamp: "2026-04-10 21:00",
            exif: "iPhone 15 • f/1.6"
          }
        ]
      }
    ]
  },
  {
    id: "weekend-road-trip-2025",
    title: "Warangal Fort & Laknavaram Trip",
    subtitle: "Monsoon Drive to Suspension Bridge & Historic Ruins",
    description: "Weekend road trip during peak monsoon to Warangal Thousand Pillar Temple, Kakatiya Fort, and Laknavaram Lake.",
    startDate: "2025-11-14",
    endDate: "2025-11-15",
    dateFormatted: "November 14–15, 2025",
    location: "Warangal, India",
    locationGeo: { lat: 17.9784, lng: 79.5941 },
    coverImage: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=1200&auto=format&fit=crop",
    mediaCount: 112,
    videoCount: 18,
    peopleCount: 4,
    peopleIds: ["arjun", "vikram", "ananya"],
    memSpaceId: "family",
    sources: [
      { name: "Google Photos", type: "google_photos", count: 82 },
      { name: "Local Gallery", type: "local", count: 30 }
    ],
    aiSummary: "Two-day heritage exploration in Warangal. Visited Kakatiya Arch, Thousand Pillar Temple, and took speed boat at Laknavaram Lake.",
    timeline: [
      {
        day: "Day 1",
        date: "November 14, 2025",
        title: "Kakatiya Fort & Sunset at Arch",
        description: "Early morning drive from Hyderabad. Reached Warangal at 11 AM. Explored ancient stone architecture and fort grounds.",
        time: "07:00 - 19:00",
        location: "Warangal Fort",
        media: [
          {
            id: "warangal-1",
            url: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=800&auto=format&fit=crop",
            caption: "Historic stone pillars of Kakatiya reign",
            type: "image",
            source: "Google Photos",
            timestamp: "2025-11-14 15:20",
            exif: "Pixel 7a"
          }
        ]
      }
    ]
  },
  {
    id: "vizag-coastal-escape-2025",
    title: "Vizag Beach & Araku Valley",
    subtitle: "Rishikonda Surf, Borra Caves & Coffee Plantations",
    description: "Scenic train journey through Eastern Ghats tunnels to Araku valley followed by sunrise at Rishikonda beach in Vizag.",
    startDate: "2025-09-05",
    endDate: "2025-09-08",
    dateFormatted: "September 5–8, 2025",
    location: "Vizag & Araku, India",
    locationGeo: { lat: 17.6868, lng: 83.2185 },
    coverImage: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?q=80&w=1200&auto=format&fit=crop",
    mediaCount: 310,
    videoCount: 45,
    peopleCount: 6,
    peopleIds: ["arjun", "rahul", "priya", "sneha", "vikram", "ananya"],
    memSpaceId: "friends",
    sources: [
      { name: "Google Photos", type: "google_photos", count: 210 },
      { name: "Instagram Posts", type: "instagram", count: 65 },
      { name: "GoPro Hero 11", type: "local", count: 35 }
    ],
    aiSummary: "Coastal & hill station tour. Vistadome train ride through 58 tunnels to Araku. Bamboo chicken lunch and Rishikonda beach speed boat.",
    timeline: [
      {
        day: "Day 1",
        date: "September 5, 2025",
        title: "Vistadome Train to Araku",
        description: "Boarded morning train with glass roof views of misty valleys and waterfalls.",
        time: "06:30 - 18:00",
        location: "Araku Valley",
        media: [
          {
            id: "vizag-1",
            url: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?q=80&w=800&auto=format&fit=crop",
            caption: "Rishikonda beach golden hour",
            type: "image",
            source: "Google Photos",
            timestamp: "2025-09-07 18:10",
            exif: "GoPro Hero 11"
          }
        ]
      }
    ]
  }
];
