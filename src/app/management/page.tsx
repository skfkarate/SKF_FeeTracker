"use client";

import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  Coins,
  Images,
  Landmark,
  MessageSquare,
  ShoppingBag,
  SlidersHorizontal,
} from "lucide-react";

import NotificationBell from "@/components/common/NotificationBell";
import PageShell from "@/components/ui/PageShell";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { canAccess, DESTINATION_TILES } from "@/lib/navigation";

type Tool = {
  title: string;
  description: string;
  href: string;
  icon: typeof CalendarDays;
};

const GROUPS: Array<{ title: string; caption: string; tools: Tool[] }> = [
  {
    title: "Academy administration",
    caption: "Branch schedules and staff resources",
    tools: [
      {
        title: "Timetable",
        description: "Branch class schedules and uploaded timetables",
        href: "/timetable",
        icon: CalendarDays,
      },
    ],
  },
  {
    title: "Financial administration",
    caption: "Funds, expenses and year-level entries",
    tools: [
      {
        title: "Development fund",
        description: "Allocations, expenses and fund balance",
        href: "/development",
        icon: Landmark,
      },
      {
        title: "Year ledger",
        description: "Manual entries and year-level corrections",
        href: "/custom",
        icon: SlidersHorizontal,
      },
    ],
  },
  {
    title: "Commerce",
    caption: "Shop, credits and referrals",
    tools: [
      {
        title: "Shop",
        description: "Products, stock and order fulfilment",
        href: "/shop",
        icon: ShoppingBag,
      },
      {
        title: "Referral credits",
        description: "Source-scoped credits and adjustments",
        href: "/referrals",
        icon: Coins,
      },
    ],
  },
  {
    title: "Content & communication",
    caption: "Gallery, practice and parent messaging",
    tools: [
      {
        title: "Media library",
        description: "Public gallery and event photography",
        href: "/gallery",
        icon: Images,
      },
      {
        title: "Practice library",
        description: "Videos, folders and student practice activity",
        href: "/portal-videos",
        icon: BookOpen,
      },
      {
        title: "Messages",
        description: "Parent reminder templates and call lists",
        href: "/messages",
        icon: MessageSquare,
      },
    ],
  },
  {
    title: "Insights",
    caption: "Website and lead performance",
    tools: [
      {
        title: "Website insights",
        description: "Traffic, leads and page performance",
        href: "/website-analytics",
        icon: BarChart3,
      },
    ],
  },
];

export default function ManagementPage() {
  const { user, role, checking } = useFeeTrackAuth();
  if (checking || !user) return null;

  const canManage = canAccess("manager", role);

  return (
    <PageShell hud={{ title: "Management", bell: <NotificationBell /> }}>
      <header className="workspace-head">
        <div>
          <h1 className="ws-title">Management</h1>
          <p className="ws-sub">Academy setup, reporting and staff tools</p>
        </div>
      </header>
      {canManage ? (
        <div className="grid gap-[16px] lg:grid-cols-2">
          {GROUPS.map((group) => {
            const tools = group.tools.filter((tool) => canAccess(DESTINATION_TILES.find((tile) => tile.href === tool.href)?.access, role));
            if (!tools.length) return null;
            return (
              <section key={group.title} className="surface-card" aria-label={group.title}>
                <div className="surface-head">
                  <div><h2 className="surface-title">{group.title}</h2><p className="surface-meta">{group.caption}</p></div>
                </div>
                <ul className="divide-y divide-[color:var(--border)]">
                  {tools.map(({ href, icon: Icon, title, description }) => (
                    <li key={href}>
                      <Link href={href} className="list-row">
                        <Icon size={18} className="shrink-0" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="list-row-title block">{title}</span>
                          <span className="list-row-sub block">{description}</span>
                        </span>
                        <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <p className="surface-card p-[16px] text-sm">Academy management tools require an administrator account.</p>
      )}
    </PageShell>
  );
}
