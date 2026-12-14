import { redirect } from "next/navigation";
import Link from "next/link";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { OrganizerLinks, organizerRowsFor, YourCommunities } from "@/components/communities/community-links";
import { HostedPlanList } from "@/components/planes/hosted-plan-list";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { HubSection } from "@/components/profile/hub-section";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { CHIP_BASE, CHIP_SELECTED } from "@/components/ui/chip";
import { FormNotice } from "@/components/ui/form-message";
import { FrostedCard } from "@/components/ui/frosted-card";
import { ListRow } from "@/components/ui/list-row";
import { ProgressBar } from "@/components/ui/progress-bar";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/session-user";
import { getMemberCommunities } from "@/lib/communities/service";
import { countPendingApprovals, getPendingApprovalCount } from "@/lib/approvals/pending-count";
import { canApprove } from "@/lib/policy";
import { unreadLabel } from "@/lib/notifications/inbox";
import { getUnreadCount } from "@/lib/notifications/inbox-service";
import { listHostedPlans } from "@/lib/events/hosted";
import { DEFAULT_TIME_ZONE } from "@/lib/time/zone";
import { getProfile, getProfilePrivate } from "@/lib/profile/service";
import { ARCHETYPES } from "@/lib/onboarding/agent-paste";
import { formatSavedHandle, SOCIAL_NETWORKS, type SocialNetwork } from "@/lib/onboarding/social-handles";
import { computeProfileCompletion } from "@/lib/onboarding/completion";
import { buildProfileSummary } from "@/lib/profile/summary";
import { SECTION_PATH } from "@/lib/profile/sections";

// Reads the member's session and saved profile per request - never prerendered.
export const instant = false;

type ProfilePageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

const SAVED_MESSAGE: Record<string, string> = {
  interests: "listo, actualizamos tus intereses.",
  city: "listo, actualizamos dónde andás.",
  availability: "listo, actualizamos cuándo te queda cómodo.",
  basics: "listo, guardamos tus datos.",
  socials: "listo, ya te conocemos un poco más.",
};

/**
 * vos (mockup 14): a short hub, not a form. Who you are and what you like on
 * top, then sections of rows - tu perfil (each edit opens its own screen),
 * tus comunidades, organizar (only with the role), ajustes, salir. Every
 * save still goes through the same profile server actions.
 */
