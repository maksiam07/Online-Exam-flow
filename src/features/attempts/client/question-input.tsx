"use client";

import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RESPONSE_LIMITS, type StoredResponse } from "@/lib/exams/responses";
import type { StudentQuestion } from "@/lib/exams/student-view";
import { cn } from "@/lib/utils";

const LETTERS = "ABCDEFGH";

/** The answer control for one question. Native inputs: keyboard and screen-reader friendly. */
export function QuestionInput({
  question,
  response,
  onChange,
}: {
  question: StudentQuestion;
  response: StoredResponse | null;
  onChange: (response: StoredResponse | null) => void;
}) {
  const id = `q-${question.answerId}`;

  if (
    question.type === "SINGLE_CHOICE" ||
    question.type === "TRUE_FALSE" ||
    question.type === "MULTIPLE_CHOICE"
  ) {
    const multiple = question.type === "MULTIPLE_CHOICE";
    const selected = response?.kind === "choice" ? response.optionIds : [];
    const toggle = (optionId: string) => {
      const next = multiple
        ? selected.includes(optionId)
          ? selected.filter((x) => x !== optionId)
          : [...selected, optionId]
        : [optionId];
      onChange(next.length ? { kind: "choice", optionIds: next } : null);
    };
    return (
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm text-muted-foreground">
          {multiple ? "Select all that apply." : "Select one answer."}
        </legend>
        {question.options.map((option, index) => {
          const checked = selected.includes(option.id);
          return (
            <label
              key={option.id}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                checked ? "border-primary bg-primary/5" : "hover:bg-muted/50",
              )}
            >
              <input
                type={multiple ? "checkbox" : "radio"}
                name={id}
                value={option.id}
                checked={checked}
                onChange={() => toggle(option.id)}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span className="flex-1 whitespace-pre-wrap">
                {question.type !== "TRUE_FALSE" ? (
                  <span className="mr-2 font-medium text-muted-foreground" aria-hidden>
                    {LETTERS[index]}.
                  </span>
                ) : null}
                {option.text}
              </span>
            </label>
          );
        })}
        {selected.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="self-start"
            onClick={() => onChange(null)}
          >
            <XIcon aria-hidden /> Clear answer
          </Button>
        ) : null}
      </fieldset>
    );
  }

  if (question.type === "NUMERIC") {
    const value = response?.kind === "number" ? response.value : "";
    return (
      <div className="flex max-w-xs flex-col gap-2">
        <Label htmlFor={id}>Your answer (a number)</Label>
        <Input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          maxLength={RESPONSE_LIMITS.number}
          value={value}
          onChange={(e) =>
            onChange(e.target.value.trim() ? { kind: "number", value: e.target.value } : null)
          }
        />
        <p className="text-xs text-muted-foreground">Use a dot for decimals, e.g. 3.14.</p>
      </div>
    );
  }

  const essay = question.type === "ESSAY";
  const text = response?.kind === "text" ? response.text : "";
  const max = essay ? RESPONSE_LIMITS.essayText : RESPONSE_LIMITS.shortText;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>Your answer</Label>
      {essay ? (
        <Textarea
          id={id}
          rows={12}
          maxLength={max}
          value={text}
          onChange={(e) =>
            onChange(e.target.value.trim() ? { kind: "text", text: e.target.value } : null)
          }
        />
      ) : (
        <Input
          id={id}
          autoComplete="off"
          maxLength={max}
          value={text}
          onChange={(e) =>
            onChange(e.target.value.trim() ? { kind: "text", text: e.target.value } : null)
          }
        />
      )}
      {essay ? (
        <p className="text-xs text-muted-foreground tabular-nums" aria-live="off">
          {text.trim() ? text.trim().split(/\s+/).length : 0} words · {text.length}/{max} characters
        </p>
      ) : null}
    </div>
  );
}
