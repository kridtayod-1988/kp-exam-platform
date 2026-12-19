import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../../../js/app.js", import.meta.url), "utf8");
const adapter = await readFile(new URL("../../../js/exam-engine.js", import.meta.url), "utf8");

test("exam UI initializes all attempt and autosave state", () => {
  for (const declaration of [
    "let activeAttempt=null;",
    "let attemptAnswers={};",
    "let currentQuestionIndex=0;",
    "let submitting=false;",
    "let autosaveInFlight=false;",
    "let autosaveQueued=false;"
  ]) assert.ok(app.includes(declaration), "missing state declaration: " + declaration);
});

test("exam UI serializes autosave and supports resuming saved attempts", () => {
  assert.match(app, /if\(autosaveInFlight\)\{autosaveQueued=true;return;\}/);
  assert.match(app, /async function resumeSavedAttempt\(/);
  assert.match(app, /data-resume-attempt/);
  assert.match(app, /startCountdown\(\)/);
});

test("Exam Engine adapter exposes autosave, resume, submit, and history", () => {
  assert.match(adapter, /async function saveAnswers\(/);
  assert.match(adapter, /async function resumeAttempt\(/);
  assert.match(adapter, /async function submitAttempt\(/);
  assert.match(adapter, /async function getHistory\(/);
});

test("subject catalogue reads the API's nested exam-year response and exam-set list", () => {
  assert.match(app, /data.subject_groups/);
  assert.match(app, /async function fetchCatalog\(/);
  assert.match(app, /async function fetchExamSets\(/);
  assert.match(app, /data-start-set/);
  assert.match(app, /category-subject/);
});

test("KPOR full simulation uses the relational Blueprint and displays section outcomes", () => {
  assert.match(app, /KP_EXAM_ENGINE\.startAttempt/);
  assert.match(app, /data\.sections/);
  assert.match(adapter, /blueprint_topic_title/);
});

test("navigation labels are updated and Mock Exam no longer uses year/count dropdowns", async () => {
  const html = await readFile(new URL("../../../index.html", import.meta.url), "utf8");
  assert.match(html, /ฝึกตามหมวดหมู่/);
  assert.match(html, /คลังข้อสอบย้อนหลัง/);
  assert.match(html, /จำลองสนามจริง/);
  assert.match(html, /Workshop/);
  assert.match(html, /Admin Blueprint/);
  assert.doesNotMatch(app, /id="mock-year"/);
  assert.doesNotMatch(app, /id="mock-count"/);
});
