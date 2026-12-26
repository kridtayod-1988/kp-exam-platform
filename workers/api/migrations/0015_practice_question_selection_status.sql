-- 0015_practice_question_selection_status.sql
-- Additive Staging migration. Keeps content quality separate from exam eligibility.
-- Existing rows default to available; the six designated Reading reserve rows are
-- explicitly marked reserve and must be excluded by every practice-bank selector.

ALTER TABLE practice_questions
  ADD COLUMN selection_status TEXT NOT NULL DEFAULT 'available'
  CHECK (selection_status IN ('available','reserve'));

CREATE INDEX idx_practice_questions_selection
  ON practice_questions(practice_exam_set_id, selection_status, is_active, quality_status);

UPDATE practice_questions
   SET selection_status = 'reserve',
       updated_at = CURRENT_TIMESTAMP
 WHERE source_question_ref IN (
   'GAP-READ-002',
   'GAP-READ-003',
   'GAP-READ-005',
   'GAP-READ-006',
   'GAP-READ-007',
   'GAP-READ-009'
 )
   AND practice_exam_set_id = 'kpor-practice-blueprint-100-v1';

INSERT INTO kp_schema_migrations (id)
VALUES ('0015_practice_question_selection_status');
