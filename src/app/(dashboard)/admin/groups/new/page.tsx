import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { GroupForm } from "@/features/groups/components/group-form";
import { listAllSubjectsForForms } from "@/features/admin/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "New class" };

export default async function AdminNewGroupPage() {
  await requireRole("ADMIN");
  const subjects = await listAllSubjectsForForms();
  return (
    <>
      <PageHeader title="New class" description="You can add students right after creating it." />
      <Card className="max-w-2xl">
        <CardContent>
          <GroupForm
            basePath="/admin/groups"
            subjects={subjects.map(({ id, code, name }) => ({ id, code, name }))}
          />
        </CardContent>
      </Card>
    </>
  );
}
