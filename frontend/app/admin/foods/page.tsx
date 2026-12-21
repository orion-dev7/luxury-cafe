"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/admin";
import { useEffect, useRef, useState } from "react";
import { Food } from "@/types";
import {
  Plus,
  UtensilsCrossed,
  Pencil,
  Trash2,
  Upload,
  Loader2,
  X,
  Check,
  Image as ImageIcon,
  Banknote,
  Tag,
} from "lucide-react";
import Image from "next/image";
import ExportButton, { type ExportAction } from "@/components/admin/ExportButton";
import MenuPrintSheet from "@/components/admin/MenuPrintSheet";
import { toCSV, downloadCSV, dateStamp } from "@/lib/export/csv";
import { printSelector, exportElementToPDF } from "@/lib/export/pdf";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";

export default function AdminFoodsPage() {
  const queryClient = useQueryClient();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFood, setEditingFood] = useState<Partial<Food> | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Image handling is now driven from inside the modal
  const [existingImageUrls, setExistingImageUrls] = useState<string[]>([]);
  const [imageFiles, setImageFiles] = useState<{file: File, preview: string}[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: foods, isLoading } = useQuery({
    queryKey: ["adminFoods"],
    queryFn: () => adminApi.getFoods(),
  });

  const { data: categories } = useQuery({
    queryKey: ["adminCategories"],
    queryFn: () => adminApi.getCategories(),
  });

  const saveMutation = useMutation({
    mutationFn: async ({
      food,
      files,
      existingUrls,
    }: {
      food: Partial<Food>;
      files: File[];
      existingUrls: string[];
    }) => {
      const saved = food.id
        ? await adminApi.updateFood(food.id, food)
        : await adminApi.createFood(food);

      // Call upload if we have new files OR if we are updating an existing food (to sync deletions)
      if (files.length > 0 || food.id) {
        if (!food.id && files.length === 0) return saved; // no-op for new food without images

        const formData = new FormData();
        files.forEach((file) => formData.append("images", file));
        existingUrls.forEach((url) => formData.append("existingImageUrls", url));
        
        await adminApi.uploadFoodImage(saved.id, formData);
      }

      return saved;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminFoods"] });
      setSaveError(null);
      closeModal();
    },
    onError: (error) => {
      console.error("Failed to save food item:", error);
      setSaveError(error instanceof Error ? error.message : "Failed to save item.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: adminApi.deleteFood,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["adminFoods"] }),
  });

  const handleExport = async (action: ExportAction) => {
    if (!foods) return;

    if (action === "csv") {
      const rows = foods.map((food) => ({
        Category: categories?.find((c) => c.id === food.categoryId)?.name || "—",
        Item: food.name,
        Amharic: food.nameAm || "",
        Description: food.description || "",
        Price: food.price.toFixed(2),
        Status: food.isAvailable ? "Available" : "Unavailable",
      }));
      downloadCSV(`menu-${dateStamp()}.csv`, toCSV(rows));
    } else if (action === "pdf") {
      const el = document.getElementById("menu-print-sheet");
      if (!el) return;
      await exportElementToPDF(el, `menu-${dateStamp()}.pdf`);
    } else if (action === "print") {
      await printSelector("#menu-print-sheet", "Menu");
    }
  };

  const openModal = (food: Partial<Food> | null) => {
    setEditingFood(
      food ?? {
        isAvailable: true,
        price: 0,
        categoryId: categories?.[0]?.id || "",
      },
    );
    setExistingImageUrls(food?.imageUrls || (food?.imageUrl ? [food.imageUrl] : []));
    setImageFiles([]);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingFood(null);
    setExistingImageUrls([]);
    setImageFiles(prev => {
      prev.forEach(p => URL.revokeObjectURL(p.preview));
      return [];
    });
  };

  const handleFileSelect = (files: FileList) => {
    const newFiles = Array.from(files);
    const spaceLeft = Math.max(0, 5 - (existingImageUrls.length + imageFiles.length));
    
    if (spaceLeft > 0) {
      const added = newFiles.slice(0, spaceLeft).map(file => ({
        file,
        preview: URL.createObjectURL(file)
      }));
      setImageFiles(prev => [...prev, ...added]);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeExistingImage = (index: number) => {
    setExistingImageUrls(prev => prev.filter((_, i) => i !== index));
  };

  const removeNewImage = (index: number) => {
    setImageFiles(prev => {
      const removed = prev[index];
      if (removed) URL.revokeObjectURL(removed.preview);
      return prev.filter((_, i) => i !== index);
    });
  };

  // Clean up any blob preview URL when the modal closes/unmounts
  useEffect(() => {
    return () => {
      imageFiles.forEach((prev) => {
        URL.revokeObjectURL(prev.preview);
      });
    };
  }, [imageFiles]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-on-surface">
            Food Items
          </h1>
          <p className="text-xs text-on-surface-muted mt-1">
            Manage your menu offerings, pricing, availability, and media.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ExportButton onExport={handleExport} label="Export Menu" />
          <button
            onClick={() => openModal(null)}
            className="inline-flex items-center justify-center space-x-2 px-4 py-2.5 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary active:scale-[0.98] transition-all shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Add Food Item</span>
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-12 flex flex-col items-center justify-center text-center shadow-xs">
          <LoadingSpinner size="md" label="Loading menu items…" className="mb-3" />
          <p className="text-xs font-semibold text-on-surface">
            Loading menu items
          </p>
          <p className="text-[11px] text-on-surface-muted mt-0.5">
            Fetching the latest database records...
          </p>
        </div>
      ) : !foods || foods.length === 0 ? (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-12 flex flex-col items-center justify-center text-center shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-surface-container-high flex items-center justify-center mb-3 text-on-surface-faint">
            <UtensilsCrossed className="w-6 h-6" />
          </div>
          <h3 className="text-xs font-semibold text-on-surface">
            No food items found
          </h3>
          <p className="text-[11px] text-on-surface-muted max-w-xs mt-1 mb-4">
            Get started by adding your first dish or menu item.
          </p>
          <button
            onClick={() => openModal(null)}
            className="inline-flex items-center space-x-2 px-3.5 py-2 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary transition-all shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Item</span>
          </button>
        </div>
      ) : (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container/50 border-b border-outline-variant/40">
                  <th className="py-3 px-4 text-[11px] font-semibold tracking-wider text-on-surface-muted uppercase">
                    Item Details
                  </th>
                  <th className="py-3 px-4 text-[11px] font-semibold tracking-wider text-on-surface-muted uppercase">
                    Category
                  </th>
                  <th className="py-3 px-4 text-[11px] font-semibold tracking-wider text-on-surface-muted uppercase">
                    Price
                  </th>
                  <th className="py-3 px-4 text-[11px] font-semibold tracking-wider text-on-surface-muted uppercase">
                    Status
                  </th>
                  <th className="py-3 px-4 text-[11px] font-semibold tracking-wider text-on-surface-muted uppercase">
                    Image
                  </th>
                  <th className="py-3 px-4 text-[11px] font-semibold tracking-wider text-on-surface-muted uppercase text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40 text-xs">
                {foods.map((food) => {
                  const categoryName =
                    categories?.find((c) => c.id === food.categoryId)?.name ||
                    "—";

                  return (
                    <tr
                      key={food.id}
                      className="hover:bg-surface-container/40 transition-colors group"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-on-surface">
                          {food.name}
                        </div>
                        {food.description && (
                          <div className="text-[11px] text-on-surface-muted truncate max-w-xs mt-0.5">
                            {food.description}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-surface-container-high text-on-surface-muted text-[11px] font-medium border border-outline-variant/60">
                          {categoryName}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 font-semibold text-on-surface">
                        ETB {food.price.toFixed(2)}
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-full text-[10px] font-semibold border ${
                            food.isAvailable
                              ? "bg-success-container text-on-success-container border-success/30"
                              : "bg-danger-container text-on-danger-container border-danger/30"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              food.isAvailable
                                ? "bg-success"
                                : "bg-danger"
                            }`}
                          />
                          <span>
                            {food.isAvailable ? "Available" : "Unavailable"}
                          </span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        {(food.imageUrls && food.imageUrls.length > 0) ? (
                          <div className="relative w-8 h-8 rounded-lg overflow-hidden border border-outline-variant/40 bg-surface-container">
                            <Image
                              src={food.imageUrls[0]}
                              alt={food.name}
                              fill
                              className="object-cover"
                            />
                          </div>
                        ) : food.imageUrl ? (
                          <div className="relative w-8 h-8 rounded-lg overflow-hidden border border-outline-variant/40 bg-surface-container">
                            <Image
                              src={food.imageUrl}
                              alt={food.name}
                              fill
                              className="object-cover"
                            />
                          </div>
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-surface-container-high border border-outline-variant/40 flex items-center justify-center text-on-surface-faint">
                            <ImageIcon className="w-4 h-4" />
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center space-x-1">
                          <button
                            onClick={() => openModal(food)}
                            className="p-1.5 text-on-surface-muted hover:text-on-surface hover:bg-surface-container-high rounded-lg transition-colors"
                            title="Edit Item"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => {
                              if (
                                confirm(
                                  `Are you sure you want to delete "${food.name}"?`,
                                )
                              ) {
                                deleteMutation.mutate(food.id);
                              }
                            }}
                            disabled={deleteMutation.isPending}
                            className="p-1.5 text-on-surface-faint hover:text-danger hover:bg-danger-container rounded-lg transition-colors"
                            title="Delete Item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isModalOpen && (
        <div className="modal-backdrop fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-150">
          <div className="modal-card bg-surface-container-lowest rounded-2xl border border-outline-variant/50 shadow-xl max-w-md w-full p-6 space-y-5">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-outline-variant/40">
              <h2 className="text-base font-bold text-on-surface">
                {editingFood?.id ? "Edit Food Item" : "Add Food Item"}
              </h2>
              <button
                onClick={closeModal}
                className="p-1 text-on-surface-faint hover:text-on-surface-muted rounded-lg hover:bg-surface-container-high transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Image picker */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-on-surface-muted">
                  Item Images (Max 5)
                </label>
                <div className="flex flex-col space-y-3">
                  {(existingImageUrls.length > 0 || imageFiles.length > 0) ? (
                    <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin">
                      {existingImageUrls.map((src, i) => (
                        <div key={`exist-${i}`} className="relative w-16 h-16 rounded-xl overflow-hidden border border-outline-variant/50 bg-surface-container shrink-0 group">
                          <Image src={src} alt="Preview" fill className="object-cover" />
                          <button type="button" onClick={() => removeExistingImage(i)} className="absolute top-1 right-1 bg-surface-container-lowest/90 rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity shadow-xs">
                            <X className="w-3 h-3 text-danger" />
                          </button>
                        </div>
                      ))}
                      {imageFiles.map((f, i) => (
                        <div key={`new-${i}`} className="relative w-16 h-16 rounded-xl overflow-hidden border border-outline-variant/50 bg-surface-container shrink-0 group">
                          <Image src={f.preview} alt="Preview" fill className="object-cover" />
                          <button type="button" onClick={() => removeNewImage(i)} className="absolute top-1 right-1 bg-surface-container-lowest/90 rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity shadow-xs">
                            <X className="w-3 h-3 text-danger" />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="w-16 h-16 rounded-xl border border-outline-variant/50 bg-surface-container flex items-center justify-center text-on-surface-faint">
                      <ImageIcon className="w-6 h-6" />
                    </div>
                  )}

                  <div className="flex items-center space-x-3">
                    {(existingImageUrls.length + imageFiles.length) < 5 && (
                      <label className="cursor-pointer inline-flex items-center space-x-1.5 px-3 py-1.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-[11px] font-semibold text-on-surface-muted hover:bg-surface-container-high transition-colors w-fit">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Add Image</span>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={(e) => {
                            if (e.target.files && e.target.files.length > 0) {
                              handleFileSelect(e.target.files);
                            }
                          }}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-on-surface-muted">
                  Item Name
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="English Name"
                    value={editingFood?.name || ""}
                    onChange={(e) =>
                      setEditingFood({ ...editingFood, name: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all"
                  />
                  <input
                    type="text"
                    placeholder="Amharic Name"
                    value={editingFood?.nameAm || ""}
                    onChange={(e) =>
                      setEditingFood({ ...editingFood, nameAm: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all font-amharic"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-on-surface-muted">
                    Price (ETB)
                  </label>
                  <div className="relative">
                    <Banknote className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-muted" />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      value={editingFood?.price || 0}
                      onChange={(e) =>
                        setEditingFood({
                          ...editingFood,
                          price: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full pl-8 pr-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-on-surface-muted">
                    Category
                  </label>
                  <div className="relative">
                    <Tag className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-faint pointer-events-none" />
                    <select
                      value={editingFood?.categoryId || ""}
                      onChange={(e) =>
                        setEditingFood({
                          ...editingFood,
                          categoryId: e.target.value,
                        })
                      }
                      className="w-full pl-8 pr-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all appearance-none"
                    >
                      {categories?.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-on-surface-muted">
                  Description
                </label>
                <div className="flex gap-2">
                  <textarea
                    placeholder="English Description"
                    value={editingFood?.description || ""}
                    onChange={(e) =>
                      setEditingFood({
                        ...editingFood,
                        description: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all resize-none"
                    rows={3}
                  />
                  <textarea
                    placeholder="Amharic Description"
                    value={editingFood?.descriptionAm || ""}
                    onChange={(e) =>
                      setEditingFood({
                        ...editingFood,
                        descriptionAm: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all resize-none font-amharic"
                    rows={3}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-surface-container/50 border border-outline-variant/40">
                <div>
                  <div className="text-xs font-semibold text-on-surface">
                    Available Today
                  </div>
                  <div className="text-[11px] text-on-surface-muted">
                    Toggle to immediately list or unlist from customer menu.
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setEditingFood({
                      ...editingFood,
                      isAvailable: !(editingFood?.isAvailable ?? true),
                    })
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    (editingFood?.isAvailable ?? true)
                      ? "bg-primary"
                      : "bg-outline-variant/40"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-surface-container-lowest shadow-xs ring-0 transition duration-200 ease-in-out ${
                      (editingFood?.isAvailable ?? true)
                        ? "translate-x-4"
                        : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            </div>

            {saveError && (
              <div className="px-4 py-2.5 mx-4 bg-danger-container text-on-danger-container border border-danger/30 rounded-xl text-xs font-semibold">
                {saveError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-outline-variant/40">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container rounded-xl text-xs font-semibold transition-all shadow-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  saveMutation.mutate({ 
                    food: editingFood!, 
                    files: imageFiles.map(f => f.file),
                    existingUrls: existingImageUrls
                  })
                }
                disabled={
                  saveMutation.isPending ||
                  !editingFood?.name ||
                  !editingFood?.categoryId
                }
                className="inline-flex items-center space-x-1.5 px-4 py-2 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary disabled:opacity-50 transition-all shadow-xs"
              >
                {saveMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>Save Item</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {foods && foods.length > 0 && (
        <MenuPrintSheet foods={foods} categories={categories || []} />
      )}
    </div>
  );
}
