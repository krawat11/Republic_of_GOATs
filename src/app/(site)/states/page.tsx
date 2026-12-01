import type { Metadata } from "next";
import Link from "next/link";
import { band, displayHero, wrap } from "@/components/ui/styles";
import { cx } from "@/components/cx";
import { getNav } from "../_lib/data";

export const metadata: Metadata = {
  title: "The states",
  description: "Every state in the Republic of GOATs, from Football to Philosophy. Pick one and vote on its greatest.",
  alternates: { canonical: "/states" },
};

export default async function StatesPage() {
  const nav = await getNav();
  return (
    <div className={cx(band, "py-[clamp(20px,4vw,56px)]")}>
      <div className={wrap}>
        <h1 className={cx(displayHero, "mb-4 text-[clamp(46px,6.5vw,96px)]")}>The states</h1>
        <p className="mb-10 max-w-[34em] text-[clamp(17px,1.5vw,20px)] text-soft">
          Every argument lives in a state. Landmark polls sit at the top of each one; local polls go as deep as you care to.
        </p>
        <div className="grid gap-4 min-[700px]:grid-cols-2 min-[1100px]:grid-cols-3">
          {nav.map((g, i) => (
            <section key={g.slug} id={g.slug} className={cx("scroll-mt-4 rounded-[24px] p-[26px]", i % 3 === 0 ? "bg-lilac" : i % 3 === 1 ? "bg-olive" : "bg-sage")}>
              <h2 className="font-display text-[36px] leading-none">{g.name}</h2>
              <ul className="m-0 mt-4 list-none p-0">
                {g.categories.map((c) => (
                  <li key={c.slug} className="border-t border-ink/20">
                    <Link href={`/${c.slug}`} className="flex items-center justify-between py-3 font-semibold hover:underline">
                      {c.name}
                      <span aria-hidden="true">→</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
