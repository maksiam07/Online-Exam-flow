import { BookOpenIcon } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ClassCards } from "@/features/classes/components/class-cards";
import { listTeacherClasses } from "@/features/classes/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "My classes" };

export default async function MyClassesPage() {
  const user = await requireRole("TEACHER");
  const classes = await listTeacherClasses(user.id);
  return (
    <>
      <PageHeader
        title="My classes"
        description="The classes an administrator assigned to you. Open one for its details and exams."
      />
      {classes.length === 0 ? (
        <EmptyState
          icon={BookOpenIcon}
          title="No classes yet"
          description="An administrator assigns the classes you teach. Ask them to add you."
        />
      ) : (
        <ClassCards classes={classes} />
      )}
    </>
  );
}
