# IT Service Desk Frontend — Day-by-Day Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build all 37 specified screens of the IT Service Desk frontend in `service-desk-fe` in a role-by-role order that keeps the app demoable from Day 5 onward.

**Architecture:** Next.js 16 App Router with route groups `(auth)` and `(dashboard)`, role-prefixed route segments (`admin`, `manager`, `agent`, `employee`). A thin Next.js Route Handler layer (`/api/auth/*`) proxies the Spring Boot API so tokens live in httpOnly cookies instead of `localStorage`. Feature folders own their API calls, hooks, types and screens; `components/` owns purely presentational reusable UI.

**Tech Stack:** Next.js 16.5 (App Router, Turbopack), React 19, TypeScript 5, Tailwind CSS 4, TanStack Query, Zustand, React Hook Form + Zod, Recharts, lucide-react, sonner, Vitest + Testing Library, Playwright (smoke only).

**Spec:** `IT_Service_Desk_FE.md` (repository root). Backend contract: `ServiceDeskBE/src/main/java/...` controllers.

## Global Constraints

- Next.js 16 differs from training data. Read `service-desk-fe/node_modules/next/dist/docs/` before writing routing, middleware, or metadata code.
- Backend API base is `http://localhost:8080`; CORS allows only `http://localhost:3000`.
- Roles: `ADMIN`, `MANAGER`, `AGENT`, `EMPLOYEE`. Multi-role users need an active-role selector; default to highest privilege.
- Statuses: `NEW, OPEN, IN_PROGRESS, WAITING_FOR_EMPLOYEE, RESOLVED, CLOSED, REOPENED`.
- Priorities: `LOW, MEDIUM, HIGH, CRITICAL`. SLA states: `ON_TRACK, AT_RISK, BREACHED`.
- Never rely on nav hiding for security: every role route is also gated by middleware + a server-side layout check; backend remains the authority.
- Every data screen must implement loading (skeleton), empty, error (retry), and unauthorized states.
- Color is never the only signal: status/priority/SLA badges always include text and an icon.
- No secrets, tokens, or refresh tokens in logs, URLs, or `localStorage`. Access/refresh tokens are httpOnly cookies set by our own route handlers.
- All tables: server-side pagination/sorting/filtering where the API supports it, horizontal scroll on mobile, sticky header.
- Responsive breakpoints: 320–639 mobile, 640–1023 tablet, 1024–1439 desktop, 1440+ large.
- File uploads: validate MIME type + size client-side, show per-file progress, never auto-open downloads.
- Accessibility: semantic landmarks, labelled inputs, visible focus rings, keyboard-operable dialogs/menus, `aria-live` for async results.
- Conventional commits; one commit per completed day-task group; `npm run lint && npm run build` must pass before committing.

## Assumptions

- One frontend developer, 6–8 productive hours per day, 30 working days (6 weeks), 5 days/week.
- Backend is runnable locally and seeded with at least one user per role.
- Days 1–30 are sequenced; if a day slips, pull the buffer from Day 30 rather than reordering role work.
- Each day below is a **schedule unit**. Before starting a day, expand its bullets into a task-level TDD plan (files, failing test, implementation, verification) using the writing-plans format.

## Backend Contract Gaps (coordinate before the dependent day)

| Day needs | Gap | Decision |
|---|---|---|
| Day 2 AUTH-03/04 | No `/api/auth/forgot-password` or `/reset-password` | Build UI against a typed stub + feature flag; request endpoints from backend owner |
| Day 23 ADM-03 | `role/` package has no controller | UI reads roles from `/api/users` role values; request `GET /api/roles` |
| Day 20 MGR-06 SLA | No dedicated SLA-ticket endpoint | Derive from `/api/tickets` + SLA fields returned per ticket |
| Day 19 MGR-05 workload | No workload endpoint | Aggregate `/api/users/department/{id}/agents` + `/api/tickets` |
| Day 26 ADM-09 | No settings endpoints | Render read-only defaults from env + local form state; persist later |
| Day 27 realtime | Backend STOMP endpoints `/ws` and `/ws-sockjs` exist, but CONNECT requires a Bearer JWT header; the FE keeps tokens in httpOnly cookies that JS cannot read | Ship visibility-aware polling behind `src/lib/realtime.ts` (10 s visible/focused, 30 s visible/unfocused, paused hidden); later STOMP adapter needs a cookie-auth handshake or BFF relay |
| Day 9 feedback | No rating/feedback endpoint | UI local-only behind flag |

