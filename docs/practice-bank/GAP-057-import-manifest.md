# GAP-057 Import Manifest — Preflight / Blocked

Status: **NOT FINAL — NOT APPROVED FOR IMPORT**  
Prepared: 2026-12-27  
Repository: `kridtayod-1988/kp-exam-platform`  
Branch: `feat/practice-bank-gap-fill-proposal`  
Source proposal: `docs/practice-bank/GAP-057-fill-proposal.md`  
Blueprint target: `kpor-gpa3-100-v1`  
Practice Set target: `kpor-practice-blueprint-100-v1`

> This file is a review manifest only. It does not authorize or perform D1 writes, mapping writes, migrations, activation, PR merge, deployment, or Production changes.

## 1. Reconciled candidate set

The source proposal initially classified 57 items as 38 content/logic pass, 11 revision pending, and 8 holds. Later review passes updated that disposition: the full-bank duplicate screen excluded two items, a legal/source review identified seven legal holds (six legacy items plus one new draft), and two replacement drafts were added. The current candidate pool is therefore 57 distinct proposed additions, but it is **not import-ready**.

| Disposition | Count | IDs |
|---|---:|---|
| Content/logic pass; still requires final manifest and mapping gate | 37 | Legacy: 990077, 990081, 990083, 990114, 990020, 990032, 990054, 990057, 990060, 990086, 990096, 990121, 990123, 990124, 990093, 990126, 990133, 990138, 990136; New: GAP-NEW-001–010, GAP-NEW-016–023 |
| Corrected/revised; final editorial/source comparison pending | 11 | GAP-NEW-011–015, GAP-NEW-024–028, 990134 |
| Legal hold; do not import | 7 | 990088, 990090, 990117, 990141, 990131, 990132, GAP-NEW-029 |
| Replacement drafts; not yet accepted | 2 | GAP-NEW-031, GAP-NEW-032 |
| Excluded duplicates; never import from this proposal | 2 | 990094, GAP-NEW-030 |

The 57 proposed additions above are 26 eligible legacy candidates after excluding 990094, plus 31 new drafts (GAP-NEW-001–029 excluding GAP-NEW-030, and GAP-NEW-031–032). The two excluded items are not part of the 57-item candidate pool.

## 2. Required disposition for the 11 revised items

- `GAP-NEW-011`–`GAP-NEW-015`: answer-index and distractor revision recorded in the proposal; require independent final Thai language/editorial review.
- `GAP-NEW-024`–`GAP-NEW-028`: distractor revision recorded; require independent final language/editorial review.
- `990134`: proposal now includes the “มีเหตุอันสมควร” condition and seven-day period under Administrative Procedure Act section 35; require exact comparison with the source row and final legal sign-off.

Do not set these rows to `ready` or include them in an executable import batch until the above checks are recorded item by item.

## 3. Legal hold register

| ID | Topic / provision to verify | Current disposition |
|---|---|---|
| 990088 | State Administration Act section 53; provincial committee composition | Hold pending latest consolidated official text and exact source-row review |
| 990090 | State Administration Act section 52; establishment/change of province | Hold pending latest consolidated official text and exact source-row review |
| 990117 | State Administration Act sections 7 and 52; juristic-person status | Hold pending latest consolidated official text and exact source-row review |
| 990141 | State Administration Act section 18; ministry structure | Provision checked in an older consolidated text; hold pending latest-version confirmation |
| 990131 | Ethical Standards Act section 5(2) | Correct answer wording to the exact clause; independently verify source row and official text |
| 990132 | Ethical Standards Act section 5; basis for agency codes of ethics | Hold pending exact provision/source citation check |
| GAP-NEW-029 | Ethical Standards Act section 5(6); fair treatment without discrimination | Legal basis identified; hold pending exact official citation and editorial check |

The latest proposal therefore records **seven** legal holds, not six: six legacy rows plus GAP-NEW-029. The earlier “8 holds” count predates the later full-bank duplicate and legal-review reconciliation. Do not silently collapse the old and new counts.

## 4. Duplicate exclusions and replacement drafts

