-- KP e-Exam Platform: isolated AI-generated full-simulation bank.
-- Apply to Staging only after review. This schema is intentionally separate
-- from questions, user_attempts, and user_answers (the general practice bank).

CREATE TABLE IF NOT EXISTS ai_simulation_batches (
  id TEXT PRIMARY KEY,
  created_by TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('gemini', 'anthropic')),
  model TEXT NOT NULL,
  subject_group_id TEXT NOT NULL,
  subcategory_id TEXT,
  requested_count INTEGER NOT NULL CHECK (requested_count BETWEEN 1 AND 100),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'reviewing', 'approved', 'rejected', 'published')),
  generation_notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_by TEXT,
  reviewed_at TEXT,
  published_at TEXT,
  FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE RESTRICT,
  FOREIGN KEY (reviewed_by) REFERENCES profiles(id) ON DELETE RESTRICT,
  FOREIGN KEY (subject_group_id) REFERENCES subject_groups(id) ON DELETE RESTRICT,
  FOREIGN KEY (subcategory_id) REFERENCES subcategories(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS ai_simulation_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  batch_id TEXT NOT NULL,
  subject_group_id TEXT NOT NULL,
  subcategory_id TEXT,
  question_text TEXT NOT NULL,
  passage TEXT,
  choices TEXT NOT NULL CHECK (json_valid(choices) AND json_type(choices) = 'array'
    AND json_array_length(choices) BETWEEN 2 AND 6),
  correct_index INTEGER NOT NULL CHECK (
    correct_index >= 0 AND correct_index < json_array_length(choices)
  ),
  explanation TEXT NOT NULL,
  difficulty TEXT NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  review_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending', 'approved', 'rejected', 'needs_revision')),
  review_note TEXT,
  reviewed_by TEXT,
  reviewed_at TEXT,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (batch_id) REFERENCES ai_simulation_batches(id) ON DELETE CASCADE,
  FOREIGN KEY (subject_group_id) REFERENCES subject_groups(id) ON DELETE RESTRICT,
  FOREIGN KEY (subcategory_id) REFERENCES subcategories(id) ON DELETE SET NULL,
  FOREIGN KEY (reviewed_by) REFERENCES profiles(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_ai_sim_questions_review
  ON ai_simulation_questions(review_status, subject_group_id, subcategory_id);
CREATE INDEX IF NOT EXISTS idx_ai_sim_questions_batch
  ON ai_simulation_questions(batch_id, id);

-- Separate attempt lifecycle so AI simulation questions never enter the
-- general practice attempt/answer foreign-key graph.
CREATE TABLE IF NOT EXISTS ai_simulation_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  blueprint_json TEXT NOT NULL CHECK (json_valid(blueprint_json)),
  question_ids_json TEXT NOT NULL CHECK (json_valid(question_ids_json)
    AND json_type(question_ids_json) = 'array'
    AND json_array_length(question_ids_json) = 100),
  question_count INTEGER NOT NULL DEFAULT 100 CHECK (question_count = 100),
  duration_seconds INTEGER NOT NULL DEFAULT 10800 CHECK (duration_seconds = 10800),
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'paused', 'submitted', 'expired')),
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deadline_at TEXT,
  paused_at TEXT,
  remaining_seconds INTEGER CHECK (remaining_seconds IS NULL OR remaining_seconds >= 0),
  submitted_at TEXT,
  score INTEGER CHECK (score IS NULL OR (score >= 0 AND score <= 100)),
  FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS ai_simulation_answers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  attempt_id TEXT NOT NULL,
  question_id INTEGER NOT NULL,
  selected_index INTEGER NOT NULL CHECK (selected_index >= 0),
  answered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (attempt_id, question_id),
  FOREIGN KEY (attempt_id) REFERENCES ai_simulation_attempts(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES ai_simulation_questions(id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_ai_sim_attempts_user_started
  ON ai_simulation_attempts(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_sim_answers_attempt
  ON ai_simulation_answers(attempt_id, question_id);

INSERT OR IGNORE INTO kp_schema_migrations (id)
VALUES ('0010_ai_generated_simulation_bank');
