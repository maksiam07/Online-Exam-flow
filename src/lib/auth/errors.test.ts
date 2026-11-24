import { describe, expect, it } from "vitest";
import { InvalidCredentialsError, LOGIN_ERROR_MESSAGES, loginErrorMessage } from "./errors";

describe("login error messages", () => {
  it("never distinguishes an unknown email from a wrong password", () => {
    expect(new InvalidCredentialsError().code).toBe("invalid_credentials");
    expect(loginErrorMessage("invalid_credentials")).toBe("Incorrect email or password.");
  });

  it("falls back to the generic message for unknown codes", () => {
    expect(loginErrorMessage(undefined)).toBe(LOGIN_ERROR_MESSAGES.invalid_credentials);
    expect(loginErrorMessage("credentials")).toBe(LOGIN_ERROR_MESSAGES.invalid_credentials);
  });
});
