# QA Validation Feature — Architecture

## Overview

A real-time QA validation tool that monitors a Satori identity's events and properties against an Excel tracking plan, checking off items as they're observed live.

## Page: `src/pages/qa-validation.tsx`

The top-level page composes 4 panels in a 2-column grid layout (2fr | 1fr):
- **Left column** (2 sub-columns): `EventFeedPanel` + `ChecklistPanel`
- **Right column**: `IdentityPropsPanel`
- **Full width below**: `EventPropsPanel`

Requires authentication and activates polling via `useQAPolling()`.

---

## Store: `src/store/qaSessionStore.ts`

A Zustand store managing the entire session lifecycle.

### Session States (`SessionStatus`)

`idle` → `running` → `completed`

### Core Data Structures

| Area | Expected (checklist) | Unexpected |
|---|---|---|
| **Events** | `checklist: ChecklistItem[]` (pending/matched) | `unexpectedEvents: UnexpectedEvent[]` |
| **Identity Props** | `propertyChecklist: PropertyChecklistItem[]` (not_set/set) | `unexpectedProperties: UnexpectedProperty[]` |
| **Event Metadata Props** | `eventPropChecklist: EventPropChecklistItem[]` (pending/seen) | `unexpectedEventProps: UnexpectedEventProp[]` |

### Key Actions

- **`initSession`** — Builds checklists from the Excel tracking plan. Filters out "bottom" status items and core Satori events. Deduplicates event metadata properties across all events, tracking which events each property is expected in.
- **`processIncomingEvents`** — Deduplicates by `event.id` via `seenEventIds` Set. Matches events against checklist, tracks unexpected events with counts. Also scans `event.metadata` keys against the event property checklist, ignoring `DEFAULT_META_PROPS` (buildNumber, language, platform, userId, userRole, version).
- **`processIdentityProperties`** — Merges default+custom identity properties. Detects value changes over time (`propertyChanges`), updates checklist status, and tracks unexpected properties.
- **`getSummary`** — Computes completion percentages for all 3 checklist areas for export.

---

## Hook: `src/hooks/useQAPolling.ts`

Polls on a configurable interval (`pollIntervalMs`, default 6s). On each tick:
1. Fetches events and identity in parallel via `Satori.getIdentityEvents()` and `Satori.getIdentity()`
2. Filters events to only those after `startedAt` (using `client_time_sec` / `receive_time_sec` in unix seconds)
3. Calls `processIncomingEvents` and `processIdentityProperties`
4. Supports pause/resume and prevents overlapping polls via `isPollingRef`

---

## Components

### `src/components/qa/QASessionHeader.tsx`

Two-row control bar:
- **Row 1:** Identity ID input + Excel dropzone
- **Row 2:** Start/Stop/Pause/Resume/Reset buttons + Export QA Report button
- Shows status badge (Ready / Recording... / Completed) and paused warning

### `src/components/qa/EventFeedPanel.tsx`

Live event feed (newest first):
- Expandable rows showing `value` and all `metadata` key/value pairs
- Color-coded values by type (string=green, number=blue, boolean=purple, null=gray)
- Badge per event: "matched" (green) or "unexpected" (yellow)
- `PollRing` in the header showing countdown to next poll

### `src/components/qa/ChecklistPanel.tsx`

Expected events checklist:
- 4-stat summary bar: Matched / Missing / Unexpected / Completion%
- Status filter dropdown (from Excel status column values)
- Sorted list with pending items floating to top, matched sinking down
- Shows "core" badge for Satori core events
- Separate card for unexpected events with occurrence counts

### `src/components/qa/IdentityPropsPanel.tsx`

Identity properties checklist:
- Same stat bar pattern (Set / Not Set / Unexpected / Completion%)
- Status filter dropdown
- Colored status dots using `getStatusVariant()`
- Property Changes sub-card showing old → new value transitions with timestamps
- Unexpected Properties sub-card

### `src/components/qa/EventPropsPanel.tsx`

Event metadata properties checklist:
- Same stat bar pattern (Seen / Pending / Unexpected / Completion%)
- Status filter dropdown
- Shows "via [eventName]" and first observed value for each property
- Unexpected Metadata Properties sub-card

### `src/components/qa/PollRing.tsx`

SVG circular progress animation showing countdown to next poll. Resets via React `key={lastPollAt}`. Shows "Polling paused" text when paused.

---

## Types: `src/types/qa.ts`

Defines all interfaces:
- `ReceivedEvent` — raw event from the API
- `ChecklistItem` — expected event tracking (pending/matched)
- `PropertyChecklistItem` — expected identity property tracking (not_set/set)
- `EventPropChecklistItem` — expected event metadata property tracking (pending/seen)
- `UnexpectedEvent`, `UnexpectedProperty`, `UnexpectedEventProp` — items not in the tracking plan
- `PropertyChange` — old → new value transitions for identity properties
- `SessionSummary` — full export payload with completion stats for all 3 checklist areas
- `IdentityEventsResponse`, `IdentityResponse` — Satori API response shapes
