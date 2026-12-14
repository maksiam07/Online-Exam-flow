import { describe, expect, it } from "vitest";
import {
  dayKey,
  dedupeKeys,
  examAssignedMessage,
  examStartingMessage,
  resultMarkedMessage,
  resultsPublishedMessage,
  startsWithin,
  teacherSignedUpMessage,
} from "./messages";

const exam = {
  id: "e1",
  title: "SQL quiz",
  subjectCode: "CSE301",
  startsAt: new Date("2026-12-01T03:00:00Z"),
  endsAt: new Date("2026-12-01T05:00:00Z"),
  durationMinutes: 45,
};

describe("notification messages", () => {
  it("describes an upcoming exam in the system timezone", () => {
    const m = examAssignedMessage(exam, new Date("2026-11-25T00:00:00Z"), "Asia/Dhaka");
    expect(m.title).toBe("New exam: SQL quiz");
    expect(m.body).toContain("CSE301 · 45 minutes once you start.");
    expect(m.body).toContain("opens Tue, 1 Dec 2026, 09:00 (Asia/Dhaka)");
    expect(m.body).toContain("closes Tue, 1 Dec 2026, 11:00 (Asia/Dhaka)");
    expect(m.link).toBe("/student/exams/e1");
  });

  it("says when an assigned exam is already open", () => {
    const m = examAssignedMessage(exam, new Date("2026-12-01T03:30:00Z"), "UTC");
    expect(m.body).toContain("It is open now, until Tue, 1 Dec 2026, 05:00 (UTC).");
  });

  it("builds the starting-soon and results texts", () => {
    expect(examStartingMessage(exam, "UTC").title).toBe("Starting soon: SQL quiz");
    expect(examStartingMessage({ ...exam, durationMinutes: 1 }, "UTC").body).toContain(
      "1 minute once",
    );
    expect(resultsPublishedMessage(exam)).toEqual({
      title: "Results available: SQL quiz",
      body: "Your result for SQL quiz (CSE301) is ready to view.",
      link: "/student/exams/e1",
    });
  });

  it("has one dedupe key per kind, exam and user", () => {
    expect(dedupeKeys.examAssigned("e1", "u1")).toBe("exam-assigned:e1:u1");
    expect(dedupeKeys.examStarting("e1", "u1")).not.toBe(dedupeKeys.examAssigned("e1", "u1"));
    expect(dedupeKeys.resultsPublished("e1", "u2")).toBe("result-published:e1:u2");
    expect(dedupeKeys.teacherSignedUp("t1", "a1")).toBe("teacher-signup:t1:a1");
    expect(dedupeKeys.resultMarked("a9")).toBe("result-marked:a9");
  });

  it("tells a student their written answers are marked", () => {
    expect(resultMarkedMessage(exam, "a9")).toEqual({
      title: "Marked: SQL quiz",
      body: "Your teacher finished marking SQL quiz (CSE301). Your final result is ready to view.",
      link: "/student/results/a9",
    });
  });

  it("asks admins to give a new teacher their classes", () => {
    const m = teacherSignedUpMessage({ id: "t1", name: "Rahim Uddin", email: "rahim@uni.edu" });
    expect(m.title).toBe("New teacher: Rahim Uddin");
    expect(m.body).toContain("rahim@uni.edu");
    expect(m.body).toContain("Tick the classes they teach");
    expect(m.link).toBe("/admin/users/t1");
  });

  it("finds exams starting within the next day", () => {
    const now = new Date("2026-11-30T04:00:00Z");
    expect(startsWithin(exam, now)).toBe(true);
    expect(startsWithin(exam, new Date("2026-11-30T02:59:00Z"))).toBe(false);
    expect(startsWithin(exam, new Date("2026-12-01T03:00:00Z"))).toBe(false);
  });

  it("computes the local day", () => {
    expect(dayKey(new Date("2026-11-24T23:30:00Z"), "Asia/Dhaka")).toBe("2026-11-25");
  });
});
