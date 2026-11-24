import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { AuthCard, AuthFormSkeleton } from "@/components/layout/auth-card";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Choose a new password" };

async function ResetFormWithToken({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const token = firstParam(await searchParams, "token");
  if (!token) {
    return (
      <FormAlert variant="error">
        This page needs the link from your reset email.{" "}
        <Link href="/forgot-password" className="font-medium underline underline-offset-4">
          Request a new link
        </Link>
      </FormAlert>
    );
  }
  return <ResetPasswordForm token={token} />;
}

export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  return (
    <AuthCard
      title="Choose a new password"
      description="The link in your email is valid for one hour."
    >
      <Suspense fallback={<AuthFormSkeleton />}>
        <ResetFormWithToken searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
