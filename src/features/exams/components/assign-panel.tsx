"use client";

import { Loader2Icon, Trash2Icon, UserIcon, UsersRoundIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  assignGroupsAction,
  assignStudentsAction,
  assignStudentsByEmailAction,
  removeAssignmentAction,
} from "../actions";
import type { getExamAssignments } from "../queries";

type Data = NonNullable<Awaited<ReturnType<typeof getExamAssignments>>>;

export function AssignPanel({ examId, data }: { examId: string; data: Data }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [selectedStudents, setSelectedStudents] = useState<string[]>([]);
  const [studentFilter, setStudentFilter] = useState("");
  const [emails, setEmails] = useState("");
  const [emailFeedback, setEmailFeedback] = useState<string | null>(null);
  const canAssign = data.permissions.canAssign;

  const refreshAfter = (fn: () => Promise<void>) =>
    startTransition(async () => {
      await fn();
      router.refresh();
    });

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Invited</h2>
          </CardTitle>
          <CardDescription>
            {data.assignedStudents} student{data.assignedStudents === 1 ? "" : "s"} in total (each
            counted once, even if in several batches). They get a notification and an email once the
            exam is published.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.assignments.length === 0 ? (
            <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
              Nobody invited yet. Pick a batch or individual students.
            </p>
          ) : (
            <ul className="divide-y rounded-lg border" aria-busy={pending}>
              {data.assignments.map((a) => (
                <li key={a.id} className="flex items-center gap-3 p-3 text-sm">
                  {a.group ? (
                    <UsersRoundIcon className="size-4 text-muted-foreground" aria-hidden />
                  ) : (
                    <UserIcon className="size-4 text-muted-foreground" aria-hidden />
                  )}
                  <div className="min-w-0 flex-1">
                    {a.group ? (
                      <>
                        <p className="font-medium">{a.group.name}</p>
                        <p className="text-xs text-muted-foreground">
                          Batch {a.group.code} · {a.group._count.members} students
                        </p>
                      </>
                    ) : a.student ? (
                      <>
                        <p className="font-medium">{a.student.name}</p>
                        <p className="text-xs text-muted-foreground">{a.student.email}</p>
                      </>
                    ) : null}
                  </div>
                  {data.exam.status !== "ARCHIVED" ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={pending}
                      aria-label={`Remove assignment ${a.group?.name ?? a.student?.name ?? ""}`}
                      onClick={() =>
                        refreshAfter(async () => {
                          const r = await removeAssignmentAction(a.id);
                          if (r.ok) toast.success(r.message ?? "Removed.");
                          else toast.error(r.error);
                        })
                      }
                    >
                      <Trash2Icon />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-6">
        {!canAssign ? (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
            This exam has closed, so it can no longer be assigned to anyone new.
          </p>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>Invite a batch</h2>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {data.availableGroups.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {data.assignments.some((a) => a.group)
                      ? "Every batch is already invited."
                      : "No batches yet. An administrator creates them."}
                  </p>
                ) : (
                  <fieldset className="flex flex-col gap-2">
                    <legend className="sr-only">Batches</legend>
                    {data.availableGroups.map((g) => (
                      <label key={g.id} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="size-4 accent-primary"
                          checked={selectedGroups.includes(g.id)}
                          onChange={() =>
                            setSelectedGroups((prev) =>
                              prev.includes(g.id)
                                ? prev.filter((x) => x !== g.id)
                                : [...prev, g.id],
                            )
                          }
                        />
                        <span className="flex-1">{g.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {g._count.members} students
                        </span>
                      </label>
                    ))}
                  </fieldset>
                )}
                <Button
                  className="self-start"
                  disabled={pending || selectedGroups.length === 0}
                  onClick={() =>
                    refreshAfter(async () => {
                      const r = await assignGroupsAction(examId, selectedGroups);
                      if (r.ok) {
                        toast.success(r.message ?? "Assigned.");
                        setSelectedGroups([]);
                      } else toast.error(r.error);
                    })
                  }
                >
                  {pending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
                  Invite selected batches
                </Button>
              </CardContent>
            </Card>

            <StudentPicker
              students={data.pickableStudents}
              selected={selectedStudents}
              filter={studentFilter}
              onFilter={setStudentFilter}
              onToggle={(id) =>
                setSelectedStudents((prev) =>
                  prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
                )
              }
              pending={pending}
              onInvite={() =>
                refreshAfter(async () => {
                  const r = await assignStudentsAction(examId, selectedStudents);
                  if (r.ok) {
                    toast.success(r.message ?? "Invited.");
                    setSelectedStudents([]);
                  } else toast.error(r.error);
                })
              }
            />

            <Card>
              <CardHeader>
                <CardTitle>
                  <h2>Invite by email</h2>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <Field>
                  <FieldLabel htmlFor="assign-emails">Student emails</FieldLabel>
                  <Textarea
                    id="assign-emails"
                    rows={4}
                    value={emails}
                    placeholder={"one per line, or separated by commas"}
                    onChange={(e) => setEmails(e.target.value)}
                  />
                  <FieldDescription>For a student who is in no batch yet.</FieldDescription>
                </Field>
                {emailFeedback ? (
                  <p role="status" className="text-sm text-muted-foreground">
                    {emailFeedback}
                  </p>
                ) : null}
                <Button
                  className="self-start"
                  variant="outline"
                  disabled={pending || !emails.trim()}
                  onClick={() =>
                    refreshAfter(async () => {
                      const r = await assignStudentsByEmailAction(examId, emails);
                      if (r.ok) {
                        setEmailFeedback(r.message ?? null);
                        if (r.data.notFound.length === 0 && r.data.invalid.length === 0)
                          setEmails("");
                        toast.success(
                          `Assigned ${r.data.added} student${r.data.added === 1 ? "" : "s"}.`,
                        );
                      } else {
                        setEmailFeedback(r.error);
                        toast.error(r.error);
                      }
                    })
                  }
                >
                  Assign students
                </Button>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}

/** Every active student (with their batches, if any), ticked one by one. */
function StudentPicker({
  students,
  selected,
  filter,
  onFilter,
  onToggle,
  onInvite,
  pending,
}: {
  students: Data["pickableStudents"];
  selected: string[];
  filter: string;
  onFilter: (value: string) => void;
  onToggle: (id: string) => void;
  onInvite: () => void;
  pending: boolean;
}) {
  const needle = filter.trim().toLowerCase();
  const shown = needle
    ? students.filter((s) =>
        [s.name, s.email, ...s.batches].some((v) => v.toLowerCase().includes(needle)),
      )
    : students;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Pick students</h2>
        </CardTitle>
        <CardDescription>Tick the students who should take this exam.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {students.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No students to pick: nobody has signed up yet or everyone is already invited.
          </p>
        ) : (
          <>
            <Input
              type="search"
              aria-label="Search students by name, email or batch"
              placeholder="Search name, email or batch"
              value={filter}
              onChange={(e) => onFilter(e.target.value)}
            />
            <fieldset className="flex max-h-72 flex-col gap-1 overflow-y-auto rounded-lg border p-2">
              <legend className="sr-only">Students</legend>
              {shown.length === 0 ? (
                <p className="px-1 py-2 text-sm text-muted-foreground">No student matches.</p>
              ) : (
                shown.map((s) => (
                  <label
                    key={s.id}
                    className="flex items-center gap-2 rounded-md px-1 py-1.5 text-sm hover:bg-muted/60"
                  >
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={selected.includes(s.id)}
                      onChange={() => onToggle(s.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{s.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {s.email}
                      </span>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {s.batches.length > 0 ? s.batches.join(", ") : "No batch"}
                    </span>
                  </label>
                ))
              )}
            </fieldset>
          </>
        )}
        <Button
          className="self-start"
          disabled={pending || selected.length === 0}
          onClick={onInvite}
        >
          {pending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
          Invite {selected.length > 0 ? selected.length : ""} selected student
          {selected.length === 1 ? "" : "s"}
        </Button>
      </CardContent>
    </Card>
  );
}
