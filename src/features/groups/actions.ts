"use server";

import { Prisma } from "@/generated/prisma/client";
import { teachesAnyClass } from "@/features/classes/queries";
import { notifyExamAssigned } from "@/features/notifications/notification-service";
import { notifyAfterResponse } from "@/features/notifications/queue";
import { parseEmailList } from "@/lib/groups/emails";
import type { CurrentUser } from "@/lib/rbac/access";
import { authorizeRequest } from "@/lib/rbac/guards";
import { failure, parseInput, success, type ActionResult } from "@/lib/server/action-result";
import { audit, type AuditAction } from "@/lib/server/audit";
import { db } from "@/lib/server/db";
import { getRequestContext } from "@/lib/server/request-context";
import { groupInputSchema, type GroupInput } from "@/lib/validation/group";

const NOT_FOUND = "This batch no longer exists or you do not manage it.";
const NO_CLASS_YET = "An administrator has not given you a class yet.";

/**
 * Teachers manage the batches they created; admins manage every batch. A teacher with no class
 * yet (self-registered, waiting for an admin) cannot manage batches or look up students.
 */
async function authorizeTeacher(): Promise<
  { ok: true; user: CurrentUser } | { ok: false; result: ActionResult<never> }
> {
  const authz = await authorizeRequest({ permission: "group:manage" });
  if (!authz.ok) return { ok: false, result: failure(authz.error) };
  if (authz.user.role === "TEACHER" && !(await teachesAnyClass(authz.user.id))) {
    return { ok: false, result: failure(NO_CLASS_YET) };
  }
  return { ok: true, user: authz.user };
}

function manageable(user: CurrentUser, groupId: string) {
  return user.role === "ADMIN" ? { id: groupId } : { id: groupId, createdById: user.id };
}

async function log(
  user: CurrentUser,
  action: AuditAction,
  groupId: string,
  metadata?: Prisma.InputJsonValue,
) {
  const { ip, userAgent } = await getRequestContext();
  await audit({
    actorId: user.id,
    action,
    entityType: "Group",
    entityId: groupId,
    metadata,
    ip,
    userAgent,
  });
}

async function checkSubject(user: CurrentUser, subjectId: string | undefined) {
  if (!subjectId) return null;
  if (user.role === "ADMIN") {
    const exists = await db.subject.findUnique({ where: { id: subjectId }, select: { id: true } });
    return exists
      ? null
      : failure("Please correct the highlighted fields.", { subjectId: ["Unknown subject"] });
  }
  const teaches = await db.subjectTeacher.findUnique({
    where: { subjectId_teacherId: { subjectId, teacherId: user.id } },
  });
  return teaches
    ? null
    : failure("Please correct the highlighted fields.", {
        subjectId: ["You do not teach this subject"],
      });
}

function duplicateCode(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
    ? failure("Please correct the highlighted fields.", {
        code: ["Another batch already uses this code"],
      })
    : null;
}

export async function createGroupAction(input: GroupInput): Promise<ActionResult<{ id: string }>> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const parsed = parseInput(groupInputSchema, input);
  if (!parsed.ok) return parsed.result;
  const problem = await checkSubject(auth.user, parsed.data.subjectId);
  if (problem) return problem;
  try {
    const group = await db.group.create({
      data: {
        name: parsed.data.name,
        code: parsed.data.code,
        description: parsed.data.description ?? null,
        subjectId: parsed.data.subjectId ?? null,
        createdById: auth.user.id,
      },
      select: { id: true },
    });
    await log(auth.user, "group.create", group.id, { code: parsed.data.code });
    return success({ id: group.id }, "Batch created. Now add students.");
  } catch (error) {
    const dup = duplicateCode(error);
    if (dup) return dup;
    throw error;
  }
}

export async function updateGroupAction(groupId: string, input: GroupInput): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const parsed = parseInput(groupInputSchema, input);
  if (!parsed.ok) return parsed.result;
  const group = await db.group.findFirst({
    where: manageable(auth.user, groupId),
    select: { id: true },
  });
  if (!group) return failure(NOT_FOUND);
  const problem = await checkSubject(auth.user, parsed.data.subjectId);
  if (problem) return problem;
  try {
    await db.group.update({
      where: { id: groupId },
      data: {
        name: parsed.data.name,
        code: parsed.data.code,
        description: parsed.data.description ?? null,
        subjectId: parsed.data.subjectId ?? null,
      },
    });
  } catch (error) {
    const dup = duplicateCode(error);
    if (dup) return dup;
    throw error;
  }
  await log(auth.user, "group.update", groupId);
  return success(null, "Batch saved.");
}

export async function deleteGroupAction(groupId: string): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const group = await db.group.findFirst({
    where: manageable(auth.user, groupId),
    select: { code: true, _count: { select: { assignments: true } } },
  });
  if (!group) return failure(NOT_FOUND);
  if (group._count.assignments > 0) {
    return failure("This batch is invited to exams. Remove those invitations before deleting it.");
  }
  await db.group.delete({ where: { id: groupId } });
  await log(auth.user, "group.delete", groupId, { code: group.code });
  return success(null, "Batch deleted.");
}

export async function addGroupMembersAction(
  groupId: string,
  emailsText: string,
): Promise<ActionResult<{ added: number; notFound: string[]; invalid: string[] }>> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const group = await db.group.findFirst({
    where: manageable(auth.user, groupId),
    select: { id: true },
  });
  if (!group) return failure(NOT_FOUND);

  const { emails, invalid } = parseEmailList(emailsText, 300);
  if (emails.length === 0) {
    return failure(
      invalid.length
        ? `Not valid email addresses: ${invalid.join(", ")}`
        : "Enter at least one email.",
    );
  }
  const students = await db.user.findMany({
    where: { email: { in: emails }, role: { name: "STUDENT" } },
    select: { id: true, email: true },
  });
  const found = new Set(students.map((s) => s.email));
  const notFound = emails.filter((e) => !found.has(e));
  const { count } = await db.groupMember.createMany({
    data: students.map((s) => ({ groupId, studentId: s.id })),
    skipDuplicates: true,
  });
  if (count > 0) {
    await log(auth.user, "group.members_add", groupId, { added: count });
    // New members get the class's open exams like everyone else.
    notifyAfterResponse("exam assigned", async (now) => {
      const exams = await db.exam.findMany({
        where: { status: "PUBLISHED", endsAt: { gt: now }, assignments: { some: { groupId } } },
        select: { id: true },
      });
      const ids: string[] = [];
      for (const exam of exams) ids.push(...(await notifyExamAssigned(db, exam.id, now)));
      return ids;
    });
  }
  const parts = [`Added ${count} student${count === 1 ? "" : "s"}.`];
  if (students.length > count) parts.push(`${students.length - count} already in the batch.`);
  if (notFound.length) parts.push(`No student account for: ${notFound.join(", ")}.`);
  if (invalid.length) parts.push(`Not valid email addresses (skipped): ${invalid.join(", ")}.`);
  return success({ added: count, notFound, invalid }, parts.join(" "));
}

export async function removeGroupMemberAction(
  groupId: string,
  studentId: string,
): Promise<ActionResult> {
  const auth = await authorizeTeacher();
  if (!auth.ok) return auth.result;
  const group = await db.group.findFirst({
    where: manageable(auth.user, groupId),
    select: { id: true },
  });
  if (!group) return failure(NOT_FOUND);
  await db.groupMember.deleteMany({ where: { groupId, studentId } });
  await log(auth.user, "group.members_remove", groupId, { studentId });
  return success(null, "Student removed from the batch.");
}
