import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, fetcher } from "@/lib/api/client";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("api client errors", () => {
  it("preserves fieldErrors from a validation response", async () => {
    globalThis.fetch = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            success: false,
            message: "Validation failed",
            fieldErrors: { websiteUrl: "Enter a valid URL" },
          }),
          {
            status: 400,
            headers: { "Content-Type": "application/json" },
          },
        ),
    ) as unknown as typeof fetch;

    await expect(
      fetcher("/api/admin/settings", { method: "PATCH", body: "{}" }),
    ).rejects.toMatchObject({
      status: 400,
      fieldErrors: { websiteUrl: "Enter a valid URL" },
    });

    try {
      await fetcher("/api/admin/settings", { method: "PATCH", body: "{}" });
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).fieldErrors).toEqual({
        websiteUrl: "Enter a valid URL",
      });
    }
  });
});
