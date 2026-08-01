import { UserRound, Home, UsersRound, Briefcase } from "lucide-react";

// Mock MemSpaces definitions with preset metadata association filters
export const DEFAULT_MEM_SPACES = [
  {
    id: "personal",
    name: "Personal",
    description: "Private diaries, self reflection, and solo excursions.",
    icon: UserRound,
    tags: ["Personal", "Self", "Solo"]
  },
  {
    id: "family",
    name: "Family",
    description: "Moments shared with family members, home celebrations, and reunions.",
    icon: Home,
    tags: ["Family", "Reunion", "Home"]
  },
  {
    id: "friends",
    name: "Friends",
    description: "Group trips, late-night cafe sessions, and festivals.",
    icon: UsersRound,
    tags: ["Friends", "Trip", "Beach", "Festival"]
  },
  {
    id: "work",
    name: "Work",
    description: "Office milestones, travel logistics, and formal professional events.",
    icon: Briefcase,
    tags: ["Work", "Milestone", "Conference", "Office"]
  }
];
