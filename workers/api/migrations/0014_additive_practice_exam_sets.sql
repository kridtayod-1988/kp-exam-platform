-- 0014_additive_practice_exam_sets.sql
-- Staging-first, additive only. No historical exam tables are rebuilt.
-- The practice bank is deliberately yearless.

CREATE TABLE practice_exam_sets (
  id TEXT PRIMARY KEY,
  set_key TEXT NOT NULL UNIQUE,
  blueprint_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','published','archived')),
  default_question_count INTEGER NOT NULL DEFAULT 100
    CHECK (default_question_count IN (10,25,50,100)),
  time_limit_seconds INTEGER CHECK (time_limit_seconds IS NULL OR time_limit_seconds > 0),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (blueprint_id) REFERENCES exam_blueprints(id) ON DELETE RESTRICT
);

CREATE TABLE practice_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  practice_exam_set_id TEXT NOT NULL,
  subcategory_id TEXT,
  question_text TEXT NOT NULL,
  passage TEXT,
  choices TEXT NOT NULL CHECK (json_valid(choices) AND json_type(choices) = 'array'),
  correct_index INTEGER NOT NULL CHECK (correct_index >= 0 AND correct_index < json_array_length(choices)),
  explanation TEXT,
  difficulty TEXT CHECK (difficulty IS NULL OR difficulty IN ('easy','medium','hard')),
  source_round TEXT NOT NULL DEFAULT 'manual',
  source_question_ref TEXT,
  source_file_name TEXT NOT NULL DEFAULT 'manual',
  quality_status TEXT NOT NULL DEFAULT 'unreviewed'
    CHECK (quality_status IN ('ready','corrected','needs_review','duplicate','unreviewed')),
  question_group_id TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (practice_exam_set_id) REFERENCES practice_exam_sets(id) ON DELETE RESTRICT,
  FOREIGN KEY (subcategory_id) REFERENCES subcategories(id) ON DELETE SET NULL,
  FOREIGN KEY (question_group_id) REFERENCES question_groups(id) ON DELETE SET NULL,
  UNIQUE (practice_exam_set_id, source_question_ref)
);

CREATE INDEX idx_practice_questions_set_active
  ON practice_questions(practice_exam_set_id, is_active, quality_status);
CREATE INDEX idx_practice_questions_subcategory
  ON practice_questions(subcategory_id);

CREATE TABLE practice_question_blueprint_mappings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  practice_question_id INTEGER NOT NULL,
  topic_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected')),
  mapped_by TEXT,
  reviewed_by TEXT,
  review_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT,
  UNIQUE (practice_question_id, topic_id),
  FOREIGN KEY (practice_question_id) REFERENCES practice_questions(id) ON DELETE CASCADE,
  FOREIGN KEY (topic_id) REFERENCES exam_blueprint_topics(id) ON DELETE RESTRICT,
  FOREIGN KEY (mapped_by) REFERENCES profiles(id) ON DELETE SET NULL,
  FOREIGN KEY (reviewed_by) REFERENCES profiles(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX idx_practice_blueprint_one_approved_topic
  ON practice_question_blueprint_mappings(practice_question_id)
  WHERE status = 'approved';
CREATE INDEX idx_practice_blueprint_topic_status
  ON practice_question_blueprint_mappings(topic_id, status);

CREATE TABLE practice_question_blueprint_mapping_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mapping_id INTEGER,
  practice_question_id INTEGER NOT NULL,
  topic_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('created','approved','rejected','reassigned')),
  actor_id TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (mapping_id) REFERENCES practice_question_blueprint_mappings(id) ON DELETE SET NULL,
  FOREIGN KEY (practice_question_id) REFERENCES practice_questions(id) ON DELETE CASCADE,
  FOREIGN KEY (topic_id) REFERENCES exam_blueprint_topics(id) ON DELETE RESTRICT,
  FOREIGN KEY (actor_id) REFERENCES profiles(id) ON DELETE SET NULL
);

