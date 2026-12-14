import Link from "next/link";
import { EmergencyNumbers } from "@/components/safety/emergency-numbers";
import { Card } from "@/components/ui/card";

/**
 * Emergency info (spec 3.16 / screen table "Safety ... emergency info").
 * Static and public on purpose: it has to open for anyone, signed in or not,
 * with no data to load. Linked from the profile and from the "necesito
 * ayuda" screen on a plan.
 */
export default function AyudaPage() {
  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto w-full max-w-xl flex-1 space-y-5 px-5 pt-10 pb-10">
        <header className="space-y-1">
          <p className="font-mono text-xs tracking-widest text-text-muted uppercase">barrio</p>
          <h1 className="text-3xl font-semibold tracking-tight lowercase">ayuda y emergencias</h1>
        </header>

        <EmergencyNumbers />

        <Card className="space-y-2">
          <p className="text-sm font-semibold lowercase">si estás en un plan</p>
          <p className="text-text-primary">
            abrí el plan y tocá &ldquo;necesito ayuda&rdquo;: le avisamos a quien lo organiza desde la app y te mostramos el 911. el
            botón aparece mientras el plan está pasando y solo si dijiste que ibas.
          </p>
        </Card>

        <Card className="space-y-2">
          <p className="text-sm font-semibold lowercase">si algo ya pasó</p>
          <p className="text-text-primary">
            podés reportar un plan o a una persona desde el plan, y bloquear a alguien desde tu perfil. lo que reportás
            es confidencial. más en el{" "}
            <Link href="/conducta" className="text-highlight underline">
              código de conducta
            </Link>
            .
          </p>
        </Card>

        <Card className="space-y-1">
          <p className="text-sm font-semibold lowercase">lo que barrio no hace</p>
          <p className="text-text-primary">
            barrio no llama, no manda mensajes de texto ni emails de emergencia, y no sigue tu ubicación. el aviso a
            quienes organizan llega por la app.
          </p>
        </Card>
      </main>
    </div>
  );
}
