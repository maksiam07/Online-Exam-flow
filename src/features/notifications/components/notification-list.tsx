"use client";

import { BellIcon, CalendarClockIcon, InfoIcon, TrophyIcon, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { LocalTime } from "@/components/local-time";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { markAllNotificationsReadAction, openNotificationAction } from "../actions";

export type NotificationListItem = {
  id: string;
  type: "EXAM_ASSIGNED" | "EXAM_STARTING" | "RESULT_PUBLISHED" | "SYSTEM";
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
};

const ICON: Record<NotificationListItem["type"], LucideIcon> = {
  EXAM_ASSIGNED: BellIcon,
  EXAM_STARTING: CalendarClockIcon,
  RESULT_PUBLISHED: TrophyIcon,
  SYSTEM: InfoIcon,
};

export function MarkAllReadButton({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={disabled || pending}
      onClick={() =>
        start(async () => {
          const result = await markAllNotificationsReadAction();
          if (!result.ok) toast.error(result.error);
          router.refresh();
        })
      }
    >
      Mark all as read
    </Button>
  );
}

export function NotificationList({ items }: { items: NotificationListItem[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  function open(id: string) {
    start(async () => {
      const result = await openNotificationAction(id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (result.data.link) router.push(result.data.link);
      else router.refresh();
    });
  }

  return (
    <ul className="flex flex-col divide-y rounded-lg border" aria-busy={pending}>
      {items.map((n) => {
        const Icon = ICON[n.type];
        return (
          <li key={n.id}>
            <button
              type="button"
              onClick={() => open(n.id)}
              className={cn(
                "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none",
                !n.read && "bg-primary/5",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
                  n.read ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary",
                )}
              >
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className={cn("break-words", !n.read && "font-medium")}>
                    {n.title}
                    {!n.read ? <span className="sr-only"> (unread)</span> : null}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    <LocalTime iso={n.createdAt} dateStyle="medium" timeStyle="short" />
                  </span>
                </span>
                <span className="mt-0.5 block text-sm whitespace-pre-line text-muted-foreground">
                  {n.body}
                </span>
              </span>
              {!n.read ? (
                <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-hidden />
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
