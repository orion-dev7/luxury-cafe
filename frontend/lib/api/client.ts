
export class ApiError extends Error {
  status: number;
  code?: string;
  fieldErrors?: Record<string, string>;

  constructor(
    message: string,
    status: number,
    code?: string,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function resolveApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();

  // Production uses a single origin (Caddy routes /api/* to the API), so the
  // browser can call the API relative to wherever the app is served. This also
  // keeps preview/tunnel URLs working without rebuilding the bundle.
  if (configured === "same-origin" || configured === "/") {
    if (typeof window !== "undefined") return window.location.origin;
    // Server Components run inside the web container/process, where a relative
    // fetch has no origin. Use the internal API URL in Compose/production.
    return process.env.API_INTERNAL_URL || "http://localhost:5001";
  }

  let baseUrl = configured || "http://localhost:5001";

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

export interface FetcherConfig {
  unwrap?: boolean;
  /**
   * Skip the global 401 redirect. Used by calls such as change-password where
   * a 401 may be an inline validation error rather than an expired session.
   */
  skipAuthRedirect?: boolean;
}

export async function fetcher<T>(
  endpoint: string,
  options: RequestInit = {},
  config?: FetcherConfig
): Promise<T> {
  const headers = new Headers(options.headers);

  if (!(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const selectedBranchId =
    typeof window !== "undefined" ? localStorage.getItem("selectedBranchId") : null;
  // Auth and branch-list requests must never be scoped by a stale branch id:
  // a previously saved branch can disappear (or come from another database),
  // and scoping the branch list itself would make the admin UI unable to
  // recover and clear `selectedBranchId`.
  const skipBranchHeader =
    endpoint.startsWith("/api/auth/") || endpoint.startsWith("/api/admin/branches");
  if (selectedBranchId && !skipBranchHeader) {
    headers.set("x-branch-id", selectedBranchId);
  }

  const baseUrl = resolveApiBaseUrl();

  // Admin auth is an HttpOnly cookie set by the API origin. `include` is
  // required because the frontend and API may run on different origins/ports.
  const fetchOptions: RequestInit = {
    ...options,
    headers,
    credentials: options.credentials ?? "include",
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

    if (
      response.status === 401 &&
      !config?.skipAuthRedirect &&
      typeof window !== "undefined"
    ) {
      if (
        window.location.pathname.startsWith("/admin") &&
        window.location.pathname !== "/admin/login"
      ) {
        // Full navigation clears client state after the session expires;
        // this fetch wrapper has no access to the Next.js router here.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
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

    const fieldErrors =
      errorData &&
      typeof errorData.fieldErrors === "object" &&
      errorData.fieldErrors !== null
        ? (errorData.fieldErrors as Record<string, string>)
        : undefined;

    throw new ApiError(
      errorData.message || "API Request failed",
      response.status,
      typeof errorData.code === "string" ? errorData.code : undefined,
      fieldErrors,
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

