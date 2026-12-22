-- KP e-Exam Platform: enforce AI simulation publication and attempt integrity.
-- Staging-only migration. Does not alter the general practice question/attempt tables.

-- A batch cannot be approved until it contains exactly the requested number
-- of questions and every question has an explicit review decision of approved.
CREATE TRIGGER IF NOT EXISTS trg_ai_batch_approve_guard
BEFORE UPDATE OF status ON ai_simulation_batches
WHEN NEW.status = 'approved'
BEGIN
  SELECT CASE
    WHEN OLD.status NOT IN ('draft', 'reviewing')
      THEN RAISE(ABORT, 'AI batch cannot be approved from its current status')
    WHEN (SELECT COUNT(*) FROM ai_simulation_questions WHERE batch_id = NEW.id)
         <> NEW.requested_count
      THEN RAISE(ABORT, 'AI batch question count does not match requested_count')
    WHEN EXISTS (
      SELECT 1 FROM ai_simulation_questions
       WHERE batch_id = NEW.id AND review_status <> 'approved'
    )
      THEN RAISE(ABORT, 'all AI questions must be approved before batch approval')
    WHEN NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL
      THEN RAISE(ABORT, 'batch approval requires reviewer identity and timestamp')
  END;
END;

-- Publishing is a separate, explicit step after approval. The publish action
-- must stamp all approved questions before changing the batch to published.
CREATE TRIGGER IF NOT EXISTS trg_ai_batch_publish_guard
BEFORE UPDATE OF status ON ai_simulation_batches
WHEN NEW.status = 'published'
BEGIN
  SELECT CASE
    WHEN OLD.status <> 'approved'
      THEN RAISE(ABORT, 'only an approved AI batch can be published')
    WHEN (SELECT COUNT(*) FROM ai_simulation_questions
           WHERE batch_id = NEW.id AND review_status = 'approved'
             AND published_at IS NOT NULL) <> NEW.requested_count
      THEN RAISE(ABORT, 'all approved AI questions must be stamped as published')
    WHEN NEW.published_at IS NULL
      THEN RAISE(ABORT, 'published batch requires published_at')
  END;
END;

-- Review decisions must be attributable to an Admin. Once a batch is
-- published, its question content and review decisions become immutable.
CREATE TRIGGER IF NOT EXISTS trg_ai_question_insert_pending
BEFORE INSERT ON ai_simulation_questions
WHEN NEW.review_status <> 'pending'
BEGIN
  SELECT RAISE(ABORT, 'new AI questions must start in pending review');
END;

CREATE TRIGGER IF NOT EXISTS trg_ai_question_review_guard
BEFORE UPDATE ON ai_simulation_questions
BEGIN
  SELECT CASE
    WHEN (SELECT status FROM ai_simulation_batches WHERE id = OLD.batch_id) = 'published'
      THEN RAISE(ABORT, 'published AI questions are immutable')
    WHEN NEW.batch_id <> OLD.batch_id
      THEN RAISE(ABORT, 'AI question cannot be moved between batches')
    WHEN NEW.review_status IN ('approved', 'rejected', 'needs_revision')
      AND (NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL)
      THEN RAISE(ABORT, 'AI review decision requires reviewer identity and timestamp')
  END;
END;

-- A simulation attempt must snapshot 100 distinct, already-published AI
-- questions. It cannot reference drafts, rejected questions, or practice-bank IDs.
CREATE TRIGGER IF NOT EXISTS trg_ai_attempt_insert_guard
BEFORE INSERT ON ai_simulation_attempts
BEGIN
  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM json_each(NEW.question_ids_json)
       WHERE type <> 'integer' OR value <= 0
    )
      THEN RAISE(ABORT, 'AI simulation snapshot must contain positive integer IDs')
    WHEN (SELECT COUNT(DISTINCT value) FROM json_each(NEW.question_ids_json)) <> 100
      THEN RAISE(ABORT, 'AI simulation snapshot must contain 100 unique IDs')
    WHEN EXISTS (
      SELECT 1
        FROM json_each(NEW.question_ids_json) selected
        LEFT JOIN ai_simulation_questions q ON q.id = selected.value
       WHERE q.id IS NULL OR q.review_status <> 'approved' OR q.published_at IS NULL
    )
      THEN RAISE(ABORT, 'AI simulation can use only published and approved AI questions')
    WHEN NEW.status <> 'in_progress'
      THEN RAISE(ABORT, 'new AI simulation attempts must start in progress')
  END;
END;

