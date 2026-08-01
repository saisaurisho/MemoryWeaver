import mongoose from "mongoose";
import Memory from "../models/Memory.js";
import Person from "../models/Person.js";
import Place from "../models/Place.js";

const MOCK_PEOPLE = [
  {
    key: "arjun",
    name: "Arjun Mehta",
    relation: "Close Friend / Roommate",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=300&auto=format&fit=crop",
    bio: "College roommate, tech enthusiast, and fellow road trip explorer.",
    recentMemory: "Goa Beach Trip 2026",
    sharedMemories: ["60a7e1f20260000000000001", "60a7e1f20260000000000002", "60a7e1f20260000000000003", "60a7e1f20260000000000004", "60a7e1f20260000000000005", "60a7e1f20260000000000006"]
  },
  {
    key: "rahul",
    name: "Rahul Verma",
    relation: "College Friend & Musician",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=300&auto=format&fit=crop",
    bio: "Guitar player of the group, always brings positive vibes to bonfire nights.",
    recentMemory: "Goa Beach Trip 2026",
    sharedMemories: ["60a7e1f20260000000000001", "60a7e1f20260000000000002", "60a7e1f20260000000000003", "60a7e1f20260000000000004", "60a7e1f20260000000000006"]
  },
  {
    key: "priya",
    name: "Priya Sharma",
    relation: "Design Lead & Friend",
    avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?q=80&w=300&auto=format&fit=crop",
    bio: "Photographer of the squad, loves sunset walks and cozy cafes.",
    recentMemory: "Goa Beach Trip 2026",
    sharedMemories: ["60a7e1f20260000000000001", "60a7e1f20260000000000002", "60a7e1f20260000000000003", "60a7e1f20260000000000004", "60a7e1f20260000000000006"]
  },
  {
    key: "sneha",
    name: "Sneha Reddy",
    relation: "College Friend",
    avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?q=80&w=300&auto=format&fit=crop",
    bio: "Foodie, master cake baker, and organizer of surprise events.",
    recentMemory: "Goa Beach Trip 2026",
    sharedMemories: ["60a7e1f20260000000000001", "60a7e1f20260000000000002", "60a7e1f20260000000000004", "60a7e1f20260000000000006"]
  },
  {
    key: "vikram",
    name: "Vikram Rao",
    relation: "Travel Partner",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?q=80&w=300&auto=format&fit=crop",
    bio: "Adventure enthusiast, drives on long road trips, GoPro wizard.",
    recentMemory: "Goa Beach Trip 2026",
    sharedMemories: ["60a7e1f20260000000000001", "60a7e1f20260000000000002", "60a7e1f20260000000000005", "60a7e1f20260000000000006"]
  },
  {
    key: "ananya",
    name: "Ananya Roy",
    relation: "Project Partner",
    avatar: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?q=80&w=300&auto=format&fit=crop",
    bio: "Co-developer, coffee addict, and souvenir collector.",
    recentMemory: "College Farewell 2026",
    sharedMemories: ["60a7e1f20260000000000002", "60a7e1f20260000000000005", "60a7e1f20260000000000006"]
  }
];

const MOCK_PLACES = [
  {
    key: "goa",
    name: "Goa",
    country: "India",
    region: "Coastal West",
    coverImage: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?q=80&w=800&auto=format&fit=crop",
    coordinates: { lat: 15.2993, lng: 74.124 },
    spots: ["Baga Beach", "Chapora Fort", "Fontainhas", "Anjuna Shack", "Palolem"],
    lastVisited: "July 2026",
    memoryIds: ["60a7e1f20260000000000001"]
  },
  {
    key: "hyderabad",
    name: "Hyderabad",
    country: "India",
    region: "Telangana",
    coverImage: "https://images.unsplash.com/photo-1578632767115-351597cf2477?q=80&w=800&auto=format&fit=crop",
    coordinates: { lat: 17.385, lng: 78.4867 },
    spots: ["Charminar", "Jubilee Hills", "Tank Bund", "Gachibowli", "Old City"],
    lastVisited: "June 2026",
    memoryIds: ["60a7e1f20260000000000002", "60a7e1f20260000000000003", "60a7e1f20260000000000004"]
  },
  {
    key: "warangal",
    name: "Warangal",
    country: "India",
    region: "Telangana",
    coverImage: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=800&auto=format&fit=crop",
    coordinates: { lat: 17.9784, lng: 79.5941 },
    spots: ["Kakatiya Arch", "Thousand Pillar Temple", "Laknavaram Lake"],
    lastVisited: "November 2025",
    memoryIds: ["60a7e1f20260000000000005"]
  },
  {
    key: "vizag",
    name: "Vizag & Araku",
    country: "India",
    region: "Andhra Pradesh",
    coverImage: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?q=80&w=800&auto=format&fit=crop",
    coordinates: { lat: 17.6868, lng: 83.2185 },
    spots: ["Rishikonda Beach", "Araku Valley", "Borra Caves", "Kailasagiri"],
    lastVisited: "September 2025",
    memoryIds: ["60a7e1f20260000000000006"]
  },
  {
    key: "bangalore",
    name: "Bangalore",
    country: "India",
    region: "Karnataka",
    coverImage: "https://images.unsplash.com/photo-1596176530529-78163a4f7af2?q=80&w=800&auto=format&fit=crop",
    coordinates: { lat: 12.9716, lng: 77.5946 },
    spots: ["Indiranagar", "Cubbon Park", "Church Street"],
    lastVisited: "Upcoming",
    memoryIds: []
  }
];

