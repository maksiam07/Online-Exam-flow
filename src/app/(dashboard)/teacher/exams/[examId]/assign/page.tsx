import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { AssignPanel } from "@/features/exams/components/assign-panel";
import { ExamPhaseBadge } from "@/features/exams/components/exam-phase-badge";
import { getExamAssignments } from "@/features/exams/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Invite students" };

export default async function AssignExamPage({
  params,
}: PageProps<"/teacher/exams/[examId]/assign">) {
  const user = await requireRole("TEACHER");
  const { examId } = await params;
  const data = await getExamAssignments(user, examId, new Date());
  if (!data) notFound();

  return (
    <>
      <PageHeader
        title={`Invite students to “${data.exam.title}”`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Link
              href={`/teacher/exams/${examId}`}
              className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
            >
              <ArrowLeftIcon className="size-3.5" aria-hidden /> Overview
            </Link>
            <ExamPhaseBadge phase={data.phase} />
            {data.exam.status === "DRAFT" ? (
              <span>Students see the exam once it is published.</span>
            ) : null}
          </span>
        }
      />
      <AssignPanel examId={examId} data={data} />
    </>
  );
}
