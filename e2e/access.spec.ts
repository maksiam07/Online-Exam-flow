import { expect, test } from "@playwright/test";
import { AUTH_FILE, readFixture } from "./fixture";

/** Authentication and role-based access, checked from the outside like an attacker would. */

test.describe("signed out", () => {
  test("protected pages send you to the login page and remember where you were going", async ({
    page,
  }) => {
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fadmin%2Fusers/);
  });

  test("wrong credentials show an error without revealing whether the account exists", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("nobody-e2e@examflow.test");
    await page.getByLabel("Password", { exact: true }).fill("definitely-not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /email or password/i })).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test("APIs refuse anonymous callers", async ({ request }) => {
    const { examId } = readFixture();
    expect((await request.get(`/api/exams/${examId}/results/export`)).status()).toBe(401);
    expect((await request.get("/api/results/anything/pdf")).status()).toBe(401);
    expect((await request.get("/api/cron/daily")).status()).toBe(401);
  });
});

test.describe("as a student", () => {
  test.use({ storageState: AUTH_FILE.student });

  test("teacher and admin areas redirect to the student's home", async ({ page }) => {
    await page.goto("/teacher/exams");
    await expect(page).toHaveURL(/\/student$/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/student$/);
  });

  test("teacher-only APIs are forbidden", async ({ request }) => {
    const { examId } = readFixture();
    expect((await request.get(`/api/exams/${examId}/results/export`)).status()).toBe(403);
    expect((await request.get(`/api/exams/${examId}/analytics/export`)).status()).toBe(403);
    expect((await request.get("/api/questions/export")).status()).toBe(403);
  });

  test("cross-site writes are rejected (CSRF)", async ({ request }) => {
    const response = await request.post("/api/attempts/any-attempt/answers", {
      headers: { Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site" },
      data: { answers: [] },
    });
    expect(response.status()).toBe(403);
  });
});

test.describe("as a teacher", () => {
  test.use({ storageState: AUTH_FILE.teacher });

  test("the admin area is off limits", async ({ page }) => {
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/teacher$/);
  });
});
