import Link from "next/link";
import { SearchX } from "lucide-react";

export default function AdminNotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
        <SearchX className="w-7 h-7" />
      </div>
      <h1 className="text-lg font-bold text-on-surface">Page not found</h1>
      <p className="text-xs text-on-surface-muted mt-2 max-w-sm">
        This admin page does not exist or has been removed. Head back to the
        dashboard to continue.
      </p>
      <Link
        href="/admin"
        className="mt-5 inline-flex items-center px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:opacity-90 transition-opacity"
      >
        Back to Dashboard
      </Link>
    </div>
  );
}