export default async function ProfilePage({ searchParams }: ProfilePageProps) {
  const params = await searchParams;
  const supabase = await createClient();
  const user = await getSessionUser(supabase);

  if (!user) {
    redirect("/welcome");
  }

  // Independent reads go out together. "tus planes" and the pending counts need the member's communities,
  // so they are chained on that read instead of waiting for it in a second step.
  void getPendingApprovalCount(); // the tab bar's dot on "vos": ask now, not when the bar renders
  const communitiesRequest = getMemberCommunities(supabase, user.id);
  const hostedPlansRequest = communitiesRequest.then((list) => (list[0] ? listHostedPlans(supabase, user.id, list[0].id) : null));
  const pendingRequest = communitiesRequest.then((list) =>
    countPendingApprovals(
      supabase,
      list.filter((c) => canApprove(c.role)).map((c) => c.id),
    ),
  );
  const [profile, profilePrivate, communities, unreadCount, hostedPlans, pendingByCommunity] = await Promise.all([
    getProfile(supabase, user.id),
    getProfilePrivate(supabase, user.id),
    communitiesRequest,
    getUnreadCount(),
    hostedPlansRequest,
    pendingRequest,
  ]);
  const communitySlug = communities[0]?.slug ?? null;
  const hostedCommunity = communities[0] ?? null;
  const hostedShown = hostedPlans ? [...hostedPlans.pending, ...hostedPlans.upcoming].slice(0, 5) : [];
  const organizerRows = organizerRowsFor(communities, pendingByCommunity);

  const interests = profile?.interests ?? [];
  const availability = profilePrivate?.availability ?? {};
  const slots = Object.keys(availability).filter((slot) => availability[slot]);
  const handles: Partial<Record<SocialNetwork, string | null>> = {
    x: profilePrivate?.x_handle ?? null,
    github: profilePrivate?.github_handle ?? null,
    linkedin: profilePrivate?.linkedin_handle ?? null,
  };
  const savedHandles = SOCIAL_NETWORKS.filter((network) => handles[network.id]).map((network) =>
    `${network.mark} ${formatSavedHandle(network.id, handles[network.id] as string)}`,
  );
  const completion = computeProfileCompletion({ interests, city: profilePrivate?.city ?? null, availability, handles });

  const archetype = ARCHETYPES.find((a) => a.id === profile?.archetype);
  const summary = buildProfileSummary({
    archetypeLabel: archetype?.label ?? null,
    goalTags: profile?.goal_tags ?? [],
    planGroupSize: profilePrivate?.plan_group_size ?? null,
    planEnergy: profilePrivate?.plan_energy ?? null,
    availability,
  });

  const name = profile?.display_name || "sin nombre todavía";
  const where = [profilePrivate?.city, profilePrivate?.zones?.[0]].filter(Boolean).join(" · ");
  const savedNotice = params.saved ? SAVED_MESSAGE[params.saved] ?? null : null;

  return (
    <div className="flex flex-1 flex-col">
      <main className="flex-1 space-y-8 px-[22px] pt-[max(32px,env(safe-area-inset-top))] pb-8">
        <header className="flex flex-col items-center gap-3 text-center">
          <Avatar name={name} seed={user.id} size={96} />
          <div className="space-y-1">
            <h1 className="text-title-1 lowercase">{name}</h1>
            <p className="text-meta text-text-sub">{where || "sin ciudad todavía"}</p>
          </div>
        </header>

        <FormNotice message={savedNotice} />

        <section aria-labelledby="hub-intereses" className="space-y-3">
          <div className="flex min-h-11 items-center justify-between gap-3">
            <h2 id="hub-intereses" className="text-headline lowercase">
              lo que te gusta
            </h2>
            <Link
              href={SECTION_PATH.intereses}
              className="-mr-2 inline-flex min-h-11 items-center rounded-full px-3 text-[15px] text-text-sub transition-colors hover:text-text-primary focus-visible:ring-2 focus-visible:ring-accent-warm focus-visible:outline-none"
            >
              editar
            </Link>
          </div>
          {interests.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {interests.map((interest) => (
                <span key={interest} className={`${CHIP_BASE} ${CHIP_SELECTED}`}>
                  {interest}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-body text-text-sub">todavía no elegiste nada. tocá «editar» para sumar lo que te gusta hacer.</p>
          )}
        </section>

        {summary ? (
          <FrostedCard className="space-y-1.5">
            <p className="text-headline">tu resumen</p>
            <p className="text-[17px] leading-[1.65]">
              {summary.map((segment, index) => (segment.mark ? <mark key={index}>{segment.text}</mark> : <span key={index}>{segment.text}</span>))}
            </p>
          </FrostedCard>
        ) : null}

        <HubSection title="tu perfil">
          {completion.percent < 100 ? (
            <li className="space-y-2 py-3">
              <div className="flex items-baseline justify-between">
                <p className="text-[15px] font-semibold">perfil completo al {completion.percent}%</p>
                <p className="text-meta text-text-muted">
                  {completion.done} de {completion.total}
                </p>
              </div>
              <ProgressBar value={completion.done} max={completion.total} />
            </li>
          ) : null}
          <li>
            <ListRow href={SECTION_PATH.datos} title="tus datos" meta={profile?.bio || "nombre, bio y qué buscás en barrio"} />
          </li>
          <li>
            <ListRow href={SECTION_PATH.redes} title="tus redes" meta={savedHandles.length > 0 ? savedHandles.join(" · ") : "privadas por defecto"} />
          </li>
          <li>
            <ListRow href={SECTION_PATH.zona} title="dónde andás" meta={where || "elegí tu ciudad"} />
          </li>
          <li>
            <ListRow href={SECTION_PATH.disponibilidad} title="cuándo te queda cómodo" meta={slots.length > 0 ? slots.join(" · ") : "todavía sin elegir"} />
          </li>
          <li>
            <ListRow
              href={SECTION_PATH.privacidad}
              title="qué ven los demás"
              meta={profilePrivate?.scout_suggestions_enabled ? "te pueden sugerir para planes" : "no te sugerimos para planes"}
            />
          </li>
        </HubSection>

        {hostedCommunity && hostedShown.length > 0 ? (
          <section aria-labelledby="hub-planes-que-organizas" className="space-y-3">
            <h2 id="hub-planes-que-organizas" className="text-headline lowercase">
              planes que organizás
            </h2>
            <HostedPlanList communitySlug={hostedCommunity.slug} timeZone={DEFAULT_TIME_ZONE} events={hostedShown} />
            <Link
              href={`/c/${hostedCommunity.slug}/planes/proximos`}
              className="inline-flex min-h-11 items-center text-[15px] font-semibold text-accent-reason underline-offset-4 hover:underline"
            >
              ver todos mis planes →
            </Link>
          </section>
        ) : null}

        {communities.length > 0 ? (
          <HubSection title="tus comunidades">
            <YourCommunities communities={communities} />
            <li>
              <ListRow href="/comunidades/nueva" title="crear una comunidad" />
            </li>
          </HubSection>
        ) : null}

        {organizerRows.length > 0 ? (
          <HubSection title="organizar">
            <OrganizerLinks rows={organizerRows} />
          </HubSection>
        ) : null}

        <HubSection title="ajustes">
          <li>
            <ListRow
              href="/avisos"
              title="avisos"
              meta={unreadCount > 0 ? `tenés ${unreadLabel(unreadCount)}` : "estás al día"}
              trailing={unreadCount > 0 ? <Badge tone="accent">{unreadCount}</Badge> : undefined}
            />
          </li>
          <li>
            <ListRow href="/profile/notifications" title="configurar avisos" meta="en la app, por email y push" />
          </li>
          <li>
            <ListRow href="/profile/calendar" title="tu calendario" meta="link privado para tu agenda" />
          </li>
          <li>
            <ListRow href="/profile/agent-access" title="acceso de agentes" meta="que tu asistente lea tus planes (solo lectura)" />
          </li>
          <li>
            <ListRow href="/profile/ocultos" title="ocultos del feed" />
          </li>
          <li>
            <ListRow href="/profile/blocks" title="personas bloqueadas" />
          </li>
          <li>
            <ListRow href="/profile/reports" title="mis reportes" />
          </li>
          <li>
            <ListRow href="/profile/export" external title="descargar mis datos" />
          </li>
          <li>
            <ListRow href="/ayuda" title="ayuda y emergencias" />
          </li>
          <li>
            <ListRow href="/conducta" title="código de conducta" />
          </li>
        </HubSection>

        <section className="space-y-3">
          <SignOutButton />
          <Link
            href="/profile/eliminar-cuenta"
            className="flex min-h-11 items-center justify-center text-[15px] text-danger underline-offset-4 hover:underline"
          >
            eliminar mi cuenta
          </Link>
        </section>
      </main>

      <MemberTabBar active="perfil" communitySlug={communitySlug} />
    </div>
  );
}
