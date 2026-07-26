# =====================================================
# MEMORYWEAVER PROJECT RULES
# =====================================================

These rules apply to the entire project.

Unless explicitly instructed, these rules should never be violated.

# =====================================================
# PROJECT VISION
# =====================================================

MemoryWeaver is a personal memory operating system.

It is NOT:

• A gallery application
• A cloud storage application
• A social media platform
• A professional dashboard

It should feel emotional, nostalgic, personal and beautiful while still remaining modern.

The application helps users collect, organize, connect and rediscover memories.

# =====================================================
# DESIGN LANGUAGE
# =====================================================

Default design language should feel like:

• Memories
• Photo Albums
• Scrapbooks
• Journals
• Film Photography
• Warm Minimalism

Avoid making the default experience look like:

• Sci-Fi
• Hacker
• Cyberpunk
• Enterprise Dashboard

Those should instead exist as optional themes.

# =====================================================
# THEMES
# =====================================================

Built-in themes:

• Memory (Default)
• Professional
• Sci-Fi
• Dark
• Light

Every built-in theme should already contain a complete color palette.

Custom Themes should allow:

• Background color
• Surface color
• Primary color
• Accent color
• Text colors

Users should be able to save and reuse custom palettes.

# =====================================================
# MEMSPACES
# =====================================================

The application revolves around MemSpaces.

Examples:

• Family
• Friends
• Personal
• Work

Every memory belongs to exactly one MemSpace.

All application pages should always operate on the currently selected MemSpace unless explicitly searching across all MemSpaces.

# =====================================================
# UI PRINCIPLES
# =====================================================

The interface should always be:

• Clean
• Minimal
• Spacious
• Responsive
• Accessible

Avoid clutter.

Prefer progressive disclosure over showing every option at once.

# =====================================================
# RESPONSIVENESS
# =====================================================

Every page should support:

Desktop

Tablet

Mobile

No horizontal scrolling.

No overlapping elements.

# =====================================================
# COMPONENTS
# =====================================================

Prefer reusable components.

Avoid duplicate code.

Create reusable components whenever similar UI appears more than once.

Examples:

Button

Input

Modal

Card

Badge

Dropdown

Search Bar

Empty State

Toast

# =====================================================
# ANIMATIONS
# =====================================================

Animations should be subtle.

Allowed:

• Fade
• Scale
• Slide
• Hover Elevation

Avoid:

• Excessive rotations
• Flashing
• Long animations

# =====================================================
# ICONS
# =====================================================

Use one icon library consistently.

Recommended:

Lucide React

Avoid mixing multiple icon libraries.

# =====================================================
# TYPOGRAPHY
# =====================================================

Maintain consistent typography hierarchy.

Pages should follow:

Page Title

↓

Section Title

↓

Card Title

↓

Body

↓

Caption

Avoid random font sizes.

# =====================================================
# COLORS
# =====================================================

Text should always pass accessibility contrast.

No unreadable text.

Hover states should remain readable.

Disabled states should remain distinguishable.

# =====================================================
# IMAGES
# =====================================================

Images should:

• Lazy load
• Preserve aspect ratio
• Support lightbox viewing
• Display placeholders while loading

# =====================================================
# NAVIGATION
# =====================================================

Navigation should always be predictable.

Sidebar should:

• Highlight active page
• Highlight current MemSpace
• Remember expanded sections

# =====================================================
# SEARCH
# =====================================================

Searching should eventually support:

• Memories
• People
• Places
• Events
• Albums

Search UI should remain consistent across the application.

# =====================================================
# SETTINGS
# =====================================================

Settings should contain only application preferences.

Profile editing belongs to Profile.

MemSpace management belongs to MemSpaces.

# =====================================================
# MVP SCOPE
# =====================================================

Current MVP focuses on:

• Device Photos
• Google Takeout ZIP
• Google Photos (placeholder)
• Manual Memory Creation

Do NOT implement:

• Instagram
• Snapchat
• Chat exports
• Ticket exports
• Social media synchronization

until explicitly requested.

# =====================================================
# DATA
# =====================================================

Frontend should use mock data until backend endpoints replace them.

Avoid hardcoding values directly inside components.

Use centralized mock data files.

# =====================================================
# CODE STYLE
# =====================================================

Prefer:

Small Components

Readable Code

Meaningful Names

Reusable Logic

Avoid:

Huge Components

Duplicate Logic

Magic Numbers

Unused Files

# =====================================================
# FUTURE FEATURES
# =====================================================

The project should be designed so future additions do not require major rewrites.

Examples:

• AI Retrieval

• Graph-RAG

• Embeddings

• Google APIs

• Collaboration

• Shared Memories

• Calendar Integration

• Maps

• Notifications

• Command Palette

These should plug into the existing architecture naturally.

# =====================================================
# FINAL GOAL
# =====================================================

The final product should feel like:

Google Photos
+
Apple Photos
+
Notion
+
A Personal Journal
+
AI Memory Assistant

without copying any of them.

MemoryWeaver should have its own identity.
