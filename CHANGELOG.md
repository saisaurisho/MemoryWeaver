# CHANGELOG

## v0.4.0

### Added
- MemSpaces
- Sidebar switcher
- Theme selector
- Memory import flow

### Improved
- Landing page (removed conversation references to align with MVP)
- Timeline grouping
- Sources page

### Removed
- Instagram mentions
- Snapchat mentions
- Workspace concept
- Settings Profile & Workspace options

---

## v0.5.0

### Added
- Google Takeout ZIP import
- Notifications
- Command Palette

---

## v0.6.0

### Added
- Manual Memory Creation form fields (Album, Event, People tags, Custom tags, Image URL)
- Mandatory MemSpace designation for manual memory creation
- Memories Page Grid / List layout switcher
- Memories Page Sort by Date configurations
- Memories Page Favorites & Archives collection filters
- Multi-select bulk archive / delete toolbar functions
- Share catalog simulation button

---

## v0.7.0

### Added
- Built-in theme presets (Memory (Default), Professional, Sci-Fi, Pure Dark, Elegant Light)
- Dynamic interactive Custom Theme Builder (allowing user to select custom background, card, text, and accent colors)
- Dynamic Contextual AI Suggestions engine in "Ask Your Memories" (adapting automatically to the selected MemSpace, tagged people, locations, and tags)
- Full CRUD Memories REST API endpoints (`/api/memories`) mapped to Mongoose/MongoDB with in-memory fallbacks
- Collaborative MemSpace CRUD API (`/api/memspaces`) for workspace segmentation
- Automated Memory Import validation, metadata extraction, and storage pipeline backend (`/api/imports/upload`)
- Unified backend query and Search API (`/api/search`) across memories, tags, people, and locations
- Persistent Notification API (`/api/notifications`) supporting read indicators and deletions
- Enforced frontend route protection using `<ProtectedRoute>` to prevent unauthenticated access to internal pages
- Interactive Map Widget on the Places page displaying geographical pins and memory filtering overlays
- Front-to-back Two-Factor Authentication (2FA) support including code setup, verification interface, and database secrets storage
- Cross-MemSpace actions supporting moving memories between spaces, merging spaces, and searching across all spaces
- Collaboration panels for inviting email contributors, managing active shared space lists, and requesting media access from authors
- Smart Dashboard highlights incorporating On-this-day Anniversaries, sentiment highlights, and an AI Typewriter Story Generator

### Improved
- Theme accessibility and readability polish (improved contrast, active/disabled inputs representation, dynamic buttons hover feedback)
- Redesigned "Add Memory" input form to feature a dynamic tabular row layout for easily tagging friends and contributor emails row-by-row, replacing crowded, hard-to-navigate text inputs.
- Removed user profile credentials card from the bottom of the navigation sidebar entirely.
- Improved sidebar switcher to render MemSpaces as unified sidebar buttons, blending naturally with page navigation items.
- Aligned all four dashboard overview metrics cards (Collections, Sources, People, and Places) into a 2x2 grid on the left side of the dashboard, and placed the Connected Sources list on the right side.
- Made the sidebar scrollable (`overflow-y: auto`) to ensure settings and other items remain accessible on constrained screen heights.
- Removed the happiest sentiment insights box and anniversary highlight cards from the main Dashboard.
- Relocated the AI Story Generator widget from the main Dashboard page to the "Ask Memories" page.

