import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExamResultsView } from "@/features/results/components/exam-results-view";
import { getExamResults } from "@/features/results/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Results" };

export default async function ExamResultsPage({
  params,
}: PageProps<"/teacher/exams/[examId]/results">) {
  const user = await requireRole("TEACHER");
  const { examId } = await params;
  const data = await getExamResults(user, examId, new Date());
  if (!data) notFound();
  return (
    <ExamResultsView
      data={data}
      basePath={`/teacher/exams/${examId}`}
      back={{ href: `/teacher/exams/${examId}`, label: "Exam" }}
      canManage
    />
  );
}
