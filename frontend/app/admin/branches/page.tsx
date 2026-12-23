"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Clock,
  Copy,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Trash2,
  Truck,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi, type BranchInput } from "@/lib/api/admin";
import type { Branch } from "@/types";
import EmptyState from "@/components/shared/EmptyState";
import Modal from "@/components/shared/Modal";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import Button from "@/components/shared/Button";
import { useToast } from "@/components/shared/Toast";

interface BranchFormState {
  name: string;
  nameAm: string;
  nameOm: string;
  tin: string;
  slug: string;
  description: string;
  address: string;
  phone: string;
  email: string;
  websiteUrl: string;
  taxRate: string;
  isOpen: boolean;
  isAcceptingOrders: boolean;
  deliveryEnabled: boolean;
  deliveryHours: string;
  telegramGroupId: string;
}

const EMPTY_FORM: BranchFormState = {
  name: "",
  nameAm: "",
  nameOm: "",
  tin: "",
  slug: "",
  description: "",
  address: "",
  phone: "",
  email: "",
  websiteUrl: "",
  taxRate: "15",
  isOpen: true,
  isAcceptingOrders: true,
  deliveryEnabled: false,
  deliveryHours: "",
  telegramGroupId: "",
};

export default function AdminBranchesPage() {
  const { branches, userRole, refreshBranches } = useBranch();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const isOwner = userRole === "OWNER";

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [form, setForm] = useState<BranchFormState>(EMPTY_FORM);
  const [deactivateTarget, setDeactivateTarget] = useState<Branch | null>(null);
  const [copyTarget, setCopyTarget] = useState<Branch | null>(null);
  const [copySourceId, setCopySourceId] = useState("");
  const [copyReplace, setCopyReplace] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (branch: Branch) => {
    setEditing(branch);
    setForm({
      name: branch.name,
      nameAm: branch.nameAm ?? "",
      nameOm: branch.nameOm ?? "",
      tin: branch.tin ?? "",
      slug: branch.slug ?? "",
      description: branch.description ?? "",
      address: branch.address ?? "",
      phone: branch.phone ?? "",
      email: branch.email ?? "",
      websiteUrl: branch.websiteUrl ?? "",
      taxRate: String(branch.taxRate ?? 15),
      isOpen: branch.isOpen ?? true,
      isAcceptingOrders: branch.isAcceptingOrders ?? true,
      deliveryEnabled: Boolean(branch.deliveryEnabled),
      deliveryHours: branch.deliveryHours ?? "",
      telegramGroupId: branch.telegramGroupId ?? "",
    });
    setModalOpen(true);
  };

  const invalidateAll = async () => {
    await refreshBranches();
    queryClient.invalidateQueries({ queryKey: ["adminDashboard"] });
    queryClient.invalidateQueries({ queryKey: ["adminSettings"] });
    queryClient.invalidateQueries({ queryKey: ["adminCategories"] });
    queryClient.invalidateQueries({ queryKey: ["adminFoods"] });
    queryClient.invalidateQueries({ queryKey: ["adminTables"] });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload: BranchInput = {
        name: form.name.trim(),
        nameAm: form.nameAm.trim() || undefined,
        nameOm: form.nameOm.trim() || undefined,
        tin: form.tin.trim() || undefined,
        ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
        description: form.description.trim() || undefined,
        address: form.address.trim() || undefined,
        phone: form.phone.trim() || undefined,
        email: form.email.trim() || undefined,
        websiteUrl: form.websiteUrl.trim() || undefined,
        taxRate: Number(form.taxRate) || 15,
        isOpen: form.isOpen,
        isAcceptingOrders: form.isAcceptingOrders,
        deliveryEnabled: form.deliveryEnabled,
        deliveryHours: form.deliveryHours.trim() || undefined,
        telegramGroupId: form.telegramGroupId.trim() || undefined,
      };
      return editing
        ? adminApi.updateBranch(editing.id, payload)
        : adminApi.createBranch(payload);
    },
    onSuccess: async () => {
      await invalidateAll();
      setModalOpen(false);
      setEditing(null);
      toast({
        title: editing ? t("Branch updated") : t("Branch created"),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not save branch"),
        description: err.message,
        type: "error",
      });
    },
  });

  const openCopy = (branch: Branch) => {
    const other = branches.find((b) => b.id !== branch.id && b.isActive);
    setCopyTarget(branch);
    setCopySourceId(other?.id ?? "");
    setCopyReplace(false);
  };

  const copyMutation = useMutation({
    mutationFn: () => {
      if (!copyTarget || !copySourceId) {
        throw new Error(t("Choose a source branch"));
      }
      return adminApi.copyBranchMenu(copyTarget.id, copySourceId, copyReplace);
    },
    onSuccess: async (result) => {
      await invalidateAll();
      setCopyTarget(null);
      toast({
        title: t("Menu copied"),
        description: `${result.copiedCategories} ${t("categories")} · ${result.copiedFoods} ${t("items")}`,
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not copy menu"),
        description: err.message,
        type: "error",
      });
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteBranch(id),
    onSuccess: async () => {
      await invalidateAll();
      setDeactivateTarget(null);
      toast({
        title: t("Branch deactivated"),
        description: t("It no longer appears to customers or staff."),
        type: "success",
      });
    },
    onError: (err: Error) => {
      setDeactivateTarget(null);
      toast({
        title: t("Could not deactivate branch"),
        description: err.message,
        type: "error",
      });
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">
            {t("Branches")}
          </h1>
          <p className="text-xs text-on-surface-muted font-medium mt-1">
            {t("Each branch has its own menu, tables, payment accounts and delivery zones.")}
          </p>
        </div>
        {isOwner && (
          <Button onClick={openCreate} icon={<Plus className="w-4 h-4" />}>
            {t("New Branch")}
          </Button>
        )}
      </div>

      {!isOwner && (
        <div className="rounded-xl border border-outline-variant/50 bg-surface-container/60 px-4 py-3 text-xs text-on-surface-muted">
          {t(
            "Only the owner can create, edit or deactivate branches. You can view the branches assigned to you.",
          )}
        </div>
      )}

      {branches.length === 0 ? (
        <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest">
          <EmptyState
            icon={<Building2 className="w-7 h-7" />}
            title={t("No branches yet")}
            description={t("Create your first branch to start building the menu.")}
            className="py-12"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {branches.map((branch) => (
            <div
              key={branch.id}
              className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden"
            >
              <div className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-on-surface truncate">
                      {t(branch.name, branch.nameAm, branch.nameOm)}
                    </h2>
                    <p className="text-[11px] text-on-surface-faint font-medium mt-0.5">
                      /{branch.slug}
                      {branch.nameAm ? ` · ${branch.nameAm}` : ""}
                      {branch.nameOm ? ` · ${branch.nameOm}` : ""}
                      {branch.tin ? ` · TIN ${branch.tin}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 justify-end shrink-0">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                        !branch.isActive
                          ? "border-outline-variant/50 bg-surface-container text-on-surface-muted"
                          : branch.isOpen
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-amber-200 bg-amber-50 text-amber-700"
                      }`}
                    >
                      {!branch.isActive
                        ? t("Inactive")
                        : branch.isOpen
                          ? t("Open")
                          : t("Closed")}
                    </span>
                    {branch.isActive && !branch.isAcceptingOrders && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-amber-700">
                        {t("Not accepting")}
                      </span>
                    )}
                  </div>
                </div>

                {branch.description && (
                  <p className="text-xs text-on-surface-muted leading-relaxed line-clamp-2">
                    {branch.description}
                  </p>
                )}

                <div className="space-y-1.5 text-xs text-on-surface-muted">
                  {branch.address && (
                    <p className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-on-surface-faint" />
                      {branch.address}
                    </p>
                  )}
                  {branch.phone && (
                    <p className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 shrink-0 text-on-surface-faint" />
                      {branch.phone}
                    </p>
                  )}
                  {branch.operatingHours && (
                    <p className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 shrink-0 text-on-surface-faint" />
                      {branch.operatingHours}
                    </p>
                  )}
                  <p className="flex items-center gap-2">
                    <Truck className="w-3.5 h-3.5 shrink-0 text-on-surface-faint" />
                    {branch.deliveryEnabled
                      ? `${t("Delivery enabled")}${
                          branch.deliveryHours
                            ? ` · ${branch.deliveryHours}`
                            : ""
                        }`
                      : t("Delivery disabled")}
                  </p>
                </div>
              </div>

              {branch.isActive && (isOwner || branches.length > 1) && (
                <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3 border-t border-outline-variant/40 bg-surface-container/30">
                  {branches.some((b) => b.id !== branch.id && b.isActive) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openCopy(branch)}
                      icon={<Copy className="w-3.5 h-3.5" />}
                    >
                      {t("Copy menu")}
                    </Button>
                  )}
                  {isOwner && (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEdit(branch)}
                        icon={<Pencil className="w-3.5 h-3.5" />}
                      >
                        {t("Edit")}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeactivateTarget(branch)}
                        icon={<Trash2 className="w-3.5 h-3.5" />}
                        className="text-rose-600"
                      >
                        {t("Deactivate")}
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t("Edit Branch") : t("New Branch")}
        description={
          editing
            ? t("Update branch details. Menu settings live in Settings.")
            : t("Create a new branch. You can refine its settings afterwards.")
        }
        size="lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.name.trim() || saveMutation.isPending) return;
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="branch-name" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Name")} *
              </label>
              <input
                id="branch-name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-name-am" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Amharic name")}
              </label>
              <input
                id="branch-name-am"
                value={form.nameAm}
                onChange={(e) => setForm({ ...form, nameAm: e.target.value })}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-name-om" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Afaan Oromoo name")}
              </label>
              <input
                id="branch-name-om"
                value={form.nameOm}
                onChange={(e) => setForm({ ...form, nameOm: e.target.value })}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-tin" className="block text-xs font-semibold text-on-surface mb-1">
                {t("TIN (optional, printed on receipts)", "የቲን ቁጥር (አማራጭ፣ በደረሰኝ ላይ ይታተማል)", "Lakkoofsa TIN (filannoo, nagahee irratti maxxanfama)")}
              </label>
              <input
                id="branch-tin"
                value={form.tin}
                onChange={(e) => setForm({ ...form, tin: e.target.value })}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-slug" className="block text-xs font-semibold text-on-surface mb-1">
                {t("URL slug")}
              </label>
              <input
                id="branch-slug"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder={t("e.g. bole (auto-generated if empty)")}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-tax" className="block text-xs font-semibold text-on-surface mb-1">
                {t("VAT rate (%)")}
              </label>
              <input
                id="branch-tax"
                type="number"
                min={0}
                max={100}
                value={form.taxRate}
                onChange={(e) => setForm({ ...form, taxRate: e.target.value })}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="branch-description" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Description")}
            </label>
            <textarea
              id="branch-description"
              rows={2}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="branch-address" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Address")}
              </label>
              <input
                id="branch-address"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-phone" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Phone")}
              </label>
              <input
                id="branch-phone"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-email" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Email")}
              </label>
              <input
                id="branch-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-website" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Website URL")}
              </label>
              <input
                id="branch-website"
                type="url"
                value={form.websiteUrl}
                onChange={(e) =>
                  setForm({ ...form, websiteUrl: e.target.value })
                }
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-delivery-hours" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Delivery hours")}
              </label>
              <input
                id="branch-delivery-hours"
                value={form.deliveryHours}
                onChange={(e) =>
                  setForm({ ...form, deliveryHours: e.target.value })
                }
                placeholder={t("e.g. 11:00 – 21:30")}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-telegram" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Telegram group ID")}
              </label>
              <input
                id="branch-telegram"
                value={form.telegramGroupId}
                onChange={(e) =>
                  setForm({ ...form, telegramGroupId: e.target.value })
                }
                placeholder={t("e.g. -1001234567890")}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1">
            <label className="flex items-center gap-2 text-xs font-semibold text-on-surface">
              <input
                type="checkbox"
                checked={form.isOpen}
                onChange={(e) => setForm({ ...form, isOpen: e.target.checked })}
                className="rounded border-outline-variant"
              />
              {t("Open")}
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-on-surface">
              <input
                type="checkbox"
                checked={form.isAcceptingOrders}
                onChange={(e) =>
                  setForm({ ...form, isAcceptingOrders: e.target.checked })
                }
                className="rounded border-outline-variant"
              />
              {t("Accepting orders")}
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-on-surface">
              <input
                type="checkbox"
                checked={form.deliveryEnabled}
                onChange={(e) =>
                  setForm({ ...form, deliveryEnabled: e.target.checked })
                }
                className="rounded border-outline-variant"
              />
              {t("Delivery enabled")}
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setModalOpen(false)}
              disabled={saveMutation.isPending}
            >
              {t("Cancel")}
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={saveMutation.isPending}
              disabled={saveMutation.isPending || !form.name.trim()}
            >
              {editing ? t("Save changes") : t("Create Branch")}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(copyTarget)}
        onClose={() => setCopyTarget(null)}
        title={t("Copy menu from another branch")}
        description={
          copyTarget
            ? `${t("Copy categories and items into")} "${copyTarget.name}".`
            : undefined
        }
        size="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!copySourceId || copyMutation.isPending) return;
            copyMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="copy-source"
              className="block text-xs font-semibold text-on-surface mb-1"
            >
              {t("Source branch")}
            </label>
            <select
              id="copy-source"
              value={copySourceId}
              onChange={(e) => setCopySourceId(e.target.value)}
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="">{t("Select a branch")}</option>
              {branches
                .filter((b) => b.isActive && b.id !== copyTarget?.id)
                .map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {t(branch.name, branch.nameAm, branch.nameOm)}
                  </option>
                ))}
            </select>
          </div>

          <label className="flex items-start gap-2 text-xs text-on-surface">
            <input
              type="checkbox"
              checked={copyReplace}
              onChange={(e) => setCopyReplace(e.target.checked)}
              className="mt-0.5 rounded border-outline-variant"
            />
            <span>
              {t(
                "Replace the existing menu in this branch (categories and items are removed first).",
              )}
            </span>
          </label>

          {copyReplace && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
              {t(
                "Existing categories and items in the target branch will be deleted and replaced by the source branch's menu. Tables and settings are not changed.",
              )}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setCopyTarget(null)}
              disabled={copyMutation.isPending}
            >
              {t("Cancel")}
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={copyMutation.isPending}
              disabled={copyMutation.isPending || !copySourceId}
            >
              {t("Copy menu")}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={() => {
          if (deactivateTarget) deactivateMutation.mutate(deactivateTarget.id);
        }}
        title={t("Deactivate branch?")}
        description={
          deactivateTarget
            ? `${t("Deactivate")} "${deactivateTarget.name}"? ${t("Past orders are kept, but the branch is hidden from customers and staff who are not assigned to it.")}`
            : undefined
        }
        confirmLabel={t("Deactivate")}
        variant="danger"
        loading={deactivateMutation.isPending}
      />
    </div>
  );
}