-- Keep the immutable question snapshot and fixed 180-minute duration intact.
CREATE TRIGGER IF NOT EXISTS trg_ai_attempt_snapshot_guard
BEFORE UPDATE OF question_ids_json, question_count, duration_seconds, user_id ON ai_simulation_attempts
BEGIN
  SELECT CASE
    WHEN NEW.question_ids_json <> OLD.question_ids_json
      THEN RAISE(ABORT, 'AI simulation question snapshot is immutable')
    WHEN NEW.question_count <> 100 OR NEW.duration_seconds <> 10800
      THEN RAISE(ABORT, 'AI simulation must remain 100 questions and 180 minutes')
    WHEN NEW.user_id <> OLD.user_id
      THEN RAISE(ABORT, 'AI simulation owner is immutable')
  END;
END;

-- Prevent concurrent active simulations for the same user, including races
-- between two start requests.
CREATE UNIQUE INDEX IF NOT EXISTS idx_ai_sim_one_active_attempt_per_user
  ON ai_simulation_attempts(user_id)
  WHERE status IN ('in_progress', 'paused');

-- Enforce the agreed 50-25-25 blueprint at the database boundary:
-- 25 Thai/verbal + 25 numerical = 50 analytical, 25 English, 25 civil-service.
CREATE TRIGGER IF NOT EXISTS trg_ai_attempt_blueprint_guard
BEFORE INSERT ON ai_simulation_attempts
BEGIN
  SELECT CASE
    WHEN (
      SELECT COUNT(*) FROM json_each(NEW.question_ids_json) selected
      JOIN ai_simulation_questions q ON q.id = CAST(selected.value AS INTEGER)
      WHERE q.subject_group_id = 'verbal'
    ) <> 25
      THEN RAISE(ABORT, 'AI simulation requires exactly 25 verbal questions')
    WHEN (
      SELECT COUNT(*) FROM json_each(NEW.question_ids_json) selected
      JOIN ai_simulation_questions q ON q.id = CAST(selected.value AS INTEGER)
      WHERE q.subject_group_id = 'numerical'
    ) <> 25
      THEN RAISE(ABORT, 'AI simulation requires exactly 25 numerical questions')
    WHEN (
      SELECT COUNT(*) FROM json_each(NEW.question_ids_json) selected
      JOIN ai_simulation_questions q ON q.id = CAST(selected.value AS INTEGER)
      WHERE q.subject_group_id = 'english'
    ) <> 25
      THEN RAISE(ABORT, 'AI simulation requires exactly 25 English questions')
    WHEN (
      SELECT COUNT(*) FROM json_each(NEW.question_ids_json) selected
      JOIN ai_simulation_questions q ON q.id = CAST(selected.value AS INTEGER)
      WHERE q.subject_group_id = 'civil-service'
    ) <> 25
      THEN RAISE(ABORT, 'AI simulation requires exactly 25 civil-service questions')
  END;
END;

CREATE TRIGGER IF NOT EXISTS trg_ai_question_taxonomy_guard
BEFORE INSERT ON ai_simulation_questions
BEGIN
  SELECT CASE
    WHEN NOT EXISTS (
      SELECT 1 FROM ai_simulation_batches b
       WHERE b.id = NEW.batch_id
         AND b.subject_group_id = NEW.subject_group_id
         AND (b.subcategory_id IS NULL OR b.subcategory_id = NEW.subcategory_id)
    )
      THEN RAISE(ABORT, 'AI question taxonomy must match its generation batch')
    WHEN NEW.subcategory_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM subcategories sc
       WHERE sc.id = NEW.subcategory_id
         AND sc.subject_group_id = NEW.subject_group_id
         AND sc.is_active = 1
    )
      THEN RAISE(ABORT, 'AI question subcategory must belong to its subject group')
  END;
END;

CREATE TRIGGER IF NOT EXISTS trg_ai_question_taxonomy_update_guard
BEFORE UPDATE OF subject_group_id, subcategory_id ON ai_simulation_questions
BEGIN
  SELECT CASE
    WHEN NOT EXISTS (
      SELECT 1 FROM ai_simulation_batches b
       WHERE b.id = NEW.batch_id
         AND b.subject_group_id = NEW.subject_group_id
         AND (b.subcategory_id IS NULL OR b.subcategory_id = NEW.subcategory_id)
    )
      THEN RAISE(ABORT, 'AI question taxonomy must match its generation batch')
    WHEN NEW.subcategory_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM subcategories sc
       WHERE sc.id = NEW.subcategory_id
         AND sc.subject_group_id = NEW.subject_group_id
         AND sc.is_active = 1
    )
      THEN RAISE(ABORT, 'AI question subcategory must belong to its subject group')
  END;
