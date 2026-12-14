import { TrophyIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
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
import { PassBadge } from "@/features/results/components/result-badges";
import { listStudentResults, type StudentResultRow } from "@/features/results/queries";
import { requireRole } from "@/lib/rbac/guards";
import { provisionalScoreText } from "@/lib/results/outcome";

export const metadata: Metadata = { title: "My results" };

function NotReleased({ row }: { row: StudentResultRow }) {
  return (
    <span className="text-sm text-muted-foreground">
      {row.availableAt ? (
        <>
          From{" "}
          <LocalTime iso={row.availableAt.toISOString()} dateStyle="medium" timeStyle="short" />
        </>
      ) : (
        "Released by your teacher"
      )}
    </span>
  );
}

export default async function StudentResultsPage() {
  const user = await requireRole("STUDENT");
  const rows = await listStudentResults(user.id, new Date());

  return (
    <>
      <PageHeader
        title="My results"
        description="Every exam you have finished. Scores appear when your teacher's release rule allows."
      />
      {rows.length === 0 ? (
        <EmptyState
          icon={TrophyIcon}
          title="No results yet"
          description="When you finish an exam it is listed here."
          action={
            <Button asChild variant="outline">
              <Link href="/student">Go to my exams</Link>
            </Button>
          }
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Exam</TableHead>
              <TableHead className="hidden sm:table-cell">Finished</TableHead>
              <TableHead>Score</TableHead>
              <TableHead className="hidden md:table-cell">Outcome</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="whitespace-normal">
                  <Link
                    href={`/student/results/${row.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {row.exam.title}
                  </Link>
                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <Badge variant="outline">{row.exam.subjectCode}</Badge>
                    Attempt {row.attemptNo}
                    {row.status === "EXPIRED" ? " · time ran out" : ""}
                  </span>
                </TableCell>
                <TableCell className="hidden text-muted-foreground sm:table-cell">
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
                <TableCell>
                  {row.result?.status === "PROVISIONAL" ? (
                    <span className="text-muted-foreground tabular-nums">
                      {provisionalScoreText(row.result.score, row.result.maxScore)}
                    </span>
                  ) : row.result ? (
                    <span className="tabular-nums">
                      <span className="font-medium">
                        {row.result.score} / {row.result.maxScore}
                      </span>{" "}
                      <span className="text-muted-foreground">({row.result.percentage}%)</span>
                    </span>
                  ) : (
                    <NotReleased row={row} />
                  )}
                </TableCell>
                <TableCell className="hidden md:table-cell">
                  {row.result ? (
                    <PassBadge
                      passed={row.result.passed}
                      provisional={row.result.status === "PROVISIONAL"}
                    />
                  ) : (
                    <Badge variant="outline" className="text-muted-foreground">
                      Not released
                    </Badge>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
