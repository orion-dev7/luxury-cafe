"use client";

import { motion } from "framer-motion";
import { Search, X } from "lucide-react";
import { Chip } from "@/components/shared/Chip";

const QUICK_NOTES = [
  "Extra spicy",
  "No onions",
  "Well done",
  "Rare",
  "Extra injera",
  "No salt",
  "Less oil",
  "Without meat",
];

interface QuickNoteChipsProps {
  selected: string[];
  onChange: (notes: string[]) => void;
  className?: string;
  customNote: string;
  onCustomNoteChange: (value: string) => void;
}

export default function QuickNoteChips({
  selected,
  onChange,
  className = "",
  customNote,
  onCustomNoteChange,
}: QuickNoteChipsProps) {
  const toggle = (note: string) => {
    onChange(
      selected.includes(note)
        ? selected.filter((n) => n !== note)
        : [...selected, note]
    );
  };

  return (
    <div className={className}>
      <div className="flex flex-wrap gap-2">
        {QUICK_NOTES.map((note, i) => (
          <motion.div
            key={note}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.04, type: "spring", stiffness: 300, damping: 24 }}
          >
            <Chip
              variant={selected.includes(note) ? "filled" : "outlined"}
              color="primary"
              selected={selected.includes(note)}
              onClick={() => toggle(note)}
            >
              {note}
            </Chip>
          </motion.div>
        ))}
      </div>

      <div className="relative mt-3">
        <Search
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-muted"
        />
        <input
          type="text"
          value={customNote}
          onChange={(e) => onCustomNoteChange(e.target.value)}
          placeholder="Custom note..."
          className="w-full rounded-full border border-outline/30 bg-surface py-1.5 pl-9 pr-9 text-xs text-on-surface placeholder:text-on-surface-muted focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/50"
        />
        {customNote.length > 0 && (
          <button
            type="button"
            onClick={() => onCustomNoteChange("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-muted hover:text-on-surface"
          >
            <X size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