- Exclude `990094`: duplicate learning objective and answer with legacy `990137` under Tort Liability Act section 9. Do not substitute 990137; it has no approved mapping.
- Exclude `GAP-NEW-030`: duplicates the learning objective of `ADD-027` (Penal Code section 157).
- `GAP-NEW-031`: proposed replacement on Tort Liability Act section 5 (injured party's direct defendant). Draft only; verify current official wording, actor/scope, answer, distractors, and manual full-bank similarity before acceptance.
- `GAP-NEW-032`: proposed replacement on Penal Code section 149. Draft only; verify actor/scope, exact statutory elements, answer, distractors, and manual full-bank similarity before acceptance.

Target arithmetic of 100 (43 existing eligible + 57 proposed candidates) is planning arithmetic only. It is not proof that all 57 proposed candidates are approved, mapped, or importable.

## 5. Duplicate-screen evidence and limitations

The proposal records:
- 27 legacy candidates screened against all 147 active legacy question rows; 990094/990137 was confirmed as a duplicate.
- All 30 original GAP-NEW drafts screened against all 147 active legacy rows; no direct duplicate was identified for GAP-NEW-001–029, while GAP-NEW-030 remains excluded for duplication with ADD-027.
- Targeted keyword checks for GAP-NEW-031 and GAP-NEW-032 against the 147 legacy rows and 52 Practice Bank rows found no new direct match.

These are risk screens, not proof that no semantic duplicate exists. GAP-NEW-031 and GAP-NEW-032 still need manual full-bank review.

## 6. Mapping and data-integrity gates

Before any import can be proposed for approval:
1. Confirm the exact Staging D1 database ID and schema; verify the Practice Bank tables and required columns exist in that database.
2. Re-read the 43 currently eligible Practice Bank rows and reconcile their IDs, topic mapping, quality status, selection status, and active status.
3. Verify every candidate's complete stem, passage, four choices, zero-based answer index, explanation, difficulty, source provenance, and target topic.
4. Verify source provenance for legacy copies (stable references such as `LEGACY-990077`); do not invent an exam year.
5. Re-run full-bank duplicate review for the replacement drafts and any changed item text.
6. Check per-topic Blueprint quotas and the overall total; do not force a topic to quota with an unreviewed or unmapped item.
7. Confirm uniqueness/idempotency keys, foreign keys, required fields, and selection constraints.
8. Produce a dry-run count and row-level diff; confirm the planned write set is exactly the approved manifest.
9. Prepare a tested rollback plan and verify it cannot remove pre-existing or unrelated rows.
10. Obtain separate explicit approval for Staging import and, separately, for mapping/activation changes.


### Read-only database inventory note — 2026-12-27
A read-only table-catalog lookup against the connected D1 database named `kp_exam_platform_db` returned 23 tables; `practice_questions` was not among the returned table names. The connector result did not identify this database as Staging, so this observation must not be treated as proof that the actual Staging database lacks the table. Confirm the exact Staging database ID and inspect its schema before generating executable SQL. The catalog query reported zero rows written.

## 7. Environment and approval gates

| Surface | Required state until separate approval |
|---|---|
| Staging D1 | No INSERT / UPDATE / DELETE / DDL / migration |
| Question mappings | Unchanged |
| Blueprint `kpor-gpa3-100-v1` | `draft` |
| Practice Set `kpor-practice-blueprint-100-v1` | `draft` |
| Feature Flag | Disabled |
| PR / merge / deploy | No merge or deployment |
| Production | Unchanged |

## 8. Final decision

**BLOCKED — do not import.** The 11 revised items have not completed independent final review; seven items remain on legal hold; two replacement drafts are not accepted; and current Staging schema/table readiness has not been re-confirmed for the Practice Bank import path. This manifest becomes “Final / Ready for approval” only after every gate above is closed and the exact executable write set is regenerated from the approved rows.

No Staging database operation was performed in preparing this manifest.


## 9. Follow-up review checkpoint — 2026-12-27 (document-only)

This checkpoint records a read-only editorial and legal-source review after the preflight manifest was created. It does not authorize or perform a database write, mapping change, migration, activation, merge, deployment, or Production change.

### 9.1 Editorial review of the 11 revised items

| ID | Review result | Remaining action |
|---|---|---|
| GAP-NEW-011 | Intended answer index 1 is defensible, but the reply directs the visitor to an information counter rather than naming the actual submission point. | Keep pending; clarify that the counter will verify the responsible receiving unit, or revise the prompt so it asks where to obtain guidance. |
| GAP-NEW-012 | Answer index 0 is the strongest response; it confirms a revised delivery time and asks what coordination is needed. | No answer-key change; final Thai copyedit. |
| GAP-NEW-013 | Answer index 1 is appropriate; it avoids promising that an incomplete application can proceed. | No answer-key change; final Thai copyedit. |
| GAP-NEW-014 | Answer index 1 is appropriate and directly offers an explanation and checks understanding. | No answer-key change; final Thai copyedit. |
| GAP-NEW-015 | Answer index 1 is appropriate because the deadline, format, and emphasis are unspecified. | No answer-key change; final Thai copyedit. |
| GAP-NEW-024 | Answer index 1 gives the requested directions. | Final English copyedit. |
| GAP-NEW-025 | Answer index 0 directly offers to repeat the explanation more slowly. | Final English copyedit. |
| GAP-NEW-026 | Answer index 0 politely proposes an alternative time. | Final English copyedit. |
| GAP-NEW-027 | Answer index 0 accepts help and specifies a concrete task. | Final English copyedit. |
| GAP-NEW-028 | Answer index 0 is correct, but the stem currently embeds the test instruction inside B's quoted dialogue. | Keep pending; separate B's statement from the instruction asking which next sentence offers to take a message. |

No answer-key mismatch was found in this focused reread of the current revised text. The above is an editorial checkpoint, not final approval. The 10 communication items remain outside the import-ready set until their listed edits and independent copyedit are complete.

### 9.2 Legal-source checkpoint

- **990088 — section 53:** the provision covers the provincial committee and its membership. The source-derived text supports the proposed distinction that a provincial chief judge is not among the listed members. Keep held until the exact source row/options and latest official consolidated text are compared.
- **990090 — section 52:** the provision states that establishing, abolishing, or changing a province is to be done by an Act. The keyed answer is supported at provision level. Keep held until source-row comparison and current official-version confirmation.
- **990117 — sections 7 and 52:** section 7 lists central-government entities having juristic-person status; section 52 gives a province juristic-person status. The district is not included in those statutory lists. Keep held until source-row comparison and current official-version confirmation.
- **990141 — section 18:** the ministry structure is the Office of the Minister, Office of the Permanent Secretary, and departments/equivalent named units. The proposed first-choice answer is supported. Keep held pending source-row comparison and current official-version confirmation.
- **990131 — section 5(2):** revise the answer choice to the exact clause wording: “ซื่อสัตย์สุจริต มีจิตสำนึกที่ดี และรับผิดชอบต่อหน้าที่”. Do not combine this with the separate “กล้าตัดสินใจและกระทำในสิ่งที่ถูกต้องชอบธรรม” standard in section 5(3). Keep held until the source row is updated and rechecked.
- **990132 — section 5:** the provision says the standards in paragraph one are an important basis for preparing state agencies' codes of ethics. The intended first-choice concept is supported. Keep held pending exact source-row/options and citation review.
- **GAP-NEW-029 — section 5(6):** the intended answer about applying the same criteria without unfair discrimination is supported by the statutory principle of fair performance of duties without discrimination. Keep held pending final wording/citation review.

The legal-source review improves the provision-level evidence but does **not** close the seven holds. The accessible State Administration Act consolidation used in the earlier pass identifies an older consolidation date; the newest official consolidated version must still be confirmed before legal sign-off. The Ethical Standards Act section 5 wording is supported by the Council of State-synced law record and a government-agency reproduction, but item-level source-row verification remains required.

### 9.3 Current disposition and no-write gates

- The 11 revised items remain pending; GAP-NEW-011 and GAP-NEW-028 have specific wording/format edits outstanding.
- All seven legal holds remain held pending the item-level and latest-version checks above.
- GAP-NEW-031 and GAP-NEW-032 remain replacement drafts, not accepted or import-ready.
- 990094 and GAP-NEW-030 remain excluded duplicates.
- The D1 table inventory previously inspected was not confirmed as the actual Staging database. Confirm the exact Staging database ID and schema before producing executable import SQL.
- No D1 writes, mappings, migrations, Blueprint/Practice Set activation, Feature Flag changes, PR merge, deployment, or Production changes were performed.


## 10. Follow-up checkpoint — revised drafts and legal-source currency (2026-12-27)

The source proposal was updated in commit 065f9b8b0c77cdd7262c43431aa7b849b1a044e2. This manifest checkpoint records the same changes and the remaining gates.

### 10.1 Revised draft text
- GAP-NEW-011 now asks about a visitor who does not know the responsible agency. The best response asks what type of certificate is needed and says the officer will check the responsible unit and submission point. Answer index remains 1 (zero-based).
- GAP-NEW-028 now separates B's spoken line (“She's away from her desk at the moment.”) from the question instruction. The instruction asks which response offers to take a message. Answer index remains 0 (zero-based).
- Both changed drafts require independent language review and a fresh duplicate screen before acceptance.

