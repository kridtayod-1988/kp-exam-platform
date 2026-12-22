-- 0012: KPOR relational question groups, reusable exam-set links,
-- attempt ordering snapshots, server-side answer integrity and GPA3 blueprint.
-- Additive migration: preserves existing question/attempt/answer rows.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS question_groups (
  id TEXT PRIMARY KEY,
  passage_title TEXT,
  passage_content TEXT NOT NULL,
  instruction_text TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE questions ADD COLUMN question_group_id TEXT
  REFERENCES question_groups(id) ON DELETE SET NULL;

ALTER TABLE ai_simulation_questions ADD COLUMN question_group_id TEXT
  REFERENCES question_groups(id) ON DELETE SET NULL;

-- Preserve shared passages as one group per identical source passage in each bank.
INSERT OR IGNORE INTO question_groups (id, passage_content)
SELECT 'qg-q-' || MIN(id), passage
  FROM questions
 WHERE passage IS NOT NULL AND length(trim(passage)) > 0
 GROUP BY passage;

UPDATE questions
   SET question_group_id = (
     SELECT id FROM question_groups
      WHERE id LIKE 'qg-q-%' AND passage_content = questions.passage
      ORDER BY id LIMIT 1
   )
 WHERE passage IS NOT NULL AND length(trim(passage)) > 0;

INSERT OR IGNORE INTO question_groups (id, passage_content)
SELECT 'qg-ai-' || MIN(id), passage
  FROM ai_simulation_questions
 WHERE passage IS NOT NULL AND length(trim(passage)) > 0
 GROUP BY passage;

UPDATE ai_simulation_questions
   SET question_group_id = (
     SELECT id FROM question_groups
      WHERE id LIKE 'qg-ai-%' AND passage_content = ai_simulation_questions.passage
      ORDER BY id LIMIT 1
   )
 WHERE passage IS NOT NULL AND length(trim(passage)) > 0;

CREATE INDEX IF NOT EXISTS idx_questions_question_group
  ON questions(question_group_id);
CREATE INDEX IF NOT EXISTS idx_ai_sim_questions_question_group
  ON ai_simulation_questions(question_group_id);

-- A reusable question bank can now feed many historical/curated exam sets.
-- Keep questions.exam_set_id as a compatibility field for the current API.
CREATE TABLE IF NOT EXISTS exam_set_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_set_id INTEGER NOT NULL,
  question_id INTEGER NOT NULL,
  position INTEGER NOT NULL CHECK (position > 0),
  section_code TEXT,
  topic_id TEXT,
  question_group_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (exam_set_id, question_id),
  UNIQUE (exam_set_id, position),
  FOREIGN KEY (exam_set_id) REFERENCES exam_sets(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE RESTRICT,
  FOREIGN KEY (question_group_id) REFERENCES question_groups(id) ON DELETE SET NULL
);

INSERT OR IGNORE INTO exam_set_questions
  (exam_set_id, question_id, position, question_group_id)
SELECT exam_set_id, id,
       ROW_NUMBER() OVER (PARTITION BY exam_set_id ORDER BY id),
       question_group_id
  FROM questions
 WHERE exam_set_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_exam_set_questions_order
  ON exam_set_questions(exam_set_id, position);

CREATE TABLE IF NOT EXISTS exam_blueprints (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  education_level TEXT NOT NULL,
  total_questions INTEGER NOT NULL CHECK (total_questions > 0),
  duration_seconds INTEGER NOT NULL CHECK (duration_seconds > 0),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','active','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS exam_blueprint_sections (
  id TEXT PRIMARY KEY,
  blueprint_id TEXT NOT NULL,
  section_code TEXT NOT NULL,
  title TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  question_count INTEGER NOT NULL CHECK (question_count > 0),
  pass_percent REAL NOT NULL CHECK (pass_percent BETWEEN 0 AND 100),
  FOREIGN KEY (blueprint_id) REFERENCES exam_blueprints(id) ON DELETE CASCADE,
  UNIQUE (blueprint_id, section_code),
  UNIQUE (blueprint_id, sort_order)
);

CREATE TABLE IF NOT EXISTS exam_blueprint_topics (
  id TEXT PRIMARY KEY,
  section_id TEXT NOT NULL,
  topic_code TEXT NOT NULL,
  title TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  question_count INTEGER NOT NULL CHECK (question_count > 0),
  FOREIGN KEY (section_id) REFERENCES exam_blueprint_sections(id) ON DELETE CASCADE,
  UNIQUE (section_id, topic_code),
  UNIQUE (section_id, sort_order)
);

INSERT OR IGNORE INTO exam_blueprints
  (id, title, education_level, total_questions, duration_seconds, status, version)
VALUES
  ('kpor-gpa3-100-v1', 'KPOR e-Exam ภาค ก. ระดับปริญญาตรี 100 ข้อ',
   'bachelor', 100, 10800, 'draft', 1);

INSERT OR IGNORE INTO exam_blueprint_sections
  (id, blueprint_id, section_code, title, sort_order, question_count, pass_percent)
VALUES
  ('kpor-gpa3-part-1', 'kpor-gpa3-100-v1', 'part-1', 'ความสามารถในการคิดวิเคราะห์ (คณิตศาสตร์และภาษาไทย)', 1, 50, 60),
  ('kpor-gpa3-part-2', 'kpor-gpa3-100-v1', 'part-2', 'ภาษาอังกฤษ', 2, 25, 50),
  ('kpor-gpa3-part-3', 'kpor-gpa3-100-v1', 'part-3', 'ความรู้และลักษณะการเป็นข้าราชการที่ดี', 3, 25, 60);

INSERT OR IGNORE INTO exam_blueprint_topics
  (id, section_id, topic_code, title, sort_order, question_count)
VALUES
  ('kpor-t01','kpor-gpa3-part-1','math-series','คณิตศาสตร์: อนุกรม',1,5),
  ('kpor-t02','kpor-gpa3-part-1','math-general','คณิตศาสตร์: คณิตศาสตร์ทั่วไป',2,4),
  ('kpor-t03','kpor-gpa3-part-1','math-operate','คณิตศาสตร์: โอเปอเรต',3,1),
  ('kpor-t04','kpor-gpa3-part-1','math-table','คณิตศาสตร์: ตาราง',4,5),
  ('kpor-t05','kpor-gpa3-part-1','math-analogy','คณิตศาสตร์: อุปมาอุปไมย',5,5),
  ('kpor-t06','kpor-gpa3-part-1','math-symbolic','คณิตศาสตร์: เงื่อนไขสัญลักษณ์',6,10),
  ('kpor-t07','kpor-gpa3-part-1','math-verbal','คณิตศาสตร์: เงื่อนไขภาษา',7,5),
  ('kpor-t08','kpor-gpa3-part-1','thai-conversation','ภาษาไทย: ประโยคสนทนา',8,5),
  ('kpor-t09','kpor-gpa3-part-1','thai-short-reading','ภาษาไทย: บทความสั้น',9,5),
  ('kpor-t10','kpor-gpa3-part-1','thai-long-reading','ภาษาไทย: บทความยาว',10,5),
  ('kpor-t11','kpor-gpa3-part-2','english-conversation','ภาษาอังกฤษ: ประโยคสนทนา',1,5),
  ('kpor-t12','kpor-gpa3-part-2','english-vocabulary','ภาษาอังกฤษ: คำศัพท์และสำนวน',2,5),
  ('kpor-t13','kpor-gpa3-part-2','english-structure','ภาษาอังกฤษ: โครงสร้างประโยค',3,5),
  ('kpor-t14','kpor-gpa3-part-2','english-reading','ภาษาอังกฤษ: อ่านจับใจความ',4,10),
  ('kpor-t15','kpor-gpa3-part-3','law-admin-2534','กฎหมาย: พ.ร.บ.ระเบียบบริหารราชการแผ่นดิน พ.ศ. 2534',1,6),
  ('kpor-t16','kpor-gpa3-part-3','law-good-governance-2546','กฎหมาย: พ.ร.ฎ.บริหารบ้านเมืองที่ดี พ.ศ. 2546',2,6),
  ('kpor-t17','kpor-gpa3-part-3','law-admin-procedure-2539','กฎหมาย: พ.ร.บ.วิธีปฏิบัติราชการทางปกครอง พ.ศ. 2539',3,6),
  ('kpor-t18','kpor-gpa3-part-3','law-tort-2539','กฎหมาย: พ.ร.บ.ความรับผิดทางละเมิดของเจ้าหน้าที่ พ.ศ. 2539',4,2),
  ('kpor-t19','kpor-gpa3-part-3','law-ethics-2562','กฎหมาย: พ.ร.บ.มาตรฐานทางจริยธรรม พ.ศ. 2562',5,3),
  ('kpor-t20','kpor-gpa3-part-3','law-criminal-duty','กฎหมาย: ประมวลกฎหมายอาญา (ความผิดต่อตำแหน่งหน้าที่)',6,2);

-- Admin-reviewed mapping only: no existing bank question is auto-classified.
CREATE TABLE IF NOT EXISTS question_blueprint_mappings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question_id INTEGER NOT NULL,
  topic_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected')),
  mapped_by TEXT,
  reviewed_by TEXT,
  review_note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at TEXT,
  UNIQUE (question_id, topic_id),
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
  FOREIGN KEY (topic_id) REFERENCES exam_blueprint_topics(id) ON DELETE CASCADE,
  FOREIGN KEY (mapped_by) REFERENCES profiles(id) ON DELETE SET NULL,
  FOREIGN KEY (reviewed_by) REFERENCES profiles(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_question_blueprint_one_approved_topic
  ON question_blueprint_mappings(question_id) WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS idx_question_blueprint_topic_status
  ON question_blueprint_mappings(topic_id, status);

CREATE TABLE IF NOT EXISTS question_blueprint_mapping_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mapping_id INTEGER,
  question_id INTEGER NOT NULL,
  topic_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('created','approved','rejected','reassigned')),
  actor_id TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (mapping_id) REFERENCES question_blueprint_mappings(id) ON DELETE SET NULL,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
  FOREIGN KEY (topic_id) REFERENCES exam_blueprint_topics(id) ON DELETE CASCADE,
  FOREIGN KEY (actor_id) REFERENCES profiles(id) ON DELETE SET NULL
);

-- Immutable question order per attempt. Supports both the regular and AI
-- simulation attempt tables without conflating their question ID namespaces.
CREATE TABLE IF NOT EXISTS exam_attempt_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_attempt_id TEXT,
  ai_simulation_attempt_id TEXT,
  question_id INTEGER,
  ai_simulation_question_id INTEGER,
  position INTEGER NOT NULL CHECK (position > 0),
  section_code TEXT,
  topic_id TEXT,
  question_group_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ((user_attempt_id IS NOT NULL) + (ai_simulation_attempt_id IS NOT NULL) = 1),
  CHECK ((question_id IS NOT NULL) + (ai_simulation_question_id IS NOT NULL) = 1),
  FOREIGN KEY (user_attempt_id) REFERENCES user_attempts(id) ON DELETE CASCADE,
  FOREIGN KEY (ai_simulation_attempt_id) REFERENCES ai_simulation_attempts(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE RESTRICT,
  FOREIGN KEY (ai_simulation_question_id) REFERENCES ai_simulation_questions(id) ON DELETE RESTRICT,
  FOREIGN KEY (topic_id) REFERENCES exam_blueprint_topics(id) ON DELETE SET NULL,
  FOREIGN KEY (question_group_id) REFERENCES question_groups(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_exam_attempt_questions_user_position
  ON exam_attempt_questions(user_attempt_id, position) WHERE user_attempt_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_exam_attempt_questions_ai_position
  ON exam_attempt_questions(ai_simulation_attempt_id, position) WHERE ai_simulation_attempt_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_exam_attempt_questions_user_question
  ON exam_attempt_questions(user_attempt_id, question_id)
  WHERE user_attempt_id IS NOT NULL AND question_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_exam_attempt_questions_ai_question
  ON exam_attempt_questions(ai_simulation_attempt_id, ai_simulation_question_id)
  WHERE ai_simulation_attempt_id IS NOT NULL AND ai_simulation_question_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_exam_attempt_questions_topic_order
  ON exam_attempt_questions(topic_id, position);

-- Backfill exact historical question order from existing JSON snapshots.
INSERT OR IGNORE INTO exam_attempt_questions
  (user_attempt_id, question_id, position, section_code, question_group_id)
SELECT ua.id, q.id, CAST(j.key AS INTEGER) + 1,
       sg.id, q.question_group_id
  FROM user_attempts ua
  JOIN json_each(ua.question_ids_json) j
  JOIN questions q ON q.id = CAST(j.value AS INTEGER)
  LEFT JOIN subcategories sc ON sc.id = q.subcategory_id
  LEFT JOIN subject_groups sg ON sg.id = sc.subject_group_id
 WHERE json_valid(ua.question_ids_json);

INSERT OR IGNORE INTO exam_attempt_questions
  (ai_simulation_attempt_id, ai_simulation_question_id, position, section_code, question_group_id)
SELECT aa.id, q.id, CAST(j.key AS INTEGER) + 1,
       q.subject_group_id, q.question_group_id
  FROM ai_simulation_attempts aa
  JOIN json_each(aa.question_ids_json) j
  JOIN ai_simulation_questions q ON q.id = CAST(j.value AS INTEGER)
 WHERE json_valid(aa.question_ids_json);

-- Existing user_answers and ai_simulation_answers already have UNIQUE
-- (attempt_id, question_id). These triggers additionally enforce attempt
-- membership, answer range, and server-owned attempt lifecycle at DB level.
CREATE TRIGGER IF NOT EXISTS trg_user_answers_validate_insert
BEFORE INSERT ON user_answers
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM user_attempts a, json_each(a.question_ids_json) j
     WHERE a.id = NEW.attempt_id AND a.status = 'in_progress'
       AND CAST(j.value AS INTEGER) = NEW.question_id
  ) THEN RAISE(ABORT, 'ANSWER_NOT_IN_ACTIVE_ATTEMPT') END;
  SELECT CASE WHEN NEW.selected_index >= (
    SELECT json_array_length(q.choices) FROM questions q WHERE q.id = NEW.question_id
  ) THEN RAISE(ABORT, 'ANSWER_OPTION_OUT_OF_RANGE') END;
END;

CREATE TRIGGER IF NOT EXISTS trg_user_answers_validate_update
BEFORE UPDATE ON user_answers
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM user_attempts a, json_each(a.question_ids_json) j
     WHERE a.id = NEW.attempt_id AND a.status = 'in_progress'
       AND CAST(j.value AS INTEGER) = NEW.question_id
  ) THEN RAISE(ABORT, 'ANSWER_NOT_IN_ACTIVE_ATTEMPT') END;
  SELECT CASE WHEN NEW.selected_index >= (
    SELECT json_array_length(q.choices) FROM questions q WHERE q.id = NEW.question_id
  ) THEN RAISE(ABORT, 'ANSWER_OPTION_OUT_OF_RANGE') END;
END;

CREATE TRIGGER IF NOT EXISTS trg_ai_sim_answers_validate_insert
BEFORE INSERT ON ai_simulation_answers
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM ai_simulation_attempts a, json_each(a.question_ids_json) j
     WHERE a.id = NEW.attempt_id AND a.status = 'in_progress'
       AND CAST(j.value AS INTEGER) = NEW.question_id
  ) THEN RAISE(ABORT, 'ANSWER_NOT_IN_ACTIVE_ATTEMPT') END;
  SELECT CASE WHEN NEW.selected_index >= (
    SELECT json_array_length(q.choices) FROM ai_simulation_questions q WHERE q.id = NEW.question_id
  ) THEN RAISE(ABORT, 'ANSWER_OPTION_OUT_OF_RANGE') END;
END;

CREATE TRIGGER IF NOT EXISTS trg_ai_sim_answers_validate_update
BEFORE UPDATE ON ai_simulation_answers
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM ai_simulation_attempts a, json_each(a.question_ids_json) j
     WHERE a.id = NEW.attempt_id AND a.status = 'in_progress'
       AND CAST(j.value AS INTEGER) = NEW.question_id
  ) THEN RAISE(ABORT, 'ANSWER_NOT_IN_ACTIVE_ATTEMPT') END;
  SELECT CASE WHEN NEW.selected_index >= (
    SELECT json_array_length(q.choices) FROM ai_simulation_questions q WHERE q.id = NEW.question_id
  ) THEN RAISE(ABORT, 'ANSWER_OPTION_OUT_OF_RANGE') END;
END;

INSERT OR IGNORE INTO kp_schema_migrations (id)
VALUES ('0012_kpor_relational_blueprint_attempt_snapshots');
