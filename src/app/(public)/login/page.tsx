import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard, AuthFormSkeleton } from "@/components/layout/auth-card";
import { LoginForm } from "@/features/auth/components/login-form";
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

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <AuthCard
      title="Sign in"
      description="Welcome back. Sign in to see your exams and results."
      footer={
        <span>
          New here?{" "}
          <Link
            href="/register"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Create a student account
          </Link>
        </span>
      }
    >
      <Suspense fallback={<AuthFormSkeleton />}>
        <LoginFormWithParams searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
