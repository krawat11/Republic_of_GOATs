import { rulebook } from "@/copy";

/**
 * The Rulebook articles and the voice formula. Server-rendered into every page inside the closed
 * pop-up, so crawlers and AI agents read the same rules people see. Text: src/copy/rulebook.ts.
 */
export function RulebookContent() {
  return (
    <ol className="m-0 list-none p-0">
      {rulebook.articles.map((article, i) => (
        <li key={article.title} className="grid grid-cols-[34px_minmax(0,1fr)] gap-[14px] border-b border-olive py-[14px] last:border-b-0 sm:grid-cols-[44px_minmax(0,1fr)]">
          <span className="font-display text-[32px] leading-none text-coral" aria-hidden="true">
            {i + 1}
          </span>
          <div>
            <h3 className="mt-[2px] mb-1 text-[17px] leading-[1.3] font-semibold">{article.title}</h3>
            <p className="m-0 text-[15.5px] text-[#33332d]">{article.body}</p>
            {"showFormula" in article && article.showFormula && <VoiceFormula />}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function VoiceFormula() {
  const { formula } = rulebook;
  return (
    <div className="mt-3 mb-1.5 rounded-row border border-line bg-paper px-4 py-[14px]">
      <p className="m-0 flex flex-wrap items-baseline gap-1.5 font-display text-[clamp(22px,3vw,30px)] leading-[1.2]" aria-label={formula.text}>
        <span aria-hidden="true">voice = 1 + min(</span>
        <span aria-hidden="true">
          √<span className="ml-0.5 border-t-[1.5px] border-ink px-0.5">u</span>,
        </span>
        <span aria-hidden="true">0.1 × N )</span>
      </p>
      <small className="mt-1.5 block text-sm text-muted">{formula.legend}</small>
      <div className="overflow-x-auto">
        <table className="mt-2.5 w-full border-collapse text-sm">
          <thead>
            <tr>
              <th scope="row" className="border-t border-olive px-2 py-1.5 text-left font-semibold text-muted">
                Seconds
              </th>
              {formula.table.map((r) => (
                <th key={r.seconds} scope="col" className="num border-t border-olive px-2 py-1.5 text-left font-semibold text-muted">
                  {r.seconds.toLocaleString("en-GB")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row" className="border-t border-olive px-2 py-1.5 text-left font-semibold text-muted">
                Your vote counts
              </th>
              {formula.table.map((r) => (
                <td key={r.seconds} className="num border-t border-olive px-2 py-1.5">
                  ×{r.voice}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
