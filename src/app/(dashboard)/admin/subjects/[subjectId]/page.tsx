import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  SubjectArchiveButton,
  SubjectForm,
  SubjectTeachersForm,
} from "@/features/admin/components/subject-forms";
import { getSubjectDetail } from "@/features/admin/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Class" };

function count(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

export default async function AdminSubjectPage({
  params,
}: PageProps<"/admin/subjects/[subjectId]">) {
  await requireRole("ADMIN");
  const { subjectId } = await params;
  const data = await getSubjectDetail(subjectId);
  if (!data) notFound();
  const { subject, teachers } = data;

  return (
    <>
      <PageHeader
        title={`${subject.code} — ${subject.name}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/subjects"
              className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
            >
              <ArrowLeftIcon className="size-3.5" aria-hidden /> Classes
            </Link>
            {subject.archived ? <Badge variant="outline">Archived</Badge> : null}
            <span>
              {count(subject._count.exams, "exam")} ·{" "}
              {count(subject._count.questionBanks, "question bank")} ·{" "}
              {count(subject._count.groups, "batch", "batches")}
            </span>
          </span>
        }
        actions={<SubjectArchiveButton subjectId={subject.id} archived={subject.archived} />}
      />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Teachers</h2>
            </CardTitle>
            <CardDescription>
              Assigned teachers can create exams for this class and reuse its shared banks.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <SubjectTeachersForm
              subjectId={subject.id}
              teachers={teachers}
              initial={subject.teacherIds}
            />
          </CardContent>
        </Card>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Details</h2>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <SubjectForm
                subjectId={subject.id}
                initial={{
                  code: subject.code,
                  name: subject.name,
                  description: subject.description ?? "",
                }}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>Topics ({subject.topics.length})</h2>
              </CardTitle>
              <CardDescription>Teachers add topics while writing questions.</CardDescription>
            </CardHeader>
            <CardContent>
              {subject.topics.length === 0 ? (
                <p className="text-sm text-muted-foreground">No topics yet.</p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {subject.topics.map((t) => (
                    <li key={t.id}>
                      <Badge variant="secondary">
                        {t.name}{" "}
                        <span className="text-muted-foreground">· {t._count.questions}</span>
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
