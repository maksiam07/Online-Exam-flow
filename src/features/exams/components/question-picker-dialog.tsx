"use client";

import { Loader2Icon, PlusIcon, SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  QUESTION_TYPES,
  QUESTION_TYPE_LABEL,
  type Difficulty,
  type QuestionType,
} from "@/lib/questions/constants";
import { addExamQuestionsAction, searchExamCandidatesAction } from "../actions";
import type { CandidatePage } from "../queries";

type Filters = { q: string; bankId: string; topicId: string; type: string; difficulty: string };
const EMPTY: Filters = { q: "", bankId: "", topicId: "", type: "", difficulty: "" };

export function QuestionPickerDialog({
  examId,
  banks,
  topics,
}: {
  examId: string;
  banks: { id: string; name: string }[];
  topics: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [data, setData] = useState<CandidatePage | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, startLoading] = useTransition();
  const [adding, startAdding] = useTransition();

  const load = useCallback(
    (next: Filters, page = 1) =>
      startLoading(async () => {
        const result = await searchExamCandidatesAction(examId, {
          q: next.q || undefined,
          bankId: next.bankId || undefined,
          topicId: next.topicId || undefined,
          type: (next.type || undefined) as QuestionType | undefined,
          difficulty: (next.difficulty || undefined) as Difficulty | undefined,
          page,
        });
        if (result.ok) setData(result.data);
        else toast.error(result.error);
      }),
    [examId],
  );

  const update = (patch: Partial<Filters>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    load(next);
  };

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const add = () =>
    startAdding(async () => {
      const result = await addExamQuestionsAction(examId, selected);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message ?? "Added.");
      setSelected([]);
      setOpen(false);
      router.refresh();
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setSelected([]);
          load(filters);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <PlusIcon aria-hidden /> Add questions
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Add questions</DialogTitle>
          <DialogDescription>
            From your banks and banks shared with you for this subject.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Label htmlFor="picker-q" className="sr-only">
              Search
            </Label>
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="picker-q"
              type="search"
              placeholder="Search…"
              className="pl-8"
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  load(filters);
                }
              }}
            />
          </div>
          <PickerSelect
            label="Bank"
            value={filters.bankId}
            onChange={(v) => update({ bankId: v })}
            options={banks.map((b) => [b.id, b.name])}
          />
          <PickerSelect
            label="Topic"
            value={filters.topicId}
            onChange={(v) => update({ topicId: v })}
            options={topics.map((t) => [t.id, t.name])}
          />
          <PickerSelect
            label="Type"
            value={filters.type}
            onChange={(v) => update({ type: v })}
            options={QUESTION_TYPES.map((t) => [t, QUESTION_TYPE_LABEL[t]])}
          />
          <PickerSelect
            label="Difficulty"
            value={filters.difficulty}
            onChange={(v) => update({ difficulty: v })}
            options={DIFFICULTIES.map((d) => [d, DIFFICULTY_LABEL[d]])}
          />
        </div>

        <div className="min-h-48 flex-1 overflow-y-auto rounded-lg border" aria-busy={loading}>
          {!data || (loading && data.items.length === 0) ? (
            <div className="flex h-48 items-center justify-center text-muted-foreground">
              <Loader2Icon className="animate-spin" aria-label="Loading questions" />
            </div>
          ) : data.items.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No questions match these filters.
            </p>
          ) : (
            <ul className="divide-y">
              {data.items.map((q) => (
                <li key={q.id}>
                  <label
                    className={
                      q.inExam
                        ? "flex gap-3 p-3 opacity-60"
                        : "flex cursor-pointer gap-3 p-3 hover:bg-muted/50"
                    }
                  >
                    <input
                      type="checkbox"
                      className="mt-1 size-4 shrink-0 accent-primary"
                      disabled={q.inExam}
                      checked={q.inExam || selected.includes(q.id)}
                      onChange={() => toggle(q.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-sm">{q.stem}</span>
                      <span className="mt-1 flex flex-wrap gap-1">
                        <Badge variant="secondary">{QUESTION_TYPE_LABEL[q.type]}</Badge>
                        <Badge variant="outline">{DIFFICULTY_LABEL[q.difficulty]}</Badge>
                        <Badge variant="outline">
                          {q.marks} {q.marks === "1" ? "mark" : "marks"}
                        </Badge>
                        {q.topics.map((t) => (
                          <Badge key={t} variant="outline" className="text-muted-foreground">
                            {t}
                          </Badge>
                        ))}
                        {q.inExam ? <Badge>In exam</Badge> : null}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        {data && data.pageCount > 1 ? (
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              {data.total} questions · page {data.page} of {data.pageCount}
            </span>
            <span className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={data.page <= 1 || loading}
                onClick={() => load(filters, data.page - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={data.page >= data.pageCount || loading}
                onClick={() => load(filters, data.page + 1)}
              >
                Next
              </Button>
            </span>
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={add} disabled={selected.length === 0 || adding}>
            {adding ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
            Add {selected.length || ""} question{selected.length === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PickerSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<[string, string]>;
}) {
  return (
    <div>
      <Label className="sr-only" htmlFor={`picker-${label}`}>
        {label}
      </Label>
      <NativeSelect
        id={`picker-${label}`}
        className="w-full"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <NativeSelectOption value="">Any {label.toLowerCase()}</NativeSelectOption>
        {options.map(([v, text]) => (
          <NativeSelectOption key={v} value={v}>
            {text}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}
