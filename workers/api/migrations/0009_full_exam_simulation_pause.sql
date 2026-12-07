-- KP e-Exam Platform: 100-question full simulation and server-authoritative pause/resume.
-- Rebuild the two related tables together so existing attempts and answers survive.
-- This migration is additive at the data level; it preserves every existing row and ID.

CREATE TABLE user_attempts_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  exam_year_id INTEGER NOT NULL,
  question_count INTEGER NOT NULL CHECK (question_count IN (10, 25, 50, 100)),
  mode TEXT NOT NULL DEFAULT 'practice'
    CHECK (mode IN ('practice', 'simulation', 'full_simulation')),
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'paused', 'submitted', 'expired')),
  question_ids_json TEXT NOT NULL
    CHECK (json_valid(question_ids_json) AND json_type(question_ids_json) = 'array'),
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  submitted_at TEXT,
  score INTEGER CHECK (score IS NULL OR score >= 0),
  time_limit_seconds INTEGER,
  deadline_at TEXT,
  exam_set_id INTEGER REFERENCES exam_sets(id) ON DELETE SET NULL,
  paused_at TEXT,
  remaining_seconds INTEGER CHECK (remaining_seconds IS NULL OR remaining_seconds >= 0),
  CHECK (
    (status = 'paused' AND mode = 'full_simulation'
      AND paused_at IS NOT NULL AND remaining_seconds IS NOT NULL)
    OR
    (status <> 'paused' AND paused_at IS NULL AND remaining_seconds IS NULL)
  ),
  CHECK (
    (mode = 'full_simulation' AND question_count = 100)
    OR
    (mode <> 'full_simulation' AND question_count IN (10, 25, 50))
  ),
  FOREIGN KEY (exam_year_id) REFERENCES exam_years(id) ON DELETE RESTRICT
);

INSERT INTO user_attempts_new (
  id, user_id, exam_year_id, question_count, mode, status, question_ids_json,
  started_at, submitted_at, score, time_limit_seconds, deadline_at, exam_set_id
)
SELECT
  id, user_id, exam_year_id, question_count, mode, status, question_ids_json,
  started_at, submitted_at, score, time_limit_seconds, deadline_at, exam_set_id
FROM user_attempts;

CREATE TABLE user_answers_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  attempt_id TEXT NOT NULL,
  question_id INTEGER NOT NULL,
  selected_index INTEGER NOT NULL CHECK (selected_index >= 0),
  answered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (attempt_id, question_id),
  FOREIGN KEY (attempt_id) REFERENCES user_attempts_new(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE RESTRICT
);

INSERT INTO user_answers_new (id, attempt_id, question_id, selected_index, answered_at)
SELECT id, attempt_id, question_id, selected_index, answered_at
FROM user_answers;

-- Drop the child table first so ON DELETE CASCADE cannot remove historical answers.
DROP TABLE user_answers;
DROP TABLE user_attempts;

ALTER TABLE user_attempts_new RENAME TO user_attempts;
ALTER TABLE user_answers_new RENAME TO user_answers;

CREATE INDEX idx_user_attempts_user_started
  ON user_attempts(user_id, started_at DESC);
CREATE INDEX idx_user_attempts_owner_status_started
  ON user_attempts(user_id, status, started_at DESC);
CREATE INDEX idx_user_attempts_exam_set
  ON user_attempts(exam_set_id, started_at DESC);

CREATE TRIGGER trg_attempts_require_profile_insert
BEFORE INSERT ON user_attempts
WHEN NOT EXISTS (SELECT 1 FROM profiles WHERE id = NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'attempt user_id must reference an authenticated profile');
END;

CREATE TRIGGER trg_attempts_require_profile_update
BEFORE UPDATE OF user_id ON user_attempts
WHEN NOT EXISTS (SELECT 1 FROM profiles WHERE id = NEW.user_id)
BEGIN
  SELECT RAISE(ABORT, 'attempt user_id must reference an authenticated profile');
END;

