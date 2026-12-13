import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getExamQuestionContext } from "@/features/exams/queries";
import { QuestionForm } from "@/features/questions/components/question-form";
import { emptyDraft } from "@/features/questions/draft";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Add question" };

/** Placeholder bank id: the server files exam questions into the teacher's automatic bank. */
const AUTO_BANK = "exam";

export default async function NewExamQuestionPage({
  params,
}: PageProps<"/teacher/exams/[examId]/questions/new">) {
  const user = await requireRole("TEACHER");
  const { examId } = await params;
  const context = await getExamQuestionContext(user, examId, null, new Date());
  if (!context) notFound();
  if (!context.permissions.canEditQuestions) redirect(`/teacher/exams/${examId}/edit`);

  return (
    <>
      <PageHeader
        title="Add question"
        description={
          <Link
            href={`/teacher/exams/${examId}/edit`}
            className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
          >
            <ArrowLeftIcon className="size-3.5" aria-hidden /> {context.exam.title} ·{" "}
            {context.exam.subject.code}
          </Link>
        }
      />
      <QuestionForm
        mode="create"
        initial={emptyDraft(AUTO_BANK)}
        banks={[]}
        subjects={[]}
        examId={examId}
      />
    </>
  );
}
