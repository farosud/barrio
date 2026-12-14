import { forwardRef, type TextareaHTMLAttributes } from "react";
import { FIELD_CLASS, FIELD_LABEL_CLASS } from "./field-styles";

type TextareaFieldProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
};

export const TextareaField = forwardRef<HTMLTextAreaElement, TextareaFieldProps>(
  ({ label, id, className = "", ...props }, ref) => {
    const inputId = id ?? props.name;
    return (
      <label htmlFor={inputId} className="block space-y-1.5">
        <span className={FIELD_LABEL_CLASS}>{label}</span>
        <textarea ref={ref} id={inputId} className={`${FIELD_CLASS} h-auto min-h-[104px] py-3 ${className}`} {...props} />
      </label>
    );
  },
);

TextareaField.displayName = "TextareaField";