END;

CREATE TRIGGER IF NOT EXISTS trg_ai_attempt_status_guard
BEFORE UPDATE OF status, paused_at, remaining_seconds ON ai_simulation_attempts
BEGIN
  SELECT CASE
    WHEN OLD.status IN ('submitted', 'expired') AND NEW.status <> OLD.status
      THEN RAISE(ABORT, 'completed AI simulation attempts are terminal')
    WHEN OLD.status = 'paused' AND NEW.status NOT IN ('in_progress', 'expired')
      THEN RAISE(ABORT, 'paused AI simulation can only resume or expire')
    WHEN OLD.status = 'in_progress' AND NEW.status NOT IN ('paused', 'submitted', 'expired')
      THEN RAISE(ABORT, 'in-progress AI simulation has an invalid status transition')
    WHEN NEW.status = 'paused' AND (NEW.paused_at IS NULL OR NEW.remaining_seconds IS NULL)
      THEN RAISE(ABORT, 'paused AI simulation requires pause time and remaining seconds')
    WHEN NEW.status <> 'paused' AND (NEW.paused_at IS NOT NULL OR NEW.remaining_seconds IS NOT NULL)
      THEN RAISE(ABORT, 'non-paused AI simulation cannot retain pause state')
  END;
END;

-- Answer writes are accepted only while the owning attempt is in progress,
-- for a question in its snapshot, and for an existing choice index.
CREATE TRIGGER IF NOT EXISTS trg_ai_answer_insert_guard
BEFORE INSERT ON ai_simulation_answers
BEGIN
  SELECT CASE
    WHEN NOT EXISTS (
      SELECT 1
        FROM ai_simulation_attempts a, json_each(a.question_ids_json) selected
       WHERE a.id = NEW.attempt_id
         AND a.status = 'in_progress'
         AND a.deadline_at IS NOT NULL AND datetime(a.deadline_at) > datetime('now')
         AND selected.type = 'integer'
         AND selected.value = NEW.question_id
    )
      THEN RAISE(ABORT, 'AI answer must belong to an in-progress attempt snapshot')
    WHEN NEW.selected_index >= (
      SELECT json_array_length(q.choices)
        FROM ai_simulation_questions q WHERE q.id = NEW.question_id
    )
      THEN RAISE(ABORT, 'AI answer selected_index is outside question choices')
  END;
END;

CREATE TRIGGER IF NOT EXISTS trg_ai_answer_update_guard
BEFORE UPDATE OF attempt_id, question_id, selected_index ON ai_simulation_answers
BEGIN
  SELECT CASE
    WHEN NOT EXISTS (
      SELECT 1
        FROM ai_simulation_attempts a, json_each(a.question_ids_json) selected
       WHERE a.id = NEW.attempt_id
         AND a.status = 'in_progress'
         AND a.deadline_at IS NOT NULL AND datetime(a.deadline_at) > datetime('now')
         AND selected.type = 'integer'
         AND selected.value = NEW.question_id
    )
      THEN RAISE(ABORT, 'AI answer must belong to an in-progress attempt snapshot')
    WHEN NEW.selected_index < 0 OR NEW.selected_index >= (
      SELECT json_array_length(q.choices)
        FROM ai_simulation_questions q WHERE q.id = NEW.question_id
    )
      THEN RAISE(ABORT, 'AI answer selected_index is outside question choices')
  END;
END;



-- Preserve the scored result and submitted answers as an immutable record.
CREATE TRIGGER IF NOT EXISTS trg_ai_attempt_result_immutable
BEFORE UPDATE OF score, submitted_at ON ai_simulation_attempts
WHEN OLD.status IN ('submitted', 'expired')
BEGIN
  SELECT CASE
    WHEN NEW.score IS NOT OLD.score OR NEW.submitted_at IS NOT OLD.submitted_at
      THEN RAISE(ABORT, 'completed AI simulation result is immutable')
  END;
END;

CREATE TRIGGER IF NOT EXISTS trg_ai_answer_delete_guard
BEFORE DELETE ON ai_simulation_answers
WHEN (SELECT status FROM ai_simulation_attempts WHERE id = OLD.attempt_id) <> 'in_progress'
BEGIN
  SELECT RAISE(ABORT, 'answers of a non-active AI simulation cannot be deleted');
END;

INSERT OR IGNORE INTO kp_schema_migrations (id)
VALUES ('0011_ai_simulation_integrity');
