# MemoryWeaver Design Rules

**Status:** Current canonical UI/design rules  
**Product:** MemoryWeaver  
**Visual direction:** Premium memory workspace with warm glass surfaces, editorial typography, soft purple/lavender accents, and subtle ambient depth.

> This document supersedes older visual briefs that describe the original Ocean Blue / Living Threads palette. The current implementation has evolved into a warmer ivory + purple MemoryWeaver interface.

---

## 1. Product Feel

MemoryWeaver should feel like a **personal place for memories**, not a generic SaaS dashboard.

### Target qualities
- Warm
- Personal
- Calm
- Premium
- Editorial
- Softly intelligent
- Memory-centric
- Visually spacious

### Avoid
- Cyberpunk
- Hard neon
- Pure black UI
- Excessive gradients
- Generic AI-dashboard styling
- Overly dense data tables
- Loud animations
- Huge modal interfaces for simple actions

The UI should make the user's memories feel like the main content.

---

## 2. Core Visual Language

The current visual language is:

**Warm ivory background + translucent white surfaces + lavender/purple interaction states + deep indigo typography + soft ambient glow.**

The interface can use purple as the primary interaction color, but it should remain sophisticated rather than neon.

### Primary palette

| Token | Value | Usage |
|---|---|---|
| `--accent-primary` | `#7C3AED` | Main CTA, active states, important actions |
| `--accent-secondary` | `#8B5CF6` | Hover states, secondary accents |
| `--accent-soft` | `#F3E8FF` | Soft selected/active backgrounds |
| `--accent-border` | `#DDD0FF` | Lavender borders |
| `--ink-primary` | `#27244F` | Headings and important text |
| `--ink-secondary` | `#626487` | Body and supporting text |
| `--surface` | `rgba(255,255,255,0.82)` | Main cards |
| `--surface-solid` | `#FFFFFF` | Inputs/modals where needed |
| `--page-background` | `#F7F2EA` | Main page base |
| `--border-soft` | `#E8E1F2` | Low-contrast borders |
| `--success` | `#4D9B76` | Successful actions |
| `--warning` | `#C98A35` | Warnings |
| `--danger` | `#D65C69` | Destructive/error states |

Do not introduce unrelated bright colors just because a component needs differentiation.

---

## 3. Background

The background is part of MemoryWeaver's identity.

Use:
- warm ivory base
- extremely subtle lavender/cream ambient gradients
- existing approved background artwork where already present
- soft radial glow behind important areas
- low-opacity decorative thread/light elements

Do not:
- replace approved background assets
- use a flat gray SaaS background
- use pure black
- add strong moving background animations
- make decorative effects compete with memory content

Background effects should disappear visually when the user focuses on content.

---

## 4. Glass / Surface Rules

Cards should feel like **soft paper + glass**, not plastic.

### Cards
- White or translucent white surface
- `border: 1px solid var(--border-soft)`
- subtle shadow
- generous internal spacing
- 16–24px radius depending on component size
- backdrop blur only when it improves layering

### Avoid
- thick borders
- heavy drop shadows
- excessive inner shadows
- every element becoming a floating card

Use hierarchy:
1. page background
2. major surface
3. content
4. controls
5. micro-interactions

---

## 5. Typography

Use the existing editorial hierarchy consistently.

### Headings
- Serif/editorial display style
- Deep indigo
- Strong but not oversized
- Generous whitespace

### Body
- Clean sans-serif
- Comfortable line height
- Secondary text should remain readable

### UI
- Compact sans-serif
- Medium weight for controls
- Avoid all-caps except for small category labels

Do not mix many font families.

---

## 6. Buttons

There are four canonical variants:

### Primary
For the main action of a section.

Examples:
- Add Memory
- Create Memory
- Save
- Ask AI
- Import

Visual:
- Purple filled
- White text
- soft purple shadow
- 12–16px radius

### Secondary
For important but non-primary actions.

Examples:
- Cancel
- View All
- Select Multiple

### Ghost
For low-emphasis actions.

Examples:
- Close
- Back
- minor filters

### Danger
For destructive actions.

Examples:
- Delete Memory
- Delete MemSpace
- Delete Account

Every button must support:
- default
- hover
- active
- focus
- disabled
- loading

---

## 7. Main CTA Rule

The primary action should visually dominate the section.

For the dashboard empty state:
- the **Add Memory / Create Memory CTA is the hero action**
- it should be large enough to be immediately discoverable
- supporting text should not overpower it
- secondary statistics should never visually compete with the CTA

Do not turn a primary CTA into a small text link.

---

## 8. Dashboard Layout Rules

