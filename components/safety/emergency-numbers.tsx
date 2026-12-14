import { Card } from "@/components/ui/card";

/**
 * The emergency number, shown first on every help screen (spec 3.16: the
 * "necesito ayuda" button "shows 911"). The tap-to-call link is the member
 * using their own phone; Barrio itself never calls or texts anyone.
 */
export function EmergencyNumbers() {
  return (
    <Card className="space-y-2 border border-warning/40" data-testid="emergency-911">
      <p className="text-sm font-semibold lowercase">emergencia</p>
      <p className="text-4xl font-semibold tracking-tight">911</p>
      <p className="text-sm text-text-primary/80">
        policía, ambulancia y bomberos en todo el país. si hay peligro o alguien está herido, llamá primero al 911.
      </p>
      <a href="tel:911" className="block text-highlight underline">
        llamar al 911 →
      </a>
    </Card>
  );
}
