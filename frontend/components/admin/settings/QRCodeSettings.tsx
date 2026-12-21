"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import { Loader2, Plus, Trash2, Printer } from "lucide-react";
import { adminApi } from "@/lib/api/admin";
import { useWindowOrigin } from "@/lib/useWindowOrigin";

interface QRCodeSettingsProps {
  branchId?: string;
}

export function QRCodeSettings({ branchId }: QRCodeSettingsProps) {
  const queryClient = useQueryClient();
  const origin = useWindowOrigin();

  const { data, isLoading } = useQuery({
    queryKey: ["adminQrCode", branchId],
    queryFn: () => adminApi.getQrCode(branchId),
  });

  const generateMutation = useMutation({
    mutationFn: () => {
      const url = new URL(origin);
      if (branchId) url.searchParams.set("branchId", branchId);
      return adminApi.generateQrCode(url.toString(), branchId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminQrCode"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteQrCode(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminQrCode"] });
    },
  });

  const qrCodes = data || [];

  const handlePrint = (url: string) => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Print QR Code</title>
          <style>
            body { margin: 0; display: flex; justify-content: center; align-items: center; min-height: 100vh; }
            img { max-width: 80%; height: auto; }
          </style>
        </head>
        <body>
          <img src="${url}" onload="window.print(); window.close();" />
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="space-y-4">
      <section className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/50 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold text-on-surface text-sm">
              Table QR Codes
            </h2>
            <p className="text-[11px] text-on-surface-faint mt-0.5">
              Customers scan to open your digital menu.
            </p>
          </div>

          <button
            onClick={() => generateMutation.mutate()}
            disabled={generateMutation.isPending || !origin}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-[11px] font-bold bg-primary text-white hover:bg-primary disabled:opacity-50 transition-colors cursor-pointer"
          >
            {generateMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            Generate QR
          </button>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="w-5 h-5 text-on-surface-faint animate-spin" />
          </div>
        ) : qrCodes.length === 0 ? (
          <div className="text-center py-10">
            <p className="text-sm text-on-surface-muted font-semibold">
              No QR codes yet. Generate one to share your menu.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {qrCodes.map((qr) => (
              <div
                key={qr._id}
                className="p-4 bg-surface-container rounded-xl border border-outline-variant/50 flex flex-col items-center gap-3"
              >
                {qr.qrCodeImageUrl && (
                  <div className="bg-surface-container-lowest p-2 rounded-lg">
                    <Image
                      src={qr.qrCodeImageUrl}
                      alt="QR Code"
                      width={120}
                      height={120}
                      unoptimized
                      className="w-28 h-28"
                    />
                  </div>
                )}

                <p className="text-[10px] text-on-surface-muted font-mono truncate w-full text-center">
                  {qr.menuUrl}
                </p>

                <div className="flex items-center gap-2">
                  {qr.qrCodeImageUrl && (
                    <button
                      onClick={() => handlePrint(qr.qrCodeImageUrl)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container-lowest transition-colors cursor-pointer"
                    >
                      <Printer className="w-3 h-3" />
                      Print
                    </button>
                  )}
                  <button
                    onClick={() => deleteMutation.mutate(qr._id)}
                    disabled={deleteMutation.isPending}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}