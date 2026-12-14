import type { RoleName } from "@/lib/rbac/permissions";

/** Icon keys are strings so the config can be passed from Server to Client Components. */
export type NavIcon =
  | "dashboard"
  | "users"
  | "subjects"
  | "groups"
  | "reports"
  | "audit"
  | "settings"
  | "questions"
  | "banks"
  | "exams"
  | "grading"
  | "results"
  | "profile"
  | "notifications";

export type NavItem = { href: string; label: string; icon: NavIcon };

/**
 * Sidebar entries per role, kept short on purpose (phase 11, "simple flow"). Question banks,
 * reports and the audit log still exist and open by URL, but are not in the menu. Admins keep
 * Settings (time zone, sign-up, emails).
 * Words: a "class" is a subject (e.g. CSE-301) taught by teachers; a "batch" is a group of students.
 */
export const NAV_ITEMS: Record<RoleName, NavItem[]> = {
  ADMIN: [
    { href: "/admin", label: "Overview", icon: "dashboard" },
    { href: "/admin/users", label: "Users", icon: "users" },
    { href: "/admin/subjects", label: "Classes", icon: "subjects" },
    { href: "/admin/groups", label: "Batches", icon: "groups" },
    { href: "/admin/settings", label: "Settings", icon: "settings" },
  ],
  TEACHER: [
    { href: "/teacher", label: "Overview", icon: "dashboard" },
    { href: "/teacher/classes", label: "My classes", icon: "subjects" },
    { href: "/teacher/exams", label: "Exams", icon: "exams" },
    { href: "/teacher/grading", label: "Grading", icon: "grading" },
  ],
  STUDENT: [
    { href: "/student", label: "My exams", icon: "dashboard" },
    { href: "/student/results", label: "My results", icon: "results" },
  ],
};

export const COMMON_NAV_ITEMS: NavItem[] = [
  { href: "/notifications", label: "Notifications", icon: "notifications" },
  { href: "/profile", label: "Profile", icon: "profile" },
];
