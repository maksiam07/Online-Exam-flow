import { ArrowLeftIcon, PencilIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { QuestionPreview } from "@/features/questions/components/question-preview";
import { QuestionRowActions } from "@/features/questions/components/question-row-actions";
import { getOwnBanks, getQuestionDetail } from "@/features/questions/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Question" };

export default async function QuestionDetailPage({
  params,
}: PageProps<"/teacher/questions/[questionId]">) {
  const user = await requireRole("TEACHER");
  const { questionId } = await params;
  const [question, ownBanks] = await Promise.all([
    getQuestionDetail(user, questionId),
    getOwnBanks(user.id),
  ]);
  if (!question) notFound();

  return (
    <>
      <PageHeader
        title="Question"
        description={
          <Link
            href={`/teacher/questions?bank=${question.bank.id}`}
            className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
          >
            <ArrowLeftIcon className="size-3.5" aria-hidden /> {question.bank.subject.code} ·{" "}
            {question.bank.name}
          </Link>
        }
        actions={
          <>
            {question.canEdit ? (
              <Button asChild>
                <Link href={`/teacher/questions/${question.id}/edit`}>
                  <PencilIcon aria-hidden /> Edit
                </Link>
              </Button>
            ) : null}
            <QuestionRowActions
              showView={false}
              targetBanks={ownBanks}
              question={{
                id: question.id,
                isMine: question.canEdit,
                archived: question.archived,
                bankId: question.bank.id,
                subjectId: question.bank.subjectId,
                stem: question.stem,
              }}
            />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Card>
          <CardContent>
            <QuestionPreview question={question} />
          </CardContent>
        </Card>
        <Card className="self-start">
          <CardHeader>
            <CardTitle>
              <h2>Details</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Topics</dt>
                <dd className="mt-1 flex flex-wrap gap-1">
                  {question.topics.length === 0
                    ? "—"
                    : question.topics.map((t) => (
                        <Badge key={t.id} variant="outline">
                          {t.name}
                        </Badge>
                      ))}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Author</dt>
                <dd>{question.author.name}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Used in exams</dt>
                <dd>{question._count.examQuestions}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Last updated</dt>
                <dd>
                  <LocalTime
                    iso={question.updatedAt.toISOString()}
                    dateStyle="medium"
                    timeStyle="short"
                  />
                </dd>
              </div>
              {!question.canEdit ? (
                <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
                  Shared by a colleague — read-only. Use “Copy to my bank” to adapt it.
                </p>
              ) : null}
            </dl>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
