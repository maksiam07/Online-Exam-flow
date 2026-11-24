"use client";

import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  CopyIcon,
  EyeIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  deleteQuestionAction,
  duplicateQuestionAction,
  setQuestionArchivedAction,
} from "../actions";

type TargetBank = { id: string; name: string; subjectId: string; subject: { code: string } };

export function QuestionRowActions({
  question,
  targetBanks,
  showView = true,
}: {
  question: {
    id: string;
    isMine: boolean;
    archived: boolean;
    bankId: string;
    subjectId: string;
    stem: string;
  };
  targetBanks: TargetBank[];
  showView?: boolean;
}) {
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const copyTargets = targetBanks.filter((b) => b.subjectId === question.subjectId);
  const [copyTarget, setCopyTarget] = useState(
    copyTargets.find((b) => b.id === question.bankId)?.id ?? copyTargets[0]?.id ?? "",
  );
  const shortStem = question.stem.length > 60 ? `${question.stem.slice(0, 60)}…` : question.stem;

  const run = (action: () => Promise<{ ok: boolean; message?: string; error?: string }>) =>
    startTransition(async () => {
      const result = await action();
      if (result.ok) toast.success(result.message ?? "Done.");
      else toast.error(result.error ?? "Something went wrong.");
      router.refresh();
    });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Actions for question: ${shortStem}`}
            disabled={pending}
          >
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {showView ? (
            <DropdownMenuItem asChild>
              <Link href={`/teacher/questions/${question.id}`}>
                <EyeIcon aria-hidden /> View
              </Link>
            </DropdownMenuItem>
          ) : null}
          {question.isMine ? (
            <DropdownMenuItem asChild>
              <Link href={`/teacher/questions/${question.id}/edit`}>
                <PencilIcon aria-hidden /> Edit
              </Link>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem disabled={copyTargets.length === 0} onSelect={() => setCopyOpen(true)}>
            <CopyIcon aria-hidden /> {question.isMine ? "Duplicate" : "Copy to my bank"}
          </DropdownMenuItem>
          {question.isMine ? (
            <>
              <DropdownMenuItem
                onSelect={() =>
                  run(() => setQuestionArchivedAction(question.id, !question.archived))
                }
              >
                {question.archived ? (
                  <ArchiveRestoreIcon aria-hidden />
                ) : (
                  <ArchiveIcon aria-hidden />
                )}
                {question.archived ? "Restore" : "Archive"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                <Trash2Icon aria-hidden /> Delete
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this question?"
        description={
          <>
            “{shortStem}” will be permanently deleted. If it is already used in an exam it is
            archived instead, so past results stay intact.
          </>
        }
        confirmLabel="Delete question"
        destructive
        onConfirm={async () => {
          const result = await deleteQuestionAction(question.id);
          if (result.ok) toast.success(result.message ?? "Deleted.");
          else toast.error(result.error);
          router.refresh();
        }}
      />

      <Dialog open={copyOpen} onOpenChange={setCopyOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{question.isMine ? "Duplicate question" : "Copy to my bank"}</DialogTitle>
            <DialogDescription>
              The copy is independent: later edits to either question do not affect the other.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`copy-target-${question.id}`}>Target bank</Label>
            <NativeSelect
              id={`copy-target-${question.id}`}
              className="w-full"
              value={copyTarget}
              onChange={(e) => setCopyTarget(e.target.value)}
            >
              {copyTargets.map((b) => (
                <NativeSelectOption key={b.id} value={b.id}>
                  {b.subject.code} · {b.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCopyOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!copyTarget || pending}
              onClick={() => {
                setCopyOpen(false);
                run(() => duplicateQuestionAction(question.id, copyTarget));
              }}
            >
              Copy question
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
