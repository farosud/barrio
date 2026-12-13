import Link from "next/link";
import type { ReactNode } from "react";
import { CommunitySwitcher } from "@/components/communities/community-switcher";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { FormError, FormNotice } from "@/components/ui/form-message";
import { getMemberCommunities } from "@/lib/communities/service";
import type { CommunityMemberContext } from "@/lib/events/require-community-member";
import { panelErrorText, panelOkText } from "@/lib/panel/errors";

const SECTIONS = [
  { key: "inicio", label: "inicio", href: "" },
  { key: "reportes", label: "reportes", href: "/reportes" },
  { key: "miembros", label: "miembros", href: "/miembros" },
  { key: "invitaciones", label: "invitaciones", href: "/invitaciones" },
  { key: "ajustes", label: "ajustes", href: "/ajustes" },
] as const;

export type PanelSection = (typeof SECTIONS)[number]["key"];

type PanelShellProps = {
  ctx: CommunityMemberContext;
  active: PanelSection;
  title: string;
  ok?: string;
  error?: string;
  children: ReactNode;
};

/** The frame every panel page shares: switcher, sub-navigation, the ok/error banner and the tab bar. */
export async function PanelShell({ ctx, active, title, ok, error, children }: PanelShellProps) {
  const communities = await getMemberCommunities(ctx.supabase);
  return (
    <div className="flex flex-1 flex-col">
      <CommunitySwitcher communities={communities} currentSlug={ctx.communitySlug} />
      <main className="flex-1 space-y-4 px-5 pt-2 pb-10">
        <header className="space-y-1">
          <p className="font-mono text-xs tracking-widest text-text-muted uppercase">panel · {ctx.communityName}</p>
          <h1 className="text-2xl font-semibold tracking-tight lowercase">{title}</h1>
        </header>
        <nav aria-label="secciones del panel" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {SECTIONS.map((section) =>
            section.key === active ? (
              <span key={section.key} aria-current="page" className="font-semibold text-highlight">
                {section.label}
              </span>
            ) : (
              <Link key={section.key} href={`/c/${ctx.communitySlug}/panel${section.href}`} className="text-text-muted underline">
                {section.label}
              </Link>
            ),
          )}
        </nav>
        <FormNotice message={panelOkText(ok)} />
        <FormError message={panelErrorText(error)} />
        {children}
      </main>
      <MemberTabBar communitySlug={ctx.communitySlug} />
    </div>
  );
}
