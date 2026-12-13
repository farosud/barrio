"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChipInput } from "@/components/ui/chip-checkbox";
import { CopyButton } from "@/components/invites/copy-button";
import { FormError } from "@/components/ui/form-message";
import { TextField } from "@/components/ui/text-field";
import { TOKEN_EXPIRY_CHOICES_DAYS } from "@/lib/agent-tokens/token";
import { createAgentTokenAction, type CreateAgentTokenState } from "@/lib/agent-tokens/actions";

const INITIAL_STATE: CreateAgentTokenState = { status: "idle" };

export function CreateTokenForm() {
  const [state, formAction, pending] = useActionState(createAgentTokenAction, INITIAL_STATE);

  if (state.status === "created") {
    return (
      <Card className="space-y-3 border border-accent-warm/40">
        <p className="text-sm font-semibold">tu token, &quot;{state.token.name}&quot;</p>
        <p className="text-xs text-text-muted">
          copialo ahora - no lo vamos a volver a mostrar. si lo perdés, revocá este y creá uno nuevo.
        </p>
        <p className="break-all rounded-xl bg-bg-sheet px-3 py-2 font-mono text-sm text-text-primary">{state.token.token}</p>
        <CopyButton value={state.token.token} label="copiar token" />
      </Card>
    );
  }

  return (
    <Card className="space-y-3">
      <p className="text-sm font-semibold">crear un token nuevo</p>
      <form action={formAction} className="space-y-3">
        <TextField label="nombre (para reconocerlo después)" name="name" placeholder="ej. claude desktop" required />
        <div className="space-y-1.5">
          <span className="text-sm text-text-muted">expira en</span>
          <div className="flex flex-wrap gap-2">
            {TOKEN_EXPIRY_CHOICES_DAYS.map((days, index) => (
              <ChipInput key={days} type="radio" name="expires_in_days" value={days} label={`${days} días`} defaultChecked={index === 0} />
            ))}
          </div>
        </div>
        <FormError message={state.status === "error" ? state.message : null} />
        <Button type="submit" variant="primary" className="w-full" disabled={pending}>
          {pending ? "creando..." : "crear token"}
        </Button>
      </form>
    </Card>
  );
}
