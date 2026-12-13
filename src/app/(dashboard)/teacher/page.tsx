import {
  BookOpenIcon,
  CalendarClockIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  PlusIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import { ClassCards } from "@/features/classes/components/class-cards";
import { listTeacherClasses } from "@/features/classes/queries";
import { listTeacherExams } from "@/features/exams/queries";
import { countPendingGrading } from "@/features/results/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Teacher overview" };

export default async function TeacherOverviewPage() {
  const user = await requireRole("TEACHER");
  const [classes, exams, toGrade] = await Promise.all([
    listTeacherClasses(user.id),
    listTeacherExams(user, new Date()),
    countPendingGrading(user),
  ]);
  const firstName = user.name.split(" ")[0];

  if (classes.length === 0) {
    return (
      <>
        <PageHeader title={`Welcome, ${firstName}`} />
        <EmptyState
          icon={BookOpenIcon}
          title="Waiting for your classes"
          description="An administrator assigns the classes you teach. As soon as they do, you can create exams and invite students. You will see them here."
        />
      </>
    );
  }

  const upcoming = exams.filter((e) => e.phase === "SCHEDULED" || e.phase === "OPEN").length;
  const drafts = exams.filter((e) => e.phase === "DRAFT").length;

  return (
    <>
      <PageHeader
        title={`Welcome, ${firstName}`}
        description="Pick a class, create an exam, invite a batch. Grading is automatic."
        actions={
          <Button asChild>
            <Link href="/teacher/exams/new">
              <PlusIcon aria-hidden /> New exam
            </Link>
          </Button>
        }
      />

      <section aria-label="At a glance" className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="My classes" value={classes.length} icon={BookOpenIcon} />
        <Link
          href="/teacher/exams"
          className="rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <StatCard
            label="Upcoming or open exams"
            value={upcoming}
            hint={
              drafts > 0 ? `${drafts} draft${drafts === 1 ? "" : "s"} not published` : undefined
            }
            icon={CalendarClockIcon}
          />
        </Link>
        <Link
          href="/teacher/exams?tab=closed"
          className="rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <StatCard
            label="Finished exams"
            value={exams.filter((e) => e.phase === "CLOSED").length}
            hint="Open one to see its results"
            icon={ClipboardListIcon}
          />
        </Link>
        <Link
          href="/teacher/grading"
          className="rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <StatCard
            label="Written answers to mark"
            value={toGrade}
            hint={toGrade === 0 ? "All caught up" : "Everything else is graded automatically"}
            icon={ClipboardCheckIcon}
          />
        </Link>
      </section>

      <section aria-labelledby="classes-heading">
        <h2 id="classes-heading" className="mb-3 text-lg font-medium">
          My classes
        </h2>
        <ClassCards classes={classes} />
      </section>
    </>
  );
}
