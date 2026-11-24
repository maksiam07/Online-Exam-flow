import { DownloadIcon, FileQuestionIcon, FileUpIcon, PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { LocalTime } from "@/components/local-time";
import { PageHeader } from "@/components/page-header";
import { PaginationLinks } from "@/components/pagination-links";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { QuestionFilterBar } from "@/features/questions/components/question-filters";
import { QuestionRowActions } from "@/features/questions/components/question-row-actions";
import { getOwnBanks, getQuestionFilterOptions, listQuestions } from "@/features/questions/queries";
import { DIFFICULTY_LABEL, QUESTION_TYPE_LABEL } from "@/lib/questions/constants";
import { filtersToQuery, parseQuestionFilters } from "@/lib/questions/filters";
import { requireRole } from "@/lib/rbac/guards";

export const metadata: Metadata = { title: "Questions" };

export default async function QuestionsPage({ searchParams }: PageProps<"/teacher/questions">) {
  const user = await requireRole("TEACHER");
  const filters = parseQuestionFilters(await searchParams);
  const [list, options, ownBanks] = await Promise.all([
    listQuestions(user, filters),
    getQuestionFilterOptions(user),
    getOwnBanks(user.id),
  ]);
  const exportQuery = filtersToQuery(filters, { page: 1 });
  const newHref =
    filters.bank && ownBanks.some((b) => b.id === filters.bank)
      ? `/teacher/questions/new?bank=${filters.bank}`
      : "/teacher/questions/new";
  const isFiltered = exportQuery !== "";

  return (
    <>
      <PageHeader
        title="Questions"
        description="Your questions and those shared with you by colleagues teaching the same subjects."
        actions={
          <>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" disabled={list.total === 0}>
                  <DownloadIcon aria-hidden /> Export
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {/* Plain links: the browser downloads the file the route handler streams back. */}
                <DropdownMenuItem asChild>
                  <a
                    href={`/api/questions/export${exportQuery}${exportQuery ? "&" : "?"}format=csv`}
                    download
                  >
                    CSV {isFiltered ? "(current filters)" : ""}
                  </a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a
                    href={`/api/questions/export${exportQuery}${exportQuery ? "&" : "?"}format=xlsx`}
                    download
                  >
                    Excel (.xlsx) {isFiltered ? "(current filters)" : ""}
                  </a>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button asChild variant="outline">
              <Link href="/teacher/questions/import">
                <FileUpIcon aria-hidden /> Import
              </Link>
            </Button>
            <Button asChild disabled={ownBanks.length === 0}>
              <Link href={newHref}>
                <PlusIcon aria-hidden /> New question
              </Link>
            </Button>
          </>
        }
      />

      <QuestionFilterBar filters={filters} options={options} />

      {list.total === 0 ? (
        <EmptyState
          icon={FileQuestionIcon}
          title={isFiltered ? "No questions match these filters" : "No questions yet"}
          description={
            isFiltered
              ? "Try removing a filter, or search for different words."
              : ownBanks.length === 0
                ? "Create a question bank first, then add or import questions."
                : "Write your first question, or import many at once from a spreadsheet."
          }
          action={
            isFiltered ? (
              <Button asChild variant="outline">
                <Link href="/teacher/questions">Clear filters</Link>
              </Button>
            ) : ownBanks.length === 0 ? (
              <Button asChild>
                <Link href="/teacher/banks/new">Create a bank</Link>
              </Button>
            ) : (
              <Button asChild>
                <Link href={newHref}>New question</Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[45%]">Question</TableHead>
                  <TableHead className="hidden md:table-cell">Type</TableHead>
                  <TableHead className="hidden lg:table-cell">Difficulty</TableHead>
                  <TableHead className="text-right">Marks</TableHead>
                  <TableHead className="hidden lg:table-cell">Bank</TableHead>
                  <TableHead className="hidden xl:table-cell">Updated</TableHead>
                  <TableHead className="w-12">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.items.map((q) => (
                  <TableRow key={q.id} className={q.archived ? "opacity-60" : undefined}>
                    <TableCell className="max-w-0 whitespace-normal">
                      <Link
                        href={`/teacher/questions/${q.id}`}
                        className="line-clamp-2 font-medium underline-offset-4 hover:underline"
                      >
                        {q.stem}
                      </Link>
                      <div className="mt-1 flex flex-wrap gap-1">
                        <Badge variant="secondary" className="md:hidden">
                          {QUESTION_TYPE_LABEL[q.type]}
                        </Badge>
                        {q.archived ? <Badge variant="destructive">Archived</Badge> : null}
                        {q.topics.map((t) => (
                          <Badge key={t.id} variant="outline">
                            {t.name}
                          </Badge>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {QUESTION_TYPE_LABEL[q.type]}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      {DIFFICULTY_LABEL[q.difficulty]}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{q.marks}</TableCell>
                    <TableCell className="hidden max-w-48 truncate lg:table-cell">
                      {q.bank.name}
                      {!q.isMine ? (
                        <span className="block text-xs text-muted-foreground">
                          by {q.bank.owner.name}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground xl:table-cell">
                      <LocalTime iso={q.updatedAt.toISOString()} />
                    </TableCell>
                    <TableCell>
                      <QuestionRowActions
                        targetBanks={ownBanks}
                        question={{
                          id: q.id,
                          isMine: q.isMine,
                          archived: q.archived,
                          bankId: q.bank.id,
                          subjectId: q.bank.subjectId,
                          stem: q.stem,
                        }}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <PaginationLinks
            page={list.page}
            pageCount={list.pageCount}
            total={list.total}
            noun={list.total === 1 ? "question" : "questions"}
            hrefFor={(page) => `/teacher/questions${filtersToQuery(filters, { page })}`}
          />
        </>
      )}
    </>
  );
}
