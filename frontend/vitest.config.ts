import { defineConfig } from "vitest/config";
import path from "path";

// Phase 20 — FE test runner. Pure node-env unit tests only
// (no jsdom, no @vitejs/plugin-react needed for lib-level logic).
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
