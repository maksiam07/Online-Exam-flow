import {
  ArrowLeftIcon,
  BookmarkIcon,
  ClockIcon,
  DownloadIcon,
  FlagIcon,
  ShieldCheckIcon,
} from "lucide-react";
import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDuration } from "@/lib/domain/timing";
import type { TeacherAttemptReview } from "../queries";
import { GradeAnswerForm } from "./grade-answer-form";
import { ReviewQuestion } from "./review-question";
import { countOutcomes } from "@/lib/results/outcome";
import { ScoreSummary } from "./score-summary";

const EVENT_LABEL = {
  TAB_HIDDEN: "Switched tab or minimised",
  WINDOW_BLUR: "Left the window",
  FULLSCREEN_EXIT: "Exited fullscreen",
} as const;

const STATUS_LABEL = {
  IN_PROGRESS: "In progress",
  SUBMITTED: "Submitted by the student",
  EXPIRED: "Closed when time ran out",
} as const;

/**
 * One attempt as the exam's teacher (who can grade) or an admin (read-only) sees it: answers
 * with the key, time spent, grading state and the integrity timeline.
 */
export function AttemptReviewView({
  data,
  backHref,
  canGrade,
}: {
  data: TeacherAttemptReview;
  backHref: string;
  canGrade: boolean;
}) {
  const { attempt, student, exam, result, events, items } = data;
  const finished = attempt.status !== "IN_PROGRESS";
  const usedMs =
    (attempt.submittedAt ?? attempt.deadlineAt).getTime() - attempt.startedAt.getTime();

  return (
    <>
      <PageHeader
        title={`${student.name} — attempt ${attempt.attemptNo}`}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
            >
              <ArrowLeftIcon className="size-3.5" aria-hidden /> Results
            </Link>
            <span>{exam.title}</span>
            <span>·</span>
            <span>{student.email}</span>
          </span>
        }
        actions={
          finished && result ? (
            <Button asChild variant="outline">
              <a href={`/api/results/${attempt.id}/pdf`}>
                <DownloadIcon aria-hidden /> PDF
              </a>
            </Button>
          ) : null
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {result ? (
            <ScoreSummary
              result={result}
              passMarks={exam.passMarks}
              counts={countOutcomes(items.map((item) => item.outcome))}
            />
          ) : null}

          <section aria-labelledby="answers-heading" className="flex flex-col gap-4">
            <h2 id="answers-heading" className="text-lg font-medium">
              Answers
            </h2>
            <ol className="flex flex-col gap-4">
              {items.map((item) => (
                <li key={item.answerId}>
                  <ReviewQuestion
                    item={item}
                    perspective="teacher"
                    meta={
                      <span className="inline-flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <ClockIcon className="size-3" aria-hidden />
                          {formatDuration(item.timeSpentMs)}
                        </span>
                        {item.flagged ? (
                          <span className="inline-flex items-center gap-1">
                            <BookmarkIcon className="size-3" aria-hidden /> Marked for review
                          </span>
                        ) : null}
                        {item.gradingStatus === "MANUAL" && item.gradedBy ? (
                          <span>Graded by {item.gradedBy}</span>
                        ) : null}
                      </span>
                    }
                    footer={
                      finished && canGrade ? (
                        <GradeAnswerForm
                          answerId={item.answerId}
                          maxMarks={item.marks}
                          awarded={item.awarded}
                          feedback={item.feedback}
                          gradingStatus={item.gradingStatus}
                          isEssay={item.type === "ESSAY"}
                          collapsible={item.gradingStatus !== "PENDING_MANUAL"}
                        />
                      ) : null
                    }
                  />
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="flex flex-col gap-6 lg:sticky lg:top-6 lg:self-start">
          <Card size="sm">
            <CardHeader>
              <CardTitle>
                <h2>Attempt</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[7rem_1fr] gap-2 text-sm">
                <dt className="text-muted-foreground">Status</dt>
                <dd>{STATUS_LABEL[attempt.status]}</dd>
                <dt className="text-muted-foreground">Started</dt>
                <dd>
                  <LocalTime
                    iso={attempt.startedAt.toISOString()}
                    dateStyle="medium"
                    timeStyle="short"
                  />
                </dd>
                <dt className="text-muted-foreground">Finished</dt>
                <dd>
                  {attempt.submittedAt ? (
                    <LocalTime
                      iso={attempt.submittedAt.toISOString()}
                      dateStyle="medium"
                      timeStyle="short"
                    />
                  ) : (
                    "—"
                  )}
                </dd>
                <dt className="text-muted-foreground">Time used</dt>
                <dd>{finished ? formatDuration(usedMs) : "—"}</dd>
              </dl>
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle>
                <h2 className="inline-flex items-center gap-2">
                  {attempt.flagCount > 0 ? (
                    <FlagIcon className="size-4 text-amber-600" aria-hidden />
                  ) : (
                    <ShieldCheckIcon className="size-4 text-emerald-600" aria-hidden />
                  )}
                  Integrity events ({attempt.flagCount})
                </h2>
              </CardTitle>
              <CardDescription>
                Recorded for the teacher&apos;s judgement. They never change the grade
                automatically.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {events.length === 0 ? (
                <p className="text-sm text-muted-foreground">None recorded.</p>
              ) : (
                <ol className="flex flex-col gap-2 text-sm">
                  {events.map((e) => (
                    <li key={e.id} className="flex flex-col rounded-md bg-muted/50 px-2.5 py-1.5">
                      <span className="font-medium">{EVENT_LABEL[e.type]}</span>
                      <span className="text-xs text-muted-foreground">
                        <LocalTime iso={e.receivedAt.toISOString()} timeStyle="medium" />
                        {e.awayMs ? ` · away ${formatDuration(e.awayMs)}` : ""}
                        {e.questionPosition !== null
                          ? ` · on question ${e.questionPosition + 1}`
                          : ""}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
