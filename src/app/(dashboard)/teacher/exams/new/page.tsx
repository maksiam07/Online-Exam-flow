import { BookOpenIcon } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ExamSettingsForm } from "@/features/exams/components/exam-settings-form";
import { getTaughtSubjects } from "@/features/questions/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "New exam" };

export default async function NewExamPage() {
  const user = await requireRole("TEACHER");
  const subjects = await getTaughtSubjects(user.id);
  return (
    <>
      <PageHeader
        title="New exam"
        description="Start with the schedule and rules; you add questions on the next screen."
      />
      {subjects.length === 0 ? (
        <EmptyState
          icon={BookOpenIcon}
          title="You are not assigned to any subject"
          description="Ask an administrator to assign you to a subject before creating exams."
        />
      ) : (
        <Card className="max-w-3xl">
          <CardContent>
            <ExamSettingsForm
              mode="create"
              subjects={subjects.map(({ id, code, name }) => ({ id, code, name }))}
            />
          </CardContent>
        </Card>
      )}
    </>
  );
}
