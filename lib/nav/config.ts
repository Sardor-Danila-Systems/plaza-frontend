import type { LucideIcon } from "lucide-react";
import type { Role } from "@/lib/api/types";
import { canMutateFinance, canMutateInventory, canPostCash, isPathAllowed } from "@/lib/auth/permissions";
import {
  LayoutDashboard,
  Wallet,
  Users,
  Warehouse,
  Package,
  ShoppingCart,
  ClipboardMinus,
  History,
  Settings,
  MoreHorizontal,
  ArrowDownCircle,
  ArrowUpCircle,
  Banknote,
  HandCoins,
  BarChart3,
  ScrollText,
  FileSpreadsheet,
  UserCircle,
  MessageSquareText,
  Building2,
} from "lucide-react";

export type NavGroup = "OVERVIEW" | "FINANCE" | "WAREHOUSE" | "OPERATIONS" | "REPORTING" | "OBJECTS" | "ACCOUNT";

export const NAV_GROUP_LABELS: Record<NavGroup, string> = {
  OVERVIEW: "Обзор",
  FINANCE: "Финансы",
  WAREHOUSE: "Склад",
  OPERATIONS: "Операции",
  REPORTING: "Отчётность",
  OBJECTS: "Объекты",
  ACCOUNT: "Аккаунт",
};

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  group: NavGroup;
}

/** Full section list — used by the desktop sidebar (grouped) and the
 * mobile "Ещё" sheet (flat). Order is load-bearing: BOTTOM_NAV_LEFT/RIGHT
 * below index into this array by position. */
export const SECTIONS: NavItem[] = [
  { href: "/dashboard", label: "Главная", icon: LayoutDashboard, group: "OVERVIEW" },
  { href: "/finance", label: "Касса", icon: Wallet, group: "FINANCE" },
  { href: "/suppliers", label: "Поставщики", icon: Users, group: "FINANCE" },
  { href: "/warehouses", label: "Склады", icon: Warehouse, group: "WAREHOUSE" },
  { href: "/materials", label: "Материалы", icon: Package, group: "WAREHOUSE" },
  { href: "/purchases", label: "Закупки", icon: ShoppingCart, group: "FINANCE" },
  { href: "/write-offs", label: "Списания", icon: ClipboardMinus, group: "WAREHOUSE" },
  { href: "/history", label: "История", icon: History, group: "OPERATIONS" },
  { href: "/analytics", label: "Аналитика", icon: BarChart3, group: "OVERVIEW" },
  { href: "/assistant", label: "Ассистент", icon: MessageSquareText, group: "OVERVIEW" },
  { href: "/audit", label: "Аудит", icon: ScrollText, group: "OPERATIONS" },
  { href: "/reports", label: "Отчёты", icon: FileSpreadsheet, group: "REPORTING" },
  { href: "/uysot", label: "Продажи Uysot", icon: Building2, group: "REPORTING" },
  { href: "/settings/construction", label: "Объекты", icon: Settings, group: "OBJECTS" },
  { href: "/profile", label: "Профиль", icon: UserCircle, group: "ACCOUNT" },
];

/** Sidebar rendering order for the groups above — Аккаунт is deliberately
 * excluded here since it's shown in the sidebar's user footer, not as a
 * nav group (still reachable from the mobile "Ещё" sheet via SECTIONS). */
export const NAV_GROUP_ORDER: NavGroup[] = [
  "OVERVIEW",
  "FINANCE",
  "WAREHOUSE",
  "OPERATIONS",
  "REPORTING",
  "OBJECTS",
];

/** The sections a role may open — see `isPathAllowed` for who sees what.
 * Every nav surface (sidebar, bottom nav, "Ещё", ⌘K) filters through this,
 * so no surface can offer a section the role is denied. */
export function sectionsForRole(role: Role | undefined): NavItem[] {
  return SECTIONS.filter((s) => isPathAllowed(role, s.href));
}

/** The mobile bottom nav — up to three of the role's sections around the
 * quick-action "+", in this order of preference. */
