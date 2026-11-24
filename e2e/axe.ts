import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/**
 * Runs axe (WCAG 2.1 A/AA rules) on the current page and fails on serious or critical
 * violations, listing each one with the offending elements.
 */
export async function expectNoSeriousA11yViolations(page: Page, label: string) {
  // Streamed content (including the <title>) must have arrived before the scan.
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveTitle(/\S/);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  const report = serious.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help}\n${v.nodes
        .slice(0, 5)
        .map((n) => `   - ${n.target.join(" ")}: ${n.failureSummary?.split("\n").join(" ")}`)
        .join("\n")}`,
  );
  expect(report, `Accessibility problems on ${label}`).toEqual([]);
}
