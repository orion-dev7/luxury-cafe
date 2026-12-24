"use client";

import { type ReactNode } from "react";

interface SectionTitleProps {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  action?: ReactNode;
  as?: "h1" | "h2" | "h3";
  align?: "left" | "center";
  className?: string;
  id?: string;
}

/** Editorial section heading: optional small-caps eyebrow, serif title, muted subtitle. */
export default function SectionTitle({
  title,
  eyebrow,
  subtitle,
  action,
  as: Component = "h2",
  align = "left",
  className = "",
  id,
}: SectionTitleProps) {
  return (
    <div
      className={`flex flex-wrap items-end justify-between gap-3 ${
        align === "center" ? "flex-col items-center text-center" : ""
      } ${className}`}
    >
      <div className={align === "center" ? "max-w-2xl" : "min-w-0"}>
        {eyebrow && (
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
            {eyebrow}
          </p>
        )}
        <Component
          id={id}
          className={`font-display font-semibold leading-tight tracking-[-0.01em] text-on-surface ${
            Component === "h3" ? "text-lg sm:text-xl" : "text-2xl sm:text-[28px]"
          }`}
        >
          {title}
        </Component>
        {subtitle && (
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-on-surface-muted">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export type { SectionTitleProps };
