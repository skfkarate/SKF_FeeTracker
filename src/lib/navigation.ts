import {
  BarChart3,
  BookOpen,
  CalendarDays,
  CalendarRange,
  Coins,
  Gift,
  GraduationCap,
  Award,
  HandCoins,
  Images,
  Landmark,
  MessageSquare,
  Settings2,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Trophy,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type NavigationGroup =
  | "Today"
  | "People"
  | "Finance"
  | "Operations"
  | "Performance"
  | "Management";

export type NavigationTile = {
  key: string;
  href: string;
  label: string;
  title: string;
  description: string;
  icon: LucideIcon;
  accent?: string;
  group: NavigationGroup;
  primary?: boolean;
  match?: string[];
  more?: boolean;
};

/**
 * Single source of truth for every destination. Bottom tabs, the desktop
 * rail and the More sheet derive from this list; there is no hamburger drawer.
 *
 * One route has one home: `/custom`, `/analytics`, `/development`, `/messages`
 * and `/referrals` intentionally appear only once. Tournaments and
 * examinations share the `/events` workspace because the events page does not
 * read query hints; the labels make the intent explicit.
 */
export const DESTINATION_TILES: NavigationTile[] = [
  {
    key: "today",
    href: "/dashboard",
    label: "Today",
    title: "Today",
    description: "Collections, branches and priority work",
    icon: CalendarDays,
    group: "Today",
    primary: true,
    match: ["/dashboard"],
  },
  {
    key: "fees",
    href: "/pending-fees",
    label: "Fees",
    title: "Fees",
    description: "Monthly dues, reminders and calls",
    icon: HandCoins,
    group: "Finance",
    primary: true,
    match: ["/pending-fees", "/students", "/verifications"],
  },
  {
    key: "people",
    href: "/admissions",
    label: "People",
    title: "People",
    description: "Admissions and athlete records",
    icon: Users,
    group: "People",
    primary: true,
    match: ["/admissions", "/profile-photos"],
  },
  {
    key: "money",
    href: "/finances",
    label: "Money",
    title: "Money",
    description: "Master ledger and fund position",
    icon: Wallet,
    group: "Finance",
    primary: true,
    match: ["/finances"],
  },
  {
    key: "messages",
    href: "/messages",
    label: "Messages",
    title: "Messages",
    description: "Parent and student call list",
    icon: MessageSquare,
    group: "People",
    more: true,
    match: ["/messages"],
  },
  {
    key: "birthdays",
    href: "/birthdays",
    label: "Birthdays",
    title: "Birthdays",
    description: "Student wishes and upcoming events",
    icon: Gift,
    group: "People",
    more: true,
    match: ["/birthdays"],
  },
  {
    key: "credits",
    href: "/referrals",
    label: "Credits",
    title: "Student Credits",
    description: "Referral credits and adjustments",
    icon: Coins,
    group: "Finance",
    more: true,
    match: ["/referrals"],
  },
  {
    key: "development",
    href: "/development",
    label: "Development",
    title: "Development Fund",
    description: "Allocations, expenses and balance",
    icon: Landmark,
    group: "Finance",
    more: true,
    match: ["/development"],
  },
  {
    key: "events",
    href: "/events",
    label: "Events",
    title: "Events",
    description: "Full event workspace: fees, students and results",
    icon: CalendarRange,
    group: "Operations",
    more: true,
    match: ["/events"],
  },
  {
    key: "tournaments",
    href: "/tournaments",
    label: "Tournaments",
    title: "Tournament workspace",
    description: "Dedicated tournament creation, entries, fees and results",
    icon: Trophy,
    group: "Operations",
    more: true,
    match: ["/tournaments"],
  },
  {
    key: "examinations",
    href: "/examinations",
    label: "Examinations",
    title: "Examination workspace",
    description: "Belt gradings, eligibility, results and certificates",
    icon: GraduationCap,
    group: "Operations",
    more: true,
    match: ["/examinations"],
  },
  {
    key: "blackbelt",
    href: "/blackbelt",
    label: "Black Belt",
    title: "Black Belt 2026",
    description: "Black belt programme readiness and results",
    icon: ShieldCheck,
    group: "Operations",
    more: true,
    match: ["/blackbelt"],
  },
  {
    key: "shop",
    href: "/shop",
    label: "Shop",
    title: "Shop",
    description: "Products, stock and orders",
    icon: ShoppingBag,
    group: "Operations",
    more: true,
    match: ["/shop"],
  },
  {
    key: "media",
    href: "/gallery",
    label: "Media",
    title: "Media",
    description: "Photo gallery and public event media",
    icon: Images,
    group: "Operations",
    more: true,
    match: ["/gallery"],
  },
  {
    key: "practice",
    href: "/portal-videos",
    label: "Practice",
    title: "Practice Library",
    description: "Portal video library and photos",
    icon: BookOpen,
    group: "Performance",
    more: true,
    match: ["/portal-videos"],
  },
  {
    key: "student-workspace",
    href: "/student-workspace",
    label: "Student",
    title: "Student workspace",
    description: "One student: profile, grading, events, fees and ranking",
    icon: Users,
    group: "People",
    more: true,
    match: ["/student-workspace"],
  },
  {
    key: "rankings",
    href: "/rankings",
    label: "Rankings",
    title: "Ranking administration",
    description: "Live ranking, shadow preview and contribution explanations",
    icon: Trophy,
    group: "Performance",
    more: true,
    match: ["/rankings"],
  },
  {
    key: "recognition",
    href: "/recognition",
    label: "Recognition",
    title: "Outstanding performers",
    description: "Nomination and approval queue for exceptional performance",
    icon: Award,
    group: "Performance",
    more: true,
    match: ["/recognition"],
  },
  {
    key: "insights",
    href: "/website-analytics",
    label: "Insights",
    title: "Insights",
    description: "Website traffic and lead analytics",
    icon: BarChart3,
    group: "Performance",
    more: true,
    match: ["/website-analytics"],
  },
  {
    key: "analytics",
    href: "/analytics",
    label: "Analytics",
    title: "Analytics",
    description: "Athlete and practice performance",
    icon: BarChart3,
    group: "Performance",
    more: true,
    match: ["/analytics"],
  },
  {
    key: "settings",
    href: "/timetable",
    label: "Timetable",
    title: "Settings",
    description: "Timetable and branch configuration",
    icon: Settings2,
    group: "Management",
    more: true,
    match: ["/timetable"],
  },
  {
    key: "custom",
    href: "/custom",
    label: "Custom Ops",
    title: "Custom Ops",
    description: "Year ledger and manual entries",
    icon: SlidersHorizontal,
    group: "Management",
    more: true,
    match: ["/custom"],
  },
];

export const PRIMARY_TILES = DESTINATION_TILES.filter((tile) => tile.primary);
export const MORE_TILES = DESTINATION_TILES.filter((tile) => tile.more);
export const DESTINATION_GROUPS: Array<{ title: NavigationGroup; tiles: NavigationTile[] }> = [
  { title: "Today", tiles: DESTINATION_TILES.filter((tile) => tile.group === "Today") },
  { title: "People", tiles: DESTINATION_TILES.filter((tile) => tile.group === "People") },
  { title: "Finance", tiles: DESTINATION_TILES.filter((tile) => tile.group === "Finance") },
  { title: "Operations", tiles: DESTINATION_TILES.filter((tile) => tile.group === "Operations") },
  { title: "Performance", tiles: DESTINATION_TILES.filter((tile) => tile.group === "Performance") },
  { title: "Management", tiles: DESTINATION_TILES.filter((tile) => tile.group === "Management") },
];
