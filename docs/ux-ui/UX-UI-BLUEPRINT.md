# KP e-Exam Platform — UX/UI Blueprint

- Status: **Design proposal — not yet implemented**
- Branch: `feat/ux-ui-blueprint`
- Base: `feat/ai-generated-full-simulation`
- Scope: UX architecture, screen requirements, responsive behavior, and interaction rules only
- Safety boundary: no source code, database, migration, feature flag, deployment, or production change is included

## 1. Product goals

Design one coherent exam-preparation experience for the Thai ก.พ. ภาค ก. platform that:

1. Makes the next learning action obvious from the Dashboard.
2. Keeps year-based questions, historical exam sets, general practice-bank items, and AI full-simulation items in distinct product/data paths.
3. Reduces mistakes before an attempt starts: users select the year or exam set first, then the allowed question count and instructions.
4. Supports a calm, readable exam-taking experience on mobile, tablet, and desktop.
5. Gives users useful results and progress without exposing answer keys before submission.
6. Exposes administrative tools only to an authenticated `admin` profile.
7. Can grow into an installable PWA and a carefully bounded offline experience without promising offline exam submission before synchronization behavior is implemented.

## 2. Design principles

- **Mobile-first, not mobile-only:** the smallest supported layout is 360 CSS px; desktop uses available space for navigation and review panels.
- **One primary action per screen:** avoid competing primary buttons.
- **Year before quantity:** never show a generic 10/25/50 question-count selector before the user chooses an exam year.
- **Preserve content order:** topic-based and passage-based questions remain grouped and in their configured sequence; do not interleave unrelated topics.
- **Server is authoritative:** the server owns attempt identity, deadline, question snapshot, answer persistence, score, and pass/fail result.
- **No answer leakage:** no correct answer, explanation, or score preview before successful submission.
- **Clear state:** loading, empty, locked, unavailable, saved, saving, offline, error, and completed states are visible and understandable.
- **Accessible by default:** keyboard operation, visible focus, semantic headings, descriptive labels, contrast, and non-color status cues.
- **No silent scope mixing:** historical/year-linked questions, Practice Bank, and AI simulation pools are separate sources and are labelled accordingly.

## 3. User roles and access

| Role | Allowed experience | UX treatment |
|---|---|---|
| Guest | View public landing/dashboard preview, sign-in entry, public exam catalogue where permitted | Show a clear sign-in gate before creating or resuming an attempt |
| User | Start eligible attempts, save answers, submit, view own results/history, view membership | Never show Admin navigation or Admin controls |
| Admin | User experience plus Admin dashboard, Blueprint, question review, import/mapping operations where authorized | Show Admin section only after server session confirms `profile.role === 'admin'` |

The browser must not infer or grant a role from email text, query parameters, local storage, or client-side flags. The server session remains the authority.

## 4. Information architecture

### Primary navigation

1. **ภาพรวม** — Dashboard and next recommended action.
2. **ฝึกข้อสอบแยกปี** — choose a year first, then select 10/25/50 questions if available.
3. **Mock Exam** — curated timed practice using an eligible published exam set.
4. **คลังข้อสอบย้อนหลัง** — browse historical Set Exam records and their metadata; start only when the selected set is eligible.
5. **ผลการสอบ** — score summary, attempt history, attempt details, and section/topic analysis when returned by the API.
6. **สมาชิก** — profile, role/status, entitlement and package information. Payment/checkout actions remain hidden or clearly unavailable until the corresponding backend capability is confirmed.

### Workshop placement

Workshop is **Tab 4** inside the shared “เลือกชุดสอบ / เลือกวิธีฝึก” experience, not a competing top-level destination. The tab order is:

1. ฝึกข้อสอบแยกปี
2. Mock Exam
3. คลังข้อสอบย้อนหลัง
4. Workshop

If the current navigation has a direct Workshop item, treat it as a temporary legacy entry point and route it to Tab 4 until the navigation migration is approved.

### Admin navigation (admin session only)

- ภาพรวม Admin
- Blueprint 100 ข้อ
- ตรวจข้อสอบ / Mapping
- Practice Bank
- AI Question Generator / Review
- Import & Audit History
- System Settings (only when supported by backend)

Do not expose actions that can write to Staging/Production without explicit confirmation and a visible environment label.

## 5. Screen inventory and requirements

