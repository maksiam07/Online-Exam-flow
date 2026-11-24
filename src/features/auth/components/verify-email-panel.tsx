"use client";

import { BadgeCheckIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { Loader2Icon } from "lucide-react";
import { verifyEmailAction } from "../actions";
import { ResendVerification } from "./resend-verification";

/**
 * Verification is a deliberate button press (a POST), not a side effect of opening the
 * link, so mail scanners that pre-fetch links cannot consume the token.
 */
export function VerifyEmailPanel({ token }: { token: string }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const confirm = () =>
    startTransition(async () => {
      const res = await verifyEmailAction(token);
      setResult(
        res.ok ? { ok: true, message: res.message ?? "" } : { ok: false, message: res.error },
      );
    });

  if (result?.ok) {
    return (
      <div className="flex flex-col items-center gap-4 text-center">
        <BadgeCheckIcon className="size-10 text-primary" aria-hidden />
        <FormAlert variant="success">{result.message}</FormAlert>
        <Button asChild className="w-full">
          <Link href="/login">Sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {result ? <FormAlert variant="error">{result.message}</FormAlert> : null}
      {!result ? (
        <Button onClick={confirm} disabled={pending} aria-busy={pending} className="w-full">
          {pending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
          {pending ? "Confirming…" : "Confirm my email address"}
        </Button>
      ) : (
        <ResendVerification />
      )}
    </div>
  );
}
