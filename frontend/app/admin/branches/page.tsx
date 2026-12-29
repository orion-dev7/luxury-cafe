"use client";

import { useState } from "react";
import Image from "next/image";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Clock,
  Copy,
  Download,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Printer,
  QrCode,
  Trash2,
  Truck,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi, type BranchInput } from "@/lib/api/admin";
import { adminErrorMessage } from "@/lib/adminErrors";
import type { Branch, BranchQr } from "@/types";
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
  const [qrTarget, setQrTarget] = useState<Branch | null>(null);
  const [qrData, setQrData] = useState<BranchQr | null>(null);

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
        title: editing ? t("Branch updated", "ቅርንጫፍ ተሻሽሏል", "Dameen haaromfameera") : t("Branch created", "ቅርንጫፍ ተፈጥሯል", "Dameen uumameera"),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not save branch", "ቅርንጫፉን ማስቀመጥ አልተቻለም", "Damee olkaawuu hin dandeenye"),
        description: adminErrorMessage(err, t),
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

  const qrMutation = useMutation({
    mutationFn: (branchId: string) => adminApi.getBranchQr(branchId),
    onSuccess: (data) => setQrData(data),
    onError: (err: Error) => {
      setQrTarget(null);
      setQrData(null);
      toast({
        title: t(
          "Could not generate QR code",
          "QR ኮድ መፍጠር አልተቻለም",
          "QR koodii uumuu hin dandeenye",
        ),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const openQr = (branch: Branch) => {
    setQrTarget(branch);
    setQrData(null);
    qrMutation.mutate(branch.id);
  };

  const closeQr = () => {
    setQrTarget(null);
    setQrData(null);
  };

  const copyQrUrl = async () => {
    if (!qrData) return;
    try {
      await navigator.clipboard.writeText(qrData.url);
      toast({
        title: t("Link copied", "አገናኙ ተቀድቷል", "Liinkiin garagalfameera"),
        type: "success",
      });
    } catch {
      toast({
        title: t(
          "Could not copy link",
          "አገናኙን መቅዳት አልተቻለም",
          "Liinkii garagalchuu hin dandeenye",
        ),
        type: "error",
      });
    }
  };

  const downloadQr = () => {
    if (!qrData) return;
    const link = document.createElement("a");
    link.href = qrData.qrDataUrl;
    link.download = `${qrData.slug}-menu-qr.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const copyMutation = useMutation({
    mutationFn: () => {
      if (!copyTarget || !copySourceId) {
        throw new Error(t("Choose a source branch", "ምንጭ ቅርንጫፍ ይምረጡ", "Damee madda filadhu"));
      }
      return adminApi.copyBranchMenu(copyTarget.id, copySourceId, copyReplace);
    },
    onSuccess: async (result) => {
      await invalidateAll();
      setCopyTarget(null);
      toast({
        title: t("Menu copied", "ምናሌ ተቀድቷል", "Menyuun garagalfameera"),
        description: `${result.copiedCategories} ${t("categories", "ምድቦች", "ramaddiiwwan")} · ${result.copiedFoods} ${t("items", "እቃዎች", "meeshaalee")}`,
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not copy menu", "ምናሌውን መቅዳት አልተቻለም", "Menyuu garagalchuu hin dandeenye"),
        description: adminErrorMessage(err, t),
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
        title: t("Branch deactivated", "ቅርንጫፍ ተቦርቷል", "Dameen dhaabateera"),
        description: t("It no longer appears to customers or staff.", "ከእንግዲህ ለደንበኞች ወይም ለሰራተኞች አይታይም።", "Ammas maamiltootaaf ykn hojjettootaaf hin mul'atu."),
        type: "success",
      });
    },
    onError: (err: Error) => {
      setDeactivateTarget(null);
      toast({
        title: t("Could not deactivate branch", "ቅርንጫፉን ማቦርዝ አልተቻለም", "Damee dhaabuu hin dandeenye"),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">
            {t("Branches", "ቅርንጫፎች", "Dameewwan")}
          </h1>
          <p className="text-xs text-on-surface-muted font-medium mt-1">
            {t("Each branch has its own menu, one QR code, payment accounts and delivery zones.", "እያንዳንዱ ቅርንጫፍ የራሱ ምናሌ፣ አንድ QR ኮድ፣ የክፍያ መለያዎች እና የማድረሻ ዞኖች አሉት።", "Damee tokkoon tokkoon isaa menyuu mataa isaa, QR koodii tokko, herrega kaffaltii fi zoonota geessuu qaba.")}
          </p>
        </div>
        {isOwner && (
          <Button onClick={openCreate} icon={<Plus className="w-4 h-4" />}>
            {t("New Branch", "አዲስ ቅርንጫፍ", "Damee Haaraa")}
          </Button>
        )}
      </div>

      {!isOwner && (
        <div className="rounded-xl border border-outline-variant/50 bg-surface-container/60 px-4 py-3 text-xs text-on-surface-muted">
          {t("Only the owner can create, edit or deactivate branches. You can view the branches assigned to you.", "ባለቤቱ ብቻ ቅርንጫፎችን መፍጠር፣ ማርትዕ ወይም ማቦርዝ ይችላል። የተመደቡልዎን ቅርንጫፎች ማየት ይችላሉ።", "Abbaa qabeenyaa qofti dameewwan uumuu, gulaaluu ykn dhaabuu danda'a. Dameewwan sitti ramadaman ilaaluu dandeessa.")}
        </div>
      )}

      {branches.length === 0 ? (
        <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest">
          <EmptyState
            icon={<Building2 className="w-7 h-7" />}
            title={t("No branches yet", "እስካሁን ቅርንጫፍ የለም", "Ammaaf dameen hin jiru")}
            description={t("Create your first branch to start building the menu.", "ምናሌ መገንባት ለመጀመር የመጀመሪያ ቅርንጫፍዎን ፍጠሩ።", "Menyuu ijaaruu jalqabuuf damee kee jalqabaa uumi.")}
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
                            ? "border-success/25 bg-success-container text-on-success-container"
                            : "border-warning/25 bg-warning-container text-on-warning-container"
                      }`}
                    >
                      {!branch.isActive
                        ? t("Inactive", "የቦረቀ", "Dhaabate")
                        : branch.isOpen
                          ? t("Open", "ክፍት", "Banameera")
                          : t("Closed", "ተዘግቷል", "Cufameera")}
                    </span>
                    {branch.isActive && !branch.isAcceptingOrders && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-warning/25 bg-warning-container text-on-warning-container">
                        {t("Not accepting", "አይቀበልም", "Hin fudhatu")}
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
                      ? `${t("Delivery enabled", "ማድረስ ተካፍቷል", "Geessuun banameera")}${
                          branch.deliveryHours
                            ? ` · ${branch.deliveryHours}`
                            : ""
                        }`
                      : t("Delivery disabled", "ማድረስ ተሰናክሏል", "Geessuun dhaameera")}
                  </p>
                </div>
              </div>

              {branch.isActive && (
                <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3 border-t border-outline-variant/40 bg-surface-container/30">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-11"
                    onClick={() => openQr(branch)}
                    icon={<QrCode className="w-3.5 h-3.5" />}
                  >
                    {t("Branch QR", "የቅርንጫፍ QR", "QR Damee")}
                  </Button>
                  {branches.some((b) => b.id !== branch.id && b.isActive) && (
                    <Button
                      variant="ghost"
                      size="sm" className="min-h-11"
                      onClick={() => openCopy(branch)}
                      icon={<Copy className="w-3.5 h-3.5" />}
                    >
                      {t("Copy menu", "ምናሌ ቅዳ", "Menyuu garagalchi")}
                    </Button>
                  )}
                  {isOwner && (
                    <>
                      <Button
                        variant="ghost"
                        size="sm" className="min-h-11"
                        onClick={() => openEdit(branch)}
                        icon={<Pencil className="w-3.5 h-3.5" />}
                      >
                        {t("Edit", "አርትዕ", "Gulaali")}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeactivateTarget(branch)}
                        icon={<Trash2 className="w-3.5 h-3.5" />}
                        className="min-h-11 text-danger"
                      >
                        {t("Deactivate", "አቦርዝ", "Dhaabi")}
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
        title={editing ? t("Edit Branch", "ቅርንጫፍ አርትዕ", "Damee Gulaali") : t("New Branch", "አዲስ ቅርንጫፍ", "Damee Haaraa")}
        description={
          editing
            ? t("Update branch details. Menu settings live in Settings.", "የቅርንጫፍ ዝርዝሮችን ያዘምኑ። የምናሌ ቅንብሮች በቅንብሮች ውስጥ ናቸው።", "Bal'ina damee haaromsi. Qindaa'inni menyuu Qindaa'ina keessa jira.")
            : t("Create a new branch. You can refine its settings afterwards.", "አዲስ ቅርንጫፍ ፍጠር። ቅንብሮቹን በኋላ ማስተካከል ይችላሉ።", "Damee haaraa uumi. Qindaa'ina isaa booda sirreessuu dandeessa.")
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
                {t("Name", "ስም", "Maqaa")} *
              </label>
              <input
                id="branch-name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-name-am" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Amharic name", "የአማርኛ ስም", "Maqaa Amaariffaa")}
              </label>
              <input
                id="branch-name-am"
                value={form.nameAm}
                onChange={(e) => setForm({ ...form, nameAm: e.target.value })}
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-name-om" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Afaan Oromoo name", "የኦሮምኛ ስም", "Maqaa Afaan Oromoo")}
              </label>
              <input
                id="branch-name-om"
                value={form.nameOm}
                onChange={(e) => setForm({ ...form, nameOm: e.target.value })}
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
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
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-slug" className="block text-xs font-semibold text-on-surface mb-1">
                {t("URL slug", "የURL ስለግ", "Sleegii URL")}
              </label>
              <input
                id="branch-slug"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder={t("e.g. bole (auto-generated if empty)", "ለምሳሌ bole (ባዶ ከሆነ በራስ-ሰር ይፈጠራል)", "fkn bole (duwwaa yoo ta'e ofumaan uumama)")}
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-tax" className="block text-xs font-semibold text-on-surface mb-1">
                {t("VAT rate (%)", "የቫት መጠን (%)", "Reetii VAT (%)")}
              </label>
              <input
                id="branch-tax"
                type="number"
                min={0}
                max={100}
                value={form.taxRate}
                onChange={(e) => setForm({ ...form, taxRate: e.target.value })}
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="branch-description" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Description", "መግለጫ", "Ibsa")}
            </label>
            <textarea
              id="branch-description"
              rows={2}
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="branch-address" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Address", "አድራሻ", "Teessoo")}
              </label>
              <input
                id="branch-address"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-phone" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Phone", "ስልክ", "Bilbila")}
              </label>
              <input
                id="branch-phone"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-email" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Email", "ኢሜይል", "Imeelii")}
              </label>
              <input
                id="branch-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-website" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Website URL", "የድር ጣቢያ አድራሻ", "URL Marsariitii")}
              </label>
              <input
                id="branch-website"
                type="url"
                value={form.websiteUrl}
                onChange={(e) =>
                  setForm({ ...form, websiteUrl: e.target.value })
                }
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-delivery-hours" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Delivery hours", "የማድረሻ ሰዓቶች", "Sa'aatii geessuu")}
              </label>
              <input
                id="branch-delivery-hours"
                value={form.deliveryHours}
                onChange={(e) =>
                  setForm({ ...form, deliveryHours: e.target.value })
                }
                placeholder={t("e.g. 11:00 – 21:30", "ለምሳሌ 11:00 – 21:30", "fkn 11:00 – 21:30")}
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="branch-telegram" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Telegram group ID", "የቴሌግራም ቡድን መለያ", "ID Garee Telegram")}
              </label>
              <input
                id="branch-telegram"
                value={form.telegramGroupId}
                onChange={(e) =>
                  setForm({ ...form, telegramGroupId: e.target.value })
                }
                placeholder={t("e.g. -1001234567890", "ለምሳሌ -1001234567890", "fkn -1001234567890")}
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1">
            <label className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-on-surface">
              <input
                type="checkbox"
                checked={form.isOpen}
                onChange={(e) => setForm({ ...form, isOpen: e.target.checked })}
                className="rounded border-outline-variant"
              />
              {t("Open", "ክፍት", "Banameera")}
            </label>
            <label className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-on-surface">
              <input
                type="checkbox"
                checked={form.isAcceptingOrders}
                onChange={(e) =>
                  setForm({ ...form, isAcceptingOrders: e.target.checked })
                }
                className="rounded border-outline-variant"
              />
              {t("Accepting orders", "ትዕዛዞችን መቀበል", "Ajaja fudhachuu")}
            </label>
            <label className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-on-surface">
              <input
                type="checkbox"
                checked={form.deliveryEnabled}
                onChange={(e) =>
                  setForm({ ...form, deliveryEnabled: e.target.checked })
                }
                className="rounded border-outline-variant"
              />
              {t("Delivery enabled", "ማድረስ ተካፍቷል", "Geessuun banameera")}
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm" className="min-h-11"
              onClick={() => setModalOpen(false)}
              disabled={saveMutation.isPending}
            >
              {t("Cancel", "ሰርዝ", "Haqi")}
            </Button>
            <Button
              type="submit"
              size="sm" className="min-h-11"
              loading={saveMutation.isPending}
              disabled={saveMutation.isPending || !form.name.trim()}
            >
              {editing ? t("Save changes", "ለውጦችን አስቀምጥ", "Jijjiirama olkaa'i") : t("Create Branch", "ቅርንጫፍ ፍጠር", "Damee Uumi")}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(copyTarget)}
        onClose={() => setCopyTarget(null)}
        title={t("Copy menu from another branch", "ምናሌን ከሌላ ቅርንጫፍ ቅዳ", "Menyuu damee biraa irraa garagalchi")}
        description={
          copyTarget
            ? `${t("Copy categories and items into", "ምድቦችን እና እቃዎችን ወደሚከተለው ቅዳ", "Ramaddiiwwan fi meeshaalee gara kanatti garagalchi")} "${copyTarget.name}".`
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
              {t("Source branch", "ምንጭ ቅርንጫፍ", "Damee Maddaa")}
            </label>
            <select
              id="copy-source"
              value={copySourceId}
              onChange={(e) => setCopySourceId(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="">{t("Select a branch", "ቅርንጫፍ ይምረጡ", "Damee filadhu")}</option>
              {branches
                .filter((b) => b.isActive && b.id !== copyTarget?.id)
                .map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {t(branch.name, branch.nameAm, branch.nameOm)}
                  </option>
                ))}
            </select>
          </div>

          <label className="flex min-h-11 items-start gap-2 py-2 text-xs text-on-surface">
            <input
              type="checkbox"
              checked={copyReplace}
              onChange={(e) => setCopyReplace(e.target.checked)}
              className="mt-0.5 rounded border-outline-variant"
            />
            <span>
              {t("Replace the existing menu in this branch (categories and items are removed first).", "በዚህ ቅርንጫፍ ያለውን ምናሌ ተካ (ምድቦችና እቃዎች በመጀመሪያ ይሰረዛሉ)።", "Menyuu damee kana keessa jiru bakka buusi (ramaddiiwwan fi meeshaaleen duraan haqamu).")}
            </span>
          </label>

          {copyReplace && (
            <p className="rounded-xl border border-warning/30 bg-warning-container px-3 py-2 text-[11px] text-on-warning-container">
              {t("Existing categories and items in the target branch will be deleted and replaced by the source branch's menu. Settings are not changed.", "በዒላማው ቅርንጫፍ ያሉ ምድቦችና እቃዎች ተሰርዘው በምንጩ ቅርንጫፍ ምናሌ ይተካሉ። ቅንብሮች አይለወጡም።", "Ramaddiiwwan fi meeshaaleen damee galtee keessa jiran haqamanii menyuu damee maddaan bakka bu'u. Qindaa'inni hin jijjiiramu.")}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm" className="min-h-11"
              onClick={() => setCopyTarget(null)}
              disabled={copyMutation.isPending}
            >
              {t("Cancel", "ሰርዝ", "Haqi")}
            </Button>
            <Button
              type="submit"
              size="sm" className="min-h-11"
              loading={copyMutation.isPending}
              disabled={copyMutation.isPending || !copySourceId}
            >
              {t("Copy menu", "ምናሌ ቅዳ", "Menyuu garagalchi")}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(qrTarget)}
        onClose={closeQr}
        title={`${t("Branch QR code", "የቅርንጫፍ QR ኮድ", "QR koodii damee")}${
          qrTarget ? ` — ${t(qrTarget.name, qrTarget.nameAm, qrTarget.nameOm)}` : ""
        }`}
        description={t(
          "One QR code for this branch. Print it on tables, posters or the counter — customers scan it to open the menu and order dine-in, pickup or delivery.",
          "አንድ QR ኮድ ለዚህ ቅርንጫፍ። በጠረጴዛዎች፣ በፖስተሮች ወይም በቆጣሪው ላይ ያትሙት — ደንበኞች ቃኝተው ምናሌውን ከፍተው በቦታው፣ በመውሰድ ወይም በማድረስ ማዘዝ ይችላሉ።",
          "QR koodii tokko damee kanaaf. Minjiiwwan, maxxansa ykn kaawaa irratti maxxansi — maamiltoonni scan gootanii menyuu bananii asitti nyaachuu, fudhachuu ykn geessuun ajajuu danda'u.",
        )}
        size="sm"
      >
        {qrMutation.isPending || !qrData ? (
          <div
            className="flex min-h-56 items-center justify-center text-sm text-on-surface-muted"
            role="status"
          >
            {t(
              "Generating QR code…",
              "QR ኮድ በመፍጠር ላይ…",
              "QR koodii uumaa jira…",
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="qr-sheet-card rounded-2xl border border-outline-variant/50 bg-white p-6 text-center text-black">
              <Image
                src={qrData.qrDataUrl}
                alt={`${t("Menu QR code for", "የምናሌ QR ኮድ ለ", "QR koodii menyuu")} ${qrData.branchName}`}
                width={224}
                height={224}
                unoptimized
                className="mx-auto h-56 w-56"
              />
              <p className="mt-3 font-display text-lg font-semibold">
                {qrData.branchName}
              </p>
              {qrData.branchNameAm && (
                <p className="text-sm">{qrData.branchNameAm}</p>
              )}
              <p className="mt-2 text-xs text-neutral-600">
                {t(
                  "Scan to view the menu & order",
                  "ምናሌውን ለማየትና ለማዘዝ ይቃኙ",
                  "Menyuu ilaaluuf fi ajajuu scan godhi",
                )}
              </p>
            </div>

            <div className="rounded-xl border border-outline-variant/50 bg-surface-container/40 px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-on-surface-faint">
                {t("Menu link", "የምናሌ አገናኝ", "Liinkii menyuu")}
              </p>
              <p className="mt-0.5 break-all text-xs text-on-surface">
                {qrData.url}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 sm:justify-end">
              <Button
                variant="ghost"
                size="sm"
                className="min-h-11"
                onClick={copyQrUrl}
                icon={<Copy className="w-3.5 h-3.5" />}
              >
                {t("Copy link", "አገናኝ ቅዳ", "Liinkii garagalchi")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="min-h-11"
                onClick={downloadQr}
                icon={<Download className="w-3.5 h-3.5" />}
              >
                {t("Download PNG", "PNG አውርድ", "PNG buufadhu")}
              </Button>
              <Button
                size="sm"
                className="min-h-11"
                onClick={() => window.print()}
                icon={<Printer className="w-3.5 h-3.5" />}
              >
                {t("Print", "አትም", "Maxxansi")}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {qrData && (
        <div className="qr-sheet-print print-isolated hidden print:block">
          <div className="mx-auto max-w-sm rounded-2xl border border-neutral-300 p-10 text-center text-black">
            <Image
              src={qrData.qrDataUrl}
              alt=""
              width={288}
              height={288}
              unoptimized
              className="mx-auto h-72 w-72"
            />
            <p className="mt-4 font-display text-2xl font-semibold">
              {qrData.branchName}
            </p>
            {qrData.branchNameAm && (
              <p className="mt-1 text-lg">{qrData.branchNameAm}</p>
            )}
            <p className="mt-3 text-sm">
              {t(
                "Scan to view the menu & order",
                "ምናሌውን ለማየትና ለማዘዝ ይቃኙ",
                "Menyuu ilaaluuf fi ajajuu scan godhi",
              )}
            </p>
            <p className="mt-2 break-all text-xs text-neutral-600">
              {qrData.url}
            </p>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={() => {
          if (deactivateTarget) deactivateMutation.mutate(deactivateTarget.id);
        }}
        title={t("Deactivate branch?", "ቅርንጫፉን ማቦርዝ?", "Damee dhaabuu?")}
        description={
          deactivateTarget
            ? `${t("Deactivate", "አቦርዝ", "Dhaabi")} "${deactivateTarget.name}"? ${t("Past orders are kept, but the branch is hidden from customers and staff who are not assigned to it.", "ያለፉ ትዕዛዞች ይቀመጣሉ፣ ነገር ግን ቅርንጫፉ ካልተመደቡ ደንበኞችና ሰራተኞች ይደበቃል።", "Ajajawwan darbe ni turu, garuu dameen maamiltoota fi hojjettoota hin ramadamne irraa dhokata.")}`
            : undefined
        }
        confirmLabel={t("Deactivate", "አቦርዝ", "Dhaabi")}
        variant="danger"
        loading={deactivateMutation.isPending}
      />
    </div>
  );
}