| ID | Screen | Main content | Primary action | Important states |
|---|---|---|---|---|
| UX-01 | Dashboard | Welcome, continue attempt, recent result, learning shortcuts, progress | Continue / choose practice | Guest, authenticated, empty history, loading |
| UX-02 | Sign-in gate | Google sign-in explanation and return destination | Continue with Google | Redirecting, failed, cancelled |
| UX-03 | Practice selection hub | Four tabs: year practice, Mock Exam, historical bank, Workshop | Select a tab | Loading, unavailable source |
| UX-04 | Exam-year selection | Active years as cards/list, source label, available question count | Select year | No active years, year unavailable |
| UX-05 | Year detail / count | Selected year summary, subject availability, 10/25/50 count options | Start practice | Insufficient count, auth required |
| UX-06 | Mock Exam selection | Eligible published exam sets, duration and question count | Select set / start | Draft, unpublished, insufficient questions |
| UX-07 | Historical exam bank | Historical set list, year/date/session metadata, set completeness | Open set details | Empty, unverified source, incomplete set |
| UX-08 | Workshop builder | Subject names from current taxonomy, count, difficulty, duration | Generate/start workshop | No available questions, validation errors |
| UX-09 | Exam instructions | Mode, year/set, question count, duration, autosave note, submission rules | Confirm and start | Auth required, source not ready |
| UX-10 | Exam workspace | Timer, progress, question, passage/group, choices, navigator, save status | Next / previous / submit | Saving, saved, network loss, expired |
| UX-11 | Submit confirmation | Answered/unanswered counts and consequences | Submit now / return to questions | Pending autosave, submission in progress |
| UX-12 | Result summary | Score, percentage, pass status, section scores, next actions | View details / history | Expired, partial data, API error |
| UX-13 | Result detail/history | Attempts, mode, year, status, score, pagination, topic/section breakdown if available | Open attempt | Empty, in progress, paused |
| UX-14 | Member center | Profile, role, account status, plan/entitlements | View account details | Guest, inactive, pending verification |
| UX-15 | Admin overview | Blueprint readiness, review queues, environment label, recent audit | Open task | Admin only, read-only, action blocked |
| UX-16 | Blueprint manager | Sections/topics, required/approved/pending counts, order | Inspect topic | Draft/active, shortages |
| UX-17 | Question review | Stem, passage, choices, correct index, explanation, source, duplicate/legal checks | Approve/reject/request revision | Pending, reviewed, held |
| UX-18 | Import preflight | Manifest, distinct count, topic allocation, duplicate and FK checks, backup status | Request approval | Blocked, ready for approval, imported |
| UX-19 | Admin AI review | Batch list, per-question editor, approval/publish state | Review batch | Draft, reviewing, approved, published |

### Screen content rules

- UX-04 must not ask for question count. It asks only for the exam year.
- UX-05 displays count options only after a year is selected. Disable counts greater than the available eligible pool and explain why.
- UX-06 distinguishes a historical Set Exam from a full 100-question simulation.
- UX-07 never presents Practice Bank rows as if they were year-linked historical questions.
- UX-08 shows subject names from the live taxonomy. Do not fabricate missing categories or pretend that every Blueprint subtopic is already mapped.
- UX-09 summarizes exactly what the user is about to start; the start action creates the server-side snapshot.
- UX-10 does not display answer keys or explanations while the attempt is in progress.
- UX-12 shows section thresholds and pass/fail only when the API returns authoritative result fields.
- UX-15–UX-19 are inaccessible to non-admin users and should also be protected server-side.

## 6. Exam-taking workspace

### Desktop

- Main column: question content and choices.
- Secondary column: question navigator, section/topic progress, and save status.
- Sticky header: exam title, server deadline countdown, connection status.
- Sticky footer: previous, next, review/submit controls.

### Tablet

- Question content remains primary.
- Navigator may collapse into a drawer or bottom sheet.
- Controls remain large enough for touch.

### Mobile

- Single-column layout.
- Compact sticky header with title, countdown, and connection/save indicator.
- Navigator opens as a bottom sheet; current, answered, unanswered, and flagged states have text/icon distinctions, not color alone.
- Previous/next controls remain visible; submit is separated from next to prevent accidental submission.
- Passage text appears before the question(s) that reference it. Keep a passage group together and provide a clear “บทอ่าน/ข้อมูลประกอบ” label.

### Interaction rules