CREATE TABLE practice_exam_set_legacy_questions (
  practice_exam_set_id TEXT NOT NULL,
  question_id INTEGER NOT NULL,
  topic_id TEXT NOT NULL,
  topic_position INTEGER NOT NULL CHECK (topic_position > 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (practice_exam_set_id, question_id),
  UNIQUE (practice_exam_set_id, topic_id, topic_position),
  FOREIGN KEY (practice_exam_set_id) REFERENCES practice_exam_sets(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id, topic_id)
    REFERENCES question_blueprint_mappings(question_id, topic_id) ON DELETE RESTRICT
);

CREATE TRIGGER trg_practice_legacy_membership_approved_insert
BEFORE INSERT ON practice_exam_set_legacy_questions
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM question_blueprint_mappings m
    JOIN questions q ON q.id = m.question_id
    WHERE m.question_id = NEW.question_id
      AND m.topic_id = NEW.topic_id
      AND m.status = 'approved' AND q.is_active = 1
  ) THEN RAISE(ABORT, 'PRACTICE_LEGACY_MAPPING_NOT_APPROVED') END;
END;

CREATE TRIGGER trg_practice_legacy_membership_approved_update
BEFORE UPDATE ON practice_exam_set_legacy_questions
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM question_blueprint_mappings m
    JOIN questions q ON q.id = m.question_id
    WHERE m.question_id = NEW.question_id
      AND m.topic_id = NEW.topic_id
      AND m.status = 'approved' AND q.is_active = 1
  ) THEN RAISE(ABORT, 'PRACTICE_LEGACY_MAPPING_NOT_APPROVED') END;
END;

CREATE TABLE practice_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  practice_exam_set_id TEXT NOT NULL,
  blueprint_id TEXT NOT NULL,
  blueprint_version INTEGER NOT NULL,
  blueprint_snapshot_json TEXT NOT NULL CHECK (json_valid(blueprint_snapshot_json)),
  question_count INTEGER NOT NULL CHECK (question_count IN (10,25,50,100)),
  mode TEXT NOT NULL CHECK (mode IN ('practice','full_simulation')),
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress','paused','submitted','expired')),
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  submitted_at TEXT,
  time_limit_seconds INTEGER CHECK (time_limit_seconds IS NULL OR time_limit_seconds > 0),
  deadline_at TEXT,
  paused_at TEXT,
  remaining_seconds INTEGER CHECK (remaining_seconds IS NULL OR remaining_seconds >= 0),
  score INTEGER CHECK (score IS NULL OR (score >= 0 AND score <= question_count)),
  section_scores_json TEXT CHECK (section_scores_json IS NULL OR json_valid(section_scores_json)),
  passed INTEGER CHECK (passed IS NULL OR passed IN (0,1)),
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE RESTRICT,
  FOREIGN KEY (practice_exam_set_id) REFERENCES practice_exam_sets(id) ON DELETE RESTRICT,
  FOREIGN KEY (blueprint_id) REFERENCES exam_blueprints(id) ON DELETE RESTRICT,
  CHECK (
    (status = 'paused' AND mode = 'full_simulation'
      AND paused_at IS NOT NULL AND remaining_seconds IS NOT NULL)
    OR
    (status <> 'paused' AND paused_at IS NULL AND remaining_seconds IS NULL)
  ),
  CHECK (
    (mode = 'full_simulation' AND question_count = 100)
    OR (mode = 'practice' AND question_count IN (10,25,50))
  )
);

CREATE INDEX idx_practice_attempts_user_started
  ON practice_attempts(user_id, started_at DESC);
CREATE INDEX idx_practice_attempts_set_status
  ON practice_attempts(practice_exam_set_id, status);

