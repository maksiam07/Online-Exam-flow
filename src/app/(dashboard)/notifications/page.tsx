import { BellIcon } from "lucide-react";
import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { PaginationLinks } from "@/components/pagination-links";
import {
  MarkAllReadButton,
  NotificationList,
} from "@/features/notifications/components/notification-list";
import { countUnreadNotifications, listNotifications } from "@/features/notifications/queries";
import { requireUser } from "@/lib/rbac/guards";
import { pageParam } from "@/lib/search-params";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  const user = await requireUser();
  const page = pageParam(await searchParams);
  const [{ items, total, pages }, unread] = await Promise.all([
    listNotifications(user.id, page),
    countUnreadNotifications(user.id),
  ]);

  return (
    <>
      <PageHeader
        title="Notifications"
        description={unread === 0 ? "You are all caught up." : `${unread} unread.`}
        actions={<MarkAllReadButton disabled={unread === 0} />}
      />
      {items.length === 0 ? (
        <EmptyState
          icon={BellIcon}
          title="No notifications yet"
          description={
            user.role === "STUDENT"
              ? "You will be told here (and by email) when an exam is assigned to you, when one is about to start, and when results are released."
              : "Notices for your account appear here."
          }
        />
      ) : (
        <>
          <NotificationList
            items={items.map((n) => ({
              id: n.id,
              type: n.type,
              title: n.title,
              body: n.body,
              read: n.readAt !== null,
              createdAt: n.createdAt.toISOString(),
            }))}
          />
          <PaginationLinks
            page={page}
            pageCount={pages}
            total={total}
            noun="notifications"
            hrefFor={(p) => `/notifications?page=${p}`}
          />
        </>
      )}
    </>
  );
}
