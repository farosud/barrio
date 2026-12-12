import Link from "next/link";
import { redirect } from "next/navigation";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { getMemberCommunities } from "@/lib/communities/service";
import { roleLabel } from "@/lib/communities/role-labels";

// Reads the member's session and communities per request - never prerendered.
export const instant = false;

type CommunityPageProps = {
  params: Promise<{ slug: string }>;
};

// Placeholder landing for a community (mockup 08/ticket 005): the real
// weekly feed is ticket 008. This only proves the switcher routes here and
// shows the member's role.
export default async function CommunityPage({ params }: CommunityPageProps) {
  const { slug } = await params;

  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  if (!authData.user) redirect("/welcome");

  const communities = await getMemberCommunities(supabase);
  const current = communities.find((community) => community.slug === slug);
  if (!current) redirect("/onboarding");

  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={slug} />
      <main className="flex-1 space-y-4 px-5 pt-2 pb-10">
        <header className="space-y-1">
          <p className="font-mono text-xs tracking-widest text-text-muted uppercase">barrio</p>
          <h1 className="text-2xl font-semibold tracking-tight lowercase">{current.name}</h1>
          <p className="text-text-muted">tu rol: {roleLabel(current.role)}</p>
        </header>
        <p className="text-text-primary">
          el feed semanal todavía no está listo. por ahora, podés invitar gente a {current.name}.
        </p>
        <Link href={`/c/${slug}/invites`}>
          <Button type="button" variant="primary" className="w-full">
            ver mis invitaciones
          </Button>
        </Link>
      </main>
    </div>
  );
}
