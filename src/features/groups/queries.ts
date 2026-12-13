import "server-only";
import type { CurrentUser } from "@/lib/rbac/access";
import { db } from "@/lib/server/db";
import { teachesAnyClass } from "@/features/classes/queries";
import { assignableGroupsWhere } from "@/features/exams/queries";

/**
 * Own batches (manageable) plus batches the teacher may invite (view only). A teacher without
 * any class yet sees only their own (none, since creating one needs a class).
 */
export async function listTeacherGroups(user: CurrentUser) {
  const groups = await db.group.findMany({
    where: (await teachesAnyClass(user.id)) ? assignableGroupsWhere() : { createdById: user.id },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      code: true,
      description: true,
      createdById: true,
      createdBy: { select: { name: true } },
      subject: { select: { code: true, name: true } },
      _count: { select: { members: true, assignments: true } },
    },
  });
  return groups.map((g) => ({ ...g, isMine: g.createdById === user.id }));
}

export async function getGroupForManage(user: CurrentUser, groupId: string) {
  const group = await db.group.findFirst({
    where: user.role === "ADMIN" ? { id: groupId } : { id: groupId, createdById: user.id },
    select: {
      id: true,
      name: true,
      code: true,
      description: true,
      subjectId: true,
      subject: { select: { code: true, name: true } },
      members: {
        orderBy: { student: { name: "asc" } },
        select: {
          joinedAt: true,
          student: { select: { id: true, name: true, email: true, status: true } },
        },
      },
      _count: { select: { assignments: true } },
    },
  });
  return group;
}

export type ManagedGroup = NonNullable<Awaited<ReturnType<typeof getGroupForManage>>>;

/** Every batch, for the admin area. */
export function listAllGroups() {
  return db.group.findMany({
    orderBy: [{ name: "asc" }],
    take: 1000,
    select: {
      id: true,
      name: true,
      code: true,
      createdBy: { select: { name: true } },
      subject: { select: { code: true, name: true } },
      _count: { select: { members: true, assignments: true } },
    },
  });
}

/** Batches students can choose from when they sign up (every batch). */
export function listSignupBatches() {
  return db.group.findMany({
    orderBy: { name: "asc" },
    take: 500,
    select: { id: true, name: true, code: true },
  });
}
