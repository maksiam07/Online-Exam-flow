import { ListChecksIcon, PlusIcon } from "lucide-react";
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
import { ExamPhaseBadge } from "@/features/exams/components/exam-phase-badge";
import { listTeacherExams } from "@/features/exams/queries";
import { decimalString } from "@/lib/questions/persist";
import { requireRole } from "@/lib/rbac/guards";
import { firstParam } from "@/lib/search-params";
import type { ExamPhase } from "@/lib/exams/phase";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Exams" };

const TABS: Array<{ key: string; label: string; phases: ExamPhase[] }> = [
  { key: "active", label: "Active", phases: ["DRAFT", "SCHEDULED", "OPEN"] },
  { key: "closed", label: "Closed", phases: ["CLOSED"] },
  { key: "archived", label: "Archived", phases: ["ARCHIVED"] },
];

export default async function ExamsPage({ searchParams }: PageProps<"/teacher/exams">) {
  const user = await requireRole("TEACHER");
  const tabKey = firstParam(await searchParams, "tab") ?? "active";
  const tab = TABS.find((t) => t.key === tabKey) ?? TABS[0]!;
  const exams = await listTeacherExams(user, new Date());
  const shown = exams.filter((e) => tab.phases.includes(e.phase));

  return (
    <>
      <PageHeader
        title="Exams"
        description="Create an exam for one of your classes, write its questions, then invite a batch or students."
        actions={
          <Button asChild>
            <Link href="/teacher/exams/new">
              <PlusIcon aria-hidden /> New exam
            </Link>
          </Button>
        }
      />

      <nav aria-label="Exam status" className="mb-4 flex gap-1 border-b">
        {TABS.map((t) => {
          const count = exams.filter((e) => t.phases.includes(e.phase)).length;
          const active = t.key === tab.key;
          return (
            <Link
              key={t.key}
              href={t.key === "active" ? "/teacher/exams" : `/teacher/exams?tab=${t.key}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
                active
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}{" "}
              <span className="ml-1 text-xs text-muted-foreground tabular-nums">{count}</span>
            </Link>
          );
        })}
      </nav>

      {shown.length === 0 ? (
        <EmptyState
          icon={ListChecksIcon}
          title={tab.key === "active" ? "No active exams" : `No ${tab.label.toLowerCase()} exams`}
          description={
            tab.key === "active"
              ? "Create an exam, add questions or random rules, then publish and assign it."
              : undefined
          }
          action={
            tab.key === "active" ? (
              <Button asChild>
                <Link href="/teacher/exams/new">Create an exam</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Exam</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Window</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Questions</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Marks</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Assigned</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="min-w-48 whitespace-normal">
                    <Link
                      href={`/teacher/exams/${e.id}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {e.title}
                    </Link>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      <Badge variant="outline" className="mr-1">
                        {e.subject.code}
                      </Badge>
                      {e.durationMinutes} min
                    </div>
                  </TableCell>
                  <TableCell>
                    <ExamPhaseBadge phase={e.phase} />
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                    <span className="block">
                      <LocalTime
                        iso={e.startsAt.toISOString()}
                        dateStyle="medium"
                        timeStyle="short"
                      />
                    </span>
                    <span className="block">
                      <span aria-hidden>→ </span>
                      <span className="sr-only">to </span>
                      <LocalTime
                        iso={e.endsAt.toISOString()}
                        dateStyle="medium"
                        timeStyle="short"
                      />
                    </span>
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">
                    {e.questionsPerAttempt}
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">
                    {e.phase === "DRAFT" ? "—" : decimalString(e.totalMarks)}
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">
                    {e._count.assignments === 0 ? (
                      <span className="text-muted-foreground">Not assigned</span>
                    ) : (
                      `${e._count.assignments} target${e._count.assignments === 1 ? "" : "s"}`
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
