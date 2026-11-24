"use server";

import { revalidatePath } from "next/cache";
import { authorizeRequest } from "@/lib/rbac/guards";
import { failure, success, type ActionResult } from "@/lib/server/action-result";
import { db } from "@/lib/server/db";
import { entityIdSchema } from "@/lib/validation/grading";

/** Marks one of the user's own notifications as read and returns where it points. */
export async function openNotificationAction(
  notificationId: string,
): Promise<ActionResult<{ link: string | null }>> {
  const authz = await authorizeRequest();
  if (!authz.ok) return failure(authz.error);
  const id = entityIdSchema.safeParse(notificationId);
  if (!id.success) return failure("Unknown notification.");
  const notification = await db.notification.findFirst({
    where: { id: id.data, userId: authz.user.id },
    select: { id: true, link: true, readAt: true },
  });
  if (!notification) return failure("Unknown notification.");
  if (!notification.readAt) {
    await db.notification.update({ where: { id: notification.id }, data: { readAt: new Date() } });
    // The unread count lives in the shared header (layout), which navigation alone keeps.
    revalidatePath("/", "layout");
  }
  // Only same-site paths are ever followed.
  const link =
    notification.link?.startsWith("/") && !notification.link.startsWith("//")
      ? notification.link
      : null;
  return success({ link });
}

export async function markAllNotificationsReadAction(): Promise<ActionResult<{ count: number }>> {
  const authz = await authorizeRequest();
  if (!authz.ok) return failure(authz.error);
  const { count } = await db.notification.updateMany({
    where: { userId: authz.user.id, readAt: null },
    data: { readAt: new Date() },
  });
  if (count > 0) revalidatePath("/", "layout");
  return success({ count }, count === 0 ? "Nothing new." : "All notifications marked as read.");
}