### 10.2 Legal wording findings
- 990131: the exact section 5(2) wording is “ซื่อสัตย์สุจริต มีจิตสำนึกที่ดี และรับผิดชอบต่อหน้าที่”. Section 5(3), “กล้าตัดสินใจและกระทำในสิ่งที่ถูกต้องชอบธรรม”, is a separate standard and must not be merged into the same answer choice. The proposal does not contain the complete legacy source row and the connected D1 database has not been confirmed as the actual Staging database. Therefore the correction is specified but the source row has not been changed; retain the legal hold.
- 990132: section 5 paragraph two supports using the seven standards as the principal basis for agency codes of ethics. Retain the hold until the exact source stem/options/explanation are checked.
- GAP-NEW-029: section 5(6) supports fair performance of duties without discrimination. Retain the hold until the exact item wording and citation are checked.
- 990088, 990090, 990117, 990141: the available government consolidated copy of the State Administration Act is through Amendment No. 8, B.E. 2553. A later authoritative consolidated version was not established in this pass. Keep all four on hold; do not treat a secondary mirror or an older consolidation as final current-law clearance.
- 990134: section 35 wording is confirmed: reasonable cause, request within seven days from the date of the oral order, and written confirmation by the issuing official. The exact legacy source row and answer/explanation still require item-level comparison and sign-off.

