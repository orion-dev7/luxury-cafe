export default function MenuLoading() {
  return (
    <div className="min-h-screen max-w-md md:max-w-5xl lg:max-w-7xl mx-auto p-4 md:p-8 space-y-6 animate-pulse bg-surface font-sans">
      <div className="h-36 md:h-48 rounded-2xl bg-surface-container-high" />

      <div className="flex space-x-3 overflow-hidden">
        <div className="w-72 md:w-96 h-36 rounded-2xl flex-none bg-surface-container-high" />
        <div className="w-72 md:w-96 h-36 rounded-2xl flex-none bg-surface-container-high" />
        <div className="hidden md:block w-96 h-36 rounded-2xl flex-none bg-surface-container-high" />
      </div>

      <div className="space-y-3">
        <div className="h-12 rounded-full max-w-xl bg-surface-container-high" />
        <div className="flex space-x-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-9 w-24 rounded-full flex-none bg-surface-container-high"
            />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div key={i} className="h-44 rounded-2xl bg-surface-container" />
        ))}
      </div>
    </div>
  );
}
