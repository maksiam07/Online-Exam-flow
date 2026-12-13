import { BookOpenIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SubjectForm } from "@/features/admin/components/subject-forms";
import { listSubjects } from "@/features/admin/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Classes" };

export default async function AdminSubjectsPage() {
  await requireRole("ADMIN");
  const subjects = await listSubjects();

  return (
    <>
      <PageHeader
        title="Classes"
        description="A class is a subject such as CSE-301. Assign its teachers; they create exams for it."
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        {subjects.length === 0 ? (
          <EmptyState
            icon={BookOpenIcon}
            title="No classes yet"
            description="Create the first class with the form."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Class</TableHead>
                <TableHead className="text-right">Teachers</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Exams</TableHead>
                <TableHead className="hidden text-right md:table-cell">Banks</TableHead>
                <TableHead className="hidden text-right md:table-cell">Classes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {subjects.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="whitespace-normal">
                    <Link
                      href={`/admin/subjects/${s.id}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {s.code} — {s.name}
                    </Link>
                    {s.archived ? (
                      <Badge variant="outline" className="ml-2">
                        Archived
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{s._count.teachers}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">
                    {s._count.exams}
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums md:table-cell">
                    {s._count.questionBanks}
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums md:table-cell">
                    {s._count.groups}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <Card className="self-start">
          <CardHeader>
            <CardTitle>
              <h2>New class</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <SubjectForm />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
