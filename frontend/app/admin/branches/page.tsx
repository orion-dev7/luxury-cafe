"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useBranch, type Branch } from "@/contexts/BranchContext";
import { adminApi } from "@/lib/api/admin";
import {
  Plus,
  Edit2,
  Building2,
  MapPin,
  Phone,
  Mail,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Users,
  X,
} from "lucide-react";
import EmptyState from "@/components/shared/EmptyState";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";

type BranchStats = {
  id: string;
  name: string;
  revenue: number;
  orderCount: number;
  avgTicket: number;
  weekRevenue: number;
  revenueChange: number;
  activeOrders: number;
  tables: { total: number; occupied: number };
  staffCount: number;
  lowStockCount: number;
};

type EditableBranch = Branch & { email?: string };

interface BranchFormData {
  organizationId?: string;
  name: string;
  nameAm?: string;
  address?: string;
  phone?: string;
  email?: string;
}

const formatETB = (n: number) => `ETB ${Math.round(n).toLocaleString("en-US")}`;

export default function AdminBranchesPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { branches, organization, refreshBranches, setSelectedBranch, userRole } =
    useBranch();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<EditableBranch | null>(null);
  const isOwner = userRole === "OWNER";

  const [name, setName] = useState("");
  const [nameAm, setNameAm] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");

  const { data: statData } = useQuery({
    queryKey: ["branchStats"],
    queryFn: adminApi.getBranchStats,
    refetchInterval: 30000,
    staleTime: 15000,
    enabled: isOwner,
  });

  const statsByBranch: Record<string, BranchStats> = {};
  for (const b of statData?.branches ?? []) {
    statsByBranch[b.id] = b;
  }

  const toggleMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      adminApi.updateBranch(id, { isActive }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["branchStats"] });
      refreshBranches();
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (data: BranchFormData) => {
      if (editingBranch) {
        return adminApi.updateBranch(editingBranch._id || editingBranch.id, data);
      }
      return adminApi.createBranch({
        name: data.name,
        organizationId: data.organizationId ?? "",
        nameAm: data.nameAm,
        address: data.address,
        phone: data.phone,
      });
    },
    onSuccess: () => {
      refreshBranches();
      closeModal();
    },
    onError: (err: Error) => {
      setError(err.message || "An error occurred");
    },
  });

  const openModal = (branch?: EditableBranch) => {
    setError("");
    if (branch) {
      setEditingBranch(branch);
      setName(branch.name || "");
      setNameAm(branch.nameAm || "");
      setAddress(branch.address || "");
      setPhone(branch.phone || "");
      setEmail(branch.email || "");
    } else {
      setEditingBranch(null);
      setName("");
      setNameAm("");
      setAddress("");
      setPhone("");
      setEmail("");
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingBranch(null);
  };

  const handleSave = () => {
    setError("");
    if (!name) {
      setError("Branch name is required");
      return;
    }
    saveMutation.mutate({
      organizationId: organization?.id,
      name,
      nameAm,
      address,
      phone,
      email,
    });
  };

  return (
    <div className="space-y-6">
      {/* ─── Header ─── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">
            Branch Management
          </h1>
          <p className="text-xs text-on-surface-muted mt-1">
            Manage physical locations, status, and performance at a glance.
          </p>
        </div>
        {isOwner && (
          <button
            onClick={() => openModal()}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-xl text-xs font-bold hover:bg-primary-light transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Add Branch
          </button>
        )}
      </div>

      {/* ─── Branch Cards ─── */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {branches.map((branch: EditableBranch) => {
          const stats = statsByBranch[branch.id] ?? statsByBranch[branch._id ?? ""];
          const isActive = branch.isActive !== false;
          const occupiedPct = stats
            ? Math.round((stats.tables.occupied / Math.max(stats.tables.total, 1)) * 100)
            : 0;
          const positiveChange = (stats?.revenueChange ?? 0) >= 0;

          return (
            <div
              key={branch.id}
              className={`bg-surface-container-lowest rounded-2xl border p-5 flex flex-col transition-shadow hover:shadow-md ${
                isActive ? "border-outline-variant/20" : "border-outline-variant/20 opacity-70"
              }`}
            >
              {/* Name row */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isActive ? "bg-primary-container/50 text-primary" : "bg-surface-container-high text-on-surface-faint"
                    }`}
                  >
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-on-surface truncate">
                      {branch.name}
                    </p>
                    {branch.nameAm && (
                      <p className="text-[11px] text-on-surface-faint truncate">{branch.nameAm}</p>
                    )}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide shrink-0 ${
                    isActive ? "bg-emerald-50 text-emerald-700" : "bg-surface-container-high text-on-surface-muted"
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${isActive ? "bg-emerald-500" : "bg-outline"}`} />
                  {isActive ? "Active" : "Inactive"}
                </span>
              </div>

              {/* Contact */}
              <div className="mt-3 space-y-1">
                <p className="text-[11px] text-on-surface-muted flex items-center gap-1.5 truncate">
                  <MapPin className="w-3 h-3 shrink-0" />
                  {branch.address || "No address"}
                </p>
                <p className="text-[11px] text-on-surface-muted flex items-center gap-1.5 truncate">
                  <Phone className="w-3 h-3 shrink-0" />
                  {branch.phone || "No phone"}
                </p>
                {branch.email && (
                  <p className="text-[11px] text-on-surface-muted flex items-center gap-1.5 truncate">
                    <Mail className="w-3 h-3 shrink-0" />
                    {branch.email}
                  </p>
                )}
              </div>

              {/* Health indicators */}
              {stats ? (
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="bg-surface-container/50 rounded-xl p-3">
                    <p className="text-[10px] font-semibold text-on-surface-faint uppercase tracking-wider">
                      Revenue Today
                    </p>
                    <p className="text-sm font-bold text-on-surface mt-0.5">
                      {formatETB(stats.revenue)}
                    </p>
                    <p
                      className={`text-[10px] font-semibold flex items-center gap-0.5 mt-0.5 ${
                        positiveChange ? "text-success" : "text-danger"
                      }`}
                    >
                      {positiveChange ? (
                        <TrendingUp className="w-3 h-3" />
                      ) : (
                        <TrendingDown className="w-3 h-3" />
                      )}
                      {positiveChange ? "+" : ""}
                      {stats.revenueChange}%
                    </p>
                  </div>
                  <div className="bg-surface-container/50 rounded-xl p-3">
                    <p className="text-[10px] font-semibold text-on-surface-faint uppercase tracking-wider">
                      Orders
                    </p>
                    <p className="text-sm font-bold text-on-surface mt-0.5">
                      {stats.orderCount}
                    </p>
                    <p className="text-[10px] text-on-surface-faint mt-0.5">
                      {stats.activeOrders} active
                    </p>
                  </div>
                  <div className="bg-surface-container/50 rounded-xl p-3">
                    <p className="text-[10px] font-semibold text-on-surface-faint uppercase tracking-wider">
                      Occupancy
                    </p>
                    <p className="text-sm font-bold text-on-surface mt-0.5">
                      {stats.tables.occupied}/
                      {stats.tables.total}
                    </p>
                    <div className="mt-1.5 h-1.5 bg-surface-container-high rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-primary to-accent"
                        style={{ width: `${occupiedPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="bg-surface-container/50 rounded-xl p-3">
                    <p className="text-[10px] font-semibold text-on-surface-faint uppercase tracking-wider">
                      Team & Stock
                    </p>
                    <p className="text-sm font-bold text-on-surface mt-0.5 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3 h-3" /> {stats.staffCount}
                      </span>
                      {stats.lowStockCount > 0 ? (
                        <span className="inline-flex items-center gap-1 text-warning">
                          <AlertTriangle className="w-3 h-3" /> {stats.lowStockCount} low
                        </span>
                      ) : null}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex items-center justify-center py-6 text-[11px] text-on-surface-faint">
                  <LoadingSpinner size="sm" label="Loading performance…" className="mr-1.5" />
                  Loading performance…
                </div>
              )}

              {/* Actions */}
              <div className="mt-4 pt-4 border-t border-outline-variant/20 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {isOwner && (
                    <button
                      onClick={() =>
                        toggleMutation.mutate({ id: branch.id, isActive: !isActive })
                      }
                      disabled={toggleMutation.isPending}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-50 ${
                        isActive
                          ? "bg-surface-container-high text-on-surface-muted hover:bg-outline-variant/40"
                          : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      }`}
                    >
                      {isActive ? "Deactivate" : "Activate"}
                    </button>
                  )}
                  {isOwner && (
                    <button
                      onClick={() => openModal(branch)}
                      className="p-1.5 rounded-lg text-on-surface-faint hover:text-emerald-600 hover:bg-emerald-50 transition-colors"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  onClick={() => {
                    setSelectedBranch(branch.id);
                    router.push("/admin");
                  }}
                  className="inline-flex items-center gap-1 text-primary text-xs font-bold hover:underline"
                >
                  Dashboard <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}

        {branches.length === 0 && (
          <EmptyState
            icon={<Building2 className="w-8 h-8" />}
            title="No branches found"
            description={isOwner ? "Click “Add Branch” to create your first location." : undefined}
            className="col-span-full rounded-2xl"
          />
        )}
      </div>

      {/* ─── Create / Edit Modal ─── */}
      {isModalOpen && (
        <div className="modal-backdrop fixed inset-0 bg-primary/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="modal-card bg-surface-container-lowest rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex items-center justify-between">
              <h2 className="text-lg font-bold text-on-surface">
                {editingBranch ? "Edit Branch" : "Add Branch"}
              </h2>
              <button onClick={closeModal} className="text-on-surface-faint hover:text-on-surface">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-red-50 text-red-700 text-xs rounded-lg border border-red-100">
                  {error}
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-on-surface">Branch Name (English) *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/50 rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
                  placeholder="e.g. Downtown Branch"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-on-surface">Branch Name (Amharic)</label>
                <input
                  type="text"
                  value={nameAm}
                  onChange={(e) => setNameAm(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/50 rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
                  placeholder="e.g. ዳውንታውን ቅርንጫፍ"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-on-surface">Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/50 rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
                  placeholder="e.g. 123 Main St"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-on-surface">Phone</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/50 rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
                  placeholder="+251 ..."
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-on-surface">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/50 rounded-lg text-sm text-on-surface focus:outline-none focus:border-primary"
                  placeholder="branch@restaurant.com"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-outline-variant/20 flex justify-end gap-3 bg-surface-container/50">
              <button
                onClick={closeModal}
                className="px-4 py-2 text-xs font-semibold text-on-surface-muted hover:text-on-surface transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saveMutation.isPending}
                className="px-4 py-2 bg-primary text-white rounded-lg text-xs font-bold hover:bg-primary-light transition-colors disabled:opacity-50"
              >
                {saveMutation.isPending ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}