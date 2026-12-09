import { expect, test, type Page } from "@playwright/test";
import { expectNoSeriousA11yViolations } from "./axe";
import { AUTH_FILE, E2E, readFixture, type FixtureQuestion } from "./fixture";

/**
 * The core journey: a student takes the E2E exam (with a reload in the middle to prove that
 * autosave and resume work), gets an immediate full-marks result, and the teacher then sees
 * the attempt in results, analytics and the CSV export.
 */
test.describe.configure({ mode: "serial" });

async function answer(page: Page, question: FixtureQuestion) {
  const article = page.locator("article");
  if (question.type === "NUMERIC") {
    await article.getByLabel("Your answer (a number)").fill(question.numericAnswer ?? "");
    return;
  }
  const role = question.type === "MULTIPLE_CHOICE" ? "checkbox" : "radio";
  for (const text of question.correctOptions) {
    await article.getByRole(role, { name: text, exact: true }).check();
  }
}

async function currentQuestion(page: Page, questions: FixtureQuestion[]) {
  const stem = (await page.locator("article p.text-lg").innerText()).trim();
  const question = questions.find((q) => q.stem.trim() === stem);
  expect(question, `Unknown question on screen: ${stem}`).toBeTruthy();
  return question!;
}

/** The question picture is shown, described and actually loaded. */
async function expectPicture(page: Page, alt: string) {
  // Inside the "Enlarge picture: …" button (button children are presentational in ARIA).
  await expect(page.getByRole("button", { name: `Enlarge picture: ${alt}` })).toBeVisible();
  const image = page.locator(`article img[alt="${alt}"]`);
  await expect(image).toBeVisible();
  await expect
    .poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
}

test.describe("student takes an exam", () => {
  test.use({ storageState: AUTH_FILE.student });

  test("start, answer, resume after reload, submit, see the result", async ({ page }) => {
    const fixture = readFixture();

    await page.goto("/student");
    await page.getByRole("link", { name: fixture.examTitle }).click();
    await expect(page.getByRole("heading", { name: fixture.examTitle })).toBeVisible();
    await expectNoSeriousA11yViolations(page, "exam lobby");

    // The question picture cannot be fetched before the exam is started.
    const pictureUrl = `/api/question-images/${fixture.image.id}`;
    expect((await page.request.get(pictureUrl)).status()).toBe(404);

    await page.getByRole("button", { name: "Start exam" }).click();
    await page.getByRole("button", { name: "Start now" }).click();
    await expect(page).toHaveURL(/\/attempt\//);
    await expect(page.getByRole("heading", { name: /Question 1 of/ })).toBeVisible();
    await expectNoSeriousA11yViolations(page, "exam runner");

    // Answer the first question, let autosave run, reload: the answer must still be there.
    const first = await currentQuestion(page, fixture.questions);
    await answer(page, first);
    await expect(page.getByText(/All answers saved|Saved/i).first()).toBeVisible({
      timeout: 15_000,
    });
    await page.reload();
    await expect(page.getByRole("heading", { name: /Question 1 of/ })).toBeVisible();
    if (first.type === "NUMERIC") {
      await expect(page.getByLabel("Your answer (a number)")).toHaveValue(first.numericAnswer!);
    } else {
      const role = first.type === "MULTIPLE_CHOICE" ? "checkbox" : "radio";
      await expect(
        page.getByRole(role, { name: first.correctOptions[0]!, exact: true }),
      ).toBeChecked();
    }

    // Answer the rest, checking the picture where it belongs.
    let sawPicture = first.stem === fixture.image.stem;
    if (sawPicture) await expectPicture(page, fixture.image.alt);
    for (let i = 1; i < fixture.questions.length; i++) {
      await page.getByRole("button", { name: /^Next/ }).click();
      await expect(
        page.getByRole("heading", { name: `Question ${i + 1} of ${fixture.questions.length}` }),
      ).toBeVisible();
      const question = await currentQuestion(page, fixture.questions);
      if (question.stem === fixture.image.stem) {
        await expectPicture(page, fixture.image.alt);
        sawPicture = true;
      }
      await answer(page, question);
    }
    expect(sawPicture, "the question with a picture was shown").toBe(true);
    // Once started, the student may load it.
    const picture = await page.request.get(pictureUrl);
    expect(picture.status()).toBe(200);
    expect(picture.headers()["content-type"]).toBe("image/webp");

    await page.getByRole("button", { name: "Review and submit" }).click();
    await page.getByRole("button", { name: "Submit now" }).click();

    // Back in the lobby with the attempt marked as submitted; results are immediate here.
    await expect(page).toHaveURL(/\/student\/exams\/.+\?submitted=/, { timeout: 30_000 });
    await page
      .getByRole("link", { name: /See your result/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/student\/results\//);
    await expect(page.getByText("100%").first()).toBeVisible();
    await expectNoSeriousA11yViolations(page, "result page");

    // The result slip is a real PDF.
    const resultId = page.url().split("/").pop()!;
    const pdf = await page.request.get(`/api/results/${resultId}/pdf`);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  });
});

test.describe("teacher sees the attempt", () => {
  test.use({ storageState: AUTH_FILE.teacher });

  test("results, attempt review, analytics and CSV export", async ({ page }) => {
    const { examId } = readFixture();

    await page.goto(`/teacher/exams/${examId}/results`);
    const row = page.getByRole("row", { name: /E2E Student/ });
    await expect(row).toBeVisible();
    await expect(row).toContainText("100");
    await expectNoSeriousA11yViolations(page, "teacher results");

    await row.getByRole("link", { name: /Review/ }).click();
    await expect(page.getByRole("heading", { name: /E2E Student — attempt 1/ })).toBeVisible();
    await expectNoSeriousA11yViolations(page, "attempt review");

    await page.goto(`/teacher/exams/${examId}/analytics`);
    await expect(page.getByRole("heading", { name: "Question statistics" })).toBeVisible();
    await expect(page.getByText("Students finished")).toBeVisible();
    await expectNoSeriousA11yViolations(page, "analytics");

    const csv = await page.request.get(`/api/exams/${examId}/results/export?format=csv`);
    expect(csv.status()).toBe(200);
    const text = await csv.text();
    expect(text).toContain(E2E.studentEmail);
    expect(text.split("\r\n")[0]).toContain("Percentage");
  });
});
