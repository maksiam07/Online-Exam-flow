import { BookOpenIcon } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { BankForm } from "@/features/questions/components/bank-form";
import { getTaughtSubjects } from "@/features/questions/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "New question bank" };

export default async function NewBankPage() {
  const user = await requireRole("TEACHER");
  const subjects = await getTaughtSubjects(user.id);

  return (
    <>
      <PageHeader
        title="New question bank"
        description="A bank belongs to one subject you teach."
      />
      {subjects.length === 0 ? (
        <EmptyState
          icon={BookOpenIcon}
          title="You are not assigned to any subject"
          description="Ask an administrator to assign you to a subject before creating a bank."
        />
      ) : (
        <BankForm subjects={subjects} />
      )}
    </>
  );
}
