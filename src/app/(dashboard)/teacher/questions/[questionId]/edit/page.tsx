import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { QuestionForm } from "@/features/questions/components/question-form";
import { getOwnBanks, getQuestionDraft, getTaughtSubjects } from "@/features/questions/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Edit question" };

export default async function EditQuestionPage({
  params,
}: PageProps<"/teacher/questions/[questionId]/edit">) {
  const user = await requireRole("TEACHER");
  const { questionId } = await params;
  const [draft, banks, subjects] = await Promise.all([
    getQuestionDraft(user, questionId),
    getOwnBanks(user.id),
    getTaughtSubjects(user.id),
  ]);
  // Not found *or* not yours: both look the same, so ids of other teachers' questions leak nothing.
  if (!draft) notFound();

  return (
    <>
      <PageHeader
        title="Edit question"
        description="Changes apply to future exams only; published exams keep the version they were built with."
      />
      <QuestionForm
        mode="edit"
        questionId={questionId}
        initial={draft}
        banks={banks}
        subjects={subjects}
      />
    </>
  );
}
