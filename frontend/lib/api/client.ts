
export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function resolveApiBaseUrl(): string {
  let baseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";

  // Auto-resolve localhost to the actual IP if accessed from another device (e.g., phone)
  if (
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    baseUrl.includes("localhost")
  ) {
    baseUrl = baseUrl.replace("localhost", window.location.hostname);
  }
  return baseUrl;
}

export function mapObjectId<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => mapObjectId(v)) as T;
  if (value !== null && typeof value === "object") {
    const newObj: Record<string, unknown> = {};
    const obj = value as Record<string, unknown>;
    for (const key in obj) {
      if (key === "_id") {
        newObj.id = obj[key];
      } else {
        newObj[key] = mapObjectId(obj[key]);
      }
    }
    return newObj as T;
  }
  return value;
}

export async function fetcher<T>(
  endpoint: string,
  options: RequestInit = {},
  config?: { unwrap?: boolean }
): Promise<T> {
  const token =
    typeof window !== "undefined" ? localStorage.getItem("admin_token") : null;

  const headers = new Headers(options.headers);

  if (!(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const selectedBranchId =
    typeof window !== "undefined" ? localStorage.getItem("selectedBranchId") : null;
  if (selectedBranchId) {
    headers.set("x-branch-id", selectedBranchId);
  }

  const baseUrl = resolveApiBaseUrl();

  const fetchOptions: RequestInit = {
    ...options,
    headers,
  };

  // Prevent Next.js from caching API requests aggressively during SSR
  if (typeof window === "undefined") {
    fetchOptions.cache = "no-store";
  }

  const response = await fetch(`${baseUrl}${endpoint}`, fetchOptions);

  if (!response.ok) {
    const errorData = await response
      .json()
      .catch(() => ({ message: "An error occurred" }));

    if (response.status === 401 && typeof window !== "undefined") {
      localStorage.removeItem("admin_token");

      if (
        window.location.pathname.startsWith("/admin") &&
        window.location.pathname !== "/admin/login"
      ) {
        window.location.href = "/admin/login";
      }
    }

    // A page-level read being denied (role drift) is surfaced as an actionable
    // AccessDenied panel by AdminShell. Mutations keep their inline errors.
    if (
      response.status === 403 &&
      typeof window !== "undefined" &&
      (!options.method || options.method === "GET")
    ) {
      window.dispatchEvent(
        new CustomEvent("admin:forbidden", {
          detail: { message: errorData.message },
        }),
      );
    }

    throw new ApiError(
      errorData.message || "API Request failed",
      response.status,
      typeof errorData.code === "string" ? errorData.code : undefined,
    );
  }

  if (response.status === 204) {
    return null as T;
  }

  const json = await response.json();
  if (config?.unwrap === false) {
    return mapObjectId(json) as T;
  }
  if (json && typeof json === "object" && "success" in json && "data" in json) {
    return mapObjectId(json.data) as T;
  }

  return mapObjectId(json) as T;
}

