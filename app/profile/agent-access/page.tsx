import { redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Card } from "@/components/ui/card";
import { CreateTokenForm } from "@/components/agent-tokens/create-token-form";
import { createClient } from "@/lib/supabase/server";
import { getMemberCommunities } from "@/lib/communities/service";
import { isAgentTokenActive } from "@/lib/agent-tokens/token";
import { listMyAgentTokens } from "@/lib/agent-tokens/service";
import { revokeAgentTokenAction } from "@/lib/agent-tokens/actions";
import { SubmitButton } from "@/components/ui/submit-button";
import { BackBar } from "@/components/ui/page-header";

// Reads the member's session and their own tokens per request - never prerendered.
export const instant = false;

type AgentAccessPageProps = {
  searchParams: Promise<{ error?: string }>;
};

function tokenStatusLabel(token: { revokedAt: string | null; expiresAt: string }): string {
  if (token.revokedAt !== null) return "revocado";
  if (!isAgentTokenActive(token)) return "expirado";
  return "activo";
}

/**
 * Ticket 011: a member creates, lists and revokes their own personal
 * access tokens for the read-only MCP server - see docs/mcp.md for how an
 * MCP client uses one. No OAuth yet (P1); this is the only credential.
 */
export default async function AgentAccessPage({ searchParams }: AgentAccessPageProps) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  const [tokens, communities] = await Promise.all([listMyAgentTokens(supabase), getMemberCommunities(supabase)]);
  const communitySlug = communities[0]?.slug ?? null;

  return (
    <div className="flex flex-1 flex-col">
      <BackBar href={"/profile"} />
      <main className="flex-1 space-y-6 px-[22px] pt-2 pb-6">
        <header className="space-y-1">
          <h1 className="text-title-detail lowercase">tu agente puede leer barrio</h1>
          <p className="text-text-tertiary">
            creá un token para que tu propio asistente (vía MCP) pueda ver tus comunidades, la semana, un evento y tus
            rsvps - nunca puede escribir ni cambiar nada.
          </p>
        </header>

        {error ? (
          <p role="alert" className="rounded-xl bg-warning-surface px-3 py-2 text-secondary text-warning">
            no pudimos completar esa acción. probá de nuevo.
          </p>
        ) : null}

        <CreateTokenForm />

        <div className="space-y-3">
          <p className="text-label">tus tokens</p>
          {tokens.length === 0 ? <EmptyState title="todavía no creaste ningún token." description="un token deja que tu agente lea tus planes. creá uno arriba cuando lo necesites." className="py-6" /> : null}
          {tokens.map((token) => {
            const status = tokenStatusLabel(token);
            return (
              <Card key={token.id} className="space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-label">{token.name}</p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-caption font-medium ${
                      status === "activo" ? "bg-success-surface text-success" : "bg-bg-sheet text-text-tertiary"
                    }`}
                  >
                    {status}
                  </span>
                </div>
                <p className="font-mono text-caption text-text-tertiary">{token.tokenPrefix}…</p>
                <p className="text-caption text-text-tertiary">
                  creado {new Date(token.createdAt).toLocaleDateString("es-AR")} · expira{" "}
                  {new Date(token.expiresAt).toLocaleDateString("es-AR")}
                  {token.lastUsedAt ? ` · usado por última vez ${new Date(token.lastUsedAt).toLocaleDateString("es-AR")}` : ""}
                </p>
                {status === "activo" ? (
                  <form action={revokeAgentTokenAction}>
                    <input type="hidden" name="token_id" value={token.id} />
                    <SubmitButton variant="secondary">
                      revocar
                    </SubmitButton>
                  </form>
                ) : null}
              </Card>
            );
          })}
        </div>
      </main>

      <MemberTabBar active="perfil" communitySlug={communitySlug} />
    </div>
  );
}
