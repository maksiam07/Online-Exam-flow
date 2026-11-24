import { LibraryBigIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ImportWizard } from "@/features/questions/components/import-wizard";
import { getOwnBanks } from "@/features/questions/queries";
import { COLUMN_HELP } from "@/lib/questions/spreadsheet/columns";
import { requireRole } from "@/lib/rbac/guards";
import { firstParam } from "@/lib/search-params";

export const metadata: Metadata = { title: "Import questions" };

export default async function ImportQuestionsPage({
  searchParams,
}: PageProps<"/teacher/questions/import">) {
  const user = await requireRole("TEACHER");
  const requestedBank = firstParam(await searchParams, "bank");
  const banks = await getOwnBanks(user.id);

  return (
    <>
      <PageHeader
        title="Import questions"
        description="Add many questions at once from a spreadsheet. Every row is checked before anything is saved."
      />
      {banks.length === 0 ? (
        <EmptyState
          icon={LibraryBigIcon}
          title="Create a question bank first"
          description="Imported questions go into one of your banks."
          action={
            <Button asChild>
              <Link href="/teacher/banks/new">Create a bank</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <ImportWizard
            banks={banks}
            defaultBankId={banks.some((b) => b.id === requestedBank) ? requestedBank : undefined}
          />
          <Card className="self-start">
            <CardHeader>
              <CardTitle>
                <h2>Columns</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="flex flex-col gap-3 text-sm">
                {Object.entries(COLUMN_HELP).map(([column, help]) => (
                  <div key={column}>
                    <dt>
                      <code className="font-medium">{column}</code>
                    </dt>
                    <dd className="text-muted-foreground">{help}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
