import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { AuthCard } from "@/components/layout/auth-card";
import { Skeleton } from "@/components/ui/skeleton";
import { RegisterForm } from "@/features/auth/components/register-form";
import { getSetting } from "@/features/settings/settings";

export const metadata: Metadata = { title: "Create account" };

/** The form, or a notice when an administrator has turned self-registration off. */
async function RegistrationGate() {
  await connection();
  if (!(await getSetting("auth.selfRegistration"))) {
    return (
      <FormAlert variant="error">
        Self-registration is turned off. Ask your school&apos;s administrator for an account.
      </FormAlert>
    );
  }
  return <RegisterForm consoleEmail={(process.env.EMAIL_PROVIDER ?? "console") === "console"} />;
}

export default function RegisterPage() {
  return (
    <AuthCard
      title="Create your student account"
      description="Teachers and administrators receive their accounts from the school."
      footer={
        <span>
          Already registered?{" "}
          <Link
            href="/login"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </span>
      }
    >
      <Suspense fallback={<Skeleton className="h-72 w-full" />}>
        <RegistrationGate />
      </Suspense>
    </AuthCard>
  );
}
