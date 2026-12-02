import type { Metadata } from "next";
import { Figtree, Instrument_Serif } from "next/font/google";
import { publicEnv } from "@/lib/env";
import { JsonLd } from "@/server/seo/json-ld";
import { siteJsonLd } from "@/server/seo/poll";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });
const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-instrument-serif",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: { default: "Republic of GOATs", template: "%s · Republic of GOATs" },
  description: "The people decide who's greatest. Vote on the greatest of all time, make your case, and see the live result.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${figtree.variable} ${instrumentSerif.variable}`}>
      <body>
        <JsonLd data={siteJsonLd()} />
        {children}
      </body>
    </html>
  );
}
