// Sources Mock Data for MemoryWeaver

export const MOCK_SOURCES = [
  {
    id: "google_photos",
    name: "Google Photos",
    category: "Cloud Media",
    description: "Import photo libraries, geotags, faces, and album metadata directly.",
    icon: "📸",
    status: "Connected",
    connectedAccount: "user.memory@gmail.com",
    lastSynced: "2 hours ago",
    itemsSynced: 642,
    size: "4.2 GB",
    supportedTypes: ["JPG", "PNG", "MP4", "EXIF Metadata"],
    badgeColor: "success"
  },
  {
    id: "instagram_archive",
    name: "Instagram Data Export",
    category: "Social Platform",
    description: "Upload official Instagram ZIP export containing posts, stories, captions & timestamps.",
    icon: "📷",
    status: "Connected",
    connectedAccount: "@memory.weaver_user",
    lastSynced: "1 day ago",
    itemsSynced: 184,
    size: "850 MB",
    supportedTypes: ["JSON Archive", "Posts", "Stories", "Captions"],
    badgeColor: "success"
  },
  {
    id: "snapchat_mydata",
    name: "Snapchat 'My Data'",
    category: "Social Platform",
    description: "Parse Snapchat Memories ZIP for dates, geofilters, and snaps.",
    icon: "👻",
    status: "Ready to Import",
    connectedAccount: "Not linked",
    lastSynced: "Never",
    itemsSynced: 0,
    size: "0 MB",
    supportedTypes: ["Memories HTML/ZIP", "Overlay text"],
    badgeColor: "warning"
  },
  {
    id: "local_gallery",
    name: "Device & Phone Gallery",
    category: "Local Storage",
    description: "Direct folder import from phone, camera SD card, or computer drive.",
    icon: "📱",
    status: "Connected",
    connectedAccount: "Local Device Folder (/DCIM/Camera)",
    lastSynced: "Just now",
    itemsSynced: 157,
    size: "2.1 GB",
    supportedTypes: ["RAW", "JPEG", "HEIC", "MOV"],
    badgeColor: "success"
  },
  {
    id: "chat_exports",
    name: "Chat & Message Exports",
    category: "Messaging",
    description: "Import WhatsApp / Telegram text exports to correlate chat context with photos.",
    icon: "💬",
    status: "Not Connected",
    connectedAccount: "No chats uploaded",
    lastSynced: "Never",
    itemsSynced: 0,
    size: "0 MB",
    supportedTypes: ["TXT", "ZIP", "Media Attachments"],
    badgeColor: "neutral"
  },
  {
    id: "documents_pdf",
    name: "Documents & Tickets",
    category: "Documents",
    description: "OCR flight tickets, hotel reservations, itineraries, and diary notes.",
    icon: "📄",
    status: "Ready to Import",
    connectedAccount: "PDF / Screenshots Storage",
    lastSynced: "3 days ago",
    itemsSynced: 28,
    size: "45 MB",
    supportedTypes: ["PDF", "PNG Screenshots", "Docs"],
    badgeColor: "warning"
  }
];
