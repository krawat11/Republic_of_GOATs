import Link from "next/link";
import { GoatMark } from "@/components/brand/GoatMark";
import { SearchForm } from "@/components/site/SearchForm";
import { band, button, display1, wrap } from "@/components/ui/styles";
import { cx } from "@/components/cx";

export default function NotFound() {
  return (
    <div className={cx(band, "py-[clamp(40px,8vw,120px)]")}>
      <div className={cx(wrap, "max-w-[640px] text-center")}>
        <GoatMark className="mx-auto mb-6 size-20 text-coral" />
        <h1 className={display1}>This motion was never tabled.</h1>
        <p className="mx-auto mt-4 mb-8 max-w-[28em] text-soft">The page you were after doesn&apos;t exist, or it moved. Search for the argument instead.</p>
        <SearchForm className="mx-auto mb-6 text-left" />
        <Link href="/" className={button("lilac")}>
          Back to the chamber
        </Link>
      </div>
    </div>
  );
}
