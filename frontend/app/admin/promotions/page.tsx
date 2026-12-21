"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/admin";
import { useState } from "react";
import { Promotion } from "@/types";
import {
  Plus,
  Percent,
  Trash2,
  Calendar,
  Eye,
  Tag,
  Check,
  X,
} from "lucide-react";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import EmptyState from "@/components/shared/EmptyState";

export default function AdminPromotionsPage() {
  const queryClient = useQueryClient();
  const [isFormOpen, setIsFormOpen] = useState(false);

  const [title, setTitle] = useState("");
  const [titleAm, setTitleAm] = useState("");
  const [description, setDescription] = useState("");
  const [descriptionAm, setDescriptionAm] = useState("");
  const [discountPercentage, setDiscountPercentage] = useState("");
  const [foodId, setFoodId] = useState("");
  const [foodSearch, setFoodSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const { data: promotions, isLoading } = useQuery({
    queryKey: ["adminPromotions"],
    queryFn: adminApi.getPromotions,
  });

  const { data: foods } = useQuery({
    queryKey: ["adminFoods"],
    queryFn: () => adminApi.getFoods(),
  });

  const createMutation = useMutation({
    mutationFn: adminApi.createPromotion,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminPromotions"] });
      resetForm();
      setIsFormOpen(false);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Promotion> }) =>
      adminApi.updatePromotion(id, data),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["adminPromotions"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: adminApi.deletePromotion,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["adminPromotions"] }),
  });

  const resetForm = () => {
    setTitle("");
    setTitleAm("");
    setDescription("");
    setDescriptionAm("");
    setDiscountPercentage("");
    setFoodId("");
    setFoodSearch("");
    setStartDate("");
    setEndDate("");
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    createMutation.mutate({
      title,
      titleAm: titleAm || undefined,
      description: description || undefined,
      descriptionAm: descriptionAm || undefined,
      discountPercentage: discountPercentage
        ? Number(discountPercentage)
        : undefined,
      foodId: foodId || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      isActive: true,
    });
  };

  const toggleActive = (promo: Promotion) => {
    updateMutation.mutate({
      id: promo.id,
      data: { isActive: !promo.isActive },
    });
  };

  const filteredFoods =
    foods?.filter(
      (f) =>
        f.name.toLowerCase().includes(foodSearch.toLowerCase()) ||
        (f.nameAm || "").toLowerCase().includes(foodSearch.toLowerCase()),
    ) || [];

  const selectedFoodName =
    foods?.find((f) => f.id === foodId)?.name || "";

  const previewDiscount = discountPercentage ? Number(discountPercentage) : 0;

  const activeCount =
    promotions?.filter((p) => p.isActive).length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-on-surface">Promotions</h1>
          <p className="text-xs text-on-surface-muted mt-1">
            {activeCount} active · {promotions?.length ?? 0} total
          </p>
        </div>

        <button
          onClick={() => setIsFormOpen(!isFormOpen)}
          className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New Promotion
        </button>
      </div>

      {isFormOpen && (
        <form
          onSubmit={handleCreate}
          className="bg-surface-container-lowest p-5 rounded-xl border border-outline-variant/50 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-on-surface-muted">
              New Promotion
            </h2>
            <button
              type="button"
              onClick={() => {
                setIsFormOpen(false);
                resetForm();
              }}
              className="text-on-surface-faint hover:text-on-surface-muted cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-on-surface-muted mb-1">
                  Title
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="English"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3 py-2 border border-outline-variant/50 rounded-lg text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:border-primary"
                  />
                  <input
                    type="text"
                    placeholder="Amharic"
                    value={titleAm}
                    onChange={(e) => setTitleAm(e.target.value)}
                    className="w-full px-3 py-2 border border-outline-variant/50 rounded-lg text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:border-primary font-amharic"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface-muted mb-1">
                  Description
                </label>
                <div className="flex gap-2">
                  <textarea
                    placeholder="English..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-3 py-2 border border-outline-variant/50 rounded-lg text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:border-primary resize-none"
                    rows={2}
                  />
                  <textarea
                    placeholder="Amharic..."
                    value={descriptionAm}
                    onChange={(e) => setDescriptionAm(e.target.value)}
                    className="w-full px-3 py-2 border border-outline-variant/50 rounded-lg text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:border-primary resize-none font-amharic"
                    rows={2}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-on-surface-muted mb-1">
                  Discount %
                </label>
                <div className="relative">
                  <Percent className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-on-surface-faint" />
                  <input
                    type="number"
                    min={1}
                    max={99}
                    placeholder="e.g. 20"
                    value={discountPercentage}
                    onChange={(e) => setDiscountPercentage(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 border border-outline-variant/50 rounded-lg text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-on-surface-muted mb-1">
                  Link to Food (optional)
                </label>
                <input
                  type="text"
                  placeholder="Search food..."
                  value={foodSearch}
                  onChange={(e) => {
                    setFoodSearch(e.target.value);
                    if (foodId) {
                      setFoodId("");
                    }
                  }}
                  className="w-full px-3 py-2 border border-outline-variant/50 rounded-lg text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:border-primary"
                />
                {foodSearch && !foodId && filteredFoods.length > 0 && (
                  <div className="mt-1 max-h-32 overflow-y-auto border border-outline-variant/50 rounded-lg">
                    {filteredFoods.slice(0, 6).map((food) => (
                      <button
                        key={food.id}
                        type="button"
                        onClick={() => {
                          setFoodId(food.id);
                          setFoodSearch(food.name);
                        }}
                        className="w-full text-left px-3 py-2 text-xs text-on-surface-muted hover:bg-surface-container cursor-pointer flex items-center justify-between"
                      >
                        <span className="font-medium">{food.name}</span>
                        <span className="text-on-surface-faint">
                          {food.price.toLocaleString()} ETB
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {foodId && selectedFoodName && (
                  <div className="mt-1 flex items-center gap-2 px-3 py-1.5 bg-surface-container rounded-lg">
                    <Tag className="w-3 h-3 text-on-surface-faint" />
                    <span className="text-xs font-medium text-on-surface-muted">
                      {selectedFoodName}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setFoodId("");
                        setFoodSearch("");
                      }}
                      className="ml-auto text-on-surface-faint hover:text-on-surface-muted cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-on-surface-muted mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 border border-outline-variant/50 rounded-lg text-xs font-medium text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-on-surface-muted mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 border border-outline-variant/50 rounded-lg text-xs font-medium text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="bg-surface-container rounded-lg p-3 border border-outline-variant/50">
                <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-faint mb-2">
                  <Eye className="w-3 h-3 inline mr-1" />
                  Customer Will See
                </p>
                <div className="flex items-center gap-3">
                  {previewDiscount > 0 && (
                    <span className="inline-flex items-center gap-0.5 bg-accent text-white px-2 py-0.5 rounded-full text-[10px] font-black">
                      <Percent className="w-2.5 h-2.5" />
                      {previewDiscount} OFF
                    </span>
                  )}
                  <span className="text-xs font-bold text-on-surface">
                    {title || "Promo Title"}
                  </span>
                  {titleAm && (
                    <span className="text-xs text-on-surface-muted font-amharic">
                      {titleAm}
                    </span>
                  )}
                </div>
                {(startDate || endDate) && (
                  <p className="flex items-center gap-1 text-[10px] text-on-surface-faint mt-1.5">
                    <Calendar className="w-2.5 h-2.5" />
                    {startDate || "Open"} — {endDate || "No end"}
                  </p>
                )}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={createMutation.isPending || !title.trim()}
            className="px-4 py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-primary disabled:opacity-50 transition-colors cursor-pointer"
          >
            {createMutation.isPending ? "Adding..." : "Add Promotion"}
          </button>
        </form>
      )}

      {isLoading ? (
        <div className="flex items-center justify-center p-16">
          <LoadingSpinner size="md" label="Loading promotions…" />
        </div>
      ) : !promotions || promotions.length === 0 ? (
        <EmptyState
          icon={<Tag className="w-7 h-7" />}
          title="No promotions yet"
          description="Create your first promotion above to start attracting customers."
          className="bg-surface-container-lowest rounded-xl border border-outline-variant/50"
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {promotions.map((promo: Promotion) => (
            <div
              key={promo.id}
              className={`bg-surface-container-lowest p-5 rounded-xl border transition-colors ${
                promo.isActive
                  ? "border-outline-variant/50"
                  : "border-outline-variant/40 opacity-60"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-xs text-on-surface">
                      {promo.title}
                    </h3>
                    {promo.titleAm && (
                      <span className="text-xs text-on-surface-muted font-normal font-amharic">
                        ({promo.titleAm})
                      </span>
                    )}
                    {promo.discountPercentage && (
                      <span className="inline-flex items-center gap-0.5 bg-accent text-white px-1.5 py-0.5 rounded-full text-[9px] font-black">
                        {promo.discountPercentage}%
                      </span>
                    )}
                    {!promo.isActive && (
                      <span className="inline-flex items-center bg-surface-container-high text-on-surface-muted px-1.5 py-0.5 rounded-full text-[9px] font-bold">
                        OFF
                      </span>
                    )}
                  </div>

                  {promo.description && (
                    <p className="text-xs text-on-surface-muted mt-1 leading-relaxed">
                      {promo.description}
                    </p>
                  )}
                  {promo.descriptionAm && (
                    <p className="text-xs text-on-surface-muted mt-1 leading-relaxed font-amharic">
                      {promo.descriptionAm}
                    </p>
                  )}

                  {(promo.startDate || promo.endDate) && (
                    <p className="flex items-center gap-1 text-[10px] text-on-surface-faint mt-2">
                      <Calendar className="w-2.5 h-2.5" />
                      {promo.startDate
                        ? new Date(promo.startDate).toLocaleDateString()
                        : "Open"}
                      {" — "}
                      {promo.endDate
                        ? new Date(promo.endDate).toLocaleDateString()
                        : "No end"}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => toggleActive(promo)}
                    disabled={updateMutation.isPending}
                    className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors ${
                      promo.isActive
                        ? "bg-success-container text-on-success-container hover:bg-success/20"
                        : "bg-surface-container-high text-on-surface-muted hover:bg-outline-variant/40"
                    }`}
                  >
                    {promo.isActive ? (
                      <>
                        <Check className="w-3 h-3" /> ON
                      </>
                    ) : (
                      <>
                        <X className="w-3 h-3" /> OFF
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => deleteMutation.mutate(promo.id)}
                    disabled={deleteMutation.isPending}
                    className="p-1.5 text-on-surface-faint hover:text-danger hover:bg-danger-container rounded-lg transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