### 10.3 Source references
- State Administration Act and amendments, Government Public Relations Department: https://law.prd.go.th/th/content/page/index/id/234588
- Ethical Standards Act official Council of State law record: https://www.ocs.go.th/searchlaw/law-index/item/569
- Readable section 5 text, Council-of-State-synced legal text: https://lawplayer.com/th/act/ocs-%E0%B8%A10047-1B-0001/section/chapter-1
- GISTDA reproduction of Ethical Standards Act section 5: https://www.gistda.or.th/th/about/มาตรา-5-กำหนดให้มีมาตรฐานทางจริยธรรม/
- Administrative Procedure Act section 35: https://www.dla.go.th/work/kpinow/9law/law/law-cover-2539.pdf#page=11

### 10.4 Updated gate decision
The seven legal holds remain open. The 11 revised items remain pending final review. GAP-NEW-031 and GAP-NEW-032 remain unaccepted replacement drafts. The manifest remains **BLOCKED — NOT FINAL — NOT APPROVED FOR IMPORT**. No legacy source row, Staging D1 row, mapping, Blueprint/Practice Set state, Feature Flag, PR merge, deployment, or Production data was changed.


## 11. Final review snapshot and pre-import checklist — 2026-12-27

This section is the latest consolidated review snapshot and supersedes older checkpoints only where explicitly stated. It is **not** import approval. All checks against Staging were read-only.

### 11.1 Scope and count reconciliation

| Component | Count | Status |
|---|---:|---|
| Existing eligible Practice Bank rows | 43 | Eligible under the current API selection rule |
| Active rows in target Practice Bank | 52 | Includes 6 reserved and 3 pending-mapping rows |
| Legacy candidates after excluding duplicate 990094 | 26 | Candidate pool; 7 held pending legal/source-row review |
| New drafts after excluding duplicate GAP-NEW-030 and adding GAP-NEW-031/032 | 31 | Candidate pool; 10 revised items pending independent review, GAP-NEW-029 held, 031/032 still draft |
| Arithmetic ceiling | 100 | Planning only; not an approved import set |
| Non-held planning subtotal (not verified) | 80 | Arithmetic only; remaining legacy candidates and new drafts still require full content, answer-key, duplicate, and mapping sign-off |

The 52 active Practice Bank rows reconcile to 43 eligible, 6 reserved, and 3 not eligible because their only mapping is pending: ADD-006, ADD-007, and ADD-010. The six reserved rows are GAP-READ-002, GAP-READ-003, GAP-READ-005, GAP-READ-006, GAP-READ-007, and GAP-READ-009.

### 11.2 Revised 11-item review set

Ten new draft items: GAP-NEW-011–015 and GAP-NEW-024–028; plus legacy source row 990134.

- GAP-NEW-011 revised to ask for the certificate type and verify the responsible unit/submission point; answer 1 retained.
- GAP-NEW-012–015: answer keys 0, 1, 1, 1 retained; content is appropriate subject to independent Thai copyedit.
- GAP-NEW-024–026: answer keys 1, 0, 0 retained; content is appropriate subject to independent English copyedit.
- GAP-NEW-027 revised because the previous choices 2 and 3 also implied accepting help. The revised choice set makes answer 0 the only response that accepts the offer and asks for one specific task.
- GAP-NEW-028 separates B's spoken statement from the instruction; answer 0 retained.
- 990134 answer 0 (7 days) is correct, but the item must include the statutory condition “โดยมีเหตุอันสมควร”; the proposed full stem/explanation is recorded in the proposal document. The source D1 row remains unchanged.

