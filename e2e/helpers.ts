// Shared helpers for the Playwright suite (pnpm test:e2e) - hits the real
// local Supabase stack's Mailpit catcher the same way
// lib/auth/service.integration.test.ts does, since ticket 004's onboarding
// starts only after a member verifies their email.

const MAILPIT_URL = process.env.SUPABASE_MAILPIT_URL;

export function uniqueEmail(label: string): string {
  return `${label}+${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;
}

export async function fetchVerificationCode(email: string): Promise<string> {
  if (!MAILPIT_URL) {
    throw new Error("Missing SUPABASE_MAILPIT_URL - run via `pnpm test:e2e`, not playwright directly.");
  }
  for (let attempt = 0; attempt < 40; attempt++) {
    const res = await fetch(`${MAILPIT_URL}/api/v1/messages?limit=20`);
    const { messages } = (await res.json()) as { messages: { ID: string; To: { Address: string }[] }[] };
    const match = messages.find((m) => m.To.some((to) => to.Address === email));
    if (match) {
      const full = (await fetch(`${MAILPIT_URL}/api/v1/message/${match.ID}`).then((r) => r.json())) as {
        Text: string;
      };
      const code = full.Text.match(/(\d{6})/)?.[1];
      if (code) return code;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No verification email found for ${email}`);
}
