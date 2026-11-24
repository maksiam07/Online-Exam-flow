import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getAttemptForStudent } from "@/features/attempts/attempt-service";
import { ExamRunner } from "@/features/attempts/client/exam-runner";
import { requireRole } from "@/lib/rbac/guards";
import { db } from "@/lib/server/db";

export const metadata: Metadata = { title: "Exam in progress", robots: { index: false } };

export default async function AttemptPage({ params }: PageProps<"/attempt/[attemptId]">) {
  const user = await requireRole("STUDENT");
  const { attemptId } = await params;
  const now = new Date();
  // Only the student's own attempt; expired attempts are finalised here before rendering.
  const view = await getAttemptForStudent(db, attemptId, user.id, now);
  if (!view) notFound();
  if (view.status !== "IN_PROGRESS") redirect(`/student/exams/${view.examId}?submitted=${view.id}`);

  return (
    <ExamRunner
      attemptId={view.id}
      examId={view.examId}
      examTitle={view.examTitle}
      deadlineAt={view.deadlineAt.toISOString()}
      serverNow={now.toISOString()}
      requireFullscreen={view.requireFullscreen}
      questions={view.questions}
    />
  );
}
