import { CheckIcon, DownloadIcon, InfoIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/stat-card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DIFFICULTY_BAND_LABEL, DISCRIMINATION_BAND_LABEL } from "@/lib/analytics/labels";
import type { DiscriminationBand } from "@/lib/domain/analytics";
import { formatDuration } from "@/lib/domain/timing";
import { QUESTION_TYPE_LABEL } from "@/lib/questions/constants";
import type { ExamAnalytics } from "../queries";
import { LazyBarChart } from "./lazy-bar-chart";

const DISCRIMINATION_VARIANT: Record<DiscriminationBand, "secondary" | "outline" | "destructive"> =
  {
    VERY_GOOD: "secondary",
    GOOD: "secondary",
    FAIR: "outline",
    POOR: "destructive",
    NEGATIVE: "destructive",
  };

function signed(value: number): string {
  return value < 0 ? `−${Math.abs(value).toFixed(2)}` : value.toFixed(2);
}

function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
}

function Figure({
  title,
  description,
  children,
  table,
}: {
  title: string;
  description: string;
  children: ReactNode;
  table: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <figure>
          <div aria-hidden>{children}</div>
          <figcaption className="sr-only">{title}</figcaption>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
              Show as a table
            </summary>
            <div className="mt-2">{table}</div>
          </details>
        </figure>
      </CardContent>
    </Card>
  );
}

