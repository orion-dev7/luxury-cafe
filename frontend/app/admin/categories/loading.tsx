export default function AdminCategoriesLoading() {
  return (
    <div className="space-y-6 max-w-4xl animate-pulse">
      <div>
        <div className="h-7 w-36 bg-outline-variant/40 rounded-lg" />
        <div className="h-3 w-72 bg-surface-container-high rounded-md mt-2" />
      </div>

      <div className="bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/40 shadow-xs flex gap-3 items-center">
        <div className="h-10 bg-surface-container-high rounded-xl flex-1" />
        <div className="h-10 w-32 bg-outline-variant/40 rounded-xl" />
      </div>

      <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 shadow-xs overflow-hidden">
        <ul className="divide-y divide-outline-variant/40">
          {[...Array(5)].map((_, i) => (
            <li key={i} className="p-4 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 rounded-lg bg-surface-container-high" />
                <div className="h-4 w-36 bg-outline-variant/40 rounded-md" />
              </div>
              <div className="flex space-x-2">
                <div className="w-8 h-8 rounded-lg bg-surface-container-high" />
                <div className="w-8 h-8 rounded-lg bg-surface-container-high" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
