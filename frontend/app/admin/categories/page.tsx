"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/admin";
import { useState } from "react";
import { Category } from "@/types";
import {
  Plus,
  Edit3,
  Trash2,
  Check,
  X,
  FolderTree,
  Loader2,
} from "lucide-react";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import EmptyState from "@/components/shared/EmptyState";

export default function AdminCategoriesPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [nameAm, setNameAm] = useState("");
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  const { data: categories, isLoading } = useQuery({
    queryKey: ["adminCategories"],
    queryFn: () => adminApi.getCategories(),
  });

  const createMutation = useMutation({
    mutationFn: adminApi.createCategory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminCategories"] });
      setName("");
      setNameAm("");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<Category> }) =>
      adminApi.updateCategory(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminCategories"] });
      setEditingCategory(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: adminApi.deleteCategory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminCategories"] });
    },
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    createMutation.mutate({
      name,
      nameAm,
      displayOrder: (categories?.length || 0) + 1,
      isActive: true,
    });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-on-surface tracking-tight">
          Categories
        </h1>
        <p className="text-xs text-on-surface-muted mt-1">
          Organize your menu structure and section display names
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/40 shadow-xs flex gap-3 items-center"
      >
        <div className="relative flex-1 flex space-x-2">
          <input
            type="text"
            placeholder="New Category Name (English)..."
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all"
          />
          <input
            type="text"
            placeholder="Name (Amharic) - Optional..."
            value={nameAm}
            onChange={(e) => setNameAm(e.target.value)}
            className="w-full px-3.5 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-all font-amharic"
          />
        </div>
        <button
          type="submit"
          disabled={createMutation.isPending || !name.trim()}
          className="inline-flex items-center space-x-2 px-4 py-2.5 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-xs"
        >
          {createMutation.isPending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Plus className="w-4 h-4" />
          )}
          <span>Add Category</span>
        </button>
      </form>

      {isLoading ? (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-8 flex items-center justify-center">
          <LoadingSpinner size="md" label="Loading categories…" />
        </div>
      ) : categories && categories.length > 0 ? (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 shadow-xs overflow-hidden">
          <ul className="divide-y divide-outline-variant/40">
            {categories.map((category) => (
              <li
                key={category.id}
                className="p-4 flex items-center justify-between hover:bg-surface-container/40 transition-colors"
              >
                {editingCategory?.id === category.id ? (
                  <div className="flex gap-2 flex-1 mr-4 items-center">
                    <input
                      type="text"
                      placeholder="English Name"
                      value={editingCategory.name}
                      onChange={(e) =>
                        setEditingCategory({
                          ...editingCategory,
                          name: e.target.value,
                        })
                      }
                      className="px-3 py-1.5 bg-surface-container-lowest border border-outline rounded-lg text-xs font-medium text-on-surface flex-1 focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
                      autoFocus
                    />
                    <input
                      type="text"
                      placeholder="Amharic Name"
                      value={editingCategory.nameAm || ""}
                      onChange={(e) =>
                        setEditingCategory({
                          ...editingCategory,
                          nameAm: e.target.value,
                        })
                      }
                      className="px-3 py-1.5 bg-surface-container-lowest border border-outline rounded-lg text-xs font-medium text-on-surface flex-1 focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary font-amharic"
                    />
                    <button
                      onClick={() =>
                        updateMutation.mutate({
                          id: category.id,
                          data: editingCategory,
                        })
                      }
                      disabled={
                        updateMutation.isPending || !editingCategory.name.trim()
                      }
                      className="inline-flex items-center space-x-1 text-xs bg-success text-white px-3 py-1.5 rounded-lg font-semibold hover:bg-success/90 disabled:opacity-50 transition-colors"
                    >
                      {updateMutation.isPending ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>Save</span>
                    </button>
                    <button
                      onClick={() => setEditingCategory(null)}
                      className="inline-flex items-center space-x-1 text-xs bg-surface-container-high text-on-surface-muted px-3 py-1.5 rounded-lg font-semibold hover:bg-outline-variant/40 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 rounded-lg bg-surface-container-high border border-outline-variant/40 flex items-center justify-center text-on-surface-muted">
                        <FolderTree className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-semibold text-on-surface">
                        {category.name} {category.nameAm && <span className="text-on-surface-muted font-normal ml-1">({category.nameAm})</span>}
                      </span>
                    </div>

                    <div className="flex space-x-1">
                      <button
                        onClick={() => setEditingCategory(category)}
                        className="p-2 text-on-surface-faint hover:text-on-surface hover:bg-surface-container-high rounded-lg transition-colors"
                        aria-label="Edit category"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm("Delete category?"))
                            deleteMutation.mutate(category.id);
                        }}
                        disabled={deleteMutation.isPending}
                        className="p-2 text-on-surface-faint hover:text-danger hover:bg-danger-container rounded-lg transition-colors disabled:opacity-50"
                        aria-label="Delete category"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <EmptyState
          icon={<FolderTree className="w-7 h-7" />}
          title="No categories created yet"
          description="Use the input field above to add your first menu section."
          className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40"
        />
      )}
    </div>
  );
}
