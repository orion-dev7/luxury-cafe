export default function AdminDashboardLoading() {
  return (
    <div className="space-y-8 animate-pulse">
      <div>
        <div className="h-7 w-48 bg-outline-variant/60 rounded-lg" />
        <div className="h-3 w-64 bg-outline-variant/40 rounded-md mt-2" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => (
          <div
            key={i}
            className="bg-surface-container-lowest p-5 rounded-2xl border border-outline-variant/40 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-20 bg-outline-variant/60 rounded" />
              <div className="w-8 h-8 rounded-xl bg-surface-container" />
            </div>
            <div className="space-y-2">
              <div className="h-8 w-16 bg-outline-variant/60 rounded-md" />
              <div className="h-3 w-28 bg-surface-container rounded" />
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/40 shadow-xs space-y-4">
          <div className="border-b border-outline-variant/40 pb-4 space-y-2">
            <div className="h-4 w-28 bg-outline-variant/60 rounded" />
            <div className="h-3 w-48 bg-surface-container rounded" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            {[...Array(3)].map((_, i) => (
              <div
                key={i}
                className="p-4 rounded-xl border border-outline-variant/40 space-y-2"
              >
                <div className="h-3 w-24 bg-outline-variant/60 rounded" />
                <div className="h-2 w-20 bg-surface-container rounded" />
              </div>
            ))}
          </div>
        </div>

        <div className="bg-outline-variant/40 p-6 rounded-2xl h-48" />
      </div>
    </div>
  );
}