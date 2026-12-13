import Link from "next/link";
import { AuthError, AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { INVITE_INVALID_MESSAGE } from "@/lib/auth/messages";

// Looks up the invite code live on every request - never prerendered.
export const instant = false;

type InvitePageProps = {
  params: Promise<{ code: string }>;
};

export default async function InvitePage({ params }: InvitePageProps) {
  const { code } = await params;

  const supabase = await createClient();
  const { data } = await supabase.rpc("get_invite_preview", { invite_code: code }).single();
  const preview = data as { is_valid: boolean; community_name: string | null; community_slug: string | null } | null;

  if (!preview?.is_valid) {
    return (
      <AuthShell title="este link no funciona">
        <AuthError message={INVITE_INVALID_MESSAGE} />
        {preview?.community_slug ? (
          <Link href={`/c/${preview.community_slug}/unirme`}>
            <Button type="button" variant="primary" className="w-full">
              pedir entrar a la comunidad
            </Button>
          </Link>
        ) : null}
        <Link href="/welcome">
          <Button type="button" variant="secondary" className="w-full">
            volver
          </Button>
        </Link>
      </AuthShell>
    );
  }

  const inviteQuery = `?invite=${encodeURIComponent(code)}`;

  return (
    <AuthShell title={`te invitaron a ${preview.community_name}`} subtitle="creá tu cuenta para unirte">
      <Link href={`/sign-up${inviteQuery}`}>
        <Button type="button" variant="primary" className="w-full">
          usar email y contraseña
        </Button>
      </Link>
      <Link href={`/welcome${inviteQuery}`}>
        <Button type="button" variant="secondary" className="w-full">
          otras opciones
        </Button>
      </Link>
      <Link href="/conducta" target="_blank" className="block text-center text-sm text-text-muted underline">
        código de conducta
      </Link>
    </AuthShell>
  );
}
