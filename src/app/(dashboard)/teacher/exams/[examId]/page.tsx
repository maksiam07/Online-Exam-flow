import { ChartColumnIcon, PencilIcon, TrophyIcon, UsersRoundIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ExamLifecycleActions } from "@/features/exams/components/exam-lifecycle-actions";
import { ExamPhaseBadge } from "@/features/exams/components/exam-phase-badge";
import { getExamOverview } from "@/features/exams/queries";
import { centsToMarks } from "@/lib/domain/marks";
import { RESULTS_VISIBILITY_LABEL, REVIEW_MODE_LABEL } from "@/lib/exams/constants";
import { decimalString } from "@/lib/questions/persist";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Exam" };

function yesNo(value: boolean) {
  return value ? "Yes" : "No";
}

export default async function ExamOverviewPage({ params }: PageProps<"/teacher/exams/[examId]">) {
  const user = await requireRole("TEACHER");
  const { examId } = await params;
  const data = await getExamOverview(user, examId, new Date());
  if (!data) notFound();
  const { exam, phase, permissions, plan, assignedStudents } = data;
  const total =
    exam.status === "DRAFT" ? centsToMarks(plan.totalMarksCents) : decimalString(exam.totalMarks);
  const negative = decimalString(exam.negativeMarkPercent);

  return (
    <>
      <PageHeader
        title={exam.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {exam.subject.code} — {exam.subject.name} <ExamPhaseBadge phase={phase} />
          </span>
        }
        actions={
          <>
            {exam.status !== "DRAFT" ? (
              <Button asChild variant="outline">
                <Link href={`/teacher/exams/${exam.id}/results`}>
                  <TrophyIcon aria-hidden /> Results
                </Link>
              </Button>
            ) : null}
            {exam.status !== "DRAFT" ? (
              <Button asChild variant="outline">
                <Link href={`/teacher/exams/${exam.id}/analytics`}>
                  <ChartColumnIcon aria-hidden /> Analytics
                </Link>
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link href={`/teacher/exams/${exam.id}/assign`}>
                <UsersRoundIcon aria-hidden /> Invite students
              </Link>
            </Button>
            <Button asChild>
              <Link href={`/teacher/exams/${exam.id}/edit`}>
                <PencilIcon aria-hidden /> {permissions.canEditQuestions ? "Edit" : "Open builder"}
              </Link>
            </Button>
          </>
        }
      />

      <section aria-label="Key figures" className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Questions per attempt" value={plan.questionsPerAttempt} />
        <StatCard
          label="Total marks"
          value={total}
          hint={`Pass mark ${decimalString(exam.passMarks)}`}
        />
        <StatCard
          label="Students assigned"
          value={assignedStudents}
          hint={`${exam._count.assignments} assignment${exam._count.assignments === 1 ? "" : "s"}`}
        />
        <StatCard label="Attempts so far" value={exam._count.attempts} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Schedule and rules</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm sm:grid-cols-[11rem_1fr]">
              <dt className="text-muted-foreground">Opens</dt>
              <dd>
                <LocalTime iso={exam.startsAt.toISOString()} dateStyle="full" timeStyle="short" />
              </dd>
              <dt className="text-muted-foreground">Closes</dt>
              <dd>
                <LocalTime iso={exam.endsAt.toISOString()} dateStyle="full" timeStyle="short" />
              </dd>
              <dt className="text-muted-foreground">Duration</dt>
              <dd>{exam.durationMinutes} minutes</dd>
              <dt className="text-muted-foreground">Attempts allowed</dt>
              <dd>{exam.maxAttempts}</dd>
              <dt className="text-muted-foreground">Negative marking</dt>
              <dd>
                {negative === "0" ? "Off" : `${negative}% of a question's marks per wrong answer`}
              </dd>
              <dt className="text-muted-foreground">Shuffle questions / options</dt>
              <dd>
                {yesNo(exam.shuffleQuestions)} / {yesNo(exam.shuffleOptions)}
              </dd>
              <dt className="text-muted-foreground">Fullscreen requested</dt>
              <dd>{yesNo(exam.requireFullscreen)}</dd>
              <dt className="text-muted-foreground">Results shown</dt>
              <dd>{RESULTS_VISIBILITY_LABEL[exam.resultsVisibility]}</dd>
              <dt className="text-muted-foreground">Review</dt>
              <dd>{REVIEW_MODE_LABEL[exam.reviewMode]}</dd>
            </dl>
            {exam.instructions ? (
              <div className="mt-4 rounded-lg bg-muted/60 p-3 text-sm">
                <p className="mb-1 font-medium">Instructions</p>
                <p className="whitespace-pre-wrap">{exam.instructions}</p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="self-start">
          <CardHeader>
            <CardTitle>
              <h2>Status</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            {exam.status === "DRAFT" ? (
              plan.problems.length === 0 ? (
                <p>The exam is complete and ready to publish.</p>
              ) : (
                <ul className="list-inside list-disc text-muted-foreground">
                  {plan.problems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              )
            ) : (
              <p className="text-muted-foreground">
                Published{" "}
                {exam.publishedAt ? (
                  <LocalTime
                    iso={exam.publishedAt.toISOString()}
                    dateStyle="medium"
                    timeStyle="short"
                  />
                ) : null}
                . Questions are frozen. Scores, integrity flags and grading are under{" "}
                <Link
                  className="font-medium underline underline-offset-4"
                  href={`/teacher/exams/${exam.id}/results`}
                >
                  Results
                </Link>
                .
              </p>
            )}
            {assignedStudents === 0 && exam.status !== "ARCHIVED" ? (
              <p className="rounded-md bg-amber-500/10 px-3 py-2 text-amber-900 dark:text-amber-200">
                No students are assigned yet. Nobody can take the exam until you{" "}
                <Link
                  className="font-medium underline underline-offset-4"
                  href={`/teacher/exams/${exam.id}/assign`}
                >
                  assign it
                </Link>
                .
              </p>
            ) : null}
            <ExamLifecycleActions
              examId={exam.id}
              title={exam.title}
              permissions={permissions}
              ready={plan.problems.length === 0}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
