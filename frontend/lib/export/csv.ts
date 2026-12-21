const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5001";

function resolveBaseUrl(): string {
  if (typeof window === "undefined") return API_BASE_URL;
  if (window.location.hostname !== "localhost" && API_BASE_URL.includes("localhost")) {
    return API_BASE_URL.replace("localhost", window.location.hostname);
  }
  return API_BASE_URL;
}

const escapeCell = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  const str = String(value);
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
};

export function toCSV(rows: Array<Record<string, unknown>>): string {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(","),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(",")),
  ];
  return lines.join("\n");
}

export const dateStamp = (): string => new Date().toISOString().slice(0, 10);

export function downloadCSV(filename: string, csv: string): void {
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function downloadCSVFromApi(apiPath: string, filename: string): Promise<void> {
  const token = localStorage.getItem("admin_token");
  const branchId = localStorage.getItem("selectedBranchId");
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (branchId) headers.set("x-branch-id", branchId);

  const response = await fetch(`${resolveBaseUrl()}${apiPath}`, { headers });

  if (!response.ok) {
    throw new Error(`Export failed (${response.status})`);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}