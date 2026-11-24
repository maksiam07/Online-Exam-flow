import { ClipboardListIcon, MailIcon, PlayIcon, TrophyIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getPlatformReport } from "@/features/admin/queries";
import { LazyBarChart } from "@/features/analytics/components/lazy-bar-chart";
import { ExamPhaseBadge } from "@/features/exams/components/exam-phase-badge";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Reports" };

function pct(value: number | null) {
  return value === null ? "—" : `${value}%`;
}

export default async function AdminReportsPage() {
  await requireRole("ADMIN");
  const report = await getPlatformReport(new Date());
  const { totals, email } = report;

  return (
    <>
      <PageHeader
        title="Reports"
        description="Activity and results across the platform. Class figures use each student's best attempt."
      />

      <section aria-label="Key figures" className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Exams"
          value={totals.exams}
          hint={`${totals.published} published`}
          icon={ClipboardListIcon}
        />
        <StatCard label="Attempts, last 30 days" value={totals.attempts30} icon={PlayIcon} />
        <StatCard
          label="Graded results"
          value={totals.results}
          hint="One per student per exam"
          icon={TrophyIcon}
        />
        <StatCard
          label="Emails sent"
          value={email.sent}
          hint={`${email.failed} failed · ${email.pending} waiting · ${email.skipped} skipped`}
          icon={MailIcon}
        />
      </section>

      <div className="mb-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Attempts started per day</h2>
            </CardTitle>
            <CardDescription>Last 30 days (UTC).</CardDescription>
          </CardHeader>
          <CardContent>
            <figure>
              <div aria-hidden>
                <LazyBarChart
                  valueLabel="Attempts"
                  data={report.attemptsPerDay.map((d) => ({
                    label: d.day.slice(5),
                    value: d.count,
                    detail: d.day,
                  }))}
                />
              </div>
              <figcaption className="sr-only">
                Attempts started per day:{" "}
                {report.attemptsPerDay
                  .filter((d) => d.count > 0)
                  .map((d) => `${d.day}: ${d.count}`)
                  .join(", ") || "none"}
              </figcaption>
            </figure>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <h2>By subject</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Subject</TableHead>
                  <TableHead className="text-right">Exams</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Attempts</TableHead>
                  <TableHead className="text-right">Average</TableHead>
                  <TableHead className="text-right">Pass rate</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {report.subjects.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="whitespace-normal">
                      <span className="font-medium">{s.code}</span>{" "}
                      <span className="text-muted-foreground">{s.name}</span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{s.exams}</TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">
                      {s.attempts}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {pct(s.averagePercent)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{pct(s.passRate)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>All exams</h2>
          </CardTitle>
          <CardDescription>
            Open an exam to see its results and analytics (read-only).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Exam</TableHead>
                <TableHead className="hidden md:table-cell">Teacher</TableHead>
                <TableHead className="hidden lg:table-cell">Opens</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Students</TableHead>
                <TableHead className="text-right">Average</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Pass rate</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {report.exams.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="whitespace-normal">
                    <span className="flex flex-wrap items-center gap-2">
                      {e.phase === "DRAFT" ? (
                        <span className="font-medium">{e.title}</span>
                      ) : (
                        <Link
                          href={`/admin/exams/${e.id}`}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {e.title}
                        </Link>
                      )}
                      <ExamPhaseBadge phase={e.phase} />
                    </span>
                    <span className="block text-xs text-muted-foreground">{e.subjectCode}</span>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">
                    {e.teacher}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">
                    <LocalTime
                      iso={e.startsAt.toISOString()}
                      dateStyle="medium"
                      timeStyle="short"
                    />
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">
                    {e.students}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{pct(e.averagePercent)}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">
                    {pct(e.passRate)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
