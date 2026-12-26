import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/jetbrains-mono/wght.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
  twitter: { card: "summary_large_image" },
  title: { default: "How far is your OAuth app from live?", template: "%s" },
  description: "Look up an app. See what stands between you and your customers, how long it takes, and what to do next.",
};
export const viewport: Viewport = { themeColor: "#0f0f0f" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="frame">
          <header className="top">
            <Link href="/" className="home">OAuth app guides</Link>
            <nav>
              <Link href="/#library">Library</Link>
              <Link href="/checked">What I checked</Link>
              <a href="https://github.com/rishabh-ksinha/oauth-app-guides">Code</a>
            </nav>
          </header>
          <main>{children}</main>
          <footer>
            <p>Made by Rishabh Kirti Sinha for Composio&apos;s take-home. It isn&apos;t an official Composio page. Rules change, so open the source before you plan around a date.</p>
          </footer>
        </div>
      </body>
    </html>
  );
}
