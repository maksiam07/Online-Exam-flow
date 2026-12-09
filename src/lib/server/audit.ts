import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";

/** Every audited action. Adding one here forces a conscious choice about what is logged. */
export type AuditAction =
  | "auth.register"
  | "auth.login_success"
  | "auth.login_failed"
  | "auth.login_blocked"
  | "auth.logout"
  | "auth.email_verified"
  | "auth.password_reset_requested"
  | "auth.password_reset"
  | "auth.password_changed"
  | "bank.create"
  | "bank.update"
  | "bank.delete"
  | "topic.create"
  | "question.create"
  | "question.update"
  | "question.delete"
  | "question.archive"
  | "question.restore"
  | "question.duplicate"
  | "question.import"
  | "question.export"
  | "question.image_upload"
  | "exam.create"
  | "exam.update"
  | "exam.delete"
  | "exam.content_change"
  | "exam.publish"
  | "exam.unpublish"
  | "exam.archive"
  | "exam.unarchive"
  | "exam.assign"
  | "exam.unassign"
  | "group.create"
  | "group.update"
  | "group.delete"
  | "group.members_add"
  | "group.members_remove"
  | "attempt.start"
  | "attempt.submit"
  | "answer.grade"
  | "exam.results_release"
  | "exam.results_withdraw"
  | "result.export"
  | "analytics.export"
  | "user.create"
  | "user.role_change"
  | "user.suspend"
  | "user.reactivate"
  | "user.invite_sent"
  | "user.subjects_change"
  | "subject.create"
  | "subject.update"
  | "subject.teachers_change"
  | "settings.update"
  | "system.cron";

export type AuditEntry = {
  actorId?: string | null;
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
  ip?: string | null;
  userAgent?: string | null;
};

/**
 * Appends to the audit log. A logging failure is reported but never aborts the user's
 * action, because availability of e.g. login must not depend on the audit table.
 */
export async function audit(entry: AuditEntry): Promise<void> {
  try {
    await db.auditLog.create({
      data: {
        actorId: entry.actorId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: entry.metadata,
        ip: entry.ip ?? null,
        userAgent: entry.userAgent ?? null,
      },
    });
  } catch (error) {
    console.error("[audit] failed to write entry", entry.action, error);
  }
}
