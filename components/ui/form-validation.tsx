"use client";

import { createContext, useContext, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";

type FieldErrors = Record<string, string>;

const FieldErrorsContext = createContext<FieldErrors>({});

/** The current validation message for a named field inside a <ValidatedForm>, if any. */
export function useFieldError(name: string | undefined): string | undefined {
  const errors = useContext(FieldErrorsContext);
  return name ? errors[name] : undefined;
}

export function FieldError({ name }: { name: string }) {
  const message = useFieldError(name);
  if (!message) return null;
  return (
    <p id={`${name}-error`} role="alert" className="text-caption text-danger">
      {message}
    </p>
  );
}

type Validatable = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function isValidatable(el: Element): el is Validatable {
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
}

/** Spanish replacements for the browser's English bubbles ("Fill out this field"). */
export function validationMessage(el: Validatable): string {
  if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) return "marcá esto para seguir.";
  const v = el.validity;
  if (v.valueMissing) return "completá este campo.";
  if (v.typeMismatch) return el.type === "email" ? "ese email no parece válido." : "revisá este campo.";
  if (v.tooShort && !(el instanceof HTMLSelectElement)) return `usá al menos ${el.minLength} caracteres.`;
  if (v.patternMismatch) return el.dataset.patternMessage ?? "revisá el formato.";
  return "revisá este campo.";
}

type ValidatedFormProps = {
  action: (formData: FormData) => void | Promise<void>;
  className?: string;
  children: ReactNode;
};

/**
 * A server-action form that checks required/length/format itself and shows
 * Spanish messages under each field (TextField and <FieldError name> read
 * them), instead of the browser's English bubbles. Once it passes, the form
 * posts to the action as usual; the server still validates everything.
 */
export function ValidatedForm({ action, className, children }: ValidatedFormProps) {
  const [errors, setErrors] = useState<FieldErrors>({});

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const next: FieldErrors = {};
    let first: Validatable | null = null;
    for (const el of Array.from(event.currentTarget.elements)) {
      if (!isValidatable(el) || !el.name || !el.willValidate || el.validity.valid) continue;
      next[el.name] = validationMessage(el);
      first ??= el;
    }
    if (first) {
      event.preventDefault();
      setErrors(next);
      first.focus();
    } else {
      setErrors({});
    }
  }

  function onChange(event: ChangeEvent<HTMLFormElement>) {
    const name = (event.target as Partial<Validatable>).name;
    if (name && errors[name]) {
      setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== name)));
    }
  }

  return (
    <form action={action} noValidate onSubmit={onSubmit} onChange={onChange} className={className}>
      <FieldErrorsContext.Provider value={errors}>{children}</FieldErrorsContext.Provider>
    </form>
  );
}
