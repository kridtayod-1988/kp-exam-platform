# KP-EXAM — ADD-001–ADD-040 Final Review & Blueprint Mapping Proposal

**Scope:** Staging review only. This document is a proposal; it does not approve mappings, change question status, publish the Blueprint/set, enable feature flags, or deploy.

**Source of truth:** `KP-EXAM_ADD-001-040_final_review_manifest.csv` and Staging D1 rows in `kpor-practice-blueprint-100-v1`, read on 2026-12-26.

## 1. Review outcome for the 26 ADD rows already in Staging

All 26 rows currently read back as `quality_status=ready`, `is_active=1`, `selection_status=available`, and mapping `pending`. The stored `correct_index` is zero-based and matches the option number in the manifest after subtracting one.

| Ref | Correct index | Review | Proposed Blueprint topic | Proposed disposition |
|---|---:|---|---|---|
| ADD-001 | 1 | Difference pattern +7,+15,+23,+31; next +39 = 187 | kpor-t01 | Map proposal |
| ADD-002 | 1 | Repeated rule ×2+2; next 158 | kpor-t01 | Map proposal |
| ADD-003 | 0 | Differences are 3²,5²,7²,9²; next difference 11²; answer 409 | kpor-t01 | Map proposal |
| ADD-004 | 1 | Odd/even positions form +3 and +6 sequences; answer 41 | kpor-t01 | Map proposal |
| ADD-005 | 3 | From term 3 onward each term is sum of prior two; answer 299 | kpor-t01 | Map proposal |
| ADD-006 | 2 | Doubling sequence; answer 3.2 | kpor-t01 | Hold as alternate; topic target already filled by five stronger varied items |
| ADD-007 | 1 | Second-difference pattern gives -120, but extrapolation is less uniquely constrained than the other sequence items | kpor-t01 | Hold for academic review; do not approve yet |
| ADD-008 | 1 | Evaluate inner operation then outer operation; answer 43 | kpor-t03 | Map proposal |
| ADD-009 | 1 | LCM(12,18,24)=72 minutes; 08:00 + 72 min = 09:12 | kpor-t02 | Map proposal |
| ADD-010 | 3 | Left-to-right custom operation gives -10 | kpor-t03 | Hold as alternate; topic target is one |
| ADD-014 | 0 | 40,000×140%=56,000; less 5%=53,200 | kpor-t02 | Map proposal |
| ADD-016 | 0 | Inclusion-exclusion; total 85 | kpor-t02 | Map proposal |
| ADD-017 | 0 | Source-to-content relation: book/knowledge and food/nutrients | kpor-t05 | Map proposal |
| ADD-019 | 0 | Professional role to recipient: teacher/student and doctor/patient | kpor-t05 | Map proposal |
| ADD-022 | 2 | Department of Provincial Administration is a central-government department; district office is regional | kpor-t15 | Map proposal |
| ADD-023 | 0 | Dissolution of a central-government agency under section 7 is by Royal Decree under section 8 quarter | kpor-t15 | Map proposal |
| ADD-024 | 0 | Administrative Procedure Act section 37: material facts, cited law, and reasons supporting discretion | kpor-t17 | Map proposal |
| ADD-026 | 1 | Royal Decree section 45: ก.พ.ร. sets criteria, methods, and timing; independent panel conducts the evaluation | kpor-t16 | Map proposal; tighten legal_reference to section 45 |
| ADD-027 | 2 | Wording matches Penal Code section 157 elements | kpor-t20 | Map proposal |
| ADD-031 | 0 | Possessive relative pronoun “whose” | kpor-t13 | Map proposal |
| ADD-032 | 2 | Superlative “tallest” | kpor-t13 | Map proposal |
| ADD-034 | 2 | Present participle “barking” modifies “dog” | kpor-t13 | Map proposal |
| ADD-035 | 1 | “Efficient” means effective with little waste | kpor-t12 | Map proposal |
| ADD-037 | 0 | Modal “will” takes base verb “implement” | kpor-t13 | Map proposal |
| ADD-038 | 1 | “Some” is the natural determiner in this affirmative quantity context | kpor-t13 | Map proposal |
| ADD-040 | 0 | “Be interested in” + gerund; semantic fit is vocabulary/expressions | kpor-t12 | Remap proposal from kpor-t13 to kpor-t12 |

