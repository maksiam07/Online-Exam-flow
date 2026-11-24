import { FileUpIcon, LibraryBigIcon, LockIcon, PlusIcon, UsersRoundIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { listBanks } from "@/features/questions/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Question banks" };

export default async function BanksPage() {
  const user = await requireRole("TEACHER");
  const banks = await listBanks(user);
  const mine = banks.filter((b) => b.isMine);
  const shared = banks.filter((b) => !b.isMine);

  return (
    <>
      <PageHeader
        title="Question banks"
        description="Group questions by subject. Shared banks can be reused by colleagues teaching the same subject."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/teacher/questions/import">
                <FileUpIcon aria-hidden /> Import
              </Link>
            </Button>
            <Button asChild>
              <Link href="/teacher/banks/new">
                <PlusIcon aria-hidden /> New bank
              </Link>
            </Button>
          </>
        }
      />

      <section aria-labelledby="mine-heading" className="mb-10">
        <h2 id="mine-heading" className="mb-3 text-lg font-medium">
          Your banks
        </h2>
        {mine.length === 0 ? (
          <EmptyState
            icon={LibraryBigIcon}
            title="You have no question banks yet"
            description="Create a bank for one of your subjects, then add or import questions into it."
            action={
              <Button asChild>
                <Link href="/teacher/banks/new">Create your first bank</Link>
              </Button>
            }
          />
        ) : (
          <BankGrid banks={mine} />
        )}
      </section>

      {shared.length > 0 ? (
        <section aria-labelledby="shared-heading">
          <h2 id="shared-heading" className="mb-3 text-lg font-medium">
            Shared with you
          </h2>
          <BankGrid banks={shared} />
        </section>
      ) : null}
    </>
  );
}

function BankGrid({ banks }: { banks: Awaited<ReturnType<typeof listBanks>> }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {banks.map((bank) => (
        <li key={bank.id}>
          <Card className="h-full">
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">{bank.subject.code}</Badge>
                {bank.visibility === "SHARED" ? (
                  <Badge variant="secondary">
                    <UsersRoundIcon aria-hidden /> Shared
                  </Badge>
                ) : (
                  <Badge variant="secondary">
                    <LockIcon aria-hidden /> Private
                  </Badge>
                )}
              </div>
              <CardTitle className="mt-2">
                <h3>{bank.name}</h3>
              </CardTitle>
              <CardDescription>
                {bank.description ?? bank.subject.name}
                {!bank.isMine ? <span className="block">By {bank.owner.name}</span> : null}
              </CardDescription>
            </CardHeader>
            <CardContent className="mt-auto">
              <p className="text-sm">
                <span className="text-2xl font-semibold tabular-nums">{bank._count.questions}</span>{" "}
                <span className="text-muted-foreground">active questions</span>
              </p>
            </CardContent>
            <CardFooter className="gap-2">
              <Button asChild size="sm" variant="outline">
                <Link href={`/teacher/questions?bank=${bank.id}`}>View questions</Link>
              </Button>
              {bank.isMine ? (
                <>
                  <Button asChild size="sm" variant="ghost">
                    <Link href={`/teacher/questions/new?bank=${bank.id}`}>Add question</Link>
                  </Button>
                  <Button asChild size="sm" variant="ghost" className="ml-auto">
                    <Link href={`/teacher/banks/${bank.id}`} aria-label={`Edit bank ${bank.name}`}>
                      Edit
                    </Link>
                  </Button>
                </>
              ) : null}
            </CardFooter>
          </Card>
        </li>
      ))}
    </ul>
  );
}
