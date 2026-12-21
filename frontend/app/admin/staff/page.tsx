"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useBranch } from "@/contexts/BranchContext";
import { adminApi } from "@/lib/api/admin";
import { Plus, Edit2, Search, Trash2, X } from "lucide-react";
import type { Staff } from "@/types";
import { StaffCard } from "@/components/admin/StaffCard";
import ExportButton, { type ExportAction } from "@/components/admin/ExportButton";
import { toCSV, downloadCSV, dateStamp } from "@/lib/export/csv";
import { printSelector } from "@/lib/export/pdf";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";

type RoleFilter = "ALL" | "OWNER" | "MANAGER" | "CASHIER" | "WAITER";

const ROLE_FILTERS: { label: string; value: RoleFilter }[] = [
  { label: "All", value: "ALL" },
  { label: "Owners", value: "OWNER" },
  { label: "Managers", value: "MANAGER" },
  { label: "Cashiers", value: "CASHIER" },
  { label: "Waiters", value: "WAITER" },
];

export default function AdminStaffPage() {
  const { selectedBranch, branches, canSwitchBranch } = useBranch();
  const queryClient = useQueryClient();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<Staff | null>(null);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  // Form State
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("WAITER");
  const [assignBranchId, setAssignBranchId] = useState("");
  const [error, setError] = useState("");

  const { data: staffList, isLoading } = useQuery({
    queryKey: ["adminStaff", selectedBranch?.id],
    queryFn: () => adminApi.getStaff(selectedBranch?.id),
  });

  const saveMutation = useMutation({
    mutationFn: async (data: {
      name: string;
      email: string;
      role: string;
      branchId?: string | null;
      password?: string;
    }) => {
      if (editingStaff) {
        return adminApi.updateStaff(editingStaff.id, data);
      } else {
        return adminApi.createStaff(data);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminStaff"] });
      closeModal();
    },
    onError: (err: Error) => {
      setError(err.message || "An error occurred");
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteStaff(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminStaff"] });
    }
  });

  const openModal = (staff?: Staff) => {
    setError("");
    if (staff) {
      setEditingStaff(staff);
      setName(staff.name);
      setEmail(staff.email);
      setRole(staff.role);
      setAssignBranchId(staff.branchId || "");
      setPassword(""); // Don't prefill password
    } else {
      setEditingStaff(null);
      setName("");
      setEmail("");
      setRole("WAITER");
      setAssignBranchId(selectedBranch?.id || "");
      setPassword("");
    }
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingStaff(null);
  };

  const handleSave = () => {
    setError("");
    if (!name || !email || (!editingStaff && !password)) {
      setError("Please fill all required fields");
      return;
    }
    
    const payload: {
      name: string;
      email: string;
      role: string;
      branchId?: string | null;
      password?: string;
    } = { name, email, role, branchId: assignBranchId || null };
    if (password) payload.password = password; // Only send password if provided

    saveMutation.mutate(payload);
  };

  const normalizedSearch = searchQuery.toLowerCase().trim();

  const filteredStaff = (staffList || []).filter((staff: Staff) => {
    const matchesRole = roleFilter === "ALL" || staff.role === roleFilter;
    const matchesSearch =
      !normalizedSearch ||
      (staff.name || "").toLowerCase().includes(normalizedSearch) ||
      (staff.email || "").toLowerCase().includes(normalizedSearch);
    return matchesRole && matchesSearch;
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12">
        <LoadingSpinner size="md" label="Loading staff…" />
      </div>
    );
  }

  const branchNameFor = (staff: Staff) =>
    staff.branchId
      ? branches.find((b) => b.id === staff.branchId)?.name
      : undefined;

  const handleExport = async (action: ExportAction) => {
    const rows = filteredStaff.map((staff: Staff) => ({
      Staff: staff.name,
      Email: staff.email,
      Role: staff.role,
      Branch: branchNameFor(staff) || "Global",
    }));

    if (action === "csv") {
      downloadCSV(`staff-${dateStamp()}.csv`, toCSV(rows));
    } else if (action === "print") {
      await printSelector("#staff-list-print", `Staff · ${filteredStaff.length} members`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">Staff Management</h1>
          <p className="text-xs text-on-surface-muted mt-1">Manage team members, roles, and branch assignments.</p>
        </div>
        <div className="flex items-center gap-2">
          <ExportButton onExport={handleExport} allowPdf={false} label="Export" />
          <button
            onClick={() => openModal()}
            className="inline-flex items-center space-x-2 px-4 py-2.5 bg-primary text-white rounded-xl text-xs font-bold hover:bg-primary transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Staff</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-3 md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-faint" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name or email..."
            className="w-full pl-9 pr-3 py-2.5 border border-outline-variant/50 rounded-xl text-sm text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:border-primary bg-surface-container-lowest"
          />
        </div>

        <div className="flex gap-1.5">
          {ROLE_FILTERS.map((filter) => (
            <button
              key={filter.value}
              onClick={() => setRoleFilter(filter.value)}
              className={`px-3 py-2 rounded-lg text-xs font-bold transition-colors ${
                roleFilter === filter.value
                  ? "bg-primary text-white"
                  : "bg-surface-container-lowest text-on-surface-muted border border-outline-variant/50 hover:border-outline"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      <div id="staff-list-print">
      {filteredStaff.length === 0 ? (
        <div className="bg-surface-container-lowest border border-outline-variant/40 rounded-2xl py-12 text-center">
          <p className="text-sm text-on-surface-muted font-semibold">
            {searchQuery || roleFilter !== "ALL"
              ? "No staff match your filters."
              : "No staff found."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredStaff.map((staff: Staff) => (
            <div key={staff.id} className="group relative">
              <StaffCard staff={staff} branchName={branchNameFor(staff)} />

              <div className="absolute top-3 right-3 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                <button
                  onClick={() => openModal(staff)}
                  className="p-2 bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors shadow-sm cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    if (confirm("Are you sure you want to delete this staff member?")) {
                      deleteMutation.mutate(staff.id);
                    }
                  }}
                  className="p-2 bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shadow-sm cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      </div>

      {isModalOpen && (
        <div className="modal-backdrop fixed inset-0 bg-primary/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="modal-card bg-surface-container-lowest rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-outline-variant/40 flex items-center justify-between">
              <h2 className="text-lg font-bold text-on-surface">
                {editingStaff ? "Edit Staff" : "Add Staff"}
              </h2>
              <button
                onClick={closeModal}
                className="text-on-surface-faint hover:text-on-surface-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-red-50 text-red-700 text-xs rounded-lg border border-red-100">
                  {error}
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-on-surface-muted">Full Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 border border-outline-variant/50 rounded-lg text-sm focus:outline-none focus:border-primary"
                  placeholder="e.g. John Doe"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-on-surface-muted">Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-outline-variant/50 rounded-lg text-sm focus:outline-none focus:border-primary"
                  placeholder="john@example.com"
                />
              </div>
              {!editingStaff && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-on-surface-muted">Password</label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-outline-variant/50 rounded-lg text-sm focus:outline-none focus:border-primary"
                    placeholder="Enter temporary password"
                  />
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-on-surface-muted">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full px-3 py-2 border border-outline-variant/50 rounded-lg text-sm focus:outline-none focus:border-primary"
                >
                  <option value="MANAGER">Manager</option>
                  <option value="CASHIER">Cashier</option>
                  <option value="WAITER">Waiter</option>
                  <option value="OWNER">Owner</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-on-surface-muted">Assigned Branch</label>
                <select
                  value={assignBranchId}
                  onChange={(e) => setAssignBranchId(e.target.value)}
                  className="w-full px-3 py-2 border border-outline-variant/50 rounded-lg text-sm focus:outline-none focus:border-primary"
                  disabled={!canSwitchBranch}
                >
                  <option value="">Global / No Branch</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-outline-variant/40 flex justify-end space-x-3 bg-surface-container">
              <button
                onClick={closeModal}
                className="px-4 py-2 text-xs font-semibold text-on-surface-muted hover:text-on-surface transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saveMutation.isPending}
                className="px-4 py-2 bg-primary text-white rounded-lg text-xs font-bold hover:bg-primary transition-colors disabled:opacity-50"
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