import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { getExamQuestionContext } from "@/features/exams/queries";
import { QuestionForm } from "@/features/questions/components/question-form";
import { getQuestionDraft } from "@/features/questions/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Edit question" };

export default async function EditExamQuestionPage({
  params,
}: PageProps<"/teacher/exams/[examId]/questions/[questionId]/edit">) {
  const user = await requireRole("TEACHER");
  const { examId, questionId } = await params;
  const [context, draft] = await Promise.all([
    getExamQuestionContext(user, examId, questionId, new Date()),
    getQuestionDraft(user, questionId),
  ]);
  // Not in this exam, or not the teacher's own question: both look the same.
  if (!context || !draft) notFound();
  if (!context.permissions.canEditQuestions) redirect(`/teacher/exams/${examId}/edit`);

  return (
    <>
      <PageHeader
        title="Edit question"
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
        mode="edit"
        questionId={questionId}
        initial={draft}
        banks={[]}
        subjects={[]}
        examId={examId}
      />
    </>
  );
}