- Selecting an answer immediately updates local UI and queues an autosave.
- Display one of: “กำลังบันทึก”, “บันทึกแล้ว”, “ยังไม่ได้บันทึก”, “ออฟไลน์ — รอการเชื่อมต่อ”.
- Do not show “บันทึกแล้ว” until the server confirms persistence.
- Timer/deadline comes from the server. The browser may render the countdown but cannot extend or reset the deadline.
- On timeout, stop accepting changes and submit the last server-confirmed answers according to the server contract.
- Before manual submit, show unanswered count and require confirmation.
- Disable repeated submit while the first submission is pending.
- After submission, show only the server-returned result and any permitted post-submission review.

## 7. Full simulation: three sequential sections

The 100-question full simulation must read as **three sequential exam sections**, not a shuffled pool:

| Order | Section | Topic grouping | Questions | Time | Pass rule |
|---:|---|---|---:|---:|---:|
| 1 | คิดวิเคราะห์ | ภาษาไทย/ความสามารถทางภาษา 25 + คณิตศาสตร์/ตัวเลข 25; each topic stays contiguous in configured Blueprint order | 50 | Part of 180 minutes | At least 60% |
| 2 | ภาษาอังกฤษ | English topics in configured order; do not interleave with other sections | 25 | Part of 180 minutes | At least 50% |
| 3 | ข้าราชการที่ดี | Law / good civil-servant topics in configured order | 25 | Part of 180 minutes | At least 60% |
| | **Total** | | **100** | **180 minutes** | Must pass every section |

The 25/25 split inside the first section is the current implementation allocation in the AI simulation documentation, not a claim that the examination authority mandates that split.

### Section presentation

- Show section number, section title, section question range, and current topic.
- Keep the order of sections fixed: 1 → 2 → 3.
- Keep each topic's questions contiguous and ordered by the configured Blueprint sort order.
- Do not scatter “อนุกรม” or any other topic between unrelated topics.
- Do not expose answer review until final submission.
- Final results show each section's score, threshold, pass/fail, and overall result. Overall pass requires every section to pass.

### Data separation

The current AI full-simulation documentation specifies dedicated tables: `ai_simulation_batches`, `ai_simulation_questions`, `ai_simulation_attempts`, and `ai_simulation_answers`. Do not use the general `questions`, `user_attempts`, or `user_answers` path for AI full-simulation attempts. The UX may share visual components, but the data adapters and attempt identities must remain separate.

## 8. Responsive and visual system

### Existing visual foundation to preserve initially

- Primary navy: `#132b4b`
- Secondary navy: `#1d416c`
- Primary action blue: `#3569dc`
- Light blue surface: `#edf2ff`
- App background: `#f5f7fb`
- Text: `#19283e`
- Muted text: `#748198`
- Border: `#e6ebf2`
- Typeface: IBM Plex Sans Thai with system fallback

These values are present in the current stylesheet and should be treated as the starting design tokens, not a mandate to freeze all future design choices.

### Layout breakpoints (design targets)

| Range | Layout |
|---|---|
| 360–599 px | Mobile: one column, drawer navigation, bottom-sheet question navigator |
| 600–767 px | Large mobile/small tablet: compact two-column cards only where readable |
| 768–1023 px | Tablet: collapsible side navigation, adaptive grids |
| 1024 px and above | Desktop: persistent sidebar, wider content, optional secondary panel |

The current CSS has breakpoints around 700 px and 1050 px; implementation should consolidate responsive rules rather than append conflicting media queries.

### Component rules

- Buttons: clear primary/secondary/tertiary hierarchy; loading and disabled states.
- Cards: title, concise description, metadata, status, one primary action.
- Status: text + icon + color; never color alone.
- Forms: persistent labels, inline validation, no placeholder-only labels.
- Tables: horizontally scrollable or switch to stacked cards on narrow screens.
- Modals/drawers: focus management, Escape handling, return focus to trigger.
- Toasts: reserved for brief confirmations; important errors remain inline.

### Accessibility acceptance

- All flows are keyboard-operable.
- Visible focus indicator on interactive controls.
- Minimum 44×44 CSS px target for primary touch controls.
- Text and controls meet WCAG 2.2 AA contrast target.
- Headings follow a logical hierarchy; form controls have associated labels.
- Screen-reader announcements cover save state, timer expiry, validation, and submission status.
- Motion respects `prefers-reduced-motion`.

## 9. API and data-source alignment

