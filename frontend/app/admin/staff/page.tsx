"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Pencil,
  Plus,
  Shield,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi, type StaffInput } from "@/lib/api/admin";
import { adminErrorMessage } from "@/lib/adminErrors";
import type { Staff, UserRole } from "@/types";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import Modal from "@/components/shared/Modal";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import Button from "@/components/shared/Button";
import { useToast } from "@/components/shared/Toast";
import { USER_ROLE_LABELS, labelOf } from "@/lib/labels";

interface StaffFormState {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  branchIds: string[];
  isActive: boolean;
}

const EMPTY_FORM: StaffFormState = {
  name: "",
  email: "",
  password: "",
  role: "ADMIN",
  branchIds: [],
  isActive: true,
};

export default function AdminStaffPage() {
  const { selectedBranch, branches, userRole } = useBranch();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const isOwner = userRole === "OWNER";

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Staff | null>(null);
  const [form, setForm] = useState<StaffFormState>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<Staff | null>(null);

  const { data: staff = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["adminStaff", selectedBranch?.id ?? "all"],
    queryFn: () => adminApi.getStaff(),
  });

  const { data: me } = useQuery({
    queryKey: ["adminUser"],
    queryFn: () => adminApi.getMe(),
    retry: false,
  });

  const branchName = useMemo(() => {
    const map = new Map(branches.map((b) => [b.id, b]));
    return (branchId: string) => {
      const branch = map.get(branchId);
      return branch ? t(branch.name, branch.nameAm, branch.nameOm) : "";
    };
  }, [branches, t]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminStaff"] });
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      role: "ADMIN",
      branchIds: selectedBranch ? [selectedBranch.id] : [],
    });
    setModalOpen(true);
  };

  const openEdit = (member: Staff) => {
    setEditing(member);
    setForm({
      name: member.name,
      email: member.email,
      password: "",
      role: isOwner ? member.role : "ADMIN",
      branchIds: member.branchIds ?? [],
      isActive: member.isActive,
    });
    setModalOpen(true);
  };

  const toggleBranch = (branchId: string) => {
    setForm((prev) => ({
      ...prev,
      branchIds: prev.branchIds.includes(branchId)
        ? prev.branchIds.filter((id) => id !== branchId)
        : [...prev.branchIds, branchId],
    }));
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload: StaffInput = {
        name: form.name.trim(),
        email: form.email.trim(),
        role: isOwner ? form.role : "ADMIN",
        branchIds: form.branchIds,
        isActive: form.isActive,
      };
      if (form.password.trim()) {
        payload.password = form.password;
      }
      if (editing) {
        return adminApi.updateStaff(editing.id, payload);
      }
      if (!payload.password) {
        throw new Error(t("A password is required for new staff.", "ለአዲስ ሰራተኛ የይለፍ ቃል ያስፈልጋል።", "Hojjetaa haaraaf jechi darbii barbaachisa."));
      }
      return adminApi.createStaff(payload);
    },
    onSuccess: () => {
      invalidate();
      setModalOpen(false);
      setEditing(null);
      toast({
        title: editing ? t("Staff member updated", "ሰራተኛ ተሻሽሏል", "Hojjetaan haaromfameera") : t("Staff member created", "ሰራተኛ ተፈጥሯል", "Hojjetaan uumameera"),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not save staff member", "ሰራተኛውን ማስቀመጥ አልተቻለም", "Hojjetaa olkaawuu hin dandeenye"),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteStaff(id),
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      toast({ title: t("Staff member removed", "ሰራተኛ ተወግዷል", "Hojjetaan haqameera"), type: "success" });
    },
    onError: (err: Error) => {
      setDeleteTarget(null);
      toast({
        title: t("Could not remove staff member", "ሰራተኛውን ማስወገድ አልተቻለም", "Hojjetaa haquu hin dandeenye"),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const submitDisabled =
    saveMutation.isPending ||
    !form.name.trim() ||
    !form.email.trim() ||
    (!editing && !form.password.trim());

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">
            {t("Staff", "ሰራተኞች", "Hojjettoota")}
          </h1>
          <p className="text-xs text-on-surface-muted font-medium mt-1">
            {t("Owners see every branch. Admins only see the branches assigned to them.", "ባለቤቶች ሁሉንም ቅርንጫፎች ያያሉ። አስተዳዳሪዎች የተመደቡላቸውን ቅርንጫፎች ብቻ ያያሉ።", "Abbootiin qabeenyaa dameewwan hunda ilaalu. Bulchitoonni dameewwan isaaniif ramadaman qofa ilaalu.")}
          </p>
        </div>
        <Button onClick={openCreate} icon={<Plus className="w-4 h-4" />}>
          {t("New Staff Member", "አዲስ ሰራተኛ", "Hojjetaa Haaraa")}
        </Button>
      </div>

      <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-outline-variant/40">
          <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
            <Users className="w-4 h-4 text-on-surface-faint" />
            {staff.length}{" "}
            {t(
              staff.length === 1 ? "staff member" : "staff members",
              staff.length === 1 ? "የሰራተኛ አባል" : "የሰራተኞች አባላት",
              staff.length === 1 ? "miseensa hojjettootaa" : "miseensota hojjettootaa",
            )}
          </div>
        </div>

        {isLoading && (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-on-surface-faint">
            <LoadingSpinner size="sm" label={t("Loading staff…", "ሰራተኞችን በመጫን ላይ…", "Hojjettoota fe'aa jira…")} />
            {t("Loading staff…", "ሰራተኞችን በመጫን ላይ…", "Hojjettoota fe'aa jira…")}
          </div>
        )}

        {isError && !isLoading && (
          <ErrorState
            title={t("Failed to load staff", "ሰራተኞችን መጫን አልተሳካም", "Hojjettoota fe'uu hin milkoofne")}
            onRetry={() => refetch()}
            className="py-8"
          />
        )}

        {!isLoading && !isError && staff.length === 0 && (
          <EmptyState
            icon={<Users className="w-7 h-7" />}
            title={t("No staff yet", "እስካሁን ሰራተኛ የለም", "Ammaaf hojjetaan hin jiru")}
            description={t("Add an admin to help manage a branch.", "ቅርንጫፍ እንዲያስተዳድር አስተዳዳሪ ጨምር።", "Damee bulchuuf bulchaa dabali.")}
            className="py-10"
          />
        )}

        {!isLoading && !isError && staff.length > 0 && (
          <div className="divide-y divide-outline-variant/40">
            {staff.map((member) => {
              const canManage =
                isOwner || (member.role !== "OWNER" && member.id !== me?.id);
              const isSelf = member.id === me?.id;
              return (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center gap-3 px-5 py-3.5"
                >
                  <div className="w-9 h-9 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-bold text-xs shrink-0">
                    {member.name.charAt(0).toUpperCase()}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-on-surface">
                        {member.name}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                          member.role === "OWNER"
                            ? "border-primary/25 bg-primary-container text-on-primary-container"
                            : "border-info/25 bg-info-container text-on-info-container"
                        }`}
                      >
                        <Shield className="w-3 h-3" />
                        {t(...labelOf(USER_ROLE_LABELS, member.role))}
                      </span>
                      {!member.isActive && (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-outline-variant/50 bg-surface-container text-on-surface-muted">
                          {t("Inactive", "የቦረቀ", "Dhaabate")}
                        </span>
                      )}
                      {isSelf && (
                        <span className="text-[10px] font-semibold text-on-surface-faint">
                          ({t("You", "እርስዎ", "Ati")})
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-on-surface-muted mt-0.5">
                      {member.email}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      {member.role === "OWNER" ? (
                        <span className="text-[10px] font-semibold text-on-surface-faint">
                          {t("All branches", "ሁሉም ቅርንጫፎች", "Dameewwan hunda")}
                        </span>
                      ) : member.branchIds.length > 0 ? (
                        member.branchIds.map((id) => (
                          <span
                            key={id}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-surface-container text-on-surface-muted"
                          >
                            <Building2 className="w-3 h-3" />
                            {branchName(id) || t("Branch", "ቅርንጫፍ", "Damee")}
                          </span>
                        ))
                      ) : (
                        <span className="text-[10px] font-semibold text-warning">
                          {t("No branches assigned", "የተመደበ ቅርንጫፍ የለም", "Dameen ramadame hin jiru")}
                        </span>
                      )}
                    </div>
                  </div>

                  {canManage && (
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm" className="min-h-11"
                        onClick={() => openEdit(member)}
                        icon={<Pencil className="w-3.5 h-3.5" />}
                      >
                        {t("Edit", "አርትዕ", "Gulaali")}
                      </Button>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(member)}
                          className="flex h-11 w-11 items-center justify-center rounded-xl text-danger transition-colors hover:bg-danger-container"
                          aria-label={t("Remove", "አስወግድ", "Haqi")}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        title={editing ? t("Edit Staff Member", "ሰራተኛ አርትዕ", "Hojjetaa Gulaali") : t("New Staff Member", "አዲስ ሰራተኛ", "Hojjetaa Haaraa")}
        size="md"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!submitDisabled) saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="staff-name" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Name", "ስም", "Maqaa")} *
              </label>
              <input
                id="staff-name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="staff-email" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Email", "ኢሜይል", "Imeelii")} *
              </label>
              <input
                id="staff-email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="staff-password" className="block text-xs font-semibold text-on-surface mb-1">
                {editing ? t("New password (optional)", "አዲስ የይለፍ ቃል (አማራጭ)", "Jecha darbii haaraa (filannoo)") : t("Password", "የይለፍ ቃል", "Jecha Darbii")}
                {!editing && " *"}
              </label>
              <input
                id="staff-password"
                type="password"
                autoComplete="new-password"
                required={!editing}
                value={form.password}
                onChange={(e) =>
                  setForm({ ...form, password: e.target.value })
                }
                placeholder={editing ? t("Leave blank to keep current", "የአሁኑን ለማቆየት ባዶ ይተዉ", "Kan ammaa tursuuf duwwaa dhiisi") : undefined}
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="staff-role" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Role", "ሚና", "Gahee")}
              </label>
              <select
                id="staff-role"
                value={isOwner ? form.role : "ADMIN"}
                disabled={!isOwner}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value as UserRole })
                }
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none disabled:opacity-60"
              >
                <option value="ADMIN">{t("Admin", "አስተዳዳሪ", "Bulchaa")}</option>
                {isOwner && <option value="OWNER">{t("Owner", "ባለቤት", "Abbaa Qabeenyaa")}</option>}
              </select>
              {!isOwner && (
                <p className="text-[10px] text-on-surface-faint mt-1">
                  {t("Only the owner can create or assign owners.", "ባለቤት ብቻ ባለቤቶችን መፍጠር ወይም መመደብ ይችላል።", "Abbaa qabeenyaa qofti abbootii qabeenyaa uumuu ykn ramaduu danda'a.")}
                </p>
              )}
            </div>
          </div>

          <div>
            <p className="block text-xs font-semibold text-on-surface mb-1.5">
              {t("Assigned branches", "የተመደቡ ቅርንጫፎች", "Dameewwan ramadaman")}
            </p>
            {form.role === "OWNER" && isOwner ? (
              <p className="text-[11px] text-on-surface-muted rounded-xl border border-outline-variant/40 bg-surface-container/40 px-3 py-2">
                {t("Owners automatically have access to all branches.", "ባለቤቶች በራስ-ሰር ለሁሉም ቅርንጫፎች መዳረሻ አላቸው።", "Abbootiin qabeenyaa ofumaan dameewwan hundaaf access qabu.")}
              </p>
            ) : branches.length === 0 ? (
              <p className="text-[11px] text-on-surface-muted">
                {t("No branches available to assign.", "ለመመደብ የሚገኝ ቅርንጫፍ የለም።", "Damee ramaduuf argamu hin jiru.")}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {branches.map((branch) => (
                  <label
                    key={branch.id}
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/50 bg-surface-container-lowest px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container/50"
                  >
                    <input
                      type="checkbox"
                      checked={form.branchIds.includes(branch.id)}
                      onChange={() => toggleBranch(branch.id)}
                      className="rounded border-outline-variant"
                    />
                    <Building2 className="w-3.5 h-3.5 text-on-surface-faint" />
                    {t(branch.name, branch.nameAm, branch.nameOm)}
                  </label>
                ))}
              </div>
            )}
          </div>

          <label className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-on-surface">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="rounded border-outline-variant"
            />
            {form.isActive ? (
              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                {t("Active — can sign in", "ንቁ — መግባት ይችላል", "Socho'aa — seenuu danda'a")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <UserX className="w-3.5 h-3.5 text-on-surface-faint" />
                {t("Inactive — cannot sign in", "የቦረቀ — መግባት አይችልም", "Dhaabate — seenuu hin danda'u")}
              </span>
            )}
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm" className="min-h-11"
              onClick={() => {
                setModalOpen(false);
                setEditing(null);
              }}
              disabled={saveMutation.isPending}
            >
              {t("Cancel", "ሰርዝ", "Haqi")}
            </Button>
            <Button
              type="submit"
              size="sm" className="min-h-11"
              loading={saveMutation.isPending}
              disabled={submitDisabled}
            >
              {editing ? t("Save changes", "ለውጦችን አስቀምጥ", "Jijjiirama olkaa'i") : t("Create", "ፍጠር", "Uumi")}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        title={t("Remove staff member?", "ሰራተኛውን ማስወገድ?", "Hojjetaa haquu?")}
        description={
          deleteTarget
            ? `${t("Remove", "አስወግድ", "Haqi")} ${deleteTarget.name} (${deleteTarget.email})? ${t("They will immediately lose access.", "ወዲያውኑ መዳረሻቸውን ያጣሉ።", "Battaluma access isaanii ni dhabu.")}`
            : undefined
        }
        confirmLabel={t("Remove", "አስወግድ", "Haqi")}
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
