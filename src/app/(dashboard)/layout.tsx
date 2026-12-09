import { Suspense } from "react";
import { ROLE_AREA } from "@/components/layout/area";
import { Brand } from "@/components/layout/brand";
import { MobileNav } from "@/components/layout/mobile-nav";
import { COMMON_NAV_ITEMS, NAV_ITEMS } from "@/components/layout/nav-config";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { UserMenu } from "@/components/layout/user-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { countUnreadNotifications } from "@/features/notifications/queries";
import { getCurrentUser } from "@/lib/rbac/guards";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/rbac/permissions";

/*
 * The frame (sidebar, header) is static and prerendered. Everything that depends on the
 * signed-in user reads the session inside its own <Suspense> boundary, as Cache Components
 * requires; getCurrentUser() is request-cached, so the session is read only once.
 */

async function DesktopNav() {
  const user = await getCurrentUser();
  if (!user) return null;
  // The role's area also colours shared pages (profile, notifications) through the frame.
  return (
    <div data-area={ROLE_AREA[user.role]} className="contents">
      <SidebarNav items={NAV_ITEMS[user.role]} secondary={COMMON_NAV_ITEMS} />
    </div>
  );
}

async function MobileNavForUser() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <MobileNav
      items={NAV_ITEMS[user.role]}
      secondary={COMMON_NAV_ITEMS}
      home={ROLE_HOME[user.role]}
      area={ROLE_AREA[user.role]}
    />
  );
}

async function UserMenuForUser() {
  const user = await getCurrentUser();
  if (!user) return null;
  return <UserMenu name={user.name} email={user.email} roleLabel={ROLE_LABEL[user.role]} />;
}

async function NotificationBellForUser() {
  const user = await getCurrentUser();
  if (!user) return null;
  return <NotificationBell unread={await countUnreadNotifications(user.id)} />;
}

function NavSkeleton() {
  return (
    <div className="flex flex-col gap-2 p-3" aria-hidden>
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-frame: the sidebar and header take the accent of the area shown inside (globals.css).
    <div data-frame className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r bg-sidebar [background-image:linear-gradient(180deg,var(--area-tint),transparent_16rem)] md:flex">
        <div className="flex h-16 items-center border-b px-5">
          <Brand href="/dashboard" />
        </div>
        <Suspense fallback={<NavSkeleton />}>
          <DesktopNav />
        </Suspense>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur supports-backdrop-filter:bg-background/80 md:px-10">
          <span
            aria-hidden
            className="absolute inset-x-0 top-0 h-[3px] [background-image:var(--area-gradient)]"
          />
          <Suspense fallback={<Skeleton className="size-9 md:hidden" />}>
            <MobileNavForUser />
          </Suspense>
          <Brand href="/dashboard" className="md:hidden" />
          <div className="flex-1" />
          <Suspense fallback={<Skeleton className="size-9" />}>
            <NotificationBellForUser />
          </Suspense>
          <Suspense fallback={<Skeleton className="h-9 w-36" />}>
            <UserMenuForUser />
          </Suspense>
        </header>
        <main
          id="main"
          data-scope
          className="flex-1 [background-image:var(--area-wash)] bg-no-repeat px-4 py-8 md:px-10 md:py-10"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
