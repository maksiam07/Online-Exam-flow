import { CalendarClockIcon, ClockIcon, PlayIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getStudentOverview } from "@/features/dashboard/queries";
import { ExamPhaseBadge } from "@/features/exams/components/exam-phase-badge";
import { listStudentExams } from "@/features/exams/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "My exams" };

type StudentExam = Awaited<ReturnType<typeof listStudentExams>>[number];

function ExamCard({ exam }: { exam: StudentExam }) {
  return (
    <Card size="sm" className="h-full">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline">{exam.subject.code}</Badge>
          <ExamPhaseBadge phase={exam.phase} />
        </div>
        <CardTitle className="mt-2">
          <h3>
            <Link href={`/student/exams/${exam.id}`} className="underline-offset-4 hover:underline">
              {exam.title}
            </Link>
          </h3>
        </CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <ClockIcon className="size-3.5" aria-hidden /> {exam.durationMinutes} min
          </span>
          <span>{exam.totalMarks} marks</span>
          <span>
            {exam.maxAttempts} attempt{exam.maxAttempts === 1 ? "" : "s"}
          </span>
        </CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        {exam.phase === "SCHEDULED" ? (
          <p>
            Opens <LocalTime iso={exam.startsAt.toISOString()} dateStyle="full" timeStyle="short" />
          </p>
        ) : exam.phase === "OPEN" ? (
          <p>
            Open until{" "}
            <LocalTime iso={exam.endsAt.toISOString()} dateStyle="full" timeStyle="short" />
          </p>
        ) : (
          <p>
            Closed{" "}
            <LocalTime iso={exam.endsAt.toISOString()} dateStyle="medium" timeStyle="short" />
          </p>
        )}
        {exam.phase === "OPEN" ? (
          <Button
            asChild
            size="sm"
            className="mt-3"
            variant={exam.activeAttemptId ? "default" : "outline"}
          >
            <Link
              href={
                exam.activeAttemptId
                  ? `/attempt/${exam.activeAttemptId}`
                  : `/student/exams/${exam.id}`
              }
            >
              <PlayIcon aria-hidden />
              {exam.activeAttemptId
                ? "Resume"
                : exam.attemptsUsed >= exam.maxAttempts
                  ? "View"
                  : "Open exam"}
            </Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Section({ id, title, exams }: { id: string; title: string; exams: StudentExam[] }) {
  if (exams.length === 0) return null;
  return (
    <section aria-labelledby={id} className="mb-8">
      <h2 id={id} className="mb-3 text-lg font-medium">
        {title}
      </h2>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {exams.map((e) => (
          <li key={e.id}>
            <ExamCard exam={e} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function StudentHomePage() {
  const user = await requireRole("STUDENT");
  const now = new Date();
  const [{ groups }, exams] = await Promise.all([
    getStudentOverview(user.id),
    listStudentExams(user.id, now),
  ]);
  const open = exams.filter((e) => e.phase === "OPEN");
  const upcoming = exams.filter((e) => e.phase === "SCHEDULED");
  const closed = exams.filter((e) => e.phase === "CLOSED").reverse();

  return (
    <>
      <PageHeader
        title={`Hi, ${user.name.split(" ")[0]}`}
        description={
          groups.length > 0 ? (
            <span className="inline-flex flex-wrap items-center gap-1.5">
              Your batch:
              {groups.map((g) => (
                <Badge key={g.id} variant="secondary">
                  {g.name}
                </Badge>
              ))}
            </span>
          ) : (
            "You are not in a batch yet. Your administrator can add you."
          )
        }
      />

      {exams.length === 0 ? (
        <EmptyState
          icon={CalendarClockIcon}
          title="No exams assigned yet"
          description="When a teacher assigns you an exam it will show up here, with its date and time."
        />
      ) : (
        <>
          <Section id="open-heading" title="Open now" exams={open} />
          <Section id="upcoming-heading" title="Upcoming" exams={upcoming} />
          <Section id="closed-heading" title="Past exams" exams={closed} />
        </>
      )}
    </>
  );
}
