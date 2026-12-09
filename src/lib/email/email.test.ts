import { describe, expect, it } from "vitest";
import { isUndeliverableAddress } from "./deliverability";
import {
  escapeHtml,
  inviteEmail,
  notificationEmail,
  passwordResetEmail,
  verificationEmail,
} from "./templates";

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

  it("shows the logo from the site the email links to, next to the name", () => {
    const email = passwordResetEmail({ name: "Ana", url: "https://exam.example.org/reset?t=1" });
    expect(email.html).toContain('<img src="https://exam.example.org/logo.png" alt=""');
    expect(email.html).toContain(">ExamFlow</span>");
  });

  it("keeps a text-only header when the link is not an absolute web address", () => {
    const email = passwordResetEmail({ name: "Ana", url: "/reset?t=1" });
    expect(email.html).not.toContain("<img");
    expect(email.html).toContain(">ExamFlow</span>");
    expect(verificationEmail({ name: "A", url: "javascript:alert(1)" }).html).not.toContain("<img");
  });
});

describe("notification and invite emails", () => {
  it("escapes the title and every body line and keeps the link", () => {
    const email = notificationEmail({
      name: "Ana",
      title: "New exam: <b>SQL</b>",
      body: "Opens <soon>\n\nCloses later",
      url: "https://app.test/student/exams/1",
      cta: "Open exam",
    });
    expect(email.subject).toBe("New exam: <b>SQL</b>");
    expect(email.html).toContain("New exam: &lt;b&gt;SQL&lt;/b&gt;");
    expect(email.html).toContain('<p style="margin:0 0 8px">Opens &lt;soon&gt;</p>');
    expect(email.html).toContain("Closes later");
    expect(email.text).toContain("Open exam: https://app.test/student/exams/1");
  });

  it("invites with the role, the inviter and the expiry", () => {
    const email = inviteEmail({
      name: "Tom",
      role: "Teacher",
      invitedBy: "Admin <x>",
      url: "https://app.test/reset-password?token=t&invite=1",
      days: 7,
    });
    expect(email.html).toContain("Admin &lt;x&gt;");
    expect(email.text).toContain("Teacher");
    expect(email.text).toContain("7 days");
    expect(email.text).toContain("https://app.test/reset-password?token=t&invite=1");
  });
});
