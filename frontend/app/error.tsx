"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Global app error:", error);
  }, [error]);

  return (
    <div className="min-h-screen bg-slate-50 font-sans antialiased flex flex-col items-center justify-center p-6 text-center">
      <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-5">
        <AlertTriangle className="w-7 h-7" />
      </div>

      <h1 className="text-lg font-bold text-slate-900">Something went wrong</h1>
      <p className="text-sm text-slate-500 mt-2 max-w-sm">
        {error.message ||
          "An unexpected error occurred. Your data is safe — please try again."}
      </p>

      <button
        onClick={() => reset()}
        className="mt-6 inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors"
      >
        <RefreshCw className="w-4 h-4" />
        <span>Try Again</span>
      </button>
    </div>
  );
}