"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, RotateCcw, X } from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import { formatNumber } from "@/lib/format";
import {
  CROP_ASPECTS,
  CROP_ASPECT_RATIOS,
  DEFAULT_CROP_TRANSFORM,
  MAX_CROP_ZOOM,
  MIN_CROP_ZOOM,
  clampCropTransform,
  cropRect,
  type CropAspect,
  type CropTransform,
} from "@/lib/imageCrop";
import Button from "@/components/shared/Button";

interface ImageCropModalProps {
  file: File;
  transform: CropTransform;
  onChange: (next: CropTransform) => void;
  onConfirm: () => void;
  onCancel: () => void;
  processing?: boolean;
  queuePosition?: { index: number; total: number };
}

/** Lightweight crop/aspect step shown before a food photo is uploaded. */
export default function ImageCropModal({
  file,
  transform,
  onChange,
  onConfirm,
  onCancel,
  processing = false,
  queuePosition,
}: ImageCropModalProps) {
  const { t } = useLanguage();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    base: CropTransform;
  } | null>(null);

  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [dims, setDims] = useState<{ width: number; height: number } | null>(
    null,
  );
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    let cancelled = false;
    img.onload = () => {
      if (cancelled) return;
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (!width || !height) {
        setLoadError(true);
        return;
      }
      setImage(img);
      setDims({ width, height });
      setLoadError(false);
    };
    img.onerror = () => {
      if (cancelled) return;
      setLoadError(true);
      setImage(null);
      setDims(null);
    };
    img.src = url;
    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.focus();
  }, []);

  // Capture-phase Escape so the parent food modal does not also close.
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!processing) onCancel();
    };
    document.addEventListener("keydown", handleEscape, true);
    return () => document.removeEventListener("keydown", handleEscape, true);
  }, [onCancel, processing]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image || !dims) return;
    const ratio = CROP_ASPECT_RATIOS[transform.aspect];
    const displayWidth = 720;
    const displayHeight = Math.max(1, Math.round(displayWidth / ratio));
    canvas.width = displayWidth;
    canvas.height = displayHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = cropRect(dims.width, dims.height, transform);
    if (rect.sw <= 0 || rect.sh <= 0) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      image,
      rect.sx,
      rect.sy,
      rect.sw,
      rect.sh,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  }, [image, dims, transform]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!dims || processing) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      base: transform,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || !dims || drag.pointerId !== event.pointerId) return;
    const canvas = event.currentTarget;
    const displayWidth = canvas.clientWidth || 1;
    const displayHeight = canvas.clientHeight || 1;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    const rect = cropRect(dims.width, dims.height, drag.base);
    const maxShiftX = (dims.width - rect.sw) / 2;
    const maxShiftY = (dims.height - rect.sh) / 2;
    const offsetX =
      maxShiftX > 0
        ? drag.base.offsetX - (dx * (rect.sw / displayWidth)) / maxShiftX
        : 0;
    const offsetY =
      maxShiftY > 0
        ? drag.base.offsetY - (dy * (rect.sh / displayHeight)) / maxShiftY
        : 0;
    onChange(
      clampCropTransform({
        ...drag.base,
        offsetX,
        offsetY,
      }),
    );
  };

  const endDrag = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // pointer capture may already be released
    }
  };

  const setAspect = (aspect: CropAspect) => {
    onChange(
      clampCropTransform({
        ...transform,
        aspect,
        offsetX: 0,
        offsetY: 0,
      }),
    );
  };

  const setZoom = (zoom: number) => {
    onChange(clampCropTransform({ ...transform, zoom }));
  };

  const reset = () => {
    onChange(
      clampCropTransform({
        ...DEFAULT_CROP_TRANSFORM,
        aspect: transform.aspect,
      }),
    );
  };

  if (typeof document === "undefined") return null;

  const aspectRatio = CROP_ASPECT_RATIOS[transform.aspect];

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !processing) onCancel();
      }}
    >
      <div
        className="absolute inset-0 bg-black/55 backdrop-blur-xs"
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-outline-variant/70 bg-surface-container-lowest shadow-2xl outline-none"
      >
        <div className="flex items-start justify-between gap-3 border-b border-outline-variant/50 px-5 py-4">
          <div>
            <h2
              id={titleId}
              className="font-display text-lg font-semibold text-on-surface"
            >
              {t("Crop photo", "ፎቶ ቁረጥ", "Suuraa kutaa")}
            </h2>
            <p className="mt-0.5 text-xs text-on-surface-muted">
              {queuePosition && queuePosition.total > 1
                ? t(
                    `Photo ${queuePosition.index + 1} of ${queuePosition.total}`,
                    `ፎቶ ${queuePosition.index + 1} ከ${queuePosition.total}`,
                    `Suuraa ${queuePosition.index + 1}/${queuePosition.total}`,
                  )
                : t(
                    "Choose a shape, then drag to reposition.",
                    "ቅርጽ ይምረጡ፣ ከዚያ ለማንቀሳቀስ ይጎትቱ።",
                    "Boca filadhu, achiin naanna'uuf harkisi.",
                  )}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={processing}
            aria-label={t("Close", "ዝጋ", "Cufi")}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div
            className="relative mx-auto flex max-h-[46vh] w-full items-center justify-center overflow-hidden rounded-xl bg-surface-container"
            style={{ aspectRatio: `${aspectRatio}` }}
          >
            {loadError ? (
              <p className="px-4 py-10 text-center text-xs font-medium text-danger">
                {t(
                  "Could not load this image. Try another photo.",
                  "ይህን ፎቶ መጫን አልተቻለም። ሌላ ፎቶ ይሞክሩ።",
                  "Suuraa kana fe'uu hin dandeenye. Suuraa biraa yaali.",
                )}
              </p>
            ) : (
              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                className="h-full w-full touch-none cursor-grab object-contain active:cursor-grabbing"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label={t("Aspect ratio", "የጎንዮሽ መጠን", "Qindaa'ina fuula")}
              className="flex items-center gap-1 rounded-lg border border-outline-variant/60 bg-surface-container-low p-0.5"
            >
              {CROP_ASPECTS.map((aspect) => {
                const active = transform.aspect === aspect;
                return (
                  <button
                    key={aspect}
                    type="button"
                    aria-pressed={active}
                    disabled={processing}
                    onClick={() => setAspect(aspect)}
                    className={`rounded-md px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                      active
                        ? "bg-primary text-on-primary"
                        : "text-on-surface-muted hover:bg-surface-container hover:text-on-surface"
                    }`}
                  >
                    {aspect}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={reset}
              disabled={processing}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Reset", "ዳግም አስጀምር", "Irra deebi'i")}
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-on-surface">
              <label htmlFor="crop-zoom">
                {t("Zoom", "አጉላ", "Guddisuu")}
              </label>
              <span className="tabular-nums text-on-surface-muted">
                {formatNumber(transform.zoom * 100, 0)}%
              </span>
            </div>
            <input
              id="crop-zoom"
              type="range"
              min={MIN_CROP_ZOOM}
              max={MAX_CROP_ZOOM}
              step={0.05}
              value={transform.zoom}
              disabled={processing}
              onChange={(event) => setZoom(Number(event.target.value))}
              className="w-full accent-primary"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onCancel}
              disabled={processing}
            >
              {t("Cancel", "ሰርዝ", "Haqi")}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={onConfirm}
              loading={processing}
              disabled={processing || !dims}
              icon={
                processing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                )
              }
            >
              {t("Use photo", "ፎቶውን ተጠቀም", "Suuraa fayyadami")}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
