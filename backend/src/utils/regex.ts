/**
 * Escape user-provided text before embedding it in a MongoDB `$regex`.
 * Prevents regex injection and catastrophic-backtracking patterns.
 */
export const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
