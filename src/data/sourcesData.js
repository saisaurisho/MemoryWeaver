import { Camera, Smartphone, Package, FileText, UsersRound } from "lucide-react";

// Sources Mock Data for MemoryWeaver

export const MOCK_SOURCES = [
  {
    id: "google_photos",
    name: "Google Photos",
    category: "Cloud Media",
    description: "Import photo libraries, geotags, faces, and album metadata directly.",
    icon: Camera,
    status: "Connected",
    connectedAccount: "user.memory@gmail.com",
    lastSynced: "2 hours ago",
    itemsSynced: 642,
    size: "4.2 GB",
    supportedTypes: ["JPG", "PNG", "MP4", "EXIF Metadata"],
    badgeColor: "success"
  },
  {
    id: "device_photos",
    name: "Device Photos",
    category: "Local Storage",
    description: "Direct folder import from phone, camera SD card, or computer drive.",
    icon: Smartphone,
    status: "Connected",
    connectedAccount: "Local Device Folder (/DCIM/Camera)",
    lastSynced: "Just now",
    itemsSynced: 157,
    size: "2.1 GB",
    supportedTypes: ["RAW", "JPEG", "HEIC", "MOV"],
    badgeColor: "success"
  },
  {
    id: "google_takeout",
    name: "Google Takeout ZIP",
    category: "ZIP Archive",
    description: "Ingest entire Google Takeout ZIP files. Extracts dates, camera descriptions, and metadata.",
    icon: Package,
    status: "Ready to Import",
    connectedAccount: "No ZIP uploaded yet",
    lastSynced: "Never",
    itemsSynced: 0,
    size: "0 MB",
    supportedTypes: ["ZIP", "JSON Metadata"],
    badgeColor: "warning"
  },
  {
    id: "documents_pdf",
    name: "Documents",
    category: "Files",
    description: "OCR flight tickets, hotel reservations, itineraries, and diary notes.",
    icon: FileText,
    status: "Ready to Import",
    connectedAccount: "PDF / Screenshots Storage",
    lastSynced: "3 days ago",
    itemsSynced: 28,
    size: "45 MB",
    supportedTypes: ["PDF", "PNG Screenshots", "Docs"],
    badgeColor: "warning"
  },
  {
    id: "invite_contributor",
    name: "Invite Contributor",
    category: "Collaboration",
    description: "Enable friends or family members to sync or upload memories to your timelines.",
    icon: UsersRound,
    status: "Not Connected",
    connectedAccount: "No contributors active",
    lastSynced: "Never",
    itemsSynced: 0,
    size: "0 MB",
    supportedTypes: ["Co-author access"],
    badgeColor: "neutral"
  }
];