The dashboard should prioritize creation and memory discovery.

### Current structure
- Main creation/hero area
- Stories/In Progress area
- Overview/statistics area
- Recent Memories

### Stories + Overview
When shown side by side:
- **Stories/In Progress stays on the left**
- **Overview/statistics stays on the right**
- Stories should receive the larger visual footprint
- Statistics should be compact and scannable

If there are no stories:
- show an intentional empty state
- include a useful CTA
- do not leave a large unexplained blank panel

---

## 9. Recent Memories

Recent Memories must support both states.

### Populated state
Show:
- strong memory cover
- source indicator when useful
- media count
- memory title
- metadata
- favorite state
- contextual actions

### Empty state
Never render an empty card grid with nothing inside.

Use:
- memory-oriented icon/illustration
- clear title
- short explanation
- large primary CTA: **Add Memory**
- optional import CTA when relevant

Example:

**No memories yet**  
Start preserving your first moment in this MemSpace.

`+ Add Memory`

---

## 10. Memory Cover Tile Rules

The cover is the visual identity of a memory.

### Cover hierarchy
1. Media image
2. readable visual treatment
3. source/media badges
4. contextual overlays
5. metadata
6. actions

### Cover behavior
- Use the best available media as the cover.
- Preserve the selected/custom cover when one exists.
- Use `object-fit: cover`.
- Avoid excessive text over the image.
- Maintain consistent aspect ratio across grids.
- Add a subtle gradient overlay only when needed for readability.
- Keep badges compact and positioned consistently.
- Media count should remain visible without dominating the image.

### Cover fallback
If no usable media exists:
- use a designed MemoryWeaver fallback
- do not show broken image icons
- do not invent a fake photo

### Hover
On hover:
- slight elevation
- subtle image scale
- actions become clearer
- no dramatic zoom or glow

---

## 11. Create Memory / Upload Flow

The upload flow is intentionally **one clear step**, not an unnecessary multi-step wizard.

The user should be able to:
1. provide memory details
2. add/import media
3. review the selected media
4. create the memory

Do not split a simple creation flow into multiple screens unless the product genuinely requires it.

### Media area
- Drag & drop
- Browse
- Import from supported source
- Actual media previews
- Clear remove/reorder controls where supported

### Important
Previews are functional and should remain real previews. Do not replace them with placeholder icons.

The memory cover should also reflect the selected/working media.

---

## 12. Search / Command Palette

`Ctrl + K` and clicking the global search field should open a MemoryWeaver command/search surface.

### Visual rules
- dark indigo/lavender search surface
- strong background blur behind the modal
- subtle purple border
- rounded corners
- compact centered layout
- search field is the visual anchor

### Search states
1. Empty
2. Typing
3. Results
4. No results
5. Loading/error when applicable

### Result groups
Search can expose:
- Memories
- Places
- People
- Events
- Tags

Results should be compact and scannable.

Do not let result rows become giant cards.

---

## 13. Modal Rules

Modals should feel like a focused layer over the current page.

### Backdrop
- strong blur
- dark translucent indigo/neutral overlay
- enough contrast to separate foreground from background
- preserve a hint of the page underneath

### Modal
- white/glass surface for normal forms
- deep indigo surface where a command palette/search experience benefits from it
- rounded corners
- clear close control
- internal scrolling when necessary

Never make a modal larger than needed.

---

## 14. Toast / Alert System

Use a **single global toast system**.

Position:
- bottom-right on desktop
- bottom-center/near-bottom with safe margins on mobile

Style:
- compact
- rounded
- glass/white surface
- soft shadow
- small icon
- short message
- close button
- subtle purple visual identity

### Types
- Success
- Error
- Warning
- Info

### Examples
- `Memory created successfully`
- `Memory deleted successfully`
- `Memory updated successfully`
- `Cover updated`
- `Memory archived`
- `Added to favorites`
- `Upload failed`
- `Profile updated`
- `Friend request sent`

Toasts:
- disappear automatically after roughly 3–4 seconds
- must not block the page
- may stack/queue neatly
- must not replace confirmation dialogs for destructive actions

---

## 15. Destructive Actions

Deleting a memory, MemSpace, account, etc. requires confirmation.

Correct pattern:

**Delete → Confirmation → API action → UI update → Success toast**

Never:

**Delete → browser alert**

Never use a toast as the only protection against destructive actions.

---

## 16. Empty / Loading / Error States

Every data-driven page needs intentional states where applicable:

- Loading
- Populated
- Empty
- Error
- Retry

### Empty state recipe
- meaningful icon/illustration
- title
- concise explanation
- primary CTA
- optional secondary CTA

