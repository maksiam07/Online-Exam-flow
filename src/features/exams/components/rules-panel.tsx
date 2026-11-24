"use client";

import { AlertTriangleIcon, CheckCircle2Icon, PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  QUESTION_TYPES,
  QUESTION_TYPE_LABEL,
} from "@/lib/questions/constants";
import type { ActionResult } from "@/lib/server/action-result";
import { addExamRuleAction, removeExamRuleAction, updateExamRuleAction } from "../actions";
import type { ExamBuilderData } from "../queries";

type Rule = ExamBuilderData["rules"][number];

function describe(rule: Rule): string {
  const parts = [
    rule.difficulty ? DIFFICULTY_LABEL[rule.difficulty].toLowerCase() : null,
    rule.type ? QUESTION_TYPE_LABEL[rule.type].toLowerCase() : null,
  ].filter(Boolean);
  const where = [
    rule.topic ? `topic “${rule.topic.name}”` : null,
    rule.bank ? `bank “${rule.bank.name}”` : null,
  ].filter(Boolean);
  return `${parts.length ? `${parts.join(" ")} ` : ""}questions${where.length ? ` from ${where.join(", ")}` : " from any topic"}`;
}

export function RulesPanel({
  examId,
  rules,
  banks,
  topics,
  editable,
}: {
  examId: string;
  rules: Rule[];
  banks: { id: string; name: string }[];
  topics: { id: string; name: string }[];
  editable: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState({
    count: "5",
    marksEach: "1",
    bankId: "",
    topicId: "",
    difficulty: "",
    type: "",
  });
  const [error, setError] = useState<string | null>(null);

  const run = (action: () => Promise<ActionResult<unknown>>, onOk?: () => void) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        const firstField = Object.values(result.fieldErrors ?? {})[0]?.[0];
        setError(firstField ?? result.error);
        toast.error(firstField ?? result.error);
      } else {
        setError(null);
        if (result.message) toast.success(result.message);
        onOk?.();
      }
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      {rules.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          No random rules. A rule draws a different set of questions for each student, e.g. “3 hard
          questions on Indexing”.
        </p>
      ) : (
        <ol className="flex flex-col divide-y rounded-lg border">
          {rules.map((rule, index) => {
            const short = rule.stat && rule.stat.poolSize < rule.stat.required;
            return (
              <li key={rule.id} className="flex flex-wrap items-center gap-3 p-3">
                <span className="w-6 text-sm font-medium text-muted-foreground tabular-nums">
                  {index + 1}.
                </span>
                <div className="min-w-0 flex-1 text-sm">
                  <p>
                    Draw <strong>{rule.count}</strong> {describe(rule)},{" "}
                    <strong>{rule.marksEach}</strong> mark
                    {rule.marksEach === "1" ? "" : "s"} each
                  </p>
                  {rule.stat ? (
                    <p
                      className={
                        short
                          ? "mt-1 flex items-center gap-1 text-xs text-destructive"
                          : "mt-1 flex items-center gap-1 text-xs text-muted-foreground"
                      }
                    >
                      {short ? (
                        <AlertTriangleIcon className="size-3.5" aria-hidden />
                      ) : (
                        <CheckCircle2Icon className="size-3.5" aria-hidden />
                      )}
                      Pool: {rule.stat.poolSize} question{rule.stat.poolSize === 1 ? "" : "s"}
                      {short ? ` — needs ${rule.stat.required}` : ""}
                      {rule.stat.matching > rule.stat.poolSize
                        ? ` (${rule.stat.matching - rule.stat.poolSize} claimed by other rules or fixed questions)`
                        : ""}
                    </p>
                  ) : null}
                </div>
                {editable ? (
                  <RuleEditor
                    key={`${rule.count}-${rule.marksEach}`}
                    rule={rule}
                    disabled={pending}
                    onSave={(v) => run(() => updateExamRuleAction(rule.id, v))}
                  />
                ) : null}
                {editable ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={pending}
                    onClick={() => run(() => removeExamRuleAction(rule.id))}
                    aria-label={`Remove random rule ${index + 1}`}
                  >
                    <Trash2Icon />
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}

      {editable ? (
        <form
          className="rounded-lg border bg-muted/30 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => addExamRuleAction(examId, draft),
              () => setDraft({ ...draft, count: "5" }),
            );
          }}
          aria-label="Add a random rule"
        >
          <p className="mb-2 text-sm font-medium">Add a random rule</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-6">
            <SmallField label="How many" id="rule-count">
              <Input
                id="rule-count"
                inputMode="numeric"
                value={draft.count}
                onChange={(e) => setDraft({ ...draft, count: e.target.value })}
              />
            </SmallField>
            <SmallField label="Marks each" id="rule-marks">
              <Input
                id="rule-marks"
                inputMode="decimal"
                value={draft.marksEach}
                onChange={(e) => setDraft({ ...draft, marksEach: e.target.value })}
              />
            </SmallField>
            <SmallField label="Topic" id="rule-topic">
              <NativeSelect
                id="rule-topic"
                className="w-full"
                value={draft.topicId}
                onChange={(e) => setDraft({ ...draft, topicId: e.target.value })}
              >
                <NativeSelectOption value="">Any topic</NativeSelectOption>
                {topics.map((t) => (
                  <NativeSelectOption key={t.id} value={t.id}>
                    {t.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </SmallField>
            <SmallField label="Difficulty" id="rule-difficulty">
              <NativeSelect
                id="rule-difficulty"
                className="w-full"
                value={draft.difficulty}
                onChange={(e) => setDraft({ ...draft, difficulty: e.target.value })}
              >
                <NativeSelectOption value="">Any difficulty</NativeSelectOption>
                {DIFFICULTIES.map((d) => (
                  <NativeSelectOption key={d} value={d}>
                    {DIFFICULTY_LABEL[d]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </SmallField>
            <SmallField label="Type" id="rule-type">
              <NativeSelect
                id="rule-type"
                className="w-full"
                value={draft.type}
                onChange={(e) => setDraft({ ...draft, type: e.target.value })}
              >
                <NativeSelectOption value="">Any type</NativeSelectOption>
                {QUESTION_TYPES.map((t) => (
                  <NativeSelectOption key={t} value={t}>
                    {QUESTION_TYPE_LABEL[t]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </SmallField>
            <SmallField label="Bank" id="rule-bank">
              <NativeSelect
                id="rule-bank"
                className="w-full"
                value={draft.bankId}
                onChange={(e) => setDraft({ ...draft, bankId: e.target.value })}
              >
                <NativeSelectOption value="">Any bank</NativeSelectOption>
                {banks.map((b) => (
                  <NativeSelectOption key={b.id} value={b.id}>
                    {b.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </SmallField>
          </div>
          {error ? (
            <p role="alert" className="mt-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" size="sm" className="mt-3" disabled={pending}>
            <PlusIcon aria-hidden /> Add rule
          </Button>
        </form>
      ) : null}
    </div>
  );
}

function SmallField({
  label,
  id,
  children,
}: {
  label: string;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

function RuleEditor({
  rule,
  disabled,
  onSave,
}: {
  rule: Rule;
  disabled: boolean;
  onSave: (v: { count: string; marksEach: string }) => void;
}) {
  const [count, setCount] = useState(String(rule.count));
  const [marks, setMarks] = useState(rule.marksEach);
  const changed = count !== String(rule.count) || marks !== rule.marksEach;
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={`count-${rule.id}`} className="sr-only">
        Number of questions
      </Label>
      <Input
        id={`count-${rule.id}`}
        className="h-8 w-14 text-right"
        inputMode="numeric"
        value={count}
        onChange={(e) => setCount(e.target.value)}
      />
      <span className="text-xs text-muted-foreground">×</span>
      <Label htmlFor={`marks-${rule.id}`} className="sr-only">
        Marks each
      </Label>
      <Input
        id={`marks-${rule.id}`}
        className="h-8 w-16 text-right"
        inputMode="decimal"
        value={marks}
        onChange={(e) => setMarks(e.target.value)}
      />
      {changed ? (
        <Button
          size="sm"
          variant="outline"
          disabled={disabled}
          onClick={() => onSave({ count, marksEach: marks })}
        >
          Save
        </Button>
      ) : null}
    </div>
  );
}
