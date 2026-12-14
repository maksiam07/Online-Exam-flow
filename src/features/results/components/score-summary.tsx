import { Card, CardContent } from "@/components/ui/card";
import type { ResultView } from "../queries";
import { PassBadge } from "./result-badges";

/** The headline of a result: score, percentage, pass/fail and the outcome counts. */
export function ScoreSummary({
  result,
  passMarks,
  answeredBreakdown = true,
}: {
  result: ResultView;
  passMarks: string;
  answeredBreakdown?: boolean;
}) {
  const provisional = result.status === "PROVISIONAL";
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{provisional ? "Score so far" : "Score"}</p>
          {provisional && Number(result.score) === 0 ? (
            <p className="mt-1 text-2xl font-semibold">Not marked yet</p>
          ) : (
            <p className="mt-1 text-4xl font-semibold tabular-nums">
              {result.score}
              <span className="text-xl font-normal text-muted-foreground">
                {" "}
                / {result.maxScore}
              </span>
            </p>
          )}
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
            {provisional ? "Pass mark" : `${result.percentage}% · pass mark`} {passMarks}
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          <PassBadge passed={result.passed} provisional={provisional} />
          {answeredBreakdown ? (
            <p className="text-sm text-muted-foreground">
              {result.correctCount} correct · {result.incorrectCount} incorrect ·{" "}
              {result.unansweredCount} not answered
            </p>
          ) : null}
          {provisional ? (
            <p className="max-w-xs text-xs text-muted-foreground sm:text-right">
              Some answers are still being graded by the teacher; the score may go up.
            </p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
