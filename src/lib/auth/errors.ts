import { CredentialsSignin } from "next-auth";

/**
 * Login failure reasons surfaced to the user. Codes end up in URLs, so they never
 * distinguish "unknown email" from "wrong password".
 */
export class InvalidCredentialsError extends CredentialsSignin {
  override code = "invalid_credentials";
}
export class EmailNotVerifiedError extends CredentialsSignin {
  override code = "email_not_verified";
}
export class AccountSuspendedError extends CredentialsSignin {
  override code = "account_suspended";
}
export class LoginRateLimitedError extends CredentialsSignin {
  override code = "rate_limited";
}

export const LOGIN_ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: "Incorrect email or password.",
  email_not_verified: "Please confirm your email address first. We can send you a new link.",
  account_suspended: "This account has been suspended. Contact your administrator.",
  rate_limited: "Too many sign-in attempts. Please wait a few minutes and try again.",
};

export function loginErrorMessage(code: string | undefined): string {
  return (code && LOGIN_ERROR_MESSAGES[code]) || LOGIN_ERROR_MESSAGES.invalid_credentials!;
}