export function ExamAnalyticsView({ data }: { data: ExamAnalytics }) {
  const { stats, participation, items, distribution, topics } = data;
  const exportBase = `/api/exams/${data.exam.id}/analytics/export`;
  const timedItems = items.filter((i) => i.stats.meanTimeMs !== null);
  const choiceItems = items.filter((i) => i.options && i.stats.answered > 0);

  return (
    <div className="flex flex-col gap-6">
      <section aria-label="Summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Students finished"
          value={participation.finished}
          hint={`of ${participation.assigned} assigned · ${participation.attempts} attempt${participation.attempts === 1 ? "" : "s"}`}
        />
        <StatCard
          label="Mean score"
          value={stats ? `${stats.mean}%` : "—"}
          hint={stats ? `Median ${stats.median}% · SD ${stats.stdDev}` : "No results yet"}
        />
        <StatCard
          label="Pass rate"
          value={data.passRate === null ? "—" : `${data.passRate}%`}
          hint={`Pass mark ${data.exam.passMarks} of ${data.exam.totalMarks} (${data.exam.passPercent}%)`}
        />
        <StatCard
          label="Median time taken"
          value={data.medianDurationMs === null ? "—" : formatDuration(data.medianDurationMs)}
          hint={stats ? `Scores range ${stats.min}% – ${stats.max}%` : undefined}
        />
      </section>

      {data.provisional > 0 ? (
        <Alert>
          <InfoIcon aria-hidden />
          <AlertTitle>Some results are provisional</AlertTitle>
          <AlertDescription>
            {data.provisional} {data.provisional === 1 ? "student has" : "students have"} essays
            waiting for grading. Their totals may still go up, and those essays are left out of the
            question statistics until they are graded.
          </AlertDescription>
        </Alert>
      ) : null}
      {participation.finished > 0 && participation.finished < data.minStudents ? (
        <Alert>
          <InfoIcon aria-hidden />
          <AlertTitle>Small group</AlertTitle>
          <AlertDescription>
            With fewer than {data.minStudents} students the discrimination index is not computed,
            and the other figures can change a lot with each extra student.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Download question statistics:</span>
        <Button asChild size="sm" variant="outline">
          <a href={`${exportBase}?format=csv`}>
            <DownloadIcon aria-hidden /> CSV
          </a>
        </Button>
        <Button asChild size="sm" variant="outline">
          <a href={`${exportBase}?format=xlsx`}>
            <DownloadIcon aria-hidden /> Excel
          </a>
        </Button>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Figure
          title="Score distribution"
          description="Students per score band (best attempt, % of total marks)."
          table={
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Score band</TableHead>
                  <TableHead className="text-right">Students</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {distribution.map((b) => (
                  <TableRow key={b.label}>
                    <TableCell>{b.label}%</TableCell>
                    <TableCell className="text-right tabular-nums">{b.count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          }
        >
          <LazyBarChart
            valueLabel="Students"
            data={distribution.map((b) => ({
              label: String(b.from),
              value: b.count,
              detail: `${b.label}%`,
            }))}
          />
        </Figure>

        <Figure
          title="Average time per question"
          description="Mean time students spent on each question."
          table={
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Question</TableHead>
                  <TableHead className="text-right">Mean</TableHead>
                  <TableHead className="text-right">Median</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {timedItems.map((i) => (
                  <TableRow key={i.examQuestionId}>
                    <TableCell>{i.label}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatDuration(i.stats.meanTimeMs!)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatDuration(i.stats.medianTimeMs!)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          }
        >
          {timedItems.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted-foreground">No timing data yet.</p>
          ) : (
            <LazyBarChart
              valueLabel="Mean time"
              format="seconds"
              data={timedItems.map((i) => ({
                label: i.label,
                value: Math.round(i.stats.meanTimeMs! / 1000),
                detail: `${i.label} · ${QUESTION_TYPE_LABEL[i.type]}`,
              }))}
            />
          )}
        </Figure>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Question statistics</h2>
          </CardTitle>
          <CardDescription>
            Difficulty <em>p</em> is the average share of marks students earned (1 = everyone got
            full marks). Discrimination <em>D</em> compares the top and bottom 27% of students:
            above 0.3 the question separates strong from weak students well; near 0 or negative it
            deserves a look.{" "}
            {items.some((i) => i.source.kind === "RULE")
              ? "Questions labelled R come from random rules, so only some students received them."
              : null}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">#</TableHead>
                <TableHead>Question</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Students</TableHead>
                <TableHead>Difficulty</TableHead>
                <TableHead>Discrimination</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Skipped</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Mean time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={item.examQuestionId}>
                  <TableCell className="font-medium tabular-nums">{item.label}</TableCell>
                  <TableCell className="max-w-[28rem] whitespace-normal">
                    <span className="line-clamp-2">{item.stem}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {QUESTION_TYPE_LABEL[item.type]} · {item.marks}{" "}
                      {item.marks === "1" ? "mark" : "marks"}
                      {item.stats.pending > 0 ? ` · ${item.stats.pending} awaiting grading` : ""}
                    </span>
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">
                    {item.stats.received}
                  </TableCell>
                  <TableCell>
                    {item.stats.difficulty === null ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        <span className="tabular-nums">{item.stats.difficulty.toFixed(2)}</span>
                        <Badge variant="outline">
                          {DIFFICULTY_BAND_LABEL[item.stats.difficultyBand!]}
                        </Badge>
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {item.stats.discrimination === null ? (
                      <span className="text-xs text-muted-foreground">
                        {item.stats.graded === 0 ? "—" : `Needs ${data.minStudents}+ students`}
                      </span>
                    ) : (
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        <span className="tabular-nums">{signed(item.stats.discrimination)}</span>
                        <Badge variant={DISCRIMINATION_VARIANT[item.stats.discriminationBand!]}>
                          {DISCRIMINATION_BAND_LABEL[item.stats.discriminationBand!]}
                        </Badge>
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">
                    {item.stats.received === 0 ? "—" : percent(item.stats.skipRate)}
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums lg:table-cell">
                    {item.stats.meanTimeMs === null ? "—" : formatDuration(item.stats.meanTimeMs)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {choiceItems.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Answer choices</h2>
            </CardTitle>
            <CardDescription>
              How often each option was picked by the students who answered. A wrong option that
              nobody picks is not doing its job; one that many strong students pick may be
              ambiguous.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6 lg:grid-cols-2">
            {choiceItems.map((item) => (
              <section key={item.examQuestionId} aria-labelledby={`opt-${item.examQuestionId}`}>
                <h3 id={`opt-${item.examQuestionId}`} className="text-sm font-medium">
                  <span className="tabular-nums">{item.label}</span> ·{" "}
                  <span className="font-normal text-muted-foreground">{item.stem}</span>
                </h3>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {item.options!.map((option, index) => (
                    <li key={index} className="text-sm">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 break-words">
                          {option.correct ? (
                            <span className="mr-1 inline-flex items-center gap-0.5 font-medium text-emerald-700 dark:text-emerald-400">
                              <CheckIcon className="size-3.5" aria-hidden />
                              Correct:
                            </span>
                          ) : null}
                          {option.text}
                        </span>
                        <span className="shrink-0 text-muted-foreground tabular-nums">
                          {option.count} · {percent(option.share)}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-muted" aria-hidden>
                        <div
                          className={
                            option.correct
                              ? "h-full rounded-full bg-primary"
                              : "h-full rounded-full bg-muted-foreground/50"
                          }
                          style={{ width: `${Math.round(option.share * 100)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {topics.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Topics</h2>
            </CardTitle>
            <CardDescription>
              Share of available marks earned on questions tagged with each topic, weakest first.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Topic</TableHead>
                  <TableHead className="text-right">Questions</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Answers</TableHead>
                  <TableHead className="text-right">Marks earned</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {topics.map((t) => (
                  <TableRow key={t.topic}>
                    <TableCell className="font-medium">{t.topic}</TableCell>
                    <TableCell className="text-right tabular-nums">{t.questions}</TableCell>
                    <TableCell className="hidden text-right tabular-nums sm:table-cell">
                      {t.answers}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {t.answers === 0 ? "—" : percent(t.score)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
