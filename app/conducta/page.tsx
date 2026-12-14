import Link from "next/link";
import { FormError } from "@/components/ui/form-message";
import { createClient } from "@/lib/supabase/server";
import { acceptConductAction } from "@/lib/safety/conduct-actions";
import { CONDUCT_VERSION } from "@/lib/policy";
import { SubmitButton } from "@/components/ui/submit-button";

// Reads the member's own acceptance status per request (when signed in) - never prerendered.
export const instant = false;

type ConductPageProps = {
  searchParams: Promise<{ next?: string; error?: string }>;
};

const ERROR_MESSAGES: Record<string, string> = {
  conduct_not_accepted: "tenés que tildar la casilla para seguir.",
  age_not_confirmed: "tenés que confirmar que sos mayor de 18 años para seguir.",
  conduct_failed: "no pudimos guardarlo. probá de nuevo.",
};

/**
 * Code of conduct (ticket 016, spec section 3.16), linked from sign-up,
 * the invite landing and the profile. Template text invented by us for
 * P0a - no real legal claims. Visitors with no session (reached from
 * sign-up or the invite landing, before an account exists) just read it;
 * a signed-in member who hasn't accepted yet (the retroactive path for
 * anyone who joined before this ticket - new sign-ups accept at sign-up
 * itself, lib/auth/actions.ts) sees the accept form instead.
 */
export default async function ConductPage({ searchParams }: ConductPageProps) {
  const { next, error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();

  let conductAcceptedAt: string | null = null;
  let adultConfirmed = true;
  if (data.user) {
    const { data: userRow } = await supabase
      .from("users")
      .select("conduct_accepted_at, is_adult_confirmed")
      .eq("id", data.user.id)
      .single();
    conductAcceptedAt = (userRow?.conduct_accepted_at as string | null) ?? null;
    adultConfirmed = Boolean(userRow?.is_adult_confirmed);
  }

  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto flex-1 max-w-xl space-y-5 px-5 pt-10 pb-10">
        <header className="space-y-1">
          <p className="font-mono text-xs tracking-widest text-text-muted uppercase">barrio</p>
          <h1 className="text-2xl font-semibold tracking-tight lowercase">código de conducta</h1>
          <p className="text-text-muted">versión {CONDUCT_VERSION} · vale para todas las comunidades de barrio</p>
        </header>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold lowercase">lo que esperamos de vos</h2>
          <ul className="list-disc space-y-1 pl-5 text-text-primary">
            <li>tratá a cada persona con respeto, dentro y fuera de los planes.</li>
            <li>contá quién sos de verdad: tu perfil y tus planes tienen que ser honestos.</li>
            <li>si organizás un plan, cumplí lo que publicaste (horario, lugar, cupo).</li>
            <li>cuidá la privacidad de los demás - no compartas datos de otra persona sin permiso.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold lowercase">lo que no toleramos</h2>
          <ul className="list-disc space-y-1 pl-5 text-text-primary">
            <li>acoso, discriminación o violencia de cualquier tipo.</li>
            <li>spam, publicidad no pedida o planes engañosos.</li>
            <li>poner en riesgo la seguridad de otra persona.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold lowercase">si algo pasa</h2>
          <p className="text-text-primary">
            podés reportar un plan o a una persona desde el plan, la lista de quién va o su perfil. lo que reportás es
            confidencial: solo lo vemos vos y quienes organizan la comunidad. también podés bloquear a alguien en
            cualquier momento desde tu perfil.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold lowercase">consecuencias</h2>
          <p className="text-text-primary">
            quien organiza una comunidad puede revisar un reporte y tomar una medida - desde una charla hasta sacar a
            alguien de la comunidad - según qué tan grave sea.
          </p>
        </section>

        {data.user && (!conductAcceptedAt || !adultConfirmed) ? (
          <form action={acceptConductAction} className="space-y-3 rounded-2xl border border-white/10 p-4">
            <FormError message={error ? ERROR_MESSAGES[error] ?? null : null} />
            {!adultConfirmed ? (
              <label className="flex items-start gap-2 text-sm text-text-primary">
                <input type="checkbox" name="age_confirmed" className="mt-1 size-4" required />
                <span>confirmo que tengo 18 años o más.</span>
              </label>
            ) : null}
            {!conductAcceptedAt ? (
              <label className="flex items-start gap-2 text-sm text-text-primary">
                <input type="checkbox" name="conduct_accepted" className="mt-1 size-4" required />
                <span>leí y acepto el código de conducta.</span>
              </label>
            ) : null}
            <input type="hidden" name="next" value={next ?? "/"} />
            <SubmitButton variant="primary" className="w-full">
              aceptar y continuar
            </SubmitButton>
          </form>
        ) : data.user ? (
          <p className="text-text-muted">ya lo aceptaste.</p>
        ) : (
          <Link href="/welcome" className="block text-sm text-highlight underline">
            volver
          </Link>
        )}
      </main>
    </div>
  );
}
