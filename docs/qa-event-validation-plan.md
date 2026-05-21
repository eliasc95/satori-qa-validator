# QA Event Validation Feature — Implementation Plan

## Context

QA and product teams currently have no reliable way to verify analytics events fire correctly during regression testing. This feature adds a dedicated QA validation page that lets a tester start a live session, monitor events for a specific user identity via polling, and auto-match them against the tracking plan already loaded in the app. The result is a clear pass/fail checklist with a JSON export for regression signoff.

## Decisions

- **Separate page** at `/qa` using React Router (not a dashboard tab)
- **Reuse loaded Excel** from `dashboardStore.master` as the test plan source
- **Ephemeral sessions** — Zustand store only, no server persistence; the exported JSON is the artifact
- **Two-panel layout** — left: event feed, right: checklist + summary, session controls in a header bar
- **Same auth** — shared `authStore` between dashboard and QA pages
- **MVP matching** — event name only, case-sensitive, at-least-one-occurrence = matched
- **Polling at 3s interval** against `GET /v1/console/identity/{id}/event`

## Files to Create (8)

| File | Purpose |
|------|---------|
| `src/types/qa.ts` | Types: `SessionStatus`, `ReceivedEvent`, `ChecklistItem`, `UnexpectedEvent`, `SessionSummary`, `IdentityEventsResponse` |
| `src/store/qaSessionStore.ts` | Zustand store: session lifecycle, matching logic, dedup via `Set<string>` |
| `src/hooks/useQAPolling.ts` | `setInterval`-based polling hook, cursor tracking, error handling |
| `src/pages/qa-validation.tsx` | Page container: auth gate, layout grid, wires polling hook |
| `src/components/qa/QASessionHeader.tsx` | Identity ID input, start/stop button, status badge, back link |
| `src/components/qa/EventFeedPanel.tsx` | Scrollable event list with timestamp, name, matched/unexpected badge |
| `src/components/qa/ChecklistPanel.tsx` | Expected events checklist, summary stats (Stat component), export button |
| `src/utils/qaExport.ts` | `downloadQAReport()` — builds JSON report, triggers download (same pattern as `dataExport.ts`) |

## Files to Modify (5)

| File | Change |
|------|--------|
| `src/App.tsx` | Wrap in `BrowserRouter`, add `Routes` for `/` (Dashboard) and `/qa` (QAValidation) |
| `src/services/satori.ts` | Add `getIdentityEvents(identityId, cursor?)` method to `Satori` object |
| `src/store/index.ts` | Add `useQASessionStore` export |
| `src/hooks/index.ts` | Add `useQAPolling` export |
| `src/components/layout/DashboardHeader.tsx` | Add "QA Validation" nav link using `react-router-dom` `Link` |

## Package to Install

- `react-router-dom` (v6+ includes its own types)

## Implementation Steps

### Step 1: Foundation — routing + types + API

1. `npm install react-router-dom`
2. Create `src/types/qa.ts` with all QA-specific interfaces
3. Add `getIdentityEvents` to `src/services/satori.ts`:
   ```ts
   getIdentityEvents(identityId: string, cursor?: string): Promise<IdentityEventsResponse> {
     const params = cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''
     return satoriFetch(`/v1/console/identity/${encodeURIComponent(identityId)}/event${params}`)
   }
   ```
4. Modify `src/App.tsx` — add `BrowserRouter` + `Routes` for `/` and `/qa`
5. Create stub `src/pages/qa-validation.tsx` — verify both routes render

### Step 2: QA session store

Create `src/store/qaSessionStore.ts` using `create<Store>()(devtools(...))` pattern (matching `dashboardStore`):

- **State**: `sessionId`, `identityId`, `status` (idle/running/completed), `startedAt`, `completedAt`, `cursor`, `pollIntervalMs` (3000), `receivedEvents[]`, `checklist[]`, `unexpectedEvents[]`, `seenEventIds: Set<string>`, `error`
- **Actions**:
  - `initSession(identityId, excelEvents)` — reset state, build checklist from events (filter out status "parked"/"remove"), generate session ID
  - `startSession()` — set status to running, record startedAt
  - `stopSession()` — set status to completed, record completedAt
  - `processIncomingEvents(events, newCursor)` — dedup via seenEventIds, match event name against checklist map, track unexpected events
  - `resetSession()`, `setError()`, `clearError()`
