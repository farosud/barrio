import { forwardRef, type ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "tertiary" | "danger";
export type ButtonSize = "lg" | "md" | "sm";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

/**
 * Button hierarchy (docs/design-spec): ONE solid-white primary per screen area; secondary is an outlined pill;
 * tertiary is a text link with a 44px hit area; danger is a tinted pill for destructive actions.
 */
export const buttonVariantClasses: Record<ButtonVariant, string> = {
  primary: "bg-white text-bg-base hover:bg-white/90",
  secondary: "border border-white/25 bg-transparent text-text-primary hover:bg-white/6",
  tertiary: "min-h-11 bg-transparent text-text-secondary hover:bg-white/5 hover:text-text-primary",
  danger: "bg-danger-surface text-danger hover:bg-danger-surface/80",
};

export const buttonSizeClasses: Record<ButtonSize, string> = {
  lg: "h-[54px] px-6 text-button",
  md: "h-11 px-5 text-button-sm",
  sm: "h-9 px-4 text-button-sm",
};

export function buttonClassName(variant: ButtonVariant = "primary", size: ButtonSize = "lg", className = ""): string {
  return `inline-flex items-center justify-center gap-2 rounded-full transition motion-reduce:transition-none active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base disabled:pointer-events-none disabled:opacity-50 ${buttonSizeClasses[size]} ${buttonVariantClasses[variant]} ${className}`;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = "primary", size = "lg", className = "", type = "button", ...props }, ref) => (
    <button ref={ref} type={type} className={buttonClassName(variant, size, className)} {...props} />
  ),
);

Button.displayName = "Button";