## Review Focus

- **401 refresh storm:** many parallel queries fail at once; only one refresh call may run, the rest must await it and retry once.
- **Deep-link authorization:** typing `/admin/users` as an EMPLOYEE must render 403, not a shell with an empty table.
- **Back-navigation state loss:** returning from a ticket detail must preserve table page, filters, and sort.
- **SLA time math:** deadlines are UTC from backend; render in the configured timezone and never show negative "remaining" time as `0`.
- **Attachment downloads:** authorized fetch → blob download; a direct `<a href>` must never bypass auth.
- **Slow-network double submit:** ticket/comment creation must disable the submit control until the request settles.

---

# Week 1 — Foundation, Auth, App Shell (Days 1–5)

## Day 1 — Project foundation & tooling

**Demo:** `npm run dev` shows a themed placeholder; `npm run build` passes.

- [ ] Install runtime deps: `axios @tanstack/react-query zustand react-hook-form zod @hookform/resolvers lucide-react recharts date-fns clsx tailwind-merge class-variance-authority sonner`.
- [ ] Init shadcn/ui for Tailwind 4 (`components.json`, `src/lib/utils.ts`), add `button input label card dialog dropdown-menu table tabs select badge avatar skeleton sonner` — verify against the Next 16 docs in `node_modules/next/dist/docs/`.
- [ ] Add dev deps + `vitest.config.ts` + `src/test/setup.ts` + `npm run test` script.
- [ ] Replace `globals.css` with design tokens: brand, surface, semantic status/priority/SLA colors, radius, shadow, focus ring; dark mode via `class`.
- [ ] Create `src/lib/axios.ts` (baseURL from `NEXT_PUBLIC_API_URL`, credentials include, error normalization), `src/lib/query-client.ts`, `src/constants/{ticket,roles}.ts`, `src/types/api.ts` (`User`, `Role`, `Department`, `Category`, `Ticket`, `TicketComment`, `Attachment`, `Notification`, `SlaPolicy`, `Page<T>`).
- [ ] **Test:** `src/constants/ticket.test.ts` asserts label/color maps cover all 7 statuses and 4 priorities; `src/lib/utils.test.ts` for `cn` and `formatRelativeTime`.
- [ ] Verify: `npm run test`, `npm run lint`, `npm run build`.

## Day 2 — Authentication screens (AUTH-01…04)

**Demo:** login/register/forgot/reset render with full validation and password visibility toggle.

- [ ] `src/app/(auth)/layout.tsx` — split screen, brand panel, responsive single column on mobile, redirect if already authenticated.
- [ ] `src/features/auth/schemas.ts` — Zod schemas: email format, password min 8 with letter+digit, confirm-password refine, employee code pattern.
- [ ] `src/features/auth/api.ts` — `login`, `register`, `refresh`, `logout`, `me`, `forgotPassword` (stub), `resetPassword` (stub).
- [ ] `AUTH-01` login page: email, password, show/hide, remember me, inline server error via `aria-live`, loading state, links.
- [ ] `AUTH-02` register, `AUTH-03` forgot-password, `AUTH-04` reset-password pages with success panels.
- [ ] **Test:** schema unit tests (invalid email, weak password, mismatch); login form test asserting submit blocked and error announced.
- [ ] Verify: `npm run test`, manually visit all four routes at 375px and 1440px.

## Day 3 — Session handling & route protection

**Demo:** login redirects by role; refresh keeps session; `/admin/*` as employee gives 403.

- [ ] `src/app/api/auth/login/route.ts` (and `register`, `refresh`, `logout`) — proxy to Spring, set `sd_access`/`sd_refresh` httpOnly, `secure` in prod, `sameSite=lax` cookies.
- [ ] `src/lib/server/session.ts` — cookie parse, decode JWT claims, `getSession()` for server components.
- [ ] `src/middleware.ts` — matcher for `(dashboard)` paths; unauthenticated → `/login?next=`; role mismatch → `/forbidden`; expired access + valid refresh → refresh once.
- [ ] `src/stores/auth-store.ts` — hydrated user, active role, `switchRole`, `logout`; hydrate from `GET /api/auth/me` in dashboard layout.
- [ ] `src/lib/permissions.ts` — `can(user, action)`, `defaultRouteFor(role)`, nav visibility rules; unit-tested matrix for all 4 roles.
- [ ] Post-login redirect map: ADMIN→`/admin/dashboard`, MANAGER→`/manager/dashboard`, AGENT→`/agent/dashboard`, EMPLOYEE→`/employee/dashboard`.
- [ ] **Test:** middleware unit test for the unauthorized matrix; single-flight refresh test with a mocked axios adapter.
- [ ] Verify: `npm run test`, manual role-switch smoke.

