import Link from "next/link";
import { Chip } from "@/components/ui/chip";
import type { MemberCommunity } from "@/lib/communities/service";

type CommunitySwitcherProps = {
  communities: MemberCommunity[];
  currentSlug?: string;
};

/** Mockup 08 idea: the signed-in member's communities, current one selected. For most members today that's just Faro. */
export function CommunitySwitcher({ communities, currentSlug }: CommunitySwitcherProps) {
  if (communities.length === 0) return null;

  return (
    <nav aria-label="tus comunidades" className="flex gap-2 overflow-x-auto px-5 pt-4 pb-2">
      {communities.map((community) => (
        <Link key={community.id} href={`/c/${community.slug}`}>
          <Chip selected={community.slug === currentSlug}>{community.name}</Chip>
        </Link>
      ))}
      <Link href="/comunidades/nueva">
        <Chip>crear</Chip>
      </Link>
    </nav>
  );
}
