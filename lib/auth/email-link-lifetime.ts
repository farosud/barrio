// How long a sign-up code, magic link or password-reset link works. GoTrue has one shared
// expiry for all of them (supabase/config.jsonc auth.email.otp_expiry locally, "Email OTP
// Expiration" on the hosted project: 900 seconds). email-link-lifetime.test.ts fails if the
// config and this number drift apart, so the copy that says "vence en N minutos" stays true.
export const EMAIL_LINK_LIFETIME_MINUTES = 15;
