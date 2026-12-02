import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PollCard, PollShelf } from "@/components/poll/PollCard";
import { FollowButton } from "@/components/site/FollowButton";
import { Kicker } from "@/components/ui/Bits";
import { band, button, displayHero, wrap } from "@/components/ui/styles";
import { count, plural } from "@/components/format";
import { cx } from "@/components/cx";
import { getCategory, getNav } from "../_lib/data";

export async function generateStaticParams() {
  const nav = await getNav();
  return nav.flatMap((g) => g.categories.map((c) => ({ category: c.slug })));
}

export async function generateMetadata({ params }: PageProps<"/[category]">): Promise<Metadata> {
  const { category } = await params;
  const page = await getCategory(category);
  if (!page) return {};
  return {
    title: `The State of ${page.category.name}`,
    description: page.category.description ?? `Vote on the greatest in ${page.category.name}: ${page.stars.map((s) => s.question).join(" ")}`,
    alternates: { canonical: `/${page.category.slug}` },
  };
}

export default async function CategoryPage({ params }: PageProps<"/[category]">) {
  const { category } = await params;
  const page = await getCategory(category);
  if (!page) notFound();
  const { stars, shelves } = page;

  return (
    <>
      <header className={cx(band, "py-[clamp(20px,4vw,56px)]")}>
        <div className={cx(wrap, "flex flex-wrap items-end justify-between gap-6")}>
          <div className="min-w-0">
            <Kicker dot={false} className="bg-olive">
              <Link href={`/states#${page.category.groupSlug}`} className="hover:underline">
                {page.category.groupName}
              </Link>
            </Kicker>
            <h1 className={cx(displayHero, "mt-4 text-[clamp(46px,6.5vw,96px)]")}>
              <span className="block text-[0.42em] leading-[1.2] text-muted">The State of</span>
              {page.category.name}
            </h1>
            {page.category.description && <p className="mt-4 mb-0 max-w-[36em] text-[clamp(17px,1.5vw,20px)] text-soft">{page.category.description}</p>}
            <p className="num mt-4 mb-0 text-muted">
              {count(page.totals.voters)} voters · {plural(page.totals.polls, "poll")}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <FollowButton categorySlug={page.category.slug} categoryName={page.category.name} initial={page.following} />
            <Link href={`/ask?category=${page.category.slug}`} className={button("paper")}>
              Ask a question in {page.category.name}
            </Link>
          </div>
        </div>
      </header>

      {stars.length > 0 && (
        <section className={band} aria-labelledby="landmarks">
          <div className={wrap}>
            <h2 id="landmarks" className="mb-5 font-display text-[clamp(30px,3.4vw,44px)] leading-none">
              Landmark polls
            </h2>
            <div className="grid gap-4 min-[700px]:grid-cols-2 min-[1100px]:grid-cols-3">
              {stars.map((p) => (
                <PollCard key={p.slug} poll={p} size="lg" />
              ))}
            </div>
          </div>
        </section>
      )}

      {shelves.map(({ subtopic, polls }) => (
        <section key={subtopic.slug} className={cx(band, "mt-[clamp(28px,4vw,48px)]")} aria-labelledby={`shelf-${subtopic.slug}`}>
          <div className={wrap}>
            <h2 id={`shelf-${subtopic.slug}`} className="mb-4 flex items-baseline gap-3 font-display text-[clamp(26px,2.8vw,34px)] leading-none">
              {subtopic.name}
              <span className="font-sans text-sm text-muted">Local polls</span>
            </h2>
            <PollShelf polls={polls} />
          </div>
        </section>
      ))}

      {stars.length === 0 && shelves.length === 0 && (
        <section className={band}>
          <div className={cx(wrap, "rounded-panel bg-olive p-[clamp(22px,4vw,48px)]")}>
            <p className="m-0 font-display text-[clamp(28px,3vw,40px)] leading-[1.05]">No polls in {page.category.name} yet.</p>
            <p className="mt-3 mb-5 text-soft">Table the first motion. Delegates can ask from the question templates.</p>
            <Link href={`/ask?category=${page.category.slug}`} className={button("ink")}>
              Ask the first question
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
