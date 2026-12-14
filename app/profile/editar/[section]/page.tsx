import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { Card } from "@/components/ui/card";
import { ChipInput } from "@/components/ui/chip-checkbox";
import { FormError } from "@/components/ui/form-message";
import { ListRow } from "@/components/ui/list-row";
import { PageHeader } from "@/components/ui/page-header";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextareaField } from "@/components/ui/textarea";
import { TextField } from "@/components/ui/text-field";
import { Toggle } from "@/components/ui/toggle";
import { getMemberCommunities } from "@/lib/communities/service";
import { createClient } from "@/lib/supabase/server";
import { getProfile, getProfilePrivate } from "@/lib/profile/service";
import {
  toggleHandleVisibilityAction,
  toggleScoutSuggestionsAction,
  updateAvailabilityAction,
  updateBasicsAction,
  updateCityAction,
  updateInterestsAction,
  updateSocialsAction,
} from "@/lib/profile/actions";
import { formatSavedHandle, SOCIAL_NETWORKS, type SocialNetwork } from "@/lib/onboarding/social-handles";
import { AVAILABILITY_SLOTS, CITIES, INTERESTS } from "@/lib/onboarding/taxonomy";
import { getMyReliability } from "@/lib/reliability/service";
import { RELIABILITY_COPY, reliabilityDetail, reliabilityHeadline } from "@/lib/reliability/copy";
import { isProfileSection, type ProfileSection } from "@/lib/profile/sections";

// Reads the member's session and saved profile per request - never prerendered.
export const instant = false;

type EditPageProps = {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
};

const TITLES: Record<ProfileSection, string> = {
  datos: "tus datos",
  redes: "tus redes",
  intereses: "lo que te gusta",
  zona: "dónde andás",
  disponibilidad: "cuándo te queda cómodo",
  privacidad: "qué ven los demás",
};