All ten new drafts remain pending independent copyedit and duplicate sign-off. No answer-key changes are proposed in this review pass.

### 11.3 Eight held items

| ID | Provision | Disposition |
|---|---|---|
| 990088 | State Administration Act s.53 | Keyed choice provision-level plausible; hold for latest official consolidation and full source-row check |
| 990090 | State Administration Act s.52 | Act as legal form is provision-level supported; hold for latest official consolidation and source-row check |
| 990117 | State Administration Act ss.7, 52 | District is not listed as a juristic person in the cited provisions; hold for latest official consolidation and explanation check |
| 990141 | State Administration Act s.18 | Keyed ministry structure is provision-level plausible; hold for latest official consolidation and exact wording |
| 990131 | Ethical Standards Act s.5(2) | Current answer choice conflates separate standards; proposed exact replacement is in the proposal; no DB row edit |
| 990132 | Ethical Standards Act s.5, paragraph two | Keyed concept is correct; proposed statutory wording refinement is in the proposal; source row remains unchanged |
| GAP-NEW-029 | Ethical Standards Act s.5(6) | Intended principle is supported; final wording/citation and item review remain open |
| 990134 | Administrative Procedure Act s.35 | 7-day key is correct, but reasonable-cause condition is missing; revise proposal/source row only after separate approval |

The six legacy legal questions are 990088, 990090, 990117, 990141, 990131, and 990132. GAP-NEW-029 and 990134 are the additional two holds.

### 11.4 Duplicate exclusions and replacement drafts

- 990094 excluded as a semantic duplicate of 990137 (section 9 recourse period). 990137 has no approved legacy Blueprint mapping and cannot be counted as an eligible replacement.
- GAP-NEW-030 excluded as a duplicate learning objective of ADD-027 (Penal Code section 157).
- GAP-NEW-031 remains a draft replacement for the section 5 Tort Liability Act direct-defendant issue; distinct from 990136 (section 8 recourse threshold) and 990094/990137 (section 9 recourse period).
- GAP-NEW-032 remains a draft replacement on Penal Code section 149; distinct from ADD-027 on section 157.
- Both replacement drafts require independent legal/editorial approval and are not import-ready.

### 11.5 Staging verification — read-only

- Confirmed Staging database: kp_exam_platform_staging, ID 1c5fd65b-88d5-45da-90c0-543421f90576, matching the repository's Staging Wrangler config.
- The database contains 34 tables, including practice_questions, practice_question_blueprint_mappings, practice_exam_sets, questions, and the Blueprint tables.
- practice_questions and its mapping table have the expected fields/foreign-key relationships for the planned import path; no schema migration is needed merely to create these existing tables.
- Migration ledger is present through 0015_practice_question_selection_status.
- Target Blueprint and Practice Set remain draft.
- The earlier D1 ID for Production was not used for this inspection.
- Read-only query metadata reported zero rows written.

### 11.6 Pre-import checklist

Do not request import approval until every item below is checked and attached to the exact manifest revision:

1. [ ] Close all eight holds with exact source-row and legal-version evidence, or explicitly remove those items from the 100-item target and recalculate the Blueprint gap.
2. [ ] Complete independent copyedit and semantic duplicate review for all ten revised new drafts.
3. [ ] Approve or reject GAP-NEW-031 and GAP-NEW-032 individually; do not count either while still draft.
4. [ ] Reconfirm all 26 non-duplicate legacy candidates' stems, choices, answer indices, explanations, source references, and approved mappings.
5. [ ] Confirm exact target topic IDs and counts against every Blueprint topic; no topic may exceed its planned question count.
6. [ ] Reconcile exactly 100 distinct items (or explicitly revise the Blueprint target and approval record); exclude 990094 and GAP-NEW-030.
7. [ ] Verify the destination Practice Set ID, Blueprint ID, schema, unique constraints, foreign keys, and applied migration ledger immediately before import.
8. [ ] Create and verify a Staging snapshot/backup; record its identifier and restore test/rollback procedure.
9. [ ] Generate a deterministic import manifest with stable source refs, content hashes, correct indexes, topic mappings, and an idempotent write set.
10. [ ] Review SQL for INSERT-only behavior and explicit duplicate protection; ensure it cannot update/delete existing unrelated rows or touch legacy questions.
11. [ ] Run preflight duplicate, JSON choices, answer-index, FK, topic-count, and expected-row-count checks.
12. [ ] Obtain a separate explicit approval for the Staging import write. Mapping changes, Blueprint/Practice Set activation, Feature Flag changes, merge, and deployment each require their own approval.
13. [ ] After an approved import only, perform read-back counts, mapping/status checks, snapshot integrity checks, API selection tests, and rollback verification before considering activation.

