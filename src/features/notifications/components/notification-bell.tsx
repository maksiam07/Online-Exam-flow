"use client";

import { BellIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/** How often an open, visible page asks for the unread count. */
const POLL_MS = 30_000;

/**
 * Header link to the notifications page with the unread count. The layout renders it once, so
 * it asks the server again every 30 seconds while the tab is visible (and when the tab comes
 * back). When new notifications arrive, the page is refreshed too, so a student's dashboard
 * shows a newly invited exam without a reload.
 */
export function NotificationBell({ unread }: { unread: number }) {
  const router = useRouter();
  const [fromServer, setFromServer] = useState(unread);
  const [count, setCount] = useState(unread);
  // A fresh server render (navigation, refresh) brings a newer count.
  if (fromServer !== unread) {
    setFromServer(unread);
    setCount(unread);
  }

  useEffect(() => {
    let last = unread;
    let stopped = false;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch("/api/notifications/unread", { cache: "no-store" });
        if (!response.ok || stopped) return;
        const { unread: now } = (await response.json()) as { unread: number };
        if (now > last) router.refresh();
        last = now;
        setCount(now);
      } catch {
        // Offline for a moment: try again on the next tick.
      }
    };
    const timer = window.setInterval(() => void check(), POLL_MS);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [unread, router]);

  const label = count === 0 ? "Notifications" : `Notifications, ${count} unread`;
  return (
    <Button asChild variant="ghost" size="icon" className="relative">
      <Link href="/notifications" aria-label={label} title={label}>
        <BellIcon aria-hidden />
        {count > 0 ? (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-primary-foreground tabular-nums"
          >
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}
