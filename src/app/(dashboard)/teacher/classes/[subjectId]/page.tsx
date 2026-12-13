import { ArrowLeftIcon, ClipboardListIcon, PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState } from "@/components/empty-state";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getTeacherClass } from "@/features/classes/queries";
import { ExamPhaseBadge } from "@/features/exams/components/exam-phase-badge";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Class details" };

export default async function ClassDetailsPage({
  params,
}: PageProps<"/teacher/classes/[subjectId]">) {
  const user = await requireRole("TEACHER");
  const { subjectId } = await params;
  const data = await getTeacherClass(user.id, subjectId, new Date());
  if (!data) notFound();

  return (
    <>
      <PageHeader
        title={data.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Link
              href="/teacher/classes"
              className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
            >
              <ArrowLeftIcon className="size-3.5" aria-hidden /> My classes
            </Link>
            <span aria-hidden>·</span>
            <Badge variant="outline">{data.code}</Badge>
          </span>
        }
        actions={
          <Button asChild>
            <Link href={`/teacher/exams/new?class=${data.id}`}>
              <PlusIcon aria-hidden /> New exam
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="exams-heading" className="min-w-0">
          <h2 id="exams-heading" className="mb-3 text-lg font-medium">
            Your exams in this class
          </h2>
          {data.exams.length === 0 ? (
            <EmptyState
              icon={ClipboardListIcon}
              title="No exams yet"
              description="Create the first exam: write its questions, then invite a batch or students."
              action={
                <Button asChild>
                  <Link href={`/teacher/exams/new?class=${data.id}`}>Create an exam</Link>
                </Button>
              }
            />
          ) : (
            <Card>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Exam</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Opens</TableHead>
                      <TableHead className="text-right">Questions</TableHead>
                      <TableHead className="text-right">Finished</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.exams.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell>
                          <Link
                            href={`/teacher/exams/${e.id}`}
                            className="font-medium underline-offset-4 hover:underline"
                          >
                            {e.title}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <ExamPhaseBadge phase={e.phase} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          <LocalTime iso={e.startsAt.toISOString()} timeStyle="short" />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {e._count.questions}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {e._count.attempts}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </section>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>About this class</h2>
              </CardTitle>
              {data.description ? <CardDescription>{data.description}</CardDescription> : null}
            </CardHeader>
            <CardContent>
              <h3 className="mb-2 text-sm font-medium">Teachers</h3>
              <ul className="flex flex-col gap-1 text-sm">
                {data.teachers.map((t) => (
                  <li key={t.id}>
                    {t.name}
                    {t.id === user.id ? (
                      <span className="text-muted-foreground"> (you)</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {data.groups.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>Batches of this class</h2>
                </CardTitle>
                <CardDescription>
                  You can invite any batch from an exam&apos;s page.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="divide-y text-sm">
                  {data.groups.map((g) => (
                    <li key={g.id} className="flex justify-between py-2 first:pt-0 last:pb-0">
                      <span className="font-medium">{g.name}</span>
                      <span className="text-muted-foreground">
                        {g.code} · {g._count.members} students
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
