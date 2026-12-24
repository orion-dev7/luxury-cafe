import {
  LayoutDashboard,
  FolderTree,
  UtensilsCrossed,
  Settings,
  ClipboardList,
  Building2,
  LayoutGrid,
  Receipt,
  Users,
  FileText,
  BellRing,
  type LucideIcon,
} from "lucide-react";

import type { LocalizedLabel } from "@/lib/labels";

export interface AdminNavItem {
  id: string;
  label: LocalizedLabel;
  href: string;
  icon: LucideIcon;
  section?: LocalizedLabel;
  keywords?: readonly string[];
}

export const SECTION_OVERVIEW: LocalizedLabel = [
  "Overview",
  "አጠቃላይ እይታ",
  "Waliigala",
];
export const SECTION_SERVICE: LocalizedLabel = [
  "Service",
  "አገልግሎት",
  "Tajaajila",
];
export const SECTION_MENU: LocalizedLabel = ["Menu", "ምናሌ", "Menyuu"];
export const SECTION_INSIGHTS: LocalizedLabel = [
  "Insights",
  "መረጃ",
  "Odeeffannoo",
];
export const SECTION_TEAM: LocalizedLabel = ["Team", "ቡድን", "Garee"];
export const SECTION_SETTINGS: LocalizedLabel = [
  "Settings",
  "ቅንብሮች",
  "Qindaa'ina",
];

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    id: "dashboard",
    label: ["Dashboard", "ዳሽቦርድ", "Daashboordii"],
    href: "/admin",
    icon: LayoutDashboard,
    section: SECTION_OVERVIEW,
    keywords: ["home", "overview"],
  },
  {
    id: "orders",
    label: ["Orders", "ትዕዛዞች", "Ajajawwan"],
    href: "/admin/orders",
    icon: ClipboardList,
    section: SECTION_SERVICE,
    keywords: ["kitchen", "board"],
  },
  {
    id: "payments",
    label: ["Payments", "ክፍያዎች", "Kaffaltiiwwan"],
    href: "/admin/payments",
    icon: Receipt,
    section: SECTION_SERVICE,
    keywords: ["verify", "review", "cash"],
  },
  {
    id: "tables",
    label: ["Tables", "ጠረጴዛዎች", "Miniiwwan"],
    href: "/admin/tables",
    icon: LayoutGrid,
    section: SECTION_SERVICE,
    keywords: ["qr", "dine-in"],
  },
  {
    id: "notifications",
    label: ["Notifications", "ማሳወቂያዎች", "Beeksisawwan"],
    href: "/admin/notifications",
    icon: BellRing,
    section: SECTION_SERVICE,
    keywords: ["alerts", "telegram", "sms"],
  },
  {
    id: "categories",
    label: ["Categories", "ምድቦች", "Ramaddiiwwan"],
    href: "/admin/categories",
    icon: FolderTree,
    section: SECTION_MENU,
    keywords: ["menu", "sections"],
  },
  {
    id: "foods",
    label: ["Foods", "ምግቦች", "Nyaatota"],
    href: "/admin/foods",
    icon: UtensilsCrossed,
    section: SECTION_MENU,
    keywords: ["menu", "dishes", "items"],
  },
  {
    id: "reports",
    label: ["Reports", "ሪፖርቶች", "Gabaasawwan"],
    href: "/admin/reports",
    icon: FileText,
    section: SECTION_INSIGHTS,
    keywords: ["sales", "csv", "export"],
  },
  {
    id: "branches",
    label: ["Branches", "ቅርንጫፎች", "Dameewwan"],
    href: "/admin/branches",
    icon: Building2,
    section: SECTION_TEAM,
    keywords: ["locations", "menu copy"],
  },
  {
    id: "staff",
    label: ["Staff", "ሰራተኞች", "Hojjettoota"],
    href: "/admin/staff",
    icon: Users,
    section: SECTION_TEAM,
    keywords: ["team", "users", "roles"],
  },
  {
    id: "settings",
    label: ["Settings", "ቅንብሮች", "Qindaa'ina"],
    href: "/admin/settings",
    icon: Settings,
    section: SECTION_SETTINGS,
    keywords: ["printing", "receipt", "sound", "profile"],
  },
];
