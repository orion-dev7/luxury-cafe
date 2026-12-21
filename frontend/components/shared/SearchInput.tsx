"use client";

import React from "react";
import { Search, X } from "lucide-react";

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
  placeholder = "Search...",
  debounce: debounceMs = 300,
  className,
  autoFocus = false,
  onClear,
}: SearchInputProps) {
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
        className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-faint pointer-events-none"
      />
      <input
        type="text"
        value={local}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={handleChange}
        className="w-full pl-10 pr-10 py-2.5 bg-surface-container border border-outline-variant/50 rounded-xl text-sm text-on-surface placeholder:text-on-surface-faint focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none transition-all"
      />
      {local && (
        <button
          type="button"
          onClick={handleClear}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-faint hover:text-on-surface transition-colors"
          aria-label="Clear search"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}
