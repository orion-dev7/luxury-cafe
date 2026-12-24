"use client";

import React from "react";
import { Search, X } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  debounce?: number;
  className?: string;
  autoFocus?: boolean;
  onClear?: () => void;
}

export default function SearchInput({
  value,
  onChange,
  placeholder,
  debounce: debounceMs = 300,
  className,
  autoFocus = false,
  onClear,
}: SearchInputProps) {
  const { t } = useLanguage();
  const resolvedPlaceholder =
    placeholder ?? t("Search...", "ፍለጋ...", "Barbaacha...");
  const [local, setLocal] = React.useState(value);
  const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevValueRef = React.useRef(value);

  React.useEffect(() => {
    if (prevValueRef.current !== value) {
      prevValueRef.current = value;
      setLocal(value);
    }
  }, [value]);

  React.useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    setLocal(next);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      onChange(next);
    }, debounceMs);
  };

  const handleClear = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setLocal("");
    onChange("");
    onClear?.();
  };

  return (
    <div className={`relative ${className ?? ""}`}>
      <Search
        size={18}
        aria-hidden="true"
        className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-faint pointer-events-none"
      />
      <input
        type="text"
        value={local}
        placeholder={resolvedPlaceholder}
        aria-label={resolvedPlaceholder}
        autoFocus={autoFocus}
        onChange={handleChange}
        className="w-full min-h-11 pl-10 pr-12 py-2.5 bg-surface-container border border-outline-variant/50 rounded-xl text-sm text-on-surface placeholder:text-on-surface-faint focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition-all"
      />
      {local && (
        <button
          type="button"
          onClick={handleClear}
          className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-on-surface-faint transition-colors hover:text-on-surface"
          aria-label={t("Clear search", "ፍለጋን አጽዳ", "Barbaacha haqi")}
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