- **Computed**: `getSummary()` — returns `SessionSummary` with counts + completion %

Update `src/store/index.ts` barrel export.

### Step 3: Polling hook

Create `src/hooks/useQAPolling.ts`:

- Calls `Satori.getIdentityEvents(identityId, cursor)` on interval
- Maps API response events to `ReceivedEvent[]` (generate IDs if API doesn't provide them)
- Calls `processIncomingEvents()` on store
- Starts polling immediately + on interval when `status === 'running'`
- Clears interval on stop/unmount
- Catches errors and sets them in store (polling continues on transient failures)

Update `src/hooks/index.ts` barrel export.

### Step 4: QA page components

**QASessionHeader** — compact control bar:
- Back link (`Link to="/"`)
- "QA Event Validation" title
- Identity ID text input (disabled during running session)
- Start/Stop button (uses existing `PrimaryButton`/`DangerButton`)
- Status badge (existing `Badge` component)
- Warning if no tracking plan loaded

**EventFeedPanel** — left panel:
- Scrollable list, most recent first
- Each row: timestamp, event name (monospace), matched/unexpected badge
- Empty states for idle ("Start a session...") and running with no events ("Waiting for events...")

**ChecklistPanel** — right panel:
- Summary stats row using existing `Stat` component + `StatsGrid`: matched, missing, unexpected, completion %
- Export button (visible when session has data or is completed)
- Expected events list: event name + pending/matched badge
- Unexpected events section (if any): event name + count badge

### Step 5: Export utility

Create `src/utils/qaExport.ts` following the exact pattern from `src/utils/dataExport.ts`:
- `createQAReportExport(summary)` — structures the report JSON with metadata, summary, checklist, unexpected events, and raw received events
- `downloadQAReport(summary)` — JSON.stringify, Blob, createElement('a'), click, cleanup

### Step 6: Navigation link

Add a `Link to="/qa"` in `src/components/layout/DashboardHeader.tsx` between the title area and the logout button.

## Key Reuse Points

- `satoriFetch` from `src/services/http.ts` — handles auth headers, token refresh on 401, proxy routing
- `dashboardStore.master.events` from `src/store/dashboardStore.ts` — already-parsed Excel tracking plan data
- `ExcelEvent` type from `src/types/master.ts` — event name + properties + status
- `Stat` component from `src/components/stat.tsx` — summary stat cards
- UI primitives from `src/components/ui/` — `PrimaryButton`, `DangerButton`, `Badge`, `Card`, `StatsGrid`
- Download pattern from `src/utils/dataExport.ts` — blob URL + click pattern

## Edge Cases

- **No tracking plan loaded**: Disable start button, show message directing user to load Excel on dashboard
- **API errors during polling**: Show error in UI, continue polling (don't stop session on transient failures)
- **Event dedup**: Track seen event IDs in a `Set`; generate composite IDs (`name-timestamp-index`) if API doesn't provide IDs
- **Parked/remove events**: Filter these out when building the checklist from Excel data
- **Auth expiry during polling**: Already handled by `satoriFetch`'s 401 retry logic in http.ts
- **Cursor/pagination unknowns**: User will test endpoint behavior in dev first; code should treat cursor as opaque and handle missing cursors gracefully

## Verification

1. Start the dev server (`npm run dev`)
2. Navigate to `/` — dashboard should work as before
3. Navigate to `/qa` — QA page should render, show "Load tracking plan" warning if no Excel uploaded
4. Go back to `/`, upload an Excel tracking plan, go to `/qa` — checklist should populate
5. Enter a valid identity ID, click Start — events should start appearing in the feed
6. Matching events should auto-check in the checklist, unexpected events flagged separately
7. Click Stop — session completes, summary stats are final
8. Click Export — JSON file downloads with full session data
9. Verify the exported JSON contains metadata, checklist results, unexpected events, and raw events