const MOCK_MEMORIES = [
  {
    _id: "60a7e1f20260000000000001",
    title: "Goa Beach Trip 2026",
    subtitle: "5 Days of Sun, Waves, and Unforgettable Moments",
    description: "An unforgettable summer getaway with college friends exploring North & South Goa, beach cafes, fort sunsets, and late night conversations.",
    dateFormatted: "July 12–16, 2026",
    location: "Goa, India",
    coverImage: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?q=80&w=1200&auto=format&fit=crop",
    mediaCount: 247,
    peopleIds: ["arjun", "rahul", "priya", "sneha", "vikram"],
    memSpaceId: "friends",
    sources: [
      { name: "Google Photos", count: 142 },
      { name: "Instagram", count: 48 },
      { name: "Friend Export (Rahul)", count: 57 }
    ],
    aiSummary: "The Goa trip took place from July 12 to July 16, 2026. The group stayed near Baga Beach and visited Chapora Fort for sunset on Day 2. Key highlight was the night bonfire at Anjuna Beach where Rahul played guitar. Overall sentiment score: 98% Positive (Happiest moment recorded on July 14, 11:30 PM).",
    timeline: [
      {
        title: "Arrival & Baga Beach Evening",
        description: "Landed at Mopa Airport at 2:15 PM. Checked into Villa Ocean View. Spent the evening relaxing at Baga beach followed by seafood dinner.",
        time: "14:15 - 23:00",
        location: "Baga Beach, North Goa",
        media: [
          {
            id: "goa-1",
            url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=800&auto=format&fit=crop",
            caption: "First sunset at Baga Beach",
            source: "Google Photos",
            timestamp: "2026-07-12 18:45"
          },
          {
            id: "goa-2",
            url: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?q=80&w=800&auto=format&fit=crop",
            caption: "Dinner at Brittos Shack",
            source: "Instagram Archive",
            timestamp: "2026-07-12 21:10"
          }
        ]
      },
      {
        title: "Chapora Fort & Anjuna Beach Sunset",
        description: "Rented scooters early morning. Hiked up Chapora Fort for iconic scenic photos, then had lunch at Curlies, Anjuna.",
        time: "10:00 - 20:30",
        location: "Chapora Fort & Anjuna",
        media: [
          {
            id: "goa-3",
            url: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?q=80&w=800&auto=format&fit=crop",
            caption: "Group cliffside view at Chapora Fort",
            source: "Friend Upload (Rahul)",
            timestamp: "2026-07-13 17:15"
          },
          {
            id: "goa-4",
            url: "https://images.unsplash.com/photo-1519046904884-53103b34b206?q=80&w=800&auto=format&fit=crop",
            caption: "Waves washing over scooters",
            source: "Google Photos",
            timestamp: "2026-07-13 19:00"
          }
        ]
      },
      {
        title: "South Goa Heritage & Bonfire Night",
        description: "Drove down to Old Goa churches, Fontainhas Latin Quarter, and ended the night with a beachside guitar session.",
        time: "09:30 - 01:00",
        location: "Fontainhas & Palolem",
        media: [
          {
            id: "goa-5",
            url: "https://images.unsplash.com/photo-1582510003544-4d00b7f74220?q=80&w=800&auto=format&fit=crop",
            caption: "Colorful lanes of Fontainhas",
            source: "Instagram Archive",
            timestamp: "2026-07-14 12:40"
          },
          {
            id: "goa-6",
            url: "https://images.unsplash.com/photo-1471922694854-ff1b63b20054?q=80&w=800&auto=format&fit=crop",
            caption: "Happiest moment: Bonfire guitar session",
            source: "Google Photos",
            timestamp: "2026-07-14 23:30"
          }
        ]
      }
    ]
  },
  {
    _id: "60a7e1f20260000000000002",
    title: "College Farewell 2026",
    subtitle: "Celebrating 4 Years of Memories and Brotherhood",
    description: "The official graduation farewell party, speeches, awards, and emotional goodbyes before stepping into the professional world.",
    dateFormatted: "May 20, 2026",
    location: "Hyderabad, India",
    coverImage: "https://images.unsplash.com/photo-1523580494863-6f3031224c94?q=80&w=1200&auto=format&fit=crop",
    mediaCount: 182,
    peopleIds: ["arjun", "rahul", "priya", "sneha", "vikram", "ananya"],
    memSpaceId: "work",
    sources: [
      { name: "Google Photos", count: 110 },
      { name: "Snapchat Archive", count: 42 },
      { name: "Local Gallery", count: 30 }
    ],
    aiSummary: "Graduation Farewell organized at Grand Ballroom. Highlight included batch video presentation, song performance by Rahul, and trophy distribution.",
    timeline: [
      {
        title: "Farewell Ceremony & Gala Night",
        description: "Official ceremony started at 5 PM. Faculty speeches followed by student awards and late night dinner.",
        time: "17:00 - 23:30",
        location: "Grand Ballroom, Hyderabad",
        media: [
          {
            id: "farewell-1",
            url: "https://images.unsplash.com/photo-1523580494863-6f3031224c94?q=80&w=800&auto=format&fit=crop",
            caption: "Class of 2026 group photo in suits",
            source: "Google Photos",
            timestamp: "2026-05-20 18:30"
          },
          {
            id: "farewell-2",
            url: "https://images.unsplash.com/photo-1511632765486-a01980e01a18?q=80&w=800&auto=format&fit=crop",
            caption: "Award presentation moment",
            source: "Snapchat Export",
            timestamp: "2026-05-20 20:15"
          }
        ]
      }
    ]
  },
  {
    _id: "60a7e1f20260000000000003",
    title: "Hyderabad Midnight Food Trail",
    subtitle: "Biryani, Chai at Charminar & Late Night Drive",
    description: "Spontaneous Saturday midnight drive through Tank Bund, Nimrah Cafe chai, and late night Biryani in Old City.",
    dateFormatted: "June 18–19, 2026",
    location: "Hyderabad, India",
    coverImage: "https://images.unsplash.com/photo-1578632767115-351597cf2477?q=80&w=1200&auto=format&fit=crop",
    mediaCount: 64,
    peopleIds: ["arjun", "rahul", "priya"],
    memSpaceId: "friends",
    sources: [
      { name: "Instagram Stories", count: 35 },
      { name: "Google Photos", count: 29 }
    ],
    aiSummary: "Midnight food ride starting from Gachibowli to Charminar. Stopped at Nimrah Bakery at 2 AM for Irani Chai and Osmania biscuits.",
    timeline: [
      {
        title: "Irani Chai at Charminar",
        description: "Gathered at 11:30 PM. Drove to Charminar, enjoyed hot Irani chai with friends under the illuminated monument.",
        time: "23:30 - 03:00",
        location: "Charminar, Hyderabad",
        media: [
          {
            id: "hyd-1",
            url: "https://images.unsplash.com/photo-1578632767115-351597cf2477?q=80&w=800&auto=format&fit=crop",
            caption: "Charminar glowing at midnight",
            source: "Instagram Archive",
            timestamp: "2026-06-19 01:15"
          }
        ]
      }
    ]
  },
  {
    _id: "60a7e1f20260000000000004",
    title: "Surprise Birthday Bash 2026",
    subtitle: "Rooftop Party, Secret Cake, and Gifts",
    description: "Friends organized a surprise rooftop birthday party with fairy lights, homemade cake, and custom memory photo wall.",
    dateFormatted: "April 10, 2026",
    location: "Hyderabad, India",
    coverImage: "https://images.unsplash.com/photo-1530103862676-de8c9debad1d?q=80&w=1200&auto=format&fit=crop",
    mediaCount: 95,
    peopleIds: ["arjun", "rahul", "priya", "sneha"],
    memSpaceId: "personal",
    sources: [
      { name: "Google Photos", count: 60 },
      { name: "Friend Upload (Priya)", count: 35 }
    ],
    aiSummary: "Rooftop birthday surprise. Sneha baked chocolate cake, Arjun created the memory timeline wall. Unwrapped custom gifts.",
    timeline: [
      {
        title: "The Surprise Reveal",
        description: "Walked into the rooftop unaware, lights turned on with everyone shouting Happy Birthday!",
        time: "20:00 - 00:30",
        location: "Jubilee Hills Rooftop",
        media: [
          {
            id: "bday-1",
            url: "https://images.unsplash.com/photo-1530103862676-de8c9debad1d?q=80&w=800&auto=format&fit=crop",
            caption: "Blowing out candles under fairy lights",
            source: "Google Photos",
            timestamp: "2026-04-10 21:00"
          }
        ]
      }
    ]
  },
  {
    _id: "60a7e1f20260000000000005",
    title: "Warangal Fort & Laknavaram Trip",
    subtitle: "Monsoon Drive to Suspension Bridge & Historic Ruins",
    description: "Weekend road trip during peak monsoon to Warangal Thousand Pillar Temple, Kakatiya Fort, and Laknavaram Lake.",
    dateFormatted: "November 14–15, 2025",
    location: "Warangal, India",
    coverImage: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=1200&auto=format&fit=crop",
    mediaCount: 112,
    peopleIds: ["arjun", "vikram", "ananya"],
    memSpaceId: "family",
    sources: [
      { name: "Google Photos", count: 82 },
      { name: "Local Gallery", count: 30 }
    ],
    aiSummary: "Two-day heritage exploration in Warangal. Visited Kakatiya Arch, Thousand Pillar Temple, and took speed boat at Laknavaram Lake.",
    timeline: [
      {
        title: "Kakatiya Fort & Sunset at Arch",
        description: "Early morning drive from Hyderabad. Reached Warangal at 11 AM. Explored ancient stone architecture and fort grounds.",
        time: "07:00 - 19:00",
        location: "Warangal Fort",
        media: [
          {
            id: "warangal-1",
            url: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?q=80&w=800&auto=format&fit=crop",
            caption: "Historic stone pillars of Kakatiya reign",
            source: "Google Photos",
            timestamp: "2025-11-14 15:20"
          }
        ]
      }
    ]
  },
  {
    _id: "60a7e1f20260000000000006",
    title: "Vizag Beach & Araku Valley",
    subtitle: "Rishikonda Surf, Borra Caves & Coffee Plantations",
    description: "Scenic train journey through Eastern Ghats tunnels to Araku valley followed by sunrise at Rishikonda beach in Vizag.",
    dateFormatted: "September 5–8, 2025",
    location: "Vizag & Araku, India",
    coverImage: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?q=80&w=1200&auto=format&fit=crop",
    mediaCount: 310,
    peopleIds: ["arjun", "rahul", "priya", "sneha", "vikram", "ananya"],
    memSpaceId: "friends",
    sources: [
      { name: "Google Photos", count: 210 },
      { name: "Instagram Posts", count: 65 },
      { name: "GoPro Hero 11", count: 35 }
    ],
    aiSummary: "Coastal & hill station tour. Vistadome train ride through 58 tunnels to Araku. Bamboo chicken lunch and Rishikonda beach speed boat.",
    timeline: [
      {
        title: "Vistadome Train to Araku",
        description: "Boarded morning train with glass roof views of misty valleys and waterfalls.",
        time: "06:30 - 18:00",
        location: "Araku Valley",
        media: [
          {
            id: "vizag-1",
            url: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?q=80&w=800&auto=format&fit=crop",
            caption: "Rishikonda beach golden hour",
            source: "Google Photos",
            timestamp: "2025-09-07 18:10"
          }
        ]
      }
    ]
  }
];

