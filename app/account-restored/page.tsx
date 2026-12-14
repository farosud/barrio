import { redirect } from "next/navigation";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

// Reads the member's session per request - never prerendered.
export const instant = false;

/**
 * "¡ey! recuperamos tu cuenta" (spec 3.1, P0G-11). Reached only right
 * after a sign-in that found deletion_requested_at set and restored it
 * automatically (lib/auth/service.ts's restoreAccountIfPending, wired
 * into the password sign-in action and the magic-link/OAuth callback) -
 * the restore itself is silent and automatic by design (Emi, 13 Dec
 * 2026), but the member still has to find out, through this one-time
 * screen rather than a toast that could be missed.
 */
export default async function AccountRestoredPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();

  if (!data.user) {
    redirect("/welcome");
  }

  return (
    <AuthShell title="¡ey! recuperamos tu cuenta" subtitle={data.user.email ?? undefined}>
      <p className="text-text-primary">
        habías pedido eliminarla, pero iniciaste sesión antes de que se cumplieran los 14 días - así que la
        restauramos entera, sin que se pierda nada.
      </p>
      <Link href="/" className="block">
        <Button type="button" variant="primary" className="w-full">
          seguir →
        </Button>
      </Link>
    </AuthShell>
  );
}
