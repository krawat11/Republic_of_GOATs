/**
 * /methodology: how the rankings work, linked from every poll and from llms.txt. Owner: Discovery.
 * Words live in src/copy/methodology.ts. Static: no data, no JavaScript needed.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { methodology, rulebook } from "@/copy";
import { JsonLd } from "@/server/seo/json-ld";
import { METHODOLOGY_PATH, SITE_NAME, absoluteUrl, siteUrl } from "@/server/seo/site";

export const metadata: Metadata = {
  title: methodology.title,
  description: methodology.description,
  alternates: { canonical: absoluteUrl(METHODOLOGY_PATH) },
  openGraph: { type: "article", url: absoluteUrl(METHODOLOGY_PATH), title: methodology.title, description: methodology.description },
};

const jsonLd = () => ({
  "@context": "https://schema.org",
  "@type": "TechArticle",
  "@id": `${absoluteUrl(METHODOLOGY_PATH)}#article`,
  headline: methodology.title,
  description: methodology.description,
  url: absoluteUrl(METHODOLOGY_PATH),
  inLanguage: "en",
  publisher: { "@type": "Organization", "@id": `${siteUrl()}/#organization`, name: SITE_NAME, url: siteUrl() },
  isPartOf: { "@type": "WebSite", "@id": `${siteUrl()}/#website`, name: SITE_NAME, url: siteUrl() },
});

export default function MethodologyPage() {
  return (
    <article className="mx-auto max-w-[760px] px-[max(5vw,16px)] py-10">
      <JsonLd data={jsonLd()} />
      <p className="text-sm text-muted">
        <Link href="/" className="underline underline-offset-2">
          {SITE_NAME}
        </Link>
      </p>
      <h1 className="mt-6 mb-4 font-display text-[clamp(40px,6vw,72px)] leading-[1] tracking-[-0.02em]">
        {methodology.title}
      </h1>
      <p className="text-[19px] text-soft">{methodology.intro}</p>

      <nav aria-label="On this page" className="mt-8 rounded-card border border-line bg-paper p-5">
        <ol className="grid gap-1 text-[15px]">
          {methodology.sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className="underline underline-offset-2">
                {s.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {methodology.sections.map((s) => (
        <section key={s.id} id={s.id} className="mt-10 scroll-mt-6">
          <h2 className="mb-3 font-display text-[32px] leading-[1.1]">{s.title}</h2>
          {s.paragraphs.map((p, i) => (
            <p key={i} className="mb-3">
              {p}
            </p>
          ))}
          {s.id === "voice" && (
            <table className="mt-4 w-full max-w-[360px] border-collapse text-[15px]">
              <caption className="mb-2 text-left text-sm text-muted">{rulebook.formula.legend}</caption>
              <thead>
                <tr className="border-b border-line text-left">
                  <th className="py-1 font-semibold">Seconds on your case</th>
                  <th className="py-1 font-semibold">Your vote counts</th>
                </tr>
              </thead>
              <tbody>
                {rulebook.formula.table.map((row) => (
                  <tr key={row.seconds} className="border-b border-line">
                    <td className="num py-1">{row.seconds.toLocaleString("en-GB")}</td>
                    <td className="num py-1">×{row.voice}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ))}
    </article>
  );
}
