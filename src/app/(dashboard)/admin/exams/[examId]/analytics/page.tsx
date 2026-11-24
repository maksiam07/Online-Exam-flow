import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { ExamAnalyticsView } from "@/features/analytics/components/exam-analytics-view";
import { getExamAnalytics } from "@/features/analytics/queries";
import { ExamPhaseBadge } from "@/features/exams/components/exam-phase-badge";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Analytics" };

export default async function AdminExamAnalyticsPage({
  params,
}: PageProps<"/admin/exams/[examId]/analytics">) {
  const user = await requireRole("ADMIN");
  const { examId } = await params;
  const data = await getExamAnalytics(user, examId, new Date());
  if (!data) notFound();

  return (
    <>
      <PageHeader
        title={`Analytics — ${data.exam.title}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Link
              href={`/admin/exams/${data.exam.id}`}
              className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
            >
              <ArrowLeftIcon className="size-3.5" aria-hidden /> Results
            </Link>
            <ExamPhaseBadge phase={data.phase} />
            <span>
              {data.exam.subject.code} · {data.exam.teacher} · best attempt per student
            </span>
          </span>
        }
      />
      <ExamAnalyticsView data={data} />
    </>
  );
}