export const seedUserData = async (userId) => {
  try {
    // 1. Check if user already has seeded data
    const existingMemories = await Memory.find({ userId });
    if (existingMemories.length > 0) {
      console.log(`User ${userId} already has memories. Skipping seed.`);
      return;
    }

    // 2. Generate new ObjectIds for the mock memories, and keep a map of original mock memory ID -> new ObjectId
    const memoryIdMap = {};
    const memoriesToSeed = MOCK_MEMORIES.map((m) => {
      const newId = new mongoose.Types.ObjectId();
      memoryIdMap[m._id] = newId.toString();
      return {
        ...m,
        _id: newId,
        userId,
      };
    });

    // 3. Seed People with updated sharedMemories references
    const peopleToSeed = MOCK_PEOPLE.map((p) => {
      const updatedSharedMemories = p.sharedMemories.map(oldId => memoryIdMap[oldId] || oldId);
      return {
        ...p,
        userId,
        sharedMemories: updatedSharedMemories,
      };
    });
    await Person.insertMany(peopleToSeed);

    // 4. Seed Places with updated memoryIds references
    const placesToSeed = MOCK_PLACES.map((p) => {
      const updatedMemoryIds = p.memoryIds.map(oldId => memoryIdMap[oldId] || oldId);
      return {
        ...p,
        userId,
        memoryIds: updatedMemoryIds,
      };
    });
    await Place.insertMany(placesToSeed);

    // 5. Insert Memories
    await Memory.insertMany(memoriesToSeed);
    console.log(`Successfully seeded user data for user: ${userId}`);

  } catch (error) {
    console.error("Failed to seed user data:", error);
    throw error;
  }
};
