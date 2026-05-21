# QA Event Validation Feature Spec

## 1. Overview

### 1.1 Problem
QA and product teams need a reliable way to verify that analytics events are still firing correctly during regression testing. Today, validation is manual, fragmented, and hard to trust. Teams often cannot quickly answer:

- Did the expected event fire at all?
- Did it fire with the expected properties?
- Did any unexpected or duplicate events fire?

### 1.2 Goal
Add a QA workflow inside this app that allows a tester to run a bounded validation session and confirm analytics behavior in near real time while interacting with the app under test.

### 1.3 Vision
The feature should combine:

- A live event feed
- A test-plan checklist sourced from the tracking plan
- Automatic matching and pass/fail reporting

The result is a clear, auditable QA session artifact for regression signoff.

## 2. Users and Primary Jobs

### 2.1 QA Tester

- Starts a test session for a specific build and environment
- Exercises app flows
- Watches expected events auto-check off
- Reviews missing/unexpected/failing events
- Exports a run report

### 2.2 Analytics/Data Engineer

- Maintains expected event definitions and property rules
- Reviews failed sessions to diagnose instrumentation drift

### 2.3 Product/Release Stakeholder

- Uses session reports as release confidence signals

## 3. Scope

### 3.1 In Scope (MVP Foundation)

- Start/stop QA validation session
- Associate session with environment and identity filter
- Real-time (or near-real-time) event feed for the session
- Expected event checklist import from tracking plan
- Auto-match observed events to expected events by rules
- Session summary with pass/fail and missing/unexpected lists
- Export session report (CSV/JSON)

### 3.2 Out of Scope (Initial)

- Full in-app workflow orchestration for every QA test case
- Deep historical analytics query tooling
- Automated remediation actions in source app
- Cross-product multi-tenant permission model hardening

## 4. UX Requirements

## 4.1 Main Layout
Three-column desktop layout (responsive stacked on smaller screens):

- Left: Session and test-plan controls
- Center: Live event stream
- Right: Validation checklist and session score

## 4.2 Session Setup Panel

Fields/actions:

- `Start Session` / `Stop Session`
- Environment selector (`staging`, `prod`, etc.)
- Platform/build metadata (app version, build number, platform)
- Identity targeting:
  - user id
  - email
  - optional device/session id
- Test plan selector:
  - uploaded tracking plan or saved template

Behavior:

- Session state is explicit and timestamped
- No event matching occurs before session start
- Stop action freezes results and enables export

## 4.3 Live Event Stream Panel

Display for each observed event:

- received timestamp
- event name
- identity fields (if available)
- key properties preview
- match status: `matched`, `unexpected`, `invalid`, `duplicate`

Interactions:

- Search by event name/property text
- Filter by status and time range
- Click row to inspect full payload JSON

## 4.4 Validation Checklist Panel

Checklist item model:

- expected event name
- expected min/max count
- required properties
- property constraints (optional in base MVP)

Checklist states:

- `not seen`
- `partial` (some criteria met)
- `matched`
- `failed` (bad schema/property/value)

Panel summary:

- total expected
- matched
- missing
- unexpected observed
- failed validations
- completion percentage

## 4.5 End-of-Session Report

At stop, generate:

- overall status (`PASS`, `PARTIAL`, `FAIL`)
- expected events table with counts/status
- unexpected events table
- failing validation details
- run metadata (who, when, build, environment, identity filters)

Export formats:

- JSON (system-readable)
- CSV (human/review friendly)

## 5. Functional Requirements

## 5.1 Session Lifecycle

- User can start a session with required context fields.
- System records `session_id`, `started_at`, and filter parameters.
- System only matches events that occur after `started_at` and before `ended_at`.
- User can manually stop session.
- Session status transitions:
  - `idle` -> `running` -> `completed`

## 5.2 Event Ingestion and Visibility

- System receives events from an ingestion source (see architecture options below).
- System tags events with ingest timestamp and source timestamp if available.
- Event list updates in near real time while session is running.
- UI supports eventual consistency (events may arrive out of order).

