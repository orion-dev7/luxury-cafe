"use client";

import { useState } from "react";
import Image from "next/image";

type AvatarSize = "sm" | "md" | "lg" | "xl";

interface AvatarProps {
  src?: string;
  name: string;
  size?: AvatarSize;
  className?: string;
  online?: boolean;
}

const sizeClasses: Record<AvatarSize, string> = {
  sm: "w-8 h-8 text-xs",
  md: "w-10 h-10 text-sm",
  lg: "w-12 h-12 text-base",
  xl: "w-16 h-16 text-lg",
};

const sizePx: Record<AvatarSize, number> = {
  sm: 32,
  md: 40,
  lg: 48,
  xl: 64,
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return `${first}${last}`.toUpperCase();
}

export function Avatar({
  src,
  name,
  size = "md",
  className,
  online,
}: AvatarProps) {
  const [imgError, setImgError] = useState(false);
  const showImage = src && !imgError;
  const initials = getInitials(name);

  return (
    <div className={`relative inline-flex shrink-0 rounded-full ${className ?? ""}`}>
      {showImage ? (
        <div onError={() => setImgError(true)}>
          <Image
            src={src ?? ""}
            alt={name}
            width={sizePx[size]}
            height={sizePx[size]}
            className={`rounded-full object-cover ${sizeClasses[size]}`}
          />
        </div>
      ) : (
        <div
          className={`flex items-center justify-center rounded-full bg-primary-container font-medium text-on-primary-container ${sizeClasses[size]}`}
        >
          {initials}
        </div>
      )}

      {online !== undefined && (
        <span
          aria-label={online ? "Online" : "Offline"}
          className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface-container-lowest ${online ? "bg-success" : "bg-outline"}`}
        />
      )}
    </div>
  );
}
