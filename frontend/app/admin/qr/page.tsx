"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/admin";
import { useBranch } from "@/contexts/BranchContext";
import Image from "next/image";
import { useState } from "react";
import Button from "@/components/shared/Button";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";

export default function AdminQrPage() {
  const { selectedBranch } = useBranch();
  const queryClient = useQueryClient();
  const [origin] = useState(() =>
    typeof window !== "undefined" ? window.location.origin : "",
  );

  const { data, isLoading } = useQuery({
    queryKey: ["adminQr", selectedBranch?.id],
    queryFn: () => adminApi.getQrCode(selectedBranch?.id),
  });

  const generateMutation = useMutation({
    mutationFn: () => {
      const url = new URL(origin);
      if (selectedBranch?.id) {
        url.searchParams.set("branchId", selectedBranch.id);
      }
      return adminApi.generateQrCode(url.toString(), selectedBranch?.id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminQr"] });
    },
  });

  // Extract the first QR code from the array (if any)
  const qrCode = data && data.length > 0 ? data[0] : null;

  const handlePrintImageOnly = () => {
    if (!qrCode?.qrCodeImageUrl) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Print QR Code</title>
          <style>
            body {
              margin: 0;
              display: flex;
              justify-content: center;
              align-items: center;
              min-height: 100vh;
            }
            img {
              max-width: 80%;
              height: auto;
            }
          </style>
        </head>
        <body>
          <img src="${qrCode.qrCodeImageUrl}" onload="window.print(); window.close();" />
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-on-surface">Restaurant QR Code</h1>
        <p className="text-xs text-on-surface-muted mt-1">
          Download and display on tables for customer access.
        </p>
      </div>

      <div className="max-w-md mx-auto">
      <div className="bg-surface-container-lowest p-8 rounded-2xl border border-outline-variant/30 shadow-xs text-center space-y-6">
        {isLoading ? (
          <div className="w-52 h-52 bg-surface-container-high mx-auto rounded-2xl border border-outline-variant/40 flex items-center justify-center">
            <LoadingSpinner size="md" label="Loading QR code…" />
          </div>
        ) : qrCode?.qrCodeImageUrl ? (
          <div>
            <div className="relative w-52 h-52 mx-auto rounded-2xl p-3 bg-primary-container/40">
              <div className="relative w-full h-full rounded-xl border border-primary/20 bg-surface-container-lowest overflow-hidden">
                <Image
                  src={qrCode.qrCodeImageUrl}
                  alt="Restaurant QR Code"
                  fill
                  className="object-contain p-2"
                />
              </div>
            </div>
            <p className="mt-4 text-xs text-on-surface-muted">
              Guests scan this code to open your{" "}
              <span className="font-bold text-primary">digital menu</span> and
              order from their phone.
            </p>
          </div>
        ) : (
          <div className="w-52 h-52 mx-auto border-2 border-dashed border-outline-variant/60 rounded-2xl flex flex-col items-center justify-center bg-surface-container/50 p-6 space-y-4">
            <p className="text-xs text-on-surface-muted">
              No QR Code generated yet.
            </p>
            <Button
              onClick={() => generateMutation.mutate()}
              disabled={!origin}
              loading={generateMutation.isPending}
              size="sm"
            >
              Generate QR
            </Button>
          </div>
        )}

        {qrCode?.qrCodeImageUrl && (
          <div className="flex items-center gap-3">
            <Button
              onClick={handlePrintImageOnly}
              className="flex-1"
              variant="primary"
            >
              Print QR Code
            </Button>
            <Button
              onClick={() => generateMutation.mutate()}
              className="flex-1"
              variant="secondary"
              loading={generateMutation.isPending}
            >
              Regenerate
            </Button>
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
