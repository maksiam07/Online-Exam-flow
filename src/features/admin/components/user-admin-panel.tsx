"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { ActionResult } from "@/lib/server/action-result";
import { ROLE_LABEL, type RoleName } from "@/lib/rbac/permissions";
import {
  changeUserRoleAction,
  sendUserLinkAction,
  setTeacherSubjectsAction,
  setUserSuspendedAction,
} from "../actions";

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (action: () => Promise<ActionResult<unknown>>) =>
    new Promise<void>((resolve) =>
      start(async () => {
        const result = await action();
        if (result.ok) toast.success(result.message ?? "Done.");
        else toast.error(result.error);
        router.refresh();
        resolve();
      }),
    );
  return { pending, run };
}

export function AccountActions({
  userId,
  name,
  role,
  suspended,
  hasLoggedIn,
  isSelf,
  roleLockedReason,
}: {
  userId: string;
  name: string;
  role: RoleName;
  suspended: boolean;
  hasLoggedIn: boolean;
  isSelf: boolean;
  roleLockedReason: string | null;
}) {
  const { pending, run } = useRun();
  const [newRole, setNewRole] = useState<RoleName>(role);
  const [confirm, setConfirm] = useState<"role" | "status" | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <Field>
        <FieldLabel htmlFor="role">Role</FieldLabel>
        <div className="flex flex-wrap gap-2">
          <NativeSelect
            id="role"
            value={newRole}
            disabled={isSelf || roleLockedReason !== null || pending}
            onChange={(e) => setNewRole(e.target.value as RoleName)}
          >
            {(["STUDENT", "TEACHER", "ADMIN"] as const).map((r) => (
              <NativeSelectOption key={r} value={r}>
                {ROLE_LABEL[r]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Button
            variant="outline"
            disabled={newRole === role || pending}
            onClick={() => setConfirm("role")}
          >
            Change role
          </Button>
        </div>
        <FieldDescription>
          {isSelf
            ? "You cannot change your own role."
            : (roleLockedReason ?? "Changing the role signs the person out everywhere.")}
        </FieldDescription>
      </Field>

      <div className="flex flex-wrap gap-2">
        {!suspended ? (
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => run(() => sendUserLinkAction(userId))}
          >
            {hasLoggedIn ? "Send password reset link" : "Send invitation again"}
          </Button>
        ) : null}
        {!isSelf ? (
          <Button
            variant={suspended ? "outline" : "ghost"}
            className={suspended ? undefined : "text-destructive"}
            disabled={pending}
            onClick={() => setConfirm("status")}
          >
            {suspended ? "Reactivate account" : "Suspend account"}
          </Button>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirm === "role"}
        onOpenChange={(open) => setConfirm(open ? "role" : null)}
        title={`Make ${name} a ${ROLE_LABEL[newRole].toLowerCase()}?`}
        description="They are signed out everywhere and see the new area the next time they sign in."
        confirmLabel="Change role"
        onConfirm={() => run(() => changeUserRoleAction(userId, newRole))}
      />
      <ConfirmDialog
        open={confirm === "status"}
        onOpenChange={(open) => setConfirm(open ? "status" : null)}
        title={suspended ? `Reactivate ${name}?` : `Suspend ${name}?`}
        description={
          suspended
            ? "They can sign in again with their existing password."
            : "They are signed out everywhere and cannot sign in until reactivated. Their exams, results and other data are kept."
        }
        confirmLabel={suspended ? "Reactivate" : "Suspend"}
        destructive={!suspended}
        onConfirm={() => run(() => setUserSuspendedAction(userId, !suspended))}
      />
    </div>
  );
}

/** A checkbox list that saves a set of ids (teacher's subjects, subject's teachers). */
export function ChecklistForm({
  idPrefix,
  options,
  initial,
  saveLabel,
  emptyText,
  onSave,
}: {
  idPrefix: string;
  options: { id: string; label: string; hint?: string }[];
  initial: string[];
  saveLabel: string;
  emptyText: string;
  onSave: (ids: string[]) => Promise<ActionResult>;
}) {
  const { pending, run } = useRun();
  const [selected, setSelected] = useState(() => new Set(initial));
  const dirty = selected.size !== initial.length || initial.some((id) => !selected.has(id));

  if (options.length === 0) return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-2">
        {options.map((o) => {
          const id = `${idPrefix}-${o.id}`;
          return (
            <li key={o.id} className="flex items-start gap-2">
              <Checkbox
                id={id}
                checked={selected.has(o.id)}
                onCheckedChange={(checked) =>
                  setSelected((prev) => {
                    const next = new Set(prev);
                    if (checked === true) next.add(o.id);
                    else next.delete(o.id);
                    return next;
                  })
                }
              />
              <Label htmlFor={id} className="flex flex-col items-start gap-0.5 font-normal">
                <span>{o.label}</span>
                {o.hint ? <span className="text-xs text-muted-foreground">{o.hint}</span> : null}
              </Label>
            </li>
          );
        })}
      </ul>
      <div>
        <Button disabled={!dirty || pending} onClick={() => run(() => onSave([...selected]))}>
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}

export function TeacherSubjectsForm({
  userId,
  subjects,
  initial,
}: {
  userId: string;
  subjects: { id: string; code: string; name: string; archived: boolean }[];
  initial: string[];
}) {
  return (
    <ChecklistForm
      idPrefix="subject"
      options={subjects.map((s) => ({
        id: s.id,
        label: `${s.code} — ${s.name}`,
        hint: s.archived ? "Archived" : undefined,
      }))}
      initial={initial}
      saveLabel="Save subjects"
      emptyText="No subjects exist yet. Create one under Subjects."
      onSave={(ids) => setTeacherSubjectsAction(userId, ids)}
    />
  );
}
