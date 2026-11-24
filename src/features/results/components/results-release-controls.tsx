"use client";

import { EyeIcon, EyeOffIcon, Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { releaseResultsAction, withdrawResultsAction } from "../actions";

export function ResultsReleaseControls({
  examId,
  canRelease,
  canWithdraw,
  reviewMode,
}: {
  examId: string;
  canRelease: boolean;
  canWithdraw: boolean;
  reviewMode: "NONE" | "RESPONSES" | "FULL";
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirm, setConfirm] = useState<null | "release" | "withdraw">(null);

  const run = (action: () => ReturnType<typeof releaseResultsAction>) =>
    new Promise<void>((resolve) =>
      startTransition(async () => {
        const result = await action();
        if (result.ok) toast.success(result.message ?? "Done.");
        else toast.error(result.error);
        router.refresh();
        resolve();
      }),
    );

  if (!canRelease && !canWithdraw) return null;
  const reviewNote =
    reviewMode === "NONE"
      ? "They see their score only."
      : reviewMode === "RESPONSES"
        ? "They see their score and their marked answers."
        : "They see their score and marked answers; correct answers appear once the exam window has closed.";

  return (
    <>
      {canRelease ? (
        <Button onClick={() => setConfirm("release")} disabled={pending}>
          {pending ? <Loader2Icon className="animate-spin" aria-hidden /> : <EyeIcon aria-hidden />}
          Release results
        </Button>
      ) : null}
      {canWithdraw ? (
        <Button variant="outline" onClick={() => setConfirm("withdraw")} disabled={pending}>
          <EyeOffIcon aria-hidden /> Hide results
        </Button>
      ) : null}
      <ConfirmDialog
        open={confirm === "release"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Release results to students?"
        description={`Every student who has finished can see their result now, and later finishers see theirs straight away. ${reviewNote}`}
        confirmLabel="Release results"
        onConfirm={() => run(() => releaseResultsAction(examId))}
      />
      <ConfirmDialog
        open={confirm === "withdraw"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Hide results again?"
        description="Students stop seeing their scores until results are released again. Grades are kept."
        confirmLabel="Hide results"
        onConfirm={() => run(() => withdrawResultsAction(examId))}
      />
    </>
  );
}
