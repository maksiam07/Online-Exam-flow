import { AlertTriangleIcon, CheckCircle2Icon } from "lucide-react";
import { centsToMarks } from "@/lib/domain/marks";
import type { PublishPlan } from "@/lib/exams/publish-plan";

/** The publish checklist: what each attempt will contain and anything blocking publishing. */
export function PlanSummary({
  plan,
  passMarks,
  isDraft,
}: {
  plan: PublishPlan;
  passMarks: string;
  isDraft: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-3 gap-3 text-center">
        <div className="rounded-lg bg-muted/60 p-3">
          <dt className="text-xs text-muted-foreground">Questions per attempt</dt>
          <dd className="text-2xl font-semibold tabular-nums">{plan.questionsPerAttempt}</dd>
        </div>
        <div className="rounded-lg bg-muted/60 p-3">
          <dt className="text-xs text-muted-foreground">Total marks</dt>
          <dd className="text-2xl font-semibold tabular-nums">
            {centsToMarks(plan.totalMarksCents)}
          </dd>
        </div>
        <div className="rounded-lg bg-muted/60 p-3">
          <dt className="text-xs text-muted-foreground">Pass mark</dt>
          <dd className="text-2xl font-semibold tabular-nums">{passMarks}</dd>
        </div>
      </dl>
      {isDraft ? (
        plan.problems.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
            <CheckCircle2Icon className="size-4" aria-hidden /> Ready to publish.
          </p>
        ) : (
          <div
            role="status"
            className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm"
          >
            <p className="mb-1 flex items-center gap-2 font-medium text-amber-800 dark:text-amber-300">
              <AlertTriangleIcon className="size-4" aria-hidden /> Before you can publish:
            </p>
            <ul className="list-inside list-disc text-amber-900 dark:text-amber-200">
              {plan.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        )
      ) : null}
      {isDraft && Number(passMarks) === 0 && plan.totalMarksCents > 0 ? (
        <p className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm text-amber-900 dark:text-amber-200">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          The pass mark is 0, so every student passes. Set it under Settings if that is not
          intended.
        </p>
      ) : null}
    </div>
  );
}
