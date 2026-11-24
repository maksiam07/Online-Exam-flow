import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { GroupForm } from "@/features/groups/components/group-form";
import { getTaughtSubjects } from "@/features/questions/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "New class" };

export default async function NewGroupPage() {
  const user = await requireRole("TEACHER");
  const subjects = await getTaughtSubjects(user.id);
  return (
    <>
      <PageHeader title="New class" description="You can add students right after creating it." />
      <Card className="max-w-2xl">
        <CardContent>
          <GroupForm subjects={subjects.map(({ id, code, name }) => ({ id, code, name }))} />
        </CardContent>
      </Card>
    </>
  );
}
