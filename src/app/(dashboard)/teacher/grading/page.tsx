import { ClipboardCheckIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AnswerPhotos } from "@/components/answer-photos";
import { EmptyState } from "@/components/empty-state";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { QuestionImage } from "@/components/question-image";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { GradeAnswerForm } from "@/features/results/components/grade-answer-form";
import { getGradingQueue } from "@/features/results/queries";
import { QUESTION_TYPE_LABEL } from "@/lib/questions/constants";
import { requireRole } from "@/lib/rbac/guards";
import { firstParam } from "@/lib/search-params";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Grading" };

const PAGE_SIZE = 20;

function FilterLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors",
        active ? "border-primary bg-primary/10 font-medium text-primary" : "hover:bg-muted",
      )}
    >
      {children}
    </Link>
  );
}

export default async function GradingPage({ searchParams }: PageProps<"/teacher/grading">) {
  const user = await requireRole("TEACHER");
  const examId = firstParam(await searchParams, "exam") ?? null;
  const queue = await getGradingQueue(user, examId, PAGE_SIZE);
  const allPending = queue.exams.reduce((n, e) => n + e.pending, 0);

  return (
    <>
      <PageHeader
        title="Grading"
        description="Answers waiting for your marks, oldest submission first. Results show “Waiting for marking” until every answer is marked."
      />

      {queue.exams.length > 1 || examId ? (
        <nav aria-label="Filter by exam" className="mb-6 flex flex-wrap gap-2">
          <FilterLink href="/teacher/grading" active={!examId}>
            All exams <span className="text-muted-foreground tabular-nums">{allPending}</span>
          </FilterLink>
          {queue.exams.map((e) => (
            <FilterLink key={e.id} href={`/teacher/grading?exam=${e.id}`} active={examId === e.id}>
              {e.title} <span className="text-muted-foreground tabular-nums">{e.pending}</span>
            </FilterLink>
          ))}
        </nav>
      ) : null}

      {queue.items.length === 0 ? (
        <EmptyState
          icon={ClipboardCheckIcon}
          title="Nothing to grade"
          description="Written answers (typed or photos of handwriting) appear here when students submit. Automatically graded questions never need you, but you can adjust any mark from an exam's results."
          action={
            <Link href="/teacher/exams" className="text-sm underline underline-offset-4">
              Go to exams
            </Link>
          }
        />
      ) : (
        <>
          <p className="mb-4 text-sm text-muted-foreground" aria-live="polite">
            Showing {queue.items.length} of {queue.total} waiting.
          </p>
          <ol className="flex flex-col gap-4">
            {queue.items.map((item) => (
              <li key={item.answerId}>
                <Card size="sm">
                  <CardHeader className="flex flex-col gap-1">
                    <p className="text-xs text-muted-foreground">
                      <Link
                        href={`/teacher/exams/${item.attempt.exam.id}/results/${item.attempt.id}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {item.attempt.exam.title} · {item.attempt.student.name}, attempt{" "}
                        {item.attempt.attemptNo}
                      </Link>
                      {item.attempt.submittedAt ? (
                        <>
                          {" · "}
                          <LocalTime
                            iso={item.attempt.submittedAt.toISOString()}
                            dateStyle="medium"
                            timeStyle="short"
                          />
                        </>
                      ) : null}
                    </p>
                    <h2 className="font-medium">
                      Question {item.position + 1}{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        · {QUESTION_TYPE_LABEL[item.question.type]} · {item.question.marks} marks
                      </span>
                    </h2>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3">
                    <p className="whitespace-pre-wrap">{item.question.stem}</p>
                    {item.question.image ? <QuestionImage image={item.question.image} /> : null}
                    {item.question.guidance ? (
                      <div className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
                        <p className="mb-1 text-xs font-medium text-muted-foreground">
                          Marking guidance
                        </p>
                        <p className="whitespace-pre-wrap">{item.question.guidance}</p>
                      </div>
                    ) : null}
                    <div className="rounded-lg border px-3 py-2 text-sm">
                      <p className="mb-1 text-xs font-medium text-muted-foreground">
                        Student&apos;s answer
                      </p>
                      {item.responseText ? (
                        <p className="break-words whitespace-pre-wrap">{item.responseText}</p>
                      ) : null}
                      <AnswerPhotos photos={item.photos} owner="the student's" />
                    </div>
                    <GradeAnswerForm
                      answerId={item.answerId}
                      maxMarks={item.question.marks}
                      awarded={null}
                      feedback={item.feedback}
                      gradingStatus="PENDING_MANUAL"
                      isEssay={item.question.type === "ESSAY"}
                    />
                  </CardContent>
                </Card>
              </li>
            ))}
          </ol>
        </>
      )}
    </>
  );
}