CREATE TABLE practice_attempt_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  attempt_id TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('legacy','practice')),
  question_id INTEGER,
  practice_question_id INTEGER,
  position INTEGER NOT NULL CHECK (position > 0),
  section_code TEXT NOT NULL,
  section_title_snapshot TEXT NOT NULL,
  section_sort_order INTEGER NOT NULL,
  topic_id TEXT NOT NULL,
  topic_title_snapshot TEXT NOT NULL,
  topic_sort_order INTEGER NOT NULL,
  topic_position INTEGER NOT NULL CHECK (topic_position > 0),
  question_text_snapshot TEXT NOT NULL,
  passage_title_snapshot TEXT,
  passage_content_snapshot TEXT,
  instruction_text_snapshot TEXT,
  choices_snapshot TEXT NOT NULL
    CHECK (json_valid(choices_snapshot) AND json_type(choices_snapshot) = 'array'),
  correct_index_snapshot INTEGER NOT NULL
    CHECK (correct_index_snapshot >= 0 AND correct_index_snapshot < json_array_length(choices_snapshot)),
  explanation_snapshot TEXT,
  difficulty_snapshot TEXT,
  subcategory_id_snapshot TEXT,
  subject_name_snapshot TEXT,
  source_ref_snapshot TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (
    (source_type = 'legacy' AND question_id IS NOT NULL AND practice_question_id IS NULL)
    OR
    (source_type = 'practice' AND practice_question_id IS NOT NULL AND question_id IS NULL)
  ),
  UNIQUE (attempt_id, position),
  UNIQUE (attempt_id, topic_id, topic_position),
  FOREIGN KEY (attempt_id) REFERENCES practice_attempts(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE RESTRICT,
  FOREIGN KEY (practice_question_id) REFERENCES practice_questions(id) ON DELETE RESTRICT,
  FOREIGN KEY (topic_id) REFERENCES exam_blueprint_topics(id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX idx_practice_attempt_legacy_question
  ON practice_attempt_items(attempt_id, question_id) WHERE question_id IS NOT NULL;
CREATE UNIQUE INDEX idx_practice_attempt_practice_question
  ON practice_attempt_items(attempt_id, practice_question_id) WHERE practice_question_id IS NOT NULL;
CREATE INDEX idx_practice_attempt_items_order
  ON practice_attempt_items(attempt_id, position);

CREATE TABLE practice_attempt_answers (
  attempt_item_id INTEGER PRIMARY KEY,
  selected_index INTEGER NOT NULL CHECK (selected_index >= 0),
  answered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (attempt_item_id) REFERENCES practice_attempt_items(id) ON DELETE CASCADE
);

CREATE TRIGGER trg_practice_answers_validate_insert
BEFORE INSERT ON practice_attempt_answers
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM practice_attempt_items i
    JOIN practice_attempts a ON a.id = i.attempt_id
    WHERE i.id = NEW.attempt_item_id AND a.status = 'in_progress'
  ) THEN RAISE(ABORT, 'PRACTICE_ATTEMPT_NOT_ACTIVE') END;
  SELECT CASE WHEN NEW.selected_index >= (
    SELECT json_array_length(i.choices_snapshot)
    FROM practice_attempt_items i WHERE i.id = NEW.attempt_item_id
  ) THEN RAISE(ABORT, 'PRACTICE_ANSWER_OPTION_OUT_OF_RANGE') END;
END;

CREATE TRIGGER trg_practice_answers_validate_update
BEFORE UPDATE ON practice_attempt_answers
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM practice_attempt_items i
    JOIN practice_attempts a ON a.id = i.attempt_id
    WHERE i.id = NEW.attempt_item_id AND a.status = 'in_progress'
  ) THEN RAISE(ABORT, 'PRACTICE_ATTEMPT_NOT_ACTIVE') END;
  SELECT CASE WHEN NEW.selected_index >= (
    SELECT json_array_length(i.choices_snapshot)
    FROM practice_attempt_items i WHERE i.id = NEW.attempt_item_id
  ) THEN RAISE(ABORT, 'PRACTICE_ANSWER_OPTION_OUT_OF_RANGE') END;
END;

INSERT INTO practice_exam_sets (
  id, set_key, blueprint_id, title, description,
  status, default_question_count, time_limit_seconds, is_active
) VALUES (
  'kpor-practice-blueprint-100-v1',
  'kpor-practice-blueprint-100-v1',
  'kpor-gpa3-100-v1',
  'ชุดฝึก ก.พ. ภาค ก. ตาม Blueprint 100 ข้อ',
  'ชุดฝึกแยกจากข้อสอบย้อนหลัง ไม่ผูกกับปีสอบ',
  'draft', 100, 10800, 1
);

INSERT INTO practice_exam_set_legacy_questions (
  practice_exam_set_id, question_id, topic_id, topic_position
)
SELECT
  'kpor-practice-blueprint-100-v1',
  m.question_id,
  m.topic_id,
  ROW_NUMBER() OVER (PARTITION BY m.topic_id ORDER BY m.question_id)
FROM question_blueprint_mappings m
JOIN questions q ON q.id = m.question_id
WHERE m.status = 'approved' AND q.is_active = 1
  AND m.topic_id IN (
    'kpor-t01','kpor-t02','kpor-t05','kpor-t06','kpor-t09',
    'kpor-t12','kpor-t13','kpor-t15','kpor-t16','kpor-t17',
    'kpor-t18','kpor-t19'
  );

INSERT INTO kp_schema_migrations (id)
VALUES ('0014_additive_practice_exam_sets');
