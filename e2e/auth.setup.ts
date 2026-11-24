import { expect, test as setup } from "@playwright/test";
import { AUTH_FILE, demoPassword, E2E } from "./fixture";

/** Signs in once per role and saves the session, so specs do not hit the login rate limit. */
const ACCOUNTS = [
  { role: "student", email: E2E.studentEmail, home: /\/student$/ },
  { role: "teacher", email: E2E.teacherEmail, home: /\/teacher$/ },
  { role: "admin", email: E2E.adminEmail, home: /\/admin$/ },
] as const;

for (const account of ACCOUNTS) {
  setup(`sign in as ${account.role}`, async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(account.email);
    await page.getByLabel("Password", { exact: true }).fill(demoPassword());
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page).toHaveURL(account.home);
    await page.context().storageState({ path: AUTH_FILE[account.role] });
  });
}
