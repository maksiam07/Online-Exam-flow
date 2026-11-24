import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { BankForm } from "@/features/questions/components/bank-form";
import { getBankForManage, getTaughtSubjects } from "@/features/questions/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Edit question bank" };

export default async function EditBankPage({ params }: PageProps<"/teacher/banks/[bankId]">) {
  const user = await requireRole("TEACHER");
  const { bankId } = await params;
  const [bank, subjects] = await Promise.all([
    getBankForManage(user, bankId),
    getTaughtSubjects(user.id),
  ]);
  if (!bank) notFound();

  return (
    <>
      <PageHeader
        title={`Edit “${bank.name}”`}
        description={`${bank.subject.code} — ${bank.subject.name} · ${bank._count.questions} questions`}
      />
      <BankForm
        bankId={bank.id}
        subjects={subjects}
        subjectLocked={bank._count.questions > 0}
        initial={{
          name: bank.name,
          description: bank.description ?? "",
          subjectId: bank.subjectId,
          visibility: bank.visibility,
        }}
      />
    </>
  );
}