### 11.7 Final gate decision

**BLOCKED — NOT FINAL / NOT APPROVED FOR IMPORT.** The current document is the final review snapshot, not a final import authorization. The 100-item arithmetic ceiling has not been proven import-ready; the 80-item non-held subtotal is arithmetic only, not an independently verified import-ready count. No Staging write, migration, source-row correction, mapping change, activation, Feature Flag change, merge, deployment, or Production change was performed.


## 12. Read-only source-row and legal verification — 2026-12-27

A direct read-only inspection of the confirmed Staging D1 database retrieved the complete source fields for legacy legal rows 990088, 990090, 990117, 990131, 990132, 990134, and 990141. All seven rows exist in `questions`; all seven have approved legacy Blueprint mappings:
- 990088, 990090, 990117, 990141 → `kpor-t15`
- 990131, 990132 → `kpor-t19`
- 990134 → `kpor-t17`

The read-back confirms the following dispositions:
- **990088:** answer index 3 is supported by the membership list in State Administration Act section 53; retain key and clarify explanation.
- **990090:** answer index 3 (Act) is supported by section 52 for establishing a province; retain key.
- **990117:** answer index 2 (district) is supported by sections 7 and 52; district is not included in the juristic-person lists; retain key and clarify explanation.
- **990141:** answer index 0 is the best available choice under section 18; refine the choice to “สำนักงานรัฐมนตรี สำนักงานปลัดกระทรวง และกรมหรือส่วนราชการที่เรียกชื่ออย่างอื่น”.
- **990131:** current stem and choice 0 combine the distinct section 5(2) and 5(3) standards. Revise the stem to focus on truthful reporting/non-concealment, replace choice 0 with the exact section 5(2) wording, and retain answer index 0.
- **990132:** retain answer index 0 but refine it to “ใช้เป็นหลักสำคัญในการจัดทำประมวลจริยธรรมของหน่วยงานของรัฐ”.
- **990134:** retain answer index 0 (7 days), but revise the stem and explanation to include “โดยมีเหตุอันสมควร” as required by section 35.
- **GAP-NEW-029:** answer index 1 is consistent with Ethical Standards Act section 5(6), “ปฏิบัติหน้าที่อย่างเป็นธรรมและไม่เลือกปฏิบัติ”; retain independent copyedit and citation review.

The State Administration Act provisions were checked against the available government legal implementation source and legal text mirrors; the official consolidated copy located in this pass is through Amendment No. 8, B.E. 2553. This verifies the provision-level rationale but does not establish that no later amendment exists. Keep a current official version check or independent legal sign-off as an import gate.

Source references:
- State Administration Act s.53: https://laws.md.go.th/laws-implement/home/detail/8/?sID=8
- State Administration Act ss.7, 52: https://deka.in.th/laws/พ0038-1b-0001/7 and https://deka.in.th/laws/พ0038-1b-0001/52
- State Administration Act s.18: https://lawplayer.com/th/article/ocs-%E0%B8%A30038-1B-0001/m-18
- Ethical Standards Act s.5: https://www.gistda.or.th/th/about/มาตรา-5-กำหนดให้มีมาตรฐานทางจริยธรรม/ and https://www.ocs.go.th/searchlaw/law-index/item/569
- Administrative Procedure Act s.35: https://www.dla.go.th/work/kpinow/9law/law/law-cover-2539.pdf#page=11

All seven legacy mappings were already approved; this is not authorization to copy or import the legacy rows. No source row, mapping, Practice Bank row, Blueprint/Practice Set status, Feature Flag, Migration, deployment, or Production data was changed. D1 read-only query metadata reported zero rows written.

**Gate impact:** the initial source-row retrieval gap is closed for these seven legacy items. Their proposed wording corrections, independent legal/editorial review, full audit of the remaining legacy candidates, and current-law-version sign-off remain open. The 100-item manifest remains **BLOCKED — NOT FINAL — NOT APPROVED FOR IMPORT**.
