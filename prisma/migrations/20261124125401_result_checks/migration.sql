-- Integrity rules for grading (Phase 5). Prisma does not model CHECK constraints, so they
-- live here; `prisma migrate diff` ignores them, so they cause no drift.

-- A total is never negative and never above the maximum (the engine floors totals at 0).
ALTER TABLE "Result" ADD CONSTRAINT "Result_score_range"
  CHECK ("score" >= 0 AND "score" <= "maxScore");
ALTER TABLE "Result" ADD CONSTRAINT "Result_percentage_range"
  CHECK ("percentage" >= 0 AND "percentage" <= 100);
ALTER TABLE "Result" ADD CONSTRAINT "Result_counts_non_negative"
  CHECK ("correctCount" >= 0 AND "incorrectCount" >= 0 AND "unansweredCount" >= 0);

-- Teacher marks are 0 or more (only automatic negative marking can go below 0), and an
-- answer waiting for a teacher has no mark yet.
ALTER TABLE "Answer" ADD CONSTRAINT "Answer_manual_marks_non_negative"
  CHECK ("gradingStatus" <> 'MANUAL' OR "awardedMarks" >= 0);
ALTER TABLE "Answer" ADD CONSTRAINT "Answer_pending_has_no_marks"
  CHECK ("gradingStatus" <> 'PENDING_MANUAL' OR "awardedMarks" IS NULL);
