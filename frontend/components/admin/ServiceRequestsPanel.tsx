"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi, type AdminServiceRequest } from "@/lib/api/admin";
import { X, Check, Clock, AlertCircle } from "lucide-react";

interface ServiceRequestsPanelProps {
  branchId: string;
  onClose: () => void;
  userRole: string;
}

function formatMinutesAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(0, Math.round(diffMs / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m ago`;
}

function requestTypeLabel(type: string): string {
  if (type === "CALL_WAITER") return "Call Waiter";
  if (type === "REQUEST_BILL") return "Request Bill";
  if (type === "ASSISTANCE") return "Assistance";
  return type;
}

export default function ServiceRequestsPanel({
  branchId,
  onClose,
}: ServiceRequestsPanelProps) {
  const queryClient = useQueryClient();

  const { data: requests, isLoading } = useQuery({
    queryKey: ["adminServiceRequests", branchId],
    queryFn: () => adminApi.getServiceRequests(branchId),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminServiceRequests"] });
  };

  const acceptMutation = useMutation({
    mutationFn: adminApi.acceptServiceRequest,
    onSuccess: invalidate,
  });

  const resolveMutation = useMutation({
    mutationFn: adminApi.resolveServiceRequest,
    onSuccess: invalidate,
  });

  const activeRequests = requests?.filter(
    (req: AdminServiceRequest) => req.status === "PENDING" || req.status === "ACCEPTED"
  ) || [];

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-primary/20 backdrop-blur-sm z-40 transition-opacity"
        onClick={onClose}
      />
      
      {/* Panel */}
      <div className="fixed inset-y-0 right-0 w-full max-w-sm bg-surface-container-lowest shadow-2xl z-50 flex flex-col transform transition-transform duration-300">
        <div className="flex items-center justify-between px-6 py-5 border-b border-outline-variant/40 bg-surface-container-lowest">
          <div className="flex items-center space-x-2">
            <div className="p-2 bg-rose-50 rounded-lg text-rose-500">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-on-surface tracking-tight">Active Requests</h2>
              <p className="text-[11px] font-medium text-on-surface-muted mt-0.5">
                {activeRequests.length} requests need attention
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-on-surface-faint hover:text-on-surface-muted rounded-xl hover:bg-surface-container transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-surface-container/40">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center h-40 space-y-3">
              <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <p className="text-xs font-medium text-on-surface-muted">Loading requests...</p>
            </div>
          ) : activeRequests.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-500 mb-2">
                <Check className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-on-surface">All caught up!</p>
              <p className="text-xs text-on-surface-muted">No active service requests.</p>
            </div>
          ) : (
            activeRequests.map((req: AdminServiceRequest) => (
              <div
                key={req.id}
                className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-4 shadow-xs space-y-3 relative overflow-hidden"
              >
                {/* Left accent border */}
                <div className={`absolute left-0 top-0 bottom-0 w-1 ${
                  req.status === "PENDING" ? "bg-rose-500" : "bg-amber-500"
                }`} />

                <div className="flex items-start justify-between pl-2">
                  <div>
                    <h3 className="text-sm font-bold text-on-surface">
                      Table {req.tableId?.tableNumber || '?'}
                    </h3>
                    <p className="text-xs font-semibold text-on-surface-muted mt-0.5">
                      {requestTypeLabel(req.type)}
                    </p>
                  </div>
                  <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    req.status === "PENDING"
                      ? "bg-rose-50 text-rose-700"
                      : "bg-amber-50 text-amber-700"
                  }`}>
                    {req.status}
                  </span>
                </div>

                <div className="flex items-center space-x-4 pl-2 text-[11px] text-on-surface-muted font-medium">
                  <div className="flex items-center space-x-1">
                    <Clock className="w-3.5 h-3.5 text-on-surface-faint" />
                    <span>{formatMinutesAgo(req.createdAt)}</span>
                  </div>
                  {req.status === "ACCEPTED" && req.acceptedBy && (
                    <div className="flex items-center space-x-1">
                      <span className="w-1 h-1 rounded-full bg-outline-variant/50" />
                      <span>Handled by {req.acceptedBy.name}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2 pl-2 border-t border-outline-variant/40">
                  {req.status === "PENDING" && (
                    <button
                      onClick={() => acceptMutation.mutate(req.id)}
                      disabled={acceptMutation.isPending}
                      className="flex-1 px-3 py-2 bg-surface-container-high text-on-surface-muted rounded-xl text-xs font-semibold hover:bg-outline-variant/40 transition-colors disabled:opacity-50"
                    >
                      {acceptMutation.isPending ? "..." : "Accept"}
                    </button>
                  )}
                  <button
                    onClick={() => resolveMutation.mutate(req.id)}
                    disabled={resolveMutation.isPending}
                    className="flex-1 px-3 py-2 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary transition-colors disabled:opacity-50 flex items-center justify-center space-x-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Resolve</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}
