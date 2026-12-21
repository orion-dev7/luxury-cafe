"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Mail, MapPin, ShieldAlert } from "lucide-react";
import { adminApi } from "@/lib/api/admin";
import { useBranch } from "@/contexts/BranchContext";
import { ActivityLog } from "@/components/admin/ActivityLog";

export default function StaffProfilePage() {
  const { staffId } = useParams<{ staffId: string }>();
  const { branches } = useBranch();

  const { data, isLoading } = useQuery({
    queryKey: ["adminStaffDetail", staffId],
    queryFn: () => adminApi.getStaff(),
  });

  const staff = data?.find((s) => s.id === staffId);
  const branchName = branches.find((b) => b.id === staff?.branchId)?.name;

  if (isLoading) {
    return (
      <div className="animate-pulse space-y-4 max-w-3xl">
        <div className="h-4 w-24 bg-surface-container-high rounded" />
        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-6">
          <div className="h-8 w-8 bg-surface-container-high rounded-full" />
          <div className="h-5 w-40 bg-surface-container-high rounded mt-4" />
          <div className="h-3 w-56 bg-surface-container-high rounded mt-2" />
        </div>
        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-6">
          <div className="h-3 w-24 bg-surface-container-high rounded" />
          <div className="h-16 bg-surface-container-high rounded-xl mt-3" />
          <div className="h-16 bg-surface-container-high rounded-xl mt-2" />
          <div className="h-16 bg-surface-container-high rounded-xl mt-2" />
        </div>
      </div>
    );
  }

  if (!staff) {
    return (
      <div className="text-center py-16">
        <p className="text-sm text-on-surface-muted font-semibold">
          Staff member not found.
        </p>
        <Link
          href="/admin/staff"
          className="text-xs text-indigo-600 font-semibold mt-2 inline-block hover:underline"
        >
          Back to staff
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <Link
        href="/admin/staff"
        className="inline-flex items-center gap-1 text-xs font-semibold text-on-surface-muted hover:text-on-surface transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to staff
      </Link>

      <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-6">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-indigo-100 to-sky-100 text-indigo-700 flex items-center justify-center font-bold text-xl shrink-0">
            {staff.name.charAt(0).toUpperCase()}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-on-surface">
                {staff.name}
              </h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold">
                <ShieldAlert className="w-3 h-3" />
                {staff.role}
              </span>
            </div>

            <div className="flex items-center gap-3 mt-1.5 text-xs text-on-surface-muted flex-wrap">
              <span className="flex items-center gap-1">
                <Mail className="w-3 h-3" />
                {staff.email}
              </span>
              <span className="flex items-center gap-1">
                <MapPin className="w-3 h-3" />
                {branchName || "Global (All Branches)"}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-6">
        <ActivityLog staffId={staffId} />
      </div>
    </div>
  );
}