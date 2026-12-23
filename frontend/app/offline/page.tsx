import type { Metadata } from "next";
import OfflineContent from "./OfflineContent";

export const metadata: Metadata = {
  title: "Luxury Café — Offline",
  description: "You are offline. Reconnect to browse the menu and order.",
};

export default function OfflinePage() {
  return <OfflineContent />;
}
