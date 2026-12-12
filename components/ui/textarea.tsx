import { forwardRef, type TextareaHTMLAttributes } from "react";

type TextareaFieldProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
};

export const TextareaField = forwardRef<HTMLTextAreaElement, TextareaFieldProps>(
  ({ label, id, className = "", ...props }, ref) => {
    const inputId = id ?? props.name;
    return (
      <label htmlFor={inputId} className="block space-y-1.5">
        <span className="text-sm text-text-muted">{label}</span>
        <textarea
          ref={ref}
          id={inputId}
          className={`w-full rounded-xl border border-white/10 bg-bg-sheet px-4 py-3 text-text-primary placeholder:text-text-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-warm ${className}`}
          {...props}
        />
      </label>
    );
  },
);

TextareaField.displayName = "TextareaField";