## 5.3 Matching Engine

At minimum, match rules include:

- event name equality (case policy configurable; default case-sensitive)
- identity scope match (based on configured filters)
- session time window inclusion

Optional (MVP.1 or MVP.2):

- property presence checks
- property value constraints
- expected count validation

## 5.4 Validation Outcomes

For each expected item:

- `matched` when criteria satisfied
- `missing` when session ends without match
- `failed` when event found but criteria invalid

For observed items:

- `unexpected` when no expected definition matches

## 5.5 Reporting

- User can export complete session artifact.
- Export includes deterministic IDs to aid bug tracking.
- Export remains stable even if source feeds later mutate.

## 6. Data Model (Proposed)

## 6.1 `test_plan`

- `id`
- `name`
- `source` (`excel`, `manual`, `template`)
- `version`
- `created_at`
- `items`: array of expected definitions

## 6.2 `test_plan_item`

- `id`
- `event_name`
- `min_count` (default `1`)
- `max_count` (nullable)
- `required_properties` (string array)
- `property_rules` (map, optional)
- `tags` (optional scenario/feature labels)

## 6.3 `qa_session`

- `id`
- `status` (`running`, `completed`)
- `started_at`
- `ended_at`
- `environment`
- `platform`
- `build_version`
- `identity_filter` (user id/email/device id)
- `test_plan_id`
- `created_by`

## 6.4 `observed_event`

- `id`
- `session_id`
- `ingest_ts`
- `event_ts` (if payload provides it)
- `event_name`
- `identity_fields`
- `payload`
- `source` (`proxy`, `tap`, `warehouse_tail`, etc.)

## 6.5 `match_result`

- `id`
- `session_id`
- `plan_item_id` (nullable for unexpected events)
- `observed_event_id` (nullable for missing expected)
- `status` (`matched`, `failed`, `unexpected`, `missing`, `duplicate`)
- `reason_code`
- `reason_detail`

## 7. Architecture Options for Event Feed

## 7.1 Constraint
For this app context, we can fetch per-identity events from:

- `GET /v1/console/identity/{id}/event`

This is a paginated list endpoint, so MVP "live stream" should be implemented as near-real-time polling, not push streaming (WebSocket/SSE).

## 7.2 Option A: Console Identity Events Polling (Recommended MVP)

Pattern:

- On `Start Session`, save:
  - `identity_id`
  - `started_at`
  - selected test plan
- Poll `GET /v1/console/identity/{id}/event?limit={n}&forward={bool}&cursor={cursor}` on interval.
- Append unseen events to session feed.
- Match events against checklist as they arrive.
- Stop polling on `Stop Session` and finalize report.

Pros:

- Uses existing authenticated app context
- No instrumentation change needed in app under test
- Fastest path to deliver useful QA workflow

Cons:

- Polling-based, not true push stream
- Depends on endpoint latency/order/pagination behavior

## 7.3 Option B: App-Side Event Tap (Alternative)

Pattern:

- Instrument app under test to dual-write analytics payloads:
  - normal destination (Satori)
  - QA validation endpoint (this tool/backend)

Pros:

- Fast implementation
- True near real-time feed
- Minimal infra complexity for MVP

Cons:

- Requires app instrumentation change
- Must ensure QA-only or guarded behavior for prod safety

## 7.4 Option C: Backend Proxy for Analytics Calls

Pattern:

- App sends analytics through an internal proxy
- Proxy forwards to Satori and also emits to QA stream (WebSocket/SSE)

Pros:

- Central control and consistent capture
- Cleaner long-term observability model

Cons:

- More backend work and deployment complexity

## 7.5 Option D: Data Lake Tailing

Pattern:

- Use Satori data export/integration destination
- Poll/tail destination for newly arrived events

Pros:

- No source app instrumentation changes

Cons:

- Higher latency
- More infra setup
- Not ideal for immediate QA feedback loops

## 8. Security and Privacy

- Restrict access to QA roles.
- Mask or redact sensitive fields in payload display/export.
- Encrypt stored session artifacts if persisted.
- Add retention controls for raw payload data.
- Log all report exports for auditability.

