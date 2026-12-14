import { ArrowLeftIcon, DownloadIcon, EyeOffIcon, HourglassIcon, InfoIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ReviewQuestion } from "@/features/results/components/review-question";
import { ScoreSummary } from "@/features/results/components/score-summary";
import { getStudentResult } from "@/features/results/queries";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Result" };

function Notice({ icon: Icon, children }: { icon: typeof InfoIcon; children: ReactNode }) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 text-sm">
        <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        <div className="flex flex-col gap-1">{children}</div>
      </CardContent>
    </Card>
  );
}

export default async function StudentResultPage({
  params,
}: PageProps<"/student/results/[attemptId]">) {
  const user = await requireRole("STUDENT");
  const { attemptId } = await params;
  const data = await getStudentResult(user.id, attemptId, new Date());
  if (!data) notFound();
  if (data.attempt.status === "IN_PROGRESS") redirect(`/attempt/${attemptId}`);
  const { attempt, exam, released, availableAt, access, result, items } = data;

  return (
    <>
      <PageHeader
        title={exam.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Link
              href="/student/results"
              className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
            >
              <ArrowLeftIcon className="size-3.5" aria-hidden /> My results
            </Link>
            <Badge variant="outline">{exam.subject.code}</Badge>
            <span>
              Attempt {attempt.attemptNo}
              {attempt.submittedAt ? (
                <>
                  {" · "}
                  {attempt.status === "EXPIRED" ? "time ran out " : "submitted "}
                  <LocalTime
                    iso={attempt.submittedAt.toISOString()}
                    dateStyle="medium"
                    timeStyle="short"
                  />
                </>
              ) : null}
            </span>
          </span>
        }
        actions={
          result ? (
            <Button asChild variant="outline">
              <a href={`/api/results/${attempt.id}/pdf`}>
                <DownloadIcon aria-hidden /> Download PDF
              </a>
            </Button>
          ) : null
        }
      />

      <div className="flex flex-col gap-6">
        {!released ? (
          <Notice icon={HourglassIcon}>
            <p className="font-medium">Your answers are saved. The result is not released yet.</p>
            <p className="text-muted-foreground">
              {availableAt ? (
                <>
                  You can see it from{" "}
                  <LocalTime iso={availableAt.toISOString()} dateStyle="full" timeStyle="short" />,
                  when the exam closes.
                </>
              ) : (
                "Your teacher releases the results. Check back later."
              )}
            </p>
          </Notice>
        ) : result ? (
          <ScoreSummary result={result} passMarks={exam.passMarks} counts={data.counts} />
        ) : (
          <Notice icon={HourglassIcon}>
            <p className="font-medium">Your result is being calculated.</p>
            <p className="text-muted-foreground">Refresh this page in a moment.</p>
          </Notice>
        )}

        {released && !access.responses ? (
          <Notice icon={EyeOffIcon}>
            <p>Your teacher has chosen not to show individual questions for this exam.</p>
          </Notice>
        ) : null}

        {access.responses && !access.answerKey && exam.reviewMode === "FULL" ? (
          <Notice icon={InfoIcon}>
            <p>
              Correct answers and explanations appear after the exam closes on{" "}
              <LocalTime iso={exam.endsAt.toISOString()} dateStyle="full" timeStyle="short" />, so
              they cannot reach classmates who are still taking it.
            </p>
          </Notice>
        ) : null}

        {items.length > 0 ? (
          <section aria-labelledby="questions-heading" className="flex flex-col gap-4">
            <h2 id="questions-heading" className="text-lg font-medium">
              Your answers
            </h2>
            <ol className="flex flex-col gap-4">
              {items.map((item) => (
                <li key={item.answerId}>
                  <ReviewQuestion item={item} perspective="student" />
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>
    </>
  );
}
