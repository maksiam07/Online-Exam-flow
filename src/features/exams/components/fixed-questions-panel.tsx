"use client";

import {
  ArrowDownIcon,
  ArrowUpIcon,
  ExternalLinkIcon,
  ImageIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { QUESTION_TYPE_LABEL } from "@/lib/questions/constants";
import type { ActionResult } from "@/lib/server/action-result";
import {
  moveExamQuestionAction,
  removeExamQuestionAction,
  updateExamQuestionMarksAction,
} from "../actions";
import type { ExamBuilderData } from "../queries";

type Row = ExamBuilderData["fixed"][number];

export function FixedQuestionsPanel({
  examId,
  rows,
  editable,
}: {
  examId: string;
  rows: Row[];
  editable: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const run = (action: () => Promise<ActionResult<unknown>>, quiet = false) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) toast.error(result.error);
      else if (!quiet && result.message) toast.success(result.message);
      router.refresh();
    });

  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
        No questions yet. Click “Add question” to write the first one.
      </p>
    );
  }

  return (
    <ol className="flex flex-col divide-y rounded-lg border" aria-busy={pending}>
      {rows.map((row, index) => (
        <li key={row.id} className="flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap">
          <span className="w-6 text-sm font-medium text-muted-foreground tabular-nums">
            {index + 1}.
          </span>
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-sm">{row.question.stem}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              <Badge variant="secondary">{QUESTION_TYPE_LABEL[row.question.type]}</Badge>
              {row.question.hasImage ? (
                <Badge variant="outline">
                  <ImageIcon aria-hidden /> Picture
                </Badge>
              ) : null}
              {row.question.archived ? <Badge variant="destructive">Archived in bank</Badge> : null}
              {editable && row.question.canEdit ? (
                <Link
                  href={`/teacher/exams/${examId}/questions/${row.question.id}/edit`}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline"
                >
                  <PencilIcon className="size-3" aria-hidden /> Edit
                  <span className="sr-only"> question {index + 1}</span>
                </Link>
              ) : (
                <Link
                  href={`/teacher/questions/${row.question.id}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline"
                >
                  View <ExternalLinkIcon className="size-3" aria-hidden />
                  <span className="sr-only">(opens in a new tab)</span>
                </Link>
              )}
            </div>
          </div>
          <MarksInput
            key={row.marks}
            row={row}
            editable={editable}
            onSave={(marks) => run(() => updateExamQuestionMarksAction(row.id, marks), true)}
          />
          {editable ? (
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="icon"
                disabled={pending || index === 0}
                onClick={() => run(() => moveExamQuestionAction(row.id, "up"), true)}
                aria-label={`Move question ${index + 1} up`}
              >
                <ArrowUpIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                disabled={pending || index === rows.length - 1}
                onClick={() => run(() => moveExamQuestionAction(row.id, "down"), true)}
                aria-label={`Move question ${index + 1} down`}
              >
                <ArrowDownIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                disabled={pending}
                onClick={() => run(() => removeExamQuestionAction(row.id))}
                aria-label={`Remove question ${index + 1} from the exam`}
              >
                <Trash2Icon />
              </Button>
            </div>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

function MarksInput({
  row,
  editable,
  onSave,
}: {
  row: Row;
  editable: boolean;
  onSave: (marks: string) => void;
}) {
  const [value, setValue] = useState(row.marks);
  const id = `marks-${row.id}`;
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-xs text-muted-foreground">
        Marks
      </label>
      <Input
        id={id}
        className="h-8 w-20 text-right tabular-nums"
        inputMode="decimal"
        value={value}
        disabled={!editable}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => {
          if (value.trim() !== row.marks) onSave(value.trim());
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
      />
    </div>
  );
}
