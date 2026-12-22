import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

const migration = name => readFileSync(resolve(process.cwd(), "migrations", name), "utf8");

test("AI simulation migrations apply and enforce review, blueprint, timer, and answer integrity", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys = ON");
    db.exec(`
      CREATE TABLE profiles (id TEXT PRIMARY KEY);
      CREATE TABLE subject_groups (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
        sort_order INTEGER NOT NULL DEFAULT 0, is_active INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE subcategories (
        id TEXT PRIMARY KEY, subject_group_id TEXT NOT NULL, name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE, is_active INTEGER NOT NULL DEFAULT 1,
        FOREIGN KEY (subject_group_id) REFERENCES subject_groups(id)
      );
      CREATE TABLE kp_schema_migrations (id TEXT PRIMARY KEY, applied_at TEXT DEFAULT CURRENT_TIMESTAMP);
    `);
    db.exec(migration("0010_ai_generated_simulation_bank.sql"));
    db.exec(migration("0011_ai_simulation_integrity.sql"));

    db.prepare("INSERT INTO profiles(id) VALUES (?)").run("admin-1");
    db.prepare("INSERT INTO profiles(id) VALUES (?)").run("user-1");
    const groups = ["verbal", "numerical", "english", "civil-service"];
    for (const group of groups) {
      db.prepare("INSERT INTO subject_groups(id,name,slug) VALUES (?,?,?)").run(group, group, group);
      db.prepare("INSERT INTO ai_simulation_batches(id,created_by,provider,model,subject_group_id,requested_count,status) VALUES (?,?,?,?,?,25,'reviewing')")
        .run("batch-" + group, "admin-1", "gemini", "gemini-test", group);
    }

    const questionIds = [];
    let nextId = 0;
    for (const group of groups) {
      const insert = db.prepare(`
        INSERT INTO ai_simulation_questions
          (batch_id,subject_group_id,question_text,choices,correct_index,explanation,difficulty)
        VALUES (?,?,?, '[ "A", "B", "C", "D" ]', 1, 'Because B', 'medium')
      `);
      for (let i = 0; i < 25; i++) {
        const result = insert.run("batch-" + group, group, group + " question " + i);
        questionIds.push(Number(result.lastInsertRowid));
        nextId++;
      }
      db.prepare(`
        UPDATE ai_simulation_questions
           SET review_status='approved', reviewed_by='admin-1', reviewed_at=CURRENT_TIMESTAMP
         WHERE batch_id=?
      `).run("batch-" + group);
      db.prepare(`
        UPDATE ai_simulation_batches
           SET status='approved', reviewed_by='admin-1', reviewed_at=CURRENT_TIMESTAMP
         WHERE id=?
      `).run("batch-" + group);
      db.prepare(`
        UPDATE ai_simulation_questions
           SET published_at=CURRENT_TIMESTAMP
         WHERE batch_id=?
      `).run("batch-" + group);
      db.prepare(`
        UPDATE ai_simulation_batches SET status='published', published_at=CURRENT_TIMESTAMP WHERE id=?
      `).run("batch-" + group);
    }

    const snapshot = JSON.stringify(questionIds);
    const blueprint = JSON.stringify({ analytical: 50, english: 25, civil_service: 25 });
    db.prepare(`
      INSERT INTO ai_simulation_attempts
        (id,user_id,blueprint_json,question_ids_json,question_count,duration_seconds,status,deadline_at)
      VALUES ('attempt-1','user-1',?,?,100,10800,'in_progress',datetime('now','+10800 seconds'))
    `).run(blueprint, snapshot);

    assert.throws(() => db.prepare(`
      INSERT INTO ai_simulation_answers(attempt_id,question_id,selected_index)
      VALUES ('attempt-1',?,4)
    `).run(questionIds[0]), /outside question choices/);

    db.prepare(`
      INSERT INTO ai_simulation_answers(attempt_id,question_id,selected_index)
      VALUES ('attempt-1',?,1)
    `).run(questionIds[0]);

    db.prepare(`
      UPDATE ai_simulation_attempts
         SET status='paused', paused_at=CURRENT_TIMESTAMP, remaining_seconds=900
       WHERE id='attempt-1'
    `).run();

    assert.throws(() => db.prepare(`
      INSERT INTO ai_simulation_answers(attempt_id,question_id,selected_index)
      VALUES ('attempt-1',?,1)
    `).run(questionIds[1]), /in-progress attempt snapshot/);

    db.prepare(`
      UPDATE ai_simulation_attempts
         SET status='in_progress', deadline_at=datetime('now','+900 seconds'),
             paused_at=NULL, remaining_seconds=NULL
       WHERE id='attempt-1'
    `).run();

    db.prepare(`
      INSERT INTO ai_simulation_answers(attempt_id,question_id,selected_index)
      VALUES ('attempt-1',?,1)
    `).run(questionIds[1]);

    db.prepare(`
      UPDATE ai_simulation_attempts
         SET status='submitted', score=2, submitted_at=CURRENT_TIMESTAMP
       WHERE id='attempt-1'
    `).run();

    assert.throws(() => db.prepare("UPDATE ai_simulation_attempts SET score=3 WHERE id='attempt-1'").run(),
      /completed AI simulation result is immutable/);
    assert.throws(() => db.prepare("DELETE FROM ai_simulation_answers WHERE attempt_id='attempt-1'").run(),
      /answers of a non-active AI simulation cannot be deleted/);

    assert.deepEqual(
      db.prepare("SELECT id FROM kp_schema_migrations ORDER BY id").all().map(row => row.id),
      ["0010_ai_generated_simulation_bank", "0011_ai_simulation_integrity"]
    );
  } finally {
    db.close();
  }
});
