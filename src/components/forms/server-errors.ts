import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import type { ActionResult } from "@/lib/server/action-result";

/** Copies per-field errors returned by a Server Action onto the React Hook Form fields. */
export function applyFieldErrors<T extends FieldValues>(
  result: ActionResult<unknown>,
  setError: UseFormSetError<T>,
): void {
  if (result.ok || !result.fieldErrors) return;
  let focused = false;
  for (const [field, messages] of Object.entries(result.fieldErrors)) {
    if (field === "_form" || messages.length === 0) continue;
    setError(field as Path<T>, { type: "server", message: messages[0] }, { shouldFocus: !focused });
    focused = true;
  }
}
