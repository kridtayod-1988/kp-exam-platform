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
  assert.match(app, /body\.data\?\.exam_years/);
  assert.match(app, /async function fetchCatalog\(/);
  assert.match(app, /async function fetchExamSets\(/);
  assert.match(app, /data-start-set/);
  assert.match(app, /data-practice-subject/);
});

test("navigation labels are updated and Mock Exam no longer uses year/count dropdowns", async () => {
  const html = await readFile(new URL("../../../index.html", import.meta.url), "utf8");
  assert.match(html, /ฝึกสอบตามรายวิชา/);
  assert.match(html, /คลังข้อสอบ/);
  assert.match(html, /จำลองสนามจริง/);
  assert.doesNotMatch(app, /id="mock-year"/);
  assert.doesNotMatch(app, /id="mock-count"/);
});

const accountApi = await readFile(new URL("../../../js/account-api.js", import.meta.url), "utf8");
const adminApi = await readFile(new URL("../../../js/admin-api.js", import.meta.url), "utf8");
const html = await readFile(new URL("../../../index.html", import.meta.url), "utf8");
const buildScript = await readFile(new URL("../../../scripts/build-staging-assets.mjs", import.meta.url), "utf8");

test("account adapter exposes stats, membership, packages, and order flow", () => {
  for (const fn of ["getStats", "getMembership", "getPackages", "createOrder", "listOrders", "claimOrder", "cancelOrder"]) {
    assert.match(accountApi, new RegExp("async function " + fn + "\\("), "missing account adapter fn: " + fn);
  }
  assert.match(accountApi, /X-CSRF-Token/);
  assert.match(accountApi, /credentials: 'include'/);
});

test("admin adapter exposes users, questions, and payment management", () => {
  for (const fn of ["listUsers", "updateUserStatus", "listQuestions", "createQuestion", "updateQuestion", "updateQuestionStatus", "listPayments", "confirmPayment", "rejectPayment"]) {
    assert.match(adminApi, new RegExp("async function " + fn + "\\("), "missing admin adapter fn: " + fn);
  }
});

test("dashboard and results read server stats", () => {
  assert.match(app, /async function loadDashboard\(/);
  assert.match(app, /KP_ACCOUNT_API\.getStats\(\)/);
  assert.match(app, /id="stat-avg"/);
  assert.match(app, /id="dashboard-recent"/);
  assert.match(app, /async function loadAnalytics\(/);
  assert.match(app, /id="results-analytics"/);
  assert.match(app, /per_group/);
  assert.match(app, /trend/);
});

test("member page renders packages and the payment flow from the API", () => {
  assert.match(app, /id="member-plans"/);
  assert.match(app, /id="member-plan-badge"/);
  assert.match(app, /data-buy-package/);
  assert.match(app, /id="payment-reference-form"/);
  assert.match(app, /data-cancel-order/);
  assert.match(app, /async function loadMember\(/);
  assert.match(app, /ORDER_STATUS_TH/);
});

test("admin view is role-gated in the client and enforced by the API", () => {
  assert.match(app, /const isAdmin=\(\)=>window\.KP_AUTH\?\.authenticated&&window\.KP_AUTH\?\.profile\?\.role==='admin'/);
  assert.match(app, /async function loadAdminTab\(/);
  assert.match(app, /data-admin-user-status/);
  assert.match(app, /data-admin-q-edit/);
  assert.match(app, /data-admin-payment-confirm/);
  assert.match(app, /data-admin-payment-reject/);
  assert.match(app, /admin-nav-item/);
  assert.match(html, /data-view="admin"/);
  assert.match(html, /js\/account-api\.js/);
  assert.match(html, /js\/admin-api\.js/);
  assert.match(buildScript, /js\/account-api\.js/);
  assert.match(buildScript, /js\/admin-api\.js/);
});
