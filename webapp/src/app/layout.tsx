import type { Metadata } from "next";
import { Fira_Code, Fira_Sans } from "next/font/google";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { MotionProvider } from "@/components/motion";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const sans = Fira_Sans({
  variable: "--font-fira-sans",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
});
const mono = Fira_Code({ variable: "--font-fira-code", subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "Space Weather Anomaly Detection | Christopher Le",
    template: "%s | Space Weather Anomaly Detection",
  },
  description:
    "Solar storm detection on 3,696 hours of NASA telemetry, and an evaluation that caught the highest-recall detector being the worst one.",
  // The card shown when the link is shared. The image address must be absolute.
  openGraph: {
    type: "website",
    siteName: "Christopher Le",
    title: "The best-scoring detector was the worst one",
    description:
      "An evaluation framework for rare-event detection. The configuration with the highest recall earned it by flagging a third of every month.",
    images: [{
      url: `${SITE_URL}preview.png`,
      width: 1200,
      height: 630,
      alt: "Solar wind speed over March 2015 with detector flags in red, beside the headline result that the highest-recall configuration flagged a third of the month.",
    }],
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} dark antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
        >
          Skip to content
        </a>
        <MotionProvider>
          <SiteHeader />
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </MotionProvider>
      </body>
    </html>
  );
}
