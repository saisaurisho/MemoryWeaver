# MemoryWeaver Design Rules

## Purpose

This document defines the visual rules for the MemoryWeaver frontend.

Every frontend implementation must follow these rules unless explicitly instructed otherwise.

---

# Source of Truth

The folder

reference images/

contains the approved UI designs.

These images are the ONLY source of truth for the frontend.

Whenever there is a conflict between

- implementation
- previous code
- assumptions
- this document

the reference images take precedence.

---

# Design Philosophy

MemoryWeaver is NOT

- a dashboard
- a developer tool
- a cyberpunk UI
- a blockchain product
- a SaaS admin panel

MemoryWeaver is an emotional AI product.

The experience should feel

- calm
- elegant
- premium
- human
- warm
- organic

Design inspiration

- Apple
- Linear
- Notion
- Raycast
- Arc Browser

NOT

- gaming UI
- neon cyberpunk
- glass overload
- futuristic dashboards

---

# Theme

Living Threads

The interface should communicate

"memories naturally weaving together."

Avoid anything that looks mechanical or technical.

---

# Color Palette

Do NOT invent colors.

Extract colors directly from the supplied reference images.

Use the images as the design system.

Never approximate colors when they can be sampled from the reference.

---

# Background

Use

- warm ivory
- subtle paper texture
- soft radial golden illumination
- delicate gradients
- minimal visual noise

Avoid

- dark backgrounds
- flat white
- harsh gradients
- visible repeating textures

---

# Glass Effects

Glass components should match the reference images.

Use

- soft translucency
- subtle blur
- gentle shadows
- thin borders

Do not exaggerate glassmorphism.

---

# Typography

Typography must visually match the reference.

Maintain

- font hierarchy
- line height
- spacing
- alignment
- letter spacing

Do not substitute fonts.

Do not change sizing hierarchy.

---

# Layout

The supplied screenshots define

- spacing
- margins
- padding
- section height
- alignment
- positioning

Do not redesign layouts.

Do not rearrange sections.

---

# Illustrations

The generated illustrations already exist.

Use them directly.

Never recreate them with

- CSS
- SVG
- HTML

Maintain

- aspect ratio
- quality
- proportions

Do not crop them.

Do not redraw them.

---

# Hero Section

Must match the approved hero reference.

Contains

- floating glass navbar
- hero illustration
- heading
- buttons
- trusted-by section
- scroll indicator

Do not redesign.

---

# About Section

Use the approved illustration.

Only show the current MVP.

Current MVP includes

- Google Photos
- Device Gallery
- Albums
- Metadata
- Faces
- Timeline
- Memory Collections

Do NOT show

- Instagram
- Snapchat
- Documents
- PDFs
- Tickets
- QR Codes
- Chat exports
- Email

---

# Animations

Animations should be subtle.

Allowed

- fade
- float
- shimmer
- thread movement

Avoid

- bouncing
- spinning
- exaggerated scaling
- flashy transitions

---

# Components

Prefer reusable components.

Avoid duplication.

However,

do NOT refactor existing code unless explicitly requested.

Current priority is completing the frontend.

---

# Responsiveness

Desktop first.

Target

1920×1080

After desktop is complete,

adapt for

- tablet
- mobile

without changing the visual language.

---

# Development Priority

Current project phase

Frontend Completion

Priority

1. Landing Page
2. Authentication
3. Dashboard
4. Upload Flow
5. Timeline
6. Collections
7. Search
8. Settings

Do not spend time on major refactoring until the frontend is complete.

---

# Implementation Rules

Before implementing any section

1. Read PROJECT_CONTEXT.md
2. Read PROJECT_RULES.md
3. Read this document
4. Open the corresponding reference image
5. Implement that section only
6. Match the reference as closely as possible

---

# Important

This project aims for visual fidelity.

Do NOT

- redesign
- modernize
- simplify
- invent UI
- improve layouts
- replace illustrations

If unsure,

follow the reference images.