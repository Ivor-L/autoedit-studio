// Loading placeholders: grey blocks with a shimmer, shown while engine data is on its way.
export function SkeletonBlock({ className = "" }: { className?: string }) {
  return <div className={`autoedit-skel ${className}`} aria-hidden />;
}

/** n placeholder cards in a grid that uses the page's own grid class. */
export function SkeletonGrid({ count, gridClass, cardClass }: { count: number; gridClass: string; cardClass: string }) {
  return (
    <div className={gridClass} aria-busy="true">
      {Array.from({ length: count }, (_, i) => (
        <SkeletonBlock key={i} className={cardClass} />
      ))}
    </div>
  );
}
