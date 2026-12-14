"use client";

import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { useFieldId } from "@/hooks/use-field-id";
import type { UseFormRegisterReturn } from "react-hook-form";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

type InputProps = Omit<ComponentProps<typeof Input>, "id" | keyof UseFormRegisterReturn>;

type TextFieldProps = InputProps & {
  id: string;
  label: string;
  registration: UseFormRegisterReturn;
  error?: string;
  description?: string;
};

function describedBy(id: string, description?: string, error?: string): string | undefined {
  const ids = [description ? `${id}-description` : null, error ? `${id}-error` : null].filter(
    Boolean,
  );
  return ids.length > 0 ? ids.join(" ") : undefined;
}

/** Label + input + description + error, wired for screen readers (aria-invalid/-describedby). */
export function TextField({
  id,
  label,
  registration,
  error,
  description,
  ...inputProps
}: TextFieldProps) {
  const fieldId = useFieldId()(id);
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={fieldId}>{label}</FieldLabel>
      <Input
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, description, error)}
        {...inputProps}
        {...registration}
      />
      {description ? (
        <FieldDescription id={`${fieldId}-description`}>{description}</FieldDescription>
      ) : null}
      {error ? <FieldError id={`${fieldId}-error`}>{error}</FieldError> : null}
    </Field>
  );
}

/** Password input with an accessible show/hide toggle. */
export function PasswordField({
  id,
  label,
  registration,
  error,
  description,
  ...inputProps
}: TextFieldProps) {
  const [visible, setVisible] = useState(false);
  const fieldId = useFieldId()(id);
  return (
    <Field data-invalid={error ? true : undefined}>
      <FieldLabel htmlFor={fieldId}>{label}</FieldLabel>
      <div className="relative">
        <Input
          id={fieldId}
          type={visible ? "text" : "password"}
          className="pr-10"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(fieldId, description, error)}
          {...inputProps}
          {...registration}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          aria-controls={fieldId}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {visible ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
        </button>
      </div>
      {description ? (
        <FieldDescription id={`${fieldId}-description`}>{description}</FieldDescription>
      ) : null}
      {error ? <FieldError id={`${fieldId}-error`}>{error}</FieldError> : null}
    </Field>
  );
}
