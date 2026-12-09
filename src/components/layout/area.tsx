import type { ReactNode } from "react";
import type { RoleName } from "@/lib/rbac/permissions";

/** Page areas with their own accent colour; the colours live in globals.css ("Area accents"). */
export type AreaName = "public" | "admin" | "teacher" | "student" | "insights" | "exam";

export const ROLE_AREA: Record<RoleName, AreaName> = {
  ADMIN: "admin",
  TEACHER: "teacher",
  STUDENT: "student",
};

/** Marks everything inside as belonging to an area, which sets its accent colour tokens. */
export function Area({
  name,
  className,
  children,
}: {
  name: AreaName;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div data-area={name} className={className}>
      {children}
    </div>
  );
}
