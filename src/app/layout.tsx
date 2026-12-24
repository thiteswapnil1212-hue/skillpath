import type { Metadata } from "next";
import { SiteHeader } from "@/components/layout/site-header";
import { PageTransition } from "@/components/layout/page-transition";
import { OfflineSupport } from "@/components/layout/offline-support";
import Link from "next/link";
import "./globals.css";

const SITE_URL = "https://skillpath-rose.vercel.app";
const SITE_DESCRIPTION = "SkillPath is an adaptive coding practice path: 30 missions across 6 concepts in Python, JavaScript, and TypeScript, with hidden tests, explain-your-solution viva questions, and a notes-grounded study mentor. Try the demo without an account.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "SkillPath — Learn with direction.", template: "%s | SkillPath" },
  description: SITE_DESCRIPTION,
  applicationName: "SkillPath",
  keywords: ["coding practice", "learn programming", "Python practice", "JavaScript practice", "adaptive learning", "coding missions"],
  openGraph: {
    type: "website",
    siteName: "SkillPath",
    title: "SkillPath — Learn with direction.",
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    locale: "en_IN",
  },
  twitter: {
    card: "summary_large_image",
    title: "SkillPath — Learn with direction.",
    description: SITE_DESCRIPTION,
  },
  robots: { index: true, follow: true },
  icons: {
    icon: "/favicon.png",
    shortcut: "/favicon.png",
    apple: "/favicon.png",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <OfflineSupport />
        <SiteHeader />
        <PageTransition>{children}</PageTransition>
        <footer className="border-t border-white/10 px-5 py-8 text-xs text-white/55">
          <nav aria-label="Footer" className="mx-auto flex max-w-6xl flex-wrap gap-x-5 gap-y-2">
            <Link href="/learn" className="hover:text-brand">Learn</Link>
            <Link href="/arena" className="hover:text-brand">Arena</Link>
            <Link href="/glossary" className="hover:text-brand">Glossary</Link>
            <Link href="/parent-report" className="hover:text-brand">Parent report</Link>
            <Link href="/teacher" className="hover:text-brand">Teacher</Link>
          </nav>
          <p className="mx-auto mt-3 max-w-6xl">SkillPath — practice with direction. Mastery figures are estimates, not exam marks.</p>
        </footer>
      </body>
    </html>
  );
}
