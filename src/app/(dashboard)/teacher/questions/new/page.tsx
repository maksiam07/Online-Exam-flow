import { LibraryBigIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { QuestionForm } from "@/features/questions/components/question-form";
import { emptyDraft } from "@/features/questions/draft";
import { getOwnBanks, getTaughtSubjects } from "@/features/questions/queries";
import { requireRole } from "@/lib/rbac/guards";
import { firstParam } from "@/lib/search-params";

export const metadata: Metadata = { title: "New question" };

export default async function NewQuestionPage({
  searchParams,
}: PageProps<"/teacher/questions/new">) {
  const user = await requireRole("TEACHER");
  const requestedBank = firstParam(await searchParams, "bank");
  const [banks, subjects] = await Promise.all([getOwnBanks(user.id), getTaughtSubjects(user.id)]);

  if (banks.length === 0) {
    return (
      <>
        <PageHeader title="New question" />
        <EmptyState
          icon={LibraryBigIcon}
          title="Create a question bank first"
          description="Every question lives in one of your banks."
          action={
            <Button asChild>
              <Link href="/teacher/banks/new">Create a bank</Link>
            </Button>
          }
        />
      </>
    );
  }

  const bankId = banks.some((b) => b.id === requestedBank) ? requestedBank! : banks[0]!.id;
  return (
    <>
      <PageHeader
        title="New question"
        description="Questions are auto-graded on the server; answer keys never reach students."
      />
      <QuestionForm mode="create" initial={emptyDraft(bankId)} banks={banks} subjects={subjects} />
    </>
  );
}
