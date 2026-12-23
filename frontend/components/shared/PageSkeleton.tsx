interface PageSkeletonProps {
  rows?: number;
  className?: string;
}

/** Low-bandwidth friendly pulsing skeleton for route loading states. */
export default function PageSkeleton({
  rows = 4,
  className = "",
}: PageSkeletonProps) {
  return (
    <div className={`space-y-5 animate-pulse ${className}`}>
      <div className="space-y-2">
        <div className="h-6 w-40 rounded-lg bg-surface-container-high" />
        <div className="h-3 w-64 max-w-full rounded bg-surface-container" />
      </div>
      <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-xs space-y-3">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="flex items-center gap-3 rounded-xl bg-surface-container p-3"
          >
            <div className="h-10 w-10 shrink-0 rounded-lg bg-surface-container-high" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-2/3 rounded bg-surface-container-high" />
              <div className="h-2.5 w-1/2 rounded bg-surface-container-high/70" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
