import { forwardRef, type SelectHTMLAttributes } from "react";
import { FIELD_CLASS } from "./field-styles";

/**
 * A styled native <select>: same box as TextField, custom chevron, and the
 * OS picker on phones. Labels stay with the caller (aria-label or <label>).
 */
export const SELECT_CLASS = `${FIELD_CLASS} appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20viewBox='0%200%2024%2024'%20fill='none'%20stroke='%238b8b92'%20stroke-width='2'%20stroke-linecap='round'%20stroke-linejoin='round'%3E%3Cpath%20d='m6%209%206%206%206-6'/%3E%3C/svg%3E")] bg-[length:18px] bg-[right_14px_center] bg-no-repeat pr-10`;

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className = "", ...props }, ref) => (
  <select ref={ref} className={`${SELECT_CLASS} ${className}`} {...props} />
));

Select.displayName = "Select";
