import { forwardRef, type ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "lg" | "md" | "sm";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

/** Spec 7 pill buttons: white primary, charcoal (#232326) secondary - visible on cards too. */
export const buttonVariantClasses: Record<ButtonVariant, string> = {
  primary: "bg-white text-bg-base hover:bg-white/90",
  secondary: "bg-bg-raised text-text-primary hover:bg-bg-raised/80",
  ghost: "bg-transparent text-text-primary/80 hover:bg-white/5",
  danger: "bg-danger-surface text-danger hover:bg-danger-surface/80",
};

export const buttonSizeClasses: Record<ButtonSize, string> = {
  lg: "h-[54px] px-6 text-base",
  md: "h-11 px-5 text-sm",
  sm: "h-9 px-4 text-sm",
};

export function buttonClassName(variant: ButtonVariant = "primary", size: ButtonSize = "lg", className = ""): string {
  return `inline-flex items-center justify-center gap-2 rounded-full font-semibold transition motion-reduce:transition-none active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base disabled:pointer-events-none disabled:opacity-50 ${buttonSizeClasses[size]} ${buttonVariantClasses[variant]} ${className}`;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", size = "lg", className = "", type = "button", ...props }, ref) => (
    <button ref={ref} type={type} className={buttonClassName(variant, size, className)} {...props} />
  ),
);

Button.displayName = "Button";
