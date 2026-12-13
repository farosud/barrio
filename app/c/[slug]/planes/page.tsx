import { redirect } from "next/navigation";

// Just a redirect based on the request's own params - never prerendered.
export const instant = false;

type PlanesIndexPageProps = {
  params: Promise<{ slug: string }>;
};

/** "Mis planes" with no sub-tab picked defaults to próximos (ticket 015). */
export default async function PlanesIndexPage({ params }: PlanesIndexPageProps) {
  const { slug } = await params;
  redirect(`/c/${slug}/planes/proximos`);
}
