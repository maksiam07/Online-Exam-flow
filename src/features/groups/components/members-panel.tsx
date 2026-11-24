"use client";

import { Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { addGroupMembersAction, removeGroupMemberAction } from "../actions";
import type { ManagedGroup } from "../queries";

export function MembersPanel({ group }: { group: ManagedGroup }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [emails, setEmails] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const result = await addGroupMembersAction(group.id, emails);
            if (result.ok) {
              setFeedback(result.message ?? null);
              if (result.data.notFound.length === 0 && result.data.invalid.length === 0)
                setEmails("");
              toast.success(
                `Added ${result.data.added} student${result.data.added === 1 ? "" : "s"}.`,
              );
            } else {
              setFeedback(result.error);
              toast.error(result.error);
            }
            router.refresh();
          });
        }}
      >
        <Field>
          <FieldLabel htmlFor="member-emails">Add students by email</FieldLabel>
          <Textarea
            id="member-emails"
            rows={3}
            value={emails}
            onChange={(e) => setEmails(e.target.value)}
            placeholder="Paste a column from a spreadsheet, or type addresses separated by commas"
          />
          <FieldDescription>
            Students need an account first (they can register themselves).
          </FieldDescription>
        </Field>
        {feedback ? (
          <p role="status" className="text-sm text-muted-foreground">
            {feedback}
          </p>
        ) : null}
        <Button type="submit" className="self-start" disabled={pending || !emails.trim()}>
          Add students
        </Button>
      </form>

      {group.members.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          No students in this class yet.
        </p>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="hidden sm:table-cell">Email</TableHead>
                <TableHead className="w-12">
                  <span className="sr-only">Remove</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {group.members.map(({ student }) => (
                <TableRow key={student.id}>
                  <TableCell className="font-medium">
                    {student.name}
                    {student.status === "SUSPENDED" ? (
                      <Badge variant="destructive" className="ml-2">
                        Suspended
                      </Badge>
                    ) : null}
                    <span className="block text-xs text-muted-foreground sm:hidden">
                      {student.email}
                    </span>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">
                    {student.email}
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      disabled={pending}
                      aria-label={`Remove ${student.name} from the class`}
                      onClick={() =>
                        startTransition(async () => {
                          const r = await removeGroupMemberAction(group.id, student.id);
                          if (r.ok) toast.success(r.message ?? "Removed.");
                          else toast.error(r.error);
                          router.refresh();
                        })
                      }
                    >
                      <Trash2Icon />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
