import { CheckIcon, CircleIcon, MessageSquareTextIcon, SquareIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { AnswerPhotos } from "@/components/answer-photos";
import { QuestionImage } from "@/components/question-image";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { QUESTION_TYPE_LABEL } from "@/lib/questions/constants";
import type { ReviewItem } from "@/lib/results/review";
import { cn } from "@/lib/utils";
import { OutcomeBadge, marksText } from "./result-badges";

const LETTERS = "ABCDEFGHIJKLMNOPQRST";

function OptionRow({
  option,
  index,
  multiple,
  showKey,
  perspective,
}: {
  option: ReviewItem["options"][number];
  index: number;
  multiple: boolean;
  showKey: boolean;
  perspective: "student" | "teacher";
}) {
  const Marker = multiple ? SquareIcon : CircleIcon;
  const correct = option.correct === true;
  const wrongPick = showKey && option.selected && !correct;
  return (
    <li
      className={cn(
        "flex items-start gap-3 rounded-lg border px-3 py-2.5 text-sm",
        option.selected && !showKey && "border-primary/50 bg-primary/5",
        showKey && correct && "border-emerald-600/40 bg-emerald-600/5",
        wrongPick && "border-red-600/40 bg-red-600/5",
      )}
    >
      <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center" aria-hidden>
        {option.selected ? (
          <Marker className="size-4 fill-current text-primary" />
        ) : (
          <Marker className="size-4 text-muted-foreground" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="mr-1.5 text-muted-foreground">{LETTERS[index]}.</span>
        {option.text}
      </span>
      <span className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 text-xs">
        {option.selected ? (
          <span className="font-medium text-primary">
            {perspective === "student" ? "Your answer" : "Chosen"}
          </span>
        ) : null}
        {showKey && correct ? (
          <span className="inline-flex items-center gap-0.5 font-medium text-emerald-700 dark:text-emerald-400">
            <CheckIcon className="size-3.5" aria-hidden /> Correct
          </span>
        ) : null}
        {wrongPick ? (
          <span className="inline-flex items-center gap-0.5 font-medium text-red-700 dark:text-red-400">
            <XIcon className="size-3.5" aria-hidden /> Wrong
          </span>
        ) : null}
      </span>
    </li>
  );
}

/**
 * One reviewed question. Renders only what the ReviewItem contains: whether the answer key is
 * shown was decided on the server (`reviewAccess`), never here.
 */
export function ReviewQuestion({
  item,
  perspective,
  meta,
  footer,
}: {
  item: ReviewItem;
  perspective: "student" | "teacher";
  /** Extra details in the header (teacher: time spent, flagged). */
  meta?: ReactNode;
  /** Controls under the question (teacher: grading form). */
  footer?: ReactNode;
}) {
  const showKey = item.key !== undefined;
  const isChoice = item.options.length > 0;
  const headingId = `q-${item.answerId}`;

  return (
    <Card size="sm">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 id={headingId} className="font-medium">
            Question {item.position + 1}
          </h3>
          <span className="text-xs text-muted-foreground">{QUESTION_TYPE_LABEL[item.type]}</span>
          {meta}
        </div>
        <div className="flex items-center gap-2">
          <OutcomeBadge outcome={item.outcome} />
          <span className="text-sm font-medium tabular-nums">
            {marksText(item.awarded, item.marks)}
            <span className="sr-only">{item.marks === "1" ? " mark" : " marks"}</span>
          </span>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="whitespace-pre-wrap">{item.stem}</p>
        {item.image ? <QuestionImage image={item.image} /> : null}

        {isChoice ? (
          <ul className="flex flex-col gap-2">
            {item.options.map((option, index) => (
              <OptionRow
                key={index}
                option={option}
                index={index}
                multiple={item.type === "MULTIPLE_CHOICE"}
                showKey={showKey}
                perspective={perspective}
              />
            ))}
          </ul>
        ) : (
          <div className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
            <p className="mb-1 text-xs font-medium text-muted-foreground">
              {perspective === "student" ? "Your answer" : "Answer"}
            </p>
            {item.responseText ? (
              <p className="break-words whitespace-pre-wrap">{item.responseText}</p>
            ) : item.photos.length === 0 ? (
              <p className="text-muted-foreground italic">Not answered</p>
            ) : null}
            <AnswerPhotos
              photos={item.photos}
              owner={perspective === "student" ? "your" : "the student's"}
            />
          </div>
        )}

        {item.key && !isChoice && item.type !== "ESSAY" ? (
          <div className="rounded-lg border border-emerald-600/30 bg-emerald-600/5 px-3 py-2 text-sm">
            <p className="mb-1 text-xs font-medium text-emerald-800 dark:text-emerald-300">
              Correct answer
            </p>
            {item.type === "NUMERIC" ? (
              <p>
                {item.key.numericAnswer}
                {item.key.tolerance && item.key.tolerance !== "0"
                  ? ` (± ${item.key.tolerance})`
                  : null}
              </p>
            ) : (
              <p>{item.key.acceptedAnswers.join(" · ")}</p>
            )}
          </div>
        ) : null}

        {item.key?.explanation ? (
          <div className="rounded-lg bg-muted/60 px-3 py-2 text-sm">
            <p className="mb-1 text-xs font-medium text-muted-foreground">
              {item.type !== "ESSAY"
                ? "Explanation"
                : perspective === "teacher"
                  ? "Marking guidance"
                  : "What a good answer covers"}
            </p>
            <p className="whitespace-pre-wrap">{item.key.explanation}</p>
          </div>
        ) : null}

        {item.feedback ? (
          <div className="flex gap-2 rounded-lg border border-sky-600/30 bg-sky-600/5 px-3 py-2 text-sm">
            <MessageSquareTextIcon
              className="mt-0.5 size-4 shrink-0 text-sky-700 dark:text-sky-400"
              aria-hidden
            />
            <div>
              <p className="mb-0.5 text-xs font-medium text-sky-800 dark:text-sky-300">
                Teacher&apos;s feedback
              </p>
              <p className="whitespace-pre-wrap">{item.feedback}</p>
            </div>
          </div>
        ) : null}

        {footer}
      </CardContent>
    </Card>
  );
}
