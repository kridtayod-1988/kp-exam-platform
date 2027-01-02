# KP e-Exam Platform — User Flows

- Status: **Design proposal — not yet implemented**
- Companion: [UX/UI Blueprint](./UX-UI-BLUEPRINT.md)
- Branch: `feat/ux-ui-blueprint`
- These diagrams define intended journeys. They do not claim every screen or endpoint is already implemented.

## 1. Global entry and authentication

```mermaid
flowchart TD
  A[Open KP e-Exam] --> B[Dashboard / public preview]
  B --> C{Authenticated session?}
  C -- No --> D[Browse permitted public catalogue]
  D --> E[Choose an attempt]
  E --> F[Sign-in gate]
  F --> G[Google OAuth]
  G --> H{Server confirms active session?}
  H -- No --> I[Show error and retry]
  H -- Yes --> J[Return to intended screen]
  C -- Yes --> K[Load role and account state]
  K --> L{Role}
  L -- User --> M[User navigation]
  L -- Admin --> N[User navigation + Admin navigation]
  J --> M
```

Rules:
- Preserve the intended destination across sign-in.
- The server session decides authentication, account status, and role.
- Non-admin sessions never render Admin links or controls.

## 2. Year-specific practice — year first, count second

```mermaid
flowchart TD
  A[Open ฝึกข้อสอบแยกปี] --> B[Load active exam years]
  B --> C{Any active year?}
  C -- No --> D[Explain no year is available]
  C -- Yes --> E[Choose exam year]
  E --> F[Load availability for selected year]
  F --> G[Show year summary and available counts]
  G --> H[Choose 10 / 25 / 50 questions]
  H --> I{Enough eligible questions?}
  I -- No --> J[Disable unavailable count and explain shortage]
  I -- Yes --> K[Show exam instructions]
  K --> L{Authenticated and eligible?}
  L -- No --> M[Sign in / explain entitlement]
  L -- Yes --> N[Server creates attempt snapshot]
  N --> O[Exam workspace]
  O --> P[Submit confirmation]
  P --> Q[Server scores and stores result]
  Q --> R[Result summary and history]
```

UX invariants:
- Count choices do not appear until a year has been selected.
- Keep the selected year visible on the instruction and exam screens.
- The server chooses and snapshots question IDs.
- Do not mix Practice Bank-only items into a year-specific attempt unless the backend explicitly defines that source.

## 3. Historical Set Exam / Mock Exam

```mermaid
flowchart TD
  A[Open คลังข้อสอบย้อนหลัง] --> B[Load eligible exam sets]
  B --> C{Sets available?}
  C -- No --> D[Empty state with explanation]
  C -- Yes --> E[Browse by year/session]
  E --> F[Open set details]
  F --> G[Show source, date, count, duration and status]
  G --> H{Set eligible and complete?}
  H -- No --> I[Disable start and explain why]
  H -- Yes --> J[Review instructions]
  J --> K[Confirm start]
  K --> L[Create server-side attempt snapshot]
  L --> M[Exam workspace]
  M --> N[Submit / timeout]
  N --> O[Server result]
```

A historical set is not the same thing as the general Practice Bank or the AI full-simulation pool. Show its source/status label on both list and detail screens.

## 4. Workshop — Tab 4

```mermaid
flowchart TD
  A[Open เลือกชุดสอบ / วิธีฝึก] --> B[Select Tab 4: Workshop]
  B --> C[Load subject taxonomy]
  C --> D[Choose subject]
  D --> E[Choose question count]
  E --> F[Choose difficulty]
  F --> G[Choose duration if supported]
  G --> H[Validate eligible bank count]
  H --> I{Enough ready and mapped questions?}
  I -- No --> J[Show shortage and do not start]
  I -- Yes --> K[Show Workshop summary]
  K --> L[Confirm start]
  L --> M[Create server-side practice snapshot]
  M --> N[Exam workspace]
  N --> O[Submit]
  O --> P[Server result and history]
```

Rules:
- Subject names come from the current taxonomy.
- Do not display all Blueprint subtopics as filters until the bank has corresponding approved mappings.
- Do not attach an artificial exam year to general Practice Bank rows.
- Difficulty is a filter request, not a promise that the requested count exists.

## 5. Full simulation — three sequential sections

```mermaid
flowchart TD
  A[Open Mock Exam / Full Simulation] --> B[Check published AI pool availability]
  B --> C{All required groups ready?}
  C -- No --> D[Show not ready and shortage by section/topic]
  C -- Yes --> E[Show 100 questions / 180 minutes / pass rules]
  E --> F[Confirm start]
  F --> G[Server creates AI-only 100-question snapshot]
  G --> H[Section 1: Analytical 50]
  H --> I[Thai/verbal 25 then numerical 25; keep each topic contiguous]
  I --> J[Section 2: English 25]
  J --> K[Keep English topics contiguous in Blueprint order]
  K --> L[Section 3: Good civil servant 25]
  L --> M[Keep law/civil-service topics contiguous in Blueprint order]
  M --> N[Review unanswered count; no answer-key review]
  N --> O[Submit / server timeout]
  O --> P[Server calculates each section]
  P --> Q{All three sections pass?}
  Q -- Yes --> R[Overall: Passed]
  Q -- No --> S[Overall: Not passed]
  R --> T[Show section scores and thresholds]
  S --> T
```

