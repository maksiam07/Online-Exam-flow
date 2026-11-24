import { Badge } from "@/components/ui/badge";
import { EXAM_PHASE_LABEL, type ExamPhase } from "@/lib/exams/phase";
import { cn } from "@/lib/utils";

const STYLE: Record<ExamPhase, string> = {
  DRAFT: "border-dashed bg-transparent text-muted-foreground",
  SCHEDULED: "border-sky-600/30 bg-sky-600/10 text-sky-800 dark:text-sky-300",
  OPEN: "border-emerald-600/30 bg-emerald-600/10 text-emerald-800 dark:text-emerald-300",
  CLOSED: "border-zinc-500/30 bg-zinc-500/10 text-zinc-700 dark:text-zinc-300",
  ARCHIVED: "border-zinc-500/30 bg-transparent text-muted-foreground",
};

export function ExamPhaseBadge({ phase, className }: { phase: ExamPhase; className?: string }) {
  return (
    <Badge variant="outline" className={cn(STYLE[phase], className)}>
      {phase === "OPEN" ? (
        <span className="size-1.5 rounded-full bg-emerald-600" aria-hidden />
      ) : null}
      {EXAM_PHASE_LABEL[phase]}
    </Badge>
  );
}
