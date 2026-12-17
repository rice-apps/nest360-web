import type { Metadata } from "next";
import { DM_Sans, Poppins } from "next/font/google";
import { draftMode } from "next/headers";
import "./globals.css";

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { RefreshRouteOnSave } from "@/components/RefreshRouteOnSave";

// Figma design system: Poppins for headings, DM Sans for body text. Only these two: every font declared here
// is preloaded on every page, so an unused one costs each visitor a download (code uses the system monospace
// font). Poppins loads only the weights the type scale uses (regular, semibold, bold), to keep downloads small.
const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
});

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // A page's own title becomes e.g. "Resources - NEST360" in the browser tab; pages without one show "NEST360"
  title: { default: "NEST360", template: "%s - NEST360" },
  description: "Newborn Essential Solutions and Technologies",
  // The browser-tab icon. The same file is the admin's (payload.config.ts).
  icons: { icon: { url: "/nest360-icon.png", type: "image/png", sizes: "32x32" } },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { isEnabled: isDraftMode } = await draftMode();

  return (
    <html
      lang="en"
      className={`${poppins.variable} ${dmSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {isDraftMode && (
          <>
            <RefreshRouteOnSave />
            <div className="bg-amber-100 text-amber-900 text-sm text-center py-2">
              You&apos;re viewing a draft preview.{" "}
              {/* A plain link on purpose: /exit-preview is a route handler that turns draft mode off and
                  redirects to the admin, breaking out of its preview frame (target="_top"). Next's Link would
                  prefetch it and navigate inside the frame. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/exit-preview" target="_top" className="underline font-medium">Exit preview</a>
            </div>
          </>
        )}
        <SiteHeader />
        {children}
        <SiteFooter />
      </body>
    </html>
  );
}
