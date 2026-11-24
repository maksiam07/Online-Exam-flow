import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExamResultsView } from "@/features/results/components/exam-results-view";
import { getExamResults } from "@/features/results/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Exam results" };

/** Admins read every exam's results; grading and releasing stay with the exam's teacher. */
export default async function AdminExamResultsPage({ params }: PageProps<"/admin/exams/[examId]">) {
  const user = await requireRole("ADMIN");
  const { examId } = await params;
  const data = await getExamResults(user, examId, new Date());
  if (!data) notFound();
  return (
    <ExamResultsView
      data={data}
      basePath={`/admin/exams/${examId}`}
      back={{ href: "/admin/reports", label: "Reports" }}
      canManage={false}
    />
  );
}
