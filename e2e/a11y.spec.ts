import { expect, test, type Page } from "@playwright/test";
import { expectNoSeriousA11yViolations } from "./axe";
import { AUTH_FILE } from "./fixture";

/**
 * Automated accessibility checks (axe, WCAG 2.1 AA) on the main pages of every role, at desktop
 * and phone widths. The exam runner, results and analytics are checked in exam-flow.spec.ts.
 */
const PUBLIC = ["/", "/login", "/register", "/forgot-password"];
const STUDENT = ["/student", "/student/results", "/notifications", "/profile"];
const TEACHER = [
  "/teacher",
  "/teacher/banks",
  "/teacher/questions",
  "/teacher/questions/new",
  "/teacher/exams",
  "/teacher/grading",
  "/teacher/groups",
];
const ADMIN = [
  "/admin",
  "/admin/users",
  "/admin/users/new",
  "/admin/subjects",
  "/admin/groups",
  "/admin/reports",
  "/admin/audit-log",
  "/admin/settings",
];

async function check(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response?.status(), `${path} status`).toBeLessThan(400);
  await page.waitForLoadState("networkidle");
  await expect(page.locator("main").first()).toBeVisible();
  await expectNoSeriousA11yViolations(page, path);
}

test.describe("public pages", () => {
  for (const path of PUBLIC) test(path, async ({ page }) => check(page, path));
});

test.describe("student pages", () => {
  test.use({ storageState: AUTH_FILE.student });
  for (const path of STUDENT) test(path, async ({ page }) => check(page, path));
});

test.describe("teacher pages", () => {
  test.use({ storageState: AUTH_FILE.teacher });
  for (const path of TEACHER) test(path, async ({ page }) => check(page, path));
});

test.describe("admin pages", () => {
  test.use({ storageState: AUTH_FILE.admin });
  for (const path of ADMIN) test(path, async ({ page }) => check(page, path));
});

test.describe("phone width", () => {
  test.use({ storageState: AUTH_FILE.student, viewport: { width: 375, height: 740 } });

  test("student home has no horizontal scrolling", async ({ page }) => {
    await check(page, "/student");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
