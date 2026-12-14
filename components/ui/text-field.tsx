import { forwardRef, type InputHTMLAttributes } from "react";
import { FIELD_CLASS, FIELD_LABEL_CLASS } from "./field-styles";

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
};

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(
  ({ label, id, className = "", ...props }, ref) => {
    const inputId = id ?? props.name;
    return (
      <label htmlFor={inputId} className="block space-y-1.5">
        <span className={FIELD_LABEL_CLASS}>{label}</span>
        <input ref={ref} id={inputId} className={`${FIELD_CLASS} ${className}`} {...props} />
      </label>
    );
  },
);

TextField.displayName = "TextField";
