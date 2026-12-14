import { redirect } from "next/navigation";
import { getPendingApprovalCount } from "@/lib/approvals/pending-count";
import Link from "next/link";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { HostedPlanList } from "@/components/planes/hosted-plan-list";
import { listHostedPlans } from "@/lib/events/hosted";
import { ChipInput } from "@/components/ui/chip-checkbox";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { ProgressBar } from "@/components/ui/progress-bar";
import { TextField } from "@/components/ui/text-field";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/supabase/session-user";
import { DEFAULT_TIME_ZONE } from "@/lib/time/zone";
import { getMemberCommunities } from "@/lib/communities/service";
import { CommunityLinks } from "@/components/communities/community-links";
import { countPendingApprovals } from "@/lib/approvals/pending-count";
import { canApprove } from "@/lib/policy";
import { unreadLabel } from "@/lib/notifications/inbox";
import { getUnreadCount } from "@/lib/notifications/inbox-service";
import { getProfile, getProfilePrivate } from "@/lib/profile/service";
import {
  updateAvailabilityAction,
  updateBasicsAction,
  updateCityAction,
  updateInterestsAction,
  updateSocialsAction,
  toggleHandleVisibilityAction,
  toggleScoutSuggestionsAction,
} from "@/lib/profile/actions";
import { ARCHETYPES } from "@/lib/onboarding/agent-paste";
import { formatSavedHandle, SOCIAL_NETWORKS, type SocialNetwork } from "@/lib/onboarding/social-handles";
import { AVAILABILITY_SLOTS, CITIES, INTERESTS } from "@/lib/onboarding/taxonomy";
import { computeProfileCompletion } from "@/lib/onboarding/completion";
import { getMyReliability } from "@/lib/reliability/service";
import { RELIABILITY_COPY, reliabilityDetail, reliabilityHeadline } from "@/lib/reliability/copy";
import { SubmitButton } from "@/components/ui/submit-button";
import { PendingSubmit } from "@/components/ui/pending-submit";

// Reads the member's session and saved profile per request - never prerendered.
export const instant = false;

type ProfilePageProps = {
  searchParams: Promise<Record<string, string | undefined>>;
};

const SAVED_COLUMN: Record<SocialNetwork, "linkedin_handle" | "x_handle" | "github_handle"> = {
  linkedin: "linkedin_handle",
  x: "x_handle",
  github: "github_handle",
};

const VISIBLE_COLUMN: Record<SocialNetwork, "linkedin_visible" | "x_visible" | "github_visible"> = {
  linkedin: "linkedin_visible",
  x: "x_visible",
  github: "github_visible",
};

const SAVED_MESSAGE: Record<string, string> = {
  interests: "listo, actualizamos tus intereses.",
  city: "listo, actualizamos dónde andás.",
  availability: "listo, actualizamos cuándo te queda cómodo.",
  basics: "listo, guardamos tus datos.",
  socials: "listo, ya te conocemos un poco más.",
};

