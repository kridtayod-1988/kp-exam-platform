-- 0013: Automatically persist ordered question snapshots for all new attempts.
CREATE TRIGGER IF NOT EXISTS trg_user_attempt_snapshot_after_insert
AFTER INSERT ON user_attempts
BEGIN
  INSERT INTO exam_attempt_questions
    (user_attempt_id, question_id, position, section_code, question_group_id)
  SELECT NEW.id, q.id, CAST(j.key AS INTEGER) + 1, sg.id, q.question_group_id
    FROM json_each(NEW.question_ids_json) j
    JOIN questions q ON q.id = CAST(j.value AS INTEGER)
    LEFT JOIN subcategories sc ON sc.id = q.subcategory_id
    LEFT JOIN subject_groups sg ON sg.id = sc.subject_group_id;
END;

CREATE TRIGGER IF NOT EXISTS trg_ai_simulation_attempt_snapshot_after_insert
AFTER INSERT ON ai_simulation_attempts
BEGIN
  INSERT INTO exam_attempt_questions
    (ai_simulation_attempt_id, ai_simulation_question_id, position, section_code, question_group_id)
  SELECT NEW.id, q.id, CAST(j.key AS INTEGER) + 1, q.subject_group_id, q.question_group_id
    FROM json_each(NEW.question_ids_json) j
    JOIN ai_simulation_questions q ON q.id = CAST(j.value AS INTEGER);
END;

INSERT OR IGNORE INTO kp_schema_migrations (id)
VALUES ('0013_auto_attempt_question_order_snapshots');
