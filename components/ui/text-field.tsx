"use client";

import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { FIELD_CLASS, FIELD_LABEL_CLASS } from "./field-styles";
import { useFieldError } from "./form-validation";

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  /** Helper line under the field (12px muted). */
  hint?: ReactNode;
};

/** A labelled text input. Inside a <ValidatedForm> it also shows that field's Spanish validation message. */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(
  ({ label, hint, id, className = "", ...props }, ref) => {
    const inputId = id ?? props.name;
    const error = useFieldError(props.name);
    return (
      <div className="space-y-1.5">
        <label htmlFor={inputId} className="block space-y-1.5">
          <span className={FIELD_LABEL_CLASS}>{label}</span>
          <input
            ref={ref}
            id={inputId}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${props.name}-error` : undefined}
            className={`${FIELD_CLASS} ${error ? "border-danger focus-visible:border-danger" : ""} ${className}`}
            {...props}
          />
        </label>
        {error ? (
          <p id={`${props.name}-error`} role="alert" className="text-caption text-danger">
            {error}
          </p>
        ) : hint ? (
          <p className="text-caption text-text-tertiary">{hint}</p>
        ) : null}
      </div>
    );
  },
);

TextField.displayName = "TextField";
