import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button-link";
import { Card } from "@/components/ui/card";
import { FormError } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { createClient } from "@/lib/supabase/server";
import { ACCOUNT_DELETION_GRACE_DAYS } from "@/lib/policy";
import { requestAccountDeletionAction } from "@/lib/account/actions";
import { BackBar } from "@/components/ui/page-header";

// Reads the member's session per request - never prerendered.
export const instant = false;

type EliminarCuentaPageProps = {
  searchParams: Promise<{ error?: string }>;
};

/**
 * "eliminar mi cuenta" (spec 3.1, P0G-11). A dedicated route, reached only
 * from a deliberate "eliminar mi cuenta" link on /profile, is step one of
 * the confirm; the button below is step two - the same "real are-you-sure
 * step" shape as the event page's cancel-plan confirmation, just as its
 * own screen instead of an inline <details> (this is a bigger decision
 * than a plan cancellation, and signs the member out right after).
 */
export default async function EliminarCuentaPage({ searchParams }: EliminarCuentaPageProps) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();

  if (!data.user) {
    redirect("/welcome");
  }

  return (
    <div className="flex flex-1 flex-col">
      <BackBar href={"/profile"} />
      <main className="flex-1 space-y-6 px-[22px] pt-2 pb-6">
        <header className="space-y-1">
          <h1 className="text-title lowercase">eliminar mi cuenta</h1>
        </header>

        <FormError message={params.error ? "no pudimos pedir la eliminación. probá de nuevo." : null} />

        <Card className="space-y-3">
          <p className="text-text-primary">
            vamos a dejar tu cuenta marcada para eliminar y te vamos a desconectar. durante los próximos{" "}
            {ACCOUNT_DELETION_GRACE_DAYS} días podés arrepentirte simplemente volviendo a iniciar sesión - vamos a
            restaurar todo tal cual estaba, sin que tengas que hacer nada más.
          </p>
          <p className="text-text-primary">
            si no volvés en ese tiempo, vamos a borrar para siempre tu perfil, tus respuestas de onboarding, el
            resumen de tu agente, tus redes, tus tokens de agente y tus suscripciones de notificaciones push. tus
            rsvps y los planes que organizaste quedan, pero anonimizados - y el texto de tu feedback también se
            borra (las calificaciones agregadas que ve quien organiza no cambian).
          </p>
          <p className="text-secondary text-text-secondary">esto no se puede deshacer una vez pasados los {ACCOUNT_DELETION_GRACE_DAYS} días.</p>
        </Card>

        <div className="space-y-3">
          <ButtonLink href="/profile" variant="primary" className="w-full">
            no, mejor no
          </ButtonLink>
          <form action={requestAccountDeletionAction}>
            <SubmitButton variant="danger" className="w-full" pendingLabel="eliminando...">
              sí, eliminar mi cuenta
            </SubmitButton>
          </form>
        </div>
      </main>
    </div>
  );
}
