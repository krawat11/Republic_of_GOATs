import { band, wrap } from "../ui/styles";
import { cx } from "../cx";

/** Loading placeholder for route segments: a title bar and a few soft cards. */
export function PageSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <div className={cx(band, "py-[clamp(16px,3vw,40px)]")} aria-busy="true" aria-label="Loading">
      <div className={cx(wrap, "animate-pulse motion-reduce:animate-none")}>
        <div className="mb-4 h-4 w-40 rounded-full bg-olive" />
        <div className="mb-3 h-14 w-[min(720px,90%)] rounded-row bg-olive" />
        <div className="mb-10 h-5 w-[min(520px,70%)] rounded-full bg-olive/70" />
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-4">
          {Array.from({ length: cards }, (_, i) => (
            <div key={i} className="h-64 rounded-card border border-line bg-paper" />
          ))}
        </div>
      </div>
    </div>
  );
}
