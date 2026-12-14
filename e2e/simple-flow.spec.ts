import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { expectNoSeriousA11yViolations } from "./axe";
import { AUTH_FILE, E2E, EXAM_QUESTION_PREFIX, readFixture } from "./fixture";

/**
 * The simple flow: sign-up asks students for their batch; a teacher sees their class and
 * writes a question inside an exam; a student answers a written question with a photo of
 * their paper; the teacher sees that photo when marking. Nobody signed out can load it.
 */
test.describe.configure({ mode: "serial" });

/** A "page of handwriting": white paper with dark lines, generated so no files are needed. */
const paperPhoto = () => {
  const line = (top: number) => ({
    input: {
      create: { width: 900, height: 10, channels: 3 as const, background: "#1f2937" },
    },
    left: 150,
    top,
  });
  return sharp({ create: { width: 1200, height: 1600, channels: 3, background: "#fefce8" } })
    .composite([line(200), line(350), line(500), line(650)])
    .jpeg()
    .toBuffer();
};

let photoSrc = "";

test("sign-up asks students, not teachers, for their batch", async ({ page }) => {
  await page.goto("/register");
  await expect(page.getByRole("radio", { name: /I am a student/ })).toBeChecked();
  await expect(page.getByLabel("Your batch")).toBeVisible();
  await page.getByRole("radio", { name: /I am a teacher/ }).check();
  await expect(page.getByLabel("Your batch")).toBeHidden();
  await expect(page.getByRole("button", { name: "Create teacher account" })).toBeVisible();
});

test.describe("teacher", () => {
  test.use({ storageState: AUTH_FILE.teacher });

  test("sees their class and writes a question inside an exam", async ({ page }) => {
    const { draftExamId } = readFixture();

    await page.goto("/teacher/classes");
    const card = page.getByRole("listitem").filter({ hasText: E2E.subjectCode });
    await card.getByRole("link", { name: "Class details" }).click();
    await expect(page).toHaveURL(/\/teacher\/classes\/[^/]+$/);
    await expect(page.getByText("About this class")).toBeVisible();
    await expectNoSeriousA11yViolations(page, "class details");

    await page.goto(`/teacher/exams/${draftExamId}/edit`);
    await page.getByRole("link", { name: "Add question" }).click();
    await expect(page).toHaveURL(new RegExp(`/teacher/exams/${draftExamId}/questions/new$`));
    await page.getByRole("radio", { name: /Written answer/ }).check();
    const stem = `${EXAM_QUESTION_PREFIX} ${Date.now()}: explain normalisation.`;
    await page.getByLabel("Question text").fill(stem);
    await expectNoSeriousA11yViolations(page, "question inside an exam");
    await page.getByRole("button", { name: "Add to exam" }).click();

    await expect(page).toHaveURL(new RegExp(`/teacher/exams/${draftExamId}/edit$`), {
      timeout: 15_000,
    });
    await expect(page.getByText(stem)).toBeVisible();
  });
});