## 2. Mapping proposal — not yet approved

| Blueprint topic | Target | Proposed ADD refs | Proposed count | Remaining gap |
|---|---:|---|---:|---:|
| kpor-t01 Sequence | 5 | ADD-001–005 | 5 | 0 |
| kpor-t02 General mathematics | 4 | ADD-009, ADD-014, ADD-016 | 3 | 1 |
| kpor-t03 Operators | 1 | ADD-008 | 1 | 0 |
| kpor-t05 Analogy | 5 | ADD-017, ADD-019 | 2 | 3 |
| kpor-t12 English vocabulary/expressions | 5 | ADD-035, ADD-040 | 2 | 3 |
| kpor-t13 English sentence structure | 5 | ADD-031, ADD-032, ADD-034, ADD-037, ADD-038 | 5 | 0 |
| kpor-t15 State Administration Act | 6 | ADD-022, ADD-023 | 2 | 4 |
| kpor-t16 Good Governance Decree | 6 | ADD-026 | 1 | 5 |
| kpor-t17 Administrative Procedure Act | 6 | ADD-024 | 1 | 5 |
| kpor-t20 Penal Code | 2 | ADD-027 | 1 | 1 |

**Proposed ADD mapping total: 23.** Three eligible rows are held as alternates/review items: ADD-006, ADD-007, and ADD-010. This prevents mapping counts from exceeding the current topic targets. ADD-018 and ADD-020 remain excluded from this imported batch because their analogies have multiple defensible answers. Other ADD rows excluded earlier for duplicates or no exact Blueprint topic remain excluded.

## 3. Existing GAP mapping status confirmed on Staging

- GAP-SYM-001–010: 10 approved, available, ready; mapped to kpor-t06.
- GAP-READ-001, 004, 008, 010–016: 10 approved, available, ready; mapped to kpor-t14.
- GAP-READ-002, 003, 005, 006, 007, 009: pending and `selection_status=reserve`; excluded from selection.

## 4. Staging readiness

The ADD rows are still pending and are not selectable by the Practice Bank API until approved. The Blueprint and practice set remain draft. Even if all 23 proposed ADD mappings are approved, the complete 100-question Blueprint remains incomplete: several topics have no eligible questions and the remaining topic deficits must be filled before publication.

**Required next approval:** approve or revise the 23 proposed ADD mappings and the three held-item dispositions. No mapping status, question selection status, Blueprint status, practice-set status, feature flag, or deployment was changed while preparing this review.

## 5. Legal reference checks

- ADD-022: State Administration Act B.E. 2534, section 7(4), central administration includes departments. [Section 7](https://deka.in.th/laws/%E0%B8%A30038-1b-0001/7)
- ADD-023: State Administration Act B.E. 2534, section 8 quarter, dissolution of a section 7 agency is by Royal Decree. [Section 8 quarter](https://deka.in.th/laws/%E0%B8%A30038-1b-0001/8%20%E0%B8%88%E0%B8%B1%E0%B8%95%E0%B8%A7%E0%B8%B2)
- ADD-024: Administrative Procedure Act B.E. 2539, section 37. [Section 37](https://deka.in.th/laws/%E0%B8%A70028-1b-0001/37) and [Department of Local Administration copy](https://www.dla.go.th/work/kpinow/9law/law/law-cover-2539.pdf#page=12)
- ADD-026: Royal Decree on Criteria and Procedures for Good Governance B.E. 2546, section 45. [Department of Provincial Administration reference](https://dop.go.th/download/implementation/th1642664885-1403_1.pdf#page=53)
- ADD-027: Penal Code, section 157. [Section 157](https://deka.in.th/laws/pc/157)

Legal citations are recorded for academic verification; before public release, confirm the current consolidated statutory text and any later amendments against the official Royal Gazette or Council of State source.
