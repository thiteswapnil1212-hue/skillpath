import type { Metadata } from "next";
import { SiteHeader } from "@/components/layout/site-header";
import { PageTransition } from "@/components/layout/page-transition";
import { OfflineSupport } from "@/components/layout/offline-support";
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
      </body>
    </html>
  );
}
