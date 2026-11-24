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
  | "profile";

export type NavItem = { href: string; label: string; icon: NavIcon };

/**
 * Sidebar entries per role. Items are added here as each phase ships its pages, so the
 * navigation never links to a page that does not exist yet.
 */
export const NAV_ITEMS: Record<RoleName, NavItem[]> = {
  ADMIN: [{ href: "/admin", label: "Overview", icon: "dashboard" }],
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
  { href: "/profile", label: "Profile", icon: "profile" },
];