| UX capability | Current documented source/contract | UX constraint |
|---|---|---|
| Active exam years | `GET /api/exam-years` | Populate year picker from server response |
| Subject taxonomy | `GET /api/catalog` | Use returned subject/group names; do not invent categories |
| Historical sets | `GET /api/exam-sets` | Render only sets returned by the API; distinguish source verification state |
| Year-specific question preview | `GET /api/exam-years/:id/questions` | Preview endpoint is gated by preview environment/token; never expose as a public answer-key endpoint |
| Standard attempt | `POST /api/attempts`, `GET/PATCH /api/attempts/:id` family as implemented/documented | Require session + CSRF for mutations; server chooses questions and scores |
| Standard result history | `GET /api/attempts?page=&limit=` | Render only the authenticated user's history |
| Auth/session | `GET /api/auth/session`, Google OAuth start, logout | Session profile determines role; no client-side role trust |
| Blueprint Admin | `/api/admin/blueprint` family | Admin-only; write controls must reflect API authorization and approval gates |
| AI full simulation | Dedicated `/api/ai-simulations` family documented in `docs/ai-generated-simulation.md` | Separate adapter, tables, attempts, and result history from standard practice |

**Important integration caveat:** the API contract document explicitly states that it is an integration specification and does not prove every endpoint is deployed. The current frontend adapter and Worker route handlers must be reconciled endpoint-by-endpoint before implementing screens. Do not invent a route or infer deployment from a document example.

## 10. PWA and offline UX

PWA installability and offline exam-taking are separate capabilities.

### Phase A — safe baseline

- Provide install prompt/help only after a valid web app manifest and service worker exist.
- Cache the application shell, static styles/scripts, and public help content.
- Show explicit Online/Offline state.
- Do not cache answer keys, explanations, private profile data, or admin data in a public cache.
- Do not claim an active attempt is safely offline-capable until answer synchronization and server-deadline behavior are tested.

### Phase B — offline attempt design (separate technical approval)

Before offering offline attempts, define and test: encrypted/local answer queue, conflict handling, idempotent replay, server deadline policy, device storage limits, logout cleanup, shared-device behavior, and what happens if the attempt expires before reconnection. The interface must distinguish locally queued answers from server-confirmed saved answers.

## 11. UX states and copy conventions

- Loading: “กำลังโหลดข้อมูล…”
- Empty: state what is missing and what the user can do next.
- Locked: explain the required login/permission/plan without exposing restricted data.
- Not ready: explain the missing count or review status; do not show a misleading enabled start button.
- Saving: “กำลังบันทึกคำตอบ…”
- Saved: “บันทึกคำตอบแล้ว” only after server confirmation.
- Offline: “ขาดการเชื่อมต่อ — คำตอบใหม่ยังไม่ยืนยันว่าบันทึกแล้ว”
- Submit confirmation: “ยังไม่ได้ตอบ X ข้อ ต้องการส่งข้อสอบหรือกลับไปตรวจ?”
- Error: plain Thai, next action, and retry only when safe.

Avoid ambiguous labels such as “เริ่มเลย” when the action starts a timed attempt. Prefer “ตรวจสอบคำชี้แจงและเริ่มสอบ”.

## 12. Implementation phases

1. **UX baseline:** approve navigation, screen inventory, flows, and design tokens.
2. **Read-only UI shell:** responsive layout, nav, dashboard, year picker, set list, Workshop tab, member center; use API data only where verified and otherwise clearly labelled placeholders.
3. **Exam workspace:** connect to existing attempt adapters; test save/timeout/submit states against Staging.
4. **Results and history:** connect only to authenticated, server-returned records.
5. **Admin UX:** read-only overview first; add write actions only with separately approved API and confirmation patterns.
6. **PWA baseline:** installability and static shell cache; offline attempts remain separate.
7. **Visual QA:** 360 px mobile, common Android sizes, tablet, desktop; keyboard and screen-reader checks.

## 13. Acceptance checklist before UI implementation

- [ ] Navigation and Workshop Tab 4 placement approved.
- [ ] Year-first selection flow approved.
- [ ] Data-source boundaries approved: year questions vs historical sets vs Practice Bank vs AI simulation.
- [ ] Three-section full-simulation sequence and thresholds approved.
- [ ] Responsive breakpoints and base design tokens approved.
- [ ] Guest/User/Admin visibility and authorization rules approved.
- [ ] API route inventory reconciled with deployed Staging Worker.
- [ ] Offline baseline vs offline-attempt scope approved.
- [ ] Screen-by-screen acceptance criteria and error states approved.

## 14. Explicit non-goals for this design commit

- No frontend component or CSS changes.
- No endpoint, schema, or Migration changes.
- No Practice Bank import or Mapping write.
- No Blueprint or Practice Set activation.
- No Feature Flag changes.
- No Staging/Production deployment.
- No merge to the integration/default branch.
