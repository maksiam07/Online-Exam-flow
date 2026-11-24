import { PlusIcon, UsersRoundIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { listAllGroups } from "@/features/groups/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Classes" };

export default async function AdminGroupsPage() {
  await requireRole("ADMIN");
  const groups = await listAllGroups();

  return (
    <>
      <PageHeader
        title="Classes"
        description="Every class on the platform. Teachers manage their own; you can manage all."
        actions={
          <Button asChild>
            <Link href="/admin/groups/new">
              <PlusIcon aria-hidden /> New class
            </Link>
          </Button>
        }
      />
      {groups.length === 0 ? (
        <EmptyState
          icon={UsersRoundIcon}
          title="No classes yet"
          description="Create a class, add students, and teachers of its subject can assign exams to it."
        />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Class</TableHead>
              <TableHead className="hidden sm:table-cell">Subject</TableHead>
              <TableHead className="hidden md:table-cell">Created by</TableHead>
              <TableHead className="text-right">Students</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Exams</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((g) => (
              <TableRow key={g.id}>
                <TableCell className="whitespace-normal">
                  <Link
                    href={`/admin/groups/${g.id}`}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {g.name}
                  </Link>
                  <span className="block text-xs text-muted-foreground">{g.code}</span>
                </TableCell>
                <TableCell className="hidden text-muted-foreground sm:table-cell">
                  {g.subject ? g.subject.code : "—"}
                </TableCell>
                <TableCell className="hidden text-muted-foreground md:table-cell">
                  {g.createdBy.name}
                </TableCell>
                <TableCell className="text-right tabular-nums">{g._count.members}</TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">
                  {g._count.assignments}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </>
  );
}
