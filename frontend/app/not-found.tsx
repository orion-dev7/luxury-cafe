import Link from "next/link";
import { SearchX } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-slate-50 font-sans antialiased flex flex-col items-center justify-center p-6 text-center">
      <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mb-5">
        <SearchX className="w-7 h-7" />
      </div>

      <h1 className="text-lg font-bold text-slate-900">Page not found</h1>
      <p className="text-sm text-slate-500 mt-2 max-w-sm">
        The page you are looking for does not exist or has been moved. Head
        back to the menu to keep ordering.
      </p>

      <Link
        href="/"
        className="mt-6 inline-flex items-center px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors"
      >
        Go to Menu
      </Link>
    </div>
  );
}