import {
  Award,
  History,
  BarChart3,
  BookOpen,
  CalendarDays,

  Coins,
  Gift,
  GraduationCap,
  HandCoins,
  Images,
  Landmark,
  House,
  Layers,
  MessageSquare,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Trophy,
  UserPlus,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type NavigationGroup =
  | "Primary"
  | "Today"
  | "Students"
  | "Finance"
  | "Events"
  | "Performance"
  | "Management"
  | "Workspace";

export type NavAccess = "everyone" | "operator" | "manager" | "certificate";

export type NavigationTile = {
  key: string;
  href: string;
  label: string;
  title: string;
  description: string;
  icon: LucideIcon;
  group: NavigationGroup;
  /** Shown as a primary destination in the desktop sidebar. */
  primary?: boolean;
  /** Shown in the mobile bottom bar. */
  mobile?: boolean;
  /** Grouped into the mobile More sheet. */
  more?: boolean;
  /** Routes that keep this destination active. */
  match?: string[];
  access?: NavAccess;
  /**
   * Hidden from navigation but still reachable by URL and search. Used for
   * compatibility routes that must not compete with a canonical destination.
   */
  hidden?: boolean;
  badge?: "birthdays" | "messages" | "approvals";
};

/**
 * Single source of truth for every destination.
 *
 * Team SKF uses Home, Students, Finance, Events and Academy. Entity routes (tournaments,
 * examinations, rankings, recognition) live *inside* those workspaces rather
 * than competing with them in the primary navigation.
 */
export const DESTINATION_TILES: NavigationTile[] = [
  {key:"activity",href:"/activity",label:"Financial activity",title:"Financial activity",
    description:"Authorized financial audit history",icon:History,group:"Management",access:"manager",more:true},

  {
    key: "today",
    href: "/dashboard",
    label: "Home",
    title: "Home",
    description: "Daily command centre, alerts and quick actions",
    icon: House,
    group: "Primary",
    primary: true,
    mobile: true,
    match: ["/dashboard", "/birthdays", "/notifications"],
  },
  {
    key: "students",
    href: "/students",
    label: "Students",
    title: "Students",
    description: "Directory, admissions and individual workspaces",
    icon: UsersRound,
    group: "Primary",
    primary: true,
    mobile: true,
    match: ["/students", "/student-workspace", "/admissions"],
  },
  {
    key: "finance",
    href: "/finances",
    label: "Finance",
    title: "Finance",
    description: "Collections, ledger, fee setup and recovery",
    icon: Wallet,
    group: "Primary",
    primary: true,
    mobile: true,
    match: ["/finances", "/pending-fees", "/development", "/referrals", "/custom", "/verifications"],
  },
  {
    key: "events",
    href: "/events",
    label: "Events",
    title: "Events",
    description: "Tournaments, belt examinations and academy events",
    icon: CalendarDays,
    group: "Primary",
    primary: true,
    mobile: true,
    match: ["/events", "/tournaments", "/examinations", "/recognition", "/notification-timeline"],
  },
  {
    key: "academy", href: "/academy", label: "Academy", title: "Academy",
    description: "Sporting development, communication and administration",
    icon: Layers, group: "Primary", primary: true, mobile: true,
    match: ["/academy", "/performance", "/management", "/rankings", "/portal-videos", "/timetable", "/gallery", "/shop", "/messages", "/website-analytics", "/notification-settings", "/account", "/activity"],
  },
  {
    key: "performance",
    href: "/performance",
    label: "Performance",
    title: "Performance",
    description: "Rankings, achievements, recognition and credits",
    icon: Trophy,
    group: "Primary",
    more: true,
    match: ["/performance", "/rankings", "/recognition", "/analytics"],
  },
  {
    key: "management",
    href: "/management",
    label: "Management",
    title: "Management",
    description: "Branches, staff tools and academy configuration",
    icon: Settings2,
    group: "Primary",
    more: true,
    access: "manager",
    match: ["/management"],
  },
  {
    key: "certificates",
    href: "/academy/certificates",
    label: "Certificates",
    title: "Certificates",
    description: "Registry, templates, reservations and issuance",
    icon: ShieldCheck,
    group: "Management",
    more: true,
    access: "certificate",
    match: ["/academy/certificates"],
  },

  /* Contextual destinations — visible below the six workspaces. */
  {
    key: "birthdays",
    href: "/birthdays",
    label: "Birthdays",
    title: "Birthdays",
    description: "Student wishes and upcoming dates",
    icon: Gift,
    group: "Today",
    more: true,
    match: ["/birthdays"],
  },
  {
    key: "messages",
    href: "/messages",
    label: "Messages",
    title: "Messages",
    description: "Parent reminder templates and call lists",
    icon: MessageSquare,
    group: "Management",
    more: true,
    match: ["/messages"],
  },
  {
    key: "admissions",
    href: "/admissions",
    label: "Admissions",
    title: "Admissions",
    description: "Review applications and promote new students",
    icon: UserPlus,
    group: "Students",
    more: true,
    access: "operator",
    match: ["/admissions"],
  },
  {
    key: "student-workspace",
    href: "/student-workspace",
    label: "Student workspaces",
    title: "Student workspaces",
    description: "Open a student's full record by SKF ID",
    icon: UsersRound,
    group: "Students",
    more: true,
    match: [],
  },
  {
    key: "collections",
    href: "/pending-fees",
    label: "Collections",
    title: "Monthly collections",
    description: "Outstanding dues, reminders and recovery",
    icon: HandCoins,
    group: "Finance",
    more: true,
    match: ["/pending-fees"],
  },
  {
    key: "credits",
    href: "/referrals",
    label: "Credits",
    title: "Referral credits",
    description: "Source-scoped credits and adjustments",
    icon: Coins,
    group: "Finance",
    more: true,
    match: ["/referrals", "/custom", "/verifications"],
  },
  {
    key: "development",
    href: "/development",
    label: "Development fund",
    title: "Development fund",
    description: "Allocations, expenses and fund balance",
    icon: Landmark,
    group: "Finance",
    more: true,
    access: "manager",
    match: ["/development"],
  },
  {
    key: "tournaments",
    href: "/tournaments",
    label: "Tournaments",
    title: "Tournaments",
    description: "Tournament workspace, results and medals",
    icon: Trophy,
    group: "Events",
    more: true,
    match: ["/tournaments"],
  },
  {
    key: "examinations",
    href: "/examinations",
    label: "Examinations",
    title: "Belt examinations",
    description: "Grading, approvals, promotions and certificates",
    icon: GraduationCap,
    group: "Events",
    more: true,
    match: ["/examinations"],
  },
  {
    key: "rankings",
    href: "/rankings",
    label: "Rankings",
    title: "Rankings",
    description: "Ranking authority, previews and audit detail",
    icon: Trophy,
    group: "Performance",
    more: true,
    match: ["/rankings"],
  },
  {
    key: "recognition",
    href: "/recognition",
    label: "Recognition",
    title: "Recognition",
    description: "Outstanding performance nominations and approvals",
    icon: Award,
    group: "Performance",
    more: true,
    access: "operator",
    match: ["/recognition"],
  },
  {
    key: "insights",
    href: "/website-analytics",
    label: "Website insights",
    title: "Website insights",
    description: "Traffic, leads and page performance",
    icon: BarChart3,
    group: "Management",
    more: true,
    access: "manager",
    match: ["/website-analytics"],
  },
  {
    key: "practice",
    href: "/portal-videos",
    label: "Practice library",
    title: "Practice library",
    description: "Videos, folders and student practice activity",
    icon: BookOpen,
    group: "Performance",
    more: true,
    match: ["/portal-videos"],
  },
  {
    key: "shop",
    href: "/shop",
    label: "Shop",
    title: "Shop",
    description: "Products, stock and orders",
    icon: ShoppingBag,
    group: "Management",
    more: true,
    access: "manager",
    match: ["/shop"],
  },
  {
    key: "media",
    href: "/gallery",
    label: "Media",
    title: "Media library",
    description: "Public gallery and event photography",
    icon: Images,
    group: "Management",
    more: true,
    access: "manager",
    match: ["/gallery"],
  },
  {
    key: "timetable",
    href: "/timetable",
    label: "Timetable",
    title: "Timetable",
    description: "Branch schedules and class configuration",
    icon: CalendarDays,
    group: "Management",
    more: true,
    access: "manager",
    match: ["/timetable"],
  },
  {
    key: "custom",
    href: "/custom",
    label: "Treasury",
    title: "Treasury",
    description: "Manual entries and year-level corrections",
    icon: SlidersHorizontal,
    group: "Finance",
    more: true,
    access: "manager",
    match: ["/custom"],
  },
];

export const PRIMARY_TILES = DESTINATION_TILES.filter((tile) => tile.primary);
export const MOBILE_TILES = DESTINATION_TILES.filter((tile) => tile.mobile);
export const MORE_TILES = DESTINATION_TILES.filter((tile) => tile.more);

/**
 * Secondary sidebar groups. Entity routes that already live *inside* a
 * workspace (tournaments, examinations, the student workspace) are
 * intentionally absent so the sidebar never re-fragments a unified workspace.
 */
const SIDEBAR_EXCLUDED = new Set([
  "tournaments",
  "examinations",
  "student-workspace",
  "insights",
]);

export const SIDEBAR_GROUPS: Array<{ title: string; tiles: NavigationTile[] }> = [
  { title: "Home", tiles: DESTINATION_TILES.filter((t) => t.group === "Today" && !t.primary && !t.hidden) },
  { title: "Students", tiles: DESTINATION_TILES.filter((t) => t.group === "Students" && !t.hidden && !SIDEBAR_EXCLUDED.has(t.key)) },
  { title: "Finance", tiles: DESTINATION_TILES.filter((t) => t.group === "Finance" && !t.hidden) },
  { title: "Events", tiles: DESTINATION_TILES.filter((t) => t.group === "Events" && !t.hidden && !SIDEBAR_EXCLUDED.has(t.key)) },
  { title: "Performance", tiles: DESTINATION_TILES.filter((t) => t.group === "Performance" && !t.hidden && !SIDEBAR_EXCLUDED.has(t.key)) },
  { title: "Management", tiles: DESTINATION_TILES.filter((t) => t.group === "Management" && !t.hidden && !SIDEBAR_EXCLUDED.has(t.key)) },
];

/** Mobile More sheet grouping. */
export const MORE_GROUPS: Array<{ title: string; tiles: NavigationTile[] }> = [
  { title: "Workspaces", tiles: DESTINATION_TILES.filter((t) => t.group === "Primary" && t.more) },
  { title: "Communication", tiles: DESTINATION_TILES.filter((t) => t.group === "Today") },
  { title: "Students & finance", tiles: DESTINATION_TILES.filter((t) => (t.group === "Students" || t.group === "Finance") && t.more) },
  { title: "Events", tiles: DESTINATION_TILES.filter((t) => t.group === "Events") },
  { title: "Performance", tiles: DESTINATION_TILES.filter((t) => t.group === "Performance") },
  { title: "Management", tiles: DESTINATION_TILES.filter((t) => t.group === "Management") },
];

export function normalizeRole(role?: string | null) {
  return String(role || "").trim().toLowerCase();
}

/**
 * Management tools are admin-only; operators can run events and admissions.
 * Certificate management mirrors the backend authority: admin or instructor,
 * never finance-only staff.
 */
export function canAccess(access: NavAccess | undefined, role?: string | null) {
  if (!access || access === "everyone") return true;
  const normalized = normalizeRole(role);
  if (normalized === "admin") return true;
  if (access === "manager") return false;
  if (access === "certificate") return normalized === "instructor";
  return normalized === "instructor" || normalized === "fee_manager";
}

/** Read-only staff should never be offered financial write actions. */
export function canWriteFinance(role?: string | null) {
  const normalized = normalizeRole(role);
  return normalized === "admin" || normalized === "instructor" || normalized === "fee_manager";
}

export function canCreateEvents(role?: string | null) {
  const normalized = normalizeRole(role);
  return normalized === "admin" || normalized === "instructor" || normalized === "fee_manager";
}

export function visibleTiles(tiles: NavigationTile[], role?: string | null) {
  return tiles.filter((tile) => !tile.hidden && canAccess(tile.access, role));
}

export function isActivePath(pathname: string | null, paths: string[]) {
  if (!pathname) return false;
  return paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

export function isActiveTile(pathname: string | null, tile: NavigationTile) {
  return isActivePath(pathname, tile.match?.length ? tile.match : [tile.href]);
}