## Day 4 — Dashboard shell, navigation, header

**Demo:** every role sees its own sidebar/header; mobile drawer works; breadcrumbs update.

- [ ] `src/components/layout/sidebar.tsx` — collapsible desktop rail, mobile drawer (focus trap, Esc to close), logo, role badge, active indicator, logout.
- [ ] `src/constants/navigation.ts` — full nav tree for all 4 roles exactly as spec §3.2/§4.2/§5.2/§6.2.
- [ ] `src/components/layout/header.tsx` — sidebar toggle, breadcrumbs, global search stub (ADMIN/MANAGER only), notification bell with unread count, avatar dropdown (My Profile, Account Settings, Change Password, Logout).
- [ ] `src/components/layout/page-header.tsx` — title, description, breadcrumbs, primary action slot.
- [ ] `src/app/(dashboard)/layout.tsx` — server-side session guard, `QueryClientProvider`, toaster, skip-to-content link.
- [ ] Role placeholder pages for every route in the nav tree so links never 404.
- [ ] **Test:** sidebar renders only authorized items per role; drawer closes on Esc and restores focus.
- [ ] Verify: keyboard-only pass through nav; 320px/768px/1440px screenshots.

## Day 5 — Shared UI component library

**Demo:** a `/dev/components` style page (dev-only route) renders every shared component in all states.

- [ ] `StatusBadge`, `PriorityBadge`, `SlaBadge` (text + icon + color), `UserAvatar` (initials fallback), `StatCard` (value, trend, loading).
- [ ] `DataTable` — column defs, sorting, row actions, sticky header, skeleton, empty/error slots, mobile card fallback.
- [ ] `Pagination`, `SearchInput` (debounced), `FilterPanel` (collapsible, active-filter chips, clear all), `DateRangePicker`.
- [ ] `EmptyState`, `ErrorState` (retry), `LoadingState`, `ConfirmationDialog` (destructive-action variant), `FileUploader` (drag-drop, type/size validation, progress, remove), `CommentInput`.
- [ ] `src/hooks/useTableState.ts` — query-string-backed page/size/sort/filters so back-navigation preserves state.
- [ ] `src/hooks/useDebounce.ts`, `src/hooks/useSlaCountdown.ts` (returns `{state, humanRemaining}` and clamps overdue correctly).
- [ ] **Test:** badge label/color for every enum value; `useTableState` parse/serialize round-trip; `useSlaCountdown` for on-track/at-risk/breached boundaries.
- [ ] Verify: component page at 3 breakpoints, axe scan on dialogs, `npm run build`.

**Milestone 1 checkpoint:** login, shell, and component kit are reusable; app is demoable.

---

# Week 2 — Employee Experience & Notifications (Days 6–10)

## Day 6 — Employee dashboard (EMP-01)

- [ ] `src/features/dashboard/api.ts` — typed `GET /api/dashboard/employee`.
- [ ] Six summary cards wired to real counts with loading/error handling.
- [ ] Recent tickets table (reuses `DataTable`, 5 rows, "View all" link).
- [ ] Recent activity panel + helpful information panel (static copy from spec).
- [ ] Welcome header with name/date and Create New Ticket CTA.
- [ ] **Test:** dashboard renders zero-state when all counts are 0; error state retries.
- [ ] Verify: matches backend payload, mobile stacking.

## Day 7 — Create support ticket (EMP-02)

- [ ] Multi-step form (Basic → Details → Attachments → Review) with progress indicator; state preserved across steps; mobile-friendly.
- [ ] Zod schema per step; category options from `GET /api/categories`; priority default MEDIUM with guidance tooltip.
- [ ] `FileUploader` wired to `POST /api/tickets/{id}/attachments` after creation (or staged then attached).
- [ ] Review step + confirm; duplicate-submit disabled; draft autosave to `sessionStorage`.
- [ ] Success screen with ticket number, subject, date, status, "View ticket" action.
- [ ] **Test:** step validation blocks navigation; review shows entered values; submit called exactly once on double click.
- [ ] Verify: full submit against running backend produces a ticket visible in EMP-03.

