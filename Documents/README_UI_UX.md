# MemoryWeaver UI / UX README

This document is the implementation-facing companion to `DESIGN_RULES.md`.

Use it when building or modifying frontend components.

---

## 1. Page-Level Hierarchy

Every page should communicate a clear hierarchy:

**Page identity → primary task → supporting information → secondary actions**

Do not give every element the same visual weight.

---

## 2. Dashboard

### Primary area
The creation/empty-state experience should make **Add Memory / Create Memory** the dominant action.

### Stories / In Progress
- Left side when paired with Overview.
- Larger visual footprint.
- Show meaningful empty state if nothing is active.

### Overview
- Right side of Stories/In Progress.
- Compact statistics.
- Four-card style is acceptable where space permits.
- Statistics should support the dashboard rather than become the dashboard.

### Recent Memories
- Full-width section beneath the upper dashboard content.
- Strong memory covers.
- `View all` as a secondary action.
- Empty state required when there are zero memories.

---

## 3. Memory Grid

Each memory tile should communicate:

**What is it? → Where did it come from? → How much media? → What can I do with it?**

Recommended structure:

- Cover image
- Source/location badge
- Media count
- Memory status/category
- Title
- Supporting metadata
- Favorite action
- Archive/delete/context action

Avoid excessive metadata on the card itself.

---

## 4. Memory Cover

### Preferred
Use real media.

### Fallback
Use a branded MemoryWeaver visual fallback.

### Never
- broken `<img>` appearance
- random stock image
- fake memory content
- generic empty gray rectangle

### Cover interaction
Hover can reveal:
- quick actions
- stronger overlay
- subtle image movement

Keep the effect restrained.

---

## 5. Create Memory

The flow should remain simple.

### Media
Support:
- drag & drop
- browse
- supported imports
- real thumbnails
- remove media
- cover behavior

### Form
Use clear grouping:
- Name/title
- Description
- Media
- optional contextual metadata

Required-field indicators must match the actual validation logic.

### Submission
While saving:
- disable duplicate submission
- show loading state
- preserve entered data
- return a clear success/error state

After success:
- close/reset appropriately
- update the visible list/dashboard
- show a success toast

---

## 6. Search / Ctrl + K

### Open
- Click global search
- `Ctrl + K`

### Empty
Show a simple instruction such as:

**Search your memories, places, and people**

### Results
Group logically:
- Memories
- Places
- People
- Events
- Tags

### No results
Show:
- search icon
- `No results found`
- concise suggestion to change the query

Do not show a huge blank panel.

### Keyboard
- `Ctrl + K`: open
- `Escape`: close
- `ArrowUp/ArrowDown`: navigate results where supported
- `Enter`: open selected result

---

## 7. Toasts

Use one global toast provider/system.

### API concept

A reusable API should support the equivalent of:

```js
toast.success("Memory created successfully");
toast.error("Upload failed");
toast.info("No changes made");
toast.warning("Some files could not be imported");
```

Do not create separate toast markup inside every page.

### Toast behavior
- bottom-right desktop
- safe bottom spacing
- auto-dismiss
- manual close
- stacked/queued when necessary
- compact width
- no page blocking

---

## 8. Modal

Every modal should support:

- close button
- Escape
- appropriate outside-click behavior
- internal scroll
- visible primary/secondary actions
- validation
- loading
- success/error handling

Never allow a modal to extend beyond the viewport.

---

## 9. Destructive Workflow

For deletion:

```text
User clicks Delete
        ↓
Confirmation modal
        ↓
User confirms
        ↓
API request
        ↓
Success
        ↓
Update visible UI
        ↓
Toast: "Memory deleted successfully"
```

On failure:

```text
API request
    ↓
Error
    ↓
Keep item visible
    ↓
Toast: "Couldn't delete memory"
```

---

## 10. Empty State Pattern

Use this structure:

```text
[Icon / illustration]

Title

One short explanation

[Primary CTA]

[Optional secondary CTA]
```

Example:

```text
[Memory icon]

No memories yet

Start preserving your first moment in this MemSpace.

[ + Add Memory ]
```

---

## 11. Loading State Pattern

Prefer contextual language.

Examples:

- `Gathering memories...`
- `Finding connections...`
- `Loading your memories...`
- `Finding places...`
- `Writing your story...`

Do not make every loading state look like the same generic spinner.

---

## 12. Responsive Behavior

### Desktop
Use whitespace and multi-column layouts.

### Tablet
Reduce columns before reducing readability.

### Mobile
Stack:
- hero content
- controls
- cards
- dashboard columns
- search filters

Primary CTAs should remain easy to reach.

---

## 13. Component Reuse

Prefer shared components for:

- Buttons
- Cards
- Inputs
- Modal
- Toast
- EmptyState
- LoadingState
- ErrorState
- MemoryCard
- SearchResult
- Avatar
- Badge
- Dropdown

Do not create near-identical page-specific versions.

---

## 14. Visual Consistency Checklist

Before considering a component finished, check:

- [ ] correct palette
- [ ] correct radius
- [ ] correct typography
- [ ] correct spacing
- [ ] hover state
- [ ] active state
- [ ] focus state
- [ ] disabled state
- [ ] loading state where applicable
- [ ] empty state where applicable
- [ ] error state where applicable
- [ ] responsive behavior
- [ ] no horizontal overflow
- [ ] no accidental clipping
- [ ] no fake user data
- [ ] toast feedback for meaningful mutations

---

## 15. Do Not Regress Existing Functionality

Visual changes must not break:

- working media previews
- memory cover behavior
- search
- `Ctrl + K`
- MemSpace selection
- real API data
- memory creation
- memory deletion
- existing navigation
- responsive behavior

When a feature already works, improve its presentation without replacing its working behavior unnecessarily.