Rules:
- One 180-minute server-controlled deadline for the full attempt unless the approved Blueprint contract changes.
- Section order is fixed: 1 → 2 → 3.
- Section 1: 50 questions, Thai/verbal 25 then numerical 25, with each topic contiguous.
- Section 2: English 25.
- Section 3: Good civil servant 25.
- Pass thresholds: 60%, 50%, and 60%; all sections must pass.
- Do not shuffle questions across topics or sections.
- This is the current product configuration, not a claim that the exam authority mandates these exact internal allocations.

The AI full-simulation documentation specifies dedicated tables `ai_simulation_batches`, `ai_simulation_questions`, `ai_simulation_attempts`, and `ai_simulation_answers`. Keep this data path separate from standard practice tables and adapters.

## 6. Attempt workspace, autosave, pause/resume and timeout

```mermaid
stateDiagram-v2
  [*] --> Preparing
  Preparing --> InProgress: server snapshot created
  InProgress --> Saving: answer changed
  Saving --> InProgress: server confirms saved
  Saving --> SyncPending: network lost / save not confirmed
  SyncPending --> Saving: connection restored and retry allowed
  InProgress --> Paused: server confirms pause
  Paused --> InProgress: server confirms resume
  InProgress --> SubmitPending: user confirms submit
  SubmitPending --> Submitted: server confirms result
  InProgress --> Expired: server deadline reached
  Expired --> Submitted: server finalizes result
  SubmitPending --> InProgress: recoverable submit failure
```

UX requirements:
- Distinguish local selection from server-confirmed persistence.
- Do not say “saved” until the server confirms persistence.
- If the network drops, show unsaved state and do not silently discard the selection.
- On reconnect, retry only through an approved idempotent save contract.
- Timer and expiry are server-authoritative.
- Pause/resume controls appear only for attempt modes that support them.
- After timeout, show the expiry state and server-produced result.

## 7. Results and history

```mermaid
flowchart TD
  A[Attempt submitted or expired] --> B[Receive server result]
  B --> C[Show score, total, percentage]
  C --> D{Section scores returned?}
  D -- Yes --> E[Show each section: score, threshold, pass/fail]
  D -- No --> F[Show only available result fields]
  E --> G[Open attempt history]
  F --> G
  G --> H[Filter/page own attempts]
  H --> I{Attempt still in progress or paused?}
  I -- Yes --> J[Resume if allowed]
  I -- No --> K[Open completed result]
```

Rules:
- Results/history are scoped to the authenticated user.
- Do not invent analytics when the API does not return the underlying data.
- Keep standard practice history and AI full-simulation history separate until the backend exposes a correctly typed unified response.

## 8. Admin review and activation gates

```mermaid
flowchart TD
  A[Admin signs in] --> B[Server confirms role=admin]
  B --> C[Admin dashboard]
  C --> D[Open Blueprint / question review]
  D --> E[Inspect source, answer, explanation, duplicate and legal evidence]
  E --> F{Review decision}
  F -- Needs revision --> G[Return to editor / hold]
  F -- Reject --> H[Mark rejected with reason]
  F -- Approve --> I[Record approved review/mapping]
  I --> J[Reconcile topics and target count]
  J --> K{All preflight checks pass?}
  K -- No --> L[Keep draft/blocked]
  K -- Yes --> M[Show backup, rollback and manifest evidence]
  M --> N[Request explicit approval for this write]
  N --> O[Perform only approved Staging action]
  O --> P[Read-back and test]
  P --> Q{Separate activation approval?}
  Q -- No --> R[Keep Blueprint/Practice Set draft]
  Q -- Yes --> S[Activate approved target]
```

Rules:
- Question review, mapping approval, import, activation, Feature Flag, merge, and deployment are separate actions.
- Show environment and exact impact before every write.
- Do not bundle separate approvals into one generic “Apply” button.
- Production is out of scope for this UX phase.

## 9. Offline and reconnect flow

```mermaid
flowchart TD
  A[Open app] --> B{Network available?}
  B -- Yes --> C[Load session and current data]
  B -- No --> D[Load cached public app shell only]
  D --> E[Show Offline mode]
  E --> F{Attempt already active?}
  F -- No --> G[Public/offline shell actions only]
  F -- Yes --> H[Show last server-confirmed save time]
  H --> I[Mark new answers as not server-confirmed]
  I --> J[Reconnect]
  J --> K[Run approved recovery/sync protocol]
  K --> L[Show reconciled saved state]
```

Until offline synchronization is implemented and tested, do not advertise guaranteed offline attempt creation or submission. Public caching must not include answer keys, private account data, or Admin data.

## 10. Cross-flow acceptance tests

- Guest can browse permitted public areas but cannot create an attempt.
- User chooses a year before seeing question-count choices.
- A count larger than the eligible pool is disabled with an explanation.
- Historical Set Exam never displays Practice Bank rows as its contents.
- Workshop uses live subject names and does not invent year values for non-year-linked items.
- Full simulation presents three sequential sections and preserves topic order.
- Answer keys/explanations are absent from in-progress attempts and UI.
- Save state changes to “saved” only after server acknowledgement.
- Repeated submit cannot create duplicate submissions.
- User cannot read another user's history or attempt.
- Non-admin cannot access Admin UI or Admin APIs.
- Admin actions show environment and impact and require action-specific approval.
- Offline state never implies that unconfirmed answers are saved.
