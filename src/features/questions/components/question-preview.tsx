import { CheckCircle2Icon, CircleIcon, SquareCheckIcon, SquareIcon } from "lucide-react";
import { QuestionImage } from "@/components/question-image";
import { Badge } from "@/components/ui/badge";
import {
  DIFFICULTY_LABEL,
  QUESTION_TYPE_LABEL,
  SCORING_MODE_LABEL,
} from "@/lib/questions/constants";
import { decimalString } from "@/lib/questions/persist";
import type { QuestionDetail } from "../queries";

/** Teacher-facing preview: the question as students see it, plus the answer key. */
export function QuestionPreview({ question }: { question: QuestionDetail }) {
  const isMulti = question.type === "MULTIPLE_CHOICE";
  return (
    <article className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{QUESTION_TYPE_LABEL[question.type]}</Badge>
        <Badge variant="secondary">{DIFFICULTY_LABEL[question.difficulty]}</Badge>
        <Badge variant="outline">
          {question.marks} {question.marks === "1" ? "mark" : "marks"}
        </Badge>
        {isMulti ? (
          <Badge variant="outline">{SCORING_MODE_LABEL[question.scoringMode]}</Badge>
        ) : null}
        {question.archived ? <Badge variant="destructive">Archived</Badge> : null}
      </div>

      <p className="text-lg leading-relaxed whitespace-pre-wrap">{question.stem}</p>
      {question.imageView ? <QuestionImage image={question.imageView} /> : null}

      {question.options.length > 0 ? (
        <ul className="flex flex-col gap-2" aria-label="Options and answer key">
          {question.options.map((o, i) => {
            const Icon = isMulti
              ? o.isCorrect
                ? SquareCheckIcon
                : SquareIcon
              : o.isCorrect
                ? CheckCircle2Icon
                : CircleIcon;
            return (
              <li
                key={o.id}
                className={
                  o.isCorrect
                    ? "flex items-start gap-3 rounded-lg border border-emerald-600/40 bg-emerald-600/5 p-3"
                    : "flex items-start gap-3 rounded-lg border p-3"
                }
              >
                <Icon
                  className={
                    o.isCorrect
                      ? "mt-0.5 size-5 shrink-0 text-emerald-700 dark:text-emerald-400"
                      : "mt-0.5 size-5 shrink-0 text-muted-foreground"
                  }
                  aria-hidden
                />
                <span className="flex-1 whitespace-pre-wrap">
                  <span className="mr-2 font-medium text-muted-foreground">{"ABCDEFGH"[i]}.</span>
                  {o.text}
                </span>
                {o.isCorrect ? (
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    Correct
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      {question.type === "SHORT_ANSWER" ? (
        <div className="rounded-lg border p-3">
          <p className="mb-2 text-sm font-medium">
            Accepted answers{" "}
            <span className="font-normal text-muted-foreground">
              ({question.caseSensitive ? "case-sensitive" : "case-insensitive"})
            </span>
          </p>
          <ul className="flex flex-wrap gap-2">
            {question.acceptedAnswers.map((a) => (
              <li key={a}>
                <Badge variant="secondary" className="font-mono">
                  {a}
                </Badge>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {question.type === "NUMERIC" ? (
        <p className="rounded-lg border p-3 text-sm">
          Correct answer{" "}
          <span className="font-mono font-medium">{decimalString(question.numericAnswer)}</span>,
          accepted within ±{" "}
          <span className="font-mono font-medium">{decimalString(question.tolerance)}</span>
        </p>
      ) : null}

      {question.type === "ESSAY" ? (
        <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          Graded manually by the teacher.
        </p>
      ) : null}

      {question.explanation ? (
        <div className="rounded-lg bg-muted/60 p-3">
          <p className="mb-1 text-sm font-medium">
            {question.type === "ESSAY" ? "Model answer / grading notes" : "Explanation"}
          </p>
          <p className="text-sm whitespace-pre-wrap">{question.explanation}</p>
        </div>
      ) : null}
    </article>
  );
}
