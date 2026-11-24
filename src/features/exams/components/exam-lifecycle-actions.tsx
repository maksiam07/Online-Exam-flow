"use client";

import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  Loader2Icon,
  RocketIcon,
  Trash2Icon,
  Undo2Icon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import type { ExamPermissions } from "@/lib/exams/phase";
import type { ActionResult } from "@/lib/server/action-result";
import {
  deleteExamAction,
  publishExamAction,
  setExamArchivedAction,
  unpublishExamAction,
} from "../actions";

export function ExamLifecycleActions({
  examId,
  title,
  permissions,
  ready,
}: {
  examId: string;
  title: string;
  permissions: ExamPermissions;
  /** False while the builder checklist still shows problems. */
  ready: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirm, setConfirm] = useState<null | "publish" | "unpublish" | "delete">(null);
  const [problems, setProblems] = useState<string[]>([]);

  const run = (action: () => Promise<ActionResult<unknown>>, after?: () => void) =>
    new Promise<void>((resolve) =>
      startTransition(async () => {
        const result = await action();
        if (!result.ok) {
          setProblems(result.fieldErrors?._form ?? []);
          toast.error(result.error);
        } else {
          setProblems([]);
          toast.success(result.message ?? "Done.");
          after?.();
        }
        router.refresh();
        resolve();
      }),
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {permissions.canPublish ? (
          <Button onClick={() => setConfirm("publish")} disabled={pending || !ready}>
            {pending ? (
              <Loader2Icon className="animate-spin" aria-hidden />
            ) : (
              <RocketIcon aria-hidden />
            )}
            Publish
          </Button>
        ) : null}
        {permissions.canUnpublish ? (
          <Button variant="outline" onClick={() => setConfirm("unpublish")} disabled={pending}>
            <Undo2Icon aria-hidden /> Unpublish to edit
          </Button>
        ) : null}
        {permissions.canArchive ? (
          <Button
            variant="outline"
            onClick={() => run(() => setExamArchivedAction(examId, true))}
            disabled={pending}
          >
            <ArchiveIcon aria-hidden /> Archive
          </Button>
        ) : null}
        {permissions.canUnarchive ? (
          <Button
            variant="outline"
            onClick={() => run(() => setExamArchivedAction(examId, false))}
            disabled={pending}
          >
            <ArchiveRestoreIcon aria-hidden /> Restore
          </Button>
        ) : null}
        {permissions.canDelete ? (
          <Button
            variant="ghost"
            className="text-destructive"
            onClick={() => setConfirm("delete")}
            disabled={pending}
          >
            <Trash2Icon aria-hidden /> Delete draft
          </Button>
        ) : null}
      </div>

      {problems.length > 0 ? (
        <ul
          role="alert"
          className="list-inside list-disc rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        >
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}

      <ConfirmDialog
        open={confirm === "publish"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={`Publish “${title}”?`}
        description="Questions are frozen at this moment: later edits in the question bank will not change this exam. Assigned students will see it on their dashboard. You can unpublish until the first student starts."
        confirmLabel="Publish exam"
        onConfirm={() => run(() => publishExamAction(examId))}
      />
      <ConfirmDialog
        open={confirm === "unpublish"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Unpublish this exam?"
        description="It becomes a draft again and disappears from students' dashboards until you publish it again."
        confirmLabel="Unpublish"
        onConfirm={() => run(() => unpublishExamAction(examId))}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Delete this draft?"
        description="The draft, its question list, random rules and assignments are deleted. The questions themselves stay in your banks."
        confirmLabel="Delete draft"
        destructive
        onConfirm={() =>
          run(
            () => deleteExamAction(examId),
            () => router.push("/teacher/exams"),
          )
        }
      />
    </div>
  );
}