CREATE TRIGGER trg_attempts_validate_insert
BEFORE INSERT ON user_attempts
BEGIN
  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM json_each(NEW.question_ids_json)
       WHERE type <> 'integer' OR value <= 0
    )
      THEN RAISE(ABORT, 'question_ids_json must contain positive integer question ids')
    WHEN json_array_length(NEW.question_ids_json) <> NEW.question_count
      THEN RAISE(ABORT, 'question_ids_json count must match question_count')
    WHEN (
      SELECT COUNT(DISTINCT value) FROM json_each(NEW.question_ids_json)
    ) <> NEW.question_count
      THEN RAISE(ABORT, 'question_ids_json must contain unique question ids')
    WHEN EXISTS (
      SELECT 1
        FROM json_each(NEW.question_ids_json) selected
        LEFT JOIN questions q ON q.id = selected.value
       WHERE q.id IS NULL OR q.is_active <> 1
          OR (NEW.mode <> 'full_simulation' AND q.exam_year_id <> NEW.exam_year_id)
    )
      THEN RAISE(ABORT, 'attempt questions must be active and belong to the selected scope')
    WHEN NEW.score IS NOT NULL AND NEW.score > NEW.question_count
      THEN RAISE(ABORT, 'score cannot exceed question_count')
    WHEN NEW.mode = 'full_simulation' AND NEW.question_count <> 100
      THEN RAISE(ABORT, 'full simulation must contain exactly 100 questions')
    WHEN NEW.mode <> 'full_simulation' AND NEW.question_count = 100
      THEN RAISE(ABORT, '100 questions are reserved for full simulation')
  END;
END;

CREATE TRIGGER trg_attempts_validate_update
BEFORE UPDATE OF question_count, question_ids_json, exam_year_id, score, mode ON user_attempts
BEGIN
  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM json_each(NEW.question_ids_json)
       WHERE type <> 'integer' OR value <= 0
    )
      THEN RAISE(ABORT, 'question_ids_json must contain positive integer question ids')
    WHEN json_array_length(NEW.question_ids_json) <> NEW.question_count
      THEN RAISE(ABORT, 'question_ids_json count must match question_count')
    WHEN (
      SELECT COUNT(DISTINCT value) FROM json_each(NEW.question_ids_json)
    ) <> NEW.question_count
      THEN RAISE(ABORT, 'question_ids_json must contain unique question ids')
    WHEN EXISTS (
      SELECT 1
        FROM json_each(NEW.question_ids_json) selected
        LEFT JOIN questions q ON q.id = selected.value
       WHERE q.id IS NULL OR q.is_active <> 1
          OR (NEW.mode <> 'full_simulation' AND q.exam_year_id <> NEW.exam_year_id)
    )
      THEN RAISE(ABORT, 'attempt questions must be active and belong to the selected scope')
    WHEN NEW.score IS NOT NULL AND NEW.score > NEW.question_count
      THEN RAISE(ABORT, 'score cannot exceed question_count')
    WHEN NEW.mode = 'full_simulation' AND NEW.question_count <> 100
      THEN RAISE(ABORT, 'full simulation must contain exactly 100 questions')
    WHEN NEW.mode <> 'full_simulation' AND NEW.question_count = 100
      THEN RAISE(ABORT, '100 questions are reserved for full simulation')
  END;
END;

CREATE TRIGGER trg_answers_validate_insert
BEFORE INSERT ON user_answers
BEGIN
  SELECT CASE
    WHEN NOT EXISTS (
      SELECT 1
        FROM user_attempts a, json_each(a.question_ids_json) selected
       WHERE a.id = NEW.attempt_id
         AND selected.type = 'integer'
         AND selected.value = NEW.question_id
    )
      THEN RAISE(ABORT, 'answer question is not part of this attempt')
    WHEN NEW.selected_index < 0 OR NEW.selected_index >= (
      SELECT json_array_length(q.choices)
        FROM questions q WHERE q.id = NEW.question_id
    )
      THEN RAISE(ABORT, 'selected_index is outside question choices')
  END;
END;

CREATE TRIGGER trg_answers_validate_update
BEFORE UPDATE OF attempt_id, question_id, selected_index ON user_answers
BEGIN
  SELECT CASE
    WHEN NOT EXISTS (
      SELECT 1
        FROM user_attempts a, json_each(a.question_ids_json) selected
       WHERE a.id = NEW.attempt_id
         AND selected.type = 'integer'
         AND selected.value = NEW.question_id
    )
      THEN RAISE(ABORT, 'answer question is not part of this attempt')
    WHEN NEW.selected_index < 0 OR NEW.selected_index >= (
      SELECT json_array_length(q.choices)
        FROM questions q WHERE q.id = NEW.question_id
    )
      THEN RAISE(ABORT, 'selected_index is outside question choices')
  END;
END;

INSERT OR IGNORE INTO kp_schema_migrations (id)
VALUES ('0009_full_exam_simulation_pause');
