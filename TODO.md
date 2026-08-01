# TODO List

## Code review suggestions - 2026-07-29

- [ ] **P0 - Replace the simulated Google sign-in endpoint with real OAuth token verification.** `POST /api/auth/google` trusts client-provided `name` and `email`, so anyone can request a JWT for an existing user's email address. Verify an ID token server-side (including issuer, audience, expiry, and email verification) before finding or creating a user.
- [ ] **P0 - Implement real MFA or remove the 2FA claim/UI.** The verification route accepts the fixed codes `123456` and `000000`, and the login route never requires a second factor. Use a vetted TOTP library, encrypt the secret at rest, validate time-based codes, add recovery codes/rate limits, and enforce MFA during login.
- [ ] **P1 - Prevent ownership changes through memory updates.** `PUT /api/memories/:id` passes `req.body` directly to the database/fallback record. A client can submit `userId` (and other server-managed fields) and change ownership. Whitelist editable fields, discard immutable fields, and apply the same policy to all update endpoints.
- [ ] **P1 - Escape and constrain search input before constructing `RegExp`.** `GET /api/search?q=` creates a regex from untrusted input. Invalid patterns return 500 responses and expensive patterns can consume CPU. Treat the query as literal text (escape metacharacters), trim it, and enforce a short maximum length.
- [ ] **P1 - Fix contributor invitations for default spaces.** The client falls back to `personal`, but default spaces are not stored in MongoDB or `fallbackMemSpaces`; `POST /api/memspaces/personal/invite` therefore returns 404. Model default-space contributors separately or make default spaces persistent per user.
- [ ] **P1 - Restore a clean lint gate.** `npm run lint` currently reports 15 errors: unused imports in `AddMemoryModal.jsx` and undefined Lucide icons in `PersonDetailPage.jsx`, `PlaceDetailPage.jsx`, `PlacesPage.jsx`, `ProfilePage.jsx`, and `SourcesPage.jsx`. Import the icons actually rendered and remove unused imports; run lint in CI before merges.
- [ ] **P2 - Guard browser storage parsing and centralize persistence.** Several startup paths call `JSON.parse(localStorage.getItem(...))` without recovery. A malformed or legacy value can crash the app. Add a safe parse helper with schema/default validation and route memory writes through the context/API rather than duplicating `custom_memories` writes across pages.
- [ ] **P2 - Treat local fallback storage as development-only.** The in-memory fallback silently activates when MongoDB is unavailable, losing users and memories on restart. Require an explicit development flag, expose fallback status in the health endpoint/logs, and fail closed in production.
- [ ] **P2 - Move authentication away from script-readable localStorage.** JWTs stored in `localStorage` are exposed to any successful XSS. Prefer short-lived access tokens with secure, `HttpOnly`, `SameSite` cookies (and CSRF protection), or document and harden the chosen token model.
- [ ] **P2 - Replace the default JWT secret in example configuration.** `server/.env.example` includes a usable-looking secret. Leave `JWT_SECRET` blank with generation instructions, validate required production settings at startup, and avoid exposing raw internal errors in API responses.
- [ ] **P3 - Add automated coverage for authorization and failure paths.** There are no test scripts. Add backend integration tests for cross-user access, malformed IDs/regexes, OAuth/MFA failures, and fallback behavior, plus frontend tests for protected-route expiry and local-storage recovery.

## Problems from the recording

- [ ] **P0 - Restore previously polished page rendering.** Login, Dashboard, and Landing pages are regressing compared with earlier versions. Audit recent global CSS, theme variables, and layout wrappers to make sure shared styling is not overriding page-specific layouts.
- [ ] **P0 - Make background usage consistent on every page.** Some pages still fall back to a plain cream background. Ensure each page loads its intended artwork from `src/assets` rather than inheriting a shared default.
- [ ] **P0 - Stabilize the dashboard sidebar layout.** Sidebar width and alignment should not shift between pages or during navigation. Keep the sidebar fixed so the content area does not drift horizontally.
- [ ] **P0 - Remove blank flashes during page transitions.** Pages briefly appear empty before rendering. Check for unnecessary remounts, delayed asset loading, or layout code that waits too long before showing content.
- [ ] **P1 - Normalize the dashboard top bar.** Search, notifications, and action button spacing should stay identical across dashboard pages.
- [ ] **P1 - Standardize dashboard card grids.** Card alignment, margins, and gutters should be consistent so the grids line up cleanly.
- [ ] **P1 - Reduce empty whitespace on dashboard pages.** Several views leave large unused areas near the bottom. Either add content or let the page end naturally.
- [ ] **P1 - Tighten the people/contributor cards layout.** Reduce the large gaps between contributor cards and make wrapping more consistent on narrower screens.
- [ ] **P1 - Rework the people filter/search block.** The filter area should feel visually connected to the dashboard search pattern.
- [ ] **P1 - Refine the places mind map.** The relationship graph needs better node spacing, connector styling, and shadows so it no longer reads like a placeholder.
- [ ] **P1 - Standardize the places destination cards.** Tighten spacing under the graph and make the card grid rhythm more even.
- [ ] **P1 - Expand the timeline vertically.** The timeline should use connected events and stronger visual continuity instead of large empty whitespace.
- [ ] **P1 - Unify the auth screens.** Login, Sign Up, and Forgot Password should share the same structure and only vary by background artwork.
- [ ] **P1 - Standardize auth logo sizing.** Make sure the logo renders at the same size and padding on all auth pages.
- [ ] **P1 - Correct landing page background positioning.** The hero background still needs tighter positioning/alignment, and the decorative elements should line up consistently across sections.
- [ ] **P1 - Normalize landing section spacing.** Vertical spacing between Landing, How It Works, About, and CTA sections should be consistent.
- [ ] **P1 - Standardize typography hierarchy.** Heading sizes and weights should match across the app instead of drifting slightly from page to page.
- [ ] **P1 - Standardize primary button styling.** Height, padding, and border radius should be the same across all primary buttons.
- [ ] **P1 - Preload heavy background and hero images.** Asset loading currently causes visible flashes, so the page should preload the key imagery.
- [ ] **P2 - Re-test responsive behavior at common zoom levels.** Verify 80%, 90%, 100%, 125%, and 150% zoom to catch clipping or layout shifts.