test.describe("student", () => {
  test.use({ storageState: AUTH_FILE.student });

  test("answers a written question with photos of their paper", async ({ page }) => {
    const { written } = readFixture();

    await page.goto(`/student/exams/${written.examId}`);
    await page.getByRole("button", { name: "Start exam" }).click();
    await page.getByRole("button", { name: "Start now" }).click();
    await expect(page).toHaveURL(/\/attempt\//);
    await expect(page.getByText(written.stem)).toBeVisible();
    await expect(page.getByText("0 of 1 answered")).toBeVisible();

    const input = page.getByLabel("Take or choose photos of your written answer");
    const photo = { name: "page.jpg", mimeType: "image/jpeg", buffer: await paperPhoto() };
    await input.setInputFiles([photo, { ...photo, name: "page-2.jpg" }]);
    await expect(page.getByAltText("Page 2 of your written answer")).toBeVisible({
      timeout: 20_000,
    });
    // A photo alone counts as an answer.
    await expect(page.getByText("1 of 1 answered")).toBeVisible();
    await expectNoSeriousA11yViolations(page, "exam runner with photos");

    // Removing one keeps the other; both survive a reload (stored on the server at once).
    await page.getByRole("button", { name: "Remove page 2" }).click();
    await expect(page.getByAltText("Page 2 of your written answer")).toBeHidden();
    await page.reload();
    const first = page.getByAltText("Page 1 of your written answer");
    await expect(first).toBeVisible();
    await expect(page.getByAltText("Page 2 of your written answer")).toBeHidden();
    photoSrc = (await first.getAttribute("src")) ?? "";
    expect(photoSrc).toMatch(/^\/api\/answer-photos\/[^/]+$/);
    const response = await page.request.get(photoSrc);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/webp");

    // On a phone the runner fits the screen: nothing scrolls sideways or is cut off.
    await page.setViewportSize({ width: 375, height: 812 });
    const reviewButton = page.getByRole("button", { name: /Review and submit/ });
    await reviewButton.scrollIntoViewIfNeeded();
    await expect(reviewButton).toBeInViewport({ ratio: 1 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.setViewportSize({ width: 1280, height: 720 });

    await page.getByRole("button", { name: "Submit", exact: true }).click();
    await page.getByRole("button", { name: "Submit now" }).click();
    await expect(page).toHaveURL(/\/student\/exams\/.+\?submitted=/, { timeout: 30_000 });

    // The written answer waits for the teacher; the photo is part of the result.
    await page
      .getByRole("link", { name: /See your result/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/student\/results\//);
    // Nothing is marked yet: no "0" and no "Not passed", just the wait.
    await expect(page.getByText("Waiting for marking").first()).toBeVisible();
    await expect(page.getByText("Not marked yet").first()).toBeVisible();
    await expect(page.getByText("Not passed")).toBeHidden();
    await expect(page.getByRole("button", { name: /Page 1 of your written answer/ })).toBeVisible();
    await expectNoSeriousA11yViolations(page, "result with photos");
  });
});

test.describe("teacher marks it", () => {
  test.use({ storageState: AUTH_FILE.teacher });

  test("sees the photo in the grading queue", async ({ page }) => {
    const { written } = readFixture();
    await page.goto(`/teacher/grading?exam=${written.examId}`);
    await expect(
      page.getByRole("button", { name: /Page 1 of the student's written answer/ }),
    ).toBeVisible();
    await expectNoSeriousA11yViolations(page, "grading with photos");
    expect((await page.request.get(photoSrc)).status()).toBe(200);

    // Before marking, the results page shows the wait instead of 0 and "Not passed".
    await page.goto(`/teacher/exams/${written.examId}/results`);
    await expect(page.getByText("Not marked yet")).toBeVisible();
    await expect(page.getByText("Waiting for marking", { exact: true })).toBeVisible();
    await expect(page.getByText("Not passed")).toBeHidden();
    await expect(page.getByText("Marked students only; 1 waiting for marking")).toBeVisible();
  });
});

test.describe("admin", () => {
  test.use({ storageState: AUTH_FILE.admin });

  test("form labels stay unique after moving between pages", async ({ page }) => {
    // The list page (with its "New class" form) stays hidden in the DOM after a client-side
    // navigation; the detail form must not reuse its field ids.
    await page.goto("/admin/subjects");
    await page
      .getByRole("link", { name: /CSE-201/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/admin\/subjects\/.+/);
    await expect(page.getByRole("textbox", { name: "Code", exact: true })).toHaveValue("CSE-201");
  });

  test("finds Settings (time zone) in the menu", async ({ page }) => {
    await page.goto("/admin");
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Settings" })
      .click();
    await expect(page).toHaveURL(/\/admin\/settings$/);
    await expect(page.getByLabel("System time zone")).toBeVisible();
  });
});

test("an invited student sees the notification and the exam without reloading", async ({
  browser,
}) => {
  const { invite } = readFixture();
  const student = await browser.newContext({ storageState: AUTH_FILE.student });
  const teacher = await browser.newContext({ storageState: AUTH_FILE.teacher });
  try {
    const home = await student.newPage();
    await home.goto("/student");
    // The header bell (the sidebar has a plain "Notifications" link too).
    const bell = home.locator('a[href="/notifications"][aria-label]');
    const before = Number((await bell.getAttribute("aria-label"))?.match(/(\d+) unread/)?.[1] ?? 0);
    await expect(home.getByRole("link", { name: invite.examTitle })).toBeHidden();

    // The teacher finds the student (who is in no batch) in the picker and invites them.
    const assign = await teacher.newPage();
    await assign.goto(`/teacher/exams/${invite.examId}/assign`);
    await assign.getByLabel("Search students by name, email or batch").fill(E2E.studentEmail);
    const box = assign.getByRole("checkbox", { name: new RegExp(E2E.studentEmail) });
    await expect(box).toHaveAccessibleName(/No batch/);
    await box.check();
    await assign.getByRole("button", { name: /Invite 1 selected student/ }).click();
    await expect(assign.getByText(/Invited 1 student/)).toBeVisible();

    // The open student page notices it by itself (here: when the tab becomes visible again).
    await expect
      .poll(
        async () => {
          await home.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
          return bell.getAttribute("aria-label");
        },
        { timeout: 30_000, intervals: [1_000] },
      )
      .toBe(`Notifications, ${before + 1} unread`);
    await expect(home.getByRole("link", { name: invite.examTitle })).toBeVisible({
      timeout: 15_000,
    });
  } finally {
    await student.close();
    await teacher.close();
  }
});

test("the unread count needs a signed-in user", async ({ playwright, baseURL }) => {
  const anonymous = await playwright.request.newContext({ baseURL });
  expect((await anonymous.get("/api/notifications/unread")).status()).toBe(401);
  await anonymous.dispose();
});

test("signed-out visitors cannot load answer photos", async ({ playwright, baseURL }) => {
  expect(photoSrc).not.toBe("");
  const anonymous = await playwright.request.newContext({ baseURL });
  expect((await anonymous.get(photoSrc)).status()).toBe(401);
  await anonymous.dispose();
});
