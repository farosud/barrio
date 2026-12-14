import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "solicitudes" };

export default function Layout({ children }: { children: ReactNode }) {
  return <div data-wide className="contents">{children}</div>;
}
