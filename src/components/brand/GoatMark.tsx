/** The goat head. Colour follows `currentColor`; the eyes take `eye` (defaults to butter). */
export function GoatMark({
  className,
  eye = "var(--goats-butter)",
  title,
}: {
  className?: string;
  eye?: string;
  title?: string;
}) {
  return (
    <svg viewBox="0 0 100 100" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <path d="M40 31C33 14 18 9 9 19" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
      <path d="M60 31C67 14 82 9 91 19" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
      <ellipse cx="25" cy="42" rx="13" ry="6" transform="rotate(20 25 42)" fill="currentColor" />
      <ellipse cx="75" cy="42" rx="13" ry="6" transform="rotate(-20 75 42)" fill="currentColor" />
      <path d="M34 32Q50 25 66 32L61 68Q50 80 39 68Z" fill="currentColor" />
      <path d="M43 72L50 94L57 72Z" fill="currentColor" />
      <circle cx="43" cy="46" r="3.2" fill={eye} />
      <circle cx="57" cy="46" r="3.2" fill={eye} />
    </svg>
  );
}

/** "REPUBLIC OF GOATS • CERTIFIED RESULT •" seal. `id` must be unique on the page (textPath). */
export function Seal({ id, className, eye = "var(--goats-butter)" }: { id: string; className?: string; eye?: string }) {
  const pathId = `seal-path-${id}`;
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <path id={pathId} d="M60,60 m-47,0 a47,47 0 1,1 94,0 a47,47 0 1,1 -94,0" fill="none" />
      <circle cx="60" cy="60" r="57" fill="none" stroke="currentColor" strokeWidth="3" />
      <circle cx="60" cy="60" r="38" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <text fontFamily="var(--font-figtree), sans-serif" fontWeight="700" fontSize="10.5" letterSpacing="1.6" fill="currentColor">
        <textPath href={`#${pathId}`}>REPUBLIC OF GOATS • CERTIFIED RESULT •</textPath>
      </text>
      <svg x="32" y="30" width="56" height="56" viewBox="0 0 100 100">
        <GoatShapes eye={eye} />
      </svg>
    </svg>
  );
}

function GoatShapes({ eye }: { eye: string }) {
  return (
    <>
      <path d="M40 31C33 14 18 9 9 19" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
      <path d="M60 31C67 14 82 9 91 19" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
      <ellipse cx="25" cy="42" rx="13" ry="6" transform="rotate(20 25 42)" fill="currentColor" />
      <ellipse cx="75" cy="42" rx="13" ry="6" transform="rotate(-20 75 42)" fill="currentColor" />
      <path d="M34 32Q50 25 66 32L61 68Q50 80 39 68Z" fill="currentColor" />
      <path d="M43 72L50 94L57 72Z" fill="currentColor" />
      <circle cx="43" cy="46" r="3.2" fill={eye} />
      <circle cx="57" cy="46" r="3.2" fill={eye} />
    </>
  );
}

export function BookIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M4 4.5A1.5 1.5 0 0 1 5.5 3H11v17H5.5A1.5 1.5 0 0 1 4 18.5z M13 3h5.5A1.5 1.5 0 0 1 20 4.5v14a1.5 1.5 0 0 1-1.5 1.5H13z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
