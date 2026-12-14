import type { Metadata, Viewport } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import "./globals.css";
import "./polish.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "barrio", template: "%s · barrio" },
  description: "el calendario semanal de tu comunidad",
};

// Ticket 024: app/manifest.ts is linked by Next on its own; this is the
// matching browser chrome color (--bg-base in globals.css).
// viewportFit "cover" is what makes env(safe-area-inset-*) non-zero on iPhone:
// without it the tab bar and sticky buttons never clear the home indicator.
export const viewport: Viewport = {
  themeColor: "#0d0d0f",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es-AR"
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-bg-base text-text-primary font-sans">
        {/* design-02: every screen is a phone-width column (480px), centered; app/polish.css widens it and adds the sidebar at >= 1024px. */}
        <div data-app-column className="mx-auto flex w-full max-w-[480px] flex-1 flex-col">{children}</div>
      </body>
    </html>
  );
}
