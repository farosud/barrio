import { forwardRef, type SelectHTMLAttributes } from "react";
import { FIELD_CLASS } from "./field-styles";

/**
 * A styled native <select>: same box as TextField, custom chevron, and the
 * OS picker on phones. Labels stay with the caller (aria-label or <label>).
 */
export const SELECT_CLASS = `${FIELD_CLASS} appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238b8b92' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")] bg-[length:18px] bg-[right_14px_center] bg-no-repeat pr-10`;

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className = "", ...props }, ref) => (
  <select ref={ref} className={`${SELECT_CLASS} ${className}`} {...props} />
));

Select.displayName = "Select";