const SUBTITLES: Record<ProfileSection, string> = {
  datos: "así te ven en los planes.",
  redes: "privadas por defecto: activá «visible» para que otros miembros las vean.",
  intereses: "con esto armamos tus sugerencias, y siempre te decimos por qué.",
  zona: "para mostrarte planes cerca. el barrio es opcional.",
  disponibilidad: "no te mandamos planes a horarios que no podés.",
  privacidad: "qué le contamos a los demás y cómo te sugerimos.",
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

/** /profile/editar/[section]: one small screen per part of the profile, each reusing its existing server action. */
export default async function ProfileEditPage({ params, searchParams }: EditPageProps) {
  const { section } = await params;
  if (!isProfileSection(section)) notFound();
  const query = await searchParams;

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/welcome");

  const [profile, profilePrivate, communities] = await Promise.all([
    getProfile(supabase, data.user.id),
    getProfilePrivate(supabase, data.user.id),
    getMemberCommunities(supabase, data.user.id),
  ]);

  let body: ReactNode;

  if (section === "datos") {
    body = (
      <form action={updateBasicsAction} className="space-y-4">
        <TextField label="nombre" name="display_name" defaultValue={profile?.display_name ?? ""} autoComplete="nickname" />
        <TextareaField label="bio" name="bio" rows={3} defaultValue={profile?.bio ?? ""} />
        <TextField label="qué buscás en barrio" name="goals" defaultValue={profile?.goals ?? ""} />
        <SubmitButton variant="primary" className="w-full" pendingLabel="guardando...">
          guardar
        </SubmitButton>
      </form>
    );
  } else if (section === "redes") {
    const handles = SOCIAL_NETWORKS.filter((network) => profilePrivate?.[SAVED_COLUMN[network.id]]);
    body = (
      <div className="space-y-8">
        {handles.length > 0 ? (
          <ul className="divide-y divide-line">
            {handles.map((network) => {
              const value = profilePrivate?.[SAVED_COLUMN[network.id]] as string;
              const visible = Boolean(profilePrivate?.[VISIBLE_COLUMN[network.id]]);
              return (
                <li key={network.id}>
                  <form action={toggleHandleVisibilityAction}>
                    <input type="hidden" name="network" value={network.id} />
                    <input type="hidden" name="visible" value={visible ? "1" : "0"} />
                    <ListRow
                      title={`${network.mark} ${formatSavedHandle(network.id, value)}`}
                      meta={visible ? "visible para otros miembros" : "privado: solo vos lo ves"}
                      trailing={<Toggle checked={visible} label={`${network.label}, visible para otros miembros`} />}
                    />
                  </form>
                </li>
              );
            })}
          </ul>
        ) : null}
        <form action={updateSocialsAction} className="space-y-4">
          {SOCIAL_NETWORKS.map((network) => {
            const error = query[`${network.id}_error`] ?? null;
            const value = query[network.id] ?? profilePrivate?.[SAVED_COLUMN[network.id]] ?? "";
            return (
              <div key={network.id} className="space-y-1.5">
                <TextField label={network.label} name={network.id} placeholder={network.placeholder} defaultValue={value} />
                <FormError message={error} />
              </div>
            );
          })}
          <SubmitButton variant="primary" className="w-full" pendingLabel="guardando...">
            guardar redes
          </SubmitButton>
        </form>
      </div>
    );
  } else if (section === "intereses") {
    const selected = new Set(profile?.interests ?? []);
    body = (
      <form action={updateInterestsAction} className="space-y-6">
        <div className="flex flex-wrap gap-2.5">
          {INTERESTS.map((interest) => (
            <ChipInput key={interest} type="checkbox" name="interests" value={interest} label={interest} defaultChecked={selected.has(interest)} />
          ))}
        </div>
        <SubmitButton variant="primary" className="w-full" pendingLabel="guardando...">
          guardar
        </SubmitButton>
      </form>
    );
  } else if (section === "zona") {
    body = (
      <form action={updateCityAction} className="space-y-6">
        <div className="flex flex-wrap gap-2.5">
          {CITIES.map((city) => (
            <ChipInput key={city} type="radio" name="city" value={city} label={city} defaultChecked={profilePrivate?.city === city} />
          ))}
        </div>
        <TextField label="barrio (opcional)" name="barrio" defaultValue={profilePrivate?.zones?.[0] ?? ""} />
        <SubmitButton variant="primary" className="w-full" pendingLabel="guardando...">
          guardar
        </SubmitButton>
      </form>
    );
  } else if (section === "disponibilidad") {
    const availability = profilePrivate?.availability ?? {};
    const selected = new Set(Object.keys(availability).filter((slot) => availability[slot]));
    body = (
      <form action={updateAvailabilityAction} className="space-y-6">
        <div className="flex flex-wrap gap-2.5">
          {AVAILABILITY_SLOTS.map((slot) => (
            <ChipInput key={slot} type="checkbox" name="availability" value={slot} label={slot} defaultChecked={selected.has(slot)} />
          ))}
        </div>
        <SubmitButton variant="primary" className="w-full" pendingLabel="guardando...">
          guardar
        </SubmitButton>
      </form>
    );
  } else {
    const reliability = await getMyReliability(supabase);
    const enabled = Boolean(profilePrivate?.scout_suggestions_enabled);
    body = (
      <div className="space-y-8">
        <form action={toggleScoutSuggestionsAction}>
          <input type="hidden" name="enabled" value={enabled ? "1" : "0"} />
          <ListRow
            title="que barrio me sugiera para planes"
            meta={
              enabled
                ? "si alguien arma un plan para gente como vos, te puede llegar la invitación."
                : "no te vamos a sugerir para planes de otras personas."
            }
            trailing={<Toggle checked={enabled} label="que barrio me sugiera para planes" />}
          />
        </form>
        <Card className="space-y-2" data-testid="reliability-card">
          <p className="text-heading">{RELIABILITY_COPY.title}</p>
          <p className={reliability.visible ? "text-title-detail" : "text-body text-text-secondary"}>{reliabilityHeadline(reliability)}</p>
          {reliabilityDetail(reliability) ? <p className="text-body text-text-secondary">{reliabilityDetail(reliability)}</p> : null}
          <p className="text-caption text-text-tertiary">{RELIABILITY_COPY.howItWorks}</p>
          <p className="text-caption text-text-tertiary">{RELIABILITY_COPY.privateNote}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <main className="flex-1 space-y-8 px-[22px] pt-[max(12px,env(safe-area-inset-top))] pb-8">
        <PageHeader title={TITLES[section]} subtitle={SUBTITLES[section]} backHref="/profile" />
        {body}
      </main>
      <MemberTabBar active="perfil" communitySlug={communities[0]?.slug ?? null} />
    </div>
  );
}
