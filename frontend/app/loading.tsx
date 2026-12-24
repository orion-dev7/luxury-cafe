export default function MenuLoading() {
  return (
    <div className="min-h-screen bg-surface font-sans">
      {/* Compact header skeleton */}
      <div className="h-14 border-b border-outline-variant/60 bg-surface/90">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 md:px-8">
          <div className="flex items-center gap-2.5">
            <div className="skeleton-shimmer h-8 w-8 rounded-lg bg-surface-container-high" />
            <div className="space-y-1">
              <div className="skeleton-shimmer h-2 w-14 rounded-sm bg-surface-container-high" />
              <div className="skeleton-shimmer h-3.5 w-28 rounded-sm bg-surface-container-high" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="skeleton-shimmer h-8 w-8 rounded-lg bg-surface-container-high" />
            <div className="skeleton-shimmer h-8 w-20 rounded-lg bg-surface-container-high" />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 pb-3 pt-4 md:px-8">
        <div className="skeleton-shimmer h-11 max-w-xl rounded-xl bg-surface-container-high" />
      </div>

      {/* Category rail skeleton */}
      <div className="border-y border-outline-variant/50 bg-surface/90">
        <div className="mx-auto flex max-w-7xl gap-2 overflow-hidden px-4 py-2.5 md:px-8">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="skeleton-shimmer h-8 w-24 flex-none rounded-full bg-surface-container-high"
            />
          ))}
        </div>
      </div>

      {/* Featured skeleton */}
      <div className="mx-auto max-w-7xl px-4 pt-5 md:px-8">
        <div className="mb-3 space-y-1.5">
          <div className="skeleton-shimmer h-2.5 w-28 rounded-sm bg-surface-container-high" />
          <div className="skeleton-shimmer h-7 w-44 rounded-md bg-surface-container-high" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className={`overflow-hidden rounded-2xl border border-outline-variant/60 bg-surface-container-lowest ${
                i === 3 ? "hidden lg:block" : ""
              }`}
            >
              <div className="skeleton-shimmer aspect-[4/3] w-full bg-surface-container-high sm:aspect-[16/10]" />
              <div className="space-y-2 p-3">
                <div className="skeleton-shimmer h-4 w-3/4 rounded-sm bg-surface-container-high" />
                <div className="skeleton-shimmer h-3 w-1/2 rounded-sm bg-surface-container-high" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Grid skeleton */}
      <div className="mx-auto max-w-7xl px-4 pt-8 md:px-8">
        <div className="mb-3 border-b border-outline-variant/50 pb-2">
          <div className="skeleton-shimmer h-6 w-40 rounded-md bg-surface-container-high" />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="flex gap-3 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-2.5 sm:flex-col sm:gap-0 sm:p-0"
            >
              <div className="skeleton-shimmer h-24 w-24 flex-none rounded-xl bg-surface-container-high sm:h-auto sm:w-full sm:aspect-square sm:rounded-none" />
              <div className="flex flex-1 flex-col justify-between gap-2 py-0.5 sm:p-3.5">
                <div className="space-y-1.5">
                  <div className="skeleton-shimmer h-4 w-4/5 rounded-sm bg-surface-container-high" />
                  <div className="skeleton-shimmer h-3 w-11/12 rounded-sm bg-surface-container-high" />
                </div>
                <div className="flex items-center justify-between">
                  <div className="skeleton-shimmer h-4 w-16 rounded-sm bg-surface-container-high" />
                  <div className="skeleton-shimmer h-8 w-16 rounded-lg bg-surface-container-high" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
