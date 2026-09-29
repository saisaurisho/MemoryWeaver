# MemoryWeaver UI / UX README

**Status**: Authoritative Frontend Implementation & UX Contract  
**Design Companion**: Complements `DESIGN_RULES.md`

---

## 1. Page-Level Hierarchy

Every page should communicate a clear visual hierarchy:
**Page identity → primary task → supporting information → secondary actions**

Do not give every element the same visual weight.

---

## 2. Dashboard Experience

### Primary Area
The creation and empty-state experience makes **Add Memory / Create Memory** the dominant hero action.

### Stories / In Progress
- Positioned on the left when paired with the Overview card on desktop.
- Allocated a larger visual footprint than statistics.
- Displays an intentional empty state if no story or processing item is active.

### Overview
- Positioned on the right side of Stories.
- Compact four-card layout showing total memories, photos, tagged people, and active MemSpace.
- Statistics support memory discovery rather than becoming a dense analytics dashboard.

### Recent Memories
- Full-width grid beneath upper dashboard cards.
- Displays high-resolution memory covers, media count badges, and dates.
- Secondary "View all" link in the section header.
- Designed empty state when the space has zero memories.

---

## 3. Memory Grid & Cards

Each memory tile communicates:
**What is it? → Where did it come from? → How much media? → What can I do with it?**

### Card Structure
- Aspect-ratio locked cover image (`object-fit: cover`).
- Top badges: media count badge and source indicator (`device`, `google-photos`, `google-drive`).
- Headline title with deep indigo typography.
- Subhead / date / location row.
- Hover action overlay: Favorite button, privacy access manager, and contextual menu (Edit, Archive, Delete).

---

## 4. Memory Cover Fallbacks & Interactions

- **Preferred**: Highest aesthetic-scoring photo or video poster.
- **Fallback**: Designed MemoryWeaver branded visual gradient fallback; never a broken image icon or random stock photo.
- **Hover**: Subtle elevation and gentle zoom (1.02x); actions become prominent.

---

## 5. One-Step Create Memory Flow

Creation remains a unified single step:
- **Details**: Title, date, description, location, tags, and tagged people.
- **Media**: Drag-and-drop zone, file browser, Google Drive picker, and Google Photos picker.
- **Live Previews**: Removable thumbnail preview row with cover selection badge.
- **Feedback**: Submission disables the button, displays a loading spinner, updates UI immediately upon success, and triggers a success toast.

---

## 6. Global Search & Command Palette (`Ctrl + K`)

- **Trigger**: Search field in Topbar or `Ctrl + K` / `Cmd + K` keybinding.
- **Surface**: Dark indigo translucent modal with frosted backdrop blur.
- **Results**: Grouped into Memories, Places, People, and Tags.
- **Keyboard Navigation**: `ArrowUp` / `ArrowDown` to navigate, `Enter` to open, `Escape` to close.
- **Empty State**: Clear instructions and "No results found" feedback when queries yield no matches.

---

## 7. Global Toast Notification System

One global toast provider (`ToastContext`):
- **Desktop**: Compact card anchored to the bottom-right.
- **Mobile**: Anchored to bottom-center with safe margins.
- **Timing**: Auto-dismisses after ~3.5 seconds; includes manual close button.
- **Variants**: Success (green accent), Error (red accent), Warning (amber accent), Info (purple accent).
- **Rule**: Destructive actions must never rely solely on a toast; they require prior confirmation.

---

## 8. Ask MemoryWeaver & AI Workspace UX

The AI conversational workspace answers natural language questions grounded in personal memories and documents:

### Layout
- Central conversational feed with conversational bubbles.
- Persistent bottom input bar with speech-to-text mic, file attachment picker, and send button.
- Top context bar displaying active MemSpace scope and attached document filter chip.

### Source & Citation Cards
- **Grounded Responses**: Displays verified citation pills directly underneath answers.
- **Document Citations**: Shows document icon, file name, and exact page span (`Trail_Map.pdf • Pages 1-2`).
- **Memory Citations**: Shows bookmark icon, memory title, formatted date, location, and match type (`entity_match`, `temporal_filter`).
- **Honest No-Context**: When evidence is missing, clearly indicates: *"I couldn't find enough information in your memories or documents to answer that."*
- **Provider Status**: Safe indicator chip displays active model status (`Local Ollama: llama3` or `OpenAI: gpt-4o`).

---

## 9. People & Face Cluster Identification UX

- **Gallery View**: Grid of identified people alongside AI-discovered face clusters (`GET /api/people/faces`).
- **Cluster Card**: Circular face crop from InsightFace detection, face occurrence count, and memory count badge.
- **Identification Modal**: Clicking an unidentified cluster opens a dialog to assign a name, relationship, and notes. Upon save, updates all associated memory tags and changes the badge to "Identified".

---

## 10. Friendship & Social Management UX

- **Friend Action Button**:
  - `Add Friend`: Purple primary button.
  - `Request Sent`: Subtle outlined button with pending clock icon; clicking allows canceling request.
  - `Accept / Reject`: Split button row for incoming requests.
  - `Friends`: Outlined status with dropdown to unfriend.
- **Friends Directory**: Cards display avatar, user handle, total photos count, total albums count, and date of most recent shared memory.
- **Privacy Access Selector**: Memory detail view includes an access management modal allowing users to exclude specific friends from viewing private memories.

---

## 11. Documents Filter & Document Card UX

- **Filter Tab**: Memories page includes a "Documents" tab alongside Photos and Videos.
- **Document Card**: Displays document type badge (PDF, DOCX, XLSX), file size, page count, and chunk count.
- **Status Indicators**:
  - `Ready`: Green subtle badge.
  - `Processing`: Pulsing lavender badge with extraction stage.
  - `Failed`: Amber badge with a "Retry" button that triggers atomic recovery.
- **Attachment Picker (`DocumentSourcePicker`)**: Distinguishes device file upload from Google Drive import.

---

## 12. Voice Dictation UX

- **Dictation Button**: Microphone icon in the Ask input bar and Memory creation form.
- **Active State**: Pulsing red indicator with elapsed recording timer.
- **Feedback**: Immediate speech-to-text transcription populates the input field seamlessly.

---

## 13. Visual Consistency Checklist

Before concluding work on any frontend component, verify:
- [ ] Correct ivory + purple color tokens used.
- [ ] 12–24px border radiuses applied consistently.
- [ ] Serif display typography for major headers; sans-serif for UI.
- [ ] Complete UI state support: Loading, Populated, Empty, Error.
- [ ] Hover, active, and visible keyboard focus states.
- [ ] Responsive behavior checked on desktop, tablet, and mobile.
- [ ] Zero simulated or fake user data rendered.
- [ ] Meaningful mutations trigger global toast feedback.
