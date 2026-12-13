import { PlusIcon, UsersRoundIcon } from "lucide-react";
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
import { listTeacherGroups } from "@/features/groups/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Batches" };

export default async function GroupsPage() {
  const user = await requireRole("TEACHER");
  const groups = await listTeacherGroups(user);

  return (
    <>
      <PageHeader
        title="Batches"
        description="Groups of students you invite to exams. Batches of the classes you teach are listed too."
        actions={
          <Button asChild>
            <Link href="/teacher/groups/new">
              <PlusIcon aria-hidden /> New class
            </Link>
          </Button>
        }
      />
      {groups.length === 0 ? (
        <EmptyState
          icon={UsersRoundIcon}
          title="No batches yet"
          description="Create a batch and add students by email, then invite the whole batch to an exam at once."
          action={
            <Button asChild>
              <Link href="/teacher/groups/new">Create a batch</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => (
            <li key={g.id}>
              <Card className="h-full">
                <CardHeader>
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline">{g.code}</Badge>
                    {g.subject ? <Badge variant="secondary">{g.subject.code}</Badge> : null}
                  </div>
                  <CardTitle className="mt-2">
                    <h2>{g.name}</h2>
                  </CardTitle>
                  <CardDescription>
                    {g.description ?? (g.subject ? g.subject.name : "No subject")}
                    {!g.isMine ? (
                      <span className="block">Managed by {g.createdBy.name}</span>
                    ) : null}
                  </CardDescription>
                </CardHeader>
                <CardContent className="mt-auto text-sm">
                  <span className="text-2xl font-semibold tabular-nums">{g._count.members}</span>{" "}
                  <span className="text-muted-foreground">
                    students · {g._count.assignments} exam assignment
                    {g._count.assignments === 1 ? "" : "s"}
                  </span>
                </CardContent>
                {g.isMine ? (
                  <CardFooter>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/teacher/groups/${g.id}`}>Manage</Link>
                    </Button>
                  </CardFooter>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
