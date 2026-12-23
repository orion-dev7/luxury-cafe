/**
 * Low-bandwidth image URLs.
 *
 * Cloudinary uploads are served with `f_auto,q_auto` plus a width (and optional
 * height) transform; Unsplash URLs get width/quality params. Other origins are
 * returned unchanged. `shouldOptimizeImage` tells `next/image` whether the
 * origin is allowed in next.config.ts so unknown hosts still render through
 * the browser instead of throwing.
 */
export function optimizedImageUrl(
  raw: string | null | undefined,
  width?: number,
  height?: number,
): string {
  if (!raw) return "";
  const url = raw.trim();
  if (!/^https?:\/\//i.test(url)) return url;

  try {
    const parsed = new URL(url);
    if (parsed.hostname === "res.cloudinary.com") {
      const parts = parsed.pathname.split("/");
      const uploadIndex = parts.indexOf("upload");
      if (uploadIndex !== -1) {
        const nextSegment = parts[uploadIndex + 1] || "";
        const alreadyTransformed = /^(?:[a-z]{1,2}_[^/]+,?)+$/.test(nextSegment);
        if (!alreadyTransformed) {
          const transforms = ["f_auto", "q_auto"];
          if (width) transforms.push(`w_${Math.round(width)}`);
          if (height) transforms.push(`h_${Math.round(height)}`, "c_fill");
          parts.splice(uploadIndex + 1, 0, transforms.join(","));
          parsed.pathname = parts.join("/");
        }
      }
      return parsed.toString();
    }
    if (parsed.hostname === "images.unsplash.com" && width) {
      parsed.searchParams.set("w", String(Math.round(width)));
      if (!parsed.searchParams.get("q")) parsed.searchParams.set("q", "70");
      parsed.searchParams.set("auto", "format");
      return parsed.toString();
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

const OPTIMIZABLE_HOSTS = new Set([
  "res.cloudinary.com",
  "images.unsplash.com",
  "localhost",
  "127.0.0.1",
]);

export function shouldOptimizeImage(raw: string | null | undefined): boolean {
  if (!raw) return false;
  if (!/^https?:\/\//i.test(raw)) return true; // local /uploads/...
  try {
    const parsed = new URL(raw);
    return OPTIMIZABLE_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}
