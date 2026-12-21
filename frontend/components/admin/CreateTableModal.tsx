"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/admin";
import {
  X,
  Loader2,
  Armchair,
  Layers,
  Check,
  Plus,
} from "lucide-react";

interface CreateTableModalProps {
  branchId: string;
  onClose: () => void;
}

const CAPACITY_OPTIONS = [2, 4, 6, 8, 12];

function SeatChips({
  value,
  onChange,
}: {
  value: number | "";
  onChange: (v: number | "") => void;
}) {
  return (
    <div className="grid grid-cols-5 gap-2">
      {CAPACITY_OPTIONS.map((cap) => (
        <button
          key={cap}
          type="button"
          onClick={() => onChange(value === cap ? "" : cap)}
          className={`flex flex-col items-center gap-1 px-2 py-3 rounded-xl border text-xs font-bold transition-all active:scale-95 ${
            value === cap
              ? "bg-primary text-on-primary border-primary shadow-sm"
              : "bg-surface-container-lowest border-outline-variant/40 text-on-surface-muted hover:border-primary/40"
          }`}
        >
          <Armchair className={`w-4 h-4 ${value === cap ? "" : "text-outline"}`} />
          {cap}
        </button>
      ))}
    </div>
  );
}

export default function CreateTableModal({
  branchId,
  onClose,
}: CreateTableModalProps) {
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<"single" | "batch">("single");
  const [tableNumber, setTableNumber] = useState<number | "">("");
  const [capacity, setCapacity] = useState<number | "">(4);
  const [startingNumber, setStartingNumber] = useState<number | "">("");
  const [count, setCount] = useState<number | "">(10);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ created: number; skipped: number[] } | null>(null);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminTables"] });
  };

  const createMutation = useMutation({
    mutationFn: async (data: { tableNumber: number; capacity: number }) => {
      return adminApi.createTable({ ...data, branchId });
    },
    onSuccess: () => {
      invalidate();
      onClose();
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : "Failed to create table");
    },
  });

  const batchMutation = useMutation({
    mutationFn: async (data: { startingNumber: number; count: number; capacity: number }) => {
      return adminApi.createBatchTables({ ...data, branchId });
    },
    onSuccess: (data) => {
      invalidate();
      const batch = data as unknown as {
        created?: unknown[];
        skipped?: number[];
      };
      setResult({
        created: batch.created?.length || 0,
        skipped: batch.skipped || [],
      });
      setStartingNumber("");
    },
    onError: (err: unknown) => {
      setError(err instanceof Error ? err.message : "Failed to create tables");
    },
  });

  const handleSingleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (tableNumber === "" || capacity === "") {
      setError("Pick a table number and capacity.");
      return;
    }
    setError(null);
    createMutation.mutate({ tableNumber: Number(tableNumber), capacity: Number(capacity) });
  };

  const handleBatchSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (startingNumber === "" || count === "" || capacity === "") {
      setError("Fill in starting number, count and capacity.");
      return;
    }
    setError(null);
    setResult(null);
    batchMutation.mutate({
      startingNumber: Number(startingNumber),
      count: Number(count),
      capacity: Number(capacity),
    });
  };

  return (
    <div className="modal-backdrop fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="modal-card bg-surface text-on-surface rounded-2xl border border-outline-variant shadow-xl w-full max-w-md p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-outline-variant/60">
          <h2 className="text-base font-bold">Add Tables</h2>
          <button
            onClick={onClose}
            className="p-1 text-outline hover:text-on-surface rounded-lg hover:bg-surface-container transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode toggle */}
        <div className="flex items-center p-1 bg-surface-container rounded-xl border border-outline-variant/40 w-fit">
          <button
            type="button"
            onClick={() => {
              setMode("single");
              setError(null);
            }}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
              mode === "single"
                ? "bg-surface-container-lowest text-on-surface shadow-sm"
                : "text-on-surface-muted hover:text-on-surface"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Single
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("batch");
              setError(null);
              setResult(null);
            }}
            className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
              mode === "batch"
                ? "bg-surface-container-lowest text-on-surface shadow-sm"
                : "text-on-surface-muted hover:text-on-surface"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" /> Batch
            </span>
          </button>
        </div>

        {error && (
          <div className="p-3 bg-danger-container text-on-danger-container text-xs font-semibold rounded-xl border border-danger/30">
            {error}
          </div>
        )}

        {mode === "single" ? (
          <form onSubmit={handleSingleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-on-surface">
                Table Number
              </label>
              <div className="grid grid-cols-8 gap-1.5">
                {Array.from({ length: 24 }).map((_, i) => {
                  const n = i + 1;
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        setError(null);
                        setTableNumber(tableNumber === n ? "" : n);
                      }}
                      className={`h-9 rounded-lg text-xs font-bold border transition-all active:scale-90 ${
                        tableNumber === n
                          ? "bg-primary text-on-primary border-primary shadow-sm"
                          : "bg-surface-container-lowest border-outline-variant/40 text-on-surface-muted hover:border-primary/50"
                      }`}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
              <input
                type="number"
                min="1"
                value={tableNumber}
                onChange={(e) => {
                  setError(null);
                  setTableNumber(e.target.value ? Number(e.target.value) : "");
                }}
                placeholder="Or type a number…"
                className="w-full px-3 py-2 bg-surface-container-lowest border border-outline-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-on-surface">
                Capacity
              </label>
              <SeatChips value={capacity} onChange={setCapacity} />
            </div>

            <button
              type="submit"
              disabled={createMutation.isPending}
              className="w-full flex justify-center items-center gap-2 px-4 py-3 bg-primary text-on-primary rounded-xl text-sm font-bold hover:opacity-90 disabled:opacity-50 transition-all active:scale-98"
            >
              {createMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                "Create Table"
              )}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface">
                  Starting number
                </label>
                <input
                  type="number"
                  min="1"
                  value={startingNumber}
                  onChange={(e) => {
                    setError(null);
                    setStartingNumber(e.target.value ? Number(e.target.value) : "");
                  }}
                  placeholder="e.g. 21"
                  className="w-full px-3 py-2 bg-surface-container-lowest border border-outline-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-on-surface">
                  How many tables
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={count}
                  onChange={(e) => {
                    setError(null);
                    setCount(e.target.value ? Number(e.target.value) : "");
                  }}
                  placeholder="e.g. 10"
                  className="w-full px-3 py-2 bg-surface-container-lowest border border-outline-variant rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>
            <p className="text-[11px] text-on-surface-muted">
              Creates {count === "" ? "…" : count} tables numbered {startingNumber === "" ? "-" : startingNumber} to{" "}
              {(startingNumber === "" || count === "" ? "" : Number(startingNumber) + Number(count) - 1)}.
              Numbers that already exist are skipped.
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-on-surface">
                Capacity
              </label>
              <SeatChips value={capacity} onChange={setCapacity} />
            </div>

            {result && (
              <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-success-container text-on-success-container border border-success/30 text-xs font-semibold">
                <Check className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Created {result.created} table{result.created === 1 ? "" : "s"}.
                  {result.skipped.length > 0 && (
                    <> Skipped {result.skipped.join(", ")} (already exist).</>
                  )}
                </span>
              </div>
            )}

            <button
              onClick={(e) => {
                e.preventDefault();
                handleBatchSubmit(e as unknown as FormEvent);
              }}
              disabled={batchMutation.isPending}
              className="w-full flex justify-center items-center gap-2 px-4 py-3 bg-primary text-on-primary rounded-xl text-sm font-bold hover:opacity-90 disabled:opacity-50 transition-all active:scale-98"
            >
              {batchMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                "Create Tables"
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}