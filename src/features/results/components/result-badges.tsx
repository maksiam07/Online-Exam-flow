import { CheckIcon, CircleDashedIcon, ClockIcon, MinusIcon, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { GradeOutcome } from "@/lib/domain/grading";
import { cn } from "@/lib/utils";

const OUTCOME: Record<GradeOutcome, { label: string; className: string; icon: typeof CheckIcon }> =
  {
    CORRECT: {
      label: "Correct",
      className: "border-emerald-600/30 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
      icon: CheckIcon,
    },
    PARTIAL: {
      label: "Partly correct",
      className: "border-amber-600/30 bg-amber-500/10 text-amber-900 dark:text-amber-200",
      icon: CircleDashedIcon,
    },
    INCORRECT: {
      label: "Incorrect",
      className: "border-red-600/30 bg-red-600/10 text-red-800 dark:text-red-300",
      icon: XIcon,
    },
    UNANSWERED: {
      label: "Not answered",
      className: "border-zinc-500/30 bg-zinc-500/10 text-zinc-700 dark:text-zinc-300",
      icon: MinusIcon,
    },
    PENDING: {
      label: "Awaiting grading",
      className: "border-sky-600/30 bg-sky-600/10 text-sky-800 dark:text-sky-300",
      icon: ClockIcon,
    },
  };

export function OutcomeBadge({
  outcome,
  className,
}: {
  outcome: GradeOutcome;
  className?: string;
}) {
  const { label, className: style, icon: Icon } = OUTCOME[outcome];
  return (
    <Badge variant="outline" className={cn(style, className)}>
      <Icon aria-hidden /> {label}
    </Badge>
  );
}

export function PassBadge({ passed, provisional }: { passed: boolean; provisional?: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge
        variant="outline"
        className={
          passed
            ? "border-emerald-600/30 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300"
            : "border-red-600/30 bg-red-600/10 text-red-800 dark:text-red-300"
        }
      >
        {passed ? "Passed" : "Not passed"}
      </Badge>
      {provisional ? (
        <Badge variant="outline" className="border-dashed text-muted-foreground">
          Provisional
        </Badge>
      ) : null}
    </span>
  );
}

/** "3.5 / 10" with a proper minus sign for negative marks. */
export function marksText(awarded: string | null, marks: string): string {
  if (awarded === null) return `– / ${marks}`;
  return `${awarded.replace(/^-/, "−")} / ${marks}`;
}
