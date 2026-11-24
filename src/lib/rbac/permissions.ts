import type { RoleName } from "@/generated/prisma/enums";

export type { RoleName };

export const ROLES = ["ADMIN", "TEACHER", "STUDENT"] as const satisfies readonly RoleName[];

/**
 * The single source of truth for "which role may do what".
 * Ownership (e.g. "only your own exams") is enforced separately inside each query.
 */
export const PERMISSIONS = {
  "user:manage": ["ADMIN"],
  "subject:manage": ["ADMIN"],
  "settings:manage": ["ADMIN"],
  "audit:read": ["ADMIN"],
  "report:platform": ["ADMIN"],
  "group:manage": ["ADMIN", "TEACHER"],
  "question:read": ["ADMIN", "TEACHER"],
  "question:write": ["TEACHER"],
  "exam:read": ["ADMIN", "TEACHER"],
  "exam:write": ["TEACHER"],
  "result:read": ["ADMIN", "TEACHER"],
  "result:export": ["ADMIN", "TEACHER"],
  "grading:manage": ["TEACHER"],
  "exam:take": ["STUDENT"],
  "result:read_own": ["STUDENT"],
  "profile:manage": ["ADMIN", "TEACHER", "STUDENT"],
} as const satisfies Record<string, readonly RoleName[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: RoleName, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly RoleName[]).includes(role);
}

export function permissionsFor(role: RoleName): Permission[] {
  return (Object.keys(PERMISSIONS) as Permission[]).filter((p) => can(role, p));
}

/** Where each role lands after signing in. */
export const ROLE_HOME: Record<RoleName, string> = {
  ADMIN: "/admin",
  TEACHER: "/teacher",
  STUDENT: "/student",
};

export const ROLE_LABEL: Record<RoleName, string> = {
  ADMIN: "Administrator",
  TEACHER: "Teacher",
  STUDENT: "Student",
};

function matchesSegment(pathname: string, segment: string): boolean {
  return pathname === segment || pathname.startsWith(`${segment}/`);
}

/** The role a URL area belongs to, or null if any signed-in user may open it. */
export function requiredRoleForPath(pathname: string): RoleName | null {
  if (matchesSegment(pathname, "/admin")) return "ADMIN";
  if (matchesSegment(pathname, "/teacher")) return "TEACHER";
  if (matchesSegment(pathname, "/student") || matchesSegment(pathname, "/attempt")) {
    return "STUDENT";
  }
  return null;
}

const SIGNED_IN_ONLY = ["/dashboard", "/profile", "/notifications"];

/** True for every page that requires a signed-in user. */
export function isProtectedPath(pathname: string): boolean {
  return (
    requiredRoleForPath(pathname) !== null ||
    SIGNED_IN_ONLY.some((segment) => matchesSegment(pathname, segment))
  );
}
