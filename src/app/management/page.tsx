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

import GlobalSearch from "@/components/common/GlobalSearch";
import AccountMenu from "@/components/common/AccountMenu";
import NotificationBell from "@/components/common/NotificationBell";
import PageShell from "@/components/ui/PageShell";

type Tool = {
  title: string;
  description: string;
  href: string;
  icon: typeof CalendarDays;
};

const GROUPS: Array<{ title: string; caption: string; tools: Tool[] }> = [
  {
    title: "Academy setup",
    caption: "Schedules, funds and year-level records",
    tools: [
      {
        title: "Timetable",
        description: "Branch class schedules and uploaded timetables",
        href: "/timetable",
        icon: CalendarDays,
      },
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
  return (
    <PageShell
      hud={{
        title: "Management",
        actions: <GlobalSearch />,
        bell: <NotificationBell />,
        account: <AccountMenu />,
      }}
    >
      <div className="workspace-head">
        <div>
          <p className="ws-eyebrow">Management</p>
          <h2 className="ws-title">Low-frequency tools, one calm place</h2>
          <p className="ws-sub">
            Setup and back-office tools live here so the daily workspaces stay focused. Access is
            checked again by the backend on every action.
          </p>
        </div>
      </div>

      <div className="grid gap-[14px]">
        {GROUPS.map((group) => (
          <section key={group.title} className="surface-card" aria-label={group.title}>
            <div className="surface-head">
              <div>
                <p className="surface-title">{group.title}</p>
                <p className="surface-meta">{group.caption}</p>
              </div>
              <span className="chip">{group.tools.length} tools</span>
            </div>
            <div className="grid gap-[1px] sm:grid-cols-2 lg:grid-cols-3">
              {group.tools.map((tool) => {
                const Icon = tool.icon;
                return (
                  <Link
                    key={tool.href}
                    href={tool.href}
                    className="group flex items-center gap-[12px] border-b border-[color:var(--color-hairline)] p-[15px] transition-colors last:border-b-0 hover:bg-[color:var(--color-glass-hover)] sm:border-r"
                  >
                    <span className="grid h-[36px] w-[36px] shrink-0 place-items-center rounded-[9px] border border-[color:var(--color-hairline)] bg-[color:var(--color-well)]">
                      <Icon className="h-[16px] w-[16px]" aria-hidden="true" />
                    </span>
                    <span className="min-w-[0px] flex-1">
                      <span className="block truncate text-[13px] font-semibold text-[color:var(--color-text)]">{tool.title}</span>
                      <span className="block text-[11px] text-[color:var(--color-text-muted)]">{tool.description}</span>
                    </span>
                    <ArrowRight className="h-[14px] w-[14px] shrink-0 text-[color:var(--color-text-faint)] transition-transform group-hover:translate-x-[2px]" aria-hidden="true" />
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </PageShell>
  );
}
