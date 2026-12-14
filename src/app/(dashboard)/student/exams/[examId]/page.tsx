import { ArrowLeftIcon, CheckCircle2Icon, InfoIcon, PlayIcon, TrophyIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { StartAttemptButton } from "@/features/attempts/components/start-attempt-button";
import { getStudentExamLobby } from "@/features/attempts/queries";
import { ExamPhaseBadge } from "@/features/exams/components/exam-phase-badge";
import { getLobbyScores, type ResultView } from "@/features/results/queries";
import { requireRole } from "@/lib/rbac/guards";
import { provisionalScoreText } from "@/lib/results/outcome";
import { firstParam } from "@/lib/search-params";

export const metadata: Metadata = { title: "Exam" };

const RESULTS_NOTE = {
  IMMEDIATE: "You see your result right after submitting.",
  AFTER_CLOSE: "Results are released when the exam window closes.",
  MANUAL: "Results are released by your teacher.",
} as const;

const STATUS_LABEL = {
  IN_PROGRESS: "In progress",
  SUBMITTED: "Submitted",
  EXPIRED: "Time ran out",
} as const;

function AttemptResultCell({
  attemptId,
  inProgress,
  result,
}: {
  attemptId: string;
  inProgress: boolean;
  result: ResultView | null;
}) {
  if (inProgress) return <span className="text-muted-foreground">—</span>;
  return (
    <Link
      href={`/student/results/${attemptId}`}
      className="tabular-nums underline-offset-4 hover:underline"
    >
      {result?.status === "PROVISIONAL" ? (
        <span className="text-muted-foreground">
          {provisionalScoreText(result.score, result.maxScore)}
        </span>
      ) : result ? (
        <span className="font-medium">
          {result.score} / {result.maxScore}
        </span>
      ) : (
        <span className="text-muted-foreground">Not released yet</span>
      )}
    </Link>
  );
}

export default async function StudentExamPage({
  params,
  searchParams,
}: PageProps<"/student/exams/[examId]">) {
  const user = await requireRole("STUDENT");
  const { examId } = await params;
  const submitted = firstParam(await searchParams, "submitted");
  const now = new Date();
  const lobby = await getStudentExamLobby(user.id, examId, now);
  if (!lobby) notFound();
  // After the lobby query: it closes (and grades) any attempt whose time is up.
  const scores = await getLobbyScores(user.id, examId, now);
  const { exam, phase, active, start, minutesIfStartedNow } = lobby;
  const justSubmitted = submitted
    ? exam.attempts.find((a) => a.id === submitted && a.status !== "IN_PROGRESS")
    : null;

  return (
    <>
      <PageHeader
        title={exam.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Link
              href="/student"
              className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
            >
              <ArrowLeftIcon className="size-3.5" aria-hidden /> My exams
            </Link>
            <Badge variant="outline">{exam.subject.code}</Badge>
            <ExamPhaseBadge phase={phase} />
          </span>
        }
      />

      {justSubmitted ? (
        <div
          role="status"
          className="mb-6 flex items-start gap-3 rounded-xl border border-emerald-600/30 bg-emerald-600/5 p-4"
        >
          <CheckCircle2Icon
            className="mt-0.5 size-5 text-emerald-700 dark:text-emerald-400"
            aria-hidden
          />
          <div className="text-sm">
            <p className="font-medium">
              {justSubmitted.status === "EXPIRED"
                ? "Time was up — your exam was submitted automatically."
                : "Your exam has been submitted."}
            </p>
            <p className="text-muted-foreground">
              Every answer saved before the deadline counts.{" "}
              {scores.released ? null : RESULTS_NOTE[exam.resultsVisibility]}
            </p>
            {scores.released ? (
              <Button asChild size="sm" className="mt-3">
                <Link href={`/student/results/${justSubmitted.id}`}>
                  <TrophyIcon aria-hidden /> See your result
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>About this exam</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3 text-sm sm:grid-cols-[10rem_1fr]">
                <dt className="text-muted-foreground">Window</dt>
                <dd>
                  <LocalTime
                    iso={exam.startsAt.toISOString()}
                    dateStyle="medium"
                    timeStyle="short"
                  />{" "}
                  –{" "}
                  <LocalTime iso={exam.endsAt.toISOString()} dateStyle="medium" timeStyle="short" />
                </dd>
                <dt className="text-muted-foreground">Time limit</dt>
                <dd>{exam.durationMinutes} minutes, starting when you press Start</dd>
                <dt className="text-muted-foreground">Questions</dt>
                <dd>
                  {exam.questionsPerAttempt} · {exam.totalMarks} marks · pass mark {exam.passMarks}
                </dd>
                <dt className="text-muted-foreground">Attempts</dt>
                <dd>
                  {exam.attempts.length} of {exam.maxAttempts} used
                </dd>
                {exam.negativeMarkPercent !== "0" ? (
                  <>
                    <dt className="text-muted-foreground">Wrong answers</dt>
                    <dd>
                      Cost {exam.negativeMarkPercent}% of the question&apos;s marks. Unanswered
                      questions cost nothing.
                    </dd>
                  </>
                ) : null}
                <dt className="text-muted-foreground">Results</dt>
                <dd>{RESULTS_NOTE[exam.resultsVisibility]}</dd>
              </dl>
              {exam.instructions ? (
                <div className="mt-4 rounded-lg bg-muted/60 p-3 text-sm">
                  <p className="mb-1 font-medium">Instructions from your teacher</p>
                  <p className="whitespace-pre-wrap">{exam.instructions}</p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {exam.attempts.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>Your attempts</h2>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Started</TableHead>
                      <TableHead className="hidden sm:table-cell">Submitted</TableHead>
                      <TableHead>Result</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {exam.attempts.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="tabular-nums">{a.attemptNo}</TableCell>
                        <TableCell>
                          <Badge variant={a.status === "IN_PROGRESS" ? "default" : "secondary"}>
                            {STATUS_LABEL[a.status]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          <LocalTime
                            iso={a.startedAt.toISOString()}
                            dateStyle="medium"
                            timeStyle="short"
                          />
                        </TableCell>
                        <TableCell className="hidden text-muted-foreground sm:table-cell">
                          {a.submittedAt ? (
                            <LocalTime
                              iso={a.submittedAt.toISOString()}
                              dateStyle="medium"
                              timeStyle="short"
                            />
                          ) : (
                            "—"
                          )}
                        </TableCell>
                        <TableCell>
                          <AttemptResultCell
                            attemptId={a.id}
                            inProgress={a.status === "IN_PROGRESS"}
                            result={scores.byAttempt.get(a.id) ?? null}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          ) : null}
        </div>

        <Card className="self-start">
          <CardHeader>
            <CardTitle>
              <h2>{active ? "Continue" : "Take the exam"}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            {active ? (
              <>
                <p>You have an attempt in progress. The timer kept running while you were away.</p>
                <Button asChild size="lg">
                  <Link href={`/attempt/${active.id}`}>
                    <PlayIcon aria-hidden /> Resume attempt
                  </Link>
                </Button>
              </>
            ) : start.ok ? (
              <>
                <p className="flex items-start gap-2 text-muted-foreground">
                  <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                  Answers save automatically. Leaving the exam tab
                  {exam.requireFullscreen ? " or exiting fullscreen" : ""} is recorded for your
                  teacher (it never fails you automatically).
                </p>
                <StartAttemptButton
                  examId={exam.id}
                  durationMinutes={exam.durationMinutes}
                  minutesAvailable={minutesIfStartedNow}
                  attemptNo={exam.attempts.length + 1}
                  requireFullscreen={exam.requireFullscreen}
                />
              </>
            ) : (
              <p className="text-muted-foreground">
                {start.reason === "NOT_OPEN_YET" ? (
                  <>
                    Opens{" "}
                    <LocalTime
                      iso={exam.startsAt.toISOString()}
                      dateStyle="full"
                      timeStyle="short"
                    />
                    .
                  </>
                ) : (
                  start.message
                )}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
