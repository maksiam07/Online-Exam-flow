import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard, AuthFormSkeleton } from "@/components/layout/auth-card";
import { LoginForm } from "@/features/auth/components/login-form";
import { getSetting } from "@/features/settings/settings";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Sign in" };

const REASON_NOTICES: Record<string, string> = {
  session_revoked: "Your session has ended. Please sign in again.",
  password_changed: "Your password was changed. Please sign in with the new password.",
  suspended: "This account has been suspended. Contact your administrator.",
  unverified: "Please confirm your email address before signing in.",
};

async function LoginFormWithParams({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const reason = firstParam(params, "reason");
  return (
    <LoginForm
      callbackUrl={firstParam(params, "callbackUrl")}
      notice={reason ? REASON_NOTICES[reason] : undefined}
    />
  );
}

/** Offered only while administrators allow students to create their own accounts. */
async function RegisterLink() {
  await connection();
  if (!(await getSetting("auth.selfRegistration"))) {
    return <span>Need an account? Ask your school&apos;s administrator.</span>;
  }
  return (
    <span>
      New here?{" "}
      <Link
        href="/register"
        className="font-medium text-foreground underline-offset-4 hover:underline"
      >
        Create a student account
      </Link>
    </span>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthCard
      title="Sign in"
      description="Welcome back. Sign in to see your exams and results."
      footer={
        <Suspense fallback={<span aria-hidden>&nbsp;</span>}>
          <RegisterLink />
        </Suspense>
      }
    >
      <Suspense fallback={<AuthFormSkeleton />}>
        <LoginFormWithParams searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
