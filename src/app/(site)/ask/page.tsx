import type { Metadata } from "next";
import { Suspense } from "react";
import { AskForm } from "@/components/site/AskForm";
import { PageSkeleton } from "@/components/site/PageSkeleton";
import { band, display1, wrap } from "@/components/ui/styles";
import { cx } from "@/components/cx";
import { getNav, getTemplates } from "../_lib/data";

export const metadata: Metadata = { title: "Ask a question", robots: { index: false, follow: true } };

export default function AskPage({ searchParams }: PageProps<"/ask">) {
  return (
    <div className={cx(band, "py-[clamp(20px,4vw,56px)]")}>
      <div className={wrap}>
        <h1 className={cx(display1, "mb-3")}>Table a motion</h1>
        <p className="mb-8 max-w-[34em] text-[clamp(17px,1.5vw,20px)] text-soft">
          Every question starts from a template, so polls stay comparable and nobody can sneak an answer into the wording.
        </p>
        <Suspense fallback={<PageSkeleton cards={2} />}>
          <Form searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/ask">, "searchParams">) {
  const [sp, templates, nav] = await Promise.all([searchParams, getTemplates(), getNav()]);
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const slots = sp.slot === undefined ? undefined : ([] as string[]).concat(sp.slot).map((s) => s.slice(0, 40));
  return <AskForm templates={templates} nav={nav} initialCategory={one(sp.category)} initialTemplate={one(sp.template)} initialSlots={slots} />;
}
