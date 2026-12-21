import { Mail, MapPin, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Staff, UserRole } from "@/types";

interface StaffCardProps {
  staff: Staff;
  branchName?: string;
}

const ROLE_STYLES: Record<UserRole, string> = {
  OWNER: "bg-amber-100 text-amber-800",
  MANAGER: "bg-indigo-100 text-indigo-700",
  CASHIER: "bg-emerald-100 text-emerald-700",
  WAITER: "bg-sky-100 text-sky-700",
};

export function StaffCard({ staff, branchName }: StaffCardProps) {
  const roleStyle = ROLE_STYLES[staff.role] || ROLE_STYLES.WAITER;

  return (
    <Link
      href={`/admin/staff/${staff.id}`}
      className="group bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-5 hover:shadow-md hover:border-outline transition-all"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-full bg-gradient-to-br from-indigo-100 to-sky-100 text-indigo-700 flex items-center justify-center font-bold text-sm shrink-0">
            {staff.name.charAt(0).toUpperCase()}
          </div>

          <div className="min-w-0">
            <p className="font-bold text-sm text-on-surface truncate">
              {staff.name}
            </p>
            <p className="text-[11px] text-on-surface-muted flex items-center gap-1 mt-0.5 truncate">
              <Mail className="w-3 h-3 shrink-0" />
              <span className="truncate">{staff.email}</span>
            </p>
          </div>
        </div>

        <ChevronRight className="w-4 h-4 text-on-surface-faint group-hover:text-on-surface-muted transition-colors mt-1 shrink-0" />
      </div>

      <div className="flex items-center justify-between mt-4">
        <span
          className={`inline-flex px-2.5 py-1 rounded-full text-[10px] font-bold ${
            roleStyle || "bg-surface-container-high text-on-surface-muted"
          }`}
        >
          {staff.role}
        </span>

        {staff.branchId ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-on-surface-faint">
            <MapPin className="w-3 h-3" />
            {branchName || "Assigned"}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-on-surface-faint">
            <MapPin className="w-3 h-3" />
            Global
          </span>
        )}
      </div>
    </Link>
  );
}