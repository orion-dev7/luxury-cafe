"use client";

import {
  useState,
  useRef,
  type DragEvent,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  GripVertical,
  Image as ImageIcon,
  Star,
  X,
} from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import Button from "@/components/shared/Button";

export interface GalleryItem {
  key: string;
  kind: "existing" | "new";
  /** Remote URL for existing photos, object URL preview for new files. */
  url: string;
  file?: File;
}

interface FoodImagesSectionProps {
  gallery: GalleryItem[];
  maxImages: number;
  onFilesSelected: (files: FileList | null) => void;
  onMoveItem: (from: number, to: number) => void;
  onSetPrimary: (index: number) => void;
  onRemoveItem: (key: string) => void;
}

export default function FoodImagesSection({
  gallery,
  maxImages,
  onFilesSelected,
  onMoveItem,
  onSetPrimary,
  onRemoveItem,
}: FoodImagesSectionProps) {
  const { t } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageDragIndex, setImageDragIndex] = useState<number | null>(null);
  const [imageDragOverIndex, setImageDragOverIndex] = useState<number | null>(
    null,
  );

  const handleImageDragStart = (
    event: DragEvent<HTMLDivElement>,
    index: number,
  ) => {
    setImageDragIndex(index);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(index));
  };

  const handleImageDrop = (
    event: DragEvent<HTMLDivElement>,
    targetIndex: number,
  ) => {
    event.preventDefault();
    if (imageDragIndex === null || imageDragIndex === targetIndex) {
      setImageDragIndex(null);
      setImageDragOverIndex(null);
      return;
    }
    onMoveItem(imageDragIndex, targetIndex);
    setImageDragIndex(null);
    setImageDragOverIndex(null);
  };

  const totalImages = gallery.length;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-on-surface">
          {t("Photos", "ፎቶዎች", "Suuraawwan")}{" "}
          <span className="font-normal text-on-surface-faint">
            ({totalImages}/{maxImages})
          </span>
        </span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          icon={<ImageIcon className="w-3.5 h-3.5" />}
          disabled={totalImages >= maxImages}
          onClick={() => fileInputRef.current?.click()}
        >
          {t("Add photos", "ፎቶዎች ጨምር", "Suuraawwan dabali")}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            onFilesSelected(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {totalImages === 0 ? (
        <p className="text-[11px] text-on-surface-faint">
          {t(
            "No photos yet. The first photo is used on the menu card.",
            "እስካሁን ፎቶ የለም። የመጀመሪያው ፎቶ በምናሌ ካርድ ላይ ይጠቀማል።",
            "Ammaaf suuraan hin jiru. Suuraan jalqabaa kaardii menyuu irratti fayyadama.",
          )}
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {gallery.map((item, index) => {
            const isPrimary = index === 0;
            return (
              <div
                key={item.key}
                draggable
                onDragStart={(event) => handleImageDragStart(event, index)}
                onDragOver={(event) => {
                  if (imageDragIndex === null) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = "move";
                  if (imageDragOverIndex !== index) {
                    setImageDragOverIndex(index);
                  }
                }}
                onDrop={(event) => handleImageDrop(event, index)}
                onDragEnd={() => {
                  setImageDragIndex(null);
                  setImageDragOverIndex(null);
                }}
                className={`group relative aspect-[4/3] overflow-hidden rounded-xl border bg-surface-container ${
                  imageDragIndex === index ? "opacity-50" : ""
                } ${
                  imageDragOverIndex === index
                    ? "border-primary ring-2 ring-primary/30"
                    : "border-outline-variant/50"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item.url}
                  alt=""
                  className="h-full w-full object-cover"
                />
                {isPrimary && (
                  <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-on-primary shadow-sm">
                    <Star
                      className="h-2.5 w-2.5 fill-current"
                      aria-hidden="true"
                    />
                    {t("Primary", "ዋና", "Jalqabaa")}
                  </span>
                )}
                <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-0.5 bg-black/65 p-1 backdrop-blur-xs">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => onMoveItem(index, index - 1)}
                      aria-label={t(
                        "Move photo left",
                        "ፎቶውን ወደ ግራ አንቀሳቅስ",
                        "Suuraa gara bitaatti sochoosi",
                      )}
                      className="flex h-6 w-6 items-center justify-center rounded text-white/90 transition-colors hover:bg-white/20 disabled:opacity-30"
                    >
                      <ArrowLeft
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    </button>
                    <button
                      type="button"
                      disabled={isPrimary}
                      onClick={() => onSetPrimary(index)}
                      aria-label={t(
                        "Set as primary photo",
                        "እንደ ዋና ፎቶ አድርግ",
                        "Akka suuraa jalqabaatti godhi",
                      )}
                      title={t(
                        "Set as primary photo",
                        "እንደ ዋና ፎቶ አድርግ",
                        "Akka suuraa jalqabaatti godhi",
                      )}
                      className="flex h-6 w-6 items-center justify-center rounded text-white/90 transition-colors hover:bg-white/20 disabled:opacity-30"
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${isPrimary ? "fill-current" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                    <button
                      type="button"
                      disabled={index === gallery.length - 1}
                      onClick={() => onMoveItem(index, index + 1)}
                      aria-label={t(
                        "Move photo right",
                        "ፎቶውን ወደ ቀኝ አንቀሳቅስ",
                        "Suuraa gara mirgaatti sochoosi",
                      )}
                      className="flex h-6 w-6 items-center justify-center rounded text-white/90 transition-colors hover:bg-white/20 disabled:opacity-30"
                    >
                      <ArrowRight
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <GripVertical
                      className="h-3.5 w-3.5 cursor-grab text-white/60"
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.key)}
                      aria-label={t(
                        "Remove photo",
                        "ፎቶ አስወግድ",
                        "Suuraa haqi",
                      )}
                      className="flex h-6 w-6 items-center justify-center rounded text-white/90 transition-colors hover:bg-danger"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {totalImages > 0 && (
        <p className="text-[11px] text-on-surface-faint">
          {t(
            "Drag to reorder, or use the arrows. The first photo is the card cover.",
            "ለማደራጀት ይጎትቱ ወይም ቀስቶችን ይጠቀሙ። የመጀመሪያው ፎቶ የካርድ ሽፋን ነው።",
            "Tartiibessuuf harkisi yookiin xiyyaara fayyadami. Suuraan jalqabaa qaama kaardii ti.",
          )}
        </p>
      )}
    </div>
  );
}