## 9. Error and Edge Cases

- Ingestion lag: show "awaiting events" state and stale-feed indicator.
- Out-of-order arrivals: match by event timestamp where possible.
- Duplicate fire: classify and flag based on configurable dedupe window.
- Identity ambiguity: allow multiple filters and explicit warnings.
- Session overlap: prevent concurrent session collisions for same tester/context.

## 10. Metrics and Success Criteria

Product metrics:

- session completion rate
- average time to validate regression suite
- reduction in analytics bugs escaping QA
- ratio of missing/unexpected events by build

Operational metrics:

- event ingest latency p50/p95
- match engine processing latency
- report generation time

## 11. Rollout Plan

Phase 1:

- Internal QA pilot with manual test-plan import
- Event-name-level matching only

Phase 2:

- Property validation and count constraints
- Saved test-plan templates

Phase 3:

- Scenario-based workflows and CI/release integration

## 12. Simplest MVP Definition (Recommended First Ship)

## 12.1 MVP Objective
Give QA immediate confidence that core events are firing during regression by offering a live event feed and auto-check list by event name.

## 12.2 MVP Scope

- Start/stop session
- Identity selection by Satori identity id
- Optional helper lookup from user id/email -> identity id (MVP.1 if needed)
- Test-plan checklist import (from current Excel event list)
- Live observed events list
- Auto-check expected events when matching name is seen in session window
- Missing and unexpected summary at end
- JSON/CSV export

## 12.3 MVP Match Rules

- Match on event name only
- Count rule: at least one occurrence marks as matched
- No property-level validation in base MVP
- No strict sequence enforcement

## 12.4 MVP UI

- Single page with 3 sections:
  - Session controls
  - Live feed
  - Checklist + summary

## 12.5 MVP Technical Recommendation

- Use Option A in this spec (`/v1/console/identity/{id}/event` polling).
- Poll every 1-3 seconds while session is running.
- Use small-to-medium page size first (`limit` around 25-100), then tune.
- Track and persist pagination state per session:
  - `cursor`
  - last fetch timestamp
  - dedupe set/hash for event ids or event fingerprints
- Apply session window filter:
  - include only events with timestamp >= `started_at`
- Fallback behavior when timestamps are missing/ambiguous:
  - rely on first-seen during active session + dedupe rules

### 12.5.1 Cursor and `forward` Handling

- `cursor` should be treated as opaque.
- `forward` semantics are not explicit in current endpoint summary; do not hardcode assumptions without verification.
- On implementation start, run a one-time validation in dev:
  - Fetch page A with `limit=3`, no cursor.
  - Fetch page B with cursor from A and `forward=false`.
  - Fetch page C with same cursor and `forward=true`.
  - Compare ordering and overlap to lock behavior.
- Document discovered behavior in code comments and this spec addendum.

### 12.5.2 Polling State Machine (MVP)

States:

- `idle` -> `running` -> `stopping` -> `completed`

Rules:

- In `running`, execute polling loop.
- If request fails, show non-blocking warning and retry with backoff.
- On `Stop Session`, finish in-flight request, persist results, move to `completed`.
- Never mark checklist items from events outside session window.

## 12.6 MVP Acceptance Criteria

- QA can start a session for a valid identity id and see events appear within target latency.
- At least 95% of expected known-fired events auto-check correctly in pilot runs.
- Session report clearly identifies missing and unexpected events.
- QA can export artifact and attach it to regression evidence.
- Pagination and dedupe logic prevents duplicate row spam during long sessions.

## 13. Open Questions

- Do we need a first-class identity lookup flow (email/user id -> identity id) in MVP or MVP.1?
- What are the exact `forward` semantics for this endpoint in our environment?
- Should we allow QA to choose polling interval, or keep fixed defaults?
- Do we need environment isolation at session level and UI guardrails?
- Should duplicate detection be in MVP or MVP.1?
- What is acceptable ingest latency for tester workflow (for example: <3 seconds)?
- Should reports persist server-side or download-only in MVP?
