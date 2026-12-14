import type { ReactNode } from "react";
import { MemberTabBar } from "@/components/notifications/member-tab-bar";
import { FormNotice, FormToastError } from "@/components/ui/form-message";
import { BackBar } from "@/components/ui/page-header";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { CommunityMemberContext } from "@/lib/events/require-community-member";
import { panelErrorText, panelOkText } from "@/lib/panel/errors";
import { canApprove } from "@/lib/policy";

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

/**
 * Every organizer tool in one horizontally scrolling switch (testers: the
 * queue, join requests and tandas weren't reachable from the panel).
 */
function panelItems(ctx: CommunityMemberContext) {
  const base = `/c/${ctx.communitySlug}`;
  const items = SECTIONS.map((section) => ({ key: section.key as string, label: section.label as string, href: `${base}/panel${section.href}` }));
  if (canApprove(ctx.role)) {
    items.splice(1, 0, { key: "aprobar", label: "aprobar", href: `${base}/queue` }, { key: "solicitudes", label: "solicitudes", href: `${base}/solicitudes` });
  }
  if (ctx.role === "admin") items.splice(items.length - 1, 0, { key: "tandas", label: "tandas", href: `${base}/tandas` });
  return items;
}

/** The frame every panel page shares: back to vos, title, section switch, the ok/error banner and the tab bar. */
export async function PanelShell({ ctx, active, title, ok, error, children }: PanelShellProps) {
  return (
    <div className="flex flex-1 flex-col">
      <BackBar href="/profile" />
      <main className="flex-1 space-y-5 px-[22px] pt-2 pb-10">
        <header className="space-y-1.5">
          <h1 className="text-title lowercase">{title === "panel" ? `panel de ${ctx.communityName}` : title}</h1>
          {title === "panel" ? null : <p className="text-caption text-text-tertiary lowercase">panel de {ctx.communityName}</p>}
        </header>
        <SegmentedControl
          label="secciones del panel"
          active={active}
          items={panelItems(ctx)}
        />
        <FormNotice message={panelOkText(ok)} />
        <FormToastError message={panelErrorText(error)} />
        {children}
      </main>
      <MemberTabBar communitySlug={ctx.communitySlug} />
    </div>
  );
}
