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
 * Sidebar entries per role. Items are added here as each phase ships its pages, so the
 * navigation never links to a page that does not exist yet.
 */
export const NAV_ITEMS: Record<RoleName, NavItem[]> = {
  ADMIN: [
    { href: "/admin", label: "Overview", icon: "dashboard" },
    { href: "/admin/users", label: "Users", icon: "users" },
    { href: "/admin/subjects", label: "Subjects", icon: "subjects" },
    { href: "/admin/groups", label: "Classes", icon: "groups" },
    { href: "/admin/reports", label: "Reports", icon: "reports" },
    { href: "/admin/audit-log", label: "Audit log", icon: "audit" },
    { href: "/admin/settings", label: "Settings", icon: "settings" },
  ],
  TEACHER: [
    { href: "/teacher", label: "Overview", icon: "dashboard" },
    { href: "/teacher/banks", label: "Question banks", icon: "banks" },
    { href: "/teacher/questions", label: "Questions", icon: "questions" },
    { href: "/teacher/exams", label: "Exams", icon: "exams" },
    { href: "/teacher/grading", label: "Grading", icon: "grading" },
    { href: "/teacher/groups", label: "Classes", icon: "groups" },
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
