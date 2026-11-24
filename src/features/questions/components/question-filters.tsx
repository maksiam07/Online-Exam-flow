import { SearchIcon } from "lucide-react";
import Link from "next/link";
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
import type { QuestionFilters as Filters } from "@/lib/questions/filters";

type Options = {
  banks: { id: string; name: string; subject: { code: string } }[];
  topics: { id: string; name: string; subject: { code: string } }[];
};

/**
 * Plain GET form: filters live in the URL (shareable, back-button friendly) and work without
 * JavaScript. Changing a filter always returns to page 1.
 */
export function QuestionFilterBar({ filters, options }: { filters: Filters; options: Options }) {
  return (
    <form
      method="get"
      role="search"
      aria-label="Filter questions"
      className="mb-4 rounded-xl border bg-card p-4"
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-4 xl:col-span-2">
          <Label htmlFor="filter-q">Search</Label>
          <div className="relative">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="filter-q"
              name="q"
              type="search"
              defaultValue={filters.q ?? ""}
              placeholder="Question text…"
              className="pl-8"
            />
          </div>
        </div>
        <FilterSelect id="filter-bank" name="bank" label="Bank" value={filters.bank}>
          <NativeSelectOption value="">All banks</NativeSelectOption>
          {options.banks.map((b) => (
            <NativeSelectOption key={b.id} value={b.id}>
              {b.subject.code} · {b.name}
            </NativeSelectOption>
          ))}
        </FilterSelect>
        <FilterSelect id="filter-topic" name="topic" label="Topic" value={filters.topic}>
          <NativeSelectOption value="">All topics</NativeSelectOption>
          {options.topics.map((t) => (
            <NativeSelectOption key={t.id} value={t.id}>
              {t.subject.code} · {t.name}
            </NativeSelectOption>
          ))}
        </FilterSelect>
        <FilterSelect id="filter-type" name="type" label="Type" value={filters.type}>
          <NativeSelectOption value="">All types</NativeSelectOption>
          {QUESTION_TYPES.map((t) => (
            <NativeSelectOption key={t} value={t}>
              {QUESTION_TYPE_LABEL[t]}
            </NativeSelectOption>
          ))}
        </FilterSelect>
        <FilterSelect
          id="filter-difficulty"
          name="difficulty"
          label="Difficulty"
          value={filters.difficulty}
        >
          <NativeSelectOption value="">Any</NativeSelectOption>
          {DIFFICULTIES.map((d) => (
            <NativeSelectOption key={d} value={d}>
              {DIFFICULTY_LABEL[d]}
            </NativeSelectOption>
          ))}
        </FilterSelect>
        <FilterSelect id="filter-status" name="status" label="Status" value={filters.status}>
          <NativeSelectOption value="active">Active</NativeSelectOption>
          <NativeSelectOption value="archived">Archived</NativeSelectOption>
          <NativeSelectOption value="all">All</NativeSelectOption>
        </FilterSelect>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <FilterSelect id="filter-owner" name="owner" label="Owner" value={filters.owner} inline>
          <NativeSelectOption value="all">Mine and shared</NativeSelectOption>
          <NativeSelectOption value="mine">Only mine</NativeSelectOption>
          <NativeSelectOption value="shared">Only shared with me</NativeSelectOption>
        </FilterSelect>
        <div className="ml-auto flex gap-2">
          <Button asChild variant="ghost">
            <Link href="/teacher/questions">Reset</Link>
          </Button>
          <Button type="submit">Apply filters</Button>
        </div>
      </div>
    </form>
  );
}

function FilterSelect({
  id,
  name,
  label,
  value,
  inline = false,
  children,
}: {
  id: string;
  name: string;
  label: string;
  value: string | undefined;
  inline?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={inline ? "flex items-center gap-2" : "flex flex-col gap-1.5"}>
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect
        id={id}
        name={name}
        defaultValue={value ?? ""}
        className={inline ? "" : "w-full"}
      >
        {children}
      </NativeSelect>
    </div>
  );
}
