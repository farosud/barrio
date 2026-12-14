import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button-link";

export const metadata: Metadata = { title: "no encontramos esa página" };

/** Unknown routes, and the places that answer notFound() on purpose (/admin for non-staff, a plan or person that is not there or not yours). Same words for all of them, so nothing leaks. */
export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-7 px-[22px] py-16 text-center">
      <div
        aria-hidden="true"
        className="flex h-24 w-24 items-center justify-center rounded-[28px] bg-gradient-to-br from-[#c2410c] to-[#7c2d12] text-[44px] font-bold text-white shadow-float"
      >
        ?
      </div>
      <div className="space-y-2">
        <h1 className="text-title-1 lowercase">no encontramos esa página</h1>
        <p className="text-body mx-auto max-w-[320px] text-text-sub">el link no existe o no tenés acceso. revisalo, o volvé al inicio.</p>
      </div>
      <ButtonLink href="/" className="w-full max-w-[320px]">
        volver al inicio
      </ButtonLink>
    </main>
  );
}
