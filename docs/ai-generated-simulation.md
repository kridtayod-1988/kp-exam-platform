# AI-generated full simulation

## Separation boundary

The full simulation uses only the dedicated D1 tables:

- `ai_simulation_batches`
- `ai_simulation_questions`
- `ai_simulation_attempts`
- `ai_simulation_answers`

It does not read from or write to the general practice tables `questions`, `user_attempts`, or `user_answers`.

The legacy `POST /api/attempts` route rejects new `full_simulation` attempts with `AI_SIMULATION_REQUIRED`. Existing historical attempts remain readable so a previously started attempt is not silently discarded.

## Blueprint

A full attempt contains 100 AI-approved and published questions:

| Section | Group allocation | Count |
| --- | --- | ---: |
| ความสามารถในการคิดวิเคราะห์ | ภาษาไทย 25 + คิดคำนวณ 25 | 50 |
| ภาษาอังกฤษ | English 25 | 25 |
| ความรู้และลักษณะการเป็นข้าราชการที่ดี | Civil-service 25 | 25 |
| **Total** | | **100** |

The 25/25 split inside analytical thinking is the platform's configurable implementation using the existing taxonomy. It is not represented as an OCSC-prescribed item count.

The Worker enforces the group counts when selecting the snapshot. D1 triggers independently enforce the same 25/25/25/25 group allocation, 100 unique published question IDs, and a fixed 10,800-second duration.

## Admin workflow

1. Admin selects a subject group and optional subcategory.
2. Admin requests 1–40 new questions from Gemini.
3. Generated questions enter review with status `pending`; the batch status is `reviewing`.
4. Admin edits each question and explicitly marks it `approved`, `rejected`, or `needs_revision`.
5. The batch can be approved only when it contains exactly the requested count and every question is approved.
6. The batch can be published only after approval. Published question content and review decisions are immutable.

Gemini credentials are read from the Worker secret `GEMINI_API_KEY`; never put the key in frontend assets, D1, or GitHub. The model name is a non-secret Worker variable `GEMINI_MODEL`.

## Admin endpoints

- `GET /api/admin/ai-simulation/catalog`
- `GET /api/admin/ai-simulation/batches`
- `POST /api/admin/ai-simulation/generate`
- `GET /api/admin/ai-simulation/questions?batch_id=...`
- `PATCH /api/admin/ai-simulation/questions/:id`
- `POST /api/admin/ai-simulation/batches/:id/approve`
- `POST /api/admin/ai-simulation/batches/:id/publish`

All writes require an authenticated Admin session and CSRF token.

## Candidate endpoints

- `GET /api/ai-simulations/availability` returns only published pool counts.
- `POST /api/ai-simulations` creates a 100-question AI-only attempt.
- `GET /api/ai-simulations/active` resumes the user's current attempt snapshot.
- `GET /api/ai-simulations/:id` loads the owner's snapshot and saved answers.
- `PATCH /api/ai-simulations/:id/answers` autosaves validated answers.
- `PATCH /api/ai-simulations/:id/pause` pauses the server timer.
- `POST /api/ai-simulations/:id/resume` resumes using server-stored remaining time.
- `POST /api/ai-simulations/:id/submit` scores on the server and reveals answer keys only after completion.

The attempt owner is always taken from the verified session. The browser never supplies the user ID, correct answer, or score.

## Staging release gates

Before deployment:

1. Review and pass the PR checks.
2. Confirm the Staging D1 migration list does not already contain migrations 0010/0011.
3. Apply migrations 0010 and 0011 to the Staging D1 database only.
4. Configure `GEMINI_API_KEY` as a Worker secret for `kp-exam-api-staging`.
5. Deploy the API and frontend to Staging only.
6. Generate, review, approve, and publish enough questions to fill all four group pools (25 each).
7. Test Admin authorization, answer-key privacy, timer expiry, pause/resume, scoring, and cross-user access.
8. Obtain explicit Staging acceptance before any Production release.

No Production migration, Worker deployment, or merge is part of this branch.


## Candidate subject navigation

The 100-question attempt remains one continuous exam with one 180-minute server timer. On the start screen, candidates may choose which of the three subjects to open first. During the attempt, subject tabs jump to the first question in that subject, and candidates may switch subjects freely; answers remain attached to their question IDs and autosave to the server. The analytical subject includes both verbal/Thai and numerical groups. This changes only the starting/navigation experience; it does not create separate attempts or separate timers.
