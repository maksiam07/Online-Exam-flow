import { describe, expect, it } from "vitest";
import { isUndeliverableAddress } from "./deliverability";
import { escapeHtml, passwordResetEmail, verificationEmail } from "./templates";

describe("isUndeliverableAddress", () => {
  it.each([
    ["student@examflow.test", true],
    ["a@example.com", true],
    ["a@mail.example.org", true],
    ["a@foo.invalid", true],
    ["a@localhost", true],
    ["no-at-sign", true],
    ["someone@university.edu", false],
    ["someone@gmail.com", false],
    ["a@testing.com", false],
  ])("%s → %s", (email, expected) => {
    expect(isUndeliverableAddress(email)).toBe(expected);
  });
});

describe("email templates", () => {
  it("escapes HTML special characters", () => {
    expect(escapeHtml(`<script>alert("x")</script> & 'y'`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;",
    );
  });

  it("never injects a user-controlled name as raw HTML", () => {
    const email = verificationEmail({
      name: "<img src=x onerror=alert(1)>",
      url: "https://app.test/verify-email?token=abc",
    });
    expect(email.html).not.toContain("<img src=x");
    expect(email.html).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });

  it("includes the action link in both HTML and plain text", () => {
    const url = "https://app.test/reset-password?token=abc";
    const email = passwordResetEmail({ name: "Ana", url });
    expect(email.text).toContain(url);
    expect(email.html).toContain(url);
    expect(email.subject).toMatch(/reset/i);
  });
});
