import { button } from "../ui/styles";
import { cx } from "../cx";

/** Plain GET form to /search, so it works with JavaScript off. */
export function SearchForm({ defaultValue, className, autoFocus }: { defaultValue?: string; className?: string; autoFocus?: boolean }) {
  return (
    <form action="/search" role="search" className={cx("flex max-w-[560px] gap-2 rounded-[16px] border-[1.5px] border-ink bg-paper py-2 pr-2 pl-[18px]", className)}>
      <input
        name="q"
        type="search"
        defaultValue={defaultValue}
        autoFocus={autoFocus}
        aria-label="Search polls, answers and states"
        placeholder="Ask the Republic: greatest…"
        className="min-w-0 flex-1 border-0 bg-transparent text-base text-ink outline-0 placeholder:text-muted"
      />
      <button className={button("ink")}>Search</button>
    </form>
  );
}
