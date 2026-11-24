import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AttemptReviewView } from "@/features/results/components/attempt-review-view";
import { getAttemptReviewForTeacher } from "@/features/results/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Attempt review" };

export default async function AttemptReviewPage({
  params,
}: PageProps<"/teacher/exams/[examId]/results/[attemptId]">) {
  const user = await requireRole("TEACHER");
  const { examId, attemptId } = await params;
  const data = await getAttemptReviewForTeacher(user, examId, attemptId, new Date());
  if (!data) notFound();
  return <AttemptReviewView data={data} backHref={`/teacher/exams/${examId}/results`} canGrade />;
}
