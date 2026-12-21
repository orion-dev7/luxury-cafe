export default function AdminFoodsLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex justify-between items-center">
        <div>
          <div className="h-7 w-36 bg-outline-variant/40 rounded-lg" />
          <div className="h-3 w-72 bg-surface-container-high rounded-md mt-2" />
        </div>
        <div className="h-10 w-36 bg-outline-variant/40 rounded-xl" />
      </div>

      <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 shadow-xs overflow-hidden">
        <div className="p-4 bg-surface-container/60 border-b border-outline-variant/40 flex justify-between">
          <div className="h-3 w-16 bg-outline-variant/40 rounded" />
          <div className="h-3 w-12 bg-outline-variant/40 rounded" />
          <div className="h-3 w-16 bg-outline-variant/40 rounded" />
          <div className="h-3 w-20 bg-outline-variant/40 rounded" />
          <div className="h-3 w-14 bg-outline-variant/40 rounded" />
        </div>
        <div className="divide-y divide-outline-variant/40">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="p-4 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 rounded-xl bg-surface-container-high" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-32 bg-outline-variant/40 rounded" />
                  <div className="h-2.5 w-48 bg-surface-container-high rounded" />
                </div>
              </div>
              <div className="h-4 w-12 bg-outline-variant/40 rounded" />
              <div className="h-5 w-20 bg-surface-container-high rounded-full" />
              <div className="h-7 w-24 bg-surface-container-high rounded-lg" />
              <div className="flex space-x-2">
                <div className="w-8 h-8 rounded-lg bg-surface-container-high" />
                <div className="w-8 h-8 rounded-lg bg-surface-container-high" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
