"use client";

import React from "react";
import { motion } from "framer-motion";

interface TabProps {
  value: string;
  label: string;
  icon?: React.ReactNode;
  count?: number;
  disabled?: boolean;
  className?: string;
}

interface TabsProps {
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
  className?: string;
}

export function Tab({}: TabProps) {
  // Marker component: consumers declare tabs as <Tab value label />
  // and Tabs reads the props off the element.
  return null;
}

export function Tabs({ value, onChange, children, className }: TabsProps) {
  const tabs = React.Children.map(children, (child) => {
    if (React.isValidElement(child) && child.type === Tab) {
      return child.props as TabProps;
    }
    return null;
  })?.filter(Boolean) as TabProps[];

  if (!tabs || tabs.length === 0) return null;

  return (
    <div
      role="tablist"
      className={`flex gap-1 border-b border-outline-variant/30 ${className ?? ""}`}
    >
      {tabs.map((tab) => {
        const isActive = tab.value === value;
        const isDisabled = tab.disabled ?? false;

        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-disabled={isDisabled}
            tabIndex={isDisabled ? -1 : 0}
            disabled={isDisabled}
            onClick={() => !isDisabled && onChange(tab.value)}
            className={`relative flex items-center px-4 py-2.5 text-sm font-medium transition-colors
              ${isDisabled
                ? "text-on-surface-muted opacity-50 cursor-not-allowed"
                : isActive
                  ? "text-primary"
                  : "text-on-surface-muted hover:text-on-surface cursor-pointer"
              }
              ${tab.className ?? ""}
            `}
          >
            {tab.icon && <span className="mr-1.5">{tab.icon}</span>}
            {tab.label}
            {tab.count !== undefined && (
              <span className="ml-1.5 px-1.5 py-0.5 text-[10px] rounded-full bg-surface-container-high">
                {tab.count}
              </span>
            )}
            {isActive && (
              <motion.div
                layoutId="tab-underline"
                className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-full"
                transition={{ type: "spring", stiffness: 500, damping: 35 }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