const BOTTOM_NAV_PREFERENCE: Partial<Record<Role, string[]>> = {
  FINANCE: ["/reports", "/dashboard", "/analytics"],
  OWNER: ["/dashboard", "/finance", "/reports"],
  PROJECT_MANAGER: ["/dashboard", "/finance", "/reports"],
  WAREHOUSE: ["/warehouses", "/purchases", "/write-offs"],
};
const DEFAULT_BOTTOM_NAV = ["/dashboard", "/finance", "/warehouses"];

export function bottomNavForRole(role: Role | undefined): {
  left: NavItem[];
  right: NavItem[];
  showMore: boolean;
} {
  const preferred = (role && BOTTOM_NAV_PREFERENCE[role]) || DEFAULT_BOTTOM_NAV;
  const items = preferred
    .filter((href) => isPathAllowed(role, href))
    .map((href) => SECTIONS.find((s) => s.href === href)!);
  return { left: items.slice(0, 2), right: items.slice(2, 3), showMore: true };
}

export const MORE_ICON = MoreHorizontal;

/** Tailwind color token name (matches app/globals.css's `--color-*`
 * tokens) used to tint a quick action's icon — a light touch of color per
 * action type so the dashboard's action tiles read at a glance instead of
 * all looking identically flat/grey. */
export type QuickActionTone = "success" | "destructive" | "gold" | "chart-4" | "warning" | "chart-5";

export interface QuickAction {
  href: string;
  label: string;
  icon: LucideIcon;
  tone: QuickActionTone;
}

/** Central "+" quick actions — all are mutations. Use
 * `quickActionsForRole`, never this list directly: each role gets only the
 * actions it may perform, read-only roles get none. */
export const QUICK_ACTIONS: QuickAction[] = [
  { href: "/finance/new?type=INCOME", label: "Приход", icon: ArrowDownCircle, tone: "success" },
  { href: "/finance/new?type=EXPENSE", label: "Расход", icon: ArrowUpCircle, tone: "destructive" },
  { href: "/finance/new?type=SALARY", label: "Зарплата", icon: Banknote, tone: "gold" },
  { href: "/finance/new?type=SALARY&advance=1", label: "Аванс", icon: Banknote, tone: "gold" },
  { href: "/purchases/new", label: "Закупка", icon: ShoppingCart, tone: "chart-4" },
  { href: "/write-offs/new", label: "Списание", icon: ClipboardMinus, tone: "warning" },
  { href: "/suppliers?action=debt-payment", label: "Оплата поставщику", icon: HandCoins, tone: "chart-5" },
];

/** Full literal class strings (not built from template interpolation —
 * Tailwind's static scanner needs to see the whole class name at build
 * time, so a `bg-${tone}/10` template would silently produce no CSS).
 * `warning` is the one tone with a dedicated contrast-safe text color
 * (`--warning-foreground`, per the same pairing Badge/Stat already use);
 * every other tone's own token doubles as both background tint and icon
 * color at different opacities. */
export const QUICK_ACTION_TONE_CLASSES: Record<QuickActionTone, { bg: string; icon: string }> = {
  success: { bg: "bg-success/10", icon: "text-success" },
  destructive: { bg: "bg-destructive/10", icon: "text-destructive" },
  gold: { bg: "bg-gold/10", icon: "text-gold" },
  "chart-4": { bg: "bg-chart-4/10", icon: "text-chart-4" },
  "chart-5": { bg: "bg-chart-5/10", icon: "text-chart-5" },
  warning: { bg: "bg-warning/15", icon: "text-warning-foreground" },
};

export function quickActionsForRole(role: Role | undefined): QuickAction[] {
  // Only the actions of sections the role may open AND write to: the owner
  // and the manager post cash, the кладовщик everything else, the
  // бухгалтер nothing.
  return QUICK_ACTIONS.filter((a) => {
    const path = a.href.split("?")[0];
    if (!isPathAllowed(role, path)) return false;
    if (path.startsWith("/finance")) return canPostCash(role);
    if (path.startsWith("/write-offs")) return canMutateInventory(role);
    return canMutateFinance(role);
  });
}
