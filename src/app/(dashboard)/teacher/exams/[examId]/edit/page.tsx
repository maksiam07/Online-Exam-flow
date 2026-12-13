import { ArrowLeftIcon, LockIcon, PlusIcon, UsersRoundIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ExamLifecycleActions } from "@/features/exams/components/exam-lifecycle-actions";
import { ExamPhaseBadge } from "@/features/exams/components/exam-phase-badge";
import { ExamSettingsForm } from "@/features/exams/components/exam-settings-form";
import { FixedQuestionsPanel } from "@/features/exams/components/fixed-questions-panel";
import { PlanSummary } from "@/features/exams/components/plan-summary";
import { RulesPanel } from "@/features/exams/components/rules-panel";
import { getExamBuilder, settingsFormValues } from "@/features/exams/queries";
import { centsToMarks } from "@/lib/domain/marks";
import { decimalString } from "@/lib/questions/persist";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Exam builder" };

export default async function ExamBuilderPage({
  params,
}: PageProps<"/teacher/exams/[examId]/edit">) {
  const user = await requireRole("TEACHER");
  const { examId } = await params;
  const data = await getExamBuilder(user, examId, new Date());
  if (!data) notFound();
  const { exam, phase, permissions, fixed, rules, banks, topics, plan } = data;
  const editable = permissions.canEditQuestions;

  return (
    <>
      <PageHeader
        title={exam.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Link
              href={`/teacher/exams/${exam.id}`}
              className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
            >
              <ArrowLeftIcon className="size-3.5" aria-hidden /> Overview
            </Link>
            <span aria-hidden>·</span>
            {exam.subject.code} — {exam.subject.name}
            <ExamPhaseBadge phase={phase} />
          </span>
        }
        actions={
          <Button asChild variant="outline">
            <Link href={`/teacher/exams/${exam.id}/assign`}>
              <UsersRoundIcon aria-hidden /> Invite students
            </Link>
          </Button>
        }
      />

      {!editable ? (
        <p className="mb-6 flex items-start gap-2 rounded-lg border bg-muted/50 px-4 py-3 text-sm">
          <LockIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          {permissions.canUnpublish
            ? "This exam is published, so its questions are frozen. Unpublish it to change questions or rules — possible until the first student starts."
            : "Students have started this exam, so its questions and marks can no longer change."}
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle>
                  <h2>Questions</h2>
                </CardTitle>
                <CardDescription>
                  MCQ, true/false, short answer and number questions are graded automatically;
                  written answers (typed or photos of handwriting) you mark under Grading.
                </CardDescription>
              </div>
              {editable ? (
                <Button asChild>
                  <Link href={`/teacher/exams/${exam.id}/questions/new`}>
                    <PlusIcon aria-hidden /> Add question
                  </Link>
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              <FixedQuestionsPanel examId={exam.id} rows={fixed} editable={editable} />
            </CardContent>
          </Card>

          {/* Random rules belong to the question-bank workflow; shown only for exams that use them. */}
          {rules.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>Random rules</h2>
                </CardTitle>
                <CardDescription>
                  Each student gets their own random selection. Every question in a rule is worth
                  the same, so totals are equal for everyone.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <RulesPanel
                  examId={exam.id}
                  rules={rules}
                  banks={banks}
                  topics={topics}
                  editable={editable}
                />
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Settings</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ExamSettingsForm
                mode="edit"
                examId={exam.id}
                initial={settingsFormValues(exam)}
                lock={permissions.settingsLock}
                totalMarksHint={
                  exam.status === "DRAFT"
                    ? centsToMarks(plan.totalMarksCents)
                    : decimalString(exam.totalMarks)
                }
              />
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-6 xl:sticky xl:top-20 xl:self-start">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{exam.status === "DRAFT" ? "Publish checklist" : "Summary"}</h2>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <PlanSummary
                plan={plan}
                passMarks={decimalString(exam.passMarks)}
                isDraft={exam.status === "DRAFT"}
              />
              <ExamLifecycleActions
                examId={exam.id}
                title={exam.title}
                permissions={permissions}
                ready={plan.problems.length === 0}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
