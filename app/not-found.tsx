import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";

/** Unknown routes, and the places that answer notFound() on purpose (/admin for non-staff, a plan or person that is not there or not yours). Same words for all of them, so nothing leaks. */
export default function NotFound() {
  return (
    <AuthShell title="no encontramos esa página">
      <p className="text-text-primary">el link no existe o no tenés acceso. revisalo, o volvé al inicio.</p>
      <Link href="/" className="block text-center text-sm text-text-muted underline">
        volver al inicio
      </Link>
    </AuthShell>
  );
}