export default async function ProfilePage({ searchParams }: ProfilePageProps) {
  const params = await searchParams;
  const supabase = await createClient();
  const user = await getSessionUser(supabase);

  if (!user) {
    redirect("/welcome");
  }

  // Independent reads go out together (they used to run one after the other).
  // The tab bar needs a community to link "semana"/"mis planes"/"proponer"
  // into, but /profile has none in its own URL - use the member's
  // current/first one (communitySlug falls back to "/" when there is none).
  // The unread count is the same cached read the tab bar below uses (ticket 021).
  void getPendingApprovalCount(); // the tab bar's dot on "vos": ask now, not when the bar renders
  const communitiesRequest = getMemberCommunities(supabase, user.id);
  // "tus planes" (host-fix): needs the member's first community, so it is chained on that read.
  const hostedPlansRequest = communitiesRequest.then((list) => (list[0] ? listHostedPlans(supabase, user.id, list[0].id) : null));
  const [profile, profilePrivate, communities, reliability, unreadCount] = await Promise.all([
    getProfile(supabase, user.id),
    getProfilePrivate(supabase, user.id),
    communitiesRequest,
    getMyReliability(supabase),
    getUnreadCount(),
  ]);
  const communitySlug = communities[0]?.slug ?? null;
  const hostedCommunity = communities[0] ?? null;
  const hostedPlans = await hostedPlansRequest;
  const hostedShown = hostedPlans ? [...hostedPlans.pending, ...hostedPlans.upcoming].slice(0, 5) : [];
  const pendingByCommunity = await countPendingApprovals(
    supabase,
    communities.filter((c) => canApprove(c.role)).map((c) => c.id),
  );

  const interests = profile?.interests ?? [];
  const availability = profilePrivate?.availability ?? {};
  const selectedAvailability = new Set(Object.keys(availability).filter((slot) => availability[slot]));
  const handles: Partial<Record<SocialNetwork, string | null>> = {
    x: profilePrivate?.x_handle ?? null,
    github: profilePrivate?.github_handle ?? null,
    linkedin: profilePrivate?.linkedin_handle ?? null,
  };
  const completion = computeProfileCompletion({
    interests,
    city: profilePrivate?.city ?? null,
    availability,
    handles,
  });

  const archetype = ARCHETYPES.find((a) => a.id === profile?.archetype);
  const secondaryArchetype = ARCHETYPES.find((a) => a.id === profile?.secondary_archetype);
  const preferences = profilePrivate?.preferences ?? {};

  const savedNotice = params.saved ? SAVED_MESSAGE[params.saved] ?? null : null;

  return (
    <div className="flex flex-1 flex-col">
      <main className="flex-1 space-y-6 px-[22px] pt-10 pb-6">
        <header className="space-y-1">
          <h1 className="text-title-1 lowercase">
            {profile?.display_name || "sin nombre todavía"}
          </h1>
          <p className="text-text-muted">
            {profilePrivate?.city ?? "sin ciudad"}
            {profilePrivate?.zones?.[0] ? ` · ${profilePrivate.zones[0]}` : ""}
          </p>
        </header>

        <FormNotice message={savedNotice} />

        <CommunityLinks communities={communities} pendingByCommunity={pendingByCommunity} />

        <Card className="space-y-3">
          <div className="flex items-baseline justify-between">
            <p className="text-sm font-semibold">perfil completo al {completion.percent}%</p>
            <p className="text-xs text-text-muted">
              {completion.done} de {completion.total}
            </p>
          </div>
          <ProgressBar value={completion.done} max={completion.total} />
        </Card>

        {hostedCommunity && hostedShown.length > 0 ? (
          <Card className="space-y-3">
            <p className="text-sm font-semibold">planes que organizás</p>
            <HostedPlanList communitySlug={hostedCommunity.slug} timeZone={DEFAULT_TIME_ZONE} events={hostedShown} />
            <Link href={`/c/${hostedCommunity.slug}/planes/proximos`} className="block text-highlight underline">
              ver todos mis planes →
            </Link>
          </Card>
        ) : null}

        {/* Display name, bio and goals (spec section 3.3). */}
        <Card className="space-y-4">
          <p className="text-sm font-semibold">quién sos</p>
          <form action={updateBasicsAction} className="space-y-3">
            <TextField label="nombre" name="display_name" defaultValue={profile?.display_name ?? ""} />
            <TextField label="bio" name="bio" defaultValue={profile?.bio ?? ""} />
            <TextField label="qué buscás en barrio" name="goals" defaultValue={profile?.goals ?? ""} />
            <SubmitButton variant="secondary" className="w-full">
              guardar
            </SubmitButton>
          </form>
        </Card>

        {/* Social handles: chips, add/edit, and the per-network privacy toggle. */}
        <Card className="space-y-4">
          <div>
            <p className="text-sm font-semibold">tus redes</p>
            <p className="text-xs text-text-muted">
              privadas por defecto - activá &quot;visible&quot; para que otros miembros las vean.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {SOCIAL_NETWORKS.filter((network) => handles[network.id]).map((network) => {
              const value = handles[network.id] as string;
              const visible = Boolean(profilePrivate?.[VISIBLE_COLUMN[network.id]]);
              return (
                <div key={network.id} className="flex items-center gap-1.5 rounded-full border border-white/10 bg-bg-card py-1 pr-1.5 pl-3 text-sm">
                  <span>
                    {network.mark} {formatSavedHandle(network.id, value)}
                  </span>
                  <form action={toggleHandleVisibilityAction}>
                    <input type="hidden" name="network" value={network.id} />
                    <input type="hidden" name="visible" value={visible ? "1" : "0"} />
                    <PendingSubmit
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${visible ? "bg-success-surface text-success" : "bg-bg-sheet text-text-muted"}`}
                    >
                      {visible ? "visible" : "privado"}
                    </PendingSubmit>
                  </form>
                </div>
              );
            })}
          </div>

          <form action={updateSocialsAction} className="space-y-3">
            {SOCIAL_NETWORKS.map((network) => {
              const error = params[`${network.id}_error`] ?? null;
              const value = params[network.id] ?? profilePrivate?.[SAVED_COLUMN[network.id]] ?? "";
              return (
                <div key={network.id} className="space-y-1.5">
                  <TextField label={network.label} name={network.id} placeholder={network.placeholder} defaultValue={value} />
                  <FormError message={error} />
                </div>
              );
            })}
            <SubmitButton variant="secondary" className="w-full">
              guardar redes
            </SubmitButton>
          </form>
        </Card>

        {/* "que Barrio me sugiera para planes" - on by default (ticket 004/012). */}
        <Card className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold">
              que barrio me sugiera para planes · {profilePrivate?.scout_suggestions_enabled ? "activado" : "desactivado"}
            </p>
            <p className="text-xs text-text-muted">
              {profilePrivate?.scout_suggestions_enabled
                ? "activado por defecto. si alguien arma un plan para gente como vos, te puede llegar la invitación."
                : "no te vamos a sugerir para planes de otras personas."}
            </p>
          </div>
          <form action={toggleScoutSuggestionsAction}>
            <input type="hidden" name="enabled" value={profilePrivate?.scout_suggestions_enabled ? "1" : "0"} />
            <SubmitButton variant="secondary">
              {profilePrivate?.scout_suggestions_enabled ? "desactivar" : "activar"}
            </SubmitButton>
          </form>
        </Card>

        <Card className="space-y-2" data-testid="reliability-card">
          <p className="text-sm font-semibold">{RELIABILITY_COPY.title}</p>
          <p className={reliability.visible ? "text-2xl font-semibold tracking-tight" : "text-text-muted"}>{reliabilityHeadline(reliability)}</p>
          {reliabilityDetail(reliability) ? <p className="text-text-muted">{reliabilityDetail(reliability)}</p> : null}
          <p className="text-xs text-text-muted">{RELIABILITY_COPY.howItWorks}</p>
          <p className="text-xs text-text-muted">{RELIABILITY_COPY.privateNote}</p>
        </Card>

        {archetype || secondaryArchetype || preferences.modality || preferences.formats?.length ? (
          <Card className="space-y-3">
            <p className="text-sm font-semibold">tu perfil según tu agente</p>
            <div className="flex flex-wrap gap-2">
              {archetype ? <Chip selected>{`arquetipo: ${archetype.label}`}</Chip> : null}
              {secondaryArchetype ? <Chip selected>{`+ ${secondaryArchetype.label}`}</Chip> : null}
              {preferences.groupSize ? <Chip selected>{`grupos: ${preferences.groupSize}`}</Chip> : null}
              {(preferences.formats ?? []).slice(0, 3).map((format) => (
                <Chip key={format} selected>
                  {format}
                </Chip>
              ))}
              {preferences.modality ? <Chip selected>{`modalidad: ${preferences.modality}`}</Chip> : null}
            </div>
          </Card>
        ) : null}

        <Card className="space-y-3">
          <p className="text-sm font-semibold">tus intereses</p>
          <form action={updateInterestsAction} className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {INTERESTS.map((interest) => (
                <ChipInput
                  key={interest}
                  type="checkbox"
                  name="interests"
                  value={interest}
                  label={interest}
                  defaultChecked={interests.includes(interest)}
                />
              ))}
            </div>
            <SubmitButton variant="secondary" className="w-full">
              guardar
            </SubmitButton>
          </form>
        </Card>

        <Card className="space-y-3">
          <p className="text-sm font-semibold">dónde andás</p>
          <form action={updateCityAction} className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {CITIES.map((city) => (
                <ChipInput
                  key={city}
                  type="radio"
                  name="city"
                  value={city}
                  label={city}
                  defaultChecked={profilePrivate?.city === city}
                />
              ))}
            </div>
            <TextField label="barrio (opcional)" name="barrio" defaultValue={profilePrivate?.zones?.[0] ?? ""} />
            <SubmitButton variant="secondary" className="w-full">
              guardar
            </SubmitButton>
          </form>
        </Card>

        {/* Ticket 011: personal access tokens for a member's own MCP agent. */}
        <Card className="space-y-2">
          <p className="text-sm font-semibold">acceso de agentes</p>
          <p className="text-xs text-text-muted">
            dejá que tu propio asistente lea tus planes en barrio (sólo lectura).
          </p>
          <Link href="/profile/agent-access">
            <Button type="button" variant="secondary" className="w-full">
              gestionar tokens
            </Button>
          </Link>
        </Card>

        <Card className="space-y-3">
          <p className="text-sm font-semibold">cuándo te queda cómodo</p>
          <form action={updateAvailabilityAction} className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {AVAILABILITY_SLOTS.map((slot) => (
                <ChipInput
                  key={slot}
                  type="checkbox"
                  name="availability"
                  value={slot}
                  label={slot}
                  defaultChecked={selectedAvailability.has(slot)}
                />
              ))}
            </div>
            <SubmitButton variant="secondary" className="w-full">
              guardar
            </SubmitButton>
          </form>
        </Card>

        {/* Ticket 010: reminders/ICS preferences, calendar feed and safety live under their own screens. */}
        <Card className="space-y-2">
          <p className="text-sm font-semibold">avisos y calendario</p>
          <Link href="/avisos" className="block text-highlight underline">
            {unreadCount > 0 ? `tus avisos (${unreadLabel(unreadCount)}) →` : "tus avisos →"}
          </Link>
          <Link href="/profile/notifications" className="block text-highlight underline">
            configurar avisos (en la app y por email) →
          </Link>
          <Link href="/profile/calendar" className="block text-highlight underline">
            tu calendario (link privado) →
          </Link>
          <Link href="/profile/ocultos" className="block text-highlight underline">
            ocultos del feed
          </Link>
          <Link href="/profile/blocks" className="block text-highlight underline">
            personas bloqueadas →
          </Link>
          <Link href="/profile/reports" className="block text-highlight underline">
            mis reportes →
          </Link>
          <a href="/profile/export" className="block text-highlight underline">
            descargar mis datos →
          </a>
          <Link href="/ayuda" className="block text-highlight underline">
            ayuda y emergencias →
          </Link>
          <Link href="/conducta" className="block text-highlight underline">
            código de conducta →
          </Link>
        </Card>

        <SignOutButton />

        <Link href="/profile/eliminar-cuenta" className="block text-center text-sm text-warning underline">
          eliminar mi cuenta
        </Link>
      </main>

      <MemberTabBar active="perfil" communitySlug={communitySlug} />
    </div>
  );
}
