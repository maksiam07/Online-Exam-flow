import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard, AuthFormSkeleton } from "@/components/layout/auth-card";
import { ResendVerification } from "@/features/auth/components/resend-verification";
import { VerifyEmailPanel } from "@/features/auth/components/verify-email-panel";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Confirm email" };

async function VerifyWithToken({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const token = firstParam(await searchParams, "token");
  return token ? <VerifyEmailPanel token={token} /> : <ResendVerification />;
}

export default function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  return (
    <AuthCard
      title="Confirm your email"
      description="One last step: confirm that this email address belongs to you."
    >
      <Suspense fallback={<AuthFormSkeleton fields={0} />}>
        <VerifyWithToken searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
