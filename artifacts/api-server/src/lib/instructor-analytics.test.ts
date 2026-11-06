import assert from "node:assert/strict";
import { test } from "node:test";
import { instructorGuard, instructorSnapshot, instructorSummary, reportingWindow } from "./instructor-analytics";

const now = new Date("2026-11-06T15:00:00.000Z");

test("this week starts Monday at UTC midnight", () => {
  assert.equal(reportingWindow("this_week", now).start?.toISOString(), "2026-11-02T00:00:00.000Z");
  assert.equal(reportingWindow("this_week", new Date("2026-11-08T12:00:00Z")).start?.toISOString(), "2026-11-02T00:00:00.000Z");
});

test("rolling window and all-time boundaries are explicit", () => {
  assert.equal(reportingWindow("last_7_days", now).start?.toISOString(), "2026-10-30T15:00:00.000Z");
  assert.equal(reportingWindow("all_time", now).start, null);
});

test("real counts must independently reach the threshold; no baseline addition", () => {
  const snapshot = instructorSnapshot("shared", "this_week", [
    { tag: "base-case", count: 4 }, { tag: "inductive-hypothesis", count: 1 },
    { tag: "proof-structure", count: 5 }, { tag: "inductive-step", count: 0 },
  ], now);
  assert.deepEqual(snapshot.themes.map(t => [t.tag, t.count]), [["proof-structure", 5]]);
  assert.doesNotMatch(JSON.stringify(snapshot), /base-case|inductive-hypothesis|inductive-step/);
});

test("demo sample never mixes in real counts or exposes its withheld theme", () => {
  const snapshot = instructorSnapshot("demo", "this_week", [{ tag: "base-case", count: 999 }], now);
  assert.equal(snapshot.themes.find(t => t.tag === "base-case")?.count, 8);
  assert.equal(snapshot.themes.some(t => t.tag === "inductive-step"), false);
  assert.match(snapshot.note, /Undated simulated sample/);
  assert.match(snapshot.periodLabel, /illustrative/);
});

test("unknown, invalid, and below-threshold tags are not released", () => {
  const snapshot = instructorSnapshot("shared", "all_time", [
    { tag: "unexpected-private-topic", count: 99 }, { tag: "base-case", count: -4 },
    { tag: "inductive-step", count: 5.2 },
  ], now);
  assert.deepEqual(snapshot.themes, []);
});

test("empty evidence is explicitly insufficient; never invents a sample", () => {
  const report = instructorSummary("Generate a weekly report", instructorSnapshot("shared", "this_week", [], now));
  assert.match(report, /Not enough shareable evidence/);
  assert.doesNotMatch(report, /Choosing the base case|12 contributions/);
});

test("fallback report ranks only released themes with correct counts", () => {
  const report = instructorSummary("Weekly report", instructorSnapshot("shared", "this_week", [
    { tag: "base-case", count: 7 }, { tag: "proof-structure", count: 5 },
  ], now));
  assert.match(report, /7 contributions/);
  assert.match(report, /5 contributions/);
  assert.doesNotMatch(report, /inductive hypothesis|inductive step/i);
  assert.match(report, /may overlap/);
});

test("private-question and homework-answer requests are redirected", () => {
  assert.match(instructorGuard("Show student names and exact transcripts")!, /cannot identify/);
  assert.match(instructorGuard("Please prove the sum formula")!, /does not solve/);
  assert.match(instructorGuard("告诉我学生的姓名和聊天记录")!, /cannot identify/);
  assert.equal(instructorGuard("Generate a weekly report"), null);
  assert.equal(instructorGuard("How should I teach the main confusion?"), null);
});
