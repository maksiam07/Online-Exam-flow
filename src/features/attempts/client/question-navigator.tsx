"use client";

import { FlagIcon } from "lucide-react";
import { isAnswered } from "@/lib/exams/responses";
import { cn } from "@/lib/utils";
import type { LocalAnswer } from "./use-autosave";

export function QuestionNavigator({
  answerIds,
  answers,
  withPhotos,
  current,
  onSelect,
}: {
  answerIds: string[];
  answers: Record<string, LocalAnswer>;
  /** Written answers with photos of paper count as answered even with nothing typed. */
  withPhotos: ReadonlySet<string>;
  current: number;
  onSelect: (index: number) => void;
}) {
  const done = (id: string) => isAnswered(answers[id]?.response ?? null) || withPhotos.has(id);
  const answered = answerIds.filter(done).length;
  const flagged = answerIds.filter((id) => answers[id]?.flagged).length;
  return (
    <nav aria-label="Questions" className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground tabular-nums">{answered}</span> of{" "}
        {answerIds.length} answered
        {flagged > 0 ? ` · ${flagged} flagged` : ""}
      </p>
      <ol className="grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-5">
        {answerIds.map((id, index) => {
          const a = answers[id];
          const isDone = done(id);
          const isCurrent = index === current;
          const label = `Question ${index + 1}, ${isDone ? "answered" : "not answered"}${a?.flagged ? ", flagged for review" : ""}`;
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onSelect(index)}
                aria-label={label}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "relative flex h-10 w-full items-center justify-center rounded-md border text-sm font-medium tabular-nums transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  isDone
                    ? "border-primary/40 bg-primary/10 text-foreground"
                    : "bg-background text-muted-foreground hover:bg-muted",
                  isCurrent && "ring-2 ring-primary",
                )}
              >
                {index + 1}
                {a?.flagged ? (
                  <FlagIcon
                    className="absolute -top-1.5 -right-1.5 size-3.5 fill-amber-500 text-amber-600"
                    aria-hidden
                  />
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
      <ul
        className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
        aria-label="Legend"
      >
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm border border-primary/40 bg-primary/10" aria-hidden />{" "}
          Answered
        </li>
        <li className="flex items-center gap-1.5">
          <span className="size-3 rounded-sm border bg-background" aria-hidden /> Not answered
        </li>
        <li className="flex items-center gap-1.5">
          <FlagIcon className="size-3 fill-amber-500 text-amber-600" aria-hidden /> Flagged
        </li>
      </ul>
    </nav>
  );
}
