import { redirect } from "next/navigation";
import { requireUser } from "@/lib/rbac/guards";
import { ROLE_HOME } from "@/lib/rbac/permissions";

/** Role-neutral entry point (the proxy usually redirects before this renders). */
export default async function DashboardRedirectPage() {
  const user = await requireUser();
  redirect(ROLE_HOME[user.role]);
}
