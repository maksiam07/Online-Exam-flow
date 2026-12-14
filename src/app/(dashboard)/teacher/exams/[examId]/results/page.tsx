import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { notifyResultsPublished } from "@/features/notifications/notification-service";
import { notifyAfterResponse } from "@/features/notifications/queue";
import { ExamResultsView } from "@/features/results/components/exam-results-view";
import { getExamResults } from "@/features/results/queries";
import { requireRole } from "@/lib/rbac/guards";
import { db } from "@/lib/server/db";

export const metadata: Metadata = { title: "Results" };

export default async function ExamResultsPage({
  params,
}: PageProps<"/teacher/exams/[examId]/results">) {
  const user = await requireRole("TEACHER");
  const { examId } = await params;
  const data = await getExamResults(user, examId, new Date());
  if (!data) notFound();
  // Results that opened when the window closed: tell the students now rather than at the daily
  // job. Repeated visits notify nobody twice (dedupe keys).
  if (data.release.released && data.exam.resultsVisibility === "AFTER_CLOSE") {
    notifyAfterResponse("results opened at close", (at) => notifyResultsPublished(db, examId, at));
  }
  return (
    <ExamResultsView
      data={data}
      basePath={`/teacher/exams/${examId}`}
      back={{ href: `/teacher/exams/${examId}`, label: "Exam" }}
      canManage
    />
  );
}
