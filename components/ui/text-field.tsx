import { forwardRef, type InputHTMLAttributes } from "react";

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
};

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(
  ({ label, id, className = "", ...props }, ref) => {
    const inputId = id ?? props.name;
    return (
      <label htmlFor={inputId} className="block space-y-1.5">
        <span className="text-sm text-text-muted">{label}</span>
        <input
          ref={ref}
          id={inputId}
          className={`h-12 w-full rounded-xl border border-white/10 bg-bg-sheet px-4 text-text-primary placeholder:text-text-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-warm ${className}`}
          {...props}
        />
      </label>
    );
  },
);

TextField.displayName = "TextField";
