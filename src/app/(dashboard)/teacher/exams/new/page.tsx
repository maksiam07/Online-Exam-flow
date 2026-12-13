import { BookOpenIcon } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ExamSettingsForm } from "@/features/exams/components/exam-settings-form";
import { getTaughtSubjects } from "@/features/questions/queries";
import { requireRole } from "@/lib/rbac/guards";
import { firstParam } from "@/lib/search-params";

export const metadata: Metadata = { title: "New exam" };

export default async function NewExamPage({ searchParams }: PageProps<"/teacher/exams/new">) {
  const user = await requireRole("TEACHER");
  const subjects = await getTaughtSubjects(user.id);
  // "New exam" on a class card links here with ?class=<subjectId>.
  const preselected = firstParam(await searchParams, "class");
  return (
    <>
      <PageHeader
        title="New exam"
        description="Step 1 of 3: pick the class and the time. Next you write the questions, then invite students."
      />
      {subjects.length === 0 ? (
        <EmptyState
          icon={BookOpenIcon}
          title="You have no class yet"
          description="An administrator assigns your classes. You can create exams once they do."
        />
      ) : (
        <Card className="max-w-3xl">
          <CardContent>
            <ExamSettingsForm
              mode="create"
              subjects={subjects.map(({ id, code, name }) => ({ id, code, name }))}
              defaultSubjectId={preselected}
            />
          </CardContent>
        </Card>
      )}
    </>
  );
}
