export type CropAspect = "1:1" | "4:3" | "16:9";

export const CROP_ASPECTS: readonly CropAspect[] = ["1:1", "4:3", "16:9"];

export const CROP_ASPECT_RATIOS: Record<CropAspect, number> = {
  "1:1": 1,
  "4:3": 4 / 3,
  "16:9": 16 / 9,
};

export const MIN_CROP_ZOOM = 1;
export const MAX_CROP_ZOOM = 3;
export const DEFAULT_CROP_ASPECT: CropAspect = "4:3";

export interface CropTransform {
  aspect: CropAspect;
  zoom: number;
  /** Normalized pan offset in [-1, 1]; 0 is centered. */
  offsetX: number;
  offsetY: number;
}

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export const DEFAULT_CROP_TRANSFORM: CropTransform = {
  aspect: DEFAULT_CROP_ASPECT,
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
};

const clamp = (value: number, min: number, max: number): number => {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
};

export function clampCropTransform(transform: CropTransform): CropTransform {
  return {
    aspect: CROP_ASPECTS.includes(transform.aspect)
      ? transform.aspect
      : DEFAULT_CROP_ASPECT,
    zoom: clamp(transform.zoom, MIN_CROP_ZOOM, MAX_CROP_ZOOM),
    offsetX: clamp(transform.offsetX, -1, 1),
    offsetY: clamp(transform.offsetY, -1, 1),
  };
}

/**
 * Source-pixel crop rectangle for the requested aspect/zoom/pan. The crop is
 * always fully inside the source image and centered when offsets are 0.
 */
export function cropRect(
  sourceWidth: number,
  sourceHeight: number,
  transform: CropTransform,
): CropRect {
  if (
    !Number.isFinite(sourceWidth) ||
    !Number.isFinite(sourceHeight) ||
    sourceWidth <= 0 ||
    sourceHeight <= 0
  ) {
    return { sx: 0, sy: 0, sw: 0, sh: 0 };
  }

  const safe = clampCropTransform(transform);
  const targetRatio = CROP_ASPECT_RATIOS[safe.aspect];
  const sourceAspect = sourceWidth / sourceHeight;

  let baseWidth: number;
  let baseHeight: number;
  if (sourceAspect > targetRatio) {
    baseHeight = sourceHeight;
    baseWidth = sourceHeight * targetRatio;
  } else {
    baseWidth = sourceWidth;
    baseHeight = sourceWidth / targetRatio;
  }

  const sw = clamp(baseWidth / safe.zoom, 0, sourceWidth);
  const sh = clamp(baseHeight / safe.zoom, 0, sourceHeight);
  const maxShiftX = Math.max(0, (sourceWidth - sw) / 2);
  const maxShiftY = Math.max(0, (sourceHeight - sh) / 2);

  const centerX = sourceWidth / 2 + safe.offsetX * maxShiftX;
  const centerY = sourceHeight / 2 + safe.offsetY * maxShiftY;

  const sx = clamp(centerX - sw / 2, 0, Math.max(0, sourceWidth - sw));
  const sy = clamp(centerY - sh / 2, 0, Math.max(0, sourceHeight - sh));

  return { sx, sy, sw, sh };
}

export interface CropOutputSize {
  width: number;
  height: number;
}

export function cropOutputSize(
  rect: CropRect,
  maxDimension = 1600,
): CropOutputSize {
  if (rect.sw <= 0 || rect.sh <= 0) return { width: 0, height: 0 };
  const safeMax =
    Number.isFinite(maxDimension) && maxDimension > 0 ? maxDimension : 1600;
  const longest = Math.max(rect.sw, rect.sh);
  const scale = longest > safeMax ? safeMax / longest : 1;
  return {
    width: Math.max(1, Math.round(rect.sw * scale)),
    height: Math.max(1, Math.round(rect.sh * scale)),
  };
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || typeof Image === "undefined") {
      reject(new Error("image-crop-unavailable"));
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image-load-failed"));
    };
    image.src = url;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob !== "function") {
      reject(new Error("canvas-unsupported"));
      return;
    }
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("image-encode-failed"));
      },
      "image/jpeg",
      0.9,
    );
  });
}

/**
 * Browser-only: draw the cropped region to a canvas and return a JPEG File
 * bounded to `maxOutputDimension`.
 */
export async function createCroppedImageFile(
  file: File,
  transform: CropTransform,
  maxOutputDimension = 1600,
): Promise<File> {
  const image = await loadImage(file);
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  const rect = cropRect(sourceWidth, sourceHeight, transform);
  const output = cropOutputSize(rect, maxOutputDimension);
  if (output.width <= 0 || output.height <= 0) {
    throw new Error("image-crop-empty");
  }

  const canvas = document.createElement("canvas");
  canvas.width = output.width;
  canvas.height = output.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas-unsupported");
  context.drawImage(
    image,
    rect.sx,
    rect.sy,
    rect.sw,
    rect.sh,
    0,
    0,
    output.width,
    output.height,
  );

  const blob = await canvasToJpegBlob(canvas);
  const baseName = (file.name || "image").replace(/\.[^.]+$/, "") || "image";
  return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
}