## Existing product backlog

- [ ] Replace hard-coded backend URLs with environment-driven config in `src/services/api.js`, `src/components/common/AddMemoryModal.jsx`, and `src/pages/SettingsPage.jsx`
- [ ] Convert local dev-only backend calls and invite simulation in `src/components/common/AddMemoryModal.jsx` into a shared API helper or feature-flagged mock mode
- [ ] Make server CORS origins and JWT secret configuration environment-driven rather than hard-coded defaults
- [ ] Make a NotificationsPage.jsx which will contain the contributor request show the request from other users and other notifications like request accepted denied memory video ready etc to the left of the top search box {Here's a much more complete and implementation-focused prompt:

---

# Notifications System Implementation

Implement a complete **Notifications** feature for MemoryWeaver.

## 1. Create a New Page

Create a new page:

```
NotificationsPage.jsx
```

This page should follow the same visual style as the rest of the dashboard, including:

* The existing warm cream background
* Glassmorphism cards
* Rounded corners
* Soft shadows
* Elegant spacing
* Smooth hover animations
* Responsive layout

Do **not** introduce a different design language.

---

# 2. Notification Button

Add a **Notifications** icon/button to the dashboard header.

### Placement

Place it **to the left of the existing search box** in the top navigation/header.

Example layout:

```
Welcome Back

                     [Notifications 🔔] [Search.............] [+ Add Memory]
```

Requirements:

* Use a Lucide React notification icon (`Bell`).
* Display an unread notification badge.
* Clicking it should navigate to `NotificationsPage.jsx`.
* Animate the badge when new notifications arrive.
* Show a subtle hover effect.

---

# 3. Notification Categories

The page should support multiple notification types.

## Contributor Requests

Display requests from other users wanting to collaborate on memories.

Each request should include:

* User profile picture
* User name
* Memory title
* Short message
* Timestamp

Actions:

* Accept
* Decline
* View Memory

Example:

```
John Carter wants to contribute to
"Goa Trip 2025"

[Accept]   [Decline]   [View]
```

---

## Memory Processing

Examples:

* Memory reconstruction completed
* AI story generated
* AI video generated
* Memory successfully restored
* Timeline updated

Example:

```
Your memory video for
"Goa Trip 2025"
is ready.

[View Video]
```

---

## Collaboration

Examples:

* Contributor request accepted
* Contributor request declined
* New contributor added
* Someone commented
* Someone edited a shared memory
* Shared memory updated

---

## AI Notifications

Examples:

* AI generated a better title
* AI detected duplicate memories
* AI found similar memories
* AI suggested merging memories
* AI created a story draft

---

## System Notifications

Examples:

* Backup completed
* Storage almost full
* New feature available
* Account security update

---

# 4. Notification Cards

Each notification should appear as a clean card containing:

* Icon
* Title
* Short description
* Timestamp
* Status indicator
* Action buttons (if applicable)

Different notification types should use appropriate Lucide icons.

Examples:

Bell

UsersRound

Sparkles

Image

Video

Clock3

ShieldCheck

CheckCircle

AlertCircle

BookOpen

---

# 5. Notification Filters

Add filtering options at the top.

Filters:

* All
* Unread
* Contributor Requests
* AI
* Collaboration
* System

Allow switching between filters without reloading the page.

---

# 6. Notification States

Support:

* Read
* Unread
* Archived

Unread notifications should:

* Have a subtle highlighted background.
* Display a colored indicator dot.
* Become read when opened.

---

# 7. Bulk Actions

Include:

* Mark All as Read
* Clear Read Notifications
* Delete Selected
* Archive Selected

---

# 8. Empty State

If there are no notifications, display a premium empty state.

Example:

```
🔔

You're all caught up.

No new notifications right now.
```

Include a subtle illustration or icon instead of leaving the page blank.

---

# 9. Responsiveness

The page should work seamlessly across:

* Desktop
* Tablet
* Mobile

Notification cards should stack naturally on smaller screens.

---

# 10. Animations

Add smooth animations for:

* Notification arrival
* Hover
* Accept/Decline actions
* Filter switching
* Mark as read
* Card removal

Use tasteful, subtle transitions that match the rest of MemoryWeaver.

---

# 11. Maintain Design Consistency

The Notifications page must feel like a natural extension of the existing MemoryWeaver dashboard.

Reuse the application's:

* Typography
* Color palette
* Icons
* Cards
* Button styles
* Shadows
* Border radius
* Spacing
* Animations

The final experience should feel polished and premium, similar to modern applications such as **Notion, Linear, Slack, and Discord**, while preserving MemoryWeaver's unique warm, elegant aesthetic.
}

