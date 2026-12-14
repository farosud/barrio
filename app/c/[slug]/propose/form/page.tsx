import { ProposeFormScreen } from "@/components/events/propose-form-screen";
import { proponerScrollEnabled } from "@/lib/suggestions/flag";

export const instant = false;

type ProposeFormPageProps = {
  params: Promise<{ slug: string }>;
};

/** The custom propose form ("armar desde cero"), reached from the ideas scroll's +. */
export default async function ProposeFormPage({ params }: ProposeFormPageProps) {
  const { slug } = await params;
  return <ProposeFormScreen slug={slug} backHref={proponerScrollEnabled() ? `/c/${slug}/propose` : `/c/${slug}`} />;
}
