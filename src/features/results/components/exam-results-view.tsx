import {
  ArrowLeftIcon,
  ChartColumnIcon,
  ClipboardCheckIcon,
  DownloadIcon,
  FlagIcon,
  TrophyIcon,
} from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ExamPhaseBadge } from "@/features/exams/components/exam-phase-badge";
import { PassBadge } from "./result-badges";
import { ResultsReleaseControls } from "./results-release-controls";
import type { ExamResults } from "../queries";
import { RESULTS_VISIBILITY_LABEL } from "@/lib/exams/constants";
import { provisionalScoreText } from "@/lib/results/outcome";

const STATUS: Record<ExamResults["rows"][number]["status"], string> = {
  IN_PROGRESS: "In progress",
  SUBMITTED: "Submitted",
  EXPIRED: "Time ran out",
};

function ReleaseLine({ data }: { data: ExamResults }) {
  const { release, exam } = data;
  if (release.released) {
    return <span>Students can see their results.</span>;
  }
  return (
    <span>
      Hidden from students
      {release.automaticAt ? (
        <>
          {" "}
          until{" "}
          <LocalTime iso={release.automaticAt.toISOString()} dateStyle="medium" timeStyle="short" />
        </>
      ) : exam.resultsVisibility === "MANUAL" ? (
        " until you release them"
      ) : null}
      .
    </span>
  );
}

/**
 * Every attempt of an exam with class figures. The exam's teacher can grade, release and hide
 * results; admins see the same page read-only.
 */
export function ExamResultsView({
  data,
  basePath,
  back,
  canManage,
}: {
  data: ExamResults;
  /** e.g. /teacher/exams/<id> or /admin/exams/<id> */
  basePath: string;
  back: { href: string; label: string };
  canManage: boolean;
}) {
  const { exam, phase, release, rows, summary } = data;

  return (
    <>
      <PageHeader
        title={`Results — ${exam.title}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Link
              href={back.href}
              className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
            >
              <ArrowLeftIcon className="size-3.5" aria-hidden /> {back.label}
            </Link>
            <ExamPhaseBadge phase={phase} />
            <span>
              {RESULTS_VISIBILITY_LABEL[exam.resultsVisibility]} · <ReleaseLine data={data} />
            </span>
          </span>
        }
        actions={
          <>
            {canManage && summary.pendingAnswers > 0 ? (
              <Button asChild variant="outline">
                <Link href={`/teacher/grading?exam=${exam.id}`}>
                  <ClipboardCheckIcon aria-hidden /> Grade {summary.pendingAnswers}{" "}
                  {summary.pendingAnswers === 1 ? "answer" : "answers"}
                </Link>
              </Button>
            ) : null}
            <Button asChild variant="outline">
              <Link href={`${basePath}/analytics`}>
                <ChartColumnIcon aria-hidden /> Analytics
              </Link>
            </Button>
            {canManage ? (
              <ResultsReleaseControls
                examId={exam.id}
                canRelease={release.canRelease}
                canWithdraw={release.canWithdraw}
                reviewMode={exam.reviewMode}
              />
            ) : null}
          </>
        }
      />

      <section aria-label="Summary" className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Students finished"
          value={summary.studentsFinished}
          hint={`${summary.attempts} attempt${summary.attempts === 1 ? "" : "s"}${summary.inProgress > 0 ? `, ${summary.inProgress} in progress` : ""}`}
        />
        <StatCard
          label="Average score"
          value={summary.averagePercent === null ? "—" : `${summary.averagePercent}%`}
          hint={
            summary.waitingForMarking > 0
              ? `Marked students only; ${summary.waitingForMarking} waiting for marking`
              : "Best attempt per student"
          }
        />
        <StatCard
          label="Pass rate"
          value={summary.passRate === null ? "—" : `${summary.passRate}%`}
          hint={`Pass mark ${exam.passMarks} of ${exam.totalMarks}`}
        />
        <StatCard
          label="Integrity flags"
          value={summary.flaggedAttempts}
          hint="Attempts with focus or fullscreen events"
        />
      </section>

      {rows.length > 0 ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">Download results:</span>
          <Button asChild size="sm" variant="outline">
            <a href={`/api/exams/${exam.id}/results/export?format=csv`}>
              <DownloadIcon aria-hidden /> CSV
            </a>
          </Button>
          <Button asChild size="sm" variant="outline">
            <a href={`/api/exams/${exam.id}/results/export?format=xlsx`}>
              <DownloadIcon aria-hidden /> Excel
            </a>
          </Button>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          icon={TrophyIcon}
          title="No attempts yet"
          description="Results appear here as soon as students start the exam."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead className="hidden sm:table-cell">Attempt</TableHead>
              <TableHead className="hidden xl:table-cell">Finished</TableHead>
              <TableHead>Score</TableHead>
              <TableHead className="hidden md:table-cell">Outcome</TableHead>
              <TableHead className="hidden md:table-cell">Flags</TableHead>
              <TableHead>
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="whitespace-normal">
                  <span className="block font-medium">{row.student.name}</span>
                  <span className="block text-xs text-muted-foreground">{row.student.email}</span>
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  <span className="tabular-nums">#{row.attemptNo}</span>{" "}
                  <Badge
                    variant={row.status === "IN_PROGRESS" ? "default" : "secondary"}
                    className="ml-1"
                  >
                    {STATUS[row.status]}
                  </Badge>
                </TableCell>
                <TableCell className="hidden text-muted-foreground xl:table-cell">
                  {row.submittedAt ? (
                    <LocalTime
                      iso={row.submittedAt.toISOString()}
                      dateStyle="medium"
                      timeStyle="short"
                    />
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="tabular-nums">
                  {row.result?.status === "PROVISIONAL" ? (
                    <span className="text-muted-foreground">
                      {provisionalScoreText(row.result.score, row.result.maxScore)}
                    </span>
                  ) : row.result ? (
                    <>
                      <span className="font-medium">
                        {row.result.score} / {row.result.maxScore}
                      </span>{" "}
                      <span className="text-muted-foreground">({row.result.percentage}%)</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  {row.result ? (
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <PassBadge
                        passed={row.result.passed}
                        provisional={row.result.status === "PROVISIONAL"}
                      />
                      {row.pendingAnswers > 0 ? (
                        <span className="text-xs text-muted-foreground">
                          {row.pendingAnswers} to grade
                        </span>
                      ) : null}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  {row.flagCount > 0 ? (
                    <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                      <FlagIcon className="size-3.5" aria-hidden />
                      <span className="tabular-nums">{row.flagCount}</span>
                      <span className="sr-only">integrity events</span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">0</span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Button asChild size="sm" variant="ghost">
                    <Link href={`${basePath}/results/${row.id}`}>
                      Review
                      <span className="sr-only">
                        {" "}
                        {row.student.name}, attempt {row.attemptNo}
                      </span>
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
