"use client";

import React from "react";

type CardPadding = "p-0" | "p-2" | "p-3" | "p-4" | "p-5" | "p-6" | "p-8";

interface CardProps extends React.HTMLAttributes<HTMLElement> {
  as?: React.ElementType;
  hover?: boolean;
  padding?: CardPadding;
}

export function Card({
  as: Component = "div",
  hover = false,
  padding = "p-6",
  className,
  children,
  onClick,
  ...props
}: CardProps) {
  const isClickable = !!onClick;

  return (
    <Component
      className={`bg-surface-container-lowest rounded-xl border border-outline-variant/30 shadow-sm ${padding} ${
        hover || isClickable
          ? "hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 cursor-pointer"
          : ""
      } ${className ?? ""}`}
      onClick={onClick}
      role={isClickable ? "button" : undefined}
      tabIndex={isClickable ? 0 : undefined}
      {...props}
    >
      {children}
    </Component>
  );
}

export function CardHeader({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex items-center justify-between pb-4 border-b border-outline-variant/30 ${className ?? ""}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`py-4 ${className ?? ""}`} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`pt-4 border-t border-outline-variant/30 ${className ?? ""}`}
      {...props}
    >
      {children}
    </div>
  );
}
