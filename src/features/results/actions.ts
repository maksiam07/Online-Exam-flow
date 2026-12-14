"use server";

import {
  notifyResultMarked,
  notifyResultsPublished,
} from "@/features/notifications/notification-service";
import { notifyAfterResponse } from "@/features/notifications/queue";
import { setManualGrade } from "@/features/grading/grading-service";
import { centsToMarks, marksToCents } from "@/lib/domain/marks";
import { ownedExamWhere } from "@/lib/exams/access";
import { authorizeRequest } from "@/lib/rbac/guards";
import { canReleaseResults, canWithdrawResults } from "@/lib/results/visibility";
import { failure, parseInput, success, type ActionResult } from "@/lib/server/action-result";
import { audit } from "@/lib/server/audit";
import { db } from "@/lib/server/db";
import { getRequestContext } from "@/lib/server/request-context";
import { entityIdSchema, manualGradeSchema, type ManualGradeInput } from "@/lib/validation/grading";

type GradeSaved = { score: string; maxScore: string; status: "PROVISIONAL" | "FINAL" };

async function logGrade(
  actorId: string,
  answerId: string,
  metadata: {
    attemptId: string;
    examId: string;
    marks: string | null;
    previous: { awarded: string | null; status: string };
  },
) {
  const { ip, userAgent } = await getRequestContext();
  await audit({
    actorId,
    action: "answer.grade",
    entityType: "Answer",
    entityId: answerId,
    metadata,
    ip,
    userAgent,
  });
}

/** A teacher's mark and feedback for one answer of their own exam. */
export async function gradeAnswerAction(
  answerId: string,
  input: ManualGradeInput,
): Promise<ActionResult<GradeSaved>> {
  const authz = await authorizeRequest({ permission: "grading:manage" });
  if (!authz.ok) return failure(authz.error);
  const id = entityIdSchema.safeParse(answerId);
  if (!id.success) return failure("Unknown answer.");
  const parsed = parseInput(manualGradeSchema, input);
  if (!parsed.ok) return parsed.result;

  const outcome = await setManualGrade(db, {
    answerId: id.data,
    teacherId: authz.user.id,
    awardedCents: marksToCents(parsed.data.marks),
    feedback: parsed.data.feedback === "" ? null : parsed.data.feedback,
    now: new Date(),
  });
  if (!outcome.ok) return failure(outcome.error, { marks: [outcome.error] });

  await logGrade(authz.user.id, id.data, {
    attemptId: outcome.attemptId,
    examId: outcome.examId,
    marks: parsed.data.marks,
    previous: outcome.previous,
  });
  if (outcome.summary.status === "FINAL") {
    const attemptId = outcome.attemptId;
    notifyAfterResponse("result marked", (at) => notifyResultMarked(db, attemptId, at));
  }
  return success(
    {
      score: centsToMarks(outcome.summary.scoreCents),
      maxScore: centsToMarks(outcome.summary.maxCents),
      status: outcome.summary.status,
    },
    outcome.summary.status === "FINAL"
      ? `Saved. Result is final: ${centsToMarks(outcome.summary.scoreCents)} / ${centsToMarks(outcome.summary.maxCents)}.`
      : "Saved.",
  );
}

/** Drops the teacher's mark so the automatic grader (or the grading queue, for essays) takes over. */
export async function revertAnswerGradeAction(answerId: string): Promise<ActionResult<GradeSaved>> {
  const authz = await authorizeRequest({ permission: "grading:manage" });
  if (!authz.ok) return failure(authz.error);
  const id = entityIdSchema.safeParse(answerId);
  if (!id.success) return failure("Unknown answer.");

  const outcome = await setManualGrade(db, {
    answerId: id.data,
    teacherId: authz.user.id,
    awardedCents: null,
    feedback: null,
    now: new Date(),
  });
  if (!outcome.ok) return failure(outcome.error);

  await logGrade(authz.user.id, id.data, {
    attemptId: outcome.attemptId,
    examId: outcome.examId,
    marks: null,
    previous: outcome.previous,
  });
  return success(
    {
      score: centsToMarks(outcome.summary.scoreCents),
      maxScore: centsToMarks(outcome.summary.maxCents),
      status: outcome.summary.status,
    },
    "Back to automatic grading.",
  );
}

async function setResultsReleased(examId: string, release: boolean): Promise<ActionResult> {
  const authz = await authorizeRequest({ permission: "exam:write" });
  if (!authz.ok) return failure(authz.error);
  const id = entityIdSchema.safeParse(examId);
  if (!id.success) return failure("Unknown exam.");

  const exam = await db.exam.findFirst({
    where: ownedExamWhere(authz.user, id.data),
    select: {
      id: true,
      status: true,
      endsAt: true,
      resultsVisibility: true,
      resultsPublishedAt: true,
    },
  });
  if (!exam) return failure("This exam no longer exists or you do not have access to it.");
  const now = new Date();

  if (release) {
    if (exam.status === "DRAFT") return failure("Publish the exam first.");
    if (!canReleaseResults(exam, now)) return failure("Results are already visible to students.");
  } else if (!canWithdrawResults(exam, now)) {
    return failure("These results can no longer be hidden.");
  }

  await db.exam.update({
    where: { id: exam.id },
    data: { resultsPublishedAt: release ? now : null },
  });
  const { ip, userAgent } = await getRequestContext();
  await audit({
    actorId: authz.user.id,
    action: release ? "exam.results_release" : "exam.results_withdraw",
    entityType: "Exam",
    entityId: exam.id,
    ip,
    userAgent,
  });
  if (release) {
    notifyAfterResponse("results published", (at) => notifyResultsPublished(db, exam.id, at));
  }
  return success(
    null,
    release
      ? "Results released. Students can see them now."
      : "Results hidden from students again.",
  );
}

export async function releaseResultsAction(examId: string): Promise<ActionResult> {
  return setResultsReleased(examId, true);
}

export async function withdrawResultsAction(examId: string): Promise<ActionResult> {
  return setResultsReleased(examId, false);
}
