"use client";

import { Fragment } from "react";
import { highlightParts } from "@/lib/search";

interface HighlightedTextProps {
  text: string;
  query?: string;
  className?: string;
}

/** Renders text with search query matches wrapped in a subtle highlight. */
export default function HighlightedText({
  text,
  query,
  className,
}: HighlightedTextProps) {
  const parts = highlightParts(text, query ?? "");
  return (
    <span className={className}>
      {parts.map((part, index) =>
        part.match ? (
          <mark
            key={index}
            className="rounded-xs bg-primary-container px-0.5 text-on-surface"
          >
            {part.text}
          </mark>
        ) : (
          <Fragment key={index}>{part.text}</Fragment>
        ),
      )}
    </span>
  );
}