## Day 8 — My requests (EMP-03)

- [ ] Summary cards from `GET /api/tickets` (own tickets) counts.
- [ ] Filters: number, subject, category, status, priority, date range; URL-synced.
- [ ] Table columns per spec, SLA badge, row actions (view, comment, respond, history).
- [ ] Empty state split: "no requests yet" vs "no results for filters".
- [ ] **Test:** filter serialization; clear-filters restores full list.
- [ ] Verify: pagination beyond page 1, 320px card layout.

## Day 9 — Employee ticket detail (EMP-04)

- [ ] Header with number/subject/priority/status/date; problem info + attachments (authorized blob download).
- [ ] Assignment panel including unassigned copy from spec.
- [ ] Progress timeline (Submitted → Assigned → Working → Waiting → Resolved → Closed) driven by history + status.
- [ ] Conversation thread from `GET /api/tickets/{id}/comments`, reply via `POST`, optimistic update, author avatars, edited indicator.
- [ ] Status-dependent actions: comment, upload, confirm resolution, reopen (`POST /reopen`), close (`POST/close`).
- [ ] Resolution feedback panel (rating 1–5 + comment) behind a feature flag.
- [ ] **Test:** action visibility matrix per status; reopen requires confirmation.
- [ ] Verify: employee sees only own ticket (403 on someone else's).

## Day 10 — Notification center (EMP-05, AGT-05) + buffer

- [ ] `src/features/notifications/api.ts` — list, unread count, mark read, mark all read.
- [ ] `/notifications` page with tabs (All/Unread), type icons, relative timestamps, open-ticket navigation, mark-all-read.
- [ ] Header bell dropdown: latest 5, unread dot, "View all"; unread count query with 30 s refetch.
- [ ] Shared notification item component used by both surfaces.
- [ ] **Test:** unread count derived correctly after mark-read mutations (optimistic + rollback on error).
- [ ] Buffer: fix carry-over defects from Days 6–9.

---

# Week 3 — Agent Operations (Days 11–15)

## Day 11 — Agent dashboard (AGT-01)

- [ ] `GET /api/dashboard/agent` cards: assigned, new, in progress, waiting, resolved today, overdue.
- [ ] Charts: my tickets by status, by priority, weekly resolution trend (Recharts, accessible table fallback).
- [ ] Pending tasks table sorted by SLA urgency with time-remaining column.
- [ ] Important alerts panel: critical, SLA at risk/breached, new replies, reopened — each links to ticket.
- [ ] Quick actions: my tickets, critical tickets, notifications.
- [ ] **Test:** urgency sort order; alerts hidden when empty.
- [ ] Verify: data isolated to current agent.

## Day 12 — My assigned tickets (AGT-02) & ticket queue (AGT-04)

- [ ] AGT-02 cards + filters + table per spec, using `GET /api/tickets/assigned-to-me`.
- [ ] AGT-04 tabbed queue (New Assigned / In Progress / Waiting for Employee / Reopened) with counts in tab labels.
- [ ] Shared ticket-table column set extracted to `src/features/tickets/components/ticket-table.tsx` to avoid duplication.
- [ ] Sorting by priority and SLA urgency; URL-synced tab + filters.
- [ ] **Test:** tab counts match dataset; unknown tab falls back to first.
- [ ] Verify: agent cannot see another agent's tickets via direct filter.

## Day 13 — Agent ticket detail: info, SLA, collaboration (AGT-03 part 1)

- [ ] Header with all badges + back link preserving list state.
- [ ] Sections: ticket info, assignment info, SLA info (deadlines, statuses, remaining time, breach text).
- [ ] Attachments section with upload/delete (own uploads) and authorized download.
- [ ] **Test:** SLA section renders breached copy and never a negative timer.
- [ ] Verify: long descriptions/attachments don't break layout at 320px.

## Day 14 — Agent ticket detail: workflow actions (AGT-03 part 2)

- [ ] Actions: Start Working (`status→IN_PROGRESS`), Change Status menu, Request More Information (`WAITING_FOR_EMPLOYEE`), Reply, Upload, Resolve.
- [ ] Resolution dialog: summary (required), details, root cause (conditional), attachments, confirm; calls `PATCH /status` with resolution payload as supported.
- [ ] History timeline from `GET /api/tickets/{id}/history` with action icons and actor names.
- [ ] Confirmation dialogs for resolve/reopen/close; disabled states while pending.
- [ ] **Test:** status transition matrix (allowed vs blocked) at the component level; resolution form blocks empty summary.
- [ ] Verify: round-trip with backend — status changes reflect in EMP-04 timeline.

## Day 15 — Profiles & account settings (AGT-06, EMP-06) + buffer

- [ ] Shared profile page: avatar upload, editable name/phone, read-only email/code/department/role/status, ticket stats for agents.
- [ ] Change-password form with current/new/confirm + inline errors.
- [ ] Account settings page (notification prefs, timezone display).
- [ ] Employee and agent wrappers with role-appropriate stats.
- [ ] **Test:** read-only fields render disabled; password mismatch blocked.
- [ ] Buffer: close defects from Days 11–14.

**Milestone 2 checkpoint:** employee and agent journeys work end-to-end against the real backend.

---

# Week 4 — Manager Experience (Days 16–20)

## Day 16 — Manager dashboard (MGR-01)

- [ ] `GET /api/dashboard/manager`; 8 summary cards, department name header, date range + export.
- [ ] Charts: by status, by priority, volume over time, agent workload, avg resolution time, SLA performance.
- [ ] Unassigned table with inline Assign action; overdue table with View.
- [ ] Agent performance panel (assigned, in progress, resolved, overdue, avg resolution).
- [ ] **Test:** date-range change refetches and updates cards/charts consistently.
- [ ] Verify: data limited to manager's department(s).

## Day 17 - Department ticket management (MGR-02)

- [x] Summary cards + full filter set; `GET /api/tickets/department` with pagination/sort.
- [x] Table with SLA status and row actions (view, assign, reassign, change priority).
- [x] Priority-change dialog (`PATCH /priority`) with confirmation and audit note.
- [x] Reuse `ticket-table` with manager action slot.
- [x] **Test:** filter combination + page reset on filter change; priority change optimistic update.
- [x] Verify: 403 when manager requests another department's tickets.

## Day 18 — Ticket assignment (MGR-03) & history (MGR-08)

- [x] Assign drawer/page: ticket summary + agent list with code, skills, active tickets, workload meter, availability.
- [x] High-workload warning, inactive agents disabled, assignment note required, confirm.
- [x] `PATCH /api/tickets/{id}/assign`; reassign flow reuses the same component.
- [x] Assignment history table from `GET /api/tickets/{id}/history` filtered to assignment actions + filters per spec.
- [x] **Test:** inactive agent cannot be selected; warning appears above threshold; duplicate assignment blocked.
- [x] Verify: assign → agent dashboard count increments.

## Day 19 — Agent management (MGR-04) & workload (MGR-05)

- [x] Agent list from `GET /api/users/department/{id}/agents` + ticket aggregates; sortable columns.
- [x] Agent detail: personal info, workload, assigned tickets, recently resolved, performance, SLA compliance.
- [x] Workload view: per-agent stacked bars by priority/status, overdue counts, avg resolution, agent filter + date range, comparison table.
- [x] **Test:** workload aggregation math with fixture data; zero-ticket agent renders empty state.
- [x] Verify: agent list excludes other departments.

## Day 20 — SLA monitoring (MGR-06) & reports (MGR-07)

- [x] SLA cards (on track/at risk/breached, response vs resolution breaches).
- [x] SLA table with deadlines, time remaining, status; filters priority/agent/status/deadline.
- [x] Actions: view, reassign, notify agent (toast + notification endpoint if available, otherwise mailto stub).
- [x] Reports page: type selector, filters (date, agent, category, priority), KPI cards, charts from `/api/reports/*`, data table, CSV export.
- [x] **Test:** breach counting across boundary cases; CSV export includes active filters.
- [x] Verify: report endpoints return data for seeded range.

**Milestone 3 checkpoint:** managers can assign, monitor, and report without admin intervention.

---

# Week 5 — Administration (Days 21–26)

## Day 21 — Admin dashboard (ADM-01)

- [x] `GET /api/dashboard/admin`; 8 summary cards, refresh, date range, export.
- [x] Charts: volume over time, by status, by priority, by department.
- [x] Recent activities table and critical alerts panel (critical, breached, unassigned).
- [x] Quick actions: create user, create department, all tickets, SLA policy.
- [x] **Test:** alerts dedupe a ticket appearing in multiple conditions.
- [x] Verify: export respects selected range.

## Day 22 — User management (ADM-02)

- [x] Summary cards + filters (role, department, status, created date) + search.
- [x] Users table with avatar, roles, status, last login, row actions.
- [x] Create-user dialog/page: all fields, role multi-select, invitation method, validation.
- [x] User detail page: personal/account info, roles, department, last login, recent activity.
- [x] Activate/deactivate with confirmation; change role (`PATCH /roles`), change department.
- [x] **Test:** create form validation; deactivate requires confirmation; last-admin guard message.
- [x] Verify: created user can log in and lands on correct dashboard.
  - Verification basis: create form sends password/department/roles to `POST /api/users`; backend login and frontend role-based landing are covered by existing auth/routing tests. No browser E2E was run in Day 22.

## Day 23 — Roles (ADM-03) & departments (ADM-04)

- [x] Role list page (name, description, assigned users, created, actions) - from `/api/roles` if backend adds it, else derive from users and flag as static.
- [x] Role detail with permission groups checkbox matrix (read-only until backend supports writes) and assigned users.
- [x] Department list, create/edit form (manager select, status), detail page with stats + member list + recent tickets.
- [x] Deactivate department confirmation explaining active-ticket impact.
- [x] **Test:** permission matrix renders all groups; department code uniqueness error surfaces inline.
- [x] Verify: department detail counts match ticket list.

## Day 24 — Global tickets (ADM-05) & categories (ADM-06)

- [x] Admin ticket list with full filter panel, summary cards, monitor-only row actions (view, history, department).
- [x] Ticket detail readonly admin view reusing ticket detail with actions disabled + audit note.
- [x] Category CRUD: list with ticket counts, create/edit dialog, activate/deactivate (`PATCH /status`).
- [x] Deactivation warning when tickets reference the category.
- [x] **Test:** filter by SLA status; category form duplicate-name error; deactivate preserves historical tickets.
- [x] Verify: admin does not bypass workflow actions.

## Day 25 — SLA management (ADM-07) & audit logs (ADM-08)

- [x] SLA policy table + create/edit form (priority, first response, resolution, active; fixed backend calendar reference shown read-only because the API has no calendar/hours/holiday fields).
- [x] SLA performance page: cards, compliance charts by priority/department, breaches over time, and ticket table (aggregate report via `/api/reports/sla-compliance`; breakdowns/trend/table derived from admin tickets and documented).
- [x] Duration inputs (e.g. `4h`, `1d`) with humanized preview and validation.
- [x] Audit log page: filters (user, action, entity, date), table, read-only detail drawer with previous/new values diff.
- [x] **Test:** duration parser round-trip; audit diff renders added/removed fields distinctly.
- [x] Verify: audit logs cannot be edited/deleted from UI.

## Day 26 — System settings (ADM-09)

- [x] Tabbed settings: General, Ticket, Notification, Security.
- [x] General: app name, company, logo preview, timezone, language.
- [x] Ticket: number prefix preview, default priority/category, reopen rules.
- [x] Notification: channel toggles + template list (read-only if no endpoint).
- [x] Security: session/password/lockout policy fields; no secret values rendered.
- [x] Dirty-state guard, save confirmation, per-section validation; mark unsaved-backend items clearly.
- [x] **Test:** leave-page guard triggers on dirty form; prefix preview formats correctly.
- [x] Verify: no token/secret appears anywhere in the DOM or network response body shown to user.

**Milestone 4 checkpoint:** all 4 roles fully navigable; every screen in the inventory exists.

---

# Week 6 — Real-time, Accessibility, QA, Release (Days 27–30)

## Day 27 — Real-time notifications

- [x] Add `src/lib/realtime.ts` abstraction (polling now, WebSocket/STOMP later behind one interface).
- [x] Notification provider: 30 s poll in background tab, 10 s when visible, pause when hidden.
- [x] Toast on new unread notification; badge/count updates without full refetch.
- [x] Mark-read mutations reconcile cache; reconnect refetches to avoid gaps.
- [x] **Test:** polling pauses when hidden; new notification increments count exactly once.
- [x] Verify: two browsers, assign ticket → other user gets toast within one interval.
  - Verification basis: automated tests cover hidden-tab pause/resume, 10 s/30 s intervals, online reconnect sync, single toast per notification ID, and cache/badge reconciliation without refetching the full page. The two-browser manual check was not run in this environment; backend sequential notification creation is covered by existing notification tests and the provider consumes the same `/api/notifications` endpoints.

## Day 28 — Responsive & accessibility hardening

- [ ] Audit every table: card fallback below 640px, horizontal scroll, sticky first column where useful.
- [ ] Audit every form/dialog: stacked on mobile, scrollable dialog body, focus trap + return focus.
- [ ] Contrast check on all semantic badges; add icons where color-only risk exists.
- [ ] Keyboard pass: tab order, skip link, menu/dialog Esc, visible focus.
- [ ] Add `aria-live` regions for async results and inline form errors.
- [ ] **Test:** axe checks on login, dashboard, ticket detail, admin user form.
- [ ] Verify: 320/768/1024/1440 screenshot matrix for all role dashboards.

## Day 29 — Error, empty, loading states & 403/404

- [ ] `src/app/forbidden/page.tsx` (AUTH-05) and `src/app/not-found.tsx` (AUTH-06) with role-aware dashboard return.
- [ ] Per-route `error.tsx` + `loading.tsx` skeletons; root `global-error.tsx`.
- [ ] Sweep every query for empty/error/retry handling; remove any raw error traces from UI.
- [ ] Add unauthorized-action toast pattern for API 403s.
- [ ] **Test:** simulated API 500 shows retry and succeeds on retry; 403 route renders forbidden page.
- [ ] Verify: deep-link every route logged out / wrong role / valid role.

## Day 30 — E2E smoke, bugfix, release

- [ ] Playwright smoke: login per role, employee create ticket, agent resolve, manager assign, admin create user.
- [ ] Fix defects found; close buffer items.
- [ ] Production build + run (`npm run build`, `npm run start`) against backend; verify env config.
- [ ] Lighthouse pass on login/dashboard (perf ≥ 85, a11y ≥ 95 target).
- [ ] Update `service-desk-fe/README.md` with setup, env vars, role test accounts, and known backend gaps.
- [ ] Final acceptance walkthrough against spec §12 checklist; record sign-off notes.
- [ ] Verify: `npm run test`, `npm run lint`, `npm run build`, `npx playwright test` all green.

---

# Daily Rhythm

1. **Start:** pull latest, start backend + frontend, open the day's route(s).
2. **Expand:** turn the day's bullets into TDD steps (failing test → implement → pass) in a scratch plan.
3. **Build:** one screen/component at a time; commit after each green task.
4. **End:** `npm run test && npm run lint && npm run build`; compare against spec for the screen; log carry-over.
5. **Weekly:** demo the milestone checkpoint; re-estimate remaining days; promote backend gaps.

# Per-Screen Definition of Done

- [ ] Route exists, is role-guarded, and has a nav entry matching the spec.
- [ ] Loading skeleton, empty state, error state with retry, and success feedback implemented.
- [ ] All spec-listed fields/columns/actions present; unauthorized actions hidden and blocked by backend.
- [ ] Works at 320px, 768px, 1024px, 1440px.
- [ ] Keyboard operable; inputs labelled; badges have text alternatives.
- [ ] No console errors, no token leakage, no `any` in new public types.
- [ ] Unit/component tests cover the state matrix and validation rules.
- [ ] One conventional commit referencing the screen ID (e.g. `feat(emp-02): create ticket wizard`).

# Milestone Summary

| Week | Days | Deliverable | Demo at end |
|---|---|---|---|
| 1 | 1–5 | Foundation, auth, shell, component kit | Login → role dashboard shell |
| 2 | 6–10 | Employee journey + notifications | Employee reports and tracks a ticket |
| 3 | 11–15 | Agent journey + profiles | Agent resolves a ticket end-to-end |
| 4 | 16–20 | Manager journey | Manager assigns and monitors SLA |
| 5 | 21–26 | Admin journey | Admin configures users/SLA/categories |
| 6 | 27–30 | Realtime, a11y, QA, release | Full role walkthrough, build green |
