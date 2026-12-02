import type { Metadata } from "next";
import Link from "next/link";
import { legalUpdated, privacy } from "@/copy/legal";

export const metadata: Metadata = { title: "Privacy policy · Republic of GOATs", alternates: { canonical: "/privacy" } };

export default function Page() {
  return (
    <main className="mx-auto max-w-[720px] px-[max(5vw,16px)] py-12">
      <Link href="/" className="text-soft text-sm">
        ← Republic of GOATs
      </Link>
      <h1 className="mt-6 mb-2 font-display text-[clamp(40px,6vw,64px)] leading-none">Privacy policy</h1>
      <p className="text-muted text-sm">Last updated {legalUpdated}</p>
      {privacy.map((section) => (
        <section key={section.heading} className="mt-8">
          <h2 className="mb-2 font-display text-2xl">{section.heading}</h2>
          {section.body.map((p) => (
            <p key={p} className="mb-3 text-soft">
              {p}
            </p>
          ))}
        </section>
      ))}
    </main>
  );
}