### Loading copy
Prefer memory-oriented language:
- Gathering memories...
- Finding connections...
- Understanding your memories...
- Finding places...
- Writing your story...
- Creating your film...

Avoid generic endless spinners where a contextual state can be shown.

---

## 17. Icons

Use one consistent icon family and stroke weight.

Icons should:
- be simple
- remain readable at small sizes
- support the meaning of the action
- use the purple/indigo visual system

Do not mix random icon libraries.

---

## 18. Animation

Animation should make MemoryWeaver feel alive without making it noisy.

Preferred:
- 150–300ms UI transitions
- soft fade/translate
- subtle card lift
- restrained image scale
- smooth modal entrance
- gentle toast entrance

Avoid:
- bouncing UI
- aggressive spring effects
- constant background movement
- large scale transitions
- animations that delay task completion

Respect `prefers-reduced-motion`.

---

## 19. Accessibility

Every interactive component must have:
- visible keyboard focus
- keyboard operation
- accessible label/name
- readable contrast
- disabled state where applicable
- appropriate ARIA semantics when necessary

Keyboard requirements include:
- `Ctrl + K` for search
- `Escape` to close overlays/modals
- `Tab` navigation
- logical focus order

---

## 20. Responsive Rules

Desktop:
- preserve the spacious editorial layout
- use side-by-side sections when there is enough width

Tablet:
- reduce columns intelligently
- preserve hierarchy

Mobile:
- stack content
- keep primary CTA prominent
- keep toasts within safe margins
- make modals viewport-safe
- prevent horizontal scrolling

Never solve responsive issues with:
- `zoom`
- `transform: scale()`
- negative-margin hacks
- arbitrary fixed page heights

---

## 21. Data Integrity Rule

The UI must never invent user-generated data.

If the backend returns:
- zero memories → show empty state
- zero people → show empty state
- zero places → show empty state
- zero stories → show empty state

Static UI copy and illustrations are allowed.

Fake memories, people, places, statistics, notifications, or search results are not.

---

## 22. MemSpace Rule

The active MemSpace is a real data boundary.

Switching MemSpace must update:
- dashboard
- memories
- timeline
- people
- places
- search
- statistics
- stories
- related data

Never merely change the displayed MemSpace name while keeping data from the previous space.

---

## 24. Document, Citation & RAG Surfaces

The Ask MemoryWeaver workspace introduces document cards and citation chips:

### Citations
- **Style**: Compact pills with subtle lavender or gray background.
- **Icon**: Small document icon (`FileText`) for document sources; bookmark icon (`Bookmark`) for memory sources.
- **Typography**: Small sans-serif (`0.8rem`), semi-bold title, muted page/date indicators.
- **Interaction**: Clickable jump or highlight where applicable; subtle border color change on hover.

### Document Cards & Status Badges
- **Status Badges**:
  - `Ready`: Soft green background (`#E6F4EA`), dark green text (`#137333`).
  - `Processing`: Soft lavender background (`#F3E8FF`), purple text (`#7C3AED`) with subtle pulse animation.
  - `Failed`: Soft amber/rose background (`#FCE8E6`), red text (`#C5221F`).
- **Retry Action**: Compact button alongside failed documents; never blocks other interactions.

---

## 25. Face Clusters & People Surfaces

- **Face Crop Avatars**: Circular frames showing the InsightFace bounding-box crop with a subtle border.
- **Cluster Badges**: Show total face occurrences (e.g. `12 photos`).
- **Unidentified Indicator**: Subtle dashed border or neutral pill (`Unidentified`) prompting user action.
- **Hover**: Lifts the card slightly, showing an "Identify" quick action.

---

## 26. Social & Friendship Interaction States

Bilateral social buttons must reflect consistent states:
- `Add Friend`: Filled purple primary button.
- `Pending Request`: Outlined button with neutral text and clock icon; hover reveals "Cancel Request".
- `Incoming Request`: Paired "Accept" (primary) and "Decline" (ghost/danger) buttons.
- `Friends`: Subtle soft green/purple outlined chip; hover allows access to unfriend options.

---

## 27. Voice Recording & Dictation States

- **Default**: Circular microphone icon in input actions bar.
- **Recording**: Pulsing red glow (`#EF4444`) with elapsed recording timer (`0:04`).
- **Processing**: Rotating subtle spinner with "Transcribing..." micro-copy.
- **Transition**: Smoothly populates transcription into the text area without page jump.

---

## 28. Final Design Principle

When deciding between two UI options, choose the one that makes the user think:

> **"This is my place for memories."**

not:

> **"This is another AI dashboard."**

Memory content always wins over decorative UI.

